// @ts-check
// Pose / turnaround sheets and actor boxes.
//
//   SHEET  const S = createPoseSheet({ cols: 4, rows: 2, view: [640, 360], pad: 12, label: 12 });
//          for (let i = 0; i < S.n; i++) { sheetCell(S, i, C); /* pose the SAME rig at a fixed time or turn,
//                                                               draw it at (C.x, C.floor); label at (C.lx, C.ly) */ }
//          A sheet is one scene: the same rig drawn once per cell, each cell with its own fixed time / turn / pose
//          override. Light it evenly with `sheetEnv()` (one directional key and ambient, no point lights, no fog, NO
//          depth shadows: a figure in front of a plain backdrop otherwise drops a soft offset ghost of itself on it)
//          so cells compare by shape, not by where they stand in a light pool.
//          `VIEWS.front` … and `turnaroundView(i, n, out)`: the standard model-sheet views as yaw angles for
//          `begin({ yaw })` / a body plan's `pose.yaw`: n = 4 front, three-quarter, side, back; n = 5 adds the
//          three-quarter back; n = 8 walks all the way round. `turnaround(i, n)` is only a width sweep 1 … 0 … −1:
//          it never shows a back.
//
//   BOXES  actorBox('hero', x, y, w, h, r.time)   in render: where an actor was drawn this frame (world px)
//          actorBoxFrom('hero', fig, rx, ry, r.time)   the same from a figure's drawn box (fig.bounds); the figure's
//                                                 cells are COPIED with the box, so one rig drawn in several cells
//                                                 reports one box per cell, each with the silhouette it had there:
//                                                 name them `<name>:<view>` ('walker:front', 'walker:side', …)
//          actorFigure('hero')                    the figure behind a box reported with actorBoxFrom
//          actorSnapshot('hero')                  that figure as it was when the box was reported (the lit checks read it)
//          actorBoxes()                           every box reported so far: [{ name, x, y, w, h, t }] (scripts read it
//                                                 after a render to crop the moving actor; boxes keep their last value)
//          actorBoxesClear()
//
// Deterministic, allocation-free per frame (a box object is created once per name, then reused).

/**
 * @typedef {Object} PoseSheet
 * @property {number} cols @property {number} rows @property {number} n
 * @property {number} cw @property {number} ch   cell size px
 * @property {number} x0 @property {number} y0  top-left of the first cell
 * @property {number} floor                      floor line inside a cell, px from its top
 * @property {number} label                      label band height px (top of the cell)
 */

/**
 * @param {{ cols: number, rows?: number, view: [number, number], pad?: number, label?: number, floor?: number }} o
 *   view = the frame (internal) size; pad px between cells and around the sheet (default 8); label = px reserved at
 *   the top of each cell for its label (default 10); floor = the floor line as a share of the cell height below the
 *   label (default 0.88)
 * @returns {PoseSheet}
 */
export function createPoseSheet(o) {
  const cols = Math.max(1, o.cols | 0), rows = Math.max(1, (o.rows ?? 1) | 0), pad = o.pad ?? 8, label = o.label ?? 10;
  const cw = Math.floor((o.view[0] - pad * (cols + 1)) / cols), ch = Math.floor((o.view[1] - pad * (rows + 1)) / rows);
  if (cw < 8 || ch < label + 8) throw new Error('createPoseSheet: cells too small for this view');
  return { cols, rows, n: cols * rows, cw, ch, x0: pad, y0: pad, label, floor: Math.round(label + (ch - label) * (o.floor ?? 0.88)) };
}

/**
 * @typedef {Object} SheetCell
 * @property {number} i @property {number} col @property {number} row
 * @property {number} x0 @property {number} y0 @property {number} w @property {number} h   the cell (world px)
 * @property {number} x       centre column (draw the figure's root here)
 * @property {number} floor   floor row (the figure's root y)
 * @property {number} lx @property {number} ly   label position (top-left of the label band)
 */

/** @returns {SheetCell} */
export const createSheetCell = () => ({ i: 0, col: 0, row: 0, x0: 0, y0: 0, w: 0, h: 0, x: 0, floor: 0, lx: 0, ly: 0 });

/**
 * Cell i of the sheet (row-major).
 * @param {PoseSheet} S @param {number} i @param {SheetCell} out
 * @returns {SheetCell}
 */
export function sheetCell(S, i, out) {
  const col = i % S.cols, row = Math.floor(i / S.cols), pad = S.x0;
  out.i = i; out.col = col; out.row = row;
  out.x0 = S.x0 + col * (S.cw + pad); out.y0 = S.y0 + row * (S.ch + pad); out.w = S.cw; out.h = S.ch;
  out.x = Math.round(out.x0 + S.cw / 2); out.floor = out.y0 + S.floor;
  out.lx = out.x0 + 2; out.ly = out.y0 + 2;
  return out;
}

/**
 * The turn width of cell i of an n-cell turnaround: +1 (facing right) through 0 (the front view) to −1 (facing left),
 * evenly spaced in yaw (cos of 0 … π). n = 5 → 1, 0.71, 0, −0.71, −1.
 * @param {number} i @param {number} n
 */
export const turnaround = (i, n) => (n <= 1 ? 1 : Math.round(Math.cos((Math.PI * i) / (n - 1)) * 1e6) / 1e6);

/**
 * An even light for a model sheet, as an environment for `renderer.setEnvironment({ palette, ...sheetEnv() })`:
 * ambient plus one soft directional key, no fog, no point lights, and the sun's depth shadows and cast shadows OFF
 * (shadowStrength 0, cast 0), so a figure leaves no offset ghost on the backdrop.
 * @param {{ key?: [number, number], ambient?: number, intensity?: number, warm?: number }} [o]
 *   key: direction TO the key light in screen space (match the figures' `light`; default [−0.55, −0.83]) ·
 *   ambient 0.3–0.36 (default 0.34) · intensity of the key (default 0.75) · warm: 0 neutral … 1 a warm key over a
 *   cooler ambient (default 0.3)
 */
export function sheetEnv(o = {}) {
  const k = o.key ?? [-0.55, -0.83], l = Math.hypot(k[0], k[1]) || 1, a = o.ambient ?? 0.34, w = o.warm ?? 0.3;
  return {
    sky: { top: [0.02, 0.02, 0.03], bottom: [0.03, 0.03, 0.04] },
    ambient: { near: [a * (1 - 0.06 * w), a * (1 - 0.02 * w), a * (1 + 0.06 * w)], far: [a, a, a] },
    sun: {
      dir: [-k[0] / l, -k[1] / l], color: [1, 1 - 0.05 * w, 1 - 0.12 * w], intensity: o.intensity ?? 0.75,
      cast: { floor: 0, floorFar: 0 }, shadowStrength: 0, cookie: { contrast: 0, speed: 0 },
    },
    gi: { sky: [0.05, 0.05, 0.06], skyBelow: 0.1, emissiveGain: 1 },
    bloom: { threshold: 0.95, intensity: 0.4, radius: 3 },
    frame: [0.02, 0.02, 0.025], litClamp: 0.8,
  };
}

/** The standard views as yaw angles (radians) for `fig.begin({ yaw })` and a body plan's `pose.yaw`. */
export const VIEWS = Object.freeze({
  front: Math.PI / 2, threeQuarter: Math.PI / 4, side: 0, threeQuarterBack: -Math.PI / 4, back: -Math.PI / 2,
  sideLeft: Math.PI, threeQuarterLeft: (3 * Math.PI) / 4, threeQuarterBackLeft: (-3 * Math.PI) / 4,
});

const SETS = /** @type {Record<number, Array<[string, number]>>} */ ({
  1: [['side', 0]],
  2: [['front', Math.PI / 2], ['side', 0]],
  3: [['front', Math.PI / 2], ['side', 0], ['back', -Math.PI / 2]],
  4: [['front', Math.PI / 2], ['3/4', Math.PI / 4], ['side', 0], ['back', -Math.PI / 2]],
  5: [['front', Math.PI / 2], ['3/4', Math.PI / 4], ['side', 0], ['3/4 back', -Math.PI / 4], ['back', -Math.PI / 2]],
  8: [['front', Math.PI / 2], ['3/4', Math.PI / 4], ['side', 0], ['3/4 back', -Math.PI / 4], ['back', -Math.PI / 2],
    ['3/4 back L', (-3 * Math.PI) / 4], ['side L', Math.PI], ['3/4 L', (3 * Math.PI) / 4]],
});

/**
 * Cell i of a standard n-view turnaround (n = 1, 2, 3, 4, 5 or 8; other n step evenly round from the front):
 * out.yaw (radians, for begin({ yaw }) / pose.yaw) and out.label ('front', '3/4', 'side', '3/4 back', 'back', …).
 * @param {number} i @param {number} n @param {{ yaw: number, label: string }} out
 */
export function turnaroundView(i, n, out) {
  const set = SETS[n];
  if (set) { const e = set[((i % n) + n) % n]; out.yaw = e[1]; out.label = e[0]; return out; }
  out.yaw = Math.PI / 2 - (2 * Math.PI * i) / Math.max(1, n); out.label = `${Math.round((out.yaw * 180) / Math.PI)}°`;
  return out;
}

// =====================================================================================================
// actor boxes
// =====================================================================================================

/** @typedef {{ name: string, x: number, y: number, w: number, h: number, t: number }} ActorBox */

/** @type {ActorBox[]} */
const BOXES = [];

/**
 * Report where an actor was drawn this frame (world px). Call in render; scripts read actorBoxes() after a render.
 * @param {string} name @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {number} [t] the frame's time (r.time), so a reader can tell a stale box (default 0)
 * @returns {ActorBox}
 */
export function actorBox(name, x, y, w, h, t = 0) {
  let b = null;
  for (let i = 0; i < BOXES.length; i++) if (BOXES[i].name === name) { b = BOXES[i]; break; }
  if (!b) { b = { name, x: 0, y: 0, w: 0, h: 0, t: 0 }; BOXES.push(b); }
  b.x = x; b.y = y; b.w = w; b.h = h; b.t = t;
  return b;
}

const BB = new Float64Array(4);
/** @type {Map<string, import('./figure.js').Figure>} */
const FIGS = new Map();

/**
 * @typedef {Object} FigureSnapshot   a figure as it was drawn: what the checks of readable.js read (figureMask,
 *   faceMask, partGroups and the view rules take it in place of the figure)
 * @property {import('./figure.js').Figure} fig   the live figure
 * @property {Readonly<Record<string, number>>} part @property {number[]} colors
 * @property {import('./figure.js').Figure['info']} info
 * @property {{ w: number, h: number, ox: number, oy: number, bb: Int32Array, part: Uint8Array, tone: Uint8Array }} G
 * @property {number} front @property {number} turn @property {Uint8Array} squeezed
 * @property {import('./figure.js').RigFacts | null} rig
 */
/** @type {Map<string, FigureSnapshot>} */
const SNAPS = new Map();

/** @param {FigureSnapshot | undefined} sn @param {import('./figure.js').Figure} fig @returns {FigureSnapshot} */
function snapshotOf(sn, fig) {
  const G = fig.G, n = G.w * G.h;
  if (!sn || sn.fig !== fig || sn.G.part.length !== n) {
    sn = { fig, part: fig.part, colors: fig.colors, info: fig.info, front: 0, turn: 1, squeezed: new Uint8Array(fig.squeezed.length), rig: null,
      G: { w: G.w, h: G.h, ox: G.ox, oy: G.oy, bb: new Int32Array(4), part: new Uint8Array(n), tone: new Uint8Array(n) } };
  }
  sn.G.part.set(G.part); sn.G.tone.set(G.tone); sn.G.bb.set(G.bb);
  sn.front = fig.front; sn.turn = fig.turn; sn.squeezed.set(fig.squeezed);
  const rg = fig.rig;
  if (!rg) sn.rig = null;
  else {
    let c = sn.rig;
    if (!c || c.legs !== rg.legs) {
      c = sn.rig = { legs: rg.legs, feet: rg.feet, head: rg.head, face: rg.face, pairs: rg.pairs, v: new Float64Array(rg.v.length),
        eyes: rg.eyes ? { want: rg.eyes.want, on: new Uint8Array(2), x: new Int32Array(2), y: new Int32Array(2), w: rg.eyes.w, h: rg.eyes.h } : null };
    }
    c.v.set(rg.v);
    if (c.eyes && rg.eyes) { c.eyes.on.set(rg.eyes.on); c.eyes.x.set(rg.eyes.x); c.eyes.y.set(rg.eyes.y); c.eyes.want = rg.eyes.want; c.eyes.w = rg.eyes.w; c.eyes.h = rg.eyes.h; }
  }
  return sn;
}

/**
 * Report a figure's drawn box (fig.bounds at the root it was drawn at). The figure's cells are copied with the box
 * (two typed-array copies of the grid, no allocation after the first report of a name), so a check of the lit frame
 * (checkActorsLit in readable.js) reads the exact silhouette this box was drawn with, even when the same rig is
 * built again for another cell before the check runs. One name is one box: a sheet names a box per cell.
 * @param {string} name @param {import('./figure.js').Figure} fig @param {number} x @param {number} y @param {number} [t]
 * @returns {ActorBox}
 */
export function actorBoxFrom(name, fig, x, y, t = 0) {
  fig.bounds(x, y, BB);
  if (FIGS.get(name) !== fig) FIGS.set(name, fig);
  const old = SNAPS.get(name), sn = snapshotOf(old, fig);
  if (sn !== old) SNAPS.set(name, sn);
  return actorBox(name, BB[0], BB[1], BB[2], BB[3], t);
}

/** The figure last reported under `name` by actorBoxFrom (undefined for boxes reported another way). @param {string} name */
export const actorFigure = (name) => FIGS.get(name);

/** The figure as it was when `name` was last reported by actorBoxFrom (undefined otherwise). @param {string} name */
export const actorSnapshot = (name) => SNAPS.get(name);

/** Every box reported so far (the live objects: copy them if you keep them). @returns {ReadonlyArray<ActorBox>} */
export const actorBoxes = () => BOXES;

/** Forget every box. */
export function actorBoxesClear() { BOXES.length = 0; FIGS.clear(); SNAPS.clear(); }
