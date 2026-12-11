// @ts-check
// Rig kit: the generic machinery for drawing a small living figure from primitives with NO sprite sheet.
// Content-free: you supply the parameters, parts, rest-space shapes and colours.
//
//   POSE   createPoseBank([{ name, f, z, init }])   a vector of sprung scalars that describe the silhouette.
//          Each tick write TARGETS (per state) and optional per-tick f/z overrides (strikes snap at 30–44 Hz
//          z=1, cloth rings at 4–6 Hz z≈0.45), then step() moves them all in one springBankStepEach call.
//   SCULPT createSculptGrid(w, h)   rasterise the pose into a cell grid of PART ids (capsule / polyFill / line),
//          classify(): ONE 1 px outline for the union, a lit rim under top edges, interior tones from your
//          toneFn (typically in rest space through the inverse pose affine), then emit() run-length encodes
//          cells into a display list of rects (silhouette first, then tones dark → light) with a primitive
//          budget + hysteresis. draw it at integer offsets from ONE rounded root.
//   AFFINE createAffine() + poseAffine(): rest space (u forward, v UP) → grid (x right, y down) with pivot,
//          scale, rotation, lean shear and a signed turn width; affineInverse() for rest-space toning.
//   TURN   turnFacing(state, want): a facing turn that narrows the figure through a front view over a few
//          ticks instead of a one-tick mirror flip (no edge or eye moves > 4 px per tick).
//   LIGHT  createLightFollower(): a carried light that is NOT its sprite — rate-limited strength, eased position,
//          ignores blinks / squints (a blinking eye must not strobe the room).
//   FLICKER createFlicker(seed) + flickerAt(): 64 hashed steps read with interpolation (flicker the SHAPE,
//          keep the cast light steady).
//   AFTERIMAGES createAfterimages(): copies of the silhouette rects that step darker and fade (dashes).
//
// Allocation-free per tick (typed arrays, scratch objects). Deterministic (no Math.random).
//
// Measured rules for figures ~12–24 px tall (1 px ≈ 5 % of height): bob 1 px, squash ±1–2 px; per tick a body
// box may change ≤ 4 px in width and ≤ 3 px in height, the eye may travel ≤ 4 px, ≤ 5 px of a prop may appear;
// feet touch the ground row only while planted; idle never freezes longer than 20 ticks (breath, blinks, gusts);
// never hide the figure (flash the interior, keep outline + eye).

import { springBankStepEach, createSpringBank } from './spring.js';

// =====================================================================================================
// pose bank
// =====================================================================================================

/**
 * @typedef {Object} PoseParam
 * @property {string} name
 * @property {number} [f]      default spring frequency, Hz (default 8)
 * @property {number} [z]      default damping ratio (default 0.8)
 * @property {number} [init]   initial value (default 0)
 */

/**
 * @typedef {Object} PoseBank
 * @property {number} n
 * @property {Readonly<Record<string, number>>} index   name → slot
 * @property {Float32Array} x        current values (read these when drawing)
 * @property {Float32Array} v        velocities
 * @property {Float32Array} target   targets (persist between ticks)
 * @property {Float32Array} f        this tick's frequencies (reset to defaults after each step)
 * @property {Float32Array} z        this tick's damping ratios (reset after each step)
 * @property {Float32Array} f0       default frequencies
 * @property {Float32Array} z0       default damping ratios
 * @property {(i: number, v: number) => void} to        set a target
 * @property {(i: number, v: number) => void} add       add to a target (overlays on top of the state's pose)
 * @property {(i: number, f: number, z: number) => void} tune   override f/z for this tick only
 * @property {(i: number, v: number) => void} set       set value AND target, zero velocity (1–2 tick poses that are set, not sprung)
 * @property {(i: number, dv: number) => void} kick     velocity impulse (units/s)
 * @property {(dt: number) => void} step
 * @property {() => void} snapAll   every value to its target, velocities 0 (teleports, first frame)
 */

/**
 * @param {PoseParam[]} params
 * @returns {PoseBank}
 */
export function createPoseBank(params) {
  const n = params.length;
  const bank = createSpringBank(n);
  /** @type {Record<string, number>} */
  const index = Object.create(null);
  const target = new Float32Array(n), f = new Float32Array(n), z = new Float32Array(n);
  const f0 = new Float32Array(n), z0 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = params[i];
    if (index[p.name] !== undefined) throw new Error(`createPoseBank: duplicate param ${p.name}`);
    index[p.name] = i;
    f0[i] = f[i] = p.f ?? 8;
    z0[i] = z[i] = p.z ?? 0.8;
    bank.x[i] = target[i] = p.init ?? 0;
  }
  return {
    n, index: Object.freeze(index), x: bank.x, v: bank.v, target, f, z, f0, z0,
    to(i, val) { target[i] = val; },
    add(i, val) { target[i] += val; },
    tune(i, fq, zt) { f[i] = fq; z[i] = zt; },
    set(i, val) { bank.x[i] = val; target[i] = val; bank.v[i] = 0; },
    kick(i, dv) { bank.v[i] += dv; },
    step(dt) {
      springBankStepEach(bank, target, f, z, dt);
      f.set(f0); z.set(z0);
    },
    snapAll() { bank.x.set(target); bank.v.fill(0); },
  };
}

/**
 * Rate-limited ramp (for prop presence etc.): moves `cur` toward `target` by at most `maxStep`.
 * A prop that appears through a ramp of ≤ 1/6 per tick shows ≤ ~5 px per tick (no pop).
 * @param {number} cur @param {number} target @param {number} maxStep
 */
export const rampToward = (cur, target, maxStep) => (cur < target ? Math.min(cur + maxStep, target) : Math.max(cur - maxStep, target));

// =====================================================================================================
// rest → grid affine
// =====================================================================================================

/** @returns {Float64Array} 2×3 matrix [a, b, tx, c, d, ty]: x = a·u + b·v + tx, y = c·u + d·v + ty */
export const createAffine = () => new Float64Array([1, 0, 0, 0, -1, 0]);

/**
 * @typedef {Object} PoseFrame
 * @property {number} px        pivot in grid cells (where rest (0,0) lands), x
 * @property {number} py
 * @property {number} [sx]      scale along u (default 1)
 * @property {number} [sy]      scale along v (default 1; squash < 1, stretch > 1)
 * @property {number} [rot]     rotation, radians (+ = clockwise on screen)
 * @property {number} [shear]   lean: u shift per unit of v (+ leans the top forward)
 * @property {number} [turn]    signed facing width −1..+1 (−1 = facing left; |turn| < 1 narrows through a turn)
 */

/**
 * Build the rest→grid matrix: x = px + R·(turn·sx·(u + shear·v)), y = py − R·(sy·v)  (v is UP in rest space).
 * @param {Float64Array} M @param {PoseFrame} p @returns {Float64Array}
 */
export function poseAffine(M, p) {
  const sx = (p.sx ?? 1) * (p.turn ?? 1), sy = p.sy ?? 1, sh = p.shear ?? 0, r = p.rot ?? 0;
  const c = Math.cos(r), s = Math.sin(r);
  // local before rotation: lx = sx·u + sx·sh·v ; ly = −sy·v
  const a = sx, b = sx * sh, cc = 0, d = -sy;
  M[0] = c * a - s * cc; M[1] = c * b - s * d; M[2] = p.px;
  M[3] = s * a + c * cc; M[4] = s * b + c * d; M[5] = p.py;
  return M;
}

/** Apply M to (u, v) → out[0..1] grid coords. @param {Float64Array} M @param {number} u @param {number} v @param {Float64Array | number[]} out */
export function affineApply(M, u, v, out) {
  out[0] = M[0] * u + M[1] * v + M[2];
  out[1] = M[3] * u + M[4] * v + M[5];
  return out;
}

/**
 * Invert M into Mi (grid → rest). Returns false (Mi untouched) when M is singular (a turn at width 0).
 * @param {Float64Array} M @param {Float64Array} Mi
 */
export function affineInverse(M, Mi) {
  const det = M[0] * M[4] - M[1] * M[3];
  if (Math.abs(det) < 1e-9) return false;
  const k = 1 / det;
  Mi[0] = M[4] * k; Mi[1] = -M[1] * k; Mi[3] = -M[3] * k; Mi[4] = M[0] * k;
  Mi[2] = -(Mi[0] * M[2] + Mi[1] * M[5]);
  Mi[5] = -(Mi[3] * M[2] + Mi[4] * M[5]);
  return true;
}

// =====================================================================================================
// facing turn
// =====================================================================================================

/**
 * @typedef {Object} TurnState
 * @property {number} faceS   signed visual width −1..+1 (sign = facing); read it as `turn` in poseAffine
 * @property {number} f       visual facing −1 / +1
 * @property {number} ticks   ticks since the visual facing last flipped
 */

/** @param {number} [facing] @returns {TurnState} */
export const createTurn = (facing = 1) => ({ faceS: facing < 0 ? -1 : 1, f: facing < 0 ? -1 : 1, ticks: 0 });

/**
 * One tick of a facing turn: the width closes by `rate` per tick down to `min`, flips, and reopens — about
 * 7 ticks for rate 0.22 / min 0.34. Urgent actions (strike, dash, hurt) pass snap = true. Different parts
 * may read different amounts of the turn (body to 72 %, head to 80 %: let the eye SLIDE across the head
 * rather than scaling the whole figure into a 3 px pillar).
 * @param {TurnState} st @param {number} want −1 / +1 @param {number} [rate] @param {number} [min] @param {boolean} [snap]
 * @returns {number} visual facing −1 / +1
 */
export function turnFacing(st, want, rate = 0.22, min = 0.34, snap = false) {
  want = want < 0 ? -1 : 1;
  st.ticks++;
  if (snap) st.faceS = want;
  else {
    const w0 = st.faceS < 0 ? -st.faceS : st.faceS;
    if (st.faceS * want < 0) {
      if (w0 <= min + 0.001) st.faceS = want * min;
      else { const w = w0 - rate; st.faceS = -want * (w < min ? min : w); }
    } else { const w = w0 + rate; st.faceS = want * (w > 1 ? 1 : w); }
  }
  const f = st.faceS > 0.001 ? 1 : st.faceS < -0.001 ? -1 : want;
  if (f !== st.f) { st.f = f; st.ticks = 0; }
  return f;
}

// =====================================================================================================
// carried light follower + flicker
// =====================================================================================================

/**
 * @typedef {Object} LightFollower
 * @property {number} g   strength (feed to addLight intensity)
 * @property {number} x   position (world px or root-relative, your choice)
 * @property {number} y
 * @property {boolean} init
 * @property {number} rise @property {number} fall @property {number} ease
 * @property {(target: number, tx: number, ty: number) => LightFollower} update
 */

/**
 * The light of an accent is not its sprite: strength is rate-limited (rise / fall per tick), position eased.
 * Feed it the OPEN accent's position and the intended strength (dimmed on hurt, 0 when dead) — never the
 * blink state. Measured without it: −13 % room luminance per blink, −33 % on a hit.
 * @param {{ rise?: number, fall?: number, ease?: number }} [o]  defaults 0.03 / 0.02 per tick, ease 0.3
 * @returns {LightFollower}
 */
export function createLightFollower(o = {}) {
  /** @type {LightFollower} */
  const L = {
    g: 0, x: 0, y: 0, init: false, rise: o.rise ?? 0.03, fall: o.fall ?? 0.02, ease: o.ease ?? 0.3,
    update(target, tx, ty) {
      if (!L.init) { L.init = true; L.g = target; L.x = tx; L.y = ty; return L; }
      const d = target - L.g;
      L.g += d > L.rise ? L.rise : d < -L.fall ? -L.fall : d;
      L.x += (tx - L.x) * L.ease; L.y += (ty - L.y) * L.ease;
      return L;
    },
  };
  return L;
}

/** Integer hash → [0,1) (blink / gust schedules: hash01(tick + seed)). @param {number} k */
export function hash01(k) {
  k = Math.imul(k ^ 0x9e3779b9, 0x85ebca6b); k ^= k >>> 13;
  k = Math.imul(k, 0xc2b2ae35); k ^= k >>> 16;
  return (k >>> 0) / 4294967296;
}

/** 64 hashed steps 0..1. @param {number} seed @param {number} [n] */
export function createFlicker(seed, n = 64) {
  const t = new Float32Array(n);
  for (let i = 0; i < n; i++) t[i] = hash01(i + seed * 13);
  return t;
}

/**
 * Flicker value at time t: the table read at `hz` with linear interpolation, mapped to [lo, hi], times an
 * optional slow swell (± swell at swellHz). Flicker the sprite; let the cast light only swell (±2 %).
 * @param {Float32Array} table @param {number} t seconds @param {number} [hz] @param {number} [lo] @param {number} [hi]
 * @param {number} [swell] @param {number} [swellHz]
 */
export function flickerAt(table, t, hz = 9, lo = 0.88, hi = 1, swell = 0, swellHz = 1 / 2.4) {
  const n = table.length, p = t * hz, i = Math.floor(p), fr = p - i;
  const k = ((i % n) + n) % n;
  const v = table[k] + (table[(k + 1) % n] - table[k]) * fr;
  return (lo + (hi - lo) * v) * (1 + swell * Math.sin(t * swellHz * 6.283185307179586));
}

// =====================================================================================================
// sculpt grid
// =====================================================================================================

/**
 * @typedef {Object} DisplayList
 * @property {Int16Array} rx @property {Int16Array} ry @property {Int16Array} rw @property {Int16Array} rh
 * @property {Uint8Array} key   colour key per rect (index into your palette array)
 * @property {number} n         rect count
 * @property {number} nSil      rects of the silhouette layer (the first ones) — afterimages copy these
 * @property {number} dropped   rects that did not fit the capacity in the last emit (> 0: raise maxRects)
 */

/**
 * @typedef {Object} ClassifyOptions
 * @property {number} [limbMax]   part ids 1..limbMax are LIMBS: thin parts drawn outside the body; they count as
 *                                empty for the body's outline (cloth keeps its edge where an arm crosses it).
 * @property {number} outline     tone key of the 1 px outline
 * @property {number} [rim]       tone key of the lit rim (the cell under a top-facing outline cell); omit = no rim
 * @property {number} mid         default interior tone
 * @property {(part: number) => number} [limbTone]   tone of a limb cell (default: outline)
 * @property {(x: number, y: number, part: number, isRim: boolean) => number} [tone]
 *           interior tone (x, y = grid cell); return -1 for the default (`rim` / `mid`). Shade in REST space:
 *           invert the pose affine and pick bands in (u, v) so shading sticks to the body through squash/turns.
 */

/**
 * @typedef {Object} SculptGrid
 * @property {number} w @property {number} h
 * @property {number} ox @property {number} oy       grid cell of the figure's root (display rects are relative to it)
 * @property {Uint8Array} part @property {Uint8Array} tone
 * @property {Int32Array} bb                         dirty box [x0, y0, x1, y1] (x1 < x0 = empty)
 * @property {() => void} clear
 * @property {(x: number, y: number, p: number) => void} put
 * @property {(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, p: number) => void} capsule
 * @property {(xs: ArrayLike<number>, ys: ArrayLike<number>, n: number, p: number) => void} polyFill
 * @property {(x0: number, y0: number, x1: number, y1: number, p: number, onlyEmpty?: boolean) => void} line
 * @property {(o: ClassifyOptions) => void} classify
 * @property {(silKey: number, order: ArrayLike<number>) => number} emit   silhouette + tone layers; returns rect count
 * @property {(silKey: number, full: ArrayLike<number>, reduced: ArrayLike<number>, budget: number, hysteresis?: number) => number} emitBudget
 * @property {DisplayList} list
 * @property {boolean} reduced                       emitBudget is in its reduced mode
 */

/**
 * @param {number} w @param {number} h grid size in cells (≥ figure size + 4)
 * @param {{ ox?: number, oy?: number, maxRects?: number }} [o]  root cell (default centre-bottom), display list capacity (default 256)
 * @returns {SculptGrid}
 */
export function createSculptGrid(w, h, o = {}) {
  const N = w * h, MAXR = o.maxRects ?? 256;
  const part = new Uint8Array(N), tone = new Uint8Array(N);
  const bb = new Int32Array([w, h, -1, -1]);
  const XS = new Float64Array(32);
  /** @type {DisplayList} */
  const list = { rx: new Int16Array(MAXR), ry: new Int16Array(MAXR), rw: new Int16Array(MAXR), rh: new Int16Array(MAXR), key: new Uint8Array(MAXR), n: 0, nSil: 0, dropped: 0 };
  const RUN = 64;
  const openX0 = new Int16Array(RUN), openX1 = new Int16Array(RUN), openY = new Int16Array(RUN);
  const curX0 = new Int16Array(RUN), curX1 = new Int16Array(RUN), curUsed = new Uint8Array(RUN);
  const ox = o.ox ?? (w >> 1), oy = o.oy ?? (h - 2);

  /** @param {number} x @param {number} y @param {number} p */
  function put(x, y, p) {
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return;     // keep a 1-cell empty border for neighbour tests
    part[y * w + x] = p;
    if (x < bb[0]) bb[0] = x; if (x > bb[2]) bb[2] = x;
    if (y < bb[1]) bb[1] = y; if (y > bb[3]) bb[3] = y;
  }

  /** @param {number} x @param {number} y @param {number} ww @param {number} hh @param {number} k */
  function pushRect(x, y, ww, hh, k) {
    const n = list.n;
    if (n >= MAXR) { list.dropped++; return; }
    list.rx[n] = x - ox; list.ry[n] = y - oy; list.rw[n] = ww; list.rh[n] = hh; list.key[n] = k; list.n = n + 1;
  }

  /**
   * Maximal runs of cells with lo ≤ v ≤ hi as rects, merging identical runs of consecutive rows.
   * @param {Uint8Array} src @param {number} lo @param {number} hi @param {number} key
   */
  function emitRange(src, lo, hi, key) {
    let nOpen = 0;
    const x0 = bb[0], x1 = bb[2];
    for (let y = bb[1]; y <= bb[3] + 1; y++) {
      let nCur = 0;
      if (y <= bb[3]) {
        const row = y * w;
        let x = x0;
        while (x <= x1) {
          const v = src[row + x];
          if (v < lo || v > hi) { x++; continue; }
          const xs = x;
          x++;
          while (x <= x1) { const q = src[row + x]; if (q < lo || q > hi) break; x++; }
          if (nCur < RUN) { curX0[nCur] = xs; curX1[nCur] = x; curUsed[nCur] = 0; nCur++; }
        }
      }
      let k = 0;
      for (let a = 0; a < nOpen; a++) {
        let cont = false;
        for (let c = 0; c < nCur; c++) if (!curUsed[c] && curX0[c] === openX0[a] && curX1[c] === openX1[a]) { curUsed[c] = 1; cont = true; break; }
        if (cont) { openX0[k] = openX0[a]; openX1[k] = openX1[a]; openY[k] = openY[a]; k++; }
        else pushRect(openX0[a], openY[a], openX1[a] - openX0[a], y - openY[a], key);
      }
      nOpen = k;
      for (let c = 0; c < nCur; c++) if (!curUsed[c] && nOpen < RUN) { openX0[nOpen] = curX0[c]; openX1[nOpen] = curX1[c]; openY[nOpen] = y; nOpen++; }
    }
  }

  /** @type {SculptGrid} */
  const G = {
    w, h, ox, oy, part, tone, bb, list, reduced: false,

    clear() {
      if (bb[2] >= bb[0]) {
        for (let y = bb[1]; y <= bb[3]; y++) { const row = y * w; part.fill(0, row + bb[0], row + bb[2] + 1); tone.fill(0, row + bb[0], row + bb[2] + 1); }
      }
      bb[0] = w; bb[1] = h; bb[2] = -1; bb[3] = -1;
      list.n = 0; list.nSil = 0; list.dropped = 0;
    },

    put,

    /** tapered capsule tested at cell centres (radii in cells) */
    capsule(x0, y0, x1, y1, r0, r1, p) {
      const rm = r0 > r1 ? r0 : r1;
      const xa = Math.floor((x0 < x1 ? x0 : x1) - rm), xb = Math.ceil((x0 > x1 ? x0 : x1) + rm);
      const ya = Math.floor((y0 < y1 ? y0 : y1) - rm), yb = Math.ceil((y0 > y1 ? y0 : y1) + rm);
      const dx = x1 - x0, dy = y1 - y0, dd = dx * dx + dy * dy;
      for (let y = ya; y <= yb; y++) {
        for (let x = xa; x <= xb; x++) {
          const qx = x + 0.5 - x0, qy = y + 0.5 - y0;
          let t = dd > 1e-6 ? (qx * dx + qy * dy) / dd : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = qx - dx * t, ey = qy - dy * t, rr = r0 + (r1 - r0) * t;
          if (ex * ex + ey * ey <= rr * rr) put(x, y, p);
        }
      }
    },

    /** even-odd scanline fill of any simple polygon at cell centres (≤ 32 crossings per row) */
    polyFill(xs, ys, n, p) {
      let y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) { if (ys[i] < y0) y0 = ys[i]; if (ys[i] > y1) y1 = ys[i]; }
      let ya = Math.ceil(y0 - 0.5), yb = Math.ceil(y1 - 0.5) - 1;
      if (ya < 1) ya = 1; if (yb > h - 2) yb = h - 2;
      for (let y = ya; y <= yb; y++) {
        const cy = y + 0.5;
        let m = 0;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const a = ys[j], b = ys[i];
          if ((a <= cy) !== (b <= cy) && m < 32) XS[m++] = xs[j] + ((cy - a) * (xs[i] - xs[j])) / (b - a);
        }
        for (let i = 1; i < m; i++) { const v = XS[i]; let j = i - 1; while (j >= 0 && XS[j] > v) { XS[j + 1] = XS[j]; j--; } XS[j + 1] = v; }
        for (let i = 0; i + 1 < m; i += 2) {
          const xa = Math.ceil(XS[i] - 0.5), xb = Math.ceil(XS[i + 1] - 0.5) - 1;
          for (let x = xa; x <= xb; x++) put(x, y, p);
        }
      }
    },

    /** 1 px Bresenham line between the cells containing the two points; onlyEmpty (default true) = limbs show outside the body */
    line(x0, y0, x1, y1, p, onlyEmpty = true) {
      let ax = Math.floor(x0), ay = Math.floor(y0);
      const bx = Math.floor(x1), by = Math.floor(y1);
      const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay);
      const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
      let err = dx + dy;
      for (let guard = 0; guard < w + h; guard++) {
        if (!onlyEmpty || (ax > 0 && ay > 0 && ax < w - 1 && ay < h - 1 && part[ay * w + ax] === 0)) put(ax, ay, p);
        if (ax === bx && ay === by) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; ax += sx; }
        if (e2 <= dx) { err += dx; ay += sy; }
      }
    },

    classify(c) {
      if (bb[2] < bb[0]) return;
      const LM = c.limbMax ?? 0, OUT = c.outline, MID = c.mid, RIM = c.rim ?? -1;
      for (let y = bb[1]; y <= bb[3]; y++) {
        const row = y * w;
        for (let x = bb[0]; x <= bb[2]; x++) {
          const i = row + x, p = part[i];
          if (p === 0) continue;
          if (p <= LM) { tone[i] = c.limbTone ? c.limbTone(p) : OUT; continue; }
          if (part[i - 1] <= LM || part[i + 1] <= LM || part[i - w] <= LM || part[i + w] <= LM) { tone[i] = OUT; continue; }
          const isRim = RIM >= 0 && i - 2 * w >= 0 && part[i - 2 * w] <= LM;
          let t = c.tone ? c.tone(x, y, p, isRim) : -1;
          if (t < 0) t = isRim ? RIM : MID;
          tone[i] = t;
        }
      }
    },

    emit(silKey, order) {
      list.n = 0; list.dropped = 0;
      emitRange(tone, 1, 255, silKey);            // silhouette: every toned cell (keys must be ≥ 1)
      list.nSil = list.n;
      for (let k = 0; k < order.length; k++) if (order[k] !== silKey) emitRange(tone, order[k], order[k], order[k]);
      return list.n;
    },

    emitBudget(silKey, full, reduced, budget, hysteresis = 8) {
      if (!G.reduced) {
        const n = G.emit(silKey, full);
        if (n <= budget) return n;
        G.reduced = true;
      } else {
        // try the full set again only when it fits with room to spare (no flicker between modes)
        const n = G.emit(silKey, full);
        if (n <= budget - hysteresis) { G.reduced = false; return n; }
      }
      return G.emit(silKey, reduced);
    },
  };
  return G;
}

/**
 * Draw a display list at an integer root with a batch (gfx/batch.js: rect(x, y, w, h, colour)).
 * @param {{ rect: (x: number, y: number, w: number, h: number, c: number) => any }} batch
 * @param {DisplayList} list @param {number} x @param {number} y   root, already rounded ONCE
 * @param {ArrayLike<number>} colors   key → 0xRRGGBB
 * @param {number} [from] @param {number} [to]   rect range (default all)
 */
export function drawDisplayList(batch, list, x, y, colors, from = 0, to = list.n) {
  for (let i = from; i < to; i++) batch.rect(x + list.rx[i], y + list.ry[i], list.rw[i], list.rh[i], colors[list.key[i]]);
}

// =====================================================================================================
// afterimages
// =====================================================================================================

/**
 * @typedef {Object} Afterimages
 * @property {number} slots @property {number} life
 * @property {(list: DisplayList, x: number, y: number) => void} capture   copy the silhouette rects at root (x, y)
 * @property {() => void} step                                              one tick older
 * @property {(fn: (x: number, y: number, w: number, h: number, t: number) => void) => void} forEach   t = age / life (0 new … 1 gone)
 * @property {(fx: { rect: (x: number, y: number, w: number, h: number, c: number, a: number) => any }, ramp: ArrayLike<number>, alpha?: number) => number} draw
 *           fx.rect per rect, colour stepping through `ramp` with age, alpha·(1 − t); returns rects drawn
 * @property {() => void} clear
 */

/**
 * Afterimages (dash ghosts): capture every 3–4 ticks; each fades over `life` ticks stepping darker. Draw them
 * depth-tested just BEHIND the figure so a ghost never paints over the body leaving it.
 * @param {{ slots?: number, maxRects?: number, life?: number }} [o]  defaults 3 / 96 / 14
 * @returns {Afterimages}
 */
export function createAfterimages(o = {}) {
  const S = o.slots ?? 3, MR = o.maxRects ?? 96, LIFE = o.life ?? 14;
  const rects = new Int16Array(S * MR * 4), count = new Uint16Array(S), age = new Uint16Array(S).fill(65535);
  const ax = new Float64Array(S), ay = new Float64Array(S);
  let next = 0;
  /** @type {Afterimages} */
  const A = {
    slots: S, life: LIFE,
    capture(list, x, y) {
      const i = next; next = (next + 1) % S;
      const k = Math.min(list.nSil || list.n, MR);
      for (let j = 0; j < k; j++) { const q = (i * MR + j) * 4; rects[q] = list.rx[j]; rects[q + 1] = list.ry[j]; rects[q + 2] = list.rw[j]; rects[q + 3] = list.rh[j]; }
      count[i] = k; age[i] = 0; ax[i] = x; ay[i] = y;
    },
    step() { for (let i = 0; i < S; i++) if (age[i] < LIFE) age[i]++; },
    forEach(fn) {
      for (let i = 0; i < S; i++) {
        if (age[i] >= LIFE) continue;
        const t = age[i] / LIFE;
        for (let j = 0; j < count[i]; j++) { const q = (i * MR + j) * 4; fn(ax[i] + rects[q], ay[i] + rects[q + 1], rects[q + 2], rects[q + 3], t); }
      }
    },
    draw(fx, ramp, alpha = 0.42) {
      let n = 0;
      for (let i = 0; i < S; i++) {
        if (age[i] >= LIFE) continue;
        const t = age[i] / LIFE;
        const col = ramp[Math.min(ramp.length - 1, Math.floor(t * ramp.length))];
        const al = alpha * (1 - t);
        for (let j = 0; j < count[i]; j++) { const q = (i * MR + j) * 4; fx.rect(ax[i] + rects[q], ay[i] + rects[q + 1], rects[q + 2], rects[q + 3], col, al); n++; }
      }
      return n;
    },
    clear() { age.fill(65535); count.fill(0); },
  };
  return A;
}
