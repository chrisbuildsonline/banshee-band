import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

// station-polish R7 with a one-channel microphone: the fake microphone plays a mono file on both channels. Its own
// file, because a launch option forces a worker of its own (moved here from e2e/station-polish.spec.ts).
const MODEL_TIMEOUT = 120_000;
const UNKNOWN_NOTE = 'Side unknown means both microphones heard the sound alike: steady tones such as an alarm, or a device that records the same sound on both channels.';
const ghostItems = (page: Page) => page.locator('.bb-ghost-field__items li[data-class]');
const note = (page: Page) => page.locator('.bb-station-ghosts__unknown');

test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${resolve(import.meta.dirname, '../public/clips/knock-01.wav')}`],
  },
});

test('the side-unknown note shows while a ghost has an unknown side and after the one-channel note (R7)', async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(note(page)).toBeHidden();
  await page.getByRole('button', { name: 'Start listening' }).click();
  await expect(page.locator('.bb-station-listen__message')).toHaveText(/same sound on both channels, so it cannot tell left from right/, { timeout: MODEL_TIMEOUT });
  await expect(note(page)).toBeVisible();
  await expect(note(page)).toHaveText(UNKNOWN_NOTE);
  await expect(ghostItems(page).first()).toHaveAttribute('data-side', 'unknown', { timeout: MODEL_TIMEOUT });
  await expect(note(page)).toBeVisible();
});
