import type { Segment } from '../haptics';
import { percentOf } from './labels';

/** The caption under a motor card's number once a pattern has ended and the card shows its peak. */
export const PEAK_CAPTION = 'Peak of the last pattern';

/** Where a motor card is: before any pattern, while one plays, or after the last one ended. */
export type MotorPhase = 'idle' | 'playing' | 'ended';

/** What a motor card shows for a phase: the word or number, whether the "%" unit shows, the caption and the bar. */
export interface MotorView {
  /** `off` before any pattern, `live` while one plays, `peak` after it ended. Written to `data-state`. */
  state: 'off' | 'live' | 'peak';
  /** "Off", or the whole percent as text. Never carries a percent sign. */
  number: string;
  /** Whether the "%" unit shows beside the number: not for "Off". */
  showUnit: boolean;
  /** `PEAK_CAPTION` in the peak state, "" otherwise. */
  caption: string;
  /** The bar width in percent. */
  bar: number;
  /** The live level in percent: what `data-level` holds, 0 unless a pattern is playing. */
  level: number;
  /** The peak of the last pattern in percent, 0 in the off state. Written to `data-peak`. */
  peak: number;
}

/** The highest level of one motor over all segments, as a whole percent (`percentOf`); 0 for no segments. Pure. */
export function peakPercent(segments: readonly Segment[], motor: 'left' | 'right'): number {
  let peak = 0;
  for (const segment of segments) peak = Math.max(peak, percentOf(segment[motor]));
  return peak;
}

const OFF: MotorView = Object.freeze({ state: 'off', number: 'Off', showUnit: false, caption: '', bar: 0, level: 0, peak: 0 });

/**
 * What one motor card shows. `live` and `peak` are whole percents of the motor's live level and of the last
 * pattern's peak. Before any pattern (and after one whose peak for this motor is 0) the card says "Off"; while a
 * pattern plays it shows the live level, a rest being a live 0; after it ended it shows the peak, still, with the
 * caption, so the card agrees with the Pattern card that keeps the last pattern on screen. Pure.
 */
export function motorView(phase: MotorPhase, live: number, peak: number): MotorView {
  if (phase === 'playing') return { state: 'live', number: String(live), showUnit: true, caption: '', bar: live, level: live, peak };
  if (phase === 'ended' && peak > 0) return { state: 'peak', number: String(peak), showUnit: true, caption: PEAK_CAPTION, bar: peak, level: 0, peak };
  return { ...OFF };
}
