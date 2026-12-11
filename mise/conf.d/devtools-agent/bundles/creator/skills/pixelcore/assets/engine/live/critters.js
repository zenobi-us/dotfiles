// @ts-check
// live/critters — small animals that give a place away as lived in: they sit (or mill about), flee when a body or
// an impact comes within `scare` px, stay away until the coast is clear (beyond `scare * back`), then come home.
//
//   const birds = life.add(createCritters({ spots: [[500, 212], [512, 212]], preset: 'birds', colors: INK }));
//   life.add(createCritters({ x: 120, y: 300, count: 5, spacing: 18, preset: 'fish', colors: SILVER }));
//   birds.scatter(x, y, 90);          // a loud event: every sitting critter within 90 px takes off
//
// Presets: birds (perch on top of a surface, leave upward, come back from above on the far side), bats (hang under
// a ceiling, drop and leave), fish and insects (no perch: they mill round their spot, dart off and drift back; they
// stay in view). Perches snap to ctx.collider on the first tick ('top': the surface within -10..+14 px; 'under':
// the ceiling), so a critter neither floats nor sinks into what it sits on.
// States (stateOf(i)): 0 perch, 1 flee, 2 away, 3 return. What scares: ctx.dist rows of kind body or impact.
// Everything that changes per tick is in ONE Float32Array (CRITTER_STRIDE floats per critter); sprites are row tables
// [dx, dy, w, colour index] of 1 px tall runs drawn with Batch.rect (whole px), mirrored by the facing. Seeded
// (instSeed + makeRng): the same ticks give the same flight. With ctx.v[CLOOP] > 0 nobody flees and the milling is
// closed-form with whole cycles per loop (seamless). update / draw allocate nothing.

import { makeRng, hash2 } from '../core/rng.js';
import { makeStyle } from '../gfx/batch.js';
import { Z } from '../gfx/depth.js';
import { scaleOf, scaleTable } from '../core/scale.js';
import { onPlane, instSeed, CT, CLOOP, DSTRIDE, D_GUST } from './core.js';

/** @typedef {import('./core.js').LiveCtx} LiveCtx
 * @typedef {{ rest: ArrayLike<number>, alt: ArrayLike<number>, fly: ArrayLike<number>[] }} CritterPoses
 *   rows [dx, dy, w, colour index], facing right, anchor (0, 0) = the feet (perch 'top'), the grip ('under') or the
 *   centre; `fly` = three wing frames (up, level, down) */

const PERCH = 0, FLEE = 1, AWAY = 2, RETURN = 3;
// slots of one critter
const X = 0, Y = 1, VX = 2, VY = 3, TIMER = 4, HOP = 5, ALT = 6, FLAP = 7, WAIT = 8, HX = 9, HY = 10, STATE = 11,
  FACE = 12, PH = 13, W1 = 14, W2 = 15, EASE = 16;
export const CRITTER_STRIDE = 17;
const TAU = Math.PI * 2;

const I8 = (/** @type {number[]} */ a) => new Int8Array(a);
const BODY = [-2, -1, 4, 0, -2, 0, 4, 0, 2, -1, 1, 0, 3, -1, 1, 2, -3, 0, 1, 0];          // a flying bird without wings
const WING = [-1, -1, 2, 0, -1, 0, 2, 0];                                                  // a flying bat without wings
const FIN = [-1, -1, 3, 0, -2, 0, 5, 0, -1, 1, 3, 0, 1, -1, 1, 2];                         // a fish without its tail
/** @type {Record<string, CritterPoses>} */
const POSES = {
  birds: {
    rest: I8([1, -6, 2, 0, 1, -5, 2, 0, 3, -5, 1, 2, 0, -4, 3, 0, -1, -3, 4, 0, -1, -3, 2, 1, -2, -2, 3, 0, 0, -1, 1, 1]),
    alt: I8([-1, -4, 3, 0, -2, -3, 5, 0, -1, -2, 2, 0, 2, -2, 1, 0, 3, -1, 1, 2, 0, -1, 1, 1]),
    fly: [I8([...BODY, -1, -3, 2, 1, -1, -2, 2, 1]), I8([...BODY, -3, -1, 5, 1]), I8([...BODY, -1, 1, 2, 1, -1, 2, 2, 1])],
  },
  bats: {
    rest: I8([0, 0, 1, 1, -1, 1, 3, 1, -1, 2, 3, 0, -1, 3, 3, 0, 0, 4, 1, 0, -1, 5, 1, 0, 1, 5, 1, 0]),
    alt: I8([0, 0, 1, 1, -2, 1, 5, 1, -1, 2, 3, 0, -1, 3, 3, 0, 0, 4, 1, 0, -1, 5, 1, 0, 1, 5, 1, 0]),
    fly: [I8([...WING, -3, -2, 2, 1, 1, -2, 2, 1, -4, -3, 2, 1, 2, -3, 2, 1]), I8([...WING, -5, -1, 4, 1, 1, -1, 4, 1]),
      I8([...WING, -3, 1, 2, 1, 1, 1, 2, 1, -4, 2, 2, 1, 2, 2, 2, 1])],
  },
  fish: {
    rest: I8([...FIN, -4, -1, 1, 1, -3, 0, 1, 1, -4, 1, 1, 1]), alt: I8([...FIN, -3, 0, 2, 1]),
    fly: [I8([...FIN, -4, -1, 1, 1, -3, 0, 1, 1]), I8([...FIN, -4, 0, 2, 1]), I8([...FIN, -3, 0, 1, 1, -4, 1, 1, 1])],
  },
  insects: {
    rest: I8([0, 0, 1, 0]), alt: I8([0, 0, 1, 0, -1, -1, 1, 1, 1, -1, 1, 1]),
    fly: [I8([0, 0, 1, 0, -1, -1, 1, 1, 1, -1, 1, 1]), I8([0, 0, 1, 0, -1, 0, 1, 1, 1, 0, 1, 1]), I8([0, 0, 1, 0, 0, -1, 1, 1])],
  },
};
// perch; cruise speed px/s; first vertical kick and settled climb px/s (- = up); milling radius px; distance at which
// it is away; gone = hidden while away and back from `from` (dx on the far side, dy); wing beat rad/s
/** @type {Record<string, { perch: string, speed: number, kick: number, lift: number, roam: number, away: number, gone: boolean, flap: number, from: number[] }>} */
const KINDS = {
  birds: { perch: 'top', speed: 54, kick: -62, lift: -40, roam: 0, away: 150, gone: true, flap: 22, from: [130, -90] },
  bats: { perch: 'under', speed: 62, kick: 46, lift: -18, roam: 0, away: 150, gone: true, flap: 26, from: [120, 60] },
  fish: { perch: 'none', speed: 70, kick: 0, lift: 0, roam: 10, away: 70, gone: false, flap: 14, from: [0, 0] },
  insects: { perch: 'none', speed: 38, kick: -14, lift: -6, roam: 7, away: 46, gone: false, flap: 30, from: [0, 0] },
};

/**
 * @param {{ spots?: ArrayLike<ArrayLike<number>>, x?: number, y?: number, count?: number, spacing?: number, slope?: number,
 *   scare?: number, back?: number, speed?: number, perch?: 'top'|'under'|'none', poses?: Partial<CritterPoses>,
 *   colors?: number[], preset?: 'birds'|'bats'|'fish'|'insects', roam?: number, away?: number, wait?: [number, number],
 *   seed?: number, density?: number, z?: number, zFront?: number, front?: number, emis?: number,
 *   plane?: import('./core.js').PlaneOpts | import('./core.js').Plane }} o
 *   spots: [[x, y], ...] homes, or x, y (the first) + count (2) every `spacing` (14) px along x, y following `slope`;
 *   scare 56 px; back 1.7 (it returns once nothing is within scare * back); wait [2.5, 5.5] s it stays away after
 *   that; colors [body, wing, detail] 0xRRGGBB (greys); front = share drawn in pass 1; emis 0..255 (glowing insects);
 *   plane (live/core.js): the flock lives in that plane's layer px (nothing scares it there: call scatter() yourself)
 * @returns {import('./core.js').LiveKit & { data: Float32Array, stateOf: (i: number) => number,
 *   scatter: (x?: number, y?: number, r?: number) => number, reset: () => void }}
 */
export function createCritters(o) {
  const name = o.preset ?? 'birds', UK = scaleOf(o.unit).k, P = scaleTable(KINDS[name] || KINDS.birds, ['speed', 'kick', 'lift', 'roam', 'away', 'from'], UK), D = POSES[name] || POSES.birds;
  if (o.perch) P.perch = o.perch;
  if (o.speed !== undefined) P.speed = o.speed;
  if (o.roam !== undefined) P.roam = o.roam;
  if (o.away !== undefined) P.away = o.away;
  const rest = (o.poses && o.poses.rest) || D.rest, alt = (o.poses && o.poses.alt) || D.alt, fly = (o.poses && o.poses.fly) || D.fly;
  const x0 = o.x ?? (o.spots ? o.spots[0][0] : 0), y0 = o.y ?? (o.spots ? o.spots[0][1] : 0);
  const count = o.spots ? o.spots.length : Math.max(1, Math.round((o.count ?? 2) * (o.density ?? 1)));
  const seed = instSeed(x0, y0, o.seed ?? 0), scare = o.scare ?? 56 * UK, scare2 = scare * scare, back = o.back ?? 1.7;
  const wait0 = o.wait ? o.wait[0] : 2.5, wait1 = o.wait ? o.wait[1] : 5.5, away2 = P.away * P.away, under = P.perch === 'under';
  const cols = o.colors && o.colors.length >= 3 ? o.colors : [0x303030, 0x1c1c1c, 0x9a9a9a];
  const nFront = Math.round((o.front ?? 0) * count), emis = o.emis ?? 0;
  const ST = [makeStyle({ z: o.z ?? Z.PROP - 0.03, occ: 0, emis, outline: null, shade: 'flat' }),
    makeStyle({ z: o.zFront ?? Z.FRONT + 0.012, occ: 0, emis, outline: null, shade: 'flat' })];
  const S = new Float32Array(count * CRITTER_STRIDE), home = new Float32Array(count * 2);
  let rng = makeRng(seed), snapped = false, wT = -1, fled = 0, idle = P.flap * 0.4;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (let i = 0; i < count; i++) {
    const hx = Math.round(o.spots ? o.spots[i][0] : x0 + i * (o.spacing ?? 14 * UK) + (hash2(i, 1, seed) - 0.5) * 4);
    const hy = Math.round(o.spots ? o.spots[i][1] : y0 + (hx - x0) * (o.slope ?? 0));
    home[i * 2] = hx; home[i * 2 + 1] = hy;
    bx0 = Math.min(bx0, hx); by0 = Math.min(by0, hy); bx1 = Math.max(bx1, hx); by1 = Math.max(by1, hy);
  }
  const m = Math.max(P.away, Math.abs(P.from[0]), Math.abs(P.from[1])) + 24 * UK;

  const start = () => {
    rng = makeRng(seed); fled = 0; wT = -1; S.fill(0);
    for (let i = 0, q = 0; i < count; i++, q += CRITTER_STRIDE) {
      S[q + X] = S[q + HX] = home[i * 2]; S[q + Y] = S[q + HY] = home[i * 2 + 1];
      S[q + TIMER] = 1 + hash2(i, 3, seed) * 3; S[q + FLAP] = hash2(i, 4, seed) * 6; S[q + PH] = hash2(i, 5, seed) * TAU;
      S[q + FACE] = hash2(i, 2, seed) < 0.3 ? -1 : 1; S[q + EASE] = 1;
    }
    kit.stat[0] = kit.stat[1] = 0;
  };
  /** homes onto the collider (once) @param {import('./core.js').Collider} col */
  const snap = (col) => {
    for (let i = 0, q = 0; i < count; i++, q += CRITTER_STRIDE) {
      const hx = home[i * 2], hy = home[i * 2 + 1];
      if (P.perch === 'top') {
        const sy = Math.round(col.surfaceY(hx, hy - 10));
        if (sy <= hy + 14 && col.solidAt(hx, sy)) home[i * 2 + 1] = sy;
      } else if (under) {
        for (let y = hy + 10; y >= hy - 14; y--) if (!col.solidAt(hx, y) && col.solidAt(hx, y - 1)) { home[i * 2 + 1] = y; break; }
      }
      if (S[q + STATE] === PERCH) S[q + Y] = home[i * 2 + 1];
      S[q + HY] = home[i * 2 + 1];
    }
  };
  /** take off, away from x @param {number} q @param {number} fromX */
  const flee = (q, fromX) => {
    S[q + STATE] = FLEE; S[q + FACE] = fromX < S[q + X] ? 1 : -1;
    S[q + VX] = S[q + FACE] * P.speed * (0.67 + rng() * 0.37); S[q + VY] = P.kick * (0.85 + rng() * 0.3);
    S[q + WAIT] = wait0 + rng() * (wait1 - wait0);
    fled++;
  };
  /** rows of a pose at whole px, mirrored for face -1 */
  const rows = (/** @type {any} */ b, /** @type {ArrayLike<number>} */ T, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ f) => {
    for (let k = 0; k < T.length; k += 4) b.rect(f > 0 ? x + T[k] : x - T[k] - T[k + 2] + 1, y + T[k + 1], T[k + 2], 1, cols[T[k + 3]]);
  };

  const kit = {
    kind: 'critters', bounds: new Float32Array([bx0 - m, by0 - m, bx1 - bx0 + 2 * m, by1 - by0 + 2 * m]), count, reactive: true,
    stat: new Float32Array(2), data: S,
    /** 0 perch, 1 flee, 2 away, 3 return @param {number} i */
    stateOf: (i) => S[i * CRITTER_STRIDE + STATE],
    /** Startle every sitting or returning critter within r of (x, y) (no r: all of them); returns how many left. */
    scatter(x = NaN, y = NaN, r = 0) {
      let n = 0;
      if (wT > 0) return 0;
      for (let i = 0, q = 0; i < count; i++, q += CRITTER_STRIDE) {
        if (S[q + STATE] !== PERCH && S[q + STATE] !== RETURN) continue;
        const dx = S[q + X] - x, dy = S[q + Y] - y;
        if (r > 0 && x === x && !(dx * dx + dy * dy <= r * r)) continue;
        flee(q, x === x ? x : S[q + X] - S[q + FACE]); n++;
      }
      return n;
    },
    /** @param {number} dt @param {LiveCtx} ctx */
    update(dt, ctx) {
      const T = ctx.v[CLOOP], t = ctx.v[CT], dd = ctx.dist ? ctx.dist.data : null, dn = ctx.dist ? ctx.dist.n : 0;
      if (!snapped) { snapped = true; if (ctx.collider && P.perch !== 'none') snap(ctx.collider); }
      if (wT !== T) {                                        // milling rates: whole cycles per loop when there is one
        wT = T;
        idle = T > 0 ? Math.max(1, Math.round(P.flap * 0.4 * T / TAU)) * TAU / T : P.flap * 0.4;
        for (let i = 0, q = 0; i < count; i++, q += CRITTER_STRIDE) {
          const w = TAU / (2.6 + 2.2 * hash2(i, 6, seed)), k = T > 0 ? TAU / T : 0, n1 = k > 0 ? Math.max(1, Math.round(w / k)) : 0;
          S[q + W1] = k > 0 ? n1 * k : w; S[q + W2] = k > 0 ? Math.max(1, Math.round(0.63 * n1)) * k : 0.63 * w;
        }
      }
      let moved = 0;
      for (let i = 0, q = 0; i < count; i++, q += CRITTER_STRIDE) {
        const st = S[q + STATE], hx = S[q + HX], hy = S[q + HY], ox = S[q + X], oy = S[q + Y];
        // the nearest thing that scares: squared distance to the home (to itself on the way back), and its x
        let near2 = Infinity, sx = hx;
        const rx = st === RETURN ? ox : hx, ry = st === RETURN ? oy : hy;
        if (!(T > 0)) for (let r = 0, k = 0; r < dn; r++, k += DSTRIDE) {
          if (/** @type {Float32Array} */ (dd)[k + 7] === D_GUST) continue;
          const cx = /** @type {Float32Array} */ (dd)[k] + /** @type {Float32Array} */ (dd)[k + 2] * 0.5;
          const dx = cx - rx, dy = /** @type {Float32Array} */ (dd)[k + 1] + /** @type {Float32Array} */ (dd)[k + 3] * 0.5 - ry;
          if (dx * dx + dy * dy < near2) { near2 = dx * dx + dy * dy; sx = cx; }
        }
        if (st === PERCH) {
          if (near2 < scare2) { flee(q, sx); continue; }
          if (P.roam > 0) {                                  // mill round the spot (closed form), wings / tail going
            if (S[q + EASE] < 1) S[q + EASE] = Math.min(1, S[q + EASE] + dt);
            const a = t * S[q + W1] + S[q + PH], e = S[q + EASE] * P.roam;
            S[q + X] = hx + Math.sin(a) * e; S[q + Y] = hy + Math.sin(t * S[q + W2] + S[q + PH] * 1.7) * e * 0.5;
            S[q + FACE] = Math.cos(a) >= 0 ? 1 : -1; S[q + FLAP] = t * idle + S[q + PH];
          } else if (!(T > 0)) {                             // sit: look round, hop, peck — a twitch every 2..6 s
            S[q + X] = hx; S[q + Y] = hy;
            if (S[q + HOP] > 0) S[q + HOP] = Math.max(0, S[q + HOP] - dt * 5);
            if (S[q + ALT] > 0) S[q + ALT] = Math.max(0, S[q + ALT] - dt * 3.5);
            if ((S[q + TIMER] -= dt) <= 0) {
              const k = rng();
              if (k < 0.45) S[q + FACE] = -S[q + FACE]; else if (k < 0.7) S[q + HOP] = 1; else S[q + ALT] = 1;
              S[q + TIMER] = 2 + rng() * 4;
            }
          }
        } else if (st === FLEE) {
          S[q + FLAP] += dt * P.flap;
          S[q + VY] += (P.lift - S[q + VY]) * Math.min(1, dt * 1.6);
          S[q + VX] += S[q + FACE] * (P.speed - Math.abs(S[q + VX])) * Math.min(1, dt * 2);
          S[q + X] += S[q + VX] * dt; S[q + Y] += S[q + VY] * dt + Math.sin(S[q + FLAP] * 0.5) * 0.15;
          const ex = S[q + X] - hx, ey = S[q + Y] - hy;
          if (ex * ex + ey * ey > away2) S[q + STATE] = AWAY;
        } else if (st === AWAY) {
          if (!P.gone) S[q + FLAP] += dt * P.flap * 0.4;
          if (near2 > scare2 * back * back) S[q + WAIT] -= dt;
          if (S[q + WAIT] <= 0) {                            // back: from out of view on the far side, or from where it waits
            S[q + STATE] = RETURN;
            if (P.gone) { S[q + FACE] = -S[q + FACE]; S[q + X] = hx - S[q + FACE] * P.from[0]; S[q + Y] = hy + P.from[1]; continue; }
          }
        } else {
          if (near2 < scare2 * 0.64) { flee(q, sx); continue; }
          S[q + FLAP] += dt * P.flap * 0.77;
          const dx = hx - ox, dy = hy - oy, d = Math.sqrt(dx * dx + dy * dy), sp = Math.min(P.speed * 1.3, 18 + d * 1.1);
          if (d < 1.5) { S[q + STATE] = PERCH; S[q + X] = hx; S[q + Y] = hy; S[q + HOP] = 0.6; S[q + EASE] = 0; S[q + TIMER] = 1 + rng() * 2; }
          else { S[q + X] += dx / d * sp * dt; S[q + Y] += dy / d * sp * dt + Math.sin(S[q + FLAP] * 0.5) * 0.12; S[q + FACE] = dx > 0 ? 1 : -1; }
        }
        if (!(P.gone && st === AWAY)) moved += Math.abs(S[q + X] - ox) + Math.abs(S[q + Y] - oy);
      }
      kit.stat[0] = moved; kit.stat[1] = fled;
    },
    /** @param {any} b @param {LiveCtx} _ctx @param {0|1} pass */
    draw(b, _ctx, pass) {
      const i0 = pass === 1 ? 0 : nFront, i1 = pass === 1 ? nFront : count;
      if (i1 <= i0) return;
      b.style(ST[pass]);
      for (let i = i0, q = i0 * CRITTER_STRIDE; i < i1; i++, q += CRITTER_STRIDE) {
        const st = S[q + STATE];
        if (st === AWAY && P.gone) continue;
        const x = Math.round(S[q + X]), f = S[q + FACE];
        if (st === PERCH && !(P.roam > 0)) {
          const y = Math.round(S[q + Y]) - Math.round(Math.sin(S[q + HOP] * Math.PI) * 2) * (under ? -1 : 1);
          rows(b, S[q + ALT] > 0.15 && S[q + ALT] < 0.85 ? alt : rest, x, y, f);
        } else {
          const w = Math.sin(S[q + FLAP]);
          rows(b, fly[w > 0.3 ? 0 : w < -0.3 ? 2 : 1], x, Math.round(S[q + Y]), f);
        }
      }
    },
    reset() { start(); },
  };
  start();
  return onPlane(kit, o.plane, x0, y0);
}
