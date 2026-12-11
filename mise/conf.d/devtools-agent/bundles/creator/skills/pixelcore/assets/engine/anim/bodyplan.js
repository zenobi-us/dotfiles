// @ts-check
// anim/bodyplan — BODY PLANS for the general state machine (states.js createBodyStates): the poses of one kind of body
// and how a pose vector is written to its rig. createHero({ rig, plan }) runs any of them from a controller's anim
// record, exactly as it runs the biped.
//
//   const Q = createQuadruped({ L: 22, coat: COAT, outline: INK });
//   const hero = createHero({ rig: Q, plan: quadrupedPlan(Q) });
//   // each fixed tick, after ctl.update(dt, input):   hero.update(dt, ctl.anim);      in render:   hero.draw(r);
//   hero.act('shake', 0.5);                              // a one-off from plan.poses (yours: quadrupedPlan(Q, { poses }))
//
// A plan is plain data: { size, poses: { state: (vec, S) => void }, stride, speed, …, apply(rig, S, a) }. To write one
// for a body of your own (six legs, a tail-walker, a floating thing with fins): decide what the numbers of the pose
// vector MEAN for that rig (foot targets, a pitch, a squash, a fin sweep); write one function per state that fills
// the vector from S.v (BS.PHASE, BS.AIRK, …: typed slots, no allocation); write apply() that copies the blended vector
// into the rig's pose and sets its turn from S.v[BS.TURN]. States with no pose fall back (wall -> air, slide -> land,
// swim -> travel, the rest -> idle), so start with idle + travel and add the ones the game uses.
//
// What makes a pose read (any body): design it as a SILHOUETTE first; the extremes of a cycle differ by 3 px or more
// at the drawn size; the spine's line changes between states (level in a run, nose-up rising, nose-down falling,
// haunches down in a slide, upright on a wall); feet that are planted stay planted (half stride = S.v[BS.STRIDE] x
// stance / 2); a landing is deepest on its first tick.
//
// Deterministic, allocation-free per tick, Node-import-safe.

import { footCycle, createFootSample, noSlideCycle, GAITS } from './gait.js';
import { BS } from './states.js';
import { unitOf } from '../core/scale.js';

const TAU = Math.PI * 2;
// the four-legged pose vector: feet (u, v) x 4 (front near, front far, rear near, rear far) · pitch · lift · squash
// (sy - 1) · tail · head · ear
const Q_PITCH = 8, Q_LIFT = 9, Q_SY = 10, Q_TAIL = 11, Q_HEAD = 12, Q_EAR = 13, Q_SIZE = 14;
/** slots of the four-legged pose vector, for poses of your own (quadrupedPlan(Q, { poses })) */
export const QUAD_POSE = Object.freeze({ FEET: 0, PITCH: Q_PITCH, LIFT: Q_LIFT, SY: Q_SY, TAIL: Q_TAIL, HEAD: Q_HEAD, EAR: Q_EAR, SIZE: Q_SIZE });

/**
 * The plan of a four-legged body (body.js createQuadruped, pose.mode 'free'): idle · travel (a walk that lengthens
 * into a bounding run with a gathered flight, by speed) · air (the jump: nose up and stretched rising, level at the
 * apex, nose down with the forelegs reaching for the ground falling) · land (a crouch, deepest at once) · slide (the
 * haunches down, the forelegs braced ahead) · wall (a cling: the body upright, the forepaws high on the wall, the
 * hind feet braced under) · climb (the same hold, the paws alternating with the distance climbed) · swim (low and
 * level, the legs paddling) · sit (the rig's own sit). Every length is a share of the body length L, so it holds at
 * any size; `speed` (px/s of a full run) follows the frame.
 * @param {{ L: number, pose: any }} Q a createQuadruped
 * @param {{ speed?: number, walk?: number, run?: number, wallAt?: number, poses?: Record<string, (pose: Float64Array, S: any) => void>, unit?: number }} [o]
 *   walk / run: half stride / L at a walk (0.13) and at full speed (0.3) · wallAt: px from the root to the face of
 *   a wall it clings to or climbs (0.6 L: set it to half the controller's body width + the snout) · poses: extra poses for hero.act()
 * @returns {import('./states.js').BodyPlan}
 */
export function quadrupedPlan(Q, o = {}) {
  const L = Q.L, k = o.unit ?? unitOf(), FS = createFootSample();
  const hw = (o.walk ?? 0.13) * L, hr = (o.run ?? 0.3) * L, stW = 0.68, stR = 0.3;   // stance share: three feet down at a walk; under 0.4 the gallop has its two flights
  const slow = noSlideCycle(hw, stW), fast = noSlideCycle(hr, stR);
  const WALK = GAITS.walk, RUN = GAITS.gallop;
  // the wall face, px ahead of the root: where the forepaws go in a cling or a climb (the standing forefoot is 0.275 L ahead)
  const wallU = (o.wallAt ?? 0.6 * L) - 0.275 * L;
  /** @type {Record<string, (pose: Float64Array, S: any) => void>} */
  const poses = {
    idle: (p, S) => { p[Q_TAIL] = 0.5 * Math.sin(S.v[BS.TIME] * 1.3); p[Q_EAR] = Math.sin(S.v[BS.TIME] * 0.7) > 0.96 ? 1 : 0; },
    travel: (p, S) => {
      const ph = S.v[BS.PHASE], sk = S.v[BS.SPEEDK], g = sk < 0.35 ? 0 : sk > 0.65 ? 1 : (sk - 0.35) / 0.3, e = g * g * (3 - 2 * g);
      const stance = stW + (stR - stW) * sk, half = (S.v[BS.STRIDE] * stance) / 2, lift = (0.07 + 0.11 * sk) * L;
      for (let i = 0; i < 4; i++) {
        // the walk's lateral sequence cross-fades into the gallop's (fronts, then hinds, then a gathered flight)
        footCycle(FS, ph + WALK[i], stance, half, lift, 0.2);
        let u = FS.x, v = -FS.y;
        if (e > 0) { footCycle(FS, ph + RUN[i], stance, half, lift, 0.5); u += (FS.x - u) * e; v += (-FS.y - v) * e; }
        p[i * 2] = u; p[i * 2 + 1] = v;
      }
      // the spine rocks once a stride at a run (up as the hinds drive, down as the fronts land) and the body rides higher in flight
      p[Q_PITCH] = 0.16 * e * Math.sin(TAU * (ph + 0.2));
      p[Q_LIFT] = (0.02 + 0.05 * e) * L * Math.cos(TAU * (ph + 0.3)) - 0.02 * L * sk;
      p[Q_TAIL] = -0.6 * sk; p[Q_HEAD] = -0.25 * sk;
    },
    air: (p, S) => {
      const a = S.v[BS.AIRK], up = a < 0 ? -a : 0, dn = a > 0 ? a : 0, mid = 1 - up - dn;
      p[Q_PITCH] = 0.42 * up - 0.36 * dn;
      p[Q_LIFT] = 0.03 * L * mid;
      p[Q_SY] = 0.04 * (up + dn);
      // fronts: tucked under the chest rising, reaching forward and down falling; hinds: trailing straight back rising, drawn up under the rump falling
      const fu = (0.1 * up + 0.16 * mid + 0.26 * dn) * L, fv = (0.3 * up + 0.24 * mid + 0.06 * dn) * L;
      const ru = (-0.34 * up - 0.2 * mid - 0.04 * dn) * L, rv = (0.06 * up + 0.2 * mid + 0.26 * dn) * L;
      p[0] = fu; p[1] = fv; p[2] = fu - 0.05 * L; p[3] = fv + 0.03 * L;
      p[4] = ru; p[5] = rv; p[6] = ru + 0.06 * L; p[7] = rv + 0.03 * L;
      p[Q_TAIL] = 0.8 * up - 1.2 * dn; p[Q_HEAD] = 0.2 * dn - 0.2 * up; p[Q_EAR] = dn;
    },
    land: (p, S) => {
      const q = (1 - S.v[BS.K]) * (1 - S.v[BS.K]) * S.v[BS.LANDK];
      p[Q_LIFT] = -0.16 * L * q; p[Q_SY] = -0.12 * q; p[Q_PITCH] = -0.1 * q; p[Q_HEAD] = -0.5 * q; p[Q_TAIL] = 0.8 * q;
      p[0] = 0.08 * L * q; p[2] = 0.05 * L * q; p[4] = -0.07 * L * q; p[6] = -0.04 * L * q;
    },
    slide: (p) => {
      p[Q_PITCH] = 0.3; p[Q_LIFT] = -0.15 * L; p[Q_TAIL] = 1.4; p[Q_HEAD] = 0.3; p[Q_EAR] = 1;
      p[0] = 0.2 * L; p[2] = 0.14 * L;                    // the forelegs braced out ahead
      p[4] = 0.16 * L; p[6] = 0.1 * L;                    // the hind feet drawn forward under the haunches
    },
    wall: (p) => {
      p[Q_PITCH] = 1.0; p[Q_LIFT] = 0.12 * L; p[Q_TAIL] = -1.2; p[Q_HEAD] = -0.6;
      p[0] = wallU; p[1] = 0.96 * L; p[2] = wallU; p[3] = 0.82 * L;           // forepaws high on the wall face
      p[4] = 0.42 * L; p[5] = 0.1 * L; p[6] = 0.36 * L; p[7] = 0.02 * L;      // hind feet braced under the body
    },
    climb: (p, S) => {
      const s = Math.sin(TAU * S.v[BS.CLIMB]), c = 0.09 * L * s;
      p[Q_PITCH] = 1.1; p[Q_LIFT] = 0.12 * L; p[Q_TAIL] = -1 + 0.4 * s; p[Q_HEAD] = -0.6;
      p[0] = wallU; p[1] = 0.9 * L + c; p[2] = wallU; p[3] = 0.9 * L - c;
      p[4] = 0.4 * L; p[5] = 0.08 * L - c; p[6] = 0.36 * L; p[7] = 0.08 * L + c;
    },
    swim: (p, S) => {
      const ph = S.v[BS.SWIM];
      p[Q_LIFT] = -0.1 * L; p[Q_PITCH] = 0.12; p[Q_HEAD] = 0.5; p[Q_TAIL] = -0.8;
      for (let i = 0; i < 4; i++) { const a = TAU * (ph + WALK[i]); p[i * 2] = 0.1 * L * Math.cos(a); p[i * 2 + 1] = 0.16 * L + 0.07 * L * Math.sin(a); }
    },
    sit: (p) => { p[Q_TAIL] = 0.3; },
    ...(o.poses ?? {}),
  };
  return {
    size: Q_SIZE, poses, stride: [slow, fast], climbStep: 0.5 * L, swimStroke: 0.8 * L,
    speed: o.speed ?? 130 * k, moveMin: 8 * k, apex: 90 * k, hardVy: 420 * k, land: 0.16, blend: 0.08, unit: k,
    apply(rig, S) {
      const p = rig.pose, vec = S.vec, f = p.feet;
      // the rig's own sit once that state has taken over (its haunches are a different drawing, not a blend)
      const si = S.names.indexOf('sit');
      p.mode = si >= 0 && S.w[si] > 0.5 ? 'sit' : 'free';
      for (let i = 0; i < 8; i++) f[i] = vec[i];
      p.pitch = vec[Q_PITCH]; p.lift = vec[Q_LIFT]; p.sy = 1 + vec[Q_SY];
      p.tail = vec[Q_TAIL]; p.head = vec[Q_HEAD]; p.ear = vec[Q_EAR] > 0.5 ? 1 : 0;
      p.turn = S.v[BS.TURN];
      const t = S.v[BS.TIME];
      p.breath = S.state === 'idle' ? Math.round(Math.sin(t * 2)) : 0;
      p.blink = t > 3 && t - Math.floor(t / 3.7) * 3.7 < 0.1 ? 1 : 0;
    },
  };
}
