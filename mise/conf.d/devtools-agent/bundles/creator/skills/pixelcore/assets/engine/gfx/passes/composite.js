// @ts-check
// Composite / shade pass → hdr (RGBA16F, or RGBA8 without float targets).
// The maths lives in shaders/composite.glsl.js (documented there, including how sky pixels, the framing band and the
// analytic point lights are treated).
//
// Inputs beyond the textures: the resolved environment E (renderer.js resolveEnv). The point-light term reads the
// frame's light list and the scene texture through E.ctx (the PassContext; set by resolveEnv when the renderer passes
// it) — without it the term is simply off.
//
//   * DARKNESS MAP: E.darkMap = { on, cols, rows, data, x, y, tile, version } is filled by renderer.setDarkMap(). The
//     R8 texture (LINEAR, clamped) lives HERE and is uploaded when `version` changed — so a context restore or a new
//     pass instance needs no call from outside. While it is on the pass uploads the UN-dimmed play-plane colours
//     (E.ambNear0 / ambFar0 / sunColor0) and the shader dims per pixel.
//   * breath: the analytic term of a 'point' light swells by ± env.lights.breath (a few per cent) over
//     env.lights.breathPeriod seconds, stepped at 10 Hz, phase from the light's world position. Only the composite sees
//     it: the GI scene and the bloom source stay steady (a flickering light that feeds the GI makes the surroundings
//     boil once palette-snapped).
//   * arrival: a 'point' light new to the view (just switched on) reaches full strength over env.lights.arrive ticks.

import { createProgram, createTarget, createTexture, hdrFormat, FULLSCREEN_VS } from '../gl.js';
import { COMPOSITE_FS, MAX_POINTS, MAX_AREAS } from '../shaders/composite.glsl.js';
import { MAX_CLS } from './gbuffer.js';
import { MAT_MAX, materialBytes, materialVersion } from '../material.js';

export const COMPOSITE_MODE = Object.freeze({ normal: 0, fog: 1, light: 2, haze: 3 });

/** Analytic lights shown in FULL per view; the ones after them fade over POINT_FADE px of key (see gatherPoints). */
export const POINT_BUDGET = 12;
const POINT_FADE = 96, POINT_EDGE = 48, MAX_CAND = 64;
/** A 'point' light that is new to the view (just switched on) reaches its full strength over this many ticks (3–12
 *  reads as a light coming on, 0 is a pop); env.lights.arrive overrides it, 0 = at once. */
const POINT_ARRIVE = 9, MAX_TRACK = 48;

const srgbToLin = (/** @type {number} */ c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linToSrgb = (/** @type {number} */ c) => (c <= 0 ? 0 : c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

/** light kinds as the renderer stores them (renderer.addLight) */
export const LIGHT_KIND = Object.freeze({ plain: 0, point: 1, spark: 2, glow: 3 });
const LIGHT_NAMES = ['plain', 'point', 'spark', 'glow'];
/** A light the budget shows at less than this share is counted as dropped (stats.lightBudget) and named on the console. */
const DROP_W = 0.25;
/** Key offset of a light marked `important`: it sorts ahead of every other light, so the budget never fades it. */
const IMPORTANT_KEY = -8192;

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number }} size   BUF size
 */
export function createCompositePass(gl, caps, size) {
  const W = size.width, H = size.height;
  const fmt = { ...hdrFormat(gl, caps), filter: gl.NEAREST };
  const target = createTarget(gl, { width: W, height: H, attachments: [fmt] });
  /** second HDR target for debug views, so the frame's hdr stays intact for capture() */
  const scratch = createTarget(gl, { width: W, height: H, attachments: [fmt] });
  const prog = createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS, 'composite');
  const L = prog.loc;
  gl.useProgram(prog.program);
  gl.uniform1i(L.u_albedo, 0);
  gl.uniform1i(L.u_aux, 1);
  gl.uniform1i(L.u_sunTex, 2);
  gl.uniform1i(L.u_giTex, 3);
  gl.uniform1i(L.u_shaftsTex, 4);
  gl.uniform1i(L.u_giDir, 5);
  gl.uniform1i(L.u_scene, 6);
  gl.uniform1i(L.u_darkMap, 7);
  gl.uniform1i(L.u_mat, 8);
  gl.uniform1i(L.u_matTab, 9);
  // the material table (gfx/material.js) as a MAT_MAX × 2 texture, re-uploaded when a row is added
  const matBytes = new Uint8Array(MAT_MAX * 8), matK = new Float32Array(4), unlitU = new Float32Array(4);
  const matTab = createTexture(gl, { width: MAT_MAX, height: 2, data: materialBytes(matBytes) });
  let matVer = materialVersion();
  const syncMaterials = () => {
    const v = materialVersion();
    if (v === matVer) return;
    matVer = v;
    gl.bindTexture(gl.TEXTURE_2D, matTab);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAT_MAX, 2, gl.RGBA, gl.UNSIGNED_BYTE, materialBytes(matBytes));
  };
  gl.uniform2f(L.u_invBuf, 1 / W, 1 / H);
  const gi4 = new Float32Array(4), fog2 = new Float32Array(4), frame = new Float32Array(4);
  const ptPos = new Float32Array(MAX_POINTS * 4), ptCol = new Float32Array(MAX_POINTS * 4), ptExt = new Float32Array(MAX_POINTS * 4), ptKey = new Float32Array(MAX_POINTS);
  // candidates of the frame before the soft budget (gatherPoints)
  const cKey = new Float32Array(MAX_CAND), cClaim = new Float32Array(MAX_CAND), cPos = new Float32Array(MAX_CAND * 4), cCol = new Float32Array(MAX_CAND * 4), cExt = new Float32Array(MAX_CAND * 4);
  // ARRIVAL of a 'point' light: lights the pass has seen, by world position, and how far each has come in (0..1).
  // Not reset by settle(): tools settle on every tick while they time a light coming on. A new env object (a new
  // scene, a tool's env patch) starts afresh: the lights of the first frame after it are simply there.
  const trX = new Float32Array(MAX_TRACK), trY = new Float32Array(MAX_TRACK), trV = new Float32Array(MAX_TRACK), trSeen = new Int32Array(MAX_TRACK).fill(-1e9);
  let trFrame = 0, trTime = NaN, /** @type {any} */ trEnv = null, trFresh = true;
  /**
   * How far the light at world (wx, wy) has come in. A light that stands still keeps its entry (within 2 px); one that
   * moves (a carried or swinging light) takes the nearest entry no other light has claimed this frame, within 24 px; a
   * light the pass has not seen starts at 0. exactOnly: the first of two passes over the lights — the lights that stand
   * claim their own entries before a new neighbour could take one.
   * @param {number} wx @param {number} wy @param {number} step share of the ramp this frame
   * @param {boolean} exactOnly @returns {number} 0..1, or −1 (exactOnly: no entry at this place)
   */
  function arrive(wx, wy, step, exactOnly) {
    let free = -1, old = 0, best = -1, bd = 576;
    for (let i = 0; i < MAX_TRACK; i++) {
      if (trFrame - trSeen[i] > 30) { if (free < 0) free = i; continue; }          // forgotten: off or long out of reach
      const dx = trX[i] - wx, dy = trY[i] - wy, d2 = dx * dx + dy * dy;
      if (d2 < 4) {
        if (trSeen[i] !== trFrame) { trV[i] = Math.min(1, trV[i] + step); trSeen[i] = trFrame; trX[i] = wx; trY[i] = wy; }
        return trV[i];
      }
      if (trSeen[i] !== trFrame && d2 < bd) { bd = d2; best = i; }
      if (trSeen[i] < trSeen[old]) old = i;
    }
    if (exactOnly) return -1;
    if (best >= 0) { trV[best] = Math.min(1, trV[best] + step); trSeen[best] = trFrame; trX[best] = wx; trY[best] = wy; return trV[best]; }
    // every entry is held by a light of THIS frame (more 'point' lights than MAX_TRACK): this one is simply there
    // (evicting the oldest entry would take it from another light of this frame, which would then never come on)
    if (free < 0 && trSeen[old] === trFrame) return 1;
    const k = free >= 0 ? free : old;
    trX[k] = wx; trY[k] = wy; trV[k] = trFresh || step >= 1 ? 1 : Math.min(1, step); trSeen[k] = trFrame;
    return trV[k];
  }
  /** analytic lights of the last frame: candidates in reach of the view, slots uploaded; `dropped` = lights shown at less
   *  than a quarter of their strength because the budget was full (their ctx.lights indices in droppedIdx[0 … dropped−1]), `overCap` =
   *  candidates past MAX_CAND that were not even considered */
  const pointStats = { candidates: 0, used: 0, budget: POINT_BUDGET, slots: MAX_POINTS, dropped: 0, droppedIdx: new Int16Array(MAX_CAND), overCap: 0 };
  const cIdx = new Int16Array(MAX_CAND), cEdge = new Float32Array(MAX_CAND);
  /** light keys already named on the console (a light is named once) */
  const warnedLights = new Set();
  const droppedW = new Float32Array(MAX_CAND);
  let dropSig = 0;
  /** @param {any} l */
  const lightKey = (l) => l.name || `${LIGHT_NAMES[l.kind] || 'plain'} at view ${Math.round(l.x - 1)},${Math.round(l.y - 1)}`;
  /** ONE console line for the lights the budget faded out this frame that were not named before. Allocates only when
   *  it writes. @param {any[]} lights @param {number} dropped @param {number} nc @param {number} budget */
  function warnDropped(lights, dropped, nc, budget) {
    if (warnedLights.size > 96) return;
    const names = [];
    let fresh = 0;
    // named lights first (the ones the scene's author cares about), then the rest
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < dropped; k++) {
      const l = lights[pointStats.droppedIdx[k]];
      if (!l.name !== (pass === 1)) continue;
      const key = lightKey(l);
      if (warnedLights.has(key)) continue;
      warnedLights.add(key); fresh++;
      if (names.length < 4) names.push(`"${key}" ${Math.round(droppedW[k] * 100)} %`);
    }
    if (fresh === 0) return;
    console.warn(`[renderer] light budget: ${nc} analytic lights reach the view and ${budget} are shown in full (env.lights.budget; ` +
      `important lights first, then nearest the view centre). Faded out: ${names.join(', ')}${fresh > names.length ? `, +${fresh - names.length} more` : ''}. ` +
      `Mark the light that must stay { important: true }, merge small lights (a string of lamps = a few lights), drop fills, ` +
      `or raise env.lights.budget (max ${MAX_POINTS}). stats.lightBudget lists them.`);
  }
  const ptV = new Float32Array(3), frz = new Float32Array(4), clsScroll0 = new Int32Array(MAX_CLS * 2);
  const D_CLSZ = new Float32Array(MAX_CLS).fill(-10), D_CLSPAR = new Float32Array(MAX_CLS * 2).fill(1);
  const D_ZERO2 = new Float32Array(2), D_ONE2 = new Float32Array([1, 1]);
  // darkness map: R8, one texel per tile; `noDark` stands in while no map is set
  const R8 = { internalFormat: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, filter: gl.LINEAR };
  const noDark = createTexture(gl, { width: 1, height: 1, data: new Uint8Array([255]), ...R8 });
  /** @type {WebGLTexture|null} */ let darkTex = null;
  let darkW = 0, darkH = 0, darkVer = -1;
  const darkU = new Float32Array(4), darkRect = new Float32Array(4);
  /** @type {{ tex: WebGLTexture, u: Float32Array, rect: Float32Array }} */
  const darkOut = { tex: noDark, u: darkU, rect: darkRect };
  /** Upload E.darkMap when it changed; true while a map is usable. @param {any} E */
  function syncDarkMap(E) {
    const m = E.darkMap;
    if (!m || !m.on || !m.data || !(m.cols > 0 && m.rows > 0) || m.data.length < m.cols * m.rows) return false;
    if (m.version === darkVer && darkTex) return true;
    gl.activeTexture(gl.TEXTURE7);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (!darkTex || m.cols !== darkW || m.rows !== darkH) {
      if (darkTex) gl.deleteTexture(darkTex);
      darkTex = createTexture(gl, { width: m.cols, height: m.rows, data: m.data, ...R8 });
      darkW = m.cols; darkH = m.rows;
    } else {
      gl.bindTexture(gl.TEXTURE_2D, darkTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, darkW, darkH, gl.RED, gl.UNSIGNED_BYTE, m.data);
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    darkVer = m.version;
    return true;
  }
  const skyA = new Float32Array(4), skyB = new Float32Array(4), skyG = new Float32Array(4), skyP = new Float32Array(4), skyQ = new Float32Array(4);
  const beamBuf = new Float32Array(12), beamU = beamBuf;
  const beamA = beamBuf.subarray(0, 4), beamB = beamBuf.subarray(4, 8), beamC = beamBuf.subarray(8, 12);

  /**
   * The frame's analytic lights ('point' lights, sparks, 'glow' lights, pools of plain lights in the dark) → the
   * uniform arrays. Returns the slots in use.
   *
   * A SOFT budget instead of a hard cut. Every candidate has a key (px from the view centre − its radius; sparks before
   * 'point' lights before 'glow' lights before pools). POINT_BUDGET lights are shown in full; a light further down the
   * order is weighted  w = clamp(POINT_BUDGET − (soft count of the lights ahead of it), 0, 1), where a light counts as
   * "ahead" over a POINT_FADE px ramp of the key difference and a light that is entering the view claims its place over
   * the first half of its reach inside the cull border (at least POINT_EDGE px; it lights next to nothing there yet)
   * and with its own rising intensity. So no slot ever changes hands at full strength: the last pool fades out over
   * about 96 px of camera travel while the next one fades in. A light added with `important: true` sorts ahead of all of
   * them (it is never faded by the budget). A light the budget shows at under a quarter of its strength is counted in
   * pointStats.dropped and named once on the console.
   * @param {any} E @returns {number} slots in use
   */
  function gatherPoints(E) {
    const ctx = E.ctx, lights = ctx && ctx.lights, pt = E.pt;
    if (!lights || !ctx.scene || pt[0] <= 0) return 0;
    const fall = pt[1], cut = pt[2];
    // breath of the 'point' lights: amplitude and the stepped clock (radians per world px of phase below)
    const bAmp = E.ptBreath[0], bT = E.ptBreath[1];
    const camX = E.camI[0], camY = E.camI[1];
    const pool = E.pool, tint = E.ptTint;
    const budget = pt[3] >= 1 ? Math.min(MAX_POINTS, pt[3]) : POINT_BUDGET;   // env.lights.budget
    // arrival clock: TICKS (1/60 s) since the last rendered frame — not frames: a tool that steps 150 ticks and renders
    // once must find the light fully there (0 for a second render of the same tick; time running backwards = afresh)
    const tNow = E.time[0], dtk = tNow > trTime ? (tNow - trTime) * 60 : tNow === trTime ? 0 : 1e6;
    const arriveN = E.ptArrive >= 0 ? E.ptArrive : POINT_ARRIVE, aStep = arriveN > 0 ? dtk / arriveN : 1;
    if (ctx.env !== trEnv) { trEnv = ctx.env; trFresh = true; trSeen.fill(-1e9); }
    trFrame++; trTime = tNow;
    for (let i = 0; i < lights.length; i++) { const l = lights[i]; if (l.kind === 1 && l.intensity > 0 && l.radius > 0) arrive(l.x + camX, l.y + camY, aStep, true); }
    ctx.pointRampFrame = ctx.frame;                          // l.ramp of this frame's kind-1 lights is valid (bloom.js)
    let nc = 0, over = 0;
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      if (!(l.intensity > 0) || !(l.radius > 0)) continue;
      if (l.kind !== 1 && l.kind !== 2 && l.kind !== 3 && !(pool[0] > 0 && l.intensity >= pool[2] && l.radius >= 24)) continue;
      // shader kind marker in ptCol.a: > 0 point / glow, < 0 spark, 0 pool
      let gain = l.intensity, rad = l.radius, mark = 1;
      if (l.kind === 1) {
        // a light that has just come on reaches full strength over POINT_ARRIVE ticks (smoothstep); bloom reads l.ramp
        const a = arrive(l.x + camX, l.y + camY, aStep, false), ar = a * a * (3 - 2 * a);
        /** @type {any} */ (l).ramp = ar; gain *= ar;
        if (bAmp > 0) gain *= 1 + bAmp * Math.sin(bT + (l.x + camX) * 0.731 + (l.y + camY) * 0.377);
      }
      if (l.kind === 2) {
        // a spark: the caller sets its intensity (a trace in a lit scene, about 1 in full darkness, more in a flash);
        // env.lights.spark.lit is the least share a lit scene keeps of it
        const sp = E.spark;
        gain = sp[0] * Math.min(1.6, Math.max(l.intensity, sp[2] * Math.min(1, l.intensity * 10)));
        if (!(gain > 0.004)) continue;
        rad = l.radius * sp[1]; mark = -1;
      } else if (l.kind === 3) {
        // 'glow': the point term in the light's own colour, whatever the scene's darkness (a glowing patch that must
        // light its ground); smooth, dithered falloff like a point light
        gain = l.intensity * E.glowL[0]; rad = l.radius * E.glowL[1]; mark = 1e-3;
        if (!(gain > 0.004)) continue;
      } else if (l.kind !== 1) {
        // a plain light in a dark scene: a pool on the surfaces round it (pool[0] = k × darkness, resolveEnv)
        gain = pool[0] * Math.min(1.5, l.intensity); rad = l.radius * pool[1]; mark = 0;
        if (!(gain > 0.004)) continue;
      }
      const reach = rad * cut;
      if (l.x < -reach || l.y < -reach || l.x > W + reach || l.y > H + reach) continue;
      if (nc >= MAX_CAND) { over++; continue; }
      const dxc = l.x - W * 0.5, dyc = l.y - H * 0.5;
      // order: important lights first, then sparks, then point lights, then 'glow' lights, pools last
      cKey[nc] = Math.sqrt(dxc * dxc + dyc * dyc) - rad + (l.kind === 2 ? -4096 : l.kind === 1 ? 0 : l.kind === 3 ? 2048 : 4096) + (l.important ? IMPORTANT_KEY : 0);
      cIdx[nc] = i;
      // how much of a place this light claims: 0 on the cull border (it lights no pixel of the view there), 1 from
      // half its reach inside it; a light that is coming on claims with its rising intensity
      const inX = Math.min(l.x + reach, W + reach - l.x), inY = Math.min(l.y + reach, H + reach - l.y);
      cEdge[nc] = Math.min(1, Math.min(inX, inY) / Math.max(POINT_EDGE, reach * 0.5));
      cClaim[nc] = cEdge[nc] * (l.kind === 1 ? Math.min(1, l.intensity * 2) : 1);
      // colour: env.lights.color when the scene fixes one, else the light's own; × intensity × env.lights.tint
      // (a POOL keeps its light's own colour unless env.lights.pool.own is false)
      const o = nc * 4;
      const lc = E.ptColor[3] > 0.5 && (l.kind === 1 || l.kind === 2 || (l.kind !== 3 && !(pool[3] > 0.5))) ? E.ptColor : l.color;
      cPos[o] = l.x; cPos[o + 1] = l.y; cPos[o + 2] = Math.max(1, rad * fall); cPos[o + 3] = reach;
      // shape: aspect (height / width of the pool) and soft (a flat-topped bell, no core)
      const asp = /** @type {any} */ (l).aspect;
      cExt[o] = asp > 0 ? asp : 1; cExt[o + 1] = /** @type {any} */ (l).soft ? 1 : 0; cExt[o + 2] = 0; cExt[o + 3] = 0;
      cCol[o] = lc[0] * gain * tint[0]; cCol[o + 1] = lc[1] * gain * tint[1];
      cCol[o + 2] = lc[2] * gain * tint[2]; cCol[o + 3] = mark;
      nc++;
    }
    const soft = nc > budget;
    let n = 0, dropped = 0;
    for (let i = 0; i < nc; i++) {
      let w = 1;
      const key = cKey[i];
      if (soft) {
        let ahead = 0;
        for (let k = 0; k < nc; k++) {
          if (k === i) continue;
          const s = (key - cKey[k]) * (1 / POINT_FADE) + 0.5;
          if (s > 0) ahead += cClaim[k] * (s < 1 ? s : 1);
        }
        w = budget - ahead;
        // a light in the middle of the view that the budget fades: counted, named once (a light at the cull border
        // that only fades in or out of the view is the budget working, not a loss)
        if (w < DROP_W && cEdge[i] >= 1) { droppedW[dropped] = Math.max(0, w); pointStats.droppedIdx[dropped++] = cIdx[i]; }
        if (!(w > 0.004)) continue;
        if (w > 1) w = 1;
      }
      let j = n < MAX_POINTS ? n : MAX_POINTS - 1;
      if (n >= MAX_POINTS && key >= ptKey[j]) {
        if (!(soft && w < DROP_W)) { droppedW[dropped] = 0; pointStats.droppedIdx[dropped++] = cIdx[i]; }
        continue;
      }
      while (j > 0 && ptKey[j - 1] > key) {                // insertion sort, nearest first
        ptKey[j] = ptKey[j - 1];
        for (let c = 0; c < 4; c++) { ptPos[j * 4 + c] = ptPos[(j - 1) * 4 + c]; ptCol[j * 4 + c] = ptCol[(j - 1) * 4 + c]; ptExt[j * 4 + c] = ptExt[(j - 1) * 4 + c]; }
        j--;
      }
      ptKey[j] = key;
      const o = j * 4, s = i * 4;
      ptPos[o] = cPos[s]; ptPos[o + 1] = cPos[s + 1]; ptPos[o + 2] = cPos[s + 2]; ptPos[o + 3] = cPos[s + 3];
      ptCol[o] = cCol[s] * w; ptCol[o + 1] = cCol[s + 1] * w; ptCol[o + 2] = cCol[s + 2] * w; ptCol[o + 3] = cCol[s + 3];
      ptExt[o] = cExt[s]; ptExt[o + 1] = cExt[s + 1]; ptExt[o + 2] = cExt[s + 2]; ptExt[o + 3] = cExt[s + 3];
      if (n < MAX_POINTS) n++;
    }
    trFresh = false;
    pointStats.candidates = nc; pointStats.used = n; pointStats.dropped = dropped; pointStats.overCap = over;
    // names only when the set of faded lights changed (no strings built per frame while it holds)
    let h = 0;
    for (let k = 0; k < dropped; k++) { const l = lights[pointStats.droppedIdx[k]]; h = Math.imul(h ^ (pointStats.droppedIdx[k] + 1), 16777619); h = Math.imul(h ^ Math.round(l.x), 16777619); h = Math.imul(h ^ Math.round(l.y), 16777619); }
    if (dropped > 0 && h !== dropSig) warnDropped(lights, dropped, nc, budget);
    dropSig = h;
    if (over > 0 && !warnedLights.has('#over')) {
      warnedLights.add('#over');
      console.warn(`[renderer] light budget: more than ${MAX_CAND} analytic lights reach the view; ${over} were ignored this frame. Merge small lights (a string of lamps = a few lights, not one each).`);
    }
    return n;
  }

  return {
    target, scratch, pointStats,
    get texture() { return target.tex[0]; },
    /** The darkness map as the last render() bound it (for the fx pass's lit primitives): texture + u_dark / u_darkRect. */
    get dark() { darkOut.tex = darkU[3] > 0.5 && darkTex ? darkTex : noDark; return darkOut; },
    /** the material table texture (MAT_MAX × 2), in step with gfx/material.js (the fx pass reads `reflect` from it) */
    get materials() { gl.activeTexture(gl.TEXTURE9); syncMaterials(); gl.activeTexture(gl.TEXTURE0); return matTab; },
    /**
     * @param {{ gAlbedo: WebGLTexture, gAux: WebGLTexture, sun: WebGLTexture, gi: WebGLTexture,
     *           giDir: WebGLTexture|null, shafts: WebGLTexture }} t   input textures
     * @param {any} E resolved environment (camera and time included)
     * @param {number} [mode] COMPOSITE_MODE
     * @param {import('../gl.js').Target} [out] defaults to the hdr target
     */
    render(t, E, mode = 0, out = target) {
      out.bind();
      gl.disable(gl.BLEND);
      gl.useProgram(prog.program);
      const nPts = gatherPoints(E);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.gAlbedo);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.gAux);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t.sun);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t.gi);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, t.shafts);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, t.giDir || t.gi);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, nPts > 0 ? E.ctx.scene : t.gAlbedo);
      // darkness map: on → the shader dims the play plane per pixel from the un-dimmed colours
      const mapOn = E.darkU[3] > 0.5 && syncDarkMap(E);
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, mapOn && darkTex ? darkTex : noDark);
      // materials: gMat + the table. Off (x = 0) while no layer or style names a material or an ao byte
      const gm = /** @type {any} */ (t).gMat;
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, gm || noDark);
      gl.activeTexture(gl.TEXTURE9); syncMaterials(); gl.bindTexture(gl.TEXTURE_2D, matTab);
      const mk = E.matK;
      matK[0] = gm && /** @type {any} */ (t).matOn ? 1 : 0; matK[1] = mk ? mk[1] : 0.6; matK[2] = mk ? mk[2] : 0.3; matK[3] = mk ? mk[3] : 0;
      gl.uniform4fv(L.u_matK, matK);
      {
        // an unlit px keeps its albedo as the final tone: undo the grade the LUT pass will apply (as env.frame does)
        const g = E.grade, tint = E.tint, ex = Math.max(1e-3, g[0]);
        unlitU[0] = 1 / Math.max(1e-3, g[1]);
        unlitU[1] = 1 / (ex * Math.max(1e-3, tint[0])); unlitU[2] = 1 / (ex * Math.max(1e-3, tint[1])); unlitU[3] = 1 / (ex * Math.max(1e-3, tint[2]));
        gl.uniform4fv(L.u_unlit, unlitU);
      }
      if (mapOn) {
        const m = E.darkMap, tile = m.tile > 0 ? m.tile : 8;
        darkU[0] = E.darkU[0]; darkU[1] = E.darkU[1]; darkU[2] = E.darkU[2]; darkU[3] = 1;
        darkRect[0] = m.x; darkRect[1] = m.y; darkRect[2] = 1 / (m.cols * tile); darkRect[3] = 1 / (m.rows * tile);
        gl.uniform4fv(L.u_darkRect, darkRect);
        gl.uniform3fv(L.u_giSky, E.giSkyL);
      } else { darkU[0] = 0; darkU[1] = 0; darkU[2] = 1; darkU[3] = 0; }
      gl.uniform4fv(L.u_dark, darkU);
      gl.uniform4fv(L.u_ptDith, E.ptDith);
      gl.uniform4fv(L.u_ptW, E.ptW);
      gl.uniform4fv(L.u_poolQ, E.poolQ);
      gl.uniform4fv(L.u_toe2, E.toe2);
      gl.uniform4fv(L.u_ambL, E.ambL);
      gl.uniform4fv(L.u_warm, E.warm);
      // the well of the sky in flat levels: the sky pass's numbers (gbuffer.js), view = buffer − pad
      const sl = E.skyLv;
      if (sl[0] > 0.5) {
        const vw = W - 2, vh = H - 2, ry = (sl[2] > 0 ? sl[2] : E.skyGlow[2]) * vh;
        skyA[0] = E.skyTop[0]; skyA[1] = E.skyTop[1]; skyA[2] = E.skyTop[2]; skyA[3] = sl[0];
        skyB[0] = E.skyBottom[0]; skyB[1] = E.skyBottom[1]; skyB[2] = E.skyBottom[2]; skyB[3] = sl[1];
        skyG[0] = E.skyGlowColor[0]; skyG[1] = E.skyGlowColor[1]; skyG[2] = E.skyGlowColor[2]; skyG[3] = sl[3];
        skyP[0] = E.skyGlow[0] * vw; skyP[1] = E.skyGlow[1] * vh; skyP[2] = 1 / Math.max(1, E.skyGlow[2] * vh); skyP[3] = 1 / Math.max(1, ry);
        skyQ[0] = E.skyGlowPar || 0; skyQ[1] = E.skyGlowParY || 0; skyQ[2] = vh; skyQ[3] = 0;
        gl.uniform4fv(L.u_skyB, skyB); gl.uniform4fv(L.u_skyG, skyG); gl.uniform4fv(L.u_skyP, skyP); gl.uniform4fv(L.u_skyQ, skyQ);
        if (sl[3] > 0.5) gl.uniform3fv(L.u_skyRamp, E.skyRamp);
      } else skyA[3] = 0;
      gl.uniform4fv(L.u_skyA, skyA);
      gl.uniform2f(L.u_camera, E.camI[0], E.camI[1]);
      // rigid background: scroll classes (gbuffer.js) — every term behind the play plane is evaluated in the
      // pixel's own layer space / at its home view; absent → one world class, nothing frozen
      const cls = E.cls;
      if (cls) {
        gl.uniform1fv(L.u_clsZ, cls.z); gl.uniform1i(L.u_clsWorld, cls.world); gl.uniform1i(L.u_clsSky, cls.sky);
        gl.uniform1i(L.u_clsCount, cls.count); gl.uniform2iv(L.u_clsScroll, cls.scroll); gl.uniform2fv(L.u_clsPar, cls.par);
        gl.uniform2fv(L.u_camRange, cls.camRange); gl.uniform2fv(L.u_farPar, cls.farPar);
      } else {
        gl.uniform1fv(L.u_clsZ, D_CLSZ); gl.uniform1i(L.u_clsWorld, 0); gl.uniform1i(L.u_clsSky, -1); gl.uniform1i(L.u_clsCount, 1);
        clsScroll0[0] = E.camI[0] - 1; clsScroll0[1] = E.camI[1] - 1;
        gl.uniform2iv(L.u_clsScroll, clsScroll0); gl.uniform2fv(L.u_clsPar, D_CLSPAR);
        gl.uniform2fv(L.u_camRange, D_ZERO2); gl.uniform2fv(L.u_farPar, D_ONE2);
      }
      const frozen = !!(/** @type {any} */ (t).frozen) && !!cls && E.frz[2] > 0.5;
      frz[0] = frozen ? E.frz[0] : 0; frz[1] = frozen ? E.frz[1] : 0; frz[2] = frozen ? 1 : 0; frz[3] = 0;
      gl.uniform4fv(L.u_frz, frz);
      if (frozen) gl.uniform4fv(L.u_frzBand, E.frzBand);
      gl.uniform1i(L.u_frzCls, frozen && E.frzOverlay && cls.far >= 0 ? cls.far : -1);
      gl.uniform4fv(L.u_giFar, E.giFar);
      gl.uniform3fv(L.u_ambNear, mapOn ? E.ambNear0 : E.ambNear);
      gl.uniform3fv(L.u_ambFar, mapOn ? E.ambFar0 : E.ambFar);
      gl.uniform3fv(L.u_sunColor, mapOn ? E.sunColor0 : E.sunColor);
      // the same three for pixels behind the play plane: dimmed by the scene's constant darkness, not by env.dark
      gl.uniform3fv(L.u_ambNearF, E.farAmbNear);
      gl.uniform3fv(L.u_ambFarF, E.farAmbFar);
      gl.uniform3fv(L.u_sunColorF, E.farSun);
      gl.uniform4fv(L.u_sun, E.sun);
      // the GI normal term uses the pass's direction texture when there is one, else the fluence gradient
      gi4[0] = E.gi[0]; gi4[1] = E.gi[1]; gi4[2] = E.gi[2]; gi4[3] = t.giDir ? E.gi[3] : 0;
      gl.uniform4fv(L.u_gi, gi4);
      gl.uniform4fv(L.u_light, E.light);
      gl.uniform3fv(L.u_fogNear, E.fogNear);
      gl.uniform3fv(L.u_fogFar, E.fogFar);
      gl.uniform4fv(L.u_fog, E.fog);
      // height fog: world-anchored when env.fog.baseY is given, else anchored to the view bottom
      fog2[0] = E.fog2[0] === E.fog2[0] ? E.fog2[0] : E.camI[1] + (H - 2);
      fog2[1] = E.fog2[1]; fog2[2] = E.fog2[2]; fog2[3] = E.fog2[3];
      gl.uniform4fv(L.u_fog2, fog2);
      gl.uniform3fv(L.u_shaft, E.shaft);
      gl.uniform4fv(L.u_shaftCol, E.shaftCol);
      gl.uniform4fv(L.u_shaftQ, E.shaftQ);
      gl.uniform4fv(L.u_far, E.far);
      gl.uniform4fv(L.u_far2, E.far2);
      gl.uniform4fv(L.u_misc, E.misc);
      // beam pattern of this frame, published by the shafts pass (ctx.shaftBeam); absent → threshold its output
      const sb = frozen ? E.frzBeam : E.ctx && E.ctx.shaftBeam;
      if (sb && sb[0] > 0.5) {
        beamU[0] = sb[1]; beamU[1] = sb[2]; beamU[2] = sb[3]; beamU[3] = sb[4];
        beamU[4] = sb[5]; beamU[5] = sb[6]; beamU[6] = sb[7]; beamU[7] = sb[8];
        beamU[8] = sb[9]; beamU[9] = sb[10]; beamU[10] = sb[11]; beamU[11] = sb[12];
      } else beamU[0] = 0;
      gl.uniform4fv(L.u_beamA, beamA);
      gl.uniform4fv(L.u_beamB, beamB);
      gl.uniform4fv(L.u_beamC, beamC);
      // framing band (env.frame): the final tone is fixed, so undo the grade the LUT pass will apply
      // (exposure × tint → sRGB → contrast about 0.5; the shoulder is the identity this far down)
      const fr = E.frame;
      if (fr[3] > 0) {
        const g = E.grade, tint = E.tint, con = Math.max(1e-3, g[1]), exp = Math.max(1e-3, g[0]);
        for (let c = 0; c < 3; c++) {
          const s = (linToSrgb(fr[c]) - 0.5) / con + 0.5;
          frame[c] = srgbToLin(Math.min(1, Math.max(0, s))) / (exp * Math.max(1e-3, tint[c]));
        }
        frame[3] = fr[3];                                  // the band's z (env.frame z, default Z_FRAME .18)
      } else frame[3] = 0;
      gl.uniform4fv(L.u_frame, frame);
      gl.uniform1i(L.u_ptCount, nPts);
      gl.uniform4fv(L.u_actor, E.actor);
      gl.uniform4fv(L.u_toe, E.toe);
      const nAreas = Math.min(MAX_AREAS, E.areaCount | 0);
      gl.uniform1i(L.u_areaCount, nAreas);
      if (nAreas > 0) { gl.uniform4fv(L.u_area, E.area); gl.uniform4fv(L.u_areaCol, E.areaCol); gl.uniform4fv(L.u_areaK, E.areaK); gl.uniform3fv(L.u_areaLv, E.areaLv); }
      // env.rim (light from behind on silhouette edges) and env.fog.layers (a background band's own fog): off = zeros
      gl.uniform4fv(L.u_rimCol, E.rimCol);
      if (E.rimCol[3] > 0.5) {
        gl.uniform4fv(L.u_rim, E.rim); gl.uniform4fv(L.u_rimK, E.rimK); gl.uniform4fv(L.u_rimP, E.rimP);
        // the play layers' extent (world px) in buffer px: buffer px (1, 1) is world px camI
        const pe = E.playExt;
        gl.uniform4i(L.u_rimExt, pe[0] - E.camI[0] + 1, pe[1] - E.camI[1] + 1, pe[2] - E.camI[0] + 1, pe[3] - E.camI[1] + 1);
      }
      gl.uniform4fv(L.u_fogL, E.fogL);
      gl.uniform4fv(L.u_fogLK, E.fogLK);
      if (nPts > 0) {
        gl.uniform4fv(L.u_ptPos, ptPos);
        gl.uniform4fv(L.u_ptCol, ptCol);
        gl.uniform4fv(L.u_ptExt, ptExt);
        gl.uniform3fv(L.u_ptT, E.ptT);
        const lv = E.ptV, k = E.pt[0];                   // step values × k
        ptV[0] = lv[0] * k; ptV[1] = lv[1] * k; ptV[2] = lv[2] * k;
        gl.uniform3fv(L.u_ptV, ptV);
        gl.uniform4fv(L.u_ptOpt, E.ptOpt);
        gl.uniform4fv(L.u_ptQ, E.ptQ);
        gl.uniform3fv(L.u_ptNear, E.ptNear);
        gl.uniform2fv(L.u_ptN, E.ptN);
      }
      gl.uniform1f(L.u_giRange, /** @type {any} */ (t).giRange | 0);   // GI pass RGBA8 fallback (sqrt-encoded)
      gl.uniform1i(L.u_mode, mode);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      return out.tex[0];
    },
    dispose() {
      target.dispose();
      scratch.dispose();
      if (darkTex) gl.deleteTexture(darkTex);
      gl.deleteTexture(noDark);
      gl.deleteTexture(matTab);
      gl.deleteProgram(prog.program);
    },
  };
}
