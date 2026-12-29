// Run with: node --test tests/gate.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decide, readReport, replay } from '../scripts/gate.mjs';

const GATE = fileURLToPath(new URL('../scripts/gate.mjs', import.meta.url));
const CRITIC = 'your-result-critic:critic';
const BIG = Array(60).fill('<p>hello</p>').join('\n');
const report = (n, blockers = 0) =>
  `Problems...\n\nSCORES: works=${n} request=${n} original=${n} craft=${n} complete=${n}\nBLOCKERS: ${blockers}\nTESTED: yes, opened it\nSUMMARY: ok`;

function session(env = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'yrc-data-'));
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'yrc work-'));
  let n = 0;
  const send = (hook_event_name, extra = {}) => {
    const r = spawnSync(process.execPath, [GATE], {
      input: JSON.stringify({ session_id: 's1', cwd, hook_event_name, ...extra }),
      env: { ...process.env, CLAUDE_PLUGIN_DATA: data, ...env }, encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout) : {};
  };
  return {
    cwd, send,
    prompt: (prompt = 'build it', extra = {}) => send('UserPromptSubmit', { prompt, source: 'user', ...extra }),
    write: (file = 'index.html', content = BIG, extra = {}) => send('PostToolUse', { tool_name: 'Write', tool_input: { file_path: path.join(cwd, file), content }, ...extra }),
    edit: (a, b, file = 'index.html') => send('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(cwd, file), old_string: a, new_string: b } }),
    startCritic: () => { const id = `c${++n}`; send('SubagentStart', { agent_id: id, agent_type: CRITIC }); return id; },
    endCritic: (id, text) => send('SubagentStop', { agent_id: id, agent_type: CRITIC, last_assistant_message: text }),
    critic(text) { this.endCritic(this.startCritic(), text); },
    stop: (extra = {}) => send('Stop', { last_assistant_message: 'Done!', background_tasks: [], ...extra }),
  };
}

test('questions and tiny fixes finish with no critic', () => {
  const s = session();
  s.prompt();
  assert.deepEqual(s.stop(), {});
  s.edit('teh', 'the');
  assert.deepEqual(s.stop(), {});
});

test('documents are not gated', () => {
  const s = session();
  s.prompt();
  s.write('notes.md');
  assert.deepEqual(s.stop(), {});
});

test('big work is blocked, rejected, fixed, then passed', () => {
  const s = session();
  s.prompt();
  s.write();
  assert.match(s.stop().reason, /critic has not seen it/);
  s.critic(report(12));
  assert.match(s.stop().reason, /rejected this work in round 1/);
  s.edit('a', 'b');
  assert.match(s.stop().reason, /changed after the critic/);
  s.critic(report(18));
  const end = s.stop();
  assert.equal(end.decision, undefined);
  assert.match(end.systemMessage, /passed with 90\/100 on round 2/);
});

test('a high total cannot hide a blocker or one weak area', () => {
  assert.equal(readReport(report(19, 1), 85).pass, false);
  const r = readReport('SCORES: works=20 request=20 original=9 craft=20 complete=20\nBLOCKERS: 0\nTESTED: yes', 85);
  assert.equal(r.total, 89);
  assert.equal(r.pass, false);
  assert.equal(readReport('**SCORES:** works=18 request=18 original=18 craft=18 complete=18\n**BLOCKERS:** 0', 85).pass, true);
});

test('edits made while the critic is looking make its pass stale', () => {
  const s = session();
  s.prompt();
  s.write();
  const id = s.startCritic();
  s.write('game.js');
  s.endCritic(id, report(19));
  assert.equal(s.stop().decision, 'block');
});

test('files written through the shell are noticed', () => {
  const s = session();
  s.prompt();
  fs.writeFileSync(path.join(s.cwd, 'app.js'), BIG);
  s.send('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'make it' } });
  assert.equal(s.stop().decision, 'block');
  s.critic(report(18));
  assert.match(s.stop().systemMessage, /passed/);
});

test('what the critic itself runs does not count as a change', () => {
  const s = session();
  s.prompt();
  s.write('index.html', BIG, { agent_type: CRITIC, agent_id: 'c9' });
  assert.deepEqual(s.stop(), {});
});

test('running agents and WAITING FOR USER let Claude pause; a dev server does not', () => {
  const s = session();
  s.prompt();
  s.write();
  assert.deepEqual(s.stop({ background_tasks: [{ id: '1', type: 'subagent', status: 'running' }] }), {});
  assert.deepEqual(s.stop({ last_assistant_message: 'Plan ready.\nWAITING FOR USER: which one?' }), {});
  assert.equal(s.stop({ background_tasks: [{ id: '2', type: 'shell', status: 'running' }] }).decision, 'block');
});

test('a wake-up keeps the round going, a new request starts clean with a note', () => {
  const s = session();
  s.prompt();
  s.write();
  s.prompt('<task-notification>agent finished</task-notification>', { source: 'system' });
  assert.equal(s.stop().decision, 'block');
  s.send('Interrupt', { source: 'user', reason: 'stop' });
  const note = s.prompt('what does this file do?');
  assert.match(note.hookSpecificOutput.additionalContext, /has not passed/);
  assert.deepEqual(s.stop(), {});
});

test('"critic off" and "critic on" work', () => {
  const s = session();
  s.prompt();
  s.write();
  s.prompt('critic off');
  s.write();
  assert.deepEqual(s.stop(), {});
  s.prompt('Critic on');
  assert.deepEqual(s.stop(), {});
  s.prompt();
  s.write();
  assert.equal(s.stop().decision, 'block');
});

test('unreadable critic reports cannot loop forever', () => {
  const s = session();
  s.prompt();
  s.write();
  s.critic('looks great!');
  assert.match(s.stop().reason, /no readable score/);
  s.critic('nice');
  s.critic('nice');
  const end = s.stop();
  assert.equal(end.decision, undefined);
  assert.match(end.systemMessage, /NOT been passed/);
});

test('a weak model gets the drain warning, a strong one the normal notice', () => {
  const s = session();
  const weak = s.send('SessionStart', { source: 'startup', model: 'claude-haiku-5-5' });
  assert.match(weak.systemMessage, /WARNING.*too weak/);
  assert.match(weak.hookSpecificOutput.additionalContext, /Size the request first/);
  assert.match(s.send('SessionStart', { source: 'startup', model: 'claude-opus-5-6' }).systemMessage, /up to 1000 times/);
  assert.equal(s.send('SessionStart', { source: 'compact' }).systemMessage, undefined);
});

test('the round limit setting is respected', () => {
  const s = session({ CLAUDE_PLUGIN_OPTION_MAX_ROUNDS: '2' });
  s.prompt();
  s.write();
  s.critic(report(10));
  assert.equal(s.stop().decision, 'block');
  s.critic(report(10));
  assert.match(s.stop().systemMessage, /limit of 2 rounds.*NOT passed/);
});

test('it keeps rejecting for 999 rounds and stops at 1000', () => {
  const events = [{ t: 'prompt', at: 1 }, { t: 'change', at: 2, file: 'a.js', lines: 90, chars: 900 }];
  const opts = { maxRounds: 1000, passScore: 85 };
  for (let round = 1; round <= 1000; round++) {
    events.push({ t: 'critic_start', at: 3, id: round }, { t: 'critic_end', at: 4, id: round, report: readReport(report(12), 85) });
    if (![1, 2, 3, 500, 999, 1000].includes(round)) continue;
    const s = replay(events);
    s.touched = true;
    const { out } = decide(s, {}, opts);
    if (round < 1000) assert.equal(out.decision, 'block', `round ${round}`);
    else assert.match(out.systemMessage, /limit of 1000/);
    assert.equal(/rebuild it with a different idea/.test(out.reason || ''), round >= 3 && round < 1000);
  }
});

test('a message sent mid-build does not cancel the critic', () => {
  const s = session();
  s.prompt();
  s.write();
  s.prompt('also make the title bigger');
  assert.equal(s.stop().decision, 'block');
  // Nor does one sent while the critic runs in the background, or an answer to a question.
  s.stop({ background_tasks: [{ id: '1', type: 'subagent', status: 'running' }] });
  s.prompt('how is it going?');
  assert.deepEqual(s.stop(), {});
  s.stop({ last_assistant_message: 'WAITING FOR USER: red or blue?' });
  s.prompt('blue');
  s.edit('red', 'blue');
  assert.equal(s.stop().decision, 'block');
});

test('telling Claude to stop ends the loop and says the work did not pass', () => {
  const s = session();
  s.prompt();
  s.write();
  s.prompt('no just stop');
  const end = s.stop({ last_assistant_message: 'Stopped.\nSTOPPED BY USER: half built' });
  assert.equal(end.decision, undefined);
  assert.match(end.systemMessage, /NOT passed/);
  s.prompt('what time is it?');
  assert.deepEqual(s.stop(), {});
});

test('after a pass or a restart, the next request starts clean', () => {
  const s = session();
  s.prompt();
  s.write();
  s.critic(report(18));
  s.stop();
  assert.deepEqual(s.prompt('thanks'), {});
  assert.deepEqual(s.stop(), {});
  s.write();
  s.send('SessionStart', { source: 'compact' });
  assert.equal(s.stop().decision, 'block');
  s.send('SessionStart', { source: 'resume' });
  s.prompt('hi');
  assert.deepEqual(s.stop(), {});
});

test('the user sees progress, and a worse round points back to the best one', () => {
  const s = session();
  s.prompt();
  s.write();
  assert.match(s.stop().systemMessage, /round 1 of up to 1000/);
  assert.match(s.endCritic(s.startCritic(), report(15)).systemMessage, /round 1 of up to 1000 scored 75\/100/);
  const first = s.stop();
  assert.doesNotMatch(first.reason, /worse than/);
  s.edit('a', 'b');
  s.critic(report(12));
  assert.match(s.stop().reason, /worse than round 1 \(75\/100\)/);
});

const runCritic = (s, extra = {}) =>
  s.send('PreToolUse', { tool_name: 'Agent', tool_input: { subagent_type: CRITIC }, ...extra }).hookSpecificOutput;

test('the round limit holds even if Claude never tries to finish', () => {
  const s = session({ CLAUDE_PLUGIN_OPTION_MAX_ROUNDS: '2' });
  s.prompt();
  s.write();
  assert.equal(runCritic(s), undefined);
  s.critic(report(10));
  s.edit('a', 'b');
  assert.equal(runCritic(s), undefined);
  s.critic(report(10));
  s.edit('b', 'c');
  assert.equal(runCritic(s).permissionDecision, 'deny');
  assert.match(s.stop().systemMessage, /limit of 2 rounds/);
  s.prompt('ok keep going');
  assert.equal(runCritic(s), undefined);
});

test('"stop" while the critic runs in the background really stops', () => {
  const s = session();
  const running = { background_tasks: [{ id: '1', type: 'subagent', status: 'running' }] };
  s.prompt();
  s.write();
  const id = s.startCritic();
  s.stop(running);
  s.prompt('stop, forget it');
  assert.match(s.stop({ ...running, last_assistant_message: 'STOPPED BY USER: half built' }).systemMessage, /NOT passed/);
  assert.deepEqual(s.endCritic(id, report(12)), {});
  assert.deepEqual(s.stop(), {});
  s.prompt('what is 2+2?');
  assert.deepEqual(s.stop(), {});
});

test('a background pass still counts for files the shell wrote before it began', () => {
  const s = session();
  s.prompt();
  fs.writeFileSync(path.join(s.cwd, 'app.js'), BIG);
  s.send('PostToolUse', { tool_name: 'Bash', tool_input: {} });
  const id = s.startCritic();
  s.stop({ background_tasks: [{ id: '1', type: 'subagent', status: 'running' }] });
  s.endCritic(id, report(18));
  assert.match(s.stop().systemMessage, /passed with 90/);
});

test('a file the shell writes while the critic is looking cancels its pass', () => {
  const s = session();
  s.prompt();
  s.write();
  const id = s.startCritic();
  fs.writeFileSync(path.join(s.cwd, 'late.js'), BIG);
  s.send('PostToolUse', { tool_name: 'Bash', tool_input: {} });
  s.endCritic(id, report(18));
  assert.equal(s.stop().decision, 'block');
});

test('files the critic makes by itself do not cancel its pass', () => {
  const s = session();
  s.prompt();
  s.write();
  const id = s.startCritic();
  fs.writeFileSync(path.join(s.cwd, 'probe.js'), BIG);
  s.send('PostToolUse', { tool_name: 'Bash', tool_input: {}, agent_type: CRITIC, agent_id: id });
  s.endCritic(id, report(18));
  assert.match(s.stop().systemMessage, /passed/);
});

for (const how of ['Interrupt', 'StopFailure']) {
  test(`work and its round count survive ${how}, while other questions go through`, () => {
    const s = session({ CLAUDE_PLUGIN_OPTION_MAX_ROUNDS: '2' });
    s.prompt();
    s.write();
    s.critic(report(12));
    s.send(how);
    s.prompt('what is 2+2?');
    assert.deepEqual(s.stop(), {});
    s.prompt('continue but higher jump');
    s.edit('a', 'b');
    assert.match(s.stop().systemMessage, /round 2 of up to 2/);
    s.critic(report(12));
    assert.match(s.stop().systemMessage, /limit of 2 rounds/);
  });
}

test('an unrelated question after WAITING FOR USER is just answered', () => {
  const s = session();
  s.prompt();
  s.write();
  s.stop({ last_assistant_message: 'WAITING FOR USER: red or blue?' });
  s.prompt('what does CSS mean?');
  assert.deepEqual(s.stop(), {});
});

test('trying to finish again and again without doing anything ends the loop', () => {
  const s = session();
  s.prompt();
  s.write();
  for (let i = 0; i < 6; i++) assert.equal(s.stop().decision, 'block');
  const end = s.stop();
  assert.equal(end.decision, undefined);
  assert.match(end.systemMessage, /NOT passed/);
  s.prompt('what is 2+2?');
  assert.deepEqual(s.stop(), {});
});

test('fixing a blocker is never called going backwards, and rounds are counted right', () => {
  const s = session();
  s.prompt();
  s.write();
  s.critic(report(18, 1));
  s.edit('a', 'b');
  s.critic(report(16));
  assert.doesNotMatch(s.stop().reason, /worse than/);
  s.edit('b', 'c');
  s.critic(report(18));
  assert.match(s.stop().systemMessage, /on round 3/);
});

test('right after a failed round, Claude is told what to do differently', () => {
  const s = session();
  const afterCritic = (type = CRITIC) => {
    const out = s.send('PostToolUse', { tool_name: 'Agent', tool_input: { subagent_type: type } });
    return out.hookSpecificOutput?.additionalContext || '';
  };
  s.prompt();
  s.write();
  s.critic(report(15));
  assert.equal(afterCritic(), '', 'nothing to compare with after one round');
  s.edit('a', 'b');
  s.critic(report(12));
  assert.match(afterCritic(), /worse than round 1 \(75\/100\)/);
  assert.equal(afterCritic('Explore'), '', 'other agents get no critic advice');
  s.edit('b', 'c');
  s.critic(report(12));
  assert.match(afterCritic(), /not improved for 2 rounds/);
  s.edit('c', 'd');
  const id = s.startCritic();
  assert.equal(afterCritic(), '', 'no advice while a critic is still looking');
  s.endCritic(id, report(18));
  assert.equal(afterCritic(), '', 'no advice after a pass');
});

test('files a command writes in subfolders are noticed, installed packages are not', () => {
  const make = (...dir) => {
    const s = session();
    s.prompt();
    fs.mkdirSync(path.join(s.cwd, ...dir), { recursive: true });
    fs.writeFileSync(path.join(s.cwd, ...dir, 'page.html'), BIG);
    s.send('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'make' } });
    return s.stop();
  };
  assert.match(make('site', 'pages').reason || '', /critic has not seen it/);
  assert.deepEqual(make('node_modules', 'thing'), {});
});

test('if the plugin itself breaks, it steps aside instead of blocking Claude', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'yrc-data-')), 'not-a-folder');
  fs.writeFileSync(file, '');
  const stop = JSON.stringify({ session_id: 's1', hook_event_name: 'Stop' });
  for (const [input, data] of [['not json', path.dirname(file)], [stop, file]]) {
    const r = spawnSync(process.execPath, [GATE], { input, env: { ...process.env, CLAUDE_PLUGIN_DATA: data }, encoding: 'utf8' });
    // Exit code 2 would block Claude. 1 only shows a note.
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^your-result-critic: /);
  }
});
