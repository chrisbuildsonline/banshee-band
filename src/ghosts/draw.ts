import type { Urgency } from '../events';
import { fogAt, particlesAt, PARTICLE_FLASH_ALPHA, type Rect } from './atmosphere';
import { ARC_INSET_PX, AXIS_WORD_GAP_PX, AXIS_Y_FROM_BOTTOM_PX, CAPTION_FONT_PX, DIVIDER_ALPHA, DIVIDER_DASH, DRIFT_PX, FADE_MS, FIELD_TOP_PX, LABEL_CHIP_PAD_X, LABEL_HEIGHT_PX } from './constants';
import { captionCentreX, labelTop, laneEdges } from './layout';
import { sideDrift } from './drift';
import { clampRingRadius, ringsFor } from './ripple';
import { dashFor, pathLength, shapeParts } from './outline';
import { SHAPE_BOX } from './shapes';
import type { FieldSize, GhostLayout } from './types';

/** Colours, font and drift period read from the design tokens. */
export interface FieldColours {
  fill: string;
  outline: string;
  /** Glow colour by token name (`--bb-ghost-glow-1` ...). */
  glow: Readonly<Record<string, string>>;
  text: string;
  muted: string;
  border: string;
  /** Card surface: the chip behind each label while the atmosphere is drawn. */
  surface: string;
  /** Body and outline of an urgent ghost (the urgent family); its glow comes from `glow`. */
  urgentFill: string;
  urgentOutline: string;
  font: string;
  /** Drift period in ms; 0 means no drift. */
  driftMs: number;
}

/** One ghost to draw: its layout and its life. */
export interface DrawnGhost {
  layout: GhostLayout;
  shownAt: number;
  expiresAt: number;
  seq: number;
  /** Alpha of the body, glow and outline (trail dimming); the label ignores it. Default 1. */
  bodyAlpha?: number;
  /** The newest ghost of the field (an urgent latest ghost pulses). Default false. */
  latest?: boolean;
  /** Urgency of the sound, for the ripple rings. Default low. */
  urgency?: Urgency;
}

/**
 * The atmosphere under the ghosts (ghost-first R9): fog, motes and ripple rings, all clipped out of `exclude`
 * (the label rectangles and the empty-field overlay), so nothing moves behind text. Decorative only.
 */
export interface Atmosphere {
  /** Seconds on the atmosphere clock (fog and mote positions). */
  tSec: number;
  /** Seed of the motes. */
  seed: number;
  /** 0 to 1: how much the motes brighten now (the loudness of the latest sounds, fading). */
  flash: number;
  /** Rectangles to keep clear, field px. */
  exclude: readonly Rect[];
}

/** Everything `drawField` needs. The path cache belongs to the field. */
export interface DrawState {
  size: FieldSize;
  dpr: number;
  colours: FieldColours;
  ghosts: readonly DrawnGhost[];
  now: number;
  motion: boolean;
  paths: Map<string, Path2D>;
  /** Fog, motes and rings; left out, the field draws as before. */
  atmosphere?: Atmosphere;
}

/** Shading offset inside the body, in 24-unit box units: a thin crescent of outline colour along the lower edge. */
const SHADE_OFFSET = { x: -0.7, y: -1.1 };
const SHADE_ALPHA = 0.22;
const UNCERTAIN_TRACE_ALPHA = 0.3;
const ARROW_LENGTH = 5;
const ARROW_WIDTH = 6;
const ARC_SAG = 12;
/** One breath of an urgent ghost's halo, ms. */
const HALO_PERIOD_MS = 900;
/** The label chip over the atmosphere: padding and corner radius, px. */
const LABEL_CHIP_PAD_Y = 3;
const LABEL_CHIP_RADIUS = 8;

/**
 * The colour with alpha 0, for the outer stop of a radial gradient. Fading to plain `transparent` (black at alpha 0)
 * greys the middle of the fade, which shows on the Day canvas; this fades the colour itself.
 */
export function clearOf(colour: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour.trim());
  return m ? `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, 0)` : 'transparent';
}

/** A cached `Path2D` of `d` under `key` (the shape itself, or the shape with a `|part` suffix). */
function pathOf(state: DrawState, key: string, d: string = key): Path2D {
  let p = state.paths.get(key);
  if (!p) {
    p = new Path2D(d);
    state.paths.set(key, p);
  }
  return p;
}

/** The canvas font of the ghost labels (13 px by default, weight 500) in the token font family. Measured and drawn with the same. */
export function labelFont(family: string, px: number = CAPTION_FONT_PX): string {
  return `500 ${px}px ${family}`;
}

/**
 * The furniture: two faint dashed dividers that split the field into three lanes, a straight axis near the bottom
 * and the words "Left", "Centre" and "Right" under it (its two ends and its middle). Colours and font come from the
 * tokens through `state.colours`. The words replace the old L and R letters, the listener mark and the arc.
 */
function furniture(ctx: CanvasRenderingContext2D, { size, colours }: DrawState): void {
  const { width: W, height: H } = size;
  const axisY = H - AXIS_Y_FROM_BOTTOM_PX;
  const { left, right } = laneEdges(W);
  ctx.save();

  ctx.strokeStyle = colours.border;
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
  ctx.setLineDash([...DIVIDER_DASH]);
  ctx.globalAlpha = DIVIDER_ALPHA;
  for (const x of [left, right]) {
    ctx.beginPath();
    ctx.moveTo(x, FIELD_TOP_PX);
    ctx.lineTo(x, axisY);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ARC_INSET_PX, axisY);
  ctx.lineTo(W - ARC_INSET_PX, axisY);
  ctx.stroke();

  ctx.fillStyle = colours.muted;
  ctx.font = labelFont(colours.font);
  ctx.textBaseline = 'top';
  const wordsY = axisY + AXIS_WORD_GAP_PX;
  ctx.textAlign = 'left';
  ctx.fillText('Left', ARC_INSET_PX, wordsY);
  ctx.textAlign = 'center';
  ctx.fillText('Centre', W / 2, wordsY);
  ctx.textAlign = 'right';
  ctx.fillText('Right', W - ARC_INSET_PX, wordsY);
  ctx.restore();
}

function arrowHead(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, dx: number, dy: number): void {
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const bx = tipX - ux * ARROW_LENGTH;
  const by = tipY - uy * ARROW_LENGTH;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(bx - uy * (ARROW_WIDTH / 2), by + ux * (ARROW_WIDTH / 2));
  ctx.lineTo(bx + uy * (ARROW_WIDTH / 2), by - ux * (ARROW_WIDTH / 2));
  ctx.closePath();
  ctx.fill();
}

/** The wide, thin, double-headed arc of an uncertain ghost, from the L side to the R side, at the body's height. */
function uncertainArc(ctx: CanvasRenderingContext2D, W: number, y: number, colour: string): void {
  const x0 = ARC_INSET_PX;
  const x1 = W - ARC_INSET_PX;
  const cx = W / 2;
  const cy = y + ARC_SAG;
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.setLineDash([]);
  // Stop the line where the heads start, so the tips stay sharp.
  const t = ARROW_LENGTH / Math.hypot(cx - x0, cy - y);
  ctx.beginPath();
  ctx.moveTo(x0 + (cx - x0) * t, y + (cy - y) * t);
  ctx.quadraticCurveTo(cx, cy, x1 - (x1 - cx) * t, y + (cy - y) * t);
  ctx.stroke();
  arrowHead(ctx, x0, y, x0 - cx, y - cy);
  arrowHead(ctx, x1, y, x1 - cx, y - cy);
}

function ghost(ctx: CanvasRenderingContext2D, state: DrawState, g: DrawnGhost): void {
  const { colours, size, now, motion } = state;
  const remaining = g.expiresAt - now;
  const fade = motion ? Math.max(0, Math.min(1, (now - g.shownAt) / FADE_MS, remaining / FADE_MS)) : 1;
  if (fade <= 0) return;
  const dy = motion && colours.driftMs > 0 ? DRIFT_PX * Math.sin(2 * Math.PI * (now / colours.driftMs + g.seq * 0.37)) : 0;
  // Toward the side it came from, while there is motion; the caption follows inside its lane.
  const dx = motion ? sideDrift(g.layout.side, now - g.shownAt, Math.min(g.layout.x, size.width - g.layout.x) - g.layout.boxPx / 2 - g.layout.glowBlur) : 0;
  const l = dx === 0 ? g.layout : { ...g.layout, x: g.layout.x + dx };

  const labelAlpha = fade;
  const alpha = fade * (g.bodyAlpha ?? 1);
  const urgent = g.urgency === 'high';
  const fill = urgent ? colours.urgentFill : colours.fill;
  const outline = urgent ? colours.urgentOutline : colours.outline;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (l.uncertain) uncertainArc(ctx, size.width, l.y, colours.border);
  // An urgent ghost wears a halo in the urgent glow that breathes (just over one beat a second, far under 3 flashes
  // a second); without motion it is a still halo at its middle strength.
  if (urgent) {
    const glow = colours.glow[l.glowToken] ?? outline;
    const beat = motion ? 0.5 + 0.5 * Math.sin((2 * Math.PI * now) / HALO_PERIOD_MS) : 0.5;
    // The halo stays inside the canvas: its radius stops at the nearest edge (ghost-axis R3.3).
    const r = clampRingRadius(l.boxPx * (0.85 + 0.15 * beat), l.x, l.y + dy, size, 0);
    if (r > 0) {
      const halo = ctx.createRadialGradient(l.x, l.y + dy, Math.min(l.boxPx * 0.2, r), l.x, l.y + dy, r);
      halo.addColorStop(0, glow);
      halo.addColorStop(1, clearOf(glow));
      ctx.globalAlpha = alpha * (0.3 + 0.3 * beat);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(l.x, l.y + dy, r, 0, 2 * Math.PI);
      ctx.fill();
      ctx.globalAlpha = alpha;
    }
  }

  const parts = shapeParts(l.shape);
  const path = pathOf(state, l.shape);
  const strokePath = pathOf(state, `${l.shape}|stroke`, [parts.outer, ...parts.details].join(' '));
  const k = l.boxPx / SHAPE_BOX;
  ctx.save();
  ctx.translate(l.x, l.y + dy);
  ctx.scale(k, k);
  ctx.translate(-SHAPE_BOX / 2, -SHAPE_BOX / 2);

  // Glow and body: the canvas shadow of the fill. shadowBlur is in device pixels, so scale it by dpr.
  ctx.shadowColor = colours.glow[l.glowToken] ?? outline;
  ctx.shadowBlur = l.glowBlur * state.dpr;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = fill;
  ctx.fill(path, 'evenodd');
  ctx.shadowBlur = 0;
  // The glow spills into the eye holes; cut them clear so they show the card surface.
  if (parts.eyes.length > 0) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.fill(pathOf(state, `${l.shape}|eyes`, parts.eyes.join(' ')));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
  }

  // Volume: a soft crescent of the outline colour along the lower edge, inside the body. The shifted fill has no
  // eye holes, so the crescent follows the outline only and the eyes keep clean edges.
  ctx.save();
  ctx.clip(path, 'evenodd');
  ctx.globalAlpha = alpha * SHADE_ALPHA;
  ctx.fillStyle = outline;
  ctx.fill(path, 'evenodd');
  ctx.globalAlpha = alpha;
  ctx.translate(SHADE_OFFSET.x, SHADE_OFFSET.y);
  ctx.fillStyle = fill;
  ctx.fill(strokePath, 'evenodd');
  ctx.restore();

  ctx.lineWidth = l.outlineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  ctx.strokeStyle = outline;
  // The outline and the details are stroked, never the eyes, so a heavy outline cannot close an eye.
  ctx.setLineDash([]);
  if (!l.uncertain) ctx.stroke(strokePath);
  else {
    // A faint solid trace keeps the silhouette whole; a few long dashes on the outer outline carry the uncertain
    // state; the details (the Voice mouth) stay solid, as dashes on a short subpath look striped.
    ctx.globalAlpha = alpha * UNCERTAIN_TRACE_ALPHA;
    ctx.stroke(strokePath);
    ctx.globalAlpha = alpha;
    ctx.setLineDash(dashFor(l.outlineWidth, pathLength(parts.outer)));
    ctx.stroke(pathOf(state, `${l.shape}|outer`, parts.outer));
    ctx.setLineDash([]);
    if (parts.details.length > 0) ctx.stroke(pathOf(state, `${l.shape}|details`, parts.details.join(' ')));
  }
  ctx.restore();

  ctx.globalAlpha = labelAlpha;
  ctx.font = labelFont(colours.font, l.captionFontPx);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colours.text;
  // The layout wrapped the label to fit; each line is centred under the ghost and kept inside the layout's caption
  // range (the field less 8 px, or the ghost's lane on a narrow field).
  const top = labelTop(l);
  // One centre for every line (the widest line's), so the chip drawn behind them is where the lines are.
  const widths = l.captionLines.map((line) => ctx.measureText(line).width);
  const centre = captionCentreX(l, Math.max(0, ...widths));
  const placed = l.captionLines.map((line, i) => ({ line, w: widths[i], x: centre }));
  // Over the atmosphere the label sits on a chip of the card surface, so the clear space around text reads as a
  // label, not a hole in the fog.
  if (state.atmosphere && placed.length > 0) {
    const w = Math.max(...placed.map((p) => p.w));
    const cx = placed[0].x;
    ctx.fillStyle = colours.surface;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2 - LABEL_CHIP_PAD_X, top - LABEL_CHIP_PAD_Y, w + 2 * LABEL_CHIP_PAD_X, placed.length * LABEL_HEIGHT_PX + 2 * LABEL_CHIP_PAD_Y, LABEL_CHIP_RADIUS);
    ctx.fill();
    ctx.fillStyle = colours.text;
  }
  placed.forEach((p, i) => ctx.fillText(p.line, p.x, top + i * LABEL_HEIGHT_PX));
  ctx.restore();
}

/** Clips the canvas to the field less the `exclude` rectangles (even-odd), so the atmosphere stays out of text. */
function clipOut(ctx: CanvasRenderingContext2D, W: number, H: number, exclude: readonly Rect[]): void {
  const path = new Path2D();
  path.rect(0, 0, W, H);
  for (const r of exclude) path.rect(r.x, r.y, r.width, r.height);
  ctx.clip(path, 'evenodd');
}

/**
 * Fog and motes (layers 1 and 2) and the ripple rings of each ghost (layer 3). Without motion the fog is one still
 * blob, the motes sit at their start and no ring is drawn, so a still frame says the same as a moving one.
 */
function atmosphere(ctx: CanvasRenderingContext2D, state: DrawState, a: Atmosphere): void {
  const { width: W, height: H } = state.size;
  const { colours, motion } = state;
  // The fog is slow and faint and lies under every label chip, so it is not clipped: a clipped hole would show as a
  // dark box while a label fades in. The motes and rings are clipped out of the text.
  ctx.save();
  const fog = fogAt(motion ? a.tSec : 0, state.size);
  for (const blob of motion ? fog : fog.slice(0, 1)) {
    const g = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.radius);
    const fogColour = colours.glow['--bb-ghost-glow-1'] ?? colours.outline;
    g.addColorStop(0, fogColour);
    g.addColorStop(1, clearOf(fogColour));
    ctx.globalAlpha = blob.alpha;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  clipOut(ctx, W, H, a.exclude);
  const flash = motion ? Math.max(0, Math.min(1, a.flash)) : 0;
  ctx.fillStyle = colours.fill;
  for (const p of particlesAt(motion ? a.tSec : 0, state.size, a.seed)) {
    ctx.globalAlpha = p.alpha + (PARTICLE_FLASH_ALPHA - p.alpha) * flash;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, 2 * Math.PI);
    ctx.fill();
  }
  if (motion) {
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    for (const g of state.ghosts) {
      const l = g.layout;
      ctx.strokeStyle = colours.glow[l.glowToken] ?? colours.outline;
      const ringWidth = g.urgency === 'high' ? 3 : 2;
      ctx.lineWidth = ringWidth;
      for (const ring of ringsFor(state.now - g.shownAt, g.urgency ?? 'low', g.latest === true)) {
        // A ring that would pass the canvas edge stops growing at it and keeps fading (ghost-axis R3.2).
        const r = clampRingRadius((ring.scale * l.boxPx) / 2, l.x, l.y, state.size, ringWidth);
        if (r <= 0) continue;
        ctx.globalAlpha = ring.alpha * (g.bodyAlpha ?? 1);
        ctx.beginPath();
        ctx.arc(l.x, l.y, r, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Draws the whole field: atmosphere, furniture, then each ghost (arc, glow and fill, outline, label). Canvas only, no state. */
export function drawField(ctx: CanvasRenderingContext2D, state: DrawState): void {
  const { width: W, height: H } = state.size;
  ctx.clearRect(0, 0, W, H);
  if (state.atmosphere) atmosphere(ctx, state, state.atmosphere);
  furniture(ctx, state);
  for (let i = state.ghosts.length - 1; i >= 0; i--) ghost(ctx, state, state.ghosts[i]);
}

/** Reads a CSS duration ("6s", "150ms") as ms; anything else is 0. */
export function parseDurationMs(value: string): number {
  const m = /^\s*(\d*\.?\d+)\s*(ms|s)\s*$/.exec(value);
  if (!m) return 0;
  return Number(m[1]) * (m[2] === 's' ? 1000 : 1);
}
