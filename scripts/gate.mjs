// your-result-critic: one script behind every hook.
//
// Each hook adds a small line to a per-session log. When Claude tries to
// finish, the log is replayed to decide whether the critic has passed the
// newest version of the work. Appending lines (instead of rewriting one state
// file) keeps things correct when several tools finish at the same moment.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { card } from './card.mjs';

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
const MAX_BLOCKS = 12; // attempts since the critic last reported, whatever Claude did in between

const WORK_FILE =
  /\.(html?|css|s[ac]ss|less|[cm]?[jt]sx?|vue|svelte|astro|php|py|rb|go|rs|java|kts?|swift|dart|cs|c|cc|cpp|h|hpp|mm?|lua|sh|bash|ps1|sql|scala|exs?|hs|jl|clj|zig|nim|sol|r|fs|vb|jsp|gd|gdshader|tscn|tres|unity|prefab|shader|hlsl|glsl|wgsl|svg|mdx|ejs|hbs|pug|twig|liquid|razor|cshtml|xaml)$/i;
const SKIP_DIR =
  /^(node_modules|\.git|\.next|\.nuxt|\.svelte-kit|\.cache|\.venv|venv|__pycache__|dist|build|out|coverage|vendor|target|bin|obj|Library|Temp|Logs|Intermediate|Saved|Binaries|DerivedDataCache|AppData|\.godot|\.gradle|\.turbo|\.output|\.vercel|Pods|site-packages|bower_components|playwright-report|test-results)$/;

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
  const b = last(/^\W*BLOCKERS:/i).match(/BLOCKERS:\s*(\d+|(?:none|zero)\W*$)/i);
  if (!b) return null;
  const blockers = Number(b[1]) || 0; // "none" is 0
  const total = Math.round(AREAS.reduce((sum, a) => sum + scores[a], 0));
  const weak = AREAS.filter((a) => scores[a] < MIN_AREA);
  const tested = last(/^\W*TESTED:/i).replace(/^\W*TESTED:\s*/i, '').trim();
  const card = last(/^\W*CARD:/i).replace(/^\W*CARD:\s*/i, '').trim().slice(0, 120);
  return { scores, blockers, total, weak, tested, card, pass: blockers === 0 && weak.length === 0 && total >= passScore };
}

// ---------- replaying the log ----------
// "Work" is everything changed since the last time a piece of work was closed
// (passed, stopped by the user, or out of rounds). It survives Esc, errors and
// follow-up messages. A "turn" is one stretch of Claude working.
const noWork = () => ({
  workAt: 0, files: new Map(), sizes: new Map(), compared: new Map(), lines: 0, chars: 0, changedAt: 0, shellAt: 0, dirs: new Set(), background: new Set(),
  rounds: [], verdict: null, coversAt: 0, unreadable: 0, blocks: 0,
});

export function replay(events) {
  const s = {
    off: false, turn: false, touched: false, idle: 0, endedAt: 0, agents: false, running: new Map(), dropped: new Set(), handed: new Map(),
    base: null, pending: new Set(), held: [], last: [], ...noWork(),
  };
  const change = (e) => {
    const when = e.when ?? e.at;
    s.files.set(e.file, Math.max(when, s.files.get(e.file) || 0));
    s.changedAt = Math.max(s.changedAt, when);
    // Edits add up. A comparison (`total`) already contains the earlier edits.
    const size = s.sizes.get(e.file) || { lines: 0, chars: 0 };
    const next = e.total
      ? { lines: Math.max(size.lines, e.lines), chars: Math.max(size.chars, e.chars) }
      : { lines: size.lines + e.lines, chars: size.chars + e.chars };
    s.sizes.set(e.file, next);
    if (e.total) s.compared.set(e.file, { at: e.at, mtime: e.mtime, size: e.size });
    s.lines += next.lines - size.lines;
    s.chars += next.chars - size.chars;
    s.touched = true;
    s.idle = 0;
  };
  for (const e of events) {
    if (e.t === 'off') s.off = true;
    else if (e.t === 'on') s.off = false;
    else if (e.t === 'prompt') {
      // A message sent while Claude is working adds to the work. After that, a
      // new message only counts as working on it once something is touched.
      if (s.turn) continue;
      Object.assign(s, { turn: true, touched: false, idle: 0, blocks: 0, workAt: s.workAt || e.at });
      for (const d of e.dirs || []) s.dirs.add(d);
    } else if (e.t === 'wake') s.turn = true; // the same work goes on
    else if (e.t === 'turn_end') Object.assign(s, { turn: false, endedAt: e.at, agents: Boolean(e.agents) });
    else if (e.t === 'close') {
      for (const id of s.running.keys()) s.dropped.add(id);
      s.running.clear();
      if (s.rounds.length) s.last = s.rounds; // for the score card
      for (const id of s.background) s.pending.add(id);
      // What a command still running in the background is compared with later.
      const base = s.dirs.size ? { at: Math.max(s.workAt, s.coversAt), dirs: [...s.dirs] } : null;
      Object.assign(s, { turn: false, touched: false, idle: 0, agents: false, base }, noWork());
    } else if (e.t === 'change') {
      if (e.held) s.held.push(e); else change(e);
    } else if (e.t === 'shell') {
      s.shellAt = e.at;
      if (e.dir) s.dirs.add(e.dir);
      if (e.started) s.background.add(e.started);
      for (const id of e.ended || []) { s.background.delete(id); s.pending.delete(id); }
      if (e.finished) for (const held of s.held.splice(0)) change({ ...held, when: e.at });
      if (e.ended && !s.pending.size) s.held = []; // it ended without finishing well
      if (!e.connector) s.idle = 0; // looking around through a connector isn't fixing
    } else if (e.t === 'block') { s.idle += 1; s.blocks += 1; }
    else if (e.t === 'handed') s.handed.set(e.id, e.report);
    else if (e.t === 'critic_start') {
      s.dropped.delete(e.id);
      s.handed.delete(e.id);
      s.running.set(e.id, e.at);
      s.touched = true;
      s.idle = 0;
    } else if (e.t === 'critic_end') {
      if (s.dropped.has(e.id)) continue; // judged work the user already stopped
      // A verdict covers only what existed when that critic started looking.
      const startedAt = s.running.get(e.id) ?? e.at;
      s.running.delete(e.id);
      Object.assign(s, { touched: true, idle: 0, blocks: 0 });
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
const agentsRunning = (input) => (input.background_tasks || []).some((t) => t.type !== 'shell' && t.type !== 'monitor');
// Paused, not finished: the user will answer, or a running agent will wake this session.
const paused = (input) =>
  says(input, 'WAITING FOR USER') ||
  agentsRunning(input);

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
    const untested = /^yes\b/i.test(v.tested) ? '' : ` Not fully tested: ${v.tested || 'the critic did not say what it ran.'}`;
    return { out: say(`passed with ${v.total}/100 on round ${s.rounds.length}.${untested} For a score card you can share, type: critic card`), then: 'close' };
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
  if (s.blocks >= MAX_BLOCKS) {
    return { out: say(`Claude tried to finish ${MAX_BLOCKS} times without a new score from the critic, so the loop was ended. The work has NOT passed.`), then: 'turn_end' };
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
const inside = (dir, file) => {
  const rel = path.relative(dir, file);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};
// One spelling per file, whatever the letter case, links or drive letter used.
const canon = (p) => {
  const full = path.resolve(p);
  try { return fs.realpathSync.native(full); } catch { /* not there (any more) */ }
  try { return path.join(fs.realpathSync.native(path.dirname(full)), path.basename(full)); } catch { return full; }
};
const HOME = canon(os.homedir());
const TEMP = [os.tmpdir(), ...(process.platform === 'darwin' ? ['/tmp'] : [])].map(canon);
const inTemp = (p) => TEMP.some((t) => inside(t, p));
// Helper scripts in the temp folder are not the work, unless the project itself is there.
const throwaway = (p, project) => inTemp(p) && !(inTemp(project) && inside(project, p));

export function measure(input, project = canon(input.cwd || '.')) {
  const i = input.tool_input || {};
  const file = i.file_path || i.notebook_path || '';
  if (!WORK_FILE.test(file) && !i.notebook_path) return null;
  const full = canon(path.resolve(input.cwd || '.', file));
  if (throwaway(full, project)) return null;
  const edits = Array.isArray(i.edits) ? i.edits : [i];
  let lines = 0;
  let chars = 0;
  for (const e of edits) {
    const parts = [e.content, e.new_source, e.old_string, e.new_string].filter((p) => typeof p === 'string');
    lines += Math.max(0, ...parts.map((p) => p.split('\n').length));
    chars += Math.max(0, ...parts.map((p) => p.length));
  }
  return { file: full, lines, chars };
}

// Commands and connectors write files without the edit tools. To see what they
// did, the script remembers how each code file looked when the work started and
// compares. It keeps a short fingerprint of every line, never the text itself.
const MAX_FILES = 5000; // code files per folder, so a huge one can't slow Claude down
const MAX_ENTRIES = 200000; // everything else in it is only listed, which is quick
const MAX_READ = 100e6;
const MAX_LINES_IN = 1e6; // bigger files are compared as a whole

function* codeFiles(dir) {
  if (inside(dir, HOME)) return; // the home folder and above are never searched
  const queue = [[dir, 0]];
  let seen = 0;
  let code = 0;
  while (queue.length) {
    const [at, depth] = queue.shift();
    let entries;
    try { entries = fs.readdirSync(at, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (++seen > MAX_ENTRIES) return;
      const file = path.join(at, entry.name);
      if (entry.isDirectory()) {
        if (depth < 7 && !SKIP_DIR.test(entry.name)) queue.push([file, depth + 1]);
      } else if (WORK_FILE.test(entry.name)) {
        if (++code > MAX_FILES) return;
        try {
          const st = fs.statSync(file);
          yield { file, mtime: st.mtimeMs, size: st.size };
        } catch { /* file vanished */ }
      }
    }
  }
}

// Very long lines (minified code) are cut into statements, so one changed word
// in them stays a small change.
const pieces = (text) =>
  text.split(/\r?\n/).flatMap((l) => (l.length > 300 ? l.split(/(?<=[;{}>,])/) : l)).map((l) => l.trim()).filter(Boolean);
const fingerprint = (piece) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < piece.length; i++) h = Math.imul(h ^ piece.charCodeAt(i), 0x01000193);
  return (h ^ (h >>> 24)) & 0xffffff;
};
const hashOf = (body) => crypto.createHash('sha1').update(body.toString('latin1').replace(/\r\n/g, '\n'), 'latin1').digest('base64');

// What is stored per file: [changed at, size, hash of all of it, line fingerprints]
function describe({ mtime, size }, body) {
  if (!body) return [mtime, size];
  if (size > MAX_LINES_IN) return [mtime, size, hashOf(body)];
  const list = pieces(body.toString('utf8'));
  const prints = Buffer.alloc(list.length * 3);
  list.forEach((p, i) => prints.writeUIntBE(fingerprint(p), i * 3, 3));
  return [mtime, size, hashOf(body), prints.toString('base64')];
}
const readBody = (f) => { try { return fs.readFileSync(f.file); } catch { return null; } };

// How much of `body` differs from the stored entry. Without one, all of it is new.
export function difference(entry, body) {
  const text = body.toString('utf8');
  if (entry?.[3] === undefined || body.length > MAX_LINES_IN) return { lines: text.split('\n').length, chars: body.length };
  const before = new Map();
  const prints = Buffer.from(entry[3], 'base64');
  let removed = 0;
  for (let i = 0; i < prints.length; i += 3, removed++) {
    const p = prints.readUIntBE(i, 3);
    before.set(p, (before.get(p) || 0) + 1);
  }
  let added = 0;
  let chars = 0;
  for (const piece of pieces(text)) {
    const p = fingerprint(piece);
    if (before.get(p)) { before.set(p, before.get(p) - 1); removed--; } else { added++; chars += piece.length; }
  }
  return { lines: Math.max(1, added, removed), chars };
}

// ---------- asking git ----------
// Cloning, pulling and switching branches change files too, but Claude didn't
// write those. Git is only asked to list things, so nothing that a downloaded
// project has configured gets run. That includes a planted git program: only
// one from a full path outside the project is used.
function findGit(avoid) {
  const name = process.platform === 'win32' ? 'git.exe' : 'git';
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!path.isAbsolute(dir) || avoid.some((a) => inside(a, canon(dir)))) continue;
    const exe = path.join(dir, name);
    try { if (fs.statSync(exe).isFile()) return exe; } catch { /* not in this one */ }
  }
  return null;
}

function askGit(exe, root, since, deadline, workAt, files) {
  const git = (args, input = '') => {
    if (Date.now() > deadline) return null;
    const r = spawnSync(exe, ['-C', root, '-c', 'core.fsmonitor=false', '-c', 'log.showRoot=true', ...args], {
      input, timeout: 3000, maxBuffer: 64e6, windowsHide: true, cwd: ROOT,
      env: {
        ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0',
        GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined,
      },
    });
    return r.status === 0 ? r.stdout : null;
  };
  const list = (...a) => git(...a)?.toString('utf8').split('\0').map((l) => l.trim()).filter(Boolean);
  const tree = list(['ls-tree', '-r', '-z', '--full-tree', 'HEAD']);
  // Git's own diary says which commits were made here and which were fetched.
  const diary = tree && list(['log', '-g', '-z', '-n', '2000', '--no-show-signature', '--date=unix', '--format=%H%x09%gd%x09%gs', 'HEAD', '--branches']);
  if (!diary?.length) return null; // no git, no commits or no diary: treat everything as Claude's
  const recent = diary.map((l) => l.split('\t')).filter(([, at]) => Number(at.match(/@\{(\d+)\}$/)?.[1]) * 1000 > since - 1000);
  const made = recent.filter(([, , what]) => /^(commit|am|revert)\b/.test(what)).map(([id]) => id);
  const fetched = fetchedCommits(git, root);
  // Work from a branch or worktree that was merged and then removed has no diary
  // any more. Its commits were written after the work started and never fetched.
  const replayed = new Set(recent.filter(([, , what]) => !/^(commit|am|revert|merge|checkout|reset|branch)\b/.test(what)).map(([id]) => id));
  const merged = list(
    ['log', '--stdin', '--ignore-missing', '-z', '-n', '2000', '--no-show-signature', `--since=${Math.floor(workAt / 1000)}`, '--format=%H%x09%at', 'HEAD', '--not', '--remotes'],
    fetched.map((id) => `^${id}\n`).join(''),
  ) || [];
  for (const line of merged) {
    const [id, at] = line.split('\t');
    if (at * 1000 >= since - 1000 && !replayed.has(id) && !made.includes(id)) made.push(id);
  }
  const mine = made.length
    ? list(['log', '--stdin', '--no-walk', '-c', '-z', '--no-show-signature', '--no-renames', '--name-only', '--format='], `${made.join('\n')}\n`)
    : [];
  if (!mine) return null;
  const steps = recent.filter(([, at]) => at.startsWith('HEAD@')).map(([, , what]) => what); // newest first
  const sinceCommit = steps.slice(0, Math.max(0, steps.findIndex((w) => /^(commit|am)\b/.test(w))));
  const ids = new Map(tree.map((l) => [l.slice(l.indexOf('\t') + 1), l.slice(0, l.indexOf('\t')).split(' ')[2]]));
  const byClaude = new Set(mine);
  const kind = ids.values().next().value?.length === 64 ? 'sha256' : 'sha1';
  for (const f of files) {
    f.name = path.relative(root, f.file).split(path.sep).join('/');
    f.ids = f.body ? blobIds(f.body, kind) : [];
    f.committed = f.ids.includes(ids.get(f.name)); // looks exactly like the last commit
  }
  return {
    ids,
    mine: byClaude,
    old: new Set([
      ...olderWork(git, root, workAt, files.filter((f) => !f.committed || byClaude.has(f.name))),
      ...fetchedWork(list, fetched, made, files),
    ]),
    moved: steps.some((w) => !/^(commit|am|revert)\b/.test(w)), // pulled, merged, switched...
    // Claude's work is safe in a commit and another branch is open now.
    switched: sinceCommit.some((w) => /^checkout:/.test(w)) && !sinceCommit.some((w) => /^(reset|revert)\b/.test(w)),
    blob: (id) => git(['cat-file', 'blob', id]),
  };
}

// The names git would give this text. On Windows, git may have turned line endings into CRLF.
const blobIds = (body, kind) => {
  const id = (b) => crypto.createHash(kind).update(`blob ${b.length}\0`).update(b).digest('hex');
  return [id(body), id(Buffer.from(body.toString('latin1').replace(/\r\n/g, '\n'), 'latin1'))];
};

// Files whose exact text git already kept before the work started, such as the
// user's own stash or another branch coming back.
function olderWork(git, root, workAt, files) {
  const old = new Set();
  const store = git(['rev-parse', '--git-path', 'objects'])?.toString('utf8').replace(/\r?\n$/, '');
  if (!store) return old;
  const objects = path.resolve(root, store);
  // Git updates the date of a file it writes again, but not when it was created.
  const born = (file) => { try { const st = fs.statSync(file); return Math.min(st.birthtimeMs || Infinity, st.mtimeMs); } catch { return null; } };
  const packed = []; // [id, file]
  for (const f of files) {
    for (const id of f.ids) {
      const at = born(path.join(objects, id.slice(0, 2), id.slice(2)));
      if (at === null) packed.push([id, f.file]);
      else if (at < workAt) old.add(f.file);
    }
  }
  let packs = [];
  try { packs = fs.readdirSync(path.join(objects, 'pack')).filter((n) => n.endsWith('.idx')); } catch { /* none */ }
  if (packed.length && packs.length && packs.every((n) => born(path.join(objects, 'pack', n)) < workAt)) {
    const known = git(['cat-file', '--batch-check'], `${packed.map(([id]) => id).join('\n')}\n`)?.toString('utf8').split('\n') || [];
    packed.forEach(([, file], i) => { if (/ blob /.test(known[i])) old.add(file); });
  }
  return old;
}

// What the last fetch or pull brought in.
function fetchedCommits(git, root) {
  const file = git(['rev-parse', '--git-path', 'FETCH_HEAD'])?.toString('utf8').trim();
  try {
    return fs.readFileSync(path.resolve(root, file), 'utf8').split('\n').filter((l) => /^[0-9a-f]{40,64}\t(?!not-for-merge)/.test(l)).slice(0, 5).map((l) => l.split('\t')[0]);
  } catch { return []; }
}

// Files that look exactly like someone else's fetched version, even when they
// were squashed into one new commit here.
function fetchedWork(list, fetched, made, files) {
  const theirs = [];
  for (const id of files.length ? fetched : []) {
    const history = new Set(list(['log', '-z', '-n', '2000', '--no-show-signature', '--format=%H', id]) || made);
    if (made.some((m) => history.has(m))) continue; // this is Claude's own work, pushed earlier
    const blobs = new Map((list(['ls-tree', '-r', '-z', '--full-tree', id]) || []).map((l) => [l.slice(l.indexOf('\t') + 1), l.slice(0, l.indexOf('\t')).split(' ')[2]]));
    theirs.push(...files.filter((f) => f.ids.includes(blobs.get(f.name))).map((f) => f.file));
  }
  return theirs;
}

// ---------- remembering and comparing ----------
export function memory(dir, session) {
  const fileFor = (root) => path.join(dir, `${session}.${crypto.createHash('sha1').update(root).digest('hex').slice(0, 16)}.json`);
  const read = (root) => {
    try {
      const { at, files } = JSON.parse(fs.readFileSync(fileFor(root), 'utf8'));
      if (at > 0 && files && typeof files === 'object') return { at, files };
    } catch { /* missing or damaged */ }
    return { at: 0, files: {} };
  };
  const write = (root, data) => {
    const tmp = `${fileFor(root)}.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    try { fs.renameSync(tmp, fileFor(root)); } catch { fs.rmSync(tmp, { force: true }); }
  };
  // Remember how a folder looks now. Files newer than `newest` changed before the
  // script got to see them, so those are left out, or marked as unknown.
  const remember = (root, at, newest = Infinity, mark = false) => {
    const old = read(root).files;
    const files = {};
    let budget = MAX_READ;
    for (const f of codeFiles(root)) {
      if (f.mtime > newest) {
        if (mark) files[f.file] = null;
        continue;
      }
      const o = old[f.file];
      if (o && o[0] === f.mtime && o[1] === f.size && o[2]) files[f.file] = o;
      else files[f.file] = describe(f, (budget -= f.size) > 0 ? readBody(f) : null);
    }
    write(root, { at, files });
  };
  // Everything commands changed in these folders since they were remembered.
  const compare = (roots, s, since, project, now) => {
    const known = new Map(); // file -> { entry, at }
    const hashes = new Set();
    const late = new Set();
    const stored = new Map(roots.map((r) => [r, read(r)]));
    for (const [root, { at, files }] of stored) {
      if (at < s.workAt) continue;
      for (const [file, entry] of Object.entries(files)) {
        if (!entry) { late.add(file); continue; }
        if (!known.has(file)) known.set(file, { entry, at, root });
        hashes.add(`${path.basename(file)} ${entry[2]}`);
      }
    }
    const found = new Map();
    const unknown = []; // maybe a remembered file under a new name
    let budget = MAX_READ;
    for (const root of roots) {
      for (const f of codeFiles(root)) {
        const was = known.get(f.file);
        if (!was) unknown.push(f);
        if (found.has(f.file) || throwaway(f.file, project)) continue;
        const seen = s.compared.get(f.file); // already counted like this
        if (seen && seen.at >= (was?.at ?? since) && seen.mtime === f.mtime && seen.size === f.size) continue;
        // Its earlier version is unknown, but the edit tool told how much changed.
        if (!was && late.has(f.file) && f.mtime <= (s.files.get(f.file) || 0)) continue;
        if (was ? was.entry[0] === f.mtime && was.entry[1] === f.size : f.mtime <= since) continue;
        const body = (budget -= f.size) > 0 ? readBody(f) : null;
        if (body && was?.entry[2] === hashOf(body)) continue; // same text, only a new date
        // A copy or merge of a file that was already there isn't new work.
        if (body && !was && !s.files.has(f.file) && hashes.has(`${path.basename(f.file)} ${hashOf(body)}`)) continue;
        found.set(f.file, { ...f, root, body, was });
      }
    }
    // Deleting part of what the critic judged cancels its verdict. A removed
    // folder or worktree Claude worked in, or a file that moved, doesn't.
    const deleted = !s.verdict ? [] : [...known].filter(([file, { entry, root }]) =>
      !/[\\/]\.claude[\\/]worktrees[\\/]/.test(file) && !throwaway(file, project) && !fs.existsSync(file)
      && fs.existsSync(root) && !unknown.some((f) => f.size === entry[1] && hashOf(readBody(f) || Buffer.alloc(0)) === entry[2]));
    if (!found.size && !deleted.length) return [];

    const repoOf = new Map();
    const findRepo = (at) => {
      if (!repoOf.has(at)) {
        const up = path.dirname(at);
        repoOf.set(at, fs.existsSync(path.join(at, '.git')) ? at : up === at ? null : findRepo(up));
      }
      return repoOf.get(at);
    };
    const views = new Map();
    const deadline = Date.now() + 5000;
    let exe;
    const viewOf = (repo) => {
      if (!repo) return null;
      exe ??= findGit([repo, ...roots.filter((r) => !inside(r, HOME))]);
      if (!views.has(repo)) {
        const files = [...found.values()].filter((f) => findRepo(path.dirname(f.file)) === repo);
        views.set(repo, exe ? askGit(exe, repo, since, deadline, s.workAt, files) : null);
      }
      return views.get(repo);
    };
    const changes = [];
    const settled = new Set();
    for (const f of found.values()) {
      const repo = findRepo(path.dirname(f.file));
      const view = viewOf(repo);
      const id = view?.ids.get(f.name);
      const mine = view?.mine.has(f.name);
      if (view && (f.committed || view.old.has(f.file))) {
        // Undoing work the script already counted is a change, unless that work
        // is safe in a commit and Claude only switched branches.
        if (s.files.has(f.file) ? f.committed && mine && view.switched : !mine || view.old.has(f.file)) {
          if (!s.files.has(f.file)) {
            stored.get(f.root).files[f.file] = describe(f, f.body);
            settled.add(f.root);
          }
          continue;
        }
      }
      const entry = f.was?.entry;
      let size = f.body ? difference(entry, f.body) : { lines: TINY_LINES + 1, chars: f.size };
      // A small edit in a file that was just cloned or pulled: Claude's part can't be
      // more than what differs from the committed version.
      if (f.body && id && !mine && changes.length < TINY_FILES) {
        const original = view.blob(id);
        const own = original && difference(describe({ mtime: 0, size: original.length }, original), f.body);
        if (own && own.lines <= size.lines) size = own;
      }
      changes.push({
        file: f.file,
        // Files from a zip can be dated in the past or the future.
        when: f.was && f.mtime <= f.was.at ? now : Math.min(f.mtime, now),
        mtime: f.mtime,
        size: f.size,
        ...size,
        total: true,
      });
    }
    for (const [file, { entry }] of deleted) {
      const repo = findRepo(path.dirname(file));
      const view = viewOf(repo);
      const name = repo && path.relative(repo, file).split(path.sep).join('/');
      // Another branch without this file is open now, or a pull removed it.
      if (view?.moved && !view.ids.has(name) && (!view.mine.has(name) || view.switched)) continue;
      changes.push({ file, when: now, mtime: 0, size: 0, lines: Math.max(1, Buffer.from(entry[3] || '', 'base64').length / 3), chars: 0, total: true });
    }
    for (const root of settled) if (stored.get(root).at) write(root, stored.get(root));
    return changes;
  };
  // How much a rewritten file really changed, when its earlier version is known.
  const rewritten = (roots, s, file, content) => {
    for (const root of roots) {
      if (!inside(root, file)) continue;
      const { at, files } = read(root);
      if (at < s.workAt || !files[file]?.[3]) continue;
      try {
        const st = fs.statSync(file);
        return { ...difference(files[file], Buffer.from(content)), mtime: st.mtimeMs, size: st.size, total: true };
      } catch { return null; }
    }
    return null;
  };
  return { remember, compare, rewritten };
}

// ---------- hook entry ----------
function weakModel(model) {
  if (!model) return false;
  return /haiku|instant/i.test(model) || !/(claude|opus|sonnet|fable)/i.test(model);
}

function run(input) {
  const data = process.env.CLAUDE_PLUGIN_DATA || path.join(os.tmpdir(), 'your-result-critic');
  const dir = path.join(data, 'sessions');
  const session = String(input.session_id || 'none').replace(/[^\w-]/g, '');
  const log = path.join(dir, `${session}.jsonl`);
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
  const project = canon(process.env.CLAUDE_PROJECT_DIR || input.cwd || '.');
  const here = canon(input.cwd || '.');
  const { remember, compare, rewritten } = memory(dir, session);
  // Claude can move between folders, so look in each one it worked in.
  const roots = (s) => [...new Set([project, here, ...s.dirs])].filter((d) => !throwaway(d, project));
  const sweep = (now = Date.now()) => {
    const s = replay(load());
    const since = Math.max(s.workAt, s.coversAt);
    if (s.off || !s.workAt || s.shellAt <= since) return s;
    const changes = compare(roots(s), s, since, project, now);
    for (const change of changes) add({ t: 'change', ...change });
    return changes.length ? replay(load()) : s;
  };

  // Remember how things look before a new piece of work.
  const begin = (s) => {
    // A command from the last piece of work is still running. What it wrote so far
    // counts once it finishes well.
    if (s.pending.size && s.base) {
      const { at, dirs } = s.base;
      for (const change of compare(roots({ dirs }), { ...s, workAt: at }, at, project, Date.now())) add({ t: 'change', ...change, held: true });
    }
    const at = Date.now();
    const dirs = roots(s);
    for (const d of dirs) remember(d, at);
    add({ t: 'prompt', at, dirs });
  };

  switch (input.hook_event_name) {
    case 'SessionStart': {
      // Whatever was running before a restart is over. Compacting happens mid-work.
      if (input.source !== 'compact' && fs.existsSync(log)) add({ t: 'turn_end' });
      const weekAgo = Date.now() - 7 * 864e5;
      const cards = path.join(data, 'cards');
      const old = [...fs.readdirSync(dir).filter((f) => !f.startsWith(`${session}.`)).map((f) => path.join(dir, f)), ...(fs.existsSync(cards) ? fs.readdirSync(cards).map((f) => path.join(cards, f)) : [])];
      for (const full of old) {
        try { if (fs.statSync(full).mtimeMs < weekAgo) fs.unlinkSync(full); } catch { /* in use */ }
      }
      const out = context(fs.readFileSync(path.join(ROOT, 'hooks', 'rules.md'), 'utf8'));
      if (input.source === 'startup' || input.source === 'clear') {
        out.systemMessage = weakModel(input.model)
          ? `your-result-critic WARNING: "${input.model}" is likely too weak for this plugin. It may loop for a long time and drain your limit without getting better. Switch to a stronger model, or type: critic off`
          : `your-result-critic is on. It can redo weak work up to ${maxRounds} times, which can drain your limit. To turn it off for this session, type: critic off`;
        if (inside(project, HOME)) out.systemMessage += '. Claude was started in your home folder, where this plugin cannot see files that commands make. For real work, start Claude in a project folder.';
      }
      return out;
    }
    case 'UserPromptSubmit': {
      const command = String(input.prompt || '').trim().match(/^critic (off|on|card)[.!]?$/i);
      const mode = command?.[1].toLowerCase();
      if (mode === 'on' || mode === 'off') {
        const before = replay(load());
        add({ t: mode });
        if (mode === 'on' && before.off) { // nothing was tracked while it was off
          add({ t: 'close' });
          begin(before);
        }
        return context(
          mode === 'off'
            ? 'The user turned your-result-critic off for this session. Stop following its process and critic loop. Confirm in one short sentence and mention that typing "critic on" turns it back on.'
            : 'The user turned your-result-critic back on for this session. Follow its process again. Confirm in one short sentence.',
        );
      }
      const before = replay(load());
      // Wake-ups from background work or other agents aren't requests from the user,
      // but Claude can still go on to build something.
      if (input.source === 'system' || /^\s*<(task-notification|agent-message|system-reminder)/.test(input.prompt || '')) {
        if (before.off) return {};
        // A command that finished well may have written files since Claude stopped.
        const finished = /Background command [^]*completed \(exit code 0\)/.test(input.prompt || '');
        if (!before.workAt) {
          if (finished && before.base) add({ t: 'prompt', ...before.base });
          else begin(before);
        } else if (!before.turn) add({ t: 'wake' });
        if (finished) add({ t: 'shell', finished });
        return {};
      }
      // Agents may still be building, or have built something since Claude stopped.
      const open = before.workAt && (before.agents || before.shellAt > before.endedAt);
      if (before.off || before.turn || before.files.size || open) add({ t: 'prompt' });
      else begin(before);
      if (mode === 'card') {
        const rounds = before.rounds.length ? before.rounds : before.last;
        if (!rounds.length) return context('The user asked for a score card, but the critic has not scored anything in this session yet. Tell them that in one short sentence.');
        const cards = path.join(data, 'cards');
        const name = path.basename(project) || 'project';
        const file = path.join(cards, `${name.replace(/[^\p{L}\p{N}_-]+/gu, '-')}-${new Date().toISOString().slice(0, 16).replace(/\D/g, '-')}.html`);
        fs.mkdirSync(cards, { recursive: true });
        fs.writeFileSync(file, card({ project: name, rounds: rounds.map(({ total, blockers, pass, card: note }) => ({ total, blockers, pass, note })) }));
        return context(`The user asked for their score card. It is ready: ${file} . Open that file in their browser with one command, then tell them in one or two short sentences where it is and that "Save picture" turns it into an image. Do nothing else.`);
      }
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
    case 'PostToolUse':
    case 'PostToolUseFailure': { // a command can write files and still end in an error
      if (byCritic) {
        // In auto mode agents hand in their report with a tool call.
        const report = input.tool_name === 'SubagentHandback' && readReport(input.tool_input?.message, passScore);
        if (report) add({ t: 'handed', id: input.agent_id, report });
        return {};
      }
      if (/^(Agent|Task)$/.test(input.tool_name)) {
        if ((input.tool_input || {}).subagent_type !== CRITIC) return {};
        const s = replay(load());
        if (s.off || s.running.size || !fresh(s) || s.verdict.pass || outOfRounds(s, maxRounds)) return {};
        const tip = advice(s);
        return tip ? context(tip.trim()) : {};
      }
      if (/^(Bash|PowerShell|mcp__.*)$/.test(input.tool_name)) {
        const s = replay(load());
        // First command in another folder: remember what it looked like.
        if (!s.off && s.workAt && !s.dirs.has(here) && roots(s).includes(here)) {
          const covered = roots(s).some((r) => r !== here && inside(r, here) && !inside(r, HOME));
          remember(here, Date.now(), s.workAt, !covered);
        }
        add({
          t: 'shell', dir: here, started: input.tool_response?.backgroundTaskId,
          ...(input.tool_name.startsWith('mcp__') && { connector: true }),
        });
      } else if (input.hook_event_name === 'PostToolUse') {
        const change = measure(input, project);
        if (!change) return {};
        const { content } = input.tool_input;
        const s = typeof content === 'string' ? replay(load()) : null;
        add({ t: 'change', ...change, ...(s?.workAt && rewritten(roots(s), s, change.file, content)) });
      }
      return {};
    }
    case 'SubagentStart':
      if (byCritic) {
        const at = Date.now();
        const s = sweep(at);
        if (!s.off) for (const d of roots(s)) remember(d, at); // what this critic gets to see
        add({ t: 'critic_start', id: input.agent_id, at });
      }
      return {};
    case 'SubagentStop': {
      if (!byCritic) return {};
      const before = replay(load());
      const report = before.handed.get(input.agent_id) ?? readReport(input.last_assistant_message, passScore);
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
      // A background command that ended may have written files while the critic looked.
      const running = new Set((input.background_tasks || []).map((t) => t.id));
      const known = replay(load());
      const ended = [...known.background, ...known.pending].filter((id) => !running.has(id));
      if (ended.length) add({ t: 'shell', ended });
      const { out, then } = decide(sweep(), input, { maxRounds, passScore });
      add({ t: then, ...(then === 'turn_end' && agentsRunning(input) && { agents: true }) });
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
