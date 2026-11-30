// The TF.js WASM binaries as URLs Vite bundles (hashed under /assets in the build, so the service worker
// precaches them with the rest of the app). Loaded only by backend.ts, for `backend: 'wasm'`. The threaded
// build is left out: it needs cross-origin isolation, and without it TF.js uses the SIMD build.
import plain from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url';
import simd from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url';

/** File name to URL, the form `setWasmPaths` takes. */
export const WASM_PATHS: Readonly<Record<string, string>> = Object.freeze({
  'tfjs-backend-wasm.wasm': plain,
  'tfjs-backend-wasm-simd.wasm': simd,
});
