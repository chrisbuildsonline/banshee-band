import type { SoundClass, Urgency } from '../events';

/** How one urgency is drawn: its word, size factor, outline (24-unit box units), glow blur (px) and glow token. */
export interface UrgencyStyle {
  word: string;
  scale: number;
  outlineWidth: number;
  glowBlur: number;
  glowToken: string;
}

/** Urgency to drawing style. Size, outline, glow and word all grow together, so glow is never the only cue. */
export const URGENCY_STYLE: Readonly<Record<Urgency, Readonly<UrgencyStyle>>> = Object.freeze({
  low: Object.freeze({ word: 'Low', scale: 1, outlineWidth: 1.5, glowBlur: 4, glowToken: '--bb-ghost-glow-1' }),
  medium: Object.freeze({ word: 'Medium', scale: 1.2, outlineWidth: 2.5, glowBlur: 8, glowToken: '--bb-ghost-glow-2' }),
  // Urgent is twice the low size, in the urgent colour, with a pulsing halo (fix round 1): the one to not miss.
  high: Object.freeze({ word: 'Urgent', scale: 2, outlineWidth: 3.5, glowBlur: 18, glowToken: '--bb-urgent-glow' }),
});

/** Smallest base box edge in px (`basePx` at scale 1). */
export const GHOST_BOX_MIN_PX = 32;
/** Largest base box edge in px (an urgent ghost is twice this where the slot has room). Raised from 72 by fast-hero R4. */
export const GHOST_BOX_MAX_PX = 120;
/** Space between the glow edge and the label, px. */
export const GLOW_GAP_PX = 2;
/** Height of the label line (13 px text), px. */
export const LABEL_HEIGHT_PX = 16;
/** Space kept between every label line and the field edge, px. */
export const LABEL_INSET_PX = 8;
/** Horizontal padding of the chip drawn behind a caption over the atmosphere, px. */
export const LABEL_CHIP_PAD_X = 8;
/** Largest glow blur plus the glow gap plus the label line: the part of a block below the urgent body. */
export const LABEL_BLOCK_PX = URGENCY_STYLE.high.glowBlur + GLOW_GAP_PX + LABEL_HEIGHT_PX;
/** Most ghosts (and rows) the field shows at once. */
export const MAX_GHOSTS = 4;
/** Life of a ghost, ms. */
export const DEFAULT_TTL_MS = 8000;
/** Trail mode: alpha of a ghost's body, glow and outline by rank, newest first (the label stays at full strength). */
export const TRAIL_ALPHA: readonly number[] = Object.freeze([1, 0.8, 0.65, 0.55]);
/** Fade in and fade out, ms (the value of `--bb-motion-slow`). */
export const FADE_MS = 400;
/** Vertical drift amplitude, px. */
export const DRIFT_PX = 4;
/**
 * Horizontal padding of the bearing map, px: half an urgent box of 144 px plus its glow (18) fits in it. A box is never
 * larger than `2 * (padding - glow)`, so a ghost never leaves the field, whatever `GHOST_BOX_MAX_PX` is.
 */
export const FIELD_PADDING_X = 90;
/** Fields narrower than this (a phone) use the narrow layout: scaled padding, two-line captions inside their lane. */
export const NARROW_FIELD_PX = 600;
/** Smallest horizontal padding of a narrow field, px. */
export const FIELD_PADDING_MIN_X = 48;
/** Caption font size, px (`labelFont`). A narrow field may shrink it, never below `CAPTION_FONT_MIN_PX`. */
export const CAPTION_FONT_PX = 13;
/** Smallest caption font size of a narrow field, px. */
export const CAPTION_FONT_MIN_PX = 12;
/** Top margin of the field, px. */
export const FIELD_TOP_PX = 8;
/** Bottom margin of the field, px; holds the axis and the words under it. */
export const FIELD_BOTTOM_PX = 40;
/** Narrowest field the layout promises to handle, px. */
export const FIELD_MIN_WIDTH_PX = 200;
/** Lowest field the layout promises to handle, px. */
export const FIELD_MIN_HEIGHT_PX = 360;
/** Bearing (degrees) mapped to the field edge; anything beyond clamps. */
export const BEARING_RANGE_DEG = 90;
/**
 * Half width of the centre zone, degrees: the same number as `CENTRE_DEG` of `src/haptics` (`sideOf` calls a
 * bearing within it "centre"). It is the bearing where a ghost crosses a lane divider. A test keeps the two equal.
 */
export const CENTRE_ZONE_DEG = 15;
/** Distance of the axis line from the bottom edge of the field, px (inside the bottom margin). */
export const AXIS_Y_FROM_BOTTOM_PX = 28;
/** Gap between the axis line and the top of the words under it, px. */
export const AXIS_WORD_GAP_PX = 6;
/** Alpha of the two lane dividers (faint). */
export const DIVIDER_ALPHA = 0.4;
/** Dash pattern of the lane dividers, px: dash then gap. */
export const DIVIDER_DASH: readonly number[] = Object.freeze([4, 6]);
/** Inset of the uncertain arc ends from each field edge, px. */
export const ARC_INSET_PX = 24;
/** Uncertain outline: one dash period per this many outline widths, so the gap (a third of it) is about 2 widths. */
export const DASH_PERIODS_PER_WIDTH = 6;
/** Uncertain outline: fewest dashes around the outer outline. */
export const DASH_MIN_COUNT = 3;

/** Plain class names for the list and the canvas label. */
export const CLASS_NAMES: Readonly<Record<SoundClass, string>> = Object.freeze({
  knock: 'Knock',
  doorbell: 'Doorbell',
  alarm: 'Alarm',
  baby: 'Baby',
  vehicle: 'Vehicle',
  voice: 'Voice',
  other: 'Other',
});
