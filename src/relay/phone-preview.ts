// What the phone page plays with ?preview: a few alerts a paired phone would show, in a loop, with no station and
// no relay. The station's "No phone? Preview the phone band" panel shows it in a frame.
import type { RelayMessage } from './protocol';

type Alert = Extract<RelayMessage, { kind: 'alert' }>;

/** How long each preview alert stays on screen, ms. */
export const PREVIEW_STEP_MS = 3200;

/** A knock from the left, a doorbell from the right, a smoke alarm (urgent: the full screen), a voice ahead. */
export const PREVIEW_ALERTS: readonly Alert[] = Object.freeze([
  { v: 1, kind: 'alert', class: 'knock', side: 'left', urgency: 'medium', label: 'Knock', vibrate: [120, 120, 120] },
  { v: 1, kind: 'alert', class: 'doorbell', side: 'right', urgency: 'medium', label: 'Doorbell', vibrate: [300, 150, 300] },
  { v: 1, kind: 'alert', class: 'alarm', side: 'left', urgency: 'high', label: 'Alarm', vibrate: [150, 100, 150, 100, 150] },
  { v: 1, kind: 'alert', class: 'voice', side: 'centre', urgency: 'low', label: 'Voice', vibrate: [400] },
]);
