// @ts-check
// live/life — the manager of a scene's living kits (live/*, fxkit/*): one wind, one table of disturbers, one clock.
//
//   const life = createLife({ wind, particles: ps, events: app.events, collider, view: [640, 360], seed: 7 });
//   const grass = life.add(createBlades({ ... }));          // add(kit) returns the kit
//   // tick:   life.actor(hero.box, hero.vx, hero.vy); life.update(dt, camera); ps.update(dt, collider, wind.sample);
//   // frame:  life.draw(r.batch, 0, r.camera); drawHero(r.batch); life.draw(r.batch, 1); life.drawFx(r.fx); life.lights(r); life.areas(env);
//   window.__px.life = () => life.stats;                     // round.mjs reads it (the `life` row; the object works too)
//
// A kit is a LiveKit (live/core.js). `bounds` = [x, y, w, h] in world px (top-left and size, as a Disturbers row);
// a bound that is not finite (Infinity) means "always": weather, a whole-view ambience.
// Budgets: a kit is UPDATED within `updateMargin` (40 px) of the view, DRAWN within `drawMargin` (96 px), and may
// light within `lightMargin` (160 px); at most `maxLights` (10) LIT light kits per frame, the nearest to the view
// centre, `important` ones first. A kit with `lit === false`, or one that cannot cast (on a plane behind the play
// plane, or `casts === false`), takes no slot, yet its lights() is still called (it submits nothing and steps what it
// switches); kit.sync(r, ctx), where a kit has one, runs for EVERY kit, in or out
// of range (a lamp steps its baked emitter rects there, so they reach level 0 wherever the camera is).
// A culled kit keeps its state, with two exceptions that keep the scene a function of time and events and never of
// the camera: a kit that carries spill `areas` or sets `always` still gets its cheap state step every tick
// (kit.tick(dt, ctx) when it has one, else update), and a kit that LEAVES the update range gets kit.sleep(ctx)
// once (emitters off; update wakes it). add() calls kit.attach(ctx) (a lamp subscribes to its events there).
// Disturbers live ONE tick: actor() and impact() fill the table before update(), update() hands it to the kits
// (kit.bump for every body or impact that overlaps its bounds) and clears it.
// Loop: createLife({ loop: T }) (with createWind({ loop: T })) sets ctx.v[CLOOP]; time then repeats exactly every T
// (counted in ticks), the wind's clock follows it, and every kit runs closed-form (no simulated state at the seam).
// Rigid rule: areas() hands the renderer FIXED world anchors; only a spill's level changes, in 8 steps, and which
// spills are written never depends on the camera. Nothing in here draws or moves anything behind the play plane per
// frame. drawFx() leaves the fx style fully reset after every kit. No allocation in update / draw / lights / areas.
// Planes: a kit with `plane` (every factory's `plane` option, or life.add(kit, { plane })) lives in that plane's own
// layer px. It is culled against the view AS THAT LAYER SEES IT (the layer px on screen this frame), updated with a
// context that has no disturbers, collider or particles (those are world px), never bumped, and drawn through an
// offset batch (and its drawFx through an offset fx): whole-px step plane.off, the plane's depth byte, plane.scale (live/core.js). It scrolls with its
// layer to the pixel and takes that layer's light, so scripts/rigid.mjs passes with it on screen. Hand the manager
// the camera the renderer draws with (update(dt, camera); or draw(batch, 0, r.camera) when they differ).
// Carrying: life.attach(child, parent, dx, dy) makes ANY kit ride ANY kit that has a place (a part's tip, a mover's
// pos, a painted body, anything with x, y): a kit with moveTo() is put at the parent's place + (dx, dy) every tick; any
// other kit (creatures, blades, a span, an emitter kit) stays built where it is and is drawn, culled and bumped moved
// by how far the parent has travelled since it was attached, + (dx, dy): its lights (r.addLight) and what it emits
// (ctx.particles burst / emitter) are moved by the same whole-px offset, so a carried glow lights where it is drawn
// and a carried emitter emits from where it is drawn. Add the parent first.

import { boxOverlap } from '../world/entity.js';
import { frameScale, scaleOf } from '../core/scale.js';
import { CT, CDT, CCAMX, CCAMY, CVW, CVH, CLOOP, CSIZE, DSTRIDE, D_BODY, D_IMPACT, D_GUST, createWind, createDisturbers, planeAt, onPlane, createOffsetBatch, createOffsetFx, planeMismatch } from './core.js';

/** @typedef {import('./core.js').LiveKit} LiveKit @typedef {import('./core.js').LiveCtx} LiveCtx
 * @typedef {import('./core.js').LifeStats} LifeStats @typedef {import('./core.js').Wind} Wind */

const F_UPDATE = 1, F_DRAW = 2, F_LIGHT = 4, F_SEEN = 8, F_ALL = 15;
/** impact speed (px/s) that pushes like a body: impact(x, y, r, v) has strength clamp(v / IMPACT_REF, .25, 2) */
export const IMPACT_REF = 80;
/** steps of a spill level (areas()): a level only ever changes in eighths */
const LEVEL_STEPS = 8;
/** every sticky field of the fx style at its default (drawFx, for an fx without resetStyle()) */
const FX_RESET = Object.freeze({ blend: 'alpha', lit: false, gain: 1, z: 0, air: false, on: null, absorb: 1 });

/**
 * @param {{ wind?: Wind, particles?: any, events?: any, collider?: import('./core.js').Collider | null,
 *   emit?: Record<string, number>, view?: [number, number], seed?: number, loop?: number, updateMargin?: number,
 *   drawMargin?: number, lightMargin?: number, maxLights?: number, maxAreas?: number, disturbers?: number,
 *   layers?: ArrayLike<{ name?: string, z: number, parallax?: number | ArrayLike<number> }> | { layers: any } }} [o]
 *   emit: particle type ids by name (defineEmitters); loop: seconds of a SEAMLESS loop (0 = a game or a film);
 *   layers: the scene's LayerDefs (or a layerStack): add() then warns once per plane whose parallax is not that of
 *   the layer its depth falls in (live/core.js planeMismatch; the text is also kept in life.warnings)
 */
export function createLife(o = {}) {
  const windT = o.wind ? o.wind.loopT || 0 : 0;
  const loop = (o.loop ?? 0) > 0 ? +(/** @type {number} */ (o.loop)) : windT;
  if (o.wind && windT !== loop) throw new Error(`createLife({ loop: ${loop} }) needs a wind with the same loop: createWind({ loop: ${loop} }) (this wind has loop ${windT})`);
  const wind = o.wind ?? createWind({ seed: o.seed ?? 7, loop: loop || undefined });
  const dist = createDisturbers(o.disturbers ?? 16);
  const v = new Float64Array(CSIZE);
  v[CVW] = o.view ? o.view[0] : frameScale().w; v[CVH] = o.view ? o.view[1] : frameScale().h; v[CLOOP] = loop;
  /** @type {LiveCtx} */
  const ctx = { v, wind, dist, events: o.events ?? null, particles: o.particles ?? null, collider: o.collider ?? null, emit: o.emit ?? {} };
  /** what a kit on a plane gets: the same clock, wind and events; nothing that is in world px @type {LiveCtx} */
  const pctx = { v, wind, dist: createDisturbers(1), get events() { return ctx.events; }, particles: null, collider: null, get emit() { return ctx.emit; } };
  const ob = createOffsetBatch(), of = createOffsetFx();
  // carrying (attach): a second offset in front of the plane's, and the disturbers as a carried kit sees them
  const ab = createOffsetBatch(), af = createOffsetFx(), adist = createDisturbers(o.disturbers ?? 16), PO = new Float32Array(2);
  /** @type {LiveCtx} */
  const actx = { v, wind, dist: adist, get events() { return ctx.events; }, get particles() { return cur && ctx.particles ? rideParticles(cur) : ctx.particles; }, get collider() { return ctx.collider; }, get emit() { return ctx.emit; } };
  /** one record per kit (null = it rides nothing): { parent, dx, dy, bx, by, ox, oy, off, ps, psOf, ems } @type {any[]} */
  const rideOf = [];
  /** the ride whose kit is being called now (actx.particles answers for it) @type {any} */
  let cur = null;
  /**
   * What a carried kit without moveTo() emits must leave from where the kit is DRAWN: the particle system as that
   * kit sees it. burst() and emitter() take the kit's own built coordinates and add the ride's offset; everything
   * else (define, clone, count, hits) is the real system's. One per ride, so `ps === ctx.particles` holds for the kit.
   */
  const rideParticles = (/** @type {any} */ rd) => {
    const real = ctx.particles;
    if (rd.psOf === real) return rd.ps;
    rd.psOf = real; rd.ems.length = 0;
    const ps = rd.ps = Object.create(real);
    ps.burst = (/** @type {number} */ type, /** @type {number} */ px, /** @type {number} */ py, /** @type {any} */ count, /** @type {any} */ angle, /** @type {any} */ bvx, /** @type {any} */ bvy, /** @type {any} */ spread) =>
      real.burst(type, px + rd.ox, py + rd.oy, count, angle, bvx, bvy, spread);
    ps.emitter = (/** @type {number} */ type, /** @type {number} */ px, /** @type {number} */ py) => {
      const re = real.emitter(type, px + rd.ox, py + rd.oy);
      // the kit holds this one and writes it in its own coordinates; syncEmitters copies it to the real one, moved
      const pe = { type, x: px, y: py, vx: 0, vy: 0, active: true, rate: re.rate, angle: NaN, real: re, dead: false, remove() { pe.dead = true; re.remove(); } };
      rd.ems.push(pe);
      return pe;
    };
    return ps;
  };
  /** the emitters a carried kit holds, written through to the real ones at the ride's offset (stores only on a change) */
  const syncEmitters = (/** @type {any} */ rd) => {
    const es = rd.ems;
    for (let j = es.length - 1; j >= 0; j--) {
      const pe = es[j], re = pe.real;
      if (pe.dead) { es.splice(j, 1); continue; }
      const x = pe.x + rd.ox, y = pe.y + rd.oy;
      if (re.x !== x) re.x = x;
      if (re.y !== y) re.y = y;
      if (re.vx !== pe.vx) re.vx = pe.vx;
      if (re.vy !== pe.vy) re.vy = pe.vy;
      if (re.active !== pe.active) re.active = pe.active;
      if (re.rate !== pe.rate) re.rate = pe.rate;
      if (re.angle !== pe.angle && (re.angle === re.angle || pe.angle === pe.angle)) re.angle = pe.angle;
    }
  };
  // a carried kit's lights: a renderer whose addLight moves the light by the ride's offset (one per renderer, kept)
  /** @type {any} */ let lightR = null, lightOf = null;
  const LO = new Int32Array(2);
  const movedLights = (/** @type {any} */ r, /** @type {any} */ rd) => {
    if (lightOf !== r) {
      lightOf = r; lightR = Object.create(r);
      lightR.addLight = (/** @type {any} */ l) => { const x = l.x, y = l.y; l.x = x + LO[0]; l.y = y + LO[1]; r.addLight(l); l.x = x; l.y = y; };
    }
    LO[0] = rd.ox; LO[1] = rd.oy;
    return lightR;
  };
  /** the place of a carrier: its tip, its pos, its x / y, else the middle of its bounds */
  const posOf = (/** @type {any} */ k, /** @type {Float32Array} */ out) => {
    if (typeof k.tip === 'function') { k.tip(out); return; }
    if (k.pos && k.pos.length >= 2) { out[0] = k.pos[0]; out[1] = k.pos[1]; return; }
    if (typeof k.x === 'number' && typeof k.y === 'number') { out[0] = k.x; out[1] = k.y; return; }
    out[0] = k.bounds[0] + k.bounds[2] * 0.5; out[1] = k.bounds[1] + k.bounds[3] * 0.5;
  };
  /** put a carried kit where its carrier is now (moveTo), or note how far to move its drawing */
  const place = (/** @type {any} */ k, /** @type {any} */ rd) => {
    const p = rd.parent;
    if ((k.plane || null) !== (p.plane || null)) k.plane = p.plane || null;
    posOf(p, PO);
    if (rd.off) { rd.ox = Math.round(PO[0] - rd.bx + rd.dx); rd.oy = Math.round(PO[1] - rd.by + rd.dy); return; }
    if (k.setFace && typeof p.face === 'number' && p.face !== rd.face) { rd.face = p.face; k.setFace(p.face); }
    k.moveTo(PO[0] + rd.dx * (rd.face < 0 ? -1 : 1), PO[1] + rd.dy);
  };
  /** the disturbers moved into a carried kit's own built coordinates */
  const shiftDist = (/** @type {any} */ rd) => {
    const s = dist.data, d = adist.data, m = dist.n * DSTRIDE;
    for (let q = 0; q < m; q += DSTRIDE) { d[q] = s[q] - rd.ox; d[q + 1] = s[q + 1] - rd.oy; d[q + 2] = s[q + 2]; d[q + 3] = s[q + 3]; d[q + 4] = s[q + 4]; d[q + 5] = s[q + 5]; d[q + 6] = s[q + 6]; d[q + 7] = s[q + 7]; }
    adist.n = dist.n;
  };
  const UK = scaleOf(/** @type {any} */ (o).unit ?? o.view).k;   // the margins follow the frame (core/scale.js)
  const mU = o.updateMargin ?? 40 * UK, mD = o.drawMargin ?? 96 * UK, mL = o.lightMargin ?? 160 * UK;
  const maxLights = o.maxLights ?? 10, maxAreas = o.maxAreas ?? 8;
  /** @type {LiveKit[]} */
  const kits = [];
  const layerTable = o.layers ? (Array.isArray(/** @type {any} */ (o.layers).layers) ? /** @type {any} */ (o.layers).layers : o.layers) : null;
  /** @type {string[]} */ const warnings = [];
  /** @type {any[]} */ const checked = [];
  let flags = new Uint8Array(32), touched = new Uint8Array(32), pick = new Uint8Array(32), key = new Float64Array(32);
  let awake = new Uint8Array(32);   // 1 while a kit is in the update range (sleep() is called when it leaves)
  /** @type {LifeStats} */
  const stats = { kits: 0, active: 0, reactive: 0, lights: 0, particles: 0, moved: 0, reacted: 0 };
  /** @type {any} */ let cam = null;
  let started = false, n = 0, loopN = 0, warned = false;
  // the clock's floats in a typed array (a float written to a closure variable is a heap number on every write):
  // the time the tick count started from, the dt it counts in, the time of the last tick
  const CK = new Float64Array([0, -1, 0]), BASE = 0, LDT = 1, LT = 2;
  const KA = { x: 0, y: 0, w: 0, h: 0 }, KB = { x: 0, y: 0, w: 0, h: 0 };
  const own = {};   // tags the env.areas entries this manager wrote
  /** @type {any[]} */
  const pool = [];
  for (let i = 0; i < maxAreas; i++) pool.push({ x: 0, y: 0, w: 0, h: 0, color: null, gain: 1, shape: 'pool', falloff: undefined, onMaterial: undefined, owner: own });

  /** flags of every kit from its bounds and the view (the camera is read again: a paused page may have moved it) */
  function cull() {
    if (cam) { v[CCAMX] = cam.x; v[CCAMY] = cam.y; }
    const cx = v[CCAMX], cy = v[CCAMY], vw = v[CVW], vh = v[CVH];
    for (let i = 0; i < kits.length; i++) {
      const b = kits[i].bounds, pl = kits[i].plane, rd = rideOf[i];
      let kx = cx, ky = cy;
      if (pl) { planeAt(pl, cx, cy); kx = cx - pl.off[0]; ky = cy - pl.off[1]; }   // the view's top-left in that plane's layer px
      if (rd && rd.off) { kx -= rd.ox; ky -= rd.oy; }                              // a carried kit: seen where it is drawn
      if (!Number.isFinite(b[0] + b[1] + b[2] + b[3])) { flags[i] = F_ALL; continue; }
      const gx = Math.max(kx - b[0] - b[2], b[0] - kx - vw, 0), gy = Math.max(ky - b[1] - b[3], b[1] - ky - vh, 0);
      const g = gx > gy ? gx : gy;
      flags[i] = (g <= mU ? F_UPDATE : 0) | (g <= mD ? F_DRAW : 0) | (g <= mL ? F_LIGHT : 0) | (g <= 0 ? F_SEEN : 0);
    }
  }

  /** kit.bump for every body / impact row over the kit's bounds; a kit that says it reacted counts once per contact */
  function bump(/** @type {LiveKit} */ k, /** @type {number} */ i, /** @type {import('./core.js').Disturbers} */ dist) {
    const b = k.bounds, d = dist.data;
    let hit = false;
    KA.x = b[0]; KA.y = b[1]; KA.w = b[2]; KA.h = b[3];
    for (let r = 0, q = 0; r < dist.n; r++, q += DSTRIDE) {
      if (d[q + 7] === D_GUST) continue;
      KB.x = d[q]; KB.y = d[q + 1]; KB.w = d[q + 2]; KB.h = d[q + 3];
      if (!boxOverlap(KA, KB)) continue;
      const was = k.stat[1];
      if (/** @type {any} */ (k).bump(d[q] + d[q + 2] * 0.5, d[q + 1] + d[q + 3] * 0.5, d[q + 4], d[q + 5])) {
        if (!touched[i] && !hit && k.stat[1] === was) k.stat[1] = was + 1;
        hit = true;
      }
    }
    touched[i] = hit ? 1 : 0;
  }

  const life = {
    ctx, kits, stats,
    /** what add() found wrong with a kit's plane (createLife({ layers })) */
    warnings,

    /**
     * Add a kit (any LiveKit); returns it. `at.plane` puts it on a plane (live/core.js createPlane: the kit's
     * coordinates are then that plane's layer px), sized about `at.x, at.y` when the plane has a scale.
     * @template {LiveKit} K @param {K} kit @param {{ plane?: any, x?: number, y?: number }} [at] @returns {K}
     */
    add(kit, at) {
      if (!kit || typeof kit.update !== 'function' || !kit.bounds || kit.bounds.length < 4 || !kit.stat || kit.stat.length < 2) {
        throw new Error('life.add: not a LiveKit (needs update(dt, ctx), bounds [x, y, w, h] and stat [moved, reactions])');
      }
      if (at && at.plane) onPlane(kit, at.plane, at.x, at.y);
      if (kits.includes(kit)) return kit;
      if (layerTable && kit.plane && !checked.includes(kit.plane)) {
        checked.push(kit.plane);
        const why = planeMismatch(kit.plane, layerTable);
        if (why) { warnings.push(why); console.warn(`[pixelcore] life.add: ${why}`); }
      }
      if (kits.length >= flags.length) {
        const grow = (/** @type {any} */ a) => { const g = new a.constructor(a.length * 2); g.set(a); return g; };
        flags = grow(flags); touched = grow(touched); pick = grow(pick); key = grow(key); awake = grow(awake);
      }
      flags[kits.length] = F_ALL; touched[kits.length] = 0; awake[kits.length] = 0;
      kits.push(kit); rideOf.push(null);
      stats.kits = kits.length;
      if (typeof (/** @type {any} */ (kit)).attach === 'function') /** @type {any} */ (kit).attach(kit.plane ? pctx : ctx);
      return kit;
    },

    /** Remove a kit (its sleep() is called: emitters off); true when it was there. @param {LiveKit} kit */
    remove(kit) {
      const i = kits.indexOf(kit);
      if (i < 0) return false;
      if (kit.sleep) kit.sleep(kit.plane ? pctx : ctx);
      kits.splice(i, 1); rideOf.splice(i, 1);
      for (let j = 0; j < rideOf.length; j++) if (rideOf[j] && rideOf[j].parent === kit) rideOf[j] = null;   // what rode it stays where it is
      flags.copyWithin(i, i + 1); touched.copyWithin(i, i + 1); awake.copyWithin(i, i + 1);
      stats.kits = kits.length;
      return true;
    },

    /**
     * Make `child` ride `parent` (both are added if they are not): any kit on any kit that has a place — a part's
     * tip(), a mover's or a painted body's `pos`, anything with x and y, else the middle of its bounds. A child with
     * moveTo() is put at the parent's place + (dx, dy) every tick (and turned with its face); any other child keeps
     * the coordinates it was built with and is drawn, culled and bumped moved by the parent's travel since this call,
     * + (dx, dy): build it standing where it should stand NOW, then attach. The child takes the parent's plane.
     * A child without moveTo() has its lights and its particles moved with its drawing (see the head of this file).
     * attach(child, null) lets go (the child stays where it is drawn only if it has moveTo(); another returns to
     * where it was built).
     * @template {LiveKit} K @param {K} child @param {any} parent @param {number} [dx] @param {number} [dy] @returns {K}
     */
    attach(child, parent, dx = 0, dy = 0) {
      if (parent && !kits.includes(parent)) life.add(parent);
      life.add(child);
      const i = kits.indexOf(child);
      if (!parent) { rideOf[i] = null; return child; }
      if (parent === child) throw new Error('life.attach: a kit cannot ride itself');
      posOf(parent, PO);
      const off = typeof (/** @type {any} */ (child)).moveTo !== 'function';
      const rd = rideOf[i] = { parent, dx: Math.round(dx), dy: Math.round(dy), bx: PO[0], by: PO[1], ox: 0, oy: 0, off, face: 1, ps: null, psOf: null, ems: [] };
      if (typeof (/** @type {any} */ (child)).carried === 'function') /** @type {any} */ (child).carried(parent);
      place(child, rd);
      if (!off && typeof (/** @type {any} */ (child)).compose === 'function') /** @type {any} */ (child).compose();
      return child;
    },
    /** the carrier of a kit (life.attach), or null @param {LiveKit} kit */
    carrierOf(kit) { const i = kits.indexOf(kit); return i >= 0 && rideOf[i] ? rideOf[i].parent : null; },

    /** A body that parts and bumps things this tick. @param {{ x: number, y: number, w: number, h: number }} box world px @param {number} [vx] px/s @param {number} [vy] */
    actor(box, vx = 0, vy = 0) { dist.add(box.x, box.y, box.w, box.h, vx, vy, 1, D_BODY); },

    /** An impact this tick (a landing, a blast): pushes away from (x, y) within r. @param {number} x @param {number} y @param {number} r px @param {number} [v] speed px/s (IMPACT_REF = a body's push) */
    impact(x, y, r, v = IMPACT_REF) {
      dist.add(x - r, y - r, r * 2, r * 2, 0, v, Math.min(2, Math.max(0.25, Math.abs(v) / IMPACT_REF)), D_IMPACT);
    },

    /**
     * One fixed tick: clock, wind, the kits near the view (and the state step of the ones that carry areas or set
     * `always`), then the disturbers are cleared. Call actor() / impact() before it, and do NOT also call wind.update.
     * @param {number} dt seconds @param {{ x: number, y: number } | null} [camera] the view's top-left (default: the last one, else 0, 0)
     */
    update(dt, camera) {
      if (camera) cam = camera;
      if (dt !== CK[LDT] || v[CT] !== CK[LT]) {
        CK[BASE] = v[CT]; n = 0; CK[LDT] = dt;
        const p = loop > 0 && dt > 0 ? Math.round(loop / dt) : 0;
        loopN = p > 0 && Math.abs(p * dt - loop) < 1e-6 ? p : 0;
      }
      n++;
      if (loopN && n >= loopN) n -= loopN;                 // t = T is t = 0, to the bit
      CK[LT] = v[CT] = CK[BASE] + n * dt; v[CDT] = dt;
      if (loop > 0) wind.time = v[CT]; else wind.update(dt);
      started = true;
      cull();
      let active = 0, reactive = 0, moved = 0, reacted = 0;
      for (let i = 0; i < kits.length; i++) {
        const k = kits[i], f = flags[i], rd = rideOf[i];
        let c = k.plane ? pctx : ctx;
        cur = null;
        if (rd) { place(k, rd); if (rd.off && c === ctx) { shiftDist(rd); c = actx; cur = rd; } }
        if (f & F_UPDATE) {
          awake[i] = 1;
          if (k.bump && dist.n && c !== pctx) bump(k, i, c.dist); else touched[i] = 0;
          k.update(dt, c);
          moved += k.stat[0];
        } else {
          if (awake[i]) { awake[i] = 0; if (k.sleep) k.sleep(c); }
          // light on the layers behind is a function of scene time and events, never of where the camera is
          if (k.areas || k.always) { if (k.tick) k.tick(dt, c); else k.update(dt, c); }
        }
        if (cur && cur.ems.length) syncEmitters(cur);
        if (f & F_SEEN) { active++; if (k.reactive && c !== pctx) reactive++; }
        reacted += k.stat[1];
      }
      cur = null;
      dist.clear();
      stats.active = active; stats.reactive = reactive; stats.moved = Math.round(moved * 100) / 100; stats.reacted = reacted;
      stats.particles = ctx.particles ? ctx.particles.count | 0 : 0;
    },

    /**
     * Draw the kits near the view: pass 0 behind the actors, 1 in front, in the order they were added. A kit on a
     * plane is drawn in both passes at its plane's depth, moved to its layer px. `camera`: the frame's camera when it
     * is not the object given to update() (r.camera).
     * @param {any} batch @param {0|1} [pass] @param {{ x: number, y: number } | null} [camera]
     */
    draw(batch, pass = 0, camera) {
      if (camera) cam = camera;
      if (pass === 0 && (started || camera)) cull();
      for (let i = 0; i < kits.length; i++) {
        const k = kits[i];
        if (!(flags[i] & F_DRAW) || !k.draw) continue;
        const rd = rideOf[i];
        /** @type {any} */ let tb = k.plane ? ob.plane(batch, k.plane, k.origin, k.bounds) : batch;
        if (rd && rd.off) tb = ab.bind(tb, rd.ox, rd.oy);
        cur = rd && rd.off && !k.plane ? rd : null;
        k.draw(tb, k.plane ? pctx : cur ? actx : ctx, pass);
      }
      cur = null;
    },

    /**
     * The kits' fx marks (air, mirrors, veils); the fx style is fully reset after each kit. A kit on a plane draws
     * through an offset fx (live/core.js createOffsetFx): its marks are in its plane's layer px, moved by plane.off
     * and depth-tested at the plane's z; one that sets `fxSpace: 'world'` gets the fx itself.
     * @param {any} fx
     */
    drawFx(fx) {
      for (let i = 0; i < kits.length; i++) {
        const k = kits[i];
        if (!(flags[i] & F_DRAW) || !k.drawFx) continue;
        const rd = rideOf[i];
        /** @type {any} */ let tf = k.plane && k.fxSpace !== 'world' ? of.plane(fx, k.plane) : fx;
        if (rd && rd.off) tf = af.bind(tf, rd.ox, rd.oy);
        cur = rd && rd.off && !k.plane ? rd : null;
        k.drawFx(tf, k.plane ? pctx : cur ? actx : ctx);
        if (fx.resetStyle) fx.resetStyle(); else fx.style(FX_RESET);
      }
      cur = null;
    },

    /**
     * Submit the kits' lights (r.addLight inside each kit): at most maxLights LIT kits, nearest first; an unlit kit
     * in range is called too (no slot: it adds nothing and steps what it switches), and kit.sync(r, ctx) runs for
     * every kit that has one. Returns the count of lights.
     * @param {any} r
     */
    lights(r) {
      let c = 0, want = 1;
      for (let i = 0; i < kits.length; i++) {
        const k = /** @type {any} */ (kits[i]);
        if (k.sync) k.sync(r, k.plane ? pctx : ctx);
        // a kit that cannot cast (behind the play plane: a lantern there is its glass; or `casts === false`) takes no
        // slot, so which play-plane lamps light never depends on how many far lanterns the camera has in range
        pick[i] = (flags[i] & F_LIGHT) && k.lights ? (k.lit !== false && k.casts !== false && !(k.plane && k.plane.behind) ? 1 : 3) : 0;
        if (pick[i] === 1) c++;
      }
      if (c > maxLights) {
        const mx = v[CCAMX] + v[CVW] * 0.5, my = v[CCAMY] + v[CVH] * 0.5;
        for (let i = 0; i < kits.length; i++) {
          if (!pick[i]) continue;
          const b = kits[i].bounds, pl = kits[i].plane, rd = rideOf[i], ro = rd && rd.off;
          const dx = b[0] + b[2] * 0.5 + (pl ? pl.off[0] : 0) + (ro ? rd.ox : 0) - mx, dy = b[1] + b[3] * 0.5 + (pl ? pl.off[1] : 0) + (ro ? rd.oy : 0) - my;
          key[i] = (Number.isFinite(dx + dy) ? dx * dx + dy * dy : 0) - (/** @type {any} */ (kits[i]).important ? 1e12 : 0);
        }
        for (let s = 0; s < maxLights; s++) {
          let best = -1;
          for (let i = 0; i < kits.length; i++) if (pick[i] === 1 && (best < 0 || key[i] < key[best])) best = i;
          pick[best] = 2;
        }
        want = 2;
      }
      let nl = 0;
      for (let i = 0; i < kits.length; i++) {
        if (pick[i] !== want && pick[i] !== 3) continue;
        // a carried kit that is drawn moved lights from where it is drawn
        const rd = rideOf[i], ro = rd && rd.off;
        cur = ro && !kits[i].plane ? rd : null;
        const got = /** @type {any} */ (kits[i]).lights(ro ? movedLights(r, rd) : r, kits[i].plane ? pctx : cur ? actx : ctx);
        nl += typeof got === 'number' ? got : pick[i] === 3 ? 0 : 1;
      }
      cur = null;
      stats.lights = nl;
      return nl;
    },

    /**
     * Write the kits' spill areas into env.areas (kept; at most maxAreas with the scene's own, which stay first).
     * Entries: { x, y, w, h, color, gain: gain * level, shape }; level is held in eighths, x / y are the kit's fixed
     * anchor. Areas are NOT culled by the view (a far layer shows them long after the anchor left the screen), and
     * over the cap the choice is camera-free too: the lit spills in the order their kits were added (one console
     * warning the first time some are left out). Returns the number written.
     * @param {any} env the LightEnv
     */
    areas(env) {
      /** @type {any[]} */
      let list = env.areas;
      if (!Array.isArray(list)) list = env.areas = [];
      let w = 0;
      for (let i = 0; i < list.length; i++) { const q = list[i]; if (q && q.owner !== own) list[w++] = q; }
      const free = Math.min(pool.length, maxAreas - w);
      let j = 0, over = 0;
      for (let i = 0; i < kits.length; i++) {
        const as = kits[i].areas;
        if (!as) continue;
        for (let a = 0; a < as.length; a++) {
          const s = as[a];
          if (!(s.level * LEVEL_STEPS >= 0.5) || !(s.gain > 0)) continue;   // below the first step: dark
          if (j >= free) { over++; continue; }
          const p = pool[j++];
          p.x = s.x; p.y = s.y; p.w = s.w; p.h = s.h; p.color = s.color; p.shape = s.shape;
          p.gain = s.gain * Math.round(Math.min(1, s.level) * LEVEL_STEPS) / LEVEL_STEPS;
          p.falloff = s.falloff; p.onMaterial = s.onMaterial;
          list[w + j - 1] = p;
        }
      }
      if (list.length !== w + j) list.length = w + j;
      if (over > 0 && !warned) {
        warned = true;
        console.warn(`[pixelcore] life.areas: ${over + j} spills are lit but only ${Math.max(0, free)} fit (maxAreas ${maxAreas}, the scene's own first); the last added are left out`);
      }
      return j;
    },

    /** Back to t = 0: every kit's reset(), the disturbers and the wind clock. */
    reset() {
      for (let i = 0; i < kits.length; i++) { const k = kits[i]; if (k.sleep) k.sleep(k.plane ? pctx : ctx); if (k.reset) k.reset(); flags[i] = F_ALL; touched[i] = 0; awake[i] = 0; }
      dist.clear();
      v[CT] = 0; CK[BASE] = 0; n = 0; CK[LT] = 0; CK[LDT] = -1; wind.time = 0; started = false;
      stats.active = stats.reactive = stats.lights = stats.particles = stats.moved = stats.reacted = 0;
    },
  };
  return life;
}
