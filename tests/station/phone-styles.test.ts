import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// station-polish R10: the edge flash bar covers no control of the phone page, so the top bar has the shell's clearance.
const read = (p: string) => readFileSync(resolve(import.meta.dirname, '../..', p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const css = read('src/ui/phone-page.css');
const tokens = read('src/ui/tokens.css');

const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].split(',').map((s) => s.trim()), body: m[2] }));
const decl = (body: string, prop: string) => body.match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+)`))?.[1].trim();
const token = (name: string) => Number(new RegExp(`${name}:\\s*(\\d+)px`).exec(tokens)?.[1]);

describe('the phone page clears the edge flash (R10.1)', () => {
  const clearance = 'calc(var(--bb-space-4) + var(--bb-space-3))';

  it('gives the shell and the top bar the same inline padding, in one rule', () => {
    const shared = rules.find((r) => r.selectors.includes('.bb-phone-page .bb-shell') && r.selectors.includes('.bb-phone-page .bb-topbar'));
    expect(shared, 'one rule for both').toBeDefined();
    expect(decl(shared!.body, 'padding-inline')).toBe(clearance);
  });

  it('is wider than the flash bar on each side', () => {
    const edge = rules.find((r) => r.selectors.includes('.bb-phone__edge'));
    expect(decl(edge!.body, 'width')).toBe('var(--bb-space-4)');
    expect(token('--bb-space-4') + token('--bb-space-3')).toBeGreaterThan(token('--bb-space-4'));
    expect(token('--bb-space-4')).toBe(16);
    expect(token('--bb-space-4') + token('--bb-space-3')).toBe(28);
  });

  it('uses no hard-coded length for it', () => {
    const shared = rules.find((r) => r.selectors.includes('.bb-phone-page .bb-topbar'))!;
    expect(shared.body).not.toMatch(/\d+px/);
  });
});
