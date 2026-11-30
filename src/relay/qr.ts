// A QR Code encoder (phone-band R6), no library: ISO/IEC 18004 byte mode, error correction level M, versions 1
// to 6 (up to 106 bytes, enough for the phone page URL). Pure and deterministic. Layout after Project Nayuki's
// reference design: function patterns, zigzag data placement, the lowest-penalty mask of the eight.

/** A QR symbol: `modules[y][x]` is true for a dark module. */
export interface Qr {
  version: number;
  size: number;
  mask: number;
  modules: boolean[][];
}

/** Level M per version 1 to 6: error-correction codewords per block, blocks, and data codewords in all. */
export const LEVEL_M: readonly { ecPerBlock: number; blocks: number; dataCodewords: number }[] = Object.freeze([
  { ecPerBlock: 10, blocks: 1, dataCodewords: 16 },
  { ecPerBlock: 16, blocks: 1, dataCodewords: 28 },
  { ecPerBlock: 26, blocks: 1, dataCodewords: 44 },
  { ecPerBlock: 18, blocks: 2, dataCodewords: 64 },
  { ecPerBlock: 24, blocks: 2, dataCodewords: 86 },
  { ecPerBlock: 16, blocks: 4, dataCodewords: 108 },
]);

/** Bytes each version holds in byte mode at level M: 14, 26, 42, 62, 84, 106. */
export const BYTE_CAPACITY: readonly number[] = Object.freeze(LEVEL_M.map((v) => v.dataCodewords - 2));

/** Centre coordinates of the alignment patterns, by version. */
const ALIGN: readonly (readonly number[])[] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34]];
/** Format bits of level M (the two-bit indicator 00). */
const M_BITS = 0;

/** Multiplies in GF(2^8) with the QR polynomial 0x11D. */
export function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

/** The Reed-Solomon generator of `degree`, without its leading 1, highest power first. */
export function rsGenerator(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

/** The error-correction codewords of `data` for a generator. */
export function rsRemainder(data: readonly number[], generator: readonly number[]): number[] {
  const result = generator.map(() => 0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    generator.forEach((coef, i) => (result[i] ^= gfMultiply(coef, factor)));
  }
  return result;
}

/** The 15 format bits for level M and `mask`, with the BCH code and the 0x5412 mask. */
export function formatBits(mask: number): number {
  const data = (M_BITS << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | (rem & 0x3ff)) ^ 0x5412;
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** The data and error-correction codewords of `bytes` in `version`, interleaved by block. */
function codewords(bytes: Uint8Array, version: number): number[] {
  const { ecPerBlock, blocks, dataCodewords } = LEVEL_M[version - 1];
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, 8);
  for (const b of bytes) put(b, 8);
  const capacity = dataCodewords * 8;
  put(0, Math.min(4, capacity - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < dataCodewords; pad ^= 0xec ^ 0x11) data.push(pad);

  const per = dataCodewords / blocks;
  const gen = rsGenerator(ecPerBlock);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < blocks; b++) {
    const block = data.slice(b * per, (b + 1) * per);
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, gen));
  }
  const out: number[] = [];
  for (let i = 0; i < per; i++) for (const block of dataBlocks) out.push(block[i]);
  for (let i = 0; i < ecPerBlock; i++) for (const block of ecBlocks) out.push(block[i]);
  return out;
}

/** Penalty of a masked symbol (the four rules: runs, 2x2 blocks, finder-like patterns, dark balance). */
export function penalty(m: readonly boolean[][]): number {
  const n = m.length;
  let score = 0;
  const lines: boolean[][] = [];
  for (let i = 0; i < n; i++) {
    lines.push(m[i]);
    lines.push(m.map((row) => row[i]));
  }
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    // Finder-like 1:1:3:1:1 with 4 light modules on one side (light outside the symbol counts).
    const at = (i: number) => i >= 0 && i < n && line[i];
    for (let i = -4; i < n; i++) {
      const core = at(i + 4) && !at(i + 5) && at(i + 6) && at(i + 7) && at(i + 8) && !at(i + 9) && at(i + 10);
      if (!core) continue;
      const lightBefore = !at(i) && !at(i + 1) && !at(i + 2) && !at(i + 3);
      const lightAfter = !at(i + 11) && !at(i + 12) && !at(i + 13) && !at(i + 14);
      if (lightBefore || lightAfter) score += 40;
    }
  }
  for (let y = 0; y < n - 1; y++) {
    for (let x = 0; x < n - 1; x++) {
      const c = m[y][x];
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3;
    }
  }
  let dark = 0;
  for (const row of m) for (const c of row) if (c) dark++;
  const total = n * n;
  score += 10 * Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1);
  return score;
}

/** Builds the symbol of `bytes` in `version` with `mask`, or with the lowest-penalty mask when `mask` is left out. */
function build(bytes: Uint8Array, version: number, forcedMask?: number): Qr {
  const size = 17 + 4 * version;
  const modules: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const align = ALIGN[version - 1];
  for (const ax of align) {
    for (const ay of align) {
      if ((ax === 6 && ay === 6) || (ax === 6 && ay === size - 7) || (ax === size - 7 && ay === 6)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const drawFormat = (mask: number) => {
    const bits = formatBits(mask);
    const bit = (i: number) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0);

  const data = codewords(bytes, version);
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (isFunction[y][x]) continue;
        modules[y][x] = i < data.length * 8 && ((data[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
    }
  }

  const applied = (mask: number): boolean[][] => {
    const out = modules.map((row, y) => row.map((c, x) => (isFunction[y][x] ? c : c !== MASKS[mask](x, y))));
    const saved = modules.map((row) => [...row]);
    for (let y = 0; y < size; y++) modules[y] = out[y];
    drawFormat(mask);
    const result = modules.map((row) => [...row]);
    for (let y = 0; y < size; y++) modules[y] = saved[y];
    return result;
  };
  let best = forcedMask ?? 0;
  let bestModules = applied(best);
  if (forcedMask === undefined) {
    let bestScore = penalty(bestModules);
    for (let mask = 1; mask < 8; mask++) {
      const candidate = applied(mask);
      const score = penalty(candidate);
      if (score < bestScore) {
        best = mask;
        bestModules = candidate;
        bestScore = score;
      }
    }
  }
  return { version, size, mask: best, modules: bestModules };
}

/**
 * The QR Code of `text` (its UTF-8 bytes) in the smallest version 1 to 6 that holds it at level M, or null when it
 * is over 106 bytes. `mask` forces one of the eight masks (tests). Never throws.
 */
export function encodeQr(text: string, mask?: number): Qr | null {
  try {
    const bytes = new TextEncoder().encode(String(text));
    const v = BYTE_CAPACITY.findIndex((c) => bytes.length <= c);
    if (v < 0) return null;
    return build(bytes, v + 1, mask !== undefined && Number.isInteger(mask) && mask >= 0 && mask < 8 ? mask : undefined);
  } catch {
    return null;
  }
}

/**
 * One SVG of the symbol: a quiet zone of 4 modules, a background rectangle and one path of the dark modules,
 * crisp edges, hidden from the accessibility tree. Colours are CSS values (`var(--bb-qr-bg)` by default), never
 * hard-coded. The caller wraps it in an element with `role="img"` and the label.
 */
export function qrToSvg(qr: Qr, options: { dark?: string; light?: string } = {}): string {
  const dark = options.dark ?? 'var(--bb-qr-fg)';
  const light = options.light ?? 'var(--bb-qr-bg)';
  const n = qr.size + 8;
  let d = '';
  qr.modules.forEach((row, y) => row.forEach((c, x) => c && (d += `M${x + 4} ${y + 4}h1v1h-1z`)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><rect width="${n}" height="${n}" style="fill:${light}"/><path d="${d}" style="fill:${dark}"/></svg>`;
}
