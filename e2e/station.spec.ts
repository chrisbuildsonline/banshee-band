import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const SCREENSHOTS = resolve(import.meta.dirname, 'screenshots');
/** The first run loads the sound model in the browser, which can take a while. */
const MODEL_TIMEOUT = 120_000;
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex], [contenteditable]';
const AID = 'Banshee Band is an aid, not a safety device. It can miss or misread sounds, so keep your smoke alarms and other certified alerting devices.';
const CHIP_NAMES = ['Knock', 'Doorbell', 'Alarm', 'Baby', 'Vehicle', 'Voice'];
const NAME_OF: Readonly<Record<string, string>> = { knock: 'Knock', doorbell: 'Doorbell', alarm: 'Alarm', baby: 'Baby', vehicle: 'Vehicle', voice: 'Voice' };

/** Requests the page may make (R16.1): the app's own files, the clip manifest, the clips and the model files. */
const ALLOWED_PATHS = [
  /^\/$/,
  /^\/index\.html$/,
  /^\/favicon\.svg$/,
  /^\/manifest\.webmanifest$/,
  /^\/icons\/[\w-]+\.png$/,
  /^\/src\//,
  /^\/@vite\/client$/,
  /^\/node_modules\//,
  /^\/clips\/manifest\.json$/,
  /^\/fonts\/[\w.-]+\.woff2$/,
  /^\/relay\/info$/,
  /^\/clips\/[\w-]+\.wav$/,
  /^\/models\/yamnet\/[\w.-]+$/,
];

/**
 * Records console errors and warnings, page errors, failed requests and requests to any other origin. No warning
 * is allowed, ReadPixels included (ghost-first R6): YAMNet runs on the TF.js WASM backend, so Chromium's GPU
 * driver never reports a stall from reading scores back.
 */
function watch(page: Page, origin: string): string[] {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`console ${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== origin) problems.push(`off-origin request: ${request.url()}`);
  });
  page.on('requestfailed', (request) => problems.push(`failed request: ${request.url()} (${request.failure()?.errorText})`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  return problems;
}

/** Records every change of `data-level` on the two motor cards in `window.__levels`, from before the page loads. */
async function recordMotors(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __levels: { left: number[]; right: number[] } };
    w.__levels = { left: [], right: [] };
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement;
        const side = el.dataset?.motor;
        if (side === 'left' || side === 'right') w.__levels[side].push(Number(el.dataset.level));
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-level'] });
  });
}

const motorLevels = (page: Page) => page.evaluate(() => (window as unknown as { __levels: { left: number[]; right: number[] } }).__levels);
const chip = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const rows = (page: Page) => page.getByRole('list', { name: 'Recent sounds' }).getByRole('listitem');
const ghostItems = (page: Page) => page.locator('.bb-ghost-field__items li[data-class]');
const message = (page: Page) => page.locator('[data-card="try"] [aria-live="polite"]');
const stages = (page: Page) => page.locator('[data-card="pipeline"] section[data-stage]');
const idle = (page: Page) => page.locator('[data-card="ghosts"] .bb-station-ghosts__idle');
/** The phone dock's pill that opens the Try a sound card again (by class: it is in the page but hidden while the dock is open). */
const dockPill = (page: Page) => page.locator('.bb-station-controls .bb-station-dock__pill');

/** Checks the side radio by its label. */
async function pickSide(page: Page, name: 'Left' | 'Centre' | 'Right'): Promise<void> {
  await page.getByLabel(name, { exact: true }).check();
}

/** Clicks a chip and waits for its row at the top of Recent sounds (the first run loads the model). */
async function runChip(page: Page, name: string): Promise<void> {
  const before = await rows(page).count();
  await chip(page, name).click();
  await expect(rows(page)).toHaveCount(before + 1, { timeout: MODEL_TIMEOUT });
}

async function box(page: Page, selector: string) {
  const b = await page.locator(selector).boundingBox();
  expect(b, `${selector} is laid out`).not.toBeNull();
  return b!;
}

test.describe('listening station', () => {
  test('the first screen: title, header, chips in manifest order, side control and the aid sentence', async ({ page, request }) => {
    const requests: string[] = [];
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Listening station');
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByText('The listening station arrives in a later build')).toHaveCount(0);

    const brand = page.getByRole('link', { name: 'Banshee Band' });
    await expect(brand).toHaveAttribute('href', '/index.html');
    await expect(page.getByRole('status').first()).toBeVisible();

    const manifest = (await (await request.get('/clips/manifest.json')).json()) as { class: string }[];
    const sound = page.getByRole('group', { name: 'Sound' });
    await expect(sound.getByRole('button')).toHaveText(manifest.map((c) => NAME_OF[c.class]));
    for (const name of CHIP_NAMES) {
      const c = chip(page, name);
      await expect(c).toHaveAttribute('type', 'button');
      await expect(c.locator('svg.bb-ghost-glyph')).toHaveAttribute('width', '24');
      await expect(c.locator('svg.bb-ghost-glyph')).toHaveAttribute('aria-hidden', 'true');
      const b = (await c.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
    }

    const side = page.getByRole('group', { name: 'Side' });
    await expect(side.getByRole('radio')).toHaveCount(3);
    await expect(page.getByLabel('Centre', { exact: true })).toBeChecked();
    await expect(page.locator('[data-card="try"]')).toContainText('simulated');

    // Headings in order: one h1, then h2s, never a skipped level.
    const levels = await page.locator('h1, h2, h3, h4').evaluateAll((els) => els.map((e) => Number(e.tagName[1])));
    expect(levels[0]).toBe(1);
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);

    await expect(page.locator('footer')).toContainText(AID);
    await expect(page.locator('footer').getByRole('link')).toHaveAttribute('href', '/styleguide.html');
    // The hero is one line now (ghost-first R3): the tagline over the title; the Listen card keeps the privacy sentence.
    await expect(page.locator('.bb-station-title .bb-eyebrow')).toContainText('Sounds you cannot hear, felt and seen');
    await expect(page.locator('[data-card="listen"]')).toContainText('on this device');

    // One primary pill (Start listening). The listener now preloads at mount (fast-hero R1), so the model is requested
    // before any chip or Start is used; the presses wait for it.
    // (The Settings sheet, closed, holds the Connect band pill; it is not on the page until opened.)
    await expect(page.locator('main .bb-pill--primary')).toHaveCount(1);
    await expect(page.locator('main .bb-pill--primary')).toHaveText('Start listening');
    await expect.poll(() => requests.filter((p) => p === '/models/yamnet/model.json')).toHaveLength(1);
  });

  test('Given the first screen, When I choose Left and click Knock, Then a ghost, a row and the left motor follow', async ({ page, baseURL }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    const problems = watch(page, new URL(baseURL!).origin);
    await recordMotors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Day', exact: true }).click();

    await pickSide(page, 'Left');
    await runChip(page, 'Knock');

    const ghost = ghostItems(page).first();
    await expect(ghost).toHaveAttribute('data-class', 'knock');
    await expect(ghost).toHaveAttribute('data-side', 'left');
    expect(Number(await ghost.getAttribute('data-x'))).toBeLessThan(0.5);
    await expect(idle(page)).toBeHidden();

    const first = rows(page).first();
    await expect(first).toContainText('Knock');
    await expect(first).toHaveAttribute('data-class', 'knock');
    await expect(first).toHaveAttribute('data-side', 'left');
    await expect(first).toHaveAttribute('data-urgency', 'medium');

    await expect.poll(async () => Math.max(0, ...(await motorLevels(page)).left)).toBeGreaterThanOrEqual(75);
    const { left, right } = await motorLevels(page);
    const rightMax = Math.max(0, ...right);
    expect(Math.max(...left)).toBeGreaterThan(rightMax);
    expect(rightMax).toBeGreaterThan(0);

    await expect(page.locator('#latest-alert')).toHaveText('Knock, left side, medium');

    // The pipeline view shows five stage times, in stage order.
    await expect(stages(page)).toHaveCount(5);
    expect(await stages(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-stage')))).toEqual(['waveform', 'label', 'bearing', 'pattern', 'band']);
    const ms = await stages(page).evaluateAll((els) => els.map((e) => e.querySelector('[data-ms]')?.getAttribute('data-ms') ?? null));
    for (const v of ms) {
      expect(v).not.toBeNull();
      expect(Number.isFinite(Number(v)) && Number(v) >= 0, `data-ms ${v}`).toBe(true);
    }
    expect(problems, problems.join('\n')).toEqual([]);

    // Screenshots (R18.4): 1440 Day, then 390 Night, with the result of the same run on screen.
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: resolve(SCREENSHOTS, 'station-1440-day.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Night', exact: true }).click();
    await page.mouse.move(0, 0);
    await expect(ghostItems(page)).toHaveCount(1);
    // The viewport, not the full page: a full-page capture paints the fixed bottom bar mid-page.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: resolve(SCREENSHOTS, 'station-390-night.png') });
  });

  test('README shots: Doorbell centre, Knock left, Baby right, first view in Night and Day at 1440 and Night at 390 (R19.6)', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const shots: [number, number, 'night' | 'day'][] = [
      [1440, 900, 'night'],
      [390, 844, 'night'],
      // Last: a pressed Day is remembered for the next visit.
      [1440, 900, 'day'],
    ];
    for (const [width, height, theme] of shots) {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      // Night is the first theme; Day is one press away.
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
      if (theme === 'day') await page.getByRole('button', { name: 'Day', exact: true }).click();
      for (const [name, side] of [['Doorbell', 'Centre'], ['Knock', 'Left'], ['Baby', 'Right']] as const) {
        if (await dockPill(page).isVisible()) await dockPill(page).click();
        await pickSide(page, side);
        await runChip(page, name);
      }
      await expect(ghostItems(page)).toHaveCount(3);
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => window.scrollTo(0, 0));
      // The first view holds the whole canvas: above the fold on desktop, above the folded dock on the phone.
      const canvas = await box(page, '[data-card="ghosts"] canvas');
      const bottom = width === 390 ? (await box(page, '.bb-station-controls')).y : height;
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(bottom);
      // The README's shots of the first view. Written next to the other e2e shots (not committed), so a run never
      // dirties the tree; to refresh the README, copy readme-station-*.png over docs/screenshots/station-*.png.
      await page.screenshot({ path: resolve(SCREENSHOTS, `readme-station-${width}-${theme}.png`) });
    }
  });

  test('the ghost stays: the ghost of a run is still on the field after the old 8 s life, under Recent:, with the side-unknown caption', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.goto('/');
    await expect(page.locator('[data-ghost-foot]')).toContainText(
      'Side unknown means both microphones heard the sound alike: steady tones such as an alarm, or a device that records the same sound on both channels.',
    );
    await pickSide(page, 'Left');
    await runChip(page, 'Knock');
    await expect(ghostItems(page)).toHaveCount(1);
    await expect(page.locator('.bb-ghost-field__now')).toHaveText('Recent:');
    await page.waitForTimeout(9000);
    await expect(ghostItems(page)).toHaveCount(1);
    await expect(ghostItems(page).first()).toHaveAttribute('data-class', 'knock');
    await expect(page.locator('[data-card="ghosts"] canvas')).toHaveAttribute('aria-label', 'Sound field. Recent: Knock, left, medium');
  });

  test('every chip classifies to its manifest class in the browser (one page, the model loaded once)', async ({ page, request }) => {
    test.setTimeout(MODEL_TIMEOUT + 180_000);
    const modelLoads: string[] = [];
    page.on('request', (r) => {
      if (new URL(r.url()).pathname.endsWith('/models/yamnet/model.json')) modelLoads.push(r.url());
    });
    const manifest = (await (await request.get('/clips/manifest.json')).json()) as { file: string; class: string }[];
    await page.goto('/');
    const found: string[] = [];
    for (const clip of manifest) {
      await runChip(page, NAME_OF[clip.class]);
      found.push((await rows(page).first().getAttribute('data-class')) ?? '');
    }
    expect(found).toEqual(manifest.map((c) => c.class));
    expect(modelLoads).toHaveLength(1);
  });

  test('a page load and a run make only allowed same-origin GET requests, with no console problem', async ({ page, baseURL }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    const origin = new URL(baseURL!).origin;
    const problems = watch(page, origin);
    const bad: string[] = [];
    page.on('request', (r) => {
      const url = new URL(r.url());
      if (!url.protocol.startsWith('http')) return;
      if (r.method() !== 'GET' || url.origin !== origin || !ALLOWED_PATHS.some((p) => p.test(url.pathname))) bad.push(`${r.method()} ${r.url()}`);
    });
    await page.goto('/');
    await runChip(page, 'Knock');
    expect(bad).toEqual([]);
    expect(problems, problems.join('\n')).toEqual([]);
  });

  test('keyboard: tab order, arrow keys on the side control play nothing, Enter and Space on a chip run it', async ({ page, request }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    const manifest = (await (await request.get('/clips/manifest.json')).json()) as { class: string }[];
    await recordMotors(page);
    await page.goto('/');
    await expect(chip(page, 'Voice')).toBeVisible();
    const names: string[] = [];
    // The listener preloads (fast-hero R1): the demo button reads Play the demo once it is ready.
    await expect(page.locator('.bb-station-empty__demo')).toHaveText('Play the demo', { timeout: MODEL_TIMEOUT });
    for (let i = 0; i < 17; i++) {
      await page.keyboard.press('Tab');
      names.push(
        await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          if (el instanceof HTMLInputElement) return `radio:${el.labels?.[0]?.textContent?.trim()}`;
          return `${el.tagName.toLowerCase()}:${el.textContent?.trim()}`;
        }),
      );
    }
    expect(names).toEqual([
      'a:Banshee Band',
      'a:Band simulator',
      'button:Settings',
      'button:Day',
      'button:Night',
      'button:Start listening',
      'radio:Centre',
      // The chips follow the manifest order (R4.1), then the empty field's demo button (ghost-first R5.4).
      ...manifest.map((c) => `button:${NAME_OF[c.class]}`),
      'button:Play the demo',
      // The Phone band card's pair pill (phone-band R7.1: after Listen and Try a sound).
      'button:Pair a phone',
      // Then the preview dialog's button (station-polish R1).
      'button:No phone? Preview the phone band',
      'a:Styleguide',
    ]);

    // The alert, the list and the simulator hold nothing focusable; the empty ghost field holds only its demo button.
    for (const card of ['alerts', 'simulator', 'pipeline']) await expect(page.locator(`[data-card="${card}"]`).locator(FOCUSABLE)).toHaveCount(0);
    // (The Stop demo pill is there too, hidden until a demo plays.)
    await expect(page.locator('[data-card="ghosts"]').locator(FOCUSABLE).filter({ visible: true })).toHaveCount(1);
    await expect(page.locator('[data-card="ghosts"]').locator(FOCUSABLE).filter({ visible: true })).toHaveText('Play the demo', { timeout: MODEL_TIMEOUT });

    await page.getByLabel('Centre', { exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByLabel('Right', { exact: true })).toBeChecked();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByLabel('Left', { exact: true })).toBeChecked();
    await expect(rows(page)).toHaveCount(0);
    expect(await motorLevels(page)).toEqual({ left: [], right: [] });

    await chip(page, 'Knock').focus();
    await page.keyboard.press('Enter');
    await expect(rows(page)).toHaveCount(1, { timeout: MODEL_TIMEOUT });
    await expect(rows(page).first()).toHaveAttribute('data-class', 'knock');
    await chip(page, 'Doorbell').focus();
    await page.keyboard.press('Space');
    await expect(rows(page)).toHaveCount(2, { timeout: 60_000 });
    await expect(rows(page).first()).toHaveAttribute('data-class', 'doorbell');
  });

  test('reduced motion: no animation or transition runs after a run', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await runChip(page, 'Knock');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('layout at 1440 px: the ghost field first, top left and above the fold, with Listen and Try a sound beside it (R19.1)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(chip(page, 'Voice')).toBeVisible();
    const title = await box(page, '.bb-station-title');
    const listen = await box(page, '[data-card="listen"]');
    const tryCard = await box(page, '[data-card="try"]');
    const ghosts = await box(page, '[data-card="ghosts"]');
    const canvas = await box(page, '[data-card="ghosts"] canvas');
    const alerts = await box(page, '[data-card="alerts"]');
    const sim = await box(page, '[data-card="simulator"]');
    const pipeline = await box(page, '[data-card="pipeline"]');

    // The ghost field comes right under the title block, and its whole canvas is in the first view.
    expect(ghosts.y).toBeGreaterThanOrEqual(title.y + title.height);
    expect(ghosts.y).toBeLessThan(900);
    expect(canvas.y + canvas.height).toBeLessThanOrEqual(900);
    expect(ghosts.height).toBeGreaterThanOrEqual(480);
    expect(canvas.height).toBeGreaterThanOrEqual(360);

    // Listen, Try a sound and the Phone band card ("pair your phone") share the right column, top aligned with the
    // field, the pair pill in the first view (fix round 1); under them the Latest alert and the simulator sit side
    // by side, then the pipeline.
    const phoneCard = await box(page, '[data-card="phone-band"]');
    expect(ghosts.x + ghosts.width).toBeLessThanOrEqual(listen.x);
    expect(ghosts.width).toBeGreaterThan(listen.width);
    expect(Math.abs(listen.y - ghosts.y)).toBeLessThanOrEqual(1);
    for (const b of [tryCard, phoneCard]) {
      expect(Math.abs(b.x - listen.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.width - listen.width)).toBeLessThanOrEqual(1);
    }
    expect(tryCard.y).toBeGreaterThanOrEqual(listen.y + listen.height);
    expect(phoneCard.y).toBeGreaterThanOrEqual(tryCard.y + tryCard.height);
    const pairPill = (await page.getByRole('button', { name: 'Pair a phone' }).boundingBox())!;
    expect(pairPill.y + pairPill.height).toBeLessThanOrEqual(900);
    const below = Math.max(ghosts.y + ghosts.height, phoneCard.y + phoneCard.height);
    // Side by side under the first view. Before the first sound the alerts card is only as tall as its one hint
    // line (station-polish R5), so the two no longer share a height.
    for (const b of [alerts, sim]) {
      expect(b.y).toBeGreaterThanOrEqual(below);
      expect(Math.abs(b.y - alerts.y)).toBeLessThanOrEqual(1);
    }
    expect(alerts.x + alerts.width).toBeLessThanOrEqual(sim.x);
    expect(pipeline.y).toBeGreaterThanOrEqual(Math.max(alerts.y + alerts.height, sim.y + sim.height));
    expect(Math.abs(pipeline.x - ghosts.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(pipeline.x + pipeline.width - (sim.x + sim.width))).toBeLessThanOrEqual(1);

    // The primary action is in the first view, every chip sits inside its card, and the dock pill is phone only.
    expect(listen.y + listen.height).toBeLessThanOrEqual(900);
    for (const name of CHIP_NAMES) {
      const c = (await chip(page, name).boundingBox())!;
      expect(c.x).toBeGreaterThanOrEqual(tryCard.x);
      expect(c.x + c.width).toBeLessThanOrEqual(tryCard.x + tryCard.width);
    }
    await expect(dockPill(page)).toBeHidden();
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });

  test('phone: the dock collapses after the first sound, opens again from its pill, and collapses after the next run (R19.2, R19.3)', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 90_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const dock = page.locator('.bb-station-controls');
    const pill = dockPill(page);

    // Folded at first (ghost-first R6.1): the pill shows and opens the chips; open, the pill is not shown.
    await expect(dock).toHaveAttribute('data-dock', 'collapsed');
    await expect(pill).toBeVisible();
    await expect(pill).toHaveAttribute('aria-expanded', 'false');
    const tryId = await page.locator('[data-card="try"]').getAttribute('id');
    expect(tryId).toBeTruthy();
    await expect(pill).toHaveAttribute('aria-controls', tryId!);
    await pill.click();
    await expect(dock).toHaveAttribute('data-dock', 'open');
    await expect(chip(page, 'Knock')).toBeVisible();
    await expect(pill).toBeHidden();
    await expect(pill).toHaveAttribute('aria-expanded', 'true');

    await pickSide(page, 'Left');
    await runChip(page, 'Knock');

    // Collapsed: one row with Start listening and the pill; the canvas and the "Recent:" list are above it.
    await expect(dock).toHaveAttribute('data-dock', 'collapsed');
    await expect(pill).toBeVisible();
    await expect(pill).toHaveAttribute('aria-expanded', 'false');
    await expect(pill).toHaveClass(/bb-pill--secondary/);
    await expect(page.locator('.bb-station-controls').getByRole('button', { name: 'Try a sound', exact: true })).toBeVisible();
    await expect(chip(page, 'Knock')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Start listening' })).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    const bar = await box(page, '.bb-station-controls');
    expect(bar.height).toBeLessThanOrEqual(100);
    const canvas = await box(page, '[data-card="ghosts"] canvas');
    const recent = await box(page, '[data-card="ghosts"] .bb-ghost-field__list');
    expect(canvas.y).toBeGreaterThanOrEqual(0);
    expect(canvas.y + canvas.height).toBeLessThanOrEqual(bar.y);
    expect(recent.y + recent.height).toBeLessThanOrEqual(bar.y);
    const p = (await pill.boundingBox())!;
    expect(p.height).toBeGreaterThanOrEqual(44);
    expect(p.y + p.height).toBeLessThanOrEqual(844);

    // The pill opens it again and the focus goes to the chosen side, inside the dock.
    await pill.click();
    await expect(dock).toHaveAttribute('data-dock', 'open');
    await expect(pill).toHaveAttribute('aria-expanded', 'true');
    await expect(chip(page, 'Baby')).toBeVisible();
    await expect(page.getByLabel('Left', { exact: true })).toBeFocused();

    // A run by keyboard collapses it again, and the focus moves from the hidden chip to the pill.
    await chip(page, 'Baby').focus();
    await page.keyboard.press('Enter');
    await expect(rows(page)).toHaveCount(2, { timeout: 60_000 });
    await expect(dock).toHaveAttribute('data-dock', 'collapsed');
    await expect(pill).toBeFocused();
    await expect(ghostItems(page)).toHaveCount(2);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

    // A wider window shows the Try a sound card again, and no pill.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(chip(page, 'Baby')).toBeVisible();
    await expect(pill).toBeHidden();
  });

  test('phone: the ghost caption is the short class name, inside the field, with no ellipsis anywhere and nothing scrolling sideways (R19.4, R19.5)', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await dockPill(page).click();
    await pickSide(page, 'Right');
    await runChip(page, 'Vehicle');
    const caption = await ghostItems(page).first().getAttribute('data-caption');
    expect(caption).toBeTruthy();
    const lines = caption!.split('\n');
    expect(caption).not.toContain('…');
    // The class name, not YAMNet's "Vehicle horn, car horn, honking".
    expect(lines[0]).toMatch(/^Vehicle/);
    expect(caption).not.toContain('honking');
    expect(lines.at(-1)).toMatch(/Medium$/);

    // Each drawn line fits the field less 8 px on each side; a caption too wide for one line has more than one.
    const m = await page.locator('[data-card="ghosts"] canvas').evaluate((c, lines) => {
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = `500 13px ${getComputedStyle(c).getPropertyValue('--bb-font-family')}`;
      return { max: c.clientWidth - 16, widths: lines.map((l) => ctx.measureText(l).width), whole: ctx.measureText(lines.join(' · ')).width };
    }, lines);
    for (const w of m.widths) expect(w).toBeLessThanOrEqual(m.max);
    if (m.whole > m.max) expect(lines.length).toBeGreaterThan(1);

    const ellipsis = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).textOverflow === 'ellipsis').map((e) => e.className));
    expect(ellipsis).toEqual([]);
    const overflow = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth - window.innerWidth,
      cards: [...document.querySelectorAll<HTMLElement>('main [data-card]')].filter((c) => c.scrollWidth > c.clientWidth).map((c) => `${c.dataset.card} ${c.scrollWidth - c.clientWidth}px`),
    }));
    expect(overflow.page).toBeLessThanOrEqual(0);
    expect(overflow.cards).toEqual([]);
  });

  test('layout at 390 px: one column, no sideways scroll, chips in the lower 45%, nothing behind the bar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    // The dock starts folded (ghost-first R6.1), with the whole canvas above it; opened, it holds the chips near the
    // thumb and lays over the field instead of squeezing it (fix round 1).
    await expect(dockPill(page)).toBeVisible();
    const folded = await box(page, '.bb-station-controls');
    const canvasFolded = await box(page, '[data-card="ghosts"] canvas');
    expect(canvasFolded.y + canvasFolded.height).toBeLessThanOrEqual(folded.y);
    await dockPill(page).click();
    await expect(chip(page, 'Voice')).toBeVisible();
    const canvasOpen = await box(page, '[data-card="ghosts"] canvas');
    expect(canvasOpen.height).toBe(canvasFolded.height);
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    expect(scrollWidth, 'page scrolls horizontally').toBeLessThanOrEqual(innerWidth);

    const ghosts = await box(page, '[data-card="ghosts"]');
    const alerts = await box(page, '[data-card="alerts"]');
    const sim = await box(page, '[data-card="simulator"]');
    const pipeline = await box(page, '[data-card="pipeline"]');
    expect(ghosts.y + ghosts.height).toBeLessThanOrEqual(alerts.y);
    expect(alerts.y + alerts.height).toBeLessThanOrEqual(sim.y);
    expect(sim.y + sim.height).toBeLessThanOrEqual(pipeline.y);

    // The bar is compact: the Start listening row, one row for the side, one sideways-scrolling row of chips,
    // the simulated-side sentence.
    const bar0 = await box(page, '.bb-station-controls');
    expect(bar0.height).toBeLessThanOrEqual(300);
    expect(await page.locator('.bb-station-controls').evaluate((b) => b.scrollWidth - b.clientWidth), 'the bar overflows sideways').toBeLessThanOrEqual(0);
    // Two rows of three chips, each whole inside the screen (fix round 1: a sideways row cut the last chip off).
    const chipBoxes = await Promise.all(CHIP_NAMES.map(async (n) => (await chip(page, n).boundingBox())!));
    expect(new Set(chipBoxes.map((b) => Math.round(b.y / 10))).size, 'chip rows').toBeLessThanOrEqual(2);
    for (const b of chipBoxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(390);
    }
    // The title block is visually hidden on the phone but stays for screen readers.
    await expect(page.getByRole('heading', { level: 1, name: 'Listening station' })).toBeAttached();

    const lowest45 = 844 * 0.55;
    const targets = [...CHIP_NAMES.map((n) => chip(page, n)), ...['Left', 'Centre', 'Right'].map((n) => page.locator('label', { has: page.getByLabel(n, { exact: true }) }))];
    for (const t of targets) {
      const b = (await t.boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(lowest45);
      expect(b.y + b.height).toBeLessThanOrEqual(844);
    }

    // Scrolled to the end, the footer clears the fixed bar.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const bar = await box(page, '.bb-station-controls');
    const footer = await box(page, 'footer');
    expect(footer.y + footer.height).toBeLessThanOrEqual(bar.y + 0.5); // subpixel rounding
  });

  test('the Band simulator link leads to the band simulator page', async ({ page }) => {
    await page.goto('/');
    const link = page.getByRole('banner').getByRole('link', { name: 'Band simulator' });
    await expect(link).toHaveAttribute('href', '/band.html');
    await link.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Band simulator');
  });

  test('empty states before the first run, and the status pill for a phone that can vibrate', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Sounds you play or hear land here, newest first.', { exact: true })).toBeVisible();
    await expect(page.getByText('No sounds yet. Choose a sound to try.', { exact: true })).toBeAttached();
    await expect(rows(page)).toHaveCount(0);
    await expect(page.locator('#latest-alert')).toHaveText('No sound yet');
    await expect(idle(page)).toBeVisible();
    await expect(idle(page)).toContainText('All quiet');
    await expect(page.getByRole('list', { name: 'Urgency key' }).getByRole('listitem')).toHaveText(['Low', 'Medium', 'Urgent']);
    await expect(stages(page)).toHaveCount(5);
    // Before the first run no stage shows a time at all (station-polish R3.4).
    await expect(stages(page).getByText('— ms', { exact: true })).toHaveCount(0);
    await expect(stages(page).locator('.bb-stage__time')).toHaveText(['', '', '', '', '']);
    await expect(stages(page).locator('[data-ms]')).toHaveCount(0);
    await expect(page.locator('#station-status [role="status"]')).toHaveText('Phone vibration');
    await expect(page.locator('#station-status svg')).toHaveAttribute('data-glyph', 'phone');
    await expect(message(page)).toHaveText('');
  });

  test('without navigator.vibrate the status pill says the band is not connected', async ({ page }) => {
    await page.addInitScript(() => {
      delete (Navigator.prototype as { vibrate?: unknown }).vibrate;
    });
    await page.goto('/');
    await expect(page.locator('#station-status [role="status"]')).toHaveText('Alerts on screen');
    await expect(page.locator('#station-status svg')).toHaveAttribute('data-glyph', 'circle');
  });

  test('a failed clip request says the clip could not be loaded and adds no row', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.route('**/clips/knock-01.wav', (route) => route.abort());
    // The listener preloads now, so hold the model file to see the press wait for it (fast-hero R1).
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/models/yamnet/model.json', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/');
    await chip(page, 'Knock').click();
    await expect(message(page)).toHaveText('Loading the listener…');
    await expect(chip(page, 'Knock')).toHaveAttribute('aria-disabled', 'true');
    await expect(chip(page, 'Knock')).not.toHaveAttribute('disabled');
    release();
    await expect(message(page)).toHaveText('The clip could not be loaded.', { timeout: MODEL_TIMEOUT });
    await expect(chip(page, 'Knock')).not.toHaveAttribute('aria-disabled', 'true');
    await expect(rows(page)).toHaveCount(0);
    await expect(ghostItems(page)).toHaveCount(0);
    await expect(page.locator('#latest-alert')).toHaveText('No sound yet');
  });
});

test.describe('ghost first view (ghost-first R3, R5, R6, R7)', () => {
  test('1440 x 900: a one-line hero, then the ghost field over 8 columns, whole in the first view, the largest card, not sticky', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(chip(page, 'Voice')).toBeVisible();
    await expect(page.locator('.bb-station-title .bb-eyebrow')).toContainText('Sounds you cannot hear, felt and seen');
    await expect(page.locator('.bb-station-title p:not(.bb-eyebrow):not([data-offline-note])')).toHaveCount(0);
    const title = await box(page, '.bb-station-title');
    expect(title.height).toBeLessThanOrEqual(140);

    const ghosts = await box(page, '[data-card="ghosts"]');
    const listen = await box(page, '[data-card="listen"]');
    expect(ghosts.y).toBeGreaterThanOrEqual(0);
    expect(ghosts.y + ghosts.height).toBeLessThanOrEqual(900);
    expect(ghosts.height).toBeGreaterThanOrEqual(480);
    expect(ghosts.width).toBeGreaterThanOrEqual(2 * listen.width - 2);
    const areas = await page.locator('main [data-card]').evaluateAll((cards) => cards.map((c) => {
      const r = c.getBoundingClientRect();
      return { card: (c as HTMLElement).dataset.card, area: r.width * r.height };
    }));
    const largest = areas.reduce((a, b) => (b.area > a.area ? b : a));
    expect(largest.card).toBe('ghosts');
    expect(await page.locator('[data-card="ghosts"]').evaluate((c) => getComputedStyle(c).position)).toMatch(/^(static|relative)$/);
  });

  test('1440 x 900: scrolled to the pipeline, the ghost field overlaps no card under it, and no station card has a z-index', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(chip(page, 'Voice')).toBeVisible();
    await page.locator('[data-card="pipeline"]').scrollIntoViewIfNeeded();
    const rects = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main [data-card]')].map((c) => {
      const r = c.getBoundingClientRect();
      return { card: c.dataset.card!, top: r.top, bottom: r.bottom, left: r.left, right: r.right, z: getComputedStyle(c).zIndex };
    }));
    const field = rects.find((r) => r.card === 'ghosts')!;
    for (const r of rects) {
      if (r.card === 'ghosts' || r.top < field.top) continue;
      const overlap = r.left < field.right && field.left < r.right && r.top < field.bottom && field.top < r.bottom;
      expect(overlap, `ghost field overlaps ${r.card}`).toBe(false);
    }
    for (const r of rects) expect(r.z, `${r.card} z-index`).toBe('auto');
    // It scrolls away with the page.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const after = await box(page, '[data-card="ghosts"]');
    expect(after.y + after.height).toBeLessThan(0);
  });

  test('390 x 844: the dock starts collapsed and the ghost field fills the space down to it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('.bb-station-controls')).toHaveAttribute('data-dock', 'collapsed');
    await expect(dockPill(page)).toBeVisible();
    await expect(dockPill(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: 'Start listening' })).toBeVisible();
    const bar = await box(page, '.bb-station-controls');
    const ghosts = await box(page, '[data-card="ghosts"]');
    expect(ghosts.height).toBeGreaterThanOrEqual(320);
    expect(ghosts.y + ghosts.height).toBeLessThanOrEqual(bar.y);
    expect(bar.y - (ghosts.y + ghosts.height)).toBeLessThanOrEqual(24);
    await expect(page.getByRole('button', { name: 'Play the demo' })).toBeInViewport();
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
});

test.describe('a desktop without touch', () => {
  test.use({ hasTouch: false });

  test('does not claim phone vibration even when the browser has navigator.vibrate', async ({ page }) => {
    await page.goto('/');
    expect(await page.evaluate(() => typeof navigator.vibrate)).toBe('function');
    await expect(page.locator('#station-status [role="status"]')).toHaveText('Alerts on screen');
    await expect(page.locator('#station-status svg')).not.toHaveAttribute('data-glyph', 'triangle');
  });
});
