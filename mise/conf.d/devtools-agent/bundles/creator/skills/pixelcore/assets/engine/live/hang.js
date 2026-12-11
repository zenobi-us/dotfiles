// @ts-check
// live/hang — things that hang between or below fixed points and swing (LiveKits, see live/core.js).
//
//   createSpan(o)     a line between two points: closed-form sag + sway + heave, or a verlet rope (`sim: true`);
//                     extra strands, dangling threads, frayed ends and riders (bulbs, flags, beads, drops)
//   createHanger(o)   a bob on a rope, chain or rod: an idle sway plus a pendulum that rings when it is pushed; its
//                     `tip` can be followed, and `light` hangs a lamp (live/lamps.js) in it
//   createNet(o)      a cloth grid pinned by its top, corners or sides: a net of lines or filled cells
//
// Shared options: `seed`, `z`, `front` (>= 0.5 = drawn in pass 1, in front of the actors), `colors` (a ramp of
// 0xRRGGBB, dark to light; neutral greys by default), `windGain`, `preset`, `plane` (live/core.js: a background or
// fore plane's own layer px; a hanger's light then follows the rules of a lamp on a plane). With ctx.v[CLOOP] > 0 every kit is
// closed-form: no rope, pendulum or cloth is stepped, and disturbers are ignored. The kits read ctx.dist themselves
// (they define no bump()) and count a reaction once per contact in stat[1]. Light rules: a rider or a bob glass
// glows through its emissive pixels only (no disc in the air, no cast light of its own: `noGI`); the cast light of
// a hanger is its lamp, whose spill stays anchored at the bob's REST point (rigid). Every coordinate handed to the
// batch is a whole pixel; update and draw allocate nothing and never hash.

import { hash2 } from '../core/rng.js';
import { makeStyle, liveStyle, LINE_STRIDE } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';
import { scaleOf, scaleTable } from '../core/scale.js';
import { makeRope, makeCloth, createPendulum, pendulumStep } from '../phys/verlet.js';
import { swing, periodOf, ampOf, instSeed, onPlane, createPlane, CT, CLOOP, DSTRIDE, D_IMPACT } from './core.js';
import { createLamp } from './lamps.js';

/** @typedef {import('./core.js').LiveKit} LiveKit @typedef {import('./core.js').LiveCtx} LiveCtx */
/** @typedef {{ seed?: number, z?: number, front?: number, colors?: number[], preset?: string, windGain?: number, reach?: number,
 *   plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} HangCommon   plane: see live/core.js (coordinates are then that plane's layer px) */

const TAU = Math.PI * 2, S = LINE_STRIDE;
const GREYS = [0x2c2c2c, 0x4a4a4a, 0x6c6c6c, 0x909090];
/** tone of a ramp at t in 0..1 @param {number[]} ramp @param {number} t */
const tone = (ramp, t) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(t * (ramp.length - 1))))];
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => (v < lo ? lo : v > hi ? hi : v);
const PLAIN = { occ: 0, emis: 0, emisGI: null, outline: null };   // every sticky field: the last kit may have left a glow set
/** the emissive byte of a lit hanger's glass at full level (a lamp body: 90–130) */
const LIT_GLASS = 110;
const ENV = { wind: /** @type {any} */ (null), tilemap: null };   // the verlet env, reused
/** one thin segment between two pixels into a lines() buffer */
function seg(/** @type {Float32Array} */ buf, /** @type {number} */ k, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1) {
  const o = k * S;
  buf[o] = Math.floor(x0) + 0.5; buf[o + 1] = Math.floor(y0) + 0.5; buf[o + 2] = Math.floor(x1) + 0.5; buf[o + 3] = Math.floor(y1) + 0.5;
}

/**
 * Disturbers onto a verlet sim: a body or a gust over `bounds` drags the points near it along (6 / s of its
 * velocity), an impact shoves them away from itself once. Returns 1 when anything was over the bounds.
 * @param {any} sim @param {import('./core.js').Disturbers} dist @param {Float32Array} bounds @param {number} reach @param {number} dt
 */
function shove(sim, dist, bounds, reach, dt) {
  const d = dist.data;
  let hit = 0;
  for (let r = 0, q = 0; r < dist.n; r++, q += DSTRIDE) {
    if (d[q] > bounds[0] + bounds[2] + reach || d[q] + d[q + 2] < bounds[0] - reach || d[q + 1] > bounds[1] + bounds[3] + reach || d[q + 1] + d[q + 3] < bounds[1] - reach) continue;
    const cx = d[q] + d[q + 2] * 0.5, cy = d[q + 1] + d[q + 3] * 0.5, rad = Math.max(d[q + 2], d[q + 3]) * 0.5 + reach, st = d[q + 6];
    hit = 1;
    if (d[q + 7] === D_IMPACT) {
      const ax = bounds[0] + bounds[2] * 0.5 - cx, ay = bounds[1] + bounds[3] * 0.5 - cy, l = Math.hypot(ax, ay) || 1, v = Math.abs(d[q + 5]) * 0.5 * st;
      sim.disturb(cx, cy, rad, (ax / l) * v, (ay / l) * v, dt);
    } else sim.disturb(cx, cy, rad, d[q + 4] * 6 * dt * st, d[q + 5] * 6 * dt * st, dt);
  }
  return hit;
}

/** @type {Record<string, any>} */
const SPANS = {
  cable: { gain: 0.6 }, rope: { dangle: 2, fray: 3 },
  garland: { every: 9, rider: 'flag', riderLen: 4 }, bulbs: { every: 14, rider: 'bulb', riderLen: 2, emissive: 120 },
};
const R_BULB = 0, R_FLAG = 1, R_BEAD = 2, R_DROP = 3, RIDERS = { bulb: R_BULB, flag: R_FLAG, bead: R_BEAD, drop: R_DROP };

/**
 * A line from (x0, y0) to (x1, y1) that sags `sag` px in the middle (default: an eighth of its length). Closed form:
 * 4u(1-u) * (sag + heave) down and 4u(1-u) * sway sideways, plus a spring that leans away from disturbers. With
 * `sim: true` it is a verlet rope (both ends pinned) that takes the wind, breathes and is dragged by whatever passes.
 * `strands` extra lines hang a little lower; `dangle` threads hang from it, `fray` stubs sit near its ends.
 * Riders: `riders: [{ u, kind 'bulb'|'flag'|'bead'|'drop', len, color, emissive, gi }]`, or `every` px one `rider`.
 * An emissive rider glows and blooms but casts no light unless `gi: true`. `ends()` moves the anchors (`end(i, x, y)` one of them), `at(u, out)`
 * reads a point of the line.
 * @param {HangCommon & { x0?: number, y0?: number, x1?: number, y1?: number, sag?: number, th?: number,
 *   strands?: number, dangle?: number, fray?: number, sim?: boolean, gain?: number, every?: number, rider?: string,
 *   riderLen?: number, emissive?: number, windResponse?: number, gravity?: number,
 *   riders?: Array<{ u: number, kind?: string, len?: number, color?: number, emissive?: number, gi?: boolean }> }} [o]
 * @returns {LiveKit & { xs: Float32Array, ys: Float32Array, n: number, sag: number, rope: any,
 *   ends: (x0: number, y0: number, x1: number, y1: number) => void, at: (u: number, out: Float32Array | number[]) => void }}
 */
export function createSpan(o = {}) {
  const UK = scaleOf(o.unit).k, p = { ...scaleTable(SPANS[o.preset ?? 'cable'], ['every'], UK), ...o };   // rider spacing follows the frame
  const E = new Float32Array([p.x0 ?? 0, p.y0 ?? 0, p.x1 ?? 40 * UK, p.y1 ?? p.y0 ?? 0]), span = Math.hypot(E[2] - E[0], E[3] - E[1]) || 1;
  const sag = p.sag ?? span / 8, th = p.th ?? 1, ns = Math.max(1, Math.round(p.strands ?? 1)), reach = p.reach ?? 10 * UK, wg = p.windGain ?? 1;
  const seed = instSeed(E[0], E[1], p.seed ?? 0), ramp = p.colors ?? GREYS, pass = (p.front ?? 0) >= 0.5 ? 1 : 0, z = p.z ?? Z.PROP - 0.01;
  const n = clamp(Math.round(span / 8) + 1, 5, 24), ST = makeStyle({ z, ...PLAIN }), cLine = tone(ramp, 0.25);
  const amp = ampOf(span * 0.5, p.gain ?? 1, seed), wv = TAU / periodOf(span * 0.5, seed), ph = hash2(seed & 0xffff, 3, 5) * TAU;
  const bx = new Float32Array(n), by = new Float32Array(n), xs = new Float32Array(n * ns), ys = new Float32Array(n * ns);
  const sp = new Float32Array(2), stat = new Float32Array(2), bounds = new Float32Array(4);
  const rope = p.sim ? makeRope({ x: E[0], y: E[1] }, { x: E[2], y: E[3] }, n - 1, {
    length: span * (1 + (8 / 3) * (sag / span) * (sag / span)), pinB: true, collide: false, windResponse: p.windResponse ?? 4, gravity: p.gravity ?? 300 * UK, iterations: 30, damping: 0.975 }) : null;
  // riders and threads
  const list = p.riders ?? [];
  if (!p.riders && p.every > 0) for (let k = 1, m = Math.floor(span / p.every); k < m; k++) list.push({ u: k / m, kind: p.rider, len: p.riderLen, emissive: p.emissive, color: tone(ramp, k & 1 ? 1 : 0.6) });
  const nr = list.length, ru = new Float32Array(nr), rk = new Uint8Array(nr), rl = new Uint8Array(nr), rc = new Int32Array(nr);
  /** @type {any[]} */ const rst = [];
  for (let i = 0; i < nr; i++) {
    const r = list[i], e = r.emissive ?? 0;
    ru[i] = clamp(r.u, 0, 1); rk[i] = RIDERS[/** @type {keyof typeof RIDERS} */ (r.kind ?? 'bulb')] ?? R_BULB; rl[i] = r.len ?? 3; rc[i] = r.color ?? tone(ramp, 1);
    rst.push(e > 0 ? makeStyle({ z, ...PLAIN, emis: e, emisGI: r.gi ? null : 0 }) : ST);
  }
  const nd = Math.max(0, Math.round(p.dangle ?? 0)), nt = nd + Math.max(0, Math.round(p.fray ?? 0));
  const tu = new Float32Array(nt), tl = new Float32Array(nt), tb = new Float32Array(Math.max(1, nt) * S);
  for (let i = 0; i < nt; i++) {
    const h = hash2(i, 31, seed), e = hash2(i, 32, seed);
    tu[i] = i < nd ? 0.12 + 0.76 * h : e < 0.5 ? 0.02 + 0.1 * h : 0.98 - 0.1 * h; tl[i] = i < nd ? 3 + Math.floor(e * 5) : 1 + (i & 1);
    tb[i * S + 4] = 1; tb[i * S + 5] = tone(ramp, 0.5);
  }
  let touched = 0, side = 0, L = span;
  /** the point of the base line at u, unrounded @param {number} u @param {Float32Array | number[]} out */
  const at = (u, out) => {
    const f = clamp(u, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(f)), k = f - i;
    out[0] = bx[i] + (bx[i + 1] - bx[i]) * k; out[1] = by[i] + (by[i + 1] - by[i]) * k;
  };
  const AT = new Float32Array(2);
  /** base line (closed form, or the rope when `live`), strands, threads @param {number} t @param {number} T @param {number} wa @param {boolean} live */
  const pose = (t, T, wa, live) => {
    const mid = xs[n >> 1];
    side = amp * (swing(t, wv, ph, T) * (1 + wa) + wa * 0.6) + sp[0];
    const heave = 0.35 * amp * swing(t, wv * 1.7, ph + 1.3, T);
    for (let j = 0; j < n; j++) {
      const u = j / (n - 1), b = 4 * u * (1 - u);
      if (live && rope) { bx[j] = rope.sim.x[rope.first + j]; by[j] = rope.sim.y[rope.first + j]; }
      else { bx[j] = E[0] + (E[2] - E[0]) * u + b * side; by[j] = E[1] + (E[3] - E[1]) * u + b * (sag + heave); }
      for (let s = 0; s < ns; s++) {
        xs[s * n + j] = Math.floor(bx[j] + (s ? b * side * 0.3 * s : 0)) + 0.5;
        ys[s * n + j] = Math.floor(by[j] + b * sag * 0.2 * s) + 0.5;
      }
    }
    for (let i = 0; i < nt; i++) { at(tu[i], AT); seg(tb, i, AT[0], AT[1] + 1, AT[0] - (i < nd ? side * 0.3 : 0), AT[1] + tl[i]); }
    return Math.abs(xs[n >> 1] - mid);
  };
  const fit = () => {
    const m = sag + amp * 2 + 12;
    bounds[0] = Math.min(E[0], E[2]) - reach; bounds[1] = Math.min(E[1], E[3]) - 4; bounds[2] = Math.abs(E[2] - E[0]) + reach * 2; bounds[3] = Math.abs(E[3] - E[1]) + m + 4;
  };
  const settle = () => {
    sp.fill(0); touched = 0; pose(0, 0, 0, false);
    if (rope) for (let j = 0; j < n; j++) { const k = rope.first + j; rope.sim.x[k] = rope.sim.px[k] = bx[j]; rope.sim.y[k] = rope.sim.py[k] = by[j]; }
  };
  fit(); settle();
  return onPlane({
    kind: 'span', bounds, count: ns + nr + nt, reactive: true, stat, xs, ys, n, sag, rope, at,
    ends(x0, y0, x1, y1) {
      E[0] = x0; E[1] = y0; E[2] = x1; E[3] = y1; L = Math.hypot(x1 - x0, y1 - y0) || 1; fit();
      if (rope) { rope.pinStart(x0, y0); rope.pinEnd(x1, y1); }
    },
    /** Move ONE end (0 = the first, 1 = the second): what a mover's tie() calls every tick (a mooring line). */
    end(/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ y) {
      const k = i ? 2 : 0;
      if (E[k] === x && E[k + 1] === y) return;
      E[k] = x; E[k + 1] = y; L = Math.sqrt((E[2] - E[0]) * (E[2] - E[0]) + (E[3] - E[1]) * (E[3] - E[1])) || 1; fit();
      if (rope) { if (i) rope.pinEnd(x, y); else rope.pinStart(x, y); }
    },
    update(dt, ctx) {
      const v = ctx.v, T = v[CLOOP], wa = ctx.wind.at((E[0] + E[2]) * 0.5, (E[1] + E[3]) * 0.5) * wg;
      let hit = 0;
      if (T > 0) sp.fill(0);
      else if (rope) {
        if (ctx.dist.n) hit = shove(rope.sim, ctx.dist, bounds, reach, dt);
        // wind along a pinned line barely shows in 2D: its sway in depth is a breathing sag (the rest length follows it)
        const sg = sag + 0.5 * amp * swing(v[CT], wv * 1.7, ph + 1.3, 0) * (1 + wa);
        rope.setLength(L * (1 + (8 / 3) * (sg / L) * (sg / L)));
        ENV.wind = ctx.wind.sample; rope.step(dt, ENV);
      } else {
        const push = ctx.dist.n ? ctx.dist.push((E[0] + E[2]) * 0.5, (E[1] + E[3]) * 0.5 + sag, reach + span * 0.25) : 0;
        if (push !== 0) hit = 1;
        sp[1] += ((clamp(push, -reach, reach) * 0.6 - sp[0]) * 60 - sp[1] * 6) * dt;
        sp[0] += sp[1] * dt;
      }
      if (hit && !touched) stat[1]++;
      touched = hit; stat[0] = pose(v[CT], T, wa, !(T > 0));
    },
    draw(b, ctx, ps) {
      if (ps !== pass) return;
      b.style(ST);
      for (let s = 0; s < ns; s++) b.polyline(xs, ys, n, th, cLine, s * n);
      if (nt) b.lines(tb, nt);
      for (let i = 0; i < nr; i++) {
        at(ru[i], AT);
        const X = Math.floor(AT[0]), Y = Math.floor(AT[1]), L = rl[i], c = rc[i], k = rk[i];
        b.style(rst[i]);
        if (k === R_FLAG) b.tri(X - 2, Y + 1, X + 3, Y + 1, X + Math.round(side * 0.25), Y + 2 + L, c);
        else if (k === R_BEAD) b.rect(X - 1, Y, 2, 2, c);
        else if (k === R_DROP) { b.rect(X, Y + 1, 1, L, cLine); b.rect(X, Y + L, 1, 1, c); }
        else { b.rect(X, Y + 1, 1, L, cLine); b.rect(X - 1, Y + L, 2, 3, c); }
      }
    },
    reset: settle,
  }, p.plane, E);
}

// bob shapes: rows of [x, y, w, h (fractions of the bob box), tone 0..1, 1 = glass (glows when lit)]
/** @type {Record<string, number[][]>} */
const BOBS = {
  lantern: [[0.17, 0, 0.66, 0.15, 0.1, 0], [0, 0.13, 1, 0.74, 0.3, 0], [0.17, 0.25, 0.66, 0.5, 1, 1], [0.17, 0.87, 0.66, 0.13, 0.1, 0]],
  sign: [[0, 0.1, 1, 0.9, 0.6, 0], [0, 0.1, 1, 0.12, 0.25, 0], [0, 0.88, 1, 0.12, 0.25, 0]],
  crate: [[0, 0, 1, 1, 0.55, 0], [0, 0, 1, 0.13, 0.25, 0], [0, 0.45, 1, 0.13, 0.3, 0], [0, 0.87, 1, 0.13, 0.2, 0]],
  bell: [[0.3, 0, 0.4, 0.2, 0.4, 0], [0.15, 0.2, 0.7, 0.5, 0.65, 0], [0, 0.7, 1, 0.2, 0.75, 0], [0.4, 0.9, 0.2, 0.1, 0.15, 0]],
  hook: [[0.33, 0, 0.34, 0.8, 0.3, 0], [0, 0.8, 1, 0.2, 0.3, 0], [0, 0.5, 0.34, 0.3, 0.3, 0]],
};
/** @type {Record<string, any>} */
const HANGERS = {
  lantern: { chain: 'chain', bob: { w: 6, h: 8 } }, sign: { chain: 'chain', bob: { w: 16, h: 9 } },
  crate: { chain: 'rope', bob: { w: 9, h: 8 } }, bell: { chain: 'rod', bob: { w: 7, h: 7 } }, hook: { chain: 'chain', bob: { w: 3, h: 5 } },
};

/**
 * A bob hanging `len` px below (x, y). It sways idly (`amp` px at the tip every `period` s, more in wind) and
 * carries a pendulum that rings every `ring` s and loses `decay` of its speed per second: `push(vx)` kicks it, and
 * with `bump` (default true) so does a body or an impact that meets the bob. A second spring tilts the bob behind
 * the swing. `tip` = [x, y, vx, vy] of the chain's end (the bob's top centre); `glow` = the bob's centre.
 * `bob.draw(b, x, y, angle)` replaces the preset shape (style set, whole px). `light` = LampOpts (live/lamps.js):
 * the lamp follows `glow`, its spill stays at the bob's rest point (x, y + len + half the bob; move it with
 * light.spill.dx / dy); the kit then has lights(), areas, lit and `lamp`, and forwards attach / sync / tick to it.
 * `emissive` (0..255, default 110 with a light) is the glow of the glass pixels at full level: a lamp body belongs at
 * 90–130, where its own tones still show; near 200 a small glass blooms into a flat white disc.
 * @param {HangCommon & { x?: number, y?: number, len?: number, period?: number, amp?: number, ring?: number,
 *   decay?: number, chain?: 'rope'|'chain'|'rod', th?: number, bump?: boolean, emissive?: number,
 *   bob?: { w?: number, h?: number, shape?: string, draw?: (b: any, x: number, y: number, angle: number) => void },
 *   light?: Partial<import('./lamps.js').LampOpts> }} [o]
 * @returns {LiveKit & { tip: Float32Array, glow: Float32Array, angle: number, lamp: any, lit: boolean,
 *   push: (vx: number) => void, moveTo: (x: number, y: number) => void }}
 */
export function createHanger(o = {}) {
  const UK = scaleOf(o.unit).k, pre = HANGERS[o.preset ?? ''] ?? {}, p = { ...pre, ...o }, bob = { ...(pre.bob ? scaleTable(pre.bob, [], UK, ['w', 'h']) : null), ...o.bob };
  const A = new Float32Array([p.x ?? 0, p.y ?? 0]), len = Math.max(2, p.len ?? 24 * UK), seed = instSeed(A[0], A[1], p.seed ?? 0);
  const bw = bob.w ?? Math.max(1, Math.round(5 * UK)), bh = bob.h ?? Math.max(1, Math.round(5 * UK)), wg = p.windGain ?? 1, chain = p.chain ?? 'rope', th = p.th ?? 1, bumpOn = p.bump !== false;
  const amp = p.amp ?? ampOf(len, 1, seed), wv = TAU / (p.period ?? periodOf(len, seed)), ph = hash2(seed & 0xffff, 7, 9) * TAU;
  const ring = p.ring ?? clamp(0.26 * Math.sqrt(len / UK), 0.8, 2.2), grav = len * (TAU / ring) * (TAU / ring), decay = p.decay ?? 1.2;
  const ramp = p.colors ?? GREYS, pass = (p.front ?? 0) >= 0.5 ? 1 : 0, z = p.z ?? Z.PROP - 0.02, ST = makeStyle({ z, ...PLAIN });
  const P = createPendulum(), sp = new Float32Array(2), tip = new Float32Array(4), glow = new Float32Array(2), stat = new Float32Array(2);
  P.len = len;
  // chain: K pieces along the line (rod 1, rope 2 with a bend, chain one per 3 px in two tones)
  const K = chain === 'rod' ? 1 : chain === 'rope' ? 2 : Math.max(2, Math.ceil(len / 3)), cb = new Float32Array(K * S);
  for (let i = 0; i < K; i++) { cb[i * S + 4] = th; cb[i * S + 5] = tone(ramp, chain === 'chain' && i & 1 ? 0.55 : 0.2); }
  // bob rows in px
  const rows = BOBS[bob.shape ?? o.preset ?? ''] ?? [[0, 0, 1, 1, 0.5, 0]], nb = rows.length;
  const rx = new Int16Array(nb), ry = new Int16Array(nb), rw = new Int16Array(nb), rh = new Int16Array(nb), rc = new Int32Array(nb), rg = new Uint8Array(nb);
  for (let i = 0; i < nb; i++) {
    const r = rows[i];
    rx[i] = Math.round(r[0] * bw) - (bw >> 1); ry[i] = Math.round(r[1] * bh); rw[i] = Math.max(1, Math.round(r[2] * bw)); rh[i] = Math.max(1, Math.round(r[3] * bh));
    rc[i] = tone(ramp, r[4]); rg[i] = r[5];
  }
  const plane = p.plane ? createPlane(p.plane) : null;
  const lamp = p.light ? createLamp({ preset: 'hanging', ...p.light, plane: plane ?? undefined, x: p.light.x ?? A[0], y: p.light.y ?? A[1] + len + bh * 0.5, follow: glow }) : null;
  const E = p.emissive ?? (lamp ? LIT_GLASS : 0), GL = liveStyle({ z, ...PLAIN, emisGI: 0 });
  const R = len + bh, bounds = new Float32Array(4);
  let touched = 0, ang = 0;
  const place = (/** @type {number} */ dt) => {
    const a2 = ang + sp[0], tx = A[0] + len * Math.sin(ang), ty = A[1] + len * Math.cos(ang), bend = chain === 'rope' ? -sp[0] * len * 0.3 : 0;
    if (dt > 0) { tip[2] = (tx - tip[0]) / dt; tip[3] = (ty - tip[1]) / dt; } else tip[2] = tip[3] = 0;
    stat[0] = Math.abs(tx - tip[0]) + Math.abs(ty - tip[1]);
    tip[0] = tx; tip[1] = ty; glow[0] = tx + Math.sin(a2) * bh * 0.5; glow[1] = ty + Math.cos(a2) * bh * 0.5;
    for (let i = 0; i < K; i++) {
      const f0 = i / K, f1 = (i + 1) / K;
      seg(cb, i, A[0] + (tx - A[0]) * f0 + bend * 4 * f0 * (1 - f0), A[1] + (ty - A[1]) * f0, A[0] + (tx - A[0]) * f1 + bend * 4 * f1 * (1 - f1), A[1] + (ty - A[1]) * f1);
    }
  };
  const fit = () => {
    bounds[0] = A[0] - R * 0.8 - bw; bounds[1] = A[1]; bounds[2] = (R * 0.8 + bw) * 2; bounds[3] = R + 2;
    if (lamp) {                                                   // the light and its spill belong to the kit
      const l = lamp.bounds, x1 = Math.max(bounds[0] + bounds[2], l[0] + l[2] + R), y1 = Math.max(bounds[1] + bounds[3], l[1] + l[3] + R);
      bounds[0] = Math.min(bounds[0], l[0] - R); bounds[1] = Math.min(bounds[1], l[1] - R); bounds[2] = x1 - bounds[0]; bounds[3] = y1 - bounds[1];
    }
  };
  place(0); stat[0] = 0; fit();
  const kit = {
    kind: 'hanger', bounds, count: 1, reactive: true, stat, tip, glow, lamp,
    areas: lamp ? lamp.areas : undefined, important: !!(p.light && p.light.important),
    /** with a light the manager keeps its state stepping when the hanger is culled (tick: the lamp alone) */
    always: !!lamp,
    /** the chain's angle from straight down, radians (+ toward +x) */
    get angle() { return ang; },
    get lit() { return lamp ? lamp.lit : false; },
    /** Kick the bob sideways at vx px/s: it rings and decays. @param {number} vx */
    push(vx) { P.omega += vx / len; sp[1] += vx * 0.03; stat[1]++; },
    /** Move the pivot (a lamp's spill stays where it was built). @param {number} x @param {number} y */
    moveTo(x, y) { A[0] = x; A[1] = y; fit(); },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const v = ctx.v, T = v[CLOOP], wa = ctx.wind.at(A[0], A[1] + len) * wg;
      const idle = (amp / len) * (swing(v[CT], wv, ph, T) * (1 + wa) + wa * 0.6);
      if (T > 0) { ang = idle; sp[0] = sp[1] = 0; }
      else {
        let hit = 0, tang = 0;
        const d = ctx.dist.data, bx0 = tip[0] - bw * 0.5 - 2, by0 = tip[1];
        if (bumpOn) for (let r = 0, q = 0; r < ctx.dist.n; r++, q += DSTRIDE) {
          if (d[q] > bx0 + bw + 4 || d[q] + d[q + 2] < bx0 || d[q + 1] > by0 + bh || d[q + 1] + d[q + 3] < by0) continue;
          hit = 1;
          if (d[q + 7] === D_IMPACT) { if (!touched) P.omega += ((tip[0] < d[q] + d[q + 2] * 0.5 ? -1 : 1) * Math.abs(d[q + 5]) * 0.5 * d[q + 6]) / len; continue; }
          const rel = clamp(d[q + 4] * d[q + 6] - tip[2], -240, 240);
          if (!touched) P.omega += (rel * 0.8) / len; else tang += rel * 4;
        }
        if (hit && !touched) stat[1]++;
        touched = hit;
        pendulumStep(P, dt, grav, tang, decay);
        P.theta = clamp(P.theta, -1.2, 1.2);
        sp[1] += ((-P.omega * 0.12 - sp[0]) * 70 - sp[1] * 6) * dt;
        sp[0] += sp[1] * dt;
        ang = idle + P.theta;
      }
      place(dt);
      if (lamp) { share(); const lw = lamp.stat[1]; lamp.update(dt, ctx); stat[1] += Math.max(0, lamp.stat[1] - lw); }
    },
    /** @param {any} b @param {LiveCtx} ctx @param {0|1} ps */
    draw(b, ctx, ps) {
      if (lamp && lamp.draw) lamp.draw(b, ctx, ps);
      if (ps !== pass) return;
      b.style(ST).lines(cb, K);
      const a2 = ang + sp[0], sn = Math.sin(a2), X = Math.floor(tip[0]), Y = Math.floor(tip[1]);
      if (bob.draw) { bob.draw(b, X, Y, a2); return; }
      const e = lamp ? Math.round(E * lamp.level * lamp.flick) : E;
      for (let i = 0; i < nb; i++) {
        if (rg[i] && e > 0) { GL.emis = e; b.style(GL); }
        b.rect(X + rx[i] + Math.round(sn * (ry[i] + rh[i] * 0.5)), Y + ry[i], rw[i], rh[i], rc[i]);
        if (rg[i] && e > 0) b.style(ST);
      }
    },
    reset() { P.theta = 0; P.omega = 0; sp.fill(0); touched = 0; ang = 0; place(0); stat[0] = 0; if (lamp && lamp.reset) lamp.reset(); },
  };
  /** the lamp lives on the hanger's plane, however the hanger got it (its option, life.add(kit, { plane }), a carrier) */
  const share = () => { const k = /** @type {any} */ (kit), l = /** @type {any} */ (lamp); if ((k.plane || null) !== (l.plane || null)) l.plane = k.plane || null; };
  if (lamp) {
    const k = /** @type {any} */ (kit);
    k.lights = (/** @type {any} */ r, /** @type {LiveCtx} */ ctx) => { share(); return lamp.lights(r, ctx); };
    k.sync = (/** @type {any} */ r, /** @type {LiveCtx} */ ctx) => lamp.sync(r, ctx);
    k.attach = (/** @type {LiveCtx} */ ctx) => { share(); lamp.attach(ctx); };   // the lamp hears its events from life.add() on
    k.tick = (/** @type {number} */ dt, /** @type {LiveCtx} */ ctx) => { share(); const lw = lamp.stat[1]; lamp.update(dt, ctx); stat[1] += Math.max(0, lamp.stat[1] - lw); };
    Object.defineProperty(k, 'casts', { get: () => { share(); return lamp.casts; }, enumerable: true });
  }
  return /** @type {any} */ (onPlane(kit, plane, A));
}

/** @type {Record<string, any>} */
const NETS = {
  net: { pin: 'top', fill: false }, banner: { pin: 'top', fill: true, stripes: 3 },
  sail: { pin: 'corners', fill: true, windResponse: 6 }, awning: { pin: 'sides', fill: true, slack: 0.1, gravity: 300 },
};

/**
 * A cloth of cols x rows points over about w x h px with its top-left at (x, y), pinned by its 'top' row, its two
 * top 'corners', both 'sides' or all 'four' corners (with `slack` so it can sag). makeCloth with the scene's wind
 * (`windResponse`), dragged by bodies and gusts and shoved by impacts. `fill: false` draws the grid as lines (a
 * net), `fill: true` its cells as quads in `stripes` column bands of two tones. `pins` lists the pinned point
 * indices (into `cloth.sim.x / y`); `moveTo(x, y)` carries the pins to a new top-left. `windGain` and `gain` scale
 * the wind the simulated cloth takes (windResponse x windGain x gain; windGain 0 = calm) and the sway of a loop.
 * @param {HangCommon & { x?: number, y?: number, w?: number, h?: number, cols?: number, rows?: number,
 *   pin?: 'top'|'corners'|'sides'|'four', windResponse?: number, fill?: boolean, stripes?: number, slack?: number,
 *   gain?: number, gravity?: number }} [o]
 * @returns {LiveKit & { cloth: any, pins: Uint16Array, cols: number, rows: number, moveTo: (x: number, y: number) => void }}
 */
export function createNet(o = {}) {
  const p = { ...NETS[o.preset ?? 'net'], ...o };
  const O = new Float32Array([p.x ?? 0, p.y ?? 0]), w = p.w ?? 40 * scaleOf(o.unit).k, h = p.h ?? 30 * scaleOf(o.unit).k, pin = p.pin ?? 'top', seed = instSeed(O[0], O[1], p.seed ?? 0);
  const cols = clamp(Math.round(p.cols ?? w / 6 + 1), 2, 24), sp0 = w / (cols - 1), rows = clamp(Math.round(p.rows ?? h / sp0 + 1), 2, 24);
  const slack = p.slack ?? (pin === 'sides' || pin === 'four' ? 0.06 : 0), reach = p.reach ?? 8 * scaleOf(o.unit).k, wg = p.windGain ?? 1, N = cols * rows;
  const cloth = makeCloth(cols, rows, { x: O[0], y: O[1], spacing: sp0 * (1 + slack), pinTop: pin === 'top', pinCorners: pin === 'corners', windResponse: (p.windResponse ?? 4) * wg * (p.gain ?? 1), gravity: p.gravity });
  const sim = cloth.sim, first = cloth.first, wt = new Float32Array(N), ramp = p.colors ?? GREYS;
  /** @type {number[]} */ const pl = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const u = c / (cols - 1), q = r / (rows - 1), side = c === 0 || c === cols - 1, i = r * cols + c;
    const pinned = pin === 'top' ? r === 0 : pin === 'corners' ? r === 0 && side : pin === 'sides' ? side : side && (r === 0 || r === rows - 1);
    wt[i] = pinned ? 0 : pin === 'top' ? q : pin === 'corners' ? Math.max(q, 0.3 * 4 * u * (1 - u)) : pin === 'sides' ? 4 * u * (1 - u) : Math.max(4 * u * (1 - u), 4 * q * (1 - q));
    if (pinned) pl.push(i);
  }
  const pins = new Uint16Array(pl), fill = !!p.fill, pass = (p.front ?? 0) >= 0.5 ? 1 : 0, ST = makeStyle({ z: p.z ?? Z.PROP - 0.02, ...PLAIN });
  const amp = ampOf(h, p.gain ?? 1, seed) * 1.5, wv = TAU / periodOf(h, seed), ph = hash2(seed & 0xffff, 4, 6) * TAU, stripes = Math.max(1, p.stripes ?? 1);
  const cA = tone(ramp, 0.75), cB = tone(ramp, 0.4), nl = fill ? 0 : (cols - 1) * rows + cols * (rows - 1), lb = new Float32Array(Math.max(1, nl) * S);
  for (let i = 0; i < nl; i++) { lb[i * S + 4] = 1; lb[i * S + 5] = cB; }
  const stat = new Float32Array(2), bounds = new Float32Array(4);
  let touched = 0;
  /** rest place of point i (pins sit there for good) */
  const restX = (/** @type {number} */ i) => O[0] + (i % cols) * sp0, restY = (/** @type {number} */ i) => O[1] + Math.floor(i / cols) * sp0;
  const fit = () => { bounds[0] = O[0] - reach - 6; bounds[1] = O[1] - 4; bounds[2] = w + (reach + 6) * 2; bounds[3] = (rows - 1) * sp0 * (1 + slack) + 12; };
  const settle = () => {
    for (let i = 0; i < N; i++) { sim.x[first + i] = sim.px[first + i] = restX(i); sim.y[first + i] = sim.py[first + i] = restY(i); }
    for (let k = 0; k < pins.length; k++) sim.pin(first + pins[k], restX(pins[k]), restY(pins[k]));
    touched = 0; fit();
  };
  /** the grid as line records */
  const mesh = () => {
    const X = sim.x, Y = sim.y;
    let k = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = first + r * cols + c;
      if (c + 1 < cols) seg(lb, k++, X[i], Y[i], X[i + 1], Y[i + 1]);
      if (r + 1 < rows) seg(lb, k++, X[i], Y[i], X[i + cols], Y[i + cols]);
    }
  };
  settle(); mesh();
  return onPlane({
    kind: 'net', bounds, count: N, reactive: true, stat, cloth, pins, cols, rows,
    moveTo(x, y) { O[0] = x; O[1] = y; fit(); for (let k = 0; k < pins.length; k++) sim.pin(first + pins[k], restX(pins[k]), restY(pins[k])); },
    update(dt, ctx) {
      const v = ctx.v, T = v[CLOOP], X = sim.x, Y = sim.y;
      let hit = 0, moved = 0;
      if (T > 0) {
        const wa = ctx.wind.at(O[0] + w * 0.5, O[1]) * wg, t = v[CT];
        for (let i = 0; i < N; i++) {
          const k = wt[i], c = i % cols, lag = 0.5 * k + c * 0.07;
          const nx = restX(i) + k * amp * (swing(t - lag, wv, ph, T) * (1 + wa) + wa * 0.6);
          const ny = restY(i) + k * amp * 0.35 * swing(t - lag, wv, ph + 1.7, T);
          if (i >= N - cols) moved += Math.abs(nx - X[first + i]) + Math.abs(ny - Y[first + i]);   // the bottom row, as the sim
          X[first + i] = nx; Y[first + i] = ny;
        }
      } else {
        if (ctx.dist.n) hit = shove(sim, ctx.dist, bounds, reach, dt);
        ENV.wind = ctx.wind.sample; cloth.step(dt, ENV);
        for (let i = first + N - cols; i < first + N; i++) moved += Math.abs(X[i] - sim.px[i]) + Math.abs(Y[i] - sim.py[i]);
      }
      if (!fill) mesh();
      if (hit && !touched) stat[1]++;
      touched = hit; stat[0] = moved;
    },
    draw(b, ctx, ps) {
      if (ps !== pass) return;
      b.style(ST);
      if (!fill) { b.lines(lb, nl); return; }
      const X = sim.x, Y = sim.y;
      for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) {
        const i = first + r * cols + c, j = i + cols;
        b.quad(Math.round(X[i]), Math.round(Y[i]), Math.round(X[i + 1]), Math.round(Y[i + 1]), Math.round(X[j + 1]), Math.round(Y[j + 1]),
          Math.round(X[j]), Math.round(Y[j]), Math.floor((c * stripes) / (cols - 1)) & 1 ? cB : cA);
      }
    },
    reset() { settle(); if (!fill) mesh(); },
  }, p.plane, O);
}
