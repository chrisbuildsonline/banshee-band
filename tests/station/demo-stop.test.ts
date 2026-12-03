import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');
const stop = read('src/station/demo-stop.ts');
const css = read('src/station/station.css');
const station = read('src/station/station.ts');
const emptyField = read('src/station/empty-field.ts');
const classifier = read('src/classify/classifier.ts');
const runDemo = station.slice(station.indexOf('async function runDemo'), station.indexOf('// Live listening'));

describe('the Stop demo pill (demo-autoplay R2.1, R2.4, R2.5)', () => {
  it('is a hidden secondary pill button with the words "Stop demo" and an aria-hidden square glyph', () => {
    expect(stop).toMatch(/createElement\('button'\)/);
    expect(stop).toMatch(/type = 'button'/);
    expect(stop).toMatch(/bb-pill bb-pill--secondary bb-station-demo-stop/);
    expect(stop).toMatch(/Stop demo/);
    expect(stop).toMatch(/<rect|createElementNS\([^)]*'rect'\)|'rect'/);
    expect(stop).toMatch(/aria-hidden/);
    expect(stop).toMatch(/hidden = true/);
  });

  it('has a [hidden] rule that wins over the pill display, a glyph sized in tokens, no animation and no colour literal', () => {
    expect(css).toMatch(/\.bb-station-demo-stop\[hidden\]\s*\{[^}]*display:\s*none/);
    const rule = css.slice(css.indexOf('.bb-station-demo-stop'));
    const block = rule.slice(0, rule.indexOf('\n}\n') + 3);
    expect(block).toMatch(/var\(--bb-space-/);
    expect(block).not.toMatch(/animation|transition/);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
  });

  it('sits in the ghost field head and is shown and hidden by runDemo', () => {
    expect(station).toMatch(/mountDemoStop\(ghostTitles/);
    expect(runDemo).toMatch(/demoStop\.show\(\)/);
    expect(runDemo).toMatch(/demoStop\.hide\(\)/);
  });

  it('stops after the current step: runDemo checks the stop flag at the top of a step and after the wait, and frees the chips', () => {
    expect(runDemo).toMatch(/for \(const \[i, step\] of DEMO_STEPS\.entries\(\)\) \{\s*if \(stopRequested\) break;/);
    expect(runDemo).toMatch(/await new Promise\(\(done\) => setTimeout\(done, wait\)\);\s*if \(stopRequested\) \{\s*setRunning\(null\);\s*break;/);
    expect(runDemo).toMatch(/trySound\.setSide\(chosenBefore\)/);
  });

  it('hands the focus to the Play again pill when the Stop pill had it as it goes (final polish)', () => {
    expect(runDemo).toMatch(/document\.activeElement === demoStop\.button/);
    expect(runDemo).toMatch(/playAgain\.focus\(\)/);
  });
});

describe('autoplay wiring in the station (demo-autoplay R1)', () => {
  it('decides with shouldAutoplay from the four inputs and sets the flag before it starts', () => {
    expect(station).toMatch(/shouldAutoplay\(\{\s*reducedMotion/);
    expect(station).toMatch(/prefers-reduced-motion: reduce/);
    expect(station).toMatch(/savedRoom\(sessionStore\(\)\)/);
    expect(station).toMatch(/hasAutoplayed\(browserStorage\(\)\)/);
    expect(station.indexOf('markAutoplayed(browserStorage())')).toBeGreaterThan(-1);
    expect(station.indexOf('markAutoplayed(browserStorage())')).toBeLessThan(station.indexOf('void runDemo()', station.indexOf('markAutoplayed(browserStorage())')));
  });

  it('listens for pointerdown and keydown until the load settles, and then stops', () => {
    expect(station).toMatch(/addEventListener\('pointerdown'/);
    expect(station).toMatch(/addEventListener\('keydown'/);
    expect(station).toMatch(/removeEventListener\('pointerdown'/);
    expect(station).toMatch(/removeEventListener\('keydown'/);
  });

  it('never looks at navigator.webdriver, anywhere in the station', () => {
    expect(station + emptyField + stop).not.toMatch(/webdriver/);
  });

  it('a queued demo wins over an autoplay and does not set the flag', () => {
    expect(station).toMatch(/if \(!queuedDemo\) return;/);
    expect(station).toMatch(/!queuedDemo && !busy && shouldAutoplay/);
  });
});

describe('the queued press and the progress (demo-autoplay R3)', () => {
  it('the empty field takes progress and queued state, and a press while loading calls onDemo', () => {
    expect(emptyField).toMatch(/setProgress\(/);
    expect(emptyField).toMatch(/setQueued\(/);
    expect(emptyField).toMatch(/if \(busy \|\| queued\) return;\s*options\.onDemo\(\)/);
  });

  it('the station hands the classifier an onProgress that feeds the button, and the classifier passes it to the loader', () => {
    expect(station).toMatch(/onProgress: \(fraction\) => empty\?\.setProgress\(fraction\)/);
    expect(classifier).toMatch(/tf\.loadGraphModel\(modelUrl, \{ fetchFunc, onProgress/);
  });

  it('a failed load clears the queue and shows the model message', () => {
    expect(station).toMatch(/queuedDemo = false;\s*empty\?\.setQueued\(false\);\s*trySound\.setMessage\(MODEL_FAILED\)/);
  });
});
