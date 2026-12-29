// your-result-critic: one script behind every hook.
//
// Each hook adds a small line to a per-session log. When Claude tries to
// finish, the log is replayed to decide whether the critic has passed the
// newest version of the work. Appending lines (instead of rewriting one state
// file) keeps things correct when several tools finish at the same moment.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CRITIC = 'your-result-critic:critic';
const AREAS = ['works', 'request', 'original', 'craft', 'complete'];
const MIN_AREA = 15; // no single area may drag below this, whatever the total
const TINY_LINES = 20; // up to this many changed lines...
const TINY_FILES = 2; // ...in this many files gets the light check only
const TINY_CHARS = 2000; // so one enormous line isn't "tiny"
const WORSE_BY = 4; // points below the best round that count as going backwards
const EXITS =
  'If only the user can unblock you, end with a line starting "WAITING FOR USER:". If the user told you to stop or drop this work, do that and end with a line starting "STOPPED BY USER:".';
const MAX_UNREADABLE = 3; // critic reports in a row without a usable score
const MAX_IDLE = 6; // attempts to finish in a row with nothing done (Claude Code itself gives up at 8)

const WORK_FILE =
  /\.(html?|css|s[ac]ss|less|[cm]?[jt]sx?|vue|svelte|astro|php|py|rb|go|rs|java|kt|swift|dart|cs|c|cc|cpp|h|hpp|lua|gd|tscn|unity|prefab|shader|hlsl|glsl|wgsl|svg)$/i;
const SKIP_DIR =
  /^(node_modules|\.git|\.next|\.nuxt|\.svelte-kit|\.cache|\.venv|venv|__pycache__|dist|build|out|coverage|vendor|target|bin|obj|Library|Temp|Logs|Intermediate|Saved|Binaries|DerivedDataCache|AppData)$/;

// ---------- settings ----------
function setting(name, fallback, min, max) {
  const raw = process.env[`CLAUDE_PLUGIN_OPTION_${name.toUpperCase()}`];
  const n = Number(raw);
  if (raw === undefined || raw === '' || !Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

// ---------- the critic's report ----------
export function readReport(text, passScore) {
  const lines = String(text || '').replace(/[*`]/g, '').split(/\r?\n/);
  const last = (re) => lines.filter((l) => re.test(l)).pop() || '';
  const scoreLine = last(/^\W*SCORES:/i);
  const scores = {};
  for (const area of AREAS) {
    const m = scoreLine.match(new RegExp(`${area}\\s*[=:]\\s*(\\d+(?:\\.\\d+)?)`, 'i'));
    if (!m || Number(m[1]) > 20) return null;
    scores[area] = Number(m[1]);
  }
  const b = last(/^\W*BLOCKERS:/i).match(/BLOCKERS:\s*(\d+)/i);
  if (!b) return null;
  const blockers = Number(b[1]);
  const total = Math.round(AREAS.reduce((sum, a) => sum + scores[a], 0));
  const weak = AREAS.filter((a) => scores[a] < MIN_AREA);
  const tested = last(/^\W*TESTED:/i).replace(/^\W*TESTED:\s*/i, '').trim();
  return { scores, blockers, total, weak, tested, pass: blockers === 0 && weak.length === 0 && total >= passScore };
}

// ---------- replaying the log ----------
// "Work" is everything changed since the last time a piece of work was closed
// (passed, stopped by the user, or out of rounds). It survives Esc, errors and
// follow-up messages. A "turn" is one stretch of Claude working.
const noWork = () => ({
  workAt: 0, files: new Map(), lines: 0, chars: 0, changedAt: 0, shellAt: 0,
  rounds: [], verdict: null, coversAt: 0, unreadable: 0,
});

export function replay(events) {
  const s = { off: false, turn: false, touched: false, idle: 0, running: new Map(), dropped: new Set(), ...noWork() };
  for (const e of events) {
    if (e.t === 'off') s.off = true;
    else if (e.t === 'on') s.off = false;
    else if (e.t === 'prompt') {
      // A message sent while Claude is working adds to the work. After that, a
      // new message only counts as working on it once something is touched.
      if (s.turn) continue;
      Object.assign(s, { turn: true, touched: false, idle: 0, workAt: s.workAt || e.at });
    } else if (e.t === 'turn_end') s.turn = false;
    else if (e.t === 'close') {
      for (const id of s.running.keys()) s.dropped.add(id);
      s.running.clear();
      Object.assign(s, { turn: false, touched: false, idle: 0 }, noWork());
    } else if (e.t === 'change') {
      const when = e.when ?? e.at;
      s.files.set(e.file, Math.max(when, s.files.get(e.file) || 0));
      s.changedAt = Math.max(s.changedAt, when);
      s.lines += e.lines;
      s.chars += e.chars;
      s.touched = true;
      s.idle = 0;
    } else if (e.t === 'shell') {
      s.shellAt = e.at;
      s.idle = 0;
    } else if (e.t === 'block') s.idle += 1;
    else if (e.t === 'critic_start') {
      s.dropped.delete(e.id);
      s.running.set(e.id, e.at);
      s.touched = true;
      s.idle = 0;
    } else if (e.t === 'critic_end') {
      if (s.dropped.has(e.id)) continue; // judged work the user already stopped
      // A verdict covers only what existed when that critic started looking.
      const startedAt = s.running.get(e.id) ?? e.at;
      s.running.delete(e.id);
      s.touched = true;
      s.idle = 0;
      if (!e.report) s.unreadable += 1;
      else Object.assign(s, { unreadable: 0, verdict: e.report, coversAt: startedAt, rounds: [...s.rounds, e.report] });
    }
  }
  return s;
}

const fresh = (s) => s.verdict !== null && s.changedAt <= s.coversAt;
const tiny = (s) => s.files.size <= TINY_FILES && s.lines <= TINY_LINES && s.chars <= TINY_CHARS;
// Once a critic has judged this work, later small fixes still need a re-check.
const needsCritic = (s) => s.files.size > 0 && (s.verdict !== null || !tiny(s));
const passed = (s) => fresh(s) && s.verdict.pass;
const unfinished = (s) => needsCritic(s) && !passed(s);
export const outOfRounds = (s, maxRounds) => s.rounds.length >= maxRounds && !passed(s);

// ---------- what to say about a rejection ----------
export function whyRejected(v, passScore) {
  const reasons = [];
  if (v.blockers) reasons.push(`${v.blockers} blocker${v.blockers === 1 ? '' : 's'}`);
  if (v.weak.length) reasons.push(`too low: ${v.weak.map((a) => `${a} ${v.scores[a]}/20`).join(', ')}`);
  if (v.total < passScore) reasons.push(`total ${v.total}/100, needs ${passScore}`);
  return reasons.join('; ');
}

// A version without blockers always ranks above one with them.
const rank = (r) => (r.blockers ? 0 : 100) + r.total;

export function advice(s) {
  const ranks = s.rounds.map(rank);
  const v = s.verdict;
  const best = ranks.indexOf(Math.max(...ranks));
  let text = '';
  if (ranks[best] - rank(v) >= WORSE_BY) {
    text += ` This version is worse than round ${best + 1} (${s.rounds[best].total}/100): bring back what worked there before changing anything else.`;
  }
  if (ranks.length >= 3 && Math.max(...ranks.slice(-2)) <= Math.max(...ranks.slice(0, -2))) {
    text += ' The score has not improved for 2 rounds, so stop patching: throw away the weakest part and rebuild it with a different idea.';
  }
  return text;
}

// ---------- the decision when Claude wants to finish ----------
const says = (input, line) => new RegExp(`^\\W*${line}:`, 'm').test(input.last_assistant_message || '');
// Paused, not finished: the user will answer, or a running agent will wake this session.
const paused = (input) =>
  says(input, 'WAITING FOR USER') ||
  (input.background_tasks || []).some((t) => t.type !== 'shell' && t.type !== 'monitor');

// Returns { out, then }: what to tell Claude Code, and what to log.
export function decide(s, input, { maxRounds, passScore }) {
  const say = (text) => ({ systemMessage: `your-result-critic: ${text}` });
  if (s.off) return { out: {}, then: 'close' };
  if (says(input, 'STOPPED BY USER')) {
    return { out: unfinished(s) ? say('stopped because you asked. This work has NOT passed the critic.') : {}, then: 'close' };
  }
  if (!needsCritic(s)) return { out: {}, then: paused(input) ? 'turn_end' : 'close' };
  if (!s.touched || paused(input)) return { out: {}, then: 'turn_end' };

  const v = s.verdict;
  if (passed(s)) {
    const untested = /^(no|partly)\b/i.test(v.tested) ? ` Not fully tested: ${v.tested}` : '';
    return { out: say(`passed with ${v.total}/100 on round ${s.rounds.length}.${untested}`), then: 'close' };
  }
  if (outOfRounds(s, maxRounds)) {
    return { out: say(`stopped at the limit of ${maxRounds} rounds. The work has NOT passed (last score ${v.total}/100).`), then: 'close' };
  }
  if (s.unreadable >= MAX_UNREADABLE) {
    return { out: say(`the critic gave no usable score ${MAX_UNREADABLE} times in a row, so this work has NOT been passed. A stronger model usually fixes this.`), then: 'close' };
  }
  if (s.idle >= MAX_IDLE) {
    return { out: say('Claude kept trying to finish without fixing anything, so the loop was ended. The work has NOT passed.'), then: 'turn_end' };
  }
  if (!fresh(s)) {
    const why = v
      ? `The code changed after the critic's last look (round ${s.rounds.length}, ${v.total}/100), so that score no longer counts.`
      : s.unreadable
        ? 'The last critic report had no readable score lines.'
        : 'This is more than a tiny change and the critic has not seen it.';
    return {
      out: {
        decision: 'block',
        ...say(`the critic still has to check this (round ${s.rounds.length + 1} of up to ${maxRounds}).`),
        reason: `${why} Test the work yourself, then run the ${CRITIC} agent with the user's request, the approved plan, the file paths and how to run it${v ? ', plus the earlier problems to re-check' : ''}. ${EXITS}`,
      },
      then: 'block',
    };
  }
  return {
    out: {
      decision: 'block',
      ...say(`round ${s.rounds.length} of up to ${maxRounds} was not good enough, so Claude keeps fixing.`),
      reason: `The critic rejected this work in round ${s.rounds.length} (${whyRejected(v, passScore)}). Fix the cause of each problem it reported, starting with blockers and the lowest scores, test it yourself, then run the ${CRITIC} agent again.${advice(s)} ${EXITS}`,
    },
    then: 'block',
  };
}

// ---------- measuring changes ----------
export function measure(input) {
  const i = input.tool_input || {};
  const file = i.file_path || i.notebook_path || '';
  if (!WORK_FILE.test(file) && !i.notebook_path) return null;
  const edits = Array.isArray(i.edits) ? i.edits : [i];
  let lines = 0;
  let chars = 0;
  for (const e of edits) {
    const parts = [e.content, e.new_source, e.old_string, e.new_string].filter((p) => typeof p === 'string');
    lines += Math.max(0, ...parts.map((p) => p.split('\n').length));
    chars += Math.max(0, ...parts.map((p) => p.length));
  }
  return { file: path.resolve(input.cwd || '.', file), lines, chars };
}

// Shell commands can write files without the edit tools, so look for work files
// that changed on disk. Bounded, so a huge folder can't slow Claude down.
export function scan(dir, since, known = new Map(), limit = 5000) {
  const found = [];
  if (!dir || path.resolve(dir) === path.resolve(os.homedir())) return found;
  const queue = [[path.resolve(dir), 0]];
  let seen = 0;
  while (queue.length && seen < limit) {
    const [at, depth] = queue.shift();
    let entries;
    try { entries = fs.readdirSync(at, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (++seen > limit) break;
      const full = path.join(at, entry.name);
      if (entry.isDirectory()) {
        if (depth < 7 && !SKIP_DIR.test(entry.name)) queue.push([full, depth + 1]);
      } else if (WORK_FILE.test(entry.name)) {
        try {
          const st = fs.statSync(full);
          if (st.mtimeMs <= Math.max(since, known.get(full) || 0)) continue;
          const isNew = st.birthtimeMs > since && !known.has(full);
          const text = isNew && st.size < 2e6 ? fs.readFileSync(full, 'utf8') : '';
          // How much of an existing file a command touched is unknown: count a little.
          found.push({ file: full, when: st.mtimeMs, lines: isNew ? text.split('\n').length : 5, chars: isNew ? st.size : 0 });
        } catch { /* file vanished */ }
      }
    }
  }
  return found;
}

// ---------- hook entry ----------
function weakModel(model) {
  if (!model) return false;
  return !/(opus|sonnet|fable)/i.test(model);
}

function run(input) {
  const data = process.env.CLAUDE_PLUGIN_DATA || path.join(os.tmpdir(), 'your-result-critic');
  const dir = path.join(data, 'sessions');
  const log = path.join(dir, `${String(input.session_id || 'none').replace(/[^\w-]/g, '')}.jsonl`);
  fs.mkdirSync(dir, { recursive: true });

  const add = (event) => fs.appendFileSync(log, `${JSON.stringify({ at: Date.now(), ...event })}\n`);
  const load = () => {
    if (!fs.existsSync(log)) return [];
    return fs.readFileSync(log, 'utf8').split('\n').flatMap((l) => {
      try { return l ? [JSON.parse(l)] : []; } catch { return []; }
    });
  };
  const passScore = setting('pass_score', 85, 50, 95);
  const maxRounds = setting('max_rounds', 1000, 1, 1000);
  const context = (additionalContext) => ({ hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext } });
  const byCritic = input.agent_type === CRITIC;
  // Shell commands write files unseen; find them and note when each one changed.
  const sweep = () => {
    const s = replay(load());
    const since = Math.max(s.workAt, s.coversAt);
    if (s.off || !s.workAt || s.shellAt <= since) return s;
    const found = scan(input.cwd, since, s.files);
    for (const change of found) add({ t: 'change', ...change });
    return found.length ? replay(load()) : s;
  };

  switch (input.hook_event_name) {
    case 'SessionStart': {
      // Whatever was running before a restart is over. Compacting happens mid-work.
      if (input.source !== 'compact' && fs.existsSync(log)) add({ t: 'turn_end' });
      const weekAgo = Date.now() - 7 * 864e5;
      for (const f of fs.readdirSync(dir)) {
        const full = path.join(dir, f);
        try { if (full !== log && fs.statSync(full).mtimeMs < weekAgo) fs.unlinkSync(full); } catch { /* in use */ }
      }
      const out = context(fs.readFileSync(path.join(ROOT, 'hooks', 'rules.md'), 'utf8'));
      if (input.source === 'startup' || input.source === 'clear') {
        out.systemMessage = weakModel(input.model)
          ? `your-result-critic WARNING: "${input.model}" is likely too weak for this plugin. It may loop for a long time and drain your limit without getting better. Switch to a stronger model, or type: critic off`
          : `your-result-critic is on. It can redo weak work up to ${maxRounds} times, which can drain your limit. To turn it off for this session, type: critic off`;
      }
      return out;
    }
    case 'UserPromptSubmit': {
      const command = String(input.prompt || '').trim().match(/^critic (off|on)[.!]?$/i);
      if (command) {
        const mode = command[1].toLowerCase();
        add({ t: mode });
        return context(
          mode === 'off'
            ? 'The user turned your-result-critic off for this session. Stop following its process and critic loop. Confirm in one short sentence and mention that typing "critic on" turns it back on.'
            : 'The user turned your-result-critic back on for this session. Follow its process again. Confirm in one short sentence.',
        );
      }
      // Wake-ups from finished background agents aren't new requests.
      if (input.source === 'system' || /^\s*<(task-notification|agent-message|system-reminder)/.test(input.prompt || '')) return {};
      const before = replay(load());
      add({ t: 'prompt' });
      return !before.off && !before.turn && unfinished(before)
        ? context('Earlier work has not passed the critic yet. If the user is continuing it, finish the critic loop. If they are asking about something else, just answer them. If they have dropped it, end your reply with a line starting "STOPPED BY USER:".')
        : {};
    }
    case 'PreToolUse': {
      // The round limit has to hold here too: Claude can run many critics
      // without ever trying to finish.
      if ((input.tool_input || {}).subagent_type !== CRITIC) return {};
      const s = replay(load());
      if (s.off || !outOfRounds(s, maxRounds)) return {};
      return {
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: `The user's limit of ${maxRounds} critic rounds is used up. Do not run the critic again or have another agent stand in for it. Finish now: tell the user plainly that the work has not passed, its last score (${s.verdict.total}/100), and what is still wrong.`,
        },
      };
    }
    case 'PostToolUse': {
      if (byCritic) return {};
      if (/^(Agent|Task)$/.test(input.tool_name)) {
        if ((input.tool_input || {}).subagent_type !== CRITIC) return {};
        const s = replay(load());
        if (s.off || s.running.size || !fresh(s) || s.verdict.pass || outOfRounds(s, maxRounds)) return {};
        const tip = advice(s);
        return tip ? context(tip.trim()) : {};
      }
      if (/^(Bash|PowerShell)$/.test(input.tool_name)) add({ t: 'shell' });
      else {
        const change = measure(input);
        if (change) add({ t: 'change', ...change });
      }
      return {};
    }
    case 'SubagentStart':
      if (byCritic) add({ t: 'critic_start', id: input.agent_id });
      return {};
    case 'SubagentStop': {
      if (!byCritic) return {};
      const before = replay(load());
      const report = readReport(input.last_assistant_message, passScore);
      add({ t: 'critic_end', id: input.agent_id, report });
      if (!report || before.off || before.dropped.has(input.agent_id)) return {};
      return {
        systemMessage: `your-result-critic: round ${before.rounds.length + 1} of up to ${maxRounds} scored ${report.total}/100. ${
          report.pass ? 'Good enough to pass.' : `Not good enough yet (${whyRejected(report, passScore)}).`
        }`,
      };
    }
    case 'Interrupt':
    case 'StopFailure':
      sweep();
      add({ t: 'turn_end' });
      return {};
    case 'Stop': {
      const { out, then } = decide(sweep(), input, { maxRounds, passScore });
      add({ t: then });
      return out;
    }
    default:
      return {};
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    const out = run(JSON.parse(fs.readFileSync(0, 'utf8')));
    if (Object.keys(out).length) process.stdout.write(JSON.stringify(out));
  } catch (err) {
    // A bug here must never trap or break the user's session.
    process.stderr.write(`your-result-critic: ${err.message}\n`);
    process.exit(1);
  }
}
