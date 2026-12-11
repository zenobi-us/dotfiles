// @ts-check
// live/movers — the large, slow movers of a scene (LiveKits, see live/core.js): what turns, what travels, what rides
// at a mooring, and the clouds. They are what keeps the part of a frame above and behind the play band alive.
//
//   createRotor(o)        blades round a hub: cloth sails on spars, a propeller, a wheel; speed fixed, or led by the wind
//   createDrifter(o)      a body that travels a path (wrap or back and forth) with a slow bob, carrying kits and lights
//   createBobber(o)       a body at a mooring: it bobs, leans with the wind, dips under a load; its lines sag and,
//                         when they run out of slack, go taut and pull it back
//   createCloudDrift(o)   wisps and puffs drifting through a band, wrapping
//
// Shared options: `seed`, `z`, `front` (>= 0.5 = pass 1), `colors` (a ramp of 0xRRGGBB, dark to light; neutral greys
// by default), `preset`, `plane` (live/core.js: the kit lives in a background or fore plane's own layer px; createLife
// draws it there at that plane's depth, so far rotors, far vessels and cloud streaks scroll with their layer to
// the pixel and scripts/rigid.mjs passes with them on screen). Give a kit on a plane the tones of that plane.
//
// Rules these kits keep: a mover's place is a function of scene time (a drifter and a cloud band are closed-form,
// so they are where they should be whenever the camera comes back); with ctx.v[CLOOP] > 0 everything is closed-form
// and seamless (speeds snap to whole turns or laps per loop; a drifter or cloud too slow for one lap per loop
// shuttles instead of travelling: say so in the notes). Every coordinate handed to the batch is a whole pixel (a
// pixel centre for thin lines); update and draw allocate nothing and never hash. A mover casts no light and writes
// no spill of its own: a carried lamp lights from where it is carried, its spill is NOT carried (a spill is a fixed
// anchor: rigid), and behind the play plane a carried lamp is its glass only. A carried kit lives on its CARRIER'S
// plane, whatever plane it was built with (carry() and every step hand it over), so a lamp built without `plane` and
// carried by a far drifter casts nothing and one on a fore drifter lights from where it is drawn. A culled drifter
// still steps what it carries that sets `always` (a lamp's fuse and timer do not wait for the camera).
//
// PAINTED BODIES. The batch draws primitives; a hull or an envelope painted with the paint kits moves as a
// createPainted kit (live/painted.js) that the mover CARRIES: `art: { layer, name, art }` on a drifter, a bobber or a
// floater (live/rides.js) makes one and carries it at the body's centre (then `shape` defaults to 'none': nothing is
// drawn by the batch), or `mover.carry(createPainted({ ... }), dx, dy)` for more than one piece (an envelope 2 px
// over a hull 1 px: two movers). What rides along: any kit with moveTo() (lamp, rotor, hanger, net, painted art, a
// createDeck collision deck), any other kit drawn moved (build it round 0, 0), and `mover.tie(span, end, dx, dy)`
// keeps one end of a createSpan on the body (a mooring line, a gangway rope: add the span to the manager AFTER the
// mover). A carried kit is told its carrier (`carried(owner)`), its facing (`setFace(face)`, when it turns) and its tilt
// (`tiltQ(q)`, q = 4096 x px of y per px of x, when it changes): painted art shears with it, a deck stands riders on it.
//
// SHADE PER PRIMITIVE. `shade` ('flat' | 'round' | 'bevel') is the style set before `draw(b, x, y, kit, ctx)` runs,
// so it shades EVERY primitive of that draw: a seam on a round-shaded envelope becomes a stud, a crown ellipse a dark
// cap. Switch inside the draw with the ready styles of the kit, all at the body's depth:
//   draw(b, x, y, kit) { b.style(kit.styles.round); b.ellipse(x, y, 30, 14, 0, CLOTH);      // the volume
//                        b.style(kit.styles.flat);  b.rect(x - 20, y, 40, 1, SEAM); }        // seams, patches, lines

import { hash2 } from '../core/rng.js';
import { makeStyle, LINE_STRIDE } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';
import { scaleOf, frameScale } from '../core/scale.js';
import { periodOf, instSeed, onPlane, createOffsetBatch, CT, CLOOP } from './core.js';
import { createPainted } from './painted.js';

/** @typedef {import('./core.js').LiveKit} LiveKit @typedef {import('./core.js').LiveCtx} LiveCtx
 * @typedef {{ seed?: number, z?: number, front?: number, colors?: number[], preset?: string,
 *   plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} MoverCommon */

const TAU = Math.PI * 2, S = LINE_STRIDE;
const GREYS = [0x2c2c2c, 0x4a4a4a, 0x6c6c6c, 0x909090];
/** tone of a ramp at t in 0..1 @param {number[]} ramp @param {number} t */
const tone = (ramp, t) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(t * (ramp.length - 1))))];
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => (v < lo ? lo : v > hi ? hi : v);
const PLAIN = { occ: 0, emis: 0, emisGI: null, outline: null };   // every sticky field: the last kit may have left a glow set
const pc = (/** @type {number} */ v) => Math.floor(v) + 0.5;      // the centre of the pixel under v
/** swing() (live/core.js) at the context's time and loop, into out[k]. The arithmetic is written out HERE: a float
 *  handed to a call that is not inlined (the time, the loop length) is a heap number, 16 B a tick each, and whether
 *  swing() gets inlined depends on what else the process has run. @param {Float64Array} v ctx.v */
const swingInto = (v, /** @type {number} */ w, /** @type {number} */ ph, /** @type {Float64Array} */ out, /** @type {number} */ k) => {
  const t = v[CT], T = v[CLOOP];
  if (!(T > 0)) { out[k] = 0.8 * Math.sin(t * w + ph) + 0.2 * Math.sin(0.41 * t * w + 2.3 * ph); return; }
  const q = TAU / T, n = Math.max(1, Math.round(w / q)), tt = t - Math.floor(t / T) * T;
  out[k] = 0.8 * Math.sin(tt * n * q + ph) + 0.2 * Math.sin(tt * Math.max(1, Math.round(0.41 * n)) * q + 2.3 * ph);
};
const V0 = new Float64Array(8);                                   // a context at t = 0, no loop (build and reset)

// ---- rotor ------------------------------------------------------------------------------------------------------

/** `width` and `inner` are shares of the radius; `speed` rad/s (+ = clockwise on screen); `windGain` rad/s per unit of wind
 * @type {Record<string, { blades: number, width: number, inner: number, speed: number, windGain: number, hub: number }>} */
const ROTORS = {
  sail: { blades: 4, width: 0.3, inner: 0.25, speed: 0.5, windGain: 0.9, hub: 1 },
  prop: { blades: 2, width: 0.3, inner: 0, speed: 9, windGain: 0, hub: 1 },
  wheel: { blades: 8, width: 0, inner: 0, speed: 0.8, windGain: 0, hub: 1 },
};

/**
 * Blades round the hub (x, y), `r` px long. `preset` (also the look): 'sail' = a spar with a cloth panel on its
 * trailing side (a wind-driven rotor), 'prop' = tapered blades (a propeller), 'wheel' = spokes inside a rim, with paddles
 * when `width` > 0 (a water wheel, a cart wheel, a gear). `speed` is the turning rate in rad/s; `windGain` adds the
 * scene's wind to it (rad/s at wind.at = 1; the rotor follows over `inertia` s, and a gust turns it faster).
 * `squash` < 1 turns the disc away from the viewer (0.2 = a propeller seen almost from the side); `steps` > 0 holds
 * the angle in that many steps per turn. In a loop the speed snaps to a whole number of blade spacings per loop and
 * the wind is left out. `spin(dw)` kicks it; `moveTo(x, y)` carries the hub (a rotor on a drifter).
 * @param {MoverCommon & { x?: number, y?: number, r?: number, blades?: number, speed?: number, windGain?: number,
 *   inertia?: number, phase?: number, squash?: number, steps?: number, width?: number, inner?: number, hub?: number,
 *   th?: number }} [o]   colors: [spar, panel, hub] (the ramp's dark, mid and light) · th: spar width px (1)
 * @returns {LiveKit & { angle: number, omega: number, spin: (dw: number) => void, moveTo: (x: number, y: number) => void }}
 */
export function createRotor(o = {}) {
  const name = o.preset ?? 'sail';
  if (!ROTORS[name]) throw new Error(`createRotor: no preset "${name}" (have: ${Object.keys(ROTORS).join(', ')})`);
  const p = { ...ROTORS[name], ...o };
  const H = new Float32Array([Math.round(p.x ?? 0), Math.round(p.y ?? 0)]), r = Math.max(2, p.r ?? 14 * scaleOf(o.unit).k), n = Math.max(1, Math.round(p.blades));
  const seed = instSeed(H[0], H[1], p.seed ?? 0), sq = clamp(p.squash ?? 1, 0.05, 1), steps = Math.max(0, Math.round(p.steps ?? 0));
  const bw = name === 'wheel' ? p.width : p.width * r, r0 = p.inner * r, hub = Math.max(0, Math.round(p.hub)), inertia = Math.max(0.05, p.inertia ?? 1.5);
  const ramp = p.colors ?? GREYS, cSpar = tone(ramp, 0.15), cPanel = tone(ramp, 0.6), cHub = tone(ramp, 1);
  const pass = (p.front ?? 0) >= 0.5 ? 1 : 0, ST = makeStyle({ z: p.z ?? Z.PROP - 0.02, ...PLAIN, shade: 'flat' });
  const quads = name !== 'wheel' && bw >= 1.5, seg = name === 'wheel' ? clamp(Math.round(r * 0.9), 8, 24) : 0, pad = name === 'wheel' && bw > 0 ? n : 0;
  const nl = n + seg + pad, lb = new Float32Array(nl * S), Q = new Int16Array(quads ? n * 8 : 0);
  const stat = new Float32Array(2), bounds = new Float32Array(4), ph0 = p.phase ?? hash2(seed & 0xffff, 5, 3) * TAU;
  for (let i = 0; i < nl; i++) { lb[i * S + 4] = i < n ? p.th ?? 1 : 1; lb[i * S + 5] = i < n || i >= n + seg ? cSpar : cPanel; }
  // angle, rate, loop length, loop rate: doubles in closure variables are boxed on every write (16 B a tick each)
  const RS = new Float64Array([ph0, p.speed, 0, p.speed]), TH = 0, OM = 1, LT = 2, LW = 3;
  const fit = () => {
    const m = r + Math.abs(bw) + 2;
    bounds[0] = H[0] - m; bounds[1] = H[1] - m; bounds[2] = bounds[3] = m * 2;
    for (let j = 0; j < seg; j++) {                              // the rim does not turn: it is drawn where it stands
      const a0 = (j / seg) * TAU, a1 = ((j + 1) / seg) * TAU, k = (n + j) * S;
      lb[k] = pc(H[0] + Math.cos(a0) * r * sq); lb[k + 1] = pc(H[1] + Math.sin(a0) * r);
      lb[k + 2] = pc(H[0] + Math.cos(a1) * r * sq); lb[k + 3] = pc(H[1] + Math.sin(a1) * r);
    }
  };
  const pose = () => {
    const th = RS[TH], a0 = steps > 0 ? (Math.round((th * steps) / TAU) * TAU) / steps : th, x = H[0], y = H[1];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i * TAU) / n, c = Math.cos(a), s = Math.sin(a), dx = c * sq, nx = -s * sq, k = i * S;
      lb[k] = pc(x); lb[k + 1] = pc(y); lb[k + 2] = pc(x + dx * r); lb[k + 3] = pc(y + s * r);
      if (quads) {
        const q = i * 8;
        if (name === 'sail') {
          Q[q] = Math.round(x + dx * r0); Q[q + 1] = Math.round(y + s * r0); Q[q + 2] = Math.round(x + dx * r); Q[q + 3] = Math.round(y + s * r);
          Q[q + 4] = Math.round(x + dx * r + nx * bw); Q[q + 5] = Math.round(y + s * r + c * bw);
          Q[q + 6] = Math.round(x + dx * r0 + nx * bw); Q[q + 7] = Math.round(y + s * r0 + c * bw);
        } else {
          const m = r * 0.55, h = bw * 0.5;
          Q[q] = Math.round(x); Q[q + 1] = Math.round(y); Q[q + 2] = Math.round(x + dx * m + nx * h); Q[q + 3] = Math.round(y + s * m + c * h);
          Q[q + 4] = Math.round(x + dx * r); Q[q + 5] = Math.round(y + s * r); Q[q + 6] = Math.round(x + dx * m - nx * h); Q[q + 7] = Math.round(y + s * m - c * h);
        }
      }
      if (pad) {
        const e = (n + seg + i) * S, h = bw * 0.5;
        lb[e] = pc(x + dx * r - nx * h); lb[e + 1] = pc(y + s * r - c * h); lb[e + 2] = pc(x + dx * r + nx * h); lb[e + 3] = pc(y + s * r + c * h);
      }
    }
  };
  fit(); pose();
  return onPlane({
    kind: 'rotor', bounds, count: n, reactive: false, stat,
    /** the angle of the first blade, radians (0 = pointing +x, growing clockwise on screen) */
    get angle() { return RS[TH]; },
    /** the turning rate now, rad/s */
    get omega() { return RS[OM]; },
    /** Kick the turning rate by dw rad/s (it settles back over `inertia`). @param {number} dw */
    spin(dw) { RS[OM] += dw; stat[1]++; },
    /** @param {number} x @param {number} y */
    moveTo(x, y) { H[0] = Math.round(x); H[1] = Math.round(y); fit(); pose(); },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const T = ctx.v[CLOOP], was = RS[TH];
      if (T > 0) {
        if (T !== RS[LT]) { RS[LT] = T; const k = Math.round((p.speed * T * n) / TAU); RS[LW] = ((p.speed !== 0 && k === 0 ? (p.speed < 0 ? -1 : 1) : k) * TAU) / (n * T); }
        RS[OM] = RS[LW]; RS[TH] = ph0 + RS[OM] * ctx.v[CT];
      } else {
        const want = p.speed + (p.windGain !== 0 ? p.windGain * ctx.wind.at(H[0], H[1]) : 0);
        RS[OM] += (want - RS[OM]) * Math.min(1, dt / inertia);
        RS[TH] += RS[OM] * dt;
        if (RS[TH] > TAU * 64 || RS[TH] < -TAU * 64) RS[TH] -= Math.round(RS[TH] / TAU) * TAU;
      }
      stat[0] = Math.abs(RS[TH] - was) * r;
      pose();
    },
    /** @param {any} b @param {LiveCtx} _ctx @param {0|1} ps */
    draw(b, _ctx, ps) {
      if (ps !== pass) return;
      b.style(ST);
      for (let i = 0, q = 0; i < (quads ? n : 0); i++, q += 8) b.quad(Q[q], Q[q + 1], Q[q + 2], Q[q + 3], Q[q + 4], Q[q + 5], Q[q + 6], Q[q + 7], cPanel);
      b.lines(lb, nl);
      if (hub > 0) b.rect(H[0] - hub + 1, H[1] - hub + 1, hub * 2 - 1, hub * 2 - 1, cHub);
    },
    reset() { RS[TH] = ph0; RS[OM] = p.speed; RS[LT] = 0; stat[0] = 0; pose(); },
  }, p.plane, H);
}

// ---- bodies that carry ------------------------------------------------------------------------------------------

// body shapes: rows of [x, y, w, h (shares of the body box), tone 0..1], top to bottom
/** @type {Record<string, number[][]>} */
const SHAPES = {
  crate: [[0, 0, 1, 1, 0.5], [0, 0, 1, 0.15, 0.7], [0, 0.85, 1, 0.15, 0.25]],
  hull: [[0, 0, 1, 0.2, 0.7], [0.04, 0.2, 0.92, 0.3, 0.45], [0.1, 0.5, 0.8, 0.28, 0.3], [0.2, 0.78, 0.6, 0.22, 0.15]],
  pod: [[0.22, 0, 0.56, 0.1, 0.85], [0.08, 0.1, 0.84, 0.14, 0.75], [0, 0.24, 1, 0.2, 0.6], [0.08, 0.44, 0.84, 0.14, 0.45], [0.22, 0.58, 0.56, 0.1, 0.3],
    [0.44, 0.68, 0.12, 0.12, 0.15], [0.34, 0.8, 0.32, 0.2, 0.35]],
  buoy: [[0.4, 0, 0.2, 0.3, 0.85], [0.2, 0.3, 0.6, 0.4, 0.55], [0, 0.7, 1, 0.3, 0.3]],
};

/**
 * What a drifter, a bobber and a floater share: the drawn body (rows of a preset shape, `draw`, or nothing under
 * painted `art`) and the kits it carries. For a mover of your own: B = bodyOf(opts); B.owner = kit; B.paint(); each
 * tick B.step(dt, ctx, X, Y, face) with whole px; B.draw(b, ctx, pass, X, Y, face, kit); kit.carry = B.carry ...
 * @param {any} p options @returns {any}
 */
export function bodyOf(p) {
  const w = Math.max(1, Math.round(p.w ?? 24 * scaleOf(p.unit).k)), h = Math.max(1, Math.round(p.h ?? 12 * scaleOf(p.unit).k)), ramp = p.colors ?? GREYS, left = -(w >> 1), top = -(h >> 1);
  const name = p.shape ?? p.preset ?? (p.art ? 'none' : 'crate');
  if (!p.draw && name !== 'none' && !SHAPES[name]) throw new Error(`no body shape "${name}" (have: ${Object.keys(SHAPES).join(', ')}, none; or give draw(b, x, y, kit, ctx))`);
  const rows = name === 'none' ? [] : SHAPES[name] ?? SHAPES.crate, nb = rows.length;
  const rx = new Int16Array(nb), ry = new Int16Array(nb), rw = new Int16Array(nb), rh = new Int16Array(nb), rc = new Int32Array(nb);
  for (let i = 0; i < nb; i++) {
    const r = rows[i];
    rx[i] = left + Math.round(r[0] * w); ry[i] = top + Math.round(r[1] * h); rw[i] = Math.max(1, Math.round(r[2] * w)); rh[i] = Math.max(1, Math.round(r[3] * h));
    rc[i] = tone(ramp, r[4]);
  }
  const zS = p.z ?? Z.PROP - 0.02, ST = makeStyle({ z: zS, ...PLAIN, outline: p.outline ?? null, shade: p.shade ?? 'flat' });
  /** styles for a `draw` that shades per primitive: body = the one set before draw; flat / round / bevel at the same depth */
  const styles = { body: ST, flat: makeStyle({ z: zS, ...PLAIN, shade: 'flat' }), round: makeStyle({ z: zS, ...PLAIN, shade: 'round' }), bevel: makeStyle({ z: zS, ...PLAIN, shade: 'bevel' }) };
  const pass = (p.front ?? 0) >= 0.5 ? 1 : 0, ob = createOffsetBatch();
  /** @type {any[]} */ const kids = [];
  /** @type {number[]} */ const kd = [];
  /** @type {any[]} */ const ties = [];
  /** @type {number[]} */ const td = [];
  /** @type {LiveCtx | null} */ let actx = null;
  /** a carried kit lives on its carrier's plane (or on none): it is drawn through the carrier, so its light must agree */
  const share = () => {
    const pl = B.owner ? B.owner.plane || null : null;
    for (let i = 0; i < kids.length; i++) if ((kids[i].plane || null) !== pl) kids[i].plane = pl;
  };
  const B = {
    w, h, pass, kids, share, styles,
    /** the body's tilt this tick in 1/4096 px of y per px of x (set by the owner before step(); an int, so it crosses
     *  the call to a carried kit's tiltQ unboxed) and the tilt the carried kits were last told */
    tilt: new Int32Array(2),
    /** whole-px place and facing of the body at its last step (the owner sets it once before paint() / the first carry) */
    at: new Int32Array([0, 0, 1]),
    /** `art`: painted pieces made and carried at the body's centre (+ their own dx, dy) @type {any[]} */
    arts: [],
    /** make and carry the `art` option (after `owner` and `at` are set): each piece is composed where the body is */
    paint() {
      const list = !p.art ? [] : Array.isArray(p.art) ? p.art : [p.art];
      for (let i = 0; i < list.length; i++) {
        const a = list[i], dx = Math.round(a.dx ?? 0), dy = Math.round(a.dy ?? 0);
        const k = typeof a.moveTo === 'function' ? a : createPainted({ ...a, x: B.at[0] + dx, y: B.at[1] + dy, plane: (B.owner && B.owner.plane) || undefined, follow: undefined });
        B.arts.push(B.carry(k, dx, dy));
      }
    },
    /** Keep end `end` (0 | 1) of a span (anything with end(i, x, y): createSpan) at (dx, dy) from the body's centre. */
    tie(/** @type {any} */ span, end = 1, dx = 0, dy = 0) {
      if (!span || typeof span.end !== 'function') throw new Error('tie: needs a kit with end(i, x, y) (createSpan)');
      ties.push(span); td.push(end ? 1 : 0, Math.round(dx), Math.round(dy));
      return span;
    },
    /** the carrying kit (set by the factory): its `plane` is what the carried kits get @type {any} */
    owner: null,
    /** Carry a kit at (dx, dy) from the body's centre: a kit with moveTo() is moved there every tick (build it
     *  anywhere), any other is drawn moved by the body's place (build it round 0, 0). Returns the carried kit. */
    carry(/** @type {any} */ kit, dx = 0, dy = 0) {
      kids.push(kit); kd.push(Math.round(dx), Math.round(dy));
      share();
      if (kit.carried) kit.carried(B.owner);
      if (kit.setFace) kit.setFace(B.at[2]);
      if (kit.tiltQ) kit.tiltQ(B.tilt[1]);
      if (kit.moveTo) kit.moveTo(B.at[0] + Math.round(dx) * B.at[2], B.at[1] + Math.round(dy));   // where the body is now
      if (kit.compose) kit.compose();                         // painted art: in the layer's arrays before the first upload
      if (actx && kit.attach) kit.attach(actx);
      return kit;
    },
    attach(/** @type {LiveCtx} */ ctx) { actx = ctx; share(); for (let i = 0; i < kids.length; i++) if (kids[i].attach) kids[i].attach(ctx); },
    /** px the carried kits moved in the last step() (a typed slot: a double returned from a closure is boxed) */
    moved: new Float64Array(1),
    /** move and step the carried kits; B.moved[0] = the px they moved */
    step(/** @type {number} */ dt, /** @type {LiveCtx} */ ctx, /** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ face) {
      const turned = face !== B.at[2], tq = B.tilt[0], tilted = tq !== B.tilt[1];
      let moved = 0;
      B.at[0] = X; B.at[1] = Y; B.at[2] = face; B.tilt[1] = tq;
      share();
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (turned && k.setFace) k.setFace(face);
        if (tilted && k.tiltQ) k.tiltQ(tq);
        if (k.moveTo) k.moveTo(X + kd[i * 2] * face, Y + kd[i * 2 + 1]);
        k.update(dt, ctx);
        moved += k.stat[0];
      }
      for (let i = 0, q = 0; i < ties.length; i++, q += 3) ties[i].end(td[q], X + td[q + 1] * face, Y + td[q + 2]);
      B.moved[0] = moved;
    },
    /** the carrier is culled: carried kits whose state is a function of scene time (`always`, or a spill) still step */
    tick(/** @type {number} */ dt, /** @type {LiveCtx} */ ctx, /** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ face) {
      const turned = face !== B.at[2], tq = B.tilt[0], tilted = tq !== B.tilt[1];
      B.at[0] = X; B.at[1] = Y; B.at[2] = face; B.tilt[1] = tq;
      share();
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (turned && k.setFace) k.setFace(face);
        if (tilted && k.tiltQ) k.tiltQ(tq);
        if (!k.always && !k.areas) continue;
        if (k.moveTo) k.moveTo(X + kd[i * 2] * face, Y + kd[i * 2 + 1]);
        if (k.tick) k.tick(dt, ctx); else k.update(dt, ctx);
      }
      for (let i = 0, q = 0; i < ties.length; i++, q += 3) ties[i].end(td[q], X + td[q + 1] * face, Y + td[q + 2]);
    },
    draw(/** @type {any} */ b, /** @type {LiveCtx} */ ctx, /** @type {number} */ ps, /** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ face, /** @type {any} */ kit) {
      if (ps === pass) {
        b.style(ST);
        if (p.draw) p.draw(b, X, Y, kit, ctx);
        else if (nb) for (let i = 0; i < nb; i++) b.rect(X + (face < 0 ? 2 * left + w - rx[i] - rw[i] : rx[i]), Y + ry[i], rw[i], rh[i], rc[i]);
      }
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (!k.draw) continue;
        if (k.moveTo) k.draw(b, ctx, ps); else k.draw(ob.bind(b, X + kd[i * 2] * face, Y + kd[i * 2 + 1]), ctx, ps);
      }
    },
    lights(/** @type {any} */ r, /** @type {LiveCtx} */ ctx) {
      let n = 0;
      share();
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (!k.lights || !k.moveTo) continue;
        const got = k.lights(r, ctx);
        n += typeof got === 'number' ? got : k.lit !== false ? 1 : 0;
      }
      return n;
    },
    sync(/** @type {any} */ r, /** @type {LiveCtx} */ ctx) { for (let i = 0; i < kids.length; i++) if (kids[i].sync) kids[i].sync(r, ctx); },
    lit() { for (let i = 0; i < kids.length; i++) if (kids[i].lights && kids[i].moveTo && kids[i].lit !== false) return true; return false; },
    reset() {
      B.tilt[0] = B.tilt[1] = 0; B.at[2] = 1;
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (k.reset) k.reset(); if (k.setFace) k.setFace(1); if (k.tiltQ) k.tiltQ(0);
        // back ON the body (the owner sets `at` before it calls this): a kit's own reset puts it where it was BUILT,
        // which for a carried kit is often 0, 0 — a deck's solid, a painted hull or a lamp would sit there until the next step
        if (k.moveTo) k.moveTo(B.at[0] + kd[i * 2], B.at[1] + kd[i * 2 + 1]);
      }
    },
  };
  return B;
}

/**
 * A body w x h px (centre at its place) that travels `path` at `speed` px/s: `mode: 'wrap'` runs it start to end
 * and starts again (put both ends where nothing shows them), 'ping' goes there and back, easing at the turns and
 * facing the way it goes (`flip: false` keeps its face). `bob` adds a slow rise and fall. Its place is closed-form
 * in scene time, and the manager keeps it stepping when it is culled (`always`), so its bounds travel with it.
 * The body is `shape` ('crate', 'hull', 'pod', 'buoy': rows in your `colors`) or `draw(b, x, y, kit, ctx)` (the
 * style is set; x, y whole px of the centre; kit.face is -1 when it is turned). `carry(kit, dx, dy)` rides a kit on
 * it: a rotor, a lamp, a hanger or a net is moved along (moveTo), anything else is drawn moved (build it round
 * 0, 0). `pos` = [x, y, vx, vy]. In a loop the lap snaps to a whole number per loop; slower than one lap per loop
 * it shuttles +- speed x T / 2 pi about `phase` of the path instead.
 * `art`: painted pieces ({ layer, name, art, dx, dy, ... } as createPainted, or a list) carried at the centre (see
 * the header); `kit.styles` { body, flat, round, bevel } for a `draw` that shades per primitive; `tie(span, end, dx, dy)`.
 * @param {MoverCommon & { path?: ArrayLike<number> | ArrayLike<ArrayLike<number>>, x?: number, y?: number,
 *   dx?: number, dy?: number, speed?: number, mode?: 'wrap'|'ping', phase?: number, flip?: boolean, w?: number,
 *   h?: number, pad?: number, shape?: string, shade?: string, outline?: number | null, art?: any,
 *   bob?: { amp?: number, period?: number }, draw?: (b: any, x: number, y: number, kit: any, ctx: LiveCtx) => void }} [o]
 *   path: [[x, y], ...] or flat [x, y, ...]; or x, y + dx, dy (one leg) · phase 0..1 of the lap · pad: px the bounds
 *   reach past the body (8; make it cover what is carried)
 * @returns {LiveKit & { pos: Float32Array, face: number, length: number, carry: <K>(kit: K, dx?: number, dy?: number) => K,
 *   lights: (r: any, ctx: LiveCtx) => number, lit: boolean }}
 */
export function createDrifter(o = {}) {
  const p = { ...o }, B = bodyOf(p), UK = scaleOf(o.unit).k;
  const raw = /** @type {any} */ (p.path ?? [p.x ?? 0, p.y ?? 0, (p.x ?? 0) + (p.dx ?? 120 * UK), (p.y ?? 0) + (p.dy ?? 0)]);
  const flat = typeof raw[0] === 'number', np = flat ? raw.length >> 1 : raw.length;
  if (np < 2) throw new Error('createDrifter: a path needs two points or more');
  const P = new Float32Array(np * 2), cum = new Float32Array(np);
  for (let i = 0; i < np; i++) {
    P[i * 2] = flat ? raw[i * 2] : raw[i][0]; P[i * 2 + 1] = flat ? raw[i * 2 + 1] : raw[i][1];
    if (i) cum[i] = cum[i - 1] + Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]);
  }
  const len = cum[np - 1] || 1, speed = p.speed ?? 8 * UK, ping = (p.mode ?? 'ping') === 'ping', ph0 = p.phase ?? 0, flip = p.flip !== false;
  const seed = instSeed(P[0], P[1], p.seed ?? 0), pad = p.pad ?? 8 * UK, lap = speed !== 0 ? ((ping ? 2 : 1) * len) / Math.abs(speed) : 0;
  const bobA = p.bob ? p.bob.amp ?? 1.5 : 0, bobW = TAU / (p.bob && p.bob.period ? p.bob.period : periodOf(B.w * 2, seed) * 1.6), bobP = hash2(seed & 0xffff, 9, 2) * TAU;
  const pos = new Float32Array(4), stat = new Float32Array(2), bounds = new Float32Array(4);
  // loop length, lap time, shuttle reach and centre, px moved by the last place(): typed (a double in a closure
  // variable, or returned from a closure, is boxed on every write)
  const DS = new Float64Array([-1, lap, 0, 0, 0, 0]), LT = 0, LAP = 1, SHUT = 2, S0 = 3, MV = 4, SW = 5;
  let face = 1, first = true;
  /** the body's place at scene time t (loop length T); DS[MV] = the px it moved */
  const place = (/** @type {Float64Array} */ v, /** @type {number} */ dt) => {
    const t = v[CT], T = v[CLOOP];
    if (T !== DS[LT]) {                                          // once per loop length: laps per loop, or the shuttle
      DS[LT] = T; DS[LAP] = lap; DS[SHUT] = 0;
      if (T > 0 && lap > 0) {
        const k = Math.round(T / lap);
        if (k >= 1) DS[LAP] = T / k;
        else { DS[SHUT] = Math.min((Math.abs(speed) * T) / TAU, len * 0.5); DS[S0] = clamp(ph0 * len, DS[SHUT], len - DS[SHUT]); }
      }
    }
    const shut = DS[SHUT], lapT = DS[LAP];
    let s = ph0 * len, dir = speed < 0 ? -1 : 1;
    if (shut > 0) { const a = (TAU * t) / T; s = DS[S0] + shut * Math.sin(a) * dir; if (Math.cos(a) < 0) dir = -dir; }
    else if (lapT > 0) {
      const u = t / lapT + ph0, f = u - Math.floor(u);
      if (ping) { s = len * (0.5 - 0.5 * Math.cos(TAU * f)); if (speed < 0) s = len - s; if (f >= 0.5) dir = -dir; }
      else s = (speed < 0 ? 1 - f : f) * len;
    }
    let i = 1;
    while (i < np - 1 && cum[i] < s) i++;
    const sl = cum[i] - cum[i - 1], u = sl > 0 ? (s - cum[i - 1]) / sl : 0, sx = P[i * 2] - P[i * 2 - 2];
    if (bobA !== 0) swingInto(v, bobW, bobP, DS, SW); else DS[SW] = 0;
    const x = P[i * 2 - 2] + sx * u, y = P[i * 2 - 1] + (P[i * 2 + 1] - P[i * 2 - 1]) * u + bobA * DS[SW];
    const mx = first ? 0 : Math.abs(x - pos[0]) + Math.abs(y - pos[1]);
    if (dt > 0 && !first) { pos[2] = (x - pos[0]) / dt; pos[3] = (y - pos[1]) / dt; } else pos[2] = pos[3] = 0;
    pos[0] = x; pos[1] = y; first = false;
    if (flip && sx !== 0) face = (sx < 0) === (dir < 0) ? 1 : -1;
    bounds[0] = x - B.w * 0.5 - pad; bounds[1] = y - B.h * 0.5 - pad; bounds[2] = B.w + pad * 2; bounds[3] = B.h + pad * 2;
    DS[MV] = mx;
  };
  place(V0, 0); DS[LT] = -1;
  const kit = {
    kind: 'drifter', bounds, count: 1, reactive: false, stat, pos, length: len,
    /** its place is a function of scene time: the manager steps it (tick) when it is culled too */
    always: true,
    /** 1, or -1 while it travels toward -x */
    get face() { return face; },
    /** true while a carried light is lit */
    get lit() { return B.lit(); },
    carry: B.carry, tie: B.tie, attach: B.attach, lights: B.lights, sync: B.sync, styles: B.styles, arts: B.arts,
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      place(ctx.v, dt);
      B.step(dt, ctx, Math.round(pos[0]) | 0, Math.round(pos[1]) | 0, face);   // | 0: an int, not a boxed double, crosses the call
      stat[0] = DS[MV] + B.moved[0];
    },
    /** culled: the place alone @param {number} dt @param {LiveCtx} ctx */
    tick(dt, ctx) { place(ctx.v, dt); stat[0] = DS[MV]; B.tick(dt, ctx, Math.round(pos[0]) | 0, Math.round(pos[1]) | 0, face); },
    /** @param {any} b @param {LiveCtx} ctx @param {0|1} ps */
    draw(b, ctx, ps) { B.draw(b, ctx, ps, Math.round(pos[0]) | 0, Math.round(pos[1]) | 0, face, kit); },
    reset() { first = true; face = 1; DS[LT] = -1; place(V0, 0); DS[LT] = -1; stat[0] = 0; B.at[0] = Math.round(pos[0]); B.at[1] = Math.round(pos[1]); B.reset(); },
  };
  B.owner = kit;
  onPlane(/** @type {any} */ (kit), p.plane, pos);
  B.at[0] = Math.round(pos[0]); B.at[1] = Math.round(pos[1]);
  B.paint();
  return /** @type {any} */ (kit);
}

const NL = 7;   // points of a drawn mooring line

/**
 * A body w x h px at rest at (x, y) (its centre) that rides there: it rises and falls `bob.amp` px, sways `sway.amp`
 * px and leans `lean` px per unit of wind, on a spring (`stiff`, `damp`). `moor`: lines from fixed anchors
 * `{ x, y }` to points `{ dx, dy }` of the body, each with `slack` (0.08 = 8 % longer than the distance at rest). A
 * line hangs in a curve while it has slack; when the body rides away far enough it is TAUT (tension[i] = 1), is
 * drawn straight and pulls the body back toward its anchor (`pull`): the hull snubs at its lines. A body or an
 * impact on it (createLife actors) pushes it down and along (`press` px/s^2 while loaded); `push(vx, vy)` kicks it.
 * Body and carried kits as createDrifter (`shape` / `draw`, `carry`). In a loop it is closed-form: the idle motion
 * only, lines drawn from where it is. `pos` = [x, y, vx, vy]; `moveTo(x, y)` moves the rest point.
 * `art`, `styles`, `tie` as createDrifter. With a createDeck carried on it (live/rides.js) it is a RIDE: the deck's
 * collision moves with the body, whoever stands on it is carried, and their weight dips it (`load`).
 * @param {MoverCommon & { x?: number, y?: number, w?: number, h?: number, pad?: number, shape?: string, shade?: string,
 *   art?: any, outline?: number | null, bob?: { amp?: number, period?: number }, sway?: { amp?: number, period?: number },
 *   lean?: number, windGain?: number, stiff?: number, damp?: number, pull?: number, press?: number,
 *   moor?: Array<{ x: number, y: number, dx?: number, dy?: number, slack?: number, color?: number, th?: number }>,
 *   draw?: (b: any, x: number, y: number, kit: any, ctx: LiveCtx) => void }} [o]
 * @returns {LiveKit & { pos: Float32Array, tension: Float32Array, face: number, carry: <K>(kit: K, dx?: number, dy?: number) => K,
 *   lights: (r: any, ctx: LiveCtx) => number, lit: boolean, push: (vx: number, vy?: number) => void,
 *   moveTo: (x: number, y: number) => void, bump: (x: number, y: number, vx: number, vy: number) => boolean }}
 */
export function createBobber(o = {}) {
  const p = { ...o }, B = bodyOf(p);
  const R = new Float32Array([p.x ?? 0, p.y ?? 0]), seed = instSeed(R[0], R[1], p.seed ?? 0), ramp = p.colors ?? GREYS;
  const bobA = p.bob ? p.bob.amp ?? 1.5 : 1.5, bobW = TAU / (p.bob && p.bob.period ? p.bob.period : periodOf(B.w * 2, seed) * 1.4), bobP = hash2(seed & 0xffff, 9, 2) * TAU;
  const swA = p.sway ? p.sway.amp ?? 2 : 2, swW = TAU / (p.sway && p.sway.period ? p.sway.period : periodOf(B.w * 2, seed + 1) * 2.1), swP = hash2(seed & 0xffff, 9, 3) * TAU;
  const lean = p.lean ?? 3, wg = p.windGain ?? 1, k = p.stiff ?? 6, c = p.damp ?? 1.6, kt = p.pull ?? 60, press = p.press ?? 18, pad = p.pad ?? 8;
  const ms = p.moor ?? [], nm = ms.length;
  const ax = new Float32Array(nm), ay = new Float32Array(nm), mdx = new Float32Array(nm), mdy = new Float32Array(nm), mL = new Float32Array(nm), mD = new Float32Array(nm);
  const tension = new Float32Array(nm), xs = new Float32Array(Math.max(1, nm) * NL), ys = new Float32Array(Math.max(1, nm) * NL), mc = new Int32Array(nm), mt = new Float32Array(nm);
  for (let i = 0; i < nm; i++) {
    const m = ms[i];
    ax[i] = m.x; ay[i] = m.y; mdx[i] = m.dx ?? 0; mdy[i] = m.dy ?? 0; mc[i] = m.color ?? tone(ramp, 0.2); mt[i] = m.th ?? 1;
    mD[i] = Math.hypot(R[0] + mdx[i] - m.x, R[1] + mdy[i] - m.y) || 1; mL[i] = mD[i] * (1 + (m.slack ?? 0.08));
  }
  const ST = makeStyle({ z: p.z ?? Z.PROP - 0.02, ...PLAIN, shade: 'flat' });
  const pos = new Float32Array(4), stat = new Float32Array(2), bounds = new Float32Array(4), load = new Float32Array(3), SWB = new Float64Array(2);
  const fit = () => {
    let x0 = R[0] - B.w * 0.5 - pad - swA - Math.abs(lean), y0 = R[1] - B.h * 0.5 - pad - bobA, x1 = R[0] + B.w * 0.5 + pad + swA + Math.abs(lean), y1 = R[1] + B.h * 0.5 + pad + bobA;
    for (let i = 0; i < nm; i++) { x0 = Math.min(x0, ax[i] - 2); y0 = Math.min(y0, ay[i] - 2); x1 = Math.max(x1, ax[i] + 2); y1 = Math.max(y1, ay[i] + mL[i] * 0.4); }
    bounds[0] = x0; bounds[1] = y0; bounds[2] = x1 - x0; bounds[3] = y1 - y0;
  };
  /** the lines from where the body is: tension and the drawn curve */
  const lines = () => {
    for (let i = 0; i < nm; i++) {
      const px = pos[0] + mdx[i], py = pos[1] + mdy[i], d = Math.sqrt((px - ax[i]) * (px - ax[i]) + (py - ay[i]) * (py - ay[i])) || 1, L = mL[i];
      tension[i] = d >= L ? 1 : clamp(1 - (L - d) / Math.max(1e-3, L - mD[i]), 0, 1);
      const sag = d >= L ? 0 : d * Math.sqrt(0.375 * (L / d - 1));      // a rope of length L over a span d (the span kit's rule, inverted)
      for (let j = 0; j < NL; j++) {
        const u = j / (NL - 1);
        xs[i * NL + j] = pc(ax[i] + (px - ax[i]) * u); ys[i * NL + j] = pc(ay[i] + (py - ay[i]) * u + 4 * u * (1 - u) * sag);
      }
    }
  };
  const rest = () => { pos[0] = R[0]; pos[1] = R[1]; pos[2] = pos[3] = 0; load.fill(0); lines(); };
  fit(); rest();
  let hits = 0;
  const kit = {
    kind: 'bobber', bounds, count: 1 + nm, reactive: true, stat, pos, tension,
    get face() { return 1; },
    get lit() { return B.lit(); },
    carry: B.carry, tie: B.tie, attach: B.attach, lights: B.lights, sync: B.sync, styles: B.styles, arts: B.arts,
    /** `n` riders stand on a deck it carries (createDeck reports every tick): it rides lower and is dragged along by `vx`. */
    load(/** @type {number} */ n, /** @type {number} */ _off, /** @type {number} */ vx) { if (n > 0) kit.bump(0, 0, vx, 0); },
    /** Kick the body, px/s. @param {number} vx @param {number} [vy] */
    push(vx, vy = 0) { pos[2] += vx; pos[3] += vy; hits++; },
    /** Move the rest point (the anchors stay; slack is kept as built). @param {number} x @param {number} y */
    moveTo(x, y) { R[0] = x; R[1] = y; fit(); },
    /** A body or an impact on it (createLife): the first touch kicks it, a standing load presses it down. */
    bump(/** @type {number} */ _x, /** @type {number} */ _y, /** @type {number} */ vx, /** @type {number} */ vy) {
      if (load[0] === 0 && load[2] === 0) { pos[2] += vx * 0.05; pos[3] += Math.max(0, vy) * 0.08; }
      load[0] = 1; load[1] = vx;
      return true;
    },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const v = ctx.v, T = v[CLOOP], wa = ctx.wind.at(R[0], R[1]) * wg, x0 = pos[0], y0 = pos[1];
      swingInto(v, swW, swP, SWB, 0); swingInto(v, bobW, bobP, SWB, 1);
      const tx = R[0] + swA * SWB[0] * (1 + wa) + wa * lean, ty = R[1] + bobA * SWB[1];
      if (T > 0) { pos[0] = tx; pos[1] = ty; pos[2] = pos[3] = 0; }
      else {
        let fx = (tx - x0) * k - pos[2] * c, fy = (ty - y0) * k - pos[3] * c;
        if (load[0] > 0) { fy += press; fx += clamp(load[1], -60, 60) * 0.2; }
        for (let i = 0; i < nm; i++) {
          const px = x0 + mdx[i], py = y0 + mdy[i], d = Math.sqrt((px - ax[i]) * (px - ax[i]) + (py - ay[i]) * (py - ay[i]));
          if (d > mL[i]) { const f = ((d - mL[i]) * kt) / d; fx += (ax[i] - px) * f; fy += (ay[i] - py) * f; }
        }
        pos[2] += fx * dt; pos[3] += fy * dt; pos[0] = x0 + pos[2] * dt; pos[1] = y0 + pos[3] * dt;
      }
      load[2] = load[0]; load[0] = 0;
      lines();
      B.step(dt, ctx, Math.round(pos[0]) | 0, Math.round(pos[1]) | 0, 1);
      stat[0] = Math.abs(pos[0] - x0) + Math.abs(pos[1] - y0) + B.moved[0];
      stat[1] += hits; hits = 0;
    },
    /** @param {any} b @param {LiveCtx} ctx @param {0|1} ps */
    draw(b, ctx, ps) {
      if (ps === B.pass && nm) { b.style(ST); for (let i = 0; i < nm; i++) b.polyline(xs, ys, NL, mt[i], mc[i], i * NL); }
      B.draw(b, ctx, ps, Math.round(pos[0]) | 0, Math.round(pos[1]) | 0, 1, kit);
    },
    reset() { rest(); hits = 0; stat[0] = stat[1] = 0; B.at[0] = Math.round(pos[0]); B.at[1] = Math.round(pos[1]); B.reset(); },
  };
  B.owner = kit;
  onPlane(/** @type {any} */ (kit), p.plane, R);
  B.at[0] = Math.round(pos[0]); B.at[1] = Math.round(pos[1]);
  B.paint();
  return /** @type {any} */ (kit);
}

// ---- clouds -----------------------------------------------------------------------------------------------------

const CROWS = 8, CF = 5;   // rows per cloud (a puff uses 4, a wisp 3 … 8); fields per row: dx, dy, w, h, colour

/**
 * Clouds drifting through the band x .. x + w, y .. y + h: `kind` 'wisp' (a streak with a cloud's silhouette: 3 … 8
 * rows stacked into a lens, one row in the middle its whole length, every other row shorter and set off sideways, so
 * both ends taper to a tail one row thick in steps and no edge is ruled; light rows on top, shade rows under), 'puff'
 * (stepped lobes on a flat base, light on top) or 'mix'. Wisps are for OPEN sky, in tones a step or two from the sky
 * behind them; over a painted cloud bank use 'puff', or move the painted rows themselves (createRowDrift).
 * Each keeps its row, its size (`size`: [min, max] width px;
 * default wisp 44..120, puff 26..64 at 640x360, scaled with the frame) and its own speed
 * (`speed` px/s, - = toward -x, +- `speedVar`). `shear` (0.5) spreads the speed over the band's height, top rows
 * slower and bottom rows faster by that share (- = the other way), so the rows of the field slide past each other
 * and a wide mass of cloud is never dead: at speed 3 the top row does 2.25 px/s and the bottom 3.75. For rows of
 * PAINTED cloud or water use createRowDrift (live/painted.js). A cloud leaves past one end of the band and comes in at
 * the other, so make the band wider than what its plane ever shows (the layer's own width) or let the ends lie
 * behind something. `colors`: [shade, body, light] — on a plane, that plane's sky tones (two close values read as
 * cloud; a strong contrast reads as an object). Closed-form in scene time; in a loop every cloud does a whole
 * number of laps, or shuttles when it is too slow for one.
 * @param {MoverCommon & { x?: number, y?: number, w?: number, h?: number, count?: number, density?: number,
 *   speed?: number, speedVar?: number, shear?: number, kind?: 'wisp'|'puff'|'mix', size?: [number, number] }} [o]
 * @returns {LiveKit & { xs: Float32Array, ys: Int16Array, ws: Int16Array }}
 */
export function createCloudDrift(o = {}) {
  const p = { ...o }, x = Math.round(p.x ?? 0), y = Math.round(p.y ?? 0), UK = scaleOf(o.unit).k, w = Math.max(8, Math.round(p.w ?? frameScale().w)), h = Math.max(1, Math.round(p.h ?? 60 * UK));
  const kind = p.kind ?? p.preset ?? 'wisp', seed = instSeed(x, y, p.seed ?? 0), speed = p.speed ?? 3 * UK, sv = p.speedVar ?? 0.35;
  const n = Math.max(1, Math.min(64, Math.round(p.count ?? (w / (90 * UK)) * (p.density ?? 1)))), shear = p.shear ?? 0.5;
  const lo = p.size ? p.size[0] : Math.round((kind === 'puff' ? 26 : 44) * UK), hi = p.size ? p.size[1] : Math.round((kind === 'puff' ? 64 : 120) * UK);
  const ramp = p.colors ?? [0x9a9a9a, 0xc4c4c4, 0xe6e6e6], cS = tone(ramp, 0), cB = tone(ramp, 0.5), cL = tone(ramp, 1);
  const pass = (p.front ?? 0) >= 0.5 ? 1 : 0, ST = makeStyle({ z: p.z ?? Z.PROP - 0.02, ...PLAIN, shade: 'flat' });
  const span = w + hi, xs = new Float32Array(n), ys = new Int16Array(n), ws = new Int16Array(n), x0 = new Float32Array(n), sp = new Float32Array(n);
  const rows = new Int32Array(n * CROWS * CF), lw = new Float32Array(n), la = new Float32Array(n), stat = new Float32Array(2);
  let maxH = 1;
  const CS = new Float64Array([-1]);                             // the loop length the speeds were snapped for
  for (let i = 0; i < n; i++) {
    const cw = Math.round(lo + (hi - lo) * hash2(i, 1, seed)), puff = kind === 'puff' || (kind === 'mix' && hash2(i, 2, seed) < 0.5), q = i * CROWS * CF;
    ws[i] = cw; ys[i] = y + Math.round(hash2(i, 3, seed) * Math.max(0, h - 1));
    x0[i] = ((i + 0.15 + 0.7 * hash2(i, 4, seed)) / n) * span;
    sp[i] = speed * (1 + sv * (hash2(i, 5, seed) * 2 - 1)) * (1 + shear * ((ys[i] - y) / Math.max(1, h - 1) - 0.5));
    /** @param {number} r @param {number} dx @param {number} dy @param {number} rw @param {number} rh @param {number} c */
    const row = (r, dx, dy, rw, rh, c) => { rows[q + r * CF] = Math.round(dx); rows[q + r * CF + 1] = dy; rows[q + r * CF + 2] = Math.max(1, Math.round(rw)); rows[q + r * CF + 3] = rh; rows[q + r * CF + 4] = c; };
    if (puff) {
      const t = Math.max(2, Math.round(cw / 9)), a = 0.12 + 0.2 * hash2(i, 6, seed);
      row(0, 0, 0, cw, t, cS); row(1, cw * 0.08, -t, cw * 0.8, t, cB);
      row(2, cw * a, -t * 2, cw * 0.34, t, cL); row(3, cw * (0.5 + 0.15 * hash2(i, 7, seed)), -t * 2 + (t > 2 ? 1 : 0), cw * 0.26, t, cL);
      maxH = Math.max(maxH, t * 3);
    } else {
      // a wisp: R rows stacked into a lens. ONE row, the spine, spans the wisp; the others follow a half sine (the
      // top and bottom rows a third to two thirds of it), end at least `tail` px short of each end of the spine and
      // are set off from one another: a lean one way (the wind's shear) plus each row's own jitter, never by more
      // than the rows overlap. So both ends step down to a tail one row thick, and neither the top nor the bottom
      // edge is one ruled line
      const RH = Math.max(1, Math.round(UK)), R = Math.max(3, Math.min(CROWS, Math.round(cw / (14 * UK)))), spine = R >> 1, tail = Math.max(1, Math.round(cw * 0.05));
      const lean = (hash2(i, 6, seed) < 0.5 ? -1 : 1) * (0.2 + 0.15 * hash2(i, 7, seed)), nl = Math.ceil(R / 3), nsh = R >= 4 ? Math.max(1, Math.floor(R / 4)) : 1;
      for (let r = 0; r < R; r++) {
        const v = (r + 0.5) / R, share = 0.3 + 0.7 * Math.pow(Math.sin(Math.PI * v), 0.9);
        const rw = r === spine ? cw : Math.max(2, Math.min(cw - 2 * tail, Math.round(cw * share)));
        const mid = cw * (0.5 + lean * (v - 0.5) + 0.07 * (hash2(i, 8 + r, seed) * 2 - 1));
        const dx = r === spine ? 0 : Math.max(tail, Math.min(cw - rw - tail, Math.round(mid - rw / 2)));
        row(r, dx, (r - spine) * RH, rw, RH, r < nl ? cL : r >= R - nsh ? cS : cB);
      }
      maxH = Math.max(maxH, R * RH);
    }
  }
  const bounds = new Float32Array([x - hi, y - maxH, w + hi * 2, h + maxH + 4]);
  /** every cloud's x at scene time t; stat[0] = the px they moved */
  const place = (/** @type {Float64Array} */ v, /** @type {number} */ dt) => {
    const t = v[CT], T = v[CLOOP];
    if (T !== CS[0]) {
      CS[0] = T;
      for (let i = 0; i < n; i++) {
        const k = T > 0 ? Math.round((sp[i] * T) / span) : 0;
        lw[i] = T > 0 ? (k * span) / T : sp[i]; la[i] = T > 0 && k === 0 ? (sp[i] * T) / TAU : 0;   // laps per loop, or a shuttle
      }
    }
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const u = x0[i] + lw[i] * t + (la[i] !== 0 ? la[i] * Math.sin((TAU * t) / T + i * 2.4) : 0), was = xs[i];
      xs[i] = x - hi + (u - Math.floor(u / span) * span);
      moved += dt > 0 ? Math.abs(lw[i] !== 0 ? lw[i] * dt : xs[i] - was) : 0;
    }
    stat[0] = moved;
  };
  place(V0, 0); CS[0] = -1; stat[0] = 0;
  return onPlane({
    kind: 'clouds', bounds, count: n, reactive: false, stat, xs, ys, ws,
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) { place(ctx.v, dt); },
    /** @param {any} b @param {LiveCtx} _ctx @param {0|1} ps */
    draw(b, _ctx, ps) {
      if (ps !== pass) return;
      b.style(ST);
      for (let i = 0, q = 0; i < n; i++) {
        const X = Math.floor(xs[i]), Y = ys[i];
        for (let r = 0; r < CROWS; r++, q += CF) if (rows[q + 3] > 0) b.rect(X + rows[q], Y + rows[q + 1], rows[q + 2], rows[q + 3], rows[q + 4]);
      }
    },
    reset() { CS[0] = -1; place(V0, 0); CS[0] = -1; stat[0] = 0; },
  }, p.plane, x, y);
}
