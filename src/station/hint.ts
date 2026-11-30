// The first-visit hint (ghost-first R2): one dismissible line instead of an intro that opens by itself. Not a live
// region and it never takes the focus.

/** The hint's sentence. */
export const HINT_TEXT = 'New here? Play the demo, or press Start listening to use your microphone.';

/** What `mountHint` returns. */
export interface Hint {
  /** Removes the hint from the page. Safe to call twice. */
  remove(): void;
}

/**
 * Mounts the hint at the start of `host`: the sentence, a "How it works" secondary pill that calls `onHowItWorks`, and a
 * close button named "Dismiss" that calls `onDismiss`. The caller decides when to show it and what each does.
 */
export function mountHint(host: HTMLElement, options: { onHowItWorks(): void; onDismiss(): void }): Hint {
  const hint = document.createElement('div');
  hint.className = 'bb-station-hint';
  hint.dataset.hint = '';
  const text = document.createElement('p');
  text.className = 'bb-station-hint__text';
  text.textContent = HINT_TEXT;
  const how = document.createElement('button');
  how.type = 'button';
  how.className = 'bb-pill bb-pill--secondary bb-station-hint__how';
  how.textContent = 'How it works';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'bb-station-hint__close';
  close.setAttribute('aria-label', 'Dismiss');
  close.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>';
  hint.append(text, how, close);
  how.addEventListener('click', () => options.onHowItWorks());
  close.addEventListener('click', () => options.onDismiss());
  host.prepend(hint);
  return { remove: () => hint.remove() };
}
