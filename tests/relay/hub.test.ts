import { describe, expect, it } from 'vitest';
import { createHub, type HubEvent } from '../../src/relay/hub';
import type { RelayMessage } from '../../src/relay/protocol';

const stop: RelayMessage = { v: 1, kind: 'stop' };
const T = { station: 'S'.repeat(22), band: 'B'.repeat(22) };
const OTHER = { station: 's'.repeat(22), band: 'b'.repeat(22) };
const sink = () => {
  const got: HubEvent[] = [];
  return { got, deliver: (e: HubEvent) => void got.push(e) };
};

describe('relay hub (phone-band R3, hardened)', () => {
  it('only a created room can be joined, and only with the token of the role', () => {
    const hub = createHub();
    expect(hub.join('K7QX2M', 'band', T.band, () => {})).toEqual({ ok: false, error: 'no-room' });
    expect(hub.create('K7QX2M', T, '10.0.0.1')).toEqual({ ok: true });
    expect(hub.create('K7QX2M', OTHER, '10.0.0.1')).toEqual({ ok: false, error: 'room-taken' });
    // The short code with the wrong token, or the other role's token, is the same "no room".
    expect(hub.join('K7QX2M', 'band', T.station, () => {})).toEqual({ ok: false, error: 'no-room' });
    expect(hub.join('K7QX2M', 'station', T.band, () => {})).toEqual({ ok: false, error: 'no-room' });
    expect(hub.join('K7QX2M', 'band', '', () => {})).toEqual({ ok: false, error: 'no-room' });
    expect(hub.join('K7QX2M', 'admin' as 'band', T.band, () => {})).toEqual({ ok: false, error: 'bad-role' });
    expect(hub.join('K7QX2M', 'band', T.band, () => {}).ok).toBe(true);
  });

  it('sends presence on join and leave, and a post with the wrong token reaches nobody', () => {
    const hub = createHub();
    hub.create('K7QX2M', T, 'a');
    const s = sink();
    const b = sink();
    const station = hub.join('K7QX2M', 'station', T.station, s.deliver);
    expect(s.got).toEqual([{ type: 'presence', station: 1, band: 0 }]);
    const band = hub.join('K7QX2M', 'band', T.band, b.deliver);
    expect(b.got).toEqual([{ type: 'presence', station: 1, band: 1 }]);
    expect(hub.publish('K7QX2M', 'station', T.station, stop)).toEqual({ delivered: 1 });
    expect(b.got.at(-1)).toEqual({ type: 'message', message: stop });
    expect(hub.publish('K7QX2M', 'station', T.band, stop)).toEqual({ delivered: 0 });
    expect(hub.publish('K7QX2M', 'station', OTHER.station, stop)).toEqual({ delivered: 0 });
    expect(hub.publish('ZZZZZZ', 'station', T.station, stop)).toEqual({ delivered: 0 });
    expect(s.got.some((e) => e.type === 'message')).toBe(false);
    if (!band.ok || !station.ok) throw new Error('join failed');
    band.leave();
    band.leave();
    expect(s.got.at(-1)).toEqual({ type: 'presence', station: 1, band: 0 });
    station.leave();
    expect(hub.size()).toEqual({ rooms: 0, listeners: 0 });
  });

  it('drops a room its station left after the idle time, and an unused room too', () => {
    let now = 1000;
    const hub = createHub({ idleMs: 30_000, clock: () => now });
    hub.create('K7QX2M', T, 'a');
    hub.create('ABCDEF', OTHER, 'a');
    const station = hub.join('K7QX2M', 'station', T.station, () => {});
    hub.join('K7QX2M', 'band', T.band, () => {});
    if (!station.ok) throw new Error('join failed');
    now += 10_000;
    station.leave();
    now += 25_000;
    hub.sweep();
    expect(hub.counts('K7QX2M')).toEqual({ station: 0, band: 1 });
    expect(hub.size().rooms).toBe(1); // ABCDEF was never joined: idle since its creation, gone
    now += 6_000;
    hub.sweep();
    expect(hub.size()).toEqual({ rooms: 0, listeners: 0 });
  });

  it('caps rooms per client and in all, and a full room refuses the next listener', () => {
    const hub = createHub({ maxPerOwner: 2, maxRooms: 3, maxListeners: 2 });
    const t = (c: string) => ({ station: c.repeat(22), band: c.toUpperCase().repeat(22) });
    expect(hub.create('AAAAAA', t('a'), 'one').ok).toBe(true);
    expect(hub.create('BBBBBB', t('b'), 'one').ok).toBe(true);
    expect(hub.create('CCCCCC', t('c'), 'one')).toEqual({ ok: false, error: 'too-many-rooms' });
    expect(hub.create('CCCCCC', t('c'), 'two').ok).toBe(true);
    expect(hub.create('DDDDDD', t('d'), 'three')).toEqual({ ok: false, error: 'too-many-rooms' });
    hub.join('AAAAAA', 'band', 'A'.repeat(22), () => {});
    hub.join('AAAAAA', 'band', 'A'.repeat(22), () => {});
    expect(hub.join('AAAAAA', 'station', 'a'.repeat(22), () => {})).toEqual({ ok: false, error: 'room-full' });
  });

  it('close needs the station token; a throwing listener is dropped and the others still get the message', () => {
    const hub = createHub();
    hub.create('K7QX2M', T, 'a');
    let armed = false;
    hub.join('K7QX2M', 'band', T.band, () => {
      if (armed) throw new Error('closed');
    });
    const good = sink();
    hub.join('K7QX2M', 'band', T.band, good.deliver);
    armed = true;
    expect(hub.publish('K7QX2M', 'station', T.station, stop)).toEqual({ delivered: 1 });
    expect(hub.counts('K7QX2M')).toEqual({ station: 0, band: 1 });
    expect(hub.close('K7QX2M', T.band)).toBe(false);
    expect(hub.close('K7QX2M', T.station)).toBe(true);
    expect(hub.size().rooms).toBe(0);
  });
});

describe('a removed room ends its listeners (no stream outlives its room)', () => {
  it('close and sweep hand every listener a closed event, and the room counts nothing after', () => {
    let now = 0;
    const hub = createHub({ idleMs: 1000, clock: () => now });
    hub.create('K7QX2M', T, 'a');
    hub.create('ABCDEF', OTHER, 'a');
    const a = sink();
    const b = sink();
    const c = sink();
    hub.join('K7QX2M', 'station', T.station, a.deliver);
    hub.join('K7QX2M', 'band', T.band, b.deliver);
    hub.join('ABCDEF', 'band', OTHER.band, c.deliver);
    expect(hub.close('K7QX2M', T.station)).toBe(true);
    expect(a.got.at(-1)).toEqual({ type: 'closed' });
    expect(b.got.at(-1)).toEqual({ type: 'closed' });
    // ABCDEF never had a station: idle from its creation, so the sweep drops it and ends the phone's stream.
    now = 1000;
    hub.sweep();
    expect(c.got.at(-1)).toEqual({ type: 'closed' });
    expect(hub.size()).toEqual({ rooms: 0, listeners: 0 });
  });
});
