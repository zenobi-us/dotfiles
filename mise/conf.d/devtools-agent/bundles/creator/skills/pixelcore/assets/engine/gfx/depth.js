// @ts-check
// Depth model shared by baking, batching and lighting — DATA, not constants.
//
// z in (0, 1]: 0 = nearest the camera, 1 = the far sky. A pixel stores z as a byte (zToByte); byte 0 = empty,
// byte 255 = sky (unlit backdrop). The model names a set of BANDS (nominal z + parallax) and derives every
// threshold the passes need from them; `model.glsl` is the matching block of GLSL `#define`s (gl.js puts it at the
// top of every program the renderer compiles, so shaders and JS never disagree).
//
// Default bands (role-neutral names; parallax 1 unless given):
//   NEAR    0.06  ×1.25   nearest foreground (silhouettes that frame the view)
//   FORE    0.14  ×1.10   foreground dressing in front of the action
//   FRONT   0.30          front edge of the PLAY BAND (what lies on the action plane: occludes and emits into 2D light)
//   HERO    0.36          the main actor (drawn in front of other actors)
//   ACTOR   0.38          actors / creatures / moving things (Batch default)
//   SURFACE 0.42          walkable surfaces, terrain, solid structure (PixelBuf default)
//   PROP    0.46          props standing on / against surfaces
//   WALL    0.56          back wall of the play band (last depth that casts / receives play-plane light)
//   BG1     0.68  ×0.75   background layers (constant, rigid light; fog)
//   BG2     0.80  ×0.50
//   BG3     0.92  ×0.25
//   SKY     1.00  ×0.05   sky backdrop (unlit)
//
// Layers are told apart by their NOMINAL z: two parallax layers closer than `tol` (0.045) merge into one scroll class,
// so give each its own z. Pixels of a layer may vary within ±0.03 of the nominal z (contact shadows come from that).
//
// Derived values (all overridable through createDepthModel's second argument):
//   playMin = FRONT − 0.05     playMax = WALL        the play band: occluders + emitters of the 2D light
//   behind  = WALL + 0.02      z beyond this is "behind the play plane" (rigid background rules apply)
//   frameZ  = 0.18             z below this is the framing band (env.frame paints it one flat tone)
//   fullFg  = FRONT − 0.02     foreground light weight reaches 1 here (env.fgLight below frameZ)
//   bgStart = mid(WALL, first background band)   layers beyond it are background layers
//   skyZ    = 0.97             a layer at or beyond this z is a sky layer
//   airZ    = 0.5              area glow (env.areaGlow) is added to pixels at or beyond this z
//   far     = the last band before SKY (end of the ambient near→far ramp)

/** @typedef {{ z: number, parallax?: number }} BandDef */
/** @typedef {{ name: string, z: number, parallax: number }} Band */

/** @type {Readonly<Record<string, BandDef>>} */
export const DEFAULT_BANDS = Object.freeze({
  NEAR: { z: 0.06, parallax: 1.25 },
  FORE: { z: 0.14, parallax: 1.10 },
  FRONT: { z: 0.30 },
  HERO: { z: 0.36 },
  ACTOR: { z: 0.38 },
  SURFACE: { z: 0.42 },
  PROP: { z: 0.46 },
  WALL: { z: 0.56 },
  BG1: { z: 0.68, parallax: 0.75 },
  BG2: { z: 0.80, parallax: 0.50 },
  BG3: { z: 0.92, parallax: 0.25 },
  SKY: { z: 1.0, parallax: 0.05 },
});

/** bands every model must have (the passes refer to them by role) */
const REQUIRED = ['FRONT', 'HERO', 'ACTOR', 'SURFACE', 'WALL'];

/** @param {number} n GLSL float literal */
const fl = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/**
 * z at or beyond which a PAINTED pixel is sky: PixelBuf.brush and the baker write byte 255 for it (unlit, unfogged, the
 * sky's scroll class) — the depth model's skyZ. Only byte 255 is sky in the composite, so without the snap a sky layer
 * at z 0.98 or 0.995 was lit and fogged like a far layer.
 */
export const SKY_SNAP_Z = 0.97;
/** z (0..1] → depth byte 1..255 (exact; painting snaps z ≥ SKY_SNAP_Z to 255 on top of this). @param {number} z */
export const zToByte = (z) => Math.max(1, Math.min(255, Math.round(z * 255)));
/** @param {number} b */
export const byteToZ = (b) => b / 255;

/**
 * @typedef {Object} DepthModel
 * @property {Readonly<Record<string, number>>} Z          nominal z per band name
 * @property {Readonly<Record<string, number>>} PARALLAX   parallax per band name
 * @property {ReadonlyArray<Band>} bands                   sorted near → far
 * @property {number} playMin @property {number} playMax  @property {number} behind  @property {number} frameZ
 * @property {number} fullFg  @property {number} bgStart  @property {number} skyZ    @property {number} airZ
 * @property {number} far     @property {number} tol
 * @property {number} bgSplit1 @property {number} bgSplit2   z thresholds between BG1|BG2 and BG2|BG3 (per-layer ambient)
 * @property {(z: number) => number} zToByte
 * @property {(b: number) => number} byteToZ
 * @property {(z: number) => number} parallaxOf           step function of z (halfway between bands of different parallax)
 * @property {string} glsl                                 `#define` block for shaders
 * @property {string} parallaxGlsl                         the step function as a GLSL expression of `z`
 */

/**
 * Build a depth model from band definitions.
 * @param {Record<string, BandDef>} [bands] name → { z, parallax? } (default DEFAULT_BANDS). Must contain FRONT, HERO,
 *   ACTOR, SURFACE and WALL; more bands (any names) may be added.
 * @param {Partial<{ playMin: number, playMax: number, behind: number, frameZ: number, fullFg: number, bgStart: number,
 *   skyZ: number, airZ: number, tol: number }>} [over] derived values to override
 * @returns {DepthModel}
 */
export function createDepthModel(bands = DEFAULT_BANDS, over = {}) {
  /** @type {Band[]} */
  const list = [];
  for (const name of Object.keys(bands)) {
    const b = bands[name];
    if (!b || typeof b.z !== 'number' || !(b.z > 0 && b.z <= 1)) throw new Error(`depth band ${name}: z must be in (0, 1]`);
    list.push({ name, z: b.z, parallax: typeof b.parallax === 'number' ? b.parallax : 1 });
  }
  for (const r of REQUIRED) if (!list.some((b) => b.name === r)) throw new Error(`depth model needs a ${r} band`);
  list.sort((a, b) => a.z - b.z);
  /** @type {Record<string, number>} */ const Z = {};
  /** @type {Record<string, number>} */ const PARALLAX = {};
  for (const b of list) { Z[b.name] = b.z; PARALLAX[b.name] = b.parallax; }
  const WALL = Z.WALL, FRONT = Z.FRONT;
  const bg = list.filter((b) => b.z > WALL && b.parallax !== 1 && b.z < 0.97);
  const sky = list.filter((b) => b.z >= 0.97);
  const far = bg.length ? bg[bg.length - 1].z : WALL;
  const mid = (/** @type {number} */ a, /** @type {number} */ b) => (a + b) / 2;
  const bgStart = over.bgStart ?? (bg.length ? mid(WALL, bg[0].z) : mid(WALL, 1));
  const bgSplit1 = bg.length > 1 ? mid(bg[0].z, bg[1].z) : 2;
  const bgSplit2 = bg.length > 2 ? mid(bg[1].z, bg[2].z) : 2;

  // parallax step function: consecutive bands of equal parallax form a group; the threshold between two groups is
  // halfway between the last band of one and the first of the next
  /** @type {Array<[number, number]>} [upper z bound, parallax] */
  const steps = [];
  for (let i = 0; i < list.length; i++) {
    const b = list[i], n = list[i + 1];
    if (!n) { steps.push([Infinity, b.parallax]); break; }
    if (n.parallax !== b.parallax) steps.push([mid(b.z, n.z), b.parallax]);
  }
  const parallaxOf = (/** @type {number} */ z) => { for (const [t, p] of steps) if (z < t) return p; return steps[steps.length - 1][1]; };
  let pg = fl(steps[steps.length - 1][1]);
  for (let i = steps.length - 2; i >= 0; i--) pg = `(z) < ${fl(steps[i][0])} ? ${fl(steps[i][1])} : ${pg}`;

  const m = {
    playMin: over.playMin ?? FRONT - 0.05, playMax: over.playMax ?? WALL,
    behind: over.behind ?? WALL + 0.02, frameZ: over.frameZ ?? 0.18, fullFg: over.fullFg ?? FRONT - 0.02,
    skyZ: over.skyZ ?? 0.97, airZ: over.airZ ?? 0.5, tol: over.tol ?? 0.045,
  };
  const zbHero = Math.round(Z.HERO * 255), zbActor = Math.round(Z.ACTOR * 255);
  const glsl = [
    `#define Z_FRONT ${fl(FRONT)}`,
    `#define Z_WALL ${fl(WALL)}`,
    `#define Z_FAR ${fl(far)}`,
    `#define Z_SURFACE ${fl(Z.SURFACE)}`,
    `#define PLAY_Z_MIN ${fl(m.playMin)}`,
    `#define PLAY_Z_MAX ${fl(m.playMax)}`,
    `#define Z_BEHIND ${fl(m.behind)}`,
    `#define Z_FRAME ${fl(m.frameZ)}`,
    `#define Z_FULL_FG ${fl(m.fullFg)}`,
    `#define Z_BG_START ${fl(bgStart)}`,
    `#define Z_BG_SPLIT1 ${fl(bgSplit1)}`,
    `#define Z_BG_SPLIT2 ${fl(bgSplit2)}`,
    `#define Z_AIR ${fl(m.airZ)}`,
    `#define CLS_TOL ${fl(m.tol)}`,
    `#define ZB_ACTOR_MIN ${fl(zbHero - 1)}`,       // actor band (HERO … ACTOR), z bytes ±1
    `#define ZB_ACTOR_MAX ${fl(zbActor + 1)}`,
    `#define ZB_HERO_MAX ${fl(zbHero + 1.5)}`,      // the HERO band's own pixels (a carried light's owner)
    `#define PARALLAX_OF(z) (${pg})`,
  ].join('\n') + '\n';
  return Object.freeze({
    Z: Object.freeze(Z), PARALLAX: Object.freeze(PARALLAX), bands: Object.freeze(list),
    ...m, bgStart, bgSplit1, bgSplit2, far,
    zToByte, byteToZ, parallaxOf, glsl, parallaxGlsl: pg,
  });
}

/** The default model (DEFAULT_BANDS). */
export const DEPTH = createDepthModel();
/** Nominal z of the default bands: Z.NEAR … Z.SKY. */
export const Z = DEPTH.Z;
/** Parallax of the default bands. */
export const PARALLAX = DEPTH.PARALLAX;
/** Play band of the default model. */
export const PLAY_Z_MIN = DEPTH.playMin;
export const PLAY_Z_MAX = DEPTH.playMax;
