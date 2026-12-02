import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawField, labelFont, type DrawnGhost, type DrawState, type FieldColours } from '../../src/ghosts/draw';
import { ARC_INSET_PX, FIELD_TOP_PX } from '../../src/ghosts/constants';
import { laneEdges, layoutGhosts } from '../../src/ghosts/layout';
import { at } from './helpers/inputs';

type Snap = { fillStyle?: unknown; strokeStyle?: unknown; font?: unknown; globalAlpha?: unknown; lineWidth?: unknown; lineDash?: unknown[]; textAlign?: unknown };
type Call = { name: string; args: unknown[]; props: Snap };

const COLOURS: FieldColours = {
  fill: '#a00001',
  outline: '#a00002',
  glow: { '--bb-ghost-glow-1': '#a00003', '--bb-ghost-glow-2': '#a00004', '--bb-ghost-glow-3': '#a00005', '--bb-urgent-glow': '#a00006' },
  text: '#a00007',
  muted: '#a00008',
  border: '#a00009',
  surface: '#a0000a',
  urgentFill: '#a0000b',
  urgentOutline: '#a0000c',
  font: 'TestFont, sans-serif',
  driftMs: 6000,
};

/** A canvas context that records every call with the style state at that moment. `measureText` is 7 px a character. */
function recorder() {
  const props: Record<string, unknown> = { globalAlpha: 1, lineDash: [] };
  const calls: Call[] = [];
  const snap = (): Snap => ({ ...props, lineDash: [...(props.lineDash as unknown[])] });
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(_, name: string) {
      if (name === 'measureText') return (text: string) => ({ width: text.length * 7 });
      if (name === 'setLineDash') return (dash: unknown[]) => void (props.lineDash = [...dash]);
      if (name === 'createRadialGradient') {
        return (...args: unknown[]) => {
          calls.push({ name, args, props: snap() });
          return { addColorStop() {} };
        };
      }
      if (name in props) return props[name];
      return (...args: unknown[]) => void calls.push({ name, args, props: snap() });
    },
    set(_, name: string, value) {
      props[name] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

class FakePath2D {
  constructor(readonly d?: string) {}
  rect(): void {}
}

beforeEach(() => vi.stubGlobal('Path2D', FakePath2D));
afterEach(() => vi.unstubAllGlobals());

const empty = (width: number, height: number): DrawState => ({ size: { width, height }, dpr: 1, colours: COLOURS, ghosts: [], now: 0, motion: false, paths: new Map() });

describe('drawField furniture: the axis (ghost-axis R1)', () => {
  const W = 600;
  const H = 400;
  const run = () => {
    const r = recorder();
    drawField(r.ctx, empty(W, H));
    return r.calls;
  };

  it('writes Left, Centre and Right under the axis in the muted colour and the label font, and never L or R', () => {
    const texts = run().filter((c) => c.name === 'fillText');
    expect(texts.map((c) => c.args[0]).sort()).toEqual(['Centre', 'Left', 'Right']);
    for (const c of texts) {
      expect(c.props.fillStyle).toBe(COLOURS.muted);
      expect(c.props.font).toBe(labelFont(COLOURS.font));
      const [, x, y] = c.args as [string, number, number];
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(W);
      // Under the axis, inside the 40 px bottom margin.
      expect(y).toBeGreaterThan(H - 40);
      expect(y).toBeLessThan(H);
    }
    const by = (word: string) => texts.find((c) => c.args[0] === word)!;
    expect(by('Left').props.textAlign).toBe('left');
    expect(by('Left').args[1]).toBe(ARC_INSET_PX);
    expect(by('Right').props.textAlign).toBe('right');
    expect(by('Right').args[1]).toBe(W - ARC_INSET_PX);
    expect(by('Centre').props.textAlign).toBe('center');
    expect(by('Centre').args[1]).toBe(W / 2);
    expect(texts.some((c) => c.args[0] === 'L' || c.args[0] === 'R')).toBe(false);
  });

  it('strokes a straight axis line in the border colour near the bottom', () => {
    const lines = run().filter((c) => c.name === 'lineTo');
    const axis = lines.find((c) => c.args[1] === H - 28 && c.args[0] === W - ARC_INSET_PX);
    expect(axis).toBeDefined();
    expect(axis!.props.strokeStyle).toBe(COLOURS.border);
    expect(axis!.props.lineWidth).toBe(2);
    expect(axis!.props.lineDash).toEqual([]);
  });

  it('strokes two faint dashed dividers at the lane edges, from the top margin to the axis', () => {
    const calls = run();
    const { left, right } = laneEdges(W);
    for (const x of [left, right]) {
      const i = calls.findIndex((c) => c.name === 'moveTo' && c.args[0] === x && c.args[1] === FIELD_TOP_PX);
      expect(i, `divider at ${x}`).toBeGreaterThanOrEqual(0);
      const to = calls[i + 1];
      expect(to.name).toBe('lineTo');
      expect(to.args).toEqual([x, H - 28]);
      expect(to.props.strokeStyle).toBe(COLOURS.border);
      expect(to.props.lineWidth).toBe(1);
      expect((to.props.lineDash as number[]).length).toBeGreaterThan(0);
      expect(Number(to.props.globalAlpha)).toBeGreaterThan(0);
      expect(Number(to.props.globalAlpha)).toBeLessThanOrEqual(0.5);
    }
  });

  it('draws no listener mark and no semicircle arc', () => {
    expect(run().filter((c) => c.name === 'arc')).toEqual([]);
  });

  it('keeps every word inside a 200 px field', () => {
    const r = recorder();
    drawField(r.ctx, empty(200, 360));
    for (const c of r.calls.filter((k) => k.name === 'fillText')) {
      expect(Number(c.args[1])).toBeGreaterThanOrEqual(0);
      expect(Number(c.args[1])).toBeLessThanOrEqual(200);
    }
  });
});

describe('drawField captions of a narrow field (station-polish R9.4)', () => {
  it('draws each caption line in the layout font, centred inside the ghost lane', () => {
    const size = { width: 390, height: 460 };
    const measure = (s: string) => s.length * 7;
    const layouts = layoutGhosts([at(-80, { class: 'knock', urgency: 'medium' }), at(0, { class: 'voice', urgency: 'low' }), at(80, { class: 'baby', urgency: 'high' })], size, measure);
    const ghosts: DrawnGhost[] = layouts.map((layout, i) => ({ layout, shownAt: 0, expiresAt: Infinity, seq: i, bodyAlpha: 1, latest: i === 0, urgency: 'medium' }));
    const r = recorder();
    drawField(r.ctx, { size, dpr: 1, colours: COLOURS, ghosts, now: 0, motion: false, paths: new Map() });
    // Every fillText is a caption line or one of the three axis words (a wrapped caption line may itself read
    // "Centre", so the axis words are counted, not filtered out by text).
    const texts = r.calls.filter((c) => c.name === 'fillText');
    expect(texts.length).toBe(3 + layouts.reduce((n, l) => n + l.captionLines.length, 0));
    for (const l of layouts) {
      for (const line of l.captionLines) {
        const w = line.length * 7;
        const inside = texts.some((c) => {
          const x = Number(c.args[1]);
          return c.args[0] === line && c.props.font === labelFont(COLOURS.font, l.captionFontPx) && x - w / 2 >= l.captionLeft - 1e-6 && x + w / 2 <= l.captionRight + 1e-6;
        });
        expect(inside, `${line} at ${l.captionFontPx}px, inside its lane`).toBe(true);
      }
    }
  });
});

describe('drawField rings and halo stay inside the canvas (ghost-axis R3)', () => {
  it('clamps the rings and the halo of four urgent ghosts in a low field, and the clamp is needed', () => {
    const size = { width: 390, height: 360 };
    const layouts = layoutGhosts([0, 1, 2, 3].map((i) => at(-60 + i * 40, { urgency: 'high' })), size);
    const ghosts: DrawnGhost[] = layouts.map((layout, i) => ({ layout, shownAt: 0, expiresAt: Infinity, seq: i, bodyAlpha: 1, latest: i === 0, urgency: 'high' }));
    const r = recorder();
    drawField(r.ctx, { size, dpr: 1, colours: COLOURS, ghosts, now: 300, motion: true, paths: new Map(), atmosphere: { tSec: 1, seed: 1, flash: 0, exclude: [] } });

    // Motes are at most 3 px; everything larger drawn with `arc` is a ring or a halo.
    const arcs = r.calls.filter((c) => c.name === 'arc' && Number(c.args[2]) > 3.5).map((c) => c.args as number[]);
    expect(arcs.length).toBeGreaterThanOrEqual(8);
    for (const [x, y, radius] of arcs) {
      expect(x - radius).toBeGreaterThanOrEqual(0);
      expect(x + radius).toBeLessThanOrEqual(size.width);
      expect(y - radius).toBeGreaterThanOrEqual(0);
      expect(y + radius).toBeLessThanOrEqual(size.height);
    }
    for (const c of r.calls.filter((k) => k.name === 'createRadialGradient')) {
      const [x, y, inner, , , outer] = c.args as number[];
      if (inner === 0) continue; // the fog starts at 0: a large blob across the field, not a halo
      expect(x - outer).toBeGreaterThanOrEqual(0);
      expect(x + outer).toBeLessThanOrEqual(size.width);
      expect(y - outer).toBeGreaterThanOrEqual(0);
      expect(y + outer).toBeLessThanOrEqual(size.height);
    }
    // Without the clamp the top ghost's halo (radius about its box) would cross the top edge.
    expect(layouts[0].y).toBeLessThan(layouts[0].boxPx * 0.85);
  });
});
