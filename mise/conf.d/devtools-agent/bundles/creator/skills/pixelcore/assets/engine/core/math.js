// @ts-check
// Small scalar/vector/colour helpers used everywhere. Keep allocation-free in hot paths.
//
// This file is the ONE home of clamp / clamp01 / lerp / damp / approach: import them from here instead of
// redefining them (duplicates drift apart). The four names have exactly one meaning each:
//   clamp(v, lo, hi)                     v limited to [lo, hi]
//   lerp(a, b, t)                        a + (b - a) * t, t not clamped
//   approach(v, target, maxDelta)        move v toward target by at most maxDelta (never overshoots)
//   damp(rate, dt)                       the smoothing FACTOR 1 - exp(-rate * dt); use as lerp(a, b, damp(k, dt))
// and two "value in, value out" conveniences:
//   dampTo(cur, target, rate, dt)        = lerp(cur, target, damp(rate, dt))
//   approachRate(cur, target, rate, dt)  = approach(cur, target, rate * dt)

export const TAU = Math.PI * 2;
/** @param {number} v @param {number} lo @param {number} hi */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
/** @param {number} v */
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** @param {number} a @param {number} b @param {number} t */
export const lerp = (a, b, t) => a + (b - a) * t;
/** @param {number} a @param {number} b @param {number} v */
export const invLerp = (a, b, v) => (a === b ? 0 : (v - a) / (b - a));
/** @param {number} v @param {number} a @param {number} b @param {number} c @param {number} d */
export const remap = (v, a, b, c, d) => c + (d - c) * clamp01(invLerp(a, b, v));
/** @param {number} a @param {number} b @param {number} v */
export const smoothstep = (a, b, v) => { const t = clamp01(invLerp(a, b, v)); return t * t * (3 - 2 * t); };
/** @param {number} v */
export const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
/** Move `v` toward `target` by at most `maxDelta` (>= 0); never overshoots. @param {number} v @param {number} target @param {number} maxDelta */
export const approach = (v, target, maxDelta) => (v < target ? Math.min(v + maxDelta, target) : Math.max(v - maxDelta, target));
/** approach() with a speed: move `cur` toward `target` at `rate` units/s for `dt` s. @param {number} cur @param {number} target @param {number} rate @param {number} dt */
export const approachRate = (cur, target, rate, dt) => approach(cur, target, rate * dt);
/** @param {number} v @param {number} lo @param {number} hi */
export const wrap = (v, lo, hi) => { const r = hi - lo; return ((((v - lo) % r) + r) % r) + lo; };
/** Shortest signed angle from a to b, in (−π, π]. @param {number} a @param {number} b */
export const angleDelta = (a, b) => wrap(b - a, -Math.PI, Math.PI);
/** @param {number} a @param {number} b @param {number} t */
export const lerpAngle = (a, b, t) => a + angleDelta(a, b) * t;

/** Frame-rate independent exponential smoothing factor: lerp(a, b, damp(rate, dt)). @param {number} rate 1/s @param {number} dt */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
/** Exponential smoothing of a value: `cur` eased toward `target` at `rate` 1/s. @param {number} cur @param {number} target @param {number} rate @param {number} dt */
export const dampTo = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/** @typedef {(t: number) => number} EaseFn */
/** Easing set (t in 0..1). @type {Record<string, EaseFn>} */
export const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outQuint: (t) => 1 - Math.pow(1 - t, 5),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};

/**
 * Axis-aligned box overlap test. Boxes are {x,y,w,h} with x,y top-left.
 * @param {{x:number,y:number,w:number,h:number}} a @param {{x:number,y:number,w:number,h:number}} b
 */
export const aabbOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ---- colour -------------------------------------------------------------------------------

/** 0xRRGGBB → [r,g,b] 0..255 @param {number} hex @returns {[number, number, number]} */
export const hexToRgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
/** [r,g,b] 0..255 → 0xRRGGBB @param {number} r @param {number} g @param {number} b */
export const rgbToHex = (r, g, b) => ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
/** '#rrggbb' → 0xRRGGBB @param {string} s */
export const parseHex = (s) => parseInt(s.replace('#', ''), 16);

/** sRGB byte 0..255 → linear 0..1 @param {number} c */
export const srgbToLinear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
/** linear 0..1 → sRGB byte 0..255 (clamped, rounded) @param {number} v */
export const linearToSrgb = (v) => { const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(clamp01(c) * 255); };

// Oklab: the matrices in rgbToOklab / oklabToRgb are Björn Ottosson's Oklab (published as public domain / MIT).
/** sRGB bytes → Oklab [L,a,b] @param {number} r @param {number} g @param {number} b @returns {[number, number, number]} */
export function rgbToOklab(r, g, b) {
  const lr = srgbToLinear(r), lg = srgbToLinear(g), lb = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

/** Oklab → sRGB bytes [r,g,b] (gamut-clamped) @param {number} L @param {number} a @param {number} b @returns {[number, number, number]} */
export function oklabToRgb(L, a, b) {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3);
  return [
    linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
  ];
}

/** Mix two 0xRRGGBB colours in Oklab (perceptual), t in 0..1. @param {number} c0 @param {number} c1 @param {number} t */
export function mixHex(c0, c1, t) {
  const a = rgbToOklab((c0 >> 16) & 255, (c0 >> 8) & 255, c0 & 255);
  const b = rgbToOklab((c1 >> 16) & 255, (c1 >> 8) & 255, c1 & 255);
  const [r, g, bl] = oklabToRgb(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
  return rgbToHex(r, g, bl);
}

/**
 * Scale the lightness of a 0xRRGGBB colour in Oklab (k=1 unchanged), with optional hue-shift toward `towardHex`
 * (the hue-shifted ramp step of pixel art: lighter steps drift warm, darker steps drift cool).
 * @param {number} c @param {number} k @param {number | null} [towardHex] @param {number} [amount]
 */
export function shadeHex(c, k, towardHex = null, amount = 0) {
  const o = rgbToOklab((c >> 16) & 255, (c >> 8) & 255, c & 255);
  let L = clamp01(o[0] * k), a = o[1], b = o[2];
  if (towardHex !== null && amount > 0) {
    const t = rgbToOklab((towardHex >> 16) & 255, (towardHex >> 8) & 255, towardHex & 255);
    a = lerp(a, t[1], amount); b = lerp(b, t[2], amount);
  }
  const [r, g, bl] = oklabToRgb(L, a, b);
  return rgbToHex(r, g, bl);
}

/** 0xRRGGBB → Oklab [L,a,b] @param {number} hex @returns {[number, number, number]} */
export const hexToOklab = (hex) => rgbToOklab((hex >> 16) & 255, (hex >> 8) & 255, hex & 255);

/** Oklab → 0xRRGGBB @param {number} L @param {number} a @param {number} b */
export function oklabToHex(L, a, b) {
  const c = oklabToRgb(L, a, b);
  return rgbToHex(c[0], c[1], c[2]);
}

/**
 * Oklch (L, chroma, hue in degrees) → 0xRRGGBB. Handy for building ramps by hue.
 * @param {number} L @param {number} C @param {number} hDeg
 */
export function oklchToHex(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180;
  return oklabToHex(L, C * Math.cos(h), C * Math.sin(h));
}

/** 0xRRGGBB → [L, C, hueDeg] @param {number} hex @returns {[number, number, number]} */
export function hexToOklch(hex) {
  const o = hexToOklab(hex);
  const C = Math.sqrt(o[1] * o[1] + o[2] * o[2]);
  let h = (Math.atan2(o[2], o[1]) * 180) / Math.PI;
  if (h < 0) h += 360;
  return [o[0], C, h];
}

/** Perceptual distance ΔE (Oklab, ×100 so 1 ≈ just noticeable, 2 = "same palette entry"). @param {number} c0 @param {number} c1 */
export function deltaE(c0, c1) {
  const a = hexToOklab(c0), b = hexToOklab(c1);
  const dl = a[0] - b[0], da = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(dl * dl + da * da + db * db) * 100;
}

/** Oklab lightness L (0..1) of a 0xRRGGBB colour. @param {number} hex */
export const lightness = (hex) => hexToOklab(hex)[0];

/**
 * sRGB 0xRRGGBB → linear [r,g,b] 0..1 (light colours: the renderer's light env and addLight take linear rgb).
 * @param {number} hex @param {number} [scale] multiply (e.g. intensity) @returns {[number, number, number]}
 */
export const hexToLinear = (hex, scale = 1) => [
  srgbToLinear((hex >> 16) & 255) * scale, srgbToLinear((hex >> 8) & 255) * scale, srgbToLinear(hex & 255) * scale,
];

/** linear [r,g,b] 0..1 → 0xRRGGBB @param {ArrayLike<number>} rgb */
export const linearToHex = (rgb) => rgbToHex(linearToSrgb(rgb[0]), linearToSrgb(rgb[1]), linearToSrgb(rgb[2]));

/** Linear-light mix of two 0xRRGGBB colours (physically correct blend of light, not perceptual). @param {number} c0 @param {number} c1 @param {number} t */
export function mixLinear(c0, c1, t) {
  const a = hexToLinear(c0), b = hexToLinear(c1);
  return linearToHex([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
}
