// @ts-check
// GI pass — 2D global illumination on the play plane with Radiance Cascades.
// Light-pass contract (renderer.js LIGHT PASSES).   Shaders: ./gi-glsl.js.
//
//   const gi = createGIPass(gl, caps, { width: BUF_W, height: BUF_H });
//   const fluenceTex = gi.render(ctx);   // ctx.scene: rgb = linear emitted radiance, a = occluder
//   gi.directionTex                      // RG16F: mean direction TOWARDS the light (or null)
//   gi.setQuality('high' | 'med' | 'low');  gi.dispose();
//
// INPUT SEMANTICS (ctx.scene, BUF-sized, read with texelFetch)
//   a >= 0.5                solid: blocks light; its rgb is emitted from the surface, plus one
//                           bounce of last frame's light (albedo from ctx.gAlbedo, env.gi.bounce)
//   a <  0.5, rgb > emitMin emitter you can walk through (a glowing cap, a flame, a light disc, a sign):
//                           a medium that EMITS like a surface of opacity clamp(max(rgb)/opaqueAt,
//                           0, 1) per px (a ray through bright pixels sees exactly their radiance,
//                           dim haze is translucent) but ABSORBS the light from behind it only
//                           with the fraction env.gi.emitterOpacity (default 0.1). Emitters of
//                           1-3 px should be of this kind: they are prefiltered and never alias.
//   a <  0 (-1)             the same, on a BACKGROUND layer (extract.js): emits, absorbs nothing
//                           (env.gi.bgOpacity, default 0) - a sign on a background layer does not shadow the play plane.
// CADENCE  (env.gi.cadence, default 2; 1 = everything every frame) A cascade is traced every per[c]-th frame of
//          the schedule (tier definition: `per`, phase `ph`; 'high' and the half-resolution 'med' = [1, 1, 2, 4, 4],
//          staggered so no two slow cascades fall on one frame; env.gi.cadenceFrom = k forces period 2 from
//          cascade k up). A cascade that is not traced keeps its texture; the cascade below reads it through
//          the world-anchored probe index (u_upShift), so a scrolling camera does not disturb it.
//          THE SCHEDULE IS GATED ON CAMERA TRAVEL: what a stale far cascade costs is light that lags the camera, so
//          the slow schedule is for a camera at rest or drifting. A frame whose camera moved `moveAt` px (3) or more
//          since the last one — and the MOVE_HOLD frames after it — uses the tier's `perMove` / `phMove` instead
//          ([1, 1, 1, 2, 2]: cascades 3 and 4 on alternate frames).
//          THE SCHEDULE FOLLOWS ctx.time, not the number of renders: its index advances on a frame whose time
//          advanced and restarts after a leap (time going back, or forward by more than TIME_JUMP = 0.25 s — a
//          stepped tool, a teleport). The frame after a leap retraces every cascade and rebuilds the bounce
//          (JUMP_ITERS runs of the pipeline from an empty history), so it depends on its own content only:
//          `step(120); capture()` gives the same bytes whatever was rendered before. Re-renders at one time (pause,
//          bench, a panning tool) alternate on a sub-index and never move the main one.
// SKY MAP  ctx.skyMap = { tex, x, y, w, h, rev } (renderer, passes/gi-sky.js): the scene's sky light in world space.
//          When it is given the cascades trace with a BLACK sky and the final stage adds env.gi.sky x ctx.skyScale x
//          map at each pixel's world position — a camera move does not change what sky light a play-plane pixel
//          receives (rays that leave the buffer would otherwise return the sky, so walls scrolling out of view would
//          let light in). pass.bakeSky(ctx) is what the map is made from: this pipeline on the static scene the
//          caller rendered (no emitters), sky = 1, no bounce, every cascade, into a target of its own — the live
//          history (output, bounce, schedule) is not touched, only the cascade textures are (the next frame retraces
//          them). 'low' has no map: its crude openness is already a local term.
// TIERS    'high' reads the guard-band scene. 'med' is the same pipeline on 2 px cells, no guard band: HALF_DOWN
//          halves the scene (a block with a solid pixel is solid; the emissive medium is kept exactly through a
//          coverage value), a second instance of this pass (a quarter of the pixels, `cellPx: 2`) runs on it and
//          HALF_UP stretches the result — bilinear fix, so no thin-wall leaks. 'low' evaluates
//          ctx.lights analytically and adds a GLOW POOL for emissive pixels: the scene's emission at half
//          resolution, blurred over 4 / 8 / 16 / 32 px blocks with weights ∝ block size (≈ the 1/d light of a
//          2-3 px emitter; unshadowed; env.gi.lowPool scales it, 0 = off). The renderer keeps the light discs
//          out of the scene on 'low' (pass.lowPool()).
// debug    pass.debug.defineTier(name, def) replaces a tier's definition for an A/B inside one page ·
//          useLegacy(true) = 'high' on the every-other-frame cadence whatever the camera does · taps(): texture taps
//          per cascade of the last traced frame.
//
// MEASURED (Apple M-series laptop GPU, ANGLE/Metal, 642x362)
//   tier  merge     cascades (probe px · rays)                    taps/frame  ms/frame *
//   high  bilinear  5: 1·4, 2·16, 4·64, 8·256, 16·1024             47-57 M    1.6-2.0
//   med   vis       5: 2·4, 4·16, 8·64, 16·256, 32·1024            32 M       0.8-0.9
//   low   analytic  -                                              ~5 M est.  0.15-0.25
//   * back-to-back throughput, every cascade every frame; 6 'high' / 16 'med' passes per frame still hold 60 fps.
//   The staggered schedule traces about 0.65x the taps of tracing every cascade on alternate frames, with an
//   identical settled picture.
//   leaks through a full-height wall, 25 positions: high 0/25 at 1, 2, 3 and 8 px; med 0/25 at
//   8 px, up to 3 % at grazing angles through 1-3 px walls. Error vs the 1/d law around one
//   emitter (ring means, d >= 6 px): high 1.5-2.8 % mean / 5-10 % max for 1-5 px emitters and
//   solid ones; med 1-3 % for 1-3 px emitters, 6 % (5 px) and 17 % (small SOLID emitters).

import { createProgram, createTarget, createTexture, drawFullscreen, FULLSCREEN_VS, hdrFormat } from '../gl.js';
import * as G from './gi-glsl.js';

const UNITS = {
  u_scene: 0, u_albedo: 1, u_prev: 2, u_surf: 3, u_vol: 4, u_seeds: 5, u_field: 6,
  u_upper: 7, u_link: 8, u_c0: 9, u_c0dir: 10, u_fieldL: 11, u_upperDir: 12, u_emit: 13, u_skyMap: 14,
};

/**
 * Cascade tier definitions (override per tier with createGIPass(..., { tiers: { high: {...} } })).
 * s0 = probe spacing of cascade 0 (px) · L0 = cascade-0 interval (px) · n = cascade count (the
 * last one runs to the scene edge) · wide = second emitter prefilter pass · fix = 'bilinear' |
 * 'vis' | 'bilinear:k' (bilinear fix from cascade k up, windows below) | 'bilinear<k' (bilinear
 * fix below cascade k, windows from k up) · overlap = 'vis' interval extension in parent
 * spacings · maxSteps / minStep = per-cascade sphere-trace limits · altFrom = first cascade that
 * is traced only every second frame (see CADENCE in the header; >= n turns it off).
 * sp = probe spacing per cascade in px (default s0·2^c; an upper cascade may be sparser)
 * · per = trace period per cascade in frames (default: 1 below altFrom, 2 from it) · ph = phase
 * of each period (default c & 1) · guard = false: this tier reads the buffer-sized scene even
 * when a guard band exists · reach = 31: jump flood with one pass less (distances saturate at 31 px).
 * perMove / phMove = period and phase per cascade while the camera travels moveAt px (cells) per frame
 * or more (default: per / ph, i.e. no gating) · legacy = true: the schedule counts rendered frames, not time
 * (A/B only).
 */
export const GI_TIERS = {
  // bilinear fix everywhere, classic spacing — so leak probes stay at 0 — on a staggered schedule: of
  // every 4 frames cascade 2 (light from 5-21 px) is traced on two, cascade 3 (21-85 px) on one and cascade 4 (beyond
  // 85 px) on one, never two of them in one frame. The far cascades are the dear ones (ms per FULL trace, fast laptop
  // GPU: c0 0.12, c1 0.22, c2 0.56, c3 1.58, c4 1.05).
  // Not used, and why: cascade 4 every 8th frame (too many play frames differ from every-frame tracing by more
  // than 1 % of pixels), windows for cascade 3 (`fix: 'bilinear<3'`: 1-1.6 % of the light in front of a 1-3 px wall
  // leaks through it) and a sparse top cascade (`sp: [1,2,4,8,32]`: 0.2-0.9 % of the settled picture changes).
  // The 1·1·2·4·4 schedule lags a MOVING camera, so it is the schedule of a camera at rest (`per` / `ph`); at
  // `moveAt` px of camera travel per frame or more the tier is on `perMove` / `phMove` — cascades 3 and 4 on
  // alternate frames (see CADENCE in the header).
  high: { s0: 1, L0: 1, n: 5, wide: false, fix: 'bilinear', overlap: 1.5, per: [1, 1, 2, 4, 4], ph: [0, 0, 1, 0, 2], perMove: [1, 1, 1, 2, 2], phMove: [0, 0, 0, 0, 1], moveAt: 3, maxSteps: [5, 10, 16, 20, 28], minStep: [1, 1, 1.25, 1.5, 1.75] },
  // the middle tier: the SAME pipeline as 'high' run on 2 px cells — the light scene is halved
  // (HALF_DOWN: solid if any pixel is, the emissive medium kept exactly), a second pass instance of a quarter of
  // the pixels runs every stage on it (bilinear fix: no thin-wall leaks), and the result is stretched back. No guard band.
  // Everything costs a quarter, not just the cascades (a 'med' that kept the full-resolution prefilter, flood and
  // final pass would be as dear as 'high').
  // `sub` = the definition the half-resolution instance uses as its 'high'.
  // (its cells are 2 px, so `moveAt: 2` cells is 4 px of camera travel per frame)
  med: { half: true, guard: false, sub: { s0: 1, L0: 1, n: 5, wide: false, fix: 'bilinear', overlap: 1.5, per: [1, 1, 2, 4, 4], ph: [0, 0, 1, 0, 2], perMove: [1, 1, 1, 2, 2], phMove: [0, 0, 0, 0, 1], moveAt: 2, maxSteps: [5, 10, 16, 20, 28], minStep: [1, 1, 1.25, 1.5, 1.75] } },
};
const PAD = 32;   // cascade 0 is padded by 32 px so 5 levels of its mip chain stay aligned to the world
const JFA_STEPS = [1, 32, 16, 8, 4, 2, 1];
const JFA_STEPS_31 = [1, 16, 8, 4, 2, 1];
const JFA_STEPS_LOW = [1, 8, 4, 2, 1];
/** full frames rendered after ctx.sceneStatic turns true before the output is frozen (bounce converges) */
export const STATIC_SETTLE = 12;
/** a step of ctx.time larger than this (seconds; a fixed-step app loop advances a few ticks per frame at most), or a
 *  step backwards, is a leap: the cached cascades and the bounce history describe another moment and are dropped */
const TIME_JUMP = 0.25;
/** full runs of the pipeline on the frame after a leap in time (direct light + JUMP_ITERS − 1 bounces) */
const JUMP_ITERS = 3;
/** low tier: gain of the glow pool around emissive pixels (env.gi.lowPool overrides; 0 = off) */
const LOW_POOL = 1;
/** px of the guard band, from the scene edge inward, over which emission fades in (env.gi.edgeFade overrides) */
const EDGE_FADE = 0;
/** frames the motion schedule (tier `perMove`) is kept after the camera last travelled `moveAt` px in one frame */
const MOVE_HOLD = 6;
/** render() calls after which the targets of a tier that is not in use are released (5 s at 60 fps) */
const FREE_AFTER = 300;
const EMPTY = Object.freeze({});
const ZERO4 = new Float32Array(4);
const mod = (a, n) => ((a % n) + n) % n;

/**
 * @typedef {Object} GIPass
 * @property {(ctx: any) => WebGLTexture} render   returns the fluence texture (see file header)
 * @property {(q: 'high'|'med'|'low') => void} setQuality
 * @property {(q: string) => boolean} wantsGuard   whether that tier reads ctx.sceneWide (the guard-band scene)
 * @property {() => void} resetHistory   forget the bounce history and every cached cascade (scene change, capture)
 * @property {() => void} dispose
 * @property {WebGLTexture|null} directionTex   RG16F: luminance-weighted mean direction towards the
 *   light in buffer space (+x = +fragCoord.x, +y = +fragCoord.y), length = anisotropy 0..1; null
 *   without float targets
 * @property {{ type: 'linear'|'sqrt', range: number }} encoding   how to decode the returned rgb
 * @property {boolean} profile   when true, per-stage ctx.timer queries are issued (benchmarks only)
 * @property {any} debug         internal targets for tools and A/B tests
 */

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number }} size   buffer size (BUF_W × BUF_H)
 * @param {{ tiers?: Record<string, any>, quality?: 'high'|'med'|'low' }} [opts]
 * @returns {GIPass}
 */
export function createGIPass(gl, caps, size, opts = {}) {
  const W = Math.max(16, size.width | 0), H = Math.max(16, size.height | 0);
  const isFloat = !!caps.floatTargets;
  const HDR = { ...hdrFormat(gl, caps), filter: gl.LINEAR };
  // (RGBA8UI: the flood stores offsets of at most ±63 px, gi-glsl.js JFA_FS — half of RGBA16UI)
  const SEED = { internalFormat: gl.RGBA8UI, format: gl.RGBA_INTEGER, type: gl.UNSIGNED_BYTE };
  const head = G.header(isFloat);
  const DIRDEF = isFloat ? '#define DIR\n' : '';
  /** px per scene cell: 2 for the half-resolution instance of the 'med' tier (per-px quantities are scaled) */
  const CELL_PX = /** @type {any} */ (opts).cellPx === 2 ? 2 : 1;
  const COVDEF = CELL_PX === 2 ? '#define COV\n' : '';

  // scene space: the buffer plus a guard band of GB px on every side (ctx.guard)
  let GB = 0, SW = W, SH = H, sizeEpoch = 1;

  /** @type {Record<string, any>} */
  const programs = {};
  /**
   * @param {string} key @param {string} fs @param {string} [defs]
   * @param {'scene'|'buf'} [space]  what u_size / u_invSize mean for this shader
   */
  function program(key, fs, defs = '', space = 'scene') {
    let p = programs[key];
    if (p) return p;
    p = createProgram(gl, FULLSCREEN_VS, head + defs + fs, 'gi.' + key);
    p.use();
    for (const k in UNITS) if (p.loc[k] != null) gl.uniform1i(p.loc[k], UNITS[/** @type {keyof typeof UNITS} */ (k)]);
    // u_size is ivec2 in the prep-type shaders and vec2 in the probe shaders
    p.sizeInt = /uniform ivec2 u_size/.test(fs);
    p.space = space;
    p.sizeEpoch = 0;
    programs[key] = p;
    return p;
  }
  /** useProgram + (after a guard change) its size uniforms. @param {any} p */
  function use(p) {
    p.use();
    if (p.sizeEpoch === sizeEpoch) return;
    p.sizeEpoch = sizeEpoch;
    const w = p.space === 'buf' ? W : SW, h = p.space === 'buf' ? H : SH;
    if (p.loc.u_size != null) { if (p.sizeInt) gl.uniform2i(p.loc.u_size, w, h); else gl.uniform2f(p.loc.u_size, w, h); }
    if (p.loc.u_invSize != null) gl.uniform2f(p.loc.u_invSize, 1 / w, 1 / h);
  }
  /** @param {number} unit @param {WebGLTexture|null} tex */
  function bind(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }

  // ---- targets -------------------------------------------------------------------------------
  // (the direction is two channels: RG16F — half the bytes of an RGBA16F)
  const DIR2 = { internalFormat: gl.RG16F, format: gl.RG, type: gl.HALF_FLOAT, filter: gl.LINEAR };
  const outT = createTarget(gl, { width: W, height: H, attachments: isFloat ? [HDR, DIR2] : [HDR] });
  const grey = createTexture(gl, { width: 1, height: 1, data: new Uint8Array([128, 128, 128, 255]) });
  const LW = Math.ceil(W / 2) + 1, LH = Math.ceil(H / 2) + 1;
  /** scene-sized targets of the cascade tiers (built lazily, rebuilt when the guard changes)
   *  @type {null | { prep: import('../gl.js').Target, vol2: import('../gl.js').Target, jfa: import('../gl.js').Target[], field: import('../gl.js').Target }} */
  let shared = null;
  /** @type {null | { jfa: import('../gl.js').Target[], field: import('../gl.js').Target, light: import('../gl.js').Target, emit: import('../gl.js').Target }} */
  let low = null;
  /** output of bakeSky() (fluence + direction, buffer size): exists only while a sky map is being built
   *  @type {import('../gl.js').Target|null} */
  let bakeT = null;

  const pPrep = program('prep', G.PREP_FS, COVDEF);
  const pSeed = program('seed', G.SEED_FS);
  const pJfa = program('jfa', G.JFA_FS);
  const pDist = program('dist', G.DIST_FS);

  function ensureShared() {
    if (shared) return shared;
    shared = {
      prep: createTarget(gl, { width: SW, height: SH, attachments: [HDR, HDR] }),      // surf, vol
      vol2: /** @type {any} */ (null),          // the wide prefilter's target: made by the first tier that needs it
      jfa: [createTarget(gl, { width: SW, height: SH, attachments: [SEED] }), createTarget(gl, { width: SW, height: SH, attachments: [SEED] })],
      field: createTarget(gl, { width: SW, height: SH, attachments: [{ filter: gl.LINEAR }] }),
    };
    fieldEpoch++; fieldTier = '';
    if (!stats.live.includes('shared')) stats.live.push('shared');
    return shared;
  }
  function freeShared() {
    if (!shared) return;
    shared.prep.dispose(); if (shared.vol2) shared.vol2.dispose(); shared.jfa[0].dispose(); shared.jfa[1].dispose(); shared.field.dispose();
    shared = null; fieldTier = '';
  }

  // ---- cascade tiers (built lazily, released FREE_AFTER frames after the last use) -----------
  /** @type {Record<string, any>} */
  const tiers = {};
  /** debug: tier definitions that replace the table (pass.debug.defineTier) @type {Record<string, any>} */
  const defOver = {};
  /** the definition a tier is built from (cached: asked every frame by wantsGuard) @type {Record<string, any>} */
  const defCache = {};
  /** @param {string} name */
  function tierDef(name) {
    return defCache[name] || (defCache[name] = defOver[name] || { .../** @type {any} */ (GI_TIERS)[name], ...(opts.tiers && opts.tiers[name]) });
  }
  /** @param {'high'|'med'} name */
  function ensureTier(name) {
    // (two functions on purpose: buildTier() has locals that its helpers capture, so V8 allocates a context for them
    //  on ENTRY, 64 B a call: the cached lookup lives here, so the per-frame path allocates nothing)
    return tiers[name] || buildTier(name);
  }
  /** @param {'high'|'med'} name */
  function buildTier(name) {
    const def = tierDef(name);
    const spOf = (/** @type {number} */ c) => (def.sp && def.sp[c] > 0 ? def.sp[c] | 0 : def.s0 * (1 << c));
    const altFrom0 = def.altFrom != null ? Math.max(1, def.altFrom | 0) : 99;
    // fix: 'vis' | 'bilinear' | 'bilinear:k' (cascades >= k) | 'bilinear<k' (cascades < k)
    const fx = String(def.fix);
    const fixFrom = fx === 'bilinear' ? 0 : /^bilinear:\d+$/.test(fx) ? +fx.slice(9) : 99;
    const fixBelow = /^bilinear<\d+$/.test(fx) ? +fx.slice(9) : 0;
    const isB = (/** @type {number} */ c) => c >= fixFrom || c < fixBelow;
    const B = (/** @type {number} */ c) => def.L0 * (Math.pow(4, c + 1) - 1) / 3;
    const ovOf = (/** @type {number} */ c) => def.overlap * spOf(c + 1);
    const casc = [];
    for (let c = 0; c < def.n; c++) {
      const s = spOf(c), T = 1 << c, top = c === def.n - 1;
      const nx = s === 1 ? W : Math.ceil(W / s) + 1, ny = s === 1 ? H : Math.ceil(H / s) + 1;
      // direction output: cascade 0 (the result) and cascade 1 (its 16 ray directions give
      // cascade 0 a far better first moment than its own 4 diagonals)
      const dir = c <= 1 && isFloat;
      const udir = c === 0 && isFloat && def.n > 1;
      const bfix = isB(c) && !top;          // this cascade merges with one trace per parent
      const lowerB = c > 0 && isB(c - 1);   // the cascade below hands over at exactly B(c-1)
      const key = 'casc' + (top ? 'T' : '') + (dir ? 'D' : '') + (udir ? 'U' : '') + (bfix ? 'B' : '');
      casc.push({
        c, s, T, nx, ny, top, tw: nx * T, th: ny * T,
        shift: s === 1 ? 0 : -0.5,
        maxReloc: s === 1 ? 0 : 0.75 * s,
        t0: c === 0 ? 0 : B(c - 1),
        tB: B(c),
        t1: top ? 1e9 : B(c) + ovOf(c),
        bfix,
        winA: c === 0 || lowerB ? [-1e6, 1] : [B(c - 1), 1 / ovOf(c - 1)],
        winB: top || bfix ? [1e9, 1] : [B(c), 1 / ovOf(c)],
        angStep: Math.PI * 2 / Math.pow(4, c + 1),
        rays: Math.pow(4, c + 1),
        minStep: def.minStep[Math.min(c, def.minStep.length - 1)],
        maxSteps: def.maxSteps[Math.min(c, def.maxSteps.length - 1)],
        prog: program(key + (c === 0 ? '0' : ''), G.CASCADE_FS, (top ? '#define TOP\n' : '') + (c === 0 ? '#define C0\n' : '') + (dir ? '#define DIR\n' : '') + (udir ? '#define UDIR\n' : '') + (bfix ? '#define BFIX\n' : '')),
        pad: c === 0 ? PAD / s : 0,
        // (cascade 1's direction attachment is read as .rg only: RG16F, half the bytes — 0.9 MB at 'high'.
        //  Cascade 0's keeps four channels: its .b is the tap counter debug.taps() reads back.)
        target: createTarget(gl, { width: nx * T + (c === 0 ? PAD / s : 0), height: ny * T + (c === 0 ? PAD / s : 0), attachments: dir ? [HDR, c === 0 ? HDR : DIR2] : [HDR] }),
        link: top ? null : createTarget(gl, { width: nx, height: ny, attachments: [{}] }),
        // cadence state: lattice base (world probe index of probe 0) of the texture's content,
        // whether it holds a traced frame, and the field the link texture was built from
        lx: 0, ly: 0, valid: false, linkEpoch: 0,
        per: Math.max(1, (def.per && def.per[c]) | 0 || (c >= altFrom0 ? 2 : 1)),
        ph: def.ph && def.ph[c] != null ? def.ph[c] | 0 : c & 1,
        // the schedule of a travelling camera (0 = same as at rest)
        perM: def.perMove ? Math.max(1, def.perMove[c] | 0) : 0,
        phM: def.phMove && def.phMove[c] != null ? def.phMove[c] | 0 : c & 1,
        // the cascade's constant float uniforms in one typed array (uploaded with uniform*fv(loc, U, offset, n):
        // a non-integer number handed to gl.uniform1f / 2f is boxed on every call — 0.4 KB per frame here)
        U: /** @type {any} */ (null),
      });
    }
    for (let c = 0; c < def.n; c++) {
      const k = casc[c], u = c + 1 < def.n ? casc[c + 1] : null;
      k.U = new Float32Array([k.t0, k.t1, k.winA[0], k.winA[1], k.winB[0], k.winB[1], k.angStep, k.minStep, 0.5 + 0.25 * k.minStep, k.tB,
        u ? 1 / u.tw : 0, u ? 1 / u.th : 0, k.maxReloc, k.s]);
    }
    // cascade 0 gets a short mip chain every frame (up to 32 px blocks): the final pass fills
    // solid pixels from it
    for (const tex of casc[0].target.tex) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, Math.round(Math.log2(PAD / casc[0].s)));
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    const half = casc[0].s !== 1;
    const t = {
      name, def, casc,
      altFrom: altFrom0,
      /** camera travel per frame (px of this instance: cells) from which the motion schedule applies; 0 = never */
      moveAt: def.perMove ? Math.max(0, +def.moveAt || 0) : 0,
      // jump flood: the full reach (63 px) or, with def.reach 31, one pass less (distances saturate at 31.75 px)
      jfa: def.reach === 31 ? JFA_STEPS_31 : JFA_STEPS,
      reach: def.reach === 31 ? 31.75 : G.DMAX,
      visTest: def.visTest != null ? !!def.visTest : true,
      pLink: program('link', G.LINK_FS),
      pWide: def.wide ? program('volwide', G.VOLWIDE_FS) : null,
      pFinal: program('final' + (half ? 'H' : ''), G.FINAL_FS, DIRDEF + (half ? '#define HALF\n' : '')),
      lastUsed: callNo,
    };
    tiers[name] = t;
    if (!stats.live.includes(name)) stats.live.push(name);
    return t;
  }
  /** @param {string} name */
  function freeTier(name) {
    const t = tiers[name];
    if (!t) return;
    for (const k of t.casc) { k.target.dispose(); if (k.link) k.link.dispose(); }
    delete tiers[name];
    if (fieldTier === name) fieldTier = '';
  }

  // ---- 'med': the pipeline at half resolution (see GI_TIERS.med) ------------------------------------------------
  /** @type {null | { down: import('../gl.js').Target, pass: GIPass, ctx: any }} */
  let half = null;
  let halfUsed = 0;
  function ensureHalf() {
    if (half) return half;
    const down = createTarget(gl, { width: LW, height: LH, attachments: [{ ...hdrFormat(gl, caps), filter: gl.NEAREST }, {}] });
    const sub = createGIPass(gl, caps, { width: LW, height: LH }, /** @type {any} */ ({ cellPx: 2, quality: 'high', tiers: { high: tierDef('med').sub || {} } }));
    program('halfDown', G.HALF_DOWN_FS, '', 'buf');
    program('halfUp', G.HALF_UP_FS, DIRDEF, 'buf');
    half = {
      down, pass: sub,
      ctx: { gl, caps, scene: null, gAlbedo: null, env: null, time: 0, camera: { x: 0, y: 0 }, quality: 'high', timer: null, lights: null,
        fieldStatic: false, sceneStatic: false, sceneEmpty: false, giFull: false, skyScale: 1, guard: 0, sceneWide: null, gAlbedoWide: null },
    };
    if (!stats.live.includes('half')) stats.live.push('half');
    return half;
  }
  function freeHalf() {
    if (!half) return;
    half.down.dispose(); half.pass.dispose();
    half = null;
  }
  /** @param {string} q  true when that tier is the half-resolution pipeline */
  const isHalf = (q) => q === 'med' && tierDef('med').half === true;
  /**
   * @param {any} ctx @param {WebGLTexture} scene @param {any} env @param {number} ox @param {number} oy
   * @param {boolean} bake  the sky-only trace of bakeSky(): the instance's bakeSky() into bakeT instead of the output
   */
  function renderHalf(ctx, scene, env, ox, oy, bake) {
    const h = ensureHalf();
    halfUsed = callNo;
    const px = mod(ox, 2), py = mod(oy, 2);
    const pd = programs.halfDown;
    h.down.bind();
    use(pd);
    bind(UNITS.u_scene, scene);
    bind(UNITS.u_albedo, ctx.gAlbedo || grey);
    gl.uniform2i(pd.loc.u_par, px, py);
    gl.uniform1f(pd.loc.u_sceneScale, env.sceneScale != null ? +env.sceneScale : 1);
    gl.uniform1f(pd.loc.u_emitMin, env.emitMin != null ? +env.emitMin : 0.02);
    gl.uniform1f(pd.loc.u_opq, 1 / Math.max(1e-3, env.opaqueAt != null ? +env.opaqueAt : 0.5));
    drawFullscreen(gl);
    const c = h.ctx;
    c.scene = h.down.tex[0]; c.gAlbedo = h.down.tex[1]; c.env = ctx.env; c.time = ctx.time;
    c.camera.x = Math.floor(ox / 2) + 1; c.camera.y = Math.floor(oy / 2) + 1;       // its origin = this one in cells
    c.fieldStatic = ctx.fieldStatic === true; c.sceneStatic = ctx.sceneStatic === true; c.giFull = ctx.giFull === true;
    c.skyScale = typeof ctx.skyScale === 'number' ? ctx.skyScale : 1;
    // the sky map is added HERE, at full resolution (HALF_UP); the instance then traces with a black sky
    const map = !bake && skyMapOf(ctx);
    c.skyOff = !!map;
    /** @type {any} */ let tex, dir;
    if (bake) { const b = /** @type {any} */ (h.pass).bakeSky(c); tex = b ? b.tex : null; dir = b ? b.dir : null; }
    else { tex = h.pass.render(c); dir = h.pass.directionTex; }
    const pu = programs.halfUp;
    gl.disable(gl.BLEND);
    (bake ? /** @type {any} */ (bakeT) : outT).bind();
    use(pu);
    bind(UNITS.u_c0, tex);
    if (isFloat) bind(UNITS.u_c0dir, dir);
    gl.uniform2f(pu.loc.u_par, px, py);
    gl.uniform2f(pu.loc.u_c0Inv, 1 / LW, 1 / LH);
    setSky(pu, map, ctx, env, ox, oy);
    drawFullscreen(gl);
    if (bake) return;
    const st = /** @type {any} */ (h.pass).debug.stats;
    stats.traced = st.traced; stats.fieldSkipped = st.fieldSkipped; stats.jumped = st.jumped;
    fieldTier = '';
  }

  /** The scene's sky map when this frame may use it (float targets, a texture, a size), else null. @param {any} ctx */
  function skyMapOf(ctx) {
    const m = ctx.skyMap;
    return isFloat && m && m.tex && m.w > 0 && m.h > 0 ? m : null;
  }
  const SKC = new Float32Array(4);
  /** Sky-map uniforms of a final-stage program (FINAL / HALF_UP). @param {any} p @param {any} map null = off */
  function setSky(p, map, ctx, env, ox, oy) {
    if (p.loc.u_skyCol == null) return;
    const s = env.sky, sk = typeof ctx.skyScale === 'number' ? ctx.skyScale : 1;
    SKC[0] = map && s ? (+s[0] || 0) * sk : 0; SKC[1] = map && s ? (+s[1] || 0) * sk : 0; SKC[2] = map && s ? (+s[2] || 0) * sk : 0;
    SKC[3] = map ? 1 : 0;
    gl.uniform4fv(p.loc.u_skyCol, SKC);
    bind(UNITS.u_skyMap, map ? map.tex : grey);
    // buffer px b is world px (ox + b): map texel = world − the map's origin
    gl.uniform2i(p.loc.u_skyOff, map ? ox - (map.x | 0) : 0, map ? oy - (map.y | 0) : 0);
  }

  function ensureLow() {
    if (low) return low;
    low = {
      jfa: [createTarget(gl, { width: LW, height: LH, attachments: [SEED] }), createTarget(gl, { width: LW, height: LH, attachments: [SEED] })],
      field: createTarget(gl, { width: LW, height: LH, attachments: [{ filter: gl.LINEAR }] }),
      light: createTarget(gl, { width: LW + PAD / 2, height: LH + PAD / 2, attachments: isFloat ? [HDR, HDR] : [HDR] }),
      emit: createTarget(gl, { width: LW + PAD / 2, height: LH + PAD / 2, attachments: [HDR] }),   // emission, mips = glow pool
    };
    for (const tex of [...low.light.tex, low.emit.tex[0]]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, Math.round(Math.log2(PAD / 2)));
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    program('lowSeed', G.LOW_SEED_FS, '', 'buf');
    program('lowEmit', G.LOW_EMIT_FS, '', 'buf');
    program('lowLight', G.LOW_LIGHT_FS, DIRDEF, 'buf');
    program('lowFinal', G.LOW_FINAL_FS, DIRDEF, 'buf');
    if (!stats.live.includes('low')) stats.live.push('low');
    return low;
  }
  function freeLow() {
    if (!low) return;
    low.jfa[0].dispose(); low.jfa[1].dispose(); low.field.dispose(); low.light.dispose(); low.emit.dispose();
    low = null;
  }

  // ---- per-frame state -----------------------------------------------------------------------
  /** @type {'high'|'med'|'low'} */
  let quality = opts.quality === 'med' || opts.quality === 'low' ? opts.quality : 'high';
  let frameNo = 0;                                // frames rendered by this pass
  // CADENCE schedule (see the header): seqT counts the rendered frames whose TIME advanced since the last
  // discontinuity, seqSub the re-renders at one time; lastTime = ctx.time of the last rendered frame
  let seqT = 0, seqSub = 0, jumped = false;
  // lastTime and staticSig are floats written every frame: in a typed array (a float assigned to a variable that a
  // closure captures is a heap number per assignment — 24 B per frame here)
  const GS = new Float64Array(3), LAST_TIME = 0, STATIC_SIG = 1, ENV_SIG = 2;
  GS[LAST_TIME] = NaN; GS[STATIC_SIG] = NaN;
  let moveHold = 0;                               // frames the motion schedule still applies (camera travel)
  let forceMove = false;                          // debug.useLegacy(true): the motion schedule whatever the camera does
  let callNo = 0;                                 // render() calls, skipped ones included (idle timers)
  let hasPrev = false, prevOx = 0, prevOy = 0;    // outT holds a frame rendered at this origin
  let fieldTier = '', fieldOx = 0, fieldOy = 0;   // tier + camera the field was built for
  let fieldEpoch = 0;                             // bumped whenever the field is rebuilt
  let staticCount = 0, staticQ = '';              // frames rendered since ctx.sceneStatic turned true
  let lowUsed = 0, sharedUsed = 0;
  let outBlack = false;                           // outT was cleared by the "nothing emits" path
  /** scratch for float uniforms (never a JS number into uniform1f / 2f: it is boxed), and slots of a cascade's U */
  const F2 = new Float32Array(2), FE = new Float32Array(4), FP = new Float32Array(8);
  const U_RELOC = 12, U_S = 13;
  const lpos = new Float32Array(G.LOW_MAX_LIGHTS * 4);
  const lcol = new Float32Array(G.LOW_MAX_LIGHTS * 3);
  const sky = new Float32Array(3);
  const due = new Uint8Array(16);
  const stats = {
    fieldSkipped: false, lights: 0, /** the last frame followed a leap in time (everything retraced) */ jumped: false,
    /** 'none' | 'static' (frozen output returned) | 'empty' (no emitter: cleared) */ skipped: 'none',
    /** bit c = cascade c was traced in the last rendered frame */ traced: 0,
    /** tiers / target groups currently holding GPU memory */ live: /** @type {string[]} */ ([]),
    /** the last frame used the motion schedule (camera travel) */ moving: false,
    /** the last frame took its sky light from the scene's sky map (ctx.skyMap) */ skyMap: false,
  };
  const skip = { prep: false, field: false, link: false, casc: false, final: false, mask: 0 };   // benchmarks only

  /** Everything in env.gi that changes the output, folded into one number (static detection) — left in GS[ENV_SIG]
   *  (a float RETURNED by a function that is not inlined is a heap number). */
  function envSig(/** @type {any} */ env) {
    const s = env.sky;
    GS[ENV_SIG] = (env.bounce != null ? +env.bounce : 1) * 1.37 + (env.sceneScale != null ? +env.sceneScale : 1) * 2.11
      + (env.emitMin != null ? +env.emitMin : 0.02) * 31.7 + (env.opaqueAt != null ? +env.opaqueAt : 0.5) * 5.3
      + (env.skyBelow != null ? +env.skyBelow : 1) * 7.9 + (env.absorption != null ? +env.absorption : 0.008) * 113.1
      + (env.solidDepth != null ? +env.solidDepth : 4) * 0.61 + (env.emitterOpacity != null ? +env.emitterOpacity : 0.1) * 17.3
      + (env.bgOpacity != null ? +env.bgOpacity : 0) * 23.9 + (env.lightGain != null ? +env.lightGain : 0.35) * 3.3
      + (env.edgeFade != null ? +env.edgeFade * 0.0731 : 0) + (env.lowPool != null ? +env.lowPool * 0.0519 : 0) + (env.lowShadows === false ? 0.77 : 0) + (env.cadence != null ? +env.cadence : 2) * 0.013 + (env.cadenceFrom != null ? +env.cadenceFrom : 0) * 0.0171
      + (s ? (+s[0] || 0) * 41.3 + (+s[1] || 0) * 57.1 + (+s[2] || 0) * 71.9 : 0);
  }

  function refreshLive() {
    stats.live.length = 0;
    for (const name in tiers) stats.live.push(name);
    if (half) stats.live.push('half');
    if (low) stats.live.push('low');
    if (shared) stats.live.push('shared');
  }

  /** Release the targets of everything that has not rendered for FREE_AFTER frames. */
  function freeIdle() {
    for (const name in tiers) if ((name !== quality || isHalf(quality)) && callNo - tiers[name].lastUsed > FREE_AFTER) freeTier(name);
    if (low && quality !== 'low' && callNo - lowUsed > FREE_AFTER) freeLow();
    if (half && !isHalf(quality) && callNo - halfUsed > FREE_AFTER) freeHalf();
    if (shared && (quality === 'low' || isHalf(quality)) && callNo - sharedUsed > FREE_AFTER) freeShared();
    refreshLive();
  }

  /** @param {number} g guard band in px */
  function setGuard(g) {
    if (g === GB) return;
    GB = g; SW = W + 2 * g; SH = H + 2 * g; sizeEpoch++;
    freeShared();
    resetHistory();
  }

  function resetHistory() {
    hasPrev = false; staticCount = 0; GS[STATIC_SIG] = NaN; fieldTier = '';
    seqT = 0; seqSub = 0; GS[LAST_TIME] = NaN; moveHold = 0;
    for (const name in tiers) for (const k of tiers[name].casc) k.valid = false;
    if (half) half.pass.resetHistory();
  }

  /** @param {import('../gl.js').Target[]} pp @param {number} w @param {number} h @param {number[]} steps @returns {WebGLTexture} */
  function flood(pp, w, h, steps) {
    pJfa.use();
    gl.uniform2i(pJfa.loc.u_fsize, w, h);
    let src = 0;
    for (let i = 0; i < steps.length; i++) {
      pp[1 - src].bind();
      bind(UNITS.u_seeds, pp[src].tex[0]);
      gl.uniform1i(pJfa.loc.u_step, steps[i]);
      drawFullscreen(gl);
      src = 1 - src;
    }
    return pp[src].tex[0];
  }

  /** @param {any} p @param {any} k  common per-cascade probe uniforms (lattice in scene space) */
  function setProbe(p, k, ox, oy) {
    gl.uniform2i(p.loc.u_N, k.nx, k.ny);
    gl.uniform1fv(p.loc.u_s, k.U, U_S, 1);
    F2[0] = k.shift - mod(ox, k.s) + GB; F2[1] = k.shift - mod(oy, k.s) + GB;
    gl.uniform2fv(p.loc.u_poff, F2);
    gl.uniform1fv(p.loc.u_maxReloc, k.U, U_RELOC, 1);
  }
  /** lattice offset + spacing + relocation reach of the UPPER cascade u (link and cascade shaders) */
  function setUpper(/** @type {any} */ p, /** @type {any} */ u, /** @type {number} */ ox, /** @type {number} */ oy) {
    gl.uniform1fv(p.loc.u_sU, u.U, U_S, 1);
    F2[0] = u.shift - mod(ox, u.s) + GB; F2[1] = u.shift - mod(oy, u.s) + GB;
    gl.uniform2fv(p.loc.u_poffU, F2);
    gl.uniform1fv(p.loc.u_maxRelocU, u.U, U_RELOC, 1);
  }

  /**
   * @param {any} ctx @param {WebGLTexture} scene @param {any} env @param {any} tier @param {any} tm
   * @param {number} ox @param {number} oy @param {boolean} full  trace every cascade this frame
   * @param {boolean} again  a second run on the same scene in this call: the field and the links are kept
   * @param {boolean} bake  bakeSky(): sky = 1, no bounce, every cascade, output into bakeT (see SKY MAP in the header)
   */
  function renderCascades(ctx, scene, env, tier, tm, ox, oy, full, again, bake) {
    const casc = tier.casc, n = casc.length;
    const S = ensureShared();
    // (made here, before anything is bound: creating a texture binds it to the active unit)
    if (tier.pWide && !S.vol2) S.vol2 = createTarget(gl, { width: SW, height: SH, attachments: [HDR] });
    const bounce = hasPrev && !bake ? Math.max(0, env.bounce != null ? +env.bounce : 1) : 0;
    // the scene's sky map carries the sky light: the cascades then trace with a black sky (also the half-resolution
    // instance of 'med', whose parent adds the map: ctx.skyOff)
    const map = bake ? null : skyMapOf(ctx);
    const skyOff = !bake && (!!map || ctx.skyOff === true);
    stats.skyMap = !!map;
    tier.lastUsed = callNo; sharedUsed = callNo;

    // 1 prep ------------------------------------------------------------------------------
    if (tm) tm.begin('gi.prep');
    if (!skip.prep) {
      S.prep.bind();
      use(pPrep);
      bind(UNITS.u_scene, scene);
      const wideAlb = GB > 0 && ctx.gAlbedoWide ? ctx.gAlbedoWide : null;
      bind(UNITS.u_albedo, wideAlb || ctx.gAlbedo || grey);
      bind(UNITS.u_prev, outT.tex[0]);
      gl.uniform2i(pPrep.loc.u_prevShift, ox - prevOx - GB, oy - prevOy - GB);
      gl.uniform2i(pPrep.loc.u_prevSize, W, H);
      gl.uniform2i(pPrep.loc.u_albOff, wideAlb ? 0 : -GB, wideAlb ? 0 : -GB);
      // (floats travel in a typed array: a non-integer number handed to gl.uniform1f is a heap number per call)
      // emitters fade in over the outer part of the guard band (never inside the buffer itself)
      const ef = tier.def.legacy ? 0 : Math.min(GB, env.edgeFade != null ? Math.max(0, +env.edgeFade) : EDGE_FADE);
      FP[0] = bounce; FP[1] = env.sceneScale != null ? +env.sceneScale : 1; FP[2] = env.emitMin != null ? +env.emitMin : 0.02;
      FP[3] = 1 / Math.max(1e-3, env.opaqueAt != null ? +env.opaqueAt : 0.5); FP[4] = ef > 0 ? 1 / ef : 0;
      gl.uniform1fv(pPrep.loc.u_bounce, FP, 0, 1);
      gl.uniform1fv(pPrep.loc.u_sceneScale, FP, 1, 1);
      gl.uniform1fv(pPrep.loc.u_emitMin, FP, 2, 1);
      gl.uniform1fv(pPrep.loc.u_opq, FP, 3, 1);
      gl.uniform1fv(pPrep.loc.u_edgeFade, FP, 4, 1);
      drawFullscreen(gl);
    }
    let volTex = S.prep.tex[1];
    bind(UNITS.u_surf, S.prep.tex[0]);
    bind(UNITS.u_vol, volTex);
    if (tier.pWide) {
      if (!skip.prep) {
        S.vol2.bind();
        use(tier.pWide);
        drawFullscreen(gl);
      }
      volTex = S.vol2.tex[0];
      bind(UNITS.u_vol, volTex);
    }
    if (tm) tm.end();

    // 2 field (skippable when the renderer promises nothing moved) ----------------------------
    const stat = !bake && (again || ctx.fieldStatic === true) && fieldTier === tier.name && fieldOx === ox && fieldOy === oy;
    stats.fieldSkipped = stat;
    if (!stat && !skip.field) {
      if (tm) tm.begin('gi.field');
      S.jfa[0].bind();
      pSeed.use();
      drawFullscreen(gl);
      const seeds = flood(S.jfa, SW, SH, tier.jfa);
      S.field.bind();
      pDist.use();
      bind(UNITS.u_seeds, seeds);
      FP[5] = tier.reach;
      gl.uniform1fv(pDist.loc.u_reach, FP, 5, 1);
      drawFullscreen(gl);
      if (tm) tm.end();
      fieldTier = tier.name; fieldOx = ox; fieldOy = oy; fieldEpoch++;
    }
    bind(UNITS.u_field, S.field.tex[0]);

    // which cascades are traced this frame (CADENCE): the lower ones always, cascades >= altFrom
    // on alternate frames, everything when a full update is due or a texture holds nothing yet
    const cadence = env.cadence != null ? env.cadence | 0 : 2;
    const altFrom = env.cadenceFrom != null ? Math.max(1, env.cadenceFrom | 0) : -1;
    const idx = tier.def.legacy ? frameNo : seqT + seqSub;
    // the schedule of a travelling camera while it moves tier.moveAt px per frame or more (render() keeps moveHold)
    const moving = !bake && (forceMove || moveHold > 0) && tier.moveAt > 0;
    stats.moving = moving;
    let traced = 0;
    for (let c = 0; c < n; c++) {
      const k = casc[c];
      // env.gi.cadenceFrom (tuning): period 2 from that cascade up, whatever the tier says
      const per = altFrom >= 0 ? (c >= altFrom ? 2 : 1) : moving && k.perM > 0 ? k.perM : k.per;
      const ph = moving && k.perM > 0 ? k.phM : k.ph;
      due[c] = bake || full || cadence < 2 || !k.valid || per < 2 || (idx + ph) % per === 0 ? 1 : 0;
      if (due[c] && !(skip.casc || (skip.mask & (1 << c)))) traced |= 1 << c;
    }
    if (!bake) stats.traced = traced;

    // 3 links of the cascades that are traced, when the field they were built from is gone ------
    if (!skip.link) {
      if (tm) tm.begin('gi.link');
      const p = tier.pLink;
      let used = false;
      for (let c = 0; c < n - 1; c++) {
        const k = casc[c], u = casc[c + 1];
        if (!due[c] || k.linkEpoch === fieldEpoch) continue;
        if (!used) { use(p); used = true; }
        k.link.bind();
        gl.uniform1f(p.loc.u_visTest, tier.visTest || !k.bfix ? 1 : 0);   // (an integer: not boxed)
        setProbe(p, k, ox, oy);
        gl.uniform2i(p.loc.u_NUi, u.nx, u.ny);
        setUpper(p, u, ox, oy);
        drawFullscreen(gl);
        k.linkEpoch = fieldEpoch;
      }
      if (tm) tm.end();
    }

    // 4 cascades, top-down -----------------------------------------------------------------
    if (tm) tm.begin('gi.casc');
    const s = env.sky, sk = typeof ctx.skyScale === 'number' ? ctx.skyScale : 1;   // skyScale: env.dark (renderer)
    sky[0] = s ? (+s[0] || 0) * sk : 0; sky[1] = s ? (+s[1] || 0) * sk : 0; sky[2] = s ? (+s[2] || 0) * sk : 0;
    if (bake) { sky[0] = 1; sky[1] = 1; sky[2] = 1; }           // the map stores the light of a sky of radiance 1
    else if (skyOff) { sky[0] = 0; sky[1] = 0; sky[2] = 0; }     // the map carries the sky
    const skyBelow = env.skyBelow != null ? +env.skyBelow : 1;
    const sigma = (env.absorption != null ? Math.max(0, +env.absorption || 0) : 0.008) * CELL_PX;
    const absPlay = env.emitterOpacity != null ? Math.min(1, Math.max(0, +env.emitterOpacity || 0)) : 0.1;
    const absBg = env.bgOpacity != null ? Math.min(1, Math.max(0, +env.bgOpacity || 0)) : 0;
    FE[0] = skyBelow; FE[1] = sigma; FE[2] = absPlay; FE[3] = absBg;
    for (let c = n - 1; c >= 0; c--) {
      if (!(traced & (1 << c))) continue;
      const k = casc[c], p = k.prog;
      k.target.bind();
      use(p);
      setProbe(p, k, ox, oy);
      if (c === 0) {
        // world-aligned placement inside the padded texture; the rest must read as "no probe"
        const fx = mod(Math.floor(ox / k.s), k.pad), fy = mod(Math.floor(oy / k.s), k.pad);
        gl.clearBufferfv(gl.COLOR, 0, ZERO4);
        if (isFloat) gl.clearBufferfv(gl.COLOR, 1, ZERO4);
        gl.viewport(fx, fy, k.nx, k.ny);
        gl.uniform2i(p.loc.u_fcOff, fx, fy);
      } else {
        gl.uniform2i(p.loc.u_fcOff, 0, 0);
      }
      gl.uniform1i(p.loc.u_T, k.T);
      gl.uniform1fv(p.loc.u_t0, k.U, 0, 1);
      gl.uniform1fv(p.loc.u_t1, k.U, 1, 1);
      gl.uniform2fv(p.loc.u_winA, k.U, 2, 2);
      gl.uniform2fv(p.loc.u_winB, k.U, 4, 2);
      gl.uniform1fv(p.loc.u_angStep, k.U, 6, 1);
      gl.uniform1fv(p.loc.u_minStep, k.U, 7, 1);
      gl.uniform1fv(p.loc.u_hit, k.U, 8, 1);
      gl.uniform1i(p.loc.u_maxSteps, k.maxSteps);
      gl.uniform3fv(p.loc.u_sky, sky);
      gl.uniform1fv(p.loc.u_skyBelow, FE, 0, 1);
      gl.uniform1fv(p.loc.u_sigma, FE, 1, 1);
      gl.uniform2fv(p.loc.u_absorb, FE, 2, 2);
      if (!k.top) {
        const u = casc[c + 1];
        bind(UNITS.u_upper, u.target.tex[0]);
        if (c === 0 && isFloat) bind(UNITS.u_upperDir, u.target.tex[1]);
        bind(UNITS.u_link, k.link.tex[0]);
        gl.uniform2f(p.loc.u_NU, u.nx, u.ny);
        gl.uniform1i(p.loc.u_TU, u.T);
        gl.uniform2fv(p.loc.u_invTexU, k.U, 10, 2);
        setUpper(p, u, ox, oy);
        gl.uniform1fv(p.loc.u_tB, k.U, 9, 1);
        // the upper texture may be older than this frame: probe i of the current lattice is
        // probe i + (base now - base then) of the texture (same world probe)
        gl.uniform2f(p.loc.u_upShift, u.valid ? Math.floor(ox / u.s) - u.lx : 0, u.valid ? Math.floor(oy / u.s) - u.ly : 0);
      }
      drawFullscreen(gl);
      k.lx = Math.floor(ox / k.s); k.ly = Math.floor(oy / k.s); k.valid = true;
    }
    if (tm) tm.end();

    // 5 final --------------------------------------------------------------------------------
    if (tm) tm.begin('gi.final');
    const k0 = casc[0], pf = tier.pFinal;
    (bake ? /** @type {any} */ (bakeT) : outT).bind();
    use(pf);
    bind(UNITS.u_c0, k0.target.tex[0]);
    if (!skip.final) gl.generateMipmap(gl.TEXTURE_2D);
    if (isFloat) {
      bind(UNITS.u_c0dir, k0.target.tex[1]);
      if (!skip.final) gl.generateMipmap(gl.TEXTURE_2D);
    }
    setProbe(pf, k0, ox, oy);
    gl.uniform2i(pf.loc.u_c0Off, mod(Math.floor(ox / k0.s), k0.pad), mod(Math.floor(oy / k0.s), k0.pad));
    F2[0] = 1 / (k0.nx + k0.pad); F2[1] = 1 / (k0.ny + k0.pad);
    gl.uniform2fv(pf.loc.u_c0Inv, F2);
    gl.uniform2f(pf.loc.u_guard, GB, GB);
    FP[6] = Math.max(0.05, (env.solidDepth != null ? +env.solidDepth : 4) / CELL_PX);
    gl.uniform1fv(pf.loc.u_solidDepth, FP, 6, 1);
    setSky(pf, map, ctx, env, ox, oy);
    if (!skip.final) drawFullscreen(gl);
    if (tm) tm.end();
    if (bake) {
      // the cascade textures and the field now hold the bake's camera: the next frame retraces them
      for (let c = 0; c < n; c++) casc[c].valid = false;
      fieldTier = '';
    }
  }

  /** @param {any} ctx @param {WebGLTexture} scene @param {any} env @param {any} tm */
  function renderLow(ctx, scene, env, tm, ox, oy) {
    const L = ensureLow();
    lowUsed = callNo;
    const px = mod(ox, 2), py = mod(oy, 2);
    if (tm) tm.begin('gi.field');
    const ps = programs.lowSeed;
    L.jfa[0].bind();
    use(ps);
    bind(UNITS.u_scene, scene);
    gl.uniform2i(ps.loc.u_par, px, py);
    gl.uniform2i(ps.loc.u_guard, GB, GB);
    drawFullscreen(gl);
    const seeds = flood(L.jfa, LW, LH, JFA_STEPS_LOW);
    L.field.bind();
    pDist.use();
    bind(UNITS.u_seeds, seeds);
    gl.uniform1f(pDist.loc.u_reach, 15);
    drawFullscreen(gl);
    if (tm) tm.end();

    if (tm) tm.begin('gi.final');
    const lights = ctx.lights;
    const count = lights ? Math.min(typeof ctx.lightCount === 'number' ? ctx.lightCount : lights.length, lights.length) : 0;
    const gain = env.lightGain != null ? +env.lightGain : 0.35;
    let m = 0;
    for (let i = 0; i < count && m < G.LOW_MAX_LIGHTS; i++) {
      const l = lights[i];
      if (!l || !(l.intensity > 0) || !(l.radius > 0)) continue;
      const gs = /** @type {any} */ (l).gi ?? 1;               // the light's own GI share (addLight `gi`; 0 = none)
      if (!(gs > 0)) continue;
      const col = l.color;
      lpos[m * 4] = l.x; lpos[m * 4 + 1] = l.y; lpos[m * 4 + 2] = l.radius; lpos[m * 4 + 3] = l.intensity * gain * gs;
      lcol[m * 3] = col ? col[0] : 1; lcol[m * 3 + 1] = col ? col[1] : 1; lcol[m * 3 + 2] = col ? col[2] : 1;
      m++;
    }
    stats.lights = m;
    const p = programs.lowLight;
    const fx = mod(Math.floor(ox / 2), PAD / 2), fy = mod(Math.floor(oy / 2), PAD / 2);
    // emissive glow pool: half-res emission + its world-aligned mip chain
    const pool = env.lowPool != null ? Math.max(0, +env.lowPool || 0) : LOW_POOL;
    if (pool > 0) {
      const pe = programs.lowEmit;
      L.emit.bind();
      gl.clearBufferfv(gl.COLOR, 0, ZERO4);
      gl.viewport(fx, fy, LW, LH);
      use(pe);
      bind(UNITS.u_scene, scene);
      gl.uniform2i(pe.loc.u_par, px, py);
      gl.uniform2i(pe.loc.u_guard, GB, GB);
      gl.uniform2f(pe.loc.u_fcOff, fx, fy);
      gl.uniform1f(pe.loc.u_sceneScale, env.sceneScale != null ? +env.sceneScale : 1);
      gl.uniform1f(pe.loc.u_emitMin, env.emitMin != null ? +env.emitMin : 0.02);
      drawFullscreen(gl);
      bind(UNITS.u_emit, L.emit.tex[0]);
      gl.generateMipmap(gl.TEXTURE_2D);
    } else bind(UNITS.u_emit, L.emit.tex[0]);
    L.light.bind();
    gl.clearBufferfv(gl.COLOR, 0, ZERO4);
    if (isFloat) gl.clearBufferfv(gl.COLOR, 1, ZERO4);
    gl.viewport(fx, fy, LW, LH);
    use(p);
    gl.uniform2f(p.loc.u_fcOff, fx, fy);
    bind(UNITS.u_fieldL, L.field.tex[0]);
    gl.uniform2f(p.loc.u_par, px, py);
    gl.uniform2f(p.loc.u_invLow, 1 / LW, 1 / LH);
    gl.uniform1i(p.loc.u_n, m);
    gl.uniform4fv(p.loc.u_lpos, lpos);
    gl.uniform3fv(p.loc.u_lcol, lcol);
    const s = env.sky, sk = typeof ctx.skyScale === 'number' ? ctx.skyScale : 1;
    sky[0] = s ? (+s[0] || 0) * sk : 0; sky[1] = s ? (+s[1] || 0) * sk : 0; sky[2] = s ? (+s[2] || 0) * sk : 0;
    gl.uniform3fv(p.loc.u_sky, sky);
    gl.uniform1f(p.loc.u_sigma, env.absorption != null ? Math.max(0, +env.absorption || 0) : 0.008);
    gl.uniform1f(p.loc.u_shadows, env.lowShadows === false ? 0 : 1);
    gl.uniform2f(p.loc.u_emitInv, 1 / (LW + PAD / 2), 1 / (LH + PAD / 2));
    gl.uniform1f(p.loc.u_pool, pool);
    drawFullscreen(gl);

    const pf = programs.lowFinal;
    outT.bind();
    use(pf);
    bind(UNITS.u_scene, scene);
    bind(UNITS.u_c0, L.light.tex[0]);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (isFloat) { bind(UNITS.u_c0dir, L.light.tex[1]); gl.generateMipmap(gl.TEXTURE_2D); }
    gl.uniform2f(pf.loc.u_par, px, py);
    gl.uniform2f(pf.loc.u_c0Off, fx, fy);
    gl.uniform2f(pf.loc.u_c0Inv, 1 / (LW + PAD / 2), 1 / (LH + PAD / 2));
    gl.uniform2i(pf.loc.u_guard, GB, GB);
    gl.uniform1f(pf.loc.u_solidDepth, Math.max(0.05, env.solidDepth != null ? +env.solidDepth : 4));
    drawFullscreen(gl);
    if (tm) tm.end();
    fieldTier = '';
    stats.traced = 0; stats.fieldSkipped = false;
  }

  /** @type {GIPass} */
  const pass = {
    directionTex: isFloat ? outT.tex[1] : null,
    encoding: isFloat ? { type: 'linear', range: 1 } : { type: 'sqrt', range: G.OUT_RANGE8 },
    profile: false,
    render(ctx) {
      if (!ctx || !ctx.scene) return outT.tex[0];
      const q = ctx.quality;
      if (q !== quality && (q === 'high' || q === 'med' || q === 'low')) quality = q;
      const env = (ctx.env && ctx.env.gi) || EMPTY;
      const cam = ctx.camera;
      const ox = (cam ? Math.floor(+cam.x || 0) : 0) - 1, oy = (cam ? Math.floor(+cam.y || 0) : 0) - 1;
      const tm = pass.profile && ctx.timer ? ctx.timer : null;
      const g = ctx.sceneWide && ctx.guard > 0 && pass.wantsGuard(quality) ? ctx.guard | 0 : 0;
      if (g !== GB) setGuard(g);
      // idle targets are released on a call count, so a paused (skipped) scene releases them too;
      // whatever the current quality uses is marked here, also on the frames that skip the work
      callNo++;
      if (quality === 'low') lowUsed = callNo;
      else if (isHalf(quality)) halfUsed = callNo;
      else { sharedUsed = callNo; if (tiers[quality]) tiers[quality].lastUsed = callNo; }
      if ((callNo & 63) === 0) freeIdle();
      const scene = g > 0 ? ctx.sceneWide : ctx.scene;
      const skyK = typeof ctx.skyScale === 'number' ? ctx.skyScale : 1;
      const sm = quality === 'low' ? null : skyMapOf(ctx);
      envSig(env);
      const sig = GS[ENV_SIG] + skyK * 0.917 + (sm ? 0.0613 + ((sm.rev | 0) % 4096) * 0.00037 : 0) + (ctx.skyOff === true ? 0.0291 : 0);

      // nothing in the buffer can emit and the sky is black: the answer is black
      const es = env.sky;
      if (ctx.sceneEmpty === true && !(skyK > 0 && es && (es[0] > 0 || es[1] > 0 || es[2] > 0))) {
        if (!outBlack) {
          outT.bind();
          gl.colorMask(true, true, true, true);
          gl.clearBufferfv(gl.COLOR, 0, ZERO4);
          if (isFloat) gl.clearBufferfv(gl.COLOR, 1, ZERO4);
          outBlack = true;
        }
        for (const name in tiers) for (const k of tiers[name].casc) k.valid = false;
        hasPrev = true; prevOx = ox; prevOy = oy; staticCount = 0; fieldTier = '';
        stats.skipped = 'empty'; stats.traced = 0; stats.fieldSkipped = true;
        return outT.tex[0];
      }
      outBlack = false;

      // CADENCE schedule: where this frame sits in time relative to the last one (see the header)
      const tNow = typeof ctx.time === 'number' ? ctx.time : NaN;
      const dtm = tNow - GS[LAST_TIME];               // NaN: no clock, or the first frame after a reset
      jumped = hasPrev && (dtm < 0 || dtm > TIME_JUMP);
      GS[LAST_TIME] = tNow;
      if (jumped) { hasPrev = false; seqT = 0; seqSub = 0; for (const name in tiers) for (const k of tiers[name].casc) k.valid = false; }

      // nothing changed since the last frame: converge, then hand out the finished texture
      const still = ctx.sceneStatic === true && hasPrev && ox === prevOx && oy === prevOy && sig === GS[STATIC_SIG] && quality === staticQ;
      if (still && ctx.giFull !== true) {
        if (staticCount >= STATIC_SETTLE) { stats.skipped = 'static'; return outT.tex[0]; }
        staticCount++;
      } else staticCount = 0;
      GS[STATIC_SIG] = sig; staticQ = quality;
      stats.skipped = 'none';
      if (jumped) { /* schedule restarted above */ } else if (dtm === 0) seqSub++; else { seqT++; seqSub = 0; }
      // camera travel since the last rendered frame picks the schedule (renderCascades); the motion schedule
      // is held MOVE_HOLD frames so a camera that eases to a stop does not flip between the two
      const mvAt = quality === 'low' || isHalf(quality) ? 0 : ensureTier(quality).moveAt;
      if (mvAt > 0 && hasPrev && !jumped && Math.max(Math.abs(ox - prevOx), Math.abs(oy - prevOy)) >= mvAt) moveHold = MOVE_HOLD;
      else if (moveHold > 0) moveHold--;

      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DITHER);
      gl.colorMask(true, true, true, true);

      frameNo++;
      if (quality === 'low') renderLow(ctx, scene, env, tm, ox, oy);
      else if (isHalf(quality)) renderHalf(ctx, scene, env, ox, oy, false);      // (the instance keeps its own schedule and history)
      else {
        const tier = ensureTier(quality);
        renderCascades(ctx, scene, env, tier, tm, ox, oy, still || ctx.giFull === true || jumped, false, false);
        // after a leap in time nothing of the old light is kept: the bounce is rebuilt here, so the frame depends
        // on its own content only (a stepped capture is the same whatever was rendered before it)
        if (jumped && !tier.def.legacy) {
          for (let i = 1; i < JUMP_ITERS; i++) { hasPrev = true; prevOx = ox; prevOy = oy; renderCascades(ctx, scene, env, tier, tm, ox, oy, true, true, false); }
        }
      }
      stats.jumped = jumped;

      hasPrev = true; prevOx = ox; prevOy = oy;
      gl.activeTexture(gl.TEXTURE0);
      return outT.tex[0];
    },
    /**
     * The sky-only trace a sky map is built from (SKY MAP in the header). `ctx` as for render(): scene / sceneWide /
     * guard / gAlbedo / camera / quality of a frame the caller rendered WITHOUT emitters and lights. Returns the
     * buffer-sized result — tex: rgb = the fluence a sky of radiance 1 gives (solid fill included), dir: rg =
     * direction towards it — valid until the next call; null on the 'low' tier or without float targets.
     * bakeSky(null) releases the target. The live output, bounce history and schedule are left alone.
     * @param {any} ctx @returns {{ tex: WebGLTexture, dir: WebGLTexture } | null}
     */
    bakeSky(ctx) {
      if (!ctx) { if (bakeT) { bakeT.dispose(); bakeT = null; } if (half) /** @type {any} */ (half.pass).bakeSky(null); return null; }
      const q = ctx.quality === 'med' || ctx.quality === 'low' || ctx.quality === 'high' ? ctx.quality : quality;
      if (!isFloat || !ctx.scene || q === 'low') return null;
      const env = (ctx.env && ctx.env.gi) || EMPTY;
      const cam = ctx.camera;
      const ox = (cam ? Math.floor(+cam.x || 0) : 0) - 1, oy = (cam ? Math.floor(+cam.y || 0) : 0) - 1;
      const g = ctx.sceneWide && ctx.guard > 0 && pass.wantsGuard(q) ? ctx.guard | 0 : 0;
      if (g !== GB) setGuard(g);                     // (the caller bakes with the live frame's guard: no change)
      if (!bakeT) bakeT = createTarget(gl, { width: W, height: H, attachments: [HDR, DIR2] });
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE); gl.disable(gl.DITHER); gl.colorMask(true, true, true, true);
      if (isHalf(q)) renderHalf(ctx, g > 0 ? ctx.sceneWide : ctx.scene, env, ox, oy, true);
      else renderCascades(ctx, g > 0 ? ctx.sceneWide : ctx.scene, env, ensureTier(q), null, ox, oy, true, false, true);
      gl.activeTexture(gl.TEXTURE0);
      return { tex: bakeT.tex[0], dir: bakeT.tex[1] };
    },
    /** Does the low tier pool the scene's emission (then the renderer keeps the light discs out of ctx.scene)? */
    lowPool() { return LOW_POOL > 0; },
    /** Does this tier read the guard-band scene (ctx.sceneWide)? The renderer only builds it when it does. */
    wantsGuard(/** @type {string} */ q) {
      return (q === 'high' || q === 'med') && tierDef(q).guard !== false;
    },
    setQuality(q) {
      if (q !== 'high' && q !== 'med' && q !== 'low') return;
      quality = q;
      if (q === 'low') { ensureLow(); lowUsed = callNo; }
      else if (isHalf(q)) { ensureHalf(); halfUsed = callNo; }
      else { ensureTier(q).lastUsed = callNo; ensureShared(); sharedUsed = callNo; }
      refreshLive();
    },
    resetHistory,
    dispose() {
      for (const k in programs) gl.deleteProgram(programs[k].program);
      for (const name in tiers) freeTier(name);
      freeLow();
      freeHalf();
      freeShared();
      outT.dispose();
      if (bakeT) { bakeT.dispose(); bakeT = null; }
      gl.deleteTexture(grey);
    },
    debug: {
      width: W, height: H, isFloat, stats, skip,
      get quality() { return quality; },
      get guard() { return GB; },
      get frame() { return frameNo; },
      get tier() { return quality === 'low' ? null : isHalf(quality) ? /** @type {any} */ (ensureHalf().pass).debug.tier : ensureTier(quality); },
      /** the half-resolution instance of the 'med' tier (null while it does not exist) */
      get half() { return half ? half.pass : null; },
      get low() { return low; },
      /** the output target (rgb fluence + direction) — also what benchmarks read back to sync */ out: outT,
      get targets() { const S = ensureShared(); return { prep: S.prep, vol2: S.vol2, jfa: S.jfa, field: S.field, out: outT }; },
      /** release idle targets now (the pass does it by itself every 64 frames) */ freeIdle,
      /** force the idle timers to expire (debug) */ expire() { for (const name in tiers) tiers[name].lastUsed = -1e9; lowUsed = -1e9; sharedUsed = -1e9; halfUsed = -1e9; freeIdle(); },
      jfaSteps: JFA_STEPS,
      /** A/B inside one page: true = the motion schedule for 'high' (cascades 3 and 4 on alternate frames)
       *  whatever the camera does. Other tier definitions: defineTier. */
      useLegacy(/** @type {boolean} */ on) { if (forceMove === !!on) return; forceMove = !!on; resetHistory(); },
      get legacy() { return forceMove; },
      /** the camera-travel schedule is active (frames left of MOVE_HOLD) */
      get moveHold() { return moveHold; },
      /** replace a tier's definition (null = back to the table); the tier is rebuilt on its next use */
      defineTier(/** @type {string} */ name, /** @type {any} */ def) {
        if (def) defOver[name] = { .../** @type {any} */ (GI_TIERS)[name], ...def }; else delete defOver[name];
        delete defCache[name]; freeTier(name); if (name === 'med') freeHalf(); resetHistory();
      },
      /**
       * Texture taps the cascade passes spent on the frame they were last traced (read back from the
       * tap counters the shaders keep: synchronous, tools only). @returns {number[]} per cascade
       */
      taps() {
        if (isHalf(quality)) return half ? /** @type {any} */ (half.pass).debug.taps() : [];
        const t = quality === 'low' ? null : tiers[quality];
        if (!t || !isFloat) return [];
        const fb = gl.createFramebuffer(), out = [];
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        for (const k of t.casc) {
          const w = k.target.width, h = k.target.height, d = new Float32Array(w * h * 4);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, k.target.tex[k.c === 0 ? 1 : 0], 0);
          gl.readBuffer(gl.COLOR_ATTACHMENT0);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, d);
          let sum = 0;
          for (let i = k.c === 0 ? 2 : 3; i < d.length; i += 4) sum += d[i];
          out.push(Math.round(sum));
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fb);
        return out;
      },
    },
  };
  return pass;
}
