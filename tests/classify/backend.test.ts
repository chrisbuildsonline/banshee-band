import * as tf from '@tensorflow/tfjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClassifier, type Classifier } from '../../src/classify';
import { selectBackend, type TfLike } from '../../src/classify/backend';
import { WASM_PATHS } from '../../src/classify/wasm-paths';
import { createFsFetch, TEST_ORIGIN } from './fs-fetch';

/** A fake TF.js: `setBackend` answers from `accept`, `getBackend` reports the current one. */
function fakeTf(start: string, accept: (name: string) => boolean | Error): TfLike & { calls: string[] } {
  let current = start;
  const calls: string[] = [];
  return {
    calls,
    getBackend: () => current,
    ready: async () => undefined,
    async setBackend(name: string) {
      calls.push(name);
      const ok = accept(name);
      if (ok instanceof Error) throw ok;
      if (ok) current = name;
      return ok;
    },
  };
}

describe('selectBackend (ghost-first R8)', () => {
  it('switches to wasm after enabling it', async () => {
    const t = fakeTf('webgl', () => true);
    let enabled = 0;
    expect(await selectBackend(t, 'wasm', async () => void enabled++)).toBe('wasm');
    expect(enabled).toBe(1);
  });

  it('without a wish it keeps the default and never enables wasm', async () => {
    const t = fakeTf('webgl', () => true);
    expect(await selectBackend(t, undefined, async () => { throw new Error('must not run'); })).toBe('webgl');
    expect(t.calls).toEqual([]);
  });

  it('falls back to the default when the import fails, setBackend says no or throws', async () => {
    expect(await selectBackend(fakeTf('webgl', () => true), 'wasm', async () => { throw new Error('no module'); })).toBe('webgl');
    expect(await selectBackend(fakeTf('webgl', (n) => n !== 'wasm'), 'wasm', async () => undefined)).toBe('webgl');
    expect(await selectBackend(fakeTf('cpu', (n) => (n === 'wasm' ? new Error('boom') : true)), 'wasm', async () => undefined)).toBe('cpu');
  });

  it('maps all three binaries by file name (setWasmPaths refuses a partial map)', () => {
    expect(Object.keys(WASM_PATHS).sort()).toEqual(['tfjs-backend-wasm-simd.wasm', 'tfjs-backend-wasm-threaded-simd.wasm', 'tfjs-backend-wasm.wasm']);
    for (const [name, url] of Object.entries(WASM_PATHS)) expect(url, name).toMatch(new RegExp(`${name.replace(/\./g, '\\.')}$`));
  });
});

describe('createClassifier with backend wasm in Node', { timeout: 120_000 }, () => {
  let classifier: Classifier;

  beforeAll(async () => {
    await tf.setBackend('cpu');
    classifier = await createClassifier({
      modelUrl: `${TEST_ORIGIN}/models/yamnet/model.json`,
      classMapUrl: `${TEST_ORIGIN}/models/yamnet/yamnet_class_map.csv`,
      fetchFunc: createFsFetch().fetchFunc,
      backend: 'wasm',
    });
  }, 120_000);

  afterAll(() => classifier?.dispose());

  it('reports the backend it really runs on, and classifies', async () => {
    expect(classifier.backend).toBe(tf.getBackend());
    const result = await classifier.classify(new Float32Array(15600));
    expect(result.class).toBeDefined();
  });
});
