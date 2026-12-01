// Ripple rings around a ghost as it lands (ghost-first R9.1), ported from Magic UI's Ripple: rings that spread
// from the ghost's centre and fade. Pure: the age is passed in.
import type { Urgency } from '../events';

/** Life of one ring, ms. */
export const RIPPLE_MS = 1600;
/** Delay between the entry rings, ms. */
export const RIPPLE_STAGGER_MS = 220;
/** Period of the slow pulse of an urgent latest ghost, ms (under 3 flashes a second). */
export const RIPPLE_PULSE_MS = 2400;
/** Entry rings by urgency: the ring count repeats what size, glow and the words already say. */
export const RIPPLE_RINGS: Readonly<Record<Urgency, number>> = Object.freeze({ low: 1, medium: 1, high: 3 });
/** Alpha of a ring as it starts; it falls to 0 over its life. */
export const RIPPLE_START_ALPHA = 0.5;
/** A ring grows from the ghost's base size (scale 1) towards this scale. */
export const RIPPLE_GROWTH = 2.4;

/** One ring: its radius as a multiple of the ghost's half box, and its alpha. */
export interface Ring {
  scale: number;
  alpha: number;
}

const easeOut = (p: number) => 1 - (1 - p) ** 3;

/**
 * Clamps a ring's radius so the ring, stroked `lineWidth` px wide, stays inside a canvas of `size`: no more than the
 * distance from its centre `(x, y)` to the nearest canvas edge less the line width. A ring that already fits is
 * returned unchanged, and one at an edge shrinks towards 0 and never below. Any non-finite input gives 0. The
 * ring's alpha is not touched here: a clamped ring stops growing and keeps fading.
 */
export function clampRingRadius(radius: number, x: number, y: number, size: { width: number; height: number }, lineWidth: number): number {
  if (![radius, x, y, size.width, size.height, lineWidth].every(Number.isFinite)) return 0;
  const edge = Math.min(x, size.width - x, y, size.height - y);
  return Math.max(0, Math.min(radius, edge - lineWidth));
}

function ring(p: number): Ring | null {
  if (!(p >= 0 && p < 1)) return null;
  return { scale: 1 + (RIPPLE_GROWTH - 1) * easeOut(p), alpha: RIPPLE_START_ALPHA * (1 - p) };
}

/**
 * The rings of a ghost `ageMs` after it landed: the entry rings of its urgency, each `RIPPLE_STAGGER_MS` after
 * the one before; then, only for an urgent ghost that is still the latest, one ring every `RIPPLE_PULSE_MS`.
 * No ring for a negative or non-finite age.
 */
export function ringsFor(ageMs: number, urgency: Urgency, latest: boolean): Ring[] {
  if (!Number.isFinite(ageMs) || ageMs < 0) return [];
  const out: Ring[] = [];
  const count = RIPPLE_RINGS[urgency];
  for (let k = 0; k < count; k++) {
    const r = ring((ageMs - k * RIPPLE_STAGGER_MS) / RIPPLE_MS);
    if (r) out.push(r);
  }
  const entryEnd = (count - 1) * RIPPLE_STAGGER_MS + RIPPLE_MS;
  if (urgency === 'high' && latest && ageMs >= entryEnd) {
    const r = ring(((ageMs - entryEnd) % RIPPLE_PULSE_MS) / RIPPLE_MS);
    if (r) out.push(r);
  }
  return out;
}
