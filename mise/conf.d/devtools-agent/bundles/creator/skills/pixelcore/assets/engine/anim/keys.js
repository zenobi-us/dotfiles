// @ts-check
// Key loops: a repeating action (planing, hammering, sewing, sweeping, writing, a breath, a nod) as a few poses at
// times inside one cycle, interpolated smoothly and periodically. Pure: the same cycle position always gives the same
// pose, so it loops seamlessly in a film (c = cycle(t, T, n)) and runs the same in a game (c = t · rate).
//
//   const K = createKeyLoop([
//     //  c     handU  handV  bow       (one row per key: the cycle position 0..1, then any number of values)
//     [0.00,   8,    14,   0.20],     // rest
//     [0.30,   5,    17,   0.12],     // ANTICIPATION: a small move the opposite way, before the action
//     [0.45,  12,    11,   0.35],     // the action: fast (keys close together)
//     [0.60,  12,    11,   0.35],     // hold: the same values twice
//   ], { tension: 1 });
//   keyLoopAt(K, c, OUT);              // OUT[0..2] for this cycle position (allocation-free)
//   keyLoopAt(K, c - 0.06, LAG);       // FOLLOW-THROUGH: a trailing part (a held tool, a sleeve, hair) samples the
//                                      // same keys a little later in the cycle
//
// tension 1 = Catmull-Rom: motion flows through the keys and settles a little past a hold (overshoot reads as weight);
// 0 = every key eases in and out (pose to pose, exact holds, robotic if every key does it). 0.5–1 for most actions.
// Timing comes from the spacing of the keys: an action covered in 0.1 of the cycle snaps, one spread over 0.4 drifts.
// Deterministic, allocation-free per call.

/**
 * @typedef {Object} KeyLoop
 * @property {number} n         keys
 * @property {number} dims      values per key
 * @property {Float64Array} c   cycle positions, increasing in [0, 1)
 * @property {Float64Array} v   values, n × dims
 * @property {number} tension   0 ease at every key … 1 Catmull-Rom
 */

/**
 * @param {ArrayLike<ArrayLike<number>>} keys  rows [c, v0, v1, …], c increasing in [0, 1)
 * @param {{ tension?: number }} [o]
 * @returns {KeyLoop}
 */
export function createKeyLoop(keys, o = {}) {
  const n = keys.length;
  if (n < 2) throw new Error('createKeyLoop: at least 2 keys');
  const dims = keys[0].length - 1;
  if (dims < 1) throw new Error('createKeyLoop: each key is [c, value, …]');
  const c = new Float64Array(n), v = new Float64Array(n * dims);
  for (let i = 0; i < n; i++) {
    const k = keys[i];
    if (k.length !== dims + 1) throw new Error(`createKeyLoop: key ${i} has ${k.length - 1} values, expected ${dims}`);
    c[i] = k[0];
    if (!(k[0] >= 0 && k[0] < 1) || (i > 0 && !(k[0] > c[i - 1]))) throw new Error('createKeyLoop: key positions must increase inside [0, 1)');
    for (let d = 0; d < dims; d++) v[i * dims + d] = k[d + 1];
  }
  return { n, dims, c, v, tension: o.tension ?? 1 };
}

/**
 * The values at cycle position c (any real number: wrapped into [0, 1)).
 * @param {KeyLoop} K @param {number} c @param {Float64Array | number[]} out  ≥ K.dims entries
 * @returns {Float64Array | number[]} out
 */
export function keyLoopAt(K, c, out) { SLOT[1] = c; return keyLoopSlot(K, SLOT, out); }
const SLOT = new Float64Array(2);

/**
 * keyLoopAt with the cycle position read from q[1] (a typed slot: a float handed to a call that is not inlined is a
 * heap number; anim/motion.js calls this one every tick).
 * @param {KeyLoop} K @param {Float64Array} q @param {Float64Array | number[]} out
 * @returns {Float64Array | number[]} out
 */
export function keyLoopSlot(K, q, out) {
  const n = K.n, C = K.c, V = K.v, D = K.dims, c = q[1];
  let x = c - Math.floor(c);
  // segment i: C[i] ≤ x < C[i + 1] (the last segment wraps to C[0] + 1)
  let i = n - 1;
  for (let k = 0; k < n; k++) if (C[k] > x) { i = k - 1; break; }
  if (i < 0) { i = n - 1; x += 1; }
  const i0 = i, i1 = (i + 1) % n, im = (i - 1 + n) % n, i2 = (i + 2) % n;
  // key times on the unwrapped cycle (written out: a float returned by a helper that is not inlined is a heap number)
  const t0 = C[i0], t1 = C[i1] + (i + 1 >= n ? 1 : 0), tm = C[im] - (i - 1 < 0 ? 1 : 0), t2 = C[i2] + (i + 2 >= n ? 1 : 0);
  const dt = t1 - t0, s = dt > 0 ? (x - t0) / dt : 0, s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const k0 = (K.tension * dt) / (t1 - tm), k1 = (K.tension * dt) / (t2 - t0);
  for (let d = 0; d < D; d++) {
    const p0 = V[i0 * D + d], p1 = V[i1 * D + d];
    const m0 = (p1 - V[im * D + d]) * k0, m1 = (V[i2 * D + d] - p0) * k1;
    out[d] = h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1;
  }
  return out;
}
