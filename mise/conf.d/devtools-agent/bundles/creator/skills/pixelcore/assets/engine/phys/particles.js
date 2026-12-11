// @ts-check
// Pooled struct-of-arrays particle system (dust, sparks, debris, motes, rain, smoke, embers…).
//
//   const ps = createParticles({ capacity: 4096, seed });
//   const DUST = ps.define({ burst: 6, angle: -90, spread: 120, speed: [10, 40], life: [0.2, 0.5],
//                            gravity: 60, drag: 3, size: [2, 1], colors: [0x9a9a9a, 0x5c5c5c], alpha: [0.9, 0] });
//   ps.burst(DUST, x, y);                       // one-shot
//   const em = ps.emitter(MOTES, x, y);         // continuous (rate particles / second)
//   ps.update(dt, tilemap, wind.sample);        // each fixed tick
//   ps.drawInto(r.batch, r.fx, { solid, alpha, add, byType });   // preferred: no callback, no boxed floats
//   ps.draw((x, y, size, color, alpha, emissive, blend) => r.fx.rect(...));   // generic callback
//
// Example descriptors (neutral greys — take colours from YOUR palette ramps, never invent new hues here):
//   landing dust  { burst: 8, angle: -90, spread: 170, speed: [20, 60], life: [0.25, 0.5], gravity: 80, drag: 5,
//                   size: [2.4, 1], colors: [0xb0b0b0, 0x707070], alpha: [0.85, 0], wind: 1 }
//   hit sparks    { burst: 6, angle: 0, spread: 70, speed: [60, 160], life: [0.1, 0.25], drag: 6, size: [2, 1],
//                   colors: [0xffffff, 0xc8c8c8], alpha: [1, 0.2], emissive: [1, 0.4], blend: 'add',
//                   collide: 'bounce', bounce: 0.5 }
//   debris        { burst: 7, angle: -90, spread: 140, speed: [40, 120], life: [0.5, 0.9], gravity: 600,
//                   size: [2, 2], colors: [0x606060, 0x404040], alpha: [1, 1, 0], collide: 'bounce',
//                   bounce: 0.35, friction: 0.4, blend: 'solid' }
//   floating motes{ rate: 6, spread: 360, speed: [1, 6], life: [3, 7], wander: 14, wind: 0.8, size: [1, 1],
//                   colors: [0xe0e0e0], alpha: [0, 0.8, 0.8, 0], emissive: [0.6, 0.6], blend: 'add', area: [640, 360] }
//   rain          { rate: 120, angle: 100, spread: 4, speed: [260, 320], life: [0.6, 0.9], size: [1, 1],
//                   colors: [0xc0c8d0], alpha: [0.5, 0.5], collide: 'die', area: [700, 10] }
//   rising smoke  { rate: 10, angle: -90, spread: 25, speed: [14, 30], life: [0.8, 1.6], gravity: -12, drag: 0.8,
//                   wind: 2.5, size: [2, 5], colors: [0x8c8c8c, 0x6a6a6a], alpha: [0, 0.45, 0.25, 0] }
// WEATHER (rain, snow, blown grit, leaves, ash) is a SHEET of particles at a depth: give each particle a position in
// the sheet's own px (closed form in loops: core/period.js loopParticles) and draw it at
//   wrapSpan(lx, parallax, r.camera.x, span) , wrapSpan(ly, parallax, r.camera.y, spanY)
// — the sheet scrolls at its parallax (near sheets faster, far ones slower: depth) and wraps round the view, so a
// fixed number of particles covers any scene. In a loop with a moving camera use loopPan(...).span(p, view) for span
// (world/camera.js): the wrap then lines up at the seam. Draw weather under fx.style({ air: true }) so a rigid-light
// check can switch it off (fx.skipAir), and give each sheet the z of its depth so nearer layers hide it.
// Particles are cosmetic: keep marks ≥ 2 px (1 px specks turn into isolated noise after the palette snap), and
// give emissive particles a tiny size — the bloom does the glow.
//
// CONTACTS (off by default): a type defined with `report: true` appends one row [x, y, type, speed] to ps.hits
// (Float32Array, HIT_STRIDE floats per row, at most 64 rows per tick; further ones are dropped) whenever one of its
// particles dies on a solid ('die'), bounces, sticks or dies in water; ps.hitKind[row] says which (HIT_DIE,
// HIT_BOUNCE, HIT_STICK, HIT_WATER) and ps.hitCount how many rows this tick holds. update() empties the list first,
// so read it after update() and before the next one. No callback, no allocation.
//
// All state lives in typed arrays sized once at creation; update() and draw() allocate nothing.
// When the pool is full new particles are dropped (ps.dropped counts them). Randomness comes from a
// seeded generator, so a given seed + call sequence always produces the same particles.
//
// Allocation notes (measured): a float passed to a non-inlined call is a heap number, and code that runs only
// a few times per tick stays in the baseline JIT tier, which boxes every float. So the generator runs on a
// Uint32Array slot writing into a Float64Array (bit-identical mulberry32), spawn() reads its inputs from a
// Float64Array, and createParticles() runs every code path once with throw-away particles (warm()) before the
// first real tick, then restores the untouched state. `styles.alphaOf` may write its result into
// `styles.alphaOut[0]` instead of returning a float (see drawInto()).

import { mixHex } from '../core/math.js';

/**
 * World px of a point that lives at `l` on a wrapping sheet of parallax p: the sheet scrolls at p (like a baked layer
 * of that parallax) and repeats every `span` px, offset by `margin` so a particle leaves the view before it wraps.
 * span ≥ view + 2·margin covers the whole view. One axis per call (x with r.camera.x, y with r.camera.y).
 * @param {number} l position on the sheet (px, any value) @param {number} parallax @param {number} cam r.camera.x / y
 * @param {number} span repeat (px) @param {number} [margin] px (16)
 */
export function wrapSpan(l, parallax, cam, span, margin = 16) {
  const s = l - Math.floor(cam * parallax) + margin;
  return Math.floor(cam) + (s - Math.floor(s / span) * span) - margin;
}

/** floats per row of ps.hits: x, y, particle type id, speed (px/s) at the contact */
export const HIT_STRIDE = 4;
/** rows ps.hits holds per tick */
export const HIT_CAP = 64;
/** ps.hitKind values: died on a solid, bounced, stuck, died in water */
export const HIT_DIE = 1, HIT_BOUNCE = 2, HIT_STICK = 3, HIT_WATER = 4;

const LUT = 16;           // samples per over-life curve
const DEG = Math.PI / 180;
const NO_STYLES = Object.freeze({});
/** floats per record handed to FxBatch.points(buf, n): x, y, size, colour (0xRRGGBB), alpha, kind (0 point, 1 circle) */
export const FX_POINT_STRIDE = 6;
const PBUF_N = 256;
const pbuf = new Float32Array(PBUF_N * FX_POINT_STRIDE);

/** A scalar over the particle's life: a constant, [start, end], or evenly spaced keys [k0, k1, k2, ...]. */
/** @typedef {number | number[]} Curve */

/**
 * @typedef {Object} ParticleDesc
 * @property {number} [rate]        particles per second for emitters (default 0)
 * @property {number} [burst]       particles per burst() call (default 8)
 * @property {number} [angle]       cone centre in degrees: 0 = +x, 90 = down, -90 = up (default -90)
 * @property {number} [spread]      full cone width in degrees (default 360)
 * @property {number | [number, number]} [speed]   px/s, or [min, max] (default [10, 40])
 * @property {number | [number, number]} [life]    seconds, or [min, max] (default [0.4, 0.8])
 * @property {number} [gravity]     px/s², + is down; negative rises (default 0)
 * @property {number} [drag]        velocity lost per second, 1/s (default 0)
 * @property {number} [wind]        wind response 1/s: how quickly it takes on the wind's velocity (default 0)
 * @property {number} [wander]      random sideways flutter acceleration, px/s² (motes, fireflies; default 0)
 * @property {Curve} [size]         px over life (default [2, 1])
 * @property {number[]} [colors]    0xRRGGBB ramp over life (default [0xffffff])
 * @property {boolean} [smooth]     interpolate the colour ramp in Oklab instead of stepping (default false)
 * @property {Curve} [alpha]        opacity over life (default [1, 0])
 * @property {Curve} [emissive]     0..1 over life: how much it glows / lights the scene (default 0)
 * @property {'none' | 'die' | 'bounce' | 'stick'} [collide]   reaction to solid tiles (default 'none')
 * @property {number} [bounce]      restitution for 'bounce' (default 0.4)
 * @property {number} [friction]    tangential loss per bounce, 0..1 (default 0.3)
 * @property {boolean} [dieInWater] extinguish in water tiles (embers, sparks)
 * @property {'add' | 'alpha' | 'solid'} [blend]   how the renderer should composite it (default 'alpha')
 * @property {[number, number]} [area]  spawn box w, h in px centred on the emit point (default [0, 0])
 * @property {number} [inherit]     fraction of the emitter's / caller's velocity added at birth (default 0)
 * @property {boolean} [report]     list this type's contacts in ps.hits (default false; see the header)
 *
 * @typedef {Object} Emitter
 * @property {number} type
 * @property {number} x
 * @property {number} y
 * @property {number} vx            emitter velocity for `inherit`
 * @property {number} vy
 * @property {boolean} active       pause/resume emission
 * @property {number} rate          particles per second (starts at the descriptor's rate)
 * @property {number} angle         cone centre override in degrees (NaN = descriptor's)
 * @property {() => void} remove
 *
 * @typedef {(x: number, y: number, size: number, color: number, alpha: number, emissive: number,
 *            blend: 'add' | 'alpha' | 'solid', type: number) => void} ParticleDraw
 *
 * @typedef {ReturnType<typeof createParticles>} Particles
 */

/** @param {Curve | undefined} c @param {Curve} dflt @returns {Float32Array} */
function bakeCurve(c, dflt) {
  const v = c === undefined ? dflt : c;
  const keys = typeof v === 'number' ? [v, v] : v.length === 1 ? [v[0], v[0]] : v;
  const out = new Float32Array(LUT);
  for (let i = 0; i < LUT; i++) {
    const f = (i / (LUT - 1)) * (keys.length - 1);
    const k = Math.min(keys.length - 2, Math.floor(f));
    out[i] = keys[k] + (keys[k + 1] - keys[k]) * (f - k);
  }
  return out;
}

/** @param {number | [number, number] | undefined} v @param {[number, number]} dflt @returns {[number, number]} */
const range = (v, dflt) => (v === undefined ? dflt : typeof v === 'number' ? [v, v] : v);

/**
 * @param {{ capacity?: number, seed?: number }} [opts]
 */
export function createParticles(opts = {}) {
  const cap = opts.capacity ?? 2048;
  // mulberry32 — the arithmetic of core/rng.js makeRng(), bit for bit, on typed state (see the header)
  const RS = new Uint32Array(1);
  RS[0] = (opts.seed ?? 1) >>> 0;
  const RN = new Float64Array(8);
  /** the next `n` (<= 8) numbers of the sequence, each in [0, 1), into RN */
  function roll(/** @type {number} */ n) {
    let a = RS[0];
    for (let k = 0; k < n; k++) {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      RN[k] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    RS[0] = a;
  }
  const x = new Float32Array(cap), y = new Float32Array(cap);
  const vx = new Float32Array(cap), vy = new Float32Array(cap);
  const age = new Float32Array(cap), life = new Float32Array(cap);
  const phase = new Float32Array(cap);      // per-particle random 0..1 (wander phase)
  const kind = new Uint16Array(cap);
  const stuck = new Uint8Array(cap);
  const windOut = new Float32Array(2);
  const hits = new Float32Array(HIT_CAP * HIT_STRIDE), hitKind = new Uint8Array(HIT_CAP);
  const HV = new Float64Array(2);           // velocity at the contact (typed: a float argument would be boxed)
  /** one contact of particle i (a type with report: true) at the whole px (hx, hy), moving at HV */
  function hit(/** @type {number} */ i, /** @type {number} */ what, /** @type {number} */ hx, /** @type {number} */ hy) {
    const n = ps.hitCount;
    if (n >= HIT_CAP) return;
    const o = n * HIT_STRIDE;
    hits[o] = hx; hits[o + 1] = hy; hits[o + 2] = kind[i]; hits[o + 3] = Math.sqrt(HV[0] * HV[0] + HV[1] * HV[1]);
    hitKind[n] = what;
    ps.hitCount = n + 1;
  }
  // spawn() reads its float inputs from here: a double passed to a function that is not inlined is a heap
  // number per argument — position, base velocity, angle, spread
  const SP = new Float64Array(6);
  const SP_X = 0, SP_Y = 1, SP_VX = 2, SP_VY = 3, SP_ANGLE = 4, SP_SPREAD = 5;

  /** compiled descriptors */
  /** @type {Array<{
   *   rate: number, burst: number, angle: number, spread: number, sp0: number, sp1: number, l0: number, l1: number,
   *   gravity: number, drag: number, wind: number, wander: number, size: Float32Array, color: Uint32Array,
   *   alpha: Float32Array, emissive: Float32Array, collide: number, bounce: number, friction: number,
   *   dieInWater: boolean, blend: 'add' | 'alpha' | 'solid', aw: number, ah: number, inherit: number,
   *   report: boolean }>} */
  const types = [];
  /** @type {Array<Emitter & { acc: number, dead: boolean }>} */
  const emitters = [];
  const COLLIDE = { none: 0, die: 1, bounce: 2, stick: 3 };

  /**
   * One particle of type `t` from SP: position, base velocity, angle and spread in degrees (NaN = the descriptor's).
   * @param {number} t type id
   */
  function spawn(t) {
    if (ps.count >= cap) { ps.dropped++; return; }
    const d = types[t];
    const i = ps.count++;
    const angle = SP[SP_ANGLE], spread = SP[SP_SPREAD];
    roll(6);                                  // six draws per particle, always in the same order
    const a = ((angle === angle ? angle : d.angle) + (RN[0] - 0.5) * (spread === spread ? spread : d.spread)) * DEG;
    const s = d.sp0 + (d.sp1 - d.sp0) * RN[1];
    x[i] = SP[SP_X] + (RN[2] - 0.5) * d.aw;
    y[i] = SP[SP_Y] + (RN[3] - 0.5) * d.ah;
    vx[i] = Math.cos(a) * s + SP[SP_VX] * d.inherit;
    vy[i] = Math.sin(a) * s + SP[SP_VY] * d.inherit;
    age[i] = 0;
    life[i] = d.l0 + (d.l1 - d.l0) * RN[4];
    phase[i] = RN[5];
    kind[i] = t;
    stuck[i] = 0;
  }

  /** @param {number} i */
  function kill(i) {
    const last = --ps.count;
    if (i !== last) {
      x[i] = x[last]; y[i] = y[last]; vx[i] = vx[last]; vy[i] = vy[last];
      age[i] = age[last]; life[i] = life[last]; phase[i] = phase[last];
      kind[i] = kind[last]; stuck[i] = stuck[last];
    }
  }

  const ps = {
    /** live particles */
    count: 0,
    capacity: cap,
    /** particles refused because the pool was full */
    dropped: 0,
    /** raw arrays (valid for indices < count) for consumers that want to batch without the callback */
    x, y, vx, vy, age, life, kind,
    /** contacts of the last update() of types with `report: true`: hitCount rows of [x, y, type, speed] (the header) */
    hits, hitKind, hitCount: 0,

    /**
     * Compile an emitter descriptor; returns the type id used by burst()/emitter().
     * @param {ParticleDesc} desc
     * @returns {number}
     */
    define(desc) {
      const sp = range(desc.speed, [10, 40]);
      const lf = range(desc.life, [0.4, 0.8]);
      const cols = desc.colors && desc.colors.length ? desc.colors : [0xffffff];
      const color = new Uint32Array(LUT);
      for (let i = 0; i < LUT; i++) {
        const f = (i / (LUT - 1)) * (cols.length - 1);
        if (desc.smooth && cols.length > 1) {
          const k = Math.min(cols.length - 2, Math.floor(f));
          color[i] = mixHex(cols[k], cols[k + 1], f - k);
        } else {
          color[i] = cols[Math.min(cols.length - 1, Math.floor((i / LUT) * cols.length))];
        }
      }
      types.push({
        rate: desc.rate ?? 0, burst: desc.burst ?? 8,
        angle: desc.angle ?? -90, spread: desc.spread ?? 360,
        sp0: sp[0], sp1: sp[1], l0: lf[0], l1: lf[1],
        gravity: desc.gravity ?? 0, drag: desc.drag ?? 0, wind: desc.wind ?? 0, wander: desc.wander ?? 0,
        size: bakeCurve(desc.size, [2, 1]), color,
        alpha: bakeCurve(desc.alpha, [1, 0]), emissive: bakeCurve(desc.emissive, 0),
        collide: COLLIDE[desc.collide ?? 'none'], bounce: desc.bounce ?? 0.4, friction: desc.friction ?? 0.3,
        dieInWater: !!desc.dieInWater, blend: desc.blend ?? 'alpha',
        aw: desc.area ? desc.area[0] : 0, ah: desc.area ? desc.area[1] : 0, inherit: desc.inherit ?? 0,
        report: !!desc.report,
      });
      return types.length - 1;
    },

    /**
     * A second type id with the compiled descriptor of `type` (its tables are shared, never written): a PRIVATE id
     * for a caller that flags its particles by type (drawInto styles.alphaTypes: live/ambience.js masks by type).
     * @param {number} type @returns {number}
     */
    clone(type) {
      if (!types[type]) throw new Error(`particles.clone: no type ${type}`);
      types.push({ ...types[type] });
      return types.length - 1;
    },

    /**
     * Emit a one-shot burst.
     * @param {number} type @param {number} px @param {number} py
     * @param {number} [count]   default: the descriptor's `burst`
     * @param {number} [angle]   cone centre override, degrees (e.g. along a hit direction)
     * @param {number} [bvx]     base velocity (scaled by the descriptor's `inherit`)
     * @param {number} [bvy]
     * @param {number} [spread]  cone width override, degrees
     */
    burst(type, px, py, count, angle = NaN, bvx = 0, bvy = 0, spread = NaN) {
      const n = count ?? types[type].burst;
      SP[SP_X] = px; SP[SP_Y] = py; SP[SP_VX] = bvx; SP[SP_VY] = bvy; SP[SP_ANGLE] = angle; SP[SP_SPREAD] = spread;
      for (let i = 0; i < n; i++) spawn(type);
    },

    /**
     * Create a continuous emitter (uses the descriptor's `rate`). Move it by writing x / y.
     * @param {number} type @param {number} px @param {number} py
     * @returns {Emitter}
     */
    emitter(type, px, py) {
      /** @type {Emitter & { acc: number, dead: boolean }} */
      const e = {
        type, x: px, y: py, vx: 0, vy: 0, active: true, rate: types[type].rate, angle: NaN,
        acc: 0, dead: false,
        remove() { e.dead = true; },
      };
      emitters.push(e);
      return e;
    },

    /**
     * Advance every emitter and particle one step.
     * @param {number} dt
     * @param {import('./tilemap.js').Tilemap | null} [tilemap]   needed for collide / dieInWater
     * @param {import('./verlet.js').WindFn | null} [wind]
     */
    update(dt, tilemap = null, wind = null) {
      ps.hitCount = 0;
      for (let e = emitters.length - 1; e >= 0; e--) {
        const em = emitters[e];
        if (em.dead) { emitters.splice(e, 1); continue; }
        if (!em.active || em.rate <= 0) continue;
        // (the accumulator in a local: a float stored to an object field is boxed on every store)
        let acc = em.acc + em.rate * dt;
        if (acc >= 1) {
          SP[SP_X] = em.x; SP[SP_Y] = em.y; SP[SP_VX] = em.vx; SP[SP_VY] = em.vy; SP[SP_ANGLE] = em.angle; SP[SP_SPREAD] = NaN;
          while (acc >= 1) { acc -= 1; spawn(em.type); }
        }
        em.acc = acc;
      }
      for (let i = 0; i < ps.count; i++) {
        const a = age[i] + dt;
        if (a >= life[i]) { kill(i); i--; continue; }
        age[i] = a;
        if (stuck[i]) continue;
        const d = types[kind[i]];
        let pvx = vx[i], pvy = vy[i];
        pvy += d.gravity * dt;
        // (Math.max / Math.min, not `k < 0 ? 0 : k`: a small integer in one arm of a ternary makes the engine box
        //  the float in the other: two heap numbers per particle and tick)
        if (d.drag > 0) {
          const kk = Math.max(0, 1 - d.drag * dt);
          pvx *= kk; pvy *= kk;
        }
        if (wind && d.wind > 0) {
          // whole pixels on purpose: a non-integer argument is boxed at the call (2 heap numbers per particle and
          // tick); the wind field does not vary inside a pixel
          wind(x[i] | 0, y[i] | 0, windOut);
          const k = Math.min(1, d.wind * dt);
          pvx += (windOut[0] - pvx) * k;
          pvy += (windOut[1] - pvy) * k;
        }
        if (d.wander > 0) {
          // smooth per-particle flutter: two incommensurate sines keyed by the particle's phase
          const ph = phase[i] * 6.2832;
          pvx += Math.sin(a * 5.3 + ph) * d.wander * dt;
          pvy += Math.cos(a * 4.1 + ph * 1.7) * d.wander * dt * 0.6;
        }
        let nx = x[i] + pvx * dt, ny = y[i] + pvy * dt;
        if (tilemap && (d.dieInWater || d.collide !== 0)) {
          // the tile queries get WHOLE pixels (the pixel that holds the point: the same tile, and an integer is not
          // boxed at the call — two heap numbers per query otherwise)
          const ix = Math.floor(nx) | 0, iy = Math.floor(ny) | 0;
          if (d.dieInWater && tilemap.waterAt(ix, iy)) { if (d.report) { HV[0] = pvx; HV[1] = pvy; hit(i, HIT_WATER, ix, iy); } kill(i); i--; continue; }
          if (d.collide !== 0 && tilemap.solidAt(ix, iy)) {
            if (d.report) { HV[0] = pvx; HV[1] = pvy; hit(i, d.collide, ix, iy); }   // COLLIDE ids = HIT_DIE / HIT_BOUNCE / HIT_STICK
            if (d.collide === 1) { kill(i); i--; continue; }
            if (d.collide === 3) { stuck[i] = 1; vx[i] = 0; vy[i] = 0; continue; }
            const keep = 1 - d.friction, ox = Math.floor(x[i]) | 0, oy = Math.floor(y[i]) | 0;
            if (!tilemap.solidAt(ix, oy)) { pvy = -pvy * d.bounce; pvx *= keep; ny = y[i]; }
            else if (!tilemap.solidAt(ox, iy)) { pvx = -pvx * d.bounce; pvy *= keep; nx = x[i]; }
            else { pvx = -pvx * d.bounce; pvy = -pvy * d.bounce; nx = x[i]; ny = y[i]; }
          }
        }
        vx[i] = pvx; vy[i] = pvy;
        x[i] = nx; y[i] = ny;
      }
    },

    /**
     * Hand every live particle to `cb(x, y, size, color, alpha, emissive, blend, type)`.
     * Pass `blend` to visit only one blend group (so the renderer can batch per blend mode).
     * @param {ParticleDraw} cb
     * @param {'add' | 'alpha' | 'solid'} [blend]
     */
    draw(cb, blend) {
      const n = ps.count;
      for (let i = 0; i < n; i++) {
        const d = types[kind[i]];
        if (blend !== undefined && d.blend !== blend) continue;
        const f = age[i] / life[i];
        const k = f >= 1 ? LUT - 1 : (f * (LUT - 1) + 0.5) | 0;
        const al = d.alpha[k];
        if (al <= 0) continue;
        cb(x[i], y[i], d.size[k], d.color[f >= 1 ? LUT - 1 : (f * LUT) | 0], al, d.emissive[k], d.blend, kind[i]);
      }
    },

    /**
     * Draw every live particle straight into the renderer's batches — no per-particle callback
     * (the callback of draw() boxes its float arguments). Same picture as three draw() calls, in this order:
     *   'solid'  batch.rect, a pixel-snapped size×size square, Batch style `styles.solid`
     *   'alpha'  fx.circle (size >= 2.5) or fx.point, FxBatch style `styles.alpha`
     *   'add'    fx.point, FxBatch style `styles.add`
     * `styles.byType[type]` overrides the FxBatch style of one particle type (steam, motes);
     * `styles.alphaOf(type, x, y)` is called only for the types flagged in `styles.alphaTypes`
     * and multiplies their alpha (<= 0 skips the particle); its x, y are the WHOLE pixel that holds the particle.
     * With `styles.alphaOut` (a Float32Array or Float64Array of length >= 1) alphaOf() writes its factor into
     * `alphaOut[0]` and its return value is ignored — a float returned across a call is a heap number per particle.
     * @param {{ rect: Function, style: Function } | null} batch   r.batch (null skips 'solid')
     * @param {{ point: Function, circle: Function, style: Function, rect?: Function, points?: Function } | null} fx   r.fx (null skips 'alpha' / 'add')
     * @param {{ solid?: any, alpha?: any, add?: any, byType?: ArrayLike<any>, alphaTypes?: ArrayLike<any>,
     *           alphaOf?: (type: number, x: number, y: number) => number | void, alphaOut?: Float32Array | Float64Array }} [styles]
     * @returns {number} particles drawn
     */
    drawInto(batch, fx, styles = NO_STYLES) {
      const n = ps.count;
      if (n === 0) return 0;
      let drawn = 0;
      if (batch) {
        let styled = false;
        for (let i = 0; i < n; i++) {
          const d = types[kind[i]];
          if (d.blend !== 'solid') continue;
          const f = age[i] / life[i];
          const k = f >= 1 ? LUT - 1 : (f * (LUT - 1) + 0.5) | 0;
          if (d.alpha[k] <= 0) continue;
          if (!styled) { styled = true; if (styles.solid) batch.style(styles.solid); }
          const s = Math.max(1, Math.round(d.size[k])) | 0;          // whole numbers: nothing is boxed at the call
          batch.rect(Math.floor(x[i] - s * 0.5) | 0, Math.floor(y[i] - s * 0.5) | 0, s, s, d.color[f >= 1 ? LUT - 1 : (f * LUT) | 0]);
          drawn++;
        }
      }
      if (!fx) return drawn;
      const byType = styles.byType, alphaTypes = styles.alphaTypes, alphaOf = styles.alphaOf;
      const alphaOut = styles.alphaOut || null;
      // FxBatch.points(buf, n) — records of FX_POINT_STRIDE floats: x, y, size, colour, alpha, kind (0 point,
      // 1 circle of radius size/2) — is the allocation-free path (a float handed to fx.point / fx.circle is boxed
      // at the call: 4 heap numbers per particle). Used when the FxBatch has points(); otherwise the calls below.
      const typed = typeof /** @type {any} */ (fx).points === 'function';
      // …without it a point is handed over as the pixel-snapped square it becomes (the arithmetic of
      // FxBatch.point, done here): fx.rect(x0, y0, s, s) takes whole numbers, so only the alpha is still boxed —
      // one heap number per particle instead of four
      const rects = !typed && typeof /** @type {any} */ (fx).rect === 'function';
      let nb = 0;
      /** @type {any} */ let cur = null;
      for (let pass = 0; pass < 2; pass++) {
        const want = pass === 0 ? 'alpha' : 'add';
        const base = pass === 0 ? styles.alpha : styles.add;
        for (let i = 0; i < n; i++) {
          const t = kind[i], d = types[t];
          if (d.blend !== want) continue;
          const f = age[i] / life[i];
          const k = f >= 1 ? LUT - 1 : (f * (LUT - 1) + 0.5) | 0;
          let al = d.alpha[k];
          if (al <= 0) continue;
          // (whole pixels: a float argument of a callback is a heap number per call)
          if (alphaOf && alphaTypes && alphaTypes[t]) {
            if (alphaOut !== null) { alphaOf(t, Math.floor(x[i]) | 0, Math.floor(y[i]) | 0); al *= alphaOut[0]; }
            else al *= /** @type {number} */ (alphaOf(t, Math.floor(x[i]) | 0, Math.floor(y[i]) | 0));
            if (al <= 0) continue;
          }
          const st = (byType && byType[t]) || base;
          if (st && st !== cur) {
            if (nb > 0) { /** @type {any} */ (fx).points(pbuf, nb); nb = 0; }
            cur = st; fx.style(st);
          }
          const sz = d.size[k], col = d.color[f >= 1 ? LUT - 1 : (f * LUT) | 0];
          if (typed) {
            if (nb === PBUF_N) { /** @type {any} */ (fx).points(pbuf, nb); nb = 0; }
            const o = nb++ * FX_POINT_STRIDE;
            pbuf[o] = x[i]; pbuf[o + 1] = y[i]; pbuf[o + 2] = sz; pbuf[o + 3] = col; pbuf[o + 4] = al; pbuf[o + 5] = pass === 0 && sz >= 2.5 ? 1 : 0;
          } else if (pass === 0 && sz >= 2.5) fx.circle(x[i], y[i], sz * 0.5, col, al);
          else if (rects) {
            const sq = sz < 1 ? 1 : Math.round(sz) | 0, h = (sq - 1) * 0.5;
            /** @type {any} */ (fx).rect(Math.floor(x[i] - h) | 0, Math.floor(y[i] - h) | 0, sq, sq, col, al);
          } else fx.point(x[i], y[i], sz, col, al);
          drawn++;
        }
        if (nb > 0) { /** @type {any} */ (fx).points(pbuf, nb); nb = 0; }
      }
      return drawn;
    },

    /** Number of live emitters. */
    emitterCount: () => emitters.length,

    /** Remove every particle (and optionally every emitter) — scene change. */
    clear(alsoEmitters = false) {
      ps.count = 0;
      if (alsoEmitters) emitters.length = 0;
    },
  };

  /**
   * Run every code path once with throw-away particles, then put the system back exactly as it was created (see
   * the header: complete type feedback before the first real tick). About 1 ms; `opts.warm === false` skips it.
   */
  function warm() {
    const seed0 = RS[0];
    const T = [
      ps.define({ burst: 2, gravity: 60, drag: 3, wind: 1, wander: 20, report: true, collide: 'bounce', bounce: 0.45, friction: 0.25, blend: 'solid', size: [2, 1], inherit: 0.5, area: [4, 4], life: [0.2, 0.6] }),
      ps.define({ burst: 2, gravity: -20.5, wind: 0.8, collide: 'die', dieInWater: true, report: true, blend: 'add', emissive: [1, 0.2], size: [1.5, 1], colors: [0xffffff, 0x808080], smooth: true, life: [0.2, 0.6] }),
      ps.define({ burst: 1, drag: 0.8, collide: 'stick', blend: 'alpha', size: [2, 5], alpha: [0, 0.45, 0.25, 0], life: [0.2, 0.6] }),
      ps.define({ rate: 45, burst: 1, wander: 14, blend: 'add', alpha: [0, 0.8, 0.8, 0], life: [0.05, 0.3], speed: 3.5 }),
      ps.define({ burst: 1, blend: 'alpha', size: 1.25, alpha: 0.5, life: 0.25, spread: 0, angle: 90, speed: [20.5, 60.5], gravity: 400.5, collide: 'bounce' }),
    ];
    const em = ps.emitter(T[3], 0.5, -3.5);
    em.vx = 1.5; em.vy = -0.5;
    for (let k = 0; k < 420; k++) {
      const t = T[k % 5];
      if ((k & 3) === 0) ps.burst(t, (k % 37) - 18.5, (k % 5) - 2.5);
      else if ((k & 3) === 1) ps.burst(t, (k % 29) - 14.5, -1.5, 2, -45.5, 3.5, -2.5, 30.5);
      em.x = (k % 11) - 5.5; em.angle = k & 8 ? NaN : -80.5;
      ps.update(1 / 60, k & 1 ? WARM_TILES : null, k & 2 ? WARM_WIND : null);
      if (k & 4) ps.drawInto(WARM_BATCH, WARM_FX, k & 8 ? WARM_STYLES : WARM_STYLES_OUT);
      else if (k & 16) ps.drawInto(null, k & 32 ? WARM_FX : WARM_FX_OLD, NO_STYLES);
      else ps.draw(WARM_CB, k & 8 ? 'add' : undefined);
    }
    ps.count = 0; ps.dropped = 0; ps.hitCount = 0; emitters.length = 0; types.length = 0; RS[0] = seed0;
  }
  if (/** @type {any} */ (opts).warm !== false) warm();
  return ps;
}

// stand-ins of warm(): a tile field with a floor, two walls and a pool; a breeze; sinks for the draw calls
const WARM_TILES = /** @type {any} */ ({ solidAt: (/** @type {number} */ px, /** @type {number} */ py) => py >= 12 || px <= -22 || px >= 22, waterAt: (/** @type {number} */ px, /** @type {number} */ py) => py >= 6 && px > 8 && px < 14 });
const WARM_WIND = (/** @type {number} */ px, /** @type {number} */ py, /** @type {Float32Array} */ out) => { out[0] = 6.5 - (px & 7); out[1] = -1.5 + (py & 3) * 0.25; };
const WARM_SINK = () => {};
const WARM_BATCH = { rect: WARM_SINK, style: WARM_SINK };
const WARM_FX = { point: WARM_SINK, circle: WARM_SINK, rect: WARM_SINK, points: WARM_SINK, style: WARM_SINK };
const WARM_FX_OLD = { point: WARM_SINK, circle: WARM_SINK, style: WARM_SINK };
const WARM_OUT = new Float32Array(1);
const WARM_STYLES = { solid: {}, alpha: {}, add: {}, byType: [null, {}], alphaTypes: [0, 1, 0, 1], alphaOf: (/** @type {number} */ _t, /** @type {number} */ px, /** @type {number} */ _py) => 0.25 + (px & 3) * 0.25 };
const WARM_STYLES_OUT = { alpha: {}, add: {}, alphaTypes: [0, 1, 0, 1], alphaOut: WARM_OUT, alphaOf: (/** @type {number} */ _t, /** @type {number} */ px, /** @type {number} */ _py) => { WARM_OUT[0] = 0.25 + (px & 3) * 0.25; } };
const WARM_CB = WARM_SINK;
