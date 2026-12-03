// What the demo button shows (fast-hero R1): the words, the spinner, the play icon and the ARIA state for each of
// its states, as pure data. `empty-field.ts` renders it; the station uses the one loading wording everywhere.

/** The demo button's label when the model is ready. */
export const DEMO_LABEL = 'Play the demo';
/** The one wording for "the model is loading": the demo button, the Try a sound message and the Listen message. */
export const DEMO_LOADING = 'Loading the listener…';
/** The same words as a message of the Try a sound and Listen cards. */
export const LOADING_LISTENER = DEMO_LOADING;
/** The button's label when a press was queued while the model loads (demo-autoplay R3). */
export const DEMO_QUEUED = 'Starting when ready…';

/** The loading words with the download percent when a fraction is known: "Loading the listener… 45%". */
export function loadingText(progress?: number | null): string {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) return DEMO_LOADING;
  return `${DEMO_LOADING} ${Math.floor(Math.min(1, Math.max(0, progress)) * 100)}%`;
}

/** The state the demo button reflects. */
export interface DemoState {
  /** The classifier is loading (the preload, or a retry after a failure). */
  loading: boolean;
  /** Any run (the demo or a chip) is in progress. */
  busy: boolean;
  /** The download fraction 0 to 1 while loading, when known. Ignored when not loading. */
  progress?: number | null;
  /** A demo press is waiting for the model. Ignored when not loading. */
  queued?: boolean;
}

/** How the demo button looks and what it tells assistive technology. */
export interface DemoView {
  label: string;
  /** A ring that turns (still under reduced motion) instead of the play icon. */
  spinner: boolean;
  playIcon: boolean;
  /** `aria-disabled="true"`: a press does nothing. The button is never `disabled`, so the focus is kept. */
  ariaDisabled: boolean;
  /** `aria-busy="true"` only while the model loads. */
  ariaBusy: boolean;
}

/** The demo button for a state: loading shows the spinner and words and no play icon; a run only disables it. */
export function demoView(state: DemoState): DemoView {
  return {
    label: state.loading ? (state.queued ? DEMO_QUEUED : loadingText(state.progress)) : DEMO_LABEL,
    spinner: state.loading,
    playIcon: !state.loading,
    ariaDisabled: state.loading || state.busy,
    ariaBusy: state.loading,
  };
}
