// The phone band relay's Node side (phone-band R4): an HTTP handler for the /relay/ paths and a Vite plugin that
// adds it to `vite` (dev) and `vite preview` (the production server the Docker image runs). The only Node code of
// the relay; nothing in src/ imports it. It binds nothing itself, stores nothing and logs nothing.
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import type { Plugin } from 'vite';
import { isLoopback, originOf, rankAddresses } from '../src/relay/addresses.ts';
import { createHub, type Hub, type HubEvent } from '../src/relay/hub.ts';
import { allowedFrom, encodeMessage, isRoomId, isToken, MAX_MESSAGE_BYTES, MAX_ROOMS, MAX_ROOMS_PER_CLIENT, RELAY_ROLES, roomIdFromBytes, validateMessage, type RelayRole } from '../src/relay/protocol.ts';

/** What the handler needs: the hub, the network facts of /relay/info and the keep-alive period. */
export interface RelayHandlerOptions {
  hub: Hub;
  info(): { addresses: string[]; port: number; listensBeyondLocalhost: boolean; publicHost: string | null; publicUrl: string | null };
  /** Keep-alive comment period on an open stream, ms (default 15000). */
  heartbeatMs?: number;
  /**
   * Behind a reverse proxy every request comes from the proxy's address, so the per-client room cap counts the
   * client the proxy reports (the last X-Forwarded-For entry, the one the proxy added), but only for a request whose
   * socket address is in this list of trusted proxies (IPv4 addresses or CIDR ranges). Empty: never trusted.
   */
  trustedProxies?: readonly string[];
  /** Token and room-code randomness; tests may pass fixed ones. */
  newToken?(): string;
  randomBytes?(n: number): Uint8Array;
}

/** A client that does not read: its stream is dropped once this much is waiting, bytes. */
const MAX_BUFFERED = 64 * 1024;

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

const fail = (res: ServerResponse, status: number, error: string, headers?: Record<string, string>) => json(res, status, { ok: false, error }, headers);

/** 128 random bits as base64url: a room's capability token for one role. */
export function newToken(): string {
  return randomBytes(16).toString('base64url');
}

/** The proxies trusted by default with BANSHEE_TRUST_PROXY=1: the private ranges a Docker or Coolify proxy uses, and loopback. */
export const DEFAULT_TRUSTED_PROXIES: readonly string[] = Object.freeze(['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.1']);

const ipv4 = (a: string): number | null => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.some((p) => p > 255) ? null : parts.reduce((n, p) => n * 256 + p, 0);
};

/** True when `address` (IPv4, or IPv4-mapped IPv6) is one of `list`: exact addresses or CIDR ranges. Never throws. */
export function isTrustedProxy(address: string | undefined, list: readonly string[]): boolean {
  const ip = ipv4((address ?? '').replace(/^::ffff:/, ''));
  if (ip === null) return false;
  return list.some((entry) => {
    const [base, bits = '32'] = entry.trim().split('/');
    const b = ipv4(base);
    const n = Number(bits);
    if (b === null || !Number.isInteger(n) || n < 0 || n > 32) return false;
    const block = 2 ** (32 - n);
    return Math.floor(ip / block) === Math.floor(b / block);
  });
}

/**
 * The trusted proxies from the environment: none unless BANSHEE_TRUST_PROXY=1; then BANSHEE_TRUSTED_PROXIES (a comma
 * list) or the private ranges and loopback.
 */
export function trustedProxiesFrom(env: Record<string, string | undefined>): string[] {
  if (env.BANSHEE_TRUST_PROXY !== '1') return [];
  const list = (env.BANSHEE_TRUSTED_PROXIES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return list.length > 0 ? list : [...DEFAULT_TRUSTED_PROXIES];
}

/**
 * The host names `vite preview` answers for: localhost, and the host of BANSHEE_PUBLIC_URL and BANSHEE_PUBLIC_HOST.
 * Never every host, so a DNS rebinding page cannot reach the relay through another name. (IP addresses are always
 * allowed by Vite.)
 */
export function previewAllowedHosts(env: Record<string, string | undefined>): string[] {
  const hosts = new Set(['localhost']);
  const url = originOf(env.BANSHEE_PUBLIC_URL);
  if (url) hosts.add(new URL(url).hostname);
  const host = env.BANSHEE_PUBLIC_HOST?.trim();
  if (host && /^[A-Za-z0-9.-]+(:[0-9]{1,5})?$/.test(host)) hosts.add(host.split(':')[0]);
  return [...hosts];
}

/** The client address a room is counted against (the per-client room cap). */
function clientOf(req: IncomingMessage, trustedProxies: readonly string[]): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded && isTrustedProxy(req.socket.remoteAddress, trustedProxies)) {
    const last = (Array.isArray(forwarded) ? forwarded.join(',') : forwarded).split(',').map((s) => s.trim()).filter(Boolean).at(-1);
    if (last) return last;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function roleOf(url: URL): RelayRole | null {
  const role = url.searchParams.get('role');
  return RELAY_ROLES.includes(role as RelayRole) ? (role as RelayRole) : null;
}

function openStream(req: IncomingMessage, res: ServerResponse, o: RelayHandlerOptions, room: string, role: RelayRole, token: string): void {
  const pending: string[] = [];
  let open = false;
  let leave: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  const close = () => {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = undefined;
    leave?.();
    leave = null;
    if (!res.writableEnded) res.end();
  };
  const write = (text: string) => {
    if (!open) return void pending.push(text);
    if (res.writableEnded || res.destroyed) throw new Error('closed');
    res.write(text);
    if (res.writableLength > MAX_BUFFERED) {
      close();
      res.destroy();
      throw new Error('slow client');
    }
  };
  const deliver = (e: HubEvent) => {
    if (e.type === 'closed') {
      // The room was removed: say so the way a refused join does (the client stops retrying), then end the stream.
      leave = null;
      if (!open) return;
      if (!res.writableEnded && !res.destroyed) res.end(`event: refused\ndata: ${JSON.stringify({ error: 'not-found' })}\n\n`);
      return close();
    }
    write(e.type === 'presence' ? `event: presence\ndata: ${JSON.stringify({ station: e.station, band: e.band })}\n\n` : `event: message\ndata: ${encodeMessage(e.message)}\n\n`);
  };
  const joined = o.hub.join(room, role, token, deliver);
  if (!joined.ok) {
    // An unknown room and a wrong token get the same answer, so a guessed code learns nothing.
    const error = joined.error === 'room-full' ? 'room-full' : 'not-found';
    if ((req.headers.accept ?? '').includes('text/event-stream')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' });
      res.end(`event: refused\ndata: ${JSON.stringify({ error })}\n\n`);
      return;
    }
    return fail(res, error === 'room-full' ? 429 : 404, error);
  }
  leave = joined.leave;
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n\n');
  open = true;
  for (const text of pending.splice(0)) res.write(text);
  heartbeat = setInterval(() => {
    try {
      write(': ping\n\n');
    } catch {
      close();
    }
  }, o.heartbeatMs ?? 15_000);
  req.on('close', close);
  res.on('error', close);
}

function readMessage(req: IncomingMessage, res: ServerResponse, o: RelayHandlerOptions, room: string, role: RelayRole, token: string): void {
  const type = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return fail(res, 400, 'bad-content-type');
  if (Number(req.headers['content-length'] ?? 0) > MAX_MESSAGE_BYTES) {
    fail(res, 400, 'too-large', { Connection: 'close' });
    return void req.destroy();
  }
  const chunks: Buffer[] = [];
  let size = 0;
  const onData = (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_MESSAGE_BYTES) {
      req.off('data', onData);
      req.pause();
      if (!res.headersSent) {
        res.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Connection: 'close' });
        res.end(JSON.stringify({ ok: false, error: 'too-large' }), () => req.destroy());
      }
      return;
    }
    chunks.push(chunk);
  };
  req.on('data', onData);
  req.on('error', () => undefined);
  req.on('end', () => {
    if (size > MAX_MESSAGE_BYTES || res.headersSent) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    } catch {
      return fail(res, 400, 'bad-json');
    }
    const result = validateMessage(parsed);
    if (!result.ok) return fail(res, 400, 'bad-message');
    if (!allowedFrom(role, result.message.kind)) return fail(res, 400, 'wrong-sender');
    // The same answer whether the room exists, the token fits or anyone listens: a sender learns nothing.
    o.hub.publish(room, role, token, result.message);
    json(res, 200, { ok: true });
  });
}

/** The handler for the /relay/ paths; any other path goes to `next()` untouched. */
export function createRelayHandler(o: RelayHandlerOptions): (req: IncomingMessage, res: ServerResponse, next: () => void) => void {
  return (req, res, next) => {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://relay.invalid');
    } catch {
      return next();
    }
    if (url.pathname !== '/relay' && !url.pathname.startsWith('/relay/')) return next();
    try {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length === 2 && parts[1] === 'info') {
        if (req.method !== 'GET') return fail(res, 405, 'method-not-allowed', { Allow: 'GET' });
        return json(res, 200, { ok: true, v: 1, ...o.info() });
      }
      // Only a station creates a room: it gets the code and one token per role (the band's goes in the QR code).
      if (parts.length === 2 && parts[1] === 'rooms') {
        if (req.method !== 'POST') return fail(res, 405, 'method-not-allowed', { Allow: 'POST' });
        const tokens = { station: (o.newToken ?? newToken)(), band: (o.newToken ?? newToken)() };
        for (let tries = 0; tries < 5; tries++) {
          const room = roomIdFromBytes(o.randomBytes?.(6) ?? randomBytes(6));
          const made = o.hub.create(room, tokens, clientOf(req, o.trustedProxies ?? []));
          if (made.ok) return json(res, 200, { ok: true, room, stationToken: tokens.station, bandToken: tokens.band });
          if (made.error === 'too-many-rooms') return fail(res, 429, 'too-many-rooms');
        }
        return fail(res, 500, 'internal');
      }
      const token = url.searchParams.get('token') ?? '';
      if (parts.length === 3 && parts[2] === 'events') {
        if (req.method !== 'GET') return fail(res, 405, 'method-not-allowed', { Allow: 'GET' });
        if (!isRoomId(parts[1])) return fail(res, 400, 'bad-room');
        const role = roleOf(url);
        if (!role) return fail(res, 400, 'bad-role');
        return openStream(req, res, o, parts[1], role, isToken(token) ? token : '');
      }
      if (parts.length === 2) {
        if (req.method === 'DELETE') {
          if (isRoomId(parts[1]) && isToken(token)) o.hub.close(parts[1], token);
          return json(res, 200, { ok: true });
        }
        if (req.method !== 'POST') return fail(res, 405, 'method-not-allowed', { Allow: 'POST, DELETE' });
        if (!isRoomId(parts[1])) return fail(res, 400, 'bad-room');
        const role = roleOf(url);
        if (!role) return fail(res, 400, 'bad-role');
        return readMessage(req, res, o, parts[1], role, isToken(token) ? token : '');
      }
      return fail(res, 404, 'not-found');
    } catch {
      return fail(res, 500, 'internal');
    }
  };
}

/** `BANSHEE_PUBLIC_URL` (the public origin of a hosted station, e.g. https://banshee.example) when valid, else null. */
function publicUrl(): string | null {
  return originOf(process.env.BANSHEE_PUBLIC_URL);
}

/** `BANSHEE_PUBLIC_HOST` (host or host:port) when it is a plain host, else null. */
function publicHost(): string | null {
  const v = process.env.BANSHEE_PUBLIC_HOST?.trim();
  return v && /^[A-Za-z0-9.-]+(:[0-9]{1,5})?$/.test(v) ? v : null;
}

/** The Vite plugin: one hub and one handler per server, for `vite` and `vite preview`. */
/**
 * Rooms one client may hold: MAX_ROOMS_PER_CLIENT, or BANSHEE_ROOMS_PER_CLIENT when it is a whole number from 1 to
 * MAX_ROOMS. The e2e servers raise it, because every parallel test pairs from the same loopback address.
 */
export function roomsPerClientFrom(env: Record<string, string | undefined>): number {
  const n = Number(env.BANSHEE_ROOMS_PER_CLIENT);
  return /^\d+$/.test(env.BANSHEE_ROOMS_PER_CLIENT ?? '') && n >= 1 && n <= MAX_ROOMS ? n : MAX_ROOMS_PER_CLIENT;
}

export function relayPlugin(): Plugin {
  const attach = (server: { httpServer: { address(): string | AddressInfo | null } | null; middlewares: { use(fn: ReturnType<typeof createRelayHandler>): unknown } }) => {
    const hub = createHub({ clock: () => Date.now(), maxPerOwner: roomsPerClientFrom(process.env) });
    // Idle rooms also go on a timer, not only when a station makes a new room.
    setInterval(() => hub.sweep(), 10_000).unref?.();
    const handler = createRelayHandler({
      hub,
      info() {
        const a = server.httpServer?.address();
        const bound = a && typeof a === 'object' ? a : null;
        return {
          addresses: rankAddresses(networkInterfaces()),
          port: bound?.port ?? 0,
          listensBeyondLocalhost: bound ? !isLoopback(bound.address) : false,
          publicHost: publicHost(),
          publicUrl: publicUrl(),
        };
      },
      trustedProxies: trustedProxiesFrom(process.env),
    });
    server.middlewares.use(handler);
  };
  return {
    name: 'banshee-relay',
    configureServer: (server) => attach(server as never),
    configurePreviewServer: (server) => attach(server as never),
  };
}
