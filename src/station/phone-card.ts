// The Phone band card (phone-band R7, hardened): pair a phone on the same network as the band. Pressing "Pair a
// phone" asks the app's own server for a room; the QR code carries the room and the band's key, and the station
// joins with its own key. Every alert is then also posted to the phone (one more output). The code opens large in a
// centred modal dialog (it closes itself when a phone joins), and "No phone? Preview the phone band" opens the
// phone page's preview in a second centred dialog.
import { URGENCY_BY_CLASS } from './pipeline';
import {
  closeRoom,
  createPhoneBandOutput,
  createPoster,
  createRoom,
  encodeQr,
  fetchRelayInfo,
  isPublicOrigin,
  joinRoom,
  phoneOrigin,
  phoneUrl,
  ROOM_KEY,
  qrToSvg,
  savedRoom,
  saveRoom,
  type RelayEnv,
  type RelayInfo,
  type RelayMessage,
  type StationRoom,
} from '../relay';
import type { HapticOutput } from '../band';

/** Where the card is. */
export type CardState =
  | { kind: 'checking' }
  | { kind: 'no-relay' }
  | { kind: 'unpaired'; localOnly: boolean }
  | { kind: 'paired'; bands: number; localOnly: boolean; hasUrl: boolean }
  | { kind: 'lost' }
  | { kind: 'full' }
  | { kind: 'too-many' };

/** The card's status line for a state. Pure. */
export function cardStatusText(s: CardState): string {
  switch (s.kind) {
    case 'checking':
      return 'Looking for the phone relay…';
    case 'no-relay':
      return 'This server has no phone relay (a static host cannot have one). Run the app with bun run dev:phone or the Docker image to use a phone as the band.';
    case 'unpaired':
      return s.localOnly ? 'This server listens on this computer only, so a phone cannot reach it. Run bun run dev:phone, or use the Docker image.' : 'Pair a phone to show its code.';
    case 'paired':
      if (s.bands > 0) return s.bands === 1 ? '1 phone band connected' : `${s.bands} phone bands connected`;
      if (s.localOnly) return 'This server listens on this computer only, so a phone cannot reach it. Run bun run dev:phone, or use the Docker image.';
      if (!s.hasUrl) return 'No network address found. Connect this computer to the same Wi-Fi as the phone.';
      return 'Waiting for a phone';
    case 'lost':
      return 'Lost the phone relay. Reconnecting…';
    case 'full':
      return 'This room already has 8 devices. Press New room.';
    case 'too-many':
      return 'This computer already has the most phone rooms the server allows. Close another station tab, or try again in a minute.';
  }
}

/** The second line: what the latest phone said about itself. Pure. */
export function phoneLineText(hello: { vibrate: boolean; armed: boolean } | null): string {
  if (!hello) return '';
  if (!hello.vibrate) return 'Screen only: this phone cannot vibrate';
  return hello.armed ? 'Ready to vibrate' : 'Waiting for the tap on the phone';
}

/** The text of the button that opens the phone band preview. */
export const PREVIEW_BUTTON_TEXT = 'No phone? Preview the phone band';
/** The name of the preview dialog and the title of its iframe. */
export const PREVIEW_TITLE = 'Phone band preview';
/** The phone page in preview mode: no room, no key, no relay. */
export const PREVIEW_SRC = 'phone.html?preview=1';
/** The one-line caption in the preview dialog. */
export const PREVIEW_CAPTION = 'These alerts are examples, not sounds heard here.';

/** What the card needs from the page: the relay environment, this tab's storage and the page's own origin. */
export interface PhoneCardDeps {
  env: RelayEnv;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  pageOrigin?: string;
  /** Called whenever the card renders, with whether a phone is in the room: the phone preview's title follows it. */
  onPaired?: (paired: boolean) => void;
}

/** The card's one-line intro: a hosted station works from any network, a home server needs the same Wi-Fi. Pure. */
export function phoneIntroText(publicMode: boolean): string {
  return publicMode
    ? 'Any phone can be the band, on any network: scan the code, then tap Wear the band on the phone.'
    : 'Any phone on the same Wi-Fi can be the band: scan the code, then tap Wear the band on the phone.';
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Mounts the card into `card` and returns the phone-band output for the station's outputs. */
export function mountPhoneBand(card: HTMLElement, deps: PhoneCardDeps): { output: HapticOutput } {
  card.setAttribute('aria-labelledby', 'phone-band-title');
  const title = el('h2', 'bb-heading', 'Phone band');
  title.id = 'phone-band-title';
  // The page's own origin already tells a hosted station (HTTPS, not loopback) from a home one, so the right line
  // shows from the first paint instead of changing when the relay answers.
  const intro = el('p', 'bb-station-phone__intro', phoneIntroText(isPublicOrigin(deps.pageOrigin ?? null)));
  const status = el('p', 'bb-station-phone__status');
  status.setAttribute('role', 'status');
  const phoneLine = el('p', 'bb-station-phone__line');
  const code = el('div', 'bb-station-phone__code');
  code.hidden = true;
  const qr = el('div', 'bb-station-phone__qr');
  qr.setAttribute('role', 'img');
  const url = el('p', 'bb-station-phone__url');
  const others = el('details', 'bb-station-phone__others');
  const othersSummary = el('summary', '', 'Other addresses');
  const othersList = el('ul', 'bb-station-phone__other-list');
  others.append(othersSummary, othersList);
  code.append(qr, el('div', 'bb-station-phone__where'));
  code.lastElementChild!.append(url, others);
  const pair = el('button', 'bb-pill bb-pill--secondary bb-station-phone__pair', 'Pair a phone');
  pair.type = 'button';
  pair.hidden = true;
  const renew = el('button', 'bb-pill bb-pill--secondary bb-station-phone__renew', 'New room');
  renew.type = 'button';
  renew.hidden = true;
  // Ends the room on the server (its phone page then says the code no longer works) and forgets it here.
  const end = el('button', 'bb-pill bb-pill--secondary bb-station-phone__end', 'End pairing');
  end.type = 'button';
  end.hidden = true;
  const actions = el('div', 'bb-station-phone__actions');
  actions.append(pair, renew, end);
  const show = el('button', 'bb-pill bb-pill--secondary bb-station-phone__show', 'Show code');
  show.type = 'button';
  show.hidden = true;
  actions.prepend(show);

  // The code in a modal dialog: large, centred, Escape or Done to close. A child of the card, so it is the card's
  // code, shown in the top layer.
  const dialog = el('dialog', 'bb-station-phone__dialog');
  dialog.setAttribute('aria-labelledby', 'phone-dialog-title');
  const dialogTitle = el('h2', 'bb-heading', 'Scan with your phone');
  dialogTitle.id = 'phone-dialog-title';
  const dialogIntro = el('p', 'bb-station-phone__intro', 'Open the phone camera, scan the code, then tap Wear the band on the phone.');
  const dialogLine = el('p', 'bb-station-phone__dialog-line');
  dialogLine.setAttribute('aria-live', 'polite');
  const done = el('button', 'bb-pill bb-pill--secondary bb-station-phone__done', 'Done');
  done.type = 'button';
  done.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => show.focus());
  dialog.append(dialogTitle, dialogIntro, code, dialogLine, done);

  // No phone at hand: the phone page's own preview in a centred dialog (station-polish R1). The iframe is made when
  // the dialog opens and removed when it closes, so no example alert runs while it is shut.
  const previewOpen = el('button', 'bb-pill bb-pill--secondary bb-station-phone__preview-open', PREVIEW_BUTTON_TEXT);
  previewOpen.type = 'button';
  previewOpen.setAttribute('aria-haspopup', 'dialog');
  const previewDialog = el('dialog', 'bb-station-phone__dialog bb-station-phone__preview-dialog');
  previewDialog.setAttribute('aria-labelledby', 'phone-preview-title');
  const previewHeading = el('h2', 'bb-heading', PREVIEW_TITLE);
  previewHeading.id = 'phone-preview-title';
  const previewBox = el('div', 'bb-station-phone__frame');
  const previewCaption = el('p', 'bb-station-phone__intro', PREVIEW_CAPTION);
  const previewClose = el('button', 'bb-pill bb-pill--secondary bb-station-phone__done', 'Close');
  previewClose.type = 'button';
  previewClose.addEventListener('click', () => previewDialog.close());
  previewDialog.append(previewHeading, previewBox, previewCaption, previewClose);
  previewDialog.addEventListener('close', () => {
    previewBox.replaceChildren();
    previewOpen.focus();
  });
  previewOpen.addEventListener('click', () => {
    const frame = el('iframe', 'bb-station-phone__iframe');
    frame.title = PREVIEW_TITLE;
    frame.src = PREVIEW_SRC;
    previewBox.replaceChildren(frame);
    previewDialog.showModal();
    // On Close, not in the frame: Escape typed inside the frame goes to the phone page and would not close this.
    previewClose.focus();
  });
  card.append(title, intro, status, phoneLine, actions, previewOpen, dialog, previewDialog);

  let info: RelayInfo | null = null;
  let room: StationRoom | null = null;
  let leave: (() => void) | null = null;
  let post: ((m: RelayMessage) => void) | null = null;
  let bands = 0;
  let state: CardState = { kind: 'checking' };
  // Public: the phone opens an origin any network can reach (BANSHEE_PUBLIC_URL, or a station served over HTTPS).
  const publicMode = () => !!info && isPublicOrigin(phoneOrigin(info, deps.pageOrigin));
  const localOnly = () => !!info && !publicMode() && !info.listensBeyondLocalhost && !info.publicHost;

  const render = () => {
    status.textContent = cardStatusText(state);
    card.toggleAttribute('data-connected', state.kind === 'paired' && state.bands > 0);
    deps.onPaired?.(state.kind === 'paired' && state.bands > 0);
    pair.hidden = state.kind !== 'unpaired' && state.kind !== 'too-many';
    renew.hidden = !room;
    end.hidden = !room;
    show.hidden = !room || code.hidden;
    dialogLine.textContent = cardStatusText(state);
  };
  const set = (next: CardState) => {
    state = next;
    render();
  };

  function showCode(): void {
    const link = room && info ? phoneUrl(info, room.room, room.bandToken, deps.pageOrigin) : null;
    code.hidden = !link || localOnly();
    if (!link) return;
    const symbol = encodeQr(link);
    qr.innerHTML = symbol ? qrToSvg(symbol) : '';
    qr.setAttribute('aria-label', `QR code. Scan it with the phone camera to open ${link}`);
    url.textContent = link;
    // Other LAN addresses only matter for a home server; a hosted station has one public address.
    const rest = publicMode() ? [] : ((info?.addresses ?? []).slice(1).map((a) => phoneUrl({ ...info!, addresses: [a], publicHost: null, publicUrl: null }, room!.room, room!.bandToken)).filter(Boolean) as string[]);
    othersList.replaceChildren(...rest.map((u) => el('li', '', u)));
    others.hidden = rest.length === 0;
  }

  function join(r: StationRoom): void {
    leave?.();
    room = r;
    bands = 0;
    phoneLine.textContent = '';
    post = createPoster(deps.env, r.room, 'station', r.stationToken);
    showCode();
    set({ kind: 'paired', bands: 0, localOnly: localOnly(), hasUrl: !code.hidden || !!(info && phoneUrl(info, r.room, r.bandToken, deps.pageOrigin)) });
    leave = joinRoom(deps.env, r.room, 'station', r.stationToken, {
      onState(s) {
        if (s === 'reconnecting') set({ kind: 'lost' });
        else if (s === 'full') set({ kind: 'full' });
        else if (s === 'gone') {
          // The server forgot the room (a restart, or idle too long): pair again.
          room = null;
          leave = null;
          post = null;
          bands = 0;
          code.hidden = true;
          phoneLine.textContent = '';
          set({ kind: 'unpaired', localOnly: localOnly() });
        }
      },
      onPresence(c) {
        bands = c.band;
        if (bands === 0) phoneLine.textContent = '';
        else if (dialog.open) dialog.close();
        set({ kind: 'paired', bands, localOnly: localOnly(), hasUrl: !!(info && room && phoneUrl(info, room.room, room.bandToken, deps.pageOrigin)) });
      },
      onMessage(m) {
        if (m.kind === 'hello') phoneLine.textContent = phoneLineText(m);
        else if (m.kind === 'bye') phoneLine.textContent = '';
      },
    });
  }

  async function pairNew(): Promise<void> {
    pair.setAttribute('aria-disabled', 'true');
    const old = room;
    if (old) closeRoom(deps.env, old);
    const made = await createRoom(deps.env);
    pair.removeAttribute('aria-disabled');
    if (!made) {
      leave?.();
      room = null;
      code.hidden = true;
      return set({ kind: 'too-many' });
    }
    saveRoom(deps.storage, made);
    join(made);
    if (!code.hidden && !dialog.open) dialog.showModal();
  }

  pair.addEventListener('click', () => {
    if (pair.getAttribute('aria-disabled') !== 'true') void pairNew();
  });
  renew.addEventListener('click', () => void pairNew());
  end.addEventListener('click', () => {
    if (!room) return;
    post?.({ v: 1, kind: 'bye' });
    closeRoom(deps.env, room);
    leave?.();
    leave = null;
    post = null;
    room = null;
    bands = 0;
    code.hidden = true;
    phoneLine.textContent = '';
    try {
      deps.storage?.setItem(ROOM_KEY, 'null');
    } catch {
      // Nothing saved to forget.
    }
    set({ kind: 'unpaired', localOnly: localOnly() });
    pair.focus();
  });
  show.addEventListener('click', () => dialog.showModal());
  window.addEventListener('pagehide', () => {
    post?.({ v: 1, kind: 'bye' });
    leave?.();
  });

  render();
  // Offline (the service worker's copy of the app) there is no relay to ask, and a failed request would only log.
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  void (online ? fetchRelayInfo(deps.env) : Promise.resolve(null)).then((found) => {
    info = found;
    if (!found) return set({ kind: 'no-relay' });
    intro.textContent = phoneIntroText(publicMode());
    const saved = savedRoom(deps.storage);
    if (saved) join(saved);
    else set({ kind: 'unpaired', localOnly: localOnly() });
  });

  const output = createPhoneBandOutput({
    post: (m) => post?.(m),
    urgencyOf: (cls) => URGENCY_BY_CLASS[cls],
    connected: () => bands > 0,
  });
  return { output };
}
