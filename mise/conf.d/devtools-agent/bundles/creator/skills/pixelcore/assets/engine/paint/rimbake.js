// @ts-check
// paint/rimbake — THE KEY'S EDGE, BAKED INTO A PLANE. Behind the play plane nothing may be lit per frame from the
// screen (the background is rigid), so env.rim never reaches a background layer. What a far mass shows of a low sun —
// a bright line on the silhouette that faces it and a lit flank behind that line — is therefore written ONCE, at bake
// time, into the layer's own px: a constant of the layer, so it scrolls with it and never re-forms.
//
//   import { bakeRim, edgeTowardLight, bakeLightStats } from './engine/paint/rimbake.js';
//   // in a bake stage, after the plane is painted (and after reliefNormals / castKeyShade, if used):
//   bakeRim(ctx.layers.bg2, { dir: ENV.sun.dir, color: 0xffd9a0, width: 1, flank: 10, steps: 2 });
//   // a rim that outshines the lit body under any key: add a little emissive (stays rigid, casts no GI)
//   bakeRim(ctx.layers.bg1, { dir: ENV.sun.dir, color: 0xffe6b8, mode: 'both', emis: 28 });
//   // (the play plane and a framing foreground take the engine's own rim, env.rim, per frame: do not bake one there)
//
// A px is ON THE EDGE THAT FACES THE LIGHT when, walking from it toward the light (against `dir`, whole px), the first
// px that is not this mass is open: empty, sky, or `gap` depth bytes farther. Its distance d to that open px picks the
// tone, in FLAT steps (no gradient: a gradient through a palette snap draws dither):
//   d < width                     the rim line        albedo → color by `amount`       (+ emissive `emis`)
//   width ≤ d < width + flank     the lit flank       `steps` bands, `flankAmount` on the first, falling to none
// Everything is a function of the layer's own px. Nothing here is theme: colours and sizes are yours.
//
// A LIT PLANE, NOT AN OUTLINE (plane: true — the mode to ask for on built masses). The walk above follows the light's
// direction, so it strokes every silhouette that faces it at all: a lattice, a pole, a hanging line, a thin stack
// all get the same bright line as the mass they stand on, and the plane reads as outlined. With `plane` the two px
// axes are tested apart, as env.rim.plane does on the play plane (gfx/shaders/composite.glsl.js):
//   * an edge that faces the light along x (a side) is round(width × |dir.x|) px wide, one that faces it along y (a
//     top) round(width × |dir.y|): the full width where the edge faces the key squarely, less where it grazes it,
//     nothing on the far side (the flank scales the same way);
//   * only a mass at least `minThick` px thick, INTO the mass and ALONG the edge, takes it: thin members keep their
//     own colour and the rim runs on under them (where two thin members cross, neither is a mass: the width is asked
//     on the px's own line and on the line minThick px in).
//   bakeRim(ctx.layers.bg2, { dir: ENV.sun.dir, color: 0xffd9a0, plane: true, width: 2, minThick: 8, flank: 8 });

import { hash2 } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';

/**
 * @typedef {{ w?: number, h?: number, width?: number, height?: number, albedo: Uint8Array, aux: Uint8Array }} RimTarget
 *   a PixelBuf (w, h) or a baked layer (width, height): albedo = r, g, b, occ · aux = z byte, emissive, nx, ny
 * @typedef {Object} RimOptions
 * @property {ArrayLike<number>} [dir]   the direction the light TRAVELS, as env.sun.dir (default [0.35, 0.94])
 * @property {number} [color]            0xRRGGBB the lit edge moves toward: YOUR key colour on this plane (required
 *   unless mode is 'emissive'; the kit holds no colour of its own)
 * @property {number} [width]            px of the rim line (default 1; 0 = no line, flank only)
 * @property {number} [flank]            px of lit flank behind the line (default 0)
 * @property {number} [steps]            flat bands of the flank (default 2)
 * @property {number} [amount]           share of `color` on the rim line, 0..1 (default 0.7)
 * @property {number} [flankAmount]      share of `color` on the first flank band (default amount × 0.45)
 * @property {'albedo'|'emissive'|'both'} [mode]  what is written (default 'albedo'). 'emissive' leaves the albedo and
 *   makes the edge glow in its own colour; 'both' does both
 * @property {number} [emis]             emissive byte of the rim line in the emissive modes (default 32)
 * @property {number} [flankEmis]        emissive byte of the first flank band (default 0)
 * @property {number} [normal]           0..1: tilt the normal of every written px toward the light by this much, so the
 *   engine's key models the flank as a facet that faces it (default 0 = normals untouched)
 * @property {boolean} [plane]           the rim as a LIT PLANE (see the header): width and flank per px axis by how much
 *   the edge faces the light, and only on masses at least `minThick` px thick (default false: the edge walk)
 * @property {number} [minThick]         plane: least thickness of a mass that takes the rim, px into the mass and along
 *   the edge (default 8 at 640 × 360, scaled with the frame the layer is baked for; 1 = any)
 * @property {number} [gap]              depth bytes a neighbour must be FARTHER to count as open (default 8)
 * @property {boolean} [edge]            the buffer's border counts as open (default false: a mass cut by the layer's
 *   edge gets no rim there)
 * @property {number} [zMin]             only px whose z (0..1) is in zMin … zMax (default: every px but empty and sky)
 * @property {number} [zMax]
 * @property {number} [x]                the rect to visit (default: the whole buffer)
 * @property {number} [y]
 * @property {number} [w]
 * @property {number} [h]
 * @property {number} [ragged]           0..1: share of the flank's outer band dropped in 2 px blocks by a hash of the
 *   px, so the band's inner edge is broken instead of a contour parallel to the silhouette (default 0)
 * @property {number} [seed]             seed of `ragged` (default 1)
 * @property {boolean} [keepEmissive]    px that already glow are left alone (default true)
 * @property {(x: number, y: number) => boolean} [only]  extra mask: only px it accepts are written
 */

const sizeOf = (/** @type {RimTarget} */ t) => [(t.w ?? t.width ?? 0) | 0, (t.h ?? t.height ?? 0) | 0];
const clamp01 = (/** @type {number} */ v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * The edge that faces the light, as a distance map: for every px of the buffer 0 = not on it, else 1 + the px between
 * it and the open px toward the light (1 = the silhouette px itself), up to `reach`. Use it to drive your own tones.
 * @param {RimTarget} pb
 * @param {{ dir?: ArrayLike<number>, reach?: number, gap?: number, edge?: boolean, zMin?: number, zMax?: number,
 *   x?: number, y?: number, w?: number, h?: number, out?: Uint8Array }} [o]  reach: px looked at (default 1, ≤ 254) ·
 *   out: a W·H array to fill instead of a new one
 * @returns {Uint8Array} W·H
 */
export function edgeTowardLight(pb, o = {}) {
  const [W, H] = sizeOf(pb), u = pb.aux;
  const out = o.out && o.out.length >= W * H ? o.out.fill(0) : new Uint8Array(W * H);
  let dx = o.dir ? +o.dir[0] || 0 : 0.35, dy = o.dir ? +o.dir[1] || 0 : 0.94;
  const m = Math.max(Math.abs(dx), Math.abs(dy));
  if (!(m > 1e-9)) { dx = 0; dy = 1; } else { dx /= m; dy /= m; }        // whole-px steps: the longer axis moves 1 px
  const reach = Math.min(254, Math.max(1, Math.round(o.reach ?? 1))), gap = Math.max(1, Math.round(o.gap ?? 8));
  const zMin = o.zMin === undefined ? 1 : Math.max(1, Math.round(o.zMin * 255));
  const zMax = o.zMax === undefined ? 254 : Math.min(254, Math.round(o.zMax * 255));
  const x0 = Math.max(0, (o.x ?? 0) | 0), y0 = Math.max(0, (o.y ?? 0) | 0);
  const x1 = Math.min(W, x0 + ((o.w ?? W) | 0)), y1 = Math.min(H, y0 + ((o.h ?? H) | 0)), border = o.edge === true;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const z = u[(y * W + x) * 4];
    if (z < zMin || z > zMax) continue;
    for (let k = 1; k <= reach; k++) {
      const qx = Math.round(x - dx * k), qy = Math.round(y - dy * k);
      if (qx < 0 || qy < 0 || qx >= W || qy >= H) { if (border) out[y * W + x] = k; break; }
      const nz = u[(qy * W + qx) * 4];
      if (nz === 0 || nz === 255 || nz > z + gap) { out[y * W + x] = k; break; }
      if (nz < z - gap) break;                                           // something nearer stands in the light: no rim
    }
  }
  return out;
}

/**
 * The edge that faces the light as a LIT PLANE (see the header): per px axis, as wide as the edge faces the light
 * along it, and only where the mass is at least `minThick` px thick into the mass and along the edge. Same map as
 * edgeTowardLight, scaled so that 1 … width is the rim line and width + 1 … width + flank the flank, whatever the axis.
 * @param {RimTarget} pb
 * @param {{ dir?: ArrayLike<number>, width?: number, flank?: number, minThick?: number, gap?: number, edge?: boolean,
 *   zMin?: number, zMax?: number, x?: number, y?: number, w?: number, h?: number, out?: Uint8Array }} [o]
 * @returns {Uint8Array} W·H
 */
export function edgeFacingLight(pb, o = {}) {
  const [W, H] = sizeOf(pb), u = pb.aux;
  const out = o.out && o.out.length >= W * H ? o.out.fill(0) : new Uint8Array(W * H);
  let dx = o.dir ? +o.dir[0] || 0 : 0.35, dy = o.dir ? +o.dir[1] || 0 : 0.94;
  const dl = Math.hypot(dx, dy);
  if (!(dl > 1e-9)) { dx = 0; dy = 1; } else { dx /= dl; dy /= dl; }
  const width = Math.min(120, Math.max(0, Math.round(o.width ?? 1))), flank = Math.min(120, Math.max(0, Math.round(o.flank ?? 0)));
  const T = Math.max(1, Math.round(o.minThick ?? 8 * scaleOf(/** @type {any} */ (o).unit ?? pb).k)), gap = Math.max(1, Math.round(o.gap ?? 8)), border = o.edge === true;
  const zMin = o.zMin === undefined ? 1 : Math.max(1, Math.round(o.zMin * 255));
  const zMax = o.zMax === undefined ? 254 : Math.min(254, Math.round(o.zMax * 255));
  const x0 = Math.max(0, (o.x ?? 0) | 0), y0 = Math.max(0, (o.y ?? 0) | 0);
  const x1 = Math.min(W, x0 + ((o.w ?? W) | 0)), y1 = Math.min(H, y0 + ((o.h ?? H) | 0));
  // 0 = this mass goes on · 1 = open (empty, sky, farther by `gap`) · 2 = something nearer stands there
  const at = (/** @type {number} */ qx, /** @type {number} */ qy, /** @type {number} */ z) => {
    if (qx < 0 || qy < 0 || qx >= W || qy >= H) return border ? 1 : 2;
    const nz = u[(qy * W + qx) * 4];
    return nz === 0 || nz === 255 || nz > z + gap ? 1 : nz < z - gap ? 2 : 0;
  };
  // the two axes: step toward the light, px of line, px of flank (y first: a top wins a corner)
  const axes = [[0, dy > 0 ? -1 : 1, Math.round(width * Math.abs(dy)), Math.round(flank * Math.abs(dy))],
    [dx > 0 ? -1 : 1, 0, Math.round(width * Math.abs(dx)), Math.round(flank * Math.abs(dx))]];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const z = u[(y * W + x) * 4];
    if (z < zMin || z > zMax) continue;
    let best = 0;
    for (let a = 0; a < 2 && best === 0; a++) {
      const sx = axes[a][0], sy = axes[a][1], wl = axes[a][2], wf = axes[a][3];
      if (wl + wf < 1) continue;
      let k = 0;
      for (let i = 1; i <= wl + wf; i++) { const c = at(x + sx * i, y + sy * i, z); if (c === 1) k = i; if (c !== 0) break; }
      if (k === 0) continue;
      let ok = true;
      for (let j = 1; j <= T - k && ok; j++) if (at(x - sx * j, y - sy * j, z) !== 0) ok = false;      // into the mass
      if (!ok) continue;
      // along the edge: on the px's own line AND on the line T px into the mass (a thin member under a thin one, a
      // strand or a post under a bar, is deep on its own line and long on the bar's, yet narrow on the far line:
      // env.rim.plane asks the same)
      const far = Math.max(0, T - k);
      for (let r = 0; r < 2 && ok; r++) {
        const ox = x - (r ? sx * far : 0), oy = y - (r ? sy * far : 0);
        let run = 1;
        for (let j = 1; j < T && run < T && at(ox + sy * j, oy + sx * j, z) === 0; j++) run++;
        for (let j = 1; j < T && run < T && at(ox - sy * j, oy - sx * j, z) === 0; j++) run++;
        if (run < T) ok = false;
      }
      if (!ok) continue;
      best = k <= wl ? Math.max(1, Math.min(width, k)) : width + 1 + Math.min(flank - 1, Math.floor(((k - wl - 1) * flank) / Math.max(1, wf)));
    }
    out[y * W + x] = best;
  }
  return out;
}

/**
 * RIM AND LIT FLANK, baked: write the key's edge into a layer's own px (see the header). For planes BEHIND the play
 * plane (env.rim cannot reach them) and for a framing foreground. Build time only; deterministic.
 * @param {RimTarget} pb @param {RimOptions} [o]
 * @returns {number} px written
 */
export function bakeRim(pb, o = {}) {
  const [W, H] = sizeOf(pb), a = pb.albedo, u = pb.aux;
  const width = Math.max(0, Math.round(o.width ?? 1)), flank = Math.max(0, Math.round(o.flank ?? 0));
  if (width + flank < 1 || W < 1 || H < 1) return 0;
  const steps = Math.max(1, Math.round(o.steps ?? 2)), amount = clamp01(o.amount ?? 0.7);
  const fAmount = clamp01(o.flankAmount ?? amount * 0.45);
  const mode = o.mode ?? 'albedo', wrAlb = mode !== 'emissive', wrEmis = mode === 'emissive' || mode === 'both';
  const emis = Math.min(255, Math.max(0, Math.round(o.emis ?? 32))), fEmis = Math.min(255, Math.max(0, Math.round(o.flankEmis ?? 0)));
  if (wrAlb && typeof o.color !== 'number') throw new Error("bakeRim: o.color (0xRRGGBB, the lit edge's colour) is required unless mode is 'emissive'");
  const color = o.color ?? 0, cr = (color >> 16) & 255, cg = (color >> 8) & 255, cb = color & 255;
  const tilt = clamp01(o.normal ?? 0), ragged = clamp01(o.ragged ?? 0), seed = o.seed ?? 1, keep = o.keepEmissive !== false;
  let dx = o.dir ? +o.dir[0] || 0 : 0.35, dy = o.dir ? +o.dir[1] || 0 : 0.94;
  const dl = Math.hypot(dx, dy);
  if (!(dl > 1e-9)) { dx = 0; dy = 1; } else { dx /= dl; dy /= dl; }
  const where = { dir: o.dir, gap: o.gap, edge: o.edge, zMin: o.zMin, zMax: o.zMax, x: o.x, y: o.y, w: o.w, h: o.h };
  const dist = o.plane === true ? edgeFacingLight(pb, { ...where, width, flank, minThick: o.minThick })
    : edgeTowardLight(pb, { ...where, reach: width + flank });
  const band = flank > 0 ? flank / steps : 1;
  let count = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = dist[y * W + x];
    if (d === 0) continue;
    const i = (y * W + x) * 4;
    if (keep && u[i + 1] > 0) continue;
    if (o.only && !o.only(x, y)) continue;
    let t, e;
    if (d <= width) { t = amount; e = emis; } else {
      const s = Math.min(steps - 1, Math.floor((d - 1 - width) / band));
      if (ragged > 0 && s === steps - 1 && hash2(x >> 1, y >> 1, seed) < ragged) continue;
      const k = 1 - s / steps;
      t = fAmount * k; e = Math.round(fEmis * k);
    }
    if (wrAlb && t > 0) {
      a[i] = Math.round(a[i] + (cr - a[i]) * t); a[i + 1] = Math.round(a[i + 1] + (cg - a[i + 1]) * t); a[i + 2] = Math.round(a[i + 2] + (cb - a[i + 2]) * t);
    }
    if (wrEmis && e > 0) {
      if (e > u[i + 1]) u[i + 1] = e;
      if (a[i + 3] === 0) a[i + 3] = 1;                                  // glows, casts nothing into the GI (emisGI level 0)
    }
    if (tilt > 0) {
      // toward the light = against dir; the engine's normals are x right, y down, 128 = 0
      const nx = (u[i + 2] - 128) / 127, ny = (u[i + 3] - 128) / 127;
      u[i + 2] = Math.round((nx + (-dx - nx) * tilt) * 127 + 128); u[i + 3] = Math.round((ny + (-dy - ny) * tilt) * 127 + 128);
    }
    count++;
  }
  return count;
}

/**
 * What the light will find in a baked buffer (for checks; build time or tests): of its opaque, non-sky px
 *   px        how many there are
 *   relief    share with a normal that is not flat (the key can model them; 0 = one light value for the whole plane)
 *   keyShade  share carrying baked key shade (occ byte ≥ 64 on a non-emissive px; read with env.sun.farShadow)
 *   emissive  share that glows
 *   dark      share whose albedo is darker than `darkAt` (sRGB luma 0..1, default 0.2): a plane painted with no darks
 *             cannot show any once it is lit and hazed
 *   p5, p95   the 5th / 95th percentile of the albedo's sRGB luma (0..1): the plane's own value range
 * @param {RimTarget} pb @param {{ darkAt?: number, zMin?: number, zMax?: number }} [o]
 * @returns {{ px: number, relief: number, keyShade: number, emissive: number, dark: number, p5: number, p95: number }}
 */
export function bakeLightStats(pb, o = {}) {
  const [W, H] = sizeOf(pb), a = pb.albedo, u = pb.aux, hist = new Uint32Array(256);
  const zMin = o.zMin === undefined ? 1 : Math.max(1, Math.round(o.zMin * 255)), zMax = o.zMax === undefined ? 254 : Math.min(254, Math.round(o.zMax * 255));
  const darkAt = Math.round(clamp01(o.darkAt ?? 0.2) * 255);
  let px = 0, relief = 0, shade = 0, emissive = 0, dark = 0;
  for (let i = 0, n = W * H * 4; i < n; i += 4) {
    const z = u[i];
    if (z < zMin || z > zMax) continue;
    px++;
    if (Math.abs(u[i + 2] - 128) > 2 || Math.abs(u[i + 3] - 128) > 2) relief++;
    if (u[i + 1] > 0) emissive++; else if (a[i + 3] >= 64) shade++;
    const l = Math.round(0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]);
    hist[l]++;
    if (l < darkAt) dark++;
  }
  const pct = (/** @type {number} */ q) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= q * px) return Math.round((v / 255) * 1000) / 1000; }
    return 1;
  };
  const sh = (/** @type {number} */ v) => (px ? Math.round((v / px) * 1e4) / 1e4 : 0);
  return { px, relief: sh(relief), keyShade: sh(shade), emissive: sh(emissive), dark: sh(dark), p5: px ? pct(0.05) : 0, p95: px ? pct(0.95) : 0 };
}

// ---- OCCLUSION ------------------------------------------------------------------------------------------------------
// Contact and crevice darkening from the forms themselves, written ONCE into the buffer's `ao` byte (PixelBuf.mat;
// gfx/material.js). The composite dims the fill by it and, less, the key (env.occlusion { fill 0.6, key 0.3 }); it is
// a constant of the layer's own px, so it holds on every plane and never re-forms. It reads depth bytes only: it has
// no idea what the forms are.
//   contact   a px within `reach` of a px at least `gap` depth bytes NEARER (a form in front of it, an overhang above
//             it, the foot of a thing on what it stands against): deepest next to the nearer form, none at `reach`
//   crevice   a px with nearer px on two or more of its four sides within `reach` (the inside of an opening, a joint,
//             the corner where two forms meet)
//   from      another buffer (a nearer plane) whose silhouette shades this one: a px within `reach` of where that
//             buffer holds something (its px at x + ox, y + oy), in this buffer's own px — plane A shades plane B
//   thin      LINE DETAIL IS NOT OCCLUSION. A recess no wider than `thin` px (3: no 4 × 4 square of it holds the px),
//             walled only by px no more than `relief` depth bytes nearer (12: twice what a pattern may move a px,
//             form-surface.js RELIEF_BYTES), is a joint, a groove, a seam or a chamfer of the material, however such
//             lines cross: its own tone draws it and it takes no ao (else every course of a pattern stipples the
//             byte). A deeper slot, or a wider recess, is a crevice
// Flat `levels` (2): steps, never a gradient through the palette. Emissive px take none.

const OCC_DX = Int8Array.of(1, -1, 0, 0, 1, 1, -1, -1), OCC_DY = Int8Array.of(0, 0, 1, -1, 1, -1, 1, -1);

/** true when (x, y) lies in a recess at least `side` px wide both ways: some side × side square of px that are not
 *  nearer than it by `gap` holds it. A joint, a groove or a chamfer of a pattern never does, however they cross.
 *  @param {Uint8Array} u @param {number} W @param {number} H @param {number} x @param {number} y @param {number} z
 *  @param {number} gap @param {number} side */
function wideRecess(u, W, H, x, y, z, gap, side) {
  for (let oy = 1 - side; oy <= 0; oy++) for (let ox = 1 - side; ox <= 0; ox++) {
    const x0 = x + ox, y0 = y + oy;
    if (x0 < 0 || y0 < 0 || x0 + side > W || y0 + side > H) continue;
    let ok = true;
    for (let j = 0; j < side && ok; j++) for (let i = 0; i < side; i++) {
      const qz = u[((y0 + j) * W + x0 + i) * 4];
      if (qz === 0 || qz + gap <= z) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

/**
 * Bake contact / crevice occlusion into a buffer's ao byte (kept where it is already deeper). See above.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {{ reach?: number, gap?: number, contact?: number, crevice?: number, levels?: number,
 *   from?: { w: number, h: number, aux: Uint8Array } | null, ox?: number, oy?: number, thin?: number, relief?: number,
 *   x?: number, y?: number, w?: number, h?: number, zMin?: number, zMax?: number, unit?: any }} [o]
 *   reach px (3 at 640 × 360, scaled with the frame) · gap depth bytes (4) · contact 0..1 strength at the form (1) ·
 *   crevice 0..1 (0.6) · levels flat steps (2) · from / ox / oy: see above · thin px (3; 0 = off: every recess
 *   counts as a crevice, however narrow) · relief depth bytes (12) · x, y, w, h: the region (the buffer) ·
 *   zMin / zMax: only px in that depth-byte range take it
 * @returns {number} px whose ao byte grew
 */
export function bakeOcclusion(pb, o = {}) {
  const W = pb.w, H = pb.h, u = pb.aux;
  // the default reach scales with the frame the buffer is baked for (core/scale.js: the buffer's view, else the
  // ambient frame; o.unit pins it: a k, [w, h] or a Scale)
  const uk = scaleOf(o.unit !== undefined && o.unit !== null ? o.unit : pb).k;
  const reach = Math.max(1, Math.round(o.reach ?? 3 * uk));
  const gap = Math.max(1, Math.round(o.gap ?? 4)), kc = clamp01(o.contact ?? 1), kv = clamp01(o.crevice ?? 0.6);
  const levels = Math.max(1, Math.round(o.levels ?? 2)), from = o.from || null, ox = Math.round(o.ox ?? 0), oy = Math.round(o.oy ?? 0);
  const x0 = Math.max(0, Math.round(o.x ?? 0)), y0 = Math.max(0, Math.round(o.y ?? 0));
  const x1 = Math.min(W, x0 + Math.round(o.w ?? W)), y1 = Math.min(H, y0 + Math.round(o.h ?? H));
  const zMin = o.zMin ?? 1, zMax = o.zMax ?? 254;
  const thin = Math.max(0, Math.round(o.thin ?? 3)), relief = Math.max(0, Math.round(o.relief ?? 12));
  /** @type {Uint8Array | null} */ let m = pb.mat;
  let count = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * W + x) * 4, z = u[i];
    if (z === 0 || z < zMin || z > zMax || u[i + 1] > 0) continue;
    let near = reach + 1, sides = 0, deep = false;
    if (from) {
      // the nearer plane's silhouette: open here, something within reach
      const fx = x + ox, fy = y + oy;
      const covered = fx >= 0 && fy >= 0 && fx < from.w && fy < from.h && from.aux[(fy * from.w + fx) * 4] !== 0;
      if (!covered) for (let d = 0; d < 8; d++) {
        for (let k = 1; k <= reach; k++) {
          const qx = fx + OCC_DX[d] * k, qy = fy + OCC_DY[d] * k;
          if (qx < 0 || qy < 0 || qx >= from.w || qy >= from.h) break;
          if (from.aux[(qy * from.w + qx) * 4] !== 0) { const dd = d < 4 ? k : k * 1.4; if (dd < near) near = dd; if (d < 4) sides++; break; }
        }
      }
    } else {
      for (let d = 0; d < 8; d++) {
        for (let k = 1; k <= reach; k++) {
          const qx = x + OCC_DX[d] * k, qy = y + OCC_DY[d] * k;
          if (qx < 0 || qy < 0 || qx >= W || qy >= H) break;
          const qz = u[(qy * W + qx) * 4];
          if (qz !== 0 && qz + gap <= z) { const dd = d < 4 ? k : k * 1.4; if (dd < near) near = dd; if (d < 4) sides++; if (z - qz > relief) deep = true; break; }
        }
      }
    }
    if (near > reach) continue;
    // line detail of the material: a recess too narrow to hold a (thin + 1) px square, walled only by px within the
    // relief range, is a joint or a groove; its own tone draws it
    if (thin > 0 && !from && !deep && !wideRecess(u, W, H, x, y, z, gap, thin + 1)) continue;
    const a = Math.max(kc * (1 - (near - 1) / reach), sides >= 2 ? kv * Math.min(1, (sides - 1) / 2) : 0);
    const v = Math.round((Math.ceil(a * levels - 1e-6) / levels) * 255);
    if (v <= 0) continue;
    if (!m) m = pb.needMat();
    const j = (y * W + x) * 2 + 1;
    if (v > m[j]) { m[j] = v; count++; }
  }
  return count;
}

// ---- CAST SHADOW ----------------------------------------------------------------------------------------------------
// What a form throws on whatever stands behind it along the key, written ONCE into the receiver's own px: the baked
// twin of the sun pass's depth-offset shadow (which only the play plane gets per frame), for any plane and between
// planes. It reads depth bytes and silhouettes only; it has no idea what the forms are.
//   in one buffer   a receiver px is in shadow when, walking from it TOWARD the light, it meets a px at least `gap`
//                   depth bytes NEARER within that caster's throw: `perByte` px per depth byte between the two (a
//                   lip throws a px or two, a slab a storey in front throws a band), never more than `length`
//   from a plane    `from` = another buffer (a nearer plane; its px (x + ox, y + oy) lies over this buffer's (x, y)):
//                   everything it holds throws `length` px. A receiver right behind a caster px is in shadow too, so
//                   the shade is still there when parallax slides the nearer plane off it
//                   `sweep: false` throws the silhouette as a PROJECTION instead (only the px `length` away along the
//                   key count): the shadow of a plane that stands well in front, displaced whole.
//                   LIGHT THROUGH AN OPENING is the same call: where the nearer plane has a gap (a doorway, a window,
//                   the space between two masses) the receiver stays unshaded — with sweep false a lit patch of the
//                   opening's own size, displaced along the key.
//                   The beam in the air above it is env.shafts; the darks it leaves survive a haze with fog.keepShade
//                   when written `to: 'shade'`
// Three rays fanned ± `spread` and a small box average give FLAT levels (2: none / half / full) with a half-tone band
// that widens away from the caster. Where it is written (`to`):
//   'ao'     the ao byte (default; any plane): env.occlusion dims the fill and the key by it. Combines by max
//   'shade'  the occ byte as KEY SHADE (paint/surface.js paintKeyShade): only the key goes, the fill and the form stay.
//            ONLY on a plane behind the play plane, with env.sun.farShadow (on the play plane the occ byte is the
//            light occluder: do not write shade there)
//   'tone'   the albedo, through `tone(color, level) => color` (an unlit surface, a painted shadow on a ramp)
// Emissive px take none. Rigid: a constant of the layer's own px.

/**
 * Bake cast shadows into a buffer. See above.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb the RECEIVER
 * @param {{ dir?: ArrayLike<number>, length?: number, perByte?: number, gap?: number, spread?: number, soft?: number,
 *   levels?: number, strength?: number, to?: 'ao' | 'shade' | 'tone', tone?: (c: number, level: number) => number,
 *   from?: { w: number, h: number, aux: Uint8Array } | null, ox?: number, oy?: number, sweep?: boolean,
 *   x?: number, y?: number, w?: number, h?: number, zMin?: number, zMax?: number, unit?: any }} [o]
 *   dir: the way the light TRAVELS, as env.sun.dir ([0.35, 0.94]) · length: longest throw, px (48 at 640 × 360, scaled
 *   with the frame) · perByte: px of throw per depth byte between caster and receiver (0.35 × the unit: the sun pass's
 *   shadowLength 90 over 255 bytes) · gap depth bytes a caster must be nearer (4) · spread: tan of the fan's half
 *   angle (0.06) · soft: radius of the box average, px (1) · levels (2) · strength 0..1 of full shadow (1) ·
 *   to / tone / from / ox / oy / sweep (true): see above · x, y, w, h: the region · zMin / zMax: receiver depth bytes
 * @returns {number} px that took some shadow
 */
export function bakeCast(pb, o = {}) {
  const W = pb.w, H = pb.h, u = pb.aux, a = pb.albedo;
  const uk = scaleOf(o.unit !== undefined && o.unit !== null ? o.unit : pb).k;
  let dx = o.dir ? +o.dir[0] : 0.35, dy = o.dir ? +o.dir[1] : 0.94;
  const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
  const length = Math.max(1, Math.round(o.length ?? 48 * uk)), perByte = Math.max(0, o.perByte ?? 0.35 * uk);
  const gap = Math.max(1, Math.round(o.gap ?? 4)), sp = Math.max(0, o.spread ?? 0.06), rad = Math.max(0, Math.round(o.soft ?? 1));
  const lv = Math.max(1, Math.round(o.levels ?? 2)), strength = clamp01(o.strength ?? 1), to = o.to ?? 'ao', tone = o.tone;
  if (to === 'tone' && typeof tone !== 'function') throw new Error("bakeCast: to 'tone' needs tone(color, level)");
  const from = o.from || null, ox = Math.round(o.ox ?? 0), oy = Math.round(o.oy ?? 0), sweep = o.sweep !== false;
  const x0 = Math.max(0, Math.round(o.x ?? 0)), y0 = Math.max(0, Math.round(o.y ?? 0));
  const x1 = Math.min(W, x0 + Math.round(o.w ?? W)), y1 = Math.min(H, y0 + Math.round(o.h ?? H));
  const zMin = o.zMin ?? 1, zMax = o.zMax ?? 254, rw = x1 - x0, rh = y1 - y0;
  if (!(rw > 0 && rh > 0)) return 0;
  /** 1 when the ray toward the light, turned by tan t, from (x, y) at depth byte z meets a caster
   *  @param {number} x @param {number} y @param {number} z @param {number} t */
  const blocked = (x, y, z, t) => {
    const rx = -(dx - t * dy), ry = -(dy + t * dx), rl = Math.hypot(rx, ry), ux = rx / rl, uy = ry / rl;
    if (from) {
      for (let k = sweep ? 0 : length; k <= length; k++) {
        const qx = Math.round(x + ux * k) + ox, qy = Math.round(y + uy * k) + oy;
        if (qx < 0 || qy < 0 || qx >= from.w || qy >= from.h) { if (k) return 0; continue; }
        if (from.aux[(qy * from.w + qx) * 4] !== 0) return 1;
      }
      return 0;
    }
    for (let k = 1; k <= length; k++) {
      const qx = Math.round(x + ux * k), qy = Math.round(y + uy * k);
      if (qx < 0 || qy < 0 || qx >= W || qy >= H) return 0;
      const qz = u[(qy * W + qx) * 4];
      if (qz !== 0 && qz + gap <= z && k <= (z - qz) * perByte + 0.75) return 1;
    }
    return 0;
  };
  // 1. the blocked share of the three rays per receiver px of the region
  const sh = new Float32Array(rw * rh);
  let any = false;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * W + x) * 4, z = u[i];
    if (z === 0 || z < zMin || z > zMax || u[i + 1] > 0) { sh[(y - y0) * rw + x - x0] = -1; continue; }
    const c = blocked(x, y, z, 0), v = (c + (sp > 0 ? blocked(x, y, z, sp) + blocked(x, y, z, -sp) : 2 * c)) / 3;
    sh[(y - y0) * rw + x - x0] = v;
    if (v > 0) any = true;
  }
  if (!any) return 0;
  // 2. box average over the receivers round it, resolved to flat levels, then written
  /** @type {Uint8Array | null} */ let m = to === 'ao' ? pb.mat : null;
  let count = 0;
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    if (sh[y * rw + x] < 0) continue;
    let t = 0, n = 0;
    for (let j = Math.max(0, y - rad); j <= Math.min(rh - 1, y + rad); j++) for (let k = Math.max(0, x - rad); k <= Math.min(rw - 1, x + rad); k++) {
      const v = sh[j * rw + k];
      if (v >= 0) { t += v; n++; }
    }
    const q = Math.round((t / n) * lv) / lv;
    if (q <= 0) continue;
    const px = x + x0, py = y + y0, i = (py * W + px) * 4, b = Math.round(q * strength * 255);
    if (b <= 0) continue;
    if (to === 'tone') {
      const c = /** @type {Function} */ (tone)((a[i] << 16) | (a[i + 1] << 8) | a[i + 2], q * strength) >>> 0;
      a[i] = (c >> 16) & 255; a[i + 1] = (c >> 8) & 255; a[i + 2] = c & 255;
      count++;
    } else if (to === 'shade') {
      if (b > a[i + 3]) { a[i + 3] = b; count++; }
    } else {
      if (!m) m = pb.needMat();
      const j = (py * W + px) * 2 + 1;
      if (b > m[j]) { m[j] = b; count++; }
    }
  }
  return count;
}
