// @ts-check
// fxkit/cells — a small cellular material grid on the PLAY layer: sand piles, water levels, smoke rises, fire burns
// out. It writes the baked layer's own pixels and re-uploads ONE rectangle per tick (r.updateLayerRect), so the
// engine lights, shadows and occludes the material like any baked art.
//
//   const cells = life.add(createCells({ x: 200, y: 180, w: 160, h: 96, layer: play, renderer: r, palette: { sand: SAND } }));
//   cells.fill(240, 180, 20, 30, CELL.SAND);  cells.set(wx, wy, CELL.WATER);  cells.countOf(CELL.SAND)
//   ps.update(dt, cells)  or  createCollider({ tilemap: cells })      // solidAt (SOLID, SAND) / waterAt
//
// Rules per tick, rows from the bottom up, the side tried first chosen by the seeded generator:
//   SAND   falls; slides down a diagonal; sinks through WATER and SMOKE
//   WATER  falls; slides down a diagonal; else runs sideways, keeping its direction until something is in the way
//          (at most FLOW cells between two falls, so a pool comes to rest and its chunks sleep); passes through SMOKE
//   SMOKE  rises (3 ticks in 4), slides up a diagonal or sideways, and is gone when its time is up
//   FIRE   stays; breathes a SMOKE cell above now and then; turns to SMOKE when its time is up or WATER touches it
//   SOLID  never moves. Pixels the layer already holds inside the region are SOLID and keep their art.
// Outside the region is a wall: nothing leaves, so SAND and WATER cell counts never change by themselves.
// Limits: at most 16 384 cells (`cell` px each: 1 or 2); chunks of 16 x 16 cells sleep two ticks after their last
// change and cost nothing until a neighbour wakes them. Play band only (parallax 1): the grid is simulated state, so
// it stands still in a seamless loop (ctx.v[CLOOP] > 0). No allocation in update; seeded: no unseeded randomness.

import { hash2 } from '../core/rng.js';
import { Z, zToByte } from '../gfx/depth.js';
import { instSeed, CLOOP } from '../live/core.js';
import { scaleOf } from '../core/scale.js';

/** Material ids. */
export const CELL = Object.freeze({ EMPTY: 0, SOLID: 1, SAND: 2, WATER: 3, SMOKE: 4, FIRE: 5 });
export const CELLS_MAX = 16384;
const { EMPTY, SOLID, SAND, WATER, SMOKE, FIRE } = CELL;
const NAMES = ['empty', 'solid', 'sand', 'water', 'smoke', 'fire'];
const GREYS = [[0], [0x707070, 0x606060], [0xc8c8c8, 0xb0b0b0, 0x9a9a9a], [0x8c8c8c, 0x808080], [0x5c5c5c, 0x505050], [0xffffff, 0xe0e0e0]];
// what a material may move into, as bits by material id
const INTO_SAND = 1 << EMPTY | 1 << WATER | 1 << SMOKE, INTO_WATER = 1 << EMPTY | 1 << SMOKE, INTO_SMOKE = 1 << EMPTY;
const CHUNK = 16, AWAKE = 2, FLOW = 127, RIGHT = 128;   // a WATER cell's life byte: run left (0..FLOW) | RIGHT

/**
 * @param {{ x: number, y: number, w: number, h: number, layer: import('../gfx/pixelbuf.js').BakedLayer,
 *   renderer?: { updateLayerRect: (name: string, x: number, y: number, w: number, h: number) => any } | null,
 *   palette?: Partial<Record<'solid'|'sand'|'water'|'smoke'|'fire', number[]>>, seed?: number, cell?: number,
 *   z?: number, smokeLife?: number, fireLife?: number }} o
 *   x, y, w, h: the region in world px, inside the layer; layer: the play layer (its CPU arrays must be kept:
 *   setLayers keep); renderer: null = arrays only (bake time, tests); palette: colours per material from your ramps
 *   (a cell keeps one of them, by its place); cell: px per cell (1 at 640 x 360, following the frame in whole px); z: depth of the material (Z.SURFACE);
 *   smokeLife / fireLife: ticks (40 / 90, + up to half as much by chance).
 */
export function createCells(o) {
  // a cell is 1 px at 640 x 360 and follows the frame in whole px (2 px from 960 x 540: core/scale.js)
  const s = Math.max(1, Math.round(o.cell ?? scaleOf(/** @type {any} */ (o).unit).px(1))), layer = o.layer, r = o.renderer ?? null;
  const cw = Math.floor(o.w / s), ch = Math.floor(o.h / s), n = cw * ch;
  const gx0 = Math.round(o.x - layer.x), gy0 = Math.round(o.y - layer.y), LW = layer.width;
  if (!(n > 0) || n > CELLS_MAX) throw new Error(`createCells: ${cw} x ${ch} = ${n} cells (1..${CELLS_MAX}); raise \`cell\` or shrink the region`);
  if (gx0 < 0 || gy0 < 0 || gx0 + cw * s > LW || gy0 + ch * s > layer.height) throw new Error('createCells: the region must lie inside the layer');
  const A = layer.albedo, U = layer.aux, zb = zToByte(o.z ?? Z.SURFACE);
  const pal = NAMES.map((k, i) => (o.palette && /** @type {any} */ (o.palette)[k]) || GREYS[i]);
  const smokeLife = o.smokeLife ?? 40, fireLife = o.fireLife ?? 90;
  const g = new Uint8Array(n), life = new Uint8Array(n), stamp = new Uint8Array(n), tone = new Uint8Array(n);
  const kx = Math.ceil(cw / CHUNK), ky = Math.ceil(ch / CHUNK), wake = new Uint8Array(kx * ky);
  const counts = new Int32Array(6), D = new Int32Array(4), RS = new Uint32Array(1), stat = new Float32Array(2);
  const dirty = new Int32Array(4);
  RS[0] = instSeed(o.x, o.y, o.seed ?? 0) | 1;
  D[0] = cw; D[1] = ch; D[2] = -1; D[3] = -1;                       // the tick's changed cells: min x, min y, max x, max y
  let cur = 1, changed = 0;
  for (let y = 0, i = 0; y < ch; y++) for (let x = 0; x < cw; x++, i++) {
    tone[i] = (hash2(x, y, RS[0]) * 251) | 0;
    if (U[((gy0 + y * s) * LW + gx0 + x * s) * 4] !== 0) g[i] = SOLID;   // the layer's own art
    counts[g[i]]++;
  }
  const rnd = () => { RS[0] ^= RS[0] << 13; RS[0] ^= RS[0] >>> 17; RS[0] ^= RS[0] << 5; return RS[0]; };

  /** cell (x, y) changed: repaint its px, grow the dirty rect, wake its chunk and the ones it borders */
  function touch(/** @type {number} */ x, /** @type {number} */ y) {
    const i = y * cw + x, m = g[i], c = m === EMPTY ? 0 : pal[m][tone[i] % pal[m].length];
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
      const p = ((gy0 + y * s + dy) * LW + gx0 + x * s + dx) * 4;
      A[p] = (c >> 16) & 255; A[p + 1] = (c >> 8) & 255; A[p + 2] = c & 255; A[p + 3] = m === SAND || m === SOLID ? 255 : 0;
      U[p] = m === EMPTY ? 0 : zb; U[p + 1] = m === FIRE ? 255 : 0; U[p + 2] = 128; U[p + 3] = 128;
    }
    if (x < D[0]) D[0] = x; if (y < D[1]) D[1] = y; if (x > D[2]) D[2] = x; if (y > D[3]) D[3] = y;
    changed++;
    const x0 = Math.max(0, x - 1) >> 4, x1 = Math.min(cw - 1, x + 1) >> 4, y0 = Math.max(0, y - 1) >> 4, y1 = Math.min(ch - 1, y + 1) >> 4;
    wake[y0 * kx + x0] = AWAKE; wake[y0 * kx + x1] = AWAKE; wake[y1 * kx + x0] = AWAKE; wake[y1 * kx + x1] = AWAKE;
  }
  /** put material m in cell i = (x, y) */
  function put(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ m) {
    const i = y * cw + x;
    counts[g[i]]--; counts[m]++;
    g[i] = m; stamp[i] = cur;
    life[i] = m === SMOKE ? smokeLife + (rnd() % (1 + (smokeLife >> 1))) : m === FIRE ? fireLife + (rnd() % (1 + (fireLife >> 1))) : m === WATER ? FLOW | (rnd() & RIGHT) : 0;
    touch(x, y);
  }
  /** move the cell at (x, y) to (nx, ny) when what is there may be displaced (bits of `into`); the two swap */
  function move(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ nx, /** @type {number} */ ny, /** @type {number} */ into) {
    if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) return false;
    const i = y * cw + x, j = ny * cw + nx, b = g[j];
    if (!((into >> b) & 1)) return false;
    const l = life[j];
    g[j] = g[i]; life[j] = life[i]; g[i] = b; life[i] = b === WATER ? l | FLOW : l;   // water pushed aside runs again
    stamp[i] = cur; stamp[j] = cur;
    touch(x, y); touch(nx, ny);
    return true;
  }
  const is = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ m) => x >= 0 && y >= 0 && x < cw && y < ch && g[y * cw + x] === m;

  /** one cell's rule */
  function step(/** @type {number} */ x, /** @type {number} */ y) {
    const i = y * cw + x, m = g[i];
    if (m <= SOLID || stamp[i] === cur) return;
    const q = rnd(), d = q & 1 ? 1 : -1;
    if (m === SAND) { if (!move(x, y, x, y + 1, INTO_SAND) && !move(x, y, x + d, y + 1, INTO_SAND)) move(x, y, x - d, y + 1, INTO_SAND); }
    else if (m === WATER) {
      const l = life[i], run = l & FLOW, e = l & RIGHT ? 1 : -1;
      life[i] = l | FLOW;                           // a fall refills its run (the byte travels with the cell)
      if (move(x, y, x, y + 1, INTO_WATER) || move(x, y, x + d, y + 1, INTO_WATER) || move(x, y, x - d, y + 1, INTO_WATER)) return;
      life[i] = l;
      if (run === 0) return;                        // at rest
      if (move(x, y, x + e, y, INTO_WATER)) life[i + e] = l - 1;
      else if (move(x, y, x - e, y, INTO_WATER)) life[i - e] = (l - 1) ^ RIGHT;
    } else if (m === SMOKE) {
      if (life[i] <= 1) put(x, y, EMPTY);
      else {
        life[i]--; wake[(y >> 4) * kx + (x >> 4)] = AWAKE;
        if ((q >> 1) & 3 && !move(x, y, x, y - 1, INTO_SMOKE) && !move(x, y, x + d, y - 1, INTO_SMOKE) && !move(x, y, x - d, y - 1, INTO_SMOKE)) move(x, y, x + d, y, INTO_SMOKE);
      }
    } else if (life[i] <= 1 || is(x, y + 1, WATER) || is(x, y - 1, WATER) || is(x - 1, y, WATER) || is(x + 1, y, WATER)) put(x, y, SMOKE);
    else {
      life[i]--; wake[(y >> 4) * kx + (x >> 4)] = AWAKE;
      if (((q >> 3) & 7) === 0 && is(x, y - 1, EMPTY)) put(x, y - 1, SMOKE);
    }
  }

  /** re-upload the rectangle of every change since the last flush (one call) */
  function flush() {
    if (D[2] < 0) { dirty[2] = 0; dirty[3] = 0; return; }
    dirty[0] = gx0 + D[0] * s; dirty[1] = gy0 + D[1] * s; dirty[2] = (D[2] - D[0] + 1) * s; dirty[3] = (D[3] - D[1] + 1) * s;
    D[0] = cw; D[1] = ch; D[2] = -1; D[3] = -1;
    if (r) r.updateLayerRect(layer.name, dirty[0], dirty[1], dirty[2], dirty[3]);
  }
  const cx = (/** @type {number} */ wx) => Math.floor((wx - o.x) / s), cy = (/** @type {number} */ wy) => Math.floor((wy - o.y) / s);

  const kit = {
    kind: 'cells', bounds: new Float32Array([o.x, o.y, cw * s, ch * s]), count: n, reactive: false, stat,
    cols: cw, rows: ch, cell: s, grid: g,
    /** the layer texels re-uploaded by the last update / flush: [x, y, w, h] (w = 0: nothing changed) */
    dirty,
    /** chunks awake after the last update */
    awake: 0,
    /** Material at a world point (SOLID outside the region). @param {number} wx @param {number} wy */
    get(wx, wy) { const x = cx(wx), y = cy(wy); return x >= 0 && y >= 0 && x < cw && y < ch ? g[y * cw + x] : SOLID; },
    /** Put a material at a world point; false outside the region. @param {number} wx @param {number} wy @param {number} m CELL.* */
    set(wx, wy, m) { const x = cx(wx), y = cy(wy); if (x < 0 || y < 0 || x >= cw || y >= ch) return false; if (g[y * cw + x] !== m) put(x, y, m); return true; },
    /** Fill a world rect (clipped to the region); returns the cells set. `only`: replace just that material (default: any). */
    fill(/** @type {number} */ wx, /** @type {number} */ wy, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ m, only = -1) {
      let c = 0;
      for (let y = Math.max(0, cy(wy)); y < Math.min(ch, cy(wy + h - 1) + 1); y++) for (let x = Math.max(0, cx(wx)); x < Math.min(cw, cx(wx + w - 1) + 1); x++) {
        const was = g[y * cw + x];
        if (was !== m && (only < 0 || was === only)) { put(x, y, m); c++; }
      }
      return c;
    },
    /** Cells of a material. @param {number} m */
    countOf(m) { return counts[m]; },
    /** SOLID or SAND at a world px (false outside): particles, a Collider's tilemap or mask. */
    solidAt(/** @type {number} */ wx, /** @type {number} */ wy) { const x = cx(wx), y = cy(wy); return x >= 0 && y >= 0 && x < cw && y < ch && (g[y * cw + x] === SOLID || g[y * cw + x] === SAND); },
    /** WATER at a world px. */
    waterAt(/** @type {number} */ wx, /** @type {number} */ wy) { return is(cx(wx), cy(wy), WATER); },
    flush,

    /** One tick of the rules, then one updateLayerRect. @param {number} _dt @param {import('../live/core.js').LiveCtx} [ctx] */
    update(_dt, ctx) {
      changed = 0;
      if (!(ctx && ctx.v[CLOOP] > 0)) {
        cur = cur === 255 ? 1 : cur + 1;
        if (cur === 1) stamp.fill(0);
        const ltr = (rnd() & 1) === 1;
        let awake = 0;
        for (let c = ky - 1; c >= 0; c--) for (let b = 0; b < kx; b++) {
          const k = c * kx + (ltr ? b : kx - 1 - b);
          if (wake[k] === 0) continue;
          wake[k]--; awake++;
          const xa = (k - c * kx) << 4, xb = Math.min(cw, xa + CHUNK), ya = c << 4;
          for (let y = Math.min(ch, ya + CHUNK) - 1; y >= ya; y--) {
            if (ltr) for (let x = xa; x < xb; x++) step(x, y); else for (let x = xb - 1; x >= xa; x--) step(x, y);
          }
        }
        kit.awake = awake;
      }
      flush();
      stat[0] = changed;
    },

    /** Everything that is not SOLID is removed. */
    reset() { for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (g[y * cw + x] > SOLID) put(x, y, EMPTY); flush(); },
  };
  return kit;
}
