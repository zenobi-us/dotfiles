// @ts-check
// A small, complete side-view platformer controller on top of mover.js: run / brake / turn, buffered jump with
// coyote time, variable height (release cuts), floaty apex, fast fall, down+jump through one-way platforms,
// ceiling corner correction, ledge pop, ladders ('H' tiles), riding moving solids (world.addSolid, phys/ride.js) —
// and, as feel OPTIONS (off by default): steep climbs (STEP_UP), sliding down steep slopes (SLIDE_ANGLE), wall slide
// (WALL_SLIDE_MAX), wall jump (WALL_JUMP_X) and swimming (SWIM; water tiles or world.addWater boxes). Slopes at any
// angle come from heightfield grounds (heightfield.js, world.addGround). Every number comes from a feel object
// (PLATFORMER_FEEL by default) so a project tunes ONE object and asserts the measured result in tests.
//
//   const world = createMoverWorld(createTilemap(parseGrid(rows)));
//   const hero = createPlatformer(world, 40, 100, { onEvent: (type, e) => events.emit(type, e) });
//   // options on: { feel: { SLIDE_ANGLE: 38, WALL_SLIDE_MAX: 70, WALL_JUMP_X: 170 }, onEvent }
//   // each fixed tick, after input.update():
//   world.update(dt); hero.update(dt, input);
//   // draw from hero.body.x/y (integers) and hero.anim (state, vx, vy, facing, grounded…)
//
// hero.anim is valid from the moment the controller exists (and after place()): x, y are the body's feet, so a figure
// can be placed from it before the first tick (figure.reset(hero.anim.x, hero.anim.y)).
// AT A WALL: a grounded body that is held against something it cannot walk up does not push into it: its vx is 0 and
// anim.state is 'idle' for as long as it stands there (not 'run' on one tick and 'idle' on the next).
// THE WORLD'S ENDS: the camera rests on the world's end, so a body that walked up to the grid's outer wall would
// have its figure cut by the frame. The controller keeps its body feel.END_MARGIN px (4) inside every CLOSED end of
// the world (not where a side exit is open, not with { walls: false }): anim.x rests BODY_W / 2 + END_MARGIN px (8)
// from the end, vx 0 and 'idle' as at any wall, and a figure up to 16 px wide is whole in the frame. A wider figure
// raises END_MARGIN (half its drawn width less half the body's) or insets the walls for every body with
// createTilemap(grid, { inset: px }) (phys/tilemap.js; the larger of the two holds); END_MARGIN 0 lets the body go
// up to the wall. A body placed inside the margin walks out of it freely.
//
// Reads actions 'left' 'right' 'up' 'down' and `jumpAction` (default 'jump') from an Input (core/input.js) or
// anything with the same down/pressed/buffered/consume/axisX/axisY methods (an autopilot: core/input.js
// createVirtualInput). Abilities beyond this (dash, glide, attacks) belong to your game: copy this file and extend it.
// A mode switch (vehicle, water, power-up) swaps numbers in place: Object.assign(hero.feel, {...}); every key is read
// each tick except BODY_W / BODY_H.
// Events emitted through opts.onEvent: 'jump' {x,y}, 'land' {x,y,fall,speed,hard,mat}, 'drop' {}, 'ladder' {on},
// 'walljump' {x,y,dir} (dir = the way it kicks), 'slide' {on}, 'wallslide' {on}, 'water' {on,x,y,speed} (feet enter /
// leave water, with or without SWIM: splash, hurt or respawn on it), 'stroke' {x,y} (a swim stroke).
//
// Rides (lifts, floating decks, carts): phys/ride.js createRide; this file re-exports it and createPilot (phys/pilot.js, an
// autopilot that walks, jumps gaps, climbs ladders and boards rides along a route).

import { PLATFORMER_FEEL } from './mover.js';
import { approach } from '../core/math.js';
export { createRide } from './ride.js';
export { createPilot, lintRoute } from './pilot.js';

/**
 * @typedef {typeof PLATFORMER_FEEL} PlatformerFeel
 *
 * @typedef {Object} PlatformerInput
 * @property {(a: string) => boolean} down
 * @property {(a: string) => boolean} pressed
 * @property {(a: string, s: number) => boolean} buffered
 * @property {(a: string) => void} consume
 * @property {() => number} axisX
 * @property {() => number} axisY
 *
 * @typedef {Object} PlatformerAnim   what a rig reads (never write gameplay from the rig)
 * @property {'idle' | 'run' | 'jump' | 'fall' | 'climb' | 'slide' | 'wall' | 'swim'} state
 * @property {boolean} inWater  feet in water (any depth)
 * @property {number} waterDepth  px from the surface down to the feet (0 dry)
 * @property {number} slope   dy/dx of the ground underfoot (+ = down to the right; 0 in the air)
 * @property {number} x        body centre x (px)
 * @property {number} y        body bottom y (feet, px)
 * @property {number} vx
 * @property {number} vy
 * @property {number} facing   -1 | 1
 * @property {boolean} grounded
 * @property {number} landTick  tick of the last landing (-1 never)
 * @property {number} jumpTick  tick of the last jump (-1 never)
 * @property {number} fall      px fallen in the current/last airborne stretch
 * @property {number} tick
 */

/**
 * @param {import('./mover.js').MoverWorld} world
 * @param {number} x @param {number} y   top-left of the body
 * @param {{ feel?: Partial<PlatformerFeel>, jumpAction?: string, onEvent?: (type: string, payload: any) => void }} [opts]
 */
export function createPlatformer(world, x, y, opts = {}) {
  /** @type {PlatformerFeel} */
  const F = { ...PLATFORMER_FEEL, ...(opts.feel ?? {}) };
  const JUMP = opts.jumpAction ?? 'jump';
  const emit = opts.onEvent ?? (() => {});
  const body = world.addActor(x, y, F.BODY_W, F.BODY_H);
  body.heavy = true;

  let coyote = 0, canCut = false, climbing = false, peakY = body.y, wasGrounded = false;
  let sliding = false, walling = false, wallSide = 0, wallTimer = 0, wallLock = 0, lockDir = 0;
  const onHitX = () => { pl.vx = 0; };
  const onHitY = (/** @type {number} */ dir) => { if (dir < 0 || pl.vy > 0) pl.vy = 0; };
  /** Is the next px that way shut to the GROUNDED body: a wall, not a rise it walks up (the mover's own test)? @param {number} dir */
  const shut = (dir) => {
    for (let i = 0; i <= body.stepUp; i++) if (!body.collideAt(body.x + dir, body.y - i)) return false;
    return true;
  };
  /**
   * Whole px the body may still move toward the world's end on side `dir` before END_MARGIN holds it (≤ 0: held).
   * Infinity where that end is open in the body's rows (a side exit, a map without outer walls) or the margin is 0.
   * @param {number} dir -1 | 1
   */
  const endRoom = (dir) => {
    const m = Math.round(F.END_MARGIN), tm = world.tilemap;
    if (!(m > 0)) return Infinity;
    if (dir < 0) return tm.rectSolid(-1, body.y, 1, body.h) ? body.x - m : Infinity;
    return tm.rectSolid(tm.pxW, body.y, 1, body.h) ? tm.pxW - m - body.w - body.x : Infinity;
  };
  /** A sideways move as the world's ends allow it: it stops END_MARGIN px inside a closed end, like at a wall. @param {number} dx */
  const endHeld = (dx) => {
    if (dx === 0) return 0;
    const dir = dx > 0 ? 1 : -1, room = endRoom(dir);
    if (room === Infinity || Math.abs(body.rx + dx) < room + 0.5) return dx;
    pl.vx = 0; body.rx = 0;
    return room > 0 ? dir * room : 0;
  };

  // (x, y: the body's feet from the start, so a figure placed from the record before the first tick stands in the level)
  /** @type {PlatformerAnim} */
  const anim = { state: 'idle', x: body.x + body.w / 2, y: body.y + body.h, vx: 0, vy: 0, facing: 1, grounded: false, landTick: -1, jumpTick: -1, fall: 0, tick: 0, slope: 0,
    inWater: false, waterDepth: 0 };
  let wasWet = false, wetY = NaN, swimming = false, leaping = false;

  const pl = {
    body,
    feel: F,
    vx: 0,
    vy: 0,
    facing: 1,
    anim,
    get grounded() { return body.onGround; },
    get climbing() { return climbing; },
    get sliding() { return sliding; },
    get wallSliding() { return walling; },
    get swimming() { return swimming; },

    /** Teleport (no velocity); the anim record follows at once. @param {number} nx @param {number} ny */
    place(nx, ny) { body.place(nx, ny); pl.vx = 0; pl.vy = 0; peakY = body.y; body.updateContacts(); syncAnim(); },

    /**
     * One fixed tick.
     * @param {number} dt @param {PlatformerInput} input
     */
    update(dt, input) {
      body.stepUp = F.STEP_UP;
      body.updateContacts();
      const grounded = body.onGround && !climbing;
      let ix = input.axisX();
      const iy = input.axisY();
      // steep ground: follow it down; slide when it is steeper than SLIDE_ANGLE
      const slope = grounded ? body.groundSlope : 0;
      body.stepDown = Math.max(F.STEP_UP, Math.ceil(Math.abs(slope)) + 1);
      // (4° of hysteresis: a slide ends below SLIDE_ANGLE - 4, so the reading at a slope's foot does not flicker)
      const slideTan = F.SLIDE_ANGLE > 0 ? Math.tan((F.SLIDE_ANGLE * Math.PI) / 180) : Infinity;
      const slideNow = grounded && Math.abs(slope) >= (sliding ? Math.tan((Math.max(0, F.SLIDE_ANGLE - 4) * Math.PI) / 180) : slideTan);
      if (slideNow !== sliding) { sliding = slideNow; emit('slide', { on: sliding }); }
      // walls (only when a wall option is on): which side is within reach, with a short grace after leaving it
      const wallOpt = F.WALL_JUMP_X > 0 || F.WALL_SLIDE_MAX > 0;
      const wallDir = wallOpt && !grounded && !climbing ? (body.wallAt(1, F.WALL_REACH) ? 1 : body.wallAt(-1, F.WALL_REACH) ? -1 : 0) : 0;
      if (wallDir) { wallSide = wallDir; wallTimer = F.WALL_COYOTE; } else if (wallTimer > 0) wallTimer = Math.max(0, wallTimer - dt);
      if (wallLock > 0) { wallLock = Math.max(0, wallLock - dt); if (ix === lockDir) ix = 0; }
      if (grounded) coyote = F.COYOTE_TIME;
      else if (coyote > 0) coyote = Math.max(0, coyote - dt);

      // ---- ladders -------------------------------------------------------------------------------
      const ladderBelow = body.ladderBelowX === body.ladderBelowX;
      const grab = (iy < 0 && body.onLadder) || (iy > 0 && (ladderBelow || (body.onLadder && !body.onGround)));
      if (!climbing && grab) {
        climbing = true; pl.vx = 0; pl.vy = 0; body.climbing = true; emit('ladder', { on: true });
        body.updateContacts();          // grabbed from the top: the ladder's top no longer holds the feet
      }
      if (climbing) {
        const lx = body.onLadder ? body.ladderX : body.ladderBelowX;
        // down held on the ground ends the climb at the FOOT (no ladder under the feet). At the HEAD a floor edge may
        // sit under a corner of the body while the ladder is under its centre: the snap below slides it onto the
        // centre line first, and only a body that is centred and still held (too wide for the opening) lets go
        const below = body.ladderBelowX === body.ladderBelowX;
        if (lx !== lx || input.buffered(JUMP, F.INPUT_BUFFER) || (body.onGround && iy > 0 && (!below || (!body.onLadder && Math.abs(lx - (body.x + body.w / 2)) < 1)))) {
          climbing = false; body.climbing = false; emit('ladder', { on: false });
          if (input.buffered(JUMP, F.INPUT_BUFFER) && lx === lx) { input.consume(JUMP); jump(); }
        } else {
          const cx = body.x + body.w / 2;
          body.moveX(approach(0, lx - cx, F.LADDER_SNAP * dt), onHitX);
          pl.vy = iy < 0 ? -F.LADDER_UP : iy > 0 ? F.LADDER_DOWN : 0;
          body.moveY(pl.vy * dt, onHitY);
          body.updateContacts();
          if (!body.onLadder && iy < 0) { climbing = false; body.climbing = false; pl.vy = 0; emit('ladder', { on: false }); }
          finish(dt, true);
          return;
        }
      }

      // ---- water: events always; swimming when SWIM is on and the water is deep enough ------------------
      const wet = body.inWater;
      if (wet !== wasWet) {
        if (wet) wetY = body.waterSurface;
        emit('water', { on: wet, x: body.x + body.w / 2, y: wetY, speed: Math.abs(pl.vy) });
        wasWet = wet;
      }
      if (!wet || pl.vy >= 0) leaping = false;                // a jump out of the water flies until it falls again
      if (F.SWIM > 0 && wet && body.waterDepth >= F.SWIM_DEPTH && !leaping) {
        swim(dt, ix, iy, input);
        return;
      }
      swimming = false;

      // ---- horizontal ------------------------------------------------------------------------------
      const k = grounded ? 1 : F.AIR_MULT;
      const svx = pl.vx > 0 ? 1 : pl.vx < 0 ? -1 : 0;
      if (sliding) {                                                     // downhill only, input cannot hold it
        const down = slope > 0 ? 1 : -1;
        pl.vx = approach(pl.vx, down * F.SLIDE_MAX, F.SLIDE_ACCEL * dt);
        pl.facing = down;
      } else {
        if (Math.abs(pl.vx) > F.RUN_MAX && (ix === svx || (ix === 0 && !grounded))) pl.vx = approach(pl.vx, svx * F.RUN_MAX, F.RUN_REDUCE * k * dt);
        else if (ix === 0) pl.vx = approach(pl.vx, 0, F.RUN_DECEL * k * dt);
        else if (svx !== 0 && svx !== ix) pl.vx = approach(pl.vx, ix * F.RUN_MAX, (grounded ? F.RUN_TURN : F.RUN_ACCEL * k) * dt);
        else pl.vx = approach(pl.vx, ix * F.RUN_MAX, F.RUN_ACCEL * k * dt);
        if (ix !== 0) pl.facing = ix;
        // held against a wall on the ground: no speed builds up in it. (Without this the speed grows for the ticks a
        // sub-px move takes to add up to a whole px, is zeroed by the hit and grows again: vx and the state flicker.)
        if (grounded && pl.vx !== 0 && (shut(pl.vx > 0 ? 1 : -1) || endRoom(pl.vx > 0 ? 1 : -1) <= 0)) { pl.vx = 0; body.rx = 0; }
        // with sliding on, a climbable rise steeper than SLIDE_ANGLE is a wall: stand flush at its foot (a rise the
        // mover cannot climb anyway, a real wall, is left to the mover)
        if (grounded && slideTan < Infinity && pl.vx !== 0) {
          const dir = pl.vx > 0 ? 1 : -1;
          if (body.collideAt(body.x + dir, body.y)) {
            let lift = 0;
            while (lift <= 4 * F.STEP_UP && body.collideAt(body.x + dir * 4, body.y - lift)) lift++;
            if (lift <= 4 * F.STEP_UP && lift / 4 >= slideTan) pl.vx = 0;
          }
        }
      }

      // ---- jump (before gravity, so the jump tick already includes one step of gravity) -------------
      if (input.buffered(JUMP, F.INPUT_BUFFER)) {
        if (grounded && iy > 0 && body.onOneWay) {
          input.consume(JUMP);
          body.dropTimer = F.ONEWAY_DROP_TIME;
          coyote = 0;
          emit('drop', {});
        } else if (grounded || coyote > 0) {
          input.consume(JUMP);
          jump();
        } else if (F.WALL_JUMP_X > 0 && wallTimer > 0) {
          input.consume(JUMP);
          wallJump(-wallSide);
        }
      }
      const held = input.down(JUMP);
      if (canCut) {
        if (pl.vy >= 0) canCut = false;
        else if (!held) { pl.vy *= F.JUMP_CUT_MULT; canCut = false; }
      }

      // ---- vertical --------------------------------------------------------------------------------
      if (!grounded || pl.vy < 0 || body.dropTimer > 0) {
        let g = F.GRAVITY;
        if (held && Math.abs(pl.vy) < F.HALF_GRAV_THRESHOLD) g *= 0.5;      // apex hang
        pl.vy = approach(pl.vy, iy > 0 ? F.FAST_FALL_MAX : F.MAX_FALL, g * dt);
      } else if (pl.vy > 0) pl.vy = 0;
      // wall slide: falling while pressing into a wall
      const wallNow = F.WALL_SLIDE_MAX > 0 && !grounded && wallDir !== 0 && ix === wallDir && pl.vy > 0;
      if (wallNow && pl.vy > F.WALL_SLIDE_MAX) pl.vy = F.WALL_SLIDE_MAX;
      if (wallNow !== walling) { walling = wallNow; emit('wallslide', { on: walling }); }

      body.rising = pl.vy < 0;
      body.stickDown = pl.vy >= 0;
      body.moveX(endHeld(pl.vx * dt), onHitX, grounded ? 0 : F.LEDGE_POP, 0);
      body.moveY(pl.vy * dt, onHitY, pl.vy < 0 ? F.CORNER_CORRECTION : 0, pl.vx > 20 ? 1 : pl.vx < -20 ? -1 : 0);
      body.updateContacts();
      finish(dt, false);
    },
  };

  /** One swimming tick. @param {number} dt @param {number} ix @param {number} iy @param {PlatformerInput} input */
  function swim(dt, ix, iy, input) {
    if (!swimming) { swimming = true; canCut = false; }
    const acc = (ix !== 0 ? F.RUN_ACCEL : F.RUN_DECEL) * F.SWIM_DRAG;
    pl.vx = approach(pl.vx, ix * F.SWIM_RUN_MAX, acc * dt);
    if (ix !== 0) pl.facing = ix;
    const depth = body.waterDepth, float = F.BODY_H * F.SWIM_FLOAT;
    // no input: settle at the float line; up / down rise and sink
    const target = iy > 0 ? F.SWIM_SINK : iy < 0 ? -F.SWIM_RISE : Math.max(-F.SWIM_RISE, Math.min(F.SWIM_SINK, (float - depth) * 4));
    pl.vy = approach(pl.vy, target, F.SWIM_ACCEL * dt);
    if (input.buffered(JUMP, F.INPUT_BUFFER)) {
      input.consume(JUMP);
      if (depth <= float + 4) { jump(); pl.vy = -F.SWIM_JUMP; leaping = true; swimming = false; }
      else { pl.vy = -F.SWIM_STROKE; emit('stroke', { x: body.x + body.w / 2, y: body.y }); }
    }
    body.rising = pl.vy < 0;
    body.stickDown = false;
    body.moveX(endHeld(pl.vx * dt), onHitX, 0, 0);
    body.moveY(pl.vy * dt, onHitY, 0, 0);
    body.updateContacts();
    finish(dt, false);
  }

  function jump() {
    pl.vy = -F.JUMP_SPEED;
    // jumping off a moving solid keeps its speed (a lift rising adds to the jump; a moving deck's drift carries on)
    if (body.liftTimer > 0) { pl.vx += body.liftVx; if (body.liftVy < 0) pl.vy += body.liftVy; }
    canCut = true;
    coyote = 0;
    body.rising = true;
    anim.jumpTick = anim.tick;
    emit('jump', { x: body.x + body.w / 2, y: body.y + body.h });
  }

  /** Kick off a wall: dir = the way it kicks (away from the wall). @param {number} dir */
  function wallJump(dir) {
    pl.vx = dir * F.WALL_JUMP_X;
    pl.vy = -F.WALL_JUMP_Y;
    pl.facing = dir;
    canCut = true; coyote = 0; wallTimer = 0;
    wallLock = F.WALL_JUMP_LOCK; lockDir = -dir;
    body.rising = true;
    anim.jumpTick = anim.tick;
    emit('walljump', { x: body.x + body.w / 2, y: body.y + body.h, dir });
  }

  /** @param {number} dt @param {boolean} onLadder */
  function finish(dt, onLadder) {
    const g = body.onGround && !onLadder;
    if (!g && (wasGrounded || onLadder)) peakY = body.y;
    if (!g && body.y < peakY) peakY = body.y;
    if (g && !wasGrounded && !onLadder) {
      const fall = body.y - peakY;
      const speed = Math.max(0, pl.vy);
      if (pl.vy > 0) pl.vy = 0;
      anim.landTick = anim.tick;
      anim.fall = fall;
      emit('land', { x: body.x + body.w / 2, y: body.y + body.h, fall, speed, hard: fall >= F.HARD_LANDING_PX, mat: body.groundMat });
    }
    if (g) peakY = body.y;
    else anim.fall = Math.max(0, body.y - peakY);
    wasGrounded = g;
    anim.tick++;
    anim.x = body.x + body.w / 2; anim.y = body.y + body.h;
    anim.vx = pl.vx; anim.vy = pl.vy; anim.facing = pl.facing; anim.grounded = g;
    anim.slope = g ? body.groundSlope : 0;
    anim.inWater = body.inWater; anim.waterDepth = body.waterDepth;
    anim.state = onLadder ? 'climb' : swimming ? 'swim' : g ? (sliding ? 'slide' : Math.abs(pl.vx) > 8 ? 'run' : 'idle') : walling ? 'wall' : pl.vy < 0 ? 'jump' : 'fall';
    void dt;
  }

  /** the record's place and contact, from the body as it stands (construction, place()) */
  function syncAnim() {
    anim.x = body.x + body.w / 2; anim.y = body.y + body.h;
    anim.vx = pl.vx; anim.vy = pl.vy; anim.facing = pl.facing; anim.grounded = body.onGround;
    anim.slope = body.onGround ? body.groundSlope : 0;
    anim.inWater = body.inWater; anim.waterDepth = body.waterDepth;
  }

  body.updateContacts();
  wasGrounded = body.onGround;
  syncAnim();
  return pl;
}
