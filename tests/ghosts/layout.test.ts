import { describe, expect, it } from 'vitest';
import { SOUND_CLASSES, type Urgency } from '../../src/events';
import { CENTRE_DEG } from '../../src/haptics/constants';
import { CENTRE_ZONE_DEG, CLASS_NAMES } from '../../src/ghosts/constants';
import { fieldPaddingX, ghostBasePx, ghostBlock, laneEdges, layoutGhost, layoutGhosts } from '../../src/ghosts/layout';
import { SHAPES } from '../../src/ghosts/shapes';
import { at, ghostInput } from './helpers/inputs';

const FIELD = { width: 600, height: 400 };

describe('layoutGhost: lanes and bearing (ghost-axis R2)', () => {
  it('maps the bearing inside its lane: width 600 has half 210 and third 70', () => {
    const xs = [-90, -45, -30, -15.5, -15, 0, 15, 45, 90].map((b) => layoutGhost(at(b), FIELD).x);
    [90, 174, 202, 229.0667, 230, 300, 370, 426, 510].forEach((want, i) => expect(xs[i]).toBeCloseTo(want, 3));
  });

  it('clamps bearings beyond 90 degrees to the outer edge of the lane', () => {
    expect([91, 180, -91, -180].map((b) => layoutGhost(at(b), FIELD).x)).toEqual([510, 510, 90, 90]);
  });

  it('puts a confident left alert at -30 degrees in the left lane, at 390 and 1440 px', () => {
    for (const width of [390, 1440]) {
      const l = layoutGhost(at(-30, { class: 'alarm', label: 'Smoke detector, smoke alarm' }), { width, height: 480 });
      const { left } = laneEdges(width);
      expect(l.side).toBe('left');
      expect(l.x).toBeLessThanOrEqual(left);
      expect(l.x).toBeGreaterThanOrEqual(fieldPaddingX(width));
    }
  });

  it('gives the lane edges the dividers use', () => {
    expect(laneEdges(600)).toEqual({ left: 230, right: 370 });
    // Under 600 px the padding scales down (station-polish R9): 48 px at 200 px, so the inner half is 52.
    expect(laneEdges(200).left).toBeCloseTo(100 - 52 / 3, 10);
    expect(laneEdges(200).right).toBeCloseTo(100 + 52 / 3, 10);
  });

  it('keeps CENTRE_ZONE_DEG equal to the centre zone of sideOf', () => {
    expect(CENTRE_ZONE_DEG).toBe(CENTRE_DEG);
    expect(CENTRE_ZONE_DEG).toBe(15);
  });

  it('keeps the (scaled) padding on a 200 px field', () => {
    expect(layoutGhost(at(-90), { width: 200, height: 400 }).x).toBe(48);
    expect(layoutGhost(at(90), { width: 200, height: 400 }).x).toBe(152);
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

  it('keeps x linear inside the centre lane: -10 degrees is Centre and slightly left', () => {
    const l = layoutGhost(at(-10), FIELD);
    expect(l.sideText).toBe('Centre');
    expect(l.x).toBeLessThan(300);
    expect(l.x).toBeCloseTo(300 - (10 / 15) * 70, 10);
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
    // Low reaches the new base limit of 120 px (fast-hero R4); an urgent box stops at 144, what the lane padding holds.
    expect([low.boxPx, medium.boxPx, high.boxPx]).toEqual([120, 120 * 1.2, 144]);
  });

  it('builds the caption from the class name with middle dots, never from the YAMNet label', () => {
    expect(layoutGhost(at(-60, { label: 'Knock', urgency: 'high' }), FIELD).labelText).toBe('Knock · Left · Urgent');
    expect(layoutGhost(ghostInput({ class: 'baby', label: 'Crying, sobbing', urgency: 'high', bearingDeg: null, bearingSource: 'none' }, 0.9), FIELD).labelText).toBe('Baby · Side unknown · Urgent');
    expect(layoutGhost(at(-30, { class: 'alarm', label: 'Smoke detector, smoke alarm', urgency: 'high' }), FIELD).labelText).toBe('Alarm · Left · Urgent');
    for (const c of SOUND_CLASSES) {
      const l = layoutGhost(at(0, { class: c, label: 'Some raw AudioSet name', urgency: 'low' }), FIELD);
      expect(l.labelText).toBe(`${CLASS_NAMES[c]} · Centre · Low`);
      expect(l.captionLines.join(' ')).not.toContain('raw AudioSet');
    }
    expect(['Knock', 'Doorbell', 'Alarm', 'Baby', 'Vehicle', 'Voice', 'Other']).toEqual(SOUND_CLASSES.map((c) => CLASS_NAMES[c]));
  });

  it('does not depend on the event label', () => {
    expect(layoutGhost(at(20, { label: 'One name' }), FIELD)).toEqual(layoutGhost(at(20, { label: 'Another name' }), FIELD));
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
    const classes = ['knock', 'doorbell', 'alarm', 'baby'] as const;
    for (let n = 1; n <= 4; n++) {
      const inputs = Array.from({ length: n }, (_, i) => at(-60 + i * 30, { class: classes[i] }));
      const ls = layoutGhosts(inputs, H360);
      expect(ls).toHaveLength(n);
      ls.forEach((l, i) => expect(l.labelText.startsWith(`${CLASS_NAMES[classes[i]]} `)).toBe(true));
      for (let i = 1; i < n; i++) expect(ls[i].y).toBeGreaterThan(ls[i - 1].y);
    }
  });

  it('drops the oldest beyond four', () => {
    const classes = ['knock', 'doorbell', 'alarm', 'baby', 'vehicle', 'voice'] as const;
    for (const n of [5, 6]) {
      const inputs = Array.from({ length: n }, (_, i) => at(0, { class: classes[i] }));
      const ls = layoutGhosts(inputs, H360);
      expect(ls.map((l) => l.labelText.split(' ')[0])).toEqual(['Knock', 'Doorbell', 'Alarm', 'Baby']);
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
    expect(one.boxPx).toBe(120);
    expect(ghostBlock(one).bottom - ghostBlock(one).top).toBe(142);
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
  // Wide fields (600 px and more) wrap one line at the separators; the narrow fields are in caption-lane.test.ts.
  const mono = (s: string) => s.length * 14;
  const wide = (s: string) => s.length * 30;
  const H360 = { width: 390, height: 360 };
  const long = (urgency: Urgency) => at(0, { class: 'vehicle', urgency });

  it('gives every layout its caption lines: one line without a measure', () => {
    const [l] = layoutGhosts([long('medium')], H360);
    expect(l.captionLines).toEqual([l.labelText]);
    expect(layoutGhost(long('medium'), H360).captionLines).toEqual([l.labelText]);
  });

  it('wraps a caption wider than the field minus 16 px, with the measure given', () => {
    // "Vehicle · Centre · Medium" is 25 characters = 750 px at 30 px a character; the line is 600 - 16 = 584 px.
    expect(layoutGhosts([long('medium')], { width: 600, height: 360 }, mono)[0].captionLines).toHaveLength(1);
    const [l] = layoutGhosts([long('medium')], { width: 600, height: 360 }, wide);
    expect(l.captionLines).toEqual(['Vehicle · Centre', 'Medium']);
    for (const line of l.captionLines) expect(wide(line)).toBeLessThanOrEqual(600 - 16);
  });

  it('makes room for the extra lines: the block grows by a line, the base box shrinks, the base stays in 32 to 120', () => {
    const one = layoutGhosts([long('high')], { width: 600, height: 360 }, mono)[0];
    const two = layoutGhosts([long('high')], { width: 600, height: 360 }, wide)[0];
    expect(two.captionLines).toHaveLength(2);
    expect(ghostBlock(two).bottom - labelTopOf(two)).toBe(32);
    expect(ghostBlock(one).bottom - labelTopOf(one)).toBe(16);
    expect(ghostBasePx(360, 1, 2)).toBe(120);
    expect(ghostBasePx(360, 3, 2)).toBe(Math.max(32, Math.floor((104 - 36 - 16) / 2)));
    expect(ghostBasePx(360, 4, 3)).toBe(32);
    expect(ghostBasePx(1000, 1, 3)).toBe(120);
  });

  it('keeps wrapped blocks apart and between the margins while the slot holds them', () => {
    const urgencies: Urgency[] = ['low', 'medium', 'high'];
    for (const width of [220, 300, 390]) {
      for (const height of [360, 448, 600]) {
        for (let n = 1; n <= 4; n++) {
          for (const u of urgencies) {
            const inputs = Array.from({ length: n }, (_, i) => at(-60 + i * 40, { class: i % 2 ? 'knock' : 'vehicle', urgency: u }));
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
    expect(ghostBasePx(360, 1)).toBe(120);
    expect(ghostBasePx(480, 1)).toBe(120);
    expect(ghostBasePx(480, 2)).toBe(90);
    expect(ghostBasePx(200, 4)).toBe(32);
    expect(ghostBasePx(408, 4)).toBe(32);
    expect(ghostBasePx(600, 2)).toBe(120);
  });

  it('gives four ghosts in a 360 px field boxes of 32, 38.4 and 42 by urgency (urgent capped by its slot)', () => {
    const ls = layoutGhosts([at(0, { urgency: 'low' }), at(0, { urgency: 'medium' }), at(0, { urgency: 'high' }), at(0, { urgency: 'low' })], { width: 390, height: 360 });
    expect(ls.map((l) => l.boxPx)).toEqual([32, 38.4, 42, 32]);
  });
});

describe('bigger ghosts (fast-hero R4)', () => {
  it('raises the base box limit to 120 px and reaches it in a tall field with one row', async () => {
    const { GHOST_BOX_MAX_PX } = await import('../../src/ghosts/constants');
    expect(GHOST_BOX_MAX_PX).toBe(120);
    expect(ghostBasePx(400, 1)).toBe(120);
    expect(ghostBasePx(2000, 1)).toBe(120);
  });

  it('sizes the demo at the hero canvas (760 x 590, three rows): the medium boxes are at least 80 px, the urgent one at least 140 px', () => {
    // The demo's order, newest first: the baby cry (urgent), the doorbell and the knock (medium).
    const ls = layoutGhosts([at(0, { class: 'baby', urgency: 'high' }), at(60, { class: 'doorbell', urgency: 'medium' }), at(-60, { class: 'knock', urgency: 'medium' })], { width: 760, height: 590 });
    expect(ls[0].boxPx).toBeGreaterThanOrEqual(140);
    expect(ls[1].boxPx).toBeGreaterThanOrEqual(80);
    expect(ls[2].boxPx).toBeGreaterThanOrEqual(80);
  });

  it('keeps the same sizes on a 560 px canvas for the medium boxes (at least 80 px)', () => {
    const ls = layoutGhosts([at(0, { urgency: 'medium' }), at(0, { urgency: 'medium' }), at(0, { urgency: 'medium' })], { width: 720, height: 560 });
    for (const l of ls) expect(l.boxPx).toBeGreaterThanOrEqual(80);
  });

  it('never makes a box wider than its room to the field edge holds: at most 2 * (distance to the edge - glow), and it grows with urgency', () => {
    // On a narrow field a side ghost sits mid-lane (narrowX), so its room is its distance to the nearer field edge.
    for (const height of [400, 720, 2000]) {
      const [low, medium, high] = (['low', 'medium', 'high'] as const).map((u) => layoutGhost(at(-90, { urgency: u }), { width: 390, height }));
      expect(high.boxPx).toBeLessThanOrEqual(2 * (Math.min(high.x, 390 - high.x) - 18) + 1e-9);
      expect(medium.boxPx).toBeLessThanOrEqual(2 * (Math.min(medium.x, 390 - medium.x) - 18) + 1e-9);
      expect(high.boxPx).toBeGreaterThanOrEqual(100);
      expect(low.boxPx).toBeLessThanOrEqual(120);
      expect(low.boxPx).toBeLessThanOrEqual(medium.boxPx);
      expect(medium.boxPx).toBeLessThanOrEqual(high.boxPx);
      // Whole inside the field: half the box and the glow fit in the padding.
      expect(low.x - low.boxPx / 2 - low.glowBlur).toBeGreaterThanOrEqual(0);
      expect(high.x - high.boxPx / 2 - high.glowBlur).toBeGreaterThanOrEqual(0);
    }
    // A wide field keeps the old limit: 144 px urgent.
    expect(layoutGhost(at(-90, { urgency: 'high' }), { width: 1440, height: 2000 }).boxPx).toBeLessThanOrEqual(144);
  });
});
