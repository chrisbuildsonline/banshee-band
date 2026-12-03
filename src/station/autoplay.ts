// The demo's autoplay (demo-autoplay R1): the pure decision and the once-per-browser flag. The station gathers the
// inputs (the motion preference, a pointer or key press, a saved phone room) and passes the storage in, so this file
// touches no page API.

/** The once-per-browser flag, set to `done` when an autoplay starts. */
export const AUTOPLAY_KEY = 'banshee-band.autoplayed.v1';

/** What a storage must offer; `null` stands for a blocked one. */
export type FlagStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** What speaks for or against playing the demo by itself. */
export interface AutoplayInput {
  /** `prefers-reduced-motion: reduce`. */
  reducedMotion: boolean;
  /** A pointerdown or keydown reached the page before the model was ready. */
  interacted: boolean;
  /** A phone room is saved: a phone is the band. */
  paired: boolean;
  /** The flag is already set: it autoplayed once in this browser. */
  played: boolean;
}

/** True only when none of the four holds. */
export function shouldAutoplay(input: AutoplayInput): boolean {
  return !input.reducedMotion && !input.interacted && !input.paired && !input.played;
}

/** True when the flag is set. A missing or throwing storage reads as not played. */
export function hasAutoplayed(storage: FlagStorage | null): boolean {
  try {
    return storage?.getItem(AUTOPLAY_KEY) === 'done';
  } catch {
    return false;
  }
}

/** Sets the flag; a missing or throwing storage is ignored. */
export function markAutoplayed(storage: FlagStorage | null): void {
  try {
    storage?.setItem(AUTOPLAY_KEY, 'done');
  } catch {
    // Blocked storage: the demo may play again on the next load, which is harmless.
  }
}
