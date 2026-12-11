// @ts-check
// paint/build — BUILT STRUCTURES AS LIT FORMS: walls, roofs, decks, trusses, hulls and canvas painted into a PixelBuf
// with a PLANE NORMAL on every px, so the engine's key light models them (a roof slope brighter than the wall under
// it, the side of a box darker than its front, a hull's belly turning into shade) instead of one flat value per
// building. The albedo stays MATERIAL: one body tone per part, moved by whole ramp steps for seams (−1), worn edges
// and caps (+1) and a drift between boards / tabs / cloths (± 1 on a share of them). No shade is painted: where a
// part must be dark it gets a normal that faces away from the light (the butt row under a shingle course, the row
// under a deck's lip, the turn of a bilge, the underside of an envelope) and the light does the rest.
//
//   buildWall(pb, x, y, w, h, o)             a wall: FRONT plane + an optional SIDE plane, courses, openings (door voids,
//                                            windows, shutters, lit panes), plank shadow, eave shade, deep darks
//   wallOpenings(w, h, o)                    a seeded layout of doors and windows for buildWall
//   buildRoof(pb, o)                         'slope' (one plane) | 'pitched' (two) | 'hip' (three), shingle / plank rows
//   buildDeck(pb, x, y, w, h, o)             plank deck seen from the side: lit top boards over a fascia
//   buildTruss(pb, x0, y0, x1, y1, w0, o)    lattice between two points: chords, posts, diagonals (masts, jibs, piers)
//   buildHull(pb, o)                         a hull side-on: sheer, raked ends, strakes that converge, belly normals
//   buildCanvas(pb, x, y, w, h, o)           cloth: an 'envelope' (gores round a ball that narrows to a neck) or a
//                                            'panel' (sail, awning, banner) with seams, drift, patches, bands, a net
//
// Conventions (as every paint module): YOUR ramp (dark → light) and `body` = the ramp step of the mid tone; the brush
// z / occ / emis of the PixelBuf are used as they are (set them first: pb.brush({ z, occ })), normals are written per
// px and the brush normal is flat again on return. Normals are −1..1 with y down: ny −1 faces up (a high sun lights
// it), nx −1 faces left. Everything is a pure function of the arguments and `seed`. Each returns the px it wrote.
//
//   L.brush({ z: stack.planes[1].z, occ: 0 });
//   buildWall(L, 200, 120, 46, 30, { ramp: WOOD, courses: 'plank', side: 9, sideOn: 'right', openings: [{ x: 8, y: 9, w: 6, h: 8 }] });
//   buildRoof(L, { x: 196, y: 104, w: 63, h: 17, kind: 'hip', ramp: SLATE, rows: 'shingle' });
//   buildTruss(L, 300, 150, 300, 60, 12, { ramp: IRON, bay: 12, pattern: 'x' });        // a lattice mast
//   buildCanvas(L, 80, 20, 70, 84, { ramp: CLOTH, gores: 9, patches: 4, bands: [{ at: 0.5, h: 7, ramp: TRIM }] });

import { hash2 } from '../core/rng.js';
import { rampAt } from './tone.js';
import { quantNormal, SHAPE_N, bandIndex } from './surface.js';
import { scaleOf } from '../core/scale.js';
import { shapePoly, shapeRect, shapeOp } from './form-shape.js';
import { formPlane, formRidged, formFlat, formBevel } from './form-frame.js';
import { patternOf } from './form-material.js';
import { paintSurface } from './form-surface.js';

/** @typedef {import('../gfx/pixelbuf.js').PixelBuf} PixelBuf */

const nb = (/** @type {number} */ v) => Math.round((v < -1 ? -1 : v > 1 ? 1 : v) * 127 + 128);
/** one px through the brush (z-tested) with its own normal @param {PixelBuf} pb */
function putN(pb, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ color, /** @type {number} */ nx, /** @type {number} */ ny) {
  pb.nx = nb(nx); pb.ny = nb(ny); pb.put(x, y, color);
}
/** whole-step drift of one board / tab / cloth: +1 on vary / 2 of them, −1 on vary / 2, else 0 */
const drift = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ seed, /** @type {number} */ vary) => {
  const h = hash2(a, b, seed + 9);
  return h < vary * 0.5 ? 1 : h < vary ? -1 : 0;
};
/** jittered left edge of board `col` (pitch px wide, ± 20 %): seams that are not a ruled grid */
const edgeOf = (/** @type {number} */ col, /** @type {number} */ pitch, /** @type {number} */ seed) => col * pitch + Math.round((hash2(col, 7, seed) - 0.5) * pitch * 0.4);
/** the board that holds local x */
function boardAt(/** @type {number} */ lx, /** @type {number} */ pitch, /** @type {number} */ seed) {
  let col = Math.floor(lx / pitch);
  if (lx < edgeOf(col, pitch, seed)) col--; else if (lx >= edgeOf(col + 1, pitch, seed)) col++;
  return col;
}

/** Result slot of the course sampler: step offset, is it a seam, the seam's own normal (0, 0 = keep the plane's). */
const CS = { d: 0, seam: false, nx: 0, ny: 0 };
/**
 * Courses of a face at local px (lx, ly): 'plank' boards lying (a lap line under each, butt joints), 'board' boards
 * standing (jittered seams, a board end here and there), 'block' courses of blocks in bond, 'none'.
 * @param {string} kind @param {number} lx @param {number} ly @param {number} pitch @param {number} seed @param {number} vary
 */
function course(kind, lx, ly, pitch, seed, vary) {
  CS.d = 0; CS.seam = false; CS.nx = 0; CS.ny = 0;
  if (kind === 'none') return CS;
  let a = 0, b = 0;
  if (kind === 'plank') {
    const row = Math.floor(ly / pitch), L = pitch * (5 + ((hash2(row, 1, seed) * 5) | 0)), q = lx + ((hash2(row, 2, seed) * L) | 0);
    a = Math.floor(q / L); b = row;
    if (ly - row * pitch === pitch - 1) { CS.seam = true; CS.ny = 0.45; } else if (q - a * L === 0) CS.seam = true;
  } else if (kind === 'board') {
    a = boardAt(lx, pitch, seed); b = 0;
    const end = pitch * 6 + 5;
    if (lx === edgeOf(a + 1, pitch, seed) - 1) { CS.seam = true; CS.nx = 0.45; }
    else if (hash2(a, 3, seed) < 0.35 && (ly + ((hash2(a, 4, seed) * end) | 0)) % end === 0) { CS.seam = true; CS.ny = 0.45; }
  } else if (kind === 'block') {
    const row = Math.floor(ly / pitch), bw = pitch * 2, q = lx + ((row & 1) ? pitch : 0) + ((hash2(row, 5, seed) * 3) | 0);
    a = Math.floor(q / bw); b = row;
    if (ly - row * pitch === pitch - 1) { CS.seam = true; CS.ny = 0.4; } else if (q - a * bw === bw - 1) CS.seam = true;
  } else throw new Error(`paint/build: unknown courses '${kind}' (plank, board, block, none)`);
  CS.d = CS.seam ? -1 : drift(a, b, seed, vary);
  return CS;
}

/**
 * @typedef {{ x: number, y: number, w: number, h: number, kind?: 'void'|'door'|'window'|'shutter'|'lit', step?: number,
 *   emis?: number, sill?: boolean, ramp?: ArrayLike<number>, color?: number, recess?: number, leaf?: number }} WallOpening
 */

/**
 * A seeded LAYOUT OF OPENINGS for a wall front of w × h px: `doors` door voids standing on the floor, a row of windows
 * at head height between and beside them, of which a share is `lit` and a share `shuttered`; sizes vary a little, none
 * overlap, none touch the corners. Pass the result as buildWall's `openings`.
 * @param {number} w @param {number} h
 * @param {{ doors?: number, windows?: number, lit?: number, shuttered?: number, door?: ArrayLike<number>, window?: ArrayLike<number>,
 *   leaf?: number, color?: number, emis?: number, seed?: number, unit?: any }} [o]
 *   doors (1) · windows (as many as fit, at most 4) · lit share of the windows (0.3) · shuttered share (0.3) · door [w, h]
 *   px ([28 % of w up to 14, 62 % of h]) · window [w, h] px ([5, 6]) (the 14 and the window are as at 640 × 360 and
 *   scale with the frame: the ambient one, or `unit`) · leaf 0..1 share of doors with a leaf (0.4) ·
 *   color / emis of a lit pane
 * @returns {WallOpening[]}
 */
export function wallOpenings(w, h, o = {}) {
  const seed = o.seed ?? 0, nd = Math.max(0, Math.round(o.doors ?? 1));
  const SC = scaleOf(o.unit);
  const dw = Math.round(o.door ? o.door[0] : Math.max(4, Math.min(SC.px(14), w * 0.28))), dh = Math.round(o.door ? o.door[1] : Math.max(5, h * 0.62));
  const ww = Math.round(o.window ? o.window[0] : SC.px(5, 3)), wh = Math.round(o.window ? o.window[1] : SC.px(6, 3));
  /** @type {WallOpening[]} */ const out = [];
  /** @type {number[]} */ const taken = [];                                             // x0, x1 of what stands on the floor line
  for (let k = 0; k < nd; k++) {
    const slot = w / nd, dx = Math.round(slot * k + 2 + hash2(k, 61, seed) * Math.max(0, slot - dw - 4));
    if (dx + dw > w - 2 || dw < 3) continue;
    const dd = Math.max(3, dw - ((hash2(k, 62, seed) * 3) | 0));
    out.push({ x: dx, y: h - dh, w: dd, h: dh, kind: 'door', leaf: hash2(k, 63, seed) < (o.leaf ?? 0.4) ? 0.3 + 0.3 * hash2(k, 64, seed) : 0 });
    taken.push(dx - 2, dx + dd + 2);
  }
  const wy = Math.max(2, Math.round(h - dh + 1 + hash2(7, 65, seed) * 2)), fit = Math.max(0, Math.floor((w - 4) / (ww + 4)));
  const nw = Math.min(fit, Math.max(0, Math.round(o.windows ?? Math.min(4, fit))));
  for (let k = 0, tries = 0; k < nw && tries < nw * 6; tries++) {
    const wx = 2 + Math.round(hash2(tries, 66, seed) * Math.max(0, w - ww - 4));
    let free = wy + wh < h - 1;
    for (let q = 0; q < taken.length && free; q += 2) if (wx + ww > taken[q] && wx < taken[q + 1]) free = false;
    if (!free) continue;
    const hq = hash2(k, 67, seed), kind = hq < (o.lit ?? 0.3) ? 'lit' : hq < (o.lit ?? 0.3) + (o.shuttered ?? 0.3) ? 'shutter' : 'window';
    out.push({ x: wx, y: wy, w: ww, h: wh, kind, color: kind === 'lit' ? o.color : undefined, emis: kind === 'lit' ? o.emis : undefined });
    taken.push(wx - 2, wx + ww + 2); k++;
  }
  return out;
}

/**
 * A WALL as two planes: the FRONT (flat to the viewer, or `face`) and, with `side` > 0, a SIDE face beside it whose
 * normal looks sideways, so a key from the left lights a left side and leaves a right side dark: a box, not a card.
 * `skew` lifts the side face as it recedes (an oblique view). Courses run round the corner.
 * OPENINGS are recessed (farther by `recess` depth bytes) and come in kinds:
 *   'void'     (default) a dark hole with a head row that faces down and a sill that faces up
 *   'door'     a dark VOID down to the floor (no sill) inside jambs and a lintel a step lighter, the lintel throwing a
 *              shade row into it; `leaf` 0..1 = that share of it closed by a door leaf of boards standing open
 *   'window'   a dark pane in a frame a step lighter, a cross of glazing bars when it is ≥ 5 px, a sill
 *   'shutter'  closed shutters: slats (every other row a step darker, facing down), a split down the middle, a sill
 *   'lit'      a lit pane (`color`, or the `ramp`'s step; `emis` 200) behind dark glazing bars, a sill: a window that glows
 * wallOpenings(w, h, …) lays out a seeded set of them. The DARKS a far building needs (it is the darkest, most
 * detailed thing of a far band, and a lit box without them reads as a pale card):
 *   shadow     px of shade beside every board seam ('board': the px before the seam, the lee side of each plank;
 *              'plank': the row over each lap line) a step darker — the vertical plank shadow
 *   eave       rows under the top edge in the roof's shade: a step darker (two with `deep`), facing down, ragged by
 *              a row from board to board
 *   deep       true: voids, seams and the eave band use the DARKEST steps of the ramp (step 0 for voids) instead
 *              of body − 2, so they survive a day haze on a far plane; `keyShade` 0..1 also writes that key shade
 *              (paintKeyShade's byte) into them, for a layer BEHIND the play plane under env.sun.farShadow — the key
 *              then never lifts them. Leave keyShade 0 on the play plane (that byte is the occluder there).
 * Solves: far buildings that take one light value; sheds, towers, warehouses, cabins, piers of stacked blocks.
 * @param {PixelBuf} pb @param {number} x @param {number} y front face left / top px @param {number} w @param {number} h front size px
 * @param {{ ramp: ArrayLike<number>, body?: number, courses?: 'plank'|'board'|'block'|'none', pitch?: number, vary?: number,
 *   side?: number, sideOn?: 'left'|'right', skew?: number, tilt?: number, sideStep?: number, face?: ArrayLike<number>,
 *   plinth?: number, trim?: number, seed?: number, shadow?: number, eave?: number, deep?: boolean, keyShade?: number,
 *   openings?: ReadonlyArray<WallOpening> }} o
 *   body ramp step (the middle one) · courses ('plank') · pitch px of a course (4) · vary share of boards a step up /
 *   down (0.3) · side px of the side face (0) on `sideOn` ('right') · skew px the side face climbs over its width (0) ·
 *   tilt length of the side normal (0.75) · sideStep material step of the side face (0) · face [nx, ny] of the front
 *   (flat) · plinth px of a base course a step darker with a lit ledge (0) · trim px of corner boards a step lighter
 *   (0) · shadow px (0) · eave rows (0) · deep (false) · keyShade (0) · openings in px from the front's top-left:
 *   kind ('void') · step = ramp step of the opening (body − 2; `deep`: 0) · emis 0..255 · sill (true; a door: false) ·
 *   recess depth bytes (2) · ramp / color of the pane · leaf 0..1 ('door')
 *
 * `surface: true` — THE SAME WALL AS A PRESET OVER THE SURFACE PRIMITIVES (form-*.js): the front is a rect less its
 * openings on a face-on form (or a plane with the normal `face`), the side a plane yawed `turn`° (62) whose courses
 * foreshorten, each opening a sunk surface (a groove bevel: lit sill, shaded head) in its own tone, a lit one
 * emitting. The courses are a pattern in the wall's own px ('plank' / 'board' = boards along / down it, 'block' =
 * courses), so `wear`, `detail` and `props` (LightProps) work as on any surface. Without it, the painter described above.
 * @returns {number} px written
 */
export function buildWall(pb, x, y, w, h, o) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (/** @type {any} */ (o).surface) return wallSurface(pb, x, y, w, h, /** @type {any} */ (o));
  const ramp = o.ramp, body = o.body ?? (ramp.length >> 1), seed = o.seed ?? 0, kind = o.courses ?? 'plank';
  const SC = scaleOf(/** @type {any} */ (o).unit ?? pb);                    // px defaults scale with the frame (core/scale.js)
  const pitch = Math.max(2, Math.round(o.pitch ?? SC.px(4, 2))), vary = o.vary ?? 0.3, tilt = o.tilt ?? 0.75;
  const side = Math.max(0, Math.round(o.side ?? 0)), sgn = (o.sideOn ?? 'right') === 'left' ? -1 : 1, skew = Math.round(o.skew ?? 0);
  const fnx = o.face ? +o.face[0] : 0, fny = o.face ? +o.face[1] : 0, plinth = Math.round(o.plinth ?? 0), trim = Math.round(o.trim ?? 0);
  const sideStep = o.sideStep ?? 0, zb0 = pb.zb, em0 = pb.emis, zt0 = pb.ztest, occ0 = pb.occ;
  const shadow = Math.max(0, Math.round(o.shadow ?? 0)), eave = Math.max(0, Math.round(o.eave ?? 0)), deep = !!o.deep;
  const ks = Math.round(Math.min(1, Math.max(0, o.keyShade ?? 0)) * 255), seamD = deep ? -2 : -1, voidStep = deep ? 0 : body - 2;
  /** rows of eave shade over column i: ragged by a row from board to board */
  const eaveAt = (/** @type {number} */ i) => (eave > 0 ? eave + (hash2(Math.floor(i / Math.max(2, pitch)), 31, seed) < 0.4 ? 1 : 0) : 0);
  let n = 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      course(kind, i, j, pitch, seed, vary);
      let d = CS.d, nx = CS.seam && (CS.nx || CS.ny) ? CS.nx : fnx, ny = CS.seam && (CS.nx || CS.ny) ? CS.ny : fny, dark = false;
      if (CS.seam) { d = seamD; dark = deep; }
      else if (shadow > 0) {
        // the plank's own shade: the px before a board's seam / the rows over a lap line
        let near = false;
        for (let q = 1; q <= shadow && !near; q++) { course(kind, kind === 'plank' ? i : i + q, kind === 'plank' ? j + q : j, pitch, seed, vary); near = CS.seam && (kind === 'plank' ? CS.ny > 0 : kind === 'board' ? CS.nx > 0 : false); }
        if (near) { d = Math.min(d, 0) - 1; if (kind === 'plank') ny = 0.3; else nx = 0.3; }
      }
      if (trim > 0 && (i < trim || i >= w - trim)) { d = 1; nx = fnx; ny = fny; dark = false; }
      if (plinth > 0 && j >= h - plinth) { d = -1; nx = fnx; ny = fny; if (j === h - plinth) { d = 0; nx = 0; ny = -0.6; } }
      const ev = eaveAt(i);
      if (j < ev) { d = Math.min(d, 0) - (deep && j < ev - 1 ? 2 : 1); nx = 0; ny = 0.5; dark = true; }
      pb.occ = dark && ks ? ks : occ0;
      putN(pb, x + i, y + j, rampAt(ramp, body + d), nx, ny); n++;
    }
  }
  pb.occ = occ0;
  for (let i = 0; i < side; i++) {
    const up = Math.round((skew * (i + 1)) / side), px = sgn > 0 ? x + w + i : x - 1 - i;
    for (let j = 0; j < h; j++) {
      course(kind, w + i * 2, j, pitch, seed, vary);          // boards foreshortened on the side face, rows carried round
      let d = (CS.seam ? seamD : CS.d) + sideStep, nx = sgn * tilt, ny = CS.seam && CS.ny ? CS.ny : 0;
      if (plinth > 0 && j >= h - plinth) { d = sideStep - 1; ny = j === h - plinth ? -0.4 : 0; }
      if (j < eave) { d = Math.min(d, sideStep) - 1; ny = 0.5; }
      if (ny) nx *= 0.8;
      putN(pb, px, y + j - up, rampAt(ramp, body + d), nx, ny); n++;
    }
  }
  if (o.openings) {
    for (const op of o.openings) {
      const ox = Math.max(0, Math.round(op.x)), oy = Math.max(0, Math.round(op.y));
      const ow = Math.min(w - ox, Math.round(op.w)), oh = Math.min(h - oy, Math.round(op.h));
      if (ow < 1 || oh < 1) continue;
      const kd = op.kind ?? 'void', R = op.ramp ?? ramp, st = op.step ?? (kd === 'shutter' ? body - 1 : voidStep), lit = kd === 'lit';
      if (kd !== 'void' && kd !== 'door' && kd !== 'window' && kd !== 'shutter' && kd !== 'lit') throw new Error(`buildWall: unknown opening kind '${kd}' (void, door, window, shutter, lit)`);
      const emis = (op.emis ?? (lit ? 200 : 0)) & 255, cross = (kd === 'window' || lit) && ow >= 5 && oh >= 5, mx = ow >> 1, my = oh >> 1;
      const leafW = kd === 'door' ? Math.round(ow * Math.min(0.9, Math.max(0, op.leaf ?? 0))) : 0;
      pb.ztest = false; pb.zb = Math.min(254, zb0 + (op.recess ?? 2));
      for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) {
        if (pb.zAt(x + ox + i, y + oy + j) !== zb0) continue;                 // only our own wall px (never something painted in front)
        const head = j === 0 && oh > 2 && !emis;
        let c = rampAt(R, head ? st - 1 : st), ny = head ? 0.5 : 0, nx = 0, em = emis, dk = !lit && kd !== 'shutter';
        if (lit) { c = op.color ?? rampAt(R, R.length - 1); if (cross && (i === mx || j === my)) { c = rampAt(ramp, voidStep); em = 0; } }
        else if (kd === 'window' && cross && (i === mx || j === my)) { c = rampAt(ramp, body - 1); dk = false; }
        else if (kd === 'shutter') { const slat = (j & 1) === 1; c = rampAt(ramp, i === mx ? body - 2 : slat ? st - 1 : st); ny = slat ? 0.45 : 0; }
        else if (kd === 'door' && i < leafW) { c = rampAt(ramp, i === leafW - 1 || (i % Math.max(2, pitch)) === 0 ? body - 2 : body - 1); nx = 0.35; dk = false; }
        pb.emis = em; pb.occ = dk && ks ? ks : occ0;
        putN(pb, x + ox + i, y + oy + j, c, nx, ny); n++;
      }
      pb.emis = em0; pb.occ = occ0; pb.zb = Math.max(1, zb0 - 1);
      const sill = op.sill ?? kd !== 'door';
      if (sill && oy + oh < h) for (let i = -1; i <= ow; i++) {
        if (ox + i < 0 || ox + i >= w || pb.zAt(x + ox + i, y + oy + oh) !== zb0) continue;
        putN(pb, x + ox + i, y + oy + oh, rampAt(ramp, body + 1), 0, -0.7); n++;
      }
      // the frame: jambs and a lintel a step lighter (door, window, lit), where the wall has room for them
      if (kd === 'door' || kd === 'window' || lit) {
        const fc = rampAt(ramp, body + 1);
        for (let j = -1; j < oh; j++) for (let s2 = 0; s2 < 2; s2++) {
          const fx2 = s2 ? ox + ow : ox - 1, fy2 = oy + j;
          if (fx2 < 0 || fx2 >= w || fy2 < 0 || pb.zAt(x + fx2, y + fy2) !== zb0) continue;
          putN(pb, x + fx2, y + fy2, fc, s2 ? 0.3 : -0.3, 0); n++;
        }
        if (oy > 0) for (let i = 0; i < ow; i++) { if (pb.zAt(x + ox + i, y + oy - 1) !== zb0) continue; putN(pb, x + ox + i, y + oy - 1, fc, 0, -0.5); n++; }
      }
      pb.zb = zb0; pb.ztest = zt0;
    }
  }
  pb.zb = zb0; pb.emis = em0; pb.ztest = zt0; pb.occ = occ0; pb.nx = 128; pb.ny = 128;
  return n;
}

/**
 * A ROOF as planes with courses. The box is the roof's: (x, y) its top-left, w the EAVE width, h its height.
 *   'slope'    one plane that looks up at the viewer (the eave side of a pitched roof, a lean-to); `top` = [a, b] px the
 *              top edge is inset on the left / right (a trapezoid, a parallelogram with a negative inset)
 *   'pitched'  two planes that meet on a line from the ridge point (`ridge` 0..1 across w, `flat` px of level ridge)
 *              down to `split` 0..1 on the eave: the left one faces up-left, the right one up-right (a cap, a spire,
 *              a pyramid seen off-centre, a gable seen from above)
 *   'hip'      a trapezoid in three planes: the long slope facing the viewer between two hip ends that turn away
 * A key from one side lights one plane and leaves the other in half-tone; from above it lights all of them more than
 * the wall below. rows: 'shingle' = courses of tabs in bond, each course over a butt row that faces DOWN (its own
 * shade line), a share of tabs a step up / down and a few missing (2 steps down, flat); 'plank' = boards running down
 * the slope; 'none'. The ridge and the hip lines get a lit cap, the eave an underside row. Painted `lift` depth bytes
 * nearer than the brush, so it sits over the wall it covers.
 * @param {PixelBuf} pb
 * @param {{ x: number, y: number, w: number, h: number, ramp: ArrayLike<number>, body?: number, kind?: 'slope'|'pitched'|'hip',
 *   top?: ArrayLike<number>, ridge?: number, flat?: number, split?: number, side?: number, rows?: 'shingle'|'plank'|'none',
 *   pitch?: number, tab?: number, vary?: number, worn?: number, tilt?: number, sideTilt?: number, face?: ArrayLike<number>,
 *   eave?: number, cap?: number, lift?: number, seed?: number, deep?: boolean, keyShade?: number }} o
 *   deep: the butt rows, the board seams and the eave row two steps down instead of one (the darks a far roof keeps under
 *   a day haze); keyShade 0..1 also writes that key shade into them (layers BEHIND the play plane, env.sun.farShadow) ·
 *   pitch px of a course / board (4) · tab px of a shingle (pitch × 1.5 + 1) · vary (0.3) · worn share of missing tabs
 *   (0.05) · tilt length of the front plane's normal (0.6) · sideTilt of the side planes (0.8) · face [nx, ny] of the
 *   'slope' plane instead of straight up · side px of a hip end at the eave (45 % of the inset) · eave rows (1) ·
 *   cap rows (1; 0 = none) · lift depth bytes (3)
 *
 * `surface: true` — THE SAME ROOF AS A PRESET OVER THE SURFACE PRIMITIVES (form-*.js), and the worked example of a
 * pitched thing: each plane is a shapePoly, a formPlane pitched `angle`° (the side planes yawed `turn`°) with saw
 * ridges along its courses, and a material whose 'tiles' (rows 'shingle') or 'boards' (rows 'plank') pattern is laid
 * in the PLANE's own px, so the courses foreshorten with the pitch, lean on the side planes and take different light
 * on each. `pitch` and `tab` are then surface px (defaults 7 and 11 as at 640 × 360, scaled); `worn` is wear; `detail`
 * 0..1 is the plane's level of detail (far: tone patches only); `props` are the material's LightProps. Without
 * `surface`, the painter described above.
 * @returns {number} px written
 */
export function buildRoof(pb, o) {
  if (/** @type {any} */ (o).surface) return roofSurface(pb, /** @type {any} */ (o));
  const x = Math.round(o.x), y = Math.round(o.y), w = Math.max(1, Math.round(o.w)), h = Math.max(1, Math.round(o.h));
  const kind = o.kind ?? 'slope', rows = o.rows ?? 'shingle', ramp = o.ramp, body = o.body ?? (ramp.length >> 1), seed = o.seed ?? 0;
  if (kind !== 'slope' && kind !== 'pitched' && kind !== 'hip') throw new Error(`buildRoof: unknown kind '${kind}' (slope, pitched, hip)`);
  if (rows !== 'shingle' && rows !== 'plank' && rows !== 'none') throw new Error(`buildRoof: unknown rows '${rows}' (shingle, plank, none)`);
  const pitch = Math.max(2, Math.round(o.pitch ?? scaleOf(/** @type {any} */ (o).unit ?? pb).px(4, 2))), tab = Math.max(2, Math.round(o.tab ?? pitch * 1.5 + 1));
  const vary = o.vary ?? 0.3, worn = o.worn ?? 0.05, tilt = o.tilt ?? 0.6, st = o.sideTilt ?? 0.8;
  const eave = o.eave ?? 1, cap = o.cap ?? 1, zb0 = pb.zb, occR = pb.occ, dk = o.deep ? -2 : -1;
  const ksR = Math.round(Math.min(1, Math.max(0, o.keyShade ?? 0)) * 255);
  let a = 0, b = 0, tL = 0, eL = 0, tR = w, eR = w;                 // top insets; the split lines at the top / at the eave
  if (kind === 'pitched') {
    const rx = (o.ridge ?? 0.5) * w, fl = o.flat ?? 0;
    a = Math.max(0, rx - fl / 2); b = Math.max(0, w - rx - fl / 2); tL = rx; eL = (o.split ?? o.ridge ?? 0.5) * w;
  } else if (kind === 'hip') {
    a = o.top ? +o.top[0] : Math.min(w * 0.4, h * 0.9); b = o.top ? +o.top[1] : Math.min(w * 0.4, h * 0.9);
    tL = a; eL = o.side ?? a * 0.45; tR = w - b; eR = w - (o.side ?? b * 0.45);
  } else if (o.top) { a = +o.top[0]; b = +o.top[1]; }
  const fx = kind === 'slope' && o.face ? +o.face[0] : 0, fy = kind === 'slope' && o.face ? +o.face[1] : -tilt;
  pb.zb = Math.max(1, zb0 - (o.lift ?? 3));
  let n = 0;
  for (let j = 0; j < h; j++) {
    const t = h > 1 ? j / (h - 1) : 1, jj = h - 1 - j;
    let xl = Math.round(x + a * (1 - t)), xr = Math.round(x + w - b * (1 - t));
    if (xr <= xl) xr = xl + 1;
    const sL = x + tL + (eL - tL) * t, sR = x + tR + (eR - tR) * t;
    const c = Math.floor(jj / pitch), r = jj - c * pitch;
    for (let px = xl; px < xr; px++) {
      const pl = kind === 'slope' ? 0 : kind === 'pitched' ? (px + 0.5 < sL ? 1 : 2) : px + 0.5 < sL ? 1 : px + 0.5 >= sR ? 2 : 0;
      let nx = pl === 0 ? fx : pl === 1 ? -st * 0.89 : st * 0.89, ny = pl === 0 ? fy : -st * 0.45, d = 0;
      const onHip = kind !== 'slope' && (Math.abs(px + 0.5 - sL) < 0.75 || (kind === 'hip' && Math.abs(px + 0.5 - sR) < 0.75));
      if (cap > 0 && (j < cap || onHip) && jj >= eave) { d = 1; nx = 0; ny = -0.85; }
      else if (jj < eave) { d = dk; nx *= 0.4; ny = 0.6; }
      else if (rows === 'shingle') {
        const tw = pl === 0 ? tab : Math.max(2, Math.round(tab * 0.6));
        const q = px - x + ((c & 1) ? tw >> 1 : 0) + ((hash2(c, 5, seed) * 2) | 0), ti = Math.floor(q / tw);
        if (r === 0) { d = dk; nx *= 0.4; ny = 0.45; }                                   // the butt row: its own shade line
        else if (q - ti * tw === 0 && hash2(ti, c, seed + 5) < 0.75) d = -1;
        else {
          const hv = hash2(ti, c, seed + 9);
          if (hv < worn) { d = -2; nx = 0; ny = 0; } else d = hv < worn + vary * 0.5 ? 1 : hv < worn + vary ? -1 : 0;
        }
      } else if (rows === 'plank') {
        const col = boardAt(px - x, pitch, seed), end = pitch * 5 + 3;
        if (px - x === edgeOf(col + 1, pitch, seed) - 1) d = dk;
        else if ((jj + ((hash2(col, 4, seed) * end) | 0)) % end === 0) { d = dk; nx *= 0.4; ny = 0.45; }
        else d = drift(col, 0, seed, vary);
      }
      pb.occ = ksR && d === dk && d < 0 ? ksR : occR;
      putN(pb, px, y + j, rampAt(ramp, body + d), nx, ny); n++;
    }
  }
  pb.zb = zb0; pb.occ = occR; pb.nx = 128; pb.ny = 128;
  return n;
}

/**
 * A PLANK DECK seen from the side: `top` rows of boards that face UP (the walk surface: board ends as seams along x,
 * a clean worn first row, drawn 1 depth byte nearer as a lip) over a FASCIA that faces the viewer a step darker, with
 * a row under the lip and the bottom row facing down, lap lines every `fpitch` rows and, with `joist` > 0, joist ends
 * under the lip. Under a high key the top reads bright, the fascia mid, the line under the lip dark: a platform edge
 * that holds at any light. Solves: docks, jetties, gangways, balconies, scaffolds, bridge decks.
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {{ ramp: ArrayLike<number>, body?: number, top?: number, pitch?: number, fpitch?: number, joist?: number,
 *   vary?: number, tilt?: number, seed?: number }} o
 *   top rows of the walk surface (3) · pitch px of a board along x (9) · fpitch rows between lap lines of the fascia
 *   (4; 0 = none) · joist px between joist ends (0 = none) · vary (0.3) · tilt of the up / down normals (0.75)
 *   surface: true = the same slab as three surfaces (form-*.js): a top plane pitched to face up with its boards'
 *   ends as seams, a face-on fascia a step down with lap lines, an underside row that faces down; `wear`, `detail`,
 *   `props` as on any surface. Without it, the painter described above.
 * @returns {number} px written
 */
export function buildDeck(pb, x, y, w, h, o) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (/** @type {any} */ (o).surface) return deckSurface(pb, x, y, w, h, /** @type {any} */ (o));
  const ramp = o.ramp, body = o.body ?? (ramp.length >> 1), seed = o.seed ?? 0, vary = o.vary ?? 0.3, tilt = o.tilt ?? 0.75;
  const SC = scaleOf(/** @type {any} */ (o).unit ?? pb);                    // px defaults scale with the frame (core/scale.js)
  const top = Math.max(1, Math.min(h, Math.round(o.top ?? SC.px(3, 2)))), pitch = Math.max(3, Math.round(o.pitch ?? SC.px(9, 3)));
  const fp = Math.round(o.fpitch ?? SC.px(4, 2)), joist = Math.round(o.joist ?? 0), jh = Math.min(3, h - top - 2), zb0 = pb.zb;
  let n = 0;
  for (let j = 0; j < h; j++) {
    const fj = j - top;
    pb.zb = fj < 0 ? Math.max(1, zb0 - 1) : zb0;
    for (let i = 0; i < w; i++) {
      let d, nx = 0, ny = 0;
      if (fj < 0) {
        const col = boardAt(i, pitch, seed);
        ny = -tilt;
        d = j === 0 ? 1 : i === edgeOf(col + 1, pitch, seed) - 1 ? -1 : drift(col, 1, seed, vary);
      } else {
        d = -1;
        const jq = joist > 0 && fj >= 1 && fj <= jh ? (i + (joist >> 1)) % joist : 99;
        if (fj === 0) { d = -2; ny = 0.6 * tilt / 0.75; }
        else if (jq < 3) { d = 0; if (jq === 0) nx = -0.5; if (fj === jh) ny = 0.5; }
        else if (j === h - 1) ny = 0.6 * tilt / 0.75;
        else if (fp > 1 && fj % fp === fp - 1) { d = -2; ny = 0.4; }
      }
      putN(pb, x + i, y + j, rampAt(ramp, body + d), nx, ny); n++;
    }
  }
  pb.zb = zb0; pb.nx = 128; pb.ny = 128;
  return n;
}

/** one straight member, `th` px across its minor axis (uniform steps on a slope), its up side lit, its far side in shade */
function member(/** @type {PixelBuf} */ pb, /** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by,
  /** @type {number} */ th, /** @type {number} */ color, /** @type {number} */ tilt, /** @type {number} */ face) {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
  if (L < 0.5) { putN(pb, Math.round(ax), Math.round(ay), color, 0, -tilt); return; }
  let px = dy / L, py = -dx / L;                                    // across the member, turned to look up (a post: toward `face`)
  if (py > 1e-6 || (Math.abs(py) <= 1e-6 && px * face < 0)) { px = -px; py = -py; }
  const horiz = Math.abs(dx) >= Math.abs(dy), n = Math.max(1, Math.round(horiz ? Math.abs(dx) : Math.abs(dy)));
  const upAt = horiz ? 0 : px < 0 ? 0 : th - 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, cx = ax + dx * t, cy = ay + dy * t;
    const m0 = Math.round((horiz ? cy : cx) - (th - 1) / 2), M = Math.round(horiz ? cx : cy);
    for (let k = 0; k < th; k++) {
      const s = th === 1 || k === upAt ? 1 : th >= 3 && k === th - 1 - upAt ? -1 : 0;
      pb.nx = nb(px * tilt * s); pb.ny = nb(py * tilt * s);
      if (horiz) pb.put(M, m0 + k, color); else pb.put(m0 + k, M, color);
    }
  }
}

/**
 * A LATTICE / TRUSS between two points: two chords `w0` px apart at the start (→ `w1` at the end: a taper), posts
 * across at every bay and diagonals by `pattern`: 'z' one per bay, alternating (a zigzag), 'n' all the same way,
 * 'x' both (crossed), 'none'. Every member carries the normal ACROSS ITS OWN AXIS turned upward, so the two diagonal
 * directions of a lattice take different light (one set bright, one dim) and a chord's top px is lit over its
 * underside: the lattice reads as built of bars instead of a flat stencil. Members ≥ 3 px get a lit and a shaded edge.
 * Solves: lattice masts and jibs, gantries, pylons, bridge trusses, scaffolds, braced legs, radio towers.
 * @param {PixelBuf} pb @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 the axis
 * @param {number} w0 px between the chords' outer edges at (x0, y0)
 * @param {{ ramp: ArrayLike<number>, body?: number, w1?: number, bay?: number, pattern?: 'z'|'n'|'x'|'none', posts?: boolean,
 *   chord?: number, web?: number, webStep?: number, nodes?: number, tilt?: number, face?: number }} o
 *   w1 px at (x1, y1) (w0) · bay px along the axis (w0) · posts (true unless 'z') · chord / web px thick (2 / 1) ·
 *   webStep material step of the webs against the chords (0) · nodes px of a plate at every joint (0 = none) · tilt
 *   (0.7) · face −1 / 1: the side a vertical member's normal looks to (−1 = left)
 * @returns {number} members drawn
 */
export function buildTruss(pb, x0, y0, x1, y1, w0, o) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len < 1) return 0;
  const ax = -dy / len, ay = dx / len, w1 = o.w1 ?? w0, bay = Math.max(3, o.bay ?? w0), nbay = Math.max(1, Math.round(len / bay));
  const chord = Math.max(1, Math.round(o.chord ?? 2)), web = Math.max(1, Math.round(o.web ?? 1)), pat = o.pattern ?? 'z';
  if (pat !== 'z' && pat !== 'n' && pat !== 'x' && pat !== 'none') throw new Error(`buildTruss: unknown pattern '${pat}' (z, n, x, none)`);
  const posts = o.posts ?? pat !== 'z', ramp = o.ramp, body = o.body ?? (ramp.length >> 1), tilt = o.tilt ?? 0.7, face = o.face ?? -1;
  const cw = rampAt(ramp, body + (o.webStep ?? 0)), cc = rampAt(ramp, body), nodes = Math.round(o.nodes ?? 0);
  const nxAt = (/** @type {number} */ k, /** @type {number} */ s) => { const t = k / nbay; return x0 + dx * t + ax * s * Math.max(0, (w0 + (w1 - w0) * t - chord) / 2); };
  const nyAt = (/** @type {number} */ k, /** @type {number} */ s) => { const t = k / nbay; return y0 + dy * t + ay * s * Math.max(0, (w0 + (w1 - w0) * t - chord) / 2); };
  let n = 0;
  for (let k = 0; k < nbay; k++) {
    const s = pat === 'z' && (k & 1) ? 1 : -1;
    if (pat !== 'none') { member(pb, nxAt(k, s), nyAt(k, s), nxAt(k + 1, -s), nyAt(k + 1, -s), web, cw, tilt, face); n++; }
    if (pat === 'x') { member(pb, nxAt(k, -s), nyAt(k, -s), nxAt(k + 1, s), nyAt(k + 1, s), web, cw, tilt, face); n++; }
  }
  if (posts) for (let k = 0; k <= nbay; k++) { member(pb, nxAt(k, -1), nyAt(k, -1), nxAt(k, 1), nyAt(k, 1), web, cw, tilt, face); n++; }
  for (let s = -1; s <= 1; s += 2) { member(pb, nxAt(0, s), nyAt(0, s), nxAt(nbay, s), nyAt(nbay, s), chord, cc, tilt, face); n++; }
  if (nodes > 0) {
    const cn = rampAt(ramp, body + 1);
    for (let k = 0; k <= nbay; k++) for (let s = -1; s <= 1; s += 2) {
      const gx = Math.round(nxAt(k, s) - (nodes - 1) / 2), gy = Math.round(nyAt(k, s) - (nodes - 1) / 2);
      for (let j = 0; j < nodes; j++) for (let i = 0; i < nodes; i++) putN(pb, gx + i, gy + j, cn, 0, j === 0 ? -tilt : 0);
    }
  }
  pb.nx = 128; pb.ny = 128;
  return n;
}

/**
 * A HULL seen side-on. The box is the hull's: its deck line sags `sheer` px amidships, the keel line rises toward the
 * bow (over the last `bow` share of the length, by `bowRise` of the height: 1 = a stem that meets the deck) and
 * toward the stern. STRAKES follow the form: `strakes` px apart amidships and converging at the ends, each lap line a
 * step darker and facing down, butt joints staggered, a share of planks a step up / down. The form is in the normals:
 * the top third faces the viewer, the middle turns down, the bilge faces down (dark under a high key: a belly, with
 * no painted shade), the bow quarter turns toward the bow and the stern away, so a low sun on the bow lights it.
 * A wale of `wale` rows along the deck line faces up (the lit rail), `keel` rows at the bottom face down.
 * Solves: ships, boats, barges, gondolas and pods of any craft, a tub, a trough, a cradle.
 * @param {PixelBuf} pb
 * @param {{ x: number, y: number, w: number, h: number, ramp: ArrayLike<number>, body?: number, flip?: boolean,
 *   bow?: number, stern?: number, bowRise?: number, sternRise?: number, sheer?: number, strakes?: number, wale?: number,
 *   keel?: number, vary?: number, tilt?: number, seed?: number }} o
 *   flip: the bow on the left (false: on the right) · bow / stern share of the length that rises (0.24 / 0.12) ·
 *   bowRise / sternRise share of the height (1 / 0.6) · sheer px (12 % of h) · strakes px (4) · wale rows (2) · keel
 *   rows (1) · vary (0.3) · tilt scales every normal (1)
 * @returns {number} px written
 */
export function buildHull(pb, o) {
  const x = Math.round(o.x), y = Math.round(o.y), w = Math.max(1, Math.round(o.w)), h = Math.max(2, Math.round(o.h));
  const ramp = o.ramp, body = o.body ?? (ramp.length >> 1), seed = o.seed ?? 0, flip = !!o.flip;
  const bowS = Math.max(0.01, o.bow ?? 0.24), sternS = Math.max(0.01, o.stern ?? 0.12), bowRise = o.bowRise ?? 1, sternRise = o.sternRise ?? 0.6;
  const sheer = o.sheer ?? Math.max(1, Math.round(h * 0.12)), pitch = Math.max(2, Math.round(o.strakes ?? scaleOf(/** @type {any} */ (o).unit ?? pb).px(4, 2)));
  const wale = o.wale ?? 2, keel = o.keel ?? 1, vary = o.vary ?? 0.3, tilt = o.tilt ?? 1;
  const ns = Math.max(2, Math.round((h - sheer) / pitch));
  let n = 0;
  for (let i = 0; i < w; i++) {
    const uu = (i + 0.5) / w, u = flip ? 1 - uu : uu;                                  // 0 = stern … 1 = bow
    const tb = u > 1 - bowS ? (u - (1 - bowS)) / bowS : 0, ts = u < sternS ? (sternS - u) / sternS : 0;
    const yt = y + Math.round(sheer * (1 - (2 * u - 1) * (2 * u - 1)));
    const yb = y + h - Math.round(Math.max(bowRise * tb * tb, sternRise * ts * ts) * (h - 1)), ch = yb - yt;
    if (ch < 1) continue;
    const nxe = (tb > 0.65 ? 0.7 : tb > 0.25 ? 0.4 : ts > 0.5 ? -0.4 : 0) * (flip ? -1 : 1);
    for (let py = yt; py < yb; py++) {
      const dt = py - yt, s = Math.min(ns - 1, Math.floor(((dt + 0.5) / ch) * ns));
      const sn = py + 1 < yb ? Math.min(ns - 1, Math.floor(((dt + 1.5) / ch) * ns)) : s, f = (s + 0.5) / ns;
      const L = 22 + ((hash2(s, 1, seed) * 20) | 0), q = i + ((hash2(s, 2, seed) * L) | 0), seg = Math.floor(q / L);
      let d, nx = nxe, ny = f < 0.34 ? 0 : f < 0.67 ? 0.4 : 0.75;
      if (dt < wale) { d = 1; nx = nxe * 0.5; ny = -0.6; }
      else if (yb - 1 - py < keel) { d = -1; ny = 0.75; }
      else if (sn !== s && (ch >= ns * 2 || (ch >= ns && (s & 1)))) { d = -1; ny = Math.min(0.85, ny + 0.3); }
      else if (q - seg * L === 0 && ch >= ns * 2) d = -1;
      else d = drift(seg, s, seed, vary);
      const l = Math.hypot(nx, ny) * tilt, k = l > 0.85 ? (0.85 / l) * tilt : tilt;
      putN(pb, x + i, py, rampAt(ramp, body + d), nx * k, ny * k); n++;
    }
  }
  pb.nx = 128; pb.ny = 128;
  return n;
}

const ZERO2 = Object.freeze([0, 0]), CANVAS_TILT = Object.freeze([0.35, 0.75]), PATCH_SIZE = Object.freeze([0.06, 0.11]);
/** up (+) / under (−) lengths of a banded envelope's normals, crown → belly, for 3 … 6 bands */
const ENV_TILT = Object.freeze([
  Object.freeze([0.75, 0.1, -0.6]), Object.freeze([0.8, 0.4, -0.1, -0.6]), Object.freeze([0.8, 0.5, 0.15, -0.4, -0.7]),
  Object.freeze([0.82, 0.58, 0.3, 0.05, -0.4, -0.7]),
]);

/**
 * CANVAS: sewn cloth as a lit form.
 *   shape 'envelope'  a ball of cloth in the box that narrows to a neck at the bottom (`equator` = the widest row as a
 *                     share of h, `neck` = the bottom width as a share of w, `taper` 1 = a cone below the equator …
 *                     2 = round). Its normals are a ball's, in facets: the crown faces up, the flanks sideways, the
 *                     belly turns under (`under` 0..1), so a key from above gives the soft top-to-belly fall and a
 *                     low sun a lit flank, with NO painted shade. Seams are `gores` meridians (narrow toward the
 *                     silhouette, as round a ball) with `rows` cross seams per gore that never line up.
 *   shape 'panel'     a sheet in the box: `top` / `bottom` = [left, right] px insets (a sail, a pennant), `sag` px the
 *                     top edge hangs between its corners, `scallop` px of a scalloped lower edge (`scallopW` wide),
 *                     `belly` −1..1 how far it billows (normals fan left / right like a shallow cylinder), `slope`
 *                     its constant up / down tilt (an awning that slopes toward the viewer: −0.5). Seams: cloths side
 *                     by side every `pitch` px ('y', default) or stacked ('x'), cross seams staggered.
 * A big envelope (over 40 px on its short side, or `shade: 'bands'`) is shaded in BANDS THAT FOLLOW THE FORM, not in
 * ring × sector facets (which read as a low-poly mosaic at that size; `shade: 'facets'` keeps them): `steps` bands from
 * the crown to the belly whose borders curve with the ball, each band one up / down normal, and every GORE one
 * sideways normal of its own (a sewn panel is a near-flat cloth between two seams), so the tone steps fall on the
 * seams the albedo draws: a key from above gives the top-to-belly fall, a low sun lights the gores on its side.
 * Both: seams are `seam` px wide, `seamStep` steps darker (1 px, −1; a rope-seamed envelope: seam 2, seamStep −2, or
 * `seamRamp` = the rope's own ramp) and wander (`irregular`), a share of cloths sits a step up / down (`vary`: faded
 * and newer cloth), `ramp2` colours every other cloth (stripes), `patches` stitched patches (a step off, a dashed
 * darker border; `patchSize` [min, max] as a share of the box's short side, `ragged` 0..1 = uneven four-sided patches
 * with torn edges instead of squares), `bands` [{ at 0..1 down the box, h px, ramp, body, curve px }] a band of another cloth across
 * (curve: its ends droop that many px), `net` { color, every, from, to } a rope net: dashed lines down the middle of
 * every `every`-th cloth between the shares `from`..`to` of the height and a ring at `from`; the hem is a step darker.
 * Solves: inflated envelopes, sails, awnings, tents, banners, tarpaulins, kites, wind socks.
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h the box
 * @param {{ ramp: ArrayLike<number>, body?: number, shape?: 'envelope'|'panel', equator?: number, neck?: number, taper?: number,
 *   under?: number, gores?: number, rows?: number, top?: ArrayLike<number>, bottom?: ArrayLike<number>, sag?: number,
 *   scallop?: number, scallopW?: number, belly?: number, bellyY?: number, slope?: number, seams?: 'x'|'y', pitch?: number,
 *   irregular?: number, vary?: number, ramp2?: ArrayLike<number> | null, patches?: number, patchRamp?: ArrayLike<number> | null,
 *   bands?: ReadonlyArray<{ at: number, h: number, ramp: ArrayLike<number>, body?: number, curve?: number }>,
 *   net?: { color: number, every?: number, from?: number, to?: number } | null, hem?: boolean,
 *   tilt?: ReadonlyArray<number>, facets?: number, seed?: number, shade?: 'bands' | 'facets', steps?: number, seam?: number,
 *   seamStep?: number, seamRamp?: ArrayLike<number> | null, patchSize?: ArrayLike<number>, ragged?: number, crown?: number }} o
 *   equator 0.42 · neck 0.18 · taper 1.6 · under 0.8 · gores 8 (panel: w / pitch) · rows 4 (panel: h / (pitch × 1.6)) ·
 *   pitch 12 · belly 0.6 · irregular 0.35 · vary 0.3 · patches 3 · hem true · tilt [0.35, 0.75] · facets 8 · shade
 *   ('bands' for an envelope over 40 px unless facets / tilt are given, else 'facets') · steps 5 · seam 1 px · seamStep −1 ·
 *   seamRamp (its middle step is used) · patchSize [0.06, 0.11] · ragged 0 · crown rows along the top edge a step lighter (0)
 * @returns {number} px written
 */
export function buildCanvas(pb, x, y, w, h, o) {
  x = Math.round(x); y = Math.round(y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const shape = o.shape ?? 'envelope', env = shape === 'envelope';
  if (!env && shape !== 'panel') throw new Error(`buildCanvas: unknown shape '${shape}' (envelope, panel)`);
  const ramp = o.ramp, ramp2 = o.ramp2 ?? null, body = o.body ?? (ramp.length >> 1), seed = o.seed ?? 0;
  const irr = o.irregular ?? 0.35, vary = o.vary ?? 0.3, tiltL = o.tilt ?? CANVAS_TILT, facets = o.facets ?? 8, hem = o.hem ?? true;
  const eq = Math.min(0.9, Math.max(0.1, o.equator ?? 0.42)), neck = o.neck ?? 0.18, tq = (o.taper ?? 1.6) / 2, under = o.under ?? 0.8;
  const tp = o.top ?? ZERO2, bt = o.bottom ?? ZERO2, belly = o.belly ?? 0.6, bellyY = o.bellyY ?? 0, slope = o.slope ?? 0;
  const sag = o.sag ?? 0, sc = o.scallop ?? 0, scw = Math.max(2, o.scallopW ?? sc * 3), pitch = Math.max(3, o.pitch ?? scaleOf(/** @type {any} */ (o).unit ?? pb).px(12, 3));
  const swap = !env && o.seams === 'x';
  const G = Math.max(1, Math.round(o.gores ?? (env ? 8 : (swap ? h : w) / pitch))), R = Math.max(1, Math.round(o.rows ?? (env ? 4 : (swap ? w : h) / (pitch * 1.6))));
  const banded = env && (o.shade ?? (Math.min(w, h) > 40 && o.facets === undefined && o.tilt === undefined ? 'bands' : 'facets')) === 'bands';
  const bsteps = Math.max(3, Math.min(6, Math.round(o.steps ?? 5))), btilt = ENV_TILT[bsteps - 3];
  const seamW = Math.max(1, Math.round(o.seam ?? 1)), seamStep = Math.round(o.seamStep ?? -1), seamRamp = o.seamRamp ?? null;
  const pSize = o.patchSize ?? PATCH_SIZE, ragged = Math.min(1, Math.max(0, o.ragged ?? 0)), crown = Math.max(0, Math.round(o.crown ?? 0));
  const cx = x + w / 2, hw = w / 2, net = o.net ?? null, nEvery = Math.max(1, Math.round(net ? net.every ?? 1 : 1));
  const nFrom = net ? net.from ?? 0.45 : 0, nTo = net ? net.to ?? 1 : 0, bands = o.bands ?? null;
  /** half width of the envelope (share of w / 2) at the row share v */
  const half = (/** @type {number} */ v) => {
    if (v <= eq) { const s = (eq - v) / eq; return Math.sqrt(Math.max(0, 1 - s * s)); }
    const s = (v - eq) / (1 - eq);
    return neck + (1 - neck) * Math.pow(Math.max(0, 1 - s * s), tq);
  };
  // scratch of at(): a across 0..1 (round the ball / across the sheet), b down 0..1, ur −1..1 across the row, nv the
  // vertical part of a ball's normal, gw px width of a cloth here
  const A = { a: 0, b: 0, ur: 0, nv: 0, gw: 0 };
  const at = (/** @type {number} */ px, /** @type {number} */ py) => {
    if (py < y || py >= y + h) return false;
    const v = (py + 0.5 - y) / h;
    if (env) {
      const hf = half(v) * hw;
      if (hf < 0.5) return false;
      const ur = (px + 0.5 - cx) / hf;
      if (ur < -1 || ur > 1) return false;
      A.ur = ur; A.a = Math.asin(ur) / Math.PI + 0.5; A.b = v; A.nv = v <= eq ? -(eq - v) / eq : ((v - eq) / (1 - eq)) * under;
      A.gw = (hf * Math.PI * Math.sqrt(1 - ur * ur)) / G;
      return true;
    }
    const xl = x + tp[0] + (bt[0] - tp[0]) * v, xr = x + w - tp[1] - (bt[1] - tp[1]) * v;
    if (xr - xl < 1 || px + 0.5 < xl || px + 0.5 > xr) return false;
    const u = (px + 0.5 - xl) / (xr - xl);
    if (sag > 0 && py + 0.5 - y < sag * (1 - (2 * u - 1) * (2 * u - 1))) return false;
    if (sc > 0) {
      const f = (px + 0.5 - x) / scw, g = 2 * (f - Math.floor(f)) - 1;
      if (py + 0.5 > y + h - sc + sc * Math.sqrt(1 - g * g)) return false;
    }
    A.ur = 2 * u - 1; A.a = u; A.b = v; A.nv = 0; A.gw = swap ? h / G : (xr - xl) / G;
    return true;
  };
  const bound = (/** @type {number} */ k) => (k <= 0 ? 0 : k >= G ? 1 : (k + (hash2(k, 1, seed) - 0.5) * irr) / G);
  /** cloth id: gore × 1024 + its row */
  const cell = (/** @type {number} */ a, /** @type {number} */ b) => {
    let g = Math.min(G - 1, Math.max(0, Math.floor(a * G)));
    if (a < bound(g)) g--; else if (a >= bound(g + 1)) g++;
    g = g < 0 ? 0 : g >= G ? G - 1 : g;
    return g * 1024 + Math.floor(b * R + hash2(g, 2, seed) * irr * 2);
  };
  const cellHere = () => (swap ? cell(A.b, A.a) : cell(A.a, A.b));
  // patches: x0, y0, x1, y1 (inclusive px), step
  const np = Math.max(0, Math.round(o.patches ?? 3)), P = new Int16Array(np * 5);
  for (let k = 0; k < np; k++) {
    const pa = 0.2 + 0.6 * hash2(k, 11, seed), pv = 0.18 + 0.6 * hash2(k, 12, seed);
    let pcx;
    if (env) pcx = cx + Math.sin((pa - 0.5) * Math.PI) * half(pv) * hw;
    else { const xl = x + tp[0] + (bt[0] - tp[0]) * pv, xr = x + w - tp[1] - (bt[1] - tp[1]) * pv; pcx = xl + pa * (xr - xl); }
    const s = Math.max(4, Math.round(Math.min(w, h) * (pSize[0] + (pSize[1] - pSize[0]) * hash2(k, 13, seed)))), sw = s + ((hash2(k, 14, seed) * 3) | 0);
    P[k * 5] = Math.round(pcx - sw / 2); P[k * 5 + 1] = Math.round(y + pv * h - s / 2);
    P[k * 5 + 2] = P[k * 5] + sw - 1; P[k * 5 + 3] = P[k * 5 + 1] + s - 1; P[k * 5 + 4] = hash2(k, 15, seed) < 0.5 ? -1 : 1;
  }
  /** is (px, py) in patch k? ragged: each side leans and loses a px here and there (a torn, hand-cut cloth) */
  const inPatch = (/** @type {number} */ k, /** @type {number} */ px, /** @type {number} */ py) => {
    const q = k * 5;
    if (px < P[q] - 1 || px > P[q + 2] + 1 || py < P[q + 1] - 1 || py > P[q + 3] + 1) return false;
    if (ragged <= 0) return px >= P[q] && px <= P[q + 2] && py >= P[q + 1] && py <= P[q + 3];
    const ph = P[q + 3] - P[q + 1] + 1, pw = P[q + 2] - P[q] + 1, ty = (py - P[q + 1]) / ph - 0.5, tx = (px - P[q]) / pw - 0.5;
    const jag = (/** @type {number} */ i, /** @type {number} */ side) => (hash2(i >> 1, k * 8 + side, seed + 17) < ragged * 0.6 ? 1 : 0) - (hash2(i >> 1, k * 8 + side + 4, seed + 17) < ragged * 0.25 ? 1 : 0);
    const lean = (/** @type {number} */ side) => (hash2(k, 20 + side, seed) - 0.5) * 2 * ragged * 0.22;
    return px >= P[q] + Math.round(lean(0) * ty * ph) + jag(py, 0) && px <= P[q + 2] + Math.round(lean(1) * ty * ph) - jag(py, 1)
      && py >= P[q + 1] + Math.round(lean(2) * tx * pw) + jag(px, 2) && py <= P[q + 3] + Math.round(lean(3) * tx * pw) - jag(px, 3);
  };
  let n = 0;
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      if (!at(px, py)) continue;
      const ur = A.ur, nv = A.nv, a = A.a, b = A.b, gw = A.gw, c = cellHere(), g = c >> 10;
      const inL = at(px - 1, py), cl = inL ? cellHere() : -1, mL = inL ? (swap ? A.b : A.a) : -1;
      const inU = at(px, py - 1), cu = inU ? cellHere() : -1;
      const edge = !inL || !inU || !at(px + 1, py) || !at(px, py + 1);
      // a wider seam: the cloth changes within `seam` px to the left / above
      let cl2 = cl, cu2 = cu;
      for (let d = 2; d <= seamW && cl2 === c; d++) cl2 = at(px - d, py) ? cellHere() : c;
      for (let d = 2; d <= seamW && cu2 === c; d++) cu2 = at(px, py - d) ? cellHere() : c;
      let top = false;
      if (crown > 0 && env) { top = !inU; for (let d = 2; d <= crown && !top; d++) top = !at(px, py - d); }
      if (banded) {
        // bands down the ball (their borders curve with it), one sideways normal per gore
        const bv = nv > 0 && under > 0 ? Math.min(1, nv / under) : nv;                           // the belly's last rows reach the last band
        const lv = bandIndex(ur * Math.sqrt(Math.max(0, 1 - bv * bv)) * 0.9, bv, 0, -1, 0.42, bsteps), t = btilt[lv];
        const gx = Math.sin(((g + 0.5) / G - 0.5) * Math.PI) * 0.82;
        SHAPE_N.ny = -t; SHAPE_N.nx = gx * Math.sqrt(1 - t * t);
      } else if (env) quantNormal(ur * Math.sqrt(Math.max(0, 1 - nv * nv)), nv, facets, tiltL, true);
      else quantNormal(ur * belly, slope + bellyY * (2 * b - 1), facets, tiltL, false);
      let Rm = ramp2 && (g & 1) ? ramp2 : ramp, bd = body, d = 0, color = -1;
      if (bands) for (let k = 0; k < bands.length; k++) {
        const B = bands[k], off = py + 0.5 - (y + B.at * h + (B.curve ?? 0) * ur * ur);
        if (Math.abs(off) <= B.h / 2) { Rm = B.ramp; bd = B.body ?? (B.ramp.length >> 1); if (Math.abs(off) > B.h / 2 - 1) d = -1; break; }
      }
      const wide = gw >= 2.5, tall = (swap ? w : h) / R >= 3;
      const seam = (cl2 >= 0 && cl2 !== c && ((cl2 >> 10) !== g ? wide : tall)) || (cu2 >= 0 && cu2 !== c && ((cu2 >> 10) !== g ? wide : tall));
      if (d === 0) {
        if (seam) { d = seamStep; if (seamRamp) { Rm = seamRamp; bd = seamRamp.length >> 1; d = 0; } } else d = drift(c, 3, seed, vary);
      }
      for (let k = 0; k < np; k++) {
        if (!inPatch(k, px, py)) continue;
        const rim = !inPatch(k, px - 1, py) || !inPatch(k, px + 1, py) || !inPatch(k, px, py - 1) || !inPatch(k, px, py + 1);
        if (o.patchRamp) { Rm = o.patchRamp; bd = o.patchRamp.length >> 1; d = 0; } else d = P[k * 5 + 4];
        if (rim && ((px + py) & 1) === 0) d -= 1;                                        // the stitches
        break;
      }
      if (top && d >= 0) d = 1;                                                           // the lit top edge
      if (hem && edge && !top) d = -1;
      if (net) {
        const m = swap ? b : a;
        if (b >= nFrom && b <= nTo && wide) {
          if (py === y + Math.floor(nFrom * h)) color = net.color;
          else if (mL >= 0 && Math.floor((mL * G) / nEvery + 0.5) !== Math.floor((m * G) / nEvery + 0.5) && (py - y) % 3 !== 2) color = net.color;
        }
      }
      putN(pb, px, py, color >= 0 ? color : rampAt(Rm, bd + d), SHAPE_N.nx, SHAPE_N.ny); n++;
    }
  }
  pb.nx = 128; pb.ny = 128;
  return n;
}

/**
 * buildRoof({ surface: true }): the planes of a roof as { shape, form, material } (see buildRoof).
 * @param {PixelBuf} pb @param {any} o @returns {number}
 */
function roofSurface(pb, o) {
  const S = scaleOf(o.unit ?? pb), x = Math.round(o.x), y = Math.round(o.y), w = Math.max(1, Math.round(o.w)), h = Math.max(1, Math.round(o.h));
  const kind = o.kind ?? 'slope', rows = o.rows ?? 'shingle', seed = o.seed ?? 0, angle = o.angle ?? 38, turn = o.turn ?? 48;
  const pitch = Math.max(3, Math.round(o.pitch ?? S.px(7))), tab = Math.max(3, Math.round(o.tab ?? pitch * 1.5 + 1));
  let a = 0, b = 0, tL = 0, eL = 0, tR = w, eR = w;
  if (kind === 'pitched') { const rx = (o.ridge ?? 0.5) * w, fl = o.flat ?? 0; a = Math.max(0, rx - fl / 2); b = Math.max(0, w - rx - fl / 2); tL = rx; eL = (o.split ?? o.ridge ?? 0.5) * w; }
  else if (kind === 'hip') { a = o.top ? +o.top[0] : Math.min(w * 0.4, h * 0.9); b = o.top ? +o.top[1] : Math.min(w * 0.4, h * 0.9); tL = a; eL = o.side ?? a * 0.45; tR = w - b; eR = w - (o.side ?? b * 0.45); }
  else if (o.top) { a = +o.top[0]; b = +o.top[1]; }
  const all = shapePoly([x + a, y, x + w - b, y, x + w, y + h, x, y + h]);
  /** @type {Array<[any, number]>} */ const planes = kind === 'slope' ? [[all, 0]]
    : kind === 'pitched' ? [[shapePoly([x + a, y, x + tL, y, x + eL, y + h, x, y + h]), 1], [shapePoly([x + tL, y, x + w - b, y, x + w, y + h, x + eL, y + h]), 2]]
    : [[shapePoly([x + tL, y, x + tR, y, x + eR, y + h, x + eL, y + h]), 0], [shapePoly([x + a, y, x + tL + 1, y, x + eL + 1, y + h, x, y + h]), 1], [shapePoly([x + tR - 1, y, x + w - b, y, x + w, y + h, x + eR - 1, y + h]), 2]];
  const z = Math.max(1, pb.zb - (o.lift ?? 3)) / 255, base = { ramp: o.ramp, body: o.body ?? (o.ramp.length >> 1), vary: o.vary ?? 0.3, wear: Math.min(1, (o.worn ?? 0.05) * 6), detail: o.detail ?? 1, seed, unit: S, light: o.props ?? pb.matId, occ: pb.occ };
  const eave = o.eave ?? 1, cap = o.cap ?? 1;
  let n = 0;
  for (const [shape, pl] of planes) {
    // a hip end falls AWAY from the ridge: its fall line leans out by the mean of its two edges, so what is laid down
    // it (boards, the drop of each course) leans with it; the front plane and a pitched pair fall straight down
    const yawP = pl === 1 ? turn : pl === 2 ? -turn : 0;
    let axes = null;
    if (kind === 'hip' && pl !== 0) {
      const lean = pl === 1 ? (eL - tL - a) / (2 * h) : (eR - tR + b) / (2 * h), ca = Math.cos((angle * Math.PI) / (2 * 90));
      axes = [Math.cos((turn * Math.PI) / (2 * 90)), 0, lean * ca, ca];
    }
    const plane = formPlane({ origin: [x + (pl === 1 ? tL : pl === 2 ? tR : w / 2), y], pitch: angle, yaw: yawP, axes, tilt: o.tilt ?? 0.6, unit: S });
    // courses overlap (a saw across the fall line); boards lie flat side by side: their seams are the pattern's own
    const form = rows === 'shingle' ? formRidged(plane, { along: 'u', period: pitch, profile: 'saw', depth: 1, tilt: 0.4, unit: S }) : plane;
    const pattern = rows === 'shingle' ? patternOf('tiles', { cell: [tab, pitch], seed: seed + pl, step: o.deep ? -2 : -1, unit: S }) : rows === 'plank' ? patternOf('boards', { cell: [pitch * 6, pitch], along: 'v', seed: seed + pl, step: o.deep ? -2 : -1, unit: S }) : null;
    n += paintSurface(pb, shape, form, { ...base, pattern }, { z });
  }
  // the ridge takes a lit cap, the eave an underside row: two thin surfaces over the planes
  if (cap > 0) paintSurface(pb, shapeOp(all, shapeRect(x, y, w, cap), 'and'), formPlane({ pitch: 75 }), { ...base, body: base.body + 1, wear: 0 }, { z: z - 1 / 255 });
  if (eave > 0) paintSurface(pb, shapeOp(all, shapeRect(x, y + h - eave, w, eave), 'and'), formPlane({ pitch: -60 }), { ...base, body: base.body - (o.deep ? 2 : 1), wear: 0 }, { z: z - 1 / 255 });
  return n;
}

/**
 * buildWall({ surface: true }): the wall as { shape, form, material } surfaces (see buildWall).
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h @param {any} o @returns {number}
 */
function wallSurface(pb, x, y, w, h, o) {
  const S = scaleOf(o.unit ?? pb), ramp = o.ramp, body = o.body ?? (ramp.length >> 1), seed = o.seed ?? 0, kind = o.courses ?? 'plank';
  const pitch = Math.max(2, Math.round(o.pitch ?? S.px(4, 2))), step = o.deep ? -2 : -1, ops = o.openings || [], zb = pb.zb;
  const pattern = kind === 'none' ? null : kind === 'block' ? patternOf('courses', { cell: [pitch * 2.2, pitch], seed, step, unit: S })
    : patternOf('boards', { cell: [pitch * 8, pitch], along: kind === 'board' ? 'v' : 'u', seed, step, unit: S });
  const mat = { ramp, body, vary: o.vary ?? 0.3, wear: o.wear ?? 0, pattern, detail: o.detail ?? 1, seed, unit: S, light: o.props ?? pb.matId, occ: pb.occ };
  let front = shapeRect(x, y, w, h);
  for (const op of ops) front = shapeOp(front, shapeRect(x + Math.round(op.x), y + Math.round(op.y), Math.round(op.w), Math.round(op.h)), 'sub');
  let n = paintSurface(pb, front, o.face ? formPlane({ origin: [x, y], axes: [1, 0, 0, 1], normal: o.face, unit: S }) : formFlat({ origin: [x, y] }), mat);
  // the side face: the same material on a plane turned away, its courses running on round the corner
  const side = Math.max(0, Math.round(o.side ?? 0));
  if (side > 0) {
    const left = (o.sideOn ?? 'right') === 'left', sx = left ? x - side : x + w, skew = Math.round(o.skew ?? 0), turn = o.turn ?? 62;
    const shape = left ? shapePoly([sx, y - skew, x, y, x, y + h, sx, y + h - skew]) : shapePoly([sx, y, sx + side, y - skew, sx + side, y + h - skew, sx, y + h]);
    const cy = Math.cos((turn * Math.PI) / (2 * 90));
    n += paintSurface(pb, shape, formPlane({ origin: [left ? x : sx, y], yaw: left ? turn : -turn, axes: [cy, ((left ? 1 : -1) * skew * cy) / Math.max(1, side), 0, 1], tilt: o.tilt ?? 0.75, unit: S }),
      { ...mat, body: body + (o.sideStep ?? 0), seed: seed + 1 });
  }
  // openings: each a sunk surface in its own tone (a groove: the head in shade, the sill lit); a lit pane emits
  for (let k = 0; k < ops.length; k++) {
    const op = ops[k], kd = op.kind ?? 'void', lit = kd === 'lit', R = op.ramp ?? ramp, sh = shapeRect(x + Math.round(op.x), y + Math.round(op.y), Math.round(op.w), Math.round(op.h));
    const st = op.step ?? (lit ? R.length - 1 : kd === 'shutter' ? body - 1 : o.deep ? 0 : body - 2);
    n += paintSurface(pb, sh, formBevel(sh, { profile: 'groove', width: 1, depth: 0 }),
      { ramp: lit && op.color !== undefined ? [op.color] : R, body: lit && op.color !== undefined ? 0 : st, vary: 0, emis: op.emis ?? (lit ? 200 : 0), seed: seed + 7 + k, unit: S, light: o.props ?? pb.matId, occ: pb.occ,
        pattern: kd === 'shutter' ? patternOf('boards', { cell: [Math.max(3, op.w >> 1), 2], seed: seed + k, unit: S }) : null },
      { z: Math.min(254, zb + (op.recess ?? 2)) / 255, ztest: false });
  }
  return n;
}

/**
 * buildDeck({ surface: true }): the slab as three surfaces (see buildDeck).
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h @param {any} o @returns {number}
 */
function deckSurface(pb, x, y, w, h, o) {
  const S = scaleOf(o.unit ?? pb), ramp = o.ramp, body = o.body ?? (ramp.length >> 1), seed = o.seed ?? 0;
  const top = Math.max(1, Math.min(h, Math.round(o.top ?? S.px(3, 2)))), pitch = Math.max(3, Math.round(o.pitch ?? S.px(9, 3))), fp = Math.round(o.fpitch ?? S.px(4, 2));
  const mat = { ramp, body, vary: o.vary ?? 0.3, wear: o.wear ?? 0, detail: o.detail ?? 1, seed, unit: S, light: o.props ?? pb.matId, occ: pb.occ }, z = pb.zb / 255;
  // the walk surface faces up (a lip 1 byte nearer); its boards run away from the viewer, so their ends are seams along x
  let n = paintSurface(pb, shapeRect(x, y, w, top), formPlane({ origin: [x, y], pitch: 70, tilt: o.tilt ?? 0.75, unit: S }),
    { ...mat, body: body + 1, pattern: patternOf('boards', { cell: [top * 8, pitch], along: 'v', seed, unit: S }) }, { z: Math.max(1, pb.zb - 1) / 255 });
  if (h > top) {
    n += paintSurface(pb, shapeRect(x, y + top, w, h - top), formFlat({ origin: [x, y + top] }),
      { ...mat, body: body - 1, pattern: fp > 0 ? patternOf('boards', { cell: [pitch * 4, fp], seed: seed + 1, unit: S }) : null }, { z });
    n += paintSurface(pb, shapeRect(x, y + h - 1, w, 1), formPlane({ pitch: -60 }), { ...mat, body: body - 2, wear: 0 }, { z, ztest: false });
    n += paintSurface(pb, shapeRect(x, y + top, w, 1), formPlane({ pitch: -60 }), { ...mat, body: body - 2, wear: 0 }, { z, ztest: false });
  }
  return n;
}
