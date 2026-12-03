import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// fast-hero: the listener preloads and the demo button says so honestly (R1, R2), the first ghost lands within a
// second on a warm load (R3), and the ghost field is the hero: bigger canvas, bigger ghosts, less copy (R4 to R6).
const MODEL_TIMEOUT = 120_000;
const LOADING = 'Loading the listener…';
const demo = (page: Page) => page.locator('.bb-station-empty__demo');
const ghostItems = (page: Page) => page.locator('.bb-ghost-field__items li[data-class]');
const canvas = (page: Page) => page.locator('[data-card="ghosts"] canvas');

/** Waits until the demo button is ready: it reads Play the demo and is no longer busy. */
async function ready(page: Page): Promise<void> {
  await expect(demo(page)).toHaveText('Play the demo', { timeout: MODEL_TIMEOUT });
  await expect(demo(page)).not.toHaveAttribute('aria-busy', 'true');
}

/** Presses the demo and waits for its three ghosts (knock, doorbell, baby, newest first). */
async function playDemo(page: Page): Promise<void> {
  await demo(page).click();
  await expect(ghostItems(page)).toHaveCount(3, { timeout: MODEL_TIMEOUT });
  await expect(ghostItems(page).first()).toHaveAttribute('data-class', 'baby');
}

test.describe('the loading state (fast-hero R1, R2)', () => {
  test('a cold load shows the ring and "Loading the listener…", ignores a press, then becomes Play the demo', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/models/yamnet/model.json', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/');

    // The button is the loading state from the first paint: words, ring, aria-busy, aria-disabled, no play icon.
    await expect(demo(page)).toHaveText(LOADING);
    await expect(demo(page)).toHaveAttribute('aria-busy', 'true');
    await expect(demo(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(demo(page)).not.toHaveAttribute('disabled', /.*/);
    await expect(demo(page).locator('.bb-shimmer__spinner')).toBeVisible();
    await expect(demo(page).locator('svg')).toBeHidden();
    await expect(page.getByRole('button', { name: LOADING })).toBeVisible();
    // The ring turns once per second (the token --bb-motion-spin).
    const durations = await demo(page).locator('.bb-shimmer__spinner').evaluate((el) => el.getAnimations().map((a) => (a.effect?.getTiming().duration as number) ?? 0));
    expect(durations).toEqual([1000]);
    const b = (await demo(page).boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThanOrEqual(44);

    // A press does nothing: no run, no ghost, and no message in the Try a sound card.
    await demo(page).dispatchEvent('click');
    await page.waitForTimeout(300);
    await expect(ghostItems(page)).toHaveCount(0);
    await expect(demo(page)).toHaveText(LOADING);

    release();
    await ready(page);
    await expect(demo(page)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(demo(page).locator('.bb-shimmer__spinner')).toBeHidden();
    await expect(demo(page).locator('svg')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Play the demo' })).toBeVisible();
  });

  test('a chip pressed during the load waits for it and says "Loading the listener…"; the demo button stays loading', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/models/yamnet/model.json', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/');
    await expect(demo(page)).toHaveText(LOADING);
    await page.locator('[data-card="try"]').getByRole('button', { name: 'Knock', exact: true }).click();
    await expect(page.locator('[data-card="try"] [aria-live="polite"]')).toHaveText(LOADING);
    await expect(demo(page)).toHaveText(LOADING);
    release();
    await expect(ghostItems(page)).toHaveCount(1, { timeout: MODEL_TIMEOUT });
    await expect(ghostItems(page).first()).toHaveAttribute('data-class', 'knock');
  });

  test('reduced motion: the ring is still, with the same words', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route('**/models/yamnet/model.json', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/');
    await expect(demo(page)).toHaveText(LOADING);
    await expect(demo(page).locator('.bb-shimmer__spinner')).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    release();
    await ready(page);
  });
});

test.describe('a warm first ghost (fast-hero R3)', () => {
  test('on a second load in the same context, the first ghost lands under 1000 ms after the press', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await ready(page);
    // Warm: the model and the clips are now in the browser's cache.
    await page.goto('/');
    await ready(page);

    await page.evaluate(() => {
      const t: { press?: number; ghost?: number } = {};
      (window as unknown as { __heroTimes: typeof t }).__heroTimes = t;
      document.addEventListener(
        'click',
        (e) => {
          if ((e.target as Element).closest('.bb-station-empty__demo')) t.press = performance.now();
        },
        true,
      );
      const items = document.querySelector('.bb-ghost-field__items')!;
      new MutationObserver(() => {
        if (t.ghost === undefined && items.querySelector('li[data-class]')) t.ghost = performance.now();
      }).observe(items, { childList: true, subtree: true });
    });
    await demo(page).click();
    await ghostItems(page).first().waitFor({ timeout: MODEL_TIMEOUT });
    const times = await page.evaluate(() => (window as unknown as { __heroTimes: { press?: number; ghost?: number } }).__heroTimes);
    expect(times.press, 'the press was seen').toBeDefined();
    expect(times.ghost, 'a ghost was seen').toBeDefined();
    expect(times.ghost! - times.press!).toBeLessThan(1000);
    // The demo goes on: the other two land later, as before.
    await expect(ghostItems(page)).toHaveCount(3, { timeout: MODEL_TIMEOUT });
  });
});

test.describe('the ghost field is the hero (fast-hero R4, R5, R6)', () => {
  test('1440 x 900: a canvas 460 px wide and 576 px high above the fold beside the phone preview, ghosts at least 72 and 120 px, the key row under Recent, a screenshot', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await ready(page);

    const c = (await canvas(page).boundingBox())!;
    expect(c.height).toBeGreaterThanOrEqual(576);
    // The phone preview takes a 240 px column beside the canvas (phone-preview R1.2 amends fast-hero R5.1: 460, not 720).
    expect(c.width).toBeGreaterThanOrEqual(460);
    expect(c.y).toBeGreaterThanOrEqual(0);
    expect(c.y + c.height).toBeLessThanOrEqual(900);
    const card = (await page.locator('[data-card="ghosts"]').boundingBox())!;
    expect(card.y + card.height).toBeLessThanOrEqual(900);

    // Less copy: the Listen card's one short line, no subtitle in the field, the legend under the Recent row.
    await expect(page.locator('[data-card="listen"]')).toContainText('Listens on this device only. Nothing is recorded or sent.');
    await expect(page.locator('[data-card="ghosts"]')).not.toContainText('Shape is the sound');
    await expect(page.locator('[data-card="ghosts"]').getByRole('list', { name: 'Urgency key' })).toHaveCount(0);
    const foot = page.locator('[data-ghost-foot]');
    await expect(foot).toContainText('Shape is the sound, place is the side, glow is how urgent.');
    await expect(foot.getByRole('list', { name: 'Urgency key' }).getByRole('listitem')).toHaveText(['Low', 'Medium', 'Urgent']);
    const alerts = (await page.locator('[data-card="alerts"]').boundingBox())!;
    const footBox = (await foot.boundingBox())!;
    expect(footBox.y).toBeGreaterThanOrEqual(alerts.y + alerts.height - 1);
    const pipeline = (await page.locator('[data-card="pipeline"]').boundingBox())!;
    expect(pipeline.y).toBeGreaterThanOrEqual(footBox.y + footBox.height - 1);

    await playDemo(page);
    // The boxes are in canvas px, from the same layout the canvas draws (data-box).
    await expect.poll(async () => Number(await page.locator('.bb-ghost-field__items li[data-class="knock"]').getAttribute('data-box'))).toBeGreaterThanOrEqual(72);
    expect(Number(await page.locator('.bb-ghost-field__items li[data-class="doorbell"]').getAttribute('data-box'))).toBeGreaterThanOrEqual(72);
    expect(Number(await page.locator('.bb-ghost-field__items li[data-class="baby"]').getAttribute('data-box'))).toBeGreaterThanOrEqual(120);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'e2e/screenshots/hero-1440-night.png' });
  });

  test('390 x 844: a canvas at least 460 px high above the dock, the demo inside the view, a screenshot', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await ready(page);
    const c = (await canvas(page).boundingBox())!;
    const bar = (await page.locator('.bb-station-controls').boundingBox())!;
    expect(c.height).toBeGreaterThanOrEqual(460);
    expect(c.y + c.height).toBeLessThanOrEqual(bar.y);
    await expect(demo(page)).toBeInViewport();
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);

    await playDemo(page);
    // Every ghost box fits the field: inside the canvas width, none larger than the 144 px an urgent ghost may be.
    const boxes = await ghostItems(page).evaluateAll((li) => li.map((l) => Number((l as HTMLElement).dataset.box)));
    for (const box of boxes) {
      expect(box).toBeGreaterThan(0);
      expect(box).toBeLessThanOrEqual(144);
    }
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'e2e/screenshots/hero-390-night.png' });
  });
});

test.describe('the first-visit hint on a phone (fast-hero R6)', () => {
  test.use({ onboarded: false });

  test('390 x 844: no hint; How it works is still reachable from Settings (Show intro again)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(demo(page)).toBeVisible();
    await expect(page.locator('[data-hint]')).toBeHidden();
    await expect(page.getByRole('button', { name: 'How it works' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Show intro again' }).click();
    await expect(page.getByRole('dialog', { name: 'Welcome to Banshee Band' })).toBeVisible();
  });

  test('1440 x 900: the hint still shows', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('[data-hint]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'How it works' })).toBeVisible();
  });
});
