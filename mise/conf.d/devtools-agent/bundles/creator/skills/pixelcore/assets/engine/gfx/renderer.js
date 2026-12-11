// @ts-check
// Renderer — orchestrates the frame pipeline.
//
//   const r = createRenderer(canvas, { width: 640, height: 360 });   // any internal resolution
//   r.setEnvironment(env);  r.setLayers(layers);
//   each frame:  r.begin(camera[, time]);  r.batch / r.fx / r.ui / r.addLight(...)  ;  r.end();
//
// Frame (all targets BUF = (W+2)×(H+2); texture row 0 = TOP of the view; see shaders/common.glsl.js):
//   1 gbuffer    sky → baked layers → Batch                         passes/gbuffer.js
//   2 extract    play-plane emission + occluders (+ point lights)   passes/extract.js   → ctx.scene
//   3 sun, gi, shafts   LIGHT PASSES (plug-ins, below); each is created and rendered inside try/catch: on failure
//                it is disabled with one console.warn and replaced by a neutral texture (sun = white, others = black)
//   4 composite  shade + fog + shafts → hdr                         passes/composite.js
//   5 fx         blended world-space primitives into hdr            passes/fx.js
//   6 bloom      light pass → texture added in grade
//   7 grade      exposure/contrast/saturation/tint + palette snap → final   passes/lut.js
//   8 ui         screen-space layer in exact colours                passes/uipass.js
//   9 present    integer upscale, per-layer sub-pixel scroll, UI on top     passes/present.js
//
// RESOLUTION is a parameter (width × height, default 640 × 360); shaders get it as `#define`s (VIEW_W, VIEW_H,
// VIEW_HALF) together with the DEPTH MODEL (opts.depth; depth.js), registered for the context through gl.js
// setShaderDefines before any program is compiled. Present: largest integer scale that fits the canvas (letterboxed,
// opts.letterbox colour), DPR-aware drawing buffer (autoResize), fractional sharp-bilinear only when the canvas is
// smaller than the view.
//
// LIGHT PASSES (plug-ins). Four slots — 'sun', 'gi', 'shafts', 'bloom' — each filled by a factory
//   factory(gl, caps, size) → { render(ctx[, hdrTex]) → WebGLTexture, setQuality?(q), dispose?(), resetHistory?(), … }
// size = { width, height } of the buffer, plus `depth` (the depth model), `viewWidth`, `viewHeight`, `pad`. Defaults
// come from the registry (registerLightPass(slot, factory) replaces one for every renderer created afterwards);
// opts.passes = { slot: factory | false } overrides per renderer, opts.nopasses (true | 'gi,bloom' | ['gi']) and
// r.setPassEnabled(slot, on) switch them off. An off or failed pass costs nothing and is replaced by its neutral
// texture (sun = white: everything lit; gi / shafts / bloom = black: no light added), so every combination renders.
// The context a pass receives (PassContext, `r.ctx`) is documented at `ctx` below.
//
// RIGID BACKGROUND. Behind the play plane every light / haze / sky / fog term is a function of the receiving pixel's
// own layer position; nothing there is recomputed per frame from the screen, so it never re-forms when the camera
// moves — and it still looks lit:
//   * frozen light: the shafts pass (a screen-space effect) is run once per scene over the static scene at a row of
//     cameras and accumulated per scroll layer in that layer's own pixels (freezeLight below; shafts.js FROZEN LIGHT);
//   * the sky gradient / glow at the pixel's home view (common.glsl.js HOME_VIEW), the well anchored in far-layer px;
//   * constant GI behind the play plane (env.gi.far), fog height at the home world y, dither anchored per layer;
//   * the play plane is a rigid layer too: world-space caster map for the sun (freezeCast), the scene's sky light in a
//     world-space map for the GI (skyStep), darkness in a world-space map (setDarkMap).
//   * light of a place on the layers behind it: env.areas (columns and pools, each with its own colour, at the point's
//     home camera in every layer's own px) and env.fog.layers (a band's own fog) are constants of the layer; env.rim
//     (light from behind on silhouette edges) and env.dof only ever change play-plane and foreground px;
//   Known-bad mode for checking a rigid test: env.shafts.overlay = 'far' (every layer reads the far layer's frozen
//   band, which then slides over the nearer layers: ~80 % of a near background layer re-forms on a 160 px pan, against
//   ≤ ~2 % normally). opts.shaftMarch / r.shaftMarch lets the per-frame (non-rigid) march run where no frozen texture
//   exists (debug).
//
// The render path allocates no objects, arrays or closures per frame: instance data is streamed from growable typed
// arrays and every non-integer uniform is uploaded from a typed array (see createResolvedEnv). What remains is V8
// boxing the doubles returned by performance.now() (per-pass CPU timing, `profile` option, sampled every 16th frame).
//
// Tools: r.calibrate() → Promise<tier> · r.bench({ frames }) GPU ms per light pass by interleaved subtraction ·
// r.settle(n) re-render until the GI has converged (captures) · r.captureDataURL(view) settles first ·
// r.setAutoQuality(on | opts) AUTO tier (./governor.js) · r.debugView = any of DEBUG_VIEW_NAMES ·
// r.setZoom(k, cx, cy) punch-in by a whole factor (a cut; present.js) · stats.ambientCeiling (flat-light warning) ·
// stats.key (what the env asks of the key: shadows, cast, cookie, drift, shafts, rim).

import { createContext, createGpuTimer, createTarget, createTexture, gpuMemory, setShaderDefines } from './gl.js';
import { Batch } from './batch.js';
import { prebuildPaletteLUT } from './palette.js';
import { createGovernor, TIERS } from './governor.js';
import { DEPTH, createDepthModel } from './depth.js';
import { createGBufferPass, MAX_CLS } from './passes/gbuffer.js';
import { materialCount, materialsUnlit } from './material.js';
import { createExtractPass, MAX_LIGHTS } from './passes/extract.js';
import { createCompositePass, COMPOSITE_MODE } from './passes/composite.js';
import { MAX_AREAS } from './shaders/composite.glsl.js';
import { FxBatch } from './passes/fx.js';
import { createGradePass } from './passes/lut.js';
import { envPeriod, envDrift, ditherNotice, DITHER_MAX } from './lightenv.js';
import { unitOf } from '../core/scale.js';
import { UiBatch } from './passes/uipass.js';
import { createPresentPass } from './passes/present.js';
import { createSunPass } from './passes/sun.js';
import { createGIPass } from './passes/gi.js';
import { createSkyMap } from './passes/gi-sky.js';
import { createShaftsPass } from './passes/shafts.js';
import { createBloomPass } from './passes/bloom.js';
export { LIGHT_ENV_FIELDS } from './lightenv.js';

export const PAD = 1;
/** "no limit" for the play layers' extent (world px), small enough that a camera can be taken off it in 32 bits */
const PLAY_FAR = 1 << 29;
/** default view size (any size works: createRenderer options width / height) */
export const DEFAULT_WIDTH = 640, DEFAULT_HEIGHT = 360;
/** default GI guard band in px (RendererOptions.guard / r.setGuardBand): with the sky in the scene's sky map, what
 *  still changes on the play plane when the camera moves is emitters crossing the edge of the light scene. 48 px
 *  keeps that to a fraction of a per cent of the play plane for an 8 px move; 64 and 96 buy little more.
 *  Cost: +2 % GI time, +2 MB of targets. */
export const GI_GUARD_DEFAULT = 48;
export const DEBUG_VIEW_NAMES = Object.freeze([
  'final', 'prelut', 'albedo', 'depth', 'normal', 'emissive', 'occluder', 'scene', 'sun', 'gi', 'shafts', 'fog',
  'light',      // the light × 0.5 (light 2 = white); above 2 a diagonal hatch whose density is the stop (2–4, 4–8, 8+)
  'lightstops', // the light in stops: every doubling one equal step of grey, never clips (light 1 ≈ 67 %, 8 = white)
  'hdr', 'bloom',
  'haze',   // the air light AS COMPOSITED (frozen shafts × depth weight + area glow); 'shafts' is the pass's texture —
            // in a scrolling scene the frozen atlas of per-layer bands, not a screen image
  'material',  // the material id of every px (gfx/material.js): 0 dark grey, every other id its own flat hue
  'occlusion', // the baked ao byte: white = open, darker = deeper in contact / crevice occlusion
  'shadow', // the key's SHADOW TERM alone (depth and cast shadows; 'sun' is shadow × the cloud cookie, so a drifting
            // cookie darkens it with no caster at all): what "does anything cast?" is read from
]);

/** the light-pass slots, in frame order */
export const LIGHT_PASS_SLOTS = Object.freeze(/** @type {const} */ (['sun', 'gi', 'shafts', 'bloom']));
/** @typedef {'sun'|'gi'|'shafts'|'bloom'} LightPassSlot */
/** @typedef {(gl: WebGL2RenderingContext, caps: import('./gl.js').GLCaps, size: any) => any} LightPassFactory */
/** @type {Record<LightPassSlot, LightPassFactory|null>} */
const PASS_REGISTRY = { sun: createSunPass, gi: createGIPass, shafts: createShaftsPass, bloom: createBloomPass };
/** neutral texture of a slot when its pass is off: white = "fully lit" (sun), black = "adds nothing" */
const PASS_NEUTRAL_WHITE = { sun: true, gi: false, shafts: false, bloom: false };

/**
 * Replace the default factory of a light-pass slot (renderers created afterwards use it); null = no pass in that slot.
 * @param {LightPassSlot} slot @param {LightPassFactory|null} factory
 */
export function registerLightPass(slot, factory) {
  if (!(slot in PASS_REGISTRY)) throw new Error(`registerLightPass: unknown slot "${slot}" (${LIGHT_PASS_SLOTS.join(', ')})`);
  PASS_REGISTRY[slot] = factory;
}
/** @param {LightPassSlot} slot @returns {LightPassFactory|null} the registered default factory */
export const getLightPass = (slot) => PASS_REGISTRY[slot] ?? null;

/**
 * @typedef {Object} RendererOptions
 * @property {number} [width]        internal view width in px (default 640)
 * @property {number} [height]       internal view height in px (default 360)
 * @property {import('./depth.js').DepthModel | Record<string, { z: number, parallax?: number }>} [depth]
 *                                   depth model (depth.js createDepthModel) or band definitions; default DEPTH
 * @property {Partial<Record<LightPassSlot, LightPassFactory|false|null>>} [passes]  per-slot factory overrides
 * @property {boolean|string|string[]} [nopasses]  true = disable every light pass; or a list, e.g. 'gi,bloom'
 * @property {'high'|'med'|'low'} [quality]   light quality tier; default 'high' (AUTO is opt-in: r.setAutoQuality)
 * @property {number} [scale]        force the present scale (0/undefined = largest integer that fits)
 * @property {boolean} [autoResize]  keep the drawing buffer at CSS size × devicePixelRatio (default true;
 *                                   the canvas must be sized by CSS)
 * @property {boolean} [subpixel]    shift the image by the camera's fractional remainder (default true)
 * @property {boolean} [profile]     per-pass CPU ms in stats.passMs (default true; sampled every 16th frame)
 * @property {boolean} [gpuTiming]   collect per-pass GPU ms in stats.gpuMs (default false)
 * @property {boolean} [debugGL]     call gl.getError() after every pass and report (slow; default false)
 * @property {number} [guard]        GI guard band in px, 0..128 (default GI_GUARD_DEFAULT)
 * @property {boolean} [skyMap]      bake the scene's sky light into a world-space map (default true; false = the GI
 *                                   traces the sky from the screen every frame: not rigid)
 * @property {boolean} [shaftMarch]  debug: let the per-frame shaft march run in a scene whose light should be frozen
 *                                   while no frozen texture exists (NOT rigid)
 * @property {[number, number, number]} [letterbox]  bar colour, 0..1 sRGB (default near-black)
 */

const num = (v, d) => (typeof v === 'number' && v === v ? v : d);
const set3 = (dst, src, r, g, b) => {
  if (src && src.length >= 3) { dst[0] = src[0]; dst[1] = src[1]; dst[2] = src[2]; }
  else { dst[0] = r; dst[1] = g; dst[2] = b; }
};
const EMPTY = Object.freeze({});
/** The fill (env.ambient.near) may reach this share of the key (sun + strongest light) before stats.ambientCeiling
 *  reports flat light (env.ambient.ceiling = a share replaces it and turns the console line on). */
export const AMBIENT_CEILING = 0.5;
const AREA_GREY = Object.freeze([0.2, 0.2, 0.2]), WHITE3 = Object.freeze([1, 1, 1]);
/** env.rim.solid default: the share of a rim px that is the light's own colour whatever the albedo under it. */
export const RIM_SOLID = 0.5;
/** env.rim.plane defaults: px wide where the edge faces the key squarely, the least thickness of a mass that takes the
 *  rim (px, into the mass and along the edge), and the share of the rim that is the light's own colour. */
export const RIM_PLANE = Object.freeze({ width: 2, minThick: 10, solid: 0.3 });
const lumaOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
let warnedFarWell = false;                   // env.sun.farWell without shafts: said once per page

/**
 * Resolved environment: defaults applied, packed into the typed arrays the passes upload with
 * uniform*fv. Reused every frame. (Typed arrays on purpose: a non-integer JS number handed to
 * gl.uniform1f/4f is boxed into a HeapNumber on every call; an array upload allocates nothing.)
 */
export function createResolvedEnv() {
  const f = (n) => new Float32Array(n);
  return {
    // frame
    camF: new Float64Array(2),   // float camera (world px of the view's top-left)
    camI: new Int32Array(2),     // floor(camera): world px of buffer pixel (1,1)
    time: f(1),
    // sky
    skyTop: f(3), skyBottom: f(3), skyGlowColor: f(3),
    skyGlow: f(3),               // x, y, radius — fractions of the view (radius: of its height)
    // shading
    ambNear: f(3), ambFar: f(3), sunColor: f(3),
    sun: f(4),                   // toLight.x, toLight.y, wrap, face (sun.face: key share of a camera-facing px)
    gi: f(4),                    // intensity, depthFalloff, normal strength, direction-texture sign
    light: f(4),                 // fgLight, emissiveGain, bands, skyGain
    fogNear: f(3), fogFar: f(3),
    fog: f(4),                   // density, start, heightFalloff, mist
    fog2: f(4),                  // height base y (world px; NaN = bottom of the view), 1/height range, 1/mist scale, mist speed
    shaft: f(3),                 // zNear, zFar, gain
    gain: f(2),                  // scene extract: emissive gain on the play plane, behind it
    lightGain: 0.35,
    // grade
    grade: f(8),                 // exposure, contrast, saturation, dither · env.dof: focus z, range, strength (0 = off), 1 / range
    tint: f(3),
    opts: f(4),                  // shoulder, palette mix, (snap mode — set by lut.js), bloom gain
    /** @type {any} */ palette: null, /** @type {any} */ paletteB: null,
    // darkness
    dark: 0,                     // env.dark 0..1: darkness of the play plane and foreground (× the darkness map)
    darkFar: 0,                  // what everything BEHIND the play plane dims by: env.darkFar (eased), never env.dark
    darkNow: 0, darkT: 0, /** @type {any} */ darkEnv: null,   // easing state of darkFar
    farAmbNear: f(3), farAmbFar: f(3), farSun: f(3),   // ambient / sun colour for pixels behind the play plane
    frame: f(4),                 // linear rgb of the framing band, a = its z (px nearer than it are flat; 0 = env.frame unset)
    shaftCol: f(4),              // shaft colour × intensity × 0.4, a = beam contrast
    shaftQ: f(4),                // shaft levels (0 = smooth), amount of the top level, far-sun well lo, hi
    far: f(4),                   // sun.farWell, lit clamp of non-emissives, mist fps, fog.form
    far2: f(4),                  // sun.farShadow on, key share in full shade, ambient.form, fog.hue
    misc: f(4),                  // shafts.sky (share of the haze over sky px), lights.penumbra, sun.farShadowAir, fog.keepShade
    matK: f(4),                  // materials: unused, occlusion.fill, occlusion.key, luminance the gloss stops under (0 = none)
    warm: f(4),                  // env.warmCap: clamp, knee, r/g ratio lo, hi (lo >= hi: off)
    // analytic point lights (env.lights; composite.js)
    pt: f(4),                    // k (0 = term off), falloff and cutoff as fractions of the radius, budget (0 = default)
    ptT: f(3), ptV: f(3),        // falloff thresholds on e^(-d/falloff)·vis and the value of each step
    ptOpt: f(4),                 // shadowMin, soakOwn px, soakOther px, free px
    ptN: f(2),                   // normal strength, march stride px
    ptTint: f(3),                // multiplies the light colour in the surface term
    ptColor: f(4),               // env.lights.color: one colour for every 'point' / 'spark' light, a = 1 when set
    ptNear: f(3),                // env.lights.tintNear: extra tint of the surface term next to the light
    ptQ: f(4),                   // falloff levels (0 smooth, −1 three hard steps), fade end, spark light on its carrier, unused
    spark: f(4),                 // lights of kind 'spark': k, reach × radius, share kept in a lit scene, unused
    pool: f(4),                  // plain lights as pools in a dark scene: k × darkness, reach × radius, least intensity, own colour
    ptDith: f(4),                // point falloff dither width, flat levels of the spark, dither between those levels, unused
    ptBreath: f(2),              // breath of the 'point' lights' analytic term: amplitude, clock (rad)
    glowL: f(2),                 // lights of kind 'glow': gain × intensity, reach × radius
    ptW: f(4),                   // wobble of a point light's falloff, of the spark's, pool normal strength (< 0: the lights'), 1 / noise cell px
    poolQ: f(4),                 // pools of plain lights: flat levels (0 = smooth), dither between levels, wobble, unused
    ptArrive: -1,                // env.lights.arrive: ticks a light that comes on takes to come in (−1 = composite.js default, 9)
    actor: f(4),                 // least light an actor-band pixel (HERO … ACTOR) receives (env.actorLight), a = on
    toe: f(4),                   // env.toe: the darkest a lit pixel gets (linear rgb), a = on
    area: f(4 * MAX_AREAS), areaCount: 0,   // env.areas[]: world x, y of the glow's base, half width, height (px; a pool:
                                 // its centre, half width, half height) — up to MAX_AREAS (8)
    areaCol: f(4 * MAX_AREAS),   // per area: colour × gain × level (linear add at the core level), a = onMaterial share
    areaK: f(4 * MAX_AREAS),     // per area: shape (0 column, 1 pool), falloff per background band, pool edge wobble, 1 / wobble cell px (0 = 1 / 9)
    areaLv: f(3),                // env.areaGlow.levels: share of the three levels
    rim: f(4),                   // env.rim: whole-px step toward the light (x, y), width px, 1 = the foreground takes it too
    rimCol: f(4),                // rim colour × gain (linear, dimmed by the scene's constant darkness), a = 1 when on
    rimK: f(4),                  // share of the neighbour's emissive light, share of the area glow there, 1 + rim.solid (0 = no line), luminance cap (0 = none)
    rimP: f(4),                  // rim.plane: px wide on an edge facing the light along x / y (signed toward the light), least member thickness px (0 = off), unused
    playExt: Int32Array.of(-PLAY_FAR, -PLAY_FAR, PLAY_FAR, PLAY_FAR),   // the play layers' extent, world px inclusive (x0, y0, x1, y1): the rim reads nothing beyond it as an edge (setLayers; no play layer = no limit)
    fogL: f(12),                 // fog.layers.bg1 / bg2 / bg3: flat fog colour × (1 − darkFar), a = 1 when set
    fogLK: f(12),                // per band: 0 the one curve / 1 own density / 2 own fog share, the value, unused × 2
    post: f(4),                  // lut.js: bloom quantum (0 = smooth), dither behind the play plane, unused ×2
    land: f(4),                  // lut.js: share of the bloom that lands on surfaces (env.bloom.land), gain on albedo, cap, unused
    // rigid background: see freezeLight() below and shaders/common.glsl.js HOME_VIEW
    /** @type {any} gbuffer.js scroll classes (set once the pass exists) */ cls: null,
    skyGlowPar: 0,               // > 0: skyGlow[0] is the glow's x at camera 0 and it scrolls with this parallax (env.well)
    skyGlowParY: 0,              // the same for y when env.well.y is given
    giFar: f(4),                 // rgb = constant GI behind the play plane (gi.sky × gi.far × dark), a = 1 when in use
    frz: f(4),                   // frozen light: 1 / atlas size (texels), on (1 = the composite reads it), unused
    frzBand: f(4 * MAX_CLS),     // per scroll class: band y (texels), width, height, 1 when the class has a band
    frzOverlay: false,           // env.shafts.overlay === 'far': every layer reads the far layer's band (known-bad mode)
    frzBeam: f(13),              // ctx.shaftBeam of the freeze (home camera 0,0)
    /** @type {WebGLTexture|null} */ frzTex: null,
    /** @type {any} PassContext of the renderer (lights + scene for the point-light term) */ ctx: null,
    // darkness map (renderer.setDarkMap fills it, passes/composite.js uploads it)
    darkMap: { on: false, cols: 0, rows: 0, /** @type {Uint8Array|null} */ data: null, x: 0, y: 0, tile: 8, mean: 1, version: 0 },
    darkU: f(4),                 // env.dark (what map value 255 stands for), darkAmbient, sky scale of the GI, 1 = map in use
    giSkyL: f(3),                // env.gi.sky × that sky scale (the composite re-scales the skylight per pixel)
    ambNear0: f(3), ambFar0: f(3), sunColor0: f(3),   // play-plane ambient / sun BEFORE env.dark (the shader dims per pixel)
    skyLv: f(4),                 // sky.glow: flat levels (0 = off), dither between levels, radiusY (fraction of the view height; 0 = radius), ramp colours given (0/1)
    skyRamp: f(12),              // sky.glow.ramp: linear colour of level 1 … 4
    toe2: f(4),                  // toeAlbedo gain, 1 / reference albedo luma, fog.emissiveCut, lower limit of the albedo term
    ambL: f(12),                 // ambient.bg1 / bg2 / bg3 × (1 − darkFar), a = 1 when set
  };
}

/** steps of the point-light falloff: [u threshold, value] × 3 (env.lights.steps) */
const PT_T = [0.635, 0.32, 0.15], PT_V = [1.1, 0.42, 0.15];
/** constant GI behind the play plane = gi.sky × GI_FAR (env.gi.far): about the mean GI such layers get at rest */
const GI_FAR = 0.55;
/** env.bloom.land / landGain defaults: the share of the glow that lands on a surface as light on its material, and the
 *  gain on its (linear) albedo — a mid-tone material (≈ 0.25 linear) takes about the plain add (lut.glsl.js) */
export const BLOOM_LAND = 0.85, BLOOM_LAND_GAIN = 4;

/**
 * Read a LightEnv (every field optional; the field table is ./lightenv.js LIGHT_ENV_FIELDS) into the resolved struct.
 * All LightEnv colours are LINEAR rgb (palette.js hexToLinear converts 0xRRGGBB). Neutral defaults: white key light,
 * grey ambient and fog, no tint, no palette (no snap).
 * Exported for tests and tools (the renderer calls it every frame): resolveEnv(env, createResolvedEnv(), null, W, H).
 * @param {any} env @param {any} E @param {any} ctx the renderer's PassContext @param {number} W @param {number} H view size
 */
export function resolveEnv(env, E, ctx, W, H) {
  const UK = unitOf(W, H);                          // px DEFAULTS scale with the frame (core/scale.js)
  const sky = env.sky || EMPTY, glow = sky.glow || EMPTY;
  set3(E.skyTop, sky.top, 0.03, 0.03, 0.03);
  set3(E.skyBottom, sky.bottom, 0.05, 0.05, 0.05);
  set3(E.skyGlowColor, glow.color, 0, 0, 0);
  E.skyGlow[0] = num(glow.x, 0.5); E.skyGlow[1] = num(glow.y, 0.1); E.skyGlow[2] = num(glow.radius, 0.6);

  const amb = env.ambient || EMPTY;
  set3(E.ambNear, amb.near, 0.3, 0.3, 0.3);
  set3(E.ambFar, amb.far, 0.4, 0.4, 0.4);

  const sun = env.sun || EMPTY;
  const sunK = sun.enabled === false ? 0 : num(sun.intensity, env.sun ? 1 : 0.6);
  set3(E.sunColor, sun.color, 1, 1, 1);
  E.sunColor[0] *= sunK; E.sunColor[1] *= sunK; E.sunColor[2] *= sunK;
  let dx = 0.35, dy = 0.94;
  if (sun.dir && sun.dir.length >= 2) { dx = +sun.dir[0] || 0; dy = +sun.dir[1] || 0; }
  const dl = Math.sqrt(dx * dx + dy * dy);
  if (dl < 1e-6) { dx = 0; dy = 1; } else { dx /= dl; dy /= dl; }
  E.sun[0] = -dx; E.sun[1] = -dy;                    // sun.dir is the direction the light TRAVELS
  E.sun[2] = num(sun.wrap, 0.6);
  E.sun[3] = Math.min(1, Math.max(0, num(sun.face, 1)));

  const gi = env.gi || EMPTY;
  E.gi[0] = num(gi.intensity, 1); E.gi[1] = num(gi.depthFalloff, 2); E.gi[2] = num(gi.normal, 0.7); E.gi[3] = num(gi.dirSign, 1);
  E.gain[0] = num(gi.emissiveGain, 1); E.gain[1] = num(gi.bgGain, 0.3) * E.gain[0];
  E.lightGain = num(gi.lightGain, 0.35);

  const g = env.grade || EMPTY;
  E.light[0] = num(env.fgLight, 0.1); E.light[1] = num(env.emissiveGain, 0.5); E.light[2] = num(g.bands, 0); E.light[3] = num(sky.gain, 1);

  const fog = env.fog || EMPTY;
  set3(E.fogNear, fog.near, 0.21, 0.21, 0.21);
  set3(E.fogFar, fog.far, 0.52, 0.52, 0.52);
  E.fog[0] = env.fog ? num(fog.density, 0.825) : 0; E.fog[1] = num(fog.start, 0.46);
  E.fog[2] = num(fog.heightFalloff, 0); E.fog[3] = num(fog.mist, 0);
  E.fog2[0] = num(fog.baseY, NaN); E.fog2[1] = 1 / Math.max(1, num(fog.heightRange, H));
  E.fog2[2] = 1 / Math.max(4, num(fog.mistScale, 90 * UK)); E.fog2[3] = envDrift(env, num(fog.mistSpeed, 6 * UK));

  const sh = env.shafts || EMPTY;
  E.shaft[0] = num(sh.zNear, 0.5); E.shaft[1] = Math.max(num(sh.zFar, 0.95), E.shaft[0] + 0.01);
  E.shaft[2] = sh.enabled === false || (sh.enabled === undefined && !env.shafts) ? 0 : num(sh.gain, 1);
  E.frzOverlay = sh.overlay === 'far';

  const bloom = env.bloom || EMPTY;
  E.grade[0] = num(g.exposure, 1); E.grade[1] = num(g.contrast, 1); E.grade[2] = num(g.saturation, 1);
  E.grade[3] = Math.min(1, Math.max(0, num(g.dither, 0.03)));
  // depth of field (lut.glsl.js; play band and foreground only): focus z, range, strength, 1 / range. Off = strength 0
  const dof = env.dof;
  if (dof && typeof dof === 'object' && dof.enabled !== false) {
    const rg = Math.max(0.005, num(dof.range, (DEPTH.playMax - DEPTH.playMin) * 0.5 + 0.02));
    E.grade[4] = num(dof.focus, (DEPTH.playMin + DEPTH.playMax) * 0.5); E.grade[5] = rg;
    E.grade[6] = Math.min(1, Math.max(0, num(dof.strength, 0.6))); E.grade[7] = 1 / rg;
  } else { E.grade[4] = 0; E.grade[5] = 0; E.grade[6] = 0; E.grade[7] = 0; }
  set3(E.tint, g.tint, 1, 1, 1);
  E.palette = env.palette ?? null; E.paletteB = env.paletteB ?? null;
  E.opts[0] = Math.min(1, Math.max(0, num(g.shoulder, 0.6)));
  E.opts[1] = E.paletteB !== null ? Math.min(1, Math.max(0, num(env.paletteMix, 0))) : 0;
  E.opts[2] = 0;
  E.opts[3] = bloom.enabled === false ? 0 : num(bloom.gain, 1);

  if (ctx) { E.ctx = ctx; ctx.cls = E.cls; }          // ctx.cls: scroll classes for passes that dither in layer space (bloom.js)
  // light well anchored to the sky layer: the glow follows the world at the well's parallax
  const well = env.well;
  E.skyGlowPar = 0; E.skyGlowParY = 0;
  if (well && typeof well.x === 'number') {
    const wp = num(well.parallax, 0.25);
    if (E.cls && E.cls.far >= 0) {
      // rigid background: the sky shader places the glow per pixel, at the pixel's home camera (gbuffer.glsl.js)
      E.skyGlow[0] = well.x / W; E.skyGlowPar = wp;
      if (typeof well.y === 'number') { E.skyGlow[1] += well.y / H; E.skyGlowParY = wp; }
    } else {
      E.skyGlow[0] = (well.x - Math.floor(E.camF[0] * wp)) / W;
      if (typeof well.y === 'number') E.skyGlow[1] = (well.y - Math.floor(E.camF[1] * wp)) / H;
    }
  }
  // DARKNESS. env.dark dims everything that is not an analytic light on the play plane and foreground (the lights
  // restore light locally). It may change with where an actor stands, so it may only touch the play plane and the
  // foreground: everything behind the play plane dims by the scene's CONSTANT darkness instead — env.darkFar, eased
  // here at env.darkFarRate per second (3.5: a change lifts the whole scene over about a second). Without
  // env.darkFar the background follows env.dark.
  // With a darkness MAP set (renderer.setDarkMap) env.dark is what a map value of 255 stands for and the composite
  // dims every play-plane pixel by env.dark × map(world position) — the darkness of the place. The colours below are
  // then dimmed by the map's MEAN darkness only for what cannot read the map (the GI's skylight: ctx.skyScale; lit
  // particles: fx.js); the composite gets the un-dimmed ones (E.ambNear0 …) and E.darkU.
  // env.darkGain multiplies the play-plane darkness, env.darkFarGain the background's (tuning knobs).
  const dm = E.darkMap, mapOn = !!(dm && dm.on && dm.data);
  const dark = Math.min(1, Math.max(0, num(env.dark, 0) * Math.max(0, num(env.darkGain, 1))));
  const dkMean = mapOn ? dark * dm.mean : dark, lit = 1 - dkMean;
  E.dark = dark;
  let darkFar = dark;
  if (typeof env.darkFar === 'number') {
    const target = Math.min(1, Math.max(0, env.darkFar * Math.max(0, num(env.darkFarGain, 1)))), t = E.time[0], dt = t - E.darkT;
    if (E.darkEnv !== env || !(dt >= 0) || dt > 1) E.darkNow = target;          // new scene / env object, time jump: no blend
    else if (dt > 0) {
      E.darkNow += (target - E.darkNow) * (1 - Math.exp(-dt * Math.max(0, num(env.darkFarRate, 3.5))));
      if (Math.abs(target - E.darkNow) < 0.002) E.darkNow = target;
    }
    E.darkT = t; E.darkEnv = env;
    darkFar = Math.round(E.darkNow * 500) / 500;
  }
  E.darkFar = darkFar;
  const litFar = 1 - darkFar;
  // darkness keeps a FLOOR on the play plane — the fill dims by darkAmbient × dark (default 0.6) while key and
  // skylight dim by all of it, so a dark scene is dark with form left in it, not murk
  const darkAmb = Math.min(1, Math.max(0, num(env.darkAmbient, 0.6)));
  const litAmb = 1 - darkAmb * dkMean;
  if (ctx) ctx.skyScale = lit;                       // for the GI pass (env.gi.sky × skyScale): play-plane light
  E.darkU[0] = dark; E.darkU[1] = darkAmb; E.darkU[2] = lit; E.darkU[3] = mapOn ? 1 : 0;
  set3(E.giSkyL, gi.sky, 0, 0, 0);
  E.giSkyL[0] *= lit; E.giSkyL[1] *= lit; E.giSkyL[2] *= lit;
  for (let i = 0; i < 3; i++) {
    E.ambNear0[i] = E.ambNear[i]; E.ambFar0[i] = E.ambFar[i]; E.sunColor0[i] = E.sunColor[i];
    E.farAmbNear[i] = E.ambNear[i] * litFar; E.farAmbFar[i] = E.ambFar[i] * litFar; E.farSun[i] = E.sunColor[i] * litFar;
    E.ambNear[i] *= litAmb; E.ambFar[i] *= litAmb; E.sunColor[i] *= lit;
    E.fogNear[i] *= litFar; E.fogFar[i] *= litFar;   // fog only exists behind the play plane
  }
  E.shaft[2] *= litFar; E.light[3] *= litFar;
  // rigid background: behind the play plane the GI is the constant skylight (no play-plane light slides over the
  // far layers); gi.far scales it
  const giFar = Math.max(0, num(gi.far, GI_FAR)) * litFar * E.gi[0];
  set3(E.giFar, gi.sky, 0, 0, 0);
  E.giFar[0] *= giFar; E.giFar[1] *= giFar; E.giFar[2] *= giFar; E.giFar[3] = E.cls && E.cls.far >= 0 ? 1 : 0;
  // framing band: one fixed colour (env.frame = [r, g, b] or { color: [r, g, b], z }); z = how near a px must be to join
  // it (default Z_FRAME .18: NEAR .06 and FORE .14 do; a layer at .2 does not)
  const fr = env.frame && (env.frame.length >= 3 ? env.frame : env.frame.color);
  if (fr && fr.length >= 3) {
    set3(E.frame, fr, 0, 0, 0);
    E.frame[3] = Math.min(0.5, Math.max(0.01, num(env.frame.length >= 3 ? undefined : env.frame.z, E.frameZ0 ?? DEPTH.frameZ)));
  } else E.frame[3] = 0;
  // shafts: what the composite needs to quantise the haze at full resolution (shafts.js defaults repeated)
  const st = sh.streak || EMPTY, shK = num(sh.intensity, 0.75) * 0.4;
  set3(E.shaftCol, sh.color, 1, 1, 1);
  E.shaftCol[0] *= shK; E.shaftCol[1] *= shK; E.shaftCol[2] *= shK;
  E.shaftCol[3] = Math.min(1, Math.max(0, num(st.contrast, 0.26)));
  const fw = sun.farWellRange || EMPTY;
  E.shaftQ[0] = Math.max(0, Math.round(num(sh.levels, 3))); E.shaftQ[1] = Math.max(1e-3, num(sh.levelTop, 0.9));
  E.shaftQ[2] = num(fw[0], 0.05); E.shaftQ[3] = Math.max(num(fw[1], 0.35), E.shaftQ[2] + 1e-3);
  // sun.farWell gates the background's key by the frozen shaft haze (the light well). With no shafts there is no haze to
  // gate by: the gate would leave every far layer unlit, so it is off (and says so once)
  const shOn = !!(env.shafts && typeof env.shafts === 'object' && env.shafts.enabled !== false);
  E.far[0] = shOn ? Math.min(1, Math.max(0, num(sun.farWell, 0))) : 0;
  if (!shOn && num(sun.farWell, 0) > 0 && !warnedFarWell) {
    warnedFarWell = true;
    console.warn('[renderer] env.sun.farWell needs env.shafts (the well is the shaft haze): ignored, the far layers take the key everywhere. Light far planes without visible haze: shafts.intensity 0; shade part of a band: sun.farShadow + castKeyShade / paintKeyShade.');
  }
  E.far[1] = Math.max(0.05, num(env.litClamp, 0.7)); E.far[2] = Math.max(0, num(fog.mistFps, 10));
  E.far[3] = Math.min(1, Math.max(0, num(fog.form, 0)));
  // key shade baked into background layers (occ byte behind the play plane), the fill's own form, the haze's hue
  const fsh = sun.farShadow;
  E.far2[0] = fsh === undefined || fsh === null || fsh === false ? 0 : 1;
  E.far2[1] = Math.min(1, Math.max(0, typeof fsh === 'number' ? fsh : 0.15));
  E.far2[2] = Math.min(1, Math.max(0, num((env.ambient || EMPTY).form, 0)));
  E.far2[3] = Math.min(1, Math.max(0, num(fog.hue, 0)));
  E.misc[0] = Math.max(0, num(sh.sky, 1));
  E.misc[1] = Math.min(0.5, Math.max(0, num((env.lights || EMPTY).penumbra, 0)));
  // what is added AFTER the key on a px in baked key shade (both need sun.farShadow): the share of shafts + area glow
  // that still lands there (1 = all, the default) and the share of the haze taken off it
  E.misc[2] = Math.min(1, Math.max(0, num(sun.farShadowAir, 1)));
  E.misc[3] = Math.min(1, Math.max(0, num(fog.keepShade, 0)));
  // materials (gfx/material.js): how far a baked ao byte dims the fill and the key; the gloss stops under the bloom
  const oc = env.occlusion || EMPTY, blm = env.bloom || EMPTY;
  E.matK[1] = Math.min(1, Math.max(0, num(oc.fill, 0.6))); E.matK[2] = Math.min(1, Math.max(0, num(oc.key, 0.3)));
  E.matK[3] = blm.enabled !== false ? Math.max(0.05, num(blm.threshold, 0.95)) * 0.98 : 0;
  // warm cap (optional): warm light stops at warmCap.clamp through a shoulder
  const wc = env.warmCap;
  if (wc && typeof wc === 'object') {
    const ratio = wc.ratio || EMPTY;
    E.warm[0] = Math.max(0.05, num(wc.clamp, 0.45)); E.warm[1] = Math.min(1, Math.max(0.1, num(wc.knee, 0.6)));
    E.warm[2] = num(ratio[0], 1.15); E.warm[3] = num(ratio[1], 1.6);
  } else { E.warm[0] = 1; E.warm[1] = 1; E.warm[2] = 0; E.warm[3] = 0; }
  // analytic point lights (r.addLight kinds 'point', 'spark', 'glow'; pools of plain lights)
  const lt = env.lights || EMPTY, steps = lt.steps || EMPTY;
  E.pt[0] = lt.enabled === false ? 0 : Math.max(0, num(lt.k, 3)); E.pt[1] = Math.max(0.01, num(lt.falloff, 0.55));
  E.pt[2] = Math.max(0.1, num(lt.cutoff, 2));
  E.pt[3] = Math.min(16, Math.max(0, Math.round(num(lt.budget, 0))));   // lights shown in full (0 = composite.js POINT_BUDGET, 12)
  for (let i = 0; i < 3; i++) {
    const s = steps[i];
    E.ptT[i] = s ? num(s[0], PT_T[i]) : PT_T[i]; E.ptV[i] = s ? num(s[1], PT_V[i]) : PT_V[i];
  }
  E.ptOpt[0] = Math.min(1, Math.max(0, num(lt.shadowMin, 0))); E.ptOpt[1] = Math.max(0.5, num(lt.soak, 28 * UK));
  E.ptOpt[2] = Math.max(0.25, num(lt.shadow, 6 * UK)); E.ptOpt[3] = Math.max(0, num(lt.free, 3 * UK));
  E.ptN[0] = num(lt.normal, 0.3); E.ptN[1] = Math.max(1, num(lt.stride, 2));
  set3(E.ptTint, lt.tint, 1, 1, 1);
  if (lt.color && lt.color.length >= 3) { set3(E.ptColor, lt.color, 1, 1, 1); E.ptColor[3] = 1; } else E.ptColor[3] = 0;
  set3(E.ptNear, lt.tintNear, 1, 1, 1);
  const spark = lt.spark || EMPTY;
  E.ptQ[0] = Math.round(num(lt.levels, 0)); E.ptQ[1] = Math.min(0.95, Math.max(0.05, num(lt.fade, 0.4)));
  E.ptQ[2] = Math.min(1, Math.max(0, num(spark.self, 0.2))); E.ptQ[3] = 0;
  E.spark[0] = E.pt[0] > 0 && spark.enabled !== false ? Math.max(0, num(spark.k, 0.5)) : 0; E.spark[1] = Math.max(0.2, num(spark.reach, 1.5));
  E.spark[2] = Math.min(1, Math.max(0, num(spark.lit, 0.12))); E.spark[3] = 0;
  // actor light: the least light an actor-band pixel receives
  if (env.actorLight && env.actorLight.length >= 3) { set3(E.actor, env.actorLight, 0, 0, 0); E.actor[3] = 1; } else E.actor[3] = 0;
  // toe[3] (optional) = spread K: 0 / absent → soft maximum; K > 0 → the lift fades as e^(−l / (K·toe))
  // (K is held at 1.5 or more: the curve must keep rising, slope 1 − 1/K at black)
  if (env.toe && env.toe.length >= 3) {
    const tk = num(env.toe[3], 0);
    set3(E.toe, env.toe, 0, 0, 0); E.toe[3] = tk > 0 ? 1 + Math.max(1.5, tk) : 1;
  } else E.toe[3] = 0;
  // pools: plain lights get the point-light surface term in a dark scene, growing with the darkness
  // (with a darkness map the growth is per receiving pixel, in the composite: here only "is the scene dark at all")
  const pool = lt.pool || EMPTY, pd = Math.min(1, Math.max(0, (dark - 0.05) / 0.25));
  E.pool[0] = E.pt[0] > 0 && pool.enabled !== false ? Math.max(0, num(pool.k, 2.2)) * (mapOn ? (pd > 0 ? 1 : 0) : pd * pd * (3 - 2 * pd)) : 0;
  // pool.own (default true): a pool keeps its light's OWN colour; false = env.lights.color
  E.pool[1] = Math.max(0.2, num(pool.reach, 1.8)); E.pool[2] = Math.max(0, num(pool.min, 0.2)); E.pool[3] = pool.own === false ? 0 : 1;
  // lights.dither = width of the WORLD-anchored ordered dither on a point light's smooth falloff (0 = off: the palette
  // draws closed contour arcs on bare surfaces); spark.levels = flat levels of the spark's falloff (0 = smooth);
  // lights.breath = ± share the analytic term of a 'point' light swells by over breathPeriod s (10 Hz steps)
  E.ptDith[0] = Math.min(1, Math.max(0, num(lt.dither, 0.02)));
  E.ptDith[1] = Math.max(0, Math.round(num(spark.levels, 3)));
  E.ptDith[2] = Math.min(1, Math.max(0, num(spark.dither, 0.1))); E.ptDith[3] = 0;
  const glw = lt.glow || EMPTY;                      // lights of kind 'glow': own colour, lit scenes too
  E.glowL[0] = E.pt[0] > 0 ? Math.max(0, num(glw.k, 1)) : 0; E.glowL[1] = Math.max(0.1, num(glw.reach, 0.6));
  // lights.wobble / spark.wobble: how much a world-fixed noise (cells of lights.wobbleScale px) bends the falloff
  // contours; pool.normal = normal strength of pools
  E.ptW[0] = Math.min(1, Math.max(0, num(lt.wobble, 0.4))); E.ptW[1] = Math.min(1, Math.max(0, num(spark.wobble, 0.35)));
  E.ptW[2] = Math.min(2, num(pool.normal, 0.55)); E.ptW[3] = 1 / Math.max(2, num(lt.wobbleScale, 9 * UK));
  // pools stand, sparks move: pool.levels / .dither / .wobble are the pools' own (default: the spark's values)
  E.poolQ[0] = Math.max(0, Math.round(num(pool.levels, 0))); E.poolQ[1] = Math.min(1, Math.max(0, num(pool.dither, 0)));
  E.poolQ[2] = Math.min(1, Math.max(0, num(pool.wobble, E.ptW[0]))); E.poolQ[3] = 0;
  E.ptArrive = num(lt.arrive, -1);
  E.ptBreath[0] = Math.min(0.1, Math.max(0, num(lt.breath, 0.02)));
  E.ptBreath[1] = E.ptBreath[0] > 0 ? (6.2831853 * Math.floor(E.time[0] * 10)) / (10 * Math.max(0.5, envPeriod(env, num(lt.breathPeriod, 4.2)))) : 0;
  // sky.glow.levels / dither / radiusY / ramp = the well in flat levels; toeAlbedo; fog.emissiveCut; ambient.bg1..3
  const ramp = glow.ramp;
  // (the levels rebuild every sky px from these numbers, so they default on only when the env asks for a glow:
  // a sky layer painted by the scene must survive an env without a sky.glow block)
  E.skyLv[0] = E.cls && E.cls.far >= 0 ? Math.min(4, Math.max(0, Math.round(num(glow.levels, sky.glow ? 3 : 0)))) : 0;
  E.skyLv[1] = Math.min(1, Math.max(0, num(glow.dither, 0.2))); E.skyLv[2] = Math.max(0, num(glow.radiusY, 0));
  E.skyLv[3] = ramp && ramp.length >= E.skyLv[0] && E.skyLv[0] > 0 ? 1 : 0;
  if (E.skyLv[3] > 0) for (let i = 0; i < 4 && i < ramp.length; i++) { const c = ramp[i] || EMPTY; E.skyRamp[i * 3] = num(c[0], 0); E.skyRamp[i * 3 + 1] = num(c[1], 0); E.skyRamp[i * 3 + 2] = num(c[2], 0); }
  const ta = env.toeAlbedo;
  E.toe2[0] = ta && ta.length >= 2 ? Math.min(0.9, Math.max(0, num(ta[0], 0))) : 0; E.toe2[1] = ta && ta.length >= 2 ? 1 / Math.max(1e-4, num(ta[1], 0.05)) : 0;
  E.toe2[2] = Math.max(0, num(fog.emissiveCut, 0)); E.toe2[3] = ta ? Math.min(0, Math.max(-1, num(ta[2], -1))) : -1;
  for (let i = 0; i < 3; i++) {
    const c = i === 0 ? amb.bg1 : i === 1 ? amb.bg2 : amb.bg3, o = i * 4;
    if (c && c.length >= 3) { E.ambL[o] = num(c[0], 0) * litFar; E.ambL[o + 1] = num(c[1], 0) * litFar; E.ambL[o + 2] = num(c[2], 0) * litFar; E.ambL[o + 3] = 1; } else E.ambL[o + 3] = 0;
  }
  // area glow (env.areas + env.areaGlow): light of the place behind the play plane. Each area may carry its own colour,
  // gain, shape, falloff per band, onMaterial share and level; a field it leaves out is env.areaGlow's
  const ag = env.areaGlow || EMPTY, areas = ag.enabled === false ? null : env.areas, agK = Math.max(0, num(ag.gain, 1));
  let na = 0;
  if (areas && areas.length && agK > 0) {
    const agc = ag.color && ag.color.length >= 3 ? ag.color : AREA_GREY, spread = num(ag.spread, 1);
    const wob = Math.min(1, Math.max(0, num(ag.wobble, 0.25)));
    for (let i = 0; i < areas.length && na < MAX_AREAS; i++) {
      const q = areas[i];
      if (!q || typeof q.x !== 'number' || typeof q.y !== 'number') continue;
      // level: how far a spill is on (a lamp that kindles), held to 8 steps so the background changes in a few cuts
      const lvl = typeof q.level === 'number' ? Math.round(Math.min(1, Math.max(0, q.level)) * 8) / 8 : 1;
      if (!(lvl > 0)) continue;
      const o = na * 4, pool = (q.shape ?? ag.shape) === 'pool';
      E.area[o] = q.x; E.area[o + 1] = q.y;
      if (pool) {                                        // an ellipse w × h round the point (h defaults to w)
        E.area[o + 2] = Math.max(4, num(q.w, 80 * UK) * 0.5 * spread); E.area[o + 3] = Math.max(4, num(q.h, num(q.w, 80 * UK)) * 0.5);
      } else {
        E.area[o + 2] = Math.max(4, num(q.w, 40 * UK) * 0.5 * spread); E.area[o + 3] = Math.max(8, num(q.h, num(ag.height, 110 * UK)));
      }
      // the glow is light of the place: it dims with the scene's constant darkness, never with env.dark
      const c = q.color && q.color.length >= 3 ? q.color : agc, k = agK * litFar * Math.max(0, num(q.gain, 1)) * lvl;
      E.areaCol[o] = c[0]; E.areaCol[o + 1] = c[1]; E.areaCol[o + 2] = c[2];
      E.areaCol[o] *= k; E.areaCol[o + 1] *= k; E.areaCol[o + 2] *= k;
      E.areaCol[o + 3] = Math.min(1, Math.max(0, num(q.onMaterial, num(ag.onMaterial, 0))));
      E.areaK[o] = pool ? 1 : 0; E.areaK[o + 1] = Math.min(1, Math.max(0, num(q.falloff, num(ag.falloff, 1))));
      E.areaK[o + 2] = pool ? wob : 0; E.areaK[o + 3] = UK === 1 ? 0 : 1 / (9 * UK);   // .w: the wobble noise's cell (0 = 9 px)
      na++;
    }
    const lv = ag.levels || EMPTY;
    E.areaLv[0] = num(lv[0], 1); E.areaLv[1] = num(lv[1], 0.55); E.areaLv[2] = num(lv[2], 0.25);
  }
  E.areaCount = na;
  // rim (env.rim): light from behind on the silhouette edges of the play plane and foreground that face it. dir = the
  // way the light travels (default sun.dir), snapped to the 8 pixel directions; the composite looks toward the light
  const rim = env.rim, rimK = rim && typeof rim === 'object' && rim.enabled !== false ? Math.max(0, num(rim.gain, 1)) : 0;
  if (rimK > 0 || (rim && (num(rim.emissive, 0) > 0 || num(rim.glow, 0) > 0) && rim.enabled !== false)) {
    let rx = dx, ry = dy;
    if (rim.dir && rim.dir.length >= 2 && (+rim.dir[0] || +rim.dir[1])) { rx = +rim.dir[0] || 0; ry = +rim.dir[1] || 0; }
    const rm = Math.max(Math.abs(rx), Math.abs(ry), 1e-6);
    E.rim[0] = 0 - Math.round(rx / rm); E.rim[1] = 0 - Math.round(ry / rm);
    E.rim[2] = Math.min(4, Math.max(1, Math.round(num(rim.width, 1)))); E.rim[3] = rim.fg === false ? 0 : rim.fg === 'all' ? 2 : 1;
    // the rim as a LIT PLANE (rim.plane: true): each px axis is as wide as the edge faces the light along it, and only
    // masses at least minThick px thick take it. The foreground takes none unless rim.fg is given
    const plane = rim.plane === true;
    if (plane) {
      const rl = Math.hypot(rx, ry) || 1, wd = Math.min(4, Math.max(1, num(rim.width, RIM_PLANE.width)));
      const wx = Math.round((wd * Math.abs(rx)) / rl), wy = Math.round((wd * Math.abs(ry)) / rl);
      E.rimP[0] = rx > 0 ? 0 - wx : wx; E.rimP[1] = ry > 0 ? 0 - wy : wy;
      E.rimP[2] = Math.min(24, Math.max(1, Math.round(num(rim.minThick, RIM_PLANE.minThick * UK)))); E.rimP[3] = 0;
      E.rim[3] = rim.fg === true ? 1 : rim.fg === 'all' ? 2 : 0;
    } else { E.rimP[0] = 0; E.rimP[1] = 0; E.rimP[2] = 0; E.rimP[3] = 0; }
    const rc = rim.color && rim.color.length >= 3 ? rim.color : sun.color && sun.color.length >= 3 ? sun.color : WHITE3;
    // light from behind the play plane: it dims with the scene's constant darkness, like everything back there
    E.rimCol[0] = rc[0] * rimK * litFar; E.rimCol[1] = rc[1] * rimK * litFar; E.rimCol[2] = rc[2] * rimK * litFar; E.rimCol[3] = 1;
    // (the glow share is not dimmed here: the area colours it scales already carry the scene's darkness)
    E.rimK[0] = Math.max(0, num(rim.emissive, 0)); E.rimK[1] = Math.max(0, num(rim.glow, 0));
    // the LINE (opt-in: rim.line true, or `solid` / `bloom` given; an env with a rim and none of these gets the
    // plain rim): the share `solid` of the rim is the light's own colour on any albedo, the px is not
    // dithered, and it stops just under the bloom threshold (rim.bloom true = free to bloom). Off = the plain
    // albedo × rim
    const line = plane || rim.line === true || (rim.line !== false && (rim.solid !== undefined || rim.bloom !== undefined));
    E.rimK[2] = line ? 1 + Math.min(1, Math.max(0, num(rim.solid, plane ? RIM_PLANE.solid : RIM_SOLID))) : 0;
    E.rimK[3] = line && rim.bloom !== true && bloom.enabled !== false ? Math.max(0.05, num(bloom.threshold, 0.95)) * 0.98 : 0;
  } else { E.rimCol[0] = 0; E.rimCol[1] = 0; E.rimCol[2] = 0; E.rimCol[3] = 0; E.rimK[0] = 0; E.rimK[1] = 0; E.rimK[2] = 0; E.rimK[3] = 0; E.rimP[2] = 0; }
  // fog per background band (env.fog.layers.bg1 / bg2 / bg3): its own density (same curve) or its fog share outright
  // (amount), and its own flat colour. Unset = the one curve
  const fogLy = fog.layers || EMPTY;
  for (let i = 0; i < 3; i++) {
    const q = i === 0 ? fogLy.bg1 : i === 1 ? fogLy.bg2 : fogLy.bg3, o = i * 4, c = q && q.color;
    if (c && c.length >= 3) { E.fogL[o] = num(c[0], 0) * litFar; E.fogL[o + 1] = num(c[1], 0) * litFar; E.fogL[o + 2] = num(c[2], 0) * litFar; E.fogL[o + 3] = 1; } else E.fogL[o + 3] = 0;
    if (q && typeof q.amount === 'number') { E.fogLK[o] = 2; E.fogLK[o + 1] = Math.min(1, Math.max(0, q.amount)); }
    else if (q && typeof q.density === 'number') { E.fogLK[o] = 1; E.fogLK[o + 1] = Math.max(0, q.density); }
    else { E.fogLK[o] = 0; E.fogLK[o + 1] = 0; }
  }
  // grade extras: bloom quantum, dither behind the play plane
  E.post[0] = Math.max(0, num(bloom.quant, 0.05)); E.post[1] = Math.min(1, Math.max(0, num(g.ditherFar, 0)));
  // the glow that lands on surfaces as light on their material (lut.glsl.js): share, gain on albedo, cap
  E.land[0] = Math.min(1, Math.max(0, num(bloom.land, BLOOM_LAND))); E.land[1] = Math.max(0, num(bloom.landGain, BLOOM_LAND_GAIN));
  E.land[2] = Math.max(0, num(bloom.landMax, 1.5));
}
/**
 * @param {HTMLCanvasElement} canvas
 * @param {RendererOptions} [opts]
 */
export function createRenderer(canvas, opts = {}) {
  const W = Math.max(16, Math.round(opts.width ?? DEFAULT_WIDTH)), H = Math.max(16, Math.round(opts.height ?? DEFAULT_HEIGHT));
  const BW = W + 2 * PAD, BH = H + 2 * PAD;
  const od = /** @type {any} */ (opts.depth);
  /** @type {import('./depth.js').DepthModel} */
  const D = !od ? DEPTH : typeof od.glsl === 'string' && od.Z ? od : createDepthModel(od);
  /** size handed to every pass factory: the buffer, plus the depth model and the view */
  const bufSize = Object.freeze({ width: BW, height: BH, depth: D, viewWidth: W, viewHeight: H, pad: PAD });
  const fl = (/** @type {number} */ n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
  /** `#define`s every shader of this renderer gets (gl.js setShaderDefines): the depth model and the view size */
  const shaderDefines = `${D.glsl}#define VIEW_W ${fl(W)}\n#define VIEW_H ${fl(H)}\n#define VIEW_HALF vec2(${fl(W / 2)}, ${fl(H / 2)})\n`;
  const lb = opts.letterbox ?? [0.027, 0.031, 0.039];
  const letterbox = new Float32Array([lb[0], lb[1], lb[2], 1]);
  const autoResize = opts.autoResize !== false;
  const subpixel = opts.subpixel !== false;
  const debugGL = !!opts.debugGL;

  // which light passes are disabled (opts.nopasses: true / 'all' / 'gi,bloom' / ['gi', 'bloom'])
  const np = /** @type {any} */ (opts.nopasses);
  const npAll = np === true || np === '1' || np === 'true' || np === 'all';
  const npSet = new Set(Array.isArray(np) ? np.map(String) : typeof np === 'string' && !npAll ? np.split(',').map((s) => s.trim()) : []);
  const passEnabled = (name) => !(npAll || npSet.has(name));

  /** @type {WebGL2RenderingContext} */ let gl;
  /** @type {import('./gl.js').GLCaps} */ let caps;

  const batch = new Batch();
  batch.defaultZ = D.Z.ACTOR;
  const fx = new FxBatch();
  const ui = new UiBatch(W, H);

  // GPU objects, (re)created by initGL()
  /** @type {ReturnType<typeof createGBufferPass>} */ let gbuffer;
  /** @type {ReturnType<typeof createExtractPass>} */ let extract;
  /** @type {ReturnType<typeof createCompositePass>} */ let composite;
  /** @type {ReturnType<typeof createGradePass>} */ let grade;
  /** @type {ReturnType<typeof createPresentPass>} */ let present;
  /** @type {import('./gl.js').Target} */ let capTarget;
  /** @type {WebGLTexture} */ let white;
  /** @type {WebGLTexture} */ let black;
  /** @type {ReturnType<typeof createGpuTimer>|null} */ let timer = null;

  /** @typedef {{ name: string, factory: Function|null, pass: any, failed: boolean, white: boolean }} Foreign */
  const po = opts.passes || {};
  const slot = (/** @type {LightPassSlot} */ k) => /** @type {Foreign} */ ({
    name: k, factory: po[k] === false || po[k] === null ? null : po[k] || PASS_REGISTRY[k], pass: null, failed: false, white: PASS_NEUTRAL_WHITE[k],
  });
  /** the light passes (LIGHT PASSES in the header) @type {Record<LightPassSlot, Foreign>} */
  const foreign = { sun: slot('sun'), gi: slot('gi'), shafts: slot('shafts'), bloom: slot('bloom') };

  // frame state
  const E = createResolvedEnv();
  E.frameZ0 = D.frameZ;                      // the depth model's framing band (env.frame's default z)
  /** @type {any} */ let env = EMPTY;
  /** @type {import('./pixelbuf.js').BakedLayer[]} */ let layerSrc = [];
  let quality = opts.quality ?? 'high';
  // Frame scalars live in typed arrays (E.camF / E.camI / E.time and F): assigning a double to a
  // closure variable allocates a HeapNumber every time, a typed-array store does not.
  const F = new Float64Array(4);
  const TIME = 0, LAST_TIME = 1, T_MARK = 2, T_FRAME = 3;
  let inFrame = false, lost = false, rendered = false;
  let profile = opts.profile !== false;
  const clock0 = performance.now();
  let forcedScale = opts.scale ?? 0;
  let pendingW = 0, pendingH = 0;

  // ---- frame-loop state ------------------------------------------------------------------
  /** screen shake: displacement of the presented world image in view px */
  const shake = new Float32Array(2);
  /** GI guard band (px on every side of the buffer; 0 = off): lights and walls just outside the view */
  let guard = Math.max(0, Math.min(128, (opts.guard ?? GI_GUARD_DEFAULT) | 0));
  /** @type {ReturnType<typeof createExtractPass>|null} */ let extractWide = null;
  /** lighting passes switched off at run time (setPassEnabled) */
  const passOff = new Set();
  /** @type {any} */ let layerOpts = undefined;
  /** @type {any[]} */ const layerRefs = []; // albedo arrays of the last setLayers (same arrays = same scene, edited)
  // LIGHTS INSIDE AN OCCLUDER: the parallax-1 layers whose CPU arrays the renderer keeps (setLayers), checked once per
  // frame for lights whose position sits on a play-plane occluder px (one console line per light, stats.lightsInSolid)
  /** @type {import('./pixelbuf.js').BakedLayer[]} */ const solidLayers = [];
  const solidZb = Math.round((D.playMax + 0.02) * 255);
  /** @type {Set<string>} */ const warnedSolid = new Set();
  /** The occ byte of the nearest play-band px at world (wx, wy) over the kept parallax-1 layers (−1 = none there), with
   *  the layer it came from in solidHit. @param {number} wx @param {number} wy */
  const solidHit = { layer: /** @type {any} */ (null), zb: 0 };
  function occAt(wx, wy) {
    let best = 256, occ = -1;
    for (let k = 0; k < solidLayers.length; k++) {
      const L = solidLayers[k], x = Math.floor(wx - L.x), y = Math.floor(wy - L.y);
      if (x < 0 || y < 0 || x >= L.width || y >= L.height) continue;
      const i = (y * L.width + x) * 4, zb = L.aux[i];
      if (zb === 0 || zb > solidZb || zb >= best) continue;
      best = zb; occ = L.albedo[i + 3]; solidHit.layer = L; solidHit.zb = zb;
    }
    return occ;
  }
  /** Count the lights of this frame that sit inside a play-plane occluder; name the new ones in ONE console line. The
   *  per-frame part allocates nothing: the names are built only when the set of such lights changed. */
  let solidSig = 0;
  function checkLightsInSolid() {
    let n = 0, h = 0, first = -1;
    if (solidLayers.length === 0) { stats.lightsInSolid = 0; return; }
    for (let i = 0; i < lightCount; i++) {
      const l = lightWorld[i];
      if (!(l.intensity > 0) || !(l.radius > 0)) continue;
      if (occAt(l.x, l.y) < 128) continue;            // air, or an emisGI glow (occ 1 … 15): fine
      n++; if (first < 0) first = i;
      h = Math.imul(h ^ (i + 1), 16777619); h = Math.imul(h ^ Math.round(l.x), 16777619); h = Math.imul(h ^ Math.round(l.y), 16777619);
    }
    stats.lightsInSolid = n;
    if (n > 0 && h !== solidSig && warnedSolid.size < 64) warnSolid(first);
    solidSig = h;
  }
  /** The console line for the lights inside an occluder not named before (allocates). @param {number} first */
  function warnSolid(first) {
    const names = [];
    let fresh = 0;
    for (let i = first; i < lightCount; i++) {
      const l = lightWorld[i];
      if (!(l.intensity > 0) || !(l.radius > 0)) continue;
      const occ = occAt(l.x, l.y);
      if (occ < 128) continue;
      const key = l.name || `${l.kind}@${Math.round(l.x)},${Math.round(l.y)}`;
      if (warnedSolid.has(key)) continue;
      warnedSolid.add(key); fresh++;
      if (names.length < 4) names.push(`${l.name ? `"${l.name}"` : `#${i}`} (${['plain', 'point', 'spark', 'glow'][l.kind] || 'plain'} at ${Math.round(l.x)},${Math.round(l.y)}: layer "${solidHit.layer.name}", occ ${occ}, z ${(solidHit.zb / 255).toFixed(2)})`);
    }
    if (fresh === 0) return;
    console.warn(`[renderer] ${fresh} light(s) sit INSIDE a play-plane occluder: ${names.join(', ')}${fresh > names.length ? `, +${fresh - names.length} more` : ''}. ` +
      `Blocked in every direction, such a light shows a hard star-shaped core and leaves the wall round it dark. Back walls, ` +
      `panels and fixtures behind the actors take occ 0 — brush({ z: Z.WALL, occ: 0 }) before painting them (a parallax-1 layer ` +
      `starts at occ 255) — or move the light out of the solid (stats.lightsInSolid counts them).`);
  }
  // AMBIENT CEILING: a fill (env.ambient.near) above half the key (the sun + the strongest light of the frame) leaves
  // under one stop between lit and shaded: flat light. stats.ambientCeiling = fill / key while it holds (0 = fine) is
  // measured for every env and is silent (scripts/round.mjs reads it); with env.ambient.ceiling set (true, or the share
  // to hold the fill under) the renderer also says it in ONE console line per scene. A scene with no key at all (no
  // sun, no light) is not judged. Allocates only when it writes.
  // DITHER PAST WHAT A PALETTE CARRIES (lightenv.js ditherNotice): said once per renderer, in one console line. The
  // per-frame part reads two numbers; the text is built only when it is said.
  let ditherSaid = false;
  function checkDither() {
    if (ditherSaid || !env.palette) return;
    const lt = env.lights, g = env.grade;
    if (!((lt && lt.dither > DITHER_MAX.lights) || (g && g.dither > DITHER_MAX.grade))) return;
    ditherSaid = true;
    const text = ditherNotice(env);
    if (text) console.warn(`[renderer] ${text}`);
  }
  let ambWarned = false;
  function checkAmbientCeiling() {
    const ask = env.ambient ? env.ambient.ceiling : undefined, share = typeof ask === 'number' && ask > 0 ? ask : AMBIENT_CEILING;
    let top = 0;
    for (let i = 0; i < lightCount; i++) {
      const l = lightWorld[i];
      if (!(l.intensity > 0) || !(l.radius > 0)) continue;
      const v = lumaOf(l.color) * l.intensity;
      if (v > top) top = v;
    }
    const fill = lumaOf(E.ambNear), key = lumaOf(E.sunColor) + top;
    if (!(key > 1e-4) || !(fill > share * key * 1.02)) { stats.ambientCeiling = 0; return; }
    stats.ambientCeiling = Math.round((fill / key) * 100) / 100;
    if (ambWarned || !ask) return;
    ambWarned = true;
    console.warn(`[renderer] ambient ceiling: env.ambient.near (luma ${fill.toFixed(3)}) is ${Math.round((100 * fill) / key)} % of the key ` +
      `(sun + the strongest light, luma ${key.toFixed(3)}); past ${Math.round(share * 100)} % the lit and the shaded side sit under one stop apart and the scene reads flat. ` +
      `Lower ambient.near (0.05–0.3 of the key) or raise the key; shade keeps its form through ambient.form and the toe, not through more fill (stats.ambientCeiling).`);
  }
  let layerEpoch = 1;                        // bumped by everything that changes a baked pixel
  let frzEpoch = 1;                          // bumped by a setLayers() with FRESH layers only: the frozen light of a scene
                                             // survives tile edits (updateLayerRect, re-sent arrays) — a few 8 px tiles
                                             // change it by under 0.3 %, a re-freeze costs up to ~96 renders
  // static-scene detection: hashes of what fed the light scene last frame (geometry / radiance)
  const sig64 = new Float64Array(4), sigU = new Uint32Array(sig64.buffer);
  let prevGeo = -1, prevRad = -1;
  let benchMode = false;                     // bench() / calibrate(): never report a static scene
  let forceFull = false;                     // settle(): every GI cascade every frame
  const syncPx = new Uint8Array(4);

  // ---- frozen light, sky map, AUTO quality state ----------------------------------------------
  /** debug only: let the per-frame shaft march run in a scene whose light should be frozen (it re-forms with the camera) */
  let shaftMarch = opts.shaftMarch === true;
  /** 'low' keeps the bloom halo around emissive pixels; false = no bloom on 'low' (A/B) */
  let lowBloom = true;
  // frozen-light scheduling: when its signature is hashed again and when freezeLight() runs (see runFreeze)
  /** @type {any} */ let frzEnvRef = null;
  let frzEpochSeen = -1, frzBusy = false;
  const FRZ_SLICE = 8;                       // cameras per frame offered to a freezeLight() that can be resumed
  let settled = false;                       // the last frame came out of settle(): a capture of it is reproducible
  // the scene's sky map (skyStep below, passes/gi-sky.js)
  /** @type {ReturnType<typeof createSkyMap>|null} */ let skyMap = null;
  /** false = the GI pass traces the sky per frame from the screen (A/B: r.skyMapEnabled, opts.skyMap; not rigid) */
  let skyOn = opts.skyMap !== false;
  let skyEpochSeen = -1;                     // frzEpoch (the scene) the map was started for; -1 = build it again
  let skyTier = '', skySig = NaN;            // the tier it was traced at and the env.gi fields baked into it
  let skyCur = 0, skyN = 0, skyFirst = false, skyPart = false;   // bake cursor: next view, views; first map of a scene; a rect only
  const skyGeo = new Int32Array(10);         // play layer x, y, w, h · views per axis nx, ny · ramp px x, y · guard · unused
  const skyDirty = new Int32Array(5);        // edited rect waiting for a re-bake: x0, y0, x1, y1 (map texels), [4] = 1 when set
  let skyDirtyFrame = 0;                     // stats.frame of the last edit (the re-bake waits for the edits to stop)
  const skyRect = new Int32Array(4);         // the rect a partial bake rebuilds
  // AUTO quality governor: r.setAutoQuality(). The rules live in ./governor.js (no GL: they run in Node too).
  const TIER_ORDER = TIERS;
  const gov = createGovernor({ tier: () => quality, apply: (q, why) => governorTier(q, why) });

  // injected lights: world-space pool + the buffer-space list handed to passes
  /** @type {Array<{ x: number, y: number, color: Float32Array, intensity: number, radius: number, kind?: number, soft?: boolean, aspect?: number, gi?: number }>} */
  const lightWorld = [];
  /** @type {Array<{ x: number, y: number, color: Float32Array, intensity: number, radius: number, kind?: number, soft?: boolean, aspect?: number, gi?: number }>} */
  const lightBuf = [];
  /** @type {Array<{ x: number, y: number, color: Float32Array, intensity: number, radius: number, kind?: number, soft?: boolean, aspect?: number, gi?: number }>} */
  const lightList = [];     // ctx.lights: lightList[i] === lightBuf[i], length = this frame's count
  let lightCount = 0;

  // textures of the last rendered frame (for debug views / capture)
  /** @type {{ gAlbedo: WebGLTexture, gAux: WebGLTexture, sun: WebGLTexture, gi: WebGLTexture, giDir: WebGLTexture|null, shafts: WebGLTexture }} */
  const tex = /** @type {any} */ ({ gAlbedo: null, gAux: null, gMat: null, matOn: false, matTab: null, sun: null, gi: null, giDir: null, shafts: null, giRange: 0 });
  // UNLIT materials keep their albedo as the final tone: the composite undoes exposure, tint and contrast. What it
  // cannot undo is named once per env object (one console line): a grade that desaturates, and a pipeline without
  // float targets (hdr.a cannot carry the "no bloom" mark, so a glow may still land on the px).
  /** @type {any} */ let unlitEnv = null;
  let unlitCount = -1;
  function unlitNote(/** @type {any} */ env) {
    if (unlitEnv === env && unlitCount === materialCount()) return;
    unlitEnv = env; unlitCount = materialCount();
    if (!materialsUnlit()) return;
    const g = (env && env.grade) || EMPTY, why = [];
    if (num(g.saturation, 1) !== 1) why.push(`grade.saturation ${g.saturation} shifts it (set 1, or paint the tone you want after the desaturation)`);
    if (num(g.shoulder, 0.6) < 0.999 && num(g.exposure, 1) > 1.5) why.push(`grade.exposure ${g.exposure} pushes it into the shoulder`);
    if (!caps.floatTargets) why.push('no float render targets: bloom may still land on it');
    if (env && env.palette && num(g.dither, 0.03) > 0.2) why.push('a wide grade.dither does not touch it, but a tone that is not a palette entry snaps to the nearest one');
    if (why.length) console.warn(`[renderer] an unlit material's fixed tone is not exact under this env: ${why.join('; ')}.`);
  }
  /** @type {WebGLTexture} */ let bloomTex;
  /** @type {WebGLTexture} */ let hdrTex;

  /**
   * PassContext — one object, mutated every frame; what a light pass's render(ctx) reads:
   *   gl caps width height (buffer) viewWidth viewHeight pad · gAlbedo gAux (G-buffer textures) · scene (light scene:
   *   rgb emission, a occluder) · env (the LightEnv as given) · time dt frame · camera {x,y} (integer world px of
   *   buffer px (1,1)) cameraF (float) · quality · lights (this frame's lights in BUFFER px: x y color intensity radius
   *   kind) · sunTex giTex shaftsTex (outputs of the passes before) · fieldStatic sceneStatic sceneEmpty giFull (GI
   *   hints) · guard sceneWide gAlbedoWide (guard-band scene) · skyMap · skyScale · cls (scroll classes)
   */
  const ctx = {
    gl: /** @type {any} */ (null), caps: /** @type {any} */ (null),
    width: BW, height: BH, viewWidth: W, viewHeight: H, pad: PAD,
    gAlbedo: /** @type {any} */ (null), gAux: /** @type {any} */ (null), scene: /** @type {any} */ (null),
    env: /** @type {any} */ (EMPTY),
    time: 0, dt: 0, frame: 0,
    camera: { x: 0, y: 0 },       // integer world px of buffer pixel (1,1)
    cameraF: { x: 0, y: 0 },      // un-floored camera (parallax-exact anchoring)
    quality,
    timer: null,                  // the renderer times each pass as a whole; passes get no timer
    lights: lightList,
    sunTex: /** @type {any} */ (null), giTex: /** @type {any} */ (null), shaftsTex: /** @type {any} */ (null),
    // hints for the GI pass (passes/gi.js header)
    fieldStatic: false,           // occluders, emitter footprints and the camera are those of the last frame
    sceneStatic: false,           // nothing that feeds the light scene changed since the last frame
    sceneEmpty: false,            // no emissive pixel and no injected light is in the buffer
    giFull: false,                // update every GI cascade this frame (settle / capture)
    guard: 0,                     // guard band of sceneWide / gAlbedoWide in px (0 = none)
    sceneWide: /** @type {any} */ (null), gAlbedoWide: /** @type {any} */ (null),
    // the scene's sky light in world space ({ tex, x, y, w, h, rev } or null; passes/gi-sky.js)
    skyMap: /** @type {any} */ (null),
    // also set per frame: skyScale (env darkness for the GI sky), cls (scroll classes), shaftBeam (shafts → composite),
    // bloomQuantized (bloom → grade), pointRampFrame (composite → bloom), lights[i].ramp
  };

  // CPU time spent SUBMITTING each pass (command-buffer calls), not its GPU cost: use r.bench().
  const passMs = { gbuffer: 0, extract: 0, sun: 0, gi: 0, shafts: 0, composite: 0, fx: 0, bloom: 0, lut: 0, ui: 0, present: 0, total: 0 };
  const stats = {
    frame: 0, drawCalls: 0, instances: 0, batchInstances: 0, fxInstances: 0, uiInstances: 0, lights: 0,
    /** per-pass CPU submit time in ms (alias: passMs) */ submitMs: passMs,
    passMs, /** @type {Record<string, number>|null} */ gpuMs: null,
    /** what the GI pass did last frame: 'none' | 'static' (frozen output re-used) | 'empty' */ giSkipped: 'none',
    /** last result of r.calibrate(): { high?, med?, low?, pick, budgetMs } in ms per frame */ calibration: /** @type {any} */ (null),
    glErrors: 0, contextLost: false, scale: 1, lutBuildMs: 0,
    /** how often the scene's frozen light was (re)built, and from how many cameras the last time */ lightFreezes: 0, lightFreezeCams: 0,
    /** CPU ms the last freezeLight() call took to submit (with `profile`) */ lightFreezeMs: 0,
    /** the last context restore, ms on the main thread: [0] the renderer's own rebuild (programs, targets, layer upload), [1] r.onContextRestored (the owner's re-bake) */
    restoreMs: [0, 0],
    /** the scene's sky map: bakes = builds for a new scene / tier, partial = rebuilds after tile edits, views = cameras
     *  of the last build, done = views finished so far, ready = the GI pass is reading it, tier, bytes on the GPU */
    skyMap: { bakes: 0, partial: 0, views: 0, done: 0, ready: false, tier: '', bytes: 0 },
    /** tier AUTO last chose ('' = AUTO never changed it) */ autoTier: '',
    /** bytes of texture / renderbuffer storage this context holds (gl.js gpuMemory; updated once per frame) */ gpuBytes: 0,
    /** names of light passes that are disabled or failed */ passesOff: /** @type {string[]} */ ([]),
    /** analytic point lights of the last frame: slots used / candidates in reach (composite.js) */ points: 0, pointCandidates: 0,
    /** the analytic-light budget of the last frame (composite.js pointStats): { candidates, used, budget, dropped,
     *  droppedIdx (indices into this frame's lights), overCap }; a dropped light is also named once on the console */
    lightBudget: /** @type {any} */ (null),
    /** lights of the last frame whose position sits inside a play-plane occluder (occ ≥ 128): each is named once on the console */
    lightsInSolid: 0,
    /** env.ambient.near / (sun + the strongest light) while it is past AMBIENT_CEILING (flat light), else 0; silent
     *  unless env.ambient.ceiling asks for the console line */
    ambientCeiling: 0,
    /** the key light as the env asks for it (last frame; silent, for checks): sun = its luma (0 = off) · shadows =
     *  depth-shadow strength 0..1 · cast = 1 when play-plane solids cast · cookie = its contrast (0 = the key is one
     *  even field) · drift = the cookie's px/s (0 = the key never moves; lamps do not count) · shafts = their intensity
     *  (0 = none) · rim = 0 off, 1 albedo only, 2 the line, 3 the lit plane · farShadow = 1 when baked key shade is read
     *  behind the play plane · cloud = 1 when the cookie is CLOUD SHADOW (large flat masses that slide: a key that is
     *  seen to move; 0 = the dapple, whose drift at a low contrast changes a few px in a hundred) · cookieFar = the
     *  cookie's share on the planes behind (cloud kind only moves there in time, in each plane's own px). A daylight
     *  scene whose cookie and drift are both 0 has a static key; so, to the eye, has one with cloud 0 and cookie < 0.3 */
    key: { sun: 0, shadows: 0, cast: 0, cookie: 0, drift: 0, shafts: 0, rim: 0, farShadow: 0, cloud: 0, cookieFar: 0 },
  };
  // THE KEY AS THE ENV ASKS FOR IT (stats.key; silent, for checks): numbers only, written in place every frame.
  function noteKey() {
    const k = stats.key, sun = env.sun || EMPTY, ck = sun.cookie || EMPTY, cast = sun.cast || EMPTY, sh = env.shafts;
    const on = sun.enabled !== false && lumaOf(E.sunColor) > 1e-4;
    k.sun = on ? Math.round(lumaOf(E.sunColor) * 1000) / 1000 : 0;
    k.shadows = on && num(sun.shadowLength, 90) > 0 ? Math.min(1, Math.max(0, num(sun.shadowStrength, 1))) : 0;
    k.cast = on && cast.enabled !== false && num(cast.dist, 160) > 0 ? 1 : 0;
    k.cookie = on ? Math.min(1, Math.max(0, num(ck.contrast, 0))) : 0;
    k.drift = k.cookie > 0 ? Math.abs(envDrift(env, num(ck.speed, 0))) : 0;
    k.cloud = k.cookie > 0 && ck.kind === 'cloud' ? 1 : 0;
    k.cookieFar = k.cookie > 0 ? Math.min(1, Math.max(0, num(ck.far, 0))) : 0;
    k.shafts = sh && typeof sh === 'object' && sh.enabled !== false ? Math.max(0, num(sh.intensity, 0.75)) : 0;
    k.rim = E.rimCol[3] > 0.5 ? (E.rimP[2] > 0.5 ? 3 : E.rimK[2] > 0.5 ? 2 : 1) : 0;
    k.farShadow = E.far2[0];
  }
  const glErrorSeen = new Set();
  const warnedViews = new Set();

  // ---- GL setup ---------------------------------------------------------------------------

  function createForeign(/** @type {Foreign} */ p, force = false) {
    p.pass = null; p.failed = false;
    if ((!force && !passEnabled(p.name)) || !p.factory) return;
    try {
      p.pass = p.factory(gl, caps, bufSize);
      if (!p.pass || typeof p.pass.render !== 'function') throw new Error('factory did not return a pass');
      if (typeof p.pass.setQuality === 'function') p.pass.setQuality(quality);
    } catch (e) {
      p.pass = null; p.failed = true;
      console.warn(`[renderer] ${p.name} pass could not be created — using a neutral texture.`, e);
    }
    resetState();
  }

  function refreshPassesOff() {
    stats.passesOff.length = 0;
    for (const k of /** @type {const} */ (['sun', 'gi', 'shafts', 'bloom'])) if (!foreign[k].pass || foreign[k].failed || passOff.has(k)) stats.passesOff.push(k);
  }

  /** Forget the GI pass's bounce history and cached cascades (new layers, settle()). */
  function giReset() {
    const p = foreign.gi.pass;
    if (p && !foreign.gi.failed && typeof p.resetHistory === 'function') p.resetHistory();
    // the bloom's flat levels are remembered per world pixel (hysteresis); a settled capture and a new scene start
    // that memory afresh, so the picture depends on the frame's content only
    const bp = foreign.bloom.pass;
    if (bp && !foreign.bloom.failed && typeof bp.resetHistory === 'function') bp.resetHistory();
    prevGeo = -1; prevRad = -1;
  }

  /** Block until the GPU has finished everything drawn to the canvas so far (1 px readback). */
  function syncGPU() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx);
  }

  /** Wall-clock ms per frame of `n` back-to-back frames of the current content, GPU included. */
  function timeFrames(/** @type {number} */ n) {
    r._frame(); r._frame(); syncGPU();                    // warm-up: programs compiled, targets allocated
    const t0 = performance.now();
    for (let i = 0; i < n; i++) r._frame();
    syncGPU();
    const t1 = performance.now();
    syncGPU();                                            // cost of the readback itself
    return (t1 - t0 - (performance.now() - t1)) / n;
  }

  /** Switch the quality tier (lighting passes + what only that tier needs). Internal: does not touch AUTO. */
  function applyTier(/** @type {'high'|'med'|'low'} */ q) {
    quality = q;
    ctx.quality = q;
    for (const k of /** @type {const} */ (['sun', 'gi', 'shafts', 'bloom'])) {
      const p = foreign[k];
      if (p.pass && !p.failed && typeof p.pass.setQuality === 'function') {
        try { p.pass.setQuality(q); } catch (e) { console.warn(`[renderer] ${k}.setQuality failed`, e); }
      }
    }
    // the guard-band targets belong to the tiers that read the wide light scene
    const gp = foreign.gi.pass;
    const wide = q !== 'low' && !!gp && !foreign.gi.failed && (typeof gp.wantsGuard !== 'function' || gp.wantsGuard(q));
    if (!wide && !lost && gbuffer) { gbuffer.freeWide(); if (extractWide) { extractWide.dispose(); extractWide = null; } }
    prevGeo = -1; prevRad = -1; settled = false;
  }

  // ---- AUTO quality ------------------------------------------------------------------------------------------
  // While AUTO is on (r.setAutoQuality) the tier follows the SUSTAINED frame time of the frames really displayed.
  // The rules are in ./governor.js: windows of 120 frames or 2 s, two slow windows step down, EVERY frame counts
  // however long (only the gap of a hidden page is skipped: r.noteHidden), a hopeless tier is left after 3 frames,
  // the floor is 'low', a step down that buys nothing is taken back, a step up is only tried at a scene load.
  // Re-renders (settle, bench, calibrate) are never counted.
  function governorTier(/** @type {'high'|'med'|'low'} */ q, /** @type {string} */ why) {
    applyTier(q);
    stats.autoTier = q;
    if (typeof r.onAutoQuality === 'function') { try { r.onAutoQuality(q, why); } catch (e) { console.warn('[renderer] onAutoQuality threw', e); } }
  }
  /** One displayed frame (called by end()). */
  function governorFrame() {
    if (!gov.on || benchMode) return;                    // (off = the default: not even the clock is read)
    gov.frame(performance.now());
  }
  /** Frames that are not the tier's speed (a light freeze, a sky-map view): not judged. */
  function governorHold(/** @type {number} */ frames) { if (gov.on) gov.hold(frames, performance.now()); }
  /** A new scene was loaded (setLayers with fresh layers): the only moment a step up is tried. */
  function governorScene() {
    if (gov.on) gov.newScene(performance.now());
  }

  // ---- frozen light: scheduling around freezeLight() ---------------------------------------------------------
  // WHEN the freeze runs is decided here: its signature is hashed when the env object or the layers were replaced
  // and otherwise every 16th frame (an env mutated in place is noticed within a quarter of a second; hashing 60
  // fields of plain objects every frame would be garbage), and the build is started on the first frame after the
  // scene's layers are complete (the frame an app draws under a transition).
  //   * freezeLight(maxCameras) may return true = "not finished": it is then called again on the following frames
  //     (FRZ_SLICE cameras each) and r.lightPending stays true — an app that holds a transition while lightPending
  //     gets the freeze spread over hidden frames instead of one long one;
  //   * r.freezeQuality is the tier the march uses (the current one);
  //   * after a finished freeze the shafts pass is asked to drop its scratch: pass.freezeRelease() if it exists.
  function freezeDue() {
    if (frzBusy) return true;
    if (frzSig !== -1 && env === frzEnvRef && frzEpoch === frzEpochSeen && (stats.frame & 15) !== 0) return false;
    frzEnvRef = env; frzEpochSeen = frzEpoch;
    const sg = frozenSig();
    if (sg === frzSig) return false;
    frzSig = sg;
    return true;
  }
  function runFreeze() {
    const t0 = profile ? performance.now() : 0;
    const more = /** @type {any} */ (freezeLight)(FRZ_SLICE) === true;
    frzBusy = more;
    if (!more) {
      const sp = foreign.shafts.pass;
      if (sp && !foreign.shafts.failed && typeof sp.freezeRelease === 'function') { try { sp.freezeRelease(); } catch { /* ignore */ } }
    }
    if (profile) stats.lightFreezeMs = performance.now() - t0;
    governorHold(8);                                 // the frames around a freeze are not the tier's fault
    settled = false;
  }

  // ---- the scene's sky map (passes/gi-sky.js, passes/gi.js SKY MAP) ------------------------------------------
  // The sky light of the play plane is baked per scene in world space instead of traced from the screen every frame
  // (traced per frame, what a play-plane pixel receives changes with the camera: ~10 % of the play plane re-tones on a
  // 160 px vertical move). skyStep() is called once per frame after the light freeze. It (re)starts a bake when the scene is new, when the
  // tier went up or the baked env.gi fields changed, and again SKY_WAIT frames after the last tile edit (a run of
  // crumbling tiles = one rebuild); then it renders SKY_SLICE views per frame: baked layers only (no Batch, no
  // emitters, no lights) at a camera of the row, the GI pass's sky-only trace of it (pass.bakeSky), added to the
  // map with a weight that ramps down over the stretch two neighbouring views share (at least SKY_RAMP px).
  // Until a scene's first map is finished the GI pass traces the sky from the screen (r.skyPending is true
  // meanwhile); a rebuild keeps the old map in use. settle() / bench() / calibrate() finish a bake at once.
  // No map on 'low' (its sky term is local already) and without float render targets.
  const SKY_RAMP = 96, SKY_SLICE = 1, SKY_WAIT = 24, SKY_GROW = 96;
  /** the play layer of the current set: a layer with parallax [1, 1] (the one named 'play' if several), or null */
  function playLayer() {
    /** @type {any} */ let play = null;
    for (let i = 0; i < layerSrc.length; i++) {
      const l = layerSrc[i], p = l && l.parallax;
      if (l && (!p || (p[0] === 1 && p[1] === 1)) && (!play || l.name === 'play')) play = l;
    }
    return play && (play.width | 0) > 0 && (play.height | 0) > 0 ? play : null;
  }
  /** env.gi fields that are baked into the map (the sky's colour and the darkness are applied when it is read) */
  function skySigOf() {
    const gi = env.gi || EMPTY;
    // (in thousandths, as an integer: a float returned from here, or kept in `skySig`, is a heap number per frame)
    return Math.round((num(gi.skyBelow, 1) * 7.9 + num(gi.solidDepth, 4) * 0.61 + num(gi.sceneScale, 1) * 2.11 + guard * 0.0131) * 1000) | 0;
  }
  /** note a rect of the play layer that changed (layer texels); w <= 0 = everything */
  function skyTouch(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) {
    const gw = skyGeo[2], gh = skyGeo[3];
    let x0 = 0, y0 = 0, x1 = gw, y1 = gh;
    if (w > 0 && h > 0) { x0 = Math.max(0, Math.floor(x)); y0 = Math.max(0, Math.floor(y)); x1 = Math.min(gw, Math.ceil(x + w)); y1 = Math.min(gh, Math.ceil(y + h)); }
    if (skyDirty[4]) { x0 = Math.min(x0, skyDirty[0]); y0 = Math.min(y0, skyDirty[1]); x1 = Math.max(x1, skyDirty[2]); y1 = Math.max(y1, skyDirty[3]); }
    skyDirty[0] = x0; skyDirty[1] = y0; skyDirty[2] = x1; skyDirty[3] = y1; skyDirty[4] = 1;
    skyDirtyFrame = stats.frame;
  }
  /**
   * @param {boolean} all  finish whatever is due now (no slicing, no wait)
   * @param {boolean} [busy]  this frame already carries a slice of the light freeze (or the caster freeze): no view of
   *   the bake is added to it — a view is a second G-buffer and a full sky trace, and on the first frame of a scene it
   *   would come on top of the layer upload, the freeze and the first full GI trace (the worst frame of a
   *   transition). An app that holds its transition on `r.lightPending || r.skyPending` gets the views on hidden frames.
   */
  function skyStep(all, busy = false) {
    const gp = foreign.gi.pass, sm = skyMap;
    const can = skyOn && !!sm && sm.ok && !!gp && !foreign.gi.failed && !passOff.has('gi') && typeof gp.bakeSky === 'function';
    if (!can || quality === 'low' || gbuffer.pending > 0) {
      // ('low' and a spread upload only wait: the map and the scene stamp are kept)
      if (!can && sm && (sm.map || sm.building)) { sm.cancel(); sm.release(); skyEpochSeen = -1; skyN = 0; skyCur = 0; skyFirst = false; }
      else if (sm && sm.building && quality === 'low') {
        // the tier fell to 'low' in the middle of a bake: drop its scratch; a cascade tier starts it again
        sm.cancel(); skyEpochSeen = -1; skyCur = skyN; skyFirst = false; skyPart = false;
        if (gp && typeof gp.bakeSky === 'function') { try { gp.bakeSky(null); } catch { /* ignore */ } }
      }
      ctx.skyMap = null; stats.skyMap.ready = false;
      return;
    }
    const smx = /** @type {NonNullable<typeof skyMap>} */ (sm);
    // a scene without sky light (closed: env.gi.sky black or absent) needs no map — nothing is baked until the sky
    // has a colour (the scene stamp is left alone, so the bake starts then)
    const gs = (env.gi || EMPTY).sky;
    if (!smx.building && !(gs && (gs[0] > 0 || gs[1] > 0 || gs[2] > 0))) { ctx.skyMap = null; stats.skyMap.ready = false; return; }
    // ---- does a bake have to start? ----
    if (skyEpochSeen !== frzEpoch || (skyN > 0 && skyCur >= skyN && (skySig !== skySigOf() || TIER_ORDER.indexOf(quality) > TIER_ORDER.indexOf(/** @type {any} */ (skyTier))))) {
      const fresh = skyEpochSeen !== frzEpoch;
      skyEpochSeen = frzEpoch; skyDirty[4] = 0;
      const play = playLayer();
      smx.cancel();
      skyN = 0; skyCur = 0; skyFirst = false; skyPart = false;
      if (!play || !smx.begin(play.x | 0, play.y | 0, play.width | 0, play.height | 0, null, !fresh)) { smx.release(); }
      else {
        const pw = play.width | 0, ph = play.height | 0, rx = Math.max(0, pw - W), ry = Math.max(0, ph - H);
        const nx = rx > 0 ? Math.ceil(rx / (W - SKY_RAMP)) + 1 : 1, ny = ry > 0 ? Math.ceil(ry / (H - SKY_RAMP)) + 1 : 1;
        skyGeo[0] = play.x | 0; skyGeo[1] = play.y | 0; skyGeo[2] = pw; skyGeo[3] = ph; skyGeo[4] = nx; skyGeo[5] = ny;
        skyGeo[6] = nx > 1 ? Math.max(1, Math.round(W - rx / (nx - 1))) : 1; skyGeo[7] = ny > 1 ? Math.max(1, Math.round(H - ry / (ny - 1))) : 1;
        skyN = nx * ny; skyFirst = fresh; skyTier = quality; skySig = skySigOf();
        stats.skyMap.bakes++; stats.skyMap.views = skyN; stats.skyMap.tier = quality;
      }
    } else if (skyDirty[4] && skyN > 0 && skyCur >= skyN && (all || stats.frame - skyDirtyFrame >= SKY_WAIT)) {
      // tile edits: the WHOLE map again (the old one stays in use meanwhile), so the map is always the one a fresh
      // load of the scene in this state would build — a rebuilt rectangle would leave ~0.3 % of the picture depending
      // on the order of the edits
      skyDirty[4] = 0;
      if (smx.begin(skyGeo[0], skyGeo[1], skyGeo[2], skyGeo[3], null, true)) { skyCur = 0; skyPart = false; skyTier = quality; stats.skyMap.partial++; }
    }
    // ---- views of the bake in progress ----
    if (skyCur < skyN && smx.building && (all || !busy)) {
      const nx = skyGeo[4], ny = skyGeo[5], rx = Math.max(0, skyGeo[2] - W), ry = Math.max(0, skyGeo[3] - H);
      const g = typeof gp.wantsGuard !== 'function' || gp.wantsGuard(quality) ? guard : 0;   // the live frame's guard band
      const savX = E.camF[0], savY = E.camF[1], savIX = E.camI[0], savIY = E.camI[1], g0 = E.gain[0], g1 = E.gain[1];
      E.gain[0] = 0; E.gain[1] = 0;                      // nothing emits: the trace is the sky's alone
      let left = all ? skyN : SKY_SLICE, ok = true;
      try {
        while (skyCur < skyN && left > 0) {
          const ix = skyCur % nx, iy = (skyCur / nx) | 0;
          const cx = skyGeo[0] + (nx > 1 ? Math.round(ix * rx / (nx - 1)) : 0), cy = skyGeo[1] + (ny > 1 ? Math.round(iy * ry / (ny - 1)) : 0);
          skyCur++;
          if (skyPart) {                                   // a view that does not see the rect has nothing to add
            const mx = cx - skyGeo[0], my = cy - skyGeo[1];
            if (mx >= skyRect[0] + skyRect[2] || mx + W <= skyRect[0] || my >= skyRect[1] + skyRect[3] || my + H <= skyRect[1]) continue;
          }
          left--;
          E.camF[0] = cx; E.camF[1] = cy; E.camI[0] = cx; E.camI[1] = cy;
          gbuffer.render(E, null);
          if (g > 0) {
            gbuffer.renderWide(E, null, g);
            const wt = /** @type {import('./gl.js').Target} */ (gbuffer.wideTarget);
            if (!extractWide || extractWide.target.width !== BW + 2 * g) {
              if (extractWide) extractWide.dispose();
              extractWide = createExtractPass(gl, caps, { width: BW + 2 * g, height: BH + 2 * g });
            }
            extractWide.render(wt.tex[0], wt.tex[1], E, lightBuf, 0, g);
            extract.copyFrom(extractWide.target, g);
            ctx.sceneWide = extractWide.texture; ctx.gAlbedoWide = wt.tex[0]; ctx.guard = g;
          } else {
            extract.render(gbuffer.albedo, gbuffer.aux, E, lightBuf, 0);
            ctx.sceneWide = null; ctx.gAlbedoWide = null; ctx.guard = 0;
          }
          ctx.gAlbedo = gbuffer.albedo; ctx.gAux = gbuffer.aux; ctx.scene = extract.texture; ctx.env = env;
          ctx.camera.x = cx; ctx.camera.y = cy; ctx.cameraF.x = cx; ctx.cameraF.y = cy; ctx.quality = quality;
          const b = gp.bakeSky(ctx);
          if (!b) { ok = false; break; }
          smx.add(b.tex, b.dir, cx, cy, skyGeo[6], skyGeo[7]);
          stats.skyMap.done = skyCur;
        }
      } catch (e) {
        ok = false;
        console.warn('[renderer] sky map bake failed — the GI pass traces the sky per frame.', e);
      }
      E.gain[0] = g0; E.gain[1] = g1;
      E.camF[0] = savX; E.camF[1] = savY; E.camI[0] = savIX; E.camI[1] = savIY;
      ctx.camera.x = savIX; ctx.camera.y = savIY; ctx.cameraF.x = savX; ctx.cameraF.y = savY;
      resetState();
      if (!ok) { smx.cancel(); if (skyFirst) smx.release(); skyCur = skyN; skyFirst = false; skyPart = false; skyOn = false; }
      else if (skyCur >= skyN) {
        smx.finish(); skyFirst = false; skyPart = false;
        try { gp.bakeSky(null); } catch { /* ignore */ }
      }
      prevGeo = -1; prevRad = -1;                      // the cascades were used for the bake: nothing is static this frame
      governorHold(4);                                 // a frame that carries a bake view is not the tier's speed
      settled = false;
    }
    ctx.skyMap = smx.map;
    stats.skyMap.ready = !!ctx.skyMap; stats.skyMap.bytes = smx.bytes;
  }

  function initGL() {
    const c = createContext(canvas);     // same context object after a restore; re-enables extensions
    gl = c.gl; caps = c.caps;
    ctx.gl = gl; ctx.caps = caps;
    setShaderDefines(gl, shaderDefines); // before any program of this renderer is compiled
    white = createTexture(gl, { width: 1, height: 1, data: new Uint8Array([255, 255, 255, 255]) });
    black = createTexture(gl, { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 255]) });
    gbuffer = createGBufferPass(gl, caps, bufSize);
    extract = createExtractPass(gl, caps, bufSize);
    extractWide = null;                  // guard-band scene: created by the first frame that needs it
    // the scene's sky map: its GPU objects went with a lost context — a new one, built again by skyStep()
    skyMap = null;
    try { skyMap = createSkyMap(gl, caps, bufSize, { pad: PAD }); } catch (e) { console.warn('[renderer] sky map unavailable — the GI pass traces the sky per frame.', e); }
    skyEpochSeen = -1; skyN = 0; skyCur = 0; skyFirst = false; skyPart = false; skyDirty[4] = 0; ctx.skyMap = null;
    composite = createCompositePass(gl, caps, bufSize);
    grade = createGradePass(gl, caps, bufSize);
    present = createPresentPass(gl, { width: W, height: H }, bufSize);
    capTarget = /** @type {any} */ (null);   // capture() makes it on first use (an app that never captures saves the memory)
    batch.init(gl);
    fx.init(gl, bufSize);
    ui.init(gl);
    createForeign(foreign.sun);
    createForeign(foreign.gi);
    createForeign(foreign.shafts);
    createForeign(foreign.bloom);
    refreshPassesOff();
    timer = opts.gpuTiming && caps.timerExt ? createGpuTimer(gl, caps) : null;
    stats.gpuMs = timer ? timer.results : null;
    // after a context restore the list still names layers whose arrays their owner released: they are skipped
    // quietly here — r.onContextRestored re-bakes and sends the scene again
    const quiet = typeof r.onContextRestored === 'function';
    gbuffer.setLayers(layerSrc, quiet ? { ...(layerOpts || EMPTY), restore: true } : layerOpts);
    E.cls = gbuffer.classes; frzSig = -1; frzEpoch++; E.frz[2] = 0; E.frzTex = null;
    layerEpoch++; prevGeo = -1; prevRad = -1;
    tex.gAlbedo = gbuffer.albedo; tex.gAux = gbuffer.aux; tex.gMat = gbuffer.mat;
    tex.sun = white; tex.gi = black; tex.giDir = null; tex.shafts = black;
    bloomTex = black; hdrTex = composite.texture;
    rendered = false;
    resetState();
  }

  /** The GL state every one of this module's passes starts from. */
  function resetState() {
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.STENCIL_TEST);
    gl.depthMask(false);
    gl.colorMask(true, true, true, true);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
  }

  // ---- frozen light (rigid background) ------------------------------------------------------
  // The shafts pass is a screen-space effect: its sources are the sky pixels the nearer layers leave visible
  // and its occluders are layers that scroll at different rates, so its light re-forms with every pixel of
  // camera travel. In a scene with a far background layer it is therefore run ONCE per scene instead of per
  // frame: over the static scene (baked layers, no Batch) at a row of cameras along the scene, averaged per scroll
  // layer in that layer's own pixels (shafts.js, FROZEN LIGHT). The composite reads each pixel's light from its
  // own layer's band, so on every layer the light is a fixed picture that can only translate with the layer.
  // Rebuilt when the layers or the shape parameters of the light change (frozenSig).
  let frzSig = -1;
  const FRZ_MAX = 96;            // at most this many home cameras per axis-row (a wider scene uses a coarser row)
  const FRZ_PEAK = 1, FRZ_PEAK_NEAR = 1, FRZ_RANGE = [0.45, 0.95];   // defaults of env.shafts.peak / peakNear / peakRange
  const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
  const mixNum = (/** @type {number} */ h, /** @type {any} */ v) => {
    f64[0] = typeof v === 'number' ? v : v === false ? -1 : v === undefined || v === null ? -2 : 1;
    return Math.imul(Math.imul(h ^ u32[0], 16777619) ^ u32[1], 16777619);
  };
  /** Hash of everything the frozen light is built from (allocation-free). */
  function frozenSig() {
    const sh = env.shafts || EMPTY, src = sh.source || (env.sky && env.sky.glow) || EMPTY, st = sh.streak || EMPTY;
    const w = env.well || EMPTY, s2 = (sh.sources && sh.sources[0]) || EMPTY, d = sh.dir || (env.sun && env.sun.dir) || EMPTY;
    const o = sh.origin || EMPTY, c = sh.color || EMPTY;
    let h = 0x811c9dc5 ^ frzEpoch;
    h = mixNum(h, sh.enabled); h = mixNum(h, sh.intensity); h = mixNum(h, sh.decay); h = mixNum(h, sh.density);
    h = mixNum(h, sh.zNear); h = mixNum(h, sh.zFar); h = mixNum(h, sh.zFrame); h = mixNum(h, sh.occlusion);
    h = mixNum(h, sh.midOcclusion); h = mixNum(h, sh.softness); h = mixNum(h, sh.sourceDepth); h = mixNum(h, sh.farGain);
    h = mixNum(h, sh.glowWeight); h = mixNum(h, sh.skyLum); h = mixNum(h, sh.noise); h = mixNum(h, sh.mode === 'radial' ? 1 : 0);
    h = mixNum(h, src.x); h = mixNum(h, src.y); h = mixNum(h, src.radius); h = mixNum(h, src.radiusY); h = mixNum(h, src.power);
    h = mixNum(h, s2.worldX); h = mixNum(h, s2.x); h = mixNum(h, s2.y); h = mixNum(h, s2.radius); h = mixNum(h, s2.radiusY); h = mixNum(h, s2.weight);
    h = mixNum(h, w.x); h = mixNum(h, w.y); h = mixNum(h, w.parallax); h = mixNum(h, s2.worldY); h = mixNum(h, d[0]); h = mixNum(h, d[1]); h = mixNum(h, o[0]); h = mixNum(h, o[1]);
    h = mixNum(h, c[0]); h = mixNum(h, c[1]); h = mixNum(h, c[2]);
    h = mixNum(h, st.scale); h = mixNum(h, st.count); h = mixNum(h, st.contrast);
    h = mixNum(h, sh.peak); h = mixNum(h, sh.peakNear); h = mixNum(h, (sh.peakRange || EMPTY)[0]); h = mixNum(h, (sh.peakRange || EMPTY)[1]);
    const s3 = (sh.sources && sh.sources[1]) || EMPTY;       // third well (shafts.js)
    h = mixNum(h, s3.worldX); h = mixNum(h, s3.worldY); h = mixNum(h, s3.x); h = mixNum(h, s3.y); h = mixNum(h, s3.radius); h = mixNum(h, s3.radiusY); h = mixNum(h, s3.weight);
    return h >>> 0;
  }
  /**
   * Build the frozen light of the current scene: the shafts pass over the static scene at a row of cameras along
   * the scene, averaged per scroll layer in that layer's own pixels (shafts.js). Leaves E.frz / E.frzBand /
   * E.frzTex / E.frzBeam set and restores the camera.
   */
  // SLICED. A wide scene is 81–96 cameras: 16–26 ms of submission on a fast machine, far more with the GPU shared.
  // freezeLight(maxCameras) renders at most that many cameras per call, keeps its cursor in `frzJob` and returns
  // true until the atlas is resolved (runFreeze calls it again on the next frames); the march runs at the CURRENT
  // tier (r.freezeQuality), and runFreeze releases the pass's scratch afterwards.
  //   * r.lightPending is true from the setLayers() of a new scene until its light is complete: hold a transition on it.
  //   * It is sliced only while someone WATCHES r.lightPending (read in this scene within the last three frames). An
  //     app or a stepped tool that does not read it gets the whole light in the scene's first frame.
  //     settle() / captures / bench and r.finishLight() finish at once.
  //   * While a re-freeze of the SAME scene runs (env tuned, pass toggled) the previous light stays on screen; a new
  //     scene shows no shaft light until its own is complete (hence the transition).
  /** @type {any} cursor of a freeze in progress */ let frzJob = null;
  let frzAll = false, frzSettledEpoch = -1, frzShownEpoch = -1, frzFrameEpoch = -1;
  // "someone watches r.lightPending": the getter arms a counter of three frames for the scene it was read in (a
  // 120 Hz display renders twice per tick; a read made in the previous scene does not count for this one)
  let frzWatch = 0, frzWatchEpoch = -1;
  const frzRow = (/** @type {number} */ n, /** @type {number} */ st) => { const a = []; for (let i = 0; i < n; i += st) a.push(i); a.push(n); return a; };
  const frzSh = (/** @type {number} */ c, /** @type {number} */ p) => Math.round(c * p) >> 1;   // layer scroll in half-res texels
  /** @param {number} [maxCameras] cameras this call may render (absent / 0 = all) @returns {boolean|undefined} true = not finished */
  function freezeLight(maxCameras) {
    const cls = gbuffer.classes, sp = foreign.shafts, pass = sp.pass;
    const watched = frzWatch > 0 && frzWatchEpoch === frzEpoch;
    if (frzWatch > 0) frzWatch--;
    if (!frzAll) frzFrameEpoch = frzEpoch;                     // a frame of this scene has been submitted (finishLight)
    if (frzJob && (frzJob.epoch !== frzEpoch || frzJob.pass !== pass)) {
      // the scene changed under a running freeze: start over for the new one (and tell the scheduler it is this one)
      frzJob = null; frzSig = frozenSig(); frzEnvRef = env; frzEpochSeen = frzEpoch;
    }
    if (!pass || sp.failed || passOff.has('shafts') || cls.far < 0 || !pass.canFreeze || !(cls.farPar[0] > 0) || !(cls.farPar[1] > 0)) {
      frzJob = null; frzSettledEpoch = frzEpoch;
      E.frz[2] = 0; E.frzTex = null; E.frzBand.fill(0);
      return;
    }
    let job = frzJob;
    if (!job) {
      const fx = cls.farPar[0], fy = cls.farPar[1];
      const ow = pass.outWidth, oh = pass.outHeight;
      // cameras: multiples of a base step at which every layer's scroll is a whole number of half-res texels
      const bx = Math.max(1, Math.round(2 / fx)), by = Math.max(1, Math.round(2 / fy));
      const nx = Math.floor(cls.camRange[0] / bx), ny = Math.floor(cls.camRange[1] / by);     // base steps of travel
      const both = nx > 0 && ny > 0;                           // scrolls on both axes: a coarser grid
      const stepX = Math.max(1, Math.ceil((nx + 1) / (both ? 16 : FRZ_MAX))), stepY = Math.max(1, Math.ceil((ny + 1) / (both ? 10 : FRZ_MAX)));
      // layers that receive shaft light: the far group, every other background layer, the play plane (back walls)
      const ids = [];
      for (let i = 0; i < cls.count; i++) if (i === cls.world || (cls.kind[i] === 1 && cls.z[i] > D.bgStart - 0.02)) ids.push(i);
      job = { epoch: frzEpoch, pass, ow, oh, bx, by, lx: frzRow(nx, stepX), ly: frzRow(ny, stepY), ids, camX1: nx * bx, camY1: ny * by,
        ys: /** @type {number[]} */ ([]), at: 0, slices: 0, tier: quality };
      // the light of this very scene stays on screen while it is rebuilt; another scene's never does
      if (frzShownEpoch !== frzEpoch) { E.frz[2] = 0; E.frzTex = null; E.frzBand.fill(0); }
    }
    const { ow, oh, bx, by, lx, ly, ids, camX1, camY1 } = job, total = lx.length * ly.length;
    const all = !(maxCameras > 0) || frzAll || forceFull || benchMode || !watched;
    const until = all ? total : Math.min(total, job.at + (maxCameras | 0));
    const savX = E.camF[0], savY = E.camF[1], savIX = E.camI[0], savIY = E.camI[1];
    let ok = true, done = false;
    try {
      if (!frzJob) {
        job.ys = pass.freezeBegin(ids.map((/** @type {number} */ i) => ({ w: ow + frzSh(camX1, cls.px[i]), h: oh + frzSh(camY1, cls.py[i]) })));
        frzJob = job;
      }
      for (; job.at < until && ok; job.at++) {
        const a = job.at % lx.length, b = (job.at / lx.length) | 0;
        const cx = lx[a] * bx, cy = ly[b] * by;
        E.camF[0] = cx; E.camF[1] = cy; E.camI[0] = cx; E.camI[1] = cy;
        gbuffer.render(E, null);
        ctx.gAlbedo = gbuffer.albedo; ctx.gAux = gbuffer.aux; ctx.env = env; ctx.time = 0; ctx.dt = 0;
        ctx.camera.x = cx; ctx.camera.y = cy; ctx.cameraF.x = cx; ctx.cameraF.y = cy; ctx.quality = job.tier;
        const t = pass.render(ctx);
        if (!(t instanceof WebGLTexture)) { ok = false; break; }
        for (let k = 0; k < ids.length; k++) pass.freezeAdd(k, frzSh(cx, cls.px[ids[k]]), frzSh(cy, cls.py[ids[k]]));
        if (job.at === 0 && /** @type {any} */ (ctx).shaftBeam) E.frzBeam.set(/** @type {any} */ (ctx).shaftBeam);
      }
      job.slices++;
      if (ok && job.at >= total) {
        // peaks: how much of its brightest moment every layer pixel keeps (shafts.js FROZEN LIGHT)
        const sh0 = env.shafts || EMPTY, pk = [];
        for (let k = 0; k < ids.length; k++) pk.push(ids[k] === cls.far ? num(sh0.peak, FRZ_PEAK) : num(sh0.peakNear, FRZ_PEAK_NEAR));
        const pr = sh0.peakRange || EMPTY;
        pass.freezeEnd(pk, num(pr[0], FRZ_RANGE[0]), num(pr[1], FRZ_RANGE[1]));
        E.frzBand.fill(0);
        for (let k = 0; k < ids.length; k++) {
          const o = ids[k] * 4;
          E.frzBand[o] = job.ys[k]; E.frzBand[o + 1] = ow + frzSh(camX1, cls.px[ids[k]]); E.frzBand[o + 2] = oh + frzSh(camY1, cls.py[ids[k]]); E.frzBand[o + 3] = 1;
        }
        done = true;
      }
    } catch (e) {
      ok = false;
      console.warn('[renderer] light freeze failed — the shafts pass runs per frame.', e);
    }
    E.camF[0] = savX; E.camF[1] = savY; E.camI[0] = savIX; E.camI[1] = savIY;
    ctx.quality = quality;
    resetState();
    if (ok && !done) return true;                              // more cameras on the next frame
    frzJob = null; frzSettledEpoch = frzEpoch;
    if (!ok || !pass.frozenTexture) { E.frz[2] = 0; E.frzTex = null; E.frzBand.fill(0); return; }
    E.frzTex = pass.frozenTexture;
    E.frz[0] = 1 / pass.frozenWidth; E.frz[1] = 1 / pass.frozenHeight; E.frz[2] = 1;
    frzShownEpoch = frzEpoch;
    stats.lightFreezes++; stats.lightFreezeCams = total;
  }

  // ---- world-space shadow casters of the play plane ---------------------------------------------------------
  // The play plane is one rigid layer, so what shades it is a property of the scene, not of the view: the sun pass
  // marches the scene's own casters in a world-space mask of the play layer (passes/sun.js setCasterMap). The mask is
  // (re)built here from the layer's CPU arrays whenever a baked pixel changed (new scene, an edited tile:
  // layerEpoch) — one pass over the layer (≈ 1 ms for a 1920×360 layer), no camera loop, the frozen light is kept.
  //   * BY RECT. A tile edit that came through updateLayerRect() rewrites and re-uploads only that rectangle of the
  //     mask (castNote records it; sun.js updateCasterMap re-dilates under a scissor). The whole layer is walked again
  //     only for a new scene, a re-sent layer set or more than CAST_DIRTY_MAX rectangles between two frames.
  //   * OBJECT SOLIDS. r.setCasterRects(rects, count) — static solids that objects own (a gate, a hatch, a breakable
  //     wall) as x, y, w, h in world px — are stamped into the same mask, so they shade whether or not they are on
  //     screen (a solid that scrolls out of view would otherwise stop shading).
  let castEpoch = -1;
  /** @type {Uint8Array|null} */ let castMask = null;
  /** @type {any} albedo array of the play layer the mask was built from */ let castRef = null;
  let castW = 0, castH = 0, castX = 0, castY = 0, castSeenEpoch = -1, castNotes = 0, castObjDirty = false;
  /** @type {string} */ let castName = '';
  const CAST_DIRTY_MAX = 12, CAST_OBJ_MAX = 64;
  const castRects = new Int32Array(CAST_DIRTY_MAX * 4);       // layer rectangles edited since the last cast (texels)
  let castRectN = 0;                                          // −1 = too many: rebuild
  const objRects = new Int32Array(CAST_OBJ_MAX * 4), objStamped = new Int32Array(CAST_OBJ_MAX * 4);   // mask texels: wanted / in the mask
  const objOld = new Int32Array(CAST_OBJ_MAX * 4);
  const objWorld = new Float32Array(CAST_OBJ_MAX * 4);        // setCasterRects(): x, y, w, h in world px
  let objWorldN = 0;
  /** world rects → mask texels (the mask's texel (0,0) is world px (castX, castY)) */
  function castObjSync() {
    objN = objWorldN;
    for (let k = 0; k < objN; k++) {
      const o = k * 4, x0 = Math.floor(objWorld[o] - castX), y0 = Math.floor(objWorld[o + 1] - castY);
      objRects[o] = x0; objRects[o + 1] = y0;
      objRects[o + 2] = Math.ceil(objWorld[o] + objWorld[o + 2] - castX) - x0; objRects[o + 3] = Math.ceil(objWorld[o + 1] + objWorld[o + 3] - castY) - y0;
    }
  }
  let objN = 0, objStampedN = 0;
  /** updateLayerRect() tells the cast mask which rectangle of which layer changed. */
  function castNote(/** @type {string} */ name, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) {
    castNotes++;
    if (name !== castName || castRectN < 0) return;
    if (castRectN >= CAST_DIRTY_MAX) { castRectN = -1; return; }
    const o = castRectN * 4;
    castRects[o] = x | 0; castRects[o + 1] = y | 0; castRects[o + 2] = w | 0; castRects[o + 3] = h | 0; castRectN++;
  }
  /** Rewrite one rectangle of the mask from the play layer's arrays (clipped). */
  function castFill(/** @type {any} */ play, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) {
    const m = /** @type {Uint8Array} */ (castMask), alb = play.albedo, aux = play.aux;
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(castW, x + w), y1 = Math.min(castH, y + h);
    for (let j = y0; j < y1; j++) {
      for (let i = x0, o = (j * castW + x0) * 4, q = (j * castW + x0) * 2; i < x1; i++, o += 4, q += 2) { m[q] = aux[o]; m[q + 1] = alb[o + 3]; }
    }
  }
  /** Stamp the object solids into the mask (z byte of the sun pass's object marker, opaque). */
  function castStamp(/** @type {number} */ zb) {
    const m = /** @type {Uint8Array} */ (castMask);
    for (let k = 0; k < objN; k++) {
      const o = k * 4, x0 = Math.max(0, objRects[o]), y0 = Math.max(0, objRects[o + 1]);
      const x1 = Math.min(castW, objRects[o] + objRects[o + 2]), y1 = Math.min(castH, objRects[o + 1] + objRects[o + 3]);
      for (let j = y0; j < y1; j++) for (let i = x0, q = (j * castW + x0) * 2; i < x1; i++, q += 2) { m[q] = zb; m[q + 1] = 255; }
    }
    objStamped.set(objRects); objStampedN = objN;
  }
  function freezeCast() {
    const sp = foreign.sun, pass = sp.pass;
    if (!pass || sp.failed || typeof pass.setCasterMap !== 'function') return;
    const pl = playLayer(), play = pl && pl.albedo && pl.aux ? pl : null;
    const w = play ? play.width | 0 : 0, h = play ? play.height | 0 : 0;
    const edits = layerEpoch - castSeenEpoch, notes = castNotes, objDirty = castObjDirty;
    castSeenEpoch = layerEpoch; castNotes = 0; castObjDirty = false;
    if (!play || !(w > 0 && h > 0) || play.albedo.length < w * h * 4 || play.aux.length < w * h * 4) {
      pass.setCasterMap(null); castRef = null; castRectN = 0; castName = ''; objStampedN = 0;
      return;
    }
    const n = w * h, zb = typeof pass.objZByte === 'number' ? pass.objZByte : 108;
    // by rect: the same layer arrays as last time and every change since then came with its rectangle
    const partial = castRef === play.albedo && castW === w && castH === h && !!castMask && castRectN >= 0 && edits === notes
      && typeof pass.updateCasterMap === 'function' && pass.hasCasterMap;
    try {
      if (!partial) {
        if (!castMask || castMask.length < n * 2) castMask = new Uint8Array(n * 2);
        castW = w; castH = h; castX = play.x || 0; castY = play.y || 0; castRef = play.albedo; castName = play.name || '';
        const alb = play.albedo, aux = play.aux, m = castMask;
        for (let i = 0, o = 0, q = 0; i < n; i++, o += 4, q += 2) { m[q] = aux[o]; m[q + 1] = alb[o + 3]; }   // z byte, occluder opacity
        castObjSync(); castStamp(zb);
        pass.setCasterMap(m, w, h, castX, castY);
      } else {
        const m = /** @type {Uint8Array} */ (castMask);
        // rewrite from the layer: the edited tiles and, when the object list changed, what the objects covered
        for (let k = 0; k < castRectN; k++) castFill(play, castRects[k * 4], castRects[k * 4 + 1], castRects[k * 4 + 2], castRects[k * 4 + 3]);
        const oldN = objDirty ? objStampedN : 0;
        for (let k = 0; k < oldN; k++) castFill(play, objStamped[k * 4], objStamped[k * 4 + 1], objStamped[k * 4 + 2], objStamped[k * 4 + 3]);
        objOld.set(objStamped);
        if (objDirty) castObjSync();
        castStamp(zb);                                         // (an edited tile under an object solid stays covered)
        // upload: edited tiles, the rectangles objects left, the rectangles they hold now
        for (let k = 0; k < castRectN; k++) pass.updateCasterMap(m, w, castRects[k * 4], castRects[k * 4 + 1], castRects[k * 4 + 2], castRects[k * 4 + 3]);
        for (let k = 0; k < oldN; k++) pass.updateCasterMap(m, w, objOld[k * 4], objOld[k * 4 + 1], objOld[k * 4 + 2], objOld[k * 4 + 3]);
        if (objDirty) for (let k = 0; k < objN; k++) pass.updateCasterMap(m, w, objRects[k * 4], objRects[k * 4 + 1], objRects[k * 4 + 2], objRects[k * 4 + 3]);
      }
    } catch (e) {
      console.warn('[renderer] world-space shadow mask failed — the sun pass marches the screen.', e);
      try { pass.setCasterMap(null); } catch { /* ignore */ }
      castRef = null;
    }
    castRectN = 0;
    resetState();
  }

  // ---- per-pass bookkeeping ---------------------------------------------------------------

  // Timings are collected in a Float64Array and copied to stats.passMs with static property
  // stores at the end of the frame (a keyed store of a double with a dynamic key boxes it).
  const PASS = ['gbuffer', 'extract', 'sun', 'gi', 'shafts', 'composite', 'fx', 'bloom', 'lut', 'ui', 'present'];
  const P_GBUFFER = 0, P_EXTRACT = 1, P_SUN = 2, P_GI = 3, P_SHAFTS = 4, P_COMPOSITE = 5, P_FX = 6, P_BLOOM = 7, P_LUT = 8, P_UI = 9, P_PRESENT = 10;
  const PT = new Float64Array(PASS.length);
  // The submit timings are SAMPLED: every `profEvery`-th frame (16). The 23 performance.now() results and 12 double
  // stores of a profiled frame are about 2 KB of garbage — more than all the passes together make.
  let profNow = false, profEvery = 16;
  function passBegin(/** @type {number} */ i) {
    if (timer) timer.begin(PASS[i]);
    if (profNow) F[T_MARK] = performance.now();
  }
  function passEnd(/** @type {number} */ i) {
    if (profNow) PT[i] = performance.now() - F[T_MARK];
    if (timer) timer.end();
    if (debugGL) {
      const err = gl.getError();
      if (err !== gl.NO_ERROR && err !== gl.CONTEXT_LOST_WEBGL) {
        stats.glErrors++;
        if (!glErrorSeen.has(i)) { glErrorSeen.add(i); console.error(`[renderer] GL error 0x${err.toString(16)} after pass "${PASS[i]}"`); }
      }
    }
  }

  /**
   * Run a light pass; never lets it break the frame.
   * @param {Foreign} p @param {WebGLTexture} [hdr]
   * @returns {WebGLTexture}
   */
  function runForeign(p, hdr) {
    const neutral = p.white ? white : black;
    if (!p.pass || p.failed || passOff.has(p.name)) return neutral;
    let out = neutral;
    try {
      const t = hdr ? p.pass.render(ctx, hdr) : p.pass.render(ctx);
      if (!(t instanceof WebGLTexture)) throw new Error('render() did not return a WebGLTexture');
      out = t;
    } catch (e) {
      p.failed = true;
      refreshPassesOff();
      console.warn(`[renderer] ${p.name} pass failed — disabled, using a neutral texture.`, e);
    }
    resetState();
    return out;
  }

  // ---- canvas size ------------------------------------------------------------------------

  /** @type {ResizeObserver|null} */ let observer = null;
  if (autoResize && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver((entries) => {
      const e = entries[entries.length - 1];
      const dp = /** @type {any} */ (e).devicePixelContentBoxSize;
      if (dp && dp[0]) { pendingW = dp[0].inlineSize; pendingH = dp[0].blockSize; }
      else {
        const dpr = window.devicePixelRatio || 1;
        const cb = e.contentBoxSize && e.contentBoxSize[0];
        pendingW = Math.round((cb ? cb.inlineSize : e.contentRect.width) * dpr);
        pendingH = Math.round((cb ? cb.blockSize : e.contentRect.height) * dpr);
      }
    });
    try { observer.observe(canvas, { box: /** @type {any} */ ('device-pixel-content-box') }); }
    catch { observer.observe(canvas); }
  }

  /** Apply the pending drawing-buffer size (start of a frame: resizing clears the canvas). */
  function syncSize() {
    if (!autoResize) return;
    let w = pendingW, h = pendingH;
    if (!(w > 0 && h > 0)) {
      const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
      w = Math.round((canvas.clientWidth || 0) * dpr); h = Math.round((canvas.clientHeight || 0) * dpr);
    }
    if (w > 0 && h > 0 && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
  }

  // ---- context loss -----------------------------------------------------------------------

  const onLost = (/** @type {Event} */ e) => { e.preventDefault(); lost = true; stats.contextLost = true; inFrame = false; };
  const onRestored = () => {
    try {
      const t0 = performance.now();
      initGL(); lost = false; stats.contextLost = false;
      const t1 = performance.now();
      // layers whose CPU arrays were released (setLayers keep list) cannot be re-uploaded here:
      // the owner re-bakes and calls setLayers again
      if (typeof r.onContextRestored === 'function') r.onContextRestored();
      stats.restoreMs[0] = t1 - t0; stats.restoreMs[1] = performance.now() - t1;   // (the renderer's share, the owner's share)
    } catch (e) { console.error('[renderer] could not rebuild GL resources after context restore', e); }
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  // ---- views ------------------------------------------------------------------------------

  /**
   * Render one view of the last frame into `out` (a BUF-size RGBA8 target).
   * @param {string} view @param {import('./gl.js').Target} out
   */
  function renderView(view, out) {
    const cls = gbuffer.classes;
    switch (view) {
      case 'final': return grade.render(hdrTex, bloomTex, tex.gAux, E, cls, true, out, tex.gAlbedo);
      case 'prelut': return grade.render(hdrTex, bloomTex, tex.gAux, E, cls, false, out, tex.gAlbedo);
      case 'albedo': case 'depth': case 'normal': case 'emissive': case 'occluder':
        return grade.renderDebug(view, tex.gAlbedo, tex.gAux, tex.gAlbedo, cls, 1, out);
      case 'scene': return grade.renderDebug('scene', tex.gAlbedo, tex.gAux, extract.texture, cls, 1, out);
      case 'sun': return grade.renderDebug('sun', tex.gAlbedo, tex.gAux, tex.sun, cls, 1, out);
      case 'shadow': return grade.renderDebug('shadow', tex.gAlbedo, tex.gAux, tex.sun, cls, 1, out);
      case 'material': case 'occlusion': return grade.renderDebug(view, tex.gAlbedo, tex.gAux, tex.gMat, cls, 1, out);
      case 'gi': return grade.renderDebug('gi', tex.gAlbedo, tex.gAux, tex.gi, cls, 2, out);
      case 'shafts': return grade.renderDebug('shafts', tex.gAlbedo, tex.gAux, tex.shafts, cls, 2, out);
      case 'bloom': return grade.renderDebug('linear', tex.gAlbedo, tex.gAux, bloomTex, cls, 1, out);
      case 'hdr': return grade.renderDebug('linear', tex.gAlbedo, tex.gAux, hdrTex, cls, 1, out);
      case 'fog': case 'light': case 'lightstops': case 'haze': {
        const t = composite.render(tex, E, view === 'fog' ? COMPOSITE_MODE.fog : view === 'haze' ? COMPOSITE_MODE.haze : COMPOSITE_MODE.light, composite.scratch);
        // light: × 0.5 with a hatch where it clips (lut.glsl.js 'lightHatch'); lightstops: in stops, never clips
        if (view === 'light') return grade.renderDebug('lightHatch', tex.gAlbedo, tex.gAux, t, cls, 0.5, out);
        if (view === 'lightstops') return grade.renderDebug('lightStops', tex.gAlbedo, tex.gAux, t, cls, 1, out);
        return grade.renderDebug('linear', tex.gAlbedo, tex.gAux, t, cls, view === 'haze' ? 2 : 1, out);
      }
      default:
        if (!warnedViews.has(view)) { warnedViews.add(view); console.warn(`[renderer] unknown debugView "${view}" — showing final`); }
        return grade.render(hdrTex, bloomTex, tex.gAux, E, cls, true, out, tex.gAlbedo);
    }
  }
  const viewHasUi = (view) => view === 'final' || view === 'prelut' || !DEBUG_VIEW_NAMES.includes(view);

  /** @type {HTMLCanvasElement|null} */ let cap2d = null;

  // ---- public object ----------------------------------------------------------------------

  const r = {
    canvas,
    get gl() { return gl; },
    get caps() { return caps; },
    width: W, height: H, bufWidth: BW, bufHeight: BH,
    /** the depth model this renderer was built with (depth.js) */ depth: D,
    /** opaque pixel primitives → G-buffer (world space) */ batch,
    /** blended primitives after lighting (world space) */ fx,
    /** screen-space layer after the palette snap */ ui,
    /** @type {string} one of DEBUG_VIEW_NAMES */
    debugView: 'final',
    stats,
    /** PassContext of the last frame (read-only; for tools) */ ctx,
    /** float camera of the frame being built (set by begin(); read-only) */
    camera: { x: 0, y: 0 },
    /** time (seconds) of the frame being built (set by begin(); read-only) */
    time: 0,
    get quality() { return quality; },
    /** where the view sits on the canvas: { scale, x, y, w, h, canvasW, canvasH, integer } (device px) */
    get layout() { return present.layout; },

    /**
     * Set the LightEnv (every field optional; neutral defaults). The object is read at end() every frame, so it may
     * be mutated or replaced (lerped) freely. `env.palette` / `env.paletteB` must be a registered palette name
     * (palette.js registerPalette) or a STABLE colour array (LUTs are cached per array identity).
     * @param {Record<string, any>|null} e
     */
    setEnvironment(e) { env = e || EMPTY; },

    /** The LightEnv in use: the object setEnvironment() was given (read it, do not keep it). */
    get environment() { return env; },

    /**
     * The lights queued since the last begin(), as plain rows in world px: [{ name, x, y, radius, kind, intensity,
     * color }] (color: linear rgb). For tools and checks (the page contract's lights()): it allocates, so never per frame.
     */
    frameLights() {
      const kinds = ['pool', 'point', 'spark', 'glow'], out = [];
      for (let i = 0; i < lightCount; i++) {
        const l = lightWorld[i];
        out.push({ name: l.name, x: l.x, y: l.y, radius: l.radius, kind: kinds[l.kind] || 'pool', intensity: l.intensity, color: [l.color[0], l.color[1], l.color[2]] });
      }
      return out;
    },

    /**
     * Upload the baked layers of the current scene (replaces the previous set).
     * Layer pixel (i, j) is drawn at view px (layer.x + i - floor(cam.x·parallax[0]), …).
     * @param {import('./pixelbuf.js').BakedLayer[]} layers
     * @param {{ keep?: string[]|null }} [o]
     *   keep: names of the layers whose CPU arrays the renderer goes on referencing (needed by
     *     updateLayerRect and after a context restore). Default: all. The renderer never COPIES
     *     layer data; a layer left out of `keep` can be dropped by its owner once uploaded, and
     *     must then be re-baked + setLayers() again in `r.onContextRestored`.
     */
    setLayers(layers, o) {
      layerSrc = layers || [];
      layerOpts = o;
      solidLayers.length = 0; warnedSolid.clear(); solidSig = 0; ambWarned = false;
      // the extent of the play layers (parallax 1, 1), world px: the rim takes nothing beyond it for an edge
      const pe = E.playExt;
      pe[0] = pe[1] = PLAY_FAR; pe[2] = pe[3] = -PLAY_FAR;
      for (const l of layerSrc) {
        const p = l && l.parallax, lw = l ? l.width | 0 : 0, lh = l ? l.height | 0 : 0;
        if (!l || (p && (p[0] !== 1 || p[1] !== 1)) || lw <= 0 || lh <= 0) continue;
        const lx = l.x | 0, ly = l.y | 0;
        if (lx < pe[0]) pe[0] = lx; if (ly < pe[1]) pe[1] = ly;
        if (lx + lw - 1 > pe[2]) pe[2] = lx + lw - 1; if (ly + lh - 1 > pe[3]) pe[3] = ly + lh - 1;
      }
      if (pe[2] < pe[0]) { pe[0] = pe[1] = -PLAY_FAR; pe[2] = pe[3] = PLAY_FAR; }   // no play layer: no limit
      for (const l of layerSrc) {
        if (!l || !l.aux || !l.albedo || !l.parallax || l.parallax[0] !== 1 || l.parallax[1] !== 1) continue;
        if (o && o.keep && o.keep.indexOf(l.name) < 0) continue;   // its arrays may be released by the owner
        solidLayers.push(l);
      }
      // the same pixel arrays again = the scene was edited in place (a tile erased): not a new scene.
      // What is remembered for that test must not keep a released layer alive: the albedo ARRAY only of a layer the
      // caller wants kept (`keep`, default all), the layer OBJECT of every other one — its owner may drop the arrays
      // after the upload
      const keepNames = o && o.keep ? o.keep : null;
      let fresh = layerSrc.length !== layerRefs.length;
      for (let i = 0; i < layerSrc.length && !fresh; i++) {
        const l = layerSrc[i], ref = layerRefs[i];
        if (!l || (l !== ref && l.albedo !== ref)) fresh = true;
      }
      layerRefs.length = 0;
      for (let i = 0; i < layerSrc.length; i++) {
        const l = layerSrc[i];
        layerRefs.push(!l ? null : !keepNames || keepNames.indexOf(l.name) >= 0 ? l.albedo : l);
      }
      if (!lost) gbuffer.setLayers(layerSrc, o);
      layerEpoch++;
      if (fresh) { frzEpoch++; E.darkEnv = null; }   // a new scene: new frozen light, far darkness starts unblended
      if (fresh) { giReset(); governorScene(); }  // the GI bounce history belongs to the old scene
      else skyTouch(0, 0, 0, 0);                  // the same scene sent again after an edit: its sky map is rebuilt
      settled = false;
    },

    /** layer chunks not on the GPU yet (uploads are synchronous: 0) */
    get layersPending() { return lost ? 0 : gbuffer.pending; },
    /** numbers of the last setLayers(): { layers, chunks, bytes (on the GPU), fullBytes (if nothing were
     *  skipped), reused / created (textures), uploads, rectUploads } — passes/gbuffer.js */
    get layerStats() { return gbuffer.stats; },

    /**
     * Re-upload one rectangle of a baked layer after its CPU arrays were changed in place:
     * texSubImage2D of that rectangle only. Coordinates are layer texels.
     * @param {string} name layer name
     * @returns {boolean} false if the layer is unknown or its arrays were released
     */
    updateLayerRect(name, x, y, w, h) {
      if (lost) return false;
      castNote(name, x, y, w, h);                    // the shadow mask follows by rectangle
      const pl = playLayer();
      if (pl && pl.name === name) skyTouch(x, y, w, h);   // the sky map re-bakes once the edits stop
      layerEpoch++;
      return gbuffer.updateLayerRect(name, x, y, w, h);
    },

    /**
     * Screen shake: displace the presented WORLD image by (dx, dy) internal px.
     * Sticky until set again; the UI layer and capture() are not affected; texels from outside
     * the buffer repeat its edge.
     */
    setScreenShake(dx, dy) { shake[0] = +dx || 0; shake[1] = +dy || 0; },

    /**
     * Punch-in: present (and capture) the view / k window centred on (cx, cy) view px at k × the scale. Whole k only
     * (1 = off), a CUT between two framings, never animated: every layer keeps 1 texel = 1 px of its own, so a glide
     * would resample them. The UI layer is not zoomed. For a move through depth use a parallax truck / crane and a
     * focus pull (env.dof). r.zoom = [window x, window y, k] maps a view px back: world px = x + view px / k.
     * @param {number} k @param {number} [cx] @param {number} [cy]
     */
    setZoom(k, cx, cy) { present.setZoom(k, cx, cy); },
    get zoom() { return present.zoom; },

    /**
     * Darkness map of the scene. `data` holds one byte per tile, row 0 = top, in WORLD space: 0 = no extra
     * darkness, 255 = `env.dark` in full. The composite reads it bilinearly at each play-plane / foreground pixel's
     * WORLD position, so darkness stays with the place; the layers behind the play plane keep the constant
     * `env.darkFar`. The array is NOT copied: keep it, mutate it in place (easing; feather zone borders over 2–8
     * tiles) and call this again — the texture is re-uploaded on the next frame. While no map is set the scalar
     * `env.dark` dims the whole play plane. The map belongs to its scene: replace it or call clearDarkMap() when the
     * scene changes.
     * @param {number} cols @param {number} rows @param {Uint8Array} data at least cols × rows bytes
     * @param {{ x?: number, y?: number, tile?: number }} [opts] world px of the map's top-left corner (0, 0) and
     *   px per texel (8)
     * @returns {boolean} true when the map is in use
     */
    setDarkMap(cols, rows, data, opts) {
      const m = E.darkMap;
      cols |= 0; rows |= 0;
      if (!data || !(cols > 0 && rows > 0) || data.length < cols * rows) { r.clearDarkMap(); return false; }
      const n = cols * rows;
      let sum = 0;
      for (let i = 0; i < n; i++) sum += data[i];
      m.cols = cols; m.rows = rows; m.data = data;
      m.x = opts ? num(opts.x, 0) : 0; m.y = opts ? num(opts.y, 0) : 0; m.tile = opts ? Math.max(1, num(opts.tile, 8)) : 8;
      m.mean = sum / (255 * n);              // the scene's one skylight scale for the GI pass (resolveEnv)
      m.on = true; m.version++;
      settled = false;
      return true;
    },
    /** Drop the darkness map: back to the scalar `env.dark`. */
    clearDarkMap() {
      const m = E.darkMap;
      if (!m.on && !m.data) return;
      m.on = false; m.data = null; m.mean = 1; m.version++;
      settled = false;
    },
    /** the darkness map in use, or null (read-only; tools) */
    get darkMap() { return E.darkMap.on ? E.darkMap : null; },

    /**
     * Static solids that OBJECTS own (a gate, a hatch, a breakable wall). They are stamped into the scene's
     * world-space shadow mask, so they shade the play plane whether or not they are on screen. Call it whenever the
     * set changes (an object appears, opens, breaks); the values are copied. Movers (a lift, a platform) do not
     * belong here: they shade from the frame while on screen.
     * @param {ArrayLike<number>|null} rects x, y, w, h per rectangle, world px @param {number} [count] rectangles (default: all; at most 64)
     * @returns {number} rectangles in use
     */
    setCasterRects(rects, count) {
      const n = rects ? Math.max(0, Math.min(CAST_OBJ_MAX, Math.min(count === undefined ? Infinity : count | 0, (rects.length / 4) | 0))) : 0;
      let same = n === objWorldN;
      for (let i = 0; i < n * 4 && same; i++) if (objWorld[i] !== Math.fround(+rects[i])) same = false;
      if (same) return n;
      for (let i = 0; i < n * 4; i++) objWorld[i] = +rects[i];
      objWorldN = n; castObjDirty = true; settled = false;
      return n;
    },

    /** Called after the GL resources were rebuilt following a context loss (set by the app: re-bake + setLayers). */
    /** @type {null | (() => void)} */ onContextRestored: null,

    /**
     * Start a frame. Clears batch / fx / ui / lights and resets their sticky styles.
     * @param {{ x: number, y: number }} camera world px of the view's top-left (float)
     * @param {number} [timeSec] time for animated shader effects; defaults to seconds since creation
     */
    begin(camera, timeSec) {
      E.camF[0] = +camera.x || 0; E.camF[1] = +camera.y || 0;
      E.camI[0] = Math.floor(E.camF[0]); E.camI[1] = Math.floor(E.camF[1]);
      F[LAST_TIME] = F[TIME];
      F[TIME] = timeSec !== undefined ? timeSec : (performance.now() - clock0) / 1000;
      E.time[0] = F[TIME];
      // visible to draw code between begin() and end() (props on parallax layers need the frame's camera)
      r.camera.x = E.camF[0]; r.camera.y = E.camF[1]; r.time = F[TIME];
      ctx.camera.x = E.camI[0]; ctx.camera.y = E.camI[1]; ctx.cameraF.x = E.camF[0]; ctx.cameraF.y = E.camF[1];
      ctx.time = F[TIME]; ctx.dt = F[TIME] - F[LAST_TIME];
      batch.clear().resetStyle();
      fx.clear().resetStyle();
      ui.clear();
      lightCount = 0;
      inFrame = true;
    },

    /**
     * Inject a light for this frame (world px; colour LINEAR rgb). Every light feeds the GI (a small HDR disc in the
     * light scene: fluence ≈ intensity at radius/9, a 1/d tail). `kind` adds an analytic surface term (composite):
     *   'plain' (0, default)  GI only — and a pool of light on surfaces in a dark scene (env.lights.pool.k > 0)
     *   'point' (1)           stylised point light: falloff through env.lights.steps, occluded by play-plane solids,
     *                         arrives over env.lights.arrive ticks, feeds env.bloom.glow; keep ≤ ~8 pool-sized ones per view
     *   'spark' (2)           a small carried light (env.lights.spark): flat levels, weak on the HERO band (its carrier)
     *   'glow'  (3)           the point term in the light's own colour, smooth, in lit scenes too (a glowing patch)
     * `soft: true` = a light with NO CORE: a flat-topped bell ((1 + s²/h²)^−1.5 in distance) that peaks at the second step and
     * reaches as far, no env.bloom.glow halo, and a GI disc spread over ~30 % of its radius whose radiance falls to the
     * rim. For light that LANDS on a surface from out of view (a patch under a roof opening, a window's pool on the
     * floor) and for area-light samples (gfx/arealight.js), where a core reads as a hotspot dot.
     * `aspect` (1) = the pool's height / width: .3–.5 a wide patch on a floor or a bench, 2–3 a tall column on a wall
     * (the analytic term only). `gi` (1) = the light's share of the GI: 0 = the analytic term only (a FLASH: its bounce
     * would swing the whole room and boil it through the palette snap), .2–.5 for a landing patch.
     * The analytic term has a BUDGET (env.lights.budget, default 12, max 16): past it, the lights last in rank (distance
     * from the view centre − radius; sparks, then 'point', 'glow', pools) fade out. `important: true` puts a light ahead of all others (the scene's key lamp must never be the one that
     * fades); `name` labels it in the one console line the renderer writes when the budget fades a light out, and in
     * stats.lightBudget. A light whose position sits inside a play-plane occluder (occ ≥ 128, e.g. a back wall painted
     * with the play layer's default occ 255) lights almost nothing but its own pixel: also one console line.
     * @param {{ x: number, y: number, color?: ArrayLike<number>, intensity?: number, radius?: number, kind?: string|number,
     *   soft?: boolean, aspect?: number, gi?: number, important?: boolean, name?: string }} l
     */
    addLight(l) {
      if (lightCount >= MAX_LIGHTS) return;
      let o = lightWorld[lightCount];
      if (!o) {
        o = lightWorld[lightCount] = { x: 0, y: 0, color: new Float32Array(3), intensity: 1, radius: 64, kind: 0, soft: false, aspect: 1, gi: 1, important: false, name: '' };
        lightBuf[lightCount] = { x: 0, y: 0, color: o.color, intensity: 1, radius: 64, kind: 0, soft: false, aspect: 1, gi: 1, important: false, name: '' };
      }
      o.important = !!l.important; o.name = typeof l.name === 'string' ? l.name : '';
      o.x = l.x; o.y = l.y; o.intensity = num(l.intensity, 1); o.radius = num(l.radius, 64 * unitOf(W, H)); o.soft = !!l.soft;
      o.aspect = Math.min(8, Math.max(0.125, num(l.aspect, 1))); o.gi = Math.min(4, Math.max(0, num(l.gi, 1)));
      const k = l.kind;
      o.kind = k === 'point' || k === 1 ? 1 : k === 'spark' || k === 2 ? 2 : k === 'glow' || k === 3 ? 3 : 0;
      set3(o.color, l.color, 1, 1, 1);
      lightCount++;
    },

    /** Run the passes and present. */
    end() {
      // (the lost event is delivered asynchronously: a frame can start after the loss but before it)
      if (!inFrame || lost || gl.isContextLost()) { inFrame = false; return; }
      inFrame = false;
      settled = false;
      r._frame();
      governorFrame();
    },

    /**
     * The pass sequence of one frame, from what begin() … end() queued (the queues are kept, so
     * settle(), bench() and calibrate() can run it again). Not for app code.
     */
    _frame() {
      profNow = profile && (profEvery <= 1 || stats.frame % profEvery === 0);
      if (profNow) F[T_FRAME] = performance.now();
      const camIX = E.camI[0], camIY = E.camI[1];
      syncSize();
      resolveEnv(env, E, ctx, W, H);
      resetState();
      let draws = 0;
      // frozen light of the scene: (re)built when the layers or the light's shape parameters changed
      let frzRan = false;                                            // this frame carries freeze work: no sky-map view on top (skyStep)
      if (gbuffer.pending === 0) {
        if (freezeDue()) { runFreeze(); frzRan = true; }
        if (castEpoch !== layerEpoch) frzRan = true;                 // (the casters of a NEW scene; an object's solid moving is small)
        if (castEpoch !== layerEpoch || castObjDirty) { castEpoch = layerEpoch; freezeCast(); }   // world-space shadow casters (+ object solids)
      } else { E.frz[2] = 0; frzSig = -1; }
      skyStep(forceFull || benchMode, frzRan);                       // the scene's sky map

      // 1 G-buffer
      passBegin(P_GBUFFER);
      draws += gbuffer.render(E, batch);
      passEnd(P_GBUFFER);

      // 2 scene extract (+ lights)
      for (let i = 0; i < lightCount; i++) {
        const s = lightWorld[i], d = lightBuf[i];
        d.x = s.x - camIX + PAD; d.y = s.y - camIY + PAD; d.intensity = s.intensity; d.radius = s.radius; d.kind = s.kind; d.soft = s.soft; d.aspect = s.aspect; d.gi = s.gi; d.important = s.important; d.name = s.name;
      }
      checkLightsInSolid();
      checkAmbientCeiling();
      checkDither();
      noteKey();
      if (lightList.length > lightCount) lightList.length = lightCount;
      while (lightList.length < lightCount) lightList.push(lightBuf[lightList.length]);
      passBegin(P_EXTRACT);
      // Guard band (cascade tiers of the GI pass only): the layers + Batch are drawn once more
      // into a target that is `g` px larger on every side; the light scene is extracted from
      // that and its centre copied into the BUF-sized ctx.scene every other pass reads.
      const giOn = !!foreign.gi.pass && !foreign.gi.failed && !passOff.has('gi');
      // (the pass says which tiers read the wide scene — 'high' only)
      const g = giOn && quality !== 'low' && (typeof foreign.gi.pass.wantsGuard !== 'function' || foreign.gi.pass.wantsGuard(quality)) ? guard : 0;
      let discs = 0;
      if (g > 0) {
        draws += gbuffer.renderWide(E, batch, g);
        const wt = /** @type {import('./gl.js').Target} */ (gbuffer.wideTarget);
        if (!extractWide || extractWide.target.width !== BW + 2 * g) {
          if (extractWide) extractWide.dispose();
          extractWide = createExtractPass(gl, caps, { width: BW + 2 * g, height: BH + 2 * g });
        }
        draws += extractWide.render(wt.tex[0], wt.tex[1], E, lightBuf, lightCount, g);
        extract.copyFrom(extractWide.target, g);
        discs = extractWide.lightsDrawn;
        ctx.sceneWide = extractWide.texture; ctx.gAlbedoWide = wt.tex[0]; ctx.guard = g;
      } else {
        // 'low': the GI pass blurs the scene's EMISSIVE pixels into a glow pool and evaluates the injected
        // lights analytically, so their discs stay out of the scene there (they would be counted twice)
        const pool = quality === 'low' && giOn && typeof foreign.gi.pass.lowPool === 'function' && foreign.gi.pass.lowPool();
        draws += extract.render(tex.gAlbedo, tex.gAux, E, lightBuf, pool ? 0 : lightCount);
        discs = pool ? lightCount : extract.lightsDrawn;
        ctx.sceneWide = null; ctx.gAlbedoWide = null; ctx.guard = 0;
      }
      passEnd(P_EXTRACT);

      // What fed the light scene, folded into two hashes — geometry (camera, layer scroll, baked
      // pixels, every Batch instance, light positions, gains) and radiance (light colours). The
      // GI pass keeps its distance field while the first repeats and, once the second repeats
      // too, converges and then returns its finished texture without any GPU work (pause, menus).
      let hg = 0x811c9dc5, hr = 0x811c9dc5;
      hg = Math.imul(hg ^ camIX, 16777619); hg = Math.imul(hg ^ camIY, 16777619);
      hg = Math.imul(hg ^ layerEpoch, 16777619); hg = Math.imul(hg ^ g, 16777619);
      hg = Math.imul(hg ^ gbuffer.scrollHash(E.camF), 16777619);
      hg = Math.imul(hg ^ batch.hash(), 16777619);
      sig64[0] = E.gain[0]; sig64[1] = E.gain[1]; sig64[2] = E.lightGain; sig64[3] = lightCount;
      for (let k = 0; k < 8; k++) hg = Math.imul(hg ^ sigU[k], 16777619);
      for (let i = 0; i < lightCount; i++) {
        const d = lightBuf[i];
        sig64[0] = d.x; sig64[1] = d.y; sig64[2] = d.radius; sig64[3] = d.intensity > 0 ? 1 : 0;
        for (let k = 0; k < 8; k++) hg = Math.imul(hg ^ sigU[k], 16777619);
        // what the light injects into the GI (a flash with gi 0 changes nothing here: the cascades stay static)
        const gk = d.intensity * (d.gi ?? 1) * (d.soft ? -1 : 1);
        sig64[0] = d.color[0] * gk; sig64[1] = d.color[1] * gk; sig64[2] = d.color[2] * gk;
        for (let k = 0; k < 6; k++) hr = Math.imul(hr ^ sigU[k], 16777619);
      }
      // (30 bits: prevGeo / prevRad are captured variables, and a full 32-bit hash assigned to one is a heap number)
      hg &= 0x3fffffff; hr &= 0x3fffffff;
      ctx.fieldStatic = !benchMode && hg === prevGeo;
      ctx.sceneStatic = ctx.fieldStatic && hr === prevRad;
      prevGeo = hg; prevRad = hr;
      ctx.sceneEmpty = !benchMode && discs === 0 && !batch.hasEmissive && !gbuffer.emissiveInView(E.camF, g);
      ctx.giFull = forceFull;

      // 3 lighting passes
      ctx.gAlbedo = tex.gAlbedo; ctx.gAux = tex.gAux; ctx.scene = extract.texture;
      ctx.env = env; ctx.time = F[TIME]; ctx.dt = F[TIME] - F[LAST_TIME]; ctx.frame = stats.frame;
      ctx.camera.x = camIX; ctx.camera.y = camIY; ctx.cameraF.x = E.camF[0]; ctx.cameraF.y = E.camF[1];
      ctx.quality = quality;
      passBegin(P_SUN); tex.sun = runForeign(foreign.sun); passEnd(P_SUN);
      ctx.sunTex = tex.sun;
      passBegin(P_GI); tex.gi = runForeign(foreign.gi); passEnd(P_GI);
      ctx.giTex = tex.gi;
      const dirTex = foreign.gi.pass && !foreign.gi.failed ? foreign.gi.pass.directionTex : null;
      tex.giDir = dirTex instanceof WebGLTexture ? dirTex : null;
      // RGBA8 fallback of the GI pass is sqrt-encoded: composite / fx decode rgb·rgb·range
      const giEnc = foreign.gi.pass && !foreign.gi.failed && tex.gi !== black ? foreign.gi.pass.encoding : null;
      tex.giRange = giEnc && giEnc.type === 'sqrt' ? giEnc.range | 0 : 0;
      // shafts: frozen per scene (freezeLight); the per-frame screen-space march only runs where nothing is frozen
      passBegin(P_SHAFTS);
      const frozenOn = E.frz[2] > 0.5 && !!E.frzTex && !passOff.has('shafts');
      // in a scene that CAN be frozen (a far layer exists, float targets) the per-frame march is not a fallback — it
      // re-forms with the camera. Without a frozen texture such a scene gets no shaft light for that frame; only the
      // debug flag (opts.shaftMarch / r.shaftMarch) lets it run.
      const sPass = foreign.shafts.pass;
      const marchOk = shaftMarch || gbuffer.classes.far < 0 || !sPass || !sPass.canFreeze;
      tex.shafts = frozenOn ? /** @type {WebGLTexture} */ (E.frzTex) : marchOk ? runForeign(foreign.shafts) : black;
      /** @type {any} */ (tex).frozen = frozenOn;
      passEnd(P_SHAFTS);
      ctx.shaftsTex = tex.shafts;

      // 4 composite
      passBegin(P_COMPOSITE);
      // materials are read only while a layer carries material bytes or a material row beyond 0 exists
      tex.matOn = gbuffer.hasMat || materialCount() > 1;
      if (tex.matOn) unlitNote(env);
      hdrTex = composite.render(tex, E);
      draws++;
      passEnd(P_COMPOSITE);

      // 5 fx
      passBegin(P_FX);
      /** @type {any} */ (tex).dark = composite.dark;            // lit fx honour the darkness map
      tex.matTab = tex.matOn ? composite.materials : null;       // fx.style({ onMat }) reads the reflect share
      if (fx.flush(composite.target, tex, E) > 0) draws++;
      passEnd(P_FX);

      // 6 bloom
      passBegin(P_BLOOM);
      // ('low' keeps the bloom — it is the tier's only glow around emissive pixels and costs under 0.1 ms;
      //  `lowBloom = false` drops it for A/B)
      bloomTex = quality === 'low' && !lowBloom ? black : runForeign(foreign.bloom, hdrTex);
      passEnd(P_BLOOM);

      // 7 grade + palette snap (or a debug view)
      passBegin(P_LUT);
      const finalTex = renderView(r.debugView, grade.target);
      draws++;
      passEnd(P_LUT);

      // 8 UI layer
      passBegin(P_UI);
      if (ui.flush() > 0) draws++;
      passEnd(P_UI);

      // 9 present
      passBegin(P_PRESENT);
      present.render(finalTex, viewHasUi(r.debugView) ? /** @type {any} */ (ui.target).tex[0] : null, gbuffer.classes,
        gl.drawingBufferWidth, gl.drawingBufferHeight, forcedScale, letterbox, subpixel, shake);
      draws++;
      passEnd(P_PRESENT);
      const gp = foreign.gi.pass;
      stats.giSkipped = gp && !foreign.gi.failed && !passOff.has('gi') && gp.debug ? gp.debug.stats.skipped : 'none';

      if (timer) timer.poll();
      rendered = true;
      stats.frame++;
      stats.drawCalls = draws;
      stats.batchInstances = batch.lastCount; stats.fxInstances = fx.lastCount; stats.uiInstances = ui.lastCount;
      stats.instances = batch.lastCount + fx.lastCount + ui.lastCount;
      stats.lights = lightCount;
      stats.points = composite.pointStats.used; stats.pointCandidates = composite.pointStats.candidates;   // analytic lights
      stats.lightBudget = composite.pointStats;   // { candidates, used, budget, dropped, droppedIdx, overCap } (composite.js)
      stats.gpuBytes = gpuMemory(gl);
      stats.scale = present.layout.scale;
      if (profNow) {
        passMs.gbuffer = PT[P_GBUFFER]; passMs.extract = PT[P_EXTRACT]; passMs.sun = PT[P_SUN]; passMs.gi = PT[P_GI];
        passMs.shafts = PT[P_SHAFTS]; passMs.composite = PT[P_COMPOSITE]; passMs.fx = PT[P_FX]; passMs.bloom = PT[P_BLOOM];
        passMs.lut = PT[P_LUT]; passMs.ui = PT[P_UI]; passMs.present = PT[P_PRESENT];
        passMs.total = performance.now() - F[T_FRAME];
      }
    },

    /**
     * Read back the W×H view of the last frame (pad cropped, integer camera, no sub-pixel
     * shift; UI included for 'final' / 'prelut').
     * @param {string} [view] a debug view name; defaults to renderer.debugView
     * @returns {{ width: number, height: number, data: Uint8Array }} RGBA, top row first
     */
    capture(view) {
      const data = new Uint8Array(W * H * 4);
      if (lost || !rendered) return { width: W, height: H, data };
      const v = view ?? r.debugView;
      resetState();
      const src = v === r.debugView ? grade.texture : renderView(v, grade.scratch);
      if (!capTarget) capTarget = createTarget(gl, { width: W, height: H, attachments: [{}] });
      present.compose(src, viewHasUi(v) ? /** @type {any} */ (ui.target).tex[0] : null, gbuffer.classes, capTarget);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { width: W, height: H, data };
    },

    /**
     * capture() as a PNG data: URL (needs a DOM).
     * @param {string} [view] @param {number} [scale] integer nearest upscale
     */
    captureDataURL(view, scale = 1) {
      // the path of every capture script: the picture must depend on the frame's content only, so the frame is
      // rendered again until its light has converged — once per submitted frame, whatever number of views is
      // captured from it (r.captureSettle = false: raw frame).
      if (r.captureSettle && !settled && !lost && rendered && !gl.isContextLost()) r.settle();
      return captureToDataURL(r.capture(view), scale, cap2d || (cap2d = document.createElement('canvas')));
    },

    /**
     * An EXPLICIT tier: forwarded to the light passes, and AUTO (setAutoQuality) is switched off.
     * @param {'high'|'med'|'low'} q
     */
    setQuality(q) { gov.set(false); applyTier(q); },

    /**
     * AUTO light quality: the renderer keeps choosing the tier from the sustained frame time of the displayed
     * frames — rules in ./governor.js. The default tier is HIGH; AUTO is what an app's "auto quality" setting
     * should switch on.
     * @param {boolean | { floor?: 'low'|'med'|'high', ceil?: 'low'|'med'|'high', slowMs?: number,
     *                     windowFrames?: number, windowMs?: number, downWindows?: number, upAfterMs?: number }} o
     *   false = off (the tier stays where it is); floor (default 'low') /
     *   ceil (default 'high') bound it; slowMs (18.5) = a frame longer than this is slow; a window is
     *   windowFrames (120) frames or windowMs (2000) ms of frame time, whichever comes first
     */
    setAutoQuality(o) {
      if (!o) { gov.set(false); return; }
      gov.set(o, performance.now());
      const i = TIER_ORDER.indexOf(quality);
      // a CPU rasteriser (gl.js caps.software) is not measured: AUTO starts on its floor there — one frame of 'high'
      // takes ~1 s on a software renderer, so no rule that watches frames can be on 'low' within 5 s. The governor
      // stays on (a step up is only ever tried after 20 s of good frames).
      if (caps && caps.software && i > gov.floorIndex) governorTier(TIER_ORDER[gov.floorIndex], 'software');
      else if (i < gov.floorIndex) applyTier(TIER_ORDER[gov.floorIndex]); else if (i > gov.ceilIndex) applyTier(TIER_ORDER[gov.ceilIndex]);
      stats.autoTier = quality;
    },
    /** null while AUTO is off, else its state (tools, options menu): { tier, floor, ceil, slowWindows, probing,
     *  changes, last ('slow' | 'probe' | 'same'), thresholdMs, goodMs, avgMs (mean frame time of the last window) } */
    get autoQuality() { return gov.on ? gov.info(quality) : null; },
    /**
     * The page was hidden or shown again (the app calls this from `visibilitychange`): the gap up to the next
     * frame is not a slow frame. Every other frame is judged, however long it took.
     */
    noteHidden() { gov.hidden(); },
    /** Called when AUTO changes the tier: (tier, 'slow' | 'probe' | 'same') => void. Set by the app (settings, a note). */
    /** @type {null | ((tier: string, why: string) => void)} */ onAutoQuality: null,
    /** captureDataURL() settles the frame first (default). false = capture the raw last frame. */
    captureSettle: true,
    /** debug: allow the per-frame shaft march where the light should be frozen (see _frame; non-rigid) */
    get shaftMarch() { return shaftMarch; },
    set shaftMarch(v) { shaftMarch = !!v; frzSig = -1; },
    /** A/B: false = no bloom on the 'low' tier */
    get lowBloom() { return lowBloom; },
    set lowBloom(v) { lowBloom = !!v; },
    /** true while the FIRST sky map of a scene is still being baked (a few frames after the scene's layers arrive;
     *  until then the GI pass traces the sky from the screen). An app that holds its transition on
     *  `r.lightPending || r.skyPending` never shows the hand-over. */
    get skyPending() { return skyFirst && skyCur < skyN; },
    /** Finish the sky map NOW (tools, stepped transitions). @returns {boolean} true when a map is in use */
    finishSky() {
      if (lost || !gbuffer || gl.isContextLost() || gbuffer.pending > 0) return false;
      resolveEnv(env, E, ctx, W, H);
      skyStep(true);
      return !!ctx.skyMap;
    },
    /** A/B: false = no sky map — the GI pass traces the sky per frame from the screen (not rigid; opts.skyMap) */
    get skyMapEnabled() { return skyOn; },
    set skyMapEnabled(v) { skyOn = !!v; skyEpochSeen = -1; prevGeo = -1; prevRad = -1; settled = false; },
    /** Scroll classes of the uploaded layers for tools: [{ name, z, px, py, x, y, w, h, cls, kind }] far → near
     *  (passes/gbuffer.js scrollClasses; allocates — not for the frame loop) */
    get scrollClasses() { return lost || !gbuffer ? [] : gbuffer.scrollClasses(); },
    /** true while the scene's light freeze is still being built: hold a transition (see runFreeze) */
    get lightPending() {
      // true from the setLayers() of a new scene until its frozen light is complete. Reading it is what keeps the
      // freeze SLICED (freezeLight: nobody watching → the remainder is built in one frame).
      frzWatch = 3; frzWatchEpoch = frzEpoch;
      return frzBusy || (!lost && !!gbuffer && (gbuffer.pending > 0 || frzSettledEpoch !== frzEpoch));
    },
    /**
     * Build what is left of the scene's frozen light NOW, in one call (synchronous transitions of a paused or
     * stepped app, tools). No-op when nothing is pending. @returns {boolean} true when the light is complete
     * Only AFTER the scene's first frame: an app may flush its first play-layer edits (opened doors, tiles objects
     * own) with that frame's draw, and a light frozen before them would be the light of another scene. Before it
     * this returns false and builds nothing.
     */
    finishLight() {
      if (lost || !gbuffer || gl.isContextLost() || gbuffer.pending > 0) return false;
      if (frzFrameEpoch !== frzEpoch) return false;
      resolveEnv(env, E, ctx, W, H);                         // (outside a frame: the G-buffer of the freeze reads E)
      resetState();                                    // … and the last pass of the previous frame left its GL state
      if (frzBusy || freezeDue()) { frzAll = true; try { runFreeze(); } finally { frzAll = false; } resetState(); }
      return !frzBusy;
    },
    /** the tier the light freeze should march at (the current one) */
    get freezeQuality() { return quality; },

    /**
     * Switch a light pass ('sun' | 'gi' | 'shafts' | 'bloom') off or on at run time; an
     * off pass is replaced by its neutral texture. A pass excluded by `nopasses`
     * is created the first time it is switched on.
     * @param {string} name @param {boolean} on @returns {boolean} false for an unknown name
     */
    setPassEnabled(name, on) {
      const p = /** @type {any} */ (foreign)[name];
      if (!p) return false;
      // only a call that CHANGES something invalidates anything (a bench that sets all four passes per
      // configuration must not re-freeze the scene's light every time)
      const wasOn = !!p.pass && !p.failed && !passOff.has(name);
      if (on) {
        passOff.delete(name);
        if (!p.pass && !p.failed && !lost) createForeign(p, true);
      } else passOff.add(name);
      const isOn = !!p.pass && !p.failed && !passOff.has(name);
      if (isOn === wasOn) return true;
      prevGeo = -1; prevRad = -1; settled = false;
      // a freeze attempted while the shafts pass was off left the scene without frozen light and the signature
      // already taken — a real toggle of the pass re-freezes on the next frame
      if (name === 'shafts') { frzSig = -1; E.frz[2] = 0; }
      if (name === 'gi') skyEpochSeen = -1;            // the sky map is baked by the GI pass: build it again
      refreshPassesOff();
      return true;
    },

    /** @param {string} name @returns {boolean} the pass exists, has not failed and is switched on */
    passEnabled(name) {
      const p = /** @type {any} */ (foreign)[name];
      return !!p && !!p.pass && !p.failed && !passOff.has(name);
    },

    /** The live light pass object ('sun' | 'gi' | 'shafts' | 'bloom'), or null. Tools only. @param {string} name */
    passObject(name) {
      const p = /** @type {any} */ (foreign)[name];
      return p && p.pass && !p.failed ? p.pass : null;
    },

    /**
     * GPU cost per light pass in ms. The frame last submitted is rendered again and again:
     * `frames` back-to-back frames per configuration, each run closed by a readPixels of the
     * canvas (the only way to wait for the GPU in WebGL). Configurations — everything on, each
     * lighting pass off in turn, all of them off — are interleaved over `rounds` rounds and the
     * minimum per configuration is kept, so drift and load spikes cancel. Blocks for roughly
     * frames × rounds × 6 × frame time. Pause the app's loop first.
     * @param {{ frames?: number, rounds?: number }} [o]
     * @returns {{ frames: number, rounds: number, quality: string, guard: number, total: number,
     *             base: number, gi: number, sun: number, shafts: number, bloom: number }}
     *   total = whole frame; base = the frame without any lighting pass (G-buffer, extract,
     *   composite, fx, grade, UI, present); the others = total − (frame without that pass)
     */
    bench(o) {
      const frames = Math.max(2, ((o && o.frames) || 40) & ~1), rounds = Math.max(1, (o && o.rounds) || 3);
      const names = ['gi', 'sun', 'shafts', 'bloom'];
      const out = { frames, rounds, quality, guard, total: 0, base: 0, gi: 0, sun: 0, shafts: 0, bloom: 0 };
      if (lost || gl.isContextLost()) return out;
      const was = names.map((n) => passOff.has(n));
      const restore = () => { names.forEach((n, i) => { if (was[i]) passOff.add(n); else passOff.delete(n); }); };
      const best = new Float64Array(names.length + 2).fill(Infinity);
      benchMode = true;
      try {
        for (let k = 0; k < rounds; k++) {
          restore();
          best[0] = Math.min(best[0], timeFrames(frames));
          for (let i = 0; i < names.length; i++) {
            restore(); passOff.add(names[i]);
            best[1 + i] = Math.min(best[1 + i], timeFrames(frames));
          }
          for (const n of names) passOff.add(n);
          best[names.length + 1] = Math.min(best[names.length + 1], timeFrames(frames));
        }
      } finally { restore(); benchMode = false; prevGeo = -1; prevRad = -1; }
      const r3 = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;
      out.total = r3(best[0]); out.base = r3(best[names.length + 1]);
      out.gi = r3(best[0] - best[1]); out.sun = r3(best[0] - best[2]); out.shafts = r3(best[0] - best[3]); out.bloom = r3(best[0] - best[4]);
      return out;
    },

    /**
     * Pick the quality tier for this machine: the highest tier whose frame —
     * `frames` back-to-back frames of the content last submitted, closed by a readPixels — stays
     * under `budgetMs`. Tiers are tried from the top; the first that fits wins; if none does the
     * last one is taken. Call it with a representative frame on screen (a real scene, not a title card)
     * and the loop paused or between two frames.
     * What it reads: the SUSTAINED cost. Per tier one burst is thrown away (the first frames of a
     * tier compile programs, allocate targets and wake the GPU: they read 1.5–2.5× the steady cost), then up to
     * three bursts of `frames` (24) frames are timed `gapMs` (60) apart and the FASTEST counts — other load on
     * the machine only ever adds time. About 0.3 s per tier tried.
     * `auto: true` also starts AUTO (setAutoQuality) bounded by the first and last entry of `tiers`: the pick is
     * then only the starting point and the tier keeps following the real frame time.
     * @param {{ budgetMs?: number, frames?: number, gapMs?: number, tiers?: Array<'high'|'med'|'low'>, apply?: boolean, auto?: boolean }} [o]
     *   apply (default true): switch to the tier found; false restores the current one
     * @returns {Promise<'high'|'med'|'low'>}
     */
    async calibrate(o) {
      const budget = (o && o.budgetMs) || 8, frames = Math.max(2, ((o && o.frames) || 24) & ~1);
      const gapMs = o && o.gapMs != null ? Math.max(0, +o.gapMs || 0) : 60;
      const tiers = (o && o.tiers) || /** @type {Array<'high'|'med'|'low'>} */ (['high', 'med', 'low']);
      const before = quality;
      /** @type {any} */ const res = { budgetMs: budget, pick: before };
      if (lost || gl.isContextLost() || !tiers.length) return before;
      let pick = tiers[tiers.length - 1];
      // a CPU rasteriser is not timed: the last tier offered is the answer at once (the probe frames alone would take
      // many seconds; `res.software` says why no tier has a time)
      const soft = !!(caps && caps.software) && !(o && /** @type {any} */ (o).measure === true);
      if (soft) res.software = true;
      benchMode = true;
      try {
        for (const q of soft ? [] : tiers) {
          applyTier(q);
          // one frame first: a tier that is hopeless here — six budgets for a single frame — is not worth six more
          // frames of it
          r._frame(); syncGPU();
          const p0 = performance.now();
          r._frame(); syncGPU();
          let ms = performance.now() - p0;
          // the warm-up burst doubles as a probe: a tier far over the budget is not worth the full runs
          if (ms < budget * 6) ms = timeFrames(4);
          if (ms < budget * 4) {
            ms = Infinity;
            for (let k = 0; k < 3; k++) {
              ms = Math.min(ms, timeFrames(frames));
              if (ms < budget * 0.6 || lost || gl.isContextLost()) break;        // clearly inside: no need to wait
              benchMode = false;
              await new Promise((ok) => setTimeout(ok, gapMs));                 // let the page (and a load spike) pass
              benchMode = true;
            }
          }
          res[q] = Math.round(ms * 100) / 100;
          if (ms < budget) { pick = q; break; }
          if (lost || gl.isContextLost()) break;
        }
      } finally { benchMode = false; prevGeo = -1; prevRad = -1; }
      res.pick = pick;
      stats.calibration = res;
      const apply = !(o && o.apply === false);
      applyTier(apply ? pick : before);
      if (apply && o && o.auto) r.setAutoQuality({ floor: tiers[tiers.length - 1], ceil: tiers[0] });
      else if (apply) gov.set(false);
      return pick;
    },

    /**
     * Render the frame last submitted `n` more times with every GI cascade updated, after
     * clearing the GI history: the image that follows depends on the frame's content only, not
     * on what was rendered before (capture scripts: `r.settle(); r.capture()`).
     * @param {number} [n] frames (default 8: the light bounce has converged)
     * @param {boolean} [reset] clear the GI history first (default true)
     */
    settle(n = 8, reset = true) {
      if (lost || gl.isContextLost()) return 0;
      if (reset) giReset();
      forceFull = true;
      try { for (let i = 0; i < n; i++) r._frame(); } finally { forceFull = false; }
      settled = n >= 8 && reset;       // captureDataURL() need not settle this frame again
      return n;
    },

    /**
     * GI guard band in px (0 = off): the light scene is rendered that much wider than the
     * buffer on every side, so lights and walls just outside the view light and shadow it.
     * @param {number} px 0..128
     */
    setGuardBand(px) {
      guard = Math.max(0, Math.min(128, px | 0));
      if (guard === 0 && !lost) { gbuffer.freeWide(); if (extractWide) { extractWide.dispose(); extractWide = null; } }
      prevGeo = -1; prevRad = -1;
    },
    get guardBand() { return guard; },

    /**
     * Enable/disable per-pass CPU timing (stats.submitMs). It is sampled: every `every`-th frame (default 16;
     * 1 = every frame, for a tool that reads the timings of one particular frame).
     * @param {boolean} on @param {number} [every]
     */
    setProfile(on, every) { profile = !!on; if (every !== undefined) profEvery = Math.max(1, every | 0); },

    /** Force the present scale (0 = largest integer that fits). */
    setScale(s) { forcedScale = s > 0 ? s : 0; },

    /**
     * Build + upload a palette LUT ahead of time (avoids a hitch on first use).
     * With `{ async: true }` the 64³ LUT is built in slices of `sliceMs` (default 4) between
     * other tasks and uploaded when done: call it as soon as the palette is known — before the
     * scene bake — and the first frame no longer waits for a 35–70 ms build. A frame
     * that needs the palette earlier just finishes the build on the spot.
     * @param {string|ArrayLike<number>} palette registered name or colour array
     * @param {{ async?: boolean, sliceMs?: number }} [o]
     * @returns {void|Promise<void>} a Promise only with `async`
     */
    preloadPalette(palette, o) {
      const upload = () => {
        if (lost) return;
        const gp = grade.resolve(palette);
        if (gp) stats.lutBuildMs = gp.buildMs;
      };
      if (o && o.async) return prebuildPaletteLUT(palette, o).then(upload);
      upload();
    },

    /**
     * Client (CSS px, e.g. mouse event clientX/Y) → view px (0..W, 0..H; may be outside).
     * @returns {{ x: number, y: number }}
     */
    clientToView(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const L = present.layout;
      const sx = rect.width > 0 ? canvas.width / rect.width : 1, sy = rect.height > 0 ? canvas.height / rect.height : 1;
      return { x: ((clientX - rect.left) * sx - L.x) / L.scale, y: ((clientY - rect.top) * sy - L.y) / L.scale };
    },

    /** True while the WebGL context is lost (frames are skipped; resources rebuild on restore). */
    get contextLost() { return lost; },

    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (observer) observer.disconnect();
      if (lost) return;
      for (const k of /** @type {const} */ (['sun', 'gi', 'shafts', 'bloom'])) {
        const p = foreign[k];
        if (p.pass && typeof p.pass.dispose === 'function') { try { p.pass.dispose(); } catch { /* ignore */ } }
      }
      batch.dispose(); fx.dispose(); ui.dispose();
      gbuffer.dispose(); extract.dispose(); composite.dispose(); grade.dispose(); present.dispose();
      if (extractWide) extractWide.dispose();
      if (skyMap) { skyMap.dispose(); skyMap = null; }
      if (timer && typeof timer.dispose === 'function') timer.dispose();
      if (capTarget) capTarget.dispose();
      gl.deleteTexture(white); gl.deleteTexture(black);
    },
  };

  initGL();
  return r;
}

/**
 * Convert a capture ({ width, height, data } RGBA top-row-first) to a PNG data: URL.
 * @param {{ width: number, height: number, data: Uint8Array }} cap
 * @param {number} [scale] integer nearest upscale
 * @param {HTMLCanvasElement} [canvas2d] canvas to reuse
 */
export function captureToDataURL(cap, scale = 1, canvas2d) {
  const c = canvas2d || document.createElement('canvas');
  const s = Math.max(1, Math.round(scale));
  c.width = cap.width; c.height = cap.height;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  g.putImageData(new ImageData(new Uint8ClampedArray(cap.data.buffer, cap.data.byteOffset, cap.data.length), cap.width, cap.height), 0, 0);
  if (s === 1) return c.toDataURL('image/png');
  const big = document.createElement('canvas');
  big.width = cap.width * s; big.height = cap.height * s;
  const bg = /** @type {CanvasRenderingContext2D} */ (big.getContext('2d'));
  bg.imageSmoothingEnabled = false;
  bg.drawImage(c, 0, 0, big.width, big.height);
  return big.toDataURL('image/png');
}
