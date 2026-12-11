// @ts-check
// Body plans: a parametric biped and a parametric four-legged body on createFigure. They are PLUMBING (the joints,
// the IK, the leg modes, the face and hand placement every figure rewrites), not characters: the look comes from
// the options (proportions, ramps, garment lengths, sleeves, hair) and from the extra parts you hang on them.
//
//   const R = createBiped({ H: 30, skin: SKIN, top: COAT, legs: CLOTH, hair: HAIR, outline: 0x0c0a10 });
//   // every frame (pure: set the pose fields from t, or from a controller in a game):
//   R.pose.legs = 'walk'; R.pose.stride = phase; R.pose.hands[0] = NaN;   // NaN = the arm hangs / swings
//   R.build();                                                            // pose → outline + form tones
//   R.draw(r, x, floorY);                                                 // figure, eye, contact shadow, actor box
//
// BIPED pose fields (R.pose, mutate in place; nothing is allocated per frame):
//   legs     'stand' | 'walk' | 'sit' | 'ride' | 'kneel' | 'free' (stand, for feet targets) | 'none' (hidden behind a
//            counter: no legs drawn)
//   feet     Float64Array [nearU, nearV, farU, farV]: foot targets in REST space, v = the sole's height above the
//            ground (0 = standing on it); NaN = the leg mode places the foot. Any mode takes them: tucked legs in a
//            jump, a foot on a step, a rung. crouch: px the hips drop (a landing, a wind-up; default 0). toe: 0..1 the
//            toes point down (in the air). air: px the root is above the ground (the contact shadow stays on the ground)
//   stride   walk phase 0..1 (stridePhase / loopPath.phase)          halfStride  px (default 0.18 H)
//   seat     hip height for 'sit' (default 0.26 H) and 'ride' (default 0: the root is the saddle)
//   bow      upper-body bend forward at the hips, radians (work at a bench 0.15–0.45)
//   lean     shear of the whole figure (speed)     turn  signed facing width (−1 left … 1 right)     dx  sub-pixel x
//   yaw      a VIEW instead of turn (radians, NaN = use turn): VIEWS.front / threeQuarter / side / threeQuarterBack /
//            back (sheet.js). Front: two eyes, the near arm on the far side; back: no face, hair over the head, no `over`
//   sy       squash      bob  px up (+) of everything above the hips      breath  −1..1: shoulders and head rise 1 px
//            while it is 0.5 or more (a held step, not a glide); under −1.5 they sink 1 px, so 3 × loopSway goes 2 px
//            from out to in: what a figure whose only motion is its breath needs to be seen to move at 1×
//   hands    Float64Array [nearU, nearV, farU, farV]: hand targets in REST space (u forward, v up, (0, 0) = the
//            ground between the feet); NaN = the arm hangs (and swings with the stride while walking)
//   look     px the head and eye shift forward (−1..1)       nod  head tilt, radians (+ = chin down)
//   blink    1 = eyes shut (sleep: keep it at 1)             swing  arm swing amplitude while walking, rad (0.4)
// Game states (run, jump with anticipation / rise / apex, fall, land, climb, idle) are in states.js: createStates(R)
// drives these fields from a controller's anim record, createHero(o) is the one-call hero (figure + states + cloth).
// A face that reads at 26–32 px: `face: true` (a lighter face patch, a white beside the eye, a mouth; R.faceMarks).
// After build(): R.J holds the joints in rest space (head, neck, hips, shoulders, elbows, hands, feet: index 0 near,
// 1 far) and R.at(u, v, out) turns a rest point into root-relative px, for props, lights and chains.
// R.draw(r, x, y, z?, name?) takes an optional depth per call (a figure that walks in front of a post and then behind
// it) and an optional actor-box name per call (one rig drawn in several sheet cells: `<name>:<view>` per cell).
// WHOLE PX: the body rides in whole px. The walk bob, `bob`, the breath and the head's `look` are rounded
// (the quadruped's walk bob, `lift`, `head` and breath too), so small rigid parts hung on J (a badge, a strap, a
// buckle) keep one silhouette while the figure moves; give them whole-px offsets. `smooth: true` (an option of both
// bodies) turns the rounding off for a large close-up body that should roll.
// VIEWS: toward the front and the back a shoe or a paw is a mass wider than the leg (along u it would be an
// ankle-wide dot); from behind the quadruped's muzzle goes behind its head. Both bodies set fig.rig (which parts are
// the head, the legs and the feet, where the eyes are): readable.js measures each view with it.
// NEAR AND FAR LIMBS: limbs whose joint is under 3 px in radius (a biped's legs under about 63 px of height, its arms
// under about 72 px, a quadruped's legs under about 68 px of length) get the far one two ramp steps down (legFar /
// shoeFar, armFar / handFar, legsFar / pawsFar) while the view has a far side, so the two do not fuse where they
// cross; from the front and the back that limb is legMid / shoeMid, armMid / handMid (legsMid / pawsMid), one step
// down. Thicker limbs keep one step and have no Mid parts. fig.rig.pairs names the thin pairs (the limb-split rule).
//
// QUADRUPED: createQuadruped({ L, coat, … }) with R.pose.mode 'stand' | 'walk' | 'sit' | 'lie' | 'curl' (asleep,
// curled), stride, breath, ear (0..1 twitch), tail (−1..1 swing), head (−1 down … 1 up), look, blink, turn, yaw, dx, sy.
// Its breath (−1..1) lifts the back in held whole-px steps, 2 px from out to in on a small body (the belly stays):
// under 2 px a breath does not read at 1×.
//
// Extra parts: `parts: { cap: { ramp: CAP, layer: 'head' } }` and `add(fig, J, layer)` draws them; layers in draw order
// are 'back' (behind the far arm: packs, capes, far-hand props), 'body' (over the torso: straps, sashes, aprons),
// 'head' (hats, hoods, ears, horns) and 'front' (in the near hand: tools, cups, reins). The quadruped has 'back',
// 'body', 'head' and 'front' too.
//
// Deterministic, Node-import-safe. Nothing is kept from tick to tick (typed scratch, hoisted styles); a build() does make short-lived heap numbers
// (about 1.5 KB per figure, measured: floats handed to its shape calls are boxed where a call is not inlined).

import { createFigure } from './figure.js';
import { unitOf } from '../core/scale.js';
import { createWalk, walkAt } from './actors.js';
import { contactShadow } from './shadow.js';
import { actorBoxFrom } from './sheet.js';
import { FACE_MIN_H } from './readable.js';
import { liveStyle } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';

const TAU = Math.PI * 2;
/** @typedef {import('./figure.js').FigurePart & { layer?: 'back' | 'body' | 'head' | 'front' }} ExtraPart */
/** @typedef {'back' | 'body' | 'head' | 'front'} Layer */

/**
 * @typedef {Object} BipedOptions
 * @property {number} [H]                 standing height px (default 30); every size below is a share of H
 * @property {ArrayLike<number>} skin     ramps dark → light (0xRRGGBB), 4–6 steps each
 * @property {ArrayLike<number>} top      the upper garment (and its sleeves)
 * @property {ArrayLike<number>} [legs]   trousers / skirt / bare legs (default: top)
 * @property {ArrayLike<number>} [shoes]  (default: legs, one step darker)
 * @property {ArrayLike<number>} [hair]   hair ramp; leave out for a bald head or a hat drawn in `add`
 * @property {ArrayLike<number>} [over]   a front panel over the top: apron, vest, tabard, bib
 * @property {number} outline             the 1 px silhouette colour (also the eye)
 * @property {number} [head]              head height / H (default 0.3; adult 0.2–0.24, small or cute 0.3–0.36)
 * @property {number} [build]             width factor of shoulders and hips (default 1; 0.8 slight … 1.3 broad)
 * @property {number} [hem]               where the top ends, share of H (default 0.36; 0.42 short jacket, 0.05 robe)
 * @property {'long' | 'short'} [sleeve]  'short' shows the forearm in skin (default 'long')
 * @property {number} [hairLen]           hair below the jaw at the back, share of H (default 0: a cap of hair)
 * @property {boolean} [belt]             a dark band at the waist (default false)
 * @property {number} [folds]             crease lines on the top garment, 0–4 (default 2)
 * @property {[number, number]} [overSpan] top and bottom of `over`, share of H (default [0.6, hem − 0.05])
 * @property {[number, number]} [light]   direction TO the key light, screen space (default [−0.6, −0.8])
 * @property {number} [z]                 depth (default Z.HERO; Z.ACTOR for figures that are not the hero)
 * @property {number} [below]             px of grid room under the root, for 'ride' legs (default 0.45 H)
 * @property {boolean | 'full'} [shadow]  contact shadow under the feet in draw (default true: on the floor from the
 *                                        ground row down; 'full' the whole ellipse; off for 'ride')
 * @property {string} [name]              actor box name reported in draw (default none; draw's 5th argument per call)
 * @property {boolean} [smooth]           true: no whole-px rounding of bob, breath and look (close-up bodies)
 * @property {Record<string, ExtraPart>} [parts]   extra parts, each with a `layer`
 * @property {(fig: import('./figure.js').Figure, J: BipedJoints, layer: Layer) => void} [add]   draws the extra parts
 * @property {(fig: import('./figure.js').Figure, J: BipedJoints) => void} [drawHead]   replaces the head, nose and hair:
 *                                        draw your own head (an animal's, a helmet, a mask) round J.headU / headV / headR;
 *                                        fig.front tells the view. Declare its parts with layer 'head'
 * @property {boolean} [eyes]             draw the eyes (default true; false when drawHead draws its own)
 * @property {number} [brow]              a 2 × 1 px brow over each eye in this colour (the hair's darkest step or the
 *                                        outline): the face still reads when a strong coloured key flattens the skin
 * @property {boolean | FaceOptions} [face]   a face that reads at 26–32 px (default off): the front of the head becomes
 *                                        a face patch `lift` steps lighter than the rest of the skin (its edge under the
 *                                        hair takes the skin's darkest step: the hair line), the eye gets a white beside
 *                                        it and a 1 px mouth sits under it: skin, lit skin, hair line, eye, white = 4–5
 *                                        tones in a 9 px head. Use a head share ≥ 0.3 with it (R.faceMarks lists the marks)
 */

/**
 * @typedef {Object} FaceOptions
 * @property {number} [lift]            steps the face patch is lighter than the head's skin (default 1)
 * @property {number} [eye]             eye colour (default the outline)
 * @property {number | false} [white]   the 1 px white behind the pupil (default the skin's lightest step; false = none)
 * @property {number | false} [mouth]   a 1 px mouth under the eye (default the skin's second-darkest step; false = none)
 */

/**
 * @typedef {Object} BipedJoints  rest space (u forward, v up) after the pose; index 0 = near, 1 = far
 * @property {number} H @property {number} headU @property {number} headV @property {number} headR   head centre, v-radius
 * @property {number} neckU @property {number} neckV @property {number} hipU @property {number} hipV
 * @property {number} chestU @property {number} chestV
 * @property {Float64Array} shU @property {Float64Array} shV @property {Float64Array} elU @property {Float64Array} elV
 * @property {Float64Array} handU @property {Float64Array} handV @property {Float64Array} footU @property {Float64Array} footV
 * @property {number} bow  the upper-body bend used (radians)
 * @property {number} sz   lateral half-width of the shoulders (rest px; the arms sit at z ±sz) @property {number} hz  of the hips
 */

/**
 * A parametric biped: a figure of any proportions that stands, walks, sits, rides, kneels or works at a bench.
 * @param {BipedOptions} o
 */
export function createBiped(o) {
  const H = o.H ?? Math.max(6, Math.round(30 * unitOf())), hs = o.head ?? 0.3, bw = o.build ?? 1;
  const top = o.top, legsR = o.legs ?? top, skin = o.skin;
  const shoes = o.shoes ?? legsR;
  const below = Math.ceil(o.below ?? H * 0.45);
  const hr = (hs * H) / 2, hu = hr;                       // head v-radius / u-radius
  const hipV0 = (H - 2 * hr) * 0.47 + 0.5, shV0 = H - 2 * hr - 0.01 * H;
  const hemV = Math.max(0.5, (o.hem ?? 0.36) * H), waistV = Math.max(hipV0 + 0.04 * H, hemV + 0.02 * H);
  const sw = 0.17 * H * bw, hw = 0.14 * H * bw, flare = Math.max(0, hipV0 - hemV) * 0.28;
  const la = 0.155 * H + 0.4, ll = (hipV0 - 0.4) * 0.505;           // arm bone; leg bone: legs almost straight standing
  const rArm = Math.max(1, 0.046 * H), rHand = Math.max(1.1, 0.05 * H), rLeg = Math.max(1, 0.056 * H);
  const rShoe = Math.max(1, 0.042 * H);
  const thinLegs = rLeg * 0.85 < 3, farDim = thinLegs ? 2 : 1;
  const thinArms = rArm * 0.9 < 3, farArm = thinArms ? 2 : 1;
  const nFolds = Math.max(0, Math.min(4, o.folds ?? 2));
  const ov = o.overSpan ?? [0.6, (o.hem ?? 0.36) - 0.05];
  const shortSleeve = o.sleeve === 'short';
  // lateral places seen from the front: the arms hang just outside the torso (its half-width there ≈ sw), the legs
  // under the hips
  const szL = sw + Math.max(1, 0.046 * H) * 0.9, hzL = hw * 0.62;
  const ez = hu * 0.45;                                    // eyes ± this across the face

  // ---- parts, back → front, extra parts inserted at their layer ----
  /** @type {Record<string, import('./figure.js').FigurePart>} */ const parts = {};
  const extra = o.parts ?? {};
  const layer = (/** @type {Layer} */ name) => { for (const k in extra) if ((extra[k].layer ?? 'front') === name) parts[k] = extra[k]; };
  // the bend and drop of the upper body, read by the garment pattern (rest space → un-bent rest space); kept in a typed
  // array because doubles in closure variables are boxed on every write
  const BS = new Float64Array([1, 0, 0, hipV0]);   // cos(bow), sin(bow), drop, hip height now
  const PU = new Float64Array(2);
  /** rest point of the drawn figure → the standing, unbent body (patterns stay on the cloth through bends) */
  const unbend = (/** @type {number} */ u, /** @type {number} */ v) => {
    const du = u, dv = v - BS[3];
    PU[0] = du * BS[0] - dv * BS[1]; PU[1] = du * BS[1] + dv * BS[0] + BS[3] - BS[2];
  };
  const FOLD = [-0.05, 0.06, -0.12, 0.1];
  const topPattern = (/** @type {number} */ u, /** @type {number} */ v) => {
    unbend(u, v); const a = PU[0], b = PU[1];
    if (b < hemV + 0.9) return -1;                                 // hem band: the garment's lower edge reads
    if (o.belt && Math.abs(b - waistV) < 0.06 * H) return -2;
    for (let k = 0; k < nFolds; k++) {                             // creases: short diagonal lines from the hem up
      const u0 = FOLD[k] * H, d = a - (u0 + (b - hemV) * (k & 1 ? 0.35 : -0.3));
      if (b < waistV + 0.04 * H && d > -0.45 && d < 0.45) return -1;
    }
    return 0;
  };
  layer('back');
  // thin limbs (knee or elbow under 6 px thick) cross as one shape unless the far one is two steps down; one step is
  // enough for thick ones. The far limb's material holds while the view has a far side; from the front and the back
  // the two stand side by side and that limb is armMid / handMid, legMid / shoeMid, one step down
  parts.armFar = { ramp: top, dim: farArm };
  parts.handFar = { ramp: skin, dim: farArm };
  if (thinArms) { parts.armMid = { ramp: top, dim: 1 }; parts.handMid = { ramp: skin, dim: 1 }; }
  parts.legFar = { ramp: legsR, dim: farDim };
  parts.shoeFar = { ramp: shoes, dim: o.shoes ? farDim : farDim + 1 };
  if (thinLegs) { parts.legMid = { ramp: legsR, dim: 1 }; parts.shoeMid = { ramp: shoes, dim: o.shoes ? 1 : 2 }; }
  parts.legNear = { ramp: legsR };
  parts.shoeNear = { ramp: shoes, dim: o.shoes ? 0 : 1 };
  parts.body = { ramp: top, pattern: topPattern };
  if (o.over) parts.over = { ramp: o.over, pattern: (u, v) => { unbend(u, v); return PU[1] < ov[1] * H + 0.9 ? -1 : 0; } };
  layer('body');
  parts.head = { ramp: skin };
  const faceO = o.face ? (o.face === true ? /** @type {FaceOptions} */ ({}) : o.face) : null;
  if (faceO) {
    const nS = skin.length, hb = nS <= 4 ? 1 : 2;
    parts.face = { ramp: skin, join: 'head', seam: false, base: Math.min(nS - 1, hb + Math.max(1, faceO.lift ?? 1)) };
  }
  if (o.hair) parts.hair = { ramp: o.hair };
  layer('head');
  parts.armNear = { ramp: top };
  parts.handNear = { ramp: skin };
  layer('front');

  const GW = Math.ceil(H * 1.7) + 12, GH = Math.ceil(H * 1.3) + 10 + below;
  const fig = createFigure({ size: [GW, GH], outline: o.outline, light: o.light ?? [-0.6, -0.8], parts, root: [GW >> 1, GH - 4 - below] });
  const P = fig.part;
  const W = createWalk({ stance: 0.62, halfStride: H * 0.18, lift: Math.max(1, H * 0.06), bob: 1 });
  const zz = o.z ?? Z.HERO;
  const S_FIG = liveStyle({ z: zz, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  const S_EYE = liveStyle({ z: zz - 0.004, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  const ZS = new Float64Array([zz]);                       // the depth the styles hold now

  const pose = {
    /** @type {'stand' | 'walk' | 'sit' | 'ride' | 'kneel' | 'free' | 'none'} */ legs: 'stand',
    stride: 0, halfStride: H * 0.18, seat: NaN, bow: 0, lean: 0, turn: 1, dx: 0, sy: 1, bob: 0, breath: 0,
    hands: new Float64Array([NaN, NaN, NaN, NaN]), look: 0, nod: 0, blink: 0, swing: 0.4, yaw: NaN,
    feet: new Float64Array([NaN, NaN, NaN, NaN]), crouch: 0, toe: 0, air: 0,
  };
  /** the sizes the poses are made of (rest px): arm and leg bone, standing hip and shoulder height, half widths */
  const dims = Object.freeze({ H, la, ll, hipV: hipV0, shV: shV0 - 0.05 * H, shNear: sw * 0.5, shFar: -sw * 0.6, sw, hw, headR: hr, shoe: rShoe });
  // face marks: the rects over the head drawn after the figure (root-relative px): eyes, the white, the mouth
  const FM = { n: 0, x: new Int16Array(8), y: new Int16Array(8), w: new Uint8Array(8), h: new Uint8Array(8), c: new Int32Array(8) };
  const capLift = faceO ? 0.6 : 0.42, capR = faceO ? 0.5 : 0.66;
  const faceEye = faceO && faceO.eye !== undefined ? faceO.eye : o.outline;
  const faceWhite = !faceO || faceO.white === false ? -1 : faceO.white ?? skin[skin.length - 1];
  const faceMouth = !faceO || faceO.mouth === false ? -1 : faceO.mouth ?? skin[Math.min(1, skin.length - 1)];
  /** @param {number} x @param {number} y @param {number} w @param {number} h @param {number} c */
  const mark = (x, y, w, h, c) => { const k = FM.n; if (k >= 8) return; FM.x[k] = x; FM.y[k] = y; FM.w[k] = w; FM.h[k] = h; FM.c[k] = c; FM.n = k + 1; };
  /** @type {BipedJoints} */
  const J = {
    H, headU: 0, headV: 0, headR: hr, neckU: 0, neckV: 0, hipU: 0, hipV: 0, chestU: 0, chestV: 0, bow: 0, sz: szL, hz: hzL,
    shU: new Float64Array(2), shV: new Float64Array(2), elU: new Float64Array(2), elV: new Float64Array(2),
    handU: new Float64Array(2), handV: new Float64Array(2), footU: new Float64Array(2), footV: new Float64Array(2),
  };
  const FR = { turn: 1, dx: 0, sy: 1, shear: 0, yaw: NaN }, A = new Float64Array(2), Q = new Float64Array(2);
  const US = new Float64Array(8), VS = new Float64Array(8);
  const eye = { x: 0, y: 0, h: 1, on: true }, eyeFar = { x: 0, y: 0, h: 1, on: false }, BB = new Float64Array(4);
  const showEyes = o.eyes !== false, smooth = o.smooth === true;
  let mode = /** @type {string} */ ('stand');
  // a shoe seen from the front or the back: wider than the leg, never so wide that the two meet
  const shoeAcross = Math.max(2 * rShoe, Math.min(2 * rShoe + 3, 2 * hzL - 1));
  // what the body says about itself for the view checks (readable.js)
  const EY = { want: showEyes ? 2 : 0, on: new Uint8Array(2), x: new Int32Array(2), y: new Int32Array(2), w: 1, h: 1 };
  const FACT = new Float64Array([2, 0, 1]);
  /** @type {Array<[string, string]>} */ const PAIRS = [];
  if (thinLegs) PAIRS.push(['legNear', 'legFar']);
  if (thinArms) PAIRS.push(['armNear', 'armFar']);
  fig.rig = {
    legs: thinLegs ? ['legNear', 'legFar', 'legMid'] : ['legNear', 'legFar'], feet: thinLegs ? ['shoeNear', 'shoeFar', 'shoeMid'] : ['shoeNear', 'shoeFar'],
    face: [], pairs: PAIRS, eyes: EY, v: FACT,
    head: Object.keys(parts).filter((nm) => nm === 'head' || nm === 'face' || nm === 'hair' || (extra[nm] && extra[nm].layer === 'head')),
  };
  const LEG_MID = thinLegs ? P.legMid : P.legFar, SHOE_MID = thinLegs ? P.shoeMid : P.shoeFar;
  const ARM_MID = thinArms ? P.armMid : P.armFar, HAND_MID = thinArms ? P.handMid : P.handFar;

  /** standing rest point → posed rest point (drop by the hip change, bend about the hips) */
  function up(/** @type {number} */ u, /** @type {number} */ v) {
    const du = u, dv = v + BS[2] - BS[3];
    Q[0] = du * BS[0] + dv * BS[1]; Q[1] = -du * BS[1] + dv * BS[0] + BS[3];
    return Q;
  }

  function build() {
    const p = pose;
    mode = p.legs;
    // legs and the hips
    let hipV = hipV0, bob = p.bob;
    if (mode === 'walk') { W.halfStride = p.halfStride; walkAt(W, p.stride); bob += W.body; }
    else if (mode === 'sit') hipV = Number.isNaN(p.seat) ? H * 0.26 : p.seat;
    else if (mode === 'ride') hipV = Number.isNaN(p.seat) ? 0 : p.seat;
    else if (mode === 'kneel') hipV = H * 0.3;
    if (p.crouch !== 0) hipV = Math.max(rShoe + 1, hipV - p.crouch);
    // the ride in whole px: the bob (walk + pose) is rounded, so everything above the hips moves in held steps (the
    // crouch is a pose's own depth, held per state: it is taken as given)
    const bobR = Math.round(bob);
    FACT[0] = mode === 'none' ? 0 : 2; FACT[1] = smooth ? Math.abs(bob - bobR) : 0;
    if (!smooth) bob = bobR;
    BS[3] = hipV; BS[2] = hipV - hipV0 + bob;
    BS[0] = Math.cos(p.bow); BS[1] = Math.sin(p.bow); J.bow = p.bow;
    J.hipU = 0; J.hipV = hipV;
    FR.turn = p.turn; FR.dx = p.dx; FR.sy = p.sy; FR.shear = p.lean; FR.yaw = p.yaw;
    fig.begin(FR);
    const front = fig.front;
    if (o.add) o.add(fig, J, 'back');

    // shoulders, hands (targets), elbows: arms first, the far one behind everything
    const br = smooth ? p.breath * 0.5 : Math.round(p.breath * 0.5 + 0.25);   // held: 1 px up while the breath is 0.5 or more
    const af = front < 0 ? -front : front;
    up(sw * 0.5, shV0 - 0.05 * H + br); J.shU[0] = Q[0]; J.shV[0] = Q[1];          // 3/4 view: the near arm on the front edge
    up(-sw * 0.6, shV0 - 0.05 * H + br); J.shU[1] = Q[0]; J.shV[1] = Q[1];         // the far arm on the back edge
    for (let i = 0; i < 2; i++) {
      let tu = p.hands[2 * i], tv = p.hands[2 * i + 1];
      if (Number.isNaN(tu) || Number.isNaN(tv)) {                 // hang (and swing with the stride)
        const sw0 = (mode === 'walk' ? p.swing * Math.cos(TAU * p.stride + (i ? 0 : Math.PI)) : 0) + (i ? -0.08 : 0.12);
        const a = sw0 - p.bow * 0.6;
        tu = J.shU[i] + Math.sin(a) * la * 1.9; tv = J.shV[i] - Math.cos(a) * la * 1.9;
      }
      J.handU[i] = tu; J.handV[i] = tv;
    }
    fig.z(-szL);
    if ((fig.turn < 0 ? -fig.turn : fig.turn) > 0.34) arm(1, P.armFar, P.handFar); else arm(1, ARM_MID, HAND_MID);   // the far arm while the view has a far side

    // legs
    if (mode !== 'none') {
      const ta = fig.turn < 0 ? -fig.turn : fig.turn;
      const legB = ta > 0.34 ? P.legFar : LEG_MID, shoeB = ta > 0.34 ? P.shoeFar : SHOE_MID;   // the far leg while the view has a far side
      for (let i = 1; i >= 0; i--) {
        const side = i ? -1 : 1;
        let fu = 0, fv = rShoe + 0.3, bend = 1;
        if (mode === 'stand' || mode === 'free') fu = side * 0.065 * H;
        else if (mode === 'walk') { fu = W.u[i] + side * 0.02 * H; fv += W.v[i]; }
        else if (mode === 'sit') { fu = (i ? 0.17 : 0.21) * H; }
        else if (mode === 'ride') { fu = (i ? 0.02 : 0.06) * H; fv = hipV - ll * 1.75; }
        else if (mode === 'kneel') {
          if (i === 0) { fu = -0.2 * H; fv = rShoe + 0.2; } else { fu = 0.2 * H; }
        }
        const tu = p.feet[2 * i], tv = p.feet[2 * i + 1];
        if (tu === tu && tv === tv) { fu = tu; fv = rShoe + 0.3 + tv; }      // a foot target (v = the sole above the ground)
        J.footU[i] = fu; J.footV[i] = fv;
        fig.z(i ? -hzL : hzL);
        fig.limb(side * 0.055 * H, hipV, fu, fv, ll, ll, bend, rLeg, rLeg * 0.85, rLeg * 0.75, i ? legB : P.legNear);
        const eu = fig.joint.eu, ev = fig.joint.ev;
        if (mode === 'kneel' && i === 0) fig.capsule(eu, ev, eu - 0.05 * H, ev, rShoe, rShoe, P.shoeNear);
        else {
          fig.capsule(eu - 0.01 * H, ev - 0.3, eu + 0.075 * H * (1 - 0.4 * p.toe), ev - 0.4 - p.toe * 0.075 * H, rShoe, rShoe * 0.9, i ? shoeB : P.shoeNear);
          if (af > 0.75) {                                          // toward the front and back the shoe is a mass across, not an ankle-wide dot
            fig.solid(shoeAcross / (0.085 * H));
            fig.ellipse(eu + 0.0325 * H, ev - 0.35, 0.0425 * H, rShoe, i ? shoeB : P.shoeNear);
            fig.solid(0);
          }
        }
      }
      // the seat of the trousers: one mass at the hips under the top
      if (hemV > hipV0 - 0.04 * H) { fig.z(0); fig.ellipse(0, hipV + 0.01 * H, hw * 0.8, 0.05 * H, P.legNear, 0); }
    }

    // torso: one soft mass, the top garment from the shoulders to the hem
    fig.z(0); fig.solid(1.15 * bw);                    // a torso is wider across than it is deep
    const hemNow = mode === 'sit' || mode === 'ride' || mode === 'kneel' ? Math.max(hemV, hipV0 - 0.02 * H) : hemV;
    const fl = mode === 'sit' || mode === 'ride' ? flare * 0.5 + 0.06 * H : flare;
    const sv = shV0 - 0.02 * H + br;
    up(-sw * 0.95, sv); US[0] = Q[0]; VS[0] = Q[1];
    up(sw * 0.8, sv); US[1] = Q[0]; VS[1] = Q[1];
    up(hw * 1.02, waistV); US[2] = Q[0]; VS[2] = Q[1];
    up(hw + fl + (mode === 'sit' ? 0.12 * H : 0), hemNow); US[3] = Q[0]; VS[3] = Q[1];
    up(-hw - fl * 1.1, hemNow); US[4] = Q[0]; VS[4] = Q[1];
    up(-hw * 1.05, waistV); US[5] = Q[0]; VS[5] = Q[1];
    fig.poly(US, VS, 6, P.body);
    up(-0.015 * H, shV0 - 0.06 * H + br); J.chestU = Q[0]; J.chestV = Q[1];
    fig.ellipse(Q[0], Q[1], sw * 1.02, 0.1 * H, P.body, -p.bow);  // round shoulders and chest
    if (o.over && front > -0.2) {                      // a front panel: not on the back
      const t0 = ov[0] * H, t1 = ov[1] * H;
      up(-0.01 * H, t0); US[0] = Q[0]; VS[0] = Q[1];
      up(sw * 0.85, t0); US[1] = Q[0]; VS[1] = Q[1];
      up(hw + flare + 0.03 * H, t1); US[2] = Q[0]; VS[2] = Q[1];
      up(-0.03 * H, t1); US[3] = Q[0]; VS[3] = Q[1];
      fig.poly(US, VS, 4, P.over);
    }
    fig.solid(0);
    if (o.add) o.add(fig, J, 'body');

    // neck and head: the head bends with the body, nods about the neck, keeps ≥ 85 % of its width through a turn
    up(0.01 * H, shV0 + br); J.neckU = Q[0]; J.neckV = Q[1];
    const nu = Q[0], nv = Q[1];
    const ha = p.bow * 0.6 + p.nod, hc = Math.cos(ha), hsn = Math.sin(ha);
    const ru = 0.02 * H + (smooth ? p.look * 0.6 : Math.round(p.look * 0.6)), rv = hr + 0.02 * H;   // head centre relative to the neck, before the nod
    const hU = nu + ru * hc + rv * hsn, hV = nv - ru * hsn + rv * hc;
    J.headU = hU; J.headV = hV; J.headR = hr;
    fig.capsule(nu, nv - 0.03 * H, nu + 0.005 * H, nv + 0.03 * H, Math.max(0.8, 0.045 * H), Math.max(0.8, 0.045 * H), P.body);   // a collar
    if (o.drawHead) o.drawHead(fig, J);
    else {
      fig.solid(0.95);
      fig.ellipse(hU, hV, hu, hr, P.head, -ha);
      if (H >= 20 && front < 0.8 && front > -0.2) {                 // a nose bump gives the face its direction (none from behind)
        const cu = hU + (hu * 0.86) * hc - (-hr * 0.2) * hsn, cv = hV - (hu * 0.86) * hsn + (-hr * 0.2) * hc;
        fig.capsule(cu, cv, cu + 0.03 * H * hc, cv - 0.03 * H * hsn, Math.max(0.6, 0.03 * H), 0.5, faceO ? P.face : P.head);
      }
      if (faceO && front > -0.2) {                                  // the face: the front of the head, lighter than the rest
        const k = front > 0 ? front : 0, fo = hu * 0.34 * (1 - k), fd = -hr * 0.1;
        const cu = hU + fo * hc + fd * hsn, cv = hV - fo * hsn + fd * hc;
        fig.ellipse(cu, cv, hu * (0.66 + 0.2 * k), hr * 0.8, P.face, -ha);
      }
      if (o.hair) {                                                 // a cap of hair over the top and back: the face reads as skin in front
        // seen from the front the face covers the cap's lower half: lift it to a hairline above the eyes
        // (with `face` the cap is shallower: the hair line sits above the eye and the back of the head keeps its hair)
        const fl = front > 0 ? front : 0, lift = capLift + 0.3 * fl;
        const cu = hU - hu * 0.32 * hc + hr * lift * hsn, cv = hV + hu * 0.32 * hsn + hr * lift * hc;
        fig.ellipse(cu, cv, hu * 0.86, hr * capR * (1 - 0.25 * fl), P.hair, -ha - 0.15);
        if (faceO && front >= -0.25 && fl < 0.7) fig.ellipse(hU - hu * 0.56 * hc, hV + hu * 0.56 * hsn + hr * 0.12, hu * 0.48 * (1 - fl), hr * 0.74, P.hair, -ha);
        if (front < -0.25) fig.ellipse(hU - hu * 0.1 * hc, hV + hr * 0.05, hu * 0.98, hr * 0.92, P.hair, -ha);   // the back of the head
        if ((o.hairLen ?? 0) > 0) {
          const L = (o.hairLen ?? 0) * H, bu = hU - hu * 0.6 * hc, bv = hV + hu * 0.6 * hsn;
          fig.capsule(bu, bv, bu - 0.04 * H - p.lean * 2, bv - hr * 0.3 - L, hu * 0.62, hu * 0.42, P.hair);
        }
      }
    }
    fig.solid(0);
    if (o.add) o.add(fig, J, 'head');

    // the near arm last: it reads over the body
    fig.z(szL); arm(0, P.armNear, P.handNear);
    fig.z(0);
    if (o.add) o.add(fig, J, 'front');
    fig.finish();

    // the eyes: 1 × 2 px (1 × 1 under 22 px), shut = 1 px lower; each one shows while its spot on the face turns toward
    // the camera (the near eye in profile, both from the front, none from the back)
    const eu = hU + hu * 0.42 * hc - (hr * 0.02) * hsn, ev = hV - hu * 0.42 * hsn + (-hr * 0.02) * hc;
    const eh = H >= 22 ? 2 : 1;
    fig.z(ez); fig.at(eu, ev, A); eye.x = Math.floor(A[0]); eye.y = Math.floor(A[1]); eye.h = eh;
    eye.on = showEyes && fig.depth(hu * 0.6, ez) > 0.05 * hu;
    fig.z(-ez); fig.at(eu, ev, A); eyeFar.x = Math.floor(A[0]); eyeFar.y = Math.floor(A[1]); eyeFar.h = eh;
    eyeFar.on = showEyes && front > 0.2 && fig.depth(hu * 0.6, -ez) > 0.05 * hu && eyeFar.x !== eye.x;
    fig.z(0);
    EY.on[0] = eye.on ? 1 : 0; EY.on[1] = eyeFar.on ? 1 : 0; EY.x[0] = eye.x; EY.y[0] = eye.y; EY.x[1] = eyeFar.x; EY.y[1] = eyeFar.y; EY.h = eh;
    FM.n = 0;
    if (faceO) faceMarks();
    else {                                                          // the plain eyes, listed for checks (figureCheck's `marks`)
      const sh = pose.blink ? 1 : 0;
      if (eye.on) mark(eye.x, eye.y + (sh ? eye.h - 1 : 0), 1, sh ? 1 : eye.h, o.outline);
      if (eyeFar.on) mark(eyeFar.x, eyeFar.y + (sh ? eyeFar.h - 1 : 0), 1, sh ? 1 : eyeFar.h, o.outline);
    }
  }

  /** is the grid cell at root-relative (x, y) the inside of the head's skin (face or head, not the outline)? */
  function skinAt(/** @type {number} */ x, /** @type {number} */ y) {
    const G = fig.G, gx = x + G.ox, gy = y + G.oy;
    if (gx < 0 || gy < 0 || gx >= G.w || gy >= G.h) return false;
    const i = gy * G.w + gx, q = G.part[i];
    return (q === P.face || q === P.head) && G.tone[i] !== 1;
  }

  /** the marks of the `face` option (after finish, from the eyes): pupil, white, mouth; each only where skin is drawn */
  function faceMarks() {
    const f = fig.facing, shut = pose.blink ? 1 : 0, profile = !eyeFar.on;
    for (let k = 0; k < 2; k++) {
      const e = k ? eyeFar : eye;
      if (!e.on) continue;
      if (shut) { mark(e.x, e.y + e.h - 1, 1, 1, faceEye); continue; }
      mark(e.x, e.y, 1, e.h, faceEye);
      // the white sits behind the pupil in profile (the eye looks the way the figure faces), outside it from the front
      const wx = profile ? e.x - f : e.x + (k ? f : -f);
      if (faceWhite >= 0 && H >= FACE_MIN_H && skinAt(wx, e.y + e.h - 1)) mark(wx, e.y + e.h - 1, 1, 1, faceWhite);
    }
    if (faceMouth >= 0 && H >= 26 && eye.on) {
      const mx = profile ? eye.x + f : (eye.x + (eyeFar.on ? eyeFar.x : eye.x)) >> 1, my = eye.y + eye.h + 1;
      if (skinAt(mx, my) && skinAt(mx, my + 1)) mark(mx, my, profile ? 1 : 2, 1, faceMouth);
    }
  }

  /** @param {number} i 0 near, 1 far @param {number} armP @param {number} handP */
  function arm(i, armP, handP) {
    fig.limb(J.shU[i], J.shV[i], J.handU[i], J.handV[i], la, la * 0.96, -1, rArm, rArm * 0.9, rArm * 0.8, armP);
    J.elU[i] = fig.joint.ju; J.elV[i] = fig.joint.jv;
    const eu = fig.joint.eu, ev = fig.joint.ev, ju = fig.joint.ju, jv = fig.joint.jv;
    if (shortSleeve) fig.capsule(ju + (eu - ju) * 0.2, jv + (ev - jv) * 0.2, eu, ev, rArm * 0.78, rArm * 0.72, handP);
    const dl = Math.sqrt((eu - ju) * (eu - ju) + (ev - jv) * (ev - jv)) || 1;
    // a hand is a round mass: at its lateral place it keeps its width toward the front and the back (an ellipse there
    // without `solid` is a plate seen edge-on)
    fig.solid(1);
    fig.ellipse(eu + ((eu - ju) / dl) * rHand * 0.45, ev + ((ev - jv) / dl) * rHand * 0.45, rHand, rHand * 0.95, handP);
    fig.solid(0);
  }

  /** @param {any} b @param {number} rx @param {number} ry @param {{ x: number, y: number, h: number }} e @param {number} side −1 the brow runs left, +1 right */
  function eyeMark(b, rx, ry, e, side) {
    if (!pose.blink) b.rect(rx + e.x, ry + e.y, 1, e.h, o.outline);
    else b.rect(rx + e.x - (side < 0 ? 1 : 0) * (e.h > 1 ? 1 : 0), ry + e.y + e.h - 1, e.h > 1 ? 2 : 1, 1, o.outline);
    if (o.brow !== undefined) b.rect(rx + e.x - (side < 0 ? 1 : 0), ry + e.y - (e.h > 1 ? 2 : 1), 2, 1, o.brow);   // a gap row, then the brow
  }

  /**
   * Draw at the root (x = between the feet, y = the ground row; for 'ride' the saddle point).
   * @param {any} r renderer (inside scene.render) @param {number} x @param {number} y
   * @param {number} [z] depth for this call (default the `z` option): walk in front of a prop, then behind it
   * @param {string} [name] the actor box this call reports (default the `name` option): one name per sheet cell
   */
  function draw(r, x, y, z, name) {
    const rx = Math.round(x), ry = Math.round(y), b = r.batch, zn = z === undefined ? zz : z;
    if (zn !== ZS[0]) { ZS[0] = zn; S_FIG.z = zn; S_EYE.z = zn - 0.004; }
    b.style(S_FIG); fig.draw(b, rx, ry);
    b.style(S_EYE);
    if (faceO) {
      for (let k = 0; k < FM.n; k++) b.rect(rx + FM.x[k], ry + FM.y[k], FM.w[k], FM.h[k], FM.c[k]);
      if (o.brow !== undefined && !pose.blink) {
        if (eye.on) b.rect(rx + eye.x - (fig.facing > 0 ? 1 : 0), ry + eye.y - (eye.h > 1 ? 2 : 1), 2, 1, o.brow);
        if (eyeFar.on) b.rect(rx + eyeFar.x - (fig.facing < 0 ? 1 : 0), ry + eyeFar.y - (eyeFar.h > 1 ? 2 : 1), 2, 1, o.brow);
      }
    } else {
      if (eye.on) eyeMark(b, rx, ry, eye, -fig.facing);          // the near eye's brow runs back (outward in a front view)
      if (eyeFar.on) eyeMark(b, rx, ry, eyeFar, fig.facing);
    }
    if (o.shadow !== false && mode !== 'ride' && r.fx) {
      const air = pose.air > 0 ? Math.round(pose.air) : 0;
      contactShadow(r.fx, rx, ry + air, H * (mode === 'sit' ? 0.6 : 0.5), zn + 0.004, air, 0.5, 3, 0x000000, o.shadow === 'full');
    }
    const nm = name ?? o.name;
    if (nm) actorBoxFrom(nm, fig, rx, ry, r.time ?? 0);
  }

  /** rest point → root-relative px (add the drawn root) */
  const at = (/** @type {number} */ u, /** @type {number} */ v, /** @type {Float64Array | number[]} */ out) => fig.at(u, v, out);
  /** the drawn box at root (x, y): [x, y, w, h] world px */
  const bounds = (/** @type {number} */ x, /** @type {number} */ y) => fig.bounds(Math.round(x), Math.round(y), BB);
  return { pose, J, fig, part: P, build, draw, at, bounds, eye, eyeFar, H, styles: { fig: S_FIG, eye: S_EYE }, dims, faceMarks: FM };
}

/**
 * @typedef {Object} QuadOptions
 * @property {number} [L]                body length px, chest to rump (default 24); height at the back ≈ 0.8 L (J.backV)
 * @property {ArrayLike<number>} coat    ramps dark → light
 * @property {ArrayLike<number>} [belly] a lighter underside / muzzle (default: coat)
 * @property {ArrayLike<number>} [dark]  paws, hooves, nose (default: coat, two steps darker)
 * @property {number} outline
 * @property {number} [legs]             leg length / L (default 0.42; long-legged 0.6, short 0.28)
 * @property {number} [girth]            body depth / L (default 0.42)
 * @property {number} [headSize]         head radius / L (default 0.17)
 * @property {number} [neck]             neck length / L (default 0.18)
 * @property {number} [snout]            muzzle length / head radius (default 0.9; 0.4 flat face, 1.6 long)
 * @property {'up' | 'flop' | 'round' | 'none'} [ears]  (default 'up')
 * @property {number} [earLen]           ear length / head radius (default 0.9)
 * @property {number} [tailLen]          tail length / L (default 0.45; 0 none)
 * @property {number} [tailW]            tail thickness / L (default 0.05; bushy 0.1)
 * @property {[number, number]} [light]
 * @property {number} [z]                default Z.ACTOR
 * @property {boolean | 'full'} [shadow] default true (on the floor from the ground row down; 'full' the whole ellipse)
 * @property {string} [name]             actor box name (draw's 5th argument per call)
 * @property {boolean} [smooth]          true: no whole-px rounding of the walk bob, lift, head, look and breath
 * @property {Record<string, ExtraPart>} [parts]
 * @property {(fig: import('./figure.js').Figure, J: QuadJoints, layer: Layer) => void} [add]
 */

/**
 * @typedef {Object} QuadJoints  rest space after the pose (u forward, v up, (0, 0) = the ground under the body)
 * @property {number} L @property {number} bodyU @property {number} bodyV @property {number} headU @property {number} headV
 * @property {number} headR @property {number} tailU @property {number} tailV @property {number} backV  top of the back
 */

/**
 * A parametric four-legged body: stands, walks, sits, lies, sleeps curled — and, with `pose.mode = 'free'`, takes any
 * pose a state machine writes: `pose.feet` (u forward, v up per leg, px from that leg's standing foot point; legs in
 * the order front near, front far, rear near, rear far), `pose.pitch` (rad, + = nose up: the leg roots, the head and
 * the tail turn with the body), `pose.lift` (px the body rides above its standing height, − = crouched). The run,
 * jump, slide, wall, climb and swim poses of bodyplan.js quadrupedPlan are written this way.
 * @param {QuadOptions} o
 */
export function createQuadruped(o) {
  const L = o.L ?? 24, coat = o.coat, belly = o.belly ?? coat, dark = o.dark ?? coat;
  const legH = (o.legs ?? 0.42) * L, girth = (o.girth ?? 0.42) * L, hr = (o.headSize ?? 0.17) * L;
  const neckL = (o.neck ?? 0.18) * L, snout = o.snout ?? 0.9, earLen = (o.earLen ?? 0.9) * hr, ears = o.ears ?? 'up';
  const tailL = (o.tailLen ?? 0.45) * L, tailW = Math.max(0.8, (o.tailW ?? 0.05) * L);
  const rb = girth / 2, bodyV0 = legH + rb * 0.75;
  const rLeg = Math.max(1, 0.055 * L), rPaw = Math.max(0.9, 0.045 * L);
  const thinLegs = rLeg * 0.8 < 3, farDim = thinLegs ? 2 : 1;
  /** @type {Record<string, import('./figure.js').FigurePart>} */ const parts = {};
  const extra = o.parts ?? {};
  const layer = (/** @type {Layer} */ name) => { for (const k in extra) if ((extra[k].layer ?? 'front') === name) parts[k] = extra[k]; };
  layer('back');
  parts.earFar = { ramp: coat, dim: 1 };
  parts.tail = { ramp: coat };
  // thin legs: the far pair two steps down while the view has a far side; from the front and the back legsMid / pawsMid
  parts.legsFar = { ramp: coat, dim: farDim };
  parts.pawsFar = { ramp: dark, dim: o.dark ? farDim : farDim + 1 };
  if (thinLegs) { parts.legsMid = { ramp: coat, dim: 1 }; parts.pawsMid = { ramp: dark, dim: o.dark ? 1 : 2 }; }
  parts.body = { ramp: coat };
  parts.under = { ramp: belly, join: 'body' };
  parts.legsNear = { ramp: coat };
  parts.pawsNear = { ramp: dark, dim: o.dark ? 0 : 2 };
  layer('body');
  parts.head = { ramp: coat };
  parts.muzzle = { ramp: belly, join: 'head' };
  parts.earNear = { ramp: coat };
  layer('head');
  layer('front');
  const GW = Math.ceil(L * 2.2) + 14, GH = Math.ceil(legH + girth + hr * 2 + neckL + earLen) + 14;
  const fig = createFigure({ size: [GW, GH], outline: o.outline, light: o.light ?? [-0.6, -0.8], parts, root: [GW >> 1, GH - 4] });
  const P = fig.part;
  const W = createWalk({ legs: 4, stance: 0.68, halfStride: L * 0.13, lift: Math.max(1, L * 0.07), bob: 1 });
  const zz = o.z ?? Z.ACTOR;
  const S_FIG = liveStyle({ z: zz, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  const S_EYE = liveStyle({ z: zz - 0.004, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  const ZS = new Float64Array([zz]);
  const lz = rb * 0.6, ezq = hr * 0.5;                      // legs and eyes across the body / face (front views)
  const pose = {
    /** @type {'stand' | 'walk' | 'sit' | 'lie' | 'curl' | 'free'} */ mode: 'stand',
    stride: 0, halfStride: L * 0.13, breath: 0, ear: 0, tail: 0, head: 0, look: 0, blink: 0, turn: 1, dx: 0, sy: 1, yaw: NaN,
    /** mode 'free': foot targets (u, v) x 4 legs, px from each leg's standing foot point (v up) */
    feet: new Float64Array(8),
    /** mode 'free': body pitch, rad (+ = nose up) · px the body rides above its standing height */
    pitch: 0, lift: 0,
  };
  /** @type {QuadJoints} */
  const J = { L, bodyU: 0, bodyV: 0, headU: 0, headV: 0, headR: hr, tailU: 0, tailV: 0, backV: 0 };
  const FR = { turn: 1, dx: 0, sy: 1, yaw: NaN }, A = new Float64Array(2), BB = new Float64Array(4);
  const eye = { x: 0, y: 0, h: 1, on: true }, eyeFar = { x: 0, y: 0, h: 1, on: false };
  const QS = new Float64Array(7);   // body u, v, half length, head u, v, ear twitch, tilt: shared with the helpers
  const legRest = Math.max(1, (bodyV0 - rb * 0.3 - rPaw - 0.2) * 0.54);   // a standing leg's segment length (free mode keeps it)
  let mode = /** @type {string} */ ('stand');
  const smooth = o.smooth === true;
  // a paw seen from the front or the back: wider than the leg, never so wide that a pair meets
  const pawAcross = Math.max(2 * rPaw, Math.min(2 * rPaw + 3, 2 * lz - 1));
  // what the body says about itself for the view checks (readable.js)
  const EY = { want: 2, on: new Uint8Array(2), x: new Int32Array(2), y: new Int32Array(2), w: 1, h: 1 };
  const FACT = new Float64Array([4, 0, 1]);
  fig.rig = {
    legs: thinLegs ? ['legsNear', 'legsFar', 'legsMid'] : ['legsNear', 'legsFar'], feet: thinLegs ? ['pawsNear', 'pawsFar', 'pawsMid'] : ['pawsNear', 'pawsFar'],
    face: ['muzzle'], pairs: thinLegs ? [['legsNear', 'legsFar']] : [], eyes: EY, v: FACT,
    head: Object.keys(parts).filter((nm) => nm === 'head' || nm === 'muzzle' || nm === 'earNear' || nm === 'earFar' || (extra[nm] && extra[nm].layer === 'head')),
  };

  const LEGS_MID = thinLegs ? P.legsMid : P.legsFar, PAWS_MID = thinLegs ? P.pawsMid : P.pawsFar;

  function build() {
    const p = pose;
    mode = p.mode;
    FR.turn = p.turn; FR.dx = p.dx; FR.sy = p.sy; FR.yaw = p.yaw;
    fig.begin(FR);
    const back = fig.front < -0.15;                           // seen from behind: the head goes behind the body
    if (o.add) o.add(fig, J, 'back');
    // the breath: smooth, the body's radius swells; else its TOP rises in held whole-px steps (the belly stays): on a
    // small body 2 px from out to in, the least that reads at 1×
    const brD = smooth ? 0 : Math.round(p.breath * Math.max(1, girth * 0.04));
    const br = smooth ? p.breath * Math.max(0.5, girth * 0.04) : brD * 0.5;
    let bU = 0, bV = bodyV0, tilt = 0, hU = 0, hV = 0, bob = 0;
    if (mode === 'walk') { W.halfStride = p.halfStride; walkAt(W, p.stride); bob = W.body; }
    else if (mode === 'sit') { bU = -0.12 * L; bV = legH * 0.55 + rb; tilt = 0.55; }
    else if (mode === 'lie') { bV = rb * 0.95; }
    else if (mode === 'curl') { bV = rb * 1.05; }
    else if (mode === 'free') { bob = p.lift; tilt = p.pitch; }
    // the ride in whole px (walk bob, free lift)
    const bobR = Math.round(bob);
    FACT[0] = mode === 'stand' || mode === 'walk' || mode === 'free' ? 4 : 0; FACT[1] = smooth ? Math.abs(bob - bobR) : 0;
    bV += smooth ? bob : bobR;
    const ruB = mode === 'curl' ? L * 0.4 : L * 0.5, rvB = (mode === 'curl' ? rb * 1.15 : rb) + br;
    const cV = bV + brD * 0.5;                                 // the body ellipse's centre: its underside does not breathe
    J.bodyU = bU; J.bodyV = bV; J.backV = cV + rvB;
    // head position
    const hl = smooth ? p.head * 0.22 * L : Math.round(p.head * 0.22 * L);
    if (mode === 'curl') { hU = bU + ruB * 0.72; hV = hr * 0.95; }
    else if (mode === 'lie') { hU = bU + L * 0.5; hV = bV + rb * 0.6 + neckL * 0.7 + hl * 0.5; }
    else if (mode === 'sit') { hU = bU + L * 0.42; hV = bV + rb * 1.6 + neckL + hl; }
    else if (mode === 'free') { const a = L * 0.55 + neckL * 0.35; hU = bU + a * Math.cos(tilt); hV = bV + rb * 0.55 + neckL + hl + a * Math.sin(tilt); }
    else { hU = bU + L * 0.55 + neckL * 0.35; hV = bV + rb * 0.55 + neckL + hl; }
    hU += smooth ? p.look * 0.5 : Math.round(p.look * 0.5);
    J.headU = hU; J.headV = hV;
    // far ear, tail
    fig.z(-hr * 0.6);
    QS[0] = bU; QS[1] = bV; QS[2] = ruB; QS[3] = hU; QS[4] = hV; QS[5] = p.ear; QS[6] = tilt;
    ear(-1, P.earFar);
    fig.z(0);
    if (tailL > 0) {
      const tu = bU - ruB * 0.92 * Math.cos(tilt), tv = bV + rb * 0.25 - ruB * 0.92 * Math.sin(tilt) * 0.6;
      J.tailU = tu; J.tailV = tv;
      if (mode === 'curl') {                                       // wrapped round the front of the body
        fig.capsule(tu, rb * 0.4, bU + ruB * 0.1, tailW * 0.9, tailW, tailW * 0.9, P.tail);
        fig.capsule(bU + ruB * 0.1, tailW * 0.9, bU + ruB * 0.55 + p.tail * 0.6, tailW * 0.9, tailW * 0.9, tailW * 0.7, P.tail);
      } else {
        const a = (mode === 'sit' || mode === 'lie' ? -0.15 : 0.55) + p.tail * 0.35, a2 = a + 0.35 + p.tail * 0.3;
        const mu = tu - Math.cos(a) * tailL * 0.5, mv = tv + Math.sin(a) * tailL * 0.5;
        if (mode === 'sit' || mode === 'lie') fig.capsule(tu, tv, tu - tailL * 0.45, tailW + 0.3, tailW, tailW * 0.8, P.tail);
        else {
          fig.capsule(tu, tv, mu, mv, tailW, tailW * 0.9, P.tail);
          fig.capsule(mu, mv, mu - Math.cos(a2) * tailL * 0.5, mv + Math.sin(a2) * tailL * 0.5, tailW * 0.9, tailW * 0.6, P.tail);
        }
      }
    }
    // far legs: their own material while the view has a far side
    if ((fig.turn < 0 ? -fig.turn : fig.turn) > 0.34) legs(1, P.legsFar, P.pawsFar); else legs(1, LEGS_MID, PAWS_MID);
    // body + underside
    if (back) headShapes(mode);
    fig.z(0); fig.solid((0.95 * rb) / ruB);                             // across the body ≈ its girth
    fig.ellipse(bU, cV, ruB, rvB, P.body, tilt);
    if (mode !== 'curl') fig.ellipse(bU + ruB * 0.15, bV - rvB * 0.55, ruB * 0.6, rvB * 0.4, P.under, tilt);
    if (mode === 'sit' || mode === 'lie') fig.ellipse(bU - ruB * 0.6, Math.max(rb * 0.8, bV - rb * 0.4), rb * 0.9, rb * 0.85, P.body);   // haunch
    fig.solid(0);
    legs(0, P.legsNear, P.pawsNear);
    if (o.add) o.add(fig, J, 'body');
    if (!back) headShapes(mode);
    if (o.add) o.add(fig, J, 'head');
    if (o.add) o.add(fig, J, 'front');
    fig.finish();
    const eh = L >= 28 ? 2 : 1;
    fig.z(ezq); fig.at(hU + hr * 0.45, hV + hr * 0.12, A); eye.x = Math.floor(A[0]); eye.y = Math.floor(A[1]); eye.h = eh;
    eye.on = !back && fig.depth(hr * 0.7, ezq) > 0.05 * hr;
    fig.z(-ezq); fig.at(hU + hr * 0.45, hV + hr * 0.12, A); eyeFar.x = Math.floor(A[0]); eyeFar.y = Math.floor(A[1]); eyeFar.h = eh;
    eyeFar.on = !back && fig.front > 0.2 && fig.depth(hr * 0.7, -ezq) > 0.05 * hr && eyeFar.x !== eye.x;
    EY.on[0] = eye.on ? 1 : 0; EY.on[1] = eyeFar.on ? 1 : 0; EY.x[0] = eye.x; EY.y[0] = eye.y; EY.x[1] = eyeFar.x; EY.y[1] = eyeFar.y; EY.h = eh;
    fig.z(0);
    // nose: the darkest step at the muzzle tip is drawn by draw()
    const sl = hr * snout;
    fig.at(hU + hr * 0.4 + sl + hr * 0.25, hV - hr * 0.35, A); nose.x = Math.floor(A[0]); nose.y = Math.floor(A[1]); nose.on = !back;
  }
  const nose = { x: 0, y: 0, on: true };

  /** neck, head, muzzle and near ear (before the body when seen from behind); the frame is read from QS (no doubles
   *  cross the call) @param {string} m */
  function headShapes(m) {
    const bU = QS[0], bV = QS[1], ruB = QS[2], hU = QS[3], hV = QS[4];
    fig.z(0);
    if (m !== 'curl') fig.capsule(bU + ruB * 0.7 * (m === 'free' ? Math.cos(QS[6]) : 1), bV + rb * 0.25 + (m === 'free' ? Math.sin(QS[6]) * ruB * 0.7 : 0), hU - hr * 0.2, hV - hr * 0.2, rb * 0.62, hr * 0.7, P.body);
    // from behind the muzzle is drawn BEFORE the head, so the head covers it: the back of a head has no face
    const sl = hr * snout, behind = fig.front < -0.2;
    if (sl > 0.3 && behind) fig.capsule(hU + hr * 0.4, hV - hr * 0.3, hU + hr * 0.4 + sl, hV - hr * 0.45, hr * 0.55, hr * 0.42, P.muzzle);
    fig.solid(0.95);
    fig.ellipse(hU, hV, hr * 1.05, hr * (m === 'curl' ? 0.85 : 1), P.head);
    fig.solid(0);
    if (sl > 0.3 && !behind) fig.capsule(hU + hr * 0.4, hV - hr * 0.3, hU + hr * 0.4 + sl, hV - hr * 0.45, hr * 0.55, hr * 0.42, P.muzzle);
    fig.z(hr * 0.6);
    ear(1, P.earNear);
    fig.z(0);
  }

  /** @param {number} side @param {number} part (the head and the twitch are read from QS: no doubles cross the call) */
  function ear(side, part) {
    if (ears === 'none') return;
    const hU = QS[3], hV = QS[4], tw = QS[5];
    const bu = hU - hr * (side > 0 ? 0.1 : 0.35), bv = hV + hr * 0.7, flick = tw * 0.6;
    if (ears === 'up') fig.capsule(bu, bv, bu - hr * 0.25 - flick * hr * 0.4, bv + earLen, hr * 0.32, hr * 0.12, part);
    else if (ears === 'round') fig.ellipse(bu - hr * 0.1, bv + hr * 0.25, hr * 0.42, hr * 0.38, part);
    else fig.capsule(bu, bv, bu - hr * 0.35, bv - earLen * (0.8 - flick * 0.4), hr * 0.32, hr * 0.26, part);
  }

  /** @param {number} i 0 near, 1 far @param {number} legP @param {number} pawP (the body frame is read from QS) */
  function legs(i, legP, pawP) {
    const m = mode, bU = QS[0], bV = QS[1], ruB = QS[2], af = fig.front < 0 ? -fig.front : fig.front;
    if (m === 'curl') {                                             // paws tucked under the front
      fig.z(i ? -lz : lz);
      fig.capsule(bU + ruB * 0.45, rPaw + 0.2, bU + ruB * 0.75, rPaw + 0.2, rPaw * 1.1, rPaw, pawP);
      return;
    }
    // leg roots: front at the chest, rear at the rump; each leg has a near and a far copy
    for (let k = 0; k < 2; k++) {                                   // k 0 front, 1 rear
      const leg = k * 2 + i;                                        // the walk's gait table: one phase per leg
      const front = k === 0, z = (i ? -lz : lz) + (front ? 0.5 : -0.5);
      fig.z(z);
      let ru = front ? bU + ruB * 0.55 : bU - ruB * 0.55, rv = bV - rb * 0.3;
      let fu = ru, fv = rPaw + 0.2;
      if (m === 'free') {
        // the roots turn with the body; each foot goes where the pose says, on legs of the standing length
        const ft = pose.feet, ct = Math.cos(QS[6]), sn = Math.sin(QS[6]), d = (front ? 1 : -1) * ruB * 0.55;
        fu += ft[leg * 2] + (i ? -0.5 : 0.5); fv += ft[leg * 2 + 1];
        ru = bU + d * ct; rv = bV - rb * 0.3 + d * sn;
        fig.limb(ru, rv, fu, fv, legRest, legRest, front ? 1 : -1, rLeg * (front ? 1 : 1.25), rLeg * 0.8, rLeg * 0.7, legP);
        paw(fig.joint.eu, fig.joint.ev, pawP, af);
        continue;
      }
      if (m === 'walk') { fu += W.u[leg] + (i ? -0.5 : 0.5); fv += W.v[leg]; }
      else if (m === 'stand') fu += (i ? -0.04 : 0.04) * L * (front ? 1 : -1);
      if (m === 'sit') {
        if (front) { ru = bU + ruB * 0.35; rv = bV; fu = ru + L * 0.06; }
        else { fig.capsule(bU - ruB * 0.35, rPaw + 0.2, bU - ruB * 0.05, rPaw + 0.2, rPaw * 1.1, rPaw, pawP); continue; }
      } else if (m === 'lie') {
        if (front) { fig.capsule(bU + ruB * 0.5, rLeg, bU + ruB * 1.05 + (i ? -1 : 0), rPaw, rLeg, rPaw, legP); fig.capsule(bU + ruB * 1.0 + (i ? -1 : 0), rPaw, bU + ruB * 1.15 + (i ? -1 : 0), rPaw, rPaw, rPaw, pawP); }
        continue;
      }
      const lh = Math.max(1, (rv - fv) * 0.54);
      fig.limb(ru, rv, fu, fv, lh, lh, front ? 1 : -1, rLeg * (front ? 1 : 1.25), rLeg * 0.8, rLeg * 0.7, legP);
      paw(fig.joint.eu, fig.joint.ev, pawP, af);
    }
  }

  /** a paw at a leg's tip; toward the front and the back it is a mass across, not a leg-wide dot
   *  @param {number} eu @param {number} ev @param {number} pawP @param {number} af |fig.front| */
  function paw(eu, ev, pawP, af) {
    fig.capsule(eu, ev, eu + rPaw * 0.8, ev - 0.2, rPaw, rPaw, pawP);
    if (af > 0.75) { fig.solid(pawAcross / (2.8 * rPaw)); fig.ellipse(eu + rPaw * 0.4, ev - 0.1, rPaw * 1.4, rPaw, pawP); fig.solid(0); }
  }

  /** @param {any} b @param {number} rx @param {number} ry @param {{ x: number, y: number, h: number }} e */
  function eyeMark(b, rx, ry, e) {
    if (!pose.blink && mode !== 'curl') b.rect(rx + e.x, ry + e.y, 1, e.h, o.outline);
    else b.rect(rx + e.x - 1, ry + e.y + e.h - 1, 2, 1, o.outline);
  }

  /**
   * @param {any} r @param {number} x @param {number} y @param {number} [z] depth for this call (default the `z` option)
   * @param {string} [name] the actor box this call reports (default the `name` option): one name per sheet cell
   */
  function draw(r, x, y, z, name) {
    const rx = Math.round(x), ry = Math.round(y), b = r.batch, zn = z === undefined ? zz : z;
    if (zn !== ZS[0]) { ZS[0] = zn; S_FIG.z = zn; S_EYE.z = zn - 0.004; }
    b.style(S_FIG); fig.draw(b, rx, ry);
    b.style(S_EYE);
    if (eye.on) eyeMark(b, rx, ry, eye);
    if (eyeFar.on) eyeMark(b, rx, ry, eyeFar);
    if (snout * hr > 0.3 && nose.on) b.rect(rx + nose.x, ry + nose.y, 1, 1, o.outline);
    if (o.shadow !== false && r.fx) contactShadow(r.fx, rx, ry, L * 1.05, zn + 0.004, 0, 0.5, 3, 0x000000, o.shadow === 'full');
    const nm = name ?? o.name;
    if (nm) actorBoxFrom(nm, fig, rx, ry, r.time ?? 0);
  }
  const at = (/** @type {number} */ u, /** @type {number} */ v, /** @type {Float64Array | number[]} */ out) => fig.at(u, v, out);
  const bounds = (/** @type {number} */ x, /** @type {number} */ y) => fig.bounds(Math.round(x), Math.round(y), BB);
  return { pose, J, fig, part: P, build, draw, at, bounds, eye, eyeFar, L, styles: { fig: S_FIG, eye: S_EYE } };
}
