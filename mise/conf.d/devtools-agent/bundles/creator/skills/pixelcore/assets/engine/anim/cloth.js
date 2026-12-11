// @ts-check
// Wave cloth: flags, banners, pennants, sails, hanging sheets, curtains and sash ends as a small grid (or a strip)
// moved by travelling waves, closed form, with a tone per cell from the fold's facing. No simulation: the same wave
// position always gives the same cloth, so it loops (pass a cycle value) and costs a few dozen quads.
//
//   const F = createWaveCloth({ cols: 9, rows: 5, w: 30, h: 18, pin: 'left' });   // a flag on a pole
//   waveClothAt(F, cycle(t, T, 3), { amp: 3, waves: 1.4, sag: 0.15 });           // 3 waves travel by per loop
//   b.style(S_CLOTH); waveClothDraw(b, F, poleX, poleTopY, FLAG_RAMP, { dir: 1 });
//
//   pin 'left'  the cloth hangs from a vertical edge (a pole) and streams sideways: flags, pennants, banners on a
//               horizontal wind, a sash end as a sheet. `dir` −1 streams to the left.
//   pin 'top'   the cloth hangs from its top edge: hanging banners, sheets on a line, curtains, sails (with `belly`).
//
// The waves move the cloth in depth (toward / away from the camera). What you see: folds as bands of tone (a fold
// facing the light one or two steps lighter, the far side darker), the cloth foreshortened where it turns, and the
// free edges rippling. ribbonDraw / waveStrip do the same for a narrow strip along any polyline (a sash tail, a
// streamer, a tassel, a sash, reins), with the strip twisting so it narrows and changes tone as it turns.
//
// Deterministic, allocation-free per frame (typed arrays inside the cloth), Node-import-safe.

const TAU = Math.PI * 2;
/** shared empty options: a default `= {}` would allocate on every call */
const NONE = Object.freeze({});

/**
 * @typedef {Object} WaveCloth
 * @property {number} cols @property {number} rows   vertices across the length / width
 * @property {number} w @property {number} h          rest size px (pin 'left': w along the wind, h down the pole)
 * @property {'left' | 'top'} pin
 * @property {Float32Array} x @property {Float32Array} y   vertex positions relative to the pin's top end, px
 * @property {Float32Array} z                         depth of each vertex (+ toward the camera), px
 * @property {Float32Array} nx @property {Float32Array} ny @property {Float32Array} nz   unit normal per vertex
 */

/**
 * @param {{ cols?: number, rows?: number, w: number, h: number, pin?: 'left' | 'top' }} o
 *   cols × rows vertices (default 8 × 5): a cell of 3–5 px reads as cloth; finer cells only cost
 * @returns {WaveCloth}
 */
export function createWaveCloth(o) {
  const cols = Math.max(2, o.cols ?? 8), rows = Math.max(2, o.rows ?? 5), n = cols * rows;
  return {
    cols, rows, w: o.w, h: o.h, pin: o.pin ?? 'left',
    x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n),
    nx: new Float32Array(n), ny: new Float32Array(n), nz: new Float32Array(n),
  };
}

/**
 * @typedef {Object} WaveOptions
 * @property {number} [amp]      fold depth px at the free edge (default 0.12 × the cloth's length; pin 'top': 0.12 × h,
 *                               which is flat on a cloth far wider than tall, since the folds' tone follows
 *                               amp × waves / w: give amp 0.1–0.15 × w)
 * @property {number} [waves]    waves along the cloth (default 1.3; 0.6 lazy, 2.5 a strong wind)
 * @property {number} [diag]     waves across it (slants the folds; default 0.25)
 * @property {number} [sag]      pin 'left': how far the free end droops, share of h (default 0.1; 0.6 almost no wind)
 * @property {number} [ripple]   how much the folds lift the free edges in screen y (default 0.35)
 * @property {number} [flutter]  a small fast wave at the free end (default 0.25)
 * @property {number} [belly]    pin 'top': a steady bulge toward the camera, px (a sail, a curtain in a draught)
 * @property {number} [swing]    pin 'top': sideways swing of the free (bottom) edge, px (default 0)
 * @property {number} [swingPhase] cycles for the swing (pass cycle(t, T, m) of its own count in a loop)
 */

/**
 * Pose the cloth for a wave position `cyc` (in wave cycles; any real number: cycle(t, T, n) loops with n whole
 * waves per loop, t · rate runs free).
 * @param {WaveCloth} C @param {number} cyc @param {WaveOptions} [o]
 * @returns {WaveCloth}
 */
export function waveClothAt(C, cyc, o = NONE) {
  const { cols, rows, w, h } = C, left = C.pin === 'left';
  const len = left ? w : h;
  const amp = o.amp ?? 0.12 * len, waves = o.waves ?? 1.3, diag = o.diag ?? 0.25, ripple = o.ripple ?? 0.35;
  const flutter = o.flutter ?? 0.25, sag = o.sag ?? 0.1, belly = o.belly ?? 0, swing = o.swing ?? 0;
  const sw = swing * Math.sin(TAU * (o.swingPhase ?? 0));
  // depth and its slope along the cloth at every vertex, then foreshorten along the wave axis
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      // s: 0 at the pinned edge → 1 at the free edge; r: across (0 → 1)
      const s = left ? i / (cols - 1) : j / (rows - 1), r = left ? j / (rows - 1) : i / (cols - 1);
      const e = left ? 0.12 + 0.88 * s : 0.3 + 0.7 * s;              // pinned edge barely moves
      const along = left ? s : r;                                     // the axis the waves travel along
      const ph = TAU * (waves * along - cyc) + TAU * diag * (left ? r : s);
      const ph2 = TAU * (3 * waves * along - 2 * cyc);
      C.z[k] = amp * e * (Math.sin(ph) + flutter * s * s * Math.sin(ph2)) + belly * Math.sin(Math.PI * r) * (left ? 1 : 0.4 + 0.6 * s);
    }
  }
  // positions: the wave axis is foreshortened by the fold slope (cumulative), the other is straight
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i, s = left ? i / (cols - 1) : j / (rows - 1), r = left ? j / (rows - 1) : i / (cols - 1);
      if (left) {
        if (i === 0) C.x[k] = 0;
        else {
          const dx = w / (cols - 1), dz = C.z[k] - C.z[k - 1];
          C.x[k] = C.x[k - 1] + (dx * dx) / Math.sqrt(dx * dx + dz * dz);
        }
        C.y[k] = r * h + sag * h * s * s - ripple * (C.z[k] - belly * Math.sin(Math.PI * r)) * s * 0.5;   // both edges ripple together
      } else {
        if (i === 0) C.x[k] = sw * s * s;
        else {
          const dx = w / (cols - 1), dz = C.z[k] - C.z[k - 1];
          C.x[k] = C.x[k - 1] + (dx * dx) / Math.sqrt(dx * dx + dz * dz);
        }
        C.y[k] = s * h - Math.abs(sw) * s * s * 0.25 + ripple * C.z[k] * s * 0.3;
      }
    }
  }
  // centre the 'top' cloth's foreshortening on its rest width (it shrinks toward the middle, like a real hem)
  if (!left) for (let j = 0; j < rows; j++) {
    const a = j * cols, b = a + cols - 1, shift = (w - (C.x[b] - C.x[a])) * 0.5 - C.x[a] + (sw * ((j / (rows - 1)) ** 2));
    for (let i = 0; i < cols; i++) C.x[a + i] += shift;
  }
  // normals from the depth gradient (central differences on the grid)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      const i0 = i > 0 ? k - 1 : k, i1 = i < cols - 1 ? k + 1 : k, j0 = j > 0 ? k - cols : k, j1 = j < rows - 1 ? k + cols : k;
      const ddx = (C.x[i1] - C.x[i0]) || 1, ddy = (C.y[j1] - C.y[j0]) || 1;
      const gx = (C.z[i1] - C.z[i0]) / ddx, gy = (C.z[j1] - C.z[j0]) / ddy;
      const l = Math.sqrt(gx * gx + gy * gy + 1);
      C.nx[k] = -gx / l; C.ny[k] = -gy / l; C.nz[k] = 1 / l;
    }
  }
  return C;
}

/**
 * Draw the cloth as one quad per cell, each one ramp step chosen from its facing.
 * @param {{ quad: (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: number) => any }} b  r.batch (style set by the caller)
 * @param {WaveCloth} C
 * @param {number} x @param {number} y   world px of the pinned edge's top end (pin 'left': the top of the pole edge)
 * @param {ArrayLike<number>} ramp       dark → light, 4–6 steps
 * @param {{ dir?: number, light?: [number, number], base?: number, contrast?: number, edge?: boolean,
 *   pattern?: (i: number, j: number) => number }} [o]
 *   dir −1 mirrors a 'left' cloth to stream left · light: direction TO the key, screen space (default [−0.6, −0.8]) ·
 *   base: mid step (default the middle) · contrast: steps per unit of facing (default 2.2) · edge: the free edge and
 *   the bottom one step darker (default true) · pattern(i, j): extra steps per cell (stripes, a border, an emblem)
 * @returns {number} quads drawn
 */
export function waveClothDraw(b, C, x, y, ramp, o = /** @type {any} */ (NONE)) {
  const { cols, rows } = C, dir = o.dir ?? 1, n = ramp.length;
  let lx = o.light ? o.light[0] : -0.6, ly = o.light ? o.light[1] : -0.8;
  const lz = 0.55, ll = Math.sqrt(lx * lx + ly * ly + lz * lz); lx /= ll; ly /= ll;
  const lzn = lz / ll, base = o.base ?? (n - 1) / 2, k = o.contrast ?? 2.2, edge = o.edge !== false;
  const flat = lzn;                                                  // facing of an unfolded cloth: the zero point
  let q = 0;
  for (let j = 0; j + 1 < rows; j++) {
    for (let i = 0; i + 1 < cols; i++) {
      const a = j * cols + i, b1 = a + 1, c = a + cols + 1, d = a + cols;
      const nx = (C.nx[a] + C.nx[b1] + C.nx[c] + C.nx[d]) * 0.25 * dir;
      const ny = (C.ny[a] + C.ny[b1] + C.ny[c] + C.ny[d]) * 0.25;
      const nz = (C.nz[a] + C.nz[b1] + C.nz[c] + C.nz[d]) * 0.25;
      // folds read as bands across the wave: the facing along the wave counts fully, the tilt across it a third
      let s = base + (nx * lx + ny * ly * 0.35 + nz * lzn - flat) * k * 2;
      if (edge && ((C.pin === 'left' && (i + 2 === cols || j + 2 === rows)) || (C.pin === 'top' && j + 2 === rows))) s -= 1;
      if (o.pattern) s += o.pattern(i, j);
      const st = Math.max(0, Math.min(n - 1, Math.round(s)));
      b.quad(x + dir * C.x[a], y + C.y[a], x + dir * C.x[b1], y + C.y[b1], x + dir * C.x[c], y + C.y[c], x + dir * C.x[d], y + C.y[d], ramp[st]);
      q++;
    }
  }
  return q;
}

/**
 * A streaming strip as a polyline, closed form: from an anchor along a direction, with a travelling wave across it
 * and a droop. Sash tails, streamers, tassels, a pennant's tip, reins in the wind.
 * @param {Float32Array | Float64Array} xs @param {Float32Array | Float64Array} ys   n points (written)
 * @param {number} n
 * @param {number} x0 @param {number} y0   anchor (world px)
 * @param {number} ax @param {number} ay   direction it streams (any length: −facing for a sash behind a runner, (0, 1) hanging)
 * @param {number} len    length px
 * @param {number} amp    wave amplitude at the tip, px
 * @param {number} waves  waves along the strip
 * @param {number} cyc    wave position in cycles (cycle(t, T, n) in a loop)
 * @param {number} [droop] px the tip sags downward (gravity against a weak wind; default 0)
 */
export function waveStrip(xs, ys, n, x0, y0, ax, ay, len, amp, waves, cyc, droop = 0) {
  const l = Math.sqrt(ax * ax + ay * ay) || 1, ux = ax / l, uy = ay / l, px = -uy, py = ux;
  for (let i = 0; i < n; i++) {
    const s = n > 1 ? i / (n - 1) : 0, d = amp * s * Math.sin(TAU * (waves * s - cyc));
    xs[i] = x0 + ux * len * s + px * d;
    ys[i] = y0 + uy * len * s + py * d + droop * s * s;
  }
}

/**
 * Draw a strip along a polyline as quads that twist: where the strip turns edge-on it narrows and darkens, where it
 * faces the light it is one or two steps lighter. One ramp step per segment.
 * @param {{ quad: Function }} b  r.batch (style set by the caller)
 * @param {ArrayLike<number>} xs @param {ArrayLike<number>} ys  the centre line (e.g. waveStrip, a chain, strand tips)
 * @param {number} n points
 * @param {number} w0 @param {number} w1  width px at the root and at the tip
 * @param {ArrayLike<number>} ramp  dark → light
 * @param {{ twist?: number, cyc?: number, light?: [number, number], base?: number, min?: number }} [o]
 *   twist: half-turns along the strip (default 1) · cyc: twist position in cycles (moves the turns along it) ·
 *   min: narrowest width as a share (default 0.35)
 * @returns {number} quads drawn
 */
export function ribbonDraw(b, xs, ys, n, w0, w1, ramp, o = /** @type {any} */ (NONE)) {
  const tw = o.twist ?? 1, cyc = o.cyc ?? 0, nr = ramp.length, minW = o.min ?? 0.35;
  let lx = o.light ? o.light[0] : -0.6, ly = o.light ? o.light[1] : -0.8;
  const ll = Math.sqrt(lx * lx + ly * ly + 0.3025); lx /= ll; ly /= ll;
  const lz = 0.55 / ll, base = o.base ?? (nr - 1) / 2;
  let q = 0, pax = 0, pay = 0, pbx = 0, pby = 0;
  for (let i = 0; i < n; i++) {
    // the normal at point i: from its neighbours
    const i0 = i > 0 ? i - 1 : i, i1 = i < n - 1 ? i + 1 : i;
    let dx = xs[i1] - xs[i0], dy = ys[i1] - ys[i0];
    const dl = Math.sqrt(dx * dx + dy * dy) || 1; dx /= dl; dy /= dl;
    const s = n > 1 ? i / (n - 1) : 0, ph = Math.PI * (tw * s - cyc * 2);
    const face = Math.cos(ph), half = 0.5 * (w0 + (w1 - w0) * s) * Math.max(minW, Math.abs(face));
    const ax = xs[i] - dy * half, ay = ys[i] + dx * half, bx = xs[i] + dy * half, by = ys[i] - dx * half;
    if (i > 0) {
      // the segment's facing: the strip's normal turns about its axis with the twist
      const sn = Math.sin(ph), nx3 = -dy * sn, ny3 = dx * sn, nz3 = Math.abs(face);
      const st = Math.max(0, Math.min(nr - 1, Math.round(base + (nx3 * lx + ny3 * ly + nz3 * lz - lz) * 3 - (Math.abs(face) < 0.45 ? 1 : 0))));
      b.quad(pax, pay, ax, ay, bx, by, pbx, pby, ramp[st]);
      q++;
    }
    pax = ax; pay = ay; pbx = bx; pby = by;
  }
  return q;
}
