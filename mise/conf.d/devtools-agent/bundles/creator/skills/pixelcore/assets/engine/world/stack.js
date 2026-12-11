// @ts-check
// world/stack — a LAYER STACK from a few numbers: the depth model, the LayerDefs for bakeScene and the haze of every
// background plane, kept in step with each other.
//
//   const stack = layerStack({ planes: 4, near: 1, haze: { color: 0x9aa4b0, to: 0.7 } });
//   const baked = bakeScene({ layers: stack.layers, stages, ... });          // back → front, z ≥ 0.05 apart
//   const r = createRenderer(gl, { depth: stack.depth, ... });               // the same bands in every shader
//   stack.apply(env);                                                        // env.fog (+ env.ambient.bg1..3)
//   const far = stack.tone('bg4', ROCK[3]);                                  // a bake colour pulled toward that plane's haze
//   env.shafts = { ...env.shafts, ...stack.between('bg2', 'bg3') };          // shaft haze starts behind bg2, full on bg3
//
// planes   a count (named bg1 … bgN, nearest first) or [{ name, depth | z, parallax, haze, color, detail }]:
//          depth 0..1 = just behind the play plane … the last plane before the sky (z .64 … .94).
// haze     ONE step per plane: the share of the haze colour a plane takes (`from` on the nearest, `to` on the farthest,
//          the depth-fog curve f = 1 − e^(−2·density·d²) fitted through both, so any number of planes steps the same
//          way). The renderer's three background slots (bg1, bg2, bg3 = the first, second and every further plane) get
//          their own `fog.layers` entry {density, color} and, with `ambient: {from, to}`, their own `ambient.bg1..3`.
// VALUE FLOOR. A plane with haze share f shows nothing darker than f × the haze colour: its black is LIFTED to that
//          value (StackPlane.floor, sRGB 0..1). Under a bright daylight haze the lift is what washes a scene out — the
//          default shares (24 … 70 %) are a dusk / interior fog. So:
//            haze: 'day' (or { preset: 'day', color })   the shares are fitted to a floor instead: black stays under
//              0.10 on the nearest plane and reaches 0.42 on the farthest (HAZE_DAY), fog.hue / fog.form 0.5 keep the
//              far masses warm and modelled, and the daylight light preset below comes with it (light: false = not);
//            haze.floor: v | { near, far }                the same fit with your own floors; a plane's own `floor`;
//            a WARNING when a plane's floor passes haze.limit ({ near: 0.14, far: 0.5 }, stepped per plane): at once
//              with haze.daylight: true, else when apply(env) meets a bright sky (haze.daylight: false = never).
// light    'day' (or { cookie, shafts, shadows }): the key as a low sun needs it, as an env patch that apply() lays
//          UNDER the env's own sun / shafts fields — depth and cast shadows on, slow CLOUD SHADOW over the play plane
//          (cookie.kind 'cloud': large flat masses that slide by whole px, contrast 0.34 — a key that is seen to
//          move), and shafts strong enough to show, between the nearest plane and the third. Pass your own numbers in
//          the object; cookie: false / shafts: false leave that block alone. THE PLANES BEHIND take the cloud shadow
//          too with light: { cookie: { far: 0.6 } }: it lies in each plane's own px (smaller and slower with depth,
//          squashed by cookie.farAspect on a sea or a plain) and moves in time only, so the background stays rigid.
//          A dapple cookie (kind 'dapple') is held at far 0: it would boil there.
//          EXPLICIT WINS: a field the env already sets (sun.shadowLength, shafts.intensity, cookie.contrast …) is
//          KEPT by apply(), and one warning names every field where the env and the stack differ — so say the number
//          once, in the env or in layerStack({ light }). WHAT CASTS: sun.js shades play-band
//          receivers only, from px nearer than the receiver (depth shadows, ~shadowLength × the z gap long) and from
//          play-band SOLIDS (occ ≥ 128; the cast march, ≤ 192 px toward the light). An object drawn with occ 0 behind
//          the surface it floats over (a hull at PROP over a deck at SURFACE) casts nothing: draw it occ 255, or
//          nearer than what it shades. Planes behind the play plane take baked shade only (paint/surface.js
//          castKeyShade + env.sun.farShadow) and a baked rim (paint/rimbake.js bakeRim).
// Everything here is a constant of the scene (build time): the background stays rigid. The renderer scrolls at most
// MAX_CLS − 1 parallax layers on their own; past that the stack warns (the farthest would move with the play plane).

import { createDepthModel, DEFAULT_BANDS } from '../gfx/depth.js';
import { MAX_CLS } from '../gfx/passes/gbuffer.js';
import { layersFromDepth } from './bake.js';
import { hexToLinear, linearToHex } from '../core/math.js';
import { compressTone } from '../paint/tone.js';

/** least z distance between two layers of a stack (the renderer merges scroll classes closer than 0.045) */
export const STACK_MIN_DZ = 0.05;
/** most background planes a stack holds (z .64 … .94 at STACK_MIN_DZ) */
export const STACK_MAX_PLANES = 7;
const Z_LO = 0.64, Z_HI = 0.94, PIX = 0.03, EPS = 1e-9;
const PLAY_BANDS = ['FRONT', 'HERO', 'ACTOR', 'SURFACE', 'PROP', 'WALL'];
const NEAR_DEFAULT = [{ name: 'fore', z: 0.14, parallax: 1.1 }, { name: 'near', z: 0.06, parallax: 1.25 }];
const r4 = (/** @type {number} */ v) => Math.round(v * 1e4) / 1e4;
/** @param {number | ArrayLike<number>} c 0xRRGGBB or linear [r, g, b] @returns {number[]} linear */
const lin = (c) => (typeof c === 'number' ? hexToLinear(c).map(r4) : [r4(c[0]), r4(c[1]), r4(c[2])]);
const mix3 = (/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number} */ t) =>
  [r4(a[0] + (b[0] - a[0]) * t), r4(a[1] + (b[1] - a[1]) * t), r4(a[2] + (b[2] - a[2]) * t)];
const luma3 = (/** @type {ArrayLike<number>} */ c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** sRGB value 0..1 ↔ linear */
const s2l = (/** @type {number} */ v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const l2s = (/** @type {number} */ v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/** haze 'day': the value floors the shares are fitted to (sRGB 0..1 a black px is lifted to on the nearest / farthest
 *  plane) and the fog fields that keep far masses warm and modelled under a bright haze */
export const HAZE_DAY = Object.freeze({ floor: Object.freeze({ near: 0.1, far: 0.42 }), hue: 0.5, form: 0.5, keepShade: 0.5 });
/** past these floors (nearest … farthest plane, stepped per plane) a daylight stack warns: the darks are gone */
export const HAZE_DARK_LIMIT = Object.freeze({ near: 0.14, far: 0.5 });
/** a sky this bright (mean linear luma of sky.top / sky.bottom × sky.gain) makes apply(env) check the floors */
export const DAYLIGHT_SKY = 0.18;
/** light 'day': shadows on, slow cloud shadow sliding over the play plane (cookie.far > 0: over the planes behind too,
 *  in their own px), shafts that show (zNear / zFar are set per stack), and baked far shade that shafts and sun pools
 *  do not undo (farShadowAir; read only with env.sun.farShadow) */
export const LIGHT_DAY = Object.freeze({
  sun: Object.freeze({ shadowStrength: 1, shadowLength: 120, farShadowAir: 0.35, cast: Object.freeze({ enabled: true, dist: 160 }),
    cookie: Object.freeze({ kind: 'cloud', contrast: 0.34, scale: 240, coverage: 0.6, softness: 0.5, speed: 6, wind: Object.freeze([1, 0.2]), fps: 6, far: 0, aspect: 1.5, farAspect: 3 }) }),
  shafts: Object.freeze({ enabled: true, intensity: 0.6, levels: 3, sky: 0.15, streak: Object.freeze({ contrast: 0.3 }) }),
});

/**
 * @typedef {{ name?: string, depth?: number, z?: number, parallax?: number, haze?: number, floor?: number,
 *   color?: number | ArrayLike<number>, detail?: number }} PlaneDef
 *   depth 0..1 (or z itself) · parallax (default from z: .75 at .68 … .25 at .92, in 1/16 steps) · haze 0..1 and
 *   color: this plane's own haze share / colour (needs one of the first three slots to itself) · floor: its VALUE
 *   FLOOR instead of a share — the sRGB value 0..1 its black may be lifted to (share = floor / its haze colour; needs
 *   its own slot too; `haze` wins when both are given) · detail 0..1 hint
 * @typedef {{ name: string, band: string, z: number, parallax: number, haze: number, color: number[], hex: number,
 *   slot: 'bg1'|'bg2'|'bg3', detail: number, floor: number }} StackPlane
 *   color = linear haze colour at this plane, hex = the same as 0xRRGGBB · detail: how much baked detail the plane
 *   keeps (1 nearest … 0.4 farthest: scale mark counts and contrast by it; softness behind the play plane is baked) ·
 *   floor = the sRGB value 0..1 a black px of this plane ends at under its haze (nothing on it shows darker)
 * @typedef {{ preset?: 'day', color?: number | ArrayLike<number>, near?: number | ArrayLike<number>, from?: number,
 *   to?: number, floor?: number | { near?: number, far?: number }, limit?: number | false | { near?: number, far?: number },
 *   daylight?: boolean, keepShade?: number }} HazeDef
 * @typedef {{ cookie?: Record<string, any> | false, shafts?: Record<string, any> | false, shadows?: Record<string, any> | false }} LightDef
 *   cookie → env.sun.cookie · shafts → env.shafts · shadows → env.sun (shadowStrength, shadowLength, cast …); each is
 *   laid over LIGHT_DAY's block, false = that block is not set
 * @typedef {Object} LayerStack
 * @property {import('./bake.js').LayerDef[]} layers   back → front, for bakeScene
 * @property {import('../gfx/depth.js').DepthModel} depth   pass to createRenderer({ depth }) and the bake
 * @property {{ fog?: Record<string, any>, ambient?: Record<string, number[]>, sun?: Record<string, any>, shafts?: Record<string, any> }} env
 *   LightEnv patch (see apply); sun / shafts only with `light`
 * @property {StackPlane[]} planes                     background planes, nearest first
 * @property {string[]} warnings
 * @property {(name: string, color: number, strength?: number) => number} tone
 * @property {(a: string, b: string) => { zNear: number, zFar: number }} between
 * @property {<E extends Record<string, any>>(env: E) => E} apply
 */

/**
 * Build a layer stack.
 * @param {Object} [o]
 * @param {number | PlaneDef[]} [o.planes]  background planes, nearest first (default 3)
 * @param {string} [o.play]                 band of the play layer (default 'SURFACE'; gets `finish: true`)
 * @param {number | Array<{ name: string, z: number, parallax: number }>} [o.near]  foreground planes: 0, 1 ('fore'),
 *   2 ('fore', 'near') or your own (z < 0.25, parallax > 1). Default 1.
 * @param {boolean | { parallax?: number }} [o.sky]  true = a 'sky' layer at z 1 (parallax 0.05). Default false.
 * @param {HazeDef | 'day'} [o.haze]
 *   color: the haze at the far end (0xRRGGBB or linear rgb; default mid grey) · near: its colour at the play plane
 *   (default color × 0.4) · to: share on the farthest plane (0.7) · from: share on the nearest (to × 0.34) ·
 *   floor: fit `from` / `to` to value floors instead (sRGB 0..1 a black px is lifted to on the nearest / farthest
 *   plane; a given from / to wins) · preset 'day' (or the string): floor { near: 0.10, far: 0.42 }, fog.hue / fog.form
 *   0.5 and light 'day' · limit: the floors past which a daylight stack warns ({ near: 0.14, far: 0.5 }; false = never)
 *   · daylight: true = check the floors now, false = never (default: apply(env) checks when the env's sky is bright)
 *   · keepShade 0..1 → env.fog.keepShade: the share of the haze taken off px in BAKED KEY SHADE (occ byte on a plane
 *   behind, read with env.sun.farShadow: paintKeyShade a door void, castKeyShade an underside) so a far plane keeps its
 *   deep tones under the haze; 0.5 with the 'day' preset, else unset
 * @param {'day' | boolean | LightDef} [o.light]  the daylight key as an env patch (see the header): 'day' / true =
 *   LIGHT_DAY, an object = your numbers over it, false = none. Default: 'day' with haze 'day', else none
 * @param {Record<string, any> | false} [o.fog]  more env.fog fields (hue, form, heightFalloff …), or false = no fog
 *   block (the haze is then only what tone() bakes)
 * @param {{ from: ArrayLike<number>, to: ArrayLike<number> }} [o.ambient]  linear fill of the nearest / farthest
 *   plane → env.ambient.bg1..3 (omit to keep the env's own near → far ramp)
 * @param {boolean} [o.quiet]               no console.warn (warnings are still returned)
 * @returns {LayerStack}
 */
export function layerStack(o = {}) {
  const src = typeof o.planes === 'number' || o.planes == null
    ? Array.from({ length: /** @type {number} */ (o.planes ?? 3) }, () => /** @type {PlaneDef} */ ({})) : o.planes;
  const n = src.length;
  if (n < 1 || n > STACK_MAX_PLANES) throw new Error(`layerStack: 1 to ${STACK_MAX_PLANES} background planes (got ${n})`);
  const lo = n <= 5 ? 0.68 : n === 6 ? 0.66 : Z_LO, hi = n <= 6 ? 0.92 : Z_HI;
  /** @type {string[]} */ const warnings = [];
  /** @type {Map<StackPlane, number>} a plane's own value floor, where asked */ const floorAsk = new Map();
  /** @type {StackPlane[]} */
  const planes = src.map((p, i) => {
    const z = r4(typeof p.z === 'number' ? p.z : typeof p.depth === 'number' ? Z_LO + (Z_HI - Z_LO) * p.depth
      : n === 1 ? 0.8 : lo + ((hi - lo) * i) / (n - 1));
    const name = String(p.name ?? `bg${i + 1}`);
    if (!(z >= Z_LO - EPS && z <= Z_HI + EPS)) throw new Error(`layerStack: plane "${name}" z ${z} is outside ${Z_LO} … ${Z_HI}`);
    /** @type {StackPlane} */
    const pl = { name: name.toLowerCase(), band: name.toUpperCase(), z, parallax: p.parallax ?? NaN, haze: p.haze ?? NaN,
      color: p.color != null ? lin(p.color) : [], hex: 0, slot: 'bg1', detail: p.detail ?? NaN, floor: 0 };
    if (typeof p.floor === 'number') floorAsk.set(pl, p.floor);
    return pl;
  }).sort((a, b) => a.z - b.z);
  for (let i = 0; i < n; i++) {
    const p = planes[i], prev = planes[i - 1];
    if (prev && p.z - prev.z < STACK_MIN_DZ - EPS) throw new Error(`layerStack: planes "${prev.name}" (z ${prev.z}) and "${p.name}" (z ${p.z}) are closer than ${STACK_MIN_DZ}`);
    if (Number.isNaN(p.parallax)) {
      p.parallax = Math.min(15, Math.max(1, Math.round((0.75 - (p.z - 0.68) * (0.5 / 0.24)) * 16))) / 16;
      if (prev && p.parallax >= prev.parallax) p.parallax = Math.max(1 / 32, prev.parallax - 1 / 16);
    }
    if (!(p.parallax > 0 && p.parallax < 1)) throw new Error(`layerStack: plane "${p.name}" parallax must be in (0, 1)`);
    p.slot = i === 0 ? 'bg1' : i === 1 ? 'bg2' : 'bg3';
    if (Number.isNaN(p.detail)) p.detail = r4(1 - 0.6 * (n > 1 ? i / (n - 1) : 0.5));
  }
  const near = typeof o.near === 'number' || o.near == null ? NEAR_DEFAULT.slice(0, Math.max(0, Math.min(2, o.near ?? 1))) : o.near;
  const play = String(o.play ?? 'SURFACE').toUpperCase();
  if (!PLAY_BANDS.includes(play)) throw new Error(`layerStack: play must be one of ${PLAY_BANDS.join(', ')}`);

  // ---- depth model + layer defs
  /** @type {Record<string, import('../gfx/depth.js').BandDef>} */ const bands = {};
  for (const k of PLAY_BANDS) bands[k] = DEFAULT_BANDS[k];
  const add = (/** @type {string} */ name, /** @type {number} */ z, /** @type {number} */ parallax) => {
    const k = name.toUpperCase();
    if (k in bands || k === 'SKY') throw new Error(`layerStack: layer name "${name}" is taken`);
    bands[k] = { z, parallax };
    return k;
  };
  /** @type {string[]} */ const names = [];
  for (const f of near) {
    if (!(f.z > 0 && f.z < DEFAULT_BANDS.FRONT.z - STACK_MIN_DZ + EPS && f.parallax > 1)) throw new Error(`layerStack: near plane "${f.name}" needs z < 0.25 and parallax > 1`);
    names.push(add(f.name, f.z, f.parallax));
  }
  for (const p of planes) names.push(add(p.name, p.z, p.parallax));
  names.push(play);
  bands.SKY = { z: 1, parallax: (typeof o.sky === 'object' && o.sky.parallax) || DEFAULT_BANDS.SKY.parallax };
  if (o.sky) names.push('SKY');
  const depth = createDepthModel(bands);
  const layers = layersFromDepth(depth, names, { play });
  for (let i = 1; i < layers.length; i++) {
    if (layers[i - 1].z - layers[i].z < STACK_MIN_DZ - EPS) throw new Error(`layerStack: layers "${layers[i - 1].name}" and "${layers[i].name}" are closer than ${STACK_MIN_DZ} in z`);
  }
  // scroll classes (gfx/passes/gbuffer.js buildClasses): the play plane's + one per parallax layer; a stack always has
  // a background plane, so the sky needs no class of its own
  const moving = layers.length - 1;
  if (1 + moving > MAX_CLS) warnings.push(`layerStack: ${moving} parallax layers, the renderer scrolls ${MAX_CLS - 1} on their own (MAX_CLS ${MAX_CLS}): the farthest will move with the play plane`);

  // ---- haze: the depth-fog curve through (nearest plane, from) and (farthest plane, to)
  /** @type {HazeDef} */ const hz = typeof o.haze === 'string' ? { preset: /** @type {'day'} */ (o.haze) } : o.haze || {};
  if (hz.preset != null && hz.preset !== 'day') throw new Error(`layerStack: haze preset "${hz.preset}" (known: 'day')`);
  const day = hz.preset === 'day';
  for (const k of /** @type {const} */ (['color', 'near'])) {
    const v = hz[k];
    if (typeof v === 'number' && !Number.isInteger(v)) warnings.push(`layerStack: haze.${k} is a COLOUR (0xRRGGBB or linear [r, g, b]); ${v} reads as black. Shares are haze.from / haze.to`);
  }
  const far = lin(hz.color ?? [0.52, 0.52, 0.52]);
  const nearCol = hz.near != null ? lin(hz.near) : mix3([0, 0, 0], far, 0.4);
  const z0 = planes[0].z, z1 = planes[n - 1].z;
  const startOf = (/** @type {number} */ from, /** @type {number} */ to) => {
    let st = 0.46;
    if (n > 1 && from < to) {
      const r = Math.sqrt(Math.log(1 - from) / Math.log(1 - to));
      st = Math.min(z0 - 0.02, Math.max(0, (z0 - r * z1) / (1 - r)));
    }
    return r4(st);
  };
  const dAt = (/** @type {number} */ z, /** @type {number} */ st) => Math.min(1, Math.max(0, (z - st) / (1 - st)));
  /** the haze share that lifts black to the sRGB value v under a haze colour of linear luma l */
  const shareOf = (/** @type {number} */ v, /** @type {number} */ l) => Math.min(0.97, Math.max(0.005, s2l(Math.min(1, Math.max(0, v))) / Math.max(l, 1e-4)));
  const flIn = hz.floor ?? (day ? HAZE_DAY.floor : null);
  const fl = flIn == null ? null : typeof flIn === 'number' ? { near: flIn, far: flIn }
    : { near: flIn.near ?? HAZE_DAY.floor.near, far: flIn.far ?? HAZE_DAY.floor.far };
  let to = Math.min(0.97, Math.max(0.01, hz.to ?? 0.7)), from = Math.min(to, Math.max(0.005, hz.from ?? to * 0.34));
  if (fl) {
    // the shares that put black on the floors; the planes' own haze colours depend on the curve, so fit a few times
    let l0 = luma3(far), l1 = l0;
    for (let k = 0; k < 4; k++) {
      if (hz.to == null) to = Math.max(0.01, shareOf(fl.far, l1));
      if (hz.from == null) from = Math.min(to, shareOf(n > 1 ? fl.near : fl.far, l0));
      const st = startOf(from, to);
      l0 = luma3(mix3(nearCol, far, dAt(z0, st))); l1 = luma3(mix3(nearCol, far, dAt(z1, st)));
    }
  }
  const start = startOf(from, to);
  const dOf = (/** @type {number} */ z) => dAt(z, start);
  const density = r4(-Math.log(1 - to) / (2 * dOf(z1) * dOf(z1)));
  const kOf = (/** @type {number} */ h, /** @type {number} */ z) => r4(-Math.log(1 - h) / (2 * dOf(z) * dOf(z)));
  /** @type {Record<string, { density: number, color: number[] }>} */ const fogLayers = {};
  for (let i = 0; i < n; i++) {
    const p = planes[i], d = dOf(p.z), own = i < 2 || n === 3;
    let ownFloor = floorAsk.get(p) ?? NaN;
    const asked = !Number.isNaN(p.haze) || p.color.length > 0 || !Number.isNaN(ownFloor);
    if (asked && !own) {
      warnings.push(`layerStack: plane "${p.name}" shares the bg3 haze slot with the planes behind bg2: its own haze / color is ignored`);
      p.haze = NaN; p.color = []; ownFloor = NaN;
    }
    if (!p.color.length) p.color = mix3(nearCol, far, d);
    p.haze = r4(!Number.isNaN(p.haze) ? Math.min(0.97, Math.max(0, p.haze))
      : !Number.isNaN(ownFloor) ? shareOf(ownFloor, luma3(p.color)) : 1 - Math.exp(-2 * density * d * d));
    p.hex = linearToHex(p.color);
    p.floor = r4(l2s(p.haze * luma3(p.color)));
    if (own) fogLayers[p.slot] = { density: kOf(p.haze, p.z), color: p.color };
  }
  /** @type {LayerStack['env']} */ const env = {};
  const keepShade = typeof hz.keepShade === 'number' ? Math.min(1, Math.max(0, hz.keepShade)) : day ? HAZE_DAY.keepShade : null;
  if (o.fog !== false) env.fog = { ...(day ? { hue: HAZE_DAY.hue, form: HAZE_DAY.form } : {}), ...(keepShade != null ? { keepShade } : {}), ...(o.fog || {}), density, start, near: nearCol, far, layers: fogLayers };
  if (o.ambient) {
    const a = lin(o.ambient.from), b = lin(o.ambient.to), t = (/** @type {number} */ i) => (n > 1 ? i / (n - 1) : 1);
    env.ambient = { bg1: mix3(a, b, t(0)) };
    if (n > 1) env.ambient.bg2 = mix3(a, b, t(1));
    if (n > 2) env.ambient.bg3 = mix3(a, b, (t(2) + 1) / 2);   // every plane past the second shares this slot
  }

  /** @param {string} name layer name → [nearest pixel z, farthest pixel z] of its band */
  const edge = (name) => {
    const k = String(name).toUpperCase(), z = depth.Z[k];
    if (typeof z !== 'number') throw new Error(`layerStack: no layer "${name}"`);
    return PLAY_BANDS.includes(k) ? [depth.playMin, depth.behind] : [z - PIX, Math.min(1, z + PIX)];
  };
  /** @param {string} a @param {string} b */
  const between = (a, b) => {
    const ea = edge(a), eb = edge(b), nearE = ea[1] <= eb[1] ? ea : eb, farE = nearE === ea ? eb : ea;
    // planes closer than 0.07 overlap in pixel z (± 0.03 round the nominal): then a 0.01 step at the midpoint
    const mid = (nearE[1] + farE[0]) / 2, wide = farE[0] - nearE[1] >= 0.01;
    return { zNear: r4(wide ? nearE[1] : mid - 0.005), zFar: r4(wide ? farE[0] : mid + 0.005) };
  };

  // ---- light: the daylight key (shadows, a drifting cookie on the play plane, shafts that show)
  const lightIn = o.light ?? (day ? 'day' : false);
  if (typeof lightIn === 'string' && lightIn !== 'day') throw new Error(`layerStack: light preset "${lightIn}" (known: 'day')`);
  if (lightIn) {
    /** @type {LightDef} */ const lt = typeof lightIn === 'object' ? lightIn : {};
    /** @type {Record<string, any>} */ const sun = {};
    if (lt.shadows !== false) {
      const sh = /** @type {Record<string, any>} */ ({ ...LIGHT_DAY.sun, ...(lt.shadows || {}) });
      for (const k in sh) if (k !== 'cookie' && k !== 'cast') sun[k] = sh[k];
      sun.cast = { ...LIGHT_DAY.sun.cast, ...((lt.shadows && lt.shadows.cast) || {}) };
    }
    if (lt.cookie !== false) {
      sun.cookie = { ...LIGHT_DAY.sun.cookie, ...(lt.cookie || {}) };
      sun.cookie.wind = [sun.cookie.wind[0], sun.cookie.wind[1]];
      if (sun.cookie.far > 0 && sun.cookie.kind !== 'cloud') {
        warnings.push(`layerStack: light.cookie.far ${sun.cookie.far} with a dapple cookie would boil over the planes behind the play plane (not rigid): held at 0. kind: 'cloud' lies in each plane's own px and may`);
        sun.cookie.far = 0;
      }
    }
    if (Object.keys(sun).length) env.sun = sun;
    if (lt.shafts !== false) {
      const sf = { ...LIGHT_DAY.shafts, ...(lt.shafts || {}) };
      sf.streak = { ...LIGHT_DAY.shafts.streak, ...((lt.shafts && lt.shafts.streak) || {}) };
      // the volume starts behind the nearest plane and is full on the third (the only plane: from the play plane)
      const bt = n > 1 ? between(planes[0].name, planes[Math.min(2, n - 1)].name) : between(play, planes[0].name);
      if (sf.zNear == null) sf.zNear = bt.zNear;
      if (sf.zFar == null) sf.zFar = bt.zFar;
      env.shafts = sf;
    }
  }

  // ---- the dark end: a plane's floor past its limit = no darks left on it under a daylight haze
  const limIn = hz.limit, lim = limIn === false ? null : typeof limIn === 'number' ? { near: limIn, far: limIn }
    : { near: (limIn && limIn.near) ?? HAZE_DARK_LIMIT.near, far: (limIn && limIn.far) ?? HAZE_DARK_LIMIT.far };
  let floorChecked = false;
  /** @param {string} why @returns {string} the warning, or '' */
  const floorCheck = (why) => {
    if (floorChecked || !lim || o.fog === false) return '';
    floorChecked = true;
    /** @type {string[]} */ const over = [];
    for (let i = 0; i < n; i++) {
      const p = planes[i], li = n > 1 ? lim.near + ((lim.far - lim.near) * i) / (n - 1) : lim.far;
      if (p.floor > li + 0.005) over.push(`${p.name} ${p.floor.toFixed(2)} (limit ${li.toFixed(2)}, haze ${Math.round(p.haze * 100)} %)`);
    }
    if (!over.length) return '';
    const w = `layerStack: ${why}: the haze lifts black to ${over.join(', ')} (sRGB 0..1). Nothing on those planes shows darker, so the picture loses its dark end and reads washed out. ` +
      `Fit the shares to a floor (haze: { preset: 'day', color } or haze.floor: { near, far }), lower haze.from / haze.to, give a plane its own floor, or darken haze.near; haze.limit / haze.daylight: false silence this`;
    warnings.push(w);
    return w;
  };
  if (hz.daylight === true || (day && hz.daylight !== false)) floorCheck('daylight haze');
  if (!o.quiet) for (const w of warnings) console.warn(w);

  return {
    layers, depth, env, planes, warnings,
    /**
     * A bake colour pulled toward the plane's haze: compressTone(color, the plane's haze colour, its share × strength).
     * The renderer's fog adds on top (the two add up), so the default bakes half. Layers that are not background
     * planes return the colour unchanged. Build time only.
     */
    tone(name, color, strength = 0.5) {
      const p = planes.find((q) => q.name === String(name).toLowerCase());
      if (!p) { edge(name); return color; }
      return compressTone(color, p.hex, Math.min(1, p.haze * strength));
    },
    /**
     * env.shafts { zNear, zFar } for a shaft volume BETWEEN two layers: the nearer one's pixels get none of the haze,
     * the farther one's all of it (the composite adds shafts × smoothstep(zNear, zFar, z)). Either order. A play-band
     * layer counts up to depth.behind.
     */
    between,
    /**
     * Merge the patch into a LightEnv. The haze is the stack's (its fog / ambient fields win; the env's others are
     * kept). With `light` the stack's sun / shafts fields are DEFAULTS laid UNDER the env's own (sun.cookie, sun.cast
     * and shafts.streak field by field): a field the env sets explicitly is kept, and where the two differ ONE warning
     * names every such field with both values (returned in `warnings`, on the console unless quiet) — the stack never
     * silently replaces a number you wrote. To take the stack's value, drop the field from the env; to change the
     * stack's, pass it to layerStack({ light: { shadows, cookie, shafts } }).
     * A bright sky in the env (DAYLIGHT_SKY) makes it check the planes' value floors once (see the header).
     */
    apply(target) {
      const t = /** @type {any} */ (target);
      if (env.fog) t.fog = { ...(t.fog || {}), ...env.fog };
      if (env.ambient) t.ambient = { ...(t.ambient || {}), ...env.ambient };
      /** @type {string[]} */ const kept = [];
      const show = (/** @type {any} */ v) => (typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v));
      /** the stack's block under the env's own: explicit fields win, differing ones are named
       *  @param {Record<string, any>} mine @param {any} own @param {string} path @param {string[]} [nested] */
      const under = (mine, own, path, nested = []) => {
        const src = own && typeof own === 'object' ? own : {};
        /** @type {Record<string, any>} */ const out = { ...mine, ...src };
        for (const k in mine) {
          if (nested.includes(k)) { out[k] = mine[k] && typeof mine[k] === 'object' ? under(mine[k], src[k], `${path}.${k}`) : src[k] ?? mine[k]; continue; }
          if (src[k] !== undefined && show(src[k]) !== show(mine[k])) kept.push(`${path}.${k} ${show(src[k])} (stack: ${show(mine[k])})`);
        }
        return out;
      };
      if (env.sun) t.sun = under(env.sun, t.sun, 'sun', ['cookie', 'cast']);
      if (env.shafts) t.shafts = under(env.shafts, t.shafts, 'shafts', ['streak']);
      if (kept.length) {
        const w = `layerStack.apply: the env's own values are kept where it sets them: ${kept.join(', ')}. The stack's light preset does not replace an explicit field; drop it from the env to take the stack's, or pass it to layerStack({ light }) to say it once`;
        if (!warnings.includes(w)) {                               // apply() runs again on every env change: said once
          warnings.push(w);
          if (!o.quiet) console.warn(w);
        }
      }
      const sky = t.sky;
      if (hz.daylight !== false && sky && sky.top && sky.bottom && sky.top.length >= 3 && sky.bottom.length >= 3) {
        const sl = 0.5 * (luma3(sky.top) + luma3(sky.bottom)) * (typeof sky.gain === 'number' ? sky.gain : 1);
        if (sl >= DAYLIGHT_SKY) {
          const w = floorCheck(`a daylight env (sky luma ${sl.toFixed(2)})`);
          if (w && !o.quiet) console.warn(w);
        }
      }
      return target;
    },
  };
}
