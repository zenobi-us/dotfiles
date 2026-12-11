// @ts-check
// An autopilot for createPlatformer: it follows a ROUTE of steps and presses the buttons a player would — walk to a
// point (jumping gaps and walls on the way), climb a ladder, board a ride and wait for its stop, wait, jump, or run your
// own rule. Use it for any recorded run (?demo=1) instead of hand-writing input scripts.
//
//   const pilot = createPilot(hero, [
//     { to: 300 },                              // walk right to x 300 (gaps and low walls are jumped)
//     { climb: 'up', x: 412 },                  // walk to the ladder at x 412 (its centre line; the pilot takes the
//                                               // ladder within a tile of that x), climb to its top; 'down' climbs
//                                               // to its foot or to the platform it ends on
//     { to: 520 },
//     { ride: deck, until: 1 },                 // wait for the deck at its stop, step on, ride to stop 1
//     { to: 900 }, { wait: 0.6 },               // a beat: a pause (a bare { jump } is a standing hop: ROUTE LINT below)
//     { run: (p, hero) => hero.anim.x > 1200 }, // your own rule: return true when the step is done
//   ], { onEvent: (type, e) => console.log(type, e) });
//   // each fixed tick, BEFORE hero.update:  pilot.update(dt); hero.update(dt, app.param('demo', false) ? pilot.input : app.input);
//
// It reads only what the physics reads (the body's contacts, the mover world, the ride's state), so the same level
// and route give the same run every time: record it with record.mjs --extra demo=1 --mode step. pilot.stuck turns
// true (and 'stuck' fires) when a walk step makes no progress for `stuckAfter` seconds: print it with node-run --trace.
//
// ROUTE LINT. A `{ jump }` step is a STANDING jump: the hero hops on the spot. In a recording that reads as a bug.
// A jump must go somewhere: `{ to }` across a gap or a wall (the pilot jumps those itself), or a running jump
// `{ jump: 14, to: 420 }` (press jump now and hold toward x until it lands; `dir: 1 | -1` holds a side with no target).
//   lintRoute(route)   before the run: every jump step with no horizontal travel
//   pilot.lint()       after (or during) the run, from what happened: every jump the pilot made is logged (take-off
//                      and landing x / y, whether it crossed a gap or an obstacle); a jump that lands where it left, or
//                      a step jump over flat, empty ground, is an issue
//   pilot.report()     plain data for scripts: { index, done, stuck, jumps, issues }. Return it from the scene's
//                      `inspect` (`inspect: () => ({ pilot: pilot.report() })`) and read __px.state().pilot.issues

import { createVirtualInput } from '../core/input.js';

/**
 * @typedef {{ to: number, tol?: number }
 *   | { climb: 'up' | 'down', x?: number, to?: number }
 *   | { ride: { solid: import('./mover.js').Solid, moving: boolean, stop: number }, until?: number }
 *   | { wait: number }
 *   | { jump: number | true, to?: number, dir?: number }
 *   | { run: (pilot: Pilot, hero: any, dt: number) => boolean }} PilotStep
 *
 * @typedef {ReturnType<typeof createPilot>} Pilot
 *
 * @typedef {{ kind: 'standing-jump' | 'jump-over-nothing' | 'no-ladder', index: number, x: number, tick: number, text: string }} RouteIssue
 *   index: the route step (−1 for a jump the pilot made on its own) · tick: −1 for an issue found before the run
 * @typedef {{ tick: number, step: number, x0: number, y0: number, x1: number, y1: number, travel: number, gap: boolean,
 *   obstacle: boolean, cause: 'step' | 'gap' | 'wall' | 'blocked' | 'stuck' | 'swim' | 'ladder', landed: boolean }} PilotJump
 */

const CAUSES = /** @type {const} */ (['step', 'gap', 'wall', 'blocked', 'stuck', 'swim', 'ladder']);
const C_STEP = 0, C_GAP = 1, C_WALL = 2, C_BLOCKED = 3, C_STUCK = 4, C_SWIM = 5, C_LADDER = 6;
const JROW = 8;   // tick, step, x0, y0, x1, y1, flags (1 gap, 2 obstacle, 4 landed), cause

/**
 * Lint a route before it runs: a `{ jump }` step with no `to` and no `dir` is a standing hop (no horizontal travel).
 * @param {ReadonlyArray<PilotStep>} route
 * @returns {RouteIssue[]}
 */
export function lintRoute(route) {
  /** @type {RouteIssue[]} */ const out = [];
  let x = NaN;
  for (let i = 0; i < route.length; i++) {
    const st = /** @type {any} */ (route[i]);
    if ('jump' in st) {
      const still = st.to === undefined ? !st.dir : x === x && Math.abs(st.to - x) < 8;
      if (still) out.push({ kind: 'standing-jump', index: i, x, tick: -1,
        text: `step ${i}: { jump } has no horizontal travel${x === x ? ` (at x ${Math.round(x)})` : ''}: a standing hop. Walk { to } across a gap or a wall (the pilot jumps those itself) or make it a running jump { jump, to }` });
      if (st.to !== undefined) x = st.to;
    } else if ('to' in st) x = st.to;
    else if ('climb' in st) { if (st.x !== undefined) x = st.x; }
    else if ('ride' in st || 'run' in st) x = NaN;
  }
  return out;
}

/**
 * @param {any} hero  a createPlatformer controller (reads hero.body, hero.vy, hero.climbing, hero.swimming, hero.feel)
 * @param {ReadonlyArray<PilotStep>} route
 * @param {{ actions?: string[], probe?: number, gapDepth?: number, stuckAfter?: number,
 *   minTravel?: number, jumpLog?: number, onEvent?: (type: string, e: any) => void }} [o]
 *   probe: px ahead it looks for gaps and walls (default 14) · gapDepth: a drop deeper than this is a gap to jump
 *   (default 20; these, `minTravel` and a walk step's `tol` (3) are for a 16 px tall body and scale with hero.body.h) · actions: extra virtual-input actions your own `run` rules press · minTravel: px a jump must travel
 *   sideways (or 4 px up / down) not to count as a standing hop in lint() (default 8) · jumpLog: jumps kept (default 64)
 */
export function createPilot(hero, route, o = {}) {
  const input = createVirtualInput(['left', 'right', 'up', 'down', 'jump', ...(o.actions ?? [])]);
  const emit = o.onEvent ?? (() => {});
  const body = hero.body, world = body.world, tm = world.tilemap;
  // the pilot's own lengths are those of a 16 px tall body and follow the body it flies (a hero built with scaleFeel
  // at another frame size gets a pilot that looks as far ahead in its own terms)
  const HK = body.h > 0 ? body.h / 16 : 1;
  const probe = o.probe ?? 14 * HK, gapDepth = o.gapDepth ?? 20 * HK, stuckTicks = Math.round((o.stuckAfter ?? 3) * 60);
  const TOL = Math.max(2, 3 * HK), WALL = Math.max(1, Math.round(3 * HK));

  /** climb steps that found no ladder (filled only when one fails) @type {RouteIssue[]} */
  const missed = [];
  let phaseAt = 0, letGo = -1000;
  let index = 0, ticks = 0, phase = 0, best = Infinity, sinceBest = 0, jumpHold = 0, wantJump = false, lastStuckTry = 0, blocked = 0, lastX = NaN;
  // the jump log (typed rows, no allocation while it runs)
  const minTravel = o.minTravel ?? 8 * HK, JCAP = Math.max(1, o.jumpLog ?? 64);
  const JL = new Float32Array(JCAP * JROW), JS = new Float64Array(2);       // JS: last grounded centre x, feet y
  const JI = new Int32Array(8);                                             // count, open row (−1), tick, press tick, cause, was grounded, press step, dropped
  const J_N = 0, J_OPEN = 1, J_TICK = 2, J_PRESS = 3, J_CAUSE = 4, J_WAS = 5, J_STEP = 6, J_DROP = 7;
  JI[J_OPEN] = -1; JI[J_PRESS] = -1000; JI[J_WAS] = 1;

  const pilot = {
    input,
    route,
    /** index of the current step (route.length when done) */
    get index() { return index; },
    get step() { return index < route.length ? route[index] : null; },
    get done() { return index >= route.length; },
    /** a walk step made no progress for stuckAfter seconds */
    stuck: false,
    /** ticks spent on the current step */
    get ticks() { return ticks; },
    reset() {
      index = 0; ticks = 0; phase = 0; best = Infinity; sinceBest = 0; jumpHold = 0; wantJump = false; lastStuckTry = 0; blocked = 0; lastX = NaN;
      pilot.stuck = false; input.reset(); missed.length = 0; phaseAt = 0; letGo = -1000;
      JI.fill(0); JI[J_OPEN] = -1; JI[J_PRESS] = -1000; JI[J_WAS] = 1;
    },
    /** jumps logged so far (the last one may still be in the air) */
    get jumpCount() { return JI[J_N]; },
    /**
     * Jump i of the log as plain data (allocates: for scripts and tests, not per tick). @param {number} i
     * @returns {PilotJump}
     */
    jump(i) {
      const r = i * JROW, f = JL[r + 6];
      return { tick: JL[r], step: JL[r + 1], x0: JL[r + 2], y0: JL[r + 3], x1: JL[r + 4], y1: JL[r + 5], travel: Math.abs(JL[r + 4] - JL[r + 2]),
        gap: (f & 1) !== 0, obstacle: (f & 2) !== 0, landed: (f & 4) !== 0, cause: CAUSES[JL[r + 7]] };
    },
    /**
     * The route's issues: lintRoute (before the run) and, for every jump that has landed, what it did: no travel
     * (a standing hop), or a step jump over flat, empty ground. A jump step that did travel clears its static issue.
     * @returns {RouteIssue[]}
     */
    lint() {
      /** @type {RouteIssue[]} */ const out = [];
      const ran = new Set();
      for (let i = 0; i < JI[J_N]; i++) {
        const j = pilot.jump(i);
        if (!j.landed) continue;
        if (j.cause === 'step') ran.add(j.step);
        const flat = Math.abs(j.y1 - j.y0) < 4;
        if (j.travel < minTravel && flat) out.push({ kind: 'standing-jump', index: j.cause === 'step' ? j.step : -1, x: j.x0, tick: j.tick,
          text: `${j.cause === 'step' ? `step ${j.step}` : `a ${j.cause} jump`}: the jump at x ${Math.round(j.x0)} (tick ${j.tick}) lands at x ${Math.round(j.x1)}: ${Math.round(j.travel)} px of travel, a standing hop. Walk { to } across a gap or a wall, or make it a running jump { jump, to }` });
        else if (j.cause === 'step' && flat && !j.gap && !j.obstacle) out.push({ kind: 'jump-over-nothing', index: j.step, x: j.x0, tick: j.tick,
          text: `step ${j.step}: the jump from x ${Math.round(j.x0)} to x ${Math.round(j.x1)} (tick ${j.tick}) crosses no gap and no obstacle: put a gap, a crate or a ledge under it, or drop the step` });
      }
      for (const is of lintRoute(route)) if (!ran.has(is.index)) out.push(is);
      for (const is of missed) out.push(is);
      return out;
    },
    /** Plain data for scripts (a scene's `inspect`): where the route is, every jump, the lint issues. */
    report() {
      const jumps = [];
      for (let i = 0; i < JI[J_N]; i++) jumps.push(pilot.jump(i));
      return { index, done: index >= route.length, stuck: pilot.stuck, steps: route.length, jumps, dropped: JI[J_DROP], issues: pilot.lint() };
    },
    /** One fixed tick: decide, then sample the virtual input once. @param {number} dt */
    update(dt) {
      logJumps();
      input.releaseAll();
      wantJump = false;
      if (index < route.length) {
        const st = route[index];
        if (runStep(st, dt)) next();
        else ticks++;
      }
      // a jump is held while rising (full height) and released on the way down; a new press needs a released tick
      if (jumpHold > 0) { jumpHold--; input.hold('jump'); if (wantJump) { JI[J_PRESS] = JI[J_TICK]; JI[J_STEP] = index; } }
      else if (wantJump) {
        if (input.down('jump')) { /* release this tick, press on the next */ }
        else { input.hold('jump'); jumpHold = 0; JI[J_PRESS] = JI[J_TICK]; JI[J_STEP] = index; }
      } else if (input.down('jump') && hero.vy < 0 && !hero.grounded && !hero.swimming) input.hold('jump');
      input.update();
    },
  };

  function next() {
    index++; ticks = 0; phase = 0; phaseAt = 0; letGo = -1000; best = Infinity; sinceBest = 0; blocked = 0; pilot.stuck = false;
    emit(index >= route.length ? 'done' : 'step', { index });
  }

  /** feet y, centre x */
  const cx = () => body.x + body.w / 2;
  const feet = () => body.y + body.h;

  /** The jump log, read from the hero as the last hero.update left it: open a row on a take-off that follows a press,
   *  note gaps and obstacles passed under it, close the row on touchdown. */
  function logJumps() {
    const tick = JI[J_TICK]++;
    const down = hero.grounded || hero.swimming || hero.climbing;
    const x = cx(), fy = feet();
    if (JI[J_OPEN] >= 0) {
      const r = JI[J_OPEN] * JROW, y0 = JL[r + 3];
      if (down) { JL[r + 4] = x; JL[r + 5] = fy; JL[r + 6] |= 4; JI[J_OPEN] = -1; }
      else {
        JL[r + 4] = x; JL[r + 5] = fy;
        if (!groundWithin(x, y0, gapDepth)) JL[r + 6] |= 1;                 // nothing to stand on under it: a gap
        if (world.collideRect(x - 1, y0 - 4, 2, 3, null)) JL[r + 6] |= 2;   // something solid above the launch floor: an obstacle
      }
    } else if (JI[J_WAS] && !down && hero.vy < 0 && tick - JI[J_PRESS] <= 12) {
      if (JI[J_N] < JCAP) {
        const r = JI[J_N] * JROW;
        JL[r] = tick; JL[r + 1] = JI[J_STEP]; JL[r + 2] = JS[0]; JL[r + 3] = JS[1]; JL[r + 4] = x; JL[r + 5] = fy;
        JL[r + 6] = JI[J_CAUSE] === C_WALL || JI[J_CAUSE] === C_BLOCKED ? 2 : 0; JL[r + 7] = JI[J_CAUSE];
        JI[J_OPEN] = JI[J_N]++;
      } else JI[J_DROP]++;
    }
    if (down) { JS[0] = x; JS[1] = fy; }
    JI[J_WAS] = down ? 1 : 0;
  }

  /** Is there something to stand on below (x, feet) within `depth` px? @param {number} x @param {number} fy @param {number} depth */
  function groundWithin(x, fy, depth) {
    for (let d = 0; d <= depth; d++) {
      if (world.collideRect(x - 1, fy + d, 2, 1, null)) return true;
      if (tm.oneWayAt(x - 1, fy + d, 2)) return true;
      const ss = world.solids;
      for (let i = 0; i < ss.length; i++) {
        const s = ss[i];
        if (s.oneWay && s.y === fy + d && x >= s.x && x < s.x + s.w) return true;
      }
    }
    return false;
  }

  /** Centre x of the climbable column nearest x (within a tile of it), at the body (up) or under the feet (down); NaN
   *  when there is none at this height. @param {number} x @param {boolean} up */
  function ladderNear(x, up) {
    const y = up ? body.y : feet(), h = up ? body.h : 1;
    let lx = tm.climbAt(Math.round(x) - 1, y, 2, h);
    if (lx !== lx) {
      const l = tm.climbAt(Math.round(x) - 8, y, 8, h), r = tm.climbAt(Math.round(x), y, 8, h);
      lx = l !== l ? r : r !== r ? l : Math.abs(l - x) <= Math.abs(r - x) ? l : r;
    }
    return lx;
  }

  /** Water under (x, fy)? @param {number} x @param {number} fy */
  function waterBelow(x, fy) {
    if (tm.waterAt(x, fy + 2)) return true;
    const ws = world.waters;
    for (let i = 0; i < ws.length; i++) { const b = ws[i]; if (x >= b.x && x < b.x + b.w && fy + 2 >= b.y && fy + 2 < b.y + b.h) return true; }
    return false;
  }

  /** Walk toward x; jump gaps and walls. Returns true when there. @param {number} x @param {number} tol */
  function walkTo(x, tol) {
    const dx = x - cx(), dist = Math.abs(dx);
    if (dist <= tol && (hero.grounded || hero.swimming || hero.climbing)) return true;
    if (dist <= tol) return false;                           // in the air over the target: let it land
    const dir = dx > 0 ? 1 : -1;
    input.hold(dir > 0 ? 'right' : 'left');
    // still on a ladder (grabbed in passing, or the last step left it there): a held side does nothing on a
    // ladder, so let go with a jump toward the target, as a player would
    if (hero.climbing && ticks - letGo > 30) { wantJump = true; letGo = ticks; JI[J_CAUSE] = C_LADDER; }
    const fy = feet(), ax = cx() + dir * probe;
    const swimOn = hero.feel.SWIM > 0;
    if (hero.grounded && !hero.climbing) {
      const wall = body.wallAt(dir, WALL);
      const gap = dist > probe && !groundWithin(ax, fy, gapDepth) && !(swimOn && waterBelow(ax, fy + gapDepth));
      if (wall || gap) { wantJump = true; JI[J_CAUSE] = wall ? C_WALL : C_GAP; }
    } else if (hero.swimming) {
      // at a bank or anything in the way: jump out at the surface; deep down: stroke up now and then
      if (body.wallAt(dir, WALL)) { wantJump = true; JI[J_CAUSE] = C_SWIM; }
      else if (body.waterDepth > body.h * hero.feel.SWIM_FLOAT + 6 && ticks % 20 === 0) { wantJump = true; JI[J_CAUSE] = C_SWIM; }
    }
    // blocked: holding a direction on the ground without moving (a lip the run cannot step up) -> jump
    if (hero.grounded && !hero.climbing && body.x === lastX) { if (++blocked > 8) { wantJump = true; blocked = 0; JI[J_CAUSE] = C_BLOCKED; } }
    else blocked = 0;
    lastX = body.x;
    // progress watch (stuck: try a jump once a second)
    if (dist < best - 1) { best = dist; sinceBest = 0; }
    else if (++sinceBest > stuckTicks) {
      if (!pilot.stuck) { pilot.stuck = true; emit('stuck', { index, x: cx(), y: fy }); }
      if (ticks - lastStuckTry > 60 && hero.grounded) { wantJump = true; lastStuckTry = ticks; JI[J_CAUSE] = C_STUCK; }
    }
    return false;
  }

  /** @param {PilotStep} st @param {number} dt */
  function runStep(st, dt) {
    if ('jump' in st) {
      // a running jump holds its side from the press to the landing; without `to` / `dir` it is a standing jump
      const d = st.to !== undefined ? (st.to > cx() ? 1 : -1) : st.dir ? (st.dir > 0 ? 1 : -1) : 0;
      if (d !== 0) input.hold(d > 0 ? 'right' : 'left');
      if (ticks === 0) { wantJump = true; jumpHold = st.jump === true ? 0 : Math.max(1, st.jump); JI[J_CAUSE] = C_STEP; }
      return ticks > 0 && (hero.grounded || hero.swimming) && hero.vy >= 0;
    }
    if ('to' in st) return walkTo(st.to, st.tol ?? TOL);
    if ('climb' in st) {
      const up = st.climb === 'up';
      if (phase === 0) {                                     // walk to the ladder first: the ladder itself when one is
        if (st.x === undefined || hero.climbing) { phase = 1; phaseAt = ticks; return false; }   // within a tile of st.x
        const lx = ladderNear(st.x, up);
        if (walkTo(lx === lx ? lx : st.x, 2)) { phase = 1; phaseAt = ticks; }
        return false;
      }
      if (phase === 1) {                                     // grab it (the wait counts from HERE, not from the walk)
        input.hold(up ? 'up' : 'down');
        if (hero.climbing) phase = 2;
        else if (ticks - phaseAt > 90) {                     // no ladder here: say so and give up the step
          const text = `step ${index}: { climb: '${st.climb}' } found no ladder ${up ? 'at the body' : 'under the feet'} at x ${Math.round(cx())}, feet y ${feet()}: give the step the ladder's centre x, and check the ladder's ${up ? 'foot reaches the floor the hero stands on' : 'head is level with the floor the hero stands on'}`;
          missed.push({ kind: 'no-ladder', index, x: cx(), tick: JI[J_TICK], text });
          if (!pilot.stuck) { pilot.stuck = true; emit('stuck', { index, x: cx(), y: feet(), reason: 'no-ladder' }); }
          return true;
        }
        return false;
      }
      input.hold(up ? 'up' : 'down');
      if (st.to !== undefined && (up ? feet() <= st.to : feet() >= st.to)) return true;
      return !hero.climbing && (hero.grounded || hero.swimming);
    }
    if ('ride' in st) {
      const r = st.ride, s = r.solid;
      const onIt = body.isRiding(s);
      if (phase === 0) {                                     // wait until it is stopped within a step of the feet
        const deckDrop = s.y - feet();
        if (onIt) { phase = 1; return false; }
        if (!r.moving && deckDrop >= -2 && deckDrop <= 24) {
          const near = Math.abs(s.x + s.w / 2 - cx()) <= s.w / 2 + 48;
          if (near) walkTo(s.x + s.w / 2, 2);
        }
        return false;
      }
      if (!onIt && (hero.grounded || hero.swimming)) { phase = 0; return false; }   // fell off or stepped off
      const dx = s.x + s.w / 2 - cx();
      if (Math.abs(dx) > s.w / 4) input.hold(dx > 0 ? 'right' : 'left');           // keep to the middle
      if (r.moving) { phase = 2; return false; }
      return phase === 2 && (st.until === undefined || r.stop === st.until);
    }
    if ('wait' in st) return ticks + 1 >= Math.round(st.wait * 60);
    if ('run' in st) return !!st.run(pilot, hero, dt);
    return true;
  }

  return pilot;
}
