// @ts-check
// Figure kit: the short road from "a few parts in rest space" to a lit, outlined, form-shaded figure.
//
//   const fig = createFigure({
//     size: [64, 72],                          // grid cells: ≥ figure width / height + 8
//     outline: 0x14121a,                       // the 1 px silhouette outline
//     light: [-0.6, -0.8],                     // direction TO the key light, screen space (x right, y DOWN)
//     parts: {                                 // declare BACK → FRONT; each part = one material ramp, dark → light
//       armFar: { ramp: COAT, dim: 1 },        //   dim: steps darker (the far side of a body)
//       legs:   { ramp: CLOTH },
//       body:   { ramp: COAT, pattern: (u, v) => (v < 9 ? -1 : 0) },   // rest-space material bands (stick to the body)
//       head:   { ramp: SKIN },
//       armNear:{ ramp: COAT },
//     },
//   });
//   const P = fig.part;                        // { armFar: 1, legs: 2, … } part ids
//   // each tick:
//   fig.begin({ sy: squash, shear: lean, turn: facing });             // pose frame: rest space → grid
//   fig.limb(-2, 18, footU, 0, 9, 9, 1, 2.2, 1.8, 1.6, P.legs);       // two-bone limb, rest space, IK inside
//   fig.ellipse(0, 26, 6, 9, P.body); fig.capsule(1, 37, 1, 37, 5, 5, P.head);
//   fig.finish();                                                      // outline + form tones + display list
//   // draw (render):
//   fig.draw(r.batch, Math.round(x), floorY);                         // ONE rounded root
//   fig.at(2, 38, OUT);                                               // a rest point → root-relative px (eyes, lights)
//
// Rest space: u FORWARD (the way the figure faces), v UP, (0, 0) = between the feet on the ground. The pose frame
// maps it to the grid with squash (sy), lean (shear), rotation (rot), a signed turn width (turn: −1 faces left; |turn|
// < 1 narrows through a turn) and a sub-pixel offset (dx, dy). Shapes put later overwrite earlier ones.
//
// What finish() paints (form tones in ALBEDO; the scene light still comes from the engine):
//   * ONE 1 px outline for the union of all parts (cells next to empty). `selout` lightens the outline on the
//     light-facing side to the part's darkest step (selective outline: softer on the lit side, crisp on the dark).
//   * per part, per cell: how far the part extends toward the light (dL) and away from it (dD), marched in the
//     light direction. Position across the part t = dL / (dL + dD): lit band (+1 step) near the lit edge, shadow band
//     (−1) near the far edge, a core shadow (−2) on wide parts, a rim (+2) on the cells under a light-facing outline.
//     Bands scale with the part's own thickness: a 2 px limb gets two tones, a 6 px arm three or four, a mass 10+
//     cells thick five (+2 highlight band, +1, mid, −1, −2 core shadow).
//   * occlusion: cells just under (toward the light) a part declared in FRONT get −1 (a head shades the neck, a brim
//     the face, an arm the flank).
//   * seams: where two parts touch, the part BEHIND gets its darkest step along the joint (an arm reads over a coat of
//     the same ramp). `join: '<earlier part>'` makes two parts one mass (no seam, shaded as one form); `seam: false`
//     drops only the seam.
//   * `pattern(u, v)` per part: extra steps from rest-space coordinates (stripes, patches, a hem band). In a view
//     narrower than a three-quarter one u is read at 0.7 px per unit (no 1 px combs): a part on the centre plane
//     from the figure's centre line, a part placed with `fig.z()` round the middle of its own u extent, at its own
//     width, and mirrored on the −z side in a front or back view, so twins show mirrored slices of their own
//     pattern (a pattern that must show whole on an end-on plate depends on v only). The steps are
//     ADDED to the form tone and the sum CLAMPS at the ramp's ends: with the default mid step the shade side already
//     sits at step 1 or 0, so a −1 or −2 mark fades or vanishes there (and a +2 mark on the lit edge). A mark that
//     must hold all round the part needs room under the mid tone: `base: 3` on a 5–6 colour ramp, `base: 4` on 8,
//     or a darker part of its own drawn on top.
//   * `flat: true`: one tone (eyes, buttons, straps, seals, emissive parts you draw over); figureCheck does not ask
//     a flat part for form tones.
//   * no lone px: an inside cell whose colour none of its 8 neighbours shows takes the tone most of its 4 neighbours
//     in the same part have. Form tones and the cells a pattern changed are cleaned apart (a mark takes a tone only
//     from its own cells), so a 1 px fleck in a pattern stays as drawn; flat parts are left alone.
//   * `finish: 'metal'`: hard, high-contrast bands instead of the soft matte ones: highlight (+2), lit (+1), a DARK
//     reflection band right after the highlight (−2), mid, shadow (−1) and a bounce rim on the far edge (+1). Use a
//     6–8 step ramp with `base: 3`. `finish: 'gloss'`: the matte bands plus a narrow +2 highlight on the lit edge
//     (lacquer, wet skin, polished wood, enamel).
//
// Views (front, three-quarter, side, back): `begin({ yaw })`, yaw in radians: 0 = profile facing right, π/2 = the
// FRONT (facing the camera), −π/2 = the BACK, ±π = profile facing left (VIEWS in sheet.js). `turn` alone is the
// signed width (cos yaw) on the front half. After begin, `fig.front` = sin(yaw) (+1 front … −1 back) and
// `fig.depth(u, z)` = how near the camera a rest point is: draw order, and which parts a view shows (a face only
// while fig.front > −0.2, a backpack only while < 0.2). Rest space has a third axis, z (`fig.z`, + = the side
// nearer the camera in the side view): in a front view a part at z slides sideways by z · sin(yaw), opposite the
// facing (the near arm ends up on the far side from the way the figure faces), in a back view toward it. Give every
// paired part its real lateral place (shoulders ±shoulder half-width, hips, eyes ±a third of the head), or a front
// view is a squeezed profile. A part placed with `fig.z` and drawn as an ellipse or a polygon WITHOUT `fig.solid(k)`
// has no width in a front or back view (it is a plate seen edge-on, 0–1 px): wrap it in `fig.solid(k)`, k = its
// width across / its depth along u (0.3–0.5 a flat bag or plate). `fig.squeezed` names the parts that were not.
// It marks parts placed with `fig.z` only: an ellipse or a polygon on the centre line drawn without `fig.solid(k)`
// has no px in a front or back view either (a part on the back is gone from the back view), and is not marked.
//
// Masses through a turn: `fig.solid(k)` before the shapes of a mass: ellipses and polygons that follow are treated as
// ellipsoids k times as WIDE ACROSS (seen from the front) as they are deep along u: 1 round (a head, a dome), 1.2–1.4
// a torso or a squat body, 0.4 a flat plate seen edge-on from the front. Their width at yaw is
// sqrt(cos² + k²·sin²) of the side-view width; their centres still move with the turn. Capsules keep their radius
// (a limb or a long body foreshortens along its axis, as it should). `fig.solid(0)` (the default after begin) ends it.
// `capsuleZ` / `limbZ` take a z per end: legs that splay out from the body, a tail that swings across.
//
// `fig.bounds(x, y, out)`: the drawn box of the last finish() at root (x, y) as [x, y, w, h] in world px (crops,
// actor boxes for scripts, contact shadows).
// Ramp steps: the mid tone is step 1 of a 3–4 colour ramp, step 2 of a 5–8 colour ramp (lit steps above it).
//
// Cost: a 60 × 70 grid is ~4 k cells × ~20 tests per tick. Deterministic. Nothing is kept from tick to tick, but the
// shape calls take floats, and a float handed to a call that is not inlined is a short-lived heap number: about 1.5 KB
// per figure per build (measured).

import { createSculptGrid, createAffine, poseAffine, affineApply, affineInverse, drawDisplayList } from './rig.js';
import { createTwoBone, solveTwoBone } from './ik.js';

/**
 * @typedef {Object} FigurePart
 * @property {ArrayLike<number>} ramp   material colours, dark → light (2–8 entries, 0xRRGGBB)
 * @property {number} [dim]             steps darker for the whole part (far legs / far arm: 1)
 * @property {boolean} [flat]           no form shading: the mid step + dim (+ pattern)
 * @property {boolean} [seam]           draw the dark seam where a part in front touches it (default true)
 * @property {string} [join]            name of an EARLIER part this one is the same mass as (a hump on a body, a
 *                                      rump, a sleeve on an arm): no seam, no occlusion, and the light march runs
 *                                      across both, so they shade as one form
 * @property {number} [base]            mid step (default: 1 for ≤ 4 colours, 2 for more)
 * @property {'matte' | 'metal' | 'gloss'} [finish]   band table of the form tones (default 'matte'); 'metal' = hard
 *                                      bands with a dark reflection band and a bounce rim, 'gloss' = matte + a narrow highlight
 * @property {((u: number, v: number) => number) | null} [pattern]   extra steps from rest space (u, v)
 */

/**
 * @typedef {Object} FigureOptions
 * @property {[number, number]} size            grid cells (w, h); ≥ the figure's box + 8 each way
 * @property {Record<string, FigurePart>} parts back → front
 * @property {number} outline                   outline colour
 * @property {[number, number]} [light]         direction TO the key light in screen space (default [-0.6, -0.8])
 * @property {boolean} [selout]                 lighter outline on the lit side (default: on while the drawn figure is ≥ 32 px tall)
 * @property {[number, number]} [root]          grid cell of rest (0, 0) (default: centre column, 3 cells above the bottom)
 * @property {number} [maxRects]                display list capacity (default max(512, w·h / 8)); G.list.dropped > 0 = too small
 * @property {number} [march]                   longest light march in cells (default 24)
 */

/**
 * @typedef {Object} FigurePose
 * @property {number} [sy] @property {number} [sx] @property {number} [shear] @property {number} [rot] @property {number} [turn]
 * @property {number} [dx]   sub-pixel x of the root inside its cell (x − Math.round(x)); default 0
 * @property {number} [dy]
 * @property {number} [yaw]  view angle, radians (overrides turn): 0 profile right, π/2 front, −π/2 back, ±π profile left
 */

/**
 * @typedef {Object} Figure
 * @property {Readonly<Record<string, number>>} part   part name → id
 * @property {number[]} colors                          display key → colour (key 1 = outline)
 * @property {import('./rig.js').SculptGrid} G          the grid (G.list = the display list; G.part / G.tone cells)
 * @property {Float64Array} M @property {Float64Array} Mi   rest → grid and its inverse
 * @property {number} facing                            sign of the last pose's turn (+1 / −1)
 * @property {number} turn                              the current frame's signed turn width (begin / reframe)
 * @property {number} rot                               the current frame's rotation, radians (begin / reframe)
 * @property {number} front                             sin(yaw) of the current frame: +1 the front view, 0 a profile, −1 the
 *                                                     back (from begin's yaw; with turn alone, the front half: √(1 − turn²))
 * @property {(u: number, z: number) => number} depth   how near the camera a rest point (u forward, z lateral) is now:
 *                                                     u · front + z · |turn| (sort parts by it; > 0 = in front of the centre)
 * @property {(p?: FigurePose) => void} begin           clear + set the pose frame (fields read once; reuse one object)
 * @property {(p: FigurePose) => void} reframe          change the frame for the shapes that follow, without clearing (a
 *                                                     head that narrows less in a turn: reframe({ turn: f·max(|t|, 0.8) }))
 * @property {(x: number, y: number) => void} light    point the form tones at a light (screen space, toward it; x right, y DOWN):
 *                                                     a figure beside a fire or a lamp, each frame before begin / build
 *                                                     (fig.light(lampX − x, lampY − headY)); the option `light` is the default
 * @property {(k: number) => void} solid                ellipses and polygons that follow are ellipsoids k (0..4) times as wide
 *                                                     across as they are deep: width × √(cos² + k² sin²) through a turn (1 a
 *                                                     head or a dome, 1.2–1.4 a torso); 0 = off (begin resets it)
 * @property {(x: number, y: number, out: Float64Array | number[] | Int32Array) => Float64Array | number[] | Int32Array} bounds
 *           drawn box of the last finish() at root (x, y): [x, y, w, h] world px (w = 0 when nothing was drawn)
 * @property {(z: number) => void} z                    lateral place of the shapes that follow (+ = the side toward the camera
 *                                                     in the side view; 0 = the centre plane): off the profile they slide
 *                                                     sideways by z·sin(yaw), so paired limbs and eyes separate in a front view
 * @property {(u0: number, v0: number, z0: number, u1: number, v1: number, z1: number, r0: number, r1: number, part: number) => void} capsuleZ
 *           a capsule with its own z at each end (a leg splayed out sideways, a tail swinging across)
 * @property {(u0: number, v0: number, z0: number, tu: number, tv: number, tz: number, l1: number, l2: number, bend: number, r0: number, r1: number, r2: number, part: number) => void} limbZ
 *           limb() whose root and tip sit at different z (splayed legs): IK in (u, v), z eased root → tip (joint at 60 %)
 * @property {(u0: number, v0: number, u1: number, v1: number, r0: number, r1: number, part: number) => void} capsule
 * @property {(u: number, v: number, ru: number, rv: number, part: number, tilt?: number) => void} ellipse   axes in rest units, tilt in radians
 * @property {(us: ArrayLike<number>, vs: ArrayLike<number>, n: number, part: number) => void} poly
 * @property {(u0: number, v0: number, u1: number, v1: number, part: number, onlyEmpty?: boolean) => void} line   1 px
 * @property {(u0: number, v0: number, tu: number, tv: number, l1: number, l2: number, bend: number, r0: number, r1: number, r2: number, part: number) => void} limb
 *           two-bone limb from (u0, v0) toward (tu, tv), all in rest space; on a limb that hangs down bend +1 = the joint
 *           points FORWARD (a knee), −1 backward (an elbow, a bird's ankle); radii at root, joint, tip. Joint / tip land
 *           in fig.joint.
 * @property {{ ju: number, jv: number, eu: number, ev: number }} joint   the last limb's joint and tip, rest space
 * @property {(x: number, y: number, out: Float64Array | number[]) => Float64Array | number[]} toRest   root-relative px → rest (u, v)
 * @property {(u: number, v: number, out: Float64Array | number[]) => Float64Array | number[]} at       rest → root-relative px (add the drawn root)
 * @property {() => number} finish                      classify + emit; returns the rect count
 * @property {(batch: { rect: (x: number, y: number, w: number, h: number, c: number) => any }, x: number, y: number) => void} draw
 * @property {(out?: FigureStats) => FigureStats} stats   size and detail of the last finish() (check against the tables in
 *                                                     references/characters.md: height, colours, tones per part)
 * @property {{ key0: Uint8Array, steps: Uint8Array, flat: Uint8Array, dim: Uint8Array, base: Uint8Array }} info
 *           per part id, read only: the part's first colour key (a cell's ramp step = G.tone − key0), its ramp length,
 *           flat 0 | 1, dim and mid step (checks)
 * @property {Uint8Array} squeezed                      per part id, since begin(): 1 = an ellipse or polygon of 4+ px was
 *                                                     put at a lateral place (fig.z) without fig.solid in a view that
 *                                                     narrows it under a third (it is 0–1 px wide there)
 * @property {RigFacts | null} rig                      what a body plan says about itself for the view checks of
 *                                                     readable.js (null on a figure built by hand)
 */

/**
 * @typedef {Object} RigFacts   set by createPlan / createBiped / createQuadruped on their figure; part NAMES
 * @property {string[]} legs    limb parts that stand on the ground      @property {string[]} feet   their foot parts
 * @property {string[]} head    the head's parts                         @property {string[]} face   parts that belong to
 *           the face (a snout, a bill, a muzzle): they must not show on the head from behind
 * @property {Array<[string, string]>} pairs   near and far twin of each thin limb pair (the limb-split rule)
 * @property {{ want: number, on: Uint8Array, x: Int32Array, y: Int32Array, w: number, h: number } | null} eyes
 *           eye rects of the last build, root-relative px; want = how many the body has (0–2), on = drawn or not
 * @property {Float64Array} v   [0] leg instances that stand on the ground in this pose, [1] the largest part of a px
 *           by which the last build's body offset left the whole-px grid (0 unless the rig runs `smooth`),
 *           [2] 1 while every standing leg has a foot or a paw of its own
 */

/**
 * @typedef {Object} FigureStats
 * @property {number} w @property {number} h   drawn box, px
 * @property {number} colors                   distinct colours drawn (outline included; parts that share a ramp count once)
 * @property {number} tones                    most tones drawn on one part
 * @property {number} rects                    display-list rects (batch instances)
 * @property {number} dropped                  rects that did not fit (raise maxRects)
 */

const MAXP = 32;

/**
 * @param {FigureOptions} o
 * @returns {Figure}
 */
export function createFigure(o) {
  const [W, H] = o.size;
  const names = Object.keys(o.parts);
  if (names.length < 1 || names.length > MAXP - 1) throw new Error(`createFigure: 1–${MAXP - 1} parts`);
  const ox = o.root ? o.root[0] : W >> 1, oy = o.root ? o.root[1] : H - 4;
  const G = createSculptGrid(W, H, { ox, oy, maxRects: o.maxRects ?? Math.max(512, (W * H) >> 3) });
  const M = createAffine(), Mi = createAffine(), MPi = createAffine(), MP = createAffine();
  let lx = o.light ? o.light[0] : -0.6, ly = o.light ? o.light[1] : -0.8;
  { const l = Math.hypot(lx, ly) || 1; lx /= l; ly /= l; }
  let selout = false;
  const MARCH = o.march ?? 24;

  // colour keys: 0 unused, 1 outline, then every part's ramp
  /** @type {number[]} */ const colors = [0, o.outline];
  const key0 = new Uint8Array(MAXP), nSteps = new Uint8Array(MAXP), base = new Uint8Array(MAXP), dim = new Uint8Array(MAXP);
  const flat = new Uint8Array(MAXP), seam = new Uint8Array(MAXP), group = new Uint8Array(MAXP), fin = new Uint8Array(MAXP);
  /** @type {Array<((u: number, v: number) => number) | null>} */ const pattern = new Array(MAXP).fill(null);
  /** @type {Record<string, number>} */ const part = Object.create(null);
  names.forEach((name, i) => {
    const id = i + 1, p = o.parts[name], n = p.ramp.length;
    if (n < 1 || n > 12) throw new Error(`createFigure: part ${name} needs 1–12 ramp colours`);
    part[name] = id;
    key0[id] = colors.length; nSteps[id] = n;
    base[id] = Math.min(n - 1, p.base ?? (n <= 4 ? 1 : 2));
    dim[id] = p.dim ?? 0; flat[id] = p.flat ? 1 : 0; seam[id] = p.seam === false ? 0 : 1;
    fin[id] = p.finish === 'metal' ? 1 : p.finish === 'gloss' ? 2 : 0;
    pattern[id] = p.pattern ?? null;
    group[id] = id;
    if (p.join !== undefined) {
      const j = part[p.join];
      if (j === undefined) throw new Error(`createFigure: part ${name} joins '${p.join}', which is not declared before it`);
      group[id] = group[j];
    }
    for (let k = 0; k < n; k++) colors.push(p.ramp[k]);
  });
  if (colors.length > 255) throw new Error('createFigure: more than 254 colours');
  const order = new Uint8Array(colors.length - 1);
  for (let k = 1; k < colors.length; k++) order[k - 1] = k;

  // scratch
  const A = new Float64Array(2), B = new Float64Array(2), XS = new Float64Array(MAXP), YS = new Float64Array(MAXP);
  const IK = createTwoBone();
  const joint = { ju: 0, jv: 0, eu: 0, ev: 0 };
  const FR = { px: ox, py: oy, sx: 1, sy: 1, shear: 0, rot: 0, turn: 1 };
  // the 8 neighbours, for the outline's facing
  const NX = [-1, 0, 1, -1, 1, -1, 0, 1], NY = [-1, -1, -1, 0, 0, 1, 1, 1];
  // light march offsets (rounded once): k = 1..MARCH toward the light (+) and away (−)
  const MX = new Int8Array(MARCH + 1), MY = new Int8Array(MARCH + 1);
  const setLight = () => { for (let k = 0; k <= MARCH; k++) { MX[k] = Math.round(lx * k); MY[k] = Math.round(ly * k); } };
  setLight();

  // frame state in a typed array: doubles in closure variables are boxed (allocated) on every write
  const ST = new Float64Array(5);                  // zNow, px0, solidK, frontNow, slideK
  const squeezed = new Uint8Array(MAXP), fixT = new Uint8Array(W * H);
  const marked = new Uint8Array(W * H);            // per cell: 1 = a pattern changed this cell's tone (its marks are kept as drawn)
  /** an ellipse or polygon `wide` rest px across is being put: note it when it sits off the centre plane, is not solid and this view narrows it under a third */
  const noteSqueeze = (/** @type {number} */ id, /** @type {number} */ wide) => {
    if (ST[SK] > 0 || ST[Z_] === 0 || wide < 4) return;
    const t = FR.turn < 0 ? -FR.turn : FR.turn;
    if (t < 0.34) squeezed[id] = 1;
  };
  const Z_ = 0, PX0 = 1, SK = 2, FRONT = 3, SLIDE = 4;
  // OWN FRAMES. The pattern of a shape placed off the centre plane (fig.z) is read in that part's own frame: round
  // the middle of the part's own u extent at that lateral place, at the scale the part is drawn at (never under 0.7 px
  // per unit), mirrored on the −z side toward a front or back view, so twins show mirrored slices of their own
  // pattern. own[cell] names the frame (0 = the figure's centre frame); OF holds per frame the inverse pose matrix
  // (6), the centre uc, the scale, the u extent (lo, hi), |turn|, front, the widest solid k, z, the frame's pivot
  // (2), the screen step per unit of u (2) and the anchor: where (uc, 0) lies on the grid (2). Kept only for parts
  // that have a pattern; nOwn = frames in use this build (0: nothing is tagged and nothing is read).
  const TMP = 255, NF = 64, FN = 20;
  const own = new Uint8Array(W * H), OF = new Float64Array(NF * FN), ownId = new Uint8Array(NF), OI = new Float64Array(3), MO = new Float64Array(6), MOi = new Float64Array(6);
  let nOwn = 0;
  /** the frame index for a shape of part id put now at lateral place OI[0], spanning u OI[1]..OI[2] (0 = the centre frame) */
  function ownFrame(/** @type {number} */ id) {
    const z = OI[0];
    if (z === 0) return 0;
    const t = FR.turn, a = t < 0 ? -t : t, px = FR.px;
    FR.px = ST[PX0] + z * ST[SLIDE];
    if (a < TMIN) FR.turn = t < 0 ? -TMIN : TMIN;
    poseAffine(MO, FR); affineInverse(MO, MOi);
    FR.turn = t; FR.px = px;
    let f = 0;
    for (let e = nOwn; e >= 1 && f === 0; e--) {
      const o = e * FN;
      if (ownId[e] === id && OF[o] === MOi[0] && OF[o + 1] === MOi[1] && OF[o + 2] === MOi[2] && OF[o + 3] === MOi[3] && OF[o + 4] === MOi[4] && OF[o + 5] === MOi[5]) f = e;
    }
    if (f === 0) {
      if (nOwn >= NF - 1) return 0;
      f = ++nOwn; ownId[f] = id;
      const o = f * FN;
      for (let k = 0; k < 6; k++) OF[o + k] = MOi[k];
      OF[o + 8] = OI[1]; OF[o + 9] = OI[2]; OF[o + 10] = a; OF[o + 11] = ST[FRONT]; OF[o + 12] = ST[SK]; OF[o + 13] = z;
      // the anchor moves with the TRUE turn width (0 in an exact front or back view, where the drawn frame holds
      // TMIN): there the anchors of a ±z pair are mirror images to the bit, and so are their patterns
      const tk = a < TMIN ? a / TMIN : 1;
      OF[o + 14] = MO[2]; OF[o + 15] = MO[5]; OF[o + 16] = MO[0] * tk; OF[o + 17] = MO[3] * tk;
      return f;
    }
    const o = f * FN;
    if (OI[1] < OF[o + 8]) OF[o + 8] = OI[1]; if (OI[2] > OF[o + 9]) OF[o + 9] = OI[2]; if (ST[SK] > OF[o + 12]) OF[o + 12] = ST[SK];
    return f;
  }
  /** the cells of the box that the last grid call put as TMP become part id in frame f */
  function retag(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ id, /** @type {number} */ f) {
    const xa = x0 < 1 ? 1 : x0, xb = x1 > W - 2 ? W - 2 : x1, ya = y0 < 1 ? 1 : y0, yb = y1 > H - 2 ? H - 2 : y1, pa = G.part;
    for (let y = ya; y <= yb; y++) { const row = y * W; for (let x = xa; x <= xb; x++) if (pa[row + x] === TMP) { pa[row + x] = id; own[row + x] = f; } }
  }
  ST[PX0] = ox + 0.5;
  const TMIN = 0.02;   // the narrowest turn width the frame uses (a 0 width is singular; tiny widths make 1 px pillars)
  /** width factor of a solid shape: an ellipsoid ST[SK] (solid k) times as wide across as deep, seen at this yaw (1 = no change) */
  const solidScale = () => {
    if (ST[SK] <= 0) return 1;
    const t = FR.turn < 0 ? -FR.turn : FR.turn, a = t > TMIN ? t : TMIN;
    return Math.sqrt(t * t + ST[SK] * ST[SK] * ST[FRONT] * ST[FRONT]) / a;
  };
  /** rebuild M / Mi from FR and the lateral offset: a part at z (+ = the near side in profile) slides sideways by
   *  z · sin(yaw), against the facing on the front half and with it on the back half */
  function refresh() {
    const t = FR.turn, a = t < 0 ? -t : t;
    ST[SLIDE] = -(t < 0 ? -1 : 1) * ST[FRONT];
    FR.px = ST[PX0] + ST[Z_] * ST[SLIDE];
    if (a < TMIN) FR.turn = t < 0 ? -TMIN : TMIN;     // the frame never narrows below TMIN: no singular or pillar frames
    poseAffine(M, FR);
    affineInverse(M, Mi);
    FR.turn = t;
  }

  /** @type {Figure} */
  const F = {
    part: Object.freeze(part), colors, G, M, Mi, facing: 1, turn: 1, rot: 0, front: 0, joint,
    info: { key0, steps: nSteps, flat, dim, base }, squeezed, rig: null,

    begin(p) {
      FR.sx = p?.sx ?? 1; FR.sy = p?.sy ?? 1; FR.shear = p?.shear ?? 0; FR.rot = p?.rot ?? 0;
      const yaw = p?.yaw;
      if (yaw !== undefined && yaw === yaw) {           // a view angle: turn = cos, front = sin
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        FR.turn = Math.abs(c) < 1e-9 ? 0 : c; ST[FRONT] = Math.abs(sn) < 1e-9 ? 0 : sn;
      } else {
        FR.turn = p?.turn ?? 1;
        const a = FR.turn < 0 ? -FR.turn : FR.turn;
        ST[FRONT] = a < 1 ? Math.sqrt(1 - a * a) : 0;
      }
      F.facing = FR.turn < 0 ? -1 : 1; F.turn = FR.turn; F.rot = FR.rot; F.front = ST[FRONT];
      FR.px = ox + 0.5 + (p?.dx ?? 0); FR.py = oy + 1 + (p?.dy ?? 0);   // rest (0,0) = the bottom-centre of the root cell's ground row
      ST[Z_] = 0; ST[PX0] = FR.px; ST[SK] = 0;
      refresh();
      G.clear();
      squeezed.fill(0);
      if (nOwn) { own.fill(0); nOwn = 0; }
    },

    reframe(p) {
      if (p.sx !== undefined) FR.sx = p.sx; if (p.sy !== undefined) FR.sy = p.sy; if (p.shear !== undefined) FR.shear = p.shear;
      if (p.rot !== undefined) FR.rot = p.rot;
      if (p.yaw !== undefined && p.yaw === p.yaw) {
        const c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
        FR.turn = Math.abs(c) < 1e-9 ? 0 : c; ST[FRONT] = Math.abs(sn) < 1e-9 ? 0 : sn;
      } else if (p.turn !== undefined) {
        FR.turn = p.turn;
        const a = FR.turn < 0 ? -FR.turn : FR.turn, b = a < 1 ? Math.sqrt(1 - a * a) : 0;
        ST[FRONT] = ST[FRONT] < 0 ? -b : b;               // stays on the same half (front / back)
      }
      F.turn = FR.turn; F.rot = FR.rot; F.front = ST[FRONT];
      refresh();
    },

    z(z) { ST[Z_] = z; refresh(); },

    solid(k) { ST[SK] = k < 0 ? 0 : k > 4 ? 4 : k; },

    light(x, y) {
      const l = Math.sqrt(x * x + y * y);
      if (!(l > 1e-6)) return;
      const nx = x / l, ny = y / l;
      if (nx === lx && ny === ly) return;
      lx = nx; ly = ny; setLight();
    },

    depth(u, z) { const t = FR.turn < 0 ? -FR.turn : FR.turn; return u * ST[FRONT] + z * t; },

    bounds(x, y, out) {
      if (bb[2] < bb[0]) { out[0] = x; out[1] = y; out[2] = 0; out[3] = 0; return out; }
      out[0] = x + bb[0] - ox; out[1] = y + bb[1] - oy; out[2] = bb[2] - bb[0] + 1; out[3] = bb[3] - bb[1] + 1;
      return out;
    },

    capsule(u0, v0, u1, v1, r0, r1, id) {
      affineApply(M, u0, v0, A); affineApply(M, u1, v1, B);
      if (pattern[id] === null || (ST[Z_] === 0 && nOwn === 0)) { G.capsule(A[0], A[1], B[0], B[1], r0, r1, id); return; }
      const rm = r0 > r1 ? r0 : r1;
      OI[0] = ST[Z_]; OI[1] = (u0 < u1 ? u0 : u1) - rm; OI[2] = (u0 > u1 ? u0 : u1) + rm;
      const f = ownFrame(id);
      G.capsule(A[0], A[1], B[0], B[1], r0, r1, TMP);
      retag(Math.floor((A[0] < B[0] ? A[0] : B[0]) - rm), Math.floor((A[1] < B[1] ? A[1] : B[1]) - rm), Math.ceil((A[0] > B[0] ? A[0] : B[0]) + rm), Math.ceil((A[1] > B[1] ? A[1] : B[1]) + rm), id, f);
    },

    ellipse(u, v, ru, rv, id, tilt = 0) {
      // solid: the ellipse is tested in a frame where rest u is stretched back by `sc`, so it keeps its width (and its
      // tilt) while the turn narrows u; the centre still moves with the turn
      const sc = solidScale(), isc = 1 / sc;
      noteSqueeze(id, 2 * ru);
      let f = -1;                                          // the pattern frame of these cells (−1: nothing to tag)
      if (pattern[id] !== null && (ST[Z_] !== 0 || nOwn > 0)) { OI[0] = ST[Z_]; OI[1] = u - ru; OI[2] = u + ru; f = ownFrame(id); }
      // bounding box in grid space from the four axis ends, then a rest-space test per cell centre
      const c = Math.cos(tilt), s = Math.sin(tilt);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < 4; k++) {
        const a = k < 2 ? (k ? -ru : ru) : 0, b = k < 2 ? 0 : (k === 2 ? rv : -rv);
        affineApply(M, u + (a * c - b * s) * sc, v + a * s + b * c, A);
        const e = Math.max(ru, rv);
        if (A[0] - e < x0) x0 = A[0] - e; if (A[0] + e > x1) x1 = A[0] + e;
        if (A[1] - e < y0) y0 = A[1] - e; if (A[1] + e > y1) y1 = A[1] + e;
      }
      const xa = Math.max(1, Math.floor(x0)), xb = Math.min(W - 2, Math.ceil(x1));
      const ya = Math.max(1, Math.floor(y0)), yb = Math.min(H - 2, Math.ceil(y1));
      const iu = 1 / Math.max(0.25, ru), iv = 1 / Math.max(0.25, rv);
      for (let y = ya; y <= yb; y++) {
        for (let x = xa; x <= xb; x++) {
          affineApply(Mi, x + 0.5, y + 0.5, A);
          const du = (A[0] - u) * isc, dv = A[1] - v;
          const a = (du * c + dv * s) * iu, b = (-du * s + dv * c) * iv;
          if (a * a + b * b <= 1) { G.put(x, y, id); if (f >= 0) own[y * W + x] = f; }
        }
      }
    },

    poly(us, vs, n, id) {
      const k = n < MAXP ? n : MAXP, sc = solidScale();
      let cu = 0;
      if (sc !== 1) { for (let i = 0; i < k; i++) cu += us[i]; cu /= k; }
      else if (ST[Z_] !== 0 && ST[SK] <= 0) {
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < k; i++) { if (us[i] < lo) lo = us[i]; if (us[i] > hi) hi = us[i]; }
        noteSqueeze(id, hi - lo);
      }
      for (let i = 0; i < k; i++) { affineApply(M, cu + (us[i] - cu) * sc, vs[i], A); XS[i] = A[0]; YS[i] = A[1]; }
      if (pattern[id] === null || (ST[Z_] === 0 && nOwn === 0)) { G.polyFill(XS, YS, k, id); return; }
      let lo = Infinity, hi = -Infinity, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < k; i++) {
        if (us[i] < lo) lo = us[i]; if (us[i] > hi) hi = us[i];
        if (XS[i] < x0) x0 = XS[i]; if (XS[i] > x1) x1 = XS[i]; if (YS[i] < y0) y0 = YS[i]; if (YS[i] > y1) y1 = YS[i];
      }
      OI[0] = ST[Z_]; OI[1] = lo; OI[2] = hi;
      const f = ownFrame(id);
      G.polyFill(XS, YS, k, TMP);
      retag(Math.floor(x0) - 1, Math.floor(y0) - 1, Math.ceil(x1) + 1, Math.ceil(y1) + 1, id, f);
    },

    line(u0, v0, u1, v1, id, onlyEmpty = false) {
      affineApply(M, u0, v0, A); affineApply(M, u1, v1, B);
      if (pattern[id] === null || (ST[Z_] === 0 && nOwn === 0)) { G.line(A[0], A[1], B[0], B[1], id, onlyEmpty); return; }
      OI[0] = ST[Z_]; OI[1] = u0 < u1 ? u0 : u1; OI[2] = u0 > u1 ? u0 : u1;
      const f = ownFrame(id);
      G.line(A[0], A[1], B[0], B[1], TMP, onlyEmpty);
      retag(Math.floor(A[0] < B[0] ? A[0] : B[0]), Math.floor(A[1] < B[1] ? A[1] : B[1]), Math.floor(A[0] > B[0] ? A[0] : B[0]), Math.floor(A[1] > B[1] ? A[1] : B[1]), id, f);
    },

    limb(u0, v0, tu, tv, l1, l2, bend, r0, r1, r2, id) {
      // rest space: u forward, v up. solveTwoBone works in y-down coordinates (flip v); its bend +1 puts the joint of a
      // limb that hangs down on the +x side, which is FORWARD here: +1 a knee, −1 an elbow or a bird's ankle.
      solveTwoBone(IK, u0, -v0, tu, -tv, l1, l2, bend);
      joint.ju = IK.jx; joint.jv = -IK.jy; joint.eu = IK.ex; joint.ev = -IK.ey;
      F.capsule(u0, v0, joint.ju, joint.jv, r0, r1, id);
      F.capsule(joint.ju, joint.jv, joint.eu, joint.ev, r1, r2, id);
    },

    capsuleZ(u0, v0, z0, u1, v1, z1, r0, r1, id) {
      affineApply(M, u0, v0, A); affineApply(M, u1, v1, B);
      const ax = A[0] + (z0 - ST[Z_]) * ST[SLIDE], bx = B[0] + (z1 - ST[Z_]) * ST[SLIDE];
      const zc = (z0 + z1) * 0.5;
      if (pattern[id] === null || (zc === 0 && nOwn === 0)) { G.capsule(ax, A[1], bx, B[1], r0, r1, id); return; }
      const rm = r0 > r1 ? r0 : r1;
      OI[0] = zc; OI[1] = (u0 < u1 ? u0 : u1) - rm; OI[2] = (u0 > u1 ? u0 : u1) + rm;
      const f = ownFrame(id);
      G.capsule(ax, A[1], bx, B[1], r0, r1, TMP);
      retag(Math.floor((ax < bx ? ax : bx) - rm), Math.floor((A[1] < B[1] ? A[1] : B[1]) - rm), Math.ceil((ax > bx ? ax : bx) + rm), Math.ceil((A[1] > B[1] ? A[1] : B[1]) + rm), id, f);
    },

    limbZ(u0, v0, z0, tu, tv, tz, l1, l2, bend, r0, r1, r2, id) {
      // the leg's plane leans out by the lateral span: shorten the bones seen in (u, v) by that lean
      const dz = tz - z0, L = l1 + l2, k = Math.sqrt(Math.max(0.09, 1 - (dz * dz) / (L * L)));
      solveTwoBone(IK, u0, -v0, tu, -tv, l1 * k, l2 * k, bend);
      joint.ju = IK.jx; joint.jv = -IK.jy; joint.eu = IK.ex; joint.ev = -IK.ey;
      const zj = z0 + dz * 0.6;
      F.capsuleZ(u0, v0, z0, joint.ju, joint.jv, zj, r0, r1, id);
      F.capsuleZ(joint.ju, joint.jv, zj, joint.eu, joint.ev, tz, r1, r2, id);
    },

    toRest(x, y, out) { return affineApply(Mi, x + ox, y + oy, out); },
    at(u, v, out) { affineApply(M, u, v, out); out[0] -= ox; out[1] -= oy; return out; },

    finish() {
      selout = o.selout ?? (bb[2] >= bb[0] && bb[3] - bb[1] + 1 >= 32);
      // patterns read rest space through a frame that narrows to 0.7 at most (a three-quarter view): a material does not shrink
      // into 1 px stripes on a front or back view (where u collapses)
      const t = FR.turn, a = t < 0 ? -t : t, px = FR.px;
      FR.turn = (t < 0 ? -1 : 1) * (a > 0.7 ? a : 0.7); FR.px = ST[PX0];
      poseAffine(MP, FR); affineInverse(MP, MPi);
      FR.turn = t; FR.px = px;
      for (let e = 1; e <= nOwn; e++) {
        // centre and scale of each own frame: px per unit = the part's drawn width factor (a solid's √(cos² + k² sin²),
        // else |turn|), 0.7 at least; the −z side turns over between the 0.7 width and the front / back view
        const o = e * FN, ea = OF[o + 10], ef = OF[o + 11], ek = OF[o + 12];
        const wide = ek > 0 ? Math.sqrt(ea * ea + ek * ek * ef * ef) : ea, per = wide > 0.7 ? wide : 0.7;
        const flip = OF[o + 13] < 0 && ea < 0.7 ? (2 * ea) / 0.7 - 1 : 1;
        const uc = (OF[o + 8] + OF[o + 9]) * 0.5;
        OF[o + 6] = uc; OF[o + 7] = ((ea > TMIN ? ea : TMIN) / per) * flip;
        OF[o + 18] = OF[o + 14] + OF[o + 16] * uc; OF[o + 19] = OF[o + 15] + OF[o + 17] * uc;
      }
      classify();
      return G.emit(1, order);
    },

    draw(batch, x, y) { drawDisplayList(batch, G.list, x, y, colors); },

    stats(out) {
      const r = out ?? { w: 0, h: 0, colors: 0, tones: 0, rects: 0, dropped: 0 };
      seen.fill(0);
      if (bb[2] >= bb[0]) for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) seen[G.tone[y * W + x]] = 1;
      let c = 0, most = 0;
      for (let k = 1; k < colors.length; k++) if (seen[k]) cols[c++] = colors[k];
      cols.subarray(0, c).sort();
      let u = c ? 1 : 0;
      for (let i = 1; i < c; i++) if (cols[i] !== cols[i - 1]) u++;
      c = u;
      for (let id = 1; id <= names.length; id++) {
        let m = 0;
        for (let k = key0[id]; k < key0[id] + nSteps[id]; k++) m += seen[k];
        if (m > most) most = m;
      }
      r.w = bb[2] < bb[0] ? 0 : bb[2] - bb[0] + 1; r.h = bb[2] < bb[0] ? 0 : bb[3] - bb[1] + 1;
      r.colors = c; r.tones = most; r.rects = G.list.n; r.dropped = G.list.dropped;
      return r;
    },
  };
  const seen = new Uint8Array(256), cols = new Int32Array(256);

  const partA = G.part, tone = G.tone, bb = G.bb;
  const N4 = new Int32Array([-1, 1, -W, W]);

  /** the steps part pattern `pf` adds at cell i (grid x, y): rest space through the pattern frame */
  function patternAt(/** @type {(u: number, v: number) => number} */ pf, /** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ y) {
    const f = nOwn ? own[i] : 0;
    if (f === 0) { affineApply(MPi, x + 0.5, y + 0.5, A); return pf(A[0], A[1]); }
    // a part placed with fig.z(): its own frame, measured from its anchor (the grid place of its centre uc at v 0)
    const o = f * FN, dx = x + 0.5 - OF[o + 18], dy = y + 0.5 - OF[o + 19];
    return pf(OF[o + 6] + (OF[o] * dx + OF[o + 1] * dy) * OF[o + 7], OF[o + 3] * dx + OF[o + 4] * dy);
  }

  function classify() {
    if (bb[2] < bb[0]) return;
    const x0 = bb[0], x1 = bb[2], y0 = bb[1], y1 = bb[3];
    for (let y = y0; y <= y1; y++) {
      const row = y * W;
      for (let x = x0; x <= x1; x++) {
        const i = row + x, p = partA[i];
        if (p === 0) continue;
        marked[i] = 0;
        // 1. silhouette outline (4-neighbour next to empty)
        if (partA[i - 1] === 0 || partA[i + 1] === 0 || partA[i - W] === 0 || partA[i + W] === 0) {
          let k = 1;
          if (selout) {
            let fx = 0, fy = 0;
            for (let d = 0; d < 8; d++) if (partA[i + NY[d] * W + NX[d]] === 0) { fx += NX[d]; fy += NY[d]; }
            const fl = Math.hypot(fx, fy);
            if (fl > 0 && (fx * lx + fy * ly) / fl > 0.45) k = key0[p];
          }
          tone[i] = k;
          continue;
        }
        const n = nSteps[p], gp = group[p];
        let s = base[p] - dim[p];
        if (!flat[p]) {
          // 2. seam: the part behind gets its darkest step where a part in front touches it
          let seamHere = false;
          if (seam[p]) {
            const a = partA[i - 1], b = partA[i + 1], c = partA[i - W], d = partA[i + W];
            seamHere = (a > p && group[a] !== gp) || (b > p && group[b] !== gp) || (c > p && group[c] !== gp) || (d > p && group[d] !== gp);
          }
          if (seamHere) s = 0;
          else {
            // 3. form: march toward / away from the light inside this part
            let dL = MARCH, dD = MARCH, hitL = 0;
            for (let k = 1; k <= MARCH; k++) {
              const xx = x + MX[k], yy = y + MY[k];
              const q = xx < 0 || yy < 0 || xx >= W || yy >= H ? 0 : partA[yy * W + xx];
              if (q === 0 || group[q] !== gp) { dL = k; hitL = q; break; }
            }
            for (let k = 1; k <= MARCH; k++) {
              const xx = x - MX[k], yy = y - MY[k];
              const q = xx < 0 || yy < 0 || xx >= W || yy >= H ? 0 : partA[yy * W + xx];
              if (q === 0 || group[q] !== gp) { dD = k; break; }
            }
            const span = dL + dD - 1, t = (dL - 0.5) / span;
            let st = 0;
            if (fin[p] === 1) {                           // metal: hard bands, a dark reflection band, a bounce rim
              if (span <= 2) st = t < 0.5 ? 2 : -1;
              else st = t < 0.14 ? 2 : t < 0.3 ? 1 : t < 0.46 ? -2 : t < 0.7 ? 0 : t < 0.88 ? -1 : 1;
              if (dL === 2 && hitL === 0) st = 2;
            } else if (span <= 2) st = t < 0.5 ? 1 : 0;
            else if (span >= 10) {                        // a big mass: five bands across it
              st = t < 0.1 ? 2 : t < 0.3 ? 1 : t > 0.86 ? -2 : t > 0.64 ? -1 : 0;
              if (dL === 2 && hitL === 0) st = 2;
            } else {
              if (t < 0.26) st = 1;
              else if (t > 0.7) st = -1;
              if (span >= 7 && t > 0.88) st = -2;
              // rim: the cells right under a light-facing silhouette edge (outline cell at k = 1, empty at k = 2)
              if (dL === 2 && hitL === 0 && span >= 4) st = 2;
            }
            if (fin[p] === 2 && span >= 4 && t < 0.12) st = 2;   // gloss: a narrow highlight on the lit edge
            // occlusion: a part in FRONT lies toward the light, close by
            if (hitL > p && dL <= 2) st = st > 0 ? 0 : st - 1;
            s += st;
          }
          if (!seamHere) { const pf = pattern[p]; if (pf) { const ps = patternAt(pf, i, x, y); if (ps !== 0) { s += ps; marked[i] = 1; } } }
        } else {
          const pf = pattern[p];
          if (pf) s += patternAt(pf, i, x, y);
        }
        tone[i] = key0[p] + (s < 0 ? 0 : s > n - 1 ? n - 1 : s);
      }
    }
    // 4. no lone px: an inside cell whose colour none of its 8 neighbours shows takes the tone most of its 4 neighbours
    // in the same part have (the darker on a tie). Each sweep decides for every cell first (fixT), then writes; a
    // second sweep catches a px the first one left alone or made. Form tones and a pattern's marks are cleaned apart: a
    // cell the pattern changed takes a tone only from the mark's own cells and lends it to no other, so a band keeps
    // one tone to its lit end and a 1 px fleck stays as drawn.
    for (let sweep = 0; sweep < 2; sweep++) {
      let lone = 0;
      for (let y = y0; y <= y1; y++) {
        const row = y * W;
        for (let x = x0; x <= x1; x++) {
          const i = row + x, p = partA[i];
          fixT[i] = 0;
          if (p === 0 || flat[p]) continue;
          if (partA[i - 1] === 0 || partA[i + 1] === 0 || partA[i - W] === 0 || partA[i + W] === 0) continue;   // the outline
          const c = colors[tone[i]];
          let same = false;
          for (let d = 0; d < 8; d++) if (colors[tone[i + NY[d] * W + NX[d]]] === c) { same = true; break; }
          if (same) continue;
          const lo = key0[p], hi = lo + nSteps[p], mk = marked[i];
          let best = 0, bestN = 0;
          for (let k = 0; k < 4; k++) {
            const q = tone[i + N4[k]];
            if (partA[i + N4[k]] !== p || q < lo || q >= hi || marked[i + N4[k]] !== mk) continue;
            let m = 0;
            for (let e = 0; e < 4; e++) if (partA[i + N4[e]] === p && tone[i + N4[e]] === q && marked[i + N4[e]] === mk) m++;
            if (m > bestN || (m === bestN && q < best)) { bestN = m; best = q; }
          }
          if (bestN > 0) { fixT[i] = best; lone++; }
        }
      }
      if (!lone) break;
      // two lone cells side by side would trade tones for ever: where the cell a tone comes from is changing too, only
      // the lighter of the two changes (the pair ends on the darker tone)
      for (let y = y0; y <= y1; y++) {
        const row = y * W;
        for (let x = x0; x <= x1; x++) {
          const i = row + x, q = fixT[i];
          if (q === 0 || q < tone[i]) continue;
          for (let k = 0; k < 4; k++) { const j = i + N4[k]; if (fixT[j] !== 0 && tone[j] === q && partA[j] === partA[i] && marked[j] === marked[i]) { fixT[i] = 0; break; } }
        }
      }
      for (let y = y0; y <= y1; y++) { const row = y * W; for (let x = x0; x <= x1; x++) if (fixT[row + x]) tone[row + x] = fixT[row + x]; }
    }
  }

  return F;
}
