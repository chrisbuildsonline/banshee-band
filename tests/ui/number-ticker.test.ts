import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { tickValue } from '../../src/ui/number-ticker';

describe('tickValue (Magic UI NumberTicker, round 5)', () => {
  it('starts at the old value and lands exactly on the new one', () => {
    expect(tickValue(1, 5, 0, 400)).toBe(1);
    expect(tickValue(1, 5, 400, 400)).toBe(5);
    expect(tickValue(1, 5, 9999, 400)).toBe(5);
    expect(tickValue(1, 5, 100, 0)).toBe(5);
    expect(tickValue(1, 5, Number.NaN, 400)).toBe(5);
  });

  it('only rises between the two values, never past them', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 500 }), fc.integer({ min: 0, max: 500 }), fc.double({ min: 0, max: 400, noNaN: true }), fc.double({ min: 0, max: 400, noNaN: true }), (a, d, t1, t2) => {
        const to = a + d;
        const [early, late] = t1 <= t2 ? [t1, t2] : [t2, t1];
        const v1 = tickValue(a, to, early, 400);
        const v2 = tickValue(a, to, late, 400);
        return v1 >= a && v2 <= to && v2 >= v1;
      }),
      { seed: 20261202, numRuns: 300 },
    );
  });
});
