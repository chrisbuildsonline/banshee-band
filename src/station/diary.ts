import { SOUND_CLASSES, URGENCY_LEVELS, type SoundClass, type Urgency } from '../events';
import { listItemText } from '../ghosts';
import type { Side } from '../haptics';
import { formatClock } from './format';

/** The one `localStorage` key of the diary: a JSON array of entries. */
export const DIARY_STORAGE_KEY = 'banshee-band.diary.v1';
/** The most entries the diary keeps; the oldest go first. */
export const DIARY_MAX = 500;
/** The four sides, in the order the diary lists them. */
export const DIARY_SIDES: readonly Side[] = Object.freeze(['left', 'centre', 'right', 'unknown'] as const);

/** One stored alert: class, side, urgency and the time. Never audio, confidence, loudness or a label. */
export interface DiaryEntry {
  cls: SoundClass;
  side: Side;
  urgency: Urgency;
  /** Epoch ms. */
  at: number;
}

/** The part of `Storage` the diary uses; injected. */
export type DiaryStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** A timeline row: unknown sounds sit on the centre row. */
export type TimelineRow = 'left' | 'centre' | 'right';

export interface DiaryCounts {
  byClass: Record<SoundClass, number>;
  bySide: Record<Side, number>;
}

function isEntry(x: unknown): x is DiaryEntry {
  if (typeof x !== 'object' || x === null) return false;
  const e = x as Record<string, unknown>;
  return (
    (SOUND_CLASSES as readonly unknown[]).includes(e.cls) &&
    (DIARY_SIDES as readonly unknown[]).includes(e.side) &&
    (URGENCY_LEVELS as readonly unknown[]).includes(e.urgency) &&
    typeof e.at === 'number' &&
    Number.isFinite(e.at) &&
    e.at >= 0
  );
}

/** The stored text to entries: anything wrong gives `[]` or drops the bad item; only the four fields are copied; the last 500 stay. */
export function parseEntries(text: string | null): DiaryEntry[] {
  if (text === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const entries = data.filter(isEntry).map((e) => ({ cls: e.cls, side: e.side, urgency: e.urgency, at: e.at }));
  return entries.slice(-DIARY_MAX);
}

/** Local midnight at or before `at`, in epoch ms. */
export function startOfDay(at: number): number {
  return new Date(at).setHours(0, 0, 0, 0);
}

/** The entries on the local day of `now`. */
export function todays(entries: readonly DiaryEntry[], now: number): DiaryEntry[] {
  const day = startOfDay(now);
  return entries.filter((e) => startOfDay(e.at) === day);
}

/** The list with `entry` added: only the entry's own day is kept (a new day starts at local midnight), at most 500, oldest dropped. */
export function addEntry(entries: readonly DiaryEntry[], entry: DiaryEntry): DiaryEntry[] {
  return [...todays(entries, entry.at), entry].slice(-DIARY_MAX);
}

/** How many entries per class and per side; every key is present. */
export function diaryCounts(entries: readonly DiaryEntry[]): DiaryCounts {
  const byClass = Object.fromEntries(SOUND_CLASSES.map((c) => [c, 0])) as Record<SoundClass, number>;
  const bySide = Object.fromEntries(DIARY_SIDES.map((s) => [s, 0])) as Record<Side, number>;
  for (const e of entries) {
    byClass[e.cls]++;
    bySide[e.side]++;
  }
  return { byClass, bySide };
}

/** The timeline row of an entry. */
export function timelineRow(entry: DiaryEntry): TimelineRow {
  return entry.side === 'unknown' ? 'centre' : entry.side;
}

/** Where `at` falls from `first` (0) to `now` (1), clamped; 0 when there is no span or a value is not finite. */
export function timelineFraction(at: number, first: number, now: number): number {
  if (!Number.isFinite(at) || !Number.isFinite(first) || !Number.isFinite(now) || now <= first) return 0;
  return Math.min(1, Math.max(0, (at - first) / (now - first)));
}

/** "Knock, left, medium, 14:32": the text equivalent of one entry. */
export function entryText(entry: DiaryEntry): string {
  return `${listItemText(entry.cls, entry.side, entry.urgency)}, ${formatClock(entry.at)}`;
}

/** Today's stored entries; empty for no storage, a blocked read or corrupt text. */
export function loadDiary(storage: DiaryStorage | null, now: number): DiaryEntry[] {
  if (!storage) return [];
  let text: string | null;
  try {
    text = storage.getItem(DIARY_STORAGE_KEY);
  } catch {
    return [];
  }
  return todays(parseEntries(text), now);
}

/** Writes the entries; false when there is no storage or the write failed. */
export function saveDiary(storage: DiaryStorage | null, entries: readonly DiaryEntry[]): boolean {
  if (!storage) return false;
  try {
    storage.setItem(DIARY_STORAGE_KEY, JSON.stringify(entries.map((e) => ({ cls: e.cls, side: e.side, urgency: e.urgency, at: e.at }))));
    return true;
  } catch {
    return false;
  }
}
