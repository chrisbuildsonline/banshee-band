// Number ticker (Magic UI NumberTicker, ported): a count rolls up to its new value with an ease-out and lands exactly
// on it. Under reduced motion it shows the value at once.

/** The whole number shown `t` ms into a roll from `from` to `to` over `durationMs`: eased out, exactly `to` at the end. */
export function tickValue(from: number, to: number, t: number, durationMs: number): number {
  if (!(durationMs > 0) || !(t < durationMs) || !Number.isFinite(t)) return to;
  const p = Math.max(0, t) / durationMs;
  return Math.round(from + (to - from) * (1 - (1 - p) ** 3));
}

/** Rolls `el`'s text from `from` to `to` over `durationMs` (requestAnimationFrame), or sets it at once without motion. */
export function tickTo(el: HTMLElement, from: number, to: number, durationMs = 400): void {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || from === to || typeof requestAnimationFrame !== 'function') {
    el.textContent = String(to);
    return;
  }
  const t0 = performance.now();
  const step = (now: number) => {
    const v = tickValue(from, to, now - t0, durationMs);
    el.textContent = String(v);
    if (v !== to || now - t0 < durationMs) requestAnimationFrame(step);
  };
  el.textContent = String(from);
  requestAnimationFrame(step);
}
