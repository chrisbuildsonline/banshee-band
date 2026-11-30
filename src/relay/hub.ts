// The relay's rooms (phone-band R3, hardened): only a station creates a room, and it gets one capability token per
// role; joining and posting need the role's token. Presence on every join and leave, delivery to the other role.
// A room is dropped when its last listener leaves, or ROOM_IDLE_MS after its station left. Pure: tokens, owner and
// time are passed in; listeners are plain functions.
import { isRoomId, isToken, MAX_LISTENERS_PER_ROOM, MAX_ROOMS, MAX_ROOMS_PER_CLIENT, RELAY_ROLES, ROOM_IDLE_MS, type RelayMessage, type RelayRole } from './protocol.ts';

/**
 * What the hub hands a listener: a message from the other role, the room's counts after a join or leave, or
 * `closed` when the room is removed (closed by its station or dropped as idle): the stream must end then, so a
 * removed room's listeners never outlive it and slip past the caps.
 */
export type HubEvent = { type: 'message'; message: RelayMessage } | { type: 'presence'; station: number; band: number } | { type: 'closed' };

/** The result of `join`. `no-room` covers an unknown room and a wrong token alike, so neither is revealed. */
export type JoinResult = { ok: true; leave(): void } | { ok: false; error: 'bad-role' | 'no-room' | 'room-full' };

/** The result of `create`. */
export type CreateResult = { ok: true } | { ok: false; error: 'bad-room' | 'room-taken' | 'too-many-rooms' };

/** One token per role. */
export interface RoomTokens {
  station: string;
  band: string;
}

/** The hub `createHub` returns. */
export interface Hub {
  /** Creates `room` for a station of client `owner`, with its tokens, after dropping idle rooms. */
  create(room: string, tokens: RoomTokens, owner: string): CreateResult;
  join(room: string, role: RelayRole, token: string, deliver: (e: HubEvent) => void): JoinResult;
  /** Delivers to the other role when the token matches; the count is for tests only, never for the sender. */
  publish(room: string, from: RelayRole, token: string, message: RelayMessage): { delivered: number };
  /** Drops a room at once (the station's New room); needs the station token. */
  close(room: string, stationToken: string): boolean;
  /** Drops every room whose station left (or never came) at least `idleMs` ago. */
  sweep(): void;
  counts(room: string): { station: number; band: number };
  size(): { rooms: number; listeners: number };
}

interface Listener {
  role: RelayRole;
  deliver: (e: HubEvent) => void;
}

interface Room {
  tokens: RoomTokens;
  owner: string;
  listeners: Map<number, Listener>;
  /** When the last station left while phones stayed; null while a station is in or none has joined yet. */
  idleSince: number | null;
  created: number;
}

const same = (a: string, b: string) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

/**
 * A hub with `maxListeners` per room, `maxRooms` rooms, `maxPerOwner` rooms per client and `idleMs` before a
 * room without its station goes, on the `clock` passed in (ms). A listener whose `deliver` throws is removed as if
 * it had left.
 */
export function createHub(limits: { maxListeners?: number; maxRooms?: number; maxPerOwner?: number; idleMs?: number; clock?: () => number } = {}): Hub {
  const clock = limits.clock ?? (() => 0);
  const maxListeners = limits.maxListeners ?? MAX_LISTENERS_PER_ROOM;
  const maxRooms = limits.maxRooms ?? MAX_ROOMS;
  const maxPerOwner = limits.maxPerOwner ?? MAX_ROOMS_PER_CLIENT;
  const idleMs = limits.idleMs ?? ROOM_IDLE_MS;
  const rooms = new Map<string, Room>();
  let nextId = 0;

  function counts(room: string): { station: number; band: number } {
    const out = { station: 0, band: 0 };
    for (const l of rooms.get(room)?.listeners.values() ?? []) out[l.role]++;
    return out;
  }

  /** Removes a listener; the room goes when it is empty, and turns idle when its last station left. */
  function remove(room: string, id: number): boolean {
    const r = rooms.get(room);
    if (!r?.listeners.delete(id)) return false;
    if (r.listeners.size === 0) rooms.delete(room);
    else if (counts(room).station === 0 && r.idleSince === null) r.idleSince = clock();
    return true;
  }

  function send(room: string, event: HubEvent, pick: (l: Listener) => boolean): number {
    const r = rooms.get(room);
    if (!r) return 0;
    let reached = 0;
    const dead: number[] = [];
    for (const [id, l] of [...r.listeners]) {
      if (!pick(l) || !r.listeners.has(id)) continue;
      try {
        l.deliver(event);
        reached++;
      } catch {
        dead.push(id);
      }
    }
    let removed = false;
    for (const id of dead) removed = remove(room, id) || removed;
    if (removed) presence(room);
    return reached;
  }

  function presence(room: string): void {
    send(room, { type: 'presence', ...counts(room) }, () => true);
  }

  /** Removes a room and tells each of its listeners to end its stream. */
  function drop(room: string): void {
    const r = rooms.get(room);
    if (!r) return;
    rooms.delete(room);
    for (const l of r.listeners.values()) {
      try {
        l.deliver({ type: 'closed' });
      } catch {
        // Its stream is gone already.
      }
    }
    r.listeners.clear();
  }

  function sweep(): void {
    const now = clock();
    for (const [id, r] of [...rooms]) if (r.idleSince !== null && now - r.idleSince >= idleMs) drop(id);
  }

  return {
    create(room, tokens, owner) {
      if (!isRoomId(room) || !isToken(tokens.station) || !isToken(tokens.band)) return { ok: false, error: 'bad-room' };
      sweep();
      const now = clock();
      if (rooms.has(room)) return { ok: false, error: 'room-taken' };
      const mine = [...rooms.values()].filter((r) => r.owner === owner).length;
      if (rooms.size >= maxRooms || mine >= maxPerOwner) return { ok: false, error: 'too-many-rooms' };
      // A room nobody joins is idle from the start, so an unused one goes too.
      rooms.set(room, { tokens: { ...tokens }, owner, listeners: new Map(), idleSince: now, created: now });
      return { ok: true };
    },
    join(room, role, token, deliver) {
      if (!RELAY_ROLES.includes(role)) return { ok: false, error: 'bad-role' };
      const r = rooms.get(room);
      if (!r || typeof token !== 'string' || !same(token, r.tokens[role])) return { ok: false, error: 'no-room' };
      if (r.listeners.size >= maxListeners) return { ok: false, error: 'room-full' };
      const id = nextId++;
      r.listeners.set(id, { role, deliver });
      if (role === 'station') r.idleSince = null;
      presence(room);
      return {
        ok: true,
        leave() {
          if (remove(room, id)) presence(room);
        },
      };
    },
    publish(room, from, token, message) {
      const r = rooms.get(room);
      if (!r || typeof token !== 'string' || !same(token, r.tokens[from])) return { delivered: 0 };
      return { delivered: send(room, { type: 'message', message }, (l) => l.role !== from) };
    },
    close(room, stationToken) {
      const r = rooms.get(room);
      if (!r || !same(stationToken, r.tokens.station)) return false;
      drop(room);
      return true;
    },
    sweep,
    counts,
    size() {
      let listeners = 0;
      for (const r of rooms.values()) listeners += r.listeners.size;
      return { rooms: rooms.size, listeners };
    },
  };
}
