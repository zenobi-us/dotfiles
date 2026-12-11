// @ts-check
// anim/motion — FROM OBSERVATION TO AN OPERATOR. Motion studied in a reference, a clip or a sentence becomes a small
// object that answers "where is each part at time t", which any mover then follows.
//
// Three ways in, one way out (a Motion: at(t, out) writes one value per channel; value(t, i) reads one):
//
//   DESCRIBED   what you can say about it after watching: how long one cycle takes, how far it goes, which part
//               trails which, whether it lingers at the ends or snaps through.
//     const SWAY = motionOf({ period: 2.4, amp: [9, 14, 20], lag: 0.08, ease: 'hold', parts: 3 });
//     // three parts of one arm, each 8 % of the cycle behind the one before, dwelling at the ends: degrees
//
//   KEYED       timed key poses read off frames (time in seconds, then one value per channel):
//     const PECK = motionOf({ keys: [[0, 0, 0], [0.5, -4, 0], [0.62, 22, 3], [0.7, 22, 3], [1.1, 0, 0]], lag: [0, 0.04] });
//     const DROP = motionOf({ keys: [[0, 0], [0.12, 6], [0.4, 0]], once: true, ease: 'out' });   // a one-off action
//
//   MEASURED    positions tracked in a clip, frame by frame (px, degrees, anything): the period, size, offset, phase
//               and the lag between channels are fitted, and what comes back is a description you can read and edit.
//     const d = motionFromSamples(ys, { fps: 12 });      // { period, amp, bias, phase, lag, skew, ease, fit }
//     const BOB = motionOf(d);
//
// Then: part.turnTo(SWAY.value(t, 0)) · createDriver({ motion: SWAY, to }) (live/field.js: on the scene clock) ·
// fieldOf((x, y, t, out) => { out[0] = 0; out[1] = BOB.value(t, 0); }) (a Field many things read).
//
// What to look for in a reference before writing one: the PERIOD (count frames between two like poses), the EXTREMES
// (the two poses furthest apart: their difference is 2 × amp, their middle is the bias), the TIMING between them (as
// long out as back = 'sine'; lingers at the ends = 'hold'; quick out, slow back = skew 0.2 … 0.35; never slows =
// 'linear'; touches down and leaves at speed = 'bounce'), and the ORDER the parts move in (the part nearest what drives
// the motion leads; each one further out trails by 5 … 12 % of the cycle and travels further). `steps` holds the
// result to that many poses per cycle: 6 … 12 reads as drawn animation, more as a tween.
//
// Pure, and allocation-free in at() (value() hands a number back: in a tick that must not allocate, call at() into a
// typed array of your own): the same t always gives the same values, so a motion loops in a film
// (M.snap(T) makes its period divide the loop) and runs the same in a game. Values are plain numbers: the motion does
// not know whether they are px, degrees or shares; amplitudes in px are px of YOUR frame (scale them yourself).

import { snapPeriod } from '../core/period.js';
import { createKeyLoop, keyLoopSlot } from './keys.js';

const TAU = Math.PI * 2;
/** timing shapes of a described motion (between the two extremes) and of the segments of a one-off */
export const MOTION_EASES = Object.freeze(['sine', 'linear', 'hold', 'bounce', 'in', 'out']);

/** @typedef {{ period?: number, amp?: number | ArrayLike<number>, bias?: number | ArrayLike<number>,
 *   phase?: number | ArrayLike<number>, lag?: number | ArrayLike<number>, skew?: number,
 *   ease?: string | ((c: number) => number), parts?: number, steps?: number, keys?: number[][], once?: boolean,
 *   tension?: number }} MotionDesc
 *   period s · amp, bias in your units, per part or one for all · phase: cycles (0..1) · lag: cycles each part trails
 *   the one before (a number), or its own lag per part (an array) · skew: share of the cycle spent going out (0.5)
 *   · steps: poses per cycle (0 = smooth) · keys: rows [time s, v0, v1, …] · once: play to the last key and hold
 * @typedef {{ period: number, channels: number, once: boolean, duration: number,
 *   at: (t: number, out: Float32Array | Float64Array | number[]) => any, value: (t: number, i?: number) => number,
 *   snap: (T: number) => Motion }} Motion */

const arr = (/** @type {any} */ v, /** @type {number} */ n, /** @type {number} */ d) => {
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) a[i] = v === undefined || v === null ? d : typeof v === 'number' ? v : +(v[i] ?? v[v.length - 1] ?? d);
  return a;
};

/** the wave of a described motion: -1 at c = 0, +1 at c = skew, back to -1 at c = 1, shaped by `ease` */
function waveAt(/** @type {number} */ c, /** @type {number} */ skew, /** @type {number} */ ease) {
  c -= Math.floor(c);
  if (ease === 3) return 2 * Math.abs(Math.sin(Math.PI * c)) - 1;            // bounce: leaves and lands at speed
  const up = c < skew, u = up ? c / skew : (c - skew) / (1 - skew);
  let e = u;
  if (ease === 0) e = 0.5 - 0.5 * Math.cos(Math.PI * u);                      // sine
  else if (ease === 2) { const s = u * u * (3 - 2 * u); e = s * s * (3 - 2 * s); }   // hold: dwells at both ends
  else if (ease === 4) e = u * u;
  else if (ease === 5) e = 1 - (1 - u) * (1 - u);
  return up ? 2 * e - 1 : 1 - 2 * e;
}

/**
 * A Motion from a description or from timed keys (see the head of this file).
 * @param {MotionDesc} d @returns {Motion}
 */
export function motionOf(d) {
  const fn = typeof d.ease === 'function' ? d.ease : null;
  const ease = fn ? -1 : Math.max(0, MOTION_EASES.indexOf(/** @type {string} */ (d.ease ?? 'sine')));
  if (!fn && d.ease !== undefined && MOTION_EASES.indexOf(/** @type {string} */ (d.ease)) < 0) throw new Error(`motionOf: no ease "${d.ease}" (have: ${MOTION_EASES.join(', ')}, or a function c => -1..1)`);
  const steps = Math.max(0, Math.round(d.steps ?? 0));
  const P = new Float64Array([d.period ?? 1]);
  if (d.keys && d.keys.length) {
    const K = d.keys, n = K[0].length - 1, t0 = K[0][0], tN = K[K.length - 1][0], once = !!d.once;
    if (n < 1 || !(tN > t0)) throw new Error('motionOf: `keys` needs rows [time, value, …] with rising times');
    if (!(d.period > 0)) P[0] = tN - t0;
    const lag = Array.isArray(d.lag) || ArrayBuffer.isView(d.lag) ? arr(d.lag, n, 0) : arr(0, n, 0).map((_, i) => i * +(d.lag ?? 0));
    const scratch = new Float64Array(n);
    let any = false;
    for (let i = 0; i < n; i++) any = any || lag[i] !== 0;
    // a loop: periodic keys (anim/keys.js); a closing key that repeats the first one at t = period is dropped
    const rows = [];
    for (let i = 0; i < K.length; i++) { const c = (K[i][0] - t0) / P[0]; if (!once && c >= 1 - 1e-9) continue; rows.push([c, ...K[i].slice(1)]); }
    const loop = once ? null : createKeyLoop(rows, { tension: d.tension ?? 0.75 });
    // the time of the pose wanted, as a typed slot: a float handed to a call that is not inlined is a heap number
    const TQ = new Float64Array(2);
    const one = (/** @type {any} */ out) => {
      const t = TQ[0];
      if (loop) { let c = t / P[0]; if (steps) c = Math.floor(c * steps + 1e-9) / steps; TQ[1] = c; keyLoopSlot(loop, TQ, out); return; }
      const tt = t0 + (t < 0 ? 0 : t);
      let j = 1;
      while (j < K.length - 1 && tt > K[j][0]) j++;
      const a = K[j - 1], b = K[j];
      let u = tt >= b[0] ? 1 : tt <= a[0] ? 0 : (tt - a[0]) / (b[0] - a[0]);
      u = ease === 1 ? u : ease === 4 ? u * u : ease === 5 ? 1 - (1 - u) * (1 - u) : u * u * (3 - 2 * u);
      for (let i = 0; i < n; i++) out[i] = a[i + 1] + (b[i + 1] - a[i + 1]) * u;
    };
    /** @type {Motion} */
    const M = {
      get period() { return P[0]; }, channels: n, once, duration: tN - t0,
      at(t, out) {
        if (!any) { TQ[0] = t; one(out); return out; }
        for (let i = 0; i < n; i++) { TQ[0] = t - lag[i] * P[0]; one(scratch); out[i] = scratch[i]; }   // follow-through: the same keys, later
        return out;
      },
      value(t, i = 0) { TQ[0] = t - lag[i] * P[0]; one(scratch); return scratch[i]; },
      snap(T) { if (!once) P[0] = snapPeriod(P[0], T); return M; },
    };
    return M;
  }
  const n = Math.max(1, Math.round(d.parts ?? (typeof d.amp === 'object' && d.amp ? d.amp.length : 1)));
  const amp = arr(d.amp, n, 1), bias = arr(d.bias, n, 0), phase = arr(d.phase, n, 0), skew = Math.min(0.95, Math.max(0.05, d.skew ?? 0.5));
  const lag = Array.isArray(d.lag) || ArrayBuffer.isView(d.lag) ? arr(d.lag, n, 0) : arr(0, n, 0).map((_, i) => i * +(d.lag ?? 0));
  const val = (/** @type {number} */ t, /** @type {number} */ i) => {
    let c = t / P[0] + phase[i] - lag[i];
    if (steps) c = Math.floor(c * steps + 1e-9) / steps;
    return bias[i] + amp[i] * (fn ? fn(c - Math.floor(c)) : waveAt(c, skew, ease));
  };
  /** @type {Motion} */
  const M = {
    get period() { return P[0]; }, channels: n, once: false, duration: P[0],
    at(t, out) { for (let i = 0; i < n; i++) out[i] = val(t, i); return out; },
    value(t, i = 0) { return val(t, i); },
    snap(T) { P[0] = snapPeriod(P[0], T); return M; },
  };
  return M;
}

/**
 * Fit a described motion to positions measured in a clip: one number per frame, or one row per frame with a number
 * per channel (tracked parts, top to tip). Finds the period (the first strong peak of the autocorrelation of the
 * widest-moving channel), each channel's middle (bias), half range (amp) and phase (from its fundamental), the mean
 * lag from one channel to the next, and the share of a cycle spent rising (skew). `fit` 0..1 says how periodic the
 * samples were: under 0.5 treat the result as a guess, and key the motion by hand instead.
 * Needs about two cycles of samples. The result is a MotionDesc (plain numbers): read it, round it, hand it to motionOf.
 * @param {ArrayLike<number> | ArrayLike<ArrayLike<number>>} samples @param {{ fps?: number, dt?: number }} [o]
 * @returns {MotionDesc & { period: number, amp: number[], bias: number[], phase: number[], lag: number[], skew: number, fit: number }}
 */
export function motionFromSamples(samples, o = {}) {
  const N = samples.length, dt = o.dt ?? 1 / (o.fps ?? 12);
  if (N < 6) throw new Error('motionFromSamples: needs at least 6 frames (about two cycles of the motion)');
  const multi = typeof samples[0] !== 'number', n = multi ? /** @type {any} */ (samples[0]).length : 1;
  const X = (/** @type {number} */ f, /** @type {number} */ c) => (multi ? /** @type {any} */ (samples[f])[c] : /** @type {any} */ (samples[f]));
  const bias = [], amp = [];
  let wide = 0;
  for (let c = 0; c < n; c++) {
    let lo = Infinity, hi = -Infinity;
    for (let f = 0; f < N; f++) { const v = X(f, c); if (v < lo) lo = v; if (v > hi) hi = v; }
    bias.push((lo + hi) / 2); amp.push((hi - lo) / 2);
    if (amp[c] > amp[wide]) wide = c;
  }
  // period: the lag of the first peak of the autocorrelation that is nearly as strong as the strongest
  const ac = new Float64Array((N >> 1) + 1);
  let e0 = 0;
  for (let f = 0; f < N; f++) { const v = X(f, wide) - bias[wide]; e0 += v * v; }
  let best = 0;
  for (let L = 1; L < ac.length; L++) {
    let s = 0, e = 0;
    for (let f = 0; f + L < N; f++) { const a = X(f, wide) - bias[wide], b = X(f + L, wide) - bias[wide]; s += a * b; e += (a * a + b * b) / 2; }
    ac[L] = e > 0 ? s / e : 0;
  }
  for (let L = 2; L < ac.length - 1; L++) if (ac[L] > ac[L - 1] && ac[L] >= ac[L + 1] && ac[L] > (best ? ac[best] + 0.08 : 0.2)) best = L;
  let first = 0;
  for (let L = 2; L < ac.length - 1 && !first; L++) if (ac[L] > ac[L - 1] && ac[L] >= ac[L + 1] && ac[L] > 0.2 && (!best || ac[L] > ac[best] - 0.15)) first = L;
  let L0 = first || best || Math.max(2, N >> 1);
  // refine between frames (a parabola through the peak and its neighbours)
  let Lf = L0;
  if (L0 > 1 && L0 < ac.length - 1) { const a = ac[L0 - 1], b = ac[L0], c = ac[L0 + 1], den = a - 2 * b + c; if (den < 0) Lf = L0 + (0.5 * (a - c)) / den; }
  const period = Lf * dt, phase = [], lag = [];
  for (let c = 0; c < n; c++) {
    let a = 0, b = 0;
    for (let f = 0; f < N; f++) { const v = X(f, c) - bias[c], w = (TAU * f) / Lf; a += v * Math.cos(w); b += v * Math.sin(w); }
    const ph = Math.atan2(a, b) / TAU + 0.25;                    // x ~ sin(2 pi t / P + phi)  ->  our wave starts at its lowest
    phase.push(ph - Math.floor(ph));
  }
  for (let c = 0; c < n; c++) { let d = phase[0] - phase[c]; d -= Math.round(d); lag.push(c ? d : 0); }
  let up = 0, mv = 0;
  for (let f = 0; f + 1 < N; f++) { const d = X(f + 1, wide) - X(f, wide); if (d !== 0) { mv++; if (d > 0) up++; } }
  const skew = mv ? Math.min(0.9, Math.max(0.1, up / mv)) : 0.5;
  const r = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;
  return { period: r(period), amp: amp.map(r), bias: bias.map(r), phase: phase.map((p, c) => r(p + lag[c])), lag: lag.map(r), skew: r(skew),
    ease: 'sine', parts: n, fit: r(Math.max(0, Math.min(1, ac[L0] || 0))) };
}
