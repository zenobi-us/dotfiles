// @ts-check
// createPlan: a body plan from parts for anything that is not a person or a four-legged mammal: a squat body on
// short folded legs, a small body high on backward-kneed legs, six legs round a shell, a machine on pistons, a
// one-eyed dome with telescoping arms. It is PLUMBING, not a character: you give the masses and the limbs as numbers
// (rest px, u forward, v up, z across: + is the side nearer the camera in profile), it does the views, the IK, the
// gait, the draw order per view, the eyes and a contact shadow.
//
//   const R = createPlan({
//     outline: 0x0c0a10, name: 'walker',
//     body: { ramp: SHELL, v: 16, ru: 9, rv: 7, across: 1.3 },               // the trunk: an ellipsoid
//     head: { ramp: SKIN, u: 7, v: 6, ru: 5, rv: 4.5 },                       // relative to the body centre
//     eyes: { u: 3, v: 1, spread: 2.5 },                                     // on the head, z ± spread
//     limbs: [{ kind: 'leg', ramp: SKIN, at: [3, -4, 4], len: [6, 7], bend: -1, r: [2, 1.4, 1.1], foot: [3, 1.2] }],
//     gait: { table: GAITS.biped, halfStride: 4, lift: 2 },
//   });
//   // every frame: R.pose.mode = 'walk'; R.pose.stride = cycle(t, T, 4); R.pose.yaw = VIEWS.threeQuarter;
//   R.build(); R.draw(r, x, floorY);             // figure, eyes, contact shadow, actor box; draw(r, x, y, z) per call
//
// LIMBS: each entry is one limb, mirrored to −z when `pair` (default true): instances run near, far, near, far …,
// the same order as the GAITS tables (L1, R1, L2, R2 …). kind 'leg' plants a foot on the ground (stand / walk /
// crouch / hop); kind 'arm' reaches R.pose.hands targets (rest space, two numbers per arm instance) or hangs and swings.
//   at [u, v, z]   the root, relative to the body centre      len [l1, l2]   bone lengths      bend +1 knee forward, −1 back
//   r [r0, r1, r2] radii at root, joint, tip                  hand  a hand radius
//   foot [len, r, across]   a foot or claw: `len` forward, radius `r`, and `across` px wide seen from the front and the
//                  back (default max(2 r + 2, the shank tip's width + 3, 0.6 len)): a foot is a capsule along u, so
//                  without a width across it would be an ankle-wide dot in those views
//   splay          the foot sits this much further out in z (insect and spider legs)
//   home           foot u offset at rest: one number for both of a pair, or [near, far] for a staggered stand
//   far { dim, ramp }   the limb on the FAR side of the body (the mirrored twin of a pair; an unpaired limb rooted at
//                  −z): `dim` steps darker (default 2 when the limb's joint radius is under 3 px, else 1) or a ramp
//                  of its own. Thin limbs that cross need two steps or another hue between near and far, or they
//                  fuse into one shape; on a ramp of 3–4 colours two steps down is the ramp's darkest tone, flat.
//                  Parts: limb<k> near, limb<k>B the far one (while the view has a far side), and on such a limb
//                  limb<k>M (one step down) for a limb that is behind the body without being the far one: both legs
//                  seen from the back. A limb with no far instance (unpaired, z ≥ 0) uses limb<k>B, one step down,
//                  behind the body. Two unpaired legs at ±z are a pair to the limb-split rule (fig.rig.pairs)
//   extend         px the fore part may telescope to reach a far hand target (drawn as nested tubes with collars)
//   ramp / finish / pattern / footRamp   materials; `trim` (plan option) colours knee caps and collars
// HEAD: `neck` is a radius (one straight capsule from the body) or { r, bend }: bend px the neck bows along u at its
// middle, or [b1, b2] at a third and two thirds (an S). `snout: { len, r, drop, ramp, front }`: from the side a
// capsule along u; toward the front it hangs down from the face by `front` × len (default 0.35), a wedge under the
// eye line, not a disc on the face; from behind it is drawn BEHIND the head (part `snoutB`). EYES sit centred on their
// spot (u, v on the head, z ± spread) and are pulled inside the head's outline; keep
// spread + w / 2 ≤ head.ru × head.across − 1, and clear of the snout's radius.
// GAIT: { table, stance, halfStride, lift, bob, hop, stagger, smooth }. The body rides in WHOLE px: the walk bob (`bob`
// px), `pose.bob`, the crouch drop and the hop arc are rounded together, feet step in whole px, the breath lifts the
// body's top in held 1 px steps and the head's look / nod offsets are whole px, so J.* anchors move in whole px and
// small rigid parts hung on them (marks, buckles, straps, seals) keep one silhouette; give those parts whole-px
// offsets from J. `smooth: true` turns the rounding off (a large close-up body that should roll; under 80 px the
// figure check reports it). `stagger`: px the near foot of a pair stands ahead and the far foot behind in 'stand'
// and 'crouch' (default the foot's radius, at least 1; 0 = feet side by side, the far leg hidden in a strict profile).
// SCALE: `scale: k` multiplies every rest number above (body, head, eyes, limbs, the gait numbers you give) and hands
// patterns the unscaled coordinates: design at one size, draw at another. `add` and J work in the scaled px (R.scale).
// POSE (R.pose, mutate in place):
//   mode 'stand' | 'walk' | 'crouch'      stride  walk phase 0..1      halfStride  px (default gait.halfStride)
//   lift    px a swinging foot rises (NaN = gait.lift): a high step or a tuck without a second rig
//   feet    Float64Array, two numbers per LEG instance (near, far, near, far …): u offset from the foot's rest place
//           and v height above the ground; NaN = the mode places that foot. A one-leg rest: feet[2] = 0, feet[3] = 12
//   yaw (radians, VIEWS) or turn      dx  sub-pixel x      sy  squash      lean  shear
//   breath −1..1      bob  px up      crouch 0..1 (the body drops 30 % of its height)
//   look  px the head shifts forward      nod  radians      blink 0 | 1
//   hands   two numbers per arm instance, rest space (NaN = the arm hangs)      swing  arm swing while walking, rad (0.35)
// VIEWS: R.pose.yaw (radians; VIEWS in sheet.js) or R.pose.turn. Every limb is drawn behind or in front of the
// body by its depth in that view (fig.depth): from the front the hind legs go behind and the forelegs in front, from
// the back the reverse, and the head goes behind the body; an eye shows while its spot faces the camera.
// DRAW ORDER of one build (later shapes cover earlier ones; `add(fig, J, layer)` is called once per layer):
//   add 'back' → the limbs behind the body in this view → [neck, head, snout, add 'head' when the head is behind the
//   body] → body → add 'body' → [neck, head, snout, add 'head' when the head is in front] → the limbs in front →
//   add 'front'. The 'head' layer follows the head. A part that belongs to the back (a shell, a pack) is drawn in
//   'back', and in 'front' while fig.front < −0.2. Inside one add call your own shapes cover each other in call order.
// J (after build): bodyU/V, headU/V, and per limb instance hipU/V/Z, jointU/V, tipU/V/Z: anchors for tools, lights
// and chains (fig.z(J.tipZ[i]) then R.at(J.tipU[i], J.tipV[i], out)). They move in whole px (GAIT above).
// BOXES: draw(r, x, y, z, name) reports the actor box under `name` for this call (default the `name` option): one rig
// drawn in several sheet cells names a box per cell, `<name>:<view>`. `shadow: 'full'` draws the whole contact
// ellipse (a floor seen from above); the default stays on the floor from the ground row down; false = none.
//
// Deterministic, Node-import-safe. Nothing is kept from tick to tick (typed scratch, hoisted styles); a build() does make short-lived heap numbers
// (about 1.5 KB per figure, measured: floats handed to its shape calls are boxed where a call is not inlined).

import { createFigure } from './figure.js';
import { footCycle, legPhase, createFootSample, GAITS } from './gait.js';
import { contactShadow } from './shadow.js';
import { actorBoxFrom } from './sheet.js';
import { liveStyle } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';
import { unitOf } from '../core/scale.js';

const TAU = Math.PI * 2;

/**
 * @typedef {Object} PlanMass
 * @property {ArrayLike<number>} ramp   dark → light
 * @property {number} [u]   centre: the body's from the root (default 0); the head's from the body centre
 * @property {number} [v]   centre height: the body's above the ground; the head's from the body centre
 * @property {number} ru @property {number} rv   half depth (along u) and half height, rest px
 * @property {number} [across]   width across / depth (default 1.2 body, 1 head): 1.4 squat, 0.6 a narrow keel
 * @property {number} [tilt]     radians
 * @property {'matte' | 'metal' | 'gloss'} [finish] @property {number} [base]
 * @property {((u: number, v: number) => number) | null} [pattern]
 */

/**
 * @typedef {Object} PlanLimb
 * @property {'leg' | 'arm'} kind
 * @property {[number, number, number]} at      root (u, v, z) from the body centre
 * @property {[number, number]} len             bone lengths
 * @property {number} bend                      +1 the joint points forward, −1 backward
 * @property {[number, number, number]} r       radii root, joint, tip
 * @property {ArrayLike<number>} ramp
 * @property {boolean} [pair]                   mirror to −z (default true)
 * @property {[number, number] | [number, number, number]} [foot]   foot or claw: length forward, radius, width
 *                                              across (seen from the front and back; default from the radius)
 * @property {{ dim?: number, ramp?: ArrayLike<number> }} [far]   the far-side instance (a pair's twin, an unpaired
 *                                              limb at −z): steps darker (default 2 for a thin limb, joint radius
 *                                              under 3 px; else 1) or its own ramp
 * @property {ArrayLike<number>} [footRamp]
 * @property {number} [hand]                    hand radius (arms)
 * @property {number} [splay]                   the foot sits this much further out in z
 * @property {number | [number, number]} [home]   foot u offset from the root at rest; [near, far] staggers a pair
 * @property {number} [extend]                  px the fore part may telescope (arms)
 * @property {boolean} [caps]                   a cap on the joint in the trim ramp
 * @property {'matte' | 'metal' | 'gloss'} [finish]
 * @property {((u: number, v: number) => number) | null} [pattern]
 */

/**
 * @typedef {Object} PlanOptions
 * @property {number} outline
 * @property {PlanMass & { v: number }} body
 * @property {(PlanMass & { neck?: number | { r: number, bend?: number | [number, number] },
 *   snout?: { len: number, r: number, drop?: number, ramp?: ArrayLike<number>, front?: number } }) | null} [head]
 *           neck: a radius, or { r, bend } (px it bows along u: one number, or [a third up, two thirds up]);
 *           snout.front: share of len it hangs down seen from the front (default 0.35)
 * @property {{ u: number, v: number, spread?: number, w?: number, h?: number, color?: number, emis?: number, emisGI?: number, glint?: number }} [eyes]
 *           on the head (or the body without one), from its centre; spread 0 = one eye on the centre line; glint = a
 *           1 px catch-light colour in the eye's corner toward the light (eyes 2 px or more); emis glows (emisGI
 *           default 0: it lights nothing; carry a light, characters.md §11, for a lamp that lights the room)
 * @property {PlanLimb[]} [limbs]
 * @property {{ table?: ReadonlyArray<number>, stance?: number, halfStride?: number, lift?: number, bob?: number, hop?: boolean,
 *   stagger?: number, smooth?: boolean }} [gait]   stagger: px the feet of a pair stand apart in u at rest (default the
 *           foot's radius, ≥ 1); smooth: true = no whole-px rounding of the body's ride (large close-up bodies)
 * @property {number} [scale]                   multiplies every rest number (default 1); patterns keep the unscaled (u, v)
 * @property {ArrayLike<number>} [trim]         knee caps, collars
 * @property {[number, number]} [light] @property {number} [z] @property {string} [name]
 * @property {boolean | 'full'} [shadow]        the contact shadow: true (default) on the floor from the ground row down,
 *                                              'full' the whole ellipse centred on the ground row, false none
 * @property {[number, number]} [size]          grid override (default from the extents)
 * @property {Record<string, import('./body.js').ExtraPart>} [parts]
 * @property {(fig: import('./figure.js').Figure, J: PlanJoints, layer: 'back' | 'body' | 'head' | 'front') => void} [add]
 */

/**
 * @typedef {Object} PlanJoints
 * @property {number} n   limb instances
 * @property {number} bodyU @property {number} bodyV @property {number} headU @property {number} headV   they move in
 *           whole px from their rest places (unless gait.smooth)
 * @property {Float64Array} hipU @property {Float64Array} hipV @property {Float64Array} hipZ
 * @property {Float64Array} jointU @property {Float64Array} jointV
 * @property {Float64Array} tipU @property {Float64Array} tipV @property {Float64Array} tipZ
 * @property {Uint8Array} spec   which limbs[] entry each instance comes from
 */

/**
 * Nested tubes from (u0, v0, z0) to (u1, v1, z1): n segments, each a little thinner, with a collar ring (in `collar`,
 * or the same part) where one slides out of the next. A telescoping arm, a piston, an antenna, a spyglass.
 * @param {import('./figure.js').Figure} fig
 * @param {number} u0 @param {number} v0 @param {number} z0 @param {number} u1 @param {number} v1 @param {number} z1
 * @param {number} n segments (1–6) @param {number} r0 base radius @param {number} r1 tip radius
 * @param {number} part @param {number} [collar] part id of the rings (default: none)
 */
export function telescope(fig, u0, v0, z0, u1, v1, z1, n, r0, r1, part, collar = 0) {
  const k = n < 1 ? 1 : n > 6 ? 6 : n | 0;
  for (let i = 0; i < k; i++) {
    const a = i / k, b = (i + 1) / k + (i < k - 1 ? 0.04 : 0);   // segments overlap a little
    const r = r0 + (r1 - r0) * (k > 1 ? i / (k - 1) : 0);
    fig.capsuleZ(u0 + (u1 - u0) * a, v0 + (v1 - v0) * a, z0 + (z1 - z0) * a,
      u0 + (u1 - u0) * b, v0 + (v1 - v0) * b, z0 + (z1 - z0) * b, r, r * 0.92, part);
    if (collar && i > 0) fig.capsuleZ(u0 + (u1 - u0) * a, v0 + (v1 - v0) * a, z0 + (z1 - z0) * a,
      u0 + (u1 - u0) * (a + 0.02), v0 + (v1 - v0) * (a + 0.02), z0 + (z1 - z0) * (a + 0.02), r * 1.3, r * 1.3, collar);
  }
}

/**
 * The bone lengths a telescoping two-bone limb needs to reach a target: out[0] = l1, out[1] = the fore bone (l2 plus
 * up to `extend` when the target is beyond l1 + l2), out[2] = how far it telescoped (0..extend).
 * @param {number} l1 @param {number} l2 @param {number} extend @param {number} dist root → target
 * @param {Float64Array | number[]} out
 */
export function reachLengths(l1, l2, extend, dist, out) {
  const need = dist / 0.97 - l1 - l2, e = need <= 0 ? 0 : need > extend ? extend : need;
  out[0] = l1; out[1] = l2 + e; out[2] = e;
  return out;
}

/** a mass with every rest number × k; its pattern still reads the unscaled (u, v) @param {any} m @param {number} k */
function scaleMass(m, k) {
  const pf = m.pattern;
  return { ...m, u: (m.u ?? 0) * k, v: (m.v ?? 0) * k, ru: m.ru * k, rv: m.rv * k,
    pattern: pf ? (/** @type {number} */ u, /** @type {number} */ v) => pf(u / k, v / k) : null };
}

/** the options with every rest number × k (createPlan's `scale`) @param {PlanOptions} o @param {number} k @returns {PlanOptions} */
function scaleOptions(o, k) {
  const times = (/** @type {any} */ a) => (Array.isArray(a) ? a.map((x) => x * k) : a === undefined ? undefined : a * k);
  /** @type {any} */ const out = { ...o, scale: 1, body: scaleMass(o.body, k) };
  if (o.head) {
    const h = /** @type {any} */ (scaleMass(o.head, k)), nk = o.head.neck, sn = o.head.snout;
    if (nk !== undefined) h.neck = typeof nk === 'number' ? nk * k : { r: nk.r * k, bend: times(nk.bend) };
    if (sn) h.snout = { ...sn, len: sn.len * k, r: sn.r * k, drop: (sn.drop ?? 0) * k };
    out.head = h;
  }
  if (o.eyes) out.eyes = { ...o.eyes, u: o.eyes.u * k, v: o.eyes.v * k, spread: (o.eyes.spread ?? 0) * k,
    w: Math.max(1, Math.round((o.eyes.w ?? 1) * k)), h: Math.max(1, Math.round((o.eyes.h ?? 2) * k)) };
  if (o.limbs) out.limbs = o.limbs.map((sp) => {
    const pf = sp.pattern;
    return { ...sp, at: times(sp.at), len: times(sp.len), r: times(sp.r), foot: times(sp.foot), hand: times(sp.hand), splay: times(sp.splay),
      home: times(sp.home), extend: times(sp.extend), pattern: pf ? (/** @type {number} */ u, /** @type {number} */ v) => pf(u / k, v / k) : null };
  });
  if (o.gait) out.gait = { ...o.gait, halfStride: times(o.gait.halfStride), lift: times(o.gait.lift), bob: times(o.gait.bob), stagger: times(o.gait.stagger) };
  if (o.size) out.size = [Math.ceil(o.size[0] * k), Math.ceil(o.size[1] * k)];
  return out;
}

/**
 * @param {PlanOptions} o
 */
export function createPlan(o) {
  const K = o.scale ?? 1;
  if (K !== 1) o = scaleOptions(o, K);
  const body = o.body, head = o.head ?? null, specs = o.limbs ?? [], gt = o.gait ?? {};
  // the gait's px defaults (half stride 3, lift 2, bob 1 at 640 × 360) follow the frame (core/scale.js; `unit`
  // overrides); give your own from the body's leg length for a body that is large or small in its frame
  const UK = /** @type {any} */ (o).unit ?? unitOf();
  const table = gt.table ?? GAITS.biped, stance = gt.stance ?? 0.62, lift = gt.lift ?? Math.max(1, 2 * UK), bobA = gt.bob ?? Math.max(1, UK);
  const hop = gt.hop === true, smooth = gt.smooth === true;
  const bodyAcross = body.across ?? 1.2, headAcross = head?.across ?? 1;
  // ---- limb instances ----
  /** @type {number[]} */ const inst = [];
  specs.forEach((sp, k) => { inst.push(k); if (sp.pair !== false) inst.push(k); });
  const n = inst.length;
  if (n > 16) throw new Error('createPlan: at most 16 limb instances');
  const SIDE = new Float64Array(n), LEG = new Int8Array(n), ARM = new Int8Array(n);
  { let legI = 0, armI = 0; const seen = new Uint8Array(specs.length);
    for (let i = 0; i < n; i++) {
      const k = inst[i]; SIDE[i] = seen[k]++ ? -1 : 1;
      if (specs[k].kind === 'arm') { ARM[i] = armI++; LEG[i] = -1; } else { LEG[i] = legI++; ARM[i] = -1; }
    }
  }
  const nArms = ARM.reduce((m, a) => Math.max(m, a + 1), 0), nLegs = LEG.reduce((m, a) => Math.max(m, a + 1), 0);
  // the number of distinct foot phases: the body bobs once per support change
  const legPh = new Set(); for (let i = 0; i < Math.max(1, nLegs); i++) legPh.add(table[i % table.length]);
  const bobK = Math.max(1, legPh.size);
  // per limb spec: the foot's width across, its rest places (near, far) and the far twin's material
  const NS = specs.length, FA = new Float64Array(NS), HOME = new Float64Array(NS * 2);
  /** a limb whose joint is under 6 px thick: its far twin needs two steps between it and the near one */
  const thin = (/** @type {PlanLimb} */ sp) => sp.r[1] < 3;
  /** a limb with an instance on the far side of the body: a pair (its mirrored twin), or an unpaired limb rooted at −z */
  const hasFar = (/** @type {PlanLimb} */ sp) => sp.pair !== false || sp.at[2] < 0;
  /** a limb whose far instance has a material of its own choosing or needs the two-step split */
  const split = (/** @type {PlanLimb} */ sp) => hasFar(sp) && (thin(sp) || sp.far !== undefined);
  specs.forEach((sp, k) => {
    if (sp.foot) FA[k] = sp.foot[2] ?? Math.max(2 * sp.foot[1] + 2, 2 * sp.r[2] + 3, 0.6 * sp.foot[0]);
    const hm = sp.home, paired = sp.pair !== false && sp.kind !== 'arm';
    const st = paired && typeof hm !== 'object' ? gt.stagger ?? Math.max(1, Math.round(sp.foot ? sp.foot[1] : sp.r[2])) : 0;
    HOME[2 * k] = (typeof hm === 'object' ? hm[0] : hm ?? 0) + st; HOME[2 * k + 1] = (typeof hm === 'object' ? hm[1] : hm ?? 0) - st;
  });

  // ---- parts, back → front ----
  /** @type {Record<string, import('./figure.js').FigurePart>} */ const parts = {};
  const extra = o.parts ?? {};
  const layer = (/** @type {string} */ name) => { for (const k in extra) if ((extra[k].layer ?? 'front') === name) parts[k] = extra[k]; };
  const mat = (/** @type {any} */ m, /** @type {number} */ dim) => ({ ramp: m.ramp, dim, finish: m.finish, pattern: m.pattern ?? null, base: m.base });
  layer('back');
  // limb${k}B is the FAR instance's material (two steps under the near one on a thin limb): the mirrored twin of a
  // pair, or an unpaired limb rooted at −z. Such a limb also gets limb${k}M, one step down: a limb that is behind the
  // body without being on the far side (both legs from the back). A limb with no far instance keeps limb${k}B, one
  // step down, for behind the body
  specs.forEach((sp, k) => {
    parts[`limb${k}B`] = split(sp) ? { ...mat(sp, sp.far?.dim ?? (thin(sp) ? 2 : 1)), ramp: sp.far?.ramp ?? sp.ramp } : mat(sp, 1);
    if (split(sp)) parts[`limb${k}M`] = mat(sp, 1);
    if (sp.footRamp) parts[`foot${k}B`] = { ramp: sp.footRamp, dim: 1, finish: sp.finish };
  });
  if (o.trim) parts.trimB = { ramp: o.trim, dim: 1, finish: 'metal' };
  parts.body = mat(body, 0);
  layer('body');
  if (head) {
    // the snout seen from behind is its own part, declared BEHIND the head: the head covers it and takes no seam from it
    if (head.snout) parts.snoutB = { ramp: head.snout.ramp ?? head.ramp, dim: 1, finish: head.finish };
    parts.head = mat(head, 0);
    if (head.snout) parts.snout = { ramp: head.snout.ramp ?? head.ramp, finish: head.finish, join: head.snout.ramp ? undefined : 'head' };
  }
  layer('head');
  specs.forEach((sp, k) => {
    parts[`limb${k}`] = mat(sp, 0);
    if (sp.footRamp) parts[`foot${k}`] = { ramp: sp.footRamp, finish: sp.finish };
  });
  if (o.trim) parts.trim = { ramp: o.trim, finish: 'metal' };
  layer('front');

  // ---- grid size from the extents ----
  let ext = body.ru * Math.max(1, bodyAcross) + Math.abs(body.u ?? 0), top = body.v + body.rv;
  if (head) {
    ext = Math.max(ext, Math.abs(head.u ?? 0) + head.ru * Math.max(1, headAcross) + (head.snout ? head.snout.len : 0));
    top = Math.max(top, body.v + (head.v ?? 0) + head.rv);
  }
  for (let k = 0; k < NS; k++) {
    const sp = specs[k], L = sp.len[0] + sp.len[1] + (sp.extend ?? 0) + (sp.foot ? sp.foot[0] : 0);
    ext = Math.max(ext, Math.abs(sp.at[0]) + L, Math.abs(sp.at[2]) + (sp.splay ?? 0) + Math.max(L * 0.6, FA[k]));
    top = Math.max(top, body.v + sp.at[1] + L);
  }
  const GW = o.size ? o.size[0] : Math.ceil(ext * 2) + 14, GH = o.size ? o.size[1] : Math.ceil(top + lift * 3) + 12;
  const fig = createFigure({ size: [GW, GH], outline: o.outline, light: o.light ?? [-0.6, -0.8], parts, root: [GW >> 1, GH - 4] });
  const P = fig.part;
  const LB = new Uint8Array(NS), LM = new Uint8Array(NS), LF = new Uint8Array(NS), FB = new Uint8Array(NS), FM = new Uint8Array(NS), FF = new Uint8Array(NS), SPLIT = new Uint8Array(NS);
  specs.forEach((sp, k) => {
    SPLIT[k] = split(sp) ? 1 : 0;
    LB[k] = P[`limb${k}B`]; LM[k] = SPLIT[k] ? P[`limb${k}M`] : LB[k]; LF[k] = P[`limb${k}`];
    FB[k] = sp.footRamp ? P[`foot${k}B`] : LB[k]; FM[k] = sp.footRamp ? P[`foot${k}B`] : LM[k]; FF[k] = sp.footRamp ? P[`foot${k}`] : LF[k];
  });
  const TB = o.trim ? P.trimB : 0, TF = o.trim ? P.trim : 0;

  const zz = o.z ?? Z.ACTOR;
  const S_FIG = liveStyle({ z: zz, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  // a glowing eye glows but lights nothing (emisGI 0): an eye with emisGI above 0 lights a pale disc round the figure
  const S_EYE = liveStyle({ z: zz - 0.004, occ: 0, emis: o.eyes?.emis ?? 0, emisGI: o.eyes?.emisGI ?? 0, outline: null, shade: 'flat' });
  const ZS = new Float64Array([zz]);

  const pose = {
    /** @type {'stand' | 'walk' | 'crouch'} */ mode: 'stand',
    stride: 0, halfStride: gt.halfStride ?? 3 * UK, lift: NaN, yaw: NaN, turn: 1, dx: 0, sy: 1, lean: 0,
    breath: 0, bob: 0, crouch: 0, look: 0, nod: 0, blink: 0, swing: 0.35,
    hands: new Float64Array(Math.max(2, nArms * 2)).fill(NaN),
    /** two numbers per leg instance: u offset from the foot's rest place, v height above the ground (NaN = the mode's) */
    feet: new Float64Array(Math.max(2, nLegs * 2)).fill(NaN),
  };
  /** @type {PlanJoints} */
  const J = {
    n, bodyU: 0, bodyV: 0, headU: 0, headV: 0,
    hipU: new Float64Array(n), hipV: new Float64Array(n), hipZ: new Float64Array(n),
    jointU: new Float64Array(n), jointV: new Float64Array(n), tipU: new Float64Array(n), tipV: new Float64Array(n), tipZ: new Float64Array(n),
    spec: Uint8Array.from(inst),
  };
  const FR = { turn: 1, dx: 0, sy: 1, shear: 0, yaw: NaN };
  const FS = createFootSample(), A = new Float64Array(2), RL = new Float64Array(3);
  const DEP = new Float64Array(n), ORD = new Int8Array(n), BB = new Float64Array(4), HS = new Float64Array(4);
  const ex = o.eyes, eyes = { n: 0, x: new Int32Array(2), y: new Int32Array(2), on: new Uint8Array(2), h: ex?.h ?? 2, w: ex?.w ?? 1 };
  const eyeCol = ex?.color ?? o.outline, LX = new Float64Array(o.light ?? [-0.6, -0.8]);
  let mode = /** @type {string} */ ('stand');
  // the neck: a radius and up to two bows along u (a third and two thirds of the way up)
  const nk = head ? head.neck : undefined, neckR = typeof nk === 'object' ? nk.r : nk ?? 0;
  const nb = typeof nk === 'object' ? nk.bend : undefined;
  const NB = new Float64Array(typeof nb === 'object' ? [nb[0], nb[1], 2] : nb ? [nb, 0, 1] : [0, 0, 0]);

  // what the body says about itself for the view checks (readable.js): the parts by role and the last build's facts
  const legSpecs = specs.map((sp, k) => k).filter((k) => specs[k].kind !== 'arm');
  const FACT = new Float64Array([nLegs, 0, legSpecs.length > 0 && legSpecs.every((k) => !!specs[k].foot) ? 1 : 0]);
  const legNames = legSpecs.flatMap((k) => (SPLIT[k] ? [`limb${k}`, `limb${k}B`, `limb${k}M`] : [`limb${k}`, `limb${k}B`]));
  // the thin near / far pairs the limb-split rule reads: a mirrored pair is [limb k, limb k B]; an unpaired thin limb
  // on the far side goes with the unpaired limb of its kind on the near side whose root is nearest along u
  /** @type {Array<[string, string]>} */ const pairNames = [];
  specs.forEach((sp, k) => {
    if (!thin(sp)) return;
    if (sp.pair !== false) { pairNames.push([`limb${k}`, `limb${k}B`]); return; }
    if (!(sp.at[2] < 0)) return;
    let best = -1;
    specs.forEach((q, j) => {
      if (q.pair !== false || q.kind !== sp.kind || !(q.at[2] > 0)) return;
      if (best < 0 || Math.abs(q.at[0] - sp.at[0]) < Math.abs(specs[best].at[0] - sp.at[0])) best = j;
    });
    if (best >= 0) pairNames.push([`limb${best}`, `limb${k}B`]);
  });
  const headNames = head ? Object.keys(parts).filter((nm) => nm === 'head' || nm === 'snout' || nm === 'snoutB' || (extra[nm] && extra[nm].layer === 'head')) : ['body'];
  fig.rig = {
    legs: legNames,
    feet: legNames.map((nm) => { const k = Number(/\d+/.exec(nm)); return specs[k].footRamp ? (nm === `limb${k}` ? `foot${k}` : `foot${k}B`) : nm; }),
    head: headNames, face: head && head.snout ? ['snout', 'snoutB'] : [],
    pairs: pairNames,
    eyes: ex ? { want: (ex.spread ?? 0) > 0 ? 2 : 1, on: eyes.on, x: eyes.x, y: eyes.y, w: eyes.w, h: eyes.h } : null,
    v: FACT,
  };

  /** one limb instance i at its place; front: it is in front of the body in this view. Its material: the far one
   *  (limb${k}B) while it is the far instance of a split limb (a pair's mirrored twin, an unpaired limb at −z) in a
   *  view that has a far side, else by the body: the near material in front of it, one step down behind it */
  function limb(/** @type {number} */ i, /** @type {boolean} */ front) {
    const k = inst[i], sp = specs[k], ta = fig.turn < 0 ? -fig.turn : fig.turn;
    const far = SPLIT[k] === 1 && (SIDE[i] < 0 || sp.pair === false) && ta > 0.34;
    const part = far ? LB[k] : front ? LF[k] : LM[k], fpart = far ? FB[k] : front ? FF[k] : FM[k];
    const hu = J.hipU[i], hv = J.hipV[i], hz = J.hipZ[i];
    let tu = J.tipU[i], tv = J.tipV[i];
    const tz = J.tipZ[i];
    let l1 = sp.len[0], l2 = sp.len[1], ext2 = 0;
    if (sp.extend) {
      const d = Math.sqrt((tu - hu) * (tu - hu) + (tv - hv) * (tv - hv));
      reachLengths(l1, l2, sp.extend, d, RL); l2 = RL[1]; ext2 = RL[2];
    }
    fig.z(hz);
    if (ext2 > 0.5) {                                      // the upper bone, then the fore part as nested tubes
      fig.limbZ(hu, hv, hz, tu, tv, tz, l1, l2, sp.bend, sp.r[0], sp.r[1], sp.r[1], part);
      const ju = fig.joint.ju, jv = fig.joint.jv, eu = fig.joint.eu, ev = fig.joint.ev, jz = hz + (tz - hz) * 0.6;
      // repaint the fore bone as tubes over the plain capsule: 2–4 segments by how far it reaches
      telescope(fig, ju, jv, jz, eu, ev, tz, 2 + Math.min(2, Math.floor(ext2 / Math.max(2, sp.len[1] * 0.5))), sp.r[1], sp.r[2], part, front && !far ? TF : TB);
    } else fig.limbZ(hu, hv, hz, tu, tv, tz, l1, l2, sp.bend, sp.r[0], sp.r[1], sp.r[2], part);
    J.jointU[i] = fig.joint.ju; J.jointV[i] = fig.joint.jv; J.tipU[i] = tu = fig.joint.eu; J.tipV[i] = tv = fig.joint.ev;
    if (sp.caps && (TF || TB)) {
      const jz = hz + (tz - hz) * 0.6;
      fig.capsuleZ(fig.joint.ju, fig.joint.jv, jz, fig.joint.ju, fig.joint.jv, jz, sp.r[1] * 1.35, sp.r[1] * 1.35, front && !far ? TF : TB);
    }
    if (sp.foot) {
      fig.capsuleZ(tu - sp.foot[1] * 0.3, tv, tz, tu + sp.foot[0], tv - 0.2, tz + (sp.splay ? Math.sign(tz) * sp.foot[1] : 0), sp.foot[1], sp.foot[1] * 0.85, fpart);
      // toward the front and the back the capsule foreshortens to its radius: there the foot is a mass `across` px wide
      const af = fig.front < 0 ? -fig.front : fig.front;
      if (af > 0.75) {
        fig.z(tz); fig.solid(FA[k] / sp.foot[0]);
        fig.ellipse(tu + sp.foot[0] * 0.5, tv, sp.foot[0] * 0.5, sp.foot[1], fpart);
        fig.solid(0);
      }
    } else if (sp.hand) { fig.z(tz); fig.ellipse(tu, tv, sp.hand, sp.hand * 0.95, fpart); }
  }

  function build() {
    const p = pose;
    mode = p.mode;
    FR.turn = p.turn; FR.yaw = p.yaw; FR.dx = p.dx; FR.sy = p.sy; FR.shear = p.lean;
    fig.begin(FR);
    // ---- the body's height: crouch, walk bob, hop arc; one offset, rounded once (whole px unless gait.smooth) ----
    let off = p.bob - p.crouch * body.v * 0.3, hopLift = 0;
    const liftNow = p.lift === p.lift ? p.lift : lift;
    if (mode === 'walk') {
      if (hop) {
        footCycle(FS, legPhase(p.stride, table, 0), stance, p.halfStride, liftNow);
        hopLift = -FS.y * 1.6; off += hopLift;              // the whole body leaves the ground in the swing
      } else off += bobA * 0.5 * (1 - Math.cos(TAU * bobK * p.stride));
    }
    const offQ = smooth ? off : Math.round(off), fr = off - Math.round(off);
    FACT[1] = smooth ? (fr < 0 ? -fr : fr) : 0;
    const bu = body.u ?? 0, bv = body.v + offQ;
    // the breath: in held whole-px steps it lifts the body's top (the underside stays); smooth, the radius swells
    const br = smooth ? 0 : Math.round(p.breath * Math.max(1, body.rv * 0.04));
    const brv = smooth ? body.rv * (1 + p.breath * 0.04) : body.rv + br * 0.5;
    J.bodyU = bu; J.bodyV = bv;
    // ---- limb roots, targets, depth ----
    for (let i = 0; i < n; i++) {
      const k = inst[i], sp = specs[k], sd = SIDE[i];
      const hu = bu + sp.at[0], hv = bv + sp.at[1], hz = sp.at[2] * sd;
      J.hipU[i] = hu; J.hipV[i] = hv; J.hipZ[i] = hz;
      if (LEG[i] >= 0) {
        const g = LEG[i], pu = p.feet[2 * g], pv = p.feet[2 * g + 1], walk = mode === 'walk';
        // at rest the feet of a pair stand apart in u (HOME holds near and far); a walk starts from the spec's own home
        let fu = hu + (walk ? (HOME[2 * k] + HOME[2 * k + 1]) * 0.5 : HOME[2 * k + (sd < 0 ? 1 : 0)]), fv = (sp.foot ? sp.foot[1] : sp.r[2]) + 0.2;
        if (pu === pu && pv === pv) { fu = hu + (HOME[2 * k] + HOME[2 * k + 1]) * 0.5 + pu; fv += pv; }      // a foot target
        else if (walk) {
          footCycle(FS, legPhase(p.stride, table, g), stance, p.halfStride, liftNow);
          const du = FS.x, dv = hop ? hopLift * 0.5 - FS.y * 0.3 : -FS.y;
          fu += smooth ? du : Math.round(du); fv += smooth ? dv : Math.round(dv);
        }
        J.tipU[i] = fu; J.tipV[i] = fv; J.tipZ[i] = hz + sd * (sp.splay ?? 0);
      } else {
        const a = ARM[i];
        let tu = p.hands[2 * a], tv = p.hands[2 * a + 1];
        if (tu !== tu || tv !== tv) {                        // hang, and swing against the same-side leg
          const sw = (mode === 'walk' ? p.swing * Math.cos(TAU * p.stride + (sd > 0 ? Math.PI : 0)) : 0) + 0.12 * sd;
          const L = (sp.len[0] + sp.len[1]) * 0.94;
          tu = hu + Math.sin(sw) * L; tv = hv - Math.cos(sw) * L;
        }
        J.tipU[i] = tu; J.tipV[i] = tv; J.tipZ[i] = hz + sd * (sp.splay ?? 0);
      }
      DEP[i] = fig.depth(sp.at[0], hz); ORD[i] = i;
    }
    // sort the instances by depth (insertion sort, n ≤ 16)
    for (let i = 1; i < n; i++) {
      const v = ORD[i], d = DEP[v];
      let j = i - 1;
      while (j >= 0 && DEP[ORD[j]] > d) { ORD[j + 1] = ORD[j]; j--; }
      ORD[j + 1] = v;
    }
    if (o.add) o.add(fig, J, 'back');
    for (let j = 0; j < n; j++) { const i = ORD[j]; if (DEP[i] < -0.01) limb(i, false); }
    // ---- head position (its look and nod offsets in whole px) ----
    let hU = 0, hV = 0, headBehind = false;
    if (head) {
      const nod = Math.sin(p.nod) * head.ru * 0.3;
      hU = bu + (head.u ?? 0) + (smooth ? p.look : Math.round(p.look)); hV = bv + (head.v ?? 0) - (smooth ? nod : Math.round(nod));
      headBehind = fig.depth(head.u ?? 0, 0) < -0.5;
      J.headU = hU; J.headV = hV;
      HS[0] = hU; HS[1] = hV; HS[2] = bu; HS[3] = bv;
      if (headBehind) { headShapes(); if (o.add) o.add(fig, J, 'head'); }     // the 'head' layer follows the head
    }
    // ---- body ----
    fig.z(0); fig.solid(bodyAcross);
    fig.ellipse(bu, bv + br * 0.5, body.ru, brv, P.body, body.tilt ?? 0);
    fig.solid(0);
    if (o.add) o.add(fig, J, 'body');
    if (head && !headBehind) headShapes();
    if (o.add && !headBehind) o.add(fig, J, 'head');
    for (let j = 0; j < n; j++) { const i = ORD[j]; if (DEP[i] >= -0.01) limb(i, true); }
    fig.z(0);
    if (o.add) o.add(fig, J, 'front');
    fig.finish();
    // ---- eyes: each shows while its spot faces the camera; the rect is centred on the spot and kept inside the head ----
    eyes.n = 0;
    if (ex) {
      const cu = head ? hU : bu, cv = head ? hV : bv, sp = ex.spread ?? 0, cnt = sp > 0 ? 2 : 1;
      const ru = head ? head.ru : body.ru, hp = head ? P.head : P.body;
      fig.z(0); fig.at(cu, cv, A);
      const mid = Math.round(A[0]);                         // the head's centre column
      for (let e = 0; e < cnt; e++) {
        const z = e ? -sp : sp;
        fig.z(z); fig.at(cu + ex.u, cv + ex.v, A);
        let x = Math.round(A[0] - eyes.w * 0.5);
        const y = Math.floor(A[1]);
        let vis = fig.depth(ex.u + ru * 0.25, z) > -0.15 * ru;
        if (vis && !eyeInside(x, y, hp)) {
          // the nearest place wholly on the head: toward the centre column (off the outline), or up to 2 px out (off a snout)
          const dir = x + eyes.w * 0.5 > mid ? -1 : 1;
          for (let s = 1; s <= eyes.w + 2; s++) {
            if (eyeInside(x + s * dir, y, hp)) { x += s * dir; break; }
            if (s <= 2 && eyeInside(x - s * dir, y, hp)) { x -= s * dir; break; }
          }
        }
        if (e && eyes.n && eyes.x[0] === x) vis = false;      // two eyes on one spot are one eye
        eyes.x[e] = x; eyes.y[e] = y; eyes.on[e] = vis ? 1 : 0; if (vis) eyes.n++;
      }
      fig.z(0);
    }
  }

  /** is the eye rect at root-relative (x, y) wholly on inside cells of part hp (not on its outline, not off it)? */
  function eyeInside(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ hp) {
    const G = fig.G, W = G.w, pa = G.part;
    for (let j = 0; j < eyes.h; j++) for (let i = 0; i < eyes.w; i++) {
      const gx = x + i + G.ox, gy = y + j + G.oy;
      if (gx < 1 || gy < 1 || gx >= W - 1 || gy >= G.h - 1) return false;
      const c = gy * W + gx;
      if (pa[c] !== hp || pa[c - 1] === 0 || pa[c + 1] === 0 || pa[c - W] === 0 || pa[c + W] === 0) return false;
    }
    return true;
  }

  /** neck, head and snout (the frame is read from HS: no doubles cross the call) */
  function headShapes() {
    if (!head) return;
    const hU = HS[0], hV = HS[1], bu = HS[2], bv = HS[3];
    if (neckR) {
      // from 45 % of the way out of the body to the head: straight, or bowed along u through one or two via points
      const u0 = bu + (head.u ?? 0) * 0.45, v0 = bv + (head.v ?? 0) * 0.45, m = NB[2];
      fig.z(0);
      if (m === 0) fig.capsule(u0, v0, hU, hV, neckR, neckR * 0.9, P.head);
      else if (m === 1) {
        const mu = (u0 + hU) * 0.5 + NB[0], mv = (v0 + hV) * 0.5;
        fig.capsule(u0, v0, mu, mv, neckR, neckR * 0.95, P.head); fig.capsule(mu, mv, hU, hV, neckR * 0.95, neckR * 0.9, P.head);
      } else {
        const au = u0 + (hU - u0) / 3 + NB[0], av = v0 + (hV - v0) / 3, cu = u0 + ((hU - u0) * 2) / 3 + NB[1], cv = v0 + ((hV - v0) * 2) / 3;
        fig.capsule(u0, v0, au, av, neckR, neckR * 0.97, P.head); fig.capsule(au, av, cu, cv, neckR * 0.97, neckR * 0.93, P.head);
        fig.capsule(cu, cv, hU, hV, neckR * 0.93, neckR * 0.9, P.head);
      }
    }
    const sn = head.snout, back = fig.front < -0.2;
    // the snout: along u in profile; toward the front it hangs down from the face (a wedge under the eye line);
    // from behind it goes BEHIND the head, as its own part
    if (sn && back) snoutShape(hU, hV, P.snoutB);
    fig.z(0); fig.solid(headAcross);
    fig.ellipse(hU, hV, head.ru, head.rv, P.head, head.tilt ?? 0);
    fig.solid(0);
    if (sn && !back) snoutShape(hU, hV, P.snout);
  }

  /** @param {number} hU @param {number} hV @param {number} part */
  function snoutShape(hU, hV, part) {
    const sn = /** @type {NonNullable<NonNullable<PlanOptions['head']>['snout']>} */ (/** @type {any} */ (head).snout);
    const f = fig.front > 0 ? fig.front * fig.front * fig.front : 0, d = sn.drop ?? 0, hu = /** @type {any} */ (head).ru * 0.5;
    fig.capsule(hU + hu, hV - d, hU + hu + sn.len, hV - d - sn.len * (0.1 + (sn.front ?? 0.35) * f), sn.r, sn.r * 0.75, part);
  }

  /**
   * @param {any} r @param {number} x @param {number} y @param {number} [z] depth for this call (default the `z` option)
   * @param {string} [name] the actor box this call reports (default the `name` option): one name per sheet cell
   */
  function draw(r, x, y, z, name) {
    const rx = Math.round(x), ry = Math.round(y), b = r.batch, zn = z === undefined ? zz : z;
    if (zn !== ZS[0]) { ZS[0] = zn; S_FIG.z = zn; S_EYE.z = zn - 0.004; }
    b.style(S_FIG); fig.draw(b, rx, ry);
    if (eyes.n) {
      b.style(S_EYE);
      for (let e = 0; e < 2; e++) {
        if (!eyes.on[e]) continue;
        if (pose.blink) b.rect(rx + eyes.x[e], ry + eyes.y[e] + eyes.h - 1, eyes.w + 1, 1, o.outline);
        else {
          b.rect(rx + eyes.x[e], ry + eyes.y[e], eyes.w, eyes.h, eyeCol);
          if (ex && ex.glint !== undefined && eyes.w > 1) b.rect(rx + eyes.x[e] + (LX[0] < 0 ? 0 : eyes.w - 1), ry + eyes.y[e], 1, 1, ex.glint);
        }
      }
    }
    if (o.shadow !== false && r.fx) contactShadow(r.fx, rx, ry, body.ru * 2.2, zn + 0.004, 0, 0.5, 3, 0x000000, o.shadow === 'full');
    const nm = name ?? o.name;
    if (nm) actorBoxFrom(nm, fig, rx, ry, r.time ?? 0);
  }
  const at = (/** @type {number} */ u, /** @type {number} */ v, /** @type {Float64Array | number[]} */ out) => fig.at(u, v, out);
  const bounds = (/** @type {number} */ x, /** @type {number} */ y) => fig.bounds(Math.round(x), Math.round(y), BB);
  return { pose, J, fig, part: P, build, draw, at, bounds, eyes, scale: K, styles: { fig: S_FIG, eye: S_EYE } };
}
