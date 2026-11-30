import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRelayHandler } from '../../scripts/relay-plugin';
import { createHub } from '../../src/relay/hub';

// The relay over real HTTP (phone-band R4): a Node server on an ephemeral port with the handler.
let server: Server;
let base = '';
const hub = createHub({ maxListeners: 3 });

beforeAll(async () => {
  const handle = createRelayHandler({ hub, heartbeatMs: 50, info: () => ({ addresses: ['192.168.1.23'], port: 4173, listensBeyondLocalhost: true, publicHost: null }) });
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

/** An SSE stream as a reader of `{ event, data }` frames; comments (pings) are skipped. */
async function stream(room: string, role: string, accept = 'text/event-stream') {
  const ctrl = new AbortController();
  const res = await fetch(`${base}/relay/${room}/events?role=${role}`, { signal: ctrl.signal, headers: { Accept: accept } });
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

const post = (room: string, role: string, body: string, type = 'application/json') =>
  fetch(`${base}/relay/${room}?role=${role}`, { method: 'POST', body, headers: { 'Content-Type': type } });

const alert = { v: 1, kind: 'alert', class: 'knock', side: 'left', urgency: 'medium', label: 'Knock', vibrate: [70, 100, 70] };

describe('relay server (phone-band R4)', () => {
  it('answers /relay/info and passes other paths on', async () => {
    const r = await fetch(`${base}/relay/info`);
    expect(r.headers.get('content-type')).toBe('application/json');
    expect(await r.json()).toEqual({ ok: true, v: 1, addresses: ['192.168.1.23'], port: 4173, listensBeyondLocalhost: true, publicHost: null });
    expect((await fetch(`${base}/index.html`)).status).toBe(418);
  });

  it('streams retry, presence and a station alert to the band, not to the sender, and rooms do not mix', async () => {
    const station = await stream('K7QX2M', 'station');
    expect(station.res.headers.get('content-type')).toBe('text/event-stream');
    expect(station.res.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(station.res.headers.get('x-accel-buffering')).toBe('no');
    expect(await station.next()).toEqual({ event: 'presence', data: { station: 1, band: 0 } });
    const band = await stream('K7QX2M', 'band');
    expect(await band.next()).toEqual({ event: 'presence', data: { station: 1, band: 1 } });
    expect(await station.next()).toEqual({ event: 'presence', data: { station: 1, band: 1 } });
    const elsewhere = await stream('ABCDEF', 'band');
    expect(await elsewhere.next()).toEqual({ event: 'presence', data: { station: 0, band: 1 } });

    const sent = await post('K7QX2M', 'station', JSON.stringify(alert));
    expect(await sent.json()).toEqual({ ok: true, delivered: 1 });
    expect(await band.next()).toEqual({ event: 'message', data: alert });

    const hello = await post('K7QX2M', 'band', JSON.stringify({ v: 1, kind: 'hello', vibrate: true, armed: true }));
    expect(await hello.json()).toEqual({ ok: true, delivered: 1 });
    expect(await station.next()).toEqual({ event: 'message', data: { v: 1, kind: 'hello', vibrate: true, armed: true } });

    band.close();
    expect(await station.next()).toEqual({ event: 'presence', data: { station: 1, band: 0 } });
    station.close();
    elsewhere.close();
    await new Promise((r) => setTimeout(r, 50));
    expect(hub.size()).toEqual({ rooms: 0, listeners: 0 });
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

  it('a full room: 429 JSON for a plain request, a refused event for an event stream', async () => {
    const open = [await stream('ZZZZZZ', 'band'), await stream('ZZZZZZ', 'band'), await stream('ZZZZZZ', 'band')];
    const plain = await fetch(`${base}/relay/ZZZZZZ/events?role=band`, { headers: { Accept: 'application/json' } });
    expect(plain.status).toBe(429);
    expect(await plain.json()).toEqual({ ok: false, error: 'room-full' });
    const sse = await stream('ZZZZZZ', 'band');
    expect(sse.res.status).toBe(200);
    expect(await sse.next()).toEqual({ event: 'refused', data: { error: 'room-full' } });
    for (const s of open) s.close();
  });
});
