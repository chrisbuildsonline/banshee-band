import { describe, expect, it } from 'vitest';
import { isLoopback, isRelayInfo, phoneUrl, rankAddresses } from '../../src/relay/addresses';

describe('LAN addresses (phone-band R5)', () => {
  it('knows loopback forms', () => {
    for (const a of ['127.0.0.1', '127.5.4.3', '::1', '::ffff:127.0.0.1', 'localhost']) expect(isLoopback(a), a).toBe(true);
    for (const a of ['0.0.0.0', '::', '192.168.1.2', '10.0.0.1', '']) expect(isLoopback(a), a).toBe(false);
  });

  it('ranks LAN IPv4 addresses: 192.168 first, then 10, then 172.16-31, then the rest; no loopback, link-local, IPv6 or repeats', () => {
    const table = {
      lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }, { address: '::1', family: 'IPv6', internal: true }],
      docker: [{ address: '172.17.0.1', family: 'IPv4', internal: false }],
      vpn: [{ address: '10.8.0.2', family: 4, internal: false }],
      odd: [{ address: '100.64.1.5', family: 'IPv4', internal: false }, { address: '169.254.3.4', family: 'IPv4', internal: false }],
      wifi: [{ address: '192.168.1.23', family: 'IPv4', internal: false }, { address: 'fe80::1', family: 'IPv6', internal: false }],
      again: [{ address: '192.168.1.23', family: 'IPv4', internal: false }],
      empty: undefined,
    };
    expect(rankAddresses(table)).toEqual(['192.168.1.23', '10.8.0.2', '172.17.0.1', '100.64.1.5']);
    expect(rankAddresses(null as never)).toEqual([]);
  });

  it('builds the phone URL, with the band key, from the public host or the first address, else null', () => {
    const key = 'k'.repeat(22);
    expect(phoneUrl({ addresses: ['192.168.1.23'], port: 5287, publicHost: null }, 'K7QX2M', key)).toBe(`http://192.168.1.23:5287/phone.html?room=K7QX2M&key=${key}`);
    expect(phoneUrl({ addresses: ['172.17.0.2'], port: 4173, publicHost: '192.168.1.9:4173' }, 'K7QX2M', key)).toBe(`http://192.168.1.9:4173/phone.html?room=K7QX2M&key=${key}`);
    expect(phoneUrl({ addresses: [], port: 4173, publicHost: null }, 'K7QX2M', key)).toBeNull();
    expect(phoneUrl({ addresses: ['192.168.1.23'], port: 4173, publicHost: null }, 'bad', key)).toBeNull();
    expect(phoneUrl({ addresses: ['192.168.1.23'], port: 4173, publicHost: null }, 'K7QX2M', 'short')).toBeNull();
    expect(phoneUrl({ addresses: [], port: 4173, publicHost: 'evil.com/x?y' }, 'K7QX2M', key)).toBeNull();
    expect(phoneUrl({ addresses: [], port: 4173, publicHost: 'me@host' }, 'K7QX2M', key)).toBeNull();
  });

  it('checks the shape of /relay/info', () => {
    expect(isRelayInfo({ ok: true, v: 1, addresses: ['192.168.1.2'], port: 4173, listensBeyondLocalhost: true, publicHost: null })).toBe(true);
    for (const bad of [null, '<!doctype html>', { ok: true }, { ok: true, v: 1, addresses: [1], port: 1, listensBeyondLocalhost: true, publicHost: null }]) expect(isRelayInfo(bad)).toBe(false);
  });
});
