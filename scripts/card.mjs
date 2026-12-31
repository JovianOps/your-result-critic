// The score card: a page that draws every round as a picture you can save and post.
// It is one self-contained file. Nothing on it is loaded from or sent to the internet.
import { HAND, canWrite } from './hand.mjs';

const ROWS = 5;
export const NOTE_LENGTH = 48;

// One short line, safe to draw.
export const cleanNote = (text) => {
  const note = String(text || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s*[–—]\s*/g, ' - ').replace(/\s+/g, ' ').trim();
  return [...note].length <= NOTE_LENGTH ? note : `${[...note].slice(0, NOTE_LENGTH + 1).join('').replace(/\s+\S*$/, '').slice(0, NOTE_LENGTH)}...`;
};

const fallback = (r) =>
  r.pass ? 'fine. ship it.' : r.blockers ? `${r.blockers} blocker${r.blockers === 1 ? '' : 's'}. no.` : 'not yet.';

// All rounds if they fit, otherwise the first two and the last two.
export function pickRows(rounds) {
  const rows = rounds.map((r, i) => ({ round: i + 1, total: r.total, pass: r.pass, note: cleanNote(r.note) || fallback(r) }));
  if (rows.length <= ROWS) return rows;
  return [...rows.slice(0, 2), { skipped: rows.length - 4 }, ...rows.slice(-2)];
}

export function card({ project, rounds }) {
  const rows = pickRows(rounds).map((r) => ({ ...r, hand: r.note ? canWrite(r.note) : false }));
  const last = rounds.at(-1);
  const data = { project: String(project).slice(0, 60), rows, count: rounds.length, pass: last.pass, hand: HAND };
  const words = rows.map((r) => (r.skipped ? `${r.skipped} more rounds` : `Round ${r.round}: ${r.total} out of 100. ${r.note}`)).join(' ');
  const escape = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src blob: data:">
<title>${escape(data.project)}: score card</title>
<style>
body { margin: 0; min-height: 100vh; display: grid; place-content: center; gap: 20px; padding: 24px; box-sizing: border-box; background: #33383a; color: #fff; font: 17px/1.45 system-ui, sans-serif; }
canvas { display: block; width: min(1200px, 100%); height: auto; }
div { display: flex; flex-wrap: wrap; gap: 12px 16px; align-items: center; }
button { font: 600 17px system-ui, sans-serif; padding: 11px 18px; border: 2px solid #fff; border-radius: 4px; background: #fff; color: #161819; cursor: pointer; }
button + button { background: none; color: #fff; }
button:focus-visible { outline: 3px solid #ff8d80; outline-offset: 3px; }
p { margin: 0; }
</style>
<canvas id="card" width="2400" height="1350" role="img" aria-label="${escape(`${data.project}, scored by your-result-critic. ${words}`)}"></canvas>
<div><button id="save">Save picture</button><button id="copy">Copy picture</button><p id="say" role="status">Read it before you post it. The notes are the critic’s own words.</p></div>
<script>
const card = ${JSON.stringify(data).replace(/</g, '\\u003c')};
(${draw})(card, document.getElementById('card'));
const say = (t) => { document.getElementById('say').textContent = t; };
const picture = () => new Promise((done) => document.getElementById('card').toBlob(done, 'image/png'));
document.getElementById('save').onclick = async () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await picture());
  link.download = card.project.replace(/[^\\p{L}\\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') + '-score-card.png';
  link.click();
  say('Saved to your downloads.');
};
document.getElementById('copy').onclick = async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture() })]);
    say('Copied. Paste it into your post.');
  } catch { say('Your browser did not allow copying. Use Save picture instead.'); }
};
</script>
</html>
`;
}

// Runs in the browser. Must not use anything from outside itself.
function draw(card, canvas) {
  const INK = '#161819', PAPER = '#e6e9e7', RED = '#e3200f', GREY = '#4b5254';
  const mono = (size, weight = 700) => `${weight} ${size}px "Cascadia Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace`;
  const page = canvas.getContext('2d');
  page.scale(2, 2);
  page.fillStyle = PAPER;
  page.fillRect(0, 0, 1200, 675);

  // The pencil has its own sheet, so its grain can be rubbed out without touching the print.
  const sheet = document.createElement('canvas');
  sheet.width = 2400;
  sheet.height = 1350;
  const pen = sheet.getContext('2d');
  Object.assign(pen, { strokeStyle: RED, lineCap: 'round', lineJoin: 'round' });
  const stroke = (d, x, y, scale, width) => {
    pen.setTransform(2 * scale, 0, 0, 2 * scale, 2 * x, 2 * y);
    pen.lineWidth = width / scale;
    pen.stroke(new Path2D(d));
  };
  const length = (text) => [...text.toLowerCase()].reduce((w, c) => w + card.hand[c][0] + 7, 0);
  const write = (text, x, y, scale, width) => {
    for (const c of text.toLowerCase()) {
      stroke(card.hand[c][1], x, y, scale, width);
      x += (card.hand[c][0] + 7) * scale;
    }
  };
  const print = (text, x, y, font, color, room) => {
    page.font = font;
    page.fillStyle = color;
    page.fillText(text, x, y, room);
  };

  print(card.project, 56, 78, mono(34), INK, 780);
  page.textAlign = 'right';
  print(`${card.count} round${card.count === 1 ? '' : 's'}`, 1144, 78, mono(24, 400), GREY, 280);
  page.textAlign = 'left';

  const single = card.rows.length === 1; // one round: a huge number with the note under it
  const top = 112, height = single ? 330 : Math.min(215, 478 / card.rows.length);
  const size = single ? 330 : Math.min(180, height * 0.98);
  card.rows.forEach((row, i) => {
    const base = top + height * i + height / 2 + size * 0.36;
    if (row.skipped) {
      print(`${row.skipped} more round${row.skipped === 1 ? '' : 's'}`, 56, base - size * 0.2, mono(24, 400), GREY, 700);
      return;
    }
    page.font = mono(size);
    const wide = page.measureText(String(row.total)).width;
    print(String(row.total), 56, base, mono(size), INK, 330);
    const middle = base - size * 0.36;
    if (row.pass) {
      const w = wide / 2 + 26, h = Math.min(size * 0.52, height * 0.56), x = 56 + wide / 2;
      stroke(`M${w * 0.5} ${-h * 0.95}C${-w * 0.7} ${-h * 1.25} ${-w * 1.1} ${-h * 0.3} ${-w} ${h * 0.2}C${-w * 0.8} ${h * 1.2} ${w * 0.7} ${h * 1.2} ${w} ${h * 0.1}C${w * 1.1} ${-h * 0.8} ${w * 0.1} ${-h * 1.2} ${-w * 0.5} ${-h * 0.85}`, x, middle, 1, 9);
    } else {
      stroke(`M-14 ${size * 0.2}C${wide * 0.3} ${size * 0.06} ${wide * 0.7} ${-size * 0.12} ${wide + 16} ${-size * 0.24}`, 56, middle, 1, Math.min(22, 4 + size * 0.06));
    }
    const x = single ? 62 : 56 + wide + 62, room = 1144 - x;
    const line = single ? 520 : middle;
    if (row.hand) {
      const scale = Math.min(single ? 0.9 : height / 190, room / length(row.note));
      write(row.note, x, line + 26 * scale, scale, Math.max(4.5, 9 * scale));
    } else {
      print(row.note, x, line + 12, '600 36px system-ui, sans-serif', RED, room);
    }
  });

  // Pencil grain: the same every time, so the picture never changes between saves.
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.globalCompositeOperation = 'destination-out';
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150000; i += 1) {
    pen.globalAlpha = 0.25 + random() * 0.5;
    pen.fillRect(random() * 2400, random() * 1350, 1 + random() * 2.4, 1 + random() * 2.4);
  }
  page.drawImage(sheet, 0, 0, 1200, 675);

  print('your-result-critic', 56, 634, mono(24), INK, 400);
  print('github.com/JovianOps/your-result-critic', 330, 634, mono(20, 400), GREY, 560);
  page.textAlign = 'right';
  print(card.pass ? 'passed' : 'not passed yet', 1144, 634, mono(24), INK, 260);
}
