// @ts-check
// Zero-dependency image helpers. An image is { width, height, data: Uint8Array RGBA8 }.
// Colours are [r, g, b] or [r, g, b, a] (0-255) or '#rgb' / '#rrggbb' / '#rrggbbaa' strings.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { decodePNG, encodePNG, isPNG } from './png.mjs';
import { ffmpegBin } from './ffmpeg.mjs';

// ---------------------------------------------------------------- basics

export function createImage(width, height, color = [0, 0, 0, 255]) {
  const img = { width, height, data: new Uint8Array(width * height * 4) };
  const [r, g, b, a] = parseColor(color);
  if (r || g || b || a) fillRect(img, 0, 0, width, height, [r, g, b, a]);
  return img;
}

export function cloneImage(img) {
  return { width: img.width, height: img.height, data: new Uint8Array(img.data) };
}

export function parseColor(c) {
  if (Array.isArray(c) || ArrayBuffer.isView(c)) return [c[0] | 0, c[1] | 0, c[2] | 0, c.length > 3 ? c[3] | 0 : 255];
  if (typeof c === 'number') return [(c >> 16) & 255, (c >> 8) & 255, c & 255, 255];
  let s = String(c).trim().replace(/^#/, '');
  if (s.length === 3 || s.length === 4) s = [...s].map((ch) => ch + ch).join('');
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(s)) throw new Error(`bad colour "${c}" (expected #rgb, #rrggbb or #rrggbbaa)`);
  const v = parseInt(s.slice(0, 6), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, s.length === 8 ? parseInt(s.slice(6), 16) : 255];
}

export function toHex(r, g, b) {
  if (Array.isArray(r) || ArrayBuffer.isView(r)) [r, g, b] = r;
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + ((1 << 24) | (cl(r) << 16) | (cl(g) << 8) | cl(b)).toString(16).slice(1);
}

// Load any image. PNGs are decoded natively; everything else (jpg, webp, gif,
// bmp, a video's first frame ...) is converted to PNG by ffmpeg (sips fallback).
export function loadImage(file) {
  const buf = fs.readFileSync(file);
  if (isPNG(buf)) return decodePNG(buf);
  let png;
  try {
    png = execFileSync(ffmpegBin() || 'ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png',
      '-pix_fmt', 'rgba', '-compression_level', '1', 'pipe:1'], { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    const tmp = path.join(process.env.TMPDIR || '/tmp', `pc-img-${process.pid}-${Date.now()}.png`);
    try {
      execFileSync('sips', ['-s', 'format', 'png', file, '--out', tmp], { stdio: 'ignore' });
      png = fs.readFileSync(tmp);
    } catch {
      throw new Error(`loadImage: cannot decode ${file} (ffmpeg: ${String(e.stderr || e.message).trim().split('\n').pop()})`);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  return decodePNG(png);
}

export function saveImage(file, img, opts) {
  const dir = path.dirname(file);
  if (dir && dir !== '.') fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, encodePNG(img, opts));
  return file;
}

// Crop; regions outside the source are transparent black.
export function crop(img, x, y, w, h) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (w <= 0 || h <= 0) throw new Error(`crop: bad size ${w}x${h}`);
  const out = { width: w, height: h, data: new Uint8Array(w * h * 4) };
  const x0 = Math.max(0, x), x1 = Math.min(img.width, x + w);
  if (x1 <= x0) return out;
  for (let yy = Math.max(0, y); yy < Math.min(img.height, y + h); yy++) {
    const s = (yy * img.width + x0) * 4;
    out.data.set(img.data.subarray(s, s + (x1 - x0) * 4), ((yy - y) * w + (x0 - x)) * 4);
  }
  return out;
}

export function resizeNearest(img, w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const out = { width: w, height: h, data: new Uint8Array(w * h * 4) };
  const src = new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height);
  const dst = new Uint32Array(out.data.buffer);
  const xs = new Int32Array(w);
  for (let x = 0; x < w; x++) xs[x] = Math.min(img.width - 1, Math.floor(((x + 0.5) * img.width) / w));
  for (let y = 0; y < h; y++) {
    const sy = Math.min(img.height - 1, Math.floor(((y + 0.5) * img.height) / h)) * img.width;
    const o = y * w;
    for (let x = 0; x < w; x++) dst[o + x] = src[sy + xs[x]];
  }
  return out;
}

function boxSpans(srcN, dstN) {
  // For each destination index: first source index, count, and coverage weights (normalised).
  const ratio = srcN / dstN;
  const start = new Int32Array(dstN), count = new Int32Array(dstN);
  const weights = [];
  const offs = new Int32Array(dstN);
  for (let i = 0; i < dstN; i++) {
    const a = i * ratio, b = (i + 1) * ratio;
    const i0 = Math.min(srcN - 1, Math.floor(a + 1e-9));
    const i1 = Math.max(i0 + 1, Math.min(srcN, Math.ceil(b - 1e-9)));
    start[i] = i0; count[i] = i1 - i0; offs[i] = weights.length;
    let sum = 0;
    const base = weights.length;
    for (let j = i0; j < i1; j++) { const wgt = Math.max(1e-6, Math.min(b, j + 1) - Math.max(a, j)); weights.push(wgt); sum += wgt; }
    for (let j = base; j < weights.length; j++) weights[j] /= sum;
  }
  return { start, count, offs, weights: Float32Array.from(weights) };
}

// Area-average (box filter) resize. Averages in linear light with alpha
// weighting by default ({ linear: false } averages raw sRGB values).
export function resizeBox(img, w, h, opts = {}) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const { width: sw, height: sh, data } = img;
  if (w === sw && h === sh) return cloneImage(img);
  const linear = opts.linear !== false;
  const lut = linear ? SRGB_TO_LINEAR : BYTE_TO_UNIT;
  const hs = boxSpans(sw, w);
  const tmp = new Float32Array(w * sh * 4);
  for (let y = 0; y < sh; y++) {
    const row = y * sw * 4;
    let d = y * w * 4;
    for (let x = 0; x < w; x++, d += 4) {
      let r = 0, g = 0, b = 0, a = 0;
      let wi = hs.offs[x];
      let s = row + hs.start[x] * 4;
      for (let k = hs.count[x]; k > 0; k--, s += 4, wi++) {
        const wa = hs.weights[wi] * data[s + 3] * (1 / 255);
        r += lut[data[s]] * wa; g += lut[data[s + 1]] * wa; b += lut[data[s + 2]] * wa; a += wa;
      }
      tmp[d] = r; tmp[d + 1] = g; tmp[d + 2] = b; tmp[d + 3] = a;
    }
  }
  const vs = boxSpans(sh, h);
  const out = { width: w, height: h, data: new Uint8Array(w * h * 4) };
  for (let y = 0; y < h; y++) {
    let d = y * w * 4;
    for (let x = 0; x < w; x++, d += 4) {
      let r = 0, g = 0, b = 0, a = 0;
      let wi = vs.offs[y];
      let s = (vs.start[y] * w + x) * 4;
      for (let k = vs.count[y]; k > 0; k--, s += w * 4, wi++) {
        const wgt = vs.weights[wi];
        r += tmp[s] * wgt; g += tmp[s + 1] * wgt; b += tmp[s + 2] * wgt; a += tmp[s + 3] * wgt;
      }
      if (a > 1e-6) {
        const inv = 1 / a;
        if (linear) {
          out.data[d] = linearToSrgb(r * inv); out.data[d + 1] = linearToSrgb(g * inv); out.data[d + 2] = linearToSrgb(b * inv);
        } else {
          out.data[d] = Math.round(r * inv * 255); out.data[d + 1] = Math.round(g * inv * 255); out.data[d + 2] = Math.round(b * inv * 255);
        }
        out.data[d + 3] = Math.round(Math.min(1, a) * 255);
      }
    }
  }
  return out;
}

// Fit inside a w x h box keeping aspect ratio: box filter when shrinking,
// integer nearest-neighbour when enlarging (keeps pixel art crisp).
export function fitImage(img, w, h, opts = {}) {
  const s = Math.min(w / img.width, h / img.height);
  if (s >= 1) {
    const k = opts.upscale === false ? 1 : Math.max(1, Math.floor(s));
    return k === 1 ? img : resizeNearest(img, img.width * k, img.height * k);
  }
  return resizeBox(img, Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s)), { linear: opts.linear });
}

// Copy src onto dst at (dx, dy). opts.blend = true alpha-blends (source-over).
export function blit(dst, src, dx = 0, dy = 0, opts = {}) {
  dx = Math.round(dx); dy = Math.round(dy);
  const x0 = Math.max(0, dx), x1 = Math.min(dst.width, dx + src.width);
  const y0 = Math.max(0, dy), y1 = Math.min(dst.height, dy + src.height);
  if (x1 <= x0 || y1 <= y0) return dst;
  for (let y = y0; y < y1; y++) {
    let s = ((y - dy) * src.width + (x0 - dx)) * 4;
    let d = (y * dst.width + x0) * 4;
    if (!opts.blend) {
      dst.data.set(src.data.subarray(s, s + (x1 - x0) * 4), d);
      continue;
    }
    for (let x = x0; x < x1; x++, s += 4, d += 4) {
      const a = src.data[s + 3];
      if (a === 255) { dst.data[d] = src.data[s]; dst.data[d + 1] = src.data[s + 1]; dst.data[d + 2] = src.data[s + 2]; dst.data[d + 3] = 255; }
      else if (a > 0) {
        const ia = 255 - a;
        dst.data[d] = (src.data[s] * a + dst.data[d] * ia + 127) / 255;
        dst.data[d + 1] = (src.data[s + 1] * a + dst.data[d + 1] * ia + 127) / 255;
        dst.data[d + 2] = (src.data[s + 2] * a + dst.data[d + 2] * ia + 127) / 255;
        dst.data[d + 3] = Math.max(dst.data[d + 3], a);
      }
    }
  }
  return dst;
}

export function fillRect(img, x, y, w, h, color) {
  const [r, g, b, a] = parseColor(color);
  const x0 = Math.max(0, Math.round(x)), x1 = Math.min(img.width, Math.round(x + w));
  const y0 = Math.max(0, Math.round(y)), y1 = Math.min(img.height, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let d = (yy * img.width + x0) * 4;
    for (let xx = x0; xx < x1; xx++, d += 4) { img.data[d] = r; img.data[d + 1] = g; img.data[d + 2] = b; img.data[d + 3] = a; }
  }
  return img;
}

export function strokeRect(img, x, y, w, h, color, t = 1) {
  fillRect(img, x, y, w, t, color); fillRect(img, x, y + h - t, w, t, color);
  fillRect(img, x, y, t, h, color); fillRect(img, x + w - t, y, t, h, color);
  return img;
}

export function getPixel(img, x, y) {
  const i = (y * img.width + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

// ---------------------------------------------------------------- colour

const BYTE_TO_UNIT = new Float32Array(256);
const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  BYTE_TO_UNIT[i] = c;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
const LIN_LUT_N = 16384;
const LINEAR_TO_SRGB = new Uint8Array(LIN_LUT_N + 1);
for (let i = 0; i <= LIN_LUT_N; i++) {
  const v = i / LIN_LUT_N;
  LINEAR_TO_SRGB[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
}

/** sRGB byte (0-255) -> linear light (0-1). */
export function srgbToLinear(c) { return SRGB_TO_LINEAR[c < 0 ? 0 : c > 255 ? 255 : c | 0]; }
/** linear light (0-1) -> sRGB byte (0-255). */
export function linearToSrgb(v) { return LINEAR_TO_SRGB[v <= 0 ? 0 : v >= 1 ? LIN_LUT_N : (v * LIN_LUT_N + 0.5) | 0]; }

/** sRGB bytes -> Oklab [L (0-1), a, b]. */
export function rgbToOklab(r, g, b) {
  const lr = SRGB_TO_LINEAR[r], lg = SRGB_TO_LINEAR[g], lb = SRGB_TO_LINEAR[b];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Oklab -> sRGB bytes [r, g, b] (gamut-clipped). */
export function oklabToRgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** Whole image -> Float32Array [L, a, b, L, a, b, ...]. */
export function imageToOklab(img) {
  const n = img.width * img.height;
  const out = new Float32Array(n * 3);
  const d = img.data;
  let lastKey = -1, L = 0, A = 0, B = 0;
  for (let i = 0, s = 0, o = 0; i < n; i++, s += 4, o += 3) {
    const key = (d[s] << 16) | (d[s + 1] << 8) | d[s + 2];
    if (key !== lastKey) { [L, A, B] = rgbToOklab(d[s], d[s + 1], d[s + 2]); lastKey = key; }
    out[o] = L; out[o + 1] = A; out[o + 2] = B;
  }
  return out;
}

// ---------------------------------------------------------------- text

// Classic public-domain 5x7 ASCII font (0x20-0x7E), 5 column bytes per glyph, bit 0 = top row.
const FONT_HEX =
  '0000000000' + '00005f0000' + '0007000700' + '147f147f14' + '242a7f2a12' + '2313086462' + '3649552250' + '0005030000' +
  '001c224100' + '0041221c00' + '082a1c2a08' + '08083e0808' + '0050300000' + '0808080808' + '0060600000' + '2010080402' +
  '3e5149453e' + '00427f4000' + '4261514946' + '2141454b31' + '1814127f10' + '2745454539' + '3c4a494930' + '0171090503' +
  '3649494936' + '064949291e' + '0036360000' + '0056360000' + '0008142241' + '1414141414' + '4122140800' + '0201510906' +
  '324979413e' + '7e1111117e' + '7f49494936' + '3e41414122' + '7f4141221c' + '7f49494941' + '7f09090101' + '3e41415132' +
  '7f0808087f' + '00417f4100' + '2040413f01' + '7f08142241' + '7f40404040' + '7f0204027f' + '7f0408107f' + '3e4141413e' +
  '7f09090906' + '3e4151215e' + '7f09192946' + '4649494931' + '01017f0101' + '3f4040403f' + '1f2040201f' + '7f2018207f' +
  '6314081463' + '0304780403' + '6151494543' + '00007f4141' + '0204081020' + '41417f0000' + '0402010204' + '4040404040' +
  '0001020400' + '2054545478' + '7f48444438' + '3844444420' + '384444487f' + '3854545418' + '087e090102' + '081454543c' +
  '7f08040478' + '00447d4000' + '2040443d00' + '007f102844' + '00417f4000' + '7c04180478' + '7c08040478' + '3844444438' +
  '7c14141408' + '081414187c' + '7c08040408' + '4854545420' + '043f444020' + '3c4040207c' + '1c2040201c' + '3c4030403c' +
  '4428102844' + '0c5050503c' + '4464544c44' + '0008364100' + '00007f0000' + '0041360800' + '0804081008';
const FONT = Buffer.from(FONT_HEX, 'hex');
/** The marks the tools' own labels use beyond ASCII (a separator dot, a times sign, dashes, an ellipsis, arrows, a
 *  degree sign): 5 column bytes each, as FONT. Anything else outside ASCII is drawn as its ASCII look-alike
 *  (FONT_ALIAS) or as '?'. */
const FONT_EXTRA = new Map(Object.entries({
  '\u00b7': '0000080000', '\u00d7': '2214081422', '\u2013': '0808080808', '\u2014': '0808080808', '\u2026': '4000400040',
  '\u2192': '08082a1c08', '\u2190': '081c2a0808', '\u00b0': '0006090906',
}).map(([k, v]) => [k, Buffer.from(v, 'hex')]));
const FONT_ALIAS = /** @type {Record<string, string>} */ ({ '\u2265': '>', '\u2264': '<', '\u2019': "'", '\u2018': "'", '\u201c': '"', '\u201d': '"', '\u2212': '-', '\u00a0': ' ' });
/** True when drawText has a glyph of its own for this character (ASCII 0x20–0x7e, or one of the extra marks). @param {string} chr */
export function hasGlyph(chr) { const c = String(chr).charCodeAt(0); return (c >= 0x20 && c <= 0x7e) || FONT_EXTRA.has(chr); }
export const FONT_W = 6; // advance (5 px glyph + 1 px gap)
export const FONT_H = 8; // line height (7 px glyph + 1 px gap)

export function textWidth(text, scale = 1) {
  let max = 0;
  for (const line of String(text).split('\n')) max = Math.max(max, line.length * FONT_W * scale - scale);
  return Math.max(0, max);
}

// Draw text with the built-in 5x7 font; (x, y) is the top-left corner. '\n' starts a new line.
export function drawText(img, x, y, text, color = [255, 255, 255, 255], scale = 1) {
  const col = parseColor(color);
  let cx = x, cy = y;
  for (const chr of String(text)) {
    if (chr === '\n') { cx = x; cy += FONT_H * scale; continue; }
    let code = chr.charCodeAt(0), glyph = FONT, g = 0;
    const extra = code > 0x7e ? FONT_EXTRA.get(chr) : undefined;
    if (extra) glyph = extra;
    else {
      if (code > 0x7e && FONT_ALIAS[chr]) code = FONT_ALIAS[chr].charCodeAt(0);
      if (code < 0x20 || code > 0x7e) code = 0x3f; // '?'
      g = (code - 0x20) * 5;
    }
    for (let c = 0; c < 5; c++) {
      const bits = glyph[g + c];
      if (!bits) continue;
      for (let r = 0; r < 7; r++) if (bits & (1 << r)) fillRect(img, cx + c * scale, cy + r * scale, scale, scale, col);
    }
    cx += FONT_W * scale;
  }
  return img;
}

// Text with a 1px dark outline/shadow box behind it so it stays legible on any background.
export function drawLabel(img, x, y, text, color = [255, 255, 255, 255], scale = 1, bg = [0, 0, 0, 200]) {
  const w = textWidth(text, scale), h = String(text).split('\n').length * FONT_H * scale - scale;
  const box = createImage(w + 4 * scale, h + 4 * scale, bg);
  blit(img, box, x - 2 * scale, y - 2 * scale, { blend: true });
  return drawText(img, x, y, text, color, scale);
}
