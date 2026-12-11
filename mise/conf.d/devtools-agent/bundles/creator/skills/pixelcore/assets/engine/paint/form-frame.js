// @ts-check
// paint/form-frame — FORM: which way each px of a shape faces and where it sits ON the surface. A form answers, per
// px, one record (the shared slot FRAME):
//
//   u, v      the px's place in the surface's OWN coordinates (un-foreshortened px): patterns are laid in these
//   du, dv    how many surface px one screen px covers along each axis (1 face-on, larger where the surface turns away)
//   nx, ny    the 2D normal the engine's light reads (−1..1, y down; 0, 0 = faces the viewer)
//   dz        depth bytes relative to the surface's base depth (< 0 nearer)
//   k         drawn size of a unit of the surface here (1 at the form's origin … 0 at a horizon)
//   ux, uy, vx, vy   the screen directions of the surface's two axes (what a ridge or a pattern's relief tilts along)
//   x, y      the buffer px itself (set by paintSurface, not by the form; counted from paintSurface's `origin` when
//             one is given): for marks that must stay whole px
// A form whose u, v are simply the px (formFlat with no origin, formRelief, formBevel) is FREE (`free: true`):
// paintSurface({ origin }) counts its u, v from that point, so a thing rebuilt at another place keeps the same inside
// (paintRecipe passes each instance's foot).
//
// Kinds (the CALLER chooses; nothing is guessed from what the thing is):
//   formFlat({ origin })                                     face-on
//   formPlane({ origin, pitch, yaw, roll, horizon, vanish }) a flat plane tilted to the viewer: its two axes projected,
//                                                            so what is laid on it foreshortens; with `horizon` its
//                                                            rows converge
//   formRound({ of, box, bands, light })                     sphere, dome, cylinder, cylinderX, cone: coordinates wrap
//                                                            round it, tone in bands that follow it
//   formRelief({ shape | surface, round, bulge, bumps })     an organic mass from its own outline
//   formBevel(shape, { width, profile })                     bevel, chamfer, round edge, ridge or groove from the
//                                                            distance to the edge
//   formHeight(base, { height })                             any height field h(u, v) on a base form
//   formRidged(base, { along, period, profile })             ridges, steps, folds, overlapping courses in the base's u, v
//   formFacet(base, { cell })                                cut facets in the base's u, v
//   formOf(desc, box, o)                                     from a plan entry
//
// A form never paints and never holds a tone: paintSurface (form-surface.js) reads it. Every form is a pure function of
// the px, so on a background plane it is rigid. Angles are degrees. Default lengths scale with the frame
// (core/scale.js); an explicit length is px of the caller's buffer.

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';
import { PixelBuf } from '../gfx/pixelbuf.js';
import { bandShare, bandTilt, quantNormal, reliefNormals, SHAPE_N } from './surface.js';
import { facetCell, FACET } from './cliff.js';
import { shapeFields, shapeSurface } from './form-shape.js';

/** Result slot every form writes (no allocation per px). */
export const FRAME = { u: 0, v: 0, du: 1, dv: 1, nx: 0, ny: 0, dz: 0, k: 1, ux: 1, uy: 0, vx: 0, vy: 1, x: 0, y: 0 };

/**
 * @typedef {{ kind: string, at: (x: number, y: number, F: typeof FRAME) => boolean,
 *   to?: (u: number, v: number, out: Float32Array) => boolean, free?: boolean }} Form
 *   at: fills F for buffer px (x, y); false = the px is off the form · to: surface point → out[0] x, out[1] y, out[2] k
 *   (false = not on the visible side)
 * @typedef {import('./form-shape.js').Shape} Shape
 */

/**
 * Where the FREE forms (formFlat with no origin, formRelief, formBevel) count their u, v from: paintSurface sets it to
 * its `origin` for the surface it paints and back to 0, 0 after. Not for callers.
 */
export const formAnchor = { x: 0, y: 0 };

const D2R = Math.PI / 180;
const MAX_STRETCH = 8;                                   // du, dv are capped: past this a surface is edge-on
const BN_LIGHT = Object.freeze([-0.5, -1]);

/** @param {typeof FRAME} F */
function resetAxes(F) { F.ux = 1; F.uy = 0; F.vx = 0; F.vy = 1; F.k = 1; F.dz = 0; }

/**
 * FACE-ON: u, v are the px themselves (from `origin`), the normal faces the viewer.
 * @param {{ origin?: ArrayLike<number> }} [o] @returns {Form}
 */
export function formFlat(o = {}) {
  const ox = o.origin ? o.origin[0] : 0, oy = o.origin ? o.origin[1] : 0;
  const free = !o.origin;
  return {
    kind: 'flat', free,
    at(x, y, F) { F.u = x - ox; F.v = y - oy; if (free) { F.u -= formAnchor.x; F.v -= formAnchor.y; } F.du = 1; F.dv = 1; F.nx = 0; F.ny = 0; resetAxes(F); return true; },
    to(u, v, out) { out[0] = ox + u + (free ? formAnchor.x : 0); out[1] = oy + v + (free ? formAnchor.y : 0); out[2] = 1; return true; },
  };
}

/**
 * A FLAT PLANE TILTED TO THE VIEWER. The plane's own axes u (along) and v (across, down the plane) are turned in
 * space and projected, so one screen px covers 1 / cos(yaw) surface px along u and 1 / cos(pitch) along v: whatever is
 * laid in u, v is squeezed the way the plane is, and the normal says which way it faces, so the two faces of a pitched
 * pair take different light.
 *   pitch > 0  faces UP (its top edge is farther from the viewer); < 0 faces down
 *   yaw > 0    faces LEFT (its right edge is nearer); < 0 faces right
 *   roll       turns the plane in the picture (clockwise), so its courses can run up a slope. In depth (horizon /
 *              vanish) the whole construction turns about the origin: the horizon itself tilts
 *   horizon    y px the plane's rows converge to (a ground or a ceiling seen in depth): sizes shrink to nothing there;
 *              `vanish` (x px, default the origin's x) is where its columns meet. With `yaw` the plane's own axes are
 *              TURNED ON IT by that angle (a ground seen at an angle: its two sets of lines run to two points on the
 *              horizon); the plane still faces the way its pitch says
 *   vanish: [x, y] without `horizon`: the same for a yawed plane (a wall in depth), its rows meeting at that point
 *   axes: [ax, ay, bx, by]  instead of the angles, the projection itself: the screen vector one surface px along u
 *              covers, and one along v (an oblique box top, a sheared side, anything measured off a reference); give
 *              `normal: [nx, ny]` with it (else the angles' normal is used)
 * At the origin a unit of the surface is drawn at full size (k = 1).
 * @param {{ origin?: ArrayLike<number>, pitch?: number, yaw?: number, roll?: number, horizon?: number | null,
 *   vanish?: number | ArrayLike<number> | null, tilt?: number, depth?: number, span?: number, unit?: any,
 *   axes?: ArrayLike<number> | null, normal?: ArrayLike<number> | null }} [o]
 *   tilt: length of the 2D normal at a 45° turn (0.6) · depth: bytes of dz from the origin to `span` px behind it (0) ·
 *   span px (64 at 640 × 360, scaled)
 * @returns {Form}
 */
export function formPlane(o = {}) {
  const S = scaleOf(o.unit), ox = o.origin ? o.origin[0] : 0, oy = o.origin ? o.origin[1] : 0;
  const hor = o.horizon === undefined ? null : o.horizon, van = o.vanish === undefined ? null : o.vanish;
  const wall = hor === null && van !== null && typeof van !== 'number';
  let pitchDeg = o.pitch ?? 0;
  if (hor !== null && pitchDeg === 0) pitchDeg = oy > hor ? 60 : -60;
  const clampA = (/** @type {number} */ a) => Math.max(-83, Math.min(83, a)) * D2R;
  const p = clampA(pitchDeg), w = clampA(o.yaw ?? 0), r = (o.roll ?? 0) * D2R;
  const cp = Math.cos(p), sp = Math.sin(p), cw = Math.cos(w), sw = Math.sin(w), cr = Math.cos(r), sr = Math.sin(r);
  // the plane's axes in space (x right, y down, z into the picture): yaw about y, then pitch about x
  //   U = (cw, −sw·sp, −sw·cp)   V = (0, cp, −sp)   N = (−sw, −cw·sp, −cw·cp)
  const tl = (o.tilt ?? 0.6) / Math.SQRT1_2;
  let n0x = -sw * tl, n0y = -cw * sp * tl;
  { const nl = Math.hypot(n0x, n0y); if (nl > 1) { n0x /= nl; n0y /= nl; } }
  const depth = o.depth ?? 0, span = Math.max(1, o.span ?? S.px(64));
  if (hor !== null || wall) {
    // ---- in depth: sizes fall to nothing at the horizon (rows) or at the vanishing point (a wall's columns)
    const VX = wall ? /** @type {ArrayLike<number>} */ (van)[0] : typeof van === 'number' ? van : ox;
    const VY = wall ? /** @type {ArrayLike<number>} */ (van)[1] : /** @type {number} */ (hor);
    const s0 = wall ? ox - VX : oy - VY;
    if (!s0) throw new Error('formPlane: the origin lies on the horizon (or the vanishing point): no size there');
    // a ground or a ceiling with a yaw: its axes turned ON the plane (two-point); the across stretch is then 1
    const turned = !wall && sw !== 0, ct = turned ? cw : 1, st = turned ? sw : 0;
    const a0 = 1 / (wall ? cw : cp), b0 = turned ? 1 : 1 / (wall ? cp : cw);   // stretch at the origin: into the depth, across it
    if (turned) n0x = 0;
    // a roll: the whole construction about the origin (px are un-turned on the way in, axes and normal turned on the way out)
    const rolled = sr !== 0, plain = !turned && !rolled;
    const rnx = n0x * cr - n0y * sr, rny = n0x * sr + n0y * cr, CAP = MAX_STRETCH * 4;
    return {
      kind: 'plane',
      at(x, y, F) {
        let X = x + 0.5, Y = y + 0.5;
        if (rolled) { const dx = X - ox, dy = Y - oy; X = ox + dx * cr + dy * sr; Y = oy - dx * sr + dy * cr; }
        const s = wall ? X - VX : Y - VY, k = s / s0;
        if (!(k > 0.02)) return false;
        const deep = s0 * a0 * (1 - 1 / k);                          // surface px into the depth (0 at the origin, < 0 farther)
        const side = wall ? (Y - VY) / k - (oy - VY) : (X - VX) / k - (ox - VX);
        const dd = a0 / (k * k), ds = b0 / k;                        // surface px one screen px covers: into the depth, across it
        if (wall) { F.u = deep; F.v = side * b0; F.du = Math.min(CAP, dd); F.dv = Math.min(CAP, ds); }
        else if (!turned) { F.v = deep; F.u = side * b0; F.dv = Math.min(CAP, dd); F.du = Math.min(CAP, ds); }
        else {
          F.u = side * ct - deep * st; F.v = side * st + deep * ct;
          const ac = Math.abs(ct), as = Math.abs(st);
          F.du = Math.min(CAP, ac * ds + as * dd); F.dv = Math.min(CAP, as * ds + ac * dd);
        }
        F.k = k;
        F.dz = depth ? Math.round(Math.max(-1, Math.min(1, 1 - k)) * depth) : 0;
        if (plain) { F.nx = n0x; F.ny = n0y; F.ux = 1; F.uy = 0; F.vx = 0; F.vy = 1; return true; }
        // the screen directions of the surface's axes here: across (1, 0), into the depth along the line to the vanishing point
        let ax_ = 1, ay_ = 0, bx_ = 0, by_ = 1;
        if (turned) {
          const tx = (side + (ox - VX)) * k * k / (s0 * a0), ty = k * k / a0;       // d(screen) / d(deep)
          const sx = k;                                                           // d(screen x) / d(side)
          ax_ = ct * sx - st * tx; ay_ = 0 - st * ty; bx_ = st * sx + ct * tx; by_ = ct * ty;
          const la = Math.hypot(ax_, ay_) || 1, lb = Math.hypot(bx_, by_) || 1;
          ax_ /= la; ay_ /= la; bx_ /= lb; by_ /= lb;
        }
        F.ux = ax_ * cr - ay_ * sr; F.uy = ax_ * sr + ay_ * cr; F.vx = bx_ * cr - by_ * sr; F.vy = bx_ * sr + by_ * cr;
        F.nx = rnx || 0; F.ny = rny || 0;
        return true;
      },
      to(u, v, out) {
        const sd = turned ? u * ct + v * st : wall ? v : u, dp = turned ? v * ct - u * st : wall ? u : v;
        const side = sd / b0, q = 1 - dp / (s0 * a0);
        if (!(q > 0)) return false;
        const k = 1 / q;
        let X, Y;
        if (wall) { X = VX + s0 * k; Y = VY + (side + (oy - VY)) * k; } else { Y = VY + s0 * k; X = VX + (side + (ox - VX)) * k; }
        if (rolled) { const dx = X - ox, dy = Y - oy; X = ox + dx * cr - dy * sr; Y = oy + dx * sr + dy * cr; }
        out[0] = X; out[1] = Y; out[2] = k;
        return k > 0.02;
      },
    };
  }
  // ---- parallel projection: screen = origin + u·A + v·B (then the roll)
  const ax0 = cw, ay0 = -sw * sp, bx0 = 0, by0 = cp, A = o.axes ?? null;
  const ax = A ? A[0] : ax0 * cr - ay0 * sr, ay = A ? A[1] : ax0 * sr + ay0 * cr, bx = A ? A[2] : bx0 * cr - by0 * sr, by = A ? A[3] : bx0 * sr + by0 * cr;
  const det = ax * by - ay * bx || 1e-6;
  const la = Math.hypot(ax, ay) || 1e-6, lb = Math.hypot(bx, by) || 1e-6;
  const du = Math.min(MAX_STRETCH, 1 / la), dv = Math.min(MAX_STRETCH, 1 / lb);
  const nx = o.normal ? o.normal[0] : n0x * cr - n0y * sr, ny = o.normal ? o.normal[1] : n0x * sr + n0y * cr;
  const uz = -sw * cp, vz = -sp;
  return {
    kind: 'plane',
    at(x, y, F) {
      const dx = x + 0.5 - ox, dy = y + 0.5 - oy;
      F.u = (dx * by - dy * bx) / det; F.v = (dy * ax - dx * ay) / det;
      F.du = du; F.dv = dv; F.nx = nx || 0; F.ny = ny || 0;
      F.ux = ax / la; F.uy = ay / la; F.vx = bx / lb; F.vy = by / lb; F.k = 1;
      F.dz = depth ? Math.round(Math.max(-1, Math.min(1, (F.u * uz + F.v * vz) / span)) * depth) : 0;
      return true;
    },
    to(u, v, out) { out[0] = ox + u * ax + v * bx; out[1] = oy + u * ay + v * by; out[2] = 1; return true; },
  };
}

/**
 * A ROUND form in a box: 'sphere' (an ellipse in the box), 'dome' (the upper half, standing on the box's bottom
 * edge), 'cylinder' (axis vertical), 'cylinderX' (axis lying), 'cone' (apex at the top centre). Its u, v WRAP round it
 * (u = arc length round the axis, v along it; on a sphere longitude and latitude), so a pattern crowds toward the
 * limb the way the thing turns away; du, dv grow there. Its tone falls in BANDS THAT FOLLOW THE FORM toward `light`
 * (a lit cap or stripe, a body, a shade side: surface.js bandShare), each band one normal, never ring × sector cells.
 * @param {{ of?: 'sphere' | 'dome' | 'cylinder' | 'cylinderX' | 'cone', box: ArrayLike<number>, bands?: number,
 *   light?: ArrayLike<number>, cut?: ArrayLike<number> | null, tilt?: ArrayLike<number> | null, frontal?: number, depth?: number }} o
 *   box [x, y, w, h] px · bands 3..6 (0 = by the box: 3 under 18 px, 4 under 30 px, else 5) · light: direction TOWARD
 *   the key in the picture ([-0.5, -1]) · cut: your own band limits 0..1 (lit → shade), bands = cut.length + 1 ·
 *   tilt: HOW HARD THE KEY MODELS THE BANDS: the signed length of each band's normal along the light, most lit first
 *   (one per band), or [lit, shade] spread evenly over them. Default: the band table without `cut`, [0.82, −0.68]
 *   with it (a hard mass: its shade band loses about 40 % of the key). A soft or pale mass wants a gentle pair such
 *   as [0.6, −0.3], or its shade side goes near black under a plain key ·
 *   frontal 0..0.8: how much the light comes from the viewer's side (0.5) · depth: bytes the middle sits nearer (3)
 * @returns {Form}
 */
export function formRound(o) {
  const of = o.of ?? 'sphere', bx = o.box[0], by = o.box[1], bw = Math.max(1, o.box[2]), bh = Math.max(1, o.box[3]);
  if (!['sphere', 'dome', 'cylinder', 'cylinderX', 'cone'].includes(of)) throw new Error(`formRound: unknown of '${of}' (sphere, dome, cylinder, cylinderX, cone)`);
  const short = of === 'cylinder' ? bw : of === 'cylinderX' ? bh : Math.min(bw, bh);
  const cut = o.cut && o.cut.length ? o.cut : null;
  const steps = cut ? cut.length + 1 : Math.max(3, Math.min(6, o.bands || (short < 18 ? 3 : short < 30 ? 4 : 5)));
  const li = o.light ?? BN_LIGHT, ll = Math.hypot(li[0], li[1]) || 1, lx = li[0] / ll, ly = li[1] / ll, az = o.frontal ?? 0.5;
  const depth = o.depth ?? 3, ot = o.tilt && o.tilt.length ? o.tilt : null;
  // one signed normal length per band, most lit first
  /** @type {ArrayLike<number>} */ let tilt;
  if (ot && ot.length === steps) tilt = ot;
  else if (ot || cut) {
    const t0 = ot ? ot[0] : 0.82, t1 = ot ? ot[ot.length - 1] : -0.68, tt = new Float64Array(steps);
    for (let i = 0; i < steps; i++) tt[i] = steps > 1 ? (cut && !ot ? 0.82 - (1.5 * i) / (steps - 1) : t0 + ((t1 - t0) * i) / (steps - 1)) : 0;
    tilt = tt;
  } else tilt = bandTilt(steps);
  const cx = bx + bw / 2, rx = bw / 2, cy = of === 'dome' ? by + bh : by + bh / 2, ry = of === 'dome' ? bh : bh / 2;
  const slant = Math.hypot(rx, bh), sb = Math.min(0.95, rx / slant), cb = Math.sqrt(1 - sb * sb);
  /** band normal for a true normal (a, b): one normal per band, along the light's axis @param {number} a @param {number} b @param {typeof FRAME} F */
  const band = (a, b, F) => {
    const s = bandShare(a, b, lx, ly, az);
    let lv = 0;
    if (cut) { while (lv < cut.length && s > cut[lv]) lv++; } else {
      const n = steps, c = n === 3 ? C3 : n === 4 ? C4 : n === 5 ? C5 : C6;
      while (lv < c.length && s > c[lv]) lv++;
    }
    const t = tilt[lv];
    F.nx = lx * t || 0; F.ny = ly * t || 0;
  };
  return {
    kind: 'round',
    at(x, y, F) {
      const a = (x + 0.5 - cx) / rx;
      resetAxes(F);
      if (of === 'cylinder') {
        if (a < -1 || a > 1) return false;
        const c = Math.sqrt(1 - a * a);
        F.u = Math.asin(a) * rx; F.v = y - by; F.du = Math.min(MAX_STRETCH, 1 / Math.max(1e-3, c)); F.dv = 1;
        band(a, 0, F); F.dz = -Math.round(c * depth); return true;
      }
      if (of === 'cylinderX') {
        const b = (y + 0.5 - cy) / ry;
        if (b < -1 || b > 1) return false;
        const c = Math.sqrt(1 - b * b);
        F.v = Math.asin(b) * ry; F.u = x - bx; F.dv = Math.min(MAX_STRETCH, 1 / Math.max(1e-3, c)); F.du = 1;
        band(0, b, F); F.dz = -Math.round(c * depth); return true;
      }
      if (of === 'cone') {
        const t = (y + 0.5 - by) / bh;
        if (t <= 0 || t > 1) return false;
        const q = a / t;
        if (q < -1 || q > 1) return false;
        const c = Math.sqrt(1 - q * q);
        F.u = Math.asin(q) * rx; F.v = t * slant; F.du = Math.min(MAX_STRETCH, 1 / Math.max(1e-3, t * c)); F.dv = slant / bh;
        band(q * cb, -sb, F); F.dz = -Math.round(c * depth); return true;
      }
      const b = (y + 0.5 - cy) / ry, r2 = a * a + b * b;
      if (r2 > 1 || (of === 'dome' && b > 0)) return false;
      const c = Math.sqrt(1 - r2), cl = Math.sqrt(Math.max(1e-6, 1 - b * b));
      F.u = Math.asin(Math.max(-1, Math.min(1, a / cl))) * rx; F.v = Math.asin(b) * ry;
      F.du = Math.min(MAX_STRETCH, 1 / Math.max(1e-3, c)); F.dv = Math.min(MAX_STRETCH, 1 / cl);
      band(a, b, F); F.dz = -Math.round(c * depth);
      return true;
    },
    // k: a thing lying on the form is squeezed where the form turns away, by the cosine of the turn along one axis
    // only: its drawn size (the root of its drawn area) falls as √cos toward the limb
    to(u, v, out) {
      if (of === 'cylinder') { const l = u / rx; if (l < -1.5 || l > 1.5) return false; out[0] = cx + Math.sin(l) * rx; out[1] = by + v; out[2] = Math.sqrt(Math.cos(l)); return true; }
      if (of === 'cylinderX') { const l = v / ry; if (l < -1.5 || l > 1.5) return false; out[0] = bx + u; out[1] = cy + Math.sin(l) * ry; out[2] = Math.sqrt(Math.cos(l)); return true; }
      if (of === 'cone') { const t = v / slant, l = u / rx; if (t <= 0 || t > 1 || l < -1.5 || l > 1.5) return false; out[0] = cx + Math.sin(l) * rx * t; out[1] = by + t * bh; out[2] = Math.sqrt(Math.cos(l)); return true; }
      const lon = u / rx, lat = v / ry;
      if (lon < -1.5 || lon > 1.5 || lat < -1.5 || lat > 1.5 || (of === 'dome' && lat > 0)) return false;
      out[0] = cx + Math.sin(lon) * Math.cos(lat) * rx; out[1] = cy + Math.sin(lat) * ry; out[2] = Math.sqrt(Math.cos(lon) * Math.cos(lat));
      return true;
    },
  };
}
// the band limits of surface.js (share of the way from the most lit point to the far edge)
const C3 = Object.freeze([0.3, 0.72]), C4 = Object.freeze([0.2, 0.47, 0.76]), C5 = Object.freeze([0.14, 0.34, 0.57, 0.8]), C6 = Object.freeze([0.11, 0.27, 0.45, 0.64, 0.83]);

/** bumps already named by reliefNotice (each set once a page; at most 8 kept) @type {string[]} */
const RELIEF_SAID = [];
/**
 * The one console line for bumps that were given and leave the face flat: of the px more than `round` px from the
 * outline (at least 256 of them) under a tenth carry a turned normal. Build time only.
 * @param {ReadonlyArray<readonly [number, number]>} bumps @param {ReadonlyArray<number> | undefined} tilt
 * @param {ArrayLike<number>} solid @param {ArrayLike<number>} dist @param {Int8Array} N @param {number} n @param {number} round
 */
function reliefNotice(bumps, tilt, solid, dist, N, n, round) {
  let face = 0, turned = 0;
  for (let i = 0; i < n; i++) {
    if (!solid[i] || dist[i] < round) continue;
    face++;
    if (N[i * 2] !== 0 || N[i * 2 + 1] !== 0) turned++;
  }
  if (face < 256 || turned * 10 >= face) return;
  const key = JSON.stringify(bumps);
  if (RELIEF_SAID.indexOf(key) >= 0 || RELIEF_SAID.length >= 8) return;
  RELIEF_SAID.push(key);
  const cut = 0.5 * (tilt && tilt.length ? tilt[0] : 0.4), hf = bumps.reduce((m, b) => Math.max(m, b[0] * b[1]), 0);
  if (typeof console !== 'undefined') console.warn(`[formRelief] bumps ${key} turn ${Math.round((100 * turned) / face)} % of the face (${face} px more than round ${round} px from the outline): ` +
    `they are under the facet cut-off (a px turns where the height changes by ${Math.round(cut * 100) / 100} px per px; the steepest of these has height × frequency ${Math.round(hf * 1000) / 1000}), so the face stays flat and takes one tone. ` +
    'Raise a bump\'s height × frequency to about 0.2 (at 640 × 360 [[0.05, 4], [0.14, 1.4]] turns over half the face), add `ledges`, or lower tilt[0].');
}

/**
 * An ORGANIC MASS from its own outline: the relief of surface.js reliefNormals (a dome from the distance to the edge
 * plus swells and knobs, cut into flat facets) as a form, for a shape or a Surface. u, v are the px.
 * @param {{ shape?: Shape, surface?: any, x?: number, y?: number, round?: number, bulge?: number,
 *   bumps?: ReadonlyArray<readonly [number, number]>, facets?: number, tilt?: ReadonlyArray<number>, grain?: number,
 *   ledges?: any, seed?: number, depth?: number, unit?: any }} o
 *   shape (or surface + its x, y in the buffer) · round px over which the outline rounds off (10 at 640 × 360, scaled) ·
 *   bulge px · bumps [[frequency per px, height px], …] (scaled) · depth: bytes the middle sits nearer (3)
 * THE FACET CUT-OFF: a px turns only where the height changes by about 0.2 px per px or more (half of tilt[0]); under
 * that it stays flat. The outline always turns (the dome over `round` px); the FACE beyond it turns only under bumps
 * whose height × frequency reaches about 0.2: [[0.05, 4], [0.14, 1.4]] at 640 × 360 turns over half of it,
 * [[0.012, 3]] none, and the default bumps ([[0.02, 3.5], [0.065, 1.2]]: slow swells) under a fiftieth. So a mass
 * with a face deeper than `round` px gets bumps of its own, `ledges`, or a second form over it (formFacet). Bumps
 * that are GIVEN and leave more than nine tenths of such a face flat are named once on the console.
 * @returns {Form}
 */
export function formRelief(o) {
  const S = scaleOf(o.unit), k = S.k, shape = o.shape ?? null;
  const surf = o.surface ?? (shape ? shapeSurface(shape) : null);
  if (!surf) throw new Error('formRelief: needs a shape or a surface');
  const ox = shape ? shape.x : o.x ?? 0, oy = shape ? shape.y : o.y ?? 0, W = surf.w, H = surf.h;
  const round = Math.max(1, o.round ?? S.px(10)), depth = o.depth ?? 3;
  const bumps = o.bumps ?? [[0.02 / k, 3.5 * k], [0.065 / k, 1.2 * k]];
  const tmp = new PixelBuf(W, H);
  for (let i = 0; i < W * H; i++) if (surf.solid[i]) tmp.aux[i * 4] = 128;
  reliefNormals(tmp, surf, { seed: o.seed ?? 0, round, bulge: o.bulge, bumps, facets: o.facets, tilt: o.tilt, grain: o.grain, ledges: o.ledges });
  const N = new Int8Array(W * H * 2), dist = surf.dist;
  for (let i = 0; i < W * H; i++) { N[i * 2] = tmp.aux[i * 4 + 2] - 128; N[i * 2 + 1] = tmp.aux[i * 4 + 3] - 128; }
  if (o.bumps && !o.ledges) reliefNotice(o.bumps, o.tilt, surf.solid, dist, N, W * H, round);
  return {
    kind: 'relief', free: true,
    at(x, y, F) {
      const i = x - ox, j = y - oy;
      if (i < 0 || j < 0 || i >= W || j >= H) return false;
      const q = j * W + i;
      if (!surf.solid[q]) return false;
      F.u = x - formAnchor.x; F.v = y - formAnchor.y; F.du = 1; F.dv = 1; F.nx = N[q * 2] / 127; F.ny = N[q * 2 + 1] / 127; resetAxes(F);
      F.dz = -Math.round(Math.min(1, dist[q] / round) * depth);
      return true;
    },
    to(u, v, out) { out[0] = u + formAnchor.x; out[1] = v + formAnchor.y; out[2] = 1; return true; },
  };
}

/**
 * EDGE FORM from the distance to the shape's edge. u, v are the px.
 *   'bevel'    a band `width` px wide round the edge faces out, the middle stays flat (a slab, a board, a block)
 *   'chamfer'  the same, cut at 45° (a shorter normal: a duller edge)
 *   'round'    two levels: the outer half faces out strongly, the inner half half as much (a pillowed edge)
 *   'ridge'    the whole shape slopes up from its edge to its middle line (a hipped or pitched mass seen from above,
 *              a blade, a fold)
 *   'groove'   the band faces IN (a sunk panel, an inset, a slot)
 * The slope's direction is the edge's own, snapped to `facets` directions so each side takes one tone.
 * @param {Shape} shape
 * @param {{ width?: number, profile?: 'bevel' | 'chamfer' | 'round' | 'ridge' | 'groove', tilt?: number, facets?: number,
 *   depth?: number }} [o] width px (2; a line weight, not scaled) · tilt: normal length (0.75) · facets 8 ·
 *   depth: bytes the raised part sits nearer (2)
 * @returns {Form}
 */
export function formBevel(shape, o = {}) {
  const prof = o.profile ?? 'bevel', f = shapeFields(shape), W = shape.w, H = shape.h, facets = o.facets ?? 8, depth = o.depth ?? 2;
  if (!['bevel', 'chamfer', 'round', 'ridge', 'groove'].includes(prof)) throw new Error(`formBevel: unknown profile '${prof}' (bevel, chamfer, round, ridge, groove)`);
  const width = prof === 'ridge' ? Math.max(1, f.max) : Math.max(1, o.width ?? 2), tilt = o.tilt ?? (prof === 'chamfer' ? 0.5 : 0.75);
  const N = new Int8Array(W * H * 2), T1 = [tilt], raw = f.raw;
  const R = (/** @type {number} */ i, /** @type {number} */ j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : raw[j * W + i]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const q = j * W + i, d = f.dist[q];
    if (!d || d > width) continue;
    // outward = down the distance field (a 3 × 3 slope: steady along a straight edge, turning at a corner)
    const gx = R(i + 1, j - 1) + 2 * R(i + 1, j) + R(i + 1, j + 1) - R(i - 1, j - 1) - 2 * R(i - 1, j) - R(i - 1, j + 1);
    const gy = R(i - 1, j + 1) + 2 * R(i, j + 1) + R(i + 1, j + 1) - R(i - 1, j - 1) - 2 * R(i, j - 1) - R(i + 1, j - 1);
    const gl = Math.hypot(gx, gy);
    if (gl < 1e-6) continue;
    const sgn = prof === 'groove' ? 1 : -1;
    quantNormal((sgn * gx) / gl, (sgn * gy) / gl, facets, T1);
    const lv = prof === 'round' && d > width / 2 ? 0.5 : 1;
    N[q * 2] = Math.round(SHAPE_N.nx * lv * 127); N[q * 2 + 1] = Math.round(SHAPE_N.ny * lv * 127);
  }
  return {
    kind: 'bevel', free: true,
    at(x, y, F) {
      const i = x - shape.x, j = y - shape.y;
      if (i < 0 || j < 0 || i >= W || j >= H) return false;
      const q = j * W + i, d = f.dist[q];
      if (!d) return false;
      F.u = x - formAnchor.x; F.v = y - formAnchor.y; F.du = 1; F.dv = 1; F.nx = N[q * 2] / 127; F.ny = N[q * 2 + 1] / 127; resetAxes(F);
      const t = Math.min(1, (d - 1) / width);
      F.dz = prof === 'groove' ? Math.round((d <= width ? 1 - t : 0) * depth) - depth : -Math.round(t * depth);
      return true;
    },
    to(u, v, out) { out[0] = u + formAnchor.x; out[1] = v + formAnchor.y; out[2] = 1; return true; },
  };
}

/**
 * A HEIGHT FIELD on a base form: `height(u, v)` px out of the surface, in the base's own coordinates. Its slope tilts
 * the base's normal along the surface's projected axes and is snapped to `facets` directions × two levels, so every
 * slope takes one flat tone; higher px sit nearer.
 * @param {Form} base @param {{ height: (u: number, v: number) => number, gain?: number, facets?: number,
 *   tilt?: ReadonlyArray<number>, depth?: number }} o gain: normal per unit of slope (0.9) · facets 8 · tilt levels
 *   ([0.4, 0.75]) · depth: bytes nearer per px of height (0.5)
 * @returns {Form}
 */
export function formHeight(base, o) {
  const h = o.height, gain = o.gain ?? 0.9, facets = o.facets ?? 8, tilt = o.tilt ?? HT, depth = o.depth ?? 0.5;
  return {
    kind: base.kind + '+height', free: base.free,
    at(x, y, F) {
      if (!base.at(x, y, F)) return false;
      const u = F.u, v = F.v, eu = Math.max(1, F.du), ev = Math.max(1, F.dv);
      const su = (h(u + eu, v) - h(u - eu, v)) / (2 * eu), sv = (h(u, v + ev) - h(u, v - ev)) / (2 * ev);
      const nx = F.nx - (su * F.ux + sv * F.vx) * gain, ny = F.ny - (su * F.uy + sv * F.vy) * gain;
      if (su !== 0 || sv !== 0) { quantNormal(nx, ny, facets, tilt); F.nx = SHAPE_N.nx; F.ny = SHAPE_N.ny; }
      F.dz -= Math.round(h(u, v) * depth);
      return true;
    },
    to: base.to,
  };
}
const HT = Object.freeze([0.4, 0.75]);

/**
 * RIDGES laid in the base form's coordinates: lines that run along `along` ('u' or 'v'), `period` surface px apart,
 * with a cross-section:
 *   'round'  a rounded rib: one side faces one way, the crown flat, the other side the other way (flutes, rolls, furrows)
 *   'vee'    two flat faces meeting on a crest (folds, pleats, corrugation)
 *   'saw'    each course a face tipped back with a drop edge at its far end (overlapping courses, laps, louvres)
 *   'step'   flat treads with a drop edge (steps, terraces, ledges)
 * The tilt is applied along the surface's own projected axis, so on a tilted plane the ridges foreshorten and lean
 * with it, and on a round form they wrap. Where a ridge would be under 3 px on screen it is left out (the base only).
 * @param {Form} base
 * @param {{ along?: 'u' | 'v', period?: number, profile?: 'round' | 'saw' | 'step' | 'vee', depth?: number, tilt?: number,
 *   jitter?: number, seed?: number, unit?: any }} [o] period surface px (8 at 640 × 360, scaled) · depth: bytes a crest
 *   sits nearer (2) · tilt: normal length of a ridge face (0.75) · jitter 0..1: how much each line wanders (0)
 * @returns {Form}
 */
export function formRidged(base, o = {}) {
  const S = scaleOf(o.unit), alongU = (o.along ?? 'u') === 'u', period = Math.max(2, o.period ?? S.px(8)), prof = o.profile ?? 'round';
  if (!['round', 'saw', 'step', 'vee'].includes(prof)) throw new Error(`formRidged: unknown profile '${prof}' (round, saw, step, vee)`);
  const depth = o.depth ?? 2, tilt = o.tilt ?? 0.75, jit = o.jitter ?? 0, seed = o.seed ?? 0;
  return {
    kind: base.kind + '+ridged', free: base.free,
    at(x, y, F) {
      if (!base.at(x, y, F)) return false;
      const d = alongU ? F.dv : F.du;
      if (period / d < 3) return true;                                // too fine to draw here: the base form alone
      let c = alongU ? F.v : F.u;
      if (jit > 0) c += (valueNoise((alongU ? F.u : F.v) / (period * 3), Math.floor(c / period) * 0.37, seed + 541) - 0.5) * jit * period;
      const q = c / period, ph = q - Math.floor(q), e = Math.min(0.5, d / period);
      let s = 0, hgt = 0;
      if (prof === 'round') { s = ph < 0.3 ? -1 : ph >= 0.7 ? 1 : 0; hgt = Math.sin(Math.PI * ph); }
      else if (prof === 'vee') { s = ph < 0.5 ? -1 : 1; hgt = 1 - Math.abs(2 * ph - 1); }
      else if (prof === 'saw') { s = ph >= 1 - e ? 1 : -0.45; hgt = ph; }
      else { s = ph >= 1 - e ? 1 : 0; hgt = 0.5; }
      if (s !== 0) {
        const ax = alongU ? F.vx : F.ux, ay = alongU ? F.vy : F.uy;
        let nx = F.nx + ax * s * tilt, ny = F.ny + ay * s * tilt;
        const l = Math.hypot(nx, ny); if (l > 1) { nx /= l; ny /= l; }
        F.nx = nx; F.ny = ny;
      }
      F.dz -= Math.round((hgt - 0.5) * depth);
      return true;
    },
    to: base.to,
  };
}

/** the eight facings a cut facet may take in the surface's axes */
const FACE = Object.freeze([-0.55, -0.6, 0, -0.8, 0.55, -0.6, -0.8, -0.15, 0.8, -0.15, 0, 0, -0.45, -0.2, 0.2, 0.4]);
const FC_O = { size: /** @type {number[]} */ ([17, 28]), shear: 0.35 };

/**
 * CUT FACETS laid in the base form's coordinates (cliff.js facetCell): angular cells, each one flat face with its own
 * facing, so the light cuts the surface into planes. Where a facet would be under 3 px on screen the base stands alone.
 * @param {Form} base @param {{ cell?: number | ArrayLike<number>, seed?: number, tilt?: number, shear?: number, unit?: any }} [o]
 *   cell px, or [w, h] (17 × 28 at 640 × 360, scaled) · tilt: gain of the facings (1) · shear −1..1 lean of the cuts (0.35)
 * @returns {Form}
 */
export function formFacet(base, o = {}) {
  const S = scaleOf(o.unit), c = o.cell, cw = typeof c === 'number' ? c : c ? c[0] : S.px(17), ch = typeof c === 'number' ? c * 1.6 : c ? c[1] : S.px(28);
  const seed = o.seed ?? 0, tilt = o.tilt ?? 1, shear = o.shear ?? 0.35;
  return {
    kind: base.kind + '+facet', free: base.free,
    at(x, y, F) {
      if (!base.at(x, y, F)) return false;
      if (cw / F.du < 3 || ch / F.dv < 3) return true;
      FC_O.size[0] = cw; FC_O.size[1] = ch; FC_O.shear = shear;
      facetCell(F.u, F.v, seed + 551, FC_O);
      const id = FACET.id & 7, fx = FACE[id * 2] * tilt, fy = FACE[id * 2 + 1] * tilt;
      let nx = F.nx + fx * F.ux + fy * F.vx, ny = F.ny + fx * F.uy + fy * F.vy;
      const l = Math.hypot(nx, ny); if (l > 1) { nx /= l; ny /= l; }
      F.nx = nx; F.ny = ny; F.dz += ((FACET.id >> 3) % 3) - 1;
      return true;
    },
    to: base.to,
  };
}

/**
 * A form from a PLAN entry (plain JSON): `{ kind: 'flat' | 'plane' | 'round' | 'relief', pitch, yaw, roll, horizon, of,
 * bands, ridged: { along, period, profile }, facet: { cell } }`. `horizon` is a fraction of the scene box's height;
 * `period` and `cell` are fractions of the frame's shorter side. A round or relief form sits in the shape's own box.
 * @param {any} desc @param {ArrayLike<number>} box the scene box [x, y, w, h] in buffer px
 * @param {{ shape?: Shape, short?: number, seed?: number, light?: ArrayLike<number> }} [o] shape: the resolved shape of
 *   the same entry (its box places the form; without it `box` does) · short: px of the frame's shorter side
 * @returns {Form}
 */
export function formOf(desc, box, o = {}) {
  const F0 = scaleOf(), short = o.short ?? Math.min(F0.w, F0.h), sh = o.shape ?? null, seed = o.seed ?? 0;
  const b = sh && sh.w > 0 && sh.h > 0 ? [sh.x, sh.y, sh.w, sh.h] : [box[0], box[1], box[2], box[3]];
  const kind = (desc && desc.kind) || 'flat';
  /** @type {Form} */ let f;
  if (kind === 'flat') f = formFlat({ origin: [b[0], b[1]] });
  else if (kind === 'plane') {
    const hor = desc.horizon === undefined || desc.horizon === null ? null : box[1] + desc.horizon * box[3];
    // the origin is the plane's NEAR edge: its bottom under a horizon above it, its top over a horizon below
    const oy = hor === null ? b[1] : hor < b[1] + b[3] / 2 ? b[1] + b[3] : b[1];
    f = formPlane({ origin: [b[0] + b[2] / 2, oy], pitch: desc.pitch ?? 0, yaw: desc.yaw ?? 0, roll: desc.roll ?? 0, horizon: hor, unit: short / 360 });
  } else if (kind === 'round') f = formRound({ of: desc.of ?? 'sphere', box: b, bands: desc.bands ?? 0, light: o.light });
  else if (kind === 'relief') {
    if (!sh) throw new Error("formOf: a 'relief' form needs the entry's shape (o.shape)");
    f = formRelief({ shape: sh, seed, unit: short / 360 });
  } else throw new Error(`formOf: unknown kind '${kind}' (flat, plane, round, relief)`);
  if (desc && desc.ridged) f = formRidged(f, { along: desc.ridged.along ?? 'u', period: Math.max(3, Math.round((desc.ridged.period ?? 0.022) * short)), profile: desc.ridged.profile ?? 'round', seed });
  if (desc && desc.facet) f = formFacet(f, { cell: Math.max(4, Math.round((desc.facet.cell ?? 0.05) * short)), seed });
  return f;
}

/** A per-px hash in the surface's coordinates (for callers that vary something by surface cell). @param {typeof FRAME} F @param {number} cell @param {number} seed */
export const frameHash = (F, cell, seed) => hash2(Math.floor(F.u / cell), Math.floor(F.v / cell), seed);
