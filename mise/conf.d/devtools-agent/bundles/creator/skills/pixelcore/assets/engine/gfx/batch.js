// @ts-check
// Batch — the dynamic pixel-primitive batcher.
//
// Every primitive is one instance of a quad; the fragment shader evaluates the exact shape at
// each low-res pixel centre and discards outside (no AA, no textures). All primitives of a frame
// go to the MRT G-buffer in ONE instanced draw call with depth test LEQUAL + gl_FragDepth, so
// they sort against the baked layers and against each other by their style z.
//
// Coordinates are continuous world px (+y down); pixel i covers [i, i+1), its centre is i + 0.5.
//   * rect(10, 20, 3, 2)           → exactly 3×2 px
//   * circle(cx, cy, r)            → symmetric when the centre is on a pixel centre (x.5) with
//                                    r = k + 0.5, or on a pixel corner (x.0) with integer r
//   * line(.., width < 1.5)        → Bresenham-thin: exactly one pixel per major-axis step
//   * line / capsule / strip       → never vanish: parts thinner than 1.5 px fall back to the
//                                    thin-line rule along the centre line
// Colours are 0xRRGGBB (sRGB, unlit mid-tone albedo). style() is sticky.
//
// No per-frame allocations: instance data is written into a growable ArrayBuffer and streamed
// with bufferSubData.
//
// Typed-array entry points — for ropes, cables, vines, grass: the coordinates
// are read straight from Float32Arrays, so no float crosses a call boundary per point (a double
// handed to a non-inlined function is boxed on the heap: 20 KB of garbage per frame in a measured scene):
//   polyline(xs, ys, n, width, color)      chain through (xs[i], ys[i]), i < n; width: px or one per point
//   lines(buf, n[, color])                 n independent segments, LINE_STRIDE floats each:
//                                          x0, y0, x1, y1, width, colour (0xRRGGBB stored as a float)
//
// GLOW THAT DOES NOT FEED THE LIGHT — style option `emisGI`:
//   makeStyle({ z: Z.PROP, emis: 200, emisGI: 120 })      or      batch.style({ emis: e, emisGI: 120 })
// `emis` stays what the composite shades and the bloom sees (the pixel's own glow: it may breathe, flicker, pulse);
// `emisGI` (0..255, same scale as emis) is the CONSTANT level the 2D light — the GI scene, the 'low' glow pool —
// is fed with for those pixels. So a glowing cap can swing its `emis` by ±5 % every frame while the light it casts on the
// ground stands still. `emisGI: 0` (alias `noGI: true`) = the pixel glows and casts no light at all;
// `emisGI: null` (or -1) = back to normal (the light follows `emis`). Sticky like every style field, reset by the
// renderer's begin(). Rules: such a primitive never occludes light (its `occ` is ignored); the level is stored in
// 15 steps (17 units of emis each, rounded); keep the SHAPE of an `emisGI` primitive constant from frame to frame —
// the light sees its pixels, so a shape that grows and shrinks still changes the light scene.
// How it travels: gAlbedo.a (the occluder byte) = 1 + step for these pixels, read back by shaders/extract.glsl.js;
// every other reader of that byte tests `>= 0.5` and sees a non-occluder. Baked layers may use the same bytes
// (PixelBuf brush occ 1..15 with emis > 0).

import { materialId } from './material.js';
import { createProgram } from './gl.js';
import { Z, zToByte } from './depth.js';

const DEFAULT_ZB = zToByte(Z.ACTOR);
import {
  BATCH_VS, BATCH_FS, T_RECT, T_RECT_ROT, T_LINE, T_CAPSULE, T_CIRCLE, T_ELLIPSE, T_QUAD, T_TRI,
} from './shaders/batch.glsl.js';

const WORDS = 12;            // 32-bit words per instance
const STRIDE = WORDS * 4;    // 48 bytes
const F_OUTLINE = 64 << 16;  // style-word bits (flags0 lives in byte 2)
const F_ASSIST = 128 << 16;
const F_CHAIN = 16 << 24;     // flags1 (byte 3): segment of a strip → diamond rule
const F_SWAPPED = 32 << 24;   // flags1: thin-line endpoints were swapped into canonical order
const THIN = 0.75;           // radii below this cannot cover pixels reliably → thin-line rule
/** floats per record of Batch.lines(): x0, y0, x1, y1, width, colour */
export const LINE_STRIDE = 6;

/** 0xRRGGBB (+ alpha byte) → little-endian RGBA word as read by a normalised UNSIGNED_BYTE attribute.
 *  SIGNED on purpose (the Uint32Array store takes the same 32 bits): with the usual occluder bytes 0 and 255 the
 *  result is a small integer, never a heap number — as an unsigned number every word with a byte >= 64 is one
 *  wherever this helper is not inlined. */
const pack = (c, a) => ((c >> 16) & 255) | (c & 0xff00) | ((c & 255) << 16) | (a << 24);
const byte = (v) => (v === true ? 255 : v < 0 ? 0 : v > 255 ? 255 : v | 0);
/** depth byte / emissive byte of a plain style object that HAS the field (−1: the field is `undefined`); see Batch.style() */
const zByteOf = (/** @type {any} */ p) => { const z = p.z; return z !== undefined ? zToByte(z) : -1; };
const emisByteOf = (/** @type {any} */ p) => { const e = p.emis; return e !== undefined ? byte(e) : -1; };
/** scratch for scalars that must not cross a call as doubles (a double argument or field store is a heap number) */
const SCR = new Float64Array(2);
// slots of Batch._s (the sticky style): z byte, occluder byte, emissive byte, shade mode, outline colour (-1 = none),
// style word without the type bits, outline colour word (signed)
const S_ZB = 0, S_OCC = 1, S_EMIS = 2, S_SHADE = 3, S_OUTLINE = 4, S_SW = 5, S_OW = 6;
// S_OCC is the byte every primitive packs into its colour word: the occluder the caller set (S_OCCU), or — while
// `emisGI` is set (S_EGI >= 0) — the GI-emission sentinel 1 + step (see the header)
const S_OCCU = 7, S_EGI = 8;
// material id of the style (gfx/material.js) and the word a primitive without an outline stores in its place: the id
// rides in the alpha byte of the outline word, which the shader never read
const S_MAT = 9, S_MW = 10;
/** steps of the `emisGI` level (occluder bytes 1 … 1 + EGI_STEPS mark "glow with its own light level") */
export const EGI_STEPS = 14;
/** emisGI (0..255) → the occluder byte that carries it */
const egiByte = (v) => 1 + Math.round((v < 0 ? 0 : v > 255 ? 255 : v) * EGI_STEPS / 255);
/** what a style's emisGI / noGI fields mean: -2 = not given, -1 = off (follow emis), else 0..255 */
const egiOf = (s) => (s.emisGI !== undefined ? (s.emisGI === null || s.emisGI === false || s.emisGI < 0 ? -1 : s.emisGI > 255 ? 255 : s.emisGI | 0)
  : s.noGI !== undefined ? (s.noGI ? 0 : -1) : -2);

// WHAT style() COSTS:
//   makeStyle() / liveStyle() object      0 B     integers only
//   plain object, whole-number fields     0 B
//   plain object with a FRACTIONAL field  12 B per such field and call (z almost always; a float emis too) — style() is
//     called with objects of many shapes, and reading a float field through such a call site gives a new heap number
//     in every JIT tier. style() reads each field once; the rest is in the caller's hands:
//       constant style                      const S = makeStyle({ z: Z.PROP, occ: 0 });           b.style(S)
//       one hoisted object, mutated before each call (STY.emis = e; b.style(STY))
//                                           const STY = liveStyle({ z: Z.ACTOR, occ: 0 });        unchanged call sites
//       depth per instance                  b.styleZ(S, zByte)
//
// Precompiled styles. `batch.style({ z: Z.PROP, occ: 0 })` in draw code builds a new
// object on every call; hoist it:   const S_BODY = makeStyle({ z: Z.PROP, occ: 0, outline: 0x202020 });
// and call `batch.style(S_BODY)` — a handful of integer stores, nothing allocated. The object keeps its plain
// fields, so it is still a valid BatchStyle anywhere else (MockBatch, FxBatch ignore the compiled part).
// A depth that varies per instance: `batch.styleZ(S_BODY, zByte)` with zByte = zToByte(z) kept on the instance.
const M_Z = 1, M_OCC = 2, M_EMIS = 4, M_SHADE = 8, M_OUTLINE = 16, M_EGI = 32, M_MAT = 64;
/**
 * @param {BatchStyle} s
 * @returns {Readonly<BatchStyle>} the same fields, frozen, plus the compiled words `batch.style()` reads
 */
export function makeStyle(s) {
  /** @type {any} */ const o = { ...s };
  let m = 0;
  if (s.z !== undefined) { m |= M_Z; o._zb = zToByte(s.z); }
  if (s.occ !== undefined) { m |= M_OCC; o._occ = byte(s.occ); }
  if (s.emis !== undefined) { m |= M_EMIS; o._emis = byte(s.emis); }
  if (s.shade !== undefined) { m |= M_SHADE; o._shade = s.shade === 'round' ? 1 : s.shade === 'bevel' ? 2 : 0; }
  if (s.outline !== undefined) { m |= M_OUTLINE; o._outline = (s.outline === null || /** @type {any} */ (s.outline) === false || s.outline < 0) ? -1 : s.outline | 0; }
  const eg = egiOf(/** @type {any} */ (s));
  if (eg !== -2) { m |= M_EGI; o._egi = eg; }
  if (/** @type {any} */ (s).mat !== undefined) { m |= M_MAT; o._mat = materialId(/** @type {any} */ (s).mat); }
  o._m = m;
  return Object.freeze(o);
}

/**
 * A style object that may be MUTATED between calls and still costs nothing in batch.style():
 *   const STY = liveStyle({ z: Z.ACTOR, occ: 0 });    …   STY.emis = Math.round(e); STY.outline = null; b.style(STY);
 * Assigning a field compiles it on the spot (setters), so style() reads integers only — the drop-in replacement
 * for a hoisted plain `const STY = { z: … }` that draw code writes to before each style() call (a plain object costs
 * 12 B per fractional field and call there, see the header). Fields: z, occ, emis, outline, shade, emisGI, noGI;
 * a field that was never assigned (or is assigned `undefined`) is left alone by style(), as with a plain object.
 * Not spreadable (`{ ...STY }` copies nothing useful): build variants with liveStyle(src) of plain fields instead.
 */
export class LiveStyle {
  /** @param {BatchStyle} [s] initial fields */
  constructor(s) {
    // compiled words: what Batch.style() reads (the same names makeStyle() uses)
    this._m = 0; this._zb = 0; this._occ = 0; this._emis = 0; this._shade = 0; this._outline = -1; this._egi = -1;
    this._mat = 0;
    // the values as given, for other readers (MockBatch, tools): numbers in a typed array (no boxed field stores)
    this._v = new Float64Array(3);
    /** @type {any} */ this._sh = 'flat'; /** @type {any} */ this._ol = null; /** @type {any} */ this._eg = null;
    if (s) {
      if (s.z !== undefined) this.z = s.z;
      if (s.occ !== undefined) this.occ = s.occ;
      if (s.emis !== undefined) this.emis = s.emis;
      if (s.shade !== undefined) this.shade = s.shade;
      if (s.outline !== undefined) this.outline = s.outline;
      if (s.mat !== undefined) this.mat = s.mat;
      if (/** @type {any} */ (s).emisGI !== undefined) this.emisGI = /** @type {any} */ (s).emisGI;
      else if (/** @type {any} */ (s).noGI !== undefined) this.noGI = /** @type {any} */ (s).noGI;
    }
  }
  /** @returns {any} */ get z() { return this._m & M_Z ? this._v[0] : undefined; }
  set z(v) { if (v === undefined) { this._m &= ~M_Z; return; } this._m |= M_Z; this._v[0] = v; this._zb = zToByte(v); }
  /** depth as a byte (zToByte(z)): assign this instead of `z` when the byte is already known */
  get zb() { return this._zb; }
  set zb(v) { this._m |= M_Z; this._zb = v | 0; this._v[0] = (v | 0) / 255; }
  /** material id (set: an id or light props; gfx/material.js) @returns {any} */ get mat() { return this._m & M_MAT ? this._mat : undefined; }
  set mat(v) { if (v === undefined) { this._m &= ~M_MAT; return; } this._m |= M_MAT; this._mat = materialId(v); }
  /** @returns {any} */ get occ() { return this._m & M_OCC ? this._v[1] : undefined; }
  set occ(v) { if (v === undefined) { this._m &= ~M_OCC; return; } this._m |= M_OCC; this._v[1] = v === true ? 255 : +v; this._occ = byte(v); }
  /** @returns {any} */ get emis() { return this._m & M_EMIS ? this._v[2] : undefined; }
  set emis(v) { if (v === undefined) { this._m &= ~M_EMIS; return; } this._m |= M_EMIS; this._v[2] = v === true ? 255 : +v; this._emis = byte(v); }
  /** @returns {any} */ get shade() { return this._m & M_SHADE ? this._sh : undefined; }
  set shade(v) { if (v === undefined) { this._m &= ~M_SHADE; return; } this._m |= M_SHADE; this._sh = v; this._shade = v === 'round' ? 1 : v === 'bevel' ? 2 : 0; }
  /** @returns {any} */ get outline() { return this._m & M_OUTLINE ? this._ol : undefined; }
  set outline(v) {
    if (v === undefined) { this._m &= ~M_OUTLINE; return; }
    this._m |= M_OUTLINE; this._ol = v;
    this._outline = (v === null || /** @type {any} */ (v) === false || v < 0) ? -1 : v | 0;
  }
  /** @returns {any} */ get emisGI() { return this._m & M_EGI ? this._eg : undefined; }
  set emisGI(v) {
    if (v === undefined) { this._m &= ~M_EGI; return; }
    this._m |= M_EGI; this._eg = v;
    this._egi = (v === null || /** @type {any} */ (v) === false || v < 0) ? -1 : v > 255 ? 255 : v | 0;
  }
  /** (write-only alias: true = `emisGI: 0`, false = `emisGI: null`) @returns {any} */ get noGI() { return undefined; }
  set noGI(v) { if (v !== undefined) this.emisGI = v ? 0 : null; }
}
/** @param {BatchStyle} [s] @returns {LiveStyle & BatchStyle} a mutable style that style() reads for free (see LiveStyle) */
export const liveStyle = (s) => /** @type {any} */ (new LiveStyle(s));

/**
 * @typedef {Object} BatchStyle
 * @property {number} [z]        depth 0..1 (depth.js Z constants). Default: batch.defaultZ (Z.ACTOR of the renderer's depth model)
 * @property {number} [occ]      occluder opacity for the 2D light, 0..255. Default 0
 * @property {number} [emis]     emissive 0..255 (255 = 4× albedo radiance). Default 0
 * @property {number|null} [outline]  0xRRGGBB for a 1 px inner outline band, or null
 * @property {'flat'|'round'|'bevel'} [shade]  normal mode. Default 'flat'
 * @property {number|null} [emisGI]  0..255: the constant emissive level the 2D light (GI) is fed with instead of
 *   `emis`, which then only drives the pixel's own glow and the bloom (see the header). 0 = casts no light;
 *   null / -1 = off. Default off
 * @property {boolean} [noGI]    true = `emisGI: 0`, false = `emisGI: null`
 * @property {number | import('./material.js').LightProps | null} [mat]  material of the primitive's px: an id or its
 *   light props { receive, gloss, transl, reflect, unlit } (gfx/material.js). Hoist it (makeStyle) or pass an id from
 *   materialId(): a props object is looked up on every call. Default 0 (plain shading)
 */

export class Batch {
  /** @param {number} [capacity] initial instance capacity (grows by doubling) */
  constructor(capacity = 4096) {
    this._cap = capacity;
    /** depth byte of the default style (resetStyle); see `defaultZ` */
    this._defZB = DEFAULT_ZB;
    this._buf = new ArrayBuffer(capacity * STRIDE);
    this._f = new Float32Array(this._buf);
    this._u = new Uint32Array(this._buf);
    /** number of queued instances */
    this.count = 0;
    /** set by flush(): instances drawn by the last flush */
    this.lastCount = 0;
    this._scratch = new Float32Array(256);
    // strip(): its points de-interleaved and its widths, so that it runs through the typed path of polyline()
    this._sx = new Float32Array(128); this._sy = new Float32Array(128); this._sw = new Float64Array(128);
    // lines() / polyline() handed PLAIN arrays: copied here first (TypedArray.set), so their loops only ever read
    // typed arrays — a load site that has seen many kinds of array boxes every float it reads
    this._lb = new Float64Array(LINE_STRIDE * 64);
    /** true once a primitive was queued that feeds the light scene: emis > 0, or emisGI > 0 when that is set (reset by clear()) */
    this.hasEmissive = false;
    this._uploaded = 0;
    // sticky style, in ONE Int32Array (S_ZB … S_OW): a number stored in an object field can be boxed (a field
    // that ever held a non-integer keeps a heap number per store — measured in style(): 1.3 KB of garbage per frame)
    this._s = new Int32Array(12);
    this._s[S_OUTLINE] = -1; this._s[S_EGI] = -1;
    this.resetStyle();
    // GL
    /** @type {WebGL2RenderingContext|null} */ this._gl = null;
    this._prog = null; this._vao = null; this._vbo = null;
  }

  // ---- style ------------------------------------------------------------------------------

  /** Depth of the default style (0..1; default Z.ACTOR). The renderer sets it from its depth model. */
  get defaultZ() { return this._defZB / 255; }
  set defaultZ(z) { this._defZB = zToByte(z); }

  /** Restore the default style (the renderer calls this in begin()). */
  resetStyle() {
    this._s[S_ZB] = this._defZB; this._s[S_OCCU] = 0; this._s[S_EMIS] = 0; this._s[S_SHADE] = 0; this._s[S_OUTLINE] = -1; this._s[S_EGI] = -1;
    this._s[S_MAT] = 0;
    this._restyle();
    return this;
  }

  /**
   * Set sticky style fields; omitted fields keep their value.
   * @param {BatchStyle} s
   */
  style(s) {
    const m = /** @type {any} */ (s)._m;
    if (m !== undefined) {                       // makeStyle(): compiled, integers only
      const c = /** @type {any} */ (s);
      if (m & M_Z) this._s[S_ZB] = c._zb;
      if (m & M_OCC) this._s[S_OCCU] = c._occ;
      if (m & M_EMIS) this._s[S_EMIS] = c._emis;
      if (m & M_SHADE) this._s[S_SHADE] = c._shade;
      if (m & M_OUTLINE) this._s[S_OUTLINE] = c._outline;
      if (m & M_EGI) this._s[S_EGI] = c._egi;
      if (m & M_MAT) this._s[S_MAT] = c._mat;
      this._restyle();
      return this;
    }
    // a plain object. EVERY FIELD IS READ ONCE: this call site sees objects of many shapes, and each read of a
    // fractional number through it is a new heap number (12 B) in every JIT tier.
    //
    // AND z / emis ARE READ BEHIND `in`, BY A HELPER. Draw code hands over a few shapes ({z, occ, emis, outline,
    // shade}, the same with emisGI, and {emis}), and ONE of them has no `z`: a load that yields "a float or
    // undefined" is a tagged value, so the float is boxed (12 B per call), in Maglev and in TurboFan. Behind
    // `'z' in p` the load only ever sees shapes that have the field, and inside zByteOf() the float goes straight
    // into Math.round — 0 B in both tiers (a plain `if ('z' in p) { const z = p.z; … }` in this function is free
    // in TurboFan only).
    const p = /** @type {any} */ (s), S = this._s;
    const occ = p.occ, shade = p.shade, outline = p.outline, eg = p.emisGI;
    if ('z' in p) { const zb = zByteOf(p); if (zb >= 0) S[S_ZB] = zb; }
    if (occ !== undefined) S[S_OCCU] = byte(occ);
    if ('emis' in p) { const eb = emisByteOf(p); if (eb >= 0) S[S_EMIS] = eb; }
    if (shade !== undefined) S[S_SHADE] = shade === 'round' ? 1 : shade === 'bevel' ? 2 : 0;
    if (outline !== undefined) S[S_OUTLINE] = (outline === null || outline === false || outline < 0) ? -1 : outline;
    if (eg !== undefined) S[S_EGI] = (eg === null || eg === false || eg < 0) ? -1 : eg > 255 ? 255 : eg | 0;
    else { const ng = p.noGI; if (ng !== undefined) S[S_EGI] = ng ? 0 : -1; }
    const mt = p.mat;
    if (mt !== undefined) S[S_MAT] = materialId(mt);
    this._restyle();
    return this;
  }

  /**
   * A compiled style (makeStyle) at ANOTHER depth: `zb` = zToByte(z) (depth.js), computed once by the caller — per
   * instance, not per frame. For draw code whose depth varies per instance: `style({ z: Z.PROP + k })` with a plain
   * object costs a heap number per call until the engine has optimised the caller (z · 255 is boxed in the
   * baseline tiers: 1-3 KB per frame in a busy scene); this
   * call stores integers only.
   * @param {Readonly<BatchStyle>} s a makeStyle() object @param {number} zb depth byte 1..255
   */
  styleZ(s, zb) {
    this.style(s);
    this._s[S_ZB] = zb | 0;
    this._restyle();
    return this;
  }

  _restyle() {
    // the byte packed beside the colour: the occluder, or the light level of a glow that keeps its own (emisGI)
    this._s[S_OCC] = this._s[S_EGI] >= 0 ? egiByte(this._s[S_EGI]) : this._s[S_OCCU];
    this._s[S_SW] = (this._s[S_ZB] | (this._s[S_EMIS] << 8) | (this._s[S_SHADE] << 20) | (this._s[S_OUTLINE] >= 0 ? F_OUTLINE : 0)) >>> 0;
    // signed on purpose: 0xFFbbggrr as an unsigned number is no small integer and storing it would allocate;
    // the Uint32Array store takes the same 32 bits
    // (the alpha byte carries the material id; ids are < 32, so the word stays a small integer)
    this._s[S_MW] = this._s[S_MAT] << 24;
    // an outline without a material carries 255 there (the shader reads 255 as "no material")
    this._s[S_OW] = this._s[S_OUTLINE] >= 0 ? pack(this._s[S_OUTLINE], this._s[S_MAT] > 0 ? this._s[S_MAT] : 255) : this._s[S_MW];
  }

  // ---- storage ----------------------------------------------------------------------------

  /** @returns {number} word index of a fresh instance record */
  _next() {
    if (this.count === this._cap) this._grow();
    if (this._s[S_EGI] < 0 ? this._s[S_EMIS] !== 0 : this._s[S_EGI] > 0) this.hasEmissive = true;   // (what the LIGHT sees)
    return (this.count++) * WORDS;
  }

  _grow() {
    const cap = this._cap * 2;
    const buf = new ArrayBuffer(cap * STRIDE);
    new Uint32Array(buf).set(this._u);
    this._buf = buf; this._f = new Float32Array(buf); this._u = new Uint32Array(buf); this._cap = cap;
  }

  /**
   * 30-bit hash of everything queued (two frames that queue the same primitives in the same
   * order have the same hash). The renderer uses it to notice that the light scene did not change.
   */
  hash() {
    const u = this._u, n = this.count * WORDS;
    let h = 0x811c9dc5 ^ this.count, g = 0;
    for (let i = 0; i < n; i++) {
      const v = u[i];
      h = Math.imul(h ^ v, 16777619);
      g = (g + Math.imul(v ^ i, 0x9e3779b1)) | 0;
    }
    // (30 bits: a number of this size is never a heap number, whatever tier the caller runs in)
    return (h ^ (g >>> 7) ^ Math.imul(g, 0x85ebca6b)) & 0x3fffffff;
  }

  /** Drop everything queued (the renderer calls this in begin()). */
  clear() { this.count = 0; this.hasEmissive = false; return this; }

  // ---- primitives -------------------------------------------------------------------------

  /**
   * Filled rectangle, top-left (x, y), size w × h. Optional rotation (radians) about its centre.
   */
  rect(x, y, w, h, color, rot = 0) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    if (w === 0 || h === 0) return this;
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    if (rot === 0) {
      f[i] = x; f[i + 1] = y; f[i + 2] = x + w; f[i + 3] = y + h;
      f[i + 4] = 0; f[i + 5] = 0; f[i + 6] = 0; f[i + 7] = 0;
      u[i + 9] = (this._s[S_SW] | (T_RECT << 16)) >>> 0;
    } else {
      f[i] = x + w * 0.5; f[i + 1] = y + h * 0.5; f[i + 2] = w * 0.5; f[i + 3] = h * 0.5;
      f[i + 4] = Math.cos(rot); f[i + 5] = Math.sin(rot); f[i + 6] = 0; f[i + 7] = 0;
      u[i + 9] = (this._s[S_SW] | (T_RECT_ROT << 16)) >>> 0;
    }
    u[i + 8] = pack(color, this._s[S_OCC]);
    u[i + 10] = this._s[S_OW];
    f[i + 11] = (w < h ? w : h) * 0.5;
    return this;
  }

  /** One pixel: the pixel containing (x, y). */
  pixel(x, y, color) {
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    x = Math.floor(x); y = Math.floor(y);
    f[i] = x; f[i + 1] = y; f[i + 2] = x + 1; f[i + 3] = y + 1;
    f[i + 4] = 0; f[i + 5] = 0; f[i + 6] = 0; f[i + 7] = 0;
    u[i + 8] = pack(color, this._s[S_OCC]);
    u[i + 9] = ((this._s[S_SW] & ~F_OUTLINE) | (T_RECT << 16)) >>> 0;
    u[i + 10] = this._s[S_MW];
    f[i + 11] = 0.5;
    return this;
  }

  /**
   * Line. width < 1.5 → Bresenham-thin (one pixel per major-axis step); wider → capsule of
   * radius width/2 (round caps).
   */
  line(x0, y0, x1, y1, width, color) {
    if (!(width >= 0 && width <= 4096)) throw new RangeError(`r.batch.line(x0, y0, x1, y1, width, color): width ${width} is not a px width (PixelBuf.line takes color, width; r.batch.line takes width, color)`);
    if (width >= 1.5) return this.capsule(x0, y0, x1, y1, width * 0.5, width * 0.5, color);
    this._thin(x0, y0, x1, y1, pack(color, this._s[S_OCC]), this._s[S_SW]);
    return this;
  }

  /** @param {number} cw packed colour  @param {number} sw style word (z/emis/shade + extra flags) */
  _thin(x0, y0, x1, y1, cw, sw) {
    // canonical endpoint order along the major axis → identical pixels for a→b and b→a
    const dx = x1 - x0, dy = y1 - y0;
    let swapped = 0;
    if ((Math.abs(dx) >= Math.abs(dy)) ? dx < 0 : dy < 0) {
      let t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t;
      swapped = F_SWAPPED;
    }
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    f[i] = x0; f[i + 1] = y0; f[i + 2] = x1; f[i + 3] = y1;
    f[i + 4] = 0; f[i + 5] = 0; f[i + 6] = 0; f[i + 7] = 0;
    u[i + 8] = cw;
    u[i + 9] = ((sw & ~(F_OUTLINE | F_ASSIST)) | (T_LINE << 16) | swapped) >>> 0;
    u[i + 10] = this._s[S_MW];
    f[i + 11] = 0.5;
  }

  /** Tapered capsule (limb): disc r0 at (x0, y0) hulled with disc r1 at (x1, y1). */
  capsule(x0, y0, x1, y1, r0, r1, color) {
    this._capsule(x0, y0, x1, y1, r0, r1, pack(color, this._s[S_OCC]), this._s[S_SW], this._s[S_OW], 0, true);
    return this;
  }

  /**
   * @param {number} cw packed colour  @param {number} sw style word  @param {number} ow outline word
   * @param {number} extra extra flags  @param {boolean} assist allow the thin-line fallback
   */
  _capsule(x0, y0, x1, y1, r0, r1, cw, sw, ow, extra, assist) {
    if (r0 < 0) r0 = 0;
    if (r1 < 0) r1 = 0;
    const rmax = r0 > r1 ? r0 : r1;
    if (rmax < THIN) {
      if (assist) this._thin(x0, y0, x1, y1, cw, (sw | extra) >>> 0);
      return;
    }
    const dx = x1 - x0, dy = y1 - y0, dr = r0 - r1;
    if (dx * dx + dy * dy <= dr * dr + 1e-6) {
      // one disc contains the other
      if (r0 >= r1) this._circle(x0, y0, r0, cw, sw, ow); else this._circle(x1, y1, r1, cw, sw, ow);
      return;
    }
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    f[i] = x0; f[i + 1] = y0; f[i + 2] = x1; f[i + 3] = y1;
    f[i + 4] = r0; f[i + 5] = r1; f[i + 6] = 0; f[i + 7] = 0;
    u[i + 8] = cw;
    u[i + 9] = (sw | (T_CAPSULE << 16) | extra | (assist && (r0 < THIN || r1 < THIN) ? F_ASSIST : 0)) >>> 0;
    u[i + 10] = ow;
    f[i + 11] = rmax;
  }

  /** Filled circle. */
  circle(cx, cy, r, color) {
    if (r < THIN) return this.pixel(cx, cy, color);
    this._circle(cx, cy, r, pack(color, this._s[S_OCC]), this._s[S_SW], this._s[S_OW]);
    return this;
  }

  _circle(cx, cy, r, cw, sw, ow) {
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    f[i] = cx; f[i + 1] = cy; f[i + 2] = r; f[i + 3] = 0;
    f[i + 4] = 0; f[i + 5] = 0; f[i + 6] = 0; f[i + 7] = 0;
    u[i + 8] = cw;
    u[i + 9] = (sw | (T_CIRCLE << 16)) >>> 0;
    u[i + 10] = ow;
    f[i + 11] = r;
  }

  /** Filled ellipse with radii rx, ry rotated by rot (radians). */
  ellipse(cx, cy, rx, ry, rot, color) {
    if (rx < 0.5) rx = 0.5;
    if (ry < 0.5) ry = 0.5;
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    f[i] = cx; f[i + 1] = cy; f[i + 2] = rx; f[i + 3] = ry;
    f[i + 4] = rot ? Math.cos(rot) : 1; f[i + 5] = rot ? Math.sin(rot) : 0; f[i + 6] = 0; f[i + 7] = 0;
    u[i + 8] = pack(color, this._s[S_OCC]);
    u[i + 9] = (this._s[S_SW] | (T_ELLIPSE << 16)) >>> 0;
    u[i + 10] = this._s[S_OW];
    f[i + 11] = rx < ry ? rx : ry;
    return this;
  }

  /** Filled triangle (either winding). */
  tri(x0, y0, x1, y1, x2, y2, color) {
    const a2 = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (a2 === 0) return this;
    // (Math.sqrt, not Math.hypot: hypot is a runtime call that boxes its result — about 1 KB per frame in a busy scene)
    const ax = x1 - x0, ay = y1 - y0, bx = x2 - x1, by = y2 - y1, cx = x0 - x2, cy = y0 - y2;
    const per = Math.sqrt(ax * ax + ay * ay) + Math.sqrt(bx * bx + by * by) + Math.sqrt(cx * cx + cy * cy);
    // (tri / quad stay SMALL on purpose: a caller's optimised code inlines them together with _poly3 / _poly4, and
    //  only then do its float arguments travel unboxed — written out in full here they are too big to inline and
    //  every non-constant coordinate costs the caller 12 B)
    // (the inradius travels in SCR[1]: as an argument it is a heap number whenever _poly3 is not inlined — 16 B per call)
    const cw = pack(color, this._s[S_OCC]);
    SCR[1] = Math.abs(a2) / per;
    if (a2 > 0) this._poly3(x0, y0, x1, y1, x2, y2, cw, 7);
    else this._poly3(x0, y0, x2, y2, x1, y1, cw, 7);
    return this;
  }

  /** Filled convex quad, vertices in order (either winding). */
  quad(x0, y0, x1, y1, x2, y2, x3, y3, color) {
    const a2 = (x0 * y1 - x1 * y0) + (x1 * y2 - x2 * y1) + (x2 * y3 - x3 * y2) + (x3 * y0 - x0 * y3);
    if (a2 === 0) return this;
    const ax = x1 - x0, ay = y1 - y0, bx = x2 - x1, by = y2 - y1, cx = x3 - x2, cy = y3 - y2, dx = x0 - x3, dy = y0 - y3;
    const per = Math.sqrt(ax * ax + ay * ay) + Math.sqrt(bx * bx + by * by) + Math.sqrt(cx * cx + cy * cy) + Math.sqrt(dx * dx + dy * dy);
    const cw = pack(color, this._s[S_OCC]);
    SCR[1] = Math.abs(a2) / per;
    if (a2 > 0) this._poly4(x0, y0, x1, y1, x2, y2, x3, y3, cw, 15);
    else this._poly4(x0, y0, x3, y3, x2, y2, x1, y1, cw, 15);
    return this;
  }

  /** @param {number} mask bit i set = edge i (v[i]→v[i+1]) is a silhouette edge; the inradius is read from SCR[1] */
  _poly3(x0, y0, x1, y1, x2, y2, cw, mask) {
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    f[i] = x0; f[i + 1] = y0; f[i + 2] = x1; f[i + 3] = y1;
    f[i + 4] = x2; f[i + 5] = y2; f[i + 6] = x2; f[i + 7] = y2;
    u[i + 8] = cw;
    u[i + 9] = (this._s[S_SW] | (T_TRI << 16) | (mask << 24)) >>> 0;
    u[i + 10] = this._s[S_OW];
    f[i + 11] = SCR[1];
  }

  _poly4(x0, y0, x1, y1, x2, y2, x3, y3, cw, mask) {
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    f[i] = x0; f[i + 1] = y0; f[i + 2] = x1; f[i + 3] = y1;
    f[i + 4] = x2; f[i + 5] = y2; f[i + 6] = x3; f[i + 7] = y3;
    u[i + 8] = cw;
    u[i + 9] = (this._s[S_SW] | (T_QUAD << 16) | (mask << 24)) >>> 0;
    u[i + 10] = this._s[S_OW];
    f[i + 11] = SCR[1];
  }

  /**
   * Copy a point list into the scratch buffer as flat x,y pairs.
   * Accepts [[x,y],...], [{x,y},...] or a flat [x0,y0,x1,y1,...] array / typed array.
   * @param {any} points @returns {number} number of points
   */
  _load(points) {
    const len = points.length;
    if (len === 0) return 0;
    // A flat list — typed array or plain — is copied with TypedArray.set: no number passes through JS. (A loop
    // `s[i] = points[i]` sees Float32Arrays, Float64Arrays and several kinds of plain array at ONE load site, and
    // such a site boxes every float it reads: 24 B per point.)
    if (ArrayBuffer.isView(points)) {
      if (this._scratch.length < len) this._scratch = new Float32Array(len * 2);
      this._scratch.set(/** @type {any} */ (points));
      return len >> 1;
    }
    const first = points[0];
    if (typeof first === 'number') {
      if (this._scratch.length < len) this._scratch = new Float32Array(len * 2);
      this._scratch.set(points);
      return len >> 1;
    }
    const n = len;
    if (this._scratch.length < n * 2) this._scratch = new Float32Array(n * 4);
    const s = this._scratch;
    if (first.length !== undefined) for (let i = 0; i < n; i++) { const p = points[i]; s[i * 2] = p[0]; s[i * 2 + 1] = p[1]; }
    else for (let i = 0; i < n; i++) { const p = points[i]; s[i * 2] = p.x; s[i * 2 + 1] = p.y; }
    return n;
  }

  /**
   * Filled CONVEX polygon (either winding). Drawn as a fan of quads; fan-internal edges are
   * flagged so outlines and bevels follow the true silhouette only.
   * @param {Array<[number, number]>|Array<{x:number,y:number}>|ArrayLike<number>} points
   */
  poly(points, color) {
    const n = this._load(points);
    if (n < 3) return this;
    const s = this._scratch;
    let a2 = 0, per = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      a2 += s[j * 2] * s[i * 2 + 1] - s[i * 2] * s[j * 2 + 1];
      const ex = s[i * 2] - s[j * 2], ey = s[i * 2 + 1] - s[j * 2 + 1];
      per += Math.sqrt(ex * ex + ey * ey);
    }
    if (a2 === 0) return this;
    const cw = pack(color, this._s[S_OCC]), inr = Math.abs(a2) / per;
    if (a2 < 0) {
      // reverse in place → positive winding
      for (let i = 0, j = n - 1; i < j; i++, j--) {
        let t = s[i * 2]; s[i * 2] = s[j * 2]; s[j * 2] = t;
        t = s[i * 2 + 1]; s[i * 2 + 1] = s[j * 2 + 1]; s[j * 2 + 1] = t;
      }
    }
    // (the records are written here, not by a helper: floats handed to a function that is not inlined are boxed)
    const sw = this._s[S_SW], ow = this._s[S_OW];
    let k = 1;
    while (k + 2 < n) {
      // quad v0, vk, vk+1, vk+2: edges 1,2 are silhouette; edge 0 only for the first piece,
      // edge 3 only when the quad closes the polygon
      const mask = 6 | (k === 1 ? 1 : 0) | (k + 2 === n - 1 ? 8 : 0);
      const o = k * 2;
      const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
      f[i] = s[0]; f[i + 1] = s[1]; f[i + 2] = s[o]; f[i + 3] = s[o + 1];
      f[i + 4] = s[o + 2]; f[i + 5] = s[o + 3]; f[i + 6] = s[o + 4]; f[i + 7] = s[o + 5];
      u[i + 8] = cw;
      u[i + 9] = (sw | (T_QUAD << 16) | (mask << 24)) >>> 0;
      u[i + 10] = ow;
      f[i + 11] = inr;
      k += 2;
    }
    if (k + 1 < n) {
      const o = k * 2;
      const i = this._next(), f = this._f, u = this._u;
      f[i] = s[0]; f[i + 1] = s[1]; f[i + 2] = s[o]; f[i + 3] = s[o + 1];
      f[i + 4] = s[o + 2]; f[i + 5] = s[o + 3]; f[i + 6] = s[o + 2]; f[i + 7] = s[o + 3];
      u[i + 8] = cw;
      u[i + 9] = (sw | (T_TRI << 16) | ((6 | (k === 1 ? 1 : 0)) << 24)) >>> 0;
      u[i + 10] = ow;
      f[i + 11] = inr;
    }
    return this;
  }

  /**
   * Polyline with per-point width, drawn as a chain of tapered capsules (round joints): tails,
   * vines, cables, cloak hems. Parts thinner than 1.5 px become Bresenham-thin lines.
   * With an outline style the strip is drawn twice (outline-coloured silhouette, then the fill
   * shrunk by 1 px), so the outline follows the union of the chain instead of every link.
   * @param {Array<[number, number]>|Array<{x:number,y:number}>|ArrayLike<number>} points
   * @param {number|ArrayLike<number>|((t: number) => number)} widths  px: one value, one per point, or f(t) with t in 0..1
   * @param {number} color
   */
  strip(points, widths, color) {
    const n = this._load(points);
    if (n < 2) return this;
    // The points are de-interleaved and the widths put in typed arrays, then drawn by polyline(): no float crosses
    // a call per segment. A width FUNCTION is still called once per point (its float result is the caller's).
    if (this._sx.length < n) { this._sx = new Float32Array(n * 2); this._sy = new Float32Array(n * 2); }
    const s = this._scratch, sx = this._sx, sy = this._sy;
    for (let i = 0; i < n; i++) { sx[i] = s[i * 2]; sy[i] = s[i * 2 + 1]; }
    if (typeof widths === 'number') return this.polyline(sx, sy, n, widths, color);
    const wl = typeof widths === 'function' ? n : /** @type {any} */ (widths).length;
    if (this._sw.length < (wl > n ? wl : n)) this._sw = new Float64Array((wl > n ? wl : n) * 2);
    const sw = this._sw;
    if (typeof widths === 'function') { const inv = 1 / (n - 1); sw[0] = widths(0); for (let i = 1; i < n; i++) sw[i] = widths(i * inv); }
    else sw.set(/** @type {any} */ (widths));
    return this.polyline(sx, sy, n, sw, color);
  }

  /**
   * Polyline through n points held in two typed arrays (no per-point boxing): a chain of
   * capsules with round joints, exactly like strip(). Segments thinner than 1.5 px become
   * Bresenham-thin chain lines. Honours the sticky style including the outline.
   * @param {ArrayLike<number>} xs @param {ArrayLike<number>} ys
   * @param {number} n number of points (>= 2)
   * @param {number|ArrayLike<number>} width px: one value, or one per point
   * @param {number} color 0xRRGGBB
   * @param {number} [start] index of the first point (default 0)
   */
  polyline(xs, ys, n, width, color, start = 0) {
    if (n < 2) return this;
    // plain arrays are copied into typed scratch first (see the constructor): the chain reads typed arrays only
    if (!ArrayBuffer.isView(xs) || !ArrayBuffer.isView(ys)) {
      const need = /** @type {any} */ (xs).length > /** @type {any} */ (ys).length ? /** @type {any} */ (xs).length : /** @type {any} */ (ys).length;
      if (this._sx.length < need) { this._sx = new Float32Array(need * 2); this._sy = new Float32Array(need * 2); }
      this._sx.set(/** @type {any} */ (xs)); this._sy.set(/** @type {any} */ (ys));
      xs = this._sx; ys = this._sy;
    }
    if (typeof width !== 'number' && !ArrayBuffer.isView(width)) {
      const wl = /** @type {any} */ (width).length;
      if (this._sw.length < wl) this._sw = new Float64Array(wl * 2);
      this._sw.set(/** @type {any} */ (width));
      width = this._sw;
    }
    const cw = pack(color, this._s[S_OCC]);
    const sw = (this._s[S_SW] & ~F_OUTLINE) >>> 0;
    const chain = n > 2 ? F_CHAIN : 0;
    // one width for all points, or a typed array of widths; the single width travels in SCR (a double argument
    // would be boxed at the call)
    const ws = typeof width === 'number' ? null : width;
    SCR[0] = typeof width === 'number' ? width : 0;
    if (this._s[S_OUTLINE] >= 0) {
      this._chainXY(xs, ys, n, start, ws, pack(this._s[S_OUTLINE], this._s[S_OCC]), (sw & ~0xff00) >>> 0, chain, 0, true);
      this._chainXY(xs, ys, n, start, ws, cw, sw, chain, 1, false);
    } else {
      this._chainXY(xs, ys, n, start, ws, cw, sw, chain, 0, true);
    }
    return this;
  }

  // The record writes of _capsule / _thin / _circle are repeated inline here on purpose: a call
  // per segment would box its six float arguments (V8 passes doubles to a non-inlined function as
  // heap numbers), which is exactly the garbage this entry point exists to avoid.
  /** @param {ArrayLike<number>|null} ws per-point widths, or null: every point has the width in SCR[0] */
  _chainXY(xs, ys, n, start, ws, cw, sw, extra, shrink, assist) {
    const thinSw = ((sw | extra) & ~(F_OUTLINE | F_ASSIST)) >>> 0;
    // (Math.max keeps r0 / r1 float64 in the optimised code: `if (r < 0) r = 0` mixes a small integer into the
    // loop variable and the engine then boxes one number per segment)
    const rc = SCR[0] * 0.5 - shrink;
    let r0 = Math.max(0, ws !== null ? ws[start] * 0.5 - shrink : rc);
    for (let k = 0; k + 1 < n; k++) {
      const j = start + k;
      const r1 = Math.max(0, ws !== null ? ws[j + 1] * 0.5 - shrink : rc);
      let x0 = xs[j], y0 = ys[j], x1 = xs[j + 1], y1 = ys[j + 1];
      const rmax = r0 > r1 ? r0 : r1;
      const dx = x1 - x0, dy = y1 - y0, dr = r0 - r1;
      if (rmax < THIN) {
        if (assist) {
          let swapped = 0;
          if ((Math.abs(dx) >= Math.abs(dy)) ? dx < 0 : dy < 0) {
            let t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t;
            swapped = F_SWAPPED;
          }
          const i = this._next(), f = this._f, u = this._u;
          f[i] = x0; f[i + 1] = y0; f[i + 2] = x1; f[i + 3] = y1;
          f[i + 4] = 0; f[i + 5] = 0; f[i + 6] = 0; f[i + 7] = 0;
          u[i + 8] = cw;
          u[i + 9] = (thinSw | (T_LINE << 16) | swapped) >>> 0;
          u[i + 10] = this._s[S_MW];
          f[i + 11] = 0.5;
        }
      } else if (dx * dx + dy * dy <= dr * dr + 1e-6) {
        // one disc contains the other
        const i = this._next(), f = this._f, u = this._u;
        f[i] = r0 >= r1 ? x0 : x1; f[i + 1] = r0 >= r1 ? y0 : y1; f[i + 2] = rmax; f[i + 3] = 0;
        f[i + 4] = 0; f[i + 5] = 0; f[i + 6] = 0; f[i + 7] = 0;
        u[i + 8] = cw;
        u[i + 9] = (sw | (T_CIRCLE << 16)) >>> 0;
        u[i + 10] = this._s[S_MW];
        f[i + 11] = rmax;
      } else {
        const i = this._next(), f = this._f, u = this._u;
        f[i] = x0; f[i + 1] = y0; f[i + 2] = x1; f[i + 3] = y1;
        f[i + 4] = r0; f[i + 5] = r1; f[i + 6] = 0; f[i + 7] = 0;
        u[i + 8] = cw;
        u[i + 9] = (sw | (T_CAPSULE << 16) | extra | (assist && (r0 < THIN || r1 < THIN) ? F_ASSIST : 0)) >>> 0;
        u[i + 10] = this._s[S_MW];
        f[i + 11] = rmax;
      }
      r0 = r1;
    }
  }

  /**
   * n independent segments read from a typed array, LINE_STRIDE (6) floats each:
   * x0, y0, x1, y1, width (px), colour (0xRRGGBB as a float — exact up to 2^24). width < 1.5 →
   * Bresenham-thin line, wider → capsule (round caps; honours the outline style). Pass `color`
   * to use one colour for all of them (the colour slot of each record is then ignored).
   * @param {Float32Array|Float64Array} buf @param {number} n number of segments
   * @param {number} [color] @param {number} [start] index of the first RECORD (default 0)
   */
  lines(buf, n, color = -1, start = 0) {
    if (!ArrayBuffer.isView(buf)) {                    // a plain array: copied into typed scratch first (see the constructor)
      const bl = /** @type {any} */ (buf).length;
      if (this._lb.length < bl) this._lb = new Float64Array(bl * 2);
      this._lb.set(/** @type {any} */ (buf));
      buf = this._lb;
    }
    const occ = this._s[S_OCC], sw = this._s[S_SW], ow = this._s[S_OW];
    const thinSw = (sw & ~(F_OUTLINE | F_ASSIST)) >>> 0;
    // the colour is made an INTEGER in each arm: `color >= 0 ? color : buf[o + 5]` is "the argument or a float", a
    // tagged value — free while the record's colour is a whole number, 16 B per segment when it is not (a record that
    // carries NaN). NaN and fractions truncate as `>>` would.
    const one = color >= 0, cw1 = one ? pack(color | 0, occ) : 0;
    for (let k = 0; k < n; k++) {
      const o = (start + k) * LINE_STRIDE;
      let x0 = buf[o], y0 = buf[o + 1], x1 = buf[o + 2], y1 = buf[o + 3];
      const r = buf[o + 4] * 0.5;
      const cw = one ? cw1 : pack(buf[o + 5] | 0, occ);
      const dx = x1 - x0, dy = y1 - y0;
      if (r < THIN) {
        let swapped = 0;
        if ((Math.abs(dx) >= Math.abs(dy)) ? dx < 0 : dy < 0) {
          let t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t;
          swapped = F_SWAPPED;
        }
        const i = this._next(), f = this._f, u = this._u;
        f[i] = x0; f[i + 1] = y0; f[i + 2] = x1; f[i + 3] = y1;
        f[i + 4] = 0; f[i + 5] = 0; f[i + 6] = 0; f[i + 7] = 0;
        u[i + 8] = cw;
        u[i + 9] = (thinSw | (T_LINE << 16) | swapped) >>> 0;
        u[i + 10] = this._s[S_MW];
        f[i + 11] = 0.5;
      } else if (dx * dx + dy * dy <= 1e-6) {
        const i = this._next(), f = this._f, u = this._u;
        f[i] = x0; f[i + 1] = y0; f[i + 2] = r; f[i + 3] = 0;
        f[i + 4] = 0; f[i + 5] = 0; f[i + 6] = 0; f[i + 7] = 0;
        u[i + 8] = cw;
        u[i + 9] = (sw | (T_CIRCLE << 16)) >>> 0;
        u[i + 10] = ow;
        f[i + 11] = r;
      } else {
        const i = this._next(), f = this._f, u = this._u;
        f[i] = x0; f[i + 1] = y0; f[i + 2] = x1; f[i + 3] = y1;
        f[i + 4] = r; f[i + 5] = r; f[i + 6] = 0; f[i + 7] = 0;
        u[i + 8] = cw;
        u[i + 9] = (sw | (T_CAPSULE << 16)) >>> 0;
        u[i + 10] = ow;
        f[i + 11] = r;
      }
    }
    return this;
  }

  // ---- GL ---------------------------------------------------------------------------------

  /**
   * (Re)create GPU resources. Called by the renderer at creation and after a context restore.
   * @param {WebGL2RenderingContext} gl
   */
  init(gl) {
    this._gl = gl;
    this._prog = createProgram(gl, BATCH_VS, BATCH_FS, 'batch');
    this._vao = gl.createVertexArray();
    this._vbo = gl.createBuffer();
    gl.bindVertexArray(this._vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    const attr = (loc, size, type, norm, off, int = false) => {
      gl.enableVertexAttribArray(loc);
      if (int) gl.vertexAttribIPointer(loc, size, type, STRIDE, off);
      else gl.vertexAttribPointer(loc, size, type, norm, STRIDE, off);
      gl.vertexAttribDivisor(loc, 1);
    };
    attr(0, 4, gl.FLOAT, false, 0);
    attr(1, 4, gl.FLOAT, false, 16);
    attr(2, 4, gl.UNSIGNED_BYTE, true, 32);
    attr(3, 4, gl.UNSIGNED_BYTE, false, 36, true);
    attr(4, 4, gl.UNSIGNED_BYTE, true, 40);
    attr(5, 1, gl.FLOAT, false, 44);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /**
   * Upload and draw everything queued, in one instanced draw call, into the currently bound
   * G-buffer (caller sets depth test LEQUAL, depth write on, blend off). Does not clear the queue.
   * @param {number} originX world px of buffer coordinate 0 (integer camera − pad)
   * @param {number} originY
   * @param {number} bufW @param {number} bufH
   * @returns {number} instances drawn
   */
  flush(originX, originY, bufW, bufH) {
    const gl = this._gl, n = this.count;
    this.lastCount = n;
    if (!gl || !this._prog || n === 0) return 0;
    gl.bindVertexArray(this._vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    // orphan + refill: no sync with last frame's draw, no garbage (WebGL2 length overload)
    gl.bufferData(gl.ARRAY_BUFFER, this._cap * STRIDE, gl.STREAM_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._u, 0, n * WORDS);
    gl.useProgram(this._prog.program);
    gl.uniform2f(this._prog.loc.u_origin, originX, originY);
    gl.uniform2f(this._prog.loc.u_bufSize, bufW, bufH);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
    this._uploaded = n;
    return n;
  }

  /**
   * Draw what the last flush() uploaded once more, with another origin / target size (the
   * guard-band light scene). No upload. Same GL state requirements as flush().
   * @returns {number} instances drawn
   */
  redraw(originX, originY, bufW, bufH) {
    const gl = this._gl, n = this._uploaded < this.count ? this._uploaded : this.count;
    if (!gl || !this._prog || n === 0) return 0;
    gl.bindVertexArray(this._vao);
    gl.useProgram(this._prog.program);
    gl.uniform2f(this._prog.loc.u_origin, originX, originY);
    gl.uniform2f(this._prog.loc.u_bufSize, bufW, bufH);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
    return n;
  }

  dispose() {
    const gl = this._gl;
    if (!gl) return;
    if (this._prog) gl.deleteProgram(this._prog.program);
    if (this._vao) gl.deleteVertexArray(this._vao);
    if (this._vbo) gl.deleteBuffer(this._vbo);
    this._prog = null; this._vao = null; this._vbo = null; this._gl = null;
  }
}
