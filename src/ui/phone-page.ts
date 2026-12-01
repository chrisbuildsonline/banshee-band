// The phone band page (phone-band R10, R11): this phone joins the station's room with the band key from the QR
// code, buzzes each alert (the class rhythm after a side cue of ticks), shows the class ghost with a big arrow to
// the side, flashes the screen edge on that side, and says it in words. One tap is needed before a page may
// vibrate. Nothing is stored; only /relay/ of this origin is called.
import { createGlyph } from '../ghosts';
import { browserEnv, createPoster, isToken, joinRoom, normaliseRoom, phoneVibration, phoneView, PREVIEW_ALERTS, PREVIEW_STEP_MS, type RelayMessage, type RoomState } from '../relay';
import { initThemeControl } from './theme';

type Alert = Extract<RelayMessage, { kind: 'alert' }>;

const SVG = 'http://www.w3.org/2000/svg';
/** How long the edge flash shows, ms. */
export const EDGE_MS = 800;

/** The words of each connection state, with its glyph shape and tint (never colour alone). */
export const PHONE_STATES = Object.freeze({
  connecting: { word: 'Connecting…', glyph: 'circle', tint: 'neutral', draw: '<circle cx="6" cy="6" r="3.75" fill="none" stroke="currentColor" stroke-width="1.5"/>' },
  connected: { word: 'Station connected', glyph: 'dot', tint: 'accent', draw: '<circle cx="6" cy="6" r="4" fill="currentColor"/>' },
  'no-station': { word: 'Station not found', glyph: 'cross', tint: 'neutral', draw: '<path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' },
  reconnecting: { word: 'Reconnecting…', glyph: 'triangle', tint: 'neutral', draw: '<path d="M6 1.5 11 10.5H1z" fill="currentColor"/>' },
  preview: { word: 'Preview', glyph: 'play', tint: 'neutral', draw: '<path d="M3.5 2v8l7-4z" fill="currentColor"/>' },
} as const);

/** The page's lines, word for word. */
export const PHONE_TEXT = Object.freeze({
  badLink: 'This link has no valid room. Scan the code on the station again.',
  tapFirst: 'Tap once so this phone is allowed to vibrate.',
  wearing: 'Wearing the band. Keep this screen on.',
  oneMotor: 'One motor: the side is the number of ticks before the rhythm.',
  noVibrate: 'This phone cannot vibrate from a web page (iPhone Safari cannot). You will still see each alert here.',
  beforeTap: 'Tap Wear the band to feel alerts.',
  noStation: 'Station not found. Open Banshee Band on the computer, then scan its code again.',
  full: 'This room already has 8 devices. Ask for a new code on the station.',
  gone: 'This code no longer works: the station made a new one, or the server restarted. Scan the code on the station again.',
  idle: 'Waiting for a sound',
  gotIt: 'Got it',
  preview: 'A preview: these alerts are examples, not sounds heard here. Pair a phone on the station to wear the band.',
});

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgEl(name: string, attrs: Record<string, string>): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

/** The big arrow: left, right, up for centre; for an unknown side a dashed ring with a question mark instead. */
function arrow(kind: 'left' | 'right' | 'centre' | 'unknown'): SVGElement {
  const svg = svgEl('svg', { class: 'bb-phone__arrow', viewBox: '0 0 96 96', 'aria-hidden': 'true', 'data-arrow': kind });
  if (kind === 'unknown') {
    svg.append(svgEl('circle', { cx: '48', cy: '48', r: '38', class: 'bb-phone__ring' }));
    const q = svgEl('text', { x: '48', y: '62', 'text-anchor': 'middle', class: 'bb-phone__question' });
    q.textContent = '?';
    svg.append(q);
    return svg;
  }
  const g = svgEl('g', { transform: kind === 'left' ? '' : kind === 'right' ? 'rotate(180 48 48)' : 'rotate(90 48 48)' });
  g.append(svgEl('path', { d: 'M78 48H22M44 24 20 48l24 24', class: 'bb-phone__arrow-path' }));
  svg.append(g);
  return svg;
}

function main(): void {
  initThemeControl();
  const root = document.getElementById('phone')!;
  const statusSlot = document.getElementById('phone-status')!;
  const params = new URLSearchParams(location.search);
  const room = normaliseRoom(params.get('room'));
  const key = params.get('key');
  // ?preview=1 plays example alerts in a loop, with no station and no relay (the station's preview panel).
  const preview = params.get('preview') === '1';

  const stage = el('section', 'bb-card bb-phone__stage');
  stage.setAttribute('aria-label', 'Latest alert');
  // Focusable by script only: Got it hands the focus to the card so it is not lost when the button hides.
  stage.tabIndex = -1;
  const visual = el('div', 'bb-phone__visual');
  const words = el('div', 'bb-phone__words');
  const classWord = el('p', 'bb-phone__class', PHONE_TEXT.idle);
  const detail = el('p', 'bb-phone__detail');
  // Under the card, not in it, so it never changes the card's height (R18.2).
  const before = el('p', 'bb-phone__before');
  before.hidden = true;
  words.append(classWord, detail);
  stage.append(visual, words);
  const live = el('p', 'bb-phone__live');
  live.setAttribute('aria-live', 'polite');
  const notes = el('div', 'bb-phone__notes');
  root.append(stage, notes, live);
  visual.append(createGlyph('other', 'low'));
  visual.dataset.idle = '';

  if (!preview && (!room || !isToken(key))) {
    // A bad link shows only what to do: no ghost and no "Waiting for a sound" beside it.
    stage.remove();
    notes.append(el('p', 'bb-phone__note bb-phone__note--lead', PHONE_TEXT.badLink));
    return;
  }

  const env = browserEnv();
  const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean; wakeLock?: { request(type: 'screen'): Promise<unknown> } };
  const canVibrate = typeof nav.vibrate === 'function';
  let armed = false;
  const post = room && isToken(key) ? createPoster(env, room, 'band', key) : () => undefined;
  const hello = () => post({ v: 1, kind: 'hello', vibrate: canVibrate, armed });

  const pill = el('span', 'bb-status');
  pill.setAttribute('role', 'status');
  statusSlot.append(pill);
  const stationLine = el('p', 'bb-phone__note');
  stationLine.hidden = true;
  const setState = (state: keyof typeof PHONE_STATES) => {
    const look = PHONE_STATES[state];
    pill.className = `bb-status bb-status--${look.tint}`;
    // The glyph is fixed markup from PHONE_STATES, never message data.
    pill.innerHTML = `<svg class="bb-status__glyph" viewBox="0 0 12 12" aria-hidden="true" data-glyph="${look.glyph}">${look.draw}</svg>`;
    pill.append(look.word);
    pill.dataset.state = state;
  };
  setState('connecting');

  const tapLine = el('p', 'bb-phone__note', canVibrate ? PHONE_TEXT.tapFirst : PHONE_TEXT.noVibrate);
  const motorLine = el('p', 'bb-phone__note', PHONE_TEXT.oneMotor);
  motorLine.hidden = true;
  const wear = el('button', 'bb-pill bb-pill--primary bb-phone__wear', 'Wear the band');
  wear.type = 'button';
  wear.hidden = !canVibrate;
  // Got it ends the urgent screen (R18.7). A real button, hidden unless the urgent screen is on.
  const gotIt = el('button', 'bb-pill bb-pill--primary bb-phone__gotit', PHONE_TEXT.gotIt);
  gotIt.type = 'button';
  gotIt.hidden = true;
  notes.append(gotIt, before, stationLine, wear, tapLine, motorLine);

  /** Turns the urgent screen on or off: one attribute on <html>, which the stylesheet reads. */
  const setUrgent = (on: boolean) => {
    if (on) document.documentElement.dataset.urgent = '';
    else delete document.documentElement.dataset.urgent;
    gotIt.hidden = !on;
  };
  gotIt.addEventListener('click', () => {
    setUrgent(false);
    stage.focus();
  });

  const wakeLock = () => {
    try {
      void nav.wakeLock?.request('screen').catch(() => undefined);
    } catch {
      // No wake lock on a plain-HTTP page: fine.
    }
  };
  wear.addEventListener('click', () => {
    armed = true;
    try {
      nav.vibrate?.(1);
    } catch {
      // Refused: the screen still shows each alert.
    }
    wear.hidden = true;
    tapLine.textContent = PHONE_TEXT.wearing;
    motorLine.hidden = false;
    before.hidden = true;
    hello();
    wakeLock();
  });
  document.addEventListener('visibilitychange', () => {
    if (armed && document.visibilityState === 'visible') wakeLock();
  });

  let edgeTimer: ReturnType<typeof setTimeout> | undefined;
  const show = (alert: Alert) => {
    if (armed && canVibrate) {
      try {
        nav.vibrate!(phoneVibration(alert.side, alert.vibrate));
      } catch {
        // Refused: the visual and the words still carry it.
      }
    }
    const view = phoneView(alert);
    delete visual.dataset.idle;
    visual.dataset.side = view.arrow;
    visual.dataset.urgency = alert.urgency;
    visual.replaceChildren(arrow(view.arrow), createGlyph(alert.class, alert.urgency));
    classWord.textContent = view.classWord;
    // The station's label words: "Left · Medium", "Centre · Urgent".
    detail.textContent = `${view.sideWord} · ${view.urgencyWord}`;
    before.textContent = PHONE_TEXT.beforeTap;
    before.hidden = preview || armed || !canVibrate;
    // An urgent alert takes over the screen; one that is not urgent ends it (R18.4, R18.8).
    setUrgent(view.urgent);
    document.body.dataset.edge = view.edge;
    if (edgeTimer) clearTimeout(edgeTimer);
    edgeTimer = setTimeout(() => (document.body.dataset.edge = 'none'), EDGE_MS);
    live.textContent = '';
    queueMicrotask(() => (live.textContent = view.announcement));
  };

  if (preview || !room || !isToken(key)) {
    setState('preview');
    wear.hidden = true;
    tapLine.textContent = PHONE_TEXT.preview;
    // Example alerts every few seconds would be noise to a screen reader; the words on screen still change.
    live.setAttribute('aria-live', 'off');
    let i = 0;
    const next = () => show(PREVIEW_ALERTS[i++ % PREVIEW_ALERTS.length]);
    next();
    setInterval(next, PREVIEW_STEP_MS);
    return;
  }

  const onState = (s: RoomState) => {
    if (s === 'reconnecting') setState('reconnecting');
    else if (s === 'full' || s === 'gone') {
      setState('no-station');
      stationLine.hidden = false;
      stationLine.textContent = s === 'full' ? PHONE_TEXT.full : PHONE_TEXT.gone;
    }
  };
  const leave = joinRoom(env, room, 'band', key, {
    onState,
    onOpen: hello,
    onPresence(c) {
      setState(c.station > 0 ? 'connected' : 'no-station');
      stationLine.hidden = c.station > 0;
      stationLine.textContent = c.station > 0 ? '' : PHONE_TEXT.noStation;
    },
    onMessage(m) {
      if (m.kind === 'alert') show(m);
      else if (m.kind === 'stop' && armed && canVibrate) {
        try {
          nav.vibrate!(0);
        } catch {
          // Nothing to stop.
        }
      }
    },
  });
  window.addEventListener('pagehide', () => {
    post({ v: 1, kind: 'bye' });
    leave();
  });
}

main();
