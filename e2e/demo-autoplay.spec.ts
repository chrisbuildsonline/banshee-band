import type { Page } from '@playwright/test';
import { AUTOPLAYED_KEY, expect, test } from './fixtures';

// The demo plays by itself on a first visit (demo-autoplay). This spec opts in: the shared fixture otherwise sets
// the autoplay flag before every page loads.
test.use({ autoplay: true });

const MODEL_TIMEOUT = 120_000;
const ghostItems = (page: Page) => page.locator('.bb-ghost-field__items li[data-class]');
const playDemo = (page: Page) => page.getByRole('button', { name: 'Play the demo' });
const stopDemo = (page: Page) => page.getByRole('button', { name: 'Stop demo' });
const flag = (page: Page) => page.evaluate((key) => localStorage.getItem(key), AUTOPLAYED_KEY);

/** Holds the model file until the returned function is called, so the page stays in its loading state. */
async function holdModel(page: Page): Promise<() => void> {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/models/yamnet/model.json', async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

test('a first visit shows a ghost within 15 s with no press, and Stop demo stops it', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(ghostItems(page).first()).toBeVisible({ timeout: 15_000 });
  expect(await flag(page)).toBe('done');
  // The pill shows while the demo plays; pressing it stops after the current step.
  const stop = stopDemo(page);
  await expect(stop).toBeVisible();
  await stop.click();
  await expect(stop).toHaveCount(0, { timeout: 30_000 });
  await page.waitForTimeout(4000);
  expect(await ghostItems(page).count()).toBeLessThan(3);
  // The chips are free again.
  await expect(page.locator('[data-card="try"] .bb-station-chip').first()).not.toHaveAttribute('aria-disabled', 'true');
});

test('the Stop demo pill is a keyboard-reachable button with the words and a visible focus', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const stop = stopDemo(page);
  await expect(stop).toBeVisible({ timeout: MODEL_TIMEOUT });
  await stop.focus();
  await expect(stop).toBeFocused();
  const box = (await stop.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Enter');
  await expect(stop).toHaveCount(0, { timeout: 30_000 });
});

test('a second visit does not autoplay', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(ghostItems(page).first()).toBeVisible({ timeout: MODEL_TIMEOUT });
  await page.reload();
  await expect(playDemo(page)).toBeVisible({ timeout: MODEL_TIMEOUT });
  await expect(playDemo(page)).not.toHaveAttribute('aria-disabled', 'true', { timeout: MODEL_TIMEOUT });
  await page.waitForTimeout(4000);
  await expect(ghostItems(page)).toHaveCount(0);
  await expect(stopDemo(page)).toHaveCount(0);
});

test('with reduced motion it does not autoplay and Play the demo is there', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(playDemo(page)).toBeVisible({ timeout: MODEL_TIMEOUT });
  await expect(playDemo(page)).not.toHaveAttribute('aria-disabled', 'true', { timeout: MODEL_TIMEOUT });
  await page.waitForTimeout(4000);
  await expect(ghostItems(page)).toHaveCount(0);
  expect(await flag(page)).toBeNull();
});

test('a click on the page before the model is ready prevents it', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT);
  await page.setViewportSize({ width: 1440, height: 900 });
  const release = await holdModel(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Loading the listener/ })).toBeVisible();
  await page.mouse.click(4, 4);
  release();
  await expect(playDemo(page)).not.toHaveAttribute('aria-disabled', 'true', { timeout: MODEL_TIMEOUT });
  await page.waitForTimeout(4000);
  await expect(ghostItems(page)).toHaveCount(0);
  expect(await flag(page)).toBeNull();
});

test('a key press before the model is ready prevents it too', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT);
  await page.setViewportSize({ width: 1440, height: 900 });
  const release = await holdModel(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Loading the listener/ })).toBeVisible();
  await page.keyboard.press('Shift');
  release();
  await expect(playDemo(page)).not.toHaveAttribute('aria-disabled', 'true', { timeout: MODEL_TIMEOUT });
  await page.waitForTimeout(4000);
  await expect(ghostItems(page)).toHaveCount(0);
});

test('a press while the model loads queues the demo, which starts when it is ready', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const release = await holdModel(page);
  await page.goto('/');
  // aria-disabled while loading, so a real click would wait: the press is dispatched, as a person's click lands.
  await page.locator('.bb-station-empty__demo').dispatchEvent('click');
  const queued = page.getByRole('button', { name: 'Starting when ready…' });
  await expect(queued).toHaveAttribute('aria-disabled', 'true');
  await expect(queued).toHaveAttribute('aria-busy', 'true');
  await page.waitForTimeout(300);
  await expect(ghostItems(page)).toHaveCount(0);
  release();
  await expect(ghostItems(page)).toHaveCount(3, { timeout: MODEL_TIMEOUT });
  // A queued demo is not an autoplay.
  expect(await flag(page)).toBeNull();
});
