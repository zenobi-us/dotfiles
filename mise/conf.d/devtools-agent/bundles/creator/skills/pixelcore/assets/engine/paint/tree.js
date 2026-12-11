// @ts-check
// paint/tree — TALL ORGANIC FORMS as lit masses: a trunk that flares, leans and bows, with knobs at its foot and
// limbs whose tips it returns; and a CROWN of clumps at three scales (big masses, mid lobes on their rims, small tufts
// on the outside) with gaps the sky shows through. Every px gets a quantised normal, so the engine's key and lamps
// model trunk and crown as forms; the albedo carries only material (furrows, leaf marks), never light.
// Vary every instance (paint/scatter.js varySet): two equal silhouettes in one view read as copy-paste.
//
//   const t = treeTrunk(L, { x: 300, y: 330, h: 180, w: 10, lean: 14, flare: 8, knees: 3, limbs: 4, ramp: BARK, seed });
//   for (let k = 0; k < t.tips.length; k += 2) crownMass(L, { x: t.tips[k], y: t.tips[k + 1], rx: 26, ry: 14, ramp: LEAF, seed: seed + k });
//   strand(L, …) under the crowns for hanging growth (hang.js)

import { hash2, valueNoise } from '../core/rng.js';
import { rampAt } from './tone.js';
import { quantNormal, SHAPE_N } from './surface.js';
import { scaleOf } from '../core/scale.js';
import { shapeProfile, shapeCurve, shapeEdge, shapeOp, shapeBlob } from './form-shape.js';
import { formRelief } from './form-frame.js';
import { patternOf, patternSum } from './form-material.js';
import { paintSurface } from './form-surface.js';
import { massRecipe } from './compose-field.js';
import { paintRecipe } from './compose-recipe.js';

const RING_TILT = Object.freeze([0.45, 0.8]);

/**
 * A TRUNK standing on (x, y) (its foot row), `h` px tall: width `w` above the flare tapering to `top`, leaning `lean`
 * px at the top and bowing `bend` px at mid height, flaring `flare` px per side over the lowest `flareH` px (a
 * buttressed or swollen base), bark bulges of ±1 px on the outline, vertical furrows (a step darker) that follow the
 * lean, `knees` knobs rising from the ground beside the foot, and `limbs` limbs from the upper half, alternating
 * sides, tapering to 1–2 px. Normals: three bands across the width (a cylinder the light models).
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {{ x: number, y: number, h: number, w: number, ramp: ArrayLike<number>, top?: number, lean?: number,
 *           bend?: number, flare?: number, flareH?: number, knees?: number, limbs?: number, reach?: number,
 *           body?: number, furrow?: number, seed?: number, surface?: boolean, detail?: number, wear?: number, props?: any, unit?: any }} o
 *   surface: true = the trunk as shape × form × material (a preset over form-*.js: an edge that wanders, relief with a
 *   lit edge, streaks and grain down the form, level of detail by `detail`); without it, the painter described above
 *   top px (w · 0.45) · lean / bend px (0) · flare px (w · 0.6) · flareH px (w · 1.6) · knees (0) · limbs (0) · reach:
 *   limb length as a share of h (0.28) · body ramp step (2) · furrow share of columns a step darker (0.3) · seed
 * @returns {{ top: number[], tips: number[] }} the top of the trunk and the limb tips (x, y pairs; crowns go there)
 */
export function treeTrunk(pb, o) {
  const seed = o.seed ?? 0, h = Math.max(4, o.h), w = Math.max(2, o.w), topW = o.top ?? w * 0.45;
  const lean = o.lean ?? 0, bend = o.bend ?? 0, flare = o.flare ?? w * 0.6, flareH = Math.max(1, o.flareH ?? w * 1.6);
  const body = o.body ?? 2, furrow = o.furrow ?? 0.3, ramp = o.ramp;
  const UK = scaleOf(/** @type {any} */ (o).unit ?? pb).k;                 // the furrows' run length scales with the frame
  const cxAt = (/** @type {number} */ u) => o.x + lean * u + bend * Math.sin(Math.PI * u);
  const hwAt = (/** @type {number} */ u) => (w + (topW - w) * u) / 2 + flare * Math.exp(-(u * h) / flareH * 2.2);
  if (/** @type {any} */ (o).surface) {
    // THE SAME TRUNK AS A PRESET OVER THE SURFACE PRIMITIVES: its outline is a PROFILE (centre line + half-width, so the
    // flare, taper, lean and bow are one function), limbs are tapering strokes and knees small blobs joined to it; its
    // form is the RELIEF of that outline (a lit edge on the key's side, a shade side, round at any lean); its material
    // long streaks and grain laid down the form. Nothing here is particular to wood: the ramp and the options decide.
    const S = scaleOf(/** @type {any} */ (o).unit ?? pb), X = /** @type {any} */ (o), yTop = Math.round(o.y - h + 1), H = Math.round(h);
    let shape = shapeProfile(o.x, yTop, H, (t) => hwAt(1 - t), { lean: (t) => cxAt(1 - t) - o.x });
    /** @type {number[]} */ const tips = [];
    const limbs = o.limbs ?? 0, reach = (o.reach ?? 0.28) * h, knees = o.knees ?? 0;
    for (let k = 0; k < limbs; k++) {
      const u = 0.5 + 0.45 * ((k + 0.5) / limbs) + (hash2(k, 31, seed) - 0.5) * 0.08, side = (k + (seed & 1)) % 2 ? 1 : -1;
      const sx = cxAt(u), sy = o.y - u * h, len = reach * (0.6 + 0.6 * hash2(k, 32, seed)) * (1.1 - u * 0.4), ang = -Math.PI / 2 + side * (0.55 + 0.6 * hash2(k, 33, seed));
      const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len * 0.8, w0 = Math.max(2, hwAt(u) * 0.8);
      shape = shapeOp(shape, shapeCurve([sx, sy, (sx + ex) / 2, (sy + ey) / 2 - len * 0.12, ex, ey], { width: (t) => Math.max(1, w0 * (1 - t * 0.75)) }), 'or');
      tips.push(Math.round(ex), Math.round(ey));
    }
    for (let k = 0; k < knees; k++) {
      const side = k % 2 ? 1 : -1, d = hwAt(0) + 1 + hash2(k, 21, seed) * w * 1.2, kh = 3 + Math.round(hash2(k, 22, seed) * w * 0.8), kw = 1.5 + hash2(k, 23, seed) * 1.5;
      shape = shapeOp(shape, shapeOp(shapeBlob(o.x + side * d, o.y, kw + 1, kh, { amp: 0.1, seed: seed + k }), shapeProfile(o.x + side * d, Math.round(o.y - kh - 1), kh + 2, () => kw + 2), 'and'), 'or');
    }
    if ((X.detail ?? 1) >= 0.5) shape = shapeEdge(shape, { kind: 'wobble', amp: 1, cell: S.px(6), seed, unit: S });
    const form = formRelief({ shape, round: Math.max(2, w * 0.5), bumps: [[0.05 / S.k, 1.2 * S.k]], seed, unit: S });
    const material = { ramp, body, vary: 0.3, wear: X.wear ?? 0.3, detail: X.detail ?? 1, seed, unit: S, light: X.props ?? pb.matId, occ: pb.occ,
      pattern: patternSum(patternOf('streaks', { along: 'v', cell: [Math.max(8, h * 0.22), Math.max(2, Math.round(w * 0.16))], amount: furrow, seed, unit: S }), patternOf('grain', { align: 'cols', cell: [S.px(22), S.px(6)], small: 0, seed, unit: S })) };
    paintSurface(pb, shape, form, material);
    return { top: [Math.round(cxAt(1)), o.y - h], tips };
  }
  for (let j = 0; j < h; j++) {
    const u = j / h, y = o.y - j, cx = cxAt(u), hw = hwAt(u);
    const bl = Math.round((valueNoise(j * 0.11, 1.3, seed) - 0.5) * 2.2), br = Math.round((valueNoise(j * 0.11, 4.7, seed) - 0.5) * 2.2);
    for (let x = Math.floor(cx - hw) - 1 + bl; x <= Math.ceil(cx + hw) + br; x++) {
      const t = (x + 0.5 - cx) / Math.max(1, hw);
      quantNormal(Math.max(-1, Math.min(1, t)), 0, 2, RING_TILT);
      const col = Math.floor((x + 0.5 - cx) * 0.7 + 50);                 // furrows follow the trunk's own axis
      const dark = hash2(col, Math.floor(j / ((6 + 10 * hash2(col, 3, seed)) * UK)), seed) < furrow;
      pb.brush({ nx: SHAPE_N.nx, ny: SHAPE_N.ny }).put(x, y, rampAt(ramp, body - (dark ? 1 : 0)));
    }
  }
  const knees = o.knees ?? 0;                                             // knobs rising beside the foot
  for (let k = 0; k < knees; k++) {
    const side = k % 2 ? 1 : -1, d = hwAt(0) + 1 + hash2(k, 21, seed) * w * 1.2, kh = 3 + Math.round(hash2(k, 22, seed) * w * 0.8);
    const kx = o.x + side * d, kw = 1.5 + hash2(k, 23, seed) * 1.5;
    for (let j = 0; j < kh; j++) {
      const hw = kw * (1 - (j / kh) * 0.6);
      for (let x = Math.floor(kx - hw); x <= Math.ceil(kx + hw - 1); x++) {
        pb.brush({ nx: x + 0.5 < kx ? -0.45 : 0.45, ny: j === kh - 1 ? -0.6 : 0 }).put(x, o.y - j, rampAt(ramp, body));
      }
    }
  }
  /** @type {number[]} */ const tips = [];
  const limbs = o.limbs ?? 0, reach = (o.reach ?? 0.28) * h;
  for (let k = 0; k < limbs; k++) {
    const u = 0.5 + 0.45 * ((k + 0.5) / limbs) + (hash2(k, 31, seed) - 0.5) * 0.08, side = (k + (seed & 1)) % 2 ? 1 : -1;
    const sx = cxAt(u), sy = o.y - u * h, len = reach * (0.6 + 0.6 * hash2(k, 32, seed)) * (1.1 - u * 0.4);
    const ang = -Math.PI / 2 + side * (0.55 + 0.6 * hash2(k, 33, seed)), w0 = Math.max(2, hwAt(u) * 0.8);
    const ex = sx + Math.cos(ang) * len, ey = sy + Math.sin(ang) * len * 0.8;
    const steps = Math.ceil(len);
    for (let s = 0; s <= steps; s++) {
      const f = s / steps, px = sx + (ex - sx) * f, py = sy + (ey - sy) * f - Math.sin(Math.PI * f) * len * 0.12;
      const r = Math.max(0.5, w0 * (1 - f * 0.75) / 2);
      for (let yy = Math.floor(py - r); yy <= Math.ceil(py + r - 1); yy++) for (let xx = Math.floor(px - r); xx <= Math.ceil(px + r - 1); xx++) {
        pb.brush({ nx: 0, ny: yy + 0.5 < py ? -0.6 : 0.3 }).put(xx, yy, rampAt(ramp, body));
      }
    }
    tips.push(Math.round(ex), Math.round(ey));
  }
  pb.brush({ nx: 0, ny: 0 });
  return { top: [Math.round(cxAt(1)), o.y - h], tips };
}

/**
 * A CROWN (foliage, a mass of growth, a cloud of blossom, a hanging garden): `clumps` big masses inside the ellipse (rx,
 * ry) round (x, y), mid lobes on their outer rims, small tufts on the outside of those — three scales, so the outline
 * is broken at every size — with `gaps` of the mid lobes left out (the sky shows through) and `droop` pulling the
 * outer clumps down. Each px's normal mixes its clump's own round normal with the crown's (quantised to 8 facets):
 * the light models every clump AND the whole mass. Nearer z for smaller clumps (one byte each) so tufts sit on top.
 * The albedo: `body` with 2 px leaf marks a step up / down.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {{ x: number, y: number, rx: number, ry: number, ramp: ArrayLike<number>, body?: number, clumps?: number,
 *           gaps?: number, droop?: number, flat?: number, marks?: number, seed?: number }} o
 *   body (3) · clumps big masses (4) · gaps 0..1 share of mid lobes left out (0.25) · droop share of the distance from
 *   the centre the outer clumps sink (0.25) · flat 0..1: squash every clump into a tier (0; 0.5 = layered plates of a
 *   conifer, still lobed) · marks share of 2 px leaf marks (0.2)
 *   surface: true = the same mass as a preset over the primitives: ONE instance of compose-field.js massRecipe (a soft
 *   outline of lobes, round forms banded toward the key, `clumps` lobes heaped in front) in the ellipse's box;
 *   `detail`, `shade`, `light`, `props` pass through. Without it, the clump painter described above.
 * @returns {number} px written
 */
export function crownMass(pb, o) {
  if (/** @type {any} */ (o).surface) {
    const X = /** @type {any} */ (o), rec = massRecipe({ ramp: o.ramp, body: o.body ?? 3, edge: 'soft', lobes: o.clumps ?? 4, shade: X.shade, lit: X.lit, light: X.light, props: X.props ?? (pb.matId || undefined), lean: 0, sag: 0 });
    return paintRecipe(pb, rec, null, { x: o.x, y: o.y + o.ry, w: o.rx * 2, h: o.ry * 2 }, { detail: X.detail ?? 1, seed: o.seed ?? 0, unit: X.unit }).px;
  }
  const seed = o.seed ?? 0, body = o.body ?? 3, nBig = Math.max(1, o.clumps ?? 4), gaps = o.gaps ?? 0.25;
  const droop = o.droop ?? 0.25, flat = Math.max(0, Math.min(0.9, o.flat ?? 0)), marks = o.marks ?? 0.2, ramp = o.ramp;
  const zb0 = pb.zb;
  let n = 0;
  const clump = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ r, /** @type {number} */ s, /** @type {number} */ id) => {
    const ry = r * (0.78 - flat * 0.5);
    pb.zb = Math.max(1, zb0 - s);
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      const u = (x + 0.5 - cx) / r, v = (y + 0.5 - cy) / ry, a = Math.atan2(v, u);
      const lump = 1 + 0.16 * (valueNoise(Math.cos(a) * 1.8 + id * 3.1, Math.sin(a) * 1.8, seed + 7) - 0.5) * 2;
      const d = Math.hypot(u, v);
      if (d > lump) continue;
      const gx = (x + 0.5 - o.x) / o.rx, gy = (y + 0.5 - o.y) / o.ry;  // the crown's own round normal
      quantNormal(0.6 * u / lump + 0.4 * gx, 0.6 * v / lump + 0.4 * gy - flat * 0.3, 8, RING_TILT, true);
      const h = hash2(x >> 1, y >> 1, seed + id);
      const step = body + (h < marks * 0.5 ? 1 : h < marks ? -1 : 0);
      pb.brush({ nx: SHAPE_N.nx, ny: SHAPE_N.ny }).put(x, y, rampAt(ramp, step));
      n++;
    }
  };
  const R = Math.min(o.rx, o.ry * 1.6);
  for (let b = 0; b < nBig; b++) {
    const a = (b / nBig) * Math.PI * 2 + hash2(b, 41, seed) * 1.2, d = nBig > 1 ? 0.35 + 0.25 * hash2(b, 42, seed) : 0;
    const bx = o.x + Math.cos(a) * o.rx * d * 0.9, by = o.y + Math.sin(a) * o.ry * d * 0.7;
    const br = R * (0.42 + 0.18 * hash2(b, 43, seed));
    clump(bx, by + droop * d * o.ry * 0.5, br, 0, b);
    const nMid = 2 + Math.floor(hash2(b, 44, seed) * 3);
    for (let m = 0; m < nMid; m++) {
      if (hash2(b * 7 + m, 45, seed) < gaps) continue;
      const am = Math.atan2(by - o.y, bx - o.x) + (m - (nMid - 1) / 2) * 0.9 + (hash2(m, b, seed) - 0.5) * 0.5;
      const mr = br * (0.38 + 0.14 * hash2(m, 46 + b, seed)), md = br * 0.95;
      const mx = bx + Math.cos(am) * md, mo = Math.hypot(mx - o.x, by - o.y) / Math.max(1, o.rx);
      const my = by + Math.sin(am) * md * 0.75 + droop * mo * o.ry * 0.6;
      clump(mx, my, mr, 1, 100 + b * 7 + m);
      const nSmall = 1 + Math.floor(hash2(m, 47 + b, seed) * 2.5);
      for (let k = 0; k < nSmall; k++) {
        const ak = am + (k - (nSmall - 1) / 2) * 0.8, sr = Math.max(2, mr * 0.45);
        clump(mx + Math.cos(ak) * mr * 0.95, my + Math.sin(ak) * mr * 0.7 + droop * 2, sr, 2, 300 + b * 31 + m * 7 + k);
      }
    }
  }
  pb.zb = zb0;
  pb.brush({ nx: 0, ny: 0 });
  return n;
}
