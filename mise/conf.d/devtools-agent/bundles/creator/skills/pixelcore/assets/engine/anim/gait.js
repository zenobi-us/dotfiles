// @ts-check
// Gait helpers: distance-driven cycles (no foot skate) and world-space foot planting.
//
// Two complementary tools:
//
// 1. Distance-driven cycles — a phase that advances with distance travelled ("surveyor wheel"),
//    and a canonical foot path for it. Exact no-slide feet on flat ground for tiny characters:
//
//      phase = stridePhase(phase, movedPx, cycleLen);                 // per tick
//      footCycle(out, legPhase(phase, GAITS.biped, i), stance, halfStride, lift);
//      footX = hipX + facing * out.x;   footY = groundY + out.y;      // out.planted, out.swing
//
// 2. World-space foot planting — feet stay where they were put until the body has moved far
//    enough, then step to a new target found by a ground probe. For creatures with visible legs:
//
//      const g = createGait(6, { table: GAITS.tripod, stepDist: 6, stepTime: 0.1, lift: 3 });
//      gaitSetHome(g, i, dx, dy);                                     // rest offset of each foot from the body
//      gaitPlace(g, bodyX, bodyY, facing, probe);                     // snap all feet (spawn / teleport)
//      gaitUpdate(g, dt, bodyX, bodyY, vx, vy, facing, probe);        // per tick
//      g.x[i], g.y[i]   foot positions · g.stepped   bitmask of feet that landed this tick
//
// probe(x, y) returns the ground y at or below (x, y) or NaN — e.g.
//   (x, y) => tilemap.groundBelow(x, y - 6, 16)
// Typed arrays only, zero allocation per tick, deterministic, Node-import-safe. +y is DOWN.

/**
 * @typedef {(x: number, y: number) => number} GroundProbe
 *
 * @typedef {Object} FootSample
 * @property {number} x        forward offset from the hip, px (+ = ahead)
 * @property {number} y        height offset, px (0 on the ground, negative = lifted)
 * @property {boolean} planted true during stance
 * @property {number} swing    0..1 progress through the swing (0 while planted)
 * @property {number} stanceT  0..1 progress through the stance (0 while swinging)
 */

import { unitOf } from '../core/scale.js';

/**
 * Gait phase tables: phase offset of every leg within one cycle (leg order is the creature's own;
 * the comments give the conventional order).
 * @type {Readonly<Record<string, ReadonlyArray<number>>>}
 */
export const GAITS = Object.freeze({
  /** left, right */
  biped: Object.freeze([0, 0.5]),
  /** hop: both feet together */
  hop: Object.freeze([0, 0]),
  /** quadruped walk: LF, RF, LH, RH — lateral sequence, three feet down */
  walk: Object.freeze([0, 0.5, 0.75, 0.25]),
  /** quadruped trot: diagonal pairs */
  trot: Object.freeze([0, 0.5, 0.5, 0]),
  /** quadruped rotary gallop: LF, RF, LH, RH — fronts then hinds, with a gathered flight phase */
  gallop: Object.freeze([0, 0.1, 0.6, 0.5]),
  /** quadruped bound: fronts together, hinds together */
  bound: Object.freeze([0, 0, 0.5, 0.5]),
  /** hexapod alternating tripod: L1, R1, L2, R2, L3, R3 */
  tripod: Object.freeze([0, 0.5, 0.5, 0, 0, 0.5]),
  /** hexapod wave / ripple (slow, always five feet down) */
  ripple: Object.freeze([0, 0.5, 1 / 3, 5 / 6, 2 / 3, 1 / 6]),
  /** eight legs, alternating tetrapods: L1, R1, L2, R2, L3, R3, L4, R4 */
  tetrapod: Object.freeze([0, 0.5, 0.5, 0, 0, 0.5, 0.5, 0]),
});

/** @returns {FootSample} */
export function createFootSample() { return { x: 0, y: 0, planted: true, swing: 0, stanceT: 0 }; }

/**
 * Advance a 0..1 cycle phase by distance travelled.
 * @param {number} phase @param {number} movedPx distance moved this tick (sign ignored unless `signed`)
 * @param {number} cycleLen px per full cycle (two steps of a biped)
 * @param {boolean} [signed] true = moving backwards runs the cycle backwards
 */
export function stridePhase(phase, movedPx, cycleLen, signed = false) {
  if (!(cycleLen > 0)) return phase;
  let p = phase + (signed ? movedPx : Math.abs(movedPx)) / cycleLen;
  p -= Math.floor(p);
  return p;
}

/**
 * Phase of leg i given the cycle phase and a table.
 * @param {number} phase @param {ReadonlyArray<number>} table @param {number} i
 */
export function legPhase(phase, table, i) {
  const p = phase + table[i % table.length];
  return p - Math.floor(p);
}

/**
 * Cycle length (px) for which a planted foot does not slide: the foot travels 2·halfStride
 * backwards relative to the hip during the stance fraction of the cycle.
 * @param {number} halfStride px from the hip to the foot at touchdown @param {number} stance 0..1
 */
export function noSlideCycle(halfStride, stance) { return (2 * halfStride) / stance; }

/**
 * Canonical foot path for one leg at cycle phase t (0 = touchdown ahead of the hip).
 * Stance: the foot moves from +halfStride to −halfStride linearly (planted in world space when the
 * cycle is distance-driven with noSlideCycle). Swing: eased return with a sine lift whose peak can
 * be skewed late (`kick` > 0 lifts the heel high behind before reaching forward, like a run).
 * @param {FootSample} out
 * @param {number} t 0..1
 * @param {number} stance fraction of the cycle on the ground (0.5 walk … 0.35 sprint)
 * @param {number} halfStride px
 * @param {number} lift px
 * @param {number} [kick] 0..1 extra height in the first half of the swing (default 0)
 * @returns {FootSample} out
 */
export function footCycle(out, t, stance, halfStride, lift, kick = 0) {
  t -= Math.floor(t);
  if (t < stance) {
    const s = t / stance;
    out.x = halfStride * (1 - 2 * s);
    out.y = 0;
    out.planted = true;
    out.swing = 0;
    out.stanceT = s;
  } else {
    const s = (t - stance) / (1 - stance);
    const e = s * s * (3 - 2 * s);
    out.x = halfStride * (2 * e - 1);
    // sine arch plus an early bump: the trailing foot kicks up before it swings through
    out.y = -lift * (Math.sin(Math.PI * s) + kick * Math.sin(Math.PI * Math.min(1, s * 1.6)) * (1 - s));
    out.planted = false;
    out.swing = s;
    out.stanceT = 0;
  }
  return out;
}

/**
 * Vertical body bob of a biped for a cycle phase: two bobs per cycle, lowest just after each
 * contact, highest in flight. Returns −amp..+amp (positive = DOWN, to add to a y coordinate).
 * @param {number} phase @param {number} amp px @param {number} [lag] phase delay of the low point after contact (default 0.08)
 */
export function bipedBob(phase, amp, lag = 0.08) {
  return amp * Math.cos(4 * Math.PI * (phase - lag));
}

/**
 * @typedef {Object} GaitOptions
 * @property {ReadonlyArray<number>} [table]  phase table (default GAITS.biped / tripod / … by leg count)
 * @property {number} [stepDist]   px a foot may drift from its home before it wants to step (default 5; the px defaults here are for
 *                                 640 x 360 and follow the frame, core/scale.js: `unit` overrides)
 * @property {number} [stepTime]   seconds one step takes (default 0.1)
 * @property {number} [lift]       px of arc height (default 2)
 * @property {number} [lookahead]  seconds of body velocity added to the step target (default 0.08)
 * @property {number} [overshoot]  px added along the travel direction (default 1)
 * @property {number} [probeUp]    px above the home point where the ground probe starts (default 6)
 * @property {number} [maxDrop]    px below the home point the probe may find ground (default 8); beyond → dangling
 * @property {number} [group]      phase tolerance for "same group" (default 0.26)
 * @property {number} [panic]      multiple of stepDist at which a foot steps regardless of its group (default 2.2)
 *
 * @typedef {Object} Gait
 * @property {number} n
 * @property {Float32Array} x      current foot positions (world px)
 * @property {Float32Array} y
 * @property {Float32Array} homeX  rest offset of each foot from the body (facing = +1)
 * @property {Float32Array} homeY
 * @property {Float32Array} fromX  step start
 * @property {Float32Array} fromY
 * @property {Float32Array} toX    step target
 * @property {Float32Array} toY
 * @property {Float32Array} t      step progress 0..1 (1 = planted)
 * @property {Uint8Array} grounded 1 = the foot found ground, 0 = dangling at its home
 * @property {Float32Array} phase  per-leg phase offset
 * @property {number} stepped      bitmask of feet that touched down during the last gaitUpdate
 * @property {number} planted      number of feet currently planted
 * @property {number} cycle        0..1 running gait phase (advances while stepping; for bobbing)
 * @property {number} stepDist
 * @property {number} stepTime
 * @property {number} lift
 * @property {number} lookahead
 * @property {number} overshoot
 * @property {number} probeUp
 * @property {number} maxDrop
 * @property {number} group
 * @property {number} panic
 */

/**
 * @param {number} n number of legs
 * @param {GaitOptions} [o]
 * @returns {Gait}
 */
export function createGait(n, o = {}) {
  const UK = /** @type {any} */ (o).unit ?? unitOf();     // px defaults follow the frame (core/scale.js)
  const table = o.table ?? (n === 2 ? GAITS.biped : n === 4 ? GAITS.trot : n === 6 ? GAITS.tripod : n === 8 ? GAITS.tetrapod : GAITS.biped);
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i++) phase[i] = table[i % table.length];
  const f = () => new Float32Array(n);
  /** @type {Gait} */
  const g = {
    n, x: f(), y: f(), homeX: f(), homeY: f(), fromX: f(), fromY: f(), toX: f(), toY: f(), t: f(),
    grounded: new Uint8Array(n), phase,
    stepped: 0, planted: n, cycle: 0,
    stepDist: o.stepDist ?? 5 * UK,
    stepTime: o.stepTime ?? 0.1,
    lift: o.lift ?? Math.max(1, 2 * UK),
    lookahead: o.lookahead ?? 0.08,
    overshoot: o.overshoot ?? 1,
    probeUp: o.probeUp ?? Math.max(1, Math.round(6 * UK)),
    maxDrop: o.maxDrop ?? Math.max(1, Math.round(8 * UK)),
    group: o.group ?? 0.26,
    panic: o.panic ?? 2.2,
  };
  g.t.fill(1);
  return g;
}

/** Set a foot's rest offset from the body, for facing = +1. @param {Gait} g @param {number} i @param {number} dx @param {number} dy */
export function gaitSetHome(g, i, dx, dy) { g.homeX[i] = dx; g.homeY[i] = dy; }

/**
 * Probe the ground under a home point. Writes the result into gx/gy scratch and returns 1 if found.
 * @param {Gait} g @param {number} hx @param {number} hy @param {GroundProbe | null} probe
 */
function ground(g, hx, hy, probe) {
  if (!probe) { PY = hy; return 1; }
  const gy = probe(hx, hy - g.probeUp);
  if (gy !== gy || gy > hy + g.maxDrop) { PY = hy; return 0; }
  PY = gy;
  return 1;
}
let PY = 0;

/**
 * Put every foot on its home target immediately (spawn, teleport).
 * @param {Gait} g @param {number} bx @param {number} by @param {number} facing @param {GroundProbe | null} [probe]
 */
export function gaitPlace(g, bx, by, facing, probe = null) {
  const f = facing < 0 ? -1 : 1;
  for (let i = 0; i < g.n; i++) {
    const hx = bx + g.homeX[i] * f, hy = by + g.homeY[i];
    g.grounded[i] = ground(g, hx, hy, probe);
    g.x[i] = g.fromX[i] = g.toX[i] = hx;
    g.y[i] = g.fromY[i] = g.toY[i] = PY;
    g.t[i] = 1;
  }
  g.stepped = 0; g.planted = g.n;
}

/** Are all feet whose phase differs from leg i's group planted? */
function othersPlanted(g, i) {
  const p = g.phase[i];
  for (let j = 0; j < g.n; j++) {
    if (j === i || g.t[j] >= 1) continue;
    let d = Math.abs(g.phase[j] - p);
    if (d > 0.5) d = 1 - d;
    if (d > g.group) return false;       // a foot of another group is in the air
  }
  return true;
}

/**
 * Advance the gait one tick: planted feet stay put in world space; a foot steps when it has
 * drifted more than stepDist from its home (and no foot of another phase group is in the air),
 * landing on the probed ground ahead of its home by velocity·lookahead (+ overshoot).
 * @param {Gait} g @param {number} dt
 * @param {number} bx body x @param {number} by body y (the homes are offsets from this point)
 * @param {number} vx body velocity px/s @param {number} vy
 * @param {number} facing −1 / +1 (mirrors homeX)
 * @param {GroundProbe | null} [probe]
 */
export function gaitUpdate(g, dt, bx, by, vx, vy, facing, probe = null) {
  const f = facing < 0 ? -1 : 1;
  const sp = Math.sqrt(vx * vx + vy * vy);
  const ux = sp > 1e-3 ? vx / sp : 0, uy = sp > 1e-3 ? vy / sp : 0;
  let stepped = 0, planted = 0, stepping = 0;
  for (let i = 0; i < g.n; i++) {
    const hx = bx + g.homeX[i] * f, hy = by + g.homeY[i];
    if (g.t[i] >= 1) {
      const dx = g.x[i] - hx, dy = g.y[i] - hy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const want = d > g.stepDist || !g.grounded[i];
      if (want && (d > g.stepDist * g.panic || othersPlanted(g, i))) {
        const tx = hx + vx * g.lookahead + ux * g.overshoot;
        const ty = hy + vy * g.lookahead + uy * g.overshoot;
        const ok = ground(g, tx, ty, probe);
        if (ok || d > g.stepDist) {
          g.fromX[i] = g.x[i]; g.fromY[i] = g.y[i];
          g.toX[i] = tx; g.toY[i] = PY;
          g.grounded[i] = ok;
          g.t[i] = 0;
        }
      }
    }
    if (g.t[i] < 1) {
      stepping++;
      g.t[i] += dt / g.stepTime;
      if (g.t[i] >= 1) {
        g.t[i] = 1;
        g.x[i] = g.toX[i]; g.y[i] = g.toY[i];
        if (g.grounded[i]) stepped |= 1 << i;
      } else {
        const s = g.t[i], e = s * s * (3 - 2 * s);
        g.x[i] = g.fromX[i] + (g.toX[i] - g.fromX[i]) * e;
        g.y[i] = g.fromY[i] + (g.toY[i] - g.fromY[i]) * e - g.lift * Math.sin(Math.PI * s);
      }
    }
    if (g.t[i] >= 1) planted++;
  }
  g.stepped = stepped;
  g.planted = planted;
  if (stepping > 0) { g.cycle += dt / (g.stepTime * 2); g.cycle -= Math.floor(g.cycle); }
}

/**
 * Mean position of the planted feet (body height / pitch targets). Writes out[0] = x, out[1] = y,
 * out[2] = slope dy/dx of a least-squares line through them (0 when fewer than two feet).
 * @param {Gait} g @param {Float32Array} out length >= 3
 * @returns {number} number of planted, grounded feet used
 */
export function gaitSupport(g, out) {
  let sx = 0, sy = 0, k = 0;
  for (let i = 0; i < g.n; i++) if (g.t[i] >= 1 && g.grounded[i]) { sx += g.x[i]; sy += g.y[i]; k++; }
  if (k === 0) { out[0] = 0; out[1] = 0; out[2] = 0; return 0; }
  const mx = sx / k, my = sy / k;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < g.n; i++) if (g.t[i] >= 1 && g.grounded[i]) {
    const dx = g.x[i] - mx; sxx += dx * dx; sxy += dx * (g.y[i] - my);
  }
  out[0] = mx; out[1] = my; out[2] = sxx > 1e-3 ? sxy / sxx : 0;
  return k;
}

// =====================================================================================================
// one cycle for any number of limbs
// =====================================================================================================

/**
 * A CYCLE for any number of limbs (legs, wings, fins, oars, cilia, the lobes of a bell): one phase, an offset per
 * limb, advanced by DISTANCE (feet that do not slide), by TIME (a flap, a pulse, treading), or both.
 *   const C = createCycle(6, { pattern: 'alternate', halfStride: 5, stance: 0.6, lift: 3 });   // six legs, tripods
 *   cycleStep(C, vx * dt, dt);  for (i…) { cycleLimb(C, i, FOOT); … FOOT.x (px ahead of the hip), FOOT.y (lift, − = up), FOOT.planted }
 *   const W = createCycle(2, { pattern: 'sync', rate: 3 });       // two wings together, 3 beats a second
 *   cycleStep(W, 0, dt);  const sweep = cycleWave(W, 0);          // −1..1
 * `pattern`: 'alternate' (each limb half a cycle from its neighbours across and along the body: 2 legs walk, 4 trot,
 * 6 are tripods, 8 tetrapods), 'wave' (a wave runs down the limbs: `waves` of it over their length, `sides` limbs
 * abreast, `across` the offset between the sides, 0.5 = left and right alternate), 'sync' (all together), a GAITS
 * name, or the offsets themselves. `stride`: px travelled per cycle (default: the no-slide length 2 x halfStride /
 * stance); `rate`: cycles per second added on top (0); `stance`: share of the cycle a limb is planted (0.5);
 * `halfStride`, `lift`: px (defaults 4 and 2 at 640 x 360, following the frame; yours: scale them with the body); `kick` as footCycle; `signed`: going backwards runs
 * the cycle backwards.
 * @param {number} n limbs
 * @param {{ pattern?: string | ArrayLike<number>, stride?: number, rate?: number, stance?: number, halfStride?: number,
 *   lift?: number, kick?: number, waves?: number, sides?: number, across?: number, signed?: boolean }} [o]
 */
export function createCycle(n, o = {}) {
  n = Math.max(1, n | 0);
  const UK = /** @type {any} */ (o).unit ?? unitOf();     // px defaults follow the frame (core/scale.js)
  const offsets = new Float32Array(n), pat = o.pattern ?? 'alternate', stance = o.stance ?? 0.5, halfStride = o.halfStride ?? 4 * UK;
  const table = typeof pat !== 'string' ? pat : GAITS[pat] ?? null;
  if (table) for (let i = 0; i < n; i++) offsets[i] = table[i % table.length];
  else if (pat === 'alternate') for (let i = 0; i < n; i++) offsets[i] = ((i & 1) ^ ((i >> 1) & 1)) * 0.5;
  else if (pat === 'wave') {
    const sides = Math.max(1, Math.round(o.sides ?? 1)), rows = Math.ceil(n / sides), waves = o.waves ?? 1, across = o.across ?? 0.5;
    for (let i = 0; i < n; i++) { const p = (Math.floor(i / sides) / rows) * waves + (i % sides) * across; offsets[i] = p - Math.floor(p); }
  } else if (pat !== 'sync') throw new Error(`createCycle: no pattern "${pat}" (have: alternate, wave, sync, ${Object.keys(GAITS).join(', ')}, or an array of offsets)`);
  return { n, phase: 0, offsets, stance, halfStride, lift: o.lift ?? Math.max(1, 2 * UK), kick: o.kick ?? 0,
    stride: o.stride ?? (o.rate && o.halfStride === undefined ? 0 : noSlideCycle(halfStride, stance)), rate: o.rate ?? 0, signed: !!o.signed };
}

/**
 * Advance a cycle: by the px travelled this tick (over its stride) and by time (its rate). Returns the phase.
 * @param {ReturnType<typeof createCycle>} C @param {number} movedPx @param {number} [dt]
 */
export function cycleStep(C, movedPx, dt = 0) {
  let p = C.phase + (C.stride > 0 ? (C.signed ? movedPx : Math.abs(movedPx)) / C.stride : 0) + C.rate * dt;
  p -= Math.floor(p);
  C.phase = p;
  return p;
}

/**
 * Limb i of a cycle as a foot path (footCycle): out.x px ahead of its root, out.y lift (− = up), out.planted,
 * out.swing 0..1. For a wing or a fin read out.x / C.halfStride as the sweep, or use cycleWave.
 * @param {ReturnType<typeof createCycle>} C @param {number} i @param {FootSample} out
 */
export function cycleLimb(C, i, out) { return footCycle(out, C.phase + C.offsets[i % C.n], C.stance, C.halfStride, C.lift, C.kick); }

/** Limb i of a cycle as a plain swing −1..1 (a flap, a fin stroke, a pulse). @param {ReturnType<typeof createCycle>} C @param {number} i */
export function cycleWave(C, i) { return Math.sin(2 * Math.PI * (C.phase + C.offsets[i % C.n])); }

/** Limbs planted now (a body's support: bob it, lean it). @param {ReturnType<typeof createCycle>} C */
export function cycleDown(C) {
  let d = 0;
  for (let i = 0; i < C.n; i++) { const p = C.phase + C.offsets[i]; if (p - Math.floor(p) < C.stance) d++; }
  return d;
}
