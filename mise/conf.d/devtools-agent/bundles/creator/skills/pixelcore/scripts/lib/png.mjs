// @ts-check
// Zero-dependency PNG codec (node:zlib only).
//
//   decodePNG(buffer) -> { width, height, data: Uint8Array (RGBA8, row-major) }
//   encodePNG({ width, height, data }, opts?) -> Buffer
//
// Decoder: colour types 0/2/3/4/6, bit depths 1/2/4/8/16 (16-bit is reduced to
// 8-bit by taking the high byte), tRNS (palette alpha + grey/RGB colour key),
// Adam7 interlace. Encoder: 8-bit RGB (if fully opaque) or RGBA, adaptive
// per-row filtering, zlib deflate.

import zlib from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
// Adam7 passes: [xStart, yStart, xStep, yStep]
const ADAM7 = [
  [0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2],
];

let crcTable = null;
function crc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function isPNG(buf) {
  return !!buf && buf.length >= 8 && SIGNATURE.equals(Buffer.from(buf.buffer, buf.byteOffset, 8));
}

function unfilter(raw, pos, rowBytes, rows, bpp) {
  const out = new Uint8Array(rows * rowBytes);
  if (pos + rows * (rowBytes + 1) > raw.length) throw new Error('decodePNG: image data too short');
  for (let y = 0; y < rows; y++) {
    const ft = raw[pos++];
    const o = y * rowBytes;
    const p = o - rowBytes;
    switch (ft) {
      case 0:
        for (let i = 0; i < rowBytes; i++) out[o + i] = raw[pos + i];
        break;
      case 1:
        for (let i = 0; i < rowBytes; i++) out[o + i] = raw[pos + i] + (i >= bpp ? out[o + i - bpp] : 0);
        break;
      case 2:
        for (let i = 0; i < rowBytes; i++) out[o + i] = raw[pos + i] + (y > 0 ? out[p + i] : 0);
        break;
      case 3:
        for (let i = 0; i < rowBytes; i++) {
          const a = i >= bpp ? out[o + i - bpp] : 0;
          const b = y > 0 ? out[p + i] : 0;
          out[o + i] = raw[pos + i] + ((a + b) >> 1);
        }
        break;
      case 4:
        for (let i = 0; i < rowBytes; i++) {
          const a = i >= bpp ? out[o + i - bpp] : 0;
          const b = y > 0 ? out[p + i] : 0;
          const c = i >= bpp && y > 0 ? out[p + i - bpp] : 0;
          const pp = a + b - c;
          const pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
          out[o + i] = raw[pos + i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
        }
        break;
      default:
        throw new Error(`decodePNG: bad filter type ${ft} on row ${y}`);
    }
    pos += rowBytes;
  }
  return { pixels: out, pos };
}

// Convert one unfiltered pass (pw x ph) into RGBA8.
function passToRGBA(src, pw, ph, rowBytes, hdr, plte, trns) {
  const { colorType, bitDepth } = hdr;
  if (colorType === 6 && bitDepth === 8) return src;
  const out = new Uint8Array(pw * ph * 4);
  const step = bitDepth === 16 ? 2 : 1;
  let key = null; // colour-key transparency for types 0 and 2
  if (trns && colorType === 0 && trns.length >= 2) key = [trns.readUInt16BE(0)];
  if (trns && colorType === 2 && trns.length >= 6) key = [trns.readUInt16BE(0), trns.readUInt16BE(2), trns.readUInt16BE(4)];
  const sample = (o) => (bitDepth === 16 ? (src[o] << 8) | src[o + 1] : src[o]);

  for (let y = 0; y < ph; y++) {
    const ro = y * rowBytes;
    let d = y * pw * 4;
    if (colorType === 6) {
      for (let x = 0, s = ro; x < pw; x++, s += 8, d += 4) {
        out[d] = src[s]; out[d + 1] = src[s + 2]; out[d + 2] = src[s + 4]; out[d + 3] = src[s + 6];
      }
    } else if (colorType === 2) {
      for (let x = 0, s = ro; x < pw; x++, s += 3 * step, d += 4) {
        out[d] = src[s]; out[d + 1] = src[s + step]; out[d + 2] = src[s + 2 * step];
        out[d + 3] = key && sample(s) === key[0] && sample(s + step) === key[1] && sample(s + 2 * step) === key[2] ? 0 : 255;
      }
    } else if (colorType === 4) {
      for (let x = 0, s = ro; x < pw; x++, s += 2 * step, d += 4) {
        out[d] = out[d + 1] = out[d + 2] = src[s];
        out[d + 3] = src[s + step];
      }
    } else if (bitDepth >= 8) {
      // colour type 0 or 3, one sample per byte (or two for 16-bit grey)
      for (let x = 0, s = ro; x < pw; x++, s += step, d += 4) {
        const v = src[s];
        if (colorType === 3) {
          const pi = v * 3;
          out[d] = plte[pi] ?? 0; out[d + 1] = plte[pi + 1] ?? 0; out[d + 2] = plte[pi + 2] ?? 0;
          out[d + 3] = trns && v < trns.length ? trns[v] : 255;
        } else {
          out[d] = out[d + 1] = out[d + 2] = v;
          out[d + 3] = key && sample(s) === key[0] ? 0 : 255;
        }
      }
    } else {
      // packed 1/2/4-bit samples (grey or palette index)
      const mask = (1 << bitDepth) - 1;
      const mul = 255 / mask;
      for (let x = 0; x < pw; x++, d += 4) {
        const bit = x * bitDepth;
        const v = (src[ro + (bit >> 3)] >> (8 - bitDepth - (bit & 7))) & mask;
        if (colorType === 3) {
          const pi = v * 3;
          out[d] = plte[pi] ?? 0; out[d + 1] = plte[pi + 1] ?? 0; out[d + 2] = plte[pi + 2] ?? 0;
          out[d + 3] = trns && v < trns.length ? trns[v] : 255;
        } else {
          out[d] = out[d + 1] = out[d + 2] = Math.round(v * mul);
          out[d + 3] = key && v === key[0] ? 0 : 255;
        }
      }
    }
  }
  return out;
}

export function decodePNG(input) {
  if (!input || typeof input.length !== 'number') throw new Error('decodePNG: expected a Buffer/Uint8Array');
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (!isPNG(buf)) throw new Error('decodePNG: not a PNG file (bad signature)');
  let pos = 8;
  let hdr = null, plte = null, trns = null;
  const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const start = pos + 8;
    const end = start + len;
    if (end + 4 > buf.length) {
      if (type === 'IDAT') { idat.push(buf.subarray(start)); break; } // tolerate truncated tail
      throw new Error(`decodePNG: truncated ${type} chunk`);
    }
    const body = buf.subarray(start, end);
    if (type === 'IHDR') {
      hdr = {
        width: body.readUInt32BE(0), height: body.readUInt32BE(4), bitDepth: body[8], colorType: body[9],
        compression: body[10], filter: body[11], interlace: body[12],
      };
    } else if (type === 'PLTE') plte = body;
    else if (type === 'tRNS') trns = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    pos = end + 4;
  }
  if (!hdr) throw new Error('decodePNG: missing IHDR');
  const { width, height, bitDepth, colorType, interlace } = hdr;
  const channels = CHANNELS[colorType];
  if (!channels) throw new Error(`decodePNG: unsupported colour type ${colorType}`);
  if (![1, 2, 4, 8, 16].includes(bitDepth)) throw new Error(`decodePNG: unsupported bit depth ${bitDepth}`);
  if (colorType === 3 && !plte) throw new Error('decodePNG: palette image without PLTE chunk');
  if (interlace > 1) throw new Error(`decodePNG: unsupported interlace method ${interlace}`);
  if (!width || !height) throw new Error('decodePNG: zero-sized image');
  if (!idat.length) throw new Error('decodePNG: no IDAT data');

  let raw;
  try {
    raw = zlib.inflateSync(idat.length === 1 ? idat[0] : Buffer.concat(idat), { finishFlush: zlib.constants.Z_SYNC_FLUSH });
  } catch (e) {
    throw new Error(`decodePNG: zlib inflate failed (${e.message})`);
  }
  const bitsPerPixel = channels * bitDepth;
  const bpp = Math.max(1, bitsPerPixel >> 3);

  if (!interlace) {
    const rowBytes = Math.ceil((width * bitsPerPixel) / 8);
    const { pixels } = unfilter(raw, 0, rowBytes, height, bpp);
    return { width, height, data: passToRGBA(pixels, width, height, rowBytes, hdr, plte, trns) };
  }

  const data = new Uint8Array(width * height * 4);
  let rp = 0;
  for (const [x0, y0, dx, dy] of ADAM7) {
    const pw = Math.ceil((width - x0) / dx);
    const ph = Math.ceil((height - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const rowBytes = Math.ceil((pw * bitsPerPixel) / 8);
    const { pixels, pos: next } = unfilter(raw, rp, rowBytes, ph, bpp);
    rp = next;
    const rgba = passToRGBA(pixels, pw, ph, rowBytes, hdr, plte, trns);
    for (let y = 0; y < ph; y++) {
      let s = y * pw * 4;
      for (let x = 0; x < pw; x++, s += 4) {
        const d = ((y0 + y * dy) * width + x0 + x * dx) * 4;
        data[d] = rgba[s]; data[d + 1] = rgba[s + 1]; data[d + 2] = rgba[s + 2]; data[d + 3] = rgba[s + 3];
      }
    }
  }
  return { width, height, data };
}

function chunk(type, body) {
  const out = Buffer.allocUnsafe(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 4, 'latin1');
  body.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
}

/**
 * The tEXt chunks of a PNG file as { keyword: text } ({} when none or not a PNG). Reads chunk headers only.
 * @param {Uint8Array} buf
 * @returns {Record<string, string>}
 */
export function readPngText(buf) {
  /** @type {Record<string, string>} */
  const out = {};
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b.length < 8 || !b.subarray(0, 8).equals(SIGNATURE)) return out;
  for (let p = 8; p + 12 <= b.length;) {
    const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8);
    if (type === 'tEXt' && p + 8 + len <= b.length) {
      const body = b.subarray(p + 8, p + 8 + len), z = body.indexOf(0);
      if (z > 0) out[body.toString('latin1', 0, z)] = body.toString('latin1', z + 1);
    }
    if (type === 'IEND') break;
    p += 12 + len;
  }
  return out;
}

// opts: { level: 0-9 (default 6), filter: 'auto' | 'none', alpha: true to force RGBA, text: { keyword: value } tEXt chunks }
export function encodePNG(img, opts = {}) {
  const { width, height, data } = img;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`encodePNG: bad dimensions ${width}x${height}`);
  }
  if (!data || data.length < width * height * 4) throw new Error('encodePNG: data is smaller than width*height*4');
  const n = width * height * 4;
  let hasAlpha = opts.alpha === true;
  if (!hasAlpha) for (let i = 3; i < n; i += 4) if (data[i] !== 255) { hasAlpha = true; break; }
  const ch = hasAlpha ? 4 : 3;
  const rowBytes = width * ch;
  const auto = (opts.filter ?? 'auto') !== 'none';
  const raw = Buffer.allocUnsafe((rowBytes + 1) * height);
  let cur = new Uint8Array(rowBytes), prev = new Uint8Array(rowBytes);
  const f1 = new Uint8Array(rowBytes), f2 = new Uint8Array(rowBytes), f3 = new Uint8Array(rowBytes), f4 = new Uint8Array(rowBytes);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    let s = y * width * 4;
    if (ch === 4) {
      for (let i = 0; i < rowBytes; i++) cur[i] = data[s + i];
    } else {
      for (let i = 0; i < rowBytes; i += 3, s += 4) { cur[i] = data[s]; cur[i + 1] = data[s + 1]; cur[i + 2] = data[s + 2]; }
    }
    let best = 0;
    if (auto) {
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
      for (let i = 0; i < rowBytes; i++) {
        const x = cur[i];
        const a = i >= ch ? cur[i - ch] : 0;
        const b = prev[i];
        const c = i >= ch ? prev[i - ch] : 0;
        const v1 = (x - a) & 255, v2 = (x - b) & 255, v3 = (x - ((a + b) >> 1)) & 255;
        const pp = a + b - c;
        const pa = pp > a ? pp - a : a - pp, pb = pp > b ? pp - b : b - pp, pc = pp > c ? pp - c : c - pp;
        const v4 = (x - (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
        f1[i] = v1; f2[i] = v2; f3[i] = v3; f4[i] = v4;
        s0 += x < 128 ? x : 256 - x; s1 += v1 < 128 ? v1 : 256 - v1; s2 += v2 < 128 ? v2 : 256 - v2;
        s3 += v3 < 128 ? v3 : 256 - v3; s4 += v4 < 128 ? v4 : 256 - v4;
      }
      let m = s0;
      if (s1 < m) { m = s1; best = 1; }
      if (s2 < m) { m = s2; best = 2; }
      if (s3 < m) { m = s3; best = 3; }
      if (s4 < m) { m = s4; best = 4; }
    }
    raw[pos++] = best;
    raw.set(best === 0 ? cur : best === 1 ? f1 : best === 2 ? f2 : best === 3 ? f3 : f4, pos);
    pos += rowBytes;
    const t = prev; prev = cur; cur = t;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = hasAlpha ? 6 : 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    ...Object.entries(opts.text ?? {}).map(([k, v]) => chunk('tEXt', Buffer.from(`${k}\0${v}`, 'latin1'))),
    chunk('IDAT', zlib.deflateSync(raw, { level: opts.level ?? 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
