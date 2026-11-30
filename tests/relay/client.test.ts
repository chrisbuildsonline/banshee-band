import { describe, expect, it } from 'vitest';
import { createPoster, createRoom, fetchRelayInfo, reconnectDelayMs, ROOM_KEY, savedRoom, saveRoom, type RelayEnv } from '../../src/relay/client';

const room = { room: 'K7QX2M', stationToken: 's'.repeat(22), bandToken: 'b'.repeat(22) };

function env(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>): RelayEnv {
  return { fetch: fetchImpl as typeof fetch, EventSource: class {} as never, setTimeout: () => 0, clearTimeout: () => undefined };
}

describe('relay client (phone-band R7, R8.7, R11.3)', () => {
  it('reconnects after 1, 2, 4, then every 5 seconds', () => {
    expect([0, 1, 2, 3, 4, 9].map(reconnectDelayMs)).toEqual([1000, 2000, 4000, 5000, 5000, 5000]);
  });

  it('reads /relay/info only when it has the right shape', async () => {
    const info = { ok: true, v: 1, addresses: ['192.168.1.2'], port: 4173, listensBeyondLocalhost: true, publicHost: null };
    expect(await fetchRelayInfo(env(async () => Response.json(info)))).toEqual(info);
    expect(await fetchRelayInfo(env(async () => new Response('<!doctype html>', { status: 200 })))).toBeNull();
    expect(await fetchRelayInfo(env(async () => new Response('', { status: 404 })))).toBeNull();
    expect(await fetchRelayInfo(env(async () => { throw new TypeError('offline'); }))).toBeNull();
  });

  it('asks for a room and keeps only a well-formed answer', async () => {
    expect(await createRoom(env(async () => Response.json({ ok: true, ...room })))).toEqual(room);
    expect(await createRoom(env(async () => Response.json({ ok: false, error: 'too-many-rooms' }, { status: 429 })))).toBeNull();
    expect(await createRoom(env(async () => Response.json({ ok: true, room: 'K7QX2M', stationToken: 'x', bandToken: 'y' })))).toBeNull();
  });

  it('posts one request at a time with the token, keeps only the newest waiting message, and never throws', async () => {
    const calls: { url: string; body: string }[] = [];
    let release!: () => void;
    const first = new Promise<void>((r) => (release = r));
    const post = createPoster(
      env(async (url, init) => {
        calls.push({ url, body: String(init?.body) });
        if (calls.length === 1) await first;
        if (calls.length === 3) throw new Error('gone');
        return new Response('{}');
      }),
      'K7QX2M',
      'station',
      room.stationToken,
    );
    post({ v: 1, kind: 'stop' });
    post({ v: 1, kind: 'bye' });
    post({ v: 1, kind: 'stop' });
    expect(calls).toHaveLength(1);
    release();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.map((c) => c.body)).toEqual(['{"v":1,"kind":"stop"}', '{"v":1,"kind":"stop"}']);
    expect(calls[0].url).toBe(`/relay/K7QX2M?role=station&token=${room.stationToken}`);
    post({ v: 1, kind: 'bye' });
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toHaveLength(3);
  });

  it('keeps the room in this tab: a valid one is kept, a damaged one or throwing storage gives none', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(savedRoom(storage)).toBeNull();
    saveRoom(storage, room);
    expect(store.has(ROOM_KEY)).toBe(true);
    expect(savedRoom(storage)).toEqual(room);
    store.set(ROOM_KEY, '{"room":"bad"}');
    expect(savedRoom(storage)).toBeNull();
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(savedRoom(broken)).toBeNull();
    expect(() => saveRoom(broken, room)).not.toThrow();
  });
});
