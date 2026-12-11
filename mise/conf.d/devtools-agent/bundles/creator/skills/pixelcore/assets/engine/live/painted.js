// @ts-check
// live/painted — painted art that MOVES: a hull, an envelope, a lift cage, a row of cloud billows painted once with
// the paint kits (buildHull, buildCanvas, heapMass ... into a sprite, or lifted out of the baked layer itself) and
// then moved in whole px inside the baked layer it belongs to. The batch draws primitives only; a painted body has
// normals, depth, occluder and emissive bytes per pixel, so it lives where those live: in the layer's own buffer.
//
//   const art = createSprite(160, 90, { z: Z.WALL, occ: 0 });  buildCanvas(art, ...);          // paint once
//   const env = createPainted({ layer: baked.buffers.surface, name: 'surface', art, x: 436, y: 230 });
//   const ship = life.add(createBobber({ x: 436, y: 230, shape: 'none', bob: { amp: 2 } }));
//   ship.carry(env, 0, 0);                                    // or createBobber({ ..., art: { layer, name, art } })
//   // frame: life.lights(r) calls kit.sync(r) for every kit: the changed rect is composed and re-uploaded
//
//   liftArt(layer, x, y, w, h, o)   cut what the bake painted in a rect out of the layer, as a sprite to move
//   createPainted(o)                the sprite as a LiveKit: moveTo / follow / carried; tiltTo (whole-px shear); flip
//   createRowDrift(o)               bands of a baked layer (billow rows, far water rows) that slide at their own speeds
//   turnArt(art, deg, pivot, o)     the art turned about a pivot, as new art (its outline, rim and lines re-drawn on
//                                   the px grid, no new colours, normals turned with it)
//   createPart(o)                   art with a PIVOT and a PARENT: turns in pre-turned steps, follows with a spring, carries
//   createWarp(o)                   painted px moved by a FIELD (live/field.js) in whole-px rows or columns, one edge pinned
//
// PARTS AND WARPS: how any painted thing moves without a kit named after it. Cut the thing into the pieces that move
// against each other (paint each into its own createSprite, or liftArt them out of the bake), give each piece the px
// it turns about and the piece it hangs from, and drive the angles (turnTo from a motion, follow a field with a
// spring). What bends instead of turning (cloth, a membrane, fronds, a hanging mass, a reflection band) is one piece
// under createWarp: its rows or columns shift by a field, the pinned edge stays where it is painted.
//
// How: the kit keeps the layer px UNDER the art. When its whole-px place changes it puts them back, saves the px
// under the new place and writes the art there (PixelBuf rule by default: the nearer or equal z byte wins), then
// hands the renderer the changed rectangle (r.updateLayerRect: one texSubImage2D; the cast mask follows by rect).
// Between two whole-px places nothing is written or uploaded: a body bobbing 2 px costs a handful of rect uploads a
// second. Several painted kits may overlap on one layer: they are composed in the order they were made, and a kit
// that moves under or over another re-composes both.
//
// Rules this kit keeps: every place is a whole px of the layer's own buffer, so on a background layer the art
// scrolls, is lit, hazed and fogged exactly as the layer is (rigid: it IS the layer); its motion is a function of
// scene time or of its carrier, never of the camera. Coordinates are the kit coordinates of live/core.js: world px
// on the play plane (the layer's own x / y offset is taken off), the layer's own px with `plane`. A carried kit
// takes its carrier's plane: give the carrier `plane: createPlane({ layer })` for a body behind the play plane.
// On the play layer art with occ >= 128 casts and blocks light as any wall does; under a low sun paint a big body
// with occ OCC_CAST (gfx/pixelbuf.js: it keeps its own light and throws a short shadow), or occ 0 for none: at occ 255
// it would shade itself and what stands behind it. update() allocates nothing; compose() and sync()
// allocate nothing (rects live in typed arrays, copies are loops).

import { PixelBuf } from '../gfx/pixelbuf.js';
import { zToByte } from '../gfx/depth.js';
import { scaleOf } from '../core/scale.js';
import { onPlane, CT, CLOOP } from './core.js';

/** @typedef {import('./core.js').LiveKit} LiveKit @typedef {import('./core.js').LiveCtx} LiveCtx
 * @typedef {{ albedo: Uint8Array, aux: Uint8Array, w?: number, h?: number, width?: number, height?: number, x?: number,
 *   y?: number, name?: string }} LayerLike   a PixelBuf (bakeScene's buffers[name]) or a BakedLayer
 * @typedef {{ w: number, h: number, albedo: Uint8Array, aux: Uint8Array }} ArtLike   a PixelBuf / createSprite */

const TAU = Math.PI * 2;
const WARP_PINS = ['top', 'bottom', 'left', 'right', 'ends', 'none'];
/** what this module has said on the console (each notice once a page) */
const SAID = { stretch: 0, cadence: 0, flat: 0 };
/** the share of a part's art that carries no normal from which a steady turn is said to show one tone (flatNotice) */
const FLAT_ART = 0.6;
const M_Z = 0, M_OVER = 1, M_UNDER = 2, MODES = { z: M_Z, over: M_OVER, under: M_UNDER };
const PEND = 16;   // dirty rects kept per layer before they are merged into one

/** one moving thing in a layer: its footprint now (c*) and wanted (w*), the px under it, how to write it
 * @typedef {{ cx: number, cy: number, wx: number, wy: number, fw: number, fh: number, on: boolean, live: boolean,
 *   uA: Uint32Array | Uint8Array, uU: Uint32Array | Uint8Array, changed: () => boolean, commit: () => void,
 *   draw: (S: any) => void, mark: number }} Item */

/** @type {WeakMap<Uint8Array, any>} */
const STAGES = new WeakMap();

/** the material bytes of a layer or of art (2 per px: id, ao), or null @returns {Uint8Array | null} */
const matOf = (/** @type {any} */ b, /** @type {number} */ w, /** @type {number} */ h) => (b && b.mat instanceof Uint8Array && b.mat.length >= w * h * 2 ? b.mat : null);

/** The compositor of one layer buffer (shared by every painted kit of that layer). @param {LayerLike} layer */
function stageOf(layer) {
  const A = layer && layer.albedo, U = layer && layer.aux, W = layer ? (layer.w ?? layer.width ?? 0) | 0 : 0, H = layer ? (layer.h ?? layer.height ?? 0) | 0 : 0;
  if (!(A instanceof Uint8Array) || !(U instanceof Uint8Array) || W <= 0 || H <= 0 || A.length < W * H * 4) {
    throw new Error('painted: `layer` needs { albedo, aux, w, h } (a PixelBuf: bakeScene().buffers[name], or a BakedLayer)');
  }
  let S = STAGES.get(A);
  if (S) return S;
  const wide = A.byteOffset % 4 === 0 && U.byteOffset % 4 === 0, k = wide ? 1 : 4;
  // save / restore copy whole px: 32-bit words when the arrays allow it (they do for every PixelBuf)
  const A4 = wide ? new Uint32Array(A.buffer, A.byteOffset, W * H) : A, U4 = wide ? new Uint32Array(U.buffer, U.byteOffset, W * H) : U;
  /** @type {Item[]} */ const items = [];
  const pend = new Int32Array(PEND * 4);
  /** copy the footprint (x, y, fw, fh), clipped to the layer, between the layer and an item's `under` buffers */
  const swap = (/** @type {Item} */ it, /** @type {boolean} */ save) => {
    const x0 = Math.max(0, it.cx), y0 = Math.max(0, it.cy), x1 = Math.min(W, it.cx + it.fw), y1 = Math.min(H, it.cy + it.fh), uA = it.uA, uU = it.uU;
    for (let y = y0; y < y1; y++) {
      let l = (y * W + x0) * k, u = ((y - it.cy) * it.fw + (x0 - it.cx)) * k;
      const e = l + (x1 - x0) * k;
      if (save) for (; l < e; l++, u++) { uA[u] = A4[l]; uU[u] = U4[l]; }
      else for (; l < e; l++, u++) { A4[l] = uA[u]; U4[l] = uU[u]; }
    }
    // the material bytes [id, ao] of the layer (gfx/pixelbuf.js `mat`), when it has them, travel the same way
    const M = matOf(layer, W, H), X = /** @type {any} */ (it);
    if (!M || (!save && !X.uM)) { if (save) X.uM = null; return; }
    if (save && (!X.uM || X.uM.length < it.fw * it.fh * 2)) X.uM = new Uint8Array(it.fw * it.fh * 2);
    const uM = X.uM;
    for (let y = y0; y < y1; y++) {
      let l = (y * W + x0) * 2, u = ((y - it.cy) * it.fw + (x0 - it.cx)) * 2;
      const e = l + (x1 - x0) * 2;
      if (save) for (; l < e; l++, u++) uM[u] = M[l]; else for (; l < e; l++, u++) M[l] = uM[u];
    }
  };
  const note = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => {
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
    if (x1 <= x0 || y1 <= y0) return;
    if (S.pending === PEND) {                                  // full: one rect round them all
      let ax = x0, ay = y0, bx = x1, by = y1;
      for (let i = 0; i < PEND * 4; i += 4) { ax = Math.min(ax, pend[i]); ay = Math.min(ay, pend[i + 1]); bx = Math.max(bx, pend[i] + pend[i + 2]); by = Math.max(by, pend[i + 1] + pend[i + 3]); }
      pend[0] = ax; pend[1] = ay; pend[2] = bx - ax; pend[3] = by - ay; S.pending = 1;
      return;
    }
    const q = S.pending++ * 4;
    pend[q] = x0; pend[q + 1] = y0; pend[q + 2] = x1 - x0; pend[q + 3] = y1 - y0;
  };
  const meet = (/** @type {number} */ ax, /** @type {number} */ ay, /** @type {Item} */ a, /** @type {number} */ bx, /** @type {number} */ by, /** @type {Item} */ b) =>
    ax < bx + b.fw && bx < ax + a.fw && ay < by + b.fh && by < ay + a.fh;
  S = {
    A, U, W, H, items, pend, pending: 0, k,
    /** the layer's material bytes now (null: it has none) @returns {Uint8Array | null} */
    get M() { return matOf(layer, W, H); },
    /** a fresh `under` buffer for a footprint @param {number} n px */
    under: (/** @type {number} */ n) => (wide ? new Uint32Array(n) : new Uint8Array(n * 4)),
    /**
     * Bring the layer's CPU arrays up to date: every item whose place or look changed (and every item it lies under
     * or over) is taken out, last made first, and written again in the order they were made. Returns the number of
     * items written; the changed rects wait in `pend` for upload().
     */
    flush() {
      let any = 0;
      for (let i = 0; i < items.length; i++) { const it = items[i]; it.mark = it.on !== it.live || (it.live && it.changed()) ? 1 : 0; any += it.mark; }
      if (!any) return 0;
      for (let grew = true; grew;) {
        grew = false;
        for (let j = 0; j < items.length; j++) {
          const b = items[j];
          if (b.mark || !b.on) continue;
          for (let i = 0; i < items.length && !b.mark; i++) {
            const a = items[i];
            if (a.mark && ((a.on && meet(a.cx, a.cy, a, b.cx, b.cy, b)) || (a.live && meet(a.wx, a.wy, a, b.cx, b.cy, b)))) { b.mark = 1; grew = true; }
          }
        }
      }
      for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (it.mark && it.on) { swap(it, false); note(it.cx, it.cy, it.fw, it.fh); it.on = false; } }
      let n = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it.mark || !it.live) continue;
        it.commit(); it.cx = it.wx; it.cy = it.wy;
        swap(it, true); it.draw(S); it.on = true; n++;
        note(it.cx, it.cy, it.fw, it.fh);
      }
      for (let i = items.length - 1; i >= 0; i--) if (!items[i].live && !items[i].on) items.splice(i, 1);
      return n;
    },
    /**
     * Take every item out of the layer (the px under each come back, last made first), so the arrays hold the bake
     * alone; the next flush() writes them all again. For a kit that must READ the layer as it was baked (createRowDrift
     * lifts its rows out of it: art already on the stage must not be lifted with them).
     */
    lift() {
      for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (it.on) { swap(it, false); note(it.cx, it.cy, it.fw, it.fh); it.on = false; } }
    },
    /** hand the renderer the rects that changed since the last upload @param {any} r @param {string} name */
    upload(r, name) {
      if (!S.pending || !r || typeof r.updateLayerRect !== 'function') return 0;
      const n = S.pending;
      for (let i = 0, q = 0; i < n; i++, q += 4) r.updateLayerRect(name, pend[q], pend[q + 1], pend[q + 2], pend[q + 3]);
      S.pending = 0;
      return n;
    },
  };
  STAGES.set(A, S);
  return S;
}

/**
 * Cut a rect of a baked layer out as a sprite: what the bake painted there (a hull with its cabin and rails, a row
 * of billows) becomes art that createPainted can move. Only px whose depth lies in `z` ([near, far], 0..1) and that
 * `where(x, y, zByte)` accepts are taken; they are erased from the layer unless `keep`. Coordinates are the layer
 * buffer's own px. Returns a PixelBuf (paint on it further if you like).
 * @param {LayerLike} layer @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {{ z?: ArrayLike<number>, where?: (x: number, y: number, zb: number) => boolean, keep?: boolean }} [o]
 * @returns {PixelBuf}
 */
export function liftArt(layer, x, y, w, h, o = {}) {
  const A = layer.albedo, U = layer.aux, W = (layer.w ?? layer.width ?? 0) | 0, H = (layer.h ?? layer.height ?? 0) | 0;
  x = Math.round(x); y = Math.round(y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const art = new PixelBuf(w, h), z0 = o.z ? zToByte(Math.min(o.z[0], o.z[1])) : 1, z1 = o.z ? zToByte(Math.max(o.z[0], o.z[1])) : 255;
  const LM = matOf(layer, W, H), AM = LM ? (/** @type {any} */ (art).mat = new Uint8Array(w * h * 2)) : null;
  for (let j = 0; j < h; j++) {
    const ly = y + j;
    if (ly < 0 || ly >= H) continue;
    for (let i = 0; i < w; i++) {
      const lx = x + i;
      if (lx < 0 || lx >= W) continue;
      const s = (ly * W + lx) * 4, zb = U[s];
      if (zb === 0 || zb < z0 || zb > z1 || (o.where && !o.where(lx, ly, zb))) continue;
      const d = (j * w + i) * 4;
      art.albedo[d] = A[s]; art.albedo[d + 1] = A[s + 1]; art.albedo[d + 2] = A[s + 2]; art.albedo[d + 3] = A[s + 3];
      art.aux[d] = zb; art.aux[d + 1] = U[s + 1]; art.aux[d + 2] = U[s + 2]; art.aux[d + 3] = U[s + 3];
      if (LM && AM) { AM[d >> 1] = LM[s >> 1]; AM[(d >> 1) + 1] = LM[(s >> 1) + 1]; if (!o.keep) LM[s >> 1] = LM[(s >> 1) + 1] = 0; }
      if (!o.keep) { A[s] = A[s + 1] = A[s + 2] = A[s + 3] = 0; U[s] = U[s + 1] = 0; U[s + 2] = U[s + 3] = 128; }
    }
  }
  return art;
}

/** write one art px into the layer (mode: z-test / over / under; zb >= 0 re-depths it; flip mirrors the normal);
 *  M / sM: the material bytes of the layer and of the art (either may be null: art without them is material 0) */
function put(/** @type {Uint8Array} */ A, /** @type {Uint8Array} */ U, /** @type {number} */ d, /** @type {Uint8Array} */ sA, /** @type {Uint8Array} */ sU, /** @type {number} */ s, /** @type {number} */ mode, /** @type {number} */ zb, /** @type {boolean} */ flip, /** @type {Uint8Array | null} */ M = null, /** @type {Uint8Array | null} */ sM = null) {
  const sz = sU[s];
  if (sz === 0) return;
  const z = zb > 0 ? zb : sz, dz = U[d];
  if (dz !== 0 && (mode === M_UNDER || (mode === M_Z && dz < z))) return;
  A[d] = sA[s]; A[d + 1] = sA[s + 1]; A[d + 2] = sA[s + 2]; A[d + 3] = sA[s + 3];
  U[d] = z; U[d + 1] = sU[s + 1]; U[d + 2] = flip ? (sU[s + 2] === 0 ? 255 : 256 - sU[s + 2]) : sU[s + 2]; U[d + 3] = sU[s + 3];
  if (M !== null) { const m = d >> 1; if (sM !== null) { M[m] = sM[s >> 1]; M[m + 1] = sM[(s >> 1) + 1]; } else M[m] = M[m + 1] = 0; }
}

/**
 * Painted art as a LiveKit. `art`: a PixelBuf painted once (createSprite + the paint kits, or liftArt). `layer`: the
 * buffer it lives in (bakeScene().buffers[name], or a BakedLayer) and `name` that layer's name in r.setLayers. The
 * art's `anchor` px (default its centre, floored) sits at (x, y). It moves by `moveTo(x, y)`, by `follow` (anything
 * with `pos`, a [x, y] array or { x, y }, read every tick, + `dx`, `dy`), or carried: `drifter.carry(painted, dx, dy)`,
 * `bobber.carry(...)`, `hanger`, a floater — every carrier moves a kit that has moveTo, hands it its plane and its
 * facing (`flip: false` keeps the art's face). `mode`: 'z' (default: nearer or equal depth wins, as PixelBuf paints),
 * 'over' (the art replaces what is there), 'under' (only where the layer is empty: an envelope behind its rigging).
 * `z`: draw every art px at this depth instead of its own. `tiltTo(slope)` rocks it by shearing columns in whole px
 * about the anchor, at most `tilt` px at the ends (0 = off; the collision of a deck on it stays flat).
 * Made BEFORE r.setLayers the art is part of the first upload; made after, the first sync uploads its rect.
 * @param {{ layer: LayerLike, name?: string, art: ArtLike, x?: number, y?: number, anchor?: ArrayLike<number>,
 *   mode?: 'z'|'over'|'under', z?: number, tilt?: number, flip?: boolean, follow?: any, dx?: number, dy?: number,
 *   pad?: number, plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} o
 * @returns {LiveKit & { pos: Float32Array, at: Int32Array, w: number, h: number, art: ArtLike, slope: number,
 *   moveTo: (x: number, y: number) => void, tiltTo: (slope: number) => void, setFace: (face: number) => void,
 *   compose: () => number, sync: (r: any, ctx?: LiveCtx) => void, remove: () => void, uploads: number }}
 */
export function createPainted(o) {
  const S = stageOf(o.layer), name = o.name ?? o.layer.name ?? '';
  if (!name) throw new Error('createPainted: `name` is needed (the layer\'s name in r.setLayers: the renderer re-uploads the changed rect by it)');
  const art = o.art;
  if (!art || !(art.albedo instanceof Uint8Array) || !(art.aux instanceof Uint8Array) || !(art.w > 0) || !(art.h > 0)) throw new Error('createPainted: `art` needs { w, h, albedo, aux } (createSprite / liftArt)');
  const w = art.w | 0, h = art.h | 0, ax = Math.round(o.anchor ? o.anchor[0] : Math.floor(w / 2)), ay = Math.round(o.anchor ? o.anchor[1] : Math.floor(h / 2));
  const mode = MODES[o.mode ?? 'z'] ?? M_Z, zb = o.z !== undefined ? zToByte(o.z) : 0, sh = Math.max(0, Math.round(o.tilt ?? 0)), canFlip = o.flip !== false;
  const lox = (o.layer.x ?? 0) | 0, loy = (o.layer.y ?? 0) | 0, pad = o.pad ?? 2;
  const follow = o.follow ? (o.follow.pos ? o.follow.pos : o.follow) : null, fArr = !!follow && typeof follow.length === 'number', fdx = o.dx ?? 0, fdy = o.dy ?? 0;
  const R = new Float32Array([o.x ?? 0, o.y ?? 0]), P = new Float32Array(2), at = new Int32Array(2), stat = new Float32Array(2), bounds = new Float32Array(4);
  // wanted look (slope in 1/4096 px per px, flip) and the look that is in the layer now; the column steps of the shear
  const LK = new Int32Array(4), WS = 0, WF = 1, CS = 2, CF = 3, col = new Int8Array(w);
  const fit = () => {
    const pl = /** @type {any} */ (kit).plane, fa = LK[WF] ? w - 1 - ax : ax;   // a mirrored art keeps its anchor px where the kit is
    at[0] = Math.round(P[0]) - fa - (pl ? 0 : lox); at[1] = Math.round(P[1]) - ay - (pl ? 0 : loy);
    bounds[0] = Math.round(P[0]) - fa - pad; bounds[1] = Math.round(P[1]) - ay - sh - pad; bounds[2] = w + pad * 2; bounds[3] = h + (sh + pad) * 2;
    item.wx = at[0]; item.wy = at[1] - sh;
  };
  /** @type {Item} */
  const item = {
    cx: 0, cy: 0, wx: 0, wy: 0, fw: w, fh: h + sh * 2, on: false, live: true, mark: 0, uA: S.under(w * (h + sh * 2)), uU: S.under(w * (h + sh * 2)),
    changed: () => item.wx !== item.cx || item.wy !== item.cy || LK[WS] !== LK[CS] || LK[WF] !== LK[CF],
    commit() {
      LK[CS] = LK[WS]; LK[CF] = LK[WF];
      const fa = LK[CF] ? w - 1 - ax : ax;                       // the shear is per column of the footprint, about the anchor
      for (let c = 0; c < w; c++) col[c] = sh ? Math.max(-sh, Math.min(sh, Math.round(((c - fa) * LK[CS]) / 4096))) : 0;
    },
    draw(/** @type {any} */ St) {
      const A = St.A, U = St.U, W = St.W, H = St.H, sA = art.albedo, sU = art.aux, flip = LK[CF] !== 0, x0 = item.cx, y0 = item.cy + sh;
      const M = St.M, sM = M ? matOf(art, w, h) : null;
      for (let c = 0; c < w; c++) {
        const lx = x0 + c, sc = flip ? w - 1 - c : c, sy = col[c];
        if (lx < 0 || lx >= W) continue;
        for (let r = 0; r < h; r++) {
          const ly = y0 + r + sy;
          if (ly < 0 || ly >= H) continue;
          put(A, U, (ly * W + lx) * 4, sA, sU, (r * w + sc) * 4, mode, zb, flip, M, sM);
        }
      }
    },
  };
  let uploads = 0;
  const kit = {
    kind: 'painted', bounds, count: 1, reactive: false, stat, pos: P, at, w, h, art,
    /** its place is its carrier's or a function of scene time: stepped when culled too */
    always: true,
    /** @type {import('./core.js').Plane | null | undefined} */ plane: undefined,
    /** the tilt asked for, px of y per px of x (+ = the +x end lower) */
    get slope() { return LK[WS] / 4096; },
    /** rect uploads handed to a renderer so far */
    get uploads() { return uploads; },
    /** Put the art's anchor at (x, y) (kit coordinates; rounded when it is written). */
    moveTo(/** @type {number} */ x, /** @type {number} */ y) { P[0] = x; P[1] = y; fit(); },
    /** Rock it: px of y per px of x about the anchor, held to `tilt` px at the far end. @param {number} slope */
    tiltTo(slope) { kit.tiltQ(Math.round((slope || 0) * 4096)); },
    /** The same in 1/4096 px per px (what a carrier calls: an int crosses the call unboxed). @param {number} q */
    tiltQ(q) { const m = Math.round((sh * 4096) / Math.max(1, Math.max(ax, w - 1 - ax))); LK[WS] = q < -m ? -m : q > m ? m : q | 0; },
    /** -1 mirrors the art about its anchor column (a carrier calls it with its facing). @param {number} face */
    setFace(face) { LK[WF] = canFlip && face < 0 ? 1 : 0; fit(); },
    /** @param {number} _dt @param {LiveCtx} _ctx */
    update(_dt, _ctx) {
      const x0 = at[0], y0 = at[1];
      if (follow) { P[0] = (fArr ? follow[0] : follow.x) + fdx; P[1] = (fArr ? follow[1] : follow.y) + fdy; }
      fit();
      stat[0] = Math.abs(at[0] - x0) + Math.abs(at[1] - y0);
    },
    /** Write the layer's CPU arrays now (sync does it; call it yourself without a renderer). Returns the items written. */
    compose() { fit(); return S.flush(); },
    /** Compose and hand the renderer what changed. life.lights(r) calls it for every kit, in view or not. @param {any} r */
    sync(r) { fit(); S.flush(); uploads += S.upload(r, name); },
    /** Take the art out of the layer for good (the px under it come back). */
    remove() { item.live = false; S.flush(); },
    reset() { P[0] = R[0]; P[1] = R[1]; LK[WS] = 0; LK[WF] = 0; stat[0] = stat[1] = 0; fit(); },
  };
  S.items.push(item);
  onPlane(/** @type {any} */ (kit), o.plane, P);
  kit.reset();
  S.flush();
  return /** @type {any} */ (kit);
}

/**
 * Rows of a baked layer that slide: each row { y, h, speed } is lifted out of the layer (px in its `z` band, or all
 * of the band x .. x + w) and written back shifted by round(speed * t) px, wrapping — a floor of heaps whose billow rows
 * creep past each other, far water whose bands drift, so a large painted mass is never dead. Speeds are px/s in the
 * layer's own px (- = toward -x; default 1, 1.75, 2.5 ... down the list at 640 x 360, following the frame); rows that differ by 1..3 px/s read as one mass in slow relative motion. `tile`:
 * 'mirror' (default) lays the row down as strip + its mirror image, seamless for any painting whose light is the
 * engine's (normals are mirrored; light BAKED into the albedo would flip on the mirrored half: use 'repeat' and
 * paint the row to tile at w). Rows that overlap in y must be told apart by `z` and listed far to near. Closed-form
 * in scene time; in a loop every row does a whole number of periods, or shuttles when it is too slow for one.
 * Rigid: the rows are the layer's own px, moved by time alone. Options as createPainted (`layer`, `name`, `plane`).
 * `field`: a Field (live/field.js) read on top of the drift: every row is also pushed by the field's held sideways
 * shift at the row's own middle, x `gain` whole (1): a gust that runs through the rows, a swell, a pulse that passes.
 * @param {{ layer: LayerLike, name?: string, x?: number, w?: number, tile?: 'mirror'|'repeat', field?: any, gain?: number,
 *   rows: Array<{ y: number, h: number, speed?: number, z?: ArrayLike<number>, phase?: number }>,
 *   plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} o
 * @returns {LiveKit & { offsets: Int32Array, compose: () => number, sync: (r: any, ctx?: LiveCtx) => void, remove: () => void }}
 */
export function createRowDrift(o) {
  const S = stageOf(o.layer), name = o.name ?? o.layer.name ?? '';
  if (!name) throw new Error('createRowDrift: `name` is needed (the layer\'s name in r.setLayers)');
  if (!o.rows || !o.rows.length) throw new Error('createRowDrift: `rows` needs at least one { y, h, speed }');
  const x = Math.max(0, Math.round(o.x ?? 0)), w = Math.max(2, Math.min(S.W - x, Math.round(o.w ?? S.W - x))), mirror = (o.tile ?? 'mirror') !== 'repeat', P = mirror ? w * 2 : w;
  const RK = scaleOf(/** @type {any} */ (o).unit ?? /** @type {any} */ (o.layer)).k;   // default speeds follow the frame (core/scale.js)
  const n = o.rows.length, offsets = new Int32Array(n), cur = new Int32Array(n).fill(0x7fffffff), sp = new Float64Array(n), ph = new Float64Array(n);
  const LS = new Float64Array(n * 2 + 1).fill(-1), stat = new Float32Array(2);
  /** @type {Item[]} */ const items = [];
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const row = o.rows[i], ry = Math.max(0, Math.round(row.y)), rh = Math.max(1, Math.min(S.H - ry, Math.round(row.h)));
    S.lift();                                                   // what is on the stage (painted art, the rows before this one) must not be lifted with the row
    const strip = liftArt(o.layer, x, ry, w, rh, { z: row.z });
    sp[i] = row.speed ?? (1 + 0.75 * i) * RK; ph[i] = Math.round((row.phase ?? 0) * P);
    y0 = Math.min(y0, ry); y1 = Math.max(y1, ry + rh);
    /** @type {Item} */
    const item = {
      cx: x, cy: ry, wx: x, wy: ry, fw: w, fh: rh, on: false, live: true, mark: 0, uA: S.under(w * rh), uU: S.under(w * rh),
      changed: () => cur[i] !== offsets[i],
      commit() { cur[i] = offsets[i]; },
      draw(/** @type {any} */ St) {
        const A = St.A, U = St.U, W = St.W, sA = strip.albedo, sU = strip.aux, off = ((cur[i] % P) + P) % P, M = St.M, sM = M ? matOf(strip, w, rh) : null;
        for (let c = 0; c < w; c++) {
          let s = c - off; if (s < 0) s += P;
          const flip = s >= w, sc = flip ? P - 1 - s : s;
          for (let r = 0; r < rh; r++) put(A, U, ((ry + r) * W + x + c) * 4, sA, sU, (r * w + sc) * 4, M_Z, 0, flip, M, sM);
        }
      },
    };
    items.push(item); S.items.push(item);
  }
  /** every row's whole-px offset at scene time (loop: whole periods, or a shuttle) */
  const place = (/** @type {Float64Array} */ v) => {
    const t = v[CT], T = v[CLOOP];
    if (T !== LS[n * 2]) {
      LS[n * 2] = T;
      for (let i = 0; i < n; i++) {
        const k = T > 0 ? Math.round((sp[i] * T) / P) : 0;
        LS[i * 2] = T > 0 ? (k * P) / T : sp[i]; LS[i * 2 + 1] = T > 0 && k === 0 ? (sp[i] * T) / TAU : 0;
      }
    }
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const u = ph[i] + LS[i * 2] * t + (LS[i * 2 + 1] !== 0 ? LS[i * 2 + 1] * Math.sin((TAU * t) / T) : 0);
      let q = Math.round(u);
      // a FIELD on top of the drift: the row's whole-px sideways push at its own middle, as the field holds it
      if (field) { field.rows(mid[i], 1, fx, FR); q += FR[0] * fgain; }
      if (q !== offsets[i]) { moved += Math.abs(q - offsets[i]); offsets[i] = q; }
    }
    stat[0] = moved;
  };
  /** @type {any} */ const field = /** @type {any} */ (o).field ?? null;
  const fgain = Math.round(/** @type {any} */ (o).gain ?? 1), FR = new Int16Array(1), mid = new Int32Array(n);
  const fx = x + (w >> 1) + (o.plane ? 0 : (o.layer.x ?? 0) | 0);
  for (let i = 0; i < n; i++) mid[i] = Math.round(o.rows[i].y + o.rows[i].h / 2) + (o.plane ? 0 : (o.layer.y ?? 0) | 0);
  const V0 = new Float64Array(8);
  let uploads = 0;
  const kit = {
    kind: 'rowdrift', bounds: new Float32Array([x + (o.plane ? 0 : (o.layer.x ?? 0) | 0), y0 + (o.plane ? 0 : (o.layer.y ?? 0) | 0), w, y1 - y0]), count: n, reactive: false, stat, offsets,
    always: true,
    get uploads() { return uploads; },
    /** @param {number} _dt @param {LiveCtx} ctx */
    update(_dt, ctx) { if (field && field.update) field.update(_dt, ctx); place(ctx.v); },
    compose() { return S.flush(); },
    /** @param {any} r */
    sync(r) { S.flush(); uploads += S.upload(r, name); },
    /** Put every row back as it was baked and stop. */
    remove() {
      for (let i = 0; i < n; i++) { offsets[i] = 0; cur[i] = 1; }
      S.flush();                                                 // written at offset 0: the bake's own px
      for (let i = n - 1; i >= 0; i--) { const it = items[i], k = S.items.indexOf(it); if (k >= 0) S.items.splice(k, 1); it.on = it.live = false; }
    },
    reset() { LS[n * 2] = -1; place(V0); LS[n * 2] = -1; stat[0] = stat[1] = 0; },
  };
  kit.reset();
  S.flush();
  return onPlane(/** @type {any} */ (kit), o.plane, x, y0);
}

// ---- parts: art with a pivot and a parent ---------------------------------------------------------------------------

const DEG = Math.PI / 180;
const O2 = new Float32Array(2);

/** scratch of turnArt, grown on demand and kept: source mask and ring depth, and per output px its source px, its
 *  place in the art (u, v), its mask and ring depth. A turn allocates only its result. */
const TS = { n: 0, m: new Uint8Array(0), d: new Uint8Array(0), use: new Uint8Array(0), on: 0, src: new Int32Array(0), u: new Float32Array(0), v: new Float32Array(0), om: new Uint8Array(0), od: new Uint8Array(0) };

/** ring depth of every px of a mask (w × h, 1 = filled), written to D: 1 on the rim (a 4-neighbour is empty or off
 *  the mask), 2 … K inward, K + 1 for everything deeper, 0 where empty */
function ringDepth(/** @type {Uint8Array} */ M, /** @type {Uint8Array} */ D, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ K) {
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    D[i] = !M[i] ? 0 : x === 0 || y === 0 || x === w - 1 || y === h - 1 || !M[i - 1] || !M[i + 1] || !M[i - w] || !M[i + w] ? 1 : K + 1;
  }
  for (let k = 2; k <= K; k++) for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    if (D[i] === K + 1 && (D[i - 1] === k - 1 || D[i + 1] === k - 1 || D[i - w] === k - 1 || D[i + w] === k - 1)) D[i] = k;
  }
}

/** do two art px show the same thing: colour, normal, emissive @returns {boolean} */
const samePx = (/** @type {ArtLike} */ art, /** @type {number} */ a, /** @type {number} */ b) => art.albedo[a] === art.albedo[b] && art.albedo[a + 1] === art.albedo[b + 1] && art.albedo[a + 2] === art.albedo[b + 2]
  && art.aux[a + 1] === art.aux[b + 1] && art.aux[a + 2] === art.aux[b + 2] && art.aux[a + 3] === art.aux[b + 3];

/**
 * The art turned by `deg` (+ = clockwise on screen) about `pivot` (art px; default its centre), as new art big enough
 * to hold it. No new colours and no blur: every px of the result is one px of the art, with its normal turned and its
 * emissive, depth and material bytes kept. The result's `pivot` is where the pivot px landed. Turns of 90, 180 and
 * 270 are exact. In between the art is re-drawn on the px grid in three steps:
 *   · OUTLINE. A px is filled where the art covers half of it or more (the art's edge taken through the middle of
 *     its stair steps), so a straight edge comes out as the stair of that slope and nothing else: no spur at a
 *     corner, no bump where a slanted edge of the art met the grid twice. A px of the art with fewer than two filled
 *     neighbours (a dot, the end of a 1 px line) is never dropped.
 *   · RIM. The outermost `rim` rings of the result (2; 0 … 4) take the art's own rings, ring for ring: a 1 px outline
 *     stays 1 px along every stair and a bevel keeps its rows, where nearest px alone leaves the band 2 px thick at
 *     every few steps of the stair. What lies deeper is the nearest px of the art's inside. A ring is 1 px of
 *     the GRID, so at 45° a 2 px bevel is 2 rows of the stair: 1.4 px across, thinner than at 0°. A piece no thicker
 *     than 2 × rim px is all rim and keeps the nearest px.
 *   · LONE PX. A px the turn left without a like neighbour, though it had one in the art, takes what most of its
 *     neighbours show; a dot of the art itself (a rivet, an eye) that no px of the turn would show is put back.
 * An edge at an angle is still a stair of whole px (at 15° its runs are 3 and 4 px long): that is the grid. A line
 * 1 px wide inside the art stays whole and may be 2 px thick for a px here and there. `clean: false` gives the plain
 * nearest px of every place (`rim: 0` only leaves the rings out).
 * @param {ArtLike} art @param {number} deg @param {ArrayLike<number>} [pivot]
 * @param {{ rim?: number, clean?: boolean }} [o]
 * @returns {PixelBuf & { pivot: number[] }}
 */
export function turnArt(art, deg, pivot, o = {}) {
  const w = art.w | 0, h = art.h | 0, px = pivot ? pivot[0] : Math.floor(w / 2), py = pivot ? pivot[1] : Math.floor(h / 2);
  const q = ((Math.round(deg * 1000) % 360000) + 360000) % 360000;
  const c = q === 90000 || q === 270000 ? 0 : q === 180000 ? -1 : Math.cos(deg * DEG), s = q === 0 || q === 180000 ? 0 : q === 90000 ? 1 : q === 270000 ? -1 : Math.sin(deg * DEG);
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (let k = 0; k < 4; k++) {
    const dx = (k & 1 ? w - 1 : 0) - px, dy = (k & 2 ? h - 1 : 0) - py, X = dx * c - dy * s, Y = dx * s + dy * c;
    x0 = Math.min(x0, Math.floor(X)); x1 = Math.max(x1, Math.ceil(X)); y0 = Math.min(y0, Math.floor(Y)); y1 = Math.max(y1, Math.ceil(Y));
  }
  const ow = x1 - x0 + 1, oh = y1 - y0 + 1, out = /** @type {any} */ (new PixelBuf(ow, oh)), on = ow * oh;
  const sM = matOf(art, w, h), oM = sM ? (out.mat = new Uint8Array(on * 2)) : null;
  out.pivot = [-x0, -y0];
  const clean = o.clean !== false && q % 90000 !== 0, K = clean ? Math.max(0, Math.min(4, Math.round(o.rim ?? 2))) : 0;
  if (TS.n < w * h) { TS.n = w * h; TS.m = new Uint8Array(TS.n); TS.d = new Uint8Array(TS.n); TS.use = new Uint8Array(TS.n); }
  if (TS.on < on) { TS.on = on; TS.src = new Int32Array(on); TS.u = new Float32Array(on); TS.v = new Float32Array(on); TS.om = new Uint8Array(on); TS.od = new Uint8Array(on); }
  const M = TS.m, SRC = TS.src, U = TS.u, V = TS.v, OM = TS.om;
  for (let i = 0; i < w * h; i++) M[i] = art.aux[i * 4] !== 0 ? 1 : 0;
  const at = (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : M[y * w + x]);
  // 1. the outline: where the art covers half of the px or more (clean), or where the nearest art px is filled
  for (let j = 0, d = 0; j < oh; j++) {
    for (let i = 0; i < ow; i++, d++) {
      const dx = i + x0, dy = j + y0, u = dx * c + dy * s + px, v = -dx * s + dy * c + py;
      let sx = Math.round(u), sy = Math.round(v);
      SRC[d] = -1; OM[d] = 0; U[d] = u; V[d] = v;
      if (!clean) { if (at(sx, sy)) { SRC[d] = sy * w + sx; OM[d] = 1; } continue; }
      const fx = Math.floor(u), fy = Math.floor(v), tx = u - fx, ty = v - fy;
      const cov = at(fx, fy) * (1 - tx) * (1 - ty) + at(fx + 1, fy) * tx * (1 - ty) + at(fx, fy + 1) * (1 - tx) * ty + at(fx + 1, fy + 1) * tx * ty;
      if (at(sx, sy)) {
        // under half covered: a corner is cut, a dot or a line's end is not
        if (cov < 0.5 - 1e-6 && at(sx - 1, sy) + at(sx + 1, sy) + at(sx, sy - 1) + at(sx, sy + 1) >= 2) continue;
      } else {
        if (cov < 0.5 + 1e-6) continue;
        let best = 1e9;                                       // the nearest filled px of the four round the place
        for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
          if (!at(fx + a, fy + b)) continue;
          const e = (fx + a - u) * (fx + a - u) + (fy + b - v) * (fy + b - v);
          if (e < best) { best = e; sx = fx + a; sy = fy + b; }
        }
      }
      SRC[d] = sy * w + sx; OM[d] = 1;
    }
  }
  // 2. the rim: ring k of the result takes ring k of the art (the nearest such px within 2 px of the place); a px
  // deeper than the rings never takes a ring px. Only where the art has an inside behind its rings there: a piece
  // 2 × rim px thin or less is all rim, and keeps the nearest px (its bands keep their shares of its thickness)
  if (K > 0) {
    const DS = TS.d, DO = TS.od, R = K > 2 ? K : 2;
    ringDepth(M, DS, w, h, K); ringDepth(OM, DO, ow, oh, K);
    for (let d = 0; d < on; d++) {
      if (!OM[d] || DS[SRC[d]] === DO[d]) continue;
      const u = U[d], v = V[d], cx = Math.round(u), cy = Math.round(v), want = DO[d];
      let best = 5.3, bi = -1, inside = false;
      for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
        const xx = cx + a, yy = cy + b;
        if (!at(xx, yy)) continue;
        const k = DS[yy * w + xx];
        if (k > K) inside = true;
        if (k !== want) continue;
        const e = (xx - u) * (xx - u) + (yy - v) * (yy - v);
        if (e < best) { best = e; bi = yy * w + xx; }
      }
      if (bi >= 0 && inside) SRC[d] = bi;
    }
  }
  // 3. lone px: one the turn left with no like px among its 8 neighbours, though the art px it shows has one, takes
  // the px most of its 4 neighbours show (the first of them on a tie). Decided for every px, then written.
  if (clean) {
    const FIX = TS.od;
    for (let j = 0, d = 0; j < oh; j++) for (let i = 0; i < ow; i++, d++) {
      FIX[d] = 0;
      if (!OM[d]) continue;
      const a = SRC[d] * 4;
      let like = false;
      for (let b = -1; b <= 1 && !like; b++) for (let e = -1; e <= 1; e++) {
        if (!(b || e) || i + e < 0 || j + b < 0 || i + e >= ow || j + b >= oh) continue;
        const n = d + b * ow + e;
        if (OM[n] && samePx(art, a, SRC[n] * 4)) { like = true; break; }
      }
      if (like) continue;
      const ax = SRC[d] % w, ay = (SRC[d] / w) | 0;
      let had = false;
      for (let b = -1; b <= 1 && !had; b++) for (let e = -1; e <= 1; e++) if ((b || e) && at(ax + e, ay + b) && samePx(art, a, ((ay + b) * w + ax + e) * 4)) { had = true; break; }
      if (!had) continue;                                     // a lone px of the art itself: kept as painted
      let bestN = 0, pick = 0;
      for (let k = 0; k < 4; k++) {
        const ni = i + (k === 0 ? -1 : k === 1 ? 1 : 0), nj = j + (k === 2 ? -1 : k === 3 ? 1 : 0);
        if (ni < 0 || nj < 0 || ni >= ow || nj >= oh || !OM[nj * ow + ni]) continue;
        const na = SRC[nj * ow + ni] * 4;
        let m = 0;
        for (let k2 = 0; k2 < 4; k2++) {
          const mi = i + (k2 === 0 ? -1 : k2 === 1 ? 1 : 0), mj = j + (k2 === 2 ? -1 : k2 === 3 ? 1 : 0);
          if (mi >= 0 && mj >= 0 && mi < ow && mj < oh && OM[mj * ow + mi] && samePx(art, na, SRC[mj * ow + mi] * 4)) m++;
        }
        if (m > bestN) { bestN = m; pick = k + 1; }
      }
      FIX[d] = pick;
    }
    for (let j = 0, d = 0; j < oh; j++) for (let i = 0; i < ow; i++, d++) {
      const k = FIX[d];
      if (k) U[d] = SRC[k === 1 ? d - 1 : k === 2 ? d + 1 : k === 3 ? d - ow : d + ow]; else U[d] = -1;
    }
    for (let d = 0; d < on; d++) if (OM[d] && U[d] >= 0) SRC[d] = U[d];
    // 4. dots: a px of the art with no like px among its 8 neighbours (a rivet, an eye, a lone light) is shown by
    // 0, 1 or 2 px of a turn, whatever the method. One that would be gone is put at the px its centre turns to.
    const USE = TS.use;
    USE.fill(0, 0, w * h);
    for (let d = 0; d < on; d++) if (OM[d]) USE[SRC[d]] = 1;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      if (!M[i] || USE[i]) continue;
      let like = false;
      for (let b = -1; b <= 1 && !like; b++) for (let e = -1; e <= 1; e++) if ((b || e) && at(x + e, y + b) && samePx(art, i * 4, ((y + b) * w + x + e) * 4)) { like = true; break; }
      if (like) continue;
      const dx = x - px, dy = y - py, ox = Math.round(dx * c - dy * s) - x0, oy = Math.round(dx * s + dy * c) - y0;
      if (ox >= 0 && oy >= 0 && ox < ow && oy < oh) { OM[oy * ow + ox] = 1; SRC[oy * ow + ox] = i; }
    }
  }
  for (let d4 = 0, n = 0; n < on; n++, d4 += 4) {
    if (!OM[n]) continue;
    const a = SRC[n] * 4, d = d4;
    out.albedo[d] = art.albedo[a]; out.albedo[d + 1] = art.albedo[a + 1]; out.albedo[d + 2] = art.albedo[a + 2]; out.albedo[d + 3] = art.albedo[a + 3];
    out.aux[d] = art.aux[a]; out.aux[d + 1] = art.aux[a + 1];
    const nx = art.aux[a + 2] - 128, ny = art.aux[a + 3] - 128;
    if (nx === 0 && ny === 0) { out.aux[d + 2] = out.aux[d + 3] = 128; }
    else { out.aux[d + 2] = Math.max(1, Math.min(255, Math.round(nx * c - ny * s) + 128)); out.aux[d + 3] = Math.max(1, Math.min(255, Math.round(nx * s + ny * c) + 128)); }
    if (oM && sM) { oM[d >> 1] = sM[a >> 1]; oM[(d >> 1) + 1] = sM[(a >> 1) + 1]; }
  }
  return out;
}

/** The one console line about a steadily turning part whose steps are held unequal times (allocates; once a page).
 * @param {number} angles @param {number} lo @param {number} hi ticks */
function cadenceNotice(angles, lo, hi) {
  SAID.cadence = 1;
  if (typeof console !== 'undefined') console.warn(`[painted] createPart: a part with angles ${angles} turns steadily and holds its steps ${lo} to ${hi} ticks in turn: an uneven cadence (the turn limps). ` +
    'Pick `angles` so one step lasts a whole number of frames at the rate you deliver (frames per step = fps × seconds per turn / angles): loopAngles(secondsPerTurn, { fps }) answers such a count.');
}

/**
 * The `angles` (steps in a full turn) that give a steadily turning part an EVEN CADENCE: every step is held the same
 * whole number of delivered frames, which is the case when fps × T / (turns × angles) is whole.
 *   createPart({ ..., angles: loopAngles(6, { fps: 30 }) })     // one turn in a 6 s loop at 30 fps → 20 (9 frames a step)
 * Of the counts that divide the frames of one turn it answers the one nearest `near` (the larger of two equally
 * near). When fps × T / turns is not a whole number of frames no count is even: it answers for the nearest whole
 * number, and one step of each turn is held a frame longer or shorter.
 * @param {number} T seconds the `turns` take (the loop length; with turns 1 the time of one turn)
 * @param {{ fps?: number, turns?: number, near?: number, min?: number, max?: number }} [o] fps: the frame rate you
 *   DELIVER at (30; the engine ticks at 60) · turns in T (1) · near: the count you would have picked (24) · min, max: the
 *   counts looked at (8 … 120)
 * @returns {number} steps in a full turn (0 when no count in min … max divides the turn)
 */
export function loopAngles(T, o = {}) {
  const fps = o.fps ?? 30, turns = Math.max(1e-6, o.turns ?? 1), near = o.near ?? 24;
  const frames = Math.max(1, Math.round((fps * T) / turns)), lo = Math.max(1, Math.round(o.min ?? 8)), hi = Math.max(lo, Math.round(o.max ?? 120));
  let best = 0;
  for (let a = lo; a <= hi && a <= frames; a++) {
    if (frames % a !== 0) continue;
    if (!best || Math.abs(a - near) <= Math.abs(best - near)) best = a;
  }
  return best;
}

/** The one console line about a steadily turning part whose face is flat (allocates; once a page).
 * @param {string} name @param {number} share 0..1 of its art px with no normal */
function flatNotice(name, share) {
  SAID.flat = 1;
  if (typeof console !== 'undefined') console.warn(`[painted] createPart '${name}': ${Math.round(100 * share)} % of its art carries no normal (a flat face), and it turns steadily: the key gives that face one tone at every step, so the turn shows as an outline only. ` +
    'Give the face relief that turns with it: formRidged across its length, a bevel of 2 px or more, or a round form (motion.md §2).');
}

/**
 * A PART: painted art with a pivot, that may hang from another part. It is the general rigid mover: a sign on its
 * bracket, a crane's jib, a lid, a limb, a wing, a flag pole, a door, a wheel, a pointer on a dial.
 *
 *   const arm  = life.add(createPart({ layer, name, art: ARM,  x: 120, y: 80, pivot: [2, 3], angles: 24 }));
 *   const sign = life.add(createPart({ layer, name, art: SIGN, parent: arm, at: [30, 0], pivot: [9, 0], angles: 24 }));
 *   sign.follow(air, { f: 0.9, z: 0.12, gain: 5, drag: 0.3 });   // swings in the wind field, and when the arm jerks
 *   arm.turnTo(BOB.value(t, 0));                                  // or life.add(createDriver({ motion: BOB, to: (v) => arm.turnTo(v[0]) }))
 *   life.attach(lamp, sign, 0, 4);                                // any kit rides its tip (live/life.js)
 *
 * `pivot`: the art px it turns about (default its centre). `parent` + `at`: its pivot sits at `at` px from the PARENT'S
 * pivot, in the parent's un-turned art px, and turns with the parent (`inherit: false` keeps its own angle). `angles`:
 * steps in a full turn (16 … 32 read well for a part that swings; 0 = the art never turns: a cage under a turning arm
 * stays upright). Each step is the art pre-turned once (turnArt: its outline, rim and lines re-drawn on the px grid;
 * `turn: { rim, clean }` are turnArt's options) and kept; the part changes step only when the angle
 * has moved well into the next one, so nothing flickers on a boundary. Everything is whole px.
 * A part that TURNS STEADILY (a wheel, a rotor, a hand on a dial) holds every step the same time only when one step
 * lasts a whole number of frames: frames per step = fps × seconds per turn / angles. loopAngles(seconds, { fps })
 * answers a count that does (one turn in 6 s at 30 fps: 20, 30, 36, 45 or 60; with 16, 24, 32 or 48 the holds alternate
 * and the turn limps). A part whose steady turn holds its steps for unequal ticks says so once on the console, and
 * so does one that turns steadily with a flat face (FLAT_ART of its art px carry no normal: one tone at every step).
 *   moveTo(x, y)            the pivot of a root part (a child is placed by its parent)
 *   turnTo(deg)             its angle, + = clockwise; with follow() on, the angle it rests at
 *   follow(src, o)          secondary motion: the angle chases `src` with a spring. src: a Field (live/field.js: the
 *                           sideways push at the pivot, x `gain` degrees per px), a Motion (anim/motion.js; o.channel),
 *                           a function t => deg, or null (off). o: f Hz (1.2), z damping ratio (0.25: a few swings),
 *                           gain (4), drag = degrees/s it is thrown back per px/s the pivot accelerates (0.2: a hung
 *                           thing lags the thing it hangs from); both at 640 x 360, x 1 / k at another frame. In a seamless loop it goes straight to the target.
 *   tiltTo(slope) flip(on)  a whole-px shear about the pivot (at most `tilt` px at the ends); mirror about the pivot column
 *   point(dx, dy, out)      where a px `dx, dy` from the pivot is drawn now (kit coordinates) · tip(out): the `tip` px
 *                           (default: the point opposite the pivot through the art's centre) · pos: the pivot
 * Other options as createPainted (`mode`, `z`, `plane`, `pad`). `react: gain` makes it give way to bodies and impacts
 * (degrees/s of swing per px/s of what passes; needs follow()). On a plane it lives in that plane's layer px (rigid).
 * @param {{ layer: LayerLike, name?: string, art: ArtLike, x?: number, y?: number, pivot?: ArrayLike<number>,
 *   parent?: any, at?: ArrayLike<number>, angles?: number, inherit?: boolean, tip?: ArrayLike<number>, mode?: 'z'|'over'|'under',
 *   z?: number, tilt?: number, react?: number, pad?: number, turn?: { rim?: number, clean?: boolean },
 *   plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} o
 * @returns {LiveKit & Record<string, any>}
 */
export function createPart(o) {
  const S = stageOf(o.layer), name = o.name ?? o.layer.name ?? '';
  if (!name) throw new Error('createPart: `name` is needed (the layer\'s name in r.setLayers)');
  const art = o.art;
  if (!art || !(art.albedo instanceof Uint8Array) || !(art.aux instanceof Uint8Array) || !(art.w > 0) || !(art.h > 0)) throw new Error('createPart: `art` needs { w, h, albedo, aux } (createSprite / liftArt)');
  const w = art.w | 0, h = art.h | 0, pvx = Math.round(o.pivot ? o.pivot[0] : Math.floor(w / 2)), pvy = Math.round(o.pivot ? o.pivot[1] : Math.floor(h / 2));
  const NA = Math.max(0, Math.round(o.angles ?? 0)), stepDeg = NA ? 360 / NA : 0, inherit = o.inherit !== false;
  const PK = scaleOf(/** @type {any} */ (o).unit ?? /** @type {any} */ (o.layer)).k;
  const parent = o.parent ?? null, atx = o.at ? o.at[0] : 0, aty = o.at ? o.at[1] : 0;
  if (parent && typeof parent.point !== 'function') throw new Error('createPart: `parent` must be a part (createPart)');
  const mode = MODES[o.mode ?? 'z'] ?? M_Z, zb = o.z !== undefined ? zToByte(o.z) : 0, sh = Math.max(0, Math.round(o.tilt ?? 0)), pad = o.pad ?? 2;
  const lox = (o.layer.x ?? 0) | 0, loy = (o.layer.y ?? 0) | 0;
  const tpx = o.tip ? o.tip[0] : (w - 1) - 2 * pvx, tpy = o.tip ? o.tip[1] : (h - 1) - 2 * pvy;   // from the pivot
  // the footprint: every turn and both faces fit in it
  let R = 0;
  for (let k = 0; k < 4; k++) { const dx = (k & 1 ? w - 1 : 0) - pvx, dy = (k & 2 ? h - 1 : 0) - pvy; R = Math.max(R, Math.sqrt(dx * dx + dy * dy)); }
  const hx = NA ? Math.ceil(R) + 1 : Math.max(pvx, w - 1 - pvx), hy = NA ? Math.ceil(R) + 1 + sh : Math.max(pvy, h - 1 - pvy) + sh;
  const fw = hx * 2 + 1, fh = hy * 2 + 1;
  /** @type {Array<any>} */ const turned = new Array(Math.max(1, NA)).fill(null);
  turned[0] = Object.assign(art, { pivot: [pvx, pvy] });
  const artAt = (/** @type {number} */ i) => turned[i] || (turned[i] = turnArt(art, i * stepDeg, [pvx, pvy], o.turn));
  // how much of the art is a flat face (px that are there and carry no normal)
  let artPx = 0, flatPx = 0;
  if (NA) for (let i = 0, n = w * h * 4; i < n; i += 4) if (art.aux[i]) { artPx++; if (art.aux[i + 2] === 128 && art.aux[i + 3] === 128) flatPx++; }
  const flatShare = artPx ? flatPx / artPx : 0;
  // floats: place asked for (root), own angle, rest angle, spring speed, last pivot x and its speed, follow f, z, gain, drag
  const P = new Float32Array(2), F = new Float64Array(12), ANG = 0, REST = 1, VEL = 2, LPX = 3, LVX = 4, FF = 5, FZ = 6, FG = 7, FD = 8, HOME_X = 9, HOME_Y = 10, KICK = 11;
  F[HOME_X] = o.x ?? 0; F[HOME_Y] = o.y ?? 0;
  // ints: wanted step, face, slope q · drawn step, face, slope q · total angle in 1/64 deg
  // · the cadence watch: the last total, its last change per tick, ticks this step is held, steps watched, the
  // shortest and the longest hold
  const N = new Int32Array(14), WI = 0, WFc = 1, WS = 2, CI = 3, CFc = 4, CS = 5, TOT = 6, OWNF = 7, LTOT = 8, LDA = 9, HOLD = 10, RUN = 11, HMIN = 12, HMAX = 13;
  const at = new Int32Array(2), stat = new Float32Array(2), bounds = new Float32Array(4), col = new Int8Array(fw);
  // the angle it is drawn at, degrees, as a typed slot (children, point() and carried kits read it: a getter's float
  // that crosses a call that is not inlined is a heap number)
  const TD = new Float64Array(1);
  /** @type {any} */ let src = null;
  let srcKind = 0, channel = 0;
  const fit = () => {
    let tot = F[ANG], face = N[OWNF], X = P[0], Y = P[1];
    if (parent) {
      parent.settle();
      face = parent.face < 0 ? 1 : 0;
      if (inherit) tot += parent.td[0];
      parent.point(atx, aty, O2); X = O2[0]; Y = O2[1];
      P[0] = X; P[1] = Y;
    }
    N[TOT] = Math.round(tot * 64);
    if (NA) {
      let d = tot - N[WI] * stepDeg; d -= Math.round(d / 360) * 360;
      if (Math.abs(d) > stepDeg * 0.6) N[WI] = ((Math.round(tot / stepDeg) % NA) + NA) % NA;
    }
    TD[0] = NA ? N[WI] * stepDeg : parent && inherit ? parent.td[0] : 0;
    N[WFc] = face;
    const pl = /** @type {any} */ (kit).plane;
    at[0] = Math.round(X) - (pl ? 0 : lox); at[1] = Math.round(Y) - (pl ? 0 : loy);
    item.wx = at[0] - hx; item.wy = at[1] - hy;
    bounds[0] = Math.round(X) - hx - pad; bounds[1] = Math.round(Y) - hy - pad; bounds[2] = fw + pad * 2; bounds[3] = fh + pad * 2;
  };
  /** @type {Item} */
  const item = {
    cx: 0, cy: 0, wx: 0, wy: 0, fw, fh, on: false, live: true, mark: 0, uA: S.under(fw * fh), uU: S.under(fw * fh),
    changed: () => item.wx !== item.cx || item.wy !== item.cy || N[WI] !== N[CI] || N[WFc] !== N[CFc] || N[WS] !== N[CS],
    commit() {
      N[CI] = N[WI]; N[CFc] = N[WFc]; N[CS] = N[WS];
      for (let c = 0; c < fw; c++) col[c] = sh ? Math.max(-sh, Math.min(sh, Math.round(((c - hx) * N[CS]) / 4096))) : 0;
    },
    draw(/** @type {any} */ St) {
      const T = artAt(N[CI]), tw = T.w, th = T.h, tx = T.pivot[0], ty = T.pivot[1], A = St.A, U = St.U, W = St.W, H = St.H, sA = T.albedo, sU = T.aux;
      const flip = N[CFc] !== 0, M = St.M, sM = M ? matOf(T, tw, th) : null, X0 = item.cx + hx, Y0 = item.cy + hy;
      for (let c = 0; c < tw; c++) {
        const rel = flip ? tx - c : c - tx, lx = X0 + rel;
        if (lx < 0 || lx >= W || rel < -hx || rel > hx) continue;
        const sy = col[rel + hx];
        for (let r = 0; r < th; r++) {
          const ly = Y0 + r - ty + sy;
          if (ly < 0 || ly >= H || ly < item.cy || ly >= item.cy + fh) continue;
          put(A, U, (ly * W + lx) * 4, sA, sU, (r * tw + c) * 4, mode, zb, flip, M, sM);
        }
      }
    },
  };
  let uploads = 0;
  const kit = {
    kind: 'part', bounds, count: 1, reactive: (o.react ?? 0) !== 0, stat, pos: P, at, w, h, art, parent,
    always: true,
    /** @type {import('./core.js').Plane | null | undefined} */ plane: undefined,
    /** its own angle, degrees (what turnTo set or the spring holds) */
    get angle() { return F[ANG]; },
    /** the angle it is DRAWN at, degrees: its step, parents included (children and attached kits use this one) */
    get turned() { return TD[0]; },
    /** `turned` as a typed slot (td[0]) */
    td: TD,
    /** 1, or -1 when mirrored (a child has its root's face) */
    get face() { return N[WFc] ? -1 : 1; },
    get x() { return P[0]; },
    get y() { return P[1]; },
    get uploads() { return uploads; },
    /** every pre-turned step, built now (else each is built the first time it is drawn) */
    prepare() { for (let i = 0; i < turned.length; i++) artAt(i); return kit; },
    /** @param {number} x @param {number} y */
    moveTo(x, y) { if (!parent) { P[0] = x; P[1] = y; } },
    /** @param {number} deg */
    turnTo(deg) { F[REST] = deg; if (!srcKind) F[ANG] = deg; },
    /** @param {number} slope px of y per px of x about the pivot, held to `tilt` px */
    tiltTo(slope) { kit.tiltQ(Math.round((slope || 0) * 4096)); },
    /** @param {number} q */
    tiltQ(q) { const m = Math.round((sh * 4096) / Math.max(1, hx)); N[WS] = q < -m ? -m : q > m ? m : q | 0; },
    /** @param {boolean | number} on */
    flip(on) { N[OWNF] = on === true || /** @type {number} */ (on) < 0 ? 1 : 0; },
    /** @param {number} face */
    setFace(face) { N[OWNF] = face < 0 ? 1 : 0; },
    /** @param {any} s @param {{ f?: number, z?: number, gain?: number, drag?: number, channel?: number }} [q] */
    follow(s, q = {}) {
      src = s ?? null; channel = q.channel ?? 0;
      srcKind = !s && s !== 0 ? 0 : typeof s === 'number' ? 1 : typeof s === 'function' ? 2 : typeof s.value === 'function' ? 3 : typeof s.at === 'function' ? 4 : 0;
      // gain is degrees per px of push and drag degrees/s per px/s: at a smaller frame the same swing comes from
      // fewer px, so both defaults go with 1 / k (core/scale.js)
      F[FF] = q.f ?? 1.2; F[FZ] = q.z ?? 0.25; F[FG] = q.gain ?? 4 / PK; F[FD] = q.drag ?? 0.2 / PK;
      return kit;
    },
    /** Where the px (dx, dy) from the pivot (un-turned art px) is drawn now. @param {number} dx @param {number} dy @param {Float32Array | number[]} out */
    point(dx, dy, out) {
      const a = TD[0] * DEG, c = Math.cos(a), s = Math.sin(a), X = dx * c - dy * s, Y = dx * s + dy * c;
      out[0] = Math.round(P[0]) + Math.round(N[WFc] ? -X : X); out[1] = Math.round(P[1]) + Math.round(Y);
      return out;
    },
    /** @param {Float32Array | number[]} out */
    tip(out) { return kit.point(tpx, tpy, out); },
    /** place and step now (a child calls its parent's before its own) */
    settle: fit,
    /** a body or an impact passes: the spring is kicked (needs `react` and follow()) */
    bump(/** @type {number} */ _x, /** @type {number} */ _y, /** @type {number} */ vx, /** @type {number} */ vy) {
      if (!kit.reactive || !srcKind) return false;
      F[KICK] += (Math.abs(vx) > Math.abs(vy) ? vx : vy) * (o.react ?? 0);
      return true;
    },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const x0 = at[0], y0 = at[1], i0 = N[WI];
      if (srcKind) {
        let t = ctx.v[CT];
        const T = ctx.v[CLOOP];
        if (T > 0) t -= Math.floor(t / T) * T;
        let target = F[REST];
        if (srcKind === 1) target += src; else if (srcKind === 2) target += src(t); else if (srcKind === 3) target += src.value(t, channel);
        else { src.at(P[0], P[1], O2); target += O2[0] * F[FG]; }
        if (T > 0 || !(dt > 0)) { F[ANG] = target; F[VEL] = 0; }
        else {
          const om = TAU * F[FF], vx = (P[0] - F[LPX]) / dt, ax = vx - F[LVX];
          F[VEL] += ((target - F[ANG]) * om * om - F[VEL] * 2 * F[FZ] * om) * dt - F[FD] * ax + F[KICK];
          F[ANG] += F[VEL] * dt; F[LVX] = vx;
        }
      }
      F[KICK] = 0; F[LPX] = P[0];
      fit();
      stat[0] = Math.abs(at[0] - x0) + Math.abs(at[1] - y0) + (N[WI] !== i0 ? 1 : 0);
      // CADENCE: a part that turns steadily (the same angle every tick) should hold every step the same number of
      // ticks. Watched until it has been said once (integers only; the first hold of a steady run is partial: skipped)
      if (NA && (!SAID.cadence || (!SAID.flat && flatShare >= FLAT_ART)) && dt > 0) {
        const dA = N[TOT] - N[LTOT], steady = dA !== 0 && dA - N[LDA] <= 1 && N[LDA] - dA <= 1;
        N[LTOT] = N[TOT]; N[LDA] = dA;
        if (!steady) { N[RUN] = 0; N[HOLD] = 0; }
        else {
          N[HOLD]++;
          if (N[WI] !== i0) {
            const hold = N[HOLD];
            N[HOLD] = 0;
            if (N[RUN] === 1) { N[HMIN] = hold; N[HMAX] = hold; } else if (N[RUN] > 1) { if (hold < N[HMIN]) N[HMIN] = hold; if (hold > N[HMAX]) N[HMAX] = hold; }
            N[RUN]++;
            if (N[RUN] >= 6 && N[HMAX] > N[HMIN] && !SAID.cadence) cadenceNotice(NA, N[HMIN], N[HMAX]);
            if (N[RUN] >= 6 && !SAID.flat && flatShare >= FLAT_ART) flatNotice(name, flatShare);
          }
        }
      }
    },
    compose() { fit(); return S.flush(); },
    /** @param {any} r */
    sync(r) { fit(); S.flush(); uploads += S.upload(r, name); },
    remove() { item.live = false; S.flush(); },
    reset() {
      P[0] = F[HOME_X]; P[1] = F[HOME_Y]; F[ANG] = F[REST] = 0; F[VEL] = F[LVX] = F[KICK] = 0; F[LPX] = P[0];
      N[WI] = N[WS] = N[OWNF] = 0; stat[0] = stat[1] = 0; fit(); F[LPX] = P[0];
    },
  };
  S.items.push(item);
  onPlane(/** @type {any} */ (kit), o.plane ?? (parent ? parent.plane : undefined), P);
  kit.reset();
  S.flush();
  return /** @type {any} */ (kit);
}

// ---- warps: painted px moved by a field ----------------------------------------------------------------------------

/**
 * A layer is one px deep: lifting a thing out of it leaves a hole where it stood, and a warp that moves the thing
 * would show that hole at its edges. Fill each lifted px that is now empty with the layer px nearest to it on its own
 * row (or, for a warp whose COLUMNS move, its own column) outside the lifted run: the backdrop carried on behind the
 * thing, with its depth, its normal and its material bytes. At rest the art
 * covers every healed px, so the bake is unchanged; a backdrop with detail of its own behind the thing is better
 * served by painting the thing as separate art (createSprite) and passing `art`.
 */
function healRows(/** @type {any} */ S, /** @type {ArtLike} */ art, /** @type {number} */ lx, /** @type {number} */ ly, cols = false) {
  const A = S.A, U = S.U, M = S.M, W = S.W, H = S.H, w = art.w | 0, h = art.h | 0;
  // along rows (a thing that slides sideways) or along columns (`cols`: a thing whose columns slide up and down):
  // a = the axis the run lies on, b = the other one
  const na = cols ? h : w, nb = cols ? w : h, LA = cols ? H : W, LB = cols ? W : H, oa = cols ? ly : lx, ob = cols ? lx : ly;
  const at = (/** @type {number} */ a, /** @type {number} */ b) => (cols ? a * W + b : b * W + a);     // layer index of (a, b)
  const src = (/** @type {number} */ a, /** @type {number} */ b) => (cols ? a * w + b : b * w + a) * 4;   // art offset of (a, b)
  for (let r = 0; r < nb; r++) {
    const pb = ob + r;
    if (pb < 0 || pb >= LB) continue;
    for (let c = 0; c < na; c++) {
      if (art.aux[src(c, r)] === 0 || U[at(oa + c, pb) * 4] !== 0) continue;
      let e = c;
      while (e + 1 < na && art.aux[src(e + 1, r)] !== 0 && U[at(oa + e + 1, pb) * 4] === 0) e++;
      const al = oa + c - 1, ar = oa + e + 1, okL = al >= 0 && U[at(al, pb) * 4] !== 0, okR = ar < LA && U[at(ar, pb) * 4] !== 0;
      if (okL || okR) {
        for (let q = c; q <= e; q++) {
          const fromL = okL && (!okR || q - c <= e - q), si = at(fromL ? al : ar, pb), di = at(oa + q, pb), sI = si * 4, d = di * 4;
          A[d] = A[sI]; A[d + 1] = A[sI + 1]; A[d + 2] = A[sI + 2]; A[d + 3] = A[sI + 3];
          U[d] = U[sI]; U[d + 1] = 0; U[d + 2] = U[sI + 2]; U[d + 3] = U[sI + 3];
          if (M) { M[di * 2] = M[si * 2]; M[di * 2 + 1] = M[si * 2 + 1]; }   // the backdrop's material and occlusion carry on too
        }
      }
      c = e;
    }
  }
}

/**
 * A WARP: a rect of painted px whose rows (or columns) are shifted by a displacement FIELD, in whole px, with one edge
 * held still. It is the general soft mover: a drape, a banner, an awning's skirt, a frond, a hanging mass, a tent
 * wall, a membrane, a soft body, the mirrored band under a waterline. No re-bake: the px are lifted once and written
 * back shifted when the field's held step changes (`hz` times a second), so the layer uploads one rect per step.
 *
 *   const w = life.add(createWarp({ layer, name, x, y, w, h, field: air, axis: 'rows', pin: 'top', amp: 3 }));
 *
 * `art`: what to warp (its top-left at x, y); without it the rect x, y, w, h is LIFTED out of the layer (only px in the
 * depth band `z`: [near, far], when given) and the hole it leaves is healed from the backdrop on either side of it
 * (`heal: false` leaves it empty: the layers behind show through where the thing moves away). `axis`: 'rows' = each row slides sideways by the field's dx (a thing that
 * hangs or stands); 'cols' = each column slides up and down by its dy (a thing stretched sideways: a banner on a
 * pole, a surface). `pin`: the edge that stays as painted. It is an edge the lines are STACKED from: top | bottom
 * with axis 'rows' (default top), left | right with axis 'cols' (default left); or ends (both ends of the stack
 * still, the middle moves most) | none, with either axis. A pin across the axis (bottom with 'cols', left with
 * 'rows') or an unknown axis or pin throws, naming the pairs that go together. The shift grows from the pinned edge
 * as (distance)^`bend` (1.5). `gain`
 * multiplies the field (1); `amp` is the most px a line may leave its place (3 at 640x360: it also sizes the
 * footprint). Neighbouring lines never differ by more than 1 px, so the painting never tears.
 * `stretch`: how many extra LINES the stack may take: ROWS with axis 'rows' (the painting grows or shrinks in
 * HEIGHT, from pin top | bottom), COLUMNS with axis 'cols' (it grows or shrinks in WIDTH, from pin left | right).
 * stretchTo(s) then squashes or stretches the painting by repeating or dropping whole lines from the pinned edge
 * (s 0.5 … 1 + stretch / lines): a squash on landing, a breath, a pulse. A thing that breathes or squashes UP AND
 * DOWN is axis 'rows', pin 'bottom'. ONE LINE IS 1 PX of travel, and under 2 px a move does not read at 1×: a breath
 * or a pulse moves the free edge 2 lines or more between its two ends (`stretch: 2` and stretchTo between 1 and
 * 1 + 2 / lines, or `stretch: 1` and stretchTo between 1 − 1 / lines and 1 + 1 / lines); a one-line stretch from
 * rest is a 1 px flicker. A stretchTo past what `stretch` allows is held there, and said once on the
 * console. `volume` 0..1 (0): how much of its volume the painting keeps while it does: at 1 a stack squashed to half
 * its lines draws every line twice as long about its middle (nearest px), a stretched one thinner; `bulge` = the most
 * px a line may grow each side (a quarter of its length), which the footprint is sized for. `react: { reach, gain, f, z }`: bodies and impacts near it push it and a spring lets it recover (play plane).
 * Reads the field with the coordinates the kit is given: world px, or the plane's own layer px with `plane` (rigid).
 * @param {{ layer: LayerLike, name?: string, x: number, y: number, w?: number, h?: number, art?: ArtLike, z?: ArrayLike<number>,
 *   field?: any, axis?: 'rows'|'cols', pin?: 'top'|'bottom'|'left'|'right'|'ends'|'none', amp?: number, gain?: number, heal?: boolean,
 *   bend?: number, hz?: number, stretch?: number, volume?: number, bulge?: number, react?: { reach?: number, gain?: number, f?: number, z?: number } | null,
 *   unit?: any, plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} o
 * @returns {LiveKit & Record<string, any>}
 */
export function createWarp(o) {
  const S = stageOf(o.layer), name = o.name ?? o.layer.name ?? '';
  if (!name) throw new Error('createWarp: `name` is needed (the layer\'s name in r.setLayers)');
  const axis = o.axis ?? 'rows';
  if (axis !== 'rows' && axis !== 'cols') throw new Error(`createWarp: axis "${axis}" is not 'rows' (lines slide sideways) or 'cols' (lines slide up and down)`);
  const rows = axis !== 'cols', lox = o.plane ? 0 : (o.layer.x ?? 0) | 0, loy = o.plane ? 0 : (o.layer.y ?? 0) | 0;
  const pin0 = o.pin ?? (rows ? 'top' : 'left');
  if (WARP_PINS.indexOf(pin0) < 0) throw new Error(`createWarp: pin "${pin0}" is not one of ${WARP_PINS.join(' | ')}`);
  if (pin0 !== 'ends' && pin0 !== 'none' && rows !== (pin0 === 'top' || pin0 === 'bottom')) {
    throw new Error(`createWarp: pin '${pin0}' does not go with axis '${axis}': the lines of axis 'rows' are stacked from 'top' or 'bottom' (they slide sideways; stretch adds rows: height), the lines of axis 'cols' from 'left' or 'right' (they slide up and down; stretch adds columns: width). 'ends' and 'none' go with both`);
  }
  const kx = Math.round(o.x), ky = Math.round(o.y), lx = kx - lox, ly = ky - loy;
  /** @type {ArtLike} */ let art;
  if (o.art) art = o.art;
  else {
    if (!(/** @type {number} */ (o.w) > 0) || !(/** @type {number} */ (o.h) > 0)) throw new Error('createWarp: give `art`, or the rect `w`, `h` to lift out of the layer');
    S.lift();
    art = liftArt(o.layer, lx, ly, /** @type {number} */ (o.w), /** @type {number} */ (o.h), { z: o.z });
    if (o.heal !== false) healRows(S, art, lx, ly, !rows);
  }
  const w = art.w | 0, h = art.h | 0, n = rows ? h : w, len = rows ? w : h;
  const UK = scaleOf(o.unit ?? /** @type {any} */ (o.layer)).k;
  const amp = Math.max(0, Math.min(120, Math.round(o.amp ?? Math.max(1, 3 * UK)))), gain = o.gain ?? 1, bend = o.bend ?? 1.5, hz0 = o.hz ?? 10;
  const pin = pin0, grow = Math.max(0, Math.round(o.stretch ?? 0));
  const fromEnd = pin === 'bottom' || pin === 'right', field = o.field ?? null;
  // weight of every line: 0 at the pinned edge
  const wt = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) : 1;
    const along = rows ? pin === 'top' || pin === 'bottom' : pin === 'left' || pin === 'right';
    wt[i] = pin === 'ends' ? Math.sin(Math.PI * u) : along ? Math.pow(fromEnd ? 1 - u : u, bend) : 1;
  }
  // squash and stretch KEEP THE VOLUME when `volume` > 0: lines get longer about their middle as the stack gets
  // shorter (and thinner as it grows), by (1 / s)^volume, held to `bulge` px a side
  const vol = Math.max(0, Math.min(1, o.volume ?? 0)), bulge = vol > 0 ? Math.max(0, Math.round(o.bulge ?? len * 0.25)) : 0;
  const px = (rows ? amp : grow) + (rows ? bulge : 0), py = (rows ? grow : amp) + (rows ? 0 : bulge), fw = w + px * 2, fh = h + py * 2;
  const shifts = new Int8Array(n), V = new Float64Array(8), VER = 0, CUR = 1, STEP = 2, SX = 3, SV = 4, WANT = 5, HZ = 6, LT = 7;
  const NL = new Int32Array(2);                                 // lines drawn now, lines wanted
  NL[0] = NL[1] = n; V[STEP] = -1; V[WANT] = 1; V[HZ] = hz0; V[LT] = -1;
  const re = o.react && !o.plane ? o.react : null, rReach = re ? re.reach ?? 14 * UK : 0, rGain = re ? re.gain ?? 0.5 : 0, rF = re ? re.f ?? 1.6 : 0, rZ = re ? re.z ?? 0.3 : 0;
  const stat = new Float32Array(2);
  /** @type {Item} */
  const item = {
    cx: lx - px, cy: ly - py, wx: lx - px, wy: ly - py, fw, fh, on: false, live: true, mark: 0, uA: S.under(fw * fh), uU: S.under(fw * fh),
    changed: () => V[VER] !== V[CUR],
    commit() { V[CUR] = V[VER]; NL[0] = NL[1]; },
    draw(/** @type {any} */ St) {
      const A = St.A, U = St.U, W = St.W, H = St.H, sA = art.albedo, sU = art.aux, M = St.M, sM = M ? matOf(art, w, h) : null;
      const m = NL[0], s = m / n;
      // the length of every line now (volume kept): k = (n / m)^volume, held to the footprint
      let kv = vol > 0 && m !== n ? Math.pow(n / m, vol) : 1;
      if (kv > 1 + (2 * bulge) / len) kv = 1 + (2 * bulge) / len;
      const ext = kv === 1 ? 0 : Math.max(-(len >> 1) + 1, Math.round((len * (kv - 1)) / 2)), half = (len - 1) / 2;
      for (let j = 0; j < m; j++) {
        // line j of the drawn stack (counted from the pinned edge) shows source line si
        const k = Math.min(n - 1, Math.floor(j / s)), si = fromEnd ? n - 1 - k : k, dj = fromEnd ? n - 1 - j : j, d = shifts[si];
        if (rows) {
          const y = ly + dj;
          if (y < 0 || y >= H) continue;
          if (ext !== 0) {
            for (let q = -ext; q < len + ext; q++) { const c = Math.round((q - half) / kv + half), x = lx + q + d; if (c >= 0 && c < len && x >= 0 && x < W) put(A, U, (y * W + x) * 4, sA, sU, (si * w + c) * 4, M_Z, 0, false, M, sM); }
            continue;
          }
          for (let c = 0; c < len; c++) { const x = lx + c + d; if (x >= 0 && x < W) put(A, U, (y * W + x) * 4, sA, sU, (si * w + c) * 4, M_Z, 0, false, M, sM); }
        } else {
          const x = lx + dj;
          if (x < 0 || x >= W) continue;
          if (ext !== 0) {
            for (let q = -ext; q < len + ext; q++) { const r = Math.round((q - half) / kv + half), y = ly + q + d; if (r >= 0 && r < len && y >= 0 && y < H) put(A, U, (y * W + x) * 4, sA, sU, (r * w + si) * 4, M_Z, 0, false, M, sM); }
            continue;
          }
          for (let r = 0; r < len; r++) { const y = ly + r + d; if (y >= 0 && y < H) put(A, U, (y * W + x) * 4, sA, sU, (r * w + si) * 4, M_Z, 0, false, M, sM); }
        }
      }
    },
  };
  /** the shift of every line from the field (and the push spring), continuous from the pinned edge */
  const solve = () => {
    let moved = 0, prev = 0;
    const mx = kx + (w >> 1), my = ky + (h >> 1);                // whole px: a float handed to field.at would be a heap number
    for (let q = 0; q < n; q++) {
      const i = fromEnd ? n - 1 - q : q;
      let d = V[SX];
      if (field) { if (rows) field.at(mx, ky + i, O2); else field.at(kx + i, my, O2); d += (rows ? O2[0] : O2[1]) * gain; }
      let s = Math.round(d * wt[i]);
      s = s > amp ? amp : s < -amp ? -amp : s;
      if (q > 0) s = s > prev + 1 ? prev + 1 : s < prev - 1 ? prev - 1 : s;   // never tears
      if (s !== shifts[i]) { moved += Math.abs(s - shifts[i]); shifts[i] = s; }
      prev = s;
    }
    const m = Math.max(1, Math.min(n + grow, Math.round(n * V[WANT])));
    if (m !== NL[1]) { moved += Math.abs(m - NL[1]); NL[1] = m; }
    if (moved) V[VER]++;
    stat[0] = moved;
  };
  let uploads = 0;
  const kit = {
    kind: 'warp', bounds: new Float32Array([kx - px, ky - py, fw, fh]), count: n, reactive: !!re, stat, shifts, field, art, w, h,
    always: true,
    /** @type {import('./core.js').Plane | null | undefined} */ plane: undefined,
    get x() { return kx; },
    get y() { return ky; },
    get uploads() { return uploads; },
    /** lines drawn now along the stretch axis (n at rest) */
    get lines() { return NL[1]; },
    /** Squash (< 1) or stretch (> 1) the stack of lines from the pinned edge (rows: its height, cols: its width); held
     *  to what `stretch` allows (1 + stretch / lines), and said once when it is asked for more. @param {number} s */
    stretchTo(s) {
      V[WANT] = s > 0 ? s : 1;
      if (!SAID.stretch && Math.round(n * V[WANT]) > n + grow) {
        SAID.stretch = 1;
        if (typeof console !== 'undefined') console.warn(`[painted] createWarp.stretchTo(${s}): this warp has ${n} ${rows ? 'rows' : 'columns'} and \`stretch: ${grow}\`, so it is held at ${n + grow} lines (stretchTo ${Math.round((1 + grow / n) * 1000) / 1000}); give createWarp \`stretch\` the extra ${rows ? 'rows' : 'columns'} it may take (${Math.round(n * V[WANT]) - n} for this call)`);
      }
    },
    /** a body or an impact passes (the manager calls it): the push spring is kicked */
    bump(/** @type {number} */ _x, /** @type {number} */ _y, /** @type {number} */ vx, /** @type {number} */ vy) {
      if (!re) return false;
      V[SV] += (rows ? vx : vy) * rGain * 0.25;
      return true;
    },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      let t = ctx.v[CT];
      const T = ctx.v[CLOOP];
      if (T !== V[LT]) { V[LT] = T; V[HZ] = T > 0 && hz0 > 0 ? Math.max(1, Math.round(T * hz0)) / T : hz0; V[STEP] = -1; }
      if (T > 0) t -= Math.floor(t / T) * T;
      if (field && field.update) field.update(dt, ctx);         // a field nobody added to the manager still steps (once a tick)
      if (re && !(T > 0) && dt > 0) {
        const target = ctx.dist.push(kx + w * 0.5, ky + h * 0.5, rReach) * rGain, om = TAU * rF;
        V[SV] += ((target - V[SX]) * om * om - V[SV] * 2 * rZ * om) * dt; V[SX] += V[SV] * dt;
      } else if (T > 0) { V[SX] = V[SV] = 0; }
      const st = V[HZ] > 0 ? Math.floor(t * V[HZ] + 1e-6) : Math.round(t * 1e4);
      if (st !== V[STEP]) { V[STEP] = st; solve(); } else stat[0] = 0;
    },
    compose() { return S.flush(); },
    /** @param {any} r */
    sync(r) { S.flush(); uploads += S.upload(r, name); },
    /** Put the px back as they were painted and stop. */
    remove() {
      shifts.fill(0); NL[1] = n; V[VER]++;
      S.flush();
      const k = S.items.indexOf(item);
      if (k >= 0) S.items.splice(k, 1);
      item.on = item.live = false;
    },
    reset() { shifts.fill(0); NL[1] = n; V[WANT] = 1; V[SX] = V[SV] = 0; V[STEP] = -1; V[VER]++; stat[0] = stat[1] = 0; },
  };
  S.items.push(item);
  S.flush();
  return onPlane(/** @type {any} */ (kit), o.plane, kx, ky);
}
