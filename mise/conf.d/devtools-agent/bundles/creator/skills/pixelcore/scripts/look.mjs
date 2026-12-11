#!/usr/bin/env node
// @ts-check
// look — framing-independent style metrics of pixel-art frames, judged against bands derived from the user's own
// reference images (+/- 15 %) or, without references, against generic pixel-style bands. See --help.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, parseSize, runMain, UsageError } from './lib/cli.mjs';
import { loadImage, resizeBox, resizeNearest, saveImage, createImage, imageToOklab } from './lib/image.mjs';
import { unitSize, analysisSize } from './lib/frame.mjs';
export { unitSize, analysisSize };

/** Value-plane thresholds (Rec.709 luma of sRGB bytes, 0-1): dark plane below DARK, light plane at/above LIGHT. */
export const DARK = 0.135, LIGHT = 0.36;
/** "true black" (luma below) */
export const BLACK = 0.045;

/**
 * Metric table. dir: which side of the reference range is a failure ('hi' = too high fails, 'lo' = too low, 'both').
 * ref: false = references are not comparable for this metric (noise-sensitive on soft / generated images) -> the
 * generic band is used even with --ref. abs = absolute slack added to a reference-derived band.
 * generic / dark: generic bands for normal and --dark scenes ([lo, hi], null = open).
 * subject: true = the metric follows the SUBJECT's key and hues (how dark the scene is, how many hue families it is
 * built on), so its generic band is a guess: outside it the row is a NOTE, never a FAIL. Against a reference band
 * (--ref) it is judged like every other row. The other metrics are style rules that hold for any subject.
 */
export const METRICS = [
  { id: 'isolated', label: 'isolated single px (no equal 4-neighbour)', unit: '%', digits: 2, dir: 'hi', ref: false, abs: 0, generic: [null, 2.5], dark: [null, 2.5] },
  { id: 'flat', label: 'flat share (9x9 L range < 0.04, non-dark)', unit: '%', digits: 1, dir: 'hi', ref: true, abs: 2, generic: [null, 22], dark: [null, 22], calm: [null, 50] },
  { id: 'contrast', label: 'local contrast (median 9x9 L range)', unit: '', digits: 3, dir: 'lo', ref: true, abs: 0.01, generic: [0.11, null], dark: [0.06, null], calm: [0.05, null] },
  { id: 'largestFlat', label: 'largest single-colour region (non-dark)', unit: '%', digits: 2, dir: 'hi', ref: false, abs: 0, generic: [null, 2.5], dark: [null, 2.5] },
  { id: 'planeDark', label: `value plane dark (L < ${DARK})`, unit: '%', digits: 1, dir: 'both', ref: true, abs: 2, generic: [null, 40], dark: [null, null], subject: true },
  { id: 'planeMid', label: `value plane mid (${DARK}..${LIGHT})`, unit: '%', digits: 1, dir: 'both', ref: true, abs: 2, generic: [null, null], dark: [null, null] },
  { id: 'planeLight', label: `value plane light (L >= ${LIGHT})`, unit: '%', digits: 1, dir: 'both', ref: true, abs: 2, generic: [null, null], dark: [null, null] },
  { id: 'black', label: `true black (L < ${BLACK})`, unit: '%', digits: 2, dir: 'both', ref: true, abs: 0.5, generic: [null, null], dark: [5, 30], subject: true },
  { id: 'hueEntropy', label: 'hue entropy (10 deg bins, bits)', unit: 'bits', digits: 2, dir: 'both', ref: true, abs: 0.1, generic: [1.5, null], dark: [1.5, null], subject: true },
  { id: 'dead8', label: 'dead 8x8 blocks (L range < 0.02, mean < 0.135)', unit: '%', digits: 1, dir: 'hi', ref: true, abs: 2, generic: [null, 15], dark: [null, 35], calm: [null, 30] },
  { id: 'frameVsScene', label: 'near frame minus scene lightness (median L)', unit: '', digits: 3, dir: 'hi', ref: true, abs: 0.02, signed: true, generic: [null, 0.02], dark: [null, 0.02] },
  { id: 'hot', label: 'saturated-hot px (L > 0.75 and S > 0.5)', unit: '%', digits: 2, dir: 'hi', ref: true, abs: 0.1, generic: [null, 0.5], dark: [null, 1.0], subject: true },
  { id: 'palette', label: 'palette size (distinct colours, native px)', unit: '', digits: 0, dir: 'hi', ref: false, abs: 0, generic: [null, 256], dark: [null, 256], calm: [null, 256] },
  { id: 'calmSteps', label: 'calm-area value steps (colours >= 2 % of flat px)', unit: '', digits: 0, dir: 'lo', ref: false, abs: 0, generic: [null, null], dark: [null, null], calm: [3, null] },
  { id: 'lumP50', label: 'luma p50', unit: '', digits: 3, dir: 'both', ref: true, abs: 0.03, generic: [null, null], dark: [null, null] },
  { id: 'satP50', label: 'saturation p50 (HSV)', unit: '', digits: 3, dir: 'both', ref: true, abs: 0.04, generic: [null, null], dark: [null, null] },
];

const HELP = `look — style metrics for pixel-art frames, pass/fail against reference-derived or generic bands

  node scripts/look.mjs <png...> [--ref ref.png ...] [options]

  <png...>          frames to judge (engine captures at internal resolution are best: shot.mjs --out a.png)
  --ref <img>       reference image (repeat --ref per file, or --ref a.png,b.png; any format ffmpeg reads). Bands =
                    the reference set's range widened by 15 % (+ a small absolute slack), on the side(s) where a
                    failure is possible. Several DIVERSE references make wide bands that pass almost anything: look
                    prints a note for metrics whose references disagree by more than 2x — judge against the closest one.
                    Without --ref: generic pixel-style bands (below), --dark for dark-scene bands. A generic band of
                    a SUBJECT metric (planeDark, black, hueEntropy, hot: how dark the scene is and how many hue families
                    it is built on) is a guess about the subject: outside it the row is a NOTE and does not fail the run.
                    The other rows are style rules that hold for any subject and FAIL.
  --depth <png>     depth capture for the frame (grey = 1 - z): the near frame = px with z < --near. Default:
                    <name>_depth.png next to the frame, or depth.png in its folder when the frame is a round's
                    final.png (shots/rounds/rNN/final.png), else the outer ring of the frame (8 %).
  --near <z>        near-frame depth limit (default 0.2)
  --size <WxH>      analysis size (default: the frame's own size while its shorter side is <= 540 px, else reduced
                    to a shorter side of 360 px; any aspect). References are box-resized to the size of the frame
                    they are compared with.
  --dark            dark-scene generic bands (true black 5-30 %, more dead blocks allowed, lower contrast floor)
                    With --ref the reference bands win; --dark / --calm set only the metrics the references do not.
  --calm            bands for a frame with BIG CALM AREAS on purpose (open sky, water, a plain wall over half the frame):
                    flat share <= 50 %, local contrast >= 0.05, dead blocks <= 30 % — and the calm area must still hold
                    >= 3 value steps (calmSteps). Calm is not dead: give it 2-4 large steps with clean seams, soft large
                    structure (streaks, caustics, far silhouettes), never one flat fill. The largest single-colour
                    region stays <= 2.5 % with --calm: a calm area is steps, not one fill.
                    --dark --calm together: a dark scene with big calm areas (each metric takes its calm band, else
                    its dark band).
                    Frames that are a whole-number upscale (a 3x export) are reduced to native px first, so every metric
                    and the palette count see the real pixels.
  --frame <spec>    DECLARED framing ink, left out of dead 8x8 blocks and flat share (repeatable): x,y,w,h in native
                    px (a lintel band: --frame 0,0,640,40), or 'near' = every px nearer than --near in the depth
                    capture (a frame layer). Framing ink still needs structure (style.md): this only stops a deliberate
                    dark frame from hiding dead areas elsewhere.
  --normal <png> --light <png> --albedo <png> --shadow <png> (--sun <png> --no-cookie)
                    the renderer's debug views of the frame (shot.mjs --view final,depth,normal,light,albedo,shadow; default:
                    <name>_normal.png … next to the frame, or normal.png … in the folder of a round's final.png, so
                    look.mjs shots/rounds/rNN/final.png reads them all). With a depth capture look prints the LIGHT BY PLANE table: per
                    depth plane the % of px that carry a normal, the range of its light and of its albedo in stops, and
                    the % of the play plane in the key's cast shadow (the shadow view: the shadow term alone; the sun view
                    is shadow x the cloud cookie and is read only with --no-cookie), with hints (a flat plane takes one light value;
                    light under 0.5 stops over an albedo of 1.5+ reads as painted shade; a plane whose px carry normals
                    but whose light spans under 0.5 stops has a key too weak to model it; a plane behind the play plane
                    under 8 % of the frame is a strip, not a plane; sky plus play plane over 85 % leaves no depth).
                    Hints, never a FAIL. Px of an unlit material count as flat here.
                    With --ref also the VALUE STRUCTURE against the first reference: dark share (Oklab L < 0.2), L p5 and
                    edge density, OFF when outside the margin (round.mjs makes it the top lever).
  --json [file]     write all values and bands as JSON to the file; with no file the JSON is the ONLY stdout (pipeable)
  --maps <dir>      write WHERE each problem is, per frame: <name>_isolated.png (isolated px red), <name>_flat.png
                    (flat 9x9 areas cyan, the largest single-colour region yellow, dead 8x8 blocks outlined red) over
                    the dimmed frame. Without --maps the largest region's box and colour are printed under its row.
                    A connected net of 1-2 px lines (mortar, grout, a lattice) is not a flat region: it is skipped and
                    named in a note.
  --no-fail         exit 0 even when a metric fails

Metrics (Rec.709 luma L of sRGB bytes, HSV hue/sat):
${METRICS.map((m) => `  ${m.id.padEnd(13)} ${m.label}${m.ref ? '' : '  [generic band only]'}`).join('\n')}
Generic bands (normal / --dark / --calm):
${METRICS.map((m) => `  ${m.id.padEnd(13)} ${bandText(m.generic)} / ${bandText(m.dark)} / ${bandText(calmBand(m))}`).join('\n')}
The palette is counted on the native-px frame before any analysis resize. It only applies to a palette-snapped
capture (shot.mjs at --scale 1 or a whole-number scale); a video frame, JPEG or page screenshot has blended colours.

Subject metrics (a NOTE outside a generic band): ${METRICS.filter((m) => /** @type {any} */ (m).subject).map((m) => m.id).join(', ')}.
The last line names every metric outside its band: "look: FAIL — 2 of 9 banded metrics outside their band (isolated,
largestFlat); 7 pass; 1 subject metric outside its generic band, not counted (hueEntropy) over 1 image(s) (generic bands, calm)".

Checks are not the goal: matching the target is. A metric outside its band says where to look, not what to do.
Exit codes: 0 all bands pass · 1 a metric failed · 2 bad arguments / unreadable image.
`;

/** The --calm band of a metric: its own `calm` field, else the generic one. @param {any} m */
export function calmBand(m) { return m.calm ?? m.generic; }

/**
 * The whole-number scale of an upscaled pixel-art image: the largest k (2..8) such that both sides divide by k and
 * every k×k block is one colour (1 = native px).
 * @param {{ width: number, height: number, data: Uint8Array }} img
 */
export function pixelScale(img) {
  const { width: W, height: H, data: d } = img;
  for (let k = 8; k >= 2; k--) {
    if (W % k || H % k || W / k < 16 || H / k < 16) continue;
    let ok = true;
    for (let by = 0; by < H && ok; by += k) {
      for (let bx = 0; bx < W && ok; bx += k) {
        const p0 = (by * W + bx) * 4;
        for (let y = by; y < by + k && ok; y++) {
          for (let x = bx; x < bx + k; x++) {
            const p = (y * W + x) * 4;
            if (d[p] !== d[p0] || d[p + 1] !== d[p0 + 1] || d[p + 2] !== d[p0 + 2]) { ok = false; break; }
          }
        }
      }
    }
    if (ok) return k;
  }
  return 1;
}

/** Keep the top-left px of every k×k block. @param {{ width: number, height: number, data: Uint8Array }} img @param {number} k */
export function decimate(img, k) {
  if (k <= 1) return img;
  const w = img.width / k, h = img.height / k, out = createImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((y * k) * img.width + x * k) * 4, t = (y * w + x) * 4;
    out.data[t] = img.data[s]; out.data[t + 1] = img.data[s + 1]; out.data[t + 2] = img.data[s + 2]; out.data[t + 3] = img.data[s + 3];
  }
  return out;
}

/** Distinct RGB colours of an image. @param {{ width: number, height: number, data: Uint8Array }} img */
export function countColours(img) {
  const set = new Set(), d = img.data;
  for (let p = 0; p < d.length; p += 4) set.add((d[p] << 16) | (d[p + 1] << 8) | d[p + 2]);
  return set.size;
}

/** @param {(number|null)[]} b */
function bandText(b) {
  if (!b || (b[0] === null && b[1] === null)) return 'info';
  if (b[0] !== null && b[1] !== null) return `${b[0]}..${b[1]}`;
  return b[0] !== null ? `>= ${b[0]}` : `<= ${b[1]}`;
}

const lumOf = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/**
 * Prepare an image: per-px luma, HSV, colour key.
 * @param {{ width: number, height: number, data: Uint8Array }} img
 */
export function prep(img) {
  const W = img.width, Hh = img.height, N = W * Hh, d = img.data;
  const L = new Float32Array(N), S = new Float32Array(N), Hue = new Float32Array(N), V = new Float32Array(N), key = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    L[i] = lumOf(r, g, b); key[i] = (r << 16) | (g << 8) | b;
    const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), dd = mx - mn;
    let h = 0;
    if (dd > 1e-6) { if (mx === R) h = ((G - B) / dd) % 6; else if (mx === G) h = (B - R) / dd + 2; else h = (R - G) / dd + 4; h *= 60; if (h < 0) h += 360; }
    Hue[i] = h; S[i] = mx ? dd / mx : 0; V[i] = mx;
  }
  return { W, H: Hh, N, d, L, S, Hue, V, key };
}

/** @param {ArrayLike<number>} arr @param {number} p */
function pct(arr, p) { const a = Float32Array.from(arr).sort(); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; }

/**
 * The largest 4-connected single-colour region of non-dark px that is not a net of thin lines (mortar, grout,
 * lattice: under 15 % of its px have all four neighbours in it), with its box and colour; and the largest net.
 * @param {ReturnType<typeof prep>} I
 */
export function largestRegion(I) {
  const { W, N, L, key } = I;
  const seen = new Uint8Array(N), stack = new Int32Array(N);
  let best = { n: 0, x: 0, y: 0, w: 0, h: 0, color: 0, start: -1 }, net = { n: 0, x: 0, y: 0, w: 0, h: 0, color: 0, start: -1 };
  for (let s0 = 0; s0 < N; s0++) {
    if (seen[s0] || L[s0] < DARK) continue;
    let sp = 0, n = 0, inner = 0, x0 = W, y0 = 1e9, x1 = -1, y1 = -1; stack[sp++] = s0; seen[s0] = 1; const k = key[s0];
    while (sp) {
      const i = stack[--sp]; n++; const x = i % W, y = (i - x) / W;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      let same = 0;
      if (x > 0 && key[i - 1] === k) { same++; if (!seen[i - 1]) { seen[i - 1] = 1; stack[sp++] = i - 1; } }
      if (x < W - 1 && key[i + 1] === k) { same++; if (!seen[i + 1]) { seen[i + 1] = 1; stack[sp++] = i + 1; } }
      if (i >= W && key[i - W] === k) { same++; if (!seen[i - W]) { seen[i - W] = 1; stack[sp++] = i - W; } }
      if (i < N - W && key[i + W] === k) { same++; if (!seen[i + W]) { seen[i + W] = 1; stack[sp++] = i + W; } }
      if (same === 4) inner++;
    }
    const r = { n, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, color: k, start: s0 };
    if (n >= 200 && inner < n * 0.15) { if (n > net.n) net = r; } else if (n > best.n) best = r;
  }
  return { best, net };
}

/**
 * A frame mask from --frame specs: 1 = declared framing ink (left out of dead blocks and flat share).
 * @param {number} W @param {number} H @param {Array<[number, number, number, number]>} rects native px
 * @param {Float32Array | null} [z] @param {number} [near] with z: every px nearer than `near` is frame too
 */
export function frameMask(W, H, rects, z = null, near = 0.2) {
  const m = new Uint8Array(W * H);
  for (const [x, y, w, h] of rects) for (let yy = Math.max(0, y); yy < Math.min(H, y + h); yy++) m.fill(1, yy * W + Math.max(0, x), yy * W + Math.min(W, x + w));
  if (z) for (let i = 0; i < m.length; i++) if (z[i] > 0 && z[i] < near) m[i] = 1;
  return m;
}

/**
 * All metrics of one prepared frame.
 * @param {ReturnType<typeof prep>} I
 * @param {{ z?: Float32Array | null, near?: number, frame?: Uint8Array | null }} [o]  frame: declared framing ink
 * @returns {Record<string, number>}
 */
export function lookStats(I, o = {}) {
  const { W, H: Hh, N, L, key } = I;
  const fm = o.frame ?? null;
  // isolated single px: no equal 4-neighbour
  let iso = 0, inner = 0;
  for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, k = key[i]; inner++;
    if (k !== key[i - 1] && k !== key[i + 1] && k !== key[i - W] && k !== key[i + W]) iso++;
  }
  // flat share + local contrast: non-dark px on a 2 px grid, L range of the 9x9 neighbourhood (sampled every 2 px)
  const rng = []; let flat = 0;
  /** colours of the flat px: how many value steps the calm areas hold @type {Map<number, number>} */
  const flatCols = new Map();
  for (let y = 4; y < Hh - 4; y += 2) for (let x = 4; x < W - 4; x += 2) {
    const i = y * W + x; if (L[i] < DARK || (fm && fm[i])) continue; let mn = 1, mx = 0;
    for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) { const v = L[i + dy * W + dx]; if (v < mn) mn = v; if (v > mx) mx = v; }
    rng.push(mx - mn);
    if (mx - mn < 0.04) { flat++; flatCols.set(key[i], (flatCols.get(key[i]) ?? 0) + 1); }
  }
  let calmSteps = 0;
  for (const n of flatCols.values()) if (n >= flat * 0.02) calmSteps++;
  // largest 4-connected single-colour region (not dark, not a net of thin lines)
  const reg = largestRegion(I), big = reg.best.n;
  // planes, black, hot, hue bins, palette
  let pd = 0, pm = 0, pl = 0, black = 0, hot = 0, hn = 0;
  const hb = new Array(36).fill(0), cols = new Set();
  for (let i = 0; i < N; i++) {
    const l = L[i];
    if (l < DARK) pd++; else if (l < LIGHT) pm++; else pl++;
    if (l < BLACK) black++;
    if (l > 0.75 && I.S[i] > 0.5) hot++;
    if (I.S[i] > 0.15 && I.V[i] > 0.12) { hb[Math.floor(I.Hue[i] / 10) % 36]++; hn++; }
    cols.add(key[i]);
  }
  let ent = 0; for (let k = 0; k < 36; k++) if (hb[k]) { const p = hb[k] / hn; ent -= p * Math.log(p); }
  // dead 8x8 blocks
  let dead = 0, blocks = 0, framed = 0;
  for (let by = 0; by + 8 <= Hh; by += 8) for (let bx = 0; bx + 8 <= W; bx += 8) {
    let mn = 1, mx = 0, sm = 0, inFrame = 0;
    for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) { const i = y * W + x, l = L[i]; if (l < mn) mn = l; if (l > mx) mx = l; sm += l; if (fm && fm[i]) inFrame++; }
    if (inFrame > 32) { framed++; continue; }            // a declared frame block: neither dead nor counted
    blocks++; if (mx - mn < 0.02 && sm / 64 < DARK) dead++;
  }
  // near frame vs scene: depth-based near layer when available, else the outer ring
  const near = [], scene = [];
  if (o.z) {
    const zl = o.near ?? 0.2;
    for (let i = 0; i < N; i++) { const z = o.z[i]; if (z > 0 && z < zl) near.push(L[i]); else scene.push(L[i]); }
  } else {
    const r = Math.max(2, Math.round(Math.min(W, Hh) * 0.08));
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const ring = x < r || y < r || x >= W - r || y >= Hh - r;
      (ring ? near : scene).push(L[y * W + x]);
    }
  }
  const nearOk = near.length >= N * 0.005 && scene.length > 0;
  return {
    isolated: inner ? 100 * iso / inner : NaN,
    flat: rng.length ? 100 * flat / rng.length : NaN,
    contrast: rng.length ? pct(rng, 0.5) : NaN,
    largestFlat: 100 * big / N,
    planeDark: 100 * pd / N, planeMid: 100 * pm / N, planeLight: 100 * pl / N,
    black: 100 * black / N,
    hueEntropy: hn >= Math.max(50, N * 0.002) ? ent / Math.LN2 : NaN,
    dead8: blocks ? 100 * dead / blocks : NaN,
    frameVsScene: nearOk ? pct(near, 0.5) - pct(scene, 0.5) : NaN,
    hot: 100 * hot / N,
    palette: cols.size,
    calmSteps: flat >= 50 ? calmSteps : NaN,
    lumP50: pct(L, 0.5),
    satP50: pct(I.S, 0.5),
    nearSource: /** @type {any} */ (o.z ? 'depth' : 'ring'),
    largestBox: /** @type {any} */ (big ? { x: reg.best.x, y: reg.best.y, w: reg.best.w, h: reg.best.h, color: reg.best.color } : null),
    largestNet: /** @type {any} */ (reg.net.n ? { x: reg.net.x, y: reg.net.y, w: reg.net.w, h: reg.net.h, color: reg.net.color, share: 100 * reg.net.n / N } : null),
    framedBlocks: /** @type {any} */ (framed),
  };
}

/**
 * Flat-light limits (round.mjs pickLever): the play band's light is flat when its range is under `range` stops or
 * its floor is over `share` of its key (share = 2^-range: one limit, said two ways). Calibrated on 18 lit engine
 * scenes (lowest: a high-key desert at 1.04 stops, a daylight vista 1.31, a flooded hall 1.29; lamp-lit rooms 2.5 to
 * 5.4) against flat-lit fixtures (0 and 0.52): 0.9 keeps every lit scene clear with room to spare.
 */
export const FLAT_LIGHT = { range: 0.9, share: 0.54 };

/** sRGB byte -> linear 0..1 */
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

/**
 * The light of every px, read from the renderer's `light` view (sRGB of light x 0.5: white is light 2, with a hatch of
 * x 0.72 px above it, which is undone here).
 * @param {{ W: number, N: number, d: Uint8Array | Uint8ClampedArray }} I the light view (prep(), or { W, N, d: data })
 * @param {{ rgb?: boolean }} [o] rgb: also the light per channel
 * @returns {{ lum: Float32Array, clipped: Uint8Array, rgb: Float32Array | null }} lum: linear luminance in light units
 *   (1 = the albedo as painted, 2 = the top of the view) · clipped: 1 where the light is 2 or more (lum is then a
 *   lower bound) · rgb: the same per channel, 3 per px (with o.rgb)
 */
export function lightValues(I, o = {}) {
  const { W, N, d } = I, lum = new Float32Array(N), clipped = new Uint8Array(N), rgb = o.rgb ? new Float32Array(N * 3) : null;
  for (let i = 0; i < N; i++) {
    const p = i * 4;
    let r = d[p], g = d[p + 1], b = d[p + 2];
    const m = Math.max(r, g, b);
    if (m === 255) clipped[i] = 1;
    else if (m >= 183 && m <= 185) {
      // a hatch px of a clipped pool: one of its row neighbours within 2 px is at full white
      const x = i % W;
      let near = false;
      for (let k = -2; k <= 2 && !near; k++) {
        if (!k || x + k < 0 || x + k >= W) continue;
        const q = p + k * 4;
        near = Math.max(d[q], d[q + 1], d[q + 2]) === 255;
      }
      if (near) { r = Math.min(255, Math.round(r / 0.72)); g = Math.min(255, Math.round(g / 0.72)); b = Math.min(255, Math.round(b / 0.72)); clipped[i] = 1; }
    }
    lum[i] = 2 * (0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b]);
    if (rgb) { rgb[i * 3] = 2 * LIN[r]; rgb[i * 3 + 1] = 2 * LIN[g]; rgb[i * 3 + 2] = 2 * LIN[b]; }
  }
  return { lum, clipped, rgb };
}

/**
 * How much the LIGHT varies over the play band, read from the renderer's `light` view (sRGB of light x 0.5: white is
 * light 2, with a hatch of x 0.72 px above it, which is undone here). Linear luminance of every play-band px, then
 *   range = log2(p90 / p10) in stops      share = p10 / p90, the floor (ambient) as a share of the key.
 * Under FLAT_LIGHT.range stops (a floor over FLAT_LIGHT.share of the key) the picture is lit by its ambient: flat
 * (light.md §10).
 * @param {ReturnType<typeof prep>} I the light view, prepared
 * @param {{ z?: Float32Array | null, zMin?: number, zMax?: number }} [o] z: depth per px (depthZ of the `depth`
 *   view, same size); the play band is zMin..zMax (default 0.25..0.58, the default depth model). Without z: every px.
 * @returns {{ range: number, share: number, p10: number, p90: number, n: number, clipped: number }} p10 / p90 in light
 *   units (1 = the albedo as painted); n = px measured; clipped = % of them at light 2 or more (the range is then a
 *   lower bound). range and share are NaN when under 1 % of the frame is in the band or the view is black.
 */
export function lightStats(I, o = {}) {
  const { N } = I, z = o.z && o.z.length === N ? o.z : null, z0 = o.zMin ?? 0.25, z1 = o.zMax ?? 0.58;
  const V = lightValues(I), lum = new Float32Array(N);
  let n = 0, clipped = 0;
  for (let i = 0; i < N; i++) {
    if (z && !(z[i] >= z0 && z[i] <= z1)) continue;
    clipped += V.clipped[i];
    lum[n++] = V.lum[i];
  }
  const eps = 2 * LIN[1];
  if (n < Math.max(16, N * 0.01)) return { range: NaN, share: NaN, p10: NaN, p90: NaN, n, clipped: 0 };
  const a = lum.subarray(0, n).sort();
  const p10 = a[Math.floor(0.1 * n)], p90 = a[Math.min(n - 1, Math.floor(0.9 * n))];
  if (!(p90 > eps)) return { range: NaN, share: NaN, p10, p90, n, clipped: 0 };
  const lo = Math.max(p10, eps);
  return { range: Math.log2(p90 / lo), share: lo / p90, p10, p90, n, clipped: 100 * clipped / n };
}

/**
 * Where the isolated px and the flat areas are: two RGBA images over the dimmed frame.
 * isolated: red = a px with no equal 4-neighbour. flat: cyan = non-dark px whose 9x9 L range < 0.04, yellow = the
 * largest 4-connected single-colour region (non-dark).
 * @param {ReturnType<typeof prep>} I
 */
export function lookMaps(I) {
  const { W, H: Hh, N, L, key } = I;
  const dim = () => { const img = createImage(W, Hh, [0, 0, 0, 255]); for (let i = 0, p = 0; i < N; i++, p += 4) { const l = Math.round(L[i] * 255 * 0.4); img.data[p] = img.data[p + 1] = img.data[p + 2] = l; } return img; };
  const iso = dim(), flat = dim();
  for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, k = key[i];
    if (k !== key[i - 1] && k !== key[i + 1] && k !== key[i - W] && k !== key[i + W]) iso.data.set([255, 40, 40], i * 4);
  }
  for (let y = 4; y < Hh - 4; y++) for (let x = 4; x < W - 4; x++) {
    const i = y * W + x; if (L[i] < DARK) continue; let mn = 1, mx = 0;
    for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) { const v = L[i + dy * W + dx]; if (v < mn) mn = v; if (v > mx) mx = v; }
    if (mx - mn < 0.04) flat.data.set([40, 200, 220], i * 4);
  }
  // the largest single-colour region (non-dark, not a line net), yellow
  const stack = new Int32Array(N), region = new Int32Array(N);
  const bestStart = largestRegion(I).best.start;
  // dead 8x8 blocks: a red outline
  for (let by = 0; by + 8 <= Hh; by += 8) for (let bx = 0; bx + 8 <= W; bx += 8) {
    let mn = 1, mx = 0, sm = 0;
    for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) { const l = L[y * W + x]; if (l < mn) mn = l; if (l > mx) mx = l; sm += l; }
    if (!(mx - mn < 0.02 && sm / 64 < DARK)) continue;
    for (let k = 0; k < 8; k++) { flat.data.set([200, 40, 40], ((by) * W + bx + k) * 4); flat.data.set([200, 40, 40], ((by + k) * W + bx) * 4); }
  }
  if (bestStart >= 0) {
    let sp = 0, m = 0; stack[sp++] = bestStart; region[bestStart] = 1; const k = key[bestStart];
    while (sp) {
      const i = stack[--sp]; m++; flat.data.set([255, 220, 40], i * 4); const x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !region[j] && key[j] === k) { region[j] = 1; stack[sp++] = j; }
    }
  }
  return { isolated: iso, flat };
}

/**
 * Bands from a reference set: [min - 15 % - abs, max + 15 % + abs] (15 % of the value's magnitude) on the failing
 * side(s) of each metric; non-negative metrics are clamped at 0.
 * @param {Record<string, number>[]} refs
 * @returns {Record<string, [number|null, number|null]>}
 */
export function refBands(refs) {
  /** @type {Record<string, [number|null, number|null]>} */
  const out = {};
  for (const m of METRICS) {
    if (!m.ref) continue;
    const v = refs.map((r) => r[m.id]).filter(Number.isFinite);
    if (!v.length) continue;
    const mn = Math.min(...v), mx = Math.max(...v);
    let lo = mn - Math.abs(mn) * 0.15 - m.abs; const hi = mx + Math.abs(mx) * 0.15 + m.abs;
    if (!(/** @type {any} */ (m).signed)) lo = Math.max(0, lo);
    out[m.id] = [m.dir === 'hi' ? null : lo, m.dir === 'lo' ? null : hi];
  }
  return out;
}

/** @param {{ width: number, height: number, data: Uint8Array }} img @param {[number, number]} size */
function fit(img, size) { return img.width === size[0] && img.height === size[1] ? img : resizeBox(img, size[0], size[1]); }

/** Depth capture -> z per px: grey = 1 - z; magenta or black = empty -> 1. */
export function depthZ(/** @type {{ width: number, height: number, data: Uint8Array }} */ img) {
  const n = img.width * img.height, z = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = img.data[i * 4], g = img.data[i * 4 + 1]; z[i] = (r > 90 && g < 10) ? 1 : 1 - r / 255; }
  return z;
}

// ---------------------------------------------------------------- light checks per depth plane, value structure

/**
 * Depth bands when the page reports no layers: the default depth model (near frame, play band, three background
 * planes, sky). `sky` bands are left out of every "opaque px" share.
 * @type {{ name: string, z0: number, z1: number, sky?: boolean }[]}
 */
export const DEPTH_BANDS = [
  { name: 'fore', z0: 0, z1: 0.25 }, { name: 'play', z0: 0.25, z1: 0.63 }, { name: 'bg1', z0: 0.63, z1: 0.74 },
  { name: 'bg2', z0: 0.74, z1: 0.86 }, { name: 'bg3', z0: 0.86, z1: 0.965 }, { name: 'sky', z0: 0.965, z1: 1.01, sky: true },
];

/**
 * Depth bands from a page's layer table (<hook>.layers(): name, z, parallax): the layers at parallax 1 are one `play`
 * band, nearer layers `fore`, every layer behind keeps its name, z >= 0.96 is sky; a band ends half way to the next.
 * @param {{ name: string, z: number, parallax: number | number[] }[] | null | undefined} layers
 * @returns {{ name: string, z0: number, z1: number, sky?: boolean }[]}
 */
export function bandsFromLayers(layers) {
  if (!Array.isArray(layers) || !layers.length) return DEPTH_BANDS;
  const L = layers.map((l) => ({ name: String(l.name), z: +l.z, p: +(Array.isArray(l.parallax) ? l.parallax[0] : l.parallax) }))
    .filter((l) => Number.isFinite(l.z)).sort((a, b) => a.z - b.z);
  const play = L.filter((l) => l.p === 1);
  if (!play.length) return DEPTH_BANDS;
  const pz0 = play[0].z, pz1 = play[play.length - 1].z;
  /** @type {{ name: string, lo: number, hi: number, sky?: boolean }[]} */ const groups = [];
  const fore = L.filter((l) => l.z < pz0 && l.p !== 1);
  if (fore.length) groups.push({ name: 'fore', lo: fore[0].z, hi: fore[fore.length - 1].z });
  groups.push({ name: 'play', lo: pz0, hi: pz1 });
  for (const l of L) if (l.z > pz1 && l.p !== 1) groups.push({ name: l.name, lo: l.z, hi: l.z, ...(l.z >= 0.96 ? { sky: true } : {}) });
  const out = groups.map((g, i) => ({
    name: g.name, z0: i ? (groups[i - 1].hi + g.lo) / 2 : 0, z1: i < groups.length - 1 ? (g.hi + groups[i + 1].lo) / 2 : 1.01,
    ...(g.sky ? { sky: true } : {}),
  }));
  // the play band never ends before the default wall depth (props and back walls sit a little behind the surface)
  const pi = out.findIndex((b) => b.name === 'play');
  if (pi >= 0 && pi < out.length - 1 && out[pi].z1 < 0.6 && groups[pi + 1].lo > 0.64) { out[pi].z1 = 0.63; out[pi + 1].z0 = 0.63; }
  // a page with no sky LAYER still has sky px (the env's gradient, where no layer painted): they are their own band,
  // never the farthest plane's (its normals and light would be measured over empty sky)
  if (!out.some((b) => b.sky)) {
    const last = out[out.length - 1];
    if (last.z0 < 0.965) { last.z1 = 0.965; out.push({ name: 'sky', z0: 0.965, z1: 1.01, sky: true }); }
  }
  return out;
}

/**
 * Depth bands read from a depth capture when no layer table is at hand (a round on --frame): the near frame and the
 * play band of the default model, then one band per depth value behind the play band that holds 0.5 % of the frame
 * or more (values under 0.02 apart are one plane), named bg1, bg2 … from near to far; z >= 0.965 is sky.
 * @param {Float32Array} z depthZ of the depth view
 * @returns {{ name: string, z0: number, z1: number, sky?: boolean }[]}
 */
export function bandsFromDepth(z) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < z.length; i++) hist[Math.max(0, Math.min(255, Math.round(z[i] * 255)))]++;
  /** @type {{ lo: number, hi: number, n: number }[]} */ const planes = [];
  for (let b = Math.round(0.63 * 255); b < Math.round(0.965 * 255); b++) {
    if (hist[b] < z.length * 0.002) continue;
    const v = b / 255, last = planes[planes.length - 1];
    if (last && v - last.hi < 0.02) { last.hi = v; last.n += hist[b]; } else planes.push({ lo: v, hi: v, n: hist[b] });
  }
  const far = planes.filter((p) => p.n >= z.length * 0.005);
  if (!far.length) return DEPTH_BANDS;
  /** @type {{ name: string, z0: number, z1: number, sky?: boolean }[]} */
  const out = [{ name: 'fore', z0: 0, z1: 0.25 }, { name: 'play', z0: 0.25, z1: Math.min(0.63, (0.6 + far[0].lo) / 2) }];
  far.forEach((p, i) => out.push({ name: `bg${i + 1}`, z0: i ? (far[i - 1].hi + p.lo) / 2 : out[1].z1, z1: i < far.length - 1 ? (p.hi + far[i + 1].lo) / 2 : 0.965 }));
  out.push({ name: 'sky', z0: 0.965, z1: 1.01, sky: true });
  return out;
}

/**
 * A band index per px from its depth (depthZ): empty px (z >= 0.999) go to the sky band (the last band when none is
 * marked), -1 = no band. @param {Float32Array} z @param {{ z0: number, z1: number, sky?: boolean }[]} bands
 */
export function bandMap(z, bands) {
  const out = new Int8Array(z.length).fill(-1);
  let sky = bands.findIndex((b) => b.sky);
  if (sky < 0) sky = bands.length - 1;
  for (let i = 0; i < z.length; i++) {
    const v = z[i];
    if (v >= 0.999) { out[i] = sky; continue; }
    for (let k = 0; k < bands.length; k++) if (v >= bands[k].z0 && v < bands[k].z1) { out[i] = k; break; }
  }
  return out;
}

/** p10 and p90 of the linear luminance of the px of one band (those of `skip` left out), as a range in stops (NaN under 64 px or on black). */
function stopsOf(/** @type {Uint8Array} */ d, /** @type {ArrayLike<number>} */ band, /** @type {number} */ k, /** @type {number} */ gain, /** @type {ArrayLike<number> | null} */ skip = null) {
  const N = band.length, v = new Float32Array(N);
  let n = 0;
  for (let i = 0, p = 0; i < N; i++, p += 4) if (band[i] === k && !(skip && skip[i])) v[n++] = gain * (0.2126 * LIN[d[p]] + 0.7152 * LIN[d[p + 1]] + 0.0722 * LIN[d[p + 2]]);
  if (n < 64) return { range: NaN, p10: NaN, p90: NaN };
  const a = v.subarray(0, n).sort(), p10 = a[Math.floor(0.1 * n)], p90 = a[Math.min(n - 1, Math.floor(0.9 * n))], eps = LIN[1];
  return { range: p90 > eps ? Math.log2(p90 / Math.max(p10, eps)) : NaN, p10, p90 };
}

/**
 * Limits of the light checks per plane (starting values): a plane that fills `minShare` % of the frame or more reads
 * FLAT when under `normals` % of its opaque px carry a normal (the `normal` view is grey there: one light value per
 * cut-out; behind the play plane normals are all that models a form, so the limit is half the plane; on the play
 * plane, which also takes cast shadows and pools, `normalsPlay`); its shade reads PAINTED when its light spans under
 * `lightStops` stops while its albedo spans `albedoStops` or more; the play plane has no CAST SHADOW when under
 * `shadow` % of it sits in the key's shadow (the `shadow` view: the sun pass's shadow term alone. The `sun` view is
 * shadow × the cloud cookie: with a cookie on, as the daylight preset sets it, it reads tens of % "in shadow" with no
 * caster at all, so it is used only when the cookie is known to be off; else the row says "not measured").
 * A plane whose px DO carry normals and whose light still spans under `lightStops` has a key too weak to model it.
 * Shares of the frame: a plane behind the play plane that shows under `sliver` % is a strip, not a plane; the sky
 * and the play plane together hold `pair` % at most; a near plane holds `nearLo` to `nearHi` %.
 */
export const PLANE_LIGHT = Object.freeze({ minShare: 5, normals: 50, normalsPlay: 25, lightStops: 0.5, albedoStops: 1.5, shadow: 0.5, normalTol: 6,
  sliver: 8, pair: 85, nearLo: 10, nearHi: 20 });

/** the colour the `material` view gives an id (gfx/shaders/lut.glsl.js): 0 a dark grey, every other id its own flat hue */
const MATERIAL_HUES = Array.from({ length: 32 }, (_, id) => (id ? [0, 0.33, 0.67].map((o) => Math.round(255 * (0.55 + 0.45 * Math.cos(6.2831853 * (id * 0.381966 + o))))) : [31, 31, 31]));

/**
 * The material id of every px, read from the renderer's `material` view (gfx/material.js ids 0..31; 0 = plain shading
 * and px nothing was drawn on).
 * @param {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} img the `material` view
 * @returns {Uint8Array}
 */
export function materialIds(img) {
  const N = img.width * img.height, d = img.data, out = new Uint8Array(N);
  /** @type {Map<number, number>} */ const seen = new Map();
  for (let i = 0, p = 0; i < N; i++, p += 4) {
    const key = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2];
    let id = seen.get(key);
    if (id === undefined) {
      let best = 1e9;
      id = 0;
      if (key) for (let k = 0; k < 32; k++) { const c = MATERIAL_HUES[k], e = Math.abs(c[0] - d[p]) + Math.abs(c[1] - d[p + 1]) + Math.abs(c[2] - d[p + 2]); if (e < best) { best = e; id = k; } }
      seen.set(key, id);
    }
    out[i] = id;
  }
  return out;
}

/**
 * 1 per px whose material is unlit (its albedo is the final tone: no key, fill or lamp reaches it), from the
 * `material` view and the ids of the page's unlit materials (gfx/material.js materialProps(id).unlit).
 * @param {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray } | null | undefined} material
 * @param {ArrayLike<number> | null | undefined} ids @returns {Uint8Array | null} null without both
 */
export function unlitMask(material, ids) {
  if (!material || !ids || !ids.length) return null;
  const is = new Uint8Array(32);
  for (let k = 0; k < ids.length; k++) if (ids[k] > 0 && ids[k] < 32) is[ids[k]] = 1;
  const m = materialIds(material);
  for (let i = 0; i < m.length; i++) m[i] = is[m[i]];
  return m;
}

/**
 * The light checks per depth plane, from the renderer's debug views (all optional but `band`):
 *   normals   % of the plane's px whose normal is not flat (`normal` view: r, g = n.xy * .5 + .5, flat = grey)
 *   light     the range of the `light` view over the plane, in stops (log2 p90 / p10)
 *   albedo    the range of the `albedo` view over the plane, in stops
 *   shadow    % of the plane in the key's shadow (play plane and near frame only): from the `shadow` view (the
 *             shadow term alone, 1 = lit); from the `sun` view only when `cookie` is false or 0 (the env has no cloud
 *             cookie: stats.key.cookie); NaN = not measured (only a `sun` view, and a cookie on or unknown)
 * Px of an UNLIT material are left out of all four when they are known: the key never touches them, so a form on them
 * changes the number and not one px of the picture. `unlit` says which they are: a mask (1 per unlit px, the size of
 * `band`), or the ids of the page's unlit materials together with the `material` view.
 * @param {{ band: ArrayLike<number>, bands: { name: string, sky?: boolean }[], normal?: { data: Uint8Array } | null,
 *   light?: { data: Uint8Array } | null, albedo?: { data: Uint8Array } | null, sun?: { data: Uint8Array } | null,
 *   shadow?: { data: Uint8Array } | null, cookie?: boolean | number | null,
 *   material?: { width: number, height: number, data: Uint8Array } | null, unlit?: ArrayLike<number> | null }} v
 *   images at the size of `band`
 * @returns {{ name: string, px: number, share: number, sky: boolean, normals: number, light: number, albedo: number, shadow: number, shadowFrom: '' | 'shadow' | 'sun', unlit: number, judged: number }[]}
 *   one row per band that holds px (share = % of the frame); NaN = not measured · unlit: % of the plane's px that are
 *   unlit and were left out (NaN = not known: they are counted) · judged: % of the frame the measures were taken over
 */
export function planeChecks(v) {
  const N = v.band.length, tol = PLANE_LIGHT.normalTol;
  const skip = v.unlit && v.unlit.length === N && !(v.material && Array.isArray(v.unlit)) ? v.unlit : unlitMask(v.material, v.unlit);
  const known = !!skip || (!!v.material && !!v.unlit);
  return v.bands.map((b, k) => {
    let px = 0, lit = 0, nf = 0, sh = 0;
    const nd = v.normal ? v.normal.data : null;
    // the shadow term alone when there is one; the sun view (shadow × cookie) only with the cookie known to be off
    const from = v.shadow ? 'shadow' : v.sun && (v.cookie === false || v.cookie === 0) ? 'sun' : '';
    const sd = from === 'shadow' ? /** @type {any} */ (v.shadow).data : from === 'sun' ? /** @type {any} */ (v.sun).data : null;
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      if (v.band[i] !== k) continue;
      px++;
      if (skip && skip[i]) continue;
      lit++;
      if (nd && (Math.abs(nd[p] - 128) > tol || Math.abs(nd[p + 1] - 128) > tol)) nf++;
      if (sd && sd[p] < 230) sh++;
    }
    const near = b.name === 'play' || b.name === 'fore';
    return {
      name: b.name, px, share: (100 * px) / Math.max(1, N), sky: !!b.sky,
      normals: nd && lit ? (100 * nf) / lit : NaN,
      light: v.light && lit ? stopsOf(v.light.data, v.band, k, 2, skip).range : NaN,
      albedo: v.albedo && lit ? stopsOf(v.albedo.data, v.band, k, 1, skip).range : NaN,
      shadow: sd && lit && near ? (100 * sh) / lit : NaN, shadowFrom: /** @type {'' | 'shadow' | 'sun'} */ (sd && near ? from : ''),
      unlit: known && px ? (100 * (px - lit)) / px : NaN, judged: (100 * lit) / Math.max(1, N),
    };
  }).filter((r) => r.px > 0);
}

/**
 * What the plane checks point at: flat planes (no normals), shade that looks painted into the albedo, no cast shadow
 * on the play plane. Hints, not verdicts: a far silhouette may be flat on purpose, a lamp-lit room has no sun shadow.
 * A plane is judged on its lit px: with under PLANE_LIGHT.minShare % of the frame left after its unlit px are taken
 * out, it is not judged. Where the rows do not know the unlit px (unlit: NaN) they are counted as flat, and a caller
 * says so beside a `normals` hint.
 * With `more` also: `weak`, a plane behind the play plane whose px carry normals while its light spans under
 * PLANE_LIGHT.lightStops (the key is too weak to model it); `sliver`, a plane behind the play plane that shows under
 * PLANE_LIGHT.sliver % of the frame, said BEFORE the small-plane skip (a strip is exempt from every other check, so
 * it is named); `depth`, the sky and the play plane holding over PLANE_LIGHT.pair % between them.
 * @param {ReturnType<typeof planeChecks>} rows @param {{ daylight?: boolean, more?: boolean }} [o] daylight: judge the
 *   cast shadow · more: the weak, sliver and depth hints too (a caller that maps ids to its own words opts in)
 * @returns {{ id: 'normals' | 'painted' | 'shadow' | 'weak' | 'sliver' | 'depth', plane: string, gap: number, text: string }[]} gap > 0, in margins
 */
export function planeHints(rows, o = {}) {
  /** @type {{ id: 'normals' | 'painted' | 'shadow' | 'weak' | 'sliver' | 'depth', plane: string, gap: number, text: string }[]} */ const out = [];
  const P = PLANE_LIGHT;
  if (o.more) {
    const sky = rows.filter((r) => r.sky).reduce((a, r) => a + r.share, 0), play = rows.filter((r) => r.name === 'play').reduce((a, r) => a + r.share, 0);
    if (play > 0 && sky + play > P.pair) {
      out.push({ id: 'depth', plane: 'play', gap: (sky + play - P.pair) / (100 - P.pair),
        text: `sky ${sky.toFixed(1)} % + play ${play.toFixed(1)} % = ${(sky + play).toFixed(1)} % of the frame (over ${P.pair} %): the planes between and in front hold too little to read as depth. Lower the play plane's top or the horizon, raise the planes behind it, or add a near plane` });
    }
  }
  for (const r of rows) {
    if (r.sky) continue;
    const behind = r.name !== 'play' && r.name !== 'fore';
    if (o.more && behind && r.share < P.sliver) {
      out.push({ id: 'sliver', plane: r.name, gap: (P.sliver - r.share) / P.sliver,
        text: `${r.name}: ${r.share.toFixed(1)} % of the frame (under ${P.sliver} %): a strip, not a plane${r.share < P.minShare ? ', and too small for the other plane checks' : ''}. Raise its silhouette, lower what stands in front of it, or drop the plane` });
    }
    const judged = Number.isFinite(r.judged) ? r.judged : r.share;
    if (judged < P.minShare) continue;
    const lim = r.name === 'play' ? P.normalsPlay : P.normals, flat = Number.isFinite(r.normals) && r.normals < lim;
    const left = r.unlit > 0 ? ` (${r.unlit.toFixed(0)} % of the plane is unlit: not counted)` : '';
    if (flat && r.name !== 'fore') {
      out.push({ id: 'normals', plane: r.name, gap: (lim - r.normals) / lim,
        text: `${r.name}: ${r.normals.toFixed(0)} % of its px carry a normal (under ${lim} %)${left}${Number.isFinite(r.light) ? `, its light spans ${r.light.toFixed(1)} stops` : ''}: the flat parts take one light value` });
    }
    if (Number.isFinite(r.light) && Number.isFinite(r.albedo) && r.light < P.lightStops && r.albedo >= P.albedoStops && (flat || !Number.isFinite(r.normals))) {
      out.push({ id: 'painted', plane: r.name, gap: (r.albedo - P.albedoStops) / P.albedoStops + 0.5,
        text: `${r.name}: its light spans ${r.light.toFixed(1)} stops but its albedo ${r.albedo.toFixed(1)}: the shade looks painted in (darkened albedo, not light)` });
    }
    if (o.more && behind && !flat && Number.isFinite(r.normals) && Number.isFinite(r.light) && r.light < P.lightStops) {
      out.push({ id: 'weak', plane: r.name, gap: (P.lightStops - r.light) / P.lightStops,
        text: `${r.name}: ${r.normals.toFixed(0)} % of its px carry a normal${left} but its light spans ${r.light.toFixed(2)} stops (under ${P.lightStops}): the key is too weak to model this plane. A stronger key, or less fill (ambient) on this plane, until its light view shows a lit and a shade side` });
    }
    if (o.daylight && r.name === 'play' && Number.isFinite(r.shadow) && r.shadow < P.shadow) {
      out.push({ id: 'shadow', plane: r.name, gap: 1, text: `play: ${r.shadow.toFixed(1)} % of it lies in the key's cast shadow (${r.shadowFrom || 'shadow'} view): nothing casts` });
    }
  }
  return out.sort((a, b) => b.gap - a.gap);
}

/**
 * The value structure of an image, with refkit's definitions: Oklab L per px.
 *   dark   % of px with L < 0.2          p5 / p50 / p95   percentiles of L x 100
 *   edge   mean Sobel magnitude of L with the picture brought to a shorter side of 360 px, x 100 (edge density)
 *   darkBy / edgeBy   the same per screen region (nine, row by row): where the darks and the detail are
 * @param {{ width: number, height: number, data: Uint8Array }} img
 */
export function valueStructure(img) {
  const lab = imageToOklab(img), W = img.width, Hh = img.height, N = W * Hh;
  const hist = new Uint32Array(1001), darkBy = new Float32Array(9), nBy = new Float32Array(9);
  let dark = 0;
  for (let y = 0; y < Hh; y++) {
    const ry = Math.min(2, Math.floor((3 * y) / Hh));
    for (let x = 0; x < W; x++) {
      const l = lab[(y * W + x) * 3], r = ry * 3 + Math.min(2, Math.floor((3 * x) / W));
      hist[Math.max(0, Math.min(1000, Math.round(l * 1000)))]++;
      nBy[r]++;
      if (l < 0.2) { dark++; darkBy[r]++; }
    }
  }
  const pc = (/** @type {number} */ p) => { let s = 0; const want = p * N; for (let i = 0; i <= 1000; i++) { s += hist[i]; if (s >= want) return i / 10; } return 100; };
  for (let r = 0; r < 9; r++) darkBy[r] = nBy[r] ? (100 * darkBy[r]) / nBy[r] : 0;
  // edge density at a shorter side of UNIT_SIDE (refkit compare's `detail`): 640 x 360 for a 16:9 frame of any size
  const [w, h] = unitSize(W, Hh);
  const norm = W === w ? img : W > w ? resizeBox(img, w, h) : resizeNearest(img, w, h);
  const nl = W === w ? lab : imageToOklab(norm), nh = norm.height;
  const edgeBy = new Float32Array(9), eN = new Float32Array(9);
  let sum = 0;
  for (let y = 1; y < nh - 1; y++) {
    const ry = Math.min(2, Math.floor((3 * y) / nh));
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 3, up = i - w * 3, dn = i + w * 3;
      const gx = nl[up + 3] + 2 * nl[i + 3] + nl[dn + 3] - nl[up - 3] - 2 * nl[i - 3] - nl[dn - 3];
      const gy = nl[dn - 3] + 2 * nl[dn] + nl[dn + 3] - nl[up - 3] - 2 * nl[up] - nl[up + 3];
      const g = Math.hypot(gx, gy), r = ry * 3 + Math.min(2, Math.floor((3 * x) / w));
      sum += g; edgeBy[r] += g; eN[r]++;
    }
  }
  for (let r = 0; r < 9; r++) edgeBy[r] = eN[r] ? (100 * edgeBy[r]) / eN[r] : 0;
  return { dark: (100 * dark) / N, p5: pc(0.05), p50: pc(0.5), p95: pc(0.95), edge: (100 * sum) / Math.max(1, (w - 2) * (nh - 2)), darkBy, edgeBy };
}

/**
 * Margins of the value-structure gate against the reference (starting values): the dark share may differ by 3 points
 * or 40 % of the reference's, L p5 by 6 (of 100), and the edge density may fall 15 % short.
 */
export const VALUE_MARGIN = Object.freeze({ dark: 3, darkRel: 0.4, p5: 6, edge: 0.15 });

const NINE = ['upper-left', 'upper-centre', 'upper-right', 'middle-left', 'centre', 'middle-right', 'lower-left', 'lower-centre', 'lower-right'];

/**
 * The value-structure gate: the frame's dark share, L p5 and edge density against the reference's (valueStructure of
 * both). `off` when one is outside its margin; each item carries its gap in margins (> 0 = open) and the screen
 * region where the frame is furthest from the reference.
 * @param {ReturnType<typeof valueStructure>} now @param {ReturnType<typeof valueStructure>} ref
 * @returns {{ off: boolean, washed: boolean, items: { id: 'dark' | 'p5' | 'edge', now: number, ref: number, gap: number, region: string, text: string }[], text: string }}
 *   washed: the frame has fewer darks and a higher floor than the reference (haze or ambient over everything)
 */
export function valueGate(now, ref) {
  const M = VALUE_MARGIN, far = (/** @type {Float32Array} */ a, /** @type {Float32Array} */ b, /** @type {number} */ sign) => {
    let k = 0, best = -Infinity;
    for (let r = 0; r < 9; r++) { const d = sign * (b[r] - a[r]); if (d > best) { best = d; k = r; } }
    return { name: NINE[k], now: a[k], ref: b[k] };
  };
  const md = Math.max(M.dark, M.darkRel * ref.dark), dd = now.dark - ref.dark;
  const dr = far(now.darkBy, ref.darkBy, dd <= 0 ? 1 : -1), er = far(now.edgeBy, ref.edgeBy, 1);
  const items = [
    { id: /** @type {'dark'} */ ('dark'), now: now.dark, ref: ref.dark, gap: Math.abs(dd) / md - 1, region: dr.name,
      text: `dark share ${now.dark.toFixed(1)} % vs ${ref.dark.toFixed(1)} % (most in the ${dr.name}: ${dr.now.toFixed(0)} % vs ${dr.ref.toFixed(0)} %)` },
    { id: /** @type {'p5'} */ ('p5'), now: now.p5, ref: ref.p5, gap: Math.abs(now.p5 - ref.p5) / M.p5 - 1, region: dr.name,
      text: `L p5 ${now.p5.toFixed(0)} vs ${ref.p5.toFixed(0)}` },
    { id: /** @type {'edge'} */ ('edge'), now: now.edge, ref: ref.edge, gap: ref.edge > 0 ? (ref.edge * (1 - M.edge) - now.edge) / (ref.edge * M.edge) : -1, region: er.name,
      text: `edge density ${now.edge.toFixed(1)} vs ${ref.edge.toFixed(1)} (thinnest in the ${er.name}: ${er.now.toFixed(1)} vs ${er.ref.toFixed(1)})` },
  ];
  const open = items.filter((i) => i.gap > 0);
  const washed = (items[0].gap > 0 && dd < 0) || (items[1].gap > 0 && now.p5 > ref.p5);
  return { off: open.length > 0, washed, items, text: open.map((i) => i.text).join('; ') };
}

/**
 * Judge one value against a band.
 * @param {number} v @param {[number|null, number|null] | null | undefined} b
 * @returns {'PASS' | 'FAIL' | 'info' | 'n/a'}
 */
export function judge(v, b) {
  if (!Number.isFinite(v)) return 'n/a';
  if (!b || (b[0] === null && b[1] === null)) return 'info';
  if (b[0] !== null && v < b[0]) return 'FAIL';
  if (b[1] !== null && v > b[1]) return 'FAIL';
  return 'PASS';
}

/** @param {number} v @param {number} d */
const fmt = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '-');

/**
 * The closing line of a run, read one way only: how many banded metrics are outside their band and which, how many
 * pass, the subject metrics noted, and the band set that judged them ("generic bands, calm").
 * @param {{ failed: number, total: number, failedIds: string[], noted: number, notedIds: string[], images: number, refs: number, mode: string }} r
 *   total: rows judged PASS or FAIL · mode: 'generic' | 'dark' | 'calm' | 'dark-calm'
 */
export function summaryLine(r) {
  const what = r.failed ? `${r.failed} of ${r.total} banded metrics outside their band (${r.failedIds.join(', ')}); ${r.total - r.failed} pass` : `${r.total} of ${r.total} banded metrics inside their band`;
  const notes = r.noted ? `; ${r.noted} subject metric${r.noted > 1 ? 's' : ''} outside ${r.noted > 1 ? 'their' : 'its'} generic band, not counted (${r.notedIds.join(', ')})` : '';
  const bands = r.refs ? `bands from ${r.refs} reference(s) +/-15 %${r.mode !== 'generic' ? `; ${r.mode.replace('-', ' and ')} bands for the rest` : ''}` : `generic bands${r.mode !== 'generic' ? `, ${r.mode.replace('-', ' and ')}` : ''}`;
  return `look: ${r.failed ? 'FAIL' : 'PASS'} — ${what}${notes} over ${r.images} image(s) (${bands})`;
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { bools: ['dark', 'calm', 'fail', 'no-cookie'], multi: ['ref', 'depth', 'frame', 'normal', 'light', 'albedo', 'sun', 'shadow'], optional: ['json'], known: ['near', 'size', 'maps'] });
  if (opt.help) { console.log(HELP); return 0; }
  // --json with no file: the JSON is the only thing on stdout
  const say = opt.json === true ? () => {} : (/** @type {string} */ l) => console.log(l);
  opt.ref = opt.ref.flatMap((/** @type {string} */ r) => (fs.existsSync(r) || !r.includes(',') ? [r] : r.split(',').map((x) => x.trim()).filter(Boolean)));
  if (!pos.length) throw new UsageError('no images given');
  const forced = opt.size ? parseSize(opt.size) : null;
  const near = opt.near !== undefined ? Number(opt.near) : 0.2;
  const load = (/** @type {string} */ f) => { try { return loadImage(f); } catch (e) { throw new UsageError(`cannot read ${f}: ${e.message}`); } };
  const mode = opt.calm && opt.dark ? 'dark-calm' : opt.calm ? 'calm' : opt.dark ? 'dark' : 'generic';
  /** @type {Array<[number, number, number, number]>} */ const frameRects = [];
  let frameNear = false;
  for (const f of opt.frame) {
    if (f === 'near') { frameNear = true; continue; }
    const v = String(f).split(',').map(Number);
    if (v.length !== 4 || v.some((x) => !Number.isFinite(x))) throw new UsageError(`--frame expects x,y,w,h (native px) or near, got "${f}"`);
    frameRects.push(/** @type {[number, number, number, number]} */ (v));
  }
  /** native px: a whole-number upscale is reduced first (palette, isolated px and every block size then mean real px) */
  const loadNative = (/** @type {string} */ f) => { const im = load(f); const k = pixelScale(im); return { img: decimate(im, k), k }; };
  const refImgs = opt.ref.map((f) => ({ file: f, img: loadNative(f).img }));
  const results = [];
  let failed = 0;
  /** @type {Set<string>} */ const failedIds = new Set(), notedIds = new Set();
  for (let k = 0; k < pos.length; k++) {
    const file = pos[k];
    const { img, k: px } = loadNative(file);
    const size = analysisSize(img, forced);
    // a view of the frame, where it was not given: <name>_<view>.png beside it, or <view>.png in its folder when the
    // frame is that folder's final.png (the folder of a round: shots/rounds/rNN)
    const beside = (/** @type {string} */ v) => {
      const e = path.extname(file), stem = file.slice(0, file.length - e.length), own = `${stem}_${v}.png`;
      if (fs.existsSync(own) && own !== file) return own;
      const inDir = path.join(path.dirname(file), `${v}.png`);
      return path.basename(stem) === 'final' && fs.existsSync(inDir) ? inDir : '';
    };
    const dfile = opt.depth[k] || beside('depth') || undefined;
    const z = dfile ? depthZ(fit(loadNative(dfile).img, size)) : null;
    if (frameNear && !z) throw new UsageError(`--frame near needs a depth capture for ${file} (shot.mjs --view final,depth, or --depth)`);
    const sx = size[0] / img.width, sy = size[1] / img.height;
    const fm = frameRects.length || frameNear ? frameMask(size[0], size[1], frameRects.map(([x, y, w, h]) => [Math.round(x * sx), Math.round(y * sy), Math.round(w * sx), Math.round(h * sy)]), frameNear ? z : null, near) : null;
    const stats = lookStats(prep(fit(img, size)), { z, near, frame: fm });
    stats.palette = countColours(img);                 // native px, before the analysis resize (a box resize blends)
    const refStats = refImgs.map((r) => lookStats(prep(fit(r.img, size))));
    const bandsRef = refStats.length ? refBands(refStats) : {};
    if (k === 0 && refStats.length > 1) {
      const wide = METRICS.filter((m) => m.ref).filter((m) => {
        const v = refStats.map((r) => Math.abs(r[m.id])).filter(Number.isFinite);
        return v.length > 1 && Math.min(...v) > 1e-6 && Math.max(...v) / Math.min(...v) > 2;
      }).map((m) => m.id);
      if (wide.length) say(`note: the references disagree by > 2x on ${wide.join(', ')}: those bands are wide (min..max +/- 15 %) and pass almost anything — compare with the closest reference alone too`);
    }
    const rows = METRICS.map((m) => {
      const band = refStats.length && m.ref && bandsRef[m.id] ? bandsRef[m.id] : mode === 'calm' ? calmBand(m) : mode === 'dark' ? m.dark
        : mode === 'dark-calm' ? (/** @type {any} */ (m).calm ?? m.dark) : m.generic;
      const src = refStats.length && m.ref && bandsRef[m.id] ? 'refs' : mode === 'generic' ? 'generic' : `generic-${mode}`;
      // a subject metric outside a GENERIC band is a note: the band is a guess about the subject
      const kind = /** @type {any} */ (m).subject ? 'subject' : 'style', judged = judge(stats[m.id], /** @type {any} */ (band));
      const status = judged === 'FAIL' && kind === 'subject' && src !== 'refs' ? 'NOTE' : judged;
      if (status === 'FAIL') { failed++; failedIds.add(m.id); }
      if (status === 'NOTE') notedIds.add(m.id);
      return { id: m.id, label: m.label, value: stats[m.id], band, src, kind, status, refs: refStats.map((r) => r[m.id]) };
    });
    results.push({ file, size, pixelScale: px, depth: dfile || null, nearSource: stats.nearSource, rows });
    if (opt.maps) {
      const m = lookMaps(prep(fit(img, size)));
      const base = path.join(String(opt.maps), path.basename(file).replace(/\.[^.]+$/, ''));
      fs.mkdirSync(String(opt.maps), { recursive: true });
      saveImage(`${base}_isolated.png`, m.isolated); saveImage(`${base}_flat.png`, m.flat);
      say(`  maps: ${base}_isolated.png  ${base}_flat.png`);
    }
    say(`\n${file}  (${px > 1 ? `a ${px}x upscale, reduced to native ${img.width}x${img.height}; ` : ''}analysed at ${size[0]}x${size[1]}${refStats.length ? `, ${refStats.length} reference(s)` : ', generic bands' + (mode !== 'generic' ? ` (${mode})` : '')}; near frame from ${dfile ? 'depth' : 'outer ring'})`);
    if (stats.palette > 1024) say(`  note: ${stats.palette} colours: not a palette-exact frame (a video frame, JPEG, page screenshot or a smooth resize); the palette band only means something on a shot.mjs capture`);
    say(`  ${'metric'.padEnd(46)} ${'value'.padStart(9)}  ${'band'.padEnd(16)} ${refStats.length ? 'refs'.padEnd(18) : ''}status`);
    for (const r of rows) {
      const m = /** @type {any} */ (METRICS.find((x) => x.id === r.id));
      const b = r.band ? bandText(r.band.map((v) => (v === null ? null : +v.toFixed(m.digits)))) : 'info';
      const rv = refStats.length ? (r.refs.map((v) => fmt(v, m.digits)).join(',').slice(0, 17).padEnd(18)) : '';
      say(`  ${r.label.padEnd(46)} ${fmt(r.value, m.digits).padStart(9)}  ${b.padEnd(16)} ${rv}${r.status}${r.src === 'refs' ? '' : r.status === 'NOTE' ? ` (${r.src}; a subject metric: not counted)` : r.status === 'PASS' || r.status === 'FAIL' ? ` (${r.src})` : ''}`);
      const toNative = (/** @type {any} */ bx) => `${Math.round(bx.x / sx)},${Math.round(bx.y / sy)} ${Math.round(bx.w / sx)}x${Math.round(bx.h / sy)} #${bx.color.toString(16).padStart(6, '0')}`;
      if (r.id === 'largestFlat' && stats.largestBox) say(`    where: box ${toNative(stats.largestBox)} (native px; --maps draws it)`);
      if (r.id === 'largestFlat' && stats.largestNet) say(`    note: a net of thin lines (${stats.largestNet.share.toFixed(1)} % of the frame, box ${toNative(stats.largestNet)}: mortar, grout, lattice) is not counted as a flat region`);
      if (r.id === 'dead8' && stats.framedBlocks) say(`    ${stats.framedBlocks} blocks inside the declared --frame left out`);
    }
    // light by plane (hints) and the value structure against the first reference (info: neither changes the exit code)
    const viewOf = (/** @type {string} */ v) => {
      const f = opt[v][k] || beside(v);
      return f ? fit(loadNative(f).img, size) : null;
    };
    const views = { normal: viewOf('normal'), light: viewOf('light'), albedo: viewOf('albedo'), sun: viewOf('sun'), shadow: viewOf('shadow'), cookie: opt['no-cookie'] ? false : null };
    /** @type {any} */ const extra = {};
    if (z && (views.normal || views.light || views.albedo || views.sun || views.shadow)) {
      const bands = bandsFromDepth(z), planes = planeChecks({ band: bandMap(z, bands), bands, ...views });
      const hints = planeHints(planes, { daylight: stats.planeLight > 35, more: true });
      extra.planes = planes; extra.planeHints = hints;
      say('  light by plane     px %   normals %   light stops   albedo stops   in cast shadow %');
      for (const r of planes) say(`    ${r.name.padEnd(8)} ${fmt(r.share, 1).padStart(10)} ${(r.sky ? 'sky' : fmt(r.normals, 0)).padStart(11)} ${fmt(r.light, 2).padStart(13)} ${fmt(r.albedo, 2).padStart(14)} ${fmt(r.shadow, 1).padStart(18)}`);
      for (const h of hints) say(`    hint: ${h.text}`);
      if (hints.some((h) => h.id === 'normals')) say('    (px of an unlit material count as flat in the normals column: a part that is unlit on purpose needs no form)');
      if (views.sun && !views.shadow && views.cookie !== false) say("    cast shadow not measured: the sun view is shadow x the cloud cookie. Pass --shadow <png> (shot.mjs --view shadow), or --no-cookie when the env has none.");
    }
    if (refImgs.length) {
      const g = valueGate(valueStructure(img), valueStructure(refImgs[0].img));
      extra.value = g;
      say(`  value structure vs ${path.basename(refImgs[0].file)}: ${g.off ? `OFF${g.washed ? ' (washed)' : ''}: ${g.text}` : `ok (${g.items.map((i) => i.text.split(' (')[0]).join('; ')})`}`);
    }
    Object.assign(results[results.length - 1], extra);
  }
  const total = results.reduce((s, r) => s + r.rows.filter((x) => x.status === 'PASS' || x.status === 'FAIL').length, 0);
  const noted = results.reduce((s, r) => s + r.rows.filter((x) => x.status === 'NOTE').length, 0);
  say(`\n${summaryLine({ failed, total, failedIds: [...failedIds], noted, notedIds: [...notedIds], images: results.length, refs: refImgs.length, mode })}`);
  if (opt.json) {
    const json = JSON.stringify({ refs: refImgs.map((r) => r.file), results }, null, 2);
    if (opt.json === true) console.log(json); else { fs.mkdirSync(path.dirname(path.resolve(opt.json)), { recursive: true }); fs.writeFileSync(opt.json, json); }
  }
  return failed && opt.fail !== false ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('look', main);
