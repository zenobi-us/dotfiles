#!/usr/bin/env node
// @ts-check
// refkit — zero-dependency reference-art / screenshot analysis toolkit.
// Usage: node scripts/refkit.mjs <command> ... (see --help)

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  loadImage, saveImage, createImage, crop, resizeNearest, resizeBox, fitImage, blit, fillRect,
  drawText, textWidth, parseColor, toHex, rgbToOklab, imageToOklab, FONT_H, FONT_W,
} from './lib/image.mjs';
import { readPngText } from './lib/png.mjs';
import { extractPalette, buildRamps, parsePalette, quantizeImage, lumaStats } from './lib/quant.mjs';
import { analyzeGrid, edgeProfiles, phaseAt } from './lib/grid.mjs';
import { ffmpegBin } from './lib/ffmpeg.mjs';
import { regionRead, regionCompare, objectRepetition, stampedObjects, figureRead, REGION } from './lib/region.mjs';
import { unitSize, gridFor, areaSize } from './lib/frame.mjs';

const HELP = `refkit — image analysis for pixel-art references and game screenshots (zero dependencies)

  node scripts/refkit.mjs <command> [args] [--options]

Any image format works as input (non-PNG is converted through ffmpeg). Outputs are PNG.
"L" / luminance is Oklab lightness (perceptual, 0-1; printed x100). dE is Oklab distance x100 (~2 = just noticeable).

Commands
  info <img> [--json]
      Dimensions, mean colour, luminance percentiles, chroma, dark/bright share, unique colours.

  grid <img> [--min 2] [--max 48] [--top 5] [--json]
      Estimate the pixel-art block size (image px per art pixel; may be fractional) with
      strength (0-1 share of edge energy locked to the lattice), SNR, per-axis values,
      lattice coherence and the implied native resolution.

  downsample <img> <out.png> --scale S [--scale-y Sy] [--mode mode|median|center]
             [--offset auto|X,Y] [--inset 0.15]
      Reduce to native pixel-art resolution: one output pixel per SxS block (fractional S ok),
      taking the dominant colour (mode), per-channel median, or the centre sample.
      --offset: lattice origin in px (auto = estimated from edge phase).

  palette <img> [--n 32] [--accents 0] [--out palette.json] [--swatch swatch.png] [--seed 1] [--json]
      k-means (k-means++ seeding, deterministic) in Oklab. Hex colours with pixel share,
      grouped into ramps (neutrals + hue groups, dark -> light). --accents K reserves K of the
      n slots for small but distinct colours (glows, HUD reds) that share-weighted k-means drops.

  quantize <img> <out.png> --palette palette.json [--dither none|bayer2|bayer4|bayer8] [--strength 1]
      Map every pixel to the nearest palette colour (Oklab). Palette file: refkit palette.json,
      a JSON array of hex strings, or a text file with one hex per line.

  crop <img> <out.png> <x> <y> <w> <h> [--scale N]     (or: crop <img> <out.png> --rect x,y,w,h)
      Crop a region; --scale N enlarges it N x with nearest-neighbour.

  resize <img> <out.png> (--by F | --to WxH | --width W) [--filter nearest|box]
      Resize. Default filter: nearest when enlarging, box (area average) when shrinking.

  sheet <out.png> <img...> [--cols N] [--cell WxH | --scale N | --width W] [--labels] [--names a,b,..] [--label-path]
        [--bg #111] [--pad 6]
      Contact sheet; each image letterboxed in a cell, label = file name. Cell size: --cell WxH, or --scale N (the
      FIRST image's size x N: --scale 1 keeps pixels 1:1, the way to judge pixel art), or --width W (the whole sheet
      W px wide, cells sized from the first image's aspect). Default cell: the first image's own aspect at
      the area of 320x180 (320x180 for a 16:9 image, which SHRINKS a 640x360 frame by half; 180x320 for an upright
      one); the size used is printed. Images are scaled into the cell by a whole number when the cell is >= 2x the
      image, else box-shrunk. --names gives one label per image (comma separated; implies --labels); --label-path
      labels with the parent folder + file name (iterations that are all called a.png).
      The OUTPUT comes FIRST. An existing <out.png> that refkit did not write as a sheet is never replaced (that is
      your first input when the output was named last): pick a new name, or --force. A missing input is an error.

  frames <video> <outdir> [--fps N] [--every N] [--scale W:H] [--start s] [--dur s] [--neighbor]
         [--prefix frame_] [--sheet out.png] [--cols N] [--cell WxH] [--max 48]
      Extract PNG frames with ffmpeg; --every N keeps every Nth frame (after --fps); --sheet also writes a labelled
      contact sheet (labels are the source frame numbers).

  stats <img> [--cols 16] [--rows 9] [--chroma] [--json]
      Text tables of per-cell mean luminance (00-99) and mean colour (rrggbb): a numeric
      description of the light / colour layout. --chroma adds a chroma table.

  compare <a> <b> [--json] [--diff out.png] [--size WxH] [--fit stretch|crop]
      Numeric similarity of two images (both box-resized to --size first; default: <a>'s own aspect at the area of
      320x180, which is 320x180 for any 16:9 picture and 180x320 for an upright one):
        layout dE      mean Oklab dE over a grid of ~2300 square cells in that aspect (64x36 at 16:9)
        palette dE     share-weighted symmetric nearest-neighbour distance between 16-colour k-means palettes
        hist overlap   intersection of soft-binned Oklab histograms (0-1)
        luminance      mean, p5/p25/p50/p75/p95, contrast (p95-p5) for each image
        chroma / sat   mean Oklab chroma, mean HSV saturation
        detail         mean Sobel magnitude of L at a shorter side of 360 px (edge density)
        dark / bright  share of pixels with L<0.2 / L>0.8
      score (0-100) = 100 * ( 0.30*max(0,1-layoutDE/25) + 0.20*max(0,1-paletteDE/12) + 0.10*histOverlap
                            + 0.15*max(0,1-lumDiff/0.20) + 0.10*chromaSim + 0.10*detailSim
                            + 0.05*max(0,1-(|dDark|+|dBright|)/0.5) )
        lumDiff   = mean |A-B| over (mean,p5,p25,p50,p75,p95) of L
        chromaSim = min/max ratio of mean chroma, detailSim = min/max ratio of edge density
      --diff writes [A | B | dE heat-map] side by side (heat-map: black 0 -> yellow-white >= 30).
      Calibration: identical 100, palette-quantised copy ~97, mirrored ~86, hue-shift+brighten ~55, unrelated < 10.
      NOTE: compare measures mood (tone, palette, value layout), not content or craft. It saturates: below ~75
      means wrong mood/palette; above ~80 it stops tracking what a viewer sees. Use look.mjs for style metrics.

  plan <img> [--size WxH] [--planes 3] [--out plan.json] [--sheet sheet.png] [--blockout out.png] [--forms] [--cam x]
  plan --brief brief.json [--size WxH] [--out plan.json] [--sheet …] [--blockout …]   ·   plan --template [--size WxH] [--kind game]
      ANY input to a PLAN (assets/engine/world/blockout.js): depth planes, the big shapes of each plane as boxes,
      ellipses or short outlines with a form and a material, the palette as ramps, the key, fill, haze, local lights,
      mirror lines, what would move, and the regions the checks compare. From a picture of any kind and aspect (pixel
      art, a photo, a sketch, a screenshot) it is a first pass of GUESSES to read and correct; from a brief it is your
      answers with every default made explicit (--template prints an empty brief and the questions to answer; with
      --kind game the brief is a level: a scene two frames wide, a start, the ground as a cast: "slab" shape). Places
      are fractions of the scene, lengths fractions of the frame's shorter side: one plan builds at any --size.
      --sheet: the picture, the plan drawn over it and the blockout side by side · --blockout: the plan's first render
      (baked in Node, no browser). The blockout is FLAT by default: every shape a fill in its tone with the normal of
      its form kind, which is what a first pass is for (the masses, their tones, the planes, the light's layout).
      --forms paints it through the surface primitives instead (each material's pattern in its form's own u, v): a
      look at the plan's materials, heavy on a plan read from a picture, where every pattern is a guess (--flat is
      accepted and is the default). On the sheet the plan cell has the SCENE's proportions and each lamp's reach is a
      dotted ring. A scene larger than the frame: the blockout is ONE view of it, the plan's first view (the frame
      centred on its start); a white box in the plan cell marks it, and --cam <x> moves it (the camera's left edge, px
      of the scene). The problems plan-check would print are printed too, and after them the PLAN: lines.

  plan-check <plan.json>
      What a plan lacks or contradicts (missing: / invalid: / contradiction:), one line each. Exit 1 when there are any.
      Then what a plan that loads will still get wrong in the frame, as PLAN: lines (advice; they never change the
      exit code): the share of the first view each plane shows, ground in section over 12 % of the frame, a fill
      whose ambient is close to black, a shape moved by two rows, a figure under the height it reads at, and which
      named regions the first view of a scrolling scene holds.

  regions <render> [<ref>] --plan plan.json [--sheet out.png] [--view x,y,w,h] [--json]
      Every named region of the plan, the render against the reference: what the region is MADE OF, not its mean
      tone alone — edge direction (0 level, 90 upright), mark size (units: px as at a shorter side of 360), shade
      share, hairline share, edge density, L, hue — with the worst number and the PRIMITIVE that moves it (a form's
      pitch, a pattern's cell, a band cut, the key). Without <ref>: against what the plan says (tone, pattern cell).
      --sheet: per region, the whole of it and its middle at 4x, beside the reference's, worst first. --view: the
      part of the scene the render shows.
      Also prints whole shapes of one plan \`group\` that came out as twins. Exit 0 always: it is a look, not a gate.

  objects <img> [--json]
      With no plan: areas of the picture that repeat px for px at an offset (one object stamped several times).

  figure <shot.png> --box x,y,w,h [--state name]
      Do the px in the box stand off what is behind them in this one lit shot, part by part (the box is cut in
      three along its longer side)? Without the figure's own masks this is a HINT: it cannot tell the figure from
      another thing in the box. A page that reports its figures (actorBoxFrom) is judged with exact masks by
      shot.mjs --at, round.mjs and record.mjs: that verdict decides. One line per shot.

Unknown options are an error. Where the output is a positional (downsample quantize crop resize sheet frames),
--out <file> may be given instead; an output that is also an input is refused.

Exit codes: 0 ok, 1 bad arguments / unreadable input / ffmpeg missing for non-PNG input.
`;

const BOOL_FLAGS = new Set(['help', 'json', 'labels', 'label-path', 'neighbor', 'chroma', 'verbose', 'force', 'template', 'flat', 'forms']);


/**
 * Options each command accepts (anything else is an error: a stray flag must never be read as a positional: in
 * `sheet --out x.png a.png b.png` the first image must stay an input). `out` is accepted wherever the output is a positional:
 * it is moved into that position (OUT_POS = index of the output positional).
 */
const COMMAND_OPTS = {
  info: ['json'], grid: ['min', 'max', 'top', 'json'],
  downsample: ['scale', 'scale-y', 'mode', 'offset', 'inset', 'out'],
  palette: ['n', 'accents', 'out', 'swatch', 'seed', 'json'],
  quantize: ['palette', 'dither', 'strength', 'out'],
  crop: ['scale', 'out', 'rect'], resize: ['by', 'to', 'width', 'filter', 'out'],
  sheet: ['cols', 'cell', 'scale', 'width', 'labels', 'names', 'label-path', 'bg', 'pad', 'out', 'force'],
  frames: ['fps', 'every', 'scale', 'start', 'dur', 'neighbor', 'prefix', 'sheet', 'cols', 'cell', 'max', 'out'],
  stats: ['cols', 'rows', 'chroma', 'json'],
  compare: ['json', 'diff', 'size', 'fit'],
  plan: ['size', 'planes', 'out', 'sheet', 'blockout', 'brief', 'template', 'flat', 'forms', 'seed', 'cam', 'kind'], 'plan-check': [],
  regions: ['plan', 'sheet', 'view', 'json'], objects: ['json'], figure: ['box', 'state', 'json'],
};
const OUT_POS = { downsample: 1, quantize: 1, crop: 1, resize: 1, sheet: 0, frames: 1 };

/**
 * Reject unknown options; turn `--out f` into the output positional of commands whose output is positional.
 * @param {string} cmd @param {{ pos: string[], opt: Record<string, any> }} args
 */
function checkArgs(cmd, args) {
  const ok = new Set(['help', 'verbose', ...(COMMAND_OPTS[cmd] || [])]);
  for (const k of Object.keys(args.opt)) {
    if (!ok.has(k)) fail(`unknown option --${k} for "${cmd}" (accepted: ${[...ok].filter((o) => o !== 'help' && o !== 'verbose').map((o) => '--' + o).join(' ') || 'none'})`);
  }
  const at = OUT_POS[cmd];
  if (at !== undefined && args.opt.out !== undefined) {
    if (args.opt.out === true || args.opt.out === '') fail('--out needs a file name');
    args.pos.splice(at, 0, String(args.opt.out));
    delete args.opt.out;
  }
  // never write over an input
  if (at !== undefined) {
    const out = args.pos[at], ins = args.pos.filter((_, i) => i !== at && (cmd === 'sheet' || i === 0));
    if (out && ins.some((f) => path.resolve(f) === path.resolve(out))) fail(`output ${out} is also an input; refusing to overwrite it`);
    if (out && cmd !== 'frames' && !/\.png$/i.test(out)) fail(`output ${out} must be a .png file (the output is the ${at === 0 ? 'first' : 'second'} positional, or --out)`);
    if (cmd === 'sheet' && out) checkSheetOutput(out, ins, !!args.opt.force);
  }
}

/** PNG tEXt marker written into every sheet, so a later run may replace its own sheet but never another image. */
export const SHEET_MARK = { Software: 'pixelcore refkit sheet' };

/**
 * `sheet` takes the OUTPUT first. Refuse to write over an existing image that is not a sheet refkit made (the usual
 * cause: the output named last, so the first INPUT frame would be replaced), and refuse missing inputs.
 * @param {string} out @param {string[]} ins @param {boolean} force
 */
export function checkSheetOutput(out, ins, force) {
  const missing = ins.filter((f) => !fs.existsSync(f));
  if (missing.length) {
    const swapped = missing.length === 1 && missing[0] === ins[ins.length - 1] && fs.existsSync(out);
    fail(`sheet: input ${missing.join(', ')} does not exist${swapped ? ` — the OUTPUT goes first: refkit sheet ${missing[0]} ${[out, ...ins.slice(0, -1)].join(' ')}` : ''}`);
  }
  if (!force && fs.existsSync(out)) {
    let mark = {};
    try { mark = readPngText(fs.readFileSync(out)); } catch { /* unreadable: treat as not a sheet */ }
    if (mark.Software !== SHEET_MARK.Software) {
      fail(`sheet: ${out} exists and is not a sheet refkit made; refusing to overwrite it (the OUTPUT is the FIRST ` +
        `positional: refkit sheet <out.png> <img...>). Name a new output, or pass --force to replace it.`);
    }
  }
}

function parseArgs(argv) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') { opt.help = true; continue; }
    if (a.startsWith('--') && a.length > 2) {
      const eq = a.indexOf('=');
      const key = eq < 0 ? a.slice(2) : a.slice(2, eq);
      if (eq >= 0) opt[key] = a.slice(eq + 1);
      else if (BOOL_FLAGS.has(key)) opt[key] = true;
      else {
        if (i + 1 >= argv.length) fail(`option --${key} needs a value`);
        opt[key] = argv[++i];
      }
    } else pos.push(a);
  }
  return { pos, opt };
}

function fail(msg) {
  console.error(`refkit: ${msg}`);
  process.exit(1);
}
const num = (v, name, def) => {
  if (v === undefined) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) fail(`--${name} expects a number, got "${v}"`);
  return n;
};
const parseSize = (v, name) => {
  const m = /^(\d+)[x:,](\d+)$/i.exec(String(v));
  if (!m) fail(`--${name} expects WxH, got "${v}"`);
  return [Number(m[1]), Number(m[2])];
};
const need = (pos, n, usage) => { if (pos.length < n) fail(`usage: refkit ${usage}`); };
const pct = (v, d = 1) => (v * 100).toFixed(d) + '%';
const f1 = (v) => (v * 100).toFixed(1);

// ------------------------------------------------------------------ info

function meanColor(img) {
  const one = resizeBox(img, 1, 1);
  return [one.data[0], one.data[1], one.data[2]];
}

function uniqueColors(img) {
  const seen = new Uint8Array(1 << 21);
  let n = 0, minA = 255;
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    if (!(seen[k >> 3] & (1 << (k & 7)))) { seen[k >> 3] |= 1 << (k & 7); n++; }
    if (d[i + 3] < minA) minA = d[i + 3];
  }
  return { n, minA };
}

function cmdInfo({ pos, opt }) {
  need(pos, 1, 'info <img>');
  const img = loadImage(pos[0]);
  const st = lumaStats(imageToOklab(img));
  const mean = meanColor(img);
  const { n: uniq, minA } = uniqueColors(img);
  const res = {
    file: pos[0], width: img.width, height: img.height, aspect: +(img.width / img.height).toFixed(4),
    meanColor: toHex(mean), uniqueColors: uniq, hasAlpha: minA < 255, luminance: st,
  };
  if (opt.json) return console.log(JSON.stringify(res, null, 2));
  console.log(`${pos[0]}`);
  console.log(`  size          ${img.width} x ${img.height}  (aspect ${res.aspect}, ${(img.width * img.height / 1e6).toFixed(2)} MP)`);
  console.log(`  mean colour   ${res.meanColor}  rgb(${mean.join(', ')})`);
  console.log(`  unique cols   ${uniq}${minA < 255 ? `   (has alpha, min ${minA})` : ''}`);
  console.log(`  luminance L   mean ${f1(st.mean)}  p5 ${f1(st.p5)}  p25 ${f1(st.p25)}  p50 ${f1(st.p50)}  p75 ${f1(st.p75)}  p95 ${f1(st.p95)}  (x100)`);
  console.log(`  contrast      ${f1(st.contrast)} (p95-p5)`);
  console.log(`  chroma mean   ${f1(st.chromaMean)}`);
  console.log(`  dark share    ${pct(st.darkShare)} (L<0.2)   bright share ${pct(st.brightShare)} (L>0.8)`);
}

// ------------------------------------------------------------------ grid

function cmdGrid({ pos, opt }) {
  need(pos, 1, 'grid <img>');
  const img = loadImage(pos[0]);
  const res = analyzeGrid(img, { min: num(opt.min, 'min'), max: num(opt.max, 'max'), top: num(opt.top, 'top', 5) });
  if (opt.json) return console.log(JSON.stringify({ file: pos[0], ...res }, null, 2));
  const { rigid, local, runs, best } = res;
  console.log(`${pos[0]}  ${img.width} x ${img.height}`);
  console.log(`\n[1] rigid lattice test (edges phase-locked to one global grid): ${rigid.verdict.toUpperCase()}   noise floor ${rigid.noiseFloor.toFixed(3)}`);
  console.log('   #   scale  strength    snr   x-scale (str, coh)    y-scale (str, coh)    native res   note');
  rigid.candidates.forEach((c, i) => {
    const ax = (a) => `${a.scale.toFixed(3).padStart(7)} (${a.strength.toFixed(2)}, ${a.coherence.toFixed(2)})`;
    console.log(`  ${String(i + 1).padStart(2)} ${c.scale.toFixed(3).padStart(7)}  ${c.strength.toFixed(3).padStart(8)} ${c.snr.toFixed(1).padStart(6)}   ${ax(c.x)}   ${ax(c.y)}   ${`${c.native[0]}x${c.native[1]}`.padStart(10)}   ${c.note ?? ''}`);
  });
  console.log('      strength = share of edge energy locked to the lattice (1 = clean nearest-neighbour upscale, <0.1 = noise); coh = global/local coherence');
  if (local) {
    console.log(`\n[2] local cell size (${local.tiles} tiles of ${local.tile}px vote for their dominant period <= ${local.maxPeriod.toFixed(0)}px; chance support ~${pct(local.chance, 0)}):`);
    console.log('   #   scale   IQR            support   native res');
    local.clusters.forEach((c, i) => {
      console.log(`  ${String(i + 1).padStart(2)} ${c.scale.toFixed(2).padStart(7)}   ${`${c.lo.toFixed(2)} - ${c.hi.toFixed(2)}`.padEnd(13)}   ${pct(c.support, 0).padStart(7)}   ${`${c.native[0]}x${c.native[1]}`.padStart(10)}`);
    });
  }
  const fmtRuns = (list) => list.slice().sort((a, b) => b.share - a.share).slice(0, 8).map((e) => `${e.len}px ${pct(e.share, 0)}`).join('  ');
  console.log(`\n[3] edge-to-edge run lengths   mode ${runs.mode}px, single-cell mean ${runs.cellMean.toFixed(2)}px`);
  console.log(`      x: ${fmtRuns(runs.x)}`);
  console.log(`      y: ${fmtRuns(runs.y)}`);
  console.log('');
  if (best && best.kind === 'rigid') {
    console.log(`BEST: scale ${best.scale.toFixed(2)}  (x ${best.scaleX.toFixed(3)}, y ${best.scaleY.toFixed(3)})  -> native ~ ${best.native[0]} x ${best.native[1]}   confidence: ${best.confidence} (rigid lattice, strength ${best.strength.toFixed(2)}, snr ${best.snr.toFixed(1)})`);
    console.log(`      lattice offset x ${best.offset[0].toFixed(2)} px, y ${best.offset[1].toFixed(2)} px; coherence x ${best.coherence[0].toFixed(2)}, y ${best.coherence[1].toFixed(2)} (1 = one rigid grid over the whole image)`);
    console.log(`      next: node scripts/refkit.mjs downsample ${pos[0]} out.png --scale ${best.scale.toFixed(2)}`);
  } else if (best) {
    console.log(`BEST: scale ~${best.scale.toFixed(1)}  (IQR ${best.range[0].toFixed(2)} - ${best.range[1].toFixed(2)})  -> native ~ ${best.native[0]} x ${best.native[1]}  (width ${best.nativeRange[0]}..${best.nativeRange[1]})   confidence: ${best.confidence} (irregular lattice, ${pct(best.support, 0)} of local votes)`);
    console.log('      No rigid grid: cells have a typical size but drift / vary (usual for AI-generated pixel art). There is no exact native');
    console.log('      resolution; pick a target and resample, e.g.:');
    console.log(`      next: node scripts/refkit.mjs downsample ${pos[0]} out.png --scale ${best.scale.toFixed(1)}    (or --scale ${(Math.min(img.width, img.height) / 360).toFixed(2)} for a shorter side of 360)`);
  } else {
    console.log('BEST: no pixel lattice found (image is native-resolution, smooth/photographic, or too irregular).');
  }
}

// ------------------------------------------------------------------ downsample

function downsample(img, { sx, sy, mode = 'mode', ox = 0, oy = 0, inset = 0.15 }) {
  const { width: W, height: H, data: d } = img;
  const xs = ox >= sx / 2 ? ox - sx : ox, ys = oy >= sy / 2 ? oy - sy : oy;
  const nx = Math.max(1, Math.round((W - xs) / sx)), ny = Math.max(1, Math.round((H - ys) / sy));
  const out = createImage(nx, ny, [0, 0, 0, 255]);
  const span = (start, size, k, limit) => {
    const a = start + k * size, b = a + size, m = inset * size;
    let i0 = Math.ceil(a + m - 0.5), i1 = Math.floor(b - m - 0.5); // pixel centres inside [a+m, b-m]
    if (i1 < i0) i0 = i1 = Math.floor((a + b) / 2);
    i0 = Math.max(0, Math.min(limit - 1, i0)); i1 = Math.max(i0, Math.min(limit - 1, i1));
    return [i0, i1];
  };
  const xr = Array.from({ length: nx }, (_, i) => span(xs, sx, i, W));
  const yr = Array.from({ length: ny }, (_, j) => span(ys, sy, j, H));
  const cnt = new Uint16Array(32768), stamp = new Int32Array(32768).fill(-1);
  const acc = new Float64Array(32768 * 4);
  let err = 0, errN = 0;
  const med = [[], [], []];
  for (let j = 0; j < ny; j++) {
    const [y0, y1] = yr[j];
    for (let i = 0; i < nx; i++) {
      const [x0, x1] = xr[i];
      const cell = j * nx + i;
      let r = 0, g = 0, b = 0, a = 255;
      if (mode === 'center') {
        const p = (((y0 + y1) >> 1) * W + ((x0 + x1) >> 1)) * 4;
        r = d[p]; g = d[p + 1]; b = d[p + 2]; a = d[p + 3];
      } else if (mode === 'median') {
        med[0].length = med[1].length = med[2].length = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0, p = (y * W + x0) * 4; x <= x1; x++, p += 4) { med[0].push(d[p]); med[1].push(d[p + 1]); med[2].push(d[p + 2]); }
        const mid = med[0].length >> 1;
        r = med[0].sort((p, q) => p - q)[mid]; g = med[1].sort((p, q) => p - q)[mid]; b = med[2].sort((p, q) => p - q)[mid];
      } else {
        let bestKey = 0, bestCnt = 0;
        for (let y = y0; y <= y1; y++) {
          for (let x = x0, p = (y * W + x0) * 4; x <= x1; x++, p += 4) {
            const key = ((d[p] >> 3) << 10) | ((d[p + 1] >> 3) << 5) | (d[p + 2] >> 3);
            if (stamp[key] !== cell) { stamp[key] = cell; cnt[key] = 0; acc[key * 4] = acc[key * 4 + 1] = acc[key * 4 + 2] = acc[key * 4 + 3] = 0; }
            const c = ++cnt[key];
            acc[key * 4] += d[p]; acc[key * 4 + 1] += d[p + 1]; acc[key * 4 + 2] += d[p + 2]; acc[key * 4 + 3] += d[p + 3];
            if (c > bestCnt) { bestCnt = c; bestKey = key; }
          }
        }
        r = Math.round(acc[bestKey * 4] / bestCnt); g = Math.round(acc[bestKey * 4 + 1] / bestCnt); b = Math.round(acc[bestKey * 4 + 2] / bestCnt);
        a = Math.round(acc[bestKey * 4 + 3] / bestCnt);
      }
      const o = cell * 4;
      out.data[o] = r; out.data[o + 1] = g; out.data[o + 2] = b; out.data[o + 3] = a;
      // reconstruction error over the sampled block
      for (let y = y0; y <= y1; y++) for (let x = x0, p = (y * W + x0) * 4; x <= x1; x++, p += 4) { err += Math.abs(d[p] - r) + Math.abs(d[p + 1] - g) + Math.abs(d[p + 2] - b); errN += 3; }
    }
  }
  return { image: out, fitError: errN ? err / errN : 0, origin: [xs, ys] };
}

function cmdDownsample({ pos, opt }) {
  need(pos, 2, 'downsample <img> <out.png> --scale S [--mode mode|median|center]');
  const sx = num(opt.scale, 'scale');
  if (!(sx >= 1)) fail('downsample needs --scale S (>= 1), e.g. --scale 4.3  (run "refkit grid <img>" to estimate it)');
  const sy = num(opt['scale-y'], 'scale-y', sx);
  const mode = opt.mode ?? 'mode';
  if (!['mode', 'median', 'center'].includes(mode)) fail(`--mode must be mode|median|center, got "${mode}"`);
  const img = loadImage(pos[0]);
  let ox = 0, oy = 0, how = 'given';
  if (opt.offset === undefined || opt.offset === 'auto') {
    how = 'auto';
    const { ex, ey } = edgeProfiles(img);
    const px = phaseAt(ex, sx), py = phaseAt(ey, sy);
    if (px.strength > 0.05) ox = px.offset;
    if (py.strength > 0.05) oy = py.offset;
    if (px.strength <= 0.05 && py.strength <= 0.05) how = 'auto: no lattice lock, using 0,0';
  } else {
    const m = /^(-?[\d.]+),(-?[\d.]+)$/.exec(opt.offset);
    if (!m) fail('--offset expects auto or X,Y');
    ox = ((Number(m[1]) % sx) + sx) % sx; oy = ((Number(m[2]) % sy) + sy) % sy;
  }
  const res = downsample(img, { sx, sy, mode, ox, oy, inset: num(opt.inset, 'inset', 0.15) });
  saveImage(pos[1], res.image);
  console.log(`downsample ${img.width}x${img.height} -> ${res.image.width}x${res.image.height}  scale ${sx}${sy !== sx ? ` x ${sy}` : ''}  mode ${mode}  offset ${ox.toFixed(2)},${oy.toFixed(2)} (${how})`);
  console.log(`  fit error ${res.fitError.toFixed(2)} (mean |dRGB| per channel between each block and its chosen colour; lower = cleaner lattice fit)`);
  console.log(`  wrote ${pos[1]}`);
}

// ------------------------------------------------------------------ palette

function paletteSwatch(ramps, title) {
  const cw = 64, chh = 44, left = 78, pad = 6, top = 14, perRow = 12;
  const rows = [];
  for (const r of ramps) for (let i = 0; i < r.colors.length; i += perRow) rows.push({ ramp: r, first: i === 0, colors: r.colors.slice(i, i + perRow) });
  const cols = Math.max(...rows.map((r) => r.colors.length), 4);
  const img = createImage(left + cols * (cw + 2) + pad, top + rows.length * (chh + 4) + pad, '#15151a');
  drawText(img, pad, 4, title.slice(0, Math.floor((img.width - 2 * pad) / FONT_W)), '#9aa0aa');
  rows.forEach((row, ri) => {
    const y = top + ri * (chh + 4), r = row.ramp;
    if (row.first) {
      drawText(img, pad, y + 6, r.name, '#e6e6e6');
      drawText(img, pad, y + 18, pct(r.share), '#9aa0aa');
      if (r.hue !== null) drawText(img, pad, y + 30, `h${r.hue}`, '#6f7480');
    }
    row.colors.forEach((c, ci) => {
      const x = left + ci * (cw + 2);
      fillRect(img, x, y, cw, chh, c.rgb);
      const ink = c.lch[0] > 0.6 ? '#000000' : '#ffffff';
      drawText(img, x + (cw - textWidth(c.hex)) / 2, y + 10, c.hex, ink);
      const s = (c.accent ? '*' : '') + pct(c.share, c.share < 0.001 ? 2 : 1);
      drawText(img, x + (cw - textWidth(s)) / 2, y + 24, s, ink);
    });
  });
  return img;
}

function cmdPalette({ pos, opt }) {
  need(pos, 1, 'palette <img> [--n 32] [--out palette.json] [--swatch swatch.png]');
  const n = num(opt.n, 'n', 32), seed = num(opt.seed, 'seed', 1);
  const img = loadImage(pos[0]);
  const accents = num(opt.accents, 'accents', 0);
  const colors = extractPalette(img, n, { seed, accents });
  const ramps = buildRamps(colors);
  const round = (c) => ({
    hex: c.hex, rgb: c.rgb, share: +c.share.toFixed(5), ramp: c.ramp, ...(c.accent ? { accent: true } : {}),
    oklab: c.oklab.map((v) => +v.toFixed(4)), lch: [+c.lch[0].toFixed(4), +c.lch[1].toFixed(4), +c.lch[2].toFixed(1)],
  });
  const json = {
    source: pos[0], n: colors.length, seed, method: 'k-means++ / Lloyd in Oklab',
    colors: colors.map(round),
    ramps: ramps.map((r) => ({ name: r.name, hue: r.hue, share: +r.share.toFixed(5), colors: r.colors.map((c) => c.hex) })),
  };
  if (opt.out) { fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true }); fs.writeFileSync(opt.out, JSON.stringify(json, null, 2) + '\n'); }
  if (opt.swatch) saveImage(opt.swatch, paletteSwatch(ramps, `${path.basename(pos[0])}  ${colors.length} colours`));
  if (opt.json) return console.log(JSON.stringify(json, null, 2));
  console.log(`palette of ${pos[0]}: ${colors.length} colours (k-means in Oklab, seed ${seed})`);
  console.log('ramps (dark -> light):');
  for (const r of ramps) {
    console.log(`  ${r.name.padEnd(9)} ${pct(r.share).padStart(6)}${r.hue === null ? '       ' : `  h${String(r.hue).padStart(3)} `} ${r.colors.map((c) => c.hex).join(' ')}`);
  }
  console.log('by share:');
  console.log('   #  hex      share    L     C     h   ramp');
  colors.forEach((c, i) => {
    console.log(`  ${String(i + 1).padStart(2)}  ${c.hex}  ${pct(c.share, c.share < 0.001 ? 2 : 1).padStart(5)}  ${f1(c.lch[0]).padStart(4)}  ${f1(c.lch[1]).padStart(4)}  ${c.lch[1] < 0.005 ? '  -' : String(Math.round(c.lch[2])).padStart(3)}   ${c.ramp}${c.accent ? '  (accent)' : ''}`);
  });
  if (opt.out) console.log(`wrote ${opt.out}`);
  if (opt.swatch) console.log(`wrote ${opt.swatch}`);
}

// ------------------------------------------------------------------ quantize

function cmdQuantize({ pos, opt }) {
  need(pos, 2, 'quantize <img> <out.png> --palette palette.json [--dither none|bayer2|bayer4|bayer8]');
  if (!opt.palette) fail('quantize needs --palette <file>');
  const palette = parsePalette(fs.readFileSync(opt.palette, 'utf8'));
  const img = loadImage(pos[0]);
  const dither = opt.dither ?? 'none';
  if (!['none', 'bayer2', 'bayer4', 'bayer8'].includes(dither)) fail(`--dither must be none|bayer2|bayer4|bayer8, got "${dither}"`);
  const { image, counts } = quantizeImage(img, palette, { dither, strength: num(opt.strength, 'strength', 1) });
  saveImage(pos[1], image);
  const used = [...counts].filter((c) => c > 0).length;
  // mean dE between source and result
  const a = imageToOklab(img.width * img.height > 400000 ? resizeNearest(img, Math.round(img.width / 2), Math.round(img.height / 2)) : img);
  const b = imageToOklab(img.width * img.height > 400000 ? resizeNearest(image, Math.round(img.width / 2), Math.round(img.height / 2)) : image);
  let de = 0;
  for (let i = 0; i < a.length; i += 3) de += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]);
  console.log(`quantize ${pos[0]} -> ${pos[1]}  ${palette.length} palette colours (${used} used)  dither ${dither}  mean dE ${(de / (a.length / 3) * 100).toFixed(2)}`);
}

// ------------------------------------------------------------------ crop / resize

function cmdCrop({ pos, opt }) {
  let x, y, w, h;
  if (opt.rect !== undefined) {                     // --rect x,y,w,h (the same rect shape record.mjs --crop takes)
    need(pos, 2, 'crop <img> <out.png> --rect x,y,w,h [--scale N]');
    const r = String(opt.rect).split(/[\s,]+/).map(Number);
    if (r.length !== 4 || !r.every(Number.isFinite)) fail(`--rect expects x,y,w,h (e.g. 120,80,200,100), got "${opt.rect}"`);
    [x, y, w, h] = r;
  } else {
    need(pos, 6, 'crop <img> <out.png> <x> <y> <w> <h> [--scale N]   (or --rect x,y,w,h)');
    [x, y, w, h] = pos.slice(2, 6).map((v, i) => num(v, ['x', 'y', 'w', 'h'][i]));
  }
  const img = loadImage(pos[0]);
  let out = crop(img, x, y, w, h);
  const s = num(opt.scale, 'scale', 1);
  if (s !== 1) out = resizeNearest(out, out.width * s, out.height * s);
  saveImage(pos[1], out);
  console.log(`crop ${pos[0]} [${x},${y} ${w}x${h}]${s !== 1 ? ` x${s}` : ''} -> ${pos[1]} (${out.width}x${out.height})`);
}

function cmdResize({ pos, opt }) {
  need(pos, 2, 'resize <img> <out.png> (--by F | --to WxH | --width W) [--filter nearest|box]');
  const img = loadImage(pos[0]);
  let w, h;
  if (opt.to) [w, h] = parseSize(opt.to, 'to');
  else if (opt.width) { w = num(opt.width, 'width'); h = Math.round((img.height * w) / img.width); }
  else if (opt.by) { const f = num(opt.by, 'by'); w = Math.round(img.width * f); h = Math.round(img.height * f); }
  else fail('resize needs --by F, --to WxH or --width W');
  const filter = opt.filter ?? (w >= img.width && h >= img.height ? 'nearest' : 'box');
  if (!['nearest', 'box'].includes(filter)) fail('--filter must be nearest|box');
  const out = filter === 'nearest' ? resizeNearest(img, w, h) : resizeBox(img, w, h);
  saveImage(pos[1], out);
  console.log(`resize ${pos[0]} ${img.width}x${img.height} -> ${pos[1]} ${out.width}x${out.height} (${filter})`);
}

// ------------------------------------------------------------------ sheet

/**
 * A labelled grid of images. `linear: false` averages a reduced cell in sRGB (what a browser or viewer shows when it
 * scales a frame down); the default averages in linear light, which makes dithered bright-on-dark px look brighter.
 * @param {any[]} items @param {{ cols?: number, cell?: [number, number], labels?: boolean, bg?: string, pad?: number, linear?: boolean }} [o]
 */
function makeSheet(items, { cols, cell, labels = false, bg = '#111', pad = 6, linear = true } = {}) {
  const n = items.length;
  if (!n) fail('sheet: no images');
  // no cell given: the FIRST image's own aspect at the area of 320 x 180 (which it is for a 16:9 image)
  if (!cell) { let first = null; try { first = items[0].img ?? loadImage(items[0].path); } catch { first = null; } cell = first ? areaSize(first.width, first.height) : [320, 180]; }
  cols = Math.max(1, Math.min(n, cols || Math.ceil(Math.sqrt(n))));
  const rows = Math.ceil(n / cols);
  const [cw, ch] = cell;
  const labelH = labels ? FONT_H + 3 : 0;
  const sheet = createImage(pad + cols * (cw + pad), pad + rows * (ch + labelH + pad), bg);
  const bgc = parseColor(bg);
  const bgL = rgbToOklab(bgc[0], bgc[1], bgc[2])[0];
  const ink = bgL > 0.6 ? '#202020' : '#d8d8d8';
  const cellBg = bgL > 0.6 ? [0, 0, 0, 18] : [255, 255, 255, 10];
  const maxChars = Math.floor(cw / FONT_W);
  items.forEach((it, i) => {
    const x = pad + (i % cols) * (cw + pad), y = pad + Math.floor(i / cols) * (ch + labelH + pad);
    blit(sheet, createImage(cw, ch, cellBg), x, y, { blend: true });
    let img;
    try { img = it.img ?? loadImage(it.path); } catch (e) {
      drawText(sheet, x + 4, y + 4, 'LOAD ERROR', '#ff5050');
      console.error(`sheet: ${e.message}`);
    }
    if (img) {
      const fit = fitImage(img, cw, ch, { linear });
      blit(sheet, fit, x + ((cw - fit.width) >> 1), y + ((ch - fit.height) >> 1), { blend: true });
    }
    if (labels) {
      let label = it.label ?? '';
      if (img && it.dims !== false) label += ` ${img.width}x${img.height}`;
      if (label.length > maxChars) label = '..' + label.slice(label.length - maxChars + 2);
      drawText(sheet, x, y + ch + 2, label, ink);
    }
  });
  return sheet;
}

function cmdSheet({ pos, opt }) {
  need(pos, 2, 'sheet <out.png> <img...> [--cols N] [--cell WxH] [--labels] [--bg #111]');
  const [out, ...files] = pos;
  const names = opt.names ? String(opt.names).split(',').map((x) => x.trim()) : null;
  if (names && names.length !== files.length) fail(`sheet: --names has ${names.length} label(s) for ${files.length} image(s)`);
  const labelOf = (/** @type {string} */ f, /** @type {number} */ i) => names ? names[i]
    : opt['label-path'] ? path.join(path.basename(path.dirname(path.resolve(f))), path.basename(f)) : path.basename(f);
  const given = [opt.cell, opt.scale, opt.width].filter((v) => v !== undefined).length;
  if (given > 1) fail('sheet: give one of --cell, --scale, --width');
  const pad = num(opt.pad, 'pad', 6);
  let cols = num(opt.cols, 'cols');
  /** @type {[number, number]} */
  let cell = [320, 180];
  if (opt.cell) cell = parseSize(opt.cell, 'cell');
  else if (opt.scale === undefined && opt.width === undefined) {
    // the default: the first image's own aspect at the area of 320 x 180 (320 x 180 for 16:9, 180 x 320 upright)
    const first = loadImage(files[0]);
    cell = areaSize(first.width, first.height);
  }
  else if (opt.scale !== undefined || opt.width !== undefined) {
    const first = loadImage(files[0]);
    if (opt.scale !== undefined) {
      const k = num(opt.scale, 'scale');
      if (!(k > 0)) fail('sheet: --scale must be > 0');
      cell = [Math.max(1, Math.round(first.width * k)), Math.max(1, Math.round(first.height * k))];
    } else {
      const W = num(opt.width, 'width');
      const c = Math.max(1, Math.min(files.length, cols || Math.ceil(Math.sqrt(files.length))));
      cols = c;
      const cw = Math.floor((W - pad * (c + 1)) / c);
      if (cw < 8) fail(`sheet: --width ${W} leaves cells ${cw} px wide`);
      cell = [cw, Math.max(1, Math.round(cw * first.height / first.width))];
    }
  }
  const sheet = makeSheet(files.map((f, i) => ({ path: f, label: labelOf(f, i) })), {
    cols, cell, labels: !!opt.labels || !!names || !!opt['label-path'], bg: opt.bg ?? '#111', pad,
  });
  saveImage(out, sheet, { text: SHEET_MARK });
  console.log(`sheet ${out}  ${sheet.width}x${sheet.height}  (${files.length} images, cell ${cell[0]}x${cell[1]}${!given ? ' default: --scale 1 for 1:1 pixels' : ''})`);
}

// ------------------------------------------------------------------ frames

function cmdFrames({ pos, opt }) {
  need(pos, 2, 'frames <video> <outdir> [--fps N] [--scale W:H] [--start s] [--dur s] [--sheet out.png]');
  const [video, outdir] = pos;
  if (!fs.existsSync(video)) fail(`no such file: ${video}`);
  fs.mkdirSync(outdir, { recursive: true });
  const prefix = opt.prefix ?? 'frame_';
  for (const f of fs.readdirSync(outdir)) if (f.startsWith(prefix) && /^\d+\.png$/.test(f.slice(prefix.length))) fs.rmSync(path.join(outdir, f));
  const vf = [];
  const fps = num(opt.fps, 'fps');
  const every = opt.every !== undefined ? Math.round(num(opt.every, 'every')) : 1;
  if (!(every >= 1)) fail('frames: --every must be a whole number >= 1');
  if (fps) vf.push(`fps=${fps}`);
  if (every > 1) vf.push(`select=not(mod(n\\,${every}))`);   // keep frame 0, every, 2·every, ... (after --fps)
  if (opt.scale) vf.push(`scale=${String(opt.scale).replace('x', ':')}:flags=${opt.neighbor ? 'neighbor' : 'lanczos'}`);
  const args = ['-v', 'error', '-nostdin', '-y'];
  if (opt.start !== undefined) args.push('-ss', String(num(opt.start, 'start')));
  if (opt.dur !== undefined) args.push('-t', String(num(opt.dur, 'dur')));
  args.push('-i', video);
  if (vf.length) args.push('-vf', vf.join(','));
  args.push('-fps_mode', 'passthrough', '-start_number', '0', path.join(outdir, `${prefix}%04d.png`));
  try {
    execFileSync(ffmpegBin() || 'ffmpeg', args, { stdio: ['ignore', 'inherit', 'pipe'] });
  } catch (e) {
    fail(`ffmpeg failed: ${String(e.stderr || e.message).trim()}`);
  }
  const frames = fs.readdirSync(outdir).filter((f) => f.startsWith(prefix) && f.endsWith('.png')).sort();
  console.log(`frames: ${frames.length} PNG frames in ${outdir} (${prefix}0000.png ..)${fps ? ` at ${fps} fps` : ''}${every > 1 ? `, every ${every}th` : ''}`);
  if (opt.sheet && frames.length) {
    const max = num(opt.max, 'max', 48);
    let pick = frames.map((f, i) => ({ f, i }));
    if (pick.length > max) pick = Array.from({ length: max }, (_, k) => pick[Math.round((k * (frames.length - 1)) / (max - 1))]);
    const t0 = num(opt.start, 'start', 0);
    const items = pick.map(({ f, i }) => ({
      path: path.join(outdir, f), dims: false,
      label: fps ? `#${i * every} ${(t0 + (i * every) / fps).toFixed(2)}s` : `#${i * every}`,
    }));
    const sheet = makeSheet(items, { cols: num(opt.cols, 'cols'), cell: opt.cell ? parseSize(opt.cell, 'cell') : undefined, labels: true, bg: opt.bg ?? '#111' });
    saveImage(opt.sheet, sheet, { text: SHEET_MARK });
    console.log(`sheet ${opt.sheet}  ${sheet.width}x${sheet.height}  (${items.length} of ${frames.length} frames)`);
  }
}

// ------------------------------------------------------------------ stats

function cmdStats({ pos, opt }) {
  need(pos, 1, 'stats <img> [--cols 16 --rows 9]');
  const cols = num(opt.cols, 'cols', 16), rows = num(opt.rows, 'rows', 9);
  const img = loadImage(pos[0]);
  const cells = resizeBox(img, cols, rows);
  const lab = imageToOklab(cells);
  const lum = [], hex = [], chroma = [];
  for (let r = 0; r < rows; r++) {
    lum.push([]); hex.push([]); chroma.push([]);
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      lum[r].push(Math.max(0, Math.min(99, Math.round(lab[i * 3] * 100))));
      chroma[r].push(Math.min(99, Math.round(Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]) * 100)));
      hex[r].push(toHex(cells.data[i * 4], cells.data[i * 4 + 1], cells.data[i * 4 + 2]).slice(1));
    }
  }
  if (opt.json) return console.log(JSON.stringify({ file: pos[0], width: img.width, height: img.height, cols, rows, luminance: lum, chroma, color: hex }, null, 2));
  const p2 = (v) => String(v).padStart(2, '0');
  console.log(`${pos[0]}  ${img.width}x${img.height}  grid ${cols}x${rows} (cell ~${Math.round(img.width / cols)}x${Math.round(img.height / rows)} px)`);
  console.log('\nmean luminance per cell (Oklab L x100, 00 = black .. 99 = white):');
  console.log('     ' + Array.from({ length: cols }, (_, c) => String(c).padStart(2)).join(' '));
  lum.forEach((row, r) => console.log(`  ${String(r).padStart(2)} ` + row.map(p2).join(' ') + `   | row mean ${p2(Math.round(row.reduce((s, v) => s + v, 0) / cols))}`));
  const colMeans = Array.from({ length: cols }, (_, c) => Math.round(lum.reduce((s, row) => s + row[c], 0) / rows));
  console.log('  -- ' + colMeans.map(p2).join(' ') + '   (column means)');
  if (opt.chroma) {
    console.log('\nmean chroma per cell (Oklab C x100, 00 = grey; >15 = vivid):');
    chroma.forEach((row, r) => console.log(`  ${String(r).padStart(2)} ` + row.map(p2).join(' ')));
  }
  console.log('\nmean colour per cell (rrggbb):');
  hex.forEach((row, r) => console.log(`  ${String(r).padStart(2)} ` + row.join(' ')));
}

// ------------------------------------------------------------------ compare

function cropToAspect(img, aspect) {
  const cur = img.width / img.height;
  if (Math.abs(cur - aspect) < 1e-3) return img;
  if (cur > aspect) { const w = Math.round(img.height * aspect); return crop(img, (img.width - w) >> 1, 0, w, img.height); }
  const h = Math.round(img.width / aspect);
  return crop(img, 0, (img.height - h) >> 1, img.width, h);
}

const HB = { L: 8, A: 10, B: 10, range: 0.35 };
function oklabHistogram(lab) {
  // soft (trilinear) binning so near-identical colours in neighbouring bins still overlap
  const h = new Float64Array(HB.L * HB.A * HB.B);
  const n = lab.length / 3;
  for (let i = 0; i < n; i++) {
    const fl = Math.max(0, Math.min(HB.L - 1.001, lab[i * 3] * HB.L - 0.5));
    const fa = Math.max(0, Math.min(HB.A - 1.001, ((lab[i * 3 + 1] + HB.range) / (2 * HB.range)) * HB.A - 0.5));
    const fb = Math.max(0, Math.min(HB.B - 1.001, ((lab[i * 3 + 2] + HB.range) / (2 * HB.range)) * HB.B - 0.5));
    const l0 = fl | 0, a0 = fa | 0, b0 = fb | 0;
    const tl = fl - l0, ta = fa - a0, tb = fb - b0;
    for (let dl = 0; dl < 2; dl++) for (let da = 0; da < 2; da++) for (let db = 0; db < 2; db++) {
      h[((l0 + dl) * HB.A + a0 + da) * HB.B + b0 + db] += (dl ? tl : 1 - tl) * (da ? ta : 1 - ta) * (db ? tb : 1 - tb);
    }
  }
  for (let i = 0; i < h.length; i++) h[i] /= n;
  return h;
}

function edgeDensity(img) {
  // at a shorter side of 360 px, any aspect (640 x 360 for a 16:9 picture of any size)
  const [w, h] = unitSize(img.width, img.height);
  const norm = img.width === w ? img : img.width > w ? resizeBox(img, w, h) : resizeNearest(img, w, h);
  const lab = imageToOklab(norm);
  const L = (x, y) => lab[(y * w + x) * 3];
  let sum = 0;
  for (let y = 1; y < norm.height - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const gx = L(x + 1, y - 1) + 2 * L(x + 1, y) + L(x + 1, y + 1) - L(x - 1, y - 1) - 2 * L(x - 1, y) - L(x - 1, y + 1);
      const gy = L(x - 1, y + 1) + 2 * L(x, y + 1) + L(x + 1, y + 1) - L(x - 1, y - 1) - 2 * L(x, y - 1) - L(x + 1, y - 1);
      sum += Math.hypot(gx, gy);
    }
  }
  return sum / ((w - 2) * (norm.height - 2));
}

function meanSaturation(img) {
  const d = img.data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) {
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    s += mx ? (mx - mn) / mx : 0;
  }
  return s / (d.length / 4);
}

function describe(img, [w, h], grid = [64, 36]) {
  const small = resizeBox(img, w, h);
  const lab = imageToOklab(small);
  return {
    src: img, small, lab,
    grid: imageToOklab(resizeBox(img, grid[0], grid[1])),
    lum: lumaStats(lab),
    sat: meanSaturation(small),
    palette: extractPalette(small, 16, { seed: 1 }),
    hist: oklabHistogram(lab),
    edge: edgeDensity(img),
  };
}

function paletteDistance(pa, pb) {
  const dir = (p, q) => {
    let sum = 0, wsum = 0;
    for (const c of p) {
      let best = Infinity;
      for (const e of q) best = Math.min(best, Math.hypot(c.oklab[0] - e.oklab[0], c.oklab[1] - e.oklab[1], c.oklab[2] - e.oklab[2]));
      sum += best * c.share; wsum += c.share;
    }
    return wsum ? sum / wsum : 0;
  };
  return 0.5 * (dir(pa, pb) + dir(pb, pa));
}

const HEAT = [[0, 0, 4], [59, 15, 112], [182, 54, 121], [251, 136, 97], [252, 253, 191]];
function heatColor(t) {
  t = Math.max(0, Math.min(1, t)) * (HEAT.length - 1);
  const i = Math.min(HEAT.length - 2, t | 0), f = t - i;
  return [0, 1, 2].map((k) => Math.round(HEAT[i][k] + (HEAT[i + 1][k] - HEAT[i][k]) * f));
}

/** The default compare size for a picture: its own aspect at the area of 320 x 180 (which it is for 16:9). */
export function compareSize(img) { return areaSize(img.width, img.height); }

export function compareImages(imgA, imgB, { size, fit = 'stretch' } = {}) {
  size = size ?? compareSize(imgA);
  if (fit === 'crop') { const asp = size[0] / size[1]; imgA = cropToAspect(imgA, asp); imgB = cropToAspect(imgB, asp); }
  // the layout grid follows the compared aspect: 64 x 36 at 16:9, 36 x 64 upright, 48 x 48 square
  const grid = gridFor(size[0], size[1]);
  const A = describe(imgA, size, grid), B = describe(imgB, size, grid);
  let layout = 0;
  for (let i = 0; i < A.grid.length; i += 3) layout += Math.hypot(A.grid[i] - B.grid[i], A.grid[i + 1] - B.grid[i + 1], A.grid[i + 2] - B.grid[i + 2]);
  const layoutDE = (layout / (A.grid.length / 3)) * 100;
  const paletteDE = paletteDistance(A.palette, B.palette) * 100;
  let histOverlap = 0;
  for (let i = 0; i < A.hist.length; i++) histOverlap += Math.min(A.hist[i], B.hist[i]);
  const keys = ['mean', 'p5', 'p25', 'p50', 'p75', 'p95'];
  const lumDiff = keys.reduce((s, k) => s + Math.abs(A.lum[k] - B.lum[k]), 0) / keys.length;
  const ratio = (a, b) => (Math.max(a, b) < 1e-6 ? 1 : Math.min(a, b) / Math.max(a, b));
  const chromaSim = Math.max(A.lum.chromaMean, B.lum.chromaMean) < 0.01 ? 1 : ratio(A.lum.chromaMean, B.lum.chromaMean);
  const detailSim = ratio(A.edge, B.edge);
  const toneDiff = Math.abs(A.lum.darkShare - B.lum.darkShare) + Math.abs(A.lum.brightShare - B.lum.brightShare);
  const parts = {
    layout: Math.max(0, 1 - layoutDE / 25),
    palette: Math.max(0, 1 - paletteDE / 12),
    hist: histOverlap,
    luminance: Math.max(0, 1 - lumDiff / 0.2),
    chroma: chromaSim,
    detail: detailSim,
    tone: Math.max(0, 1 - toneDiff / 0.5),
  };
  const weights = { layout: 0.3, palette: 0.2, hist: 0.1, luminance: 0.15, chroma: 0.1, detail: 0.1, tone: 0.05 };
  let score = 0;
  for (const k of Object.keys(weights)) score += weights[k] * parts[k];
  const r4 = (v) => +v.toFixed(4);
  const side = (S) => ({
    luminance: { mean: r4(S.lum.mean), p5: S.lum.p5, p25: S.lum.p25, p50: S.lum.p50, p75: S.lum.p75, p95: S.lum.p95, contrast: r4(S.lum.contrast) },
    chromaMean: r4(S.lum.chromaMean), saturationMean: r4(S.sat), edgeDensity: r4(S.edge),
    darkShare: r4(S.lum.darkShare), brightShare: r4(S.lum.brightShare),
    palette: S.palette.map((c) => ({ hex: c.hex, share: +c.share.toFixed(4) })),
  });
  return {
    score: +(score * 100).toFixed(1), layoutDE, paletteDE, histOverlap, lumDiff, subscores: parts, weights,
    a: side(A), b: side(B), _A: A, _B: B, size, grid,
  };
}

function diffImage(res, nameA, nameB) {
  const [w, h] = res.size;
  // panels: 480 px on the picture's LONGER side (so an upright picture is not 480 wide and 850 tall)
  const pk = 480 / Math.max(w, h), pw = Math.max(120, Math.round(w * pk)), ph = Math.max(8, Math.round(h * pk)), pad = 6, top = 14;
  const out = createImage(pad + 3 * (pw + pad), top + ph + pad + 12, '#111');
  const heat = createImage(w, h);
  const A = res._A.lab, B = res._B.lab;
  for (let i = 0; i < w * h; i++) {
    const de = Math.hypot(A[i * 3] - B[i * 3], A[i * 3 + 1] - B[i * 3 + 1], A[i * 3 + 2] - B[i * 3 + 2]);
    const [r, g, b] = heatColor(de / 0.3);
    heat.data[i * 4] = r; heat.data[i * 4 + 1] = g; heat.data[i * 4 + 2] = b; heat.data[i * 4 + 3] = 255;
  }
  const panel = (img) => (img.width >= pw ? resizeBox(img, pw, ph) : resizeNearest(img, pw, ph));
  const panels = [[panel(res._A.src), `A ${nameA}`], [panel(res._B.src), `B ${nameB}`], [resizeNearest(heat, pw, ph), `dE heat-map (0..30+)  score ${res.score}`]];
  panels.forEach(([img, label], i) => {
    const x = pad + i * (pw + pad);
    blit(out, img, x, top);
    drawText(out, x, 3, label.slice(0, Math.floor(pw / FONT_W)), '#d8d8d8');
  });
  // legend ramp under the heat-map
  const lx = pad + 2 * (pw + pad), ly = top + ph + 3;
  for (let x = 0; x < pw; x++) fillRect(out, lx + x, ly, 1, 6, heatColor(x / (pw - 1)));
  drawText(out, pad, ly, `layout dE ${res.layoutDE.toFixed(1)}  palette dE ${res.paletteDE.toFixed(1)}  hist ${res.histOverlap.toFixed(2)}`, '#9aa0aa');
  return out;
}

function cmdCompare({ pos, opt }) {
  need(pos, 2, 'compare <a> <b> [--json] [--diff out.png]');
  const fit = opt.fit ?? 'stretch';
  if (!['stretch', 'crop'].includes(fit)) fail('--fit must be stretch|crop');
  const a = loadImage(pos[0]), b = loadImage(pos[1]);
  const size = opt.size ? parseSize(opt.size, 'size') : compareSize(a);
  const res = compareImages(a, b, { size, fit });
  if (opt.diff) saveImage(opt.diff, diffImage(res, path.basename(pos[0]), path.basename(pos[1])));
  const pub = { a: { file: pos[0], width: a.width, height: a.height, ...res.a }, b: { file: pos[1], width: b.width, height: b.height, ...res.b } };
  const jsonOut = {
    score: res.score, layoutDE: +res.layoutDE.toFixed(3), paletteDE: +res.paletteDE.toFixed(3), histOverlap: +res.histOverlap.toFixed(4),
    lumDiff: +res.lumDiff.toFixed(4), subscores: Object.fromEntries(Object.entries(res.subscores).map(([k, v]) => [k, +v.toFixed(4)])),
    weights: res.weights, ...pub,
  };
  if (opt.json) return console.log(JSON.stringify(jsonOut, null, 2));
  const row = (label, fa, fb, extra = '') => console.log(`  ${label.padEnd(22)} ${String(fa).padStart(8)} ${String(fb).padStart(8)}   ${extra}`);
  console.log(`A: ${pos[0]} (${a.width}x${a.height})`);
  console.log(`B: ${pos[1]} (${b.width}x${b.height})`);
  console.log(`\nSIMILARITY SCORE  ${res.score} / 100`);
  console.log('\n  subscore (weight)        value   detail');
  const sub = res.subscores, w = res.weights;
  const line = (k, detail) => console.log(`  ${`${k} (${w[k]})`.padEnd(22)} ${sub[k].toFixed(3).padStart(7)}   ${detail}`);
  line('layout', `mean dE over ${res.grid[0]}x${res.grid[1]} grid = ${res.layoutDE.toFixed(2)}`);
  line('palette', `16-colour palette distance dE = ${res.paletteDE.toFixed(2)}`);
  line('hist', `Oklab histogram intersection = ${res.histOverlap.toFixed(3)}`);
  line('luminance', `mean |dL| over mean+percentiles = ${(res.lumDiff * 100).toFixed(2)}`);
  line('chroma', 'min/max ratio of mean chroma');
  line('detail', 'min/max ratio of edge density');
  line('tone', '|d dark share| + |d bright share|');
  console.log('\n  metric                        A        B');
  for (const k of ['mean', 'p5', 'p25', 'p50', 'p75', 'p95']) row(`L ${k}`, f1(res.a.luminance[k]), f1(res.b.luminance[k]));
  row('contrast (p95-p5)', f1(res.a.luminance.contrast), f1(res.b.luminance.contrast));
  row('chroma mean', f1(res.a.chromaMean), f1(res.b.chromaMean));
  row('saturation mean (HSV)', f1(res.a.saturationMean), f1(res.b.saturationMean));
  row('edge density (x100)', f1(res.a.edgeDensity), f1(res.b.edgeDensity), 'Sobel |grad L| mean @ shorter side 360');
  row('dark share (L<0.2)', pct(res.a.darkShare), pct(res.b.darkShare));
  row('bright share (L>0.8)', pct(res.a.brightShare), pct(res.b.brightShare));
  console.log(`\n  palette A: ${res.a.palette.slice(0, 8).map((c) => c.hex).join(' ')}`);
  console.log(`  palette B: ${res.b.palette.slice(0, 8).map((c) => c.hex).join(' ')}`);
  if (opt.diff) console.log(`\nwrote ${opt.diff}`);
}

// ------------------------------------------------------------------ plan, regions, objects, figure

async function cmdPlan({ pos, opt }) {
  const P = await import('./lib/plan.mjs');
  const size = opt.size ? parseSize(opt.size, 'size') : undefined;
  if (opt.template) {   // colours as "#rrggbb" text (a brief accepts it; JSON has no 0x…)
    const hex = (/** @type {string} */ k, /** @type {any} */ v) => ((k === 'tone' || k === 'color') && Number.isInteger(v) ? `#${v.toString(16).padStart(6, '0')}` : v);
    console.log(JSON.stringify(P.planTemplate(size, String(opt.kind ?? '')), hex, 2));
    return;
  }
  let plan, picture = null;
  if (opt.brief) plan = P.planFromBrief(JSON.parse(fs.readFileSync(opt.brief, 'utf8')), { size, seed: opt.seed !== undefined ? num(opt.seed, 'seed') : undefined });
  else {
    if (!pos[0]) fail('plan: give a picture, or --brief <file>, or --template');
    picture = loadImage(pos[0]);
    plan = P.planFromImage(picture, { size, planes: opt.planes !== undefined ? num(opt.planes, 'planes') : undefined, seed: opt.seed !== undefined ? num(opt.seed, 'seed') : undefined, name: path.basename(pos[0]) });
  }
  const problems = P.validatePlan(plan);
  if (opt.out) { fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true }); fs.writeFileSync(opt.out, JSON.stringify(plan, null, 1) + '\n'); }
  console.log(`plan: ${plan.size.join('x')} · planes ${plan.planes.map((p) => `${p.name} ${p.value ? p.value.join('-') : '?'}`).join(', ')} · ${plan.shapes.length} shapes · ${Object.keys(plan.palette.ramps).length} ramps, ${new Set(plan.palette.colors).size} colours`);
  const k = plan.light.key;
  console.log(`light: key from ${k.azimuth} deg, elevation ${k.elevation}${k.behind ? ', behind the scene' : ''} · haze ${Math.round(plan.light.haze.from * 100)}-${Math.round(plan.light.haze.to * 100)} % · ${plan.light.lamps.length} lamp(s) · ${plan.light.mirrors.length} mirror(s) · ${plan.motion.length} thing(s) that would move`);
  for (const n of plan.notes || []) console.log(`note: ${n}`);
  for (const pr of problems) console.log(pr);
  if (!problems.some((x) => x.startsWith('invalid: '))) for (const n of P.planNotes(plan)) console.log(n);
  if (opt.cam !== undefined && !(opt.sheet || opt.blockout)) fail('plan: --cam moves the view of --blockout and --sheet; give one of them');
  if (opt.sheet || opt.blockout) {
    let image = null, cam = null;
    if (problems.some((x) => /^(invalid|contradiction): |^missing: (size|planes|a play plane)/.test(x)) && !plan.planes.some((p) => p.depth === 0)) console.log('blockout: not rendered, the plan does not load (see the lines above)');
    else {
      if (opt.forms && opt.flat) fail('plan: give --forms or --flat, not both (flat is the default)');
      const r = await P.renderBlockout(plan, { forms: !!opt.forms, cam: opt.cam !== undefined ? num(opt.cam, 'cam') : undefined });
      image = r.image; cam = r.cam;
      const [SW, SH] = r.blockout.size;
      if (SW > plan.size[0] || SH > plan.size[1]) console.log(`blockout: one view of a ${SW}x${SH} scene, x ${cam[0]}–${cam[0] + plan.size[0]}${opt.cam !== undefined ? '' : ' (the first view; --cam <x> for another)'}`);
      for (const w of r.warnings.slice(0, 6)) console.log(`blockout: ${w}`);
      if (opt.blockout) { saveImage(opt.blockout, image); console.log(`wrote ${opt.blockout}`); }
    }
    if (opt.sheet) { saveImage(opt.sheet, P.planSheet(plan, { picture, blockout: image, cam })); console.log(`wrote ${opt.sheet}`); }
  }
  if (opt.out) console.log(`wrote ${opt.out}`);
  else if (!opt.sheet && !opt.blockout) console.log(JSON.stringify(plan, null, 1));
}

async function cmdPlanCheck({ pos }) {
  if (!pos[0]) fail('plan-check: give a plan.json');
  const { validatePlan, planNotes } = await import('./lib/plan.mjs');
  const plan = JSON.parse(fs.readFileSync(pos[0], 'utf8')), problems = validatePlan(plan);
  for (const p of problems) console.log(p);
  if (!problems.some((x) => x.startsWith('invalid: '))) for (const n of planNotes(plan)) console.log(n);
  if (!problems.length) console.log('plan-check: nothing missing, nothing contradictory');
  else process.exitCode = 1;
}

/**
 * The region sheet, worst first. Per region: the whole region (as large as fits), then a window from its middle AT 4x
 * (a sixth of the picture's shorter side on each side, so the render and the reference show the same part whatever
 * their sizes; 4x of a frame whose shorter side is 360, the same field of view at any other size), and the same two
 * of the reference. What a surface is made of is judged in the 4x window.
 * @param {any} render @param {any} ref @param {any[]} rows regionCompare() rows @param {number[]} [view] the part of
 *   the scene the render shows @param {number[]} [refView] the part the reference shows (default: the same)
 */
export function regionSheet(render, ref, rows, view = [0, 0, 1, 1], refView = view) {
  const cellMax = 240, pad = 6, lh = FONT_H + 1, items = [];
  const rect = (im, view, r) => { const x = Math.max(0, Math.round(((r.box[0] - view[0]) / view[2]) * im.width)), y = Math.max(0, Math.round(((r.box[1] - view[1]) / view[3]) * im.height));
    return [x, y, Math.max(2, Math.min(im.width - x, Math.round((r.box[2] / view[2]) * im.width))), Math.max(2, Math.min(im.height - y, Math.round((r.box[3] / view[3]) * im.height)))]; };
  const whole = (im, view, r) => { const [x, y, w, h] = rect(im, view, r), c = crop(im, x, y, w, h), k = Math.floor(cellMax / Math.max(w, h)); return k >= 1 ? resizeNearest(c, w * k, h * k) : fitImage(c, cellMax, cellMax); };
  const close = (im, view, r) => {
    const [x, y, w, h] = rect(im, view, r), s = Math.max(8, Math.round(Math.min(im.width, im.height) / 6)), cw = Math.min(w, s), ch = Math.min(h, s);
    const c = crop(im, x + ((w - cw) >> 1), y + ((h - ch) >> 1), cw, ch), z = Math.max(1, Math.round(cellMax / s));
    return { img: resizeNearest(c, cw * z, ch * z), z };
  };
  const wrap = (text, n) => { const out = []; let line = ''; for (const word of String(text).split(' ')) { if (line && line.length + 1 + word.length > n) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word; } if (line) out.push(line); return out.slice(0, 4); };
  for (const r of rows) {
    const a = whole(render, view, r), a4 = close(render, view, r), b4 = ref ? close(ref, refView, r) : null, b = ref ? whole(ref, refView, r) : null;
    items.push({ r, cells: [{ img: a, label: 'now' }, { img: a4.img, label: `now, its middle at ${a4.z}x` }, ...(b4 && b ? [{ img: b4.img, label: `reference, its middle at ${b4.z}x` }, { img: b, label: 'reference' }] : [])] });
  }
  const W = pad + Math.max(...items.map((it) => it.cells.reduce((s, c) => s + c.img.width + pad, 0)), 480), cols = Math.floor((W - 2 * pad) / FONT_W);
  for (const it of items) it.lines = it.r.ok ? [] : wrap(it.r.hint, cols);
  const H = pad + items.reduce((s, it) => s + lh * (2 + it.lines.length) + Math.max(...it.cells.map((c) => c.img.height)) + pad * 2, 0);
  const sheet = createImage(W, H, [17, 17, 17, 255]);
  let y = pad;
  for (const it of items) {
    drawText(sheet, pad, y, `${it.r.name}  ${it.r.ok ? 'ok' : 'OFF'} ${it.r.worst} ${it.r.now ?? '-'}${it.r.ref != null ? ' / ref ' + it.r.ref : ''}  gap ${it.r.gap}`, it.r.ok ? [150, 220, 150, 255] : [255, 170, 90, 255]);
    y += lh;
    for (const l of it.lines) { drawText(sheet, pad, y, l, [200, 200, 200, 255]); y += lh; }
    let x = pad;
    for (const c of it.cells) { drawText(sheet, x, y, c.label.slice(0, Math.max(3, Math.floor(c.img.width / FONT_W))), [140, 140, 140, 255]); blit(sheet, c.img, x, y + lh); x += c.img.width + pad; }
    y += lh + Math.max(...it.cells.map((c) => c.img.height)) + pad * 2;
  }
  return sheet;
}

function cmdRegions({ pos, opt }) {
  if (!pos[0] || !opt.plan) fail('regions: regions <render> [<ref>] --plan plan.json');
  const plan = JSON.parse(fs.readFileSync(opt.plan, 'utf8')), render = loadImage(pos[0]), ref = pos[1] ? loadImage(pos[1]) : null;
  const view = opt.view ? String(opt.view).split(',').map(Number) : undefined;
  if (view && (view.length !== 4 || view.some((v) => !Number.isFinite(v)))) fail('--view expects x,y,w,h as fractions of the scene');
  const rows = regionCompare(render, ref, plan, { view }), rep = objectRepetition(render, plan, { view });
  if (opt.json) { console.log(JSON.stringify({ rows, objects: rep }, null, 1)); return; }
  if (!rows.length) console.log('regions: the plan names no region (regions: [{ name, box, shape }])');
  console.log(`regions: ${rows.filter((r) => !r.ok).length} of ${rows.length} off ${ref ? 'the reference' : 'the plan (no reference given)'} (a gap over 1 is seen; lengths in units = px at a shorter side of ${REGION.side})`);
  for (const r of rows) console.log(`  ${r.ok ? 'ok ' : 'OFF'} ${r.name.padEnd(12)} ${r.worst.padEnd(11)} ${String(r.now ?? '-').padStart(6)} ${r.ref != null ? `ref ${String(r.ref).padStart(6)}` : ''.padStart(10)}  gap ${r.gap.toFixed(2)}  ${r.ok ? '' : r.hint}`);
  for (const g of rep.groups) console.log(`  ${g.flagged ? 'OFF' : 'ok '} group ${g.group}: ${g.n} shapes, ${g.twins} twins`);
  if (rep.text) console.log(`OBJECTS — ${rep.text}`);
  if (opt.sheet && rows.length) { saveImage(opt.sheet, regionSheet(render, ref, rows, view)); console.log(`wrote ${opt.sheet}`); }
}

function cmdObjects({ pos, opt }) {
  if (!pos[0]) fail('objects: give a picture');
  const r = stampedObjects(loadImage(pos[0]));
  if (opt.json) { console.log(JSON.stringify(r, null, 1)); return; }
  console.log(`objects: ${r.share} % of the frame repeats px for px at an offset${r.sets.length ? ` (${r.sets.length} offset(s), up to ${r.copies} copies)` : ''}`);
  for (const s of r.sets) console.log(`  area at ${Math.round(s.box[0] * 100)},${Math.round(s.box[1] * 100)} % (${Math.round(s.box[2] * 100)}x${Math.round(s.box[3] * 100)} %) again at ${s.dx},${s.dy} units`);
  if (r.text) console.log(`STAMPED — ${r.text}`);
}

function cmdFigure({ pos, opt }) {
  if (!pos[0] || !opt.box) fail('figure: figure <shot.png> --box x,y,w,h [--state name]');
  const box = String(opt.box).split(',').map(Number);
  if (box.length !== 4 || box.some((v) => !Number.isFinite(v))) fail('--box expects x,y,w,h in px of the shot');
  const r = figureRead(loadImage(pos[0]), box, { state: opt.state });
  if (opt.json) { console.log(JSON.stringify(r, null, 1)); return; }
  console.log(`figure: ${r.ok ? 'reads' : 'DOES NOT READ'} — ${r.text}`);
}

// ------------------------------------------------------------------ main

const COMMANDS = {
  info: cmdInfo, grid: cmdGrid, downsample: cmdDownsample, palette: cmdPalette, quantize: cmdQuantize, crop: cmdCrop,
  resize: cmdResize, sheet: cmdSheet, frames: cmdFrames, stats: cmdStats, compare: cmdCompare,
  plan: cmdPlan, 'plan-check': cmdPlanCheck, regions: cmdRegions, objects: cmdObjects, figure: cmdFigure,
};

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') { console.log(HELP); return; }
  const fn = COMMANDS[cmd];
  if (!fn) fail(`unknown command "${cmd}" (commands: ${Object.keys(COMMANDS).join(', ')}; see --help)`);
  const args = parseArgs(rest);
  if (args.opt.help) { console.log(HELP); return; }
  checkArgs(cmd, args);
  const oops = (e) => { if (e.code === 'ENOENT') fail(`no such file: ${e.path}`); fail(args.opt.verbose ? e.stack : e.message); };
  try {
    const r = fn(args);
    if (r && typeof r.then === 'function') r.catch(oops);
  } catch (e) { oops(e); }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();

export { makeSheet, downsample, regionRead };
