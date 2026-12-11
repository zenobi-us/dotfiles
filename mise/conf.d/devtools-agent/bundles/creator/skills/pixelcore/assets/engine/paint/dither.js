// @ts-check
// paint/dither — TRANSITIONS between two ramp steps at bake time: ordered (Bayer) or blue-noise-like thresholds,
// anchored to the px's own position (layer px), so a transition never crawls.
//
// When to dither (measured on the style): only in BANDS ≤ ~6 px wide where two steps meet along a gradient (sky glow,
// a haze edge, a lit-to-shade border on a large flat face). A dither field covering half a surface reads as a checker
// / stipple at 1× — add a colour step instead. Don't dither what the light will move over: the renderer's palette snap
// has its own (layer-anchored) dither for lit values (env.grade.dither, keep it 0–0.06).
//
//   // t = 0..1 position across a gradient: step a below the band, b above, a dithered seam `width` wide in between
//   pb.put(x, y, ditherPick(x, y, t, a, b, { width: 0.25 }));
//   const s = ditherStep(x, y, t * (n - 1), { width: 0.3 });   // the same over n ramp steps → step index

const BAYER4 = Object.freeze([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);
// 8×8 by the standard recursion M(2n)(x, y) = 4·M(n)(x mod n, y mod n) + M(2)(x div n, y div n), M(2) = [[0, 2], [3, 1]]
const BAYER8 = (() => {
  const m2 = [0, 2, 3, 1], out = new Float32Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) out[y * 8 + x] = (4 * BAYER4[(y & 3) * 4 + (x & 3)] + m2[(y >> 2) * 2 + (x >> 2)] + 0.5) / 64;
  return out;
})();

/**
 * Threshold in (0, 1) at px (x, y) for a dither kind: 'bayer4' (4×4 ordered: crisp, the classic pixel-art look),
 * 'bayer8' (8×8: finer steps), 'ign' (interleaved gradient noise, Jimenez 2014: blue-noise-like, no visible grid, good for organic
 * gradients). Deterministic and position-anchored.
 * @param {number} x @param {number} y @param {'bayer4' | 'bayer8' | 'ign'} [kind]
 */
export function ditherThreshold(x, y, kind = 'bayer4') {
  if (kind === 'ign') { const v = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1); return ((((v - Math.floor(v)) * 255) | 0) + 0.5) / 256; }
  if (kind === 'bayer8') return BAYER8[(y & 7) * 8 + (x & 7)];
  return (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/**
 * Pick colour a or b for a px at gradient position t (0..1, transition centred on `at`): below the band → a, above →
 * b, inside a band `width` wide (in t units) → ordered dither between them. width 0 = a hard edge.
 * Solves: two-step transitions (sky bands, glow edges, a material fading into another) without a third colour.
 * @param {number} x @param {number} y @param {number} t @param {number} a @param {number} b
 * @param {{ at?: number, width?: number, kind?: 'bayer4' | 'bayer8' | 'ign' }} [o] at 0.5, width 0.2, kind bayer4
 */
export function ditherPick(x, y, t, a, b, o = {}) {
  const at = o.at ?? 0.5, w = o.width ?? 0.2;
  if (w <= 0) return t < at ? a : b;
  const u = (t - at) / w + 0.5;
  if (u <= 0) return a;
  if (u >= 1) return b;
  return u > ditherThreshold(x, y, o.kind) ? b : a;
}

/**
 * Step index for a continuous value v measured in ramp steps (e.g. 2.4 = between step 2 and 3): the integer part, plus
 * one where the fractional part beats the dither threshold — but only within `width` of the midpoint between two
 * steps (outside it, plain rounding: flat areas stay flat, only the seams dither).
 * @param {number} x @param {number} y @param {number} v @param {{ width?: number, kind?: 'bayer4' | 'bayer8' | 'ign' }} [o]
 */
export function ditherStep(x, y, v, o = {}) {
  const i = Math.floor(v), f = v - i, w = o.width ?? 0.3;
  if (w <= 0) return f < 0.5 ? i : i + 1;
  const u = (f - 0.5) / w + 0.5;
  if (u <= 0) return i;
  if (u >= 1) return i + 1;
  return u > ditherThreshold(x, y, o.kind) ? i + 1 : i;
}

/**
 * Fill a rect with a vertical (or horizontal) gradient over a list of colours (dark → light or any order), each
 * neighbour pair joined by a dithered seam of `seam` px; flat bands between. Writes with pb's brush.
 * Solves: skies, glow columns, water depth, fades on signs — banded the pixel-art way, no smooth blend.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {ArrayLike<number>} colors first at the top (or left) @param {{ seam?: number, horizontal?: boolean, kind?: 'bayer4' | 'bayer8' | 'ign' }} [o]
 */
export function ditherBands(pb, x, y, w, h, colors, o = {}) {
  const n = colors.length;
  if (!n) return;
  const len = o.horizontal ? w : h, seam = o.seam ?? 4, width = Math.min(1, seam / Math.max(1, len / Math.max(1, n - 1)));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const p = o.horizontal ? i : j, v = n <= 1 ? 0 : (p / Math.max(1, len - 1)) * (n - 1);
    const s = Math.max(0, Math.min(n - 1, ditherStep(x + i, y + j, v, { width, kind: o.kind })));
    pb.put(x + i, y + j, colors[s]);
  }
}
