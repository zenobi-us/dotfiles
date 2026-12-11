// @ts-check
// Flight: a side-view wing rig (arm, secondaries, primaries that lag the stroke) and flight paths that loop.
//
//   WING   const W = createWing({ arm: 8, hand: 7, chord: 5, primaries: 5, primLen: 9 });          // near wing
//          const Wf = createWing({ arm: 8, hand: 7, chord: 5, primaries: 5, primLen: 9, lean: 0.25 }); // far wing
//          each tick / frame (rest space, u forward, v UP, the same frame as createFigure):
//            flapAt(FL, phase);                                       // one stroke: elev, vel, fan, bob, down
//            wingPose(W, su, sv, FL.elev, FL.vel, open, FL.fan);     // shoulder (su, sv), 0 folded … 1 spread
//            wingToFigure(fig, W, P.prim, P.wing);                   // inside fig.begin … fig.finish
//          tiny flyers (3–14 px) skip the figure: wingToBatch(r.batch, W, x, y, facing, wingColour, featherColour)
//
//   How a wing seen from the side reads (what the rig does for you):
//     * a bone at elevation e points along (sweep + lean·cos e, sin e): level, it points at the camera and is SHORT
//       (foreshortened); raised or lowered it shows its length. The near wing leans back (lean −0.45), the far wing
//       forward (lean +0.25), so the pair makes a V at the top of the stroke and an inverted V at the bottom.
//     * the secondaries are a patch from the arm toward the tail (the chord stays full length: it is across the view),
//       so the wing is broad when raised or lowered and a blade as it sweeps through level.
//     * the hand LAGS the arm (it is still up while the arm comes down) and every primary bends against the stroke,
//       tips most: both are driven by the stroke velocity `vel` (−1 fastest down … +1 fastest up).
//     * the primaries fan open on the downstroke and close on the way up (`fan`).
//     * open 0 lays the wing along the flank (arm back and down, primaries over the tail); open 1 is the spread wing.
//
//   Poses (numbers for wingPose; vel 0 unless given):
//     folded   open 0                         glide   open 1, elev 0.12, fan 0.55
//     flap     open 1, flapAt(...)            flare   open 1, elev 0.95, vel −0.7, fan 1  (landing: brake, legs down)
//     soar     open 1, elev 0.25, fan 0.9     tuck    open 0.35, elev −0.2 (a dive)
//
//   PATH   const P = createFlightPath();
//          pathMove(P, x0, y0); pathArc(P, x1, y1, 30); pathCircle(P, cx, cy, rx, ry, 1); pathCurve(P, cx, cy, x0, y0);
//          pathEnd(P);                                   // once, at build time (allocation happens here only)
//          loopFlight(FS, P, t, T, { t0: 1, t1: 6.5 });  // pure function of t: perched → takeoff → cruise → landing
//          FS = { x, y, tx, ty, speed, pitch, rot, turn, face, air, open, flap, glide, flare, mode, u, curv }
//          A path that ends where it starts (perch → circle → back to the perch) loops seamlessly: t and t + T give
//          the same state. A path that leaves the frame loops too when both ends are off frame.
//
// Everything is deterministic, Node-import-safe and allocation-free per call.

const TAU = Math.PI * 2;
const clamp01 = (/** @type {number} */ v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (/** @type {number} */ k) => k * k * (3 - 2 * k);

// =====================================================================================================
// stroke
// =====================================================================================================

import { unitOf } from '../core/scale.js';

/**
 * @typedef {Object} FlapState
 * @property {number} elev   arm elevation, radians (+ = up)
 * @property {number} vel    stroke velocity −1 (fastest down) … +1 (fastest up): drives the hand lag and feather bend
 * @property {number} fan    primary spread 0..1: open on the downstroke, closing on the upstroke
 * @property {number} bob    body lift −1..1 (+ = up): the body rises on the downstroke and sinks on the upstroke;
 *                           multiply by 0.08–0.12 H px
 * @property {number} down   1 during the downstroke, 0 on the upstroke
 */

/** @returns {FlapState} */
export const createFlap = () => ({ elev: 0, vel: 0, fan: 0.5, bob: 0, down: 1 });

/**
 * One wing stroke as a pure function of its phase (cycles; any real number, wrapped): phase 0 = top of the stroke.
 * The downstroke is the shorter, stronger half (downShare 0.4–0.5); both halves ease in and out.
 * @param {FlapState} out @param {number} phase
 * @param {number} [up] top elevation (default 1.05 rad ≈ 60°) @param {number} [down] bottom (default −0.95)
 * @param {number} [downShare] share of the cycle spent going down (default 0.45)
 * @returns {FlapState}
 */
export function flapAt(out, phase, up = 1.05, down = -0.95, downShare = 0.45) {
  const p = phase - Math.floor(phase), D = downShare < 0.1 ? 0.1 : downShare > 0.9 ? 0.9 : downShare;
  if (p < D) {
    const k = p / D;
    out.elev = up + (down - up) * smooth(k);
    out.vel = -4 * k * (1 - k);                       // smoothstep' = 6k(1 − k), peak 1.5 → normalised to −1
    out.fan = 0.3 + 0.7 * smooth(clamp01(k / 0.25));
    out.bob = Math.sin(Math.PI * k);
    out.down = 1;
  } else {
    const k = (p - D) / (1 - D);
    out.elev = down + (up - down) * smooth(k);
    out.vel = 4 * k * (1 - k);
    out.fan = 0.3 + 0.7 * (1 - smooth(clamp01(k / 0.35)));
    out.bob = -0.6 * Math.sin(Math.PI * k);
    out.down = 0;
  }
  return out;
}

// =====================================================================================================
// wing rig
// =====================================================================================================

/**
 * @typedef {Object} Wing
 * @property {number} arm @property {number} hand @property {number} chord @property {number} n   primaries
 * @property {number} primLen @property {number} lean @property {number} sweep @property {number} lagHand @property {number} lagTip
 * @property {number} su @property {number} sv   shoulder (rest space) of the last pose
 * @property {number} wu @property {number} wv   wrist
 * @property {number} hu @property {number} hv   hand tip
 * @property {number} ru @property {number} rv   trailing direction (unit-ish): where the secondaries point
 * @property {number} fore                       visible share of the span 0..1 (1 = seen full length)
 * @property {number} cd                         chord of the last pose (px; the patch depth behind the wrist)
 * @property {Float64Array} pu @property {Float64Array} pv @property {number} pn   secondaries patch polygon (rest space)
 * @property {Float64Array} fu0 @property {Float64Array} fv0   primary roots
 * @property {Float64Array} fu1 @property {Float64Array} fv1   primary bend points
 * @property {Float64Array} fu2 @property {Float64Array} fv2   primary tips
 */

/**
 * A side-view bird / bat / insect wing in rest space. Lengths are rest px; size them from the body (§16 of
 * references/characters.md): arm ≈ hand ≈ 0.25–0.35 of the body length, primLen ≈ 0.3–0.45, chord ≈ 0.2–0.3.
 * @param {{ arm?: number, hand?: number, chord?: number, primaries?: number, primLen?: number, lean?: number,
 *   sweep?: number, lagHand?: number, lagTip?: number, scallops?: number }} [o]
 *   arm 8 · hand 7 · chord 5 (px at 640 × 360, following the frame) · primaries 5 (2–8; 0 = a membrane wing: the patch reaches the hand tip) · primLen 9
 *   (also following the frame) · lean −0.45 (near wing; far wing +0.25) · sweep −0.1 · lagHand 0.5 rad · lagTip 0.45 · scallops 5 (trailing-edge
 *   points of the patch; 0 = a straight edge). The patch covers the arm AND the hand; primaries stick out past it.
 * @returns {Wing}
 */
export function createWing(o = {}) {
  const n = Math.max(0, Math.min(8, Math.round(o.primaries ?? 5)));
  const sc = Math.max(0, Math.min(10, Math.round(o.scallops ?? 5)));
  const UK = /** @type {any} */ (o).unit ?? unitOf();     // the px defaults follow the frame (core/scale.js)
  return {
    arm: o.arm ?? Math.max(2, 8 * UK), hand: o.hand ?? Math.max(2, 7 * UK), chord: o.chord ?? Math.max(1, 5 * UK), n, primLen: o.primLen ?? Math.max(2, 9 * UK),
    lean: o.lean ?? -0.45, sweep: o.sweep ?? -0.1, lagHand: o.lagHand ?? 0.5, lagTip: o.lagTip ?? 0.45,
    su: 0, sv: 0, wu: 0, wv: 0, hu: 0, hv: 0, ru: -1, rv: 0, fore: 1, cd: 0,
    pu: new Float64Array(sc + 6), pv: new Float64Array(sc + 6), pn: 0,
    fu0: new Float64Array(n), fv0: new Float64Array(n), fu1: new Float64Array(n), fv1: new Float64Array(n),
    fu2: new Float64Array(n), fv2: new Float64Array(n),
  };
}

/** scallop count stored as the polygon capacity − 6 */
const scallopsOf = (/** @type {Wing} */ W) => W.pu.length - 6;

/**
 * Pose a wing. Pure: the same inputs always give the same shape.
 * @param {Wing} W @param {number} su @param {number} sv   shoulder in rest space
 * @param {number} elev   arm elevation, radians (+ = up)
 * @param {number} vel    stroke velocity −1..1 (flapAt().vel; 0 for a held pose)
 * @param {number} open   0 folded along the flank … 1 spread
 * @param {number} fan    primary spread 0..1 (flapAt().fan)
 * @returns {Wing}
 */
export function wingPose(W, su, sv, elev, vel, open, fan) {
  open = clamp01(open); fan = clamp01(fan);
  const e1 = elev, e2 = elev - W.lagHand * vel * open;            // the hand lags: still up while the arm comes down
  // bone directions: open (foreshortened by elevation) blended with the folded directions
  const a1u = W.sweep + W.lean * Math.cos(e1), a1v = Math.sin(e1);
  const a2u = W.sweep + W.lean * Math.cos(e2), a2v = Math.sin(e2);
  const d1u = -0.9 + (a1u + 0.9) * open, d1v = -0.28 + (a1v + 0.28) * open;
  const d2u = -1 + (a2u + 1) * open, d2v = 0.1 + (a2v - 0.1) * open;
  const ru = 0.12 + (-1 - 0.12) * open, rv = -1 + (-0.14 + 1) * open;   // trailing edge: down when folded, back when open
  const rl = Math.hypot(ru, rv) || 1;
  W.ru = ru / rl; W.rv = rv / rl;
  W.su = su; W.sv = sv;
  W.wu = su + W.arm * d1u; W.wv = sv + W.arm * d1v;
  W.hu = W.wu + W.hand * d2u; W.hv = W.wv + W.hand * d2v;
  const l2 = Math.hypot(d2u, d2v) || 1;
  W.fore = l2 > 1 ? 1 : l2;
  // the patch: shoulder → wrist → hand tip, trailing edge back to the shoulder, deepest behind the wrist (secondaries
  // along the arm, coverts along the hand; a membrane wing's scallops fall between the fingers)
  const chord = W.chord * (0.7 + 0.3 * open), S = scallopsOf(W), membrane = W.n === 0;
  W.cd = chord;
  let k = 0;
  W.pu[k] = su; W.pv[k] = sv; k++;
  W.pu[k] = W.wu; W.pv[k] = W.wv; k++;
  W.pu[k] = W.hu; W.pv[k] = W.hv; k++;
  const steps = S + 1;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;                                           // 0 at the hand tip … 1 at the shoulder
    let bu, bv, depth;
    if (f < 0.45) { const g = f / 0.45; bu = W.hu + (W.wu - W.hu) * g; bv = W.hv + (W.wv - W.hv) * g; depth = (membrane ? 0.25 : 0.4) + (membrane ? 0.75 : 0.6) * g; }
    else { const g = (f - 0.45) / 0.55; bu = W.wu + (su - W.wu) * g; bv = W.wv + (sv - W.wv) * g; depth = 1 - 0.4 * g; }
    if (i > 0 && i < steps && (i & 1)) depth *= membrane ? 0.72 : 0.86;   // scallops: feather ends / between fingers
    W.pu[k] = bu + W.ru * chord * depth; W.pv[k] = bv + W.rv * chord * depth; k++;
  }
  W.pn = k;
  // primaries: roots along the hand, fanned from the hand direction toward the trailing direction, bent by the stroke
  const n = W.n;
  if (n > 0) {
    const h1u = d2u / l2, h1v = d2v / l2, spread = (0.3 + 0.65 * fan) * open;
    for (let i = 0; i < n; i++) {
      const g = n === 1 ? 0 : i / (n - 1);                         // 0 = outermost (leading) … 1 = innermost
      const at = 0.85 * g;
      const bu = W.hu + (W.wu - W.hu) * at, bv = W.hv + (W.wv - W.hv) * at;
      const m = spread * g;
      let du = h1u + (W.ru - h1u) * m, dv = h1v + (W.rv - h1v) * m;
      const dl = Math.hypot(du, dv) || 1; du /= dl; dv /= dl;
      const vis = W.fore + (1 - W.fore) * m;                       // chordwise feathers are not foreshortened
      const len = W.primLen * (1 - 0.35 * g) * (0.55 + 0.45 * open) * (0.35 + 0.65 * vis);
      const bend = -vel * W.lagTip * open * (1 - 0.5 * g) * len * 0.45;
      W.fu0[i] = bu; W.fv0[i] = bv;
      W.fu1[i] = bu + du * len * 0.55; W.fv1[i] = bv + dv * len * 0.55 + bend * 0.25;
      W.fu2[i] = W.fu1[i] + du * len * 0.45; W.fv2[i] = W.fv1[i] + dv * len * 0.45 + bend;
    }
  }
  return W;
}

/**
 * Emit a posed wing into a createFigure (between begin and finish). Declare the primaries part BEFORE the wing part,
 * so the coverts lie over the feather roots and the seam falls on the feathers.
 * @param {import('./figure.js').Figure} fig @param {Wing} W
 * @param {number} primPart   part id of the primaries (fig.part.x)
 * @param {number} wingPart   part id of the arm + secondaries
 * @param {number} [r]        primary radius at the root (default 1.2; the tip tapers to 0.5)
 */
export function wingToFigure(fig, W, primPart, wingPart, r = 1.2) {
  for (let i = W.n - 1; i >= 0; i--) {
    fig.capsule(W.fu0[i], W.fv0[i], W.fu1[i], W.fv1[i], r, r * 0.85, primPart);
    fig.capsule(W.fu1[i], W.fv1[i], W.fu2[i], W.fv2[i], r * 0.85, 0.5, primPart);
  }
  fig.poly(W.pu, W.pv, W.pn, wingPart);
  fig.capsule(W.su, W.sv, W.wu, W.wv, r * 1.3, r * 1.1, wingPart);   // the arm: the leading edge, it catches the light
  fig.capsule(W.wu, W.wv, W.hu, W.hv, r * 1.1, r * 0.7, wingPart);
}

/**
 * Draw a posed wing with batch primitives for tiny flyers (3–14 px) at root (x, y), facing ±1: rest (u, v) →
 * (x + facing·u, y − v). A quad and a triangle for the patch, 1 px lines for the bones and the primaries.
 * @param {{ quad: Function, tri: Function, line: Function }} b   r.batch (or r.fx with the same calls)
 * @param {Wing} W @param {number} x @param {number} y @param {number} facing
 * @param {number} cWing @param {number} cFeather   0xRRGGBB
 */
export function wingToBatch(b, W, x, y, facing, cWing, cFeather) {
  const f = facing < 0 ? -1 : 1, last = W.pn - 1;
  const tu = W.wu + W.ru * W.cd, tv = W.wv + W.rv * W.cd;          // trailing edge behind the wrist
  b.quad(x + f * W.su, y - W.sv, x + f * W.wu, y - W.wv, x + f * tu, y - tv, x + f * W.pu[last], y - W.pv[last], cWing);
  b.tri(x + f * W.wu, y - W.wv, x + f * W.hu, y - W.hv, x + f * tu, y - tv, cWing);
  for (let i = 0; i < W.n; i++) b.line(x + f * W.fu0[i], y - W.fv0[i], x + f * W.fu2[i], y - W.fv2[i], 1, cFeather);
  b.line(x + f * W.su, y - W.sv, x + f * W.wu, y - W.wv, 1, cWing);
  b.line(x + f * W.wu, y - W.wv, x + f * W.hu, y - W.hv, 1, cWing);
}

// =====================================================================================================
// flight paths
// =====================================================================================================

/**
 * @typedef {Object} FlightPath
 * @property {Float64Array} x @property {Float64Array} y   sampled points (world px)
 * @property {Float64Array} s                             distance along the path to each point (px)
 * @property {number} n                                   points used
 * @property {number} len                                 total length (px), set by pathEnd
 */

/** @param {number} [max] point capacity (default 1024) @returns {FlightPath} */
export function createFlightPath(max = 1024) {
  return { x: new Float64Array(max), y: new Float64Array(max), s: new Float64Array(max), n: 0, len: 0 };
}

/** @param {FlightPath} P @param {number} x @param {number} y */
function push(P, x, y) {
  if (P.n >= P.x.length) throw new Error('flight path: out of points (createFlightPath(max) with a larger max)');
  P.x[P.n] = x; P.y[P.n] = y; P.n++;
}

/** Start (or restart) the path at (x, y). @param {FlightPath} P @param {number} x @param {number} y @returns {FlightPath} */
export function pathMove(P, x, y) { P.n = 0; P.len = 0; push(P, x, y); return P; }

/** Straight segment to (x1, y1). @param {FlightPath} P @param {number} x1 @param {number} y1 @param {number} [steps] @returns {FlightPath} */
export function pathLine(P, x1, y1, steps = 8) {
  const x0 = P.x[P.n - 1], y0 = P.y[P.n - 1];
  for (let i = 1; i <= steps; i++) push(P, x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps);
  return P;
}

/**
 * Quadratic Bézier to (x1, y1) through the control point (cx, cy): a glide in, a swoop, a landing approach that dips
 * under the perch and rises into it (control point below and before the perch).
 * @param {FlightPath} P @param {number} cx @param {number} cy @param {number} x1 @param {number} y1 @param {number} [steps]
 * @returns {FlightPath}
 */
export function pathCurve(P, cx, cy, x1, y1, steps = 24) {
  const x0 = P.x[P.n - 1], y0 = P.y[P.n - 1];
  for (let i = 1; i <= steps; i++) {
    const k = i / steps, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k;
    push(P, a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1);
  }
  return P;
}

/**
 * A hop or takeoff arc to (x1, y1) that rises h px above the higher end (h < 0 dips below the lower end).
 * @param {FlightPath} P @param {number} x1 @param {number} y1 @param {number} h @param {number} [steps]
 * @returns {FlightPath}
 */
export function pathArc(P, x1, y1, h, steps = 24) {
  const x0 = P.x[P.n - 1], y0 = P.y[P.n - 1];
  const top = h >= 0 ? Math.min(y0, y1) - h : Math.max(y0, y1) - h;
  // control point so the curve's extreme is exactly `top`: y_ext = (y0·y1 − cy²) / (y0 − 2cy + y1)
  const r = Math.sqrt(Math.max(0, (top - y0) * (top - y1)));
  return pathCurve(P, (x0 + x1) / 2, h >= 0 ? top - r : top + r, x1, y1, steps);
}

/**
 * Around an ellipse centred (cx, cy), starting from the angle of the current point, `turns` times (fractions allowed),
 * dir +1 clockwise on screen (y down), −1 counter-clockwise.
 * @param {FlightPath} P @param {number} cx @param {number} cy @param {number} rx @param {number} ry
 * @param {number} [turns] @param {number} [dir] @param {number} [stepsPerTurn]
 * @returns {FlightPath}
 */
export function pathCircle(P, cx, cy, rx, ry, turns = 1, dir = 1, stepsPerTurn = 64) {
  const x0 = P.x[P.n - 1], y0 = P.y[P.n - 1];
  const a0 = Math.atan2((y0 - cy) / ry, (x0 - cx) / rx);
  const n = Math.max(4, Math.ceil(stepsPerTurn * Math.abs(turns)));
  // the current point may be off the ellipse: blend from it onto the ellipse over the first eighth of a turn
  const ex = cx + rx * Math.cos(a0), ey = cy + ry * Math.sin(a0), blendN = Math.max(1, Math.round(n / (8 * Math.abs(turns))));
  for (let i = 1; i <= n; i++) {
    const a = a0 + (dir < 0 ? -1 : 1) * TAU * turns * i / n, w = i < blendN ? 1 - smooth(i / blendN) : 0;
    push(P, cx + rx * Math.cos(a) + (x0 - ex) * w, cy + ry * Math.sin(a) + (y0 - ey) * w);
  }
  return P;
}

/** Finish the path: distances along it. Call once after the segments. @param {FlightPath} P @returns {number} length px */
export function pathEnd(P) {
  P.s[0] = 0;
  for (let i = 1; i < P.n; i++) P.s[i] = P.s[i - 1] + Math.hypot(P.x[i] - P.x[i - 1], P.y[i] - P.y[i - 1]);
  P.len = P.s[P.n - 1];
  return P.len;
}

/**
 * @typedef {Object} PathSample
 * @property {number} x @property {number} y
 * @property {number} tx @property {number} ty   unit tangent (direction of travel, y down)
 * @property {number} curv                       signed curvature (1/px, + = turning clockwise on screen)
 */

/** @returns {PathSample} */
export const createPathSample = () => ({ x: 0, y: 0, tx: 1, ty: 0, curv: 0 });

/**
 * The point at distance d (px) along the path (clamped to its ends), its tangent and curvature.
 * @param {PathSample} out @param {FlightPath} P @param {number} d
 * @returns {PathSample}
 */
export function flightAt(out, P, d) {
  const n = P.n;
  if (n < 2) { out.x = P.x[0]; out.y = P.y[0]; out.tx = 1; out.ty = 0; out.curv = 0; return out; }
  d = d < 0 ? 0 : d > P.len ? P.len : d;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.s[m] < d) lo = m; else hi = m; }
  const seg = P.s[hi] - P.s[lo], k = seg > 1e-9 ? (d - P.s[lo]) / seg : 0;
  out.x = P.x[lo] + (P.x[hi] - P.x[lo]) * k; out.y = P.y[lo] + (P.y[hi] - P.y[lo]) * k;
  // tangent and curvature from a few points around (smooth on a sampled path)
  const a = lo > 2 ? lo - 2 : 0, b = hi + 2 < n ? hi + 2 : n - 1;
  let tx = P.x[b] - P.x[a], ty = P.y[b] - P.y[a];
  const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
  out.tx = tx; out.ty = ty;
  const ax = P.x[lo] - P.x[a], ay = P.y[lo] - P.y[a], bx = P.x[b] - P.x[lo], by = P.y[b] - P.y[lo];
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  out.curv = la > 1e-6 && lb > 1e-6 ? (2 * (ax * by - ay * bx)) / (la * lb * (la + lb)) : 0;
  return out;
}

/**
 * @typedef {Object} FlightState
 * @property {number} x @property {number} y        position (world px)
 * @property {number} tx @property {number} ty      unit direction of travel (y down)
 * @property {number} speed                         px/s (0 while perched)
 * @property {number} pitch                         climb angle, radians (+ = nose up), clamped ±0.6 (scale it 0.5–0.8)
 * @property {number} rot                           pitch as createFigure's `rot` for the current facing (−pitch·face)
 * @property {number} turn                          signed facing width for createFigure: the horizontal direction of
 *                                                  travel (|turn| ≥ 0.3, so it flips through a narrow view, never a
 *                                                  stick); perched at the end it turns back to the start facing halfway
 *                                                  through the wait, so the loop seam meets the same facing
 * @property {number} face                          −1 / +1: sign of turn
 * @property {number} air                           0 perched … 1 flying (eased over takeoff / touchdown)
 * @property {number} open                          suggested wing open 0..1 (spreads in 0.12 s after takeoff, folds in
 *                                                  0.25 s after touchdown)
 * @property {number} flap                          stroke phase in cycles (feed flapAt): runs only while flying
 * @property {number} glide                         0 flapping … 1 gliding (descending legs glide)
 * @property {number} flare                         0..1 over the last `flareTime` s before touchdown (the landing brake)
 * @property {number} mode                          0 perched at the start · 1 takeoff · 2 cruise · 3 landing · 4 perched at the end
 * @property {number} u                             0..1 of the path covered
 * @property {number} curv                          path curvature (1/px)
 */

/** @returns {FlightState} */
export const createFlightState = () => ({ x: 0, y: 0, tx: 1, ty: 0, speed: 0, pitch: 0, rot: 0, turn: 1, face: 1, air: 0, open: 0,
  flap: 0, glide: 0, flare: 0, mode: 0, u: 0, curv: 0 });

const PS = createPathSample();

/**
 * Time → flight along a path, closed form (no state): perched at the path's start until t0, takeoff (speed ramps up
 * over `accel` s), cruise, landing (speed ramps down over `decel` s), perched at its end from t1 until T. t is wrapped
 * into the loop, so t and t + T give the same state. Flaps run at `flapHz` while flying, faster at takeoff
 * (`climbHz`, settling to flapHz over the `accel` seconds).
 * @param {FlightState} out @param {FlightPath} P @param {number} t @param {number} T
 * @param {{ t0: number, t1: number, accel?: number, decel?: number, flapHz?: number, climbHz?: number,
 *   glideSlope?: number, flareTime?: number }} o
 *   accel 0.5 s · decel 0.6 s · flapHz 3 · climbHz 5 · glideSlope 0.2 (|ty| of a descent that glides) · flareTime 0.3 s
 * @returns {FlightState}
 */
export function loopFlight(out, P, t, T, o) {
  t = t - Math.floor(t / T) * T;
  const t0 = o.t0, t1 = o.t1, D = Math.max(1e-3, t1 - t0);
  const a = Math.min(o.accel ?? 0.5, D * 0.45), b = Math.min(o.decel ?? 0.6, D * 0.45);
  const v = P.len / (D - a / 2 - b / 2);                         // cruise speed of a trapezoid profile
  const hz = o.flapHz ?? 3, cHz = o.climbHz ?? 5, slope = o.glideSlope ?? 0.2, ft = o.flareTime ?? 0.3;
  let d, speed, mode;
  if (t < t0) { d = 0; speed = 0; mode = 0; }
  else if (t >= t1) { d = P.len; speed = 0; mode = 4; }
  else {
    const s = t - t0;
    if (s < a) { d = 0.5 * v * s * s / a; speed = v * s / a; mode = 1; }
    else if (s < D - b) { d = 0.5 * v * a + v * (s - a); speed = v; mode = 2; }
    else { const r = D - s; d = P.len - 0.5 * v * r * r / b; speed = v * r / b; mode = 3; }
  }
  flightAt(PS, P, d);
  out.x = PS.x; out.y = PS.y; out.tx = PS.tx; out.ty = PS.ty; out.curv = PS.curv;
  out.speed = speed; out.mode = mode; out.u = P.len > 0 ? d / P.len : 0;
  // facing: the direction of travel; perched at the start = the way it will leave; perched at the end = the way it
  // arrived, turning back to the start facing halfway through the wait (the seam meets the same facing)
  const flying = mode >= 1 && mode <= 3;
  if (flying) { const w = PS.tx * 2.5; out.turn = w > 1 ? 1 : w < -1 ? -1 : w; }
  else {
    flightAt(PS, P, Math.min(P.len, 4)); const fs = PS.tx < 0 ? -1 : 1;
    if (mode === 0) out.turn = fs;
    else {
      flightAt(PS, P, Math.max(0, P.len - 4)); const fe = PS.tx < 0 ? -1 : 1;
      out.turn = fe === fs ? fs : fe * (1 - 2 * smooth(clamp01((t - (t1 + T) / 2) / 0.25 + 0.5)));
    }
    flightAt(PS, P, d);
  }
  if (out.turn > -0.3 && out.turn < 0.3) out.turn = out.turn < 0 ? -0.3 : 0.3;
  out.face = out.turn < 0 ? -1 : 1;
  const since = flying ? t - t0 : 0, left = flying ? t1 - t : 0;
  out.air = flying ? clamp01(Math.min(since, left) / 0.08) : 0;
  out.open = flying ? clamp01(since / 0.12) : (mode === 4 ? 1 - clamp01((t - t1) / 0.25) : 0);
  // pitch from the climb, eased to level at both ends
  let p = Math.atan2(-PS.ty, Math.abs(PS.tx));
  p = p > 0.6 ? 0.6 : p < -0.6 ? -0.6 : p;
  out.pitch = flying ? p * out.air : 0;
  out.rot = -out.pitch * out.face;
  out.flare = flying ? 1 - clamp01(left / ft) : 0;
  // flap phase: the integral of a rate that starts at climbHz on takeoff and settles to flapHz over `accel` s
  if (!flying) { out.flap = 0; out.glide = 0; }
  else {
    const aa = Math.max(a, 1e-3), sa = since < aa ? since : aa;
    out.flap = since * hz + (cHz - hz) * (sa - 0.5 * sa * sa / aa);
    out.glide = mode === 1 ? 0 : clamp01((PS.ty - slope) / 0.2) * (1 - out.flare);
  }
  return out;
}
