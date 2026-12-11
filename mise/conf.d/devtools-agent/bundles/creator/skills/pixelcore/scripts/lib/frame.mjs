// @ts-check
// lib/frame — the ONE place the tools take a size from a picture. The engine runs at any internal resolution and
// aspect, and a reference can be any picture at all, so no tool may assume 640 x 360 (or 16:9, or landscape). The
// convention is the engine's (assets/engine/core/scale.js): the UNIT is the picture's SHORTER side / 360.
//
//   unitSize(w, h)        the size at which the shorter side is 360 px, aspect kept (640 x 360 for any 16:9 picture)
//   analysisSize(img)     a frame at its own px; a larger picture reduced to unitSize
//   unitOfSize(w, h)      k = shorter side / 360
//   gridFor(w, h, cells)  a comparison grid of about `cells` SQUARE cells in the picture's own aspect (64 x 36 at 16:9)
//   areaSize(w, h)        the picture's aspect at the area of 320 x 180 (sheet cells, compare size)
//   cellFor(w, h, max)    a contact-sheet cell: the picture reduced by a whole number until its longer side fits `max`
//   upscaleWithin(w, h)   the largest whole-number upscale that keeps the longer side within 640 px
//
// For a 640 x 360 frame these give 640 x 360, a 64 x 36 grid, a 320 x 180 cell and an upscale of 1.

/** The shorter side at which the unit is 1 (core/scale.js REF_SIDE). */
export const UNIT_SIDE = 360;
/** A frame is analysed at its own px up to this shorter side (960 x 540, or 540 x 960 upright). */
export const NATIVE_SIDE = 540;
/** The frame area at which a count is its written value (core/scale.js REF_AREA). */
export const UNIT_AREA = 640 * 360;

/** k of a w x h picture: shorter side / 360. @param {number} w @param {number} h */
export const unitOfSize = (w, h) => Math.min(w, h) / UNIT_SIDE;

/**
 * The size at which the shorter side is `side` px, the aspect kept.
 * @param {number} w @param {number} h @param {number} [side] @returns {[number, number]}
 */
export function unitSize(w, h, side = UNIT_SIDE) {
  const s = Math.min(w, h);
  return [Math.max(1, Math.round((w * side) / s)), Math.max(1, Math.round((h * side) / s))];
}

/**
 * Analysis size for a picture: a frame at its own px (any aspect, shorter side up to NATIVE_SIDE); a larger picture (a
 * photo, a painting, an upscaled capture) reduced so its SHORTER side is UNIT_SIDE.
 * @param {{ width: number, height: number }} img @param {[number, number] | null} [forced] @returns {[number, number]}
 */
export function analysisSize(img, forced = null) {
  if (forced) return forced;
  if (Math.min(img.width, img.height) <= NATIVE_SIDE) return [img.width, img.height];
  return unitSize(img.width, img.height);
}

/**
 * A grid of about `cells` square cells over a w x h picture, in its own aspect: [cols, rows]. 2304 cells give 64 x 36
 * at 16:9, 36 x 64 at 9:16, 48 x 48 for a square.
 * @param {number} w @param {number} h @param {number} [cells] @returns {[number, number]}
 */
export function gridFor(w, h, cells = 2304) {
  const a = w / h, cols = Math.max(2, Math.round(Math.sqrt(cells * a))), rows = Math.max(2, Math.round(cols / a));
  return [cols, rows];
}

/**
 * A size of the picture's own aspect that holds about `area` px: 320 x 180 for any 16:9 picture, 180 x 320 upright,
 * 240 x 240 square (the default cell of a contact sheet and the default size two pictures are compared at).
 * @param {number} w @param {number} h @param {number} [area] @returns {[number, number]}
 */
export function areaSize(w, h, area = 320 * 180) {
  const a = w / h;
  return [Math.max(8, Math.round(Math.sqrt(area * a))), Math.max(8, Math.round(Math.sqrt(area / a)))];
}

/**
 * A contact-sheet cell for pictures of size w x h: the picture reduced by the smallest whole number that brings its
 * longer side to `max` px or under (640 x 360 → 320 x 180; 270 x 480 → 270 x 480; 1920 x 1080 → 480 x 270).
 * @param {number} w @param {number} h @param {number} [max] @returns {{ cell: [number, number], div: number }}
 */
export function cellFor(w, h, max = 480) {
  const div = Math.max(1, Math.ceil(Math.max(w, h) / max));
  return { cell: [Math.max(1, Math.round(w / div)), Math.max(1, Math.round(h / div))], div };
}

/**
 * The largest whole-number upscale n ≥ 1 that keeps the LONGER side of w x h within `side` px: x2 for 320 x 180 and
 * 256 x 224, x1 for 640 x 360, 270 x 480 and 360 x 640 (an upright frame is bounded by its height, not its width).
 * @param {number} w @param {number} h @param {number} [side]
 */
export function upscaleWithin(w, h, side = 640) {
  return Math.max(1, Math.floor(side / Math.max(1, w, h)));
}
