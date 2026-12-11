// @ts-check
// Deterministic randomness + noise. All procedural generation must go through this module
// (never Math.random) so scenes bake identically every time and captures are reproducible.
//
//   const rng = makeRng(seed); rng() → [0,1); rng.range/int/chance/pick/signed; rng.fork(salt) → child stream
//   hash2(x, y, seed) / hash1(x, seed) → [0,1) (stable for negatives) · hashString(str) → uint32
//   valueNoise(x, y, seed) · fbm(x, y, octaves, seed, lac, gain) · noise1(t, seed) · worley / worleyInto
//
// Rule: one fork per subsystem/stage (rng.fork(1), rng.fork(2)…) so adding a consumer never shifts the
// numbers another consumer sees. World textures use hash2/valueNoise of WORLD coordinates (not rng()) so
// they continue across tiles and do not depend on paint order.

/**
 * mulberry32 PRNG. Returns a function producing floats in [0,1).
 * @param {number} seed
 */
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    /** float in [lo,hi) */
    range: (lo, hi) => lo + (hi - lo) * next(),
    /** int in [lo,hi] inclusive */
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    /** true with probability p */
    chance: (p) => next() < p,
    /** random element */
    pick: (/** @type {any[]} */ arr) => arr[Math.floor(next() * arr.length)],
    /** signed float in [-1,1) */
    signed: () => next() * 2 - 1,
    /** derive an independent child generator */
    fork: (salt = 0) => makeRng((Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) + salt * 0xC2B2AE35) >>> 0),
  });
}

/**
 * Integer hash → float in [0,1). Stable for negative coordinates.
 * @param {number} x @param {number} y @param {number} [seed]
 */
export function hash2(x, y, seed = 0) {
  let h = (Math.imul(x | 0, 0x27D4EB2D) ^ Math.imul(y | 0, 0x165667B1) ^ Math.imul(seed | 0, 0x9E3779B1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** 1D hash. @param {number} x @param {number} [seed] */
export const hash1 = (x, seed = 0) => hash2(x, 0x51ED, seed);

/**
 * FNV-1a hash of a string → uint32 (derive seeds from ids/names).
 * @param {string} str
 */
export function hashString(str) {
  let h = 0x811C9DC5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** @param {number} t */
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Value noise in [0,1], bilinear with smoothstep.
 * @param {number} x @param {number} y @param {number} [seed]
 */
export function valueNoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let xf = x - xi, yf = y - yi;
  xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf);
  // the four corner hashes are hash2() written out in place — the same arithmetic, bit for bit, as valueNoiseRef
  // below. Four non-inlined calls each return a boxed float: written as calls, this function is the top
  // allocation site of a scene bake.
  const hs = Math.imul(seed | 0, 0x9E3779B1);
  const hx0 = Math.imul(xi | 0, 0x27D4EB2D), hx1 = Math.imul((xi + 1) | 0, 0x27D4EB2D);
  const hy0 = Math.imul(yi | 0, 0x165667B1), hy1 = Math.imul((yi + 1) | 0, 0x165667B1);
  let h = (hx0 ^ hy0 ^ hs) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
  const a = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  h = (hx1 ^ hy0 ^ hs) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
  const b = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  h = (hx0 ^ hy1 ^ hs) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
  const c = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  h = (hx1 ^ hy1 ^ hs) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
  const d = ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

/**
 * valueNoise written with four hash2 calls: the readable reference of the in-place version (the same values, bit
 * for bit).
 * @param {number} x @param {number} y @param {number} [seed]
 */
export function valueNoiseRef(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

/**
 * Fractal Brownian motion of value noise, normalised to ~[0,1].
 * @param {number} x @param {number} y @param {number} [octaves] @param {number} [seed]
 * @param {number} [lacunarity] @param {number} [gain]
 */
export function fbm(x, y, octaves = 4, seed = 0, lacunarity = 2, gain = 0.5) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 131);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

/** 1D smooth noise in [0,1] (handy for time-based sway/flicker). @param {number} t @param {number} [seed] */
export const noise1 = (t, seed = 0) => valueNoise(t, 0.5, seed);

/**
 * Cellular (Worley) noise: returns [F1, F2, cellId] distances in cell units. Allocates a tuple — in hot loops
 * use worleyInto().
 * @param {number} x @param {number} y @param {number} [seed]
 * @returns {[number, number, number]}
 */
export function worley(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j;
      const px = cx + hash2(cx, cy, seed);
      const py = cy + hash2(cx, cy, seed + 7919);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; id = hash2(cx, cy, seed + 104729); }
      else if (d < f2) f2 = d;
    }
  }
  return [f1, f2, id];
}

/**
 * @typedef {Object} CellSample
 * @property {number} f1   distance to the nearest feature point (cell units)
 * @property {number} f2   distance to the second nearest
 * @property {number} id   [0,1) hash of the nearest cell (pick a tone with it)
 * @property {number} dx   nearest feature − sample point, x (shade a clump as a form: dy < 0 = upper half)
 * @property {number} dy
 */

/** @returns {CellSample} */
export const createCellSample = () => ({ f1: 9, f2: 9, id: 0, dx: 0, dy: 0 });

/**
 * Allocation-free Worley noise with the offset to the nearest feature (for clumps/stones shaded as forms).
 * @param {CellSample} out @param {number} x @param {number} y @param {number} [seed]
 * @returns {CellSample}
 */
export function worleyInto(out, x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0, dx = 0, dy = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j;
      const ox = cx + hash2(cx, cy, seed) - x;
      const oy = cy + hash2(cx, cy, seed + 7919) - y;
      const d = Math.sqrt(ox * ox + oy * oy);
      if (d < f1) { f2 = f1; f1 = d; id = hash2(cx, cy, seed + 104729); dx = ox; dy = oy; }
      else if (d < f2) f2 = d;
    }
  }
  out.f1 = f1; out.f2 = f2; out.id = id; out.dx = dx; out.dy = dy;
  return out;
}
