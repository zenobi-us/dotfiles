// @ts-check
// UiBatch reference implementation in software.
//
// The renderer exposes `r.ui`, a screen-space batch at the internal resolution drawn after the palette snap:
//
//   ui.rect(x, y, w, h, color /*0xRRGGBB*/, alpha = 1)
//   ui.px(x, y, color, alpha = 1)
//   ui.bitmap(bits /*Uint8Array 0/1 row-major*/, w, h, x, y, color, alpha = 1)
//   ui.clip(x, y, w, h) / ui.unclip()
//
// This module implements exactly that interface on a CPU RGBA buffer, so the UI can be developed,
// unit-tested in Node (render → PNG) and shown in any page (blitted through a 2D canvas) without
// WebGL. It mirrors gfx/passes/uipass.js: edges are rounded to whole pixels
// (x0 = round(x), x1 = round(x + w)), clip() is not nested, bitmap() takes the same optional
// integer `scale`, alpha is straight "over" blending. No DOM access at import time.

import { frameScale } from '../core/scale.js';

/**
 * @typedef {object} UiBatch
 * @property {(x:number, y:number, w:number, h:number, color:number, alpha?:number) => void} rect
 * @property {(x:number, y:number, color:number, alpha?:number) => void} px
 * @property {(bits:Uint8Array, w:number, h:number, x:number, y:number, color:number, alpha?:number, scale?:number) => void} bitmap
 * @property {(x:number, y:number, w:number, h:number) => void} clip
 * @property {() => void} unclip
 */

/**
 * @typedef {UiBatch & {
 *   width:number, height:number, data:Uint8ClampedArray,
 *   clear:(color?:number, alpha?:number) => void,
 *   blit:(rgba:Uint8Array|Uint8ClampedArray, w:number, h:number, x?:number, y?:number) => void,
 *   stats:{ rects:number, bitmaps:number, pixels:number }
 * }} UiBuffer
 */

/**
 * Software UiBatch drawing into an RGBA8 buffer (works in Node and in the browser).
 * @param {number} [width] @param {number} [height]
 * @returns {UiBuffer}
 */
export function createUiBuffer(width = frameScale().w, height = frameScale().h) {
  const data = new Uint8ClampedArray(width * height * 4);
  let cx0 = 0, cy0 = 0, cx1 = width, cy1 = height;
  const stats = { rects: 0, bitmaps: 0, pixels: 0 };

  /** @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} color @param {number} alpha */
  function fill(x0, y0, x1, y1, color, alpha) {
    if (x0 < cx0) x0 = cx0;
    if (y0 < cy0) y0 = cy0;
    if (x1 > cx1) x1 = cx1;
    if (y1 > cy1) y1 = cy1;
    if (x1 <= x0 || y1 <= y0 || alpha <= 0) return;
    const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
    if (alpha >= 1) {
      for (let y = y0; y < y1; y++) {
        let i = (y * width + x0) * 4;
        for (let x = x0; x < x1; x++, i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
      }
    } else {
      const ia = 1 - alpha;
      for (let y = y0; y < y1; y++) {
        let i = (y * width + x0) * 4;
        for (let x = x0; x < x1; x++, i += 4) {
          data[i] = r * alpha + data[i] * ia;
          data[i + 1] = g * alpha + data[i + 1] * ia;
          data[i + 2] = b * alpha + data[i + 2] * ia;
          data[i + 3] = 255 * alpha + data[i + 3] * ia;
        }
      }
    }
  }

  return {
    width, height, data, stats,
    clear(color = 0x000000, alpha = 1) {
      if (alpha <= 0) { data.fill(0); return; }
      const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255, a = Math.round(alpha * 255);
      for (let i = 0; i < data.length; i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a; }
      stats.rects = 0; stats.bitmaps = 0; stats.pixels = 0;
    },
    blit(rgba, w, h, x = 0, y = 0) {
      for (let j = 0; j < h; j++) {
        const yy = y + j;
        if (yy < 0 || yy >= height) continue;
        for (let i = 0; i < w; i++) {
          const xx = x + i;
          if (xx < 0 || xx >= width) continue;
          const s = (j * w + i) * 4, d = (yy * width + xx) * 4;
          data[d] = rgba[s]; data[d + 1] = rgba[s + 1]; data[d + 2] = rgba[s + 2]; data[d + 3] = 255;
        }
      }
    },
    rect(x, y, w, h, color, alpha = 1) {
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      stats.rects++;
      fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), color, alpha);
    },
    px(x, y, color, alpha = 1) {
      const x0 = Math.round(x), y0 = Math.round(y);
      stats.pixels++;
      fill(x0, y0, x0 + 1, y0 + 1, color, alpha);
    },
    bitmap(bits, w, h, x, y, color, alpha = 1, scale = 1) {
      if (!bits || alpha <= 0 || w <= 0 || h <= 0) return;
      stats.bitmaps++;
      const ox = Math.round(x), oy = Math.round(y);
      const s = scale < 1 ? 1 : Math.round(scale);
      const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
      const opaque = alpha >= 1, ia = 1 - alpha;
      let j0 = 0, j1 = h * s, i0 = 0, i1 = w * s;
      if (oy + j0 < cy0) j0 = cy0 - oy;
      if (oy + j1 > cy1) j1 = cy1 - oy;
      if (ox + i0 < cx0) i0 = cx0 - ox;
      if (ox + i1 > cx1) i1 = cx1 - ox;
      for (let j = j0; j < j1; j++) {
        const srow = (s === 1 ? j : (j / s) | 0) * w;
        let d = ((oy + j) * width + ox + i0) * 4;
        for (let i = i0; i < i1; i++, d += 4) {
          if (!bits[srow + (s === 1 ? i : (i / s) | 0)]) continue;
          if (opaque) { data[d] = r; data[d + 1] = g; data[d + 2] = b; data[d + 3] = 255; }
          else {
            data[d] = r * alpha + data[d] * ia;
            data[d + 1] = g * alpha + data[d + 1] * ia;
            data[d + 2] = b * alpha + data[d + 2] * ia;
            data[d + 3] = 255 * alpha + data[d + 3] * ia;
          }
        }
      }
    },
    clip(x, y, w, h) {
      cx0 = Math.max(0, Math.round(x)); cy0 = Math.max(0, Math.round(y));
      cx1 = Math.min(width, Math.round(x + w)); cy1 = Math.min(height, Math.round(y + h));
    },
    unclip() { cx0 = 0; cy0 = 0; cx1 = width; cy1 = height; },
  };
}

/**
 * Canvas-2D backed UiBatch for pages without WebGL (UI previews, tests): a software buffer presented with putImageData.
 * `canvas` must already be sized (its width/height become the UI resolution unless given).
 * @param {HTMLCanvasElement} canvas
 * @param {{ width?: number, height?: number }} [opts]
 * @returns {UiBuffer & { canvas: HTMLCanvasElement, present: () => void }}
 */
export function createUiMock(canvas, opts = {}) {
  const width = opts.width ?? frameScale().w, height = opts.height ?? frameScale().h;
  canvas.width = width; canvas.height = height;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const buf = createUiBuffer(width, height);
  const image = ctx.createImageData(width, height);
  return Object.assign(buf, {
    canvas,
    present() { image.data.set(buf.data); ctx.putImageData(image, 0, 0); },
  });
}
