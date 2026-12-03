// The Stop demo pill (demo-autoplay R2): a secondary pill with a stop square, in the ghost field's head while the
// demo plays. Pressing it asks the demo to stop after the current step; the station hides it when the demo ends.

/** What `mountDemoStop` returns. */
export interface DemoStop {
  button: HTMLButtonElement;
  /** Shows the pill, ready to press. */
  show(): void;
  /** Hides the pill. */
  hide(): void;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Mounts the hidden pill into `host`; a press calls `onStop` once per demo (a second press does nothing). */
export function mountDemoStop(host: HTMLElement, options: { onStop(): void }): DemoStop {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bb-pill bb-pill--secondary bb-station-demo-stop';
  const glyph = document.createElementNS(SVG, 'svg');
  glyph.setAttribute('viewBox', '0 0 16 16');
  glyph.setAttribute('aria-hidden', 'true');
  const square = document.createElementNS(SVG, 'rect');
  square.setAttribute('x', '3.5');
  square.setAttribute('y', '3.5');
  square.setAttribute('width', '9');
  square.setAttribute('height', '9');
  square.setAttribute('rx', '1');
  glyph.append(square);
  button.append(glyph, 'Stop demo');
  button.hidden = true;
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    // Told once: the demo ends after its current step, and the pill goes with it.
    button.setAttribute('aria-disabled', 'true');
    options.onStop();
  });
  host.append(button);
  return {
    button,
    show() {
      button.removeAttribute('aria-disabled');
      button.hidden = false;
    },
    hide() {
      button.hidden = true;
    },
  };
}
