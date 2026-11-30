// The TF.js WASM binaries as URLs Vite bundles (hashed under /assets in the build, so the service worker
// precaches them with the rest of the app). Loaded only by backend.ts, for `backend: 'wasm'`. `setWasmPaths`
// refuses a map without all three names, so the threaded build is listed too; without cross-origin isolation
// (none of the pages has it) TF.js never fetches it and runs the SIMD build.
import plain from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url';
import simd from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url';
import threadedSimd from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-threaded-simd.wasm?url';

/** File name to URL, the form `setWasmPaths` takes. */
export const WASM_PATHS: Readonly<Record<string, string>> = Object.freeze({
  'tfjs-backend-wasm.wasm': plain,
  'tfjs-backend-wasm-simd.wasm': simd,
  'tfjs-backend-wasm-threaded-simd.wasm': threadedSimd,
});
