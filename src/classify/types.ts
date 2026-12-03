import type { SoundClass } from '../events';

export interface ClassMapEntry {
  index: number;
  mid: string;
  name: string;
}

export interface LabelMap {
  /** Display name of each Index, length 521. */
  readonly names: readonly string[];
  /** Sound class of each Index, length 521. */
  readonly classOf: readonly SoundClass[];
  /** Indexes of each sound class, ascending. */
  readonly members: Readonly<Record<SoundClass, readonly number[]>>;
  /** Class of an Index; `other` for anything that is not an integer 0 to 520. */
  classForIndex(index: number): SoundClass;
}

export interface Classification {
  class: SoundClass;
  label: string;
  /** 0..1 */
  confidence: number;
}

export interface ClassifierOptions {
  modelUrl?: string;
  classMapUrl?: string;
  threshold?: number;
  fetchFunc?: typeof fetch;
  /**
   * `'wasm'` runs the model on the TF.js WASM backend (no WebGL read-backs, so no GPU stalls), falling back to
   * TF.js's default when WASM cannot start. Left out, the backend the caller set (or TF.js's default) is kept.
   */
  backend?: 'wasm';
  /** Called with the download fraction 0 to 1 as the model files arrive. A throwing callback is ignored. */
  onProgress?: (fraction: number) => void;
}

export interface Classifier {
  /** The TF.js backend the model runs on (`'webgl'`, `'cpu'`, ...), read once after `tf.ready()`; `'unknown'` if none. */
  readonly backend: string;
  classify(frame: Float32Array): Promise<Classification>;
  dispose(): void;
}

export type ClassifyErrorCode = 'model-load-failed' | 'class-map-invalid' | 'invalid-frame' | 'inference-failed' | 'disposed';
