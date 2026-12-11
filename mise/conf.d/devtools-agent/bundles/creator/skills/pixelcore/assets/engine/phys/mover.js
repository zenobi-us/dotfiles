// @ts-check
// Kinematic "actors & solids" physics (the classic integer-AABB platformer model).
//
// - An ACTOR is an integer-positioned AABB (x, y = top-left) with float sub-pixel remainders.
//   It moves one pixel at a time, X first then Y, and never overlaps geometry. Moving is the only
//   way it changes position, so tunnelling is impossible at any speed.
// - A SOLID is a moving AABB (lift, moving platform, crusher). Solids are not stopped by anything; when
//   one moves it carries the actors riding it and pushes the actors it runs into. An actor that
//   cannot be pushed any further gets its `squish` callback.
// - Tiles come from tilemap.js. Slopes are pixel solids: a grounded actor blocked by a rise of up to
//   `stepUp` px (default 1 = 45°) steps up it, and an actor walking downhill is kept glued to the surface
//   (up to `stepDown` px per px), so slopes are walked with onGround true on every frame and no bouncing.
// - Heightfield grounds (heightfield.js, world.addGround(hf)) add surfaces at ANY angle; they collide like
//   tiles. `groundSlope` (dy/dx underfoot) reads tile slopes and heightfields alike.
// - One-way tops (tiles, ladder tops, one-way solids) block only downward motion of an actor whose
//   bottom edge is exactly on them; `dropTimer`/`ignoreOneWay` let an actor fall through.
// - An actor ON A LADDER (`climbing`, set by its owner) passes a one-way top only where the ladder goes on
//   below it (the ladder's own top, a platform the ladder crosses, a platform laid across its head). A ladder
//   that ENDS on a one-way platform or over a one-way solid sets the climber down on it.
// - Forgiveness lives in the move calls: moveX can nudge up/down around a lip (ledge pop-up, dash
//   corner correction) and moveY can nudge sideways around a ceiling corner (jump corner correction).
//
// Typical tick:  world.update(dt)  →  solids move (solid.move)  →  each actor: moveX, moveY,
// updateContacts().  phys/platformer.js is a ready controller on top of this (run / jump / coyote / buffer).
//
// Invariant: every move returns early on amount === 0. Rounding half away from zero can leave a −0.5 remainder
// that round-trips to +1, which would otherwise move a body at rest 1 px every tick.

import { TILE } from '../world/grid.js';
import { scaleTable } from '../core/scale.js';
export { createHeightfield, HEIGHTFIELD_NONE } from './heightfield.js';
export { boxesOverlap, boxContains, createTriggers, jumpArc } from './triggers.js';

/** Seconds an actor keeps a solid's velocity after leaving it (jumping off a rising lift keeps the lift's speed). */
export const LIFT_MOMENTUM_TIME = 0.1;

/** Round half away from zero (Math.round is asymmetric for negatives). */
const roundSym = (/** @type {number} */ v) => (v >= 0 ? Math.floor(v + 0.5) : -Math.floor(-v + 0.5));

/**
 * @typedef {(dir: number, actor: Actor) => void} CollideCallback   dir = -1/+1 along the moved axis
 * @typedef {import('./tilemap.js').Tilemap} Tilemap
 */

export class Actor {
  /**
   * @param {MoverWorld} world
   * @param {number} x @param {number} y   top-left, px (rounded to integers)
   * @param {number} w @param {number} h
   */
  constructor(world, x, y, w, h) {
    this.world = world;
    this.x = Math.round(x);
    this.y = Math.round(y);
    this.w = w | 0;
    this.h = h | 0;
    /** sub-pixel remainders, always in (-0.5, 0.5] */
    this.rx = 0;
    this.ry = 0;

    // ---- behaviour switches (set by the owner) ----
    /** pushed/carried by solids */
    this.collidable = true;
    /** pass through one-way tops (climbing a ladder, swimming) */
    this.ignoreOneWay = false;
    /** on a ladder (set by the owner): one-way tops are passed only where the ladder continues under them */
    this.climbing = false;
    /** seconds left of "fall through one-way tops" (drop-through) */
    this.dropTimer = 0;
    /** set by the owner while the actor moves upward: a one-way top it is rising through is not ground */
    this.rising = false;
    /** px this GROUNDED actor may be lifted per px when a horizontal move is blocked (1 = walk up 45° slopes, 2 ≈ 63°;
     *  0 = treat as wall). In the air at most 1 px. */
    this.stepUp = 1;
    /** px a grounded actor follows the ground DOWN per px moved (1 = 45°; more glues it to steeper descents) */
    this.stepDown = 1;
    /** follow the ground downhill instead of launching off slopes */
    this.stickDown = true;
    /** triggers crumbling tiles it stands on */
    this.heavy = false;
    /** half-width in px of the strip down the body centre that must overlap a ladder tile for onLadder /
     *  ladderBelowX: 1 = centre within ±4 px of the ladder's centre line, 3 = within ±6 px */
    this.ladderGrab = 1;
    /** called when a solid pushes this actor into something: (actor, solid) */
    /** @type {((actor: Actor, solid: Solid) => void) | null} */
    this.squish = null;

    // ---- contact flags (refreshed by updateContacts) ----
    this.onGround = false;
    /** standing on a one-way top (drop-through is possible) */
    this.onOneWay = false;
    /** -1 wall touching the left side, +1 the right side, 0 none (if both, the right wins) */
    this.onWall = 0;
    this.wallL = false;
    this.wallR = false;
    this.onCeiling = false;
    /** body centre overlaps a ladder tile */
    this.onLadder = false;
    /** centre x of that ladder (NaN when none) */
    this.ladderX = NaN;
    /** centre x of a ladder whose top is directly under the feet (NaN when none) */
    this.ladderBelowX = NaN;
    /** feet are in water */
    this.inWater = false;
    /** px from the water surface down to the feet (0 when dry) */
    this.waterDepth = 0;
    /** y of the water surface (NaN when dry) */
    this.waterSurface = NaN;
    /** the whole body is under water */
    this.submerged = false;
    /** -1 standing on a '\' slope (rises to the left), +1 on a '/' slope (rises to the right), 0 flat */
    this.onSlope = 0;
    /** dy/dx of the ground underfoot (tile slopes and heightfields; 0 flat or airborne): + = it goes DOWN to the
     *  right. Math.atan(groundSlope) is the angle. */
    this.groundSlope = 0;
    /** TILE kind underfoot (EMPTY in the air) */
    this.groundKind = TILE.EMPTY;
    /** material id underfoot (grid material or the ridden solid's) — pick footstep / landing sounds from this */
    this.groundMat = 0;
    /** the solid this actor stands on, if any */
    /** @type {Solid | null} */
    this.riding = null;
    /** velocity inherited from the solid last ridden (px/s), valid while liftTimer > 0 */
    this.liftVx = 0;
    this.liftVy = 0;
    this.liftTimer = 0;
  }

  /** Teleport (no collision); clears remainders. */
  place(x, y) {
    this.x = Math.round(x);
    this.y = Math.round(y);
    this.rx = 0;
    this.ry = 0;
  }

  get right() { return this.x + this.w; }
  get bottom() { return this.y + this.h; }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  /** True when one-way tops currently do not hold this actor. */
  passesOneWay() { return this.ignoreOneWay || this.dropTimer > 0; }

  /**
   * Does this actor, with its feet on pixel row `feet` at column x, pass a one-way top there? Always when
   * passesOneWay(); while `climbing` only where a climbable tile lies in the row under the feet (the ladder goes on).
   * @param {number} x @param {number} feet
   */
  passesTopAt(x, feet) {
    if (this.ignoreOneWay || this.dropTimer > 0) return true;
    if (!this.climbing) return false;
    const lg = this.ladderGrab, midX = x + (this.w >> 1);
    const lx = this.world.tilemap.climbAt(midX - (lg > 1 ? lg : 1), feet, lg > 1 ? lg * 2 : 2, 1);
    return lx === lx;
  }

  /**
   * Depenetration: if the actor overlaps solid geometry (it was teleported a few px into a slope, a door
   * or sealed exit closed on it, a solid became collidable around it), move it to the nearest free
   * position within `maxDist` px — straight up first (feet inside a floor or slope), then left, right
   * and down at the same distance. Does nothing when the actor is already free.
   * @param {number} [maxDist]
   * @returns {boolean} true when the actor is free afterwards, false when it is still stuck
   */
  depenetrate(maxDist = 8) {
    const world = this.world;
    const x = this.x, y = this.y;
    if (!world.collide(this, x, y)) return true;
    for (let d = 1; d <= maxDist; d++) {
      if (!world.collide(this, x, y - d)) { this.y = y - d; this.ry = 0; return true; }
      if (!world.collide(this, x - d, y)) { this.x = x - d; this.rx = 0; return true; }
      if (!world.collide(this, x + d, y)) { this.x = x + d; this.rx = 0; return true; }
      if (!world.collide(this, x, y + d)) { this.y = y + d; this.ry = 0; return true; }
    }
    return false;
  }

  /** Would the actor overlap solid geometry at (x, y)? */
  collideAt(x, y) { return this.world.collide(this, x, y); }

  /**
   * Move horizontally by a float amount (px). Accumulates the remainder and steps whole pixels.
   * @param {number} amount
   * @param {CollideCallback | null} [onCollide]  called once if the move is blocked
   * @param {number} [nudgeUp]    extra px the actor may pop UP to clear a lip (ledge pop / dash correction)
   * @param {number} [nudgeDown]  px it may duck DOWN to clear a lip (dash correction)
   * @returns {boolean} true if blocked
   */
  moveX(amount, onCollide = null, nudgeUp = 0, nudgeDown = 0) {
    if (amount === 0) return false;        // a remainder of exactly ±0.5 must not turn "no move" into 1 px (see moveY)
    this.rx += amount;
    const n = roundSym(this.rx);
    if (n === 0) return false;
    this.rx -= n;
    return this.moveXExact(n, onCollide, nudgeUp, nudgeDown, null);
  }

  /**
   * Move vertically by a float amount (px).
   * @param {number} amount
   * @param {CollideCallback | null} [onCollide]
   * @param {number} [cornerNudge]  px the actor may slide SIDEWAYS to clear a ceiling corner while rising
   * @param {number} [prefer]       -1/+1: only nudge that way (direction of travel); 0 = either, nearest first
   * @returns {boolean} true if blocked
   */
  moveY(amount, onCollide = null, cornerNudge = 0, prefer = 0) {
    // No move asked, none made. Rounding half away from zero can leave a remainder of exactly -0.5 (a 4.5 px
    // step moves 5), and roundSym(-0.5) is -1, after which the remainder is +0.5 and rounds to +1: without this
    // early return a body that came to rest at that phase would flip 1 px back and forth on every still tick
    // (a climb at 1.5 px per tick ends on that phase at half of all stops).
    if (amount === 0) return false;
    this.ry += amount;
    const n = roundSym(this.ry);
    if (n === 0) return false;
    this.ry -= n;
    return this.moveYExact(n, onCollide, cornerNudge, prefer, null);
  }

  /**
   * @param {number} n  whole px
   * @param {CollideCallback | null} onCollide
   * @param {number} nudgeUp @param {number} nudgeDown
   * @param {Solid | null} pusher  the solid shoving this actor (squish is reported instead of onCollide)
   */
  moveXExact(n, onCollide, nudgeUp, nudgeDown, pusher) {
    const world = this.world;
    const s = n > 0 ? 1 : -1;
    let glue = this.stickDown && this.onGround && !world.carrying;
    while (n !== 0) {
      if (!world.collide(this, this.x + s, this.y)) {
        this.x += s;
        n -= s;
        if (glue && !world.supportAt(this, this.x, this.y)) {
          // ground fell away by up to stepDown px → we are walking downhill: follow it
          let d = 1;
          while (d <= this.stepDown && !world.supportAt(this, this.x, this.y + d)) d++;
          if (d <= this.stepDown) this.y += d;
          else glue = false;                       // a real ledge: let go
        }
        continue;
      }
      // blocked: a rise of up to stepUp px (1 in the air) is a slope (or a lift lip) — walk up it
      const up = this.onGround ? this.stepUp : this.stepUp > 0 ? 1 : 0;
      let climbed = false;
      for (let i = 1; i <= up; i++) {
        if (!world.collide(this, this.x + s, this.y - i)) { this.x += s; this.y -= i; n -= s; climbed = true; break; }
      }
      if (climbed) continue;
      let nudged = false;
      for (let i = 1; i <= nudgeUp; i++) {
        if (!world.collide(this, this.x + s, this.y - i)) { this.x += s; this.y -= i; nudged = true; break; }
      }
      if (!nudged) {
        for (let i = 1; i <= nudgeDown; i++) {
          if (!world.collide(this, this.x + s, this.y + i)) { this.x += s; this.y += i; nudged = true; break; }
        }
      }
      if (nudged) { n -= s; glue = false; continue; }
      this.rx = 0;
      if (pusher) { if (this.squish) this.squish(this, pusher); }
      else if (onCollide) onCollide(s, this);
      return true;
    }
    return false;
  }

  /**
   * @param {number} n  whole px
   * @param {CollideCallback | null} onCollide
   * @param {number} cornerNudge @param {number} prefer
   * @param {Solid | null} pusher
   */
  moveYExact(n, onCollide, cornerNudge, prefer, pusher) {
    const world = this.world;
    const s = n > 0 ? 1 : -1;
    while (n !== 0) {
      const blocked = s > 0 ? world.supportAt(this, this.x, this.y) : world.collide(this, this.x, this.y - 1);
      if (!blocked) {
        this.y += s;
        n -= s;
        continue;
      }
      if (s < 0 && cornerNudge > 0) {
        let nudged = false;
        for (let i = 1; i <= cornerNudge && !nudged; i++) {
          if (prefer >= 0 && !world.collide(this, this.x + i, this.y - 1)) { this.x += i; nudged = true; }
          else if (prefer <= 0 && !world.collide(this, this.x - i, this.y - 1)) { this.x -= i; nudged = true; }
        }
        if (nudged) { this.y -= 1; n += 1; continue; }
      }
      this.ry = 0;
      if (pusher) { if (this.squish) this.squish(this, pusher); }
      else if (onCollide) onCollide(s, this);
      return true;
    }
    return false;
  }

  /**
   * Is there a wall within `dist` px on side `dir` (-1/+1)? Slopes do not count: the probe box is
   * shortened from the bottom so a rising slope ahead is not mistaken for a wall.
   * @param {number} dir @param {number} [dist]
   */
  wallAt(dir, dist = 1) {
    const cut = dist + 1 < this.h - 4 ? dist + 1 : this.h - 4;
    return this.world.collideRect(this.x + dir * dist, this.y, this.w, this.h - cut, null);
  }

  /** Is this actor standing on `solid`? (Override for clingers.) */
  isRiding(solid) {
    if (this.y + this.h !== solid.y) return false;
    if (this.x >= solid.x + solid.w || this.x + this.w <= solid.x) return false;
    return !(solid.oneWay && this.passesTopAt(this.x, solid.y));
  }

  /** Refresh every contact flag from the current position. Call after moving. */
  updateContacts() {
    const world = this.world, tm = world.tilemap;
    const x = this.x, y = this.y, w = this.w, h = this.h;
    const footY = y + h;
    const midX = x + (w >> 1);

    // ground
    let ground = false, oneWay = false;
    /** @type {Solid | null} */
    let riding = null;
    if (world.collide(this, x, y + 1)) {
      ground = true;
      riding = world.solidUnder(this, false);
    } else if (!this.passesTopAt(x, footY) && !this.rising) {
      if (tm.oneWayAt(x, footY, w)) { ground = true; oneWay = true; }
      else {
        riding = world.solidUnder(this, true);
        if (riding) { ground = true; oneWay = true; }
      }
    }
    this.onGround = ground;
    this.onOneWay = oneWay;
    this.riding = riding;

    // what is underfoot (centre first, then the corners)
    let gk = TILE.EMPTY, gm = 0, slope = 0, gslope = 0;
    if (ground) {
      if (tm.kindAtPx(x + w - 1, footY) === TILE.SLOPE_R) slope = 1;
      else if (tm.kindAtPx(x, footY) === TILE.SLOPE_L) slope = -1;
      gslope = -slope;
      const grounds = world.grounds;
      for (let i = 0; i < grounds.length; i++) {
        const g = grounds[i];
        if (g.rectSolid(x, footY, w, 1)) { const sl = g.slopeAt(midX); if (sl === sl) { gslope = sl; break; } }
      }
      if (riding) { gk = TILE.SOLID; gm = riding.material; }
      else {
        let px = midX;
        gk = tm.kindAtPx(px, footY);
        if (!standable(gk, tm, px, footY)) { px = x; gk = tm.kindAtPx(px, footY); }
        if (!standable(gk, tm, px, footY)) { px = x + w - 1; gk = tm.kindAtPx(px, footY); }
        if (!standable(gk, tm, px, footY)) gk = TILE.EMPTY;
        else gm = tm.matAtPx(px, footY);
        if (gk === TILE.EMPTY) {                   // on a heightfield: it reports SOLID and its own material
          const grounds = world.grounds;
          for (let i = 0; i < grounds.length; i++) if (grounds[i].rectSolid(x, footY, w, 1)) { gk = TILE.SOLID; gm = grounds[i].material; break; }
        }
      }
      if (this.heavy) tm.standOn(x, footY, w);
    }
    this.groundKind = gk;
    this.groundMat = gm;
    this.onSlope = slope;
    this.groundSlope = gslope;

    // walls / ceiling
    this.wallR = this.wallAt(1, 1);
    this.wallL = this.wallAt(-1, 1);
    this.onWall = this.wallR ? 1 : this.wallL ? -1 : 0;
    this.onCeiling = world.collide(this, x, y - 1);

    // ladders: a strip down the body centre must overlap the ladder — the 2 px centre strip first (so
    // the nearer of two neighbouring ladders wins), then the wider grab strip (ladderGrab)
    const lg = this.ladderGrab;
    let lx = tm.climbAt(midX - 1, y, 2, h);
    if (lx !== lx && lg > 1) lx = tm.climbAt(midX - lg, y, lg * 2, h);
    this.ladderX = lx;
    this.onLadder = lx === lx;
    let lb = NaN;
    if ((footY & 7) === 0) {
      lb = tm.climbAt(midX - 1, footY, 2, 1);
      if (lb !== lb && lg > 1) lb = tm.climbAt(midX - lg, footY, lg * 2, 1);
    }
    this.ladderBelowX = lb;

    // water (sampled at the feet, on the centre line): water tiles, then water boxes (world.addWater)
    let surf = tm.waterSurfaceY(midX, footY - 1);
    if (surf !== surf) {
      const ws = world.waters;
      for (let i = 0; i < ws.length; i++) {
        const b = ws[i];
        if (midX >= b.x && midX < b.x + b.w && footY - 1 >= b.y && footY - 1 < b.y + b.h) { surf = b.y; break; }
      }
    }
    if (surf === surf) {
      this.inWater = true;
      this.waterSurface = surf;
      this.waterDepth = footY - surf;
      this.submerged = this.waterDepth >= h;
    } else {
      this.inWater = false;
      this.waterSurface = NaN;
      this.waterDepth = 0;
      this.submerged = false;
    }
  }
}

/** @param {number} k @param {Tilemap} tm @param {number} px @param {number} py */
function standable(k, tm, px, py) {
  if (k === TILE.SOLID || k === TILE.CRUMBLE || k === TILE.BREAKABLE || k === TILE.SLOPE_R || k === TILE.SLOPE_L) return true;
  return tm.oneWayTop(px >> 3, py >> 3);
}

export class Solid {
  /**
   * @param {MoverWorld} world
   * @param {number} x @param {number} y @param {number} w @param {number} h
   * @param {{ oneWay?: boolean, material?: number }} [opts]
   */
  constructor(world, x, y, w, h, opts = {}) {
    this.world = world;
    this.x = Math.round(x);
    this.y = Math.round(y);
    this.w = w | 0;
    this.h = h | 0;
    this.rx = 0;
    this.ry = 0;
    /** blocks actors (turned off internally while it moves) */
    this.collidable = true;
    /** only its top edge is solid, and only from above (jump-through lift) */
    this.oneWay = !!opts.oneWay;
    /** material id reported to riders for footsteps (project-defined; 0 = none) */
    this.material = opts.material ?? 0;
    /** velocity of the last move in px/s (0 on ticks without a move) */
    this.vx = 0;
    this.vy = 0;
    this.moved = false;
  }

  /**
   * Move by a float delta (px), carrying riders and pushing whatever is in the way.
   * @param {number} dx @param {number} dy
   */
  move(dx, dy) {
    const world = this.world;
    this.rx += dx;
    this.ry += dy;
    // an axis with no motion asked does not move (a remainder of exactly ±0.5 would otherwise flip the solid
    // 1 px back and forth every tick while it rests on a half-pixel target — same reason as Actor.moveY)
    const mx = dx !== 0 ? roundSym(this.rx) : 0, my = dy !== 0 ? roundSym(this.ry) : 0;
    this.vx = dx / world.dt;
    this.vy = dy / world.dt;
    this.moved = true;
    if (mx === 0 && my === 0) {
      // sub-pixel creep still counts as "riding a moving thing" for lift momentum
      this.tagRiders();
      return;
    }
    const actors = world.actors;
    const riders = world.scratch;
    riders.length = 0;
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.collidable && a.isRiding(this)) riders.push(a);
    }
    this.collidable = false;      // pushed actors must not collide with the thing pushing them
    world.carrying = true;        // ...and carried actors must not glue themselves down into it
    if (mx !== 0) {
      this.rx -= mx;
      this.x += mx;
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (!a.collidable) continue;
        if (!this.oneWay && this.overlaps(a)) {
          a.moveXExact(mx > 0 ? this.x + this.w - a.x : this.x - (a.x + a.w), null, 0, 0, this);
          a.liftVx = this.vx; a.liftTimer = LIFT_MOMENTUM_TIME;
        } else if (riders.indexOf(a) >= 0) {
          a.moveXExact(mx, null, 0, 0, null);
        }
      }
    }
    if (my !== 0) {
      this.ry -= my;
      const oldTop = this.y;
      this.y += my;
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        if (!a.collidable) continue;
        if (!this.oneWay && this.overlaps(a)) {
          a.moveYExact(my > 0 ? this.y + this.h - a.y : this.y - (a.y + a.h), null, 0, 0, this);
        } else if (riders.indexOf(a) >= 0) {
          a.moveYExact(my, null, 0, 0, null);
        } else if (this.oneWay && my < 0 && !a.passesTopAt(a.x, this.y)) {
          // a rising one-way platform scoops up actors whose feet it passes
          const feet = a.y + a.h;
          if (feet > this.y && feet <= oldTop && a.x < this.x + this.w && a.x + a.w > this.x) {
            a.moveYExact(this.y - feet, null, 0, 0, null);
          }
        }
      }
    }
    this.collidable = true;
    world.carrying = false;
    for (let i = 0; i < riders.length; i++) {
      const a = riders[i];
      a.liftVx = this.vx; a.liftVy = this.vy; a.liftTimer = LIFT_MOMENTUM_TIME;
    }
    riders.length = 0;
  }

  /** Move so the top-left reaches (x, y) (float), carrying/pushing as in move(). */
  moveTo(x, y) {
    this.move(x - (this.x + this.rx), y - (this.y + this.ry));
  }

  /** @param {Actor} a */
  overlaps(a) {
    return a.x < this.x + this.w && a.x + a.w > this.x && a.y < this.y + this.h && a.y + a.h > this.y;
  }

  tagRiders() {
    const actors = this.world.actors;
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.collidable && a.isRiding(this)) { a.liftVx = this.vx; a.liftVy = this.vy; a.liftTimer = LIFT_MOMENTUM_TIME; }
    }
  }
}

export class MoverWorld {
  /** @param {Tilemap} tilemap */
  constructor(tilemap) {
    this.tilemap = tilemap;
    /** @type {Actor[]} */
    this.actors = [];
    /** @type {Solid[]} */
    this.solids = [];
    /** heightfield grounds (heightfield.js), checked like tiles @type {import('./heightfield.js').Heightfield[]} */
    this.grounds = [];
    /** water boxes (world.addWater): swimmable or deadly water where there are no water tiles @type {{ x: number, y: number, w: number, h: number }[]} */
    this.waters = [];
    /** fixed step used to convert solid moves to velocities */
    this.dt = 1 / 60;
    /** @type {Actor[]} */
    this.scratch = [];
    /** true while a solid is carrying/pushing actors (internal) */
    this.carrying = false;
    this.occupied = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => this.actorIn(x, y, w, h);
  }

  /**
   * Create and register an actor.
   * @param {number} x @param {number} y @param {number} w @param {number} h
   */
  addActor(x, y, w, h) {
    const a = new Actor(this, x, y, w, h);
    this.actors.push(a);
    return a;
  }

  /** @param {Actor} a */
  removeActor(a) {
    const i = this.actors.indexOf(a);
    if (i >= 0) this.actors.splice(i, 1);
  }

  /**
   * Add a heightfield ground (any-angle slopes, phys/heightfield.js): it collides like tiles from now on.
   * @param {import('./heightfield.js').Heightfield} hf
   */
  addGround(hf) { if (this.grounds.indexOf(hf) < 0) this.grounds.push(hf); return hf; }

  /** @param {import('./heightfield.js').Heightfield} hf */
  removeGround(hf) { const i = this.grounds.indexOf(hf); if (i >= 0) this.grounds.splice(i, 1); }

  /**
   * Add a box of water (world px, top-left; its top edge is the surface): actors in it read inWater / waterDepth /
   * waterSurface / submerged exactly as over water tiles. For levels on heightfield grounds, or a pool that moves.
   * Returns the box: change its y to raise or lower the surface.
   * @param {{ x: number, y: number, w: number, h: number }} box
   */
  addWater(box) { if (this.waters.indexOf(box) < 0) this.waters.push(box); return box; }

  /** @param {{ x: number, y: number, w: number, h: number }} box */
  removeWater(box) { const i = this.waters.indexOf(box); if (i >= 0) this.waters.splice(i, 1); }

  /**
   * Create and register a moving solid.
   * @param {number} x @param {number} y @param {number} w @param {number} h
   * @param {{ oneWay?: boolean, material?: number }} [opts]
   */
  addSolid(x, y, w, h, opts) {
    const s = new Solid(this, x, y, w, h, opts);
    this.solids.push(s);
    return s;
  }

  /** @param {Solid} s */
  removeSolid(s) {
    const i = this.solids.indexOf(s);
    if (i >= 0) this.solids.splice(i, 1);
  }

  /**
   * Would `actor` overlap solid tiles or solids if placed at (x, y)?
   * @param {Actor} actor @param {number} x @param {number} y
   */
  collide(actor, x, y) {
    if (this.tilemap.rectSolid(x, y, actor.w, actor.h)) return true;
    const grounds = this.grounds;
    for (let i = 0; i < grounds.length; i++) if (grounds[i].rectSolid(x, y, actor.w, actor.h)) return true;
    const solids = this.solids;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.collidable && !s.oneWay && x < s.x + s.w && x + actor.w > s.x && y < s.y + s.h && y + actor.h > s.y) return true;
    }
    return false;
  }

  /**
   * Does an arbitrary rect overlap solid tiles or solids?
   * @param {number} x @param {number} y @param {number} w @param {number} h @param {Solid | null} [ignore]
   */
  collideRect(x, y, w, h, ignore = null) {
    if (this.tilemap.rectSolid(x, y, w, h)) return true;
    const grounds = this.grounds;
    for (let i = 0; i < grounds.length; i++) if (grounds[i].rectSolid(x, y, w, h)) return true;
    const solids = this.solids;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s !== ignore && s.collidable && !s.oneWay && x < s.x + s.w && x + w > s.x && y < s.y + s.h && y + h > s.y) return true;
    }
    return false;
  }

  /**
   * Is `actor`, placed at (x, y), held up — by solid geometry directly below or by a one-way top
   * exactly under its feet?
   * @param {Actor} actor @param {number} x @param {number} y
   */
  supportAt(actor, x, y) {
    if (this.collide(actor, x, y + 1)) return true;
    const feet = y + actor.h;
    if (actor.passesTopAt(x, feet)) return false;
    if (this.tilemap.oneWayAt(x, feet, actor.w)) return true;
    const solids = this.solids;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.collidable && s.oneWay && s.y === feet && x < s.x + s.w && x + actor.w > s.x) return true;
    }
    return false;
  }

  /**
   * The solid directly under an actor's feet (null if none).
   * @param {Actor} actor @param {boolean} oneWay  look for one-way solids instead of full ones
   * @returns {Solid | null}
   */
  solidUnder(actor, oneWay) {
    const feet = actor.y + actor.h;
    const solids = this.solids;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.collidable && s.oneWay === oneWay && s.y === feet && actor.x < s.x + s.w && actor.x + actor.w > s.x) return s;
    }
    return null;
  }

  /** Any collidable actor overlapping the rect? (crumble respawn check) */
  actorIn(x, y, w, h) {
    const actors = this.actors;
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.x < x + w && a.x + a.w > x && a.y < y + h && a.y + a.h > y) return true;
    }
    return false;
  }

  /**
   * Per-tick bookkeeping: tile timers (crumble), lift-momentum windows, solid velocities.
   * Call once per tick BEFORE moving solids and actors.
   * @param {number} dt
   */
  update(dt) {
    this.dt = dt;
    this.tilemap.update(dt, this.occupied);
    const actors = this.actors;
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.dropTimer > 0) a.dropTimer = a.dropTimer - dt > 1e-6 ? a.dropTimer - dt : 0;
      if (a.liftTimer > 0) {
        a.liftTimer -= dt;
        if (a.liftTimer <= 1e-6) { a.liftTimer = 0; a.liftVx = 0; a.liftVy = 0; }
      }
    }
    const solids = this.solids;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (!s.moved) { s.vx = 0; s.vy = 0; }
      s.moved = false;
    }
  }
}

/**
 * @param {Tilemap} tilemap
 * @returns {MoverWorld}
 */
export function createMoverWorld(tilemap) {
  return new MoverWorld(tilemap);
}

/**
 * Precision-platformer feel preset (side view, 640×360-class view, 8 px tiles, a body of 8×16 px for a figure
 * ~18 px tall). Units px, px/s, px/s², s; 1 tick = 1/60 s. The comments give the measured result of each number
 * (apex, jump length, tap height): copy the object, change it, and measure the result again with jumpArc(feel)
 * (phys/triggers.js: arc.apex and arc.land; { hold: 1 } = a tap).
 * The numbers are bound to the 8 px TILE and the 8 × 16 body, not to the frame: a game that keeps 8 px tiles at another
 * view size keeps them. A game whose tiles and figure scale with the frame takes scaleFeel(PLATFORMER_FEEL, view)
 * (every px, px/s and px/s² entry × the frame unit, core/scale.js; times and ratios kept).
 * phys/platformer.js reads exactly these keys.
 */
export const PLATFORMER_FEEL = Object.freeze({
  /** Collision box. 1×2 tiles so the body fits 1-tile gaps; the drawn figure can be a few px taller. */
  BODY_W: 8,
  BODY_H: 16,
  /** px the body keeps from a CLOSED end of the world (the grid's outer side wall; not where a side exit is open): the
   *  root rests BODY_W / 2 + this from the world's end, so a figure drawn up to BODY_W + 2 × this wide is never cut
   *  by the frame when the camera rests on that end. A wider figure: raise it, or createTilemap(grid, { inset }).
   *  0 = the body goes up to the wall. */
  END_MARGIN: 4,
  /** Top run speed (15 tiles/s; a 640 px screen in 5.3 s). */
  RUN_MAX: 120,
  /** Ground acceleration toward the held direction: full speed in 6 ticks. */
  RUN_ACCEL: 1200,
  /** Ground braking with no input: stops in ~6 ticks after a ~4 px slide. */
  RUN_DECEL: 1400,
  /** Braking while input opposes velocity (turn-around skid of ~4–5 ticks). */
  RUN_TURN: 1800,
  /** How fast speed ABOVE RUN_MAX bleeds off while still holding forward (carried momentum feels good). */
  RUN_REDUCE: 400,
  /** Multiplier on all horizontal rates while airborne (air control). */
  AIR_MULT: 0.65,
  /** Gravity. */
  GRAVITY: 900,
  /** While |vy| < this and jump is held, gravity is halved: a floaty, steerable apex. */
  HALF_GRAV_THRESHOLD: 40,
  /** Terminal fall speed (a 360 px screen in ~1.4 s). */
  MAX_FALL: 300,
  /** Terminal fall speed while holding down. */
  FAST_FALL_MAX: 400,
  /** Initial jump speed: apex ≈ 43 px (5.4 tiles) after ≈ 0.35 s; a running jump covers ≈ 84 px on flat ground. */
  JUMP_SPEED: 285,
  /** Upward speed × this when jump is released early (once per jump): a 1-tick tap hops ≈ 12 px; height grows
   *  monotonically with hold time up to the full 43 px. */
  JUMP_CUT_MULT: 0.45,
  /** Grace after walking off a ledge during which a jump still counts as a ground jump (6 ticks). */
  COYOTE_TIME: 0.1,
  /** How long a press is remembered before it can be used (6 ticks). Test it tick by tick: a press on the
   *  touchdown tick must still fire. */
  INPUT_BUFFER: 0.1,
  /** px the body slides sideways to slip past a ceiling corner while rising (1–4 px overlap rises, 5 bonks). */
  CORNER_CORRECTION: 4,
  /** px the body is popped up onto a ledge it clips while airborne (the "almost made it" assist). */
  LEDGE_POP: 4,
  /** Seconds one-way platforms are ignored after down + jump. */
  ONEWAY_DROP_TIME: 0.15,
  /** Ladder climb speeds and the snap toward the ladder's centre line. */
  LADDER_UP: 60,
  LADDER_DOWN: 90,
  LADDER_SNAP: 120,
  /** A fall from at least this many px is a hard landing (heavier sound, camera kick). */
  HARD_LANDING_PX: 48,
  // ---- options of phys/platformer.js (read every tick, so a feel swap turns them on and off) -------------------
  /** px a run climbs per px of travel: 1 walks 45° (tile slopes), 2 ≈ 63° (steep heightfield slopes); steeper is a wall. */
  STEP_UP: 1,
  /** Slide: ground steeper than this many degrees makes the body slide downhill and input cannot climb it (0 = off;
   *  try 38). Works on tile slopes (45°) and heightfields (any angle). */
  SLIDE_ANGLE: 0,
  /** Slide acceleration along the slope (px/s²) and its top speed (px/s). */
  SLIDE_ACCEL: 700,
  SLIDE_MAX: 240,
  /** Wall slide: airborne, falling and pressing into a wall, the fall speed is capped at this (0 = off; try 70). */
  WALL_SLIDE_MAX: 0,
  /** Wall jump: jump pressed in the air within WALL_REACH px of a wall kicks away at WALL_JUMP_X / up at WALL_JUMP_Y
   *  (0 = off; try 170 / 270). */
  WALL_JUMP_X: 0,
  WALL_JUMP_Y: 270,
  /** Seconds after a wall jump during which input toward that wall is ignored (no instant re-grab). */
  WALL_JUMP_LOCK: 0.14,
  /** px from a wall that still counts for a wall jump / slide, and seconds of grace after leaving it. */
  WALL_REACH: 2,
  WALL_COYOTE: 0.08,
  /** Swim: 0 = water does not change motion (the controller still emits 'water' {on} and sets anim.inWater, so the game
   *  can splash, hurt or respawn); 1 = swim in water deeper than SWIM_DEPTH px at the feet. */
  SWIM: 0,
  /** px of water at the feet before swimming starts (shallower is wading: normal walking). */
  SWIM_DEPTH: 8,
  /** Where the body floats with no input: feet this share of BODY_H under the surface (.75 = head and shoulders out). */
  SWIM_FLOAT: 0.75,
  /** Swim top speed (px/s) and the share of the run accelerations used in water. */
  SWIM_RUN_MAX: 60,
  SWIM_DRAG: 0.5,
  /** Vertical: how fast vy approaches its target (px/s²), the rise / sink speeds (px/s, up held / down held). */
  SWIM_ACCEL: 500,
  SWIM_RISE: 50,
  SWIM_SINK: 70,
  /** Jump under water = a stroke up at this speed; jump near the surface = a jump out at SWIM_JUMP. */
  SWIM_STROKE: 120,
  SWIM_JUMP: 240,
});

/** the PLATFORMER_FEEL entries that are px, px/s or px/s² (scaleFeel multiplies these; times, ratios, angles and switches stay) */
export const FEEL_LENGTHS = Object.freeze(['BODY_W', 'BODY_H', 'END_MARGIN', 'RUN_MAX', 'RUN_ACCEL', 'RUN_DECEL', 'RUN_TURN', 'RUN_REDUCE', 'GRAVITY',
  'HALF_GRAV_THRESHOLD', 'MAX_FALL', 'FAST_FALL_MAX', 'JUMP_SPEED', 'CORNER_CORRECTION', 'LEDGE_POP', 'LADDER_UP', 'LADDER_DOWN', 'LADDER_SNAP',
  'HARD_LANDING_PX', 'SLIDE_ACCEL', 'SLIDE_MAX', 'WALL_SLIDE_MAX', 'WALL_JUMP_X', 'WALL_JUMP_Y', 'WALL_REACH', 'SWIM_DEPTH', 'SWIM_RUN_MAX',
  'SWIM_ACCEL', 'SWIM_RISE', 'SWIM_SINK', 'SWIM_STROKE', 'SWIM_JUMP']);

/**
 * A feel table for another frame size: every length, speed and acceleration × the frame unit (the body is kept on
 * whole px, at least 2 × 4). `src` names the frame as scaleOf takes it ([w, h], a k, an app, nothing = the ambient
 * frame). Use it when the tiles and the figure scale with the frame; a game on 8 px tiles at any size keeps the table.
 * @template {Record<string, any>} T
 * @param {T} feel @param {any} [src]
 * @returns {T}
 */
export function scaleFeel(feel, src) {
  const out = /** @type {any} */ (scaleTable(feel, FEEL_LENGTHS, src));
  if (typeof out.BODY_W === 'number') out.BODY_W = Math.max(2, Math.round(out.BODY_W));
  if (typeof out.BODY_H === 'number') out.BODY_H = Math.max(4, Math.round(out.BODY_H));
  return out;
}
