import { describe, expect, it } from 'vitest';
import { createHub, type HubEvent } from '../../src/relay/hub';
import type { RelayMessage } from '../../src/relay/protocol';

const stop: RelayMessage = { v: 1, kind: 'stop' };
const sink = () => {
  const got: HubEvent[] = [];
  return { got, deliver: (e: HubEvent) => void got.push(e) };
};

describe('relay hub (phone-band R3)', () => {
  it('sends presence on join (to the new listener too) and on leave', () => {
    const hub = createHub();
    const s = sink();
    const b = sink();
    const station = hub.join('K7QX2M', 'station', s.deliver);
    expect(s.got).toEqual([{ type: 'presence', station: 1, band: 0 }]);
    const band = hub.join('K7QX2M', 'band', b.deliver);
    expect(b.got).toEqual([{ type: 'presence', station: 1, band: 1 }]);
    expect(s.got.at(-1)).toEqual({ type: 'presence', station: 1, band: 1 });
    if (!band.ok || !station.ok) throw new Error('join failed');
    band.leave();
    band.leave();
    expect(s.got.at(-1)).toEqual({ type: 'presence', station: 1, band: 0 });
    expect(hub.counts('K7QX2M')).toEqual({ station: 1, band: 0 });
    station.leave();
    expect(hub.size()).toEqual({ rooms: 0, listeners: 0 });
  });

  it('publishes only to the other role of the same room, and never creates a room', () => {
    const hub = createHub();
    const s = sink();
    const b1 = sink();
    const b2 = sink();
    const other = sink();
    hub.join('K7QX2M', 'station', s.deliver);
    hub.join('K7QX2M', 'band', b1.deliver);
    hub.join('K7QX2M', 'band', b2.deliver);
    hub.join('ABCDEF', 'band', other.deliver);
    expect(hub.publish('K7QX2M', 'station', stop)).toEqual({ delivered: 2 });
    expect(b1.got.at(-1)).toEqual({ type: 'message', message: stop });
    expect(s.got.some((e) => e.type === 'message')).toBe(false);
    expect(other.got.some((e) => e.type === 'message')).toBe(false);
    expect(hub.publish('ZZZZZZ', 'station', stop)).toEqual({ delivered: 0 });
    expect(hub.size().rooms).toBe(2);
  });

  it('refuses a bad room, a bad role, a full room and too many rooms, changing nothing', () => {
    const hub = createHub({ maxListeners: 2, maxRooms: 1 });
    expect(hub.join('bad', 'band', () => {})).toEqual({ ok: false, error: 'bad-room' });
    expect(hub.join('K7QX2M', 'admin' as 'band', () => {})).toEqual({ ok: false, error: 'bad-role' });
    hub.join('K7QX2M', 'band', () => {});
    hub.join('K7QX2M', 'band', () => {});
    expect(hub.join('K7QX2M', 'station', () => {})).toEqual({ ok: false, error: 'room-full' });
    expect(hub.join('ABCDEF', 'band', () => {})).toEqual({ ok: false, error: 'too-many-rooms' });
    expect(hub.size()).toEqual({ rooms: 1, listeners: 2 });
  });

  it('drops a listener whose deliver throws, still reaches the others, and never throws', () => {
    const hub = createHub();
    const s = sink();
    const good = sink();
    hub.join('K7QX2M', 'station', s.deliver);
    let armed = false;
    hub.join('K7QX2M', 'band', () => {
      if (armed) throw new Error('closed');
    });
    hub.join('K7QX2M', 'band', good.deliver);
    armed = true;
    expect(hub.publish('K7QX2M', 'station', stop)).toEqual({ delivered: 1 });
    expect(hub.counts('K7QX2M')).toEqual({ station: 1, band: 1 });
    expect(s.got.at(-1)).toEqual({ type: 'presence', station: 1, band: 1 });
  });
});
