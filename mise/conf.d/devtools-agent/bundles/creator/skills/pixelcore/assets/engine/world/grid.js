// @ts-check
// Tile grid data model: ASCII rows → collision kind + material id per 8 px tile. Shared by the collision
// side (phys/tilemap.js, phys/mover.js) and the art side (world/bake.js reads it as an optional mask).
//
//   const grid = parseGrid([
//     '................',
//     '......----......',
//     '#########.......',
//     '#########mmmm####',
//   ], { m: [TILE.EMPTY, 2] });        // 'm' = no collision, material 2 (a back wall painted behind actors)
//
// The engine gives tiles only COLLISION meaning. Material ids (0..255) are opaque numbers your painters
// interpret (0 = none). A legend entry is `[kind, material]`. Chars that are not in the legend become
// `marks` (spawn points, anchors, light positions) and stay empty.
//
// Default legend: '.' and ' ' empty · '#' solid (material 1) · '-' one-way platform (material 1) · 'H' ladder.
// Everything else (slopes, water, hazards, crumbling / breakable tiles, more materials) is opt-in through
// your own legend, e.g. { '/': [TILE.SLOPE_R, 1], '\\': [TILE.SLOPE_L, 1], '~': [TILE.WATER_SURFACE, 0] }.

/** Collision tile size in px (the tilemap's bit maths assumes 8). */
export const TILE_SIZE = 8;

/** Collision kinds. */
export const TILE = Object.freeze({
  EMPTY: 0,
  SOLID: 1,
  ONEWAY: 2,        // solid from above only (thin ledge), drop-through allowed
  LADDER: 3,
  SLOPE_R: 4,       // 45° floor rising toward +x (low on the left, high on the right)
  SLOPE_L: 5,       // 45° floor rising toward -x
  HAZARD: 6,        // damaging tile (the hurt area is the part nearest the surface it grows from)
  WATER: 7,         // water body
  WATER_SURFACE: 8, // top row of a water body
  CRUMBLE: 9,       // solid until stood on, then gives way (respawns)
  BREAKABLE: 10,    // solid until struck enough times
});

/** @typedef {[number, number]} LegendEntry  [TILE kind, material id 0..255] */

/** Default char legend (collision only + one generic material slot). */
export const DEFAULT_LEGEND = Object.freeze({
  '.': /** @type {LegendEntry} */ ([TILE.EMPTY, 0]),
  ' ': /** @type {LegendEntry} */ ([TILE.EMPTY, 0]),
  '#': /** @type {LegendEntry} */ ([TILE.SOLID, 1]),
  '-': /** @type {LegendEntry} */ ([TILE.ONEWAY, 1]),
  'H': /** @type {LegendEntry} */ ([TILE.LADDER, 0]),
});

/**
 * @typedef {Object} GridExit   an opening in the grid's outer wall (only used by the tilemap)
 * @property {'left' | 'right' | 'up' | 'down'} side
 * @property {number} from       first row (left/right) or column (up/down), tiles
 * @property {number} to         last row / column, inclusive
 * @property {string} [id]
 * @property {any} [locked]      sealed while the tilemap's exitOpen(exit) returns false
 * @property {'in'} [oneWay]     arrival only
 */

/**
 * @typedef {Object} Grid
 * @property {number} w        width in tiles
 * @property {number} h        height in tiles
 * @property {number} pxW      width in px
 * @property {number} pxH      height in px
 * @property {number} tile     tile size in px (8)
 * @property {number} seed
 * @property {Uint8Array} kinds   TILE per cell (row-major)
 * @property {Uint8Array} mats    material per cell
 * @property {Map<string, Array<{tx:number, ty:number, x:number, y:number}>>} marks
 *           cells of chars not in the legend; x,y = tile centre-bottom in px (where a standing actor's feet go)
 * @property {GridExit[]} exits
 * @property {string[]} rows   the source rows (padded view not stored)
 */

/**
 * Parse ASCII rows into a grid. Rows shorter than the longest are padded with empty cells.
 * @param {readonly string[]} rows
 * @param {Readonly<Record<string, LegendEntry>>} [legend]   merged over DEFAULT_LEGEND
 * @param {{ seed?: number, exits?: GridExit[], useDefault?: boolean }} [opts]
 *        useDefault (default true): false = only your legend applies
 * @returns {Grid}
 */
export function parseGrid(rows, legend, opts = {}) {
  const h = rows.length;
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  /** @type {Record<string, LegendEntry>} */
  const L = opts.useDefault === false ? { ...(legend ?? {}) } : { ...DEFAULT_LEGEND, ...(legend ?? {}) };
  const kinds = new Uint8Array(w * h);
  const mats = new Uint8Array(w * h);
  /** @type {Grid['marks']} */
  const marks = new Map();
  for (let ty = 0; ty < h; ty++) {
    const row = rows[ty];
    for (let tx = 0; tx < w; tx++) {
      const ch = tx < row.length ? row[tx] : '.';
      const entry = L[ch];
      if (entry) {
        kinds[ty * w + tx] = entry[0];
        mats[ty * w + tx] = entry[1];
      } else {
        let list = marks.get(ch);
        if (!list) { list = []; marks.set(ch, list); }
        list.push({ tx, ty, x: tx * TILE_SIZE + TILE_SIZE / 2, y: (ty + 1) * TILE_SIZE });
      }
    }
  }
  return {
    w, h, pxW: w * TILE_SIZE, pxH: h * TILE_SIZE, tile: TILE_SIZE, seed: (opts.seed ?? 1) >>> 0,
    kinds, mats, marks, exits: opts.exits ?? [], rows: [...rows],
  };
}

/**
 * Build rows in code instead of typing them (big scenes): fill, carve, stamp, then `.rows()`.
 *   const b = gridBuilder(240, 45); b.rect('#', 0, 40, 239, 44); b.rect('.', 30, 40, 36, 44); parseGrid(b.rows());
 * @param {number} w @param {number} h @param {string} [fill]
 */
export function gridBuilder(w, h, fill = '.') {
  const g = Array.from({ length: h }, () => new Array(w).fill(fill));
  const ok = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < w && y < h;
  return {
    w, h,
    /** @param {string} ch @param {number} x @param {number} y */
    put(ch, x, y) { if (ok(x, y)) g[y][x] = ch; return this; },
    /** @param {number} x @param {number} y */
    get(x, y) { return ok(x, y) ? g[y][x] : ''; },
    /** inclusive rect @param {string} ch @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
    rect(ch, x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.put(ch, x, y); return this; },
    /** like rect but only over empty ('.' / ' ') cells @param {string} ch @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
    under(ch, x0, y0, x1, y1) {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = this.get(x, y); if (c === '.' || c === ' ') this.put(ch, x, y); }
      return this;
    },
    /**
     * Deterministic ragged underside: hangs 0..max cells of `ch` below row y0 for columns x0..x1.
     * @param {string} ch @param {number} x0 @param {number} x1 @param {number} y0 @param {number} max @param {number} [phase]
     */
    fringe(ch, x0, x1, y0, max, phase = 0) {
      for (let x = x0; x <= x1; x++) {
        const n = Math.round((0.5 + 0.5 * Math.sin(x * 0.9 + phase) * Math.cos(x * 0.37 + 2 * phase)) * max);
        for (let k = 1; k <= n; k++) this.put(ch, x, y0 + k);
      }
      return this;
    },
    /** @returns {string[]} */
    rows() { return g.map((r) => r.join('')); },
  };
}

/** True for kinds that fully block movement. @param {number} k */
export const isSolidKind = (k) => k === TILE.SOLID || k === TILE.CRUMBLE || k === TILE.BREAKABLE;

/**
 * Tile kind at tile coords; out of bounds: SOLID at the sides, EMPTY above/below.
 * @param {Grid} grid @param {number} tx @param {number} ty
 */
export function kindAt(grid, tx, ty) {
  if (tx < 0 || tx >= grid.w) return TILE.SOLID;
  if (ty < 0 || ty >= grid.h) return TILE.EMPTY;
  return grid.kinds[ty * grid.w + tx];
}

/** Material at tile coords (0 out of bounds). @param {Grid} grid @param {number} tx @param {number} ty */
export function matAt(grid, tx, ty) {
  if (tx < 0 || tx >= grid.w || ty < 0 || ty >= grid.h) return 0;
  return grid.mats[ty * grid.w + tx];
}
