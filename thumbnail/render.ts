// Builds one composition per `?view=`: the Devpost thumbnail (thumb, 1500 x 1000), the YouTube thumbnail
// (youtube, 1280 x 720) and the gallery images (g1 to g7, 1500 x 1000). Every picture in them is a real screenshot
// of the app, taken by scripts/thumbnails.ts a moment before; the numbers come from the repo's own result files.
import { SHAPES } from '../src/ghosts/shapes';

const view = new URLSearchParams(location.search).get('view') ?? 'thumb';
const [W, H] = view === 'youtube' ? [1280, 720] : [1500, 1000];
document.documentElement.style.setProperty('--w', `${W}px`);
document.documentElement.style.setProperty('--h', `${H}px`);
const body = document.body;

function html(markup: string): HTMLElement {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild as HTMLElement;
}

const ghost = (cls: keyof typeof SHAPES, size: number, style = '') =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="${style}"><path d="${SHAPES[cls]}" fill="#e6deff" fill-rule="evenodd" stroke="#b49cff" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

const rings = (cx: number, cy: number, radii: number[], alpha = 0.5) =>
  radii.map((r, i) => `<div style="position:absolute;left:${cx - r}px;top:${cy - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;border:${i === 0 ? 5 : 3}px solid rgba(180,156,255,${alpha - i * 0.12})"></div>`).join('');

/** A phone frame of `width` px around the real phone page shot, with buzz arcs either side. */
function phone(x: number, y: number, width: number, rotate: number, shot = 'phone.png'): string {
  const h = Math.round(((width - 28) * 844) / 390) + 28;
  const arc = (side: 'left' | 'right', i: number) => {
    const size = 130 + i * 70;
    const left = side === 'left' ? -size / 2 - 26 - i * 34 : width - size / 2 + 26 + i * 34;
    return `<div class="buzz ${side}" style="width:${size}px;height:${size}px;left:${left}px;top:${h * 0.42 - size / 2}px;opacity:${0.95 - i * 0.3}"></div>`;
  };
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${width}px;height:${h}px;transform:rotate(${rotate}deg)">
    ${[0, 1, 2].map((i) => arc('left', i) + arc('right', i)).join('')}
    <div class="phone" style="left:0;top:0;width:${width}px"><img src="/thumbnail/shots/${shot}" alt=""></div>
  </div>`;
}

function window(x: number, y: number, width: number, shot: string, url = 'localhost:4173'): string {
  return `<div class="window" style="left:${x}px;top:${y}px;width:${width}px"><div class="bar"><i></i><i></i><i></i><span>${url}</span></div><img src="/thumbnail/shots/${shot}" alt=""></div>`;
}

function caption(kicker: string, title: string, text: string): string {
  return `<div class="caption"><p class="kicker">${kicker}</p><h1 class="display">${title}</h1><p>${text}</p></div>`;
}

async function main(): Promise<void> {
  if (view === 'thumb' || view === 'youtube') {
    const s = view === 'thumb' ? 1 : 0.8;
    const px = (n: number) => Math.round(n * s);
    body.append(
      html(`<div>
        ${rings(px(1120), px(470), [px(330), px(450), px(570)], 0.42)}
        <div style="position:absolute;left:${px(86)}px;top:${px(140)}px;width:${px(830)}px">
          <p class="pill" style="font-size:${px(27)}px">${ghost('other', px(30))} For people who are Deaf or hard of hearing</p>
          <h1 class="display" style="margin-top:${px(34)}px;font-size:${px(178)}px;background:linear-gradient(180deg,#ffffff 30%,#cbb9ff);-webkit-background-clip:text;color:transparent;padding-bottom:${px(14)}px">Banshee<br>Band</h1>
          <p style="margin-top:${px(26)}px;font-size:${px(47)}px;line-height:1.18;font-weight:600;color:#efe9ff">Sounds you can't hear, <span style="color:#b49cff">buzzed on your wrist</span> and shown as a ghost that points to them.</p>
          <div style="display:flex;gap:${px(14)}px;margin-top:${px(40)}px;font-size:${px(24)}px">
            <span class="pill">Knock · Left</span><span class="pill">Doorbell · Right</span><span class="pill">Baby · Urgent</span>
          </div>
        </div>
        ${phone(px(948), px(64), px(400), 5)}
      </div>`),
    );
    if (view === 'youtube') document.querySelectorAll<HTMLElement>('.phone').forEach((p) => (p.style.borderRadius = '52px'));
    return;
  }

  if (view === 'g1') {
    body.append(html(`<div>${caption('The station', 'Every sound becomes a ghost', 'Shape is the sound, place is the side it came from, glow is how urgent. The same alert buzzes and is written out in words.')}${window(250, 318, 1000, 'field.png')}</div>`));
  } else if (view === 'g2') {
    body.append(
      html(`<div>${caption('No wristband needed', 'Your phone is the band', 'Pair a phone with the QR code. Each alert buzzes it: one tick for left, two for right, then the rhythm of the sound.')}
        <div class="window" style="left:110px;top:345px;width:560px"><img src="/thumbnail/shots/phone-card.png" alt=""></div>
        ${phone(860, 300, 330, 4)}</div>`),
    );
  } else if (view === 'g3') {
    body.append(html(`<div>${caption('One click to try it', 'Play the demo', 'No sign-up and no microphone needed: a knock from the left, a doorbell from the right and a baby crying land on their sides.')}${window(250, 318, 1000, 'empty.png')}</div>`));
  } else if (view === 'g4') {
    body.append(html(`<div>${caption('Under the hood', 'Every step, measured', 'Waveform, YAMNet label, GCC-PHAT side, the haptic pattern and the output, with the time each one took, in the browser.')}${window(90, 380, 1320, 'pipeline.png')}</div>`));
  } else if (view === 'g5') {
    body.append(html(`<div>${caption('Learn the patterns', 'Six rhythms, two motors', 'Each class has its own rhythm, stronger on the side of the sound. The band simulator plays them; the ESP32 band firmware compiles.')}${window(250, 318, 1000, 'band.png', 'localhost:4173/band.html')}</div>`));
  } else if (view === 'g6') {
    const r = await (await fetch('/tests/classify/eval-results.json')).json();
    const classes = ['knock', 'doorbell', 'alarm', 'baby', 'vehicle', 'voice'];
    const cols = [...classes, 'other'];
    const name = (c: string) => c[0].toUpperCase() + c.slice(1);
    const cell = (row: string, col: string) => {
      const n = r.live.matrix[row][col];
      const bg = n === 0 ? 'rgba(255,255,255,0.04)' : row === col ? `rgba(180,156,255,${0.25 + n * 0.1})` : 'rgba(255,120,120,0.22)';
      return `<td style="background:${bg};color:${n === 0 ? '#6e6680' : '#fff'}">${n}</td>`;
    };
    const pct = Math.round((r.live.correct / r.clips) * 1000) / 10;
    body.append(
      html(`<div>${caption('Tested on held-out recordings', `${r.live.correct} of ${r.clips} heard right`, `${r.clips} real CC0 and public-domain clips, none of them the demo clips. ${pct}% with the live rule; ${r.wholeClip.correct} of ${r.clips} when a whole clip must win. Misses go to "other": no alert, not a false one.`)}
        <table class="matrix" style="position:absolute;left:110px;top:400px">
          <tr><th style="text-align:left">Actual</th>${cols.map((c) => `<th>${name(c)}</th>`).join('')}</tr>
          ${classes.map((row) => `<tr><th style="text-align:left">${name(row)}</th>${cols.map((c) => cell(row, c)).join('')}</tr>`).join('')}
        </table>
        <p style="position:absolute;left:1092px;top:412px;width:330px;font-size:24px;color:#c4bbd6;line-height:1.4">Columns: what YAMNet heard. Purple: right. Red: a wrong class. <b style="color:#fff">bun run classify:eval</b> rebuilds it.</p></div>`),
    );
  } else if (view === 'g7') {
    const f = await (await fetch('/thumbnail/shots/facts.json')).json();
    const tile = (n: string, label: string) => `<div style="padding:22px 26px;border-radius:20px;background:rgba(255,255,255,0.05);box-shadow:inset 0 0 0 1.5px rgba(180,156,255,0.25)"><div class="display" style="font-size:64px">${n}</div><div style="margin-top:6px;font-size:23px;color:#c4bbd6">${label}</div></div>`;
    body.append(
      html(`<div>${caption('Built with Kiro', 'Spec first, then code', 'Every feature started as a kiro-cli spec: requirements in WHEN/SHALL form, a design and tasks that name the test proving each one. Every run is saved unedited in docs/kiro-runs.')}
        <div class="window" style="left:110px;top:400px;width:900px;padding:28px 34px;font:23px/1.6 ui-monospace,monospace;color:#d9ccff">
          ${f.lines.map((l: string) => `<div style="white-space:pre">${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>`).join('')}
        </div>
        <div style="position:absolute;left:1050px;top:400px;width:340px;display:grid;gap:18px">
          ${tile(String(f.specs), 'specs, each with requirements, design and tasks')}${tile(String(f.steering), 'steering files')}${tile(String(f.hooks), 'agent hooks, run on save')}
        </div></div>`),
    );
  }
}

await main();
await document.fonts.ready;
await Promise.all([...document.images].map((i) => (i.complete ? Promise.resolve() : new Promise((r) => (i.onload = i.onerror = r)))));
document.body.dataset.ready = 'true';
