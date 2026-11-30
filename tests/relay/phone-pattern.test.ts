import { describe, expect, it } from 'vitest';
import { CUE_GAP_MS, phoneVibration, TICK_GAP_MS, TICK_MS } from '../../src/relay/phone-pattern';

describe('phone vibration (phone-band R9)', () => {
  it('puts one tick before the knock for left, two for right, none for centre and unknown', () => {
    expect([TICK_MS, TICK_GAP_MS, CUE_GAP_MS]).toEqual([40, 90, 160]);
    expect(phoneVibration('left', [70, 100, 70])).toEqual([40, 160, 70, 100, 70]);
    expect(phoneVibration('right', [70, 100, 70])).toEqual([40, 90, 40, 160, 70, 100, 70]);
    expect(phoneVibration('centre', [70, 100, 70])).toEqual([70, 100, 70]);
    expect(phoneVibration('unknown', [70, 100, 70])).toEqual([70, 100, 70]);
  });

  it('returns a new array and leaves the rhythm alone', () => {
    const rhythm = Object.freeze([70, 100, 70]);
    const out = phoneVibration('centre', rhythm);
    expect(out).not.toBe(rhythm);
    expect(rhythm).toEqual([70, 100, 70]);
  });
});
