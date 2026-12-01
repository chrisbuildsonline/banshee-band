import { describe, expect, it } from 'vitest';
import {
  allowedFrom,
  encodeMessage,
  isRoomId,
  isToken,
  MAX_LISTENERS_PER_ROOM,
  MAX_MESSAGE_BYTES,
  MAX_ROOMS,
  normaliseRoom,
  ROOM_ALPHABET,
  ROOM_LENGTH,
  roomIdFromBytes,
  validateMessage,
} from '../../src/relay/protocol';

const alert = { v: 1, kind: 'alert', class: 'knock', side: 'left', urgency: 'medium', label: 'Knock', vibrate: [70, 100, 70] };

describe('rooms (phone-band R2.1-R2.3)', () => {
  it('has the agreed constants and an alphabet of 32 distinct characters without I, O, 0, 1', () => {
    expect([ROOM_LENGTH, MAX_MESSAGE_BYTES, MAX_LISTENERS_PER_ROOM, MAX_ROOMS]).toEqual([6, 4096, 8, 256]);
    expect(ROOM_ALPHABET).toHaveLength(32);
    expect(new Set(ROOM_ALPHABET).size).toBe(32);
    for (const c of 'IO01') expect(ROOM_ALPHABET).not.toContain(c);
  });

  it('accepts exactly 6 alphabet characters, upper case', () => {
    expect(isRoomId('K7QX2M')).toBe(true);
    for (const bad of ['', 'K7QX2', 'K7QX2MM', 'k7qx2m', 'K7QX2O', 'K7QX21', 'K7 X2M', null, 7, undefined, {}]) expect(isRoomId(bad), String(bad)).toBe(false);
    expect(normaliseRoom('  k7qx2m ')).toBe('K7QX2M');
    expect(normaliseRoom('nope')).toBeNull();
    expect(normaliseRoom(42)).toBeNull();
  });

  it('a capability token is 22 base64url characters (128 bits)', () => {
    expect(isToken('AbCd_-0123456789xyzQRS')).toBe(true);
    for (const bad of ['', 'K7QX2M', 'a'.repeat(21), 'a'.repeat(23), 'a+b/'.padEnd(22, 'x'), null]) expect(isToken(bad), String(bad)).toBe(false);
  });

  it('makes a room from 6 bytes, and refuses another length', () => {
    expect(roomIdFromBytes([0, 1, 31, 32, 255, 8])).toBe('AB9A9J');
    expect(() => roomIdFromBytes([1, 2, 3])).toThrow(RangeError);
  });
});

describe('messages (phone-band R2.4-R2.7)', () => {
  it('accepts each kind as a fresh frozen copy', () => {
    for (const m of [alert, { v: 1, kind: 'hello', vibrate: true, armed: false }, { v: 1, kind: 'stop' }, { v: 1, kind: 'bye' }]) {
      const r = validateMessage(m);
      expect(r.ok, m.kind).toBe(true);
      if (r.ok) {
        expect(r.message).toEqual(m);
        expect(r.message).not.toBe(m);
        expect(Object.isFrozen(r.message)).toBe(true);
      }
    }
  });

  it('refuses every bad shape', () => {
    const bad: unknown[] = [
      null, 'x', [], 5,
      { ...alert, extra: 1 },
      { ...alert, v: 2 },
      { ...alert, kind: 'shout' },
      { ...alert, class: 'other' },
      { ...alert, side: 'up' },
      { ...alert, urgency: 'huge' },
      { ...alert, vibrate: [] },
      { ...alert, vibrate: [70, 100] },
      { ...alert, vibrate: Array(65).fill(10) },
      { ...alert, vibrate: [5000, 1, 5001] },
      { ...alert, vibrate: [Number.NaN] },
      { ...alert, vibrate: [1.5] },
      { ...alert, vibrate: [0] },
      { ...alert, label: 'x'.repeat(41) },
      { ...alert, label: '' },
      { ...alert, label: 'Kn\nock' },
      { v: 1, kind: 'hello', vibrate: 'yes', armed: true },
      { v: 1, kind: 'stop', extra: true },
    ];
    for (const m of bad) expect(validateMessage(m), JSON.stringify(m)).toEqual({ ok: false, error: 'bad-message' });
  });

  it('never throws on a cyclic object or a throwing getter', () => {
    const cyclic: Record<string, unknown> = { v: 1, kind: 'stop' };
    cyclic.self = cyclic;
    expect(validateMessage(cyclic).ok).toBe(false);
    const trap = Object.defineProperty({ v: 1 }, 'kind', { get: () => { throw new Error('trap'); }, enumerable: true });
    expect(validateMessage(trap).ok).toBe(false);
  });

  it('lets a station send alert, stop and bye, and a band hello and bye', () => {
    const table = (['station', 'band'] as const).flatMap((role) => (['hello', 'alert', 'stop', 'bye'] as const).map((kind) => `${role}:${kind}:${allowedFrom(role, kind)}`));
    expect(table).toEqual(['station:hello:false', 'station:alert:true', 'station:stop:true', 'station:bye:true', 'band:hello:true', 'band:alert:false', 'band:stop:false', 'band:bye:true']);
  });

  it('encodes a message as its JSON, under the size limit', () => {
    const r = validateMessage(alert);
    expect(r.ok && encodeMessage(r.message)).toBe(JSON.stringify(alert));
  });
});
