// @ts-check
// paint/room — a ONE-POINT PERSPECTIVE stage for the side-view engine: a room (or a street, a corridor, a hall, a
// tunnel) seen from its open end, the way a photo of it looks. The back wall is a rectangle; the floor, the ceiling
// and the two side walls are the trapezoids between it and the frame, all receding to one vanishing point. Every px
// gets the depth z, the normal and the surface coordinates of the plane it lies on, so the engine's light models the
// planes (a lamp lights the side wall that faces it), actors stand at the right z on any floor row, and patterns
// (planks, tiles, courses, joists) recede by themselves.
//
//   const room = createRoom({ view: [640, 360], back: [230, 90, 450, 250], vp: [330, 160] });
//   paintRoom(P, room, (q, x, y) => q.surf === SURF.FLOOR ? (Math.floor(q.b / 24) % 2 ? A : B) : WALL);   // z, normal set
//   room.project(400, 250, 60, out);        // a floor point 60 px in front of the back wall → out.x, out.y, out.k, out.z
//   room.rowZ(320)                          // the z of anything standing on floor row 320 (draw an actor there)
//   shaftFan(OUT, { x: 40, y: 80, w: 60, h: 120 }, [-400, -300], 260, 4)   // a fan of beams from a near opening
//
// Units: (X, Y) = px measured ON the back wall plane; b = px in front of the back wall (toward the viewer), in the
// same units. A point at depth b is drawn k = 1 / s times larger, s = 1 − b / focal. `focal` sets how wide the lens
// is (0.5·W: a wide photo with steep side walls; 1.2·W: a long lens, shallow walls).

import { formFlat, formPlane } from './form-frame.js';
import { shapeFn } from './form-shape.js';

/** Surface ids of room.at(): the plane a px lies on. */
export const SURF = Object.freeze({ NONE: 0, BACK: 1, FLOOR: 2, CEIL: 3, LEFT: 4, RIGHT: 5 });

/**
 * @typedef {{ surf: number, s: number, b: number, X: number, Y: number, z: number, nx: number, ny: number,
 *             px: number, pb: number }} RoomPx
 *   surf: SURF id · s: 1 at the back wall … smaller toward the viewer · b: px in front of the back wall · X, Y: the
 *   point in back-wall px (floor / ceiling: X across, Y fixed; side walls: X fixed, Y up/down) · z: depth 0..1 ·
 *   nx, ny: the plane's normal (the light models it) · px: one screen px measured in X / Y units (= s) · pb: one
 *   screen px measured in b units (along the depth) — a 1 px seam every L units: frac(X / L) · L < px (across) or
 *   frac(b / L) · L < pb (along the depth)
 */

/**
 * Build a one-point stage. Planes you switch off (`floor: false`, `ceiling: false` for a street's sky, `backWall:
 * false` for an open far end) read as SURF.NONE: leave those px empty and the layers behind show there.
 * @param {{ view: ArrayLike<number>, back: ArrayLike<number>, vp?: ArrayLike<number>, focal?: number, zBack?: number,
 *           zNear?: number, slant?: number, floor?: boolean, ceiling?: boolean, left?: boolean, right?: boolean,
 *           backWall?: boolean }} o
 *   view [W, H] · back [x0, y0, x1, y1] the back wall rect (screen px, inclusive-exclusive) · vp: vanishing point (the
 *   eye: default the back rect's centre; a photo's horizon height) · focal px (0.7·W) · zBack (0.56, Z.WALL) z of the
 *   back wall · zNear (0.31) z of the nearest visible px · slant 0..1 (0.7): how far the side planes' normals turn
 *   from the viewer
 */
export function createRoom(o) {
  const W = o.view[0], H = o.view[1], B = o.back;
  const x0 = B[0], y0 = B[1], x1 = B[2], y1 = B[3];
  const vx = o.vp ? o.vp[0] : (x0 + x1) / 2, vy = o.vp ? o.vp[1] : (y0 + y1) / 2;
  if (!(vx > x0 && vx < x1 && vy > y0 && vy < y1)) throw new Error('createRoom: the vanishing point must lie inside the back wall rect');
  const focal = o.focal ?? 0.7 * W, zBack = o.zBack ?? 0.56, zNear = o.zNear ?? 0.31, sl = o.slant ?? 0.7;
  const on = [true, o.backWall !== false, o.floor !== false, o.ceiling !== false, o.left !== false, o.right !== false];
  // s at a px: the ratio of the back wall's distance on the plane through it (1 inside the back rect)
  const sAt = (/** @type {number} */ x, /** @type {number} */ y, /** @type {RoomPx} */ q) => {
    const dx = x - vx, dy = y - vy;
    // which trapezoid: compare the direction with the four corner directions (a px is on the plane whose edge its
    // ray from the vanishing point crosses first)
    const tl = dx < 0 ? (x0 - vx) / dx : Infinity, tr = dx > 0 ? (x1 - vx) / dx : Infinity;
    const tt = dy < 0 ? (y0 - vy) / dy : Infinity, tb = dy > 0 ? (y1 - vy) / dy : Infinity;
    const s = Math.min(tl, tr, tt, tb);
    if (s >= 1) { q.surf = SURF.BACK; q.s = 1; q.X = x; q.Y = y; return; }
    q.s = s;
    q.surf = s === tb ? SURF.FLOOR : s === tt ? SURF.CEIL : s === tl ? SURF.LEFT : SURF.RIGHT;
    q.X = vx + dx * s; q.Y = vy + dy * s;
  };
  // the nearest s on screen (the frame corners): z runs zBack (s 1) → zNear (s = sMin)
  /** @type {RoomPx} */ const tmp = { surf: 0, s: 1, b: 0, X: 0, Y: 0, z: 0, nx: 0, ny: 0, px: 1, pb: 1 };
  let sMin = 1;
  for (const [cx, cy] of [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1], [vx, 0], [vx, H - 1], [0, vy], [W - 1, vy]]) {
    sAt(cx, cy, tmp); sMin = Math.min(sMin, tmp.s);
  }
  sMin = Math.max(0.02, sMin);
  const zOf = (/** @type {number} */ s) => zNear + (zBack - zNear) * Math.max(0, Math.min(1, (s - sMin) / (1 - sMin)));
  const NX = [0, 0, 0, 0, sl, -sl], NY = [0, 0, -sl, sl, 0, 0];
  const room = {
    W, H, vx, vy, focal, sMin, back: [x0, y0, x1, y1],
    /**
     * The plane at screen px (x, y), written into q (no allocation).
     * @param {number} x @param {number} y @param {RoomPx} q @returns {RoomPx}
     */
    at(x, y, q) {
      sAt(x + 0.5, y + 0.5, q);
      if (!on[q.surf]) q.surf = SURF.NONE;
      q.b = focal * (1 - q.s); q.z = zOf(q.s); q.nx = NX[q.surf]; q.ny = NY[q.surf];
      const edge = q.surf === SURF.FLOOR ? y1 - vy : q.surf === SURF.CEIL ? vy - y0 : q.surf === SURF.LEFT ? vx - x0 : x1 - vx;
      q.px = q.s; q.pb = q.surf === SURF.BACK ? Infinity : (focal * q.s * q.s) / Math.max(1, edge);
      return q;
    },
    /** depth z of a point at s (1 = the back wall) @param {number} s */
    zAt: zOf,
    /**
     * A plane of the room as a FORM (form-frame.js): the floor and the ceiling converge to the eye's height, the side
     * walls to the vanishing point, the back wall is face-on. Hand it to paintSurface with `room.shape(surf)` and any
     * material: its pattern then lies in the plane's own px and foreshortens with it.
     * @param {number} surf SURF id @param {{ pitch?: number, yaw?: number, unit?: any }} [f] the tilt the normals take (60 / 55)
     */
    form(surf, f = {}) {
      if (surf === SURF.FLOOR) return formPlane({ origin: [vx, H], horizon: vy, vanish: vx, pitch: f.pitch ?? 60, unit: f.unit });
      if (surf === SURF.CEIL) return formPlane({ origin: [vx, 0], horizon: vy, vanish: vx, pitch: -(f.pitch ?? 60), unit: f.unit });
      if (surf === SURF.LEFT) return formPlane({ origin: [0, vy], vanish: [vx, vy], yaw: -(f.yaw ?? 55), unit: f.unit });
      if (surf === SURF.RIGHT) return formPlane({ origin: [W, vy], vanish: [vx, vy], yaw: f.yaw ?? 55, unit: f.unit });
      return formFlat({ origin: [x0, y0] });
    },
    /** The px of one plane of the room as a SHAPE (form-shape.js). @param {number} surf SURF id */
    shape(surf) { return shapeFn(0, 0, W, H, (x, y) => (room.at(x, y, tmp).surf === surf ? 1 : 0)); },
    /**
     * Where a point lands: (X, Y) in back-wall px, b px in front of the back wall → out.x, out.y (screen), out.k (how
     * much larger than at the back wall: scale a prop by it), out.z (its depth).
     * @param {number} X @param {number} Y @param {number} b @param {{ x: number, y: number, k: number, z: number }} out
     */
    project(X, Y, b, out) {
      const s = Math.max(1e-3, 1 - b / focal);
      out.x = vx + (X - vx) / s; out.y = vy + (Y - vy) / s; out.k = 1 / s; out.z = zOf(s);
      return out;
    },
    /** s of floor row y (below the back wall; 1 on the back wall's bottom row) @param {number} y */
    rowS(y) { return y > y1 ? (y1 - vy) / (y + 0.5 - vy) : 1; },
    /** z of anything standing on floor row y: draw an actor or a prop whose feet are on that row there @param {number} y */
    rowZ(y) { return zOf(room.rowS(y)); },
    /** scale of anything standing on floor row y (1 at the back wall) @param {number} y */
    rowK(y) { return 1 / room.rowS(y); },
    /** the floor row of a point b px in front of the back wall @param {number} b */
    floorY(b) { return vy + (y1 - vy) / Math.max(1e-3, 1 - b / focal); },
  };
  return room;
}

/**
 * Paint every px of a room plane with the colour fn returns (−1 / undefined: leave the px). Sets the brush per px:
 * z of the plane at that px (+ `dz(q)` bytes if given: recesses, lips), its normal, occ `occ` (0: walls and floors
 * never block a light; give free-standing things their own occ). Restores the brush afterwards.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {ReturnType<typeof createRoom>} room
 * @param {(q: RoomPx, x: number, y: number) => (number | undefined)} fn
 * @param {{ x?: number, y?: number, w?: number, h?: number, occ?: number, emis?: number, dz?: (q: RoomPx) => number }} [o]
 * @returns {number} px written
 */
export function paintRoom(pb, room, fn, o = {}) {
  const X0 = o.x ?? 0, Y0 = o.y ?? 0, X1 = Math.min(pb.w, X0 + (o.w ?? pb.w)), Y1 = Math.min(pb.h, Y0 + (o.h ?? pb.h));
  const keep = { zb: pb.zb, occ: pb.occ, emis: pb.emis, nx: pb.nx, ny: pb.ny };
  /** @type {RoomPx} */ const q = { surf: 0, s: 1, b: 0, X: 0, Y: 0, z: 0, nx: 0, ny: 0, px: 1, pb: 1 };
  pb.occ = (o.occ ?? 0) & 255; pb.emis = (o.emis ?? pb.emis) & 255;
  let n = 0;
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    room.at(x, y, q);
    if (q.surf === SURF.NONE) continue;
    const c = fn(q, x, y);
    if (c === undefined || c < 0) continue;
    const zb = Math.round(q.z * 255) + (o.dz ? Math.round(o.dz(q)) : 0);
    pb.zb = zb < 1 ? 1 : zb > 254 ? 254 : zb;
    pb.nx = Math.round(q.nx * 127 + 128); pb.ny = Math.round(q.ny * 127 + 128);
    pb.put(x, y, c);
    n++;
  }
  pb.zb = keep.zb; pb.occ = keep.occ; pb.emis = keep.emis; pb.nx = keep.nx; pb.ny = keep.ny;
  return n;
}

/**
 * A FAN of beams from a near opening (a window or a door close to the viewer: its beams spread, they are not
 * parallel stripes). Each beam leaves the opening at one of n evenly spaced points (between the glazing bars) along
 * the direction from a virtual source behind the opening through that point (the sun is far, but the opening is
 * near and wide: a source a few hundred px away gives the fan a photo shows). Writes n records of 6 numbers into out:
 * x0, y0 (on the opening), x1, y1 (len px further), r0, r1 (half widths, r1 = r0 · spread) — feed them to fx.plume
 * (scenes.md §8.27). Pure: no allocation.
 * @param {Float32Array | number[]} out ≥ 6·n
 * @param {{ x: number, y: number, w: number, h: number }} win the opening (screen px)
 * @param {ArrayLike<number>} src the virtual source (screen px, outside the frame, behind the opening)
 * @param {number} len px @param {number} n beams
 * @param {{ along?: 'h' | 'v' | 'diag', spread?: number, fill?: number }} [o] along: which way the beams are spread
 *   over the opening ('diag': corner to corner, default) · spread r1 / r0 (1.6) · fill: share of the slot a beam is
 *   wide (0.7; the rest is the bar's shadow)
 * @returns {number} n
 */
export function shaftFan(out, win, src, len, n, o = {}) {
  const along = o.along ?? 'diag', spread = o.spread ?? 1.6, fill = o.fill ?? 0.7;
  const slot = along === 'h' ? win.w / n : along === 'v' ? win.h / n : Math.hypot(win.w, win.h) / n;
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n;
    const px = along === 'v' ? win.x + win.w / 2 : win.x + u * win.w;
    const py = along === 'h' ? win.y + win.h / 2 : win.y + u * win.h;
    const dx = px - src[0], dy = py - src[1], l = Math.hypot(dx, dy) || 1;
    const r0 = Math.max(1, slot * fill * 0.5);
    out[k * 6] = px; out[k * 6 + 1] = py;
    out[k * 6 + 2] = px + (dx / l) * len; out[k * 6 + 3] = py + (dy / l) * len;
    out[k * 6 + 4] = r0; out[k * 6 + 5] = r0 * spread;
  }
  return n;
}
