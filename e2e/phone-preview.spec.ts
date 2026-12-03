import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// phone-preview: a large phone beside the canvas in the ghost field card from 720 px, showing what the phone page
// shows for each alert (R1 to R5). aria-hidden decoration, so the alert is still announced once by the Latest alert.
const SCREENSHOTS = resolve(import.meta.dirname, 'screenshots');
const MODEL_TIMEOUT = 120_000;
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa'];

const preview = (page: Page) => page.locator('.bb-preview');
const canvas = (page: Page) => page.locator('[data-card="ghosts"] canvas');

/** The pulses in the baby pattern, from the bundled pattern data: the number of ticks a centre alert draws. */
function babyPulses(): number {
  const data = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/haptics/patterns.json'), 'utf8')) as { class: string; pulses: unknown[] }[];
  return data.find((p) => p.class === 'baby')!.pulses.length;
}

/** Presses Play the demo and waits until the baby, the last of its three sounds, is on the preview. */
async function playDemo(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible({ timeout: MODEL_TIMEOUT });
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await expect(preview(page)).toHaveAttribute('data-class', 'baby', { timeout: MODEL_TIMEOUT });
}

test('1440 x 900: before any sound the preview waits, beside a canvas of at least 460 px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(preview(page)).toBeVisible();
  await expect(preview(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(preview(page).locator('.bb-preview__title')).toHaveText('Phone preview (simulated)');
  await expect(preview(page).locator('.bb-preview__word')).toHaveText('Waiting for a sound');
  await expect(preview(page).locator('.bb-preview__tick')).toHaveCount(0);
  const c = (await canvas(page).boundingBox())!;
  expect(c.width).toBeGreaterThanOrEqual(460);
  expect(c.height).toBeGreaterThanOrEqual(560);
});

test('1440 x 900: after the demo the preview shows the urgent baby, its ticks, to the right of the canvas above the fold', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await playDemo(page);

  const p = preview(page);
  // The urgent screen, the up arrow of the centre, the words.
  await expect(p).toHaveAttribute('data-urgent', '');
  await expect(p.locator('.bb-preview__arrow[data-arrow="centre"]')).toHaveCount(1);
  await expect(p.locator('.bb-preview__word')).toHaveText('Baby');
  await expect(p.locator('.bb-preview__detail')).toHaveText('Centre · Urgent');
  await expect(p.locator('.bb-preview__title')).toHaveText('Phone preview (simulated)');
  await expect(p.locator('.bb-ghost-glyph')).toHaveCount(1);

  // One tick per pulse of the pattern (the centre has no side cue), all of the same width.
  const pulses = babyPulses();
  await expect(p.locator('.bb-preview__tick')).toHaveCount(pulses);
  await expect(p).toHaveAttribute('data-ticks', String(pulses));
  const widths = await p.locator('.bb-preview__tick').evaluateAll((ticks) => ticks.map((t) => (t as HTMLElement).style.width));
  expect(new Set(widths).size).toBe(1);

  // Where it is: to the right of the canvas, inside the ghost field card, 220 to 260 px wide, above the fold.
  const card = (await page.locator('[data-card="ghosts"]').boundingBox())!;
  const c = (await canvas(page).boundingBox())!;
  const b = (await p.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(c.x + c.width - 0.5);
  expect(b.x).toBeGreaterThanOrEqual(card.x);
  expect(b.x + b.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
  expect(b.y).toBeGreaterThanOrEqual(card.y);
  expect(b.y + b.height).toBeLessThanOrEqual(card.y + card.height + 0.5);
  expect(b.width).toBeGreaterThanOrEqual(220);
  expect(b.width).toBeLessThanOrEqual(260);
  expect(b.y + b.height).toBeLessThanOrEqual(900);
  expect(card.y + card.height).toBeLessThanOrEqual(900);
  expect(c.width).toBeGreaterThanOrEqual(460);
  expect(c.height).toBeGreaterThanOrEqual(560);

  // The edge flash ends after 800 ms; the urgent screen stays until the next alert.
  await expect(p).toHaveAttribute('data-edge', 'none');
  await expect(p).toHaveAttribute('data-urgent', '');

  await page.waitForTimeout(1500);
  await page.screenshot({ path: resolve(SCREENSHOTS, 'phone-preview-1440-night.png') });
});

test('1440 x 900: axe is clean in Night with the preview idle and after the urgent alert', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.locator('[data-theme-choice="night"]').click();
  const idle = await new AxeBuilder({ page }).withTags(TAGS).include('[data-card="ghosts"]').analyze();
  expect(idle.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  await playDemo(page);
  await page.waitForTimeout(1500);
  const urgent = await new AxeBuilder({ page }).withTags(TAGS).include('[data-card="ghosts"]').analyze();
  expect(urgent.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
});

test('390 x 844: the preview is hidden, and the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(preview(page)).toBeHidden();
  expect(await preview(page).evaluate((node) => getComputedStyle(node).display)).toBe('none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('under reduced motion nothing of the preview animates, on load and after the demo, and the states still change', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible({ timeout: MODEL_TIMEOUT });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await expect(preview(page)).toHaveAttribute('data-class', 'baby', { timeout: MODEL_TIMEOUT });
  await expect(preview(page)).toHaveAttribute('data-urgent', '');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await preview(page).locator('.bb-preview__playhead').evaluate((node) => getComputedStyle(node).display)).toBe('none');
});
