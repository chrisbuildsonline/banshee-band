import { sideOf, type Side } from '../haptics';
import {
  BEARING_RANGE_DEG,
  FIELD_BOTTOM_PX,
  FIELD_PADDING_X,
  FIELD_TOP_PX,
  GHOST_BOX_MAX_PX,
  GHOST_BOX_MIN_PX,
  GLOW_GAP_PX,
  LABEL_BLOCK_PX,
  LABEL_HEIGHT_PX,
  LABEL_INSET_PX,
  MAX_GHOSTS,
  URGENCY_STYLE,
} from './constants';
import { wrapCaption, type Measure } from './caption';
import { SHAPES } from './shapes';
import type { Block, FieldSize, GhostInput, GhostLayout, Slot } from './types';

const SIDE_TEXT: Readonly<Record<Side, string>> = { left: 'Left', centre: 'Centre', right: 'Right', unknown: 'Side unknown' };

const clamp = (min: number, v: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Base box edge (px, scale 1) of every ghost in a field of `height` px with `rows` rows, when the longest caption
 * has `lines` lines: the largest that fits an urgent block in a slot, in [32, 72].
 */
export function ghostBasePx(height: number, rows: number, lines = 1): number {
  const slotH = (height - FIELD_TOP_PX - FIELD_BOTTOM_PX) / rows;
  return clamp(GHOST_BOX_MIN_PX, Math.floor((slotH - LABEL_BLOCK_PX - (lines - 1) * LABEL_HEIGHT_PX) / URGENCY_STYLE.high.scale), GHOST_BOX_MAX_PX);
}

/** Top of the first label line of a ghost: below the body, its glow and the glow gap. */
export function labelTop(l: GhostLayout): number {
  return l.y + l.boxPx / 2 + l.glowBlur + GLOW_GAP_PX;
}

/** The vertical extent of a ghost body, glow gap and every label line. */
export function ghostBlock(l: GhostLayout): Block {
  const top = l.y - l.boxPx / 2;
  return { top, bottom: labelTop(l) + l.captionLines.length * LABEL_HEIGHT_PX };
}

/** The widest a label line may be in a field `width` px wide: 8 px clear of each edge. */
const lineMax = (width: number) => width - 2 * LABEL_INSET_PX;

/**
 * Lays out one ghost. Pure: x follows the bearing (negative is left, clamped at 90 degrees, inside a
 * 90 px padding), or the centre when the side is unknown; y follows the row slot; size, outline and glow
 * follow the urgency. Nothing else of the event changes the result. With `measure` the label wraps into
 * `captionLines` that fit the field less 8 px a side (else it is one line); `rowLines`, the most lines of any
 * ghost on the field, sizes the box so every ghost keeps the same base size.
 */
export function layoutGhost(input: GhostInput, field: FieldSize, slot: Slot = { row: 0, rows: 1 }, measure?: Measure, rowLines?: number): GhostLayout {
  const { event } = input;
  const side = sideOf(event, input.bearingConfidence);
  const uncertain = side === 'unknown';
  const half = field.width / 2 - FIELD_PADDING_X;
  const bearing = uncertain || event.bearingDeg === null ? 0 : clamp(-BEARING_RANGE_DEG, event.bearingDeg, BEARING_RANGE_DEG);
  const x = uncertain ? field.width / 2 : field.width / 2 + (bearing / BEARING_RANGE_DEG) * half;

  const u = URGENCY_STYLE[event.urgency];
  const sideText = SIDE_TEXT[side];
  const repeats = input.count !== undefined && input.count > 1 ? ` · x${input.count}` : '';
  const labelText = `${event.label} · ${sideText} · ${u.word}${repeats}`;
  const captionLines = measure ? wrapCaption(labelText, lineMax(field.width), measure) : [labelText];
  const slotH = (field.height - FIELD_TOP_PX - FIELD_BOTTOM_PX) / slot.rows;
  // The box is the base size times the urgency scale, but never more than the slot holds with the glow and the
  // label: an urgent ghost is twice the base where there is room, and shrinks back towards the base where there is
  // not (four urgent ghosts in a low field).
  const base = ghostBasePx(field.height, slot.rows, Math.max(rowLines ?? 1, captionLines.length));
  const room = slotH - u.glowBlur - GLOW_GAP_PX - Math.max(rowLines ?? 1, captionLines.length) * LABEL_HEIGHT_PX;
  const boxPx = Math.max(base, Math.min(base * u.scale, room));
  const blockH = boxPx + u.glowBlur + GLOW_GAP_PX + captionLines.length * LABEL_HEIGHT_PX;
  const y = FIELD_TOP_PX + slot.row * slotH + (slotH - blockH) / 2 + boxPx / 2;

  return {
    x,
    y,
    boxPx,
    scale: u.scale,
    outlineWidth: u.outlineWidth,
    glowBlur: u.glowBlur,
    glowToken: u.glowToken,
    shape: SHAPES[event.class],
    uncertain,
    side,
    sideText,
    urgencyWord: u.word,
    labelText,
    captionLines,
  };
}

/**
 * Lays out up to four ghosts, newest first, one row each from the top. Drops the oldest (last) first. With
 * `measure` the labels wrap, and every ghost is sized for the longest caption, so the extra lines fit their
 * rows. Returns a new array.
 */
export function layoutGhosts(inputs: readonly GhostInput[], field: FieldSize, measure?: Measure): GhostLayout[] {
  const shown = inputs.slice(0, MAX_GHOSTS);
  const rows = shown.length;
  const first = shown.map((input, row) => layoutGhost(input, field, { row, rows }, measure));
  const rowLines = Math.max(1, ...first.map((l) => l.captionLines.length));
  return rowLines === 1 ? first : shown.map((input, row) => layoutGhost(input, field, { row, rows }, measure, rowLines));
}
