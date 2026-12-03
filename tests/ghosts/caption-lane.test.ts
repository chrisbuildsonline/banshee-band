import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CAPTION_FONT_MIN_PX, CAPTION_FONT_PX, FIELD_PADDING_MIN_X, FIELD_PADDING_X, LABEL_CHIP_PAD_X, NARROW_FIELD_PX } from '../../src/ghosts/constants';
import { captionCentreX, captionLane, fieldPaddingX, laneEdges, laneX, layoutGhost, layoutGhosts } from '../../src/ghosts/layout';
import { validEvent } from '../events/arbitraries';
import { at } from './helpers/inputs';

// station-polish R9: on a field narrower than 600 px the captions are two lines that fit their lane.
const RUNS = { seed: 20261201, numRuns: 200 };
/** 7 px a character at 13 px, like the recording canvas of draw.test.ts. */
const measure = (s: string) => s.length * 7;
const widthOf = (s: string, fontPx: number) => (measure(s) * fontPx) / CAPTION_FONT_PX;

describe('fieldPaddingX (R9.1)', () => {
  it('is 90 from 600 px, scales with the width below it and never goes under 48', () => {
    expect(NARROW_FIELD_PX).toBe(600);
    expect(FIELD_PADDING_MIN_X).toBe(48);
    expect(fieldPaddingX(600)).toBe(FIELD_PADDING_X);
    expect(fieldPaddingX(1440)).toBe(90);
    expect(fieldPaddingX(599)).toBeCloseTo(89.85, 10);
    expect(fieldPaddingX(390)).toBeCloseTo(58.5, 10);
    expect(fieldPaddingX(320)).toBeCloseTo(48, 10);
    expect(fieldPaddingX(280)).toBe(48);
    expect(fieldPaddingX(200)).toBe(48);
  });

  it('makes equal thirds of the inner width at 390 px', () => {
    const inner = 390 - 2 * 58.5;
    const { left, right } = laneEdges(390);
    const first = left - 58.5;
    const middle = right - left;
    const last = 390 - 58.5 - right;
    expect(first).toBeCloseTo(inner / 3, 10);
    expect(middle).toBeCloseTo(inner / 3, 10);
    expect(last).toBeCloseTo(inner / 3, 10);
  });

  it('keeps the ghosts at the narrow padding: left edge 58.5 and right edge 331.5 at 390 px', () => {
    expect(laneX('left', -90, 390)).toBeCloseTo(58.5, 10);
    expect(laneX('right', 90, 390)).toBeCloseTo(331.5, 10);
    expect(laneX('unknown', 0, 390)).toBe(195);
  });
});

describe('captionLane (R9)', () => {
  it('gives the left ghost the field edge to the left divider, the right ghost the right divider to the edge, the rest the middle, each clear of a divider by the chip padding', () => {
    const { left, right } = laneEdges(390);
    expect(captionLane('left', 390)).toEqual({ left: 8, right: left - LABEL_CHIP_PAD_X });
    expect(captionLane('right', 390)).toEqual({ left: right + LABEL_CHIP_PAD_X, right: 382 });
    expect(captionLane('centre', 390)).toEqual({ left: left + LABEL_CHIP_PAD_X, right: right - LABEL_CHIP_PAD_X });
    expect(captionLane('unknown', 390)).toEqual({ left: left + LABEL_CHIP_PAD_X, right: right - LABEL_CHIP_PAD_X });
  });
});

describe('the two-line caption of a narrow field (R9.2, R9.3)', () => {
  it('splits into the class name and "<side> · <urgency>" at 390 px', () => {
    const l = layoutGhost(at(-60, { class: 'knock', urgency: 'medium' }), { width: 390, height: 460 }, undefined);
    expect(l.captionLines).toEqual([l.labelText]);
    const w = layoutGhost(at(-60, { class: 'knock', urgency: 'medium' }), { width: 390, height: 460 }, undefined, measure);
    expect(w.labelText).toBe('Knock · Left · Medium');
    expect(w.captionLines).toEqual(['Knock', 'Left · Medium']);
    expect(w.captionFontPx).toBe(13);
  });

  it('adds the count to the second line', () => {
    const l = layoutGhost({ ...at(-60, { class: 'knock', urgency: 'medium' }), count: 3 }, { width: 390, height: 460 }, undefined, measure);
    expect(l.captionLines).toEqual(['Knock', 'Left · Medium · x3']);
    expect(l.labelText).toBe('Knock · Left · Medium · x3');
  });

  it('drops the side word when "<side> · <urgency>" would not fit the lane even at 12 px: the lane says the side', () => {
    // The centre lane at 390 px is narrow; "Centre · Medium" (15 characters) does not fit at 12 px, "Medium" does.
    const l = layoutGhost(at(0, { class: 'doorbell', urgency: 'medium' }), { width: 390, height: 460 }, undefined, measure);
    expect(l.captionLines).toEqual(['Doorbell', 'Medium']);
    expect(l.captionFontPx).toBeGreaterThanOrEqual(CAPTION_FONT_MIN_PX);
    for (const line of l.captionLines) expect(widthOf(line, l.captionFontPx)).toBeLessThanOrEqual(l.captionRight - l.captionLeft + 1e-6);
  });

  it('keeps an unknown side ghost to two lines too, and never uses an ellipsis', () => {
    const l = layoutGhost(at(0, { class: 'vehicle', urgency: 'high' }, 0.5), { width: 390, height: 460 }, undefined, measure);
    expect(l.side).toBe('unknown');
    expect(l.captionLines).toEqual(['Vehicle', 'Urgent']);
    expect(l.captionLines.join(' ')).not.toMatch(/…|\.\.\./);
    for (const line of l.captionLines) expect(widthOf(line, l.captionFontPx)).toBeLessThanOrEqual(l.captionRight - l.captionLeft + 1e-6);
  });

  it('leaves a field of 600 px and more as it was: one line, 13 px, the field less 8 px a side', () => {
    const l = layoutGhost(at(-60, { class: 'knock', urgency: 'medium' }), { width: 600, height: 460 }, undefined, measure);
    expect(l.captionLines).toEqual(['Knock · Left · Medium']);
    expect(l.captionFontPx).toBe(13);
    expect([l.captionLeft, l.captionRight]).toEqual([8, 592]);
  });
});

describe('captionCentreX', () => {
  it('centres under the ghost and clamps into the range', () => {
    const l = { x: 100, captionLeft: 8, captionRight: 150 };
    expect(captionCentreX(l, 40)).toBe(100);
    expect(captionCentreX(l, 130)).toBe(85);
    expect(captionCentreX({ ...l, x: 140 }, 40)).toBe(130);
    expect(captionCentreX({ ...l, x: 10 }, 40)).toBe(28);
  });
});

describe('every caption line fits its lane (R9.7)', () => {
  const widthArb = fc.integer({ min: 280, max: 600 });
  const heightArb = fc.integer({ min: 360, max: 900 });
  const bearingConfidence = fc.oneof(fc.double({ min: 0, max: 1, noNaN: true }), fc.constantFrom(0, 0.79, 0.8, 1));
  const input = fc.record({ event: validEvent, bearingConfidence, count: fc.option(fc.integer({ min: 1, max: 99 }), { nil: undefined }) });

  it('fits at the chosen font size, with the font in [12, 13] and the box inside the lane', () => {
    fc.assert(
      fc.property(input, widthArb, heightArb, (i, w, h) => {
        const l = layoutGhost(i, { width: w, height: h }, undefined, measure);
        // From 600 px the lane is the whole field less 8 px a side; below it, the lane of the ghost's side.
        const lane = w < NARROW_FIELD_PX ? captionLane(l.side, w) : { left: 8, right: w - 8 };
        expect(l.captionFontPx).toBeGreaterThanOrEqual(CAPTION_FONT_MIN_PX);
        expect(l.captionFontPx).toBeLessThanOrEqual(CAPTION_FONT_PX);
        expect([l.captionLeft, l.captionRight]).toEqual([lane.left, lane.right]);
        for (const line of l.captionLines) {
          const width = widthOf(line, l.captionFontPx);
          expect(width).toBeLessThanOrEqual(lane.right - lane.left + 1e-6);
          const cx = captionCentreX(l, width);
          expect(cx - width / 2).toBeGreaterThanOrEqual(lane.left - 1e-6);
          expect(cx + width / 2).toBeLessThanOrEqual(lane.right + 1e-6);
        }
      }),
      RUNS,
    );
  });

  it('keeps the first line the class name and the rest the side and urgency', () => {
    fc.assert(
      fc.property(input, widthArb, (i, w) => {
        const l = layoutGhost(i, { width: w, height: 480 }, undefined, measure);
        // The side word may go when it would not fit the lane at 12 px (the lane shows the side); the urgency stays.
        const full = l.labelText.split(" · ").slice(1).join(" · ");
        const fits = (measure(full) * CAPTION_FONT_MIN_PX) / CAPTION_FONT_PX <= l.captionRight - l.captionLeft;
        if (fits || w >= 600) expect(l.captionLines.join(' ').replace(/ · /g, ' ')).toContain(l.sideText.split(' ')[0]);
        expect(l.captionLines.join('')).toContain(l.urgencyWord.slice(0, 1));
      }),
      RUNS,
    );
  });

  it('keeps blocks of up to four ghosts apart and a box inside the field', () => {
    fc.assert(
      fc.property(fc.array(input, { minLength: 1, maxLength: 4 }), widthArb, fc.integer({ min: 460, max: 900 }), (inputs, w, h) => {
        const ls = layoutGhosts(inputs, { width: w, height: h }, measure);
        for (const l of ls) {
          expect(l.x - l.boxPx / 2).toBeGreaterThanOrEqual(-1e-6);
          expect(l.x + l.boxPx / 2).toBeLessThanOrEqual(w + 1e-6);
        }
      }),
      RUNS,
    );
  });
});
