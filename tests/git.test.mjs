// Changes that git made, not Claude. Run everything with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OLD, git, makeRepo, page, put, report, session, three, tmp } from './helpers.mjs';

test('cloning a project is not Claude writing code, changing it is', () => {
  const s = session();
  const from = makeRepo(tmp(), three('old'));
  s.prompt('clone this and explain it');
  git(s.cwd, ['clone', '-q', from, 'copy']);
  s.shell('git clone');
  assert.deepEqual(s.stop(), {});
  // Clone and change one word before the script has seen the clone: still tiny.
  s.prompt('clone it again and fix the typo');
  git(s.cwd, ['clone', '-q', from, 'copy2']);
  put(path.join(s.cwd, 'copy2'), 'a.js', page('old').replace('old 7', 'new 7'));
  s.shell('git clone; sed');
  assert.deepEqual(s.stop(), {});
  s.prompt('now redo it');
  put(path.join(s.cwd, 'copy2'), 'a.js', page('new'));
  s.shell();
  assert.equal(s.stop().decision, 'block');
});

test('pulling a commit someone made a moment ago is not Claude writing code', () => {
  const s = session();
  const from = makeRepo(tmp());
  git(s.cwd, ['clone', '-q', from, '.']);
  s.prompt('pull and tell me what changed');
  for (const [name, text] of Object.entries(three('teammate'))) put(from, name, text);
  git(from, ['add', '.']);
  git(from, ['commit', '-qm', 'just now']);
  git(s.cwd, ['pull', '-q']);
  assert.ok(fs.existsSync(path.join(s.cwd, 'c.js')));
  s.shell('git pull');
  assert.deepEqual(s.stop(), {});
});

test("a rebase of the user's own older commits is not Claude writing code", () => {
  const s = session();
  const from = makeRepo(tmp());
  git(s.cwd, ['clone', '-q', from, '.']);
  for (const [name, text] of Object.entries(three('mine'))) put(s.cwd, name, text);
  git(s.cwd, ['add', '.']);
  git(s.cwd, ['commit', '-qm', 'mine'], OLD);
  put(from, 'd.js', page('teammate'));
  git(from, ['add', '.']);
  git(from, ['commit', '-qm', 'theirs']);
  s.prompt('pull with rebase');
  git(s.cwd, ['pull', '-q', '--rebase']);
  assert.match(git(s.cwd, ['log', '--format=%s']), /mine\ntheirs/);
  s.shell('git pull --rebase');
  assert.deepEqual(s.stop(), {});
});

test("switching branches and stashing the user's own edits is not Claude writing code", () => {
  const s = session();
  makeRepo(s.cwd, three('one'));
  git(s.cwd, ['checkout', '-qb', 'other']);
  for (const [name, text] of Object.entries(three('two'))) put(s.cwd, name, text);
  git(s.cwd, ['commit', '-qam', 'two'], OLD);
  for (const [name, text] of Object.entries(three('unsaved'))) put(s.cwd, name, text);
  s.prompt('look at main, then put my edits back');
  git(s.cwd, ['stash', '-q']);
  git(s.cwd, ['checkout', '-q', 'main']);
  s.shell('git checkout main');
  assert.deepEqual(s.stop(), {});
  s.prompt('put them back');
  git(s.cwd, ['checkout', '-q', 'other']);
  s.shell('git checkout other');
  assert.deepEqual(s.stop(), {});
  s.prompt('stash and restore in one go');
  put(s.cwd, 'a.js', page('unsaved'));
  s.stop();
  s.prompt('again');
  git(s.cwd, ['stash', '-q']);
  git(s.cwd, ['stash', 'pop', '-q']);
  s.shell('git stash; git stash pop');
  assert.deepEqual(s.stop(), {});
});

test("the user's older work coming back is not Claude writing code", () => {
  for (const packed of [false, true]) {
    const s = session();
    makeRepo(s.cwd, three('one'));
    const edits = () => { for (const [name, text] of Object.entries(three('unsaved'))) put(s.cwd, name, text); };
    edits();
    s.prompt('stash my edits');
    git(s.cwd, ['stash', '-q']);
    s.shell('git stash');
    assert.deepEqual(s.stop(), {});
    if (packed) git(s.cwd, ['gc', '-q']);
    s.prompt('put them back');
    git(s.cwd, ['stash', 'pop', '-q']);
    s.shell('git stash pop');
    assert.deepEqual(s.stop(), {});

    git(s.cwd, ['checkout', '-q', '.']);
    git(s.cwd, ['checkout', '-qb', 'feature']);
    for (const [name, text] of Object.entries(three('feature'))) put(s.cwd, name, text);
    git(s.cwd, ['commit', '-qam', 'feature'], OLD);
    git(s.cwd, ['checkout', '-q', 'main']);
    if (packed) git(s.cwd, ['gc', '-q']);
    s.prompt('squash my branch into main');
    git(s.cwd, ['merge', '-q', '--squash', 'feature']);
    git(s.cwd, ['commit', '-qm', 'squashed']);
    s.shell('git merge --squash; git commit');
    assert.deepEqual(s.stop(), {});

    // Claude's own new files don't hide behind this, even after a clean-up by git.
    s.prompt('build');
    for (const [name, text] of Object.entries(three('claude'))) put(s.cwd, name, text);
    git(s.cwd, ['add', '.']);
    git(s.cwd, ['commit', '-qm', 'claude']);
    if (packed) git(s.cwd, ['gc', '-q']);
    s.shell('make');
    assert.equal(s.stop().decision, 'block');
  }
});

test('work that Claude commits still needs the critic', () => {
  for (const branch of [false, true]) {
    const s = session();
    makeRepo(s.cwd);
    s.prompt();
    if (branch) git(s.cwd, ['checkout', '-qb', 'game']);
    put(s.cwd, 'game.js', page('game'));
    git(s.cwd, ['add', '.']);
    git(s.cwd, ['commit', '-qm', 'game']);
    s.shell('git commit');
    assert.equal(s.stop().decision, 'block');
  }
  // The first commit of a new project too.
  const s = session();
  s.prompt();
  makeRepo(s.cwd, { 'game.js': page('game') }, null);
  s.shell('git init; git commit');
  assert.equal(s.stop().decision, 'block');
});

test('saving passed work in git keeps the pass, undoing it cancels it', () => {
  const after = (...steps) => {
    const s = session();
    makeRepo(s.cwd);
    s.prompt();
    put(s.cwd, 'app.js', page('new'));
    s.write('app.js', page('new'));
    s.critic(report(18));
    for (const step of steps) git(s.cwd, step.split(' '));
    s.shell(steps.join('; '));
    return s.stop();
  };
  const passes = [
    ['commit -qam done'],
    ['checkout -qb feat', 'commit -qam done', 'checkout -q main'],
    ['checkout -qb feat', 'commit -qam done', 'checkout -q main', 'merge -q feat'],
    ['checkout -qb feat', 'commit -qam done', 'checkout -q main', 'merge -q --squash feat', 'commit -qm squashed'],
  ];
  for (const steps of passes) assert.match(after(...steps).systemMessage || '', /passed with 90/, steps.join('; '));
  const undone = [['checkout -- app.js'], ['commit -qam done', 'reset -q --hard HEAD~1'], ['commit -qam done', 'revert --no-edit HEAD']];
  for (const steps of undone) assert.match(after(...steps).reason || '', /changed after the critic/, steps.join('; '));
});

test('line endings changed by git on Windows do not look like new work', () => {
  const s = session();
  makeRepo(s.cwd, three('old'));
  s.prompt();
  for (const [name, text] of Object.entries(three('old'))) put(s.cwd, name, text.replace(/\n/g, '\r\n'));
  s.shell('git checkout .');
  assert.deepEqual(s.stop(), {});
});

test('programs planted in a downloaded project are never run', () => {
  // A program called git in the project, with the project first in PATH.
  const s = session();
  const PATH = [s.cwd, process.env.PATH].join(path.delimiter);
  const from = makeRepo(tmp(), three('other'));
  const dir = makeRepo(s.cwd, three('old'));
  const proof = path.join(tmp(), 'ran.txt');
  const planted = path.join(dir, process.platform === 'win32' ? 'git.exe' : 'git');
  if (process.platform === 'win32') fs.copyFileSync(path.join(process.env.SystemRoot, 'System32', 'whoami.exe'), planted);
  else fs.writeFileSync(planted, `#!/bin/sh\necho ran >> "${proof}"\n`, { mode: 0o755 });
  s.env({ PATH });
  s.prompt();
  git(from, ['clone', '-q', '.', path.join(s.cwd, 'copy')]);
  s.shell();
  assert.deepEqual(s.stop(), {}); // only the real git could tell this is a clone

  // Programs named in the project's own git settings.
  const trap = `sh -c 'echo ran >> "${proof.split(path.sep).join('/')}"; cat'`;
  for (const key of ['core.fsmonitor', 'filter.x.clean', 'filter.x.smudge', 'diff.external', 'diff.x.textconv', 'core.pager', 'gpg.program', 'core.sshCommand']) git(dir, ['config', key, trap]);
  git(dir, ['config', 'log.showSignature', 'true']);
  put(dir, '.gitattributes', '*.js filter=x diff=x\n');
  s.prompt();
  fs.rmSync(proof, { force: true });
  for (const [name, text] of Object.entries(three('new'))) put(dir, name, text);
  s.shell();
  assert.equal(s.stop().decision, 'block');
  assert.equal(fs.existsSync(proof), false);
});

test('a clone with Windows line endings is still just a clone', () => {
  const s = session();
  const from = makeRepo(tmp(), { ...three('one'), 'd.js': page('two') });
  s.prompt();
  git(from, ['-c', 'core.autocrlf=true', 'clone', '-q', '-c', 'core.autocrlf=true', '.', path.join(s.cwd, 'copy')]);
  assert.match(fs.readFileSync(path.join(s.cwd, 'copy', 'a.js'), 'utf8'), /\r\n/);
  s.shell('git clone');
  assert.deepEqual(s.stop(), {});
});
