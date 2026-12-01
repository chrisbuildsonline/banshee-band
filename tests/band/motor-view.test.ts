import { describe, expect, it } from 'vitest';
import { motorView, PEAK_CAPTION, peakPercent } from '../../src/band/motor-view';

// A knock from the left: two pulses at 0.8 (near) and 0.24 (far), 100 ms rest between them.
const KNOCK = [
  { ms: 70, left: 0.8, right: 0.24 },
  { ms: 100, left: 0, right: 0 },
  { ms: 70, left: 0.8, right: 0.24 },
];

describe('peakPercent (station-polish R4.3)', () => {
  it('is the highest level of the motor over all segments, as a whole percent', () => {
    expect(peakPercent(KNOCK, 'left')).toBe(80);
    expect(peakPercent(KNOCK, 'right')).toBe(24);
    expect(peakPercent([{ ms: 50, left: 0.1, right: 0.5 }, { ms: 50, left: 0.9, right: 0.2 }], 'left')).toBe(90);
  });

  it('is 0 for no segments, for all-zero levels and for a level that is not a number', () => {
    expect(peakPercent([], 'left')).toBe(0);
    expect(peakPercent([{ ms: 70, left: 0, right: 0 }], 'right')).toBe(0);
    expect(peakPercent([{ ms: 70, left: Number.NaN, right: Number.NaN }], 'left')).toBe(0);
  });
});

describe('motorView (station-polish R4.1 to R4.4)', () => {
  it('before any pattern: Off, no unit, no caption, an empty bar', () => {
    expect(motorView('idle', 0, 0)).toEqual({ state: 'off', number: 'Off', showUnit: false, caption: '', bar: 0, level: 0, peak: 0 });
  });

  it('while a pattern plays: the live level with its unit and no caption', () => {
    expect(motorView('playing', 80, 80)).toEqual({ state: 'live', number: '80', showUnit: true, caption: '', bar: 80, level: 80, peak: 80 });
  });

  it('while a pattern plays, a rest is a live 0 with its unit, not Off', () => {
    expect(motorView('playing', 0, 80)).toEqual({ state: 'live', number: '0', showUnit: true, caption: '', bar: 0, level: 0, peak: 80 });
  });

  it('after the pattern: the peak, the bar at the peak, the caption, and a live level of 0', () => {
    expect(motorView('ended', 0, 80)).toEqual({ state: 'peak', number: '80', showUnit: true, caption: 'Peak of the last pattern', bar: 80, level: 0, peak: 80 });
    expect(motorView('ended', 0, 24).number).toBe('24');
  });

  it('after a pattern whose peak for this motor is 0: back to Off', () => {
    expect(motorView('ended', 0, 0)).toEqual({ state: 'off', number: 'Off', showUnit: false, caption: '', bar: 0, level: 0, peak: 0 });
  });

  it('uses the caption of the requirement', () => {
    expect(PEAK_CAPTION).toBe('Peak of the last pattern');
  });

  it('never shows a percent sign in the number and never a caption outside the peak state', () => {
    for (const phase of ['idle', 'playing', 'ended'] as const) {
      for (const [live, peak] of [[0, 0], [0, 50], [50, 50], [100, 100]] as const) {
        const v = motorView(phase, live, peak);
        expect(v.number).not.toContain('%');
        expect(v.caption !== '').toBe(v.state === 'peak');
        expect(v.showUnit).toBe(v.state !== 'off');
      }
    }
  });
});
