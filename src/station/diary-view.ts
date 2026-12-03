import type { SoundClass } from '../events';
import { CLASS_NAMES, createGlyph } from '../ghosts';
import type { Side } from '../haptics';
import {
  DIARY_SIDES,
  addEntry,
  diaryCounts,
  entryText,
  loadDiary,
  saveDiary,
  timelineFraction,
  timelineRow,
  type DiaryEntry,
  type DiaryStorage,
  type TimelineRow,
} from './diary';
import { formatClock } from './format';
import './diary.css';
import { tickTo } from '../ui/number-ticker';

/** The empty state's sentence. */
export const DIARY_EMPTY_TEXT = "Today's sounds will collect here.";

const COUNT_SIDE_NAME: Readonly<Record<Side, string>> = { left: 'Left', centre: 'Centre', right: 'Right', unknown: 'Side unknown' };
const ROWS: readonly { row: TimelineRow; name: string }[] = [
  { row: 'left', name: 'Left' },
  { row: 'centre', name: 'Centre' },
  { row: 'right', name: 'Right' },
];
const CLASS_ORDER = Object.keys(CLASS_NAMES) as SoundClass[];

/** What `mountDiary` returns. */
export interface Diary {
  /** Adds one shown alert, saves, and draws again. */
  add(entry: DiaryEntry): void;
  /** Empties the diary at once, saves the empty list and moves the focus to the heading. */
  clear(): void;
  /** Today's entries, oldest first. */
  entries(): readonly DiaryEntry[];
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function list(label: string, className: string): HTMLUListElement {
  const ul = el('ul', className);
  ul.setAttribute('aria-label', label);
  return ul;
}

/** "Knock 1": the name and the number with a space between, so the line reads as words in any text mode. */
function countItem(name: string, count: number, glyph?: SVGSVGElement): HTMLLIElement {
  const li = el('li', 'bb-diary__count');
  li.dataset.name = name;
  li.dataset.count = String(count);
  if (glyph) li.append(glyph);
  li.append(el('span', 'bb-diary__count-name', name), document.createTextNode(' '), el('span', 'bb-diary__count-number', String(count)));
  return li;
}

/**
 * Mounts the Sound diary into `card`: counts per sound and per side, a timeline with one row for Left, Centre and
 * Right (unknown on the centre row, dashed), an empty state and Clear diary. The entries come from `storage` (today
 * only) and every change is saved. Glyphs are hidden from screen readers; each timeline item carries its text
 * ("Knock, left, medium, 14:32"). No audio and no network.
 */
export function mountDiary(card: HTMLElement, deps: { storage: DiaryStorage | null; now: () => number }): Diary {
  let entries = loadDiary(deps.storage, deps.now());

  const title = el('h2', 'bb-heading', 'Sound diary');
  title.id = 'diary-title';
  title.tabIndex = -1;
  const clearButton = el('button', 'bb-pill bb-pill--secondary bb-diary__clear', 'Clear diary');
  clearButton.type = 'button';
  const head = el('div', 'bb-diary__head');
  head.append(title, clearButton);
  const empty = el('p', 'bb-diary__empty', DIARY_EMPTY_TEXT);
  const body = el('div', 'bb-diary__body');
  card.setAttribute('aria-labelledby', title.id);
  card.append(head, empty, body);

  function render(): void {
    const has = entries.length > 0;
    empty.hidden = has;
    body.hidden = !has;
    clearButton.hidden = !has;
    // The counts shown before this render, so a count that went up rolls up to its new value.
    const before = new Map([...body.querySelectorAll<HTMLElement>('.bb-diary__count')].map((li) => [li.dataset.name, Number(li.dataset.count)]));
    body.replaceChildren();
    if (!has) return;

    const { byClass, bySide } = diaryCounts(entries);
    const sounds = list('Sounds today', 'bb-diary__counts-list');
    for (const cls of CLASS_ORDER) if (byClass[cls] > 0) sounds.append(countItem(CLASS_NAMES[cls], byClass[cls], createGlyph(cls, 'low')));
    const sidesList = list('Sides today', 'bb-diary__counts-list');
    for (const side of DIARY_SIDES) if (bySide[side] > 0) sidesList.append(countItem(COUNT_SIDE_NAME[side], bySide[side]));
    const soundsBlock = el('div', 'bb-diary__block');
    soundsBlock.append(el('h3', 'bb-diary__subhead', 'Sounds'), sounds);
    const sidesBlock = el('div', 'bb-diary__block');
    sidesBlock.append(el('h3', 'bb-diary__subhead', 'Sides'), sidesList);
    const counts = el('div', 'bb-diary__counts');
    counts.append(soundsBlock, sidesBlock);

    const first = entries[0].at;
    const now = Math.max(deps.now(), entries[entries.length - 1].at);
    const rows = el('div', 'bb-diary__rows');
    for (const { row, name } of ROWS) {
      const track = list(`${name} alerts`, 'bb-diary__track');
      for (const e of entries) {
        if (timelineRow(e) !== row) continue;
        const li = el('li', 'bb-diary__item');
        li.dataset.class = e.cls;
        li.dataset.side = e.side;
        li.dataset.urgency = e.urgency;
        li.style.setProperty('--bb-diary-at', String(timelineFraction(e.at, first, now)));
        li.append(createGlyph(e.cls, e.urgency), el('span', 'bb-station-sr', entryText(e)));
        track.append(li);
      }
      const line = el('div', 'bb-diary__row');
      line.dataset.row = row;
      line.append(el('h4', 'bb-diary__row-name', name), track);
      rows.append(line);
    }
    const axis = el('p', 'bb-diary__axis');
    const start = el('span', 'bb-diary__axis-start', `First alert ${formatClock(first)}`);
    const end = el('span', 'bb-diary__axis-end', `Now ${formatClock(now)}`);
    axis.append(start, end);
    const timeline = el('div', 'bb-diary__timeline');
    timeline.append(el('h3', 'bb-diary__subhead', 'Timeline'), rows, axis);

    body.append(counts, timeline);
    for (const li of body.querySelectorAll<HTMLElement>('.bb-diary__count')) {
      const old = before.get(li.dataset.name) ?? 0;
      const now = Number(li.dataset.count);
      const number = li.querySelector<HTMLElement>('.bb-diary__count-number');
      if (number && now > old) tickTo(number, old, now);
    }
  }

  function clear(): void {
    entries = [];
    saveDiary(deps.storage, entries);
    render();
    title.focus();
  }

  clearButton.addEventListener('click', clear);
  render();

  // "Now" and the timeline follow the clock: redrawn at each new minute while there is something to show.
  const tick = () => {
    if (entries.length > 0) render();
    setTimeout(tick, 60_000 - (deps.now() % 60_000));
  };
  setTimeout(tick, 60_000 - (deps.now() % 60_000));

  return {
    add(entry) {
      entries = addEntry(entries, entry);
      saveDiary(deps.storage, entries);
      render();
    },
    clear,
    entries: () => entries,
  };
}
