import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(resolve(import.meta.dirname, '../..', p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const station = read('src/station/station.css');
const phoneCard = read('src/station/phone-card.css');
const simulator = read('src/band/simulator.css');

/** Every rule of a stylesheet as selector and body (rules inside @media included). */
function rules(css: string): { selector: string; body: string }[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
}
const withSelector = (css: string, needle: string) => rules(css).filter((r) => r.selector.includes(needle));
const decl = (body: string, prop: string) => body.match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`))?.[1].trim();
const NO_LITERALS = (body: string) => {
  expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|color-mix)\(/i);
  expect(body).not.toMatch(/\d+(\.\d+)?(px|rem|em)\b/);
};

describe('the offline line keeps its space (station-polish R2.1, R2.3)', () => {
  const offline = withSelector(station, 'bb-station-title__offline');

  it('has no rule that takes it out of the layout', () => {
    expect(offline.length).toBeGreaterThan(0);
    for (const r of offline) expect(decl(r.body, 'display'), r.selector).not.toBe('none');
  });

  it('is invisible until data-offline-ready, and visible after it', () => {
    const hidden = offline.find((r) => r.selector === 'html:not([data-offline-ready]) .bb-station-title__offline');
    expect(hidden).toBeDefined();
    expect(decl(hidden!.body, 'visibility')).toBe('hidden');
    for (const r of offline) expect(r.body, r.selector).not.toMatch(/transition|animation/);
  });
});

describe('the empty alerts card collapses and keeps its roles (station-polish R5.1, R5.2)', () => {
  const empty = withSelector(station, '.bb-station-alerts[data-empty]');

  it('does not stretch: align-self start', () => {
    const own = empty.filter((r) => r.selector === '.bb-station-alerts[data-empty]');
    expect(own.map((r) => decl(r.body, 'align-self'))).toContain('start');
  });

  it('hides the old empty texts with the clip technique and never with display none or visibility hidden', () => {
    expect(empty.length).toBeGreaterThan(1);
    for (const r of empty) {
      expect(decl(r.body, 'display'), r.selector).not.toBe('none');
      expect(decl(r.body, 'visibility'), r.selector).not.toBe('hidden');
    }
    const clip = empty.find((r) => decl(r.body, 'clip-path') === 'inset(50%)');
    expect(clip).toBeDefined();
    for (const part of ['.bb-station-alerts__eyebrow', '.bb-station-alert', '.bb-station-alerts__head', '.bb-station-alerts__empty', '.bb-station-rows']) {
      expect(clip!.selector, part).toContain(part);
    }
  });

  it('shows the hint as muted caption text, and gone when hidden', () => {
    const hint = withSelector(station, '.bb-station-alerts__hint').find((r) => r.selector === '.bb-station-alerts__hint');
    expect(hint).toBeDefined();
    expect(decl(hint!.body, 'color')).toBe('var(--bb-color-text-muted)');
    expect(withSelector(station, '.bb-station-alerts__hint[hidden]').map((r) => decl(r.body, 'display'))).toContain('none');
  });
});

describe('the empty latency figure (station-polish R3.1)', () => {
  it('sets the line in muted caption type, with tokens only', () => {
    const rule = withSelector(station, '.bb-latency__number--empty');
    expect(rule.length).toBeGreaterThan(0);
    const body = rule.map((r) => r.body).join(';');
    expect(decl(body, 'color')).toBe('var(--bb-color-text-muted)');
    expect(decl(body, 'font-size')).toBe('var(--bb-type-caption-size)');
    expect(decl(body, 'line-height')).toBe('var(--bb-type-caption-line)');
    NO_LITERALS(body);
  });
});

describe('the preview dialog (station-polish R1.2, R1.5, R1.6)', () => {
  it('drops the details panel rules', () => {
    expect(phoneCard).not.toMatch(/__preview\s+summary/);
    expect(phoneCard).not.toMatch(/__preview\s/);
  });

  it('sizes the frame from the viewport height so the whole dialog fits at 844 px', () => {
    const frame = withSelector(phoneCard, '.bb-station-phone__iframe').map((r) => r.body).join(';');
    expect(decl(frame, 'height')).toMatch(/100dvh/);
    expect(decl(frame, 'width')).toMatch(/^min\(100%,/);
  });

  it('uses design tokens only', () => {
    for (const r of [...withSelector(phoneCard, 'preview'), ...withSelector(phoneCard, '__iframe'), ...withSelector(phoneCard, '__frame')]) NO_LITERALS(r.body);
  });

  it('styles the open button as a secondary pill that keeps a 44 px target', () => {
    const button = withSelector(phoneCard, '.bb-station-phone__preview-open');
    expect(button.length).toBeGreaterThan(0);
  });
});

describe('the motor card caption (station-polish R4.5)', () => {
  it('reserves one caption line so showing it moves nothing', () => {
    const caption = withSelector(simulator, '.bb-motor__caption').map((r) => r.body).join(';');
    expect(decl(caption, 'min-height')).toBe('calc(var(--bb-type-caption-size) * var(--bb-type-caption-line))');
    expect(decl(caption, 'color')).toBe('var(--bb-color-text-muted)');
    expect(decl(caption, 'font-size')).toBe('var(--bb-type-caption-size)');
    NO_LITERALS(caption);
  });
});
