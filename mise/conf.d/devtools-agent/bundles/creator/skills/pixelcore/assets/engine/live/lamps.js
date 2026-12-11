// @ts-check
// live/lamps — a lamp with a life: it is lit by someone coming near, by an event, by a fuse that travels, it burns
// for a while, gutters and goes out; its light comes up over 12 ticks and its spill on the layers behind follows.
//
//   const lamp = life.add(createLamp({ x: 420, y: 96, color: 0xffc890, radius: 90, preset: 'wall', lit: false,
//     proximity: { radius: 70 }, spill: { w: 120, h: 90 } }));
//   lamp.ignite(); lamp.douse(); lamp.lit; lamp.level; lamp.state      // also driven by igniteOn / douseOn events
//
// States: OFF -> (fuse: timer.delay + distance / timer.travel) -> KINDLING (12 ticks) -> LIT -> GUTTER -> SPENT (a
// timer ran out; back to OFF after timer.rearm s, never when rearm is unset) or OFF (doused). Events on ctx.events:
// 'lamp:lit' when it catches, 'lamp:out' when it is dark; payload { id, x, y, lamp } (one reused object: copy what
// you keep).
//
// Light rules this kit keeps (references/light.md §8, §10):
// - the CAST light is steady: it breathes <= 1 % in held thirds (FLICKER[model].breath); kindle and gutter change it
//   in steps. What swings (flame flicker, a pulse, a strobe, a dropout) is a SECOND light with `gi: 0`, so no bounce
//   boils the room; a flame's swing is +-10 % of a 30 % share in 6 held steps a second.
// - no glow disc in the air: the bloom comes from emissive pixels (the optional flame below, the caller's bob, or
//   baked emitter rects switched through `switch`).
// - the spill on the layers behind (`areas`, a SpillArea read by life.areas(env)) is anchored at the lamp's own
//   x, y — never at the swinging bob it may `follow` — and only its level changes, in eighths. Rigid.
// - a lamp's state is a function of scene time and events, never of the camera: it sets `always` (the manager steps
//   it when it is culled too), subscribes to igniteOn / douseOn in attach(ctx) (life.add calls it; without a
//   manager pass `events`), and steps its baked emitter rects in sync(r) (life.lights calls it for every lamp).
// - with ctx.v[CLOOP] > 0 every period snaps to the loop and the flicker steps come from stepFlicker: seamless.
// - `fixture` draws what holds the light ('bracket' on a wall, 'post' on the ground, 'lantern' alone): a small frame in
//   your tones and a GLASS whose colour and glow step with the lamp's level (dark glass when it is out; four tones,
//   lampGlass(color) by default). The glass glows and blooms and casts nothing (`emisGI: 0`); the cast light is the
//   lamp's own. A lamp with a fixture draws no loose flame unless `flame: true`.
// - `daylight: true` (or 0..1): a lamp under a lit sky. Its light, reach and spill are scaled by DAYLIGHT (a small
//   warm pool near the glass): at noon a lamp is a coloured object, not a light. A day lamp is also `soft` (the
//   renderer's light without a core: flat on top, no hot centre that turns a face passing under it into a blob),
//   `warm` (its cast colour is deepened, DAYLIGHT.warm: beside a bright key a pool reads by its hue, not by its
//   value) and its glass glows less (DAYLIGHT.glass: 210 blooms to white by day). `cap`: the most the lamp ever
//   casts, main + swing, whatever `intensity` says (preset `day`: DAYLIGHT.cap; under a key near 1.5 a figure's face
//   keeps its tones at that level). Your own `soft`, `warm`, `cap` and `fixture.emissive` win.
// - PALETTE. Everything a lamp draws is in `lamp.tones` (frame, the four glass tones, the hot core, the flame): put
//   them in the scene's palette (buildPalette({ colors: lamp.tones })), or go the other way and give the lamp the
//   palette (`palette`: the array of 0xRRGGBB you build the LUT from): the glass, its core and the flame are then
//   CHOSEN FROM it (lampGlass(color, palette): the nearest by hue first, each step darker than the next), so nothing
//   the lamp draws snaps to a neighbour's cream.
// - `plane` (live/core.js): the lamp lives in a background or fore plane's own layer px. Behind the play plane it
//   casts NO engine light (lights() returns 0, `casts` is false and it takes no light slot: its light there is the
//   glass and, if you give one, its spill, anchored so the pool sits on the lamp in its own plane); in front it casts
//   from where it is drawn. Proximity is off. The plane is read from `kit.plane` at every call, so the three ways to
//   put a lamp on a plane agree: its own `plane` option, life.add(lamp, { plane }) and being carried (a drifter, a
//   bobber or a hanger hands its plane to what it carries).
// Mutable floats live in one Float32Array; update / lights / draw allocate nothing and hash nothing.

import { hexToLinear } from '../core/math.js';
import { frameScale, scaleOf, scaleTable } from '../core/scale.js';
import { hexToOklab } from '../gfx/palette.js';
import { snapPeriod } from '../core/period.js';
import { createFlicker } from '../anim/rig.js';
import { stepFlicker, seamSteps } from '../paint/clock.js';
import { createEmitterSwitch } from '../gfx/arealight.js';
import { makeStyle } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';
import { instSeed, onPlane, createPlane, CT, CVW, CVH, CLOOP, DSTRIDE, D_BODY } from './core.js';

/** @typedef {import('./core.js').LiveCtx} LiveCtx @typedef {import('./core.js').SpillArea} SpillArea */

/**
 * Light models. `base`: the steady share of the intensity (the main light; it carries the GI). `breath`: +- share of
 * the main light, one cycle per `breathS` s, held in thirds. `share`: the swinging share, a second light with gi 0 and
 * radius x `reach`, following `wave` at `hz`: 'step' = 1 +- amp in hashed held steps, 'sine' = 0..1 in 8 held levels,
 * 'drop' = 1 with hashed dropouts to `amp` (kept for `duty` of the steps), 'square' = 1 for `duty` of each cycle.
 * @type {Readonly<Record<string, { base: number, breath: number, breathS: number, share: number, wave: string,
 *   hz: number, amp: number, reach: number, duty: number }>>}
 */
export const FLICKER = Object.freeze({
  steady: { base: 1, breath: 0.006, breathS: 5.2, share: 0, wave: 'none', hz: 0, amp: 0, reach: 1, duty: 1 },
  flame: { base: 1, breath: 0.006, breathS: 5.2, share: 0.3, wave: 'step', hz: 6, amp: 0.1, reach: 0.45, duty: 1 },
  gutter: { base: 0.4, breath: 0, breathS: 5.2, share: 0.6, wave: 'drop', hz: 5, amp: 0.5, reach: 0.7, duty: 0.6 },
  pulse: { base: 0.4, breath: 0, breathS: 5.2, share: 0.6, wave: 'sine', hz: 1 / 2.4, amp: 0, reach: 1, duty: 1 },
  neon: { base: 0.65, breath: 0, breathS: 5.2, share: 0.35, wave: 'drop', hz: 12, amp: 0.25, reach: 1, duty: 0.94 },
  strobe: { base: 0, breath: 0, breathS: 5.2, share: 1, wave: 'square', hz: 2, amp: 0, reach: 1, duty: 0.5 },
});

/** @type {Record<string, Record<string, any>>} */
const PRESETS = {
  wall: { model: 'flame', radius: 80 },
  hanging: { model: 'flame', radius: 64 },
  beacon: { model: 'pulse', radius: 110, important: true },
  timed: { model: 'flame', lit: false, timer: { duration: 8, gutter: 1.5, rearm: 2 } },
  remote: { model: 'steady', lit: false, timer: { delay: 0.2, travel: 240 } },
  day: { model: 'flame', radius: 80, daylight: true, cap: 0.3 },
};

/**
 * What `daylight: 1` multiplies a lamp by: cast intensity, radius, spill size, spill gain, GI share, the glow of a
 * fixture's glass. `warm`: how far the cast colour is deepened (0 = as given). `cap`: the most the `day` preset casts
 * (main + swing).
 */
export const DAYLIGHT = Object.freeze({ intensity: 0.4, radius: 0.6, spill: 0.5, spillGain: 0.45, gi: 0.5, glass: 0.65, warm: 0.5, cap: 0.3 });

/**
 * Fixture presets, px: `w` x `h` the lantern box round the light point (the glass is its middle), `arm` the length of
 * a wall arm above it (toward `side`: -1 = the wall is on the left), `post` the height of a post below it.
 * @type {Readonly<Record<string, { w: number, h: number, arm: number, post: number }>>}
 */
export const FIXTURES = Object.freeze({
  bracket: { w: 5, h: 7, arm: 5, post: 0 },
  post: { w: 5, h: 7, arm: 0, post: 22 },
  lantern: { w: 6, h: 8, arm: 0, post: 0 },
});
/** glow of the glass at each of its four steps (0 = out) */
const GLASS_EMIS = [0, 90, 150, 210];

const sc = (/** @type {number} */ c, /** @type {number} */ f) =>
  (Math.min(255, Math.round(((c >> 16) & 255) * f)) << 16) | (Math.min(255, Math.round(((c >> 8) & 255) * f)) << 8) | Math.min(255, Math.round((c & 255) * f));
/** c toward white by t */
const mixW = (/** @type {number} */ c, /** @type {number} */ t) =>
  (Math.round(((c >> 16) & 255) + (255 - ((c >> 16) & 255)) * t) << 16) | (Math.round(((c >> 8) & 255) + (255 - ((c >> 8) & 255)) * t) << 8) | Math.round((c & 255) + (255 - (c & 255)) * t);
/** how much more a difference in hue / chroma counts than one in lightness when a lamp tone is chosen from a palette */
const HUE_WEIGHT = 4;
/**
 * The palette colour for a wanted tone: the nearest in Oklab with hue and chroma weighted over lightness (a warm
 * glass takes the palette's warm tone, not a cream that happens to be as light), among those darker than `under`
 * (an Oklab L; 2 = any) and not in `used`. -1 when the palette has none.
 * @param {ArrayLike<number>} palette 0xRRGGBB @param {number} want @param {number} [under] @param {number[]} [used]
 */
function fromPalette(palette, want, under = 2, used) {
  const w = hexToOklab(want);
  let best = -1, bd = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const c = palette[i];
    if (used && used.includes(c)) continue;
    const q = hexToOklab(c);
    if (q[0] >= under) continue;
    const d = (q[0] - w[0]) * (q[0] - w[0]) + HUE_WEIGHT * ((q[1] - w[1]) * (q[1] - w[1]) + (q[2] - w[2]) * (q[2] - w[2]));
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
/**
 * The four tones of a lantern glass from the colour it has when lit: [out, low, mid, full] (0xRRGGBB). Pick one by
 * glassStep(lamp.level) when you draw your own lantern. With `palette` (the scene's colours, 0xRRGGBB) the four are
 * CHOSEN FROM IT: full = the palette's tone nearest `color` by hue, then each step the nearest darker one, so the
 * glass never snaps to a tone of another material; a palette with fewer than four fitting tones repeats one.
 * @param {number} color 0xRRGGBB @param {ArrayLike<number> | null} [palette] @returns {number[]}
 */
export function lampGlass(color, palette) {
  const d = sc(color, 0.26), g = Math.round((((d >> 16) & 255) + ((d >> 8) & 255) + (d & 255)) / 3);
  const out = (Math.round((((d >> 16) & 255) + g) / 2) << 16) | (Math.round((((d >> 8) & 255) + g) / 2) << 8) | Math.round(((d & 255) + g) / 2);
  const raw = [out, sc(color, 0.58), sc(color, 0.82), color];
  if (!palette || !palette.length) return raw;
  /** @type {number[]} */ const got = [0, 0, 0, 0], used = [];
  for (let i = 3, under = 2; i >= 0; i--) {
    const c = fromPalette(palette, raw[i], under, used);
    got[i] = c < 0 ? (i < 3 ? got[i + 1] : fromPalette(palette, raw[i])) : c;
    used.push(got[i]); under = hexToOklab(got[i])[0];
  }
  return got;
}
/** a flame's three tones [edge, body, core] chosen from a palette round the lamp's colour */
const flameFrom = (/** @type {ArrayLike<number>} */ pal, /** @type {number} */ c) => [fromPalette(pal, sc(c, 0.7)), fromPalette(pal, c), fromPalette(pal, mixW(c, 0.6))];
/**
 * Every colour a lantern of this lit colour draws that is not its frame: the four glass tones and the hot core. Add
 * them to the scene's palette (buildPalette({ colors: lampTones(0xff8a30) })); `lamp.tones` is the same for a lamp
 * that exists, with its frame and flame.
 * @param {number} color 0xRRGGBB @param {ArrayLike<number> | null} [palette] @returns {number[]}
 */
export function lampTones(color, palette) {
  const gl = lampGlass(color, palette), hot = palette && palette.length ? fromPalette(palette, mixW(gl[3], 0.45)) : mixW(gl[3], 0.45);
  return [...gl, hot];
}
/** Step 0..3 of a glass for a lamp level 0..1: 0 out, 1 catching (< 0.5), 2 coming up, 3 fully lit. @param {number} level */
export const glassStep = (level) => (level <= 0 ? 0 : level < 0.5 ? 1 : level < 1 ? 2 : 3);

export const LAMP_OFF = 0, LAMP_KINDLING = 1, LAMP_LIT = 2, LAMP_GUTTER = 3, LAMP_SPENT = 4;
/** ticks the light takes to come up */
const KINDLE = 12;
const TAU = Math.PI * 2;
/** countdowns end this close to 0 (they run in float32: 60 ticks of 1/60 s must be one second, not 61 ticks) */
const EPS = 1e-4;
// slots of a lamp's float state
const X = 0, Y = 1, K = 2, RK = 3, WAIT = 4, LEFT = 5, GUT = 6, GLEN = 7, ARM = 8, HOLD = 9, FLICK = 10, MAIN = 11,
  SWING = 12, NF = 13;
const STATE = 0, TICKS = 1, SPEND = 2, NI = 3;

/**
 * @typedef {Object} LampOpts
 * @property {number} x  @property {number} y   the lamp (and the fixed anchor of its spill), world px
 * @property {number | ArrayLike<number>} [color]   0xRRGGBB or linear [r, g, b] (white)
 * @property {number} [radius] 80  @property {number} [intensity] 1  @property {string | number} [kind] 'point'
 * @property {string} [model] a FLICKER name ('steady')  @property {boolean} [lit] true
 * @property {string} [preset] wall | hanging | beacon | timed | remote | day (your fields win)
 * @property {string[]} [igniteOn] event names that light it  @property {string[]} [douseOn] ... that put it out
 * @property {(payload: any) => boolean} [when] filter for those events
 * @property {{ radius: number, hold?: number }} [proximity] a body (ctx.dist) within `radius` lights it; with `hold`
 *   (s) it goes out that long after the last body left
 * @property {ArrayLike<number> | { x: number, y: number }} [follow] the light's position, read every tick (a hanger's
 *   `tip`); the spill stays at x, y
 * @property {{ delay?: number, travel?: number, duration?: number, rearm?: number, gutter?: number }} [timer]
 *   delay s before it catches; travel px/s: + distance to the event's { x, y } / travel (lamps lit in turn);
 *   duration s lit (0 = for good); gutter s of guttering before it is out (1.2); rearm s before it can be lit again
 * @property {{ layer: any, rects: ReadonlyArray<{ x: number, y: number, w: number, h: number }>, off?: number,
 *   steps?: number }} [switch] baked emitter rects that come on with the lamp (createEmitterSwitch, 4 steps)
 * @property {{ w: number, h: number, shape?: 'pool'|'column', gain?: number, dx?: number, dy?: number,
 *   color?: number | ArrayLike<number>, falloff?: any, onMaterial?: any }} [spill] light on the layers behind (a
 *   SpillArea centred on x + dx, y + dy, on every layer behind the play plane; falloff / onMaterial are handed to
 *   the renderer as given)
 * @property {number} [gi] the main light's GI share (1)  @property {boolean} [soft]  @property {boolean} [important]
 * @property {string} [name]  @property {any} [id]  @property {number} [seed]  @property {number} [fade] douse time s (0.2)
 * @property {boolean} [flame] draw a small flame at the light (default: model flame / gutter without follow or switch)
 * @property {number[]} [colors] flame ramp dark -> bright, 0xRRGGBB (greys)  @property {number} [z]
 * @property {number} [front] 1 = draw the flame in pass 1  @property {any} [events] a bus for a lamp used without a manager
 * @property {string | { preset?: string, w?: number, h?: number, arm?: number, post?: number, side?: number,
 *   colors?: number[], glass?: number | number[], emissive?: number }} [fixture] a drawn holder: 'bracket' | 'post' |
 *   'lantern' (FIXTURES) or its fields; side -1 | 1 (the wall of a bracket; -1); colors [dark, mid, light] of the
 *   frame (greys); glass: its lit colour or four tones out -> full (default: from `color`, else greys); emissive: the
 *   glow of the full step (210)
 * @property {boolean | number} [daylight] true / 0..1: scale the light, reach and spill by DAYLIGHT (a lamp by day);
 *   it is then soft, warm and its glass glows less unless you say otherwise (see the header)
 * @property {number | false} [cap] the most it casts, main + swing (preset day: DAYLIGHT.cap; false = none)
 * @property {number} [warm] 0..1.5: deepen the cast colour (each channel to the power 1 + warm; daylight: DAYLIGHT.warm)
 * @property {ArrayLike<number>} [palette] the scene's colours, 0xRRGGBB: the glass, its core and the flame are chosen from them
 * @property {import('./core.js').PlaneOpts | import('./core.js').Plane} [plane] live in a plane's layer px (see the header)
 * @property {[number, number]} [view] the view size for a plane lamp's spill anchor without a manager (the ambient frame)
 */

/** @param {number | ArrayLike<number> | undefined} c @param {Float32Array} out */
function linear(c, out) {
  const v = typeof c === 'number' ? hexToLinear(c) : c;
  out[0] = v ? v[0] : 1; out[1] = v ? v[1] : 1; out[2] = v ? v[2] : 1;
  return out;
}

/**
 * @param {LampOpts} opts
 * @returns {import('./core.js').LiveKit & { state: number, lit: boolean, level: number, flick: number, x: number,
 *   y: number, radius: number, pos: Float32Array, areas: SpillArea[] | undefined, model: string, important: boolean,
 *   ignite: (quiet?: boolean, fromX?: number, fromY?: number) => boolean, douse: (quiet?: boolean) => boolean,
 *   moveTo: (x: number, y: number) => void, lights: (r: any, ctx?: LiveCtx) => number, always: boolean,
 *   attach: (ctx: LiveCtx) => void, sync: (r: any, ctx?: LiveCtx) => void }}
 */
export function createLamp(opts) {
  const UK = scaleOf(opts.unit).k, pre0 = opts.preset ? PRESETS[opts.preset] : null;
  const pre = pre0 ? scaleTable(pre0, ['radius'], UK) : null;       // a preset's reach follows the frame (core/scale.js)
  if (opts.preset && !pre) throw new Error(`createLamp: no preset "${opts.preset}" (have: ${Object.keys(PRESETS).join(', ')})`);
  /** @type {LampOpts} */
  const o = { ...pre, ...opts };
  const tm = { ...(pre && pre.timer), ...opts.timer };
  if (pre && pre.timer && pre.timer.travel && !(opts.timer && opts.timer.travel !== undefined)) tm.travel = pre.timer.travel * UK;
  const day = o.daylight === true ? 1 : Math.min(1, Math.max(0, +(o.daylight ?? 0) || 0));
  const dayK = (/** @type {number} */ k) => 1 + (k - 1) * day;
  const M0 = FLICKER[o.model ?? 'steady'] || FLICKER.steady, capv = typeof o.cap === 'number' && o.cap > 0 ? o.cap : Infinity;
  // the cap holds the PEAK the lamp casts: the main light at the top of its breath + the swing at the top of its wave
  const peak = M0.base * (1 + M0.breath) + M0.share * (M0.wave === 'step' ? 1 + M0.amp : 1);
  const radius = (o.radius ?? 80 * UK) * dayK(DAYLIGHT.radius), intensity = Math.min((o.intensity ?? 1) * dayK(DAYLIGHT.intensity), capv / Math.max(1e-6, peak)), seed = instSeed(o.x, o.y, o.seed ?? 0);
  const soft = o.soft ?? day >= 0.5, warm = Math.max(0, Math.min(1.5, o.warm ?? DAYLIGHT.warm * day)), pal = o.palette && o.palette.length ? o.palette : null;
  const plane0 = o.plane ? createPlane(o.plane) : null;
  const M = FLICKER[o.model ?? 'steady'] || FLICKER.steady, G = FLICKER.gutter;
  const delay = tm.delay ?? 0, travel = tm.travel ?? 0, duration = tm.duration ?? 0, rearm = tm.rearm ?? -1;
  const gutter = tm.gutter ?? (duration > 0 ? 1.2 : 0), fade = o.fade ?? 0.2;
  const prox = o.proximity || null, pr2 = prox ? prox.radius * prox.radius : 0, hold = prox ? prox.hold ?? 0 : 0;
  const follow = /** @type {any} */ (o.follow || null), fArr = !!follow && typeof follow.length === 'number';
  const S = new Float32Array(NF), I = new Int32Array(NI);
  const tab = createFlicker(seed & 0xffff), ph = (seed % 97) * 0.083;
  /** @type {Array<Float32Array | null>} */ const ltab = [null, null];
  let subscribed = false, reacted = 0;
  /** @type {any} */ let sw = null;
  const color = linear(o.color, new Float32Array(3));
  if (warm > 0) {                                            // deeper, not brighter: the strongest channel keeps its level
    const top = Math.max(color[0], color[1], color[2]);
    if (top > 0) for (let i = 0; i < 3; i++) color[i] = top * Math.pow(color[i] / top, 1 + warm);
  }
  const L = { x: 0.5, y: 0.5, color, intensity: 0.5, radius: 0.5, kind: o.kind ?? 'point', gi: (o.gi ?? 1) * dayK(DAYLIGHT.gi), soft: !!soft, important: !!o.important, name: o.name ?? '' };
  const L2 = { x: 0.5, y: 0.5, color, intensity: 0.5, radius: 0.5, kind: o.kind ?? 'point', gi: 0, soft: !!soft, important: false, name: o.name ? o.name + ':swing' : '' };
  const sp = o.spill;
  /** @type {SpillArea[] | undefined} */
  const areas = sp ? [{ x: o.x + (sp.dx ?? 0), y: o.y + (sp.dy ?? 0), w: sp.w * dayK(DAYLIGHT.spill), h: sp.h * dayK(DAYLIGHT.spill), color: sp.color === undefined ? Float32Array.from(color) : linear(sp.color, new Float32Array(3)),   // (the lamp's own colour: warmed with it by day)
    gain: (sp.gain ?? 1) * dayK(DAYLIGHT.spillGain), shape: sp.shape ?? 'pool', level: 0, falloff: sp.falloff, onMaterial: sp.onMaterial }] : undefined;
  const pay = { id: o.id ?? o.name ?? seed, x: o.x, y: o.y, lamp: /** @type {any} */ (null) };
  // fixture: frame rows [dx, dy, w, h, colour] round the light point and the glass box
  const fo = typeof o.fixture === 'string' ? { preset: o.fixture } : o.fixture || null;
  if (fo && fo.preset && !FIXTURES[fo.preset]) throw new Error(`createLamp: no fixture "${fo.preset}" (have: ${Object.keys(FIXTURES).join(', ')})`);
  const fx = fo ? { ...FIXTURES[fo.preset ?? 'lantern'], ...fo } : null;
  /** @type {Int32Array | null} */ let fr = null;
  /** @type {number[] | null} */ let glass = null;
  /** every colour the lamp draws @type {number[]} */ const tones = [];
  const gb = new Int16Array(4);
  let hot = 0;
  if (fx) {
    const w = Math.max(3, Math.round(fx.w)), h = Math.max(4, Math.round(fx.h)), side = (fx.side ?? -1) < 0 ? -1 : 1, x0 = -(w >> 1), y0 = -(h >> 1);
    const fc = fx.colors && fx.colors.length >= 3 ? fx.colors : [0x2c2c2c, 0x4a4a4a, 0x6c6c6c];
    const g = fx.glass ?? (typeof o.color === 'number' ? o.color : 0xd8d8d8);
    glass = typeof g === 'number' ? lampGlass(g, pal) : g.length >= 4 ? /** @type {number[]} */ (g) : lampGlass(g[g.length - 1], pal);
    hot = pal ? fromPalette(pal, mixW(glass[3], 0.45)) : mixW(glass[3], 0.45);
    for (let i = 0; i < 3; i++) tones.push(fc[i]);
    tones.push(glass[0], glass[1], glass[2], glass[3], hot);
    gb[0] = x0 + 1; gb[1] = y0 + 2; gb[2] = w - 2; gb[3] = h - 3;
    /** @type {number[]} */ const rows = [];
    rows.push(x0 + (w >> 1), y0, 1, 1, fc[1], x0, y0 + 1, w, 1, fc[0], x0, y0 + 2, 1, h - 3, fc[1], x0 + w - 1, y0 + 2, 1, h - 3, fc[1], x0, y0 + h - 1, w, 1, fc[0]);
    if (fx.arm > 0) {                                       // a wall plate, the arm above the cap, a hook down to it
      const a = Math.round(fx.arm), ex = side < 0 ? x0 - a : x0 + w - 1 + a, lo = Math.min(ex, x0 + (w >> 1)), hi = Math.max(ex, x0 + (w >> 1));
      rows.push(lo, y0 - 2, hi - lo + 1, 1, fc[0], x0 + (w >> 1), y0 - 1, 1, 1, fc[0], ex, y0 - 3, 1, 4, fc[1]);
    }
    if (fx.post > 0) { const q = Math.round(fx.post); rows.push(x0 + (w >> 1), y0 + h, 1, q, fc[1], x0 + (w >> 1) - 1, y0 + h + q - 1, 3, 1, fc[0], x0 + (w >> 1) - 1, y0 + h, 3, 1, fc[2]); }
    fr = new Int32Array(rows);
  }
  const flame = o.flame ?? ((M === FLICKER.flame || M === G) && !follow && !o.switch && !fx);
  const cols = o.colors && o.colors.length >= 3 ? o.colors : pal ? flameFrom(pal, typeof o.color === 'number' ? o.color : 0xd0d0d0) : [0x9a9a9a, 0xd0d0d0, 0xffffff];
  if (flame) tones.push(cols[1], cols[2]);
  const z = o.z ?? Z.PROP - 0.02, pass = (o.front ?? 0) >= 0.5 ? 1 : 0;
  const ST = [70, 130, 190, 230].map((e) => makeStyle({ z, occ: 0, emis: e, outline: null, shade: 'flat' }));
  const ST_TIP = makeStyle({ z: z - 0.002, occ: 0, emis: 200, emisGI: 0, outline: null, shade: 'flat' });
  const ST_FIX = fx ? makeStyle({ z, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' }) : null;
  const ge = fx ? (fx.emissive ?? Math.round(GLASS_EMIS[3] * dayK(DAYLIGHT.glass))) / GLASS_EMIS[3] : 1;
  const ST_GL = fx ? GLASS_EMIS.map((e) => makeStyle({ z, occ: 0, emis: Math.min(255, Math.round(e * ge)), emisGI: e > 0 ? 0 : null, outline: null, shade: 'flat' })) : null;
  /** a plane lamp's spill: the world anchor whose pool lands on the lamp's own layer px in ITS plane (the renderer's
   *  home-camera rule: layer px = X - clamp(X - view / 2, 0, range) * (1 - parallax); the far end of a scene is not known here) */
  const anchor = (/** @type {number} */ vw, /** @type {number} */ vh) => {
    const plane = kit.plane || null;
    anchored = plane; VW = vw; VH = vh;
    if (!areas) return;
    if (!plane || !plane.behind) { areas[0].x = o.x + (/** @type {any} */ (sp).dx ?? 0); areas[0].y = o.y + (/** @type {any} */ (sp).dy ?? 0); return; }
    const q = /** @type {any} */ (sp), lx = o.x + (q.dx ?? 0) + plane.ox, ly = o.y + (q.dy ?? 0) + plane.oy, X = plane.px > 0 ? (lx - vw * 0.5 * (1 - plane.px)) / plane.px : lx, Y = plane.py > 0 ? (ly - vh * 0.5 * (1 - plane.py)) / plane.py : ly;
    areas[0].x = X < vw * 0.5 ? lx : X; areas[0].y = Y < vh * 0.5 ? ly : Y;
  };
  /** the plane the spill was last anchored for, and the view it was anchored with @type {any} */
  let anchored = null, VW = o.view ? o.view[0] : frameScale().w, VH = o.view ? o.view[1] : frameScale().h;
  /** the plane changed after the lamp was built (life.add(lamp, { plane }), a carrier's plane): anchor and fit again */
  const replane = () => { anchor(VW, VH); place(); };

  // time, loop length and the last hashed step live here: a float that crosses a call is a heap number
  const V = new Float64Array(3);
  let brP = M.breathS, wvP = M.hz > 0 ? 1 / M.hz : 1;
  /** periods snapped to the loop, once per loop length (build-time work, not per tick) @param {number} T */
  const retime = (T) => { V[1] = T; brP = snapPeriod(M.breathS, T); wvP = snapPeriod(M.hz > 0 ? 1 / M.hz : 1, T); ltab[0] = ltab[1] = null; };
  /** hashed step 0..1 into V[2]: table `g` (0 = the model's rate, 1 = the gutter's); the loop tables when T > 0 @param {0|1} g */
  const step = (g) => {
    const hz = g ? G.hz : M.hz || 9, T = V[1];
    if (!(T > 0)) { V[2] = tab[Math.floor(V[0] * hz) & 63]; return; }
    let a = ltab[g];
    if (!a) {
      const n = Math.max(1, Math.round(T * hz));
      a = ltab[g] = new Float32Array(n);
      for (let s = 0; s < n; s++) a[s] = 0.5 + 0.5 * stepFlicker(s * T / n, T, hz, seed & 0xffff, 1);
    }
    V[2] = a[seamSteps(V[0], T, hz)];
  };
  const emit = (/** @type {LiveCtx | null} */ ctx, /** @type {string} */ type) => {
    const ev = (ctx && ctx.events) || o.events;
    if (!ev) return;
    pay.x = S[X]; pay.y = S[Y];
    ev.emit(type, pay);
  };
  /** @type {LiveCtx | null} */ let last = null;
  const catchFire = () => { I[STATE] = LAMP_KINDLING; I[TICKS] = 0; S[WAIT] = -1; S[K] = 0; emit(last, 'lamp:lit'); };
  const out = (/** @type {boolean} */ quiet) => {
    I[STATE] = I[SPEND] ? LAMP_SPENT : LAMP_OFF; S[ARM] = rearm; S[K] = 0; S[WAIT] = -1;
    if (!quiet) emit(last, 'lamp:out');
  };
  /** start the fuse (or catch at once) @param {number} fx @param {number} fy where the cause is (NaN = here) */
  const trigger = (fx, fy) => {
    if (I[STATE] !== LAMP_OFF || S[WAIT] >= 0) return false;
    let w = delay;
    if (travel > 0 && fx === fx && fy === fy) { const dx = fx - S[X], dy = fy - S[Y]; w += Math.sqrt(dx * dx + dy * dy) / travel; }
    reacted++;
    if (w > 0) S[WAIT] = w; else catchFire();
    return true;
  };
  const onIgnite = (/** @type {any} */ e) => { if (!o.when || o.when(e)) trigger(e && typeof e.x === 'number' ? e.x : NaN, e && typeof e.y === 'number' ? e.y : NaN); };
  const onDouse = (/** @type {any} */ e) => { if (!o.when || o.when(e)) kit.douse(); };
  const subscribe = (/** @type {any} */ ev) => {
    if (subscribed || !ev || typeof ev.on !== 'function') return;
    subscribed = true;
    for (const n of o.igniteOn || []) ev.on(n, onIgnite);
    for (const n of o.douseOn || []) ev.on(n, onDouse);
  };
  const place = () => {
    kit.bounds[0] = S[X] - radius; kit.bounds[1] = S[Y] - radius;
    if (fx) {                                                // a short-reach lamp (daylight) on a tall post: keep the holder inside
      const m = Math.max(radius, fx.h + fx.post + 4, fx.w + fx.arm + 4);
      kit.bounds[0] = S[X] - m; kit.bounds[1] = S[Y] - m; kit.bounds[2] = kit.bounds[3] = m * 2;
    }
    if (areas && !(kit.plane && kit.plane.behind)) {                                             // the spill is part of the kit: keep it inside the bounds
      const a = areas[0], x0 = Math.min(kit.bounds[0], a.x - a.w * 0.5), y0 = Math.min(kit.bounds[1], a.y - a.h * 0.5);
      kit.bounds[2] = Math.max(S[X] + radius, a.x + a.w * 0.5) - x0; kit.bounds[3] = Math.max(S[Y] + radius, a.y + a.h * 0.5) - y0;
      kit.bounds[0] = x0; kit.bounds[1] = y0;
    }
  };
  const start = () => {
    S.fill(0); I.fill(0);
    S[X] = o.x; S[Y] = o.y; S[WAIT] = -1; S[RK] = 1; S[FLICK] = 1; S[HOLD] = hold;
    if (o.lit !== false) { I[STATE] = LAMP_LIT; I[TICKS] = KINDLE; S[K] = 1; S[LEFT] = duration; }
    kit.stat[0] = kit.stat[1] = 0;
    place(); levels();
  };
  /** cast levels from the state and V (time, loop): main and swing intensity, radius factor, spill level */
  const levels = () => {
    const t = V[0], T = V[1], k = S[K], st = I[STATE], m = st === LAMP_GUTTER && I[SPEND] ? G : M, g = m === M ? 0 : 1;
    let rk = 1;                                              // the pool opens from 0.3x past 1.1x (at 70 %) to 1x
    if (st === LAMP_KINDLING) { const u = k < 0.7 ? k / 0.7 : (k - 0.7) / 0.3, sm = u * u * (3 - 2 * u); rk = k < 0.7 ? 0.3 + 0.8 * sm : 1.1 - 0.1 * sm; }
    S[RK] = rk;
    if (areas) areas[0].level = Math.round(k * 8) / 8;
    if (k <= 0) { S[MAIN] = 0; S[SWING] = 0; S[FLICK] = 1; return; }
    const br = m.breath > 0 ? Math.round(Math.sin(t * TAU / brP) * 3) / 3 : 0;
    S[MAIN] = intensity * k * m.base * (1 + br * m.breath);
    let w = 0;
    if (m.wave === 'step') { step(g); w = 1 + m.amp * (2 * V[2] - 1); }
    else if (m.wave === 'drop') { step(g); w = V[2] < m.duty ? 1 : m.amp; }
    else if (m.wave === 'sine') w = Math.round((0.5 + 0.5 * Math.sin(t * TAU / wvP)) * 8) / 8;
    else if (m.wave === 'square') { const p = t / wvP; w = p - Math.floor(p) < m.duty ? 1 : 0; }
    S[SWING] = intensity * k * m.share * w;
    if (T > 0) { step(g); S[FLICK] = 0.88 + 0.12 * V[2]; return; }
    // flickerAt(tab, t, 9, 0.88, 1), its arithmetic inline (the call would box t and the result every tick)
    const p = t * 9, i = Math.floor(p), j = i & 63;
    S[FLICK] = 0.88 + 0.12 * (tab[j] + (tab[(j + 1) & 63] - tab[j]) * (p - i));
  };

  const kit = {
    kind: 'lamp', bounds: new Float32Array([0, 0, radius * 2, radius * 2]), count: 1,
    reactive: !!(prox || (o.igniteOn && o.igniteOn.length) || (o.douseOn && o.douseOn.length)),
    stat: new Float32Array(2), areas, pos: S.subarray(X, Y + 1), radius, model: o.model ?? 'steady', important: !!o.important,
    /** the manager steps a lamp when it is culled too: fuses, timers and levels do not wait for the camera */
    always: true,
    /** the plane it lives on: its own `plane` option, life.add(lamp, { plane }) or its carrier's @type {import('./core.js').Plane | null | undefined} */
    plane: undefined,
    /** false behind the play plane: lights() submits nothing there, and the manager gives such a lamp no light slot */
    get casts() { return !(kit.plane && kit.plane.behind); },
    get state() { return I[STATE]; },
    /** giving light now (kindling, lit or guttering) */
    get lit() { return I[STATE] >= LAMP_KINDLING && I[STATE] <= LAMP_GUTTER; },
    /** 0..1: how far the light is up (kindle and gutter steps; no breath, no flicker) */
    get level() { return S[K]; },
    /** 0.88..1 for the caller's flame pixels (the shape may flicker; the cast light does not) */
    get flick() { return S[FLICK]; },
    get x() { return S[X]; }, get y() { return S[Y]; },
    /** 0..3: the step of the glass (glassStep(level)); `glass` = its colour now (0xRRGGBB; -1 without a fixture) */
    get step() { return glassStep(S[K]); },
    get glass() { return glass ? glass[glassStep(S[K])] : -1; },
    /** every 0xRRGGBB the lamp draws (frame, glass out -> full, the hot core, the flame): for the scene's palette */
    tones,
    /** Light it: `quiet` = lit at once with no event (restoring a scene); else as a touch at (fromX, fromY). */
    ignite(quiet = false, fromX = NaN, fromY = NaN) {
      if (!quiet) return trigger(fromX, fromY);
      if (kit.lit && I[STATE] !== LAMP_GUTTER) return false;
      I[STATE] = LAMP_LIT; I[TICKS] = KINDLE; I[SPEND] = 0; S[K] = 1; S[WAIT] = -1; S[LEFT] = duration; levels();
      return true;
    },
    /** Put it out over `fade` s (it can be lit again); `quiet` = dark at once with no event. */
    douse(quiet = false) {
      if (S[WAIT] >= 0) { S[WAIT] = -1; return true; }
      if (I[STATE] !== LAMP_KINDLING && I[STATE] !== LAMP_LIT) return false;
      I[SPEND] = 0; reacted++;
      if (quiet || fade <= 0) { out(quiet); levels(); } else { I[STATE] = LAMP_GUTTER; S[GUT] = fade * S[K]; S[GLEN] = fade; }
      return true;
    },
    /** Move the light (not its spill). `follow` does this by itself. */
    moveTo(/** @type {number} */ x, /** @type {number} */ y) { S[X] = x; S[Y] = y; place(); },
    /** Called by life.add(): hear igniteOn / douseOn from now on, wherever the camera is. @param {LiveCtx} ctx */
    attach(ctx) { last = ctx; subscribe(ctx.events || o.events); if (!o.view) { VW = ctx.v[CVW]; VH = ctx.v[CVH]; } replane(); },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      last = ctx;
      if (!subscribed) subscribe(ctx.events || o.events);
      if (ctx.v[CLOOP] !== V[1]) retime(ctx.v[CLOOP]);
      if ((kit.plane || null) !== anchored) replane();
      V[0] = ctx.v[CT] + ph;
      kit.stat[0] = 0;
      if (follow) {
        const fx = fArr ? follow[0] : follow.x, fy = fArr ? follow[1] : follow.y;
        kit.stat[0] = Math.abs(fx - S[X]) + Math.abs(fy - S[Y]);
        if (kit.stat[0] > 0) { S[X] = fx; S[Y] = fy; place(); }
      }
      if (prox && ctx.dist) {
        const d = ctx.dist.data;
        let near = false;
        for (let i = 0, q = 0; i < ctx.dist.n; i++, q += DSTRIDE) {
          if (d[q + 7] !== D_BODY) continue;
          const dx = d[q] + d[q + 2] * 0.5 - S[X], dy = d[q + 1] + d[q + 3] * 0.5 - S[Y];
          if (dx * dx + dy * dy < pr2) { near = true; break; }
        }
        if (near) { S[HOLD] = hold; if (I[STATE] === LAMP_OFF) trigger(NaN, NaN); }
        else if (hold > 0 && (I[STATE] === LAMP_LIT || I[STATE] === LAMP_KINDLING) && (S[HOLD] -= dt) <= EPS) kit.douse();
      }
      if (S[WAIT] >= 0 && (S[WAIT] -= dt) <= EPS) catchFire();
      else if (I[STATE] === LAMP_KINDLING) {
        S[K] = ++I[TICKS] / KINDLE;
        if (I[TICKS] >= KINDLE) { I[STATE] = LAMP_LIT; S[K] = 1; S[LEFT] = duration; }
      } else if (I[STATE] === LAMP_LIT) {
        if (duration > 0 && (S[LEFT] -= dt) <= EPS) {
          I[SPEND] = 1;
          if (gutter > 0) { I[STATE] = LAMP_GUTTER; S[GUT] = gutter; S[GLEN] = gutter; } else out(false);
        }
      } else if (I[STATE] === LAMP_GUTTER) {
        if ((S[GUT] -= dt) <= EPS) out(false); else S[K] = Math.ceil(8 * S[GUT] / S[GLEN]) / 8;
      } else if (I[STATE] === LAMP_SPENT && rearm >= 0 && (S[ARM] -= dt) <= EPS) { I[STATE] = LAMP_OFF; I[SPEND] = 0; }
      kit.stat[1] = reacted;
      levels();
    },
    /**
     * Step the baked emitter rects to the lamp's level (the switch is made at the first call, whatever the state:
     * an unlit lamp's rects start dark). life.lights() calls it for every lamp, in or out of range; lights() does too.
     * @param {any} r @param {LiveCtx} [_ctx]
     */
    sync(r, _ctx) {
      if (!o.switch) return;
      if (!sw) sw = createEmitterSwitch(r, o.switch.layer, o.switch.rects, { steps: o.switch.steps ?? 4, off: o.switch.off, start: S[K] });
      for (let i = 0; i < sw.count; i++) sw.set(i, S[K]);
    },
    /** Submit the lamp's lights and step its baked emitter rects; returns the lights added (0..2). @param {any} r @param {LiveCtx} [_ctx] */
    lights(r, _ctx) {
      kit.sync(r);
      const plane = kit.plane || null;                       // read NOW: the option, life.add(lamp, { plane }) or a carrier's
      if ((plane || null) !== anchored) replane();
      if (plane && plane.behind) return 0;                   // behind the play plane a lamp is its glass and its spill
      const ox = plane ? plane.off[0] : 0, oy = plane ? plane.off[1] : 0;
      let n = 0;
      if (S[MAIN] > 0) {
        L.x = Math.round(S[X]) + ox; L.y = Math.round(S[Y]) + oy; L.intensity = S[MAIN]; L.radius = radius * S[RK];
        r.addLight(L); n++;
      }
      if (S[SWING] > 0) {
        const m = I[STATE] === LAMP_GUTTER && I[SPEND] ? G : M;
        L2.x = Math.round(S[X]) + ox; L2.y = Math.round(S[Y]) + oy; L2.intensity = S[SWING]; L2.radius = radius * S[RK] * m.reach;
        r.addLight(L2); n++;
      }
      return n;
    },
    /**
     * The optional fixture (its frame, then the glass at the lamp's step) and the optional flame: emissive pixels in
     * four kindle steps; only the tip flickers.
     * @param {any} b @param {LiveCtx} _ctx @param {0|1} p
     */
    draw(b, _ctx, p) {
      if (p !== pass) return;
      const x = Math.round(S[X]), y = Math.round(S[Y]), k = S[K], ks = k >= 1 ? 3 : k > 0.66 ? 2 : k > 0.33 ? 1 : 0;
      if (fr && glass && ST_GL) {
        b.style(ST_FIX);
        for (let i = 0; i < fr.length; i += 5) b.rect(x + fr[i], y + fr[i + 1], fr[i + 2], fr[i + 3], fr[i + 4]);
        const g = glassStep(k);
        b.style(ST_GL[g]);
        b.rect(x + gb[0], y + gb[1], gb[2], gb[3], glass[g]);
        if (g === 3 && gb[2] >= 3 && gb[3] >= 3) b.rect(x + gb[0] + 1, y + gb[1] + 1 + (S[FLICK] < 0.91 ? 1 : 0), gb[2] - 2, gb[3] - 2, hot);   // the core: the one part that stirs
      }
      if (!flame || k <= 0) return;
      b.style(ST[ks]);
      b.rect(x - 1, y - 2, 3, 4, cols[1]);
      b.rect(x, y, 1, 2, cols[2]);
      b.style(ST_TIP);
      b.rect(x + (S[FLICK] > 0.97 ? 1 : S[FLICK] < 0.91 ? -1 : 0), y - (S[FLICK] > 0.94 ? 4 : 3), 1, 1, cols[1]);
    },
    reset() { reacted = 0; start(); if (sw) for (let i = 0; i < sw.count; i++) sw.set(i, S[K]); },
  };
  pay.lamp = kit;
  subscribe(o.events);
  onPlane(kit, plane0, kit.pos);
  anchor(VW, VH);
  start();
  return kit;
}
