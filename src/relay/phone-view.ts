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
}

const SIDE = {
  left: { word: 'Left', edge: 'left', tail: 'from the left' },
  right: { word: 'Right', edge: 'right', tail: 'from the right' },
  centre: { word: 'Centre', edge: 'both', tail: 'from the centre' },
  unknown: { word: 'Side unknown', edge: 'none', tail: 'side unknown' },
} as const;

const URGENCY = { low: 'Low', medium: 'Medium', high: 'High' } as const;

/** The view of `alert`: "Knock", "Left", "Medium", arrow and edge, and "Knock, from the left, medium urgency". */
export function phoneView(alert: Alert): PhoneView {
  const side = SIDE[alert.side];
  const urgencyWord = URGENCY[alert.urgency];
  return {
    classWord: alert.label,
    sideWord: side.word,
    urgencyWord,
    arrow: alert.side,
    edge: side.edge,
    announcement: `${alert.label}, ${side.tail}, ${urgencyWord.toLowerCase()} urgency`,
  };
}
