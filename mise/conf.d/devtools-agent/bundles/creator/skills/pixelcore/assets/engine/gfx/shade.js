// @ts-check
// SHADE ON THE CPU — the composite's SURFACE terms for one baked buffer, in Node or the browser, for LOOKING at painted
// surfaces under light before a page is opened and for tests that check what a material does. It is the shader's own
// arithmetic for the terms a px's bytes decide (gfx/shaders/composite.glsl.js; keep the two in step):
//
//   fill      env.ambient near → far by the px's depth, × (1 − ao × occlusion.fill)
//   key       sun.color × intensity × clamp(face' + wrap × N·L, 0, 2) × (1 − ao × occlusion.key), face' from sun.face
//             and the length of the normal; behind the play plane × the baked key shade (sun.farShadow)
//   lamps     o.lamps [{ x, y, color, radius, z? }]: a smooth falloff e^(−d / (falloff × radius)) × lights.k and the
//             normal term (APPROXIMATE: the engine's stepped falloff, wobble, dither and occluder march are not run)
//   receive   L = fill + receive × (key + lamps)
//   litClamp  the brightest channel of a non-emissive px
//   emission  + albedo × emis × 4 × emissiveGain
//   transl    + albedo × transl × the key the front does not get (a px that faces away from it)
//   gloss     + gloss × the light's own colour in two flat levels where the normal faces the mirror direction of the key
//             or of a lamp, held under the bloom threshold
//   unlit     the albedo is the final tone
// NOT here: bounce (GI), cast and depth shadows, haze and fog, shafts, areas, rim, bloom, the palette snap, dither, fx.
// A px with material id 0 and ao 0 gets plain shading.
//
//   const img = shadeBuffer(layer, env, { scale: 4, lamps: [{ x: 120, y: 60, color: [1, 0.7, 0.4], radius: 80 }] });
//   fs.writeFileSync('look.png', encodePNG(img));            // scripts/lib/png.mjs: { width, height, data }

import { DEPTH } from './depth.js';
import { MATERIAL_TABLE, MAT_STRIDE } from './material.js';
import { unitOf } from '../core/scale.js';

const s2l = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; s2l[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
const l2s = (/** @type {number} */ v) => { const c = v <= 0 ? 0 : v >= 1 ? 1 : v; return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255); };
const num = (/** @type {any} */ v, /** @type {number} */ d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const c3 = (/** @type {any} */ v, /** @type {number} */ d) => (v && v.length >= 3 ? [+v[0], +v[1], +v[2]] : [d, d, d]);

/**
 * The gloss of a light on a px: 1 where the normal faces the mirror direction of the light squarely, 0.5 in a band
 * round it, else 0 (the shader's glossLevel). @param {number} nx @param {number} ny the px's 2D normal
 * @param {number} lx @param {number} ly @param {number} lz the direction TOWARD the light (z out of the picture)
 * @returns {0 | 0.5 | 1}
 */
export function glossLevel(nx, ny, lx, ly, lz) {
  const ll = Math.hypot(lx, ly, lz) || 1, hx = lx / ll, hy = ly / ll, hz = lz / ll + 1, hl = Math.hypot(hx, hy, hz) || 1;
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), sp = (nx * hx + ny * hy + nz * hz) / hl;
  return sp >= 0.985 ? 1 : sp >= 0.94 ? 0.5 : 0;
}

/**
 * Shade a baked buffer on the CPU (see the header). Returns an sRGB RGBA image, row 0 on top.
 * @param {{ w: number, h: number, albedo: Uint8Array, aux: Uint8Array, mat?: Uint8Array | null }} pb a PixelBuf
 * @param {any} [env] a LightEnv (the fields named in the header; every one optional, the engine's defaults)
 * @param {{ scale?: number, x?: number, y?: number, w?: number, h?: number, bg?: number,
 *   lamps?: ReadonlyArray<{ x: number, y: number, color: ArrayLike<number>, radius: number }>, depth?: import('./depth.js').DepthModel }} [o]
 *   scale: whole upscale (1) · x, y, w, h: a crop · bg 0xRRGGBB of empty px (0x202428) · lamps: px of the buffer, linear
 *   colour · depth: the depth model (the default one)
 * @returns {{ width: number, height: number, data: Uint8Array }}
 */
export function shadeBuffer(pb, env = {}, o = {}) {
  const D = o.depth || DEPTH, sc = Math.max(1, Math.round(o.scale ?? 1)), bg = o.bg ?? 0x202428;
  const x0 = Math.max(0, Math.round(o.x ?? 0)), y0 = Math.max(0, Math.round(o.y ?? 0));
  const W = Math.max(0, Math.min(pb.w - x0, Math.round(o.w ?? pb.w - x0))), H = Math.max(0, Math.min(pb.h - y0, Math.round(o.h ?? pb.h - y0)));
  const amb = env.ambient || {}, sun = env.sun || {}, oc = env.occlusion || {}, bl = env.bloom || {}, lt = env.lights || {};
  const aN = c3(amb.near, 0.3), aF = c3(amb.far, 0.4);
  const sk = sun.enabled === false ? 0 : num(sun.intensity, env.sun ? 1 : 0.6), sC = c3(sun.color, 1);
  let dx = 0.35, dy = 0.94;
  if (sun.dir && sun.dir.length >= 2) { dx = +sun.dir[0] || 0; dy = +sun.dir[1] || 0; }
  const dl = Math.hypot(dx, dy);
  if (dl < 1e-6) { dx = 0; dy = 1; } else { dx /= dl; dy /= dl; }
  const tx = -dx, ty = -dy, wrap = num(sun.wrap, 0.6), face = Math.min(1, Math.max(0, num(sun.face, 1)));
  const occF = Math.min(1, Math.max(0, num(oc.fill, 0.6))), occK = Math.min(1, Math.max(0, num(oc.key, 0.3)));
  const cap = Math.max(0.05, num(env.litClamp, 0.7)), eg = num(env.emissiveGain, 0.5);
  const glossCap = bl.enabled !== false ? Math.max(0.05, num(bl.threshold, 0.95)) * 0.98 : 0;
  const fsh = sun.farShadow, farOn = !(fsh === undefined || fsh === null || fsh === false), farK = typeof fsh === 'number' ? Math.min(1, Math.max(0, fsh)) : 0.15;
  const lamps = o.lamps || [], ptK = lt.enabled === false ? 0 : Math.max(0, num(lt.k, 3)), ptF = Math.max(0.01, num(lt.falloff, 0.55)), ptC = Math.max(0.1, num(lt.cutoff, 2));
  const ptN = num(lt.normal, 0.3), uk = unitOf();
  const zF = D.Z.FRONT, zFar = D.far, behindZ = D.behind;
  const out = new Uint8Array(W * sc * H * sc * 4), a = pb.albedo, u = pb.aux, m = pb.mat || null, T = MATERIAL_TABLE;
  const L = [0, 0, 0], P = [0, 0, 0], SP = [0, 0, 0], lit = [0, 0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + x0, py = y + y0, q = py * pb.w + px, i = q * 4, zb = u[i];
    let r = (bg >> 16) & 255, g = (bg >> 8) & 255, b = bg & 255;
    if (zb === 255) { r = a[i]; g = a[i + 1]; b = a[i + 2]; }             // sky: unlit backdrop
    else if (zb) {
      const z = zb / 255, id = m ? m[q * 2] : 0, ao = m ? m[q * 2 + 1] / 255 : 0, ro = (id < 32 ? id : 0) * MAT_STRIDE;
      const receive = id ? T[ro] : 1, gloss = id ? T[ro + 1] : 0, transl = id ? T[ro + 2] : 0, unlit = id ? T[ro + 4] > 0.5 : false;
      const ar = s2l[a[i]], ag = s2l[a[i + 1]], ab = s2l[a[i + 2]];
      if (unlit) { r = a[i]; g = a[i + 1]; b = a[i + 2]; }
      else {
        const nx = (u[i + 2] - 128) / 127, ny = (u[i + 3] - 128) / 127, nl = nx * nx + ny * ny, behind = z > behindZ;
        const t = Math.min(1, Math.max(0, (z - zF) / (zFar - zF))), aoF = 1 - ao * occF, aoK = 1 - ao * occK;
        // fill
        for (let c = 0; c < 3; c++) L[c] = (aN[c] + (aF[c] - aN[c]) * t) * aoF;
        // key
        let vis = 1;
        if (behind && farOn && u[i + 1] === 0) vis *= 1 + (farK - 1) * (a[i + 3] / 255);
        const fc = face < 0.999 ? (1 + (Math.sqrt(Math.max(1 - nl, 0)) - 1) * (1 - face)) * face : 1;
        const sunN = Math.min(2, Math.max(0, fc + wrap * (nx * tx + ny * ty))), kK = sk * vis * aoK;
        const gk = gloss > 0 ? glossLevel(nx, ny, tx, ty, 1) : 0;
        for (let c = 0; c < 3; c++) { P[c] = sC[c] * kK * sunN; SP[c] = sC[c] * kK * gk; }
        // lamps (approximate falloff; play plane and foreground only, as in the engine)
        if (!behind && ptK > 0) for (let k = 0; k < lamps.length; k++) {
          const lp = lamps[k], ex = lp.x - (px + 0.5), ey = lp.y - (py + 0.5), d = Math.hypot(ex, ey), rad = Math.max(1, lp.radius);
          if (d > ptC * rad) continue;
          const v = ptK * 0.35 * Math.exp(-d / (ptF * rad)) * Math.min(2, Math.max(0, 1 + ptN * (d > 0 ? (nx * ex + ny * ey) / d : 0))) * aoK;
          const gl = gloss > 0 ? glossLevel(nx, ny, ex, ey, Math.max(8 * uk, 1)) * Math.exp(-d / (ptF * rad)) * aoK : 0;
          for (let c = 0; c < 3; c++) { P[c] += lp.color[c] * v; SP[c] += lp.color[c] * gl; }
        }
        // receive, the cap, emission
        let mx = 0;
        for (let c = 0; c < 3; c++) { lit[c] = (c === 0 ? ar : c === 1 ? ag : ab) * (L[c] + P[c] * receive); if (lit[c] > mx) mx = lit[c]; }
        if (mx > cap) for (let c = 0; c < 3; c++) lit[c] *= cap / mx;
        const em = (u[i + 1] / 255) * 4 * eg;
        lit[0] += ar * em; lit[1] += ag * em; lit[2] += ab * em;
        // light through: the key the front does not get
        if (transl > 0) {
          const th = Math.min(1, Math.max(0, 1 - sunN)) * kK * transl;
          lit[0] += ar * sC[0] * th; lit[1] += ag * sC[1] * th; lit[2] += ab * sC[2] * th;
        }
        // gloss: the light's own colour, under the bloom threshold
        if (gloss > 0 && (SP[0] > 0 || SP[1] > 0 || SP[2] > 0)) {
          const l0 = 0.2126 * lit[0] + 0.7152 * lit[1] + 0.0722 * lit[2];
          let v0 = lit[0] + SP[0] * gloss, v1 = lit[1] + SP[1] * gloss, v2 = lit[2] + SP[2] * gloss;
          if (glossCap > 0) { const cp = Math.max(glossCap, l0), mv = 0.2126 * v0 + 0.7152 * v1 + 0.0722 * v2; if (mv > cp) { v0 *= cp / mv; v1 *= cp / mv; v2 *= cp / mv; } }
          lit[0] = v0; lit[1] = v1; lit[2] = v2;
        }
        r = l2s(lit[0]); g = l2s(lit[1]); b = l2s(lit[2]);
      }
    }
    for (let j = 0; j < sc; j++) for (let k = 0; k < sc; k++) {
      const w4 = ((y * sc + j) * W * sc + x * sc + k) * 4;
      out[w4] = r; out[w4 + 1] = g; out[w4 + 2] = b; out[w4 + 3] = 255;
    }
  }
  return { width: W * sc, height: H * sc, data: out };
}
