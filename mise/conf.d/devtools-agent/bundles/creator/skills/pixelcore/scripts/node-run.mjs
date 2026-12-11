#!/usr/bin/env node
// @ts-check
// node-run — run a pixelcore page's main module in Node, with NO browser and NO GPU: time the bake per stage, step the
// game, print its state, and on a hang say where the code is stuck. See --help.

import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseArgs, num, runMain, UsageError } from './lib/cli.mjs';

const HELP = `node-run — run a page's main module in Node (no browser, no GPU): bake times, stepping, state, hang stacks

  node scripts/node-run.mjs <main.js> [options]

  <main.js>         the module index.html loads (it may call createApp at top level; a small DOM stand-in is set up)
  --params <q>      URL parameters the app reads ("seed=3&demo=1"; --extra is the same option, as in shot / record);
                    mute=1 and baketime=1 are always added
  --ticks <n>       after the first scene is entered, run n fixed ticks (__px.step) and print ticks per second
  --state           print __px.state() (your scene's inspect(app) data) as JSON at the end
  --trace <n>       with --ticks: print one line of state every n ticks (one run, not one bake per probe):
                    tick, then the fields --fields names (default: every number and boolean of inspect())
  --fields <a,b>    the inspect() fields --trace prints ("x,y,vx,grounded,picked")
  --hold <a,b>      hold these input actions for the whole run ("right", "left,jump"): a game with nobody at the keys
                    but one direction held. With --trace it shows where the hero stops: a stop that is not the level's
                    end is a kerb, a wall or a pit the player must be told about
  --until <expr>    with --ticks: stop at the first tick where the JS expression is true; \`s\` is __px.state(),
                    e.g. --until "s.picked >= 3" or --until "s.x > 4000" (prints the tick it happened)
  --timeout <s>     a run that is still busy after s seconds is paused and its stack printed (default 20)
  --json <file>     write { bake, enterMs, ticks, tickMs, state, trace } to a file (trace: the --trace rows as
                    [{ tick, ...fields }])

What runs: createApp sees globalThis.__PX_NODE_RUN__ and uses a null renderer (engine/app/headless.js), so scene.enter
bakes, scene.update simulates, render / drawUi are called and draw nothing. The real-time loop is not started (no
requestAnimationFrame); --ticks steps it. Pass the WHOLE bake result to app.setLayers(baked) for per-stage times.

On a hang: a watchdog thread pauses the main thread through node:inspector, prints the stack and the bake stage
(ctx.stage), and kills the process (exit code 137). The same diagnosis runs in shot / record / harness for pages.
Exit codes: 0 ok · 1 the module threw · 2 bad arguments · 137 still busy after --timeout (killed).
`;

const SCRIPTS = path.dirname(fileURLToPath(import.meta.url));

/** Minimal browser stand-ins so a page module can load: document, window, location, rAF. @param {string} search */
export function installDomShim(search) {
  const g = /** @type {any} */ (globalThis);
  const noop = () => {};
  /** @type {any} */
  const el = {
    addEventListener: noop, removeEventListener: noop, focus: noop, blur: noop, setAttribute: noop, appendChild: noop,
    remove: noop, style: {}, classList: { add: noop, remove: noop, toggle: noop }, dataset: {}, textContent: '',
    width: 0, height: 0, clientWidth: 0, clientHeight: 0, tabIndex: 0,
    getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }),
  };
  g.__PX_NODE_RUN__ = true;
  if (!g.window) g.window = g;
  if (!g.document) g.document = { getElementById: () => el, querySelector: () => el, querySelectorAll: () => [], createElement: () => el, body: el, documentElement: el, addEventListener: noop, removeEventListener: noop, visibilityState: 'visible', hidden: false };
  g.location = { search, href: `http://node-run/index.html${search}`, pathname: '/index.html', hash: '' };
  if (!g.addEventListener) { g.addEventListener = noop; g.removeEventListener = noop; }
  if (!g.requestAnimationFrame) { g.requestAnimationFrame = () => 0; g.cancelAnimationFrame = noop; }
  if (!g.devicePixelRatio) g.devicePixelRatio = 1;
  // an in-memory localStorage (newer Node warns on its own unless a file is configured)
  const mem = new Map();
  const storage = { getItem: (/** @type {string} */ k) => (mem.has(k) ? mem.get(k) : null), setItem: (/** @type {string} */ k, /** @type {string} */ v) => { mem.set(k, String(v)); },
    removeItem: (/** @type {string} */ k) => { mem.delete(k); }, clear: () => mem.clear(), key: (/** @type {number} */ i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
  try { Object.defineProperty(g, 'localStorage', { value: storage, configurable: true, writable: true }); } catch { /* keep Node's */ }
  if (!g.innerWidth) { g.innerWidth = 960; g.innerHeight = 540; }
}

/**
 * Start the watchdog thread: after `seconds` it pauses the main thread (node:inspector), prints the stack + bake stage
 * and kills the process. Returns { armed, stop }: await armed before the busy work, await stop() at the end.
 * @param {number} seconds
 */
export function startWatchdog(seconds) {
  const busyUrl = pathToFileURL(path.join(SCRIPTS, 'lib', 'busy.mjs')).href;
  const code = `
const { Session } = require('node:inspector');
const { parentPort, workerData } = require('node:worker_threads');
const fs = require('node:fs');
const s = new Session(); s.connectToMainThread();
const keep = setInterval(() => {}, 1000);
const post = (m, p) => new Promise((res, rej) => s.post(m, p || {}, (e, r) => (e ? rej(e) : res(r))));
const urls = new Map();
s.on('Debugger.scriptParsed', (m) => { if (m.params.url) urls.set(m.params.scriptId, m.params.url); });
let wanted = false;
s.on('Debugger.paused', async (m) => {
  if (!wanted) { post('Debugger.resume').catch(() => {}); return; }
  const busy = await import(workerData.busyUrl);
  let stage = null;
  for (const c of m.params.callFrames.slice(0, 40)) {
    try {
      const r = await post('Debugger.evaluateOnCallFrame', { callFrameId: c.callFrameId, returnByValue: true, silent: true,
        expression: "(typeof ctx === 'object' && ctx !== null && typeof ctx.stage === 'string') ? ctx.stage : ''" });
      if (r.result && r.result.value) { stage = r.result.value; break; }
    } catch {}
  }
  const info = { seconds: workerData.seconds, frames: busy.framesOf(m.params.callFrames, urls), stage };
  fs.writeSync(2, 'node-run: ' + busy.busyMessage(info, 'the module').replace('page busy', 'still busy') + '\\n');
  process.kill(process.pid, 'SIGKILL');
});
parentPort.on('message', (msg) => { if (msg === 'stop') { clearInterval(keep); s.disconnect(); process.exit(0); } });
post('Debugger.enable').then(() => {
  parentPort.postMessage('armed');
  setTimeout(() => { wanted = true; post('Debugger.pause').catch(() => {}); }, workerData.seconds * 1000);
});`;
  const w = new Worker(code, { eval: true, workerData: { seconds, busyUrl } });
  const armed = new Promise((res) => w.once('message', res));
  const exited = new Promise((res) => w.once('exit', res));
  return { armed, stop: async () => { w.postMessage('stop'); await exited; } };
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { bools: ['state'], known: ['params', 'extra', 'ticks', 'timeout', 'json', 'trace', 'fields', 'until', 'hold'] });
  if (opt.help) { console.log(HELP); return 0; }
  const file = pos[0];
  if (!file) throw new UsageError('missing <main.js>');
  if (!fs.existsSync(file)) throw new UsageError(`no such file: ${file}`);
  const timeout = num(opt.timeout, 'timeout', 20);
  const ticks = opt.ticks !== undefined ? Math.max(0, Math.round(num(opt.ticks, 'ticks'))) : 0;
  const extra = String(opt.params || opt.extra || '').replace(/^[?&]/, '');
  installDomShim(`?mute=1&baketime=1${extra ? '&' + extra : ''}`);
  const dog = startWatchdog(timeout);
  // signals from the watchdog thread need it armed before the main thread gets busy
  await dog.armed;
  const t0 = performance.now();
  try {
    await import(pathToFileURL(path.resolve(file)).href);
  } catch (e) {
    await dog.stop();
    const msg = /** @type {any} */ (e).stack || String(e);
    console.error(`node-run: ${file} threw while loading:\n${msg.split('\n').slice(0, 8).join('\n')}`);
    if (/is not defined|is not a function|Cannot read properties of null/.test(msg)) {
      console.error('node-run: the module uses a browser API the stand-in lacks. Keep DOM / WebGL calls out of scene.enter and\n' +
        '  the bake (createApp gets a null renderer here), or move the bake into its own module and import that.');
    }
    return 1;
  }
  const loadMs = performance.now() - t0;
  const g = /** @type {any} */ (globalThis);
  const px = g.__px;
  /** @type {Record<string, any>} */
  const out = { file, loadMs: Math.round(loadMs * 10) / 10, bake: null, enterMs: null, ticks: 0, tickMs: null, state: null };
  if (!px) {
    console.log(`node-run: ${file} loaded in ${out.loadMs} ms (no window.__px: createApp was not called, nothing to step)`);
  } else {
    // the real-time loop never runs here (no requestAnimationFrame): wait for the first scene's (async) enter
    for (let i = 0; i < 200 && !px.ready && !px.app.error; i++) await new Promise((r) => setTimeout(r, 10));
    out.bake = px.bake(); out.enterMs = px.app.enterMs;
    console.log(`node-run: ${file} loaded in ${out.loadMs} ms; scene "${px.app.sceneName}" entered in ${(px.app.enterMs || 0).toFixed(1)} ms` +
      (out.bake && out.bake.stages.length ? `, bake ${out.bake.totalMs} ms` : ' (per-stage times: app.setLayers(baked) with the whole bake result)'));
    if (opt.hold) {
      const script = px.input;
      if (!script || typeof script.hold !== 'function') throw new UsageError('--hold: the page has no input to hold (createApp with input: { preset })');
      const have = /** @type {string[]} */ ((px.app.input && px.app.input.actions) || []);
      for (const a of String(opt.hold).split(',').map((x) => x.trim()).filter(Boolean)) {
        if (have.length && !have.includes(a)) throw new UsageError(`--hold: the page has no action "${a}" (its actions: ${have.join(' ')})`);
        script.hold(a);
      }
    }
    const every = opt.trace !== undefined ? Math.max(1, Math.round(num(opt.trace, 'trace'))) : 0;
    const fields = opt.fields ? String(opt.fields).split(',').map((f) => f.trim()).filter(Boolean) : null;
    /** @type {((s: any) => boolean) | null} */
    let until = null;
    if (opt.until) { try { until = /** @type {any} */ (new Function('s', `return (${opt.until});`)); } catch (e) { throw new UsageError(`--until: ${/** @type {any} */ (e).message}`); } }
    const row = (/** @type {any} */ st) => {
      const keys = fields ?? Object.keys(st).filter((k) => typeof st[k] === 'number' || typeof st[k] === 'boolean').filter((k) => k !== 'sceneTick');
      return keys.map((k) => `${k}=${typeof st[k] === 'number' ? +st[k].toFixed(2) : st[k]}`).join(' ');
    };
    if (ticks && (every || until)) {
      const t1 = performance.now();
      let done = 0;
      for (; done < ticks;) {
        const n = every ? Math.min(every, ticks - done) : 1;
        px.step(n); done += n;
        const st = px.state();
        if (every && done % every === 0) { console.log(`tick ${String(done).padStart(6)}  ${row(st)}`); (out.trace ??= []).push({ tick: done, ...Object.fromEntries((fields ?? Object.keys(st).filter((k) => (typeof st[k] === 'number' || typeof st[k] === 'boolean') && k !== 'sceneTick')).map((k) => [k, st[k]])) }); }
        if (until && until(st)) { console.log(`node-run: --until true at tick ${done} (${(done / 60).toFixed(2)} s): ${row(st)}`); out.until = done; break; }
      }
      if (until && out.until === undefined) console.log(`node-run: --until never true in ${ticks} ticks`);
      const ms = performance.now() - t1;
      out.ticks = done; out.tickMs = Math.round((ms / Math.max(1, done)) * 1000) / 1000;
      console.log(`node-run: ${done} ticks (${(done / 60).toFixed(1)} s of game time) in ${ms.toFixed(0)} ms`);
    } else if (ticks) {
      const t1 = performance.now();
      px.step(ticks);
      const ms = performance.now() - t1;
      out.ticks = ticks; out.tickMs = Math.round((ms / ticks) * 1000) / 1000;
      console.log(`node-run: ${ticks} ticks (${(ticks / 60).toFixed(1)} s of game time) in ${ms.toFixed(0)} ms = ${Math.round(ticks / (ms / 1000))} ticks/s`);
    }
    if (opt.state) { out.state = px.state(); console.log(JSON.stringify(out.state, null, 2)); }
  }
  await dog.stop();
  if (opt.json) fs.writeFileSync(String(opt.json), JSON.stringify(out, null, 2));
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('node-run', main);
