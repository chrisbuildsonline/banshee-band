import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { RIPPLE_GROWTH, RIPPLE_MS, RIPPLE_PULSE_MS, RIPPLE_RINGS, RIPPLE_STAGGER_MS, RIPPLE_START_ALPHA, ringsFor } from '../../src/ghosts/ripple';

const params = { seed: 20261130, numRuns: 300 };
const URGENCIES = ['low', 'medium', 'high'] as const;

describe('ringsFor (ghost-first R9.1)', () => {
  it('has the agreed constants', () => {
    expect([RIPPLE_MS, RIPPLE_STAGGER_MS, RIPPLE_PULSE_MS, RIPPLE_START_ALPHA, RIPPLE_GROWTH]).toEqual([1600, 220, 2400, 0.5, 2.4]);
    expect(RIPPLE_RINGS).toEqual({ low: 1, medium: 1, high: 3 });
  });

  it('one ring for low and medium, starting at the ghost size and full start alpha', () => {
    expect(ringsFor(0, 'low', true)).toEqual([{ scale: 1, alpha: 0.5 }]);
    const mid = ringsFor(800, 'medium', false);
    expect(mid).toHaveLength(1);
    expect(mid[0].alpha).toBeCloseTo(0.25, 6);
    expect(mid[0].scale).toBeGreaterThan(1);
    expect(mid[0].scale).toBeLessThan(RIPPLE_GROWTH);
    expect(ringsFor(RIPPLE_MS, 'medium', true)).toEqual([]);
  });

  it('three staggered rings for urgent', () => {
    expect(ringsFor(300, 'high', false)).toHaveLength(2);
    expect(ringsFor(500, 'high', false)).toHaveLength(3);
    expect(ringsFor(2 * RIPPLE_STAGGER_MS + RIPPLE_MS, 'high', false)).toEqual([]);
  });

  it('an urgent latest ghost pulses one ring every 2400 ms after its entry; others do not', () => {
    const entryEnd = 2 * RIPPLE_STAGGER_MS + RIPPLE_MS;
    expect(ringsFor(entryEnd + 100, 'high', true)).toHaveLength(1);
    expect(ringsFor(entryEnd + RIPPLE_PULSE_MS + 100, 'high', true)).toHaveLength(1);
    expect(ringsFor(entryEnd + RIPPLE_MS + 100, 'high', true)).toEqual([]);
    expect(ringsFor(entryEnd + 100, 'high', false)).toEqual([]);
    expect(ringsFor(10_000, 'medium', true)).toEqual([]);
  });

  it('no ring for a negative, NaN or infinite age', () => {
    for (const age of [-1, Number.NaN, Infinity, -Infinity]) expect(ringsFor(age, 'high', true)).toEqual([]);
  });

  it('property: rings stay in bounds, at most three, and never more than 3 new rings a second after entry', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 120_000, noNaN: true }), fc.constantFrom(...URGENCIES), fc.boolean(), (age, urgency, latest) => {
        const rings = ringsFor(age, urgency, latest);
        expect(rings.length).toBeLessThanOrEqual(3);
        for (const r of rings) {
          expect(r.alpha).toBeGreaterThan(0);
          expect(r.alpha).toBeLessThanOrEqual(RIPPLE_START_ALPHA);
          expect(r.scale).toBeGreaterThanOrEqual(1);
          expect(r.scale).toBeLessThan(RIPPLE_GROWTH);
        }
      }),
      params,
    );
    expect(1000 / RIPPLE_PULSE_MS).toBeLessThan(3);
  });
});
