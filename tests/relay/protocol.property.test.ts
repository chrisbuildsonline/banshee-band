import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { encodeMessage, isRoomId, MAX_MESSAGE_BYTES, normaliseRoom, roomIdFromBytes, validateMessage } from '../../src/relay/protocol';

const params = { seed: 20261201, numRuns: 300 };
const rhythm = fc.array(fc.integer({ min: 1, max: 300 }), { minLength: 1, maxLength: 63 }).map((a) => (a.length % 2 === 0 ? a.slice(1) : a)).filter((a) => a.length > 0);
const alert = fc.record({
  v: fc.constant(1),
  kind: fc.constant('alert'),
  class: fc.constantFrom('knock', 'doorbell', 'alarm', 'baby', 'vehicle', 'voice'),
  side: fc.constantFrom('left', 'right', 'centre', 'unknown'),
  urgency: fc.constantFrom('low', 'medium', 'high'),
  label: fc.string({ minLength: 1, maxLength: 40 }).filter((s) => !/[\u0000-\u001f\u007f-\u009f]/.test(s)),
  vibrate: rhythm,
});

describe('protocol properties (phone-band R14.2)', () => {
  it('any 6 bytes give a valid room id that normalises to itself', () => {
    fc.assert(fc.property(fc.uint8Array({ minLength: 6, maxLength: 6 }), (b) => {
      const id = roomIdFromBytes(b);
      expect(isRoomId(id)).toBe(true);
      expect(normaliseRoom(id.toLowerCase())).toBe(id);
    }), params);
  });

  it('validateMessage never throws on any JSON value', () => {
    fc.assert(fc.property(fc.jsonValue(), (v) => void validateMessage(v)), params);
    fc.assert(fc.property(fc.anything(), (v) => void validateMessage(v)), params);
  });

  it('every accepted alert round-trips through its JSON and stays under the size limit', () => {
    fc.assert(fc.property(alert, (a) => {
      const r = validateMessage(a);
      if (!r.ok) return; // a rhythm over 10 s in sum is refused, which is fine
      const text = encodeMessage(r.message);
      expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(MAX_MESSAGE_BYTES);
      expect(validateMessage(JSON.parse(text))).toEqual(r);
    }), params);
  });
});
