import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  excludedRects,
  flashStrength,
  FOG_LOOP_S,
  fogAt,
  insideAny,
  PARTICLE_COUNT,
  PARTICLE_FLASH_MS,
  PARTICLE_MAX_SPEED_PX_S,
  particlesAt,
} from '../../src/ghosts/atmosphere';

const params = { seed: 20261130, numRuns: 200 };
const size = { width: 760, height: 520 };

describe('flashStrength (ghost-first R9.3)', () => {
  it('is 0 at -80 dBFS and below, 1 at -10 and above, linear between, 0 for NaN', () => {
    expect(flashStrength(-90)).toBe(0);
    expect(flashStrength(-80)).toBe(0);
    expect(flashStrength(-45)).toBeCloseTo(0.5, 6);
    expect(flashStrength(-10)).toBe(1);
    expect(flashStrength(0)).toBe(1);
    expect(flashStrength(Number.NaN)).toBe(0);
    expect(PARTICLE_FLASH_MS).toBe(1200);
  });
});

describe('particlesAt', () => {
  it('gives 12 small, faint particles, the same for the same seed and time', () => {
    const a = particlesAt(3.5, size, 7);
    expect(a).toHaveLength(PARTICLE_COUNT);
    expect(PARTICLE_COUNT).toBe(12);
    for (const p of a) {
      expect(p.r).toBeLessThanOrEqual(3);
      expect(p.alpha).toBeLessThanOrEqual(0.25);
    }
    expect(particlesAt(3.5, size, 7)).toEqual(a);
    expect(particlesAt(3.5, size, 8)).not.toEqual(a);
  });

  it('drift under 12 px a second, upward', () => {
    const a = particlesAt(10, size, 3);
    const b = particlesAt(10.5, size, 3);
    a.forEach((p, i) => {
      const dx = b[i].x - p.x;
      const dy = b[i].y - p.y;
      // A wrap jumps a whole field; skip those samples.
      if (Math.abs(dx) > size.width / 2 || Math.abs(dy) > size.height / 2) return;
      expect(Math.hypot(dx, dy) / 0.5).toBeLessThan(PARTICLE_MAX_SPEED_PX_S);
      expect(dy).toBeLessThanOrEqual(0);
    });
  });

  it('property: particles stay inside the field at any time, and nothing throws on odd input', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1e5, noNaN: true }), fc.integer({ min: 0, max: 1e6 }), (t, seed) => {
        for (const p of particlesAt(t, size, seed)) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(size.width);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(size.height);
        }
      }),
      params,
    );
    expect(() => particlesAt(Number.NaN, size, 1)).not.toThrow();
    expect(() => fogAt(Infinity, size)).not.toThrow();
  });
});

describe('fogAt', () => {
  it('at most 3 faint blobs that loop in at least 40 s', () => {
    const blobs = fogAt(0, size);
    expect(blobs.length).toBeLessThanOrEqual(3);
    for (const b of blobs) expect(b.alpha).toBeLessThanOrEqual(0.12);
    expect(FOG_LOOP_S).toBeGreaterThanOrEqual(40);
    expect(fogAt(FOG_LOOP_S, size)).toEqual(blobs.map((b) => expect.objectContaining({ alpha: b.alpha })));
    const later = fogAt(FOG_LOOP_S, size);
    later.forEach((b, i) => {
      expect(b.x).toBeCloseTo(blobs[i].x, 6);
      expect(b.y).toBeCloseTo(blobs[i].y, 6);
    });
  });
});

describe('excludedRects: nothing moves behind text (R9.5)', () => {
  it('pads every label block and the overlay', () => {
    const rects = excludedRects([{ x: 100, y: 50, width: 80, height: 20 }], { x: 300, y: 200, width: 160, height: 80 }, 8);
    expect(rects).toEqual([
      { x: 92, y: 42, width: 96, height: 36 },
      { x: 292, y: 192, width: 176, height: 96 },
    ]);
    expect(excludedRects([], null, 8)).toEqual([]);
  });

  it('property: insideAny is true for every point of a padded rectangle and false far away', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 600 }), fc.integer({ min: 0, max: 400 }), fc.integer({ min: 1, max: 200 }), fc.integer({ min: 1, max: 100 }), (x, y, w, h) => {
        const rects = excludedRects([{ x, y, width: w, height: h }], null, 8);
        expect(insideAny(x + w / 2, y + h / 2, rects)).toBe(true);
        expect(insideAny(x - 9, y + h / 2, rects)).toBe(false);
      }),
      params,
    );
  });
});
