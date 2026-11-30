import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_GAP_MS, DEMO_STEPS, planDemo } from '../../src/station/demo';

const params = { seed: 20261130, numRuns: 200 };
const manifest = JSON.parse(readFileSync('public/clips/manifest.json', 'utf8')) as { file: string }[];

describe('the demo (ghost-first R4)', () => {
  it('is a knock on the left, a doorbell on the right and a smoke alarm in the centre, 1200 ms apart', () => {
    expect(DEMO_STEPS).toEqual([
      { clip: 'knock-01', side: 'left' },
      { clip: 'doorbell-01', side: 'right' },
      { clip: 'alarm-smoke-01', side: 'centre' },
    ]);
    expect(DEMO_GAP_MS).toBe(1200);
  });

  it('every clip is in the clip manifest', () => {
    const ids = manifest.map((c) => c.file.replace(/\.wav$/, ''));
    for (const step of DEMO_STEPS) expect(ids).toContain(step.clip);
  });

  it('starts step i at i times the gap, or when the previous run ended if that is later', () => {
    expect(planDemo(0, 1000, 0)).toBe(1000);
    expect(planDemo(1, 1000, 1500)).toBe(2200);
    expect(planDemo(2, 1000, 2900)).toBe(3400);
    expect(planDemo(1, 1000, 2600)).toBe(2600);
  });

  it('property: starts never come before the previous end and never before their slot', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e6 }), fc.array(fc.integer({ min: 1, max: 5000 }), { minLength: 3, maxLength: 3 }), (t0, durations) => {
        let end = 0;
        let last = -Infinity;
        durations.forEach((d, i) => {
          const start = planDemo(i, t0, end);
          expect(start).toBeGreaterThanOrEqual(end);
          expect(start).toBeGreaterThanOrEqual(t0 + i * DEMO_GAP_MS);
          expect(start).toBeGreaterThanOrEqual(last);
          last = start;
          end = start + d;
        });
      }),
      params,
    );
  });
});
