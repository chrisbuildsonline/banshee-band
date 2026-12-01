import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(fileURLToPath(new URL('../../src/station/station.css', import.meta.url)), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

describe('station ghost field backdrop (ghost-axis R1.1)', () => {
  it('has no sonar rings: no repeating-radial-gradient anywhere in the station styles', () => {
    expect(/repeating-radial-gradient/.test(code)).toBe(false);
  });

  it('gives the ghost field canvas no background image', () => {
    const rules = [...code.matchAll(/\.bb-station-ghosts\s+\.bb-ghost-field__canvas\s*\{([^}]*)\}/g)].map((m) => m[1]);
    expect(rules.length).toBeGreaterThan(0);
    for (const body of rules) expect(/background(-image)?\s*:/.test(body), body).toBe(false);
  });

  it('no longer describes the canvas as sitting on sonar rings or a listener mark', () => {
    expect(/sonar/i.test(css)).toBe(false);
    expect(/listener mark/i.test(css)).toBe(false);
  });
});
