import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The held-out evaluation set (F25): at least 30 real CC0 or public-domain clips, licences noted, none of them the
// demo clips, and a README matrix that matches the last `bun run classify:eval`.
const manifest = JSON.parse(readFileSync('eval/clips/manifest.json', 'utf8')) as { file: string; class: string; source: string; license: string; author: string }[];
const results = JSON.parse(readFileSync('tests/classify/eval-results.json', 'utf8')) as { clips: number; live: { correct: number }; wholeClip: { correct: number }; rows: { file: string }[] };
const demo = (JSON.parse(readFileSync('public/clips/manifest.json', 'utf8')) as { source: string }[]).map((c) => c.source);

describe('evaluation set', () => {
  it('has at least 30 clips, at least 5 per class, each a file with a source and a free licence', () => {
    expect(manifest.length).toBeGreaterThanOrEqual(30);
    for (const cls of ['knock', 'doorbell', 'alarm', 'baby', 'vehicle', 'voice']) expect(manifest.filter((c) => c.class === cls).length, cls).toBeGreaterThanOrEqual(5);
    for (const c of manifest) {
      expect(existsSync(`eval/clips/${c.file}`), c.file).toBe(true);
      expect(c.source, c.file).toMatch(/^https:\/\/(commons\.wikimedia\.org|freesound\.org)\//);
      expect(c.license, c.file).toMatch(/^(CC0( 1\.0)?|Public domain)$/);
      expect(demo, `${c.file} is a demo clip`).not.toContain(c.source);
    }
  });

  it('the results cover every clip, and the README and docs/evaluation.md show the same numbers', () => {
    expect(results.clips).toBe(manifest.length);
    expect(results.rows.map((r) => r.file).sort()).toEqual(manifest.map((c) => c.file).sort());
    const readme = readFileSync('README.md', 'utf8');
    const docs = readFileSync('docs/evaluation.md', 'utf8');
    const block = /<!-- eval:start -->[\s\S]*?<!-- eval:end -->/.exec(docs)?.[0];
    expect(block).toBeDefined();
    expect(readme).toContain(block!);
    expect(block).toContain(`${results.live.correct} of ${results.clips} clips`);
    expect(block).toContain(`${results.wholeClip.correct} of ${results.clips}`);
    expect(readme).toContain('docs/evaluation.md');
  });
});
