import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MIN_GAP_MS, MIN_PULSE_MS } from '../../src/haptics/constants';
import { phoneVibration } from '../../src/relay/phone-pattern';

const params = { seed: 20261201, numRuns: 300 };
const rhythm = fc.array(fc.integer({ min: 40, max: 5000 }), { minLength: 1, maxLength: 31 }).map((a) => (a.length % 2 === 0 ? a.slice(1) : a)).filter((a) => a.length > 0);

describe('phone vibration properties (phone-band R9.3, R9.4)', () => {
  it('the rhythm is the tail, the length is odd, the cue keeps the pattern language limits', () => {
    fc.assert(
      fc.property(fc.constantFrom('left', 'right', 'centre', 'unknown' as const), rhythm, (side, r) => {
        const out = phoneVibration(side, r);
        expect(out.slice(out.length - r.length)).toEqual(r);
        expect(out.length % 2).toBe(1);
        const cue = out.slice(0, out.length - r.length);
        cue.forEach((ms, i) => expect(ms).toBeGreaterThanOrEqual(i % 2 === 0 ? MIN_PULSE_MS : MIN_GAP_MS));
        if (cue.length === 4) expect(cue[3]).toBeGreaterThan(cue[1]);
      }),
      params,
    );
  });
});
