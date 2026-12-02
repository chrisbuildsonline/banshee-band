// A mini phone in the ghost field's head (round 5): what a phone band would show and feel for the latest alert, so a
// person at the station sees it too. A simulated preview unless a phone is paired, and it says so. Decoration:
// aria-hidden, because the alert itself is already announced.
import { createGlyph } from '../ghosts';
import type { HapticCommand } from '../haptics';
import { classLabel, phoneVibration, phoneView } from '../relay';
import { URGENCY_BY_CLASS } from './pipeline';

/** What the mirror shows for one alert. Pure. */
export interface MirrorView {
  word: string;
  arrow: 'left' | 'right' | 'centre' | 'unknown';
  urgent: boolean;
  /** "Phone band" with a phone paired, else "Phone, simulated". */
  caption: string;
  /** How long the phone would buzz: the side cue and the rhythm, ms. */
  buzzMs: number;
}

export const MIRROR_PAIRED = 'Phone band';
export const MIRROR_SIMULATED = 'Phone, simulated';

export function mirrorView(command: Pick<HapticCommand, 'class' | 'side' | 'vibrate'>, paired: boolean): MirrorView {
  const urgency = URGENCY_BY_CLASS[command.class];
  const view = phoneView({ v: 1, kind: 'alert', class: command.class, side: command.side, urgency, label: classLabel(command.class), vibrate: [...command.vibrate] });
  return {
    word: view.classWord,
    arrow: view.arrow,
    urgent: view.urgent,
    caption: paired ? MIRROR_PAIRED : MIRROR_SIMULATED,
    buzzMs: phoneVibration(command.side, command.vibrate).reduce((a, b) => a + b, 0),
  };
}

const ARROW_PATH: Record<MirrorView['arrow'], string> = {
  left: 'M15 8H3M7 4 3 8l4 4',
  right: 'M1 8h12M9 4l4 4-4 4',
  centre: 'M8 15V3M4 7l4-4 4 4',
  unknown: 'M8 3v0M8 13v0',
};

/** Mounts the mirror into `host`; `show` plays one alert on it. */
export function mountPhoneMirror(host: HTMLElement): { show(command: HapticCommand, paired: boolean): void } {
  const root = document.createElement('div');
  root.className = 'bb-mirror';
  root.setAttribute('aria-hidden', 'true');
  root.dataset.state = 'idle';
  const phone = document.createElement('div');
  phone.className = 'bb-mirror__phone';
  const screen = document.createElement('div');
  screen.className = 'bb-mirror__screen';
  const word = document.createElement('span');
  word.className = 'bb-mirror__word';
  const caption = document.createElement('span');
  caption.className = 'bb-mirror__caption';
  caption.textContent = MIRROR_SIMULATED;
  const buzzing = document.createElement('span');
  buzzing.className = 'bb-mirror__buzzing';
  buzzing.textContent = 'Buzzing';
  screen.append(createGlyph('other', 'low'), word);
  phone.append(screen);
  root.append(phone, caption, buzzing);
  host.append(root);
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    show(command, paired) {
      const v = mirrorView(command, paired);
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      arrow.setAttribute('viewBox', '0 0 16 16');
      arrow.setAttribute('class', 'bb-mirror__arrow');
      arrow.dataset.arrow = v.arrow;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', ARROW_PATH[v.arrow]);
      arrow.append(path);
      screen.replaceChildren(arrow, createGlyph(command.class, URGENCY_BY_CLASS[command.class]), word);
      word.textContent = v.word;
      caption.textContent = v.caption;
      root.toggleAttribute('data-urgent', v.urgent);
      root.dataset.state = 'buzzing';
      root.dataset.class = command.class;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => (root.dataset.state = 'done'), Math.max(600, v.buzzMs));
    },
  };
}
