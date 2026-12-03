import { expect, test as base } from '@playwright/test';

/** The intro's flag (src/station/onboarding.ts). */
export const ONBOARDED_KEY = 'banshee-band.onboarded.v1';
/** The demo autoplay's once-per-browser flag (demo-autoplay). */
export const AUTOPLAYED_KEY = 'banshee-band.autoplayed.v1';

/**
 * The shared `test`: by default every page starts as a returning visitor (the first-run intro already done, and the
 * demo already autoplayed once), so the specs that test the station see it at once and still. `test.use({ onboarded:
 * false })` starts as a first visit; `test.use({ autoplay: true })` lets the demo play by itself.
 */
export const test = base.extend<{ onboarded: boolean; autoplay: boolean }>({
  onboarded: [true, { option: true }],
  autoplay: [false, { option: true }],
  page: async ({ page, onboarded, autoplay }, use) => {
    if (!autoplay) {
      await page.addInitScript((key) => {
        try {
          localStorage.setItem(key, 'done');
        } catch {
          // No storage: nothing to set.
        }
      }, AUTOPLAYED_KEY);
    }
    if (onboarded) {
      await page.addInitScript((key) => {
        try {
          localStorage.setItem(key, 'done');
        } catch {
          // A page without storage (about:blank, a blocked store) has nothing to set.
        }
      }, ONBOARDED_KEY);
    }
    await use(page);
  },
});

export { expect };
