// Shared by the test files: pretends to be Claude Code and runs the real script.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const GATE = fileURLToPath(new URL('../scripts/gate.mjs', import.meta.url));
export const CRITIC = 'your-result-critic:critic';
export const BIG = Array(60).fill('<p>hello</p>').join('\n');
export const report = (n, blockers = 0) =>
  `Problems...\n\nSCORES: works=${n} request=${n} original=${n} craft=${n} complete=${n}\nBLOCKERS: ${blockers}\nTESTED: yes, opened it\nSUMMARY: ok`;

export function session(env = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'yrc-data-'));
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'yrc work-'));
  let n = 0;
  const send = (hook_event_name, extra = {}) => {
    const r = spawnSync(process.execPath, [GATE], {
      input: JSON.stringify({ session_id: 's1', cwd, hook_event_name, ...extra }),
      env: { ...process.env, CLAUDE_PLUGIN_DATA: data, CLAUDE_PROJECT_DIR: cwd, ...env }, encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout) : {};
  };
  return {
    cwd, send, sessions: path.join(data, 'sessions'),
    env: (more) => Object.assign(env, more),
    prompt: (prompt = 'build it', extra = {}) => send('UserPromptSubmit', { prompt, source: 'user', ...extra }),
    write: (file = 'index.html', content = BIG, extra = {}) => send('PostToolUse', { tool_name: 'Write', tool_input: { file_path: path.join(cwd, file), content }, ...extra }),
    edit: (a, b, file = 'index.html') => send('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: path.join(cwd, file), old_string: a, new_string: b } }),
    startCritic: () => { const id = `c${++n}`; send('SubagentStart', { agent_id: id, agent_type: CRITIC }); return id; },
    endCritic: (id, text) => send('SubagentStop', { agent_id: id, agent_type: CRITIC, last_assistant_message: text }),
    shell: (command = 'make', extra = {}) => send('PostToolUse', { tool_name: 'Bash', tool_input: { command }, ...extra }),
    critic(text) { this.endCritic(this.startCritic(), text); },
    stop: (extra = {}) => send('Stop', { last_assistant_message: 'Done!', background_tasks: [], ...extra }),
  };
}

export const git = (dir, args, date) => {
  const r = spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...args], {
    encoding: 'utf8', env: { ...process.env, ...(date && { GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date }) },
  });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};
export const OLD = '2026-01-01T00:00:00Z';
export const tmp = (name = 'yrc-other-') => fs.mkdtempSync(path.join(os.tmpdir(), name));
export const put = (dir, name, text) => fs.writeFileSync(path.join(dir, name), text);
export const page = (word, lines = 60) => Array.from({ length: lines }, (_, i) => `<p>${word} ${i}</p>`).join('\n');
export const makeRepo = (dir, files = { 'app.js': page('old') }, date = OLD) => {
  git(dir, ['init', '-q', '-b', 'main']);
  for (const [name, text] of Object.entries(files)) put(dir, name, text);
  git(dir, ['add', '.']);
  git(dir, ['commit', '-qm', 'old'], date);
  return dir;
};
export const three = (word) => ({ 'a.js': page(word), 'b.js': page(word), 'c.js': page(word) });
