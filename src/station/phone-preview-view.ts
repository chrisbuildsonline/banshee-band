// The phone preview (phone-preview): a large phone beside the canvas in the ghost field card, showing what the phone
// page shows and feels for each alert: the arrow, the class ghost, the words, the buzz as ticks with a playhead, the
// edge flash and, for an urgent alert, the urgent screen. Decoration for sighted visitors: aria-hidden, because the
// alert itself is already announced by the Latest alert. No focusable element.
import { createGlyph } from '../ghosts';
import type { HapticCommand } from '../haptics';
import { idleView, PREVIEW_EDGE_MS, previewView, type PreviewView } from './phone-preview';

const SVG = 'http://www.w3.org/2000/svg';
/** The shortest time the "Buzzing" state shows, so a very short pattern is still seen. */
const MIN_BUZZ_MS = 600;

const ARROW_PATH = {
  left: 'M15 8H3M7 4 3 8l4 4',
  right: 'M1 8h12M9 4l4 4-4 4',
  centre: 'M8 15V3M4 7l4-4 4 4',
} as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The arrow of a view: a stroked arrow for a side or the centre, a dashed ring with a question mark for unknown. */
function arrowOf(arrow: PreviewView['arrow']): SVGSVGElement | null {
  if (arrow === 'none') return null;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('class', 'bb-preview__arrow');
  svg.dataset.arrow = arrow;
  if (arrow === 'unknown') {
    const ring = document.createElementNS(SVG, 'circle');
    ring.setAttribute('cx', '8');
    ring.setAttribute('cy', '8');
    ring.setAttribute('r', '6');
    ring.setAttribute('class', 'bb-preview__ring');
    const q = document.createElementNS(SVG, 'text');
    q.setAttribute('x', '8');
    q.setAttribute('y', '11.5');
    q.setAttribute('text-anchor', 'middle');
    q.setAttribute('class', 'bb-preview__question');
    q.textContent = '?';
    svg.append(ring, q);
    return svg;
  }
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ARROW_PATH[arrow]);
  path.setAttribute('class', 'bb-preview__arrow-path');
  svg.append(path);
  return svg;
}

export interface PhonePreview {
  /** Plays one alert on the preview; `paired` is whether a phone is in the room. */
  show(command: HapticCommand, paired: boolean): void;
  /** Follows the pairing before any alert: only the title changes. */
  setPaired(paired: boolean): void;
}

/** Mounts the preview into `host` (the ghost field card), in its idle state. */
export function mountPhonePreview(host: HTMLElement): PhonePreview {
  const root = el('div', 'bb-preview');
  root.setAttribute('aria-hidden', 'true');
  root.dataset.state = 'idle';
  const edgeLeft = el('span', 'bb-preview__edge bb-preview__edge--left');
  const edgeRight = el('span', 'bb-preview__edge bb-preview__edge--right');
  const title = el('p', 'bb-preview__title');
  const visual = el('div', 'bb-preview__visual');
  const word = el('p', 'bb-preview__word');
  const detail = el('p', 'bb-preview__detail');
  const track = el('div', 'bb-preview__track');
  const buzzing = el('p', 'bb-preview__buzzing', 'Buzzing');
  root.append(edgeLeft, edgeRight, title, visual, word, detail, track, buzzing);
  host.append(root);

  let paired = false;
  let buzzTimer: ReturnType<typeof setTimeout> | undefined;
  let edgeTimer: ReturnType<typeof setTimeout> | undefined;

  function render(v: PreviewView): void {
    title.textContent = v.title;
    word.textContent = v.word;
    detail.textContent = v.detail;
    visual.dataset.arrow = v.arrow;
    if (v.urgency) visual.dataset.urgency = v.urgency;
    else delete visual.dataset.urgency;
    const arrow = arrowOf(v.arrow);
    visual.replaceChildren(...(arrow ? [arrow] : []), createGlyph(v.cls ?? 'other', v.urgency ?? 'low'));
    visual.toggleAttribute('data-idle', v.cls === null);
    // New elements for each alert, so the playhead's animation starts again from the left.
    const ticks = v.ticks.map((t) => {
      const tick = el('span', 'bb-preview__tick');
      tick.style.left = `${t.leftPct}%`;
      tick.style.width = `${t.widthPct}%`;
      return tick;
    });
    const playhead = el('span', 'bb-preview__playhead');
    playhead.style.setProperty('--bb-preview-ms', `${v.totalMs}ms`);
    track.replaceChildren(...ticks, ...(v.cls ? [playhead] : []));
    root.dataset.ticks = String(v.ticks.length);
    root.toggleAttribute('data-urgent', v.urgent);
    if (v.cls) root.dataset.class = v.cls;
    else delete root.dataset.class;
  }

  render(idleView(paired));
  return {
    show(command, isPaired) {
      paired = isPaired;
      const v = previewView(command, paired);
      render(v);
      root.dataset.state = 'buzzing';
      root.dataset.edge = v.edge;
      clearTimeout(buzzTimer);
      clearTimeout(edgeTimer);
      buzzTimer = setTimeout(() => (root.dataset.state = 'done'), Math.max(MIN_BUZZ_MS, v.totalMs));
      edgeTimer = setTimeout(() => (root.dataset.edge = 'none'), PREVIEW_EDGE_MS);
    },
    setPaired(isPaired) {
      paired = isPaired;
      title.textContent = idleView(paired).title;
    },
  };
}
