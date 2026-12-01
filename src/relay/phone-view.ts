// What the phone page shows for an alert (phone-band R10.5, R10.8): words, the arrow, the edge, the announcement.
import type { RelayMessage } from './protocol';

type Alert = Extract<RelayMessage, { kind: 'alert' }>;

/** The phone page's view of one alert. */
export interface PhoneView {
  classWord: string;
  sideWord: string;
  urgencyWord: string;
  arrow: 'left' | 'right' | 'centre' | 'unknown';
  edge: 'left' | 'right' | 'both' | 'none';
  announcement: string;
  /** True only for urgency high: the page becomes the urgent screen (phone-band R18.3). */
  urgent: boolean;
}

const SIDE = {
  left: { word: 'Left', edge: 'left', tail: 'from the left' },
  right: { word: 'Right', edge: 'right', tail: 'from the right' },
  centre: { word: 'Centre', edge: 'both', tail: 'from the centre' },
  unknown: { word: 'Side unknown', edge: 'none', tail: 'side unknown' },
} as const;

// The station's words: Low, Medium, Urgent (fix round 1: the phone said "High" where the station says "Urgent").
const URGENCY = { low: 'Low', medium: 'Medium', high: 'Urgent' } as const;
const URGENCY_PHRASE = { low: 'low urgency', medium: 'medium urgency', high: 'urgent' } as const;

/** The view of `alert`: "Knock", "Left", "Medium" (or "Urgent"), arrow and edge, and "Knock, from the left, medium urgency". */
export function phoneView(alert: Alert): PhoneView {
  const side = SIDE[alert.side];
  const urgencyWord = URGENCY[alert.urgency];
  return {
    classWord: alert.label,
    sideWord: side.word,
    urgencyWord,
    arrow: alert.side,
    edge: side.edge,
    announcement: `${alert.label}, ${side.tail}, ${URGENCY_PHRASE[alert.urgency]}`,
    urgent: alert.urgency === 'high',
  };
}
