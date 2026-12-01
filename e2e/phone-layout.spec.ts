import AxeBuilder from '@axe-core/playwright';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { resolve } from 'node:path';
import { expect, test } from './fixtures';

// The phone page layout and the urgent screen (phone-band R18, fix round 2). A station page pairs a phone as in
// e2e/phone-band.spec.ts; the alerts are then posted straight to the relay as the station, so the sound model is
// never loaded. Geometry is read from the DOM: the arrow inside the alert card, the ghost centred, one card height.
const SCREENSHOTS = resolve(import.meta.dirname, 'screenshots');
const WIDTHS = [320, 375, 390, 412] as const;
const HEIGHT = 844;

type Side = 'left' | 'right' | 'centre' | 'unknown';
const SIDES: readonly Side[] = ['left', 'right', 'centre', 'unknown'];

interface Paired {
  room: string;
  stationToken: string;
  bandToken: string;
  path: string;
}

/** The alert message of src/relay/protocol.ts (validateMessage): a knock of medium urgency, or an alarm of high. */
function alertMessage(side: Side, urgent: boolean) {
  return urgent
    ? { v: 1, kind: 'alert', class: 'alarm', side, urgency: 'high', label: 'Alarm', vibrate: [400, 200, 400, 200, 400] }
    : { v: 1, kind: 'alert', class: 'knock', side, urgency: 'medium', label: 'Knock', vibrate: [70, 100, 70] };
}

/** Presses Pair a phone on the station and reads the room and both tokens from sessionStorage. */
async function pair(station: Page): Promise<Paired> {
  await station.getByRole('button', { name: 'Pair a phone' }).click();
  await expect.poll(() => station.evaluate(() => sessionStorage.getItem('banshee-band.relay-room.v2'))).not.toBeNull();
  const saved = await station.evaluate(() => JSON.parse(sessionStorage.getItem('banshee-band.relay-room.v2') ?? 'null'));
  expect(saved.room).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  return { room: saved.room, stationToken: saved.stationToken, bandToken: saved.bandToken, path: `/phone.html?room=${saved.room}&key=${saved.bandToken}` };
}

/** Posts one alert to the relay as the station, with the station token. */
async function send(station: Page, paired: Paired, side: Side, urgent: boolean): Promise<void> {
  const response = await station.request.post(`/relay/${paired.room}?role=station&token=${paired.stationToken}`, { data: alertMessage(side, urgent) });
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ ok: true });
}

/** A phone context of the given width, with navigator.vibrate stubbed so the page can arm. */
async function phoneContext(browser: Browser, baseURL: string, width: number, reducedMotion: 'reduce' | 'no-preference' = 'no-preference'): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL, viewport: { width, height: HEIGHT }, hasTouch: true, reducedMotion });
  await ctx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: () => true });
  });
  return ctx;
}

/** Opens the phone page for the room and waits for the station to be seen. */
async function openPhone(ctx: BrowserContext, paired: Paired): Promise<Page> {
  const phone = await ctx.newPage();
  await phone.goto(paired.path);
  await expect(phone.locator('[data-state]')).toHaveAttribute('data-state', 'connected');
  return phone;
}

/** Waits until the phone shows an alert of this side (sides change from one alert to the next in these tests). */
async function shown(phone: Page, side: Side): Promise<void> {
  await expect(phone.locator('.bb-phone__stage [data-arrow]')).toHaveAttribute('data-arrow', side);
}

interface Geometry {
  card: { left: number; right: number; top: number; bottom: number; height: number; centreX: number };
  arrow: { left: number; right: number; top: number; bottom: number } | null;
  ghostCentreX: number;
  ghostWidth: number;
  space2: number;
  overflowX: number;
}

/** Reads the card, the arrow (or the ring), the ghost and the --bb-space-2 token. Layout sizes, not animated ones. */
function geometry(phone: Page): Promise<Geometry> {
  return phone.evaluate(() => {
    const card = document.querySelector('.bb-phone__stage')!.getBoundingClientRect();
    const arrowEl = document.querySelector('.bb-phone__stage [data-arrow]');
    const arrow = arrowEl ? arrowEl.getBoundingClientRect() : null;
    const ghost = document.querySelector('.bb-phone__stage .bb-ghost-glyph') as SVGElement;
    // The ghost may pulse (a transform), so take its centre from the layout box: offsetLeft is not on SVG, so
    // use the box of its parent grid cell origin plus its computed width, which a transform does not change.
    const g = ghost.getBoundingClientRect();
    const ghostWidth = parseFloat(getComputedStyle(ghost).width);
    const space2 = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bb-space-2'));
    return {
      card: { left: card.left, right: card.right, top: card.top, bottom: card.bottom, height: card.height, centreX: card.left + card.width / 2 },
      arrow: arrow ? { left: arrow.left, right: arrow.right, top: arrow.top, bottom: arrow.bottom } : null,
      ghostCentreX: g.left + g.width / 2,
      ghostWidth,
      space2,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}

/** The arrow is inside the card with at least --bb-space-2 to spare, and the ghost is centred. */
function expectFits(g: Geometry, label: string): void {
  expect(g.space2, `${label}: --bb-space-2 is 8px`).toBe(8);
  expect(g.overflowX, `${label}: no horizontal overflow`).toBeLessThanOrEqual(0);
  expect(Math.abs(g.ghostCentreX - g.card.centreX), `${label}: ghost centre off the card centre`).toBeLessThanOrEqual(2);
  if (g.arrow) {
    expect(g.arrow.left - g.card.left, `${label}: arrow to the left edge`).toBeGreaterThanOrEqual(g.space2);
    expect(g.card.right - g.arrow.right, `${label}: arrow to the right edge`).toBeGreaterThanOrEqual(g.space2);
    expect(g.arrow.top - g.card.top, `${label}: arrow to the top edge`).toBeGreaterThanOrEqual(g.space2);
    expect(g.card.bottom - g.arrow.bottom, `${label}: arrow to the bottom edge`).toBeGreaterThanOrEqual(g.space2);
  }
}

/** The computed colour of a token, as the browser paints it (a probe element, so hex and rgb forms agree). */
function tokenColour(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return colour;
  }, token);
}

const bodyBackground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

/** Axe (WCAG 2.0 A/AA and 2.1 AA, no rule off) on the phone page as it is. */
async function axe(page: Page): Promise<string[]> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Waits for the 800 ms edge flash to end, so axe does not measure text under the bar. */
const edgeClear = (page: Page) => expect(page.locator('body')).toHaveAttribute('data-edge', 'none', { timeout: 5000 });

for (const width of WIDTHS) {
  test(`${width} px: the arrow stays inside the card, the ghost is centred and the card keeps one height`, async ({ page: station, browser, baseURL }) => {
    await station.goto('/');
    const paired = await pair(station);
    const ctx = await phoneContext(browser, baseURL!, width);
    const phone = await openPhone(ctx, paired);

    // Idle: no alert yet. The card height of every other state is compared with this one.
    await expect(phone.locator('.bb-phone__visual')).toHaveAttribute('data-idle', '');
    const idle = await geometry(phone);
    expectFits(idle, `${width} idle`);

    for (const side of SIDES) {
      await send(station, paired, side, false);
      await shown(phone, side);
      const g = await geometry(phone);
      expectFits(g, `${width} ${side}`);
      expect(g.arrow, `${width} ${side} shows an arrow or the ring`).not.toBeNull();
      expect(Math.abs(g.card.height - idle.card.height), `${width} ${side}: card height ${g.card.height} against idle ${idle.card.height}`).toBeLessThanOrEqual(1);
    }
    await ctx.close();
  });

  test(`${width} px: the urgent screen keeps the same fit and one card height for every side`, async ({ page: station, browser, baseURL }) => {
    await station.goto('/');
    const paired = await pair(station);
    const ctx = await phoneContext(browser, baseURL!, width);
    const phone = await openPhone(ctx, paired);

    let first: Geometry | undefined;
    for (const side of SIDES) {
      await send(station, paired, side, true);
      await shown(phone, side);
      await expect(phone.locator('html')).toHaveAttribute('data-urgent', '');
      const g = await geometry(phone);
      expectFits(g, `${width} urgent ${side}`);
      first ??= g;
      expect(Math.abs(g.card.height - first.card.height), `${width} urgent ${side}: card height ${g.card.height} against ${first.card.height}`).toBeLessThanOrEqual(1);
    }
    await ctx.close();
  });
}

test('an urgent alert takes over the whole viewport, doubles and pulses the ghost, and Got it gives the normal look back', async ({ page: station, browser, baseURL }) => {
  await station.goto('/');
  const paired = await pair(station);
  const ctx = await phoneContext(browser, baseURL!, 390);
  const phone = await openPhone(ctx, paired);
  const problems: string[] = [];
  phone.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(m.text()));

  // A normal alert first: the normal look, and the ghost's normal width.
  await send(station, paired, 'left', false);
  await shown(phone, 'left');
  await expect(phone.locator('html')).not.toHaveAttribute('data-urgent', /.*/);
  await expect(phone.getByRole('button', { name: 'Got it' })).toBeHidden();
  const canvas = await tokenColour(phone, '--bb-color-canvas');
  const normal = await geometry(phone);

  // An urgent alert: the urgent screen.
  await send(station, paired, 'right', true);
  await shown(phone, 'right');
  await expect(phone.locator('html')).toHaveAttribute('data-urgent', '');
  const urgentColour = await tokenColour(phone, '--bb-urgent-screen');
  expect(urgentColour).not.toBe(canvas);
  expect(await bodyBackground(phone)).toBe(urgentColour);

  // Full bleed: the body covers the viewport, and the top bar and the footer paint nothing of their own.
  const bleed = await phone.evaluate(() => {
    const body = document.body.getBoundingClientRect();
    const clear = (selector: string) => getComputedStyle(document.querySelector(selector)!).backgroundColor;
    return {
      coversWidth: body.left <= 0 && body.right >= window.innerWidth,
      coversHeight: body.top <= 0 && body.bottom >= window.innerHeight,
      topbar: clear('.bb-phone-topbar'),
      footer: clear('.bb-phone-footer'),
      image: getComputedStyle(document.body).backgroundImage,
    };
  });
  expect(bleed.coversWidth).toBe(true);
  expect(bleed.coversHeight).toBe(true);
  expect(bleed.topbar).toBe('rgba(0, 0, 0, 0)');
  expect(bleed.footer).toBe('rgba(0, 0, 0, 0)');
  expect(bleed.image).toBe('none');

  // The ghost is about twice as wide, and it pulses once per --bb-motion-pulse with ease-in-out.
  const urgent = await geometry(phone);
  expect(urgent.ghostWidth / normal.ghostWidth).toBeGreaterThan(1.8);
  expect(urgent.ghostWidth / normal.ghostWidth).toBeLessThan(2.2);
  const pulse = await phone.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.bb-phone__stage .bb-ghost-glyph')!);
    return { name: style.animationName, duration: style.animationDuration, timing: style.animationTimingFunction, count: style.animationIterationCount };
  });
  expect(pulse.name).not.toBe('none');
  expect(pulse.duration).toBe('2.4s');
  expect(pulse.timing).toBe('ease-in-out');
  expect(pulse.count).toBe('infinite');

  // The words are the same words, and the announcement says "urgent".
  await expect(phone.locator('.bb-phone__class')).toHaveText('Alarm');
  await expect(phone.locator('.bb-phone__detail')).toHaveText('Right · Urgent');
  await expect(phone.locator('[aria-live="polite"]')).toHaveText('Alarm, from the right, urgent');
  await expect(phone.locator('[role="alert"], [aria-live="assertive"]')).toHaveCount(0);

  // Got it: a real button of at least 44 x 44 px with a visible focus ring.
  const gotIt = phone.getByRole('button', { name: 'Got it' });
  await expect(gotIt).toBeVisible();
  const box = await gotIt.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.width).toBeGreaterThanOrEqual(44);
  await gotIt.focus();
  await phone.keyboard.press('Shift+Tab');
  await phone.keyboard.press('Tab');
  expect(await gotIt.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
  expect(await gotIt.evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth))).toBeGreaterThanOrEqual(3);

  // A newer urgent alert keeps the urgent screen.
  await send(station, paired, 'left', true);
  await shown(phone, 'left');
  await expect(phone.locator('html')).toHaveAttribute('data-urgent', '');

  // Got it returns to the normal look with the same words.
  await gotIt.click();
  await expect(phone.locator('html')).not.toHaveAttribute('data-urgent', /.*/);
  expect(await bodyBackground(phone)).not.toBe(urgentColour);
  await expect(phone.getByRole('button', { name: 'Got it' })).toBeHidden();
  await expect(phone.locator('.bb-phone__class')).toHaveText('Alarm');
  await expect(phone.locator('.bb-phone__detail')).toHaveText('Left · Urgent');
  expect(await phone.evaluate(() => document.activeElement?.classList.contains('bb-phone__stage'))).toBe(true);
  const back = await geometry(phone);
  expect(back.ghostWidth).toBeCloseTo(normal.ghostWidth, 0);

  // A newer urgent alert shows the urgent screen again, and a newer one that is not urgent ends it.
  await send(station, paired, 'centre', true);
  await shown(phone, 'centre');
  await expect(phone.locator('html')).toHaveAttribute('data-urgent', '');
  await send(station, paired, 'unknown', false);
  await shown(phone, 'unknown');
  await expect(phone.locator('html')).not.toHaveAttribute('data-urgent', /.*/);
  await expect(phone.locator('.bb-phone__class')).toHaveText('Knock');

  expect(problems).toEqual([]);
  await ctx.close();
});

test('the urgent screen passes axe in Night and in Day and is saved as a screenshot', async ({ page: station, browser, baseURL }) => {
  await station.goto('/');
  const paired = await pair(station);
  const ctx = await phoneContext(browser, baseURL!, 390);
  const phone = await openPhone(ctx, paired);

  await send(station, paired, 'left', true);
  await shown(phone, 'left');
  await expect(phone.locator('html')).toHaveAttribute('data-urgent', '');
  await edgeClear(phone);
  await expect(phone.locator('html')).toHaveAttribute('data-theme', 'night');
  expect(await axe(phone), 'urgent screen, Night').toEqual([]);
  await phone.screenshot({ path: resolve(SCREENSHOTS, 'phone-urgent-night.png'), animations: 'disabled' });

  await phone.getByRole('button', { name: 'Day', exact: true }).click();
  await expect(phone.locator('html')).toHaveAttribute('data-theme', 'day');
  await expect(phone.locator('html')).toHaveAttribute('data-urgent', '');
  expect(await bodyBackground(phone)).toBe(await tokenColour(phone, '--bb-urgent-screen'));
  expect(await axe(phone), 'urgent screen, Day').toEqual([]);
  await phone.screenshot({ path: resolve(SCREENSHOTS, 'phone-urgent-day.png'), animations: 'disabled' });
  await ctx.close();
});

test('under reduced motion the urgent screen has no animation and a still large ghost', async ({ page: station, browser, baseURL }) => {
  await station.goto('/');
  const paired = await pair(station);
  const ctx = await phoneContext(browser, baseURL!, 390, 'reduce');
  const phone = await openPhone(ctx, paired);

  await send(station, paired, 'right', false);
  await shown(phone, 'right');
  const normal = await geometry(phone);

  await send(station, paired, 'left', true);
  await shown(phone, 'left');
  await expect(phone.locator('html')).toHaveAttribute('data-urgent', '');
  const urgent = await geometry(phone);
  expect(urgent.ghostWidth / normal.ghostWidth).toBeGreaterThan(1.8);

  const moving = await phone.evaluate(() =>
    [...document.querySelectorAll('*')]
      .filter((el) => {
        const s = getComputedStyle(el);
        return s.animationName !== 'none' || parseFloat(s.transitionDuration) > 0;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className && typeof el.className === 'string' ? el.className : ''}`),
  );
  expect(moving, 'elements with an animation or a transition under reduced motion').toEqual([]);
  expect(await phone.evaluate(() => getComputedStyle(document.querySelector('.bb-phone__stage .bb-ghost-glyph')!).transform)).toBe('none');
  await ctx.close();
});

// station-polish R10: the 16 px edge flash covers no control or text. The top bar has the shell's inline clearance, so
// the brand and the theme control sit clear of both bars at every phone width.
for (const width of WIDTHS) {
  test(`${width} px: nothing sits under the left or the right edge flash bar, the top bar included`, async ({ page: station, browser, baseURL }) => {
    await station.goto('/');
    const paired = await pair(station);
    const ctx = await phoneContext(browser, baseURL!, width);
    const phone = await openPhone(ctx, paired);

    for (const side of ['left', 'right'] as const) {
      // The flash is on for the side while its alert is shown; the bars are fixed boxes whatever their opacity.
      await send(station, paired, side, false);
      await shown(phone, side);
      const report = await phone.evaluate(() => {
        const bar = (cls: string) => document.querySelector(cls)!.getBoundingClientRect();
        const leftBar = bar('.bb-phone__edge--left');
        const rightBar = bar('.bb-phone__edge--right');
        // Controls and text: links, buttons, headings, paragraphs, spans with their own text and the brand mark.
        const nodes = [...document.querySelectorAll('.bb-phone-topbar *, main *, footer *')].filter((el) => {
          if (el.closest('[aria-hidden="true"]') && !el.matches('svg')) return false;
          const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');
          return el.matches('a, button, h1, h2, svg.bb-brand__mark, .bb-segmented') || own;
        });
        const offenders: string[] = [];
        let checked = 0;
        for (const el of nodes) {
          const r = el.getBoundingClientRect();
          // A visually hidden label (1 px) is not text a person can see.
          if (r.width <= 1 || r.height <= 1) continue;
          checked++;
          const name = `${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className : (el.getAttribute('class') ?? '')}`;
          if (r.left < leftBar.right - 0.5) offenders.push(`${name} starts at ${r.left.toFixed(1)}, under the left bar (ends ${leftBar.right})`);
          if (r.right > rightBar.left + 0.5) offenders.push(`${name} ends at ${r.right.toFixed(1)}, under the right bar (starts ${rightBar.left})`);
        }
        const brand = document.querySelector('.bb-phone-topbar .bb-brand')!.getBoundingClientRect();
        const toggle = document.querySelector('.bb-phone-topbar .bb-segmented')!.getBoundingClientRect();
        return {
          offenders,
          checked,
          leftBarRight: leftBar.right,
          rightBarLeft: rightBar.left,
          brandLeft: brand.left,
          toggleRight: toggle.right,
          overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      expect(report.checked, `${width} ${side}: elements checked`).toBeGreaterThan(5);
      expect(report.leftBarRight, 'the left bar is 16 px wide').toBe(16);
      expect(report.rightBarLeft, 'the right bar is 16 px wide').toBe(width - 16);
      // The two top-bar controls named in the finding, with the same 28 px clearance as the shell.
      expect(report.brandLeft, `${width} ${side}: brand clear of the left bar`).toBeGreaterThanOrEqual(report.leftBarRight);
      expect(report.toggleRight, `${width} ${side}: theme control clear of the right bar`).toBeLessThanOrEqual(report.rightBarLeft);
      expect(report.offenders, `${width} ${side}`).toEqual([]);
      expect(report.overflowX, `${width} ${side}: the top bar does not overflow`).toBeLessThanOrEqual(0);
    }
    await ctx.close();
  });
}
