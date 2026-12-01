// A microphone that copies one signal to both channels cannot tell left from right. The live loop watches the
// first second of sound and, if both channels carry the same signal, the station says so once.
import type { StereoFrame } from '../audio';

/** What the Listen card says when the channels match. */
export const MONO_TEXT = 'This microphone sends the same sound on both channels, so it cannot tell left from right. Sounds show as Side unknown.';

/** A frame quieter than this RMS is silence and proves nothing. */
const SILENCE_RMS = 1e-3;
/** The channels count as the same when their difference is at least 60 dB below the sound. */
const SAME_RATIO = 1e-6;

/** Watches stereo frames; `push` returns 'same' or 'different' once, after a second of sound, and null otherwise. */
export function createChannelCheck(): { push(frame: StereoFrame): 'same' | 'different' | null } {
  let loud = 0;
  let energy = 0;
  let diff = 0;
  let done = false;
  return {
    push({ left, right, sampleRate }) {
      if (done || left.length === 0) return null;
      let e = 0;
      let d = 0;
      for (let i = 0; i < left.length; i++) {
        e += left[i] * left[i] + right[i] * right[i];
        d += (left[i] - right[i]) ** 2;
      }
      if (Math.sqrt(e / (2 * left.length)) < SILENCE_RMS) return null;
      loud += left.length;
      energy += e;
      diff += d;
      if (loud < sampleRate) return null;
      done = true;
      return diff <= SAME_RATIO * energy ? 'same' : 'different';
    },
  };
}
