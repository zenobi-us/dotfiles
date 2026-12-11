// @ts-check
// paint/backdrop — SILHOUETTE generators for the planes behind the play plane: ridgelines, skylines, crown bands, fog banks,
// columns / ruins, cloud banks, organic puff masses. They write TONE INDICES into a Plate (paint/plate.js), so a plane
// stays at the 2–4 tones that survive fog + palette snap, and you can carve / hang / shade before flushing.
//
// Depth-aware value: a farther plane gets FEWER tones, CLOSER to the haze and to each other, and smaller detail
// (planeTones() picks them from your ramp; pass `detail` < 1 to shrink features with distance). The renderer's fog
// adds its layer-anchored term on top. Rules measured on the style:
//   * per-plane tones ≥ ~0.15 albedo L apart, or fog + palette merge them;
//   * no stretch wider than ~180 px of a mid plane left empty; one set piece per screen and plane, no kind twice in a
//     row — a repeated silhouette is spotted at once (template correlation ≥ 0.8 reads as copy-paste);
//   * compose the masses WITH the light openings (carveOpening): far plane inside the opening, mid on its rim;
//   * everything is painted in LAYER px (ctx.toLayer for world anchors): rigid background, never screen-derived.
//
//   const tones = planeTones(ramp, 0.8, hazeColor, 3);                 // three tones for a z 0.80 plane
//   const P = new Plate(L.w, L.h);
//   ridgeline(P, { base: 0.62, amp: 0.22, tone: 2, lit: 3, seed });
//   P.flush(L.brush({ z: 0.8, occ: 0, emis: 0 }), tones);

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';

/** the frame unit a plate painter's px defaults scale by: `o.unit` (a k, [w, h] or a Scale), the plate's own view, or
 *  the ambient frame (core/scale.js). Sizes are written as at 640 × 360; a size you pass is px of your plate.
 *  @param {any} P @param {any} o */
const unitK = (P, o) => scaleOf(o && o.unit !== undefined && o.unit !== null ? o.unit : P).k;
import { Plate, softCap } from './plate.js';
import { compressTones, hazeAmount, rampAt } from './tone.js';

export { Plate };

/**
 * `n` tones for a plane at depth z: your ramp compressed toward `haze` by hazeAmount(z) (× `haze` strength), steps
 * that merged dropped, then `n` picked spread across what is left (dark → light). Tone index k in a Plate = entry k − 1.
 * @param {number[]} ramp @param {number} z @param {number} haze haze colour (0xRRGGBB, usually your sky/fog tone)
 * @param {number} n @param {{ strength?: number, minDL?: number, from?: number, to?: number }} [o]
 *   strength scales the haze (1) · from/to = 0..1 slice of the ramp to pick from (0.15 / 0.75: no black, no highlight)
 */
export function planeTones(ramp, z, haze, n, o = {}) {
  const lo = Math.round((o.from ?? 0.15) * (ramp.length - 1)), hi = Math.round((o.to ?? 0.75) * (ramp.length - 1));
  const slice = ramp.slice(Math.min(lo, hi), Math.max(lo, hi) + 1);
  const c = compressTones(slice, haze, hazeAmount(z) * (o.strength ?? 1), { minDL: o.minDL ?? 0.03 });
  if (c.length <= n) return c;
  /** @type {number[]} */ const out = [];
  for (let i = 0; i < n; i++) out.push(rampAt(c, Math.round((i * (c.length - 1)) / Math.max(1, n - 1))));
  return out;
}

/**
 * RIDGELINE: a mountain / hill / drift / roof-mass profile filled down to the bottom. Height = base + amp·(smooth
 * fbm + a ridged term that makes peaks), slope-capped so it never jumps; optional `lit` tone on the slopes that face
 * the light (a band `litW` px deep, broken into runs) and a `dark` tone on the opposite flank.
 * @param {Plate} P
 * @param {{ base: number, amp: number, tone: number, seed: number, freq?: number, ridge?: number, slope?: number,
 *           lit?: number, dark?: number, litW?: number, lightX?: number, x0?: number, x1?: number, detail?: number,
 *           period?: number }} o
 *   base / amp as fractions of the plate height (top = 0) · freq: features per px (0.006) · ridge 0..1 sharpness (0.5)
 *   · slope: max rise px per px (2) · lightX: −1 light from the left, +1 from the right · detail: feature scale (1) ·
 *   period: px after which the profile repeats exactly (0 = never): a layer of a looping pan (water.js tileLayer)
 * @returns {Int16Array} the top y per column (for placing things on the ridge)
 */
export function ridgeline(P, o) {
  const W = P.w, H = P.h, seed = o.seed, f = (o.freq ?? 0.006 / unitK(P, o)) / (o.detail ?? 1), rg = o.ridge ?? 0.5;
  const x0 = Math.max(0, o.x0 ?? 0), x1 = Math.min(W - 1, o.x1 ?? W - 1), per = Math.round(o.period ?? 0);
  const raw = (/** @type {number} */ x) => {
    const s = valueNoise(x * f, 0.5, seed) * 0.6 + valueNoise(x * f * 2.3, 1.5, seed + 1) * 0.3 + valueNoise(x * f * 6.1, 2.5, seed + 2) * 0.1;
    const r = 1 - Math.abs(valueNoise(x * f * 1.4, 3.5, seed + 3) * 2 - 1);
    return H * (o.base - o.amp * (s * (1 - rg) + r * r * rg - 0.35) * 1.6);
  };
  // period: the profile repeats every `per` px — the last B px of each period blend into the start of the next
  const B = per > 0 ? Math.max(1, Math.min(per / 3, 0.6 / f)) : 0;
  const prof = (/** @type {number} */ x) => {
    if (!(per > 0)) return raw(x);
    const m = ((x % per) + per) % per;
    if (m <= per - B) return raw(m);
    const t = (m - (per - B)) / B, e = t * t * (3 - 2 * t);
    return raw(m) * (1 - e) + raw(m - per) * e;
  };
  // envelope from below = limit how fast the profile may RISE (negate: softCap limits increases). With a period the
  // envelope runs over one extra period first, so the copy that is kept has its full left context.
  const ext = per > 0 ? per : 0, top = new Float32Array(W + ext).fill(-H);
  for (let x = x0 - ext; x <= x1; x++) top[x + ext] = -prof(x);
  softCap(top, o.slope ?? 2);
  const yAt = (/** @type {number} */ x) => -top[per > 0 ? ext + (((x % per) + per) % per) : x];
  const out = new Int16Array(W).fill(-1);
  const lx = o.lightX ?? -1, litW = o.litW ?? 3;
  for (let x = x0; x <= x1; x++) {
    const y = Math.round(yAt(x));
    if (y >= H) continue;
    out[x] = Math.max(0, y);
    P.vspan(x, y, H - 1, o.tone);
    if (o.lit || o.dark) {
      const xm = per > 0 ? ((x % per) + per) % per : x;
      const dy = yAt(per > 0 ? x + 1 : Math.min(x1, x + 1)) - yAt(per > 0 ? x - 1 : Math.max(x0, x - 1));   // > 0: falling toward +x
      const facing = dy * -lx;                                           // > 0: the slope faces the light
      const run = valueNoise(xm * 0.05, 7.7, seed + 9) > 0.35;
      if (o.lit && facing > 0.35 && run) P.vspan(x, y, y + litW - 1 + ((hash2(xm >> 1, 3, seed) * 2) | 0), o.lit);
      else if (o.dark && facing < -0.6 && run) P.vspan(x, y, y + Math.round(litW * 2.5), o.dark);
    }
  }
  return out;
}

/**
 * SKYLINE: a row of blocky masses (buildings, stacks, crates, cliffs, machines) standing on `base`: widths and heights
 * long-tailed, gaps between some, optional setbacks (a narrower block on top), pitched roofs, thin spires / masts.
 * Returns each main block as [x, y, w, h] so you can add windows / signs / lights (paint/emissive.js) per block.
 * @param {Plate} P
 * @param {{ base: number, tone: number, seed: number, minW?: number, maxW?: number, minH?: number, maxH?: number,
 *           gap?: number, setback?: number, roof?: number, spire?: number, edge?: number, x0?: number, x1?: number, detail?: number }} o
 *   base (fraction of the height: the ground line) · minW/maxW px (14 / 56) · minH/maxH px (30 / 140) · gap: chance of
 *   a gap after a block (0.3) · setback / roof / spire: chances 0..1 (0.35 / 0.2 / 0.15) · edge: tone index for a 1 px
 *   lighter edge on one side of each block (0 = none) · detail: scales sizes (smaller on far planes)
 * @returns {Array<[number, number, number, number]>}
 */
export function skyline(P, o) {
  const H = P.h, seed = o.seed, k = (o.detail ?? 1) * unitK(P, o), yb = Math.round(H * o.base);
  const minW = (o.minW ?? 14) * k, maxW = (o.maxW ?? 56) * k, minH = (o.minH ?? 30) * k, maxH = (o.maxH ?? 140) * k;
  const x1 = Math.min(P.w, o.x1 ?? P.w);
  /** @type {Array<[number, number, number, number]>} */ const blocks = [];
  let x = o.x0 ?? 0, i = 0;
  while (x < x1) {
    const w = Math.round(minW + Math.pow(hash2(i, 1, seed), 1.3) * (maxW - minW));
    const h = Math.round(minH + Math.pow(hash2(i, 2, seed), 1.8) * (maxH - minH));
    const y = yb - h;
    P.rect(x, y, w, h + (H - yb), o.tone);
    blocks.push([x, y, w, h]);
    if (o.edge) P.vspan(hash2(i, 9, seed) < 0.5 ? x : x + w - 1, y, yb, o.edge);
    if (hash2(i, 3, seed) < (o.setback ?? 0.35) && w > 10) {
      const sw = Math.round(w * (0.4 + 0.35 * hash2(i, 4, seed))), sh = Math.round(h * (0.12 + 0.25 * hash2(i, 5, seed)));
      const sx = x + Math.round((w - sw) * hash2(i, 6, seed));
      P.rect(sx, y - sh, sw, sh, o.tone);
    } else if (hash2(i, 7, seed) < (o.roof ?? 0.2) && w > 8) {
      const rh = Math.round(w * (0.25 + 0.3 * hash2(i, 8, seed)));
      for (let j = 0; j < rh; j++) { const hw = (w / 2) * (1 - j / rh); P.hspan(x + w / 2 - hw, x + w / 2 + hw - 1, y - j - 1, o.tone); }
    }
    if (hash2(i, 10, seed) < (o.spire ?? 0.15)) {
      const sx = x + Math.round(w * (0.2 + 0.6 * hash2(i, 11, seed))), sl = Math.round((8 + 30 * hash2(i, 12, seed)) * k);
      P.rect(sx, y - sl, 2, sl, o.tone);
    }
    x += w;
    if (hash2(i, 13, seed) < (o.gap ?? 0.3)) x += Math.round((4 + 26 * hash2(i, 14, seed)) * k);
    i++;
  }
  return blocks;
}

/**
 * PUFF MASS: an organic mass of overlapping round tufts (foliage, cloud, smoke, hedge, bush, snow heap): each tuft gets
 * a CAP (a smaller disc pushed toward the light) and an UNDER crescent; tufts are painted bottom → top so an upper
 * tuft's dark underside lies over the cap of the one below — a lobed outline with dark pockets, never a flat blob.
 * @param {Plate} P @param {number} cx @param {number} cy @param {number} rx @param {number} ry
 * @param {{ under: number, body: number, cap: number }} t tone indices @param {number} seed
 * @param {{ puff?: number, shade?: number, lightX?: number }} [o] puff = mean tuft radius (from the size, 3–5.5) ·
 *   shade 0..1 how much of the far-from-light side gets no cap (0.5) · lightX −1 light from the left (default) / +1
 */
export function puffMass(P, cx, cy, rx, ry, t, seed, o = {}) {
  const pr = Math.min(Math.max(rx, ry), o.puff ?? Math.max(3, Math.min(5.5 * Math.max(1, unitK(P, o)), Math.min(rx, ry) * 0.34)));
  const n = Math.max(5, Math.round((rx * ry * 2.6) / (pr * pr)));
  const shade = o.shade ?? 0.5, lx = o.lightX ?? -1;
  const xs = new Float32Array(n), ys = new Float32Array(n), rs = new Float32Array(n), order = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const a = hash2(i, 1, seed) * 6.2832, lobe = 0.74 + 0.36 * valueNoise(Math.cos(a) * 1.5 + 4, Math.sin(a) * 1.5 + 4, seed + 7);
    const d = Math.sqrt(hash2(i, 2, seed)) * lobe;
    xs[i] = cx + Math.cos(a) * rx * d; ys[i] = cy + Math.sin(a) * ry * d; rs[i] = pr * (0.72 + 0.56 * hash2(i, 3, seed)); order[i] = i;
  }
  order.sort((p, q) => ys[q] - ys[p] || p - q);
  for (let k = 0; k < n; k++) {
    const i = order[k], x = xs[i], y = ys[i], r = rs[i];
    const u = (x - cx) / rx * -lx, v = (y - cy) / ry;                  // u > 0: away from the light
    const low = v * 0.8 + u * 0.35 > 1 - shade * 1.3;
    const body = low ? t.under : t.body, cap = low ? t.body : t.cap;
    const cxp = x + lx * r * 0.3, cyp = y - r * 0.42, cr2 = r * r * 0.4, ur2 = r * r * 0.86 * 1.5, r2 = r * r;
    for (let py = Math.floor(y - r); py <= Math.ceil(y + r); py++) {
      for (let px = Math.floor(x - r); px <= Math.ceil(x + r); px++) {
        const dx = px + 0.5 - x, dy = py + 0.5 - y;
        if (dx * dx + dy * dy > r2) continue;
        const ex = px + 0.5 - cxp, ey = py + 0.5 - cyp, e2 = ex * ex + ey * ey;
        P.put(px, py, e2 <= cr2 ? cap : e2 > ur2 ? t.under : body);
      }
    }
  }
}

/**
 * CROWN BAND: a band of puff masses along x hanging down from the top (or standing on `base` with `up`),
 * lumps of varying size with gaps, so the edge is lobed; detail scales with distance.
 * @param {Plate} P
 * @param {{ edge: number, depth: number, tones: { under: number, body: number, cap: number }, seed: number,
 *           up?: boolean, size?: number, gaps?: number, x0?: number, x1?: number, lightX?: number }} o
 *   edge: y of the band's lower edge (hanging) or its upper edge (up) · depth px of mass behind the edge ·
 *   size: mean puff-mass radius px (18) · gaps 0..1 chance of a gap between masses (0.2)
 */
export function crownBand(P, o) {
  const seed = o.seed, sz = o.size ?? Math.max(4, Math.round(18 * unitK(P, o))), x1 = Math.min(P.w + sz, o.x1 ?? P.w + sz);
  const t = o.tones;
  // the solid band behind the edge
  if (o.up) P.rect(o.x0 ?? 0, o.edge + sz * 0.5, (o.x1 ?? P.w) - (o.x0 ?? 0), P.h, t.under);
  else P.rect(o.x0 ?? 0, 0, (o.x1 ?? P.w) - (o.x0 ?? 0), Math.max(0, o.edge - o.depth * 0.5), t.body);
  let x = (o.x0 ?? 0) - sz, i = 0;
  while (x < x1) {
    const r = sz * (0.6 + 0.8 * Math.pow(hash2(i, 1, seed), 1.4));
    if (hash2(i, 2, seed) >= (o.gaps ?? 0.2)) {
      const y = o.up ? o.edge + r * 0.6 : o.edge - r * (0.4 + 0.3 * hash2(i, 3, seed));
      puffMass(P, x + r, y, r * 1.25, r * 0.85, t, seed + i * 13, { lightX: o.lightX });
    }
    x += r * (1.1 + 0.8 * hash2(i, 4, seed));
    i++;
  }
}

/**
 * COLUMN / PILLAR / POST / TOWER (and its ruin): a shaft from `top` to `bottom` with an optional base and capital
 * (wider bands), drum seams (tone `seam` every `drum` px, 1 px), and a BROKEN top (ragged stepped break) when `broken`.
 * @param {Plate} P
 * @param {{ x: number, w: number, top: number, bottom: number, tone: number, seed: number, seam?: number, drum?: number,
 *           base?: number, capital?: number, broken?: boolean, lean?: number }} o
 *   base / capital: px height of the wider foot / head (0 = none) · lean: px over the height
 */
export function column(P, o) {
  const seed = o.seed, h = o.bottom - o.top;
  let top = o.top;
  if (o.broken) top += Math.round(h * (0.08 + 0.25 * hash2(1, 2, seed)));
  for (let y = top; y < o.bottom; y++) {
    const f = (y - o.top) / Math.max(1, h), xs = o.x + (o.lean ?? 0) * (1 - f);
    let w = o.w;
    if (o.base && y >= o.bottom - o.base) w = o.w + 4;
    if (o.capital && !o.broken && y < o.top + o.capital) w = o.w + (y < o.top + Math.ceil(o.capital / 2) ? 6 : 4);
    let xl = xs - w / 2, xr = xs + w / 2 - 1;
    if (o.broken && y < top + 10) {                                       // ragged break: steps of 2 px
      const cut = Math.max(0, (10 - (y - top)) * (0.4 + 0.5 * valueNoise(y * 0.3, 1, seed)));
      if (hash2(3, 4, seed) < 0.5) xl += Math.round(cut * 1.4); else xr -= Math.round(cut * 1.4);
      if (xr - xl < 2) continue;
    }
    const seam = o.seam && o.drum && (y - o.top) % o.drum === 0 && y > top + 1;
    P.hspan(xl, xr, y, seam ? o.seam : o.tone);
  }
}

/**
 * CLOUD BANK: clusters of puff masses with FLAT-ish bottoms (clouds, fog banks, distant tree walls, smoke shelves) on a
 * floor line at `bottom`: each cluster is a few puffs stacked higher toward its middle (a heaped mass, not a strip), with
 * clear sky between clusters (`gaps`), the floor flat with a 1–2 px ragged lift. `top` caps how high a cluster rises.
 * @param {Plate} P
 * @param {{ top: number, bottom: number, tones: { under: number, body: number, cap: number }, seed: number, size?: number,
 *           gaps?: number, puff?: number, x0?: number, x1?: number, lightX?: number }} o
 *   size: mean puff radius px (16) · gaps 0..1: share of the line left as open sky (0.4) · puff: tuft size as a share of
 *   a puff (0.5; small tufts read as bubbles on a far plane)
 */
export function cloudBank(P, o) {
  const seed = o.seed, sz = o.size ?? Math.max(4, Math.round(16 * unitK(P, o))), x0 = o.x0 ?? 0, x1 = o.x1 ?? P.w, gaps = o.gaps ?? 0.4;
  const t = o.tones, band = Math.max(4, o.bottom - o.top);
  let x = x0 - sz, i = 0;
  while (x < x1 + sz) {
    const w = sz * (3 + 5 * hash2(i, 1, seed));                       // cluster width
    if (hash2(i, 2, seed) >= gaps) {
      const n = 3 + Math.floor(w / sz);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n, rise = Math.sin(Math.PI * u) * (0.55 + 0.45 * hash2(i, k + 3, seed));
        const rad = sz * (0.55 + 0.6 * rise + 0.3 * hash2(k, i, seed + 5));
        const cy = o.bottom - Math.min(band, rad * 0.6 + rise * band * 0.7);
        puffMass(P, x + u * w, cy, rad * 1.3, rad * 0.75, t, seed + i * 7 + k * 101, { lightX: o.lightX, shade: 0.35, puff: Math.max(3, rad * (o.puff ?? 0.5)) });
      }
    }
    x += w * (1 + 0.5 * hash2(i, 9, seed));
    i++;
  }
  // flat underside: cut what hangs below the bank's floor, keep a 1–2 px ragged lift
  for (let xx = Math.max(0, x0); xx < Math.min(P.w, x1); xx++) {
    const lift = (valueNoise(xx * 0.08, 2.2, seed) * 2.5) | 0;
    for (let y = o.bottom - lift; y < Math.min(P.h, o.bottom + sz); y++) P.put(xx, y, 0);
  }
}

/**
 * FOG BANK: a band of fog lying on water, low ground or between tree planes, painted as tone INDICES so it reads as a
 * FORM, never one flat mid-tone area: a rolling top of lobes at two scales whose edge facing the light gets a lit rim
 * (`lit`), a body (`body`), a deeper lower half in long horizontal patches (`deep`), wisps lifting off the top and a
 * ragged lower fringe that breaks into streak rows. Emitters inside or behind it (`lights`: flat [x, y, r, …]) raise
 * the tone around them in a NOISY shape (never a round disc): body → lit, and `glow` near the centre. Paint it on its
 * own Plate between two tree planes (what is behind sinks into it), then flush to the layer between them.
 * @param {Plate} P
 * @param {{ top: number, depth: number, seed: number, x0?: number, x1?: number, roll?: number, cell?: number,
 *           tones?: { deep?: number, body?: number, lit?: number, glow?: number }, light?: ArrayLike<number>,
 *           lights?: ArrayLike<number>, wisps?: number, fringe?: number }} o
 *   top: y of the bank's mean top · depth: px from the top to the fringe · roll: lobe height px (depth · 0.35) ·
 *   cell: mean big-lobe width px (70) · tones (1 deep, 2 body, 3 lit, 4 glow; 0 = skip that part) · light: direction
 *   TOWARD the key ([-0.5, -1]) · lights: emitters [x, y, r, …] · wisps 0..1 (0.35) · fringe px of streak rows under
 *   the body (depth · 0.3)
 * @returns {number} px written
 */
export function fogBank(P, o) {
  const seed = o.seed, x0 = Math.max(0, Math.floor(o.x0 ?? 0)), x1 = Math.min(P.w, Math.ceil(o.x1 ?? P.w));
  const depth = Math.max(4, o.depth), roll = o.roll ?? depth * 0.35, cell = o.cell ?? Math.max(8, Math.round(70 * unitK(P, o)));
  const T = { deep: 1, body: 2, lit: 3, glow: 4, ...(o.tones || {}) };
  const L0 = o.light ? o.light[0] : -0.5, L1 = o.light ? o.light[1] : -1, LL = Math.hypot(L0, L1) || 1, lx = L0 / LL, ly = L1 / LL;
  const wisps = o.wisps ?? 0.35, fringe = Math.max(0, Math.round(o.fringe ?? depth * 0.3));
  const W = x1 - x0, top = new Float32Array(W + 4);
  // the top: the upper envelope of round lobes at two scales (big rolls, small rolls riding on them)
  top.fill(o.top + roll);
  for (const [sc, hh] of [[1, 1], [0.38, 0.45]]) {
    let x = x0 - cell * sc, i = 0;
    while (x < x1 + cell * sc) {
      const w = cell * sc * (0.55 + 0.9 * hash2(i, 11, seed + sc * 97)), r = w * 0.62;
      const cy = o.top + roll - roll * hh * (0.35 + 0.65 * hash2(i, 12, seed + sc * 97)) + r * 0.62;
      for (let k = Math.max(x0, Math.floor(x - r)); k <= Math.min(x1 - 1, Math.ceil(x + r)); k++) {
        const dx = k + 0.5 - x, e = r * r - dx * dx;
        if (e <= 0) continue;
        const yy = cy - Math.sqrt(e) * 0.62;
        if (yy < top[k - x0]) top[k - x0] = yy;
      }
      x += w * (0.6 + 0.5 * hash2(i, 13, seed + sc * 97));
      i++;
    }
  }
  let n = 0;
  const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ v) => { if (v > 0) { P.put(x, y, v); n++; } };
  for (let x = x0; x < x1; x++) {
    const ty = Math.round(top[x - x0]), slope = (top[Math.min(W - 1, x - x0 + 2)] - top[Math.max(0, x - x0 - 2)]) / 4;
    const nl = Math.hypot(slope, 1), face = (slope * lx - ly) / nl;   // the top edge's normal (slope, −1) · light
    const rim = face > 0.55 ? 2 : face > 0.1 ? 1 : 0;
    const bottom = o.top + roll + depth - Math.round(depth * 0.18 * valueNoise(x * 0.02, 3.1, seed));
    for (let y = ty; y < bottom + fringe; y++) {
      if (y < 0 || y >= P.h) continue;
      if (y >= bottom) {                                               // the fringe: streak rows that thin out
        const u = (y - bottom) / Math.max(1, fringe);
        if (valueNoise(x * 0.035, y * 0.5, seed + 21) < 0.35 + 0.6 * u) continue;
      }
      const dIn = y - ty, deepAt = depth * (0.5 + 0.3 * valueNoise(x * 0.012, y * 0.08, seed + 31));
      let v = dIn < rim ? T.lit : dIn > deepAt ? T.deep : T.body;
      if (!v) v = T.body;
      put(x, y, v);
    }
    // wisps: short horizontal tongues lifting off the top
    for (let y = ty - Math.round(roll * 0.8); y < ty - 1; y++) {
      if (y < 0) continue;
      if (valueNoise(x * 0.05, y * 0.45, seed + 41) > 1 - wisps * 0.45 && valueNoise(x * 0.011, 7.7, seed + 43) > 0.45) put(x, y, T.body);
    }
  }
  // emitters: a shaped brighter patch, never a disc
  const ls = o.lights || [];
  for (let k = 0; k + 2 < ls.length; k += 3) {
    const cx = ls[k], cy = ls[k + 1], r = ls[k + 2];
    for (let y = Math.floor(cy - r * 1.3); y <= Math.ceil(cy + r * 1.3); y++) for (let x = Math.floor(cx - r * 1.3); x <= Math.ceil(cx + r * 1.3); x++) {
      const v = P.get(x, y);
      if (!v || x < x0 || x >= x1) continue;
      const dx = x + 0.5 - cx, dy = (y + 0.5 - cy) * 2.2, a = Math.atan2(dy, dx);   // spread along the bank
      const reach = r * (0.7 + 0.6 * valueNoise(Math.cos(a) * 1.6 + k, Math.sin(a) * 1.6, seed + 51)) * (0.85 + 0.3 * valueNoise(x * 0.09, y * 0.2, seed + 53));
      const d = Math.hypot(dx, dy) / reach;
      if (d >= 1) continue;
      const nv = d < 0.45 && T.glow ? T.glow : v === T.deep ? T.body : T.lit || v;
      if (nv !== v) P.put(x, y, nv);
    }
  }
  return n;
}
