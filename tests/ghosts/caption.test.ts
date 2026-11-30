import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { wrapCaption } from '../../src/ghosts/caption';

/** A monospace stand-in for `measureText`: 7 px per character. */
const mono = (s: string) => s.length * 7;
/** The text without separators and spaces, so lines can be compared with the caption they came from. */
const bare = (s: string) => s.replace(/[\s·]+/g, '');

describe('wrapCaption (listening-station R19.4)', () => {
  it('keeps a caption that fits on one line, unchanged', () => {
    expect(wrapCaption('Knock · Left · Medium', 400, mono)).toEqual(['Knock · Left · Medium']);
  });

  it('breaks at the separators first, and drops the separator at the break', () => {
    // 50 characters = 350 px; each part fits in 210 px.
    expect(wrapCaption('Smoke detector, smoke alarm · Side unknown · Urgent', 210, mono)).toEqual(['Smoke detector, smoke alarm', 'Side unknown · Urgent']);
  });

  it('keeps parts together on a line while they fit', () => {
    expect(wrapCaption('Vehicle horn · Right · Medium', 140, mono)).toEqual(['Vehicle horn · Right', 'Medium']);
    expect(wrapCaption('Vehicle horn · Right · Medium', 133, mono)).toEqual(['Vehicle horn', 'Right · Medium']);
  });

  it('breaks a part that is too wide between words', () => {
    expect(wrapCaption('Vehicle horn, car horn, honking · Right · Medium', 112, mono)).toEqual(['Vehicle horn,', 'car horn,', 'honking', 'Right · Medium']);
  });

  it('breaks inside a word only when one word is wider than a line', () => {
    expect(wrapCaption('Supercalifragilistic · Left', 70, mono)).toEqual(['Supercalif', 'ragilistic', 'Left']);
  });

  it('never adds an ellipsis or drops text', () => {
    const lines = wrapCaption('Crying, sobbing · Right · Urgent', 60, mono);
    expect(lines.join('')).not.toContain('…');
    expect(bare(lines.join(''))).toBe(bare('Crying, sobbing · Right · Urgent'));
  });

  it('returns one line for an empty caption and for a measure that never overflows', () => {
    expect(wrapCaption('', 100, mono)).toEqual(['']);
    expect(wrapCaption('Knock · Left · Medium', 10, () => 0)).toEqual(['Knock · Left · Medium']);
  });

  const word = fc.stringMatching(/^[A-Za-z,]{1,14}$/);
  const part = fc.array(word, { minLength: 1, maxLength: 4 }).map((w) => w.join(' '));
  const caption = fc.array(part, { minLength: 1, maxLength: 4 }).map((p) => p.join(' · '));

  it('property: the lines give the caption back, each fits, none is empty or padded, no ellipsis', () => {
    fc.assert(
      fc.property(caption, fc.integer({ min: 7, max: 400 }), (text, max) => {
        const lines = wrapCaption(text, max, mono);
        expect(bare(lines.join(''))).toBe(bare(text));
        for (const line of lines) {
          expect(mono(line)).toBeLessThanOrEqual(max);
          expect(line).not.toBe('');
          expect(line).toBe(line.trim());
          expect(line).not.toMatch(/^·|·$/);
          expect(line).not.toContain('…');
        }
        if (mono(text) <= max) expect(lines).toEqual([text]);
      }),
    );
  });

  it('property: a part that fits a line is never split between lines', () => {
    fc.assert(
      fc.property(caption, fc.integer({ min: 7, max: 400 }), (text, max) => {
        const lines = wrapCaption(text, max, mono);
        for (const p of text.split(' · ')) {
          if (mono(p) <= max) expect(lines.some((line) => line.split(' · ').includes(p))).toBe(true);
        }
      }),
    );
  });
});
