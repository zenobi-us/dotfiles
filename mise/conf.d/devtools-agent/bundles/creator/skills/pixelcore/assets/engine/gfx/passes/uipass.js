// @ts-check
// UI pass — `r.ui`: screen-space view-size primitives in exact colours,
// unlit, drawn AFTER the palette snap.
//
//   ui.rect(x, y, w, h, color, alpha = 1)
//   ui.px(x, y, color, alpha = 1)
//   ui.bitmap(bits, w, h, x, y, color, alpha = 1, scale = 1)   bits: Uint8Array of 0/1, row-major
//   ui.clip(x, y, w, h) / ui.unclip()
//
// Coordinates are view px (0..W × 0..H, +y down), rounded to whole pixels. Colours are
// 0xRRGGBB and reach the screen unchanged. Bit arrays are cached in an R8 atlas keyed by ARRAY
// IDENTITY: keep one Uint8Array per glyph/icon and reuse it (call ui.invalidate(bits) after
// mutating one). Draw order is submission order; one draw call; no per-frame allocations.
//
// The UI lives in its own W×H RGBA8 layer (premultiplied alpha) that the present pass
// composites over the scene WITHOUT the camera's sub-pixel shift — drawing it into the scrolled
// `final` buffer would make the HUD shiver by a fraction of a pixel whenever the camera moves.

import { createProgram, createTarget, createTexture } from '../gl.js';
import { UI_VS, UI_FS } from '../shaders/ui.glsl.js';

const WORDS = 13;             // rect 4f, src 4f, clip 4f, colour u32
const STRIDE = WORDS * 4;
const ATLAS_W = 1024;

export class UiBatch {
  /**
   * @param {number} viewW @param {number} viewH
   * @param {number} [capacity]
   */
  constructor(viewW, viewH, capacity = 1024) {
    this.width = viewW; this.height = viewH;
    this._cap = capacity;
    this._buf = new ArrayBuffer(capacity * STRIDE);
    this._f = new Float32Array(this._buf);
    this._u = new Uint32Array(this._buf);
    this.count = 0;
    this.lastCount = 0;
    this._cx0 = 0; this._cy0 = 0; this._cx1 = viewW; this._cy1 = viewH;
    // atlas (CPU mirror kept for growth and context restore)
    this._atlasH = 256;
    this._atlas = new Uint8Array(ATLAS_W * this._atlasH);
    /** @type {WeakMap<Uint8Array, { x: number, y: number, w: number, h: number }>} */
    this._entries = new WeakMap();
    this._shelfX = 0; this._shelfY = 0; this._shelfH = 0;
    this._dirty = true;       // whole atlas needs (re)upload
    this._warnedFull = false;
    /** @type {WebGL2RenderingContext|null} */ this._gl = null;
    this._prog = null; this._vao = null; this._vbo = null;
    /** @type {WebGLTexture|null} */ this._tex = null;
    this._texH = 0;
    /** @type {import('../gl.js').Target|null} */ this.target = null;
  }

  clear() { this.count = 0; this.unclip(); return this; }

  _next() {
    if (this.count === this._cap) {
      const cap = this._cap * 2, buf = new ArrayBuffer(cap * STRIDE);
      new Uint32Array(buf).set(this._u);
      this._buf = buf; this._f = new Float32Array(buf); this._u = new Uint32Array(buf); this._cap = cap;
    }
    return (this.count++) * WORDS;
  }

  _put(x, y, w, h, sx, sy, scale, color, alpha) {
    const i = this._next(), f = this._f;   // _next() may reallocate: read the view after it
    f[i] = x; f[i + 1] = y; f[i + 2] = w; f[i + 3] = h;
    f[i + 4] = sx; f[i + 5] = sy; f[i + 6] = scale; f[i + 7] = 0;
    f[i + 8] = this._cx0; f[i + 9] = this._cy0; f[i + 10] = this._cx1; f[i + 11] = this._cy1;
    const a = alpha <= 0 ? 0 : alpha >= 1 ? 255 : (alpha * 255 + 0.5) | 0;
    this._u[i + 12] = (((color >> 16) & 255) | (color & 0xff00) | ((color & 255) << 16) | (a << 24)) >>> 0;
  }

  /** Filled rectangle. */
  rect(x, y, w, h, color, alpha = 1) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    const x0 = Math.round(x), y0 = Math.round(y), x1 = Math.round(x + w), y1 = Math.round(y + h);
    if (x1 > x0 && y1 > y0 && alpha > 0) this._put(x0, y0, x1 - x0, y1 - y0, 0, 0, 0, color, alpha);
    return this;
  }

  /** One pixel. */
  px(x, y, color, alpha = 1) {
    if (alpha > 0) this._put(Math.round(x), Math.round(y), 1, 1, 0, 0, 0, color, alpha);
    return this;
  }

  /**
   * 1-bit bitmap: every non-zero entry of `bits` (row-major, w×h) becomes a pixel of `color`.
   * @param {Uint8Array} bits @param {number} w @param {number} h
   * @param {number} x @param {number} y top-left
   * @param {number} color @param {number} [alpha] @param {number} [scale] integer upscale
   */
  bitmap(bits, w, h, x, y, color, alpha = 1, scale = 1) {
    if (!bits || alpha <= 0 || w <= 0 || h <= 0) return this;
    let e = this._entries.get(bits);
    if (!e || e.w !== w || e.h !== h) {
      e = this._add(bits, w, h);
      if (!e) return this;
    }
    const s = scale < 1 ? 1 : Math.round(scale);
    this._put(Math.round(x), Math.round(y), w * s, h * s, e.x, e.y, s, color, alpha);
    return this;
  }

  /** Restrict following draws to a rectangle (view px). Not nested: a new clip replaces the old. */
  clip(x, y, w, h) {
    this._cx0 = Math.round(x); this._cy0 = Math.round(y);
    this._cx1 = Math.round(x + w); this._cy1 = Math.round(y + h);
    return this;
  }

  unclip() { this._cx0 = 0; this._cy0 = 0; this._cx1 = this.width; this._cy1 = this.height; return this; }

  /** Re-read a bit array whose contents changed. */
  invalidate(bits) {
    const e = this._entries.get(bits);
    if (e) this._copy(bits, e);
    return this;
  }

  /** @returns {{ x: number, y: number, w: number, h: number }|null} */
  _add(bits, w, h) {
    if (w > ATLAS_W || bits.length < w * h) {
      console.warn('[ui] bitmap too large or shorter than w*h — skipped');
      return null;
    }
    if (this._shelfX + w > ATLAS_W) { this._shelfY += this._shelfH; this._shelfX = 0; this._shelfH = 0; }
    while (this._shelfY + h > this._atlasH) {
      if (this._atlasH >= 4096) {
        if (!this._warnedFull) { this._warnedFull = true; console.warn('[ui] bitmap atlas is full'); }
        return null;
      }
      const grown = new Uint8Array(ATLAS_W * this._atlasH * 2);
      grown.set(this._atlas);
      this._atlas = grown; this._atlasH *= 2; this._dirty = true;
    }
    const e = { x: this._shelfX, y: this._shelfY, w, h };
    this._shelfX += w;
    if (h > this._shelfH) this._shelfH = h;
    this._entries.set(bits, e);
    this._copy(bits, e);
    return e;
  }

  _copy(bits, e) {
    const a = this._atlas;
    for (let j = 0; j < e.h; j++) {
      const row = (e.y + j) * ATLAS_W + e.x;
      for (let i = 0; i < e.w; i++) a[row + i] = bits[j * e.w + i] ? 255 : 0;
    }
    const gl = this._gl;
    if (gl && this._tex && !this._dirty) {
      // upload just this region (ROW_LENGTH lets us upload straight from the mirror)
      gl.bindTexture(gl.TEXTURE_2D, this._tex);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, ATLAS_W);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, e.x);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, e.y);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, e.x, e.y, e.w, e.h, gl.RED, gl.UNSIGNED_BYTE, a);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }

  /**
   * (Re)create GPU resources (creation and context restore).
   * @param {WebGL2RenderingContext} gl
   */
  init(gl) {
    this._gl = gl;
    // LINEAR: the present pass samples it with sharp-bilinear at non-integer scales
    this.target = createTarget(gl, { width: this.width, height: this.height, attachments: [{ filter: gl.LINEAR }] });
    const prog = this._prog = createProgram(gl, UI_VS, UI_FS, 'ui');
    gl.useProgram(prog.program);
    gl.uniform1i(prog.loc.u_atlas, 0);
    gl.uniform2f(prog.loc.u_viewSize, this.width, this.height);
    this._vao = gl.createVertexArray();
    this._vbo = gl.createBuffer();
    gl.bindVertexArray(this._vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, STRIDE, 0); gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE, 16); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, STRIDE, 32); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, STRIDE, 48); gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this._tex = null; this._texH = 0; this._dirty = true;
  }

  _uploadAtlas() {
    const gl = /** @type {WebGL2RenderingContext} */ (this._gl);
    if (this._tex && this._texH !== this._atlasH) { gl.deleteTexture(this._tex); this._tex = null; }
    if (!this._tex) {
      this._tex = createTexture(gl, { width: ATLAS_W, height: this._atlasH, internalFormat: gl.R8, format: gl.RED, data: this._atlas });
      this._texH = this._atlasH;
    } else {
      gl.bindTexture(gl.TEXTURE_2D, this._tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ATLAS_W, this._atlasH, gl.RED, gl.UNSIGNED_BYTE, this._atlas);
    }
    this._dirty = false;
  }

  /**
   * Render the queued UI into the UI layer (cleared to transparent first).
   * @returns {number} instances drawn
   */
  flush() {
    const gl = this._gl, prog = this._prog, target = this.target, n = this.count;
    this.lastCount = n;
    if (!gl || !prog || !target) return 0;
    target.bind();
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (n === 0) return 0;
    if (this._dirty) this._uploadAtlas();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this._tex);
    gl.bindVertexArray(this._vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this._vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this._cap * STRIDE, gl.STREAM_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this._u, 0, n * WORDS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    return n;
  }

  dispose() {
    const gl = this._gl;
    if (!gl) return;
    if (this.target) this.target.dispose();
    if (this._prog) gl.deleteProgram(this._prog.program);
    if (this._vao) gl.deleteVertexArray(this._vao);
    if (this._vbo) gl.deleteBuffer(this._vbo);
    if (this._tex) gl.deleteTexture(this._tex);
    this.target = null; this._prog = null; this._vao = null; this._vbo = null; this._tex = null; this._gl = null;
  }
}
