// @ts-check
// fxkit/plane — a PERSPECTIVE PLANE: a flat ground seen at a glancing angle (sea to the horizon, a floor of heaps, a
// plain) that gains depth when the camera moves. The plane itself is a BAKED plate on one background layer (paint/calm.js
// softField / streakField); this kit only adds a few hundred small marks over it, in rows from the horizon to the
// base. Row v (0 at the horizon … 1 at the base) scrolls with parallax mix(pFar, pNear, v) and its marks are
// foreshortened (short and dense far away, long and sparse up close), so near rows slide past far rows: the 3D trick.
//
// VISIBLE AT 640 × 360: a mark must differ from the px under it by a palette step and be long enough to see move. The
// crest defaults are 3–12 px (far → near), 10 a row; give `colors` / `rowColors` ONE STEP LIGHTER than the tone the row
// is painted in (crestRows(sea, { tone: 'spark' })), `thick: true` for 2 px crests up close. A 2 px dash in the plate's
// own tone changes no px.
//
//   const sea = life.add(createPerspPlane({ horizonY: 210, baseY: 330, pFar: 0.25, pNear: 0.9, z: Z.BG3 - 0.035,
//     on: [Z.BG3 - 0.03, Z.BG3 + 0.03], marks: { kind: 'crest', count: 180, colors: [SEA[6], SEA[5]] }, seed: 4 }));
//   // without a life manager:  sea.update(dt);  sea.drawAt(r.fx, r.camera.x, r.camera.y);
//
// kinds   'crest'  a 1 px dash that holds, shortens and goes (wave crests, glitter), in 10 Hz steps
//         'tuft'   a small clump with a top row that leans a px in the wind (floor of heaps puffs, grass heads)
//         'streak' a long steady dash that drifts with the wind (swell lines, blown snow, wind on a plain)
// Rules: flat palette colours at whole px, never lit from the screen (`lit: false`), no glow. Everything is drawn under
// fx.style({ air: true }): it is moving air over a rigid background, so `rigid.mjs --noair` (fx.skipAir) drops it
// and the plate underneath must hold the picture by itself. `z` hides the marks behind nearer layers; `on` keeps
// them on the plate's own depth band (never on an island or the sky above it). No allocation in update / draw.
// Loops: `loop: T` (or ctx.v[CLOOP]) snaps every period to T and every row's drift to whole spans per loop (a slow
// drift then stands still). With a camera that pans in the loop also give `span` (loopPan.span) and `step`.
//
// RIGID MODE (`rigid: true`): the marks are OBJECTS, not air. They are drawn with the BATCH into the G-buffer at the
// plate's own depth (kit.draw / kit.drawSolid; drawFx then draws nothing), opaque and non-occluding, and the engine
// lights, hazes and fogs them exactly as the plate px they cover. They are in the albedo view, so `rigid.mjs` WITHOUT
// --noair attributes the shear of a plane with pNear > pFar to 'scene' (something moved: allowed), never to 'light':
// such a plane passes without being flattened (pNear = pFar). Give `colors` / `rowColors` as
// ALBEDO tones of the plate (they are lit like it), keep the marks sparse: rigid.mjs still caps what may change on a
// layer per move (--max-total 7 %); kit.cover is the px one span of marks covers (keep 2 × cover under ~4 % of the
// plate's px in view). `alpha` and `on` do not apply (the depth test keeps the marks behind nearer layers).
// rigid.mjs --max-off: rows that shear line by line (pNear > pFar) are reported as 'rows' and not gated; a rigid plane
// whose rows ALL scroll at one rate other than the plate's is content off its layer and fails.
// CRESTS ONLY, TONE ON TONE: marks are a few px of life on a painted plate, never white dashes over it. `rowY` puts
// the rows on the rows YOU painted crests on, `marks.rowColors` gives each row the tone its crest is painted in
// (paint/heapfloor.js crestRows(sea) returns both), and toneMarks(plateTones) is the preset for a plate without rows:
// short crests in the plate's own two lightest tones.

import { wrapSpan } from '../phys/particles.js';
import { hash2 } from '../core/rng.js';
import { frameScale, scaleOf } from '../core/scale.js';
import { snapPeriod } from '../core/period.js';
import { makeStyle } from '../gfx/batch.js';
import { swing, instSeed, CT, CCAMX, CCAMY, CLOOP } from '../live/core.js';

/** per kind: mark length px [far, near], wind gain (px/s of drift per px/s of wind at parallax 1), period s [min, max] */
const KINDS = Object.freeze({
  crest: { len: [3, 12], drift: 0.25, period: [2.4, 5] },
  tuft: { len: [2, 7], drift: 0.12, period: [3, 6] },
  streak: { len: [5, 34], drift: 0.5, period: [0, 0] },
});
const OUT = new Float32Array(2);
/** crest cycles and tuft sway advance this many times a second (held steps; the drift moves every tick) */
const STEP_HZ = 10;
const TAU = Math.PI * 2;

/**
 * @typedef {{ kind?: 'crest'|'tuft'|'streak', count?: number, colors?: ArrayLike<number>, len?: [number, number],
 *   alpha?: number, period?: [number, number], drift?: number, rowColors?: ArrayLike<number>, thick?: boolean }} PlaneMarks
 *   count: marks in one span (default 10 per row for crests, 6 for tufts and streaks, at most 2000) · thick: crests of
 *   6 px and more on the nearer half of the plane are 2 px tall (false) — with a tone one step off the plate, the
 *   default crests (3–12 px, 10 a row) are what shows at 640 × 360; 2 px dashes in the plate's own tone do not · colors: 0xRRGGBB from your ramp (tuft: body tones,
 *   the top row takes the next entry) · len [far, near] px · period s [min, max] of a crest's cycle / a tuft's sway ·
 *   rowColors: ONE colour per row, far → near (instead of `colors`): the tone that row's crest is painted in
 */

/**
 * TONE-ON-TONE marks for a painted plate: short crests in the plate's own two lightest tones (`plateTones` = the
 * values the plate is painted in, dark → light), few of them. On a px of the same tone a mark is not there, on a
 * darker px it is a soft crest one or two steps up: life without a single px the plate's palette does not hold.
 * @param {ArrayLike<number>} plateTones @param {PlaneMarks} [over] fields to change (count, len, period …)
 * @returns {PlaneMarks}
 */
export function toneMarks(plateTones, over) {
  if (!plateTones || !plateTones.length) throw new Error('toneMarks: needs the tones the plate is painted in (dark to light)');
  const n = plateTones.length, colors = n > 1 ? [plateTones[n - 1], plateTones[n - 2]] : [plateTones[0]];
  return { kind: 'crest', colors, len: [2, 6], period: [3, 6], alpha: 1, ...over };
}

/**
 * @param {Object} o
 * @param {number} o.horizonY  layer y of the horizon row (the plate's top) @param {number} o.baseY its nearest row
 * @param {number} [o.pFar]    parallax at the horizon (the plate's layer: 0.25) @param {number} [o.pNear] at the base (1)
 * @param {number} [o.py]      y parallax of every row (default pFar: the rows stay on the plate)
 * @param {number} [o.rows]    default one per ~5 px of height (3 … 40) @param {number} [o.pack] rows crowd toward
 *   the horizon by v = u^pack (1.8)
 * @param {ArrayLike<number>} [o.rowY]  the rows' layer y, far → near (instead of rows / pack): the crest rows of the
 *   plate you painted; each takes the parallax of its height
 * @param {boolean} [o.rigid]  marks as objects in the G-buffer at the plate's depth instead of fx air (see the header)
 * @param {number} [o.plateZ]  rigid: the plate layer's z (default: the middle of `on`, else `z`)
 * @param {PlaneMarks} [o.marks]
 * @param {number | import('../live/core.js').Wind} [o.wind]  px/s, or a Wind (default: the life manager's; else 0)
 * @param {number | [number, number]} [o.view]  view width px, or [w, h] as createLife / createWeather take it (the ambient frame)
 * @param {number} [o.span] wrap period px (view width + 2·margin)
 * @param {number} [o.margin]  px a mark travels out of view before it wraps (24)
 * @param {number} [o.step]    > 0: row parallax rounded to multiples of it (camera pans in loops)
 * @param {number} [o.z]       fx depth: hidden behind nearer px (0 = on top) @param {ArrayLike<number> | null} [o.on]
 *   depth band [z0, z1] the marks may land on
 * @param {number} [o.loop]    seamless loop length s @param {number} [o.seed]
 * @returns {import('../live/core.js').LiveKit & { rows: number, rowY: Int16Array, rowP: Float32Array, span: number,
 *   time: number, air: boolean, rigid: boolean, cover: number, update: (dt: number, ctx?: any) => void,
 *   drawAt: (fx: any, camX: number, camY: number) => void, drawSolid: (batch: any, camX: number, camY: number) => void }}
 *   air: the marks are fx air (dropped by fx.skipAir) · cover: px one span of marks covers
 */
export function createPerspPlane(o) {
  const hY = Math.round(o.horizonY), bY = Math.round(o.baseY);
  if (!(bY > hY)) throw new Error('createPerspPlane: baseY must be below horizonY');
  const pFar = o.pFar ?? 0.25, pNear = o.pNear ?? 1, py = o.py ?? pFar, UK = scaleOf(/** @type {any} */ (o).unit).k, margin = Math.max(8, o.margin ?? 24 * UK);
  const rowsIn = o.rowY && o.rowY.length ? o.rowY : null;
  const rows = rowsIn ? rowsIn.length : Math.max(1, Math.round(o.rows ?? Math.min(40, Math.max(3, (bY - hY) / (5 * UK)))));
  const vw = /** @type {any} */ (o.view), viewW = vw === undefined ? frameScale().w : typeof vw === 'number' ? vw : Array.isArray(vw) || ArrayBuffer.isView(vw) ? /** @type {any} */ (vw)[0] : NaN;
  if (typeof viewW !== 'number' || !(viewW > 0)) throw new Error(`createPerspPlane: view must be a width in px or [w, h] (got ${JSON.stringify(vw)})`);
  const span = Math.round(o.span ?? viewW + 2 * margin), pack = o.pack ?? 1.8, step = o.step ?? 0;
  const mk = o.marks || {}, kindName = mk.kind ?? 'crest', K = KINDS[kindName];
  if (!K) throw new Error(`createPerspPlane: unknown mark kind "${kindName}" (crest, tuft, streak)`);
  const kind = kindName === 'crest' ? 0 : kindName === 'tuft' ? 1 : 2;
  const colors = Uint32Array.from(mk.colors && mk.colors.length ? mk.colors : [0xd0d0d0, 0xa8a8a8]);
  const rowCol = mk.rowColors && mk.rowColors.length ? Uint32Array.from(mk.rowColors) : null, nrc = rowCol ? rowCol.length : 1;
  const rigid = !!o.rigid, zSolid = o.plateZ ?? (o.on ? (o.on[0] + o.on[1]) / 2 : o.z);
  if (rigid && !(/** @type {number} */ (zSolid) > 0)) throw new Error('createPerspPlane({ rigid: true }) needs the depth of the plate: plateZ (or on: [z0, z1] round it, or z)');
  const SOLID = rigid ? makeStyle({ z: zSolid, occ: 0, emis: 0 }) : null;
  const lenFar = mk.len ? mk.len[0] : Math.max(1, K.len[0] * UK), lenNear = mk.len ? mk.len[1] : Math.max(1, K.len[1] * UK), alpha = mk.alpha ?? 1;
  const per0 = (mk.period ?? K.period)[0], per1 = (mk.period ?? K.period)[1], gain = mk.drift ?? K.drift;
  const total = Math.max(rows, Math.min(2000, Math.round(mk.count ?? rows * (kind === 0 ? 10 : 6))));
  const thick = !!mk.thick;
  const seed = instSeed(hY, bY, o.seed ?? 1);

  // rows: far → near
  const rowY = new Int16Array(rows), rowP = new Float32Array(rows), rowV = new Float32Array(rows);
  const rowOff = new Float64Array(rows), rowLoop = new Float64Array(rows), rowN = new Uint16Array(rows);
  let wsum = 0;
  for (let k = 0; k < rows; k++) {
    const yk = rowsIn ? Math.round(rowsIn[k]) : 0;
    if (rowsIn && k > 0 && yk < rowY[k - 1]) throw new Error('createPerspPlane: rowY must run far to near (ascending y)');
    const v = rowsIn ? Math.min(1, Math.max(0, (yk - hY) / (bY - hY))) : Math.pow((k + 0.5) / rows, pack), p = pFar + (pNear - pFar) * v;
    rowV[k] = v; rowY[k] = rowsIn ? yk : Math.round(hY + (bY - hY) * v);
    rowP[k] = step > 0 ? Math.round(p / step) * step : p;
    wsum += 1.5 - v;
  }
  let left = total, wl = wsum;
  for (let k = 0; k < rows; k++) {       // more marks on the far rows, every row at least one
    const w = 1.5 - rowV[k], c = k === rows - 1 ? left : Math.max(1, Math.min(left - (rows - 1 - k), Math.round((left * w) / wl)));
    rowN[k] = c; left -= c; wl -= w;
  }
  const count = total;
  const mRow = new Uint16Array(count), mX = new Float32Array(count), mLen = new Uint8Array(count);
  const mCol = new Uint8Array(count), mPh = new Float32Array(count), mPer = new Float32Array(count), mPer0 = new Float32Array(count);
  let cover = 0;
  for (let k = 0, i = 0; k < rows; k++) {
    const L = lenFar + (lenNear - lenFar) * rowV[k];
    for (let j = 0; j < rowN[k]; j++, i++) {
      mRow[i] = k;
      mX[i] = ((j + hash2(i, k, seed)) / rowN[k]) * span;
      mLen[i] = Math.max(1, Math.min(margin, 255, Math.round(L * (0.6 + 0.8 * hash2(i, k, seed + 1)))));
      mCol[i] = Math.min(colors.length - 1, (hash2(i, k, seed + 2) * colors.length) | 0);
      mPh[i] = hash2(i, k, seed + 3);
      mPer0[i] = mPer[i] = Math.max(0.25, per0 + (per1 - per0) * hash2(i, k, seed + 4));
      cover += kind === 1 ? mLen[i] * (mLen[i] >= 5 ? 2 : 1) + Math.max(0, mLen[i] - 2) : kind === 0 && thick && mLen[i] >= 6 && rowV[k] > 0.45 ? mLen[i] * 2 : mLen[i];
    }
  }
  const windObj = typeof o.wind === 'object' && o.wind ? o.wind : null, windNum = typeof o.wind === 'number' ? o.wind : 0;
  const ON = { air: true, blend: /** @type {'alpha'} */ ('alpha'), lit: false, gain: 1, absorb: 1, z: o.z ?? 0, on: o.on ?? null };
  const OFF = { air: false, z: 0, on: null };
  let loopT = -1;
  /** periods and drifts for a loop of T s (0 = free running); runs when T changes, not per tick */
  const resnap = (/** @type {number} */ T, /** @type {any} */ wnd) => {
    loopT = T;
    for (let i = 0; i < count; i++) mPer[i] = T > 0 ? snapPeriod(mPer0[i], T) : mPer0[i];
    const w = wnd ? +wnd.baseX || 0 : windNum;
    for (let k = 0; k < rows; k++) rowLoop[k] = T > 0 ? (Math.round((w * gain * rowP[k] * T) / span) * span) / T : 0;
  };

  const stat = new Float32Array(2);
  /**
   * every mark for a camera, as whole-px rects: to the fx (colour + alpha) or, solid, to the batch (colour only)
   * @param {any} t @param {number} camX @param {number} camY @param {boolean} solid
   */
  const emit = (t, camX, camY, solid) => {
    const fy = Math.floor(camY) - Math.floor(camY * py), tc = loopT > 0 ? kit.time - Math.floor(kit.time / loopT) * loopT : kit.time;
    const ts = Math.floor(tc * STEP_HZ + 1e-6) / STEP_HZ;   // crests and leaning tops change in held steps
    for (let i = 0; i < count; i++) {
      const k = mRow[i], len = mLen[i], c = rowCol ? rowCol[k % nrc] : colors[mCol[i]];
      const x = Math.floor(wrapSpan(mX[i] + rowOff[k], rowP[k], camX, span, margin)), y = rowY[k] + fy;
      let w = len, h = 1, dx = 0;
      if (kind === 0) {
        const u = ts / mPer[i] + mPh[i], f = u - Math.floor(u);
        if (f >= 0.76) continue;                                             // gone
        if (f >= 0.62) { dx = len >> 2; w = (len + 1) >> 1; }                // going: half as long
        if (thick && len >= 6 && rowV[k] > 0.45) h = 2;                       // a near crest is two px tall
      } else if (kind === 1) h = len >= 5 ? 2 : 1;
      if (solid) t.rect(x + dx, y, w, h, c); else t.rect(x + dx, y, w, h, c, alpha);
      if (kind === 1 && len >= 3) {
        const lean = len >= 5 ? Math.round(swing(ts, TAU / mPer[i], mPh[i] * TAU, loopT > 0 ? loopT : 0) * 0.9) : 0;
        const c2 = rowCol ? c : colors[Math.min(colors.length - 1, mCol[i] + 1)];
        if (solid) t.rect(x + 1 + lean, y - 1, len - 2, 1, c2); else t.rect(x + 1 + lean, y - 1, len - 2, 1, c2, alpha);
      }
    }
  };
  const kit = {
    kind: 'plane', count, reactive: false, stat, rows, rowY, rowP, span, time: 0, air: !rigid, rigid, cover,
    bounds: Float32Array.of(-1e9, -1e9, 2e9, 2e9),   // wrapped round the view: always in range
    /** @param {number} dt @param {any} [ctx] LiveCtx (its clock, loop and wind) or nothing (own clock, o.loop, o.wind) */
    update(dt, ctx) {
      const T = ctx ? ctx.v[CLOOP] : o.loop ?? 0, wnd = windObj || (ctx && typeof o.wind !== 'number' ? ctx.wind : null);
      if (T !== loopT) resnap(T, wnd);
      kit.time = ctx ? ctx.v[CT] : kit.time + dt;
      if (T > 0) {
        const tt = kit.time - Math.floor(kit.time / T) * T;
        for (let k = 0; k < rows; k++) rowOff[k] = rowLoop[k] * tt;
        stat[0] = Math.abs(rowLoop[rows - 1]) * dt;
        return;
      }
      let w = windNum;
      if (wnd) { wnd.sample(ctx ? ctx.v[CCAMX] : 0, bY, OUT); w = OUT[0]; }
      w *= gain * dt;
      for (let k = 0; k < rows; k++) rowOff[k] += w * rowP[k];
      stat[0] = Math.abs(w * rowP[rows - 1]);
    },
    /** @param {any} fx r.fx @param {any} ctx LiveCtx */
    drawFx(fx, ctx) { if (!rigid) kit.drawAt(fx, ctx.v[CCAMX], ctx.v[CCAMY]); },
    /** Rigid mode: the marks into the G-buffer, behind the actors. @param {any} b r.batch @param {any} ctx LiveCtx @param {0|1} [pass] */
    draw(b, ctx, pass = 0) { if (rigid && pass === 0) kit.drawSolid(b, ctx.v[CCAMX], ctx.v[CCAMY]); },
    /** Draw as fx air for a camera (r.camera.x / y: float top-left of the view). @param {any} fx @param {number} camX @param {number} camY */
    drawAt(fx, camX, camY) {
      fx.style(ON);
      emit(fx, camX, camY, false);
      fx.style(OFF);
    },
    /** Rigid mode without a life manager: the marks into the batch for a camera. @param {any} b r.batch @param {number} camX @param {number} camY */
    drawSolid(b, camX, camY) {
      if (!SOLID) throw new Error('createPerspPlane: drawSolid needs { rigid: true }');
      b.style(SOLID);
      emit(b, camX, camY, true);
    },
    reset() { rowOff.fill(0); kit.time = 0; stat.fill(0); },
  };
  if (o.loop && o.loop > 0) resnap(o.loop, windObj);
  return kit;
}

// the reflection operator (any surface on any plane mirrors about a line): baked, or per frame as a live kit
export * from '../gfx/reflect.js';
