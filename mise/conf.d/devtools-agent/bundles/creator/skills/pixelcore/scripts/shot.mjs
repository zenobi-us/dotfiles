#!/usr/bin/env node
// @ts-check
// shot — settled capture of a pixelcore page through the page contract (window.__px).
// See --help.

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs, num, parseSize, parseXY, runMain, UsageError, fmtBytes } from './lib/cli.mjs';
import { openPx, withParams, parseExtra, pageParams, H, sibling, ensureDirFor, loadTimeline, pageCounts, addCounts, countsLine, anyProblem, projectKind, isDelivery, printGate } from './lib/px.mjs';
import { DEFAULT_HOOK, BASE_NOTE } from './harness.mjs';
import { decodePNG } from './lib/png.mjs';
import { makeSheet, SHEET_MARK } from './refkit.mjs';
import { saveImage, crop, resizeNearest } from './lib/image.mjs';
import { figureRead } from './lib/region.mjs';
import { unitOfSize } from './lib/frame.mjs';

const HELP = `shot — settled PNG capture(s) of a page that implements the pixelcore page contract

  node scripts/shot.mjs <url> --out shot.png [options]

  <url>            page URL; relative URLs resolve against ${BASE_NOTE}
                   (serve.mjs is started for the current directory if nothing listens there)
  --out <png>      output file (required). One view: written to --out exactly. Several views: 'final' goes to --out,
                   every other view to <out>_<view>.png (shot_depth.png, shot_light.png ...)
  --strict         THE ERROR CHECK: exit 3 when the page logged a console error, threw, had a failed request or a GL
                   error. Every run prints the line "N console errors, N exceptions, N failed requests, N GL errors"
                   (GL errors are the ones Chrome reports for the page's WebGL context: no debug flag needed).
                   Two runs of "--t 0 --strict" with the same bytes are a still's error and determinism check
  --view <v,...>   renderer views, comma separated (default final): final prelut albedo depth normal emissive light ...
  --vary <l=v>     a VARIANT (repeatable): label=<JSON LightEnv patch> (sent as env=<json>, see app.js) or
                   label=<extra URL params> ("a=1&b=2"); an empty value = the page as it is. Each variant is shot on
                   a fresh page to <out>_<label>.png (+ its views), and --out becomes a labelled SHEET of all of them.
                   Example: --vary base= --vary 'k2={"lights":{"k":2}}' --vary 'dim={"sun":{"intensity":0.6}}'
                   An env patch reaches the renderer's env, NOT a palette the page built at load. Lit ramps that
                   main.js mixes itself (mixRamps / litRamp) follow the patch when they are built below ENV from
                   withUrlEnv(ENV) values; the colors of blockoutScene (a page that reads a plan) follow the light in
                   plan.json, never the patch. A variant whose palette did not follow is the patched light through
                   the unpatched palette: to judge it, write the value into main.js (a plan's key, fill or haze: into
                   plan.json) and shoot again. The run says so in a note: with an unpatched variant beside the
                   patched ones (base=) it names the variants whose palette did not follow the patch, and stays
                   silent when all did
  --cols <n>       sheet columns with --vary and --at (default: up to 3; a sheet of --box crops: as many as fit 1920 px)
  --t <sec>        set scene time with <hook>.time(t) before capturing (films, stills)
  --step <n>       advance n fixed ticks with <hook>.step(n) before capturing (games: the state after n ticks of play;
                   --t on a scene without time() replays ticks with NO input)
  --input <file>   scripted input timeline (JSON, as record.mjs --input) applied before --step: a menu state, a hover,
                   the actor mid-jump
  --at <l=n>       several moments of ONE run (repeatable): label=ticks after load (with --input: the same timeline).
                   Each goes to <out>_<label>.png and --out becomes a labelled sheet of the WHOLE frames. One page,
                   stepped forward in order: much faster than one shot per state.
                   --at idle=10 --at hover=40 --at press=52 --at open=90
                   With --box <name>: also <out>_box-<name>.png, a labelled sheet of that box's crops, one cell per
                   moment: the contact sheet to read when the figure is small in the frame (a walk cycle, a pose set).
                   THE FIGURE CHECK PER STATE: when the scene reports actor boxes (boxes()), every moment's lit frame
                   is checked for each of them (the --box names, else up to 6). A page that reports its figures with
                   actorBoxFrom is asked for its own check (<hook>.figures(): the exact silhouette and part masks, the
                   same verdict round.mjs and record.mjs print), labelled "(exact masks)". Without masks the box is
                   cut in three along its longer side (refkit.mjs figure) and the line is labelled "(no masks: a
                   hint)": thin limbs and a patterned background mislead that cut. One line per figure and state,
                   then the states each figure fails in. A look, not a gate: the exit code does not change. --json
                   writes the rows beside --out (not the page's stats()).
                   In an --at run only the first --view is captured, and --wait, --page and the --bake report do
                   not apply.
  --cam <x,y>      camera position via <hook>.set({ cam })
  --scale <n>      integer nearest-neighbour upscale of the internal frame (default 1)
  --seed <n>       seed URL param
  --hud            keep the HUD / UI drawn by drawUi (default: nohud=1 is added to the URL; --no-hud forces that)
  --live           do not add paused=1 (let the page run in real time until the capture)
  --page           also write the presented page screenshot (<out>_page.png, viewport size)
  --viewport <WxH> browser viewport (default 960x540)
  --json           also write the page's stats() and the capture facts as JSON beside --out (a.png -> a.json)
  --params <q>     the app's URL params, e.g. "demo=1&level=2" (--extra is the same option; node-run uses --params)
  --env <json>     a LightEnv patch for this shot, sent as env=<json> (one unlabelled --vary; the same note)
  --box <name>     also crop the first view to the actor box <name> from the scene's boxes() (__px.boxes(); margin
                   --box-margin px, default 12 at a frame whose shorter side is 360, scaled with the frame) and write <out>_box-<name>.png, enlarged to >= 192 px tall (repeatable).
                   With --at: one crop per moment, <out>_<label>_box-<name>.png (the box as it is at that tick), and
                   the sheet of them at <out>_box-<name>.png
  --bake           add baketime=1 and print the scene's enter time and per-stage bake ms (__px.bake())
  --wait <ms>      wait after ready before the capture (default 0)
  --hook <name>    page contract global (default ${DEFAULT_HOOK})
  --gpu <mode>     auto|hardware|swiftshader|... (see harness.mjs --help)
  --timeout <ms>   load / ready timeout (default 30000)

Defaults from the project: DECISIONS.md in the current folder names the deliverable. A game is shot after --step 60 (a
second of play: the hero placed, the kits running) unless --step, --t or --at says otherwise (--step 0: the load
frame); a UI is shot with --hud. The run says which default it took.
With a budget clock (round.mjs --start) and --out under out/, deliver/ or dist/, the first line says whether this
capture is a SAFETY COPY or the FINAL CAPTURE.
URL params added: paused=1 (unless --live), nohud=1 (unless --hud), mute=1, t=<sec>, cam=x,y, seed=<n>.
Exit codes: 0 ok · 1 failure (no contract, capture failed) · 2 bad arguments · 3 the page threw uncaught exceptions
(with --strict: or logged a console error, had a failed request or a GL error).
`;

/**
 * The crop rect of an actor box in a captured image: the box (view px) grown by `margin`, times `scale`, clamped to
 * the image. null when it lies outside.
 * @param {{ vx: number, vy: number, w: number, h: number }} b @param {number} margin @param {number} scale
 * @param {number} W @param {number} H the image's size @returns {[number, number, number, number] | null} x, y, w, h
 */
export function boxRect(b, margin, scale, W, H) {
  const x0 = Math.max(0, Math.floor((b.vx - margin) * scale)), y0 = Math.max(0, Math.floor((b.vy - margin) * scale));
  const x1 = Math.min(W, Math.ceil((b.vx + b.w + margin) * scale)), y1 = Math.min(H, Math.ceil((b.vy + b.h + margin) * scale));
  return x1 <= x0 || y1 <= y0 ? null : [x0, y0, x1 - x0, y1 - y0];
}

/**
 * Write the --box crops of one captured image: <out>_box-<name>.png per box name, enlarged to 192 px tall or more.
 * Used by a single shot and by every --at moment (the crop then carries the moment's label: <out>_<label>_box-<name>.png).
 * @param {any[]} boxes the page's boxes() at this moment @param {string[]} names @param {string} imageFile the capture to cut
 * @param {string} out the file the crops are named after @param {{ margin?: number, scale: number, tag?: string }} o
 *   margin: view px round the box (default: 12 at a shorter side of 360, scaled with the frame, at least 4)
 * @returns {{ files: string[], crops: { name: string, file: string, width: number, height: number }[], missing: number }}
 *   crops: one row per crop written, with its box name; missing: names without a box or outside the view
 */
export function writeBoxCrops(boxes, names, imageFile, out, o) {
  const img = decodePNG(fs.readFileSync(imageFile));
  /** @type {string[]} */ const files = [];
  /** @type {{ name: string, file: string, width: number, height: number }[]} */ const crops = [];
  let missing = 0;
  const margin = Number.isFinite(o.margin) ? /** @type {number} */ (o.margin) : Math.max(4, Math.round(12 * unitOfSize(img.width / o.scale, img.height / o.scale)));
  for (const name of names) {
    const b = (boxes || []).find((/** @type {any} */ x) => x.name === name);
    if (!b) { console.error(`shot: --box ${name}: no such box${o.tag ? ` at ${o.tag}` : ''} (scene boxes(): ${(boxes || []).map((/** @type {any} */ x) => x.name).join(', ') || 'none — add a boxes(app) member to the scene'})`); missing++; continue; }
    const r = boxRect(b, margin, o.scale, img.width, img.height);
    if (!r) { console.error(`shot: --box ${name} is outside the view${o.tag ? ` at ${o.tag}` : ''} (view px ${b.vx},${b.vy})`); missing++; continue; }
    let c = crop(img, r[0], r[1], r[2], r[3]);
    const k = Math.max(1, Math.ceil(192 / c.height));
    if (k > 1) c = resizeNearest(c, c.width * k, c.height * k);
    const file = sibling(out, `_box-${name.replace(/[^\w.-]/g, '_')}`, 'png');
    saveImage(file, c);
    files.push(file);
    crops.push({ name, file, width: c.width, height: c.height });
    console.log(`shot: box ${name}${o.tag ? ` ${o.tag}` : ''} -> ${file} (${c.width}x${c.height}, x${k * o.scale} of view px ${b.vx},${b.vy} ${Math.round(b.w)}x${Math.round(b.h)})`);
  }
  return { files, crops, missing };
}

/**
 * The sheet of one box's crops over the moments of an --at run: one labelled cell per moment, every cell the size of
 * the largest crop, as many columns as fit `maxWidth` px unless `cols` says otherwise.
 * @param {{ file: string, label: string, width: number, height: number }[]} crops in moment order
 * @param {{ cols?: number, maxWidth?: number }} [o]
 * @returns {{ img: any, cols: number, cell: [number, number] }}
 */
export function boxSheet(crops, o = {}) {
  const cw = Math.max(...crops.map((c) => c.width)), ch = Math.max(...crops.map((c) => c.height));
  const cols = Math.max(1, Math.min(crops.length, o.cols || Math.floor(((o.maxWidth ?? 1920) - 6) / (cw + 6)) || 1));
  return { img: makeSheet(crops.map((c) => ({ path: c.file, label: c.label, dims: false })), { cols, cell: [cw, ch], labels: true }), cols, cell: [cw, ch] };
}

/**
 * The lit-frame figure check of one moment: every actor box (the named ones, else up to 6, tallest first) read with
 * figureRead on the captured frame. A box outside the frame is `off` (not judged).
 * @param {{ width: number, height: number, data: Uint8Array }} img the captured lit frame @param {any[]} boxes the page's boxes() (view px)
 * @param {string[]} names the --box names ([] = all) @param {number} scale the capture's upscale @param {string} state the moment's label
 * @returns {{ name: string, ok: boolean, off?: boolean, worst?: string, parts?: any[], text: string }[]}
 */
export function figuresAt(img, boxes, names, scale, state) {
  const all = (boxes || []).filter((/** @type {any} */ b) => b && b.name && b.w > 0 && b.h > 0);
  const pick = names && names.length ? all.filter((/** @type {any} */ b) => names.includes(b.name)) : [...all].sort((/** @type {any} */ a, /** @type {any} */ b) => b.h * b.w - a.h * a.w).slice(0, 6);
  return pick.map((/** @type {any} */ b) => {
    const x = (b.vx ?? b.x) * scale, y = (b.vy ?? b.y) * scale, w = b.w * scale, h = b.h * scale;
    if (x + w <= 0 || y + h <= 0 || x >= img.width || y >= img.height) return { name: String(b.name), ok: true, off: true, text: 'off screen' };
    const r = figureRead(img, [x, y, w, h], { state });
    return { name: String(b.name), ok: r.ok, worst: r.worst, parts: r.parts, text: r.text.startsWith(`${state}: `) ? r.text.slice(state.length + 2) : r.text };
  });
}

/** A number the page contract sent (NaN arrives as the string "NaN"). @param {any} v */
const numOf = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/**
 * The figure check of one moment from the page's own rows (<hook>.figures(): the lit-frame check with each actor's
 * exact silhouette and part masks, what round.mjs and record.mjs print). A figure with no px in the frame, or whose
 * box lies outside it, is `off` (not judged).
 * @param {any[]} list the page's figures() rows @param {any[]} boxes the page's boxes() (view px), to tell "off screen"
 * @param {string[]} names the --box names ([] = the first 6) @param {{ width: number, height: number }} frame the frame in view px
 * @returns {{ name: string, ok: boolean, off?: boolean, worst?: string, text: string, from: 'page' }[]}
 */
export function pageFigureRows(list, boxes, names, frame) {
  const all = (list || []).filter((f) => f && typeof f === 'object' && f.name);
  const pick = names && names.length ? all.filter((f) => names.includes(String(f.name))) : all.slice(0, 6);
  return pick.map((f) => {
    const name = String(f.name), b = (boxes || []).find((/** @type {any} */ x) => x && x.name === name);
    const outside = !!b && ((b.vx ?? b.x) + b.w <= 0 || (b.vy ?? b.y) + b.h <= 0 || (b.vx ?? b.x) >= frame.width || (b.vy ?? b.y) >= frame.height);
    if (outside || numOf(f.px) === 0) return { name, ok: true, off: true, text: 'off screen', from: /** @type {'page'} */ ('page') };
    const problems = Array.isArray(f.problems) ? f.problems.map(String) : [], edge = numOf(f.edge), sep = numOf(f.sep);
    const nums = [Number.isFinite(edge) ? `edge ${Math.round(100 * edge)} %` : '', Number.isFinite(sep) ? `sep ${sep.toFixed(2)}` : ''].filter(Boolean).join(', ');
    const ok = !!f.ok, short = problems.map((p) => p.split('(')[0].trim()).filter(Boolean);
    return { name, ok, worst: ok ? undefined : (short[0] || 'the lit check').split(':')[0], text: ok ? nums || 'the lit check passes' : `${short.join(' · ') || 'fails the lit check'}${nums ? ` (${nums})` : ''}`, from: /** @type {'page'} */ ('page') };
  });
}

/** How a figure verdict was reached, as printed. @param {string | undefined} from 'page' | 'frame' */
export const figureSource = (from) => (from === 'page' ? ' (exact masks)' : from === 'frame' ? ' (no masks: a hint)' : '');

/**
 * The closing lines of the per-state figure check: per figure, in how many of its states it reads and which fail.
 * A row's `from` says where its verdict came from: 'page' (the page's exact masks) or 'frame' (the box cut in three
 * on the captured frame: a hint, and the line says what misleads it).
 * @param {{ name: string, label: string, ok: boolean, off?: boolean, worst?: string, from?: string }[]} rows @returns {string[]}
 */
export function figureSummary(rows) {
  /** @type {string[]} */ const out = [];
  for (const name of [...new Set(rows.map((r) => r.name))]) {
    const mine = rows.filter((r) => r.name === name && !r.off), bad = mine.filter((r) => !r.ok);
    if (!mine.length) { out.push(`figure ${name}: off screen at every moment (not judged)`); continue; }
    const from = mine[0].from, src = figureSource(from);
    const tail = from === 'frame' ? ' — thin limbs and a patterned background mislead the cut in three: report the figure with actorBoxFrom and this check uses its exact masks (ref.mjs characters 0.6)'
      : ' — a figure is judged in every state it shows (characters.md)';
    out.push(bad.length ? `figure ${name}${src}: DOES NOT READ in ${bad.length} of ${mine.length} state(s): ${bad.map((r) => `${r.label} (${r.worst})`).join(', ')}${tail}`
      : `figure ${name}${src}: reads in all ${mine.length} state(s)`);
  }
  return out;
}

/**
 * What a shot takes from the project's deliverable when the command line does not say: a game is shot after 60 ticks
 * (at tick 0 no kit has run and a hero placed by its controller is not drawn yet); a UI is shot with its HUD.
 * @param {string | null} kind the deliverable DECISIONS.md names (lib/kind.mjs), null without one
 * @param {{ step?: any, t?: any, at?: number, hud?: boolean }} given the options as typed (undefined = not given)
 * @returns {{ step: number | undefined, hud: boolean, notes: string[] }}
 */
export function shotDefaults(kind, given) {
  /** @type {string[]} */ const notes = [];
  let step = given.step !== undefined ? Number(given.step) : undefined, hud = !!given.hud;
  if (kind === 'game' && given.step === undefined && given.t === undefined && !given.at) {
    step = 60;
    notes.push('kind game (DECISIONS.md): shot after --step 60, a second of play (--step 0 for the load frame)');
  }
  if (kind === 'ui' && given.hud === undefined) {
    hud = true;
    notes.push('kind ui (DECISIONS.md): shot with --hud (--no-hud for the backdrop alone)');
  }
  return { step, hud, notes };
}

/** In the page: one number for every registered palette's colours (the palette module the page itself loaded), or null. @param {string} h */
const paletteSigExpr = (h) => `(async () => { try { void ${h}; const u = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\\/gfx\\/palette\\.js(\\?|$)/.test(n)); if (!u) return null; const m = await import(u); const s = JSON.stringify(m.paletteNames().map((n) => [n, Array.from(m.getPalette(n) || [])])); let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return String(x >>> 0) } catch (e) { return null } })()`;

/**
 * The note of a run that sent an env patch (--vary label={json}, --env): the patch reaches the renderer, not a
 * palette the page built at load. With the palettes of the run at hand (`sig`: one value per variant, null = not
 * read) and an unpatched variant among them, only the patched variants whose palette equals the unpatched one are
 * named, and a run in which every palette followed its patch gets no note.
 * @param {{ label: string, patched: boolean, sig?: string | null }[]} variants @returns {string} '' = nothing to say
 */
export function envPatchNote(variants) {
  const patched = variants.filter((v) => v.patched);
  if (!patched.length) return '';
  const SNAP = '(litClamp, the key, ambient, fog, grade) is snapped through the unpatched palette. ';
  const HOW = 'Where the lit ramps of the palette are built for that light (mixRamps, litRamp; a page that reads a plan: the colors of blockoutScene, from the light in plan.json), '
    + 'the same change made in the code with the ramps rebuilt gives another frame. To judge a variant, make the change in main.js (a plan\'s key, fill or haze: in plan.json) and shoot again; '
    + 'or mix the ramps below ENV from withUrlEnv(ENV) values and the sweep rebuilds them (ref.mjs framework 9)';
  const base = variants.find((v) => !v.patched && v.sig);
  if (base && patched.every((v) => v.sig)) {
    const stale = patched.filter((v) => v.sig === base.sig);
    if (!stale.length) return '';
    return `note: the palette of ${stale.map((v) => v.label).join(', ')} is the palette of ${base.label} (no patch): the light a patch changes ${SNAP}${HOW}`;
  }
  return `note: an env patch reaches the renderer, not a palette that main.js built at load; the light it changes ${SNAP}${HOW}`;
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { bools: ['hud', 'live', 'page', 'json', 'bake', 'strict'], multi: ['vary', 'box', 'at'],
    known: ['out', 'view', 't', 'step', 'cam', 'scale', 'seed', 'viewport', 'extra', 'params', 'env', 'wait', 'hook', 'gpu', 'timeout', 'cols', 'input', 'box-margin'] });
  if (opt.help) { console.log(HELP); return 0; }
  const url = pos[0];
  if (!url) throw new UsageError('missing <url>');
  if (!opt.out) throw new UsageError('missing --out <png>');
  // a capture into a hand-over folder says first what it is on the budget clock
  if (isDelivery(String(opt.out))) printGate('shot');
  const hook = opt.hook || DEFAULT_HOOK;
  const views = String(opt.view || 'final').split(',').map((s) => s.trim()).filter(Boolean);
  const scale = Math.max(1, Math.round(num(opt.scale, 'scale', 1)));
  const t = opt.t !== undefined ? num(opt.t, 't') : undefined;
  if (opt.step !== undefined) num(opt.step, 'step');
  if (opt.at.length && (opt.vary.length || opt.step !== undefined || t !== undefined)) throw new UsageError('--at is its own run: leave out --vary, --step and --t');
  // what the deliverable sets when the command line does not (a game: 60 ticks in; a UI: with its HUD)
  const dflt = shotDefaults(projectKind(), { step: opt.step, t: opt.t, at: opt.at.length, hud: opt.hud });
  for (const n of dflt.notes) console.log(`shot: ${n}`);
  const steps = dflt.step !== undefined ? Math.max(0, Math.round(dflt.step)) : undefined;
  const cam = opt.cam ? parseXY(opt.cam) : undefined;
  const timeline = opt.input ? loadTimeline(String(opt.input)) : null;
  const [vw, vh] = opt.viewport ? parseSize(opt.viewport, 'viewport') : [960, 540];
  const baseParams = {
    paused: !opt.live, nohud: !dflt.hud, mute: 1, t, cam: cam ? `${cam.x},${cam.y}` : undefined,
    seed: opt.seed, baketime: opt.bake ? 1 : undefined, ...pageParams(opt),
  };
  const boxMargin = opt['box-margin'] !== undefined ? num(opt['box-margin'], 'box-margin') : undefined;
  const t0 = Date.now();
  /** what every page of this run reported */
  const seen = { consoleErrors: 0, exceptions: 0, failed: 0, gl: 0 };
  /** The error line of the run and its exit code: a thrown exception is 3; --strict makes every count 3. @param {number} code */
  const verdict = (code) => {
    const bad = anyProblem(seen);
    console.log(`shot: ${countsLine(seen)}${opt.strict ? (bad ? ' — --strict: FAIL' : ' — --strict: OK') : ''}`);
    return seen.exceptions || (opt.strict && bad) ? 3 : code;
  };
  /** --at label=ticks, in tick order */
  const ats = opt.at.map((/** @type {string} */ a) => {
    const eq = a.indexOf('=');
    const label = a.slice(0, eq), n = Number(a.slice(eq + 1));
    if (eq <= 0 || !/^[\w.-]+$/.test(label) || !(n >= 0)) throw new UsageError(`--at expects label=ticks (label: letters, digits, . _ -), got "${a}"`);
    return { label, n: Math.round(n) };
  }).sort((/** @type {any} */ a, /** @type {any} */ b) => a.n - b.n);
  if (ats.length) {
    const page = await openPx(withParams(url, baseParams), { hook, width: vw, height: vh, gpu: opt.gpu, timeout: num(opt.timeout, 'timeout', 30000) });
    /** @type {{ path: string, label: string }[]} */ const items = [];
    /** the figure check of every moment: one row per actor box and state */
    /** @type {{ name: string, label: string, tick: number, ok: boolean, off?: boolean, worst?: string, parts?: any[], text: string, from: string }[]} */ const figures = [];
    /** the --box crops of every moment, per box name @type {Map<string, { file: string, label: string, width: number, height: number }[]>} */ const boxCrops = new Map();
    /** the tallest actor box seen, against the frame: a hint when no --box was asked @type {{ name: string, h: number, of: number } | null} */ let tallest = null;
    let code = 0;
    try {
      const h = H(hook);
      if (cam) await page.eval(`${h}.set && ${h}.set({ cam: ${JSON.stringify(cam)} })`);
      if (timeline) await page.eval(`${h}.input.timeline(${JSON.stringify(timeline)})`);
      let at = 0;
      for (const a of ats) {
        if (a.n > at) { await page.eval(`${h}.step(${a.n - at})`); at = a.n; }
        const file = sibling(opt.out, `_${a.label}`, 'png');
        ensureDirFor(file);
        const buf = await page.capture(views[0], file, scale);
        const img = decodePNG(buf);
        console.log(`shot: ${a.label} (tick ${a.n}) -> ${file} (${img.width}x${img.height})`);
        items.push({ path: file, label: `${a.label} @${a.n}` });
        const actors = (await page.eval(`(() => { try { return ${h}.boxes ? ${h}.boxes() : [] } catch (e) { return [] } })()`)) || [];
        for (const b of actors) if (b && b.h > 0 && (!tallest || b.h > tallest.h)) tallest = { name: String(b.name), h: Math.round(b.h), of: Math.round(img.height / scale) };
        // --box: the actor's crop of THIS moment, <out>_<label>_box-<name>.png (the box moves with the actor)
        if (opt.box.length) {
          const cr = writeBoxCrops(actors, opt.box, file, file, { margin: boxMargin, scale, tag: `(${a.label})` });
          if (cr.missing) code = Math.max(code, 1);
          for (const c of cr.crops) { if (!boxCrops.has(c.name)) boxCrops.set(c.name, []); /** @type {any[]} */ (boxCrops.get(c.name)).push({ file: c.file, label: `${a.label} @${a.n}`, width: c.width, height: c.height }); }
        }
        // the figure check of THIS state, on the lit frame: the page's own check with exact masks when it has one,
        // else the box cut in three on the captured frame (a hint)
        if (views[0] === 'final') {
          const own = await page.eval(`(() => { try { return typeof ${h}.figures === 'function' ? ${h}.figures() : null } catch (e) { return null } })()`);
          const rows = Array.isArray(own) ? pageFigureRows(own, actors, opt.box, { width: img.width / scale, height: img.height / scale })
            : figuresAt(img, actors, opt.box, scale, a.label).map((r) => ({ ...r, from: 'frame' }));
          for (const r of rows) {
            figures.push({ ...r, label: a.label, tick: a.n });
            console.log(`shot: figure ${r.name} [${a.label}]${figureSource(r.from)} ${r.off ? 'off screen (not judged)' : `${r.ok ? 'reads' : 'DOES NOT READ'} — ${r.text}`}`);
          }
        }
      }
      addCounts(seen, pageCounts(page));
    } finally { await page.close(); }
    const first = decodePNG(fs.readFileSync(items[0].path));
    const cols = opt.cols ? Math.max(1, Math.round(num(opt.cols, 'cols'))) : Math.min(3, items.length);
    ensureDirFor(opt.out);
    saveImage(opt.out, makeSheet(items.map((it) => ({ ...it, dims: false })), { cols, cell: [first.width, first.height], labels: true }), { text: SHEET_MARK });
    // the sheet of each --box over the moments: the figure large enough to read, one cell per moment
    /** @type {string[]} */ const boxSheets = [];
    for (const [name, crops] of boxCrops) {
      const sh = boxSheet(crops, { cols: opt.cols ? Math.max(1, Math.round(num(opt.cols, 'cols'))) : undefined });
      const file = sibling(opt.out, `_box-${name.replace(/[^\w.-]/g, '_')}`, 'png');
      saveImage(file, sh.img, { text: SHEET_MARK });
      boxSheets.push(file);
      console.log(`shot: sheet of box ${name} -> ${file} (${crops.length} moment(s), ${sh.cols} column(s), cell ${sh.cell[0]}x${sh.cell[1]})`);
    }
    if (!opt.box.length && tallest && tallest.h * 4 < tallest.of) console.log(`shot: the figures are small in these cells (${tallest.name} is ${tallest.h} px of the frame's ${tallest.of}): --box ${tallest.name} adds a sheet of its crops, one enlarged cell per moment`);
    for (const line of figureSummary(figures)) console.log(`shot: ${line}`);
    if (opt.json) {
      const jf = sibling(opt.out, '', 'json');
      fs.writeFileSync(jf, JSON.stringify({ url, at: ats, views, scale, cam, files: items.map((it) => it.path), boxSheets, figures, page: seen }, null, 2));
      console.log(`shot: figure rows -> ${jf}`);
    }
    code = verdict(code);
    console.log(`shot: ${code ? 'DONE WITH PAGE ERRORS' : 'OK'} ${items.length} moment(s), sheet -> ${opt.out} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return code;
  }
  if (opt.vary.length) {
    /** @type {{ label: string, params: Record<string, string>, patched: boolean }[]} */
    const variants = opt.vary.map((/** @type {string} */ v) => {
      const eq = v.indexOf('=');
      if (eq <= 0) throw new UsageError(`--vary expects label=<json or params>, got "${v}"`);
      const label = v.slice(0, eq), val = v.slice(eq + 1).trim();
      if (!/^[\w.-]+$/.test(label)) throw new UsageError(`--vary label "${label}" must be letters, digits, . _ -`);
      if (val.startsWith('{')) { try { JSON.parse(val); } catch (e) { throw new UsageError(`--vary ${label}: bad JSON (${/** @type {any} */ (e).message})`); } return { label, params: { env: val }, patched: true }; }
      const params = parseExtra(val);
      return { label, params, patched: params.env !== undefined || baseParams.env !== undefined };
    });
    const sweep = variants.some((v) => v.patched);
    let code = 0;
    /** @type {{ path: string, label: string }[]} */ const items = [];
    /** @type {{ label: string, patched: boolean, sig: string | null }[]} */ const pal = [];
    for (const v of variants) {
      const file = sibling(opt.out, `_${v.label}`, 'png');
      const c = await shootOne(withParams(url, { ...baseParams, ...v.params }), file, v.label, sweep);
      code = Math.max(code, c.code);
      items.push({ path: c.first, label: v.label });
      pal.push({ label: v.label, patched: v.patched, sig: c.sig });
    }
    const first = decodePNG(fs.readFileSync(items[0].path));
    const cols = opt.cols ? Math.max(1, Math.round(num(opt.cols, 'cols'))) : Math.min(3, items.length);
    ensureDirFor(opt.out);
    saveImage(opt.out, makeSheet(items.map((it) => ({ ...it, dims: false })), { cols, cell: [first.width, first.height], labels: true }), { text: SHEET_MARK });
    const note = envPatchNote(pal);
    if (note) console.log(`shot: ${note}`);
    code = verdict(code);
    console.log(`shot: ${code ? 'DONE WITH PAGE ERRORS' : 'OK'} sheet of ${items.length} variant(s) -> ${opt.out} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return code;
  }
  const r = await shootOne(withParams(url, baseParams), opt.out, '', false);
  if (baseParams.env !== undefined) console.log(`shot: ${envPatchNote([{ label: '--env', patched: true }])}`);
  const code = verdict(r.code);
  console.log(`shot: ${code ? 'DONE WITH PAGE ERRORS' : 'OK'} ${r.files} file(s) in ${((Date.now() - t0) / 1000).toFixed(1)}s  [${r.hw ? 'hardware' : 'software'} WebGL2]`);
  return code;

  /**
   * Open one page, apply cam / t / step, capture every view.
   * @param {string} full @param {string} out @param {string} tag @param {boolean} palette also read the page's palettes (a sweep)
   */
  async function shootOne(full, out, tag, palette) {
  const page = await openPx(full, { hook, width: vw, height: vh, gpu: opt.gpu, timeout: num(opt.timeout, 'timeout', 30000) });
  let code = 0, firstFile = out;
  /** @type {string | null} */ let sig = null;
  try {
    const h = H(hook);
    if (cam) await page.eval(`${h}.set && ${h}.set({ cam: ${JSON.stringify(cam)} })`);
    if (t !== undefined) await page.eval(`${h}.time ? ${h}.time(${t}) : (() => { throw new Error('${hook}.time() is missing') })()`);
    if (timeline) await page.eval(`${h}.input && ${h}.input.timeline ? ${h}.input.timeline(${JSON.stringify(timeline)}) : (() => { throw new Error('${hook}.input.timeline() is missing') })()`);
    if (steps) await page.eval(`${h}.step ? ${h}.step(${steps}) : (() => { throw new Error('${hook}.step() is missing') })()`);
    if (opt.wait) await page.wait(num(opt.wait, 'wait'));
    /** @type {any[]} */ const files = [];
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      // one view → --out exactly; several → 'final' at --out and every other view at <out>_<view>.png
      const file = views.length === 1 || v === 'final' ? out : sibling(out, `_${v}`, 'png');
      if (i === 0) firstFile = file;
      ensureDirFor(file);
      const buf = await page.capture(v, file, scale);
      const img = decodePNG(buf);
      files.push({ view: v, file, width: img.width, height: img.height, bytes: buf.length });
      console.log(`shot: ${tag ? tag + ' ' : ''}${v} -> ${file} (${img.width}x${img.height}, ${fmtBytes(buf.length)})`);
    }
    if (opt.bake) {
      const b = await page.eval(`${h}.bake ? ${h}.bake() : null`);
      if (!b) console.log('shot: bake: no scene entry timed (is this page built with createApp?)');
      else {
        console.log(`shot: bake: scene "${b.scene}" enter ${b.enterMs} ms${b.stages.length ? `, bake ${b.totalMs} ms (${b.msPerScreen} ms per screen)` : ' (per-stage times need app.setLayers(baked) with the whole bakeScene result)'}`);
        for (const st of b.stages) console.log(`  ${st.name.padEnd(18)} ${String(st.ms).padStart(8)} ms`);
        for (const w of b.warnings) console.log(`  warning: ${w}`);
      }
    }
    if (opt.box.length) {
      const boxes = await page.eval(`${h}.boxes ? ${h}.boxes() : []`);
      if (writeBoxCrops(boxes, opt.box, firstFile, out, { margin: boxMargin, scale }).missing) code = Math.max(code, 1);
    }
    if (opt.page) {
      const file = sibling(out, '_page', 'png');
      await page.shot(file);
      files.push({ view: 'page', file, width: vw, height: vh });
      console.log(`shot: page -> ${file} (${vw}x${vh})`);
    }
    if (palette) { try { const v = await page.eval(paletteSigExpr(h)); sig = typeof v === 'string' ? v : null; } catch { sig = null; } }
    const counts = pageCounts(page);
    if (opt.json) {
      const stats = await page.eval(`(() => { try { return ${h}.stats ? ${h}.stats() : null } catch (e) { return { error: String(e) } } })()`);
      const jf = sibling(out, '', 'json');
      fs.writeFileSync(jf, JSON.stringify({ url: full, views, scale, t, step: steps, cam, files, stats, gpu: page.gpu, errors: page.errors, page: counts }, null, 2));
      console.log(`shot: stats -> ${jf}`);
    }
    addCounts(seen, counts);
    return { code, files: files.length, first: firstFile, hw: !!page.gpu?.hardware, sig };
  } finally {
    await page.close();
  }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('shot', main);
