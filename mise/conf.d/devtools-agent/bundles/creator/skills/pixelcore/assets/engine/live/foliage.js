// @ts-check
// live/foliage — things that grow or hang and give way to wind and to whoever walks through them (LiveKits, see
// live/core.js). All three are play-plane dressing drawn through the Batch every frame; none of it is a light.
//
//   createBlades(o)    a patch of up to 48 blades on a ground line: 3-point blades, one spring each, two z passes
//   createStrands(o)   one hanging strand (w: 0) or a curtain of them, with loops and leaves, in two shared arrays
//   createFringe(o)    a ragged mass under an edge: row runs sheared by whole px (sway 0 = rigid: icicles)
//
// Shared options: `seed`, `density` (1 = reference), `z` (pass 0, default just behind the props), `zFront` (pass 1,
// default Z.FRONT), `front` (share of instances drawn in pass 1, in front of the actors), `colors` (a ramp of
// 0xRRGGBB, dark to light; neutral greys by default), `preset`, `plane` (live/core.js: the kit lives in a background
// or fore plane's own layer px, drawn at that plane's depth by createLife). Motion follows the kit rule of live/core.js:
// target = swing * amp * (1 + windGain * wind.at) + a lean with the wind + dist.push, followed by a spring; with
// ctx.v[CLOOP] > 0 everything is closed-form (no springs, no disturbers). Every coordinate handed to the batch is a
// whole pixel (a pixel centre for thin lines); update and draw allocate nothing and never hash. The kits read
// ctx.dist themselves (bodies, impacts and gusts all push) and count a reaction once per contact in stat[1]; they
// define no bump().

import { hash2, valueNoise } from '../core/rng.js';
import { makeStyle, LINE_STRIDE } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';
import { scaleOf, scaleTable } from '../core/scale.js';
import { swing, periodOf, ampOf, instSeed, onPlane, CT, CLOOP, DSTRIDE } from './core.js';

/** @typedef {import('./core.js').LiveKit} LiveKit @typedef {import('./core.js').LiveCtx} LiveCtx */
/** @typedef {{ seed?: number, density?: number, z?: number, zFront?: number, front?: number, colors?: number[], preset?: string,
 *   plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} KitCommon   plane: see live/core.js (x, y are then that plane's layer px) */

const TAU = Math.PI * 2, S = LINE_STRIDE;
const GREYS = [0x2c2c2c, 0x4a4a4a, 0x6c6c6c, 0x909090];
/** tone of a ramp at t in 0..1 @param {number[]} ramp @param {number} t */
const tone = (ramp, t) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(t * (ramp.length - 1))))];
const PLAIN = { occ: 0, emis: 0, emisGI: null, outline: null };   // every sticky field: the last kit may have left a glow set
/** the two pass styles of a kit @param {KitCommon} o */
const passStyles = (o) => [makeStyle({ z: o.z ?? Z.PROP - 0.01, ...PLAIN }), makeStyle({ z: o.zFront ?? Z.FRONT, ...PLAIN })];

/** 1 when a disturber row lies over the bounds grown by pad: the kits ask dist.push per instance only then */
function over(/** @type {import('./core.js').Disturbers} */ dist, /** @type {Float32Array} */ b, /** @type {number} */ pad) {
  const d = dist.data;
  for (let r = 0, q = 0; r < dist.n; r++, q += DSTRIDE) {
    if (d[q] <= b[0] + b[2] + pad && d[q] + d[q + 2] >= b[0] - pad && d[q + 1] <= b[1] + b[3] + pad && d[q + 1] + d[q + 3] >= b[1] - pad) return 1;
  }
  return 0;
}
// In the per-instance loops swing() is written out for the free-running case (T = 0): a double handed to a call that
// the optimiser has not inlined yet is a heap number, and these loops run a hundred times a tick. Same formula as core.

/** @type {Record<string, any>} */
const BLADES = {
  grass: { height: 7, heightVar: 0.35, gap: 3, stiff: 65, damp: 7 },
  reeds: { height: 16, heightVar: 0.3, gap: 6, stiff: 48, damp: 5, head: 3 },
  wheat: { height: 12, heightVar: 0.2, gap: 3, stiff: 55, damp: 6, head: 2 },
  sprouts: { height: 4, heightVar: 0.5, gap: 8, stiff: 70, damp: 9 },
};

/**
 * A patch of blades standing on the line y (their lowest pixel is row y - 1). Each blade is root, knee and tip; the
 * tip follows one spring and dips as it bends. `head` px of the top are a seed head in the lightest tone.
 * `x` (root px) and `off` (tip offset px) are readable state.
 * @param {KitCommon & { x?: number, y?: number, w?: number, count?: number, height?: number, heightVar?: number,
 *   stiff?: number, damp?: number, reach?: number, windGain?: number, gap?: number, head?: number, lean?: number }} [o]
 * @returns {LiveKit & { x: Float32Array, off: Float32Array }}
 */
export function createBlades(o = {}) {
  const UK = scaleOf(o.unit).k, p = { ...scaleTable(BLADES[o.preset ?? 'grass'], ['height', 'gap'], UK, ['head']), ...o };   // preset px follow the frame
  const x = Math.round(p.x ?? 0), y = Math.round(p.y ?? 0), w = p.w ?? 40 * UK, seed = instSeed(x, y, p.seed ?? 0);
  const n = Math.max(1, Math.min(48, Math.round(p.count ?? (w / p.gap) * (p.density ?? 1))));
  const k = p.stiff, c = p.damp, reach = p.reach ?? 9 * UK, wg = p.windGain ?? 1, head = p.head ?? 0, per = head ? 3 : 2;
  const ramp = p.colors ?? GREYS, front = p.front ?? 0.25, ST = passStyles(p);
  const rx = new Float32Array(n), hh = new Float32Array(n), ph = new Float32Array(n), wv = new Float32Array(n);
  const amp = new Float32Array(n), lean = new Float32Array(n), off = new Float32Array(n), vel = new Float32Array(n);
  const buf = new Float32Array(n * per * S), stat = new Float32Array(2);
  let nb = 0, maxH = 1, touched = 0;
  for (let i = 0; i < n; i++) if (hash2(i, 7, seed) >= front) nb++;
  for (let i = 0, b = 0, f = nb; i < n; i++) {                       // back blades first, then the front ones
    const q = hash2(i, 7, seed) >= front ? b++ : f++, h = Math.max(2, Math.round(p.height * (1 - p.heightVar * hash2(i, 2, seed))));
    rx[q] = x + ((i + 0.15 + 0.7 * hash2(i, 1, seed)) * w) / n; hh[q] = h; maxH = Math.max(maxH, h);
    ph[q] = hash2(i, 3, seed) * TAU; wv[q] = TAU / periodOf(h, seed + i); amp[q] = ampOf(h, 1, seed + i) * Math.min(1, h / 8);
    lean[q] = (hash2(i, 4, seed) - 0.5) * h * 0.5 * (p.lean ?? 1);
    const a = hash2(i, 5, seed) * 0.5, o0 = q * per * S;
    for (let r = 0; r < per; r++) { buf[o0 + r * S + 4] = 1; buf[o0 + r * S + 5] = tone(ramp, r === 2 ? 1 : a + r * 0.34); }
  }
  /** write blade i from its offset @param {number} i */
  const put = (i) => {
    const h = hh[i], m = h * 0.85, q = off[i] > m ? m : off[i] < -m ? -m : off[i], o0 = i * per * S;
    const th = Math.max(2, Math.round(Math.sqrt(h * h - q * q))), x0 = Math.floor(rx[i]) + 0.5;
    const x1 = Math.floor(rx[i] + q * 0.3 + lean[i] * 0.4) + 0.5, y1 = y - Math.round(th * 0.55) - 0.5;
    const x2 = Math.floor(rx[i] + q + lean[i]) + 0.5, y2 = y - th + 0.5;
    buf[o0] = x0; buf[o0 + 1] = y - 0.5; buf[o0 + 2] = x1; buf[o0 + 3] = y1;
    buf[o0 + S] = x1; buf[o0 + S + 1] = y1; buf[o0 + S + 2] = x2; buf[o0 + S + 3] = y2;
    if (head) { buf[o0 + 2 * S] = x2; buf[o0 + 2 * S + 1] = y2; buf[o0 + 2 * S + 2] = x2; buf[o0 + 2 * S + 3] = y2 + head - 1; }
  };
  for (let i = 0; i < n; i++) put(i);
  const bounds = new Float32Array([x - reach, y - maxH - 2, w + reach * 2, maxH + 4]);
  return onPlane({
    kind: 'blades', bounds, count: n, reactive: true, stat,
    x: rx, off,
    update(dt, ctx) {
      const v = ctx.v, t = v[CT], T = v[CLOOP], wind = ctx.wind, dist = ctx.dist;
      const any = !(T > 0) && dist.n > 0 && over(dist, bounds, reach) === 1;
      let moved = 0, hit = 0, wa = 0;
      for (let i = 0; i < n; i++) {
        if ((i & 3) === 0) wa = wind.at(rx[i], y) * wg;
        const h = hh[i], was = off[i], a = t * wv[i], p0 = ph[i];
        let tx = (T > 0 ? swing(t, wv[i], p0, T) : 0.8 * Math.sin(a + p0) + 0.2 * Math.sin(0.41 * a + 2.3 * p0)) * amp[i] * (1 + wa) + wa * h * 0.2;
        if (T > 0) off[i] = tx;
        else {
          const push = any ? dist.push(rx[i], y - h * 0.5, reach) : 0;
          if (push !== 0) { hit = 1; tx += push * Math.min(1, h / reach); }
          vel[i] += ((tx - was) * k - vel[i] * c) * dt;
          off[i] = was + vel[i] * dt;
        }
        moved += Math.abs(off[i] - was);
        put(i);
      }
      if (hit && !touched) stat[1]++;
      touched = hit; stat[0] = moved;
    },
    draw(b, ctx, pass) {
      const m = pass ? n - nb : nb;
      if (m) b.style(ST[pass]).lines(buf, m * per, -1, pass ? nb * per : 0);
    },
    reset() { off.fill(0); vel.fill(0); touched = 0; for (let i = 0; i < n; i++) put(i); },
  }, p.plane, x, y);
}

/** @type {Record<string, any>} */
const STRANDS = {
  vine: { leaves: 0.5, loopsPer: 30 }, rope: { gain: 0.7 }, chain: { gain: 0.5, leaves: 1, pip: 1 },
  ribbon: { gain: 1.6, th: 2, lenVar: 0.15 }, root: { gain: 0.35, th: 2, lenVar: 0.55, curl: 2 },
  beads: { gain: 0.8, leaves: 0.6, pip: 2 },
};
const LOOP_NODES = 9;

/**
 * Strands hanging from the line y: `w: 0` is one strand at x, a width is a curtain (about 18 strands per 100 px).
 * Swing falls off as u^1.25 down the strand and the tip lags 0.45 s behind the root; strands within `reach` of a
 * disturber lean away. `loops` strands come back up to a second anchor. `leaves` is the share of nodes that carry
 * a leaf (`pip` 1 or 2: a dot or a 2 px bead instead). `nodes` defaults to 5 (more past 28 px of length).
 * @param {KitCommon & { x?: number, y?: number, w?: number, len?: number, lenVar?: number, nodes?: number,
 *   loops?: number, leaves?: number, reach?: number, gain?: number, windGain?: number, th?: number, pip?: number,
 *   curl?: number }} [o]
 * @returns {LiveKit & { xs: Float32Array, ys: Float32Array }}
 */
export function createStrands(o = {}) {
  const UK = scaleOf(o.unit).k, p = { ...scaleTable(STRANDS[o.preset ?? 'rope'], ['loopsPer'], UK), ...o };
  const x = Math.round(p.x ?? 0), y = Math.round(p.y ?? 0), w = Math.max(0, p.w ?? 0), len = Math.max(4, p.len ?? 32 * UK);
  const seed = instSeed(x, y, p.seed ?? 0), lenVar = p.lenVar ?? 0.3, reach = p.reach ?? 9 * UK, gain = p.gain ?? 1, wg = p.windGain ?? 1;
  const ns = w > 0 ? Math.max(1, Math.round(w * 0.18 * (p.density ?? 1))) : 1;
  const nl = w > 14 ? Math.min(8, Math.round(p.loops ?? (p.loopsPer ? w / p.loopsPer : 0))) : 0, tot = nl + ns;
  const nodes = Math.max(3, Math.round(p.nodes ?? Math.min(12, Math.max(5, len / 7 + 1))));
  const ramp = p.colors ?? GREYS, leaves = p.leaves ?? 0, pip = p.pip ?? 0, th = p.th ?? 1, front = w > 0 ? p.front ?? 0.2 : (p.front ?? 0) >= 0.5 ? 1 : 0;
  const ST = passStyles(p), cA = tone(ramp, 0.7), cB = tone(ramp, 1), total = nl * LOOP_NODES + ns * nodes;
  const xs = new Float32Array(total), ys = new Float32Array(total), bx = new Float32Array(total), kf = new Float32Array(total);
  const lag = new Float32Array(total), leaf = new Int8Array(total);
  const off = new Uint16Array(tot), cnt = new Uint8Array(tot), col = new Int32Array(tot), ax = new Float32Array(tot), ln = new Float32Array(tot);
  const amp = new Float32Array(tot), wv = new Float32Array(tot), ph = new Float32Array(tot), near = new Float32Array(tot), nv = new Float32Array(tot);
  const stat = new Float32Array(2);
  let nBack = nl, at = 0, maxLen = 0, touched = 0;
  for (let k = 0; k < nl; k++, at += LOOP_NODES) {                     // loops: pass 0, before the strands
    const x0 = x + 2 + hash2(k, 21, seed) * Math.max(1, w - 16), lw = Math.min(x + w - x0 - 1, 7 + Math.floor(hash2(k, 22, seed) * 10));
    const d = Math.max(4, len * (0.25 + 0.3 * hash2(k, 23, seed)));
    off[k] = at; cnt[k] = LOOP_NODES; col[k] = tone(ramp, 0.2); ax[k] = x0 + lw / 2; ln[k] = d; maxLen = Math.max(maxLen, d);
    amp[k] = Math.min(2, ampOf(d, gain, seed + k)); wv[k] = TAU / periodOf(d * 1.4, seed + 77 + k); ph[k] = hash2(k, 24, seed) * TAU;
    for (let j = 0; j < LOOP_NODES; j++) {
      const u = j / (LOOP_NODES - 1), b = 4 * u * (1 - u);
      ys[at + j] = Math.round(y + d * Math.pow(b, 0.8)) + 0.5; bx[at + j] = x0 + lw * u; kf[at + j] = b; lag[at + j] = 0.2;
    }
  }
  for (let i = 0; i < ns; i++) if (hash2(i, 9, seed) >= front) nBack++;
  for (let i = 0, b = nl, f = nBack; i < ns; i++, at += nodes) {     // back strands, then the front ones
    const q = hash2(i, 9, seed) >= front ? b++ : f++, l = Math.max(4, Math.round(len * (1 - lenVar * hash2(i, 2, seed))));
    const curl = (hash2(i, 11, seed) - 0.5) * 3 * (p.curl ?? 1);
    off[q] = at; cnt[q] = nodes; col[q] = tone(ramp, 0.1 + 0.3 * hash2(i, 12, seed)); ln[q] = l; maxLen = Math.max(maxLen, l);
    ax[q] = w > 0 ? x + ((i + 0.2 + 0.6 * hash2(i, 1, seed)) * w) / ns : x;
    amp[q] = ampOf(l, gain, seed + i); wv[q] = TAU / periodOf(l, seed + i); ph[q] = hash2(i, 15, seed) * TAU;
    for (let j = 0; j < nodes; j++) {
      const u = j / (nodes - 1);
      ys[at + j] = Math.round(y + u * l) + 0.5; bx[at + j] = ax[q] + Math.sin(u * 3.1) * curl * u; kf[at + j] = Math.pow(u, 1.25);
      lag[at + j] = 0.45 * u; leaf[at + j] = j > 0 && hash2(i * 31 + j, 5, seed) < leaves ? ((j + i) & 1 ? 1 : -1) : 0;
    }
  }
  const TT = new Float64Array(2);                                      // t and T for pose(): no double crosses the call
  /** place every node at TT; writes stat[0] @param {LiveCtx | null} ctx */
  const pose = (ctx) => {
    const t = TT[0], T = TT[1];
    let moved = 0;
    for (let i = 0; i < tot; i++) {
      const wa = ctx ? ctx.wind.at(ax[i], y) * wg : 0, a = amp[i] * (1 + wa), add = near[i] + wa * amp[i] * 0.6;
      const o0 = off[i], m = cnt[i], w0 = wv[i], p0 = ph[i], was = xs[o0 + m - 1];
      if (T > 0) for (let j = 0; j < m; j++) xs[o0 + j] = Math.floor(bx[o0 + j] + kf[o0 + j] * (a * swing(t - lag[o0 + j], w0, p0, T) + add)) + 0.5;
      else for (let j = 0; j < m; j++) {
        const q = (t - lag[o0 + j]) * w0;
        xs[o0 + j] = Math.floor(bx[o0 + j] + kf[o0 + j] * (a * (0.8 * Math.sin(q + p0) + 0.2 * Math.sin(0.41 * q + 2.3 * p0)) + add)) + 0.5;
      }
      moved += Math.abs(xs[o0 + m - 1] - was);
    }
    stat[0] = moved;
  };
  pose(null); stat[0] = 0;
  const bounds = new Float32Array([x - reach - 4, y - 2, w + reach * 2 + 8, maxLen + 6]);
  return onPlane({
    kind: 'strands', bounds, count: tot, reactive: true, stat,
    xs, ys,
    update(dt, ctx) {
      const v = ctx.v, T = v[CLOOP], dist = ctx.dist;
      const any = dist.n > 0 && over(dist, bounds, 0) === 1;
      let hit = 0;
      if (!(T > 0)) for (let i = 0; i < tot; i++) {
        let push = 0;
        if (any) {                                                // the stronger of two heights: long strands are brushed low
          const a = dist.push(ax[i], y + ln[i] * 0.4, reach), b = dist.push(ax[i], y + ln[i] * 0.85, reach);
          push = (Math.abs(a) > Math.abs(b) ? a : b) * 0.8;
          if (push !== 0) hit = 1;
        }
        nv[i] += ((push - near[i]) * 60 - nv[i] * 7) * dt;
        near[i] += nv[i] * dt;
      }
      if (hit && !touched) stat[1]++;
      touched = hit; TT[0] = v[CT]; TT[1] = T; pose(ctx);
    },
    draw(b, ctx, pass) {
      const i0 = pass ? nBack : 0, i1 = pass ? tot : nBack;
      if (i0 === i1) return;
      b.style(ST[pass]);
      for (let i = i0; i < i1; i++) b.polyline(xs, ys, cnt[i], th, col[i], off[i]);
      if (leaves > 0) for (let i = Math.max(i0, nl); i < i1; i++) {
        const o0 = off[i], m = cnt[i];
        for (let j = 1; j < m; j++) {
          const sd = leaf[o0 + j];
          if (!sd) continue;
          const X = Math.floor(xs[o0 + j]), Y = Math.floor(ys[o0 + j]), cc = (i + (j >> 1)) & 1 ? cB : cA;
          if (pip) b.rect(X - (pip >> 1), Y, pip, pip, cc);
          else { b.rect(sd > 0 ? X + 1 : X - 2, Y - 1, 2, 1, cc); b.rect(sd > 0 ? X + 1 : X - 1, Y, 1, 1, cc); }   // a leaf: three px of one tone
        }
        if (!pip) b.rect(Math.floor(xs[o0 + m - 1]), Math.floor(ys[o0 + m - 1]), 1, 2, cA);
      }
    },
    reset() { near.fill(0); nv.fill(0); touched = 0; TT.fill(0); pose(null); stat[0] = 0; },
  }, p.plane, x, y);
}

/** @type {Record<string, any>} */
const FRINGE = {
  moss: { shape: 'beard' }, cloth: { shape: 'scallop', sections: 1, sway: 0.8 },
  icicle: { shape: 'teeth', sway: 0, tooth: 3 }, beads: { shape: 'teeth', tooth: 1, gapW: 2, sway: 1.2 },
};

/**
 * A mass hanging under the line y, w px wide and at most `len` deep: 'beard' (torn lobes with slits), 'teeth'
 * (separate spikes `tooth` px wide) or 'scallop' (a valance in arcs of `scallop` px). Its rows are runs of one
 * tone; `rows` bands of rows shear sideways by whole pixels, more toward the free edge, in sections of about 28 px
 * that sway on their own and lean away from disturbers. `sway: 0` is rigid (and not reactive). `front >= 0.5`
 * draws it in pass 1.
 * @param {KitCommon & { x?: number, y?: number, w?: number, len?: number, sway?: number, rows?: number, reach?: number,
 *   shape?: 'beard'|'teeth'|'scallop', sections?: number, tooth?: number, gapW?: number, scallop?: number, windGain?: number }} [o]
 * @returns {LiveKit & { depth: Uint8Array, shear: Int8Array }}
 */
export function createFringe(o = {}) {
  const UK = scaleOf(o.unit).k, p = { ...FRINGE[o.preset ?? 'moss'], ...o };
  const x = Math.round(p.x ?? 0), y = Math.round(p.y ?? 0), w = Math.max(1, Math.round(p.w ?? 40 * UK)), len = Math.max(1, Math.min(120, Math.round(p.len ?? 10 * UK)));
  const seed = instSeed(x, y, p.seed ?? 0), sway = p.sway ?? 1, den = p.density ?? 1, reach = p.reach ?? 9 * UK, wg = p.windGain ?? 1;
  const ramp = p.colors ?? GREYS, bands = Math.max(1, Math.min(len, Math.round(p.rows ?? len))), secs = Math.max(1, Math.round(p.sections ?? w / (28 * UK)));
  const depth = new Uint8Array(w), shape = p.shape ?? 'beard', pass = (p.front ?? 0) >= 0.5 ? 1 : 0, ST = passStyles(p)[pass];
  if (shape === 'teeth') {
    for (let c = 0, k = 0; c < w; k++) {
      const tw = p.tooth > 1 ? p.tooth - 1 + Math.floor(hash2(k, 1, seed) * 3) : 1, tl = len * (0.35 + 0.65 * hash2(k, 2, seed));
      for (let q = 0; q < tw && c + q < w; q++) depth[c + q] = Math.max(1, Math.round(tl * (1 - Math.abs(q - (tw - 1) / 2) / (tw / 2 + 0.5))));
      c += tw + (p.gapW ?? Math.floor((1 + hash2(k, 3, seed) * 3) / den));
    }
  } else for (let c = 0; c < w; c++) {
    depth[c] = shape === 'scallop' ? Math.round(len * (0.55 + 0.45 * Math.abs(Math.sin((Math.PI * c) / (p.scallop ?? 12 * UK)))))
      : hash2(c >> 1, 4, seed) < 0.1 / den ? 0
        : Math.max(1, Math.round(len * (0.3 + 0.7 * valueNoise(c * 0.09 + 1.7, 2.2, seed)) * (0.55 + 0.45 * hash2(c >> 1, 3, seed))));
  }
  /** @type {number[]} */ const runs = [];                              // x0, x1, row, colour, shear slot
  for (let r = 0; r < len; r++) {
    for (let c = 0, c0 = -1, cur = -1, slot = 0; c <= w; c++) {
      const sl = Math.min(secs - 1, Math.floor((c * secs) / w)) * bands + Math.floor((r * bands) / len);
      const cc = c < w && depth[c] > r
        ? tone(ramp, 0.72 - 0.45 * (r / len) + (hash2(c >> 1, 6, seed) < 0.5 ? 0.12 : -0.12) - (depth[c] === r + 1 && r > 0 ? 0.2 : 0)) : -1;
      if (c0 >= 0 && (cc !== cur || sl !== slot)) { runs.push(c0, c - 1, r, cur, slot); c0 = -1; }
      if (cc >= 0 && c0 < 0) { c0 = c; cur = cc; slot = sl; }
    }
  }
  const nr = runs.length / 5, buf = new Float32Array(Math.max(1, nr) * S), r0 = new Int16Array(nr), r1 = new Int16Array(nr), rs = new Uint16Array(nr);
  for (let i = 0; i < nr; i++) {
    r0[i] = x + runs[i * 5]; r1[i] = x + runs[i * 5 + 1]; rs[i] = runs[i * 5 + 4];
    buf[i * S] = r0[i] + 0.5; buf[i * S + 2] = r1[i] + 0.5; buf[i * S + 1] = buf[i * S + 3] = y + runs[i * 5 + 2] + 0.5;
    buf[i * S + 4] = 1; buf[i * S + 5] = runs[i * 5 + 3];
  }
  const shear = new Int8Array(secs * bands), kf = new Float32Array(bands), stat = new Float32Array(2);
  const amp = new Float32Array(secs), wv = new Float32Array(secs), ph = new Float32Array(secs), cx = new Float32Array(secs);
  const near = new Float32Array(secs), nv = new Float32Array(secs);
  for (let b = 0; b < bands; b++) kf[b] = Math.pow((b + 1) / bands, 1.25);
  for (let s = 0; s < secs; s++) {
    amp[s] = ampOf(len, sway, seed + s); wv[s] = TAU / periodOf(len, seed + s); ph[s] = hash2(s, 8, seed) * TAU; cx[s] = x + ((s + 0.5) * w) / secs;
  }
  const bounds = new Float32Array([x - reach, y - 1, w + reach * 2, len + 2]);
  let touched = 0;
  return onPlane({
    kind: 'fringe', bounds, count: nr, reactive: sway > 0, stat,
    depth, shear,
    update(dt, ctx) {
      if (!(sway > 0)) return;
      const v = ctx.v, t = v[CT], T = v[CLOOP], dist = ctx.dist;
      const any = dist.n > 0 && over(dist, bounds, reach) === 1;
      let hit = 0, moved = 0;
      for (let s = 0; s < secs; s++) {
        const wa = ctx.wind.at(cx[s], y) * wg;
        if (T > 0) near[s] = 0;
        else {
          const push = any ? dist.push(cx[s], y + len * 0.6, reach + w / secs / 2) * 0.5 : 0;
          if (push !== 0) hit = 1;
          nv[s] += ((Math.max(-reach, Math.min(reach, push)) - near[s]) * 60 - nv[s] * 7) * dt;
          near[s] += nv[s] * dt;
        }
        for (let b = 0, q = s * bands; b < bands; b++, q++) {
          const a = (t - 0.3 * kf[b]) * wv[s], p0 = ph[s];
          const sw = T > 0 ? swing(t - 0.3 * kf[b], wv[s], p0, T) : 0.8 * Math.sin(a + p0) + 0.2 * Math.sin(0.41 * a + 2.3 * p0);
          const sh = Math.round(kf[b] * (amp[s] * (sw * (1 + wa) + wa * 0.6) + near[s]));
          moved += Math.abs(sh - shear[q]); shear[q] = sh;
        }
      }
      for (let i = 0; i < nr; i++) { const sh = shear[rs[i]]; buf[i * S] = r0[i] + sh + 0.5; buf[i * S + 2] = r1[i] + sh + 0.5; }
      if (hit && !touched) stat[1]++;
      touched = hit; stat[0] = moved;
    },
    draw(b, ctx, ps) { if (ps === pass && nr) b.style(ST).lines(buf, nr); },
    reset() { near.fill(0); nv.fill(0); shear.fill(0); touched = 0; for (let i = 0; i < nr; i++) { buf[i * S] = r0[i] + 0.5; buf[i * S + 2] = r1[i] + 0.5; } },
  }, p.plane, x, y);
}
