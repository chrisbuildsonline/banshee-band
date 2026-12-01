/**
 * Ghost renderer (F8). Each sound is drawn as a ghost on a canvas. The mapping is fixed:
 * shape = sound class, position = bearing, glow = urgency. Nothing else carries meaning.
 * A ghost whose side is not known is drawn at the centre with a dashed outline, an arc and the words
 * "Side unknown". The field is a straight left-right axis with three lanes: a ghost sits in the lane of its side
 * and, inside the lane, further out for a larger angle. Every ghost also has a text equivalent in a list under the canvas.
 * The ghost field is an aid, one of three forms of an alert, and not a safety device.
 */
export type * from './types';
export * from './constants';
export { SHAPE_BOX, SHAPES } from './shapes';
export { dashFor, pathLength, shapeParts } from './outline';
export { acceptInput } from './input';
export { wrapCaption, type Measure } from './caption';
export { captionCentreX, captionLane, fieldPaddingX, ghostBasePx, ghostBlock, labelTop, laneEdges, laneX, layoutGhost, layoutGhosts } from './layout';
export { clampRingRadius } from './ripple';
export { createGhostSet, resolveTtl, type GhostSet, type LiveGhost } from './life';
export { boxText, canvasSummary, dataX, EMPTY_TEXT, listItemText, type GhostText } from './text';
export { createGlyph, GLYPH_SIZE_PX, glyphSpec, type GlyphSpec } from './glyph';
export { drawField, labelFont, parseDurationMs, type DrawnGhost, type DrawState, type FieldColours } from './draw';
export { mountGhostField } from './field';
