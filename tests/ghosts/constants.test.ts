import { describe, expect, it } from 'vitest';
import {
  ARC_INSET_PX,
  BEARING_RANGE_DEG,
  CLASS_NAMES,
  DASH_MIN_COUNT,
  DASH_PERIODS_PER_WIDTH,
  DEFAULT_TTL_MS,
  DRIFT_PX,
  FADE_MS,
  FIELD_BOTTOM_PX,
  FIELD_MIN_HEIGHT_PX,
  FIELD_MIN_WIDTH_PX,
  FIELD_PADDING_X,
  FIELD_TOP_PX,
  GHOST_BOX_MAX_PX,
  GHOST_BOX_MIN_PX,
  GLOW_GAP_PX,
  LABEL_BLOCK_PX,
  LABEL_HEIGHT_PX,
  MAX_GHOSTS,
  URGENCY_STYLE,
} from '../../src/ghosts/constants';

describe('urgency style (R4.1, R4.2)', () => {
  it('maps each urgency to its word, scale, outline, glow blur and glow token', () => {
    expect(URGENCY_STYLE.low).toEqual({ word: 'Low', scale: 1, outlineWidth: 1.5, glowBlur: 4, glowToken: '--bb-ghost-glow-1' });
    expect(URGENCY_STYLE.medium).toEqual({ word: 'Medium', scale: 1.2, outlineWidth: 2.5, glowBlur: 8, glowToken: '--bb-ghost-glow-2' });
    expect(URGENCY_STYLE.high).toEqual({ word: 'Urgent', scale: 2, outlineWidth: 3.5, glowBlur: 18, glowToken: '--bb-urgent-glow' });
  });

  it('grows strictly with urgency', () => {
    const { low, medium, high } = URGENCY_STYLE;
    for (const key of ['scale', 'outlineWidth', 'glowBlur'] as const) {
      expect(low[key]).toBeLessThan(medium[key]);
      expect(medium[key]).toBeLessThan(high[key]);
    }
  });
});

describe('field constants (R3.3, R5.2, R5.3, R7.2)', () => {
  it('has the fixed values', () => {
    expect(MAX_GHOSTS).toBe(4);
    expect(DEFAULT_TTL_MS).toBe(8000);
    expect(FADE_MS).toBe(400);
    expect(DRIFT_PX).toBe(4);
    expect(GHOST_BOX_MIN_PX).toBe(32);
    expect(GHOST_BOX_MAX_PX).toBe(120);
    expect(FIELD_PADDING_X).toBe(90);
    expect(FIELD_TOP_PX).toBe(8);
    expect(FIELD_BOTTOM_PX).toBe(40);
    expect(FIELD_MIN_WIDTH_PX).toBe(200);
    expect(FIELD_MIN_HEIGHT_PX).toBe(360);
    expect(GLOW_GAP_PX).toBe(2);
    expect(LABEL_HEIGHT_PX).toBe(16);
    expect(BEARING_RANGE_DEG).toBe(90);
    expect(ARC_INSET_PX).toBe(24);
  });

  it('derives the uncertain dash from the outline width: 6 periods per width, at least 3 dashes (R15.3)', async () => {
    expect(DASH_PERIODS_PER_WIDTH).toBe(6);
    expect(DASH_MIN_COUNT).toBe(3);
    expect('DASH_UNITS' in (await import('../../src/ghosts/constants'))).toBe(false);
  });

  it('derives the label block from the largest glow, the gap and the label line: 18 + 2 + 16 = 36', () => {
    expect(LABEL_BLOCK_PX).toBe(36);
    expect(LABEL_BLOCK_PX).toBe(18 + GLOW_GAP_PX + LABEL_HEIGHT_PX);
    expect(LABEL_BLOCK_PX).toBe(URGENCY_STYLE.high.glowBlur + GLOW_GAP_PX + LABEL_HEIGHT_PX);
  });

  it('keeps four ghosts at the minimum base inside a 360 px field: 32 + 36 <= 78 (an urgent box shrinks to the slot)', () => {
    const slot = (FIELD_MIN_HEIGHT_PX - FIELD_TOP_PX - FIELD_BOTTOM_PX) / MAX_GHOSTS;
    expect(slot).toBe(78);
    expect(GHOST_BOX_MIN_PX + LABEL_BLOCK_PX).toBeLessThanOrEqual(slot);
  });

  it('pads the lane map for a 144 px urgent box and its glow: 144 / 2 + 18 <= 90; larger boxes are pushed inward (fast-hero R4)', () => {
    expect((72 * 2) / 2 + 18).toBe(90);
    expect(FIELD_PADDING_X).toBeGreaterThanOrEqual((72 * URGENCY_STYLE.high.scale) / 2 + URGENCY_STYLE.high.glowBlur);
  });

  it('names the seven classes', () => {
    expect(CLASS_NAMES).toEqual({ knock: 'Knock', doorbell: 'Doorbell', alarm: 'Alarm', baby: 'Baby', vehicle: 'Vehicle', voice: 'Voice', other: 'Other' });
  });
});

describe('axis constants (ghost-axis R1.3, R1.5, R2.2)', () => {
  it('has the fixed values', async () => {
    const c = await import('../../src/ghosts/constants');
    expect(c.CENTRE_ZONE_DEG).toBe(15);
    expect(c.AXIS_Y_FROM_BOTTOM_PX).toBe(28);
    expect(c.AXIS_WORD_GAP_PX).toBe(6);
    expect(c.DIVIDER_ALPHA).toBe(0.4);
    expect(c.DIVIDER_DASH).toEqual([4, 6]);
  });

  it('keeps the axis inside the bottom margin and clear of the label blocks', async () => {
    const c = await import('../../src/ghosts/constants');
    // The axis line is above the words, both inside the 40 px margin; the lowest label block ends at the margin's top.
    expect(c.AXIS_Y_FROM_BOTTOM_PX).toBeLessThan(FIELD_BOTTOM_PX);
    expect(c.AXIS_Y_FROM_BOTTOM_PX - c.AXIS_WORD_GAP_PX).toBeGreaterThanOrEqual(13 + 2); // 13 px text under the axis
    expect(c.DIVIDER_ALPHA).toBeLessThanOrEqual(0.5);
  });
});
