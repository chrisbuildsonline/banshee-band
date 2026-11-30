import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { encodeQr } from '../../src/relay/qr';
import { ROOM_ALPHABET } from '../../src/relay/protocol';
import { decodeQr } from './helpers/qr-decode';

const params = { seed: 20261201, numRuns: 200 };
const room = fc.array(fc.constantFrom(...ROOM_ALPHABET), { minLength: 6, maxLength: 6 }).map((a) => a.join(''));
const ip = fc.tuple(fc.integer({ min: 1, max: 254 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 0, max: 255 }), fc.integer({ min: 1, max: 254 })).map((p) => p.join('.'));

describe('QR property: every phone URL and short string reads back (phone-band R6.4)', () => {
  it('phone URLs', () => {
    fc.assert(
      fc.property(ip, fc.integer({ min: 1, max: 65535 }), room, (host, port, r) => {
        const url = `http://${host}:${port}/phone.html?room=${r}`;
        expect(decodeQr(encodeQr(url)!.modules)).toBe(url);
      }),
      params,
    );
  });

  it('any string up to 106 UTF-8 bytes, and null above; never throws', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 120 }), (s) => {
        const q = encodeQr(s);
        if (new TextEncoder().encode(s).length > 106) expect(q).toBeNull();
        else expect(decodeQr(q!.modules)).toBe(s);
      }),
      params,
    );
  });
});
