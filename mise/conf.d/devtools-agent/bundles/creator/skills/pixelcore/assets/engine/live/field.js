// @ts-check
// live/field — ONE displacement field that many things read, so a scene moves as one body of air or liquid.
//
// A Field answers "how far is a point pushed, now": px of dx, dy at any (x, y). It is not a thing; it is what things
// read. A sign, a drape, a row of stalks, a reflection and a swarm that read the SAME field lean together, and a
// builder animates a new thing by handing it a field, not by finding a kit named after it.
//
//   const air   = life.add(createField('wind', { amp: 3 }));                       // the scene's wind, as px
//   const swell = life.add(createField('wave', { amp: 2, length: 48, speed: 14 })); // a travelling sine
//   const pond  = life.add(createField('ripple', { x: 0, w: 320, y: 150 }));       // a spring row: pond.splash(x, v)
//   const heat  = life.add(createField('noise', { amp: 1, cell: 12, speed: 0.6 })); // drifting value noise
//   const shock = life.add(createField('pulse', { speed: 90, width: 14 }));        // shock.fire(x, y): a ring that passes
//   const push  = life.add(createField('disturb', { reach: 14 }));                 // bodies and impacts (life.actor / impact)
//   const all   = fieldSum(air, shock, push);                                      // a Field too
//
//   field.at(x, y, OUT)                    OUT[0] dx, OUT[1] dy, px, at this instant (smooth: feed a spring or a part)
//   field.rows(y0, n, x, ROWS)             Int16: the whole-px sideways shift of n rows from y0, at column x  (held)
//   field.cols(x0, n, step, y, COLS)       Float32: the lift, px, + = up, of n columns `step` px apart        (held)
//   field.update(dt, ctx)                  once a tick (life.add(field) does it; a second call in a tick is ignored)
//
// Who reads one: createWarp (live/painted.js) moves painted px by it in whole-px runs; createPart follows it with a
// spring; a reflection operator distorts its rows and its waterline with rows() / cols(); any kit of your own calls at().
//
// Rules a field keeps. HELD STEPS: rows() and cols() answer for the last 1 / hz step of time, so what they move
// changes `hz` times a second and never boils (hz 8 by default; pixel motion reads best at 6 … 12). Every kind holds
// them ITSELF, the wind included (its sample has no time in it, so the field remembers what it answered each reader
// for the step); only 'disturb' is live (bodies and impacts last one tick: read it through a spring). CLOSED FORM: with
// ctx.v[CLOOP] > 0 every kind is a function of loop time alone (periods snapped to the loop, no simulated state; a
// 'ripple' is then its swell, a 'pulse' fires on its `every`). RIGID: a field has no camera in it. Read it with the
// coordinates of the plane the reader lives in (world px on the play plane, that plane's own layer px behind it) and
// what it moves there moves in time only. Lengths given are px of the caller's frame; defaults scale with the frame
// (core/scale.js: `unit`). No allocation in at / rows / cols / update; no hash at run time (tables are built once).

import { hash2 } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';
import { snapPeriod } from '../core/period.js';
import { CT, CLOOP } from './core.js';

/** @typedef {import('./core.js').LiveCtx} LiveCtx
 * @typedef {{ kind: string, at: (x: number, y: number, out: Float32Array) => void,
 *   rows: (y0: number, n: number, x: number, out: Int16Array) => void,
 *   cols: (x0: number, n: number, step: number, y: number, out: Float32Array) => void,
 *   update: (dt: number, ctx?: LiveCtx) => void, hz: number, loopT: number, time: number,
 *   bounds: Float32Array, count: number, reactive: boolean, stat: Float32Array, always: boolean, reset: () => void }} Field
 *   a Field is also a LiveKit (bounds: everywhere), so life.add(field) steps it before the kits added after it */

const TAU = Math.PI * 2;
const NT = 32;                         // lattice of the noise table (wraps)
const O2 = new Float32Array(2);
export const FIELD_KINDS = Object.freeze(['wind', 'wave', 'ripple', 'noise', 'pulse', 'disturb']);

/**
 * The shell every kind shares: the clock (scene time from ctx, else summed dt), the held step, rows / cols by sampling.
 * `sample(x, y, tt, out)` writes dx, dy at time tt[0]; `step(V, ctx)` advances simulated state once a tick (V[4] = dt,
 * V[5] = the loop length). Times cross the calls inside typed arrays: a float handed to a call is a heap number.
 * @param {string} kind @param {number} hz0
 * @param {(x: number, y: number, tt: Float64Array, out: Float32Array) => void} sample
 * @param {((V: Float64Array, ctx: LiveCtx | undefined, dt?: number) => void) | null} [step] @param {(() => void) | null} [clear]
 * @returns {Field}
 */
function shell(kind, hz0, sample, step = null, clear = null) {
  // t now, the held t, the tick stamp of the last update, the hz in use, dt, loop length · NOW / HELD: one-slot views
  const V = new Float64Array([0, 0, -1, hz0, 0, 0]), NOW = V.subarray(0, 1), HELD = V.subarray(1, 2);
  const hold = () => { V[1] = V[3] > 0 ? Math.floor(V[0] * V[3] + 1e-6) / V[3] : V[0]; };
  const F = {
    kind, bounds: new Float32Array([-Infinity, -Infinity, Infinity, Infinity]), count: 0, reactive: false,
    stat: new Float32Array(2), always: true, loopT: 0,
    /** steps a second of rows() / cols() (snapped so a loop holds a whole number of them) */
    get hz() { return V[3]; },
    /** the field's time, seconds (scene time when it is updated with a ctx) */
    get time() { return V[0]; },
    set time(t) { V[0] = t; hold(); },
    /** the held time rows() / cols() answer for */
    held: HELD,
    /** @param {number} x @param {number} y @param {Float32Array} out */
    at(x, y, out) { sample(x, y, NOW, out); },
    /** @param {number} y0 @param {number} n @param {number} x @param {Int16Array} out */
    rows(y0, n, x, out) { for (let i = 0; i < n; i++) { sample(x, y0 + i, HELD, O2); out[i] = Math.round(O2[0]); } },
    /** @param {number} x0 @param {number} n @param {number} st @param {number} y @param {Float32Array} out */
    cols(x0, n, st, y, out) { for (let i = 0; i < n; i++) { sample(x0 + i * st, y, HELD, O2); out[i] = -O2[1]; } },
    /** @param {number} dt @param {LiveCtx} [ctx] */
    update(dt, ctx) {
      let T = 0;
      if (ctx) { if (ctx.v[CT] === V[2]) return; V[2] = ctx.v[CT]; V[0] = ctx.v[CT]; T = ctx.v[CLOOP]; } else V[0] += dt;
      if (T !== F.loopT) { F.loopT = T; V[3] = T > 0 && hz0 > 0 ? Math.max(1, Math.round(T * hz0)) / T : hz0; }
      if (T > 0) V[0] -= Math.floor(V[0] / T) * T;
      V[4] = dt; V[5] = T;
      if (step) step(V, ctx, dt);
      hold();
    },
    reset() { V[0] = V[1] = 0; V[2] = -1; if (clear) clear(); },
  };
  return F;
}

/**
 * Make a field HOLD what rows() and cols() answer, itself: a kind whose sample has no time argument (the scene's wind
 * steps its own state every tick) would otherwise answer differently on every call inside one held step, and every
 * reader would have to do the holding. The field remembers the answer it gave each reader (the same y0 / n / x, or x0
 * / n / step / y) and gives it again until its held step changes. Up to `slots` readers are remembered (the oldest
 * is forgotten past that: it is then answered live, not held). The buffers are made on a reader's first call only.
 * @param {any} F a shell @param {number} [slots]
 */
function holdAnswers(F, slots = 32) {
  const K = new Float64Array(slots * 6).fill(NaN);   // kind (1 rows, 2 cols), a, b, c, d, the held time it was answered for
  /** @type {Array<Int16Array | Float32Array | null>} */ const bufs = new Array(slots).fill(null);
  const rows0 = F.rows, cols0 = F.cols;
  let next = 0;
  const slot = (/** @type {number} */ kind, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c, /** @type {number} */ d, /** @type {number} */ n) => {
    for (let i = 0; i < slots; i++) { const k = i * 6; if (K[k] === kind && K[k + 1] === a && K[k + 2] === b && K[k + 3] === c && K[k + 4] === d) return i; }
    const i = next, k = i * 6; next = (next + 1) % slots;
    K[k] = kind; K[k + 1] = a; K[k + 2] = b; K[k + 3] = c; K[k + 4] = d; K[k + 5] = NaN;
    const q = bufs[i];
    if (!q || q.length < n || (kind === 1) !== (q instanceof Int16Array)) bufs[i] = kind === 1 ? new Int16Array(n) : new Float32Array(n);
    return i;
  };
  F.rows = (/** @type {number} */ y0, /** @type {number} */ n, /** @type {number} */ x, /** @type {Int16Array} */ out) => {
    const i = slot(1, y0, n, x, 0, n), b = /** @type {Int16Array} */ (bufs[i]);
    if (K[i * 6 + 5] !== F.held[0]) { rows0(y0, n, x, b); K[i * 6 + 5] = F.held[0]; }
    for (let j = 0; j < n; j++) out[j] = b[j];
  };
  F.cols = (/** @type {number} */ x0, /** @type {number} */ n, /** @type {number} */ st, /** @type {number} */ y, /** @type {Float32Array} */ out) => {
    const i = slot(2, x0, n, st, y, n), b = /** @type {Float32Array} */ (bufs[i]);
    if (K[i * 6 + 5] !== F.held[0]) { cols0(x0, n, st, y, b); K[i * 6 + 5] = F.held[0]; }
    for (let j = 0; j < n; j++) out[j] = b[j];
  };
  const reset0 = F.reset;
  F.reset = () => { K.fill(NaN); next = 0; reset0(); };
  return F;
}

/**
 * A displacement field of one KIND (see the head of this file). Options, all optional; lengths are px of your frame:
 *   'wind'    { wind, amp, lift }           the scene's wind (createWind; default: the ctx's) as px: amp px at full wind
 *                                           (3 at 640x360), lift = the share of it that also moves y (0.25)
 *   'wave'    { amp, length, speed, dir, axis, ragged }   a travelling sine: amp px (2), wavelength px (48), speed px/s
 *                                           (16) along `dir` degrees (0 = +x, 90 = down); axis 'x' | 'y' | 'xy' = which
 *                                           way it displaces (default: across its travel); ragged 0..1 mixes a second,
 *                                           shorter wave in so crests are not evenly spaced (0.3)
 *   'ripple'  { x, w, y, cell, tension, damping, spread, amp, swell }   a row of coupled springs along y (a liquid
 *                                           line, a taut membrane, a rope bridge's deck): + splash(x, v), press(x0, x1, v, dt),
 *                                           heightAt(x). at() lifts by the column's height; rows() hands the heights
 *                                           outward from x, one column per row (a ripple runs down what mirrors it)
 *   'noise'   { amp, cell, speed, seed, dir }   value noise drifting along `dir` at `speed` cells/s: heat, a current,
 *                                           a crowd's shuffle: neighbours agree, far points do not
 *   'pulse'   { x, y, speed, width, decay, amp, every }   + fire(x?, y?): a ring that travels out at speed px/s and
 *                                           pushes what it passes away from the centre; `every` seconds fires it itself
 *   'disturb' { reach, gain }               the manager's bodies, impacts and gusts this tick (ctx.dist.push): valid
 *                                           while kits update; pair it with a spring (createPart.follow, createWarp react)
 * Every kind: `hz` (8), `unit` (core/scale.js).
 * @param {'wind'|'wave'|'ripple'|'noise'|'pulse'|'disturb'} kind @param {any} [o]
 * @returns {Field & Record<string, any>}
 */
export function createField(kind, o = {}) {
  const S = scaleOf(o.unit), hz = o.hz ?? 8;
  if (kind === 'wind') {
    const amp = o.amp ?? S.len(3), lift = o.lift ?? 0.25;
    /** @type {any} */ let wind = o.wind ?? null;
    // (the wind steps its own state every tick and takes no time: the field itself holds what rows / cols answered)
    return holdAnswers(shell(kind, hz, (x, y, _tt, out) => {
      if (!wind) { out[0] = out[1] = 0; return; }
      const a = wind.at(x, y) * amp;
      out[0] = a; out[1] = lift !== 0 ? wind.at(x + 211, y + 97) * amp * lift : 0;
    }, (_V, ctx) => { if (!o.wind && ctx) wind = ctx.wind; }));
  }
  if (kind === 'wave') {
    const amp = o.amp ?? S.len(2), len = Math.max(1, o.length ?? S.len(48)), speed = o.speed ?? S.len(16), rag = o.ragged ?? 0.3;
    const d = ((o.dir ?? 0) * Math.PI) / 180, cx = Math.cos(d), cy = Math.sin(d);
    const axis = o.axis ?? (Math.abs(cx) >= Math.abs(cy) ? 'y' : 'x'), ax = axis !== 'y' ? 1 : 0, ay = axis !== 'x' ? 1 : 0;
    // W: rate rad/s of the main and of the ragged wave, as they stand for the loop they were last snapped to
    const W = new Float64Array([(TAU * speed) / len, (TAU * speed * 1.31) / (len * 0.37), 0]);
    const F = shell(kind, hz, (x, y, tt, out) => {
      const t = tt[0], p = ((x * cx + y * cy) * TAU) / len, a = p - W[0] * t, b = p / 0.37 - W[1] * t + 1.7;
      const s = amp * ((1 - rag * 0.5) * Math.sin(a) + rag * 0.5 * Math.sin(b));
      out[0] = ax ? (ay ? amp * Math.cos(a) : s) : 0; out[1] = ay ? s : 0;
    }, (V) => {
      const T = V[5];
      if (T === W[2]) return;
      W[2] = T;
      const p0 = len / Math.max(1e-6, Math.abs(speed)), p1 = (len * 0.37) / Math.max(1e-6, Math.abs(speed) * 1.31), sg = speed < 0 ? -1 : 1;
      W[0] = (sg * TAU) / snapPeriod(p0, T); W[1] = (sg * TAU) / snapPeriod(p1, T);
    });
    return F;
  }
  if (kind === 'ripple') {
    const x0 = Math.round(o.x ?? 0), w = Math.max(4, Math.round(o.w ?? S.w)), cell = Math.max(1, o.cell ?? S.px(4));
    const n = Math.max(2, Math.round(w / cell)), cw = w / n, y0 = o.y ?? 0;
    const tension = o.tension ?? 18, damping = o.damping ?? 2.4, spread = o.spread ?? 26, amp = o.amp ?? Math.max(1, S.len(5)), swell = o.swell ?? 0;
    const h = new Float32Array(n), v = new Float32Array(n), seed = hash2(x0, Math.round(y0), o.seed ?? 0);
    const SW = new Float64Array([TAU / 3.1, TAU / 1.9, 0]);
    const cl = (/** @type {number} */ i) => (i < 0 ? 0 : i >= n ? n - 1 : i);
    const HQ = new Float64Array(1);                               // the answer of hAt (a typed slot: no float crosses a call)
    const hAt = (/** @type {number} */ x, /** @type {Float64Array} */ tt) => {
      const c = cl(Math.floor((x - x0) / cw)), t = tt[0];
      HQ[0] = h[c] + (swell !== 0 ? swell * (0.6 * Math.sin(c * (TAU / 23) + SW[0] * t + seed * TAU) + 0.4 * Math.sin(c * (TAU / 9) - SW[1] * t + seed * 40)) : 0);
    };
    const F = /** @type {any} */ (shell(kind, hz, (x, _y, tt, out) => { hAt(x, tt); out[0] = 0; out[1] = -HQ[0]; }, (V) => {
      const dt = V[4], T = V[5];
      if (T !== SW[2]) { SW[2] = T; SW[0] = TAU / snapPeriod(3.1, T); SW[1] = TAU / snapPeriod(1.9, T); }
      if (T > 0) { h.fill(0); v.fill(0); return; }               // a loop: the swell alone
      const s2 = spread * spread, d = dt > 0.034 ? 0.034 : dt;
      let m = 0;
      for (let i = 0; i < n; i++) v[i] += (s2 * (h[cl(i - 1)] + h[cl(i + 1)] - 2 * h[i]) - tension * h[i] - damping * v[i]) * d;
      for (let i = 0; i < n; i++) { let q = h[i] + v[i] * d; if (q > amp) { q = amp; v[i] = 0; } else if (q < -amp) { q = -amp; v[i] = 0; } m += Math.abs(q - h[i]); h[i] = q; }
      F.stat[0] = m;
    }, () => { h.fill(0); v.fill(0); }));
    F.x = x0; F.y = y0; F.w = w; F.cols_n = n; F.colW = cw; F.h = h; F.v = v;
    /** the lift, px (+ = up), at x @param {number} x */
    F.heightAt = (/** @type {number} */ x) => { F.at(x, y0, O2); return -O2[1]; };
    /** something hits the line at x moving DOWN at vDown px/s: that column dips, its neighbours rise (zero-sum) */
    F.splash = (/** @type {number} */ x, /** @type {number} */ vDown) => {
      const c = Math.floor((x - x0) / cw);
      if (c < 0 || c >= n) return false;
      const s = Math.max(-600, Math.min(600, vDown));
      v[c] -= s; v[cl(c - 1)] += s * 0.3; v[cl(c + 1)] += s * 0.3; v[cl(c - 2)] += s * 0.2; v[cl(c + 2)] += s * 0.2;
      return true;
    };
    /** a wide thing lying on it from xa to xb moves down at vDown px/s for dt: the span sinks, both ends rise */
    F.press = (/** @type {number} */ xa, /** @type {number} */ xb, /** @type {number} */ vDown, dt = 1 / 60) => {
      if (xb <= x0 || xa >= x0 + w) return false;
      const c0 = cl(Math.floor((xa - x0) / cw)), c1 = cl(Math.floor((xb - 1 - x0) / cw)), m = c1 - c0 + 1;
      const s = (Math.max(-400, Math.min(400, vDown)) * 0.3 * dt * 60) / m;
      for (let c = c0; c <= c1; c++) v[c] -= s;
      v[cl(c0 - 1)] += s * m * 0.5; v[cl(c1 + 1)] += s * m * 0.5;
      return true;
    };
    // a ripple seen in what mirrors the line: the heights outward from x, one column per row
    F.rows = (/** @type {number} */ _y0, /** @type {number} */ nr, /** @type {number} */ x, /** @type {Int16Array} */ out) => {
      for (let i = 0; i < nr; i++) { hAt(x + (i + 1) * cw, F.held); out[i] = Math.round(HQ[0]); }
    };
    return F;
  }
  if (kind === 'noise') {
    const amp = o.amp ?? S.len(1.5), cell = Math.max(1, o.cell ?? S.len(16)), speed = o.speed ?? 0.5, seed = o.seed ?? 0;
    const d = ((o.dir ?? 0) * Math.PI) / 180, vx = Math.cos(d) * speed, vy = Math.sin(d) * speed;
    const A = new Float32Array(NT * NT), B = new Float32Array(NT * NT), TT = new Float64Array(1);
    for (let j = 0; j < NT; j++) for (let i = 0; i < NT; i++) { A[j * NT + i] = hash2(i, j, seed) * 2 - 1; B[j * NT + i] = hash2(i, j, seed + 0x9e37) * 2 - 1; }
    const lat = (/** @type {Float32Array} */ M, /** @type {number} */ u, /** @type {number} */ w) => {
      const i = Math.floor(u), j = Math.floor(w), fu = u - i, fw = w - j, su = fu * fu * (3 - 2 * fu), sw = fw * fw * (3 - 2 * fw);
      const i0 = i & (NT - 1), i1 = (i + 1) & (NT - 1), j0 = (j & (NT - 1)) * NT, j1 = ((j + 1) & (NT - 1)) * NT;
      const a = M[j0 + i0] + (M[j0 + i1] - M[j0 + i0]) * su, b = M[j1 + i0] + (M[j1 + i1] - M[j1 + i0]) * su;
      return a + (b - a) * sw;
    };
    return shell(kind, hz, (x, y, tt, out) => {
      const t = tt[0], u = x / cell, w = y / cell, T = TT[0];
      let a = lat(A, u - vx * t, w - vy * t), b = lat(B, u - vx * t, w - vy * t);
      if (T > 0) {                                             // seamless: cross-fade with the same noise one loop earlier
        const k = t / T, t2 = t - T;
        a += (lat(A, u - vx * t2, w - vy * t2) - a) * k; b += (lat(B, u - vx * t2, w - vy * t2) - b) * k;
      }
      out[0] = a * amp; out[1] = b * amp;
    }, (V) => { TT[0] = V[5]; });
  }
  if (kind === 'pulse') {
    const speed = o.speed ?? S.len(90), width = Math.max(1, o.width ?? S.len(14)), decay = o.decay ?? 1.5, amp = o.amp ?? S.len(3);
    const NP = 4, P = new Float64Array(NP * 3).fill(-1e9), E = new Float64Array([o.every ?? 0, 0]);
    const px = o.x ?? 0, py = o.y ?? 0, life = Math.min(12, 5 / Math.max(0.05, decay));
    let next = 0;
    const AG = new Float64Array(1);                               // the age of the ring being added (a typed slot)
    const ring = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {Float32Array} */ out) => {
      const age = AG[0];
      if (!(age >= 0) || age > life) return;
      const dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy), e = 1 - Math.abs(d - speed * age) / width;
      if (e <= 0) return;
      const m = (amp * e * e * (3 - 2 * e) * Math.exp(-decay * age)) / (d > 1e-3 ? d : 1);
      out[0] += d > 1e-3 ? dx * m : 0; out[1] += d > 1e-3 ? dy * m : -m;
    };
    const F = /** @type {any} */ (shell(kind, hz, (x, y, tt, out) => {
      const t = tt[0];
      out[0] = out[1] = 0;
      for (let i = 0; i < NP * 3; i += 3) { AG[0] = t - P[i + 2]; ring(x, y, P[i], P[i + 1], out); }
      const ev = E[1];
      if (ev > 0) { AG[0] = t - Math.floor(t / ev) * ev; ring(x, y, px, py, out); AG[0] += ev; ring(x, y, px, py, out); }
    }, (V) => { E[1] = E[0] > 0 ? snapPeriod(E[0], V[5]) : 0; }, () => { P.fill(-1e9); next = 0; }));
    /** start a ring at (x, y) (default: the field's own centre) now */
    F.fire = (x = px, y = py) => { const q = next * 3; next = (next + 1) % NP; P[q] = x; P[q + 1] = y; P[q + 2] = F.time; };
    return F;
  }
  if (kind === 'disturb') {
    const reach = o.reach ?? S.len(14), gain = o.gain ?? 1;
    /** @type {any} */ let dist = null;
    return shell(kind, hz, (x, y, _tt, out) => { out[0] = dist ? dist.push(x, y, reach) * gain : 0; out[1] = 0; }, (_V, ctx) => { dist = ctx ? ctx.dist : null; });
  }
  throw new Error(`createField: no kind "${kind}" (have: ${FIELD_KINDS.join(', ')})`);
}

/**
 * The sum of fields, as a Field: at / rows / cols add up, update steps each (once a tick), hz is the fastest.
 * @param {...Field} fields @returns {Field}
 */
export function fieldSum(...fields) {
  const n = fields.length, A = new Float32Array(2);
  let R = new Int16Array(64), C = new Float32Array(64);
  const F = shell('sum', 0, (x, y, _tt, out) => {
    let dx = 0, dy = 0;
    for (let i = 0; i < n; i++) { fields[i].at(x, y, A); dx += A[0]; dy += A[1]; }
    out[0] = dx; out[1] = dy;
  }, (_V, ctx, dt) => { for (let i = 0; i < n; i++) fields[i].update(/** @type {number} */ (dt), ctx); }, () => { for (let i = 0; i < n; i++) fields[i].reset(); });
  Object.defineProperty(F, 'hz', { get() { let h = 0; for (let i = 0; i < n; i++) if (fields[i].hz > h) h = fields[i].hz; return h; } });
  F.rows = (y0, nr, x, out) => {
    if (R.length < nr) R = new Int16Array(nr * 2);
    for (let j = 0; j < nr; j++) out[j] = 0;
    for (let i = 0; i < n; i++) { fields[i].rows(y0, nr, x, R); for (let j = 0; j < nr; j++) out[j] += R[j]; }
  };
  F.cols = (x0, nc, st, y, out) => {
    if (C.length < nc) C = new Float32Array(nc * 2);
    for (let j = 0; j < nc; j++) out[j] = 0;
    for (let i = 0; i < n; i++) { fields[i].cols(x0, nc, st, y, C); for (let j = 0; j < nc; j++) out[j] += C[j]; }
  };
  return F;
}

/**
 * A Field over a function of your own: `fn(x, y, t, out)` writes dx, dy px at scene time t (keep it closed-form and
 * it loops when t does). For a force no kind names: a draught under a door, a tide, a crowd's sway.
 * @param {(x: number, y: number, t: number, out: Float32Array) => void} fn @param {{ hz?: number }} [o] @returns {Field}
 */
export function fieldOf(fn, o = {}) { return shell('fn', o.hz ?? 8, (x, y, tt, out) => fn(x, y, tt[0], out)); }

/**
 * A motion (anim/motion.js motionOf, or anything with at(t, out)) run on the scene clock: every tick `to(values, t)`
 * gets the channel values at scene time, so the motion loops when the scene does and stops when it is paused.
 *   life.add(createDriver({ motion: SWAY, to: (v) => { arm.turnTo(v[0]); hand.turnTo(v[1]); } }));
 * `hz` > 0 holds the values in steps (animation "on twos": 12; 0 = every tick). Add it BEFORE the kits it drives.
 * @param {{ motion: { at: (t: number, out: Float32Array) => any, channels?: number }, to: (v: Float32Array, t: number) => void, hz?: number, channels?: number }} o
 * @returns {import('./core.js').LiveKit & { values: Float32Array }}
 */
export function createDriver(o) {
  const values = new Float32Array(Math.max(1, o.channels ?? o.motion.channels ?? 8)), hz = o.hz ?? 0;
  return {
    kind: 'driver', bounds: new Float32Array([-Infinity, -Infinity, Infinity, Infinity]), count: 1, reactive: false,
    stat: new Float32Array(2), always: true, values,
    update(_dt, ctx) {
      let t = ctx.v[CT];
      const T = ctx.v[CLOOP];
      if (T > 0) t -= Math.floor(t / T) * T;
      if (hz > 0) t = Math.floor(t * hz + 1e-6) / hz;
      o.motion.at(t, values); o.to(values, t);
    },
  };
}
