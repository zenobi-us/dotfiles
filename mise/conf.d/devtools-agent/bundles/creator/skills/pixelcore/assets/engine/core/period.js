// @ts-check
// Periodic time helpers for seamless loops (films, GIFs, idle screens, title cards).
//
// A loop of T seconds is seamless when every moving thing is a PURE FUNCTION of t that repeats after T: a whole
// number of cycles per loop, no simulation state, no drift. These helpers make that the easy path:
//
//   loopT(t, T)                      t wrapped into [0, T)
//   cycle(t, T, n = 1, phase = 0)    0..1 saw: n whole cycles per loop (phase in cycles)
//   wave(t, T, n = 1, phase = 0)     sin of the same: -1..1
//   pulse(t, T, n, phase, width)     0/1: on for `width` of each cycle (blinks, ticks, flashes)
//   snapPeriod(p, T)                 the period nearest p that divides T (T / round(T / p))
//   loopWind(x, t, T, amp = 1)       a wind / sway signal like paint/hang.js windAt, but periodic in T (3 harmonics,
//                                    phase from x so neighbours sway together and far ones differ)
//   loopParticles({ count, life, T, seed }) → { each(t, fn) }  closed-form particles: particle i is at age
//                                    frac(t / life + phase_i); `life` snaps to a divisor of T; each cycle of a particle
//                                    gets its own stable random numbers (r1, r2), so spawn points vary yet repeat
//                                    every loop. fn(i, age 0..1, r1, r2, cycleIndex) — no allocation per call.
//   periodicEnv(env, T)              env.loop = T: the renderer snaps every time-driven LightEnv period to a divisor of T
//                                    and stops every drift (see gfx/lightenv.js 'loop'); this helper just sets it.
//
// Rules of thumb (seamless loops): every motion = f(t mod T) with whole cycles; no createParticles (it simulates),
// no springs or chains stepped from a reset unless the scene runs them for a whole number of periods; check the seam
// with `record --twice` and a capture at t = 0 vs t = T (they must be byte-identical).

import { hash2 } from './rng.js';

const TAU = Math.PI * 2;

/** @param {number} v */
const frac = (v) => v - Math.floor(v);

/**
 * t wrapped into [0, T).
 * @param {number} t @param {number} T loop length (s)
 */
export const loopT = (t, T) => (T > 0 ? t - Math.floor(t / T) * T : t);

/**
 * 0..1 saw with n whole cycles per loop. Non-integer n is rounded (a fraction would break the seam); n = 0 → phase.
 * @param {number} t @param {number} T @param {number} [n] @param {number} [phase] in cycles
 */
export function cycle(t, T, n = 1, phase = 0) {
  const k = Math.round(n);
  return frac((T > 0 ? (k * t) / T : 0) + phase);
}

/**
 * sin wave, n whole cycles per loop, -1..1.
 * @param {number} t @param {number} T @param {number} [n] @param {number} [phase] in cycles
 */
export const wave = (t, T, n = 1, phase = 0) => Math.sin(TAU * cycle(t, T, n, phase));

/**
 * 1 for `width` (0..1) of each of n cycles per loop, else 0.
 * @param {number} t @param {number} T @param {number} [n] @param {number} [phase] @param {number} [width]
 */
export const pulse = (t, T, n = 1, phase = 0, width = 0.5) => (cycle(t, T, n, phase) < width ? 1 : 0);

/**
 * The period nearest p that divides T exactly (at least one cycle per loop). T <= 0 → p unchanged.
 * @param {number} p @param {number} T
 */
export function snapPeriod(p, T) {
  if (!(T > 0) || !(p > 0)) return p;
  return T / Math.max(1, Math.round(T / p));
}

/**
 * Periodic wind / sway signal (about -0.9..0.9 × amp), seamless over T. Three harmonics (1, 2, 5 cycles per loop for
 * T ≈ 6 s gives the gust / flutter mix of windAt); x shifts the phase smoothly (≈ one gust front per 300 px).
 * @param {number} x world or layer px @param {number} t @param {number} T @param {number} [amp]
 */
export function loopWind(x, t, T, amp = 1) {
  const u = T > 0 ? t / T : 0;
  return amp * (Math.sin(TAU * (u + x * 0.0033)) * 0.55
    + Math.sin(TAU * (2 * u + x * 0.0071) + 1.3) * 0.28
    + Math.sin(TAU * (5 * u + x * 0.017)) * 0.1);
}

/**
 * Closed-form, loopable particles.
 * @param {{ count: number, life: number, T: number, seed?: number }} o life = seconds per particle cycle
 *   (snapped to a divisor of T)
 */
export function loopParticles(o) {
  const count = Math.max(0, o.count | 0), T = +o.T, life = snapPeriod(o.life, T), seed = (o.seed ?? 1) | 0;
  const cycles = T > 0 ? Math.round(T / life) : 0;
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) phase[i] = hash2(i, 7, seed);
  return {
    count, life, T, cycles,
    /**
     * Visit every particle at time t.
     * @param {number} t
     * @param {(i: number, age: number, r1: number, r2: number, cycleIndex: number) => void} fn
     */
    each(t, fn) {
      const tt = loopT(t, T);
      for (let i = 0; i < count; i++) {
        const v = tt / life + phase[i];
        let c = Math.floor(v);
        if (cycles > 0) c = ((c % cycles) + cycles) % cycles;          // the same cycle numbers every loop
        fn(i, v - Math.floor(v), hash2(i, c * 2 + 1, seed), hash2(i, c * 2 + 2, seed ^ 0x5bd1), c);
      }
    },
  };
}

/**
 * Set env.loop = T (returns env): the renderer then snaps every time-driven LightEnv period to a divisor of T and
 * stops the drifts (fog mist, sun cookie, shaft streaks). See LIGHT_ENV_FIELDS 'loop'.
 * @template {Record<string, any>} E
 * @param {E} env @param {number} T
 * @returns {E}
 */
export function periodicEnv(env, T) { /** @type {any} */ (env).loop = T; return env; }
