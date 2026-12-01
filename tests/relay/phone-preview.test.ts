import { describe, expect, it } from 'vitest';
import { PREVIEW_ALERTS, PREVIEW_STEP_MS } from '../../src/relay/phone-preview';
import { validateMessage } from '../../src/relay/protocol';

describe('phone band preview', () => {
  it('plays only alerts a station could send', () => {
    for (const a of PREVIEW_ALERTS) expect(validateMessage(structuredClone(a)), a.label).toEqual({ ok: true, message: a });
  });

  it('shows left, right and centre, and one urgent alert that is followed by one that is not', () => {
    expect(new Set(PREVIEW_ALERTS.map((a) => a.side))).toEqual(new Set(['left', 'right', 'centre']));
    const urgent = PREVIEW_ALERTS.findIndex((a) => a.urgency === 'high');
    expect(urgent).toBeGreaterThanOrEqual(0);
    expect(PREVIEW_ALERTS[(urgent + 1) % PREVIEW_ALERTS.length].urgency).not.toBe('high');
  });

  it('holds each alert long enough to read', () => {
    expect(PREVIEW_STEP_MS).toBeGreaterThanOrEqual(2500);
  });
});
