// @ts-check
// paint/surface — EDGE TREATMENTS read from the baker's surface fields (ctx.surface: per px solid material, dist to
// air, runs up/dn/lf/rt to air, sky exposure, corners). Every function is a pure function of the fields + world px +
// seed, so it is deterministic, continues across tiles and stays rigid.
//
// The style's rule for terrain: SILHOUETTE FIRST (subtract from the collision mask within a tolerance: ragged
// undersides, wobbling walls, chipped corners — walkable tops stay within 2 px of the collision line), THEN the
// interior by warped distance classes, THEN edge reads by whole ramp steps. Edge reads are MATERIAL, not light: a
// worn/lighter top ≤ 2 steps over its body, a damp/dirty underside 1 step under, a darker seam where a wall meets a
// floor. The engine's sun, cast shadows and bevel normals do the light — never paint a sun-lit top and a black belly.
// Relief is better made with DEPTH BYTES (caps/lips nearer: zb − 4…6, mortar/recesses farther: zb + 1…6): the light
// reads depth steps as form.
//
// SIZES. The edge treatments (erodeEdge, edgeStep, depthFalloff, reliefZ, cornerChips, capColumn) are measured against
// the COLLISION TILES they dress (the caller's; 8 px), not against the frame: their px do not scale with the frame;
// for another tile size pass your own numbers (or `scale`). Everything that shapes a MASS (reliefNormals' rounding,
// bumps and ledges; the reach of shadeNormals and castKeyShade) is written as at 640 × 360 and scales with the frame the
// buffer is baked for (core/scale.js; `unit` pins it).
//
//   const S = ctx.surface, pb = ctx.layers.play;
//   for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) {
//     const i = y * S.w + x; if (!S.solid[i]) continue;
//     if (erodeEdge(S, i, x, y, seed)) continue;                       // ragged silhouette
//     const step = body + edgeStep(S, i, x, y, seed);                  // +1 worn top rows, −1 underside, …
//     pb.zb = baseZb + reliefZ(S, i);                                   // lips nearer, deep body farther
//     pb.put(x, y, rampAt(ramp, step));
//   }

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';

/** @typedef {import('../world/bake.js').Surface} Surface */

/**
 * Should this solid px be REMOVED to give the mass a natural silhouette? Undersides erode 0..`under` px in scallops
 * (thicker bodies erode more), side faces wobble 0..`side` px, walkable tops are kept (gameplay line) unless `top` > 0.
 * The result is still within a few px of the collision mask, so art and collision agree.
 * Solves: masses that read as tile-shaped blocks.
 * @param {Surface} S @param {number} i px index (y·S.w + x) @param {number} x @param {number} y @param {number} seed
 * @param {{ under?: number, side?: number, top?: number, scale?: number }} [o] max px eaten (default under 6, side 3, top 0)
 */
export function erodeEdge(S, i, x, y, seed, o = {}) {
  const d = S.dn[i], u = S.up[i], l = S.lf[i], r = S.rt[i];
  const sc = o.scale ?? 1;
  const under = o.under ?? 6;
  if (under > 0 && d <= under) {
    const thick = u + d - 1;                                            // vertical thickness of the mass here
    const cap = thick <= 9 ? Math.min(1, under) : thick <= 17 ? Math.min(3, under) : under;
    const e = valueNoise(x * 0.23 * sc, y * 0.13 * sc, seed + 7) * (cap + 0.99) - 0.4;
    if (d <= (e | 0)) return true;
  }
  const side = o.side ?? 3;
  if (side > 0 && u > 2) {
    const w = (valueNoise(y * 0.21 * sc, (x >> 4) + 0.5, seed + 11) * (side + 0.3) - 0.9) | 0;
    if (l <= w || r <= w) return true;
  }
  const top = o.top ?? 0;
  if (top > 0 && u <= top && ((valueNoise(x * 0.3 * sc, y * 0.05, seed + 13) * (top + 0.99)) | 0) >= u) return true;
  return false;
}

/**
 * Whole-step edge read for a solid px: +`topSteps` on the first `topRows` rows under air (a worn, lighter walk line —
 * the row count wobbles by 1 px so it is not a ruled line), −`underSteps` on the `underRows` rows above air, −1 where the
 * wall runs into a floor below it within `seamRows` (readability seam), 0 elsewhere. Walls get `wallSteps` on the
 * `wallCols` px facing air. Steps are relative to whatever body step you paint.
 * Solves: masses whose edges vanish against each other once lit (every platform needs an edge whatever the light).
 * @param {Surface} S @param {number} i @param {number} x @param {number} y @param {number} seed
 * @param {{ topRows?: number, topSteps?: number, underRows?: number, underSteps?: number, wallCols?: number, wallSteps?: number }} [o]
 * @returns {number}
 */
export function edgeStep(S, i, x, y, seed, o = {}) {
  const u = S.up[i], d = S.dn[i];
  const tr = o.topRows ?? 2;
  if (u <= tr + (hash2(x >> 1, y >> 3, seed + 17) < 0.35 ? 1 : 0) - (hash2(x >> 2, y >> 3, seed + 18) < 0.2 ? 1 : 0)) return o.topSteps ?? 1;
  if (d <= (o.underRows ?? 1)) return -(o.underSteps ?? 1);
  const wc = o.wallCols ?? 0;
  if (wc > 0 && (S.lf[i] <= wc || S.rt[i] <= wc)) return o.wallSteps ?? -1;
  return 0;
}

/**
 * Wall/body falloff by distance to air as a step offset: 0 within `near` px of air, −1 to `mid`, −2 deeper (by default),
 * with warped borders. A material that darkens toward its core (damp earth, deep rock, dense foliage) — NOT a shadow.
 * Keep it ≤ 2 steps. @param {Surface} S @param {number} i @param {number} x @param {number} y @param {number} seed
 * @param {{ near?: number, mid?: number, steps?: number, warp?: number }} [o]
 */
export function depthFalloff(S, i, x, y, seed, o = {}) {
  const near = o.near ?? 6, mid = o.mid ?? 16, steps = o.steps ?? 2, warp = o.warp ?? 3;
  const dist = S.dist[i];
  if (dist < near - warp) return 0;
  const dd = dist + (valueNoise(x * 0.08, y * 0.08, seed + 23) - 0.5) * 2 * warp;
  return dd < near ? 0 : dd < mid ? -Math.min(1, steps) : -steps;
}

/**
 * Depth-byte relief offset for a solid px of the play plane: lips/caps on the top rows come NEARER (−`lip`), the deep
 * body sits FARTHER (+`deep` past `deepAt` px from air). Add it to the material's base depth byte. The light reads the
 * step as form and casts contact shadows from lips onto what is below.
 * @param {Surface} S @param {number} i @param {{ lip?: number, lipRows?: number, deep?: number, deepAt?: number }} [o]
 */
export function reliefZ(S, i, o = {}) {
  if (S.up[i] <= (o.lipRows ?? 2)) return -(o.lip ?? 4);
  if (S.dist[i] > (o.deepAt ?? 10)) return o.deep ?? 2;
  return 0;
}

/**
 * Chip at a convex outline corner: true for px within `r` (default 2) of a convex corner of the mask that should be
 * removed, in 2 px clumps (never a single missing px). Uses S.corners. Build the lookup once: chips = cornerChips(S, seed).
 * Solves: perfectly square tile corners.
 * @param {Surface} S @param {number} seed @param {{ r?: number, share?: number }} [o] share = corners that get a chip (0.7)
 * @returns {Uint8Array} per px 1 = chip (remove or paint as a recess)
 */
export function cornerChips(S, seed, o = {}) {
  const out = new Uint8Array(S.w * S.h), r = o.r ?? 2, share = o.share ?? 0.7;
  for (const c of S.corners) {
    if (!c.convex || hash2(c.x, c.y, seed + 29) > share) continue;
    // (sx, sy) points into the open quadrant, so the solid corner px is the one on the other side of the vertex;
    // the chip is a small triangle (legs n = 1..r px) cut from that px inward
    const cx = c.sx > 0 ? c.x - 1 : c.x, cy = c.sy > 0 ? c.y - 1 : c.y;
    const n = 1 + ((hash2(c.x, c.y, seed + 31) * r) | 0);
    for (let k = 0; k <= n; k++) {
      for (let j = 0; j <= n - k; j++) {
        const X = c.sx > 0 ? cx - k : cx + k, Y = c.sy > 0 ? cy - j : cy + j;
        if (X >= 0 && Y >= 0 && X < S.w && Y < S.h && S.solid[Y * S.w + X]) out[Y * S.w + X] = 1;
      }
    }
  }
  return out;
}

// ---- growth cap (anything that settles ON tops: growth, snow, sand, dust, scale, slime …) -------------------------

const CW = 11, LN = 6, CS = 16;
const cX = new Int32Array(CS).fill(0x7fffffff), cY = new Int32Array(CS), cSeed = new Int32Array(CS), cK = new Float32Array(CS);
const cN = new Uint8Array(CS), cMax = new Float32Array(CS), cH = new Int8Array(CS);
const cT = new Float32Array(CS * LN), cI = new Float32Array(CS * LN), cR = new Float32Array(CS * LN);

/** Result slot of capAt(): t = depth of the lump that owns the px, ry = that lump's full depth, id = its hash, tmax = column depth, crown = px the cap rises over the top line (0..2). */
export const CAP = { t: 0, ry: 0, id: 0, tmax: 0, crown: 0 };

/**
 * GROWTH CAP: a ROW OF OVERLAPPING LUMPS hanging from a top line — fat mounds, thin stretches and BALD GAPS — instead of
 * an even band. One lump per ~11 px of top, width and depth from a slow "swell" stretched hard; each lump has its own
 * profile (pointed … boxy) and a nibbled 2 px edge; a small lump in front of a big one keeps its outline.
 * capColumn(x, key, seed, o) → the cap depth (px) of column x; then capOwner(x, ue) says which lump owns the px `ue`
 * rows under the visible top (for crown / heart / belly zoning by lump). `key` = something constant along the top
 * (its row for a flat top). Measured good targets: bald columns 6–10 %, thickness p10–p90 ≈ 4–22 px.
 * @param {number} x @param {number} key @param {number} seed
 * @param {{ scale?: number, bald?: number, swell?: number, maxDepth?: number }} [o]
 *   scale = depth multiplier (shelter / density: 0.3 sheltered … 1 open), bald = 0..0.5 how much of the swell is bald
 *   (default 0.185), swell = swell frequency per px (0.034), maxDepth px (30)
 * @returns {number}
 */
export function capColumn(x, key, seed, o = {}) {
  const k = o.scale ?? 1, s = x & (CS - 1);
  if (cX[s] === x && cY[s] === key && cSeed[s] === seed && cK[s] === k) { CAP.crown = cH[s]; return cMax[s]; }
  cX[s] = x; cY[s] = key; cSeed[s] = seed; cK[s] = k;
  const bald = o.bald ?? 0.185, sw = o.swell ?? 0.034, maxD = o.maxDepth ?? 30;
  const k0 = Math.floor(x / CW);
  let n = 0, tmax = 0, hmax = 0;
  for (let q = k0 - 2; q <= k0 + 2 && n < LN; q++) {
    const cx = (q + 0.15 + 0.7 * hash2(q, key, seed + 11)) * CW;
    const m = (valueNoise(cx * sw, key * 0.05, seed + 36) - bald) / 0.6;
    if (m <= 0) continue;                                              // bald stretch
    const id = hash2(q, key, seed + 14);
    if (id < 0.07) continue;                                           // a lump is missing
    const mm = m > 1 ? 1 : m, big = mm * mm * (3 - 2 * mm);
    const rx = 5 + 3.5 * hash2(q, key, seed + 13) + 10 * big;
    const dx = Math.abs((x + 0.5 - cx) / rx);
    if (dx >= 1) continue;
    const ry = Math.min(maxD, (1.6 + 28 * big) * (0.42 + 0.72 * id)) * k;
    const pw = 1.4 + 1.2 * hash2(q, key, seed + 16);
    const prof = Math.pow(1 - Math.pow(dx, pw), 1 / pw);
    let t = ry * prof;
    if (t > 5 && hash2(x >> 1, q + key, seed + 18) < 0.3) t -= 1.2;  // nibbled edge, 2 px teeth
    if (t < 1) continue;
    cT[s * LN + n] = t; cI[s * LN + n] = id; cR[s * LN + n] = ry; n++;
    if (t > tmax) tmax = t;
    const hb = (ry > 17 ? 2.2 : ry > 7 ? 1.3 : 0.4) * prof;
    if (hb > hmax) hmax = hb;
  }
  cN[s] = n; cMax[s] = tmax; cH[s] = hmax >= 1.7 ? 2 : hmax >= 0.8 ? 1 : 0;
  CAP.crown = cH[s];
  return tmax;
}

/**
 * Which lump owns the cap px `ue` rows below the visible top of column x (call capColumn for x first). Writes CAP.
 * @param {number} x @param {number} ue @returns {boolean} false below every lump (the body shows)
 */
export function capOwner(x, ue) {
  const s = x & (CS - 1), n = cN[s];
  let best = 1e9, id = 0, ry = 0;
  for (let j = 0; j < n; j++) { const t = cT[s * LN + j]; if (t + 0.5 >= ue && t < best) { best = t; id = cI[s * LN + j]; ry = cR[s * LN + j]; } }
  CAP.tmax = cMax[s];
  if (best > 1e8) { CAP.t = 0; CAP.id = 0; CAP.ry = 0; return false; }
  CAP.t = best; CAP.id = id; CAP.ry = ry;
  return true;
}

/**
 * Step offset inside a cap lump by zone: crown (top 1–3 rows of the lump, +1, with notches), heart (0), belly (lower
 * 40 %, −1), with zone borders combed into 2 px teeth. Call after capOwner. Avoids "pillow" caps: lit crown,
 * crease only on the lower 40 %, no outline ring.
 * @param {number} x @param {number} ue rows under the visible top @param {number} seed
 */
export function capZone(x, ue, seed) {
  const t = CAP.t;
  const crownRows = t > 12 ? 3 : t > 5 ? 2 : 1;
  const tooth = hash2(x >> 1, (ue >> 1) + 3, seed + 51) < 0.3 ? 1 : 0;
  if (ue < crownRows + tooth && hash2(x >> 1, 7, seed + 52) > 0.12) return 1;
  if (ue > t * 0.6 + tooth) return -1;
  return 0;
}

/**
 * Sky exposure of a px interpolated between tile columns (no 8 px steps in anything that scales with it).
 * @param {Surface} S @param {number} x @param {number} y @param {number} [tile] tile size in px (8)
 */
export function skySmooth(S, x, y, tile = 8) {
  const fx = (x - (tile / 2 - 0.5)) / tile, t0 = Math.floor(fx), t = fx - t0;
  const a = S.sky(t0 * tile, y), b = S.sky((t0 + 1) * tile, y);
  return a + (b - a) * t;
}

/**
 * Distance (1..r, or r + 1 when farther) from a back-structure px to the nearest px that is neither back structure nor
 * solid. Use it to break up the outline of back walls / trunks behind the play plane (no collision there).
 * @param {Surface} S @param {number} x @param {number} y @param {number} r
 */
export function backEdge(S, x, y, r) {
  const W = S.w, H = S.h, b = S.back, s = S.solid;
  for (let k = 1; k <= r; k++) {
    if (x - k >= 0) { const i = y * W + x - k; if (!b[i] && !s[i]) return k; }
    if (x + k < W) { const i = y * W + x + k; if (!b[i] && !s[i]) return k; }
    if (y - k >= 0) { const i = (y - k) * W + x; if (!b[i] && !s[i]) return k; }
    if (y + k < H) { const i = (y + k) * W + x; if (!b[i] && !s[i]) return k; }
  }
  return r + 1;
}

// ---- relief normals: big masses read as lit FORMS ---------------------------------------------------------------

let RH = new Float32Array(0), RH2 = new Float32Array(0), RID = new Int16Array(0), RID2 = new Int16Array(0);

/** Default relief bumps: [frequency per px, height px] — broad swells, then mid knobs. */
const RELIEF_BUMPS = Object.freeze([[0.02, 3.5], [0.065, 1.2]]);

/**
 * RELIEF NORMALS: give a big mass a faceted 2D normal field so the ENGINE's light models it — the key light (sun, and
 * behind the play plane `sun.wrap` × N·L) and point lights (`lights.normal`) turn one albedo into lit faces, shaded
 * flanks and a rounded rim. Light is still computed, never painted: change `sun.dir` and the form re-lights.
 *
 * A height field is built over the mass: a DOME from the distance to air (rises over `round` px from the outline to
 * `bulge` px) plus noise SWELLS and KNOBS (`bumps`, stretched by `grain`: > 1 = horizontal strata, < 1 = vertical
 * flutes). Its slope gives the normal, which is then QUANTISED into `facets` directions × the `tilt` levels (plus flat):
 * the light gives every facet ONE flat tone, so a dome reads as cut planes, never as the smooth gradient that the palette
 * snap turns into contour rings. Lone px and 1 px slivers of a facet are joined to their neighbours (clusters, not speckle).
 *
 * Works on any Surface: ctx.surface of the grid (play plane) or maskSurface(mask, w, h) of a painted shape (any layer).
 * Touches only px that are solid in S AND filled in pb (in the z range, of the material); writes nx / ny only.
 * Run it AFTER painting the mass; the play layer's finish pass still bevels the outline afterwards.
 *
 *   const S = maskSurface(P.d, L.w, L.h, { edgeSolid: { bottom: true } });
 *   reliefNormals(L, S, { seed, round: 14, bulge: 10, grain: 1.6 });       // a broad, strata-ish far mass
 *   reliefNormals(ctx.layers.play, ctx.surface, { seed, round: 6, bumps: [[0.05, 4], [0.14, 1.4]] });   // knobbly ground
 *
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {Surface} S
 * @param {{ seed?: number, round?: number, bulge?: number, bumps?: ReadonlyArray<readonly [number, number]>, grain?: number,
 *   facets?: number, tilt?: ReadonlyArray<number>, strength?: number, smooth?: number, mat?: number, zMin?: number, zMax?: number,
 *   x0?: number, y0?: number, x1?: number, y1?: number, ox?: number, oy?: number, unit?: any,
 *   ledges?: { every?: number, lip?: number, shade?: number, gaps?: number, wobble?: number, phase?: number } }} [o]
 *   (round, the default bumps and ledges.every are as at 640 × 360 and scale with the frame)
 *   round px over which the outline rounds off (10) · bulge dome height px (0.8 × round; 0 = no dome, bumps only) ·
 *   bumps [[freq, height px], …] (two octaves: swells + knobs) · grain x stretch of the bumps (1) · facets directions (8)
 *   · tilt normal lengths of the levels, flattest first ([0.4, 0.75]; a normal under half the first level stays flat)
 *   · strength scales every level (1) · smooth 3×3 blur passes of the height (1: a ragged outline does not stripe its
 *   rim; 0 = off) · mat only px of this material id · zMin / zMax only px in this z range ·
 *   x0..y1 box in S px (inclusive) · ox / oy offset of S inside pb (pb px = S px + offset) ·
 *   ledges { every, lip, shade, gaps, wobble, phase } — horizontal LEDGES across the face (terraces, courses, strata
 *   steps): every `every` px (14) a `lip` px row facing UP (1: a high sun lights it) over `shade` px facing DOWN (2: the
 *   step's own shadow on the face below), broken into stretches (`gaps` 0..1 share missing, 0.35), the line wandering
 *   ± `wobble` px (2), shifted down by `phase` px (0); both take the strongest tilt level. Under a high sun this is what gives a face its value
 *   structure: bright line, dark line, mid face (light.md §12).
 * @returns {number} px whose normal was written
 */
export function reliefNormals(pb, S, o = {}) {
  const uk = scaleOf(o.unit ?? pb).k;
  const seed = o.seed ?? 0, round = Math.max(1, o.round ?? Math.max(1, Math.round(10 * uk))), bulge = o.bulge ?? round * 0.8;
  const bumps = o.bumps ?? (uk === 1 ? RELIEF_BUMPS : [[0.02 / uk, 3.5 * uk], [0.065 / uk, 1.2 * uk]]), grain = o.grain ?? 1, facets = Math.max(3, o.facets ?? 8);
  const tilt = o.tilt ?? [0.4, 0.75], str = o.strength ?? 1, nl = tilt.length;
  const ox = o.ox ?? 0, oy = o.oy ?? 0, mat = o.mat ?? 0;
  const zb0 = o.zMin === undefined ? 1 : Math.round(o.zMin * 255), zb1 = o.zMax === undefined ? 255 : Math.round(o.zMax * 255);
  const x0 = Math.max(0, o.x0 ?? 0), y0 = Math.max(0, o.y0 ?? 0);
  const x1 = Math.min(S.w - 1, o.x1 ?? S.w - 1), y1 = Math.min(S.h - 1, o.y1 ?? S.h - 1);
  if (x1 < x0 || y1 < y0) return 0;
  // box with a 1 px margin (the slope at the outline reads the air beside it)
  const bx = Math.max(0, x0 - 1), by = Math.max(0, y0 - 1), bw = Math.min(S.w - 1, x1 + 1) - bx + 1, bh = Math.min(S.h - 1, y1 + 1) - by + 1;
  const n = bw * bh;
  if (RH.length < n) { RH = new Float32Array(n + (n >> 2)); RH2 = new Float32Array(n + (n >> 2)); RID = new Int16Array(n + (n >> 2)); RID2 = new Int16Array(n + (n >> 2)); }
  const Hh = RH, ID = RID, ID2 = RID2;
  const u = pb.aux, PW = pb.w, PH = pb.h;
  /** is S px (x, y) part of the mass this call shades? */
  const inMass = (/** @type {number} */ x, /** @type {number} */ y) => {
    const m = S.solid[y * S.w + x];
    if (!m || (mat && m !== mat)) return false;
    const px = x + ox, py = y + oy;
    if (px < 0 || py < 0 || px >= PW || py >= PH) return false;
    const z = u[(py * PW + px) * 4];
    return z !== 0 && z >= zb0 && z <= zb1;
  };
  // 1. height: dome from the distance to air + noise swells / knobs; 0 off the mass
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const sx = bx + x, sy = by + y, k = y * bw + x;
      if (!inMass(sx, sy)) { Hh[k] = 0; continue; }
      const t = S.dist[sy * S.w + sx] / round, q = t >= 1 ? 0 : 1 - t;
      let h = bulge * Math.sqrt(1 - q * q);
      for (let b = 0; b < bumps.length; b++) {
        const f = bumps[b][0];
        h += bumps[b][1] * (valueNoise((sx * f) / grain, sy * f, seed + 701 + b * 37) - 0.5) * 2;
      }
      Hh[k] = h;
    }
  }
  // 1b. smooth: a ragged outline gives a ragged distance field, and every tooth its own facet (stripes along the edge)
  for (let pass = 0; pass < (o.smooth ?? 1); pass++) {
    const T = RH2;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const k = y * bw + x;
      T[k] = (Hh[x > 0 ? k - 1 : k] + Hh[k] + Hh[x < bw - 1 ? k + 1 : k]) / 3;
    }
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const k = y * bw + x;
      Hh[k] = (T[y > 0 ? k - bw : k] + T[k] + T[y < bh - 1 ? k + bw : k]) / 3;
    }
  }
  // 2. slope → normal → facet id (0 flat, 1 + level · facets + sector)
  const TAU = Math.PI * 2, sect = TAU / facets;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const k = y * bw + x, sx = bx + x, sy = by + y;
      if (sx < x0 || sy < y0 || sx > x1 || sy > y1 || !inMass(sx, sy)) { ID[k] = -1; continue; }
      const hl = x > 0 ? Hh[k - 1] : Hh[k], hr = x < bw - 1 ? Hh[k + 1] : Hh[k];
      const ht = y > 0 ? Hh[k - bw] : Hh[k], hb = y < bh - 1 ? Hh[k + bw] : Hh[k];
      const gx = (hr - hl) * 0.5, gy = (hb - ht) * 0.5, inv = 1 / Math.sqrt(1 + gx * gx + gy * gy);
      const nx = -gx * inv, ny = -gy * inv, len = Math.sqrt(nx * nx + ny * ny);
      let lv = -1;
      for (let j = 0; j < nl; j++) if (len >= tilt[j] * (j === 0 ? 0.5 : 0.5 + 0.5 * tilt[j - 1] / tilt[j])) lv = j;
      if (lv < 0) { ID[k] = 0; continue; }
      let s = Math.round(Math.atan2(ny, nx) / sect);
      s = ((s % facets) + facets) % facets;
      ID[k] = 1 + lv * facets + s;
    }
  }
  // 2b. ledges: an up-facing lip row over down-facing shade rows, every `every` px, broken into stretches
  const lg = o.ledges;
  if (lg) {
    const every = Math.max(4, lg.every ?? Math.round(14 * uk)), lip = Math.max(1, lg.lip ?? 1), shade = Math.max(0, lg.shade ?? 2);
    const gaps = lg.gaps ?? 0.35, wob = lg.wobble ?? 2, lt = nl - 1;
    const up = 1 + lt * facets + ((Math.round(-Math.PI / 2 / sect) % facets) + facets) % facets;
    const dn = 1 + lt * facets + ((Math.round(Math.PI / 2 / sect) % facets) + facets) % facets;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const k = y * bw + x;
        if (ID[k] < 0) continue;
        const sx = bx + x, sy = by + y, j = sy * S.w + sx;
        if (S.up[j] <= lip + 1 || S.dn[j] <= shade + 1 || S.lf[j] <= 1 || S.rt[j] <= 1) continue;   // the outline keeps its rim
        const yy = sy + (lg.phase ?? 0) + Math.round(wob * (valueNoise((sx * 0.045) / (grain * uk), 0.5, seed + 801) - 0.5) * 2);
        const b = Math.floor(yy / every), r = yy - b * every;
        if (r >= lip + shade) continue;
        if (valueNoise((sx * 0.03) / (grain * uk), b * 1.7 + 0.3, seed + 803) < gaps) continue;
        ID[k] = r < lip ? up : dn;
      }
    }
  }
  // 3. join: a px that shares its facet with no 4-neighbour takes the facet its neighbours agree on (twice)
  for (let pass = 0; pass < 2; pass++) {
    ID2.set(ID.subarray(0, n));
    for (let y = 1; y < bh - 1; y++) {
      for (let x = 1; x < bw - 1; x++) {
        const k = y * bw + x, c = ID2[k];
        if (c < 0) continue;
        const l = ID2[k - 1], r = ID2[k + 1], t = ID2[k - bw], b = ID2[k + bw];
        if (l === c || r === c || t === c || b === c) continue;
        let d = -1;
        if (l >= 0 && (l === r || l === t || l === b)) d = l;
        else if (r >= 0 && (r === t || r === b)) d = r;
        else if (t >= 0 && t === b) d = t;
        else d = l >= 0 ? l : r >= 0 ? r : t >= 0 ? t : b;
        if (d >= 0) ID[k] = d;
      }
    }
  }
  // 4. write
  let count = 0;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const id = ID[y * bw + x];
      if (id < 0) continue;
      const i = ((by + y + oy) * PW + bx + x + ox) * 4;
      if (id === 0) { u[i + 2] = 128; u[i + 3] = 128; count++; continue; }
      const lv = ((id - 1) / facets) | 0, s = (id - 1) % facets, m = Math.min(1, tilt[lv] * str), a = s * sect;
      u[i + 2] = Math.round(128 + 127 * m * Math.cos(a)); u[i + 3] = Math.round(128 + 127 * m * Math.sin(a));
      count++;
    }
  }
  return count;
}

// ---- shade normals: the key's own shadow inside a mass ----------------------------------------------------------

/**
 * SHADE NORMALS: px of a mass that the key cannot reach — a ray toward the light leaves the mass, crosses air and hits
 * the mass again within `reach` px (under an arch, below a cap or an overhang, inside a recess) — get a normal that
 * faces AWAY from the light. The engine's key then leaves them in shade (fill, bounce and fog still light them).
 * Behind the play plane the engine casts no shadows at all, so this is how a far mass gets the shadow under its
 * overhangs. It bakes the sun's direction: a scene whose key turns a lot (a day cycle) re-bakes or skips it.
 * Run it after reliefNormals. Touches only solid px of S that are filled in pb; writes nx / ny only.
 *
 *   shadeNormals(L, S, { dir: env.sun.dir, reach: 60 });
 *
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {Surface} S
 * @param {{ dir?: ArrayLike<number>, reach?: number, tilt?: number, ox?: number, oy?: number, unit?: any }} [o]
 *   dir: the direction the light TRAVELS, as env.sun.dir ([0.35, 0.94]) · reach px a shadow can span (48, scaled) · tilt
 *   normal length (0.75) · ox / oy offset of S inside pb
 * @returns {number} px shaded
 */
export function shadeNormals(pb, S, o = {}) {
  let dx = o.dir ? +o.dir[0] : 0.35, dy = o.dir ? +o.dir[1] : 0.94;
  const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const reach = Math.max(1, o.reach ?? scaleOf(o.unit ?? pb).px(48)), t = o.tilt ?? 0.75, ox = o.ox ?? 0, oy = o.oy ?? 0;
  const nxB = Math.round(128 + 127 * t * dx), nyB = Math.round(128 + 127 * t * dy);
  const u = pb.aux, PW = pb.w, PH = pb.h, W = S.w, H = S.h;
  let count = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!S.solid[y * W + x]) continue;
      const px = x + ox, py = y + oy;
      if (px < 0 || py < 0 || px >= PW || py >= PH) continue;
      const i = (py * PW + px) * 4;
      if (u[i] === 0) continue;
      let air = false, hit = false;
      for (let k = 1; k <= reach; k++) {
        const qx = Math.round(x - dx * k), qy = Math.round(y - dy * k);
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) break;
        if (!S.solid[qy * W + qx]) air = true;
        else if (air) { hit = true; break; }
      }
      if (!hit) continue;
      u[i + 2] = nxB; u[i + 3] = nyB; count++;
    }
  }
  return count;
}

// ---- key shade: part of a background band out of the key, its form kept ---------------------------------------

/**
 * KEY SHADE, painted: on a layer BEHIND the play plane, write how deep each painted px sits in the key's shadow (0 =
 * full key, 1 = full shade) into its occ byte. The engine reads it when `env.sun.farShadow` is set: the key there is
 * × mix(1, farShadow, shade); the normals, the fill (with `ambient.form`), the fog and its `fog.form` are untouched, so a
 * shaded part keeps its relief instead of turning one flat value (what normals hand-set away from the light do). Baked
 * into the layer: rigid. Values are resolved to `levels` flat steps (2: 0 / ½ / 1 — a half-tone band at the edge).
 * Combines with earlier calls by max.
 *
 *   // the valley floor is still in the shade of a ridge: everything under a wavy line
 *   paintKeyShade(L, (x, y) => (y > 300 + 14 * valueNoise(x * 0.02, 0, seed) ? 1 : 0));
 *
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {(x: number, y: number) => number} fn shade 0..1 of layer px (x, y)
 * @param {{ levels?: number, x?: number, y?: number, w?: number, h?: number, zMin?: number, zMax?: number }} [o]
 *   levels of the shade (2) · the rect to visit (the whole layer) · zMin / zMax: only px whose z (0..1) is in range
 * @returns {number} px given some shade
 */
export function paintKeyShade(pb, fn, o = {}) {
  const lv = Math.max(1, Math.round(o.levels ?? 2));
  const x0 = Math.max(0, o.x ?? 0), y0 = Math.max(0, o.y ?? 0);
  const x1 = Math.min(pb.w, x0 + (o.w ?? pb.w)), y1 = Math.min(pb.h, y0 + (o.h ?? pb.h));
  const zMin = o.zMin === undefined ? 1 : Math.max(1, Math.round(o.zMin * 255)), zMax = o.zMax === undefined ? 255 : Math.round(o.zMax * 255);
  const a = pb.albedo, u = pb.aux;
  let count = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * pb.w + x) * 4, zb = u[i];
    if (zb < zMin || zb > zMax) continue;
    const v = fn(x, y);
    if (!(v > 0)) continue;
    const q = Math.round(Math.min(1, v) * lv) / lv, b = Math.round(q * 255);
    if (b > a[i + 3]) a[i + 3] = b;
    if (b > 0) count++;
  }
  return count;
}

/**
 * KEY SHADE, cast: px of a mass on a BACKGROUND layer that the key cannot reach get key shade (paintKeyShade explains
 * the byte and env.sun.farShadow). A px is in shade when a ray toward the light leaves the mass, crosses air and meets
 * the mass again within `reach` px (an overhang, an arch, the next ridge or peak between it and a low sun), or — with
 * `body` — when more than `body` px of its own mass stand between it and the light (the deep part of a mass seen in
 * cut-away, lit only near its top). Three rays fanned ± `spread`, averaged over a small box (`soft`), give flat shade
 * with a half-tone band at its edge that widens with the distance to the caster. Unlike shadeNormals it leaves the normals alone: the shaded part keeps its form.
 *
 *   castKeyShade(L, S, { dir: env.sun.dir, reach: 140 });       // + env.sun.farShadow 0.1–0.25
 *
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {Surface} S the mass (maskSurface or ctx.surface)
 * @param {{ dir?: ArrayLike<number>, reach?: number, body?: number, spread?: number, soft?: number, levels?: number,
 *   ox?: number, oy?: number, unit?: any }} [o]
 *   dir: the direction the light TRAVELS, as env.sun.dir ([0.35, 0.94]) · reach px a cast shadow can span (64, scaled) ·
 *   body px of own mass toward the light before a px is in shade (0 = off) · spread tan of the fan's half angle (0.05) ·
 *   soft: radius of the box the shade is averaged over (2) · levels of the result (2: 0 / ½ / 1) · ox / oy offset of S
 *   inside pb
 * @returns {number} px given some shade
 */
export function castKeyShade(pb, S, o = {}) {
  let dx = o.dir ? +o.dir[0] : 0.35, dy = o.dir ? +o.dir[1] : 0.94;
  const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const reach = Math.max(1, o.reach ?? scaleOf(o.unit ?? pb).px(64)), body = Math.max(0, o.body ?? 0), sp = Math.max(0, o.spread ?? 0.05);
  const ox = o.ox ?? 0, oy = o.oy ?? 0, W = S.w, H = S.h, PW = pb.w, PH = pb.h, a = pb.albedo, u = pb.aux;
  /** 1 when the ray toward the light (rotated by tan t) from (x, y) is blocked @param {number} x @param {number} y @param {number} t */
  const blocked = (x, y, t) => {
    const rx = -(dx - t * dy), ry = -(dy + t * dx), rl = Math.hypot(rx, ry), ux = rx / rl, uy = ry / rl;
    let air = false, own = 0;
    for (let k = 1; k <= reach; k++) {
      const qx = Math.round(x + ux * k), qy = Math.round(y + uy * k);
      if (qx < 0 || qy < 0 || qx >= W || qy >= H) return 0;
      if (!S.solid[qy * W + qx]) air = true;
      else if (air) return 1;
      else if (body > 0 && ++own > body) return 1;
    }
    return 0;
  };
  // 1. the share of the three rays that are blocked, per px of the mass
  const sh = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!S.solid[y * W + x]) continue;
    sh[y * W + x] = (blocked(x, y, 0) + (sp > 0 ? blocked(x, y, sp) + blocked(x, y, -sp) : 2 * blocked(x, y, 0))) / 3;
  }
  // 2. averaged over a (2·soft + 1)² box of the mass (single rays through a ragged outline hatch the shade in streaks),
  //    then resolved to 0 / ½ / 1: flat shade, a half-tone band at its edge
  const rad = Math.max(0, Math.round(o.soft ?? 2)), lv = Math.max(1, Math.round(o.levels ?? 2));
  let count = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!S.solid[y * W + x]) continue;
    const px = x + ox, py = y + oy;
    if (px < 0 || py < 0 || px >= PW || py >= PH) continue;
    const i = (py * PW + px) * 4;
    if (u[i] === 0) continue;
    let t = 0, n = 0;
    for (let j = Math.max(0, y - rad); j <= Math.min(H - 1, y + rad); j++) for (let k = Math.max(0, x - rad); k <= Math.min(W - 1, x + rad); k++) {
      if (S.solid[j * W + k]) { t += sh[j * W + k]; n++; }
    }
    const q = Math.round((t / n) * lv) / lv;
    if (q <= 0) continue;
    const b = Math.round(q * 255);
    if (b > a[i + 3]) a[i + 3] = b;
    count++;
  }
  return count;
}

// ---- shape normals: built forms (domes, columns, cones, boxes) --------------------------------------------------

/** Result slot of shapeNormal(): the quantised normal (−1..1, y down). */
export const SHAPE_N = { nx: 0, ny: 0 };
const SN_TILT = Object.freeze([0.4, 0.75]), SN_ROUND = Object.freeze([0.35, 0.75]);

/**
 * Snap a normal to `facets` directions × the `tilt` levels (flat under half the first), like reliefNormals: every
 * facet takes ONE flat tone from the light — planes, never the smooth gradient that the palette snap turns into rings.
 * For CUT forms (rock, boxes, cones) and small round ones. On a round form over ~40 px these ring × sector cells show
 * as a facet mosaic: use bandNormal() there (bands that follow the form).
 * Writes SHAPE_N. @param {number} nx @param {number} ny @param {number} facets @param {ReadonlyArray<number>} tilt
 * @param {boolean} [stagger] every other tilt level turned half a sector (round forms: no spokes)
 */
export function quantNormal(nx, ny, facets, tilt, stagger = false) {
  const len = Math.sqrt(nx * nx + ny * ny);
  let lv = -1;
  for (let j = 0; j < tilt.length; j++) if (len >= tilt[j] * (j === 0 ? 0.5 : 0.5 + 0.5 * tilt[j - 1] / tilt[j])) lv = j;
  if (lv < 0) { SHAPE_N.nx = 0; SHAPE_N.ny = 0; return SHAPE_N; }
  // stagger: every other level turns half a sector, so facet edges do not line up into spokes (a ball, not a pie)
  const sect = (Math.PI * 2) / facets, off = stagger && (lv & 1) ? sect / 2 : 0;
  const a = Math.round((Math.atan2(ny, nx) - off) / sect) * sect + off;
  const cx = Math.cos(a), sy = Math.sin(a);
  SHAPE_N.nx = Math.abs(cx) < 1e-9 ? 0 : tilt[lv] * cx; SHAPE_N.ny = Math.abs(sy) < 1e-9 ? 0 : tilt[lv] * sy;
  return SHAPE_N;
}

/** signed lengths of the band normals, most lit → shade, for 3 … 6 bands (none is 0: every band carries a normal) */
const BAND_TILT = Object.freeze([
  Object.freeze([0.75, 0.15, -0.55]), Object.freeze([0.8, 0.4, -0.1, -0.6]), Object.freeze([0.8, 0.5, 0.2, -0.25, -0.65]),
  Object.freeze([0.82, 0.58, 0.32, 0.08, -0.3, -0.68]),
]);
/** upper limits of each band as a share of the way from the most lit point to the far edge */
const BAND_CUT = Object.freeze([
  Object.freeze([0.3, 0.72]), Object.freeze([0.2, 0.47, 0.76]), Object.freeze([0.14, 0.34, 0.57, 0.8]), Object.freeze([0.11, 0.27, 0.45, 0.64, 0.83]),
]);
/** Result slot of bandNormal(): the band, 0 = the lit crown … steps − 1 = the shade. */
export const BAND = { level: 0, s: 0 };

/**
 * The BAND of a round form that a normal falls in, for a notional light: bands are the lines of equal light on a
 * ball (a cap round its most lit point, then crescents round that cap, then a shade crescent on the far edge), so
 * they FOLLOW THE FORM — never the ring × sector cells of quantNormal, which the palette snap turns into a facet
 * mosaic on anything over ~40 px. `s` is the light of the notional key on the normal, as a share 0 (the most lit
 * point) … 1 (the far edge); `add` shifts it (a wobble, a crease, a mass-wide term) before it is cut into bands.
 * @param {number} nx @param {number} ny the form's own normal (−1..1, y down; a ball: its unit-disc coordinates)
 * @param {number} lx @param {number} ly unit direction TOWARD the light in the picture plane
 * @param {number} az how much the light comes from the viewer's side (0 = raking, bands straight … 0.8 = frontal)
 * @param {number} steps bands, 3 … 6 @param {number} [add]
 * @returns {number} the band, 0 … steps − 1 (also in BAND.level; BAND.s = the share before the cut)
 */
export function bandIndex(nx, ny, lx, ly, az, steps, add = 0) {
  return bandOf(bandShare(nx, ny, lx, ly, az) + add, steps);
}

/**
 * The share 0 (the most lit point) … 1 (the far edge) of bandIndex() before it is cut into bands: mix it with your own
 * terms, then cut it with bandOf(). @param {number} nx @param {number} ny @param {number} lx @param {number} ly @param {number} az
 */
export function bandShare(nx, ny, lx, ly, az) {
  const l2 = nx * nx + ny * ny, k = l2 > 1 ? 1 / Math.sqrt(l2) : 1, h = Math.sqrt(Math.max(0, 1 - az * az));
  const d = (nx * lx + ny * ly) * k * h + Math.sqrt(Math.max(0, 1 - Math.min(1, l2))) * az;       // −h … 1
  return (1 - d) / (1 + h);
}

/** Cut a share (bandShare) into `steps` bands: 0 = crown … steps − 1 = shade (also BAND.level, BAND.s). @param {number} s @param {number} steps */
export function bandOf(s, steps) {
  const cut = BAND_CUT[(steps < 3 ? 3 : steps > 6 ? 6 : steps | 0) - 3];
  let lv = 0;
  while (lv < cut.length && s > cut[lv]) lv++;
  BAND.level = lv; BAND.s = s;
  return lv;
}

/** the signed normal lengths of `steps` bands (most lit first): the list `tilt` of bandNormal defaults to */
export const bandTilt = (/** @type {number} */ steps) => BAND_TILT[(steps < 3 ? 3 : steps > 6 ? 6 : steps | 0) - 3];

const BN_LIGHT = Object.freeze([-0.5, -1]);
/**
 * BANDED normal of a round form (SHAPE_N): the band of bandIndex() and ONE normal for the whole band, along the
 * light's own axis — toward it on the crown, turned away in the shade band — so each band takes one flat tone from
 * the key and the bands step down the form in `steps` values (4–5 reads as a hand-shaded ball; a lit crown, a body,
 * a shade crescent). Use it for every round form over ~40 px: domes, balls, tanks' ends, cloud lobes, boulders.
 * `light` is the direction TOWARD the scene's key in the picture (up-left: [-0.5, -1]); the bands keep their order
 * for any key within a quarter turn of it.
 * @param {number} nx @param {number} ny the form's own normal (a ball: its unit-disc coordinates)
 * @param {{ light?: ArrayLike<number>, depth?: number, steps?: number, tilt?: ArrayLike<number>, add?: number }} [o]
 *   light [-0.5, -1] · depth 0.5 (how frontal the notional light is) · steps 5 · tilt: signed normal length per band
 *   (bandTilt(steps)) · add: shift of the share before it is cut (0)
 * @returns {number} the band, 0 = crown
 */
export function bandNormal(nx, ny, o = {}) {
  const li = o.light ?? BN_LIGHT, ll = Math.hypot(li[0], li[1]) || 1, lx = li[0] / ll, ly = li[1] / ll;
  const steps = o.steps ?? 5, lv = bandIndex(nx, ny, lx, ly, o.depth ?? 0.5, steps, o.add ?? 0);
  const t = (o.tilt ?? bandTilt(steps))[lv] ?? 0;
  SHAPE_N.nx = lx * t || 0; SHAPE_N.ny = ly * t || 0;
  return lv;
}

/** option slot of shapeNormal's banded sphere / dome (no allocation per px) */
const SN_BAND = { light: /** @type {ArrayLike<number>} */ (BN_LIGHT), depth: 0.5, steps: 5 };

/**
 * The normal of a BUILT FORM at a point of its box, quantised (SHAPE_N). u, v = −1..1 across the box (v down).
 * Kinds — the axis is vertical unless the name ends in X:
 *   'sphere'     ball / bubble / round fruit / lamp globe (ellipse in the box)
 *   'dome'       the upper half of a sphere standing on the box's bottom edge (roofs, caps, mounds, helmets)
 *   'cylinder'   column, trunk, tank, tower, bottle: vertical bands (flat centre, two tilt levels each side)
 *   'cylinderX'  pipe, log, barrel lying down: horizontal bands
 *   'cone'       apex at the top centre, base on the bottom edge (spires, roofs, piles): tilted up, so a high sun lights it
 *   'box'        bevelled box: `bevel` px bands on each side face out, the face stays flat (needs the box size in px)
 * 'sphere' and 'dome' with `bands` > 0 are shaded in BANDS THAT FOLLOW THE FORM (bandNormal: a lit crown, crescents, a
 * shade edge; `light` = the direction toward the key) instead of ring × sector facets, which read as a low-poly mosaic
 * on a form over ~40 px. shapeNormals() turns the bands on by itself for a sphere / dome whose box is over 40 px.
 * @param {string} kind @param {number} u @param {number} v
 * @param {{ facets?: number, tilt?: ReadonlyArray<number>, bevel?: number, w?: number, h?: number, bands?: number,
 *   light?: ArrayLike<number>, depth?: number }} [o]
 *   facets 8 (cylinders and boxes use their own axis) · tilt [0.4, 0.75] ([0.35, 0.75] for
 *   sphere / dome, whose levels are staggered half a sector) · bevel px (2) · w / h px of the box ('box', 'cone') ·
 *   bands 0 (sphere / dome: 3 … 6 bands of bandNormal; then `tilt` is not used) · light [-0.5, -1] · depth 0.5
 * @returns {boolean} false outside the form (SHAPE_N untouched)
 */
export function shapeNormal(kind, u, v, o = {}) {
  const facets = o.facets ?? 8, tilt = o.tilt ?? SN_TILT, top = tilt[tilt.length - 1];
  switch (kind) {
    case 'sphere': {
      if (u * u + v * v > 1) return false;
      if (o.bands) { SN_BAND.light = o.light ?? BN_LIGHT; SN_BAND.depth = o.depth ?? 0.5; SN_BAND.steps = o.bands; bandNormal(u, v, SN_BAND); return true; }
      quantNormal(u, v, o.facets ?? 8, o.tilt ?? SN_ROUND, true); return true;
    }
    case 'dome': {                                         // the box holds the upper half: top v −1 → sphere −1, base v 1 → 0
      const sv = (v + 1) / 2 - 1;
      if (u * u + sv * sv > 1) return false;
      if (o.bands) { SN_BAND.light = o.light ?? BN_LIGHT; SN_BAND.depth = o.depth ?? 0.5; SN_BAND.steps = o.bands; bandNormal(u, sv, SN_BAND); return true; }
      quantNormal(u, sv, o.facets ?? 8, o.tilt ?? SN_ROUND, true); return true;
    }
    case 'cylinder': if (Math.abs(u) > 1) return false; quantNormal(u, 0, 4, tilt); return true;
    case 'cylinderX': if (Math.abs(v) > 1) return false; quantNormal(0, v, 4, tilt); return true;
    case 'cone': {
      const hw = (v + 1) / 2;                              // half width at this row: 0 at the apex, 1 at the base
      if (hw <= 0 || Math.abs(u) > hw) return false;
      const ur = u / hw, sb = Math.min(0.95, o.w && o.h ? (o.w / 2) / Math.hypot(o.w / 2, o.h) : 0.45);
      const cb = Math.sqrt(1 - sb * sb);
      quantNormal(ur * cb, -sb, facets, tilt); return true;
    }
    case 'box': {
      const w = Math.max(1, o.w ?? 16), h = Math.max(1, o.h ?? 16), bv = o.bevel ?? 2;
      const lx = ((u + 1) / 2) * w, ly = ((v + 1) / 2) * h;
      const l = lx < bv, r = lx >= w - bv, t = ly < bv, b = ly >= h - bv;
      const nx = l ? -1 : r ? 1 : 0, ny = t ? -1 : b ? 1 : 0;
      if (!nx && !ny) { SHAPE_N.nx = 0; SHAPE_N.ny = 0; return true; }
      const k = nx && ny ? top * Math.SQRT1_2 : top;
      SHAPE_N.nx = nx * k; SHAPE_N.ny = ny * k; return true;
    }
    default: throw new Error(`shapeNormal: unknown kind '${kind}' (sphere, dome, cylinder, cylinderX, cone, box)`);
  }
}

/**
 * Write SHAPE NORMALS for a built form into the px already painted in a box of a PixelBuf (paint the albedo first, flat
 * mid tone; the engine's key and lamps then model it). Px outside the form, empty px and px outside zMin..zMax are left
 * alone, so a form can be painted over a background on the same layer.
 *
 *   L.brush({ z: Z.BG1, occ: 0 }); L.ellipse(cx, cy, 30, 30, STONE[4]);
 *   shapeNormals(L, cx - 30, cy - 30, 61, 61, 'sphere');                   // a ball lit by whatever light is there
 *   shapeNormals(L, x, top, 24, 90, 'cylinder', { tilt: [0.3, 0.6, 0.85] }); // a column in five vertical bands
 *
 * A 'sphere' or 'dome' whose box is over 40 px on its short side is shaded in BANDS that follow the form (5 bands of
 * bandNormal toward `light`) unless you pass `bands: 0` (the ring × sector facets, which read as a mosaic at that size)
 * or your own `facets` / `tilt`; `bands: n` asks for bands at any size.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y box left / top px
 * @param {number} w @param {number} h box size px @param {string} kind (see shapeNormal)
 * @param {{ facets?: number, tilt?: ReadonlyArray<number>, bevel?: number, zMin?: number, zMax?: number, bands?: number,
 *   light?: ArrayLike<number>, depth?: number }} [o]
 * @returns {number} px written
 */
export function shapeNormals(pb, x, y, w, h, kind, o = {}) {
  const u8 = pb.aux, PW = pb.w, PH = pb.h;
  const zb0 = o.zMin === undefined ? 1 : Math.round(o.zMin * 255), zb1 = o.zMax === undefined ? 255 : Math.round(o.zMax * 255);
  const round = kind === 'sphere' || kind === 'dome';
  const bands = o.bands ?? (round && Math.min(w, h) > 40 && o.facets === undefined && o.tilt === undefined ? 5 : 0);
  const so = { facets: o.facets, tilt: o.tilt, bevel: o.bevel, w, h, bands, light: o.light, depth: o.depth };
  let n = 0;
  for (let py = Math.max(0, y); py < Math.min(PH, y + h); py++) {
    for (let px = Math.max(0, x); px < Math.min(PW, x + w); px++) {
      const i = (py * PW + px) * 4, z = u8[i];
      if (z === 0 || z < zb0 || z > zb1) continue;
      const u = ((px - x + 0.5) / w) * 2 - 1, v = ((py - y + 0.5) / h) * 2 - 1;
      if (!shapeNormal(kind, u, v, so)) continue;
      u8[i + 2] = Math.round(128 + 127 * SHAPE_N.nx); u8[i + 3] = Math.round(128 + 127 * SHAPE_N.ny);
      n++;
    }
  }
  return n;
}

// ---- the surface primitives (shape · form · material · paintSurface · likeness): see form-*.js -------------------
export * from './form-shape.js';
export * from './form-frame.js';
export * from './form-material.js';
export * from './form-surface.js';
export * from './form-likeness.js';
