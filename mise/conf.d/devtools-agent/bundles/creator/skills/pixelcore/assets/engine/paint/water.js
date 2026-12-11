// @ts-check
// paint/water — REFLECTIONS baked into wet ground and still water, and TILING for layers that loop.
//
//   reflectBand(dst, src, o)   mirror the px above a waterline into a band below it, broken into rows that shift
//                              sideways and drop out more with distance (ripples), each colour mapped by your `tone`
//                              (usually one or two ramp steps darker, or a mix with the water colour); emissive px stay
//                              emissive at a share, so a lit window's reflection still glows a little
//   tileLayer(pb, period, o)   copy the first `period` columns (rows) of a layer over the rest, so a layer painted once
//                              repeats exactly: the base of a seamless pan (world/camera.js loopPan)
//
// reflectBand is a preset of the general operator gfx/reflect.js bakeReflection (any line, row or column; tint mode;
// fade, smear, a displacement field, only on reflective materials). Lights and anything that moves are reflected per
// frame: gfx/reflect.js createReflection, fx.mirror, fx.streak (gfx/passes/fx.js), see references/scenes.md §8.15.
//
//   const down = createStepper([STONE, GLOW]);
//   reflectBand(P, P, { x: 0, y: 300, w: 640, h: 40, srcY: 300, tone: (c) => down(c, -2), seed });

import { bakeReflection } from '../gfx/reflect.js';

/**
 * Mirror the px above row `srcY` of `src` into the band (x, y, w, h) of `dst`: dst row j shows src row srcY − 1 −
 * j·stretch. Rows (`row` px tall) shift sideways by up to `jitter` px (more with distance), and a share of them drops
 * out, growing from 0 at the waterline to `gap` at the far edge, so the reflection breaks into streaks. Only px that
 * hold something are copied (empty / sky px leave the water as it is). Writes with dst's brush (z, occ, normal);
 * emissive becomes src emissive × `emis`.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} dst @param {import('../gfx/pixelbuf.js').PixelBuf} src
 * @param {{ x: number, y: number, w: number, h: number, srcY: number, srcX?: number, tone?: (c: number) => number,
 *           gap?: number, jitter?: number, row?: number, stretch?: number, emis?: number, seed?: number,
 *           keep?: (x: number, y: number) => boolean }} o
 *   srcX: src column of dst column x (default x: the same column) · tone(c) → reflected colour (identity) · gap 0..1
 *   (0.45) · jitter px (2) · row px (1) · stretch: src rows per dst row (1; < 1 squashes the reflection) · emis 0..1
 *   (0.5) · keep(x, y): false = leave that dst px alone (paint only inside a puddle's mask)
 * @returns {number} px written
 */
export function reflectBand(dst, src, o) {
  // the general operator (gfx/reflect.js) about the row srcY, written with dst's brush
  return bakeReflection(dst, src, { axis: 'y', line: o.srcY, x: o.x, y: o.y, w: o.w, h: o.h, shift: (o.srcX ?? o.x) - o.x,
    tone: o.tone, gap: o.gap, jitter: o.jitter, row: o.row, stretch: o.stretch, emis: o.emis, seed: o.seed, keep: o.keep,
    mode: 'put', side: 'past' });
}

/**
 * Make a layer periodic: every column x ≥ period becomes a copy of column x − period (all channels: colour, depth,
 * occluder, emissive, normal), or rows with `{ y: true }`. Paint the first `period` px (plus whatever crosses the
 * seam, wrapped), then call this. With a camera that travels D px per loop, a layer of parallax p needs period p·D.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} period px (a whole number)
 * @param {{ y?: boolean }} [o]
 */
export function tileLayer(pb, period, o = {}) {
  const P = Math.round(period);
  if (!(P > 0)) throw new Error(`tileLayer: period must be a positive whole number of px (got ${period})`);
  const W = pb.w, a = pb.albedo, u = pb.aux;
  if (o.y) {
    for (let y = P; y < pb.h; y++) {
      const d = y * W * 4, s = (y - P) * W * 4;
      a.copyWithin(d, s, s + W * 4); u.copyWithin(d, s, s + W * 4);
    }
    return pb;
  }
  for (let y = 0; y < pb.h; y++) {
    const r = y * W * 4;
    for (let x = P; x < W; x++) {
      const d = r + x * 4, s = r + (x - P) * 4;
      a[d] = a[s]; a[d + 1] = a[s + 1]; a[d + 2] = a[s + 2]; a[d + 3] = a[s + 3];
      u[d] = u[s]; u[d + 1] = u[s + 1]; u[d + 2] = u[s + 2]; u[d + 3] = u[s + 3];
    }
  }
  return pb;
}
