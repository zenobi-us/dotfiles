#!/usr/bin/env node
// @ts-check
// rigid — measure whether background light is rigid: pan the camera through the page contract and count background
// pixels that RE-FORM (change colour after registering the layer's own parallax shift). See --help.
//
// Rule being checked: behind the play plane every light / haze / sky / fog term is a function of the pixel's own
// layer position. A background layer may only translate at its own scroll rate when the camera moves; nothing there
// may be recomputed from the screen. Changed pixels are attributed (when the page allows) to:
//   scene  the albedo itself changed (animated content, something moved)        -> allowed, EXCEPT content that is
//          found again at ANOTHER shift than its layer's: the page is paused, so it did not move in time; it is drawn
//          at another parallax or in screen px (a plane kit drawn without the camera, a prop placed in play px on a
//          far layer). That is OFF ITS LAYER and fails (--max-off), however small. Small marks that shear line by line
//          between the layer's rate and the camera's (the rows of a perspective plane in rigid mode) are reported, not gated
//   bloom  the change disappears with the bloom pass off (halo of a play-plane emitter)  -> allowed
//   light  albedo identical, still changed = light re-formed with the camera   -> FORBIDDEN
//   air    the change disappears with the fx AIR off (fx.style({ air: true })). It COUNTS AS LIGHT by default (the strict
//          count of the rigid background light rule, light.md §5). --air-planes exempts one kind only: small marks placed at a
//          parallax (rows of a perspective plane, weather sheets: objects on a plane). Never a veil (soft or large
//          shapes: an additive haze sliding over the background is exactly what the rule forbids), never air that
//          stays put on screen. The verdict line says how much air there was and whether it was exempt

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseArgs, num, parseXY, runMain, UsageError } from './lib/cli.mjs';
import { openPx, withParams, parseExtra, pageParams, H, contractInfo, captureImage } from './lib/px.mjs';
import { DEFAULT_HOOK, BASE_NOTE } from './harness.mjs';
import { saveImage, createImage } from './lib/image.mjs';
import { startServer } from './serve.mjs';

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));

/** Fallback layer table when the page has no layers(): the default depth model's background bands. */
export const FALLBACK_LAYERS = [
  { name: 'bg1', z: 0.68, parallax: 0.75 }, { name: 'bg2', z: 0.80, parallax: 0.5 },
  { name: 'bg3', z: 0.92, parallax: 0.25 }, { name: 'sky', z: 1.0, parallax: 0.25 },
];

/** px of a background layer that must show, in both frames of a comparison, for the layer to be measured */
export const MIN_LAYER_PX = 200;

/** an air mark is "small" when it is at most this many px across in one direction (a streak, a dash, a mote) */
export const MARK_MAX = 4;
/**
 * MARK_MAX for a W x H frame: 4 px up to a shorter side of 360 (the smallest marks stay in whole px however small the
 * frame is), then growing with the frame (a streak's length is a length: it scales with the frame, core/scale.js).
 * @param {number} W @param {number} H
 */
export const markMax = (W, H) => Math.max(MARK_MAX, Math.round((MARK_MAX * Math.min(W, H)) / 360));
/**
 * The default camera moves for a W x H frame: a small one (8 px at a shorter side of 360: it catches what re-forms at
 * once) and a long one (64 px there: it tells a layer's own shift from every other rate), both scaled with the frame.
 * @param {number} W @param {number} H @param {'x' | 'y'} [axis] @returns {{ x: number, y: number }[]}
 */
export function defaultMoves(W, H, axis = 'x') {
  const k = Math.min(W, H) / 360, a = Math.max(8, Math.round(8 * k)), b = Math.max(a * 2, Math.round(64 * k));
  return [a, b].map((v) => (axis === 'y' ? { x: 0, y: v } : { x: v, y: 0 }));
}
/** share of a layer's air px in shapes wider AND taller than MARK_MAX at which the air is a veil, never exempt */
export const VEIL_SHARE = 0.25;

const HELP = `rigid — is the background light rigid? (pan the camera, count background pixels that re-form)

  node scripts/rigid.mjs <url> [options]
  node scripts/rigid.mjs --selftest            prove the check: a rigid fixture must PASS, a screen-anchored one FAIL

  <url>              page implementing the page contract (${DEFAULT_HOOK}.set({cam}), capture('final'|'depth'|'albedo'),
                     layers()); relative URLs resolve against ${BASE_NOTE}
  --cam <x,y>        base camera (default 0,0)
  --moves <list>     camera moves in internal px, ';'-separated "dx,dy" or plain numbers along --axis
                     (default: 8 and 64 px at a frame whose shorter side is 360, scaled with the frame: "8;64" at
                     640x360, "8;32" at 320x180, "12;96" at 960x540)
  --axis x|y         axis for plain-number moves (default x)
  --max-light <pct>  max % of a background layer's px whose LIGHT re-formed, per layer and move (default 0.30)
  --max-total <pct>  max % of a background layer's px that changed for any reason (default 7): bloom halos of
                     play-plane lamps sliding over a dark background count here (tune bloom down, light.md)
  --max-off <pct>    max % of a background layer's px that are content OFF ITS LAYER (default 0.1; at least 24 px
                     count): albedo that changed under the paused camera move and is found again at one other shift,
                     so it scrolls at another parallax or stays on its screen px. Gated on its own because it is
                     small: a kit drawn at the play plane's rate on a far layer is a few tenths of a %, far under
                     --max-total
  --nofx             check the background light alone: adds nofx=1, so the app drops every r.fx primitive and
                     app.fx is false (gate your own per-frame weather / air behind the play plane on it). Moving fx
                     (rain, drifting fog, sparks) are not background light; without --nofx they count as 'light'
  --noair            narrower: adds noair=1, so only fx drawn under fx.style({ air: true }) (weather, moving volumes)
                     is left out; glows, streaks and layer-anchored blinking stay in the check
  --air-planes       exempt SMALL air marks that are PLACED AT A PARALLAX: marks that slide with the camera line by
                     line at their plane's rate or faster (createPerspPlane rows with pNear > pFar, weather sheets) are
                     objects on a plane, not light. Off by default: every air mark counts as light (the strict check),
                     and rigid still shoots each camera with and without the air and says what it found and how much.
                     Never exempt, with or without the flag: a VEIL (soft or large shapes, over ${MARK_MAX} px both ways at 360: a
                     haze or glow that slides over the background) and air that stays on the same screen px (rain drawn
                     in screen px)
  --air              the strict check without the extra shots (no air attribution; every air mark is light)
  --eps <n>          per-channel difference (0-255) that counts as a change (default 2)
  --tol <z>          depth tolerance when assigning px to layers (default 0.045)
  --layers <spec>    override the layer table: "name:z:parallax,..." (default: ${DEFAULT_HOOK}.layers(), else a fallback)
  --still            also measure a still camera 15 ticks apart (needs step()): light changed must stay under
                     --max-still % (default 1); animated content and halos are reported, not gated
  --fixed            locked-camera work (still, film, loop with a camera that never moves): rigidity under camera
                     motion does not apply, so no camera moves; reports the --still check only and always exits 0
                     (what animates behind the play plane is listed, not gated)
  --out <dir|x.png>  write rigid.json and heat maps (frame dimmed; light RED, bloom BLUE, scene MAGENTA) into a folder,
                     or, given a .png name, next to it as <x>_move_8_0.png ... and <x>.json
  --timeout <s>      give up after this many seconds (exit 1; default 300)
  --params <q>       the app's URL params (--extra is the same; --env <json> a LightEnv patch)
  --hook <name>  page contract global (default ${DEFAULT_HOOK})
  --gpu <mode>       harness GPU mode        --json         print the result JSON

What passes: background px that only translate at their layer's scroll rate, plus small bloom halos (under
--max-total), plus, only with --air-planes, small air marks placed at a parallax; with --nofx, weather drawn per frame with r.fx (or gated on app.fx) is left out; with --noair, only fx
drawn as air is left out. What fails: any light / haze / fog / sky term behind the play plane computed from screen
position or the camera ('light' re-formed), r.fx drawn over the background in screen px without --nofx / --noair
(counts as 'light'), drawing behind the play plane placed in screen px or at another plane's rate instead of its own
layer px ('off layer', --max-off: a kit on a plane drawn without the camera, life.draw(batch, 0, r.camera)), and strong
bloom halos sliding over a dark background ('bloom', in --max-total).
Depth view contract: grey = 1 - z (byte), empty / sky = magenta-ish (r > 90, g < 10) or black.
Background = layers with parallax < 1. Shift searched at floor(cam*p) difference +/- 2 px per moved axis.
NO BACKGROUND: when no plane behind the play plane shows (the layer table lists none with a parallax under 1, or
none holds ${MIN_LAYER_PX} px of the view), there is no background to check. The verdict line then reads
"rigid: NO BACKGROUND - …": not a PASS and not a FAIL of the rule (JSON: pass null, background false, noBackground: the reason).
Exit codes: 0 PASS, or NO BACKGROUND (nothing to check) · 1 FAIL (or the camera could not be moved) · 2 bad arguments · 3 page errors.
`;

/**
 * Depth capture -> z per pixel (1 = empty / sky).
 * @param {{ width: number, height: number, data: Uint8Array }} img
 */
export function decodeDepth(img) {
  const n = img.width * img.height, z = new Float32Array(n), d = img.data;
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1];
    z[i] = (r > 90 && g < 10) ? 1 : 1 - r / 255;
  }
  return z;
}

/**
 * Assign each pixel to a layer index (or -1) by nearest nominal z within tol. Empty / sky px (z = 1) go to the
 * layer with z >= 0.96 if any, else to the farthest background layer.
 * @param {Float32Array} z @param {{ z: number, parallax: number }[]} layers @param {number} tol
 */
export function classify(z, layers, tol) {
  const out = new Int16Array(z.length).fill(-1);
  let far = -1, sky = -1;
  layers.forEach((L, i) => { if (L.parallax < 1 && (far < 0 || L.z > layers[far].z)) far = i; if (L.z >= 0.96 && (sky < 0 || L.z > layers[sky].z)) sky = i; });
  for (let i = 0; i < z.length; i++) {
    const zz = z[i];
    if (zz >= 0.999) { out[i] = sky >= 0 ? sky : far; continue; }
    let best = -1, bd = tol;
    for (let k = 0; k < layers.length; k++) { const d = Math.abs(layers[k].z - zz); if (d <= bd) { bd = d; best = k; } }
    out[i] = best;
  }
  return out;
}

/**
 * Registered difference of one layer between frame A (camera ca) and B (camera cb).
 * Pixel (x, y) of A maps to (x - sx, y - sy) in B. Returns the best shift and the changed / attributed pixels.
 * @param {object} f
 * @param {{ width: number, height: number, data: Uint8Array }} f.A
 * @param {{ width: number, height: number, data: Uint8Array }} f.B
 * @param {Int16Array} f.cA @param {Int16Array} f.cB layer index per px
 * @param {number} f.layer @param {number} f.ex expected shift x @param {number} f.ey expected shift y
 * @param {boolean} f.mx search x @param {boolean} f.my search y @param {number} f.eps
 */
export function registerLayer({ A, B, cA, cB, layer, ex, ey, mx, my, eps }) {
  const W = A.width, Hh = A.height, a = A.data, b = B.data;
  let best = null;
  for (let sy = ey - (my ? 2 : 0); sy <= ey + (my ? 2 : 0); sy++) {
    for (let sx = ex - (mx ? 2 : 0); sx <= ex + (mx ? 2 : 0); sx++) {
      let n = 0, ch = 0;
      for (let y = Math.max(0, sy); y < Math.min(Hh, Hh + sy); y++) {
        for (let x = Math.max(0, sx); x < Math.min(W, W + sx); x++) {
          const i = y * W + x; if (cA[i] !== layer) continue;
          const j = (y - sy) * W + (x - sx); if (cB[j] !== layer) continue;
          n++;
          const p = i * 4, q = j * 4;
          if (Math.abs(a[p] - b[q]) > eps || Math.abs(a[p + 1] - b[q + 1]) > eps || Math.abs(a[p + 2] - b[q + 2]) > eps) ch++;
        }
      }
      if (n && (!best || ch / n < best.ch / best.n || (ch / n === best.ch / best.n && Math.abs(sx - ex) + Math.abs(sy - ey) < Math.abs(best.sx - ex) + Math.abs(best.sy - ey)))) best = { sx, sy, n, ch };
    }
  }
  return best;
}

const differs = (/** @type {Uint8Array} */ a, /** @type {number} */ p, /** @type {Uint8Array} */ b, /** @type {number} */ q, /** @type {number} */ eps) =>
  Math.abs(a[p] - b[q]) > eps || Math.abs(a[p + 1] - b[q + 1]) > eps || Math.abs(a[p + 2] - b[q + 2]) > eps;

/**
 * Where the fx AIR over one background layer goes when the camera moves. `airA` / `airB` mark the px the air drew
 * on at each camera (the frame with the air differs from the frame without). Px (x, y) at camera A maps to
 * (x - sx, y - sy) at camera B, as registerLayer.
 *   anchored  share of the air px that are air on the SAME screen px at both cameras (screen-anchored air = 1)
 *   placed    share that is found again, line by line, at one shift per line between the layer's own shift and 1.5 x
 *             the camera move: marks placed at a parallax, each row of a perspective plane at its own rate
 *   blob      share of the air px that sit in a shape more than markMax(W, H) px wide AND tall (a soft blob, a haze sheet)
 * cls: 'plane' (small marks placed at a parallax: what --air-planes exempts) · 'veil' (placed, but soft or large
 * shapes: light sliding over the background, never exempt) · 'screen' (stays put on screen: counts as light) ·
 * 'other' (neither) · 'none' (under 20 air px) · 'unknown' (the layer's own shift is under markMax px: this move cannot tell).
 * @param {{ airA: Uint8Array, airB: Uint8Array, cA: Int16Array, layer: number, W: number, H: number, ex: number,
 *   ey: number, dcx: number, dcy: number }} f ex, ey: the layer's expected shift; dcx, dcy: the camera delta
 * @returns {{ cls: 'none' | 'plane' | 'veil' | 'screen' | 'other' | 'unknown', px: number, anchored: number, placed: number, blob: number }}
 */
export function airPlacement({ airA, airB, cA, layer, W, H, ex, ey, dcx, dcy }) {
  let px = 0, same = 0;
  for (let i = 0; i < W * H; i++) if (airA[i] && cA[i] === layer) { px++; if (airB[i]) same++; }
  if (px < minCount(20, W, H)) return { cls: 'none', px, anchored: 0, placed: 0, blob: 0 };
  // shapes: the run of air px through each air px, along x and along y (both long = a blob, not a mark)
  const runX = new Uint16Array(W * H), runY = new Uint16Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; ) {
    if (!airA[y * W + x]) { x++; continue; }
    let e = x; while (e < W && airA[y * W + e]) e++;
    for (let k = x; k < e; k++) runX[y * W + k] = e - x;
    x = e;
  }
  for (let x = 0; x < W; x++) for (let y = 0; y < H; ) {
    if (!airA[y * W + x]) { y++; continue; }
    let e = y; while (e < H && airA[e * W + x]) e++;
    for (let k = y; k < e; k++) runY[k * W + x] = e - y;
    y = e;
  }
  let big = 0;
  const MM = markMax(W, H);
  for (let i = 0; i < W * H; i++) if (airA[i] && cA[i] === layer && runX[i] > MM && runY[i] > MM) big++;
  const blob = big / px;
  const anchored = same / px, xMajor = Math.abs(dcx) >= Math.abs(dcy);
  const dMaj = xMajor ? dcx : dcy, dMin = xMajor ? dcy : dcx, eMaj = xMajor ? ex : ey;
  if (Math.abs(eMaj) < MM || !dMaj) return { cls: 'unknown', px, anchored, placed: 0, blob };   // a long mark overlaps itself after 2 px
  const sg = Math.sign(dMaj), s0 = Math.max(2, Math.abs(eMaj) - 2), s1 = Math.ceil(Math.abs(dMaj) * 1.5) + 2;
  const lines = xMajor ? H : W, len = xMajor ? W : H, at = new Int32Array(len);
  let hit = 0, valid = 0;
  for (let l = 0; l < lines; l++) {
    let n = 0;
    for (let k = 0; k < len; k++) { const i = xMajor ? l * W + k : k * W + l; if (airA[i] && cA[i] === layer) at[n++] = k; }
    if (!n) continue;
    let bo = -1, bv = 0;
    for (let s = s0; s <= s1; s++) {
      const m = Math.round((s * sg * dMin) / dMaj), l2 = l - m;       // the minor-axis shift that goes with it
      if (l2 < 0 || l2 >= lines) continue;
      let o = 0, v = 0;
      for (let j = 0; j < n; j++) {
        const k2 = at[j] - s * sg;
        if (k2 < 0 || k2 >= len) continue;
        v++;
        if (airB[xMajor ? l2 * W + k2 : k2 * W + l2]) o++;
      }
      if (o > bo || (o === bo && v > bv)) { bo = o; bv = v; }
    }
    if (bo >= 0) { hit += bo; valid += bv; }
  }
  const placed = valid ? hit / valid : 0;
  const cls = anchored >= 0.5 ? 'screen' : placed >= 0.6 && placed > anchored ? (blob >= VEIL_SHARE ? 'veil' : 'plane') : 'other';
  return { cls, px, anchored, placed, blob };
}

/** px of off-layer content under which nothing is said (noise, a 1 px rounding step) */
export const OFF_MIN_PX = 24;
/**
 * A px-count floor written for a 640 x 360 frame, for a W x H frame: the same SHARE of the frame (a count scales with
 * area), never under a quarter of it (a handful of px is noise at any size).
 * @param {number} n @param {number} W @param {number} H
 */
export const minCount = (n, W, H) => Math.max(Math.ceil(n / 4), Math.round((n * W * H) / (640 * 360)));
/** share of the changed albedo px that one other shift must explain for the content to be an object off its layer */
export const OFF_SHARE = 0.6;

/**
 * Is the albedo that changed on one background layer CONTENT OFF ITS LAYER? The page is paused during the camera
 * moves, so nothing moves in time: albedo px that differ after the layer's own shift is taken out were drawn at
 * another rate. `changed` marks them (camera-A px). They come in pairs: where the object was (now background) and
 * where it is (was background). A px x counts for a shift s when the object at x in A is found at x - s in B AND that
 * place is itself changed: one shift that pairs most of them is a body at another parallax (s / camera move), s = 0
 * a body that stays on its screen px.
 *   cls 'object'  a body at one other parallax: off its layer (gated by --max-off)
 *       'screen'  it stays on the same screen px: drawn in screen px (gated)
 *       'rows'    small marks (at most MARK_MAX px one way) that shear line by line, each line at its own rate: the
 *                 rows of a perspective plane in rigid mode (reported, not gated)
 *       'other'   changed, found nowhere else (re-drawn content; not gated here: --max-total)
 *       'none'    under OFF_MIN_PX px · 'unknown' the camera moved under markMax px: this move cannot tell
 * @param {{ A: { data: Uint8Array }, B: { data: Uint8Array }, changed: Uint8Array, W: number, H: number, sx: number, sy: number,
 *   dcx: number, dcy: number, eps: number }} f A, B: the albedo views at both cameras; sx, sy: the layer's registered
 *   shift (px (x, y) of A is (x - sx, y - sy) of B); dcx, dcy: the camera delta
 * @returns {{ cls: 'none' | 'object' | 'screen' | 'rows' | 'other' | 'unknown', px: number, shift: number, parallax: number, explained: number, placed: number, blob: number }}
 *   shift: the other shift along the longer camera axis, px; parallax: shift / camera move; explained: share of the
 *   changed px that shift pairs up; placed: the same with the best shift per line; blob: share in shapes over
 *   MARK_MAX px both ways
 */
export function offLayer({ A, B, changed, W, H, sx, sy, dcx, dcy, eps }) {
  let px = 0;
  for (let i = 0; i < W * H; i++) if (changed[i]) px++;
  const none = { shift: 0, parallax: 0, explained: 0, placed: 0, blob: 0 };
  if (px < minCount(OFF_MIN_PX, W, H)) return { cls: 'none', px, ...none };
  const xMajor = Math.abs(dcx) >= Math.abs(dcy), dMaj = xMajor ? dcx : dcy, dMin = xMajor ? dcy : dcx, sMaj = xMajor ? sx : sy;
  const MM = markMax(W, H);
  if (Math.abs(dMaj) < MM) return { cls: 'unknown', px, ...none };
  const sg = Math.sign(dMaj), K = Math.ceil(Math.abs(dMaj) * 1.5) + 2, a = A.data, b = B.data;
  const lines = xMajor ? H : W, pairs = new Uint32Array(K + 1), lineBest = new Uint32Array(lines), linePairs = new Uint32Array(K + 1);
  // shapes: the run of changed px through each changed px, both ways
  let big = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!changed[y * W + x]) continue;
    let rx = 1, ry = 1;
    for (let k = x - 1; k >= 0 && changed[y * W + k] && rx <= MM; k--) rx++;
    for (let k = x + 1; k < W && changed[y * W + k] && rx <= MM; k++) rx++;
    for (let k = y - 1; k >= 0 && changed[k * W + x] && ry <= MM; k--) ry++;
    for (let k = y + 1; k < H && changed[k * W + x] && ry <= MM; k++) ry++;
    if (rx > MM && ry > MM) big++;
  }
  let placedPairs = 0;
  for (let l = 0; l < lines; l++) {
    linePairs.fill(0);
    let any = false;
    for (let m = 0; m < (xMajor ? W : H); m++) {
      const x = xMajor ? m : l, y = xMajor ? l : m, i = y * W + x;
      if (!changed[i]) continue;
      any = true;
      for (let k = 0; k <= K; k++) {
        const s = k * sg;
        if (Math.abs(s - sMaj) < 2) continue;                                     // the layer's own shift (and a 1 px step of it)
        const t = Math.round((s * dMin) / dMaj);                                  // the minor-axis shift that goes with it
        const bx = xMajor ? x - s : x - t, by = xMajor ? y - t : y - s;           // where the object is in B
        if (bx < 0 || bx >= W || by < 0 || by >= H) continue;
        const ax = bx + sx, ay = by + sy;                                         // that place, in camera-A px: changed too?
        if (ax < 0 || ax >= W || ay < 0 || ay >= H || !changed[ay * W + ax]) continue;
        if (!differs(a, i * 4, b, (by * W + bx) * 4, eps)) { pairs[k]++; linePairs[k]++; }
      }
    }
    if (!any) continue;
    let bv = 0;
    for (let k = 0; k <= K; k++) if (linePairs[k] > bv) bv = linePairs[k];
    lineBest[l] = bv; placedPairs += bv;
  }
  let bk = 0;
  for (let k = 1; k <= K; k++) if (pairs[k] > pairs[bk]) bk = k;
  const explained = Math.min(1, (2 * pairs[bk]) / px), placed = Math.min(1, (2 * placedPairs) / px), blob = big / px, shift = bk * sg;
  /** @type {'object' | 'screen' | 'rows' | 'other'} */
  const cls = explained >= OFF_SHARE ? (bk === 0 ? 'screen' : 'object') : placed >= OFF_SHARE ? (blob < VEIL_SHARE ? 'rows' : 'object') : 'other';
  return { cls, px, shift, parallax: +(shift / dMaj).toFixed(2), explained: +explained.toFixed(3), placed: +placed.toFixed(3), blob: +blob.toFixed(3) };
}

/**
 * Capture the frames needed at one camera.
 * @param {import('./harness.mjs').Page} page @param {string} hook @param {{x:number,y:number}} cam @param {boolean} bloomCheck
 */
async function framesAt(page, hook, cam, bloomCheck, airCheck = false) {
  const r = await page.eval(`${H(hook)}.set({ cam: ${JSON.stringify(cam)} })`);
  const applied = r && r.cam && Number.isFinite(r.cam.x) ? { x: r.cam.x, y: r.cam.y } : cam;
  const final = await captureImage(page, 'final');
  const depth = await captureImage(page, 'depth');
  const albedo = await captureImage(page, 'albedo').catch(() => null);
  let nobloom = null;
  if (bloomCheck) {
    await page.eval(`${H(hook)}.renderer.setPassEnabled('bloom', false)`);
    nobloom = await captureImage(page, 'final');
    await page.eval(`${H(hook)}.renderer.setPassEnabled('bloom', true)`);
  }
  let noair = null;
  if (airCheck) {
    // the same frame with the fx air dropped (set({}) re-renders a paused page, so the fx list is rebuilt)
    await page.eval(`(${H(hook)}.renderer.fx.skipAir = true, ${H(hook)}.set({}), 1)`);
    noair = await captureImage(page, 'final');
    await page.eval(`(${H(hook)}.renderer.fx.skipAir = false, ${H(hook)}.set({}), 1)`);
  }
  return { cam: applied, final, depth, albedo, nobloom, noair };
}

/**
 * What a run says when no plane behind the play plane shows: there is nothing the rule could hold or break.
 * @param {string} layerSrc where the layer table came from @param {{ layer: string, px: number }[]} seen px of the
 *   base frame on each background layer (none: the table lists no background layer)
 */
export function noBackgroundText(layerSrc, seen) {
  const what = seen.length ? `no plane behind the play plane shows in this view (px on each background layer of ${layerSrc}: ${seen.map((b) => `${b.layer} ${b.px}`).join(', ')}; ${MIN_LAYER_PX} are needed to measure one)`
    : `the layer table (${layerSrc}) lists no plane behind the play plane (none with a parallax under 1)`;
  return `${what}: there is no background to check. This is not a PASS and not a FAIL of the rule. If the scene has a background elsewhere, run this at a camera that shows it (--cam x,y)`;
}

/**
 * Measure one page. Returns the result object (no printing). `pass` is true or false when a background layer was
 * measured, and null when no plane behind the play plane shows (`background` false, `noBackground` the reason):
 * the rule then has nothing to hold or break.
 * @param {import('./harness.mjs').Page} page
 * @param {{ hook: string, cam: {x:number,y:number}, moves?: {x:number,y:number}[] | null, axis?: string, maxLight: number, maxTotal: number,
 *           eps: number, tol: number, layers?: {name:string,z:number,parallax:number}[] | null, still?: boolean, maxStill: number,
 *           out?: string | null, air?: boolean, airPlanes?: boolean, maxOff?: number }} o  air: true = count every air mark as light (--air);
 *   maxOff: max % of a layer that may be content off its layer (default 0.1)
 */
export async function measureRigid(page, o) {
  const hook = o.hook, info = await contractInfo(page, hook);
  if (!info.set || !info.capture) throw new Error(`${hook}.set() and ${hook}.capture() are required`);
  await page.eval(`${H(hook)}.pause && ${H(hook)}.pause(true)`);
  let layers = o.layers || null, layerSrc = '--layers';
  if (!layers && info.layers) { layers = await page.eval(`${H(hook)}.layers()`); layerSrc = `${hook}.layers()`; }
  if (!layers || !layers.length) { layers = FALLBACK_LAYERS; layerSrc = 'fallback table'; }
  // parallax may be a number or [x, y] (the engine's BakedLayer form): x drives `parallax`, y `parallaxY`
  layers = layers.map((/** @type {any} */ L) => {
    const p = Array.isArray(L.parallax) ? L.parallax : [L.parallax, L.parallax];
    return { ...L, parallax: +p[0], parallaxY: +(p[1] ?? p[0]) };
  });
  const bg = layers.map((L, i) => ({ ...L, i })).filter((L) => L.parallax < 1);
  const bloomCheck = info.setPassEnabled;
  // the fx air: shot with and without it unless --air (strict, no attribution), ?noair / ?nofx (nothing to tell apart) or a page without r.fx
  const fxAir = o.air ? null : await page.eval(`(() => { const h = ${H(hook)}, r = h && h.renderer; return r && r.fx && typeof r.fx.skipAir === 'boolean' && !r.fx.skipAir && typeof h.set === 'function' && !/[?&]nofx=1/.test(location.search) })()`).catch(() => false);
  const airCheck = !!fxAir;
  const res = { layers, layerSrc, attribution: { albedo: true, bloom: bloomCheck, air: airCheck }, moves: /** @type {any[]} */ ([]), still: /** @type {any} */ (null), pass: /** @type {boolean | null} */ (true), background: true, noBackground: '', worst: /** @type {any} */ (null),
    worstChanged: /** @type {any} */ (null), worstOff: /** @type {any} */ (null), air: /** @type {Record<string, any>} */ ({}), airPlanes: !!o.airPlanes, notes: /** @type {string[]} */ ([]) };
  const fA = await framesAt(page, hook, o.cam, bloomCheck, airCheck);
  if (!fA.albedo) { res.attribution.albedo = false; res.notes.push('no albedo view: changed px cannot be split into scene vs light (all count as light)'); }
  const W = fA.final.width, Hh = fA.final.height;
  // no --moves: the default pair, sized for this frame (known only now)
  if (!o.moves) o.moves = defaultMoves(W, Hh, o.axis === 'y' ? 'y' : 'x');
  const cA = classify(decodeDepth(fA.depth), layers, o.tol);
  const airMask = (/** @type {any} */ f) => {
    const m = new Uint8Array(W * Hh);
    if (f.noair) for (let i = 0, p = 0; i < W * Hh; i++, p += 4) if (differs(f.final.data, p, f.noair.data, p, o.eps)) m[i] = 1;
    return m;
  };
  const airA = airCheck ? airMask(fA) : null;
  /** per background layer: how its air is placed (from the move that shifts the layer most) @type {Record<number, any>} */
  const airOf = {};

  const compare = (/** @type {any} */ fB, /** @type {string} */ label, /** @type {boolean} */ moved) => {
    const cB = classify(decodeDepth(fB.depth), layers, o.tol);
    const dcx = fB.cam.x - fA.cam.x, dcy = fB.cam.y - fA.cam.y;
    const heat = createImage(W, Hh, [0, 0, 0, 255]);
    for (let i = 0; i < W * Hh * 4; i += 4) { const l = (fA.final.data[i] * 2 + fA.final.data[i + 1] * 5 + fA.final.data[i + 2]) >> 4; heat.data[i] = heat.data[i + 1] = heat.data[i + 2] = l; }
    const rows = [];
    for (const L of bg) {
      const ex = Math.floor(fB.cam.x * L.parallax) - Math.floor(fA.cam.x * L.parallax);
      const ey = Math.floor(fB.cam.y * L.parallaxY) - Math.floor(fA.cam.y * L.parallaxY);
      // register on the albedo view when there is one (lighting cannot pull the shift), else on the final frame
      const regA = fA.albedo && fB.albedo ? fA.albedo : fA.final, regB = fA.albedo && fB.albedo ? fB.albedo : fB.final;
      const reg = registerLayer({ A: regA, B: regB, cA, cB, layer: L.i, ex, ey, mx: moved && dcx !== 0, my: moved && dcy !== 0, eps: o.eps });
      if (!reg || reg.n < MIN_LAYER_PX) { rows.push({ layer: L.name, n: reg ? reg.n : 0, skipped: true }); continue; }
      const best = { sx: reg.sx, sy: reg.sy, n: 0, ch: 0 };
      let light = 0, bloom = 0, scene = 0, air = 0;
      const sceneMask = moved && fA.albedo && fB.albedo ? new Uint8Array(W * Hh) : null;
      const exempt = !!o.airPlanes && airOf[L.i]?.cls === 'plane';             // opt-in, small placed marks only
      const { sx, sy } = best, a = fA.final.data, b = fB.final.data;
      for (let y = Math.max(0, sy); y < Math.min(Hh, Hh + sy); y++) {
        for (let x = Math.max(0, sx); x < Math.min(W, W + sx); x++) {
          const i = y * W + x; if (cA[i] !== L.i) continue;
          const j = (y - sy) * W + (x - sx); if (cB[j] !== L.i) continue;
          const p = i * 4, q = j * 4;
          best.n++;
          if (!differs(a, p, b, q, o.eps)) continue;
          best.ch++;
          let kind = 'light';
          if (fA.albedo && fB.albedo && differs(fA.albedo.data, p, fB.albedo.data, q, o.eps)) kind = 'scene';
          else if (fA.nobloom && fB.nobloom && !differs(fA.nobloom.data, p, fB.nobloom.data, q, o.eps)) kind = 'bloom';
          else if (fA.noair && fB.noair && !differs(fA.noair.data, p, fB.noair.data, q, o.eps)) kind = 'air';
          if (kind === 'air') { air++; heat.data.set(exempt ? [60, 220, 120] : [255, 40, 40], p); }
          else if (kind === 'light') { light++; heat.data.set([255, 40, 40], p); }
          else if (kind === 'bloom') { bloom++; heat.data.set([60, 120, 255], p); }
          else { scene++; heat.data.set([255, 0, 255], p); if (sceneMask) sceneMask[i] = 1; }
        }
      }
      // albedo that changed under a paused camera move: is it content at another parallax (off its layer)?
      const off = sceneMask && scene ? offLayer({ A: fA.albedo, B: fB.albedo, changed: sceneMask, W, H: Hh, sx, sy, dcx, dcy, eps: o.eps }) : null;
      const offBad = !!off && (off.cls === 'object' || off.cls === 'screen');
      if (offBad) for (let i = 0, p = 0; i < W * Hh; i++, p += 4) if (/** @type {Uint8Array} */ (sceneMask)[i]) heat.data.set([255, 150, 0], p);
      const pc = (/** @type {number} */ v) => +(100 * v / best.n).toFixed(3);
      // air counts as light; only with --air-planes are small marks placed at a parallax exempt
      const row = { layer: L.name, z: L.z, parallax: L.parallax, n: best.n, shift: [sx, sy], expected: [ex, ey], changedPct: pc(best.ch), lightPct: pc(light + (exempt ? 0 : air)), bloomPct: pc(bloom), scenePct: pc(scene),
        airPct: pc(air), exemptPct: exempt ? pc(air) : 0, offPct: offBad ? pc(scene) : 0, off: off && off.cls !== 'none' ? off : null };
      // gates: light re-formed (forbidden) per layer; for camera moves also the total change (halos, re-drawn content)
      // and content off its layer (a body at another parallax or on its screen px), however little of it
      row.pass = moved ? row.lightPct <= o.maxLight && row.changedPct - row.exemptPct <= o.maxTotal && row.offPct <= (o.maxOff ?? 0.1) : row.lightPct <= o.maxStill;
      rows.push(row);
    }
    return { label, cam: fB.cam, delta: [dcx, dcy], rows, heat };
  };

  /** @type {any[]} */ const shots = [];
  for (const m of o.moves) {
    shots.push(await framesAt(page, hook, { x: o.cam.x + m.x, y: o.cam.y + m.y }, bloomCheck, airCheck));
    await page.eval(`${H(hook)}.set({ cam: ${JSON.stringify(o.cam)} })`);
  }
  if (airA) {
    for (let k = 0; k < shots.length; k++) {
      const fB = shots[k], airB = airMask(fB), dcx = fB.cam.x - fA.cam.x, dcy = fB.cam.y - fA.cam.y;
      for (const L of bg) {
        const ex = Math.floor(fB.cam.x * L.parallax) - Math.floor(fA.cam.x * L.parallax), ey = Math.floor(fB.cam.y * L.parallaxY) - Math.floor(fA.cam.y * L.parallaxY);
        const a = airPlacement({ airA, airB, cA, layer: L.i, W, H: Hh, ex, ey, dcx, dcy });
        const was = airOf[L.i], rank = (/** @type {string} */ c) => (c === 'none' ? 0 : c === 'unknown' ? 1 : 2), shift = Math.abs(ex) + Math.abs(ey);
        // the move that shifts this layer most decides (a small move cannot tell: a long mark overlaps itself)
        if (!was || rank(a.cls) > rank(was.cls) || (rank(a.cls) === rank(was.cls) && shift > was.shift)) airOf[L.i] = { ...a, move: `move ${o.moves[k].x},${o.moves[k].y}`, shift };
      }
    }
    for (const L of bg) {
      const a = airOf[L.i];
      if (!a || a.cls === 'none') continue;
      res.air[L.name] = { cls: a.cls, px: a.px, anchored: +a.anchored.toFixed(3), placed: +a.placed.toFixed(3), blob: +a.blob.toFixed(3), move: a.move, pct: 0, exempt: !!o.airPlanes && a.cls === 'plane' };
      const pcs = `${Math.round(100 * a.placed)} % of it is found again at a parallax shift, ${Math.round(100 * a.anchored)} % stays on the same screen px`;
      if (a.cls === 'plane') res.notes.push(o.airPlanes
        ? `air on ${L.name}: small marks placed at a parallax (${pcs}; ${a.move}), the rows of a perspective plane or a weather sheet: EXEMPT (--air-planes) as moving objects, not background light. --noair drops them before the check.`
        : `air on ${L.name}: small marks placed at a parallax (${pcs}; ${a.move}), the rows of a perspective plane or a weather sheet: counted as light (the strict default). If they are objects on a plane, --air-planes exempts them; --noair drops them before the check.`);
      else if (a.cls === 'veil') res.notes.push(`air on ${L.name}: a VEIL placed at a parallax (${pcs}; ${Math.round(100 * a.blob)} % of it in shapes over ${markMax(W, Hh)} px both ways; ${a.move}): soft or large air that slides over the background when the camera moves is light, never exempt. Bake it into the layer, or anchor it in the layer's own px.`);
      else if (a.cls === 'screen') res.notes.push(`air on ${L.name}: it stays put on screen when the camera moves (${pcs}; ${a.move}): screen-anchored, counted as light. Place it at a parallax (createPerspPlane rows, weather sheets) or check the background alone with --noair.`);
      else if (a.cls === 'other') res.notes.push(`air on ${L.name}: neither placed at a parallax nor screen-anchored (${pcs}; ${a.move}): counted as light (--noair checks the background alone).`);
      else res.notes.push(`air on ${L.name}: the moves shift this layer under ${markMax(W, Hh)} px, too little to tell placed air from screen-anchored air: counted as light (add a longer move: --moves "${o.moves.map((m) => Math.max(Math.abs(m.x), Math.abs(m.y)) * 4).join(';')}").`);
    }
  }
  for (let k = 0; k < o.moves.length; k++) {
    const m = o.moves[k], fB = shots[k];
    const r = compare(fB, `move ${m.x},${m.y}`, true);
    if (r.delta[0] === 0 && r.delta[1] === 0) { res.notes.push(`move ${m.x},${m.y}: the camera did not move (clamped at a scene edge?) - pick another --cam`); r.noMove = true; }
    res.moves.push(r);
  }
  if (o.still) {
    if (!info.step) res.notes.push('--still needs step(): skipped');
    else {
      await page.eval(`${H(hook)}.set({ cam: ${JSON.stringify(o.cam)} })`);
      await page.eval(`${H(hook)}.step(15)`);
      const fB = await framesAt(page, hook, o.cam, bloomCheck, airCheck);
      res.still = compare(fB, 'still 15 ticks', false);
    }
  }
  const all = [...res.moves, ...(res.still ? [res.still] : [])];
  let measured = 0;
  for (const m of all) for (const r of m.rows) {
    if (r.skipped || m.noMove) continue;
    measured++;
    if (!r.pass) res.pass = false;
    if (!res.worst || r.lightPct > res.worst.lightPct) res.worst = { ...r, move: m.label };
    // the worst CHANGED value is its own row (a bloom halo on another layer or move than the worst light)
    if (m !== res.still && (!res.worstChanged || r.changedPct - r.exemptPct > res.worstChanged.changedPct - res.worstChanged.exemptPct)) res.worstChanged = { ...r, move: m.label };
    if (res.air[r.layer] && r.airPct > res.air[r.layer].pct) res.air[r.layer].pct = r.airPct;
    if (r.offPct > 0 && (!res.worstOff || r.offPct > res.worstOff.offPct)) res.worstOff = { ...r, move: m.label };
  }
  /** layers already noted for off-layer content @type {Set<string>} */ const said = new Set();
  for (const m of res.moves) for (const r of m.rows) {
    if (r.skipped || m.noMove || !r.off || said.has(`${r.layer}:${r.off.cls}`)) continue;
    const f = r.off, how = `${f.px} px of its albedo changed under the paused move (${m.label})`;
    if (f.cls === 'object') { said.add(`${r.layer}:object`); res.notes.push(`OFF ITS LAYER on ${r.layer}: ${how} and ${Math.round(100 * Math.max(f.explained, f.placed))} % of them are one body found again ${f.shift} px away: it scrolls at parallax ${f.parallax}, the layer at ${r.parallax}. A kit on a plane is drawn in that plane's own layer px: give it its plane and hand the camera to the manager (life.draw(batch, 0, r.camera)); a prop painted for another layer belongs in that layer's bake.`); }
    else if (f.cls === 'screen') { said.add(`${r.layer}:screen`); res.notes.push(`OFF ITS LAYER on ${r.layer}: ${how} and ${Math.round(100 * f.explained)} % of them stay on the same screen px: content drawn in screen px behind the play plane. Place it in the layer's own px (layer x = screen x + floor(cam x parallax)).`); }
    else if (f.cls === 'rows') { said.add(`${r.layer}:rows`); res.notes.push(`marks on ${r.layer}: ${how}; small marks that shear line by line (${Math.round(100 * f.placed)} % found again at a shift of their own line): the rows of a perspective plane in rigid mode (pNear > pFar). Reported, not gated; they count in --max-total.`); }
  }
  if (!measured) {
    // nothing behind the play plane to measure is not a failure of the rule: there is no background here. A
    // background that shows while the camera never moved is a run that could not check it.
    const seen = bg.map((L) => { let n = 0; for (let i = 0; i < cA.length; i++) if (cA[i] === L.i) n++; return { layer: L.name, px: n }; });
    const rowsAll = all.flatMap((m) => m.rows);
    if (!bg.length || (rowsAll.length ? rowsAll.every((/** @type {any} */ r) => r.skipped) : seen.every((b) => b.px < MIN_LAYER_PX))) {
      res.pass = null; res.background = false; res.noBackground = noBackgroundText(layerSrc, seen);
    } else {
      res.pass = false;
      res.notes.push(o.moves.length ? 'nothing measured: the camera never moved (clamped at a scene edge? pick another --cam; --fixed for a camera that never moves)'
        : 'nothing measured: no camera move was asked for and the still-camera check did not run');
    }
  }
  if (o.out) {
    const { dir, prefix } = outPlace(o.out);
    fs.mkdirSync(dir, { recursive: true });
    for (const m of all) { m.heatFile = path.join(dir, `${prefix}_${m.label.replace(/[^\w-]+/g, '_')}.png`); saveImage(m.heatFile, m.heat); }
  }
  for (const m of all) delete m.heat;
  res.size = [W, Hh];
  return res;
}

/**
 * --out: a folder (files rigid_*.png + rigid.json inside) or a .png name used as a prefix (<x>_*.png + <x>.json).
 * @param {string} out
 */
export function outPlace(out) {
  if (/\.png$/i.test(out)) return { dir: path.dirname(out), prefix: path.basename(out).replace(/\.png$/i, ''), json: out.replace(/\.png$/i, '.json') };
  return { dir: out, prefix: 'rigid', json: path.join(out, 'rigid.json') };
}

/** @param {any} res @param {string} name */
function printResult(res, name) {
  console.log(`${name}  layers from ${res.layerSrc}; attribution: albedo ${res.attribution.albedo ? 'yes' : 'no'}, bloom ${res.attribution.bloom ? 'yes' : 'no'}; frame ${res.size[0]}x${res.size[1]}`);
  for (const m of [...res.moves, ...(res.still ? [res.still] : [])]) {
    console.log(`  ${m.label.padEnd(16)} camera delta ${m.delta.join(',')}${m.noMove ? '  (NO MOVE)' : ''}`);
    for (const r of m.rows) {
      if (r.skipped) { console.log(`    ${r.layer.padEnd(10)} n/a (${r.n} px)`); continue; }
      console.log(`    ${r.layer.padEnd(10)} ${r.pass ? 'PASS' : 'FAIL'}  light ${r.lightPct.toFixed(2).padStart(6)}%  changed ${r.changedPct.toFixed(2).padStart(6)}%  (bloom ${r.bloomPct.toFixed(2)}%, scene ${r.scenePct.toFixed(2)}%${r.airPct ? `, air ${r.airPct.toFixed(2)}%${r.exemptPct ? ' exempt' : ' as light'}` : ''}${r.offPct ? `, OFF LAYER ${r.offPct.toFixed(2)}% at parallax ${r.off.parallax}` : ''})  shift ${r.shift.join(',')} exp ${r.expected.join(',')}  n=${r.n}`);
    }
    if (m.heatFile) console.log(`    heat map: ${m.heatFile}`);
  }
  for (const n of res.notes) console.log(`  note: ${n}`);
}

/**
 * The one-line verdict: the worst LIGHT row and the worst CHANGED row (often another layer or move: a bloom halo
 * sliding over a far plane), each with its limit, and the air placed at a parallax with its share of the layer,
 * exempt (--air-planes) or counted as light (the default): the exempt % is printed either way. A run that found no
 * plane behind the play plane (res.pass null) says NO BACKGROUND and why: neither verdict applies.
 * @param {any} res @param {{ maxLight: number, maxTotal: number, maxOff?: number }} o
 */
export function summaryLine(res, o) {
  const w = res.worst, c = res.worstChanged;
  const ex = Object.entries(res.air || {}).filter(([, a]) => /** @type {any} */ (a).cls === 'plane').map(([n, a]) => `${n} ${+(/** @type {any} */ (a).pct || 0).toFixed(2)}%`);
  const cv = c ? +(c.changedPct - (c.exemptPct || 0)).toFixed(3) : 0;
  if (res.pass === null) return `rigid: NO BACKGROUND - ${res.noBackground}${res.pageErrors ? `  [${res.pageErrors} page error(s)]` : ''}`;
  return `rigid: ${res.pass ? 'PASS' : 'FAIL'}${w ? ` worst light ${w.lightPct}% on ${w.layer} (${w.move}), max ${o.maxLight}%` : ''}`
    + `${c ? `; worst changed ${cv}% on ${c.layer} (${c.move}), max ${o.maxTotal}%` : ''}`
    + `${res.worstOff ? `; content OFF ITS LAYER ${res.worstOff.offPct}% on ${res.worstOff.layer} (${res.worstOff.move}; it moves at parallax ${res.worstOff.off.parallax}, the layer at ${res.worstOff.parallax}), max ${o.maxOff ?? 0.1}%` : ''}`
    + `${ex.length ? `; air marks placed at a parallax: ${ex.join(', ')} ${res.airPlanes ? 'EXEMPT (--air-planes)' : 'counted as light (--air-planes exempts small marks on a plane)'}` : ''}`
    + `${res.pageErrors ? `  [${res.pageErrors} page error(s)]` : ''}`;
}

/**
 * The exit code of a measured page: 3 with page errors, 1 when a background layer FAILS or a background that shows
 * could not be measured, else 0 (PASS, and NO BACKGROUND: nothing to check is no failure).
 * @param {{ pass: boolean | null, pageErrors?: number }} res
 */
export const exitCode = (res) => (res.pageErrors ? 3 : res.pass === false ? 1 : 0);

/** @param {any} opt */
function optionsFrom(opt) {
  const axis = opt.axis || 'x';
  if (axis !== 'x' && axis !== 'y') throw new UsageError('--axis must be x or y');
  const moves = opt.moves === undefined || opt.moves === '' ? null : String(opt.moves).split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    if (s.includes(',')) return parseXY(s, 'moves');
    const v = Number(s); if (!Number.isFinite(v)) throw new UsageError(`bad move "${s}"`);
    return axis === 'x' ? { x: v, y: 0 } : { x: 0, y: v };
  });
  let layers = null;
  if (opt.layers) {
    layers = String(opt.layers).split(',').map((s) => {
      const [name, z, p] = s.split(':');
      if (!name || !Number.isFinite(+z) || !Number.isFinite(+p)) throw new UsageError(`bad --layers entry "${s}" (name:z:parallax)`);
      return { name, z: +z, parallax: +p };
    });
  }
  return {
    hook: opt.hook || DEFAULT_HOOK, cam: opt.cam ? parseXY(opt.cam) : { x: 0, y: 0 }, moves: /** @type {{ x: number, y: number }[] | null} */ (moves), axis,
    maxLight: num(opt['max-light'], 'max-light', 0.3), maxTotal: num(opt['max-total'], 'max-total', 7), maxOff: num(opt['max-off'], 'max-off', 0.1),
    maxStill: num(opt['max-still'], 'max-still', 1), eps: num(opt.eps, 'eps', 2), tol: num(opt.tol, 'tol', 0.045),
    layers, still: !!opt.still || !!opt.fixed, out: opt.out || null, air: !!opt.air, airPlanes: !!opt['air-planes'] && !opt.air,
  };
}

/**
 * Open a URL and measure it.
 * @param {string} url @param {ReturnType<typeof optionsFrom>} o @param {any} opt
 */
async function runOne(url, o, opt) {
  const full = withParams(url, { paused: 1, nohud: 1, mute: 1, nofx: opt.nofx ? 1 : undefined, noair: opt.noair ? 1 : undefined, ...pageParams(opt) });
  const page = await openPx(full, { hook: o.hook, gpu: opt.gpu });
  try {
    const res = await measureRigid(page, o);
    res.url = full;
    res.pageErrors = page.errors.length;
    return res;
  } finally {
    await page.close();
  }
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { bools: ['selftest', 'still', 'json', 'fixed', 'nofx', 'noair', 'air', 'air-planes'],
    known: ['cam', 'moves', 'axis', 'max-light', 'max-total', 'max-off', 'eps', 'tol', 'layers', 'max-still', 'out', 'extra', 'params', 'env', 'hook', 'gpu', 'timeout'] });
  if (opt.help) { console.log(HELP); return 0; }
  const o = optionsFrom(opt);
  const limit = num(opt.timeout, 'timeout', 300);
  setTimeout(() => { console.error(`rigid: TIMEOUT after ${limit} s`); process.exit(1); }, limit * 1000).unref();
  if (opt.fixed) o.moves = [];
  if (opt.selftest) {
    const srv = await startServer({ port: 0, root: path.join(SCRIPTS_DIR, 'selftest'), log: () => {} });
    try {
      const base = `http://127.0.0.1:${srv.port}/fixture.html`;
      const good = await runOne(base, { ...o, out: o.out ? path.join(o.out, 'good') : null }, opt);
      printResult(good, `rigid self-test: rigid fixture -> ${good.pass ? 'PASS' : 'FAIL'}`);
      const bad = await runOne(`${base}?bad=1`, { ...o, out: o.out ? path.join(o.out, 'bad') : null }, opt);
      printResult(bad, `rigid self-test: screen-anchored fixture -> ${bad.pass ? 'PASS' : 'FAIL'}`);
      const ok = good.pass && !bad.pass && (bad.worst?.lightPct ?? 0) > o.maxLight;
      if (opt.json) console.log(JSON.stringify({ good, bad }, null, 2));
      console.log(`rigid: SELFTEST ${ok ? 'OK' : 'BROKEN'} - rigid fixture ${good.pass ? 'passed' : 'FAILED'} (worst light ${good.worst?.lightPct ?? 'n/a'}%), screen-anchored fixture ${bad.pass ? 'PASSED (should fail)' : 'failed'} (worst light ${bad.worst?.lightPct ?? 'n/a'}%)`);
      return ok ? 0 : 1;
    } finally {
      await srv.close();
    }
  }
  const url = pos[0];
  if (!url) throw new UsageError('missing <url> (or --selftest)');
  const res = await runOne(url, o, opt);
  printResult(res, `rigid ${url}`);
  if (o.out) { const p = outPlace(o.out); fs.mkdirSync(p.dir, { recursive: true }); fs.writeFileSync(p.json, JSON.stringify(res, null, 2)); }
  if (opt.json) console.log(JSON.stringify(res, null, 2));
  if (opt.fixed) {
    const w = res.still?.rows?.filter((/** @type {any} */ r) => !r.skipped).sort((/** @type {any} */ a, /** @type {any} */ b) => b.lightPct - a.lightPct)[0];
    console.log(`rigid: FIXED CAMERA - no camera moves (rigidity under camera motion does not apply)${w ? `; behind the play plane over 15 ticks: light changed ${w.lightPct}% on ${w.layer}, scene ${w.scenePct}%` : res.background === false ? '; no plane behind the play plane shows in this view: nothing to report on' : ''}${res.pageErrors ? `  [${res.pageErrors} page error(s)]` : ''}`);
    return res.pageErrors ? 3 : 0;
  }
  console.log(summaryLine(res, o));
  return exitCode(res);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('rigid', main);
