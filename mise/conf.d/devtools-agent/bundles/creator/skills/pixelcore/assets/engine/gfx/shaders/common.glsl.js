// @ts-check
// GLSL ES 3.00 chunks shared by the gfx-core shaders. Plain strings, concatenated by the pass
// modules. Conventions used by every shader in this folder:
//
//   * Every full-res target is BUF = (VIEW_W + 2) × (VIEW_H + 2) (a 1 px pad for sub-pixel scrolling).
//     Texture ROW 0 IS THE TOP of the view (world +y is down and maps straight onto framebuffer +y), so
//     `gl_FragCoord.xy` is "buffer px, y-down" and `worldPos = camera + (gl_FragCoord.xy - 1.5)`. Only the final
//     present to the canvas flips.
//   * Colour textures hold sRGB bytes (gAlbedo, final) or linear floats (scene, hdr, gi, shafts).
//   * Depth thresholds and the view size are `#define`s the renderer registers for its context (gl.js
//     setShaderDefines; depth.js `glsl`): Z_FRONT Z_WALL Z_FAR Z_SURFACE PLAY_Z_MIN PLAY_Z_MAX Z_BEHIND Z_FRAME
//     Z_FULL_FG Z_BG_START Z_BG_SPLIT1 Z_BG_SPLIT2 Z_AIR CLS_TOL ZB_ACTOR_MIN ZB_ACTOR_MAX ZB_HERO_MAX PARALLAX_OF(z)
//     VIEW_W VIEW_H VIEW_HALF.

/** Precision header for fragment shaders (GLSL ES 3.00 has no default float precision). */
export const HEADER = /* glsl */`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision mediump sampler3D;
`;

/** Depth constants: they are `#define`s generated from the depth model (depth.js) and inserted by gl.js, so this
 *  chunk is only a marker kept for the shaders that include it. */
export const DEPTH = /* glsl */`
// depth defines: see depth.js (Z_FRONT, Z_WALL, PLAY_Z_MIN, PLAY_Z_MAX, …)
`;

export const SRGB = /* glsl */`
vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
vec3 linearToSrgb(vec3 c) {
  c = max(c, vec3(0.0));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

/** Ordered 4×4 Bayer threshold in (0,1), indexed by integer pixel coords (any sign). */
export const BAYER = /* glsl */`
const int BAYER4[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
float bayer4(ivec2 p) { return (float(BAYER4[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0; }
`;

/** Integer hash + value noise. hash21 matches core/rng.js hash2(x, y, 0) bit for bit. */
export const NOISE = /* glsl */`
float hash21(ivec2 p) {
  uint h = (uint(p.x) * 0x27D4EB2Du) ^ (uint(p.y) * 0x165667B1u);
  h = (h ^ (h >> 15)) * 0x2C1B3C6Du;
  h = (h ^ (h >> 12)) * 0x297A2D39u;
  return float(h ^ (h >> 15)) / 4294967296.0;
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  ivec2 ip = ivec2(i);
  float a = hash21(ip), b = hash21(ip + ivec2(1, 0));
  float c = hash21(ip + ivec2(0, 1)), d = hash21(ip + ivec2(1, 1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

/**
 * Coverage rules for 1-px lines (pixel centre p, continuous endpoints; a pixel covers [i, i+1)).
 *
 * thinLine — stand-alone lines: Bresenham-style MAJOR-AXIS rule, exactly one pixel per
 *   major-axis step. For |dx| >= |dy|: every column whose centre lies in [min x, max x] gets the
 *   single pixel whose row contains the line there. When the line passes exactly through a pixel
 *   corner the tie goes to the row on the side of the segment's midpoint (each line is
 *   point-symmetric about its centre); a tie AT the midpoint goes toward the endpoint the caller
 *   passed first (so spokes drawn from a hub are mirror images), and an axis-aligned line on a
 *   pixel boundary takes the row/column that starts there (floor). A segment too short to
 *   contain a pixel centre marks the pixel under its midpoint (lines never vanish).
 *
 * thinChain — segments of a polyline (strip): DIAMOND rule — a pixel is covered when the segment
 *   comes within 0.5 px (L1) of its centre. It selects the same pixels as thinLine on long
 *   straight runs, but it is independent of the segment's orientation and length, so chains of
 *   sub-pixel segments neither gap nor double up; the union is the rasterisation of the curve.
 */
export const THIN_LINE = /* glsl */`
bool thinLine(vec2 p, vec2 a, vec2 b, bool firstIsB) {
  const float TIE = 1.0 / 1024.0;
  vec2 d = b - a;
  vec2 m = 0.5 * (a + b);
  bool xMajor = abs(d.x) >= abs(d.y);
  // "u" = major axis, "v" = minor axis
  float pu = xMajor ? p.x : p.y, pv = xMajor ? p.y : p.x;
  float au = xMajor ? a.x : a.y, av = xMajor ? a.y : a.x;
  float bu = xMajor ? b.x : b.y, bv = xMajor ? b.y : b.x;
  float du = bu - au, dv = bv - av;
  float mv = xMajor ? m.y : m.x;
  float lo = min(au, bu), hi = max(au, bu);
  if (ceil(lo - 0.5) + 0.5 > hi) return all(equal(floor(p), floor(m)));   // no pixel centre in range
  if (pu < lo || pu > hi) return false;
  float v = du != 0.0 ? av + (pu - au) * (dv / du) : av;
  float vr = floor(v + 0.5);                 // nearest pixel boundary
  float row = floor(v);
  if (abs(v - vr) < TIE) {                   // through a pixel corner: rows vr-1 and vr tie
    float toward = mv - v;
    if (abs(toward) < TIE) toward = (firstIsB ? bv : av) - v;
    if (abs(toward) < TIE) toward = 1.0;
    row = toward > 0.0 ? vr : vr - 1.0;
  }
  return row == floor(pv);
}
float distL1(vec2 p, vec2 a, vec2 b) {
  vec2 d = b - a, q = p - a;
  float best = min(abs(q.x) + abs(q.y), abs(q.x - d.x) + abs(q.y - d.y));
  if (d.x != 0.0) { vec2 e = q - d * clamp(q.x / d.x, 0.0, 1.0); best = min(best, abs(e.x) + abs(e.y)); }
  if (d.y != 0.0) { vec2 e = q - d * clamp(q.y / d.y, 0.0, 1.0); best = min(best, abs(e.x) + abs(e.y)); }
  return best;
}
bool thinChain(vec2 p, vec2 a, vec2 b) {
  // sampled slightly up-left so a segment exactly on a pixel boundary takes the pixel that starts there
  return distL1(p - vec2(1.0 / 256.0, 1.0 / 512.0), a, b) <= 0.5;
}
`;

/**
 * Scroll classes. Every pixel belongs to a "scroll class": the world plane (parallax 1), one of
 * the parallax layers, or the screen-anchored sky. The class is derived from the G-buffer depth
 * (a parallax layer claims pixels within ±CLS_TOL of its nominal z; CLS_TOL is a depth define) and is used to
 *   (a) anchor the palette dither to the layer's own pixels (no dither crawl while scrolling), and
 *   (b) give each layer its own sub-pixel shift in the present pass (no parallax wobble).
 * Classes are sorted near → far; the index is written to final.a (as index/255).
 */
export const SCROLL_CLASS = /* glsl */`
#define MAX_CLS 8
uniform float u_clsZ[MAX_CLS];   // nominal z per class; world and unused slots hold -10
uniform int u_clsWorld;          // index of the world class
uniform int u_clsSky;            // index of the screen-anchored sky class, or -1
uniform int u_clsCount;
int scrollClass(float zb) {
  if (zb >= 254.5 && u_clsSky >= 0) return u_clsSky;
  float z = zb / 255.0;
  int best = u_clsWorld;
  float bd = CLS_TOL;
  for (int i = 0; i < MAX_CLS; i++) {
    if (i >= u_clsCount) break;
    float d = abs(z - u_clsZ[i]);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
`;

/**
 * HOME VIEW (rigid background). A pixel of a parallax layer is seen at a different place of
 * the view at every camera, so anything defined on the SCREEN (the sky gradient, the light the shafts
 * pass computes, …) slides across the layer when the camera moves. The rigid version of such a term is
 * the value the layer pixel has at ONE camera — its home camera: the camera at which that pixel
 * crosses the centre of the view, clamped to the scene's camera travel. homeView() returns that view
 * position (px, y down) and the home camera. Properties: it is a function of the layer pixel only (so
 * the layer just translates when the camera moves); at any camera the pixels at the centre of the
 * screen have exactly their at-rest value; at the two ends of a scene half of the screen does; a scene
 * that does not scroll is unchanged everywhere.
 *   lp = the pixel's position in its own layer (buffer px + the class's integer scroll)
 *   par = the layer's parallax, range = the scene's camera travel (gbuffer.js cls.camRange)
 */
export const HOME_VIEW = /* glsl */`
vec2 homeView(vec2 lp, vec2 par, vec2 range, out vec2 homeCam) {
  homeCam = clamp((lp - VIEW_HALF) / max(par, vec2(1.0e-3)), vec2(0.0), range);
  return lp - homeCam * par;
}
`;
