// @ts-check
// paint/compose-recipe — A THING IS A RECIPE OF PARTS. A recipe is a function that, for one instance, returns a list
// of parts { shape, form, material } (form-shape.js, form-frame.js, form-material.js); the kit gives it an INSTANCE
// FRAME to compose in, so the same recipe is drawn at any place, size, plane and level of detail, and no two
// instances of a row come out alike.
//
//   const recipe = createRecipe((v, R) => [
//     { shape: shapePoly(R.quad(-0.5, 0, 0.5, 0.6)), form: formFlat(), material: R.mat({ ramp, body: 3, pattern }) },
//     { shape: shapePoly(R.pts([-0.56, 0.6, 0, 1, 0.56, 0.6])), form: formPlane({ origin: R.pt(0, 1), pitch: v.pitch }),
//       material: R.mat({ ramp: ramp2, body: 3 }), edge: { kind: 'chip' } },
//     R.has('opening', 0.7) && { shape: shapeRect(...R.box(-0.1, 0, 0.1, 0.3)), form: formFlat(), material: dark, keep: true },
//     { shape: ..., form: ..., material: ..., lod: 0.67 },          // a ledge, a break: only where the plane is near
//   ], { pitch: [25, 50], bays: [1, 3, 'int'] }, { size: [60, 48] });
//
//   const row = stampSet(layer, recipe, places, { seed, z: 0.5, detail });   // every instance its own variation
//   objectSpread(row)  → 0..1                                                // 0 = two of them are the same thing
//
// THE INSTANCE FRAME R: the thing's own unit box, x −0.5 … 0.5 across its foot, y 0 at its foot … 1 at its top.
//   R.pt(fx, fy) → [x, y] px · R.pts([fx, fy, …]) → flat px list · R.quad(fx0, fy0, fx1, fy1) → the four corners ·
//   R.box(fx0, fy0, fx1, fy1) → [x, y, w, h] px · R.len(f) → px (a share of the drawn width, at least 1) ·
//   R.has(name, chance) / R.rnd(name) / R.pick(name, n): seeded per instance · R.mat(material): the material with this
//   instance's tone shift, wear, detail, seed and unit · R.x, R.y, R.w, R.h, R.k, R.detail, R.seed, R.S (the Scale).
// Proportions read off a reference go straight in as these fractions; nothing is a px of one frame.
//
// VARIATION every recipe gets (RECIPE_KNOBS; your own spec adds to them or narrows them): wide, tall (proportions),
// lean (the top leaves the foot's axis), sag (the top line drops in the middle), wear, tone (a whole step within the
// ramp). R.pt applies wide, tall, lean and sag; R.mat applies wear and tone. WHICH FEATURES EXIST AND WHERE is the
// recipe's own: R.has / R.pick / an option knob in the spec. Vary the silhouette first, tone last.
//
// LEVEL OF DETAIL (`detail` 0..1, a plane's StackPlane.detail): far, a thing is a few large value planes and its
// marked darks; near, it gains breaks, ledges and small wear.
//   a part with `lod` is left out below that detail · a part smaller than 3 px both ways is left out · below 0.34 a
//   part thinner than 2 px is left out (no hairlines, no dashes) unless `keep` (a marked dark: an opening, an
//   underside) · `edge` (shapeEdge options) is applied from 0.5 up · `far` is the form used below 0.34 · every
//   material gets the detail, so patterns drop their joints (under 0.34) and wear its marks (under 0.67).
// Nothing here names a subject, holds a colour or knows the frame's size.

import { hash2 } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';
import { PixelBuf } from '../gfx/pixelbuf.js';
import { varySet } from './scatter.js';
import { shapeEdge } from './form-shape.js';
import { paintSurface } from './form-surface.js';
import { regionSign, signLikeness, LIKENESS_TWIN } from './form-likeness.js';

/** @typedef {import('./form-shape.js').Shape} Shape */
/** @typedef {import('./form-frame.js').Form} Form */
/** @typedef {import('./form-material.js').Material} Material */
/**
 * @typedef {{ shape: Shape, form: Form, material: Material, z?: number, dz?: number, lod?: number, keep?: boolean,
 *   edge?: any, far?: Form | null, clip?: Shape | null, part?: number, shade?: any }} RecipePart
 *   z: absolute depth 0..1 (else the instance's) · dz: depth bytes off the instance's depth (< 0 nearer)
 * @typedef {{ parts: (v: Record<string, any>, R: any) => Array<RecipePart | null | false | undefined>,
 *   spec: Record<string, any[]>, size: number[], lean: number, sag: number }} Recipe
 * @typedef {{ i: number, x: number, y: number, box: number[], v: Record<string, any>, px: number, parts: number,
 *   sign: import('./form-likeness.js').RegionSign | null, like: number }} Instance
 */

/** The knobs every recipe is varied by (a spec you pass adds to these or replaces one). */
export const RECIPE_KNOBS = Object.freeze({ wide: [0.84, 1.2], tall: [0.84, 1.2], lean: [-1, 1], sag: [0, 1], wear: [0, 1], tone: [-1, 1, 'int'] });

/**
 * A RECIPE: `parts(v, R)` returns the parts of ONE instance (far → near; falsy entries are skipped), composed in the
 * instance frame R with the instance's variation v.
 * @param {Recipe['parts']} parts
 * @param {Record<string, any[]>} [spec] your own knobs, as scatter.js varySet takes them: [min, max], [min, max, 'int'] or options
 * @param {{ size?: ArrayLike<number>, lean?: number, sag?: number }} [o] size [w, h] px AS AT 640 × 360 of an instance
 *   at k = 1 ([48, 48]; scaled with the frame) · lean: the most the top leaves the axis, a share of the height (0.08;
 *   0 = upright) · sag: the most the top line drops in the middle, a share of the height (0.05; 0 = none)
 * @returns {Recipe}
 */
export function createRecipe(parts, spec = {}, o = {}) {
  if (typeof parts !== 'function') throw new Error('createRecipe: parts must be a function (v, R) => [{ shape, form, material }, …]');
  return { parts, spec: { ...RECIPE_KNOBS, ...spec }, size: [o.size ? +o.size[0] : 48, o.size ? +o.size[1] : 48], lean: o.lean ?? 0.08, sag: o.sag ?? 0.05 };
}

/**
 * `n` variations of a recipe, each chosen to differ from the `window` before it (scatter.js varySet over the recipe's
 * knobs). @param {Recipe} recipe @param {number} n @param {{ seed?: number, window?: number, tries?: number }} [o]
 */
export function recipeVary(recipe, n, o = {}) { return varySet(n, recipe.spec, { seed: o.seed ?? 0, window: o.window ?? 3, tries: o.tries ?? 10 }); }

const ORG = [0, 0];
const NEUTRAL = Object.freeze({ wide: 1, tall: 1, lean: 0, sag: 0, wear: 0.5, tone: 0 });

/**
 * The same ramp with its range pulled toward its middle step: entry i is the ramp's own colour at
 * mid + (i − mid) × contrast, so a far band uses fewer of YOUR steps and no new colour. contrast 1 = the ramp itself.
 * @param {ArrayLike<number>} ramp @param {number} contrast 0..1 @param {number} [mid] the step it closes on (the middle)
 * @returns {ArrayLike<number>}
 */
export function rampContrast(ramp, contrast, mid) {
  if (!(contrast < 1)) return ramp;
  const n = ramp.length, m = mid ?? (n - 1) / 2, out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = ramp[Math.max(0, Math.min(n - 1, Math.round(m + (i - m) * Math.max(0, contrast))))];
  return out;
}

/** hash of a feature name, for R.has / R.rnd @param {string} s */
function nameHash(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0xffff; return h; }

/**
 * Paint ONE instance of a recipe.
 * @param {PixelBuf} pb @param {Recipe} recipe @param {Record<string, any> | null} v its variation (recipeVary; null = the neutral one)
 * @param {{ x: number, y: number, k?: number, w?: number, h?: number }} place x, y: the middle of its foot, px · k: size
 *   (1) · w, h: its size in px outright (else the recipe's size × the frame's unit × k)
 * @param {{ z?: number, detail?: number, contrast?: number, seed?: number, ztest?: boolean, unit?: any }} [o]
 *   z: depth 0..1 (the brush's) · detail 0..1 (1) · contrast 0..1: every ramp closed on its middle (1) · seed · unit
 * @returns {{ box: number[], px: number, parts: number, v: Record<string, any> }} box [x, y, w, h] of what was written
 */
export function paintRecipe(pb, recipe, v, place, o = {}) {
  const S = scaleOf(o.unit ?? pb), V = v ?? NEUTRAL, k = place.k ?? 1, detail = o.detail ?? 1, seed = (o.seed ?? 0) + (V.i ?? 0) * 7919;
  const w = Math.max(2, (place.w ?? recipe.size[0] * S.k * k) * (V.wide ?? 1)), h = Math.max(2, (place.h ?? recipe.size[1] * S.k * k) * (V.tall ?? 1));
  const X = place.x, Y = place.y, lean = (V.lean ?? 0) * recipe.lean * h, sag = (V.sag ?? 0) * recipe.sag * h, contrast = o.contrast ?? 1;
  const tone = Math.round(V.tone ?? 0), wearK = 0.4 + 1.2 * (V.wear ?? 0.5);
  /** @type {Map<any, any>} */ const ramps = new Map();
  const R = {
    x: X, y: Y, w, h, k, S, seed, detail, v: V,
    /** @param {number} fx @param {number} fy @returns {number[]} */
    pt: (fx, fy) => [X + fx * w + lean * fy, Y - fy * h + sag * (1 - Math.min(1, 4 * fx * fx)) * fy],
    /** @param {ArrayLike<number>} l @returns {number[]} */
    pts: (l) => { const out = []; for (let i = 0; i + 1 < l.length; i += 2) { out.push(X + l[i] * w + lean * l[i + 1], Y - l[i + 1] * h + sag * (1 - Math.min(1, 4 * l[i] * l[i])) * l[i + 1]); } return out; },
    /** @param {number} a @param {number} b @param {number} c @param {number} d */
    quad: (a, b, c, d) => R.pts([a, b, c, b, c, d, a, d]),
    /** @param {number} a @param {number} b @param {number} c @param {number} d @returns {number[]} */
    box: (a, b, c, d) => {
      const x0 = Math.round(X + Math.min(a, c) * w + lean * (b + d) / 2), y0 = Math.round(Y - Math.max(b, d) * h);
      return [x0, y0, Math.max(1, Math.round(Math.abs(c - a) * w)), Math.max(1, Math.round(Math.abs(d - b) * h))];
    },
    /** @param {number} f @param {number} [min] */
    len: (f, min = 1) => Math.max(min, Math.round(f * w)),
    /** @param {string} name */
    rnd: (name) => hash2(nameHash(name), 11, seed),
    /** @param {string} name @param {number} [chance] */
    has: (name, chance = 0.5) => hash2(nameHash(name), 11, seed) < chance,
    /** @param {string} name @param {number} n */
    pick: (name, n) => Math.min(n - 1, Math.floor(hash2(nameHash(name), 13, seed) * n)),
    /** @param {Material} m @param {{ fixed?: boolean }} [e] fixed: no tone shift (a marked dark, an emitter) @returns {Material} */
    mat: (m, e) => {
      const n = m.ramp.length, body = m.body ?? (n >> 1);
      let ramp = m.ramp;
      if (contrast < 1) { ramp = ramps.get(m.ramp); if (!ramp) { ramp = rampContrast(m.ramp, contrast); ramps.set(m.ramp, ramp); } }
      const wr = m.wear;
      return {
        ...m, ramp, body: e && e.fixed ? body : Math.max(n > 2 ? 1 : 0, Math.min(n > 2 ? n - 2 : n - 1, body + tone)),
        wear: !wr ? wr : typeof wr === 'number' ? Math.min(1, wr * wearK) : { ...wr, amount: Math.min(1, (wr.amount ?? 0.5) * wearK) },
        detail: Math.min(m.detail ?? 1, detail), seed: (m.seed ?? 0) + seed, unit: m.unit ?? S,
      };
    },
  };
  const list = recipe.parts(V, R), zBase = o.z;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, px = 0, count = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || !p.shape || !p.shape.w || !p.shape.h) continue;
    if ((p.lod ?? 0) > detail) continue;
    let sh = p.shape;
    if (!p.keep && ((sh.w < 3 && sh.h < 3) || (detail < 0.34 && Math.min(sh.w, sh.h) < 2))) continue;
    if (p.edge && detail >= 0.5) sh = shapeEdge(sh, { seed: seed + i * 13, unit: S, ...p.edge });
    const form = detail < 0.34 && p.far ? p.far : p.form;
    const z = p.z !== undefined ? p.z : zBase !== undefined ? zBase + (p.dz ?? 0) / 255 : p.dz ? Math.max(1, pb.zb + p.dz) / 255 : undefined;
    // the instance's foot anchors the inside of every part: the same variation at another place is the same thing
    ORG[0] = Math.round(X); ORG[1] = Math.round(Y);
    const n = paintSurface(pb, sh, form, p.material, { z, clip: p.clip, part: p.part, shade: p.shade, ztest: o.ztest, origin: ORG });
    if (n <= 0) continue;
    px += n; count++;
    if (sh.x < x0) x0 = sh.x; if (sh.y < y0) y0 = sh.y; if (sh.x + sh.w > x1) x1 = sh.x + sh.w; if (sh.y + sh.h > y1) y1 = sh.y + sh.h;
  }
  return { box: count ? [x0, y0, x1 - x0, y1 - y0] : [Math.round(X), Math.round(Y), 0, 0], px, parts: count, v: V };
}

/**
 * MANY instances of one recipe, each with its own variation, in the order given (far → near). With `distinct`, each
 * instance is first drawn alone, its likeness to the `window` instances before it measured (form-likeness.js: the
 * whole thing, silhouette and inside), and re-drawn with another variation while it reads as a copy of one of them.
 * @param {PixelBuf} pb @param {Recipe} recipe
 * @param {ArrayLike<any>} places [{ x, y, k?, detail?, contrast?, z? }, …] or a Float32Array of rows x, y, k, u, v
 *   (scatter.js scatterSurface)
 * @param {{ seed?: number, window?: number, detail?: number, contrast?: number, z?: number, distinct?: boolean,
 *   retries?: number, twin?: number, ztest?: boolean, unit?: any, each?: (place: any, i: number) => void }} [o]
 *   window (3) · distinct (true) · retries per instance (3) · twin: the likeness at which two are copies (LIKENESS_TWIN)
 * @returns {Instance[]}
 */
export function stampSet(pb, recipe, places, o = {}) {
  const rows = ArrayBuffer.isView(places), n = rows ? (places.length / 5) | 0 : places.length;
  const seed = o.seed ?? 0, win = Math.max(1, o.window ?? 3), distinct = o.distinct !== false, retries = Math.max(0, o.retries ?? 3), twin = o.twin ?? LIKENESS_TWIN;
  const sets = recipeVary(recipe, n, { seed, window: win });
  const scratch = distinct ? new PixelBuf(pb.w, pb.h) : null;
  if (scratch) { /** @type {any} */ (scratch).view = /** @type {any} */ (pb).view; scratch.brush({ z: 0.5, occ: 0 }); }
  const P = { x: 0, y: 0, k: 1 };
  /** @type {Instance[]} */ const out = [];
  for (let i = 0; i < n; i++) {
    /** @type {any} */ const pl = rows ? null : places[i];
    P.x = rows ? places[i * 5] : pl.x; P.y = rows ? places[i * 5 + 1] : pl.y; P.k = rows ? places[i * 5 + 2] : pl.k ?? 1;
    if (!rows && pl.w !== undefined) { /** @type {any} */ (P).w = pl.w; /** @type {any} */ (P).h = pl.h; } else { /** @type {any} */ (P).w = undefined; /** @type {any} */ (P).h = undefined; }
    const opt = { z: pl && pl.z !== undefined ? pl.z : o.z, detail: pl && pl.detail !== undefined ? pl.detail : o.detail ?? 1,
      contrast: pl && pl.contrast !== undefined ? pl.contrast : o.contrast ?? 1, seed, ztest: o.ztest, unit: o.unit };
    let v = sets[i], sign = null, like = 0;
    if (scratch) {
      let best = v, bestLike = Infinity, bestSign = null;
      for (let t = 0; t <= retries; t++) {
        const cand = t === 0 ? v : { ...recipeVary(recipe, 1, { seed: seed + 977 * (i + 1) + t * 131, tries: 1 })[0], i: v.i + t * 1000 };
        const r = paintRecipe(scratch, recipe, cand, P, { ...opt, z: 0.5, ztest: false });
        const s = regionSign(scratch, r.box);
        for (let y = r.box[1]; y < r.box[1] + r.box[3]; y++) for (let x = r.box[0]; x < r.box[0] + r.box[2]; x++) scratch.erase(x, y);
        let m = 0;
        for (let j = Math.max(0, out.length - win); j < out.length; j++) { const q = out[j].sign; if (q) m = Math.max(m, signLikeness(s, q).all); }
        if (m < bestLike) { bestLike = m; best = cand; bestSign = s; }
        if (m < twin || s.area < 48) break;                                  // too small to tell apart: any will do
      }
      v = best; sign = bestSign; like = bestLike === Infinity ? 0 : bestLike;
    }
    const r = paintRecipe(pb, recipe, v, P, opt);
    out.push({ i, x: P.x, y: P.y, box: r.box, v, px: r.px, parts: r.parts, sign, like });
    if (o.each) o.each(P, i);
  }
  return out;
}

/**
 * How unlike the instances of a set are, as whole things: 1 − the likeness of the MOST alike pair among each
 * instance and the `window` before it (all pairs with window 0). 0 = two are the same thing; a set with no copies
 * is over 1 − LIKENESS_TWIN (0.12). Instances come from stampSet (with `distinct`), or pass signs (regionSign).
 * @param {ReadonlyArray<any>} instances @param {{ window?: number }} [o] @returns {number}
 */
export function objectSpread(instances, o = {}) {
  const win = o.window ?? 0;
  let worst = 0, pairs = 0;
  for (let i = 0; i < instances.length; i++) {
    const a = instances[i].sign ?? instances[i];
    if (!a || !a.area) continue;
    for (let j = win > 0 ? Math.max(0, i - win) : 0; j < i; j++) {
      const b = instances[j].sign ?? instances[j];
      if (!b || !b.area) continue;
      worst = Math.max(worst, signLikeness(a, b).all); pairs++;
    }
  }
  return pairs ? 1 - worst : 1;
}
