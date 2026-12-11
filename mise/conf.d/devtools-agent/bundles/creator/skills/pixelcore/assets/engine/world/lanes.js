// @ts-check
// world/lanes — DEPTH LANES: per-frame actors that live at more than one depth (a walker on a far road, a cart that
// passes behind a prop, a figure that steps from the play plane onto a background ledge). A lane is a depth (z), the
// parallax it scrolls with and a size step; laneAt gives the WORLD px to draw at this frame so the actor sits on its
// lane px at any camera (world/camera.js liveFromLayer), and the z byte for batch.styleZ(style, pos.zb).
//
//   const road = createLane({ layer: stack.layers[2] });            // z, parallax (and offset) of that layer
//   const front = createLane({ z: Z.FRONT }), back = createLane({ z: Z.PROP + 0.02 });   // before / behind a prop
//   laneAt(pos, road, cartX, 212, r.camera);  b.styleZ(S_CART, pos.zb);  drawCart(b, pos.x, pos.y, pos.scale);
//   laneWalk(tmp, front, road, u);  laneAt(pos, tmp, x, y, r.camera);   // u 0 → 1: walking into depth
//
// On the play band, "in front of" or "behind" a prop is only z (FRONT … PROP): no parallax, no scale. A walk that
// leaves the play band crosses the back of it (depth.behind) and the first parallax step in ONE frame (at u = 0.5:
// z jumps from the wall to the first background z, the parallax switches with it): hide that frame behind an occluder
// or cut on it, and when `side` flips re-express the position on the new lane with laneFrom (the world px stays put).
// Sizes move in whole steps (1, 0.75, 0.5): a figure drawn from pixel primitives has no in-between sizes.
// An actor behind the play plane is drawn per frame, so it is not part of the rigid background: give it flat, unlit
// styles in the tones of its layer (stack.tone) and draw it at that layer's z so fog and nearer layers treat it alike.

import { DEPTH, zToByte } from '../gfx/depth.js';
import { liveFromLayer, liveToLayer } from './camera.js';

/** the size steps of a lane, large → small */
export const LANE_SCALES = Object.freeze([1, 0.75, 0.5]);
/** The size step nearest s. @param {number} s */
export const laneScale = (s) => (s >= 0.875 ? 1 : s >= 0.625 ? 0.75 : 0.5);

/** @typedef {{ z: number, zb: number, px: number, py: number, scale: number, ox: number, oy: number, behind: boolean,
 *   side: 0 | 1 }} Lane   zb = depth byte for batch.styleZ · px, py parallax · ox, oy the layer's own offset ·
 *   behind: past the play band · side: laneWalk only (0 = on a's lane, 1 = on b's) */
/** @typedef {{ x: number, y: number, z?: number, zb?: number, scale?: number }} LanePos */

const P2 = new Float32Array(2);

/**
 * @param {{ z?: number, parallax?: number | ArrayLike<number>, scale?: number,
 *   layer?: { z: number, parallax?: number | ArrayLike<number>, x?: number, y?: number } | null }} [o]
 *   z (default the layer's, else ACTOR) · parallax (default the layer's, else the depth model's for that z) ·
 *   scale (default 1 on the play band and in front, else the step nearest the parallax)
 * @param {import('../gfx/depth.js').DepthModel} [depth]
 * @returns {Lane}
 */
export function createLane(o = {}, depth = DEPTH) {
  const L = o.layer || null, z = o.z ?? (L ? L.z : depth.Z.ACTOR), p = o.parallax ?? (L && L.parallax != null ? L.parallax : depth.parallaxOf(z));
  const px = typeof p === 'number' ? p : p[0], py = typeof p === 'number' ? p : p[1], behind = z > depth.behind;
  return { z, zb: zToByte(z), px, py, scale: laneScale(o.scale ?? (behind ? px : 1)), ox: (L && L.x) || 0, oy: (L && L.y) || 0, behind, side: 0 };
}

/**
 * Lane px → the world px to draw at THIS frame (plus the lane's z, z byte and scale). No allocation: writes `out`.
 * @template {LanePos} O
 * @param {O} out @param {Lane} lane @param {number} lx @param {number} ly lane px (the layer's px for a layer lane)
 * @param {{ x: number, y: number }} camera the frame's camera (r.camera)
 * @returns {O}
 */
export function laneAt(out, lane, lx, ly, camera) {
  P2[0] = lane.px; P2[1] = lane.py;
  liveFromLayer(out, lx + lane.ox, ly + lane.oy, P2, camera);
  out.z = lane.z; out.zb = lane.zb; out.scale = lane.scale;
  return out;
}

/**
 * World px → the lane px under it THIS frame (the inverse of laneAt). No allocation.
 * @template {{ x: number, y: number }} O
 * @param {O} out @param {Lane} lane @param {number} wx @param {number} wy @param {{ x: number, y: number }} camera
 * @returns {O}
 */
export function laneFrom(out, lane, wx, wy, camera) {
  P2[0] = lane.px; P2[1] = lane.py;
  liveToLayer(out, wx, wy, P2, camera);
  out.x -= lane.ox; out.y -= lane.oy;
  return out;
}

/**
 * The lane of an actor u of the way from lane a to lane b, written into `out` (a Lane: createLane() once, reuse).
 * z moves evenly while both lanes are on one side of the play band's back; across it, it runs to the wall over
 * u 0 … 0.5, jumps, and runs on from the first background z. Parallax and offset are a's below 0.5 and b's from
 * 0.5 (`side`). scale is the size step nearest the mix.
 * @param {Lane} out @param {Lane} a @param {Lane} b @param {number} u 0..1
 * @param {import('../gfx/depth.js').DepthModel} [depth]
 * @returns {Lane}
 */
export function laneWalk(out, a, b, u, depth = DEPTH) {
  const t = u <= 0 ? 0 : u >= 1 ? 1 : u, s = t < 0.5 ? a : b;
  let z = a.z + (b.z - a.z) * t;
  if (a.behind !== b.behind) {
    const ea = a.behind ? depth.bgStart : depth.playMax, eb = b.behind ? depth.bgStart : depth.playMax;
    z = t < 0.5 ? a.z + (ea - a.z) * (t * 2) : eb + (b.z - eb) * (t * 2 - 1);
  }
  out.z = z; out.zb = zToByte(z); out.behind = z > depth.behind;
  out.px = s.px; out.py = s.py; out.ox = s.ox; out.oy = s.oy; out.side = t < 0.5 ? 0 : 1;
  out.scale = laneScale(a.scale + (b.scale - a.scale) * t);
  return out;
}
