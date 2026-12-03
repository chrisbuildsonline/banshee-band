import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// The one-click demo of the empty ghost field (ghost-first R4): a knock on the left, a doorbell on the right and a
// baby crying in the centre, through the real pipeline, at 1440 and 390, with motion and without.
const MODEL_TIMEOUT = 120_000;
const demo = (page: Page) => page.getByRole('button', { name: 'Play the demo' });
const ghostItems = (page: Page) => page.locator('.bb-ghost-field__items li[data-class]');

/** Records console errors and warnings (ReadPixels included) and page errors. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`console ${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  return problems;
}

async function playDemo(page: Page): Promise<void> {
  // The listener preloads at mount (fast-hero R1): the button reads Play the demo once it is ready.
  await expect(demo(page)).toBeInViewport({ timeout: MODEL_TIMEOUT });
  await demo(page).click();
  await expect(ghostItems(page)).toHaveCount(3, { timeout: MODEL_TIMEOUT });
  const sides = await ghostItems(page).evaluateAll((li) => li.map((l) => `${(l as HTMLElement).dataset.class} ${(l as HTMLElement).dataset.side}`));
  // Newest first.
  expect(sides).toEqual(['baby centre', 'doorbell right', 'knock left']);
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`${width}: Play the demo lands three ghosts on their sides with no scrolling and a clean console`, async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    const problems = watch(page);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(demo(page)).toBeVisible({ timeout: MODEL_TIMEOUT });
    const button = demo(page);
    await expect(button).toHaveAttribute('type', 'button');
    const b = (await button.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    const card = (await page.locator('[data-card="ghosts"]').boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(card.y);
    expect(b.y + b.height).toBeLessThanOrEqual(card.y + card.height);
    await expect(page.locator('[data-card="ghosts"]')).toContainText('a knock on the left');
    await playDemo(page);
    await expect(demo(page)).toHaveCount(0);
    // The ghosts are drawn on the canvas, wholly in view; beside the phone preview the Recent row shows whole chips
    // only, so a chip that does not fit is out of view on purpose (it stays in the list for screen readers).
    await expect(page.locator('.bb-ghost-field__canvas')).toBeInViewport({ ratio: 1 });
    await expect(ghostItems(page).first()).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByRole('list', { name: 'Recent sounds' }).getByRole('listitem')).toHaveCount(3);
    expect(problems.filter((p) => /ReadPixels/.test(p))).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('reduced motion: the same three ghosts, and no animation runs', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await playDemo(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('while the model loads the button says so and a press queues the demo, which starts once the model is ready (demo-autoplay R3)', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  // The listener preloads at mount (fast-hero R1), so the model file is held before the page opens.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/models/yamnet/model.json', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/');
  const loading = page.locator('.bb-station-empty__demo');
  await expect(loading).toHaveAttribute('aria-busy', 'true');
  await expect(loading).toContainText('Loading the listener');
  await loading.dispatchEvent('click');
  await page.waitForTimeout(300);
  await expect(ghostItems(page)).toHaveCount(0);
  await expect(loading).toContainText('Starting when ready');
  release();
  // The queued demo starts by itself once the model is ready.
  await expect(ghostItems(page)).toHaveCount(3, { timeout: MODEL_TIMEOUT });
});

test('a failed clip stops the demo with the clip message, no ghost, and the button back', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/clips/knock-01.wav', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  await demo(page).click();
  await expect(page.locator('[data-card="try"] [aria-live="polite"]')).toContainText('could not be loaded', { timeout: MODEL_TIMEOUT });
  await expect(ghostItems(page)).toHaveCount(0);
  await expect(demo(page)).toBeVisible();
  await expect(demo(page)).not.toHaveAttribute('aria-disabled', 'true');
});

test('the demo says its sides are simulated, and the pipeline marks a clip side as simulated', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('.bb-station-empty')).toContainText('simulated sides');
  await expect(page.locator('.bb-station-empty')).toContainText('two microphones');
  await expect(page.locator('[data-card="try"]')).toContainText('Start listening with two microphones to measure it.');
  await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await expect(page.locator('.bb-ghost-field__items li[data-class]')).toHaveCount(3, { timeout: 120_000 });
  await expect(page.locator('[data-card="pipeline"] section[data-stage="bearing"]')).toContainText('Simulated: the clip copied to two channels');
});

test('while a demo ghost lands, only its own chip is lit, never the next one', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible({ timeout: 120_000 });
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __lit: string[] }).__lit = seen;
    const items = document.querySelector('.bb-ghost-field__items')!;
    // At the moment each ghost lands, and for 150 ms after it (while its rings start), record which chips are lit.
    let landed = 0;
    new MutationObserver(() => {
      const n = items.querySelectorAll('li[data-class]').length;
      if (n === landed) return;
      landed = n;
      const t0 = performance.now();
      const look = () => {
        seen.push(`${n}:${[...document.querySelectorAll<HTMLElement>('[data-card="try"] [data-running]')].map((c) => c.dataset.clip).join(',')}`);
        if (performance.now() - t0 < 150) requestAnimationFrame(look);
      };
      look();
    }).observe(items, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await expect(page.locator('.bb-ghost-field__items li[data-class]')).toHaveCount(3, { timeout: 120_000 });
  const seen = await page.evaluate(() => (window as unknown as { __lit: string[] }).__lit);
  // While the knock (the first ghost) lands, the doorbell chip is not lit; while the doorbell lands, the baby chip
  // is not.
  expect(seen.filter((s) => s.startsWith('1:') && s.includes('doorbell-01')).slice(0, 1)).toEqual([]);
  expect(seen.filter((s) => s.startsWith('2:') && s.includes('baby-cry-01')).slice(0, 1)).toEqual([]);
});

test('after the demo a Play again pill offers it once more, and nothing loops by itself', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const again = page.getByRole('button', { name: 'Play again' });
  await expect(again).toBeHidden();
  await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await expect(again).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole('button', { name: 'Stop demo' })).toBeHidden();
  const lit = page.locator('[data-card="try"] [data-running]');
  await page.waitForTimeout(2500);
  await expect(lit).toHaveCount(0);
  await again.click();
  await expect(again).toBeHidden();
  await expect(page.getByRole('button', { name: 'Stop demo' })).toBeVisible();
  await expect(again).toBeVisible({ timeout: 120_000 });
});
