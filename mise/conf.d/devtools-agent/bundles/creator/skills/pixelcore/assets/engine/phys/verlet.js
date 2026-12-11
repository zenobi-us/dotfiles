// @ts-check
// Verlet points + distance constraints: ropes, chains, cables, vines, cloth, tails — plus a polar
// pendulum for a body swinging on a line, a "pull bond" distance constraint and a seeded wind field.
//
//   const rope = makeRope({ x: 100, y: 40 }, { x: 160, y: 40 }, 12, { slack: 0.2 });
//   rope.step(dt, { wind, tilemap });                 // each fixed tick
//   for (let i = 0; i < rope.count; i++) draw(rope.sim.x[rope.first + i], rope.sim.y[rope.first + i]);
//
// Everything is struct-of-arrays in typed arrays; step() allocates nothing. Positions are floats
// (round when drawing). Cosmetic sims are one-way: attach points to moving anchors and the sim
// follows, it never pushes gameplay bodies back.

import { unitOf } from '../core/scale.js';

// (the wind field's value noise is rng.js valueNoise written out in place: see createWindField's evalAt)

/** Stick modes. */
export const STICK_BOTH = 0;   // rigid: corrects both stretch and compression
export const STICK_PULL = 1;   // rope-like: only resists stretching beyond its length
export const STICK_PUSH = 2;   // spacer: only resists compression below its length

const MODES = { both: STICK_BOTH, pull: STICK_PULL, push: STICK_PUSH };

/**
 * A wind field: writes the wind VELOCITY (px/s) at a world position into out[0], out[1].
 * @typedef {(x: number, y: number, out: Float32Array | number[]) => void} WindFn
 *
 * @typedef {Object} VerletEnv
 * @property {WindFn | null} [wind]
 * @property {import('./tilemap.js').Tilemap | null} [tilemap]   collide points with solid tiles
 *
 * @typedef {Object} VerletOptions
 * @property {number} [gravity]        px/s² downward (default 600 — lighter than actors so cloth and vines float a little)
 * @property {number} [gravityX]       px/s² sideways
 * @property {number} [damping]        velocity kept per 1/60 s step (default 0.985)
 * @property {number} [iterations]     constraint passes per step (default 4; more = stiffer)
 * @property {number} [windResponse]   how hard wind drags points, 1/s (default 2; 0 = ignores wind)
 * @property {number} [friction]       tangential velocity lost on tile contact, 0..1 (default 0.5)
 * @property {number} [capacity]       initial point capacity (grows automatically)
 */

/**
 * @typedef {ReturnType<typeof createVerlet>} VerletSim
 */

/** @param {VerletOptions} [opts] */
export function createVerlet(opts = {}) {
  let cap = opts.capacity ?? 32;
  let stickCap = cap * 2;
  let x = new Float32Array(cap), y = new Float32Array(cap);
  let px = new Float32Array(cap), py = new Float32Array(cap);
  let invMass = new Float32Array(cap);
  let flags = new Uint8Array(cap);          // bit0 = collides with tiles
  let stickA = new Uint16Array(stickCap), stickB = new Uint16Array(stickCap);
  let stickLen = new Float32Array(stickCap), stickStiff = new Float32Array(stickCap);
  let stickMode = new Uint8Array(stickCap);
  /** @type {Array<{ i: number, target: { x: number, y: number }, ox: number, oy: number }>} */
  const anchors = [];
  const windOut = new Float32Array(2);

  /** @template {Float32Array | Uint16Array | Uint8Array} A @param {A} a @param {number} n @returns {A} */
  const grow = (a, n) => {
    const b = /** @type {A} */ (new (/** @type {any} */ (a.constructor))(n));
    b.set(a);
    return b;
  };

  const sim = {
    /** number of points / sticks in use */
    count: 0,
    stickCount: 0,
    gravity: opts.gravity ?? 600 * unitOf(),            // px/s² at 640 × 360; follows the frame (core/scale.js)
    gravityX: opts.gravityX ?? 0,
    damping: opts.damping ?? 0.985,
    iterations: opts.iterations ?? 4,
    windResponse: opts.windResponse ?? 2,
    friction: opts.friction ?? 0.5,
    /** current positions (valid for indices < count). Re-read these properties after addPoint: growth replaces the arrays. */
    x, y,
    /** previous positions (velocity = (x - px) / dt) */
    px, py,
    invMass,
    stickA, stickB, stickLen,

    /**
     * @param {number} X @param {number} Y
     * @param {{ pinned?: boolean, mass?: number, collide?: boolean }} [o]
     * @returns {number} point index
     */
    addPoint(X, Y, o = {}) {
      if (sim.count === cap) {
        cap *= 2;
        sim.x = x = grow(x, cap); sim.y = y = grow(y, cap);
        sim.px = px = grow(px, cap); sim.py = py = grow(py, cap);
        sim.invMass = invMass = grow(invMass, cap);
        flags = grow(flags, cap);
      }
      const i = sim.count++;
      x[i] = px[i] = X;
      y[i] = py[i] = Y;
      invMass[i] = o.pinned ? 0 : 1 / (o.mass ?? 1);
      flags[i] = o.collide === false ? 0 : 1;
      return i;
    },

    /**
     * Join two points. Length defaults to their current distance.
     * @param {number} a @param {number} b
     * @param {{ length?: number, stiffness?: number, mode?: 'both' | 'pull' | 'push' }} [o]
     * @returns {number} stick index
     */
    addStick(a, b, o = {}) {
      if (sim.stickCount === stickCap) {
        stickCap *= 2;
        sim.stickA = stickA = grow(stickA, stickCap); sim.stickB = stickB = grow(stickB, stickCap);
        sim.stickLen = stickLen = grow(stickLen, stickCap); stickStiff = grow(stickStiff, stickCap);
        stickMode = grow(stickMode, stickCap);
      }
      const j = sim.stickCount++;
      stickA[j] = a; stickB[j] = b;
      stickLen[j] = o.length ?? Math.hypot(x[b] - x[a], y[b] - y[a]);
      stickStiff[j] = o.stiffness ?? 1;
      stickMode[j] = MODES[o.mode ?? 'both'];
      return j;
    },

    /** @param {number} j @param {number} len */
    setStickLength(j, len) { stickLen[j] = len; },

    /** Fix a point in place (optionally move it there first). */
    pin(i, X = x[i], Y = y[i]) {
      invMass[i] = 0;
      x[i] = px[i] = X;
      y[i] = py[i] = Y;
    },

    /** Release a pinned/attached point (mass 1 unless given). */
    unpin(i, mass = 1) {
      invMass[i] = 1 / mass;
      for (let k = anchors.length - 1; k >= 0; k--) if (anchors[k].i === i) anchors.splice(k, 1);
    },

    /**
     * Glue a point to a moving object: every step it is placed at target.x + ox, target.y + oy.
     * @param {number} i @param {{ x: number, y: number }} target @param {number} [ox] @param {number} [oy]
     */
    attach(i, target, ox = 0, oy = 0) {
      sim.unpin(i);
      invMass[i] = 0;
      anchors.push({ i, target, ox, oy });
      x[i] = px[i] = target.x + ox;
      y[i] = py[i] = target.y + oy;
    },

    /** Add velocity (px/s) to a free point. @param {number} i @param {number} vx @param {number} vy @param {number} [dt] */
    impulse(i, vx, vy, dt = 1 / 60) {
      if (invMass[i] === 0) return;
      px[i] -= vx * dt;
      py[i] -= vy * dt;
    },

    /**
     * Shove every free point within `radius` of (X, Y) by a velocity (px/s) scaled by proximity —
     * the player brushing through vines, an explosion, a gust.
     */
    disturb(X, Y, radius, vx, vy, dt = 1 / 60) {
      const r2 = radius * radius;
      for (let i = 0; i < sim.count; i++) {
        if (invMass[i] === 0) continue;
        const dx = x[i] - X, dy = y[i] - Y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;
        const k = (1 - d2 / r2) * dt;
        px[i] -= vx * k;
        py[i] -= vy * k;
      }
    },

    /** Velocity of a point in px/s. @param {number} i @param {Float32Array | number[]} out @param {number} [dt] */
    velocity(i, out, dt = 1 / 60) {
      out[0] = (x[i] - px[i]) / dt;
      out[1] = (y[i] - py[i]) / dt;
    },

    /**
     * Advance one step.
     * @param {number} dt @param {VerletEnv} [env]
     */
    step(dt, env) {
      const n = sim.count;
      const wind = env && env.wind ? env.wind : null;
      const tm = env && env.tilemap ? env.tilemap : null;
      const damp = Math.pow(sim.damping, dt * 60);
      const dt2 = dt * dt;
      const gx = sim.gravityX * dt2, gy = sim.gravity * dt2;
      const wr = sim.windResponse * dt;      // fraction of the relative wind picked up per step

      for (let k = 0; k < anchors.length; k++) {
        const a = anchors[k];
        x[a.i] = px[a.i] = a.target.x + a.ox;
        y[a.i] = py[a.i] = a.target.y + a.oy;
      }

      for (let i = 0; i < n; i++) {
        if (invMass[i] === 0) continue;
        let vx = (x[i] - px[i]) * damp, vy = (y[i] - py[i]) * damp;
        if (wind && wr > 0) {
          wind(x[i], y[i], windOut);
          vx += (windOut[0] * dt - vx) * wr;
          vy += (windOut[1] * dt - vy) * wr;
        }
        px[i] = x[i];
        py[i] = y[i];
        x[i] += vx + gx;
        y[i] += vy + gy;
      }

      const m = sim.stickCount;
      for (let it = 0; it < sim.iterations; it++) {
        for (let j = 0; j < m; j++) {
          const a = stickA[j], b = stickB[j];
          const wa = invMass[a], wb = invMass[b];
          const wsum = wa + wb;
          if (wsum === 0) continue;
          const dx = x[b] - x[a], dy = y[b] - y[a];
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < 1e-6) continue;
          const len = stickLen[j], mode = stickMode[j];
          if (mode === STICK_PULL && d <= len) continue;
          if (mode === STICK_PUSH && d >= len) continue;
          const k = stickStiff[j] * (d - len) / (d * wsum);
          x[a] += dx * k * wa; y[a] += dy * k * wa;
          x[b] -= dx * k * wb; y[b] -= dy * k * wb;
        }
      }

      if (tm) {
        const keep = 1 - sim.friction;
        for (let i = 0; i < n; i++) {
          if (invMass[i] === 0 || !(flags[i] & 1)) continue;
          if (!tm.solidAt(x[i], y[i])) continue;
          if (!tm.solidAt(x[i], py[i])) {            // came in vertically: rest on the surface, rub sideways
            y[i] = py[i];
            px[i] = x[i] - (x[i] - px[i]) * keep;
          } else if (!tm.solidAt(px[i], y[i])) {     // came in horizontally
            x[i] = px[i];
            py[i] = y[i] - (y[i] - py[i]) * keep;
          } else {
            x[i] = px[i];
            y[i] = py[i];
          }
        }
      }
    },
  };
  return sim;
}

/**
 * @typedef {Object} RopeOptions
 * @property {VerletSim} [sim]          add into an existing sim (default: the rope owns a new one)
 * @property {number} [slack]           extra rest length as a fraction of |ab| (0.2 = hangs in a shallow curve)
 * @property {number} [length]          total rest length in px (overrides slack)
 * @property {boolean} [pinA]           pin the first point (default true)
 * @property {boolean} [pinB]           pin the last point (default false)
 * @property {number} [stiffness]
 * @property {boolean} [collide]        points collide with tiles when a tilemap is passed to step (default true)
 * @property {number} [mass]            mass of each free point (default 1)
 * @property {number} [tipMass]         mass of the last point (a hook or weight on the end)
 * @property {number} [gravity] @property {number} [damping] @property {number} [iterations] @property {number} [windResponse] @property {number} [friction]
 *
 * @typedef {ReturnType<typeof makeRope>} Rope
 */

/**
 * A chain of `segments` sticks from a to b.
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 * @param {number} segments
 * @param {RopeOptions} [opts]
 */
export function makeRope(a, b, segments, opts = {}) {
  const sim = opts.sim ?? createVerlet({
    gravity: opts.gravity, damping: opts.damping, iterations: opts.iterations ?? 8,
    windResponse: opts.windResponse, friction: opts.friction, capacity: segments + 1,
  });
  const span = Math.hypot(b.x - a.x, b.y - a.y);
  let total = opts.length ?? span * (1 + (opts.slack ?? 0));
  const seg = total / segments;
  const first = sim.count;
  const firstStick = sim.stickCount;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    sim.addPoint(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, {
      pinned: (i === 0 && opts.pinA !== false) || (i === segments && !!opts.pinB),
      mass: i === segments && opts.tipMass !== undefined ? opts.tipMass : opts.mass,
      collide: opts.collide,
    });
    if (i > 0) sim.addStick(first + i - 1, first + i, { length: seg, stiffness: opts.stiffness, mode: 'both' });
  }
  const rope = {
    sim,
    /** index of the first point in sim.x / sim.y */
    first,
    /** number of points (segments + 1) */
    count: segments + 1,
    segments,
    /** index of the last point */
    last: first + segments,
    /** total rest length, px */
    get length() { return total; },

    /** Set the total rest length (all segments share it equally). */
    setLength(len) {
      total = len < 0.001 ? 0.001 : len;
      const s = total / segments;
      for (let j = 0; j < segments; j++) sim.setStickLength(firstStick + j, s);
    },

    /**
     * Reel in (negative) or pay out (positive) by `delta` px, clamped to [min, max].
     * @param {number} delta @param {number} [min] @param {number} [max]
     * @returns {number} the new length
     */
    reel(delta, min = 4, max = Infinity) {
      const len = total + delta;
      rope.setLength(len < min ? min : len > max ? max : len);
      return total;
    },

    pinStart(X, Y) { sim.pin(first, X, Y); },
    pinEnd(X, Y) { sim.pin(first + segments, X, Y); },
    /** @param {{ x: number, y: number }} target */
    attachStart(target, ox = 0, oy = 0) { sim.attach(first, target, ox, oy); },
    /** @param {{ x: number, y: number }} target */
    attachEnd(target, ox = 0, oy = 0) { sim.attach(first + segments, target, ox, oy); },
    freeStart() { sim.unpin(first); },
    freeEnd() { sim.unpin(first + segments); },

    /** Lay the rope out straight between two points with zero velocity (teleports, re-attachment). */
    reset(ax, ay, bx, by) {
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const k = first + i;
        sim.x[k] = sim.px[k] = ax + (bx - ax) * t;
        sim.y[k] = sim.py[k] = ay + (by - ay) * t;
      }
    },

    /** Current polyline length (≥ rest length when stretched). */
    measure() {
      let d = 0;
      for (let i = 1; i <= segments; i++) {
        d += Math.hypot(sim.x[first + i] - sim.x[first + i - 1], sim.y[first + i] - sim.y[first + i - 1]);
      }
      return d;
    },

    /** Step the owning sim (only call this when the rope owns its sim). @param {number} dt @param {VerletEnv} [env] */
    step(dt, env) { sim.step(dt, env); },
  };
  return rope;
}

/**
 * @typedef {Object} ClothOptions
 * @property {VerletSim} [sim]
 * @property {number} [x]             top-left of the grid, px
 * @property {number} [y]
 * @property {number} [spacing]       rest distance between neighbours (default 3 px)
 * @property {boolean} [pinTop]       pin the whole top row (default true)
 * @property {boolean} [pinCorners]   pin only the two top corners
 * @property {boolean} [shear]        add diagonal sticks (stiffer, keeps its shape; default false)
 * @property {number} [stiffness]
 * @property {boolean} [collide]      default false (cloth is usually cosmetic)
 * @property {number} [gravity] @property {number} [damping] @property {number} [iterations] @property {number} [windResponse]
 *
 * @typedef {ReturnType<typeof makeCloth>} Cloth
 */

/**
 * A w × h grid of points (banners, cloaks, nets, hanging moss sheets).
 * @param {number} w  columns of points
 * @param {number} h  rows of points
 * @param {ClothOptions} [opts]
 */
export function makeCloth(w, h, opts = {}) {
  const sim = opts.sim ?? createVerlet({
    gravity: opts.gravity, damping: opts.damping ?? 0.97, iterations: opts.iterations ?? 3,
    windResponse: opts.windResponse ?? 4, capacity: w * h,
  });
  const sp = opts.spacing ?? Math.max(1, 3 * unitOf());   // px between points at 640 × 360; follows the frame
  const ox = opts.x ?? 0, oy = opts.y ?? 0;
  const first = sim.count;
  const pinTop = opts.pinTop !== false && !opts.pinCorners;
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const pinned = r === 0 && (pinTop || (!!opts.pinCorners && (c === 0 || c === w - 1)));
      sim.addPoint(ox + c * sp, oy + r * sp, { pinned, collide: opts.collide === true });
    }
  }
  const st = { stiffness: opts.stiffness, mode: /** @type {'both'} */ ('both') };
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const i = first + r * w + c;
      if (c + 1 < w) sim.addStick(i, i + 1, st);
      if (r + 1 < h) sim.addStick(i, i + w, st);
      if (opts.shear && c + 1 < w && r + 1 < h) {
        sim.addStick(i, i + w + 1, st);
        sim.addStick(i + 1, i + w, st);
      }
    }
  }
  const cloth = {
    sim, first, cols: w, rows: h, spacing: sp,
    /** point index of column c, row r */
    index: (/** @type {number} */ c, /** @type {number} */ r) => first + r * w + c,
    /**
     * Hang the top row from a moving object: column c sits at target + (ox + c * spacing, oy).
     * @param {{ x: number, y: number }} target
     */
    attachTop(target, offX = 0, offY = 0) {
      for (let c = 0; c < w; c++) sim.attach(first + c, target, offX + c * sp, offY);
    },
    /** @param {number} dt @param {VerletEnv} [env] */
    step(dt, env) { sim.step(dt, env); },
  };
  return cloth;
}

// ---- pendulum (body on a line) ---------------------------------------------------------------------
// A kinematic body (the player's AABB) cannot be a verlet point: it must move through the mover
// so it never enters geometry. The swing is therefore integrated in polar form around the anchor
// (velocity-Verlet, energy error O(dt²)) and the controller moves the body to the resulting
// position each tick.

/**
 * @typedef {Object} Pendulum
 * @property {number} ax      anchor, world px
 * @property {number} ay
 * @property {number} len     rope length, px
 * @property {number} theta   angle from straight down, + toward +x (radians)
 * @property {number} omega   angular velocity, rad/s
 */

/** @returns {Pendulum} */
export function createPendulum() {
  return { ax: 0, ay: 0, len: 1, theta: 0, omega: 0 };
}

/**
 * Hang a body at (bx, by) moving at (vx, vy) from anchor (ax, ay). The rope length becomes the
 * current distance; only the tangential part of the velocity survives.
 * @param {Pendulum} p
 */
export function pendulumAttach(p, ax, ay, bx, by, vx, vy) {
  const dx = bx - ax, dy = by - ay;
  p.ax = ax; p.ay = ay;
  p.len = Math.max(1, Math.hypot(dx, dy));
  p.theta = Math.atan2(dx, dy);
  p.omega = (vx * Math.cos(p.theta) - vy * Math.sin(p.theta)) / p.len;
  return p;
}

/**
 * Advance the swing.
 * @param {Pendulum} p @param {number} dt
 * @param {number} gravity      px/s²
 * @param {number} [tangential] extra tangential acceleration, px/s² (+ = toward +theta; player pumping)
 * @param {number} [damping]    fraction of angular velocity lost per second
 */
export function pendulumStep(p, dt, gravity, tangential = 0, damping = 0) {
  const a0 = (-gravity * Math.sin(p.theta) + tangential) / p.len;
  const half = p.omega + a0 * dt * 0.5;
  p.theta += half * dt;
  const a1 = (-gravity * Math.sin(p.theta) + tangential) / p.len;
  p.omega = half + a1 * dt * 0.5;
  if (damping > 0) p.omega *= Math.max(0, 1 - damping * dt);
}

/**
 * Change the rope length by `delta` px (negative reels in), conserving angular momentum so
 * reeling in speeds the swing up. Returns the new length.
 * @param {Pendulum} p @param {number} delta @param {number} min @param {number} max
 */
export function pendulumReel(p, delta, min, max) {
  const next = Math.min(max, Math.max(min, p.len + delta));
  if (next !== p.len) {
    const r = p.len / next;
    p.omega *= r * r;
    p.len = next;
  }
  return p.len;
}

/** Body position / velocity implied by the pendulum state. */
export const pendulumX = (/** @type {Pendulum} */ p) => p.ax + p.len * Math.sin(p.theta);
export const pendulumY = (/** @type {Pendulum} */ p) => p.ay + p.len * Math.cos(p.theta);
export const pendulumVx = (/** @type {Pendulum} */ p) => p.len * p.omega * Math.cos(p.theta);
export const pendulumVy = (/** @type {Pendulum} */ p) => -p.len * p.omega * Math.sin(p.theta);

/**
 * Mechanical energy per unit mass (kinetic + potential, potential zero at the anchor's height).
 * @param {Pendulum} p @param {number} gravity
 */
export function pendulumEnergy(p, gravity) {
  const v = p.len * p.omega;
  return 0.5 * v * v - gravity * p.len * Math.cos(p.theta);
}

/**
 * Rope constraint for a free body with explicit velocity ({x, y, vx, vy}): if it is further than
 * maxLen from the anchor, pull it back onto the circle and remove the outward velocity (the
 * classic "pull bond", correcting position AND velocity). Returns true when the rope is taut.
 * @param {{ x: number, y: number, vx: number, vy: number }} body
 * @param {number} ax @param {number} ay @param {number} maxLen
 */
export function constrainDistance(body, ax, ay, maxLen) {
  const dx = body.x - ax, dy = body.y - ay;
  const d = Math.hypot(dx, dy);
  if (d <= maxLen || d < 1e-6) return false;
  const nx = dx / d, ny = dy / d;
  body.x = ax + nx * maxLen;
  body.y = ay + ny * maxLen;
  const vr = body.vx * nx + body.vy * ny;
  if (vr > 0) { body.vx -= nx * vr; body.vy -= ny * vr; }
  return true;
}

// ---- wind -----------------------------------------------------------------------------------

/**
 * @typedef {Object} WindField
 * @property {WindFn} sample            pass this as env.wind
 * @property {(x: number, y: number) => number} at   the x wind over the field's own strength (|baseX| + |gust|),
 *           about -1..1 (to ±1.5 inside a puff)
 * @property {(dt: number) => void} update
 * @property {number} time
 * @property {number} baseX             steady wind, px/s
 * @property {number} baseY
 * @property {number} gust              gust amplitude, px/s
 * @property {(x: number, y: number, radius: number, vx: number, vy: number, life?: number) => void} puff
 *           add a short local gust (dash wake, explosion, wing beat)
 */

/**
 * Smooth drifting wind: a steady base plus value-noise gusts that travel downwind, plus a few
 * transient local puffs. Deterministic for a given seed and update sequence.
 * @param {{ x?: number, y?: number, gust?: number, scale?: number, speed?: number, seed?: number }} [o]
 *        x, y = steady wind px/s · gust = amplitude px/s · scale = gust size px · speed = gust evolution 1/s
 * @returns {WindField}
 */
export function createWindField(o = {}) {
  const scale = o.scale ?? 120 * unitOf();   // the gust size follows the frame (core/scale.js)
  const speed = o.speed ?? 0.35;
  const seed = o.seed ?? 7;
  const MAX_PUFFS = 8;
  const puffs = new Float32Array(MAX_PUFFS * 7);   // x, y, r, vx, vy, life, maxLife
  // x, y in, wind x, y out. sample() and at() are two small shells round evalAt(): a caller inlines a shell, and the
  // floats cross into the big body through this array. As arguments or as a result of a call that is NOT inlined
  // every float would be a heap number (40 samples a tick: a scavenge every 14 s).
  const io = new Float64Array(4);
  function evalAt() {
    const x = io[0], y = io[1];
    const t = field.time;
    const drift = t * (field.baseX || 20) / scale;
    // Two taps of rng.js valueNoise, written out in place with the SAME arithmetic (bit-identical to
    // valueNoise). A call that is not inlined boxes its two float arguments and its float result,
    // about 1 KB per tick for a scene full of ropes, cloth and particles that sample the wind.
    let n = 0, m = 0;
    for (let k = 0; k < 2; k++) {
      const nx = k === 0 ? x / scale - drift : x / (scale * 0.37) - drift * 2;
      const ny = k === 0 ? y / (scale * 2) + t * speed : t * speed * 2.3;
      const xi = Math.floor(nx), yi = Math.floor(ny);
      let xf = nx - xi, yf = ny - yi;
      xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf);
      const hs = Math.imul((k === 0 ? seed : seed + 31) | 0, 0x9E3779B1);
      const hx0 = Math.imul(xi | 0, 0x27D4EB2D), hx1 = Math.imul((xi + 1) | 0, 0x27D4EB2D);
      const hy0 = Math.imul(yi | 0, 0x165667B1), hy1 = Math.imul((yi + 1) | 0, 0x165667B1);
      let h = (hx0 ^ hy0 ^ hs) >>> 0;
      h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
      const a = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
      h = (hx1 ^ hy0 ^ hs) >>> 0;
      h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
      const b = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
      h = (hx0 ^ hy1 ^ hs) >>> 0;
      h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
      const c = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
      h = (hx1 ^ hy1 ^ hs) >>> 0;
      h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
      const d = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
      const v = (a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf) * 2 - 1;
      if (k === 0) n = v; else m = v;
    }
    let wx = field.baseX + field.gust * (n * 0.75 + m * 0.25);
    let wy = field.baseY + field.gust * 0.25 * m;
    for (let i = 0; i < MAX_PUFFS; i++) {
      const k = i * 7;
      const life = puffs[k + 5];
      if (life <= 0) continue;
      const dx = x - puffs[k], dy = y - puffs[k + 1], r = puffs[k + 2];
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      const f = (1 - d2 / (r * r)) * (life / puffs[k + 6]);
      wx += puffs[k + 3] * f;
      wy += puffs[k + 4] * f;
    }
    io[2] = wx;
    io[3] = wy;
  }
  /** @type {WindField} */
  const field = {
    time: 0,
    baseX: o.x ?? 0,
    baseY: o.y ?? 0,
    gust: o.gust ?? 30 * unitOf(),                      // px/s at 640 × 360; follows the frame
    update(dt) {
      field.time += dt;
      for (let i = 0; i < MAX_PUFFS; i++) if (puffs[i * 7 + 5] > 0) puffs[i * 7 + 5] -= dt;
    },
    sample(x, y, out) { io[0] = x; io[1] = y; evalAt(); out[0] = io[2]; out[1] = io[3]; },
    at(x, y) {
      io[0] = x; io[1] = y; evalAt();
      const n = Math.abs(field.baseX) + Math.abs(field.gust);
      return n > 0 ? Math.min(1.5, Math.max(-1.5, Math.fround(io[2]) / n)) : 0;   // (fround: the value sample() hands a Float32Array)
    },
    puff(x, y, radius, vx, vy, life = 0.4) {
      let slot = 0, least = Infinity;
      for (let i = 0; i < MAX_PUFFS; i++) {
        if (puffs[i * 7 + 5] < least) { least = puffs[i * 7 + 5]; slot = i; }
      }
      const k = slot * 7;
      puffs[k] = x; puffs[k + 1] = y; puffs[k + 2] = radius;
      puffs[k + 3] = vx; puffs[k + 4] = vy; puffs[k + 5] = life; puffs[k + 6] = life;
    },
  };
  return field;
}
