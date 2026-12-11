// @ts-check
// paint/compose-field — A RECEDING FIELD OF FORMS: any recipe (compose-recipe.js) repeated over a surface that runs
// into the depth, so that it reads as a field of that thing and not as rows of stamps.
//
//   const ground = formPlane({ origin: [S.fx(0.5), S.h], horizon: S.fy(0.4), pitch: 60 });
//   const mass   = massRecipe({ ramp, edge: 'soft', shade: 0.4 });          // or any recipe of your own
//   fieldOn(layer, ground, shapeRect(0, S.fy(0.4), S.w, S.fy(0.6)), mass, { minDist: S.px(46), bands: 4, z: 0.7 });
//
// What makes it read (each one is an option, none is a subject):
//   · places are spaced in the SURFACE's own px (scatter.js scatterSurface), so they crowd toward the horizon and
//     never fall on equal rows
//   · size falls off in CLEAR BANDS: the drawn size k of the surface is cut into `bands` steps, every instance of a
//     band is drawn at that band's size (× its own proportions), so the eye counts depth planes
//   · contrast falls off with them: a far band uses fewer steps of the ramp (compose-recipe.js rampContrast), and
//     less detail, so far instances are two or three flat values
//   · every instance is its own variation of the recipe; a thing whose shade side has real width (massRecipe's
//     `shade`) keeps that width at every size, because it is a share of the form
//   · far → near, each band a little nearer in depth, so near ones stand in front of far ones
//
// massField is the whole thing in one call for the commonest case: a ground that runs to a horizon, covered in masses
// (any floor seen from above: drifts, low growth, broken stone, a plain of boulders, vapour). It
// returns the rows a row-driven kit needs (fxkit/plane.js createPerspPlane, live row drifts): each band's foot row,
// crest row and tones.
//
// massRecipe is the general soft-or-hard mass such fields are usually made of (heaps, mounds, clumps, blocks, drifts):
// one outline, a round form whose band limits you set, lobes or cut faces by detail. By ramp and options alone it is
// vapour, foliage, snow, rubble or rock; it is also a worked example of a recipe.

import { hash2 } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';
import { OCC_CAST } from '../gfx/pixelbuf.js';
import { scatterSurface } from './scatter.js';
import { shapeBlob, shapeLobes, shapeOp, shapeRect } from './form-shape.js';
import { formRound, formRelief, formFacet, formPlane } from './form-frame.js';
import { paintSurface } from './form-surface.js';
import { bandShare } from './surface.js';
import { patternOf, patternSum } from './form-material.js';
import { createRecipe, stampSet } from './compose-recipe.js';

/** @typedef {import('./form-material.js').Pattern} Pattern */
/** @typedef {import('./compose-recipe.js').Recipe} Recipe */

/**
 * A PATTERN that steps the tone by which way the form faces: px whose normal faces `light` go `lit` steps up, px that
 * face away go `shade` steps down, the rest stay on the body. Because a round or ridged form has ONE normal per band,
 * the tones lie in the form's own bands. For surfaces whose colour (not only their brightness) changes from the lit
 * side to the shade side, for an unlit surface, and for far planes that must hold their form under haze.
 * @param {{ light?: ArrayLike<number>, lit?: number, shade?: number, hi?: number, lo?: number }} [o] light: direction
 *   TOWARD the light ([-0.5, -1]) · lit / shade: whole steps (1 / 1) · hi / lo: how squarely a px must face toward /
 *   away (0.4 / −0.25, as the dot of its normal with the light)
 * @returns {Pattern}
 */
export function facingPattern(o = {}) {
  const l = o.light ?? [-0.5, -1], ll = Math.hypot(l[0], l[1]) || 1, lx = l[0] / ll, ly = l[1] / ll;
  const lit = Math.round(o.lit ?? 1), shade = Math.round(o.shade ?? 1), hi = o.hi ?? 0.4, lo = o.lo ?? -0.25;
  return (F) => { const d = F.nx * lx + F.ny * ly; return d > hi ? lit : d < lo ? -shade : 0; };
}

/**
 * Band limits for a round form BY AREA: the limits (form-frame.js formRound `cut`) at which `lit` of the shape's px
 * fall in the lit cap and `shade` of them in the shade band. A thing that stands on its foot hides most of its
 * underside, so a fixed limit leaves the shade band a sliver; measured on the px that are really there, the shade
 * side has the width asked for at any size, outline and light direction.
 * @param {import('./form-shape.js').Shape} shape @param {ArrayLike<number>} box the round form's box @param {boolean} dome
 * @param {ArrayLike<number>} light @param {number} frontal @param {number} lit @param {number} shade @param {boolean} four
 * @returns {number[]}
 */
function areaCuts(shape, box, dome, light, frontal, lit, shade, four) {
  const ll = Math.hypot(light[0], light[1]) || 1, lx = light[0] / ll, ly = light[1] / ll;
  const cx = box[0] + box[2] / 2, rx = Math.max(1, box[2]) / 2, cy = dome ? box[1] + box[3] : box[1] + box[3] / 2, ry = dome ? Math.max(1, box[3]) : Math.max(1, box[3]) / 2;
  /** @type {number[]} */ const v = [];
  const st = shape.w * shape.h > 6000 ? 2 : 1;
  for (let j = 0; j < shape.h; j += st) for (let i = 0; i < shape.w; i += st) {
    if (!shape.m[j * shape.w + i]) continue;
    const a = (shape.x + i + 0.5 - cx) / rx, b = (shape.y + j + 0.5 - cy) / ry;
    if (a * a + b * b > 1 || (dome && b > 0)) continue;
    v.push(bandShare(a, b, lx, ly, frontal));
  }
  v.sort((p, q) => p - q);
  const n = v.length, q = (/** @type {number} */ f) => (n ? v[Math.min(n - 1, Math.max(0, Math.floor(f * n)))] : f);
  return four ? [q(lit * 0.6), q(lit + (1 - shade - lit) * 0.5), q(1 - shade)] : [q(lit), q(1 - shade)];
}

/**
 * A MASS as a recipe: one outline standing on its foot, rounded in bands toward the light.
 *   edge 'soft'  an outline of lobes, a dome behind and `lobes` smaller domes heaped in front of it, each with its own
 *                lit cap and shade side (the valleys between them take the shade)
 *   edge 'hard'  an organic outline with a chipped edge; near, relief from the outline cut into flat faces with cracks;
 *                far, three flat value planes
 * `shade` is the share of every form's px that lies in shade, `lit` the share of its lit cap, measured on the px that
 * are really there: the shade side has that width at any size. `tones` > 0 also steps the ALBEDO by those bands (facingPattern), which a
 * mass on a plane behind the play plane needs to hold its form.
 * @param {{ ramp: ArrayLike<number>, body?: number, edge?: 'soft' | 'hard', size?: ArrayLike<number>, shade?: number,
 *   lit?: number, light?: ArrayLike<number>, lobes?: number, tones?: number, pattern?: Pattern | null, wear?: number,
 *   vary?: number, cast?: boolean, props?: any, flat?: number, cell?: number, lean?: number, sag?: number, frontal?: number,
 *   tilt?: ArrayLike<number> }} o
 *   size [w, h] px as at 640 × 360 ([64, 34]) · shade 0..0.6 (0.34) · lit 0..0.5 (0.24) · light toward the key ([-0.5, -1]) ·
 *   lobes in front, soft (3) · tones: albedo steps per band (1) · pattern: your own on top · wear (hard 0.5, soft 0) ·
 *   cast: writes the form occluder (false) · props: LightProps · flat: share of the lower half cut level (0.4) ·
 *   cell: px of a cut face as a share of the width (0.3) · frontal 0..0.8: how much the light comes from the viewer's
 *   side (0.2: a light from the side, so the shade side is wide) · tilt [lit, shade]: how hard the key models the
 *   bands (form-frame.js formRound `tilt`; soft [0.6, −0.3], hard [0.82, −0.68])
 * @returns {Recipe}
 */
export function massRecipe(o) {
  const ramp = o.ramp, soft = (o.edge ?? 'soft') !== 'hard', light = o.light ?? [-0.5, -1];
  if (!ramp || ramp.length < 3) throw new Error('massRecipe: needs a ramp of at least 3 steps, dark → light');
  const shade = Math.min(0.6, Math.max(0.05, o.shade ?? 0.34)), lit = Math.min(0.5, Math.max(0.05, o.lit ?? 0.24));
  const tones = o.tones ?? 1, frontal = o.frontal ?? 0.2;
  // how hard the key models the bands (formRound `tilt`): a soft mass is turned gently, so its shade side stays a
  // tone of the mass under a plain key; a hard one keeps the full turn
  const tilt = o.tilt ?? (soft ? SOFT_TILT : null);
  const nLobes = Math.max(0, Math.round(o.lobes ?? 3)), flat = o.flat ?? 0.4, cellF = o.cell ?? 0.3, occ = o.cast ? OCC_CAST : 0;
  const face = tones > 0 ? facingPattern({ light, lit: tones, shade: tones }) : null;
  const base = { ramp, body: o.body ?? (ramp.length >> 1), vary: o.vary ?? 0.2, occ, light: o.props };
  return createRecipe((v, R) => {
    const cx = R.x + (v.lean ?? 0) * R.h * 0.1, w = R.w, h = R.h, big = w >= 30 && R.detail >= 0.5;
    const band = (/** @type {any} */ sh, /** @type {number[]} */ box) => formRound({ of: 'dome', box, cut: areaCuts(sh, box, true, light, frontal, lit, shade, big && box[2] >= 26), tilt, light, frontal });
    if (!soft) {
      const shape = shapeBlob(cx, R.y - h * 0.5, w / 2, h * 0.56, { amp: 0.14 + 0.1 * R.rnd('amp'), lobes: 3 + R.pick('lobes', 3), flat, seed: R.seed });
      const cell = [Math.max(5, w * cellF), Math.max(6, h * cellF * 1.5)];
      // a rock sits on a level cut below its widest line: it is rounded as a whole ball, so its underside takes the shade
      const sbox = [shape.x, shape.y, shape.w, Math.round(shape.h * (1 + flat * 0.5))], dome = formRound({ of: 'sphere', box: sbox, cut: areaCuts(shape, sbox, false, light, frontal, lit, shade, false), tilt, light, frontal });
      const near = R.detail >= 0.34 ? formFacet(formRelief({ shape, round: Math.max(3, h * 0.4), seed: R.seed, unit: R.S }), { cell, tilt: 0.45, seed: R.seed, unit: R.S }) : dome;
      return [{ shape, form: near, far: dome, edge: { kind: 'chip', amp: Math.max(1, Math.round(w / 28)), cell: Math.max(3, Math.round(w / 8)) },
        material: R.mat({ ...base, wear: o.wear ?? 0.5, pattern: patternSum(face, patternOf('cells', { cell, seed: R.seed, unit: R.S }), o.pattern) }) }];
    }
    /** @type {any[]} */ const out = [];
    const mat = R.mat({ ...base, wear: o.wear ?? 0, pattern: o.pattern ? patternSum(face, o.pattern) : face });
    const rise = h * (0.62 + 0.3 * R.rnd('rise')), yb = Math.round(R.y);
    const core = shapeLobes(cx + (R.rnd('off') - 0.5) * w * 0.2, yb, w * 0.36, rise * 0.8, { n: 4 + R.pick('n', 3), r: [0.3, 0.6], top: true, seed: R.seed, core: 0.8 });
    out.push({ shape: core, form: band(core, [core.x, core.y, core.w, yb - core.y]), material: mat });
    // smaller domes heaped in front: unequal, the lower ones nearer, never a comb
    const n = R.detail < 0.34 ? Math.min(1, nLobes) : nLobes;
    let x = cx - w * 0.5;
    for (let i = 0; i < n; i++) {
      const share = (0.6 + 0.8 * R.rnd('lw' + i)) / n, lw = Math.max(4, w * share * 1.25), lh = Math.max(3, rise * (0.3 + 0.38 * R.rnd('lh' + i)));
      const lx = x + lw * 0.42;
      x += w * share;
      const s = shapeOp(shapeBlob(lx, yb, lw / 2, lh, { amp: 0.1, lobes: 3, seed: R.seed + i * 17 }), shapeRect(Math.floor(lx - lw), yb - Math.ceil(lh * 1.3), Math.ceil(lw * 2), Math.ceil(lh * 1.3)), 'and');
      out.push({ shape: s, form: band(s, [s.x, s.y, s.w, yb - s.y]), material: mat, dz: -1 - i, lod: i < 2 ? 0 : 0.5 });
    }
    return out;
  }, { tall: [0.8, 1.25], wide: [0.75, 1.3] }, { size: o.size ?? [64, 34], lean: o.lean ?? 0.08, sag: o.sag ?? 0 });
}

/**
 * A FIELD of a recipe on a surface that recedes. Points are scattered in the form's own coordinates inside `shape`
 * (the form needs `to`: a plane with a horizon, a flat or a round form), cut into `bands` by the surface's drawn size
 * there, and each is one varied instance of the recipe at its band's size, contrast and detail, painted far → near.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {import('./form-frame.js').Form} form
 * @param {import('./form-shape.js').Shape} shape @param {Recipe} recipe
 * @param {{ minDist?: number, density?: number, seed?: number, max?: number, minK?: number, bands?: number, size?: number,
 *   contrast?: ArrayLike<number>, detail?: ArrayLike<number>, thin?: ArrayLike<number>, z?: number, depth?: number, window?: number,
 *   distinct?: boolean, mask?: (u: number, v: number) => number, unit?: any }} [o]
 *   minDist: spacing in SURFACE px (0.8 × the recipe's width) · density 0..1 (1) · minK: nothing drawn smaller than this
 *   share of full size (0.12) · bands (4) · size: × the recipe's size at k = 1 (1) · contrast [far, near] ([0.55, 1]: far, a step each way of the body survives) ·
 *   detail [far, near] ([0.25, 1]) · thin [far, near]: the share of the scattered points kept in the farthest / nearest
 *   band ([0.5, 1]: a far band that is all instances turns to noise) · z: depth of the nearest band (the brush's) · depth: bytes from the nearest band to
 *   the farthest (6) · window / distinct: as stampSet
 * @returns {{ instances: import('./compose-recipe.js').Instance[], bands: { k: number, n: number, contrast: number, detail: number }[], rows: Float32Array }}
 */
export function fieldOn(pb, form, shape, recipe, o = {}) {
  const S = scaleOf(o.unit ?? pb), nb = Math.max(1, Math.round(o.bands ?? 4)), size = o.size ?? 1;
  const rows = scatterSurface(form, shape, { minDist: o.minDist ?? recipe.size[0] * S.k * size * 0.8, density: o.density ?? 1, seed: o.seed ?? 0, max: o.max, minK: o.minK ?? 0.12, mask: o.mask });
  const n = (rows.length / 5) | 0, c = o.contrast ?? [0.55, 1], d = o.detail ?? [0.25, 1], depth = o.depth ?? 6, zNear = o.z ?? pb.zb / 255;
  const thin = o.thin ?? THIN, seed = o.seed ?? 0;
  let k0 = Infinity, k1 = -Infinity;
  for (let i = 0; i < n; i++) { const k = rows[i * 5 + 2]; if (k < k0) k0 = k; if (k > k1) k1 = k; }
  /** @type {{ k: number, n: number, contrast: number, detail: number }[]} */ const bands = [];
  for (let b = 0; b < nb; b++) {
    const t = nb > 1 ? b / (nb - 1) : 1;
    bands.push({ k: n ? (k1 > k0 ? k0 + ((b + 0.5) / nb) * (k1 - k0) : k1) : 0, n: 0, contrast: c[0] + (c[1] - c[0]) * t, detail: d[0] + (d[1] - d[0]) * t });
  }
  /** @type {any[]} */ const places = [];
  for (let i = 0; i < n; i++) {
    const k = rows[i * 5 + 2], b = k1 > k0 ? Math.min(nb - 1, Math.floor(((k - k0) / (k1 - k0)) * nb)) : nb - 1, B = bands[b];
    if (thin[0] < 1 || thin[1] < 1) { const t = nb > 1 ? b / (nb - 1) : 1; if (hash2(i, 41, seed) >= thin[0] + (thin[1] - thin[0]) * t) continue; }
    B.n++;
    places.push({ x: rows[i * 5], y: rows[i * 5 + 1], k: B.k * size, detail: B.detail, contrast: B.contrast, z: zNear + ((nb - 1 - b) * depth) / Math.max(1, nb - 1) / 255 });
  }
  const instances = stampSet(pb, recipe, places, { seed: o.seed ?? 0, window: o.window ?? 3, distinct: o.distinct, ztest: false, unit: o.unit });
  return { instances, bands, rows };
}
const THIN = Object.freeze([0.5, 1]);
const SOFT_TILT = Object.freeze([0.6, -0.3]);

/**
 * A FLOOR OF MASSES SEEN FROM ABOVE, in the rect (x, y, w, h): y is the horizon row, y + h the edge nearest the viewer.
 * A preset that adds no number of its own: a ground plane to the horizon (formPlane, pitch 60) painted in the ramp's
 * second step, then fieldOn of massRecipe over it, every default theirs. By ramp and `edge` it is any such floor.
 * The result also carries what a row-driven kit reads (one entry per size band, far → near): `lineY` the row the
 * band's masses stand on, `crestY` the row of their crests, `v` 0 (horizon) … 1 (base), `lit` / `body` their lit and
 * body colours — so marks, drifts and warps can ride the bands (fxkit/plane.js createPerspPlane, live/painted.js
 * createWarp over a band's rows).
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {{ ramp: ArrayLike<number>, edge?: 'soft' | 'hard', ground?: number | false, body?: number, shade?: number, lit?: number,
 *   light?: ArrayLike<number>, size?: ArrayLike<number>, lobes?: number, tilt?: ArrayLike<number>, props?: any, pitch?: number,
 *   seed?: number, bands?: number, minDist?: number, scale?: number, contrast?: ArrayLike<number>, thin?: ArrayLike<number>,
 *   density?: number, z?: number, unit?: any, recipe?: Recipe | null }} o
 *   ramp dark → light (≥ 3 steps) · edge 'soft' · ground: the ramp step of the plane under the masses (1; false = leave
 *   what is painted there) · body: the masses' step (the ramp's middle) · size [w, h] of a mass at full size, px as at
 *   640 × 360 · scale: × that size (fieldOn's `size`) · recipe: your own recipe instead of massRecipe · the rest:
 *   massRecipe's and fieldOn's own options, passed through
 * @returns {{ rows: number, count: number, horizonY: number, baseY: number, form: 'field', lineY: Int16Array,
 *   crestY: Int16Array, v: Float32Array, lit: Uint32Array, body: Uint32Array, field: ReturnType<typeof fieldOn> }}
 */
export function massField(pb, x, y, w, h, o) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const ramp = o.ramp, n = ramp.length, seed = o.seed ?? 0, body = o.body ?? (n >> 1), props = o.props ?? (pb.matId || undefined);
  const plane = formPlane({ origin: [x + w / 2, y + h], horizon: y, pitch: o.pitch ?? 60, unit: o.unit }), rect = shapeRect(x, y, w, h);
  if (o.ground !== false) paintSurface(pb, rect, plane, { ramp, body: o.ground ?? 1, vary: 0.2, seed, unit: o.unit, light: props ?? pb.matId }, { z: o.z });
  const recipe = o.recipe ?? massRecipe({ ramp, body, edge: o.edge ?? 'soft', shade: o.shade, lit: o.lit, light: o.light, size: o.size, lobes: o.lobes, tilt: o.tilt, props });
  const f = fieldOn(pb, plane, rect, recipe, { seed, bands: o.bands, minDist: o.minDist, size: o.scale, contrast: o.contrast, thin: o.thin, unit: o.unit, density: o.density, z: o.z });
  // per band, from the instances really painted: the row they stand on (the lowest foot), their crest row (the mean
  // top), where the band lies between the horizon and the base, and the tones a mark on it may take
  const nb = f.bands.length, lineY = new Int16Array(nb), crestY = new Int16Array(nb), v = new Float32Array(nb);
  const lit = new Uint32Array(nb), bodyC = new Uint32Array(nb), sum = new Float64Array(nb), cnt = new Int32Array(nb), foot = new Float64Array(nb).fill(-1);
  // an instance's band: the drawn size of the plane at its foot row, cut the way fieldOn cut it
  const step = nb > 1 ? (f.bands[nb - 1].k - f.bands[0].k) / (nb - 1) : 0, k0 = nb > 1 ? f.bands[0].k - step / 2 : 0;
  for (const inst of f.instances) {
    if (!inst.box[3]) continue;
    const k = (inst.y + 0.5 - y) / Math.max(1, h), b = step > 0 ? Math.max(0, Math.min(nb - 1, Math.floor((k - k0) / step))) : nb - 1;
    const top = inst.box[1], bottom = inst.box[1] + inst.box[3];
    sum[b] += top; cnt[b]++; if (bottom > foot[b]) foot[b] = bottom;
  }
  for (let b = 0; b < nb; b++) {
    const t = nb > 1 ? b / (nb - 1) : 1, fy = cnt[b] ? foot[b] : y + h * (0.15 + 0.85 * t);
    lineY[b] = Math.round(Math.min(y + h, fy)); crestY[b] = Math.round(cnt[b] ? sum[b] / cnt[b] : fy - 2);
    v[b] = Math.min(1, Math.max(0, (lineY[b] - y) / Math.max(1, h)));
    lit[b] = ramp[Math.min(n - 1, body + 1)] >>> 0; bodyC[b] = ramp[Math.max(0, Math.min(n - 1, body))] >>> 0;
  }
  return { rows: nb, count: f.instances.length, horizonY: y, baseY: y + h, form: 'field', lineY, crestY, v, lit, body: bodyC, field: f };
}
