// @ts-check
// REFLECTION — any surface, on any plane, mirrors what stands across a LINE. One operator in two forms:
//
//   bakeReflection(dst, src, o)   BAKED into a buffer's own px (rigid: the way every plane behind the play plane gets
//                                 its mirror, and the way a still play-plane surface does)
//   createReflection(o)           PER FRAME, a live kit that queues fx.mirror records: what moves on the play plane
//                                 (actors, lamps, anything a kit draws) shows in the surface as the frame has it
//
// The line is a ROW (`axis: 'y'`: a floor, a liquid, wet ground, a polished ceiling) or a COLUMN (`axis: 'x'`: a pane,
// a polished wall, a mirror). The region lies on one side of it and shows the other side, flipped. Shared knobs:
//   stretch   source px per reflected px across the line (1). > 1 COMPRESSES the image toward the line: more of the
//             scene in fewer rows, as on a surface seen at a shallow angle; < 1 draws it taller (each source row
//             repeated). A surface h px deep shows only the h × stretch px beyond its line: a thin strip seen in
//             section (a trough, a puddle, a canal a few px deep) sets stretch = px of scene to show / px of strip
//   row       px per broken row (column), jitter px of sideways slip per row, gap share of rows dropped at the far
//             edge: ROUGHNESS as breaks      · smear px a row is held over at the far edge: roughness as a smear
//   fade      share of the reflection lost at the far edge (an ordered dither when baked: tones stay ramp tones)
//   field     a displacement Field (live/field.js, or any object with rows() / cols()): its whole-px answer shifts
//             the rows, so the surface moves with whatever drives the field (wind, a wave, a ripple, a pulse)
//   onMat     only where the px's MATERIAL reflects (gfx/material.js: reflect > 0), by that share
//
// EACH PLANE MIRRORS ITSELF. A plane behind the play plane bakes its own reflection into its own px:
//     bakeReflection(L, L, { line: ctx.toLayerY(name, lineWorldY), tone })
// so it scrolls with the plane and never re-forms. The surface on a NEARER plane leaves those px open (or lays a tint
// over them with fx `on`). Only what stands in the play band is mirrored per frame: createReflection({ src: play band }).
// A baked reflection that must move in time is a row warp over the baked band (live/painted.js createWarp), not a
// re-bake. THE LINE MOVES TOO: a field answers twice — rows() shifts the copy ALONG the line (the breaks slide), cols()
// LIFTS the line itself per column (per row on a column mirror: rows() at the line), so the image rides the surface's
// own swell in whole-px runs; `lift` scales it (0 / false = a still line). The lift does not grow with `stretch`: where
// the line dips n px the EDGE of the image dips n px (those px show the surface itself), and the image under it slides
// by no more than 2 n source rows at any stretch (exactly 2 n at stretch 1, where the copy mirrors about the lifted
// line; none under a 1 px lift from stretch 1.5 up), so a compressed mirror of a banded source (a sky, strata, a
// tide line) keeps its bands in line from run to run. Lights: kit.light(x, y, color, radius) per
// frame for each light on the far side of the line draws its streak from the line into the surface — down a floor, up a
// ceiling, sideways across a pane or a wall — in the LIGHT'S OWN colour (additive, flat rows) — give the surface material a low
// `receive` and the lamp no longer multiplies into the albedo: the surface stays in its own ramp and the light reads
// as light.

/** core/rng.js hash2, copied bit for bit (gfx/ imports nothing outside itself but core/scale.js): the rows of
 *  paint/water.js reflectBand, a preset of this operator, depend on it. @param {number} x @param {number} y @param {number} seed */
function hash2(x, y, seed) {
  let h = (Math.imul(x | 0, 0x27D4EB2D) ^ Math.imul(y | 0, 0x165667B1) ^ Math.imul(seed | 0, 0x9E3779B1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
import { scaleOf } from '../core/scale.js';
import { materialField } from './material.js';

const BAYER4 = Uint8Array.of(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
const CT = 0, CCAMX = 2, CCAMY = 3, CLOOP = 6;     // LiveCtx.v slots (live/core.js; no import: gfx stands alone)

/**
 * @typedef {Object} BakeReflectOptions
 * @property {'x'|'y'} [axis]     'y' (default): the line is the ROW `line`; 'x': the COLUMN `line`
 * @property {number} line        the mirror line in src px (row or column; the first px PAST it when the region lies
 *                                below / right of it)
 * @property {number} [x] @property {number} [y] @property {number} [w] @property {number} [h]
 *   the region of dst that shows the reflection. Default: from the line to the buffer's far edge, the full other
 *   extent. Its edge nearest the line is the mirror's foot: px d from that edge shows the source px d·stretch from
 *   the line. A region whose centre lies before the line (above a row, left of a column) shows the far side instead.
 * @property {number} [shift]     src px along the line of dst px 0 along it (0: the same column / row)
 * @property {(c: number, under: number, reflect: number) => number} [tone]  reflected colour → the colour written
 *                                (a ramp step down, a mix toward `under`, the surface's own colour there, by `reflect`,
 *                                the px's material share with onMat, else 1); identity when omitted
 * @property {number} [gap]       0..1 share of rows dropped at the far edge (0.45)
 * @property {number} [jitter]    px a row slips sideways, growing to the far edge (2)
 * @property {number} [row]       px per row (1)
 * @property {number} [stretch]   source px per reflected px across the line (1)
 * @property {number} [smear]     px a row is held over along the line at the far edge (0)
 * @property {number} [fade]      0..1 share lost at the far edge, as an ordered dither (0)
 * @property {number} [strength]  0..1 share of px that take the reflection, as an ordered dither (1)
 * @property {number} [emis]      share of the source's emissive the reflection keeps (0.5)
 * @property {{ rows: Function, cols: Function, update?: Function } | null} [field]  displacement field: rows() shift
 *                                the rows of an axis-'y' mirror, cols() the columns of an axis-'x' one, in whole px
 * @property {number} [t]         seconds the field is stepped to before it is read (0: as it stands)
 * @property {(x: number, y: number) => boolean} [keep]   false = leave that dst px alone
 * @property {boolean} [onMat]    only dst px whose material has reflect > 0 (default false); the share goes to `tone`
 * @property {'tint'|'put'} [mode]  'tint' (default): recolour dst px that EXIST, keeping their depth, normal, occluder
 *                                and material (paint the surface first); 'put': write with dst's brush, empty px too
 * @property {'past'|'before'} [side]  which side of the line the region lies on (default: by its centre)
 * @property {number} [seed]
 */

/**
 * Mirror what stands across a line of `src` into a region of `dst` (the same buffer, or the plane it reflects), in
 * dst's own px: see the header. @param {import('./pixelbuf.js').PixelBuf} dst
 * @param {import('./pixelbuf.js').PixelBuf} src @param {BakeReflectOptions} o
 * @returns {number} px written
 */
export function bakeReflection(dst, src, o) {
  const ax = o.axis === 'x', line = Math.round(o.line);
  const seed = o.seed ?? 1, gap = o.gap ?? 0.45, jit = o.jitter ?? 2, rowH = Math.max(1, Math.round(o.row ?? 1));
  const stretch = o.stretch ?? 1, ek = o.emis ?? 0.5, tone = o.tone, smear = o.smear ?? 0, fade = o.fade ?? 0;
  const strength = o.strength ?? 1, put = o.mode === 'put', onMat = !!o.onMat, keep = o.keep;
  // region, then (along, across) extents
  const rx = Math.round(o.x ?? (ax ? line : 0)), ry = Math.round(o.y ?? (ax ? 0 : line));
  const rw = Math.round(o.w ?? dst.w - rx), rh = Math.round(o.h ?? dst.h - ry);
  if (!(rw > 0 && rh > 0)) return 0;
  const a0 = ax ? ry : rx, aN = ax ? rh : rw, c0 = ax ? rx : ry, cN = ax ? rw : rh;
  const past = o.side ? o.side === 'past' : c0 + cN / 2 >= line, sh = o.shift ?? 0;
  const srcA = ax ? src.h : src.w, srcC = ax ? src.w : src.h;
  // the field's whole-px shift per row (axis y) or column (axis x) of the region
  /** @type {Int16Array | null} */ let fs = null;
  const fld = o.field;
  if (fld) {
    if (o.t && fld.update) fld.update(o.t);
    fs = new Int16Array(cN);
    if (ax) {
      const lift = new Float32Array(cN);
      fld.cols(c0, cN, 1, a0 + (aN >> 1), lift);
      for (let j = 0; j < cN; j++) fs[j] = Math.round(lift[j]);
    } else fld.rows(c0, cN, a0 + (aN >> 1), fs);
  }
  const brushEmis = dst.emis;
  let n = 0;
  for (let j = 0; j < cN; j++) {
    const row = Math.floor(j / rowH), t = j / Math.max(1, cN - 1);
    if (hash2(row, 2, seed) < gap * t) continue;
    const dx = Math.round(jit * (hash2(row, 1, seed) * 2 - 1) * (0.3 + 0.7 * t)) + (fs ? fs[past ? j : cN - 1 - j] : 0);
    const sc = past ? line - 1 - Math.floor(j * stretch) : line + Math.floor(j * stretch);
    if (sc < 0 || sc >= srcC) break;
    const C = past ? c0 + j : c0 + cN - 1 - j;
    const sm = smear > 1 ? Math.max(1, Math.round(smear * t)) : 1, kRow = strength * (1 - fade * t);
    for (let i = 0; i < aN; i++) {
      const A = a0 + i;
      let sa = sh + A + dx;
      if (sm > 1) sa = Math.floor(sa / sm) * sm + (sm >> 1);
      if (sa < 0 || sa >= srcA) continue;
      const X = ax ? C : A, Y = ax ? A : C, sx = ax ? sc : sa, sy = ax ? sa : sc;
      if (!src.has(sx, sy) || (keep && !keep(X, Y))) continue;
      // a reflective material only GATES a baked reflection (a dither by its share would stipple the whole surface):
      // how strong it reads is the caller's `tone`, which gets the surface's own colour to mix toward on its ramp
      const rf = onMat ? materialField(dst.matAt(X, Y), 3) : 1;
      if (rf <= 0) continue;
      if (kRow < 1 && (BAYER4[(X & 3) + (Y & 3) * 4] + 0.5) / 16 >= kRow) continue;
      const c = src.colorAt(sx, sy), e = src.aux[(sy * src.w + sx) * 4 + 1], col = tone ? tone(c, put ? c : dst.colorAt(X, Y), rf) : c;
      if (put) { dst.emis = Math.round(e * ek); dst.put(X, Y, col); }
      else {
        if (!dst.has(X, Y)) continue;
        dst.tint(X, Y, col);
        if (e > 0) dst.setEmis(X, Y, Math.round(e * ek));
      }
      n++;
    }
  }
  dst.emis = brushEmis;
  return n;
}

const MAX_LIGHTS = 16, MAX_RUNS = 64, MAX_LIFTS = 24, MAX_RECORDS = 192;

/**
 * A reflective surface per frame: the region (x, y, w, h; world px, or the plane's own layer px with `plane`) shows
 * the frame across the line, broken, tinted and faded as asked, moved by `field`, on the px `on` / `onMat` allow.
 * Add it to a life manager (life.add) or call update(dt) and drawFx(r.fx, ctx) yourself; drawFx needs ctx only for
 * a `plane`. Lengths are px of your frame; the defaults of jitter and row stay whole px.
 * @param {{ axis?: 'x'|'y', line: number, x: number, y: number, w: number, h: number, on?: ArrayLike<number> | null,
 *   onMat?: boolean, src?: ArrayLike<number> | null, tint?: number, alpha?: number, field?: any, hz?: number,
 *   streaks?: boolean, plane?: { z?: number, parallax?: number | ArrayLike<number> } | null, gap?: number,
 *   jitter?: number, row?: number, stretch?: number, fade?: number, smear?: number, seed?: number, z?: number,
 *   lift?: number | boolean, streak?: { gain?: number, len?: number, alpha?: number, glint?: boolean }, unit?: any }} o
 *   on: depth band [z0, z1] the reflection may land on · onMat: only on reflective materials · src: depth band of
 *   what is mirrored (the play band; null = anything) · tint 0xRRGGBB multiplier · alpha · hz: steps a second the
 *   breaks re-roll and the field is read (6) · streaks: draw the lights given to light() (true) · z: hidden behind
 *   anything nearer · stretch: source px per reflected px across the line (1): > 1 compresses the image (a region h px
 *   deep shows the h × stretch px beyond the line: what a thin strip seen in section needs), < 1 draws it taller ·
 *   gap 0..1 share of rows dropped at the far edge (0.35) · jitter px a row slips along the line (1) · row px per
 *   broken row (1) · fade 0..1 share lost at the far edge (0) · smear px a row is held over at the far edge (0) ·
 *   lift: how far the field moves the LINE (1; a gain on field.cols for a row mirror, on field.rows at
 *   the line for a column mirror; 0 / false = the line stands still, only the copy shifts). The image's edge follows
 *   the lifted line px for px at any stretch; the image under it slides by at most twice the lift in source rows (see
 *   the header) · streak.glint: a column mirror also shows the light's mirror image as a flat glint (true)
 */
export function createReflection(o) {
  // (the frame's scale is read when a streak is first drawn, not here: a kit built at a module's top level, before the
  // app has set its frame, still takes its one scaled default from the right frame)
  /** @type {import('../core/scale.js').Scale | null} */ let S = o.unit !== undefined && o.unit !== null ? scaleOf(o.unit) : null;
  const ax = o.axis === 'x', hz = Math.max(0.5, o.hz ?? 6), tint = o.tint ?? 0xffffff, alpha = o.alpha ?? 1;
  const field = o.field || null, plane = o.plane || null;
  const pp = plane ? plane.parallax ?? 1 : 1, ppx = typeof pp === 'number' ? pp : pp[0], ppy = typeof pp === 'number' ? pp : pp[1];
  const across = ax ? o.w : o.h;
  const ON = { blend: /** @type {'alpha'} */ ('alpha'), lit: false, gain: 1, absorb: 1, air: false, z: o.z ?? 0, on: o.on ?? null, onMat: !!o.onMat };
  const ADD = { blend: /** @type {'add'} */ ('add'), lit: false, gain: o.streak?.gain ?? 1, air: false, z: o.z ?? 0, on: o.on ?? null, onMat: !!o.onMat };
  const OFF = { blend: /** @type {'alpha'} */ ('alpha'), gain: 1, z: 0, on: null, onMat: false };
  const MS = { row: o.row ?? 1, jitter: o.jitter ?? 1, gap: o.gap ?? 0.35, stretch: o.stretch ?? 1, src: o.src ?? null, seed: o.seed ?? 0,
    axis: /** @type {'x'|'y'} */ (ax ? 'x' : 'y'), dx: 0, fade: o.fade ?? 0, smear: o.smear ?? 0, depth: across };
  const MS0 = { row: 1, jitter: 1, gap: 0.35, stretch: 1, src: null, seed: 0, axis: /** @type {'y'} */ ('y'), dx: 0, fade: 0, smear: 0, depth: 0 };
  const DX = { dx: 0 };
  const SK = { gap: 0.6, jitter: 1, taper: 0.6, row: 1, dir: /** @type {'down'|'up'|'left'|'right'} */ ('down') };
  const SK0 = { dir: /** @type {'down'} */ ('down') };
  const liftK = o.lift === false ? 0 : o.lift === true || o.lift === undefined ? 1 : +o.lift || 0;
  // the field's answer for the LINE along the region, as runs of equal whole-px lift: start, length, lift
  const along = Math.max(1, Math.ceil(ax ? o.h : o.w));
  const lineF = field && liftK !== 0 && !ax ? new Float32Array(along) : null, lineI = field && liftK !== 0 ? new Int16Array(along) : null;
  const lruns = new Int16Array(MAX_LIFTS * 3);
  let nLifts = 0;
  // the field's answer for the region's rows, held between steps, as runs of equal shift: start, length, shift
  const shifts = new Int16Array(Math.max(1, Math.ceil(across))), lifts = ax ? new Float32Array(shifts.length) : null;
  const runs = new Int16Array(MAX_RUNS * 3);
  let nRuns = 0, phase = -1;
  const lights = new Float32Array(MAX_LIGHTS * 4);
  let nLights = 0;
  const streakLen = o.streak?.len ?? 0, streakA = o.streak?.alpha ?? 0.6;

  const readField = () => {
    const n = shifts.length;
    if (ax) { field.cols(o.x, n, 1, o.y + o.h / 2, lifts); for (let i = 0; i < n; i++) shifts[i] = Math.round(/** @type {Float32Array} */ (lifts)[i]); }
    else field.rows(o.y, n, o.x + o.w / 2, shifts);
    nRuns = 0;
    for (let i = 0; i < n;) {
      let e = i + 1;
      while (e < n && shifts[e] === shifts[i]) e++;
      if (nRuns === MAX_RUNS - 1) e = n;                    // out of runs: the rest takes the last shift
      runs[nRuns * 3] = i; runs[nRuns * 3 + 1] = e - i; runs[nRuns * 3 + 2] = shifts[i];
      nRuns++; i = e;
    }
    // the line itself: per column of a row mirror the field's lift there (+ = up: the line moves to a smaller y), per
    // row of a column mirror its sideways shift at the line. Runs of equal whole px; none when it is flat
    nLifts = 0;
    if (lineI) {
      let any = false;
      if (lineF) { field.cols(o.x, along, 1, o.line, lineF); for (let i = 0; i < along; i++) { lineI[i] = 0 - Math.round(lineF[i] * liftK); if (lineI[i]) any = true; } }
      else { field.rows(o.y, along, o.line, lineI); for (let i = 0; i < along; i++) { lineI[i] = Math.round(lineI[i] * liftK); if (lineI[i]) any = true; } }
      // (with rows AND lifts every pair is one record: the runs are held to MAX_RECORDS in all)
      const cap = Math.max(1, Math.min(MAX_LIFTS, Math.floor(MAX_RECORDS / Math.max(1, nRuns))));
      for (let i = 0; any && i < along;) {
        let e = i + 1;
        while (e < along && lineI[e] === lineI[i]) e++;
        if (nLifts === cap - 1) e = along;
        lruns[nLifts * 3] = i; lruns[nLifts * 3 + 1] = e - i; lruns[nLifts * 3 + 2] = lineI[i];
        nLifts++; i = e;
      }
    }
  };
  // which side of the line the region lies on, as the fx pass decides it for the unlifted record
  const pastSide = (ax ? o.x + o.w : o.y + o.h) > o.line;
  /** one mirror record per (run of rows, run of lifts): a, len = the run across the line; dx its shift */
  const emit = (/** @type {any} */ fx, /** @type {number} */ ox, /** @type {number} */ oy, /** @type {number} */ line, /** @type {number} */ a, /** @type {number} */ len) => {
    if (nLifts === 0) {
      if (ax) fx.mirror(o.x + ox + a, o.y + oy, len, o.h, line, tint, alpha, phase);
      else fx.mirror(o.x + ox, o.y + oy + a, o.w, len, line, tint, alpha, phase);
      return;
    }
    const c0 = (ax ? o.x + ox : o.y + oy) + a, st = MS.stretch;
    for (let q = 0; q < nLifts; q++) {
      const b = lruns[q * 3], bl = lruns[q * 3 + 1], lr = lruns[q * 3 + 2];
      // THE LIFT DOES NOT GROW WITH THE STRETCH. A record that mirrors about a line moved by c px slides its image by
      // c × (1 + stretch) source rows, so the line the COPY mirrors about moves only by the whole px that keep that
      // slide within 2 × |lift| rows (all of the lift at stretch ≤ 1, none of a 1 px lift from stretch 1.5 up), while
      // the image's EDGE follows the lifted line itself: the rows between the two lines are cut from the record
      const m = lr < 0 ? -lr : lr, cm = Math.min(m, Math.floor((2 * m) / (1 + st) + 1e-9)), ln = line + (lr < 0 ? -cm : cm), edge = line + lr;
      let s0 = c0, s1 = c0 + len;
      if (pastSide) { const lo = edge > ln ? edge : ln; if (s0 < lo) s0 = lo; } else { const hi = edge < ln ? edge : ln; if (s1 > hi) s1 = hi; }
      if (s1 <= s0) continue;
      if (ax) fx.mirror(s0, o.y + oy + b, s1 - s0, bl, ln, tint, alpha, phase);
      else fx.mirror(o.x + ox + b, s0, bl, s1 - s0, ln, tint, alpha, phase);
    }
  };

  const kit = {
    kind: 'reflection', count: 1, reactive: false, stat: new Float32Array(2), time: 0, plane,
    bounds: Float32Array.of(o.x, o.y, o.w, o.h), field,
    /** runs of rows the last field read gave (tests, debug) */ get runs() { return nRuns; },
    /** runs along the line with an equal lift, 0 while the line is flat (tests, debug) */ get lifts() { return nLifts; },
    /** @param {number} dt @param {any} [ctx] LiveCtx (its clock and loop) or nothing (own clock) */
    update(dt, ctx) {
      kit.time = ctx ? ctx.v[CT] : kit.time + dt;
      const T = ctx ? ctx.v[CLOOP] : 0;
      // held steps; in a loop a whole number of them, so the last step meets the first
      const rate = T > 0 ? Math.max(1, Math.round(T * hz)) / T : hz, tt = T > 0 ? kit.time - Math.floor(kit.time / T) * T : kit.time;
      const p = Math.floor(tt * rate + 1e-6);
      if (p !== phase) { phase = p; if (field) readField(); }
    },
    /**
     * A light on the far side of the line, this frame (call before drawFx; at most 16): its streak along the surface
     * in its own colour. @param {number} x @param {number} y world px (plane px with `plane`)
     * @param {number} color 0xRRGGBB @param {number} radius px the light reaches
     */
    light(x, y, color, radius) {
      if (nLights === MAX_LIGHTS) return kit;
      const i = nLights++ * 4;
      lights[i] = x; lights[i + 1] = y; lights[i + 2] = color; lights[i + 3] = radius;
      return kit;
    },
    /** @param {any} fx r.fx @param {any} [ctx] LiveCtx (needed for a `plane`: the camera) */
    drawFx(fx, ctx) {
      if (phase < 0) { phase = 0; if (field) readField(); }
      const cx = ctx ? ctx.v[CCAMX] : 0, cy = ctx ? ctx.v[CCAMY] : 0;
      // a plane's layer px → world px for this camera, in whole px (the plane's own scroll)
      const ox = plane ? Math.floor(cx) - Math.floor(cx * ppx) : 0, oy = plane ? Math.floor(cy) - Math.floor(cy * ppy) : 0;
      const line = o.line + (ax ? ox : oy);
      fx.style(ON);
      fx.mirrorStyle(MS);
      if (!field || nRuns === 0) fx.mirror(o.x + ox, o.y + oy, o.w, o.h, line, tint, alpha, phase);
      else {
        for (let r = 0; r < nRuns; r++) {
          DX.dx = runs[r * 3 + 2];
          fx.mirrorStyle(DX);
          emit(fx, ox, oy, line, runs[r * 3], runs[r * 3 + 1]);
        }
      }
      fx.mirrorStyle(MS0);
      if (nLights > 0 && o.streaks !== false) {
        fx.style(ADD);
        fx.streakStyle(SK);
        const past = (ax ? o.x + o.w : o.y + o.h) > o.line;      // as the fx pass decides it: wholly before the line, or past it
        const reach = ax ? o.w : o.h;
        for (let i = 0; i < nLights; i++) {
          const lx = lights[i * 4] + ox, ly = lights[i * 4 + 1] + oy, col = lights[i * 4 + 2], rad = lights[i * 4 + 3];
          // how far the light stands from the line, on the side the region shows (≤ 0: on the region's own side)
          const off = ax ? (past ? line - lx : lx - line) : (past ? line - ly : ly - line);
          if (ax && o.streak?.glint !== false) {
            // a pane: the light's mirror image, a flat glint at its place across the line
            const mx = 2 * line - lx;
            if (mx >= o.x + ox && mx < o.x + ox + o.w) fx.glow(mx, ly, Math.max(2, rad * 0.35), col, streakA, 2);
          }
          if (!(off > 0)) continue;
          // a broken streak from the line into the surface at the light's place along it, shorter the farther the
          // light stands off: down a floor or a liquid, up a ceiling, sideways across a pane or a wall
          if (!S) S = scaleOf();
          const len = Math.min(reach, streakLen > 0 ? streakLen : Math.max(S.px(6), rad - 0.5 * off));
          SK.dir = ax ? (past ? 'right' : 'left') : (past ? 'down' : 'up');
          fx.streakStyle(SK);
          if (ax) fx.streak(line, ly, len, Math.max(1, Math.round(rad * 0.06)), col, streakA, (o.seed ?? 0) + i * 17, phase);
          else fx.streak(lx, line, len, Math.max(1, Math.round(rad * 0.06)), col, streakA, (o.seed ?? 0) + i * 17, phase);
        }
        fx.streakStyle(SK0);
      }
      nLights = 0;
      fx.style(OFF);
    },
    reset() { kit.time = 0; phase = -1; nLights = 0; },
  };
  return kit;
}
