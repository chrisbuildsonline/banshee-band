// The phone band as one more haptic output (phone-band R8): every alert the station plays is posted to the room,
// so the runner, the live loop and the engine do not change. Everything comes in through `deps`.
import type { Urgency } from '../events';
import type { HapticClass, HapticCommand } from '../haptics';
import type { HapticOutput } from '../band/types';
import type { RelayMessage } from './protocol';

/** What the output needs: how to post, the urgency of a class, and whether a phone is in the room. */
export interface PhoneBandDeps {
  post(message: RelayMessage): void;
  urgencyOf(cls: HapticClass): Urgency;
  connected(): boolean;
}

const LABELS: Readonly<Record<HapticClass, string>> = Object.freeze({
  knock: 'Knock',
  doorbell: 'Doorbell',
  alarm: 'Alarm',
  baby: 'Baby',
  vehicle: 'Vehicle',
  voice: 'Voice',
});

/** The plain class label an alert carries ("Knock"), never the model's AudioSet name. */
export function classLabel(cls: HapticClass): string {
  return LABELS[cls];
}

/** The output of kind 'phone-band': posts an alert per played command and a stop; available while a phone is connected. */
export function createPhoneBandOutput(deps: PhoneBandDeps): HapticOutput {
  const safePost = (m: RelayMessage) => {
    try {
      deps.post(m);
    } catch {
      // The other outputs still played.
    }
  };
  return {
    kind: 'phone-band',
    available: () => deps.connected(),
    play(command: HapticCommand) {
      if (!deps.connected() || command.segments.every((s) => s.left === 0 && s.right === 0)) return;
      safePost({ v: 1, kind: 'alert', class: command.class, side: command.side, urgency: deps.urgencyOf(command.class), label: classLabel(command.class), vibrate: [...command.vibrate] });
    },
    stop() {
      if (deps.connected()) safePost({ v: 1, kind: 'stop' });
    },
  };
}
