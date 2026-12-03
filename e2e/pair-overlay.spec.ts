import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { resolve } from 'node:path';
import { expect, test } from './fixtures';

// Pair a phone (fix round 2): the code opens large in a centred overlay instead of below the fold, and a station
// with no phone can preview the phone band inline.
const SCREENSHOTS = resolve(import.meta.dirname, 'screenshots');

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Scan with your phone' });

/** As a hosted station answers (the dev server itself listens on localhost only, so it shows no code). */
test.beforeEach(async ({ page }) => {
  await page.route('**/relay/info', (route) =>
    route.fulfill({ json: { ok: true, v: 1, addresses: [], port: 5287, listensBeyondLocalhost: true, publicHost: null, publicUrl: 'https://banshee-band.onrender.com' } }),
  );
});

async function axe(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

for (const [w, h] of [[1440, 900], [390, 844]] as const) {
  test(`${w} px: Pair a phone opens the code large and centred, Escape and Done close it, Show code opens it again`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.getByRole('button', { name: 'Pair a phone' }).click();
    await expect(dialog(page)).toBeVisible();
    const qr = (await dialog(page).locator('.bb-station-phone__qr').boundingBox())!;
    expect(qr.width).toBeGreaterThanOrEqual(280);
    expect(qr.x).toBeGreaterThanOrEqual(0);
    expect(qr.y).toBeGreaterThanOrEqual(0);
    expect(qr.x + qr.width).toBeLessThanOrEqual(w);
    expect(qr.y + qr.height).toBeLessThanOrEqual(h);
    const box = (await dialog(page).boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - w / 2)).toBeLessThanOrEqual(2);
    await expect(dialog(page)).toContainText('Waiting for a phone');
    expect(await axe(page), 'the open overlay').toEqual([]);
    for (const theme of ['night', 'day'] as const) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await page.screenshot({ path: resolve(SCREENSHOTS, `pair-overlay-${w}-${theme}.png`) });
    }

    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    const show = page.getByRole('button', { name: 'Show code' });
    await expect(show).toBeFocused();
    await show.click();
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Done' }).click();
    await expect(dialog(page)).toBeHidden();
  });
}

test('the overlay closes by itself when a phone opens the link', async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Pair a phone' }).click();
  await expect(dialog(page)).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('banshee-band.relay-room.v2')!));
  const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  const phone = await ctx.newPage();
  await phone.goto(`/phone.html?room=${saved.room}&key=${saved.bandToken}`);
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator('[data-card="phone-band"] [role="status"]')).toHaveText('1 phone band connected');
  await ctx.close();
});

const previewDialog = (page: Page) => page.getByRole('dialog', { name: 'Phone band preview' });
const previewButton = (page: Page) => page.getByRole('button', { name: 'No phone? Preview the phone band' });

// station-polish R1: the preview is a button that opens a centred dialog, not a panel below the fold.
for (const [w, h] of [[1440, 900], [390, 844]] as const) {
  test(`${w} px: No phone? Preview the phone band opens a centred dialog with the whole frame in view, and closing removes the frame`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    const button = previewButton(page);
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    // The iframe exists only while the dialog is open.
    await expect(page.locator('iframe')).toHaveCount(0);

    await button.click();
    await expect(previewDialog(page)).toBeVisible();
    const iframe = page.locator('iframe[title="Phone band preview"]');
    await expect(iframe).toHaveCount(1);
    await expect(iframe).toHaveAttribute('src', 'phone.html?preview=1');
    await expect(previewDialog(page).locator('iframe')).toHaveCount(1);
    await expect(previewDialog(page)).toContainText('These alerts are examples, not sounds heard here.');

    const frameBox = (await iframe.boundingBox())!;
    expect(frameBox.x).toBeGreaterThanOrEqual(0);
    expect(frameBox.y).toBeGreaterThanOrEqual(0);
    expect(frameBox.x + frameBox.width).toBeLessThanOrEqual(w);
    expect(frameBox.y + frameBox.height).toBeLessThanOrEqual(h);
    expect(Math.abs(frameBox.x + frameBox.width / 2 - w / 2)).toBeLessThanOrEqual(2);
    const box = (await previewDialog(page).boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - w / 2)).toBeLessThanOrEqual(2);
    expect(Math.abs(box.y + box.height / 2 - h / 2)).toBeLessThanOrEqual(2);
    const closeBox = (await previewDialog(page).getByRole('button', { name: 'Close' }).boundingBox())!;
    expect(closeBox.y + closeBox.height).toBeLessThanOrEqual(h);
    expect(closeBox.height).toBeGreaterThanOrEqual(44);

    // The example alerts run inside the frame.
    const frame = page.frameLocator('iframe[title="Phone band preview"]');
    await expect(frame.locator('.bb-phone__class')).toHaveText('Knock', { timeout: 15_000 });
    await expect(frame.getByRole('status')).toHaveText('Preview');
    // The "examples" sentence is said once, under the frame, not again inside it.
    await expect(frame.locator('body')).not.toContainText('examples');
    for (const theme of ['night', 'day'] as const) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      expect(await axe(page), `the preview dialog in ${theme}`).toEqual([]);
    }
    await page.evaluate(() => (document.documentElement.dataset.theme = 'night'));
    await page.screenshot({ path: resolve(SCREENSHOTS, `phone-preview-${w}-night.png`) });

    // Escape closes it, removes the frame and puts the focus back on the button.
    await page.keyboard.press('Escape');
    await expect(previewDialog(page)).toBeHidden();
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(button).toBeFocused();

    // Close does the same.
    await button.click();
    await expect(previewDialog(page)).toBeVisible();
    await expect(page.locator('iframe[title="Phone band preview"]')).toHaveCount(1);
    await previewDialog(page).getByRole('button', { name: 'Close' }).click();
    await expect(previewDialog(page)).toBeHidden();
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(button).toBeFocused();
  });
}

test('End pairing closes the room on the server and the card goes back to Pair a phone', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const deletes: string[] = [];
  page.on('request', (r) => r.method() === 'DELETE' && deletes.push(new URL(r.url()).pathname));
  await page.getByRole('button', { name: 'Pair a phone' }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Done' }).click();
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('banshee-band.relay-room.v2')!));
  await page.getByRole('button', { name: 'End pairing' }).click();
  await expect(page.getByRole('button', { name: 'Pair a phone' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'End pairing' })).toBeHidden();
  await expect.poll(() => deletes).toEqual([`/relay/${saved.room}`]);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('banshee-band.relay-room.v2') ?? 'null'))).toBeNull();
  await expect(page.locator('[data-card="phone-band"] [role="status"]')).toHaveText('Pair a phone to show its code.');
});
