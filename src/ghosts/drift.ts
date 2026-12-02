// Ghosts drift toward the side they came from (round 5): a left ghost slides slowly outwards to the left, a right one
// to the right, a few pixels over its first seconds; centre and unknown ghosts stay put. Pure: the age is passed in.
import type { Side } from '../haptics';

/** Furthest a ghost slides, px. */
export const SIDE_DRIFT_PX = 12;
/** Time to reach it, ms (an ease-out, so most of the slide is in the first second). */
export const SIDE_DRIFT_MS = 4000;

/**
 * The sideways offset of a ghost `ageMs` after it landed: negative for left, positive for right, 0 for centre and
 * unknown, never more than `room` (the space left before the ghost would leave the field) or `SIDE_DRIFT_PX`.
 */
export function sideDrift(side: Side, ageMs: number, room: number): number {
  if ((side !== 'left' && side !== 'right') || !(ageMs > 0) || !(room > 0)) return 0;
  const p = Math.min(1, ageMs / SIDE_DRIFT_MS);
  const d = Math.min(SIDE_DRIFT_PX, room) * (1 - (1 - p) ** 3);
  return side === 'left' ? -d : d;
}
