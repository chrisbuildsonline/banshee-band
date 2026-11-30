// Which TF.js backend the classifier runs on (ghost-first R8). Logic only: TF.js and the WASM set-up are passed in.

/** The part of TF.js this file uses. */
export interface TfLike {
  getBackend(): string;
  setBackend(name: string): Promise<boolean>;
  ready(): Promise<void>;
}

/**
 * With `wanted` 'wasm': runs `enableWasm` (the dynamic import of the WASM package and its paths), switches to
 * 'wasm' and returns it. On any failure (the import throws, `setBackend` says no or throws, `ready` rejects) it
 * goes back to the backend TF.js had before and returns that. Without `wanted` it only waits for TF.js and
 * returns the backend in use.
 */
export async function selectBackend(tf: TfLike, wanted: 'wasm' | undefined, enableWasm: () => Promise<void>): Promise<string> {
  await tf.ready();
  const before = tf.getBackend();
  if (wanted !== 'wasm') return before;
  try {
    await enableWasm();
    if (!(await tf.setBackend('wasm'))) throw new Error('wasm did not start');
    await tf.ready();
    return tf.getBackend();
  } catch {
    if (tf.getBackend() !== before) await tf.setBackend(before).catch(() => false);
    return tf.getBackend();
  }
}

/** Loads the WASM backend package and points it at the bundled binaries. */
export async function enableWasm(): Promise<void> {
  const [{ setWasmPaths }, { WASM_PATHS }] = await Promise.all([import('@tensorflow/tfjs-backend-wasm'), import('./wasm-paths')]);
  setWasmPaths(WASM_PATHS);
}
