import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// station-polish: five first-visit fixes. Offline line keeps its space (R2), the empty pipeline shows no number (R3),
// the band simulator's motor cards say Off, the live level, then the peak (R4), and the empty alerts card is one
// helpful line (R5). The preview dialog (R1) is covered in e2e/pair-overlay.spec.ts.
const SCREENSHOTS = resolve(import.meta.dirname, 'screenshots');
/** The first run loads the sound model in the browser, which can take a while. */
const MODEL_TIMEOUT = 120_000;
const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const;

const box = (page: Page, selector: string) =>
  page.evaluate((s) => {
    const r = document.querySelector(s)!.getBoundingClientRect();
    return { x: r.x, y: r.y + window.scrollY, width: r.width, height: r.height };
  }, selector);

test.describe('the offline line keeps its space (R2)', () => {
  for (const size of SIZES) {
    test(`${size.width} x ${size.height}: setting data-offline-ready moves nothing`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await expect(page.locator('[data-card="ghosts"]')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // The dev server never registers the worker, but a production build may have set the flag already.
      await page.evaluate(() => document.documentElement.removeAttribute('data-offline-ready'));

      const note = page.locator('[data-offline-note]');
      await expect(note).toBeHidden();
      const before = { title: await box(page, '.bb-station-title'), ghosts: await box(page, '[data-card="ghosts"]'), note: await box(page, '[data-offline-note]') };
      // The note sits on the eyebrow's line (on a phone the title section is not shown at all), so showing it can
      // move nothing; it is never display: none on a desktop.
      if (size.width >= 720) expect(await note.evaluate((e) => getComputedStyle(e).display)).not.toBe('none');

      await page.evaluate(() => document.documentElement.setAttribute('data-offline-ready', 'true'));
      const after = { title: await box(page, '.bb-station-title'), ghosts: await box(page, '[data-card="ghosts"]'), note: await box(page, '[data-offline-note]') };
      expect(after).toEqual(before);
      if (size.width >= 720) await expect(note).toBeVisible();
    });
  }
});

test.describe('the empty pipeline shows no number (R3)', () => {
  test('before the first run: the line in the number place, no unit, no dash, no "— ms"', async ({ page }) => {
    await page.setViewportSize(SIZES[0]);
    await page.goto('/');
    const pipeline = page.locator('[data-card="pipeline"]');
    const latency = pipeline.locator('.bb-latency');
    await expect(latency).toHaveAttribute('data-empty', '');
    await expect(latency.locator('.bb-latency__figure')).toHaveText('Onset to output: Run a sound to measure it.');
    await expect(latency.locator('.bb-latency__number')).toHaveText('Run a sound to measure it.');
    await expect(latency.locator('.bb-latency__unit')).toHaveText('');
    await expect(latency.locator('.bb-latency__note')).toHaveText('');
    await expect(latency.locator('.bb-latency__figure')).not.toHaveAttribute('data-latency-ms', /.*/);
    await expect(latency).not.toHaveAttribute('data-latency-source', /.*/);
    // Not a huge figure: caption size, not display size.
    const size = await latency.locator('.bb-latency__number').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(size).toBeLessThanOrEqual(16);

    await expect(pipeline).not.toContainText('—');
    await expect(pipeline).not.toContainText('— ms');
    await expect(pipeline.locator('.bb-stage__time')).toHaveText(['', '', '', '', '']);
    await expect(pipeline.locator('[data-ms]')).toHaveCount(0);
    const lines = pipeline.locator('section[data-stage] .bb-stage__body');
    await expect(lines).toHaveText(['No clip yet', 'No label yet', 'No side yet', 'No pattern yet', 'Nothing played yet']);
  });
});

test.describe('the empty alerts card (R5)', () => {
  for (const size of SIZES) {
    test(`${size.width} x ${size.height}: one helpful line, collapsed, roles and names kept`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      const card = page.locator('[data-card="alerts"]');
      await expect(card).toHaveAttribute('data-empty', '');
      const hint = card.getByText('Sounds you play or hear land here, newest first.', { exact: true });
      await expect(hint).toBeVisible();

      // On a phone as tall as its hint plus padding; on a desktop it keeps the row's height beside the simulator
      // with the hint (a faint ghost and the line) in its middle, so the row has no hole.
      const cardBox = (await card.boundingBox())!;
      const hintBox = (await hint.boundingBox())!;
      if (size.width < 720) expect(cardBox.height).toBeLessThanOrEqual(hintBox.height + 100);
      else expect(Math.abs(hintBox.y + hintBox.height / 2 - (cardBox.y + cardBox.height / 2))).toBeLessThanOrEqual(8);

      // The live region, the headings, the list and the old empty texts stay for screen readers.
      const latest = page.locator('#latest-alert');
      await expect(latest).toHaveAttribute('aria-live', 'polite');
      await expect(latest).toHaveAttribute('aria-atomic', 'true');
      await expect(latest).toHaveText('No sound yet');
      await expect(page.getByRole('region', { name: 'Latest alert' })).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'Latest alert' })).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'Recent sounds' })).toHaveCount(1);
      await expect(page.getByRole('list', { name: 'Recent sounds' })).toHaveCount(1);
      await expect(card.getByText('No sounds yet. Choose a sound to try.', { exact: true })).toBeAttached();
      // ...but they are visually hidden (the clip technique), not display: none.
      expect((await latest.boundingBox())!.width).toBeLessThanOrEqual(1);
      expect(await latest.evaluate((e) => getComputedStyle(e).display)).not.toBe('none');
      await expect(card.locator('a[href], button, input, select, textarea, [tabindex]')).toHaveCount(0);
      await expect(hint).not.toHaveAttribute('aria-live', /.*/);
    });
  }

  test('after the first sound the hint goes and the card shows as before; the pipeline shows its numbers', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 30_000);
    await page.setViewportSize(SIZES[0]);
    await page.goto('/');
    const card = page.locator('[data-card="alerts"]');
    const emptyHeight = (await card.boundingBox())!.height;
    await page.getByRole('button', { name: 'Knock', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Recent sounds' }).getByRole('listitem').first()).toContainText('Knock', { timeout: MODEL_TIMEOUT });

    await expect(card).not.toHaveAttribute('data-empty', /.*/);
    await expect(card.getByText('Sounds you play or hear land here, newest first.', { exact: true })).toBeHidden();
    await expect(page.locator('#latest-alert')).toContainText('Knock');
    await expect(card.getByRole('heading', { name: 'Latest alert' })).toBeVisible();
    await expect(card.getByRole('heading', { name: 'Recent sounds' })).toBeVisible();
    expect((await card.boundingBox())!.height).toBeGreaterThan(emptyHeight);

    const pipeline = page.locator('[data-card="pipeline"]');
    await expect(pipeline.locator('.bb-latency')).not.toHaveAttribute('data-empty', /.*/);
    await expect(pipeline.locator('.bb-latency__number')).toHaveText(/^\d+(\.\d)?$/);
    await expect(pipeline.locator('.bb-latency__unit')).toHaveText('ms');
    await expect(pipeline.locator('.bb-stage__time')).toHaveText([/^\d+(\.\d)? ms$/, /^\d+(\.\d)? ms$/, /^\d+(\.\d)? ms$/, /^\d+(\.\d)? ms$/, /^\d+(\.\d)? ms$/]);
  });
});

test.describe('the motor cards of the band simulator (R4)', () => {
  const START = new Date('2026-10-31T12:00:00Z');
  const PAUSED = new Date('2026-10-31T12:05:00Z');
  const KNOCK_TOTAL_MS = 240;

  /** Opens band.html with fake timers paused, so the simulator only moves when the test runs the clock. */
  async function open(page: Page): Promise<void> {
    await page.clock.install({ time: START });
    await page.goto('/band.html');
    await page.clock.pauseAt(PAUSED);
  }

  const motor = (page: Page, side: 'left' | 'right') => page.locator(`[data-motor="${side}"]`);
  const num = (page: Page, side: 'left' | 'right') => motor(page, side).locator('.bb-motor__num');
  const caption = (page: Page, side: 'left' | 'right') => motor(page, side).locator('.bb-motor__caption');
  const fill = (page: Page, side: 'left' | 'right') => motor(page, side).locator('.bb-motor__fill').evaluate((e) => (e as HTMLElement).style.width);
  const level = (page: Page, side: 'left' | 'right') => motor(page, side).getAttribute('data-level').then(Number);
  const height = async (page: Page, side: 'left' | 'right') => (await motor(page, side).boundingBox())!.height;

  async function choose(page: Page, sideName: string, sound: string): Promise<void> {
    await page.getByRole('radio', { name: sideName, exact: true }).check();
    await page.getByRole('group', { name: 'Sound' }).getByRole('button', { name: sound, exact: true }).click();
  }

  for (const size of SIZES) {
    test(`${size.width} px: Off before a pattern, the live level while it plays, then the peak with its caption`, async ({ page }) => {
      await page.setViewportSize(size);
      await open(page);

      // Before any pattern: Off, no percent sign, no caption, an empty bar.
      for (const side of ['left', 'right'] as const) {
        await expect(num(page, side)).toHaveText('Off');
        await expect(motor(page, side).locator('.bb-motor__unit')).toBeHidden();
        expect(await motor(page, side).evaluate((e) => (e as HTMLElement).innerText), 'no percent sign before a pattern').not.toContain('%');
        await expect(caption(page, side)).toHaveText('');
        await expect(motor(page, side)).toHaveAttribute('data-state', 'off');
        expect(await fill(page, side)).toBe('0%');
      }
      const idleHeights = [await height(page, 'left'), await height(page, 'right')];

      // While it plays: the live level, as before.
      await choose(page, 'Left', 'Knock');
      const peak = { left: await level(page, 'left'), right: await level(page, 'right') };
      expect(peak.left).toBeGreaterThan(peak.right);
      expect(peak.right).toBeGreaterThan(0);
      for (const side of ['left', 'right'] as const) {
        await expect(num(page, side)).toHaveText(String(peak[side]));
        await expect(motor(page, side).locator('.bb-motor__unit')).toHaveText('%');
        await expect(motor(page, side)).toHaveAttribute('data-state', 'live');
        await expect(caption(page, side)).toHaveText('');
        expect(await fill(page, side)).toBe(`${peak[side]}%`);
      }
      // A rest inside the pattern is a live 0 with its unit, not Off and not the peak.
      await page.clock.runFor(70);
      await expect(num(page, 'left')).toHaveText('0');
      await expect(motor(page, 'left').locator('.bb-motor__unit')).toBeVisible();
      await expect(motor(page, 'left')).toHaveAttribute('data-state', 'live');
      await page.clock.runFor(100);
      await expect(num(page, 'left')).toHaveText(String(peak.left));
      expect(await height(page, 'left')).toBe(idleHeights[0]);

      // At the end: the peak of that pattern for each motor, the bar at that level, the caption, still.
      await page.clock.runFor(KNOCK_TOTAL_MS - 170);
      for (const side of ['left', 'right'] as const) {
        await expect(motor(page, side)).toHaveAttribute('data-state', 'peak');
        await expect(num(page, side)).toHaveText(String(peak[side]));
        await expect(motor(page, side)).toHaveAttribute('data-peak', String(peak[side]));
        await expect(motor(page, side).locator('.bb-motor__unit')).toHaveText('%');
        await expect(caption(page, side)).toHaveText('Peak of the last pattern');
        expect(await level(page, side)).toBe(0);
        expect(await fill(page, side)).toBe(`${peak[side]}%`);
      }
      // The caption was reserved, so the card did not grow.
      expect([await height(page, 'left'), await height(page, 'right')]).toEqual(idleHeights);
      // Still: nothing changes later, and the Pattern card agrees (the last pattern stays on screen).
      await page.clock.runFor(5000);
      await expect(num(page, 'left')).toHaveText(String(peak.left));
      await expect(caption(page, 'left')).toHaveText('Peak of the last pattern');
      await expect(page.locator('.bb-timeline__name')).toHaveText('Knock, left stronger');

      // The next pattern starts: back to the live level, no caption.
      await choose(page, 'Right', 'Doorbell');
      for (const side of ['left', 'right'] as const) {
        await expect(motor(page, side)).toHaveAttribute('data-state', 'live');
        await expect(caption(page, side)).toHaveText('');
      }
      expect(await level(page, 'right')).toBeGreaterThan(await level(page, 'left'));
    });
  }

  test('the live line is still set once per choice, and nothing in a motor card is live', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const w = window as unknown as { __live: string[] };
      w.__live = [];
      const live = document.querySelector('.bb-sim__live')!;
      new MutationObserver(() => w.__live.push(live.textContent ?? '')).observe(live, { childList: true, characterData: true, subtree: true });
    });
    const announced = () => page.evaluate(() => (window as unknown as { __live: string[] }).__live.filter((t) => t !== ''));
    await expect(page.locator('[aria-live]')).toHaveCount(3);
    await expect(page.locator('.bb-motor [aria-live], .bb-motor [role="status"], .bb-motor [role="alert"]')).toHaveCount(0);

    await choose(page, 'Left', 'Knock');
    await expect.poll(announced).toEqual(['Knock, left stronger']);
    await page.clock.runFor(KNOCK_TOTAL_MS + 500);
    // The peak state changes the cards and not the live line.
    await expect(motor(page, 'left')).toHaveAttribute('data-state', 'peak');
    expect(await announced()).toEqual(['Knock, left stronger']);
    await page.clock.runFor(5000);
    expect(await announced()).toEqual(['Knock, left stronger']);
  });
});

test.describe('screenshots', () => {
  for (const [size, name] of [
    [SIZES[0], 'polish-1440-night.png'],
    [SIZES[1], 'polish-390-night.png'],
  ] as const) {
    test(`the first visit at ${size.width} px in Night`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/');
      await page.locator('[data-theme-choice="night"]').click();
      await expect(page.locator('[data-card="alerts"]')).toHaveAttribute('data-empty', '');
      await page.mouse.move(0, 0);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await page.screenshot({ path: resolve(SCREENSHOTS, name), fullPage: true });
    });
  }
});
