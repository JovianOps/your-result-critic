// Background agents and commands, worktrees, reports handed in by a tool, and loops that must end.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { BIG, CRITIC, git, makeRepo, page, put, report, session, three, tmp } from './helpers.mjs';

const blocked = (out) => assert.equal(out.decision, 'block', JSON.stringify(out));
const free = (out) => assert.equal(out.decision, undefined, JSON.stringify(out));
const AGENT = { background_tasks: [{ id: 'a1', type: 'subagent', status: 'running' }] };
const wake = (s, prompt = '<task-notification>agent completed</task-notification>') => s.send('UserPromptSubmit', { source: 'system', prompt });
const handIn = (s, id, message) => s.send('PostToolUse', { tool_name: 'SubagentHandback', agent_id: id, agent_type: CRITIC, tool_input: { message } });

test('a report handed in with a tool call counts, once', () => {
  const s = session();
  s.prompt();
  s.write();
  const first = s.startCritic();
  handIn(s, first, report(14));
  assert.match(s.endCritic(first, '').systemMessage, /round 1 .*70\/100/);
  blocked(s.stop());
  const second = s.startCritic();
  handIn(s, second, report(18));
  assert.match(s.endCritic(second, 'Report delivered.').systemMessage, /round 2 .*90\/100/);
  assert.match(s.stop().systemMessage, /passed with 90\/100 on round 2/);
});

test('only the critic can hand in a score, and an old one is not used twice', () => {
  const s = session();
  s.prompt();
  s.write();
  s.send('PostToolUse', { tool_name: 'SubagentHandback', agent_id: 'x', agent_type: 'general-purpose', tool_input: { message: report(20) } });
  blocked(s.stop());
  s.send('SubagentStart', { agent_id: 'c', agent_type: CRITIC });
  handIn(s, 'c', report(18));
  s.send('SubagentStart', { agent_id: 'c', agent_type: CRITIC }); // sent a follow-up before it ended
  s.endCritic('c', 'no score this time');
  blocked(s.stop());
});

test('chatting while an agent builds does not hide its work', () => {
  const s = session();
  s.prompt();
  free(s.stop(AGENT));
  for (const [name, text] of Object.entries(three('new'))) put(s.cwd, name, text); // one long command, not finished yet
  s.prompt('how is it going?');
  free(s.stop(AGENT));
  wake(s);
  s.shell('make', { agent_id: 'a1', agent_type: 'general-purpose' });
  blocked(s.stop());
});

test('a message sent while Claude is awake again adds to the work', () => {
  const s = session();
  s.prompt();
  s.stop(AGENT);
  wake(s);
  put(s.cwd, 'a.html', page('new'));
  s.shell();
  s.prompt('also make it blue');
  blocked(s.stop());
});

test('what a background command wrote before the next message counts once it finishes well', () => {
  const start = () => {
    const s = session();
    s.prompt();
    s.shell('npm run make', { tool_response: { backgroundTaskId: 'b1' } });
    free(s.stop({ background_tasks: [{ id: 'b1', type: 'shell' }] }));
    put(s.cwd, 'a.html', page('new'));
    s.prompt('a question');
    free(s.stop({ background_tasks: [{ id: 'b1', type: 'shell' }] }));
    return s;
  };
  const done = start();
  wake(done, '<task-notification>Background command "make" completed (exit code 0)</task-notification>');
  blocked(done.stop());
  // A dev server that is stopped later wrote nothing, so that was the user's own edit.
  const server = start();
  server.prompt('thanks');
  free(server.stop());
  wake(server, '<task-notification>Background command "other" completed (exit code 0)</task-notification>');
  free(server.stop());
});

test('the loop ends even if Claude does something small before every attempt', () => {
  const attempts = (between, rounds = 0) => {
    const s = session({ CLAUDE_PLUGIN_OPTION_MAX_ROUNDS: '2' });
    s.prompt();
    s.write();
    if (rounds) s.critic(report(14));
    let n = 0;
    let out;
    while ((out = s.stop()).decision && n < 20) { n += 1; between(s, n); }
    assert.match(out.systemMessage, /NOT passed/);
    return n;
  };
  assert.equal(attempts((s) => s.shell('git status')), 12);
  assert.equal(attempts((s, n) => s.edit('a', `b${n}`), 1), 12);
});

test('work from a worktree that was merged and removed still needs the critic', () => {
  const s = session();
  makeRepo(s.cwd);
  s.prompt();
  const tree = path.join(s.cwd, '.claude', 'worktrees', 'x');
  git(s.cwd, ['worktree', 'add', '-q', '-b', 'x', tree]);
  for (const [name, text] of Object.entries(three('new'))) put(tree, name, text);
  git(tree, ['add', '.']);
  git(tree, ['commit', '-qm', 'work']);
  s.shell('git commit', { cwd: tree, agent_id: 'a1' });
  git(s.cwd, ['merge', '-q', 'x']);
  git(s.cwd, ['worktree', 'remove', '--force', tree]);
  git(s.cwd, ['branch', '-qd', 'x']);
  s.shell('git merge');
  blocked(s.stop());
});

test('squashing in a branch that was just fetched is free, also after the commit', () => {
  const other = makeRepo(tmp());
  const s = session();
  git(s.cwd, ['clone', '-q', other, '.']);
  git(other, ['checkout', '-qb', 'feature']);
  for (const [name, text] of Object.entries(three('theirs'))) put(other, name, text);
  git(other, ['add', '.']);
  git(other, ['commit', '-qm', 'theirs']);
  s.prompt();
  git(s.cwd, ['pull', '-q', '--squash', 'origin', 'feature']);
  s.shell('git pull --squash');
  free(s.stop({ last_assistant_message: 'WAITING FOR USER: commit?' }));
  git(s.cwd, ['commit', '-qm', 'squashed']);
  s.shell('git commit');
  free(s.stop());
});

test("Claude's own work stays its own after it was pushed and fetched", () => {
  const other = tmp();
  git(other, ['init', '-q', '--bare', '-b', 'main']);
  const s = session();
  makeRepo(s.cwd);
  git(s.cwd, ['remote', 'add', 'origin', other]);
  s.prompt();
  for (const [name, text] of Object.entries(three('mine'))) put(s.cwd, name, text);
  git(s.cwd, ['add', '.']);
  git(s.cwd, ['commit', '-qm', 'mine']);
  git(s.cwd, ['push', '-q', 'origin', 'main']);
  git(s.cwd, ['pull', '-q', 'origin', 'main']);
  s.shell('git push && git pull');
  blocked(s.stop());
});

test('deleting part of the work cancels its pass, moving or switching away does not', () => {
  const start = (repo) => {
    const s = session();
    if (repo) makeRepo(s.cwd);
    s.prompt();
    put(s.cwd, 'index.html', BIG);
    put(s.cwd, 'game.js', page('game'));
    s.shell();
    if (repo) { git(s.cwd, ['checkout', '-qb', 'game']); git(s.cwd, ['add', '.']); git(s.cwd, ['commit', '-qm', 'game']); }
    s.critic(report(18));
    return s;
  };
  const gone = start();
  fs.unlinkSync(path.join(gone.cwd, 'game.js'));
  gone.shell('rm game.js');
  blocked(gone.stop());
  const moved = start();
  fs.mkdirSync(path.join(moved.cwd, 'src'));
  fs.renameSync(path.join(moved.cwd, 'game.js'), path.join(moved.cwd, 'src', 'game.js'));
  moved.shell('mv game.js src');
  assert.match(moved.stop().systemMessage, /passed with 90/);
  const switched = start(true);
  git(switched.cwd, ['checkout', '-q', 'main']);
  switched.shell('git checkout main');
  assert.match(switched.stop().systemMessage, /passed with 90/);
  const removed = start(true);
  git(removed.cwd, ['rm', '-q', 'game.js']);
  git(removed.cwd, ['commit', '-qm', 'less']);
  removed.shell('git rm');
  blocked(removed.stop());
});

test('writing a whole file again with one word changed is a tiny change', () => {
  const s = session();
  put(s.cwd, 'index.html', page('old', 300));
  s.prompt();
  const text = page('old', 300).replace('old 7<', 'new 7<');
  put(s.cwd, 'index.html', text);
  s.write('index.html', text);
  free(s.stop());
  s.prompt();
  put(s.cwd, 'index.html', page('new', 300));
  s.write('index.html', page('new', 300));
  blocked(s.stop());
});

test('starting in the home folder says what it means', () => {
  const s = session({ CLAUDE_PROJECT_DIR: os.homedir() });
  assert.match(s.send('SessionStart', { source: 'startup', model: 'claude-opus-5-6' }).systemMessage, /home folder/);
  assert.doesNotMatch(session().send('SessionStart', { source: 'startup', model: 'claude-opus-5-6' }).systemMessage, /home folder/);
});
