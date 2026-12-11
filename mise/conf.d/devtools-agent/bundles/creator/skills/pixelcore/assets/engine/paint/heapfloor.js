// @ts-check
// paint/heapfloor — SOFT HEAPS AS LIT FORMS, two painters for a PixelBuf:
//
//   heapFloor(pb, x, y, w, h, tones, o)   a floor of heaps SEEN FROM ABOVE, in bands from the horizon to the viewer.
//                                        form 'heap' (the default): overlapping bands of IRREGULAR HEAPS (lobes of
//                                        clearly unequal size, broken crests, small far away and big up close, no
//                                        straight seam, shade only in the valleys) — the one for a floor that fills a
//                                        third of the picture. form 'scallop' (only when asked for by name):
//                                        many thin rows of overlapping scallops with a lit rim, a flat body and a
//                                        dithered foot — only for a far, calm sea of mist seen at a very glancing
//                                        angle: over a large area its equal rows read as a mechanical pattern
//   heapMass(pb, o)                   ONE heaped soft mass on a level base: lobes of unequal size, a broken
//                                        crest, shaded in bands that follow the form (a lit crown, 4–5 steps, shade
//                                        in the valleys and under the base); form 'balls' = ball-normal facets
//
// The heaps and their bands are paint/heap.js (heapLobes, heapRow, paintHeap): use it directly for your own masses.
//
// Why bands: a deck of soft masses seen at a glancing angle reads by its rows of crests, like a sea. Concentric round lobes
// (a puff primitive scattered over the area) read as a carpet of bubbles seen from the side. Why normals: the key
// then lights the sun side of every lobe and leaves the far side and the undersides in half-tone, so the mass has a
// top, a flank and a belly without any shade in the albedo (the albedo carries only material steps: rim, body, foot).
// Both are baked: a function of the px and the seed, nothing moves, so they are rigid. To put moving marks on the
// crests, hand the result of heapFloor to fxkit/plane.js: createPerspPlane({ ...crestRows(sea), pFar, pNear }).
//
//   L.brush({ z: stack.planes[3].z, occ: 0 });
//   const sea = heapFloor(L, 0, 210, L.w, 130, [LAV[1], CREAM[2], CREAM[4], WHITE], { alt: [LAV[0], LAV[2], CREAM[3], WHITE], lightX: 1, seed: 3 });
//   heapMass(L, { x: 420, y: 208, w: 190, h: 70, tones: [LAV[2], CREAM[3], WHITE], seed: 8 });

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';
import { rampAt } from './tone.js';
import { ditherThreshold } from './dither.js';
import { quantNormal, SHAPE_N } from './surface.js';
import { heapLobes, heapRow, paintHeap, LOBE } from './heap.js';
import { massField, massRecipe } from './compose-field.js';
import { paintRecipe } from './compose-recipe.js';

/** @typedef {import('../gfx/pixelbuf.js').PixelBuf} PixelBuf */

const nb = (/** @type {number} */ v) => Math.round(v * 127 + 128);
const TILT = Object.freeze([0.4, 0.75]), ROUND = Object.freeze([0.35, 0.75]);

/**
 * @typedef {{ rows: number, count: number, lineY: Int16Array, crestY: Int16Array, v: Float32Array, lit: Uint32Array,
 *   body: Uint32Array, spark?: Uint32Array, horizonY: number, baseY: number, form?: string, lobes?: Float32Array, normals?: number }} HeapFloor
 *   rows bands, far → near · lineY the row each band's lobes stand on · crestY the row of its crests (lineY − most of
 *   the lobe height) · v 0 (horizon) … 1 (base) · lit / body / spark the rim, body and sparkle colour of each band · count px written ·
 *   form 'heap': lobes = every lobe (heap.js LOBE floats each; its `group` is the band) · normals px that carry one
 */

/**
 * A FLOOR OF HEAPS seen from above, in the rect (x, y, w, h): y is the horizon row, y + h the edge nearest the viewer.
 * `tones` = [foot, body, rim, sparkle] from your ramps (dark → light; 3 entries: sparkle = rim). Band k stands on the
 * row y + h · (k / n)^pack and paints down to the crest line of band k + 1, so near bands overlap far ones like
 * rows of waves. Per band: lobes `lobe` px wide and `rise` px high ([far, near]), jittered, never a ruled comb.
 *   rim      the top `rim` share of a lobe's height (≥ 1 px), on the side that faces `lightX` (0 = all round), with the
 *            lobe's own normal (up and outward), so the key picks out the sun side of every crest
 *   body     flat, facing the viewer
 *   foot     the lowest `foot` share of the band, facing down, joined to the body by a `dither` px ordered-dither seam
 *   sparkle  2 px dashes on a share of the crest tops, in the lightest tone (tone on tone with the rim)
 * `alt` = a second set of tones for every other band (two neighbouring bands then differ in hue as well as value);
 * `far` = tones for the bands nearest the horizon (the first `farShare` of v), already pulled toward the haze.
 * Solves: any floor of soft masses seen from above: a fog-filled valley from a ridge, a sea of mist, snow fields, dunes.
 *
 * FORM 'heap' (o.form): the floor as overlapping rows of IRREGULAR HEAPS instead of rows of scallops — what a
 * floor of heaps that fills the lower third of a picture needs. Each band is a row of lobes of clearly unequal size
 * (`lobe` = [far, near] MEAN width in px, each lobe 0.45–1.6 × that; small lobes in the cusps and on the shoulders:
 * a broken crest), standing on a line that wanders, rising over the row behind it (`rise` × the gap), so no seam is
 * a straight row and what shows of a lobe is its cap, wider than tall. Size and tone change toward the horizon lobe by lobe: `far` tones are taken by whole lobes, more of
 * them the nearer the horizon (round `farShare`), `alt` by a share of the lobes anywhere — never a strip boundary.
 * Every px carries a normal: bands that follow each lobe (a lit crown toward `light`, `steps` values, the shade band
 * only in the valleys where the next lobe or the next band stands in front; heap.js paintHeap). Albedo: the rim tone
 * on the crown band, the foot tone on the two valley bands, the body between; hard stepped borders, no dither, no single
 * px. The far band's crests ARE the horizon: nothing is painted above them (the rect's top rows stay empty between
 * the crests, so the sky or a haze band shows there: no stripe at the horizon).
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {ArrayLike<number>} tones [foot, body, rim, sparkle?]
 * @param {{ form?: 'scallop' | 'heap' | 'field', bands?: number, pack?: number, lobe?: ArrayLike<number>, rise?: ArrayLike<number> | number, rim?: number, foot?: number,
 *   dither?: number, sparkle?: number, lightX?: number, alt?: ArrayLike<number> | null, far?: ArrayLike<number> | null,
 *   farShare?: number, seed?: number, light?: ArrayLike<number>, steps?: number, altShare?: number, crest?: number,
 *   unequal?: number, crease?: number, tilt?: ArrayLike<number>, depth?: number, spacing?: number, cusp?: number, own?: number }} [o]
 *   form 'heap' (the default; 'scallop' = the rows of scallops) · 'scallop': bands (h / 11, 3 … 28) · pack 1.8 (as createPerspPlane's rows) · lobe [9, 46] px · rise [2, 14] px (never more
 *   than the gap to the band behind) · rim 0.3 · foot 0.4 · dither 3 px (0 = a hard seam) · sparkle 0.1 · lightX −1 | 0 | 1 (0) · farShare 0.3
 *   form 'heap': bands = rows of lobes (from the lobe sizes: one every `spacing` 0.3 of the mean lobe width at its depth) ·
 *   pack 1.25 (how the size grows from the horizon to the base) · lobe [14, 104] px mean width far / near · rise 1.5 (× the
 *   gap to the row behind: > 1 = the rows overlap) · rim 1 / foot 2 (bands in the rim / foot tone; 0 = body) · light direction
 *   TOWARD the key ([lightX × 0.5 − 0.2, −1]) · steps 5 · altShare 0.35 (alt tones lie in slow patches) · crest 0.7 small lobes per lobe · cusp 0.5 · unequal 0.3 ·
 *   crease 0.55 ·
 *   sparkle 0 · farShare 0.3 · depth 0.5 · tilt (signed normal length per band)
 *   form 'field': the same floor as a PRESET over the general primitives (a receding field of soft masses, compose-field.js):
 *   shade = the share of each mass that lies in shade · bands = the steps size and contrast fall off in · lobe [w, h]
 *   of a mass at full size · thin · lobes (every default is massRecipe's and fieldOn's own: the preset adds no number) ·
 *   ramp (else built from tones) · returns { rows, count, horizonY, baseY, form, field } plus lineY, crestY, v, lit,
 *   body per size band, so crestRows() and every row-driven kit take it. This path IS compose-field.js massField, the
 *   general entry with no subject in its name: new work calls massField directly
 * @returns {HeapFloor}
 */
export function heapFloor(pb, x, y, w, h, tones, o = {}) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (!tones || tones.length < 3) throw new Error('heapFloor: tones needs [foot, body, rim] (and an optional sparkle tone)');
  if (/** @type {any} */ (o).form === 'field') {
    // THE FLOOR AS A PRESET: a field (compose-field.js fieldOn) of soft masses (massRecipe) on a plane that runs to the
    // rect's top row. `shade` = the width of every mass's shade side, `bands` = the clear steps its size and contrast
    // fall off in, `lobe` [w, h] = a mass at full size (px as at 640 × 360), `spacing` × that = the gap between masses.
    // It IS compose-field.js massField (the general, subject-free entry: call that one in new work); the result is
    // crestRows-compatible (lineY, crestY, v, lit, body per size band).
    const X = /** @type {any} */ (o), ramp = X.ramp ?? [tones[0], tones[1], tones[1], tones[2], tones[2]], size = X.lobe && X.lobe.length === 2 ? X.lobe : undefined;
    return /** @type {any} */ (massField(pb, x, y, w, h, { ramp, body: 2, ground: 1, edge: 'soft', shade: X.shade, lit: X.lit, light: o.light, size, lobes: X.lobes, tilt: X.tilt,
      props: X.props, seed: o.seed ?? 0, bands: o.bands, minDist: X.minDist, scale: X.size, contrast: X.contrast, thin: X.thin, unit: X.unit, density: X.density }));
  }
  if (o.form === undefined || o.form === 'heap') return heapRows(pb, x, y, w, h, tones, o);
  if (o.form !== 'scallop') throw new Error(`heapFloor: unknown form '${o.form}' (heap, scallop)`);
  // px defaults are as at 640 × 360 and scale with the frame the buffer is baked for (core/scale.js; `unit` pins it)
  const SC = scaleOf(/** @type {any} */ (o).unit ?? pb);
  const seed = o.seed ?? 0, n = Math.max(1, Math.round(o.bands ?? Math.min(28, Math.max(3, h / (11 * SC.k))))), pack = o.pack ?? 1.8;
  const lobe = o.lobe ?? [SC.px(9, 4), SC.px(46, 8)], rise = o.rise ?? [SC.px(2, 2), SC.px(14, 4)], rimS = o.rim ?? 0.3, foot = o.foot ?? 0.4, dw = o.dither ?? 3;
  const sparkle = o.sparkle ?? 0.1, lightX = Math.sign(o.lightX ?? 0), alt = o.alt ?? null, far = o.far ?? null, farShare = o.farShare ?? 0.3;
  const lineY = new Int16Array(n), crestY = new Int16Array(n), vv = new Float32Array(n), lit = new Uint32Array(n), bodyC = new Uint32Array(n), spark = new Uint32Array(n);
  const W = Math.max(0, w), top = new Int16Array(n * W), lu = new Int8Array(n * W), hk = new Float32Array(n);
  // 1. every band's crest line and the lobe that owns each column of it
  for (let k = 0; k < n; k++) {
    const v = n > 1 ? k / (n - 1) : 1, ly = y + Math.round(h * Math.pow(k / n, pack)), prev = k > 0 ? lineY[k - 1] : y;
    const Wk = Math.max(4, lobe[0] + (lobe[1] - lobe[0]) * v);
    const Rk = k === 0 ? Math.min(rise[0], 2) : Math.min(rise[0] + (rise[1] - rise[0]) * v, Math.max(1, ly - prev));
    const offk = hash2(k, 0, seed) * Wk;
    vv[k] = v; lineY[k] = ly; hk[k] = Rk; crestY[k] = Math.max(y, ly - Math.round(Rk * 0.6));
    for (let i = 0; i < W; i++) {
      const lx = x + i;
      let best = 0, bu = 0;
      // two sizes of lobe: the big ones meet near the line (deep cusps: a scalloped edge, not a wavy one), half-size
      // ones stand in the gaps, so no stretch of the crest is a ruled line
      for (let oc = 0; oc < 2; oc++) {
        const Wo = oc ? Wk * 0.5 : Wk, c0 = Math.floor((lx + offk) / Wo), amp = oc ? 0.5 : 1;
        for (let c = c0 - 1; c <= c0 + 1; c++) {
          const ctr = (c + 0.5 + (hash2(c, k, seed + 1 + oc * 10) - 0.5) * 0.5) * Wo - offk, hwid = Wo * (0.5 + 0.2 * hash2(c, k, seed + 2 + oc * 10));
          const ul = (lx + 0.5 - ctr) / hwid;
          if (ul <= -1 || ul >= 1) continue;
          const hh = amp * (0.5 + 0.5 * hash2(c, k, seed + 3 + oc * 10)) * Math.sqrt(1 - ul * ul);
          if (hh > best) { best = hh; bu = ul; }
        }
      }
      top[k * W + i] = Math.max(y, ly - Math.round(Rk * best));
      lu[k * W + i] = best > 0 ? Math.max(-127, Math.min(127, Math.round(bu * 127))) || 1 : 0;      // 0 = no lobe here
    }
  }
  // 2. paint far → near: each band from its crest down to the next band's crest
  const nx0 = pb.nx, ny0 = pb.ny, yEnd = y + h;
  let count = 0;
  for (let k = 0; k < n; k++) {
    const T = far && vv[k] < farShare ? far : alt && (k & 1) ? alt : tones;
    const cFoot = rampAt(T, 0), cBody = rampAt(T, 1), cRim = rampAt(T, 2), cSpark = rampAt(T, 3);
    const rimPx = Math.max(1, Math.round(hk[k] * rimS));
    lit[k] = cRim; bodyC[k] = cBody; spark[k] = cSpark;
    for (let i = 0; i < W; i++) {
      const t0 = top[k * W + i], t1 = k < n - 1 ? Math.min(yEnd, top[(k + 1) * W + i]) : yEnd, Th = t1 - t0, px = x + i;
      if (Th <= 0) continue;
      const q = lu[k * W + i], ul = q / 127, footAt = Th * (1 - foot);
      const onRim = q !== 0 && (lightX === 0 || ul * lightX > -0.35);
      for (let py = t0; py < t1; py++) {
        const d = py - t0;
        let c = cBody, nx = 0, ny = 0;
        if (d < rimPx && onRim) {
          quantNormal(ul * 0.75, -Math.sqrt(1 - ul * ul) * 0.75, 8, TILT);
          nx = SHAPE_N.nx; ny = SHAPE_N.ny;
          c = d === 0 && sparkle > 0 && Math.abs(ul) < 0.4 && hash2(px >> 1, k, seed + 7) < sparkle ? cSpark : cRim;
        } else if (Th > 2 && foot > 0) {
          const f = dw > 0 ? (d - footAt) / dw + 0.5 : d >= footAt ? 1 : 0;
          if (f >= 1 || (f > 0 && f > ditherThreshold(px, py))) { c = cFoot; ny = 0.4; }
        }
        pb.nx = nb(nx); pb.ny = nb(ny); pb.put(px, py, c); count++;
      }
    }
  }
  pb.nx = nx0; pb.ny = ny0;
  return { rows: n, count, lineY, crestY, v: vv, lit, body: bodyC, spark, horizonY: y, baseY: yEnd };
}

/** signed normal lengths of the sea's bands: every band carries a normal (a plane that is mostly sea is a lit plane) */
const SEA_TILT = Object.freeze([
  Object.freeze([0.75, 0.25, -0.55]), Object.freeze([0.78, 0.42, 0.14, -0.55]), Object.freeze([0.8, 0.52, 0.26, -0.22, -0.62]),
  Object.freeze([0.82, 0.58, 0.34, 0.12, -0.28, -0.66]),
]);

/**
 * heapFloor({ form: 'heap' }): see heapFloor. @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w
 * @param {number} h @param {ArrayLike<number>} tones @param {any} o @returns {HeapFloor}
 */
function heapRows(pb, x, y, w, h, tones, o) {
  const seed = o.seed ?? 0, pack = o.pack ?? 1.25;
  const SC = scaleOf(/** @type {any} */ (o).unit ?? pb);                  // px defaults scale with the frame
  const lobe = o.lobe ?? [SC.px(14, 6), SC.px(104, 16)], riseK = typeof o.rise === 'number' ? o.rise : 1.5, far = o.far ?? null, alt = o.alt ?? null;
  const farShare = o.farShare ?? 0.3, altShare = alt ? o.altShare ?? 0.35 : 0, steps = Math.max(3, Math.min(6, Math.round(o.steps ?? 5)));
  const light = o.light ?? [Math.sign(o.lightX ?? 0) * 0.5 - (o.lightX ? 0 : 0.2), -1];
  /** @type {ArrayLike<number>[]} */ const sets = [tones];
  const iAlt = alt ? sets.push(alt) - 1 : 0, iFar = far ? sets.push(far) - 1 : 0;
  // the rows of lobes, far → near: each `spacing` of the mean lobe width at its depth under the one behind it, so what
  // shows of a lobe is its cap (wider than tall); `bands` (when given) rescales the spacing to that many rows
  const meanAt = (/** @type {number} */ yy) => lobe[0] + (lobe[1] - lobe[0]) * Math.pow(Math.min(1, Math.max(0, (yy - y) / h)), pack);
  /** @type {number[]} */ const lines = [];
  let sp = o.spacing ?? 0.3;
  for (let pass = 0; pass < 4; pass++) {
    lines.length = 0;
    for (let yy = y + Math.max(2, lobe[0] * sp); yy < y + h + lobe[1] * 0.9 && lines.length < 64; yy += Math.max(2.5, meanAt(yy) * sp)) lines.push(yy);
    if (!o.bands || lines.length === Math.round(o.bands)) break;
    sp *= lines.length / Math.round(o.bands);
  }
  const n = lines.length;
  const lineY = new Int16Array(n), crestY = new Int16Array(n), vv = new Float32Array(n), lit = new Uint32Array(n), bodyC = new Uint32Array(n), spark = new Uint32Array(n);
  /** @type {number[]} */ const L = [];
  for (let k = 0; k < n; k++) {
    const ly = Math.round(lines[k]), gap = k > 0 ? lines[k] - lines[k - 1] : lines[0] - y, v = Math.min(1, Math.max(0, (ly - y) / h));
    const mean = meanAt(ly), rise = k === 0 ? gap : gap * riseK, sd = seed + k * 97;
    lineY[k] = ly; vv[k] = v; crestY[k] = Math.max(y, Math.round(ly - rise * 0.55));
    const from = L.length;
    heapRow({ x0: x, x1: x + w, y: ly, width: [Math.max(4, mean * 0.45), mean * 1.6], rise: [rise * 0.45, rise], crest: o.crest ?? 0.7, cusp: o.cusp ?? 0.5,
      unequal: o.unequal ?? 0.3, wander: k === 0 ? 0 : gap * 0.35, group: k, seed: sd, out: L,
      // tone by whole lobes: far tones the nearer the horizon the more often, alt tones on a share anywhere
      set: (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ i) => {
        if (far) { const t = v / Math.max(1e-3, farShare), p = t <= 0.4 ? 1 : t >= 1.6 ? 0 : 1 - (t - 0.4) / 1.2; if (hash2(i, 41, sd) < p) return iFar; }
        // alt tones by whole lobes inside slow patches (drifts of another tone), with a ragged edge: never a patchwork
        return alt && valueNoise(cx / (lobe[1] * 2.2), cy / (lobe[1] * 0.9), seed + 43) + (hash2(i, 42, sd) - 0.5) * 0.16 > 1 - altShare * 1.15 ? iAlt : 0;
      } });
    // row 0 is the horizon: no lobe of it may stand above the rect
    if (k === 0) for (let q = from; q < L.length; q += LOBE) if (L[q + 1] - L[q + 3] * 1.12 < y) L[q + 1] = y + L[q + 3] * 1.12;
    const T = far && v < farShare * 0.7 ? far : tones;
    lit[k] = rampAt(T, 2); bodyC[k] = rampAt(T, 1); spark[k] = rampAt(T, 3);
  }
  const lobes = new Float32Array(L);
  const st = paintHeap(pb, lobes, { tones, sets, clip: [x, y, x + w, y + h], light, depth: o.depth ?? 0.5, steps, tilt: o.tilt ?? SEA_TILT[steps - 3],
    rim: o.rim === undefined ? 1 : Math.round(o.rim), shade: o.foot === undefined ? 2 : Math.round(o.foot), mass: 0, under: 0, own: o.own ?? 0.92,
    crease: o.crease ?? 0.55, creaseDepth: 0.55, wobble: 0.05, solid: 'group', sparkle: o.sparkle ?? 0, seed });
  return { rows: n, count: st.count, lineY, crestY, v: vv, lit, body: bodyC, spark, horizonY: y, baseY: y + h, form: 'heap', lobes, normals: st.normals };
}

/**
 * The rows and colours that put moving marks ON THE CRESTS of a painted floor of heaps, tone on tone: spread the result
 * into createPerspPlane (fxkit/plane.js) — `rowY` = each band's crest row, `marks.rowColors` = that band's own rim
 * tone (`tone: 'spark'` = its sparkle tone, ONE STEP LIGHTER than the rim: the marks then show on the lit crests too;
 * or `color` for all), kind 'crest'. Marks never sit in a colour the plate does not hold there. Bands thinner than
 * `minGap` px (the crowd at the horizon) are left out. The defaults are sized to be SEEN at 640 × 360: 12 marks a row,
 * 4–12 px long (2 px dashes, 5 a row, do not show); `thick` makes the near ones 2 px tall.
 * @param {HeapFloor} sea @param {{ color?: number, tone?: 'rim' | 'spark', minGap?: number, count?: number, len?: [number, number], thick?: boolean }} [o]
 *   tone 'rim' · minGap 3 px · count marks in one span (12 per row) · len [far, near] px ([4, 12]) · thick (false)
 * @returns {{ horizonY: number, baseY: number, rowY: Int16Array, marks: { kind: 'crest', count: number, rowColors: Uint32Array, len: [number, number], thick: boolean } }}
 */
export function crestRows(sea, o = {}) {
  const minGap = o.minGap ?? 3, tone = o.tone === 'spark' && sea.spark ? sea.spark : sea.lit;
  /** @type {number[]} */ const keep = [];
  for (let k = 0; k < sea.rows; k++) {
    const yk = sea.crestY[k];
    if (yk <= sea.horizonY || yk >= sea.baseY) continue;
    if (keep.length && yk - sea.crestY[keep[keep.length - 1]] < minGap) continue;
    keep.push(k);
  }
  const rowY = new Int16Array(keep.length), rowColors = new Uint32Array(keep.length);
  for (let i = 0; i < keep.length; i++) { rowY[i] = sea.crestY[keep[i]]; rowColors[i] = o.color ?? tone[keep[i]]; }
  return { horizonY: sea.horizonY, baseY: sea.baseY, rowY, marks: { kind: /** @type {'crest'} */ ('crest'), count: o.count ?? Math.max(1, keep.length * 12), rowColors, len: o.len ?? [scaleOf().px(4, 2), scaleOf().px(12, 4)], thick: !!o.thick } };
}

/**
 * ONE HEAPED MASS standing on a level base; (x, y) = the middle of its base line, w its width, h its height.
 * FORM 'heap' (the default): an irregular heap (heap.js heapLobes) — a few big lobes of clearly unequal size under an
 * arch (taller in the middle, leaned by `lean`), small and middling bumps round the rim of each, behind it (a broken
 * outline, a calm inside), a row along the base that joins them. Each px belongs to the lobe that stands in front there and is shaded in BANDS THAT
 * FOLLOW THE FORM: a lit crown on the side toward `light`, `steps` values down each lobe, the shade band only in the
 * valleys where another lobe stands in front and under the base — one soft mass with a lit crown, lit from wherever
 * the key is within a quarter turn of `light`. No ring × sector facets (form 'balls': every px
 * the ball normal of its lobe in `facets` × `tilt` cells, which reads as a heap of low-poly balls over ~40 px).
 * Albedo: `tones` = [belly, body, rim]; the body tone everywhere, the rim tone on the crown band (`rim` 0 = none), the
 * belly tone only with `belly` > 0 (the lowest share of the height, dithered seam: a denser, greyer base as MATERIAL —
 * leave it 0 where the engine's light reaches the layer, the normals already darken the underside) or with `shade`
 * > 0 (that many of the lowest BANDS in the belly tone: a darker tone in the valleys as material, for a layer the key
 * barely reaches).
 * Solves: any one soft mass that stands on a level base: a bank of vapour, steam or dust, a snow drift, a heap of wool.
 * @param {PixelBuf} pb
 * @param {{ x: number, y: number, w: number, h: number, tones: ArrayLike<number>, form?: 'heap' | 'balls', lobes?: number, lean?: number,
 *   rim?: number, light?: ArrayLike<number>, belly?: number, dither?: number, tilt?: ReadonlyArray<number>, facets?: number, seed?: number,
 *   steps?: number, shade?: number, crest?: number, spread?: number, mass?: number, under?: number, crease?: number,
 *   depth?: number, unequal?: number }} o
 *   lobes big lobes (w / (0.55 h), 2 … 12; 'balls': 3 … 12) · lean −1..1 (0) · rim 0.3 (any value > 0 = the
 *   crown band; 'balls': the share of a lobe's radius) · light: direction TOWARD the key ([-0.5, -1]) · belly 0 · dither
 *   px of the belly seam (2) · steps 5 · shade 0 · crest bumps round the rim of each big lobe (4.5) · spread 0..1 how far a lobe's
 *   crown turns toward its own side of the mass (0) · mass 0..1 how much a px's place in the WHOLE mass sets its band (0.35) · under share of h over the base that turns under
 *   (0.16) · crease 0..1 share of a lobe's visible cap that falls toward the shade over the lobe in front (0.4) · depth 0.5 · unequal 0.3 · tilt: 'heap' = signed normal length per band ([0.8, 0.46, 0,
 *   −0.44, −0.72] for 5: the middle band faces the viewer), 'balls' = [0.35, 0.75] · facets 8 ('balls')
 *   surface: true = the mass as ONE instance of compose-field.js massRecipe (soft) in the same box: a preset over the
 *   primitives (`detail`, `lit`, `props` pass through; `ramp` else the tones). Without it, the painter described above.
 * @returns {number} px written
 */
export function heapMass(pb, o) {
  const tones = o.tones;
  if (!tones || tones.length < 2) throw new Error('heapMass: tones needs [belly, body, rim]');
  if (/** @type {any} */ (o).surface) {
    // THE SAME MASS AS A PRESET: one instance of compose-field.js massRecipe (soft) standing on (x, y), w × h
    const X = /** @type {any} */ (o), ramp = X.ramp ?? (tones.length >= 3 ? tones : [tones[0], tones[0], tones[1]]);
    const rec = massRecipe({ ramp, body: X.body, edge: 'soft', lobes: o.lobes, shade: X.shadeShare, lit: X.lit, light: o.light, props: X.props ?? (pb.matId || undefined), lean: 0, sag: 0 });
    return paintRecipe(pb, rec, null, { x: o.x, y: Math.round(o.y), w: o.w, h: o.h }, { detail: X.detail ?? 1, seed: o.seed ?? 0, unit: X.unit }).px;
  }
  if (o.form === 'balls') return heapBalls(pb, o);
  if (o.form !== undefined && o.form !== 'heap') throw new Error(`heapMass: unknown form '${o.form}' (heap, balls)`);
  const X = o.x, Y = Math.round(o.y), w = o.w, h = o.h, seed = o.seed ?? 0, steps = Math.max(3, Math.min(6, Math.round(o.steps ?? 5)));
  const light = o.light ?? [-0.5, -1];
  const lobes = heapLobes({ x: X, y: Y, w, h, lobes: o.lobes, lean: o.lean, crest: o.crest, spread: o.spread, light, unequal: o.unequal, seed });
  const st = paintHeap(pb, lobes, { tones, clip: [X - w / 2, Y - Math.ceil(h), X + w / 2 + 1, Y], light, depth: o.depth ?? 0.5, steps,
    tilt: /** @type {any} */ (o.tilt) ?? CUM_TILT[steps - 3], rim: (o.rim ?? 0.3) > 0 && tones.length > 2 ? 1 : 0, shade: o.shade ?? 0, mass: o.mass ?? 0.35, topEdge: 2,
    under: h * (o.under ?? 0.16), base: Y, crease: o.crease ?? 0.4, creaseDepth: 0.42, solid: 'column', belly: (o.belly ?? 0) > 0 ? Y - h * (o.belly ?? 0) : Infinity,
    dither: o.dither ?? 2, seed });
  return st.count;
}

/** signed normal lengths of a heaped mass's bands: the middle band faces the viewer */
const CUM_TILT = Object.freeze([
  Object.freeze([0.75, 0, -0.6]), Object.freeze([0.8, 0.4, 0, -0.62]), Object.freeze([0.8, 0.46, 0, -0.44, -0.72]),
  Object.freeze([0.82, 0.56, 0.28, 0, -0.44, -0.72]),
]);

/**
 * heapMass({ form: 'balls' }): the mass as ball-normal facets. @param {PixelBuf} pb @param {any} o @returns {number}
 */
function heapBalls(pb, o) {
  const tones = o.tones;
  if (!tones || tones.length < 2) throw new Error('heapMass: tones needs [belly, body, rim]');
  const seed = o.seed ?? 0, w = o.w, h = o.h, X = o.x, Y = Math.round(o.y), lean = o.lean ?? 0, rimS = o.rim ?? 0.3;
  const nBig = Math.max(3, Math.min(12, Math.round(o.lobes ?? w / (h * 0.55)))), nTop = Math.round(nBig * 1.5);
  const nBase = Math.max(3, Math.round(w / (h * 0.45))), N = nBig + nTop + nBase;
  const L = new Float32Array(N * 4);                                        // cx, cy, rx, ry
  const arch = (/** @type {number} */ u) => { const q = Math.min(1, Math.max(0, u + lean * 0.25 * Math.sin(Math.PI * u))); return Math.pow(Math.sin(Math.PI * q), 0.7); };
  for (let k = 0; k < N; k++) {
    // three tiers: big lobes under the arch, small ones heaped along its top, and a row that sits ON the base line and
    // overlaps from end to end (so the mass is one piece however the others fall)
    const tier = k < nBig ? 0 : k < nBig + nTop ? 1 : 2, i = tier === 0 ? k : tier === 1 ? k - nBig : k - nBig - nTop;
    const m = tier === 0 ? nBig : tier === 1 ? nTop : nBase;
    const u = (i + 0.5 + (hash2(k, 1, seed) - 0.5) * (tier === 2 ? 0.3 : 0.6)) / m, e = arch(u);
    const r = tier === 0 ? h * (0.28 + 0.2 * hash2(k, 2, seed)) * (0.5 + 0.5 * e) : tier === 1 ? h * (0.13 + 0.1 * hash2(k, 2, seed)) * (0.6 + 0.4 * e)
      : h * (0.2 + 0.1 * hash2(k, 2, seed)) * (0.55 + 0.45 * e);
    const ry = Math.max(2, r), rx = tier === 2 ? Math.max(r * 1.3, (w / nBase) * 0.8) : Math.max(2, r * 1.25);
    const lift = tier === 0 ? ry * 0.5 + e * Math.max(0, h - ry * 1.5) * (0.25 + 0.6 * hash2(k, 3, seed)) : tier === 1 ? e * (h - ry) * (0.6 + 0.4 * hash2(k, 3, seed)) : ry * 0.4;
    L[k * 4] = Math.min(X + w / 2 - rx, Math.max(X - w / 2 + rx, X - w / 2 + u * w)); L[k * 4 + 1] = Y - Math.min(h - ry, lift); L[k * 4 + 2] = Math.min(rx, w / 2); L[k * 4 + 3] = ry;
  }
  const li = o.light ?? [-0.5, -1], ll = Math.hypot(li[0], li[1]) || 1, lx = li[0] / ll, ly = li[1] / ll;
  const tilt = o.tilt ?? ROUND, facets = o.facets ?? 8, belly = o.belly ?? 0, dw = o.dither ?? 2;
  const cBelly = rampAt(tones, 0), cBody = rampAt(tones, 1), cRim = rampAt(tones, 2);
  const x0 = Math.max(0, Math.floor(X - w / 2)), x1 = Math.min(pb.w - 1, Math.ceil(X + w / 2)), y0 = Math.max(0, Y - Math.ceil(h)), nx0 = pb.nx, ny0 = pb.ny;
  let n = 0;
  for (let px = x0; px <= x1; px++) {
    const base = Y - ((valueNoise(px * 0.07, 3.1, seed) * 2.5) | 0);                 // a level base with a 1–2 px ragged lift
    let open = false;                                                                // under the silhouette's top: holes are filled
    for (let py = y0; py < base && py < pb.h; py++) {
      let best = 0, bx = 0, by = 0, bd = 0;
      for (let k = 0; k < N; k++) {
        const dx = (px + 0.5 - L[k * 4]) / L[k * 4 + 2], dy = (py + 0.5 - L[k * 4 + 1]) / L[k * 4 + 3], d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const hh = L[k * 4 + 3] * Math.sqrt(1 - d2) + (k >= nBig && k < nBig + nTop ? 0.35 * L[k * 4 + 3] : 0);      // the small lobes sit in front
        if (hh > best) { best = hh; bx = dx; by = dy; bd = d2; }
      }
      if (best <= 0 && !open) continue;
      open = true;
      let c = cBody;
      if (best <= 0) { SHAPE_N.nx = 0; SHAPE_N.ny = 0; }                             // a gap between lobes inside the mass: flat body
      else {
        quantNormal(bx, by, facets, tilt, true);
        if (rimS > 0 && bd > (1 - rimS) * (1 - rimS) && bx * lx + by * ly > 0.55 * Math.sqrt(bd)) c = cRim;
      }
      if (belly > 0) {
        const f = dw > 0 ? (py - (Y - h * belly)) / dw + 0.5 : py >= Y - h * belly ? 1 : 0;
        if (f >= 1 || (f > 0 && f > ditherThreshold(px, py))) c = cBelly;
      }
      pb.nx = nb(SHAPE_N.nx); pb.ny = nb(SHAPE_N.ny); pb.put(px, py, c); n++;
    }
  }
  pb.nx = nx0; pb.ny = ny0;
  return n;
}
