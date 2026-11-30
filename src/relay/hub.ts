// The relay's rooms (phone-band R3): who listens where, presence on every join and leave, and delivery of a
// message to the other role in its room. Pure: listeners are plain functions; no timer, clock or socket.
import { isRoomId, MAX_LISTENERS_PER_ROOM, MAX_ROOMS, RELAY_ROLES, type RelayMessage, type RelayRole } from './protocol';

/** What the hub hands a listener: a message from the other role, or the room's counts after a join or leave. */
export type HubEvent = { type: 'message'; message: RelayMessage } | { type: 'presence'; station: number; band: number };

/** The result of `join`. */
export type JoinResult = { ok: true; leave(): void } | { ok: false; error: 'bad-room' | 'bad-role' | 'room-full' | 'too-many-rooms' };

/** The hub `createHub` returns. */
export interface Hub {
  join(room: string, role: RelayRole, deliver: (e: HubEvent) => void): JoinResult;
  publish(room: string, from: RelayRole, message: RelayMessage): { delivered: number };
  counts(room: string): { station: number; band: number };
  size(): { rooms: number; listeners: number };
}

interface Listener {
  role: RelayRole;
  deliver: (e: HubEvent) => void;
}

/**
 * A hub with `maxListeners` per room (both roles) and `maxRooms` rooms. Listeners are served in join order; one
 * whose `deliver` throws is removed as if it had left (presence follows) and is not counted.
 */
export function createHub(limits: { maxListeners?: number; maxRooms?: number } = {}): Hub {
  const maxListeners = limits.maxListeners ?? MAX_LISTENERS_PER_ROOM;
  const maxRooms = limits.maxRooms ?? MAX_ROOMS;
  const rooms = new Map<string, Map<number, Listener>>();
  let nextId = 0;

  function counts(room: string): { station: number; band: number } {
    const out = { station: 0, band: 0 };
    for (const l of rooms.get(room)?.values() ?? []) out[l.role]++;
    return out;
  }

  function remove(room: string, id: number): boolean {
    const set = rooms.get(room);
    if (!set?.delete(id)) return false;
    if (set.size === 0) rooms.delete(room);
    return true;
  }

  /** Calls `deliver` of each listener `pick` keeps, over a snapshot; drops the ones that throw. Returns how many it reached. */
  function send(room: string, event: HubEvent, pick: (l: Listener) => boolean): number {
    const set = rooms.get(room);
    if (!set) return 0;
    let reached = 0;
    const dead: number[] = [];
    for (const [id, l] of [...set]) {
      if (!pick(l) || !set.has(id)) continue;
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

  return {
    join(room, role, deliver) {
      if (!isRoomId(room)) return { ok: false, error: 'bad-room' };
      if (!RELAY_ROLES.includes(role)) return { ok: false, error: 'bad-role' };
      const set = rooms.get(room);
      if (set && set.size >= maxListeners) return { ok: false, error: 'room-full' };
      if (!set && rooms.size >= maxRooms) return { ok: false, error: 'too-many-rooms' };
      const id = nextId++;
      const target = set ?? new Map<number, Listener>();
      target.set(id, { role, deliver });
      rooms.set(room, target);
      presence(room);
      return {
        ok: true,
        leave() {
          if (remove(room, id)) presence(room);
        },
      };
    },
    publish(room, from, message) {
      return { delivered: send(room, { type: 'message', message }, (l) => l.role !== from) };
    },
    counts,
    size() {
      let listeners = 0;
      for (const set of rooms.values()) listeners += set.size;
      return { rooms: rooms.size, listeners };
    },
  };
}
