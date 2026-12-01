import { describe, expect, it } from 'vitest';
import { createChannelCheck, MONO_TEXT } from '../../src/station/mono';

const frame = (left: Float32Array, right: Float32Array) => ({ left, right, sampleRate: 16000, startSample: 0, startSec: 0 });
const tone = (n: number, amp = 0.2, phase = 0) => new Float32Array(n).map((_, k) => amp * Math.sin(k / 5 + phase));

describe('createChannelCheck', () => {
  it('says "same" once after a second of sound with equal channels, then nothing more', () => {
    const check = createChannelCheck();
    const a = tone(4000);
    expect([1, 2, 3].map(() => check.push(frame(a, a)))).toEqual([null, null, null]);
    expect(check.push(frame(a, a))).toBe('same');
    expect(check.push(frame(a, a))).toBeNull();
  });

  it('says "different" when the channels differ, and never "same" afterwards', () => {
    const check = createChannelCheck();
    const verdicts = [0, 1, 2, 3, 4].map(() => check.push(frame(tone(4000), tone(4000, 0.1, 1))));
    expect(verdicts.filter(Boolean)).toEqual(['different']);
    expect(check.push(frame(tone(4000), tone(4000)))).toBeNull();
  });

  it('ignores silence, so a quiet room proves nothing', () => {
    const check = createChannelCheck();
    const quiet = new Float32Array(16000);
    for (let i = 0; i < 10; i++) expect(check.push(frame(quiet, quiet))).toBeNull();
  });

  it('counts tiny dither as the same signal (below -60 dB of the sound)', () => {
    const check = createChannelCheck();
    const a = tone(16000);
    const b = a.map((v, k) => v + (k % 2 ? 1e-5 : -1e-5));
    expect(check.push(frame(a, b))).toBe('same');
  });

  it('says it in words a person can act on', () => {
    expect(MONO_TEXT).toMatch(/same sound on both channels/);
    expect(MONO_TEXT).toMatch(/cannot tell left from right/);
  });
});
