import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(resolve(import.meta.dirname, '../..', p), 'utf8');
const station = read('src/station/station.ts');
const trySound = read('src/station/try-sound.ts');
const field = read('src/ghosts/field.ts');
const stationCss = read('src/station/station.css').replace(/\/\*[\s\S]*?\*\//g, '');

describe('the side-unknown note follows the field (station-polish R7)', () => {
  it('starts hidden, is set from showUnknownNote, and keeps its words', () => {
    expect(station).toMatch(/unknownNote\.hidden = true/);
    expect(station).toMatch(/unknownNote\.hidden = !showUnknownNote\(/);
    expect(station).toMatch(/unknownNote\.textContent = SIDE_UNKNOWN_NOTE/);
  });

  it('listens to the field and to the one-channel microphone note', () => {
    expect(station).toMatch(/onChange: \(ghosts\) =>/);
    expect(station).toMatch(/kind === 'mono'\) \{\s*monoNoted = true;/);
    expect(station).toMatch(/monoNoted = false;/);
  });

  it('has the field report every change of its ghosts, also an expiry and clear()', () => {
    expect(field).toMatch(/function onSetChange\(\): void \{[\s\S]*options\.onChange\?\.\(/);
  });

  it('removes the hidden note from the layout', () => {
    const rule = [...stationCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1].trim() === '.bb-station-ghosts__unknown[hidden]');
    expect(rule?.[2]).toMatch(/display:\s*none/);
  });
});

describe('the demo gives the side picker back (station-polish R8)', () => {
  it('offers side() and setSide() on Try a sound', () => {
    expect(trySound).toMatch(/side\(\): TrySide;/);
    expect(trySound).toMatch(/setSide\(side: TrySide\): void;/);
    expect(trySound).toMatch(/side: chosenSide,/);
  });

  it('reads the choice before the demo, shows each step, and puts it back in the finally block', () => {
    const demo = station.slice(station.indexOf('async function runDemo()'), station.indexOf('// Live listening'));
    expect(demo).toMatch(/const chosenBefore = trySound\.side\(\);/);
    expect(demo).toMatch(/trySound\.setSide\(step\.side\);/);
    const finallyBlock = demo.slice(demo.indexOf('} finally {'));
    expect(finallyBlock).toMatch(/trySound\.setSide\(chosenBefore\);/);
  });

  it('still runs each step with the side the step names', () => {
    expect(station).toMatch(/runClip\(clip, step\.side\)/);
  });
});
