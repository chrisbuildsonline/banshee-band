import type { SoundEvent } from '../events';
import type { Side } from '../haptics';

/** What the field draws for one sound: the event and the bearing confidence. The same shape the haptic engine takes. */
export interface GhostInput {
  event: SoundEvent;
  /** The bearing estimate's confidence (not the classifier's), 0..1. Anything else makes the ghost uncertain. */
  bearingConfidence: number;
  /** How many sounds this ghost stands for: repeats of the same class from the same side merged into one (2 or more shows "x2"). */
  count?: number;
}

/** The drawing area in CSS pixels. */
export interface FieldSize {
  width: number;
  height: number;
}

/** The row of a ghost (0 is the top, the newest) out of `rows` equal slots. */
export interface Slot {
  row: number;
  rows: number;
}

/** Where and how one ghost is drawn. Plain data, the result of `layoutGhost`. */
export interface GhostLayout {
  /** Centre of the ghost body, CSS px. Follows the bearing, or the field centre when uncertain. */
  x: number;
  /** Centre of the ghost body, CSS px. Follows the row. */
  y: number;
  /** Edge of the drawn 24-unit box, CSS px: the layout's base size times `scale`. */
  boxPx: number;
  /** Size factor of the urgency: 1, 1.25 or 1.5. */
  scale: number;
  /** Outline width in units of the 24-unit box. */
  outlineWidth: number;
  /** Glow blur in CSS px. */
  glowBlur: number;
  /** Name of the CSS custom property that colours the glow. */
  glowToken: string;
  /** SVG path of the class silhouette, from `SHAPES`. */
  shape: string;
  /** True exactly when the side is unknown: drawn dashed, centred, with the arc. */
  uncertain: boolean;
  /** The side from `sideOf`. */
  side: Side;
  /** "Left", "Centre", "Right" or "Side unknown". */
  sideText: string;
  /** "Low", "Medium" or "Urgent". */
  urgencyWord: string;
  /** The canvas label: "<class name> · <side text> · <urgency word>", for example "Alarm · Left · Urgent". Never the YAMNet label. */
  labelText: string;
  /** The label as drawn, one entry per line: `labelText` wrapped to the field width (`wrapCaption`), never shortened. */
  captionLines: string[];
  /** Font size of the caption in px: 13, or 12 to 13 where a narrow field shrinks it to fit the lane. */
  captionFontPx: number;
  /** The x range the caption lines must stay inside: the field less 8 px a side, or (narrow field) the ghost's lane. */
  captionLeft: number;
  captionRight: number;
}

/** The vertical extent of a ghost body, its glow gap and its label lines, CSS px. */
export interface Block {
  top: number;
  bottom: number;
}

/** Options of `mountGhostField`. */
export interface GhostFieldOptions {
  /** Life of a ghost in ms. Default 8000. `Infinity` keeps ghosts until `clear`. A non-positive or non-number value gives the default. */
  ttlMs?: number;
  /**
   * Trail mode: the latest ghost stays until a newer one arrives, older ones leave `ttlMs` after their show, and
   * ghosts dim by age (`TRAIL_ALPHA`). The list and canvas label say "Recent:" instead of "Now:". Default false.
   */
  trail?: boolean;
  /**
   * Draw the atmosphere (fog, motes, ripple rings; ghost-first R9) under the ghosts. Default false, so the
   * styleguide showcase stays still.
   */
  atmosphere?: boolean;
  /** The element over the canvas (the empty-field overlay) whose box the atmosphere keeps clear while it is shown. */
  overlay?: () => HTMLElement | null;
  /** Seed of the motes. Default 1. */
  seed?: number;
  /** Called after the set of ghosts changed (a sound arrived, merged, expired or was cleared), with copies of the layouts, newest first. */
  onChange?: (ghosts: readonly GhostLayout[]) => void;
}

/** The mounted ghost field. */
export interface GhostField {
  /** Adds a ghost for a `GhostInput`. Returns false, and changes nothing, for an invalid input or after `destroy`. */
  show(input: unknown): boolean;
  /** Removes every live ghost and redraws an empty field. */
  clear(): void;
  /** Stops every timer, frame and observer and removes the field's elements. Safe to call twice. */
  destroy(): void;
  /** Copies of the layouts of the live ghosts, newest first. */
  ghosts(): GhostLayout[];
  /** Reads the overlay's box again (after it was shown, hidden or moved) and redraws. */
  refreshOverlay(): void;
}
