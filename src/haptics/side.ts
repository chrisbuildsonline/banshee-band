import type { SoundEvent } from '../events';
import { CENTRE_DEG, LOUDNESS_SIDE_CONFIDENCE, UNCERTAIN_CONFIDENCE } from './constants';
import type { Side } from './types';

/**
 * The side of the sound for the band. A `'gcc-phat'` bearing with a bearing confidence of at least
 * `UNCERTAIN_CONFIDENCE` gives a side: left below `-CENTRE_DEG`, right above `CENTRE_DEG`, centre in
 * between (edges included). A `'loudness'` bearing with a confidence of at least `LOUDNESS_SIDE_CONFIDENCE`
 * gives `'left'` or `'right'` the same way, but never `'centre'`: a level difference alone does not prove
 * "ahead", so inside the centre zone it stays `'unknown'`. Every other input, including source `'none'`,
 * bad numbers or a confidence outside [0, 1], gives `'unknown'`. Never throws.
 */
export function sideOf(event: SoundEvent, bearingConfidence: number): Side {
  const source = event.bearingSource;
  if (source !== 'gcc-phat' && source !== 'loudness') return 'unknown';
  if (!Number.isFinite(bearingConfidence) || bearingConfidence < 0 || bearingConfidence > 1) return 'unknown';
  const d = event.bearingDeg;
  if (d === null || !Number.isFinite(d)) return 'unknown';
  if (source === 'loudness') {
    if (bearingConfidence < LOUDNESS_SIDE_CONFIDENCE) return 'unknown';
    if (d < -CENTRE_DEG) return 'left';
    if (d > CENTRE_DEG) return 'right';
    return 'unknown';
  }
  if (bearingConfidence < UNCERTAIN_CONFIDENCE) return 'unknown';
  if (d < -CENTRE_DEG) return 'left';
  if (d > CENTRE_DEG) return 'right';
  return 'centre';
}
