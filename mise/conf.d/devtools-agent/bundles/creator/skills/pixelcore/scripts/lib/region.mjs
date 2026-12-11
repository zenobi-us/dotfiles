// @ts-check
// lib/region — what a REGION of a picture is made of, read from its px: not only its mean tone, but which way its
// edges run, how large its marks are, how much of it lies in shade, how much is hot highlight and how much is 1 px
// line. Two regions with the same mean colour and edge density can still be different materials; these numbers tell
// them apart, at any frame size and for any picture (a render, a pixel-art reference, a photo, a sketch).
//
//   regionRead(img, box)                 one region of one picture
//   regionCompare(render, ref, plan)     every named region of a plan: the worst number and the primitive that moves it
//   objectRepetition(img, plan)          whole shapes of one group that came out as twins
//   stampedObjects(img)                  the same, with no plan: areas that repeat px for px at an offset
//   figureRead(img, box)                 do the px of a figure's box stand off what is behind them, part by part (a hint without a mask)
//
// All lengths are reported in UNITS: px as at a frame whose shorter side is 360 (core/scale.js), so a 320x180 render
// and a 1280x720 reference give the same numbers for the same picture.

import { resizeBox, resizeNearest, rgbToOklab } from './image.mjs';
import { patternMark, PATTERN_CELLS } from '../../assets/engine/paint/form-material.js';
import { keyFace } from '../../assets/engine/gfx/lightenv.js';

/** Limits of the reads. side: the shorter side every picture is brought to · edge: the Oklab L step that counts as an
 *  edge · the margins of regionCompare (one margin = "a viewer sees the difference") */
export const REGION = Object.freeze({ side: 360, edge: 0.04, dirDeg: 25, mark: 1.6, shade: 18, L: 8, hue: 30, density: 2, hair: 6, coherent: 0.35, twoTone: 0.55 });

/** @typedef {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} Img */
/** @typedef {{ L: number, chroma: number, hue: number | null, edgeDir: number | null, edgeCoherence: number, edgeDensity: number, markSize: number,
 *   markW: number, markH: number, shadeShare: number, twoTone: number, glossShare: number, hairShare: number, contrast: number, px: number }} RegionRead
 *   L, chroma, contrast ×100 · hue, edgeDir degrees (edgeDir: 0 = edges run level, 90 = upright, 45 = rising to the right; null when the region has no
 *   direction) · edgeDensity, shadeShare, glossShare, hairShare in % of the region · markSize, markW, markH in units */

/**
 * Bring a picture to the common size (shorter side REGION.side): box-shrunk when larger, nearest when smaller.
 * @param {Img} img @param {number} [side] @returns {Img}
 */
export function normalise(img, side = REGION.side) {
  const s = Math.min(img.width, img.height);
  if (s === side) return img;
  const w = Math.max(1, Math.round((img.width * side) / s)), h = Math.max(1, Math.round((img.height * side) / s));
  return s > side ? resizeBox(/** @type {any} */ (img), w, h) : resizeNearest(/** @type {any} */ (img), w, h);
}

/** Oklab planes of a picture. @param {Img} img @returns {{ w: number, h: number, L: Float32Array, a: Float32Array, b: Float32Array }} */
export function labPlanes(img) {
  const w = img.width, h = img.height, n = w * h, L = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n), d = img.data;
  let last = -1, l0 = 0, a0 = 0, b0 = 0;
  for (let i = 0, s = 0; i < n; i++, s += 4) {
    const key = (d[s] << 16) | (d[s + 1] << 8) | d[s + 2];
    if (key !== last) { [l0, a0, b0] = rgbToOklab(d[s], d[s + 1], d[s + 2]); last = key; }
    L[i] = l0; a[i] = a0; b[i] = b0;
  }
  return { w, h, L, a, b };
}

const HIST = new Uint32Array(64);

/**
 * The read of a px rect of Oklab planes (optionally only the px for which `inside(i)` holds).
 * @param {{ w: number, h: number, L: Float32Array, a: Float32Array, b: Float32Array }} P @param {number} x0 @param {number} y0 @param {number} bw @param {number} bh
 * @param {((i: number) => boolean) | null} [inside] @param {number} [unit] px of P per unit (shorter side / 360)
 * @returns {RegionRead}
 */
export function readRect(P, x0, y0, bw, bh, inside = null, unit = 1) {
  const { w, h, L } = P;
  // the far corner from the UNCLAMPED rect: a box that starts left of the picture is cut, not moved
  const x1 = Math.min(w, Math.round(x0 + bw)), y1 = Math.min(h, Math.round(y0 + bh)), E = REGION.edge;
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
  let n = 0, sL = 0, sA = 0, sB = 0, sL2 = 0, jxx = 0, jyy = 0, jxy = 0, edges = 0, hair = 0;
  HIST.fill(0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x;
    if (inside && !inside(i)) continue;
    const l = L[i];
    n++; sL += l; sL2 += l * l; sA += P.a[i]; sB += P.b[i];
    HIST[Math.min(63, Math.max(0, (l * 64) | 0))]++;
    const xl = x > x0 ? L[i - 1] : l, xr = x < x1 - 1 ? L[i + 1] : l, yu = y > y0 ? L[i - w] : l, yd = y < y1 - 1 ? L[i + w] : l;
    const gx = (xr - xl) * 0.5, gy = (yd - yu) * 0.5, m = Math.max(Math.abs(xr - l), Math.abs(l - xl), Math.abs(yd - l), Math.abs(l - yu));
    if (m > E) { edges++; jxx += gx * gx; jyy += gy * gy; jxy += gx * gy; }
    // a 1 px line: the px steps off BOTH opposite neighbours the same way
    const dl = l - xl, dr = l - xr, du = l - yu, dd = l - yd;
    if ((Math.abs(dl) > E && Math.abs(dr) > E && dl * dr > 0) || (Math.abs(du) > E && Math.abs(dd) > E && du * dd > 0)) hair++;
  }
  if (!n) return { L: NaN, chroma: 0, hue: null, edgeDir: null, edgeCoherence: 0, edgeDensity: 0, markSize: 0, markW: 0, markH: 0, shadeShare: 0, twoTone: 0, glossShare: 0, hairShare: 0, contrast: 0, px: 0 };
  const mL = sL / n, mA = sA / n, mB = sB / n, sd = Math.sqrt(Math.max(0, sL2 / n - mL * mL)), chroma = Math.hypot(mA, mB);
  // direction the edges RUN (perpendicular to the mean gradient), y up
  const tr = jxx + jyy, coh = tr > 1e-9 ? Math.hypot(jxx - jyy, 2 * jxy) / tr : 0;
  let dir = null;
  if (edges >= 8 && coh >= 0.12) {
    const g = 0.5 * Math.atan2(2 * jxy, jxx - jyy);            // gradient axis, y down
    let d = (((-g * 180) / Math.PI + 90) % 180 + 180) % 180;    // edges run at 90° to it; flip y
    if (d > 179.5) d = 0;
    dir = Math.round(d);
  }
  // marks: the area-weighted median run between edges, along rows and along columns
  const runs = (/** @type {boolean} */ horiz) => {
    /** @type {number[]} */ const lens = [];
    let total = 0;
    const A = horiz ? y1 - y0 : x1 - x0, B = horiz ? x1 - x0 : y1 - y0;
    for (let a = 0; a < A; a++) {
      let run = 0, open = false, prev = 0;
      for (let b = 0; b < B; b++) {
        const x = horiz ? x0 + b : x0 + a, y = horiz ? y0 + a : y0 + b, i = y * w + x;
        if (inside && !inside(i)) { run = 0; open = false; continue; }
        const l = L[i], step = b > 0 && Math.abs(l - prev) > E;
        prev = l;
        if (step) { if (open && run > 0) { lens.push(run); total += run; } run = 1; open = true; } else run++;
      }
    }
    if (!lens.length) return 0;
    lens.sort((p, q) => p - q);
    let acc = 0;
    for (const v of lens) { acc += v; if (acc >= total / 2) return v; }
    return lens[lens.length - 1];
  };
  const mw = runs(true) / unit, mh = runs(false) / unit;
  // shade share: Otsu's cut of the L histogram, and how two-toned the region is (0 one tone … 1 two flat tones)
  let best = 0, cut = 0, w0 = 0, s0 = 0, sAll = 0;
  for (let k = 0; k < 64; k++) sAll += k * HIST[k];
  for (let k = 0; k < 63; k++) {
    w0 += HIST[k]; s0 += k * HIST[k];
    if (!w0 || w0 === n) continue;
    const m0 = s0 / w0, m1 = (sAll - s0) / (n - w0), v = (w0 / n) * (1 - w0 / n) * (m0 - m1) * (m0 - m1);
    if (v > best) { best = v; cut = k; }
  }
  let below = 0, hot = 0, vAll = 0;
  const mk = sAll / n, hotAt = Math.max(mL + Math.max(0.16, 2 * sd), 0.6);
  for (let k = 0; k < 64; k++) { vAll += HIST[k] * (k - mk) * (k - mk); if (k <= cut) below += HIST[k]; if ((k + 0.5) / 64 > hotAt) hot += HIST[k]; }
  const two = vAll > 0 ? best / (vAll / n) : 0;
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  return { L: r1(mL * 100), chroma: r1(chroma * 100), hue: chroma >= 0.02 ? Math.round(((Math.atan2(mB, mA) * 180) / Math.PI + 360) % 360) : null,
    edgeDir: dir, edgeCoherence: +coh.toFixed(2), edgeDensity: r1((100 * edges) / n), markSize: r1(mw && mh ? Math.sqrt(mw * mh) : mw || mh), markW: r1(mw), markH: r1(mh),
    shadeShare: sd < 0.015 ? 0 : r1((100 * below) / n), twoTone: +two.toFixed(2), glossShare: r1((100 * hot) / n), hairShare: r1((100 * hair) / n), contrast: r1(sd * 100), px: n };
}

/**
 * Read one region of a picture. @param {Img} img @param {number[]} box [x, y, w, h] as fractions of the picture
 * @param {{ side?: number }} [o] @returns {RegionRead}
 */
export function regionRead(img, box, o = {}) {
  const N = normalise(img, o.side ?? REGION.side), P = labPlanes(N);
  return readRect(P, box[0] * N.width, box[1] * N.height, box[2] * N.width, box[3] * N.height, null, Math.min(N.width, N.height) / REGION.side);
}

const angDiff = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ mod) => { const d = Math.abs(a - b) % mod; return Math.min(d, mod - d); };

/**
 * One region against its reference read: the gap of every number in margins (> 1 = a viewer sees it), the worst one
 * and the primitive that moves it. Never a subject: the hint names a form, a pattern, a material or a light control.
 * @param {RegionRead} now @param {RegionRead} ref
 * @returns {{ worst: 'edgeDir' | 'markSize' | 'shadeShare' | 'L' | 'hue' | 'edgeDensity' | 'hairShare', gap: number, now: number | null, ref: number | null, hint: string, gaps: Record<string, number> }}
 */
export function regionGap(now, ref) {
  /** @type {Record<string, number>} */ const g = { edgeDir: 0, markSize: 0, shadeShare: 0, L: 0, hue: 0, edgeDensity: 0, hairShare: 0 };
  const textured = ref.edgeDensity >= 3;
  if (textured && ref.edgeDir != null && ref.edgeCoherence >= REGION.coherent) {
    g.edgeDir = now.edgeDir == null || now.edgeCoherence < REGION.coherent * 0.5 ? 1.2 : angDiff(now.edgeDir, ref.edgeDir, 180) / REGION.dirDeg;
  }
  if (textured && ref.markSize > 0) g.markSize = now.markSize > 0 && now.edgeDensity >= 1 ? Math.abs(Math.log2(now.markSize / ref.markSize)) / Math.log2(REGION.mark) : 1.5;
  if (ref.twoTone >= REGION.twoTone && ref.contrast >= 3) g.shadeShare = Math.abs(now.shadeShare - ref.shadeShare) / REGION.shade + (now.contrast < ref.contrast * 0.4 ? 0.6 : 0);
  g.L = Math.abs(now.L - ref.L) / REGION.L;
  if (now.hue != null && ref.hue != null && ref.chroma >= 3 && now.chroma >= 3) g.hue = angDiff(now.hue, ref.hue, 360) / REGION.hue;
  if (ref.edgeDensity >= 1 || now.edgeDensity >= 4) g.edgeDensity = Math.abs(Math.log2((now.edgeDensity + 1) / (ref.edgeDensity + 1))) / Math.log2(REGION.density);
  g.hairShare = Math.abs(now.hairShare - ref.hairShare) / REGION.hair;
  let worst = /** @type {keyof typeof g} */ ('L');
  for (const k of Object.keys(g)) if (g[k] > g[worst]) worst = k;
  const n = /** @type {any} */ (now)[worst], r = /** @type {any} */ (ref)[worst];
  const more = n > r;
  const hint = worst === 'edgeDir' ? (now.edgeDir == null ? `its edges run every way, the reference's run at ${ref.edgeDir}°: give the material a pattern with one direction, in the form's own u, v`
    : `edges run ${now.edgeDir}°, the reference ${ref.edgeDir}°: give the form a pitch or a yaw (a plane form), or turn the pattern's \`along\``)
    : worst === 'markSize' ? (now.markSize > 0 && now.edgeDensity >= 1 ? `marks are ${now.markSize} units, the reference ${ref.markSize}: make the pattern's cell ${(ref.markSize / now.markSize).toFixed(1)}x`
      : `no marks, the reference has marks of ${ref.markSize} units: give the material a pattern at that cell`)
      : worst === 'shadeShare' ? `shade covers ${now.shadeShare} % of it, the reference ${ref.shadeShare} %${now.contrast < ref.contrast * 0.4 ? ' and it is nearly one tone' : ''}: move the form's band cut (a round or ridged form), or turn the key toward ${more ? 'it' : 'its side'}`
        : worst === 'L' ? `it is ${Math.abs(n - r).toFixed(0)} L ${more ? 'lighter' : 'darker'} than the reference: move the material's body step, then the plane's haze share or fill`
          : worst === 'hue' ? `its hue is ${angDiff(n, r, 360)}° off (${n}° against ${r}°): take the ramp nearer the reference's, or the colour of the light that reaches it`
            : worst === 'edgeDensity' ? `${more ? 'more' : 'fewer'} edges than the reference (${n} % against ${r} % of its px): ${more ? 'lower the pattern\'s joint contrast or wear, or the plane\'s detail' : 'add a pattern or wear, or raise the plane\'s detail'}`
              : `1 px lines are ${n} % of it, the reference ${r} %: ${more ? 'drop joints and cracks at this size (level of detail)' : 'add the thin marks: joints, a rim, a crease'}`;
  return { worst: /** @type {any} */ (worst), gap: +g[worst].toFixed(2), now: n ?? null, ref: r ?? null, hint, gaps: g };
}

/** px rect of a plan region on a picture. @param {{ box: number[] }} region @param {Img} img @param {number[]} [view] the part of the scene the picture shows, in scene fractions */
function regionRect(region, img, view = [0, 0, 1, 1]) {
  const b = region.box;
  return [((b[0] - view[0]) / view[2]) * img.width, ((b[1] - view[1]) / view[3]) * img.height, (b[2] / view[2]) * img.width, (b[3] / view[3]) * img.height];
}

/** Limits of the plan's own expectation (no reference picture). litClamp: the brightest channel a lit px reaches
 *  (the env's default) · top: the most a key adds on a px turned to it, as a share of the key (its face share + wrap)
 *  · over: the clamp a sunlit white may be raised to · lamp: the light a plan lamp may add at its centre, in light
 *  units · L: the margin outside the lit band, in REGION.L · marks: a
 *  region must hold this many of the expected marks along each axis for its mark size to be judged · minMark: and
 *  each side of a mark must be this many px of the frame as it was rendered (a mark the frame cannot draw is left
 *  to the level of detail, and nothing can be read from it) · minPx: the px of its own shape a region must show (at
 *  the common size) for the read to be masked to it. */
export const EXPECT = Object.freeze({ litClamp: 0.7, top: 0.6, over: 1.1, lamp: 2, L: 1.5, marks: 2, minMark: 3, minPx: 24 });

const lin1 = (/** @type {number} */ c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const srgb1 = (/** @type {number} */ v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
const linOf = (/** @type {number} */ hex) => [lin1((hex >> 16) & 255), lin1((hex >> 8) & 255), lin1(hex & 255)];
/** Oklab L x 100 of a linear colour */
const L100 = (/** @type {number[]} */ c) => rgbToOklab(srgb1(c[0]), srgb1(c[1]), srgb1(c[2]))[0] * 100;
const isHex = (/** @type {any} */ v) => Number.isInteger(v) && v >= 0 && v <= 0xffffff;

/** Depth of a plan plane by name (0 = the play plane, > 0 behind it, < 0 in front; the sky farthest). @param {any} plan @param {string} name */
function planeDepth(plan, name) {
  const p = (plan.planes || []).find((/** @type {any} */ x) => x && x.name === name);
  return p && Number.isFinite(p.depth) ? p.depth : name === 'sky' ? 2 : 0;
}

/**
 * The share of the haze colour a plan plane takes: its own `haze`, else the plan's haze from its `from` (the nearest
 * plane behind the play plane) to its `to` (the farthest), as world/stack.js lays them. 0 on the play plane, in
 * front of it, on the sky and in a plan whose tones are as seen. @param {any} plan @param {string} name
 */
function planHaze(plan, name) {
  const hz = plan.light && plan.light.haze, d = planeDepth(plan, name);
  if (!hz || plan.tones === 'seen' || name === 'sky' || !(d > 0)) return 0;
  const own = (plan.planes || []).find((/** @type {any} */ x) => x && x.name === name);
  if (own && Number.isFinite(own.haze)) return Math.min(0.97, Math.max(0, own.haze));
  const ds = (plan.planes || []).filter((/** @type {any} */ x) => x && x.name !== 'sky' && x.depth > 0).map((/** @type {any} */ x) => x.depth);
  const to = Number.isFinite(hz.to) ? hz.to : 0.7, from = Math.min(to, Number.isFinite(hz.from) ? hz.from : to * 0.34);
  const d0 = Math.min(...ds), d1 = Math.max(...ds);
  if (!(d1 > d0)) return to;
  const t = (d - d0) / (d1 - d0);
  return from + (to - from) * t * t;
}

/**
 * What the plan itself says a region should read as, where there is no reference picture: the tone its shape's
 * material takes UNDER THE PLAN'S OWN LIGHT, and the size of its pattern AS THE FORM SHOWS IT.
 *   L, lit   the lit tone: the body step x (the key's colour x intensity x the share a face-on px takes, + the
 *            fill), mixed with its plane's haze share. lit = [lo, hi]: from full shade (the fill alone) to a px turned
 *            to the key, and on to the tone a lamp of the plan gives it where the region lies inside one's radius
 *            (lamp: true); a region reads as planned anywhere in it. A plan whose tones are as seen, an unlit
 *            material and a light source keep the body tone. body: the unlit body step.
 *   markSize the mean side of its pattern's marks on screen: the plan's cell face-on (markFace: patternMark x the
 *            shorter side), squeezed by the form: a pitched or yawed plane shows them shorter by the cosine, and a
 *            plane that runs to a horizon shrinks them toward it (the mean over the region's own rows). There the
 *            marks are not one size: markNear is their size at the region's nearest row, and a read anywhere from
 *            markSize to markNear is as planned (toward the horizon the joints fall under the level of detail and
 *            neighbouring cells merge, so the marks that can be read are the near ones).
 * @param {any} plan @param {{ shape?: string, box?: number[] }} region
 * @returns {(Partial<RegionRead> & { body?: number, lit?: number[], markFace?: number, markNear?: number, squeeze?: number, haze?: number, dim?: boolean, varies?: boolean, lamp?: boolean }) | null}
 *   squeeze: markSize / markFace · markNear: only on a plane that runs to a horizon · haze: the plane's haze share · dim: the plan's key is dim or coloured (a face-on px
 *   takes under half of the body tone's light) · varies: the plan gives the light something to model here (a round or
 *   relief form, a pattern); false on a flat or tilted face with no pattern, an unlit material and a light source
 */
export function regionExpect(plan, region) {
  const s = (plan.shapes || []).find((/** @type {any} */ x) => x.id === region.shape);
  if (!s) return null;
  const m = s.material || {}, ramp = Array.isArray(m.ramp) ? m.ramp : (plan.palette?.ramps || {})[m.ramp];
  /** @type {NonNullable<ReturnType<typeof regionExpect>>} */ const e = {};
  const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
  const tone = ramp && ramp.length ? ramp[Math.max(0, Math.min(ramp.length - 1, m.body ?? (ramp.length >> 1)))] : isHex(s.tone) ? s.tone : null;
  const self = !!(m.light && m.light.unlit) || m.emis > 0 || s.role === 'light', fk = s.form && s.form.kind;
  e.varies = !self && (fk === 'round' || fk === 'relief' || !!(m.pattern && m.pattern.cell > 0 && m.pattern.kind !== 'none'));
  if (tone != null) {
    const body = linOf(tone);
    e.body = r1(L100(body));
    const Lt = plan.light || {}, k = Lt.key, fill = Lt.fill;
    if (plan.tones === 'seen' || self || !k) { e.L = e.body; e.lit = [e.body, e.body]; }
    else {
      const d = planeDepth(plan, s.plane), h = planHaze(plan, s.plane), hz = isHex(Lt.haze && Lt.haze.color) ? linOf(Lt.haze.color) : [1, 1, 1], mx = Math.max(hz[0], hz[1], hz[2], 1e-3);
      const kc = linOf(isHex(k.color) ? k.color : 0xffffff), ki = Number.isFinite(k.intensity) ? k.intensity : 1, face = keyFace(Number.isFinite(k.elevation) ? k.elevation : 45, !!k.behind);
      // the fill as world/blockout.js turns it into the ambient: its value, tinted half way to the haze colour
      const fv = fill ? lin1(255 * Math.min(1, Math.max(0, (d > 0 ? fill.far : fill.near) ?? 0))) : 0;
      const amb = hz.map((c) => fv * (0.5 + 0.5 * (c / mx)));
      // a lamp of the plan whose radius reaches the region's box lights it too (its plane's lamps only)
      const sz = Array.isArray(plan.size) ? plan.size : [1, 1], sc = Array.isArray(plan.scene) ? plan.scene : sz, rb = region.box || shapeBox(s.shape);
      /** @type {number[] | null} */ let lampC = null;
      for (const l of Array.isArray(Lt.lamps) ? Lt.lamps : []) {
        if (!rb || !l || !(l.radius > 0) || !Number.isFinite(l.x) || !Number.isFinite(l.y) || (l.plane != null && l.plane !== s.plane)) continue;
        const dx = Math.max(rb[0] - l.x, 0, l.x - (rb[0] + rb[2])) * sc[0], dy = Math.max(rb[1] - l.y, 0, l.y - (rb[1] + rb[3])) * sc[1];
        if (Math.hypot(dx, dy) > l.radius * Math.min(sz[0], sz[1])) continue;
        const lc = linOf(isHex(l.color) ? l.color : 0xffffff);
        lampC = lampC ? lampC.map((v, i) => Math.max(v, lc[i])) : lc;
      }
      if (lampC) e.lamp = true;
      const under = (/** @type {number} */ share, /** @type {number} */ clamp, /** @type {number} */ hs, /** @type {number[] | null} */ lamp = null) => {
        const c = body.map((v, i) => v * (kc[i] * ki * share + amb[i] + (lamp ? lamp[i] * EXPECT.lamp : 0))), top = Math.max(c[0], c[1], c[2]);
        if (top > clamp) for (let i = 0; i < 3; i++) c[i] *= clamp / top;
        return L100(c.map((v, i) => v + (hz[i] - v) * hs));
      };
      const hs = h > 0 ? [h * 0.5, h, Math.min(0.97, h * 1.3)] : [0];
      e.L = r1(under(face, EXPECT.litClamp, h));
      e.lit = [r1(Math.min(...hs.map((x) => under(0, EXPECT.litClamp, x)))), r1(Math.max(...hs.map((x) => under(Math.min(1.4, face + EXPECT.top), EXPECT.over, x, lampC))))];
      if (h > 0) e.haze = +h.toFixed(2);
      const bl = 0.2126 * body[0] + 0.7152 * body[1] + 0.0722 * body[2], ll = 0.2126 * body[0] * kc[0] + 0.7152 * body[1] * kc[1] + 0.0722 * body[2] * kc[2];
      e.dim = bl > 0 && (ll * ki * face) / bl < 0.5;
    }
  }
  // (a plan's cell is the SHORT side of the kind's unit; marks are measured as the mean of their two sides)
  if (m.pattern && m.pattern.cell > 0 && m.pattern.kind !== 'none') {
    const face = patternMark(m.pattern.kind, m.pattern.cell) * REGION.side;
    const pc = /** @type {any} */ (PATTERN_CELLS)[m.pattern.kind], short = pc ? Math.min(pc[0], pc[1]) : 1;
    const fw = m.pattern.cell * REGION.side * (pc ? pc[0] / short : 1), fh = m.pattern.cell * REGION.side * (pc ? pc[1] / short : 1);
    const [kw, kh, kwN, khN] = formSqueeze(s, region.box);
    e.markFace = r1(face); e.markW = r1(fw * kw); e.markH = r1(fh * kh); e.squeeze = +Math.sqrt(kw * kh).toFixed(3);
    e.markSize = r1(face * Math.sqrt(kw * kh));
    // toward a horizon the marks shrink row by row: the region shows them from that mean up to their size at its nearest row
    if (kwN * khN > kw * kh * 1.02) e.markNear = r1(face * Math.sqrt(kwN * khN));
  }
  return e;
}

/**
 * How much of its face-on size a pattern keeps on screen over a region of a plan shape, along u and along v: 1 on a
 * flat, round or relief form; the cosine of the yaw and of the pitch on a tilted plane; on a plane that runs to a
 * horizon k and k² x the cosine of the pitch, k falling from 1 at the plane's near edge to 0 at the horizon (the mean
 * over the region's rows: paint/form-frame.js formPlane). On such a plane the marks are not one size: the last two
 * numbers are the same at the region's NEAREST row, where they are largest.
 * @param {any} s a plan shape @param {number[] | undefined} box the region, scene fractions
 * @returns {[number, number, number, number]} [kw, kh, kwNear, khNear]
 */
function formSqueeze(s, box) {
  const f = s.form || {};
  if (f.kind !== 'plane') return [1, 1, 1, 1];
  const D2R = Math.PI / 180, cl = (/** @type {number} */ a) => Math.max(-83, Math.min(83, a)) * D2R, sb = shapeBox(s.shape);
  if (!Number.isFinite(f.horizon) || !sb) { const cw = Math.cos(cl(f.yaw ?? 0)), ch = Math.cos(cl(f.pitch ?? 0)); return [cw, ch, cw, ch]; }
  // the origin is the plane's near edge: its bottom under a horizon above it, its top over a horizon below
  const below = sb[1] + sb[3] * 0.5 > f.horizon, near = below ? sb[1] + sb[3] : sb[1], s0 = near - f.horizon;
  const cp = Math.cos(cl(f.pitch ? f.pitch : below ? 60 : -60));
  if (!s0) return [1, cp, 1, cp];
  const y0 = Math.max(sb[1], box ? box[1] : sb[1]), y1 = Math.min(sb[1] + sb[3], box ? box[1] + box[3] : sb[1] + sb[3]);
  let k1 = 0, k2 = 0, n = 0;
  for (let i = 0; i < 16; i++) { const k = Math.min(1, ((y0 + ((i + 0.5) / 16) * (y1 - y0)) - f.horizon) / s0); if (!(k > 0.02)) continue; k1 += k; k2 += k * k; n++; }
  if (!n) return [1, cp, 1, cp];
  const kn = Math.max(0.02, Math.min(1, ((below ? y1 : y0) - f.horizon) / s0));
  return [k1 / n, (k2 / n) * cp, kn, kn * kn * cp];
}

/** Is a point (scene fractions) inside a plan ShapeDesc? null when the shape is not geometry (a mask). @param {any} d @param {number} x @param {number} y */
function inShape(d, x, y) {
  if (!d) return null;
  if (Array.isArray(d.box)) {
    const [bx, by, bw, bh] = d.box;
    if (d.kind === 'ellipse') { const u = (x - bx - bw / 2) / (bw / 2), v = (y - by - bh / 2) / (bh / 2); return u * u + v * v <= 1; }
    return x >= bx && y >= by && x < bx + bw && y < by + bh;
  }
  if (Array.isArray(d.outline) && d.outline.length >= 3) {
    let inside = false;
    for (let i = 0, j = d.outline.length - 1; i < d.outline.length; j = i++) {
      const a = d.outline[i], b = d.outline[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  return null;
}

/**
 * The px of a region that belong to its own plan shape: inside the shape's geometry and not under a shape that lies
 * in front of it (a nearer plane, or later on its own plane), one px in from the edge. Written into `mask` (1 = the
 * shape's); returns the px count, or 0 when the shape is not geometry or shows under EXPECT.minPx px in the region
 * (the whole box is then read).
 * @param {any} plan @param {any} rg @param {number[]} a the region's px rect @param {{ width: number, height: number }} R @param {number[]} view @param {Uint8Array} mask
 */
export function shapePx(plan, rg, a, R, view, mask) {
  const shapes = plan.shapes || [], si = shapes.findIndex((/** @type {any} */ x) => x.id === rg.shape);
  if (si < 0 || inShape(shapes[si].shape, 0, 0) === null) return 0;
  const W = R.width, H = R.height, x0 = Math.max(0, Math.round(a[0])), y0 = Math.max(0, Math.round(a[1])), x1 = Math.min(W, Math.round(a[0] + a[2])), y1 = Math.min(H, Math.round(a[1] + a[3]));
  const d0 = planeDepth(plan, shapes[si].plane);
  const front = shapes.filter((/** @type {any} */ x, /** @type {number} */ i) => i !== si && x && x.shape && (planeDepth(plan, x.plane) < d0 || (x.plane === shapes[si].plane && i > si)));
  const fill = (/** @type {boolean} */ cut) => {
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const fx = view[0] + ((x + 0.5) / W) * view[2], fy = view[1] + ((y + 0.5) / H) * view[3];
      let on = inShape(shapes[si].shape, fx, fy) === true;
      if (on && cut) for (const f of front) if (inShape(f.shape, fx, fy) === true) { on = false; break; }
      mask[y * W + x] = on ? 2 : 0;
      if (on) n++;
    }
    return n;
  };
  const need = EXPECT.minPx;
  if (fill(true) < need && fill(false) < need) { for (let y = y0; y < y1; y++) mask.fill(0, y * W + x0, y * W + x1); return 0; }
  // one px in from the shape's edge: the step to what lies beside it is not one of its marks
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * W + x;
    if (!mask[i]) continue;
    const edge = (x > x0 && !mask[i - 1]) || (x < x1 - 1 && !mask[i + 1]) || (y > y0 && !mask[i - W]) || (y < y1 - 1 && !mask[i + W]);
    if (edge) mask[i] = 3; else n++;
  }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; mask[i] = mask[i] === 2 ? 1 : 0; }
  if (n < need * 0.5) { for (let y = y0; y < y1; y++) mask.fill(0, y * W + x0, y * W + x1); return 0; }
  return n;
}

/**
 * Every named region of a plan, the render against the reference (or, with no reference, against what the plan says).
 * With no reference a region is read on the px of ITS OWN SHAPE (shapePx: a box wider than its shape does not average
 * in what lies beside it) and compared with regionExpect: its tone must lie in the band the plan's light gives its
 * material, from full shade to a px turned to the key (a region may carry its own band: `L: [lo, hi]`, Oklab L x 100);
 * its marks with the size the form shows them at (on a plane that runs to a horizon: anywhere from their mean size
 * over the region to their size at its nearest row), when the region holds EXPECT.marks of them or more along each
 * axis and the frame can draw them (EXPECT.minMark px a side).
 * @param {Img} render @param {Img | null} ref @param {any} plan
 * @param {{ view?: number[], refView?: number[], side?: number, shadow?: Img | null }} [o] view: the part of the scene the render shows (scene fractions; default all
 *   of it) · refView: the part the reference shows (default: the same view). A region that lies outside the view is left out.
 *   shadow: the renderer's `shadow` view of the frame (the key's shadow term, the size of `render`): a hint then says
 *   how much of the region lies in cast shadow
 * @returns {{ name: string, shape: string, worst: string, gap: number, ok: boolean, now: number | null, ref: number | null, hint: string, read: RegionRead, refRead: RegionRead | null, box: number[],
 *   lit?: number[], masked?: boolean, shadow?: number }[]}
 *   worst gap first · lit: the tone band it was held to (no reference) · masked: read on its shape's px only ·
 *   shadow: % of it in the key's cast shadow (with o.shadow)
 */
export function regionCompare(render, ref, plan, o = {}) {
  const side = o.side ?? REGION.side, R = normalise(render, side), PR = labPlanes(R), F = ref ? normalise(ref, side) : null, PF = F ? labPlanes(F) : null;
  const unit = (/** @type {Img} */ im) => Math.min(im.width, im.height) / REGION.side;
  const view = o.view ?? [0, 0, 1, 1], mask = F ? null : new Uint8Array(R.width * R.height);
  const SH = !F && o.shadow && o.shadow.width === render.width && o.shadow.height === render.height ? normalise(o.shadow, side) : null;
  const rows = [];
  for (const rg of plan.regions || []) {
    const a = regionRect(rg, R, o.view);
    // a region the frame does not show (under a third of it in view) is not judged
    const vis = Math.max(0, Math.min(a[0] + a[2], R.width) - Math.max(a[0], 0)) * Math.max(0, Math.min(a[1] + a[3], R.height) - Math.max(a[1], 0));
    if (!(vis >= (a[2] * a[3]) / 3)) continue;
    const own = mask ? shapePx(plan, rg, a, R, view, mask) : 0, inside = own && mask ? (/** @type {number} */ i) => mask[i] === 1 : null;
    const now = readRect(PR, a[0], a[1], a[2], a[3], inside, unit(R));
    if (!now.px) continue;
    /** @type {RegionRead | null} */ let refRead = null;
    let res;
    /** @type {{ lit?: number[], masked?: boolean, shadow?: number }} */ const more = {};
    if (F && PF) {
      const b = regionRect(rg, F, o.refView ?? o.view);
      refRead = readRect(PF, b[0], b[1], b[2], b[3], null, unit(F));
      res = regionGap(now, refRead);
    } else {
      const e = regionExpect(plan, rg) || {};
      if (own) more.masked = true;
      // % of the region (its shape's px) in the key's cast shadow
      if (SH) {
        let n = 0, sh = 0;
        const x0 = Math.max(0, Math.round(a[0])), y0 = Math.max(0, Math.round(a[1])), x1 = Math.min(R.width, Math.round(a[0] + a[2])), y1 = Math.min(R.height, Math.round(a[1] + a[3]));
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * R.width + x; if (inside && !inside(i)) continue; n++; if (SH.data[i * 4] < 230) sh++; }
        if (n) more.shadow = Math.round((100 * sh) / n);
      }
      // the tone band: the region's own, else from full shade to a px turned to the key under the plan's light
      const asked = Array.isArray(rg.L) && rg.L.length === 2 && rg.L.every(Number.isFinite) ? [Math.min(rg.L[0], rg.L[1]), Math.max(rg.L[0], rg.L[1])] : Number.isFinite(rg.L) ? [rg.L, rg.L] : null;
      const band = asked || e.lit || null;
      if (band) more.lit = band;
      const gL = band ? Math.max(0, band[0] - now.L, now.L - band[1]) / (REGION.L * EXPECT.L) : 0;
      // marks are judged where the region can show them: EXPECT.marks of them along each axis, each side of a mark
      // EXPECT.minMark px of the frame as rendered or more
      const uw = Math.min(a[2], R.width) / unit(R), uh = Math.min(a[3], R.height) / unit(R), mw = e.markW ?? e.markSize ?? 0, mh = e.markH ?? e.markSize ?? 0;
      const fits = !!e.markSize && uw >= EXPECT.marks * mw && uh >= EXPECT.marks * mh && (Math.min(mw, mh) * Math.min(render.width, render.height)) / REGION.side >= EXPECT.minMark;
      // (on a plane that runs to a horizon the marks are held to a band: from their mean size to their size at the nearest row)
      const mLo = e.markSize ?? 0, mHi = Math.max(mLo, e.markNear ?? 0);
      const gM = fits && e.markSize ? (now.edgeDensity >= 1 && now.markSize > 0 ? Math.max(0, Math.log2(mLo / now.markSize), Math.log2(now.markSize / mHi)) / Math.log2(REGION.mark * 1.5) : 1.5) : 0;
      // one flat tone over a large region, where the plan gives it a form or a pattern the light would model (a flat
      // or tilted face with no pattern takes one light value by plan: the look list's two-values item judges that)
      const gF = now.contrast < 1.5 && now.px > 400 && e.varies !== false ? 1.1 : 0;
      const worst = gM > 0 && gM >= gL && gM >= gF ? 'markSize' : gF > 0 && gF >= gL ? 'shadeShare' : 'L';
      const shade = more.shadow !== undefined && more.shadow >= 50 ? `; ${more.shadow} % of it lies in the key's cast shadow (shorten the cast: sun.cast.casterDist, or cast 'none' on what throws it)` : '';
      const squeezed = e.squeeze !== undefined && e.squeeze < 0.95;
      const dark = band ? now.L < band[0] : false;
      res = { worst, gap: +Math.max(gL, gM, gF).toFixed(2), now: worst === 'markSize' ? now.markSize : worst === 'L' ? now.L : now.shadeShare, ref: worst === 'markSize' ? e.markSize ?? null : worst === 'L' ? (asked ? null : e.L ?? null) : null,
        hint: worst === 'markSize' ? (now.edgeDensity >= 1
          ? `marks read ${now.markSize} units, the plan's cell makes ${e.markNear ? `${e.markSize} to ${e.markNear}` : e.markSize} here${squeezed ? ` (${e.markFace} face-on: this plane shows them shorter${e.markNear ? ', smallest toward its horizon' : ''})` : ''}: (1) the cell you built differs from the plan's: write the cell you built into plan.json's pattern.cell; (2) the form's du, dv scale the pattern`
          : `the plan gives it a pattern of ${e.markSize} units and none shows: the joints fell under the level of detail, or the light flattens them`)
          : worst === 'shadeShare' ? 'it is one flat tone: give it a form (round, ridged, a pitched plane) or a pattern so the light has something to model'
            : !band || !(gL > 0) ? `it reads ${now.L} L${band ? `, inside what the plan's light gives its material (${band[0]} in full shade to ${band[1]} turned to the key)` : ''}`
              : asked ? `it reads ${now.L} L, ${dark ? 'under' : 'over'} the band the region itself asks for (${band[0]} to ${band[1]})${shade}`
                : dark ? `it reads ${now.L} L, darker than its material in full shade under the plan's fill (${band[0]}; its body tone is ${e.body})${shade}: baked occlusion or a darkness map sits on it, its body step is darker than the plan's, or the page's fill is under plan.json's light.fill. If it is meant to be this dark, give the region its own band (L: [lo, hi])`
                  : `it reads ${now.L} L, brighter than its material ${e.lamp ? 'under the plan\'s key and lamp' : 'turned to the plan\'s key'} (${band[1]}; its body tone is ${e.body})${e.haze ? `, on a plane with a haze share of ${e.haze}` : ''}: ${e.lamp ? '' : 'a lamp or a glow that plan.json\'s light.lamps does not hold lands on it, '}its body step is lighter than the plan's, ${e.haze ? 'the haze on its plane is heavier than the plan\'s, ' : ''}or the page's key is stronger than plan.json's light.key. Keep the plan true to what you build` };
    }
    rows.push({ name: rg.name, shape: rg.shape ?? '', worst: res.worst, gap: res.gap, ok: res.gap <= 1, now: res.now, ref: res.ref, hint: res.hint, read: now, refRead, box: rg.box, ...more });
  }
  return rows.sort((p, q) => q.gap - p.gap);
}

// ---------------------------------------------------------------- whole objects that repeat

/** Limits of the object rows: a pair is TWINS when their 12x12 value signatures correlate past `corr`, their sizes are
 *  within `size` and their aspects within `aspect`; a group is flagged when `share` of it (3 or more) are twins.
 *  stampedObjects: block = a block's side in units · stamp: twins nearer than block x stamp are a texture · area: the
 *  smallest copy that counts, as the side of a square in units · join: blocks of one offset lie together when they are
 *  within this many blocks · agree: the share of a copy's px that must match · share100: % of the frame that flags, or copyShare % when one area
 *  stands at `copies` places or more ·
 *  period: an area that maps onto itself at an offset up to this many units is a lattice (a material), not a stamp ·
 *  lattice: the share of an area's edge px that must land on like edge px for that ·
 *  toneStep: the step of L (and of Oklab a and b) under which two fills are one tone · toneBin, toneShare: an area's
 *  TONES are its px in bins of `toneBin` (of L; or of L, a and b), bins that touch joined, that hold `toneShare` of
 *  it · blend: a px lies BETWEEN its two neighbours along a row or a column, and is no tone, when its steps to them
 *  add up to no more than this times their own step · touch: a tone read by lightness RUNS OUT of an area on a side
 *  when it holds this share of that side's px (2 px or more), and as much of a side may differ from a whole field ·
 *  stray: the share of a line of px that may differ from the copy while an area is grown over it (1 px or more) ·
 *  pad: units of plain field taken in round a grown area. */
export const OBJECTS = Object.freeze({ grid: 12, corr: 0.9, size: 0.18, aspect: 0.15, share: 0.5, min: 3, block: 12, stamp: 1.5, area: 26, join: 2, agree: 0.92, share100: 4, copies: 3, copyShare: 1.5, period: 44, lattice: 0.55,
  toneStep: 0.03, toneBin: 0.01, toneShare: 0.04, blend: 1.15, touch: 0.05, stray: 0.02, pad: 3 });

/** Bounding box of a ShapeDesc in scene fractions. @param {any} d @returns {number[] | null} */
export function shapeBox(d) {
  if (!d) return null;
  if (Array.isArray(d.box)) return d.box.slice(0, 4);
  if (Array.isArray(d.outline) && d.outline.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of d.outline) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    return [x0, y0, x1 - x0, y1 - y0];
  }
  return null;
}

/** z-scored value signature of a px rect (grid × grid cell means), or null when it is flat. */
function signature(/** @type {{ w: number, h: number, L: Float32Array }} */ P, /** @type {number[]} */ r, /** @type {number} */ G) {
  const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1])), x1 = Math.min(P.w, Math.ceil(r[0] + r[2])), y1 = Math.min(P.h, Math.ceil(r[1] + r[3]));
  if (x1 - x0 < 3 || y1 - y0 < 3) return null;
  const s = new Float32Array(G * G), c = new Uint32Array(G * G);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = Math.min(G - 1, (((y - y0) * G) / (y1 - y0)) | 0) * G + Math.min(G - 1, (((x - x0) * G) / (x1 - x0)) | 0);
    s[k] += P.L[y * P.w + x]; c[k]++;
  }
  let m = 0, v = 0;
  for (let k = 0; k < s.length; k++) { s[k] = c[k] ? s[k] / c[k] : 0; m += s[k]; }
  m /= s.length;
  for (let k = 0; k < s.length; k++) { s[k] -= m; v += s[k] * s[k]; }
  v = Math.sqrt(v / s.length);
  if (v < 0.01) return null;
  for (let k = 0; k < s.length; k++) s[k] /= v;
  return s;
}

/** Mean L of a px rect when it is one flat tone (no signature can be taken from it), else NaN. */
function flatTone(/** @type {{ w: number, h: number, L: Float32Array }} */ P, /** @type {number[]} */ r) {
  const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1])), x1 = Math.min(P.w, Math.ceil(r[0] + r[2])), y1 = Math.min(P.h, Math.ceil(r[1] + r[3]));
  if (x1 - x0 < 3 || y1 - y0 < 3) return NaN;
  let m = 0, v = 0;
  const n = (x1 - x0) * (y1 - y0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m += P.L[y * P.w + x];
  m /= n;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const d = P.L[y * P.w + x] - m; v += d * d; }
  return Math.sqrt(v / n) < 0.01 ? m : NaN;
}

/**
 * Whole shapes of one `group` that came out as twins: the same silhouette, size and inner values (a mirror image
 * counts). Two shapes that fill their boxes with one flat tone, the same tone, are twins too: nothing tells them apart. A set of buildings, trunks, crates or stones passes when its members differ as wholes, not when each is
 * made of many colours. A plan box falls between px, so each pair is compared at the box as planned and one px of the
 * picture to every side: two copies that land half a px apart are still twins.
 * Give it the ALBEDO view when there is one: on the lit frame each copy takes its own light (a pool's step, a
 * neighbour's cast shadow), and what is asked is whether they were DRAWN alike.
 * @param {Img} img @param {any} plan @param {{ view?: number[] }} [o]
 * @returns {{ groups: { group: string, n: number, twins: number, share: number, ids: string[], flagged: boolean }[], text: string }}
 */
export function objectRepetition(img, plan, o = {}) {
  const N = normalise(img), P = labPlanes(N), G = OBJECTS.grid;
  // one px of the picture as given, in px of the common size
  const step = Math.max(1, Math.round(Math.min(N.width, N.height) / Math.min(img.width, img.height)));
  /** @type {Map<string, { id: string, r: number[], sig: Float32Array | null, near: (Float32Array | null)[], flat: number }[]>} */ const by = new Map();
  for (const s of plan.shapes || []) {
    if (!s.group) continue;
    const b = shapeBox(s.shape);
    if (!b) continue;
    const r = regionRect({ box: b }, N, o.view);
    if (!by.has(s.group)) by.set(s.group, []);
    /** @type {(Float32Array | null)[]} */ const near = [];
    for (let dy = -step; dy <= step; dy += step) for (let dx = -step; dx <= step; dx += step) near.push(signature(P, [r[0] + dx, r[1] + dy, r[2], r[3]], G));
    // one px in from the box: a fill that ends half a px short of it is still one flat tone
    /** @type {any} */ (by.get(s.group)).push({ id: s.id, r, sig: near[4], near, flat: flatTone(P, [r[0] + step, r[1] + step, r[2] - 2 * step, r[3] - 2 * step]) });
  }
  const groups = [];
  for (const [group, list] of by) {
    const n = list.length, par = list.map((_, i) => i);
    const find = (/** @type {number} */ i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const A = list[i], B = list[j];
      if (Math.abs(Math.log(A.r[2] * A.r[3]) - Math.log(B.r[2] * B.r[3])) > OBJECTS.size * 2) continue;
      if (Math.abs(Math.log(A.r[2] / A.r[3]) - Math.log(B.r[2] / B.r[3])) > OBJECTS.aspect) continue;
      // two flat fills of one tone
      if (Number.isFinite(A.flat) && Number.isFinite(B.flat)) { if (Math.abs(A.flat - B.flat) <= OBJECTS.toneStep) par[find(i)] = find(j); continue; }
      if (!A.sig || !B.sig || Number.isFinite(A.flat) || Number.isFinite(B.flat)) continue;
      let best = -1;
      for (const sb of B.near) {
        if (!sb) continue;
        let c = 0, cm = 0;
        for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { c += A.sig[y * G + x] * sb[y * G + x]; cm += A.sig[y * G + x] * sb[y * G + G - 1 - x]; }
        best = Math.max(best, c, cm);
      }
      if (best / (G * G) >= OBJECTS.corr) par[find(i)] = find(j);
    }
    const size = new Map();
    for (let i = 0; i < n; i++) { const r = find(i); size.set(r, (size.get(r) || 0) + 1); }
    let big = 0, root = -1;
    for (const [r, c] of size) if (c > big) { big = c; root = r; }
    const twins = big > 1 ? big : 0;
    groups.push({ group, n, twins, share: n ? +(twins / n).toFixed(2) : 0, ids: twins ? list.filter((_, i) => find(i) === root).map((x) => x.id) : [], flagged: n >= OBJECTS.min && twins >= OBJECTS.min && twins / n >= OBJECTS.share });
  }
  groups.sort((p, q) => q.share - p.share);
  const bad = groups.filter((g) => g.flagged);
  return { groups, text: bad.map((g) => `${g.twins} of the ${g.n} shapes of group "${g.group}" are twins (${g.ids.slice(0, 5).join(', ')}): vary each as a whole — silhouette first (height, width, lean, a part added or left out), then tone; one recipe with its own seed per instance`).join('; ') };
}

/**
 * With no plan: areas that repeat at an offset, the mark of one object drawn once and stamped. Every block of the
 * picture is reduced to which of its cells are lighter than its own mean (so a lamp or a haze over one copy does not
 * hide the match). A block says something only when it has structure BOTH ways (a corner, a joint, a notch): a block
 * on a straight edge matches every other block along that edge and is left out. A block with a twin within its own
 * neighbourhood belongs to a TEXTURE (the cells of a tiled material) and is left out too, at every offset. The blocks
 * left vote for the offset of their twins; the blocks of one offset that lie together span an AREA (their bounding
 * box: the corners of an object span the object), and the area counts as a copy when it is large enough to be a thing
 * (OBJECTS.area units on a side as a square) and the whole of it agrees, px for px, with the place the offset points
 * at. Two different objects that share one corner give a small area and are not copies. An area that maps onto
 * itself at a short offset (OBJECTS.period) is a lattice — panes, courses, a grid of like cells, a picket fence — and
 * is left out with every longer offset of its px, whether or not a thing stands in it.
 * A THING STANDS INSIDE ITS AREA, OR RISES WHOLE FROM ITS FIELD. It stands inside when one of its tones is closed in,
 * read by lightness alone or by colour (two hues of one lightness are then two tones); the blended px of a resampled
 * edge are no tone, and a thin band that crosses the area from rim to rim is not closed in. In an area of ONE tone the
 * px of no tone are asked the same way: lines that run out of it on every side (the joints of coursed blocks) are a
 * material, not a thing. It rises whole when nothing but the field crosses the rim of the area and of its copy (the field
 * lies in level layers: the bands of a sky over a ground or a wall, each row of the rim the same at the left and at
 * the right; or in upright ones) and px unlike their own layer rise through it over half the side of the smallest
 * area or more: so a one-tone silhouette on a ground of its own tone, a tower on a wall of its tone or a thing in the
 * tones of the bands behind it counts when it repeats whole. An area that does neither is where bands meet (the
 * slanted end of a cast shadow, with or without a second step, on a plain ground; the end of a cloud over the bands
 * of a sky; the ragged or dithered line between two bands; a trunk or a cap two different things share; one corner
 * of something larger). Such an area is grown over all the structure that still agrees with its copy and asked
 * again: a corner of a stamped object grows into the whole object; the like ends of two things that differ further
 * on stay ends, crossed by what differs, and are left out. A grown area never reaches into its own copy, and along a
 * level ground line it ends at the thing's last wall. The rule has no size in it; a picture that was resampled to
 * the common size (not at it, nor enlarged a whole number of times) is grown with one px of play at each edge, so
 * its stamps are found though their edges fall at other phases.
 * Give it the ALBEDO view when there is one: on the lit frame two identical casters throw identical shadows, and they
 * are light, not objects. What the measure knows is that an area repeats; whether a whole object was stamped or two
 * things are alike in part is for the eye, and the text says so.
 * @param {Img} img @param {{ block?: number, minShare?: number }} [o] block: side of a block in units (default 12) ·
 *   minShare: flag at this % of the frame alone (default: OBJECTS.share100, or OBJECTS.copyShare with OBJECTS.copies places)
 * @returns {{ share: number, sets: { dx: number, dy: number, px: number, box: number[] }[], copies: number, flagged: boolean, text: string }}
 *   share: % of the frame that is a copy of another part of it · sets: the offsets (units) and the area each carries
 *   (box = [x, y, w, h] of the first copy, fractions) · copies: the most copies of one area
 */
export function stampedObjects(img, o = {}) {
  const N = normalise(img), P = labPlanes(N), W = P.w, H = P.h, L = P.L;
  const B = Math.max(8, Math.round(o.block ?? OBJECTS.block) & ~3), C = 4, cs = B / C;
  // integral image of L
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += L[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  const sum = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => I[(y + h) * (W + 1) + x + w] - I[y * (W + 1) + x + w] - I[(y + h) * (W + 1) + x] + I[y * (W + 1) + x];
  /** @type {Map<number, number[]>} */ const seen = new Map();
  const nx = W - B + 1, ny = H - B + 1, cell = new Int8Array(C * C);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const m = sum(x, y, B, B) / (B * B);
    let key = 0, ones = 0, dev = 0;
    for (let cy = 0; cy < C; cy++) for (let cx = 0; cx < C; cx++) {
      const v = sum(x + cx * cs, y + cy * cs, cs, cs) / (cs * cs) - m, t = v > 0.012 ? 2 : v < -0.012 ? 0 : 1;
      dev += Math.abs(v);
      cell[cy * C + cx] = t;
      key = key * 3 + t;
      if (t !== 1) ones++;
    }
    if (ones < 6 || dev / (C * C) < 0.015) continue;                  // a flat or nearly flat block says nothing
    // structure both ways: its rows are not all alike and its columns are not all alike (else it sits on a straight edge)
    let rowsAlike = true, colsAlike = true;
    for (let k = C; k < C * C && rowsAlike; k++) if (cell[k] !== cell[k - C]) rowsAlike = false;
    for (let cy = 0; cy < C && colsAlike; cy++) for (let cx = 1; cx < C; cx++) if (cell[cy * C + cx] !== cell[cy * C]) { colsAlike = false; break; }
    if (rowsAlike || colsAlike) continue;
    let list = seen.get(key);
    if (!list) { list = []; seen.set(key, list); }
    if (list.length < 96) list.push(y * W + x);
  }
  // do two blocks agree in value pattern on the px, not only in their 16 cells
  const agree = (/** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by) => {
    let c = 0, sa = 0, sb = 0, saa = 0, sbb = 0;
    for (let v = 0; v < B; v += 2) for (let u = 0; u < B; u += 2) { const p = L[(ay + v) * W + ax + u], q = L[(by + v) * W + bx + u]; c += p * q; sa += p; sb += q; saa += p * p; sbb += q * q; }
    const k = (B / 2) * (B / 2), cov = c / k - (sa / k) * (sb / k), va = saa / k - (sa / k) ** 2, vb = sbb / k - (sb / k) ** 2;
    return va > 1e-5 && vb > 1e-5 && cov / Math.sqrt(va * vb) >= 0.93;
  };
  // a block with a twin in its own neighbourhood is part of a texture
  const near = B * OBJECTS.stamp, tex = new Uint8Array(W * H);
  for (const list of seen.values()) {
    if (list.length < 2) continue;
    const full = list.length >= 96;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const ax = list[i] % W, ay = (list[i] / W) | 0, bx = list[j] % W, by = (list[j] / W) | 0, dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
      if (dx >= near || dy >= near || (dx < 2 && dy < 2)) continue;   // far apart, or the same block one px on
      if (full || agree(ax, ay, bx, by)) { tex[list[i]] = 1; tex[list[j]] = 1; }
    }
    if (full) for (const p of list) tex[p] = 1;                        // a pattern seen that often is a texture
  }
  /** @type {Map<number, number[]>} offset → positions of the first copy */ const votes = new Map();
  for (const list of seen.values()) {
    if (list.length < 2 || list.length >= 96) continue;
    for (let i = 0; i < list.length; i++) {
      if (tex[list[i]]) continue;
      for (let j = i + 1; j < list.length; j++) {
        if (tex[list[j]]) continue;
        const ax = list[i] % W, ay = (list[i] / W) | 0, bx = list[j] % W, by = (list[j] / W) | 0, dx = bx - ax, dy = by - ay;
        if (Math.abs(dx) < near && Math.abs(dy) < near) continue;
        if (!agree(ax, ay, bx, by)) continue;
        const off = (dy + H) * (2 * W) + dx + W;
        let v = votes.get(off);
        if (!v) { v = []; votes.set(off, v); }
        v.push(list[i]);
      }
    }
  }
  // the smallest copy: OBJECTS.area units on a side
  const unit = Math.min(W, H) / REGION.side, minPx = (OBJECTS.area * unit) ** 2, G = B, gw = Math.ceil(W / G), gh = Math.ceil(H / G);
  // two px of one colour: lightness, and hue and chroma too, within the step of a tone
  const PA = P.a, PB = P.b, TS = OBJECTS.toneStep;
  const like = (/** @type {number} */ i, /** @type {number} */ j) => Math.abs(L[i] - L[j]) <= TS && Math.abs(PA[i] - PA[j]) <= TS && Math.abs(PB[i] - PB[j]) <= TS;
  // a px that lies BETWEEN its two neighbours along a row or a column (the blended px of an edge in a picture that
  // was resampled, the one-px step of a ramp) belongs to no tone: it would join the two tones it lies between
  const mid = new Uint8Array(W * H);
  const between = (/** @type {number} */ p, /** @type {number} */ i, /** @type {number} */ q) => {
    const pq = Math.hypot(L[p] - L[q], PA[p] - PA[q], PB[p] - PB[q]);
    if (pq <= TS) return false;
    const pi = Math.hypot(L[p] - L[i], PA[p] - PA[i], PB[p] - PB[i]), iq = Math.hypot(L[i] - L[q], PA[i] - PA[q], PB[i] - PB[q]);
    return pi > 0.1 * pq && iq > 0.1 * pq && pi + iq <= OBJECTS.blend * pq;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if ((x > 0 && x < W - 1 && between(i - 1, i, i + 1)) || (y > 0 && y < H - 1 && between(i - W, i, i + W))) mid[i] = 1; }
  // does a thing stand INSIDE an area: is one of its tones closed in, running out of the area on no side? The TONES
  // of an area are its px (those between their neighbours left out) in bins (OBJECTS.toneBin wide); bins that touch
  // are one tone (a ramp is one tone), and a tone counts when it holds OBJECTS.toneShare of the area. Read by
  // lightness alone (`colour` false) the bins are steps of L; with no tone that large nothing can be said: yes. With
  // ONE tone, the px that are not of it are asked as one more: closed in (a thing drawn in lines on a plain field),
  // or, where they run out of the area, holding a tone's share of it in px THICKER THAN A LINE both ways (a part of a
  // thing of many small tones). The joints of coursed blocks, boards or tiles of one tone run out on every side and
  // are lines both ways: a material, however exactly two parts of it agree. A line is one px of the picture as
  // given, and one more px of the common size where the picture was resampled to it (`resampled`: not at the common
  // size nor enlarged to it a whole number of times). Read by colour the bins are steps of L, a and b (two hues of
  // one lightness are two tones), and only a tone that is found closed in, with not one px on the rim, says yes
  const short = Math.min(img.width, img.height), resampled = short > REGION.side || REGION.side % short !== 0;
  const fine = Math.ceil(REGION.side / short) + (resampled ? 1 : 0), run = new Uint16Array(W * H);
  const TB = OBJECTS.toneBin;
  const binOf = (/** @type {number} */ i, /** @type {boolean} */ colour) => (Math.floor(L[i] / TB) + 8) * 1048576 + (colour ? (Math.floor(PA[i] / TB) + 512) * 1024 + Math.floor(PB[i] / TB) + 512 : 0);
  const stands = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {boolean} */ colour) => {
    /** @type {Map<number, number>} bin → its px, then bin → its index */ const bins = new Map();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; if (!mid[i]) { const c = binOf(i, colour); bins.set(c, (bins.get(c) || 0) + 1); } }
    const keys = [...bins.keys()], sum = keys.map((c) => /** @type {number} */ (bins.get(c))), par = keys.map((_, k) => k);
    const find = (/** @type {number} */ k) => { while (par[k] !== k) k = par[k] = par[par[k]]; return k; };
    keys.forEach((c, k) => bins.set(c, k));
    // bins that touch (a step of one in L, a or b), joined: each pair once
    for (let k = 0; k < keys.length; k++) for (let dl = 0; dl <= 1; dl++) for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
      if (dl === 0 && (da < 0 || (da === 0 && db <= 0))) continue;
      const o = bins.get(keys[k] + dl * 1048576 + da * 1024 + db);
      if (o === undefined) continue;
      const p = find(k), q = find(o);
      if (p !== q) { par[q] = p; sum[p] += sum[q]; }
    }
    const need = OBJECTS.toneShare * (x1 - x0) * (y1 - y0);
    /** @type {Map<number, number>} root bin → tone */ const tone = new Map();
    for (let k = 0; k < keys.length; k++) if (par[k] === k && sum[k] >= need) tone.set(k, tone.size);
    const n = tone.size, rest = n === 1 && !colour;
    if (!n && !colour) return true;
    // how many px of each side each tone holds (`rest`: the px of no tone, counted as one more)
    const sides = new Uint32Array(4 * (n + 1));
    // the tone of a px: its index, 1 for a px of no tone where those are asked (`rest`), else -1
    const toneAt = (/** @type {number} */ i) => {
      if (mid[i]) return -1;
      const k = bins.get(binOf(i, colour)), t = k === undefined ? undefined : tone.get(find(k));
      return t !== undefined ? t : rest ? 1 : -1;
    };
    const at = (/** @type {number} */ i, /** @type {number} */ side) => { const t = toneAt(i); if (t >= 0) sides[t * 4 + side]++; };
    for (let x = x0; x < x1; x++) { at(y0 * W + x, 0); at((y1 - 1) * W + x, 1); }
    for (let y = y0; y < y1; y++) { at(y * W + x0, 2); at(y * W + x1 - 1, 3); }
    const tw = colour ? 1 : Math.max(2, OBJECTS.touch * (x1 - x0)), th = colour ? 1 : Math.max(2, OBJECTS.touch * (y1 - y0));
    // a thin band of tone g that crosses the area from rim to rim (the lit top row of a ground, a rail): a row that
    // carries it on both side rims and over OBJECTS.agree of its length, or a column that does from top to bottom
    const crosses = (/** @type {number} */ g) => {
      for (let y = y0; y < y1; y++) {
        if (toneAt(y * W + x0) !== g || toneAt(y * W + x1 - 1) !== g) continue;
        let c = 0;
        for (let x = x0; x < x1; x++) if (toneAt(y * W + x) === g) c++;
        if (c >= OBJECTS.agree * (x1 - x0)) return true;
      }
      for (let x = x0; x < x1; x++) {
        if (toneAt(y0 * W + x) !== g || toneAt((y1 - 1) * W + x) !== g) continue;
        let c = 0;
        for (let y = y0; y < y1; y++) if (toneAt(y * W + x) === g) c++;
        if (c >= OBJECTS.agree * (y1 - y0)) return true;
      }
      return false;
    };
    // closed in: under the touch limit on every side, and no band from rim to rim, however few px it puts on each
    for (let g = rest ? 1 : 0; g < (rest ? 2 : n); g++) {
      const a = sides[g * 4], b = sides[g * 4 + 1], c = sides[g * 4 + 2], d = sides[g * 4 + 3];
      if (a < tw && b < tw && c < th && d < th && !(((a && b) || (c && d)) && crosses(g))) return true;
    }
    if (!rest) return false;
    // run: 0 on a px of the tone, else the length of the level run of px of no tone it lies in
    for (let y = y0; y < y1; y++) for (let x = x0, from = x0; x <= x1; x++) {
      if (x < x1 && toneAt(y * W + x) !== 0) continue;
      for (let q = from; q < x; q++) run[y * W + q] = x - from;
      if (x < x1) run[y * W + x] = 0;
      from = x + 1;
    }
    let thick = 0;
    for (let x = x0; x < x1; x++) for (let y = y0, from = y0; y <= y1; y++) {
      if (y < y1 && run[y * W + x] > fine) continue;
      if (y - from > fine) thick += y - from;
      from = y + 1;
    }
    return thick >= need;
  };
  // does a thing RISE WHOLE from the field round an area: does nothing but the field cross the rim, and does a thing
  // rise in it? A field is whole when it lies in level layers (each row of the rim reads the same at the left and at
  // the right, and the top row and the bottom row are each one tone: the bands of a sky, the ground or the wall a
  // thing rises from) or in upright ones (the same, a quarter turned); `tw` px of a level side and `th` px of an
  // upright one may differ. The thing rises over `need` rows (columns, in upright layers) in an unbroken run, each
  // of them holding two px or more unlike the field of that row. The ragged or dithered line where two layers meet
  // rises over a few px only, and is the field itself.
  const rises = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ tw, /** @type {number} */ th, /** @type {number} */ need) => {
    if (x0 < 0 || y0 < 0 || x1 > W || y1 > H) return false;
    const xr = x1 - 1, yb = y1 - 1, tl = y0 * W + x0, tr = y0 * W + xr, bl = yb * W + x0;
    let across = 0, down = 0, top = 0, bottom = 0, left = 0, right = 0;
    for (let y = y0; y < y1; y++) { const i = y * W + x0, j = y * W + xr; if (!like(i, j)) across++; if (!like(i, tl)) left++; if (!like(j, tr)) right++; }
    for (let x = x0; x < x1; x++) { const i = y0 * W + x, j = yb * W + x; if (!like(i, j)) down++; if (!like(i, tl)) top++; if (!like(j, bl)) bottom++; }
    const level = across < th && top < tw && bottom < tw;
    if (!level && !(down < tw && left < th && right < th)) return false;
    // the field of a px: the rim px of its row (level layers) or of its column (upright ones)
    let run = 0;
    if (level) for (let y = y0 + 1; y < yb; y++) { let f = 0; for (let x = x0 + 1; x < xr && f < 2; x++) if (!like(y * W + x, y * W + x0)) f++; run = f >= 2 ? run + 1 : 0; if (run >= need) return true; }
    else for (let x = x0 + 1; x < xr; x++) { let f = 0; for (let y = y0 + 1; y < yb && f < 2; y++) if (!like(y * W + x, y0 * W + x)) f++; run = f >= 2 ? run + 1 : 0; if (run >= need) return true; }
    return false;
  };
  // an area grown over the structure that still agrees with its copy at (dx, dy): a line of px is taken in on a side
  // while it holds an edge and agrees px for px (the area's own means taken out; OBJECTS.stray of it may differ).
  // A LEVEL GROUND LINE IS AN EDGE IN EVERY COLUMN, so two rules keep a box that has taken in a whole thing from
  // running on along it into the next one: a box never grows into its own copy (it stays no wider than the offset, or
  // no taller), and a side that moves along the offset (left and right for a copy beside the area) is kept only as
  // far as its last line that held an edge ACROSS its way (a wall): the lines after it only followed an edge along.
  // Then a rim of plain field (OBJECTS.pad units) where that agrees too. The grown box is left in `gb`.
  const gb = new Int32Array(4);
  // an edge that falls a part of a px on in the copy, in a picture that was `resampled` to the common size (its
  // copies then lie at other phases, and one can come out a px wider): px i lies within the values of the copy's px beside j
  // (left, right, above, below), and j within those beside i. `d`: the copy's mean taken from the area's. A picture
  // at the common size, or enlarged a whole number of times, is compared px for px
  const within = (/** @type {number} */ v, /** @type {number} */ k, /** @type {number} */ d) =>
    v >= Math.min(L[k - 1], L[k + 1], L[k], L[k - W], L[k + W]) + d - 0.03 && v <= Math.max(L[k - 1], L[k + 1], L[k], L[k - W], L[k + W]) + d + 0.03;
  const shifted = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ d) => resampled && i >= W && j >= W && i < W * (H - 1) && j < W * (H - 1) && within(L[i], j, d) && within(L[j], i, -d);
  const growTo = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ dx, /** @type {number} */ dy, /** @type {number} */ ma, /** @type {number} */ mb) => {
    // one line of px beside the box: 0 = it differs from the copy, 1 = it agrees and is plain, 2 = it agrees and
    // holds edges that run along the side's way only, 3 = it agrees and holds an edge across it
    const line = (/** @type {number} */ side) => {
      const horiz = side < 2, at = side === 0 ? y0 - 1 : side === 1 ? y1 : side === 2 ? x0 - 1 : x1, a0 = horiz ? x0 : y0, a1 = horiz ? x1 : y1;
      const lo = horiz ? Math.max(0, -dy) : Math.max(0, -dx), hi = horiz ? Math.min(H, H - dy) : Math.min(W, W - dx);
      if (at < lo || at >= hi) return 0;
      const E = horiz ? ey : ex, A = horiz ? ex : ey, d = ma - mb;
      let same = 0, across = 0, along = 0;
      for (let q = a0; q < a1; q++) {
        const i = horiz ? at * W + q : q * W + at, j = i + dy * W + dx;
        if (Math.abs(L[i] - L[j] - d) <= 0.03 || shifted(i, j, d)) same++;
        across += E[i]; along += A[i];
      }
      return a1 - a0 - same <= Math.max(1, (a1 - a0) * OBJECTS.stray) ? (across ? 3 : along ? 2 : 1) : 0;
    };
    const take = (/** @type {number} */ side) => { if (side === 0) y0--; else if (side === 1) y1++; else if (side === 2) x0--; else x1++; };
    const ax = Math.abs(dx), ay = Math.abs(dy);
    let k0 = y0, k1 = y1, k2 = x0, k3 = x1;
    for (let moved = true, turns = 0; moved && turns < W + H; turns++) {
      moved = false;
      for (let side = 0; side < 4; side++) {
        // the box with this line would lie on its own copy
        if (side < 2 ? y1 - y0 >= ay && x1 - x0 > ax : x1 - x0 >= ax && y1 - y0 > ay) continue;
        const l = line(side);
        if (l < 2) continue;
        take(side); moved = true;
        if (l === 3) { if (side === 0) k0 = y0; else if (side === 1) k1 = y1; else if (side === 2) k2 = x0; else k3 = x1; }
      }
    }
    if (ax >= ay) { x0 = k2; x1 = k3; } else { y0 = k0; y1 = k1; }
    const pad = Math.max(2, Math.round(OBJECTS.pad * unit));
    for (let side = 0; side < 4; side++) for (let k = 0; k < pad && line(side) > 0; k++) take(side);
    gb[0] = x0; gb[1] = y0; gb[2] = x1; gb[3] = y1;
  };
  const sets = [], cover = new Uint8Array(W * H), grid = new Int32Array(gw * gh), stack = new Int32Array(gw * gh);
  // nearest offsets first: an area that maps onto ITSELF at a short offset is a lattice (panes, courses, a grid of
  // like cells), and its px are then left out at every longer offset too (the multiples of its period)
  const lattice = new Uint8Array(W * H), texMax = OBJECTS.period * unit;
  // is an area a lattice in itself? Its edge px that run ACROSS a direction (a step of L along it) land on like edge
  // px of the same value when the area is moved by one short offset along that direction: courses, panes, a grid of
  // like cells, whatever their tones. (An edge that runs ALONG the move lands on itself for any thing, so it does
  // not count.) A thing that is not periodic puts its edges on plain px when it is moved.
  const ex = new Uint8Array(W * H), ey = new Uint8Array(W * H);
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const i = y * W + x; if (Math.abs(L[i] - L[i + 1]) > 0.03) ex[i] = 1; if (Math.abs(L[i] - L[i + W]) > 0.03) ey[i] = 1; }
  const periodic = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1) => {
    const smin = Math.max(3, Math.round(4 * unit)), smax = Math.round(texMax);
    for (let axis = 0; axis < 2; axis++) {
      const E = axis ? ey : ex;
      let ne = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) ne += E[y * W + x];
      if (ne < 12) continue;
      for (let sft = smin; sft <= smax; sft++) {
        const ox = axis ? 0 : sft, oy = axis ? sft : 0;
        if (x1 + ox > W || y1 + oy > H) break;
        let hit = 0, seen = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const i = y * W + x;
          if (!E[i]) continue;
          seen++;
          if (E[i + oy * W + ox] && Math.abs(L[i] - L[i + oy * W + ox]) <= 0.05) hit++;
          if (seen - hit > ne * (1 - OBJECTS.lattice)) { y = y1; break; }
        }
        if (hit >= ne * OBJECTS.lattice) return true;
      }
    }
    return false;
  };
  const order = [...votes].filter(([, list]) => list.length >= 4).map(([off, list]) => ({ dx: (off % (2 * W)) - W, dy: ((off / (2 * W)) | 0) - H, list }))
    .sort((p, q) => Math.max(Math.abs(p.dx), Math.abs(p.dy)) - Math.max(Math.abs(q.dx), Math.abs(q.dy)));
  for (const { dx, dy, list } of order) {
    // the blocks of this offset that lie together: coarse cells joined across one empty cell (an object's corners
    // are joined through its plain inside only when it is small: a larger object joins through its own details)
    grid.fill(0);
    for (const p of list) grid[Math.min(gh - 1, ((((p / W) | 0) + B / 2) / G) | 0) * gw + Math.min(gw - 1, (((p % W) + B / 2) / G) | 0)] = -1;
    let label = 0;
    /** @type {number[][]} */ const boxes = [];
    for (let s0 = 0; s0 < grid.length; s0++) {
      if (grid[s0] !== -1) continue;
      label++;
      let top = 0; stack[top++] = s0; grid[s0] = label;
      while (top) {
        const c = stack[--top], cx = c % gw, cy = (c / gw) | 0;
        for (let v = -OBJECTS.join; v <= OBJECTS.join; v++) for (let u = -OBJECTS.join; u <= OBJECTS.join; u++) {
          const xx = cx + u, yy = cy + v;
          if (xx < 0 || yy < 0 || xx >= gw || yy >= gh || grid[yy * gw + xx] !== -1) continue;
          grid[yy * gw + xx] = label; stack[top++] = yy * gw + xx;
        }
      }
      boxes.push([W, H, 0, 0, 0]);
    }
    for (const p of list) {
      const ax = p % W, ay = (p / W) | 0, b = boxes[grid[Math.min(gh - 1, ((ay + B / 2) / G) | 0) * gw + Math.min(gw - 1, ((ax + B / 2) / G) | 0)] - 1];
      if (ax < b[0]) b[0] = ax; if (ay < b[1]) b[1] = ay; if (ax + B > b[2]) b[2] = ax + B; if (ay + B > b[3]) b[3] = ay + B; b[4]++;
    }
    for (const b of boxes) {
      const [x0, y0, x1, y1] = b, bw = x1 - x0, bh = y1 - y0;
      if (bw * bh < minPx || x0 + dx < 0 || y0 + dy < 0 || x1 + dx > W || y1 + dy > H) continue;
      // the whole area agrees with the place the offset points at (its own mean taken out: a haze or a light over one copy)
      let ma = 0, mb = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { ma += L[y * W + x]; mb += L[(y + dy) * W + x + dx]; }
      ma /= bw * bh; mb /= bw * bh;
      let same = 0, va = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = L[y * W + x] - ma, q = L[(y + dy) * W + x + dx] - mb; if (Math.abs(p - q) <= 0.03) same++; va += p * p; }
      if (same < bw * bh * OBJECTS.agree || va / (bw * bh) < 1e-4) continue;
      // a thing stands in the area (by lightness or by colour), or rises whole from its field here and at the copy;
      // else it is where bands meet, unless it is one corner of a thing in the area it grows into (whose rim is held
      // to the px the area itself allows). A thing rises by half the side of the smallest area or more
      const tw = Math.max(2, OBJECTS.touch * bw), th = Math.max(2, OBJECTS.touch * bh), rise = (OBJECTS.area * unit) / 2;
      const thing = (/** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by) => stands(ax, ay, bx, by, false) || stands(ax, ay, bx, by, true)
        || (rises(ax, ay, bx, by, tw, th, rise) && rises(ax + dx, ay + dy, bx + dx, by + dy, tw, th, rise));
      // a lattice is marked whatever it holds: a row of like cells that is no thing still keeps its px out of the
      // longer offsets (the multiples of its period)
      if (periodic(x0, y0, x1, y1)) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) lattice[y * W + x] = 1; continue; }
      if (Math.abs(dx) < bw && Math.abs(dy) < bh && Math.max(Math.abs(dx), Math.abs(dy)) <= texMax) {
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { lattice[y * W + x] = 1; lattice[(y + dy) * W + x + dx] = 1; }
        continue;
      }
      if (!thing(x0, y0, x1, y1)) { growTo(x0, y0, x1, y1, dx, dy, ma, mb); if (!thing(gb[0], gb[1], gb[2], gb[3])) continue; }
      let inLattice = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) inLattice += lattice[y * W + x];
      if (inLattice > bw * bh * 0.5) continue;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { cover[y * W + x] = 1; cover[(y + dy) * W + x + dx] = 1; }
      sets.push({ dx: Math.round(dx / unit), dy: Math.round(dy / unit), px: bw * bh, box: [x0 / W, y0 / H, bw / W, bh / H].map((v) => +v.toFixed(3)) });
    }
  }
  sets.sort((p, q) => q.px - p.px);
  let covered = 0;
  for (let i = 0; i < cover.length; i++) covered += cover[i];
  // copies of the largest area: the DISTINCT places it appears at (offsets a block apart are one place; a chain of
  // copies is found from each of its members, so the places are counted on the picture, not the offsets)
  let copies = sets.length ? 2 : 0;
  if (sets.length > 1) {
    const a = sets[0].box, bu = B / unit;
    /** @type {number[][]} */ const places = [[a[0] * W / unit, a[1] * H / unit]];
    const ax0 = places[0][0], ay0 = places[0][1], aw = a[2] * W / unit, ah = a[3] * H / unit;
    const onTop = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => Math.min(x + w, ax0 + aw) - Math.max(x, ax0) >= 0.5 * Math.min(w, aw) && Math.min(y + h, ay0 + ah) - Math.max(y, ay0) >= 0.5 * Math.min(h, ah);
    const add = (/** @type {number} */ x, /** @type {number} */ y) => { if (!places.some((q) => Math.abs(q[0] - x) <= bu && Math.abs(q[1] - y) <= bu)) places.push([x, y]); };
    for (const st of sets) {
      if (st.px < sets[0].px * 0.5) continue;
      const sx = st.box[0] * W / unit, sy = st.box[1] * H / unit, sw = st.box[2] * W / unit, sh = st.box[3] * H / unit;
      // the same area from the top one's place, or seen from another of its copies
      if (onTop(sx, sy, sw, sh)) add(ax0 + st.dx, ay0 + st.dy);
      else if (onTop(sx + st.dx, sy + st.dy, sw, sh)) add(ax0 - st.dx, ay0 - st.dy);
    }
    copies = Math.max(2, places.length);
  }
  const share = +((100 * covered) / (W * H)).toFixed(1);
  const flagged = sets.length > 0 && (o.minShare !== undefined ? share >= o.minShare : share >= OBJECTS.share100 || (copies >= OBJECTS.copies && share >= OBJECTS.copyShare));
  const top = sets[0];
  return { share, sets: sets.slice(0, 8), copies, flagged,
    text: flagged && top ? `${share} % of the frame is a px-for-px copy of another part of it: the area at ${Math.round(top.box[0] * 100)} %, ${Math.round(top.box[1] * 100)} % (${Math.round(top.box[2] * 100)} x ${Math.round(top.box[3] * 100)} % of the frame) appears again ${top.dx}, ${top.dy} units away${copies > 2 ? ` and ${copies} times in all` : ''}: one object stamped, or two things alike in that part. Look at the area: a whole object that repeats is built from a recipe with its own seed per instance, silhouette varied first; on a lit frame two like casters throw like shadows (read the albedo view instead)` : '' };
}

// ---------------------------------------------------------------- a figure of any body plan

/** Limits of figureRead. step: the Oklab distance at which a px is unlike a colour · ring: the width of the ring
 *  beside a part, as a share of the box's shorter side · colours: the ring colours kept (the most frequent), each
 *  holding `share` of the ring or more ·
 *  min: the share of a part's box the figure must occupy there for the part to read without a mask (a neck or two
 *  thin legs fill a few per cent of their third) · minPx: and never under this many px · seen: with a mask, the
 *  share of the part's own px that must stand off · inner: the value range under which a part is one flat tone. */
export const FIGURE_READ = Object.freeze({ step: 0.07, ring: 0.3, colours: 48, share: 0.02, min: 0.04, minPx: 4, seen: 0.6, inner: 0.05 });

/**
 * Does a figure separate from what is behind it, part by part, in ONE lit shot? The box is cut in three along its
 * LONGER side (a standing figure: top, middle, bottom; a four-legged or flying one: left, centre, right), and each
 * part is read against the ring of px just outside it. A px STANDS OFF when it is unlike EVERY colour of that ring
 * (FIGURE_READ.step), so a background of two tones, courses or stripes is not counted as figure, and a part that takes
 * the colour of what is beside it comes out empty.
 *   with a mask   a part reads when FIGURE_READ.seen of its OWN px (the mask's) stand off
 *   without one   the figure's px are not known: a part reads when the px that stand off fill FIGURE_READ.min of
 *                 its box or more. That is a hint: it cannot tell a figure from another thing in the box, and on a
 *                 background with more colours than the ring shows it reads too much. The page's own check with
 *                 exact masks (the figures() hook) is the verdict when there is one.
 * @param {Img} img the lit frame @param {number[]} box [x, y, w, h] px of the figure in the frame
 * @param {{ mask?: ArrayLike<number> | null, state?: string }} [o] mask: 1 per figure px, frame-sized (the page's own, when it has one)
 * @returns {{ state: string, ok: boolean, worst: string, parts: { name: string, seen: number, contrast: number, inner: number, ok: boolean }[], text: string }}
 *   seen: with a mask the share of the part's own px that stand off, else the share of the part's box that does
 *   (0..1) · contrast: |L figure − L behind| · inner: the value range inside the figure px (a part that is one flat
 *   tone has lost its drawing)
 */
export function figureRead(img, box, o = {}) {
  const P = labPlanes(img), W = P.w, H = P.h, FR = FIGURE_READ;
  const x0 = Math.max(0, Math.round(box[0])), y0 = Math.max(0, Math.round(box[1])), bw = Math.round(box[2]), bh = Math.round(box[3]);
  const tall = bh >= bw, names = tall ? ['top', 'middle', 'bottom'] : ['left', 'centre', 'right'];
  const ring = Math.max(2, Math.round(Math.min(bw, bh) * FR.ring)), d = img.data;
  const parts = [];
  /** @type {Map<number, number>} */ const count = new Map();
  for (let k = 0; k < 3; k++) {
    const px0 = tall ? x0 : x0 + Math.round((bw * k) / 3), px1 = tall ? x0 + bw : x0 + Math.round((bw * (k + 1)) / 3);
    const py0 = tall ? y0 + Math.round((bh * k) / 3) : y0, py1 = tall ? y0 + Math.round((bh * (k + 1)) / 3) : y0 + bh;
    // what is behind: the ring beside this part (not across the other parts, and not past the box's ends: what a
    // figure stands on is not what it stands against)
    const rx0 = px0 - (tall ? ring : 0), rx1 = px1 + (tall ? ring : 0), ry0 = py0 - (tall ? 0 : ring), ry1 = py1 + (tall ? 0 : ring);
    let n = 0, rl = 0;
    count.clear();
    for (let y = ry0; y < ry1; y++) for (let x = rx0; x < rx1; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H || (x >= x0 && x < x0 + bw && y >= y0 && y < y0 + bh)) continue;
      const i = y * W + x;
      if (o.mask && o.mask[i]) continue;
      n++; rl += P.L[i];
      const key = (d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2];
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    if (n) rl /= n;
    // the ring's colours, most frequent first: those that hold FIGURE_READ.share of it (a few px of something else
    // beside the figure are not the background); a ring of many small colours gives its commonest few
    const byCount = [...count].sort((p, q) => q[1] - p[1]), held = byCount.filter(([, c]) => c >= n * FR.share);
    const cols = (held.length ? held : byCount.slice(0, 8)).slice(0, FR.colours).map(([key]) => rgbToOklab((key >> 16) & 255, (key >> 8) & 255, key & 255));
    const step2 = FR.step * FR.step;
    let fig = 0, all = 0, own = 0, fl = 0, lo = 1, hi = 0;
    for (let y = Math.max(0, py0); y < Math.min(H, py1); y++) for (let x = Math.max(0, px0); x < Math.min(W, px1); x++) {
      const i = y * W + x;
      all++;
      if (o.mask) { if (!o.mask[i]) continue; own++; }
      let off = cols.length > 0;
      for (let c = 0; c < cols.length && off; c++) { const q = cols[c], dl = P.L[i] - q[0], da = P.a[i] - q[1], db = P.b[i] - q[2]; if (dl * dl + da * da + db * db < step2) off = false; }
      if (off) { fig++; fl += P.L[i]; if (P.L[i] < lo) lo = P.L[i]; if (P.L[i] > hi) hi = P.L[i]; }
    }
    const seen = o.mask ? (own ? fig / own : 0) : all ? fig / all : 0;
    parts.push({ name: names[k], seen: +seen.toFixed(2), contrast: +(fig ? Math.abs(fl / fig - rl) : 0).toFixed(3), inner: +(fig ? hi - lo : 0).toFixed(3),
      ok: o.mask ? seen >= FR.seen : fig >= Math.max(FR.minPx, FR.min * all) });
  }
  const bad = parts.filter((p) => !p.ok), flat = parts.filter((p) => p.ok && p.inner < FR.inner);
  const worst = parts.slice().sort((p, q) => p.seen - q.seen)[0];
  const state = o.state ?? '', of = o.mask ? 'of its px stand off' : 'of its box stands off';
  const text = bad.length ? `${state ? state + ': ' : ''}its ${bad.map((p) => p.name).join(' and ')} ${bad.length > 1 ? 'do' : 'does'} not stand off what is behind (${bad.map((p) => `${Math.round(p.seen * 100)} % ${of}`).join(', ')}): a rim or a lighter fill on the figure, a darker or plainer plane behind it, or a light that follows it`
    : flat.length ? `${state ? state + ': ' : ''}it reads as a silhouette, but its ${flat.map((p) => p.name).join(' and ')} ${flat.length > 1 ? 'are' : 'is'} one flat tone under this light: lift the fill on its plane or give it a second value`
      : `${state ? state + ': ' : ''}reads (${parts.map((p) => `${p.name} ${Math.round(p.seen * 100)} %`).join(', ')})`;
  return { state, ok: !bad.length, worst: worst.name, parts, text };
}
