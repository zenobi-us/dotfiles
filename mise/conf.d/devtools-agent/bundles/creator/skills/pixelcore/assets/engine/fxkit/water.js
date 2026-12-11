// @ts-check
// fxkit/water — a water surface on the PLAY plane: a row of neighbour-coupled springs that ripples under bodies,
// impacts and particle hits, drawn as a body band with crest pixels and (optionally) the frame's reflection.
//
//   const sea = life.add(createWaterSurface({ x: 0, y: 320, w: 960, colors: SEA, mirror: true }));
//   sea.splash(x, vDown)                       // a thing hits the water at x, moving down at vDown px/s
//   sea.heightAt(x)                            // world y of the surface at x (floats, boats, a wading actor's line)
//   floatOn(sea, boat.x, OUT)                  // OUT = [surface y, slope dy/dx, surface speed px/s]; false off the water
//   floatSpan(sea, x0, x1, OUT)                // the same under a hull x0 .. x1 wide (mean line, tilt end to end)
//   sea.press(x0, x1, vDown, dt)               // a hull lying on it heaves: the water under it goes down, at its ends up
//   sea.wake(x0, x1, vx, dt)                   // a hull moving along it: a bow wave ahead, a trough behind
// A boat that is walked on, rocks and reports all this by itself: live/rides.js createFloater + createDeck.
//
// Model: per column (4 px by default) a height h (+ = up, px) and a speed v. Each tick
//   v += (spread^2 * (h[i-1] + h[i+1] - 2 h[i]) - tension * h - damping * v) * dt;   h += v * dt
// with reflecting ends, so a splash travels both ways and dies out. Every push is ZERO-SUM (the hit column goes down,
// its neighbours up), so the water never gains or loses level. On top of the springs rides a small closed-form swell
// (two sines, a little stronger with the wind). ctx.v[CLOOP] > 0 (a seamless loop): the swell alone, periods snapped.
// Ripples come from: ctx.dist bodies and impacts that touch the line (falling in, wading), rows of ctx.particles.hits
// near the line (rain, drips, sparks: types defined with report: true), and splash().
//
// Drawing (integers to the batch, columns of equal height merged into runs: one rect at rest):
//   draw    the body from the surface down to y + depth and the crest row, pass 1 (in front of what stands in it;
//           front: false = pass 0). Bake the water below y + depth; with depth >= the pool's depth nothing is baked.
//   drawFx  mirror: fx.mirror per run, its waterline shifted by the run's height: the reflection ripples with the
//           springs. It reads the frame: keep the surface on the play plane (parallax 1); far water is baked.
// Colours: `colors` = by role, light to dark, from the caller's palette: [crest, body, reflection tint].
// A column never draws below the band: its top is held to y + depth - 1, and the default depth covers the deepest
// dip (amp + the swell in full wind). drawFx sets a full fx style and leaves it reset.

import { makeStyle } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';
import { scaleOf } from '../core/scale.js';
import { snapPeriod } from '../core/period.js';
import { instSeed, CT, CLOOP, DSTRIDE, D_GUST } from '../live/core.js';
import { splashType } from './emitters.js';

/** @typedef {import('../live/core.js').LiveKit} LiveKit @typedef {import('../live/core.js').LiveCtx} LiveCtx */

const GREYS = [0xe0e0e0, 0x8c8c8c, 0x606060];
const TAU = Math.PI * 2;
/** px per second of a body's fall that one column takes per second of contact; share of |vx| a wader's bow wave takes */
const K_FALL = 0.3, K_WADE = 0.5;
/** px/s a particle hit pushes per px/s of its speed, and its cap */
const K_HIT = 0.12, HIT_MAX = 60;

/**
 * @param {{ x: number, y: number, w: number, cols?: number, tension?: number, damping?: number, spread?: number,
 *   amp?: number, swell?: number, depth?: number, colors?: number[], front?: boolean, z?: number, seed?: number,
 *   gain?: number, splash?: boolean | string | number,
 *   mirror?: boolean | { alpha?: number, depth?: number, tint?: number, row?: number, jitter?: number, gap?: number,
 *     stretch?: number, src?: ArrayLike<number> | null, rate?: number } }} o
 *   x, y, w: the rest line (world px); cols: columns (w / 4); tension 1/s^2 (18), damping 1/s (2.4), spread columns/s
 *   (26); amp: the most a column leaves the line, px (5); swell px (1; 0 = glass); depth: px of body drawn under the
 *   line (amp + the swell in full wind + 1: 8 by default); gain: how hard pushes land (1); splash: the particle
 *   burst on splash() at 60 px/s or more (false = none, true = 'splash', a name in ctx.emit or an emitter preset, or
 *   a particle type id; as createWeather; a preset is defined in [crest, body]); mirror: true or its knobs (alpha
 *   .35, depth 24, tint = colors[2], rate = row re-rolls per second 4; the rest as fx.mirrorStyle).
 */
export function createWaterSurface(o) {
  const x0 = Math.round(o.x), y0 = Math.round(o.y), w = Math.max(4, Math.round(o.w));
  const n = Math.max(2, Math.round(o.cols ?? w / 4)), cw = w / n;
  const tension = o.tension ?? 18, damping = o.damping ?? 2.4, spread = o.spread ?? 26, gain = o.gain ?? 1;
  // (the swell grows to 1.75 x in the strongest wind: wind.at is 1.5 at most)
  const amp = o.amp ?? Math.max(1, 5 * scaleOf(o.unit).k), swell = o.swell ?? 1, depth = Math.max(1, Math.round(o.depth ?? Math.ceil(amp + swell * 1.75) + 1));
  const ramp = o.colors && o.colors.length ? o.colors : GREYS;
  const crest = ramp[0], body = ramp[Math.min(1, ramp.length - 1)], pass = o.front === false ? 0 : 1;
  const S = makeStyle({ z: o.z ?? Z.FRONT, occ: 0 });
  const m = o.mirror ? (o.mirror === true ? {} : o.mirror) : null;
  const mAlpha = m ? m.alpha ?? 0.35 : 0, mDepth = m ? Math.round(m.depth ?? 24 * scaleOf(o.unit).k) : 0, mRate = m ? m.rate ?? 4 : 0;
  const mTint = m ? m.tint ?? ramp[ramp.length - 1] : 0;
  const MS = m ? { row: m.row ?? 1, jitter: m.jitter ?? 1, gap: m.gap ?? 0.35, stretch: m.stretch ?? 1, src: m.src ?? null, seed: (o.seed ?? 0) | 0 } : null;
  const FS = Object.freeze({ blend: /** @type {'alpha'} */ ('alpha'), lit: false, gain: 1, z: 0, air: false, on: null, absorb: 1 });
  const seed = instSeed(x0, y0, o.seed ?? 0);
  const h = new Float32Array(n), v = new Float32Array(n);
  const top = new Int16Array(n);                  // drawn height per column, whole px (springs + swell)
  // the swell: wave numbers per column, rates rad/s, phases — [k1, w1, p1, k2, w2, p2, loop T they were snapped for]
  const SW = new Float64Array(7);
  SW[0] = TAU / 23 * (cw / 4); SW[1] = TAU / 3.1; SW[2] = (seed & 255) / 255 * TAU;
  SW[3] = TAU / 9 * (cw / 4); SW[4] = TAU / 1.9; SW[5] = ((seed >>> 8) & 255) / 255 * TAU; SW[6] = 0;
  const stat = new Float32Array(2);
  /** @type {any} */ let ps = null;
  let burst = -1, touching = 0;
  const PA = new Float64Array(5);                 // press() / wake() hand their arguments on in this
  const colOf = (/** @type {number} */ wx) => Math.floor((wx - x0) / cw);
  const cl = (/** @type {number} */ i) => (i < 0 ? 0 : i >= n ? n - 1 : i);

  /** zero-sum push: column c takes -s px/s, its four neighbours share +s */
  function push(/** @type {number} */ c, /** @type {number} */ s) {
    v[c] -= s;
    v[cl(c - 1)] += s * 0.3; v[cl(c + 1)] += s * 0.3; v[cl(c - 2)] += s * 0.2; v[cl(c + 2)] += s * 0.2;
  }

  const kit = {
    kind: 'water', bounds: new Float32Array([x0, y0 - amp - 3, w, amp + 3 + Math.max(depth, mDepth)]), count: n,
    reactive: true, stat, x: x0, y: y0, w, cols: n, colW: cw, depth, h, v, top,

    /** Is the world point in the band the kit draws or just above it? @param {number} wx @param {number} wy */
    contains(wx, wy) { return wx >= x0 && wx < x0 + w && wy >= y0 - amp && wy < y0 + depth; },

    /**
     * Something hits the water at world x moving DOWN at vDown px/s (negative: leaving it). Pushes the column down,
     * its neighbours up, and bursts spray when the kit knows the particles (after its first update).
     * @param {number} wx @param {number} vDown px/s @returns {boolean} false outside the surface
     */
    splash(wx, vDown) {
      const c = colOf(wx);
      if (c < 0 || c >= n) return false;
      const s = Math.max(-600, Math.min(600, vDown)) * gain;
      push(c, s);
      if (ps && burst >= 0 && Math.abs(s) >= 60) ps.burst(burst, Math.round(wx), y0 - 2, Math.min(10, 2 + (Math.abs(s) / 60 | 0)), -90);
      return true;
    },

    /**
     * A hull lying on the water from xa to xb moves DOWN at vDown px/s this tick (negative: it lifts): the columns
     * under it are pushed down and the water at both ends rises by the same amount (zero-sum, as a body falling in).
     * `k` scales it (1 = what a body that wide does; a hull displaces more than a wader).
     * @param {number} xa @param {number} xb @param {number} vDown px/s @param {number} [dt] @param {number} [k] @returns {boolean} false off the surface
     */
    press(xa, xb, vDown, dt = 1 / 60, k = 1) { PA[0] = xa; PA[1] = xb; PA[2] = vDown; PA[3] = dt; PA[4] = k; return kit.pressv(PA); },
    /** press() with its arguments in a typed array [xa, xb, vDown, dt, k] (for a caller that must not allocate:
     *  a float handed to a call is a heap number). @param {Float64Array} a */
    pressv(a) {
      const xa = a[0], xb = a[1];
      if (xb <= x0 || xa >= x0 + w) return false;
      const c0 = cl(colOf(xa)), c1 = cl(colOf(xb - 1)), m = c1 - c0 + 1;
      const s = Math.max(-400, Math.min(400, a[2])) * K_FALL * gain * a[4] * a[3] * 60 / m;
      for (let c = c0; c <= c1; c++) v[c] -= s;
      v[cl(c0 - 1)] += s * m * 0.5; v[cl(c1 + 1)] += s * m * 0.5;
      return true;
    },

    /**
     * A hull from xa to xb moves ALONG the water at vx px/s this tick: a bow wave ahead of it and a trough behind
     * (zero-sum; what a wading body does, for something that is not a disturber). `k` scales it (1 = a wader's).
     * @param {number} xa @param {number} xb @param {number} vx px/s @param {number} [dt] @param {number} [k] @returns {boolean} false off the surface
     */
    wake(xa, xb, vx, dt = 1 / 60, k = 1) { PA[0] = xa; PA[1] = xb; PA[2] = vx; PA[3] = dt; PA[4] = k; return kit.wakev(PA); },
    /** wake() with its arguments in a typed array [xa, xb, vx, dt, k]. @param {Float64Array} a */
    wakev(a) {
      const xa = a[0], xb = a[1], vx = a[2];
      if (xb <= x0 || xa >= x0 + w || vx === 0) return false;
      const c0 = cl(colOf(xa)), c1 = cl(colOf(xb - 1)), bow = Math.min(240, Math.abs(vx)) * K_WADE * gain * a[4] * a[3] * 60 * 0.1;
      v[cl(vx > 0 ? c1 + 1 : c0 - 1)] += bow; v[cl(vx > 0 ? c0 - 1 : c1 + 1)] -= bow;
      return true;
    },

    /** World y of the surface at world x (the rest line outside the surface). @param {number} wx */
    heightAt(wx) {
      const f = (wx - x0) / cw - 0.5, i = Math.floor(f);
      if (i < -1 || i >= n) return y0;
      const a = top[cl(i)], b = top[cl(i + 1)];
      return y0 - (a + (b - a) * (f - i));
    },

    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const T = ctx.v[CLOOP], t = ctx.v[CT];
      if (ps !== ctx.particles) {                // first tick with these particles: find or define the spray type
        ps = ctx.particles;
        burst = splashType(o.splash, 'splash', ps, ctx, [crest, body], !!o.colors, 'createWaterSurface');
      }
      if (SW[6] !== T) {                         // snap the swell to the loop (or back to free running)
        SW[6] = T;
        SW[1] = TAU / snapPeriod(3.1, T); SW[4] = TAU / snapPeriod(1.9, T);
      }
      if (!(T > 0)) {
        // bodies and impacts on the line
        const d = ctx.dist.data;
        let now = 0;
        for (let r = 0, q = 0; r < ctx.dist.n; r++, q += DSTRIDE) {
          if (d[q + 7] === D_GUST) continue;
          const bx = d[q], by = d[q + 1], bw = d[q + 2], bh = d[q + 3];
          if (bx + bw <= x0 || bx >= x0 + w || by > y0 + 2 || by + bh < y0 - 2) continue;
          now++;
          const c0 = cl(colOf(bx)), c1 = cl(colOf(bx + bw - 1)), vx = d[q + 4], vy = Math.max(-400, Math.min(400, d[q + 5]));
          const s = vy * K_FALL * gain * dt * 60 / (c1 - c0 + 1);
          for (let c = c0; c <= c1; c++) v[c] -= s;
          v[cl(c0 - 1)] += s * (c1 - c0 + 1) * 0.5; v[cl(c1 + 1)] += s * (c1 - c0 + 1) * 0.5;
          const bow = Math.min(240, Math.abs(vx)) * K_WADE * gain * dt * 60 * 0.1;
          if (bow > 0) { v[cl(vx > 0 ? c1 + 1 : c0 - 1)] += bow; v[cl(vx > 0 ? c0 - 1 : c1 + 1)] -= bow; }
          if (now > touching && Math.abs(vy) >= 60) kit.splash(bx + bw * 0.5, vy * 0.35);   // it just came in
        }
        if (now > touching) stat[1]++;
        touching = now;
        // particles that died or bounced on the line
        if (ps && ps.hitCount) {
          const H = ps.hits;
          for (let r = 0, q = 0; r < ps.hitCount; r++, q += 4) {
            const c = colOf(H[q]);
            if (c >= 0 && c < n && H[q + 1] >= y0 - amp - 2 && H[q + 1] <= y0 + depth) push(c, Math.min(HIT_MAX, H[q + 3] * K_HIT) * gain);
          }
        }
        // the springs (reflecting ends; the wave speed is capped where the step would stop being stable)
        const c2 = Math.min(spread * spread, 0.49 / (dt * dt));
        for (let i = 0; i < n; i++) {
          const l = h[i > 0 ? i - 1 : 0], r = h[i < n - 1 ? i + 1 : n - 1];
          v[i] += (c2 * (l + r - 2 * h[i]) - tension * h[i] - damping * v[i]) * dt;
        }
        for (let i = 0; i < n; i++) h[i] = Math.max(-amp, Math.min(amp, h[i] + v[i] * dt));
      }
      // what is drawn: springs + swell, whole px
      const tt = T > 0 ? t - Math.floor(t / T) * T : t;
      const sw = swell * (T > 0 ? 1 : 1 + 0.5 * Math.abs(ctx.wind.at(x0 + w * 0.5, y0)));
      let moved = 0;
      for (let i = 0; i < n; i++) {
        const a = sw > 0 ? sw * (0.6 * Math.sin(i * SW[0] - tt * SW[1] + SW[2]) + 0.4 * Math.sin(i * SW[3] + tt * SW[4] + SW[5])) : 0;
        const y = Math.max(1 - depth, Math.round((T > 0 ? 0 : h[i]) + a));   // never below the band's last row
        if (y !== top[i]) { moved += Math.abs(y - top[i]); top[i] = y; }
      }
      stat[0] = moved;
    },

    /** @param {any} b @param {LiveCtx} _ctx @param {0|1} p */
    draw(b, _ctx, p) {
      if (p !== pass) return;
      b.style(S);
      for (let i = 0; i < n;) {
        let j = i + 1;
        while (j < n && top[j] === top[i]) j++;
        const xa = x0 + Math.round(i * cw), xb = x0 + Math.round(j * cw), ys = y0 - top[i];
        const hb = y0 + depth - ys - 1;            // rows of body under the crest (0 at the deepest dip)
        if (hb > 0) b.rect(xa, ys + 1, xb - xa, hb, body);
        b.rect(xa, ys, xb - xa, 1, crest);
        i = j;
      }
    },

    /** @param {any} fx @param {LiveCtx} ctx */
    drawFx(fx, ctx) {
      if (!MS) return;
      const T = ctx.v[CLOOP], t = ctx.v[CT];
      const phase = (T > 0 ? Math.floor((t - Math.floor(t / T) * T) * Math.max(1, Math.round(mRate * T)) / T) : Math.floor(t * mRate)) | 0;
      fx.style(FS); fx.mirrorStyle(MS);
      for (let i = 0; i < n;) {
        let j = i + 1;
        while (j < n && top[j] === top[i]) j++;
        const xa = x0 + Math.round(i * cw), xb = x0 + Math.round(j * cw), ys = y0 - top[i];
        fx.mirror(xa, ys + 1, xb - xa, mDepth, ys, mTint, mAlpha, phase);
        i = j;
      }
      fx.style(FS);
    },

    /** Flat and still. */
    reset() { h.fill(0); v.fill(0); top.fill(0); touching = 0; stat[0] = 0; stat[1] = 0; },
  };
  // the surface as a Field (live/field.js): what a reflection operator, a warp or a part reads to move with THIS
  // water. at(): the lift of the line at x as dy (- = up); cols(): the lift of n columns; rows(): the drawn heights
  // outward from x, one column per row (a ripple runs down what mirrors the line). Whole px, as drawn: the kit's own
  // held column tops, so it changes only when the picture does. update() does nothing: the kit steps the springs.
  /** @type {any} */ (kit).field = {
    kind: 'ripple', hz: 0, loopT: 0, time: 0, bounds: kit.bounds, count: 0, reactive: false, stat: new Float32Array(2), always: false,
    at(/** @type {number} */ x, /** @type {number} */ _y, /** @type {Float32Array} */ out) { out[0] = 0; out[1] = kit.heightAt(x) - y0; },
    rows(/** @type {number} */ _y, /** @type {number} */ nr, /** @type {number} */ x, /** @type {Int16Array} */ out) { const c = colOf(x); for (let i = 0; i < nr; i++) out[i] = top[cl(c + 1 + i)]; },
    cols(/** @type {number} */ xa, /** @type {number} */ nc, /** @type {number} */ st, /** @type {number} */ _y, /** @type {Float32Array} */ out) { for (let i = 0; i < nc; i++) out[i] = top[cl(colOf(xa + i * st))]; },
    update() {}, reset() {},
  };
  return kit;
}

/** @typedef {ReturnType<typeof createWaterSurface>} WaterSurface */

/**
 * Where a floating thing sits: out[0] = world y of the surface at x, out[1] = its slope dy/dx (tilt a boat by
 * atan(out[1])), out[2] = the surface's vertical speed there in px/s (+ = going down). No allocation.
 * @param {WaterSurface} water @param {number} wx world x @param {Float32Array | Float64Array | number[]} out length >= 3
 * @returns {boolean} false when x is off the surface (out = the rest line, flat, still)
 */
export function floatOn(water, wx, out) {
  const c = Math.floor((wx - water.x) / water.colW);
  if (c < 0 || c >= water.cols) { out[0] = water.y; out[1] = 0; out[2] = 0; return false; }
  out[0] = water.heightAt(wx);
  out[1] = (water.heightAt(wx + water.colW) - water.heightAt(wx - water.colW)) / (2 * water.colW);
  out[2] = 0 - water.v[c];
  return true;
}

/**
 * Where a HULL sits: the water under the span xa .. xb, sampled once per column. out[0] = mean world y of the surface,
 * out[1] = its tilt dy/dx from the left half to the right half (+ = the +x end lower), out[2] = the mean vertical
 * speed in px/s (+ = going down). A span wider than a ripple rides over it instead of following every column. No
 * allocation.
 * @param {WaterSurface} water @param {number} xa @param {number} xb @param {Float32Array | Float64Array | number[]} out length >= 3
 * @returns {boolean} false when the middle of the span is off the surface (out = the rest line, flat, still)
 */
export function floatSpan(water, xa, xb, out) {
  const mid = (xa + xb) * 0.5, cw = water.colW;
  if (mid < water.x || mid >= water.x + water.w || !(xb > xa)) { out[0] = water.y; out[1] = 0; out[2] = 0; return false; }
  const n = Math.max(2, Math.round((xb - xa) / cw)), half = n >> 1;
  let sum = 0, left = 0, right = 0, vs = 0;
  for (let i = 0; i < n; i++) {
    const x = xa + ((i + 0.5) / n) * (xb - xa), y = water.heightAt(x), c = Math.floor((x - water.x) / cw);
    sum += y; if (i < half) left += y; else if (i >= n - half) right += y;
    vs -= water.v[c < 0 ? 0 : c >= water.cols ? water.cols - 1 : c];
  }
  out[0] = sum / n; out[1] = (right - left) / half / ((xb - xa) * (1 - half / n)); out[2] = vs / n;
  return true;
}
