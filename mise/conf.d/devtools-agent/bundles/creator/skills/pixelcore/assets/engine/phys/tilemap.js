// @ts-check
// Collision view of a tile grid (world/grid.js parseGrid): tile + pixel queries, slopes, one-way tops,
// ladder / water / hazard overlap, crumbling + breakable tile state, DDA raycasts, ground probes.
//
//   const map = createTilemap(parseGrid(rows));
//   map.rectSolid(x, y, w, h); map.groundBelow(px, py); map.raycast(x0, y0, x1, y1);
//
// Conventions
// - World unit = 1 px, tile = 8 px, +y down. Rect arguments are INTEGER px (x, y = top-left).
// - Outside the grid: left/right are solid walls, ABOVE is a solid ceiling (nothing can stand on
//   top of row 0), below is empty (a pit) — EXCEPT across the span of an exit (grid.exits,
//   side 'left' | 'right' with rows from..to inclusive, side 'up' | 'down' with columns from..to):
//   a passable side / up exit is a gap in that wall / ceiling so an actor can leave through it.
//   Use exitAt(x, y, w, h) each tick to find out when a box has left through an exit.
//   Pass { openExits: false } for a closed box, { walls: false } for no outer walls at all.
// - THE OUTER SIDE WALLS STOP THE BODY, NOT THE FIGURE. A body 8 px wide comes to rest with its centre 4 px from the
//   world's end, and the camera clamps at that same end: a figure drawn wider than its body is cut by the frame
//   there. { inset: px } moves the faces of both side walls that many px INTO the grid (the left wall's face stands
//   at x = inset, the right wall's at pxW − inset; an open side exit stays open through it), so the body stops
//   sooner: inset = half the figure's drawn width − half the body's width, or more. It is a wall for boxes and
//   points (rectSolid, solidAt) and for rays (raycast, lineOfSight); the tile queries (kind, kindAtPx, isSolidTile,
//   groundBelow …) keep answering for the grid's own tiles. Or close each end with solid columns in the grid itself.
// - Exits may be closed: `locked` exits are SEALED while opts.exitOpen(exit) returns false, `oneWay:'in'`
//   exits are arrival-only. Neither is ever returned by exitAt, both are solid (a sealed 'down' exit even
//   closes the pit under its span). The seal state is re-read every update(dt) (or call refreshExits()).
// - Slopes are pixel-exact solids:
//     SLOPE_R  solid where ly >= 7 - lx   (1 px tall at its left column, full height at its right)
//     SLOPE_L  solid where ly >= lx       (full height at its left column, 1 px at its right)
//   so a box walking onto one is lifted 1 px per 1 px travelled and arrives level with the next tile.
// - A one-way top exists at the top edge of every ONEWAY tile, of the top tile of every ladder, and of a ladder
//   tile that crosses a row of ONEWAY tiles (a ONEWAY neighbour left or right).
//   It blocks only a box whose bottom edge is exactly on that edge and moving down (see mover.js).
// - The tilemap owns a private copy of the kind grid: crumbling and breakable tiles change here
//   and `grid.kinds` stays pristine (reset() restores it). Timings are options (defaults below).

import { TILE, TILE_SIZE, isSolidKind } from '../world/grid.js';

export { TILE, TILE_SIZE };

/** Default seconds a crumbling tile shakes after being stood on before it gives way. */
export const CRUMBLE_DELAY = 0.5;
/** Default strikes a BREAKABLE tile takes before it bursts (damageTile counts them). */
export const BREAK_HITS = 3;
/** Default seconds until a crumbled tile grows back (it waits longer while something stands in it). */
export const CRUMBLE_RESPAWN = 3.0;
/** Default depth (px) of the hurting band of a hazard tile, measured from the surface it grows from. */
export const HAZARD_DEPTH = 5;
/** raycast flag: one-way tops block rays that travel downward through them. */
export const RAY_ONEWAY = 1;
/** raycast flag: water tiles block the ray (for things that must stay dry). */
export const RAY_WATER = 2;

const T = TILE_SIZE;
const { EMPTY, SOLID, ONEWAY, LADDER, SLOPE_R, SLOPE_L, HAZARD, WATER, WATER_SURFACE, CRUMBLE, BREAKABLE } = TILE;

/**
 * @typedef {Object} RayHit
 * @property {boolean} hit
 * @property {number} x      hit point (or the ray end when nothing was hit)
 * @property {number} y
 * @property {number} tx     tile that was hit
 * @property {number} ty
 * @property {number} nx     surface normal at the hit (0,0 when the ray started inside a solid)
 * @property {number} ny
 * @property {number} t      0..1 along the segment
 * @property {number} dist   px from the origin
 * @property {number} kind   TILE kind that was hit
 *
 * @typedef {(tx: number, ty: number, kind: number, prevKind: number, reason: 'crumble' | 'respawn' | 'break' | 'crack' | 'shake' | 'reset') => void} TileChange
 *           'crack' = a BREAKABLE tile was struck but still stands (kind === prevKind; read breakStage(tx, ty))
 *
 * @typedef {ReturnType<typeof createTilemap>} Tilemap
 */

/**
 * @typedef {Object} TilemapOptions
 * @property {boolean} [openExits]      default true: exits are gaps in the outer wall / ceiling (false = closed box)
 * @property {boolean} [walls]          default true: the outside is walls + ceiling; false = outside is empty everywhere
 * @property {number} [inset]           px the two outer SIDE walls stand inside the grid (0): the left face at x = inset,
 *                                      the right at pxW − inset, open where a side exit is. Stops a body before the
 *                                      world's end, so a figure wider than its body is not cut by the frame there
 * @property {(exit: Record<string, any>) => boolean} [exitOpen]
 *           asked for every exit with a `locked` field — false = sealed. Without it locked exits count as open.
 * @property {number} [crumbleDelay]    s, default CRUMBLE_DELAY
 * @property {number} [crumbleRespawn]  s, default CRUMBLE_RESPAWN
 * @property {number} [breakHits]       default BREAK_HITS
 * @property {number} [hazardDepth]     px, default HAZARD_DEPTH
 */

/**
 * @param {{ w: number, h: number, pxW: number, pxH: number, kinds: Uint8Array, mats: Uint8Array, exits?: Array<Record<string, any>> }} room
 *        a Grid from world/grid.js parseGrid (any object with these fields works)
 * @param {TilemapOptions} [opts]
 */
export function createTilemap(room, opts = {}) {
  const w = room.w, h = room.h;
  const kinds = room.kinds.slice();
  const mats = room.mats;
  const CRUMBLE_T = opts.crumbleDelay ?? CRUMBLE_DELAY;
  const RESPAWN_T = opts.crumbleRespawn ?? CRUMBLE_RESPAWN;
  const HITS = Math.max(1, opts.breakHits ?? BREAK_HITS);
  const HZ = Math.max(1, Math.min(8, opts.hazardDepth ?? HAZARD_DEPTH));
  const WALLS = opts.walls !== false;
  // the faces of the outer side walls (px): the grid's own ends, or `inset` px inside them
  const INSET = WALLS ? Math.max(0, Math.min(Math.floor((room.pxW - 1) / 2), Math.round(opts.inset ?? 0))) : 0;
  const WALL_L = INSET, WALL_R = room.pxW - INSET;
  /** @type {Array<Record<string, any>>} */
  const exits = room.exits || [];
  const exitOpenFn = typeof opts.exitOpen === 'function' ? opts.exitOpen : null;
  // rows where the outer wall is open (side exits), columns where the ceiling is open (up exits)
  // and columns where the pit below the room is closed (sealed down exits)
  const openL = new Uint8Array(h), openR = new Uint8Array(h), openTop = new Uint8Array(w), shutBottom = new Uint8Array(w);
  let exitStamp = -1;          // checksum of the seal states the arrays were built from

  /** Is this exit sealed right now (locked and its flag not set)? @param {Record<string, any>} ex */
  function exitSealed(ex) {
    return !!ex.locked && exitOpenFn !== null && !exitOpenFn(ex);
  }

  /** Can a body LEAVE through this exit right now? (not sealed, not arrival-only) @param {Record<string, any>} ex */
  function exitPassable(ex) {
    return ex.oneWay !== 'in' && !exitSealed(ex);
  }

  /**
   * Rebuild the wall / ceiling gaps from the exits' current seal state. Runs every update(dt); call
   * it yourself right after a flag changes if the same tick must already see the new state.
   * Returns true when something changed.
   */
  function refreshExits() {
    let stamp = 0;                                   // base-3 digits: 2 sealed, 1 passable, 0 arrival-only
    for (let i = 0; i < exits.length; i++) stamp = stamp * 3 + (exitSealed(exits[i]) ? 2 : exitPassable(exits[i]) ? 1 : 0);
    if (stamp === exitStamp) return false;
    const first = exitStamp === -1;
    exitStamp = stamp;
    openL.fill(0); openR.fill(0); openTop.fill(0); shutBottom.fill(0);
    if (opts.openExits === false) return !first;
    for (let i = 0; i < exits.length; i++) {
      const ex = exits[i];
      const side = ex.side;
      if (side === 'left' || side === 'right') {
        if (!exitPassable(ex)) continue;
        const open = side === 'left' ? openL : openR;
        for (let ty = Math.max(0, ex.from | 0); ty <= Math.min(h - 1, ex.to | 0); ty++) open[ty] = 1;
      } else if (side === 'up') {
        if (!exitPassable(ex)) continue;
        for (let tx = Math.max(0, ex.from | 0); tx <= Math.min(w - 1, ex.to | 0); tx++) openTop[tx] = 1;
      } else if (side === 'down') {
        if (!exitSealed(ex)) continue;
        for (let tx = Math.max(0, ex.from | 0); tx <= Math.min(w - 1, ex.to | 0); tx++) shutBottom[tx] = 1;
      }
    }
    return !first;
  }
  refreshExits();

  /** @type {Array<{ i: number, tx: number, ty: number, phase: 1 | 2, t: number }>} */
  const crumbling = [];
  /** strikes taken by BREAKABLE tiles that still stand: tile index → hits (1 .. BREAK_HITS - 1) */
  /** @type {Map<number, number>} */
  const cracked = new Map();
  /** @type {RayHit} */
  const sharedHit = { hit: false, x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, t: 1, dist: 0, kind: 0 };
  const sharedDamage = { broke: 0, cracked: 0 };

  /** @param {number} tx @param {number} ty */
  function kind(tx, ty) {
    if (!WALLS && (tx < 0 || tx >= w || ty < 0 || ty >= h)) return EMPTY;
    if (tx < 0) return ty >= 0 && ty < h && openL[ty] ? EMPTY : SOLID;
    if (tx >= w) return ty >= 0 && ty < h && openR[ty] ? EMPTY : SOLID;
    if (ty < 0) return openTop[tx] ? EMPTY : SOLID;              // closed ceiling outside 'up' exits
    if (ty >= h) return shutBottom[tx] ? SOLID : EMPTY;          // a pit, unless a sealed 'down' exit
    return kinds[ty * w + tx];
  }

  /** @param {number} tx @param {number} ty */
  function mat(tx, ty) {
    if (tx < 0 || tx >= w || ty < 0 || ty >= h) return 0;
    return mats[ty * w + tx];
  }

  /** True when tile (tx,ty) carries a one-way top on its upper edge. */
  function oneWayTop(tx, ty) {
    const k = kind(tx, ty);
    if (k === ONEWAY) return true;
    if (k === LADDER) {
      const above = kind(tx, ty - 1);
      if (above !== LADDER && !isSolidKind(above) && above !== SLOPE_R && above !== SLOPE_L) return true;
      // a ladder that CROSSES a one-way platform: the platform's top runs on over the ladder's cell, so a walker
      // is held there (a climber passes: see climbAt and mover.js)
      return above === LADDER && (kind(tx - 1, ty) === ONEWAY || kind(tx + 1, ty) === ONEWAY);
    }
    return false;
  }

  /** Is the px (ix, iy) inside an inset side wall (and not in the rows of an open side exit)? @param {number} ix @param {number} iy */
  function insetAt(ix, iy) {
    if (ix >= WALL_L && ix < WALL_R) return false;
    const ty = iy >> 3;
    return !(ty >= 0 && ty < h && (ix < WALL_L ? openL[ty] : openR[ty]));
  }

  /** Pixel-exact solidity (full solids and the filled half of slopes). */
  function solidAt(px, py) {
    const ix = Math.floor(px), iy = Math.floor(py);
    if (INSET > 0 && insetAt(ix, iy)) return true;
    const tx = ix >> 3, ty = iy >> 3;
    const k = kind(tx, ty);
    if (k === EMPTY) return false;
    if (k === SOLID || k === CRUMBLE || k === BREAKABLE) return true;
    if (k === SLOPE_R) return (iy - ty * T) >= 7 - (ix - tx * T);
    if (k === SLOPE_L) return (iy - ty * T) >= (ix - tx * T);
    return false;
  }

  /**
   * Does the integer rect overlap anything solid (full tiles or slope fill)? One-way tops are
   * not included — they depend on the direction of travel (see oneWayAt).
   * @param {number} x @param {number} y @param {number} rw @param {number} rh
   */
  function rectSolid(x, y, rw, rh) {
    const tx0 = x >> 3, tx1 = (x + rw - 1) >> 3;
    const ty0 = y >> 3, ty1 = (y + rh - 1) >> 3;
    const right = x + rw - 1, bottom = y + rh - 1;
    // an inset side wall: solid for every row of the rect that is not in an open side exit
    if (INSET > 0 && (x < WALL_L || right >= WALL_R)) {
      for (let ty = ty0; ty <= ty1; ty++) {
        const inRows = ty >= 0 && ty < h;
        if (x < WALL_L && !(inRows && openL[ty])) return true;
        if (right >= WALL_R && !(inRows && openR[ty])) return true;
      }
    }
    for (let ty = ty0; ty <= ty1; ty++) {
      const inRows = ty >= 0 && ty < h;
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || tx >= w) {
          if (!WALLS) continue;
          if (inRows && (tx < 0 ? openL[ty] : openR[ty])) continue;      // side exit: the wall is open here
          return true;
        }
        if (!inRows) {
          if (!WALLS) continue;
          if (ty < 0 ? !openTop[tx] : shutBottom[tx]) return true;       // ceiling / sealed 'down' exit
          continue;
        }
        const k = kinds[ty * w + tx];
        if (k === EMPTY) continue;
        if (k === SOLID || k === CRUMBLE || k === BREAKABLE) return true;
        if (k === SLOPE_R) {
          const X0 = tx * T, Y0 = ty * T;
          const rx = (right < X0 + 7 ? right : X0 + 7) - X0;
          const by = (bottom < Y0 + 7 ? bottom : Y0 + 7) - Y0;
          if (by >= 7 - rx) return true;
        } else if (k === SLOPE_L) {
          const X0 = tx * T, Y0 = ty * T;
          const lx = (x > X0 ? x : X0) - X0;
          const by = (bottom < Y0 + 7 ? bottom : Y0 + 7) - Y0;
          if (by >= lx) return true;
        }
      }
    }
    return false;
  }

  /**
   * Is there a one-way top exactly on pixel row `y` under the span [x, x+rw)? `y` is the row just
   * below a box's bottom edge (box.y + box.h).
   * @param {number} x @param {number} y @param {number} rw
   */
  function oneWayAt(x, y, rw) {
    if (y & 7) return false;
    const ty = y >> 3;
    const tx1 = (x + rw - 1) >> 3;
    for (let tx = x >> 3; tx <= tx1; tx++) if (oneWayTop(tx, ty)) return true;
    return false;
  }

  /**
   * World y of the walkable surface of a slope tile in pixel column px (top solid pixel).
   * @param {number} tx @param {number} ty @param {number} px
   */
  function slopeY(tx, ty, px) {
    const lx = Math.floor(px) - tx * T;
    const c = lx < 0 ? 0 : lx > 7 ? 7 : lx;
    return kind(tx, ty) === SLOPE_L ? ty * T + c : ty * T + 7 - c;
  }

  /**
   * Nearest ground probe: y of the first standable pixel at or below (px, py) within maxDist px —
   * solid tile tops, slope surfaces and one-way tops. Returns py itself when the start pixel is
   * already inside a solid, NaN when nothing is found. Used for foot planting and shadows.
   * @param {number} px @param {number} py @param {number} [maxDist]
   */
  function groundBelow(px, py, maxDist = 64) {
    const ix = Math.floor(px), y = Math.floor(py);
    const tx = ix >> 3;
    const end = y + maxDist;
    for (let ty = y >> 3; ty * T <= end; ty++) {
      const k = kind(tx, ty);
      if (k === EMPTY) continue;
      const Y0 = ty * T;
      let s = -1;
      if (k === SOLID || k === CRUMBLE || k === BREAKABLE) s = Y0;
      else if (k === SLOPE_R) s = Y0 + 7 - (ix - tx * T);
      else if (k === SLOPE_L) s = Y0 + (ix - tx * T);
      else if (y <= Y0 && oneWayTop(tx, ty)) s = Y0;
      if (s >= 0) {
        const hitY = s > y ? s : y;
        return hitY <= end ? hitY : NaN;
      }
    }
    return NaN;
  }

  /**
   * First solid pixel row at or above (px, py) within maxDist (bottom face of a ceiling), NaN if none.
   * @param {number} px @param {number} py @param {number} [maxDist]
   */
  function ceilingAbove(px, py, maxDist = 64) {
    const ix = Math.floor(px), y = Math.floor(py);
    for (let d = 0; d <= maxDist; d++) if (solidAt(ix, y - d)) return y - d;
    return NaN;
  }

  /**
   * Any tile of `k` overlapping the rect?
   * @param {number} x @param {number} y @param {number} rw @param {number} rh @param {number} k
   */
  function overlapKind(x, y, rw, rh, k) {
    const tx1 = (x + rw - 1) >> 3, ty1 = (y + rh - 1) >> 3;
    for (let ty = y >> 3; ty <= ty1; ty++) {
      for (let tx = x >> 3; tx <= tx1; tx++) if (kind(tx, ty) === k) return true;
    }
    return false;
  }

  /**
   * Centre x (px) of the first ladder tile overlapping the rect, or NaN.
   * @param {number} x @param {number} y @param {number} rw @param {number} rh
   */
  function ladderAt(x, y, rw, rh) {
    const tx1 = (x + rw - 1) >> 3, ty1 = (y + rh - 1) >> 3;
    for (let ty = y >> 3; ty <= ty1; ty++) {
      for (let tx = x >> 3; tx <= tx1; tx++) if (kind(tx, ty) === LADDER) return tx * T + T / 2;
    }
    return NaN;
  }

  /**
   * Centre x (px) of the first CLIMBABLE tile overlapping the rect, or NaN: a ladder tile, or a one-way tile that
   * lies directly on a ladder tile (a platform laid across the head of a ladder is climbed through, both ways).
   * The mover reads ladders through this; ladderAt answers for ladder tiles alone.
   * @param {number} x @param {number} y @param {number} rw @param {number} rh
   */
  function climbAt(x, y, rw, rh) {
    const tx1 = (x + rw - 1) >> 3, ty1 = (y + rh - 1) >> 3;
    for (let ty = y >> 3; ty <= ty1; ty++) {
      for (let tx = x >> 3; tx <= tx1; tx++) {
        const k = kind(tx, ty);
        if (k === LADDER || (k === ONEWAY && kind(tx, ty + 1) === LADDER)) return tx * T + T / 2;
      }
    }
    return NaN;
  }

  /** @param {number} px @param {number} py */
  function waterAt(px, py) {
    const k = kind(Math.floor(px) >> 3, Math.floor(py) >> 3);
    return k === WATER || k === WATER_SURFACE;
  }

  /**
   * y of the water surface above a point that is in water (top edge of the highest contiguous
   * water tile in that column), or NaN when the point is dry.
   * @param {number} px @param {number} py
   */
  function waterSurfaceY(px, py) {
    const tx = Math.floor(px) >> 3;
    let ty = Math.floor(py) >> 3;
    let k = kind(tx, ty);
    if (k !== WATER && k !== WATER_SURFACE) return NaN;
    while (ty > 0) {
      k = kind(tx, ty - 1);
      if (k !== WATER && k !== WATER_SURFACE) break;
      ty--;
    }
    return ty * T;
  }

  /**
   * How far below the surface a point is (0 when dry).
   * @param {number} px @param {number} py
   */
  function waterDepth(px, py) {
    const s = waterSurfaceY(px, py);
    return s !== s ? 0 : py - s;
  }

  /**
   * Which way a hazard tile's spikes point, from its solid neighbours: 'up' = floor spikes
   * (solid below), 'down' = ceiling, 'left'/'right' = wall spikes pointing that way, 'full' = free-standing.
   * The art bake should orient spikes with the same rule.
   * @param {number} tx @param {number} ty
   * @returns {'up' | 'down' | 'left' | 'right' | 'full'}
   */
  function hazardDir(tx, ty) {
    // only tiles INSIDE the room count as the surface a hazard grows from (not the outer walls / ceiling)
    if (ty < h - 1 && isSolidKind(kind(tx, ty + 1))) return 'up';
    if (ty > 0 && isSolidKind(kind(tx, ty - 1))) return 'down';
    if (isSolidKind(kind(tx - 1, ty)) && tx > 0) return 'right';
    if (isSolidKind(kind(tx + 1, ty)) && tx < w - 1) return 'left';
    return 'full';
  }

  /**
   * Does the rect touch the damaging part of a hazard tile? Hazards are forgiving: only the `hazardDepth` px
   * (default 5) nearest the surface they grow from (inset 1 px at the sides) hurt.
   * @param {number} x @param {number} y @param {number} rw @param {number} rh
   */
  function hazardAt(x, y, rw, rh) {
    const tx1 = (x + rw - 1) >> 3, ty1 = (y + rh - 1) >> 3;
    for (let ty = y >> 3; ty <= ty1; ty++) {
      for (let tx = x >> 3; tx <= tx1; tx++) {
        if (kind(tx, ty) !== HAZARD) continue;
        let hx = tx * T + 1, hy = ty * T + 1, hw = T - 2, hh = T - 2;
        const d = hazardDir(tx, ty);
        if (d === 'up') { hy = ty * T + T - HZ; hh = HZ; }
        else if (d === 'down') { hy = ty * T; hh = HZ; }
        else if (d === 'right') { hx = tx * T; hw = HZ; }
        else if (d === 'left') { hx = tx * T + T - HZ; hw = HZ; }
        if (x < hx + hw && x + rw > hx && y < hy + hh && y + rh > hy) return true;
      }
    }
    return false;
  }

  /** @type {TileChange | null} */
  let onChange = null;

  /** @param {number} tx @param {number} ty @param {number} k @param {number} prev @param {Parameters<TileChange>[4]} reason */
  function notify(tx, ty, k, prev, reason) {
    api.version++;
    if (onChange) onChange(tx, ty, k, prev, reason);
  }

  /**
   * Start a crumbling tile's countdown (no-op for other kinds or if already going).
   * @param {number} tx @param {number} ty
   */
  function touchCrumble(tx, ty) {
    if (tx < 0 || tx >= w || ty < 0 || ty >= h) return false;
    const i = ty * w + tx;
    if (kinds[i] !== CRUMBLE) return false;
    for (let j = 0; j < crumbling.length; j++) if (crumbling[j].i === i) return false;
    crumbling.push({ i, tx, ty, phase: 1, t: CRUMBLE_T });
    notify(tx, ty, CRUMBLE, CRUMBLE, 'shake');
    return true;
  }

  /**
   * Something heavy is standing on pixel row `y` (its bottom edge) over [x, x+rw): trigger any
   * crumbling tiles underfoot.
   * @param {number} x @param {number} y @param {number} rw
   */
  function standOn(x, y, rw) {
    if (y & 7) return;
    const ty = y >> 3;
    const tx1 = (x + rw - 1) >> 3;
    for (let tx = x >> 3; tx <= tx1; tx++) if (kind(tx, ty) === CRUMBLE) touchCrumble(tx, ty);
  }

  /**
   * 0 = steady, 0..1 = progress of a crumbling tile's shake (for the art side).
   * @param {number} tx @param {number} ty
   */
  function crumbleProgress(tx, ty) {
    const i = ty * w + tx;
    for (let j = 0; j < crumbling.length; j++) {
      const c = crumbling[j];
      if (c.i === i && c.phase === 1) return 1 - c.t / CRUMBLE_T;
    }
    return 0;
  }

  /**
   * Break a BREAKABLE tile outright (scripted breaks, set pieces). Returns true if it broke.
   * @param {number} tx @param {number} ty
   */
  function breakTile(tx, ty) {
    if (tx < 0 || tx >= w || ty < 0 || ty >= h) return false;
    const i = ty * w + tx;
    if (kinds[i] !== BREAKABLE) return false;
    kinds[i] = EMPTY;
    cracked.delete(i);
    notify(tx, ty, EMPTY, BREAKABLE, 'break');
    return true;
  }

  /**
   * One strike on a BREAKABLE tile: it bursts on strike `breakHits` (default 3). Returns the hits it can
   * still take — e.g. 2, 1, then 0 (= it just broke) — or -1 when the tile is not breakable.
   * Strikes that leave it standing notify with reason 'crack' so the art can widen the cracks.
   * @param {number} tx @param {number} ty
   */
  function damageTile(tx, ty) {
    if (tx < 0 || tx >= w || ty < 0 || ty >= h) return -1;
    const i = ty * w + tx;
    if (kinds[i] !== BREAKABLE) return -1;
    const hits = (cracked.get(i) || 0) + 1;
    if (hits >= HITS) { breakTile(tx, ty); return 0; }
    cracked.set(i, hits);
    notify(tx, ty, BREAKABLE, BREAKABLE, 'crack');
    return HITS - hits;
  }

  /**
   * Strikes taken so far by a BREAKABLE tile that still stands: 0 (intact) .. breakHits - 1.
   * @param {number} tx @param {number} ty
   */
  function breakStage(tx, ty) {
    if (tx < 0 || tx >= w || ty < 0 || ty >= h) return 0;
    return cracked.get(ty * w + tx) || 0;
  }

  /**
   * One strike (damageTile) on every BREAKABLE tile overlapping the rect. Fills `out.broke` (tiles
   * that burst) and `out.cracked` (tiles struck but still standing) and returns out.broke.
   * @param {number} x @param {number} y @param {number} rw @param {number} rh
   * @param {{ broke: number, cracked: number }} [out]
   */
  function damageRect(x, y, rw, rh, out = sharedDamage) {
    out.broke = 0;
    out.cracked = 0;
    const tx1 = (x + rw - 1) >> 3, ty1 = (y + rh - 1) >> 3;
    for (let ty = y >> 3; ty <= ty1; ty++) {
      for (let tx = x >> 3; tx <= tx1; tx++) {
        const left = api.damageTile(tx, ty);          // through the api, so a wrapper installed on it sees every strike
        if (left === 0) out.broke++;
        else if (left > 0) out.cracked++;
      }
    }
    return out.broke;
  }

  /**
   * Break every BREAKABLE tile overlapping the rect; returns how many broke.
   * @param {number} x @param {number} y @param {number} rw @param {number} rh
   */
  function breakRect(x, y, rw, rh) {
    let n = 0;
    const tx1 = (x + rw - 1) >> 3, ty1 = (y + rh - 1) >> 3;
    for (let ty = y >> 3; ty <= ty1; ty++) {
      for (let tx = x >> 3; tx <= tx1; tx++) if (breakTile(tx, ty)) n++;
    }
    return n;
  }

  /**
   * Advance crumble timers. `occupied(x, y, w, h)` (optional) says whether an actor overlaps a
   * tile rect; broken tiles wait to respawn until they are clear.
   * @param {number} dt
   * @param {((x: number, y: number, w: number, h: number) => boolean) | null} [occupied]
   */
  function update(dt, occupied = null) {
    if (exitOpenFn !== null && refreshExits()) api.version++;       // a lock flag flipped: walls moved
    for (let j = crumbling.length - 1; j >= 0; j--) {
      const c = crumbling[j];
      c.t -= dt;
      if (c.t > 0) continue;
      if (c.phase === 1) {
        kinds[c.i] = EMPTY;
        c.phase = 2;
        c.t = RESPAWN_T;
        notify(c.tx, c.ty, EMPTY, CRUMBLE, 'crumble');
      } else if (!occupied || !occupied(c.tx * T, c.ty * T, T, T)) {
        kinds[c.i] = CRUMBLE;
        crumbling.splice(j, 1);
        notify(c.tx, c.ty, CRUMBLE, EMPTY, 'respawn');
      }
    }
  }

  /** Restore every tile to the grid's authored state. */
  function reset() {
    kinds.set(room.kinds);
    crumbling.length = 0;
    cracked.clear();
    notify(-1, -1, 0, 0, 'reset');
  }

  /**
   * Segment cast against the tiles (DDA over the grid, exact against slope fill). Returns `out`
   * (a shared scratch object unless you pass your own — copy what you need to keep).
   * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1
   * @param {RayHit} [out] @param {number} [flags]  RAY_ONEWAY | RAY_WATER
   * @returns {RayHit}
   */
  function raycast(x0, y0, x1, y1, out = sharedHit, flags = 0) {
    tileRay(x0, y0, x1, y1, out, flags);
    if (INSET === 0) return out;
    // the inset side walls: where the segment first enters one, if that comes before the tiles' own hit
    const dx = x1 - x0, dy = y1 - y0;
    let t = -1, nx = 0;
    if (x0 < WALL_L || x0 >= WALL_R) t = 0;                       // it starts inside one
    else if (dx < 0 && x1 < WALL_L) { t = (WALL_L - x0) / dx; nx = 1; }
    else if (dx > 0 && x1 >= WALL_R) { t = (WALL_R - x0) / dx; nx = -1; }
    if (t < 0 || (out.hit && out.t <= t)) return out;
    const hx = x0 + dx * t, hy = y0 + dy * t, ix = nx > 0 ? WALL_L - 1 : nx < 0 ? WALL_R : Math.floor(x0);
    if (!insetAt(ix, Math.floor(hy))) return out;                 // an open side exit: the ray passes
    out.hit = true; out.t = t; out.x = hx; out.y = hy; out.tx = ix >> 3; out.ty = Math.floor(hy) >> 3;
    out.nx = nx; out.ny = 0; out.dist = Math.sqrt(dx * dx + dy * dy) * t; out.kind = SOLID;
    return out;
  }

  /**
   * The tiles' own segment cast (raycast adds the inset side walls).
   * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {RayHit} out @param {number} flags
   * @returns {RayHit}
   */
  function tileRay(x0, y0, x1, y1, out, flags) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    let tx = Math.floor(x0) >> 3, ty = Math.floor(y0) >> 3;
    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const tDeltaX = dx !== 0 ? Math.abs(T / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(T / dy) : Infinity;
    let tMaxX = dx > 0 ? ((tx + 1) * T - x0) / dx : dx < 0 ? (tx * T - x0) / dx : Infinity;
    let tMaxY = dy > 0 ? ((ty + 1) * T - y0) / dy : dy < 0 ? (ty * T - y0) / dy : Infinity;
    let t = 0, nx = 0, ny = 0;
    const maxIter = Math.abs((Math.floor(x1) >> 3) - tx) + Math.abs((Math.floor(y1) >> 3) - ty) + 2;
    for (let iter = 0; iter < maxIter; iter++) {
      const k = kind(tx, ty);
      if (k !== EMPTY) {
        let hitT = -1, hnx = nx, hny = ny;
        if (k === SOLID || k === CRUMBLE || k === BREAKABLE) hitT = t;
        else if (k === SLOPE_R || k === SLOPE_L) {
          // march the part of the ray inside this tile in half-pixel steps against the slope fill
          const tExit = Math.min(tMaxX, tMaxY, 1);
          const n = Math.max(1, Math.ceil((tExit - t) * len * 2));
          for (let s = 0; s <= n; s++) {
            const tt = t + (tExit - t) * (s / n);
            const sx = x0 + dx * tt, sy = y0 + dy * tt;
            // nudge samples on the tile border inward so they are tested against this tile
            const cx = Math.min(Math.max(sx, tx * T + 0.001), tx * T + T - 0.001);
            const cy = Math.min(Math.max(sy, ty * T + 0.001), ty * T + T - 0.001);
            if (solidAt(cx, cy)) {
              hitT = tt;
              if (s > 0) { hnx = k === SLOPE_R ? -Math.SQRT1_2 : Math.SQRT1_2; hny = -Math.SQRT1_2; }
              break;
            }
          }
        } else if ((flags & RAY_ONEWAY) && dy > 0 && ny === -1 && oneWayTop(tx, ty)) hitT = t;
        else if ((flags & RAY_WATER) && (k === WATER || k === WATER_SURFACE)) hitT = t;
        if (hitT >= 0) {
          out.hit = true;
          out.t = hitT;
          out.x = x0 + dx * hitT;
          out.y = y0 + dy * hitT;
          out.tx = tx; out.ty = ty;
          out.nx = hnx; out.ny = hny;
          out.dist = len * hitT;
          out.kind = k;
          return out;
        }
      }
      if (tMaxX < tMaxY) {
        t = tMaxX;
        if (t > 1) break;
        tMaxX += tDeltaX; tx += stepX; nx = -stepX; ny = 0;
      } else {
        t = tMaxY;
        if (t > 1 || t === Infinity) break;
        tMaxY += tDeltaY; ty += stepY; nx = 0; ny = -stepY;
      }
    }
    out.hit = false;
    out.t = 1;
    out.x = x1; out.y = y1;
    out.tx = Math.floor(x1) >> 3; out.ty = Math.floor(y1) >> 3;
    out.nx = 0; out.ny = 0;
    out.dist = len;
    out.kind = EMPTY;
    return out;
  }

  /**
   * The exit a box has left the grid through, or null: its centre is past the left/right edge
   * inside a side exit's rows, or the whole box is above/below the grid inside an up/down exit's
   * columns. Entries are the objects from grid.exits ({ id, side, from, to, ...your fields }).
   * Sealed (`locked`, flag not set) and arrival-only (`oneWay:'in'`) exits are never returned.
   * @param {number} x @param {number} y @param {number} bw @param {number} bh
   * @returns {Record<string, any> | null}
   */
  function exitAt(x, y, bw, bh) {
    const cx = x + bw / 2;
    const inside = cx >= 0 && cx < room.pxW && y + bh > 0 && y < room.pxH;
    if (inside) return null;
    const side = cx < 0 ? 'left' : cx >= room.pxW ? 'right' : y + bh <= 0 ? 'up' : 'down';
    for (let i = 0; i < exits.length; i++) {
      const ex = exits[i];
      if (ex.side !== side || !exitPassable(ex)) continue;
      const lo = ex.from * T, hi = (ex.to + 1) * T;
      if (side === 'left' || side === 'right') { if (y + bh > lo && y < hi) return ex; }
      else if (x + bw > lo && x < hi) return ex;
    }
    return null;
  }

  /**
   * Clear line of sight between two points (solids and slopes block; one-ways and water do not).
   * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1
   */
  function lineOfSight(x0, y0, x1, y1) {
    return !raycast(x0, y0, x1, y1, sharedHit, 0).hit;
  }

  const api = {
    room,
    /** the grid this tilemap was built from (same object as `room`) */
    grid: room,
    /** width / height in tiles */
    w, h,
    /** width / height in px */
    pxW: room.pxW, pxH: room.pxH,
    /** px the outer side walls stand inside the grid (opts.inset; 0 = at the grid's own ends) */
    inset: INSET,
    tileSize: T,
    /** live kind grid (row-major); differs from grid.kinds once tiles crumble/break */
    kinds,
    mats,
    /** bumps on every tile change so renderers can poll cheaply */
    version: 0,
    /** change listener: (tx, ty, kind, prevKind, reason) */
    get onChange() { return onChange; },
    set onChange(fn) { onChange = fn; },

    kind, mat,
    /** TILE kind at a pixel */
    kindAtPx: (/** @type {number} */ px, /** @type {number} */ py) => kind(Math.floor(px) >> 3, Math.floor(py) >> 3),
    /** material id at a pixel */
    matAtPx: (/** @type {number} */ px, /** @type {number} */ py) => mat(Math.floor(px) >> 3, Math.floor(py) >> 3),
    isSolidTile: (/** @type {number} */ tx, /** @type {number} */ ty) => isSolidKind(kind(tx, ty)),
    solidAt, rectSolid, oneWayTop, oneWayAt, slopeY, groundBelow, ceilingAbove,
    overlapKind, ladderAt, climbAt, waterAt, waterSurfaceY, waterDepth, hazardAt, hazardDir,
    touchCrumble, standOn, crumbleProgress, breakTile, breakRect, damageTile, damageRect, breakStage, update, reset,
    raycast, lineOfSight, exitAt, exitSealed, exitPassable, refreshExits,
    /** the grid's exits */
    exits,
  };
  return api;
}
