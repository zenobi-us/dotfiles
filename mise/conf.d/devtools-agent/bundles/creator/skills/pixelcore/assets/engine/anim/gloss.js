// @ts-check
// Metal and other glossy materials on figures: glints that face the light, and a check that a material ramp keeps
// its value steps under the scene's light (instead of washing to one flat colour).
//
//   const GL = createGlints(16);
//   glintDome(GL, u, v, ru, rv);             // build time: points over a round mass (helmet, dome, shell, lens, belly)
//   glintTube(GL, u0, v0, u1, v1, r);        //   … along a tube (arm plate, rail, pipe, a sword's edge)
//   glintAdd(GL, u, v, nu, nv, nz);          //   … or one point (u forward, v UP) with its normal (nz toward the camera)
//   // render, after fig.draw(b, x, y):
//   r.fx.style(FX_GLINT);                    // { blend: 'add', lit: false, gain: 1.3, z: <figure z> − 0.008 }
//   glintsDraw(r.fx, fig, GL, x, y, KEY, 0xfff4d8);   // KEY = { x, y, h, reach } a point light, or { dx, dy, dz }
//
//   rampUnderLight(ramp, light, { fill, litClamp })   // build time: how many of the ramp's steps stay apart under the
//                                                     // strongest light the figure meets (see references/characters.md)
//
// A glint is a Blinn-Phong highlight per point: the normal is turned with the figure (its turn and rotation), the
// half vector between the direction to the light and the view (0, 0, 1) decides how much it shines, and only the
// points above `thr` are drawn — 1 px, or a 3 px cross for the strongest when `cross` is on. Glints are UNLIT additive
// fx, so they stay near white where the lit albedo is capped by litClamp: that small hot pixel against darker bands is
// what reads as metal.
//
// Deterministic, allocation-free per frame.

/**
 * @typedef {Object} Glints
 * @property {Float64Array} u @property {Float64Array} v      rest-space points
 * @property {Float64Array} nu @property {Float64Array} nv @property {Float64Array} nz   unit normals (rest frame)
 * @property {number} n                                       points used
 * @property {Float64Array} k                                 strength of each point in the last glintsDraw (0..1)
 */

/** @param {number} [max] capacity (default 32) @returns {Glints} */
export function createGlints(max = 32) {
  return { u: new Float64Array(max), v: new Float64Array(max), nu: new Float64Array(max), nv: new Float64Array(max),
    nz: new Float64Array(max), n: 0, k: new Float64Array(max) };
}

/**
 * Add a glint point (build time). The normal need not be unit length.
 * @param {Glints} G @param {number} u @param {number} v
 * @param {number} nu forward @param {number} nv up @param {number} [nz] toward the camera (default 0.6: a surface that
 *   faces the viewer a little, like most of a rounded body)
 * @returns {number} index
 */
export function glintAdd(G, u, v, nu, nv, nz = 0.6) {
  if (G.n >= G.u.length) throw new Error('createGlints: capacity reached');
  const l = Math.hypot(nu, nv, nz) || 1, i = G.n++;
  G.u[i] = u; G.v[i] = v; G.nu[i] = nu / l; G.nv[i] = nv / l; G.nz[i] = nz / l;
  return i;
}

/**
 * Glint points over a round mass seen from the side: the centre and `rings` rings of `perRing` points, each with the
 * normal of a sphere (ellipsoid) there. Only the points whose normal sits halfway between the light and the viewer
 * pass the threshold, so the glint lands where a real highlight would and moves when the light or the turn moves.
 * @param {Glints} G @param {number} u @param {number} v   centre (rest space) @param {number} ru @param {number} rv  radii
 * @param {number} [rings] (default 2) @param {number} [perRing] (default 8)
 */
export function glintDome(G, u, v, ru, rv, rings = 2, perRing = 8) {
  glintAdd(G, u, v, 0, 0, 1);
  for (let k = 1; k <= rings; k++) {
    const rho = (0.85 * k) / rings, nz = Math.sqrt(1 - rho * rho);
    for (let i = 0; i < perRing; i++) {
      const a = (Math.PI * 2 * (i + 0.5 * (k & 1))) / perRing, ca = Math.cos(a), sa = Math.sin(a);
      glintAdd(G, u + ru * rho * ca, v + rv * rho * sa, rho * ca, rho * sa, nz);
    }
  }
}

/**
 * Glint points along a tube from (u0, v0) to (u1, v1) of radius r: `n` stations, three points around each (the
 * side facing up-forward, the front, the side facing down-back), normals of a cylinder.
 * @param {Glints} G @param {number} u0 @param {number} v0 @param {number} u1 @param {number} v1 @param {number} r
 * @param {number} [n] stations (default 3)
 */
export function glintTube(G, u0, v0, u1, v1, r, n = 3) {
  const du = u1 - u0, dv = v1 - v0, l = Math.hypot(du, dv) || 1, pu = -dv / l, pv = du / l;
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0.5 : i / (n - 1), cu = u0 + du * k, cv = v0 + dv * k;
    for (let j = -1; j <= 1; j++) {
      const ph = j * 0.9, s = Math.sin(ph), c = Math.cos(ph);
      glintAdd(G, cu + pu * r * s, cv + pv * r * s, pu * s, pv * s, c);
    }
  }
}

/**
 * Highlight strength of a surface normal for a light direction, seen from the front (view (0, 0, 1)). Screen space:
 * x right, y DOWN, z toward the camera. Returns 0..1: max(0, n·h)^sharp, 0 when the surface faces away.
 * @param {number} nx @param {number} ny @param {number} nz   unit normal
 * @param {number} lx @param {number} ly @param {number} lz   unit direction TO the light
 * @param {number} [sharp] exponent (default 16: a small, hard glint; 4–8 = a broad sheen)
 */
export function glintStrength(nx, ny, nz, lx, ly, lz, sharp = 16) {
  if (nx * lx + ny * ly + nz * lz <= 0) return 0;
  let hx = lx, hy = ly, hz = lz + 1;
  const hl = Math.hypot(hx, hy, hz) || 1; hx /= hl; hy /= hl; hz /= hl;
  const d = nx * hx + ny * hy + nz * hz;
  return d <= 0 ? 0 : Math.pow(d, sharp);
}

/**
 * @typedef {Object} GlintLight
 * @property {number} [x] @property {number} [y]   a point light (world px) …
 * @property {number} [h]                         … its height toward the camera, px (default 40: in front of the play plane)
 * @property {number} [reach]                     … and its reach, px (0 or omitted = no falloff)
 * @property {number} [dx] @property {number} [dy] @property {number} [dz]   or a direction TO the light (sun, moon):
 *                                                set dx / dy (screen, y down) and leave x / y undefined
 */

/** turned normal of point i, screen space */
const NS = new Float64Array(3);

/**
 * Draw the glints of a posed figure. Call after fig.finish() (the pose decides where each point is and which way
 * its normal faces) with the fx style already set (blend 'add', lit false, z just in front of the figure).
 * @param {{ rect: (x: number, y: number, w: number, h: number, c: number, a?: number) => any }} fx   r.fx
 * @param {import('./figure.js').Figure} fig @param {Glints} G
 * @param {number} x @param {number} y   the root the figure was drawn at
 * @param {GlintLight} L @param {number} color 0xRRGGBB
 * @param {number} [thr] strength a point must pass to show (default 0.5)
 * @param {number} [sharp] highlight exponent (default 16)
 * @param {boolean} [cross] a 3 px cross for points above 0.85 (figures ≥ 48 px; default false)
 * @returns {number} glints drawn
 */
export function glintsDraw(fx, fig, G, x, y, L, color, thr = 0.5, sharp = 16, cross = false) {
  const t = fig.turn, at = t < 0 ? -t : t, sg = t < 0 ? -1 : 1, s = Math.sqrt(at < 1 ? 1 - at * at : 0);
  const cr = Math.cos(fig.rot), sr = Math.sin(fig.rot);
  const point = L.x !== undefined && L.y !== undefined;
  let dlx = 0, dly = 0, dlz = 0;
  if (!point) { const l = Math.hypot(L.dx ?? 0, L.dy ?? 0, L.dz ?? 0.5) || 1; dlx = (L.dx ?? 0) / l; dly = (L.dy ?? 0) / l; dlz = (L.dz ?? 0.5) / l; }
  let drawn = 0;
  for (let i = 0; i < G.n; i++) {
    fig.at(G.u[i], G.v[i], NS);
    const px = x + NS[0], py = y + NS[1];
    // the normal in the figure's frame: turn about the vertical (the same convention as fig.z), then v up → y down, rot
    const nu = G.nu[i], nv = G.nv[i], nz = G.nz[i];
    const ax = nu * t + nz * s, az = -nu * s * sg + nz * at, ay = -nv;
    const nx = cr * ax - sr * ay, ny = sr * ax + cr * ay;
    let lx = dlx, ly = dly, lz = dlz, fall = 1;
    if (point) {
      lx = /** @type {number} */ (L.x) - px; ly = /** @type {number} */ (L.y) - py; lz = L.h ?? 40;
      const d = Math.hypot(lx, ly, lz) || 1; lx /= d; ly /= d; lz /= d;
      if (L.reach) { const r = Math.hypot(/** @type {number} */ (L.x) - px, /** @type {number} */ (L.y) - py) / L.reach; fall = r >= 1 ? 0 : 1 - r * r; }
    }
    const k = glintStrength(nx, ny, az, lx, ly, lz, sharp) * fall;
    G.k[i] = k;
    if (k < thr) continue;
    const a = Math.min(1, 0.45 + (k - thr) / Math.max(1e-3, 1 - thr));
    const X = Math.floor(px), Y = Math.floor(py);
    fx.rect(X, Y, 1, 1, color, a);
    if (cross && k > 0.85) { fx.rect(X - 1, Y, 1, 1, color, a * 0.5); fx.rect(X + 1, Y, 1, 1, color, a * 0.5); fx.rect(X, Y - 1, 1, 1, color, a * 0.5); fx.rect(X, Y + 1, 1, 1, color, a * 0.5); }
    drawn++;
  }
  return drawn;
}

/** sRGB byte → linear */
const lin = (/** @type {number} */ c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };

/**
 * @typedef {Object} RampLightCheck
 * @property {number} steps      ramp steps
 * @property {number} distinct   steps that stay visibly apart in value under the light (ΔL ≥ `minStep`)
 * @property {number} clipped    steps whose lit colour hits litClamp (they merge into one value)
 * @property {number[]} L        perceptual lightness (0..1, cube root of luminance) of each lit step
 */

/**
 * How a material ramp holds up under a light: every step lit by fill + light (the strongest value the figure
 * meets), capped at litClamp the way the composite caps it. Build-time check (allocates a small result).
 * If `distinct` < steps − 1: darken the ramp's top steps (keep brightest × light under litClamp), make the lit steps
 * less saturated (the light adds the hue), widen the value range toward black, or lower the light at the figure.
 * @param {ArrayLike<number>} ramp 0xRRGGBB dark → light
 * @param {ArrayLike<number>} light linear [r, g, b] at full strength (colour × intensity × lights.k × ~0.5 near a lamp)
 * @param {{ fill?: ArrayLike<number>, litClamp?: number, minStep?: number }} [o]  fill = env.ambient.near ([0.1,0.1,0.1]),
 *   litClamp (0.7), minStep (0.035)
 * @returns {RampLightCheck}
 */
export function rampUnderLight(ramp, light, o = {}) {
  const fill = o.fill ?? [0.1, 0.1, 0.1], cap = o.litClamp ?? 0.7, minStep = o.minStep ?? 0.035;
  /** @type {number[]} */ const L = [];
  let clipped = 0, distinct = 0;
  for (let i = 0; i < ramp.length; i++) {
    const c = ramp[i], a = [lin((c >> 16) & 255), lin((c >> 8) & 255), lin(c & 255)];
    let r = a[0] * (fill[0] + light[0]), g = a[1] * (fill[1] + light[1]), b = a[2] * (fill[2] + light[2]);
    const m = Math.max(r, g, b);
    if (m >= cap) { clipped++; r *= cap / m; g *= cap / m; b *= cap / m; }
    L.push(Math.cbrt(0.2126 * r + 0.7152 * g + 0.0722 * b));
    if (i === 0 || L[i] - L[i - 1] >= minStep) distinct++;
  }
  return { steps: ramp.length, distinct, clipped, L };
}
