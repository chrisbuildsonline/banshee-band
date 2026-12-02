import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SIDE_DRIFT_MS, SIDE_DRIFT_PX, sideDrift } from '../../src/ghosts/drift';

const age = fc.double({ min: 0, max: 20_000, noNaN: true });
const room = fc.double({ min: 0, max: 200, noNaN: true });

describe('sideDrift (round 5)', () => {
  it('slides left ghosts left and right ghosts right, up to 12 px after 4 s, and nothing for centre or unknown', () => {
    expect(sideDrift('left', SIDE_DRIFT_MS, 100)).toBeCloseTo(-SIDE_DRIFT_PX);
    expect(sideDrift('right', SIDE_DRIFT_MS * 2, 100)).toBeCloseTo(SIDE_DRIFT_PX);
    expect(sideDrift('centre', 3000, 100)).toBe(0);
    expect(sideDrift('unknown', 3000, 100)).toBe(0);
    expect(sideDrift('left', 0, 100)).toBe(0);
    expect(sideDrift('left', Number.NaN, 100)).toBe(0);
  });

  it('never goes past the room it has, nor 12 px, and grows with age', () => {
    fc.assert(
      fc.property(fc.constantFrom('left' as const, 'right' as const), age, age, room, (side, a, b, r) => {
        const [early, late] = a <= b ? [a, b] : [b, a];
        const d1 = Math.abs(sideDrift(side, early, r));
        const d2 = Math.abs(sideDrift(side, late, r));
        return d2 >= d1 - 1e-9 && d2 <= Math.min(SIDE_DRIFT_PX, r) + 1e-9 && Math.sign(sideDrift(side, late, r) || (side === 'left' ? -1 : 1)) === (side === 'left' ? -1 : 1);
      }),
      { seed: 20261202, numRuns: 300 },
    );
  });
});
