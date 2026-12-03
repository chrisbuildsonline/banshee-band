import { sideOf, type Side } from '../haptics';
import {
  BEARING_RANGE_DEG,
  CAPTION_FONT_MIN_PX,
  CAPTION_FONT_PX,
  CENTRE_ZONE_DEG,
  CLASS_NAMES,
  FIELD_BOTTOM_PX,
  FIELD_PADDING_MIN_X,
  FIELD_PADDING_X,
  FIELD_TOP_PX,
  GHOST_BOX_MAX_PX,
  GHOST_BOX_MIN_PX,
  GLOW_GAP_PX,
  LABEL_BLOCK_PX,
  LABEL_HEIGHT_PX,
  LABEL_CHIP_PAD_X,
  LABEL_INSET_PX,
  MAX_GHOSTS,
  NARROW_FIELD_PX,
  URGENCY_STYLE,
} from './constants';
import { wrapCaption, type Measure } from './caption';
import { SHAPES } from './shapes';
import type { Block, FieldSize, GhostInput, GhostLayout, Slot } from './types';

const SIDE_TEXT: Readonly<Record<Side, string>> = { left: 'Left', centre: 'Centre', right: 'Right', unknown: 'Side unknown' };

const clamp = (min: number, v: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Base box edge (px, scale 1) of every ghost in a field of `height` px with `rows` rows, when the longest caption
 * has `lines` lines: the largest that fits an urgent block in a slot, in [32, 120].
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
 * The horizontal padding of the bearing map in a field `width` px wide: `FIELD_PADDING_X` (90 px) from 600 px up, and
 * below that the same share of the width (never under `FIELD_PADDING_MIN_X`), so a phone's lanes are not squeezed.
 */
export function fieldPaddingX(width: number): number {
  return width >= NARROW_FIELD_PX ? FIELD_PADDING_X : Math.max(FIELD_PADDING_MIN_X, (FIELD_PADDING_X * width) / NARROW_FIELD_PX);
}

/**
 * The x of the two lane dividers in a field `width` px wide: the edges of the centre lane, `half / 3` either side
 * of the middle, where `half` is the inner half-width. The drawing and the layout share this one definition.
 */
export function laneEdges(width: number): { left: number; right: number } {
  const third = (width / 2 - fieldPaddingX(width)) / 3;
  return { left: width / 2 - third, right: width / 2 + third };
}

/**
 * The x range a caption of a ghost on `side` may use in a narrow field: its lane, from the field edge (8 px in) or
 * the divider to the divider or the other field edge. Unknown uses the centre lane, where its ghost sits.
 */
export function captionLane(side: Side, width: number): { left: number; right: number } {
  // Clear of the dividers by the label chip's own padding, so the chip behind the text stays in the lane too.
  const edges = laneEdges(width);
  if (side === 'left') return { left: LABEL_INSET_PX, right: edges.left - LABEL_CHIP_PAD_X };
  if (side === 'right') return { left: edges.right + LABEL_CHIP_PAD_X, right: width - LABEL_INSET_PX };
  return { left: edges.left + LABEL_CHIP_PAD_X, right: edges.right - LABEL_CHIP_PAD_X };
}

/** The centre x of a caption line `lineWidth` px wide: under the ghost, kept inside the layout's caption range. */
export function captionCentreX(l: Pick<GhostLayout, 'x' | 'captionLeft' | 'captionRight'>, lineWidth: number): number {
  return Math.min(Math.max(l.x, l.captionLeft + lineWidth / 2), l.captionRight - lineWidth / 2);
}

/**
 * The two caption lines of a narrow field (the class name, then "<side> · <urgency>[ · xN]") and the font size that
 * fits them in the lane `laneWidth` px wide: 13 px, shrunk towards 12 px when a line is wider. A line that still does
 * not fit at the chosen size is wrapped (at the separators, then words) so it does. `measure` is at 13 px; widths
 * scale with the font size.
 */
function narrowCaption(className: string, rest: string, laneWidth: number, measure: Measure): { lines: string[]; fontPx: number } {
  const widest = Math.max(measure(className), measure(rest));
  const wanted = widest > 0 ? Math.floor(((CAPTION_FONT_PX * laneWidth) / widest) * 10) / 10 : CAPTION_FONT_PX;
  const fontPx = clamp(CAPTION_FONT_MIN_PX, wanted, CAPTION_FONT_PX);
  const max = (laneWidth * CAPTION_FONT_PX) / fontPx;
  return { lines: [...wrapCaption(className, max, measure), ...wrapCaption(rest, max, measure)], fontPx };
}

/**
 * The x of a ghost in a field `width` px wide: the side picks the lane, the bearing places it inside the lane, further
 * out for a larger angle. Left is at or left of the left divider, right at or right of the right one, centre between
 * them (the centre zone of `sideOf` maps across the middle lane), unknown at the middle. Clamped to the field's
 * padding, so a ghost never leaves the field.
 */
export function laneX(side: Side, bearingDeg: number, width: number): number {
  const cx = width / 2;
  if (side === 'unknown') return cx;
  const pad = fieldPaddingX(width);
  const half = cx - pad;
  const third = half / 3;
  const b = clamp(-BEARING_RANGE_DEG, bearingDeg, BEARING_RANGE_DEG);
  const outer = (BEARING_RANGE_DEG - CENTRE_ZONE_DEG);
  let x: number;
  if (side === 'centre') x = cx + clamp(-1, b / CENTRE_ZONE_DEG, 1) * third;
  else if (side === 'left') x = cx - third - clamp(0, (-b - CENTRE_ZONE_DEG) / outer, 1) * (half - third);
  else x = cx + third + clamp(0, (b - CENTRE_ZONE_DEG) / outer, 1) * (half - third);
  return width >= 2 * pad ? clamp(pad, x, width - pad) : x;
}

/**
 * The x of a ghost on a narrow field: near the middle of its lane (the field edge to the divider for left and right),
 * further out for a larger angle, up to the middle; centre and unknown as `laneX`.
 */
export function narrowX(side: Side, bearingDeg: number, width: number): number {
  if (side === 'centre' || side === 'unknown') return laneX(side, bearingDeg, width);
  const { left, right } = laneEdges(width);
  const lane = side === 'left' ? left : width - right;
  const far = clamp(0, (Math.abs(clamp(-BEARING_RANGE_DEG, bearingDeg, BEARING_RANGE_DEG)) - CENTRE_ZONE_DEG) / (BEARING_RANGE_DEG - CENTRE_ZONE_DEG), 1);
  // From three eighths of the lane out from the divider (near the centre zone) to the lane's middle (90 degrees).
  const offset = lane * (0.375 + 0.125 * far);
  const pad = fieldPaddingX(width);
  return width >= 2 * pad ? clamp(pad, side === 'left' ? left - offset : right + offset, width - pad) : side === 'left' ? left - offset : right + offset;
}

/**
 * Lays out one ghost. Pure: x follows the side first (left, centre and right are three lanes of the field) and the
 * bearing inside the lane (negative is left, clamped at 90 degrees, inside a 90 px padding, less on a field under
 * 600 px), or the middle when the side is unknown; y follows the row slot; size, outline and glow follow the
 * urgency. The label is the short class name, the side and the urgency. Nothing else of the event changes the
 * result. With `measure` the label wraps into `captionLines` that fit the field less 8 px a side (else it is one
 * line); on a field under 600 px it is two centred lines (the class name, then side and urgency) that fit the
 * ghost's lane, at 13 px or down to 12 px. `rowLines`, the most lines of any ghost on the field, sizes the box so
 * every ghost keeps the same base size.
 */
export function layoutGhost(input: GhostInput, field: FieldSize, slot: Slot = { row: 0, rows: 1 }, measure?: Measure, rowLines?: number): GhostLayout {
  const { event } = input;
  const side = sideOf(event, input.bearingConfidence);
  const uncertain = side === 'unknown';
  const narrow = field.width < NARROW_FIELD_PX;
  // On a narrow field a left or right ghost sits in the middle of its lane, so a bigger ghost and its glow still fit
  // between the field edge and the divider; the bearing only nudges it inside the lane.
  const x = narrow ? narrowX(side, event.bearingDeg ?? 0, field.width) : laneX(side, event.bearingDeg ?? 0, field.width);
  const pad = fieldPaddingX(field.width);

  const u = URGENCY_STYLE[event.urgency];
  const sideText = SIDE_TEXT[side];
  const repeats = input.count !== undefined && input.count > 1 ? ` · x${input.count}` : '';
  const labelText = `${CLASS_NAMES[event.class]} · ${sideText} · ${u.word}${repeats}`;
  const range = narrow && measure ? captionLane(side, field.width) : { left: LABEL_INSET_PX, right: field.width - LABEL_INSET_PX };
  let captionLines = [labelText];
  let captionFontPx = CAPTION_FONT_PX;
  if (measure && narrow) {
    // When "<side> · <urgency>" would wrap in a narrow lane, the lane already says the side: keep two lines with the
    // urgency alone (the list and the canvas label keep the full words).
    const laneWidth = range.right - range.left;
    const full = `${sideText} · ${u.word}${repeats}`;
    const rest = (measure(full) * CAPTION_FONT_MIN_PX) / CAPTION_FONT_PX > laneWidth ? `${u.word}${repeats}` : full;
    const c = narrowCaption(CLASS_NAMES[event.class], rest, laneWidth, measure);
    captionLines = c.lines;
    captionFontPx = c.fontPx;
  } else if (measure) captionLines = wrapCaption(labelText, lineMax(field.width), measure);
  const slotH = (field.height - FIELD_TOP_PX - FIELD_BOTTOM_PX) / slot.rows;
  // The box is the base size times the urgency scale, but never more than the slot holds with the glow and the
  // label: an urgent ghost is twice the base where there is room, and shrinks back towards the base where there is
  // not (four urgent ghosts in a low field).
  let base = ghostBasePx(field.height, slot.rows, Math.max(rowLines ?? 1, captionLines.length));
  const room = slotH - u.glowBlur - GLOW_GAP_PX - Math.max(rowLines ?? 1, captionLines.length) * LABEL_HEIGHT_PX;
  // The lane padding holds half a box plus the glow, so a box never leaves the field: at most 2 * (padding - glow),
  // 144 px for an urgent ghost. A larger base size therefore raises low and medium boxes, and urgent stops at 144.
  // Narrow: every urgency gets the room an urgent glow leaves, so a lower urgency is never the bigger ghost.
  const fits = narrow ? 2 * (Math.min(x, field.width - x) - URGENCY_STYLE.high.glowBlur) : 2 * (pad - u.glowBlur);
  const raised = Math.max(base, Math.min(base * u.scale, room, fits));
  const boxPx = narrow ? Math.min(raised, fits) : raised;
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
    captionFontPx,
    captionLeft: range.left,
    captionRight: range.right,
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
