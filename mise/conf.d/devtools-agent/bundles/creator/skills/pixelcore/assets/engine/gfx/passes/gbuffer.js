// @ts-check
// G-buffer pass: clear → sky → baked layers → dynamic Batch.
//
// Target: BUF ((W+2)×(H+2)), gAlbedo + gAux (RGBA8, NEAREST) + gMat (RG8: material id, ao; gfx/material.js) + DEPTH24. Texture row 0 is the TOP of
// the view. Buffer px (1,1) is world px floor(camera); a baked layer with parallax p draws its
// layer coordinate L at view px `L - floor(camera * p)` (L = layer.x + texel index), so every
// layer stays on the pixel grid.
//
// The pass also owns the "scroll class" table (shaders/common.glsl.js SCROLL_CLASS): one class
// for the world plane, one per parallax layer, one for the screen-anchored sky, sorted near→far.
// lut.js uses it to anchor the dither to each layer's own pixels and present.js to give each
// layer its own sub-pixel scroll remainder.
//
// RIGID BACKGROUND. The table also carries what the composite needs to evaluate every
// lighting / atmosphere term of a background pixel in that pixel's OWN layer space:
//   cls.scroll  per class: layer px = buffer px + scroll (the integer scroll the layer is drawn with)
//   cls.par     per class: parallax
//   cls.far     index of the farthest background layer's class (-1 = none), cls.farPar its parallax,
//               cls.camRange the camera travel of the scene (from the far layer's size)
// and THE SKY BELONGS TO THE FAR LAYER GROUP: with a background layer present, sky pixels take the
// far layer's class (cls.sky = cls.far: same integer scroll, dither anchor and sub-pixel remainder)
// and the sky's gradient / glow are drawn at the pixel's HOME VIEW position (shaders/common.glsl.js
// HOME_VIEW): the view position the far pixel has when it crosses the centre of the screen — so the
// sky is one rigid picture that scrolls with the far layer and still looks as it did at rest.
//
// Baked layers on the GPU
//   * Every layer is scanned once in CELL×CELL (128 px) cells: empty cells are neither uploaded
//     nor drawn. A layer that is mostly full is one texture; a sparse one (a framing
//     foreground) becomes a few rectangles of merged cells.
//   * setLayers() re-uses the textures of the previous set whenever a rectangle of the same size
//     is needed again (texSubImage2D refill instead of delete + create).
//   * updateLayerRect(name, x, y, w, h) re-uploads one rectangle from the layer's CPU arrays.
//   * The CPU arrays are only REFERENCED (never copied). They are needed again for
//     updateLayerRect and a context restore; setLayers(list, { keep: [...] }) drops the
//     references of every other layer once it is uploaded.
//   * renderWide(): the same layers + Batch into a second target with a guard band of g px on
//     every side — the light scene of the GI pass (lights and walls just outside the view).

import { createProgram, createTarget, createTexture, FULLSCREEN_VS } from '../gl.js';
import { SKY_FS, LAYER_VS, LAYER_FS } from '../shaders/gbuffer.glsl.js';
import { DEPTH } from '../depth.js';

export const MAX_CLS = 8;
export const CELL = 128;
const PAD = 1;
const CLEAR_ALBEDO = new Float32Array([0, 0, 0, 0]);
const CLEAR_AUX = new Float32Array([0, 0, 128 / 255, 128 / 255]);
const CLEAR_DEPTH = new Float32Array([1]);
const CLEAR_MAT = new Float32Array([0, 0, 0, 0]);
const mod4 = (v) => ((v % 4) + 4) % 4;
/** a layer whose non-empty cells cover at least this share is uploaded whole */
const DENSE = 0.8;
/** z bytes up to this can emit into the light scene (extract.glsl.js: PLAY_Z_MIN .. below the sky) */
const EMIT_ZB_MAX = 254;

/**
 * @typedef {{ tex: WebGLTexture|null, aux: WebGLTexture|null, mat?: WebGLTexture|null, cx: number, cy: number, cw: number, ch: number }} Chunk
 * @typedef {{ name: string, z: number, px: number, py: number, x: number, y: number, w: number, h: number,
 *             chunks: Chunk[], src: import('../pixelbuf.js').BakedLayer|null, cols: number, rows: number,
 *             cells: Uint8Array }} GpuLayer   cells: bit 0 = not empty, bit 2 = covered by a chunk,
 *             bit 3 = bit 1 is known, bit 1 = holds a pixel that can emit into the light scene
 */

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number, depth?: import('../depth.js').DepthModel }} size   BUF size (+ depth model)
 */
export function createGBufferPass(gl, caps, size) {
  const W = size.width, H = size.height;
  const D = size.depth || DEPTH;
  /** parallax layers behind this depth are background (between WALL and the first background band) */
  const FAR_Z = D.bgStart;
  /** z bytes from this one can emit into the light scene */
  const EMIT_ZB_MIN = Math.round(D.playMin * 255);
  const RG8 = { internalFormat: gl.RG8, format: gl.RG, type: gl.UNSIGNED_BYTE };
  const target = createTarget(gl, { width: W, height: H, depth: true, attachments: [{}, {}, RG8] });
  /** stand-in for u_mat while a layer has no material bytes (the unit must never hold a texture of the wrong kind) */
  const noMat = createTexture(gl, { width: 1, height: 1, ...RG8, data: new Uint8Array(2) });
  const sky = createProgram(gl, FULLSCREEN_VS, SKY_FS, 'sky');
  const layerProg = createProgram(gl, LAYER_VS, LAYER_FS, 'layer');
  gl.useProgram(layerProg.program);
  gl.uniform1i(layerProg.loc.u_albedo, 0);
  gl.uniform1i(layerProg.loc.u_aux, 1);
  gl.uniform1i(layerProg.loc.u_mat, 2);
  gl.uniform1i(layerProg.loc.u_hasMat, 0);
  gl.uniform2f(layerProg.loc.u_bufSize, W, H);

  /** @type {GpuLayer[]} */
  let layers = [];
  /** names whose CPU source is kept after upload (null = all) */
  /** @type {Set<string>|null} */
  let keepSet = null;
  /** @type {import('../gl.js').Target|null} */ let wide = null;
  let wideGuard = 0;
  /** true once a chunk of the current layer set carries material bytes */
  let anyMat = false;
  const warned = new Set();

  // scroll classes (see header)
  const cls = {
    count: 1, world: 0, sky: -1,
    far: -1,                                  // class of the farthest background layer (-1 = none)
    farPar: new Float32Array(2),              // its parallax
    camRange: new Float32Array(2),            // camera travel of the scene in px (0 = the scene is one screen on that axis)
    scroll: new Int32Array(MAX_CLS * 2),      // per-class integer scroll: layer px = buffer px + scroll
    par: new Float32Array(MAX_CLS * 2),       // per-class parallax
    z: new Float32Array(MAX_CLS).fill(-10),
    // per-class sub-pixel remainder (present). Float64 and snapped to 1/4096 px: present.js rounds remainder × scale
    // to whole device px, and without the snap a camera resting a hair under a whole px (k − 1e-8) puts that product
    // on an exact .5 tie that float32 noise breaks differently from frame to frame (a layer presented 2-0-2 device
    // px instead of 1-1-1).
    frac: new Float64Array(MAX_CLS * 2),
    anchor: new Int32Array(MAX_CLS * 2),      // per-class dither anchor, mod 4 (lut)
    // per-class source data
    kind: new Uint8Array(MAX_CLS),            // 0 world, 1 parallax layer, 2 screen
    px: new Float64Array(MAX_CLS), py: new Float64Array(MAX_CLS),
    lx: new Float64Array(MAX_CLS), ly: new Float64Array(MAX_CLS),
  };
  let warnedClasses = false;
  const glowPx = new Float32Array(3), skyU = new Float32Array(6);
  const stats = { layers: 0, chunks: 0, bytes: 0, fullBytes: 0, reused: 0, created: 0, uploads: 0, rectUploads: 0 };

  function freeLayers() {
    for (const l of layers) for (const c of l.chunks) { if (c.tex) gl.deleteTexture(c.tex); if (c.aux) gl.deleteTexture(c.aux); if (c.mat) gl.deleteTexture(c.mat); }
    layers = [];
  }

  /** @param {import('../pixelbuf.js').BakedLayer[]} list */
  function buildClasses(list) {
    /** @type {Array<{ kind: number, z: number, px: number, py: number, lx: number, ly: number }>} */
    const cs = [{ kind: 0, z: D.Z.SURFACE, px: 1, py: 1, lx: 0, ly: 0 }];
    let skyLayer = false, farLayer = null;
    for (const l of list) {
      const px = l.parallax ? l.parallax[0] : 1, py = l.parallax ? l.parallax[1] : 1;
      if (px === 1 && py === 1) continue;
      if (l.z >= D.skyZ) skyLayer = true;
      if (l.z > FAR_Z && (!farLayer || l.z > farLayer.z)) farLayer = l;
      cs.push({ kind: 1, z: l.z, px, py, lx: l.x || 0, ly: l.y || 0 });
    }
    // sky pixels join the farthest background layer's class; a screen-anchored sky class only without one
    if (!skyLayer && !farLayer) cs.push({ kind: 2, z: 1.0, px: 0, py: 0, lx: 0, ly: 0 });
    cs.sort((a, b) => a.z - b.z);
    if (cs.length > MAX_CLS) {
      if (!warnedClasses) { warnedClasses = true; console.warn(`[gbuffer] more than ${MAX_CLS - 2} parallax layers: the farthest share the world scroll class`); }
      // keep world, sky and the nearest layers
      while (cs.length > MAX_CLS) {
        let k = cs.length - 1;
        while (k >= 0 && cs[k].kind !== 1) k--;
        cs.splice(k, 1);
      }
    }
    cls.count = cs.length; cls.sky = -1; cls.far = -1;
    cls.z.fill(-10);
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      cls.kind[i] = c.kind; cls.px[i] = c.px; cls.py[i] = c.py; cls.lx[i] = c.lx; cls.ly[i] = c.ly;
      cls.par[i * 2] = c.px; cls.par[i * 2 + 1] = c.py;
      if (c.kind === 0) cls.world = i;
      else if (c.kind === 2) cls.sky = i;
      if (c.kind === 1) { cls.z[i] = c.z; if (farLayer && c.z === farLayer.z) cls.far = i; }
    }
    if (cls.far >= 0 && !skyLayer) cls.sky = cls.far;
    // camera travel of the scene, from the far layer's size (a layer is view + travel · parallax wide)
    cls.farPar[0] = cls.far >= 0 ? cls.px[cls.far] : 1; cls.farPar[1] = cls.far >= 0 ? cls.py[cls.far] : 1;
    cls.camRange[0] = farLayer && cls.farPar[0] > 0 ? Math.max(0, Math.round((farLayer.width - (W - 2 * PAD)) / cls.farPar[0])) : 0;
    cls.camRange[1] = farLayer && cls.farPar[1] > 0 ? Math.max(0, Math.round((farLayer.height - (H - 2 * PAD)) / cls.farPar[1])) : 0;
  }

  /**
   * Is any pixel of a cell not empty (z byte != 0)? Stops at the first one, so only empty cells
   * are read in full. (aux as little-endian u32: byte 0 = z, byte 1 = emissive.)
   * @param {Uint32Array} u @param {number} w @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1
   * @returns {number} 1 or 0
   */
  function cellFilled(u, w, x0, y0, x1, y1) {
    for (let y = y0; y < y1; y++) {
      const o = y * w;
      for (let x = x0; x < x1; x++) if ((u[o + x] & 255) !== 0) return 1;
    }
    return 0;
  }

  /** Does a cell hold a pixel that can emit into the light scene? (Read lazily: emissiveInView.) */
  function cellEmissive(u, w, x0, y0, x1, y1) {
    for (let y = y0; y < y1; y++) {
      const o = y * w;
      for (let x = x0; x < x1; x++) {
        const v = u[o + x];
        if ((v & 0xff00) !== 0) { const zb = v & 255; if (zb >= EMIT_ZB_MIN && zb <= EMIT_ZB_MAX) return true; }
      }
    }
    return false;
  }

  /** u32 view of a layer's aux bytes (or null when the array is not 4-byte aligned) */
  function auxWords(/** @type {Uint8Array|Uint8ClampedArray} */ aux, /** @type {number} */ n) {
    return (aux.byteOffset & 3) === 0 ? new Uint32Array(aux.buffer, aux.byteOffset, n) : null;
  }

  /**
   * Rectangles (in cells) covering the non-empty cells: horizontal runs, merged downward while
   * the run repeats, split at the maximum texture size.
   * @param {Uint8Array} cells @param {number} cols @param {number} rows @param {number} maxCells
   * @returns {Array<[number, number, number, number]>} [col, row, ncols, nrows]
   */
  function mergeCells(cells, cols, rows, maxCells) {
    /** @type {Array<[number, number, number, number]>} */ const out = [];
    /** @type {Map<number, [number, number, number, number]>} */ let open = new Map();
    for (let r = 0; r < rows; r++) {
      /** @type {Map<number, [number, number, number, number]>} */ const next = new Map();
      let c = 0;
      while (c < cols) {
        if (!(cells[r * cols + c] & 1)) { c++; continue; }
        let e = c;
        while (e < cols && (cells[r * cols + e] & 1) && e - c < maxCells) e++;
        const key = c * 4096 + e;
        const up = open.get(key);
        if (up && up[3] < maxCells) { up[3]++; next.set(key, up); }
        else { /** @type {[number, number, number, number]} */ const rect = [c, r, e - c, 1]; out.push(rect); next.set(key, rect); }
        c = e;
      }
      open = next;
    }
    return out;
  }

  /** Fill one chunk's textures from the layer's CPU arrays (creating them if needed). */
  function uploadChunk(/** @type {GpuLayer} */ l, /** @type {Chunk} */ c, /** @type {Map<number, Array<[WebGLTexture, WebGLTexture]>>|null} */ pool) {
    const s = l.src;
    if (!s) return;
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, l.w);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, c.cx);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, c.cy);
    const spare = pool ? pool.get(c.cw * 8192 + c.ch) : null;
    if (spare && spare.length) {
      const pair = /** @type {[WebGLTexture, WebGLTexture]} */ (spare.pop());
      c.tex = pair[0]; c.aux = pair[1];
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, c.cw, c.ch, gl.RGBA, gl.UNSIGNED_BYTE, s.albedo);
      gl.bindTexture(gl.TEXTURE_2D, c.aux);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, c.cw, c.ch, gl.RGBA, gl.UNSIGNED_BYTE, s.aux);
      stats.reused++;
    } else {
      c.tex = createTexture(gl, { width: c.cw, height: c.ch, data: s.albedo });
      c.aux = createTexture(gl, { width: c.cw, height: c.ch, data: s.aux });
      stats.created++;
    }
    // material bytes (RG8), only for a layer that has them; always a texture of its own (never pooled)
    const sm = /** @type {any} */ (s).mat;
    if (sm && sm.length >= l.w * l.h * 2) {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (c.mat) {
        gl.bindTexture(gl.TEXTURE_2D, c.mat);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, c.cw, c.ch, gl.RG, gl.UNSIGNED_BYTE, sm);
      } else c.mat = createTexture(gl, { width: c.cw, height: c.ch, ...RG8, data: sm });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      anyMat = true;
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    stats.uploads++;
  }

  /** Drop the CPU reference of a fully uploaded layer that is not in the keep list. */
  function maybeRelease(/** @type {GpuLayer} */ l) {
    if (!keepSet || keepSet.has(l.name) || !l.src) return;
    for (const c of l.chunks) if (!c.tex) return;
    l.src = null;
  }

  /**
   * Upload the baked layers of a scene (replaces the previous set).
   * @param {import('../pixelbuf.js').BakedLayer[]} list
   * @param {{ keep?: string[]|null, restore?: boolean }} [opts]
   *   keep: names of the layers whose CPU arrays stay referenced (default: all);
   *   restore: the list is the one sent before a context loss — a layer whose arrays its owner released (both
   *   null) is skipped without a warning: the owner re-bakes and sends the scene again
   */
  function setLayers(list, opts) {
    // textures of the old set, by size, for re-use
    /** @type {Map<number, Array<[WebGLTexture, WebGLTexture]>>} */
    const pool = new Map();
    for (const l of layers) for (const c of l.chunks) {
      if (c.mat) { gl.deleteTexture(c.mat); c.mat = null; }
      if (!c.tex || !c.aux) continue;
      const k = c.cw * 8192 + c.ch;
      let a = pool.get(k);
      if (!a) pool.set(k, a = []);
      a.push([c.tex, c.aux]);
    }
    layers = [];
    anyMat = false;
    keepSet = opts && opts.keep ? new Set(opts.keep) : null;
    const max = Math.min(caps.maxTextureSize, 4096);
    const maxCells = Math.max(1, Math.floor(max / CELL));
    stats.reused = 0; stats.created = 0; stats.uploads = 0; stats.bytes = 0; stats.fullBytes = 0; stats.chunks = 0;
    for (const l of list || []) {
      const w = l && l.width | 0, h = l && l.height | 0;
      if (!(w > 0 && h > 0) || !l.albedo || !l.aux || l.albedo.length < w * h * 4 || l.aux.length < w * h * 4) {
        if (!(opts && opts.restore && l && l.albedo == null && l.aux == null)) console.warn(`[gbuffer] skipping malformed layer "${l && l.name}"`);
        continue;
      }
      const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
      const cells = new Uint8Array(cols * rows);
      const u = auxWords(l.aux, w * h);
      let filled = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const f = u ? cellFilled(u, w, c * CELL, r * CELL, Math.min(w, c * CELL + CELL), Math.min(h, r * CELL + CELL)) : 1;
        cells[r * cols + c] = f;
        if (f & 1) filled++;
      }
      /** @type {Chunk[]} */
      const chunks = [];
      if (filled >= DENSE * cols * rows) {
        for (let cy = 0; cy < h; cy += max) for (let cx = 0; cx < w; cx += max) chunks.push({ tex: null, aux: null, cx, cy, cw: Math.min(max, w - cx), ch: Math.min(max, h - cy) });
        for (let i = 0; i < cells.length; i++) cells[i] |= 4;
      } else {
        for (const [c0, r0, nc, nr] of mergeCells(cells, cols, rows, maxCells)) {
          const cx = c0 * CELL, cy = r0 * CELL;
          chunks.push({ tex: null, aux: null, cx, cy, cw: Math.min(w, cx + nc * CELL) - cx, ch: Math.min(h, cy + nr * CELL) - cy });
          for (let r = r0; r < r0 + nr; r++) for (let c = c0; c < c0 + nc; c++) cells[r * cols + c] |= 4;
        }
      }
      /** @type {GpuLayer} */
      const gl_ = {
        name: l.name, z: l.z, px: l.parallax ? l.parallax[0] : 1, py: l.parallax ? l.parallax[1] : 1,
        x: l.x || 0, y: l.y || 0, w, h, chunks, src: l, cols, rows, cells,
      };
      for (const c of chunks) {
        stats.bytes += c.cw * c.ch * 8;
        uploadChunk(gl_, c, pool);
      }
      stats.fullBytes += w * h * 8; stats.chunks += chunks.length;
      layers.push(gl_);
    }
    for (const a of pool.values()) for (const p of a) { gl.deleteTexture(p[0]); gl.deleteTexture(p[1]); }
    for (const l of layers) maybeRelease(l);
    stats.layers = layers.length;
    // far → near, so that equal depths resolve to the nearer layer (LEQUAL)
    layers.sort((a, b) => b.z - a.z);
    buildClasses(list || []);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
  /**
   * Re-upload one rectangle of a layer from its CPU arrays (the ones given to setLayers, already
   * modified by the caller). Coordinates are layer texels.
   * @param {string} name @param {number} x @param {number} y @param {number} w @param {number} h
   * @returns {boolean} false when the layer is unknown or its CPU arrays were released
   */
  function updateLayerRect(name, x, y, w, h) {
    let l = null;
    for (let i = 0; i < layers.length; i++) if (layers[i].name === name) { l = layers[i]; break; }
    if (!l) return false;
    const s = l.src;
    if (!s) {
      if (!warned.has(name)) { warned.add(name); console.warn(`[gbuffer] updateLayerRect("${name}"): the layer's CPU arrays were released (setLayers keep list)`); }
      return false;
    }
    let x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(l.w, Math.ceil(x + w)), y1 = Math.min(l.h, Math.ceil(y + h));
    if (x1 <= x0 || y1 <= y0) return true;
    // refresh the flags of the touched cells; a cell that was empty and is not any more gets its own chunk
    const u = auxWords(s.aux, l.w * l.h);
    for (let r = Math.floor(y0 / CELL); r <= Math.floor((y1 - 1) / CELL); r++) {
      for (let c = Math.floor(x0 / CELL); c <= Math.floor((x1 - 1) / CELL); c++) {
        const i = r * l.cols + c, had = l.cells[i] & 4;
        const cx = c * CELL, cy = r * CELL, cw = Math.min(l.w, cx + CELL) - cx, ch = Math.min(l.h, cy + CELL) - cy;
        const f = u ? cellFilled(u, l.w, cx, cy, cx + cw, cy + ch) : 1;
        l.cells[i] = f | had;                               // (the emissive flag is read again when needed)
        if (!had && (f & 1)) {
          /** @type {Chunk} */ const chunk = { tex: null, aux: null, cx, cy, cw, ch };
          uploadChunk(l, chunk, null);
          l.chunks.push(chunk);
          l.cells[i] |= 4;
          stats.chunks++; stats.bytes += cw * ch * 8;
        }
      }
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, l.w);
    for (let j = 0; j < l.chunks.length; j++) {
      const c = l.chunks[j];
      if (!c.tex || !c.aux) continue;
      const ax = Math.max(x0, c.cx), ay = Math.max(y0, c.cy), bx = Math.min(x1, c.cx + c.cw), by = Math.min(y1, c.cy + c.ch);
      if (bx <= ax || by <= ay) continue;
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, ax);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, ay);
      gl.bindTexture(gl.TEXTURE_2D, c.tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, ax - c.cx, ay - c.cy, bx - ax, by - ay, gl.RGBA, gl.UNSIGNED_BYTE, s.albedo);
      gl.bindTexture(gl.TEXTURE_2D, c.aux);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, ax - c.cx, ay - c.cy, bx - ax, by - ay, gl.RGBA, gl.UNSIGNED_BYTE, s.aux);
      const sm = /** @type {any} */ (s).mat;
      if (sm && sm.length >= l.w * l.h * 2) {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        if (c.mat) {
          gl.bindTexture(gl.TEXTURE_2D, c.mat);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, ax - c.cx, ay - c.cy, bx - ax, by - ay, gl.RG, gl.UNSIGNED_BYTE, sm);
        } else {
          // the layer got its material bytes after the upload (a kit that named one later): the whole chunk
          gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, c.cx);
          gl.pixelStorei(gl.UNPACK_SKIP_ROWS, c.cy);
          c.mat = createTexture(gl, { width: c.cw, height: c.ch, ...RG8, data: sm });
          anyMat = true;
        }
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      }
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    stats.rectUploads++;
    return true;
  }

  /**
   * Does any baked pixel that can emit into the light scene lie inside the buffer (plus `margin`
   * px)? Conservative (128 px cells); a cell's pixels are read the first time it is asked about.
   * @param {Float64Array} camF @param {number} [margin]
   */
  function emissiveInView(camF, margin = 0) {
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      // layer texel L is drawn at buffer px  l.x - floor(cam·p) + PAD + L
      const ox = l.x - Math.floor(camF[0] * l.px) + PAD, oy = l.y - Math.floor(camF[1] * l.py) + PAD;
      const c0 = Math.max(0, Math.floor((-margin - ox) / CELL)), c1 = Math.min(l.cols - 1, Math.floor((W + margin - 1 - ox) / CELL));
      const r0 = Math.max(0, Math.floor((-margin - oy) / CELL)), r1 = Math.min(l.rows - 1, Math.floor((H + margin - 1 - oy) / CELL));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const k = r * l.cols + c;
        let f = l.cells[k];
        if (!(f & 1)) continue;
        if (!(f & 8)) {
          // first look at this cell: read its pixels once (a layer whose CPU arrays are gone
          // counts as emissive — the safe answer)
          const s = l.src, u = s ? auxWords(s.aux, l.w * l.h) : null;
          const em = u ? cellEmissive(u, l.w, c * CELL, r * CELL, Math.min(l.w, c * CELL + CELL), Math.min(l.h, r * CELL + CELL)) : true;
          f = l.cells[k] = f | 8 | (em ? 2 : 0);
        }
        if (f & 2) return true;
      }
    }
    return false;
  }

  /**
   * Integer hash of where every layer sits for a float camera (floor(cam · parallax) per layer):
   * two cameras with the same hash put every baked pixel on the same buffer pixel.
   * @param {Float64Array} camF @returns {number}
   */
  function scrollHash(camF) {
    let h = 0x811c9dc5;
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      h = Math.imul(h ^ Math.floor(camF[0] * l.px), 16777619);
      h = Math.imul(h ^ Math.floor(camF[1] * l.py), 16777619);
    }
    return h & 0x3fffffff;                 // (30 bits: never a heap number when it is returned)
  }

  /** Per-frame scroll-class remainders/anchors for a float camera ([x, y] typed array). */
  function updateClasses(camF) {
    const camX = camF[0], camY = camF[1];
    for (let i = 0; i < cls.count; i++) {
      const k = cls.kind[i];
      if (k === 2) {
        cls.frac[i * 2] = 0; cls.frac[i * 2 + 1] = 0; cls.anchor[i * 2] = 0; cls.anchor[i * 2 + 1] = 0;
        cls.scroll[i * 2] = -PAD; cls.scroll[i * 2 + 1] = -PAD;
        continue;
      }
      const fx = camX * cls.px[i], fy = camY * cls.py[i];
      const ix = Math.floor(fx), iy = Math.floor(fy);
      cls.frac[i * 2] = Math.round((fx - ix) * 4096) / 4096; cls.frac[i * 2 + 1] = Math.round((fy - iy) * 4096) / 4096;
      cls.scroll[i * 2] = ix - cls.lx[i] - PAD; cls.scroll[i * 2 + 1] = iy - cls.ly[i] - PAD;
      cls.anchor[i * 2] = mod4(cls.scroll[i * 2]); cls.anchor[i * 2 + 1] = mod4(cls.scroll[i * 2 + 1]);
    }
  }

  /**
   * Draw the baked layers, far → near, into the bound target of size bw × bh whose pixel (g, g)
   * is buffer pixel (0, 0). @returns {number} draw calls
   */
  function drawLayers(camX, camY, bw, bh, g) {
    if (!layers.length) return 0;
    let draws = 0;
    gl.useProgram(layerProg.program);
    gl.uniform2f(layerProg.loc.u_bufSize, bw, bh);
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      const ox = l.x - Math.floor(camX * l.px) + PAD + g, oy = l.y - Math.floor(camY * l.py) + PAD + g;
      for (let j = 0; j < l.chunks.length; j++) {
        const c = l.chunks[j];
        if (!c.tex) continue;
        const x0 = ox + c.cx, y0 = oy + c.cy;
        if (x0 >= bw || y0 >= bh || x0 + c.cw <= 0 || y0 + c.ch <= 0) continue;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.tex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.aux);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, c.mat || noMat);
        gl.uniform1i(layerProg.loc.u_hasMat, c.mat ? 1 : 0);
        gl.uniform4f(layerProg.loc.u_rect, x0, y0, x0 + c.cw, y0 + c.ch);
        gl.uniform2i(layerProg.loc.u_off, x0, y0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        draws++;
      }
    }
    return draws;
  }

  /**
   * @param {any} E resolved environment (renderer.js resolveEnv); E.camF = float camera
   * @param {import('../batch.js').Batch|null} batch null = baked layers only
   * @returns {number} draw calls issued
   */
  function render(E, batch) {
    const camX = E.camF[0], camY = E.camF[1];
    let draws = 0;
    updateClasses(E.camF);
    target.bind();
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearBufferfv(gl.COLOR, 0, CLEAR_ALBEDO);
    gl.clearBufferfv(gl.COLOR, 1, CLEAR_AUX);
    gl.clearBufferfv(gl.COLOR, 2, CLEAR_MAT);
    gl.clearBufferfv(gl.DEPTH, 0, CLEAR_DEPTH);

    // sky
    gl.useProgram(sky.program);
    gl.uniform2f(sky.loc.u_view, W - 2 * PAD, H - 2 * PAD);
    gl.uniform3fv(sky.loc.u_top, E.skyTop);
    gl.uniform3fv(sky.loc.u_bottom, E.skyBottom);
    gl.uniform3fv(sky.loc.u_glowColor, E.skyGlowColor);
    // E.skyGlow is the glow's place in the view at camera 0; with env.well it scrolls at E.skyGlowPar (resolveEnv)
    glowPx[0] = E.skyGlow[0] * (W - 2 * PAD); glowPx[1] = E.skyGlow[1] * (H - 2 * PAD); glowPx[2] = E.skyGlow[2] * (H - 2 * PAD);
    gl.uniform3fv(sky.loc.u_glow, glowPx);
    const sc = cls.sky >= 0 ? cls.sky : cls.world;            // the class sky pixels belong to
    gl.uniform2i(sky.loc.u_scroll, cls.scroll[sc * 2], cls.scroll[sc * 2 + 1]);
    // (fractional uniforms from a typed array: a non-integer number handed to gl.uniform2f is a heap number per call)
    const scr = cls.kind[sc] === 2;
    skyU[0] = scr ? 1 : cls.px[sc]; skyU[1] = scr ? 1 : cls.py[sc];
    skyU[2] = scr ? 0 : cls.camRange[0]; skyU[3] = scr ? 0 : cls.camRange[1];
    skyU[4] = E.skyGlowPar || 0; skyU[5] = E.skyGlowParY || 0;
    gl.uniform2fv(sky.loc.u_par, skyU, 0, 2);
    gl.uniform2fv(sky.loc.u_camRange, skyU, 2, 2);
    gl.uniform2fv(sky.loc.u_glowPar, skyU, 4, 2);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    draws++;

    // baked layers, far → near
    draws += drawLayers(camX, camY, W, H, 0);

    // dynamic primitives (world space, parallax 1); batch = null: the static scene only (light freeze)
    if (batch && batch.flush(Math.floor(camX) - PAD, Math.floor(camY) - PAD, W, H) > 0) draws++;

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    return draws;
  }

  /**
   * The light scene's G-buffer: layers + the Batch uploaded by render() again, into a target with
   * a guard band of g px on every side (no sky: it never emits or occludes). Call after render().
   * @param {any} E @param {import('../batch.js').Batch|null} batch null = baked layers only (sky bake)
   * @param {number} g guard band (px)
   * @returns {number} draw calls issued
   */
  function renderWide(E, batch, g) {
    if (!wide || wideGuard !== g) {
      if (wide) wide.dispose();
      wide = createTarget(gl, { width: W + 2 * g, height: H + 2 * g, depth: true, attachments: [{}, {}] });
      wideGuard = g;
    }
    const camX = E.camF[0], camY = E.camF[1], bw = W + 2 * g, bh = H + 2 * g;
    wide.bind();
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearBufferfv(gl.COLOR, 0, CLEAR_ALBEDO);
    gl.clearBufferfv(gl.COLOR, 1, CLEAR_AUX);
    gl.clearBufferfv(gl.DEPTH, 0, CLEAR_DEPTH);
    gl.bindVertexArray(null);
    let draws = drawLayers(camX, camY, bw, bh, g);
    if (batch && batch.redraw(Math.floor(camX) - PAD - g, Math.floor(camY) - PAD - g, bw, bh) > 0) draws++;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    return draws;
  }

  return {
    target,
    /** gAlbedo */ get albedo() { return target.tex[0]; },
    /** gAux */ get aux() { return target.tex[1]; },
    /** gMat: r = material id, g = ao */ get mat() { return target.tex[2]; },
    /** true when an uploaded layer carries material bytes */
    get hasMat() { return anyMat; },
    /** guard-band G-buffer of the last renderWide() (or null) */
    get wideTarget() { return wide; },
    classes: cls,
    setLayers,
    /** layer chunks not on the GPU yet (uploads are synchronous: always 0; kept for readers) */ get pending() { return 0; },
    updateLayerRect,
    emissiveInView,
    scrollHash,
    render,
    renderWide,
    /** release the guard-band target (guard switched off) */
    freeWide() { if (wide) { wide.dispose(); wide = null; wideGuard = 0; } },
    /** numbers of the last setLayers(): layers, chunks, bytes (GPU) vs fullBytes, textures reused / created */
    stats,
    /** names of the uploaded layers, far → near (debug) */
    layerNames: () => layers.map((l) => l.name),
    /**
     * The scroll classes as a list for tools (renderer.scrollClasses): one entry per uploaded layer, far → near —
     * { name, z, px, py (parallax), x, y, w, h (layer rectangle in its own px), cls (class index: what final.a
     * holds × 255), kind: 'world' | 'layer' } — and, when the sky has a class of its own, { name: 'sky', kind: 'sky' }.
     * Allocates; not for the frame loop.
     */
    scrollClasses() {
      const out = [];
      for (const l of layers) {
        const world = l.px === 1 && l.py === 1;
        let ci = cls.world;
        if (!world) for (let i = 0; i < cls.count; i++) if (cls.kind[i] === 1 && cls.z[i] === l.z && cls.px[i] === l.px && cls.py[i] === l.py) { ci = i; break; }
        out.push({ name: l.name, z: l.z, px: l.px, py: l.py, x: l.x, y: l.y, w: l.w, h: l.h, cls: ci, kind: world ? 'world' : 'layer' });
      }
      if (cls.sky >= 0) out.push({ name: 'sky', z: 1, px: cls.kind[cls.sky] === 2 ? 0 : cls.px[cls.sky], py: cls.kind[cls.sky] === 2 ? 0 : cls.py[cls.sky], x: 0, y: 0, w: 0, h: 0, cls: cls.sky, kind: 'sky' });
      return out;
    },
    /** per layer: name, size, chunk rectangles, whether its CPU arrays are still referenced (debug) */
    describe: () => layers.map((l) => ({ name: l.name, w: l.w, h: l.h, kept: !!l.src, chunks: l.chunks.map((c) => [c.cx, c.cy, c.cw, c.ch, c.tex ? 1 : 0]) })),
    dispose() {
      freeLayers();
      if (wide) wide.dispose();
      target.dispose();
      gl.deleteTexture(noMat);
      gl.deleteProgram(sky.program);
      gl.deleteProgram(layerProg.program);
    },
  };
}
