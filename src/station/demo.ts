// The one-click demo of the empty ghost field (ghost-first R4): three sample clips through the real pipeline,
// as data plus a pure schedule. The station runs each step with the same run a chip uses.
import type { TrySide } from './types';

/** One demo step: a clip id of public/clips/manifest.json and the side it is played from. */
export interface DemoStep {
  clip: string;
  side: TrySide;
}

/**
 * A knock on the left, a doorbell on the right, a baby crying in the centre (urgent, so it pulses). Not the smoke
 * alarm: a steady tone sounds alike on both channels, so its honest side is "unknown", which is a poor first ghost.
 */
export const DEMO_STEPS: readonly DemoStep[] = Object.freeze([
  Object.freeze({ clip: 'knock-01', side: 'left' as const }),
  Object.freeze({ clip: 'doorbell-01', side: 'right' as const }),
  Object.freeze({ clip: 'baby-cry-01', side: 'centre' as const }),
]);

/** Time from one step's start to the next, ms. */
export const DEMO_GAP_MS = 1200;

/** When step `index` starts: its slot `demoStartMs + index * gapMs`, or when the previous run ended if later. */
export function planDemo(index: number, demoStartMs: number, previousEndMs: number, gapMs: number = DEMO_GAP_MS): number {
  return Math.max(demoStartMs + index * gapMs, previousEndMs);
}
