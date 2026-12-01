// The phone band relay protocol (phone-band R2): room ids and the four messages, one exact definition for the
// server, the station and the phone. Pure: no DOM, no Node, no clock, no randomness.
// Constants by file with their extension: vite.config.ts loads this module through scripts/relay-plugin.ts, and
// Vite's native config loader wants explicit files, not directory indexes.
import { URGENCY_LEVELS } from '../events/constants.ts';
import type { Urgency } from '../events';
import { PATTERN_CLASSES } from '../haptics/constants.ts';
import type { HapticClass, Side } from '../haptics';

/** Room id characters: 32 letters and digits without I, O, 0 and 1, so a code read aloud is not misread. */
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Characters in a room id. */
export const ROOM_LENGTH = 6;
/** Largest message, bytes of UTF-8 JSON. */
export const MAX_MESSAGE_BYTES = 4096;
/** Most listeners (stations and phones together) in one room. */
export const MAX_LISTENERS_PER_ROOM = 8;
/** Most rooms one relay holds (a public host serves many judges at once). */
export const MAX_ROOMS = 256;
/** Most rooms one client address may hold at once. */
export const MAX_ROOMS_PER_CLIENT = 6;
/** A room with phones but no station is dropped this long after its station left, ms. */
export const ROOM_IDLE_MS = 30_000;
/** Longest alert label, characters. */
export const MAX_LABEL = 40;
/** Most steps in an alert's rhythm, the longest step and the longest whole rhythm, ms. */
export const MAX_VIBRATE_STEPS = 64;
export const MAX_STEP_MS = 65535;
export const MAX_VIBRATE_SUM_MS = 10000;

/** Who listens on a room: the station page or a phone acting as the band. */
export type RelayRole = 'station' | 'band';
/** Both roles. */
export const RELAY_ROLES: readonly RelayRole[] = Object.freeze(['station', 'band']);

/** A relay message: a phone's hello, a station's alert or stop, or either side's bye. */
export type RelayMessage =
  | { v: 1; kind: 'hello'; vibrate: boolean; armed: boolean }
  | { v: 1; kind: 'alert'; class: HapticClass; side: Side; urgency: Urgency; label: string; vibrate: number[] }
  | { v: 1; kind: 'stop' }
  | { v: 1; kind: 'bye' };

/** The result of `validateMessage`. */
export type MessageResult = { ok: true; message: RelayMessage } | { ok: false; error: 'bad-message' };

const SIDES: readonly Side[] = ['left', 'right', 'centre', 'unknown'];
const BAD: MessageResult = Object.freeze({ ok: false, error: 'bad-message' }) as MessageResult;

/** True for a string of `ROOM_LENGTH` characters, all in `ROOM_ALPHABET` (upper case only). Never throws. */
export function isRoomId(x: unknown): x is string {
  if (typeof x !== 'string' || x.length !== ROOM_LENGTH) return false;
  for (const c of x) if (!ROOM_ALPHABET.includes(c)) return false;
  return true;
}

/** The trimmed, upper-case room id when that is valid, else null. Never throws. */
export function normaliseRoom(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const room = x.trim().toUpperCase();
  return isRoomId(room) ? room : null;
}

/** A room id from 6 bytes (the station passes `crypto.getRandomValues`): character i is `ROOM_ALPHABET[bytes[i] & 31]`. */
export function roomIdFromBytes(bytes: ArrayLike<number>): string {
  if (bytes.length !== ROOM_LENGTH) throw new RangeError(`a room id needs ${ROOM_LENGTH} bytes, got ${bytes.length}`);
  let id = '';
  for (let i = 0; i < ROOM_LENGTH; i++) id += ROOM_ALPHABET[bytes[i] & 31];
  return id;
}

/**
 * A room's capability token: 128 random bits in base64url (22 characters). The relay makes one per role when a
 * station creates a room; the short room code alone lets nobody join or post.
 */
export function isToken(x: unknown): x is string {
  return typeof x === 'string' && /^[A-Za-z0-9_-]{22}$/.test(x);
}

/** Which role may send which kind: a station sends alert, stop and bye; a band sends hello and bye. */
export function allowedFrom(role: RelayRole, kind: RelayMessage['kind']): boolean {
  if (role === 'station') return kind === 'alert' || kind === 'stop' || kind === 'bye';
  if (role === 'band') return kind === 'hello' || kind === 'bye';
  return false;
}

function hasExactly(o: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
}

const isLabel = (v: unknown): v is string =>
  typeof v === 'string' && v.length >= 1 && v.length <= MAX_LABEL && !/[\u0000-\u001f\u007f-\u009f]/.test(v);

function isRhythm(v: unknown): v is number[] {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_VIBRATE_STEPS || v.length % 2 === 0) return false;
  let sum = 0;
  for (const n of v) {
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_STEP_MS) return false;
    sum += n;
  }
  return sum <= MAX_VIBRATE_SUM_MS;
}

function check(o: Record<string, unknown>): RelayMessage | null {
  if (o.v !== 1) return null;
  switch (o.kind) {
    case 'hello':
      if (!hasExactly(o, ['v', 'kind', 'vibrate', 'armed']) || typeof o.vibrate !== 'boolean' || typeof o.armed !== 'boolean') return null;
      return { v: 1, kind: 'hello', vibrate: o.vibrate, armed: o.armed };
    case 'alert': {
      if (!hasExactly(o, ['v', 'kind', 'class', 'side', 'urgency', 'label', 'vibrate'])) return null;
      if (!(PATTERN_CLASSES as readonly unknown[]).includes(o.class)) return null;
      if (!SIDES.includes(o.side as Side) || !(URGENCY_LEVELS as readonly unknown[]).includes(o.urgency)) return null;
      if (!isLabel(o.label) || !isRhythm(o.vibrate)) return null;
      return { v: 1, kind: 'alert', class: o.class as HapticClass, side: o.side as Side, urgency: o.urgency as Urgency, label: o.label, vibrate: [...o.vibrate] };
    }
    case 'stop':
    case 'bye':
      return hasExactly(o, ['v', 'kind']) ? { v: 1, kind: o.kind } : null;
    default:
      return null;
  }
}

/** A fresh, frozen copy of a valid message with exactly its keys, or `bad-message`. Never throws, for any input. */
export function validateMessage(input: unknown): MessageResult {
  try {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) return BAD;
    const m = check(input as Record<string, unknown>);
    if (!m) return BAD;
    if (m.kind === 'alert') Object.freeze(m.vibrate);
    return { ok: true, message: Object.freeze(m) };
  } catch {
    return BAD;
  }
}

/** The JSON text of a validated message (always under `MAX_MESSAGE_BYTES`). */
export function encodeMessage(message: RelayMessage): string {
  return JSON.stringify(message);
}
