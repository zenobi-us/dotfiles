// @ts-check
// Bloom pass — tight glow + wide faint halo around emissive / very bright pixels.
// Light-pass contract (renderer.js LIGHT PASSES): render(ctx, hdrTex) → WebGLTexture to ADD in the grade pass.
//
//   const bloom = createBloomPass(gl, caps, { width: BUF_W, height: BUF_H });
//   const tex = bloom.render(ctx, hdrTex);   // BUF size, R11F_G11F_B10F (RGBA8 without float targets), LINEAR
//                                            // rgb = linear light to ADD to hdr
//
// Pipeline (5 small passes, ≈1.4 M texture fetches):
//   extract   → L1 (1/2)  2×2 box of hdr × weight, weight = max(soft-knee(luminance - threshold),
//                         emissive from gAux.g); sky pixels are scaled by `sky` so the backdrop
//                         does not flood the frame. Nothing else passes: the image is not blurred.
//   down      → L2 (1/4)  dual-Kawase downsample (5 bilinear taps)
//   down+blur → L3 (1/8)  downsample and wide gaussian in one pass (9×9 bilinear taps; L3 is only
//                         82×47), width from env.bloom.radius → round halo
//   combine   → L1 size: tent(L1)·0.6 + tent(L2)·0.9 (tight glow, ≈4–6 px) + tent(L3)·halo (≈20–30 px)
//   resolve   → BUF size, one bilinear tap
// The whole pyramid is WORLD-anchored (its 8 px blocks start on world multiples of 8), so the glow
// of a static emitter is identical on every frame of a camera scroll: no shimmer after the
// palette snap. The resolve pass undoes the anchoring offset.
//
// LightEnv fields read (all optional):
//   env.bloom.enabled    true
//   env.bloom.threshold  0.95   linear luminance above which lit pixels start to bloom (emissive pixels
//                               pass regardless — see `emissive`)
//   env.bloom.knee       0.5    soft-knee width above the threshold
//   env.bloom.intensity  1.6    overall gain
//   env.bloom.radius     10     px, reach of the wide halo (≈ 2σ; 8 … 40)
//   env.bloom.halo       0.1    halo strength relative to the tight glow (0 = tight glow only)
//   env.bloom.tight      1.4    tight-glow strength
//   env.bloom.emissive   0.8    weight per unit of gAux emissive (1 → an emissive of 255 passes fully)
//   env.bloom.sky        0.1    weight of sky pixels (z byte 255)
//   env.bloom.max        6      clamp on source radiance (fireflies)
//   (env.bloom.land / landGain / landMax are read by the GRADE pass, lut.glsl.js: the share of this glow that lands on a
//    lit surface px as light on its material instead of a flat veil — no grey "soap-bubble" discs over dark walls)
//   env.bloom.quant      0.05   > 0: the glow is resolved to two flat levels of this size (linear) — here, with
//   env.bloom.hyst       0.2    hysteresis (share of a level), and ctx.bloomQuantized tells the grade pass it is done
//   env.bloom.half       0      1: a third, outer flat level at half a quantum (a small emitter's glow is two rims and
//                               a faint skirt, not a 3 px rim)
//   env.bloom.glow       —      { gain: 1.8, radius: 8, window: 10, threshold: 0.02, knee: 0.04, points: true } — the
//                               PRESENCE OF A LIGHT IN THE AIR. A second, wider halo built from the emitting pixels
//                               round the 'point' lights only: the bloom source at quarter res (L2) inside a soft window
//                               of `window` px (× radius / 96) round each light of kind 'point', blurred with a gaussian
//                               of about `radius` px reach and added SMOOTH on top of the flat levels. It is the bloom of
//                               a play-plane emitter, so it stays rigid enough: no disc drawn on the background, it
//                               follows the emitter's own pixels and colour, a light that is off has none.
//                               `points: false` = every emitter over the luminance threshold instead. gain 0 = off.
//                               (Wider than radius ≈ 10 or stronger than gain ≈ 2 and the halo slides visibly over the
//                               background while the camera moves, or swallows the emitter's shape.)
//   env.bloom.ditherFar  0      BEHIND the play plane the edge between two flat levels is an ordered dither anchored in
//                               the pixel's OWN LAYER (the Bayer cell of the grade pass), this wide (share of a level;
//                               0 = hard ring, 1 = a full ordered gradient). A halo over a far layer resolves into the
//                               palette as a dithered seam that sits on the layer's pixels instead of a closed ring; the
//                               hysteresis still holds every pixel's level at rest. Off by default (0.5 = a narrow seam).
//   env.bloom.dither     0      the same on the play plane and in front of it (0: flat levels)
//   env.bloom.glow.step  0      > 0: behind the play plane the smooth glow of the point lights is resolved to flat steps
//                               of this size (linear; 0 = smooth: the palette draws thin closed rings, which read as a
//                               soft glow). glow.stepDither (0): ordered dither between two steps, layer-anchored
// ctx fields read: gAux, camera, lights (kind 'point', for env.bloom.glow), cls (scroll classes, for the layer anchors).

import { createProgram, createTarget, drawFullscreen, hdrFormat, FULLSCREEN_VS } from '../gl.js';
import { BAYER, SCROLL_CLASS } from '../shaders/common.glsl.js';
import { MAX_CLS } from './gbuffer.js';
import { DEPTH } from '../depth.js';
import { unitOf } from '../../core/scale.js';

const HEAD = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;

const EXTRACT_FS = HEAD + /* glsl */`
uniform sampler2D u_hdr;
uniform sampler2D u_gAux;
uniform ivec2 u_anchor;      // world-anchoring offset 0..7
uniform vec4  u_p;           // x threshold, y 1/knee, z emissive weight, w sky weight
uniform float u_max;
out vec4 o_color;
void main() {
  ivec2 size = textureSize(u_gAux, 0);
  ivec2 base = ivec2(gl_FragCoord.xy) * 2 - u_anchor;
  vec3 acc = vec3(0.0);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    ivec2 p = base + ivec2(i, j);
    if (p.x < 0 || p.y < 0 || p.x >= size.x || p.y >= size.y) continue;
    vec3 c = textureLod(u_hdr, (vec2(p) + 0.5) / vec2(size), 0.0).rgb;
    vec2 ze = texelFetch(u_gAux, p, 0).rg;
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float k = clamp((lum - u_p.x) * u_p.y, 0.0, 1.0);
    float w = max(k * k * (3.0 - 2.0 * k), clamp(ze.g * u_p.z, 0.0, 1.0));
    if (ze.r > 0.985 || ze.r < 0.002) w *= u_p.w;
    acc += min(max(c, vec3(0.0)), vec3(u_max)) * w;
  }
  o_color = vec4(acc * 0.25, 1.0);
}`;

const DOWN_FS = HEAD + /* glsl */`
uniform sampler2D u_src;
uniform vec2 u_srcTexel;
out vec4 o_color;
void main() {
  vec2 uv = gl_FragCoord.xy * 2.0 * u_srcTexel;
  vec3 c = textureLod(u_src, uv, 0.0).rgb * 4.0;
  c += textureLod(u_src, uv + vec2(-1.0, -1.0) * u_srcTexel, 0.0).rgb;
  c += textureLod(u_src, uv + vec2( 1.0, -1.0) * u_srcTexel, 0.0).rgb;
  c += textureLod(u_src, uv + vec2(-1.0,  1.0) * u_srcTexel, 0.0).rgb;
  c += textureLod(u_src, uv + vec2( 1.0,  1.0) * u_srcTexel, 0.0).rgb;
  o_color = vec4(c * 0.125, 1.0);
}`;

const DOWNBLUR_FS = HEAD + /* glsl */`
uniform sampler2D u_src;     // L2
uniform vec2 u_srcTexel;
uniform float u_spread;      // kernel scale (1 = σ ≈ 2.8 source texels ≈ 11 px)
out vec4 o_color;
const float WGT[5] = float[5](1.0, 0.775, 0.361, 0.101, 0.017);   // exp(-k² · 0.255)
void main() {
  vec2 uv = gl_FragCoord.xy * 2.0 * u_srcTexel, d = u_srcTexel * 2.0 * u_spread;
  vec3 c = vec3(0.0); float ws = 0.0;
  for (int j = -4; j <= 4; j++) for (int i = -4; i <= 4; i++) {
    float w = WGT[abs(i)] * WGT[abs(j)];
    c += textureLod(u_src, uv + vec2(float(i), float(j)) * d, 0.0).rgb * w; ws += w;
  }
  o_color = vec4(c / ws, 1.0);
}`;

const COMBINE_FS = HEAD + /* glsl */`
uniform sampler2D u_l1;
uniform sampler2D u_l2;
uniform sampler2D u_l3;
uniform vec2 u_t1;           // texel sizes of the three levels
uniform vec2 u_t2;
uniform vec2 u_t3;
uniform vec3 u_w;            // weights: tight L1, tight L2, halo L3 (intensity folded in)
out vec4 o_color;
vec3 tap4(sampler2D s, vec2 uv, vec2 h) {   // 4 bilinear taps at ±half a texel = 3×3 tent
  return 0.25 * (textureLod(s, uv + vec2(-h.x, -h.y), 0.0).rgb + textureLod(s, uv + vec2(h.x, -h.y), 0.0).rgb
               + textureLod(s, uv + vec2(-h.x, h.y), 0.0).rgb + textureLod(s, uv + vec2(h.x, h.y), 0.0).rgb);
}
void main() {
  vec2 uv = gl_FragCoord.xy * u_t1;
  vec3 c = tap4(u_l1, uv, u_t1 * 0.5) * u_w.x + tap4(u_l2, uv, u_t2 * 0.5) * u_w.y + tap4(u_l3, uv, u_t3 * 0.5) * u_w.z;
  o_color = vec4(c, 1.0);
}`;

/** the wide glow round the point lights: window + threshold + gaussian over L2, quarter res (see env.bloom.glow) */
const GLOW_LIGHTS = 6;
const GLOW_FS = HEAD + `#define GLOW_LIGHTS ${GLOW_LIGHTS}
` + /* glsl */`
uniform sampler2D u_src;     // L2
uniform vec2 u_srcTexel;
uniform float u_spread;
uniform vec2 u_thr;          // soft threshold on the luminance of L2: x = start, y = 1 / width
uniform vec4 u_vsize;        // xy = virtual full-res size (px), zw = anchoring offset (buffer px = uv · size − anchor)
uniform int u_winN;          // > 0: only the source inside a window round one of these lights; 0 = everywhere
uniform vec4 u_win[GLOW_LIGHTS];   // xy = buffer px of a point light, z = window radius px, w = weight
out vec4 o_color;
const float WGT[5] = float[5](1.0, 0.775, 0.361, 0.101, 0.017);
void main() {
  vec2 uv = gl_FragCoord.xy * u_srcTexel, d = u_srcTexel * u_spread;   // same resolution as L2: a blur, not a downsample
  vec3 c = vec3(0.0); float ws = 0.0;
  for (int j = -4; j <= 4; j++) for (int i = -4; i <= 4; i++) {
    float w = WGT[abs(i)] * WGT[abs(j)];
    vec2 tuv = uv + vec2(float(i), float(j)) * d;
    vec3 t = textureLod(u_src, tuv, 0.0).rgb;
    float k = clamp((dot(t, vec3(0.2126, 0.7152, 0.0722)) - u_thr.x) * u_thr.y, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    if (u_winN > 0) {
      vec2 p = tuv * u_vsize.xy - u_vsize.zw;
      float m = 0.0;
      for (int q = 0; q < GLOW_LIGHTS; q++) {
        if (q >= u_winN) break;
        m = max(m, u_win[q].w * (1.0 - smoothstep(0.6 * u_win[q].z, u_win[q].z, distance(p, u_win[q].xy))));
      }
      k *= m;
    }
    c += t * (k * w); ws += w;
  }
  o_color = vec4(c / ws, 1.0);
}`;

/** GLSL: the smooth glow at a buffer pixel (3×3 tent over the quarter-res texture, anchoring undone) */
const GLOW_AT = /* glsl */`
uniform sampler2D u_glow;    // wide glow, quarter res (world-anchored like the pyramid)
uniform vec4 u_glowP;        // xy = 1 / virtual full-res size, z = gain (0 = off)
uniform vec2 u_glowAnchor;
vec3 glowAt() {
  if (u_glowP.z <= 0.0) return vec3(0.0);
  vec2 uv = (gl_FragCoord.xy + u_glowAnchor) * u_glowP.xy, h = u_glowP.xy * 2.0;
  return 0.25 * u_glowP.z * (textureLod(u_glow, uv + vec2(-h.x, -h.y), 0.0).rgb + textureLod(u_glow, uv + vec2(h.x, -h.y), 0.0).rgb
                           + textureLod(u_glow, uv + vec2(-h.x, h.y), 0.0).rgb + textureLod(u_glow, uv + vec2(h.x, h.y), 0.0).rgb);
}`;

const RESOLVE_FS = HEAD + /* glsl */`
uniform sampler2D u_src;
uniform vec2 u_srcTexel;
uniform vec2 u_anchor;
uniform float u_addGlow;     // 1: no quantise pass follows — the smooth glow is added here
${GLOW_AT}
out vec4 o_color;
void main() {
  vec3 c = textureLod(u_src, (gl_FragCoord.xy + u_anchor) * 0.5 * u_srcTexel, 0.0).rgb;
  if (u_addGlow > 0.5) c += glowAt();
  o_color = vec4(c, 1.0);
}`;

// Flat levels with HYSTERESIS. env.bloom.quant resolves the glow to two flat levels; done per frame in the grade
// pass, a ±3 % breath of the emitter would move the rim of each level a pixel at a time (background pixels changing
// colour at rest). The level is chosen HERE and remembered per world pixel: a pixel leaves its level only when the glow is `hyst` of a level
// past the threshold (0.2), so a breathing emitter keeps its rims where they are. The history is shifted by the
// camera's whole-pixel travel; a jump of more than 64 px (teleport, new scene) starts it afresh.
const QUANT_FS = HEAD + /* glsl */`
${BAYER}
${SCROLL_CLASS}
uniform sampler2D u_src;     // smooth glow, BUF size
uniform sampler2D u_prev;    // r = level chosen last frame (0, 1, 2 → 0, 85, 170 / 255)
uniform sampler2D u_gAux;    // r = z byte: which layer the pixel belongs to
uniform ivec2 u_clsAnchor[MAX_CLS];   // per scroll class: dither anchor (the grade pass's)
uniform ivec2 u_shift;       // previous buffer px = this px + shift (camera travel); x > 9000: no history
uniform vec3 u_q;            // x quantum (linear), y hysteresis (share of a level), z = 1: a half level below the first
uniform vec4 u_dw;           // dither width of a level edge (share of a level): x behind the play plane, y on it;
                             // z = step of the smooth glow behind the play plane (linear; 0 = smooth); w = z byte above which a pixel is behind
uniform float u_gsd;         // dither between two steps of the point lights' glow (0 = flat steps, 1 = a full ordered gradient)
${GLOW_AT}
layout(location = 0) out vec4 o_color;
layout(location = 1) out vec4 o_level;
// states 0..3 = levels 0, ½ (only with u_q.z), 1, 2 quanta; a state holds x in [LO, HI)
const float LVL[4] = float[4](0.0, 0.5, 1.0, 2.0);
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), size = textureSize(u_src, 0);
  vec3 b = texelFetch(u_src, ip, 0).rgb;
  float bl = max(max(b.r, b.g), b.b), x = bl / u_q.x;
  // the pixel's own layer: its Bayer threshold moves the level edges (a dithered seam on the layer, not a ring)
  float zb = floor(texelFetch(u_gAux, ip, 0).r * 255.0 + 0.5);
  bool far = zb > u_dw.w;
  float thr = bayer4(ip + u_clsAnchor[scrollClass(zb)]);
  x += (thr - 0.5) * (far ? u_dw.x : u_dw.y);
  bool hf = u_q.z > 0.5;
  float t0 = hf ? 0.25 : 0.5, t1 = hf ? 0.75 : 0.5;         // without the half level state 1 is empty
  int st = x < t0 ? 0 : x < t1 ? 1 : x < 1.5 ? 2 : 3;
  ivec2 pp = ip + u_shift;
  if (u_shift.x < 9000 && pp.x >= 0 && pp.y >= 0 && pp.x < size.x && pp.y < size.y) {
    int prev = int(floor(texelFetch(u_prev, pp, 0).r * 3.0 + 0.5));
    if (prev != 1 || hf) {
      // the remembered state holds while x stays within its range widened by the hysteresis
      float lo = prev == 0 ? -1.0 : prev == 1 ? t0 : prev == 2 ? t1 : 1.5;
      float hi = prev == 0 ? t0 : prev == 1 ? t1 : prev == 2 ? 1.5 : 1.0e9;
      float mlo = u_q.y * (prev == 3 ? 1.0 : hf ? 0.5 : 1.0), mhi = u_q.y * (prev == 2 ? 1.0 : hf ? 0.5 : 1.0);
      if (x >= lo - mlo && x < hi + mhi) st = prev;
    }
  }
  float lvl = LVL[st];
  vec3 gw = glowAt();
  if (far && u_dw.z > 0.0) {                                 // the lights' glow over a far layer: ordered steps, layer-anchored
    float gm = max(max(gw.r, gw.g), gw.b);
    gw *= gm > 1.0e-5 ? floor(gm / u_dw.z + 0.5 + (thr - 0.5) * u_gsd) * u_dw.z / gm : 0.0;
  }
  o_color = vec4((bl > 1.0e-5 ? b * (lvl * u_q.x / bl) : vec3(0.0)) + gw, 1.0);
  o_level = vec4(float(st) / 3.0, 0.0, 0.0, 1.0);
}`;

const HALO_GAIN = 3.5;

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number, depth?: import('../depth.js').DepthModel }} size   buffer size (BUF_W × BUF_H)
 */
export function createBloomPass(gl, caps, size) {
  const D = size.depth || DEPTH;
  const W = size.width, H = size.height;
  // px DEFAULTS scale with the frame (core/scale.js); the floors of the two blur radii shrink with a small frame
  const UK = unitOf(/** @type {any} */ (size).viewWidth || size.width - 2, /** @type {any} */ (size).viewHeight || size.height - 2), UMIN = Math.min(1, UK);   // the VIEW's unit, not the buffer's
  // virtual full-res domain: buffer + up to 7 px of anchoring offset, rounded up to a multiple of 8
  const vw = Math.ceil((W + 8) / 8) * 8, vh = Math.ceil((H + 8) / 8) * 8;
  // packed 11/11/10-bit float halves the bandwidth of RGBA16F and is plenty for a glow; it needs
  // EXT_color_buffer_float, so probe once and fall back to the generic HDR format (or RGBA8)
  let att = [{ ...hdrFormat(gl, caps), filter: gl.LINEAR }];
  if (caps.floatTargets) {
    try {
      const packed = [{ internalFormat: gl.R11F_G11F_B10F, format: gl.RGB, type: gl.UNSIGNED_INT_10F_11F_11F_REV, filter: gl.LINEAR }];
      createTarget(gl, { width: 4, height: 4, attachments: packed }).dispose();
      att = packed;
    } catch (e) { /* keep RGBA16F */ }
  }
  const mkT = (w, h) => createTarget(gl, { width: w, height: h, attachments: att });
  const l1 = mkT(vw / 2, vh / 2), l2 = mkT(vw / 4, vh / 4), l3 = mkT(vw / 8, vh / 8);
  const comb = mkT(vw / 2, vh / 2), out = mkT(W, H);
  const l3g = mkT(vw / 4, vh / 4);         // the glow round the point lights (env.bloom.glow), quarter res
  const t1 = new Float32Array([2 / vw, 2 / vh]), t2 = new Float32Array([4 / vw, 4 / vh]), t3 = new Float32Array([8 / vw, 8 / vh]);

  const pExtract = createProgram(gl, FULLSCREEN_VS, EXTRACT_FS, 'bloom.extract');
  const pDown = createProgram(gl, FULLSCREEN_VS, DOWN_FS, 'bloom.down');
  const pDownBlur = createProgram(gl, FULLSCREEN_VS, DOWNBLUR_FS, 'bloom.downblur');
  const pCombine = createProgram(gl, FULLSCREEN_VS, COMBINE_FS, 'bloom.combine');
  const pResolve = createProgram(gl, FULLSCREEN_VS, RESOLVE_FS, 'bloom.resolve');
  const pGlow = createProgram(gl, FULLSCREEN_VS, GLOW_FS, 'bloom.glow');
  const glowP = new Float32Array([1 / vw, 1 / vh, 0, 0]), glowAnchor = new Float32Array(2);
  const UG = { u_src: { tex: /** @type {WebGLTexture|null} */ (null), unit: 0 }, u_srcTexel: /** @type {Float32Array} */ (/** @type {any} */ (null)), u_spread: 1, u_thr: new Float32Array(2),
    u_vsize: new Float32Array([vw, vh, 0, 0]), u_winN: 0, u_win: new Float32Array(GLOW_LIGHTS * 4) };
  // flat levels with hysteresis: two targets (colour + level), swapped every frame
  const pQuant = createProgram(gl, FULLSCREEN_VS, QUANT_FS, 'bloom.quant');
  const LV = { internalFormat: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, filter: gl.NEAREST };
  /** @type {import('../gl.js').Target[]|null} */ let qt = null;
  try { qt = [createTarget(gl, { width: W, height: H, attachments: [att[0], LV] }), createTarget(gl, { width: W, height: H, attachments: [att[0], LV] })]; }
  catch (e) { qt = null; }                 // no mixed-format MRT: the grade pass quantises without memory
  let qi = 0, qCamX = NaN, qCamY = NaN;
  const UQ = {
    u_src: { tex: out.tex[0], unit: 0 }, u_prev: { tex: /** @type {WebGLTexture|null} */ (null), unit: 1 },
    u_shift: new Int32Array(2), u_q: new Float32Array(3),
    u_glow: { tex: l3g.tex[0], unit: 2 }, u_glowP: glowP, u_glowAnchor: glowAnchor,
    u_gAux: { tex: /** @type {WebGLTexture|null} */ (null), unit: 3 }, u_dw: new Float32Array(4), u_gsd: 0,
    u_clsAnchor: new Int32Array(MAX_CLS * 2), u_clsZ: new Float32Array(MAX_CLS).fill(-10), u_clsWorld: 0, u_clsSky: -1, u_clsCount: 1,
  };
  const FAR_ZB = Math.round(D.behind * 255) + 0.5;       // the grade pass's "behind the play plane"

  // persistent uniform blocks (mutated in place)
  const UE = {
    u_hdr: { tex: /** @type {WebGLTexture|null} */ (null), unit: 0 }, u_gAux: { tex: /** @type {WebGLTexture|null} */ (null), unit: 1 },
    u_anchor: new Int32Array(2), u_p: new Float32Array(4), u_max: 6,
  };
  const US = { u_src: { tex: /** @type {WebGLTexture|null} */ (null), unit: 0 }, u_srcTexel: t1, u_spread: 1, u_anchor: new Float32Array(2) };
  // resolve: the same block plus the smooth glow (added there only when no quantise pass follows)
  const UR2 = { u_src: US.u_src, u_srcTexel: t1, u_anchor: US.u_anchor, u_addGlow: 0, u_glow: { tex: l3g.tex[0], unit: 2 }, u_glowP: glowP, u_glowAnchor: glowAnchor };
  const UC = {
    u_l1: { tex: l1.tex[0], unit: 0 }, u_l2: { tex: l2.tex[0], unit: 1 }, u_l3: { tex: l3.tex[0], unit: 2 },
    u_t1: t1, u_t2: t2, u_t3: t3, u_w: new Float32Array(3),
  };

  const clearOut = () => {
    out.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out.tex[0];
  };

  return {
    /** @param {any} ctx PassContext @param {WebGLTexture} hdrTex lit scene (linear) @returns {WebGLTexture} rgb to add */
    render(ctx, hdrTex) {
      const env = ctx.env || {}, b = env.bloom || {};
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true);
      const intensity = num(b.intensity, 1.6);
      if (b.enabled === false || intensity <= 0 || !hdrTex || !ctx.gAux) return clearOut();

      const cam = ctx.camera, cx = cam ? Math.floor(cam.x) : 0, cy = cam ? Math.floor(cam.y) : 0;
      const ax = (((cx - 1) % 8) + 8) % 8, ay = (((cy - 1) % 8) + 8) % 8;

      // extract → L1
      UE.u_hdr.tex = hdrTex; UE.u_gAux.tex = ctx.gAux;
      UE.u_anchor[0] = ax; UE.u_anchor[1] = ay;
      UE.u_p[0] = num(b.threshold, 0.95); UE.u_p[1] = 1 / Math.max(1e-3, num(b.knee, 0.5));
      UE.u_p[2] = Math.max(0, num(b.emissive, 0.8)); UE.u_p[3] = Math.max(0, num(b.sky, 0.1));
      UE.u_max = Math.max(0.1, num(b.max, 6));
      l1.bind(); pExtract.use(); pExtract.set(UE); drawFullscreen(gl);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);

      // down → L2, then down + wide gaussian → L3 (the halo)
      const halo = Math.max(0, num(b.halo, 0.1));
      US.u_src.tex = l1.tex[0]; US.u_srcTexel = t1; l2.bind(); pDown.use(); pDown.set(US); drawFullscreen(gl);
      US.u_src.tex = l2.tex[0]; US.u_srcTexel = t2;
      US.u_spread = Math.min(40, Math.max(8 * UMIN, num(b.radius, 10 * UK))) / 22;
      l3.bind(); pDownBlur.use(); pDownBlur.set(US); drawFullscreen(gl);
      // the wide glow of the bright emitters round the point lights (a light's presence in the air)
      const gw = b.glow || EMPTY, glowGain = Math.max(0, num(gw.gain, 1.8)) * intensity;
      glowP[2] = glowGain; glowAnchor[0] = ax; glowAnchor[1] = ay;
      if (glowGain > 0) {
        UG.u_src.tex = l2.tex[0]; UG.u_srcTexel = t2;
        // taps are `spread` L2 texels (4 px) apart, gaussian σ = 1.4 taps → σ ≈ radius / 2
        UG.u_spread = Math.min(40, Math.max(6 * UMIN, num(gw.radius, 8 * UK))) / 11.2;
        UG.u_thr[0] = Math.max(0, num(gw.threshold, 0.02)); UG.u_thr[1] = 1 / Math.max(1e-3, num(gw.knee, 0.04));
        UG.u_vsize[2] = ax; UG.u_vsize[3] = ay;
        // the point lights of the frame (kind 1): the emitters round them are the only source
        let nl = 0;
        const lights = gw.points === false ? null : ctx.lights, win = Math.max(4, num(gw.window, 10 * UK)), ramped = ctx.pointRampFrame === ctx.frame;
        if (lights) {
          for (let i = 0; i < lights.length && nl < GLOW_LIGHTS; i++) {
            const l = lights[i];
            if (l.kind !== 1 || /** @type {any} */ (l).soft || !(l.intensity > 0) || l.x < -48 || l.y < -48 || l.x > W + 48 || l.y > H + 48) continue;
            const o = nl * 4, rs = Math.min(2.5, Math.max(0.5, l.radius / 96));
            // × l.ramp: the composite's arrival of a light that has just come on (absent = 1)
            UG.u_win[o] = l.x; UG.u_win[o + 1] = l.y; UG.u_win[o + 2] = win * rs; UG.u_win[o + 3] = Math.min(1, l.intensity) * (ramped && typeof l.ramp === 'number' ? l.ramp : 1);
            nl++;
          }
        }
        UG.u_winN = nl;
        if (lights && nl === 0) glowP[2] = 0;              // no point light in view: no glow, no pass
        else { l3g.bind(); pGlow.use(); pGlow.set(UG); drawFullscreen(gl); }
      }

      // combine at L1 size
      const tight = Math.max(0, num(b.tight, 1.4));
      UC.u_w[0] = intensity * tight * 0.6; UC.u_w[1] = intensity * tight * 0.9; UC.u_w[2] = intensity * halo * HALO_GAIN;
      comb.bind(); pCombine.use(); pCombine.set(UC); drawFullscreen(gl);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);

      // resolve to the buffer grid
      const quant = Math.max(0, num(b.quant, 0.05));
      US.u_src.tex = comb.tex[0]; US.u_srcTexel = t1; US.u_anchor[0] = ax; US.u_anchor[1] = ay;
      UR2.u_addGlow = quant > 0 && qt ? 0 : 1;
      out.bind(); pResolve.use(); pResolve.set(UR2); drawFullscreen(gl);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
      // flat levels, remembered per world pixel (see QUANT_FS)
      ctx.bloomQuantized = false;
      if (quant > 0 && qt) {
        const cur = qt[qi], prev = qt[1 - qi];
        const dx = cx - qCamX, dy = cy - qCamY, fresh = !(Math.abs(dx) <= 64 && Math.abs(dy) <= 64);
        UQ.u_prev.tex = prev.tex[1];
        UQ.u_shift[0] = fresh ? 10000 : dx; UQ.u_shift[1] = fresh ? 0 : dy;
        UQ.u_q[0] = quant; UQ.u_q[1] = Math.min(0.45, Math.max(0, num(b.hyst, 0.2))); UQ.u_q[2] = num(b.half, 0) > 0 ? 1 : 0;
        // layer-anchored dither of the level edges and of the lights' glow; needs the scroll classes
        const cls = ctx.cls;
        UQ.u_gAux.tex = ctx.gAux;
        UQ.u_dw[0] = cls ? Math.min(1, Math.max(0, num(b.ditherFar, 0))) : 0; UQ.u_dw[1] = cls ? Math.min(1, Math.max(0, num(b.dither, 0))) : 0;
        UQ.u_dw[2] = cls && glowP[2] > 0 ? Math.max(0, num(gw.step, 0)) : 0; UQ.u_dw[3] = FAR_ZB;
        UQ.u_gsd = Math.min(1, Math.max(0, num(gw.stepDither, 0)));
        if (cls) {
          UQ.u_clsAnchor = cls.anchor; UQ.u_clsZ = cls.z; UQ.u_clsWorld = cls.world; UQ.u_clsSky = cls.sky; UQ.u_clsCount = cls.count;
        }
        cur.bind(); pQuant.use(); pQuant.set(UQ); drawFullscreen(gl);
        qCamX = cx; qCamY = cy; qi = 1 - qi;
        ctx.bloomQuantized = true;
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return cur.tex[0];
      }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return out.tex[0];
    },
    /**
     * Forget the remembered levels: the next frame chooses them from its own content. The renderer
     * calls it with the GI history reset (settle(), a new scene), so a settled capture does not depend on the
     * camera path that led to it.
     */
    resetHistory() { qCamX = NaN; qCamY = NaN; },
    dispose() {
      for (const t of [l1, l2, l3, l3g, comb, out]) t.dispose();
      if (qt) for (const t of qt) t.dispose();
      for (const p of [pExtract, pDown, pDownBlur, pCombine, pResolve, pQuant, pGlow]) gl.deleteProgram(p.program);
    },
  };
}

const EMPTY = Object.freeze({});
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
