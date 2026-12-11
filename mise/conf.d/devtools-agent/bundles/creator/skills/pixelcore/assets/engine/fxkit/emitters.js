// @ts-check
// fxkit/emitters — particle presets and three simulated effects built on them: weather, a pour and a jet.
//
//   const EM = defineEmitters(ps, { dust: {}, sparks: { colors: HOT }, mist: { preset: 'steam', rate: 4 } });
//   ps.burst(EM.sparks, x, y);                                  // ids by YOUR names; defined once per particle system
//   const rain = life.add(createWeather(ps, { kind: 'rain', density: 0.6, collider: col, water: sea }));
//   const fall = life.add(createPour({ x: 512, y: 96, width: 5, colors: SEA, water: sea }));      fall.flow(0.5)
//   const vent = life.add(createJet({ x: 300, y: 240, dir: -90, len: 60, idle: 2, tell: 0.5, active: 1.2, preset: 'steam' }));
//
// PRESETS are plain ParticleDesc objects in neutral greys: pass `colors` (a ramp from your palette, over the
// particle's life) and any other field to override. Emissive ones are tiny (the bloom does the glow: no glow disc in
// the air), blend 'add'; the ones that land (`sparks`, `drip`, `rain`, `snow`) report their contacts in ps.hits.
// WEATHER is a set of SHEETS at depths: every drop has a place on its sheet and a closed-form path (x0 + v t, a sway,
// a wind drift per sheet), drawn where wrapSpan puts it at the sheet's parallax, as fx AIR (fx.skipAir drops it for a rigid
// check) at the sheet's z, so nearer layers hide the far sheets. It takes no particles from the pool. The play sheet
// (parallax 1) collides: a drop that meets the collider, the water or an actor is gone until it wraps, with a
// `splash` burst on solids and bodies (rain by default) and a ripple (water.splash, no burst) on a water surface.
// COVER: whenever a play-sheet drop wraps round the view on either axis (that is: on the first tick, at the top of
// every fall, when the camera carries it to the other edge, and for every drop a camera jump moves) the column above
// it is tested against the collider, up to 96 px over the view; a drop with a solid above it (or inside one) is gone
// for that fall, for every kind, and a drop that was gone falls on when the camera carries it into open air. So
// nothing falls under a roof or in a room with a closed ceiling, and a cut back outdoors shows the weather at once.
// weather.refresh() tests every drop again on the next tick (a room change that keeps the camera).
// POUR is a falling column that carries light: a closed-form streaked column from the spout to where it lands, loose
// drops and spray from the pool (types with report: true), ripples on a water surface, and two 'spark' lights (one
// rides the head down, then rests in the column; one at the landing). Light level moves in eighths only.
// JET is a vent on a clock (idle, tell, active): closed-form puffs along `dir`, a wind puff when it fires, and a
// push for the bodies in it (kit.pushed, kit.force; pushAt(box) for one actor).
// PUFFS (createPuffs, and createJet with the smoke or steam preset, or `puff: true`) are STEPPED PIXEL PUFFS: smoke
// and steam as opaque blobs of whole-px rects. No alpha, no discs, no dots. A column is ONE CONNECTED, TAPERING MASS
// at every frame size: the kit takes as many puffs as keep each one overlapping the next, they leave the source
// small, grow in 2–4 size steps, shrink again toward the tip and only there break into two smaller blobs and loose
// blocks; the whole column is shaded as one body (a shade-toned silhouette, the body moved toward the light, lit
// caps on its widest part), not as a string of lit balls. A `rate` under what keeps the column connected is raised
// to it; puffs that are MEANT to come apart (a chuffing stack, a signal) are asked for with `apart: true`, and then
// each is a small lumpy cloud (three lobes, the underside in shade), never a shaded ball. They are drawn with
// the BATCH into the G-buffer (kit.draw), so the engine lights them where they are, the palette snap keeps them
// flat, and on a background plane (`plane`) they scroll with that layer to the px and take its haze: rigid.
// Soft alpha points (createJet with flame, spray or air; smoke or steam only with `puff: false`) are for what glows
// or sprays: under a palette snap a soft point below about 0.35 alpha lands on the colour behind it and is gone.
// Loops (ctx.v[CLOOP] > 0): everything here is closed-form: speeds and clocks snap to the loop, nothing collides,
// no particles are spawned. A weather drop travels a whole number of spans per loop along the way it falls, never
// zero: in a short loop slow kinds (snow, ash, petals) fall faster than their preset, they do not hang.
// Every drawFx here sets a full fx style and leaves the style fully reset. `splash` (weather, water) takes the same
// forms: false | true | a name in createLife({ emit }) or an emitter preset | a particle type id.
// No allocation in update / draw; integers to the batch; seeded: no unseeded randomness.

import { makeRng } from '../core/rng.js';
import { scaleOf, scaleTable, frameScale, REF_AREA, REF_SIDE } from '../core/scale.js';
import { snapPeriod } from '../core/period.js';
import { FX_POINT_STRIDE } from '../phys/particles.js';
import { makeStyle } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';
import { instSeed, onPlane, CT, CDT, CCAMX, CCAMY, CLOOP, DSTRIDE, D_BODY } from '../live/core.js';

/** @typedef {import('../phys/particles.js').ParticleDesc} ParticleDesc
 * @typedef {import('../live/core.js').LiveCtx} LiveCtx @typedef {import('../live/core.js').Collider} Collider
 * @typedef {import('../live/core.js').LiveKit} LiveKit */

const HI = [0xffffff, 0xd8d8d8, 0x9a9a9a], MID = [0xb0b0b0, 0x707070], PALE = [0xe8e8e8, 0xc0c0c0];
const TAU = Math.PI * 2, DEG = Math.PI / 180;

/** @type {Readonly<Record<string, Readonly<ParticleDesc>>>} */
export const EMITTER_PRESETS = Object.freeze({
  smoke: { rate: 10, angle: -90, spread: 25, speed: [14, 30], life: [0.8, 1.6], gravity: -12, drag: 0.8, wind: 2.5, size: [2, 5], colors: [0x8c8c8c, 0x6a6a6a], alpha: [0, 0.45, 0.25, 0] },
  steam: { rate: 8, angle: -90, spread: 30, speed: [10, 24], life: [0.6, 1.2], gravity: -18, drag: 1.2, wind: 2, size: [2, 4], colors: PALE, alpha: [0, 0.35, 0.15, 0] },
  fire: { rate: 26, angle: -90, spread: 30, speed: [16, 40], life: [0.25, 0.55], gravity: -40, drag: 1.5, wind: 0.8, size: [2.4, 1], colors: HI, alpha: [1, 0.9, 0], emissive: [1, 0.5], blend: 'add', area: [4, 2] },
  embers: { rate: 5, angle: -90, spread: 50, speed: [10, 34], life: [1, 2.2], gravity: -14, drag: 0.6, wind: 1.6, wander: 26, size: [1.4, 1], colors: HI, alpha: [1, 0.9, 0], emissive: [1, 0.3], blend: 'add', dieInWater: true },
  sparks: { burst: 6, angle: -90, spread: 120, speed: [60, 160], life: [0.25, 0.6], gravity: 420, drag: 1, size: [1.4, 1], colors: HI, alpha: [1, 0.9, 0.2], emissive: [1, 0.4], blend: 'add', collide: 'bounce', bounce: 0.45, friction: 0.3, dieInWater: true, report: true },
  rain: { rate: 120, angle: 98, spread: 3, speed: [280, 330], life: [1.2, 1.5], size: [1, 1], colors: [0xc8c8c8], alpha: [0.5, 0.5], collide: 'die', dieInWater: true, report: true, area: [700, 8] },
  snow: { rate: 14, angle: 90, spread: 30, speed: [18, 34], life: [9, 13], wind: 1.2, wander: 18, size: [2, 2], colors: PALE, alpha: [0, 0.9, 0.9, 0.9], collide: 'die', dieInWater: true, report: true, area: [700, 8] },
  leaves: { rate: 2, angle: 100, spread: 50, speed: [14, 30], life: [6, 10], gravity: 10, drag: 0.6, wind: 2.2, wander: 44, size: [2, 2], colors: MID, alpha: [1, 1, 1, 0], collide: 'stick', blend: 'solid', area: [700, 8] },
  petals: { rate: 3, angle: 100, spread: 60, speed: [8, 20], life: [7, 11], gravity: 6, drag: 0.8, wind: 2.6, wander: 36, size: [2, 2], colors: PALE, alpha: [1, 1, 1, 0], collide: 'stick', blend: 'solid', area: [700, 8] },
  dust: { burst: 8, angle: -90, spread: 170, speed: [20, 60], life: [0.25, 0.5], gravity: 80, drag: 5, wind: 1, size: [2.4, 1], colors: MID, alpha: [0.85, 0] },
  motes: { rate: 6, spread: 360, speed: [1, 6], life: [3, 7], wander: 14, wind: 0.8, size: [1, 1], colors: [0xe0e0e0], alpha: [0, 0.8, 0.8, 0], emissive: [0.6, 0.6], blend: 'add', area: [64, 64] },
  spores: { rate: 3, angle: -90, spread: 80, speed: [3, 10], life: [4, 8], gravity: -3, wander: 22, wind: 1.2, size: [2, 2], colors: PALE, alpha: [0, 0.7, 0.7, 0], emissive: [0.4, 0.4], blend: 'add', area: [48, 8] },
  drip: { rate: 0.7, angle: 90, spread: 0, speed: [4, 10], life: [1.5, 2.5], gravity: 520, size: [2, 2], colors: [0xd0d0d0], alpha: [0.9, 0.9], collide: 'die', dieInWater: true, report: true },
  splash: { burst: 3, angle: -90, spread: 110, speed: [24, 70], life: [0.18, 0.4], gravity: 380, drag: 1, size: [1.6, 1], colors: PALE, alpha: [0.8, 0.6, 0] },
  spray: { rate: 30, burst: 4, angle: -90, spread: 70, speed: [30, 90], life: [0.3, 0.7], gravity: 260, drag: 1.2, wind: 1, size: [2, 1], colors: PALE, alpha: [0.7, 0.4, 0] },
  bubbles: { rate: 4, angle: -90, spread: 20, speed: [10, 22], life: [1, 2.4], gravity: -20, drag: 1.5, wander: 30, size: [1.6, 2.6], colors: [0xe8e8e8], alpha: [0, 0.6, 0.6, 0] },
  ash: { rate: 8, angle: 95, spread: 40, speed: [8, 20], life: [5, 9], gravity: 4, drag: 0.5, wind: 2, wander: 20, size: [2, 2], colors: [0x9a9a9a, 0x6a6a6a], alpha: [0, 0.7, 0.7, 0], collide: 'die', area: [700, 8] },
});
for (const k of Object.keys(EMITTER_PRESETS)) Object.freeze(EMITTER_PRESETS[k]);

/**
 * A preset's descriptor with your fields over it (`colors` first of all: a ramp from your palette).
 * @param {string} name a key of EMITTER_PRESETS @param {ParticleDesc & { preset?: string }} [over] @returns {ParticleDesc}
 */
export function emitterPreset(name, over) {
  const base = EMITTER_PRESETS[name];
  if (!base) throw new Error(`emitterPreset: no preset "${name}" (have: ${Object.keys(EMITTER_PRESETS).join(', ')})`);
  // a preset's px follow the frame (core/scale.js): speeds, accelerations, wander and the source area × k; a size
  // over 1 px × k and never under 1 px (a speck stays a speck). What YOU pass in `over` is px of your frame, as given.
  const S = scaleOf(over && /** @type {any} */ (over).unit), k = S.k, b = /** @type {any} */ (scaleTable(base, PRESET_LENGTHS, k));
  if (k !== 1 && Array.isArray(base.size)) b.size = base.size.map((/** @type {number} */ s) => (s > 1 ? Math.max(1, s * k) : s));
  const ba = /** @type {any} */ (base).area;
  if (ba && ba[0] >= WIDE_AREA && (S.w !== 640 || S.h !== 360 || k !== 1)) {
    // a preset that falls ACROSS THE FRAME (its source is a strip wider than the reference frame): the strip spans
    // this frame's width, a particle lives long enough to cross this frame's height at its scaled speed, and the
    // number in the air follows the frame's area (core/scale.js count)
    const tall = S.h / REF_SIDE / k;
    b.area = [(ba[0] * S.w) / 640, ba[1] * k];
    if (Array.isArray(base.life)) b.life = base.life.map((/** @type {number} */ l) => l * tall);
    if (typeof base.rate === 'number') b.rate = (base.rate * S.area) / tall;
  }
  const d = /** @type {any} */ ({ ...b, ...over });
  // a source you size yourself emits in proportion to its width, unless you also give the rate
  const oa = over && /** @type {any} */ (over).area;
  if (oa && b.area && b.area[0] > 0 && /** @type {any} */ (over).rate === undefined && typeof b.rate === 'number' && oa[0] > 0) d.rate = (b.rate * oa[0]) / b.area[0];
  delete d.preset; delete d.unit;
  return d;
}

/** the px-valued entries of a particle preset (px/s, px/s², px) */
const PRESET_LENGTHS = Object.freeze(['speed', 'gravity', 'wander', 'area']);
/** a preset whose source area is at least this wide (px at 640 x 360) falls across the frame: its strip follows the frame's width */
const WIDE_AREA = 320;

/** @type {WeakMap<object, Map<string, number>>} */
const DEFINED = new WeakMap();

/**
 * Define particle types by name, once per particle system: the same name and overrides give the same id again.
 * A key is a preset name, or any name with `preset` in its overrides.
 * @param {{ define: (d: ParticleDesc) => number }} ps createParticles()
 * @param {Record<string, (ParticleDesc & { preset?: string }) | true | null>} map
 * @returns {Record<string, number>} type ids for ps.burst / ps.emitter (and createLife({ emit }))
 */
export function defineEmitters(ps, map) {
  let seen = DEFINED.get(ps);
  if (!seen) DEFINED.set(ps, seen = new Map());
  /** @type {Record<string, number>} */ const out = {};
  for (const key of Object.keys(map)) {
    const v = map[key], over = v && v !== true ? v : {}, name = over.preset ?? key, sig = name + JSON.stringify(over);
    let id = seen.get(sig);
    if (id === undefined) { id = ps.define(emitterPreset(name, over)); seen.set(sig, id); }
    out[key] = id;
  }
  return out;
}

/**
 * The particle type of a kit's landing burst from its `splash` option, the same forms for every kit: false = none
 * (-1); a number = that type id; a string = that name in ctx.emit (createLife({ emit })), else the emitter preset of
 * that name in `colors`; true / undefined = `name` the same way (ctx.emit's only when the kit has no colours of its
 * own). Call once, when the kit first sees its particle system (it may define a type).
 * @param {boolean | string | number | undefined} opt @param {string} name the kit's default
 * @param {any} ps createParticles() or null @param {{ emit?: Record<string, number> } | null} ctx
 * @param {number[]} colors @param {boolean} own the caller passed `colors` @param {string} who for the error
 * @returns {number} type id, -1 = no burst
 */
export function splashType(opt, name, ps, ctx, colors, own, who) {
  if (opt === false || !ps) return -1;
  if (typeof opt === 'number') return opt;
  const named = typeof opt === 'string', key = named ? /** @type {string} */ (opt) : name, known = ctx && ctx.emit ? ctx.emit[key] : undefined;
  if (known !== undefined && (named || !own)) return known;
  if (!EMITTER_PRESETS[key]) throw new Error(`${who}: splash "${key}" is neither a name in createLife({ emit }) nor an emitter preset (false | true | a name | a type id)`);
  return ps.define(emitterPreset(key, { colors }));
}

// ---- weather ---------------------------------------------------------------------------------------------------

/** per kind: drops over a 640 x 360 view at density 1, heading (deg, 90 = down), speed px/s, sway px and rad/s,
 *  mark w x h px, alpha, wind drift px/s at full wind, tumble (w and h swap), the burst where a drop lands */
const WEATHER = /** @type {Record<string, { n: number, angle: number, speed: number[], sway: number, rate: number, mw: number, mh: number, alpha: number, wind: number, tumble?: boolean, splash?: string }>} */ ({
  rain: { n: 150, angle: 98, speed: [280, 330], sway: 0, rate: 0, mw: 1, mh: 4, alpha: 0.5, wind: 30, splash: 'splash' },
  snow: { n: 110, angle: 90, speed: [18, 34], sway: 6, rate: 1.1, mw: 2, mh: 2, alpha: 0.9, wind: 40 },
  leaves: { n: 14, angle: 100, speed: [24, 44], sway: 14, rate: 1.6, mw: 3, mh: 2, alpha: 1, wind: 60, tumble: true },
  petals: { n: 22, angle: 100, speed: [14, 28], sway: 10, rate: 1.3, mw: 2, mh: 1, alpha: 1, wind: 60, tumble: true },
  ash: { n: 60, angle: 95, speed: [8, 20], sway: 5, rate: 0.8, mw: 2, mh: 2, alpha: 0.6, wind: 50 },
  dust: { n: 70, angle: 8, speed: [90, 150], sway: 3, rate: 2.2, mw: 3, mh: 1, alpha: 0.35, wind: 80 },
});
const W_STRIDE = 8, W_X = 0, W_Y = 1, W_VX = 2, W_VY = 3, W_PH = 4, W_AMP = 5, W_SVX = 6, W_SVY = 7;
const SH_STRIDE = 6, SH_START = 0, SH_N = 1, SH_P = 2, SH_DRIFT = 3, SH_SCALE = 4, SH_RATE = 5;
const PN = 128, PBUF = new Float32Array(PN * FX_POINT_STRIDE);
/** every sticky field of the fx style at its default: what each drawFx here leaves behind */
const FX_OFF = Object.freeze({ blend: /** @type {'alpha'} */ ('alpha'), lit: false, gain: 1, z: 0, air: false, on: null, absorb: 1 });
/** cover test: px above the view it looks, and its step down the column; "never tested" in the cycle tables */
const NONE = -0x7fffffff;
/** ticks without a drop on any body after which the next one counts as a new reaction */
const BODY_HOLD = 180;

/**
 * Weather over the whole view, as sheets at depths (the header). A LiveKit: life.add(createWeather(ps, {...})).
 * @param {any} ps createParticles(), for the landing bursts (null: none)
 * @param {{ kind?: string, density?: number, sheets?: Array<{ parallax: number, share: number, z?: number }>,
 *   collider?: Collider | null, splash?: boolean | string | number, water?: any, colors?: number[], alpha?: number,
 *   view?: [number, number], seed?: number, lit?: boolean, actors?: boolean }} [o]
 *   kind: rain | snow | leaves | petals | ash | dust; density 1 = the reference count; sheets: nearest first, shares
 *   sum to 1 (default: the play sheet .6, one at parallax .6 with .4); z per sheet (default: on top for the play
 *   sheet, between the layers of its parallax for the others); collider: default ctx.collider; splash: the burst
 *   where a drop lands on a solid or a body: false = none, true = 'splash', a name (ctx.emit, else an emitter
 *   preset), or a particle type id (default: true for rain, false for the other kinds); water: a createWaterSurface
 *   (drops ripple it, no burst); lit: marks take the scene's light (rain in lamp light); actors: drops stop on
 *   ctx.dist bodies (true). `colors`: the tints of the drops, any order (each drop takes one).
 */
export function createWeather(ps, o = {}) {
  const kind = o.kind ?? 'rain', K0 = WEATHER[kind];
  if (!K0) throw new Error(`createWeather: no kind "${kind}" (have: ${Object.keys(WEATHER).join(', ')})`);
  // no view given: the ambient frame; fall speeds, sway and the streak length follow the frame's unit (core/scale.js)
  const vw = o.view ? o.view[0] : frameScale().w, vh = o.view ? o.view[1] : frameScale().h;
  // the wrap margin round the view, how far above the view the cover test looks and its step: 16, 96 and 4 px at
  // 640 x 360, following the frame
  const WS = scaleOf(/** @type {any} */ (o).unit ?? [vw, vh]), MARGIN = WS.px(16), COVER_UP = WS.px(96), COVER_STEP = WS.px(4, 2);
  const K = scaleTable(K0, ['speed', 'sway', 'wind'], WS, ['mh']), spanX = vw + MARGIN * 2, spanY = vh + MARGIN * 2;
  const sheets = o.sheets ?? [{ parallax: 1, share: 0.6 }, { parallax: 0.6, share: 0.4 }];
  const ramp = o.colors && o.colors.length ? o.colors : /** @type {number[]} */ (EMITTER_PRESETS[kind in EMITTER_PRESETS ? kind : 'dust'].colors);
  const aNear = o.alpha ?? K.alpha, aFar = aNear * 0.7, area = (vw * vh) / REF_AREA, ns = sheets.length;
  const SH = new Float64Array(ns * SH_STRIDE);
  let total = 0, play = -1;
  for (let s = 0; s < ns; s++) {
    const c = Math.max(1, Math.round(K.n * (o.density ?? 1) * area * sheets[s].share));
    SH[s * SH_STRIDE + SH_START] = total; SH[s * SH_STRIDE + SH_N] = c; SH[s * SH_STRIDE + SH_P] = sheets[s].parallax;
    SH[s * SH_STRIDE + SH_SCALE] = 0.55 + 0.45 * Math.min(1, sheets[s].parallax);
    if (play < 0 && sheets[s].parallax === 1) play = s;
    total += c;
  }
  const D = new Float32Array(total * W_STRIDE), dead = new Int32Array(total).fill(NONE), tint = new Uint32Array(total);
  // the wrap cycle (y, x) each play-sheet drop was last tested for cover in
  const cyY = new Int32Array(total).fill(NONE), cyX = new Int32Array(total).fill(NONE);
  const STY = sheets.map((s) => ({ blend: /** @type {'alpha'} */ ('alpha'), lit: !!o.lit, gain: 1, air: true, on: null, absorb: 1, z: s.z ?? (s.parallax >= 1 ? 0 : 0.56 + (1 - s.parallax) * 0.44) }));
  const rng = makeRng(instSeed(vw, vh, (o.seed ?? 0) + 0x5e));
  const ca = Math.cos(K.angle * DEG), sa = Math.sin(K.angle * DEG), fallsY = Math.abs(sa) >= Math.abs(ca);
  for (let s = 0, i = 0; s < ns; s++) {
    const sc = SH[s * SH_STRIDE + SH_SCALE];
    for (let k = 0; k < SH[s * SH_STRIDE + SH_N]; k++, i++) {
      const q = i * W_STRIDE, sp = (K.speed[0] + (K.speed[1] - K.speed[0]) * rng()) * sc;
      D[q + W_X] = rng() * spanX; D[q + W_Y] = rng() * spanY; D[q + W_VX] = ca * sp; D[q + W_VY] = sa * sp;
      D[q + W_PH] = rng() * TAU; D[q + W_AMP] = K.sway * (0.5 + rng()) * sc;
      D[q + W_SVX] = D[q + W_VX]; D[q + W_SVY] = D[q + W_VY];
      tint[i] = ramp[(rng() * ramp.length) | 0];
    }
  }
  const stat = new Float32Array(2), ST = new Float64Array(4);   // ST: loop the speeds are snapped for, level, unused, ticks left of the body hold
  ST[0] = 0; ST[1] = 1;
  let burst = -1, defined = !ps || o.splash === false || (o.splash === undefined && !K.splash);
  const mw = K.mw, mh = K.mh, square = mw === mh && !K.tumble;
  /** a solid in the column from (wx, wy) up to `top`? whole px in, nothing allocated */
  const covered = (/** @type {Collider} */ col, /** @type {number} */ wx, /** @type {number} */ wy, /** @type {number} */ top) => {
    for (let y = wy; y >= top; y -= COVER_STEP) if (col.solidAt(wx, y)) return true;
    return false;
  };

  const kit = {
    kind: 'weather', bounds: new Float32Array([-Infinity, -Infinity, Infinity, Infinity]), count: total,
    reactive: play >= 0 && o.actors !== false, stat, weather: kind, splashes: 0,

    /** Share of the drops that fall, 0..1 (fade weather in and out). @param {number} k */
    setLevel(k) { ST[1] = Math.max(0, Math.min(1, k)); },

    /** Test every drop for cover again on the next tick and let the landed ones fall again (a room change). */
    refresh() { dead.fill(NONE); cyY.fill(NONE); cyX.fill(NONE); },

    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const T = ctx.v[CLOOP], t = ctx.v[CT], loop = T > 0;
      if (ST[0] !== T) {                         // snap every drop's speed so it wraps a whole number of times per loop
        ST[0] = T;
        for (let i = 0, q = 0; i < total; i++, q += W_STRIDE) {
          // along the way the kind falls a drop travels at least ONE span per loop: a slow flake must not hang
          const vx = D[q + W_VX], vy = D[q + W_VY], nx = Math.round(vx * T / spanX), ny = Math.round(vy * T / spanY);
          D[q + W_SVX] = loop ? (nx !== 0 || fallsY ? nx : vx < 0 ? -1 : 1) * spanX / T : vx;
          D[q + W_SVY] = loop ? (ny !== 0 || !fallsY ? ny : vy < 0 ? -1 : 1) * spanY / T : vy;
        }
        for (let s = 0; s < ns; s++) { SH[s * SH_STRIDE + SH_DRIFT] = 0; SH[s * SH_STRIDE + SH_RATE] = loop && K.rate > 0 ? TAU * Math.max(1, Math.round(K.rate * T / TAU)) / T : K.rate; }
      }
      stat[0] = (K.speed[0] + K.speed[1]) * 0.5 * dt * ST[1];
      if (loop) return;
      const camX = ctx.v[CCAMX], camY = ctx.v[CCAMY];
      const wnd = ctx.wind.at(camX + vw * 0.5, camY + vh * 0.5) * K.wind * dt;
      for (let s = 0; s < ns; s++) SH[s * SH_STRIDE + SH_DRIFT] += wnd * SH[s * SH_STRIDE + SH_SCALE];
      if (play < 0) return;
      const col = o.collider ?? ctx.collider, water = o.water ?? null, dist = ctx.dist, dd = dist.data;
      const nb = o.actors === false ? 0 : Math.min(4, dist.n);
      if (!col && !water && nb === 0) return;
      if (!defined) {                            // the landing burst (splashType: ctx.emit's, a preset defined here, an id), once
        defined = true;
        burst = splashType(o.splash, K.splash ?? 'splash', ps, ctx, ramp, !!o.colors, 'createWeather');
      }
      const o0 = play * SH_STRIDE, i0 = SH[o0 + SH_START], n = Math.round(SH[o0 + SH_N] * ST[1]), drift = SH[o0 + SH_DRIFT], rate = SH[o0 + SH_RATE];
      const fx0 = Math.floor(camX), fy = Math.floor(camY), top = (fy - MARGIN - COVER_UP) | 0;
      let onBody = 0;
      for (let k = 0; k < n; k++) {
        const i = i0 + k, q = i * W_STRIDE;
        const ly = D[q + W_Y] + D[q + W_SVY] * t, cyc = Math.floor((ly - fy + MARGIN) / spanY);
        const lx = D[q + W_X] + D[q + W_SVX] * t + drift + (D[q + W_AMP] > 0 ? D[q + W_AMP] * Math.sin(t * rate + D[q + W_PH]) : 0);
        // (wrapSpan(l, 1, cam, span, MARGIN), its arithmetic inline: a float argument is boxed at a call)
        const sx = lx - fx0 + MARGIN, sy0 = ly - fy + MARGIN, cxc = Math.floor(sx / spanX);
        const wx = Math.floor(fx0 + (sx - cxc * spanX) - MARGIN) | 0, wy = Math.floor(fy + (sy0 - cyc * spanY) - MARGIN) | 0;
        if (cyY[i] !== cyc || cyX[i] !== cxc) {  // it wrapped (or was never tested): under cover it is gone for this fall
          cyY[i] = cyc; cyX[i] = cxc;
          if (col && covered(col, wx, wy, top)) { dead[i] = cyc; continue; }
          if (dead[i] === cyc) {                 // gone where the camera was (landed, or under cover): here it is in open air
            if ((water && water.contains(wx, wy)) || (col && col.waterAt(wx, wy))) continue;
            dead[i] = NONE;
          }
        }
        if (dead[i] === cyc) continue;
        let hit = 0;
        if (water && water.contains(wx, wy)) { hit = 2; water.splash(wx, 14); }
        else if (col && col.solidAt(wx, wy)) hit = 1;
        else if (col && col.waterAt(wx, wy)) hit = 2;
        else for (let r = 0, b = 0; r < nb; r++, b += DSTRIDE) {
          if (dd[b + 7] === D_BODY && wx >= dd[b] && wx < dd[b] + dd[b + 2] && wy >= dd[b + 1] && wy < dd[b + 1] + dd[b + 3]) { hit = 3; onBody++; break; }
        }
        if (hit === 0) continue;
        dead[i] = cyc;
        if (hit !== 2 && burst >= 0 && ps) {
          let sy = wy;
          if (hit === 1) for (let u = 0; u < 8 && /** @type {Collider} */ (col).solidAt(wx, sy - 1); u++) sy--;
          ps.burst(burst, wx, sy - 1, 2, -90);
          kit.splashes++;
        }
      }
      if (onBody > 0) { if (ST[3] <= 0) stat[1]++; ST[3] = BODY_HOLD; } else if (ST[3] > 0) ST[3]--;   // one reaction per shower on a body
    },

    /** @param {any} fx @param {LiveCtx} ctx */
    drawFx(fx, ctx) {
      if (fx.skipAir) return;
      const T = ctx.v[CLOOP], t0 = ctx.v[CT], t = T > 0 ? t0 - Math.floor(t0 / T) * T : t0;
      const camX = ctx.v[CCAMX], camY = ctx.v[CCAMY];
      for (let s = 0; s < ns; s++) {
        const o0 = s * SH_STRIDE, p = SH[o0 + SH_P], i0 = SH[o0 + SH_START], n = Math.round(SH[o0 + SH_N] * ST[1]);
        const drift = SH[o0 + SH_DRIFT], rate = SH[o0 + SH_RATE], isPlay = s === play;
        const px = Math.floor(camX * p), py = Math.floor(camY * p), bx = Math.floor(camX), by = Math.floor(camY);
        const w = p >= 0.8 ? mw : Math.max(1, mw - 1), h = p >= 0.8 ? mh : Math.max(1, mh - 1), a = p >= 0.8 ? aNear : aFar;
        fx.style(STY[s]);
        let nb = 0;
        for (let k = 0; k < n; k++) {
          const i = i0 + k, q = i * W_STRIDE;
          // wrapSpan(l, p, cam, span, MARGIN) on both axes, its arithmetic inline (a float argument is boxed at a call)
          const sy0 = D[q + W_Y] + D[q + W_SVY] * t - py + MARGIN, cyc = Math.floor(sy0 / spanY);
          if (isPlay && dead[i] === cyc) continue;
          const sw = D[q + W_AMP] > 0 ? Math.sin(t * rate + D[q + W_PH]) : 0;
          const sx = D[q + W_X] + D[q + W_SVX] * t + drift + D[q + W_AMP] * sw - px + MARGIN;
          const wx = Math.floor(bx + (sx - Math.floor(sx / spanX) * spanX) - MARGIN) | 0, wy = Math.floor(by + (sy0 - cyc * spanY) - MARGIN) | 0;
          if (square) {
            if (nb === PN) { fx.points(PBUF, nb); nb = 0; }
            const b = nb++ * FX_POINT_STRIDE;
            PBUF[b] = wx; PBUF[b + 1] = wy; PBUF[b + 2] = w; PBUF[b + 3] = tint[i]; PBUF[b + 4] = a; PBUF[b + 5] = 0;
          } else if (K.tumble && sw > 0.3) fx.rect(wx, wy, h, w, tint[i], a);
          else fx.rect(wx, wy, w, h, tint[i], a);
        }
        if (nb > 0) fx.points(PBUF, nb);
      }
      fx.style(FX_OFF);
    },

    reset() { kit.refresh(); for (let s = 0; s < ns; s++) SH[s * SH_STRIDE + SH_DRIFT] = 0; ST[3] = 0; stat[0] = stat[1] = 0; kit.splashes = 0; },
  };
  return kit;
}

// ---- pour ------------------------------------------------------------------------------------------------------

const P_LVL = 0, P_HEAD = 1, P_HV = 2, P_TAIL = 3, P_TV = 4, P_LAND = 5, P_ACC = 6, P_FLOW = 7, P_ON = 8, P_LY = 9, P_STEP = 10, P_TICK = 11;
const DASH = 12, DASH_LEN = 5, DASH_V = 96;

/**
 * A falling column (a waterfall off an edge, a spout, sand, molten metal) from (x, y) down to what it lands on. A
 * LiveKit: draw order via life.drawFx, lights via life.lights. `flow(k)` opens and closes it (0..1).
 * @param {{ x: number, y: number, width?: number, rate?: number, colors?: number[], emissive?: number,
 *   light?: { color: ArrayLike<number>, radius?: number, intensity?: number, gi?: number } | null,
 *   collider?: Collider | null, water?: any, drop?: number, gravity?: number, speed?: number, flow?: number,
 *   z?: number, alpha?: number, seed?: number }} o
 *   width px (4); rate: loose drops per second at full flow (18); colors: by role, light to dark [streak, body];
 *   emissive 0..1: > 0 = it glows (drawn unlit with gain, particles 'add'); light: colour LINEAR rgb, radius (48);
 *   collider (default ctx.collider) / water: where it lands; drop: px it falls when neither says (160);
 *   z: fx depth (0 = on top); flow: the flow at the start (1).
 */
export function createPour(o) {
  const x = Math.round(o.x), y = Math.round(o.y), width = Math.max(1, Math.round(o.width ?? 4)), x0 = x - (width >> 1);
  const rate = o.rate ?? 18, g = o.gravity ?? 520 * scaleOf(o.unit).k, v0 = o.speed ?? 30 * scaleOf(o.unit).k, drop = o.drop ?? 160 * scaleOf(o.unit).k, emis = o.emissive ?? 0;
  const ramp = o.colors && o.colors.length ? o.colors : PALE, streak = ramp[0], body = ramp[Math.min(1, ramp.length - 1)];
  const alpha = o.alpha ?? (emis > 0 ? 1 : 0.8), water = o.water ?? null, L = o.light ?? null, Li = L ? L.intensity ?? 1 : 0;
  const STY = { blend: /** @type {'alpha'} */ ('alpha'), lit: emis <= 0, gain: 1 + emis * 1.5, z: o.z ?? 0, air: false, on: null, absorb: 1 };
  const L0 = L ? { x, y, color: L.color, intensity: 0, radius: L.radius ?? 48 * scaleOf(o.unit).k, kind: 'spark', gi: 0 } : null;
  const L1 = L ? { x, y, color: L.color, intensity: 0, radius: Math.round((L.radius ?? 48 * scaleOf(o.unit).k) * 1.3), kind: 'spark', gi: L.gi ?? 0.3 } : null;
  const S = new Float32Array(12), stat = new Float32Array(2), RS = new Uint32Array(1);
  RS[0] = instSeed(x, y, o.seed ?? 0) | 1;
  S[P_FLOW] = Math.max(0, Math.min(1, o.flow ?? 1)); S[P_LAND] = y + drop; S[P_HEAD] = S[P_TAIL] = S[P_LY] = y; S[P_HV] = S[P_TV] = v0;
  /** @type {any} */ let ps = null, em = null;
  let tDrop = -1, tSpray = -1;
  const jitter = () => { RS[0] ^= RS[0] << 13; RS[0] ^= RS[0] >>> 17; RS[0] ^= RS[0] << 5; return (RS[0] % width) - (width >> 1); };
  /** where the column lands: the water line, else the collider's surface under the spout, else y + drop */
  function probe(/** @type {Collider | null} */ col) {
    let land = y + drop;
    if (water && x >= water.x && x < water.x + water.w && water.y > y) land = water.y;
    else if (col) { const sy = col.surfaceY(x, y + 2); if (sy > y + 2) land = sy; }
    S[P_LAND] = land; kit.bounds[3] = land - y + 12;
  }
  const kit = {
    kind: 'pour', bounds: new Float32Array([x0 - 10, y - 2, width + 20, drop + 12]), count: 1, reactive: false, stat,
    lit: !!L, x, y, state: S,
    /** Open or close the pour: 0 = dry, 1 = full. @param {number} k */
    flow(k) { S[P_FLOW] = Math.max(0, Math.min(1, k)); if (em) { em.active = S[P_FLOW] > 0; em.rate = rate * S[P_FLOW]; } },
    /** Out of the update range (the manager calls it): the loose drops stop; the next update starts them again. */
    sleep() { if (em) em.active = false; },
    /** world y the column lands at (after the first update) */
    get landY() { return S[P_LAND]; },

    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const loop = ctx.v[CLOOP] > 0, col = o.collider ?? ctx.collider, flow = S[P_FLOW];
      if ((S[P_TICK]++ & 31) === 0) probe(col);
      const land = S[P_LAND];
      S[P_LVL] += (flow - S[P_LVL]) * Math.min(1, 6 * dt);
      if (loop) {                                // a loop holds the full column: no head, no tail, no particles
        S[P_ON] = flow > 0 ? 1 : 0; S[P_HEAD] = land; S[P_TAIL] = y; S[P_LVL] = flow; S[P_LY] = y + (land - y) * 0.4;
      } else {
        if (flow > 0 && S[P_ON] === 0) { S[P_ON] = 1; S[P_HEAD] = y; S[P_HV] = v0; S[P_LY] = y; }
        if (S[P_ON] === 1) {
          if (S[P_HEAD] < land) { S[P_HV] += g * dt; S[P_HEAD] = Math.min(land, S[P_HEAD] + S[P_HV] * dt); } else S[P_HEAD] = land;
          if (flow > 0) { S[P_TAIL] = y; S[P_TV] = v0; }
          else { S[P_TV] += g * dt; S[P_TAIL] += S[P_TV] * dt; if (S[P_TAIL] >= land) { S[P_ON] = 0; S[P_HEAD] = S[P_TAIL] = y; } }
        }
        const landed = S[P_ON] === 1 && S[P_HEAD] >= land;
        S[P_LY] = landed ? Math.max(y + (land - y) * 0.4, S[P_LY] - 60 * dt) : S[P_HEAD];
        if (ps !== ctx.particles) {              // first tick with these particles: the loose drops and the spray
          ps = ctx.particles; em = null;
          if (ps) {
            const fall = (-v0 + Math.sqrt(v0 * v0 + 2 * g * (land - y))) / g, glow = emis > 0 ? { emissive: emis, blend: /** @type {'add'} */ ('add') } : {};
            // (over water the drops all fall alike and live exactly the fall: they end on the line without a collider)
            const how = water && land === water.y ? { spread: 0, speed: v0, life: fall } : { spread: 14, speed: /** @type {[number, number]} */ ([v0 * 0.6, v0 * 1.4]), life: fall + 0.4 };
            tDrop = ps.define(emitterPreset('drip', { rate, colors: [streak, body], area: [width, 2], gravity: g, ...how, ...glow }));
            tSpray = ps.define(emitterPreset('spray', { colors: [streak, body], ...glow }));
            em = ps.emitter(tDrop, x, y);
            em.rate = rate * flow;
          }
        }
        if (em && em.active !== (flow > 0)) em.active = flow > 0;   // (awake again after sleep())
        if (ps && landed && flow > 0) {          // the foot of the column: spray, and ripples on the water
          S[P_ACC] += rate * S[P_LVL] * dt * 0.5;
          while (S[P_ACC] >= 1) {
            S[P_ACC] -= 1;
            const jx = x + jitter();
            ps.burst(tSpray, jx, land - 2, 1, -90);
            if (water) water.splash(jx, 26);
          }
        }
        if (ps && ps.hitCount) {                 // loose drops that died on the collider: a fleck of spray each second one
          const H = ps.hits;
          for (let r = 0, q = 0; r < ps.hitCount; r++, q += 4) if (H[q + 2] === tDrop && (r & 1) === 0) ps.burst(tSpray, H[q], H[q + 1] - 1, 1, -90);
        }
      }
      const step = S[P_ON] === 1 ? Math.round(S[P_LVL] * 8) : 0;
      if (step !== S[P_STEP]) {                  // light in eighths: a store only when the step changes
        S[P_STEP] = step;
        if (L0 && L1) { L0.intensity = Li * step / 8; L1.intensity = Li * step / 8; }
      }
      stat[0] = S[P_ON] === 1 ? DASH_V * dt : 0;
    },

    /** @param {any} fx @param {LiveCtx} ctx */
    drawFx(fx, ctx) {
      if (S[P_ON] !== 1) return;
      const T = ctx.v[CLOOP], t0 = ctx.v[CT], t = T > 0 ? t0 - Math.floor(t0 / T) * T : t0;
      const ya = Math.round(S[P_TAIL]) | 0, yb = Math.round(S[P_HEAD]) | 0;
      if (yb <= ya) return;
      const vd = T > 0 ? Math.max(1, Math.round(DASH_V * T / DASH)) * DASH / T : DASH_V;
      fx.style(STY);
      fx.rect(x0, ya, width, yb - ya, body, alpha);
      for (let s = 0; s < width; s += 2) {       // every other px column carries bright dashes that run down
        const off = (t * vd + s * 5) % DASH;
        for (let yy = y + off - DASH; yy < yb; yy += DASH) {
          const a = Math.max(ya, Math.round(yy)) | 0, b = Math.min(yb, Math.round(yy) + DASH_LEN) | 0;
          if (b > a) fx.rect(x0 + s, a, 1, b - a, streak, alpha);
        }
      }
      fx.style(FX_OFF);
    },

    /** @param {any} r @returns {number} lights submitted */
    lights(r) {
      if (!L0 || !L1 || S[P_STEP] === 0) return 0;
      L0.y = Math.round(S[P_LY]) | 0;
      r.addLight(L0);
      if (S[P_HEAD] < S[P_LAND]) return 1;
      L1.y = (Math.round(S[P_LAND]) | 0) - 3;
      r.addLight(L1);
      return 2;
    },

    reset() { const f = S[P_FLOW]; kit.sleep(); S.fill(0); S[P_FLOW] = f; S[P_LAND] = y + drop; S[P_HEAD] = S[P_TAIL] = S[P_LY] = y; S[P_HV] = S[P_TV] = v0; if (L0 && L1) L0.intensity = L1.intensity = 0; },
  };
  if (o.collider || water) probe(o.collider ?? null);
  return kit;
}

// ---- jet -------------------------------------------------------------------------------------------------------

/** per preset: puffs, speed px/s, size px start..end, alpha, rise px over the length (- = it falls), spread (share
 *  of the length it fans out), blend, gain (> 1 feeds the bloom), heat shimmer px */
const JETS = /** @type {Record<string, { n: number, speed: number, size: number[], alpha: number, rise: number, spread: number, blend: 'alpha'|'add', gain: number, shimmer: number, colors: number[] }>} */ ({
  steam: { n: 14, speed: 90, size: [2, 7], alpha: 0.45, rise: 14, spread: 0.2, blend: 'alpha', gain: 1, shimmer: 0, colors: PALE },
  flame: { n: 12, speed: 130, size: [5, 2], alpha: 0.95, rise: 0, spread: 0.08, blend: 'add', gain: 1.6, shimmer: 1, colors: HI },
  smoke: { n: 12, speed: 40, size: [3, 8], alpha: 0.5, rise: 24, spread: 0.3, blend: 'alpha', gain: 1, shimmer: 0, colors: [0x8c8c8c, 0x6a6a6a] },
  spray: { n: 16, speed: 150, size: [2, 2], alpha: 0.7, rise: -40, spread: 0.18, blend: 'alpha', gain: 1, shimmer: 0, colors: PALE },
  air: { n: 8, speed: 140, size: [2, 2], alpha: 0.25, rise: 0, spread: 0.12, blend: 'alpha', gain: 1, shimmer: 0, colors: PALE },
});
export const JET_IDLE = 0, JET_TELL = 1, JET_ACTIVE = 2;
const SHIM = { row: 1, cell: 16, edge: 0.4, parallax: 1 };

/**
 * A vent that fires on a clock: idle, a short tell (a hiss: the first quarter of the jet, dimmer), then active.
 * Puffs are closed-form (a puff shows when the clock was open at its birth), so the jet grows out and trails off by
 * itself. idle + tell = 0: always on (a burner). `on = false` holds it shut.
 * @param {{ x: number, y: number, dir?: number, len?: number, idle?: number, tell?: number, active?: number,
 *   push?: number, preset?: string, colors?: number[], offset?: number, z?: number, seed?: number, puff?: boolean,
 *   light?: number, plane?: import('../live/core.js').PlaneOpts | import('../live/core.js').Plane | null }} o
 *   dir: degrees, 0 = +x, 90 = down, -90 = up (-90); len px (48); idle / tell / active seconds (2, .4, 1); push:
 *   px/s the jet gives a body in it (120); preset: steam | flame | smoke | spray | air; offset: seconds into the clock.
 *   puff: STEPPED PIXEL PUFFS instead of soft points (default true for smoke and steam, false for flame, spray and
 *   air): one connected mass of opaque blobs, narrow at the vent, widest past the middle, tapering and breaking up at
 *   the tip, drawn with the batch (kit.draw) at `z` (default just in front of the props) and lit by the scene;
 *   `colors` are then [lit, body, shade] (two entries: [lit, body]); light −1 | 1 = the side the lit cap sits on (−1).
 *   puff: false = soft alpha points for smoke or steam too (a palette snap swallows them under about 0.35 alpha).
 *   plane: the jet lives on that plane's layer px (always as puffs; it pushes nothing and stirs no wind there).
 */
export function createJet(o) {
  const name = o.preset ?? 'steam', J0 = JETS[name];
  if (!J0) throw new Error(`createJet: no preset "${name}" (have: ${Object.keys(JETS).join(', ')})`);
  // the table is px at 640 x 360: speed, rise and the sizes follow the frame (a size never under 1 px), like `len` and `push`
  const JK = scaleOf(/** @type {any} */ (o).unit).k;
  const J = JK === 1 ? J0 : { ...J0, speed: J0.speed * JK, rise: J0.rise * JK, size: J0.size.map((s) => Math.max(1, s * JK)) };
  const SHIMK = JK === 1 ? SHIM : { ...SHIM, cell: Math.max(4, Math.round(SHIM.cell * JK)) };
  const x = Math.round(o.x), y = Math.round(o.y), len = o.len ?? 48 * scaleOf(o.unit).k, a = (o.dir ?? -90) * DEG, dx = Math.cos(a), dy = Math.sin(a);
  const idle = o.idle ?? 2, tell = o.tell ?? 0.4, act = o.active ?? 1, P = idle + tell + act, push = o.push ?? 120 * scaleOf(o.unit).k;
  const ramp = o.colors && o.colors.length ? o.colors : J.colors, pad = Math.max(J.size[0], J.size[1]) + len * J.spread;
  const puff = !!o.plane || (o.puff ?? (name === 'smoke' || name === 'steam')) === true;
  const PR = Int8Array.of(puffR(J.size[0]), puffR((J.size[0] + J.size[1]) / 2), puffR(J.size[1]));
  // puffs: as many as keep each one overlapping the next along the length (never fewer than the preset's)
  const n = puff ? Math.max(J.n, Math.min(48, linkCount(len, Math.min(PR[0], PR[1], PR[2])))) : J.n;
  const rLink = puff ? linkRadius(len, n) : 0;
  const bx = Math.min(x, x + dx * len) - pad, by = Math.min(y, y + dy * len) - pad - Math.max(0, J.rise);
  const bw = Math.abs(dx * len) + pad * 2, bh = Math.abs(dy * len) + pad * 2 + Math.abs(J.rise);
  const STY = { blend: J.blend, lit: false, gain: J.gain, z: o.z ?? 0, air: true, on: null, absorb: 1 };
  const PH = new Float32Array(n), PB = new Float32Array(n * FX_POINT_STRIDE), stat = new Float32Array(2);
  const rng = makeRng(instSeed(x, y, (o.seed ?? 0) + 0x1e7));
  for (let i = 0; i < n; i++) PH[i] = rng() * TAU;
  // puffs fan out together: the sideways phase runs once round the ring of puffs, so neighbours stay side by side
  const WP = puff ? new Float32Array(n) : PH, wp0 = rng() * TAU;
  if (puff) for (let i = 0; i < n; i++) WP[i] = wp0 + (TAU * i) / n;
  const C = new Float64Array(4);              // clock scale and travel time for the loop they were snapped for; bodies last tick
  C[0] = 1; C[1] = len / J.speed; C[2] = -1;
  const always = idle + tell <= 0 || P <= 0, off = o.offset ?? 0;
  const nc0 = ramp.length, lightX = (o.light ?? -1) < 0 ? -1 : 1;
  const PSTY = puff ? makeStyle({ z: o.z || Z.PROP - 0.02, occ: 0, emis: 0 }) : null;
  // radii by age: the vent, the middle, the widest part, then the taper and the loose end
  const rTaper = Math.max(rLink, Math.min(PR[1], PR[2])), rEnd = Math.max(rLink, Math.min(PR[0], PR[2]));
  const kit = {
    kind: 'jet', bounds: new Float32Array([bx, by, bw, bh]), count: n, reactive: true, stat, on: true,
    /** JET_IDLE | JET_TELL | JET_ACTIVE */
    state: JET_IDLE,
    /** bodies in the active jet this tick, and what it gives them (px/s along dir): hero.vx += jet.force[0] * dt * k */
    pushed: 0, force: new Float32Array([dx * push, dy * push]),
    /** Is this box in the jet while it is active? @param {{ x: number, y: number, w: number, h: number }} box */
    pushAt(box) { return kit.state === JET_ACTIVE && box.x < bx + bw && box.x + box.w > bx && box.y < by + bh && box.y + box.h > by; },

    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const T = ctx.v[CLOOP], t = ctx.v[CT];
      if (C[2] !== T) { C[2] = T; C[0] = T > 0 && P > 0 ? snapPeriod(P, T) / P : 1; C[1] = snapPeriod(len / J.speed, T); }
      const was = kit.state, p = P * C[0];
      let c = always ? 0 : (t + off * C[0]) % p;
      if (c < 0) c += p;
      const st = !kit.on ? JET_IDLE : always ? JET_ACTIVE : c < idle * C[0] ? JET_IDLE : c < (idle + tell) * C[0] ? JET_TELL : JET_ACTIVE;
      kit.state = st;
      if (st === JET_ACTIVE && was !== JET_ACTIVE && !o.plane) ctx.wind.puff(x + dx * len * 0.5, y + dy * len * 0.5, len * 0.7, dx * push, dy * push, Math.max(0.3, act));
      let nb = 0;
      if (st === JET_ACTIVE) {
        const d = ctx.dist.data;
        for (let r = 0, q = 0; r < ctx.dist.n; r++, q += DSTRIDE) {
          if (d[q + 7] === D_BODY && d[q] < bx + bw && d[q] + d[q + 2] > bx && d[q + 1] < by + bh && d[q + 1] + d[q + 3] > by) nb++;
        }
      }
      if (nb > C[3]) stat[1]++;
      C[3] = nb; kit.pushed = nb;
      stat[0] = st === JET_IDLE ? 0 : J.speed * ctx.v[CDT] * (st === JET_TELL ? 0.25 : 1);
    },

    /** @param {any} fx @param {LiveCtx} ctx */
    drawFx(fx, ctx) {
      if (fx.skipAir || !kit.on) return;
      const T = ctx.v[CLOOP], t0 = ctx.v[CT], t = T > 0 ? t0 - Math.floor(t0 / T) * T : t0, tp = C[1], nc = ramp.length;
      const p = P * C[0], c0 = idle * C[0], c1 = (idle + tell) * C[0], ts = t + off * C[0];
      let m = 0;
      for (let i = 0; i < n; i++) {
        const f = t / tp + i / n, u = f - Math.floor(f);
        let c = always ? 0 : (ts - u * tp) % p;          // the clock when this puff was born
        if (c < 0) c += p;
        const born = always ? JET_ACTIVE : c < c0 ? JET_IDLE : c < c1 ? JET_TELL : JET_ACTIVE;
        if (born === JET_IDLE || (born === JET_TELL && u > 0.25)) continue;
        const al = J.alpha * Math.min(1, u * 8) * (1 - u) * (born === JET_TELL ? 0.6 : 1);
        if (!(al > 0)) continue;
        const along = u * len, wob = Math.sin(PH[i] + u * 5) * along * J.spread, sz = J.size[0] + (J.size[1] - J.size[0]) * u;
        const b = m++ * FX_POINT_STRIDE;
        PB[b] = x + dx * along - dy * wob; PB[b + 1] = y + dy * along + dx * wob - J.rise * u * u;
        PB[b + 2] = sz; PB[b + 3] = ramp[Math.min(nc - 1, (u * nc) | 0)];
        PB[b + 4] = al; PB[b + 5] = sz >= 2.5 ? 1 : 0;
      }
      if (m === 0 || (puff && !(J.shimmer > 0 && kit.state === JET_ACTIVE && !o.plane))) return;
      fx.style(STY);
      if (!puff) fx.points(PB, m);
      if (J.shimmer > 0 && kit.state === JET_ACTIVE && !o.plane) { fx.shimmerStyle(SHIMK); fx.shimmer(Math.round(bx), Math.round(by), Math.round(bw), Math.round(bh), J.shimmer, T > 0 ? t * Math.max(1, Math.round(1.3 * T)) / T : t * 1.3); }
      fx.style(FX_OFF);
    },

    /**
     * Puff mode: the jet as ONE mass of stepped pixel puffs in the G-buffer: three passes over the puffs (the shade
     * silhouette, the bodies moved toward the light, the lit caps), each oldest first (the young ones near the vent
     * on top).
     * @param {any} b r.batch (or the manager's offset batch on a plane) @param {LiveCtx} ctx @param {0|1} [pass]
     */
    draw(b, ctx, pass = 0) {
      if (!puff || pass !== 0 || !kit.on) return;
      const T = ctx.v[CLOOP], t0 = ctx.v[CT], t = T > 0 ? t0 - Math.floor(t0 / T) * T : t0, tp = C[1];
      const p = P * C[0], c0 = idle * C[0], c1 = (idle + tell) * C[0], ts = t + off * C[0];
      const f0 = t / tp - Math.floor(t / tp), i0 = Math.min(n - 1, Math.max(0, Math.ceil((1 - f0) * n) - 1));
      let styled = false;
      for (let part = 1; part <= 3; part++) {
        for (let q = 0; q < n; q++) {
          const i = (i0 - q + n) % n, f = t / tp + i / n, u = f - Math.floor(f);
          let c = always ? 0 : (ts - u * tp) % p;
          if (c < 0) c += p;
          const born = always ? JET_ACTIVE : c < c0 ? JET_IDLE : c < c1 ? JET_TELL : JET_ACTIVE;
          if (born === JET_IDLE || (born === JET_TELL && u > 0.25)) continue;
          // (half the soft points' fan, on a slower wave: a puff stays within reach of the next one out to the tip)
          const along = u * len, wob = Math.sin(WP[i] + u * 2.5) * along * J.spread * 0.5;
          if (!styled) { b.style(PSTY); styled = true; }
          const r = u < 0.2 ? PR[0] : u < 0.45 ? PR[1] : u < 0.72 ? PR[2] : u < 0.93 ? rTaper : rEnd;
          stampPuff(b, Math.round(x + dx * along - dy * wob), Math.round(y + dy * along + dx * wob - J.rise * u * u),
            r < rLink ? rLink : r, u < 0.84 ? 0 : u < 0.93 ? 1 : 2,
            ramp[0], ramp[Math.min(1, nc0 - 1)], ramp[nc0 - 1], lightX, PH[i], part);
        }
      }
    },

    reset() { kit.state = JET_IDLE; kit.pushed = 0; C[3] = 0; stat[0] = stat[1] = 0; },
  };
  return onPlane(kit, o.plane, x, y);
}

// ---- stepped pixel puffs ----------------------------------------------------------------------------------------

/** radius px of a puff step from a soft-point size */
const puffR = (/** @type {number} */ size) => Math.max(1, Math.round(size * 0.8));

// A CONNECTED COLUMN: neighbouring puffs overlap by half when the px between their centres stay under LINK × the
// smaller radius (an even stem, no beads). TRAVEL0 is the fastest a puff of createPuffs moves, in lengths per life
// (its path is u (1.2 − 0.2 u)).
const LINK = 1, TRAVEL0 = 1.2;
/** puffs a path of `len` px needs so that each overlaps the next at radius r. @param {number} len @param {number} r @param {number} [k] */
const linkCount = (len, r, k = 1) => Math.max(3, Math.ceil((k * len) / (LINK * Math.max(1, r))));
/** the least radius at which n puffs on `len` px still overlap. @param {number} len @param {number} n @param {number} [k] */
const linkRadius = (len, n, k = 1) => Math.max(1, Math.ceil((k * len) / (LINK * Math.max(1, n))));

/** A stepped disc of radius r (whole px) from three rects: a bar, the inscribed square, a post. @param {any} b */
function blob(b, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ r, /** @type {number} */ c) {
  if (r <= 1) { b.rect(cx - 1, cy - 1, 2, 2, c); return; }
  const a = Math.round(r * 0.29), q = Math.min(r - 1, Math.round(r * 0.62));
  b.rect(cx - r, cy - (r - q), 2 * r, 2 * (r - q), c);
  b.rect(cx - (r - a), cy - (r - a), 2 * (r - a), 2 * (r - a), c);
  b.rect(cx - (r - q), cy - r, 2 * (r - q), 2 * r, c);
}

/**
 * One stepped pixel puff at whole px. thin 0 = whole: a base in the shade tone, the body a step smaller and moved
 * toward the light, a lit cap on it (a blob from r 4, a 2 × 3 px patch at r 3; a puff under r 3 is flat: one tone, no
 * single lit px). thin 1 = breaking: two smaller blobs, no cap. thin 2 = loose blocks.
 * `part` draws one layer of it, so a column of puffs is shaded as ONE mass (every base, then every body, then every
 * cap): 1 = the shade base, 2 = the body (and a breaking puff), 3 = the lit cap; 0 = all of it at once.
 * `lone`: a whole puff that stands on its own (no neighbour overlaps it) is a small LUMPY CLOUD: two lobes side by
 * side with a shaded underside and a third lobe on top that carries the light; never a disc with a base and a cap
 * (that is a ball).
 * @param {any} b the batch @param {number} x @param {number} y @param {number} r @param {number} thin
 * @param {number} cLit @param {number} cBody @param {number} cShade @param {number} lx −1 | 1 @param {number} ph 0..TAU
 * @param {number} [part] @param {boolean} [lone]
 */
function stampPuff(b, x, y, r, thin, cLit, cBody, cShade, lx, ph, part = 0, lone = false) {
  const k = ((ph * 0.6366) | 0) & 3;                                     // one of four layouts, fixed per puff
  if (thin !== 0 && (part === 1 || part === 3)) return;                  // a breaking puff is body only
  if (lone && thin === 0 && r >= 2) {
    // (lobes of 0.7 r, their centres r − that apart: they overlap, and the cloud is as wide as the disc it replaces)
    const h = Math.max(1, Math.round(r * 0.7)), g = Math.max(1, r - h), sx = (k & 1) ? 1 : -1, up = g + ((k & 2) ? 1 : 2), dn = Math.max(1, Math.round(r * 0.25));
    if (part <= 1) { blob(b, x - sx * g, y + dn, h, cShade); blob(b, x + sx * g, y + dn + 1, h, cShade); }   // the underside: two lobes in shade
    if (part === 0 || part === 2) { blob(b, x - sx * g, y, h, cBody); blob(b, x + sx * g, y + 1, h, cBody); blob(b, x + sx * g, y - up, Math.max(1, h - 1), cBody); }
    if ((part === 0 || part === 3) && h >= 2) b.rect(x + sx * g - (lx < 0 ? h - 1 : 0), y - up - h + 2, h - 1, Math.max(1, (h - 1) >> 1), cLit);   // light on the top lobe, on its lit side
    return;
  }
  if (thin === 2) {
    b.rect(x - r + (k & 1), y - (r >> 1), 2, 2, cBody);
    b.rect(x + (r >> 1), y - r + (k >> 1), 2, 2, cBody);
    if (r >= 3) b.rect(x - 1, y + (r >> 1) - 1, 2, 2, cShade);
    return;
  }
  if (thin === 1) {
    const h = Math.max(1, Math.round(r * 0.55)), g = r - h;
    blob(b, x - g, y + ((k & 1) ? g : 0), h, cShade === cBody ? cBody : (k & 2) ? cShade : cBody);
    blob(b, x + g, y - g, h, cBody);
    return;
  }
  const o = r >= 3 ? Math.max(1, Math.round(r * 0.25)) : 0;
  if (o === 0) { if (part !== 1 && part !== 3) blob(b, x, y, r, cBody); return; }
  const s = Math.max(1, Math.round(o * 0.7));
  if (part <= 1) blob(b, x, y, r, cShade);
  if (part === 0 || part === 2) blob(b, x + lx * s, y - s, r - o, cBody);
  if (part === 1 || part === 2) return;
  if (r >= 4) blob(b, x + lx * 2 * s, y - 2 * s, Math.max(1, Math.round(r * 0.45)), cLit);
  else b.rect(x + lx * s - (lx < 0 ? 1 : 0), y - s - 1, 2, r, cLit);     // (r px tall: in a column the caps of neighbours join into one streak, not a ladder of dashes)
}

/** per preset: life s, px the column rises, radii of the growing steps, px it leans at full wind, px of side
 *  wobble, the share of its life a puff grows for (then it tapers and thins), neutral greys [lit, body, shade].
 *  (No rate: the kit takes as many puffs as keep the column connected.) */
const PUFFS = /** @type {Record<string, { life: number, len: number, sizes: number[], lean: number, wob: number, grow: number, colors: number[] }>} */ ({
  smoke: { life: 3.2, len: 54, sizes: [2, 3, 5, 6], lean: 22, wob: 3, grow: 0.62, colors: [0xb0b0b0, 0x8c8c8c, 0x6a6a6a] },
  steam: { life: 1.6, len: 34, sizes: [2, 3, 4], lean: 14, wob: 2, grow: 0.5, colors: [0xffffff, 0xe8e8e8, 0xc0c0c0] },
});
/** the presets of createPuffs */
export const PUFF_PRESETS = Object.freeze(Object.keys(PUFFS));

/**
 * A column of STEPPED PIXEL PUFFS from a point: chimney smoke, a kettle's or a vent's steam, a funnel, a censer, dust
 * off a grinder. Each puff is an opaque blob of whole-px rects (stampPuff above) that leaves the source small, grows
 * through `sizes` (2–4 radii) while it rises and slows, then TAPERS: it steps back down through the sizes, breaks
 * into two smaller blobs, then into loose blocks, and is gone. Without `rate` the column is ONE CONNECTED MASS at
 * every frame size: the kit takes as many puffs as keep each one overlapping the next (48 at most; on a path too
 * long for that the smallest radii are raised until they do), their side wobble runs along the column as one
 * wave, and the whole column is shaded as one body (shade silhouette, body, lit caps). A `rate` you give makes it
 * DENSER, never sparser: under what keeps the column connected (1.2 × len / (the smallest radius × life) puffs a
 * second: about 10 for smoke, 13 for steam) the kit takes that instead. Puffs that are meant to come apart (a chuffing
 * stack, a signal) are `apart: true`: then `rate` is kept as given (default: a quarter of the connected count) and each
 * puff is a small lumpy cloud of its own (three lobes, the underside in shade). Closed-form (a puff's place is a function of its age), it leans with the wind and wobbles a
 * px or two; `on = false` lets the puffs in the air finish and starts no new ones. Drawn with the BATCH (kit.draw):
 * opaque G-buffer px at `z`, non-occluding, lit by the scene like anything else, so smoke in shade is dark and smoke in
 * a beam is bright with no alpha anywhere. Give it `colors` [lit, body, shade] from your ramp (one or two entries
 * work: flatter puffs). On a background plane (`plane`: live/core.js) x, y, len and the sizes are that layer's px and
 * the manager draws it at the plane's depth; scripts/rigid.mjs passes with it on screen.
 * @param {{ x: number, y: number, preset?: string, colors?: ArrayLike<number>, dir?: number, len?: number, rate?: number,
 *   life?: number, sizes?: ArrayLike<number>, lean?: number, wobble?: number, grow?: number, light?: number, z?: number,
 *   emis?: number, front?: boolean, wind?: number, seed?: number, apart?: boolean,
 *   plane?: import('../live/core.js').PlaneOpts | import('../live/core.js').Plane | null }} o
 *   preset smoke | steam · dir degrees (−90 = up) · len px a puff travels · rate puffs / s (rate × life puffs alive,
 *   at most 48, and never fewer than keep the column connected: ceil(1.2 × len / the smallest radius) alive, 25 … 33
 *   for smoke and 16 … 21 for steam by frame size, which is also the default) · apart: true = separate puffs, `rate`
 *   as given · life s ·
 *   sizes radii px, small → big · lean px at the tip in a full wind (0 = none) · wobble px · grow 0..1 · light −1 | 1
 *   the side of the lit cap (−1) · z (just in front of the props) · emis 0..255 (steam over a fire; 0) · front: draw
 *   in pass 1 (over the actors) · wind: a fixed wind −1..1 instead of the scene's
 * @returns {LiveKit & { on: boolean, alive: number }} alive: puffs in the air this tick
 */
export function createPuffs(o) {
  const name = o.preset ?? 'smoke', D0 = PUFFS[name];
  if (!D0) throw new Error(`createPuffs: no preset "${name}" (have: ${PUFF_PRESETS.join(', ')})`);
  // the table is px at 640 x 360: the rise, the lean, the wobble and the radii follow the frame (never under 1 px)
  const UK = scaleOf(/** @type {any} */ (o).unit).k;
  const D = UK === 1 ? D0 : { ...D0, len: D0.len * UK, lean: D0.lean * UK, wob: Math.max(1, D0.wob * UK), sizes: D0.sizes.map((v) => Math.max(1, Math.round(v * UK))) };
  const x = Math.round(o.x), y = Math.round(o.y), len = o.len ?? D.len, life0 = Math.max(0.2, o.life ?? D.life);
  const a = (o.dir ?? -90) * DEG, dx = Math.cos(a), dy = Math.sin(a), lean = o.lean ?? D.lean, wob = o.wobble ?? D.wob;
  const grow = Math.min(0.95, Math.max(0.05, o.grow ?? D.grow)), lightX = (o.light ?? -1) < 0 ? -1 : 1, pass0 = o.front ? 1 : 0;
  const sz = Int8Array.from(o.sizes && o.sizes.length ? o.sizes : D.sizes, (v) => Math.max(1, Math.min(48, Math.round(v)))), ns = sz.length;
  // puffs alive: as many as keep each puff overlapping the next along the path (more when a higher rate asks for
  // them), and on a path too long for 48 of them the least radius that still does. apart: the rate as given
  const linked = o.apart !== true, rmin = Math.min(sz[0], sz[ns - 1]), need = linkCount(len, rmin, TRAVEL0);
  const asked = o.rate === undefined ? (linked ? need : need / 4) : o.rate * life0;
  const n = Math.max(1, Math.min(48, Math.round(linked ? Math.max(need, asked) : asked)));
  const rLink = linked ? linkRadius(len, n, TRAVEL0) : 0, rmax = Math.max(sz[ns - 1], rLink);
  const src = o.colors && o.colors.length ? o.colors : D.colors, nc = src.length;
  const cLit = src[0], cBody = src[Math.min(1, nc - 1)], cShade = src[Math.min(2, nc - 1)];
  const STY = makeStyle({ z: o.z || Z.PROP - 0.02, occ: 0, emis: o.emis ?? 0 });
  const PH = new Float32Array(n), WP = new Float32Array(n), stat = new Float32Array(2);
  const rng = makeRng(instSeed(x, y, (o.seed ?? 0) + 0x9f1));
  for (let i = 0; i < n; i++) PH[i] = rng() * TAU;
  // the side wobble is ONE wave along the column: its phase runs a whole number of times round the ring of puffs,
  // so a puff and the next are never thrown to opposite sides (PH stays each puff's own layout)
  const wp0 = rng() * TAU, wm = Math.max(1, Math.round(n / 16));
  for (let i = 0; i < n; i++) WP[i] = wp0 + (TAU * wm * i) / n;
  // S: life for the loop it was snapped for, that loop, on-since, off-since, the wind this tick (−1..1)
  const S = new Float64Array(5);
  S[0] = life0; S[1] = -1; S[2] = -1e9; S[3] = -2e9;
  const pad = rmax + wob + 2, ex = dx * len, ey = dy * len;
  const bx = Math.min(x, x + ex) - pad - Math.abs(lean), by = Math.min(y, y + ey) - pad;
  let wasOn = true;
  const kit = {
    kind: 'puffs', bounds: new Float32Array([bx, by, Math.abs(ex) + 2 * pad + 2 * Math.abs(lean), Math.abs(ey) + 2 * pad]),
    count: n, reactive: false, stat, on: true, alive: 0,
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const T = ctx.v[CLOOP], t = ctx.v[CT];
      if (S[1] !== T) { S[1] = T; S[0] = T > 0 ? snapPeriod(life0, T) : life0; }
      if (kit.on !== wasOn) { wasOn = kit.on; if (kit.on) S[2] = t; else S[3] = t; }
      S[4] = o.wind !== undefined ? o.wind : ctx.wind ? ctx.wind.at(x, y) : 0;
      stat[0] = kit.on ? (len / S[0]) * dt : 0;
    },
    /** @param {any} b r.batch (the manager's offset batch on a plane) @param {LiveCtx} ctx @param {0|1} [pass] */
    draw(b, ctx, pass = 0) {
      if (pass !== pass0) return;
      const T = ctx.v[CLOOP], t0 = ctx.v[CT], t = T > 0 ? t0 - Math.floor(t0 / T) * T : t0, life = S[0], w = S[4];
      const f0 = t / life - Math.floor(t / life), i0 = Math.min(n - 1, Math.max(0, Math.ceil((1 - f0) * n) - 1));
      let m = 0;
      // three passes, so the column is shaded as one mass: every shade base, then every body, then every lit cap
      for (let part = 1; part <= 3; part++) {
        for (let q = 0; q < n; q++) {                                     // oldest first: the young ones at the source on top
          const i = (i0 - q + n) % n, f = t / life + i / n, u = f - Math.floor(f);
          if (T > 0) { if (!kit.on) continue; }
          else { const tb = t0 - u * life; if (kit.on ? tb < S[2] && tb >= S[3] : tb >= S[3] || tb < S[2]) continue; }
          const e = u * (TRAVEL0 - (TRAVEL0 - 1) * u), sw = Math.sin(WP[i] + u * 5) * wob * u;
          const px = Math.round(x + dx * len * e - dy * sw + w * lean * u * u), py = Math.round(y + dy * len * e + dx * sw);
          if (part === 1 && m++ === 0) b.style(STY);
          // it grows through the sizes, then steps back down through them (the taper) and breaks up at the tip
          let r, thin = 0;
          if (u < grow) r = sz[Math.min(ns - 1, ((u / grow) * ns) | 0)];
          else { const v = (u - grow) / (1 - grow); r = sz[Math.max(0, ns - 1 - ((v * ns) | 0))]; thin = v < 0.45 ? 0 : v < 0.8 ? 1 : 2; }
          stampPuff(b, px, py, r < rLink ? rLink : r, thin, cLit, cBody, cShade, lightX, PH[i], part, !linked);
        }
      }
      kit.alive = m;
    },
    reset() { S[2] = -1e9; S[3] = -2e9; S[4] = 0; wasOn = true; kit.on = true; kit.alive = 0; stat[0] = stat[1] = 0; },
  };
  return onPlane(kit, o.plane, x, y);
}
