// @ts-check
// Helpers for scripts that drive a page through the pixelcore page contract (window.__px by default):
// open a page with URL params, wait until ready, call contract methods, decode captures.

import fs from 'node:fs';
import path from 'node:path';
import { launch, DEFAULT_HOOK, HOLD_FRAMES } from '../harness.mjs';
import { decodePNG } from './png.mjs';
import { isNoResponse, busyMessage } from './busy.mjs';
import { kindOf } from './kind.mjs';
import { gateLine } from './clock.mjs';

/**
 * Add / replace query parameters on a URL (absolute or relative); `null`/`undefined` values are skipped.
 * @param {string} url @param {Record<string, string | number | boolean | null | undefined>} params
 */
export function withParams(url, params) {
  const hashAt = url.indexOf('#');
  const hash = hashAt >= 0 ? url.slice(hashAt) : '';
  let base = hashAt >= 0 ? url.slice(0, hashAt) : url;
  const qAt = base.indexOf('?');
  const sp = new URLSearchParams(qAt >= 0 ? base.slice(qAt + 1) : '');
  if (qAt >= 0) base = base.slice(0, qAt);
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === false) continue;
    sp.set(k, v === true ? '1' : String(v));
  }
  const qs = sp.toString().replace(/%2C/gi, ',');
  return base + (qs ? '?' + qs : '') + hash;
}

/**
 * Parse an extra-params string "a=1&b=2" into an object.
 * @param {string | undefined} s
 * @returns {Record<string, string>}
 */
export function parseExtra(s) {
  if (!s) return {};
  return Object.fromEntries(new URLSearchParams(String(s).replace(/^[?&]/, '')));
}

/**
 * The app's own URL parameters from a script's options, the same in every script: --extra and --params are aliases
 * ("a=1&b=2", repeatable: later wins), --env is a LightEnv patch (JSON) sent as env=<json>.
 * @param {Record<string, any>} opt
 * @returns {Record<string, string>}
 */
export function pageParams(opt) {
  /** @type {Record<string, string>} */ const out = {};
  for (const k of ['extra', 'params']) {
    const v = opt[k];
    for (const s of Array.isArray(v) ? v : v ? [v] : []) Object.assign(out, parseExtra(String(s)));
  }
  if (opt.env !== undefined && opt.env !== true) {
    const t = String(opt.env).trim();
    try { JSON.parse(t); } catch (e) { throw new Error(`--env expects a JSON LightEnv patch, e.g. '{"sun":{"intensity":0.6}}' (${/** @type {any} */ (e).message})`); }
    out.env = t;
  }
  return out;
}

/** Option names pageParams reads (add them to a script's `known` list). */
export const PAGE_PARAM_OPTS = Object.freeze(['extra', 'params', 'env']);

/**
 * Read a scripted-input timeline file for --input: a JSON array of steps, or { "steps": [...] }. Each step names a
 * tick (`at`) or seconds (`t`) and what happens then (hold / release / tap / click / pointer / down / stick; see
 * core/input.js). Throws a readable error on a bad file.
 * @param {string} file
 * @returns {any[]}
 */
export function loadTimeline(file) {
  let j;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`--input ${file}: ${/** @type {any} */ (e).message}`); }
  const steps = Array.isArray(j) ? j : j && Array.isArray(j.steps) ? j.steps : null;
  if (!steps) throw new Error(`--input ${file}: expected a JSON array of steps or { "steps": [...] }`);
  const KNOWN = new Set(['at', 't', 'hold', 'release', 'tap', 'ticks', 'pointer', 'down', 'click', 'stick', 'note']);
  steps.forEach((s, i) => {
    if (!s || typeof s !== 'object') throw new Error(`--input ${file}: step ${i} is not an object`);
    if (s.at === undefined && s.t === undefined) throw new Error(`--input ${file}: step ${i} needs "at" (ticks) or "t" (seconds)`);
    for (const k of Object.keys(s)) if (!KNOWN.has(k)) throw new Error(`--input ${file}: step ${i} has an unknown key "${k}" (known: ${[...KNOWN].join(' ')})`);
  });
  return steps;
}

/** JS accessor for the hook object. @param {string} hook */
export const H = (hook) => `window[${JSON.stringify(hook)}]`;

/**
 * Launch headless Chrome, open `url` and wait until `<hook>.ready` is true.
 * @param {string} url
 * @param {{ hook?: string, width?: number, height?: number, gpu?: string, hold?: boolean, timeout?: number,
 *           print?: ((line: string) => void) | null, quiet?: boolean, base?: string, args?: string[] }} [o]
 * @returns {Promise<import('../harness.mjs').Page>}
 */
export async function openPx(url, o = {}) {
  const hook = o.hook || DEFAULT_HOOK;
  const page = await launch({
    width: o.width ?? 960, height: o.height ?? 540, gpu: o.gpu ?? process.env.PX_GPU ?? 'auto', hook, rafCheck: false,
    print: o.print === undefined ? (l) => { if (/^\[(pageerror|netfail|console\.error|browser\.error)/.test(l) || /^\[browser\.\w+\] WebGL: /.test(l)) console.error(l); } : o.print,
    quiet: o.quiet ?? true, ...(o.base ? { base: o.base } : {}), args: o.args ?? [],
  });
  try {
    if (o.hold) await page.addInitScript(HOLD_FRAMES);
    await page.goto(url, { timeout: o.timeout ?? 30000 });
    const t0 = Date.now(), timeout = o.timeout ?? 30000;
    const expr = `(() => { const h = ${H(hook)}; return h ? (h.ready ? 'ready' : 'wait') : 'none'; })()`;
    let silentSince = 0, warned = false;
    for (;;) {
      let s;
      try { s = await page.eval(expr, { timeout: 2000, diagnose: false }); silentSince = 0; } catch (e) {
        if (isNoResponse(e)) { s = 'busy'; if (!silentSince) silentSince = Date.now() - 2000; } else s = 'none';
      }
      if (s === 'ready') break;
      if (page.errors.length) throw new Error(`page threw before ${hook}.ready: ${page.errors[0].split('\n')[0]}`);
      if (s === 'busy' && !warned && Date.now() - silentSince >= 6000) {
        warned = true;
        console.error(`[busy] the page has not answered for ${Math.round((Date.now() - silentSince) / 1000)} s (main thread blocked: a bake stage or init still running); waiting up to ${Math.round(timeout / 1000)} s`);
      }
      if (Date.now() - t0 > timeout) {
        if (s === 'busy') {
          const info = await page.diagnoseBusy((Date.now() - silentSince) / 1000);
          const err = new Error(busyMessage(info, `window.${hook}.ready on ${url}`));
          /** @type {any} */ (err).busy = info;
          throw err;
        }
        throw new Error(s === 'none'
          ? `window.${hook} never appeared on ${url} (the page answered, but did not install the pixelcore page contract: is createApp called? use --hook to rename)`
          : `${hook}.ready did not become true within ${timeout} ms (the page answered; its first frame never settled)`);
      }
      if (s !== 'busy') await page.wait(50);
    }
    return page;
  } catch (e) {
    await page.close().catch(() => {});
    throw e;
  }
}

/**
 * Check which contract members a page has.
 * @param {import('../harness.mjs').Page} page @param {string} hook
 * @returns {Promise<Record<string, boolean>>}
 */
export function contractInfo(page, hook) {
  return page.eval(`(() => { const h = ${H(hook)} || {}; const f = (k) => typeof h[k] === 'function';
    return { step: f('step'), time: f('time'), pause: f('pause'), set: f('set'), capture: f('capture'), layers: f('layers'), stats: f('stats'),
      setPassEnabled: !!(h.renderer && typeof h.renderer.setPassEnabled === 'function') }; })()`);
}

/**
 * Decode a data:URL PNG into an image { width, height, data }.
 * @param {string} dataUrl
 */
export function decodeDataURL(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) throw new Error('capture did not return a data: URL');
  return decodePNG(Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
}

/**
 * Capture one view through the contract and decode it.
 * @param {import('../harness.mjs').Page} page @param {string} [view] @param {number} [scale]
 */
export async function captureImage(page, view = 'final', scale = 1) {
  return decodePNG(await page.capture(view, undefined, scale));
}

/**
 * Output path helper: "<dir>/<base><suffix>.<ext>" next to `out`.
 * @param {string} out @param {string} suffix @param {string} [ext] extension without dot (default: keep out's; '' = none)
 */
export function sibling(out, suffix, ext) {
  const e = path.extname(out);
  const base = e ? out.slice(0, -e.length) : out;
  return `${base}${suffix}${ext === undefined ? e : ext ? '.' + ext : ''}`;
}

/** @param {string} file */
export function ensureDirFor(file) { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); }

/** A line Chrome writes for a GL error of the page's own context ("WebGL: INVALID_ENUM: enable: invalid capability"). */
const GL_ERROR = /^WebGL: (INVALID_|OUT_OF_MEMORY|CONTEXT_LOST)/;

/**
 * What went wrong on a page while a script drove it: uncaught exceptions, console.error calls, failed requests and GL
 * errors (the lines Chrome logs for the page's WebGL context; they need no debug flag in the page).
 * @param {{ errors: any[], console: { type: string, text: string }[], failedRequests: any[] }} page
 * @returns {{ consoleErrors: number, exceptions: number, failed: number, gl: number }}
 */
export function pageCounts(page) {
  let consoleErrors = 0, gl = 0;
  for (const c of page.console) {
    if (c.type === 'error') consoleErrors++;
    else if (String(c.type).startsWith('browser:') && GL_ERROR.test(String(c.text))) gl++;
  }
  return { consoleErrors, exceptions: page.errors.length, failed: page.failedRequests.length, gl };
}

/**
 * Add the counts of one page to a running total (a run that opens several pages).
 * @param {ReturnType<typeof pageCounts>} total @param {ReturnType<typeof pageCounts>} c
 */
export function addCounts(total, c) {
  total.consoleErrors += c.consoleErrors; total.exceptions += c.exceptions; total.failed += c.failed; total.gl += c.gl;
  return total;
}

/** "0 console errors, 0 exceptions, 0 failed requests, 0 GL errors". @param {ReturnType<typeof pageCounts>} c */
export function countsLine(c) {
  const n = (/** @type {number} */ v, /** @type {string} */ one) => `${v} ${one}${v === 1 ? '' : 's'}`;
  return `${n(c.consoleErrors, 'console error')}, ${n(c.exceptions, 'exception')}, ${n(c.failed, 'failed request')}, ${n(c.gl, 'GL error')}`;
}

/** Is any count above zero? @param {ReturnType<typeof pageCounts>} c */
export const anyProblem = (c) => c.consoleErrors + c.exceptions + c.failed + c.gl > 0;

/**
 * Print a short summary of page problems; returns the number of uncaught errors.
 * @param {import('../harness.mjs').Page} page @param {string} name
 */
export function pageProblems(page, name) {
  const errs = page.errors.length, cerr = page.console.filter((c) => c.type === 'error').length, fails = page.failedRequests.length;
  if (errs || cerr || fails) console.error(`${name}: page reported ${errs} uncaught exception(s), ${cerr} console error(s), ${fails} failed request(s)`);
  return errs;
}

// ---------------------------------------------------------------- the project a capture belongs to

/**
 * The deliverable kind DECISIONS.md of a project folder names ('still', 'loop', 'film', 'game', 'character', 'ui':
 * lib/kind.mjs), or null when the folder has no DECISIONS.md.
 * @param {string} [cwd] @returns {ReturnType<typeof kindOf> | null}
 */
export function projectKind(cwd = process.cwd()) {
  let text;
  try { text = fs.readFileSync(path.join(cwd, 'DECISIONS.md'), 'utf8'); } catch { return null; }
  return kindOf({ decisions: text });
}

/** The folders of a project a hand-over file is written to. */
export const DELIVERY_DIRS = Object.freeze(['out', 'deliver', 'dist']);

/**
 * Does an output path lie under out/, deliver/ or dist/ of the project folder?
 * @param {string} out @param {string} [cwd]
 */
export function isDelivery(out, cwd = process.cwd()) {
  const rel = path.relative(path.resolve(cwd), path.resolve(cwd, out)).split(path.sep);
  return rel.length > 1 && DELIVERY_DIRS.includes(rel[0]);
}

/**
 * Print the capture gate of a project with a budget clock as a tool's first line (lib/clock.mjs gateLine: SAFETY COPY
 * before the capture mark, FINAL CAPTURE from it); nothing without a clock. Never changes an exit code.
 * @param {string} tool "record", "shot", "build-single" @param {string} [cwd] @returns {string} the line printed, or ''
 */
export function printGate(tool, cwd = process.cwd()) {
  let line = '';
  try { line = gateLine(cwd, tool); } catch { line = ''; }
  if (line) console.log(line);
  return line;
}
