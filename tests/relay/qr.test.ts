import { describe, expect, it } from 'vitest';
import { BYTE_CAPACITY, encodeQr, formatBits, qrToSvg, rsGenerator } from '../../src/relay/qr';
import { decodeQr } from './helpers/qr-decode';

describe('QR encoder (phone-band R6)', () => {
  it('picks the smallest version: 21 to 41 modules, 14, 26, 42, 62, 84, 106 bytes, null at 107', () => {
    expect(BYTE_CAPACITY).toEqual([14, 26, 42, 62, 84, 106]);
    const sizes = [1, 15, 27, 43, 63, 85].map((n) => encodeQr('x'.repeat(n))!.size);
    expect(sizes).toEqual([21, 25, 29, 33, 37, 41]);
    expect(encodeQr('x'.repeat(14))!.version).toBe(1);
    expect(encodeQr('x'.repeat(15))!.version).toBe(2);
    expect(encodeQr('x'.repeat(106))!.version).toBe(6);
    expect(encodeQr('x'.repeat(107))).toBeNull();
  });

  it('draws the finders, timing and dark module where the standard puts them', () => {
    const q = encodeQr('http://192.168.1.23:5287/phone.html?room=K7QX2M')!;
    const n = q.size;
    for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      for (let i = 0; i < 7; i++) {
        expect(q.modules[y][x + i]).toBe(true);
        expect(q.modules[y + 6][x + i]).toBe(true);
      }
      expect(q.modules[y + 1][x + 1]).toBe(false);
      expect(q.modules[y + 3][x + 3]).toBe(true);
    }
    for (let i = 8; i < n - 8; i++) {
      expect(q.modules[6][i]).toBe(i % 2 === 0);
      expect(q.modules[i][6]).toBe(i % 2 === 0);
    }
    expect(q.modules[n - 8][8]).toBe(true);
  });

  it('format bits match the standard table for level M, masks 0 to 7', () => {
    const table = ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000'];
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((m) => formatBits(m).toString(2).padStart(15, '0'))).toEqual(table);
  });

  it('the degree-10 Reed-Solomon generator has the standard coefficients', () => {
    expect(rsGenerator(10)).toEqual([216, 194, 159, 111, 199, 94, 95, 113, 157, 193]);
  });

  it('reads back with an independent decoder, for every mask', () => {
    const url = 'http://192.168.1.23:5287/phone.html?room=K7QX2M';
    for (let mask = 0; mask < 8; mask++) expect(decodeQr(encodeQr(url, mask)!.modules), `mask ${mask}`).toBe(url);
    expect(decodeQr(encodeQr('é ghost 👻')!.modules)).toBe('é ghost 👻');
  });

  it('is deterministic, and the SVG has a quiet zone, one path, crisp edges and token colours', () => {
    const a = encodeQr('ABCDEF')!;
    expect(encodeQr('ABCDEF')).toEqual(a);
    const svg = qrToSvg(a);
    expect(svg).toContain(`viewBox="0 0 ${a.size + 8} ${a.size + 8}"`);
    expect(svg.match(/<path /g)).toHaveLength(1);
    expect(svg).toContain('shape-rendering="crispEdges"');
    expect(svg).toContain('var(--bb-qr-fg)');
    expect(svg).toContain('var(--bb-qr-bg)');
    expect(svg).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
});
