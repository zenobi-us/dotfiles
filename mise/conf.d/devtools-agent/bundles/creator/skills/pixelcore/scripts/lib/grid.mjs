// @ts-check
// Pixel-art grid estimation: "how many image pixels make one art pixel?"
//
// Method. For an (up-scaled / AI-generated) pixel-art image, colour changes
// happen preferentially on the art-pixel lattice. We build 1-D edge profiles
// (edge energy per column boundary and per row boundary) and measure, for every
// candidate period P, how strongly the edge energy is phase-locked to a lattice
// of period P:
//
//     R(P) = | sum_x  w(x) (e(x) - mean) exp(2 pi i x / P) |  /  sum_x w(x) e(x)
//
// R is ~1 when every edge sits on the lattice (clean nearest-neighbour upscale),
// ~0 for images without a grid. Two variants are computed: "global" (coherent
// over the whole image; very precise period, but collapses if the lattice
// drifts) and "local" (Welch-style average over overlapping windows; robust to
// drift, coarser period resolution). Sub-multiples P/2, P/3 of the true period
// also phase-lock (weaker when edges are blurred), multiples 2P, 3P do not, so
// among near-equal peaks the largest period is preferred.

function edgeValue(d, i, j, thr, cap) {
  const v = Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]) - thr;
  return v <= 0 ? 0 : v > cap ? cap : v;
}

// ex[x]: edge energy on the boundary between columns x-1 and x (ex[0] = 0); ey likewise for rows.
export function edgeProfiles(img, { threshold = 24, cap = 96 } = {}) {
  const { width: W, height: H, data: d } = img;
  const ex = new Float64Array(W), ey = new Float64Array(H);
  for (let y = 0; y < H; y++) {
    let i = y * W * 4 + 4;
    let rowSum = 0;
    for (let x = 1; x < W; x++, i += 4) {
      ex[x] += edgeValue(d, i, i - 4, threshold, cap);
      if (y > 0) rowSum += edgeValue(d, i, i - W * 4, threshold, cap);
    }
    ey[y] = rowSum;
  }
  return { ex, ey };
}

function prepSegment(p, start, len) {
  let mean = 0;
  for (let i = 0; i < len; i++) mean += p[start + i];
  mean /= len;
  const v = new Float64Array(len);
  let denom = 0;
  for (let i = 0; i < len; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / len);
    v[i] = w * (p[start + i] - mean);
    denom += w * p[start + i];
  }
  return { v, denom, start };
}

function segDFT(seg, omega) {
  const cw = Math.cos(omega), sw = Math.sin(omega);
  let c = Math.cos(omega * seg.start), s = Math.sin(omega * seg.start);
  let re = 0, im = 0;
  const v = seg.v;
  for (let i = 0; i < v.length; i++) {
    re += v[i] * c; im += v[i] * s;
    const nc = c * cw - s * sw;
    s = s * cw + c * sw; c = nc;
  }
  return [re, im];
}

function makeSegments(p, segLen) {
  const n = p.length;
  if (!segLen || segLen >= n) return [prepSegment(p, 0, n)];
  const segs = [];
  const hop = Math.floor(segLen / 2);
  for (let s = 0; s + segLen <= n; s += hop) segs.push(prepSegment(p, s, segLen));
  if ((n - segLen) % hop !== 0) segs.push(prepSegment(p, n - segLen, segLen));
  return segs;
}

function scoreAt(segs, freq) {
  const omega = 2 * Math.PI * freq;
  let num = 0, den = 0;
  for (const seg of segs) {
    const [re, im] = segDFT(seg, omega);
    num += Math.hypot(re, im);
    den += seg.denom;
  }
  return den > 0 ? num / den : 0;
}

// Lattice phase of a profile for a given period: edges sit at offset + k * period.
export function phaseAt(profile, period) {
  const seg = prepSegment(profile, 0, profile.length);
  const omega = (2 * Math.PI) / period;
  const [re, im] = segDFT(seg, omega);
  let offset = (Math.atan2(im, re) / omega) % period;
  if (offset < 0) offset += period;
  return { strength: seg.denom > 0 ? Math.hypot(re, im) / seg.denom : 0, offset };
}

function peaksOf(scores, freqs) {
  const out = [];
  for (let i = 1; i < scores.length - 1; i++) {
    if (scores[i] > scores[i - 1] && scores[i] >= scores[i + 1]) {
      const a = scores[i - 1], b = scores[i], c = scores[i + 1];
      const den = a - 2 * b + c;
      const shift = den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
      const f = freqs[i] + shift * (freqs[i + 1] - freqs[i]);
      out.push({ i, freq: f, period: 1 / f, score: b - 0.25 * (a - c) * shift });
    }
  }
  return out;
}

function median(arr) {
  const s = Float64Array.from(arr).sort();
  return s.length ? s[s.length >> 1] : 0;
}

function analyzeAxis(profile, freqs) {
  const n = profile.length;
  const segLen = Math.min(n, Math.max(192, Math.round(n / 3)));
  const gsegs = makeSegments(profile, 0);
  const lsegs = makeSegments(profile, segLen);
  const global = new Float64Array(freqs.length), local = new Float64Array(freqs.length);
  for (let i = 0; i < freqs.length; i++) {
    global[i] = scoreAt(gsegs, freqs[i]);
    local[i] = scoreAt(lsegs, freqs[i]);
  }
  return { global, local, gsegs, lsegs, n, segLen };
}

// Best period near `period` on one axis: prefer the sharp global peak when the lattice is coherent.
function refineAxis(axis, freqs, period, tol = 0.04) {
  const lo = 1 / (period * (1 + tol)), hi = 1 / (period * (1 - tol));
  const inRange = (p) => p.freq >= lo && p.freq <= hi;
  const lp = peaksOf(axis.local, freqs).filter(inRange).sort((a, b) => b.score - a.score)[0];
  const gp = peaksOf(axis.global, freqs).filter(inRange).sort((a, b) => b.score - a.score)[0];
  if (!lp && !gp) {
    const s = scoreAt(axis.lsegs, 1 / period);
    return { period, local: s, global: scoreAt(axis.gsegs, 1 / period), peak: false };
  }
  const localScore = lp ? lp.score : scoreAt(axis.lsegs, 1 / gp.period);
  const useGlobal = gp && gp.score >= 0.6 * localScore;
  const best = useGlobal ? gp : lp ?? gp;
  return {
    period: best.period,
    local: Math.max(localScore, scoreAt(axis.lsegs, 1 / best.period)),
    global: scoreAt(axis.gsegs, 1 / best.period),
    peak: true,
  };
}

// Distances between consecutive strong edges along rows / columns (px), as a histogram.
export function runLengths(img, { threshold = 40, maxRun = 64, stride = 2 } = {}) {
  const { width: W, height: H, data: d } = img;
  const hx = new Float64Array(maxRun + 1), hy = new Float64Array(maxRun + 1);
  for (let y = 0; y < H; y += stride) {
    let last = -1;
    for (let x = 1; x < W; x++) {
      const i = (y * W + x) * 4;
      if (edgeValue(d, i, i - 4, 0, 765) > threshold) {
        if (last >= 0 && x - last <= maxRun && x - last > 1) hx[x - last]++;
        last = x; // adjacent edge px (distance 1) = one blurred edge, not counted as a run
      }
    }
  }
  for (let x = 0; x < W; x += stride) {
    let last = -1;
    for (let y = 1; y < H; y++) {
      const i = (y * W + x) * 4;
      if (edgeValue(d, i, i - W * 4, 0, 765) > threshold) {
        if (last >= 0 && y - last <= maxRun && y - last > 1) hy[y - last]++;
        last = y;
      }
    }
  }
  const norm = (h) => {
    let s = 0;
    for (const v of h) s += v;
    return Array.from(h, (v, len) => ({ len, share: s ? v / s : 0 })).filter((e) => e.share > 0);
  };
  // mode of all runs, and the mean of the runs around it (single-cell runs): a fractional cell estimate
  let mode = 0, mv = 0;
  for (let r = 2; r <= maxRun; r++) if (hx[r] + hy[r] > mv) { mv = hx[r] + hy[r]; mode = r; }
  let cs = 0, cn = 0;
  for (let r = Math.max(2, Math.ceil(mode * 0.6)); r <= Math.floor(mode * 1.45); r++) { cs += r * (hx[r] + hy[r]); cn += hx[r] + hy[r]; }
  return { x: norm(hx), y: norm(hy), mode, cellMean: cn ? cs / cn : 0 };
}

// Local (tile-wise) analysis for irregular lattices, e.g. AI-generated "pixel art" whose cells
// have a typical size but do not sit on one rigid grid. Every tile votes for its most prominent
// period (peak >= 2.2x the local spectral background); votes are clustered on a log-period axis.
export function localGrid(img, opts = {}) {
  const { width: W, height: H } = img;
  const T = Math.min(W, H, Math.max(96, Math.min(256, Math.round(Math.min(W, H) / 6))));
  const minP = Math.max(2, opts.min ?? 2), maxP = Math.min(opts.max ?? 48, T / 12);
  if (maxP <= minP * 1.2) return null;
  const df = 1 / (4 * T);
  const freqs = [];
  for (let f = 1 / maxP; f <= 1 / minP + 1e-12; f += df) freqs.push(f);
  // local-background window (+-25% in frequency) as index ranges
  const lo = new Int32Array(freqs.length), hi = new Int32Array(freqs.length);
  for (let i = 0, a = 0, b = 0; i < freqs.length; i++) {
    while (freqs[a] < freqs[i] * 0.75) a++;
    while (b + 1 < freqs.length && freqs[b + 1] <= freqs[i] * 1.33) b++;
    lo[i] = a; hi[i] = b;
  }
  const votes = [];
  let totalW = 0, tiles = 0;
  const sp = new Float64Array(freqs.length);
  const step = Math.max(1, T >> 1);
  const xsT = [], ysT = [];
  for (let x = 0; x + T <= W; x += step) xsT.push(x);
  if (xsT[xsT.length - 1] !== W - T) xsT.push(W - T);
  for (let y = 0; y + T <= H; y += step) ysT.push(y);
  if (ysT[ysT.length - 1] !== H - T) ysT.push(H - T);
  for (const ty of ysT) for (const tx of xsT) {
    const tile = { width: T, height: T, data: new Uint8Array(T * T * 4) };
    for (let y = 0; y < T; y++) {
      const s = ((ty + y) * W + tx) * 4;
      tile.data.set(img.data.subarray(s, s + T * 4), y * T * 4);
    }
    const { ex, ey } = edgeProfiles(tile, opts);
    tiles++;
    for (const prof of [ex, ey]) {
      let e = 0;
      for (let i = 0; i < prof.length; i++) e += prof[i];
      if (e <= 0) continue;
      const w = Math.sqrt(e);
      totalW += w;
      const seg = prepSegment(prof, 0, prof.length);
      for (let i = 0; i < freqs.length; i++) {
        const [re, im] = segDFT(seg, 2 * Math.PI * freqs[i]);
        sp[i] = Math.hypot(re, im) / seg.denom;
      }
      // most prominent peak; periods are visited large -> small and a smaller one must be clearly better
      // (a true period P also phase-locks at P/2, P/3 ...)
      let best = null;
      for (let i = 1; i < freqs.length - 1; i++) {
        if (!(sp[i] > sp[i - 1] && sp[i] >= sp[i + 1])) continue;
        const bg = median(sp.subarray(lo[i], hi[i] + 1));
        const prom = sp[i] - bg;
        if (sp[i] >= 2.2 * bg && (!best || prom > best.prom / 0.85)) best = { period: 1 / freqs[i], prom, strength: sp[i] };
      }
      if (best) votes.push({ period: best.period, w: w * best.prom, strength: best.strength });
    }
  }
  if (!votes.length || totalW <= 0) return { tile: T, tiles, clusters: [], coverage: 0 };
  // cluster votes on a log-period axis (2% bins, lightly smoothed)
  const BIN = Math.log(1.02);
  const nb = Math.ceil(Math.log(maxP / minP) / BIN) + 1;
  const hist = new Float64Array(nb);
  let voteW = 0;
  for (const v of votes) { hist[Math.min(nb - 1, Math.max(0, Math.round(Math.log(v.period / minP) / BIN)))] += v.w; voteW += v.w; }
  const sm = new Float64Array(nb);
  const K = [1, 2, 3, 4, 3, 2, 1];
  for (let i = 0; i < nb; i++) for (let k = -3; k <= 3; k++) if (i + k >= 0 && i + k < nb) sm[i] += hist[i + k] * K[k + 3];
  const peaks = [];
  for (let i = 0; i < nb; i++) if (sm[i] > 0 && (i === 0 || sm[i] > sm[i - 1]) && (i === nb - 1 || sm[i] >= sm[i + 1])) peaks.push(i);
  peaks.sort((a, b) => sm[b] - sm[a]);
  const SPAN = 0.2; // cluster = votes within +-20% of the mode
  const clusters = [];
  for (const pi of peaks) {
    const mode = minP * Math.exp(pi * BIN);
    if (clusters.some((c) => Math.abs(Math.log(c.mode / mode)) < SPAN)) continue;
    const members = votes.filter((v) => Math.abs(Math.log(v.period / mode)) <= SPAN).sort((a, b) => a.period - b.period);
    let cw = 0, sw = 0;
    for (const m of members) { cw += m.w; sw += m.strength * m.w; }
    const q = (t) => { let acc = 0; for (const m of members) { acc += m.w; if (acc >= t * cw) return m.period; } return members[members.length - 1].period; };
    clusters.push({ mode, scale: q(0.5), lo: q(0.25), hi: q(0.75), support: cw / voteW, strength: sw / cw, native: [Math.round(W / q(0.5)), Math.round(H / q(0.5))] });
    if (clusters.length >= 4) break;
  }
  clusters.sort((a, b) => b.support - a.support);
  while (clusters.length > 1 && clusters[clusters.length - 1].support < 0.03) clusters.pop();
  // chance level: share of a log-uniform vote distribution that falls inside one cluster window
  const chance = Math.min(1, (2 * SPAN) / Math.log(maxP / minP));
  return { tile: T, tiles, votes: votes.length, clusters, chance, maxPeriod: maxP };
}

export function analyzeGrid(img, opts = {}) {
  const { width: W, height: H } = img;
  const minP = Math.max(2, opts.min ?? 2);
  const maxP = Math.min(opts.max ?? 48, Math.floor(Math.min(W, H) / 8));
  if (maxP <= minP) throw new Error(`image too small for grid analysis (${W}x${H})`);
  const top = opts.top ?? 5;
  const { ex, ey } = edgeProfiles(img, opts);
  const nMax = Math.max(W, H);
  const df = 1 / (2 * nMax);
  const freqs = [];
  for (let f = 1 / maxP; f <= 1 / minP + 1e-12; f += df) freqs.push(f);
  const ax = analyzeAxis(ex, freqs), ay = analyzeAxis(ey, freqs);
  const combined = new Float64Array(freqs.length);
  for (let i = 0; i < freqs.length; i++) combined[i] = 0.5 * (ax.local[i] + ay.local[i]);
  const floor = median(combined);

  // peak picking with non-maximum suppression (5% in period)
  const peaks = peaksOf(combined, freqs).sort((a, b) => b.score - a.score);
  const picked = [];
  for (const p of peaks) {
    if (picked.length >= Math.max(top, 8)) break;
    if (picked.some((q) => Math.abs(q.period - p.period) / q.period < 0.05)) continue;
    picked.push(p);
  }
  const candidates = picked.map((p) => {
    const rx = refineAxis(ax, freqs, p.period), ry = refineAxis(ay, freqs, p.period);
    const strength = 0.5 * (rx.local + ry.local);
    // weight axes by their strength when merging the period
    const wx = rx.local + 1e-9, wy = ry.local + 1e-9;
    const scale = (rx.period * wx + ry.period * wy) / (wx + wy);
    return {
      scale, strength, snr: floor > 0 ? strength / floor : 0,
      x: { scale: rx.period, strength: rx.local, coherence: rx.local > 0 ? Math.min(1, rx.global / rx.local) : 0 },
      y: { scale: ry.period, strength: ry.local, coherence: ry.local > 0 ? Math.min(1, ry.global / ry.local) : 0 },
      native: [Math.round(W / rx.period), Math.round(H / ry.period)],
      offset: [phaseAt(ex, rx.period).offset, phaseAt(ey, ry.period).offset],
    };
  }).sort((a, b) => b.strength - a.strength);

  // rigid lattice: strongest; among near-ties (>= 85% of the max) prefer the largest period
  let rigid = null, rigidVerdict = 'none';
  if (candidates.length) {
    const maxS = candidates[0].strength;
    rigid = candidates.filter((c) => c.strength >= 0.85 * maxS).sort((a, b) => b.scale - a.scale)[0];
    const s = rigid.strength, snr = rigid.snr;
    rigidVerdict = s >= 0.45 && snr >= 6 ? 'strong' : s >= 0.2 && snr >= 4 ? 'moderate' : s >= 0.1 && snr >= 3.5 ? 'weak' : 'none';
    if (rigidVerdict !== 'none') {
      for (const c of candidates) {
        if (c === rigid) continue;
        const r = c.scale > rigid.scale ? c.scale / rigid.scale : rigid.scale / c.scale;
        const k = Math.round(r);
        if (k >= 2 && Math.abs(r - k) < 0.04 * k) c.note = c.scale > rigid.scale ? `${k}x best (multiple)` : `best/${k} (harmonic)`;
      }
      rigid.note = 'best';
    }
  }

  const runs = runLengths(img);
  const local = localGrid(img, opts);
  // irregular lattice: dominant local cluster; a cluster at ~2x with comparable support wins (harmonic guard)
  let cluster = null;
  if (local && local.clusters.length) {
    cluster = local.clusters[0];
    for (const c of local.clusters) {
      const r = c.scale / cluster.scale;
      if (r > 1.7 && Math.abs(r - Math.round(r)) < 0.15 && c.support >= 0.6 * cluster.support) cluster = c;
    }
  }
  let best = null;
  if (rigidVerdict !== 'none') {
    best = {
      kind: 'rigid', confidence: rigidVerdict, scale: rigid.scale, scaleX: rigid.x.scale, scaleY: rigid.y.scale,
      range: null, native: rigid.native, strength: rigid.strength, snr: rigid.snr, offset: rigid.offset,
      coherence: [rigid.x.coherence, rigid.y.coherence],
    };
  } else if (cluster && cluster.support >= Math.max(0.3, 2 * local.chance)) {
    best = {
      kind: 'irregular', confidence: cluster.support >= 0.6 ? 'moderate' : 'weak', scale: cluster.scale, scaleX: cluster.scale, scaleY: cluster.scale,
      range: [cluster.lo, cluster.hi], native: cluster.native, nativeRange: [Math.round(W / cluster.hi), Math.round(W / cluster.lo)],
      support: cluster.support, strength: cluster.strength,
    };
  }
  return {
    width: W, height: H, best, verdict: best ? best.confidence : 'none',
    rigid: { verdict: rigidVerdict, noiseFloor: floor, candidates: candidates.slice(0, top) },
    local, runs,
  };
}
