import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// phone-preview R1, R4, R5: the preview's styles and its wiring in the station.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(readFileSync('src/station/phone-preview.css', 'utf8'));
const tokens = readFileSync('src/ui/tokens.css', 'utf8');
const station = readFileSync('src/station/station.ts', 'utf8');
const card = readFileSync('src/station/phone-card.ts', 'utf8');
const view = readFileSync('src/station/phone-preview-view.ts', 'utf8');

/** The text inside the first `@media <query> { ... }` block, braces matched. */
function media(text: string, query: string): string {
  const start = text.indexOf(`@media ${query}`);
  if (start < 0) return '';
  const open = text.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i);
  }
  return '';
}
const desktop = media(css, '(min-width: 720px)');
const noPref = media(css, '(prefers-reduced-motion: no-preference)');
const reduce = media(css, '(prefers-reduced-motion: reduce)');
const outsideMedia = css.replace(desktop, '').replace(noPref, '').replace(reduce, '');

describe('phone-preview.css (R1)', () => {
  it('is hidden below 720 px and a flex column from 720 px', () => {
    expect(outsideMedia).toMatch(/\.bb-preview\s*\{[^}]*display:\s*none/);
    expect(desktop).toMatch(/\.bb-preview\s*\{[^}]*display:\s*flex/);
  });

  it('gives the card a second column of 240 px (--bb-space-8 * 3.75) from 720 px, with the head across both', () => {
    expect(desktop).toMatch(/\.bb-station-ghosts\[data-card="ghosts"\]\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*calc\(var\(--bb-space-8\)\s*\*\s*3\.75\)/);
    expect(desktop).toMatch(/\.bb-station-ghosts__head\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/);
    expect(desktop).toMatch(/\.bb-preview\s*\{[^}]*grid-column:\s*2/);
  });

  it('uses the one 720 px breakpoint and the reduced-motion queries only', () => {
    const queries = [...css.matchAll(/@media\s*([^{]+)\{/g)].map((m) => m[1].trim());
    for (const q of queries) expect(q).toMatch(/^\((min-width: 720px|prefers-reduced-motion: (no-preference|reduce))\)$/);
  });
});

describe('phone-preview.css (R3, R5)', () => {
  it('uses no colour literal', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });

  it('shows the urgent screen with the phone page pair', () => {
    expect(css).toMatch(/\.bb-preview\[data-urgent\]\s*\{[^}]*--bb-urgent-screen/);
    expect(css).toMatch(/\.bb-preview\[data-urgent\][^{]*\{[^}]*--bb-on-urgent/);
  });

  it('flashes the left and right edge from data-edge (a state, so it works under reduced motion)', () => {
    expect(css).toMatch(/\[data-edge="left"\][^{]*\.bb-preview__edge--left/);
    expect(css).toMatch(/\[data-edge="right"\][^{]*\.bb-preview__edge--right/);
    expect(css).toMatch(/\[data-edge="both"\]/);
  });

  it('keeps every @keyframes, animation and transition inside prefers-reduced-motion: no-preference', () => {
    expect(outsideMedia).not.toMatch(/@keyframes|animation|transition/);
    expect(desktop).not.toMatch(/@keyframes|animation|transition/);
    for (const name of ['bb-preview-playhead', 'bb-preview-shake', 'bb-preview-flash']) expect(noPref).toContain(`@keyframes ${name}`);
  });

  it('times every loop with a motion token of at least 333 ms (under 3 a second)', () => {
    const loops = [...noPref.matchAll(/animation:[^;]*infinite[^;]*;/g)].map((m) => m[0]);
    expect(loops.length).toBeGreaterThanOrEqual(2);
    for (const loop of loops) {
      const name = /var\((--bb-motion-[a-z-]+)\)/.exec(loop)?.[1];
      expect(name, loop).toBeDefined();
      const value = new RegExp(`${name}:\\s*(\\d+)(ms|s);`).exec(tokens);
      expect(value, name).not.toBeNull();
      expect(Number(value![1]) * (value![2] === 's' ? 1000 : 1), name).toBeGreaterThanOrEqual(333);
    }
  });

  it('runs the playhead once over the pattern time, and hides it under reduced motion', () => {
    expect(noPref).toMatch(/\.bb-preview__playhead[^{]*\{[^}]*animation:\s*bb-preview-playhead\s+var\(--bb-preview-ms\)\s+linear\s+1\s+forwards/);
    expect(reduce).toMatch(/\.bb-preview__playhead\s*\{[^}]*display:\s*none/);
  });
});

describe('phone-preview wiring (R1.4, R4, R5.1)', () => {
  it('is aria-hidden and holds no focusable element', () => {
    expect(view).toMatch(/aria-hidden/);
    expect(view).not.toMatch(/tabindex|createElement\('(button|a|input)'\)/i);
  });

  it('sets the edge for 800 ms and the buzz state', () => {
    expect(view).toContain('PREVIEW_EDGE_MS');
    expect(view).toMatch(/data-edge|dataset\.edge/);
    expect(view).toMatch(/dataset\.state/);
    expect(view).toContain('--bb-preview-ms');
  });

  it('is mounted in the ghost field card, fed from the simulator output, and the small mirror is gone', () => {
    expect(station).toMatch(/import \{ mountPhonePreview \} from '\.\/phone-preview-view'/);
    expect(station).toMatch(/import '\.\/phone-preview\.css'/);
    expect(station).toMatch(/mountPhonePreview\(ghostCard\)/);
    expect(station).toMatch(/preview\.show\(command, phoneBand\.output\.available\(\)\)/);
    expect(station).not.toMatch(/phone-mirror|mountPhoneMirror/);
  });

  it('follows the pairing through the phone card, before any alert', () => {
    expect(card).toMatch(/onPaired\?:\s*\(paired: boolean\) => void/);
    expect(card).toMatch(/deps\.onPaired\?\.\(/);
    expect(station).toMatch(/onPaired:\s*\(paired\)\s*=>\s*preview\.setPaired\(paired\)/);
  });
});
