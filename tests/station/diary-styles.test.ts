import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const diaryCss = strip(read('../../src/station/diary.css'));
const stationCss = strip(read('../../src/station/station.css'));
const stationTs = read('../../src/station/station.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const viewTs = read('../../src/station/diary-view.ts');

/** Every rule of a stylesheet as selector and body. */
function rules(css: string): { selector: string; body: string }[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
}
const decl = (body: string, prop: string) => body.match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`))?.[1].trim();
/** The station stylesheet from its 720 px block to the end (the block is the last in the file). */
const desktop = stationCss.slice(stationCss.indexOf('@media (min-width: 720px)'));

describe('the diary styles (R7.2)', () => {
  it('has rules', () => {
    expect(rules(diaryCss).length).toBeGreaterThan(5);
  });

  it('uses design tokens only: no colour, size or time literal', () => {
    for (const r of rules(diaryCss)) {
      expect(r.body, r.selector).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|color-mix)\(/i);
      expect(r.body, r.selector).not.toMatch(/\d+(\.\d+)?(px|rem|em|ms|s)\b/);
    }
  });

  it('has no animation, transition or keyframes', () => {
    expect(diaryCss).not.toMatch(/animation|transition|@keyframes/);
  });

  it('draws the unknown side with a dashed outline', () => {
    const dashed = rules(diaryCss).filter((r) => r.selector.includes('[data-side="unknown"]') && r.selector.includes('data-part="stroke"'));
    expect(dashed.length).toBeGreaterThan(0);
    expect(decl(dashed[0].body, 'stroke-dasharray')).toMatch(/^\d+(\.\d+)? \d+(\.\d+)?$/);
  });

  it('places an item by its time with the --bb-diary-at property', () => {
    const item = rules(diaryCss).filter((r) => r.body.includes('--bb-diary-at'));
    expect(item.length).toBeGreaterThan(0);
    expect(decl(item[0].body, 'left')).toMatch(/calc\(var\(--bb-diary-at\) \*/);
  });
});

describe('the diary in the station grid (R7.1)', () => {
  it('spans the full width in row 6 from 720 px, above the Pipeline card in row 7', () => {
    const diary = rules(desktop).find((r) => r.selector === '.bb-station-diary');
    expect(diary).toBeDefined();
    expect(decl(diary!.body, 'grid-column')).toBe('1 / -1');
    expect(decl(diary!.body, 'grid-row')).toBe('6');
    const pipeline = rules(desktop).filter((r) => r.selector === '.bb-station-pipeline').map((r) => r.body).join(';');
    expect(decl(pipeline, 'grid-row')).toBe('7');
  });
});

describe('the diary in the station (R6.1, R6.2, R7.1)', () => {
  it('mounts the card before the Pipeline card and puts it in the page after it', () => {
    expect(stationTs).toMatch(/card\('section', 'bb-card bb-station-diary', 'diary'\)/);
    expect(stationTs).toMatch(/root\.append\(controls, stage, side, diaryCard, pipelineCard\)/);
    expect(stationTs).toMatch(/mountDiary\(diaryCard, \{ storage: browserStorage\(\)/);
  });

  it('adds an entry in show() after the muted check, with the side from sideOf', () => {
    const show = stationTs.slice(stationTs.indexOf('function show('));
    const muted = show.indexOf('isMuted(result.decision)');
    const add = show.indexOf('diary.add(');
    expect(muted).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(muted);
    expect(show.slice(add, add + 200)).toMatch(/side: sideOf\(result\.event, bearingConfidence\)/);
  });
});

describe('the diary view (R7.3, R7.5)', () => {
  it('makes no network request and logs nothing', () => {
    expect(viewTs).not.toMatch(/\bfetch\b|XMLHttpRequest|WebSocket|EventSource|sendBeacon|console\./);
  });

  it('hides the glyph from screen readers by using createGlyph and gives each item its text', () => {
    expect(viewTs).toMatch(/createGlyph\(/);
    expect(viewTs).toMatch(/entryText\(/);
  });
});
