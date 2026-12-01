import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRelayHandler, isTrustedProxy, previewAllowedHosts, roomsPerClientFrom, trustedProxiesFrom } from '../../scripts/relay-plugin';
import { createHub } from '../../src/relay/hub';

// The relay over real HTTP (phone-band R4): a Node server on an ephemeral port with the handler.
let server: Server;
let base = '';
const hub = createHub({ maxListeners: 3, maxPerOwner: 3 });

beforeAll(async () => {
  const handle = createRelayHandler({ hub, heartbeatMs: 50, info: () => ({ addresses: ['192.168.1.23'], port: 4173, listensBeyondLocalhost: true, publicHost: null, publicUrl: null }) });
  server = createServer((req, res) => handle(req, res, () => {
    res.statusCode = 418;
    res.end('next');
  }));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((done) => {
  server.closeAllConnections();
  server.close(() => done());
}));

/** A new room from the relay, as a station makes it. */
async function newRoom(): Promise<{ room: string; stationToken: string; bandToken: string }> {
  const r = await fetch(`${base}/relay/rooms`, { method: 'POST' });
  expect(r.status).toBe(200);
  const body = await r.json();
  expect(body.ok).toBe(true);
  return body;
}

/** An SSE stream as a reader of `{ event, data }` frames; comments (pings) are skipped. */
async function stream(room: string, role: string, token: string, accept = 'text/event-stream') {
  const ctrl = new AbortController();
  const res = await fetch(`${base}/relay/${room}/events?role=${role}&token=${token}`, { signal: ctrl.signal, headers: { Accept: accept } });
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  return {
    res,
    async next(): Promise<{ event: string; data: unknown }> {
      for (;;) {
        const end = buffer.indexOf('\n\n');
        if (end >= 0) {
          const frame = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          const event = /^event: (.*)$/m.exec(frame)?.[1];
          const data = /^data: (.*)$/m.exec(frame)?.[1];
          if (event && data) return { event, data: JSON.parse(data) };
          continue;
        }
        const { value, done } = await reader.read();
        if (done) throw new Error('stream ended');
        buffer += decoder.decode(value);
      }
    },
    raw: async () => {
      const { value } = await reader.read();
      return decoder.decode(value);
    },
    close: () => ctrl.abort(),
  };
}

const post = (room: string, role: string, body: string, type = 'application/json', token = '') =>
  fetch(`${base}/relay/${room}?role=${role}&token=${token}`, { method: 'POST', body, headers: { 'Content-Type': type } });

const alert = { v: 1, kind: 'alert', class: 'knock', side: 'left', urgency: 'medium', label: 'Knock', vibrate: [70, 100, 70] };

describe('relay server (phone-band R4)', () => {
  it('answers /relay/info and passes other paths on', async () => {
    const r = await fetch(`${base}/relay/info`);
    expect(r.headers.get('content-type')).toBe('application/json');
    expect(await r.json()).toEqual({ ok: true, v: 1, addresses: ['192.168.1.23'], port: 4173, listensBeyondLocalhost: true, publicHost: null, publicUrl: null });
    expect((await fetch(`${base}/index.html`)).status).toBe(418);
  });

  it('a station creates a room with two 128-bit tokens; the band joins with its key and gets the alert', async () => {
    const r = await newRoom();
    expect(r.room).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(r.stationToken).toMatch(/^[\w-]{22}$/);
    expect(r.bandToken).toMatch(/^[\w-]{22}$/);
    expect(r.bandToken).not.toBe(r.stationToken);
    const station = await stream(r.room, 'station', r.stationToken);
    expect(station.res.headers.get('content-type')).toBe('text/event-stream');
    expect(station.res.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(station.res.headers.get('x-accel-buffering')).toBe('no');
    expect(await station.next()).toEqual({ event: 'presence', data: { station: 1, band: 0 } });
    const band = await stream(r.room, 'band', r.bandToken);
    expect(await band.next()).toEqual({ event: 'presence', data: { station: 1, band: 1 } });
    expect(await station.next()).toEqual({ event: 'presence', data: { station: 1, band: 1 } });

    const sent = await post(r.room, 'station', JSON.stringify(alert), 'application/json', r.stationToken);
    expect(await sent.json()).toEqual({ ok: true });
    expect(await band.next()).toEqual({ event: 'message', data: alert });
    const hello = await post(r.room, 'band', JSON.stringify({ v: 1, kind: 'hello', vibrate: true, armed: true }), 'application/json', r.bandToken);
    expect(await hello.json()).toEqual({ ok: true });
    expect(await station.next()).toEqual({ event: 'message', data: { v: 1, kind: 'hello', vibrate: true, armed: true } });

    band.close();
    expect(await station.next()).toEqual({ event: 'presence', data: { station: 1, band: 0 } });
    station.close();
    await new Promise((done) => setTimeout(done, 50));
    expect(hub.counts(r.room)).toEqual({ station: 0, band: 0 });
  });

  it('the room code alone does nothing: a wrong or missing key cannot join or post, and the answer never says why', async () => {
    const r = await newRoom();
    const band = await stream(r.room, 'band', r.bandToken);
    await band.next();
    // Posting as the station with the band's key, no key, or to a room that does not exist: the same {ok:true}.
    for (const [room, token] of [[r.room, r.bandToken], [r.room, ''], ['ZZZZZZ', r.stationToken]]) {
      const res = await post(room, 'station', JSON.stringify(alert), 'application/json', token);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    // Nothing reached the phone: the next frame is its own leave's... so check with a real post after.
    await post(r.room, 'station', JSON.stringify({ v: 1, kind: 'stop' }), 'application/json', r.stationToken);
    expect(await band.next()).toEqual({ event: 'message', data: { v: 1, kind: 'stop' } });
    // Joining with the wrong key looks exactly like joining a room that does not exist.
    for (const [room, token] of [[r.room, r.stationToken.replace(/^./, (c) => (c === 'A' ? 'B' : 'A'))], [r.room, ''], ['ZZZZZZ', r.bandToken]]) {
      const plain = await fetch(`${base}/relay/${room}/events?role=band&token=${token}`, { headers: { Accept: 'application/json' } });
      expect(plain.status).toBe(404);
      expect(await plain.json()).toEqual({ ok: false, error: 'not-found' });
      const sse = await stream(room, 'band', token);
      expect(await sse.next()).toEqual({ event: 'refused', data: { error: 'not-found' } });
    }
    band.close();
  });

  it('caps the rooms one client holds, and a station can close its own room only', async () => {
    // This client may hold 3 rooms (an earlier test's room may still count): make rooms until the relay says no.
    const made: { room: string; stationToken: string; bandToken: string }[] = [];
    let over: Response | null = null;
    for (let i = 0; i < 4 && !over; i++) {
      const r = await fetch(`${base}/relay/rooms`, { method: 'POST' });
      if (r.status === 200) made.push(await r.json());
      else over = r;
    }
    expect(made.length).toBeGreaterThan(0);
    expect(over?.status).toBe(429);
    expect(await over!.json()).toEqual({ ok: false, error: 'too-many-rooms' });
    for (const r of made) {
      expect((await fetch(`${base}/relay/${r.room}?token=${r.bandToken}`, { method: 'DELETE' })).status).toBe(200);
    }
    expect((await fetch(`${base}/relay/rooms`, { method: 'POST' })).status).toBe(429);
    for (const r of made) await fetch(`${base}/relay/${r.room}?token=${r.stationToken}`, { method: 'DELETE' });
    const again = await newRoom();
    await fetch(`${base}/relay/${again.room}?token=${again.stationToken}`, { method: 'DELETE' });
  });

  it('answers 400 with a code for each bad request, and keeps serving', async () => {
    const cases: [Promise<Response>, number, string][] = [
      [post('bad', 'station', '{}'), 400, 'bad-room'],
      [post('K7QX2M', 'admin', '{}'), 400, 'bad-role'],
      [post('K7QX2M', 'station', JSON.stringify(alert), 'text/plain'), 400, 'bad-content-type'],
      [post('K7QX2M', 'station', 'not json'), 400, 'bad-json'],
      [post('K7QX2M', 'station', JSON.stringify({ ...alert, extra: 1 })), 400, 'bad-message'],
      [post('K7QX2M', 'band', JSON.stringify(alert)), 400, 'wrong-sender'],
      [fetch(`${base}/relay/K7QX2M/events?role=nobody`), 400, 'bad-role'],
      [fetch(`${base}/relay/K7QX2M/other`), 404, 'not-found'],
      [fetch(`${base}/relay/info`, { method: 'DELETE' }), 405, 'method-not-allowed'],
    ];
    for (const [p, status, error] of cases) {
      const r = await p;
      expect(r.status, error).toBe(status);
      expect(await r.json(), error).toEqual({ ok: false, error });
    }
    expect((await post('K7QX2M', 'station', JSON.stringify({ v: 1, kind: 'stop' }))).status).toBe(200);
  });

  it('stops reading a body over 4096 bytes sent in chunks', async () => {
    const { port } = server.address() as AddressInfo;
    const status = await new Promise<number>((resolve, reject) => {
      const req = httpRequest({ host: '127.0.0.1', port, path: '/relay/K7QX2M?role=station', method: 'POST', headers: { 'Content-Type': 'application/json' } }, (res) => resolve(res.statusCode ?? 0));
      req.on('error', reject);
      for (let i = 0; i < 5; i++) req.write('x'.repeat(1000));
      req.end();
    });
    expect(status).toBe(400);
    expect((await fetch(`${base}/relay/info`)).status).toBe(200);
  });

  it('closing a room ends its open streams, so they no longer hold a place', async () => {
    const r = await newRoom();
    const station = await stream(r.room, 'station', r.stationToken);
    await station.next();
    const band = await stream(r.room, 'band', r.bandToken);
    await band.next();
    await station.next();
    expect((await fetch(`${base}/relay/${r.room}?token=${r.stationToken}`, { method: 'DELETE' })).status).toBe(200);
    expect(await band.next()).toEqual({ event: 'refused', data: { error: 'not-found' } });
    await expect(band.raw()).resolves.toBe('');
    expect(await station.next()).toEqual({ event: 'refused', data: { error: 'not-found' } });
    expect(hub.counts(r.room)).toEqual({ station: 0, band: 0 });
  });

  it('a full room: 429 JSON for a plain request, a refused event for an event stream', async () => {
    const r = await newRoom();
    const open = [await stream(r.room, 'band', r.bandToken), await stream(r.room, 'band', r.bandToken), await stream(r.room, 'band', r.bandToken)];
    const plain = await fetch(`${base}/relay/${r.room}/events?role=band&token=${r.bandToken}`, { headers: { Accept: 'application/json' } });
    expect(plain.status).toBe(429);
    expect(await plain.json()).toEqual({ ok: false, error: 'room-full' });
    const sse = await stream(r.room, 'band', r.bandToken);
    expect(sse.res.status).toBe(200);
    expect(await sse.next()).toEqual({ event: 'refused', data: { error: 'room-full' } });
    for (const s of open) s.close();
    await fetch(`${base}/relay/${r.room}?token=${r.stationToken}`, { method: 'DELETE' });
  });
});

describe('behind a reverse proxy (BANSHEE_TRUST_PROXY)', () => {
  /** A one-off server with its own hub (2 rooms per client) and the proxy setting. */
  async function serve(trustedProxies: string[]): Promise<{ url: string; close(): Promise<void> }> {
    const handle = createRelayHandler({ hub: createHub({ maxPerOwner: 2 }), trustedProxies, info: () => ({ addresses: [], port: 0, listensBeyondLocalhost: true, publicHost: null, publicUrl: 'https://banshee.example' }) });
    const s = createServer((req, res) => handle(req, res, () => res.end()));
    await new Promise<void>((done) => s.listen(0, '127.0.0.1', done));
    return { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, close: () => new Promise((done) => (s.closeAllConnections(), s.close(() => done()))) };
  }
  const make = (url: string, ip: string) => fetch(`${url}/relay/rooms`, { method: 'POST', headers: { 'X-Forwarded-For': `203.0.113.9, ${ip}` } });

  it('counts rooms per forwarded client when the proxy is trusted, so two judges behind it do not share a cap', async () => {
    const s = await serve(['127.0.0.1']);
    expect((await make(s.url, '198.51.100.1')).status).toBe(200);
    expect((await make(s.url, '198.51.100.1')).status).toBe(200);
    expect((await make(s.url, '198.51.100.1')).status).toBe(429);
    expect((await make(s.url, '198.51.100.2')).status).toBe(200);
    expect(await (await fetch(`${s.url}/relay/info`)).json()).toMatchObject({ publicUrl: 'https://banshee.example' });
    await s.close();
  });

  it('ignores X-Forwarded-For from a socket that is not a trusted proxy: one socket address, one cap', async () => {
    const s = await serve(['10.0.0.0/8']);
    expect((await make(s.url, '198.51.100.1')).status).toBe(200);
    expect((await make(s.url, '198.51.100.2')).status).toBe(200);
    expect((await make(s.url, '198.51.100.3')).status).toBe(429);
    await s.close();
  });
});

describe('proxy trust and host names', () => {
  it('trusts only listed proxies, by address or CIDR range', () => {
    expect(isTrustedProxy('10.0.4.7', ['10.0.0.0/8'])).toBe(true);
    expect(isTrustedProxy('::ffff:172.18.0.3', ['172.16.0.0/12'])).toBe(true);
    expect(isTrustedProxy('172.32.0.1', ['172.16.0.0/12'])).toBe(false);
    expect(isTrustedProxy('203.0.113.9', ['10.0.0.0/8', '192.168.0.0/16', '127.0.0.1'])).toBe(false);
    expect(isTrustedProxy('127.0.0.1', ['127.0.0.1'])).toBe(true);
    expect(isTrustedProxy(undefined, ['127.0.0.1'])).toBe(false);
    expect(isTrustedProxy('10.0.0.1', ['nonsense', '10.0.0.0/99'])).toBe(false);
  });

  it('reads the trust from the environment: off unless BANSHEE_TRUST_PROXY=1, the private ranges by default', () => {
    expect(trustedProxiesFrom({})).toEqual([]);
    expect(trustedProxiesFrom({ BANSHEE_TRUSTED_PROXIES: '0.0.0.0/0' })).toEqual([]);
    expect(trustedProxiesFrom({ BANSHEE_TRUST_PROXY: '1' })).toEqual(['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.1']);
    expect(trustedProxiesFrom({ BANSHEE_TRUST_PROXY: '1', BANSHEE_TRUSTED_PROXIES: '10.0.1.2, 10.0.1.3' })).toEqual(['10.0.1.2', '10.0.1.3']);
  });

  it('allows the public host names and localhost for vite preview, never every host', () => {
    expect(previewAllowedHosts({})).toEqual(['localhost']);
    expect(previewAllowedHosts({ BANSHEE_PUBLIC_URL: 'https://banshee-band.5-78-152-178.sslip.io', BANSHEE_PUBLIC_HOST: 'band.lan:4173' })).toEqual(['localhost', 'banshee-band.5-78-152-178.sslip.io', 'band.lan']);
    expect(previewAllowedHosts({ BANSHEE_PUBLIC_URL: 'https://evil.example/path' })).toEqual(['localhost']);
  });

  it('caps rooms per client at 6 unless BANSHEE_ROOMS_PER_CLIENT gives a whole number from 1 to 256', () => {
    expect(roomsPerClientFrom({})).toBe(6);
    expect(roomsPerClientFrom({ BANSHEE_ROOMS_PER_CLIENT: '64' })).toBe(64);
    for (const bad of ['0', '257', '-1', '2.5', 'many', '']) expect(roomsPerClientFrom({ BANSHEE_ROOMS_PER_CLIENT: bad }), bad).toBe(6);
  });
});
