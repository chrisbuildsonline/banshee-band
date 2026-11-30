// Test helper: reads a QR module matrix (level M, versions 1 to 6, byte mode) back to text, written apart from the
// encoder: its own map of function modules, its own walk, its own Reed-Solomon syndrome check.
const EC = [
  [10, 1], [16, 1], [26, 1], [18, 2], [24, 2], [16, 4],
] as const;
const DATA = [16, 28, 44, 64, 86, 108];
const ALIGN_CENTRE = [0, 18, 22, 26, 30, 34];

function gfTables(): { exp: number[]; log: number[] } {
  const exp = new Array<number>(512);
  const log = new Array<number>(256).fill(0);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  return { exp, log };
}
const { exp, log } = gfTables();
const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : exp[log[a] + log[b]]);

/** True when every syndrome of the codeword (data then EC, highest power first) is 0. */
function syndromesZero(codeword: number[], ec: number): boolean {
  for (let i = 0; i < ec; i++) {
    const a = exp[i];
    let s = 0;
    for (const c of codeword) s = mul(s, a) ^ c;
    if (s !== 0) return false;
  }
  return true;
}

function reserved(size: number, version: number): boolean[][] {
  const r = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const box = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x >= 0 && y >= 0 && x < size && y < size) r[y][x] = true;
  };
  box(0, 0, 9, 9); // top-left finder, separator and format
  box(size - 8, 0, 8, 9); // top-right finder, separator and format
  box(0, size - 8, 9, 8); // bottom-left finder, separator, format and the dark module
  box(6, 0, 1, size); // timing column
  box(0, 6, size, 1); // timing row
  if (version > 1) box(ALIGN_CENTRE[version - 1] - 2, ALIGN_CENTRE[version - 1] - 2, 5, 5);
  return r;
}

const maskAt = (mask: number, x: number, y: number): boolean =>
  [
    (x + y) % 2 === 0,
    y % 2 === 0,
    x % 3 === 0,
    (x + y) % 3 === 0,
    (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    ((x * y) % 2) + ((x * y) % 3) === 0,
    (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ][mask];

/** The text of a symbol, or throws with what is wrong. */
export function decodeQr(m: readonly boolean[][]): string {
  const size = m.length;
  const version = (size - 17) / 4;
  if (!Number.isInteger(version) || version < 1 || version > 6) throw new Error(`size ${size}`);
  // Format bits, first copy, bit 14 first: (8,0..5), (8,7), (8,8), (7,8), (5..0,8).
  const cells: [number, number][] = [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]];
  let format = 0;
  for (const [y, x] of cells.reverse()) format = (format << 1) | (m[y][x] ? 1 : 0);
  // cells were listed bit 0 first as (row, col); reversed so bit 14 is read first.
  const raw = format ^ 0x5412;
  if (raw >>> 13 !== 0) throw new Error('not level M');
  const mask = (raw >>> 10) & 7;
  const fn = reserved(size, version);
  const bits: number[] = [];
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let k = 0; k < size; k++) {
      const y = upward ? size - 1 - k : k;
      for (const x of [col, col - 1]) {
        if (fn[y][x]) continue;
        bits.push((m[y][x] !== maskAt(mask, x, y)) ? 1 : 0);
      }
    }
    upward = !upward;
  }
  const total = DATA[version - 1] + EC[version - 1][0] * EC[version - 1][1];
  const words: number[] = [];
  for (let i = 0; i < total; i++) words.push(bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0));
  const [ec, blocks] = EC[version - 1];
  const per = DATA[version - 1] / blocks;
  const data: number[] = [];
  for (let b = 0; b < blocks; b++) {
    const codeword: number[] = [];
    for (let i = 0; i < per; i++) codeword.push(words[i * blocks + b]);
    const dataPart = [...codeword];
    for (let i = 0; i < ec; i++) codeword.push(words[per * blocks + i * blocks + b]);
    if (!syndromesZero(codeword, ec)) throw new Error(`block ${b} fails its Reed-Solomon check`);
    data.push(...dataPart);
  }
  const stream = data.flatMap((w) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (w >>> i) & 1));
  const read = (at: number, n: number) => stream.slice(at, at + n).reduce((a, b) => (a << 1) | b, 0);
  if (read(0, 4) !== 0b0100) throw new Error('not byte mode');
  const count = read(4, 8);
  const bytes = new Uint8Array(count);
  for (let i = 0; i < count; i++) bytes[i] = read(12 + i * 8, 8);
  return new TextDecoder().decode(bytes);
}
