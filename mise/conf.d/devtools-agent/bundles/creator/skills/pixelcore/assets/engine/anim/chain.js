// @ts-check
// One-way chains for secondary motion: capes, dangling tips, tails, antennae, tentacles, hair.
//
// A chain is pulled by its anchor and never pulls back (cosmetic: it never pushes the body it hangs from).
// Two solvers share one data layout:
//
//   const c = createChain(5, 2.5, { gravity: 300, drag: 4 });
//   chainReset(c, ax, ay, 0, 1);                       // lay it out hanging down
//   // each fixed tick:
//   chainVerlet(c, dt, ax, ay);                        // physical: inertia, gravity, wind, drag, collision
//   (hot paths: c.ax = …; c.ay = …; c.dt = dt; chainVerletStep(c) — the same step without float arguments)
//   // or
//   chainFollow(c, ax, ay);                            // follow-the-leader: pure drag, no inertia
//   // draw:  batch.strip(chainPoints(c), widths, color)  or read c.x[i], c.y[i]
//
// Extras: a rest pose the chain is sprung toward (so a tip keeps its curl but still lags and
// overshoots), a hard stretch limit (a dash never rubber-bands it), per-point radius for the
// optional tile collision callback, and a wind callback or constant.
//
// Fixed-size typed arrays, zero allocation per step, deterministic, Node-import-safe.
// Coordinates: world px, +y DOWN.

import { unitOf } from '../core/scale.js';

/**
 * @typedef {(x: number, y: number) => boolean} SolidFn      true where a point may not be (tilemap.solidAt)
 * @typedef {(x: number, y: number, out: Float32Array) => void} WindFn   writes wind velocity px/s into out[0..1]
 *
 * @typedef {Object} ChainOptions
 * @property {number} [gravity]     px/s² (+ = down). Default 300
 * @property {number} [gravityX]    px/s² sideways (rotated rigs). Default 0
 * @property {number} [drag]        velocity lost per second, 1/s. Default 3
 * @property {number} [wind]        how strongly points take on the wind velocity, 1/s. Default 2
 * @property {number} [iterations]  constraint passes per step. Default 2
 * @property {number} [maxStretch]  hard limit on segment length as a multiple of rest (>= 1). Default 1.1
 * @property {number} [pose]        rest-pose stiffness 1/s (0 = free rope). Default 0
 * @property {number} [poseTip]     stiffness at the tip as a fraction of `pose` (falloff along the chain). Default 0.35
 * @property {number} [radius]      collision radius px for the tile callback. Default 0
 * @property {number} [bounce]      velocity kept after a collision, 0..1. Default 0
 *
 * @typedef {Object} Chain
 * @property {number} n
 * @property {Float32Array} x       current positions (index 0 = the pinned root)
 * @property {Float32Array} y
 * @property {Float32Array} px      previous positions (verlet velocity = x − px)
 * @property {Float32Array} py
 * @property {Float32Array} len     len[i] = rest length between point i and i + 1
 * @property {Float32Array} restX   rest-pose offset of each point from the anchor (set by chainSetRest*)
 * @property {Float32Array} restY
 * @property {Float32Array} pts     scratch: interleaved x,y of the last chainPoints() call
 * @property {number} total         sum of rest lengths
 * @property {number} gravity
 * @property {number} gravityX
 * @property {number} drag
 * @property {number} wind
 * @property {number} iterations
 * @property {number} maxStretch
 * @property {number} pose
 * @property {number} poseTip
 * @property {number} radius
 * @property {number} bounce
 * @property {number} ax          step inputs read by chainVerletStep: anchor x / y, dt, constant wind px/s
 * @property {number} ay
 * @property {number} dt
 * @property {number} windX
 * @property {number} windY
 */

const WIND = new Float32Array(2);

/**
 * @param {number} n  number of points including the pinned root (>= 2)
 * @param {number | ArrayLike<number>} segLen  rest length of every segment, or n − 1 lengths
 * @param {ChainOptions} [o]
 * @returns {Chain}
 */
export function createChain(n, segLen, o = {}) {
  const len = new Float32Array(n - 1);
  let total = 0;
  for (let i = 0; i < n - 1; i++) { len[i] = typeof segLen === 'number' ? segLen : segLen[i]; total += len[i]; }
  /** @type {Chain} */
  const c = {
    n,
    x: new Float32Array(n), y: new Float32Array(n),
    px: new Float32Array(n), py: new Float32Array(n),
    len,
    restX: new Float32Array(n), restY: new Float32Array(n),
    pts: new Float32Array(n * 2),
    total,
    gravity: o.gravity ?? 300 * unitOf(),               // px/s² at 640 × 360; follows the frame (core/scale.js)
    gravityX: o.gravityX ?? 0,
    drag: o.drag ?? 3,
    wind: o.wind ?? 2,
    iterations: o.iterations ?? 2,
    maxStretch: o.maxStretch ?? 1.1,
    pose: o.pose ?? 0,
    poseTip: o.poseTip ?? 0.35,
    radius: o.radius ?? 0,
    bounce: o.bounce ?? 0,
    // inputs of the last / next step (see chainVerletStep): anchor, dt, constant wind
    ax: 0.5, ay: 0.5, dt: 0.5, windX: 0.5, windY: 0.5,
  };
  c.ax = 0; c.ay = 0; c.dt = 0; c.windX = 0; c.windY = 0;
  chainReset(c, 0, 0, 0, 1);
  chainSetRestDir(c, 0, 1);
  return c;
}

/**
 * Lay the chain out straight from the anchor along (dx, dy) and stop it.
 * @param {Chain} c @param {number} ax @param {number} ay @param {number} dx @param {number} dy
 */
export function chainReset(c, ax, ay, dx, dy) {
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  dx /= d; dy /= d;
  c.x[0] = c.px[0] = ax; c.y[0] = c.py[0] = ay;
  for (let i = 1; i < c.n; i++) {
    c.x[i] = c.px[i] = c.x[i - 1] + dx * c.len[i - 1];
    c.y[i] = c.py[i] = c.y[i - 1] + dy * c.len[i - 1];
  }
}

/**
 * Translate the whole chain (teleports, room changes) without adding velocity.
 * @param {Chain} c @param {number} dx @param {number} dy
 */
export function chainShift(c, dx, dy) {
  for (let i = 0; i < c.n; i++) { c.x[i] += dx; c.px[i] += dx; c.y[i] += dy; c.py[i] += dy; }
}

/**
 * Rest pose = a straight line along (dx, dy) from the anchor.
 * @param {Chain} c @param {number} dx @param {number} dy
 */
export function chainSetRestDir(c, dx, dy) {
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  dx /= d; dy /= d;
  c.restX[0] = 0; c.restY[0] = 0;
  for (let i = 1; i < c.n; i++) {
    c.restX[i] = c.restX[i - 1] + dx * c.len[i - 1];
    c.restY[i] = c.restY[i - 1] + dy * c.len[i - 1];
  }
}

/**
 * Rest pose = a curl: the first segment leaves the anchor at `angle` (radians, atan2 convention,
 * +y down) and every further segment turns by `curl` radians (a tip that droops, a tail that
 * lifts).
 * @param {Chain} c @param {number} angle @param {number} curl
 */
export function chainSetRestCurl(c, angle, curl) {
  c.restX[0] = 0; c.restY[0] = 0;
  let a = angle;
  for (let i = 1; i < c.n; i++) {
    c.restX[i] = c.restX[i - 1] + Math.cos(a) * c.len[i - 1];
    c.restY[i] = c.restY[i - 1] + Math.sin(a) * c.len[i - 1];
    a += curl;
  }
}

/** Constraint pass root → tip: each point is pulled to its rest distance from its parent (one-way). */
function relax(c) {
  const x = c.x, y = c.y, len = c.len;
  for (let i = 1; i < c.n; i++) {
    let dx = x[i] - x[i - 1], dy = y[i] - y[i - 1];
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) { x[i] = x[i - 1]; y[i] = y[i - 1] + len[i - 1]; continue; }
    const k = len[i - 1] / d;
    x[i] = x[i - 1] + dx * k; y[i] = y[i - 1] + dy * k;
  }
}

/**
 * Physical step (position verlet): inertia + gravity + wind + drag, optional rest-pose spring,
 * distance constraints resolved root → tip, hard stretch limit, optional tile collision.
 * Call once per fixed tick with the anchor's new position; the anchor's motion alone makes the
 * chain trail and overshoot.
 * @param {Chain} c
 * @param {number} dt seconds
 * @param {number} ax anchor x @param {number} ay anchor y
 * @param {number | WindFn | null} [wind]  constant horizontal wind px/s, or a field callback
 * @param {SolidFn | null} [solid]         tile collision callback (e.g. tilemap.solidAt)
 * @param {number} [windY]                 constant vertical wind px/s when `wind` is a number
 */
export function chainVerlet(c, dt, ax, ay, wind = 0, solid = null, windY = 0) {
  c.dt = dt; c.ax = ax; c.ay = ay;
  c.windX = typeof wind === 'number' ? wind : 0; c.windY = windY;
  chainVerletStep(c, typeof wind === 'function' ? wind : null, solid);
}

/**
 * The same step with its numbers read from the chain: set c.ax, c.ay (anchor), c.dt and optionally
 * c.windX / c.windY, then call. Use this form in per-tick code: floats passed as call arguments are
 * boxed (garbage) whenever the JIT does not inline the call, fields are not.
 * @param {Chain} c @param {WindFn | null} [windFn] @param {SolidFn | null} [solid]
 */
export function chainVerletStep(c, windFn = null, solid = null) {
  const n = c.n, x = c.x, y = c.y, px = c.px, py = c.py;
  const dt = c.dt, ax = c.ax, ay = c.ay;
  if (!(dt > 0)) return;
  const keep = Math.exp(-c.drag * dt);
  const gdx = c.gravityX * dt * dt, gdy = c.gravity * dt * dt;
  const windK = 1 - Math.exp(-c.wind * dt);
  const wx0 = c.windX, windY = c.windY;

  x[0] = ax; y[0] = ay; px[0] = ax; py[0] = ay;
  for (let i = 1; i < n; i++) {
    let vx = (x[i] - px[i]) * keep, vy = (y[i] - py[i]) * keep;
    let wx = wx0, wy = windY;
    if (windFn) { windFn(x[i], y[i], WIND); wx = WIND[0]; wy = WIND[1]; }
    if (wx !== 0 || wy !== 0) {
      // approach the wind velocity (per-step displacement = wind * dt)
      vx += (wx * dt - vx) * windK;
      vy += (wy * dt - vy) * windK;
    }
    px[i] = x[i]; py[i] = y[i];
    x[i] += vx + gdx;
    y[i] += vy + gdy;
  }

  if (c.pose > 0) {
    // spring each point toward anchor + rest offset; weaker toward the tip so the end stays loose
    const inv = n > 2 ? 1 / (n - 2) : 0;
    for (let i = 1; i < n; i++) {
      const fall = 1 + (c.poseTip - 1) * ((i - 1) * inv);
      const k = 1 - Math.exp(-c.pose * fall * dt);
      x[i] += (ax + c.restX[i] - x[i]) * k;
      y[i] += (ay + c.restY[i] - y[i]) * k;
    }
  }

  for (let it = 0; it < c.iterations; it++) relax(c);

  if (solid) {
    const r = c.radius;
    for (let i = 1; i < n; i++) {
      if (!solid(x[i], y[i] + r)) continue;
      // try the previous position per axis (slide), then give up and stick to the parent
      const ox = px[i], oy = py[i];
      if (!solid(x[i], oy + r)) { y[i] = oy; py[i] = oy + (oy - py[i]) * c.bounce; }
      else if (!solid(ox, y[i] + r)) { x[i] = ox; px[i] = ox; }
      else { x[i] = ox; y[i] = oy; }
    }
    relax(c);
  }

  if (c.maxStretch >= 1) {
    // inextensible beyond maxStretch even when the anchor teleports
    const lim = c.maxStretch;
    for (let i = 1; i < n; i++) {
      const dx = x[i] - x[i - 1], dy = y[i] - y[i - 1];
      const d = Math.sqrt(dx * dx + dy * dy), m = c.len[i - 1] * lim;
      if (d > m) { const k = m / d; x[i] = x[i - 1] + dx * k; y[i] = y[i - 1] + dy * k; }
    }
  }
}

/**
 * Follow-the-leader step: the root goes to the anchor and every point is dragged to its rest
 * distance from the one before (no inertia, no gravity): worms, eels, segmented bodies, and
 * tails that should simply trace the path the body took.
 * Optional `maxBend` (radians) limits the angle between consecutive segments.
 * @param {Chain} c @param {number} ax @param {number} ay @param {number} [maxBend]
 */
export function chainFollow(c, ax, ay, maxBend = Math.PI) {
  const n = c.n, x = c.x, y = c.y;
  for (let i = 0; i < n; i++) { c.px[i] = x[i]; c.py[i] = y[i]; }
  x[0] = ax; y[0] = ay;
  relax(c);
  if (maxBend < Math.PI && n > 2) {
    let pa = Math.atan2(y[1] - y[0], x[1] - x[0]);
    for (let i = 1; i < n - 1; i++) {
      let a = Math.atan2(y[i + 1] - y[i], x[i + 1] - x[i]);
      let d = a - pa;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (d > maxBend) a = pa + maxBend; else if (d < -maxBend) a = pa - maxBend;
      x[i + 1] = x[i] + Math.cos(a) * c.len[i];
      y[i + 1] = y[i] + Math.sin(a) * c.len[i];
      pa = a;
    }
  }
}

/**
 * Add a velocity impulse (px/s) to every free point, scaled from `rootScale` at the first free
 * point to 1 at the tip: gusts, hits, a cape thrown forward by a sudden stop.
 * @param {Chain} c @param {number} vx @param {number} vy @param {number} dt the fixed step the chain runs at
 * @param {number} [rootScale]
 */
export function chainImpulse(c, vx, vy, dt, rootScale = 0.3) {
  const n = c.n, inv = n > 2 ? 1 / (n - 2) : 0;
  for (let i = 1; i < n; i++) {
    const k = rootScale + (1 - rootScale) * ((i - 1) * inv);
    c.px[i] -= vx * dt * k;
    c.py[i] -= vy * dt * k;
  }
}

/**
 * Pull one point toward a target by fraction k (0..1) — "pin a particle to a target" IK
 * (a tentacle tip striking, a tail tip pointing).
 * @param {Chain} c @param {number} i @param {number} tx @param {number} ty @param {number} k
 */
export function chainPull(c, i, tx, ty, k) {
  c.x[i] += (tx - c.x[i]) * k;
  c.y[i] += (ty - c.y[i]) * k;
}

/**
 * Copy the points into the chain's interleaved scratch array [x0, y0, x1, y1, …] (for
 * batch.strip) offset by (ox, oy), optionally interpolated toward the previous positions
 * (alpha = 1 → current, 0 → previous).
 * @param {Chain} c @param {number} [ox] @param {number} [oy] @param {number} [alpha]
 * @returns {Float32Array}
 */
export function chainPoints(c, ox = 0, oy = 0, alpha = 1) {
  const p = c.pts;
  for (let i = 0; i < c.n; i++) {
    p[i * 2] = c.px[i] + (c.x[i] - c.px[i]) * alpha + ox;
    p[i * 2 + 1] = c.py[i] + (c.y[i] - c.py[i]) * alpha + oy;
  }
  return p;
}

/** Angle (radians) of the segment ending at point i (i >= 1). @param {Chain} c @param {number} i */
export function chainAngle(c, i) {
  return Math.atan2(c.y[i] - c.y[i - 1], c.x[i] - c.x[i - 1]);
}
