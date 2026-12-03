import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { idleView, PREVIEW_EDGE_MS, PREVIEW_IDLE_WORD, PREVIEW_TITLE_PAIRED, PREVIEW_TITLE_SIMULATED, previewView } from '../../src/station/phone-preview';

// phone-preview R2: the preview's view model, pure.
describe('previewView (phone-preview R2)', () => {
  it('draws the pulses of the side cue and the rhythm as ticks in proportion to their ms', () => {
    const v = previewView({ class: 'knock', side: 'left', vibrate: [100, 100, 100] }, false);
    // phoneVibration('left', [100, 100, 100]) = [40, 160, 100, 100, 100]: three pulses over 500 ms.
    expect(v.totalMs).toBe(500);
    expect(v.ticks).toEqual([
      { startMs: 0, ms: 40, leftPct: 0, widthPct: 8 },
      { startMs: 200, ms: 100, leftPct: 40, widthPct: 20 },
      { startMs: 400, ms: 100, leftPct: 80, widthPct: 20 },
    ]);
  });

  it('adds two cue ticks for right and none for centre or unknown', () => {
    const rhythm = [200, 100, 200];
    expect(previewView({ class: 'doorbell', side: 'right', vibrate: rhythm }, false).ticks).toHaveLength(4);
    expect(previewView({ class: 'baby', side: 'centre', vibrate: rhythm }, false).ticks).toHaveLength(2);
    expect(previewView({ class: 'baby', side: 'unknown', vibrate: rhythm }, false).ticks).toHaveLength(2);
  });

  it('is urgent only for the high classes, with the words of the phone page', () => {
    const baby = previewView({ class: 'baby', side: 'centre', vibrate: [200, 100, 200] }, false);
    expect(baby).toMatchObject({ cls: 'baby', word: 'Baby', detail: 'Centre · Urgent', arrow: 'centre', edge: 'both', urgent: true, urgency: 'high' });
    const knock = previewView({ class: 'knock', side: 'left', vibrate: [100, 100, 100] }, false);
    expect(knock).toMatchObject({ word: 'Knock', detail: 'Left · Medium', arrow: 'left', edge: 'left', urgent: false });
    expect(previewView({ class: 'doorbell', side: 'right', vibrate: [100] }, false)).toMatchObject({ detail: 'Right · Medium', edge: 'right' });
    expect(previewView({ class: 'voice', side: 'unknown', vibrate: [100] }, false)).toMatchObject({ detail: 'Side unknown · Low', arrow: 'unknown', edge: 'none', urgent: false });
  });

  it('titles the preview simulated unless a phone is paired', () => {
    const c = { class: 'knock' as const, side: 'left' as const, vibrate: [100] };
    expect(previewView(c, false).title).toBe('Phone preview (simulated)');
    expect(previewView(c, true).title).toBe('Your phone band');
    expect(PREVIEW_TITLE_SIMULATED).toBe('Phone preview (simulated)');
    expect(PREVIEW_TITLE_PAIRED).toBe('Your phone band');
  });

  it('flashes the edge for 800 ms, like the phone page', () => {
    expect(PREVIEW_EDGE_MS).toBe(800);
  });

  it('keeps ticks in order, inside the pattern, never overlapping and one per pulse (property)', () => {
    const side = fc.constantFrom(...(['left', 'right', 'centre', 'unknown'] as const));
    const cls = fc.constantFrom(...(['knock', 'doorbell', 'alarm', 'baby', 'vehicle', 'voice'] as const));
    fc.assert(
      fc.property(cls, side, fc.array(fc.integer({ min: 40, max: 400 }), { minLength: 1, maxLength: 12 }), fc.boolean(), (c, s, rhythm, paired) => {
        const v = previewView({ class: c, side: s, vibrate: rhythm }, paired);
        const cue = s === 'left' ? 1 : s === 'right' ? 2 : 0;
        expect(v.ticks).toHaveLength(Math.ceil(rhythm.length / 2) + cue);
        let end = 0;
        for (const t of v.ticks) {
          expect(t.startMs).toBeGreaterThanOrEqual(end);
          end = t.startMs + t.ms;
          expect(t.leftPct).toBeGreaterThanOrEqual(0);
          expect(t.leftPct + t.widthPct).toBeLessThanOrEqual(100.02);
          expect(t.widthPct).toBeCloseTo((t.ms / v.totalMs) * 100, 1);
        }
        expect(end).toBeLessThanOrEqual(v.totalMs);
      }),
    );
  });
});

describe('idleView (phone-preview R2.5)', () => {
  it('waits for a sound: no class, no ticks, no arrow, no edge, not urgent', () => {
    expect(idleView(false)).toEqual({
      title: PREVIEW_TITLE_SIMULATED,
      cls: null,
      urgency: null,
      word: PREVIEW_IDLE_WORD,
      detail: '',
      arrow: 'none',
      edge: 'none',
      urgent: false,
      ticks: [],
      totalMs: 0,
    });
    expect(PREVIEW_IDLE_WORD).toBe('Waiting for a sound');
    expect(idleView(true).title).toBe(PREVIEW_TITLE_PAIRED);
  });
});
