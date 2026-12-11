// @ts-check
// coverage — WHERE a picture moves. Two pieces, both pure (typed arrays in, numbers out):
//   registeredDiff   the px that changed between two frames AFTER taking out the camera: every small tile of the later
//                    frame is compared with the earlier one at each shift a plane can have for that camera move
//                    (every whole px from parallax 0 to 1.5 of the move) and keeps the shift that explains it best; a
//                    px its tile's shift does not explain may still belong to a neighbouring tile's plane or one of
//                    the frame's main planes. What is left moved in its own plane. Px the move brought into view that
//                    nothing explains are UNKNOWN (reported apart). With a still camera it is the plain difference.
//   pairLimit / seamDelta   when a camera move is too large to take out (a cut, a loop's wrap), and what to do then
//   tileCoverage     the share of screen tiles (16 x 9 by default), of every depth band and of the nine screen
//                    regions with any change, and the regions with none, by name ("upper third (sky): static").
// round.mjs (the `motion cover` row) and record.mjs (--motion, --game) use them.

/**
 * Starting limits (round.mjs coverageIssue): under `tiles` % of the screen tiles moving the picture is mostly static;
 * a depth band that holds at least `bandMin` % of the tiles with under `band` % of them moving is a static plane; a
 * screen region with under `region` % of its tiles moving is named as static. A tile counts as moving when at least
 * `minShare` of its px (and 2 px) changed at any time in the sample.
 */
export const COVER = Object.freeze({ cols: 16, rows: 9, tiles: 45, band: 20, bandMin: 5, region: 10, minShare: 0.004 });

const REGION_ROWS = ['upper', 'middle', 'lower'], REGION_COLS = ['left', 'centre', 'right'];

/**
 * The name of one of the nine screen regions (3 x 3): "upper-left" … "centre" … "lower-right".
 * @param {number} rx 0..2 (left to right) @param {number} ry 0..2 (top to bottom)
 */
export function regionName(rx, ry) {
  if (rx === 1 && ry === 1) return 'centre';
  return `${REGION_ROWS[ry]}-${REGION_COLS[rx]}`;
}

/**
 * The region a point lies in. @param {number} x @param {number} y @param {number} W @param {number} H
 */
export function regionAt(x, y, W, H) {
  return regionName(Math.max(0, Math.min(2, Math.floor((3 * x) / W))), Math.max(0, Math.min(2, Math.floor((3 * y) / H))));
}

/** most shift pairs registeredDiff tries per tile (shiftCandidates' default `max`) */
export const MAX_SHIFTS = 1024;
/** a camera move over this share of the frame's width or height between two frames is not registered (see pairLimit) */
export const MOVE_LIMIT = 0.25;

/**
 * Can the camera move (dx, dy) between two frames of W x H be taken out? Past a quarter of the frame most px have no
 * partner in the other frame (and a jump that large is a cut or a loop's wrap, not a move): callers skip the pair and
 * say "not measured", or compare it without the camera (a seam).
 * @param {number} dx @param {number} dy @param {number} W @param {number} H
 */
export function pairLimit(dx, dy, W, H) {
  return Math.abs(dx) <= W * MOVE_LIMIT && Math.abs(dy) <= H * MOVE_LIMIT;
}

/**
 * The camera delta to register a loop's SEAM with (last frame -> first frame). A panning loop's camera wraps there:
 * the raw delta is about minus the whole span, which is no shift of any plane. Then the seam is one more step of the
 * pan: the delta of the step before it (`last`), or none when that is unknown.
 * @param {number} dx @param {number} dy the raw delta cam[0] - cam[last] @param {[number, number] | null} last the
 *   delta of the clip's last step @param {number} W @param {number} H
 * @returns {{ dx: number, dy: number, wrapped: boolean }}
 */
export function seamDelta(dx, dy, last, W, H) {
  if (pairLimit(dx, dy, W, H)) return { dx, dy, wrapped: false };
  const ok = !!last && pairLimit(last[0], last[1], W, H);
  return { dx: ok ? /** @type {[number, number]} */ (last)[0] : 0, dy: ok ? /** @type {[number, number]} */ (last)[1] : 0, wrapped: true };
}

/**
 * The screen shifts a plane can show for a camera move of (dx, dy) px: every whole px between none (parallax 0) and
 * 1.5 x the move (a near frame), per axis. EVERY whole px along the longer move is always kept (a plane's shift can
 * be any of them, so thinning them would make a static scene read as moving).
 * Only when the pairs pass `max` is the SHORTER axis thinned (0, its move and its end kept), and the pairs on the
 * line a plane with one parallax for both axes follows (and 1 px either side) are added.
 * @param {number} dx @param {number} dy @param {number} [max]
 * @returns {Int16Array} sx0, sy0, sx1, sy1, …
 */
export function shiftCandidates(dx, dy, max = MAX_SHIFTS) {
  const X = Math.round(dx), Y = Math.round(dy);
  const axis = (/** @type {number} */ d) => {
    const end = Math.sign(d) * Math.ceil(Math.abs(d) * 1.5), out = [];
    for (let s = 0; Math.abs(s) <= Math.abs(end); s += Math.sign(d) || 1) { out.push(s); if (!d) break; }
    return out;
  };
  let xs = axis(X), ys = axis(Y);
  /** @type {number[]} */ const extra = [];
  if (xs.length * ys.length > max) {
    const xMajor = xs.length >= ys.length, major = xMajor ? xs : ys, minor = xMajor ? ys : xs, dMaj = xMajor ? X : Y, dMin = xMajor ? Y : X;
    const keep = Math.max(3, Math.floor(max / major.length)), set = new Set([0, dMin, minor[minor.length - 1]]);
    for (let i = 0; i < keep; i++) set.add(minor[Math.round((i * (minor.length - 1)) / Math.max(1, keep - 1))]);
    const thin = minor.filter((v) => set.has(v)), lo = Math.min(0, minor[minor.length - 1]), hi = Math.max(0, minor[minor.length - 1]);
    for (const s of major) for (let k = -1; k <= 1; k++) {
      const m = Math.round((s * dMin) / dMaj) + k;
      if (m < lo || m > hi || set.has(m)) continue;
      if (xMajor) extra.push(s, m); else extra.push(m, s);
    }
    if (xMajor) ys = thin; else xs = thin;
  }
  const out = new Int16Array(xs.length * ys.length * 2 + extra.length);
  let k = 0;
  for (const sy of ys) for (const sx of xs) { out[k++] = sx; out[k++] = sy; }
  out.set(extra, k);
  return out;
}

/**
 * Px of frame `b` that differ from frame `a` once the camera move between them is taken out. Px (x, y) of `b` is
 * compared with px (x + sx, y + sy) of `a`; (sx, sy) is chosen per tile among shiftCandidates(dx, dy), and a px that
 * still differs is tried at the shifts of the eight tiles around it and of the four planes most tiles agree on.
 * With dx = dy = 0 this is the plain difference of the two frames. An object that moves exactly like a plane
 * (parallax 0 … 1.5 of the camera move) cannot be told from one.
 * UNKNOWN px. A px in the strip the move brought into view (within 1.5 x the move of the leading edge) may show
 * content that was outside frame `a`: when no shift with a partner INSIDE `a` explains it, it is counted as unknown
 * (o.out.unknown), apart from both "changed" and "unchanged" — never silently as unchanged. A tile's shift is chosen
 * among shifts that keep at least half of the tile inside `a`, a px without a partner costs as much as a px that
 * differs, and of two equal shifts the one with more partners wins: a shift that points out of the frame cannot
 * "explain" a tile whose content really changed. A move past pairLimit leaves most of the frame unknown:
 * callers skip such a pair (motionCoverage) or compare it without the camera (a wrapped seam: seamDelta).
 * @param {{ width: number, height: number, data: Uint8Array }} a the earlier frame
 * @param {{ width: number, height: number, data: Uint8Array }} b the later frame (same size)
 * @param {number} dx camera move in whole px, floor(camB.x) - floor(camA.x) @param {number} dy
 * @param {{ eps?: number, tile?: number, heat?: Uint32Array | null, maxCand?: number, out?: { unknown: number } | null }} [o]
 *   eps: per-channel difference that counts (default 0: any); tile: registration tile px (20); heat: per-px counter,
 *   +1 per changed px; out: receives `unknown`, the px that could not be judged
 * @returns {number} changed px
 */
export function registeredDiff(a, b, dx, dy, o = {}) {
  const W = b.width, H = b.height, A = a.data, B = b.data, eps = o.eps ?? 0, heat = o.heat ?? null;
  let total = 0, unknown = 0;
  if (o.out) o.out.unknown = 0;
  if (!Math.round(dx) && !Math.round(dy)) {
    for (let i = 0, p = 0, N = W * H; i < N; i++, p += 4) {
      if (Math.abs(A[p] - B[p]) > eps || Math.abs(A[p + 1] - B[p + 1]) > eps || Math.abs(A[p + 2] - B[p + 2]) > eps) { total++; if (heat) heat[i]++; }
    }
    return total;
  }
  const T = Math.max(4, o.tile ?? 20), cand = shiftCandidates(dx, dy, o.maxCand ?? MAX_SHIFTS), nc = cand.length >> 1;
  const tw = Math.ceil(W / T), th = Math.ceil(H / T), bestOf = new Int16Array(tw * th), votes = new Uint32Array(nc);
  const differs = (/** @type {number} */ p, /** @type {number} */ q) => Math.abs(A[q] - B[p]) > eps || Math.abs(A[q + 1] - B[p + 1]) > eps || Math.abs(A[q + 2] - B[p + 2]) > eps;
  // the strip the move brought into view: a px there may have no partner in `a` at its plane's true shift
  const ex = Math.sign(Math.round(dx)) * Math.ceil(Math.abs(Math.round(dx)) * 1.5), ey = Math.sign(Math.round(dy)) * Math.ceil(Math.abs(Math.round(dy)) * 1.5);
  const inStrip = (/** @type {number} */ x, /** @type {number} */ y) => x + ex < 0 || x + ex >= W || y + ey < 0 || y + ey >= H;
  // pass 1: the shift that explains each tile best, among those that keep half of the tile inside `a` (a px whose
  // partner is outside costs a whole px; of two equal scores the shift with more partners wins)
  for (let j = 0; j < th; j++) {
    const ty = j * T, y1 = Math.min(H, ty + T);
    for (let i = 0; i < tw; i++) {
      const tx = i * T, x1 = Math.min(W, tx + T), area = (x1 - tx) * (y1 - ty);
      let best = Infinity, bs = 0, bin = -1;
      for (let c = 0; c < nc; c++) {
        const sx = cand[c * 2], sy = cand[c * 2 + 1];
        const inX = Math.max(0, Math.min(x1, W - sx) - Math.max(tx, -sx)), inY = Math.max(0, Math.min(y1, H - sy) - Math.max(ty, -sy)), inside = inX * inY;
        if ((sx || sy) && inside * 2 < area) continue;
        let score = area - inside;
        if (score > best) continue;
        const ya = Math.max(ty, -sy), yb = Math.min(y1, H - sy), xa = Math.max(tx, -sx), xb = Math.min(x1, W - sx);
        for (let y = ya; y < yb && score <= best; y++) {
          const row = y * W, row2 = (y + sy) * W + sx;
          for (let x = xa; x < xb; x++) if (differs((row + x) * 4, (row2 + x) * 4)) score++;
        }
        if (score < best || (score === best && inside > bin)) { best = score; bs = c; bin = inside; if (!score) break; }
      }
      bestOf[j * tw + i] = bs;
      votes[bs]++;
    }
  }
  // the shifts most tiles settled on: the planes of the frame (a tile that straddles two planes borrows them)
  const top = [0, 1, 2, 3].map(() => -1);
  for (let k = 0; k < top.length; k++) {
    let bc = -1, bv = 0;
    for (let c = 0; c < nc; c++) if (votes[c] > bv && !top.includes(c)) { bv = votes[c]; bc = c; }
    top[k] = bc;
  }
  // pass 2: a px is explained when its tile's shift, a neighbouring tile's or one of the frame's main plane shifts
  // finds the same px inside `a`. Unexplained: unknown inside the entering strip, changed everywhere else
  const tryC = (/** @type {number} */ c, /** @type {number} */ x, /** @type {number} */ y) => {
    if (c < 0) return 1;
    const xx = x + cand[c * 2], yy = y + cand[c * 2 + 1];
    if (xx < 0 || xx >= W || yy < 0 || yy >= H) return -1;                       // no partner at this shift
    return differs((y * W + x) * 4, (yy * W + xx) * 4) ? 1 : 0;
  };
  for (let j = 0; j < th; j++) {
    const ty = j * T, y1 = Math.min(H, ty + T);
    for (let i = 0; i < tw; i++) {
      const tx = i * T, x1 = Math.min(W, tx + T), own = bestOf[j * tw + i];
      for (let y = ty; y < y1; y++) {
        for (let x = tx; x < x1; x++) {
          if (tryC(own, x, y) === 0) continue;
          let explained = false;
          for (let nj = Math.max(0, j - 1); nj <= Math.min(th - 1, j + 1) && !explained; nj++) {
            for (let ni = Math.max(0, i - 1); ni <= Math.min(tw - 1, i + 1); ni++) {
              const c = bestOf[nj * tw + ni];
              if (c !== own && tryC(c, x, y) === 0) { explained = true; break; }
            }
          }
          for (let k = 0; k < top.length && !explained; k++) if (top[k] >= 0 && top[k] !== own && tryC(top[k], x, y) === 0) explained = true;
          if (explained) continue;
          if (inStrip(x, y)) unknown++;
          else { total++; if (heat) heat[y * W + x]++; }
        }
      }
    }
  }
  if (o.out) o.out.unknown = unknown;
  return total;
}

/**
 * The camera move between two frames when the page reports none: the LARGEST whole-px shift (within ±`max`) that
 * explains a real share of the frame's textured px (a peak: no neighbouring shift explains more). The nearest plane moves most, so that is the play plane's move:
 * { dx, dy } in the sense registeredDiff takes (b(x, y) = a(x + dx, y + dy)), `same` = the share of textured grid px
 * it explains. { 0, 0 } when nothing but "no move" explains the frame (or the frame has no texture).
 * @param {{ width: number, height: number, data: Uint8Array }} a @param {{ width: number, height: number, data: Uint8Array }} b
 * @param {number} [max] @param {number} [stride]
 */
export function estimateShift(a, b, max = 12, stride = 3) {
  const W = b.width, H = b.height, A = a.data, B = b.data;
  // grid px of b that sit on an edge (flat areas match at every shift and say nothing)
  /** @type {number[]} */ const pts = [];
  for (let y = max; y < H - max; y += stride) for (let x = max; x < W - max; x += stride) {
    const p = (y * W + x) * 4, r = p + 4, d = p + W * 4;
    if (B[p] !== B[r] || B[p + 1] !== B[r + 1] || B[p + 2] !== B[r + 2] || B[p] !== B[d] || B[p + 1] !== B[d + 1] || B[p + 2] !== B[d + 2]) pts.push(p);
  }
  if (pts.length < 32) return { dx: 0, dy: 0, same: 1 };
  const score = (/** @type {number} */ sx, /** @type {number} */ sy) => {
    const off = (sy * W + sx) * 4;
    let same = 0;
    for (let k = 0; k < pts.length; k++) { const p = pts[k], q = p + off; if (A[q] === B[p] && A[q + 1] === B[p + 1] && A[q + 2] === B[p + 2]) same++; }
    return same / pts.length;
  };
  const pick = (/** @type {{ sx: number, sy: number, v: number }[]} */ list) => {
    const sorted = list.map((e) => e.v).sort((p, q) => p - q), thr = Math.max(0.15, 2 * sorted[sorted.length >> 1]);
    // only peaks count: next to the true shift a blocky texture still matches by half
    const at = new Map(list.map((e) => [`${e.sx},${e.sy}`, e.v]));
    const peak = (/** @type {{ sx: number, sy: number, v: number }} */ e) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && (at.get(`${e.sx + dx},${e.sy + dy}`) ?? 0) > e.v) return false; return true; };
    let best = null;
    for (const e of list) if (e.v >= thr && peak(e) && (!best || Math.abs(e.sx) + Math.abs(e.sy) > Math.abs(best.sx) + Math.abs(best.sy) || (Math.abs(e.sx) + Math.abs(e.sy) === Math.abs(best.sx) + Math.abs(best.sy) && e.v > best.v))) best = e;
    return best;
  };
  const s0 = score(0, 0);
  // along x first (a side-scroller); the full window only when neither a move along x nor "no move" explains the frame
  /** @type {{ sx: number, sy: number, v: number }[]} */ let list = [];
  for (let sx = -max; sx <= max; sx++) list.push({ sx, sy: 0, v: sx ? score(sx, 0) : s0 });
  let best = pick(list);
  if ((!best || (!best.sx && !best.sy)) && s0 < 0.5) {
    list = [];
    for (let sy = -max; sy <= max; sy++) for (let sx = -max; sx <= max; sx++) list.push({ sx, sy, v: sx || sy ? score(sx, sy) : s0 });
    best = pick(list);
  }
  return best ? { dx: best.sx, dy: best.sy, same: best.v } : { dx: 0, dy: 0, same: s0 };
}

/**
 * Coverage of a change map: which screen tiles, depth bands and screen regions moved at all.
 * @param {ArrayLike<number>} heat per-px change count (0 = never changed) @param {number} W @param {number} H
 * @param {{ cols?: number, rows?: number, minShare?: number, band?: ArrayLike<number> | null, bandNames?: string[],
 *   region?: number }} [o] band: a band index per px (look.mjs bandMap) with its names; region: the % of a
 *   region's tiles under which it is named as static (COVER.region)
 * @returns {{ cols: number, rows: number, alive: Uint8Array, changed: Uint32Array, tileBand: Int16Array, share: number,
 *   pxShare: number, bands: { name: string, tiles: number, alive: number, share: number }[],
 *   regions: { name: string, tiles: number, alive: number, share: number, band: string }[],
 *   dead: { name: string, band: string, share: number }[] }}
 *   share: % of tiles that moved; pxShare: % of px that changed at least once; dead: static regions, whole thirds merged
 */
export function tileCoverage(heat, W, H, o = {}) {
  const cols = Math.max(1, Math.min(W, o.cols ?? COVER.cols)), rows = Math.max(1, Math.min(H, o.rows ?? COVER.rows));
  const minShare = o.minShare ?? COVER.minShare, band = o.band ?? null, names = o.bandNames ?? [];
  const nt = cols * rows, changed = new Uint32Array(nt), size = new Uint32Array(nt), alive = new Uint8Array(nt);
  const nb = names.length, votes = band && nb ? new Uint32Array(nt * nb) : null, tileBand = new Int16Array(nt).fill(-1);
  let px = 0;
  for (let y = 0; y < H; y++) {
    const ty = Math.min(rows - 1, Math.floor((y * rows) / H));
    for (let x = 0; x < W; x++) {
      const i = y * W + x, t = ty * cols + Math.min(cols - 1, Math.floor((x * cols) / W));
      size[t]++;
      if (heat[i]) { changed[t]++; px++; }
      if (votes) { const k = /** @type {ArrayLike<number>} */ (band)[i]; if (k >= 0 && k < nb) votes[t * nb + k]++; }
    }
  }
  let live = 0;
  for (let t = 0; t < nt; t++) {
    if (changed[t] >= Math.max(2, Math.ceil(size[t] * minShare))) { alive[t] = 1; live++; }
    if (votes) { let bk = -1, bv = 0; for (let k = 0; k < nb; k++) if (votes[t * nb + k] > bv) { bv = votes[t * nb + k]; bk = k; } tileBand[t] = bk; }
  }
  const bands = names.map((name, k) => {
    let n = 0, a = 0;
    for (let t = 0; t < nt; t++) if (tileBand[t] === k) { n++; a += alive[t]; }
    return { name, tiles: n, alive: a, share: n ? (100 * a) / n : NaN };
  }).filter((b) => b.tiles > 0);
  /** @type {{ name: string, tiles: number, alive: number, share: number, band: string }[]} */ const regions = [];
  for (let ry = 0; ry < 3; ry++) for (let rx = 0; rx < 3; rx++) {
    let n = 0, a = 0;
    const bv = new Uint32Array(Math.max(1, nb));
    for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
      if (Math.min(2, Math.floor((3 * (tx + 0.5)) / cols)) !== rx || Math.min(2, Math.floor((3 * (ty + 0.5)) / rows)) !== ry) continue;
      const t = ty * cols + tx;
      n++; a += alive[t];
      if (tileBand[t] >= 0) bv[tileBand[t]]++;
    }
    const top = [...bv.keys()].filter((k) => nb && bv[k] >= Math.max(1, n * 0.25)).sort((p, q) => bv[q] - bv[p]).slice(0, 2).map((k) => names[k]);
    regions.push({ name: regionName(rx, ry), tiles: n, alive: a, share: n ? (100 * a) / n : NaN, band: top.join(', ') });
  }
  return { cols, rows, alive, changed, tileBand, share: (100 * live) / nt, pxShare: (100 * px) / Math.max(1, W * H), bands, regions,
    dead: deadRegions(regions, o.region ?? COVER.region) };
}

/**
 * The static regions of a coverage result, whole rows of the frame merged: "upper third", "upper two thirds",
 * "the whole frame"; else the single regions.
 * @param {{ name: string, tiles: number, share: number, band: string }[]} regions nine, row by row
 * @param {number} limit % of a region's tiles under which it is static
 * @returns {{ name: string, band: string, share: number }[]}
 */
export function deadRegions(regions, limit) {
  const dead = regions.map((r) => r.tiles > 0 && r.share < limit);
  const rowDead = [0, 1, 2].map((ry) => dead[ry * 3] && dead[ry * 3 + 1] && dead[ry * 3 + 2]);
  const bandsOf = (/** @type {number[]} */ idx) => [...new Set(idx.flatMap((i) => regions[i].band.split(', ').filter(Boolean)))].slice(0, 3).join(', ');
  const shareOf = (/** @type {number[]} */ idx) => { let n = 0, a = 0; for (const i of idx) { n += regions[i].tiles; a += (regions[i].share * regions[i].tiles) / 100; } return n ? (100 * a) / n : 0; };
  const row = (/** @type {number} */ ry) => [ry * 3, ry * 3 + 1, ry * 3 + 2];
  /** @type {{ name: string, band: string, share: number }[]} */ const out = [];
  const add = (/** @type {string} */ name, /** @type {number[]} */ idx) => out.push({ name, band: bandsOf(idx), share: shareOf(idx) });
  if (rowDead[0] && rowDead[1] && rowDead[2]) { add('the whole frame', [0, 1, 2, 3, 4, 5, 6, 7, 8]); return out; }
  const used = new Set();
  if (rowDead[0] && rowDead[1]) { add('upper two thirds', [...row(0), ...row(1)]); row(0).concat(row(1)).forEach((i) => used.add(i)); }
  else if (rowDead[1] && rowDead[2]) { add('lower two thirds', [...row(1), ...row(2)]); row(1).concat(row(2)).forEach((i) => used.add(i)); }
  for (let ry = 0; ry < 3; ry++) if (rowDead[ry] && !used.has(ry * 3)) { add(`${REGION_ROWS[ry]} third`, row(ry)); row(ry).forEach((i) => used.add(i)); }
  for (let i = 0; i < 9; i++) if (dead[i] && !used.has(i)) add(regions[i].name, [i]);
  return out;
}

/**
 * "upper third (sky, bg3): static; lower-left (play): static", or '' when nothing is static.
 * @param {{ name: string, band: string }[]} dead @param {number} [max]
 */
export function deadText(dead, max = 4) {
  return dead.slice(0, max).map((d) => `${d.name}${d.band ? ` (${d.band})` : ''}: static`).join('; ') + (dead.length > max ? `; +${dead.length - max} more` : '');
}

/**
 * Coverage of a run of frames: frame-to-frame changes (camera taken out when `cams` says it moved) summed into a
 * heat map, then tileCoverage.
 * @param {{ width: number, height: number, data: Uint8Array }[]} frames in time order, one size
 * @param {Parameters<typeof tileCoverage>[3] & { cams?: ({ x: number, y: number } | null)[] | null, eps?: number, tile?: number }} [o]
 *   cams: the camera of each frame (world px); null entries or no list = a still camera
 * @returns {ReturnType<typeof tileCoverage> & { heat: Uint32Array, mean: number, max: number, frames: number, moved: boolean,
 *   pairs: number, skipped: number, unknownPct: number, maxMove: number }}
 *   mean / max: changed px per frame step; moved: the camera moved during the sample; pairs: frame pairs compared;
 *   skipped: pairs NOT measured because the camera moved past pairLimit between them (a cut, or a sample step too
 *   long for the camera's speed); unknownPct: mean % of the frame per compared pair that could not be judged (the
 *   strip the move brought into view); maxMove: the largest camera move between two compared frames, px
 */
export function motionCoverage(frames, o = {}) {
  if (!frames.length) throw new Error('motionCoverage: no frames');
  const W = frames[0].width, H = frames[0].height, heat = new Uint32Array(W * H), cams = o.cams ?? null;
  let sum = 0, max = 0, moved = false, pairs = 0, skipped = 0, unk = 0, maxMove = 0;
  const out = { unknown: 0 };
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].width !== W || frames[i].height !== H) throw new Error('motionCoverage: frames differ in size');
    const c0 = cams ? cams[i - 1] : null, c1 = cams ? cams[i] : null;
    const dx = c0 && c1 ? Math.floor(c1.x) - Math.floor(c0.x) : 0, dy = c0 && c1 ? Math.floor(c1.y) - Math.floor(c0.y) : 0;
    if (dx || dy) moved = true;
    if (!pairLimit(dx, dy, W, H)) { skipped++; continue; }      // not measurable: said, never read as "nothing moved"
    const n = registeredDiff(frames[i - 1], frames[i], dx, dy, { heat, eps: o.eps, tile: o.tile, out });
    pairs++; unk += out.unknown; maxMove = Math.max(maxMove, Math.abs(dx), Math.abs(dy));
    sum += n; if (n > max) max = n;
  }
  return { ...tileCoverage(heat, W, H, o), heat, mean: pairs ? sum / pairs : 0, max, frames: frames.length, moved,
    pairs, skipped, unknownPct: pairs ? (100 * unk) / (pairs * W * H) : 0, maxMove };
}

/**
 * Why the motion lever moves up on coverage, or '': under COVER.tiles % of the screen moves, or a depth plane that
 * holds COVER.bandMin % of the tiles or more is static (the near frame is reported, not judged).
 * @param {{ share: number, bands: { name: string, tiles: number, share: number }[], dead: { name: string, band: string }[],
 *   cols: number, rows: number } | null | undefined} cov @param {typeof COVER} [lim]
 */
export function coverageWhy(cov, lim = COVER) {
  if (!cov || !Number.isFinite(cov.share)) return '';
  const nt = cov.cols * cov.rows;
  const planes = cov.bands.filter((b) => b.name !== 'fore' && b.tiles >= (nt * lim.bandMin) / 100 && b.share < lim.band);
  if (!(cov.share < lim.tiles) && !planes.length) return '';
  const parts = [`${Math.round(cov.share)} % of the screen moves at a still camera${cov.share < lim.tiles ? ` (under ${lim.tiles} %)` : ''}`];
  if (planes.length) parts.push(`static plane(s): ${planes.map((b) => `${b.name} ${Math.round(b.share)} % of ${b.tiles} tiles`).join(', ')}`);
  const dt = deadText(cov.dead, 3);
  if (dt) parts.push(dt);
  return parts.join('; ');
}

// ---------------------------------------------------------------- motion measures of the look list
// record.mjs --motion / --check runs these over a clip shot with a still camera:
//   cadence        a region that changes in HELD steps at a steady rate: are its holds all the same length?
//   moverTravel    a named mover's box: does any of its change reach 2 px across?
//   travelTracker  the same box over the frames: does its content go 2 px, or is every change an edge going 1 px?
//   markTracker    a character clip: does a small one-colour mark keep one silhouette while it stays in place?

/**
 * Limits of the motion measures. tile: the cadence tile in px at a 360 px shorter side (it scales with the frame);
 * minSteps: changes a tile needs to be read as a stepper; minHold: the mean hold, in frames, from which a region
 * counts as moving in held steps; minTiles: tiles that must change only on one stepper's frames to be a region
 * worth a verdict (a part, not a mote); jump: the share of a region's steps on which something in it moves 2 px or more
 * at once, from which it counts as moving in held steps (under it, it creeps); limp: holds of n and n + 1 frames are called uneven up to this n (4 and 5 frames
 * differ by a quarter, 11 and 12 by a tenth: said, not failed); travel: px a mover's change must reach across to
 * read as motion at 1x; markShare: a mark may hold this share of the clip's px at most (markMin px at least are
 * allowed); markAspect: its box is no longer than this many times its width; markSeen: it must show in this share of
 * the frames; markShapes / markChange: a mark with this many silhouettes that changes in place on this share of the
 * frame steps is not rigid.
 */
export const MOTION = Object.freeze({ tile: 16, minSteps: 4, minHold: 2, minTiles: 3, jump: 0.5, limp: 5, travel: 2, markShare: 0.0012, markMin: 16, markAspect: 3, markSeen: 0.9, markShapes: 3, markChange: 0.25 });

/** The cadence tile for a W x H frame, px (MOTION.tile at a 360 px shorter side, 4 at least). @param {number} W @param {number} H */
export const cadenceTile = (W, H) => Math.max(4, Math.round((MOTION.tile * Math.min(W, H)) / 360));

/**
 * Which tiles of two same-size frames differ (a still camera), and how: out[ty * cols + tx] is 1 where any px of the
 * tile changed and 2 where the changed px hold a 2x2 block (something there jumped 2 px or more; a shape that crept
 * 1 px leaves lines 1 px thick). cols = ceil(W / tile).
 * @param {{ width: number, height: number, data: Uint8Array }} a @param {{ width: number, height: number, data: Uint8Array }} b
 * @param {number} tile px @param {Uint8Array} out ceil(W / tile) * ceil(H / tile) cells, cleared first @returns {Uint8Array} out
 */
export function tileChanges(a, b, tile, out) {
  const W = a.width, H = a.height, cols = Math.ceil(W / tile), A = a.data, B = b.data;
  let prev = new Uint8Array(W), cur = new Uint8Array(W);
  out.fill(0);
  for (let y = 0; y < H; y++) {
    const row = Math.floor(y / tile) * cols;
    for (let x = 0, p = y * W * 4; x < W; x++, p += 4) {
      const ch = A[p] !== B[p] || A[p + 1] !== B[p + 1] || A[p + 2] !== B[p + 2] ? 1 : 0;
      cur[x] = ch;
      if (!ch) continue;
      const t = row + Math.floor(x / tile);
      if (x > 0 && cur[x - 1] && prev[x] && prev[x - 1]) out[t] = 2;
      else if (!out[t]) out[t] = 1;
    }
    const sw = prev; prev = cur; cur = sw;
  }
  return out;
}

/**
 * Is a rising list of frame indices one steady rate sampled on whole frames (index j = floor(phase + j * rate) for
 * some rate and phase)? Eased motion, one-off events and two movers in one place are not.
 * @param {number[]} idx
 */
export function steadySteps(idx) {
  let lo = -Infinity, hi = Infinity;
  for (let i = 0; i < idx.length; i++) for (let j = i + 1; j < idx.length; j++) {
    const d = idx[j] - idx[i], n = j - i;
    if ((d - 1) / n > lo) lo = (d - 1) / n;
    if ((d + 1) / n < hi) hi = (d + 1) / n;
    if (lo >= hi) return false;
  }
  return true;
}

/**
 * The cadence of everything that moves in held steps. Per tile, the frame steps on which it changed. A tile that
 * changes MOTION.minSteps times or more, with a mean hold of MOTION.minHold frames or more, at one steady rate
 * (steadySteps) is a CLOCK: the steps of one part. Every tile that only ever changes on a clock's steps belongs to
 * it (a spoke sweeps through a tile for part of the turn; the middle changes on every step); the tiles of one clock are
 * a region, read when it holds MOTION.minTiles tiles or more and JUMPS: on MOTION.jump of its steps or more
 * something in it moves 2 px or more at once (tileChanges' 2). A body that creeps 1 px at a time is the finest motion
 * there is and is not a held step. A region's cadence is EVEN when every hold is the same number of frames. A steady
 * rate that is not a whole number of frames per step gives holds of n and n + 1 frames in turn: up to
 * n = MOTION.limp that shows as a limp and fails; longer holds that differ by one frame are `slight` (said, not
 * failed).
 * @param {Uint8Array[]} steps one tileChanges result per frame step, in order
 * @param {{ cols: number, rows: number, tile: number, frames?: number }} o frames: the clip's frame count (to say how
 *   many steps an even hold gives)
 * @returns {{ regions: { tiles: number, x: number, y: number, steps: number, per: number, intervals: number[], even: boolean, limp: boolean }[],
 *   uneven: number, slight: number, ok: boolean, measure: string }} regions: largest first, x, y = the middle of the
 *   region in px, per: mean frames per step, intervals: the first holds; uneven: regions that limp; slight: uneven
 *   regions past MOTION.limp; measure: one phrase for the look row
 */
export function cadence(steps, o) {
  const S = steps.length, T = o.cols * o.rows;
  /** @type {number[][]} */ const idx = [];
  for (let t = 0; t < T; t++) { /** @type {number[]} */ const a = []; for (let s = 0; s < S; s++) if (steps[s][t]) a.push(s); idx.push(a); }
  const per = (/** @type {number[]} */ a) => (a[a.length - 1] - a[0]) / (a.length - 1);
  // clocks: the tiles that step steadily, the one with the most steps first
  const clocks = [];
  for (let t = 0; t < T; t++) if (idx[t].length >= MOTION.minSteps && per(idx[t]) >= MOTION.minHold && steadySteps(idx[t])) clocks.push(t);
  clocks.sort((a, b) => idx[b].length - idx[a].length || a - b);
  const taken = new Uint8Array(T), regions = [];
  for (const c of clocks) {
    if (taken[c]) continue;
    const on = new Uint8Array(S);
    for (const s of idx[c]) on[s] = 1;
    /** @type {number[]} */ const mine = [];
    let x0 = o.cols, y0 = o.rows, x1 = -1, y1 = -1;
    for (let t = 0; t < T; t++) {
      if (taken[t] || !idx[t].length || !idx[t].every((s) => on[s])) continue;
      taken[t] = 1; mine.push(t);
      const tx = t % o.cols, ty = Math.floor(t / o.cols);
      if (tx < x0) x0 = tx; if (tx > x1) x1 = tx; if (ty < y0) y0 = ty; if (ty > y1) y1 = ty;
    }
    if (mine.length < MOTION.minTiles) continue;
    let jumps = 0;
    for (const s of idx[c]) if (mine.some((t) => steps[s][t] === 2)) jumps++;
    if (jumps < MOTION.jump * idx[c].length) continue;
    /** @type {number[]} */ const iv = [];
    for (let j = 1; j < idx[c].length; j++) iv.push(idx[c][j] - idx[c][j - 1]);
    const p = per(idx[c]), even = iv.every((v) => v === iv[0]);
    regions.push({ tiles: mine.length, x: Math.round(((x0 + x1 + 1) / 2) * o.tile), y: Math.round(((y0 + y1 + 1) / 2) * o.tile), steps: idx[c].length,
      per: p, intervals: iv.slice(0, 12), even, limp: !even && Math.floor(p) <= MOTION.limp });
  }
  regions.sort((a, b) => b.tiles - a.tiles);
  const bad = regions.filter((r) => r.limp), slight = regions.filter((r) => !r.even && !r.limp), w = bad[0], F = o.frames ?? 0;
  const at = (/** @type {number} */ n) => `${n} frames a step${F && F % n === 0 ? ` (${F / n} steps in the clip's ${F} frames)` : ''}`;
  const held = (/** @type {typeof regions} */ rs) => [...new Set(rs.flatMap((r) => r.intervals))].sort((a, b) => a - b).slice(0, 4).join(', ');
  const evenN = regions.length - bad.length - slight.length;
  const long = slight.length ? `${slight.length} region(s) in long holds that differ by one frame (${held(slight)})` : '';
  const measure = w ? `steps of ${w.intervals.slice(0, 8).join(', ')} frames in the ${w.tiles} tiles round ${w.x},${w.y} (${w.per.toFixed(2)} frames a step); even at ${at(Math.floor(w.per))} or ${at(Math.ceil(w.per))}`
      + (bad.length > 1 ? `; ${bad.length - 1} more region(s) step unevenly` : '')
    : evenN ? `${evenN} region(s) move in held steps of a whole number of frames (${held(regions.filter((r) => r.even))})${long ? `; ${long}` : ''}`
      : long || 'nothing moves in held steps at a steady rate';
  return { regions, uneven: bad.length, slight: slight.length, ok: !bad.length, measure };
}

/**
 * How far the change inside a rect reaches: the px of it that ever change and the side of the largest square of
 * changed px (a body that moves 2 px sweeps an area 2 px across; an edge that creeps 1 px leaves a line 1 px thick).
 * @param {ArrayLike<number>} heat per-px change count of the clip @param {number} W @param {number} H
 * @param {number[]} rect x, y, w, h in px (clamped to the frame)
 * @returns {{ px: number, area: number, across: number }} px: changed px in the rect; area: the rect's px; across: the
 *   largest square of changed px, its side
 */
export function moverTravel(heat, W, H, rect) {
  const x0 = Math.max(0, Math.floor(rect[0])), y0 = Math.max(0, Math.floor(rect[1])), x1 = Math.min(W, Math.ceil(rect[0] + rect[2])), y1 = Math.min(H, Math.ceil(rect[1] + rect[3]));
  const w = Math.max(0, x1 - x0), h = Math.max(0, y1 - y0);
  let px = 0, across = 0, prev = new Uint16Array(w + 1), cur = new Uint16Array(w + 1);
  for (let y = 0; y < h; y++) {
    cur[0] = 0;
    for (let x = 0; x < w; x++) {
      if (!heat[(y0 + y) * W + x0 + x]) { cur[x + 1] = 0; continue; }
      px++;
      const s = 1 + Math.min(prev[x], prev[x + 1], cur[x]);
      cur[x + 1] = s;
      if (s > across) across = s;
    }
    const t = prev; prev = cur; cur = t;
  }
  return { px, area: w * h, across };
}

/**
 * Limits of the travel measure: store, the px of rect content kept per clip (4 bytes each, shared by its rects);
 * work, the px compared per rect before it gives up (then the rect is not measured).
 */
export const TRAVEL = Object.freeze({ store: 1 << 22, work: 2e8 });

/**
 * Is the change of px k from state a to state b the work of an edge that went under MOTION.travel px? Either the px
 * now shows the colour that lay that near it in a, along its row or its column (an edge crept over it, or the
 * content shifted), or its own colour went to a changed px that near (it was left behind, and shows whatever lay
 * under it, any colour).
 * @param {Int32Array} a @param {Int32Array} b @param {number} k @param {number} x @param {number} y the px, in a
 *   w x h state @param {number} w @param {number} h
 */
function edgeWent(a, b, k, x, y, w, h) {
  const now = b[k], was = a[k];
  for (let s = 1; s < MOTION.travel; s++) {
    if (x >= s) { const q = k - s; if (a[q] === now || (b[q] === was && a[q] !== was)) return true; }
    if (x + s < w) { const q = k + s; if (a[q] === now || (b[q] === was && a[q] !== was)) return true; }
    if (y >= s) { const q = k - s * w; if (a[q] === now || (b[q] === was && a[q] !== was)) return true; }
    if (y + s < h) { const q = k + s * w; if (a[q] === now || (b[q] === was && a[q] !== was)) return true; }
  }
  return false;
}

/**
 * How far the content of each rect goes over a clip: the travel of a named mover. Feed every frame in order with
 * add(); result() gives one row per rect.
 * The px across (moverTravel) cannot tell a body that goes 2 px from one that lifts 1 px: a lit rim over a fill
 * changes two rows of px when it rises one, and a shade that shifts inside a still outline changes a block of px
 * while no edge of the body moves at all. What tells them apart is HOW each px changes between two states of the
 * rect. Where an edge goes 1 px, every changed px takes the colour of the px next to it (edgeWent), played forward
 * and played back. Where a body goes 2 px or more, the px 2 px past its old edge show a colour that was not next to
 * them; where a thing appears in place (an eye that opens, a glint, a flame), its px show a colour that was not
 * there at all. So a rect is FAINT by this measure only when every px of every block of change MOTION.travel
 * across is, between ANY two of its states and in both orders, the work of an edge that went less. Anything else
 * that large is seen, whatever made it, and counts as travel.
 * What it does not tell: one px that shows travel passes the whole rect (a tail tip that goes 2 px carries a body
 * whose breath is 1 px: `part` says how few px it was), and so does anything else that moves inside the rect (grass
 * before the body, a shadow under it). Edges are followed along rows and columns: a 1 px creep on a diagonal counts
 * as travel.
 * The distinct states of each rect are kept (TRAVEL.store px in all) and compared pair by pair (TRAVEL.work px per
 * rect); a rect past either limit is judged on what was compared when that already shows travel, else it is not
 * measured (travel null).
 * @param {number} W @param {number} H the clip's frame size
 * @param {number[][]} rects x, y, w, h in px, each clamped to the frame
 * @returns {{ add(img: { width: number, height: number, data: Uint8Array }): void,
 *   result(): { travel: number | null, states: number, at?: number[], part?: number }[] }} travel: 0 when no px of the rect changes,
 *   MOTION.travel when its content goes that far or farther (or changes in place that large), MOTION.travel - 1 when
 *   every block of change is edges that go less (and when no change is that large), null when not measured; states:
 *   the distinct states kept; at: the first px (x, y in the frame) that shows the travel; part: how many px of the
 *   rect show it (a body that goes 2 px shows it along its whole edge, a tail tip in a few px)
 */
export function travelTracker(W, H, rects) {
  const boxes = rects.map((r) => {
    const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1])), x1 = Math.min(W, Math.ceil(r[0] + r[2])), y1 = Math.min(H, Math.ceil(r[1] + r[3]));
    // kept: the rect and the px next to it (what an edge at its border came from), inside the frame
    const m = MOTION.travel - 1, kx = Math.max(0, x0 - m), ky = Math.max(0, y0 - m), w = Math.max(0, Math.min(W, x1 + m) - kx), h = Math.max(0, Math.min(H, y1 + m) - ky);
    const none = x1 <= x0 || y1 <= y0;
    return { kx, ky, w: none ? 0 : w, h: none ? 0 : h, ix: x0 - kx, iy: y0 - ky, iw: Math.max(0, x1 - x0), ih: Math.max(0, y1 - y0),
      /** @type {Int32Array[]} */ states: [], /** @type {Map<number, number[]>} */ byHash: new Map(), full: false, cur: new Int32Array(none ? 0 : w * h) };
  });
  const budget = Math.floor(TRAVEL.store / Math.max(1, boxes.length));
  return {
    add(img) {
      if (img.width !== W || img.height !== H) throw new Error('travelTracker: frames differ in size');
      const d = img.data;
      for (const b of boxes) {
        if (!b.w || !b.h || b.full) continue;
        const c = b.cur, last = b.states.length ? b.states[b.states.length - 1] : null;
        let hash = 0x811c9dc5, same = !!last;
        for (let y = 0, k = 0; y < b.h; y++) for (let x = 0, p = ((b.ky + y) * W + b.kx) * 4; x < b.w; x++, p += 4, k++) {
          const v = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2];
          c[k] = v; hash = Math.imul(hash ^ v, 0x01000193);
          if (same && /** @type {Int32Array} */ (last)[k] !== v) same = false;
        }
        if (same) continue;
        const seen = b.byHash.get(hash);
        if (seen && seen.some((i) => { const s = b.states[i]; for (let k = 0; k < c.length; k++) if (s[k] !== c[k]) return false; return true; })) continue;
        if ((b.states.length + 1) * c.length > budget) { b.full = true; continue; }
        if (seen) seen.push(b.states.length); else b.byHash.set(hash, [b.states.length]);
        b.states.push(c); b.cur = new Int32Array(c.length);
      }
    },
    result() {
      const T = MOTION.travel;
      return boxes.map((b) => {
        const S = b.states, n = S.length, w = b.w, h = b.h;
        if (n < 2) return { travel: b.full ? null : 0, states: n };
        // the px of the rect that ever change, and which of them lie in a block of changed px T across
        const ch = new Uint8Array(w * h);
        let any = false;
        for (let y = b.iy; y < b.iy + b.ih; y++) for (let x = b.ix, k = y * w + x; x < b.ix + b.iw; x++, k++) { const v = S[0][k]; for (let s = 1; s < n; s++) if (S[s][k] !== v) { ch[k] = 1; any = true; break; } }
        if (!any) return { travel: b.full ? null : 0, states: n };
        /** @type {number[]} */ const block = [];
        const inBlock = new Uint8Array(w * h);
        let prev = new Uint16Array(w + 1), cur = new Uint16Array(w + 1);
        for (let y = 0; y < h; y++) {
          cur[0] = 0;
          for (let x = 0; x < w; x++) {
            const q = ch[y * w + x] ? 1 + Math.min(prev[x], prev[x + 1], cur[x]) : 0;
            cur[x + 1] = q;
            if (q >= T) for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const k = (y - j) * w + x - i; if (!inBlock[k]) { inBlock[k] = 1; block.push(k); } }
          }
          const t = prev; prev = cur; cur = t;
        }
        if (!block.length) return { travel: b.full ? null : T - 1, states: n };
        // every two states, forward and back: a block px that differs must be the work of an edge that went less
        const shows = new Uint8Array(w * h);
        let work = 0, part = 0, at = null, all = !b.full;
        pairs: for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          if ((work += block.length) > TRAVEL.work) { all = false; break pairs; }
          const A = S[i], B = S[j];
          for (const k of block) {
            if (A[k] === B[k] || shows[k]) continue;
            const x = k % w, y = (k - x) / w;
            if (edgeWent(A, B, k, x, y, w, h) && edgeWent(B, A, k, x, y, w, h)) continue;
            shows[k] = 1; part++;
            if (!at) at = [b.kx + x, b.ky + y];
          }
        }
        return at ? { travel: T, states: n, at, part } : { travel: all ? T - 1 : null, states: n };
      });
    },
  };
}

/**
 * The named movers of a clip that move too little to read at 1x. An actor box that the page moves (its place or size
 * changes by MOTION.travel px or more over the clip) travels; one that stays is read from the px that change inside
 * it: none at all is a still thing (not judged); change that nowhere reaches MOTION.travel px across is FAINT, and so
 * is change that is all the edges of a body going less than MOTION.travel px (the row's `travel`, from
 * travelTracker: a 1 px breath of a shaded body changes two rows of px and travels 1). A `declared` row (a mover the
 * plan lists, given by the box of its shape) is only called when NO px of its box change: a wide shape can hold thin
 * or scattered movers (glints, grass tips) that this measure cannot tell from a faint one.
 * @param {ArrayLike<number>} heat per-px change count of the clip @param {number} W @param {number} H
 * @param {{ name: string, rect: number[], moved?: number, declared?: boolean, travel?: number | null }[]} rows rect: x, y,
 *   w, h in the heat's px (an actor: the union of its box over the clip); moved: how far the box itself travels, px;
 *   travel: how far its content goes (travelTracker), null or absent when not measured: then the px across decide
 * @returns {{ rows: { name: string, px: number, across: number, moved: number, travel: number | null, verdict: 'travels' | 'faint' | 'still' | 'off' }[],
 *   faint: number, judged: number, ok: boolean, measure: string }} measure: the FAINT MOVER phrase, else how many
 *   movers move (and how many movers of the plan change: their travel is not measured)
 */
export function faintMovers(heat, W, H, rows) {
  const T = MOTION.travel;
  const out = rows.map((r) => {
    const m = moverTravel(heat, W, H, r.rect), moved = r.moved ?? 0, travel = r.travel ?? null;
    /** @type {'travels' | 'faint' | 'still' | 'off'} */
    const verdict = !m.area ? 'off' : r.declared ? (m.px ? 'travels' : 'faint')
      : moved >= T || (m.across >= T && (travel === null || travel >= T)) ? 'travels' : m.px ? 'faint' : 'still';
    return { name: r.name, px: m.px, across: m.across, moved, travel, verdict };
  });
  // a mover of the plan passes on any change in its box: how far it goes is not measured, and the line says so
  const boxN = out.filter((r, i) => r.verdict === 'travels' && !rows[i].declared).length, planN = out.filter((r, i) => r.verdict === 'travels' && rows[i].declared).length;
  const faint = out.filter((r) => r.verdict === 'faint'), judged = out.filter((r) => r.verdict === 'faint' || r.verdict === 'travels').length;
  const say = (/** @type {typeof out[number]} */ r) => (!r.px ? `${r.name} (no px of it change in the clip)`
    : r.across >= T ? `${r.name} (${r.px} px of it ever change, all of it edges that go under ${T} px)`
      : `${r.name} (${r.px} px of it ever change, none of the change ${T} px across)`);
  return { rows: out, faint: faint.length, judged, ok: !faint.length,
    measure: faint.length ? `FAINT MOVER ${faint.slice(0, 3).map(say).join(', ')}${faint.length > 3 ? ` and ${faint.length - 3} more` : ''}; a mover travels ${T} px or more`
      : [boxN ? `${boxN} mover(s) move ${T} px or more` : '', planN ? `${planN} mover(s) of the plan change in the clip (how far is not measured)` : ''].filter(Boolean).join('; ') };
}

/**
 * Follows the small one-colour marks of a character clip (a button, a buckle, a badge: a connected patch whose colour
 * shows nowhere else in the frame) and tells whether each keeps ONE silhouette. Feed every frame of the clip in
 * order with add(); result() reads the marks seen in MOTION.markSeen of the frames whose box keeps its size within
 * 1 px. A rigid mark moved in whole px keeps its shape; one drawn at a new sub-px centre every frame shows several
 * shapes while it stays in place.
 * @param {number} W @param {number} H the clip's frame size
 */
export function markTracker(W, H) {
  const N = W * H, maxArea = Math.max(MOTION.markMin, Math.round(N * MOTION.markShare));
  const seen = new Uint32Array(N), stack = new Int32Array(N), cells = new Int32Array(maxArea);
  /** @type {Map<number, { f: number, x: number, y: number, w: number, h: number, n: number, key: string }[]>} */ const marks = new Map();
  let frames = 0, stamp = 0;
  return {
    /** @param {{ width: number, height: number, data: Uint8Array }} img */
    add(img) {
      if (img.width !== W || img.height !== H) throw new Error('markTracker: frames differ in size');
      const d = img.data, f = frames++;
      /** @type {Map<number, number>} */ const count = new Map();
      for (let i = 0, p = 0; i < N; i++, p += 4) { const c = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2]; count.set(c, (count.get(c) || 0) + 1); }
      stamp++;
      for (let i = 0; i < N; i++) {
        if (seen[i] === stamp) continue;
        const c = (d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2], total = count.get(c) || 0;
        // only a colour that is small in the whole frame can be a lone mark: skip the fill of everything else
        if (total < 2 || total > maxArea) continue;
        let top = 0, n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1, edge = false;
        stack[top++] = i; seen[i] = stamp;
        while (top) {
          const k = stack[--top], x = k % W, y = (k - x) / W;
          if (n < maxArea) cells[n] = k;
          n++;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
          for (let q = 0; q < 4; q++) {
            const nx = x + (q === 0 ? 1 : q === 1 ? -1 : 0), ny = y + (q === 2 ? 1 : q === 3 ? -1 : 0);
            if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
            const m = ny * W + nx;
            if (seen[m] === stamp) continue;
            if (((d[m * 4] << 16) | (d[m * 4 + 1] << 8) | d[m * 4 + 2]) !== c) continue;
            seen[m] = stamp; stack[top++] = m;
          }
        }
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        if (n !== total || edge || Math.max(bw, bh) > MOTION.markAspect * Math.min(bw, bh)) continue;   // the colour shows elsewhere too, is cut by the frame, or is a line
        const bits = new Uint8Array(bw * bh);
        for (let k = 0; k < n; k++) bits[(Math.floor(cells[k] / W) - y0) * bw + (cells[k] % W) - x0] = 1;
        let list = marks.get(c);
        if (!list) marks.set(c, list = []);
        list.push({ f, x: x0, y: y0, w: bw, h: bh, n, key: `${bw}x${bh}:${bits.join('')}` });
      }
    },
    /**
     * @returns {{ frames: number, marks: { color: number, px: number, x: number, y: number, shapes: number, changes: number, inPlace: number, moved: number, rigid: boolean }[],
     *   loose: number, ok: boolean, measure: string }} marks: worst first; shapes: distinct silhouettes; changes: frame
     *   steps on which the silhouette changed; inPlace: those on which its box moved 1 px at most; moved: how far the
     *   box travels over the clip; loose: marks that do not keep one silhouette
     */
    result() {
      const out = [];
      for (const [color, list] of marks) {
        if (frames < 2 || list.length < MOTION.markSeen * frames) continue;
        let w0 = Infinity, w1 = 0, h0 = Infinity, h1 = 0, xa = Infinity, xb = -Infinity, ya = Infinity, yb = -Infinity, changes = 0, inPlace = 0;
        for (const m of list) { w0 = Math.min(w0, m.w); w1 = Math.max(w1, m.w); h0 = Math.min(h0, m.h); h1 = Math.max(h1, m.h); xa = Math.min(xa, m.x); xb = Math.max(xb, m.x); ya = Math.min(ya, m.y); yb = Math.max(yb, m.y); }
        if (w1 - w0 > 1 || h1 - h0 > 1) continue;                    // it grows, turns or is covered: not a rigid mark
        for (let j = 1; j < list.length; j++) {
          const a = list[j - 1], b = list[j];
          if (b.f !== a.f + 1 || a.key === b.key) continue;
          changes++;
          if (Math.abs(b.x - a.x) <= 1 && Math.abs(b.y - a.y) <= 1) inPlace++;
        }
        const shapes = new Set(list.map((m) => m.key)).size, mid = list[list.length >> 1];
        out.push({ color, px: mid.n, x: mid.x, y: mid.y, shapes, changes, inPlace, moved: Math.max(xb - xa, yb - ya),
          rigid: !(shapes >= MOTION.markShapes && inPlace >= MOTION.markChange * (frames - 1)) });
      }
      out.sort((a, b) => Number(a.rigid) - Number(b.rigid) || b.inPlace - a.inPlace);
      const loose = out.filter((m) => !m.rigid), w = loose[0];
      const hex = (/** @type {number} */ c) => `#${c.toString(16).padStart(6, '0')}`;
      return { frames, marks: out, loose: loose.length, ok: !loose.length,
        measure: w ? `the ${w.px} px mark of colour ${hex(w.color)} at ${w.x},${w.y} shows ${w.shapes} silhouettes and changes in place on ${w.inPlace} of ${frames - 1} frame steps${loose.length > 1 ? ` (${loose.length - 1} more mark(s) do the same)` : ''}`
          : `${out.length} small mark(s) keep their silhouette over ${frames} frames` };
    },
  };
}
