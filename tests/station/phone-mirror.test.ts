import { describe, expect, it } from 'vitest';
import { MIRROR_PAIRED, MIRROR_SIMULATED, mirrorView } from '../../src/station/phone-mirror';

describe('the phone mirror view (round 5)', () => {
  it('shows the urgent baby from the centre, labelled as a simulated preview when no phone is paired', () => {
    const v = mirrorView({ class: 'baby', side: 'centre', vibrate: [200, 100, 200] }, false);
    expect(v).toMatchObject({ word: 'Baby', arrow: 'centre', urgent: true, caption: MIRROR_SIMULATED, buzzMs: 500 });
    expect(MIRROR_SIMULATED).toMatch(/simulated/);
  });

  it('says Phone band when paired, and adds the side cue ticks to the buzz time', () => {
    const v = mirrorView({ class: 'knock', side: 'left', vibrate: [100, 100, 100] }, true);
    expect(v).toMatchObject({ word: 'Knock', arrow: 'left', urgent: false, caption: MIRROR_PAIRED });
    expect(v.buzzMs).toBeGreaterThan(300);
  });
});
