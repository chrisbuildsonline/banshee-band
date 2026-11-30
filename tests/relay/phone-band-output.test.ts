import { describe, expect, it } from 'vitest';
import type { HapticCommand } from '../../src/haptics';
import { classLabel, createPhoneBandOutput } from '../../src/relay/phone-band-output';
import type { RelayMessage } from '../../src/relay/protocol';

const command = (level = 1): HapticCommand => ({
  eventId: 'e',
  class: 'knock',
  side: 'left',
  sideKnown: true,
  priority: 1,
  segments: [{ ms: 70, left: level, right: level * 0.3 }, { ms: 100, left: 0, right: 0 }, { ms: 70, left: level, right: level * 0.3 }],
  vibrate: [70, 100, 70],
  totalMs: 240,
});

function output(connected: boolean, throws = false) {
  const posted: RelayMessage[] = [];
  const o = createPhoneBandOutput({
    post: (m) => {
      if (throws) throw new Error('gone');
      posted.push(m);
    },
    urgencyOf: () => 'medium',
    connected: () => connected,
  });
  return { o, posted };
}

describe('phone-band output (phone-band R8)', () => {
  it('posts the alert with the class label and the rhythm unchanged, and a stop', () => {
    const { o, posted } = output(true);
    expect(o.kind).toBe('phone-band');
    expect(o.available()).toBe(true);
    const c = command();
    o.play(c);
    o.stop();
    expect(posted).toEqual([{ v: 1, kind: 'alert', class: 'knock', side: 'left', urgency: 'medium', label: 'Knock', vibrate: [70, 100, 70] }, { v: 1, kind: 'stop' }]);
    expect(c.vibrate).toEqual([70, 100, 70]);
    expect(['knock', 'doorbell', 'alarm', 'baby', 'vehicle', 'voice'].map((k) => classLabel(k as never))).toEqual(['Knock', 'Doorbell', 'Alarm', 'Baby', 'Vehicle', 'Voice']);
  });

  it('posts nothing without a phone, or for a strength of 0, and swallows a throwing post', () => {
    const off = output(false);
    off.o.play(command());
    off.o.stop();
    expect(off.posted).toEqual([]);
    expect(off.o.available()).toBe(false);
    const silent = output(true);
    silent.o.play(command(0));
    expect(silent.posted).toEqual([]);
    const broken = output(true, true);
    expect(() => broken.o.play(command())).not.toThrow();
    expect(() => broken.o.stop()).not.toThrow();
  });
});
