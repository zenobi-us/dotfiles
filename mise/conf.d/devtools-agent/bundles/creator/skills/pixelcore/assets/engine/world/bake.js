// @ts-check
// Generic layered scene baker. Turns YOUR painter callbacks into G-buffer layers (PixelBuf per layer:
// unlit mid-tone albedo + occluder, depth byte, emissive, normal) that the renderer lights at run time.
// Nothing here knows what a scene looks like: no materials, no props, no themes, no palettes.
//
//   const grid = parseGrid(rows);                         // optional collision / material mask (world/grid.js)
//   const scene = bakeScene({
//     seed: 7,
//     view: [640, 360],                                   // the renderer's internal size (parallax sizing)
//     grid,                                               // or size: [w, h] for a scene without tiles
//     layers: [                                           // back → front; z in (0,1], parallax 1 = play plane
//       { name: 'far',   z: 0.92, parallax: 0.25 },
//       { name: 'mid',   z: 0.68, parallax: 0.75 },
//       { name: 'play',  z: 0.42, parallax: 1, finish: true },
//       { name: 'front', z: 0.14, parallax: 1.1 },
//     ],
//     stages: [                                           // run in order; each gets its own rng fork
//       { name: 'backdrop', paint(ctx) { const [x, y] = ctx.toLayer('far', 320, 100); ctx.layers.far.disc(x, y, 40, 0x50505a); } },
//       { name: 'surfaces', paint(ctx) { forEachMaterial(ctx, (mat, cells) => { ... ctx.layers.play.put(x, y, c) ... }); } },
//       { name: 'dress',    *paint(ctx) { for (const run of ctx.surface.tops) { ...; if (ctx.due()) yield; } } },
//     ],
//   });
//   renderer.setLayers(scene.layers);                     // BakedLayer[] (non-empty, back → front)
//
// Rules the baker enforces or helps with
// - Deterministic: every stage gets ctx.rng = makeRng(seed).fork(hashString(stage.name)), so adding or
//   reordering stages never reshuffles another stage's numbers; ctx.fork(salt) gives sub-streams (one per
//   item). World textures should read hash2/valueNoise of WORLD coordinates so they continue across tiles.
// - Parallax layers are sized so that a layer pixel lines up with a play-plane point when the camera is
//   centred on it: ctx.toLayer(name, worldX, worldY) → layer px (L = X·p + view/2·(1−p)). Paint far-layer art
//   in layer space; everything behind the play plane must be a function of the layer pixel only (rigid
//   background light: never compute anything there from the screen or the camera).
// - Albedo is unlit material colour from your ramps; relief comes from depth steps, normals and the engine's
//   light — never paint light or shadow into albedo.
// - Finishing (per layer, `finish: true | { join, normals, joinNormals, despeckle }`): the join pass turns
//   lone px / 1 px slivers into their neighbours' colour (a 1 px mark does not survive light + palette snap),
//   bevel normals give silhouettes and depth steps a rounded read (thin marks stay flat), the normal join
//   stops a ragged edge from being lit one px at a time. ctx.keep(x, y) exempts declared sparkle.
// - Time slicing: a stage's paint may be a generator; `if (ctx.due()) yield;` lets bakeSceneAsync spread the
//   work over frames (keep a loading fade animating). bakeScene() runs everything at once.
//
// The grid's surface fields (ctx.surface, from buildSurface) are THE vocabulary for edge treatments: per px
// solid material, distance to air (dist) and to solid (distOut), solid runs up/dn/lf/rt to air (1 = surface px),
// sky exposure, roofed, plus run lists tops / undersides / walls / slopes / ladders and outline corners.
// maskSurface(mask, w, h) gives the same fields for ANY painted shape (a Plate, layerMask(pb)) on any layer: organic
// masses with no tile grid get erosion, caps, edge steps and relief normals too (references/light.md §12).
// Painting at z ≥ 0.97 writes depth byte 255 = SKY (unlit, unfogged); the baker warns about such a layer.

import { PixelBuf } from '../gfx/pixelbuf.js';
import { makeRng, hashString } from '../core/rng.js';
import { frameScale } from '../core/scale.js';
import { TILE, TILE_SIZE, isSolidKind, parseGrid } from './grid.js';
import { zToByte, SKY_SNAP_Z, DEPTH } from '../gfx/depth.js';

export { parseGrid, TILE, TILE_SIZE };

/** z (0..1] → depth byte 1..255 (0 = empty). Same rule as PixelBuf.brush (z ≥ 0.97 = sky, byte 255). @param {number} z */
const zByte = (z) => (z >= SKY_SNAP_Z ? 255 : zToByte(z));
/** layers deeper than this are behind the play plane (default depth model): their occ byte is key shade, not an occluder */
const BEHIND_Z = DEPTH.behind;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Default slice budget (ms) of bakeSceneAsync. */
export const SLICE_BUDGET_MS = 8;

/**
 * Buffer size of a parallax layer for a scene of sceneW × sceneH px seen through a viewW × viewH view.
 * Parallax 1 → exactly the scene size (never smaller than the view).
 * @param {number} sceneW @param {number} sceneH @param {number} px @param {number} py
 * @param {number} viewW @param {number} viewH
 * @returns {[number, number]}
 */
export function layerSize(sceneW, sceneH, px, py, viewW, viewH) {
  return [
    Math.ceil(Math.max(0, sceneW - viewW) * px) + viewW,
    Math.ceil(Math.max(0, sceneH - viewH) * py) + viewH,
  ];
}

/**
 * Play-plane world point → coords in a layer with parallax p such that the two line up when the camera is
 * centred on the point.
 * @param {number} p @param {number} X @param {number} viewSize   view width (for x) or height (for y)
 */
export const worldToLayer1 = (p, X, viewSize) => X * p + (viewSize / 2) * (1 - p);

/**
 * @typedef {Object} FinishOptions
 * @property {boolean} [join]          join pass (lone px, short 1 px slivers) — default true
 * @property {boolean} [normals]       bevel normals on silhouettes / depth steps — default true
 * @property {boolean} [joinNormals]   normal join after the bevel — default true
 * @property {boolean} [thinFlat]      thin marks keep the painter's normal — default true
 * @property {boolean | { zMin?: number, zMax?: number }} [despeckle]   orphan colour fix inside the grid's solid mask (default false)
 * @property {number} [bevelRadius]    default 2
 * @property {number} [bevelDepthGap]  depth bytes that count as a step, default 10
 *
 * @typedef {Object} LayerDef
 * @property {string} name
 * @property {number} z                          nominal depth (0 near … 1 sky); layers must differ by ≥ 0.045
 * @property {number | [number, number]} parallax   1 = moves with the play plane; <1 behind; >1 in front
 * @property {[number, number]} [size]           override the buffer size
 * @property {boolean | FinishOptions} [finish]  run the finishing passes on this layer after all stages
 * @property {{ z?: number, occ?: number, emis?: number, nx?: number, ny?: number }} [brush]  initial brush
 *           (default: the layer's z, occ 255 on parallax-1 layers in the play band and in front of it, else 0 — behind the
 *           play plane the occ byte is KEY SHADE once env.sun.farShadow is set (paint/surface.js paintKeyShade) — emis 0,
 *           flat normal)
 *
 * @typedef {Object} StageDef
 * @property {string} name
 * @property {(ctx: BakeContext) => (void | Generator<any, void, any>)} paint
 *
 * @typedef {Object} BakeOptions
 * @property {number} [seed]                       default grid.seed or 1
 * @property {[number, number]} [view]             renderer view size (default: the ambient frame, core/scale.js)
 * @property {import('./grid.js').Grid} [grid]     collision / material mask → ctx.surface
 * @property {[number, number]} [size]             play-plane size when there is no grid (default = view)
 * @property {LayerDef[]} layers                   back → front
 * @property {StageDef[]} stages
 * @property {Record<string, any>} [data]          anything your painters share (ramps, palette, params)
 * @property {number} [budgetMs]                   >0: ctx.due() becomes true after this many ms of work
 * @property {boolean} [keepEmpty]                 include layers with no pixels in the result (default false)
 *
 * @typedef {Object} BakeContext
 * @property {number} seed
 * @property {string} stage                       current stage name
 * @property {ReturnType<typeof makeRng>} rng      this stage's generator
 * @property {(salt: number | string) => ReturnType<typeof makeRng>} fork   sub-stream of this stage
 * @property {[number, number]} view
 * @property {number} width                       play-plane width (px)
 * @property {number} height
 * @property {import('./grid.js').Grid | null} grid
 * @property {Surface | null} surface
 * @property {Record<string, PixelBuf>} layers    by name
 * @property {Record<string, LayerDef & { px: number, py: number, zb: number }>} defs
 * @property {(name: string, wx: number, wy: number) => [number, number]} toLayer   world → layer px (allocates; fine at bake time)
 * @property {(name: string, wx: number) => number} toLayerX
 * @property {(name: string, wy: number) => number} toLayerY
 * @property {(name: string, lx: number, ly: number) => [number, number]} fromLayer layer px → world point
 * @property {(x: number, y: number) => void} keep          exempt a play-plane px from the join / despeckle passes
 * @property {(light: Record<string, any>) => void} addLight   static light (returned in result.lights)
 * @property {(inst: any) => void} addDynamic                  per-frame instance (returned in result.dynamic)
 * @property {() => boolean} due                  time to yield (only with a budget)
 * @property {(msg: string) => void} warn          once per message
 * @property {Record<string, any>} data            shared bag (opts.data)
 *
 * @typedef {Object} BakeStats
 * @property {Record<string, number>} ms           per-stage ms of work + total
 * @property {number} screens                      play area in views
 * @property {number} msPerScreen                  target < 250 ms
 * @property {number} joined @property {number} bevelPx @property {number} normalsJoined @property {number} orphans
 * @property {Record<string, { w: number, h: number, filled: number }>} layers
 * @property {string[]} warnings
 * @property {Record<string, number>} hidden       px each stage painted UNDER nearer paint (rejected by the PixelBuf z-test):
 *                                                 a detail that vanished behind its own fixture shows up here
 * @property {Record<string, number>} wallOcc      per parallax-1 layer: share of its px at back-wall depth with occ 255
 *                                                 (backWallOccShare); ≥ WALL_OCC_WARN warns — back walls take occ 0
 *
 * @typedef {Object} BakeResult
 * @property {import('../gfx/pixelbuf.js').BakedLayer[]} layers   back → front (non-empty unless keepEmpty)
 * @property {Record<string, PixelBuf>} buffers   the CPU buffers by name (edit + renderer.updateLayerRect)
 * @property {Surface | null} surface
 * @property {any[]} lights
 * @property {any[]} dynamic
 * @property {BakeStats} stats
 * @property {BakeContext} ctx
 */

/**
 * Generator form of the bake: yields between stages (the stage name) and wherever a painter yields.
 * @param {BakeOptions} opts
 * @returns {Generator<string | void, BakeResult, any>}
 */
export function* bakeSceneSteps(opts) {
  const t0 = now();
  const amb = frameScale();
  const view = opts.view ?? [amb.w, amb.h];                       // no view given: the ambient frame (core/scale.js)
  const grid = opts.grid ?? null;
  const W = grid ? grid.pxW : (opts.size ?? view)[0];
  const H = grid ? grid.pxH : (opts.size ?? view)[1];
  const seed = (opts.seed ?? (grid ? grid.seed : 1)) >>> 0;
  const root = makeRng(seed);
  const budget = opts.budgetMs ?? 0;
  let sliceStart = now();
  /** @type {string[]} */
  const warnings = [];
  /** @type {any[]} */
  const lights = [], dynamic = [];
  const keepMask = new Uint8Array(W * H);

  /** @type {Record<string, PixelBuf>} */
  const layers = {};
  /** @type {BakeContext['defs']} */
  const defs = {};
  for (const L of opts.layers) {
    if (layers[L.name]) throw new Error(`bakeScene: duplicate layer "${L.name}"`);
    const px = Array.isArray(L.parallax) ? L.parallax[0] : L.parallax;
    const py = Array.isArray(L.parallax) ? L.parallax[1] : L.parallax;
    const [lw, lh] = L.size ?? (px === 1 && py === 1 ? [W, H] : layerSize(W, H, px, py, view[0], view[1]));
    const pb = new PixelBuf(lw, lh);
    pb.view = view;                                               // painters scale their defaults with scaleOf(layer)
    const b = L.brush ?? {};
    pb.brush({ z: b.z ?? L.z, occ: b.occ ?? (px === 1 && L.z <= BEHIND_Z ? 255 : 0), emis: b.emis ?? 0, nx: b.nx ?? 0, ny: b.ny ?? 0 });
    layers[L.name] = pb;
    defs[L.name] = { ...L, px, py, zb: zByte(L.z) };
    if (L.z >= SKY_SNAP_Z && L.z < 1) warnings.push(`layer "${L.name}" at z ${L.z} is SKY (z ≥ ${SKY_SNAP_Z} → byte 255: unlit, unfogged); a lit, fogged far layer needs z < ${SKY_SNAP_Z}`);
  }
  for (let i = 1; i < opts.layers.length; i++) {
    for (let j = 0; j < i; j++) {
      if (Math.abs(opts.layers[i].z - opts.layers[j].z) < 0.045) warnings.push(`layers "${opts.layers[j].name}" and "${opts.layers[i].name}" have z closer than 0.045: the renderer may merge their scroll classes`);
    }
  }

  /** @param {string} name */
  const def = (name) => { const d = defs[name]; if (!d) throw new Error(`bakeScene: no layer "${name}"`); return d; };
  /** @type {Set<string>} */
  const warned = new Set();

  /** @type {BakeContext} */
  const ctx = {
    seed, stage: '', rng: root, fork: (salt) => root.fork(typeof salt === 'string' ? hashString(salt) : salt),
    view, width: W, height: H, grid, surface: null, layers, defs,
    toLayerX: (name, wx) => worldToLayer1(def(name).px, wx, view[0]),
    toLayerY: (name, wy) => worldToLayer1(def(name).py, wy, view[1]),
    toLayer: (name, wx, wy) => [ctx.toLayerX(name, wx), ctx.toLayerY(name, wy)],
    fromLayer: (name, lx, ly) => {
      const d = def(name);
      return [(lx - (view[0] / 2) * (1 - d.px)) / d.px, (ly - (view[1] / 2) * (1 - d.py)) / d.py];
    },
    keep: (x, y) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) keepMask[y * W + x] = 1; },
    addLight: (l) => { lights.push(l); },
    addDynamic: (inst) => { dynamic.push(inst); },
    due: () => budget > 0 && now() - sliceStart >= budget,
    warn: (msg) => { if (!warned.has(msg)) { warned.add(msg); warnings.push(msg); } },
    data: opts.data ?? {},
  };

  /** @type {Record<string, number>} */
  const ms = {};
  /**
   * Run a (possibly generator) step, counting only work time; returns the step's result.
   * @param {string} label @param {() => any} fn @returns {Generator<void, any, any>}
   */
  function* run(label, fn) {
    let t = now();
    let acc = 0;
    let r = fn();
    if (r && typeof r.next === 'function') {
      for (;;) {
        const s = r.next();
        if (s.done) { r = s.value; break; }
        acc += now() - t;
        const resumed = yield;
        if (resumed !== false) sliceStart = now();
        t = now();
      }
    }
    acc += now() - t;
    ms[label] = (ms[label] ?? 0) + acc;
    return r;
  }

  if (grid) ctx.surface = /** @type {Surface} */ (yield* run('surface', () => buildSurfaceSteps(grid, ctx.due)));

  // px each stage painted UNDER nearer paint (PixelBuf z-test): a lamp lost behind its post shows up here
  /** @type {Record<string, number>} */
  const hidden = {};
  const rejectedNow = () => { let n = 0; for (const k in layers) n += layers[k].rejected; return n; };
  for (const st of opts.stages) {
    ctx.stage = st.name;
    ctx.rng = root.fork(hashString(st.name));
    const rng = ctx.rng;
    ctx.fork = (salt) => rng.fork(typeof salt === 'string' ? hashString(salt) : salt);
    const r0 = rejectedNow();
    yield* run(st.name, () => st.paint(ctx));
    const nh = rejectedNow() - r0;
    if (nh > 0) hidden[st.name] = (hidden[st.name] ?? 0) + nh;
    yield st.name;
  }
  ctx.stage = 'finish';

  // ---- finishing passes
  let joined = 0, bevelPx = 0, normalsJoined = 0, orphans = 0;
  const tF = now();
  for (const L of opts.layers) {
    if (!L.finish) continue;
    /** @type {FinishOptions} */
    const f = L.finish === true ? {} : L.finish;
    const pb = layers[L.name];
    const sameAsPlay = pb.w === W && pb.h === H;
    const keep = sameAsPlay ? keepMask : null;
    if (f.join !== false) { joined += joinDabs(pb, keep); joined += joinDabs(pb, keep); }
    if (f.despeckle && grid && ctx.surface && sameAsPlay) {
      const d = typeof f.despeckle === 'object' ? f.despeckle : {};
      orphans += despeckle(pb, ctx.surface.solid, keep, d.zMin ?? 1, d.zMax ?? 255).orphans;
    }
    if (f.normals !== false) bevelPx += bevelNormals(pb, f.bevelRadius ?? 2, f.bevelDepthGap ?? 10, 0, pb.h, f.thinFlat !== false);
    if (f.normals !== false && f.joinNormals !== false) normalsJoined += joinNormals(pb);
    if (ctx.due()) { yield; sliceStart = now(); }
  }
  ms.finish = now() - tF;

  /** @type {import('../gfx/pixelbuf.js').BakedLayer[]} */
  const out = [];
  /** @type {BakeStats['layers']} */
  const layerStats = {};
  for (const L of opts.layers) {
    const pb = layers[L.name];
    const filled = filledCount(pb);
    layerStats[L.name] = { w: pb.w, h: pb.h, filled };
    if (filled === 0 && !opts.keepEmpty) continue;
    const d = defs[L.name];
    out.push(pb.toLayer(L.name, L.z, [d.px, d.py]));
  }
  // BACK WALLS THAT BLOCK LIGHT: a parallax-1 layer starts at occ 255, so a back wall painted on it without
  // brush({ occ: 0 }) becomes one big occluder — every light in front of it shows a hard core and lights nothing
  /** @type {Record<string, number>} */
  const wallOcc = {};
  for (const L of opts.layers) {
    const d = defs[L.name];
    if (d.px !== 1 || d.py !== 1) continue;
    const share = backWallOccShare(layers[L.name]);
    if (share > 0) wallOcc[L.name] = share;
    if (share >= WALL_OCC_WARN) {
      const msg = `layer "${L.name}": ${Math.round(share * 100)} % of its px are back-wall depth (z ≥ ${BACK_WALL_Z.toFixed(2)}) with occ 255 — ` +
        `an occluder the size of a wall. Lights in front of it show hard star-shaped cores and the wall stays dark. Back walls, ` +
        `panels and fixtures behind the actors take occ 0: brush({ z: Z.WALL, occ: 0 }) (a parallax-1 layer starts at occ 255).`;
      warnings.push(msg);
      if (typeof console !== 'undefined') console.warn(`[bake] ${msg}`);
    }
  }
  let total = 0;
  for (const k in ms) total += ms[k];
  ms.total = total;
  const screens = (W * H) / (view[0] * view[1]);
  void t0;
  return {
    layers: out, buffers: layers, surface: ctx.surface, lights, dynamic, ctx,
    stats: { ms, screens, msPerScreen: total / Math.max(1e-6, screens), joined, bevelPx, normalsJoined, orphans, layers: layerStats, warnings, hidden, wallOcc },
  };
}

/** Back-wall depth: z from here to the play band's back edge is "behind the actors" (DEPTH.Z.WALL − 0.04). */
export const BACK_WALL_Z = DEPTH.Z.WALL - 0.04;
/** bakeScene warns when this share of a parallax-1 layer's px is back-wall depth with occ ≥ 128. */
export const WALL_OCC_WARN = 0.08;
/**
 * Share of a buffer's px that sit at back-wall depth (BACK_WALL_Z … the back of the play band) and occlude light
 * (occ ≥ 128). On a parallax-1 layer that is a back wall left at the layer's default occ 255.
 * @param {PixelBuf} pb @returns {number} 0..1
 */
export function backWallOccShare(pb) {
  const lo = zToByte(BACK_WALL_Z), hi = zToByte(DEPTH.playMax + 0.02), a = pb.albedo, x = pb.aux, n = pb.w * pb.h;
  let c = 0;
  for (let i = 0; i < n; i++) { const zb = x[i * 4]; if (zb >= lo && zb <= hi && a[i * 4 + 3] >= 128) c++; }
  return n > 0 ? c / n : 0;
}

/**
 * Bake synchronously (stills, tests, tools, small scenes).
 * @param {BakeOptions} opts @returns {BakeResult}
 */
export function bakeScene(opts) {
  const it = bakeSceneSteps({ ...opts, budgetMs: 0 });
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/**
 * Bake across several macrotasks (a loading fade keeps animating): work runs in slices of `budgetMs` and
 * pauses between them. Painters must `if (ctx.due()) yield;` inside long loops for this to help.
 * @param {BakeOptions & { yieldFn?: () => Promise<void> }} opts
 * @returns {Promise<BakeResult>}
 */
export async function bakeSceneAsync(opts) {
  const pause = opts.yieldFn ?? (() => new Promise((res) => setTimeout(res, 0)));
  const it = bakeSceneSteps({ ...opts, budgetMs: opts.budgetMs ?? SLICE_BUDGET_MS });
  for (;;) {
    const r = it.next(true);
    if (r.done) return r.value;
    await pause();
  }
}

/**
 * Layer definitions from a depth model (gfx/depth.js createDepthModel(), or anything with
 * `bands: [{ name, z, parallax }]`): one layer per named band, back → front, names lower-cased
 * ('BG3' → 'bg3', 'SURFACE' → 'surface'). The parallax-1 band given as `play` gets `finish: true`.
 *   bakeScene({ ..., layers: layersFromDepth(DEPTH, ['BG3', 'BG2', 'BG1', 'SURFACE', 'FORE', 'NEAR']) })
 * @param {{ bands: ReadonlyArray<{ name: string, z: number, parallax: number }> }} depth
 * @param {string[]} [names]   default: every band with parallax ≠ 1 except SKY, plus SURFACE
 * @param {{ play?: string }} [o]  band that is the play layer (default 'SURFACE')
 * @returns {LayerDef[]}
 */
export function layersFromDepth(depth, names, o = {}) {
  const play = o.play ?? 'SURFACE';
  const want = names ?? depth.bands.filter((b) => (b.parallax !== 1 && b.z < 0.97) || b.name === play).map((b) => b.name);
  /** @type {LayerDef[]} */
  const out = [];
  for (const n of want) {
    const b = depth.bands.find((x) => x.name === n);
    if (!b) throw new Error(`layersFromDepth: no band ${n}`);
    out.push({ name: n.toLowerCase(), z: b.z, parallax: b.parallax, finish: n === play });
  }
  return out.sort((a, b) => b.z - a.z);
}

/**
 * @typedef {{ tx: number, ty: number, kind: number }} MaterialCell
 */

/**
 * Group the grid's cells by material id and call fn(mat, cells) once per id (ascending). Includes solid,
 * one-way, slope, crumble, breakable cells and no-collision "back" cells (kind EMPTY with a material: paint
 * those behind actors, e.g. at a WALL depth with occ 0). Ladders, hazards and water are left to you.
 * May be used inside a generator stage: `yield* forEachMaterialSteps(ctx, fn)`.
 * @param {BakeContext} ctx
 * @param {(mat: number, cells: MaterialCell[]) => void} fn
 */
export function forEachMaterial(ctx, fn) {
  const it = forEachMaterialSteps(ctx, (m, c) => { fn(m, c); });
  for (;;) { const r = it.next(); if (r.done) return; }
}

/**
 * Generator form of forEachMaterial; fn may itself return a generator (it is delegated to).
 * @param {BakeContext} ctx
 * @param {(mat: number, cells: MaterialCell[]) => (void | Generator<any, void, any>)} fn
 */
export function* forEachMaterialSteps(ctx, fn) {
  const g = ctx.grid;
  if (!g) return;
  /** @type {Map<number, MaterialCell[]>} */
  const by = new Map();
  for (let ty = 0; ty < g.h; ty++) {
    for (let tx = 0; tx < g.w; tx++) {
      const i = ty * g.w + tx, k = g.kinds[i], m = g.mats[i];
      if (k === TILE.LADDER || k === TILE.HAZARD || k === TILE.WATER || k === TILE.WATER_SURFACE) continue;
      if (k === TILE.EMPTY && !m) continue;
      const mm = m || 1;
      let list = by.get(mm);
      if (!list) { list = []; by.set(mm, list); }
      list.push({ tx, ty, kind: k });
    }
  }
  for (const m of [...by.keys()].sort((a, b) => a - b)) {
    const r = fn(m, /** @type {MaterialCell[]} */ (by.get(m)));
    if (r && typeof r.next === 'function') yield* r;
    if (ctx.due()) yield;
  }
}

/**
 * Block-out painter: fills every solid / slope / one-way px of the grid into a layer with a flat colour per
 * material (neutral greys by default) and back cells at `backZ`. For layout passes and tests only — real
 * scenes paint material, edges and relief from the surface fields.
 * @param {BakeContext} ctx @param {string} [layer] @param {(mat: number) => number} [colorOf]
 * @param {{ z?: number, backZ?: number }} [o]
 */
export function paintBlockout(ctx, layer = 'play', colorOf = (m) => [0x6e6e6e, 0x5a5a5a, 0x7c7c7c, 0x4c4c4c][m & 3], o = {}) {
  const g = ctx.grid, S = ctx.surface, pb = ctx.layers[layer];
  if (!g || !S || !pb) return;
  const z = o.z ?? ctx.defs[layer].z, backZ = o.backZ ?? z + 0.14;
  for (let y = 0; y < S.h && y < pb.h; y++) {
    for (let x = 0; x < S.w && x < pb.w; x++) {
      const i = y * S.w + x;
      const m = S.solid[i];
      if (m) { pb.brush({ z, occ: 255 }); pb.put(x, y, colorOf(m)); continue; }
      const tk = g.kinds[(y >> 3) * g.w + (x >> 3)];
      if (tk === TILE.ONEWAY && (y & 7) < 3) { pb.brush({ z, occ: 255 }); pb.put(x, y, colorOf(g.mats[(y >> 3) * g.w + (x >> 3)] || 1)); continue; }
      const b = S.back[i];
      if (b) { pb.brush({ z: backZ, occ: 0 }); pb.put(x, y, colorOf(b)); }
    }
  }
}

/**
 * Which way a hazard tile points, from its solid neighbours — the same rule as tilemap.hazardDir, so art and
 * damage agree: 'up' = grows from the floor below, 'down' = from the ceiling, 'right' / 'left' = from the
 * wall on its left / right, 'full' = free-standing.
 * @param {import('./grid.js').Grid} grid @param {number} tx @param {number} ty
 * @returns {'up' | 'down' | 'left' | 'right' | 'full'}
 */
export function hazardDirOf(grid, tx, ty) {
  const w = grid.w, h = grid.h, kinds = grid.kinds;
  const sol = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < w && y < h && isSolidKind(kinds[y * w + x]);
  if (ty < h - 1 && sol(tx, ty + 1)) return 'up';
  if (ty > 0 && sol(tx, ty - 1)) return 'down';
  if (tx > 0 && sol(tx - 1, ty)) return 'right';
  if (tx < w - 1 && sol(tx + 1, ty)) return 'left';
  return 'full';
}

// ================================================================================================
// Surface analysis
// ================================================================================================

/**
 * @typedef {Object} SurfaceRun
 * @property {number} tx      first tile x
 * @property {number} ty      first tile y
 * @property {number} x       px of the run start (left end for tops/undersides, top end for walls,
 *                            LOW end for slopes)
 * @property {number} y       px of the exposed edge (top edge for tops, bottom edge for undersides)
 * @property {number} len     run length in px
 * @property {number} mat     material id
 * @property {number} kind    TILE kind of the run's tiles
 * @property {number} [side]  walls: -1 = face looks left, +1 = face looks right
 * @property {number} [dir]   slopes: +1 = rises toward +x, -1 = rises toward -x
 * @property {number} [sky]   tops/slopes: mean sky exposure 0..1 of the run
 */

/**
 * @typedef {Object} Surface
 * @property {number} w  @property {number} h      grid size in px
 * @property {number} tw @property {number} th     grid size in tiles
 * @property {Uint8Array} solid    material id per px (material 0 counts as 1 here so every solid px is non-zero) for collision-solid terrain (solid, crumble,
 *                                 breakable, slope triangles); 0 = air
 * @property {Uint8Array} back     material id per px for back structures (no collision)
 * @property {Uint8Array} backTile material id per TILE of the back structure there (explicit EMPTY+mat
 *                                 tiles, plus ladders / one-ways drawn over a back structure)
 * @property {Uint8Array} dist     px distance from a solid px to the nearest air px (chamfer 3-4,
 *                                 1 = boundary px, clamped 255); 0 in air
 * @property {Uint8Array} distOut  px distance from an air px to the nearest solid px; 0 in solid
 * @property {Uint8Array} up       solid px run from this px up to air (1 = top-surface px, 0 = air)
 * @property {Uint8Array} dn       … down to air (1 = underside px)
 * @property {Uint8Array} lf       … left to air
 * @property {Uint8Array} rt       … right to air
 * @property {Float32Array} skyTile sky exposure 0..1 per tile (1 = open to the top of the grid)
 * @property {SurfaceRun[]} tops @property {SurfaceRun[]} undersides @property {SurfaceRun[]} walls
 * @property {SurfaceRun[]} slopes @property {SurfaceRun[]} ladders
 * @property {Array<{ x: number, y: number, convex: boolean, sx: number, sy: number, mat: number }>} corners
 *           tile-corner points where the solid outline turns; (sx,sy) points into the open quadrant
 * @property {Uint8Array} roofTile   per tile: how many of 3 upward rays hit terrain at any distance (3 = roofed)
 * @property {(x: number, y: number) => number} roofed   0..1 share of upward rays blocked at a px (1 = interior)
 * @property {(x: number, y: number) => number} sky      exposure at a px (uses the air tile above a solid px)
 * @property {(x: number, y: number) => number} solidAt  material id at a px (out of grid: 255)
 * @property {(x: number, y: number) => number} distAt   dist at a px (out of grid: 255)
 */

/**
 * Precompute everything painters and dressers need to know about the grid's shape.
 * Out-of-grid counts as solid, so the borders get no edge styling.
 * @param {import("./grid.js").Grid} grid
 * @returns {Surface}
 */
export function buildSurface(grid) {
  const it = buildSurfaceSteps(grid, NEVER);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

const NEVER = () => false;

/** @typedef {{ top: boolean, bottom: boolean, left: boolean, right: boolean }} EdgeSides */
/** @type {EdgeSides} */
const EDGE_SOLID = Object.freeze({ top: true, bottom: true, left: true, right: true });

/**
 * Per-px fields of a solid mask: directional runs to air (up / dn / lf / rt, 1 = surface px, 0 = air) and chamfer 3-4
 * distances to air (dist, in solid) and to solid (distOut, in air), clamped 255. `edge` says per side whether what lies
 * outside the buffer is deep solid (true: that border gets no edge treatment) or air (false).
 * @param {ArrayLike<number>} solid @param {number} W @param {number} H @param {() => boolean} due @param {EdgeSides} edge
 * @returns {Generator<void, { up: Uint8Array, dn: Uint8Array, lf: Uint8Array, rt: Uint8Array, dist: Uint8Array, distOut: Uint8Array }, void>}
 */
function* pixelFieldSteps(solid, W, H, due, edge) {
  const N = W * H;
  // ---- directional runs (solid px until air)
  const up = new Uint8Array(N), dn = new Uint8Array(N);
  if (due()) yield;                                              // four grid-sized buffers are not free
  const lf = new Uint8Array(N), rt = new Uint8Array(N);
  if (due()) yield;
  const colStep = H > 512 ? 31 : 63;                             // a column of a tall grid is a long walk
  for (let x = 0; x < W; x++) {
    let run = edge.top ? 200 : 0;
    for (let y = 0, i = x; y < H; y++, i += W) { run = solid[i] ? (run < 255 ? run + 1 : 255) : 0; up[i] = run; }
    run = edge.bottom ? 200 : 0;
    for (let y = H - 1, i = (H - 1) * W + x; y >= 0; y--, i -= W) { run = solid[i] ? (run < 255 ? run + 1 : 255) : 0; dn[i] = run; }
    if ((x & colStep) === colStep && due()) yield;
  }
  for (let y = 0; y < H; y++) {
    let run = edge.left ? 200 : 0;
    for (let x = 0, i = y * W; x < W; x++, i++) { run = solid[i] ? (run < 255 ? run + 1 : 255) : 0; lf[i] = run; }
    run = edge.right ? 200 : 0;
    for (let x = W - 1, i = y * W + W - 1; x >= 0; x--, i--) { run = solid[i] ? (run < 255 ? run + 1 : 255) : 0; rt[i] = run; }
    if ((y & 31) === 31 && due()) yield;
  }

  if (due()) yield;

  // ---- chamfer 3-4 distance transforms on a padded grid (the pad stands for the outside)
  const PW = W + 2, PH = H + 2;
  const d = new Uint16Array(PW * PH);
  const chamfer = function* () {
    for (let y = 1; y <= H; y++) {
      if ((y & 31) === 0 && due()) yield;
      for (let x = 1, i = y * PW + 1; x <= W; x++, i++) {
        let v = d[i];
        if (v === 0) continue;
        let n = d[i - 1] + 3; if (n < v) v = n;
        n = d[i - PW] + 3; if (n < v) v = n;
        n = d[i - PW - 1] + 4; if (n < v) v = n;
        n = d[i - PW + 1] + 4; if (n < v) v = n;
        d[i] = v;
      }
    }
    for (let y = H; y >= 1; y--) {
      if ((y & 31) === 0 && due()) yield;
      for (let x = W, i = y * PW + W; x >= 1; x--, i--) {
        let v = d[i];
        if (v === 0) continue;
        let n = d[i + 1] + 3; if (n < v) v = n;
        n = d[i + PW] + 3; if (n < v) v = n;
        n = d[i + PW + 1] + 4; if (n < v) v = n;
        n = d[i + PW - 1] + 4; if (n < v) v = n;
        d[i] = v;
      }
    }
  };
  const dist = new Uint8Array(N), distOut = new Uint8Array(N);
  if (due()) yield;
  // distance to air: air px are sources, and so is the pad on a side where the outside is air
  d.fill(60000);
  if (!edge.top) d.fill(0, 0, PW);
  if (!edge.bottom) d.fill(0, (PH - 1) * PW, PH * PW);
  for (let y = 0; y < PH; y++) { if (!edge.left) d[y * PW] = 0; if (!edge.right) d[y * PW + PW - 1] = 0; }
  for (let y = 0; y < H; y++) { for (let x = 0, i = y * W, j = (y + 1) * PW + 1; x < W; x++, i++, j++) d[j] = solid[i] ? 60000 : 0; if ((y & 127) === 127 && due()) yield; }
  if (due()) yield;
  yield* chamfer();
  if (due()) yield;
  for (let y = 0; y < H; y++) { for (let x = 0, i = y * W, j = (y + 1) * PW + 1; x < W; x++, i++, j++) { const v = (d[j] + 1) / 3 | 0; dist[i] = v > 255 ? 255 : v; } if ((y & 127) === 127 && due()) yield; }
  if (due()) yield;
  // distance to solid: solid px are sources (the pad never is: an air px by the border measures to real solid)
  d.fill(60000);
  for (let y = 0; y < H; y++) { for (let x = 0, i = y * W, j = (y + 1) * PW + 1; x < W; x++, i++, j++) d[j] = solid[i] ? 0 : 60000; if ((y & 127) === 127 && due()) yield; }
  if (due()) yield;
  yield* chamfer();
  if (due()) yield;
  for (let y = 0; y < H; y++) { for (let x = 0, i = y * W, j = (y + 1) * PW + 1; x < W; x++, i++, j++) { const v = (d[j] + 1) / 3 | 0; distOut[i] = v > 255 ? 255 : v; } if ((y & 127) === 127 && due()) yield; }
  if (due()) yield;
  return { up, dn, lf, rt, dist, distOut };
}

/**
 * Generator form of buildSurface: yields (nothing) between its passes and every 64 rows inside
 * them whenever `due()` is true, so the caller can spread the analysis over frames.
 * @param {import('./grid.js').Grid} grid @param {() => boolean} due
 * @returns {Generator<void, Surface, void>}
 */
export function* buildSurfaceSteps(grid, due) {
  const T = TILE_SIZE, tw = grid.w, th = grid.h, W = grid.pxW, H = grid.pxH, N = W * H;
  const kinds = grid.kinds, mats = grid.mats;
  const solid = new Uint8Array(N), back = new Uint8Array(N);

  // ---- back-structure material per tile. Explicit: EMPTY kind + material. Implied: a ladder or
  // one-way tile drawn over a back structure (same back material on both sides, or above and
  // below) keeps that structure behind it, so trunks and walls have no tile-shaped holes.
  const backTile = new Uint8Array(tw * th);
  for (let i = 0; i < tw * th; i++) if (kinds[i] === TILE.EMPTY && mats[i]) backTile[i] = mats[i];
  // BREAKABLE and CRUMBLE tiles are see-through once they are gone: they take the back
  // structure they stand in the same way, and a breakable wall also continues a back structure
  // that touches it on one side only (a wall segment closing an interior).
  const gone = (/** @type {number} */ k) => k === TILE.BREAKABLE || k === TILE.CRUMBLE;
  const thin = (/** @type {number} */ k) => k === TILE.ONEWAY || k === TILE.LADDER || k === TILE.HAZARD || gone(k);
  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      if (!thin(kinds[ty * tw + tx])) continue;
      let a = tx - 1, b = tx + 1;
      while (a >= 0 && thin(kinds[ty * tw + a])) a--;
      while (b < tw && thin(kinds[ty * tw + b])) b++;
      const ml = a >= 0 && kinds[ty * tw + a] === TILE.EMPTY ? mats[ty * tw + a] : 0;
      const mr = b < tw && kinds[ty * tw + b] === TILE.EMPTY ? mats[ty * tw + b] : 0;
      if (ml && ml === mr) { backTile[ty * tw + tx] = ml; continue; }
      a = ty - 1; b = ty + 1;
      while (a >= 0 && thin(kinds[a * tw + tx])) a--;
      while (b < th && thin(kinds[b * tw + tx])) b++;
      const mu = a >= 0 && kinds[a * tw + tx] === TILE.EMPTY ? mats[a * tw + tx] : 0;
      const md = b < th && kinds[b * tw + tx] === TILE.EMPTY ? mats[b * tw + tx] : 0;
      if (mu && mu === md) backTile[ty * tw + tx] = mu;
      else if ((ml && mu && ml === mu) || (ml && md && ml === md)) backTile[ty * tw + tx] = ml;
      else if ((mr && mu && mr === mu) || (mr && md && mr === md)) backTile[ty * tw + tx] = mr;
      else if (kinds[ty * tw + tx] === TILE.BREAKABLE) backTile[ty * tw + tx] = ml || mr || mu || md;
    }
  }

  if (due()) yield;

  // ---- pixel masks from tiles
  for (let ty = 0; ty < th; ty++) {
    if ((ty & 7) === 7 && due()) yield;
    for (let tx = 0; tx < tw; tx++) {
      const k = kinds[ty * tw + tx], m = mats[ty * tw + tx];
      const bm = backTile[ty * tw + tx];
      if (bm) for (let ly = 0; ly < T; ly++) back.fill(bm, (ty * T + ly) * W + tx * T, (ty * T + ly) * W + tx * T + T);
      if (k === TILE.EMPTY) continue;
      const mm = m || 1;
      if (isSolidKind(k)) {
        for (let ly = 0; ly < T; ly++) solid.fill(mm, (ty * T + ly) * W + tx * T, (ty * T + ly) * W + tx * T + T);
      } else if (k === TILE.SLOPE_R || k === TILE.SLOPE_L) {
        for (let ly = 0; ly < T; ly++) {
          for (let lx = 0; lx < T; lx++) {
            const h = k === TILE.SLOPE_R ? lx : T - 1 - lx;      // column height - 1
            if (ly >= T - 1 - h) solid[(ty * T + ly) * W + tx * T + lx] = mm;
          }
        }
      }
    }
  }

  if (due()) yield;

  const { up, dn, lf, rt, dist, distOut } = yield* pixelFieldSteps(solid, W, H, due, EDGE_SOLID);

  // ---- tile helpers (out of grid = solid)
  const K = (/** @type {number} */ tx, /** @type {number} */ ty) => (tx < 0 || ty < 0 || tx >= tw || ty >= th ? TILE.SOLID : kinds[ty * tw + tx]);
  const M = (/** @type {number} */ tx, /** @type {number} */ ty) => (tx < 0 || ty < 0 || tx >= tw || ty >= th ? 0 : mats[ty * tw + tx] || 1);
  const sol = (/** @type {number} */ tx, /** @type {number} */ ty) => isSolidKind(K(tx, ty));
  const isSlope = (/** @type {number} */ k) => k === TILE.SLOPE_R || k === TILE.SLOPE_L;

  // ---- sky exposure per tile: three rays up (straight, and leaning 1:2 either way)
  // roofTile: how many of the three rays hit terrain at ANY distance before leaving the grid
  // (0 = open sky, 3 = fully roofed) — interiors can use it to turn their back walls away from a key light.
  const skyTile = new Float32Array(tw * th), roofTile = new Uint8Array(tw * th);
  const REACH = 18;
  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      let sum = 0, roof = 0;
      for (let r = -1; r <= 1; r++) {
        let open = 1;
        for (let t = 1; ; t++) {
          const yy = ty - t;
          if (yy < 0) break;
          const xx = tx + Math.round(r * t * 0.5);
          if (xx < 0 || xx >= tw) { roof++; if (t <= REACH) open = (t - 1) / REACH; break; }
          const k = kinds[yy * tw + xx];
          if (isSolidKind(k) || isSlope(k)) { roof++; if (t <= REACH) open = (t - 1) / REACH; break; }
        }
        sum += open;
      }
      skyTile[ty * tw + tx] = sum / 3;
      roofTile[ty * tw + tx] = roof;
    }
    if ((ty & 7) === 7 && due()) yield;
  }
  const skyOfTile = (/** @type {number} */ tx, /** @type {number} */ ty) => {
    tx = tx < 0 ? 0 : tx >= tw ? tw - 1 : tx; ty = ty < 0 ? 0 : ty >= th ? th - 1 : ty;
    while (ty > 0 && (isSolidKind(kinds[ty * tw + tx]) || isSlope(kinds[ty * tw + tx]))) ty--;
    return skyTile[ty * tw + tx];
  };

  if (due()) yield;

  // ---- exposed-edge runs
  /** @type {SurfaceRun[]} */ const tops = [];
  /** @type {SurfaceRun[]} */ const undersides = [];
  /** @type {SurfaceRun[]} */ const walls = [];
  /** @type {SurfaceRun[]} */ const slopes = [];
  /** @type {SurfaceRun[]} */ const ladders = [];

  for (let ty = 0; ty < th; ty++) {
    /** @type {SurfaceRun | null} */ let top = null;
    /** @type {SurfaceRun | null} */ let und = null;
    for (let tx = 0; tx <= tw; tx++) {
      const k = tx < tw ? kinds[ty * tw + tx] : -1, m = tx < tw ? M(tx, ty) : -1;
      const ka = K(tx, ty - 1);
      const isTop = tx < tw && (isSolidKind(k) || k === TILE.ONEWAY) && !isSolidKind(ka) && !isSlope(ka);
      if (top && (!isTop || top.mat !== m || top.kind !== k)) { top.sky /= top.len / T; tops.push(top); top = null; }
      if (isTop) {
        if (!top) top = { tx, ty, x: tx * T, y: ty * T, len: 0, mat: m, kind: k, sky: 0 };
        top.len += T; top.sky += skyOfTile(tx, ty - 1);
      }
      const isUnd = tx < tw && (isSolidKind(k) || isSlope(k)) && !sol(tx, ty + 1);
      if (und && (!isUnd || und.mat !== m)) { undersides.push(und); und = null; }
      if (isUnd) {
        if (!und) und = { tx, ty, x: tx * T, y: (ty + 1) * T, len: 0, mat: m, kind: k };
        und.len += T;
      }
    }
    if ((ty & 31) === 31 && due()) yield;
  }
  if (due()) yield;
  for (let tx = 0; tx < tw; tx++) {
    if ((tx & 31) === 31 && due()) yield;
    for (const side of [-1, 1]) {
      /** @type {SurfaceRun | null} */ let run = null;
      for (let ty = 0; ty <= th; ty++) {
        const k = ty < th ? kinds[ty * tw + tx] : -1, m = ty < th ? M(tx, ty) : -1;
        const kn = K(tx + side, ty);
        const covered = isSolidKind(kn) || (side < 0 ? kn === TILE.SLOPE_R : kn === TILE.SLOPE_L);
        const isWall = ty < th && isSolidKind(k) && !covered;
        if (run && (!isWall || run.mat !== m)) { walls.push(run); run = null; }
        if (isWall) {
          if (!run) run = { tx, ty, x: side < 0 ? tx * T : (tx + 1) * T, y: ty * T, len: 0, mat: m, kind: k, side };
          run.len += T;
        }
      }
    }
    /** @type {SurfaceRun | null} */ let lad = null;
    for (let ty = 0; ty <= th; ty++) {
      const isLad = ty < th && kinds[ty * tw + tx] === TILE.LADDER;
      if (lad && !isLad) { ladders.push(lad); lad = null; }
      if (isLad) {
        if (!lad) lad = { tx, ty, x: tx * T, y: ty * T, len: 0, mat: mats[ty * tw + tx], kind: TILE.LADDER };
        lad.len += T;
      }
    }
  }
  if (due()) yield;
  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      const k = kinds[ty * tw + tx];
      if (!isSlope(k)) continue;
      const dir = k === TILE.SLOPE_R ? 1 : -1, m = M(tx, ty);
      // start at the LOW end: the diagonal neighbour below it is not part of the same slope
      const lx = tx - dir, ly = ty + 1;
      if (lx >= 0 && lx < tw && ly < th && kinds[ly * tw + lx] === k && M(lx, ly) === m) continue;
      let n = 0, sky = 0;
      while (true) {
        const xx = tx + dir * n, yy = ty - n;
        if (xx < 0 || xx >= tw || yy < 0 || kinds[yy * tw + xx] !== k || M(xx, yy) !== m) break;
        sky += skyOfTile(xx, yy - 1); n++;
      }
      slopes.push({ tx, ty, x: dir > 0 ? tx * T : (tx + 1) * T, y: (ty + 1) * T, len: n * T, mat: m, kind: k, dir, sky: sky / n });
    }
  }

  // ---- corners of the solid outline
  /** @type {Surface['corners']} */ const corners = [];
  if (due()) yield;
  for (let vy = 1; vy < th; vy++) {
    for (let vx = 1; vx < tw; vx++) {
      const a = sol(vx - 1, vy - 1), b = sol(vx, vy - 1), c = sol(vx - 1, vy), e = sol(vx, vy);
      const n = (a ? 1 : 0) + (b ? 1 : 0) + (c ? 1 : 0) + (e ? 1 : 0);
      if (n !== 1 && n !== 3) continue;
      const convex = n === 1;
      // the odd cell out: the single solid one (convex) or the single empty one (concave)
      const ox = (convex ? (a || c) : (!a || !c)) ? -1 : 1;
      const oy = (convex ? (a || b) : (!a || !b)) ? -1 : 1;
      const sx = convex ? -ox : ox, sy = convex ? -oy : oy;
      const mx = convex ? vx + (ox < 0 ? -1 : 0) : vx + (ox < 0 ? 0 : -1);
      const my = convex ? vy + (oy < 0 ? -1 : 0) : vy + (oy < 0 ? 0 : -1);
      corners.push({ x: vx * T, y: vy * T, convex, sx, sy, mat: M(mx, my) });
    }
  }

  return {
    w: W, h: H, tw, th, solid, back, backTile, dist, distOut, up, dn, lf, rt, skyTile, roofTile,
    roofed: (/** @type {number} */ x, /** @type {number} */ y) => { const tx = x >> 3, ty = y >> 3; return tx < 0 || ty < 0 || tx >= tw || ty >= th ? 0 : roofTile[ty * tw + tx] / 3; },
    tops, undersides, walls, slopes, ladders, corners,
    sky: (/** @type {number} */ x, /** @type {number} */ y) => skyOfTile(x >> 3, y >> 3),
    solidAt: (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= W || y >= H ? 255 : solid[y * W + x]),
    distAt: (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= W || y >= H ? 255 : dist[y * W + x]),
  };
}

/**
 * SURFACE FIELDS FROM A PIXEL MASK — for organic masses with no tile grid: a painted rock, a hill on a background
 * layer, a trunk, a hull, a cloud bank. Same fields as buildSurface (solid, dist, distOut, up / dn / lf / rt, sky,
 * roofed, run lists), so every edge brush of paint/surface.js (erodeEdge, edgeStep, depthFalloff, reliefZ,
 * reliefNormals) works on any shape you painted, at any layer's own size.
 *
 *   const P = new Plate(L.w, L.h); ridgeline(P, { … });              // or any mask you painted
 *   const S = maskSurface(P.d, P.w, P.h);                           // tone index > 0 = solid (the index is the material)
 *   … erodeEdge(S, i, x, y, seed) … reliefNormals(L, S, { … })
 *   const S2 = maskSurface(layerMask(pb), pb.w, pb.h);              // the filled px of a PixelBuf
 *
 * Differences from a grid surface: sky exposure is traced on cells of `cell` px (default 4) instead of 8 px tiles
 * (S.tw / S.th count cells; pass `cell` as the tile of skySmooth); tops / undersides are row runs of surface px and
 * walls are column runs (organic outlines give many short runs — fine for scatterRuns); there are no slopes, ladders,
 * back structures or corners (cornerChips finds nothing: an organic outline needs no chips).
 * `edgeSolid` (default false): what lies outside the buffer is AIR, so a mass touching the border gets an edge there;
 * true = deep solid (a mass that continues past the layer: the bottom of a ridge, the side of a wall).
 * Pass an object to choose per side: { top, bottom, left, right } (missing sides = air).
 * @param {ArrayLike<number>} mask per px: 0 = air, > 0 = material id (≤ 255)
 * @param {number} w @param {number} h
 * @param {{ cell?: number, edgeSolid?: boolean | { top?: boolean, bottom?: boolean, left?: boolean, right?: boolean } }} [o]
 * @returns {Surface}
 */
export function maskSurface(mask, w, h, o = {}) {
  const W = w | 0, H = h | 0, N = W * H;
  if (mask.length < N) throw new Error(`maskSurface: mask has ${mask.length} px, needs ${N}`);
  const es = o.edgeSolid ?? false;
  /** @type {EdgeSides} */
  const side = typeof es === 'object' ? { top: !!es.top, bottom: !!es.bottom, left: !!es.left, right: !!es.right } : { top: es, bottom: es, left: es, right: es };
  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const v = mask[i]; solid[i] = v ? (v >= 255 ? 255 : v < 1 ? 1 : v | 0) : 0; }
  const it = pixelFieldSteps(solid, W, H, NEVER, side);
  let r = it.next();
  while (!r.done) r = it.next();
  const { up, dn, lf, rt, dist, distOut } = /** @type {{ up: Uint8Array, dn: Uint8Array, lf: Uint8Array, rt: Uint8Array, dist: Uint8Array, distOut: Uint8Array }} */ (r.value);

  // ---- sky exposure on cells: three rays up (straight, leaning 1:2 either way), reach ≈ 144 px like the grid's
  const C = Math.max(1, (o.cell ?? 4) | 0), tw = Math.ceil(W / C), th = Math.ceil(H / C);
  const cellSolid = new Uint8Array(tw * th);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const cx = Math.min(W - 1, tx * C + (C >> 1)), cy = Math.min(H - 1, ty * C + (C >> 1));
    cellSolid[ty * tw + tx] = solid[cy * W + cx] ? 1 : 0;
  }
  const REACH = Math.max(4, Math.round(144 / C));
  const skyTile = new Float32Array(tw * th), roofTile = new Uint8Array(tw * th);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    let sum = 0, roof = 0;
    for (let rr = -1; rr <= 1; rr++) {
      let open = 1;
      for (let t = 1; ; t++) {
        const yy = ty - t;
        if (yy < 0) { if (side.top) { roof++; if (t <= REACH) open = (t - 1) / REACH; } break; }
        const xx = tx + Math.round(rr * t * 0.5);
        if (xx < 0 || xx >= tw) { if ((xx < 0 && side.left) || (xx >= tw && side.right)) { roof++; if (t <= REACH) open = (t - 1) / REACH; } break; }
        if (cellSolid[yy * tw + xx]) { roof++; if (t <= REACH) open = (t - 1) / REACH; break; }
      }
      sum += open;
    }
    skyTile[ty * tw + tx] = sum / 3; roofTile[ty * tw + tx] = roof;
  }
  const skyOfCell = (/** @type {number} */ tx, /** @type {number} */ ty) => {
    tx = tx < 0 ? 0 : tx >= tw ? tw - 1 : tx; ty = ty < 0 ? 0 : ty >= th ? th - 1 : ty;
    while (ty > 0 && cellSolid[ty * tw + tx]) ty--;
    return skyTile[ty * tw + tx];
  };

  // ---- runs: tops / undersides along rows, walls along columns (material = mask value)
  /** @type {SurfaceRun[]} */ const tops = [], undersides = [], walls = [];
  for (let y = 0; y < H; y++) {
    /** @type {SurfaceRun | null} */ let top = null;
    /** @type {SurfaceRun | null} */ let und = null;
    let skySum = 0;
    for (let x = 0; x <= W; x++) {
      const i = y * W + x, m = x < W ? solid[i] : 0;
      const isTop = x < W && m !== 0 && up[i] === 1, isUnd = x < W && m !== 0 && dn[i] === 1;
      if (top && (!isTop || top.mat !== m)) { top.sky = skySum / top.len; tops.push(top); top = null; }
      if (isTop) {
        if (!top) { top = { tx: x >> 3, ty: y >> 3, x, y, len: 0, mat: m, kind: TILE.SOLID, sky: 0 }; skySum = 0; }
        top.len++; skySum += skyOfCell((x / C) | 0, (Math.max(0, y - 1) / C) | 0);
      }
      if (und && (!isUnd || und.mat !== m)) { undersides.push(und); und = null; }
      if (isUnd) {
        if (!und) und = { tx: x >> 3, ty: y >> 3, x, y: y + 1, len: 0, mat: m, kind: TILE.SOLID };
        und.len++;
      }
    }
  }
  for (const sd of [-1, 1]) {
    const face = sd < 0 ? lf : rt;
    for (let x = 0; x < W; x++) {
      /** @type {SurfaceRun | null} */ let run = null;
      for (let y = 0; y <= H; y++) {
        const i = y * W + x, m = y < H ? solid[i] : 0;
        const isWall = y < H && m !== 0 && face[i] === 1;
        if (run && (!isWall || run.mat !== m)) { walls.push(run); run = null; }
        if (isWall) {
          if (!run) run = { tx: x >> 3, ty: y >> 3, x: sd < 0 ? x : x + 1, y, len: 0, mat: m, kind: TILE.SOLID, side: sd };
          run.len++;
        }
      }
    }
  }

  return {
    w: W, h: H, tw, th, solid, back: new Uint8Array(N), backTile: new Uint8Array(tw * th), dist, distOut, up, dn, lf, rt,
    skyTile, roofTile,
    roofed: (/** @type {number} */ x, /** @type {number} */ y) => { const tx = (x / C) | 0, ty = (y / C) | 0; return x < 0 || y < 0 || tx >= tw || ty >= th ? 0 : roofTile[ty * tw + tx] / 3; },
    tops, undersides, walls, slopes: [], ladders: [], corners: [],
    sky: (/** @type {number} */ x, /** @type {number} */ y) => skyOfCell((x / C) | 0, (y / C) | 0),
    solidAt: (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : solid[y * W + x]),
    distAt: (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : dist[y * W + x]),
  };
}

/**
 * A mask of the filled px of a PixelBuf (for maskSurface): 1 where filled, 0 where empty; with `zMin` / `zMax` (z, not
 * bytes) only px in that depth range; `colors` only px of those albedo colours (a material picked by its ramp).
 * @param {PixelBuf} pb @param {{ zMin?: number, zMax?: number, colors?: ArrayLike<number>, value?: number }} [o]
 *   value = what to write for a masked px (default 1)
 * @returns {Uint8Array}
 */
export function layerMask(pb, o = {}) {
  const N = pb.w * pb.h, out = new Uint8Array(N), u = pb.aux, a = pb.albedo, v = o.value ?? 1;
  const z0 = o.zMin === undefined ? 1 : zByte(o.zMin), z1 = o.zMax === undefined ? 255 : zByte(o.zMax);
  const cs = o.colors ? new Set(Array.from(o.colors)) : null;
  for (let p = 0, i = 0; p < N; p++, i += 4) {
    const z = u[i];
    if (z === 0 || z < z0 || z > z1) continue;
    if (cs && !cs.has((a[i] << 16) | (a[i + 1] << 8) | a[i + 2])) continue;
    out[p] = v;
  }
  return out;
}

// ================================================================================================
// Finishing passes (exported: use them on your own buffers too)
// ================================================================================================

/**
 * Despeckle (lint pass): a px whose four neighbours are all filled and none shares its colour is an
 * orphan → it takes the most common neighbour colour. Deliberately narrow so it removes noise, not drawing:
 *   - only px inside `solid` (a mask; null = everywhere), with a z byte in [zMin, zMax], non-emissive,
 *     not flagged in `keep` (declared sparkle: rivets, glints, stipple);
 *   - only px lying in a co-planar patch (≥ 3 of 4 neighbours at the same depth) — a strand or
 *     rivet standing proud of the surface is a feature, not speckle;
 *   - a px with the same colour on two opposite diagonals is part of a 45° line and stays.
 * @param {PixelBuf} pb @param {Uint8Array | null} solid @param {Uint8Array | null} keep
 * @param {number} [zMin] lowest z byte touched (default 1) @param {number} [zMax] highest (default 255)
 * @param {number} [yFrom] first row (default 1) @param {number} [yTo] one past the last row —
 *   bands processed top to bottom give exactly the result of one full pass
 * @returns {{ orphans: number, tested: number }}
 */
export function despeckle(pb, solid, keep, zMin = 1, zMax = 255, yFrom = 1, yTo = pb.h - 1) {
  const W = pb.w, H = pb.h, a = pb.albedo, u = pb.aux, W4 = W * 4;
  let orphans = 0, tested = 0;
  if (yFrom < 1) yFrom = 1;
  if (yTo > H - 1) yTo = H - 1;
  for (let y = yFrom; y < yTo; y++) {
    for (let x = 1, p = y * W + 1; x < W - 1; x++, p++) {
      if ((solid && !solid[p]) || (keep && keep[p])) continue;
      const i = p * 4, z = u[i];
      if (z === 0 || z < zMin || z > zMax || u[i + 1] !== 0) continue;
      const l = i - 4, r = i + 4, t = i - W4, b = i + W4;
      if (u[l] === 0 || u[r] === 0 || u[t] === 0 || u[b] === 0) continue;
      if ((u[l] === z ? 1 : 0) + (u[r] === z ? 1 : 0) + (u[t] === z ? 1 : 0) + (u[b] === z ? 1 : 0) < 3) continue;
      tested++;
      const c = (a[i] << 16) | (a[i + 1] << 8) | a[i + 2];
      const cl = (a[l] << 16) | (a[l + 1] << 8) | a[l + 2];
      if (cl === c) continue;
      const cr = (a[r] << 16) | (a[r + 1] << 8) | a[r + 2];
      if (cr === c) continue;
      const ct = (a[t] << 16) | (a[t + 1] << 8) | a[t + 2];
      if (ct === c) continue;
      const cb = (a[b] << 16) | (a[b + 1] << 8) | a[b + 2];
      if (cb === c) continue;
      // part of a 45° line?
      const nw = t - 4, ne = t + 4, sw = b - 4, se = b + 4;
      if (((a[nw] << 16) | (a[nw + 1] << 8) | a[nw + 2]) === c && ((a[se] << 16) | (a[se + 1] << 8) | a[se + 2]) === c) continue;
      if (((a[ne] << 16) | (a[ne + 1] << 8) | a[ne + 2]) === c && ((a[sw] << 16) | (a[sw + 1] << 8) | a[sw + 2]) === c) continue;
      orphans++;
      // mode of the four neighbours (ties: prefer the horizontal pair, which keeps strata intact)
      let m = cl;
      if (cl === cr || cl === ct || cl === cb) m = cl;
      else if (cr === ct || cr === cb) m = cr;
      else if (ct === cb) m = ct;
      a[i] = (m >> 16) & 255; a[i + 1] = (m >> 8) & 255; a[i + 2] = m & 255;
    }
  }
  return { orphans, tested };
}

/** Join pass: shortest 1 px wide vertical mark that stays (shorter ones are joined to what is beside them). */
const JOIN_VMIN = 4;
/** Join pass: a donor must lie within this many depth bytes (cap, body and recess of one plane; never wall ↔ terrain). */
const JOIN_ZGAP = 12;
/** Join pass: rows per band between two `due()` checks. */
const JOIN_BAND = 32;

/**
 * JOIN PASS ("clumps and strokes of 2–3 px, no isolated pixels, dabs that join"). Run it on what the
 * surface painters wrote, BEFORE props and dressing.
 *
 * Why: a mark that is 1 px wide does not survive the light. The palette snap cuts every tone into bands
 * along the light gradient; a px whose only equal neighbours lie ACROSS the gradient ends up alone in the
 * final frame (measured: 93 % of the px that are alone in the albedo, 26 % of the px of a 1×2 mark, 23 % of
 * a 1×3 mark, against 2 % inside a broad tone). So:
 *   lone px          no equal 4-neighbour, and not a link of a 45° line (equal on two opposite diagonals)
 *   short sliver     no equal neighbour left or right, and its vertical run is under JOIN_VMIN px
 * take the colour, depth and normal of the neighbour most of its neighbours agree with (left / right
 * before above / below). SHAPES NEVER CHANGE: only filled px are touched, the occluder bit stays, the
 * donor must be on the same plane (JOIN_ZGAP), so a silhouette, a strand in the air or a tooth hanging
 * over a back wall keeps its outline. Long strands, rails, mortar lines, 2 px dashes and anything of
 * 2×2 px and more pass untouched; emissive px and px flagged in `keep` (ctx.keep) are never touched or copied.
 * In place, top to bottom: bands processed in order give exactly the result of one full pass.
 * @param {PixelBuf} pb @param {Uint8Array | null} keep
 * @param {number} [yFrom] first row (default 1) @param {number} [yTo] one past the last row
 * @returns {number} px joined
 */
export function joinDabs(pb, keep, yFrom = 1, yTo = pb.h - 1) {
  const W = pb.w, H = pb.h, a = pb.albedo, u = pb.aux, W4 = W * 4;
  let joined = 0;
  if (yFrom < 1) yFrom = 1;
  if (yTo > H - 1) yTo = H - 1;
  for (let y = yFrom; y < yTo; y++) {
    for (let x = 1, p = y * W + 1; x < W - 1; x++, p++) {
      const i = p * 4, z = u[i];
      if (z === 0 || u[i + 1] !== 0 || (keep && keep[p])) continue;
      const c0 = a[i], c1 = a[i + 1], c2 = a[i + 2];
      const l = i - 4, r = i + 4, t = i - W4, b = i + W4;
      if ((u[l] !== 0 && a[l] === c0 && a[l + 1] === c1 && a[l + 2] === c2) || (u[r] !== 0 && a[r] === c0 && a[r + 1] === c1 && a[r + 2] === c2)) continue;
      const et = u[t] !== 0 && a[t] === c0 && a[t + 1] === c1 && a[t + 2] === c2;
      const eb = u[b] !== 0 && a[b] === c0 && a[b + 1] === c1 && a[b + 2] === c2;
      if (et || eb) {
        // 1 px wide vertical mark: long ones stay
        let n = 1;
        if (et) for (let j = t, yy = y - 1; n < JOIN_VMIN && yy >= 0 && u[j] !== 0 && a[j] === c0 && a[j + 1] === c1 && a[j + 2] === c2; j -= W4, yy--) n++;
        if (eb) for (let j = b, yy = y + 1; n < JOIN_VMIN && yy < H && u[j] !== 0 && a[j] === c0 && a[j + 1] === c1 && a[j + 2] === c2; j += W4, yy++) n++;
        if (n >= JOIN_VMIN) continue;
      } else {
        // lone px: a link of a 45° line stays
        const nw = t - 4, ne = t + 4, sw = b - 4, se = b + 4;
        if (u[nw] !== 0 && u[se] !== 0 && a[nw] === c0 && a[nw + 1] === c1 && a[nw + 2] === c2 && a[se] === c0 && a[se + 1] === c1 && a[se + 2] === c2) continue;
        if (u[ne] !== 0 && u[sw] !== 0 && a[ne] === c0 && a[ne + 1] === c1 && a[ne + 2] === c2 && a[sw] === c0 && a[sw + 1] === c1 && a[sw + 2] === c2) continue;
      }
      // donors: filled, non-emissive, same plane, another colour (an equal one above / below is not a donor)
      const okL = u[l] !== 0 && u[l + 1] === 0 && (u[l] > z ? u[l] - z : z - u[l]) <= JOIN_ZGAP;
      const okR = u[r] !== 0 && u[r + 1] === 0 && (u[r] > z ? u[r] - z : z - u[r]) <= JOIN_ZGAP;
      const okT = !et && u[t] !== 0 && u[t + 1] === 0 && (u[t] > z ? u[t] - z : z - u[t]) <= JOIN_ZGAP;
      const okB = !eb && u[b] !== 0 && u[b + 1] === 0 && (u[b] > z ? u[b] - z : z - u[b]) <= JOIN_ZGAP;
      const kl = okL ? (a[l] << 16) | (a[l + 1] << 8) | a[l + 2] : -1, kr = okR ? (a[r] << 16) | (a[r + 1] << 8) | a[r + 2] : -2;
      const kt = okT ? (a[t] << 16) | (a[t + 1] << 8) | a[t + 2] : -3, kb = okB ? (a[b] << 16) | (a[b + 1] << 8) | a[b + 2] : -4;
      let d = -1;
      if (okL && (kl === kr || kl === kt || kl === kb)) d = l;
      else if (okR && (kr === kt || kr === kb)) d = r;
      else if (okT && kt === kb) d = t;
      else if (okL && okR) d = ((x ^ y) & 1) ? l : r;              // no majority: alternate, so marks do not drift one way
      else d = okL ? l : okR ? r : okT ? t : okB ? b : -1;
      if (d < 0) continue;
      a[i] = a[d]; a[i + 1] = a[d + 1]; a[i + 2] = a[d + 2];
      u[i] = u[d]; u[i + 2] = u[d + 2]; u[i + 3] = u[d + 3];
      joined++;
    }
  }
  return joined;
}

/**
 * Bevel normals for silhouette / depth-step pixels of a buffer, like PixelBuf.computeNormals but
 * (a) out-of-buffer counts as filled, so buffer borders stay flat, and (b) interior pixels are
 * rejected with 8 probes before the full kernel runs, and keep whatever normal their painter
 * wrote. Normals point toward nearby empty (or clearly farther) pixels.
 * Thin marks (a run of ≤ 2 px across, in either axis) keep their painter's normal unless `thinFlat` is false.
 * @param {PixelBuf} pb @param {number} [radius] @param {number} [depthGap]
 * @param {number} [yFrom] first row @param {number} [yTo] one past the last row @param {boolean} [thinFlat]
 * @returns {number} pixels that received a bevel normal
 */
export function bevelNormals(pb, radius = 2, depthGap = 10, yFrom = 0, yTo = pb.h, thinFlat = true) {
  const W = pb.w, H = pb.h, u = pb.aux, W4 = W * 4;
  let count = 0;
  if (yFrom < 0) yFrom = 0;
  if (yTo > H) yTo = H;
  for (let y = yFrom; y < yTo; y++) {
    const yIn = y >= radius && y < H - radius;
    for (let x = 0, k = y * W4; x < W; x++, k += 4) {
      const z = u[k];
      if (z === 0) continue;
      const zg = z + depthGap;
      if (yIn && x >= radius && x < W - radius) {
        // fast reject: the eight axis probes at 1 and `radius` px are all filled and not farther
        let n = u[k - 4]; if (n !== 0 && n <= zg) {
          n = u[k + 4]; if (n !== 0 && n <= zg) {
            n = u[k - W4]; if (n !== 0 && n <= zg) {
              n = u[k + W4]; if (n !== 0 && n <= zg) {
                n = u[k - radius * 4]; if (n !== 0 && n <= zg) {
                  n = u[k + radius * 4]; if (n !== 0 && n <= zg) {
                    n = u[k - radius * W4]; if (n !== 0 && n <= zg) {
                      n = u[k + radius * W4]; if (n !== 0 && n <= zg) {
                        n = u[k - W4 - 4]; if (n !== 0 && n <= zg) {
                          n = u[k - W4 + 4]; if (n !== 0 && n <= zg) {
                            n = u[k + W4 - 4]; if (n !== 0 && n <= zg) {
                              n = u[k + W4 + 4]; if (n !== 0 && n <= zg) continue;
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (thinFlat && yIn && x >= radius && x < W - radius) {
        // THIN MARKS STAY FLAT: a rung, rail, strand, tooth or blade that is 1–2 px thick has no room for a
        // lit and a shaded side — a bevel gives its two rows opposite normals, the light splits them and the
        // palette cuts each row into lone px (measured: a fifth of all ladder px). Such a px
        // keeps the normal its painter wrote, so the whole mark takes ONE tone from the light.
        let n = u[k - 4], run = 1;
        if (n !== 0 && n <= zg) { run++; n = u[k - 8]; if (n !== 0 && n <= zg) run++; }
        n = u[k + 4];
        if (n !== 0 && n <= zg) { run++; n = u[k + 8]; if (n !== 0 && n <= zg) run++; }
        if (run <= 2) continue;
        n = u[k - W4]; run = 1;
        if (n !== 0 && n <= zg) { run++; n = u[k - 2 * W4]; if (n !== 0 && n <= zg) run++; }
        n = u[k + W4];
        if (n !== 0 && n <= zg) { run++; n = u[k + 2 * W4]; if (n !== 0 && n <= zg) run++; }
        if (run <= 2) continue;
      }
      let sx = 0, sy = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx === 0 && dy === 0) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= W) continue;
          const nz = u[(yy * W + xx) * 4];
          if (nz === 0 || nz > zg) { const inv = 1 / (dx * dx + dy * dy); sx += dx * inv; sy += dy * inv; }
        }
      }
      const len = Math.sqrt(sx * sx + sy * sy);
      if (len > 1e-4) {
        const s = Math.min(1, len / radius) / len;
        u[k + 2] = Math.round(sx * s * 127 + 128); u[k + 3] = Math.round(sy * s * 127 + 128);
        count++;
      }
    }
  }
  return count;
}

/**
 * NORMAL JOIN. Runs after bevelNormals on a whole layer.
 *
 * Why: the bevel gives every px of a ragged edge its own normal (the kernel sum changes with every
 * tooth), so the light steps on every px and the palette turns each step into a lone px — measured, half a
 * point of isolated pixels came from the bevel alone (2.79 % with it, 2.29 % without). The rim
 * itself is wanted, so it stays; what goes is the px that is shaded ALONE: a px none of whose
 * equal-coloured 4-neighbours (same plane, JOIN_ZGAP) shares its normal takes the normal of one of them
 * (the one two of them agree on; else left / right alternating, then above / below). A tone patch is
 * then lit in strokes of 2 px and more, like a hand-shaded edge. Albedo, depth and outline are untouched.
 * In place, top to bottom, reading the row below unjoined: bands in order give exactly one full pass —
 * call it only when bevelNormals has finished the row below the band.
 * @param {PixelBuf} pb
 * @param {number} [yFrom] first row (default 1) @param {number} [yTo] one past the last row
 * @returns {number} px whose normal was replaced
 */
export function joinNormals(pb, yFrom = 1, yTo = pb.h - 1) {
  const W = pb.w, H = pb.h, a = pb.albedo, u = pb.aux, W4 = W * 4;
  let joined = 0;
  if (yFrom < 1) yFrom = 1;
  if (yTo > H - 1) yTo = H - 1;
  for (let y = yFrom; y < yTo; y++) {
    for (let x = 1, i = (y * W + 1) * 4; x < W - 1; x++, i += 4) {
      const z = u[i];
      if (z === 0) continue;
      const c0 = a[i], c1 = a[i + 1], c2 = a[i + 2], nx = u[i + 2], ny = u[i + 3];
      const l = i - 4, r = i + 4, t = i - W4, b = i + W4;
      // mates: filled, equal colour, same plane
      let zz = u[l];
      const ml = zz !== 0 && a[l] === c0 && a[l + 1] === c1 && a[l + 2] === c2 && (zz > z ? zz - z : z - zz) <= JOIN_ZGAP;
      if (ml && u[l + 2] === nx && u[l + 3] === ny) continue;
      zz = u[r];
      const mr = zz !== 0 && a[r] === c0 && a[r + 1] === c1 && a[r + 2] === c2 && (zz > z ? zz - z : z - zz) <= JOIN_ZGAP;
      if (mr && u[r + 2] === nx && u[r + 3] === ny) continue;
      zz = u[t];
      const mt = zz !== 0 && a[t] === c0 && a[t + 1] === c1 && a[t + 2] === c2 && (zz > z ? zz - z : z - zz) <= JOIN_ZGAP;
      if (mt && u[t + 2] === nx && u[t + 3] === ny) continue;
      zz = u[b];
      const mb = zz !== 0 && a[b] === c0 && a[b + 1] === c1 && a[b + 2] === c2 && (zz > z ? zz - z : z - zz) <= JOIN_ZGAP;
      if (mb && u[b + 2] === nx && u[b + 3] === ny) continue;
      if (!ml && !mr && !mt && !mb) continue;                      // alone in its colour: the join pass's business
      const kl = ml ? (u[l + 2] << 8) | u[l + 3] : -1, kr = mr ? (u[r + 2] << 8) | u[r + 3] : -2;
      const kt = mt ? (u[t + 2] << 8) | u[t + 3] : -3, kb = mb ? (u[b + 2] << 8) | u[b + 3] : -4;
      let d;
      if (ml && (kl === kr || kl === kt || kl === kb)) d = l;
      else if (mr && (kr === kt || kr === kb)) d = r;
      else if (mt && kt === kb) d = t;
      else if (ml && mr) d = ((x ^ y) & 1) ? l : r;
      else d = ml ? l : mr ? r : mt ? t : b;
      u[i + 2] = u[d + 2]; u[i + 3] = u[d + 3];
      joined++;
    }
  }
  return joined;
}

/** Number of filled pixels in a buffer. @param {PixelBuf} pb */
export function filledCount(pb) {
  const u = pb.aux; let n = 0;
  for (let i = 0; i < u.length; i += 4) if (u[i] !== 0) n++;
  return n;
}

/** Number of distinct albedo colours among filled pixels. @param {{ albedo: Uint8Array, aux: Uint8Array }} buf */
export function countColors(buf) {
  const a = buf.albedo, u = buf.aux, seen = new Set();
  for (let i = 0; i < u.length; i += 4) if (u[i] !== 0) seen.add((a[i] << 16) | (a[i + 1] << 8) | a[i + 2]);
  return seen.size;
}

