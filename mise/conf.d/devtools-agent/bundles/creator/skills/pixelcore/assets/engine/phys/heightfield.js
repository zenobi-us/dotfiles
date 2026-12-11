// @ts-check
// Heightfield ground: a surface y per pixel column, for slopes at ANY angle (hills, pitched roofs, ramps, banks) that
// a tile grid's 45° slope tiles cannot express. Add it to a mover world and actors collide with it like with tiles.
//
//   const hf = createHeightfield({ width: 4000 });           // columns 0..3999 (x0 shifts it), no ground yet
//   hf.fromPoints([[0, 300], [400, 300], [520, 230], [700, 230], [760, 330]]);   // straight runs between points
//   hf.clear(900, 1040);                                     // a gap (no ground in these columns)
//   world.addGround(hf);                                     // phys/mover.js: collide / supportAt / contacts see it
//   hf.yAt(x)  hf.slopeAt(x)  hf.angleAt(x)                  // surface y, dy/dx (+ = going down to the right), degrees
//
// A px (x, y) is solid when top[x] <= y < bottom[x]. Without `bottom` (the default) everything under the surface is
// solid: hills, roofs over houses. Give a `bottom` for floating or overhanging pieces (a ledge, a log, a bridge deck).
// Columns hold integers (Int16: -32767..32766); HEIGHTFIELD_NONE (32767, also hf.NONE) = no ground in that column. Paint the art from the same
// numbers at bake time (for (x) ... P.rect(x, hf.yAt(x), 1, depth, colour)) so collision and picture never disagree.
// Steep parts: a runner walks up rises of `stepUp` px per px (mover.js Actor.stepUp; platformer feel STEP_UP:
// 1 = 45°, 2 ≈ 63°); steeper is a wall. The platformer can slide down slopes steeper than feel.SLIDE_ANGLE.

/** Column value meaning "no ground here" (also `hf.NONE`). */
export const HEIGHTFIELD_NONE = 32767;
const NONE = HEIGHTFIELD_NONE;

/**
 * @param {{ width: number, x0?: number, bottom?: boolean, material?: number }} o   bottom: true allocates a bottom row
 *        too (overhangs); material: the id actors standing on it report as groundMat (footstep sounds; default 0)
 */
export function createHeightfield(o) {
  const width = Math.max(1, o.width | 0), x0 = o.x0 | 0;
  const top = new Int16Array(width).fill(NONE);
  const bottom = o.bottom ? new Int16Array(width).fill(NONE) : null;

  /** column index of world x, or -1 outside @param {number} x */
  const col = (x) => { const i = Math.floor(x) - x0; return i >= 0 && i < width ? i : -1; };

  const hf = {
    x0, width, top, bottom, NONE,
    material: o.material ?? 0,

    /**
     * Set column x's surface (and its underside when the field has a bottom row). y = NONE clears it.
     * @param {number} x @param {number} y @param {number} [yBottom]  exclusive; default: unchanged (or NONE)
     */
    set(x, y, yBottom) {
      const i = col(x);
      if (i < 0) return hf;
      top[i] = y >= NONE ? NONE : Math.round(y);
      if (bottom && yBottom !== undefined) bottom[i] = Math.round(yBottom);
      return hf;
    },

    /**
     * A straight surface from (xa, ya) to (xb, yb), any angle; columns between get the rounded line y.
     * thick: px of solid under the surface for a field with a bottom row (default: to NONE = all the way down).
     * @param {number} xa @param {number} ya @param {number} xb @param {number} yb @param {number} [thick]
     */
    segment(xa, ya, xb, yb, thick) {
      if (xb < xa) { let t = xa; xa = xb; xb = t; t = ya; ya = yb; yb = t; }
      const a = Math.round(xa), b = Math.round(xb);
      for (let x = a; x <= b; x++) {
        const u = b === a ? 0 : (x - a) / (b - a);
        const y = Math.round(ya + (yb - ya) * u);
        hf.set(x, y, thick !== undefined ? y + thick : undefined);
      }
      return hf;
    },

    /**
     * A polyline surface through points [[x, y], ...] (x increasing). @param {Array<[number, number]>} pts @param {number} [thick]
     */
    fromPoints(pts, thick) {
      for (let k = 0; k + 1 < pts.length; k++) hf.segment(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], thick);
      return hf;
    },

    /** No ground in columns xa..xb (inclusive). @param {number} xa @param {number} xb */
    clear(xa, xb) {
      for (let x = Math.round(Math.min(xa, xb)); x <= Math.round(Math.max(xa, xb)); x++) {
        const i = col(x);
        if (i >= 0) { top[i] = NONE; if (bottom) bottom[i] = NONE; }
      }
      return hf;
    },

    /** Surface y of column x (NaN where there is no ground). @param {number} x */
    yAt(x) { const i = col(x); return i < 0 || top[i] === NONE ? NaN : top[i]; },

    /**
     * dy/dx of the surface around x (central difference over ±2 px; NaN at a gap). + = it goes DOWN to the right
     * (screen y grows downward), − = it rises to the right.
     * @param {number} x
     */
    slopeAt(x) {
      const a = hf.yAt(x - 2), b = hf.yAt(x + 2);
      if (a === a && b === b) return (b - a) / 4;
      const c = hf.yAt(x);
      if (c !== c) return NaN;
      if (a === a) return (c - a) / 2;
      if (b === b) return (b - c) / 2;
      return 0;
    },

    /** Surface angle at x in degrees: 0 flat, + going down to the right, − rising (NaN at a gap). @param {number} x */
    angleAt(x) { const s = hf.slopeAt(x); return s === s ? (Math.atan(s) * 180) / Math.PI : NaN; },

    /**
     * Does the integer rect overlap solid heightfield px?
     * @param {number} x @param {number} y @param {number} w @param {number} h
     */
    rectSolid(x, y, w, h) {
      const yb = y + h - 1;
      let a = x - x0, b = x + w - 1 - x0;
      if (a < 0) a = 0;
      if (b >= width) b = width - 1;
      for (let i = a; i <= b; i++) {
        const t = top[i];
        if (t === NONE || t > yb) continue;
        if (bottom && bottom[i] !== NONE && bottom[i] <= y) continue;
        return true;
      }
      return false;
    },
  };
  return hf;
}

/** @typedef {ReturnType<typeof createHeightfield>} Heightfield */
