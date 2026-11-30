// The phone band's vibration (phone-band R9): a phone has one motor, so the side is a count of short ticks before
// the class rhythm. Left one tick, right two, centre and unknown none. Pure.
import type { Side } from '../haptics';

/** One tick: the shortest pulse of the pattern language, ms. */
export const TICK_MS = 40;
/** Gap between the two ticks of "right" (over the 80 ms minimum gap), ms. */
export const TICK_GAP_MS = 90;
/** Gap between the cue and the rhythm, longer than the tick gap so the rhythm reads as one block, ms. */
export const CUE_GAP_MS = 160;

/** The `navigator.vibrate` pattern for an alert on the phone: the side cue, then the rhythm unchanged. A new array. */
export function phoneVibration(side: Side, rhythm: readonly number[]): number[] {
  if (side === 'left') return [TICK_MS, CUE_GAP_MS, ...rhythm];
  if (side === 'right') return [TICK_MS, TICK_GAP_MS, TICK_MS, CUE_GAP_MS, ...rhythm];
  return [...rhythm];
}
