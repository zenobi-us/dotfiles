// @ts-check
// Game states for a biped, the state machine for any body, a cloth tail on a joint, and the one-call hero.
//
// A game hero drawn with one walk frame for every state is the weakest thing in the frame. createStates(R) turns a
// controller's anim record (createPlatformer's hero.anim, or anything with { grounded, vx, vy, facing, state?, y? })
// into real poses on a createBiped, with blended transitions:
//
//   idle        feet under the hips, arms hang, breath, blink
//   run         a run cycle driven by distance: a flight phase, the heel kicked up behind, bent arms that pump, lean
//   anticipate  the first ticks of a jump: a crouch drawn ON the launch floor (S.dy keeps the root there; over the
//               next `release` ticks S.dy eases to 0, so the drawn root catches the physics up instead of jumping)
//   rise        stretched, the near knee driven up, the far leg trailing, the near arm thrown up
//   apex        both legs tucked, arms spread, the body curled forward
//   fall        legs reaching down with pointed toes, arms lifted by the air
//   land        a squash (crouch + sy) scaled by the fall speed, arms out, then a recovery
//   climb       the BACK to the camera (pose.yaw eases to the back view), hands alternating above the head, feet
//               alternating on the rungs, driven by the distance climbed
//
//   const hero = createHero({ H: 30, skin: SKIN, top: COAT, legs: CLOTH, hair: HAIR, outline: INK, face: true,
//     name: 'hero', cloth: { joint: 'neck', color: 0xe07020, against: 0xf0e6d0 } });   // a scarf that stands off the sky
//   hero.reset(ctl.anim.x, ctl.anim.y);
//   // each fixed tick, after ctl.update(dt, input):   hero.update(dt, ctl.anim);
//   // in render:                                       hero.draw(r);
//
// ANY BODY, the same call: a rig + a plan (the poses of that body for the general machine, createBodyStates below):
//   const Q = createQuadruped({ L: 22, coat: COAT, outline: INK });
//   const hero = createHero({ rig: Q, plan: quadrupedPlan(Q) });          // anim/bodyplan.js: walk into a bounding run,
//   hero.act('shake', 0.5);                                              // jump, land, slide, wall cling, climb, swim, sit
// createHero({ …biped options, machine: 'body' }) runs the biped on that machine too (bipedPlan: + slide, wall, swim
// and hero.act()); without it the biped runs on createStates.
//
// The parts on their own: createStates(R, o) (S.update(dt, anim) writes R.pose; S.pose('apex', 0) sets one pose for a
// sheet or a clip), createClothTail(o) (a verlet ribbon: scarf, cape, coat tail, sash end, anchored to a joint with
// tail.follow(R, x, y, dt, vx, vy)), contrastRamp(color, against) (a ramp pushed away from the colour behind it).
// Check the result with readable.js: figureCheckLit(img, box, { role: 'hero' }) (face), ribbonCheckLit (the cloth
// against what is behind it), occlusionOverClip (frames hidden behind nearer layers).
//
// Deterministic (no clock, no random numbers: ticks and distance only), allocation-free in update / draw (typed
// scratch), Node-import-safe.

import { unitOf } from '../core/scale.js';
import { createBiped } from './body.js';
import { createChain, chainReset, chainVerletStep, chainShift } from './chain.js';
import { ribbonDraw } from './cloth.js';
import { footCycle, createFootSample, stridePhase } from './gait.js';
import { createTurn, turnFacing } from './rig.js';
import { colorDistance } from './readable.js';
import { liveStyle } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';

const TAU = Math.PI * 2;

/** the pose states createStates reports in S.state and takes in S.pose(name, k) */
export const POSE_STATES = Object.freeze(['idle', 'run', 'anticipate', 'rise', 'apex', 'fall', 'land', 'climb']);
const IDLE = 0, RUN = 1, ANT = 2, RISE = 3, APEX = 4, FALL = 5, LAND = 6, CLIMB = 7;
// blend groups: a transition restarts when the group changes (rise / apex / fall are one continuous air pose)
const G_OF = new Uint8Array([0, 1, 2, 3, 3, 3, 4, 5]);
const G_AIR = 3;

// pose vector: feet (near u, v, far u, v), hands (near u, v, far u, v), crouch, bow, lean, sy, bob, nod, toe, view
const FNU = 0, FNV = 1, FFU = 2, FFV = 3, HNU = 4, HNV = 5, HFU = 6, HFV = 7, CROUCH = 8, BOW = 9, LEAN = 10, SY = 11,
  BOB = 12, NOD = 13, TOE = 14, VIEW = 15, NP = 16;

/**
 * @typedef {Object} StateInput   what S.update reads: createPlatformer's hero.anim fits as it is
 * @property {boolean} grounded
 * @property {number} vx @property {number} vy   px/s (+y down)
 * @property {number} facing                     −1 | 1
 * @property {string} [state]                    'climb' turns the back to the camera; 'slide' holds a crouch
 * @property {number} [y]                        feet y: with it, the anticipation is drawn on the launch floor (S.dy)
 */

/**
 * @typedef {Object} StatesOptions
 * @property {number} [runSpeed]     px/s at which the run stride is full (default 100; slower = a shorter, lower stride)
 * @property {number} [moveMin]      px/s under which the figure idles (default 8)
 * @property {number} [half]         run half stride / H (default 0.26)      @property {number} [stance]  share of the run cycle on
 *                                   the ground (default 0.4: a flight phase)
 * @property {number} [lift]         foot lift in the run / H (default 0.2)  @property {number} [kick]    heel kick 0..1 (default 0.7)
 * @property {number} [anticipate]   ticks of crouch at the start of a jump (default 3; 0 = none)
 * @property {number} [release]      ticks S.dy takes to ease back to 0 after the crouch (default anticipate + 1; 0 = at once)
 * @property {number} [land]         ticks of landing squash (default 9)
 * @property {number} [hardVy]       fall speed px/s that gives the deepest squash (default 420)
 * @property {number} [apex]         |vy| px/s under which the apex pose is full (default 90)
 * @property {number} [climbStep]    px climbed per hand-over-hand cycle (default 0.5 H)
 * @property {number} [blend]        ticks a transition takes (default 4; the squash and the crouch snap in 1)
 * @property {number} [breath]       idle breath period, seconds (default 3.2)
 * @property {number} [blinkEvery]   ticks between blinks (default 211; 0 = never)
 * @property {number} [squash]       depth of the landing squash 0..1.5 (default 1)
 */

/**
 * Game states on a createBiped: reads a controller's anim record each tick and writes R.pose (legs 'free', feet and
 * hand targets, crouch, bow, lean, squash, view). Call R.build() after it (createHero does both).
 * @param {ReturnType<typeof createBiped>} R
 * @param {StatesOptions} [o]
 */
export function createStates(R, o = {}) {
  const H = R.H, D = R.dims, la = D.la;
  const runSpeed = o.runSpeed ?? 100 * unitOf(), moveMin = o.moveMin ?? 8 * unitOf();   // px/s defaults follow the frame (core/scale.js)
  const halfK = o.half ?? 0.26, stance = o.stance ?? 0.4, liftK = o.lift ?? 0.2, kick = o.kick ?? 0.7;
  const ANT_T = Math.max(0, Math.round(o.anticipate ?? 3)), LAND_T = Math.max(1, Math.round(o.land ?? 9));
  const REL_T = Math.max(0, Math.round(o.release ?? ANT_T + 1));
  const hardVy = o.hardVy ?? 420, apexV = o.apex ?? 90, climbStep = o.climbStep ?? H * 0.5;
  const BLEND = Math.max(1, Math.round(o.blend ?? 4)), breathT = o.breath ?? 3.2, blinkEvery = o.blinkEvery ?? 211;
  const squash = o.squash ?? 1;

  const T = new Float64Array(NP), C = new Float64Array(NP), F = new Float64Array(NP), A2 = new Float64Array(NP);
  // mutable floats live in a typed array (doubles in closure variables are boxed on every write)
  const V = new Float64Array(10);
  const PHASE = 0, CPHASE = 1, TIME = 2, PEAK = 3, LANDK = 4, LAUNCH = 5, LASTY = 6, SPEEDK = 7, DY = 8, AIRK = 9;
  const N = new Int32Array(10);
  const STATE = 0, GROUP = 1, TICKS = 2, ANTN = 3, LANDN = 4, TICK = 5, LANDD = 6, MOVE = 7, MOVING = 8, RELN = 9;   // LANDD: ticks this landing lasts; RELN: ticks of dy release left
  const FS = createFootSample(), TS = createTurn(1);
  let wasGrounded = true;

  /** phase k and strength amt of the pose poseInto fills (a typed slot: a float handed to a call that is not inlined is a heap number) */
  const PK = new Float64Array([0, 1]);
  /** fill `out` with the pose of a state at phase PK[0] (0..1: run / climb cycle, land progress; unused for the others), strength PK[1] */
  function poseInto(/** @type {Float64Array} */ out, /** @type {number} */ st) {
    const shV = D.shV, sn = D.shNear, sf = D.shFar, k = PK[0], amt = PK[1];
    out[CROUCH] = 0; out[BOW] = 0; out[LEAN] = 0; out[SY] = 1; out[BOB] = 0; out[NOD] = 0; out[TOE] = 0; out[VIEW] = 0;
    // defaults: feet under the hips, arms hanging
    out[FNU] = 0.065 * H; out[FNV] = 0; out[FFU] = -0.065 * H; out[FFV] = 0;
    out[HNU] = sn + Math.sin(0.12) * la * 1.9; out[HNV] = shV - Math.cos(0.12) * la * 1.9;
    out[HFU] = sf + Math.sin(-0.08) * la * 1.9; out[HFV] = shV - Math.cos(-0.08) * la * 1.9;
    if (st === RUN) {
      const half = halfK * H * amt, lift = liftK * H * (0.5 + 0.5 * amt);
      footCycle(FS, k, stance, half, lift, kick); out[FNU] = FS.x + 0.02 * H; out[FNV] = -FS.y;
      footCycle(FS, k + 0.5, stance, half, lift, kick); out[FFU] = FS.x - 0.02 * H; out[FFV] = -FS.y;
      // bent arms pump against the legs: the fist comes up in front of the chest, the elbow goes back
      const a0 = 0.3 + 0.95 * amt * Math.cos(TAU * k + Math.PI), a1 = 0.3 + 0.95 * amt * Math.cos(TAU * k), r = la * 1.45;
      out[HNU] = sn + Math.sin(a0) * r; out[HNV] = shV - Math.cos(a0) * r;
      out[HFU] = sf + Math.sin(a1) * r; out[HFV] = shV - Math.cos(a1) * r;
      out[BOW] = 0.17 * amt; out[LEAN] = 0.05 * amt; out[CROUCH] = 0.03 * H * amt;
      out[BOB] = -Math.max(1, 0.04 * H) * amt * Math.cos(2 * TAU * (k - 0.08));   // lowest just after a contact, highest in flight
      out[TOE] = 0.25;
    } else if (st === ANT) {
      out[CROUCH] = 0.17 * H; out[SY] = 0.9; out[BOW] = 0.34; out[NOD] = 0.1;
      out[FNU] = 0.09 * H; out[FFU] = -0.08 * H;
      out[HNU] = sn - 0.2 * H; out[HNV] = shV - 0.2 * H; out[HFU] = sf - 0.16 * H; out[HFV] = shV - 0.17 * H;
    } else if (st === RISE) {
      out[SY] = 1.05; out[BOW] = -0.04; out[TOE] = 1;
      out[FNU] = 0.15 * H; out[FNV] = 0.23 * H; out[FFU] = -0.2 * H; out[FFV] = 0.11 * H;
      out[HNU] = sn + 0.17 * H; out[HNV] = shV + 0.2 * H; out[HFU] = sf - 0.18 * H; out[HFV] = shV - 0.14 * H;
    } else if (st === APEX) {
      out[BOW] = 0.14; out[NOD] = 0.08; out[TOE] = 0.6; out[CROUCH] = -0.02 * H;
      out[FNU] = 0.13 * H; out[FNV] = 0.25 * H; out[FFU] = -0.05 * H; out[FFV] = 0.2 * H;
      out[HNU] = sn + 0.24 * H; out[HNV] = shV + 0.02 * H; out[HFU] = sf - 0.22 * H; out[HFV] = shV + 0.03 * H;
    } else if (st === FALL) {
      out[SY] = 1.04; out[BOW] = -0.06; out[TOE] = 0.8;
      out[FNU] = 0.1 * H; out[FNV] = 0.05 * H; out[FFU] = -0.09 * H; out[FFV] = 0.11 * H;
      out[HNU] = sn + 0.16 * H; out[HNV] = shV + 0.2 * H; out[HFU] = sf - 0.19 * H; out[HFV] = shV + 0.16 * H;
    } else if (st === LAND) {
      const q = (1 - k) * (1 - k) * amt * squash;                    // deepest on the first tick, then a recovery
      out[CROUCH] = 0.2 * H * q; out[SY] = 1 - 0.2 * q; out[BOW] = 0.36 * q; out[NOD] = 0.12 * q;
      out[FNU] = (0.065 + 0.05 * q) * H; out[FFU] = -(0.065 + 0.04 * q) * H;
      out[HNU] += 0.14 * H * q; out[HNV] += 0.08 * H * q; out[HFU] -= 0.12 * H * q; out[HFV] += 0.07 * H * q;
    } else if (st === CLIMB) {
      const s = Math.sin(TAU * k);
      out[VIEW] = 1; out[CROUCH] = 0.03 * H; out[BOB] = 0.02 * H * Math.abs(s); out[LEAN] = 0.05 * s;   // the weight shifts to the reaching hand
      out[FNU] = 0.05 * H; out[FNV] = 0.09 * H - 0.09 * H * s; out[FFU] = 0.05 * H; out[FFV] = 0.09 * H + 0.09 * H * s;
      out[HNU] = 0.1 * H; out[HNV] = shV + 0.17 * H + 0.13 * H * s; out[HFU] = 0.1 * H; out[HFV] = shV + 0.17 * H - 0.13 * H * s;
    }
  }

  /** the pose of the current state into T (the air states are one pose, eased by the vertical speed) */
  function target(/** @type {number} */ st, /** @type {number} */ vy) {
    if (G_OF[st] === G_AIR) {
      const a = Math.min(1, Math.abs(vy) / apexV), e = a * a * (3 - 2 * a);
      PK[0] = 0; PK[1] = 1; poseInto(T, APEX); poseInto(A2, vy < 0 ? RISE : FALL);
      for (let i = 0; i < NP; i++) T[i] += (A2[i] - T[i]) * e;
      V[AIRK] = e;
    } else if (st === RUN) { PK[0] = V[PHASE]; PK[1] = V[SPEEDK]; poseInto(T, RUN); }
    else if (st === LAND) { PK[0] = 1 - N[LANDN] / (N[LANDD] || LAND_T); PK[1] = V[LANDK]; poseInto(T, LAND); }
    else if (st === CLIMB) { PK[0] = V[CPHASE]; PK[1] = 1; poseInto(T, CLIMB); }
    else { PK[0] = 0; PK[1] = 1; poseInto(T, st); }
  }

  // a turn that BEGINS in the back view (a leap off a ladder the other way) goes round through the back: latched
  // per writer (0 update, 1 writeVec) while the view is on and until the turn it met has opened out again
  const BK = new Uint8Array(2);
  /**
   * The figure's view from a pose's VIEW share v (0 profile … 1 back) and its signed facing width f. In a plain turn
   * the narrowing profile reads as the figure coming round by its FRONT; one that starts while the back is to the
   * camera must come round by the BACK, or the frame after the view share reaches 0 shows the face for a few ticks.
   * @param {any} p R.pose @param {number} v @param {number} f @param {Uint8Array} L @param {number} li
   */
  function viewOf(p, v, f, L, li) {
    const fc = f < -1 ? -1 : f > 1 ? 1 : f, base = -Math.acos(fc), open = f >= 1 || f <= -1;
    if (v > 0.02) { L[li] = 1; p.yaw = base + (-Math.PI / 2 - base) * v; return; }
    if (L[li] && !open) { p.yaw = base; return; }       // the same width, seen from behind
    L[li] = 0; p.yaw = NaN; p.turn = f;
  }

  /** write the current pose vector into R.pose */
  function apply() {
    const p = R.pose;
    p.legs = 'free';
    p.feet[0] = C[FNU]; p.feet[1] = C[FNV]; p.feet[2] = C[FFU]; p.feet[3] = C[FFV];
    p.hands[0] = C[HNU]; p.hands[1] = C[HNV]; p.hands[2] = C[HFU]; p.hands[3] = C[HFV];
    p.crouch = C[CROUCH]; p.bow = C[BOW]; p.lean = C[LEAN]; p.sy = C[SY]; p.bob = Math.round(C[BOB]); p.nod = C[NOD]; p.toe = C[TOE];
    // the view turns from the profile the figure HAS (its facing width, mid-turn included) to the back: cos(base) is
    // the width `turn` would draw, so entering or leaving a climb in the middle of a turn, or turning on the ladder,
    // never jumps from a narrowed profile to a full one (or through a mirrored one) in a single frame
    viewOf(p, C[VIEW], TS.faceS, BK, 0);
    const idle = N[STATE] === IDLE && N[TICKS] >= BLEND;
    p.breath = idle ? Math.round(Math.sin((TAU * V[TIME]) / breathT)) : 0;
    p.blink = blinkEvery > 0 && N[TICK] % blinkEvery < 6 && N[TICK] >= blinkEvery ? 1 : 0;
  }

  const S = {
    /** @type {typeof POSE_STATES[number]} the pose state now */
    state: /** @type {any} */ ('idle'),
    /** px to add to the drawn y (anticipation: the crouch stays on the launch floor while the physics has left it;
     *  after it the offset eases to 0 over `release` ticks of the rise, never in one frame) */
    dy: 0,
    /** stride phase 0..1 of the run cycle (footfalls at 0 and 0.5: step sounds, dust) */
    get phase() { return V[PHASE]; },
    /** ticks in the current state */
    get ticks() { return N[TICKS]; },
    /** the signed facing width now (−1..1, narrowing through a turn) */
    get turn() { return TS.faceS; },
    vec: C,

    /** Stand still, facing `facing`. @param {number} [facing] */
    reset(facing = 1) {
      V.fill(0); N.fill(0); BK.fill(0); TS.faceS = facing < 0 ? -1 : 1; TS.f = TS.faceS; TS.ticks = 0; wasGrounded = true;
      PK[0] = 0; PK[1] = 1; poseInto(C, IDLE); F.set(C); N[TICKS] = BLEND; S.state = 'idle'; S.dy = 0; V[LASTY] = NaN;
      apply();
    },

    /**
     * One fixed tick: pick the state from the controller, advance the cycles, blend, write R.pose.
     * @param {number} dt @param {StateInput} a
     */
    update(dt, a) {
      const g = a.grounded, vy = a.vy, speed = a.vx < 0 ? -a.vx : a.vx;
      const climb = a.state === 'climb', y = a.y === undefined ? NaN : a.y;
      N[TICK]++; V[TIME] += dt;
      // edges: a take-off that goes up starts the crouch, a touchdown starts the squash
      if (!g && wasGrounded && vy < 0 && !climb && ANT_T > 0) { N[ANTN] = ANT_T; V[LAUNCH] = V[LASTY]; }
      if (g && !wasGrounded && !climb) {
        const k = V[PEAK] / hardVy;
        V[LANDK] = (k < 0.35 ? 0.35 : k > 1 ? 1 : k) * (speed > runSpeed * 0.5 ? 0.7 : 1);
        N[LANDN] = N[LANDD] = speed > runSpeed * 0.5 ? (LAND_T + 1) >> 1 : LAND_T;   // a running landing recovers sooner
      }
      if (g || climb) { V[PEAK] = 0; N[ANTN] = 0; } else if (vy > V[PEAK]) V[PEAK] = vy;
      if (!g || climb) N[LANDN] = 0;
      let st;
      if (climb) st = CLIMB;
      else if (!g) st = N[ANTN] > 0 ? ANT : vy < -apexV * 0.5 ? RISE : vy > apexV * 0.5 ? FALL : APEX;
      else if (N[LANDN] > 0 || a.state === 'slide') st = LAND;
      else {
        // moving needs two ticks over the threshold and stops after four under it: a body pushing a wall (its speed
        // flickers round the threshold) does not flicker between the poses
        N[MOVE] = speed > moveMin ? (N[MOVE] < 4 ? N[MOVE] + 1 : 4) : N[MOVE] > 0 ? N[MOVE] - 1 : 0;
        if (N[MOVE] >= 2) N[MOVING] = 1; else if (N[MOVE] === 0) N[MOVING] = 0;
        st = N[MOVING] ? RUN : IDLE;
      }
      // cycles
      const sk = speed / runSpeed; V[SPEEDK] = sk < 0.45 ? 0.45 : sk > 1 ? 1 : sk;
      if (st === RUN) V[PHASE] = stridePhase(V[PHASE], speed * dt, (2 * halfK * H * V[SPEEDK]) / stance);
      else if (st === IDLE) V[PHASE] = 0.08;                          // the next run starts just after a contact
      if (st === CLIMB) V[CPHASE] = stridePhase(V[CPHASE], vy * dt, climbStep, true);
      // transition: restart the blend when the group changes
      const grp = G_OF[st];
      if (grp !== N[GROUP]) { F.set(C); N[GROUP] = grp; N[TICKS] = 0; }
      N[STATE] = st; S.state = POSE_STATES[st];
      N[TICKS]++;
      if (st === LAND && a.state === 'slide' && N[LANDN] === 0) { V[LANDK] = 0.6; N[LANDN] = N[LANDD] = LAND_T; }   // a held crouch
      target(st, vy);
      const span = st === ANT || st === LAND ? 1 : st === CLIMB ? BLEND + 2 : BLEND;
      const w = N[TICKS] >= span ? 1 : N[TICKS] / span, e = w * w * (3 - 2 * w);
      const view0 = C[VIEW];
      for (let i = 0; i < NP; i++) C[i] = F[i] + (T[i] - F[i]) * e;
      // a pose may snap in one tick (the squash, the crouch); the VIEW may not: stepping off a ladder into a landing
      // would otherwise cut from the back view to the profile in a single frame
      if (span === 1 && view0 - C[VIEW] > 1 / BLEND) C[VIEW] = view0 - 1 / BLEND;
      if (N[ANTN] > 0) N[ANTN]--;
      if (N[LANDN] > 0 && a.state !== 'slide') N[LANDN]--;
      // on a ladder the facing follows at the usual rate (the back view hides the narrowing); a snap would
      // flip the profile under a part-blended view in one frame
      turnFacing(TS, a.facing, 0.22, 0.34, false);
      // the crouch is drawn where the feet left the floor
      if (st === ANT && y === y && V[LAUNCH] === V[LAUNCH]) { S.dy = V[LAUNCH] - y; V[DY] = S.dy; N[RELN] = REL_T; }
      else if (N[RELN] > 1 && !g && !climb) { N[RELN]--; S.dy = (V[DY] * N[RELN]) / REL_T; }   // the root catches up over the rise
      else { S.dy = 0; N[RELN] = 0; }
      if (y === y) V[LASTY] = y;
      wasGrounded = g;
      apply();
    },

    /** The pose vector (16 numbers) of state index `st` (POSE_STATES order) at cycle phase / progress k, strength amt,
     *  into `out`; nothing else changes. bipedPlan builds the general machine's poses from it.
     * @param {Float64Array} out @param {number} st @param {number} [k] @param {number} [amt] */
    poseVec(out, st, k = 0, amt = 1) { PK[0] = k; PK[1] = amt; poseInto(out, st); return out; },
    /** poseVec with k, amt read from S.pk (set S.pk[0], S.pk[1] first): no float crosses the call */
    poseAt(out, st) { poseInto(out, st); },
    pk: PK,
    /** Write a pose vector into R.pose as update does. `q`: [signed facing width, breath px, blink 0 | 1] (a typed
     *  array: no float crosses the call). @param {Float64Array} vec @param {Float64Array} q */
    writeVec(vec, q) {
      const p = R.pose, f = q[0];
      p.legs = 'free';
      p.feet[0] = vec[FNU]; p.feet[1] = vec[FNV]; p.feet[2] = vec[FFU]; p.feet[3] = vec[FFV];
      p.hands[0] = vec[HNU]; p.hands[1] = vec[HNV]; p.hands[2] = vec[HFU]; p.hands[3] = vec[HFV];
      p.crouch = vec[CROUCH]; p.bow = vec[BOW]; p.lean = vec[LEAN]; p.sy = vec[SY]; p.bob = Math.round(vec[BOB]); p.nod = vec[NOD]; p.toe = vec[TOE];
      viewOf(p, vec[VIEW], f, BK, 1);
      p.breath = Math.round(q[1]); p.blink = q[2] > 0 ? 1 : 0;
    },

    /**
     * Set one pose directly (a pose sheet, a test, a clip that is not a game): S.pose('run', 0.25); R.build().
     * @param {typeof POSE_STATES[number]} name @param {number} [k] cycle phase / land progress 0..1 @param {number} [facing]
     */
    pose(name, k = 0, facing = 1) {
      const st = POSE_STATES.indexOf(name);
      if (st < 0) throw new Error(`createStates: unknown pose '${name}' (have: ${POSE_STATES.join(' ')})`);
      PK[0] = k; PK[1] = 1; poseInto(C, st); F.set(C);
      N[STATE] = st; N[GROUP] = G_OF[st]; N[TICKS] = BLEND + 2; S.state = name; S.dy = 0;
      TS.faceS = facing < 0 ? -1 : 1; TS.f = TS.faceS;
      apply();
    },
  };
  S.reset(1);
  return S;
}

// =====================================================================================================
// cloth on a joint
// =====================================================================================================

/**
 * A ramp of `steps` colours (dark → light) round `color`, pushed away from the colour it will be seen against until
 * colorDistance(mid, against) ≥ min: a pale cloth on a pale background becomes a darker, more saturated one.
 * @param {number} color 0xRRGGBB @param {number} [against] the colour behind it (leave out: the ramp of `color` as it is)
 * @param {number} [steps] default 4 @param {number} [min] default 0.25
 * @returns {number[]}
 */
export function contrastRamp(color, against, steps = 4, min = 0.25) {
  let r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
  if (against !== undefined) {
    const la = (0.2126 * ((against >> 16) & 255) + 0.7152 * ((against >> 8) & 255) + 0.0722 * (against & 255)) / 255;
    for (let i = 0; i < 24 && colorDistance((r << 16) | (g << 8) | b, against) < min; i++) {
      // away in value (darker against a light ground, lighter against a dark one) and out in saturation
      const m = (r + g + b) / 3, k = la > 0.5 ? 0.92 : 1.08, add = la > 0.5 ? 0 : 6;
      r = Math.max(0, Math.min(255, Math.round((m + (r - m) * 1.12) * k + add)));
      g = Math.max(0, Math.min(255, Math.round((m + (g - m) * 1.12) * k + add)));
      b = Math.max(0, Math.min(255, Math.round((m + (b - m) * 1.12) * k + add)));
    }
  }
  const n = Math.max(2, steps | 0), mid = Math.min(n - 2, n >> 1), out = [];
  for (let i = 0; i < n; i++) {
    const d = i - mid, k = d < 0 ? 1 + d * (0.5 / Math.max(1, mid)) : 1, t = d > 0 ? d * (0.5 / Math.max(1, n - 1 - mid)) : 0;
    out.push((Math.round((r * k) + (255 - r * k) * t * 0.7) << 16) | (Math.round((g * k) + (255 - g * k) * t * 0.6) << 8) | Math.round((b * k) + (255 - b * k) * t * 0.5));
  }
  return out;
}

/**
 * @typedef {Object} ClothTailOptions
 * @property {ArrayLike<number>} [ramp]   colours dark → light (default contrastRamp(color, against))
 * @property {number} [color]             base colour when no ramp is given (default 0xc0c0c0)
 * @property {number} [against]           the colour usually behind it (sky, wall): the ramp is pushed away from it
 * @property {'neck' | 'head' | 'chest' | 'hip' | 'shoulder' | 'hand' | 'body' | 'back' | 'tail' | ((R: any, out: Float64Array) => void)} [joint]
 *                                        the joint it hangs from (default 'neck'). Any rig: 'head', 'body', 'back', 'tail' read
 *                                        J.headU / bodyU / backV / tailU of a rig that has them; a function writes the rest-space
 *                                        point (u, v) into out[0], out[1] for a rig of your own
 * @property {number} [side]              0 near, 1 far, for 'shoulder' and 'hand' (default 0)
 * @property {number} [du] @property {number} [dv]   rest-space offset from the joint (default −0.06 H back, −1 down)
 * @property {number} [n]                 points (default 9)        @property {number} [seg]  px per segment (default 2.5; every px, px/s and
 *                                        px/s² default here is for 640 × 360 and follows the frame, core/scale.js)
 * @property {number} [w0] @property {number} [w1]   width at the root / the tip, px (default 5 / 3; a cape 9 / 12)
 * @property {number} [gravity]           px/s² (default 60: light cloth; a coat tail 220)
 * @property {number} [drag]              default 3              @property {number} [wind]  how fast it takes the air's speed (default 4)
 * @property {number} [breeze]            px/s of air against the facing when standing still (default 40)
 * @property {number} [carry]             share of the wearer's speed the air blows back (default 0.9)
 * @property {number} [rise]              px/s of upward air (default 26) @property {number} [flutter]  px/s (default 14)
 * @property {number} [twist]             ribbon twist (default 1)   @property {number} [min]  narrowest share of the width (default 0.8)
 * @property {number} [z]                 depth (default Z.HERO + 0.004: behind the hero; − 0.004 = in front)
 * @property {boolean} [knot]             a 5 × 3 px knot at the anchor, drawn by drawFront (default true)
 * @property {number} [knotZ]             the knot's depth (default z − 0.01: just in front of the figure the tail hangs from)
 */

/**
 * A cloth tail on a figure joint: scarf, cape, coat tail, sash end, ribbon. A verlet chain (chain.js) blown back by the
 * wearer's speed, drawn as a twisting ribbon (cloth.js ribbonDraw) in a ramp chosen to stand off what is behind it.
 * tail.follow(R, x, y, dt, vx, vy) each tick after R.build(); tail.draw(r) before the figure, tail.drawFront(r) after.
 * @param {ClothTailOptions} [o]
 */
export function createClothTail(o = {}) {
  // px, px/s and px/s² defaults are for a 640 × 360 frame and follow the frame (core/scale.js; `unit` overrides);
  // a width never falls under 2 px (a ribbon of 1 px has no fold to shade)
  const UK = /** @type {any} */ (o).unit ?? unitOf();
  const n = Math.max(3, o.n ?? 9), ramp = o.ramp ?? contrastRamp(o.color ?? 0xc0c0c0, o.against, 4);
  const chain = createChain(n, o.seg ?? Math.max(1, 2.5 * UK), { gravity: o.gravity ?? 60 * UK, drag: o.drag ?? 3, wind: o.wind ?? 4 });
  const w0 = o.w0 ?? Math.max(2, Math.round(5 * UK)), w1 = o.w1 ?? Math.max(2, Math.round(3 * UK)), breeze = o.breeze ?? 40 * UK, carry = o.carry ?? 0.9, rise = o.rise ?? 26 * UK, flutter = o.flutter ?? 14 * UK;
  const kickV = 220 * UK;
  const z = o.z ?? Z.HERO + 0.004, knot = o.knot !== false;
  const S_TAIL = liveStyle({ z, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  // the knot sits just in front of the figure the tail hangs from: 0.01 nearer than the ribbon (the default tail, at
  // Z.HERO + 0.004, puts it at Z.HERO - 0.006), unless `knotZ` says where
  const kz = o.knotZ ?? z - 0.01, ZT = new Float64Array([z, kz]);
  const S_KNOT = liveStyle({ z: kz, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  const RIB = { twist: o.twist ?? 1, min: o.min ?? 0.8, cyc: 0 };
  const joint = o.joint ?? 'neck', side = o.side ?? 0, du = o.du, dv = o.dv ?? -1;
  const A = new Float64Array(2), ST = new Float64Array(3);   // anchor x, y, time
  const I = new Int32Array(2);                               // placed?, kick ticks
  const nr = ramp.length, kLight = ramp[Math.min(nr - 1, (nr >> 1) + 1)], kMid = ramp[Math.max(0, (nr >> 1) - 0)];

  const tail = {
    chain, ramp, style: S_TAIL,
    /** the points (world px): tail.x[i], tail.y[i], tail.n; feed ribbonCheckLit */
    x: chain.x, y: chain.y, n, w0, w1,
    /**
     * Lay it out from (x, y), streaming against `facing`; with no arguments, at the anchor of the next update / follow.
     * @param {number} [x] @param {number} [y] @param {number} [facing]
     */
    reset(x, y, facing = 1) {
      I[1] = 0;
      if (x === undefined || y === undefined) { I[0] = 0; return; }
      chainReset(chain, x, y, -facing, 0.35); ST[0] = x; ST[1] = y; I[0] = 1;
    },
    /** Move it with a teleport (a room change) without a whip. @param {number} dx @param {number} dy */
    shift(dx, dy) { chainShift(chain, dx, dy); ST[0] += dx; ST[1] += dy; },
    /** A gust for a few ticks (a landing, a hit): the air jumps by (vx, vy) px/s. @param {number} ticks */
    kick(ticks = 2) { I[1] = ticks; },
    /**
     * One tick with the anchor at world (ax, ay) and the wearer moving at (vx, vy) px/s, facing `facing`.
     * @param {number} dt @param {number} ax @param {number} ay @param {number} vx @param {number} vy @param {number} facing
     * @param {import('./chain.js').WindFn | null} [windFn] a wind field instead of the built-in breeze
     */
    update(dt, ax, ay, vx, vy, facing, windFn = null) {
      if (!I[0]) tail.reset(ax, ay, facing);
      ST[0] = ax; ST[1] = ay; ST[2] += dt;
      chain.ax = ax; chain.ay = ay; chain.dt = dt;
      chain.windX = -facing * breeze - vx * carry;
      chain.windY = -rise - vy * 0.5 + Math.sin(ST[2] * 12.6) * flutter + (I[1] > 0 ? kickV : 0);
      if (I[1] > 0) I[1]--;
      chainVerletStep(chain, windFn);
    },
    /**
     * update() with the anchor read from a figure joint: after R.build(), with the root the figure is drawn at.
     * @param {{ J: any, H: number, at: (u: number, v: number, out: Float64Array) => any, fig: { facing: number } }} R
     * @param {number} x @param {number} y @param {number} dt @param {number} [vx] @param {number} [vy]
     * @param {import('./chain.js').WindFn | null} [windFn]
     */
    follow(R, x, y, dt, vx = 0, vy = 0, windFn = null) {
      const J = R.J, i = side ? 1 : 0;
      let u = 0, v = 0;
      if (typeof joint === 'function') { joint(R, A); u = A[0]; v = A[1]; }
      else if (joint === 'body') { u = J.bodyU; v = J.bodyV; }
      else if (joint === 'back') { u = J.bodyU; v = J.backV; }
      else if (joint === 'tail') { u = J.tailU; v = J.tailV; }
      else if (joint === 'neck' && J.neckU === undefined) { u = J.headU; v = J.headV; }   // a rig with no neck joint: its head
      else if (joint === 'neck') { u = J.neckU; v = J.neckV; }
      else if (joint === 'head') { u = J.headU; v = J.headV; }
      else if (joint === 'chest') { u = J.chestU; v = J.chestV; }
      else if (joint === 'hip') { u = J.hipU; v = J.hipV; }
      else if (joint === 'shoulder') { u = J.shU[i]; v = J.shV[i]; }
      else { u = J.handU[i]; v = J.handV[i]; }
      R.at(u + (du === undefined ? -0.06 * (R.H ?? R.L ?? 0) : du), v + dv, A);
      tail.update(dt, Math.round(x) + A[0], Math.round(y) + A[1], vx, vy, R.fig.facing, windFn);
    },
    /** The ribbon (behind the figure: call before R.draw). @param {any} r @param {number} [zAt] depth for this call (default the `z` option) */
    draw(r, zAt) {
      const b = r.batch;
      const zn = zAt === undefined ? z : zAt;
      if (zn !== ZT[0]) { ZT[0] = zn; S_TAIL.z = zn; }
      b.style(S_TAIL);
      ribbonDraw(b, chain.x, chain.y, n, w0, w1, ramp, RIB);
    },
    /** The knot at the anchor (in front of the figure: call after R.draw). @param {any} r @param {number} [zAt] depth for this call (default: 0.01 nearer than the ribbon) */
    drawFront(r, zAt) {
      if (!knot) return;
      const b = r.batch, kx = Math.round(ST[0]), ky = Math.round(ST[1]);
      const zn = zAt === undefined ? kz : zAt;
      if (zn !== ZT[1]) { ZT[1] = zn; S_KNOT.z = zn; }
      b.style(S_KNOT); b.rect(kx - 2, ky - 1, 5, 2, kLight); b.rect(kx - 2, ky + 1, 5, 1, kMid);
    },
  };
  return tail;
}

// =====================================================================================================
// the one-call hero
// =====================================================================================================

/**
 * @typedef {import('./body.js').BipedOptions & {
 *   states?: StatesOptions,
 *   cloth?: ClothTailOptions | false,
 *   ground?: (x: number, y: number) => number,
 *   rig?: any,
 *   plan?: BodyPlan,
 *   machine?: 'biped' | 'body',
 * }} HeroOptions
 *   every createBiped option (face: true for a face that reads), plus: `states` (createStates options), `cloth` (a
 *   cloth tail on a joint; leave out for none), `ground(x, y)` = the y of the ground under (x, y) or NaN (the contact
 *   shadow stays on it during a jump; without it the shadow is hidden in the air).
 *   ANY BODY: `rig` (anything with build(), draw(r, x, y, z) and a `pose` record: createQuadruped, a createPlan
 *   body, a rig of your own) + `plan` (a BodyPlan: the poses of that body for createBodyStates and how a pose vector
 *   is written to the rig; anim/bodyplan.js quadrupedPlan is the worked one). The biped options are then not needed.
 *   `machine: 'body'` runs the biped itself on the general machine (bipedPlan): it gains the slide, wall and swim
 *   states and hero.act(); the default, 'biped', is createStates.
 *
 * @typedef {BodyStatesOptions & { apply: (rig: any, S: any, a: any) => void }} BodyPlan
 *   createBodyStates options + `apply(rig, S, a)`: write S.vec (and S.turn) to the rig's pose; the hero then calls rig.build()
 */

/**
 * A game hero from one call: a createBiped with game states (createStates) and an optional cloth tail.
 *   hero.update(dt, ctl.anim)  each fixed tick after the controller · hero.draw(r) in render · hero.reset(x, y)
 * Pieces: hero.R (the biped: R.fig for checks), hero.states (state, phase, dy), hero.cloth (the tail or null),
 * hero.x / hero.y (the drawn root).
 * @param {HeroOptions} o
 */
export function createHero(o) {
  const R = o.rig ?? createBiped({ z: Z.HERO, ...o });
  /** @type {BodyPlan | null} */
  const plan = o.plan ?? (o.machine === 'body' ? bipedPlan(R, o.states) : null);
  if (o.rig && !plan) throw new Error('createHero: a `rig` needs a `plan` (its poses and apply(rig, S, a): see anim/bodyplan.js quadrupedPlan)');
  /** the state machine: createBodyStates for a plan, the biped's own createStates otherwise; both give state, turn, phase, update, reset @type {any} */
  const states = plan ? createBodyStates(plan) : createStates(R, o.states);
  const hasAir = R.pose && 'air' in R.pose;
  const cloth = o.cloth ? createClothTail({ z: (o.z ?? Z.HERO) + 0.004, ...o.cloth }) : null;
  const P = new Float64Array(2);                              // drawn root
  const I = new Int32Array(2);                                // placed?, was airborne
  const ground = o.ground ?? null;
  const hero = {
    R, states, cloth,
    get x() { return P[0]; },
    get y() { return P[1]; },
    /** Place it standing at (x, y) (feet), facing `facing`. @param {number} x @param {number} y @param {number} [facing] */
    reset(x, y, facing = 1) {
      states.reset(facing);
      if (plan) plan.apply(R, states, null);
      if (hasAir) R.pose.air = 0;
      R.build(); P[0] = x; P[1] = y; I[0] = 1; I[1] = 0;
      if (cloth) { cloth.reset(); cloth.follow(R, x, y, 1 / 60, 0, 0); }
    },
    /**
     * One fixed tick. `a` is the controller's anim record ({ x, y (feet), vx, vy, facing, grounded, state }).
     * @param {number} dt @param {StateInput & { x: number, y: number }} a @param {import('./chain.js').WindFn | null} [windFn]
     */
    update(dt, a, windFn = null) {
      if (!I[0]) hero.reset(a.x, a.y, a.facing);
      states.update(dt, a);
      if (plan) plan.apply(R, states, a);
      const x = a.x, y = a.y + states.dy;
      // a jump, a fall, a ladder: the feet are off the ground — but not in the crouch drawn on the launch floor
      // (dy > 0 there; while dy eases out over the rise the drawn feet are already in the air)
      const inAir = !a.grounded && (states.state !== 'anticipate' || states.dy === 0);
      let air = 0;
      if (inAir) { const gy = ground ? ground(x, y) : NaN; air = gy === gy ? Math.max(0, gy - y) : 1e4; }
      if (hasAir) R.pose.air = air;
      R.build();
      if (cloth) {
        if (I[1] && a.grounded) cloth.kick(2);                  // the cloth whips on touchdown
        cloth.follow(R, x, y, dt, a.vx, a.vy, windFn);
      }
      I[1] = a.grounded ? 0 : 1;
      P[0] = x; P[1] = y;
    },
    /**
     * A one-off action over whatever state is on (a hero on createBodyStates: a `plan`, or machine: 'body'): the pose
     * `name` of the plan for `dur` seconds, then back. `q.air: true` lets it play off the ground.
     * @param {string} name @param {number} dur @param {{ air?: boolean }} [q]
     */
    act(name, dur, q) {
      if (typeof states.act !== 'function') throw new Error("createHero: act() needs the general machine: pass machine: 'body' (a biped) or a `plan`");
      states.act(name, dur, q);
    },
    /** Draw the cloth, the figure and the knot at the drawn root. @param {any} r @param {number} [z] depth for this call */
    draw(r, z) {
      // a depth for this call moves the ribbon and the knot with the figure (ribbon 0.004 behind, knot 0.006 in front)
      if (cloth) cloth.draw(r, z === undefined ? undefined : z + 0.004);
      R.draw(r, P[0], P[1], z);
      if (cloth) cloth.drawFront(r, z === undefined ? undefined : z - 0.006);
    },
  };
  return hero;
}

// =====================================================================================================
// states for ANY body plan
// =====================================================================================================
//
// createStates above is one preset (a biped). The machine under it is general: a controller's record picks a STATE,
// each state has a POSE (a vector of numbers that mean whatever the body plan says: joint angles, foot targets, a
// squash, a fin sweep), poses blend when the state changes, cycles advance by DISTANCE (so feet do not slide and a
// slower body takes the same steps more slowly), and a one-off action plays over everything and hands back.
//
//   const S = createBodyStates({ size: 6, stride: 22, poses: {
//     idle:   (p, s) => { p[0] = Math.sin(s.time * 2) * 0.5; },             // write the pose vector for this state
//     travel: (p, s) => { for (let i = 0; i < 6; i++) p[i] = Math.sin((s.phase + i / 6) * 6.283) * 4; },
//     air:    (p, s) => { p.fill(3 * s.airK); },                             // airK -1 rising … 0 apex … 1 falling
//     land:   (p, s) => { p.fill(-4 * s.landK * (1 - s.k)); },               // landK = how hard, k = progress 0..1
//     wave:   (p, s) => { p[0] = 6 * Math.sin(s.k * 3.1416); },              // a one-off: S.act('wave', 0.6)
//   } });
//   S.update(dt, hero.anim);      // { grounded, vx, vy, facing, state? }  ->  S.vec (the blended pose), S.state, S.turn
//
// States: idle · travel · air · land · slide · wall · climb · sit · swim, plus any names of your own for act(). A
// state the body plan has no pose for falls back (wall -> air, slide -> land, swim -> travel, climb / sit / land /
// air / travel -> idle), so a plan with two poses already works. Keeping a pose LEGIBLE: design each one as a
// silhouette in profile first (the limbs clear of the body's outline, the head's direction readable), make the
// extremes of a cycle differ by at least 3 px at the size it is drawn, keep a turn a narrowing (S.turn, -1..1) and
// never a view the plan's custom parts were not drawn for, and give climb its own profile pose unless the plan has
// a back view.

/** the states createBodyStates picks by itself (act() adds any name) */
export const BODY_STATES = Object.freeze(['idle', 'travel', 'air', 'land', 'slide', 'wall', 'climb', 'sit', 'swim']);
/** slots of S.v, the machine's numbers as a typed array: a pose function that reads S.v[BS.PHASE] allocates nothing
 *  (a getter's float that crosses a call that is not inlined is a heap number). PHASE travel cycle 0..1 · CLIMB climb
 *  cycle · AIRK -1 rising … 0 apex … 1 falling · LANDK how hard the landing was 0.3..1 · SPEEDK 0..1 of `speed` ·
 *  TIME seconds · SWIM swim cycle · K progress 0..1 of the landing or the one-off showing (1 otherwise) · STRIDE px
 *  of the travel cycle now · TURN the signed facing width */
export const BS = Object.freeze({ PHASE: 0, CLIMB: 1, AIRK: 2, LANDK: 3, SPEEDK: 4, TIME: 5, SWIM: 9, K: 10, STRIDE: 11, TURN: 12 });
const FALLBACK = { wall: 'air', slide: 'land', swim: 'travel', climb: 'idle', sit: 'idle', land: 'idle', air: 'idle', travel: 'idle' };

/**
 * Weights that cross-fade between named states, with one-shots: the bare blend under any state machine.
 *   const B = createStateBlend(['closed', 'open', 'rattle'], { blend: 0.2 });
 *   B.go('open');  B.play('rattle', 0.4);  B.update(dt);  B.w   // one weight per name, summing to 1
 *   B.mix(OUT, [POSE_CLOSED, POSE_OPEN, POSE_RATTLE])           // the blended pose vector
 * `blend`: seconds a cross-fade takes (0.12). go(name): the standing state. play(name, dur): that state for dur
 * seconds, then back to the standing one (k = its progress 0..1). No allocation in update / mix.
 * @param {string[]} names @param {{ blend?: number }} [o]
 */
export function createStateBlend(names, o = {}) {
  const n = names.length, w = new Float32Array(n), blend = Math.max(1e-4, o.blend ?? 0.12);
  // standing state, shown state, one-shot state (-1 none) · seconds in the shown state, one-shot left, one-shot length
  const I = new Int32Array([0, 0, -1]), T = new Float64Array(3);
  const idx = (/** @type {string} */ name) => { const i = names.indexOf(name); if (i < 0) throw new Error(`createStateBlend: no state "${name}" (have: ${names.join(' ')})`); return i; };
  w[0] = 1;
  const B = {
    names, w,
    /** the state shown now */
    get state() { return names[I[1]]; },
    /** seconds in it */
    get t() { return T[0]; },
    /** progress of a one-shot 0..1 (1 = none running) */
    get k() { return I[2] >= 0 && T[2] > 0 ? 1 - T[1] / T[2] : 1; },
    /** @param {string} name */
    is(name) { return names[I[1]] === name; },
    /** @param {string} name */
    go(name) { I[0] = idx(name); return B; },
    /** @param {string} name @param {number} dur seconds */
    play(name, dur) { I[2] = idx(name); T[1] = T[2] = Math.max(1e-4, dur); return B; },
    /** jump to a state with no fade (a cut, a reset) @param {string} name */
    set(name) { I[0] = I[1] = idx(name); I[2] = -1; w.fill(0); w[I[0]] = 1; T[0] = 0; return B; },
    /** @param {number} dt */
    update(dt) {
      if (I[2] >= 0) { T[1] -= dt; if (T[1] <= 0) I[2] = -1; }
      const want = I[2] >= 0 ? I[2] : I[0];
      if (want !== I[1]) { I[1] = want; T[0] = 0; } else T[0] += dt;
      const step = dt / blend;
      let sum = 0;
      for (let i = 0; i < n; i++) { const g = i === want ? 1 : 0, d = g - w[i]; w[i] += d > step ? step : d < -step ? -step : d; sum += w[i]; }
      if (sum > 0) for (let i = 0; i < n; i++) w[i] /= sum;
    },
    /** out[j] = sum of w[i] * poses[i][j] @param {Float32Array | Float64Array | number[]} out @param {ArrayLike<ArrayLike<number>>} poses */
    mix(out, poses) {
      for (let j = 0; j < out.length; j++) out[j] = 0;
      for (let i = 0; i < n; i++) { const wi = w[i], p = poses[i]; if (wi > 0 && p) for (let j = 0; j < out.length; j++) out[j] += wi * p[j]; }
      return out;
    },
  };
  return B;
}

/**
 * The state machine for any body plan (see the block above). `poses`: { state: (pose, S) => void } writing a pose
 * vector of `size` numbers; `stride`: px travelled per travel cycle (set it from the plan: 2 x half stride / stance
 * share, anim/gait.js noSlideCycle); `climbStep`, `swimStroke`: px per climb / swim cycle (default stride); `moveMin`
 * px/s under which it idles, `apex` px/s of vertical speed at which the air pose is fully rise or fall, `hardVy` the
 * fall speed of the hardest landing, `land` seconds a landing lasts (0.15), `blend` seconds (0.07; px/s defaults
 * follow the frame). Reads S.update(dt, { grounded, vx, vy, facing, state? }) (createPlatformer's hero.anim fits).
 * Gives: S.vec (the blended pose), S.state, S.phase (travel cycle 0..1), S.climbPhase, S.airK, S.landK, S.speedK
 * (0..1 of `speed`), S.k (progress of the landing or of the one-off), S.time, S.turn (signed facing width, narrowing
 * through a turn; held while climbing, never snapped through zero width), S.act(name, dur) (a one-off action with a
 * pose of that name; it ends early if the body leaves the ground, unless `air: true` is passed).
 * `stride` may be [slow, fast]: the cycle length at speedK 0 and at speedK 1 (a body that lengthens its stride as it
 * speeds up, walk to gallop); the length in use is S.v[BS.STRIDE], so a pose that sets half stride = S.v[BS.STRIDE] x
 * stance / 2 never slides. S.v: every number above as a typed array (BS.*), for pose functions that must not
 * allocate. S.pose(name, q) sets ONE pose with no blend (a sheet, a still, a test): q = { phase, airK, landK,
 * speedK, k, time, climbPhase, swimPhase, facing }.
 * @typedef {{ poses: Record<string, (pose: Float64Array, S: any) => void>, size: number, stride?: number | ArrayLike<number>, climbStep?: number,
 *   swimStroke?: number, speed?: number, moveMin?: number, apex?: number, hardVy?: number, land?: number, blend?: number, unit?: number }} BodyStatesOptions
 * @param {BodyStatesOptions} o
 */
export function createBodyStates(o) {
  const k = o.unit ?? unitOf(), poses = o.poses, NPV = Math.max(1, o.size | 0);
  if (!poses || typeof poses.idle !== 'function') throw new Error('createBodyStates: `poses` needs at least idle(pose, S)');
  const names = [...BODY_STATES];
  for (const nm of Object.keys(poses)) if (!names.includes(nm)) names.push(nm);
  const B = createStateBlend(names, { blend: o.blend ?? 0.07 });
  /** the pose function of each name, after fallbacks @type {Array<(pose: Float64Array, S: any) => void>} */
  const fns = names.map((nm) => { let q = nm; while (!poses[q] && /** @type {any} */ (FALLBACK)[q]) q = /** @type {any} */ (FALLBACK)[q]; return poses[q] ?? poses.idle; });
  const so = /** @type {any} */ (o.stride), stride = typeof so === 'number' ? so : so && so.length ? +so[0] : 24 * k;
  const strideFast = so && typeof so !== 'number' && so.length > 1 ? +so[1] : stride;
  const climbStep = o.climbStep ?? stride, swimStroke = o.swimStroke ?? stride;
  const speedRef = o.speed ?? 100 * k, moveMin = o.moveMin ?? 8 * k, apexV = o.apex ?? 90 * k, hardVy = o.hardVy ?? 420 * k, landT = o.land ?? 0.15;
  const vec = new Float64Array(NPV), tmp = new Float64Array(NPV);
  const V = new Float64Array(13), PH = 0, CPH = 1, AIRK = 2, LANDK = 3, SPK = 4, TIME = 5, PEAK = 6, LANDN = 7, MOVE = 8, SPH = 9, KK = 10, STR = 11, TRN = 12;
  const TS = createTurn(1);
  let wasG = true, actAir = false, acting = '';
  /** blend the poses of every state that has weight into vec (each pose function is called through one site per name) */
  const mixPoses = () => {
    V[KK] = acting ? B.k : S.state === 'land' ? 1 - V[LANDN] / landT : 1; V[TRN] = TS.faceS;
    vec.fill(0);
    for (let i = 0; i < names.length; i++) {
      const wi = B.w[i];
      if (wi <= 0) continue;
      tmp.fill(0);
      fns[i](tmp, S);
      for (let j = 0; j < NPV; j++) vec[j] += wi * tmp[j];
    }
  };
  const S = {
    vec, w: B.w, names, blend: B,
    /** the machine's numbers (BS.* slots) */
    v: V,
    /** px to add to the drawn y: 0 here (createStates has the anticipation crouch); kept so a hero reads either machine */
    dy: 0,
    /** @type {string} */ state: 'idle',
    get phase() { return V[PH]; }, get climbPhase() { return V[CPH]; }, get swimPhase() { return V[SPH]; },
    get airK() { return V[AIRK]; }, get landK() { return V[LANDK]; }, get speedK() { return V[SPK]; }, get time() { return V[TIME]; },
    /** progress 0..1 of the landing or the one-off that is showing (1 otherwise) */
    get k() { return acting ? B.k : S.state === 'land' ? 1 - V[LANDN] / landT : 1; },
    get turn() { return TS.faceS; },
    /** A one-off action: the pose `name` for dur seconds, over whatever state is on. @param {string} name @param {number} dur @param {{ air?: boolean }} [q] */
    act(name, dur, q) { if (!names.includes(name)) throw new Error(`createBodyStates: no pose "${name}" for act()`); acting = name; actAir = !!(q && q.air); B.play(name, dur); },
    /** @param {number} [facing] */
    reset(facing = 1) { V.fill(0); V[STR] = stride; TS.faceS = TS.f = facing < 0 ? -1 : 1; wasG = true; acting = ''; B.set('idle'); S.state = 'idle'; mixPoses(); },
    /**
     * Set ONE pose, no blend (a pose sheet, a still, a test). @param {string} name
     * @param {{ phase?: number, airK?: number, landK?: number, speedK?: number, k?: number, time?: number, climbPhase?: number, swimPhase?: number, facing?: number }} [q]
     */
    pose(name, q = {}) {
      if (!names.includes(name)) throw new Error(`createBodyStates: no state "${name}" (have: ${names.join(' ')})`);
      B.set(name); acting = ''; S.state = name;
      V[PH] = q.phase ?? 0; V[CPH] = q.climbPhase ?? 0; V[SPH] = q.swimPhase ?? 0; V[AIRK] = q.airK ?? 0; V[LANDK] = q.landK ?? 1;
      V[SPK] = q.speedK ?? 1; V[TIME] = q.time ?? 0; V[LANDN] = landT * (1 - (q.k ?? 0)); V[STR] = stride + (strideFast - stride) * V[SPK];
      TS.faceS = TS.f = (q.facing ?? 1) < 0 ? -1 : 1;
      mixPoses();
      if (q.k !== undefined) { V[KK] = q.k; vec.fill(0); fns[names.indexOf(name)](vec, S); }
    },
    /** @param {number} dt @param {{ grounded: boolean, vx: number, vy: number, facing: number, state?: string }} a */
    update(dt, a) {
      const g = a.grounded, sp = a.vx < 0 ? -a.vx : a.vx, held = a.state;
      V[TIME] += dt;
      if (g && !wasG) { const q = V[PEAK] / hardVy; V[LANDK] = q < 0.3 ? 0.3 : q > 1 ? 1 : q; V[LANDN] = landT; }
      if (g) V[PEAK] = 0; else if (a.vy > V[PEAK]) V[PEAK] = a.vy;
      V[MOVE] = sp > moveMin ? Math.min(4, V[MOVE] + 1) : Math.max(0, V[MOVE] - 1);
      let st = 'idle';
      if (held === 'climb' || held === 'wall' || held === 'sit' || held === 'swim') st = held;
      else if (!g) st = 'air';
      else if (held === 'slide') st = 'slide';
      else if (V[LANDN] > 0) st = 'land';
      else if (V[MOVE] >= 2) st = 'travel';
      if (st !== 'land' && st !== 'slide') V[LANDN] = 0; else if (V[LANDN] > 0) V[LANDN] = Math.max(0, V[LANDN] - dt);
      if (acting && (B.k >= 1 || (!g && !actAir && st !== 'swim'))) { acting = ''; B.play(st, 1e-4); }
      const q = sp / speedRef; V[SPK] = q > 1 ? 1 : q;
      // (the cycles are advanced in place: a float returned by a call that is not inlined is a heap number)
      const sl = stride + (strideFast - stride) * V[SPK]; V[STR] = sl;
      if (st === 'travel' && sl > 0) { const p = V[PH] + (sp * dt) / sl; V[PH] = p - Math.floor(p); }
      if (st === 'climb' && climbStep > 0) { const p = V[CPH] + (a.vy * dt) / climbStep; V[CPH] = p - Math.floor(p); }
      if (st === 'swim' && swimStroke > 0) { const p = V[SPH] + (Math.sqrt(a.vx * a.vx + a.vy * a.vy) * dt + 0.15 * swimStroke * dt) / swimStroke; V[SPH] = p - Math.floor(p); }
      const ak = a.vy / apexV; V[AIRK] += ((ak < -1 ? -1 : ak > 1 ? 1 : ak) - V[AIRK]) * Math.min(1, dt * 20);
      S.state = acting || st;
      B.go(st); B.update(dt);
      // a climbing body keeps the side it had: its turn is held, and a turn in progress finishes (no snap through zero width)
      if (st !== 'climb' || (TS.faceS !== 1 && TS.faceS !== -1)) turnFacing(TS, st === 'climb' ? TS.f : a.facing);
      mixPoses();
      wasG = g;
    },
  };
  S.reset(1);
  return S;
}

/**
 * The biped as a plan for the general machine: createHero({ …biped options, machine: 'body' }) uses it. The poses are
 * createStates' own (idle, run, rise / apex / fall, land, climb) read through S.poseVec, plus the states createStates
 * has no pose for: slide (a held low crouch, the weight back), wall (a cling: both hands and the near foot on the
 * wall ahead), swim (laid forward, the legs kicking with the stroke). Extra poses for hero.act() go in `o.poses`:
 * functions (vec, S) writing the 16-number pose vector (start from another pose by calling it first:
 * `plan.poses.idle(vec, S)`, `plan` being what bipedPlan returned).
 * @param {ReturnType<typeof createBiped>} R
 * @param {StatesOptions & { poses?: Record<string, (pose: Float64Array, S: any) => void>, speed?: number }} [o]
 * @returns {BodyPlan}
 */
export function bipedPlan(R, o = {}) {
  const base = createStates(R, o), H = R.H, D = R.dims, k = unitOf();
  const halfK = o.half ?? 0.26, stance = o.stance ?? 0.4, full = (2 * halfK * H) / stance;
  const T2 = new Float64Array(NP), Q = new Float64Array(3), PK = base.pk;
  const breathT = o.breath ?? 3.2, blinkEvery = (o.blinkEvery ?? 211) / 60;
  /** @type {Record<string, (pose: Float64Array, S: any) => void>} */
  const poses = {
    idle: (p) => { PK[0] = 0; PK[1] = 1; base.poseAt(p, IDLE); },
    travel: (p, S) => { PK[0] = S.v[BS.PHASE]; PK[1] = S.v[BS.STRIDE] / full; base.poseAt(p, RUN); },
    air: (p, S) => {
      const a = S.v[BS.AIRK], m = a < 0 ? -a : a, e = m * m * (3 - 2 * m);
      PK[0] = 0; PK[1] = 1; base.poseAt(p, APEX); base.poseAt(T2, a < 0 ? RISE : FALL);
      for (let i = 0; i < NP; i++) p[i] += (T2[i] - p[i]) * e;
    },
    land: (p, S) => { PK[0] = S.v[BS.K]; PK[1] = S.v[BS.LANDK]; base.poseAt(p, LAND); },
    slide: (p) => {
      PK[0] = 0; PK[1] = 0.75; base.poseAt(p, LAND);
      p[LEAN] = -0.12; p[FNU] = 0.2 * H; p[FFU] = 0.02 * H; p[HNU] = D.shNear - 0.16 * H; p[HFU] = D.shFar - 0.2 * H;   // the heels dig in ahead, the arms trail
    },
    wall: (p) => {
      PK[0] = 0; PK[1] = 1; base.poseAt(p, FALL);
      p[BOW] = -0.04; p[SY] = 1; p[TOE] = 0.4;
      p[HNU] = D.shNear + 0.2 * H; p[HNV] = D.shV + 0.1 * H; p[HFU] = D.shFar + 0.22 * H; p[HFV] = D.shV - 0.04 * H;   // both hands on the wall ahead
      p[FNU] = 0.14 * H; p[FNV] = 0.16 * H; p[FFU] = 0.1 * H; p[FFV] = 0.02 * H;                                       // the near foot braced on it
    },
    climb: (p, S) => { PK[0] = S.v[BS.CLIMB]; PK[1] = 1; base.poseAt(p, CLIMB); },
    swim: (p, S) => {
      const s = Math.sin(TAU * S.v[BS.SWIM]);
      PK[0] = 0; PK[1] = 1; base.poseAt(p, APEX);
      p[BOW] = 0.5; p[NOD] = -0.2; p[CROUCH] = 0.12 * H; p[TOE] = 1;
      p[FNU] = -0.16 * H; p[FNV] = 0.1 * H + 0.06 * H * s; p[FFU] = -0.2 * H; p[FFV] = 0.1 * H - 0.06 * H * s;
      p[HNU] = D.shNear + (0.16 + 0.1 * s) * H; p[HNV] = D.shV - 0.02 * H; p[HFU] = D.shFar + (0.16 - 0.1 * s) * H; p[HFV] = D.shV - 0.04 * H;
    },
    ...(o.poses ?? {}),
  };
  return {
    size: NP, poses, stride: [full * 0.45, full], speed: o.runSpeed ?? 100 * k, moveMin: o.moveMin ?? 8 * k, apex: o.apex ?? 90 * k,
    hardVy: o.hardVy ?? 420 * k, land: (o.land ?? 9) / 60, blend: (o.blend ?? 4) / 60, climbStep: o.climbStep ?? H * 0.5,
    apply(_rig, S) {
      const t = S.v[BS.TIME], idle = S.state === 'idle' && S.w[0] > 0.99;
      Q[0] = S.v[BS.TURN]; Q[1] = idle ? Math.sin((TAU * t) / breathT) : 0;
      Q[2] = blinkEvery > 0 && t > blinkEvery && t - Math.floor(t / blinkEvery) * blinkEvery < 0.1 ? 1 : 0;
      base.writeVec(S.vec, Q);
    },
  };
}
