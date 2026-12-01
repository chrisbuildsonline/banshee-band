import { describe, expect, it } from 'vitest';
import { phoneView } from '../../src/relay/phone-view';

type Side = 'left' | 'right' | 'centre' | 'unknown';
type Urgency = 'low' | 'medium' | 'high';
type Cls = 'knock' | 'doorbell' | 'alarm' | 'baby' | 'vehicle' | 'voice';

const alert = (side: Side, urgency: Urgency = 'medium', cls: Cls = 'knock') =>
  ({ v: 1 as const, kind: 'alert' as const, class: cls, side, urgency, label: 'Knock', vibrate: [70, 100, 70] });

describe('phone view (phone-band R10.5, R10.8)', () => {
  it('names the side, points the arrow, picks the edge and says it in one sentence', () => {
    expect(phoneView(alert('left'))).toEqual({ classWord: 'Knock', sideWord: 'Left', urgencyWord: 'Medium', arrow: 'left', edge: 'left', announcement: 'Knock, from the left, medium urgency', urgent: false });
    expect(phoneView(alert('right', 'high'))).toMatchObject({ sideWord: 'Right', urgencyWord: 'Urgent', arrow: 'right', edge: 'right', announcement: 'Knock, from the right, urgent' });
    expect(phoneView(alert('centre', 'low'))).toMatchObject({ sideWord: 'Centre', arrow: 'centre', edge: 'both', announcement: 'Knock, from the centre, low urgency' });
    expect(phoneView(alert('unknown'))).toMatchObject({ sideWord: 'Side unknown', arrow: 'unknown', edge: 'none', announcement: 'Knock, side unknown, medium urgency' });
  });
});

describe('phone view urgent flag (phone-band R18.3)', () => {
  const classes: Cls[] = ['knock', 'doorbell', 'alarm', 'baby', 'vehicle', 'voice'];
  const sides: Side[] = ['left', 'right', 'centre', 'unknown'];
  const expected: Record<Urgency, boolean> = { low: false, medium: false, high: true };

  it('is true only for urgency high, for every class and side', () => {
    for (const cls of classes) {
      for (const side of sides) {
        for (const urgency of ['low', 'medium', 'high'] as const) {
          expect(phoneView(alert(side, urgency, cls)).urgent, `${cls} ${side} ${urgency}`).toBe(expected[urgency]);
        }
      }
    }
  });

  it('keeps the words and the announcement of an urgent alert as they were', () => {
    expect(phoneView(alert('left', 'high', 'alarm'))).toEqual({
      classWord: 'Knock',
      sideWord: 'Left',
      urgencyWord: 'Urgent',
      arrow: 'left',
      edge: 'left',
      announcement: 'Knock, from the left, urgent',
      urgent: true,
    });
  });
});
