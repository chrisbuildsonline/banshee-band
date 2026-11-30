// The browser side of the relay (phone-band R7, R8.7, R11): /relay/info, joining a room's event stream with
// reconnects, posting messages one at a time, and the station's room id. Every browser API comes in through
// `RelayEnv`, so tests pass fakes. Logs nothing; every failure is swallowed or reported as a state.
import { isRelayInfo, type RelayInfo } from './addresses';
import { encodeMessage, isRoomId, isToken, validateMessage, type RelayMessage, type RelayRole } from './protocol';

/** The browser APIs the client uses. */
export interface RelayEnv {
  fetch: typeof fetch;
  EventSource: new (url: string) => EventSourceLike;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** The part of `EventSource` the client uses. */
export interface EventSourceLike {
  readonly readyState: number;
  addEventListener(type: string, fn: (e: { data?: string }) => void): void;
  close(): void;
}

/** `EventSource.CLOSED`. */
const CLOSED = 2;

/** The browser's own APIs, bound. */
export function browserEnv(): RelayEnv {
  return {
    fetch: (input, init) => fetch(input, init),
    EventSource: EventSource as unknown as RelayEnv['EventSource'],
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
}

/** Wait before reconnect attempt `attempt` (0-based): 1 s, 2 s, 4 s, then every 5 s. */
export function reconnectDelayMs(attempt: number): number {
  return [1000, 2000, 4000][attempt] ?? 5000;
}

/** `GET /relay/info`, or null for anything that is not a relay's answer (a 404, a static host's HTML, a network error). */
export async function fetchRelayInfo(env: RelayEnv): Promise<RelayInfo | null> {
  try {
    const res = await env.fetch('/relay/info', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    return isRelayInfo(body) ? body : null;
  } catch {
    return null;
  }
}

/**
 * Where a joined room is: connecting, open, reconnecting after a drop, refused because it is full, or gone (no such
 * room or a wrong key: the relay does not say which).
 */
export type RoomState = 'connecting' | 'open' | 'reconnecting' | 'full' | 'gone';

/** What `joinRoom` reports. */
export interface RoomHandlers {
  onState(state: RoomState): void;
  onPresence(counts: { station: number; band: number }): void;
  onMessage(message: RelayMessage): void;
  /** Called on every open (and reopen) with its first presence, e.g. to send hello again. */
  onOpen?(): void;
}

/**
 * Joins `room` as `role` over an event stream. On a drop it lets the browser retry while the stream is
 * reconnecting, and opens a new stream after `reconnectDelayMs` when it is closed; a `refused` event (room
 * full) stops for good. Messages that are not valid are ignored. Returns the function that leaves.
 */
export function joinRoom(env: RelayEnv, room: string, role: RelayRole, token: string, h: RoomHandlers): () => void {
  let source: EventSourceLike | null = null;
  let timer: unknown = null;
  let attempt = 0;
  let stopped = false;
  let fresh = true;

  const open = () => {
    if (stopped) return;
    fresh = true;
    h.onState(attempt === 0 ? 'connecting' : 'reconnecting');
    const s = new env.EventSource(`/relay/${room}/events?role=${role}&token=${encodeURIComponent(token)}`);
    source = s;
    s.addEventListener('presence', (e) => {
      try {
        const c = JSON.parse(e.data ?? '') as { station?: unknown; band?: unknown };
        if (!Number.isInteger(c.station) || !Number.isInteger(c.band)) return;
        attempt = 0;
        h.onState('open');
        h.onPresence({ station: c.station as number, band: c.band as number });
        if (fresh) {
          fresh = false;
          h.onOpen?.();
        }
      } catch {
        // A broken frame changes nothing.
      }
    });
    s.addEventListener('message', (e) => {
      try {
        const r = validateMessage(JSON.parse(e.data ?? ''));
        if (r.ok) h.onMessage(r.message);
      } catch {
        // Not JSON: ignored.
      }
    });
    s.addEventListener('refused', (e) => {
      stopped = true;
      s.close();
      let error = '';
      try {
        error = String((JSON.parse(e.data ?? '') as { error?: unknown }).error ?? '');
      } catch {
        // Unreadable: treated as gone.
      }
      h.onState(error === 'room-full' ? 'full' : 'gone');
    });
    s.addEventListener('error', () => {
      if (stopped) return;
      fresh = true;
      if (s.readyState !== CLOSED) return h.onState('reconnecting');
      s.close();
      h.onState('reconnecting');
      timer = env.setTimeout(open, reconnectDelayMs(attempt++));
    });
  };
  open();
  return () => {
    stopped = true;
    if (timer !== null) env.clearTimeout(timer);
    source?.close();
  };
}

/**
 * Posts messages to `room` as `role`, one request at a time, keeping only the newest waiting message (a stop
 * never waits behind an older alert). Failures are swallowed.
 */
export function createPoster(env: RelayEnv, room: string, role: RelayRole, token: string): (message: RelayMessage) => void {
  let busy = false;
  let waiting: RelayMessage | null = null;
  const send = async (message: RelayMessage) => {
    busy = true;
    try {
      await env.fetch(`/relay/${room}?role=${role}&token=${encodeURIComponent(token)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: encodeMessage(message), keepalive: true });
    } catch {
      // The relay is gone: the alert already played on the other outputs.
    } finally {
      busy = false;
      const next = waiting;
      waiting = null;
      if (next) void send(next);
    }
  };
  return (message) => {
    if (busy) waiting = message;
    else void send(message);
  };
}

/** A room the station made: its code and the two tokens. */
export interface StationRoom {
  room: string;
  stationToken: string;
  bandToken: string;
}

/** The storage key of the station's room (this tab only). */
export const ROOM_KEY = 'banshee-band.relay-room.v2';

const isStationRoom = (x: unknown): x is StationRoom =>
  typeof x === 'object' && x !== null && isRoomId((x as StationRoom).room) && isToken((x as StationRoom).stationToken) && isToken((x as StationRoom).bandToken);

/** The room saved in this tab, or null (none, damaged or unreadable storage). */
export function savedRoom(storage: Pick<Storage, 'getItem'> | null): StationRoom | null {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(ROOM_KEY) ?? 'null');
    return isStationRoom(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Saves the room for this tab; a throwing storage keeps it for the page only. */
export function saveRoom(storage: Pick<Storage, 'setItem'> | null, room: StationRoom): void {
  try {
    storage?.setItem(ROOM_KEY, JSON.stringify(room));
  } catch {
    // Kept in memory only.
  }
}

/** Asks the relay for a new room (`POST /relay/rooms`); null when it refuses (too many rooms) or is not there. */
export async function createRoom(env: RelayEnv): Promise<StationRoom | null> {
  try {
    const res = await env.fetch('/relay/rooms', { method: 'POST' });
    if (!res.ok) return null;
    const body = (await res.json()) as { room?: unknown; stationToken?: unknown; bandToken?: unknown };
    const room = { room: body.room, stationToken: body.stationToken, bandToken: body.bandToken };
    return isStationRoom(room) ? room : null;
  } catch {
    return null;
  }
}

/** Closes a room on the relay at once (New room); failures are ignored, the relay drops it when idle anyway. */
export function closeRoom(env: RelayEnv, room: StationRoom): void {
  void env.fetch(`/relay/${room.room}?token=${encodeURIComponent(room.stationToken)}`, { method: 'DELETE', keepalive: true }).catch(() => undefined);
}
