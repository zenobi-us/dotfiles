// @ts-check
// paint/prop — PROPS DRAWN FROM PRIMITIVES: author into a small scratch sprite at play-plane depth, finish it (outline,
// rim, weathering), then STAMP it into any layer — on a parallax layer it is moved to layer px, made non-occluding,
// its normals flattened and its values compressed toward that plane's haze (atmosphere), so the same prop works near
// and far. The prop's colours are always YOURS (ramps); the kit only moves them by whole steps.
//
// How a good prop is built (the style's lessons): large flat facets in MID-TONES (the engine's light does the value
// work — no painted sun on every box); a face that looks up at most 1–2 steps over its body; a darker outline only
// where it separates the prop from what is behind (selective, on the shadow side) — never a black ring around
// everything; weathering that runs DOWN surfaces, gathered in a few clusters with clean rests; marks ≥ 2 px.
//
//   const s = createSprite(24, 30, { z: Z.PROP });
//   s.rect(4, 6, 16, 24, rampAt(wood, 2)); s.rect(2, 4, 20, 3, rampAt(wood, 3));
//   propOutline(s, rampAt(wood, 0), { sides: 'shadow', lightX: -1 });
//   propRim(s, step, { lightX: -1, steps: 1 });
//   weatherStains(s, 0, 0, 24, 30, grime, seed, { amount: 0.3 });
//   stampSprite(ctx, s, { x: 400, y: 280, layer: 'mid', haze: fogColor });

import { PixelBuf } from '../gfx/pixelbuf.js';
import { zToByte } from '../gfx/depth.js';
import { hash2, valueNoise, fbm } from '../core/rng.js';
import { compressTone, hazeAmount, rampAt } from './tone.js';

/**
 * New scratch sprite (a PixelBuf) with its brush at depth z (default 0.46, the prop band of the default depth model),
 * non-occluding, not emissive, flat normal.
 * @param {number} w @param {number} h @param {{ z?: number, occ?: number }} [o]
 */
export function createSprite(w, h, o = {}) {
  const s = new PixelBuf(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
  s.brush({ z: o.z ?? 0.46, occ: o.occ ?? 0, emis: 0, nx: 0, ny: 0 });
  return s;
}

/**
 * Composite a sprite into a bake layer of ctx (bakeScene's BakeContext).
 * On a layer with parallax 1 it keeps its occluder/emissive, gets bevel normals (normals: false to skip) and is placed
 * at world (x, y) with depth z. On any other layer: world (x, y) → that layer's px (ctx.toLayer), depth = the layer's,
 * occluder 0, normals flat, and every non-emissive colour compressed toward `haze` by hazeAmount(layer z) × `pull`
 * (emissive px keep 80 % of their own colour, so far windows still glow). Anchor (ax, ay) in sprite px, default bottom
 * centre. Mutates the sprite on parallax layers (stamp a fresh one per layer).
 * @param {any} ctx BakeContext @param {PixelBuf} spr
 * @param {{ x: number, y: number, layer: string, ax?: number, ay?: number, z?: number, flip?: boolean, normals?: boolean,
 *           haze?: number, pull?: number }} o
 */
export function stampSprite(ctx, spr, o) {
  const dst = /** @type {PixelBuf} */ (ctx.layers[o.layer]);
  if (!dst) throw new Error(`stampSprite: no layer "${o.layer}"`);
  const def = ctx.defs[o.layer], par = Array.isArray(def.parallax) ? def.parallax[0] : def.parallax;
  const ax = o.ax ?? spr.w / 2, ay = o.ay ?? spr.h;
  let X = o.x, Y = o.y, zb;
  const srcZb = spr.zb;
  if (par === 1) {
    if (o.normals !== false) spr.computeNormals(0, 0, spr.w, spr.h, 2);
    zb = zToByte(o.z ?? def.z);
  } else {
    const p = ctx.toLayer(o.layer, o.x, o.y);
    X = p[0]; Y = p[1];
    zb = zToByte(o.z ?? def.z);
    const t = o.haze === undefined ? 0 : hazeAmount(def.z) * (o.pull ?? 1);
    const a = spr.albedo, u = spr.aux, n = spr.w * spr.h;
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      if (u[k] === 0) continue;
      a[k + 3] = 0;
      if (t > 0 && o.haze !== undefined) {
        const c = (a[k] << 16) | (a[k + 1] << 8) | a[k + 2];
        const v = compressTone(c, o.haze, u[k + 1] > 0 ? t * 0.2 : t);
        a[k] = (v >> 16) & 255; a[k + 1] = (v >> 8) & 255; a[k + 2] = v & 255;
      }
      u[k + 2] = 128; u[k + 3] = 128;
    }
  }
  const dx = Math.round(o.flip ? X - (spr.w - ax) : X - ax), dy = Math.round(Y - ay);
  dst.blit(spr, dx, dy, { flipX: !!o.flip, zShift: zb - srcZb });
}

/**
 * Outline: a 1 px line of `color` in the EMPTY px around the sprite's shape (outer), or on its own edge px (inner).
 * sides 'all' | 'shadow' (only the sides facing away from the light: selective outline — the lit side stays open
 * and reads as rim) | 'bottom'. corners: include diagonal neighbours (false = rounder). Uses the brush depth of the
 * neighbouring shape px (+1 farther so it never covers the prop).
 * @param {PixelBuf} pb @param {number} color
 * @param {{ mode?: 'outer' | 'inner', sides?: 'all' | 'shadow' | 'bottom', lightX?: number, lightY?: number, corners?: boolean }} [o]
 */
export function propOutline(pb, color, o = {}) {
  const W = pb.w, H = pb.h, u = pb.aux, mode = o.mode ?? 'outer', sides = o.sides ?? 'all';
  const lx = o.lightX ?? -1, ly = o.lightY ?? -1, corners = o.corners ?? false;
  /** @type {number[]} */ const ops = [];
  const has = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < W && y < H && u[(y * W + x) * 4] !== 0;
  const ok = (/** @type {number} */ dx, /** @type {number} */ dy) => sides === 'all' || (sides === 'bottom' ? dy > 0 : dx * lx + dy * ly < 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const self = has(x, y);
    if (mode === 'outer' ? self : !self) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || (!corners && dx && dy)) continue;
      // outer: an empty px next to shape px (direction from the shape to here = (−dx, −dy)); inner: shape px next to empty
      const nx = x + dx, ny = y + dy;
      if (mode === 'outer' ? has(nx, ny) && ok(-dx, -dy) : !has(nx, ny) && ok(dx, dy)) { ops.push(x, y, mode === 'outer' ? u[(ny * W + nx) * 4] : u[(y * W + x) * 4]); dy = 2; break; }
    }
  }
  const zb = pb.zb, occ = pb.occ, emis = pb.emis;
  for (let i = 0; i < ops.length; i += 3) {
    if (mode === 'outer') { pb.zb = Math.min(255, ops[i + 2] + 1); pb.emis = 0; pb.put(ops[i], ops[i + 1], color); }
    else pb.tint(ops[i], ops[i + 1], color);
  }
  pb.zb = zb; pb.occ = occ; pb.emis = emis;
}

/**
 * Directional rim: edge px of the shape that face the light (an empty or much farther neighbour toward the light) move
 * `steps` lighter; edge px facing away move `shade` steps darker (0 = leave). Emissive px are skipped. `step` is a
 * stepper (tone.js createStepper) over your ramps. Gives drawn props the style's top-lit edge / darker belly read.
 * @param {PixelBuf} pb @param {(c: number, d: number) => number} step
 * @param {{ lightX?: number, lightY?: number, steps?: number, shade?: number, depthGap?: number }} [o]
 */
export function propRim(pb, step, o = {}) {
  const W = pb.w, H = pb.h, u = pb.aux, lx = Math.sign(o.lightX ?? -1), ly = Math.sign(o.lightY ?? -1);
  const up = o.steps ?? 1, dn = o.shade ?? 1, gap = o.depthGap ?? 6;
  /** @type {number[]} */ const ops = [];
  const open = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    const nz = u[(y * W + x) * 4];
    return nz === 0 || nz > z + gap;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4, z = u[k];
    if (z === 0 || u[k + 1] > 0) continue;
    const toL = (ly !== 0 && open(x, y + ly, z)) || (lx !== 0 && open(x + lx, y, z));
    const away = (ly !== 0 && open(x, y - ly, z)) || (lx !== 0 && open(x - lx, y, z));
    if (toL && up) ops.push(x, y, up); else if (away && dn) ops.push(x, y, -dn);
  }
  for (let i = 0; i < ops.length; i += 3) pb.tint(ops[i], ops[i + 1], step(pb.colorAt(ops[i], ops[i + 1]), ops[i + 2]));
}

/**
 * Weathering STAINS that hang from the top of whatever is in the rect: a field stretched along y (streaks), gathered
 * by a slow mask along x into a few clusters (most of the surface stays clean), thinning toward the bottom. Recolours
 * existing, non-emissive px with ramp[lo] (stain edge) / ramp[hi] (core).
 * Solves: rust, grime, water marks, soot, algae runs, bleach — on walls, hulls, machines.
 * The rect recolours EVERYTHING non-emissive in it with this ramp: limit it to one material with `z` (only px whose
 * depth lies in [z0, z1]) and / or `only(color, x, y)` (e.g. ramp.includes(color)), or a stain crosses onto whatever
 * else stands in the rect in the wrong colours.
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h @param {number[]} ramp
 * @param {number} seed @param {{ amount?: number, fx?: number, fy?: number, cluster?: number, lo?: number, hi?: number, fade?: number,
 *   z?: [number, number], only?: (color: number, x: number, y: number) => boolean }} [o]
 */
export function weatherStains(pb, x, y, w, h, ramp, seed, o = {}) {
  const amount = o.amount ?? 0.3, fx = o.fx ?? 0.25, fy = o.fy ?? 0.06, cl = o.cluster ?? 0.045;
  const cLo = rampAt(ramp, o.lo ?? 1), cHi = rampAt(ramp, o.hi ?? 2), fade = o.fade ?? 0.5, u = pb.aux, W = pb.w;
  const z0 = o.z ? Math.round(o.z[0] * 255) : 0, z1 = o.z ? Math.round(o.z[1] * 255) : 255, only = o.only;
  pb.recolorRect(x, y, w, h, (px, py, c) => {
    const k = (py * W + px) * 4;
    if (u[k + 1] > 0 || u[k] < z0 || u[k] > z1) return -1;
    if (only && !only(c, px, py)) return -1;
    const m = valueNoise(px * cl + 7.3, py * cl * 0.35, seed + 91);
    if (m < 0.5) return -1;
    const v = (py - y) / Math.max(1, h);
    const thr = 1 - amount * (0.55 + (m - 0.5)) * (1 - fade * v);
    const n = fbm(px * fx, py * fy, 2, seed);
    if (n < thr) return -1;
    return n > thr + 0.07 ? cHi : cLo;
  });
}

/**
 * Drip RUNS from a row (a seam, a rim, a window sill): a handful of 1–2 px streaks 3..max px long, in clusters,
 * recolouring existing px only. @param {PixelBuf} pb @param {number} x0 @param {number} x1 @param {number} y
 * @param {number} color @param {number} seed @param {{ max?: number, density?: number, tail?: number }} [o]
 */
export function weatherRuns(pb, x0, x1, y, color, seed, o = {}) {
  const max = o.max ?? 9, density = o.density ?? 0.3, tail = o.tail ?? color;
  for (let x = x0; x <= x1; x++) {
    if (valueNoise(x * 0.16, 3.3, seed) < 0.56) continue;
    if (hash2(x, 5, seed) > density) continue;
    const len = 3 + Math.floor(Math.pow(hash2(x, 6, seed), 1.6) * (max - 3));
    const wide = hash2(x, 7, seed) < 0.3;
    for (let k = 0; k < len; k++) {
      pb.tint(x, y + k, k >= len - 2 ? tail : color);
      if (wide && k < len * 0.6) pb.tint(x + 1, y + k, color);
    }
  }
}

/**
 * Clean beam / slab of constant thickness between two points, measured along the minor axis, so sloped edges step in
 * uniform runs (a capsule makes lumpy beams). Writes with pb's brush.
 * @param {PixelBuf} pb @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} th @param {number} color
 */
export function slab(pb, x0, y0, x1, y1, th, color) {
  const dx = x1 - x0, dy = y1 - y0;
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (x1 < x0) { let t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; }
    const n = Math.max(1, Math.round(x1 - x0));
    for (let i = 0; i <= n; i++) { const x = Math.round(x0) + i, y = Math.round(y0 + ((y1 - y0) * i) / n); for (let k = 0; k < th; k++) pb.put(x, y + k, color); }
  } else {
    if (y1 < y0) { let t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; }
    const n = Math.max(1, Math.round(y1 - y0));
    for (let i = 0; i <= n; i++) { const y = Math.round(y0) + i, x = Math.round(x0 + ((x1 - x0) * i) / n); for (let k = 0; k < th; k++) pb.put(x + k, y, color); }
  }
}

/**
 * Cylinder / pipe / post / barrel seen side-on: whole-step bands across the minor axis (lit band ~25 % across toward
 * the light, darkest at the far edge) — a MATERIAL read of roundness that the engine's light then refines.
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h @param {number[]} ramp
 * @param {{ vertical?: boolean, body?: number, lightX?: number }} [o] body = ramp step of the mid tone (middle step)
 */
export function bandedCylinder(pb, x, y, w, h, ramp, o = {}) {
  const vertical = o.vertical ?? true, n = vertical ? w : h, b = o.body ?? (ramp.length >> 1), flip = (o.lightX ?? -1) > 0;
  for (let i = 0; i < n; i++) {
    let u = n <= 1 ? 0.5 : i / (n - 1);
    if (flip && vertical) u = 1 - u;
    const s = u < 0.12 ? b : u < 0.38 ? b + 1 : u < 0.7 ? b : u < 0.9 ? b - 1 : b - 2;
    const c = rampAt(ramp, s);
    if (vertical) pb.vline(x + i, y, y + h - 1, c); else pb.hline(x, x + w - 1, y + i, c);
  }
}

// whole-object recipes, their variation and level of detail, and receding fields of them (compose-*.js)
export * from './compose-recipe.js';
export * from './compose-field.js';
