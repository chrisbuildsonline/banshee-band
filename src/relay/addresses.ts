// Where a phone can reach this computer (phone-band R5): LAN IPv4 addresses in a useful order, the /relay/info
// shape, and the phone page URL for a room. Pure.
import { isRoomId, isToken } from './protocol.ts';

/** What `GET /relay/info` answers. */
export interface RelayInfo {
  ok: true;
  v: 1;
  addresses: string[];
  port: number;
  listensBeyondLocalhost: boolean;
  publicHost: string | null;
}

/** The shape of `os.networkInterfaces()` that `rankAddresses` reads. */
export type Interfaces = Record<string, readonly { address: string; family: string | number; internal: boolean }[] | undefined>;

/** True for 127.x.x.x, ::1, ::ffff:127.x.x.x and localhost; false for everything else (0.0.0.0 and :: too). */
export function isLoopback(address: string): boolean {
  if (typeof address !== 'string') return false;
  const a = address.trim().toLowerCase();
  return a === 'localhost' || a === '::1' || /^127\./.test(a) || /^::ffff:127\./.test(a);
}

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function rank(a: string): number {
  if (a.startsWith('192.168.')) return 0;
  if (a.startsWith('10.')) return 1;
  const m = IPV4.exec(a);
  if (m && m[1] === '172' && Number(m[2]) >= 16 && Number(m[2]) <= 31) return 2;
  return 3;
}

/**
 * The IPv4 addresses of `interfaces`, without internal (loopback) and link-local 169.254.x.x ones and without
 * repeats: 192.168.x.x first, then 10.x.x.x, then 172.16-31.x.x, then the rest, each group in input order.
 */
export function rankAddresses(interfaces: Interfaces): string[] {
  const found: string[] = [];
  try {
    for (const list of Object.values(interfaces ?? {})) {
      for (const entry of list ?? []) {
        const v4 = entry && (entry.family === 'IPv4' || entry.family === 4);
        const addr = v4 ? String(entry.address) : '';
        if (!v4 || entry.internal || !IPV4.exec(addr) || addr.startsWith('169.254.') || isLoopback(addr) || found.includes(addr)) continue;
        found.push(addr);
      }
    }
  } catch {
    return [];
  }
  return found.map((a, i) => ({ a, i })).sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i).map((x) => x.a);
}

/** True for a `/relay/info` answer of the right shape. */
export function isRelayInfo(x: unknown): x is RelayInfo {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    o.ok === true &&
    o.v === 1 &&
    Array.isArray(o.addresses) &&
    o.addresses.every((a) => typeof a === 'string') &&
    Number.isInteger(o.port) &&
    typeof o.listensBeyondLocalhost === 'boolean' &&
    (o.publicHost === null || typeof o.publicHost === 'string')
  );
}

const HOST = /^[A-Za-z0-9.-]+(:[0-9]{1,5})?$/;

/**
 * `http://<host>/phone.html?room=<room>&key=<band token>`: `publicHost` when set, else the first address with the
 * port; null when neither, or for a bad room or token. The key is what lets the phone in, not the room code.
 */
export function phoneUrl(info: Pick<RelayInfo, 'addresses' | 'port' | 'publicHost'>, room: string, key: string): string | null {
  if (!isRoomId(room) || !isToken(key)) return null;
  const host = info.publicHost ? info.publicHost : info.addresses[0] ? `${info.addresses[0]}:${info.port}` : null;
  if (!host || !HOST.test(host)) return null;
  return `http://${host}/phone.html?room=${room}&key=${key}`;
}
