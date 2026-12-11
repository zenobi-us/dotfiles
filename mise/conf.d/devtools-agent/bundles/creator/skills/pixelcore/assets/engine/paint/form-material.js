// @ts-check
// paint/form-material — MATERIAL: what a surface is made of, independent of its shape and of which way it faces.
//
//   Material = { ramp, body, pattern, wear, vary, emis, occ, light, detail, seed }
//     ramp      YOUR colours dark → light; body = the step the surface sits on (the middle of the ramp by default)
//     pattern   a Pattern: (FRAME, material) → a WHOLE ramp-step offset, evaluated in the surface's own u, v. Because it
//               reads u, v (and du, dv) and never the screen, the same pattern lies face-on, foreshortens on a tilted
//               plane, converges to a horizon and wraps round a cylinder. LEVEL OF DETAIL PER AXIS: where its cells
//               would be under 3 px on screen along ONE axis (cell / du or cell / dv) it drops the joints that cross
//               that axis and keeps the lines that run along it — a coursed wall seen in depth keeps its courses, a
//               boarded floor its board seams — and its tone drift runs along those lines in stretches that are still
//               a few px long; under 3 px both ways, or where the plane's `detail` is low, it keeps only the drift,
//               so far surfaces go calm instead of turning to noise
//     wear      0..1 (or { amount, step, run, cluster }): small ragged marks in whole px, gathered in patches
//     vary      0..1 how much whole cells differ in tone (0.3)
//     emis      emission byte 0..255 · occ: what it casts (0 none · OCC_CAST a form · OCC_COVER a cover · 255 a slab)
//     light     LightProps { receive, gloss, transl, reflect, unlit }: how the light operators treat it (written through
//               the buffer's brush as `mat`; a material without `light` is plain matte)
//     detail    0..1: the plane's own level of detail (a far plane passes its StackPlane.detail)
//
//   patternOf(kind, o)        'courses' · 'boards' · 'panels' · 'tiles' · 'scales' · 'weave' · 'clumps' · 'streaks' ·
//                             'cells' · 'grain' · 'marks' · 'none'      o: { cell, joint, jitter, seed, … }
//   patternSum(a, b, …)       several patterns on one surface
//   wearStep(F, M)            the wear term on its own
//   materialOf(desc, ramps)   from a plan entry
//
// A pattern says WHERE things are; the material's ramp says what colour. No pattern holds a colour, a subject or a size
// that suits one frame: default cells scale with the frame (core/scale.js), a cell you pass is surface px.

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';
import { OCC_CAST, OCC_COVER } from '../gfx/pixelbuf.js';
import { createMasonry, createPlanks, createPanels, patchStep } from './pattern.js';
import { clumpTone, strata, textureStep } from './noise.js';
import { facetCell, FACET } from './cliff.js';

/** @typedef {typeof import('./form-frame.js').FRAME} Frame */
/** @typedef {{ receive?: number, gloss?: number, transl?: number, reflect?: number, unlit?: boolean }} LightProps */
/**
 * @typedef {(F: Frame, M: Material) => number} Pattern   returns a WHOLE ramp-step offset; may fill PAT
 * @typedef {{ ramp: ArrayLike<number>, body?: number, pattern?: Pattern | null,
 *   wear?: number | { amount?: number, step?: number, run?: number, cluster?: number } | null, vary?: number, emis?: number,
 *   occ?: number, light?: LightProps, detail?: number, seed?: number, unit?: any }} Material
 */

/**
 * Extra outputs of a pattern for the px it was just asked about: dz = depth bytes (joints and recesses farther: > 0;
 * lips nearer: < 0) · nx, ny = a tilt IN THE SURFACE'S AXES added to the form's normal (0, 0 = none), carried by the
 * form's projection like the pattern itself · emis = an emission byte (−1 = the material's).
 */
export const PAT = { dz: 0, nx: 0, ny: 0, emis: -1 };

/** the smallest cell, in screen px, at which a pattern still draws its joints */
export const PATTERN_MIN_PX = 3;

/** @param {Frame} F @param {Material} M @param {number} cw @param {number} ch */
const far = (F, M, cw, ch) => cw / F.du < PATTERN_MIN_PX || ch / F.dv < PATTERN_MIN_PX || (M.detail ?? 1) < 0.34;

/**
 * Past the far state: one screen px covers more than a whole cell, so even the drift by cells would change from px
 * to px (speckle along a horizon). There the surface is its body tone alone.
 * @param {Frame} F @param {number} cw @param {number} ch
 */
const calm = (F, cw, ch) => F.du > cw || F.dv > ch;

/**
 * Would the next screen px step OVER the joint at the end of this cell? (l = whole surface px into the cell, p = the
 * sample's own position, d = surface px per screen px, size = the cell.) Where a surface is foreshortened a 1 px joint
 * falls between two samples on some rows; this draws it on the px before, so a joint is never dropped by aliasing.
 * @param {number} l @param {number} p @param {number} d @param {number} size
 */
const skips = (l, p, d, size) => d > 1 && l + (p - Math.floor(p)) + d >= size + 1;

/**
 * The tone drift of a line of cells that are too narrow to draw one by one: cells merged along the line (a power of
 * two of them, so the merged ends nest as the surface recedes) until a stretch is at least two legible cells long on
 * screen, the drift read at the stretch's middle.
 * @param {number} a place along the line, surface px @param {number} c the line's own middle across it
 * @param {number} size a cell along the line @param {number} d surface px per screen px along the line
 * @param {number} seed @param {Material} M @param {boolean} [swap] the line runs along v (drift takes x, y)
 */
function runDrift(a, c, size, d, seed, M, swap) {
  let n = 1;
  while (size * n < 2 * PATTERN_MIN_PX * d && n < 1024) n *= 2;
  const len = size * n, m = (Math.floor(a / len) + 0.5) * len;
  return swap ? drift(c, m, seed, M, 0.4, len) : drift(m, c, seed, M, 2.5, len);
}

/**
 * The unit of each pattern kind, [along u, along v] px as at a 360 px short side: the DEFAULT cell (scaled with the
 * frame), and the proportions a kind keeps when `cell` is one number (its short side).
 */
export const PATTERN_CELLS = Object.freeze({ courses: Object.freeze([18, 8]), boards: Object.freeze([34, 5]), panels: Object.freeze([24, 16]),
  tiles: Object.freeze([12, 12]), scales: Object.freeze([10, 8]), weave: Object.freeze([6, 6]), clumps: Object.freeze([11, 8]),
  streaks: Object.freeze([70, 5]), cells: Object.freeze([17, 28]), grain: Object.freeze([38, 10]) });

/**
 * The size marks of a kind read as when its cell is ONE number `c` (its short side): the geometric mean of the
 * unit's two sides, c × √(long / short). What a check that measures mark size compares a plan's `cell` with.
 * @param {string} kind @param {number} c @returns {number}
 */
export function patternMark(kind, c) {
  const d = /** @type {any} */ (PATTERN_CELLS)[kind];
  return d ? c * Math.sqrt(Math.max(d[0], d[1]) / Math.min(d[0], d[1])) : c;
}

/** @param {any} c @param {number} dw @param {number} dh @returns {[number, number]} */
function cellOf(c, dw, dh) {
  // ONE number is the unit's SHORT side; the kind keeps its own proportions (a board stays long, a course stays wider
  // than it is tall, a streak stays a streak). A square would turn every kind into the same grid of blocks.
  if (typeof c === 'number') { const n = Math.max(2, c), k = n / Math.min(dw, dh); return [Math.max(2, Math.round(dw * k)), Math.max(2, Math.round(dh * k))]; }
  if (c && c.length >= 2) return [Math.max(2, c[0]), Math.max(2, c[1])];
  return [dw, dh];
}

const PS = { up: 0.3, down: 0.1, freq: 0.022, aspect: 2.5 };
const CL = { cell: 8, aspect: 1.4, gap: 0.14, lightY: -1 };
const ST = { fx: 0.014, fy: 0.2, amount: 0.3 };
const FC = { size: /** @type {number[]} */ ([17, 28]), shear: 0.35 };
const TS = { big: 1, bigFreq: 0.016, mid: 1, cell: 7, small: 0.035, course: 10, run: 38, align: /** @type {'rows' | 'cols' | 'facets' | 'none'} */ ('rows'), grain: 1 };
const TS_FAR = { big: 1, bigFreq: 0.016, mid: 0, small: 0, course: 10, run: 38, align: /** @type {'rows' | 'cols' | 'facets' | 'none'} */ ('rows'), grain: 1 };

/**
 * A PATTERN by kind, laid in the surface's own coordinates. Every kind takes `cell` ([along u, along v] surface px, or
 * ONE number = the unit's short side, the kind keeping its own proportions: a board's width, a course's height), `seed`, `step` (the offset of a joint, −1), `relief` (depth bytes a joint sits back, 2; 0 = none) and
 * `vary` through the material.
 *   'courses'  blocks in courses with staggered, jittered joints, some two courses tall   + jitter 0..0.5, tall 0..1
 *   'boards'   long members side by side with butt ends                                  + along 'u' | 'v', jitter
 *   'panels'   a grid of plates with seams; 'tiles' = the same with every other row shifted half a cell   + stagger, bevel
 *   'scales'   rows of overlapping rounded lobes, every other row shifted half a cell, each shading the row under it
 *   'weave'    strands over and under each other
 *   'clumps'   small rounded lumps with creases between, lit from `lightV` (−1 = from the surface's far side)
 *   'streaks'  long thin lenses of another tone                                          + along 'u' | 'v', amount
 *   'cells'    angular cut cells, a share of their borders cracked                       + cracks 0..1, shear
 *   'grain'    material texture at three scales (patches that follow courses, lumps, flecks)   + align, small
 *   'marks'    sparse 2 px flecks only                                                    + amount
 *              (flecks are whole px: on a face seen square on they are counted on the surface; where the form
 *              runs more than 1.5 units of u or v to the px, a pitched or receding plane, they are counted in the
 *              buffer's own px instead, still 2 px wide, and thinned by how far the plane is foreshortened, so
 *              the ground thins toward its horizon and is never left one tone; none where the plane's `detail`
 *              falls under 0.67)
 *   'none'     nothing
 * @param {string} kind
 * @param {{ cell?: number | ArrayLike<number>, joint?: number, jitter?: number, seed?: number, step?: number, relief?: number,
 *   tall?: number, along?: 'u' | 'v', stagger?: number, bevel?: number, nails?: boolean, gap?: number, lightV?: number,
 *   amount?: number, cracks?: number, shear?: number, align?: 'rows' | 'cols' | 'facets' | 'none', small?: number, unit?: any }} [o]
 * @returns {Pattern}
 */
export function patternOf(kind, o = {}) {
  const S = scaleOf(o.unit), seed = o.seed ?? 0, jstep = o.step ?? -1, relief = o.relief ?? 2, joint = Math.max(1, o.joint ?? 1);
  const alongV = o.along === 'v';
  switch (kind) {
    case 'none': return NONE;
    case 'courses': {
      const [cw, ch] = cellOf(o.cell, S.px(PATTERN_CELLS.courses[0]), S.px(PATTERN_CELLS.courses[1])), h = Math.round(ch);
      const MO = { courses: h >= 6 ? [h, h - 1, h + 1] : [h], joint: cw, jitter: (o.jitter ?? 0.28) * cw, tall: h >= 4 ? o.tall ?? 0.2 : 0, mortar: joint, seed };
      const P = createMasonry(MO);
      // the same courses with blocks 2, 4, 8 times as long and none two courses tall (built when first needed), and
      // as plain rows: what the wall is drawn with where it is squeezed along its courses
      /** @type {any[]} */ const LONG = [];
      const longer = (/** @type {number} */ n) => LONG[n] || (LONG[n] = createMasonry({ ...MO, joint: cw * n, jitter: MO.jitter * n, tall: 0 }));
      return (F, M) => {
        // A BLOCK SQUEEZED NARROWER THAN ITS COURSE IS TALL (a wall seen in depth, the limb of a drum) reads as a
        // patchwork of slivers, not as courses. There the blocks are merged along the course until one is drawn at
        // least as wide as tall; past eight to one only the bed joints stay, as unbroken lines, and the tone runs
        // along each course. The courses themselves never change.
        const pw = cw / F.du, ph = ch / F.dv, need = ph > PATTERN_MIN_PX ? ph : PATTERN_MIN_PX;
        if (pw < need && ph >= PATTERN_MIN_PX && (M.detail ?? 1) >= 0.34) {
          let n = 2;
          while (n < 8 && pw * n < need) n *= 2;
          const r = longer(pw * n < need ? 1024 : n).at(Math.floor(F.u), Math.floor(F.v));
          if (pw * n < need) {
            if (r.ly < joint || skips(r.ly, F.v, F.dv, r.h)) { PAT.dz = relief; return jstep; }
            return runDrift(F.u, r.cy, cw, F.du, seed, M);
          }
          if (r.joint || skips(r.lx, F.u, F.du, r.w) || skips(r.ly, F.v, F.dv, r.h)) { PAT.dz = relief; return jstep; }
          return drift(r.cx, r.cy, seed, M, 2.5, cw * n);
        }
        const c = P.at(Math.floor(F.u), Math.floor(F.v)), d = drift(c.cx, c.cy, seed, M, 2.5, cw);
        if (far(F, M, cw, ch)) return calm(F, cw, ch) ? 0 : d;
        if (c.joint || skips(c.lx, F.u, F.du, c.w) || skips(c.ly, F.v, F.dv, c.h)) { PAT.dz = relief; return jstep; }
        return d;
      };
    }
    case 'boards': {
      const [cl, cb] = cellOf(o.cell, S.px(PATTERN_CELLS.boards[0]), S.px(PATTERN_CELLS.boards[1]));
      const P = createPlanks({ width: Math.round(cb), length: cl, jitter: o.jitter ?? 0.45, gap: joint, nails: !!o.nails, seed });
      return (F, M) => {
        const a = alongV ? F.v : F.u, b = alongV ? F.u : F.v, da = alongV ? F.dv : F.du, db = alongV ? F.du : F.dv;
        const c = P.at(Math.floor(a), Math.floor(b)), d = drift(alongV ? c.cy : c.cx, alongV ? c.cx : c.cy, seed, M, alongV ? 0.4 : 2.5, cl);
        // butt ends too close to draw, the members still legible: the seams between them stay, the tone runs along each
        if (cl / da < PATTERN_MIN_PX && cb / db >= PATTERN_MIN_PX && (M.detail ?? 1) >= 0.34) {
          if ((joint > 0 && c.ly < joint) || skips(c.ly, b, db, c.h)) { PAT.dz = relief; return jstep; }
          return runDrift(a, c.cy, cl, da, seed, M, alongV);
        }
        if (cl / da < PATTERN_MIN_PX || cb / db < PATTERN_MIN_PX || (M.detail ?? 1) < 0.34) return da > cl || db > cb ? 0 : d;
        if (c.joint || skips(c.lx, a, da, c.w) || skips(c.ly, b, db, c.h)) { PAT.dz = relief; return jstep; }
        if (c.nail) return -1;
        return d;
      };
    }
    case 'tiles':
    case 'panels': {
      const [cw, ch] = cellOf(o.cell, S.px(PATTERN_CELLS[kind][0]), S.px(PATTERN_CELLS[kind][1]));
      const stag = o.stagger ?? (kind === 'tiles' ? 0.5 : 0);
      const P = createPanels({ w: Math.round(cw), h: Math.round(ch), offset: stag, jitter: o.jitter ?? 0, seam: joint, bevel: o.bevel ?? 0, seed });
      return (F, M) => {
        const c = P.at(Math.floor(F.u), Math.floor(F.v)), d = drift(c.cx, c.cy, seed, M, 1.6, cw);
        if ((M.detail ?? 1) >= 0.34) {
          const fu = cw / F.du < PATTERN_MIN_PX, fv = ch / F.dv < PATTERN_MIN_PX;
          // one axis too fine: the seams that run along it stay (rows always; columns only where they line up)
          if (fu && !fv) {
            if (c.ly < joint || skips(c.ly, F.v, F.dv, c.h)) { PAT.dz = relief; return jstep; }
            return runDrift(F.u, c.cy, cw, F.du, seed, M);
          }
          if (fv && !fu && stag === 0 && !(o.jitter > 0)) {
            if (c.lx < joint || skips(c.lx, F.u, F.du, c.w)) { PAT.dz = relief; return jstep; }
            return runDrift(F.v, c.cx, ch, F.dv, seed, M, true);
          }
        }
        if (far(F, M, cw, ch)) return calm(F, cw, ch) ? 0 : d;
        if (c.joint || skips(c.lx, F.u, F.du, c.w) || skips(c.ly, F.v, F.dv, c.h)) { PAT.dz = relief; return jstep; }
        return d + c.edge;
      };
    }
    case 'scales': {
      const [cw, ch] = cellOf(o.cell, S.px(PATTERN_CELLS.scales[0]), S.px(PATTERN_CELLS.scales[1]));
      return (F, M) => {
        const row = Math.floor(F.v / ch), off = row & 1 ? cw / 2 : 0, i = Math.floor((F.u - off) / cw);
        const d = drift((i + 0.5) * cw + off, (row + 0.5) * ch, seed, M, 1.6, cw);
        // lobes too narrow to draw, rows still legible: each row keeps the shade line under its lip
        if (cw / F.du < PATTERN_MIN_PX && ch / F.dv >= PATTERN_MIN_PX && (M.detail ?? 1) >= 0.34) {
          if (F.v - row * ch >= ch - F.dv) { PAT.dz = relief; return jstep; }
          return runDrift(F.u, (row + 0.5) * ch, cw, F.du, seed, M);
        }
        if (far(F, M, cw, ch)) return calm(F, cw, ch) ? 0 : d;
        const a = (F.u - off - i * cw - cw / 2) / (cw / 2), b = (F.v - row * ch) / ch;
        // each lobe hangs from the top of its row; outside it the row underneath shows, in this row's shade
        if (a * a + b * b > 1) { PAT.dz = relief; return jstep; }
        const b2 = b + F.dv / ch, a2 = Math.abs(a) + F.du / (cw / 2);
        if (a * a + b2 * b2 > 1 || a2 * a2 + b * b > 1) { PAT.dz = -1; return d; }      // the lobe's own lip
        PAT.nx = a > 0.5 ? 0.3 : a < -0.5 ? -0.3 : 0; PAT.ny = b < 0.3 ? -0.25 : 0;
        const id = hash2(i, row, seed + 571), v = M.vary ?? 0.3;
        return d + (id < v * 0.5 ? -1 : id > 1 - v * 0.4 ? 1 : 0);
      };
    }
    case 'weave': {
      const [cw, ch] = cellOf(o.cell, S.px(PATTERN_CELLS.weave[0]), S.px(PATTERN_CELLS.weave[1]));
      return (F, M) => {
        const i = Math.floor(F.u / cw), j = Math.floor(F.v / ch), d = drift((i + 0.5) * cw, (j + 0.5) * ch, seed, M, 1, cw * 3);
        if (far(F, M, cw, ch)) return calm(F, cw, ch) ? 0 : d;
        const lx = F.u - i * cw, ly = F.v - j * ch, over = ((i + j) & 1) === 0;
        if (over) {                                                   // a strand along u lies on top
          if (ly < F.dv * joint || ly >= ch - F.dv * 0.999) return jstep;
          PAT.ny = ly < ch / 2 ? -0.3 : 0.3; PAT.dz = -1;
          return d;
        }
        if (lx < F.du * joint || lx >= cw - F.du * 0.999) { PAT.dz = relief; return jstep; }
        PAT.nx = lx < cw / 2 ? -0.3 : 0.3; PAT.dz = 1;
        return d - (lx < F.du * (joint + 1) || lx >= cw - F.du * 2 ? 1 : 0);
      };
    }
    case 'clumps': {
      const [cw, ch] = cellOf(o.cell, S.px(PATTERN_CELLS.clumps[0]), S.px(PATTERN_CELLS.clumps[1])), gap = o.gap ?? 0.14, lv = o.lightV ?? -1;
      return (F, M) => {
        if (far(F, M, cw, ch)) return drift(F.u, F.v, seed, M, 1.4, cw * 2);
        CL.cell = ch; CL.aspect = cw / ch; CL.gap = gap; CL.lightY = lv;
        const s = clumpTone(F.u, F.v, seed + 573, CL);
        if (s < 0) PAT.dz = Math.min(relief, 1);
        return s;
      };
    }
    case 'streaks': {
      const [cl, ct] = cellOf(o.cell, S.px(PATTERN_CELLS.streaks[0]), S.px(PATTERN_CELLS.streaks[1])), amount = o.amount ?? 0.3;
      return (F, M) => {
        const a = alongV ? F.v : F.u, b = alongV ? F.u : F.v, db = alongV ? F.du : F.dv;
        if (ct / db < 2 || (M.detail ?? 1) < 0.34) return 0;
        ST.fx = 1 / cl; ST.fy = 1 / ct; ST.amount = amount;
        return strata(a, b, seed + 575, ST) ? jstep : 0;
      };
    }
    case 'cells': {
      const [cw, ch] = cellOf(o.cell, S.px(PATTERN_CELLS.cells[0]), S.px(PATTERN_CELLS.cells[1])), cracks = o.cracks ?? 0.35, shear = o.shear ?? 0.35;
      return (F, M) => {
        FC.size[0] = cw; FC.size[1] = ch; FC.shear = shear;
        facetCell(F.u, F.v, seed + 577, FC);
        const v = M.vary ?? 0.3, q = (FACET.id >>> 4) % 100 / 100, d = q < v * 0.6 ? -1 : q > 1 - v * 0.5 ? 1 : 0;
        if (far(F, M, cw, ch)) return calm(F, cw, ch) ? 0 : d;
        if (FACET.edge * Math.min(cw, ch) < Math.max(F.du, F.dv) * 0.9 && ((FACET.id ^ FACET.nid) >>> 3) % 100 < cracks * 100) { PAT.dz = relief; return jstep; }
        return d;
      };
    }
    case 'grain': {
      const k = S.k, small = o.small ?? 0.035, align = o.align ?? 'rows';
      const [run, course] = cellOf(o.cell, S.px(PATTERN_CELLS.grain[0]), S.px(PATTERN_CELLS.grain[1])), lump = Math.max(3, Math.round(course * 0.7));
      return (F, M) => {
        const T = far(F, M, lump * 2, lump) ? TS_FAR : TS;
        T.bigFreq = 0.016 / k; T.course = course; T.run = run; T.align = align; T.big = (M.vary ?? 0.3) > 0 ? 1 : 0;
        if (T === TS) { TS.cell = lump; TS.small = F.du > 1.5 || F.dv > 1.5 ? 0 : small; }
        return textureStep(Math.floor(F.u), Math.floor(F.v), seed + 579, T);
      };
    }
    case 'marks': {
      const amount = o.amount ?? 0.05;
      return (F, M) => {
        if ((M.detail ?? 1) < 0.67) return 0;
        // a foreshortened face (a pitched or receding plane): a fleck 2 surface units wide would be under a px, so the
        // flecks are counted in the buffer's px there (F.x, F.y: paintSurface sets them) and thinned by the stretch
        const st = Math.max(F.du, F.dv), far = st > 1.5;
        if (far && !(F.x === F.x && F.y === F.y)) return 0;
        const x = Math.floor(far ? F.x : F.u), y = Math.floor(far ? F.y : F.v);
        return hash2(x >> 1, y, seed + 581) < (far ? amount / st : amount) * (0.4 + 1.6 * valueNoise(x * 0.045, y * 0.045, seed + 582)) ? jstep : 0;
      };
    }
    default: throw new Error(`patternOf: unknown kind '${kind}' (courses, boards, panels, tiles, scales, weave, clumps, streaks, cells, grain, marks, none)`);
  }
}
const NONE = () => 0;

/**
 * Tone drift by PATCHES of whole cells (pattern.js patchStep), scaled by the material's `vary` (0 = none).
 * @param {number} cx @param {number} cy @param {number} seed @param {Material} M @param {number} aspect @param {number} size
 */
function drift(cx, cy, seed, M, aspect, size) {
  const v = M.vary ?? 0.3;
  if (v <= 0) return 0;
  PS.up = v; PS.down = v / 3; PS.aspect = aspect; PS.freq = 0.4 / Math.max(4, size);
  return patchStep(cx, cy, seed + 583, PS);
}

/**
 * Several patterns on one surface: their steps add, their depth bytes add, the last tilt and emission given win.
 * @param {...(Pattern | null | undefined)} ps @returns {Pattern}
 */
export function patternSum(...ps) {
  const list = /** @type {Pattern[]} */ (ps.filter(Boolean));
  return (F, M) => {
    let s = 0, dz = 0, nx = 0, ny = 0, em = -1;
    for (let i = 0; i < list.length; i++) {
      PAT.dz = 0; PAT.nx = 0; PAT.ny = 0; PAT.emis = -1;
      s += list[i](F, M);
      dz += PAT.dz; if (PAT.nx !== 0 || PAT.ny !== 0) { nx = PAT.nx; ny = PAT.ny; } if (PAT.emis >= 0) em = PAT.emis;
    }
    PAT.dz = dz; PAT.nx = nx; PAT.ny = ny; PAT.emis = em;
    return s;
  };
}

/**
 * WEAR: small ragged marks in whole px. A mark is a run of 2 … `run` px, one or two rows tall with uneven ends, and
 * marks gather in patches `cluster` px across with clean stretches between; `amount` 0..1 is how worn the patches
 * are. The patches lie on the surface (in u, v: they foreshorten with it and stop where they would be smaller than a
 * mark); the marks are counted in whole px (F.x, F.y, which paintSurface sets), so they keep their size on any form
 * and at any frame size and never become blobs or blocks. THE RUNS FOLLOW THE SURFACE'S u AXIS as it is drawn (F.ux,
 * F.uy): level on a plane that is not rolled, up the slope in whole-px stairs on one that is.
 * @param {Frame} F @param {Material} M @returns {number} the step offset (0 off a mark)
 */
export function wearStep(F, M) {
  const w = M.wear;
  if (!w) return 0;
  const S = scaleOf(M.unit), o = typeof w === 'number' ? WEAR_O : w, amount = typeof w === 'number' ? w : w.amount ?? 0.5;
  if (amount <= 0 || (M.detail ?? 1) < 0.67) return 0;
  const run = Math.max(3, o.run ?? S.px(5, 3)), cluster = Math.max(run * 2, o.cluster ?? S.px(26)), seed = (M.seed ?? 0) + 587;
  // the PATCHES lie on the surface (u, v); the MARKS are counted in the buffer's own px (F.x, F.y), so they stay whole
  if (cluster / Math.max(F.du, F.dv) < run) return 0;                  // a patch smaller than one mark: too far to show
  const g = valueNoise(F.u / cluster, F.v / cluster, seed);
  if (g < 0.56) return 0;
  // rows go in pairs (a mark is one or two rows tall), pairs in twos that share their run slots: of the two, only one
  // may hold a mark in a given slot, so marks never stack into a column or a blob
  // the px lattice the marks are counted in: the buffer's own, turned to the surface's u axis where that is not level
  let mx = F.x, row = F.y;
  if (F.uy !== 0) { mx = Math.floor(F.x * F.ux + F.y * F.uy); row = Math.floor(F.y * F.ux - F.x * F.uy); }
  const pair = row >> 1, off = hash2(pair >> 1, 3, seed + 1) * run;
  const x = Math.floor(mx + off), slot = Math.floor(x / run), lx = x - slot * run;
  if (((pair ^ slot) & 1) !== (hash2(slot, pair >> 1, seed + 6) < 0.5 ? 0 : 1)) return 0;
  if (hash2(slot, pair, seed + 2) >= amount * Math.min(1, (g - 0.56) * 5) * Math.min(1, F.k)) return 0;
  const len = 2 + Math.floor(hash2(slot, row, seed + 3) * (run - 2)), start = Math.floor(hash2(slot, row, seed + 4) * (run - len));
  if (lx < start || lx >= start + len) return 0;
  if ((row & 1) === 1 && hash2(slot, pair, seed + 5) < 0.45) return 0;       // nearly half the marks are one row tall
  return o.step ?? -1;
}
const WEAR_O = Object.freeze({});

/**
 * A material from a PLAN entry (plain JSON): `{ ramp: name | [colours], body, pattern: { kind, cell, … }, wear, emis,
 * cast: 'none' | 'form' | 'cover' | 'slab', light: LightProps }`. A pattern's `cell` is a fraction of the frame's
 * shorter side (a number, or [along u, along v]). cast 'form' throws a shadow as long as the body runs along the
 * light; 'cover' (an awning, a porch roof, a roof over an open side) shades all that is within the cast length under it.
 * @param {any} desc @param {Record<string, ArrayLike<number>>} [ramps] named ramps (the plan's palette.ramps)
 * @param {{ short?: number, seed?: number, detail?: number }} [o] short: px of the frame's shorter side (the ambient frame's)
 * @returns {Material}
 */
export function materialOf(desc, ramps = {}, o = {}) {
  const F0 = scaleOf(), short = o.short ?? Math.min(F0.w, F0.h), seed = o.seed ?? 0;
  const ramp = typeof desc.ramp === 'string' ? ramps[desc.ramp] : desc.ramp;
  if (!ramp || !ramp.length) throw new Error(`materialOf: no ramp '${desc.ramp}' (hand the plan's palette.ramps in)`);
  /** @type {Pattern | null} */ let pattern = null;
  const p = desc.pattern;
  if (p && p.kind && p.kind !== 'none') {
    const c = p.cell, px = (/** @type {number} */ f) => Math.max(2, Math.round(f * short));
    pattern = patternOf(p.kind, { ...p, cell: typeof c === 'number' ? px(c) : c && c.length >= 2 ? [px(c[0]), px(c[1])] : undefined, seed: p.seed ?? seed, unit: short / 360 });
  }
  const cast = desc.cast ?? 'none';
  if (cast !== 'none' && cast !== 'form' && cast !== 'cover' && cast !== 'slab') throw new Error(`materialOf: unknown cast '${cast}' (none, form, cover, slab)`);
  return {
    ramp, body: desc.body ?? (ramp.length >> 1), pattern, wear: desc.wear ?? 0, vary: desc.vary ?? 0.3, emis: desc.emis ?? 0,
    occ: cast === 'slab' ? 255 : cast === 'form' ? OCC_CAST : cast === 'cover' ? OCC_COVER : 0, light: desc.light, detail: o.detail ?? 1, seed, unit: short / 360,
  };
}
