// What the phone preview shows for an alert (phone-preview R2): the words and shapes of the phone page, and the buzz
// pattern as ticks. Pure: no DOM, clock or storage; the DOM view is phone-preview-view.ts.
import type { Urgency } from '../events';
import type { HapticClass, HapticCommand } from '../haptics';
import { classLabel, phoneVibration, phoneView } from '../relay';
import { URGENCY_BY_CLASS } from './pipeline';

export const PREVIEW_TITLE_SIMULATED = 'Phone preview (simulated)';
export const PREVIEW_TITLE_PAIRED = 'Your phone band';
export const PREVIEW_IDLE_WORD = 'Waiting for a sound';
/** How long the edge flash lasts, ms: the phone page's time. */
export const PREVIEW_EDGE_MS = 800;

/** One pulse of the phone's vibration, placed on a track as a share of the whole pattern. */
export interface PreviewTick {
  startMs: number;
  ms: number;
  leftPct: number;
  widthPct: number;
}

/** What the preview shows at one moment. */
export interface PreviewView {
  title: string;
  cls: HapticClass | null;
  urgency: Urgency | null;
  /** The class word ("Baby"), or "Waiting for a sound" before any alert. */
  word: string;
  /** "<side> · <urgency>", empty before any alert. */
  detail: string;
  arrow: 'left' | 'right' | 'centre' | 'unknown' | 'none';
  edge: 'left' | 'right' | 'both' | 'none';
  urgent: boolean;
  ticks: PreviewTick[];
  /** The whole pattern, gaps included, ms. */
  totalMs: number;
}

const title = (paired: boolean) => (paired ? PREVIEW_TITLE_PAIRED : PREVIEW_TITLE_SIMULATED);
const pct = (part: number, whole: number) => Math.round((part / whole) * 10000) / 100;

/** The ticks of a vibrate list (pulse, gap, pulse, ...): one per pulse above 0 ms. */
function ticksOf(list: readonly number[]): { ticks: PreviewTick[]; totalMs: number } {
  const totalMs = list.reduce((a, b) => a + b, 0);
  const ticks: PreviewTick[] = [];
  let at = 0;
  list.forEach((ms, i) => {
    if (i % 2 === 0 && ms > 0 && totalMs > 0) ticks.push({ startMs: at, ms, leftPct: pct(at, totalMs), widthPct: pct(ms, totalMs) });
    at += ms;
  });
  return { ticks, totalMs };
}

/** The preview for one alert: the phone page's words, arrow and edge, and the ticks of what the phone would buzz. */
export function previewView(command: Pick<HapticCommand, 'class' | 'side' | 'vibrate'>, paired: boolean): PreviewView {
  const urgency = URGENCY_BY_CLASS[command.class];
  const view = phoneView({ v: 1, kind: 'alert', class: command.class, side: command.side, urgency, label: classLabel(command.class), vibrate: [...command.vibrate] });
  return {
    title: title(paired),
    cls: command.class,
    urgency,
    word: view.classWord,
    detail: `${view.sideWord} · ${view.urgencyWord}`,
    arrow: view.arrow,
    edge: view.edge,
    urgent: view.urgent,
    ...ticksOf(phoneVibration(command.side, command.vibrate)),
  };
}

/** The preview before any alert. */
export function idleView(paired: boolean): PreviewView {
  return { title: title(paired), cls: null, urgency: null, word: PREVIEW_IDLE_WORD, detail: '', arrow: 'none', edge: 'none', urgent: false, ticks: [], totalMs: 0 };
}
