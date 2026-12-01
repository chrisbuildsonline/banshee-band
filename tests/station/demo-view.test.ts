import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEMO_LABEL, DEMO_LOADING, LOADING_LISTENER, demoView } from '../../src/station/demo-view';
import { LISTEN_NOTE } from '../../src/station/listen';

const params = { seed: 20261201, numRuns: 200 };

describe('the demo button while the model loads (fast-hero R1)', () => {
  it('says "Loading the listener…" with a spinner, aria-disabled and aria-busy, and no play icon', () => {
    expect(demoView({ loading: true, busy: false })).toEqual({
      label: 'Loading the listener…',
      spinner: true,
      playIcon: false,
      ariaDisabled: true,
      ariaBusy: true,
    });
  });

  it('becomes "Play the demo" with the play icon, no spinner, enabled and not busy, when the model is ready', () => {
    expect(demoView({ loading: false, busy: false })).toEqual({
      label: 'Play the demo',
      spinner: false,
      playIcon: true,
      ariaDisabled: false,
      ariaBusy: false,
    });
  });

  it('while a run is in progress (model ready) keeps the label and icon, is aria-disabled and is not aria-busy', () => {
    expect(demoView({ loading: false, busy: true })).toEqual({
      label: 'Play the demo',
      spinner: false,
      playIcon: true,
      ariaDisabled: true,
      ariaBusy: false,
    });
  });

  it('uses the one loading wording everywhere: the button, the Try a sound message and the Listen message', () => {
    expect(DEMO_LOADING).toBe('Loading the listener…');
    expect(LOADING_LISTENER).toBe(DEMO_LOADING);
    expect(DEMO_LABEL).toBe('Play the demo');
  });

  it('property: the spinner, the busy state and the missing play icon always go together with the loading label', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), (loading, busy) => {
        const v = demoView({ loading, busy });
        expect(v.spinner).toBe(loading);
        expect(v.ariaBusy).toBe(loading);
        expect(v.playIcon).toBe(!loading);
        expect(v.label).toBe(loading ? DEMO_LOADING : DEMO_LABEL);
        expect(v.ariaDisabled).toBe(loading || busy);
      }),
      params,
    );
  });
});

describe('the Listen card sentence (fast-hero R6)', () => {
  it('is one short sentence that keeps the privacy meaning', () => {
    expect(LISTEN_NOTE).toBe('Listens on this device only. Nothing is recorded or sent.');
    expect(LISTEN_NOTE).toMatch(/on this device/);
    expect(LISTEN_NOTE).toMatch(/recorded or sent/);
  });
});
