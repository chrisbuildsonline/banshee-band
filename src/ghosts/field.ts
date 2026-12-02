import { excludedRects, flashStrength, PARTICLE_FLASH_MS, type Rect } from './atmosphere';
import { LABEL_HEIGHT_PX, CAPTION_FONT_PX } from './constants';
import { drawField, labelFont, parseDurationMs, type FieldColours } from './draw';
import { acceptInput } from './input';
import { sideOf } from '../haptics';
import { captionCentreX, labelTop, layoutGhosts } from './layout';
import { createGhostSet, resolveTtl } from './life';
import { boxText, canvasSummary, dataX, EMPTY_TEXT, listItemText } from './text';
import { trailAlpha } from './trail';
import type { FieldSize, GhostField, GhostFieldOptions, GhostLayout } from './types';
import './field.css';

/** A repeat this soon after the newest ghost of the same class and side merges into it, ms. */
export const MERGE_MS = 10_000;
const GLOW_TOKENS = ['--bb-ghost-glow-1', '--bb-ghost-glow-2', '--bb-ghost-glow-3', '--bb-urgent-glow'];
/** The atmosphere loop draws at most this often, ms (30 frames a second). */
const FRAME_MS = 33;
/** Space kept clear around text, px. */
const TEXT_PAD_PX = 8;
let fieldCount = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Colours, font and drift period from the tokens on the canvas. A missing token falls back to a plain neutral here only. */
function readColours(canvas: HTMLCanvasElement): FieldColours {
  const style = getComputedStyle(canvas);
  const read = (name: string) => style.getPropertyValue(name).trim();
  const colour = (name: string) => read(name) || '#000';
  return {
    fill: colour('--bb-ghost-fill'),
    outline: colour('--bb-ghost-outline'),
    glow: Object.fromEntries(GLOW_TOKENS.map((t) => [t, colour(t)])),
    text: colour('--bb-color-text'),
    muted: colour('--bb-color-text-muted'),
    border: colour('--bb-color-border'),
    surface: colour('--bb-color-surface'),
    urgentFill: colour('--bb-urgent-fill'),
    urgentOutline: colour('--bb-urgent-outline'),
    font: read('--bb-font-family') || 'sans-serif',
    driftMs: parseDurationMs(read('--bb-motion-ghost-drift')),
  };
}

/**
 * Mounts a ghost field into `container`: a transparent canvas (`role="img"`, labelled with a summary of
 * the live ghosts) and, under it, a "Now:" list with one item per ghost. Up to four ghosts, newest on the
 * top row; each lives `ttlMs` (default 8000). With `trail` the latest ghost stays, older ones dim by age and the
 * list says "Recent:". Under reduced motion nothing animates and no animation frame is requested. Holds no
 * focusable element and no live region.
 */
export function mountGhostField(container: HTMLElement, options: GhostFieldOptions = {}): GhostField {
  const trail = options.trail === true;
  const withAtmosphere = options.atmosphere === true;
  const seed = options.seed ?? 1;
  const ttl = resolveTtl(options.ttlMs);
  const heading = trail ? 'Recent:' : 'Now:';
  const set = createGhostSet(ttl, trail);
  const id = `bb-ghost-now-${++fieldCount}`;

  const root = el('div', 'bb-ghost-field');
  const canvas = el('canvas', 'bb-ghost-field__canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', EMPTY_TEXT);
  const listBox = el('div', 'bb-ghost-field__list');
  const now = el('p', 'bb-ghost-field__now', heading);
  now.id = id;
  const list = el('ul', 'bb-ghost-field__items');
  list.setAttribute('aria-labelledby', id);
  listBox.append(now, list);
  root.append(canvas, listBox);
  container.append(root);

  const ctx = canvas.getContext('2d');
  const paths = new Map<string, Path2D>();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  let colours = readColours(canvas);
  let size: FieldSize = { width: canvas.clientWidth, height: canvas.clientHeight };
  let dpr = 0;
  let layouts: GhostLayout[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let destroyed = false;
  // Atmosphere: the clock's start, the sounds that flash the motes, the text rectangles to keep clear, and
  // whether the canvas is on screen.
  const born = performance.now();
  let flashes: { at: number; strength: number }[] = [];
  let exclude: Rect[] = [];
  let inView = true;
  let lastFrame = 0;

  const motionAllowed = () => !reduce.matches;
  /** The loop runs for moving ghosts, or for the atmosphere while the field is on screen in a visible page. */
  const wantsLoop = () =>
    !destroyed && motionAllowed() && (set.items().length > 0 || (withAtmosphere && inView && document.visibilityState !== 'hidden'));

  function fitBackingStore(): void {
    const ratio = window.devicePixelRatio || 1;
    const w = Math.round(size.width * ratio);
    const h = Math.round(size.height * ratio);
    if (ratio === dpr && canvas.width === w && canvas.height === h) return;
    dpr = ratio;
    canvas.width = w;
    canvas.height = h;
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(at: number = performance.now()): void {
    if (destroyed || !ctx || size.width <= 0 || size.height <= 0) return;
    fitBackingStore();
    const items = set.items();
    drawField(ctx, {
      size,
      dpr,
      colours,
      ghosts: layouts.map((layout, i) => ({
        layout,
        shownAt: items[i].shownAt,
        expiresAt: items[i].expiresAt,
        seq: items[i].seq,
        bodyAlpha: trail ? trailAlpha(i, at - items[i].shownAt, ttl) : 1,
        latest: i === 0,
        urgency: items[i].input.event.urgency,
      })),
      now: at,
      motion: motionAllowed(),
      paths,
      atmosphere: withAtmosphere ? { tSec: (at - born) / 1000, seed, flash: flashNow(at), exclude } : undefined,
    });
  }

  /** The motes' brightness now: the strongest recent sound, fading over `PARTICLE_FLASH_MS`. */
  function flashNow(at: number): number {
    flashes = flashes.filter((f) => at - f.at < PARTICLE_FLASH_MS);
    return flashes.reduce((m, f) => Math.max(m, f.strength * (1 - (at - f.at) / PARTICLE_FLASH_MS)), 0);
  }

  /** The text the atmosphere keeps clear: each ghost's label lines and the overlay's box while shown. Read on change only. */
  function updateExclude(): void {
    if (!withAtmosphere) return;
    const blocks: Rect[] = layouts.map((l) => {
      const width = Math.max(0, ...l.captionLines.map((line) => measureAt(line, l.captionFontPx)));
      const top = labelTop(l);
      return { x: captionCentreX(l, width) - width / 2, y: top, width, height: l.captionLines.length * LABEL_HEIGHT_PX };
    });
    let overlay: Rect | null = null;
    const o = options.overlay?.();
    if (o && o.isConnected && o.getClientRects().length > 0) {
      const a = o.getBoundingClientRect();
      const c = canvas.getBoundingClientRect();
      overlay = { x: a.left - c.left, y: a.top - c.top, width: a.width, height: a.height };
    }
    exclude = excludedRects(blocks, overlay, TEXT_PAD_PX);
  }

  /** Label widths as drawn: the canvas's own measure in the label font (13 px; the layout scales it for a smaller font). */
  function measure(text: string): number {
    return measureAt(text, CAPTION_FONT_PX);
  }

  /** The width of a label line at a font size, as the canvas measures it. */
  function measureAt(text: string, px: number): number {
    if (!ctx) return 0;
    ctx.font = labelFont(colours.font, px);
    return ctx.measureText(text).width;
  }

  /** The caption's data attributes: its lines, font size, lane range and the x range of every line (field px, 2 decimals). */
  function setCaptionData(li: HTMLElement, l: GhostLayout): void {
    li.dataset.caption = l.captionLines.join('\n');
    li.dataset.captionFont = String(l.captionFontPx);
    li.dataset.captionRange = `${Number(l.captionLeft.toFixed(2))},${Number(l.captionRight.toFixed(2))}`;
    // As drawn: every line on the widest line's centre, inside the lane (the lane already leaves room for the chip).
    const widths = l.captionLines.map((line) => measureAt(line, l.captionFontPx));
    const x = captionCentreX(l, Math.max(0, ...widths));
    const boxes = widths.map((w) => [Number((x - w / 2).toFixed(2)), Number((x + w / 2).toFixed(2))]);
    li.dataset.captionBoxes = JSON.stringify(boxes);
  }

  function relayout(): void {
    layouts = layoutGhosts(set.items().map((g) => g.input), size, measure);
    list.querySelectorAll<HTMLElement>('li[data-class]').forEach((li, i) => {
      if (!layouts[i]) return;
      li.dataset.x = dataX(layouts[i].x, size.width);
      li.dataset.box = boxText(layouts[i].boxPx);
      setCaptionData(li, layouts[i]);
    });
  }

  function updateText(): void {
    const items = set.items();
    const texts = items.map((g, i) => ({ cls: g.input.event.class, side: layouts[i].side, urgency: g.input.event.urgency, count: g.count }));
    canvas.setAttribute('aria-label', canvasSummary(texts, heading));
    if (texts.length === 0) {
      list.replaceChildren(el('li', 'bb-ghost-field__item bb-ghost-field__item--empty', EMPTY_TEXT));
      return;
    }
    list.replaceChildren(
      ...texts.map((t, i) => {
        const li = el('li', 'bb-ghost-field__item', listItemText(t.cls, t.side, t.urgency, t.count));
        li.dataset.class = t.cls;
        li.dataset.side = t.side;
        li.dataset.urgency = t.urgency;
        li.dataset.x = dataX(layouts[i].x, size.width);
        li.dataset.box = boxText(layouts[i].boxPx);
        setCaptionData(li, layouts[i]);
        return li;
      }),
    );
  }

  function stopLoop(): void {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  // One stable callback per field, so each frame re-registers the same function. At most 30 draws a second.
  const tick = (t: number): void => {
    frame = 0;
    if (!wantsLoop()) return;
    if (t - lastFrame >= FRAME_MS) {
      lastFrame = t;
      draw();
    }
    frame = requestAnimationFrame(tick);
  };

  function startLoop(): void {
    if (frame || !wantsLoop()) return;
    frame = requestAnimationFrame(tick);
  }

  function scheduleExpiry(): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    const nowMs = performance.now();
    let next = set.nextExpiry();
    // Trail: one more wake-up when the latest ghost turns old, to redraw it at the faintest step.
    const latest = set.items()[0];
    if (trail && latest && latest.shownAt + ttl > nowMs) next = Math.min(next ?? Infinity, latest.shownAt + ttl + 1);
    if (next !== null && Number.isFinite(next)) timer = setTimeout(onExpiry, Math.max(0, next - nowMs));
  }

  function onSetChange(): void {
    relayout();
    updateText();
    updateExclude();
    scheduleExpiry();
    draw();
    if (!wantsLoop()) stopLoop();
    else startLoop();
    options.onChange?.(layouts.map((l) => ({ ...l })));
  }

  function onExpiry(): void {
    timer = undefined;
    if (set.prune(performance.now())) onSetChange();
    else {
      draw();
      scheduleExpiry();
    }
  }

  function onResize(): void {
    const next = { width: canvas.clientWidth, height: canvas.clientHeight };
    if (next.width === size.width && next.height === size.height && dpr === window.devicePixelRatio) return;
    size = next;
    colours = readColours(canvas);
    relayout();
    updateExclude();
    draw();
  }

  function onColours(): void {
    colours = readColours(canvas);
    draw();
  }

  function onMotionChange(): void {
    if (!motionAllowed()) stopLoop();
    colours = readColours(canvas);
    draw();
    startLoop();
  }

  const resizeObserver = new ResizeObserver(onResize);
  resizeObserver.observe(canvas);
  // The atmosphere sleeps off screen and in a hidden tab.
  const viewObserver = new IntersectionObserver((entries) => {
    inView = entries.some((e) => e.isIntersecting);
    if (wantsLoop()) startLoop();
    else stopLoop();
  });
  if (withAtmosphere) viewObserver.observe(canvas);
  const onVisibility = () => (wantsLoop() ? startLoop() : stopLoop());
  document.addEventListener('visibilitychange', onVisibility);
  const themeObserver = new MutationObserver(onColours);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  dark.addEventListener('change', onColours);
  reduce.addEventListener('change', onMotionChange);
  updateText();
  draw();
  startLoop();

  return {
    show(input) {
      if (destroyed) return false;
      const accepted = acceptInput(input);
      if (!accepted) return false;
      const at = performance.now();
      // In trail mode a repeat of the newest ghost (same class, same side, within MERGE_MS) joins it as "x2"
      // instead of stacking a copy: a knock that goes on is one ghost, not four.
      const newest = set.items()[0];
      const same =
        trail &&
        newest !== undefined &&
        at - newest.shownAt < MERGE_MS &&
        newest.input.event.class === accepted.event.class &&
        sideOf(newest.input.event, newest.input.bearingConfidence) === sideOf(accepted.event, accepted.bearingConfidence);
      if (same) set.repeat(accepted, at);
      else set.add(accepted, at);
      flashes.push({ at, strength: flashStrength(accepted.event.loudnessDb) });
      onSetChange();
      return true;
    },
    clear() {
      if (destroyed) return;
      const had = set.items().length > 0;
      set.clear();
      if (had) onSetChange();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      stopLoop();
      resizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      themeObserver.disconnect();
      dark.removeEventListener('change', onColours);
      reduce.removeEventListener('change', onMotionChange);
      root.remove();
    },
    ghosts: () => layouts.map((l) => ({ ...l })),
    refreshOverlay() {
      updateExclude();
      draw();
    },
  };
}
