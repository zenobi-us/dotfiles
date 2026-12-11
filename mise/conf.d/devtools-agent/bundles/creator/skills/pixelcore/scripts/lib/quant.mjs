// @ts-check
// Colour quantisation helpers: weighted k-means in Oklab, palette ramps,
// nearest-colour search, ordered dithering, luminance statistics.

import { rgbToOklab, oklabToRgb, toHex, parseColor } from './image.mjs';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Collapse an image into weighted Oklab points via a 6-bit/channel RGB histogram
// (each occupied bin becomes one point at the bin's mean colour).
export function colorPoints(img, { alphaMin = 128 } = {}) {
  const d = img.data;
  const n = img.width * img.height;
  const BINS = 1 << 18;
  const cnt = new Uint32Array(BINS);
  const sr = new Float64Array(BINS), sg = new Float64Array(BINS), sb = new Float64Array(BINS);
  let total = 0;
  for (let i = 0, s = 0; i < n; i++, s += 4) {
    if (d[s + 3] < alphaMin) continue;
    const k = ((d[s] >> 2) << 12) | ((d[s + 1] >> 2) << 6) | (d[s + 2] >> 2);
    cnt[k]++; sr[k] += d[s]; sg[k] += d[s + 1]; sb[k] += d[s + 2];
    total++;
  }
  let m = 0;
  for (let k = 0; k < BINS; k++) if (cnt[k]) m++;
  const lab = new Float64Array(m * 3), w = new Float64Array(m);
  let j = 0;
  for (let k = 0; k < BINS; k++) {
    const c = cnt[k];
    if (!c) continue;
    const [L, A, B] = rgbToOklab(Math.round(sr[k] / c), Math.round(sg[k] / c), Math.round(sb[k] / c));
    lab[j * 3] = L; lab[j * 3 + 1] = A; lab[j * 3 + 2] = B;
    w[j++] = c;
  }
  return { lab, w, n: m, total };
}

// Weighted k-means with k-means++ seeding (deterministic for a given seed).
// Returns { centers: Float64Array(k*3), weight: Float64Array(k) (sum of point weights), k }.
export function kmeans(points, k, { seed = 1, iters = 60 } = {}) {
  const { lab, w, n } = points;
  k = Math.max(1, Math.min(k, n));
  const rnd = mulberry32(seed);
  const centers = new Float64Array(k * 3);
  const dist = new Float64Array(n).fill(Infinity);
  const assign = new Int32Array(n);
  let totalW = 0;
  for (let i = 0; i < n; i++) totalW += w[i];

  const pickWeighted = (weights, sum) => {
    let r = rnd() * sum;
    for (let i = 0; i < n; i++) { r -= weights[i]; if (r <= 0) return i; }
    return n - 1;
  };
  // seeding
  const d2w = new Float64Array(n);
  let idx = pickWeighted(w, totalW);
  for (let c = 0; c < k; c++) {
    centers[c * 3] = lab[idx * 3]; centers[c * 3 + 1] = lab[idx * 3 + 1]; centers[c * 3 + 2] = lab[idx * 3 + 2];
    if (c === k - 1) break;
    let sum = 0;
    const cl = centers[c * 3], ca = centers[c * 3 + 1], cb = centers[c * 3 + 2];
    for (let i = 0; i < n; i++) {
      const dl = lab[i * 3] - cl, da = lab[i * 3 + 1] - ca, db = lab[i * 3 + 2] - cb;
      const dd = dl * dl + da * da + db * db;
      if (dd < dist[i]) dist[i] = dd;
      d2w[i] = dist[i] * w[i];
      sum += d2w[i];
    }
    idx = sum > 0 ? pickWeighted(d2w, sum) : Math.floor(rnd() * n);
  }
  // Lloyd iterations
  const acc = new Float64Array(k * 4);
  const weight = new Float64Array(k);
  for (let it = 0; it < iters; it++) {
    acc.fill(0);
    for (let i = 0; i < n; i++) {
      const pl = lab[i * 3], pa = lab[i * 3 + 1], pb = lab[i * 3 + 2];
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) {
        const dl = pl - centers[c * 3], da = pa - centers[c * 3 + 1], db = pb - centers[c * 3 + 2];
        const dd = dl * dl + da * da + db * db;
        if (dd < bd) { bd = dd; best = c; }
      }
      assign[i] = best; dist[i] = bd;
      const wi = w[i];
      acc[best * 4] += pl * wi; acc[best * 4 + 1] += pa * wi; acc[best * 4 + 2] += pb * wi; acc[best * 4 + 3] += wi;
    }
    let moved = 0;
    for (let c = 0; c < k; c++) {
      const cw = acc[c * 4 + 3];
      weight[c] = cw;
      if (cw <= 0) {
        // empty cluster: re-seed at the point with the largest weighted error
        let far = 0, fd = -1;
        for (let i = 0; i < n; i++) if (dist[i] * w[i] > fd) { fd = dist[i] * w[i]; far = i; }
        centers[c * 3] = lab[far * 3]; centers[c * 3 + 1] = lab[far * 3 + 1]; centers[c * 3 + 2] = lab[far * 3 + 2];
        dist[far] = 0; moved = 1;
        continue;
      }
      const nl = acc[c * 4] / cw, na = acc[c * 4 + 1] / cw, nb = acc[c * 4 + 2] / cw;
      moved = Math.max(moved, Math.abs(nl - centers[c * 3]), Math.abs(na - centers[c * 3 + 1]), Math.abs(nb - centers[c * 3 + 2]));
      centers[c * 3] = nl; centers[c * 3 + 1] = na; centers[c * 3 + 2] = nb;
    }
    if (moved < 1e-5) break;
  }
  return { centers, weight, k, totalW };
}

export function colorEntry(L, a, b, share) {
  const rgb = oklabToRgb(L, a, b);
  const [L2, a2, b2] = rgbToOklab(...rgb); // values of the actual (gamut-clipped, 8-bit) colour
  const C = Math.hypot(a2, b2);
  let h = (Math.atan2(b2, a2) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { hex: toHex(rgb), rgb, share, oklab: [L2, a2, b2], lch: [L2, C, h] };
}

// Accent colours: small but distinct colour groups that share-weighted k-means ignores (glows, HUD reds ...).
// Greedy: repeatedly take the colour farthest (Oklab) from the current palette among colours covering at
// least `minShare` of the image, replace it by the mean of its dE<0.05 neighbourhood, and add it.
function findAccents(pts, centers, count, { minShare = 0.0002, minDist = 0.06 } = {}) {
  const { lab, w, n, total } = pts;
  const pal = centers.map((c) => [...c]);
  const out = [];
  const R = 0.05;
  for (let k = 0; k < count; k++) {
    const cand = [];
    for (let i = 0; i < n; i++) {
      let d = Infinity;
      for (const c of pal) d = Math.min(d, Math.hypot(lab[i * 3] - c[0], lab[i * 3 + 1] - c[1], lab[i * 3 + 2] - c[2]));
      if (d >= minDist) cand.push([i, d]);
    }
    let best = null;
    // evaluate at most the 1500 heaviest candidates as neighbourhood centres (bounds the cost on noisy images)
    const centres = cand.length > 1500 ? cand.slice().sort((p, q) => w[q[0]] - w[p[0]]).slice(0, 1500) : cand;
    for (const [i, d] of centres) {
      let m = 0, sl = 0, sa = 0, sb = 0;
      for (const [j] of cand) {
        if (Math.hypot(lab[i * 3] - lab[j * 3], lab[i * 3 + 1] - lab[j * 3 + 1], lab[i * 3 + 2] - lab[j * 3 + 2]) <= R) {
          m += w[j]; sl += lab[j * 3] * w[j]; sa += lab[j * 3 + 1] * w[j]; sb += lab[j * 3 + 2] * w[j];
        }
      }
      if (m / total < minShare) continue;
      const score = d * Math.sqrt(m / total);
      if (!best || score > best.score) best = { score, c: [sl / m, sa / m, sb / m], share: m / total };
    }
    if (!best) break;
    pal.push(best.c);
    out.push(best);
  }
  return out;
}

// k-means palette of an image: [{ hex, rgb, share, oklab, lch }] sorted by share (descending).
// opts.accents = N reserves N of the n slots for accent colours (see findAccents).
export function extractPalette(img, n = 16, opts = {}) {
  const pts = opts.points ?? colorPoints(img);
  if (!pts.n) return [];
  let accents = Math.max(0, Math.min(n - 1, opts.accents | 0));
  let out, found;
  for (;;) {
    const km = kmeans(pts, n - accents, opts);
    out = [];
    const centers = [];
    for (let c = 0; c < km.k; c++) {
      if (km.weight[c] <= 0) continue;
      centers.push([km.centers[c * 3], km.centers[c * 3 + 1], km.centers[c * 3 + 2]]);
      out.push(colorEntry(km.centers[c * 3], km.centers[c * 3 + 1], km.centers[c * 3 + 2], km.weight[c] / km.totalW));
    }
    found = accents ? findAccents(pts, centers, accents) : [];
    if (found.length === accents) break;
    accents = found.length; // fewer distinct accents exist than requested: give the spare slots back to k-means
  }
  for (const a of found) out.push({ ...colorEntry(a.c[0], a.c[1], a.c[2], a.share), accent: true });
  // merge exact duplicates after 8-bit rounding
  const byHex = new Map();
  for (const c of out) {
    const e = byHex.get(c.hex);
    if (e) e.share += c.share; else byHex.set(c.hex, c);
  }
  return [...byHex.values()].sort((p, q) => q.share - p.share);
}

// Oklab hue angles: red ~29, orange ~55-70, yellow ~110, green ~142, cyan ~195, blue ~264, magenta ~328.
const HUE_NAMES = [
  [15, 'pink'], [45, 'red'], [80, 'orange'], [118, 'yellow'], [135, 'lime'], [165, 'green'], [190, 'teal'],
  [225, 'cyan'], [280, 'blue'], [310, 'purple'], [345, 'magenta'], [360, 'pink'],
];
export function hueName(h) {
  for (const [lim, name] of HUE_NAMES) if (h < lim) return name;
  return 'pink';
}

// Group palette colours into ramps: neutrals (low chroma) first, then hue groups
// (split at hue gaps), each sorted dark -> light. Adds .ramp to every colour.
export function buildRamps(colors, { neutralChroma = 0.025, hueGap = 22, maxSpan = 70 } = {}) {
  const neutral = colors.filter((c) => c.lch[1] < neutralChroma);
  const chroma = colors.filter((c) => c.lch[1] >= neutralChroma).sort((p, q) => p.lch[2] - q.lch[2]);
  const groups = [];
  if (chroma.length) {
    // start after the largest circular hue gap
    let startIdx = 0, maxGap = -1;
    for (let i = 0; i < chroma.length; i++) {
      const prev = chroma[(i - 1 + chroma.length) % chroma.length].lch[2];
      const gap = (chroma[i].lch[2] - prev + 360) % 360 || (chroma.length === 1 ? 360 : 0);
      if (gap > maxGap) { maxGap = gap; startIdx = i; }
    }
    const ordered = [...chroma.slice(startIdx), ...chroma.slice(0, startIdx)];
    let cur = [ordered[0]];
    let spanStart = ordered[0].lch[2];
    for (let i = 1; i < ordered.length; i++) {
      const gap = (ordered[i].lch[2] - ordered[i - 1].lch[2] + 360) % 360;
      const span = (ordered[i].lch[2] - spanStart + 360) % 360;
      if (gap > hueGap || span > maxSpan) { groups.push(cur); cur = []; spanStart = ordered[i].lch[2]; }
      cur.push(ordered[i]);
    }
    groups.push(cur);
  }
  const ramps = [];
  if (neutral.length) ramps.push({ name: 'neutral', hue: null, colors: neutral });
  const used = new Map();
  for (const g of groups) {
    // circular mean hue weighted by share
    let sx = 0, sy = 0;
    for (const c of g) { const r = (c.lch[2] * Math.PI) / 180; sx += Math.cos(r) * (c.share + 1e-6); sy += Math.sin(r) * (c.share + 1e-6); }
    let hue = (Math.atan2(sy, sx) * 180) / Math.PI;
    if (hue < 0) hue += 360;
    let name = hueName(hue);
    const cnt = (used.get(name) || 0) + 1;
    used.set(name, cnt);
    if (cnt > 1) name += cnt;
    ramps.push({ name, hue: Math.round(hue), colors: g });
  }
  for (const r of ramps) {
    r.colors.sort((p, q) => p.lch[0] - q.lch[0]);
    r.share = r.colors.reduce((s, c) => s + c.share, 0);
    for (const c of r.colors) c.ramp = r.name;
  }
  return ramps;
}

// Read a palette from JSON text: refkit palette.json, a plain array of hex strings,
// { colors: [...] } with hex strings or { hex } objects; or plain text with one hex per line.
export function parsePalette(text) {
  let list;
  try {
    const j = JSON.parse(text);
    list = Array.isArray(j) ? j : j.colors ?? j.palette;
  } catch {
    list = text.split(/[\s,;]+/).filter((t) => /^#?[0-9a-fA-F]{6}$/.test(t));
  }
  if (!Array.isArray(list) || !list.length) throw new Error('palette file has no colours');
  return list.map((c) => {
    const [r, g, b] = parseColor(typeof c === 'string' || Array.isArray(c) ? c : c.hex ?? c.rgb);
    return { hex: toHex(r, g, b), rgb: [r, g, b], oklab: rgbToOklab(r, g, b) };
  });
}

export function bayerMatrix(n) {
  let m = [[0]];
  for (let size = 1; size < n; size *= 2) {
    const next = [];
    for (let y = 0; y < size * 2; y++) {
      next.push([]);
      for (let x = 0; x < size * 2; x++) {
        const base = 4 * m[y % size][x % size];
        next[y].push(base + (y < size ? (x < size ? 0 : 2) : x < size ? 3 : 1));
      }
    }
    m = next;
  }
  return m.map((row) => row.map((v) => (v + 0.5) / (n * n)));
}

// Map every pixel to the nearest palette colour (Oklab). dither: 'none' | 'bayer2' | 'bayer4' | 'bayer8'
// (ordered dithering between the two nearest palette colours). Returns { image, counts }.
export function quantizeImage(img, palette, { dither = 'none', strength = 1 } = {}) {
  const k = palette.length;
  const pl = new Float64Array(k * 3);
  palette.forEach((c, i) => { pl[i * 3] = c.oklab[0]; pl[i * 3 + 1] = c.oklab[1]; pl[i * 3 + 2] = c.oklab[2]; });
  const size = dither === 'bayer8' ? 8 : dither === 'bayer4' ? 4 : dither === 'bayer2' ? 2 : 0;
  if (dither !== 'none' && !size) throw new Error(`unknown dither mode "${dither}" (none|bayer2|bayer4|bayer8)`);
  const bayer = size ? bayerMatrix(size) : null;
  const out = { width: img.width, height: img.height, data: new Uint8Array(img.data.length) };
  const counts = new Uint32Array(k);
  const cache = new Map(); // rgb key -> [nearest, second, t]
  const d = img.data;
  for (let y = 0, s = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++, s += 4) {
      const key = (d[s] << 16) | (d[s + 1] << 8) | d[s + 2];
      let e = cache.get(key);
      if (!e) {
        const [L, A, B] = rgbToOklab(d[s], d[s + 1], d[s + 2]);
        let i1 = 0, i2 = 0, d1 = Infinity, d2 = Infinity;
        for (let c = 0; c < k; c++) {
          const dl = L - pl[c * 3], da = A - pl[c * 3 + 1], db = B - pl[c * 3 + 2];
          const dd = dl * dl + da * da + db * db;
          if (dd < d1) { d2 = d1; i2 = i1; d1 = dd; i1 = c; } else if (dd < d2) { d2 = dd; i2 = c; }
        }
        let t = 0;
        if (k > 1 && size) {
          const vl = pl[i2 * 3] - pl[i1 * 3], va = pl[i2 * 3 + 1] - pl[i1 * 3 + 1], vb = pl[i2 * 3 + 2] - pl[i1 * 3 + 2];
          const len2 = vl * vl + va * va + vb * vb;
          if (len2 > 0) t = Math.max(0, Math.min(1, ((L - pl[i1 * 3]) * vl + (A - pl[i1 * 3 + 1]) * va + (B - pl[i1 * 3 + 2]) * vb) / len2));
        }
        e = [i1, i2, t];
        cache.set(key, e);
      }
      const pick = bayer && e[2] * strength > bayer[y % size][x % size] ? e[1] : e[0];
      counts[pick]++;
      const rgb = palette[pick].rgb;
      out.data[s] = rgb[0]; out.data[s + 1] = rgb[1]; out.data[s + 2] = rgb[2]; out.data[s + 3] = d[s + 3];
    }
  }
  return { image: out, counts };
}

// Statistics over Oklab L (0-1) values taken from an [L,a,b,...] Float32Array.
export function lumaStats(lab) {
  const n = lab.length / 3;
  const hist = new Uint32Array(1001);
  let sum = 0, csum = 0, dark = 0, bright = 0;
  for (let i = 0; i < n; i++) {
    const L = lab[i * 3];
    sum += L;
    csum += Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]);
    if (L < 0.2) dark++;
    if (L > 0.8) bright++;
    hist[Math.max(0, Math.min(1000, Math.round(L * 1000)))]++;
  }
  const pct = (p) => {
    const target = (p / 100) * n;
    let acc = 0;
    for (let i = 0; i <= 1000; i++) { acc += hist[i]; if (acc >= target) return i / 1000; }
    return 1;
  };
  const r = { mean: sum / n, p5: pct(5), p25: pct(25), p50: pct(50), p75: pct(75), p95: pct(95) };
  r.contrast = r.p95 - r.p5;
  r.chromaMean = csum / n;
  r.darkShare = dark / n;
  r.brightShare = bright / n;
  return r;
}
