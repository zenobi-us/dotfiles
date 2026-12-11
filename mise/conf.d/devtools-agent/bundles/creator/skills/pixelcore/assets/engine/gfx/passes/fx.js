// @ts-check
// FX pass — `r.fx`: blended world-space primitives drawn into hdr after the
// composite, before bloom and the palette snap: glows, particles, trails, water tints, weather.
//
//   fx.style({ blend: 'alpha'|'add'|'mix', lit: false, gain: 1, z: 0, on: null, absorb: 1 })   sticky, reset every
//                                                           frame ('mix': below)
//     z       > 0: hidden behind any G-buffer px nearer than z (0 = always on top)
//     on      [z0, z1]: drawn ONLY on px whose G-buffer depth lies in z0..z1 (null = anywhere). A ground shadow, a
//             splash, a scorch or caustics that must stay on one surface band and never spill onto the background
//             above it: on: [Z.FRONT - 0.05, Z.WALL + 0.02] = the play band. Empty px (no layer) never match.
//     absorb  0..1 (blend 'alpha'): the share of what is behind that the colour REPLACES. 1 = an opaque paint (default);
//             < 1 = light-scattering air (steam, spray, dust in a beam): it adds its colour but dims the scene only by
//             alpha · absorb, so with lit: true it glows where the light is and stays clear where it is not, instead
//             of laying a grey film over dark areas. Palette: veilTones(behind, color, amounts, 'scatter', absorb).
//   fx.glow(x, y, radius, color, alpha = 1, falloff = 2)   soft disc, alpha·(1 - d/r)^falloff
//   fx.rect(x, y, w, h, color, alpha = 1)                   crisp
//   fx.line(x0, y0, x1, y1, width, color, alpha = 1)        width < 1.5 → Bresenham-thin
//   fx.circle(x, y, r, color, alpha = 1)                    crisp disc
//   fx.point(x, y, size, color, alpha = 1)                  pixel-snapped size×size square
//   fx.pixel(x, y, color, alpha = 1)
//   fx.points(buf, n)                                       n records of 6 floats from a typed array (particles)
//   fx.tri(ax, ay, bx, by, cx, cy, color, alpha = 1)         crisp filled triangle (pixel-centre rule)
//   fx.quad(x0, y0, x1, y1, x2, y2, x3, y3, color, alpha = 1) crisp convex quad (corners in order)
//   fx.poly(pts, color, alpha = 1, n = pts.length / 2)      crisp convex polygon from flat [x0, y0, x1, y1, …]
//                                                           (any polygon that is star-shaped around its first point)
//   fx.band(x0, y0, x1, y1, w0, w1, color, alpha = 1)       tapered band: width w0 at (x0, y0) → w1 at (x1, y1), both
//                                                           ends cut square to the axis (beams, rays, blades, wakes)
//   fx.ring(x, y, r, width, color, alpha = 1, squash = 1)   crisp ring (ellipse when squash = ry / rx ≠ 1)
//   fx.star(x, y, r, color, alpha = 1, core = 1)            a 4-point GLINT: arms r px long and `core` px (1–2) wide in
//                                                           two flat levels (inner half alpha, outer half alpha / 2)
//                                                           round a core square (a pickup's sparkle, a lens glint)
//   fx.ellipse(x, y, rx, ry, color, alpha = 1)              crisp filled ellipse
//   fx.veil(x, y, rx, ry, color, alpha = 1, ox = 0, oy = 0)  SOFT VOLUME (mist, steam, smoke, dust, a light curtain):
//   fx.veilRect(x, y, w, h, color, alpha = 1, ox = 0, oy = 0)  density = shape falloff × 3-octave noise in LAYER px,
//                                                           resolved to `levels` flat steps (alpha = level / levels ×
//                                                           alpha) joined by an ordered dither in layer px; ox / oy
//                                                           shift the noise (drift). Knobs: fx.veilStyle({...}) below.
//   fx.plume(x0, y0, x1, y1, r0, r1, color, alpha = 1, bend = 0, fade = 0, ox = 0, oy = 0)  the same volume along a
//                                                           bent, tapered axis: smoke columns, jets, spray, ribbons
//   fx.streak(x, y, len, halfW, color, alpha = 1, seed = 0, phase = 0)  a broken vertical streak hanging from (x, y):
//                                                           a light's or a silhouette's reflection on wet ground or
//                                                           water. Rows narrow and break up toward the tip; a new
//                                                           whole `phase` re-rolls the breaks (shimmer). fx.streakStyle.
// Triangles that share an edge never cover a pixel twice (the GPU's fill rule), so a fan or a strip of them with
// additive blend has no seams.
//
//   fx.veilStyle({ levels: 3, cell: 24 | [cx, cy], grain: 0.6, edge: 0.5, dither: 0.25, shade: 0, light: [-1, -1],
//                  parallax: 1, wrap: 0, seed: 0, core: 0, turn: 0 })   sticky, reset every frame
//     levels   flat density steps (2–4 read as pixel art; 1 = a hard silhouette)
//     cell     noise cell px [x, y]: round puffs [20, 20]; stretched sheets / streamers [48, 10]; curtains [3, 40]
//     grain    0 = the shape alone, 1 = noise carves holes and a broken rim
//     edge     share of the radius that fades (0.2 = a hard bank, 1 = a soft ball); veilRect: share of the SMALLER
//              half size, the same rim on all four sides
//     dither   width of the seam between two levels, in levels (0 = hard steps, 0.25 = a narrow dithered seam; wider
//              reads as a checker over a slow gradient)
//     shade    lit side: the edge that faces `light` gets × (1 + shade), the far edge × (1 − shade) (0.25–0.5)
//     light    direction TOWARD the light (world: +y down)
//     parallax the layer the noise and the dither are anchored to (the veil's own layer: 1 on the play plane, the
//              layer's parallax behind it; draw it at liveFromLayer() of the layer point, world/camera.js)
//     wrap     > 0: the noise repeats every `wrap` cells in x, so a drift ox of wrap · cell[0] px is seamless (loops)
//     seed     another noise pattern
//     core     0..1: a SOLID body. Inside the rim (past `edge`) the density never drops below `core`, the border of
//              that body wobbling with the noise; the rim stays carved. core 1 + alpha 1 = the densest part hides what
//              is behind it completely (a dust wall in front of clouds, a smoke mass over a sign), with any blend.
//     turn     radians the noise cells are turned by (0 = cells along x / y). 'axis' on a plume: the cell's y follows
//              the plume's axis, so a tall, narrow cell ([3–5, 30–50]) makes streaks ALONG a slanted beam or jet.
//              wrap stays seamless only with turn 0.
//   fx.streakStyle({ gap: 0.6, jitter: 1, taper: 0.6, row: 1, dir: 'down' })   sticky, reset every frame; dir 'down' | 'up' | 'left' | 'right'
//     gap 0..1 share of rows missing at the tip · jitter px of sideways wobble · taper 0..1 narrowing at the tip ·
//     row px per row (1 = fine ripples, 2 = coarse)
//   fx.style({ air: true })  marks what follows as AIR (weather, drifting volumes, motes): it is dropped while
//     fx.skipAir is true, so a rigid-background check can switch the moving air off and keep every glow.
//
// READING THE FRAME. Two things read the frame as it is before this pass (a copy, made once per frame and only when
// one of them is queued): they bend or blend the SCENE, not other fx of the same frame (two of them that overlap do
// not stack: the later one wins).
//   fx.style({ blend: 'mix' })   a HUE-SAFE alpha (paint/air.js mixAir): lightness mixes by alpha; a veil far in hue
//     from what it covers (ochre haze over a blue sky, a cyan beam over violet) keeps its own hue instead of passing
//     through a grey-violet (what linear 'alpha' does midway); close hues mix as usual. Its palette tones:
//     veilTones(behind, color, amounts, 'mix'). Writes opaque px.
//   fx.shimmer(x, y, w, h, amp = 1, phase = 0)   MOVING AIR: rows of the frame inside the rect shifted sideways by
//     whole px (heat over hot ground or a flame, the air over water, a wobbly pane, a mirage band). Rows are anchored
//     to the layer of `parallax` and the shift fades to 0 at the rect's rim; `phase` (a number: time × speed, or
//     k · t / T in a loop, whole k) moves it, period 1. Whole-px shifts keep every colour a palette colour. Always AIR
//     (dropped by skipAir). With z > 0 only px farther than z move, and nothing nearer is pulled into them.
//     Knobs: fx.shimmerStyle({ row: 1, cell: 32, edge: 0.3, parallax: 1, seed: 0 }) — row px per moving row, cell px
//     along x after which the shift changes (0 = whole rows), edge = share of the smaller half size that fades.
//   fx.mirror(x, y, w, h, srcY, tint = 0xffffff, alpha = 1, phase = 0)   A REFLECTION of what is drawn this frame:
//     inside the rect, a px d rows under the waterline `srcY` shows the frame row srcY − 1 − floor(d · stretch) —
//     actors, a bobbing raft, lamps and their glow, the layers behind — as the composite left it. Rows (`row` px)
//     shift sideways by up to `jitter` px and a share of them drops out (growing to `gap` at the bottom), so it breaks
//     like a rippled surface; a new whole `phase` re-rolls the rows (step it a few times a second). The copy is
//     multiplied by `tint` × gain (0xffffff = as is; a darker water colour = a darker, tinted reflection) and blended
//     by alpha. `src: [z0, z1]` copies only px whose depth lies in that band (the play band: the things that stand on
//     THIS waterline; far layers keep their own baked reflections), and style on / z limit where it lands (the water
//     px). Knobs: fx.mirrorStyle({ row: 1, jitter: 1, gap: 0.35, stretch: 1, src: null, seed: 0 }).
//     The mirror LINE: `axis: 'y'` (default) = the row srcY, the rect under it (a floor, a liquid) or over it (a
//     polished ceiling); `axis: 'x'` = the COLUMN srcY, the rect right or left of it (a pane, a polished wall, a
//     mirror). `dx` = whole px the copy is shifted along the line (what a displacement field answers for these rows:
//     gfx/reflect.js createReflection), `fade` = share of the alpha lost at the far edge, `smear` = px the copy is
//     held over along the line at the far edge (a rough surface).
//   fx.style({ onMat: true })   what follows lands ONLY on px whose material reflects (gfx/material.js: reflect > 0),
//     its alpha × that reflect. A reflection, a sheen, a caustic that belongs to the reflective px of any surface on
//     any plane, with no rect or depth band to keep in step with the art.
//   (not reading the frame)
//   fx.caustic(x, y, w, h, color, alpha = 1, phase = 0)   the bright NET light throws through a moving surface: thin
//     borders of a cellular field whose points circle (period 1 in phase), brighter knots where borders meet, broken
//     in places; it thins out by `fade` (top → bottom) and at the rim as SPARSER lines (whole stretches drop out),
//     never as dimmer ones, so it stays two flat levels (lines = alpha · 0.55, knots = alpha). Light: use blend 'add'.
//     Layer-anchored (parallax): it stays rigid when the camera moves.
//     Knobs: fx.causticStyle({ cell: 22 | [cx, cy], width: 1, grain: 0.3, edge: 0.25, fade: [1, 1], parallax: 1,
//     seed: 0 }) — cell px of the net ([cx, cy] squashed for a floor seen at a slant), width of a line in px (1–2),
//     grain = share broken, edge = rim fade share, fade = density at the top / bottom of the rect.
//
// Colours are 0xRRGGBB (sRGB) converted to linear and multiplied by `gain` (gain > 1 = HDR, feeds
// bloom). `lit: true` multiplies by the scene light at that pixel (ambient.near + sun·sunVis +
// GI fluence, both dimmed by the darkness map like the play plane), so dust and smoke darken in shadow and pick up
// the colour of the light. `z` > 0 hides the primitive behind any G-buffer pixel nearer than z (0 = always on top);
// `on` keeps it to px of one depth band.
// Draw order is submission order; one draw call per frame; no per-frame allocations.

import { createProgram, createTarget, createTexture } from '../gl.js';
import { zToByte } from '../depth.js';
import { FX_VS, FX_FS, FX_GLOW, FX_RECT, FX_LINE, FX_DISC, FX_TRI, FX_RING, FX_VEIL, FX_VEIL_RECT, FX_STREAK, FX_PLUME, FX_SHIMMER, FX_CAUSTIC, FX_MIRROR } from '../shaders/fx.glsl.js';

/** floats per record of FxBatch.points(buf, n): x, y, size, colour (0xRRGGBB), alpha, kind (0 point, 1 circle) */
export const FX_POINT_STRIDE = 6;
// record: g0 (4 f32) · g1 (4 f32) · colour (u32) · flags (u32) · g2 (4 f32) · g3 (4 f32) · g4 (4 f32) ·
//         g5 (4 f32: receiver band packed as zNear·256 + zFar bytes (0 = off), veil core, 1 − absorb, noise turn)
const WORDS = 26;
/** 32-bit words per queued record (for code that reads the record buffer) */
export const FX_RECORD_WORDS = WORDS;
const STRIDE = WORDS * 4;

const packColor = (c, a) => {
  const ab = a <= 0 ? 0 : a >= 1 ? 255 : (a * 255 + 0.5) | 0;
  return (((c >> 16) & 255) | (c & 0xff00) | ((c & 255) << 16) | (ab << 24)) >>> 0;
};

export class FxBatch {
  /** @param {number} [capacity] */
  constructor(capacity = 2048) {
    this._cap = capacity;
    this._buf = new ArrayBuffer(capacity * STRIDE);
    this._f = new Float32Array(this._buf);
    this._u = new Uint32Array(this._buf);
    this.count = 0;
    this.lastCount = 0;
    this._gain = 1; this._flags = 0; this._air = false;
    /** receiver band packed zNear·256 + zFar (bytes); 0 = off */ this._on = 0;
    /** 1 − absorb */ this._clear = 0;
    /** true: primitives drawn under style({ air: true }) are dropped (rigid checks, A/B of the air) */
    this.skipAir = false;
    this._vs = new Float32Array(13);     // veil style: cellX, cellY, levels, grain, edge, parallax, shade, dither, angle, wrap, seed, core, turn (NaN = 'axis')
    this._ss = new Float32Array(5);      // streak style: gap, jitter, taper, row, dir (0 down, 1 right, 2 up, 3 left)
    this._hs = new Float32Array(5);      // shimmer style: row, cell, edge, parallax, seed
    this._cs = new Float32Array(10);     // caustic style: cellX, cellY, width, grain, edge, fadeTop, fadeBottom, parallax, seed, -
    this._ms = new Float32Array(12);     // mirror style: row, jitter, gap, stretch, src zNear byte, src zFar byte, seed, axis, dx, fade, smear, depth
    /** true when a queued record reads the frame (blend 'mix', shimmer, mirror): flush() copies the frame first */
    this._readsScene = false;
    /** @type {import('../gl.js').Target|null} */ this._sceneCopy = null;
    /** @type {WebGLTexture|null} */ this._dummy = null;
    this._resetVeil();
    /** @type {WebGL2RenderingContext|null} */ this._gl = null;
    this._prog = null; this._vao = null; this._vbo = null;
    this._bufW = 0; this._bufH = 0;
  }

  resetStyle() { this._gain = 1; this._flags = 0; this._air = false; this._on = 0; this._clear = 0; this._resetVeil(); return this; }

  _resetVeil() {
    const v = this._vs;
    v[0] = 24; v[1] = 24; v[2] = 3; v[3] = 0.6; v[4] = 0.5; v[5] = 1; v[6] = 0; v[7] = 0.25;
    v[8] = Math.atan2(-1, -1); v[9] = 0; v[10] = 0; v[11] = 0; v[12] = 0;
    const s = this._ss;
    s[0] = 0.6; s[1] = 1; s[2] = 0.6; s[3] = 1; s[4] = 0;
    const h = this._hs;
    h[0] = 1; h[1] = 32; h[2] = 0.3; h[3] = 1; h[4] = 0;
    const c = this._cs;
    c[0] = 22; c[1] = 22; c[2] = 1; c[3] = 0.3; c[4] = 0.25; c[5] = 1; c[6] = 1; c[7] = 1; c[8] = 0; c[9] = 0;
    const m = this._ms;
    m[0] = 1; m[1] = 1; m[2] = 0.35; m[3] = 1; m[4] = 0; m[5] = 0; m[6] = 0; m[7] = 0; m[8] = 0; m[9] = 0; m[10] = 0; m[11] = 0;
  }

  /**
   * Sticky knobs of mirror(); omitted fields keep their value; reset every frame.
   * @param {{ row?: number, jitter?: number, gap?: number, stretch?: number, src?: ArrayLike<number> | null, seed?: number,
   *           axis?: 'x' | 'y', dx?: number, fade?: number, smear?: number, depth?: number }} s
   *   row px per row (1) · jitter px (1) · gap 0..1 share of rows dropped at the bottom (0.35) · stretch source rows per
   *   reflected row (1; > 1 COMPRESSES the image toward the line: more of the scene in fewer rows. Each record mirrors
   *   about its own `line`, so a line moved by 1 px slides the image by 1 + stretch rows: createReflection lifts a
   *   line with that taken out; a caller that moves the line itself keeps stretch at 1 or the line still) · src [z0, z1] depth band of the px it copies (null: any) · seed ·
   *   axis 'y' (the line is a row; default) or 'x' (a column) · dx whole px shift along the line (0) · fade 0..1 share
   *   of the alpha lost at the far edge (0) · smear px held along the line at the far edge (0) · depth px across the
   *   line that count as the whole reflection (0 = the rect's own; set it when one surface is drawn as several rects)
   */
  mirrorStyle(s) {
    const m = this._ms;
    if (s.row !== undefined) m[0] = Math.max(1, Math.round(s.row));
    if (s.jitter !== undefined) m[1] = Math.max(0, s.jitter);
    if (s.gap !== undefined) m[2] = Math.max(0, Math.min(1, s.gap));
    if (s.stretch !== undefined) m[3] = Math.max(0.05, s.stretch);
    if (s.src !== undefined) {
      const o = s.src;
      if (o && o.length >= 2) { m[4] = Math.max(1, zToByte(Math.min(o[0], o[1]))); m[5] = Math.max(1, zToByte(Math.max(o[0], o[1]))); }
      else { m[4] = 0; m[5] = 0; }
    }
    if (s.seed !== undefined) m[6] = s.seed | 0;
    if (s.axis !== undefined) m[7] = s.axis === 'x' ? 1 : 0;
    if (s.dx !== undefined) m[8] = Math.round(s.dx);
    if (s.fade !== undefined) m[9] = Math.max(0, Math.min(1, s.fade));
    if (s.smear !== undefined) m[10] = Math.max(0, Math.round(s.smear));
    if (s.depth !== undefined) m[11] = Math.max(0, s.depth);
    return this;
  }

  /**
   * A broken reflection of the frame above the waterline `srcY` into the rect (world px; usually y = srcY): see the
   * header. Reads the frame before this pass. @param {number} x @param {number} y @param {number} w @param {number} h
   * @param {number} srcY world row of the waterline @param {number} [tint] 0xRRGGBB multiplier (0xffffff = as is)
   * @param {number} [alpha] @param {number} [phase] a whole number re-rolls the rows
   */
  mirror(x, y, w, h, srcY, tint = 0xffffff, alpha = 1, phase = 0) {
    if (!(w > 0) || !(h > 0) || !(alpha > 0)) return this;
    const m = this._ms, i = this._put(FX_MIRROR, x, y, x + w, y + h, srcY, tint, alpha, Math.floor(phase), m[6]);
    if (i < 0) return this;
    const f = this._f;
    f[i + 10] = m[0]; f[i + 11] = m[1]; f[i + 12] = m[2]; f[i + 13] = m[3]; f[i + 14] = m[4]; f[i + 15] = m[5];
    f[i + 16] = m[7]; f[i + 17] = m[8]; f[i + 18] = m[9]; f[i + 19] = m[10]; f[i + 20] = m[11];
    this._readsScene = true;
    return this;
  }

  /**
   * Sticky knobs of shimmer(); omitted fields keep their value; reset every frame.
   * @param {{ row?: number, cell?: number, edge?: number, parallax?: number, seed?: number }} s
   */
  shimmerStyle(s) {
    const h = this._hs;
    if (s.row !== undefined) h[0] = Math.max(1, Math.round(s.row));
    if (s.cell !== undefined) h[1] = Math.max(0, s.cell);
    if (s.edge !== undefined) h[2] = Math.max(0, s.edge);
    if (s.parallax !== undefined) h[3] = s.parallax;
    if (s.seed !== undefined) h[4] = s.seed | 0;
    return this;
  }

  /**
   * Sticky knobs of caustic(); omitted fields keep their value; reset every frame.
   * @param {{ cell?: number | ArrayLike<number>, width?: number, grain?: number, edge?: number, fade?: ArrayLike<number>,
   *           parallax?: number, seed?: number }} s
   */
  causticStyle(s) {
    const c = this._cs;
    if (s.cell !== undefined) {
      if (typeof s.cell === 'number') { c[0] = s.cell; c[1] = s.cell; } else { c[0] = s.cell[0]; c[1] = s.cell[1]; }
    }
    if (s.width !== undefined) c[2] = Math.max(0.5, s.width);
    if (s.grain !== undefined) c[3] = s.grain;
    if (s.edge !== undefined) c[4] = s.edge;
    if (s.fade !== undefined) { c[5] = s.fade[0]; c[6] = s.fade[1]; }
    if (s.parallax !== undefined) c[7] = s.parallax;
    if (s.seed !== undefined) c[8] = s.seed | 0;
    return this;
  }

  /**
   * MOVING AIR: shift rows of the frame inside the rect (world px) sideways by up to `amp` whole px (heat haze, air
   * over water, a mirage band). Always air. Knobs: shimmerStyle(). See the header.
   * @param {number} x @param {number} y @param {number} w @param {number} h @param {number} [amp] @param {number} [phase]
   */
  shimmer(x, y, w, h, amp = 1, phase = 0) {
    if (!(w > 0) || !(h > 0) || !(amp >= 0.5) || this.skipAir) return this;
    const i = this._put(FX_SHIMMER, x, y, x + w, y + h, amp, 0, 1, phase, this._hs[4]);
    if (i < 0) return this;
    const f = this._f, hs = this._hs;
    f[i + 10] = hs[0]; f[i + 11] = hs[1]; f[i + 12] = hs[2]; f[i + 13] = hs[3];
    this._readsScene = true;
    return this;
  }

  /**
   * The bright net light throws through a moving surface, in the rect (world px). Knobs: causticStyle(). See the
   * header. @param {number} x @param {number} y @param {number} w @param {number} h @param {number} color
   * @param {number} [alpha] @param {number} [phase] period 1
   */
  caustic(x, y, w, h, color, alpha = 1, phase = 0) {
    if (!(w > 0) || !(h > 0) || !(alpha > 0)) return this;
    const c = this._cs, i = this._put(FX_CAUSTIC, x, y, x + w, y + h, c[2], color, alpha, phase, c[8]);
    if (i < 0) return this;
    const f = this._f;
    f[i + 10] = c[0]; f[i + 11] = c[1]; f[i + 12] = c[3]; f[i + 13] = c[4];
    f[i + 14] = c[5]; f[i + 15] = c[6]; f[i + 16] = c[7];
    return this;
  }

  /**
   * Sticky knobs of veil() / veilRect(); omitted fields keep their value; reset every frame. Hoist the object (a
   * literal built every frame allocates).
   * @param {{ levels?: number, cell?: number | ArrayLike<number>, grain?: number, edge?: number, dither?: number,
   *           shade?: number, light?: ArrayLike<number>, parallax?: number, wrap?: number, seed?: number,
   *           core?: number, turn?: number | 'axis' }} s
   */
  veilStyle(s) {
    const v = this._vs;
    if (s.cell !== undefined) {
      if (typeof s.cell === 'number') { v[0] = s.cell; v[1] = s.cell; } else { v[0] = s.cell[0]; v[1] = s.cell[1]; }
    }
    if (s.levels !== undefined) v[2] = Math.max(1, Math.min(15, Math.round(s.levels)));
    if (s.grain !== undefined) v[3] = s.grain;
    if (s.edge !== undefined) v[4] = s.edge;
    if (s.parallax !== undefined) v[5] = s.parallax;
    if (s.shade !== undefined) v[6] = s.shade;
    if (s.dither !== undefined) v[7] = s.dither;
    if (s.light !== undefined) v[8] = Math.atan2(s.light[1], s.light[0]);
    if (s.wrap !== undefined) v[9] = Math.max(0, Math.round(s.wrap));
    if (s.seed !== undefined) v[10] = s.seed | 0;
    if (s.core !== undefined) v[11] = Math.max(0, Math.min(1, s.core));
    if (s.turn !== undefined) v[12] = s.turn === 'axis' ? NaN : +s.turn || 0;
    return this;
  }

  /**
   * Sticky knobs of streak(); omitted fields keep their value; reset every frame. dir: the way the streak runs from
   * its root: 'down' (default: under a floor line), 'up' (a ceiling), 'right' / 'left' (across a pane or a wall).
   * @param {{ gap?: number, jitter?: number, taper?: number, row?: number, dir?: 'down'|'up'|'left'|'right' }} s
   */
  streakStyle(s) {
    const v = this._ss;
    if (s.gap !== undefined) v[0] = s.gap;
    if (s.jitter !== undefined) v[1] = s.jitter;
    if (s.taper !== undefined) v[2] = s.taper;
    if (s.row !== undefined) v[3] = Math.max(1, Math.round(s.row));
    if (s.dir !== undefined) v[4] = s.dir === 'right' ? 1 : s.dir === 'up' ? 2 : s.dir === 'left' ? 3 : 0;
    return this;
  }

  /**
   * Sticky style; omitted fields keep their value. See the header for `on` and `absorb`.
   * @param {{ blend?: 'alpha'|'add'|'mix', lit?: boolean, gain?: number, z?: number, air?: boolean,
   *           on?: ArrayLike<number> | null, absorb?: number, onMat?: boolean }} s
   *   onMat: true = only on px whose material reflects (reflect > 0), alpha × reflect
   */
  style(s) {
    if (s.air !== undefined) this._air = !!s.air;
    if (s.on !== undefined) {
      const o = s.on;
      this._on = o && o.length >= 2 ? Math.max(1, zToByte(Math.min(o[0], o[1]))) * 256 + Math.max(1, zToByte(Math.max(o[0], o[1]))) : 0;
    }
    if (s.absorb !== undefined) this._clear = 1 - Math.max(0, Math.min(1, s.absorb));
    let f = this._flags;
    if (s.blend !== undefined) f = (f & ~0xff00) | (s.blend === 'add' ? 0x100 : s.blend === 'mix' ? 0x200 : 0);
    if (s.lit !== undefined) f = (f & ~0x10000) | (s.lit ? 0x10000 : 0);
    if (s.onMat !== undefined) f = (f & ~0x20000) | (s.onMat ? 0x20000 : 0);
    if (s.z !== undefined) f = (f & 0xffffff) | ((s.z > 0 ? zToByte(s.z) : 0) << 24);
    if (s.gain !== undefined) this._gain = s.gain;
    this._flags = f >>> 0;
    return this;
  }

  clear() { this.count = 0; this._readsScene = false; return this; }

  _next() {
    if (this.count === this._cap) {
      const cap = this._cap * 2, buf = new ArrayBuffer(cap * STRIDE);
      new Uint32Array(buf).set(this._u);
      this._buf = buf; this._f = new Float32Array(buf); this._u = new Uint32Array(buf); this._cap = cap;
    }
    return (this.count++) * WORDS;
  }

  _put(type, a, b, c, d, lineR, color, alpha, e = 0, g = 0) {
    if (this._air && this.skipAir) return -1;
    const i = this._next(), f = this._f, u = this._u;   // _next() may reallocate: read the views after it
    f[i] = a; f[i + 1] = b; f[i + 2] = c; f[i + 3] = d;
    f[i + 4] = lineR; f[i + 5] = this._gain; f[i + 6] = e; f[i + 7] = g;
    u[i + 8] = packColor(color, alpha);
    u[i + 9] = (this._flags | type) >>> 0;
    for (let k = 10; k < WORDS; k++) f[i + k] = 0;
    f[i + 22] = this._on; f[i + 24] = this._clear;
    if ((this._flags & 0xff00) === 0x200) this._readsScene = true;
    return i;
  }

  /**
   * Soft volume, elliptical: centre (x, y) world px, radii rx / ry. ox / oy shift the noise (layer px): drift it by
   * time in a game; in a loop drift by whole `wrap` periods, or move it round a circle (ox = R·cos, oy = R·sin).
   * Knobs: veilStyle(). Colour through the palette snap: see references/scenes.md §8.18.
   */
  veil(x, y, rx, ry, color, alpha = 1, ox = 0, oy = 0) {
    return this._veil(FX_VEIL, x, y, rx, ry, color, alpha, ox, oy);
  }

  /** Soft volume, box falloff: top-left (x, y), size w × h. Same knobs as veil(). */
  veilRect(x, y, w, h, color, alpha = 1, ox = 0, oy = 0) {
    return this._veil(FX_VEIL_RECT, x + w / 2, y + h / 2, w / 2, h / 2, color, alpha, ox, oy);
  }

  /**
   * Soft volume along a bent, tapered axis: from its base (x0, y0), radius r0, to its top (x1, y1), radius r1; the
   * axis curves sideways by `bend` px at the top (quadratic: straight at the base); `fade` 0..1 thins the density
   * toward the top. A smoke column, a steam jet, spray, a dust trail, a ribbon of light across the sky (a horizontal
   * axis). Same knobs as veil().
   */
  plume(x0, y0, x1, y1, r0, r1, color, alpha = 1, bend = 0, fade = 0, ox = 0, oy = 0) {
    if (!(alpha > 0) || !(r0 > 0 || r1 > 0)) return this;
    const i = this._veilRec(FX_PLUME, x0, y0, x1, y1, color, alpha, ox, oy);
    if (i >= 0) {
      const f = this._f;
      f[i + 18] = r0; f[i + 19] = r1; f[i + 20] = bend; f[i + 21] = fade;
      if (f[i + 25] !== f[i + 25]) f[i + 25] = Math.atan2(x1 - x0, y1 - y0);   // turn 'axis': cell y along the axis
    }
    return this;
  }

  _veilRec(type, a, b, c, d, color, alpha, ox, oy) {
    const v = this._vs, i = this._put(type, a, b, c, d, v[8], color, alpha, ox, oy + v[10] * 997);
    if (i < 0) return i;
    const f = this._f;
    f[i + 10] = v[0]; f[i + 11] = v[1]; f[i + 12] = v[2] + 16 * v[9]; f[i + 13] = v[3];
    f[i + 14] = v[4]; f[i + 15] = v[5]; f[i + 16] = v[6]; f[i + 17] = v[7];
    f[i + 23] = v[11]; f[i + 25] = v[12] !== v[12] && type !== FX_PLUME ? 0 : v[12];
    return i;
  }

  _veil(type, x, y, rx, ry, color, alpha, ox, oy) {
    if (!(alpha > 0) || !(rx > 0) || !(ry > 0)) return this;
    this._veilRec(type, x, y, rx, ry, color, alpha, ox, oy);
    return this;
  }

  /**
   * Broken streak running from (x, y) (world px), `len` px long, `halfW` px half width at the root: the reflection
   * of a light or a lit edge in a surface. It hangs DOWN by default; streakStyle({ dir }) runs it up or sideways. seed picks the pattern, a new whole `phase` re-rolls
   * the breaks (step it a few times per second for a shimmer; cycle(t, T, n) based in a loop). Knobs: streakStyle().
   */
  streak(x, y, len, halfW, color, alpha = 1, seed = 0, phase = 0) {
    if (!(alpha > 0) || !(len > 0) || !(halfW > 0)) return this;
    const i = this._put(FX_STREAK, x, y, len, halfW, this._ss[4], color, alpha, seed | 0, Math.floor(phase));
    if (i < 0) return this;
    const f = this._f, s = this._ss;
    f[i + 10] = s[0]; f[i + 11] = s[1]; f[i + 12] = s[2]; f[i + 13] = s[3];
    return this;
  }

  /** Crisp filled triangle (world px). */
  tri(ax, ay, bx, by, cx, cy, color, alpha = 1) {
    if (alpha > 0) this._put(FX_TRI, ax, ay, bx, by, 0, color, alpha, cx, cy);
    return this;
  }

  /** Crisp convex quad, corners in order (either winding). */
  quad(x0, y0, x1, y1, x2, y2, x3, y3, color, alpha = 1) {
    if (alpha <= 0) return this;
    this._put(FX_TRI, x0, y0, x1, y1, 0, color, alpha, x2, y2);
    this._put(FX_TRI, x0, y0, x2, y2, 0, color, alpha, x3, y3);
    return this;
  }

  /**
   * Crisp polygon from flat points [x0, y0, x1, y1, …] as a fan around the first point: exact for convex polygons
   * (and any polygon star-shaped around its first point). No allocation.
   * @param {ArrayLike<number>} pts @param {number} color @param {number} [alpha] @param {number} [n] point count
   */
  poly(pts, color, alpha = 1, n = pts.length >> 1) {
    if (alpha <= 0 || n < 3) return this;
    const x0 = pts[0], y0 = pts[1];
    for (let k = 1; k + 1 < n; k++) this._put(FX_TRI, x0, y0, pts[k * 2], pts[k * 2 + 1], 0, color, alpha, pts[k * 2 + 2], pts[k * 2 + 3]);
    return this;
  }

  /** Tapered band from (x0, y0) width w0 to (x1, y1) width w1, both ends cut square to the axis. */
  band(x0, y0, x1, y1, w0, w1, color, alpha = 1) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy);
    if (alpha <= 0 || len < 1e-6) return this;
    const nx = -dy / len, ny = dx / len, h0 = w0 * 0.5, h1 = w1 * 0.5;
    return this.quad(x0 + nx * h0, y0 + ny * h0, x1 + nx * h1, y1 + ny * h1, x1 - nx * h1, y1 - ny * h1, x0 - nx * h0, y0 - ny * h0, color, alpha);
  }

  /** Crisp ring: outer x radius r, `width` px wide; squash = ry / rx (1 = circle). width ≥ r fills the ellipse. */
  ring(x, y, r, width, color, alpha = 1, squash = 1) {
    if (alpha > 0 && r > 0 && width > 0) this._put(FX_RING, x, y, r, width, 0, color, alpha, squash > 0 ? squash : 1, 0);
    return this;
  }

  /**
   * A 4-point glint at the px (x, y): a `core` × `core` square (1 or 2 px) and four arms as wide, r px long, the
   * inner half at alpha and the outer half at alpha / 2 (two flat levels: reads at 1×, survives the snap). Use blend
   * 'add' with gain > 1 so it blooms. r < 1 draws the core only.
   * @param {number} x @param {number} y @param {number} r @param {number} color @param {number} [alpha] @param {number} [core]
   */
  star(x, y, r, color, alpha = 1, core = 1) {
    if (!(alpha > 0)) return this;
    const cx = Math.floor(x), cy = Math.floor(y), c = core >= 2 ? 2 : 1, R = Math.max(0, Math.round(r));
    this.rect(cx, cy, c, c, color, alpha);
    if (R < 1) return this;
    const a = Math.ceil(R / 2), b = R - a;
    this.rect(cx - a, cy, a, c, color, alpha).rect(cx + c, cy, a, c, color, alpha);
    this.rect(cx, cy - a, c, a, color, alpha).rect(cx, cy + c, c, a, color, alpha);
    if (b > 0) {
      const h = alpha * 0.5;
      this.rect(cx - R, cy, b, c, color, h).rect(cx + c + a, cy, b, c, color, h);
      this.rect(cx, cy - R, c, b, color, h).rect(cx, cy + c + a, c, b, color, h);
    }
    return this;
  }

  /** Crisp filled ellipse. */
  ellipse(x, y, rx, ry, color, alpha = 1) {
    return rx > 0 && ry > 0 ? this.ring(x, y, rx, rx, color, alpha, ry / rx) : this;
  }

  /** Soft radial glow: alpha · (1 - d/radius)^falloff. Use style({ blend: 'add' }) for light. */
  glow(x, y, radius, color, alpha = 1, falloff = 2) {
    if (radius > 0 && alpha > 0) this._put(FX_GLOW, x, y, radius, falloff, 0, color, alpha);
    return this;
  }

  rect(x, y, w, h, color, alpha = 1) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    if (w > 0 && h > 0 && alpha > 0) this._put(FX_RECT, x, y, x + w, y + h, 0, color, alpha);
    return this;
  }

  line(x0, y0, x1, y1, width, color, alpha = 1) {
    if (alpha <= 0) return this;
    if (width < 1.5) {
      const dx = x1 - x0, dy = y1 - y0;
      if ((Math.abs(dx) >= Math.abs(dy)) ? dx < 0 : dy < 0) { let t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; }
      this._put(FX_LINE, x0, y0, x1, y1, 0, color, alpha);
    } else {
      this._put(FX_LINE, x0, y0, x1, y1, width * 0.5, color, alpha);
    }
    return this;
  }

  circle(x, y, r, color, alpha = 1) {
    if (alpha <= 0) return this;
    if (r < 0.75) return this.point(x, y, 1, color, alpha);
    this._put(FX_DISC, x, y, r, 0, 0, color, alpha);
    return this;
  }

  /** Pixel-snapped square of `size` px centred on (x, y) (size 1 = the pixel containing the point). */
  point(x, y, size, color, alpha = 1) {
    if (alpha <= 0) return this;
    const s = size < 1 ? 1 : Math.round(size);
    const x0 = Math.floor(x - (s - 1) * 0.5), y0 = Math.floor(y - (s - 1) * 0.5);
    this._put(FX_RECT, x0, y0, x0 + s, y0 + s, 0, color, alpha);
    return this;
  }

  pixel(x, y, color, alpha = 1) { return this.point(x, y, 1, color, alpha); }

  /**
   * Many points in one call, from a typed array (a float handed to point() / circle() is a heap number
   * per argument at the call site — four per particle; reading them out of a Float32Array allocates nothing).
   * Records of FX_POINT_STRIDE (6) floats: x, y, size, colour (0xRRGGBB), alpha, kind — kind 0 = point(x, y, size),
   * kind 1 = circle(x, y, size / 2). The current style applies to all of them. Same pixels as the single calls.
   * @param {ArrayLike<number>} buf @param {number} n records
   */
  points(buf, n) {
    if (this._air && this.skipAir) return this;
    const flags = this._flags, gain = this._gain;
    for (let k = 0, o = 0; k < n; k++, o += FX_POINT_STRIDE) {
      const al = buf[o + 4];
      if (!(al > 0)) continue;
      const i = this._next(), f = this._f, u = this._u, sz = buf[o + 2];
      let type = FX_RECT;
      if (buf[o + 5] >= 0.5 && sz * 0.5 >= 0.75) {
        type = FX_DISC; f[i] = buf[o]; f[i + 1] = buf[o + 1]; f[i + 2] = sz * 0.5; f[i + 3] = 0;
      } else {
        const sq = buf[o + 5] >= 0.5 || sz < 1 ? 1 : Math.round(sz), h = (sq - 1) * 0.5;
        const x0 = Math.floor(buf[o] - h), y0 = Math.floor(buf[o + 1] - h);
        f[i] = x0; f[i + 1] = y0; f[i + 2] = x0 + sq; f[i + 3] = y0 + sq;
      }
      f[i + 4] = 0; f[i + 5] = gain; f[i + 6] = 0; f[i + 7] = 0;
      u[i + 8] = packColor(buf[o + 3] | 0, al);
      u[i + 9] = (flags | type) >>> 0;
      for (let k = 10; k < WORDS; k++) f[i + k] = 0;
      f[i + 22] = this._on; f[i + 24] = this._clear;
      if ((flags & 0xff00) === 0x200) this._readsScene = true;
    }
    return this;
  }

  /**
   * @param {WebGL2RenderingContext} gl
   * @param {{ width: number, height: number }} size BUF size
   */
  init(gl, size) {
    this._gl = gl; this._bufW = size.width; this._bufH = size.height;
    const prog = this._prog = createProgram(gl, FX_VS, FX_FS, 'fx');
    gl.useProgram(prog.program);
    gl.uniform1i(prog.loc.u_aux, 0);
    gl.uniform1i(prog.loc.u_sun, 1);
    gl.uniform1i(prog.loc.u_giTex, 2);
    gl.uniform1i(prog.loc.u_darkMap, 3);
    gl.uniform1i(prog.loc.u_scene, 4);
    gl.uniform1i(prog.loc.u_mat, 5);
    gl.uniform1i(prog.loc.u_matTab, 6);
    this._dummy = createTexture(gl, { width: 1, height: 1, data: new Uint8Array(4) });
    gl.uniform2f(prog.loc.u_bufSize, size.width, size.height);
    gl.uniform2f(prog.loc.u_invBuf, 1 / size.width, 1 / size.height);
    this._vao = gl.createVertexArray();
    this._vbo = gl.createBuffer();
    gl.bindVertexArray(this._vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, STRIDE, 0); gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE, 16); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 32); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, STRIDE, 36); gl.vertexAttribDivisor(3, 1);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, STRIDE, 40); gl.vertexAttribDivisor(4, 1);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, STRIDE, 56); gl.vertexAttribDivisor(5, 1);
    gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, STRIDE, 72); gl.vertexAttribDivisor(6, 1);
    gl.enableVertexAttribArray(7); gl.vertexAttribPointer(7, 4, gl.FLOAT, false, STRIDE, 88); gl.vertexAttribDivisor(7, 1);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /**
   * Draw everything queued into `target` (the hdr buffer) with premultiplied blending.
   * @param {import('../gl.js').Target} target
   * @param {{ gAux: WebGLTexture, sun: WebGLTexture, gi: WebGLTexture, dark?: { tex: WebGLTexture, u: Float32Array, rect: Float32Array } }} t
   * @param {any} E resolved environment (E.camI = integer camera)
   * @returns {number} instances drawn
   */
  flush(target, t, E) {
    const gl = this._gl, n = this.count, prog = this._prog;
    this.lastCount = n;
    if (!gl || !prog || n === 0) return 0;
    const scene = this._readsScene ? this._copyScene(gl, target) : null;
    target.bind();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.colorMask(true, true, true, false);
    gl.useProgram(prog.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.gAux);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.sun);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t.gi);
    gl.uniform2f(prog.loc.u_origin, E.camI[0] - 1, E.camI[1] - 1);
    gl.uniform2f(prog.loc.u_camF, E.camF[0], E.camF[1]);
    gl.uniform3fv(prog.loc.u_ambient, E.ambNear);
    gl.uniform3fv(prog.loc.u_sunColor, E.sunColor);
    gl.uniform4fv(prog.loc.u_gi, E.gi);
    gl.uniform1f(prog.loc.u_giRange, /** @type {any} */ (t).giRange | 0);
    const dk = /** @type {any} */ (t).dark;
    if (dk && dk.tex) {
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, dk.tex);
      gl.uniform4fv(prog.loc.u_dark, dk.u);
      gl.uniform4fv(prog.loc.u_darkRect, dk.rect);
    } else gl.uniform4f(prog.loc.u_dark, 0, 0, 1, 0);
    // the frame copy (blend 'mix', shimmer); otherwise a 1×1 stand-in so the unit never holds a texture this draw writes
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, scene || this._dummy);
    // materials (style onMat): gMat + the table; stand-ins (id 0: nothing reflects) when the renderer has none
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, /** @type {any} */ (t).gMat || this._dummy);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, /** @type {any} */ (t).matTab || this._dummy);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this._vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this._cap * STRIDE, gl.STREAM_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._u, 0, n * WORDS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    return n;
  }

  /**
   * Copy the frame (the hdr target before fx) into a texture of the same size and format: one blit per frame, only
   * when a queued record reads it. The copy target is made on first use.
   * @param {WebGL2RenderingContext} gl @param {import('../gl.js').Target} target
   * @returns {WebGLTexture}
   */
  _copyScene(gl, target) {
    let cp = this._sceneCopy;
    if (!cp || cp.width !== target.width || cp.height !== target.height) {
      if (cp) cp.dispose();
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      const type = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE);
      const bits = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE);
      const fmt = type === gl.FLOAT
        ? (bits > 16 ? { internalFormat: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT } : { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT })
        : { internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE };
      cp = this._sceneCopy = createTarget(gl, { width: target.width, height: target.height, attachments: [fmt] });
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, cp.fbo);
    gl.blitFramebuffer(0, 0, target.width, target.height, 0, 0, target.width, target.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return cp.tex[0];
  }

  dispose() {
    const gl = this._gl;
    if (!gl) return;
    if (this._sceneCopy) { this._sceneCopy.dispose(); this._sceneCopy = null; }
    if (this._dummy) { gl.deleteTexture(this._dummy); this._dummy = null; }
    if (this._prog) gl.deleteProgram(this._prog.program);
    if (this._vao) gl.deleteVertexArray(this._vao);
    if (this._vbo) gl.deleteBuffer(this._vbo);
    this._prog = null; this._vao = null; this._vbo = null; this._gl = null;
  }
}
