// The buzz on the first screen (fix round 1): a small wrist band in the ghost field's head whose two motors light
// up with the pattern as it plays, so the "felt on your wrist" half of an alert shows next to the ghost. A view of
// the band simulator's output: the same command, the same timing. Decorative for screen readers: the Latest alert
// says the same in words.
import { browserScheduler, createSegmentPlayer, patternName, type Scheduler } from '../band';
import type { HapticCommand } from '../haptics';

/** What `mountBuzzStrip` returns. */
export interface BuzzStrip {
  play(command: HapticCommand): void;
  stop(): void;
}

/** Mounts the strip into `host`: a band with a left and a right motor, and the name of the last pattern. */
export function mountBuzzStrip(host: HTMLElement, scheduler: Scheduler = browserScheduler): BuzzStrip {
  const strip = document.createElement('div');
  strip.className = 'bb-buzz';
  strip.setAttribute('aria-hidden', 'true');
  const band = document.createElement('div');
  band.className = 'bb-buzz__band';
  const motor = (side: 'left' | 'right') => {
    const m = document.createElement('span');
    m.className = `bb-buzz__motor bb-buzz__motor--${side}`;
    m.dataset.motor = side;
    m.textContent = side === 'left' ? 'L' : 'R';
    return m;
  };
  const left = motor('left');
  const right = motor('right');
  const face = document.createElement('span');
  face.className = 'bb-buzz__face';
  band.append(left, face, right);
  const caption = document.createElement('span');
  caption.className = 'bb-buzz__caption';
  caption.textContent = 'Wrist: quiet';
  strip.append(band, caption);
  host.append(strip);

  const set = (el: HTMLElement, level: number) => {
    el.style.setProperty('--level', String(Math.round(level * 100) / 100));
    el.dataset.level = String(Math.round(level * 100));
  };
  const player = createSegmentPlayer((levels) => {
    set(left, levels.left);
    set(right, levels.right);
    strip.toggleAttribute('data-buzzing', levels.left > 0 || levels.right > 0);
  }, scheduler);

  return {
    play(command) {
      caption.textContent = `Wrist: ${patternName(command)}`;
      player.play(command);
    },
    stop() {
      player.stop();
    },
  };
}
