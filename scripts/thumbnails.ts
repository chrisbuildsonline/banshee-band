// `bun run thumbnails`: renders docs/thumbnail.png (1500 x 1000, Devpost 3:2), docs/youtube-thumb.png (1280 x 720)
// and docs/gallery/*.png (1500 x 1000, one real feature each). It starts the app's own dev server, takes real
// screenshots of the station, the phone page, the pipeline and the band simulator with Playwright, then renders
// thumbnail/render.html around them with the app's bundled fonts.
import { chromium, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
/** The hosted URL shown in every picture (no localhost anywhere). */
const HOSTED = process.env.BANSHEE_PUBLIC_URL ?? 'https://banshee-band.onrender.com';
const shots = join(root, 'thumbnail/shots');
mkdirSync(shots, { recursive: true });
mkdirSync(join(root, 'docs/gallery'), { recursive: true });

const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), server: { port: 5331, strictPort: true }, logLevel: 'error' });
await server.listen();
const base = 'http://localhost:5331';
const browser = await chromium.launch();

async function ready(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The box around the ghost field card and the right column, with a margin. */
async function firstScreenClip(page: Page) {
  const a = (await page.locator('[data-card="ghosts"]').boundingBox())!;
  const b = (await page.locator('.bb-station-controls').boundingBox())!;
  const m = 20;
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  return { x: a.x - m, y: a.y - m, width: b.x + b.width - a.x + 2 * m, height: bottom - a.y + 2 * m };
}

// The station: empty first view, then after the demo, then its pipeline card.
const station = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await station.addInitScript(() => {
  localStorage.setItem('banshee-band.onboarded.v1', 'done');
  // The pictures are made from presses, so the demo does not play by itself here.
  localStorage.setItem('banshee-band.autoplayed.v1', 'done');
});
// As the hosted station answers: the QR code and the address in the pictures are the public HTTPS ones.
await station.route('**/relay/info', (route) => route.fulfill({ json: { ok: true, v: 1, addresses: [], port: 4173, listensBeyondLocalhost: true, publicHost: null, publicUrl: HOSTED } }));
await station.goto(base);
await ready(station);
await station.waitForTimeout(1500);
await station.getByRole('button', { name: 'Play the demo' }).click();
// The second ghost a moment after it lands, with its ripple rings still spreading.
await station.locator('.bb-ghost-field__items li[data-class]').nth(1).waitFor({ timeout: 120_000 });
await station.waitForTimeout(250);
await station.screenshot({ path: join(shots, 'landing.png'), clip: await firstScreenClip(station) });
await station.locator('.bb-ghost-field__items li[data-class]').nth(2).waitFor({ timeout: 120_000 });
await station.waitForTimeout(700);
await station.screenshot({ path: join(shots, 'field.png'), clip: await firstScreenClip(station) });
await station.locator('[data-card="pipeline"]').scrollIntoViewIfNeeded();
await station.locator('[data-card="pipeline"]').screenshot({ path: join(shots, 'pipeline.png') });

// The phone band: pair, open the phone page in a phone-sized context, wear it, play a knock from the left.
await station.evaluate(() => window.scrollTo(0, 0));
await station.getByRole('button', { name: 'Pair a phone' }).click();
await station.locator('.bb-station-phone__url').waitFor();
const saved = await station.evaluate(() => JSON.parse(sessionStorage.getItem('banshee-band.relay-room.v2')!));
const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
await phoneCtx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: () => true }));
const phone = await phoneCtx.newPage();
await phone.goto(`${base}/phone.html?room=${saved.room}&key=${saved.bandToken}`);
await phone.getByRole('button', { name: 'Wear the band' }).click();
await station.getByLabel('Left', { exact: true }).check();
await station.locator('[data-card="try"]').getByRole('button', { name: 'Knock', exact: true }).click();
await phone.locator('[data-arrow="left"]').waitFor({ timeout: 60_000 });
await ready(phone);
// After the 800 ms edge flash, so the picture shows the alert itself.
await phone.waitForTimeout(1000);
await phone.screenshot({ path: join(shots, 'phone.png') });
await station.locator('[data-card="phone-band"]').scrollIntoViewIfNeeded();
await station.waitForTimeout(300);
await station.locator('[data-card="phone-band"]').screenshot({ path: join(shots, 'phone-card.png') });
await phoneCtx.close();

// The band simulator playing a knock from the left.
await station.goto(`${base}/band.html`);
await ready(station);
await station.getByLabel('Left', { exact: true }).check();
await station.getByRole('button', { name: 'Alarm', exact: true }).click();
// Inside the alarm's first 150 ms pulse, so the motor levels show.
await station.waitForTimeout(40);
await station.screenshot({ path: join(shots, 'band.png'), fullPage: true, clip: { x: 120, y: 290, width: 1200, height: 740 } });
await station.close();

// Facts for the Kiro image, read from the repo.
const transcript = readFileSync(join(root, 'docs/kiro-runs/mcp-banshee-log.txt'), 'utf8').split('\n');
const lines = [
  '$ kiro-cli chat --trust-tools=fs_read,@banshee-log',
  ...transcript.filter((l) => l.startsWith('# version')),
  ...transcript.filter((l) => /^\[tool\] Running: @banshee-log/.test(l)),
  '',
  '| Class    | Events | Mean confidence |',
  ...transcript.filter((l) => /^\| (knock|doorbell|alarm|baby|vehicle|voice) \|/.test(l)).slice(0, 6).map((l) => {
    const [cls, n, c] = l.split('|').slice(1, 4).map((x) => x.trim());
    return `| ${cls.padEnd(8)} | ${n.padStart(6)} | ${c.padStart(15)} |`;
  }),
];
const count = (dir: string, suffix = '') => readdirSync(join(root, dir)).filter((f) => f.endsWith(suffix)).length;
writeFileSync(join(shots, 'facts.json'), JSON.stringify({ specs: count('.kiro/specs'), steering: count('.kiro/steering', '.md'), hooks: count('.kiro/hooks', '.kiro.hook'), runs: readdirSync(join(root, 'docs/kiro-runs')).filter((f) => f.endsWith('.txt') && f !== 'hooks.txt').length, lines: lines.map((l) => l.slice(0, 60)) }));

// The compositions.
const outputs: [string, string, number, number][] = [
  ['thumb', 'docs/thumbnail.png', 1500, 1000],
  ['youtube', 'docs/youtube-thumb.png', 1280, 720],
  ['g1', 'docs/gallery/01-ghost-field.png', 1500, 1000],
  ['g2', 'docs/gallery/02-phone-band.png', 1500, 1000],
  ['g3', 'docs/gallery/03-one-click-demo.png', 1500, 1000],
  ['g4', 'docs/gallery/04-pipeline.png', 1500, 1000],
  ['g5', 'docs/gallery/05-band-simulator.png', 1500, 1000],
  ['g6', 'docs/gallery/06-evaluation.png', 1500, 1000],
  ['g7', 'docs/gallery/07-built-with-kiro.png', 1500, 1000],
];
const page = await browser.newPage();
for (const [view, out, w, h] of outputs) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`${base}/thumbnail/render.html?view=${view}&host=${encodeURIComponent(new URL(HOSTED).host)}`);
  await page.locator('body[data-ready="true"]').waitFor();
  await page.screenshot({ path: join(root, out) });
  console.log(`wrote ${out}`);
}
await browser.close();
await server.close();
