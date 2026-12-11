// @ts-check
// paint/form-surface — paintSurface: SHAPE × FORM × MATERIAL → the bytes of a PixelBuf, on any plane.
//
//   const shape = shapeEdge(shapePoly([...]), { kind: 'chip', seed });                  // which px
//   const form  = formRidged(formPlane({ origin, pitch: 40, roll: -18 }), { period });   // which way they face, their u, v
//   const mat   = { ramp, body: 3, pattern: patternOf('scales', { cell: [10, 8] }), wear: 0.4, occ: OCC_CAST };
//   paintSurface(layer, shape, form, mat, { z: 0.62 });
//
// Per px of the shape: the form gives the frame (u, v, du, dv, normal, dz); the material's pattern gives a whole ramp
// step in u, v; wear adds its marks; the px is written with the form's normal, the material's occluder, emission and
// light props, and a depth byte = the base + the form's dz + the pattern's dz (kept within ± 6 bytes: lips nearer,
// joints and recesses farther, which the light reads as relief). paintSurface paints MATERIAL, never light: the
// engine's key, lamps and shadows model the form from the normals and depth it wrote. The one exception is a surface
// that is unlit by its material (light.unlit): `o.shade` then adds whole band steps from the form's normal, because
// nothing else will.
//
// A subject is a list of { shape, form, material }: paintSurfaces(pb, list) paints one. Nothing here knows what the
// thing is, how big the frame is or which plane it is on.

import { zToByte, SKY_SNAP_Z } from '../gfx/depth.js';
import { rampAt } from './tone.js';
import { FRAME, formAnchor } from './form-frame.js';
import { PAT, wearStep } from './form-material.js';
import { shapeHas } from './form-shape.js';

/** @typedef {import('./form-shape.js').Shape} Shape */
/** @typedef {import('./form-frame.js').Form} Form */
/** @typedef {import('./form-material.js').Material} Material */

/** the most a form + a pattern may move a px's depth byte off the surface's base */
export const RELIEF_BYTES = 6;

const BR = { mat: /** @type {any} */ (0), ao: 0 };

/**
 * Paint one surface. Leaves the buffer's brush as it found it (z, occluder, emission, normal); the brush's light
 * props end at plain matte.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {Shape} shape @param {Form} form @param {Material} material
 * @param {{ z?: number, clip?: Shape | null, part?: number, ztest?: boolean, origin?: ArrayLike<number> | null,
 *   shade?: { light?: ArrayLike<number>, steps?: number } | null }} [o]
 *   z 0..1: the surface's base depth (default: the brush's) · clip: only px inside this shape too · part: only px of
 *   this part id of the shape · ztest: override the brush's · shade { light: direction toward the light [-0.5, -1],
 *   steps: band steps each way (1) }: only for an unlit material · origin [x, y] whole px: where the surface's INSIDE
 *   is counted from — the u, v of a free form (formFlat with no origin, formRelief, formBevel) and the px lattice of
 *   the wear marks — so the same thing painted at another place has the same pattern, facets and marks
 * @returns {number} px written
 */
export function paintSurface(pb, shape, form, material, o = {}) {
  const M = material, ramp = /** @type {number[]} */ (M.ramp), body = M.body ?? (ramp.length >> 1), pat = M.pattern ?? null;
  const emis = M.emis ?? 0, clip = o.clip ?? null, part = o.part ?? 0, hasWear = !!M.wear;
  const zb0 = pb.zb, occ0 = pb.occ, emis0 = pb.emis, nx0 = pb.nx, ny0 = pb.ny, zt0 = pb.ztest, mat0 = pb.matId, ao0 = pb.ao;
  const sky = o.z !== undefined && o.z >= SKY_SNAP_Z, base = o.z !== undefined ? (sky ? 255 : zToByte(o.z)) : pb.zb;
  const unlit = !!(M.light && M.light.unlit), sh = unlit && o.shade ? o.shade : null;
  let slx = 0, sly = 0, sst = 0;
  if (sh) { const l = sh.light ?? SHADE_L, ll = Math.hypot(l[0], l[1]) || 1; slx = l[0] / ll; sly = l[1] / ll; sst = sh.steps ?? 1; }
  BR.mat = M.light ?? 0; BR.ao = 0;
  pb.brush(/** @type {any} */ (BR));
  pb.occ = (M.occ ?? 0) & 255;
  if (o.ztest !== undefined) pb.ztest = o.ztest;
  const F = FRAME, W = shape.w, m = shape.m, before = pb.rejected;
  const aox = o.origin ? Math.round(o.origin[0]) : 0, aoy = o.origin ? Math.round(o.origin[1]) : 0;
  formAnchor.x = aox; formAnchor.y = aoy;
  let n = 0;
  for (let j = 0; j < shape.h; j++) {
    const y = shape.y + j;
    if (y < 0 || y >= pb.h) continue;
    for (let i = 0; i < W; i++) {
      const id = m[j * W + i];
      if (!id || (part && id !== part)) continue;
      const x = shape.x + i;
      if (x < 0 || x >= pb.w) continue;
      if (clip && !shapeHas(clip, x, y)) continue;
      if (!form.at(x, y, F)) continue;
      F.x = x - aox; F.y = y - aoy;
      PAT.dz = 0; PAT.nx = 0; PAT.ny = 0; PAT.emis = -1;
      let step = body + (pat ? pat(F, M) : 0);
      if (hasWear) step += wearStep(F, M);
      // the pattern's tilt is in the surface's axes: carried to the picture by the form's projection
      let nx = F.nx, ny = F.ny;
      if (PAT.nx !== 0 || PAT.ny !== 0) {
        nx += PAT.nx * F.ux + PAT.ny * F.vx; ny += PAT.nx * F.uy + PAT.ny * F.vy;
        const l = Math.hypot(nx, ny); if (l > 1) { nx /= l; ny /= l; }
      }
      if (sh) step += Math.round((nx * slx + ny * sly) * sst * 1.4);
      let dz = F.dz + PAT.dz;
      dz = dz < -RELIEF_BYTES ? -RELIEF_BYTES : dz > RELIEF_BYTES ? RELIEF_BYTES : dz;
      const zb = sky ? 255 : base + dz;
      pb.zb = zb < 1 ? 1 : zb > 254 && !sky ? 254 : zb;
      pb.emis = (PAT.emis >= 0 ? PAT.emis : emis) & 255;
      pb.nx = Math.round(nx * 127 + 128); pb.ny = Math.round(ny * 127 + 128);
      pb.put(x, y, rampAt(ramp, step));
      n++;
    }
  }
  formAnchor.x = 0; formAnchor.y = 0;
  n -= pb.rejected - before;
  // the caller's brush comes back whole: its material and ao too (a painter that set one keeps it after this call)
  BR.mat = mat0; BR.ao = ao0;
  pb.brush(/** @type {any} */ (BR));
  BR.mat = 0;
  pb.zb = zb0; pb.occ = occ0; pb.emis = emis0; pb.nx = nx0; pb.ny = ny0; pb.ztest = zt0;
  return n;
}
const SHADE_L = Object.freeze([-0.5, -1]);

/**
 * Paint a list of surfaces in order (a subject is such a list). Each entry: `{ shape, form, material, z, clip, part,
 * shade }`; `o.z` is the depth of entries that give none, `o.dz` is added to every entry's z (to put the whole thing on
 * another plane).
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {ReadonlyArray<{ shape: Shape, form: Form, material: Material, z?: number, clip?: Shape | null, part?: number, shade?: any }>} list
 * @param {{ z?: number, dz?: number, ztest?: boolean, origin?: ArrayLike<number> | null }} [o] origin: as paintSurface's, for every entry
 * @returns {number} px written
 */
export function paintSurfaces(pb, list, o = {}) {
  let n = 0;
  for (const e of list) {
    const z = e.z !== undefined ? e.z + (o.dz ?? 0) : o.z !== undefined ? o.z + (o.dz ?? 0) : undefined;
    n += paintSurface(pb, e.shape, e.form, e.material, { z, clip: e.clip, part: e.part, shade: e.shade, ztest: o.ztest, origin: o.origin });
  }
  return n;
}
