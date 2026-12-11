// @ts-check
// Shafts pass — volumetric god rays at half resolution (LINEAR upsample in the composite).
// Light-pass contract (renderer.js LIGHT PASSES): render(ctx) → WebGLTexture; plus the FROZEN LIGHT methods below.
//
//   const shafts = createShaftsPass(gl, caps, { width: BUF_W, height: BUF_H });
//   const tex = shafts.render(ctx);   // (BUF_W/2 × BUF_H/2), RGBA16F (RGBA8 without float targets),
//                                     // LINEAR; rgb = linear in-scattered light, already coloured;
//                                     // a = raw light amount before colour/beam structure.
//   composite: hdr += texture(shafts, bufUv).rgb * smoothstep(zNear, zFar, z)
//
// How it works
// 1. MASK (half res, world-anchored to even pixels so play-plane edges do not shimmer when the
//    camera scrolls): per pixel a source term S and an extinction K.
//      sky / backdrop (z >= zFar)      S = sky-glow weight, K = 1/sourceDepth  (an emissive slab)
//      far layers (zNear < z < zFar)   S = farGain·r²·glow,  K = kOcc·mid·(1-r)² (r = depth ramp; most of
//                                      the volume is in front of them, so they only dim the rays)
//      play plane (z <= zNear)         S = 0,               K = kOcc           (occluder)
//      framing fg (z < zFrame)         S = 0,               K = 0              (ignored)
// 2. MARCH from every pixel toward the light, accumulating  L = Σ S·T·decay^t  with ordered
//    transmittance T = Π exp(-K·δ)  — the GPU Gems 3 post-process with real occlusion order, so
//    thick things cut the light and thin things (ladders, cables) only soften it. It is done as 3
//    hierarchical passes of N taps (interval merging: L = L₀ + T₀·L₁, T = T₀·T₁), which is exact
//    along a ray and gives N³ effective samples for 3N fetches: no stepping ghosts, no jitter.
//    The two merge passes read their segments from mip levels chosen by distance (a cone), so the
//    shadow an occluder cuts into the light is crisp next to it and widens with distance (`softness`).
//    RADIAL mode: rays converge on env.shafts.origin (normalised screen units, may be off-screen)
//    → fanning rays. PARALLEL mode: constant direction env.shafts.dir.
// 3. SHADE (in the last march pass): colour × intensity × beam structure. Beams are 1D noise of
//    the lateral coordinate (angle around the origin, or distance across the direction), three
//    octaves drifting at different speeds, so the light breaks into soft beams of varying width;
//    plus low-frequency dust density and faint twinkling motes. Nothing here is high-frequency:
//    the result survives the palette snap as clean bands.
//
// LightEnv fields read (all optional):
//   env.shafts.enabled      true when env.shafts is given (no block = no shafts)
//   env.shafts.origin       —            [x,y] normalised screen units → RADIAL mode
//   env.shafts.dir          env.sun.dir  direction the light TRAVELS → PARALLEL mode (used when no origin)
//   env.shafts.mode         auto         'radial' | 'parallel' to force
//   env.shafts.color        [1,1,1]      linear rgb
//   env.shafts.intensity    0.75         1.0 adds 0.4 × color where the light is unobstructed (sky seen through
//                                        a gap ≥ ~2 × sourceDepth); typical 0.5 … 2.5
//   env.shafts.decay        0.985        attenuation per 1/32 of the buffer height travelled
//   env.shafts.density      1.5          march reach in buffer heights
//   env.shafts.samples      512|216|125  effective samples along a ray (high|med|low); taps/pass = ∛samples
//   env.shafts.zNear        0.50         geometry nearer than this fully occludes
//   env.shafts.zFar         0.95         depth at/after which a pixel is a light source (sky/backdrop)
//   env.shafts.zFrame       0.20         foreground nearer than this neither emits nor occludes
//   env.shafts.occlusion    0.4          0 = nothing blocks … 1 = 1 px of geometry blocks hard
//   env.shafts.midOcclusion 0.15         how strongly layers inside the volume (zNear..zFar) block, × occlusion
//   env.shafts.softness     0.4          penumbra: px of blur per px of distance behind an occluder (0 = crisp)
//   env.shafts.sourceDepth  20           px of sky along a ray that give ~63 % of full brightness
//   env.shafts.farGain      0.9          how much far layers act as (dim) sources (0 for interiors)
//   env.shafts.glowWeight   1            0 = every sky pixel emits equally … 1 = weighted by the sky glow
//   env.shafts.source       env.sky.glow {x,y,radius,radiusY,power} of the bright region (x,y normalised; radii
//                                        in buffer heights; radiusY defaults to radius — a large radiusY makes
//                                        the well a column; weight = exp(-(d²)^power): power 1 =
//                                        gaussian, 2 = flat-topped with steeper sides); no glow at all → uniform sky
//   env.shafts.sources      —            optional extra sources [{x | worldX, y | worldY, radius, radiusY, weight}] (the
//                                        first TWO are used: with env.well that is three wells, e.g. one per sky gap of
//                                        a three-screen scene); worldX / worldY are positions on the sky layer like env.well
//   env.well                —            { x: px on the sky layer, y?: px, parallax: 0.25 }: when present
//                                        the main source x is (well.x − floor(cam.x·parallax)) / view width every frame and
//                                        the beam pattern is anchored to the same layer — the well stays in the world.
//                                        With y the source is fixed vertically too (source.y is added to it): use it in
//                                        scenes that scroll vertically, where a source at the top of the SCREEN has no
//                                        place in the world and the frozen light can only keep its average
//   env.shafts.skyLum       0            >0 additionally weights sources by gAlbedo luminance
//   env.shafts.streak       {}           { scale: 36 px beam width at screen centre (or count: beams
//                                        across the screen width), contrast: 0.26, speed: 0 px/s, parallax: 0.1,
//                                        sway: 0 px + swayPeriod: 24 s (the pattern rocks instead of drifting),
//                                        breathe: 0 (per-beam brightness ± this, period breathePeriod: 6.5 s) }
//   env.shafts.noise        0            dust density variation along the beams
//   env.shafts.motes        0            dust-mote sparkle (0 = off)
//   env.shafts.fps          12           beam animation is stepped at this rate (0 = continuous)
//   env.shafts.anchor       'world'      'world' | 'screen': what the half-res grid is locked to (see render)
// Side channel for the composite (which quantises the haze at full resolution when env.shafts.levels > 0):
// ctx.shaftBeam = Float32Array [on, 1/scale, phase0, phase1, phase2, toL.x, toL.y, originX, originY, radial,
//                               refRadius, breatheAmp, breathePhase] — the beam pattern of this frame, so the
// composite can evaluate the binary beam mask per full-res pixel instead of thresholding the half-res one.
// ctx fields read: gAux, gAlbedo (only when skyLum > 0), camera, time, quality.

//
// FROZEN LIGHT (rigid background). Everything above is computed from the SCREEN: the sources are the
// sky pixels the nearer layers happen to leave visible, the occluders are layers that scroll at different rates,
// so the result re-forms with every pixel of camera travel. In a scrolling scene the renderer therefore does NOT
// run this pass per frame. It runs it once per scene (renderer.js freezeLight) over the static scene (baked layers,
// no Batch) at a row of cameras along the scene, and accumulates every render into one texture PER SCROLL LAYER, each
// shifted by that layer's own scroll (freezeBegin / freezeAdd / freezeEnd below). The result, for every pixel of
// every layer, is the AVERAGE light that pixel receives over all the cameras that show it: a fixed picture in the
// layer's own pixels. What is anchored to a layer survives the average (the wells and their shape on the far
// layer); what slides across it (shadows cut by layers of another parallax) becomes a soft even dimming instead
// of a shape that re-forms. A scene that does not scroll has one camera, so its frozen light IS the pass's output.
// PEAKS: a plain average loses the brightest light wherever the source is not anchored to the layer (a well seen
// on a nearer layer, a source hung from the top of the screen in a tall scene, a play-plane window seen on the far
// layers). So the MAXIMUM over the same cameras is accumulated beside the mean and each band is resolved as
// mix(mean, max, peak · steadiness): env.shafts.peak for the far group, env.shafts.peakNear for the other layers
// (0 = the average, 1 = the brightest light any camera gives the pixel); steadiness = smoothstep(peakRange,
// mean / max) keeps the peak for pixels that are lit at most cameras and the low average for those the light
// only brushes past, so a well does not spread over everything it ever crosses. Still a fixed picture per layer.
// Time-driven terms (sway, breathe, drift, motes, dust) are frozen at t = 0. The bands of all layers are stacked
// in one atlas (2 clear texels between them); the composite reads band k at (layer px + 1.5) / 2 texels.

import { createProgram, createTarget, drawFullscreen, hdrFormat, FULLSCREEN_VS } from '../gl.js';
import { envPeriod, envDrift } from '../lightenv.js';
import { unitOf } from '../../core/scale.js';

const SAMPLES = { high: 512, med: 216, low: 125 };
const KMAX = 1.0;
const GAIN = 0.4;   // radiance added per unit of env.shafts.intensity at full, unobstructed light

const HASH_GLSL = /* glsl */`
uint hashu(ivec2 p) {
  uint h = (uint(p.x) * 0x27d4eb2du) ^ (uint(p.y) * 0x165667b1u);
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15;
  return h;
}
float h21(ivec2 p) { return float(hashu(p) >> 8) * (1.0 / 16777216.0); }
float vnoise1(float x) {
  float i = floor(x), u = x - i; u = u * u * (3.0 - 2.0 * u);
  return mix(h21(ivec2(int(i), 77)), h21(ivec2(int(i) + 1, 77)), u);
}
float vnoise2(vec2 p) {
  ivec2 i = ivec2(floor(p)); vec2 u = fract(p); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(h21(i), h21(i + ivec2(1, 0)), u.x), mix(h21(i + ivec2(0, 1)), h21(i + ivec2(1, 1)), u.x), u.y);
}`;

const MASK_FS = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D u_gAux;
uniform sampler2D u_gAlbedo;
uniform ivec2 u_anchor;      // world-anchoring offset (0/1 per axis)
uniform vec4  u_z;           // x zNear, y zFar, z zFrame, w farGain
uniform vec4  u_glow;        // xy centre (buffer px), z 1/radius x (px), w glow weight
uniform vec4  u_glowB;       // x 1/radius y (px), y weight of source 2 (0 = none), zw centre of source 2 (buffer px)
uniform vec2  u_glowC;       // source 2: 1/radius x, 1/radius y
uniform vec4  u_glowD;       // source 3 (a third sky gap): x weight (0 = none), yz centre (buffer px)
uniform vec2  u_glowE;       // source 3: 1/radius x, 1/radius y
uniform float u_glowPow;     // exponent on d²: 1 = gaussian, 2 = flat-topped with steeper sides
uniform vec4  u_k;           // x kOcc, y kSky, z skyLum, w 1/KMAX
uniform float u_midOcc;      // extinction scale of layers inside the volume
out vec4 o_color;
void main() {
  ivec2 size = textureSize(u_gAux, 0);
  ivec2 base = ivec2(gl_FragCoord.xy) * 2 - u_anchor;
  float S = 0.0, K = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    ivec2 p = clamp(base + ivec2(i, j), ivec2(0), size - 1);
    float z = texelFetch(u_gAux, p, 0).r;
    if (z < 0.002) z = 1.0;                                   // empty = sky
    vec2 d = (vec2(p) + 0.5 - u_glow.xy) * vec2(u_glow.z, u_glowB.x);
    float gs = exp(-pow(dot(d, d), u_glowPow));
    if (u_glowB.y > 0.0) { vec2 d2 = (vec2(p) + 0.5 - u_glowB.zw) * u_glowC; gs = min(gs + u_glowB.y * exp(-dot(d2, d2)), 1.0); }
    if (u_glowD.x > 0.0) { vec2 d3 = (vec2(p) + 0.5 - u_glowD.yz) * u_glowE; gs = min(gs + u_glowD.x * exp(-dot(d3, d3)), 1.0); }
    float g = mix(1.0, gs, u_glow.w);
    if (u_k.z > 0.0) {
      vec3 a = texelFetch(u_gAlbedo, p, 0).rgb;
      g *= mix(1.0, dot(a * a, vec3(0.2126, 0.7152, 0.0722)), u_k.z);
    }
    if (z >= u_z.y) { S += g; K += u_k.y; }
    else if (z > u_z.x) {
      float r = (z - u_z.x) / (u_z.y - u_z.x);
      S += g * u_z.w * r * r; K += u_k.x * u_midOcc * (1.0 - r) * (1.0 - r);
    } else if (z >= u_z.z) { K += u_k.x; }
  }
  o_color = vec4(S * 0.25, sqrt(K * 0.25 * u_k.w), 0.0, 1.0);
}`;

/** @param {number} taps @param {0|1|2} stage 0 = first (reads the mask), 1 = merge, 2 = merge + shade */
const marchFS = (taps, stage) => /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define TAPS ${taps}
uniform sampler2D u_src;      // mask (stage 0) or (L, T) of the previous stage
uniform vec2  u_srcTexel;     // 1 / size of the anchored half-res textures
uniform vec2  u_anchor;       // world-anchoring offset of those textures (buffer px)
uniform vec2  u_fragOff;      // buffer px = gl_FragCoord.xy * 2 + u_fragOff
uniform vec3  u_light;        // radial: xy = origin (buffer px), z = 1 · parallel: xy = unit vector toward the light, z = 0
uniform vec4  u_march;        // x step (px), y decay per tap, z emission per tap (stage 0), w KMAX
uniform float u_soft;         // penumbra: cone width per px of distance (stages 1, 2 read mips)
${stage === 2 ? /* glsl */`
uniform vec3  u_color;        // colour × intensity
uniform vec4  u_streak;       // x 1/scale, y contrast, z dust amount, w motes amount
uniform vec4  u_phase;        // xyz = beam octave phases, w = dust phase
uniform vec4  u_ref;          // x reference radius (px), yz = lateral origin of the beam pattern (px), w time (s)
uniform vec2  u_breathe;      // x amplitude, y phase (2π t / period)
uniform vec2  u_camera;
${HASH_GLSL}` : ''}
out vec4 o_color;
void main() {
  vec2 bufPx = gl_FragCoord.xy * 2.0 + u_fragOff;
  vec2 toL; float maxT;
  if (u_light.z > 0.5) { vec2 d = u_light.xy - bufPx; maxT = length(d); toL = d / max(maxT, 1.0e-3); }
  else { toL = u_light.xy; maxT = 1.0e9; }
  float L = 0.0, T = 1.0, w = 1.0;
  for (int j = 0; j < TAPS; j++) {
    float t = (float(j)${stage === 0 ? ' + 0.5' : ''}) * u_march.x;
    if (t > maxT) break;
${stage === 0 ? /* glsl */`
    vec4 s = textureLod(u_src, (bufPx + toL * t + u_anchor) * 0.5 * u_srcTexel, 0.0);` : /* glsl */`
    // cone: segments farther from the pixel are read from a wider footprint (mip) → penumbrae widen with distance
    float lod = j == 0 ? 0.0 : log2(max(u_soft * (t + 0.5 * u_march.x), 1.0));
    vec4 s = textureLod(u_src, (bufPx + toL * t + u_anchor) * 0.5 * u_srcTexel, lod);`}
${stage === 0 ? /* glsl */`
    L += T * w * s.r * u_march.z;
    T *= exp(-s.g * s.g * u_march.w * u_march.x);` : /* glsl */`
    L += T * w * s.r;
    T *= s.g;`}
    w *= u_march.y;
  }
${stage === 2 ? /* glsl */`
  // ---- beam structure: 1D noise of the lateral coordinate (constant along each ray)
  float a, r;
  if (u_light.z > 0.5) { vec2 rel = bufPx - u_light.xy; r = length(rel); a = atan(rel.x, rel.y) * u_ref.x; }
  else { vec2 rel = bufPx - u_ref.yz; a = dot(rel, vec2(-toL.y, toL.x)); r = 400.0 - dot(rel, toL); }
  a *= u_streak.x;
  float b = 0.46 * vnoise1(a + u_phase.x) + 0.24 * vnoise1(a * 2.37 + u_phase.y) + 0.30 * vnoise1(a * 0.41 + u_phase.z);
  float beam = smoothstep(0.30, 0.70, b);
  float f = 1.0 + u_streak.y * (beam * 2.0 - 1.0);
  // per-beam breathing: same slow period everywhere, phase varies smoothly across the beams
  if (u_breathe.x > 0.0) f *= 1.0 + u_breathe.x * sin(u_breathe.y + 12.566 * vnoise1(a * 0.37 + 5.3));
  // ---- dust density: very low frequency, sliding slowly down the beams
  f *= 1.0 + u_streak.z * (vnoise2(vec2(a * 0.7 + 9.0, r * 0.009 - u_phase.w)) - 0.5) * 1.6;
  // ---- motes: sparse soft specks that twinkle inside the light
  float m = 0.0;
  if (u_streak.w > 0.0) {
    vec2 mp = (bufPx + u_camera * 0.6 + vec2(sin(u_ref.w * 0.23) * 3.0, -u_ref.w * 1.6)) / 11.0;
    ivec2 ci = ivec2(floor(mp)); float hs = h21(ci);
    if (hs < 0.28) {
      vec2 c = 0.2 + 0.6 * vec2(h21(ci + ivec2(13, 57)), h21(ci + ivec2(91, 7)));
      float tw = 0.5 + 0.5 * sin(u_ref.w * (0.7 + hs * 7.0) + hs * 140.0);
      m = smoothstep(1.7, 0.4, length(fract(mp) - c) * 11.0) * tw * tw * tw * u_streak.w * 3.0;
    }
  }
  o_color = vec4(u_color * max(L * (f + m), 0.0), L);` : /* glsl */`
  o_color = vec4(L, T, 0.0, 1.0);`}
}`;

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number }} size   buffer size (BUF_W × BUF_H)
 */
export function createShaftsPass(gl, caps, size) {
  const W = size.width, H = size.height;
  const UK = unitOf(/** @type {any} */ (size).viewWidth || size.width - 2, /** @type {any} */ (size).viewHeight || size.height - 2);   // px defaults scale with the VIEW (core/scale.js), not the buffer
  const ow = Math.ceil(W / 2), oh = Math.ceil(H / 2);       // output: plain half res
  const aw = ow + 1, ah = oh + 1;                           // world-anchored intermediates
  const hdr = hdrFormat(gl, caps);
  const lin = { filter: gl.LINEAR };
  const mask = createTarget(gl, { width: aw, height: ah, attachments: [lin] });
  const tA = createTarget(gl, { width: aw, height: ah, attachments: [{ ...hdr, ...lin }] });
  const tB = createTarget(gl, { width: aw, height: ah, attachments: [{ ...hdr, ...lin }] });
  for (const t of [tA, tB]) {                               // trilinear: later stages read blurred mips
    gl.bindTexture(gl.TEXTURE_2D, t.tex[0]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  const out = createTarget(gl, { width: ow, height: oh, attachments: [{ ...hdr, ...lin }] });

  const maskProg = createProgram(gl, FULLSCREEN_VS, MASK_FS, 'shafts.mask');
  /** @type {Record<number, import('../gl.js').Program[]>} */
  const marchProgs = {};
  const programsFor = (taps) => marchProgs[taps] || (marchProgs[taps] = [0, 1, 2].map(
    (s) => createProgram(gl, FULLSCREEN_VS, marchFS(taps, /** @type {0|1|2} */ (s)), `shafts.march${s}.${taps}`)));
  let quality = 'high';
  const tapsFor = (samples) => Math.max(3, Math.min(12, Math.round(Math.cbrt(samples))));
  programsFor(tapsFor(SAMPLES.high));

  // persistent uniform blocks (mutated in place)
  const UM = {
    u_gAux: { tex: /** @type {WebGLTexture|null} */ (null), unit: 0 },
    u_gAlbedo: { tex: /** @type {WebGLTexture|null} */ (null), unit: 1 },
    u_anchor: new Int32Array(2), u_z: new Float32Array(4), u_glow: new Float32Array(4), u_k: new Float32Array(4), u_midOcc: 0.15,
    u_glowB: new Float32Array(4), u_glowC: new Float32Array(2), u_glowD: new Float32Array(4), u_glowE: new Float32Array(2), u_glowPow: 1,
  };
  const UR = {
    u_src: { tex: /** @type {WebGLTexture|null} */ (null), unit: 0 },
    u_srcTexel: new Float32Array([1 / aw, 1 / ah]), u_anchor: new Float32Array(2), u_fragOff: new Float32Array(2),
    u_light: new Float32Array(3), u_march: new Float32Array(4), u_soft: 0,
    u_color: new Float32Array(3), u_streak: new Float32Array(4), u_phase: new Float32Array(4),
    u_ref: new Float32Array(4), u_camera: new Float32Array(2), u_breathe: new Float32Array(2),
  };

  const beam = new Float32Array(13);   // ctx.shaftBeam (see the header)
  /** @type {import('../gl.js').Target|null} frozen light atlas (same format as `out`) */
  let frozen = null;
  /** @type {import('../gl.js').Target|null} sum + coverage count while freezing */
  let frzAcc = null;
  /** @type {import('../gl.js').Target|null} maximum over the cameras while freezing */
  let frzMaxT = null;
  /** @type {import('../gl.js').Program|null} */ let frzMaxP = null;
  /** @type {import('../gl.js').Program|null} */ let frzAdd = null;
  /** @type {import('../gl.js').Program|null} */ let frzEnd = null;
  /** @type {Array<{ y: number, w: number, h: number }>} */ let frzBands = [];

  return {
    /** @param {any} ctx PassContext @returns {WebGLTexture} rgb = linear in-scattered light (already coloured) */
    render(ctx) {
      const env = ctx.env || {}, sh = env.shafts || {}, st = sh.streak || {};
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true);
      const intensity = num(sh.intensity, 0.75);
      if (sh.enabled === false || (sh.enabled === undefined && !env.shafts) || intensity <= 0 || !ctx.gAux) {
        beam[0] = 0; ctx.shaftBeam = beam;
        out.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return out.tex[0];
      }
      const cam = ctx.camera, cx = cam ? Math.floor(cam.x) : 0, cy = cam ? Math.floor(cam.y) : 0;
      // 2×2 blocks start on even world pixels ('world': play-plane silhouettes never shimmer) or stay fixed on
      // the screen ('screen': the far layers and the haze, which barely move, are not re-sampled every time the
      // camera crosses a pixel: haze stability under pans)
      const screenAnchor = sh.anchor === 'screen';
      const ax = screenAnchor ? 0 : (cx + 1) & 1, ay = screenAnchor ? 0 : (cy + 1) & 1;
      const time = +ctx.time || 0, fps = num(sh.fps, 12);
      const ts = fps > 0 ? Math.floor(time * fps) / fps : time;

      // ---- 1. mask
      const zNear = num(sh.zNear, 0.50), zFar = Math.max(num(sh.zFar, 0.95), zNear + 0.01);
      const occ = Math.min(1, Math.max(0, num(sh.occlusion, 0.4)));
      const kOcc = occ * occ * KMAX, kSky = Math.min(KMAX, 1 / Math.max(1, num(sh.sourceDepth, 20 * UK)));
      const src = sh.source || (env.sky && env.sky.glow) || null;
      // a light well anchored to the sky layer (same expression as renderer.js resolveEnv)
      const well = env.well && typeof env.well.x === 'number' ? env.well : null;
      const wellPar = well ? num(well.parallax, 0.25) : 0;
      const camFx = ctx.cameraF ? +ctx.cameraF.x || 0 : cx, layerX = well ? Math.floor(camFx * wellPar) : 0;
      // env.well.y / sources[].worldY: the source is also fixed VERTICALLY on the well's layer (tall scenes: a source
      // hung from the top of the screen is at a different place of the world at every camera)
      const camFy = ctx.cameraF ? +ctx.cameraF.y || 0 : cy;
      const wellY = well && typeof well.y === 'number' ? well.y - Math.floor(camFy * wellPar) + 1 : 0;
      UM.u_gAux.tex = ctx.gAux; UM.u_gAlbedo.tex = ctx.gAlbedo || ctx.gAux;
      UM.u_anchor[0] = ax; UM.u_anchor[1] = ay;
      UM.u_z[0] = zNear; UM.u_z[1] = zFar; UM.u_z[2] = num(sh.zFrame, 0.20); UM.u_z[3] = Math.max(0, num(sh.farGain, 0.9));
      const srcR = src ? num(src.radius, 0.6) : 0.6;
      UM.u_glow[0] = well ? well.x - layerX + 1 : (src ? num(src.x, 0.5) : 0.5) * W;
      UM.u_glow[1] = wellY + (src ? num(src.y, 0) : 0) * H;
      UM.u_glow[2] = 1 / Math.max(1, srcR * H);
      UM.u_glow[3] = src || well ? Math.min(1, Math.max(0, num(sh.glowWeight, 1))) : 0;
      UM.u_glowB[0] = 1 / Math.max(1, (src ? num(src.radiusY, srcR) : srcR) * H);
      UM.u_glowPow = Math.min(4, Math.max(0.5, src ? num(src.power, 1) : 1));
      const s2 = sh.sources && sh.sources.length ? sh.sources[0] : null;
      if (s2 && UM.u_glow[3] > 0) {
        const r2 = num(s2.radius, 0.3);
        UM.u_glowB[1] = Math.max(0, num(s2.weight, 0.5));
        UM.u_glowB[2] = typeof s2.worldX === 'number' ? s2.worldX - Math.floor(camFx * (wellPar || 0.25)) + 1 : num(s2.x, 0.5) * W;
        UM.u_glowB[3] = typeof s2.worldY === 'number' ? s2.worldY - Math.floor(camFy * (wellPar || 0.25)) + 1 : num(s2.y, 0) * H;
        UM.u_glowC[0] = 1 / Math.max(1, r2 * H); UM.u_glowC[1] = 1 / Math.max(1, num(s2.radiusY, r2) * H);
      } else UM.u_glowB[1] = 0;
      const s3 = sh.sources && sh.sources.length > 1 ? sh.sources[1] : null;
      if (s3 && UM.u_glow[3] > 0) {
        const r3 = num(s3.radius, 0.3);
        UM.u_glowD[0] = Math.max(0, num(s3.weight, 0.5));
        UM.u_glowD[1] = typeof s3.worldX === 'number' ? s3.worldX - Math.floor(camFx * (wellPar || 0.25)) + 1 : num(s3.x, 0.5) * W;
        UM.u_glowD[2] = typeof s3.worldY === 'number' ? s3.worldY - Math.floor(camFy * (wellPar || 0.25)) + 1 : num(s3.y, 0) * H;
        UM.u_glowE[0] = 1 / Math.max(1, r3 * H); UM.u_glowE[1] = 1 / Math.max(1, num(s3.radiusY, r3) * H);
      } else UM.u_glowD[0] = 0;
      UM.u_k[0] = kOcc; UM.u_k[1] = kSky; UM.u_k[2] = ctx.gAlbedo ? Math.max(0, num(sh.skyLum, 0)) : 0; UM.u_k[3] = 1 / KMAX;
      UM.u_midOcc = Math.max(0, num(sh.midOcclusion, 0.15));
      mask.bind(); maskProg.use(); maskProg.set(UM); drawFullscreen(gl);

      // ---- 2. hierarchical march
      const taps = tapsFor(num(sh.samples, SAMPLES[ctx.quality] || SAMPLES[quality] || SAMPLES.high));
      const progs = programsFor(taps);
      const reach = Math.max(8, num(sh.density, 1.5) * H);
      const delta = reach / (taps * taps * taps);
      const lnDecayPx = Math.log(Math.min(1, Math.max(0.5, num(sh.decay, 0.985)))) * 32 / H;
      const radial = sh.mode ? sh.mode === 'radial' : !!sh.origin;
      if (radial) {
        const o = sh.origin || DEFAULT_ORIGIN;
        UR.u_light[0] = num(o[0], 0.5) * W; UR.u_light[1] = num(o[1], -0.35) * H; UR.u_light[2] = 1;
      } else {
        const d = sh.dir || (env.sun && env.sun.dir) || DEFAULT_DIR;
        let dx = +d[0] || 0, dy = +d[1] || 0; const dl = Math.hypot(dx, dy);
        if (dl < 1e-6) { dx = 0; dy = 1; } else { dx /= dl; dy /= dl; }
        UR.u_light[0] = -dx; UR.u_light[1] = -dy; UR.u_light[2] = 0;
      }
      UR.u_anchor[0] = ax; UR.u_anchor[1] = ay;
      // ---- 3. shading parameters (used by the last stage)
      const col = sh.color || DEFAULT_COLOR;
      const gain = intensity * GAIN;
      UR.u_color[0] = num(col[0], 1) * gain; UR.u_color[1] = num(col[1], 1) * gain; UR.u_color[2] = num(col[2], 1) * gain;
      const scale = Math.max(3, st.count > 0 ? W / st.count : num(st.scale, 36 * UK));
      UR.u_streak[0] = 1 / scale; UR.u_streak[1] = Math.min(1, Math.max(0, num(st.contrast, 0.26)));
      UR.u_streak[2] = Math.max(0, num(sh.noise, 0)); UR.u_streak[3] = Math.max(0, num(sh.motes, 0));
      // drift: the three octaves slide apart at `speed`; sway: the whole pattern rocks ±sway px and keeps its shape
      const adv = (envDrift(env, num(st.speed, 0)) * ts) / scale + (well ? 0 : (cx * num(st.parallax, 0.1)) / scale);
      const sway = num(st.sway, 0) > 0 ? (num(st.sway, 0) * Math.sin((6.2831853 * time) / Math.max(1, envPeriod(env, num(st.swayPeriod, 24))))) / scale : 0;
      UR.u_phase[0] = adv + sway + 3.7; UR.u_phase[1] = -adv * 1.7 + sway * 2.37 + 31.7; UR.u_phase[2] = adv * 0.45 + sway * 0.41 + 7.3;
      UR.u_phase[3] = envDrift(env, ts * 0.06);   // (noise / motes drift; held under env.loop)
      UR.u_ref[0] = radial ? Math.max(60, Math.hypot(UR.u_light[0] - W / 2, UR.u_light[1] - H / 2)) : 1;
      // with a well the beams are measured from the well itself, so they scroll with the sky layer
      UR.u_ref[1] = well ? UM.u_glow[0] : W / 2; UR.u_ref[2] = H / 2; UR.u_ref[3] = time;
      UR.u_breathe[0] = Math.max(0, num(st.breathe, 0)); UR.u_breathe[1] = (6.2831853 * time) / Math.max(0.5, envPeriod(env, num(st.breathePeriod, 6.5)));
      beam[0] = 1; beam[1] = UR.u_streak[0]; beam[2] = UR.u_phase[0]; beam[3] = UR.u_phase[1]; beam[4] = UR.u_phase[2];
      beam[5] = UR.u_light[0]; beam[6] = UR.u_light[1]; beam[7] = UR.u_ref[1]; beam[8] = UR.u_ref[2]; beam[9] = UR.u_light[2];
      beam[10] = UR.u_ref[0]; beam[11] = UR.u_breathe[0]; beam[12] = UR.u_breathe[1];
      ctx.shaftBeam = beam;
      UR.u_camera[0] = cx; UR.u_camera[1] = cy;

      const soft = Math.max(0, num(sh.softness, 0.4));
      UR.u_soft = soft;
      let step = delta;
      for (let s = 0; s < 3; s++) {
        const dst = s === 0 ? tA : s === 1 ? tB : out;
        UR.u_src.tex = s === 0 ? mask.tex[0] : s === 1 ? tA.tex[0] : tB.tex[0];
        UR.u_fragOff[0] = s === 2 ? 0 : -ax; UR.u_fragOff[1] = s === 2 ? 0 : -ay;
        UR.u_march[0] = step; UR.u_march[1] = Math.exp(lnDecayPx * step);
        UR.u_march[2] = 1 - Math.exp(-kSky * delta); UR.u_march[3] = KMAX;
        dst.bind(); progs[s].use(); progs[s].set(UR); drawFullscreen(gl);
        if (s < 2 && soft > 0) { gl.bindTexture(gl.TEXTURE_2D, dst.tex[0]); gl.generateMipmap(gl.TEXTURE_2D); }
        step *= taps;
      }
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return out.tex[0];
    },
    /** half-res size of one render (what freezeAdd accumulates) */
    outWidth: ow, outHeight: oh,
    /** false: no float targets — the average cannot be accumulated; the renderer keeps the per-frame pass */
    canFreeze: !!caps.floatTargets,
    /**
     * Start a frozen light atlas: one band per layer, bands[k] = { w, h } in half-res texels, stacked top to
     * bottom. Returns the y offset (texels) of every band.
     * @param {Array<{ w: number, h: number }>} bands @returns {number[]}
     */
    freezeBegin(bands) {
      let aw2 = 1, ah2 = 0; const ys = [];
      for (const b of bands) { ys.push(ah2); aw2 = Math.max(aw2, b.w); ah2 += b.h + FRZ_GAP; }
      ah2 = Math.max(1, ah2);
      if (!frozen || frozen.width !== aw2 || frozen.height !== ah2) {
        if (frozen) frozen.dispose();
        frozen = createTarget(gl, { width: aw2, height: ah2, attachments: [{ ...hdr, ...lin }] });
      }
      // the scratch (sum + count, maximum) only lives while a freeze is being built: freezeRelease() drops it
      if (!frzAcc || frzAcc.width !== aw2 || frzAcc.height !== ah2) {
        if (frzAcc) frzAcc.dispose();
        frzAcc = createTarget(gl, { width: aw2, height: ah2, attachments: [{ ...hdr }, { ...hdr }] });
      }
      if (!frzMaxT || frzMaxT.width !== aw2 || frzMaxT.height !== ah2) {
        if (frzMaxT) frzMaxT.dispose();
        frzMaxT = createTarget(gl, { width: aw2, height: ah2, attachments: [{ ...hdr }] });
      }
      if (!frzAdd) {
        frzAdd = createProgram(gl, FULLSCREEN_VS, FRZ_ADD_FS, 'shafts.freezeAdd');
        frzMaxP = createProgram(gl, FULLSCREEN_VS, FRZ_MAX_FS, 'shafts.freezeMax');
        frzEnd = createProgram(gl, FULLSCREEN_VS, FRZ_END_FS, 'shafts.freezeEnd');
      }
      frzBands = bands.map((b, k) => ({ y: ys[k], w: b.w, h: b.h }));
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      /** @type {import('../gl.js').Target} */ (frzAcc).bind(); gl.clear(gl.COLOR_BUFFER_BIT);
      /** @type {import('../gl.js').Target} */ (frzMaxT).bind(); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return ys;
    },
    /**
     * Add the last render() to band k, shifted by (sx, sy) texels (the layer's scroll at that camera / 2).
     * @param {number} k @param {number} sx @param {number} sy
     */
    freezeAdd(k, sx, sy) {
      const b = frzBands[k];
      if (!frzAcc || !frzAdd || !b) return;
      frzAcc.bind();
      gl.enable(gl.SCISSOR_TEST); gl.scissor(0, b.y, b.w, b.h);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(frzAdd.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, out.tex[0]);
      gl.uniform1i(frzAdd.loc.u_src, 0);
      gl.uniform2i(frzAdd.loc.u_off, sx, b.y + sy);
      drawFullscreen(gl);
      if (frzMaxT && frzMaxP) {                                // the brightest moment of every layer pixel
        frzMaxT.bind();
        gl.scissor(0, b.y, b.w, b.h);
        gl.blendEquation(gl.MAX);
        gl.useProgram(frzMaxP.program);
        gl.uniform1i(frzMaxP.loc.u_src, 0);
        gl.uniform2i(frzMaxP.loc.u_off, sx, b.y + sy);
        drawFullscreen(gl);
        gl.blendEquation(gl.FUNC_ADD);
      }
      gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    /**
     * Resolve the accumulated bands into the frozen texture: band k = mix(mean, max, peaks[k] · steadiness).
     * @param {ArrayLike<number>} [peaks] per band, 0..1 (default 0 = the mean)
     * @param {number} [lo] @param {number} [hi] steadiness ramp (mean / max), default 0.15 … 0.6
     */
    freezeEnd(peaks, lo = 0.15, hi = 0.6) {
      if (!frzAcc || !frozen || !frzEnd || !frzMaxT) return;
      frozen.bind();
      gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(frzEnd.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, frzAcc.tex[0]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, frzAcc.tex[1]);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, frzMaxT.tex[0]);
      gl.uniform1i(frzEnd.loc.u_sum, 0); gl.uniform1i(frzEnd.loc.u_cnt, 1); gl.uniform1i(frzEnd.loc.u_max, 2);
      gl.uniform2f(frzEnd.loc.u_range, lo, Math.max(hi, lo + 1e-3));
      gl.enable(gl.SCISSOR_TEST);
      for (let k = 0; k < frzBands.length; k++) {
        const b = frzBands[k];
        gl.scissor(0, b.y, b.w, b.h);
        gl.uniform1f(frzEnd.loc.u_peak, peaks ? Math.min(1, Math.max(0, +peaks[k] || 0)) : 0);
        drawFullscreen(gl);
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    /**
     * Drop the scratch of the last freeze (three atlas-size float textures: 10–16 MB in a three-screen scene). The
     * frozen atlas itself stays. Called by the renderer once a freeze is complete; the
     * next freezeBegin() allocates it again.
     */
    freezeRelease() {
      if (frzAcc) { frzAcc.dispose(); frzAcc = null; }
      if (frzMaxT) { frzMaxT.dispose(); frzMaxT = null; }
      frzBands = [];
    },
    /** the frozen light atlas (null before the first freeze) */
    get frozenTexture() { return frozen ? frozen.tex[0] : null; },
    get frozenWidth() { return frozen ? frozen.width : 0; },
    get frozenHeight() { return frozen ? frozen.height : 0; },
    /** @param {'high'|'med'|'low'} q default quality when ctx.quality is absent */
    setQuality(q) { quality = q in SAMPLES ? q : 'high'; programsFor(tapsFor(SAMPLES[quality])); },
    /** Debug: the half-res source/extinction mask of the last frame (r = source, g = sqrt(extinction)). */
    get maskTexture() { return mask.tex[0]; },
    dispose() {
      mask.dispose(); tA.dispose(); tB.dispose(); out.dispose();
      if (frozen) { frozen.dispose(); frozen = null; }
      if (frzAcc) { frzAcc.dispose(); frzAcc = null; }
      if (frzMaxT) { frzMaxT.dispose(); frzMaxT = null; }
      if (frzMaxP) gl.deleteProgram(frzMaxP.program);
      if (frzAdd) gl.deleteProgram(frzAdd.program);
      if (frzEnd) gl.deleteProgram(frzEnd.program);
      gl.deleteProgram(maskProg.program);
      for (const k in marchProgs) for (const p of marchProgs[k]) gl.deleteProgram(p.program);
    },
  };
}

/** freeze: add one render (texelFetch, shifted) to the sum + coverage count of a band */
const FRZ_ADD_FS = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D u_src;
uniform ivec2 u_off;         // atlas texel of the render's texel (0, 0)
layout(location = 0) out vec4 o_sum;
layout(location = 1) out vec4 o_cnt;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) - u_off;
  ivec2 size = textureSize(u_src, 0);
  if (t.x < 0 || t.y < 0 || t.x >= size.x || t.y >= size.y) discard;
  o_sum = texelFetch(u_src, t, 0);
  o_cnt = vec4(1.0);
}`;
/** freeze: the same render into the MAX target (blendEquation MAX) */
const FRZ_MAX_FS = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D u_src;
uniform ivec2 u_off;
out vec4 o_color;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) - u_off;
  ivec2 size = textureSize(u_src, 0);
  if (t.x < 0 || t.y < 0 || t.x >= size.x || t.y >= size.y) discard;
  o_color = texelFetch(u_src, t, 0);
}`;
/** freeze: mix(sum / count, max, peak) */
const FRZ_END_FS = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D u_sum;
uniform sampler2D u_cnt;
uniform sampler2D u_max;
uniform float u_peak;
uniform vec2 u_range;        // share of its cameras a layer pixel must be lit in: below x it keeps the mean, above y the peak
out vec4 o_color;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  float n = texelFetch(u_cnt, t, 0).r;
  vec4 mean = n > 0.5 ? texelFetch(u_sum, t, 0) / n : vec4(0.0);
  vec4 mx = max(texelFetch(u_max, t, 0), mean);
  // mean / max = how steadily this layer pixel is lit over the cameras that show it: a pixel lit at most of them
  // takes its brightest moment, one the light only brushes past keeps the low average (the union stays narrow)
  float r = mx.a > 1.0e-5 ? mean.a / mx.a : 0.0;
  o_color = mix(mean, mx, u_peak * smoothstep(u_range.x, u_range.y, r));
}`;
const FRZ_GAP = 2;

const DEFAULT_ORIGIN = [0.5, -0.35], DEFAULT_DIR = [0.35, 0.94], DEFAULT_COLOR = [1.0, 1.0, 1.0];
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
