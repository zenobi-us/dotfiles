// @ts-check
// live/rides — bodies that are WALKED ON while they move: a moored hull that bobs, a lift on a path, a boat on the
// water. The art (batch rows, or painted art: live/painted.js), the collision and everything attached move as one.
//
//   createDeck(world, o)     the collision of a ride: a solid of phys/mover.js that a mover CARRIES. Whoever stands on
//                            it is carried, and their weight and walking are reported to the carrier (`load`)
//   createFloater(o)         a hull on a createWaterSurface: it sits in the water line, rocks with the water and with
//                            who stands where, is driven along (`drive`), and reports its heave and wake
//   createSafeSpot(world, o) where to put an actor back after a fall: the last ground it stood on, moved in from the
//                            edge (or the middle of the deck it rode), so it cannot walk straight off again
//
// A RIDE is a mover + a deck:
//   const hull = life.add(createBobber({ x: 436, y: 300, w: 140, h: 22, art: { layer: buf, name: 'surface', art: HULL },
//     bob: { amp: 1.5, period: 5 }, moor: [{ x: 350, y: 286, dx: -66, dy: -8 }] }));
//   const deck = hull.carry(createDeck(world, { w: 132 }), 0, -11);    // the top of the deck, from the body's centre
//   hull.carry(createLamp({ x: 0, y: 0, fixture: 'lantern' }), -50, -24);             // lamp and light ride along
//   hull.tie(life.add(createSpan({ x0: 350, y0: 286, x1: 372, y1: 290 })), 1, -64, -9); // a line from the dock
//   createDrifter({ path, mode: 'ping', ... }).carry(createDeck(world, { w: 40 }), 0, -4)   // a lift
//   const boat = life.add(createFloater({ water: sea, x: 200, w: 56, h: 14 }));            // AFTER the water kit
//   const planks = boat.carry(createDeck(world, { w: 50 }), 0, -5);
//   // a tick:  world.update(dt); life.actor(hero.body, hero.vx, hero.vy); life.update(dt, view); hero.update(dt, input);
//   //          boat.drive(planks.riders && input.working ? dir : 0);  safe.note(hero.body);
//   //          if (hero.body.y > WORLD_H + 30) safe.restore(hero);
//   // a frame: draw the actor at feet y + deck.lift(x) when deck.standing(hero.body) (the px the tilted art is sheared)
//
// ORDER. The deck moves inside its carrier's update (life.update) and carries its riders THEN: step the manager
// before the actors, so an actor's own update starts from where the deck put it and its draw state (platformer
// `anim`) is this tick's. With the manager after the actors the collision is still exact; the drawn actor is then one
// tick (at most 1 px) behind the deck.
//
// Rules these kits keep: collision is play-plane world px in whole px (the solid moves by the same whole px as the
// art, in the same tick); a deck carried by a body on a background plane is switched off (nothing walks there).
// Everything is a function of scene time, the water and the actors, never of the camera (`always`: a ride keeps
// running when it is culled). With ctx.v[CLOOP] > 0 a floater is closed-form: it sits on the looping swell, still.
// update / draw allocate nothing.

import { onPlane, CLOOP } from './core.js';
import { scaleOf } from '../core/scale.js';
import { bodyOf } from './movers.js';
import { floatSpan } from '../fxkit/water.js';

/** @typedef {import('./core.js').LiveKit} LiveKit @typedef {import('./core.js').LiveCtx} LiveCtx */

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => (v < lo ? lo : v > hi ? hi : v);

// ---- deck ---------------------------------------------------------------------------------------------------------

/**
 * The collision of a ride: a solid `w` x `h` px in `world` (phys/mover.js createMoverWorld) whose TOP MIDDLE is the
 * kit's place. Carry it on a mover (`mover.carry(deck, dx, dy)`: dx, dy from the body's centre to the middle of the
 * deck's top) or move it yourself (`moveTo`); each update moves the solid there in whole px, carrying whoever stands on
 * it and, as a full solid (`oneWay: false`), pushing what it runs into. `oneWay` (default true): only its top holds,
 * from above (jump up through it). `lip`: feet up to this many px under the top of a one-way deck are set onto it (a
 * bobbing deck rises a px above the dock just as someone steps across; default 2).
 * Each tick it tells its carrier `load(n, off, vx)` (three ints): riders, their mean place on the deck in 1/256 of
 * -1 .. 1 (0 = the middle, 256 = the +x end) and their mean speed along it in px/s: a bobber dips, a floater sinks,
 * heels and recoils. The same numbers as floats: `deck.load` = [riders, place -1 .. 1, speed px/s]. `tilt` (px, default 3):
 * the most a rider is drawn off the deck line at its ends when the carrier rocks (`lift(x)`; the same whole-px shear
 * as createPainted's `tilt` — give both the same number). The solid itself stays level. The defaults of `h` (4), `lip`
 * (2) and `tilt` (3) are for a 640 x 360 frame and follow the frame (core/scale.js; `unit` overrides).
 * @param {import('../phys/mover.js').MoverWorld} world
 * @param {{ w: number, h?: number, x?: number, y?: number, oneWay?: boolean, material?: number, lip?: number, tilt?: number }} o
 * @returns {LiveKit & { solid: import('../phys/mover.js').Solid, w: number, h: number, riders: number, x: number, y: number,
 *   load: Float64Array, moveTo: (x: number, y: number) => void, tiltTo: (slope: number) => void, tiltQ: (q: number) => void,
 *   carried: (owner: any) => void, standing: (actor: any) => boolean, lift: (x: number) => number, remove: () => void }}
 */
export function createDeck(world, o) {
  if (!world || typeof world.addSolid !== 'function') throw new Error('createDeck(world, o): `world` is a mover world (phys/mover.js createMoverWorld)');
  if (!o || !(o.w > 0)) throw new Error('createDeck: `w` (px) is needed');
  const US = scaleOf(/** @type {any} */ (o).unit);            // the px defaults follow the frame (core/scale.js)
  const w = Math.round(o.w), h = Math.max(1, Math.round(o.h ?? US.px(4))), half = w >> 1, lip = Math.max(0, Math.round(o.lip ?? US.px(2))), sh = Math.max(0, Math.round(o.tilt ?? US.px(3)));
  const P = new Float64Array([o.x ?? 0, o.y ?? 0]), R = new Float64Array([P[0], P[1]]);
  const solid = world.addSolid(Math.round(P[0]) - half, Math.round(P[1]), w, h, { oneWay: o.oneWay !== false, material: o.material ?? 0 });
  // riders, mean place -1..1, mean speed px/s along the deck; then last tick's mean x on the deck and rider count
  const load = new Float64Array(5), stat = new Float32Array(2), bounds = new Float32Array(4), Q = new Int32Array(1);
  /** @type {any} */ let owner = null;
  let live = true, boarded = 0, started = false;
  const fit = () => { bounds[0] = solid.x - 2; bounds[1] = solid.y - 40; bounds[2] = w + 4; bounds[3] = h + 44; };
  const kit = {
    kind: 'deck', bounds, count: 1, reactive: true, stat, solid, w, h, load,
    /** a ride's collision does not wait for the camera */
    always: true,
    /** set by a carrier: on a plane that is not the play plane the deck is off @type {import('./core.js').Plane | null | undefined} */
    plane: undefined,
    /** actors standing on it now */
    get riders() { return load[0]; },
    /** the solid's top-left, whole px */
    get x() { return solid.x; }, get y() { return solid.y; },
    /** Put the middle of the deck's top at (x, y) (world px). The solid goes there on the next update, carrying its
     *  riders; before the first update (just built, just carried, just reset) it is set there at once. */
    moveTo(/** @type {number} */ x, /** @type {number} */ y) {
      P[0] = x; P[1] = y;
      if (!started) { solid.x = Math.round(x) - half; solid.y = Math.round(y); solid.rx = solid.ry = 0; fit(); }
    },
    /** The carrier rocks (px of y per px of x; draw-only: see lift()). @param {number} slope */
    tiltTo(slope) { Q[0] = Math.round((slope || 0) * 4096); },
    /** the same in 1/4096 px per px (what a carrier calls) @param {number} q */
    tiltQ(q) { Q[0] = q | 0; },
    /** called by carry(): who gets the load report @param {any} who */
    carried(who) { owner = who; },
    /** Is this actor (a mover Actor: hero.body) standing on the deck? @param {any} actor */
    standing(actor) { return !!actor && actor.isRiding(solid); },
    /**
     * Whole px a drawing standing at world x is moved down by the carrier's tilt (0 on a level deck): add it to the
     * feet y of a rider you draw, and the figure stands on the rocked art.
     * @param {number} x
     */
    lift(x) {
      if (!sh || Q[0] === 0) return 0;
      return clamp(Math.round(((Math.round(x) - solid.x - half) * Q[0]) / 4096), -sh, sh);   // createPainted's column rule
    },
    /** @param {number} dt @param {LiveCtx} _ctx */
    update(dt, _ctx) {
      const pl = kit.plane, off = !live || !!(pl && (pl.px !== 1 || pl.py !== 1));
      if (off) { solid.collidable = false; load[0] = load[1] = load[2] = 0; load[4] = 0; stat[0] = 0; return; }
      if (!(world.dt > 0)) world.dt = dt;
      started = true;
      const actors = world.actors, x0 = solid.x, y0 = solid.y;
      // who stands on it BEFORE the move (a solid carries the actors riding it now), and where
      let n = 0, sum = 0;
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (a.collidable && a.isRiding(solid)) { n++; sum += a.x + a.w * 0.5 - x0 - half; }
      }
      const mean = n ? sum / n : 0;
      load[2] = n && load[4] === n && dt > 0 ? (mean - load[3]) / dt : 0;
      load[0] = n; load[1] = n ? clamp(mean / Math.max(1, half), -1, 1) : 0; load[3] = mean;
      if (n > load[4]) boarded++;
      load[4] = n;
      solid.collidable = true;
      solid.moveTo(Math.round(P[0]) - half, Math.round(P[1]));
      if (solid.oneWay && lip > 0) {                           // feet a px or two under the top as they step across: onto it
        for (let i = 0; i < actors.length; i++) {
          const a = actors[i];
          if (!a.collidable || a.rising || a.passesOneWay()) continue;
          const feet = a.y + a.h;
          if (feet > solid.y && feet <= solid.y + lip && a.x < solid.x + w && a.x + a.w > solid.x && !world.collide(a, a.x, solid.y - a.h)) a.moveYExact(solid.y - feet, null, 0, 0, null);
        }
      }
      if (owner && owner.load) owner.load(n | 0, Math.round(load[1] * 256) | 0, Math.round(load[2]) | 0);   // ints cross the call unboxed
      stat[0] = Math.abs(solid.x - x0) + Math.abs(solid.y - y0); stat[1] = boarded;
      fit();
    },
    /** Take the solid out of the world for good. */
    remove() { live = false; world.removeSolid(solid); },
    /** Back to where it was built (nobody is carried: a reset is a cut). */
    reset() {
      P[0] = R[0]; P[1] = R[1]; Q[0] = 0; load.fill(0); boarded = 0; started = false; stat[0] = stat[1] = 0;
      solid.x = Math.round(P[0]) - half; solid.y = Math.round(P[1]); solid.rx = solid.ry = 0; solid.vx = solid.vy = 0;
      fit();
    },
  };
  fit();
  return /** @type {any} */ (kit);
}

// ---- floater ------------------------------------------------------------------------------------------------------

/** how much harder a hull presses and ploughs the water than a wading body of its width (water.press / water.wake `k`) */
const RIPPLE = 6, WAKE = 5, GAIN_MAX = 12;   // past about 12 the hull and the water it presses start to pump each other
// slots of a floater's state
const FX = 0, FY = 1, FVX = 2, FVY = 3, FSL = 4, FSV = 5, FSINK = 6, FDRV = 7, FSTK = 8, FN = 9, FOFF = 10, FLV = 11, FLINE = 12, FLT = 13, NFS = 14;

/**
 * A hull `w` x `h` px (centre at its place) afloat on `water` (fxkit/water.js createWaterSurface; add the floater to
 * the manager AFTER the water). It sits in the water line: `draft` px of the hull are under it (h x 0.4), the mean
 * line under the hull is followed on a spring (`stiff`, `damp`), and the hull tilts with the water's slope from end to
 * end. With a createDeck carried on it, it is a boat:
 * - every rider sinks it `sink` px (1.5) and, standing off the middle, heels it `heel` px of y per px of x (0.05 at
 *   the very end); walking along it pushes the hull the other way (`recoil`, share of the rider's speed: 0.25);
 * - `drive(dir)` (-1 .. 1, call it every tick it is driven) takes it along at up to `speed` px/s
 *   (`accel` px/s^2); `stroke` (s; 0 = a steady push) makes that thrust come in strokes — push for `1 - glide` of the
 *   period, glide for the rest — and `strokeAt` (0..1) is the phase for the poler's animation; the bow lifts with the
 *   surge (`pitch`). Undriven it slows by `drag` (1/s). `range: [x0, x1]` are the stops of its centre (default: the
 *   water, less half the hull);
 * - what it does to the water: its heave relative to the surface presses the water under it (`water.press`: a rider
 *   stepping on ducks the hull by `thud` px/s, 16, and a ripple of about 1 px runs out from both ends) and its way
 *   makes a bow wave and a trough (`water.wake`: about 2 px at 20 px/s). `ripple` (6) and `wake` (5) scale the two
 *   (0 = none; held to 12).
 * `tilt` (default 3 px, held to `maxTilt` px per px, 0.12) is the most its ends rise and fall: the body's tilt is
 * handed to what it carries (painted art shears in whole px, a deck stands its riders on the sheared line, `slope` and
 * `angle` are there for a body you draw yourself). Body, `art`, `carry`, `tie`, `styles` as createDrifter (`shape`
 * default 'hull'; a `draw` gets whole px of the centre). `pos` = [x, y, vx, vy]. In a loop: on the swell, at rest.
 * Every px, px/s and px/s² default above is for a 640 x 360 frame and follows the frame (core/scale.js; `unit`
 * overrides): speed, accel, sink, thud, tilt, pad x k; pitch / k. What you pass is px of your frame.
 * @param {import('./movers.js').MoverCommon & { water: any, x?: number, w?: number, h?: number, draft?: number,
 *   stiff?: number, damp?: number, sink?: number, heel?: number, recoil?: number, speed?: number, accel?: number,
 *   drag?: number, stroke?: number, glide?: number, pitch?: number, tilt?: number, maxTilt?: number, ripple?: number,
 *   wake?: number, thud?: number,
 *   range?: ArrayLike<number>, pad?: number, shape?: string, shade?: string, outline?: number | null, art?: any,
 *   draw?: (b: any, x: number, y: number, kit: any, ctx: LiveCtx) => void }} o
 * @returns {LiveKit & { pos: Float32Array, slope: number, angle: number, riders: number, strokeAt: number, afloat: boolean,
 *   drive: (dir: number) => void, push: (vx: number, vy?: number) => void, moveTo: (x: number) => void,
 *   load: (n: number, off: number, vx: number) => void, carry: <K>(kit: K, dx?: number, dy?: number) => K,
 *   tie: (span: any, end?: number, dx?: number, dy?: number) => any, lights: (r: any, ctx: LiveCtx) => number, lit: boolean }}
 */
export function createFloater(o) {
  const water = o && o.water;
  if (!water || typeof water.heightAt !== 'function') throw new Error('createFloater: `water` is needed (fxkit/water.js createWaterSurface)');
  const p = { shape: o.art || o.draw ? undefined : 'hull', ...o }, B = bodyOf(p);
  // px, px/s and px/s² defaults follow the frame (core/scale.js); `pitch` is slope per px/s, so it goes the other way
  const US = scaleOf(/** @type {any} */ (o).unit), UK = US.k;
  const w = B.w, h = B.h, draft = p.draft ?? Math.round(h * 0.4), pad = p.pad ?? US.px(8), sh = Math.max(0, Math.round(p.tilt ?? US.px(3)));
  const stiff = p.stiff ?? 60, damp = p.damp ?? 9, sink = p.sink ?? 1.5 * UK, heel = p.heel ?? 0.05, recoil = p.recoil ?? 0.25;
  const speed = Math.max(0, p.speed ?? 26 * UK), accel = Math.max(1, p.accel ?? 40 * UK), drag = Math.max(0, p.drag ?? 0.9), stroke = Math.max(0, p.stroke ?? 0);
  const ripple = clamp(p.ripple ?? RIPPLE, 0, GAIN_MAX), wakeK = clamp(p.wake ?? WAKE, 0, GAIN_MAX), thud = p.thud ?? 16 * UK;
  const glide = clamp(p.glide ?? 0.4, 0, 0.95), pitch = p.pitch ?? 0.0012 / UK, maxTilt = Math.min(p.maxTilt ?? 0.12, sh / Math.max(1, w * 0.5));
  const r0 = p.range ? Math.min(p.range[0], p.range[1]) : water.x + w * 0.5, r1 = p.range ? Math.max(p.range[0], p.range[1]) : water.x + water.w - w * 0.5;
  const x0 = clamp(p.x ?? (r0 + r1) * 0.5, r0, Math.max(r0, r1));
  const S = new Float64Array(NFS), pos = new Float32Array(4), stat = new Float32Array(2), bounds = new Float32Array(4), W = new Float64Array(3), WA = new Float64Array(5);
  let afloat = true, hits = 0;
  /** the centre's y for a water line at `line` */
  const seat = (/** @type {number} */ line) => line + draft - h * 0.5;
  const fit = () => {
    pos[0] = S[FX]; pos[1] = S[FY]; pos[2] = S[FVX]; pos[3] = S[FVY];
    bounds[0] = S[FX] - w * 0.5 - pad; bounds[1] = S[FY] - h * 0.5 - pad - sh; bounds[2] = w + pad * 2; bounds[3] = h + (pad + sh) * 2;
    B.tilt[0] = Math.round(S[FSL] * 4096);
  };
  const rest = () => {
    S.fill(0); S[FX] = x0; S[FLINE] = water.y; S[FY] = seat(water.y); S[FLT] = -1;
    afloat = true; fit();
  };
  const kit = {
    kind: 'floater', bounds, count: 1, reactive: true, stat, pos, w, h,
    /** a boat's place is a function of scene time, the water and its riders, not of the camera */
    always: true,
    get face() { return 1; },
    get lit() { return B.lit(); },
    /** the tilt now, px of y per px of x (+ = the +x end lower); `angle` = the same in radians */
    get slope() { return S[FSL]; },
    get angle() { return Math.atan(S[FSL]); },
    /** riders reported by a carried deck last tick */
    get riders() { return S[FN]; },
    /** 0..1 through the stroke while it is driven (0 .. 1 - glide = the push); 0 with `stroke: 0` or at rest */
    get strokeAt() { return S[FSTK]; },
    /** false while the middle of the hull is off the water (it then rides the rest line) */
    get afloat() { return afloat; },
    carry: B.carry, tie: B.tie, attach: B.attach, lights: B.lights, sync: B.sync, styles: B.styles, arts: B.arts,
    /** Drive it this tick: -1 .. 1 (it is forgotten after the update: call it every tick it is worked). */
    drive(/** @type {number} */ dir) { S[FDRV] = clamp(dir || 0, -1, 1); },
    /** Kick it, px/s (a bump from a dock, a shove off). @param {number} vx @param {number} [vy] */
    push(vx, vy = 0) { S[FVX] += vx; S[FVY] += vy; hits++; },
    /** Put its centre at x (it keeps its way; y follows the water). @param {number} x */
    moveTo(x) { S[FX] = clamp(x, r0, Math.max(r0, r1)); fit(); },
    /** What a carried deck reports each tick: riders, their mean place in 1/256 of -1 .. 1, their speed along the deck px/s. */
    load(/** @type {number} */ n, /** @type {number} */ off, /** @type {number} */ vx) {
      if (n > S[FN]) { S[FVY] += thud * (n - S[FN]); hits++; }  // someone stepped or dropped on: the hull ducks, then comes back up
      S[FN] = n; S[FOFF] = n ? off / 256 : 0; S[FLV] = n ? vx : 0;
    },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const v = ctx.v, T = v[CLOOP], X0 = Math.round(S[FX]), Y0 = Math.round(S[FY]), xa = S[FX] - w * 0.5, xb = S[FX] + w * 0.5;
      afloat = floatSpan(water, Math.round(xa) | 0, Math.round(xb) | 0, W);   // whole px: ints cross the call unboxed
      if (T > 0) {                                             // a loop: on the swell, no springs, no way
        S[FY] = seat(W[0]); S[FVX] = S[FVY] = 0; S[FSL] = clamp(W[1], -maxTilt, maxTilt); S[FSV] = 0; S[FSTK] = 0;
      } else {
        // along the water: the push (in strokes), the riders' recoil, the drag
        const drv = S[FDRV];
        let thrust = drv;
        if (drv !== 0 && stroke > 0) { S[FLT] = S[FLT] < 0 ? 0 : S[FLT] + dt; const u = S[FLT] / stroke; S[FSTK] = u - Math.floor(u); if (S[FSTK] >= 1 - glide) thrust = 0; }
        else { S[FLT] = -1; S[FSTK] = 0; }
        const was = S[FVX], want = thrust * speed - recoil * S[FLV];
        S[FVX] += (want - was) * Math.min(1, (thrust !== 0 ? accel / Math.max(1, speed) : drag) * dt);
        let nx = S[FX] + S[FVX] * dt;
        if (nx < r0) { nx = r0; if (S[FVX] < 0) S[FVX] = 0; } else if (nx > r1) { nx = Math.max(r0, r1); if (S[FVX] > 0) S[FVX] = 0; }
        S[FX] = nx;
        // heave: the mean line under the hull + the riders' weight, on a spring; the water's own speed is followed
        S[FSINK] += (S[FN] * sink - S[FSINK]) * Math.min(1, 6 * dt);
        const ty = seat(W[0]) + S[FSINK], vw = W[2];
        S[FVY] += ((ty - S[FY]) * stiff - (S[FVY] - vw) * damp) * dt;
        S[FY] += S[FVY] * dt;
        // tilt: the water from end to end, the riders off the middle, the surge
        const ax = dt > 0 ? (S[FVX] - was) / dt : 0, ts = clamp(W[1] + S[FOFF] * S[FN] * heel - ax * pitch, -maxTilt, maxTilt);
        S[FSV] += ((ts - S[FSL]) * 50 - S[FSV] * 8) * dt;
        S[FSL] = clamp(S[FSL] + S[FSV] * dt, -maxTilt, maxTilt);
        // what the hull does to the water: its heave against the surface, and its way
        if (afloat) {
          const rel = S[FVY] - vw;
          WA[0] = xa; WA[1] = xb; WA[3] = dt;                  // through a typed array: floats handed to a call are boxed
          if (rel > 2 || rel < -2) { WA[2] = rel; WA[4] = ripple; if (water.pressv) water.pressv(WA); else water.press(xa, xb, rel, dt, ripple); }
          if (S[FVX] > 1 || S[FVX] < -1) { WA[2] = S[FVX]; WA[4] = wakeK; if (water.wakev) water.wakev(WA); else water.wake(xa, xb, S[FVX], dt, wakeK); }
        }
      }
      S[FDRV] = 0;
      fit();
      const X = Math.round(S[FX]) | 0, Y = Math.round(S[FY]) | 0;
      B.step(dt, ctx, X, Y, 1);
      stat[0] = Math.abs(X - X0) + Math.abs(Y - Y0) + B.moved[0];
      stat[1] += hits; hits = 0;
    },
    /** @param {any} b @param {LiveCtx} ctx @param {0|1} ps */
    draw(b, ctx, ps) { B.draw(b, ctx, ps, Math.round(S[FX]) | 0, Math.round(S[FY]) | 0, 1, kit); },
    reset() { rest(); hits = 0; stat[0] = stat[1] = 0; B.at[0] = Math.round(S[FX]); B.at[1] = Math.round(S[FY]); B.reset(); },
  };
  rest();
  B.owner = kit;
  onPlane(/** @type {any} */ (kit), p.plane, pos);
  B.at[0] = Math.round(S[FX]); B.at[1] = Math.round(S[FY]);
  B.paint();
  return /** @type {any} */ (kit);
}

// ---- where to put an actor back -----------------------------------------------------------------------------------

/**
 * Remembers where an actor last stood SAFELY, for the moment it falls out of the world. Call `note(actor)` every tick
 * after the actor moved (actor = a mover Actor: hero.body) and `restore(hero)` when it is lost (hero: anything with
 * place(x, y) top-left — a platformer, or the Actor itself; a platformer's speed is cleared by its own place()).
 * A spot is taken only while the actor stands on something, and never at a lip: it is moved in until `margin` px
 * (default 24) of ground lie beyond BOTH sides of the body — on a ledge narrower than that, to its middle — so an
 * actor put back there cannot walk straight off the edge it fell from by holding the same key for a tick or two.
 * On a moving deck (a createDeck / createRide solid) the spot is the deck: `decks: 'ride'` (default) puts the actor
 * back on the middle of that deck where it is NOW; `decks: 'shore'` keeps the last spot on still ground instead (a
 * boat that may have drifted out of reach). `drop` (px, default 3): how far under the feet line ground still counts
 * (slopes, a deck that bobs a px). Both defaults follow the frame (core/scale.js; `unit` overrides).
 * @param {import('../phys/mover.js').MoverWorld} world
 * @param {{ margin?: number, drop?: number, decks?: 'ride'|'shore', x?: number, y?: number }} [o] x, y: the first spot
 *   (feet: middle x, bottom y) before anything was noted
 * @returns {{ spot: Float64Array, has: boolean, deck: any, note: (actor: any) => boolean,
 *   restore: (target: any) => boolean, reset: (x?: number, y?: number) => void }}
 */
export function createSafeSpot(world, o = {}) {
  if (!world || typeof world.collideRect !== 'function') throw new Error('createSafeSpot(world, o): `world` is a mover world (phys/mover.js createMoverWorld)');
  const US = scaleOf(/** @type {any} */ (o).unit);
  const margin = Math.max(1, Math.round(o.margin ?? US.px(24))), drop = Math.max(1, Math.round(o.drop ?? US.px(3))), ride = (o.decks ?? 'ride') !== 'shore';
  const spot = new Float64Array([o.x ?? NaN, o.y ?? NaN]);
  /** @type {any} */ let deck = null;
  const tm = world.tilemap;
  /** is there something to stand on under the feet line at px x? (still ground, or the solid `on`) */
  const held = (/** @type {number} */ x, /** @type {number} */ feet, /** @type {any} */ on) => {
    if (on) return x >= on.x && x < on.x + on.w;
    if (tm.rectSolid(x, feet, 1, drop) || (tm.oneWayAt && tm.oneWayAt(x, feet, 1))) return true;
    for (let i = 0; i < world.grounds.length; i++) if (world.grounds[i].rectSolid(x, feet, 1, drop)) return true;
    return false;
  };
  const S = {
    /** [x, y]: the middle of the feet (NaN until a spot is known) */
    spot,
    get has() { return spot[0] === spot[0]; },
    /** the moving solid the spot is on (null on still ground) */
    get deck() { return deck; },
    /** Look at where `actor` stands now; true when a spot was taken. @param {any} actor */
    note(actor) {
      if (!actor || !actor.onGround) return false;
      const on = actor.riding || null, feet = actor.y + actor.h, aw = actor.w, reach = margin * 2 + aw;
      if (on && !ride) return false;
      // the ground under the body: from a held column under it, out to both sides (as far as `reach`)
      const mid = actor.x + (aw >> 1), sx = held(mid, feet, on) ? mid : held(actor.x, feet, on) ? actor.x : held(actor.x + aw - 1, feet, on) ? actor.x + aw - 1 : NaN;
      if (sx !== sx) return false;                             // held up by something we cannot see (a solid we were not told of)
      let gl = sx, gr = sx + 1;
      while (sx - gl < reach && held(gl - 1, feet, on)) gl--;
      while (gr - sx < reach && held(gr, feet, on)) gr++;
      // the body's left edge may lie from gl + margin to gr - margin - its width; a ledge too narrow for that: its middle
      const lo = gl + margin, hi = gr - margin - aw, x = lo <= hi ? clamp(actor.x, lo, hi) : Math.round((gl + gr - aw) / 2);
      deck = on;
      spot[0] = on ? x + aw * 0.5 - on.x : x + aw * 0.5; spot[1] = on ? 0 : feet;      // on a deck: from its left end
      return true;
    },
    /** Put `target` back on the spot (false when none is known). @param {any} target a platformer (place) or an Actor */
    restore(target) {
      if (!S.has) return false;
      const body = target.body || target, gone = deck && world.solids.indexOf(deck) < 0;
      if (gone) return false;
      const fx = deck ? deck.x + spot[0] : spot[0], fy = deck ? deck.y : spot[1];
      target.place(Math.round(fx - body.w * 0.5), Math.round(fy - body.h));
      if (target === body && body.updateContacts) body.updateContacts();
      return true;
    },
    /** Forget (or set the first spot again). @param {number} [x] @param {number} [y] */
    reset(x = o.x ?? NaN, y = o.y ?? NaN) { spot[0] = x; spot[1] = y; deck = null; },
  };
  return S;
}
