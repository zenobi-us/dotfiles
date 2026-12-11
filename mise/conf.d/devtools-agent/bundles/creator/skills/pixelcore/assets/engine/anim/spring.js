// @ts-check
// Damped springs for procedural animation (closed form: step size independent, unconditionally stable).
//
// Every spring here is integrated with the CLOSED-FORM solution of
//     x'' + 2·z·w·x' + w²·(x − target) = 0        w = 2π·f
// so a step of dt gives the same answer as two steps of dt/2: frame-rate independent, and stable
// for any dt and any stiffness (no explosion at low frame rates, unlike semi-implicit Euler).
//   f = frequency in Hz (how fast), z = damping ratio (z < 1 rings, 1 = critical, > 1 = sluggish).
//
//   const s = createSpring(0);
//   springStep(s, target, 7, 0.35, dt);      // per fixed tick; read s.x (and s.v)
//   springKick(s, 40);                       // impulse (adds velocity)
//
// State objects are plain { x, v } (or { x, y, vx, vy }) created once; stepping allocates nothing.
// Pure, deterministic, no DOM: safe to import in Node.

const TAU = Math.PI * 2;

/**
 * @typedef {{ x: number, v: number }} Spring
 * @typedef {{ x: number, y: number, vx: number, vy: number }} Spring2
 * @typedef {{ f: number, z: number }} SpringPreset
 */

/**
 * Presets (frequency Hz, damping ratio) measured on small pixel characters (≈ 18 px tall) at 60 Hz.
 * Secondary-motion frequency from a reference clip's lag: f ≈ 1 / (2π · lag); damping from the overshoot count.
 * @type {Readonly<Record<string, Readonly<SpringPreset>>>}
 */
export const SPRING = Object.freeze({
  /** squash & stretch: one visible overshoot */
  squash: Object.freeze({ f: 7, z: 0.35 }),
  /** body lean into acceleration */
  lean: Object.freeze({ f: 5, z: 0.9 }),
  /** head / eye look */
  look: Object.freeze({ f: 4, z: 0.8 }),
  /** dangling tips, antennae, ear / hat tips: slow, loose, 2–3 rings */
  tip: Object.freeze({ f: 3, z: 0.3 }),
  /** cloth hems and tails following a pose */
  cloth: Object.freeze({ f: 4.5, z: 0.45 }),
  /** pose-to-pose blends that must not overshoot */
  pose: Object.freeze({ f: 6, z: 1 }),
  /** quick pose blends (attack wind-up, dash) */
  snap: Object.freeze({ f: 14, z: 1 }),
  /** quick with a small overshoot (limbs, weapons) */
  whip: Object.freeze({ f: 11, z: 0.55 }),
  /** slow drifts (breathing, idle sway) */
  drift: Object.freeze({ f: 1.2, z: 1 }),
  /** turret / eye stalks snapping to a target with a visible overshoot */
  aim: Object.freeze({ f: 6, z: 0.5 }),
  /** heavy bodies settling */
  heavy: Object.freeze({ f: 2.5, z: 0.7 }),
});

// Scratch for the two outputs of the integrator. A typed array, not two module-level `let`s: a
// double stored in a module variable is boxed (12 bytes of garbage per store, ~1 KB per tick for
// a 40-spring rig); a typed-array element is not.
const OUT = new Float64Array(2);

/**
 * Advance the offset-from-target `y` and velocity `v` by dt; results land in OUT[0] / OUT[1].
 * @param {number} y  x − target
 * @param {number} v
 * @param {number} f  Hz
 * @param {number} z  damping ratio (>= 0)
 * @param {number} dt seconds
 */
function integrate(y, v, f, z, dt) {
  if (!(f > 0) || !(dt > 0)) { OUT[0] = y; OUT[1] = v; return; }
  const w = TAU * f;
  if (z < 0) z = 0;
  if (z < 0.9999) {
    // under-damped
    const a = z * w;
    const wd = w * Math.sqrt(1 - z * z);
    const e = Math.exp(-a * dt);
    const c = Math.cos(wd * dt), s = Math.sin(wd * dt);
    OUT[0] = e * (y * c + ((v + a * y) / wd) * s);
    OUT[1] = e * (v * c - ((a * v + w * w * y) / wd) * s);
  } else if (z < 1.0001) {
    // critically damped
    const e = Math.exp(-w * dt);
    const k = v + w * y;
    OUT[0] = e * (y + k * dt);
    OUT[1] = e * (v - w * k * dt);
  } else {
    // over-damped
    const q = w * Math.sqrt(z * z - 1);
    const r1 = -w * z + q, r2 = -w * z - q;
    const c1 = (v - r2 * y) / (r1 - r2), c2 = y - c1;
    const e1 = Math.exp(r1 * dt), e2 = Math.exp(r2 * dt);
    OUT[0] = c1 * e1 + c2 * e2;
    OUT[1] = c1 * r1 * e1 + c2 * r2 * e2;
  }
}

/** @param {number} [x] @param {number} [v] @returns {Spring} */
export function createSpring(x = 0, v = 0) { return { x, v }; }

/** @param {number} [x] @param {number} [y] @returns {Spring2} */
export function createSpring2(x = 0, y = 0) { return { x, y, vx: 0, vy: 0 }; }

/**
 * Step a scalar spring toward `target`. Returns the new position (also stored in s.x).
 * @param {Spring} s @param {number} target @param {number} f Hz @param {number} z damping ratio @param {number} dt
 */
export function springStep(s, target, f, z, dt) {
  integrate(s.x - target, s.v, f, z, dt);
  s.x = target + OUT[0];
  s.v = OUT[1];
  return s.x;
}

/**
 * Step with a preset: springTo(s, target, SPRING.squash, dt).
 * @param {Spring} s @param {number} target @param {Readonly<SpringPreset>} p @param {number} dt
 */
export function springTo(s, target, p, dt) { return springStep(s, target, p.f, p.z, dt); }

/**
 * Step a 2D spring (both axes share f and z).
 * @param {Spring2} s @param {number} tx @param {number} ty @param {number} f @param {number} z @param {number} dt
 */
export function spring2Step(s, tx, ty, f, z, dt) {
  integrate(s.x - tx, s.vx, f, z, dt);
  s.x = tx + OUT[0]; s.vx = OUT[1];
  integrate(s.y - ty, s.vy, f, z, dt);
  s.y = ty + OUT[0]; s.vy = OUT[1];
  return s;
}

/**
 * Step an angle spring (radians) along the shortest arc; s.x stays unwrapped-continuous.
 * @param {Spring} s @param {number} target @param {number} f @param {number} z @param {number} dt
 */
export function springAngleStep(s, target, f, z, dt) {
  let d = (s.x - target) % TAU;
  if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
  integrate(d, s.v, f, z, dt);
  s.x = target + OUT[0];
  s.v = OUT[1];
  return s.x;
}

/** Add an impulse (velocity units/s). @param {Spring} s @param {number} dv */
export function springKick(s, dv) { s.v += dv; }

/** Jump to a value and stop. @param {Spring} s @param {number} x */
export function springSet(s, x) { s.x = x; s.v = 0; }

/** @param {Spring2} s @param {number} x @param {number} y */
export function spring2Set(s, x, y) { s.x = x; s.y = y; s.vx = 0; s.vy = 0; }

/** True when a spring is within eps of the target and (almost) at rest. @param {Spring} s @param {number} target @param {number} [eps] */
export function springAtRest(s, target, eps = 0.01) {
  return Math.abs(s.x - target) < eps && Math.abs(s.v) < eps * 20;
}

/**
 * A bank of N scalar springs in typed arrays (limb sets, hem points, tentacle targets).
 * @param {number} n
 */
export function createSpringBank(n) {
  return { n, x: new Float32Array(n), v: new Float32Array(n), dt: 1 / 60 };
}

/**
 * Step every spring of a bank toward targets[i] (or one shared number).
 * @param {{ n: number, x: Float32Array, v: Float32Array }} bank
 * @param {ArrayLike<number> | number} targets @param {number} f @param {number} z @param {number} dt
 */
export function springBankStep(bank, targets, f, z, dt) {
  const x = bank.x, v = bank.v, shared = typeof targets === 'number';
  for (let i = 0; i < bank.n; i++) {
    const t = shared ? /** @type {number} */ (targets) : /** @type {ArrayLike<number>} */ (targets)[i];
    integrate(x[i] - t, v[i], f, z, dt);
    x[i] = t + OUT[0]; v[i] = OUT[1];
  }
}

/**
 * Step springs [from, to) of a bank, each toward its own target with its own frequency and damping
 * ratio (typed arrays indexed like the bank). The closed form is written out inside the loop so no
 * float crosses a function call: this allocates nothing even when the JIT does not inline, which
 * is what a rig with 30–40 pose parameters needs every tick.
 * `dt` may be left out: the step is then read from bank.dt (set the field first) — the form for hot paths.
 * @param {{ n: number, x: Float32Array | Float64Array, v: Float32Array | Float64Array, dt?: number }} bank
 * @param {ArrayLike<number>} targets @param {ArrayLike<number>} fs Hz @param {ArrayLike<number>} zs damping ratios
 * @param {number} [dt] @param {number} [from] @param {number} [to]
 */
export function springBankStepEach(bank, targets, fs, zs, dt, from = 0, to = bank.n) {
  if (dt === undefined) dt = bank.dt || 0;
  if (!(dt > 0)) return;
  const X = bank.x, V = bank.v;
  for (let i = from; i < to; i++) {
    const f = fs[i], t = targets[i];
    if (!(f > 0)) continue;
    const y = X[i] - t, v = V[i];
    const w = TAU * f;
    let z = zs[i];
    if (z < 0) z = 0;
    if (z < 0.9999) {
      const a = z * w, wd = w * Math.sqrt(1 - z * z);
      const e = Math.exp(-a * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt);
      X[i] = t + e * (y * c + ((v + a * y) / wd) * s);
      V[i] = e * (v * c - ((a * v + w * w * y) / wd) * s);
    } else if (z < 1.0001) {
      const e = Math.exp(-w * dt), k = v + w * y;
      X[i] = t + e * (y + k * dt);
      V[i] = e * (v - w * k * dt);
    } else {
      const q = w * Math.sqrt(z * z - 1);
      const r1 = -w * z + q, r2 = -w * z - q;
      const c1 = (v - r2 * y) / (r1 - r2), c2 = y - c1;
      const e1 = Math.exp(r1 * dt), e2 = Math.exp(r2 * dt);
      X[i] = t + c1 * e1 + c2 * e2;
      V[i] = c1 * r1 * e1 + c2 * r2 * e2;
    }
  }
}

/**
 * Frame-rate independent exponential approach: after `halfLife` seconds half the gap is closed.
 * @param {number} current @param {number} target @param {number} halfLife seconds @param {number} dt
 */
export function expApproach(current, target, halfLife, dt) {
  if (!(halfLife > 0)) return target;
  return target + (current - target) * Math.pow(0.5, dt / halfLife);
}

/**
 * Asymmetric follower: fast when rising toward the target, slow when falling (or the reverse).
 * @param {number} current @param {number} target @param {number} upHalfLife @param {number} downHalfLife @param {number} dt
 */
export function expFollow(current, target, upHalfLife, downHalfLife, dt) {
  return expApproach(current, target, target > current ? upHalfLife : downHalfLife, dt);
}

/**
 * Value of a one-shot damped pulse that starts at 1 and rings to 0: e^(−z·w·t)·cos(wd·t).
 * Handy for stateless overshoot (landing squash as a function of time since landing).
 * @param {number} t seconds since the kick @param {number} f Hz @param {number} z damping ratio (< 1)
 */
export function ringPulse(t, f, z) {
  if (t <= 0) return 1;
  const w = TAU * f;
  const zz = z < 0.999 ? z : 0.999;
  return Math.exp(-zz * w * t) * Math.cos(w * Math.sqrt(1 - zz * zz) * t);
}
