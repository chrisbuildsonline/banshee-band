import { describe, expect, it } from 'vitest';
import { phoneView } from '../../src/relay/phone-view';

const alert = (side: 'left' | 'right' | 'centre' | 'unknown', urgency: 'low' | 'medium' | 'high' = 'medium') =>
  ({ v: 1 as const, kind: 'alert' as const, class: 'knock' as const, side, urgency, label: 'Knock', vibrate: [70, 100, 70] });

describe('phone view (phone-band R10.5, R10.8)', () => {
  it('names the side, points the arrow, picks the edge and says it in one sentence', () => {
    expect(phoneView(alert('left'))).toEqual({ classWord: 'Knock', sideWord: 'Left', urgencyWord: 'Medium', arrow: 'left', edge: 'left', announcement: 'Knock, from the left, medium urgency' });
    expect(phoneView(alert('right', 'high'))).toMatchObject({ sideWord: 'Right', urgencyWord: 'High', arrow: 'right', edge: 'right', announcement: 'Knock, from the right, high urgency' });
    expect(phoneView(alert('centre', 'low'))).toMatchObject({ sideWord: 'Centre', arrow: 'centre', edge: 'both', announcement: 'Knock, from the centre, low urgency' });
    expect(phoneView(alert('unknown'))).toMatchObject({ sideWord: 'Side unknown', arrow: 'unknown', edge: 'none', announcement: 'Knock, side unknown, medium urgency' });
  });
});
