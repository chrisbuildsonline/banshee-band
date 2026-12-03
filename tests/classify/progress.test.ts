import * as tf from '@tensorflow/tfjs';
import { describe, expect, it } from 'vitest';
import { createClassifier } from '../../src/classify';
import { createFsFetch, TEST_ORIGIN } from './fs-fetch';

const options = () => ({
  modelUrl: `${TEST_ORIGIN}/models/yamnet/model.json`,
  classMapUrl: `${TEST_ORIGIN}/models/yamnet/yamnet_class_map.csv`,
  fetchFunc: createFsFetch().fetchFunc,
});

describe('createClassifier onProgress (demo-autoplay R3.1)', { timeout: 180_000 }, () => {
  it('reports fractions from 0 to 1, ending at 1, and a callback that throws does not break the load', async () => {
    await tf.setBackend('cpu');
    const seen: number[] = [];
    let first = true;
    const classifier = await createClassifier({
      ...options(),
      onProgress: (fraction) => {
        seen.push(fraction);
        if (first) {
          first = false;
          throw new Error('a bad callback');
        }
      },
    });
    try {
      expect(seen.length).toBeGreaterThan(0);
      for (const f of seen) {
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1);
      }
      expect(seen[seen.length - 1]).toBeCloseTo(1, 5);
      expect((await classifier.classify(new Float32Array(15600))).class).toBeDefined();
    } finally {
      classifier.dispose();
    }
  });

  it('loads as before without the option', async () => {
    await tf.setBackend('cpu');
    const classifier = await createClassifier(options());
    try {
      expect(classifier.backend).toBe(tf.getBackend());
    } finally {
      classifier.dispose();
    }
  });
});
