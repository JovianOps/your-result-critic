// The score card: made when asked, with nothing private on it, and no internet needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { card, cleanNote, pickRows } from '../scripts/card.mjs';
import { HAND } from '../scripts/hand.mjs';
import { report, session } from './helpers.mjs';

const ask = (s) => s.prompt('critic card').hookSpecificOutput.additionalContext;
const cardsIn = (s) => path.join(s.sessions, '..', 'cards');
const made = (s) => { const [name] = fs.readdirSync(cardsIn(s)); return fs.readFileSync(path.join(cardsIn(s), name), 'utf8'); };
const dataIn = (html) => JSON.parse(html.match(/^const card = (.*);$/m)[1]);

test('without a score there is no card', () => {
  const s = session();
  assert.match(ask(s), /not scored anything/);
  assert.ok(!fs.existsSync(cardsIn(s)));
});

test('the card shows every round, during the work and after it passed', () => {
  const s = session();
  s.prompt();
  s.write();
  s.critic(`${report(14, 1)}\nCARD: three cards. again.`);
  assert.match(ask(s), /ready: .*\.html/);
  assert.equal(dataIn(made(s)).pass, false);
  fs.rmSync(cardsIn(s), { recursive: true });
  s.write();
  s.critic(report(18));
  assert.match(s.stop().systemMessage, /critic card/);
  s.prompt('thanks');
  s.stop();
  ask(s);
  const { rows, pass, project } = dataIn(made(s));
  assert.deepEqual(rows.map((r) => [r.total, r.note]), [[70, 'three cards. again.'], [90, 'fine. ship it.']]);
  assert.equal(pass, true);
  assert.equal(project, path.basename(s.cwd));
  assert.ok(!made(s).includes(path.dirname(s.cwd)), 'no folder path');
});

test('asking for a card does not restart unfinished work', () => {
  const s = session();
  s.prompt();
  s.write();
  s.critic(report(14));
  s.stop({ last_assistant_message: 'WAITING FOR USER: which one?' });
  ask(s);
  s.shell('open card.html');
  assert.equal(s.stop().decision, undefined);
});

test('many rounds fit, and odd names and notes stay harmless', () => {
  const rounds = Array.from({ length: 41 }, (_, i) => ({ total: 50 + i, blockers: 0, pass: i === 40, note: '' }));
  assert.deepEqual(pickRows(rounds).map((r) => r.skipped ?? r.round), [1, 2, 37, 40, 41]);
  assert.equal(pickRows(rounds.slice(0, 5)).length, 5);
  const html = card({ project: '</script><img src=x>', rounds: [{ total: 60, blockers: 1, pass: false, note: '</script><script>alert(1)</script>' }] });
  assert.equal(html.match(/<script>/g).length, 1);
  assert.doesNotMatch(html, /<img/);
  assert.match(dataIn(html).rows[0].note, /^<\/script>/);
  assert.ok([...cleanNote(`“so — long”\n${'word '.repeat(40)}`)].length <= 51);
});

test('the card loads nothing from the internet', () => {
  const html = card({ project: 'x', rounds: [{ total: 90, blockers: 0, pass: true, note: '' }] });
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /https?:|url\(|import /);
});

test('the handwriting has every letter, digit and common mark', () => {
  for (const c of 'abcdefghijklmnopqrstuvwxyz0123456789 .,:;?!\'"-/+=%&()$#') assert.ok(HAND[c], c);
});
