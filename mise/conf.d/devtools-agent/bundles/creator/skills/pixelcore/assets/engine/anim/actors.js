// @ts-check
// Actors in scenes: closed-form walk cycles, actors that enter and leave a seamless loop, crowds, actors on parallax
// layers, small looping life. Everything here is a PURE FUNCTION of time or phase (no state), so it works the same in
// a game tick, a film replayed from t = 0 and a seamless loop (t and t + T give identical output).
//
//   WALK   createWalk({ legs, table, halfStride, stance, lift, bob }) + walkAt(W, phase)
//          every foot (forward offset, height, planted) and the body bob for a stride phase 0..1. Phase from distance
//          (stridePhase) in a game, from a loop path below in a film: the feet never slide either way.
//   PATH   loopPath(out, t, T, o)   an actor that crosses the frame (or walks a stretch and back) a whole number of
//          times per loop, hidden off frame or behind an occluder for the rest: position, facing, stride phase with
//          WHOLE cycles per crossing (so a loop seam lands on the same foot), and the half stride that keeps feet planted.
//   CROWD  crowdMember(out, i, seed, o)   per-member variation (laps per loop, phase, size, variant, lane) from a hash:
//          speeds differ but every member still loops.
//   LAYER  layerToWorldX / layerToWorldY   draw a per-frame actor that LIVES on a parallax layer (a cart on a far road,
//          a light on a far bridge) at the right world position for this frame's camera.
//   LIFE   loopBlink, loopBump, loopSway   blinks, hops, pecks, nods, twitches, breaths as whole-cycle functions of t.
//
// Deterministic, allocation-free, Node-import-safe.

import { footCycle, createFootSample, legPhase, bipedBob, GAITS } from './gait.js';
import { unitOf } from '../core/scale.js';

const TAU = Math.PI * 2;
const frac = (/** @type {number} */ v) => v - Math.floor(v);

// =====================================================================================================
// closed-form walk
// =====================================================================================================

/**
 * @typedef {Object} Walk
 * @property {number} legs
 * @property {ReadonlyArray<number>} table   phase offset per leg (GAITS.*)
 * @property {number} halfStride @property {number} stance @property {number} lift @property {number} bob @property {number} kick
 * @property {Float64Array} u      foot forward offset from the hip / body centre (px, + = ahead)
 * @property {Float64Array} v      foot height (px, + = UP, 0 on the ground)
 * @property {Uint8Array} planted  1 while the foot is on the ground
 * @property {Float64Array} swing  0..1 through the swing (0 while planted)
 * @property {number} body         body bob for this phase, px, + = UP (lowest just after each contact)
 * @property {number} cycleLen     px of travel per cycle at which planted feet do not slide (2·halfStride / stance)
 */

/**
 * @param {{ legs?: number, table?: ReadonlyArray<number>, halfStride?: number, stance?: number, lift?: number, bob?: number, kick?: number }} [o]
 *   legs 2, table GAITS.biped (4 legs: GAITS.walk), halfStride 3 px, stance 0.6 (run 0.35–0.5), lift 2 px, bob 1 px
 *   (the px at 640 × 360: they follow the frame, core/scale.js; lift and bob never under 1 px; `unit` overrides)
 * @returns {Walk}
 */
export function createWalk(o = {}) {
  const legs = o.legs ?? 2;
  const table = o.table ?? (legs === 2 ? GAITS.biped : legs === 4 ? GAITS.walk : GAITS.tripod);
  const UK = /** @type {any} */ (o).unit ?? unitOf();     // the px defaults follow the frame (core/scale.js)
  const halfStride = o.halfStride ?? 3 * UK, stance = o.stance ?? 0.6;
  return {
    legs, table, halfStride, stance, lift: o.lift ?? Math.max(1, 2 * UK), bob: o.bob ?? Math.max(1, UK), kick: o.kick ?? 0,
    u: new Float64Array(legs), v: new Float64Array(legs), planted: new Uint8Array(legs), swing: new Float64Array(legs),
    body: 0, cycleLen: (2 * halfStride) / stance,
  };
}

const FS = createFootSample();

/**
 * Fill W for a stride phase (0..1, any real number is wrapped). Pure: the same phase always gives the same pose.
 * @param {Walk} W @param {number} phase
 * @returns {Walk}
 */
export function walkAt(W, phase) {
  for (let i = 0; i < W.legs; i++) {
    footCycle(FS, legPhase(phase, W.table, i), W.stance, W.halfStride, W.lift, W.kick);
    W.u[i] = FS.x; W.v[i] = -FS.y; W.planted[i] = FS.planted ? 1 : 0; W.swing[i] = FS.swing;
  }
  // two bobs per cycle for a biped / trot, lowest ~0.08 after a contact (bipedBob is + = down)
  W.body = -bipedBob(phase, W.bob * 0.5) - W.bob * 0.5;
  return W;
}

// =====================================================================================================
// actors that enter and leave a seamless loop
// =====================================================================================================

/**
 * @typedef {Object} LoopPathState
 * @property {number} x        world / layer x of the actor's root this frame
 * @property {number} dir      facing: +1 toward x1 (in screen terms: the sign of x1 − x0), −1 back (pingpong)
 * @property {number} turn     signed facing width for a pose frame (createFigure / poseAffine `turn`): ±1, narrowing
 *                             to ±0.34 over ~3 ticks either side of a pingpong turn
 * @property {number} u        0..1 progress along the stretch (0 = at x0)
 * @property {number} phase    stride phase 0..1 with a WHOLE number of cycles per crossing
 * @property {number} speed    px/s while walking (0 while waiting)
 * @property {number} halfStride  half stride that keeps feet planted for `stance` at this cycle length
 * @property {number} cycleLen px per stride cycle actually used (the stretch / a whole number)
 * @property {boolean} moving  false while the actor waits (at an end, off frame or behind an occluder)
 * @property {number} still    seconds to the nearest walk (0 while walking): ease a stand pose in with min(1, still / 0.3)
 * @property {number} lap      which lap of the loop (0..laps−1)
 * @property {number} k        0..1 position inside the lap
 */

/** @returns {LoopPathState} */
export const createLoopPath = () => ({ x: 0, dir: 1, turn: 1, still: 0, u: 0, phase: 0, speed: 0, halfStride: 0, cycleLen: 0, moving: false, lap: 0, k: 0 });

/**
 * Closed-form path of an actor inside a seamless loop of T seconds.
 *
 * One lap = wait at x0 (`wait0` of the lap) → walk x0 → x1 (`walk`) → wait at x1 (`wait1`) → (pingpong: walk back
 * x1 → x0 in the same share, then wait the rest). `laps` whole laps per loop. Put x0 / x1 OFF FRAME (or behind an
 * occluder) for an actor that enters and leaves; inside the frame for one that paces. The stride phase makes
 * round(|x1 − x0| / cycleLen) whole cycles per crossing, so the loop seam always meets the same foot pose.
 *
 * @param {LoopPathState} out
 * @param {number} t seconds @param {number} T loop length
 * @param {{ x0: number, x1: number, laps?: number, phase?: number, walk?: number, wait0?: number, pingpong?: boolean,
 *   cycleLen?: number, stance?: number, ease?: number, turnRate?: number }} o
 *   laps 1 · phase 0 (in laps) · walk share 0.8 (pingpong: per crossing 0.4) · wait0 0 · cycleLen 16 px at 640 × 360, following the frame (pick from
 *   your figure: ≈ 0.6 × its height for a walk at stance 0.62, characters.md §5) · stance 0.6 · ease 0..1 (accelerate / settle at each end;
 *   0 = constant speed, feet stay exact; 0.15 = a short start / stop) · turnRate 0.22 of the width per tick (a figure:
 *   ~7 ticks per turn; a heavy creature 0.08–0.1: 14–16 ticks)
 * @returns {LoopPathState}
 */
export function loopPath(out, t, T, o) {
  const laps = Math.max(1, Math.round(o.laps ?? 1));
  const pp = !!o.pingpong;
  const walk = Math.min(pp ? 0.5 : 1, Math.max(0.01, o.walk ?? (pp ? 0.4 : 0.8)));
  const wait0 = Math.max(0, Math.min(1 - walk * (pp ? 2 : 1), o.wait0 ?? 0));
  const D = o.x1 - o.x0, dist = Math.abs(D);
  const nCyc = Math.max(1, Math.round(dist / Math.max(1, o.cycleLen ?? 16 * unitOf())));
  const stance = o.stance ?? 0.6, ease = Math.max(0, Math.min(0.45, o.ease ?? 0));
  const g = frac((T > 0 ? (t * laps) / T : 0) + (o.phase ?? 0));
  const lapLen = T / laps;
  out.lap = Math.floor(frac(T > 0 ? t / T : 0) * laps + (o.phase ?? 0)) % laps;
  out.k = g;
  out.cycleLen = dist / nCyc;
  out.halfStride = (out.cycleLen * stance) / 2;
  // where in the lap: one-way = wait · walk out · wait; pingpong = wait · out · wait · back · wait
  let s = 0, face = 1, moving = false;
  const a0 = wait0, a1 = wait0 + walk;
  const wait1 = pp ? Math.max(0, (1 - a1 - walk) * 0.5) : 0;   // pingpong: the rest of the lap, half at each end
  const c1 = a1 + wait1, c2 = c1 + walk;
  if (g < a0) { s = 0; face = pp ? -1 : 1; }
  else if (g < a1) { s = (g - a0) / walk; moving = true; }
  else if (!pp || g < c1) { s = 1; }
  else if (g < c2) { s = 1 - (g - c1) / walk; face = -1; moving = true; }
  else { s = 0; face = -1; }
  // a turn narrows through a front view: 0.22 of the width per tick down to 0.34, flip, reopen (~7 ticks, like
  // turnFacing), centred on the start of each walk
  let w = 1;
  if (pp) {
    const d0 = Math.min(Math.abs(g - a0), 1 - Math.abs(g - a0)), d1 = Math.abs(g - c1);
    const ticks = Math.floor(Math.min(d0, d1) * lapLen * 60);
    w = Math.min(1, 0.34 + (o.turnRate ?? 0.22) * ticks);
  }
  // eased position (keeps whole cycles: the stride follows the eased distance, not the time)
  const e = ease > 0 ? easeEnds(s, ease) : s;
  out.u = e;
  out.x = o.x0 + D * e;
  out.dir = (D >= 0 ? 1 : -1) * face;
  out.turn = out.dir * w;
  out.moving = moving;
  out.speed = moving ? (dist / (walk * lapLen)) * (ease > 0 ? easeSlope(s, ease) : 1) : 0;
  // stride: whole cycles over the crossing, advancing with the distance walked (on the way back too: no moonwalk)
  out.phase = frac(face * e * nCyc);
  // how long since the actor stopped / until it starts (s): blend a walk into a stand and back without a pop
  out.still = moving ? 0 : Math.min(g < a0 ? a0 - g : g < c1 && g >= a1 ? Math.min(g - a1, c1 - g) : Math.min(g - (pp ? c2 : a1), 1 - g + a0), 1) * lapLen;
  return out;
}

/** smooth start / stop over `a` of the span at each end, linear between (continuous slope) @param {number} s @param {number} a */
function easeEnds(s, a) {
  // piecewise: quadratic ease-in over [0,a], linear, quadratic ease-out over [1−a,1]; normalised so e(1) = 1
  const v = 1 / (1 - a);                       // slope of the linear middle
  if (s < a) return (v * s * s) / (2 * a);
  if (s > 1 - a) { const r = 1 - s; return 1 - (v * r * r) / (2 * a); }
  return v * (s - a / 2);
}
/** @param {number} s @param {number} a */
function easeSlope(s, a) {
  const v = 1 / (1 - a);
  if (s < a) return (v * s) / a;
  if (s > 1 - a) return (v * (1 - s)) / a;
  return v;
}

// =====================================================================================================
// crowds
// =====================================================================================================

/** integer hash → [0, 1) @param {number} i @param {number} k @param {number} seed */
function h01(i, k, seed) {
  let x = (Math.imul(i | 0, 0x9e3779b1) ^ Math.imul((k | 0) + 0x632be5ab, 0x85ebca6b) ^ Math.imul(seed | 0, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0; x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/**
 * @typedef {Object} CrowdMember
 * @property {number} laps     whole laps per loop (speed variety that still loops)
 * @property {number} phase    0..1 lap offset (golden-ratio spread: members never bunch)
 * @property {number} scale    height factor, 1 ± `size`
 * @property {number} variant  integer 0..variants−1 (which ramp / hat / prop)
 * @property {number} lane     integer 0..lanes−1 (depth row: pick y, z, scale from it)
 * @property {number} dir      +1 / −1 (half the crowd walks the other way)
 * @property {number} r        a free 0..1 random for anything else (stride, idle period, accessory)
 */

/** @returns {CrowdMember} */
export const createCrowdMember = () => ({ laps: 1, phase: 0, scale: 1, variant: 0, lane: 0, dir: 1, r: 0 });

/**
 * Deterministic variation of crowd member i. Same (i, seed) → same member.
 * @param {CrowdMember} out @param {number} i @param {number} seed
 * @param {{ laps?: [number, number], size?: number, variants?: number, lanes?: number, twoWay?: boolean }} [o]
 *   laps [1, 2] inclusive · size 0.08 · variants 3 · lanes 2 · twoWay true
 * @returns {CrowdMember}
 */
export function crowdMember(out, i, seed, o = {}) {
  const lo = o.laps ? o.laps[0] : 1, hi = o.laps ? o.laps[1] : 2;
  out.laps = lo + Math.floor(h01(i, 1, seed) * (hi - lo + 1));
  out.phase = frac(i * 0.6180339887 + h01(i, 2, seed) * 0.2);
  out.scale = 1 + (o.size ?? 0.08) * (h01(i, 3, seed) * 2 - 1);
  out.variant = Math.floor(h01(i, 4, seed) * (o.variants ?? 3));
  out.lane = Math.floor(h01(i, 5, seed) * (o.lanes ?? 2));
  out.dir = (o.twoWay ?? true) && h01(i, 6, seed) < 0.5 ? -1 : 1;
  out.r = h01(i, 7, seed);
  return out;
}

// =====================================================================================================
// actors on parallax layers
// =====================================================================================================

/**
 * World x at which a per-frame primitive lands on layer px `lx` of a layer with parallax p, for this frame's camera
 * (`r.camera.x` inside render). The renderer draws layer px i at view px i − floor(cam·p) and a world px X at
 * X − floor(cam); this solves for X. Draw it at the layer's z (fog and light match the layer).
 * @param {number} lx layer px @param {number} p parallax (x) @param {number} camX camera x (float is fine) @param {number} [layerX] the layer's own x offset (default 0)
 */
export const layerToWorldX = (lx, p, camX, layerX = 0) => lx + layerX - Math.floor(camX * p) + Math.floor(camX);
/** Same for y. @param {number} ly @param {number} p @param {number} camY @param {number} [layerY] */
export const layerToWorldY = (ly, p, camY, layerY = 0) => ly + layerY - Math.floor(camY * p) + Math.floor(camY);

// =====================================================================================================
// small looping life
// =====================================================================================================

/**
 * Blinks that repeat every loop: `n` blinks per loop at hashed (stable) times, each `dur` seconds long. Returns 1 while
 * the eye is shut. Use a different seed per creature.
 * @param {number} t @param {number} T @param {number} seed @param {number} [n] @param {number} [dur]
 */
export function loopBlink(t, T, seed, n = 2, dur = 0.1) {
  if (!(T > 0)) return 0;
  const k = n < 1 ? 1 : Math.round(n), slot = T / k;
  const tt = t - Math.floor(t / T) * T, i = Math.floor(tt / slot);
  const at = (0.15 + 0.7 * h01(i, 11, seed)) * slot;            // somewhere in the middle of its slot
  const dt = tt - i * slot - at;
  return dt >= 0 && dt < dur ? 1 : 0;
}

/**
 * A smooth bump (0 → 1 → 0) `n` times per loop, `width` (0..1 of each cycle) wide, starting at `phase` (cycles):
 * hop heights, pecks, nods, tail flicks, ear twitches. Sharpen it for snappy motion (`Math.pow(b, 0.5)`).
 * @param {number} t @param {number} T @param {number} [n] @param {number} [phase] @param {number} [width]
 */
export function loopBump(t, T, n = 1, phase = 0, width = 0.15) {
  if (!(T > 0) || width <= 0) return 0;
  const c = frac((Math.round(n) * t) / T - phase);
  return c < width ? Math.sin((Math.PI * c) / width) : 0;
}

/**
 * A breathing / idle sway in whole cycles per loop: −1..1 with a slow and a faint fast part, so two idle motions
 * with different `n` never sit still together for long.
 * @param {number} t @param {number} T @param {number} n @param {number} [phase]
 */
export function loopSway(t, T, n, phase = 0) {
  if (!(T > 0)) return 0;
  const u = t / T;
  return 0.8 * Math.sin(TAU * (Math.round(n) * u + phase)) + 0.2 * Math.sin(TAU * (Math.round(n) * 3 * u + phase * 1.7));
}
