// @ts-check
// Inverse kinematics: analytic two-bone (knees, elbows), FABRIK chains, bend limits, aim.
//
//   solveTwoBone(out, hipX, hipY, footX, footY, thigh, shin, bend)   analytic, law of cosines
//   const arm = createFabrik(6, 5);  fabrikSolve(arm, baseX, baseY, tx, ty)   chains (tentacles, necks)
//
// Coordinates are world px, +y DOWN. All solvers write into objects / typed arrays the caller
// created once: nothing is allocated per call. Pure and deterministic, Node-import-safe.

/**
 * @typedef {Object} TwoBone
 * @property {number} jx  joint (knee / elbow)
 * @property {number} jy
 * @property {number} ex  end effector actually reached (the target clamped to the reachable ring)
 * @property {number} ey
 * @property {number} a0  absolute angle of bone 1 (radians, atan2 convention with +y down)
 * @property {number} a1  absolute angle of bone 2
 * @property {number} stretch  requested distance / full length (> 1 = the target was out of reach)
 */

/** @returns {TwoBone} */
export function createTwoBone() { return { jx: 0, jy: 0, ex: 0, ey: 0, a0: 0, a1: 0, stretch: 0 }; }

/**
 * Analytic two-bone IK.
 * The target is clamped to the reachable ring [|l1 − l2|, l1 + l2] (times `maxReach`, default 0.999
 * so the limb never locks perfectly straight and pops). `bend` chooses the side the joint folds
 * to: +1 = joint to the LEFT of the root→target direction as seen on screen with +y down
 * (i.e. counter-clockwise on screen), −1 = the other side. For a leg hanging down, bend = facing
 * puts the knee forward.
 * @param {TwoBone} out
 * @param {number} ax root x @param {number} ay root y
 * @param {number} tx target x @param {number} ty target y
 * @param {number} l1 @param {number} l2 bone lengths
 * @param {number} [bend] +1 / −1
 * @param {number} [maxReach] fraction of l1 + l2 the limb may extend to (default 0.999)
 * @returns {TwoBone} out
 */
export function solveTwoBone(out, ax, ay, tx, ty, l1, l2, bend = 1, maxReach = 0.999) {
  let dx = tx - ax, dy = ty - ay;
  let d = Math.sqrt(dx * dx + dy * dy);
  const full = l1 + l2;
  out.stretch = full > 0 ? d / full : 0;
  if (d < 1e-6) { dx = 0; dy = 1; d = 1e-6; }       // degenerate: fold straight down
  const lo = Math.abs(l1 - l2) + 1e-4, hi = full * maxReach;
  const dc = d < lo ? lo : d > hi ? hi : d;
  const ux = dx / d, uy = dy / d;
  // distance from the root to the foot of the joint's perpendicular, and the perpendicular height
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc);
  const h2 = l1 * l1 - a * a;
  const h = h2 > 0 ? Math.sqrt(h2) : 0;
  const s = bend >= 0 ? 1 : -1;
  // left normal of (ux, uy) on a +y-down screen is (uy, −ux)
  out.jx = ax + ux * a + uy * h * s;
  out.jy = ay + uy * a - ux * h * s;
  out.ex = ax + ux * dc;
  out.ey = ay + uy * dc;
  out.a0 = Math.atan2(out.jy - ay, out.jx - ax);
  out.a1 = Math.atan2(out.ey - out.jy, out.ex - out.jx);
  return out;
}

/**
 * @typedef {Object} FabrikChain
 * @property {number} n            number of joints (n − 1 bones)
 * @property {Float32Array} x      joint positions (index 0 = base)
 * @property {Float32Array} y
 * @property {Float32Array} len    len[i] = length of the bone from joint i to i + 1
 * @property {number} total        sum of bone lengths
 */

/**
 * Create a FABRIK chain of `n` joints. `lengths` is one number (all bones equal) or n − 1 values.
 * The chain starts laid out to the right of the origin.
 * @param {number} n @param {number | ArrayLike<number>} lengths
 * @returns {FabrikChain}
 */
export function createFabrik(n, lengths) {
  const len = new Float32Array(Math.max(1, n - 1));
  let total = 0;
  for (let i = 0; i < n - 1; i++) { len[i] = typeof lengths === 'number' ? lengths : lengths[i]; total += len[i]; }
  const x = new Float32Array(n), y = new Float32Array(n);
  for (let i = 1; i < n; i++) x[i] = x[i - 1] + len[i - 1];
  return { n, x, y, len, total };
}

/**
 * Lay the chain out straight from (bx, by) along direction (dx, dy) (need not be normalised).
 * @param {FabrikChain} c @param {number} bx @param {number} by @param {number} dx @param {number} dy
 */
export function fabrikReset(c, bx, by, dx, dy) {
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  dx /= d; dy /= d;
  c.x[0] = bx; c.y[0] = by;
  for (let i = 1; i < c.n; i++) { c.x[i] = c.x[i - 1] + dx * c.len[i - 1]; c.y[i] = c.y[i - 1] + dy * c.len[i - 1]; }
}

/**
 * FABRIK: move the tip to (tx, ty) keeping the base at (bx, by) and every bone its length.
 * Starts from the chain's current shape, so calling it every tick gives temporally coherent,
 * organic motion (a tentacle keeps its curl). Out-of-reach targets stretch the chain straight
 * toward the target. Optional `bias` (px) nudges the middle joints sideways before solving
 * (positive = left of base→target on a +y-down screen) to keep a preferred bend / avoid flips;
 * optional `gravity` (px) sags the middle joints downward.
 * @param {FabrikChain} c
 * @param {number} bx @param {number} by @param {number} tx @param {number} ty
 * @param {number} [iterations] default 4
 * @param {number} [tolerance] px, default 0.1
 * @param {number} [bias] px
 * @param {number} [gravity] px
 * @returns {number} remaining tip error in px
 */
export function fabrikSolve(c, bx, by, tx, ty, iterations = 4, tolerance = 0.1, bias = 0, gravity = 0) {
  const n = c.n, x = c.x, y = c.y, len = c.len;
  const dx = tx - bx, dy = ty - by, dist = Math.sqrt(dx * dx + dy * dy);
  if (dist >= c.total - 1e-4) {
    // out of reach: straight line
    const ux = dist > 0 ? dx / dist : 1, uy = dist > 0 ? dy / dist : 0;
    x[0] = bx; y[0] = by;
    for (let i = 1; i < n; i++) { x[i] = x[i - 1] + ux * len[i - 1]; y[i] = y[i - 1] + uy * len[i - 1]; }
    return dist - c.total;
  }
  if (bias !== 0 || gravity !== 0) {
    const ux = dist > 0 ? dx / dist : 1, uy = dist > 0 ? dy / dist : 0;
    for (let i = 1; i < n - 1; i++) {
      const k = Math.sin((i / (n - 1)) * Math.PI);
      x[i] += uy * bias * k;
      y[i] += -ux * bias * k + gravity * k;
    }
  }
  let err = Infinity;
  for (let it = 0; it < iterations && err > tolerance; it++) {
    // backward: tip to target
    x[n - 1] = tx; y[n - 1] = ty;
    for (let i = n - 2; i >= 0; i--) {
      let ex = x[i] - x[i + 1], ey = y[i] - y[i + 1];
      const d = Math.sqrt(ex * ex + ey * ey) || 1e-6;
      ex /= d; ey /= d;
      x[i] = x[i + 1] + ex * len[i]; y[i] = y[i + 1] + ey * len[i];
    }
    // forward: base back to its anchor
    x[0] = bx; y[0] = by;
    for (let i = 1; i < n; i++) {
      let ex = x[i] - x[i - 1], ey = y[i] - y[i - 1];
      const d = Math.sqrt(ex * ex + ey * ey) || 1e-6;
      ex /= d; ey /= d;
      x[i] = x[i - 1] + ex * len[i - 1]; y[i] = y[i - 1] + ey * len[i - 1];
    }
    { const qx = x[n - 1] - tx, qy = y[n - 1] - ty; err = Math.sqrt(qx * qx + qy * qy); }
  }
  return err;
}

/**
 * Limit the bend between consecutive bones of a chain to `maxAngle` radians (stiff necks, worms).
 * Walks base → tip rotating each bone back inside the cone of its parent.
 * @param {FabrikChain} c @param {number} maxAngle radians (0 = rigid rod)
 */
export function fabrikLimitBend(c, maxAngle) {
  const n = c.n, x = c.x, y = c.y, len = c.len;
  if (n < 3) return;
  let pa = Math.atan2(y[1] - y[0], x[1] - x[0]);
  for (let i = 1; i < n - 1; i++) {
    let a = Math.atan2(y[i + 1] - y[i], x[i + 1] - x[i]);
    let d = a - pa;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (d > maxAngle) a = pa + maxAngle; else if (d < -maxAngle) a = pa - maxAngle;
    x[i + 1] = x[i] + Math.cos(a) * len[i];
    y[i + 1] = y[i] + Math.sin(a) * len[i];
    pa = a;
  }
}

/**
 * Aim helper: the angle (radians) a turret / head at (ax, ay) must face to look at (tx, ty),
 * clamped to rest ± range.
 * @param {number} ax @param {number} ay @param {number} tx @param {number} ty
 * @param {number} [rest] @param {number} [range] half-width of the allowed cone (default π)
 */
export function aimAngle(ax, ay, tx, ty, rest = 0, range = Math.PI) {
  let d = Math.atan2(ty - ay, tx - ax) - rest;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return rest + (d > range ? range : d < -range ? -range : d);
}
