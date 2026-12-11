// @ts-check
// Rides: a moving solid on a path that carries whoever stands on it — a lift, a floating deck, a cart on rails, a
// swinging plank. It wraps world.addSolid (mover.js: a solid's move() carries its riders and pushes what it runs into)
// with a clock: legs between stops, a wait at each stop, ease in and out, and for things that float a bob (the deck
// moves, so riders bob with it), a rock (a draw-only tilt) and a dip when someone steps on.
//
//   const deck = createRide(world, { path: [[120, 284], [420, 284]], w: 40, h: 6, speed: 34, wait: 1.2,
//     start: 'board', bob: { amp: 1, period: 2.6 }, rock: { amp: 0.04, period: 3.4 }, dip: 2 });
//   // each fixed tick, BEFORE the actors move:  world.update(dt); deck.update(dt); hero.update(dt, input);
//   // draw from deck.x / deck.y (integer deck top-left) and deck.angle (radians; the collision box stays flat)
//
// Deterministic: no clock but update(dt), no random numbers. A film seeks with reset() and n updates.

import { unitOf } from '../core/scale.js';

/**
 * @typedef {Object} RideOpts
 * @property {ReadonlyArray<readonly [number, number]>} path  deck top-left positions in world px, in travel order (one
 *   point = it stays put and only bobs / rocks)
 * @property {number} w  deck width, px
 * @property {number} h  deck height, px
 * @property {boolean} [oneWay]  true (default): the deck is a one-way top (jump up through it, a floating deck or a ledge lift);
 *   false: a full solid box (a cart, a crate lift: it also pushes actors it runs into)
 * @property {number} [material]  material id reported to riders (footstep sounds)
 * @property {number} [speed]  px/s along the path (default 40)
 * @property {number} [wait]   seconds held at each stop (default 0.8)
 * @property {ReadonlyArray<number>} [stops]  indices of path points that are stops (default: every point)
 * @property {'pingpong' | 'loop' | 'once'} [mode]  pingpong (default): back and forth; loop: last point back to the
 *   first; once: stops for good at the last stop
 * @property {'auto' | 'board'} [start]  auto (default): leaves each stop after `wait`; board: leaves only after an actor
 *   has stepped on since it arrived (ride over, step off, it waits for the next passenger)
 * @property {boolean} [ease]  slow in and out of every stop (default true: smoothstep per leg, peak speed 1.5 × speed)
 * @property {{ amp: number, period: number }} [bob]  vertical float: px and seconds; it MOVES the deck (riders go with it)
 * @property {{ amp: number, period: number }} [rock]  draw-only tilt: radians and seconds (ride.angle, ride.deckY(x))
 * @property {number} [dip]  px the deck sinks (a damped spring) while someone stands on it; riders go with it
 * @property {number} [lip]  a one-way deck lifts onto it actors whose feet are up to this many px below its top (a
 *   bobbing deck rises a px above the dock just as someone steps on); default bob + dip + 1
 * @property {(type: string, e: any) => void} [onEvent]  'depart' {stop}, 'arrive' {stop}, 'board' {riders},
 *   'leave' {} — stop = index into path
 */

/** Seconds a deck must stay empty before a rider counts as having left (and a new one as boarding). */
const EMPTY_S = 0.15;

/**
 * @param {import('./mover.js').MoverWorld} world
 * @param {RideOpts} o
 */
export function createRide(world, o) {
  const P = o.path;
  if (!P || P.length < 1) throw new Error('createRide: path needs at least one point');
  const loop = o.mode === 'loop' && P.length > 1, once = o.mode === 'once';
  const n = P.length + (loop ? 1 : 0);                       // a loop closes back onto the first point
  const px = new Float64Array(n), py = new Float64Array(n), cum = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = P[i % P.length];
    px[i] = p[0]; py[i] = p[1];
    cum[i] = i ? cum[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]) : 0;
  }
  const stopIdx = (o.stops && o.stops.length ? o.stops.slice() : P.map((_, i) => i)).filter((i) => i >= 0 && i < P.length).sort((a, b) => a - b);
  if (!stopIdx.length) stopIdx.push(0);
  if (stopIdx[0] !== 0) stopIdx.unshift(0);                   // it starts at the first point, which is always a stop
  const stopS = stopIdx.map((i) => cum[i]);
  if (loop) { stopIdx.push(0); stopS.push(cum[n - 1]); }      // ... and arrives back at it at the end of the loop
  // (the default speed is px/s at 640 × 360 and follows the frame: core/scale.js)
  const speed = Math.max(1e-3, o.speed ?? 40 * unitOf()), wait = o.wait ?? 0.8, ease = o.ease !== false;
  const board = o.start === 'board', emit = o.onEvent ?? (() => {});
  const bobA = o.bob ? o.bob.amp : 0, bobP = o.bob ? Math.max(0.05, o.bob.period) : 1;
  const rockA = o.rock ? o.rock.amp : 0, rockP = o.rock ? Math.max(0.05, o.rock.period) : 1;
  const dipPx = o.dip ?? 0;
  const lip = o.lip ?? Math.ceil(Math.abs(bobA) + Math.abs(dipPx)) + 1;
  const solid = world.addSolid(px[0], py[0], o.w, o.h, { oneWay: o.oneWay !== false, material: o.material ?? 0 });

  let k = 0, dir = 1, next = 0, legT = 0, legD = 0, held = 0, moving = false, boarded = false, finished = false;
  let s = 0, clock = 0, dipY = 0, dipV = 0, prevRiders = 0, emptyT = EMPTY_S, aboard = false;

  const ride = {
    solid,
    /** integer deck top-left (what to draw from) */
    get x() { return solid.x; },
    get y() { return solid.y; },
    w: o.w, h: o.h,
    /** draw-only tilt in radians (+ = clockwise: the right end lower) */
    angle: 0,
    /** index into path of the stop it is at or last left */
    stop: 0,
    /** true while travelling a leg (false while held at a stop) */
    get moving() { return moving; },
    /** actors standing on it now */
    riders: 0,
    /** seconds since creation / reset (drives bob and rock) */
    get time() { return clock; },
    /** arc length along the path, px */
    get along() { return s; },

    /** Back to the first point, at rest (a film's time(t): reset, then update n ticks). */
    reset() {
      k = 0; dir = 1; next = 0; legT = 0; legD = 0; held = 0; moving = false; boarded = false; finished = false;
      s = 0; clock = 0; dipY = 0; dipV = 0; prevRiders = 0; emptyT = EMPTY_S; aboard = false; ride.angle = 0; ride.stop = stopIdx[0]; ride.riders = 0;
      placeSolid(px[0], py[0]);
    },

    /**
     * One fixed tick: count riders, advance the schedule, move the deck (carrying riders).
     * @param {number} dt
     */
    update(dt) {
      clock += dt;
      // riders before the move (a solid only carries actors standing on it now)
      let r = 0;
      const actors = world.actors;
      for (let i = 0; i < actors.length; i++) if (actors[i].collidable && actors[i].isRiding(solid)) r++;
      // boarding counts after the deck was empty for EMPTY_S (a rider's feet flicker off a bobbing deck for a tick)
      if (r === 0) {
        emptyT += dt;
        if (aboard && emptyT >= EMPTY_S) { aboard = false; emit('leave', {}); }
      } else {
        if (!aboard) { aboard = true; boarded = true; emit('board', { riders: r }); }
        emptyT = 0;
      }
      prevRiders = r; ride.riders = r;

      if (stopS.length > 1 && !finished) {
        if (!moving) {
          held += dt;
          if (held >= wait && (!board || (boarded && r > 0))) depart();
        }
        if (moving) {
          legT += dt;
          const u = legD > 0 ? Math.min(1, legT / legD) : 1;
          const e = ease ? u * u * (3 - 2 * u) : u;
          s = stopS[k] + (stopS[next] - stopS[k]) * e;
          if (u >= 1) arrive();
        }
      }
      // spring dip while loaded
      if (dipPx) {
        const w0 = 2 * Math.PI * 2.2, target = r > 0 ? dipPx : 0;
        dipV += (-w0 * w0 * (dipY - target) - 2 * 0.35 * w0 * dipV) * dt;
        dipY += dipV * dt;
      }
      const bobY = bobA ? bobA * Math.sin((2 * Math.PI * clock) / bobP) : 0;
      ride.angle = rockA ? rockA * Math.sin((2 * Math.PI * clock) / rockP + 1.3) : 0;
      // position along the polyline at arc length s
      let i = 1;
      while (i < n - 1 && cum[i] < s) i++;
      const seg = cum[i] - cum[i - 1];
      const t = n > 1 && seg > 0 ? Math.min(1, Math.max(0, (s - cum[i - 1]) / seg)) : 0;
      const bx = n > 1 ? px[i - 1] + (px[i] - px[i - 1]) * t : px[0];
      const by = n > 1 ? py[i - 1] + (py[i] - py[i - 1]) * t : py[0];
      solid.moveTo(bx, by + bobY + dipY);
      // lip assist: a one-way deck that bobs or dips sits a px or two ABOVE the dock now and then; an actor walking on
      // at that moment would sink through it, so feet within `lip` px under the deck top are set onto it
      if (solid.oneWay && lip > 0) {
        for (let i = 0; i < actors.length; i++) {
          const a = actors[i];
          if (!a.collidable || a.rising || a.passesOneWay()) continue;
          const feet = a.y + a.h;
          if (feet > solid.y && feet <= solid.y + lip && a.x < solid.x + solid.w && a.x + a.w > solid.x && !world.collide(a, a.x, solid.y - a.h)) {
            a.moveYExact(solid.y - feet, null, 0, 0, null);
          }
        }
      }
    },

    /** y of the deck's top at world x, with the draw-only rock (stand a rider's drawing on it). @param {number} x */
    deckY(x) { return solid.y + (x - (solid.x + o.w / 2)) * Math.tan(ride.angle); },

    /** Remove the solid from the world. */
    remove() { world.removeSolid(solid); },
  };

  function depart() {
    let nx = k + dir;
    if (nx >= stopS.length || nx < 0) {
      if (once) { finished = true; return; }
      if (loop) { k = 0; s = 0; nx = 1; }
      else { dir = -dir; nx = k + dir; }
    }
    if (nx < 0 || nx >= stopS.length) { finished = true; return; }
    next = nx; legT = 0; legD = Math.abs(stopS[next] - stopS[k]) / speed; moving = true;
    emit('depart', { stop: stopIdx[k] });
  }

  function arrive() {
    k = next; s = stopS[k]; moving = false; held = 0;
    boarded = false;                                         // a 'board' ride waits for someone to step on again
    if (loop && k === stopS.length - 1) { k = 0; s = 0; }
    ride.stop = stopIdx[k];
    emit('arrive', { stop: ride.stop });
  }

  /** @param {number} x @param {number} y */
  function placeSolid(x, y) {
    solid.x = Math.round(x); solid.y = Math.round(y); solid.rx = 0; solid.ry = 0;
  }

  ride.stop = stopIdx[0];
  return ride;
}
