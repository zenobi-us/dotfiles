// @ts-check
// live/core — the contract and the shared maths of the living-scene kits (live/*, fxkit/*).
//
//   swing(t, w, ph, T?)        idle sway -1..1: 0.8 sin(t w + ph) + 0.2 sin(0.41 t w + 2.3 ph); T > 0 = seamless over T
//   periodOf(len, seed)        sway period in s for a thing `len` px long: 2.2 (<= 16 px) .. 4.3 (>= 40 px), +-20 % by seed
//   ampOf(len, gain, seed?)    sway amplitude in px: clamp(len * (0.05..0.085), 1, 3.5) * gain
//   instSeed(x, y, seed)       uint32 seed of ONE instance from its place (for makeRng / hash2); never Math.random
//   createWind(o)              one wind for verlet, chains, particles and kits (plain = createWindField, loop = loopWind)
//   createDisturbers(cap)      actors, impacts and gusts as rows of 8 floats; push(x, y, reach) = signed sideways push
//   CT CDT CCAMX CCAMY CVW CVH CLOOP   indices into LiveCtx.v
//   createPlane(o)             a plane a kit can live on: { parallax, z, scale } or a layer / layerStack plane
//   planeAt(plane, cx, cy)     this frame's whole-px step from the plane's layer px to world px (plane.off)
//   onPlane(kit, plane, x, y)  put a kit on a plane (what every factory's `plane` option does)
//   planeMismatch(plane, layers)  '' or why a free plane's parallax is not that of the layer its depth falls in
//   createOffsetBatch()        a batch in front of the batch: moves (and sizes) what a kit draws, at one depth
//   createOffsetFx()           the same for the fx batch: a plane kit's drawFx marks land on its layer px, at its depth
//
// Kit motion: target = swing * amp * (1 + windGain * wind.at(x, y)) + dist.push(x, y, reach), followed by a spring
// (v += ((target - x) * k - v * c) * dt, k 60..70, c 5..9). With ctx.v[CLOOP] > 0 a kit is closed-form: no springs,
// swing(t, w, ph, T), the looping wind. Rules every kit carries: integers to the batch, typed arrays for mutable
// floats, no hash and no allocation in update / draw, nothing behind the play plane drawn or moved per frame unless
// the kit lives ON that plane (below).
//
// PLANES. Every kit factory takes `plane`: the kit is then BUILT IN THAT PLANE'S OWN LAYER PX (the px you paint that
// layer in; ctx.toLayer at bake time) and createLife culls and draws it there: every primitive is moved by the whole-px
// step world = layer + plane.off (world/camera.js liveFromLayer) and drawn at the plane's depth byte, so it scrolls
// with its layer exactly, takes that layer's light, haze and fog (all functions of its own layer px: rigid) and is
// hidden by nearer layers. A kit on a plane sees no disturbers, no collider and no particles (they are world px):
// drive it by wind, time and events. `plane.scale` (1, 0.75, 0.5 ...) sizes the drawing about the kit's own x, y.
// Give it the colours of its layer (layerStack tone()); behind the play plane keep emissive low and cast no light.
// Baked art of that layer painted nearer than the layer's own z hides the kit: give the plane a z a hair nearer
// (createPlane({ layer, z: layer.z - 0.01 }); within 0.045 of the layer's z it stays in that layer's scroll class).
// A SKY layer (z >= the depth model's skyZ, 0.97) cannot hold a kit at its own depth: that byte is "sky" to the
// composite (unlit, no haze, replaced by the gradient where env.sky.glow levels are on), so createPlane draws the kit
// at the last byte before it (SKY_KIT_BYTE 254: still the sky layer's scroll class, hazed as the farthest band; give
// it sky tones) and sets plane.sky. A free plane ({ parallax, z }) whose parallax is not that of the layer its z falls in scrolls at one
// rate and is lit at another's layer position: createLife({ layers }) warns about it (planeMismatch).
// Without a manager: planeAt(kit.plane, r.camera.x, r.camera.y), then kit.draw(ob.plane(batch, kit.plane, kit.origin), ctx, pass).
// drawFx of a kit on a plane gets an offset fx (createOffsetFx): its marks are given in the plane's layer px too, are
// moved by plane.off and depth-tested at the plane's z, so nearer layers hide them. A kit that already places its fx
// in world px sets `fxSpace: 'world'` (createAmbience does: its specks are world-space particles).

import { hash2 } from '../core/rng.js';
import { unitOf } from '../core/scale.js';
import { snapPeriod, loopWind } from '../core/period.js';
import { createWindField } from '../phys/verlet.js';
import { DEPTH, zToByte } from '../gfx/depth.js';
import { makeStyle, LINE_STRIDE } from '../gfx/batch.js';

/** @typedef {(x: number, y: number, out: Float32Array) => void} WindFn
 * @typedef {{ sample: WindFn, at: (x: number, y: number) => number, update: (dt: number) => void, time: number,
 *   puff: (x: number, y: number, r: number, vx: number, vy: number, life?: number) => void, loopT: number }} Wind
 *   at(): the x wind in about -1..1
 * @typedef {{ n: number, data: Float32Array, clear: () => void,
 *   add: (x: number, y: number, w: number, h: number, vx: number, vy: number, strength?: number, kind?: 0|1|2) => void,
 *   push: (x: number, y: number, reach: number) => number }} Disturbers   rows of 8: x y w h vx vy strength kind
 * @typedef {{ solidAt: (x: number, y: number) => boolean, waterAt: (x: number, y: number) => boolean,
 *   surfaceY: (x: number, y: number) => number }} Collider
 * @typedef {{ v: Float64Array, wind: Wind, dist: Disturbers, events: any, particles: any, collider: Collider | null,
 *   emit: Record<string, number> }} LiveCtx   v[CT] time s, v[CDT], v[CCAMX], v[CCAMY], v[CVW], v[CVH], v[CLOOP]
 * @typedef {{ x: number, y: number, w: number, h: number, color: Float32Array, gain: number, shape: 'pool'|'column',
 *   level: number, falloff?: any, onMaterial?: any }} SpillArea   x, y fixed world anchor; level 0..1 in steps
 * @typedef {{ kind: string, bounds: Float32Array, count: number, reactive: boolean, stat: Float32Array,
 *   update: (dt: number, ctx: LiveCtx) => void, draw?: (b: any, ctx: LiveCtx, pass: 0|1) => void,
 *   drawFx?: (fx: any, ctx: LiveCtx) => void, lights?: (r: any, ctx: LiveCtx) => void, areas?: SpillArea[],
 *   bump?: (x: number, y: number, vx: number, vy: number) => boolean, reset?: () => void,
 *   attach?: (ctx: LiveCtx) => void, sleep?: (ctx: LiveCtx) => void, tick?: (dt: number, ctx: LiveCtx) => void,
 *   sync?: (r: any, ctx: LiveCtx) => void, always?: boolean, plane?: Plane | null, origin?: ArrayLike<number>,
 *   fxSpace?: 'world' | 'plane' }} LiveKit
 *   plane: the kit lives in that plane's layer px (bounds too); origin: [x, y] its drawing is sized about (plane.scale)
 * @typedef {{ name: string, px: number, py: number, z: number, zb: number, scale: number, ox: number, oy: number,
 *   behind: boolean, off: Int32Array, sky?: boolean }} Plane   px, py parallax · zb depth byte · ox, oy the layer's own
 *   offset · behind: past the play band · off: world px - layer px this frame (planeAt) · sky: a sky layer's plane,
 *   drawn a hair nearer than the sky's own byte
 * @typedef {{ parallax?: number | ArrayLike<number>, z?: number, scale?: number, name?: string, x?: number, y?: number,
 *   layer?: any, px?: number, py?: number, ox?: number, oy?: number }} PlaneOpts
 *   Optional hooks the manager calls: attach(ctx) when the kit is added (subscribe to ctx.events there, not in the
 *   first update); sleep(ctx) when it leaves the update range, is removed or reset (switch emitters off; update
 *   wakes them); `always` (and any kit with `areas`): its state step still runs when culled — tick(dt, ctx) if it
 *   has one, else update; sync(r, ctx) every frame from life.lights(), in or out of range (baked emitter switches).
 * @typedef {{ kits: number, active: number, reactive: number, lights: number, particles: number, moved: number,
 *   reacted: number }} LifeStats */

// LiveCtx.v (Float64Array of at least CSIZE): time s, tick dt s, camera x, camera y, view w, view h, loop length s (0 = none)
export const CT = 0, CDT = 1, CCAMX = 2, CCAMY = 3, CVW = 4, CVH = 5, CLOOP = 6, CSIZE = 7;
// Disturbers rows: DSTRIDE floats (x, y = top-left of the box; w, h; vx, vy px/s; strength; kind)
export const DSTRIDE = 8, D_BODY = 0, D_IMPACT = 1, D_GUST = 2;

const TAU = Math.PI * 2;
const OUT = new Float32Array(2);

/**
 * Idle sway, always within -1..1. With T > 0 both terms run a whole number of cycles per T (seamless loop) and t wraps.
 * @param {number} t seconds @param {number} w angular rate rad/s (TAU / periodOf) @param {number} ph phase rad
 * @param {number} [T] loop length s (ctx.v[CLOOP]); 0 = free running
 */
export function swing(t, w, ph, T = 0) {
  if (!(T > 0)) return 0.8 * Math.sin(t * w + ph) + 0.2 * Math.sin(0.41 * t * w + 2.3 * ph);
  const k = TAU / T, n = Math.max(1, Math.round(w / k)), tt = t - Math.floor(t / T) * T;
  return 0.8 * Math.sin(tt * n * k + ph) + 0.2 * Math.sin(tt * Math.max(1, Math.round(0.41 * n)) * k + 2.3 * ph);
}

/**
 * Sway period in seconds: longer things swing slower. Call at build time (it hashes).
 * @param {number} len px @param {number} [seed] integer (instSeed, or instSeed + index)
 * @param {number} [k] the frame unit the length is in (core/scale.js; default: the ambient frame's): the same thing at
 *   half the resolution is half as long in px and swings at the same rate
 */
export function periodOf(len, seed = 0, k = unitOf()) {
  const u = Math.min(1, Math.max(0, (len / k - 16) / 24));
  return (2.2 + 2.1 * u) * (0.8 + 0.4 * hash2(seed, 0x51, 0x1f3));
}

/**
 * Sway amplitude in px at the tip. Call at build time. Without a seed the factor is the middle of its range.
 * @param {number} len px @param {number} [gain] @param {number} [seed] integer >= 0 for a per-instance factor
 * @param {number} [k] the frame unit the length is in (default: the ambient frame's): the 1 … 3.5 px range scales with
 *   it, and never falls under 1 px (the smallest motion that shows)
 */
export function ampOf(len, gain = 1, seed = -1, k = unitOf()) {
  const f = seed < 0 ? 0.0675 : 0.05 + 0.035 * hash2(seed, 0xa3, 0x2e7);
  return Math.max(1, Math.min(3.5, Math.max(1, (len / k) * f)) * k) * gain;
}

/**
 * Seed of one instance from where it stands: the same kit at two places differs, the same place is stable.
 * @param {number} x @param {number} y @param {number} [seed] @returns {number} uint32
 */
export const instSeed = (x, y, seed = 0) =>   // chained: hash2(x, y) alone equals hash2(-x, -y) for many pairs
  (hash2(Math.round(x), hash2(Math.round(y), 0x3c6e, seed) * 4294967296, seed) * 4294967296) >>> 0;

/**
 * The scene's wind. Pass `wind.sample` wherever a WindFn goes (verlet env.wind, chainVerletStep, particles.update),
 * `wind.at` for a kit's gain. Plain: createWindField (drifting gusts + puffs; call update(dt) each tick). `loop: T`:
 * a pure function of `time` that repeats after T (loopWind; puff does nothing; `speed` sets the gust period near
 * 2.1 / speed s, snapped to T). For a byte-exact seam set `wind.time` from the frame counter. `baseX`, `baseY`
 * and `gust` (px/s) stay writable.
 * @param {{ x?: number, y?: number, gust?: number, scale?: number, speed?: number, seed?: number, loop?: number }} [o]
 * @returns {Wind & { baseX: number, baseY: number, gust: number }}
 */
export function createWind(o = {}) {
  // (plain: the field's own sample() and at(), x wind over the field's strength in -1.5..1.5, beyond 1 only inside a
  // puff. Neither allocates: phys/verlet.js createWindField passes the floats through a typed array.)
  const w = /** @type {any} */ (createWindField(o));
  const T = (o.loop ?? 0) > 0 ? +(/** @type {number} */ (o.loop)) : 0;
  w.loopT = T;
  if (T > 0) {
    const k = 120 / (o.scale ?? 120 * unitOf()), off = hash2(o.seed ?? 7, 0x77, 3) * 1024;
    const Tp = snapPeriod(2.1 / (o.speed ?? 0.35), T);
    const sample = (/** @type {number} */ x, /** @type {number} */ y, /** @type {Float32Array} */ out) => {
      const t = w.time - Math.floor(w.time / T) * T, p = (x + y * 0.5) * k + off;
      out[0] = w.baseX + w.gust * loopWind(p, t, Tp);
      out[1] = w.baseY + w.gust * 0.25 * loopWind(p + 211, t, Tp);
    };
    w.sample = sample;
    // its own function (not the plain field's at): the call to `sample` in it has one target and is inlined
    w.at = (/** @type {number} */ x, /** @type {number} */ y) => {
      sample(x, y, OUT);
      const n = Math.abs(w.baseX) + Math.abs(w.gust);
      return n > 0 ? Math.min(1.5, Math.max(-1.5, OUT[0] / n)) : 0;
    };
    w.puff = () => {};
  }
  return w;
}

/**
 * Things that disturb the scene this tick: bodies (actors), impacts and gusts. The owner (createLife) clears and
 * refills it every tick; kits only read. A full table drops further rows.
 * @param {number} [cap] rows
 * @returns {Disturbers}
 */
export function createDisturbers(cap = 16) {
  const data = new Float32Array(cap * DSTRIDE);
  /** @type {Disturbers} */
  const d = {
    n: 0, data,
    clear() { d.n = 0; },
    add(x, y, w, h, vx, vy, strength = 1, kind = 0) {
      if (d.n >= cap) return;
      const k = d.n++ * DSTRIDE;
      data[k] = x; data[k + 1] = y; data[k + 2] = w; data[k + 3] = h;
      data[k + 4] = vx; data[k + 5] = vy; data[k + 6] = strength; data[k + 7] = kind;
    },
    /**
     * Signed sideways push in px at a point: inside a box grown by `reach` it is sign * (reach - gap) * strength,
     * gap = horizontal distance to the box (0 inside), pointing away from the box centre (a gust row, or a point
     * exactly on the centre line, follows the row's vx). The strongest row wins; 0 when nothing is near.
     */
    push(x, y, reach) {
      let best = 0;
      for (let i = 0, k = 0; i < d.n; i++, k += DSTRIDE) {
        const top = data[k + 1], hw = data[k + 2] * 0.5;
        if (y < top - reach || y > top + data[k + 3] + reach) continue;
        const dx = x - data[k] - hw, gap = Math.max(0, Math.abs(dx) - hw);
        if (gap >= reach) continue;
        const dir = data[k + 7] === D_GUST || dx === 0 ? data[k + 4] : dx;
        const p = (dir < 0 ? -1 : 1) * (reach - gap) * data[k + 6];
        if (Math.abs(p) > Math.abs(best)) best = p;
      }
      return best;
    },
  };
  return d;
}

// ---- planes -----------------------------------------------------------------------------------------------------

/** the depth byte a kit of a sky plane is drawn at: the last one that is not sky (255) to the composite */
export const SKY_KIT_BYTE = 254;

/**
 * A plane for kits: `{ parallax, z, scale }`, a layer (`{ name, z, parallax }`: a LayerDef, a layerStack plane, a
 * renderer layer with its own x / y offset), `{ layer, scale }`, a lane (world/lanes.js) or a Plane (returned as it
 * is, so kits can share one). z defaults to the layer's, else ACTOR; parallax to the layer's, else the depth model's
 * for that z; scale to 1 (kits are built at the size you give them). A z at or past the model's skyZ is drawn at
 * byte SKY_KIT_BYTE (plane.sky = true): a kit AT the sky's depth byte would be sky to the composite, and not drawn.
 * @param {PlaneOpts | Plane} o @param {import('../gfx/depth.js').DepthModel} [depth]
 * @returns {Plane}
 */
export function createPlane(o, depth = DEPTH) {
  const q = /** @type {any} */ (o);
  if (q && q.off instanceof Int32Array) return q;
  if (!q || typeof q !== 'object') throw new Error('createPlane: needs { parallax, z, scale } or a layer ({ name, z, parallax })');
  const L = q.layer || null, z0 = q.z ?? (L ? L.z : depth.Z.ACTOR);
  const p = q.parallax ?? (q.px !== undefined ? q.px : L && L.parallax != null ? L.parallax : depth.parallaxOf(z0));
  const px = typeof p === 'number' ? p : p[0], py = q.py ?? (typeof p === 'number' ? p : p[1]);
  if (!(z0 > 0 && z0 <= 1) || !Number.isFinite(px + py)) throw new Error(`createPlane: z ${z0} (0..1] and a finite parallax are needed`);
  const skyZ = depth.skyZ ?? 0.97, sky = z0 >= skyZ, z = sky ? SKY_KIT_BYTE / 255 : z0;
  return { name: q.name ?? (L && L.name) ?? '', px, py, z, zb: zToByte(z), scale: q.scale > 0 ? +q.scale : 1,
    ox: q.ox ?? (L ? L.x || 0 : q.x || 0), oy: q.oy ?? (L ? L.y || 0 : q.y || 0), behind: z > depth.behind, off: new Int32Array(2), sky };
}

/**
 * Does a plane scroll with the layer its depth falls in? Among `layers` ({ name, z, parallax }: LayerDefs, a
 * layerStack's `layers`) the one nearest in z within `tol` (the renderer's scroll-class tolerance) is the plane's
 * scroll class: the light, haze and fog of a kit on the plane are evaluated at THAT layer's position. Returns '' when
 * the parallax agrees (or no layer is that near: the play plane, where parallax 1 is expected), else a sentence.
 * @param {Plane} plane @param {ArrayLike<{ name?: string, z: number, parallax?: number | ArrayLike<number> }>} layers @param {number} [tol]
 */
export function planeMismatch(plane, layers, tol = DEPTH.tol ?? 0.045) {
  let best = -1, bd = tol;
  for (let i = 0; i < layers.length; i++) {                  // the composite's scrollClass(): the nearest parallax layer within tol
    const L = layers[i], q = L.parallax ?? 1;
    if ((typeof q === 'number' ? q : q[0]) === 1 && (typeof q === 'number' ? q : q[1]) === 1) continue;   // world layers: the play plane's class
    const d = Math.abs(plane.z - L.z);
    if (d < bd) { bd = d; best = i; }
  }
  const lp = best < 0 ? 1 : layers[best].parallax ?? 1, lx = typeof lp === 'number' ? lp : lp[0], ly = typeof lp === 'number' ? lp : lp[1];
  if (Math.abs(lx - plane.px) < 1e-6 && Math.abs(ly - plane.py) < 1e-6) return '';
  const where = best < 0 ? 'the play plane (no parallax layer is within ' + tol + ' of it)' : `layer "${layers[best].name ?? best}" (z ${layers[best].z})`;
  return `plane${plane.name ? ` "${plane.name}"` : ''} at z ${Math.round(plane.z * 1000) / 1000} scrolls at parallax ${plane.px}${plane.py !== plane.px ? ` / ${plane.py}` : ''} but its depth falls in ${where}, parallax ${lx}${ly !== lx ? ` / ${ly}` : ''}: `
    + 'its kits take that layer\'s light, haze and fog, which then slide over them when the camera moves. Use createPlane({ layer }) or give the plane that parallax';
}

/**
 * Set plane.off for this frame's camera (the float top-left of the view, r.camera): world px = layer px + off, the
 * same whole-px step the renderer scrolls that layer by. createLife does it for its kits.
 * @param {Plane} plane @param {number} camX @param {number} camY @returns {Plane}
 */
export function planeAt(plane, camX, camY) {
  plane.off[0] = plane.ox - Math.floor(camX * plane.px) + Math.floor(camX);
  plane.off[1] = plane.oy - Math.floor(camY * plane.py) + Math.floor(camY);
  return plane;
}

/**
 * Put a kit on a plane: sets kit.plane (and kit.origin = [x, y], what plane.scale sizes the drawing about; default
 * the middle of the bottom of its bounds). No plane: the kit is returned untouched.
 * @template {LiveKit} K
 * @param {K} kit @param {PlaneOpts | Plane | null | undefined} plane @param {number | ArrayLike<number>} [x] @param {number} [y]
 * @returns {K}
 */
export function onPlane(kit, plane, x, y) {
  if (!plane) return kit;
  kit.plane = createPlane(plane);
  if (typeof x === 'number') kit.origin = new Float32Array([x, y ?? 0]); else if (x) kit.origin = x;
  return kit;
}

const NO_STYLE = makeStyle({});

/**
 * A stand-in for the batch that moves every primitive by whole px, draws it at one depth byte and may size it:
 *   const ob = createOffsetBatch();   ob.bind(batch, dx, dy);   kit.draw(ob, ctx, 0);
 *   ob.plane(batch, plane, kit.origin)        // a kit on a plane (planeAt first): plane.off, plane.zb, plane.scale
 * Same primitive calls as the Batch (style, styleZ, rect, pixel, line, capsule, circle, ellipse, tri, quad, poly,
 * strip, polyline, lines); style() returns the stand-in. polyline() and lines() copy through typed scratch that
 * grows once. With a scale other than 1 positions are sized about (ax, ay) and snapped (rect edges to whole px,
 * thin lines to pixel centres), sizes keep at least 1 px, a per-point width array is passed as it is. The target
 * may be another offset batch (a carried kit on a plane).
 */
export function createOffsetBatch() {
  /** @type {any} */ let t = null;
  let dx = 0, dy = 0, zb = -1, s = 1, tx = 0, ty = 0;
  let sx = new Float32Array(64), sy = new Float32Array(64), lb = new Float32Array(64 * LINE_STRIDE);
  /** @type {Array<Float32Array | undefined>} */ const pts = [];
  const wd = (/** @type {number} */ w) => (s === 1 || w < 1.5 ? w : Math.max(1, w * s));
  const cx = (/** @type {number} */ v) => (s === 1 ? v + dx : Math.floor(v * s + tx) + 0.5);
  const cy = (/** @type {number} */ v) => (s === 1 ? v + dy : Math.floor(v * s + ty) + 0.5);
  /** points of poly / strip, moved, in a flat scratch of exactly 2n floats (one per point count, made once) */
  const load = (/** @type {any} */ points) => {
    const flat = typeof points[0] === 'number', n = flat ? points.length >> 1 : points.length, a = pts[n] || (pts[n] = new Float32Array(n * 2));
    for (let i = 0; i < n; i++) {
      const p = points[i], X = flat ? points[i * 2] : p.length !== undefined ? p[0] : p.x, Y = flat ? points[i * 2 + 1] : p.length !== undefined ? p[1] : p.y;
      a[i * 2] = X * s + tx; a[i * 2 + 1] = Y * s + ty;
    }
    return a;
  };
  const ob = {
    /** the batch drawn into */
    get target() { return t; },
    /** @param {any} target @param {number} ox @param {number} oy whole px @param {number} [z] depth byte, -1 = the kit's own @param {number} [scale] @param {number} [ax] @param {number} [ay] */
    bind(target, ox, oy, z = -1, scale = 1, ax = 0, ay = 0) {
      t = target; dx = Math.round(ox); dy = Math.round(oy); zb = z | 0; s = scale > 0 ? scale : 1;
      tx = ax * (1 - s) + dx; ty = ay * (1 - s) + dy;
      return ob;
    },
    /** A kit on its plane (planeAt(plane, cam) first). @param {any} target @param {Plane} p @param {ArrayLike<number> | null} [origin] @param {ArrayLike<number> | null} [bounds] */
    plane(target, p, origin, bounds) {
      const ax = origin ? origin[0] : bounds ? bounds[0] + bounds[2] * 0.5 : 0, ay = origin ? origin[1] : bounds ? bounds[1] + bounds[3] : 0;
      return ob.bind(target, p.off[0], p.off[1], p.zb, p.scale, ax, ay);
    },
    resetStyle() { t.resetStyle(); if (zb >= 0) t.styleZ(NO_STYLE, zb); return ob; },
    style(/** @type {any} */ st) { if (zb >= 0) t.styleZ(st, zb); else t.style(st); return ob; },
    styleZ(/** @type {any} */ st, /** @type {number} */ z) { t.styleZ(st, zb >= 0 ? zb : z); return ob; },
    rect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ color, rot = 0) {
      if (s === 1) { t.rect(x + dx, y + dy, w, h, color, rot); return ob; }
      const x0 = Math.round(x * s + tx), y0 = Math.round(y * s + ty);
      if (w === 0 || h === 0) return ob;
      t.rect(x0, y0, Math.max(1, Math.round((x + w) * s + tx) - x0), Math.max(1, Math.round((y + h) * s + ty) - y0), color, rot);
      return ob;
    },
    pixel(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ color) { t.pixel(s === 1 ? x + dx : Math.floor(x * s + tx), s === 1 ? y + dy : Math.floor(y * s + ty), color); return ob; },
    line(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ width, /** @type {number} */ color) {
      t.line(cx(x0), cy(y0), cx(x1), cy(y1), wd(width), color); return ob;
    },
    capsule(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ r0, /** @type {number} */ r1, /** @type {number} */ color) {
      t.capsule(x0 * s + tx, y0 * s + ty, x1 * s + tx, y1 * s + ty, r0 * s, r1 * s, color); return ob;
    },
    circle(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ color) {
      if (s === 1) t.circle(x + dx, y + dy, r, color); else t.circle(Math.floor(x * s + tx) + 0.5, Math.floor(y * s + ty) + 0.5, Math.max(0.5, Math.round(r * s - 0.5) + 0.5), color);
      return ob;
    },
    ellipse(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {number} */ rot, /** @type {number} */ color) {
      t.ellipse(x * s + tx, y * s + ty, Math.max(0.5, rx * s), Math.max(0.5, ry * s), rot, color); return ob;
    },
    tri(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ x2, /** @type {number} */ y2, /** @type {number} */ color) {
      t.tri(x0 * s + tx, y0 * s + ty, x1 * s + tx, y1 * s + ty, x2 * s + tx, y2 * s + ty, color); return ob;
    },
    quad(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ x2, /** @type {number} */ y2, /** @type {number} */ x3, /** @type {number} */ y3, /** @type {number} */ color) {
      t.quad(x0 * s + tx, y0 * s + ty, x1 * s + tx, y1 * s + ty, x2 * s + tx, y2 * s + ty, x3 * s + tx, y3 * s + ty, color); return ob;
    },
    poly(/** @type {any} */ points, /** @type {number} */ color) { t.poly(load(points), color); return ob; },
    strip(/** @type {any} */ points, /** @type {any} */ widths, /** @type {number} */ color) { t.strip(load(points), typeof widths === 'number' ? wd(widths) : widths, color); return ob; },
    polyline(/** @type {ArrayLike<number>} */ xs, /** @type {ArrayLike<number>} */ ys, /** @type {number} */ n, /** @type {any} */ width, /** @type {number} */ color, start = 0) {
      if (n < 2) return ob;
      if (sx.length < n) { sx = new Float32Array(n * 2); sy = new Float32Array(n * 2); }
      const thin = s !== 1 && typeof width === 'number' && width < 1.5;
      for (let i = 0; i < n; i++) {
        const X = xs[start + i] * s + tx, Y = ys[start + i] * s + ty;
        sx[i] = thin ? Math.floor(X) + 0.5 : X; sy[i] = thin ? Math.floor(Y) + 0.5 : Y;
      }
      t.polyline(sx, sy, n, typeof width === 'number' ? wd(width) : width, color, 0);
      return ob;
    },
    lines(/** @type {ArrayLike<number>} */ buf, /** @type {number} */ n, color = -1, start = 0) {
      if (n <= 0) return ob;
      const S = LINE_STRIDE;
      if (lb.length < n * S) lb = new Float32Array(n * S * 2);
      for (let i = 0, a = start * S, b = 0; i < n; i++, a += S, b += S) {
        const w = buf[a + 4], thin = s !== 1 && w < 1.5;
        const X0 = buf[a] * s + tx, Y0 = buf[a + 1] * s + ty, X1 = buf[a + 2] * s + tx, Y1 = buf[a + 3] * s + ty;
        lb[b] = thin ? Math.floor(X0) + 0.5 : X0; lb[b + 1] = thin ? Math.floor(Y0) + 0.5 : Y0;
        lb[b + 2] = thin ? Math.floor(X1) + 0.5 : X1; lb[b + 3] = thin ? Math.floor(Y1) + 0.5 : Y1;
        lb[b + 4] = s === 1 || w < 1.5 ? w : Math.max(1, w * s); lb[b + 5] = buf[a + 5];
      }
      t.lines(lb, n, color, 0);
      return ob;
    },
  };
  return ob;
}

/**
 * A stand-in for the fx batch (gfx/passes/fx.js FxBatch) that moves every mark by whole px and depth-tests it at one z:
 *   const of = createOffsetFx();   kit.drawFx(of.plane(r.fx, kit.plane), ctx);       // planeAt(plane, cam) first
 * Same calls as the FxBatch (style and the *Style setters pass through; `z` of style() is replaced by the plane's).
 * The noise shifts of veil / plume (ox, oy) are layer px already and pass as given. poly() and points() copy through
 * typed scratch that grows once. No allocation per call.
 */
export function createOffsetFx() {
  /** @type {any} */ let t = null;
  let dx = 0, dy = 0, z = 0;
  const ZS = { z: 0 };
  let pb = new Float32Array(64), qb = new Float32Array(32);
  const of = {
    get target() { return t; },
    /** the target's air switch (FxBatch.skipAir: kits that draw only air read it and return early) */
    get skipAir() { return !!(t && t.skipAir); },
    /** @param {any} target @param {number} ox @param {number} oy whole px @param {number} [depth] 0..1; 0 = the kit's own style z */
    bind(target, ox, oy, depth = 0) { t = target; dx = Math.round(ox); dy = Math.round(oy); z = depth > 0 ? depth : 0; ZS.z = z; if (z > 0) t.style(ZS); return of; },
    /** A kit on its plane (planeAt(plane, cam) first). @param {any} target @param {Plane} p */
    plane(target, p) { return of.bind(target, p.off[0], p.off[1], p.z); },
    resetStyle() { t.resetStyle(); if (z > 0) t.style(ZS); return of; },
    style(/** @type {any} */ s) { t.style(s); if (z > 0 && s.z !== undefined) t.style(ZS); return of; },
    mirrorStyle(/** @type {any} */ s) { t.mirrorStyle(s); return of; },
    shimmerStyle(/** @type {any} */ s) { t.shimmerStyle(s); return of; },
    causticStyle(/** @type {any} */ s) { t.causticStyle(s); return of; },
    veilStyle(/** @type {any} */ s) { t.veilStyle(s); return of; },
    streakStyle(/** @type {any} */ s) { t.streakStyle(s); return of; },
    mirror(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ srcY, tint = 0xffffff, alpha = 1, phase = 0) { t.mirror(x + dx, y + dy, w, h, srcY + dy, tint, alpha, phase); return of; },
    shimmer(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, amp = 1, phase = 0) { t.shimmer(x + dx, y + dy, w, h, amp, phase); return of; },
    caustic(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ color, alpha = 1, phase = 0) { t.caustic(x + dx, y + dy, w, h, color, alpha, phase); return of; },
    veil(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {number} */ color, alpha = 1, ox = 0, oy = 0) { t.veil(x + dx, y + dy, rx, ry, color, alpha, ox, oy); return of; },
    veilRect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ color, alpha = 1, ox = 0, oy = 0) { t.veilRect(x + dx, y + dy, w, h, color, alpha, ox, oy); return of; },
    plume(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ r0, /** @type {number} */ r1, /** @type {number} */ color, alpha = 1, bend = 0, fade = 0, ox = 0, oy = 0) {
      t.plume(x0 + dx, y0 + dy, x1 + dx, y1 + dy, r0, r1, color, alpha, bend, fade, ox, oy); return of;
    },
    streak(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ len, /** @type {number} */ halfW, /** @type {number} */ color, alpha = 1, seed = 0, phase = 0) { t.streak(x + dx, y + dy, len, halfW, color, alpha, seed, phase); return of; },
    tri(/** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ color, alpha = 1) { t.tri(ax + dx, ay + dy, bx + dx, by + dy, cx + dx, cy + dy, color, alpha); return of; },
    quad(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ x2, /** @type {number} */ y2, /** @type {number} */ x3, /** @type {number} */ y3, /** @type {number} */ color, alpha = 1) {
      t.quad(x0 + dx, y0 + dy, x1 + dx, y1 + dy, x2 + dx, y2 + dy, x3 + dx, y3 + dy, color, alpha); return of;
    },
    poly(/** @type {ArrayLike<number>} */ pts, /** @type {number} */ color, alpha = 1, n = pts.length >> 1) {
      if (qb.length < n * 2) qb = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { qb[i * 2] = pts[i * 2] + dx; qb[i * 2 + 1] = pts[i * 2 + 1] + dy; }
      t.poly(qb, color, alpha, n); return of;
    },
    band(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ w0, /** @type {number} */ w1, /** @type {number} */ color, alpha = 1) { t.band(x0 + dx, y0 + dy, x1 + dx, y1 + dy, w0, w1, color, alpha); return of; },
    ring(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ width, /** @type {number} */ color, alpha = 1, squash = 1) { t.ring(x + dx, y + dy, r, width, color, alpha, squash); return of; },
    star(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ color, alpha = 1, core = 1) { t.star(x + dx, y + dy, r, color, alpha, core); return of; },
    ellipse(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {number} */ color, alpha = 1) { t.ellipse(x + dx, y + dy, rx, ry, color, alpha); return of; },
    glow(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ radius, /** @type {number} */ color, alpha = 1, falloff = 2) { t.glow(x + dx, y + dy, radius, color, alpha, falloff); return of; },
    rect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ color, alpha = 1) { t.rect(x + dx, y + dy, w, h, color, alpha); return of; },
    line(/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ width, /** @type {number} */ color, alpha = 1) { t.line(x0 + dx, y0 + dy, x1 + dx, y1 + dy, width, color, alpha); return of; },
    circle(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ color, alpha = 1) { t.circle(x + dx, y + dy, r, color, alpha); return of; },
    point(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ size, /** @type {number} */ color, alpha = 1) { t.point(x + dx, y + dy, size, color, alpha); return of; },
    pixel(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ color, alpha = 1) { t.point(x + dx, y + dy, 1, color, alpha); return of; },
    /** records of 6 floats: x, y, size, colour, alpha, kind (FX_POINT_STRIDE) */
    points(/** @type {ArrayLike<number>} */ buf, /** @type {number} */ n) {
      if (pb.length < n * 6) pb = new Float32Array(n * 12);
      for (let i = 0, q = 0; i < n; i++, q += 6) { pb[q] = buf[q] + dx; pb[q + 1] = buf[q + 1] + dy; pb[q + 2] = buf[q + 2]; pb[q + 3] = buf[q + 3]; pb[q + 4] = buf[q + 4]; pb[q + 5] = buf[q + 5]; }
      t.points(pb, n); return of;
    },
  };
  return of;
}

// the displacement fields (wind, wave, ripple, noise, pulse, disturb) every mover can read: live/field.js
export * from './field.js';
