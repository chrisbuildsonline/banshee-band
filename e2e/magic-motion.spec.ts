import { expect, test } from './fixtures';

// Round 5: the Magic UI pass. The mini phone mirror this spec used to test is now the phone preview, which has its own
// spec (e2e/phone-preview.spec.ts). Here: the empty-field ripple never scrolls sideways, and under reduced motion
// nothing animates.
const MODEL_TIMEOUT = 120_000;

test('390 px: the empty-field ripple never scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('under reduced motion nothing animates, on load and after the demo', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible({ timeout: MODEL_TIMEOUT });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await expect(page.locator('.bb-preview')).toHaveAttribute('data-class', 'baby', { timeout: MODEL_TIMEOUT });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
