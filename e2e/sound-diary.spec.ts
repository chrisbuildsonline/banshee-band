import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const SCREENSHOTS = resolve(import.meta.dirname, 'screenshots');
/** The first run loads the sound model in the browser, which can take a while. */
const MODEL_TIMEOUT = 120_000;
const KEY = 'banshee-band.diary.v1';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa'];
const EMPTY_TEXT = "Today's sounds will collect here.";
const CLOCK = '\\d\\d:\\d\\d';

const card = (page: Page) => page.locator('[data-card="diary"]');
const sounds = (page: Page) => card(page).getByRole('list', { name: 'Sounds today' }).getByRole('listitem');
const sides = (page: Page) => card(page).getByRole('list', { name: 'Sides today' }).getByRole('listitem');
const rowItems = (page: Page, side: 'Left' | 'Centre' | 'Right') => card(page).getByRole('list', { name: `${side} alerts` }).getByRole('listitem');
const clear = (page: Page) => card(page).getByRole('button', { name: 'Clear diary', exact: true });
const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY);

/** Records console errors and warnings and page errors. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`console ${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  return problems;
}

async function night(page: Page): Promise<void> {
  await page.locator('[data-theme-choice="night"]').click();
}

/** Fills the diary before the page loads: a mix of sounds and sides, an urgent one and an unknown side. */
async function seed(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    if (localStorage.getItem(key) !== null) return;
    const now = Date.now();
    const midnight = new Date(now).setHours(0, 0, 0, 0);
    const mk = (cls: string, side: string, urgency: string, secondsAgo: number) => ({ cls, side, urgency, at: Math.max(midnight, now - secondsAgo * 1000) });
    localStorage.setItem(
      key,
      JSON.stringify([
        mk('knock', 'left', 'medium', 600),
        mk('voice', 'right', 'low', 540),
        mk('doorbell', 'right', 'medium', 420),
        mk('baby', 'centre', 'high', 300),
        mk('vehicle', 'unknown', 'medium', 200),
        mk('alarm', 'left', 'high', 90),
        mk('knock', 'left', 'medium', 30),
      ]),
    );
  }, KEY);
}

test.describe('sound diary', () => {
  test('is empty at first, with its text and no Clear diary button', async ({ page }) => {
    await page.goto('/');
    await expect(card(page).getByRole('heading', { name: 'Sound diary', level: 2 })).toBeVisible();
    await expect(card(page).getByText(EMPTY_TEXT)).toBeVisible();
    await expect(clear(page)).toHaveCount(0);
    await expect(sounds(page)).toHaveCount(0);
    // The card sits above the Pipeline card.
    const diary = await card(page).boundingBox();
    const pipeline = await page.locator('[data-card="pipeline"]').boundingBox();
    expect(diary!.y + diary!.height).toBeLessThanOrEqual(pipeline!.y + 1);
  });

  test('after Play the demo it counts the sounds and sides, a reload keeps them and Clear diary empties it', async ({ page }) => {
    test.setTimeout(MODEL_TIMEOUT + 60_000);
    const problems = watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await night(page);
    await page.getByRole('button', { name: 'Play the demo' }).click();

    await expect(sounds(page)).toHaveText([new RegExp('^Knock\\s*1$'), new RegExp('^Doorbell\\s*1$'), new RegExp('^Baby\\s*1$')], { timeout: MODEL_TIMEOUT });
    await expect(sides(page)).toHaveText([/^Left\s*1$/, /^Centre\s*1$/, /^Right\s*1$/]);

    // The timeline: one row each, with the text equivalents.
    await expect(rowItems(page, 'Left')).toHaveText([new RegExp(`^Knock, left, medium, ${CLOCK}$`)]);
    await expect(rowItems(page, 'Right')).toHaveText([new RegExp(`^Doorbell, right, medium, ${CLOCK}$`)]);
    await expect(rowItems(page, 'Centre')).toHaveText([new RegExp(`^Baby, centre, urgent, ${CLOCK}$`)]);
    await expect(clear(page)).toBeVisible();
    await expect(card(page).getByText(EMPTY_TEXT)).toBeHidden();

    // Stored: four fields per entry and nothing else.
    const entries = JSON.parse((await stored(page))!) as Record<string, unknown>[];
    expect(entries).toHaveLength(3);
    for (const e of entries) expect(Object.keys(e).sort()).toEqual(['at', 'cls', 'side', 'urgency']);

    await page.reload();
    await expect(sounds(page)).toHaveText([/^Knock\s*1$/, /^Doorbell\s*1$/, /^Baby\s*1$/]);
    await expect(sides(page)).toHaveText([/^Left\s*1$/, /^Centre\s*1$/, /^Right\s*1$/]);

    // Clear diary asks nothing and empties it.
    await clear(page).click();
    await expect(card(page).getByText(EMPTY_TEXT)).toBeVisible();
    await expect(sounds(page)).toHaveCount(0);
    await expect(clear(page)).toHaveCount(0);
    await expect(card(page).getByRole('heading', { name: 'Sound diary' })).toBeFocused();
    expect(await stored(page)).toBe('[]');
    await page.reload();
    await expect(card(page).getByText(EMPTY_TEXT)).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('ignores a corrupt stored value and starts empty', async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, '{not json'), KEY);
    const problems = watch(page);
    await page.goto('/');
    await expect(card(page).getByText(EMPTY_TEXT)).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('a filled diary shows the timeline, passes axe in Night and is not keyboard noise (1440)', async ({ page }) => {
    await seed(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await night(page);
    await expect(sounds(page)).toHaveCount(6);
    await expect(rowItems(page, 'Left')).toHaveCount(3);
    await expect(rowItems(page, 'Centre')).toHaveCount(2);
    await expect(rowItems(page, 'Right')).toHaveCount(2);
    await expect(rowItems(page, 'Centre').filter({ hasText: 'Vehicle, side unknown, medium' })).toHaveCount(1);
    await expect(rowItems(page, 'Left').filter({ hasText: 'Alarm, left, urgent' })).toHaveCount(1);

    // The only Tab stop in the card is Clear diary.
    const tabbable = await card(page).evaluate((el) => [...el.querySelectorAll<HTMLElement>('a, button, input, select, textarea, [tabindex]')].filter((e) => e.tabIndex >= 0).map((e) => e.textContent?.trim()));
    expect(tabbable).toEqual(['Clear diary']);

    // Full width at 1440 px, in its own row above the Pipeline card.
    const box = await card(page).boundingBox();
    const main = await page.locator('[data-card="pipeline"]').boundingBox();
    expect(box!.width).toBeGreaterThan(1000);
    expect(Math.abs(box!.width - main!.width)).toBeLessThanOrEqual(2);
    expect(box!.y + box!.height).toBeLessThanOrEqual(main!.y + 1);

    await card(page).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).include('[data-card="diary"]').analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    await page.screenshot({ path: resolve(SCREENSHOTS, 'diary-1440-night.png') });
  });

  test('on a phone the card is one column, does not scroll sideways and passes axe in Night (390)', async ({ page }) => {
    await seed(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await night(page);
    await expect(sounds(page)).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const box = await card(page).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);

    await card(page).evaluate((e) => e.scrollIntoView({ block: 'start' }));
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).include('[data-card="diary"]').analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    await page.screenshot({ path: resolve(SCREENSHOTS, 'diary-390-night.png') });
  });
});

test('the timeline\'s "Now" moves on with the clock, once a minute', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-03T14:30:10') });
  await seed(page);
  await page.goto('/');
  const end = card(page).locator('.bb-diary__axis-end');
  await expect(end).toHaveText('Now 14:30');
  await page.clock.runFor(60_000);
  await expect(end).toHaveText('Now 14:31');
  await page.clock.runFor(120_000);
  await expect(end).toHaveText('Now 14:33');
});
