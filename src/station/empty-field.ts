// The empty ghost field (ghost-first R4): "All quiet", the one-click demo button and what it plays. Real DOM over
// the canvas, so the keyboard and a screen reader reach it; hidden while the field shows a ghost. While the
// classifier loads the button shows a spinner and "Loading the listener…" (fast-hero R1).
import { createGlyph } from '../ghosts';
import { DEMO_LABEL, DEMO_LOADING, demoView } from './demo-view';

export { DEMO_LABEL, DEMO_LOADING };
/** What the demo plays, under the button. */
export const DEMO_NOTE = 'Plays three sample sounds with simulated sides: a knock on the left, a doorbell on the right and a baby crying in the centre. With two microphones, Start listening measures the side.';

/** What `mountEmptyField` returns. */
export interface EmptyField {
  /** The overlay's inner box, the part the atmosphere keeps clear. */
  box: HTMLElement;
  button: HTMLButtonElement;
  /** Shows the loading state (spinner, words, `aria-busy`, `aria-disabled`) while the classifier loads. */
  setLoading(loading: boolean): void;
  /** The download fraction 0 to 1 while loading: the label shows its percent. */
  setProgress(fraction: number): void;
  /** A press is waiting for the model: the label reads "Starting when ready…". */
  setQueued(queued: boolean): void;
  /** `aria-disabled` while any run is in progress. */
  setBusy(busy: boolean): void;
}

/**
 * Mounts the overlay into `host` (the ghost field's root, over the canvas). Pressing the button calls `onDemo`
 * unless it is `aria-disabled`. The station's CSS hides the overlay while the field lists a ghost.
 */
export function mountEmptyField(host: HTMLElement, options: { onDemo(): void }): EmptyField {
  const overlay = document.createElement('div');
  overlay.className = 'bb-station-ghosts__idle';
  const box = document.createElement('div');
  box.className = 'bb-station-empty';
  const glyph = createGlyph('other', 'low');
  const title = document.createElement('p');
  title.className = 'bb-station-ghosts__idle-title';
  title.textContent = 'All quiet';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bb-shimmer bb-station-empty__demo';
  const label = document.createElement('span');
  label.className = 'bb-shimmer__label';
  const spinner = document.createElement('span');
  spinner.className = 'bb-shimmer__spinner';
  spinner.setAttribute('aria-hidden', 'true');
  const play = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  play.setAttribute('viewBox', '0 0 16 16');
  play.setAttribute('aria-hidden', 'true');
  const playPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  playPath.setAttribute('d', 'M5 3.5v9l7.5-4.5z');
  play.append(playPath);
  const words = document.createElement('span');
  label.append(spinner, play, words);
  button.append(label);
  const note = document.createElement('p');
  note.className = 'bb-station-ghosts__idle-text';
  note.textContent = DEMO_NOTE;
  box.append(glyph, title, button, note);
  overlay.append(box);
  host.append(overlay);

  let loading = false;
  let busy = false;
  let queued = false;
  let progress: number | null = null;
  const sync = () => {
    const view = demoView({ loading, busy, queued, progress });
    words.textContent = view.label;
    spinner.hidden = !view.spinner;
    play.toggleAttribute('hidden', !view.playIcon);
    button.toggleAttribute('data-loading', view.spinner);
    if (view.ariaDisabled) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
    if (view.ariaBusy) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');
  };
  sync();
  button.addEventListener('click', () => {
    // A press while the model loads is the station's to queue (demo-autoplay R3); a second one does nothing.
    if (busy || queued) return;
    options.onDemo();
  });
  return {
    box,
    button,
    setLoading(next) {
      loading = next;
      progress = null;
      sync();
    },
    setProgress(fraction) {
      progress = fraction;
      sync();
    },
    setQueued(next) {
      queued = next;
      sync();
    },
    setBusy(next) {
      busy = next;
      sync();
    },
  };
}
