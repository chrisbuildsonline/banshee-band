import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('../../src/station/station.css'));
const tokens = strip(read('../../src/ui/tokens.css'));

/** The text of the first rule whose selector list contains `selector` exactly, outside any @media block. */
function topLevelRule(source: string, selector: string): string | null {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') {
      if (depth === 0) {
        const head = source.slice(start, i).trim();
        if (!head.startsWith('@') && head.split(',').map((s) => s.trim()).includes(selector)) {
          const end = source.indexOf('}', i);
          return source.slice(i + 1, end);
        }
      }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) start = i + 1;
    }
  }
  return null;
}

/** The body of the `@media (...)` block whose condition is `condition`. */
function media(source: string, condition: string): string {
  const at = source.indexOf(`@media ${condition}`);
  if (at < 0) return '';
  let depth = 0;
  for (let i = source.indexOf('{', at); i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(source.indexOf('{', at) + 1, i);
  }
  return '';
}

describe('the loading ring of the demo button (fast-hero R1)', () => {
  it('is a CSS ring in the accent colour, from tokens only', () => {
    const rule = topLevelRule(css, '.bb-shimmer__spinner');
    expect(rule, 'a .bb-shimmer__spinner rule').not.toBeNull();
    expect(rule).toMatch(/border[^;]*var\(--bb-color-accent\)/);
    expect(rule).toMatch(/border-radius:\s*50%|border-radius:\s*var\(--bb-radius-pill\)/);
    expect(rule).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
  });

  it('turns once per second (the --bb-motion-spin token, 1000ms), only inside no-preference', () => {
    expect(tokens).toMatch(/--bb-motion-spin:\s*1000ms;/);
    const noPref = media(css, '(prefers-reduced-motion: no-preference)');
    expect(noPref).toMatch(/@keyframes bb-spinner-turn/);
    expect(noPref).toMatch(/\.bb-shimmer__spinner\s*\{[^}]*animation:\s*bb-spinner-turn var\(--bb-motion-spin\) linear infinite/);
    // No animation of the spinner and no keyframes outside the no-preference block.
    const outside = css.replace(noPref, '');
    expect(outside).not.toMatch(/@keyframes bb-spinner-turn/);
    expect(outside).not.toMatch(/\.bb-shimmer__spinner\s*\{[^}]*animation:/);
  });

  it('is a still ring under reduced motion: the spin token is 0s', () => {
    expect(media(tokens, '(prefers-reduced-motion: reduce)')).toMatch(/--bb-motion-spin:\s*0s;/);
  });

  it('hides the spinner and the play icon through the hidden attribute', () => {
    expect(css).toMatch(/\.bb-shimmer__spinner\[hidden\][^{]*\{[^}]*display:\s*none/);
    expect(css).toMatch(/\.bb-shimmer__label svg\[hidden\][^{]*\{[^}]*display:\s*none/);
  });
});

describe('the ghost field is the hero (fast-hero R4, R5)', () => {
  it('no longer styles a subtitle under the field title', () => {
    expect(css).not.toMatch(/bb-station-ghosts__note/);
  });

  it('lets the canvas be at least 584 px high on a desktop (space-8 times 9.125, room for a 140 px urgent ghost in three rows) and gives the card 16 px of padding', () => {
    const desktop = media(css, '(min-width: 720px)');
    expect(desktop).toMatch(/\.bb-station-ghosts \.bb-ghost-field__canvas\s*\{[^}]*min-height:\s*calc\(var\(--bb-space-8\) \* 9\.125\)/);
    expect(desktop).toMatch(/\.bb-station-ghosts\s*\{[^}]*padding:\s*var\(--bb-space-4\)/);
  });

  it('keeps the card at its own height with min-height, so the canvas floor never overflows it', () => {
    const desktop = media(css, '(min-width: 720px)');
    expect(desktop).toMatch(/\.bb-station-ghosts\s*\{[^}]*min-height:\s*clamp\(var\(--bb-field-min\)/);
    expect(desktop).not.toMatch(/\.bb-station-ghosts\s*\{[^}]*[^-]height:\s*clamp/);
  });

  it('puts the urgency key and the side-unknown note under the Recent row, in their own grid row, below 720 px hidden', () => {
    const base = topLevelRule(css, '.bb-station-ghosts__foot');
    expect(base).toMatch(/display:\s*none/);
    const desktop = media(css, '(min-width: 720px)');
    expect(desktop).toMatch(/\.bb-station-ghosts__foot\s*\{[^}]*grid-column:\s*1 \/ span 8[^}]*grid-row:\s*5/);
    expect(desktop).toMatch(/\.bb-station-pipeline\s*\{[^}]*grid-row:\s*6/);
  });
});

describe('the first-visit hint on a phone (fast-hero R6)', () => {
  it('is not shown below 720 px, and is a flex row from 720 px', () => {
    const base = topLevelRule(css, '.bb-station-hint');
    expect(base).toMatch(/display:\s*none/);
    expect(media(css, '(min-width: 720px)')).toMatch(/\.bb-station-hint\s*\{[^}]*display:\s*flex/);
  });
});
