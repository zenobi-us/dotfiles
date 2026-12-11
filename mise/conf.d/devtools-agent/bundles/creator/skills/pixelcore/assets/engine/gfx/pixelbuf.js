// @ts-check
// PixelBuf — CPU pixel surface in G-buffer encoding, used to BAKE procedural world art.
// Runs in the browser and in Node (no DOM/WebGL use).
//
//   albedo[i*4..] = r, g, b, occluder(0..255)
//   aux[i*4..]    = z byte (0 = empty), emissive, normal x (128=0), normal y (128=0)
//   mat[i*2..]    = material id (a row of gfx/material.js MATERIAL_TABLE; 0 = plain shading), ao (baked occlusion).
//                   Allocated on first use: brush({ mat, ao }), setMat, setAo. A buffer that never names one has none
//                   (plain shading).
//
// Drawing uses a "brush" (z, occ, emis, normal) plus a z-test: a pixel is written only when the
// destination is empty or the brush is at the same depth or nearer (smaller z). So PAINT ORDER DOES NOT LAYER: a
// farther paint over a nearer one is dropped without a word (a lamp painted at the post's z + 0.01 vanishes behind the
// post; a window's glass at the wall's z + 0.004 vanishes under a frame painted nearer). To show on top, paint at an
// equal or NEARER z, or turn the test off for that paint with brush({ ztest: false }). Ties go to the LAST paint.
// `rejected` counts the dropped writes (bakeScene reports them per stage as stats.hidden). All shapes are
// rasterised on integer pixel centres with no anti-aliasing. Colours are 0xRRGGBB numbers.

import { zToByte, Z, SKY_SNAP_Z } from './depth.js';
import { materialId } from './material.js';

/**
 * occ byte of a FORM CASTER on the play plane: `brush({ occ: OCC_CAST })` (or a batch style's occ). Still a solid for
 * the key, the GI and the lamps (≥ 128), but one that KEEPS ITS OWN LIGHT: the key never shades it with its own body,
 * and its cast shadow is as long as its own body runs along the light (× env.sun.cast.casterThrow) and stops after
 * env.sun.cast.casterDist px (passes/sun.js FORM CASTERS). For a mass with its own normals over what it should shade
 * — a hull, an envelope, a tank, a boulder, a prop; ground and ledges stay occ 255 (slabs).
 * The pass reads the band OCC_CAST ± 24, so a byte that went through an 8-bit round trip still counts.
 */
export const OCC_CAST = 176;

/**
 * occ byte of a COVER: a form caster (it keeps its own light like OCC_CAST) that shades everything within
 * env.sun.cast.casterDist px down-light of it however thin it is: an awning, a porch roof, a roof over an open side, a
 * deck, a shelf. An OCC_CAST body as thin as these throws a shadow as thin as itself. Read as the upper part of the
 * form-caster band (bytes over OCC_CAST + 8).
 */
export const OCC_COVER = 192;

/**
 * @typedef {Object} BakedLayer
 * @property {string} name
 * @property {number} z                nominal layer depth (0..1)
 * @property {[number, number]} parallax
 * @property {number} x                layer-space offset of the buffer's left edge
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {Uint8Array} albedo
 * @property {Uint8Array} aux
 * @property {Uint8Array | null} [mat]  2 bytes per px [material id, ao] (absent / null: every px is material 0, ao 0)
 */

export class PixelBuf {
  /** @param {number} w @param {number} h */
  constructor(w, h) {
    this.w = w | 0;
    this.h = h | 0;
    this.albedo = new Uint8Array(this.w * this.h * 4);
    this.aux = new Uint8Array(this.w * this.h * 4);
    // brush state
    this.zb = zToByte(Z.SURFACE);
    this.occ = 0;
    this.emis = 0;
    this.nx = 128;
    this.ny = 128;
    this.ztest = true;
    /** material bytes, 2 per px [id, ao]; null until a brush, setMat or setAo names one @type {Uint8Array | null} */
    this.mat = null;
    /** brush: material id (0 = plain shading) and ao byte */
    this.matId = 0;
    this.ao = 0;
    /** writes dropped by the z-test (a farther paint over a nearer one) since the buffer was made */
    this.rejected = 0;
    /** the view [w, h] this buffer is baked for (bakeScene sets it; null = the ambient frame): scaleOf(buf) reads it
     * @type {ArrayLike<number> | null} */
    this.view = null;
  }

  /**
   * Set brush state. Any omitted field keeps its value.
   * @param {{ z?: number, occ?: number, emis?: number, nx?: number, ny?: number, ztest?: boolean,
   *           mat?: number | import('./material.js').LightProps | null, ao?: number }} b
   *   z in 0..1 (z ≥ SKY_SNAP_Z 0.97 paints SKY: byte 255, unlit and unfogged); occ/emis 0..255; nx/ny in -1..1;
   *   mat = a material id or its light props { receive, gloss, transl, reflect, unlit } (gfx/material.js; null / {} =
   *   plain shading); ao 0..255 = baked occlusion written with the px
   */
  brush(b) {
    if (b.z !== undefined) this.zb = b.z >= SKY_SNAP_Z ? 255 : zToByte(b.z);
    if (b.occ !== undefined) this.occ = b.occ & 255;
    if (b.emis !== undefined) this.emis = b.emis & 255;
    if (b.nx !== undefined) this.nx = Math.round(b.nx * 127 + 128);
    if (b.ny !== undefined) this.ny = Math.round(b.ny * 127 + 128);
    if (b.ztest !== undefined) this.ztest = b.ztest;
    if (b.mat !== undefined) this.matId = materialId(b.mat);
    if (b.ao !== undefined) this.ao = b.ao < 0 ? 0 : b.ao > 255 ? 255 : b.ao | 0;
    if ((this.matId !== 0 || this.ao !== 0) && !this.mat) this.mat = new Uint8Array(this.w * this.h * 2);
    return this;
  }

  /** The material bytes, allocated now if the buffer has none. @returns {Uint8Array} */
  needMat() { return this.mat || (this.mat = new Uint8Array(this.w * this.h * 2)); }

  // ---- queries ----------------------------------------------------------------------------

  /** @returns {boolean} */
  inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  /** true if the pixel holds geometry */
  has(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.aux[(y * this.w + x) * 4] !== 0; }
  /** z byte at pixel (0 = empty / out of bounds) */
  zAt(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.aux[(y * this.w + x) * 4] : 0; }
  /** colour at pixel as 0xRRGGBB (0 when empty) */
  colorAt(x, y) {
    if (!this.inside(x, y)) return 0;
    const i = (y * this.w + x) * 4;
    return (this.albedo[i] << 16) | (this.albedo[i + 1] << 8) | this.albedo[i + 2];
  }
  /** true if (x,y) is set and its neighbour at (x+dx,y+dy) is empty */
  isEdge(x, y, dx, dy) { return this.has(x, y) && !this.has(x + dx, y + dy); }
  /** material id at pixel (0 = plain shading / none) */
  matAt(x, y) { return this.mat && x >= 0 && y >= 0 && x < this.w && y < this.h ? this.mat[(y * this.w + x) * 2] : 0; }
  /** ao byte at pixel */
  aoAt(x, y) { return this.mat && x >= 0 && y >= 0 && x < this.w && y < this.h ? this.mat[(y * this.w + x) * 2 + 1] : 0; }
  /** number of empty pixels straight above (x,y), up to `max` — how exposed a surface is */
  clearAbove(x, y, max = 8) { let n = 0; while (n < max && !this.has(x, y - 1 - n)) n++; return n; }

  // ---- core writes ------------------------------------------------------------------------

  /** Write one pixel with the current brush (z-tested, clipped). */
  put(x, y, color) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const dz = this.aux[i];
    if (this.ztest && dz !== 0 && dz < this.zb) { this.rejected++; return; }
    const a = this.albedo, u = this.aux;
    a[i] = (color >> 16) & 255; a[i + 1] = (color >> 8) & 255; a[i + 2] = color & 255; a[i + 3] = this.occ;
    u[i] = this.zb; u[i + 1] = this.emis; u[i + 2] = this.nx; u[i + 3] = this.ny;
    const m = this.mat;
    if (m !== null) { m[i >> 1] = this.matId; m[(i >> 1) + 1] = this.ao; }
  }

  /** Recolour an existing pixel without touching depth/occluder/normal (no-op on empty pixels). */
  tint(x, y, color) {
    if (!this.has(x, y)) return;
    const i = (y * this.w + x) * 4;
    this.albedo[i] = (color >> 16) & 255; this.albedo[i + 1] = (color >> 8) & 255; this.albedo[i + 2] = color & 255;
  }

  /** Set emissive on an existing pixel. */
  setEmis(x, y, emis) { if (this.has(x, y)) this.aux[(y * this.w + x) * 4 + 1] = emis & 255; }
  /** Set the 2D normal (-1..1) on an existing pixel. */
  setNormal(x, y, nx, ny) {
    if (!this.has(x, y)) return;
    const i = (y * this.w + x) * 4;
    this.aux[i + 2] = Math.round(nx * 127 + 128); this.aux[i + 3] = Math.round(ny * 127 + 128);
  }
  /** Set the material (an id or light props) of an existing pixel; its ao is kept. */
  setMat(x, y, mat) {
    if (!this.has(x, y)) return;
    const id = materialId(mat);
    if (id === 0 && !this.mat) return;
    this.needMat()[(y * this.w + x) * 2] = id;
  }
  /** Set the ao byte of an existing pixel; `max` keeps the deeper of the old and the new. */
  setAo(x, y, ao, max = false) {
    if (!this.has(x, y)) return;
    const v = ao < 0 ? 0 : ao > 255 ? 255 : ao | 0;
    if (v === 0 && !this.mat) return;
    const m = this.needMat(), i = (y * this.w + x) * 2 + 1;
    m[i] = max && m[i] > v ? m[i] : v;
  }
  /** Erase a pixel. */
  erase(x, y) {
    if (!this.inside(x, y)) return;
    const i = (y * this.w + x) * 4;
    this.albedo[i] = this.albedo[i + 1] = this.albedo[i + 2] = this.albedo[i + 3] = 0;
    this.aux[i] = this.aux[i + 1] = 0; this.aux[i + 2] = this.aux[i + 3] = 128;
    if (this.mat) { this.mat[i >> 1] = 0; this.mat[(i >> 1) + 1] = 0; }
  }
  /** Clear everything. */
  clear() { this.albedo.fill(0); this.aux.fill(0); if (this.mat) this.mat.fill(0); return this; }

  // ---- shapes -----------------------------------------------------------------------------

  rect(x, y, w, h, color) {
    x |= 0; y |= 0; w |= 0; h |= 0;
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h);
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.put(i, j, color);
    return this;
  }
  hline(x0, x1, y, color) { if (x1 < x0) { const t = x0; x0 = x1; x1 = t; } for (let x = x0 | 0; x <= (x1 | 0); x++) this.put(x, y, color); return this; }
  vline(x, y0, y1, color) { if (y1 < y0) { const t = y0; y0 = y1; y1 = t; } for (let y = y0 | 0; y <= (y1 | 0); y++) this.put(x, y, color); return this; }

  /** Line. width 1 = Bresenham; wider = capsule. */
  line(x0, y0, x1, y1, color, width = 1) {
    // a swapped call (r.batch order: …, width, color) passes a colour as the width: refuse it instead of spinning
    if (!(width >= 0 && width <= 1024)) throw new RangeError(`PixelBuf.line(x0, y0, x1, y1, color, width): width ${width} is not a px width (r.batch.line takes width, color; PixelBuf.line takes color, width)`);
    if (!Number.isFinite(x0 + y0 + x1 + y1)) throw new RangeError(`PixelBuf.line: endpoint not a finite number (${x0}, ${y0}) → (${x1}, ${y1})`);
    if (width > 1.5) return this.capsule(x0, y0, x1, y1, width / 2, width / 2, color);
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.put(x0, y0, color);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }

  disc(cx, cy, r, color) { return this.ellipse(cx, cy, r, r, color); }

  ellipse(cx, cy, rx, ry, color) {
    if (rx <= 0 || ry <= 0) return this;
    if (!(rx <= 4096 && ry <= 4096)) throw new RangeError(`PixelBuf.ellipse: radius ${Math.max(rx, ry)} (a colour passed as a size?)`);
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(this.w - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(this.h - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.put(x, y, color);
      }
    }
    return this;
  }

  /**
   * Filled ellipse rotated by `angle` (radians, clockwise on screen since y points down). Inverse-mapped: every
   * destination px asks "am I inside?", so a rotated shape never has holes (forward-mapping source px leaves a hole
   * lattice that reads as dither).
   */
  ellipseRot(cx, cy, rx, ry, angle, color) {
    if (rx <= 0 || ry <= 0) return this;
    const c = Math.cos(angle), s = Math.sin(angle);
    if (!(rx <= 4096 && ry <= 4096)) throw new RangeError(`PixelBuf.ellipseRot: radius ${Math.max(rx, ry)} (a colour passed as a size?)`);
    const ex = Math.sqrt(rx * rx * c * c + ry * ry * s * s), ey = Math.sqrt(rx * rx * s * s + ry * ry * c * c);
    const ya = Math.max(0, Math.floor(cy - ey)), yb = Math.min(this.h - 1, Math.ceil(cy + ey));
    const xa = Math.max(0, Math.floor(cx - ex)), xb = Math.min(this.w - 1, Math.ceil(cx + ex));
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
        if (u * u + v * v <= 1) this.put(x, y, color);
      }
    }
    return this;
  }

  /**
   * Paint any shape under rotation, inverse-mapped (no holes): for every destination px inside the rotated box of
   * half-size hw × hh centred on (cx, cy), fn(u, v, x, y) gets the px centre in the shape's own frame (u along the
   * rotated x axis, v along the rotated y axis, both 0 at the centre) and returns a colour, or −1 to skip.
   * @param {number} cx @param {number} cy @param {number} angle radians @param {number} hw @param {number} hh
   * @param {(u: number, v: number, x: number, y: number) => number} fn
   */
  paintRotated(cx, cy, angle, hw, hh, fn) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const ex = Math.abs(hw * c) + Math.abs(hh * s), ey = Math.abs(hw * s) + Math.abs(hh * c);
    const x0 = Math.max(0, Math.floor(cx - ex)), x1 = Math.min(this.w - 1, Math.ceil(cx + ex));
    const y0 = Math.max(0, Math.floor(cy - ey)), y1 = Math.min(this.h - 1, Math.ceil(cy + ey));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = dx * c + dy * s, v = -dx * s + dy * c;
        if (u < -hw || u > hw || v < -hh || v > hh) continue;
        const col = fn(u, v, x, y);
        if (col >= 0) this.put(x, y, col);
      }
    }
    return this;
  }

  /** Tapered capsule from (x0,y0) radius r0 to (x1,y1) radius r1. */
  capsule(x0, y0, x1, y1, r0, r1, color) {
    const rm = Math.max(r0, r1);
    if (!(rm <= 4096)) throw new RangeError(`PixelBuf.capsule: radius ${rm} (a colour passed as a size?)`);
    // scan only the part of the box inside the buffer (put() ignores the rest anyway)
    const bx0 = Math.max(0, Math.floor(Math.min(x0, x1) - rm)), bx1 = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1) + rm));
    const by0 = Math.max(0, Math.floor(Math.min(y0, y1) - rm)), by1 = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1) + rm));
    const vx = x1 - x0, vy = y1 - y0, len2 = vx * vx + vy * vy || 1e-6;
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const px = x + 0.5 - x0, py = y + 0.5 - y0;
        let t = (px * vx + py * vy) / len2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = px - vx * t, dy = py - vy * t, r = r0 + (r1 - r0) * t;
        if (dx * dx + dy * dy <= r * r) this.put(x, y, color);
      }
    }
    return this;
  }

  /** Filled polygon (even-odd scanline). points = [[x,y], ...] */
  poly(points, color) {
    const n = points.length;
    if (n < 3) return this;
    let minY = Infinity, maxY = -Infinity;
    for (const p of points) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
    const y0 = Math.max(0, Math.floor(minY)), y1 = Math.min(this.h - 1, Math.ceil(maxY));
    /** @type {number[]} */ const xs = [];
    for (let y = y0; y <= y1; y++) {
      const sy = y + 0.5;
      xs.length = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ay = points[i][1], by = points[j][1];
        if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) {
          xs.push(points[i][0] + ((sy - ay) / (by - ay)) * (points[j][0] - points[i][0]));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.ceil(xs[k] - 0.5), xb = Math.floor(xs[k + 1] - 0.5);
        for (let x = xa; x <= xb; x++) this.put(x, y, color);
      }
    }
    return this;
  }
  tri(x0, y0, x1, y1, x2, y2, color) { return this.poly([[x0, y0], [x1, y1], [x2, y2]], color); }

  /**
   * Thick polyline with per-point width (branches, roots, vines, cables).
   * @param {Array<[number, number]>} points
   * @param {number | ((t: number) => number)} width  px, or function of t in 0..1 along the line
   * @param {number | ((t: number, x: number, y: number) => number)} color
   */
  strip(points, width, color) {
    const n = points.length;
    for (let i = 0; i + 1 < n; i++) {
      const t0 = i / (n - 1), t1 = (i + 1) / (n - 1);
      const w0 = typeof width === 'function' ? width(t0) : width;
      const w1 = typeof width === 'function' ? width(t1) : width;
      const c = typeof color === 'function' ? color(t0, points[i][0], points[i][1]) : color;
      if (w0 <= 1.5 && w1 <= 1.5) this.line(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], c, 1);
      else this.capsule(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], w0 / 2, w1 / 2, c);
    }
    return this;
  }

  /**
   * Procedural fill: call fn(x,y) for each pixel of the rect; write the returned colour, skip on -1.
   * @param {(x: number, y: number) => number} fn
   */
  paintRect(x, y, w, h, fn) {
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(this.w, (x + w) | 0), y1 = Math.min(this.h, (y + h) | 0);
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const c = fn(i, j); if (c >= 0) this.put(i, j, c); }
    return this;
  }

  /**
   * Re-colour existing pixels in a rect: fn(x,y,currentHex) returns a new colour or -1 to keep.
   * Depth/occluder/normal are preserved. Use for texturing, staining, edge highlights.
   * @param {(x: number, y: number, c: number) => number} fn
   */
  recolorRect(x, y, w, h, fn) {
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(this.w, (x + w) | 0), y1 = Math.min(this.h, (y + h) | 0);
    const a = this.albedo, u = this.aux, W = this.w;
    for (let j = y0; j < y1; j++) {
      for (let i = x0; i < x1; i++) {
        const k = (j * W + i) * 4;
        if (u[k] === 0) continue;
        const c = fn(i, j, (a[k] << 16) | (a[k + 1] << 8) | a[k + 2]);
        if (c >= 0) { a[k] = (c >> 16) & 255; a[k + 1] = (c >> 8) & 255; a[k + 2] = c & 255; }
      }
    }
    return this;
  }

  /**
   * Derive 2D normals for pixels near silhouette/depth edges inside a rect: each set pixel gets a
   * normal pointing toward nearby empty (or clearly farther) pixels within `radius`; interior
   * pixels keep a flat normal. Gives terrain and props a lit bevel/rim.
   */
  computeNormals(x, y, w, h, radius = 2, depthGap = 10) {
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0), x1 = Math.min(this.w, (x + w) | 0), y1 = Math.min(this.h, (y + h) | 0);
    const u = this.aux, W = this.w, H = this.h;
    for (let j = y0; j < y1; j++) {
      for (let i = x0; i < x1; i++) {
        const k = (j * W + i) * 4;
        const z = u[k];
        if (z === 0) continue;
        let sx = 0, sy = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (dx === 0 && dy === 0) continue;
            const xx = i + dx, yy = j + dy;
            let open = true;
            if (xx >= 0 && yy >= 0 && xx < W && yy < H) {
              const nz = u[(yy * W + xx) * 4];
              open = nz === 0 || nz > z + depthGap;
            }
            if (open) { const inv = 1 / Math.hypot(dx, dy); sx += dx * inv * inv; sy += dy * inv * inv; }
          }
        }
        const len = Math.hypot(sx, sy);
        if (len > 1e-4) {
          const s = Math.min(1, len / radius) / len;
          u[k + 2] = Math.round(sx * s * 127 + 128); u[k + 3] = Math.round(sy * s * 127 + 128);
        }
      }
    }
    return this;
  }

  /**
   * Copy another PixelBuf onto this one at (dx,dy) using the SOURCE pixels' own z/occ/emis/normal
   * (z-tested against the destination). Options: flipX, zShift (bytes added to source z).
   * @param {PixelBuf} src
   * @param {{ flipX?: boolean, zShift?: number }} [o]
   */
  blit(src, dx, dy, o = {}) {
    const flip = !!o.flipX, zs = o.zShift | 0;
    const sm = src.mat, dm = sm ? this.needMat() : this.mat;
    for (let y = 0; y < src.h; y++) {
      const ty = y + dy;
      if (ty < 0 || ty >= this.h) continue;
      for (let x = 0; x < src.w; x++) {
        const tx = (flip ? src.w - 1 - x : x) + dx;
        if (tx < 0 || tx >= this.w) continue;
        const si = (y * src.w + x) * 4;
        const sz = src.aux[si];
        if (sz === 0) continue;
        const z = Math.max(1, Math.min(255, sz + zs));
        const di = (ty * this.w + tx) * 4;
        const dz = this.aux[di];
        if (dz !== 0 && dz < z) continue;
        this.albedo[di] = src.albedo[si]; this.albedo[di + 1] = src.albedo[si + 1];
        this.albedo[di + 2] = src.albedo[si + 2]; this.albedo[di + 3] = src.albedo[si + 3];
        this.aux[di] = z; this.aux[di + 1] = src.aux[si + 1];
        this.aux[di + 2] = flip ? 256 - src.aux[si + 2] : src.aux[si + 2];
        this.aux[di + 3] = src.aux[si + 3];
        if (dm) { dm[di >> 1] = sm ? sm[si >> 1] : 0; dm[(di >> 1) + 1] = sm ? sm[(si >> 1) + 1] : 0; }
      }
    }
    return this;
  }

  /**
   * Package as a BakedLayer for the renderer.
   * @returns {BakedLayer}
   */
  toLayer(name, z, parallax = [1, 1], x = 0, y = 0) {
    /** @type {BakedLayer} */
    const L = { name, z, parallax: /** @type {[number, number]} */ (parallax), x, y, width: this.w, height: this.h, albedo: this.albedo, aux: this.aux };
    if (this.mat) L.mat = this.mat;
    return L;
  }
}

export * from './material.js';
