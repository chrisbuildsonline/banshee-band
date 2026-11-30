// The empty ghost field (ghost-first R4): "All quiet", the one-click demo button and what it plays. Real DOM over
// the canvas, so the keyboard and a screen reader reach it; hidden while the field shows a ghost.
import { createGlyph } from '../ghosts';

/** The demo button's two labels. */
export const DEMO_LABEL = 'Play the demo';
export const DEMO_LOADING = 'Loading the sound model';
/** What the demo plays, under the button. */
export const DEMO_NOTE = 'Plays three sample sounds: a knock on the left, a doorbell on the right and a baby crying in the centre.';

/** What `mountEmptyField` returns. */
export interface EmptyField {
  /** The overlay's inner box, the part the atmosphere keeps clear. */
  box: HTMLElement;
  button: HTMLButtonElement;
  /** Shows the loading label (and `aria-disabled`) while the model loads. */
  setLoading(loading: boolean): void;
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
  label.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z" /></svg>';
  const words = document.createElement('span');
  words.textContent = DEMO_LABEL;
  label.append(words);
  button.append(label);
  const note = document.createElement('p');
  note.className = 'bb-station-ghosts__idle-text';
  note.textContent = DEMO_NOTE;
  box.append(glyph, title, button, note);
  overlay.append(box);
  host.append(overlay);

  let loading = false;
  let busy = false;
  const sync = () => {
    words.textContent = loading ? DEMO_LOADING : DEMO_LABEL;
    if (loading || busy) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
  };
  button.addEventListener('click', () => {
    if (!loading && !busy) options.onDemo();
  });
  return {
    box,
    button,
    setLoading(next) {
      loading = next;
      sync();
    },
    setBusy(next) {
      busy = next;
      sync();
    },
  };
}
