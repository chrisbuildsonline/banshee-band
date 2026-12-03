import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Magic UI effects (round 5): every animation only without reduced motion, none faster than three times a second,
// tokens only.
const css = readFileSync('src/ui/magic.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = readFileSync('src/ui/tokens.css', 'utf8');
const noPref = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'));

describe('magic.css (round 5)', () => {
  it('keeps every @keyframes and animation inside prefers-reduced-motion: no-preference', () => {
    const outside = css.slice(0, css.indexOf('@media (prefers-reduced-motion: no-preference)'));
    expect(outside).not.toMatch(/@keyframes|animation/);
    for (const name of ['bb-blur-fade', 'bb-field-ripple', 'bb-shine']) expect(noPref).toContain(`@keyframes ${name}`);
    // The mini phone mirror moved to the phone preview (phone-preview R1.4): its keyframes are no longer here.
    expect(css).not.toMatch(/bb-mirror/);
  });

  it('times every loop with a motion token of at least 333 ms (under 3 a second)', () => {
    const used = [...noPref.matchAll(/animation:[^;]*var\((--bb-motion-[a-z-]+)\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThanOrEqual(4);
    for (const name of used) {
      const value = new RegExp(`${name}:\\s*(\\d+)(ms|s);`).exec(tokens);
      expect(value, name).not.toBeNull();
      const ms = Number(value![1]) * (value![2] === 's' ? 1000 : 1);
      expect(ms, name).toBeGreaterThanOrEqual(333);
    }
  });

  it('uses no colour literal', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });
});
