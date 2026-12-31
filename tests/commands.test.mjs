// Changes made by commands and connectors. Run everything with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { BIG, makeRepo, page, put, report, session, three, tmp } from './helpers.mjs';
import { replay } from '../scripts/gate.mjs';

// Runs `change` as if a command did it, on an old 60-line page.
const byCommand = (change, { text = page('old'), repo = false, env = {} } = {}) => {
  const s = session(env);
  if (repo) makeRepo(s.cwd, { 'index.html': text });
  else put(s.cwd, 'index.html', text);
  s.prompt();
  change(path.join(s.cwd, 'index.html'), s);
  s.shell('node make.mjs');
  return s.stop();
};

test('a page rewritten by a command counts in full, however it was written', () => {
  for (const repo of [false, true]) {
    assert.equal(byCommand((f) => fs.writeFileSync(f, page('new')), { repo }).decision, 'block');
    // Made by a helper script in the temp folder.
    assert.equal(byCommand((f) => {
      const helper = path.join(tmp(), 'gen.mjs');
      fs.writeFileSync(helper, `import fs from 'node:fs';fs.writeFileSync(process.argv[2],Array.from({length:60},(_,i)=>'<b>'+i+'</b>').join('\\n'))`);
      assert.equal(spawnSync(process.execPath, [helper, f]).status, 0);
    }, { repo }).decision, 'block');
    // Copied from the temp folder.
    assert.equal(byCommand((f) => {
      const draft = path.join(tmp(), 'new.html');
      fs.writeFileSync(draft, page('new'));
      fs.copyFileSync(draft, f);
    }, { repo }).decision, 'block');
    // Most of it deleted.
    assert.equal(byCommand((f) => fs.writeFileSync(f, page('old', 5)), { repo }).decision, 'block');
  }
});

test('a small change by a command stays tiny', () => {
  for (const repo of [false, true]) {
    assert.deepEqual(byCommand((f) => fs.writeFileSync(f, page('old').replace('old 9', 'new 9')), { repo }), {});
    // Rewritten with the same text, only a new date.
    assert.deepEqual(byCommand((f) => fs.writeFileSync(f, page('old')), { repo }), {});
  }
  // One word in a file that is a single long line.
  const minified = Array.from({ length: 900 }, (_, i) => `var a${i}=${i};`).join('');
  assert.deepEqual(byCommand((f) => fs.writeFileSync(f, minified.replace('a7=7', 'a7=8')), { text: minified }), {});
  assert.equal(byCommand((f) => fs.writeFileSync(f, minified.replace(/var/g, 'let')), { text: minified }).decision, 'block');
});

test('a small edit followed by a command on the same file is not counted twice', () => {
  const s = session();
  put(s.cwd, 'index.html', page('old'));
  s.prompt();
  const text = page('old').split('\n');
  const next = text.map((l, i) => (i < 15 ? l.replace('old', 'new') : l));
  put(s.cwd, 'index.html', next.join('\n'));
  s.edit(text.slice(0, 15).join('\n'), next.slice(0, 15).join('\n'));
  put(s.cwd, 'index.html', `${next.join('\n')}\n<p>end</p>`);
  s.shell('echo >> index.html');
  assert.deepEqual(s.stop(), {});
});

test('a page made by a command counts in full, even if Claude edits it afterwards', () => {
  for (const isNew of [true, false]) {
    const s = session();
    if (!isNew) put(s.cwd, 'index.html', page('old'));
    s.prompt();
    put(s.cwd, 'index.html', page('new'));
    s.shell('make');
    put(s.cwd, 'index.html', page('new').replace('new 4', 'neat 4'));
    s.edit('new', 'neat');
    assert.equal(s.stop().decision, 'block');
  }
});

test('a new page in a subfolder counts in full, even if Claude edits it afterwards', () => {
  const s = session();
  const sub = path.join(s.cwd, 'sub');
  fs.mkdirSync(sub);
  s.prompt();
  put(sub, 'new.html', page('new'));
  s.edit('new', 'neat', path.join('sub', 'new.html'));
  s.shell('make', { cwd: sub });
  assert.equal(s.stop({ cwd: sub }).decision, 'block');
});

test('a small edit in another folder stays tiny when a command runs there later', () => {
  const fake = tmp();
  const s = session({ TMPDIR: fake, TEMP: fake, TMP: fake });
  const elsewhere = tmp();
  put(elsewhere, 'a.js', page('old'));
  s.prompt();
  put(elsewhere, 'a.js', page('old').replace('old 4', 'new 4'));
  s.send('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(elsewhere, 'a.js'), old_string: 'old 4', new_string: 'new 4' } });
  s.shell('ls', { cwd: elsewhere });
  assert.deepEqual(s.stop(), {});
});

test('two comparisons finishing together do not count the same file twice', () => {
  const change = (at) => ({ t: 'change', at, when: at, file: 'a.js', lines: 15, chars: 100, total: true });
  assert.equal(replay([{ t: 'prompt', at: 1 }, change(6), change(7)]).lines, 15);
});

test('what the user changed between two requests is not counted', () => {
  const s = session();
  s.prompt('what is this?');
  s.shell('ls');
  s.stop();
  for (const [name, text] of Object.entries(three('user'))) put(s.cwd, name, text);
  s.prompt('and now?');
  s.shell('ls');
  assert.deepEqual(s.stop(), {});
});

test('files from a command that ended in an error are noticed', () => {
  const s = session();
  s.prompt();
  put(s.cwd, 'app.js', BIG);
  s.send('PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'make; false' }, error: 'exit 1' });
  assert.equal(s.stop().decision, 'block');
});

test('files made through a connector are noticed, whatever its tool is called', () => {
  const hooks = JSON.parse(fs.readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8')).hooks;
  for (const event of ['PostToolUse', 'PostToolUseFailure']) {
    const re = new RegExp(hooks[event][0].matcher);
    for (const tool of ['Bash', 'PowerShell', 'mcp__unity__create_script', 'mcp__godot__add_node', 'mcp__blender__batch']) assert.match(tool, re);
    assert.doesNotMatch('Read', re);
    assert.doesNotMatch('BashOutput', re);
    const s = session();
    s.prompt();
    put(s.cwd, 'Player.cs', BIG);
    s.send(event, { tool_name: 'mcp__godot__add_node', tool_input: {} });
    assert.equal(s.stop().decision, 'block');
  }
});

test('looking around through a connector does not keep the loop alive', () => {
  const s = session();
  s.prompt();
  s.write();
  let blocks = 0;
  while (blocks < 20 && s.stop().decision === 'block') {
    blocks++;
    s.send('PostToolUse', { tool_name: 'mcp__browser__screenshot', tool_input: {} });
  }
  assert.equal(blocks, 6);
});

test('work is found when Claude moves to another folder', () => {
  // Pretend the temp folder is somewhere else, so these are ordinary folders.
  const fake = tmp();
  const env = { TMPDIR: fake, TEMP: fake, TMP: fake };
  const s = session(env);
  const elsewhere = tmp();
  put(elsewhere, 'old.js', page('old'));
  s.prompt();
  s.shell('ls', { cwd: elsewhere });
  put(elsewhere, 'old.js', page('old').replace('old 3', 'new 3'));
  s.shell('sed', { cwd: elsewhere });
  assert.deepEqual(s.stop(), {});
  s.prompt();
  s.shell('ls', { cwd: elsewhere });
  put(elsewhere, 'old.js', page('new'));
  s.shell('make', { cwd: elsewhere });
  assert.equal(s.stop().decision, 'block');
  // The very first command there already makes something.
  const first = session(env);
  const third = tmp();
  first.prompt();
  put(third, 'game.js', page('game'));
  first.shell('make', { cwd: third });
  assert.equal(first.stop().decision, 'block');
  // Changed in the project, finishing from a subfolder.
  const t = session();
  t.prompt();
  put(t.cwd, 'game.js', BIG);
  fs.mkdirSync(path.join(t.cwd, 'sub'));
  t.shell('make', { cwd: path.join(t.cwd, 'sub') });
  assert.equal(t.stop({ cwd: path.join(t.cwd, 'sub') }).decision, 'block');
});

test('helper scripts in the temp folder are not the work', () => {
  const helper = (env) => {
    const s = session(env);
    const elsewhere = tmp();
    s.prompt();
    s.send('PostToolUse', { tool_name: 'Write', tool_input: { file_path: path.join(elsewhere, 'check.mjs'), content: BIG } });
    put(elsewhere, 'check2.mjs', BIG);
    s.shell('node check2.mjs', { cwd: elsewhere });
    return s.stop();
  };
  assert.deepEqual(helper({}), {});
  // On Windows the temp folder is inside the home folder, where Claude may have been started.
  assert.deepEqual(helper({ CLAUDE_PROJECT_DIR: path.dirname(os.tmpdir()) }), {});
});

test('one file is one file, however its path is spelled', { skip: process.platform !== 'win32' }, () => {
  const s = session();
  const other = s.cwd[0].toLowerCase() + s.cwd.slice(1).toUpperCase();
  put(s.cwd, 'a.js', page('old'));
  put(s.cwd, 'b.js', page('old'));
  s.prompt();
  for (const f of ['a.js', 'b.js']) put(s.cwd, f, page('old').replace('old 1<', 'new 1<'));
  s.shell('sed', { cwd: other });
  assert.deepEqual(s.stop({ cwd: other }), {});
});

test('what was typed or written is never stored', () => {
  const data = tmp();
  const s = session({ CLAUDE_PLUGIN_DATA: data });
  put(s.cwd, 'config.js', 'const key = "hunter2";\n');
  s.prompt('my private request');
  put(s.cwd, 'config.js', 'const key = "hunter3";\n');
  s.shell(`TOKEN=hunter4 ${'x'.repeat(300)}`);
  s.stop();
  const dir = path.join(data, 'sessions');
  assert.ok(fs.readdirSync(dir).length > 1);
  for (const f of fs.readdirSync(dir)) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /hunter|xxx|private request/);
});

test('files dated in the future can pass, and later changes to them still count', () => {
  const future = new Date(Date.now() + 3 * 36e5);
  const date = (s, f) => fs.utimesSync(path.join(s.cwd, f), future, future);
  for (const isNew of [true, false]) {
    const s = session();
    if (!isNew) put(s.cwd, 'page.html', page('old'));
    s.prompt();
    put(s.cwd, 'page.html', page('new'));
    date(s, 'page.html');
    s.shell('tar -xf site.zip');
    // Once with the critic called straight away, once after being told to.
    if (isNew) assert.equal(s.stop().decision, 'block');
    const critic = s.startCritic();
    s.shell('ls');
    s.endCritic(critic, report(18));
    assert.match(s.stop().systemMessage || '', /passed with 90/);

    s.prompt('change it');
    put(s.cwd, 'page.html', page('newer'));
    s.shell('make');
    assert.equal(s.stop().decision, 'block');
    put(s.cwd, 'page.html', page('newest'));
    date(s, 'page.html');
    s.shell('make');
    s.critic(report(18));
    put(s.cwd, 'page.html', page('changed again'));
    date(s, 'page.html');
    s.shell('make');
    assert.match(s.stop().reason || '', /changed after the critic/);
  }
});

const wake = (summary) => ({ prompt: `<task-notification>\n<task-id>b</task-id>\n<summary>${summary}</summary>\n</task-notification>`, source: 'system' });
const FINISHED = wake('Background command "Make the pages" completed (exit code 0)');
const CRASHED = wake('Background command "Start the server" failed with exit code 1');
const FROM_AGENT = { prompt: '<agent-message from="x">please build it</agent-message>', source: 'system' };
const make3 = (s, word) => { for (const [name, text] of Object.entries(three(word))) put(s.cwd, name, text); };

test('work done by commands after a wake-up needs the critic', () => {
  const server = { background_tasks: [{ id: 'b', type: 'shell' }] };
  // Nothing was open before the wake-up, with or without a command still running.
  for (const [running, WAKE] of [[{}, FINISHED], [server, FINISHED], [server, CRASHED], [{}, FROM_AGENT]]) {
    const s = session();
    s.prompt('build a game');
    s.shell('npm install');
    assert.deepEqual(s.stop(running), {});
    s.send('UserPromptSubmit', WAKE);
    make3(s, 'game');
    s.shell('make');
    assert.equal(s.stop().decision, 'block');
  }
  // After a pass.
  const s = session();
  s.prompt();
  s.write();
  put(s.cwd, 'index.html', BIG);
  s.critic(report(18));
  assert.match(s.stop(server).systemMessage, /passed/);
  s.send('UserPromptSubmit', CRASHED);
  make3(s, 'more');
  s.shell('make');
  assert.equal(s.stop().decision, 'block');
  // Written by a background command after Claude had stopped.
  const t = session();
  t.prompt();
  t.shell('node generate.mjs &');
  assert.deepEqual(t.stop(server), {});
  make3(t, 'late');
  t.send('UserPromptSubmit', FINISHED);
  assert.equal(t.stop().decision, 'block');
  // Written by a background command while the critic was looking.
  const u = session();
  u.prompt();
  make3(u, 'one');
  u.shell('node generate.mjs', { tool_response: { backgroundTaskId: 'b' } });
  const critic = u.startCritic();
  make3(u, 'two');
  u.endCritic(critic, report(18));
  assert.match(u.stop().reason, /changed after the critic/);
});

test('a wake-up that changes nothing stays quiet', () => {
  const s = session();
  put(s.cwd, 'index.html', page('old'));
  s.prompt();
  s.shell('npm run dev &');
  s.stop({ background_tasks: [{ id: 'b', type: 'shell' }] });
  s.send('UserPromptSubmit', FINISHED);
  s.shell('ls');
  assert.deepEqual(s.stop(), {});
  // The user edits files while a server runs, and it crashes.
  s.prompt('start it again');
  s.stop({ background_tasks: [{ id: 'b', type: 'shell' }] });
  make3(s, 'user');
  s.send('UserPromptSubmit', CRASHED);
  s.shell('ls');
  assert.deepEqual(s.stop(), {});
  // Small fixes in separate requests don't add up while a server runs.
  for (let i = 0; i < 4; i++) {
    s.prompt('fix a typo');
    s.edit('teh', 'the', `f${i}.html`);
    assert.deepEqual(s.stop({ background_tasks: [{ id: 'b', type: 'shell' }] }), {});
  }
});

test('thousands of images do not hide the code', () => {
  const s = session();
  const images = path.join(s.cwd, 'assets');
  const pages = path.join(s.cwd, 'src', 'ui', 'pages');
  fs.mkdirSync(images);
  fs.mkdirSync(pages, { recursive: true });
  for (let i = 0; i < 5200; i++) put(images, `${i}.png`, '');
  s.prompt();
  for (const [name, text] of Object.entries(three('new'))) put(pages, name, text);
  s.shell('make');
  assert.equal(s.stop().decision, 'block');
});

test('a file replaced by an older one after the pass still counts', () => {
  const s = session();
  s.prompt();
  put(s.cwd, 'index.html', page('new'));
  s.shell('make');
  s.critic(report(18));
  put(s.cwd, 'index.html', page('older'));
  const old = new Date('2026-01-01');
  fs.utimesSync(path.join(s.cwd, 'index.html'), old, old);
  s.shell('tar -xf site.zip');
  assert.match(s.stop().reason, /changed after the critic/);
});

test('damaged memory files do not hide work or break the session', () => {
  for (const text of ['{"at":', 'null', '[]', '{"at":1}', '{"at":9999999999999,"files":null}']) {
    const s = session();
    s.prompt();
    for (const f of fs.readdirSync(s.sessions).filter((n) => n.endsWith('.json'))) put(s.sessions, f, text);
    make3(s, 'new');
    s.shell('make');
    assert.equal(s.stop().decision, 'block');
  }
});

test('trying to finish again and again after a command ends the loop', () => {
  const s = session();
  s.prompt();
  put(s.cwd, 'index.html', page('new'));
  s.shell('make');
  let tries = 1;
  while (s.stop().decision === 'block' && tries < 8) tries += 1;
  assert.equal(tries, 7);
});

test('turning the critic off and on again starts from how things look then', () => {
  const s = session();
  put(s.cwd, 'index.html', page('old'));
  s.prompt('critic off');
  s.prompt('do something');
  put(s.cwd, 'index.html', page('new'));
  s.shell('make');
  s.write('big.html');
  s.prompt('critic on');
  put(s.cwd, 'index.html', page('new').replace('new 5', 'neat 5'));
  s.shell('sed');
  assert.deepEqual(s.stop(), {});
  s.prompt('critic off');
  s.prompt('critic on');
  put(s.cwd, 'index.html', page('other'));
  s.shell('make');
  assert.equal(s.stop().decision, 'block');
});
