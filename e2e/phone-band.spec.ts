import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page } from '@playwright/test';
import { resolve } from 'node:path';
import { expect, test } from './fixtures';

// Your phone is the band (phone-band R14.9): a station and a phone in two browser contexts at 390 x 844. The phone
// stubs navigator.vibrate and records every call; a knock from the left on the station must buzz the left cue then
// the knock rhythm on the phone, and show the left arrow.
const SCREENSHOTS = resolve(import.meta.dirname, 'screenshots');
const MODEL_TIMEOUT = 120_000;

/** A phone context whose navigator.vibrate records each pattern in window.__buzz. */
async function phoneContext(browser: import('@playwright/test').Browser, baseURL: string, vibrate = true): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript((can) => {
    const w = window as unknown as { __buzz: unknown[] };
    w.__buzz = [];
    if (can) Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: (p: unknown) => (w.__buzz.push(p), true) });
    else Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: undefined });
  }, vibrate);
  return ctx;
}

/** Pairs a phone on the station and returns the phone page URL (path and query) from the card. */
async function pair(station: Page): Promise<{ room: string; path: string }> {
  await station.getByRole('button', { name: 'Pair a phone' }).click();
  await expect.poll(() => station.evaluate(() => sessionStorage.getItem('banshee-band.relay-room.v2'))).not.toBeNull();
  const saved = await station.evaluate(() => JSON.parse(sessionStorage.getItem('banshee-band.relay-room.v2') ?? 'null'));
  expect(saved.room).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  return { room: saved.room, path: `/phone.html?room=${saved.room}&key=${saved.bandToken}` };
}

/** Axe (WCAG 2.0 A/AA and 2.1 AA, no rule off) on the phone page as it is. */
async function axe(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

const buzz = (page: Page) => page.evaluate(() => (window as unknown as { __buzz: unknown[] }).__buzz);

test('a knock from the left on the station buzzes the left cue and the knock rhythm on the phone, with the left arrow', async ({ page: station, browser, baseURL }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await station.setViewportSize({ width: 390, height: 844 });
  await station.goto('/');
  const { path } = await pair(station);

  const ctx = await phoneContext(browser, baseURL!);
  const phone = await ctx.newPage();
  const problems: string[] = [];
  phone.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text()));
  await phone.goto(path);
  await expect(phone.getByRole('heading', { level: 1 })).toHaveText('Phone band');
  await expect(phone.locator('[data-state]')).toHaveAttribute('data-state', 'connected');
  await expect(phone.getByRole('status')).toHaveText('Station connected');
  expect(await axe(phone), 'phone page before the tap, Night').toEqual([]);
  await phone.getByRole('button', { name: 'Wear the band' }).click();
  await expect(phone.getByText('Wearing the band. Keep this screen on.')).toBeVisible();
  await expect(station.locator('[data-card="phone-band"] [role="status"]')).toHaveText('1 phone band connected');
  await expect(station.locator('[data-card="phone-band"]')).toContainText('Ready to vibrate');

  await station.locator('.bb-station-dock__pill').click();
  await station.getByLabel('Left', { exact: true }).check();
  await station.locator('[data-card="try"]').getByRole('button', { name: 'Knock', exact: true }).click();
  await expect(phone.locator('.bb-phone__class')).toHaveText('Knock', { timeout: MODEL_TIMEOUT });
  await expect.poll(() => buzz(phone)).toEqual([1, [40, 160, 70, 100, 70]]);
  await expect(phone.locator('[data-arrow]')).toHaveAttribute('data-arrow', 'left');
  await expect(phone.locator('.bb-phone__detail')).toHaveText('Left · Medium');
  await expect(phone.locator('[aria-live="polite"]')).toHaveText('Knock, from the left, medium urgency');
  await expect(station.locator('[data-card="pipeline"]')).toContainText('Phone band');
  await phone.screenshot({ path: resolve(SCREENSHOTS, 'phone-390-night.png') });
  expect(await axe(phone), 'phone page with an alert, Night').toEqual([]);
  await phone.getByRole('button', { name: 'Day', exact: true }).click();
  await phone.evaluate(() => (document.body.dataset.edge = 'none'));
  expect(await axe(phone), 'phone page with an alert, Day').toEqual([]);
  await phone.screenshot({ path: resolve(SCREENSHOTS, 'phone-390-day.png') });
  // Keyboard: the theme buttons are reachable and show the focus ring.
  await phone.keyboard.press('Tab');
  expect(await phone.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe('none');
  expect(problems).toEqual([]);
  await ctx.close();
});

test('a phone without vibration says so, shows no Wear the band, and still shows the alert', async ({ page: station, browser, baseURL }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await station.goto('/');
  const { path } = await pair(station);
  const ctx = await phoneContext(browser, baseURL!, false);
  const phone = await ctx.newPage();
  await phone.goto(path);
  await expect(phone.getByText('This phone cannot vibrate from a web page (iPhone Safari cannot). You will still see each alert here.')).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Wear the band' })).toHaveCount(0);
  expect(await axe(phone), 'phone page without vibration').toEqual([]);
  await expect(station.locator('[data-card="phone-band"]')).toContainText('Screen only: this phone cannot vibrate');
  await station.getByLabel('Right', { exact: true }).check();
  await station.locator('[data-card="try"]').getByRole('button', { name: 'Doorbell', exact: true }).click();
  await expect(phone.locator('[data-arrow]')).toHaveAttribute('data-arrow', 'right', { timeout: MODEL_TIMEOUT });
  await ctx.close();
});

test('the phone link needs its key: a bad link makes no relay call, a wrong key finds no station', async ({ browser, baseURL }) => {
  const ctx = await phoneContext(browser, baseURL!);
  const phone = await ctx.newPage();
  const relay: string[] = [];
  phone.on('request', (r) => new URL(r.url()).pathname.startsWith('/relay/') && relay.push(r.url()));
  await phone.goto('/phone.html?room=nope');
  await expect(phone.getByText('This link has no valid room. Scan the code on the station again.')).toBeVisible();
  expect(relay).toEqual([]);
  expect(await axe(phone), 'phone page, bad link').toEqual([]);
  await phone.goto(`/phone.html?room=K7QX2M&key=${'x'.repeat(22)}`);
  await expect(phone.locator('[data-state]')).toHaveAttribute('data-state', 'no-station');
  await expect(phone.getByText(/This code no longer works/)).toBeVisible();
  await ctx.close();
});

test('the Phone band card shows the QR code and the address when the relay reports a LAN address', async ({ page }) => {
  await page.route('**/relay/info', (route) =>
    route.fulfill({ json: { ok: true, v: 1, addresses: ['192.168.1.23', '10.0.0.5'], port: 5287, listensBeyondLocalhost: true, publicHost: null } }),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const card = page.locator('[data-card="phone-band"]');
  await expect(card.getByRole('status')).toHaveText('Pair a phone to show its code.');
  const { room } = await pair(page);
  await expect(card.getByRole('status')).toHaveText('Waiting for a phone');
  const url = await card.locator('.bb-station-phone__url').textContent();
  expect(url).toMatch(new RegExp(`^http://192\\.168\\.1\\.23:5287/phone\\.html\\?room=${room}&key=[\\w-]{22}$`));
  await expect(card.getByRole('img')).toHaveAttribute('aria-label', `QR code. Scan it with the phone camera to open ${url}`);
  await expect(card.locator('svg path')).toHaveCount(1);
  await card.getByText('Other addresses').click();
  await expect(card.locator('.bb-station-phone__other-list li')).toHaveText([new RegExp('^http://10\\.0\\.0\\.5:5287/phone\\.html')]);
  // The code is in the pair overlay, a modal dialog: the page behind it is inert, so the theme is set directly.
  for (const theme of ['night', 'day'] as const) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await card.getByRole('dialog', { name: 'Scan with your phone' }).screenshot({ path: resolve(SCREENSHOTS, `phone-card-1440-${theme}.png`) });
  }
});

test('a static host without the relay: the card says so and makes no more relay calls', async ({ page }) => {
  const relay: string[] = [];
  page.on('request', (r) => new URL(r.url()).pathname.startsWith('/relay/') && relay.push(new URL(r.url()).pathname));
  await page.route('**/relay/info', (route) => route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('/');
  await expect(page.locator('[data-card="phone-band"] [role="status"]')).toContainText('This server has no phone relay');
  await expect(page.getByRole('button', { name: 'Pair a phone' })).toHaveCount(0);
  expect(relay).toEqual(['/relay/info']);
});
