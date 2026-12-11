// @ts-check
// live/ambience — the small things in the air, bound to the places that are LIT: motes that exist only inside a
// shaft, spores rising out of an opening, dust round a lamp while it burns, a vent that puffs, specks across the view.
//
//   const amb = life.add(createAmbience(ps, [
//     { source: 'shaft', x: 260, w: 40, y0: 60, y1: 300, emit: 'motes', rate: 6 },          // x = the shaft's centre
//     { source: 'light', lamp, emit: 'motes', rate: 4 },                                    // follows a createLamp kit
//     { source: 'opening', x: 480, y: 352, w: 34, emit: SPORES, rate: 12, mask: 60 },       // SPORES: a ParticleDesc
//     { source: 'emitter', x: 90, y: 200, emit: 'dust', puff: [3, 1.9, 4.7] },              // 3 at a time, every 1.9..4.7 s
//     { source: 'view', emit: FLIES, rate: 10 }]));
//   ps.drawInto(r.batch, r.fx, { add: FX_ADD, ...amb.styles });    // the mask: alpha by distance to the shaft / light
//
// A row is one particle emitter (phys/particles.js) that this kit MOVES: each tick it stands at a new seeded point
// inside the row's place, so births cover the place and nothing is born outside it; it is switched off while the
// place is out of view or its lamp is dark, and all of them when the kit leaves the manager's update range
// (sleep()). `emit`: a type id, a ParticleDesc, or a name looked up in ctx.emit
// (defineEmitters) and then in the small neutral table below. A type you define yourself should have no `area` (the
// kit places the births); a named type with a big `area` scatters them, and only the mask hides the strays.
// The mask (amb.styles for drawInto, or amb.maskAt): 1 in the core of the place, a squared fade over `mask` px at
// its edge, 0 outside; a light row is also scaled by its lamp's level. The mask is keyed by particle TYPE, so a
// masked row always emits a PRIVATE type: a ParticleDesc is defined for the row, and a name or an id (yours, or
// ctx.emit's) is cloned (ps.clone), so the same 'dust' burst elsewhere in the scene is never masked. `amb.types[i]`
// is the id row i really emits. Seeded; update and the mask allocate nothing.
// PLANE. Particles are world px. `createAmbience(ps, recipe, { plane })` (live/core.js createPlane: a layer, a
// layerStack plane, { parallax, z }) anchors every shaft, opening and emitter row in THAT PLANE'S LAYER PX (the px
// you painted the shaft or the vent in): the place follows the layer by the same whole-px step the renderer scrolls
// it by, births stay inside it, the mask travels with it, and in a loop the specks are depth-tested at the plane's z
// (nearer layers hide them). A row's own `parallax` still wins for that row; a light row follows its lamp on the
// lamp's own plane. Give the particle type the plane's tones, a low alpha and no emissive behind the play plane. The
// kit sets `fxSpace: 'world'` (createLife then hands its drawFx the fx itself: the marks are world px already).
// With ctx.v[CLOOP] > 0 (a seamless loop) nothing is simulated: the emitters stay off and drawFx draws each row's
// specks closed-form (life snapped to the loop, same mask), so t = T is t = 0.

import { hash2 } from '../core/rng.js';
import { scaleOf, scaleTable } from '../core/scale.js';
import { snapPeriod } from '../core/period.js';
import { instSeed, createPlane, planeAt, CT, CCAMX, CCAMY, CVW, CVH, CLOOP } from './core.js';

/** @typedef {import('./core.js').LiveCtx} LiveCtx
 * @typedef {Object} AmbienceRow
 * @property {'shaft'|'opening'|'view'|'emitter'|'light'} source
 * @property {number | string | import('../phys/particles.js').ParticleDesc} emit   what is born (see the header)
 * @property {number} [rate] births per second (the type's own rate, else 6)
 * @property {number} [x] centre x (shaft, opening, emitter; a light row without a lamp)  @property {number} [y] centre y
 * @property {number} [w] width px (shaft 40, opening 24, emitter 0)  @property {number} [h] height px (opening 4)
 * @property {number} [y0] top (shaft; a view row's world band)  @property {number} [y1] bottom
 * @property {number} [slant] shaft: px of x per px of y (0 = upright)
 * @property {number} [parallax] the plane the place is anchored on (1 = the play plane). Below 1, x / y are that
 *   layer's px (= world px at camera 0, 0) and the place follows the layer as the camera moves: motes stay inside a
 *   shaft the engine draws on a far plane (env.shafts / env.well). Shaft, opening and emitter rows.
 * @property {number | false} [mask] px of soft edge (shaft w * 0.19; opening / emitter: reach beyond it, 48 / none);
 *   false = no mask
 * @property {any} [lamp] light: a createLamp kit ({ pos, level, radius }); the row lives while it is lit
 * @property {number} [r] light: radius of the lit air px (lamp.radius * 0.6, else 48)
 * @property {[number, number, number]} [puff] [count, min s, max s]: bursts instead of a steady rate
 * @property {number[]} [colors] for a named built-in type and for the loop specks  @property {number} [life] loop specks: s (3)
 * @property {[number, number]} [drift] loop specks: px/s ([2, -1])  @property {number} [alpha] loop specks: peak (0.5)
 */

const SHAFT = 0, OPENING = 1, VIEW = 2, EMITTER = 3, LIGHT = 4;
const KIND = { shaft: SHAFT, opening: OPENING, view: VIEW, emitter: EMITTER, light: LIGHT };
// slots of a row
const X0 = 0, Y0 = 1, BW = 2, BH = 3, SLANT = 4, EDGE = 5, RATE = 6, NEXT = 7, LVL = 8, RAD = 9, HX = 10, HY = 11, PAR = 12, NR = 13;
const TAU = Math.PI * 2, MOTES = 24, VIEW_PAD = 30;
/** neutral built-ins for a name nobody defined (greys; pass `colors` from your ramps) */
/** @type {Record<string, any>} */
const BUILTIN = {
  motes: { spread: 360, speed: [2, 9], life: [1.2, 4], wander: 10, wind: 0.5, size: [1, 1], alpha: [0, 0.5, 0.5, 0.5, 0], blend: 'add' },
  dust: { angle: 90, spread: 60, speed: [3, 10], life: [1.5, 3], wander: 6, wind: 0.8, size: [1, 1], alpha: [0, 0.45, 0.3, 0], blend: 'alpha' },
  spores: { angle: -88, spread: 22, speed: [20, 29], life: [0.7, 0.95], gravity: -2, wander: 14, wind: 0.15, size: [1, 1], alpha: [0, 0.8, 0.7, 0.45, 0], emissive: [0.8, 0.3], blend: 'add' },
  sparkle: { spread: 360, speed: [0, 5], life: [0.45, 0.9], wander: 6, size: [1, 1], alpha: [0, 0.62, 0.15, 0.55, 0], emissive: [1, 0.4], blend: 'add' },
};
const FX_LOOP = Object.freeze({ blend: 'add', lit: false, gain: 1, z: 0, air: true, on: null, absorb: 1 });
const FX_OFF = Object.freeze({ blend: 'alpha', lit: false, gain: 1, z: 0, air: false, on: null, absorb: 1 });

/**
 * @param {any} ps a particle system (createParticles)
 * @param {AmbienceRow[]} recipe
 * @param {{ seed?: number, density?: number, plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} [o]
 *   density scales every rate (1) · plane: the rows' places are that plane's layer px (see the header)
 * @returns {import('./core.js').LiveKit & { rows: number, types: Int32Array, alphaTypes: Uint8Array, alphaOut: Float64Array,
 *   alphaOf: (type: number, x: number, y: number) => void, maskAt: (type: number, x: number, y: number) => number,
 *   rowMask: (i: number, x: number, y: number) => number, styles: { alphaTypes: Uint8Array, alphaOut: Float64Array,
 *   alphaOf: (type: number, x: number, y: number) => void }, drawFx: (fx: any, ctx: LiveCtx) => void, reset: () => void }}
 */
export function createAmbience(ps, recipe, o = {}) {
  const UK = scaleOf(o.unit).k, n = recipe.length, density = o.density ?? 1, seed = instSeed(n, recipe.length ? recipe[0].x ?? 0 : 0, o.seed ?? 0);
  const plane = o.plane ? createPlane(o.plane) : null, onP = new Uint8Array(n), FXZ = { z: 0 };
  const R = new Float32Array(n * NR), kind = new Uint8Array(n), types = new Int32Array(n).fill(-1), masked = new Uint8Array(n);
  const alphaTypes = new Uint8Array(256), alphaOut = new Float64Array(1), mote = new Float32Array(n * MOTES * 3);
  /** @type {any[]} */ const ems = new Array(n).fill(null);
  /** @type {Map<string, number>} */ const cache = new Map();
  // mulberry32 (the arithmetic of core/rng.js makeRng) on typed state: a float that crosses a call is a heap number
  const RS = new Uint32Array(1), RN = new Float64Array(2);
  const roll = () => {
    let a = RS[0];
    for (let k = 0; k < 2; k++) {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      RN[k] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    RS[0] = a;
  };
  let bound = false, bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (let i = 0, q = 0; i < n; i++, q += NR) {
    const row = recipe[i], k = kind[i] = KIND[row.source] ?? EMITTER, lamp = row.lamp;
    const w = row.w ?? (k === SHAFT ? 40 : k === OPENING ? 24 : 0) * UK, h = k === SHAFT ? (row.y1 ?? 0) - (row.y0 ?? 0) : k === OPENING ? row.h ?? 4 * UK : 0;
    const x = row.x ?? (lamp ? lamp.pos[0] : 0), y = row.y ?? (lamp ? lamp.pos[1] : 0);
    R[q + BW] = w; R[q + BH] = h; R[q + X0] = x - w * 0.5; R[q + Y0] = k === SHAFT ? row.y0 ?? 0 : y - h * 0.5; R[q + SLANT] = row.slant ?? 0;
    R[q + RAD] = row.r ?? (lamp && lamp.radius ? lamp.radius * 0.6 : 48); R[q + LVL] = 1;
    R[q + HX] = R[q + X0]; R[q + HY] = R[q + Y0]; R[q + PAR] = k === VIEW || k === LIGHT ? 1 : row.parallax ?? 1;
    onP[i] = plane && k !== VIEW && k !== LIGHT && row.parallax === undefined ? 1 : 0;
    if (onP[i]) R[q + PAR] = plane && plane.px === 1 && plane.py === 1 && !plane.ox && !plane.oy ? 1 : 0.5;   // != 1: "rides a layer" (always in play)
    const edge = row.mask === false ? 0 : row.mask ?? (k === SHAFT ? w * 0.19 : k === OPENING ? 48 : 0);
    R[q + EDGE] = edge; masked[i] = k === LIGHT || (k !== VIEW && edge > 0) ? 1 : 0;
    if (row.mask === false) masked[i] = 0;
    for (let j = 0; j < MOTES * 3; j++) mote[i * MOTES * 3 + j] = hash2(j, i * 7 + 3, seed);
    if (k === VIEW || R[q + PAR] !== 1) { bx0 = by0 = -Infinity; bx1 = by1 = Infinity; continue; }   // always in play
    const pad = k === LIGHT ? R[q + RAD] + 40 : edge + Math.abs(R[q + SLANT]) * h;
    const cx = k === LIGHT ? x : R[q + X0] + w * 0.5, cy = k === LIGHT ? y : R[q + Y0] + h * 0.5;
    bx0 = Math.min(bx0, cx - w * 0.5 - pad); bx1 = Math.max(bx1, cx + w * 0.5 + pad);
    by0 = Math.min(by0, cy - h * 0.5 - pad); by1 = Math.max(by1, cy + h * 0.5 + pad);
  }

  /** types and emitters, once the ctx is known (names are looked up in ctx.emit) @param {LiveCtx} ctx */
  const bind = (ctx) => {
    bound = true;
    for (let i = 0; i < n; i++) {
      const row = recipe[i], e = row.emit;
      let id = typeof e === 'number' ? e : -1, shared = typeof e === 'number';
      if (typeof e === 'string') {
        const known = ctx.emit ? ctx.emit[e] : undefined, key = e + ':' + (row.colors ? row.colors.join(',') : '');
        id = typeof known === 'number' ? known : masked[i] ? -1 : cache.get(key) ?? -1;
        shared = id >= 0;
        if (id < 0) { id = ps.define({ ...scaleTable(BUILTIN[e] || BUILTIN.motes, ['speed', 'wander', 'gravity'], UK), colors: row.colors ?? [0xd8d8d8, 0xa8a8a8] }); if (!masked[i]) cache.set(key, id); }
      } else if (e && typeof e === 'object') id = ps.define(e);
      if (masked[i] && shared && id >= 0) {      // the mask is by type: a masked row never flags a type others use
        if (typeof ps.clone !== 'function') throw new Error(`createAmbience: row ${i} is masked and emits a shared particle type (${JSON.stringify(e)}): it needs ps.clone(type) for a private one; pass a ParticleDesc, or mask: false`);
        id = ps.clone(id);
      }
      types[i] = id;
      if (id >= 0 && id < 256 && masked[i]) alphaTypes[id] = 1;
      if (id < 0 || row.puff) continue;
      const em = ems[i] = ps.emitter(id, R[i * NR + X0], R[i * NR + Y0]);
      R[i * NR + RATE] = (row.rate ?? (em.rate > 0 ? em.rate : 6)) * density;
      em.rate = R[i * NR + RATE]; em.active = false;
    }
  };
  /** a point of row i from two numbers 0..1, into RN @param {number} i @param {number} u @param {number} v @param {LiveCtx} ctx */
  const point = (i, u, v, ctx) => {
    const q = i * NR, k = kind[i];
    if (k === LIGHT) { const a = u * TAU, rr = R[q + RAD] * 0.8 * Math.sqrt(v); RN[0] = R[q + X0] + Math.cos(a) * rr; RN[1] = R[q + Y0] + Math.sin(a) * rr; return; }
    if (k === VIEW) {
      // a WORLD point that wraps round the view (not a screen point: it must not ride along with the camera)
      const row = recipe[i], left = ctx.v[CCAMX] - VIEW_PAD, sx = ctx.v[CVW] + 2 * VIEW_PAD, a = u * sx - left;
      const top = Math.max(ctx.v[CCAMY] - 10, row.y0 ?? -Infinity), sy = Math.max(1, Math.min(ctx.v[CCAMY] + ctx.v[CVH] + 10, row.y1 ?? Infinity) - top);
      const b = v * sy - top;
      RN[0] = left + a - Math.floor(a / sx) * sx; RN[1] = top + b - Math.floor(b / sy) * sy;
      return;
    }
    const py = R[q + Y0] + v * R[q + BH];
    RN[0] = R[q + X0] + u * R[q + BW] + R[q + SLANT] * (py - R[q + Y0]); RN[1] = py;
  };
  /** is row i's place within 40 px of the view (a view row: always) @param {number} i @param {LiveCtx} ctx */
  const seen = (i, ctx) => {
    const q = i * NR, k = kind[i];
    if (k === VIEW) return true;
    const pad = 40 + (k === LIGHT ? R[q + RAD] : Math.abs(R[q + SLANT]) * R[q + BH]), cx = ctx.v[CCAMX], cy = ctx.v[CCAMY];
    return R[q + X0] + R[q + BW] + pad >= cx && R[q + X0] - pad <= cx + ctx.v[CVW] && R[q + Y0] + R[q + BH] + pad >= cy && R[q + Y0] - pad <= cy + ctx.v[CVH];
  };
  /** 0..1 mask of row i at a point @param {number} i @param {number} x @param {number} y */
  const rowMask = (i, x, y) => {
    const q = i * NR, k = kind[i], e = R[q + EDGE];
    if (!masked[i]) return 1;
    if (k === LIGHT) {
      const dx = x - R[q + X0], dy = y - R[q + Y0], u = (R[q + RAD] - Math.sqrt(dx * dx + dy * dy)) / (R[q + RAD] * 0.4);
      return (u <= 0 ? 0 : u >= 1 ? 1 : u * u) * R[q + LVL];
    }
    if (k === SHAFT) {
      if (y < R[q + Y0] - e || y > R[q + Y0] + R[q + BH] + e) return 0;
      const u = (R[q + BW] * 0.5 - Math.abs(x - R[q + X0] - R[q + BW] * 0.5 - R[q + SLANT] * (y - R[q + Y0]))) / e;
      return u <= 0 ? 0 : u >= 1 ? 1 : u * u;
    }
    const dx = Math.max(R[q + X0] - x, x - R[q + X0] - R[q + BW], 0), dy = Math.max(R[q + Y0] - y, y - R[q + Y0] - R[q + BH], 0);
    const u = 1 - Math.sqrt(dx * dx + dy * dy) / e;
    return u <= 0 ? 0 : u * u;
  };
  /** the best mask of the rows that emit `type` @param {number} type @param {number} x @param {number} y */
  const maskAt = (type, x, y) => {
    let best = -1;
    for (let i = 0; i < n && best < 1; i++) if (types[i] === type) { const m = rowMask(i, x, y); if (m > best) best = m; }
    return best < 0 ? 1 : best;
  };
  const alphaOf = (/** @type {number} */ type, /** @type {number} */ x, /** @type {number} */ y) => { alphaOut[0] = maskAt(type, x, y); };

  const kit = {
    kind: 'ambience', bounds: new Float32Array([bx0, by0, bx1 - bx0, by1 - by0]), count: n, reactive: false, stat: new Float32Array(2),
    /** its marks and births are world px, on a plane too (life.drawFx hands it the fx itself) */
    fxSpace: /** @type {'world'} */ ('world'),
    /** the plane its rows are anchored on (createLife culls and steps it as a plane kit) @type {import('./core.js').Plane | null | undefined} */
    plane: plane || undefined,
    rows: n, types, alphaTypes, alphaOut, alphaOf, maskAt, rowMask, styles: { alphaTypes, alphaOut, alphaOf },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      if (!bound) bind(ctx);
      const T = ctx.v[CLOOP], t = ctx.v[CT];
      if (plane) planeAt(plane, ctx.v[CCAMX], ctx.v[CCAMY]);
      for (let i = 0, q = 0; i < n; i++, q += NR) {
        const lamp = recipe[i].lamp, em = ems[i];
        if (lamp) {                                          // a lamp on a plane: its pos is that plane's layer px
          const lp = lamp.plane || null;
          if (lp && lp !== plane) planeAt(lp, ctx.v[CCAMX], ctx.v[CCAMY]);
          R[q + X0] = lamp.pos[0] + (lp ? lp.off[0] : 0); R[q + Y0] = lamp.pos[1] + (lp ? lp.off[1] : 0); R[q + LVL] = lamp.level;
        } else if (onP[i] && plane) { R[q + X0] = R[q + HX] + plane.off[0]; R[q + Y0] = R[q + HY] + plane.off[1]; }   // the layer's own whole-px step
        else if (R[q + PAR] !== 1) {                         // a place on a far plane: it rides that layer
          R[q + X0] = R[q + HX] + ctx.v[CCAMX] * (1 - R[q + PAR]); R[q + Y0] = R[q + HY] + ctx.v[CCAMY] * (1 - R[q + PAR]);
        }
        const on = !(T > 0) && types[i] >= 0 && R[q + LVL] > 0 && seen(i, ctx);
        if (em) {
          if (em.active !== on) em.active = on;
          if (!on) continue;
          roll(); point(i, RN[0], RN[1], ctx);
          em.x = RN[0]; em.y = RN[1];
          const rate = R[q + RATE] * R[q + LVL];
          if (em.rate !== rate) em.rate = rate;
        } else if (on && t >= R[q + NEXT]) {                 // a puff row
          const pf = /** @type {[number, number, number]} */ (recipe[i].puff);
          roll(); point(i, RN[0], RN[1], ctx);
          ps.burst(types[i], RN[0], RN[1], Math.max(1, Math.round(pf[0] * density)));
          roll(); R[q + NEXT] = t + pf[1] + (pf[2] - pf[1]) * RN[0];
        }
      }
    },
    /** Out of the update range (the manager calls it): every emitter off; the next update switches them on again. */
    sleep() { for (let i = 0; i < n; i++) if (ems[i]) ems[i].active = false; },
    /** Loop mode only: every row's specks, closed-form. @param {any} fx @param {LiveCtx} ctx */
    drawFx(fx, ctx) {
      const T = ctx.v[CLOOP], t = ctx.v[CT];
      if (!(T > 0)) return;
      fx.style(FX_LOOP);
      if (plane) { FXZ.z = plane.z; fx.style(FXZ); }           // behind what is nearer than its plane
      for (let i = 0, q = 0; i < n; i++, q += NR) {
        const row = recipe[i];
        if (!(R[q + LVL] > 0) || !seen(i, ctx)) continue;
        const life = snapPeriod(row.life ?? 3, T), cnt = Math.min(MOTES, Math.max(1, Math.round((row.rate ?? 6) * density * life)));
        const vx = row.drift ? row.drift[0] : 2 * UK, vy = row.drift ? row.drift[1] : -1 * UK, a0 = row.alpha ?? 0.5, col = row.colors ? row.colors[0] : 0xd8d8d8;
        for (let j = 0, k = i * MOTES * 3; j < cnt; j++, k += 3) {
          const p = t / life + mote[k + 2], age = p - Math.floor(p);
          point(i, mote[k], mote[k + 1], ctx);
          const x = Math.floor(RN[0] + vx * age * life), y = Math.floor(RN[1] + vy * age * life);
          const a = a0 * Math.sin(age * Math.PI) * (kind[i] === VIEW ? 1 : rowMask(i, x, y));
          if (a > 0.02) fx.rect(x, y, 1, 1, col, a);
        }
      }
      fx.style(FX_OFF);
    },
    reset() {
      RS[0] = seed;
      for (let i = 0, q = 0; i < n; i++, q += NR) { if (ems[i]) ems[i].active = false; R[q + NEXT] = recipe[i].puff ? hash2(i, 77, seed) * recipe[i].puff[2] : 0; }
    },
  };
  kit.reset();
  return kit;
}
