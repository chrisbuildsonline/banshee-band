import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createHub, type HubEvent } from '../../src/relay/hub';
import type { RelayRole } from '../../src/relay/protocol';

const params = { seed: 20261201, numRuns: 200 };
const ROOMS = ['K7QX2M', 'ABCDEF', 'ZZZZZZ'];
const step = fc.oneof(
  fc.record({ op: fc.constant('join' as const), room: fc.constantFrom(...ROOMS), role: fc.constantFrom<RelayRole>('station', 'band'), throws: fc.boolean() }),
  fc.record({ op: fc.constant('leave' as const), pick: fc.nat() }),
  fc.record({ op: fc.constant('publish' as const), room: fc.constantFrom(...ROOMS), from: fc.constantFrom<RelayRole>('station', 'band') }),
);

describe('hub model property (phone-band R14.3)', () => {
  it('limits, delivery, presence and empty rooms hold after every step', () => {
    fc.assert(
      fc.property(fc.array(step, { maxLength: 60 }), (steps) => {
        const hub = createHub({ maxListeners: 4, maxRooms: 3, maxPerOwner: 3 });
        const token = (room: string, role: RelayRole) => `${role === 'station' ? 's' : 'b'}${room}`.padEnd(22, 'x');
        for (const room of ROOMS) hub.create(room, { station: token(room, 'station'), band: token(room, 'band') }, 'test');
        type L = { id: number; room: string; role: RelayRole; leave: () => void; got: HubEvent[]; throws: boolean; alive: boolean };
        const model: L[] = [];
        let id = 0;
        for (const s of steps) {
          if (s.op === 'join') {
            const l: L = { id: id++, room: s.room, role: s.role, leave: () => {}, got: [], throws: s.throws, alive: true };
            const r = hub.join(s.room, s.role, token(s.room, s.role), (e) => {
              if (l.throws && e.type === 'message') throw new Error('gone');
              l.got.push(e);
            });
            if (r.ok) {
              l.leave = r.leave;
              model.push(l);
            }
          } else if (s.op === 'leave') {
            const live = model.filter((l) => l.alive);
            if (live.length === 0) continue;
            const l = live[s.pick % live.length];
            l.leave();
            l.leave();
            l.alive = false;
          } else {
            const targets = model.filter((l) => l.alive && l.room === s.room && l.role !== s.from);
            const before = new Map(model.map((l) => [l.id, l.got.length]));
            const r = hub.publish(s.room, s.from, token(s.room, s.from), { v: 1, kind: 'stop' });
            expect(r.delivered).toBe(targets.filter((t) => !t.throws).length);
            for (const l of model) {
              const gotMessage = l.got.slice(before.get(l.id)).some((e) => e.type === 'message');
              expect(gotMessage).toBe(targets.includes(l) && !l.throws);
            }
            for (const t of targets) if (t.throws) t.alive = false;
          }
          const live = model.filter((l) => l.alive);
          // A room is dropped when its last listener leaves (and is never created again here).
          expect(hub.size().listeners).toBe(live.length);
          expect(hub.size().rooms).toBeLessThanOrEqual(3);
          for (const room of ROOMS) {
            const inRoom = live.filter((l) => l.room === room);
            expect(inRoom.length).toBeLessThanOrEqual(4);
            expect(hub.counts(room)).toEqual({ station: inRoom.filter((l) => l.role === 'station').length, band: inRoom.filter((l) => l.role === 'band').length });
          }
        }
      }),
      params,
    );
  });
});
