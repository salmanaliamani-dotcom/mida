// Promise-based tweens driven by the render loop.
const active = new Set();
export let timeScale = 1;
export const setTimeScale = (v) => { timeScale = v; };

export const ease = {
  linear: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  elastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};

/** Runs fn(easedT, rawT) every frame for `dur` seconds; resolves when done. */
export function tween(dur, fn, easing = ease.out) {
  return new Promise((resolve) => {
    if (dur <= 0) { fn(1, 1); resolve(); return; }
    active.add({ t: 0, dur, fn, easing, resolve });
  });
}
export const wait = (dur) => tween(dur, () => {}, ease.linear);

export function updateTweens(dt) {
  const d = dt * timeScale;
  for (const a of active) {
    a.t += d;
    const k = Math.min(1, a.t / a.dur);
    try { a.fn(a.easing(k), k); } catch (err) { console.error(err); a.t = a.dur; }
    if (a.t >= a.dur) { active.delete(a); a.resolve(); }
  }
}

/** Real-time sleep that does not depend on the render loop (for DOM-only pauses). */
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms / timeScale));
