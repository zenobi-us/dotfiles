#!/usr/bin/env node
// @ts-check
// harness — zero-dependency headless-Chrome driver over the Chrome DevTools Protocol.
//
//   node scripts/harness.mjs shot --url <url> --out <png> [--width 1280 --height 720] [--wait ms]
//                               [--wait-for "<js expr>"] [--eval "<js>"] [--timeout ms]
//   node scripts/harness.mjs run <script.json> [--set key=value ...]
//   node scripts/harness.mjs probe            (GPU / WebGL2 / rAF report)
//
// Every launch measures requestAnimationFrame on about:blank and warns when it is not 60 +/- 1 fps
// (Chrome's Energy Saver halves it on battery; a loaded machine drops frames). --uncapped
// (= --disable-frame-rate-limit) removes the vsync cap so frame times show the real cost.
//
//   import { launch } from './harness.mjs'   ->  page.goto / eval / key / shot / capture / close ...
//
// A page whose main thread is blocked (an endless loop in a bake stage or init) is reported as "page busy for N s" with
// the bake stage and the stack: the DevTools debugger is on for every page (launch({ watchBusy: false }) turns it off)
// and an evaluate that gets no answer pauses the page to read where it is (lib/busy.mjs).
//
// The page contract the pixelcore scripts drive is a global object (default name `__px`, option `hook`):
//   ready, stats(), step(n), pause(on), time(t), set({cam,...}), capture(view, scale) -> data:URL, layers(), renderer.
// Node >= 22 (global WebSocket). Chrome/Chromium is found automatically; override with CHROME=/path/to/chrome.

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { framesOf, busyMessage, isNoResponse } from './lib/busy.mjs';
import { rootHash } from './serve.mjs';

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROFILE_PREFIX = 'pixelcore-harness-';
/** Default global name of the page contract object. */
export const DEFAULT_HOOK = '__px';
/** Base URL for relative page URLs (env PX_BASE, else http://localhost:<PX_PORT or 8080>, where serve.mjs listens). */
export const DEFAULT_BASE = process.env.PX_BASE || `http://localhost:${Number(process.env.PX_PORT) || 8080}`;
/** Where DEFAULT_BASE came from, for --help texts (the port is read from the environment when the script starts). */
export const BASE_NOTE = process.env.PX_BASE ? `${DEFAULT_BASE} (from PX_BASE)`
  : process.env.PX_PORT ? `${DEFAULT_BASE} (from PX_PORT)`
    : `http://localhost:$PX_PORT - PX_PORT is not set in this shell, so ${DEFAULT_BASE}; export the port new-project printed`;

const CHROME_NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'];
const CHROME_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
  '/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
  path.join(os.homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/snap/bin/chromium', '/opt/google/chrome/chrome',
];

/**
 * Find a Chrome/Chromium binary: explicit path, env CHROME / CHROME_PATH, the usual macOS / Linux install paths,
 * then the PATH. Returns null when none is found.
 * @param {string} [explicit]
 * @returns {string | null}
 */
export function findChrome(explicit) {
  const cands = [explicit, process.env.CHROME, process.env.CHROME_PATH, ...CHROME_PATHS].filter(Boolean);
  for (const p of cands) if (p && fs.existsSync(p)) return p;
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    for (const n of CHROME_NAMES) { const p = path.join(dir, n); try { fs.accessSync(p, fs.constants.X_OK); return p; } catch { /* next */ } }
  }
  return null;
}

// GPU flag sets. 'auto' tries hardware first (ANGLE on Metal on macOS, the platform default GL/Vulkan backend
// elsewhere) and falls back to SwiftShader (software WebGL2) when no WebGL2 context can be created.
const HW_FLAGS = ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-gpu-rasterization'];
/** @type {Record<string, string[]>} */
export const GPU_FLAGS = {
  hardware: process.platform === 'darwin' ? ['--use-angle=metal', ...HW_FLAGS] : HW_FLAGS,
  metal: ['--use-angle=metal', ...HW_FLAGS],
  vulkan: ['--use-angle=vulkan', '--enable-features=Vulkan', ...HW_FLAGS],
  gl: ['--use-angle=gl', ...HW_FLAGS],
  swiftshader: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
  default: [],
};

const BASE_FLAGS = [
  '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-component-extensions-with-background-pages', '--disable-default-apps',
  '--disable-background-networking', '--disable-sync', '--disable-component-update', '--metrics-recording-only',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  '--disable-ipc-flooding-protection', '--disable-hang-monitor', '--disable-prompt-on-repost', '--disable-popup-blocking',
  '--disable-search-engine-choice-screen', '--disable-features=Translate,MediaRouter,OptimizationHints,DialMediaRouteProvider',
  '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb',
  '--force-device-scale-factor=1', '--use-mock-keychain', '--password-store=basic', '--enable-precise-memory-info',
];

/** Chrome flag behind `--uncapped` / `launch({ uncapped: true })`: rAF runs as fast as frames can be produced. */
export const UNCAPPED_FLAG = '--disable-frame-rate-limit';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * JS expression that captures a renderer view through the page contract: `<hook>.capture(view, scale)` returns a
 * data:URL PNG of the internal frame. By contract capture() settles first (temporal history cleared and refilled), so
 * the bytes depend on the frame's content only, not on how many frames were rendered before it. Every capture tool
 * goes through this or page.capture().
 * @param {string} [view] renderer debug view (default 'final')
 * @param {string} [hook] global name of the page contract (default '__px')
 * @param {number} [scale] integer upscale of the internal frame (default 1)
 */
export const captureExpr = (view = 'final', hook = DEFAULT_HOOK, scale = 1) =>
  `window[${JSON.stringify(hook)}].capture(${JSON.stringify(view)}, ${Number(scale) || 1})`;

/**
 * Init script that freezes requestAnimationFrame before any page script runs: the app never renders on its own, so a
 * frame-stepped capture is identical on every load (free-running frames before take-over change temporal effects).
 * The real rAF stays reachable as window.__pxRealRAF. Install with page.addInitScript(HOLD_FRAMES) before goto().
 */
export const HOLD_FRAMES = `(() => { const real = window.requestAnimationFrame.bind(window);
  Object.defineProperty(window, '__pxRealRAF', { value: real, configurable: true });
  let id = 0; window.requestAnimationFrame = () => ++id; window.cancelAnimationFrame = () => {}; })();`;

// ---------------------------------------------------------------- process bookkeeping

const live = new Set(); // { proc, dir }
let hooksInstalled = false;

function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function killTree(pid) {
  try { process.kill(-pid, 'SIGKILL'); } catch { /* no such group */ }
  try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
}

function removeDir(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 60 }); } catch { /* best effort */ }
}

function killAllSync() {
  for (const b of live) { if (b.proc.pid) killTree(b.proc.pid); removeDir(b.dir); }
  live.clear();
}

function installHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  process.on('exit', killAllSync);
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
    process.on(sig, () => { killAllSync(); process.exit(code); });
  }
}

// Remove Chrome instances / profiles orphaned by a harness process that was SIGKILLed.
function sweepStale() {
  let entries = [];
  try { entries = fs.readdirSync(os.tmpdir()); } catch { return; }
  for (const name of entries) {
    if (!name.startsWith(PROFILE_PREFIX)) continue;
    const dir = path.join(os.tmpdir(), name);
    try {
      const info = JSON.parse(fs.readFileSync(path.join(dir, 'harness.json'), 'utf8'));
      if (pidAlive(info.owner)) continue;
      if (info.chrome && pidAlive(info.chrome)) {
        // guard against pid reuse: only kill if that process really is the Chrome using this profile
        let cmd = '';
        try { cmd = execFileSync('ps', ['-p', String(info.chrome), '-o', 'command='], { encoding: 'utf8' }); } catch { /* gone */ }
        if (cmd.includes(name)) killTree(info.chrome);
      }
      removeDir(dir);
    } catch {
      // no marker yet (another harness may be mid-launch): only remove if clearly old
      try { if (Date.now() - fs.statSync(dir).mtimeMs > 6 * 3600 * 1000) removeDir(dir); } catch { /* ignore */ }
    }
  }
}

// ---------------------------------------------------------------- CDP connection

class CDP {
  /** @param {WebSocket} ws */
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    /** @type {Map<number, any>} */
    this.pending = new Map();
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
    this.closed = false;
    ws.addEventListener('message', (ev) => this.#onMessage(ev));
    ws.addEventListener('close', () => {
      this.closed = true;
      for (const p of this.pending.values()) p.reject(new Error(`CDP connection closed (while waiting for ${p.method})`));
      this.pending.clear();
    });
  }

  static connect(url, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const timer = setTimeout(() => { try { ws.close(); } catch { /* ignore */ } reject(new Error(`CDP connect timeout: ${url}`)); }, timeout);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(new CDP(ws)); }, { once: true });
      ws.addEventListener('error', (e) => { clearTimeout(timer); reject(new Error(`CDP connect failed: ${e.message || url}`)); }, { once: true });
    });
  }

  #onMessage(ev) {
    let msg;
    try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8')); } catch { return; }
    if (msg.id !== undefined) {
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}${msg.error.data ? ` (${msg.error.data})` : ''}`));
      else p.resolve(msg.result);
      return;
    }
    const fns = this.listeners.get(msg.method);
    if (fns) for (const fn of [...fns]) { try { fn(msg.params, msg.sessionId); } catch (e) { console.error(`[harness] listener error in ${msg.method}: ${e.stack || e}`); } }
  }

  send(method, params = {}, sessionId, timeout = 30000) {
    if (this.closed) return Promise.reject(new Error(`CDP connection is closed (${method})`));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method}: no response after ${timeout}ms`)); }, timeout);
      this.pending.set(id, { resolve, reject, method, timer });
      this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method)?.delete(fn);
  }

  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

// ---------------------------------------------------------------- keyboard map

const KEYS = (() => {
  const k = {};
  const add = (name, key, code, vk, extra = {}) => { k[name] = { key, code, vk, ...extra }; };
  add('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 37); add('ArrowUp', 'ArrowUp', 'ArrowUp', 38);
  add('ArrowRight', 'ArrowRight', 'ArrowRight', 39); add('ArrowDown', 'ArrowDown', 'ArrowDown', 40);
  add('Space', ' ', 'Space', 32, { text: ' ' }); add('Enter', 'Enter', 'Enter', 13, { text: '\r' });
  add('Escape', 'Escape', 'Escape', 27); add('Tab', 'Tab', 'Tab', 9); add('Backspace', 'Backspace', 'Backspace', 8);
  add('Delete', 'Delete', 'Delete', 46); add('Home', 'Home', 'Home', 36); add('End', 'End', 'End', 35);
  add('PageUp', 'PageUp', 'PageUp', 33); add('PageDown', 'PageDown', 'PageDown', 34); add('Insert', 'Insert', 'Insert', 45);
  add('ShiftLeft', 'Shift', 'ShiftLeft', 16, { location: 1, mod: 8 }); add('ShiftRight', 'Shift', 'ShiftRight', 16, { location: 2, mod: 8 });
  add('ControlLeft', 'Control', 'ControlLeft', 17, { location: 1, mod: 2 }); add('ControlRight', 'Control', 'ControlRight', 17, { location: 2, mod: 2 });
  add('AltLeft', 'Alt', 'AltLeft', 18, { location: 1, mod: 1 }); add('AltRight', 'Alt', 'AltRight', 18, { location: 2, mod: 1 });
  add('MetaLeft', 'Meta', 'MetaLeft', 91, { location: 1, mod: 4 }); add('MetaRight', 'Meta', 'MetaRight', 93, { location: 2, mod: 4 });
  for (let i = 0; i < 26; i++) {
    const lower = String.fromCharCode(97 + i), upper = lower.toUpperCase();
    add('Key' + upper, lower, 'Key' + upper, 65 + i, { text: lower, shiftKey: upper });
  }
  const shifted = ')!@#$%^&*(';
  for (let i = 0; i < 10; i++) add('Digit' + i, String(i), 'Digit' + i, 48 + i, { text: String(i), shiftKey: shifted[i] });
  for (let i = 1; i <= 12; i++) add('F' + i, 'F' + i, 'F' + i, 111 + i);
  for (const [code, ch, sh, vk] of [['Minus', '-', '_', 189], ['Equal', '=', '+', 187], ['BracketLeft', '[', '{', 219], ['BracketRight', ']', '}', 221],
    ['Backslash', '\\', '|', 220], ['Semicolon', ';', ':', 186], ['Quote', "'", '"', 222], ['Comma', ',', '<', 188], ['Period', '.', '>', 190],
    ['Slash', '/', '?', 191], ['Backquote', '`', '~', 192]]) add(code, ch, code, vk, { text: ch, shiftKey: sh });
  // aliases: by key value and common names
  const alias = { ' ': 'Space', Spacebar: 'Space', Shift: 'ShiftLeft', Control: 'ControlLeft', Ctrl: 'ControlLeft', Alt: 'AltLeft', Meta: 'MetaLeft',
    Cmd: 'MetaLeft', Esc: 'Escape', Return: 'Enter', Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown' };
  for (const [a, target] of Object.entries(alias)) k[a] = k[target];
  for (const def of Object.values({ ...k })) {
    if (def.text && !k[def.key]) k[def.key] = def; // 'a', '1', ',' ...
    if (def.shiftKey && !k[def.shiftKey]) k[def.shiftKey] = { ...def, key: def.shiftKey, text: def.shiftKey, needsShift: true }; // 'A', '!', ...
  }
  return k;
})();

function keyDef(name) {
  const def = KEYS[name] ?? KEYS[String(name).length === 1 ? name : String(name)[0].toUpperCase() + String(name).slice(1)];
  if (!def) throw new Error(`unknown key "${name}" (use KeyboardEvent.code or key names: ArrowRight, Space, KeyA / a, ShiftLeft / Shift, Enter, Escape, Digit1 / 1, F1 ...)`);
  return def;
}

// ---------------------------------------------------------------- formatting helpers

function formatRemote(o) {
  if (!o) return 'undefined';
  if (o.type === 'string') return o.value;
  if ('value' in o) return typeof o.value === 'object' ? JSON.stringify(o.value) : String(o.value);
  if (o.unserializableValue) return o.unserializableValue;
  if (o.subtype === 'error') return o.description || 'Error';
  if (o.preview && Array.isArray(o.preview.properties)) {
    const props = o.preview.properties.map((p) => (o.subtype === 'array' ? p.value : `${p.name}: ${p.type === 'string' ? JSON.stringify(p.value) : p.value}`));
    const body = props.join(', ') + (o.preview.overflow ? ', ...' : '');
    return o.subtype === 'array' ? `[${body}]` : `${o.className && o.className !== 'Object' ? o.className + ' ' : ''}{${body}}`;
  }
  return o.description || o.type;
}

function formatException(d) {
  const ex = d.exception;
  let text = ex ? (ex.description || (ex.value !== undefined ? String(ex.value) : ex.className) || d.text) : d.text;
  if (d.text && ex && !String(text).includes('Uncaught') && /uncaught/i.test(d.text)) text = `${d.text} ${text}`;
  const where = d.url || d.stackTrace?.callFrames?.[0]?.url;
  if (where && !String(text).includes(where)) text += `\n    at ${where}:${(d.lineNumber ?? 0) + 1}:${(d.columnNumber ?? 0) + 1}`;
  return text;
}

function resolveUrl(url, base = DEFAULT_BASE) {
  if (/^(https?|file|data|about|chrome|blob):/i.test(url)) return url;
  if (path.isAbsolute(url) && fs.existsSync(url.split(/[?#]/)[0])) return pathToFileURL(url.split(/[?#]/)[0]).href + url.slice(url.split(/[?#]/)[0].length);
  return base.replace(/\/+$/, '') + '/' + url.replace(/^\.?\/+/, '');
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

// ---------------------------------------------------------------- Page

export class Page {
  /** @param {any} browser @param {CDP} cdp @param {string} sessionId @param {any} opts */
  constructor(browser, cdp, sessionId, opts) {
    this.browser = browser;
    this.cdp = cdp;
    this.sessionId = sessionId;
    this.opts = opts;
    this.width = opts.width;
    this.height = opts.height;
    this.console = []; // { type, text, url, line }
    this.errors = []; // uncaught exceptions / unhandled rejections (strings)
    this.failedRequests = []; // { url, method, status?, error? }
    this.gpu = null; // { webgl2, renderer, vendor, hardware, floatFbo }
    this.raf = null; // { fps, medianMs, frames, ok, uncapped, warning? } measured on about:blank at launch
    this.uncapped = false; // launched with --disable-frame-rate-limit
    this.modifiers = 0;
    this.mouseX = 0;
    this.mouseY = 0;
    this.handlers = { console: new Set(), error: new Set(), requestfailed: new Set() };
    this.requests = new Map();
    this.docStatus = new Map(); // loaderId -> HTTP status of the main document
    this.loadWaiters = new Set();
    this.closed = false;
    /** global name of the page contract object */
    this.hook = opts.hook || DEFAULT_HOOK;
    /** @type {string} */
    this.gpuMode = '';
    /** @type {string[]} */
    this.chromeFlags = [];
    /** scriptId -> url (busy diagnosis) @type {Map<string, string>} */
    this.scriptUrls = new Map();
    /** the debugger is on, so diagnoseBusy can read a stuck page's stack */
    this.busyWatch = false;
    /** @type {((p: any) => void) | null} */
    this.pauseWaiter = null;
  }

  /**
   * The page's main thread does not answer: pause it through the debugger, read the stack and the bake stage
   * (`ctx.stage` on a frame), resume. Never throws.
   * @param {number} seconds  how long it has been silent (for the message)
   * @returns {Promise<import('./lib/busy.mjs').BusyInfo>}
   */
  async diagnoseBusy(seconds) {
    const base = { seconds, frames: [], stage: null };
    if (!this.busyWatch) return { ...base, error: 'the debugger is off (launch({ watchBusy: false }))' };
    let timer;
    const paused = new Promise((res) => { this.pauseWaiter = res; timer = setTimeout(() => res(null), 4000); });
    try { await this.send('Debugger.pause', {}, 4000); } catch (e) { this.pauseWaiter = null; clearTimeout(timer); return { ...base, error: e.message }; }
    const p = await paused;
    clearTimeout(timer);
    this.pauseWaiter = null;
    if (!p) return { ...base, error: 'the pause request was not answered' };
    const frames = framesOf(p.callFrames, this.scriptUrls);
    let stage = null;
    for (const c of p.callFrames.slice(0, 40)) {
      try {
        const r = await this.send('Debugger.evaluateOnCallFrame', { callFrameId: c.callFrameId, returnByValue: true, silent: true,
          expression: "(typeof ctx === 'object' && ctx !== null && typeof ctx.stage === 'string') ? ctx.stage : ''" }, 2000);
        if (r.result && r.result.value) { stage = r.result.value; break; }
      } catch { /* frame without ctx */ }
    }
    this.send('Debugger.resume').catch(() => {});
    return { seconds, frames, stage };
  }

  /** @param {number} seconds @param {string} what */
  async busyError(seconds, what) {
    const info = await this.diagnoseBusy(seconds);
    const e = new Error(busyMessage(info, what));
    /** @type {any} */ (e).busy = info;
    return e;
  }

  /** Raw CDP command on this page's session. */
  send(method, params = {}, timeout) { return this.cdp.send(method, params, this.sessionId, timeout); }

  /** Subscribe: 'console' ({type,text}), 'error' (string), 'requestfailed' ({url,status,error}). Returns an unsubscribe fn. */
  on(event, fn) {
    if (!this.handlers[event]) throw new Error(`unknown event "${event}"`);
    this.handlers[event].add(fn);
    return () => this.handlers[event].delete(fn);
  }

  #emit(event, payload) { for (const fn of this.handlers[event]) fn(payload); }

  #log(line) { if (this.opts.print) this.opts.print(line); }

  async init() {
    const mine = (fn) => (params, sid) => { if (sid === this.sessionId) fn(params); };
    const c = this.cdp;
    c.on('Runtime.consoleAPICalled', mine((p) => {
      const text = p.args.map(formatRemote).join(' ');
      const frame = p.stackTrace?.callFrames?.[0];
      const entry = { type: p.type, text, url: frame?.url, line: frame ? frame.lineNumber + 1 : undefined };
      this.console.push(entry);
      const noisy = p.type === 'log' || p.type === 'info' || p.type === 'debug';
      if (!(this.opts.quiet && noisy)) this.#log(`[console.${p.type === 'warning' ? 'warn' : p.type}] ${text}`);
      this.#emit('console', entry);
    }));
    c.on('Runtime.exceptionThrown', mine((p) => {
      const text = formatException(p.exceptionDetails);
      this.errors.push(text);
      this.#log(`[pageerror] ${text}`);
      this.#emit('error', text);
    }));
    c.on('Log.entryAdded', mine(({ entry }) => {
      if (entry.source === 'network') return; // reported through the Network domain below
      const e = { type: `browser:${entry.level}`, text: entry.text, url: entry.url, line: entry.lineNumber };
      this.console.push(e);
      if (entry.level === 'error' || entry.level === 'warning' || !this.opts.quiet) this.#log(`[browser.${entry.level}] ${entry.text}${entry.url ? ` (${entry.url})` : ''}`);
      this.#emit('console', e);
    }));
    c.on('Network.requestWillBeSent', mine((p) => { this.requests.set(p.requestId, { url: p.request.url, method: p.request.method }); }));
    c.on('Network.responseReceived', mine((p) => {
      if (p.type === 'Document' && p.loaderId) this.docStatus.set(p.loaderId, p.response.status);
      if (p.response.status >= 400) {
        const r = this.requests.get(p.requestId) ?? { url: p.response.url, method: 'GET' };
        if (/\/favicon\.ico$/.test(r.url)) return;
        const f = { ...r, status: p.response.status };
        this.failedRequests.push(f);
        this.#log(`[netfail] ${f.status} ${f.method} ${f.url}`);
        this.#emit('requestfailed', f);
      }
    }));
    c.on('Network.loadingFailed', mine((p) => {
      const r = this.requests.get(p.requestId);
      if (!r || p.canceled || /\/favicon\.ico$/.test(r.url) || p.errorText === 'net::ERR_ABORTED') return;
      const f = { ...r, error: p.errorText + (p.blockedReason ? ` (${p.blockedReason})` : '') };
      this.failedRequests.push(f);
      this.#log(`[netfail] ${f.error} ${f.method} ${f.url}`);
      this.#emit('requestfailed', f);
    }));
    c.on('Page.loadEventFired', mine(() => { for (const w of this.loadWaiters) w(); this.loadWaiters.clear(); }));
    c.on('Page.javascriptDialogOpening', mine((p) => {
      this.#log(`[dialog] ${p.type}: ${p.message} (auto-accepted)`);
      this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    }));
    c.on('Inspector.targetCrashed', mine(() => {
      const text = 'PAGE CRASHED (renderer process died)';
      this.errors.push(text);
      this.#log(`[pageerror] ${text}`);
      this.#emit('error', text);
    }));
    // Busy watch: the debugger is on (no breakpoints) so a page stuck in an endless loop can be paused and its stack
    // read (diagnoseBusy). A pause we did not ask for (a `debugger;` statement) resumes at once.
    if (this.opts.watchBusy !== false) {
      c.on('Debugger.scriptParsed', mine((p) => { if (p.url) this.scriptUrls.set(p.scriptId, p.url); }));
      c.on('Debugger.paused', mine((p) => {
        const w = this.pauseWaiter;
        if (w) { this.pauseWaiter = null; w(p); } else this.send('Debugger.resume').catch(() => {});
      }));
    }
    await Promise.all([this.send('Page.enable'), this.send('Runtime.enable'), this.send('Network.enable'), this.send('Log.enable'), this.send('Inspector.enable').catch(() => {}),
      this.opts.watchBusy !== false ? this.send('Debugger.enable').then(() => { this.busyWatch = true; }, () => {}) : null]);
    await this.setViewport(this.width, this.height);
    await this.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    await this.send('Page.bringToFront').catch(() => {});
  }

  /** Viewport in CSS px; deviceScaleFactor 1 so screenshots are exactly width x height. */
  async setViewport(width, height) {
    this.width = width; this.height = height;
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false, screenWidth: width, screenHeight: height });
  }

  /**
   * Run `source` in every new document before its own scripts (e.g. HOLD_FRAMES). Returns the CDP identifier.
   * @param {string} source
   */
  async addInitScript(source) {
    const r = await this.send('Page.addScriptToEvaluateOnNewDocument', { source });
    return r.identifier;
  }

  /** Navigate and wait for the load event. Relative URLs resolve against the base (DEFAULT_BASE, env PX_BASE). */
  async goto(url, { timeout = 30000, waitUntil = 'load' } = {}) {
    const full = resolveUrl(url, this.opts.base);
    if (this.opts.autoServe !== false) await this.browser.ensureServer(full, this.opts.base, full !== url ? url : null);
    let done;
    const loaded = new Promise((res) => { done = res; this.loadWaiters.add(res); });
    const r = await this.send('Page.navigate', { url: full }, timeout);
    if (r.errorText) { this.loadWaiters.delete(done); throw new Error(`goto ${full}: ${r.errorText}`); }
    if (waitUntil !== 'none') {
      let timer;
      const timedOut = await Promise.race([loaded.then(() => false), new Promise((res) => { timer = setTimeout(() => res(true), timeout); })]);
      clearTimeout(timer);
      if (timedOut) {
        this.loadWaiters.delete(done);
        const alive = await this.send('Runtime.evaluate', { expression: '1', returnByValue: true }, 2000).then(() => true, () => false);
        if (!alive) throw await this.busyError(timeout / 1000, `the load event of ${full}`);
        throw new Error(`goto ${full}: load event not fired within ${timeout}ms`);
      }
    }
    const status = this.docStatus.get(r.loaderId);
    this.docStatus.clear();
    if (status >= 400) throw new Error(`goto ${full}: HTTP ${status}`);
    return full;
  }

  /** Evaluate JS in the page (top-level await allowed, promises awaited); returns the JSON-serialisable result. */
  async eval(expression, { timeout = 30000, awaitPromise = true, diagnose = true } = {}) {
    // replMode gives top-level await and re-declarable let/const, but does not await a returned promise
    // (nor serialise it), so the result is fetched by handle and resolved in a second step.
    const fail = (d) => new Error(`eval failed: ${formatException(d)}\n    in: ${String(expression).slice(0, 200)}`);
    let r;
    try {
      r = await this.send('Runtime.evaluate', { expression: String(expression), awaitPromise: true, returnByValue: false, userGesture: true, replMode: true }, timeout);
    } catch (e) {
      // no answer at all: the main thread is blocked (an answer that is a slow promise still arrives)
      if (diagnose && isNoResponse(e)) throw await this.busyError(timeout / 1000, `an evaluate (${String(expression).slice(0, 60)})`);
      throw e;
    }
    if (r.exceptionDetails) throw fail(r.exceptionDetails);
    const res = r.result;
    if (!res.objectId) {
      if (res.unserializableValue !== undefined) return /n$/.test(res.unserializableValue) ? res.unserializableValue : Number(res.unserializableValue);
      return res.value;
    }
    try {
      let out;
      if (res.subtype === 'promise' && awaitPromise) out = await this.send('Runtime.awaitPromise', { promiseObjectId: res.objectId, returnByValue: true }, timeout);
      else out = await this.send('Runtime.callFunctionOn', { objectId: res.objectId, functionDeclaration: 'function(){return this}', returnByValue: true }, timeout);
      if (out.exceptionDetails) throw fail(out.exceptionDetails);
      if (out.result.unserializableValue !== undefined) return Number(out.result.unserializableValue);
      return out.result.value;
    } catch (e) {
      if (/could not be cloned|couldn't be returned by value|circular/i.test(e.message)) return `[${res.description || res.className || res.type}]`;
      if (diagnose && isNoResponse(e)) {
        // the promise did not settle: a blocked main thread (a seek that re-bakes into an endless loop) or a slow promise
        const alive = await this.send('Runtime.evaluate', { expression: '1', returnByValue: true }, 2000).then(() => true, () => false);
        if (!alive) throw await this.busyError(timeout / 1000, `a promise (${String(expression).slice(0, 60)})`);
        throw new Error(`eval: the promise did not settle within ${timeout} ms (the page is responsive)\n    in: ${String(expression).slice(0, 200)}`);
      }
      throw e;
    } finally {
      this.send('Runtime.releaseObject', { objectId: res.objectId }).catch(() => {});
    }
  }

  wait(ms) { return sleep(ms); }

  /** Poll until the expression is truthy; returns its value. */
  async waitFor(expression, { timeout = 10000, interval = 50 } = {}) {
    const t0 = Date.now();
    let lastErr = null;
    for (;;) {
      try {
        const v = await this.eval(expression, { timeout: Math.max(1000, timeout) });
        if (v) return v;
        lastErr = null;
      } catch (e) { lastErr = e; }
      if (Date.now() - t0 >= timeout) throw new Error(`waitFor timed out after ${timeout}ms: ${expression}${lastErr ? `\n    last error: ${lastErr.message.split('\n')[0]}` : ''}`);
      await sleep(interval);
    }
  }

  /** Real keyboard input. action: 'down' | 'up' | 'press' (press holds for ms, default 50). */
  async key(name, action = 'press', ms) {
    const def = keyDef(name);
    const event = () => {
      const mods = this.modifiers | (def.needsShift ? 8 : 0);
      const shifted = (mods & 8) && def.shiftKey && !def.needsShift; // e.g. KeyZ while Shift is held -> key "Z"
      const key = shifted ? def.shiftKey : def.key;
      const text = def.text && !(mods & 7) ? (shifted ? def.shiftKey : def.text) : undefined; // no text while ctrl/alt/meta is held
      return { text, params: { key, code: def.code, windowsVirtualKeyCode: def.vk, nativeVirtualKeyCode: def.vk, location: def.location ?? 0, modifiers: mods } };
    };
    const down = async () => {
      if (def.mod) this.modifiers |= def.mod;
      const { text, params } = event();
      await this.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', ...params, ...(text ? { text, unmodifiedText: def.text } : {}) });
    };
    const up = async () => {
      if (def.mod) this.modifiers &= ~def.mod;
      await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event().params });
    };
    if (action === 'down') { await down(); if (ms) await sleep(ms); }
    else if (action === 'up') { await up(); if (ms) await sleep(ms); }
    else if (action === 'press') { await down(); await sleep(ms ?? 50); await up(); }
    else throw new Error(`key: unknown action "${action}" (down|up|press)`);
  }

  /** Type a string, one key press per character. */
  async type(text, delay = 20) {
    for (const ch of String(text)) {
      if (KEYS[ch]) await this.key(ch, 'press', delay);
      else await this.send('Input.insertText', { text: ch });
    }
  }

  /** Mouse input. action: 'move' | 'down' | 'up' | 'click' | 'wheel'. */
  async mouse(action, x = this.mouseX, y = this.mouseY, { button = 'left', clickCount = 1, ms = 30, deltaX = 0, deltaY = 0 } = {}) {
    this.mouseX = x; this.mouseY = y;
    const buttons = { left: 1, right: 2, middle: 4 }[button] ?? 1;
    const ev = (type, extra = {}) => this.send('Input.dispatchMouseEvent', { type, x, y, modifiers: this.modifiers, ...extra });
    if (action === 'move') await ev('mouseMoved');
    else if (action === 'down') { await ev('mouseMoved'); await ev('mousePressed', { button, buttons, clickCount }); }
    else if (action === 'up') await ev('mouseReleased', { button, clickCount });
    else if (action === 'click') {
      await ev('mouseMoved'); await ev('mousePressed', { button, buttons, clickCount });
      await sleep(ms); await ev('mouseReleased', { button, clickCount });
    } else if (action === 'wheel') await ev('mouseWheel', { deltaX, deltaY });
    else throw new Error(`mouse: unknown action "${action}" (move|down|up|click|wheel)`);
  }

  /** PNG screenshot of the viewport (exactly width x height). Returns the Buffer; writes it if a path is given. */
  async shot(file, { clip } = {}) {
    const params = { format: 'png', captureBeyondViewport: false, optimizeForSpeed: false };
    if (clip) params.clip = { ...clip, scale: 1 };
    const r = await this.send('Page.captureScreenshot', params, 30000);
    const buf = Buffer.from(r.data, 'base64');
    if (file) {
      fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
      fs.writeFileSync(file, buf);
    }
    return buf;
  }

  /** Screenshot sequence: prefix0000.png ... at a fixed cadence. Returns [{ file, t }] (t = ms since start). */
  async shotSeq({ prefix, count, everyMs = 100, digits = 4 }) {
    const out = [];
    const t0 = performance.now();
    for (let i = 0; i < count; i++) {
      const due = t0 + i * everyMs;
      const now = performance.now();
      if (due > now) await sleep(due - now);
      const t = performance.now() - t0;
      const file = `${prefix}${String(i).padStart(digits, '0')}.png`;
      await this.shot(file);
      out.push({ file, t: Math.round(t) });
    }
    return out;
  }

  /**
   * Settled capture of a renderer view through the page contract (see captureExpr): returns the PNG as a Buffer, and
   * writes it when `file` is given.
   * @param {string} [view] @param {string} [file] @param {number} [scale]
   */
  async capture(view = 'final', file, scale = 1) {
    const v = await this.eval(captureExpr(view, this.hook, scale), { timeout: 60000 });
    if (typeof v !== 'string' || !v.startsWith('data:')) throw new Error(`capture(${view}): the page did not return a data: URL`);
    const buf = Buffer.from(v.slice(v.indexOf(',') + 1), 'base64');
    if (file) { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, buf); }
    return buf;
  }

  /** Evaluate an expression and write the result to a file (data: URLs are decoded to binary). */
  async evalToFile(expression, file) {
    let v = await this.eval(expression, { timeout: 60000 });
    let buf;
    if (typeof v === 'string' && v.startsWith('data:')) {
      const comma = v.indexOf(',');
      const meta = v.slice(5, comma);
      buf = /;base64/i.test(meta) ? Buffer.from(v.slice(comma + 1), 'base64') : Buffer.from(decodeURIComponent(v.slice(comma + 1)), 'utf8');
    } else {
      if (v === undefined) throw new Error('evalToFile: expression returned undefined');
      if (typeof v !== 'string') v = JSON.stringify(v, null, 2);
      buf = Buffer.from(v, 'utf8');
    }
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fs.writeFileSync(file, buf);
    return buf.length;
  }

  /** Measure requestAnimationFrame frame times in the page for N seconds. */
  async perf(seconds = 5) {
    const raw = await this.eval(`new Promise((resolve) => {
      const dts = []; let last = 0; const t0 = performance.now(); const dur = ${Number(seconds) * 1000};
      const longTasks = []; let obs = null;
      try { obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) longTasks.push(Math.round(e.duration)); }); obs.observe({ entryTypes: ['longtask'] }); } catch (e) {}
      function f(t) {
        if (last) dts.push(t - last);
        last = t;
        if (performance.now() - t0 < dur) requestAnimationFrame(f);
        else {
          if (obs) obs.disconnect();
          const hk = window[${JSON.stringify(this.hook)}];
          let pc; try { pc = hk && typeof hk.stats === 'function' ? hk.stats() : undefined; } catch (e) { pc = { error: String(e) }; }
          const mem = performance.memory ? { usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) } : undefined;
          resolve({ dts, elapsed: performance.now() - t0, hidden: document.hidden, longTasks, pc, mem });
        }
      }
      requestAnimationFrame(f);
    })`, { timeout: seconds * 1000 + 15000 });
    const sorted = raw.dts.slice().sort((a, b) => a - b);
    const sum = sorted.reduce((s, v) => s + v, 0);
    const avg = sorted.length ? sum / sorted.length : 0;
    const r2 = (v) => +v.toFixed(2);
    const res = {
      seconds: r2(raw.elapsed / 1000), frames: sorted.length, fps: avg ? r2(1000 / avg) : 0,
      avgMs: r2(avg), p50Ms: r2(percentile(sorted, 0.5)), p95Ms: r2(percentile(sorted, 0.95)), p99Ms: r2(percentile(sorted, 0.99)),
      maxMs: r2(sorted[sorted.length - 1] ?? 0), minMs: r2(sorted[0] ?? 0),
      over20ms: sorted.filter((v) => v > 20).length, over34ms: sorted.filter((v) => v > 34).length,
      longTasks: raw.longTasks.length, heap: raw.mem,
    };
    res.uncapped = this.uncapped;
    if (raw.hidden) res.warning = 'document.hidden is true: rAF is throttled';
    else if (!this.uncapped && this.raf && !this.raf.ok) res.warning = `launch rAF check failed (${this.raf.fps} fps on about:blank): these vsync frame times do not show headroom`;
    if (raw.pc !== undefined && raw.pc !== null) res.stats = raw.pc; // <hook>.stats() at the end of the run
    return res;
  }

  /**
   * Measure the requestAnimationFrame rate of the CURRENT page (meant for about:blank right after launch) over
   * `frames` frames and store it in page.raf. Without --uncapped a healthy harness shows 60 +/- 1 fps (median frame
   * 16.4..16.95 ms); anything else is reported once through opts.print (or stderr): 30 fps = Chrome Energy Saver on
   * battery, irregular = machine overloaded. Frame-time numbers taken in that state say nothing about headroom.
   * @param {number} [frames]
   * @returns {Promise<{ fps: number, medianMs: number, frames: number, ok: boolean, uncapped: boolean, warning?: string }>}
   */
  async checkRaf(frames = 24) {
    let raf;
    try {
      // a 2x2 canvas is repainted every frame: without damage an uncapped compositor idles at ~56 fps
      const dts = await this.eval(`new Promise((resolve) => { const d = []; let last = 0, i = 0; const t0 = performance.now();
        const c = document.createElement('canvas'); c.width = c.height = 2; c.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px';
        const g = c.getContext('2d'); (document.body || document.documentElement).appendChild(c);
        function f(t) { if (last) d.push(t - last); last = t; if (g) { g.fillStyle = (i++ & 1) ? '#000' : '#020202'; g.fillRect(0, 0, 2, 2); }
          if (d.length < ${frames | 0} && performance.now() - t0 < 2500) requestAnimationFrame(f); else { c.remove(); resolve(d); } }
        requestAnimationFrame(f); })`, { timeout: 8000 });
      const sorted = dts.slice().sort((a, b) => a - b);
      const med = percentile(sorted, 0.5);
      const fps = med > 0 ? 1000 / med : 0;
      raf = { fps: +fps.toFixed(1), medianMs: +med.toFixed(2), frames: sorted.length, uncapped: this.uncapped, ok: this.uncapped ? fps > 61 : Math.abs(fps - 60) <= 1 };
      if (!raf.ok) {
        raf.warning = this.uncapped
          ? `--uncapped was requested but rAF runs at ${raf.fps} fps (median ${raf.medianMs} ms): the frame-rate limit is still active`
          : `rAF on about:blank is ${raf.fps} fps (median ${raf.medianMs} ms over ${raf.frames} frames), not 60 +/- 1: ` +
            (fps > 28 && fps < 32 ? 'Chrome Energy Saver (battery) halves the frame rate - plug in. ' : fps < 59 ? 'the machine is dropping frames (loaded GPU/CPU). ' : '') +
            'vsync frame times from this run are not trustworthy; use --uncapped and ms per frame, and interleave A/B runs';
      }
    } catch (e) {
      raf = { fps: 0, medianMs: 0, frames: 0, uncapped: this.uncapped, ok: false, warning: `rAF check failed: ${String(e.message).split('\n')[0]}` };
    }
    this.raf = raf;
    if (raf.warning && this.opts.rafCheck !== 'silent') (this.opts.print || console.error)(`[harness] WARNING: ${raf.warning}`);
    return raf;
  }

  /** WebGL2 capability probe (creates a throw-away context in the current page). */
  async probeGPU() {
    this.gpu = await this.eval(`(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2');
      if (!gl) return { webgl2: false };
      const d = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const info = { webgl2: true, renderer, vendor: d ? gl.getParameter(d.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        version: gl.getParameter(gl.VERSION), floatFbo: !!gl.getExtension('EXT_color_buffer_float'), maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        hardware: !/swiftshader|llvmpipe|software|basic render/i.test(renderer) };
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      return info;
    })()`);
    return this.gpu;
  }

  /** Close the browser, kill Chrome, delete the temp profile. */
  async close() {
    if (this.closed) return;
    this.closed = true;
    await this.browser.close();
  }
}

// ---------------------------------------------------------------- Browser

class Browser {
  constructor(proc, dir, cdp, flags) {
    this.proc = proc; this.dir = dir; this.cdp = cdp; this.flags = flags;
    this.entry = null;
    this.serverChecked = new Set();
  }

  // If the page lives on the local base server and nothing is listening there, start scripts/serve.mjs (root = the
  // current directory) as a detached, shared background process (it outlives this run so concurrent harnesses can
  // rely on it).
  // A RELATIVE url (`index.html`) means "this file in the current directory": when the server already on that port
  // serves another folder (another project's server), the page would silently be that project's — refuse instead.
  async ensureServer(url, base, relative = null) {
    let u, b;
    try { u = new URL(url); b = new URL(base); } catch { return; }
    const local = ['localhost', '127.0.0.1', '[::1]'];
    if (!/^https?:$/.test(u.protocol) || !local.includes(u.hostname) || !local.includes(b.hostname) || u.port !== b.port) return;
    const port = Number(u.port || 80);
    if (this.serverChecked.has(port)) return;
    this.serverChecked.add(port);
    /** @returns {Promise<any>} the server's id ({ pid, rootHash }: the sha256 of its folder's real path) or null; true when something non-pixelcore answers */
    const answers = async () => {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/__pixelcore_serve`, { signal: AbortSignal.timeout(1000) });
        try { const j = await r.json(); return j && j.server === 'pixelcore-serve' ? j : true; } catch { return true; }
      } catch { return null; }
    };
    const id = await answers();
    if (id && id !== true && relative && !process.env.PX_ANY_ROOT) {
      let cwd = process.cwd();
      try { cwd = fs.realpathSync(cwd); } catch { /* keep */ }
      const file = relative.split(/[?#]/)[0].replace(/^\.?\/+/, '');
      if (id.rootHash !== rootHash(cwd)) {
        // the server names its folder only by hash: whether that folder holds the file is asked of the server itself
        const inCwd = fs.existsSync(path.join(cwd, file));
        const inRoot = inCwd ? false : await fetch(`http://127.0.0.1:${port}${u.pathname}`, { method: 'HEAD', signal: AbortSignal.timeout(1000) }).then((r) => r.ok, () => false);
        if (inCwd || !inRoot) throw new Error(`port ${port} serves another folder, not the current folder ${cwd}: "${relative}" would load that folder's file. ` +
          `Use this project's own port (PX_PORT=<port>, serve.mjs --port <port> --detach), an absolute URL, or PX_ANY_ROOT=1 to allow it.`);
      }
    }
    if (id) return;
    try {
      const child = spawn(process.execPath, [path.join(SCRIPTS_DIR, 'serve.mjs'), '--port', String(port), '--root', process.cwd()], { detached: true, stdio: 'ignore' });
      child.unref();
      for (let i = 0; i < 60 && !(await answers()); i++) await sleep(50);
      console.log(`[harness] nothing was listening on port ${port}: started serve.mjs for ${process.cwd()} in the background (pid ${child.pid}; stop with: node ${path.join(SCRIPTS_DIR, 'serve.mjs')} --stop --port ${port})`);
    } catch (e) {
      console.log(`[harness] note: nothing is listening on port ${port} and auto-serve failed (${e.message})`);
    }
  }

  async close() {
    const exited = new Promise((res) => (this.proc.exitCode !== null || this.proc.signalCode ? res() : this.proc.once('exit', res)));
    const within = (promise, ms) => { let t; return Promise.race([promise, new Promise((res) => { t = setTimeout(res, ms); })]).finally(() => clearTimeout(t)); };
    try { await within(this.cdp.send('Browser.close', {}, undefined, 2000), 2000); } catch { /* already gone */ }
    await within(exited, 2000);
    this.cdp.close();
    if (this.proc.pid) killTree(this.proc.pid);
    removeDir(this.dir);
    if (this.entry) live.delete(this.entry);
  }
}

async function launchOnce(opts, gpuMode) {
  const chrome = findChrome(opts.chromePath);
  if (!chrome) throw new Error(`Chrome/Chromium not found (macOS app paths, /usr/bin, PATH); set CHROME=/path/to/chrome`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), PROFILE_PREFIX));
  const extra = [...(opts.args ?? [])];
  if (opts.uncapped && !extra.includes(UNCAPPED_FLAG)) extra.push(UNCAPPED_FLAG);
  if (process.platform === 'linux' && typeof process.getuid === 'function' && process.getuid() === 0) extra.push('--no-sandbox');
  const flags = [
    ...BASE_FLAGS, ...(GPU_FLAGS[gpuMode] ?? []), `--user-data-dir=${dir}`, `--window-size=${opts.width},${opts.height}`,
    ...extra, 'about:blank',
  ];
  if (opts.headless === false) flags.splice(flags.indexOf('--headless=new'), 1);
  const proc = spawn(chrome, flags, { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const entry = { proc, dir };
  live.add(entry);
  fs.writeFileSync(path.join(dir, 'harness.json'), JSON.stringify({ owner: process.pid, chrome: proc.pid, started: Date.now() }));
  let stderr = '';
  proc.stderr.on('data', (d) => {
    stderr = (stderr + d).slice(-8000);
    if (opts.verbose) process.stderr.write(`[chrome] ${d}`);
  });
  let exited = null;
  proc.once('exit', (code, sig) => { exited = { code, sig }; });
  proc.once('error', (e) => { exited = { error: e }; });

  const cleanupFail = (msg) => {
    if (proc.pid) killTree(proc.pid);
    removeDir(dir);
    live.delete(entry);
    return new Error(`${msg}${stderr ? `\n--- chrome stderr (tail) ---\n${stderr.trim().split('\n').slice(-12).join('\n')}` : ''}`);
  };

  // wait for DevToolsActivePort
  const portFile = path.join(dir, 'DevToolsActivePort');
  const t0 = Date.now();
  let wsUrl = null;
  while (Date.now() - t0 < (opts.launchTimeout ?? 20000)) {
    if (exited) throw cleanupFail(`Chrome exited during startup (${exited.error ? exited.error.message : `code ${exited.code}, signal ${exited.sig}`})`);
    try {
      const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
      if (port && wsPath) { wsUrl = `ws://127.0.0.1:${port}${wsPath}`; break; }
    } catch { /* not yet */ }
    await sleep(25);
  }
  if (!wsUrl) throw cleanupFail('Chrome did not write DevToolsActivePort in time');

  let cdp;
  try {
    cdp = await CDP.connect(wsUrl);
  } catch (e) {
    throw cleanupFail(e.message);
  }
  const browser = new Browser(proc, dir, cdp, flags);
  browser.entry = entry;
  try {
    let target = null;
    for (let i = 0; i < 100 && !target; i++) {
      const { targetInfos } = await cdp.send('Target.getTargets');
      target = targetInfos.find((t) => t.type === 'page');
      if (!target) await sleep(30);
    }
    if (!target) target = { targetId: (await cdp.send('Target.createTarget', { url: 'about:blank' })).targetId };
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
    const page = new Page(browser, cdp, sessionId, opts);
    await page.init();
    await page.probeGPU();
    page.gpuMode = gpuMode;
    page.chromeFlags = flags;
    page.uncapped = flags.includes(UNCAPPED_FLAG);
    if (opts.rafCheck !== false) await page.checkRaf();
    return page;
  } catch (e) {
    await browser.close().catch(() => {});
    throw new Error(`harness launch failed: ${e.message}`);
  }
}

/**
 * Launch headless Chrome and return a Page.
 * opts: { width = 1280, height = 720, gpu = 'auto' | 'hardware' | 'metal' | 'vulkan' | 'gl' | 'swiftshader' | 'default',
 *         base = DEFAULT_BASE, hook = '__px' (page contract global),
 *         print = fn(line) | null (console echo; default none), quiet, verbose, args: [extra chrome flags], chromePath, headless, autoServe,
 *         uncapped: true = --disable-frame-rate-limit (rAF as fast as frames are produced),
 *         rafCheck: false = skip the rAF measurement at launch | 'silent' = measure into page.raf without printing }
 */
export async function launch(options = {}) {
  /** @type {any} */
  const given = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined)); // undefined = use the default
  const opts = { width: 1280, height: 720, gpu: process.env.PX_GPU || 'auto', base: DEFAULT_BASE, hook: DEFAULT_HOOK, print: null, ...given };
  if (!globalThis.WebSocket) throw new Error('harness needs Node >= 22 (global WebSocket)');
  installHooks();
  sweepStale();
  if (opts.gpu !== 'auto') {
    if (!(opts.gpu in GPU_FLAGS)) throw new Error(`unknown gpu mode "${opts.gpu}" (auto|${Object.keys(GPU_FLAGS).join('|')})`);
    return launchOnce(opts, opts.gpu);
  }
  let page = null, firstErr = null;
  try { page = await launchOnce(opts, 'hardware'); } catch (e) { firstErr = e; }
  if (page && page.gpu?.webgl2) return page;
  if (page) await page.close();
  if (opts.print) opts.print(`[harness] hardware WebGL2 unavailable (${firstErr ? firstErr.message.split('\n')[0] : 'no webgl2 context'}); falling back to SwiftShader`);
  return launchOnce(opts, 'swiftshader');
}

// ---------------------------------------------------------------- script runner

function substitute(value, vars) {
  if (typeof value === 'string') return value.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  if (Array.isArray(value)) return value.map((v) => substitute(v, vars));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substitute(v, vars)]));
  return value;
}

/** Step names other tools or habits use, mapped to the harness's own. */
export const STEP_ALIASES = Object.freeze({ open: 'goto', url: 'goto', navigate: 'goto', sleep: 'wait', press: 'key', js: 'eval', screenshot: 'shot' });

/**
 * A virtual standard-mapping gamepad: navigator.getGamepads() returns it until {"pad": null}. Buttons are standard
 * indices (0 A, 1 B, 2 X, 3 Y, 9 start, 12-15 d-pad), axes [lx, ly, rx, ry] in -1..1.
 * @param {{ buttons?: number[], axes?: number[], index?: number } | null} pad
 */
export function padScript(pad) {
  return `(() => {
    const w = window, n = navigator;
    if (!w.__pxPad) { const real = n.getGamepads ? n.getGamepads.bind(n) : () => []; w.__pxPad = { pads: [], real }; n.getGamepads = () => (w.__pxPad.pads.length ? w.__pxPad.pads : w.__pxPad.real()); }
    const p = ${JSON.stringify(pad)};
    if (!p) { w.__pxPad.pads = []; return 'pad: none'; }
    const held = new Set(p.buttons || []), axes = (p.axes || [0, 0, 0, 0]).concat([0, 0, 0, 0]).slice(0, 4), i = p.index || 0;
    const buttons = Array.from({ length: 17 }, (_, k) => ({ pressed: held.has(k), touched: held.has(k), value: held.has(k) ? 1 : 0 }));
    const pads = []; pads[i] = { id: 'virtual standard pad (harness)', index: i, connected: true, mapping: 'standard', timestamp: performance.now(), buttons, axes };
    w.__pxPad.pads = pads;
    return 'pad ' + i + ': buttons [' + [...held].join(',') + '] axes [' + axes.join(',') + ']';
  })()`;
}

/** Run an array of script steps (listed in --help) against a page. */
export async function runSteps(page, steps, { log = console.log } = {}) {
  const results = [];
  for (let i = 0; i < steps.length; i++) {
    let step = steps[i];
    if (step && typeof step === 'object') {
      for (const [a, b] of Object.entries(STEP_ALIASES)) if (a in step && !(b in step)) { const { [a]: v, ...rest } = step; step = { [b]: v, ...rest }; }
    }
    const tag = `[step ${i + 1}/${steps.length}]`;
    if (typeof step !== 'object' || step === null) throw new Error(`${tag} step must be an object`);
    if (step.comment !== undefined && Object.keys(step).length === 1) continue;
    try {
      if ('goto' in step) {
        const url = await page.goto(step.goto, { timeout: step.timeout ?? 30000 });
        log(`${tag} goto ${url}`);
      } else if ('wait' in step) {
        await page.wait(Number(step.wait));
        log(`${tag} wait ${step.wait}ms`);
      } else if ('waitFor' in step) {
        const t0 = Date.now();
        await page.waitFor(step.waitFor, { timeout: step.timeout ?? 10000 });
        log(`${tag} waitFor ${step.waitFor}  (${Date.now() - t0}ms)`);
      } else if ('eval' in step) {
        const v = await page.eval(step.eval, { timeout: step.timeout ?? 30000 });
        log(`${tag} eval ${String(step.eval).length > 70 ? String(step.eval).slice(0, 67) + '...' : step.eval}`);
        log(v === undefined ? 'undefined' : JSON.stringify(v));
        results.push({ step: i + 1, eval: v });
      } else if ('key' in step) {
        const action = step.action ?? 'press';
        await page.key(step.key, action, step.ms);
        log(`${tag} key ${step.key} ${action}${step.ms ? ` ${step.ms}ms` : ''}`);
      } else if ('type' in step) {
        await page.type(step.type, step.ms);
        log(`${tag} type ${JSON.stringify(step.type)}`);
      } else if ('mouse' in step) {
        const m = step.mouse;
        await page.mouse(m.action ?? m.type ?? 'click', m.x, m.y, m);
        log(`${tag} mouse ${m.action ?? m.type ?? 'click'} ${m.x ?? ''},${m.y ?? ''}`);
      } else if ('shot' in step) {
        const buf = await page.shot(step.shot, { clip: step.clip });
        log(`${tag} shot ${step.shot} (${step.clip ? `${step.clip.width}x${step.clip.height} clip` : `${page.width}x${page.height}`}, ${buf.length} bytes)`);
      } else if ('shotSeq' in step) {
        const s = step.shotSeq;
        if (!s.prefix || !s.count) throw new Error('shotSeq needs { prefix, count, everyMs }');
        const t0 = Date.now();
        const frames = await page.shotSeq(s);
        log(`${tag} shotSeq ${frames.length} frames ${s.prefix}0000.png .. every ${s.everyMs ?? 100}ms (took ${Date.now() - t0}ms; actual t: ${frames.map((f) => f.t).join(',')})`);
      } else if ('evalToFile' in step) {
        const n = await page.evalToFile(step.evalToFile.expr, step.evalToFile.out);
        log(`${tag} evalToFile ${step.evalToFile.out} (${n} bytes)`);
      } else if ('perf' in step) {
        const seconds = typeof step.perf === 'object' ? step.perf.seconds ?? 5 : Number(step.perf) || 5;
        const r = await page.perf(seconds);
        log(`${tag} perf ${seconds}s${r.uncapped ? ' (uncapped: ms per frame = real cost)' : ' (vsync)'}: ${r.avgMs} ms/frame avg  p50 ${r.p50Ms}  p95 ${r.p95Ms}  p99 ${r.p99Ms}  max ${r.maxMs} ms  = ${r.fps} fps  (${r.frames} frames, ${r.over20ms} >20ms)`);
        if (r.warning) log(`${tag} perf WARNING: ${r.warning}`);
        log(JSON.stringify(r));
        results.push({ step: i + 1, perf: r });
      } else if ('viewport' in step) {
        await page.setViewport(step.viewport.width, step.viewport.height);
        log(`${tag} viewport ${step.viewport.width}x${step.viewport.height}`);
      } else if ('capture' in step) {
        const buf = await page.capture(step.view ?? 'final', step.capture, step.scale ?? 1);
        log(`${tag} capture ${step.view ?? 'final'} -> ${step.capture} (${buf.length} bytes)`);
      } else if ('log' in step) {
        log(`${tag} ${step.log}`);
      } else if ('pad' in step) {
        log(`${tag} ${await page.eval(padScript(step.pad))}`);
      } else {
        throw new Error(`unknown step ${JSON.stringify(step)} (goto|wait|waitFor|eval|key|type|mouse|pad|shot|shotSeq|capture|evalToFile|perf|viewport|log; a script is a JSON array of steps or { "steps": [...] })`);
      }
    } catch (e) {
      e.message = `${tag} ${e.message}`;
      throw e;
    }
  }
  return results;
}

// ---------------------------------------------------------------- CLI

const HELP = `harness — headless Chrome (CDP) driver, zero dependencies

  node scripts/harness.mjs shot --url <url> --out <png> [--width 1280] [--height 720]
                              [--wait-for "<js expr>"] [--eval "<js>"] [--wait ms] [--timeout ms]
      Order: load -> wait-for (until truthy) -> eval (result printed as JSON) -> wait (default 500 ms) -> screenshot.

  node scripts/harness.mjs run <script.json> [--set key=value ...] [--width W] [--height H]
      Script = JSON array of steps, or { "width", "height", "vars": {..}, "steps": [..] }. {{key}} in any string is
      replaced by --set / vars values. Steps:
        {"goto": "url"}                         {"wait": ms}                 {"waitFor": "expr", "timeout": ms}
        {"eval": "js"}  (prints JSON result)    {"log": "text"}              {"viewport": {"width": W, "height": H}}
        {"key": "ArrowRight", "action": "down|up|press", "ms": 100}          {"type": "text"}
        {"mouse": {"action": "move|down|up|click|wheel", "x": 10, "y": 20, "button": "left"}}
        {"shot": "out.png"}                     {"shotSeq": {"prefix": "dir/name_", "count": N, "everyMs": k}}
        {"evalToFile": {"expr": "<expr returning a data: URL or string>", "out": "path"}}
        {"perf": {"seconds": 5}}  (rAF frame-time stats + <hook>.stats() when present)
        {"capture": "out.png", "view": "final", "scale": 1}  (settled internal-frame capture via <hook>.capture)
        {"pad": {"buttons": [0], "axes": [0.8, 0]}}   a virtual standard gamepad (0 A, 1 B, 9 start, 12-15 d-pad;
                                                axes lx ly rx ry); {"pad": null} unplugs it
      Aliases: open / url / navigate = goto, sleep = wait, press = key, js = eval, screenshot = shot.
      A minimal script (check.json), run with: node scripts/harness.mjs run check.json --strict
        { "steps": [
          { "goto": "index.html" }, { "waitFor": "window.__px && __px.ready", "timeout": 20000 },
          { "key": "ArrowRight", "action": "down" }, { "wait": 500 }, { "key": "ArrowRight", "action": "up" },
          { "pad": { "buttons": [0] } }, { "wait": 100 }, { "pad": null },
          { "eval": "__px.state()" }, { "capture": "shots/after.png" } ] }
      A longer example is scripts/selftest/steps.json (keys, mouse, shotSeq, evalToFile and perf on the self-test
      page). Its page path is relative to the skill folder, so run it there with that folder served:
        cd <skill> && node scripts/harness.mjs run scripts/selftest/steps.json --set out=<dir>

  node scripts/harness.mjs probe [--seconds 2] [--uncapped]
      Print Chrome flags, WebGL2 renderer, EXT_color_buffer_float and the measured rAF rate.

Common options
  --gpu auto|hardware|metal|vulkan|gl|swiftshader|default
                        GPU mode (auto: hardware first, SwiftShader fallback; env PX_GPU)
  --base <url>          base for relative URLs (default ${DEFAULT_BASE}: env PX_BASE, else PX_PORT; serve.mjs is started in the
                        background for the current directory if nothing listens there; --no-serve disables that)
  --hook <name>         global name of the page contract object (default ${DEFAULT_HOOK})
  --allow-errors        exit 0 even if the page threw uncaught exceptions
  --strict              also fail on console.error, failed network requests and GL errors (Chrome's "WebGL: INVALID_…" lines)
  --quiet               do not echo console.log/info/debug (warnings and errors are always shown)
  --verbose             echo Chrome's own stderr
  --chrome-arg <flag>   extra Chrome flag (repeatable)
  --uncapped            --disable-frame-rate-limit: rAF runs unthrottled, so perf reports the real ms per frame
                        (a script may also set "uncapped": true; --capped overrides it)
  --no-raf-check        skip the launch check (rAF on about:blank must be 60 +/- 1 fps, else a WARNING is printed)

Chrome: found in the usual macOS / Linux locations or on PATH; override with CHROME=/path/to/chrome.
URLs: absolute (http:, file:, data:), an existing local file path, or relative to the base, e.g. --url index.html
A step that gets no answer because the page is stuck in a loop fails with "page busy for N s", the bake stage and the
stack (where the page's JS is spinning). Time a bake outside the browser: node scripts/node-run.mjs main.js.
Exit codes: 0 ok, 1 harness/step failure (timeout, bad script, eval threw, page busy), 2 uncaught page exception (or --strict violation).
`;

const KNOWN_CLI = new Set(['allow-errors', 'strict', 'quiet', 'verbose', 'help', 'no-serve', 'uncapped', 'capped', 'no-raf-check',
  'base', 'eval', 'gpu', 'height', 'width', 'hook', 'out', 'seconds', 'set', 'timeout', 'url', 'wait', 'wait-for', 'chrome-arg']);

function parseCli(argv) {
  const bools = new Set(['allow-errors', 'strict', 'quiet', 'verbose', 'help', 'no-serve', 'uncapped', 'capped', 'no-raf-check']);
  const pos = [], opt = { set: {}, 'chrome-arg': [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') { opt.help = true; continue; }
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const eq = a.indexOf('=');
    const key = eq < 0 ? a.slice(2) : a.slice(2, eq);
    let val;
    if (bools.has(key)) val = true;
    else if (eq >= 0) val = a.slice(eq + 1);
    else {
      if (i + 1 >= argv.length) throw new Error(`option --${key} needs a value`);
      val = argv[++i];
    }
    if (!KNOWN_CLI.has(key)) throw new Error(`unknown option --${key} (see --help)`);
    if (key === 'set') {
      const j = String(val).indexOf('=');
      if (j < 0) throw new Error('--set expects key=value');
      opt.set[val.slice(0, j)] = val.slice(j + 1);
    } else if (key === 'chrome-arg') opt['chrome-arg'].push(val);
    else opt[key] = val;
  }
  return { pos, opt };
}

async function cli() {
  let parsed;
  try { parsed = parseCli(process.argv.slice(2)); } catch (e) { console.error(`harness: ${e.message}`); process.exit(1); }
  const { pos, opt } = parsed;
  const cmd = pos[0];
  if (!cmd || opt.help || cmd === 'help') { console.log(HELP); return 0; }
  if (!['shot', 'run', 'probe'].includes(cmd)) {
    console.error(`harness: unknown command "${cmd}" (shot|run|probe; see --help)`);
    // a page where the command belongs: the other scripts take the page first, this one takes a command, then --url
    let isFile = false;
    try { isFile = fs.statSync(cmd).isFile(); } catch { isFile = false; }
    if (/\.html?([?#].*)?$/i.test(cmd) || isFile) {
      console.error(`harness: to load a page and fail on its errors: node scripts/harness.mjs shot --url ${cmd} --out ${opt.out || 'shots/boot.png'} --wait-for "window.__px && __px.ready" --strict`);
      console.error(`harness: or the capture that checks as it shoots: node scripts/shot.mjs ${cmd} --out ${opt.out || 'shots/boot.png'} --strict`);
    }
    return 1;
  }

  let script = null, vars = {};
  if (cmd === 'run') {
    if (!pos[1]) { console.error('harness: usage: run <script.json> [--set key=value]'); return 1; }
    try {
      script = JSON.parse(fs.readFileSync(pos[1], 'utf8'));
    } catch (e) { console.error(`harness: cannot read script ${pos[1]}: ${e.message}`); return 1; }
    if (Array.isArray(script)) script = { steps: script };
    if (!Array.isArray(script.steps)) { console.error('harness: script must be an array of steps or { "steps": [...] }'); return 1; }
    vars = { ...(script.vars ?? {}), ...opt.set };
    script.steps = substitute(script.steps, vars);
  }
  if (cmd === 'shot' && (!opt.url || !opt.out)) { console.error('harness: usage: shot --url <url> --out <png> [...]'); return 1; }

  const num = (v, d) => (v === undefined ? d : Number(v));
  const width = num(opt.width, script?.width ?? 1280), height = num(opt.height, script?.height ?? 720);
  if (!(width > 0 && height > 0)) { console.error('harness: bad --width/--height'); return 1; }
  const timeout = num(opt.timeout, 30000);

  let page = null, code = 0;
  const t0 = Date.now();
  try {
    page = await launch({
      width, height, gpu: opt.gpu ?? process.env.PX_GPU ?? 'auto', base: opt.base ?? vars.base ?? DEFAULT_BASE, hook: opt.hook ?? vars.hook ?? DEFAULT_HOOK, print: (l) => console.log(l), quiet: !!opt.quiet,
      verbose: !!opt.verbose, args: [...(Array.isArray(script?.chromeArgs) ? script.chromeArgs : []), ...opt['chrome-arg']], autoServe: !opt['no-serve'],
      uncapped: opt.capped ? false : !!(opt.uncapped || script?.uncapped), rafCheck: !opt['no-raf-check'],
    });
    const g = page.gpu;
    console.log(`[harness] chrome up in ${Date.now() - t0}ms  ${width}x${height}  WebGL2: ${g.webgl2 ? `${g.renderer} (${g.hardware ? 'hardware' : 'SOFTWARE'}, gpu=${page.gpuMode})` : 'UNAVAILABLE'}` +
      (page.raf ? `  rAF ${page.raf.fps} fps${page.uncapped ? ' (uncapped)' : ''}` : ''));

    if (cmd === 'probe') {
      const seconds = num(opt.seconds, 2);
      const perf = await page.perf(seconds);
      const vis = await page.eval('({ visibility: document.visibilityState, dpr: devicePixelRatio, inner: [innerWidth, innerHeight], ua: navigator.userAgent })');
      console.log(JSON.stringify({ gpuMode: page.gpuMode, gpuFlags: GPU_FLAGS[page.gpuMode], gpu: g, uncapped: page.uncapped, rafAtLaunch: page.raf, raf: perf, page: vis }, null, 2));
    } else if (cmd === 'shot') {
      const url = await page.goto(opt.url, { timeout });
      console.log(`[harness] loaded ${url}`);
      if (opt['wait-for']) await page.waitFor(opt['wait-for'], { timeout });
      if (opt.eval) {
        const v = await page.eval(opt.eval, { timeout });
        console.log(v === undefined ? 'undefined' : JSON.stringify(v));
      }
      await page.wait(num(opt.wait, 500));
      const buf = await page.shot(opt.out);
      console.log(`[harness] shot ${opt.out} (${width}x${height}, ${buf.length} bytes)`);
    } else {
      await runSteps(page, script.steps);
    }
  } catch (e) {
    console.error(`[harness] ERROR: ${opt.verbose ? e.stack : e.message}`);
    code = 1;
  }
  if (page) {
    const nErr = page.errors.length, nFail = page.failedRequests.length;
    const nConsoleErr = page.console.filter((c) => c.type === 'error').length;
    console.log(`[harness] done in ${((Date.now() - t0) / 1000).toFixed(1)}s: ${page.console.length} console messages (${nConsoleErr} errors), ${nErr} uncaught exceptions, ${nFail} failed requests`);
    if (nErr && !opt['allow-errors']) {
      console.error(`[harness] FAIL: ${nErr} uncaught page exception(s) (use --allow-errors to ignore):`);
      for (const e of page.errors.slice(0, 10)) console.error(`  - ${e.split('\n').join('\n    ')}`);
      code = code || 2;
    }
    // GL errors: the lines Chrome logs for the page's WebGL context ("WebGL: INVALID_ENUM: ..."), no debug flag needed
    const nGl = page.console.filter((c) => String(c.type).startsWith('browser:') && /^WebGL: (INVALID_|OUT_OF_MEMORY|CONTEXT_LOST)/.test(String(c.text))).length;
    if (opt.strict && (nConsoleErr || nFail || nGl)) {
      console.error(`[harness] FAIL (--strict): ${nConsoleErr} console.error message(s), ${nFail} failed request(s)${nGl ? `, ${nGl} GL error(s)` : ''}`);
      code = code || 2;
    }
    await page.close().catch(() => {});
  }
  return code;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  cli().then((code) => process.exit(code ?? 0), (e) => { console.error(`[harness] fatal: ${e.stack || e}`); process.exit(1); });
}
