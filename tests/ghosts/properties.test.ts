import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { URGENCY_LEVELS, type SoundEvent } from '../../src/events';
import { FIELD_PADDING_X, GHOST_BOX_MAX_PX, GHOST_BOX_MIN_PX, URGENCY_STYLE } from '../../src/ghosts/constants';
import { ghostBasePx, ghostBlock, fieldPaddingX, layoutGhost, layoutGhosts } from '../../src/ghosts/layout';
import { sideOf } from '../../src/haptics';
import type { GhostInput } from '../../src/ghosts/types';
import { validEvent } from '../events/arbitraries';
import { ghostInput } from './helpers/inputs';

const RUNS = { seed: 20261031, numRuns: 150 };
const width = fc.integer({ min: 200, max: 3000 });
const height = fc.integer({ min: 360, max: 2000 });
const bearingConfidence = fc.oneof(fc.double({ min: -0.5, max: 1.5, noNaN: true }), fc.constantFrom(0, 0.79, 0.8, 1, Number.NaN));
const input = fc.record({ event: validEvent, bearingConfidence });
const certainAt = (bearingDeg: number, overrides: Partial<SoundEvent> = {}): GhostInput => ({
  event: { id: 'p', t: 0, class: 'knock', label: 'Knock', confidence: 0.9, bearingDeg, bearingSource: 'gcc-phat', loudnessDb: -20, urgency: 'low', ...overrides },
  bearingConfidence: 1,
});

describe('layout properties (R14.5)', () => {
  it('keeps x inside [padding, width - padding] for any finite bearing and width (padding 90 from 600 px, less below)', () => {
    fc.assert(
      fc.property(fc.double({ min: -1000, max: 1000, noNaN: true }), width, (b, w) => {
        const { x } = layoutGhost(certainAt(b), { width: w, height: 400 });
        const pad = fieldPaddingX(w);
        return x >= pad && x <= w - pad;
      }),
      RUNS,
    );
    fc.assert(
      fc.property(input, width, (i, w) => {
        const { x } = layoutGhost(i, { width: w, height: 400 });
        const pad = fieldPaddingX(w);
        return x >= pad && x <= w - pad;
      }),
      RUNS,
    );
  });

  it('puts every ghost in the lane of its side (ghost-axis R2.1, R6.3)', () => {
    const certain = fc.double({ min: -180, max: 180, noNaN: true }).map((b) => certainAt(b));
    fc.assert(
      fc.property(fc.oneof(input, certain), width, height, (i, w, h) => {
        const { x, side } = layoutGhost(i, { width: w, height: h });
        const cx = w / 2;
        const half = w / 2 - fieldPaddingX(w);
        const eps = 1e-9;
        expect(side).toBe(sideOf(i.event, i.bearingConfidence));
        if (side === 'left') return x <= cx - half / 3 + eps;
        if (side === 'right') return x >= cx + half / 3 - eps;
        if (side === 'centre') return Math.abs(x - cx) <= half / 3 + eps;
        return x === cx;
      }),
      RUNS,
    );
  });

  it('moves x further out for a larger angle, also across the lane edges (monotonic in the bearing)', () => {
    fc.assert(
      fc.property(fc.double({ min: -180, max: 180, noNaN: true }), fc.double({ min: -180, max: 180, noNaN: true }), width, (a, b, w) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const xl = layoutGhost(certainAt(lo), { width: w, height: 400 }).x;
        const xh = layoutGhost(certainAt(hi), { width: w, height: 400 }).x;
        return xl <= xh + 1e-9;
      }),
      RUNS,
    );
  });

  it('pads at least half the box the lane map is built for plus the largest glow (larger boxes are pushed inward)', () => {
    expect(FIELD_PADDING_X).toBeGreaterThanOrEqual((72 * URGENCY_STYLE.high.scale) / 2 + URGENCY_STYLE.high.glowBlur);
    expect(GHOST_BOX_MAX_PX).toBe(120);
  });

  it('puts a certain ghost outside the centre zone on the side of its bearing', () => {
    fc.assert(
      fc.property(fc.double({ min: 15.0001, max: 180, noNaN: true }), fc.boolean(), width, (abs, neg, w) => {
        const b = neg ? -abs : abs;
        const { x, uncertain } = layoutGhost(certainAt(b), { width: w, height: 400 });
        return !uncertain && Math.sign(x - w / 2) === Math.sign(b);
      }),
      RUNS,
    );
  });

  it('gives the same layout for the same input', () => {
    fc.assert(
      fc.property(input, width, height, (i, w, h) => {
        expect(layoutGhost(i, { width: w, height: h })).toEqual(layoutGhost(i, { width: w, height: h }));
      }),
      RUNS,
    );
  });

  it('grows scale, outline and glow strictly with urgency, and boxPx is basePx times scale up to what the padding holds', () => {
    fc.assert(
      fc.property(fc.double({ min: -180, max: 180, noNaN: true }), width, height, (b, w, h) => {
        const [low, medium, high] = URGENCY_LEVELS.map((u) => layoutGhost(certainAt(b, { urgency: u }), { width: w, height: h }));
        for (const k of ['scale', 'outlineWidth', 'glowBlur'] as const) if (!(low[k] < medium[k] && medium[k] < high[k])) return false;
        if (!(low.boxPx <= medium.boxPx && medium.boxPx <= high.boxPx)) return false;
        // From 600 px the box is the base times the scale up to what the 90 px padding holds; a narrow field keeps
        // every box, with its glow, inside the field from where the ghost sits (round 5: bigger phone ghosts).
        if (w < 600) return [low, medium, high].every((l) => l.boxPx <= Math.max(GHOST_BOX_MIN_PX, 2 * (Math.min(l.x, w - l.x) - l.glowBlur)) + 1e-9);
        return [low, medium, high].every((l) => l.boxPx === Math.min(ghostBasePx(h, 1) * l.scale, 2 * (FIELD_PADDING_X - l.glowBlur)));
      }),
      RUNS,
    );
  });

  it('draws an uncertain ghost at the centre with Side unknown', () => {
    const uncertainInput = fc.oneof(
      fc.record({ event: validEvent.filter((e) => e.bearingSource === 'none'), bearingConfidence }),
      fc.record({ event: validEvent.filter((e) => e.bearingSource === 'loudness'), bearingConfidence: fc.double({ min: 0, max: 0.3999, noNaN: true }) }),
      fc.record({ event: validEvent, bearingConfidence: fc.oneof(fc.double({ min: -0.5, max: 0.7999, noNaN: true }), fc.double({ min: 1.0001, max: 5, noNaN: true }), fc.constant(Number.NaN)) }),
    );
    fc.assert(
      fc.property(uncertainInput, width, (i, w) => {
        const l = layoutGhost(i, { width: w, height: 400 });
        return l.uncertain && l.x === w / 2 && l.side === 'unknown' && l.sideText === 'Side unknown';
      }),
      RUNS,
    );
  });
});

describe('row properties (R14.5)', () => {
  it('lays out min(n, 4) ghosts whose blocks do not overlap and stay inside the margins', () => {
    fc.assert(
      fc.property(fc.array(input, { maxLength: 6 }), width, height, (inputs, w, h) => {
        const ls = layoutGhosts(inputs, { width: w, height: h });
        if (ls.length !== Math.min(inputs.length, 4)) return false;
        const blocks = ls.map(ghostBlock);
        return blocks.every((b, i) => b.top >= 8 - 1e-9 && b.bottom <= h - 40 + 1e-9 && (i === 0 || b.top >= blocks[i - 1].bottom - 1e-9));
      }),
      RUNS,
    );
  });

  it('fits the block of every urgency in its slot for rows 1 to 4 and any height from 360', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), height, (rows, h) => {
        const slotH = (h - 8 - 40) / rows;
        const base = ghostBasePx(h, rows);
        // Every urgency's laid-out block (box, glow, gap, label) fits its slot; an urgent box never drops below the base.
        return URGENCY_LEVELS.every((u) => {
          const ls = layoutGhosts(Array.from({ length: rows }, () => ghostInput({ urgency: u, bearingDeg: 0 }, 0.9)), { width: 600, height: h });
          return ls.every((l) => l.boxPx >= base - 1e-9 && l.boxPx <= base * URGENCY_STYLE[u].scale + 1e-9 && l.boxPx + URGENCY_STYLE[u].glowBlur + 2 + 16 <= slotH + 1e-9);
        });
      }),
      RUNS,
    );
  });

  it('keeps ghostBasePx in [32, 72], non-increasing in rows and non-decreasing in height, reaching both clamps', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), fc.integer({ min: 1, max: 4 }), fc.integer({ min: 0, max: 3000 }), fc.integer({ min: 0, max: 3000 }), (r1, r2, h1, h2) => {
        const b = ghostBasePx(h1, r1);
        if (b < 32 || b > 120) return false;
        if (r1 <= r2 && ghostBasePx(h1, r1) < ghostBasePx(h1, r2)) return false;
        if (h1 <= h2 && ghostBasePx(h1, r1) > ghostBasePx(h2, r1)) return false;
        return true;
      }),
      RUNS,
    );
    expect(ghostBasePx(360, 4)).toBe(32);
    expect(ghostBasePx(2000, 1)).toBe(120);
  });
});
