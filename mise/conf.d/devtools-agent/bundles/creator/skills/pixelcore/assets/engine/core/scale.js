// @ts-check
// Frame scale — the ONE convention for sizes that depend on the internal resolution. The engine runs at any view
// size and aspect; a px default that suits one frame is a bug at every other one.
//
//   const S = scaleOf(src);          // src: [w, h] · a Scale · a number k · anything with .view / .width+.height /
//                                    //      .viewW+.viewH (a renderer, an app, a camera, a baked layer buffer) ·
//                                    //      nothing = the frame set with setFrame (createApp sets it). SET IT FIRST: a module that
//                                    //      builds kits at its top level before setFrame gets 640 × 360 defaults, and setFrame
//                                    //      warns once when it finds that out (frameState() has the count)
//   S.k                              // the unit: shorter side of the frame / 360  (1 at 640 × 360, 0.5 at 320 × 180,
//                                    //      0.75 at portrait 270 × 480, 1.5 at 960 × 540)
//   S.px(12)                         // a LENGTH in whole px that scales: max(1, round(12 · k))   (px(n, min) sets the floor)
//   S.len(46)                        // the same without rounding: speeds (px/s), accelerations, sub-pixel offsets
//   S.count(120)                     // a COUNT spread over the whole frame: scales with AREA (w · h / (640 · 360)), ≥ 1
//   S.fx(0.5), S.fy(0.2)             // a place given as a fraction of the frame → whole px
//   S.w, S.h, S.area                 // the frame
//
// WHAT SCALES (written as "the value at k = 1", wrapped in S.px / S.len): sizes of forms, radii, distances, reaches,
//   glow / bloom / spill widths, cast and haze distances, camera windows and look-ahead, cell and course sizes of
//   textures, speeds and accelerations. COUNTS over the frame scale with area (S.count); counts along a line scale
//   with its length in px.
// WHAT STAYS IN WHOLE PX (never scaled): line weights (an outline, a rim, a 1 px highlight), dither cells, the
//   smallest legible features (an eye, a mote, a spark, a glyph, a rivet), tile size (the caller's), and anything
//   the caller PASSED: an explicit option is always px of the caller's own frame. Only DEFAULTS scale.
// WHAT NEVER SCALES: seconds, Hz, ratios, angles, 0..1 fractions, colours.
// THE UNIT IS THE SHORTER SIDE: a portrait or a square frame keeps the pixel density of the landscape frame with the
//   same short side; things do not grow because the frame got taller. Use S.fx / S.fy or S.w / S.h for a thing that
//   must span the frame.
// OVERRIDE: every kit and painter that scales its defaults takes `unit` (a k, [w, h] or a Scale) and falls back to
//   its own view / layer, then to the ambient frame. createApp({ unit: k }) pins the ambient unit for a whole
//   project (unit: 1 = "treat my frame as 640 × 360-class whatever its size").
//
// 640 × 360 (k = 1) returns every number unchanged.

/** the shorter side at which k = 1 */
export const REF_SIDE = 360;
/** the frame area at which count() returns its argument */
export const REF_AREA = 640 * 360;

/**
 * @typedef {Object} Scale
 * @property {number} w      frame width px
 * @property {number} h      frame height px
 * @property {number} k      the unit: min(w, h) / 360 (or the pinned unit)
 * @property {number} area   w · h / (640 · 360)
 * @property {(n: number, min?: number) => number} px     a length in whole px: max(min ?? 1, round(n · k)); 0 stays 0
 * @property {(n: number) => number} len                  n · k, not rounded (speeds, accelerations, float lengths)
 * @property {(n: number, min?: number) => number} count  a count over the frame: max(min ?? 1, round(n · area))
 * @property {(f: number) => number} fx                   round(f · w)
 * @property {(f: number) => number} fy                   round(f · h)
 */

/** @type {Map<string, Scale>} */
const CACHE = new Map();

/**
 * The Scale of a w × h frame (cached: the same arguments give the same frozen object, so calling it is free).
 * @param {number} w @param {number} h @param {number} [unit] pin k instead of taking it from the shorter side
 * @returns {Scale}
 */
export function createScale(w, h, unit) {
  w = Math.max(1, Math.round(+w || 0)); h = Math.max(1, Math.round(+h || 0));
  const k = unit !== undefined && unit > 0 ? +unit : Math.min(w, h) / REF_SIDE;
  const key = `${w}x${h}@${k}`;
  let S = CACHE.get(key);
  if (S) return S;
  const area = (w * h) / REF_AREA;
  S = Object.freeze({
    w, h, k, area,
    px: (/** @type {number} */ n, min = 1) => (n === 0 ? 0 : Math.sign(n) * Math.max(min, Math.round(Math.abs(n) * k))),
    len: (/** @type {number} */ n) => n * k,
    count: (/** @type {number} */ n, min = 1) => Math.max(min, Math.round(n * area)),
    fx: (/** @type {number} */ f) => Math.round(f * w),
    fy: (/** @type {number} */ f) => Math.round(f * h),
  });
  if (CACHE.size > 64) CACHE.clear();
  CACHE.set(key, S);
  return S;
}

/** the ambient frame: what scaleOf() answers when nothing nearer names a frame */
let AMBIENT = createScale(640, 360);
// THE AMBIENT FRAME IS MODULE STATE. A module that builds kits, figures or feel tables at its top level BEFORE
// setFrame / createApp gets 640 × 360 defaults, silently. So it is counted: every answer given from the ambient frame
// before anyone set it (E[0]: every kit that looked its unit up, whether or not it then used a default), and setFrame
// warns ONCE when it then sets a frame those answers do not fit.
const E = new Int32Array(3);   // answers from the unset ambient frame · the frame was set · warned
/** @type {string[]} */ const WARNED = [];

/**
 * Set the ambient frame (createApp and bakeScene do; call it yourself FIRST in a module that builds kits or figures
 * at top level, before createApp runs). Returns its Scale.
 * @param {number} w @param {number} h @param {number} [unit] pin k (1 = 640 × 360-class sizes at any frame)
 * @returns {Scale}
 */
export function setFrame(w, h, unit) {
  const next = createScale(w, h, unit);
  if (!E[1] && E[0] > 0 && next.k !== 1 && !E[2]) {
    E[2] = 1;
    const text = `setFrame(${next.w}, ${next.h}): the frame was asked ${E[0]} time(s) before it was set, and answered 640 × 360 (unit 1): whatever was built then (kits, figures, feel tables at a module's top level) took its size DEFAULTS at that size and keeps them; this frame's unit is ${Math.round(next.k * 1000) / 1000}. Call setFrame(w, h) FIRST in the module (createApp calls it too, but only when it runs)`;
    WARNED.push(text);
    if (typeof console !== 'undefined') console.warn(`[pixelcore] ${text}`);
  }
  E[1] = 1;
  AMBIENT = next;
  return AMBIENT;
}

/**
 * What the ambient frame has been asked so far: `early` = answers given from it before any setFrame (0 in a module
 * that sets its frame first), `set` = setFrame has run, `warnings` = the text setFrame warned with (at most one).
 * `frameState(true)` also forgets it all (tests; a page that rebuilds itself).
 * @param {boolean} [reset] @returns {{ early: number, set: boolean, warnings: string[] }}
 */
export function frameState(reset = false) {
  const out = { early: E[0], set: E[1] === 1, warnings: WARNED.slice() };
  if (reset) { E[0] = E[1] = E[2] = 0; WARNED.length = 0; }
  return out;
}

/** The ambient frame's Scale (640 × 360 until setFrame). @returns {Scale} */
export function frameScale() { if (!E[1]) E[0]++; return AMBIENT; }

/** The ambient frame, read WITHOUT counting as an early answer (for code that is about to set it: createApp). @returns {Scale} */
export function peekFrame() { return AMBIENT; }

/** a frame of the ambient size IS the ambient frame (so a pinned unit carries) @param {number} w @param {number} h */
const ofSize = (w, h) => (Math.round(w) === AMBIENT.w && Math.round(h) === AMBIENT.h ? AMBIENT : createScale(w, h));

/**
 * Resolve a Scale from whatever names a frame. Order: a Scale · a number (a unit k on the ambient frame) · [w, h] ·
 * an object's own `unit` · its `view` ([w, h]) · viewW + viewH (a camera) · width + height (a renderer, an app, a UI
 * buffer; NOT a layer buffer, whose w / h are the scene's) · the ambient frame.
 * @param {any} [src]
 * @returns {Scale}
 */
export function scaleOf(src) {
  if (src === undefined || src === null) { if (!E[1]) E[0]++; return AMBIENT; }
  if (typeof src === 'number') return src > 0 ? createScale(AMBIENT.w, AMBIENT.h, src) : AMBIENT;
  if (Array.isArray(src) || ArrayBuffer.isView(src)) { const a = /** @type {any} */ (src); return a.length >= 2 && a[0] > 0 && a[1] > 0 ? ofSize(a[0], a[1]) : AMBIENT; }
  if (typeof src !== 'object' && typeof src !== 'function') return AMBIENT;
  if (typeof src.px === 'function' && typeof src.k === 'number') return src;
  if (src.unit !== undefined && src.unit !== null && src.unit !== src && typeof src.unit !== 'function') { const u = src.unit; if (typeof u !== 'number' || u > 0) return scaleOf(u); }
  if (src.view && src.view !== src && typeof src.view === 'object' && src.view.length >= 2) return scaleOf(src.view);
  if (src.viewW > 0 && src.viewH > 0) return ofSize(src.viewW, src.viewH);
  if (typeof src.width === 'number' && typeof src.height === 'number' && src.width > 0 && src.height > 0 && src.albedo === undefined) return ofSize(src.width, src.height);
  if (!E[1]) E[0]++;                       // (a layer buffer, an options object with no frame in it: the ambient frame)
  return AMBIENT;
}

/**
 * The unit k of a w × h frame as a plain number, with no allocation (for code that runs every frame): the ambient
 * unit when the size is the ambient frame's (so a pinned unit carries), else shorter side / 360.
 * @param {number} [w] @param {number} [h]
 * @returns {number}
 */
export function unitOf(w, h) {
  if (!(/** @type {number} */ (w) > 0) || !(/** @type {number} */ (h) > 0)) { if (!E[1]) E[0]++; return AMBIENT.k; }
  if (w === AMBIENT.w && h === AMBIENT.h) return AMBIENT.k;
  return Math.min(/** @type {number} */ (w), /** @type {number} */ (h)) / REF_SIDE;
}

/**
 * Scale a table of px-valued numbers in one go (a preset, a feel or tuning block): every key in `lengths` is
 * multiplied by k (not rounded; an array of numbers entry by entry), every key in `whole` becomes whole px (S.px:
 * rounded, at least 1, 0 stays 0); the rest is copied. Returns a new object (at k = 1 a plain copy).
 * @template {Record<string, any>} T
 * @param {T} table @param {readonly string[]} lengths @param {any} [src] what names the frame (scaleOf)
 * @param {readonly string[]} [whole] keys kept on whole px
 * @returns {T}
 */
export function scaleTable(table, lengths, src, whole) {
  const S = scaleOf(src), k = S.k, out = /** @type {any} */ ({ ...table });
  if (k === 1) return out;
  for (const key of lengths) {
    const v = out[key];
    if (typeof v === 'number') out[key] = v * k;
    else if (Array.isArray(v)) out[key] = v.map((/** @type {any} */ n) => (typeof n === 'number' ? n * k : n));
  }
  if (whole) for (const key of whole) {
    const v = out[key];
    if (typeof v === 'number') out[key] = S.px(v);
    else if (Array.isArray(v)) out[key] = v.map((/** @type {any} */ n) => (typeof n === 'number' ? S.px(n) : n));
  }
  return out;
}
