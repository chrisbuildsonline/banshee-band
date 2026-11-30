// The ghost field's atmosphere (ghost-first R9.2, R9.3, R9.5), ported from Magic UI's Particles: slow fog and a
// few drifting motes that brighten with each sound's loudness. Pure and closed-form in time, so a frame needs
// no state and a test can sample any moment. Nothing here carries meaning; the canvas clips it out of text.
import type { FieldSize } from './types';

/** Number of motes. */
export const PARTICLE_COUNT = 12;
/** How long a sound brightens the motes, ms. */
export const PARTICLE_FLASH_MS = 1200;
/** Fastest a mote moves, px per second. */
export const PARTICLE_MAX_SPEED_PX_S = 12;
/** Largest mote radius, px, and the most alpha at rest and at the peak of a flash. */
export const PARTICLE_MAX_R = 3;
export const PARTICLE_REST_ALPHA = 0.25;
export const PARTICLE_FLASH_ALPHA = 0.6;
/** One fog loop, s, and the most alpha of a fog blob. */
export const FOG_LOOP_S = 60;
export const FOG_MAX_ALPHA = 0.12;

/** A mote at one moment. */
export interface Particle {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

/** One soft radial fog blob at one moment. */
export interface FogBlob {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

/** A rectangle in field px. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How bright a sound makes the motes: 0 at -80 dBFS or quieter, 1 at -10 dBFS or louder, linear between; NaN is 0. */
export function flashStrength(loudnessDb: number): number {
  if (Number.isNaN(loudnessDb)) return 0;
  return Math.min(1, Math.max(0, (loudnessDb + 80) / 70));
}

/** A small seeded generator (mulberry32), so the motes are the same for a seed without Math.random. */
function generator(seed: number): () => number {
  let a = (Math.floor(Number.isFinite(seed) ? seed : 0) >>> 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wrap = (v: number, max: number) => (max <= 0 ? 0 : ((v % max) + max) % max);

/**
 * The motes `tSec` seconds in: each starts at a seeded place and drifts up and a little sideways (at most 8.9 px
 * a second), wrapping at the edges. Radius 1 to 3 px, alpha 0.08 to 0.25 at rest.
 */
export function particlesAt(tSec: number, size: FieldSize, seed: number): Particle[] {
  const t = Number.isFinite(tSec) ? tSec : 0;
  const rand = generator(seed);
  const out: Particle[] = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const x0 = rand() * size.width;
    const y0 = rand() * size.height;
    const vx = (rand() - 0.5) * 8;
    const vy = -(2 + rand() * 6);
    out.push({
      x: wrap(x0 + vx * t, size.width),
      y: wrap(y0 + vy * t, size.height),
      r: 1 + rand() * (PARTICLE_MAX_R - 1),
      alpha: 0.08 + rand() * (PARTICLE_REST_ALPHA - 0.08),
    });
  }
  return out;
}

/** Three large, faint fog blobs that drift on slow loops of `FOG_LOOP_S`, lower in the field, near the listener. */
export function fogAt(tSec: number, size: FieldSize): FogBlob[] {
  const t = Number.isFinite(tSec) ? tSec : 0;
  const a = (2 * Math.PI * t) / FOG_LOOP_S;
  const big = Math.max(size.width, size.height);
  // Radii stay inside the field, so the fog fades out before the canvas edge instead of tinting a rectangle.
  return [
    { x: size.width * (0.5 + 0.2 * Math.sin(a)), y: size.height * (0.72 + 0.06 * Math.cos(a)), radius: big * 0.38, alpha: FOG_MAX_ALPHA },
    { x: size.width * (0.34 + 0.12 * Math.sin(a + 2.1)), y: size.height * (0.48 + 0.1 * Math.sin(2 * a)), radius: big * 0.28, alpha: FOG_MAX_ALPHA * 0.75 },
    { x: size.width * (0.68 + 0.12 * Math.cos(a + 4.2)), y: size.height * (0.38 + 0.08 * Math.cos(a + 1)), radius: big * 0.26, alpha: FOG_MAX_ALPHA * 0.6 },
  ];
}

/** The rectangles the atmosphere must not draw in: every label block and the empty-field overlay, `pad` px larger. */
export function excludedRects(blocks: readonly Rect[], overlay: Rect | null, pad: number): Rect[] {
  const grow = (r: Rect): Rect => ({ x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad });
  return [...blocks, ...(overlay ? [overlay] : [])].map(grow);
}

/** True when (x, y) is inside one of `rects`. */
export function insideAny(x: number, y: number, rects: readonly Rect[]): boolean {
  return rects.some((r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
}
