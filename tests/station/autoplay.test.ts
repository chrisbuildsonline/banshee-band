import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AUTOPLAY_KEY, hasAutoplayed, markAutoplayed, shouldAutoplay } from '../../src/station/autoplay';

const params = { seed: 20261203, numRuns: 100 };

function mapStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

const throwing = {
  getItem: (): string | null => {
    throw new Error('blocked');
  },
  setItem: (): void => {
    throw new Error('blocked');
  },
};

describe('shouldAutoplay (demo-autoplay R1.2, R1.3)', () => {
  it('is yes only when nothing speaks against it', () => {
    expect(shouldAutoplay({ reducedMotion: false, interacted: false, paired: false, played: false })).toBe(true);
  });

  it('is no for each reason alone: reduced motion, interacted, paired, played', () => {
    const base = { reducedMotion: false, interacted: false, paired: false, played: false };
    for (const key of Object.keys(base) as (keyof typeof base)[]) expect(shouldAutoplay({ ...base, [key]: true }), key).toBe(false);
  });

  it('property: yes exactly when all four are false (all sixteen inputs)', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), (reducedMotion, interacted, paired, played) => {
        expect(shouldAutoplay({ reducedMotion, interacted, paired, played })).toBe(!reducedMotion && !interacted && !paired && !played);
      }),
      params,
    );
  });
});

describe('the autoplay flag (demo-autoplay R1.4)', () => {
  it('uses the key banshee-band.autoplayed.v1', () => {
    expect(AUTOPLAY_KEY).toBe('banshee-band.autoplayed.v1');
  });

  it('reads false before and true after markAutoplayed, with the value "done"', () => {
    const s = mapStorage();
    expect(hasAutoplayed(s)).toBe(false);
    markAutoplayed(s);
    expect(s.data.get(AUTOPLAY_KEY)).toBe('done');
    expect(hasAutoplayed(s)).toBe(true);
  });

  it('a stored value other than "done" does not count', () => {
    expect(hasAutoplayed(mapStorage({ [AUTOPLAY_KEY]: 'x' }))).toBe(false);
  });

  it('a missing or throwing storage reads as not played and never throws', () => {
    expect(hasAutoplayed(null)).toBe(false);
    expect(hasAutoplayed(throwing)).toBe(false);
    expect(() => markAutoplayed(null)).not.toThrow();
    expect(() => markAutoplayed(throwing)).not.toThrow();
  });
});
