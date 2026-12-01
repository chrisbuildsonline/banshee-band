/**
 * What the latency note says: before a run, after a clip or live run with a number, and when nothing buzzed
 * (`latency` Requirement 5.5). Its own file because the texts name the fetch and the microphone window, which
 * the pure `format.ts` keeps out of its source (tests/station/boundaries.test.ts).
 */
export const LATENCY_NOTES = Object.freeze({
  none: 'Run a sound to measure it.',
  clip: 'From the press to the buzz: fetch, classify, side, pattern and output. The one-time model load and the screen paint are not counted.',
  live: 'From the end of a 0.975 s microphone window to the buzz. Microphone buffering, and the time the sound sat in the window, are not counted.',
  nothing: 'Nothing buzzed this time, so there is no output to time.',
});
