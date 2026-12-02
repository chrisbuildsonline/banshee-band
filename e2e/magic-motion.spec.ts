import { resolve } from 'node:path';
import { expect, test } from './fixtures';

// Round 5: the Magic UI pass and the mini phone mirror. The mirror says it is a simulated preview when no phone is
// paired; under reduced motion nothing animates.
const SCREENSHOTS = resolve(import.meta.dirname, 'screenshots');
const MODEL_TIMEOUT = 120_000;

test('390 px: no mini phone in the crowded head, and the empty-field ripple never scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.bb-mirror')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

for (const [w, h] of [[1440, 900]] as const) {
  test(`${w} px: the urgent baby lands with the mini phone buzzing, labelled as simulated`, async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    const mirror = page.locator('.bb-mirror');
    await expect(mirror).toHaveAttribute('aria-hidden', 'true');
    await expect(mirror.locator('.bb-mirror__caption')).toHaveText('Phone, simulated');
    await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible({ timeout: MODEL_TIMEOUT });
    await page.getByRole('button', { name: 'Play the demo' }).click();
    await expect(mirror).toHaveAttribute('data-class', 'baby', { timeout: MODEL_TIMEOUT });
    await expect(mirror).toHaveAttribute('data-urgent', '');
    await expect(mirror.locator('.bb-mirror__word')).toHaveText('Baby');
    await expect(mirror.locator('[data-arrow="centre"]')).toHaveCount(1);
    // Inside the ghost field card.
    const card = (await page.locator('[data-card="ghosts"]').boundingBox())!;
    const box = (await mirror.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(card.x);
    expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
    await page.screenshot({ path: resolve(SCREENSHOTS, `magic-${w}-night.png`) });
  });
}

test('under reduced motion nothing animates, on load and after the demo', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible({ timeout: MODEL_TIMEOUT });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await expect(page.locator('.bb-mirror')).toHaveAttribute('data-class', 'baby', { timeout: MODEL_TIMEOUT });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
