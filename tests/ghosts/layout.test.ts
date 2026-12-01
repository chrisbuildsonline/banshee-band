import { describe, expect, it } from 'vitest';
import { SOUND_CLASSES, type Urgency } from '../../src/events';
import { ghostBasePx, ghostBlock, layoutGhost, layoutGhosts } from '../../src/ghosts/layout';
import { SHAPES } from '../../src/ghosts/shapes';
import { at, ghostInput } from './helpers/inputs';

const FIELD = { width: 600, height: 400 };

describe('layoutGhost: bearing and position (R3)', () => {
  it('maps -90, -45, 0, 45, 90 linearly inside the 90 px padding', () => {
    expect([-90, -45, 0, 45, 90].map((b) => layoutGhost(at(b), FIELD).x)).toEqual([90, 195, 300, 405, 510]);
  });

  it('clamps bearings beyond 90 degrees to the nearer edge', () => {
    expect([91, 180, -91, -180].map((b) => layoutGhost(at(b), FIELD).x)).toEqual([510, 510, 90, 90]);
  });

  it('keeps the padding on a 200 px field', () => {
    expect(layoutGhost(at(-90), { width: 200, height: 400 }).x).toBe(90);
    expect(layoutGhost(at(90), { width: 200, height: 400 }).x).toBe(110);
  });

  it('puts an uncertain ghost at the centre whatever the bearing says', () => {
    const cases = [
      ghostInput({ bearingSource: 'loudness', bearingDeg: -60 }, 0.39),
      ghostInput({ bearingSource: 'loudness', bearingDeg: 5 }, 1),
      ghostInput({ bearingSource: 'none', bearingDeg: null }, 1),
      at(-60, {}, 0),
      at(-60, {}, 0.5),
      at(-60, {}, 0.79),
      at(-60, {}, Number.NaN),
      at(-60, {}, -0.1),
      at(-60, {}, 1.1),
    ];
    for (const input of cases) {
      const l = layoutGhost(input, FIELD);
      expect(l.x).toBe(300);
      expect(l.uncertain).toBe(true);
      expect(l.side).toBe('unknown');
      expect(l.sideText).toBe('Side unknown');
    }
  });

  it('treats a bearing confidence of 0.8 as certain', () => {
    const l = layoutGhost(at(-60, {}, 0.8), FIELD);
    expect(l.uncertain).toBe(false);
    expect(l.side).toBe('left');
    expect(l.x).toBeLessThan(300);
  });

  it('names the side: Left, Centre, Right, Side unknown', () => {
    expect(layoutGhost(at(-60), FIELD).sideText).toBe('Left');
    expect(layoutGhost(at(0), FIELD).sideText).toBe('Centre');
    expect(layoutGhost(at(60), FIELD).sideText).toBe('Right');
    expect(layoutGhost(at(60, {}, 0.5), FIELD).sideText).toBe('Side unknown');
  });

  it('keeps x linear inside the centre zone: -10 degrees is Centre and slightly left', () => {
    const l = layoutGhost(at(-10), FIELD);
    expect(l.sideText).toBe('Centre');
    expect(l.x).toBeLessThan(300);
    expect(l.x).toBeCloseTo(300 - (10 / 90) * 210, 10);
  });
});

describe('layoutGhost: urgency and text (R4)', () => {
  it('maps the urgency table', () => {
    const low = layoutGhost(at(0, { urgency: 'low' }), FIELD);
    const medium = layoutGhost(at(0, { urgency: 'medium' }), FIELD);
    const high = layoutGhost(at(0, { urgency: 'high' }), FIELD);
    expect([low.scale, low.outlineWidth, low.glowBlur, low.glowToken, low.urgencyWord]).toEqual([1, 1.5, 4, '--bb-ghost-glow-1', 'Low']);
    expect([medium.scale, medium.outlineWidth, medium.glowBlur, medium.glowToken, medium.urgencyWord]).toEqual([1.2, 2.5, 8, '--bb-ghost-glow-2', 'Medium']);
    expect([high.scale, high.outlineWidth, high.glowBlur, high.glowToken, high.urgencyWord]).toEqual([2, 3.5, 18, '--bb-urgent-glow', 'Urgent']);
    // Urgent is twice the low size where the slot has room (fix round 1).
    expect([low.boxPx, medium.boxPx, high.boxPx]).toEqual([72, 72 * 1.2, 144]);
  });

  it('builds the label text with middle dots', () => {
    expect(layoutGhost(at(-60, { label: 'Knock', urgency: 'high' }), FIELD).labelText).toBe('Knock · Left · Urgent');
    expect(layoutGhost(ghostInput({ class: 'baby', label: 'Baby crying', urgency: 'high', bearingDeg: null, bearingSource: 'none' }, 0.9), FIELD).labelText).toBe('Baby crying · Side unknown · Urgent');
  });

  it('takes the shape from the class', () => {
    for (const c of SOUND_CLASSES) expect(layoutGhost(at(0, { class: c }), FIELD).shape).toBe(SHAPES[c]);
  });

  it('gives equal results for the same input and does not modify it', () => {
    const input = at(30, { urgency: 'medium' }, 0.9);
    const copy = structuredClone(input);
    expect(layoutGhost(input, FIELD)).toEqual(layoutGhost(input, FIELD));
    expect(input).toEqual(copy);
  });

  it('does not depend on confidence, loudness, id or time', () => {
    const a = layoutGhost(at(30, { confidence: 0.1, loudnessDb: -60, id: 'a', t: 1 }), FIELD);
    const b = layoutGhost(at(30, { confidence: 1, loudnessDb: 0, id: 'b', t: 99999 }), FIELD);
    expect(a).toEqual(b);
  });
});

describe('layoutGhosts: rows (R5)', () => {
  const H360 = { width: 600, height: 360 };

  it('gives one to four ghosts rows 0 to n-1 from the top, newest first', () => {
    for (let n = 1; n <= 4; n++) {
      const inputs = Array.from({ length: n }, (_, i) => at(-60 + i * 30, { label: `G${i}` }));
      const ls = layoutGhosts(inputs, H360);
      expect(ls).toHaveLength(n);
      ls.forEach((l, i) => expect(l.labelText.startsWith(`G${i} `)).toBe(true));
      for (let i = 1; i < n; i++) expect(ls[i].y).toBeGreaterThan(ls[i - 1].y);
    }
  });

  it('drops the oldest beyond four', () => {
    for (const n of [5, 6]) {
      const inputs = Array.from({ length: n }, (_, i) => at(0, { label: `G${i}` }));
      const ls = layoutGhosts(inputs, H360);
      expect(ls.map((l) => l.labelText.split(' ')[0])).toEqual(['G0', 'G1', 'G2', 'G3']);
    }
  });

  it('fits every combination of urgencies in its slot, between the margins, at 360, 480 and 720 px', () => {
    const urgencies: Urgency[] = ['low', 'medium', 'high'];
    for (const height of [360, 480, 720]) {
      for (let n = 1; n <= 4; n++) {
        const combos: Urgency[][] = [[]];
        for (let k = 0; k < n; k++) combos.splice(0, combos.length, ...combos.flatMap((c) => urgencies.map((u) => [...c, u])));
        for (const combo of combos) {
          const ls = layoutGhosts(combo.map((u) => at(0, { urgency: u })), { width: 600, height });
          const blocks = ls.map(ghostBlock);
          blocks.forEach((b, i) => {
            expect(b.top).toBeGreaterThanOrEqual(8 - 1e-9);
            expect(b.bottom).toBeLessThanOrEqual(height - 40 + 1e-9);
            if (i > 0) expect(b.top).toBeGreaterThanOrEqual(blocks[i - 1].bottom - 1e-9);
          });
        }
      }
    }
  });

  it('matches the slot arithmetic with literals', () => {
    const one = layoutGhosts([at(0, { urgency: 'low' })], H360)[0];
    expect(one.boxPx).toBe(72);
    expect(ghostBlock(one).bottom - ghostBlock(one).top).toBe(94);
    expect(one.y).toBe(153);

    const fourLow = layoutGhosts([0, 1, 2, 3].map(() => at(0, { urgency: 'low' })), H360);
    expect(fourLow[0].boxPx).toBe(32);
    expect(ghostBlock(fourLow[0]).bottom - ghostBlock(fourLow[0]).top).toBe(54);
    expect(fourLow[0].y).toBe(36);

    const fourHigh = layoutGhosts([0, 1, 2, 3].map(() => at(0, { urgency: 'high' })), H360);
    // Four urgent ghosts in a low field: the box shrinks from twice the base to what the 78 px slot holds.
    expect(fourHigh[0].boxPx).toBe(42);
    expect(ghostBlock(fourHigh[0]).bottom - ghostBlock(fourHigh[0]).top).toBe(78);
    expect(fourHigh[0].y).toBe(29);
    expect(ghostBlock(fourHigh[3]).bottom).toBe(320);

    expect(layoutGhosts([at(0, { urgency: 'high' })], { width: 600, height: 480 })[0].boxPx).toBe(144);
  });

  it('does not modify the input array and keeps x independent of the row', () => {
    const inputs = [at(-60), at(45), at(10)];
    const copy = structuredClone(inputs);
    const ls = layoutGhosts(inputs, H360);
    expect(inputs).toEqual(copy);
    ls.forEach((l, i) => expect(l.x).toBe(layoutGhost(inputs[i], H360).x));
  });
});

describe('layoutGhosts: wrapped captions (listening-station R19.4)', () => {
  const mono = (s: string) => s.length * 7;
  const H360 = { width: 390, height: 360 };
  const long = (urgency: Urgency) => at(0, { label: 'Vehicle horn, car horn, honking', urgency });

  it('gives every layout its caption lines: one line without a measure', () => {
    const [l] = layoutGhosts([long('medium')], H360);
    expect(l.captionLines).toEqual([l.labelText]);
    expect(layoutGhost(long('medium'), H360).captionLines).toEqual([l.labelText]);
  });

  it('wraps a caption wider than the field minus 16 px, with the measure given', () => {
    // "Vehicle horn, car horn, honking · Centre · Medium" is 49 characters = 343 px; the line is 390 - 16 = 374 px.
    expect(layoutGhosts([long('medium')], H360, mono)[0].captionLines).toHaveLength(1);
    const [l] = layoutGhosts([long('medium')], { width: 280, height: 360 }, mono);
    expect(l.captionLines).toEqual(['Vehicle horn, car horn, honking', 'Centre · Medium']);
    for (const line of l.captionLines) expect(mono(line)).toBeLessThanOrEqual(280 - 16);
  });

  it('makes room for the extra lines: the block grows by a line, the base box shrinks, the base stays in 32 to 72', () => {
    const one = layoutGhosts([long('high')], { width: 600, height: 360 }, mono)[0];
    const two = layoutGhosts([long('high')], { width: 280, height: 360 }, mono)[0];
    expect(two.captionLines).toHaveLength(2);
    expect(ghostBlock(two).bottom - labelTopOf(two)).toBe(32);
    expect(ghostBlock(one).bottom - labelTopOf(one)).toBe(16);
    expect(ghostBasePx(360, 1, 2)).toBe(72);
    expect(ghostBasePx(360, 3, 2)).toBe(Math.max(32, Math.floor((104 - 36 - 16) / 2)));
    expect(ghostBasePx(360, 4, 3)).toBe(32);
    expect(ghostBasePx(1000, 1, 3)).toBe(72);
  });

  it('keeps wrapped blocks apart and between the margins while the slot holds them', () => {
    const urgencies: Urgency[] = ['low', 'medium', 'high'];
    for (const width of [220, 300, 390]) {
      for (const height of [360, 448, 600]) {
        for (let n = 1; n <= 4; n++) {
          for (const u of urgencies) {
            const inputs = Array.from({ length: n }, (_, i) => at(-60 + i * 40, { label: i % 2 ? 'Knock' : 'Vehicle horn, car horn, honking', urgency: u }));
            const ls = layoutGhosts(inputs, { width, height }, mono);
            const lines = Math.max(...ls.map((l) => l.captionLines.length));
            const slot = (height - 48) / n;
            if (32 + 36 + (lines - 1) * 16 > slot) continue; // smaller than the smallest ghost can go
            const blocks = ls.map(ghostBlock);
            blocks.forEach((b, i) => {
              expect(b.top).toBeGreaterThanOrEqual(8 - 1e-9);
              expect(b.bottom).toBeLessThanOrEqual(height - 40 + 1e-9);
              if (i > 0) expect(b.top).toBeGreaterThanOrEqual(blocks[i - 1].bottom - 1e-9);
            });
          }
        }
      }
    }
  });
});

/** The top of a layout's first label line. */
const labelTopOf = (l: ReturnType<typeof layoutGhost>) => l.y + l.boxPx / 2 + l.glowBlur + 2;

describe('ghostBasePx (R5.2)', () => {
  it('follows the formula and its clamps', () => {
    expect(ghostBasePx(360, 4)).toBe(32);
    expect(ghostBasePx(360, 3)).toBe(34);
    expect(ghostBasePx(360, 1)).toBe(72);
    expect(ghostBasePx(480, 1)).toBe(72);
    expect(ghostBasePx(480, 2)).toBe(72);
    expect(ghostBasePx(200, 4)).toBe(32);
    expect(ghostBasePx(408, 4)).toBe(32);
    expect(ghostBasePx(600, 2)).toBe(72);
  });

  it('gives four ghosts in a 360 px field boxes of 32, 38.4 and 42 by urgency (urgent capped by its slot)', () => {
    const ls = layoutGhosts([at(0, { urgency: 'low' }), at(0, { urgency: 'medium' }), at(0, { urgency: 'high' }), at(0, { urgency: 'low' })], { width: 390, height: 360 });
    expect(ls.map((l) => l.boxPx)).toEqual([32, 38.4, 42, 32]);
  });
});
