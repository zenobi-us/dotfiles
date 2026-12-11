// @ts-check
// Thin app framework: one fixed 1/60 s loop, a scene stack, input sampled FIRST every tick, fades /
// transitions that wait for the renderer, URL parameters, and the page contract (window.__px, debug.js).
// It is optional — everything below uses only public engine APIs — but it is what the starter and the
// scripts (shot / record / rigid / harness) expect.
//
//   const app = await createApp({
//     canvas, width: 640, height: 360, seed: 1,
//     scenes: { title: TitleScene, play: (app, data) => createPlayScene(app, data) },
//     initial: 'title',
//     input: { preset: 'platformer' },          // or an Input; omit for the platformer preset
//     audio: { manifestUrl: 'audio/manifest.json' },   // or an audio instance; omit for none
//   });
//   app.start();
//
// SCENE (all members optional):
//   enter(app, data)  → void | Promise     build / bake here (a Promise holds the transition on black)
//   exit(app)
//   update(dt, app)                         one fixed tick (only the top scene, and scenes under a non-modal one)
//   frozenUpdate(dt, app)                   during hitstop instead of update (particles, shake, HUD)
//   render(r, alpha, app)                   world drawing into r.batch / r.fx / r.addLight (bottom → top)
//   drawUi(ui, app)                         screen-space UI (skipped with ?nohud=1 / __px.set({ hud: false }))
//   camera                                  { x, y, shakeX?, shakeY?, interp?(alpha, out) } — the topmost opaque
//                                           scene's camera is handed to r.begin()
//   cameras                                 { name: { x, y } | [x, y] | { cx, cy } | (app) => … }: NAMED views of the
//                                           scene. ?cam=<name> / __px.set({ cam: 'name' }) / app.setCam('name') shows
//                                           one (a still's framing, a wide establishing view, a close-up); ?cam=x,y
//                                           stays a place. A name no scene declares is left to the scene: app.camName
//   time(t, app)                            films / stills: pose everything at scene time t seconds (__px.time);
//                                           without it the app replays the scene deterministically up to t
//   set(extras, app)                        app-defined __px.set() keys
//   inspect(app)                            → plain data: your game state for __px.state() (debugging, tests)
//   boxes(app)                              → [{ name, x, y, w, h }] world px: actor boxes for __px.boxes() / shot --box
//   score                                   createScore(...) (audio/score.js): sound keyed to the scene clock; the app
//                                           plays it live every tick and record.mjs --audio renders it for a film
//   modal (default true)                    scenes below a modal scene do not update
//   transparent (default false)             scenes below a transparent scene still render (pause overlays)
// A scene entry in `scenes` may be an object (kept between entries) or a factory (app, data) => scene (fresh).
//
// The app owns: app.loop (core/loop), app.input (core/input), app.events (core/events), app.rng (seeded,
// re-forked per scene entry as app.sceneRng), app.audio, app.renderer, app.feel (if you create one and assign it,
// app ticks it). Timings are in ticks; app.tick counts every tick, app.sceneTick restarts on scene entry.
//
// YOUR OWN URL PARAMETERS: every parameter is kept as a string in app.params.raw; read one with a typed default:
//   const demo = app.param('demo', false);      // ?demo=1 -> true ('0' / 'false' / 'off' -> false)
//   const level = app.param('level', 1);        // ?level=3 -> 3 (not a number -> the default)
//   const mode = app.param('mode', 'day');      // ?mode=night -> 'night'
// readParam(location.search, name, fallback) does the same before createApp (to pick the initial scene).
//
// NO GPU: with globalThis.__PX_NODE_RUN__ set (scripts/node-run.mjs) the app uses createNullRenderer (app/headless.js):
// scenes enter, bake, update and render with nothing drawn, so a bake can be timed and a game stepped in Node.
// FX SWITCH: ?nofx=1 (or nopasses=fx) sets app.fx = false and drops every r.fx primitive of the frame. Draw any
// other moving weather / air that sits BEHIND the play plane only `if (app.fx)`, so `rigid.mjs --nofx` checks
// the background light alone.
// BAKE TIMES: app.setLayers(baked) with the WHOLE bakeScene result keeps its per-stage ms (app.bake, __px.bake(),
// __px.stats().bake); ?baketime=1 also prints them to the console on every scene entry. app.enterMs = the last
// scene.enter() time (a Promise from enter counts until it resolves).
// AIR SWITCH: ?noair=1 sets renderer.fx.skipAir = true: only fx drawn under fx.style({ air: true }) (weather, moving
// volumes) is dropped; glows, streaks and layer-anchored blinking stay. `rigid.mjs --noair` adds it.

import { createLoop, STEP } from '../core/loop.js';
import { createInput } from '../core/input.js';
import { createEvents } from '../core/events.js';
import { makeRng, hashString } from '../core/rng.js';
import { setFrame, frameScale, peekFrame } from '../core/scale.js';
import { createAudio } from '../audio/audio.js';
import { installPageContract } from './debug.js';
import { createNullRenderer } from './headless.js';
import { scaleUi, uiUnit } from '../ui/ui.js';

export { createNullRenderer };

/**
 * @typedef {Object} Scene
 * @property {string} [name]
 * @property {(app: App, data?: any) => (void | Promise<void>)} [enter]
 * @property {(app: App) => void} [exit]
 * @property {(dt: number, app: App) => void} [update]
 * @property {(dt: number, app: App) => void} [frozenUpdate]
 * @property {(r: any, alpha: number, app: App) => void} [render]
 * @property {(ui: any, app: App) => void} [drawUi]
 * @property {(t: number, app: App) => void} [time]
 * @property {(extras: Record<string, any>, app: App) => void} [set]
 * @property {(app: App) => Record<string, any>} [inspect]   game state as plain data (__px.state())
 * @property {(app: App) => Array<{ name: string, x: number, y: number, w: number, h: number }>} [boxes]  world px (__px.boxes())
 * @property {{ loop: number, update: (t: number, audio: any) => void, seek: (t: number) => void, stop: () => void, events: (t0: number, t1: number, origin?: number) => any[] }} [score]  audio/score.js
 * @property {{ x: number, y: number, shakeX?: number, shakeY?: number, interp?: (alpha: number, out: {x: number, y: number}) => any }} [camera]
 * @property {boolean} [modal]
 * @property {boolean} [transparent]
 *
 * @typedef {Scene | ((app: App, data?: any) => Scene)} SceneEntry
 *
 * @typedef {Object} AppParams   parsed URL parameters (all optional)
 * @property {number} [seed] @property {boolean} [paused] @property {number} [t]
 * @property {{ x: number, y: number }} [cam] @property {string} [camName]   cam=x,y · cam=<name> (a scene's named camera)
 * @property {string} [view] @property {boolean} [nohud]
 * @property {'high' | 'med' | 'low' | 'auto'} [q] @property {string} [nopasses] @property {boolean} [mute]
 * @property {number} [scale]
 * @property {boolean} [nofx]                ?nofx=1 or nopasses=fx: no r.fx drawing (app.fx = false)
 * @property {boolean} [noair]               ?noair=1: fx drawn as air is dropped (renderer.fx.skipAir = true)
 * @property {boolean} [baketime]            ?baketime=1: console.info the enter time + per-stage bake ms on every scene entry
 * @property {Record<string, any>} [env]     LightEnv patch from env=<json> (deep-merged into every setEnvironment)
 * @property {string} [envError]             why env=<json> could not be parsed
 * @property {Record<string, string>} raw   every parameter as a string
 *
 * @typedef {Object} TransitionOptions
 * @property {number} [out]     fade-out ticks (default 11)
 * @property {number} [hold]    black ticks after the new scene entered (default 2; also waits for renderer.lightPending ≤ 90 ticks)
 * @property {number} [in]      fade-in ticks (default 14)
 * @property {number} [color]   0xRRGGBB (default black)
 *
 * @typedef {Object} AppOptions
 * @property {HTMLCanvasElement | null} [canvas]
 * @property {number} [width]                      internal resolution (default 640 × 360)
 * @property {number} [height]
 * @property {number} [unit]                       pin the frame unit k (core/scale.js; default: shorter side / 360)
 * @property {'frame' | number} [uiUnit]            px per UI unit of the batch handed to drawUi (ui/ui.js scaleUi): 'frame' = the
 *                                                 rule uiUnit(app) (2 from 960 × 540 up), a number pins it; default 1 (drawUi gets
 *                                                 renderer.ui itself). app.uiUnit is the number in use
 * @property {Record<string, SceneEntry>} scenes
 * @property {string} initial
 * @property {any} [initialData]
 * @property {number} [seed]                       default 1 (URL ?seed= wins)
 * @property {any} [audio]                         audio instance, or createAudio options, or omitted/null = no audio
 * @property {any} [input]                         Input instance, or createInput options
 * @property {any} [renderer]                      renderer instance, or (canvas, opts) => renderer; omitted: gfx/renderer.js
 * @property {Record<string, any>} [rendererOptions]   merged into the createRenderer options
 * @property {string | AppParams} [params]         URL search string or parsed params (default location.search)
 * @property {boolean} [pageContract]              install window.__px (default true when a window exists)
 * @property {boolean} [pointer]                   attach input.pointer to the canvas (default true)
 * @property {(app: App) => void} [onTick]         after every tick (tools)
 * @property {{ now?: () => number, raf?: any, caf?: any }} [clock]   loop injection (Node tests)
 */

/**
 * Parse the URL parameters the starter honours: seed, paused=1, t=<sec>, cam=x,y | cam=<name>, view=<debug view>, nohud=1,
 * q=high|med|low|auto, nopasses=a,b, nofx=1, noair=1, baketime=1, mute=1, scale=n, env=<json LightEnv patch> (URL-encoded JSON, deep-merged
 * into every renderer.setEnvironment: try light settings without editing code — shot.mjs --vary sweeps them).
 * Every parameter, known or not, is also in `raw` as a string (read your own with readParam / app.param).
 * @param {string} [search]
 * @returns {AppParams}
 */
export function parseParams(search = '') {
  /** @type {Record<string, string>} */
  const raw = {};
  const s = search.startsWith('?') ? search.slice(1) : search;
  for (const part of s.split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    const k = decodeURIComponent(i < 0 ? part : part.slice(0, i));
    raw[k] = i < 0 ? '1' : decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' '));
  }
  /** @type {AppParams} */
  const p = { raw };
  const num = (/** @type {string} */ k) => { const v = Number(raw[k]); return raw[k] !== undefined && Number.isFinite(v) ? v : undefined; };
  const flag = (/** @type {string} */ k) => raw[k] !== undefined && raw[k] !== '0' && raw[k] !== 'false';
  if (num('seed') !== undefined) p.seed = /** @type {number} */ (num('seed')) >>> 0;
  if (raw.paused !== undefined) p.paused = flag('paused');
  if (num('t') !== undefined) p.t = num('t');
  if (raw.cam) {
    // cam=x,y is a place (the view's top-left, world px); anything else is a NAME: the top scene's `cameras[name]`
    // when it has one, and in any case what the scene reads with app.param('cam', '') (for example ?cam=still, ?cam=wide)
    const [x, y] = raw.cam.split(',').map(Number);
    if (raw.cam.includes(',') && Number.isFinite(x) && Number.isFinite(y)) p.cam = { x, y };
    else p.camName = raw.cam;
  }
  if (raw.view) p.view = raw.view;
  if (raw.nohud !== undefined) p.nohud = flag('nohud');
  if (raw.q === 'high' || raw.q === 'med' || raw.q === 'low' || raw.q === 'auto') p.q = raw.q;
  if (raw.nopasses) p.nopasses = raw.nopasses;
  if (flag('nofx') || (raw.nopasses !== undefined && raw.nopasses.split(',').map((x) => x.trim()).includes('fx'))) p.nofx = true;
  if (flag('noair')) p.noair = true;
  if (flag('baketime')) p.baketime = true;
  if (raw.mute !== undefined) p.mute = flag('mute');
  if (num('scale') !== undefined) p.scale = num('scale');
  if (raw.env) {
    try { const e = JSON.parse(raw.env); if (e && typeof e === 'object' && !Array.isArray(e)) p.env = e; else p.envError = 'not a JSON object'; }
    catch (err) { p.envError = String(/** @type {any} */ (err).message || err); }
  }
  return p;
}

/**
 * Read one URL parameter with a typed default: the fallback's type decides the parse. A number fallback gives a
 * number (unparsable -> fallback); a boolean gives a flag (present -> true; '0', 'false', 'off' -> false); a string
 * gives the raw string. Missing -> fallback.
 * @template T
 * @param {string | AppParams | Record<string, string>} params   a search string, parsed params, or params.raw
 * @param {string} name @param {T} fallback
 * @returns {T}
 */
export function readParam(params, name, fallback) {
  const raw = typeof params === 'string' ? parseParams(params).raw
    : params && typeof params.raw === 'object' && params.raw !== null ? /** @type {Record<string, string>} */ (params.raw)
      : /** @type {Record<string, string>} */ (params || {});
  const v = raw[name];
  if (v === undefined) return fallback;
  if (typeof fallback === 'number') { const n = Number(v); return /** @type {any} */ (v.trim() !== '' && Number.isFinite(n) ? n : fallback); }
  if (typeof fallback === 'boolean') return /** @type {any} */ (!(v === '0' || v === 'false' || v === 'off' || v === 'no'));
  return /** @type {any} */ (v);
}

/**
 * The env with the page's `env=<json>` URL patch already merged in. Build palettes from THIS when they read env values
 * (mixRamps / litRamp from the key colour): the patch then reaches them at module load, so `shot.mjs --vary` light
 * sweeps change the palette too. (setEnvironment merges the same patch again later: same result.)
 *   const ENV = withUrlEnv({ palette: 'p', sun: { color: [1, 0.8, 0.6], … }, … });   // module constant
 *   registerPalette('p', buildPalette({ ramps: [...mixRamps(STONE, [ENV.sun.color])] }));
 * @template {Record<string, any>} E @param {E} env @param {string} [search] default location.search
 * @returns {E}
 */
export function withUrlEnv(env, search) {
  const s = search ?? (typeof location !== 'undefined' ? location.search : '');
  const p = parseParams(s);
  return p.env ? /** @type {E} */ (mergeEnv(env, p.env)) : env;
}

/**
 * Deep-merge a LightEnv patch into an env: objects merge key by key, everything else (numbers, arrays, null) replaces.
 * Returns a new object; neither input is changed.
 * @param {Record<string, any>} base @param {Record<string, any> | null | undefined} patch
 * @returns {Record<string, any>}
 */
export function mergeEnv(base, patch) {
  if (!patch) return base;
  /** @type {Record<string, any>} */
  const out = { ...base };
  for (const k of Object.keys(patch)) {
    const v = patch[k], b = out[k];
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && b && typeof b === 'object' && !Array.isArray(b) ? mergeEnv(b, v) : v;
  }
  return out;
}

/**
 * @typedef {ReturnType<typeof makeApp>} App
 */

/**
 * Create the app, its renderer (unless headless), input and audio, enter the initial scene and render the first
 * frame. Resolves once the initial scene's enter() has finished. Call app.start() to run in real time.
 * @param {AppOptions} opts
 * @returns {Promise<App>}
 */
export async function createApp(opts) {
  const g = /** @type {any} */ (globalThis);
  const params = typeof opts.params === 'object' ? opts.params
    : parseParams(opts.params ?? (g.location ? String(g.location.search) : ''));
  const ambient = peekFrame();
  // no size given: the ambient frame (setFrame; 640 × 360 until someone sets it)
  const given = opts.renderer && typeof opts.renderer === 'object' && opts.renderer.width > 0 && opts.renderer.height > 0 ? opts.renderer : null;
  const width = opts.width ?? (given ? given.width : ambient.w), height = opts.height ?? (given ? given.height : ambient.h);
  // the frame every size-bound default scales against (core/scale.js); `unit` pins k for the whole project
  // (a frame already set at this size keeps its pinned unit)
  setFrame(width, height, opts.unit ?? (ambient.w === width && ambient.h === height ? ambient.k : undefined));

  // ---- renderer
  let renderer = null;
  if (opts.renderer && typeof opts.renderer === 'object') renderer = opts.renderer;
  else if (g.__PX_NODE_RUN__) renderer = createNullRenderer(width, height);   // scripts/node-run.mjs: no GPU, all scene code runs
  else if (opts.canvas || typeof opts.renderer === 'function') {
    const rOpts = { width, height, ...(opts.rendererOptions ?? {}) };
    if (params.q && params.q !== 'auto') rOpts.quality = params.q;
    if (params.nopasses) rOpts.nopasses = params.nopasses;
    if (params.scale) rOpts.scale = params.scale;
    const make = typeof opts.renderer === 'function' ? opts.renderer : (await import('../gfx/renderer.js')).createRenderer;
    renderer = make(opts.canvas, rOpts);
    if (params.q === 'auto' && typeof renderer.setAutoQuality === 'function') renderer.setAutoQuality(true);
  }
  if (renderer && params.view) renderer.debugView = params.view;
  if (renderer && params.noair && renderer.fx) renderer.fx.skipAir = true;   // ?noair=1: drop fx drawn as air
  // env=<json> / __px.set({ env }): a LightEnv patch merged into whatever the scenes set (scene code stays untouched)
  /** @type {{ base: Record<string, any> | null, patch: Record<string, any> | null }} */
  const envState = { base: null, patch: params.env ?? null };
  if (params.envError && g.console) g.console.error(`pixelcore: env= URL parameter ignored (${params.envError})`);
  if (renderer && typeof renderer.setEnvironment === 'function') {
    const setEnv = renderer.setEnvironment.bind(renderer);
    renderer.setEnvironment = (/** @type {any} */ env, /** @type {any[]} */ ...rest) => { envState.base = env; return setEnv(mergeEnv(env, envState.patch), ...rest); };
    /** @type {any} */ (renderer).patchEnvironment = (/** @type {Record<string, any> | null} */ patch) => {
      envState.patch = patch ? mergeEnv(envState.patch ?? {}, patch) : null;
      if (envState.base) setEnv(mergeEnv(envState.base, envState.patch));
      return envState.patch;
    };
  }

  // ---- input / audio
  const input = opts.input && typeof opts.input.update === 'function' ? opts.input : createInput(opts.input ?? {});
  let audio = null;
  if (opts.audio && typeof opts.audio.play === 'function') audio = opts.audio;
  else if (opts.audio) audio = createAudio({ ...opts.audio, muted: params.mute === true || opts.audio.muted === true });

  const app = makeApp(opts, params, renderer, input, audio, width, height);
  // pointer -> view px through the renderer's present layout (letterbox + integer scale)
  if (opts.canvas && renderer && typeof renderer.clientToView === 'function' && input.pointer && opts.pointer !== false) {
    input.pointer.attach(opts.canvas, (/** @type {number} */ cx, /** @type {number} */ cy) => renderer.clientToView(cx, cy));
  }
  // audio traces (record.mjs --audio) are timed on the simulation clock, so they line up with stepped frames
  if (audio && typeof audio.setClock === 'function') audio.setClock(() => app.tick * STEP);
  if (opts.pageContract !== false && (typeof g.window !== 'undefined' || opts.pageContract === true)) installPageContract(app);
  await app.enterInitial();
  return app;
}

/**
 * @param {AppOptions} opts @param {AppParams} params @param {any} renderer @param {any} input @param {any} audio
 * @param {number} width @param {number} height
 */
function makeApp(opts, params, renderer, input, audio, width, height) {
  const g = /** @type {any} */ (globalThis);
  const clockMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const seed = (params.seed ?? opts.seed ?? 1) >>> 0;
  const events = createEvents();
  /** @type {Array<{ name: string, scene: Scene, data: any }>} */
  const stack = [];
  const camOut = { x: 0, y: 0 }, camNamed = { x: 0, y: 0 };
  /**
   * A NAMED camera of the scenes on screen: the topmost scene with a `cameras` table that has the name. An entry is
   * { x, y } (the view's top-left, world px), [x, y], { cx, cy } (the view's centre) or a function (app) => any of
   * those (a camera that follows something). Returns null when no scene knows the name.
   * @param {string} name @returns {{ x: number, y: number } | null}
   */
  function namedCam(name) {
    for (let i = stack.length - 1; i >= 0; i--) {
      const t = stack[i].scene.cameras;
      let e = t ? t[name] : undefined;
      if (e === undefined) continue;
      if (typeof e === 'function') e = e(app);
      if (!e) return null;
      if (Array.isArray(e)) { camNamed.x = +e[0]; camNamed.y = +e[1]; }
      else if (Number.isFinite(e.cx) && Number.isFinite(e.cy)) { camNamed.x = e.cx - width / 2; camNamed.y = e.cy - height / 2; }
      else { camNamed.x = +e.x; camNamed.y = +e.y; }
      return Number.isFinite(camNamed.x) && Number.isFinite(camNamed.y) ? camNamed : null;
    }
    return null;
  }
  let fpsT = 0, fpsN = 0, fps = 0, lastNow = 0;
  /** @type {null | { phase: 'out' | 'enter' | 'hold' | 'in', t: number, o: Required<TransitionOptions>, name: string, data: any, pending: Promise<void> | null, done: boolean, resolve: () => void }} */
  let tr = null;
  let fadeAlpha = 0;
  let fadeColor = 0x000000;

  /** @param {string} name @param {any} data */
  function instantiate(name, data) {
    const entry = opts.scenes[name];
    if (!entry) throw new Error(`app: no scene "${name}" (have: ${Object.keys(opts.scenes).join(', ')})`);
    const scene = typeof entry === 'function' ? entry(app, data) : entry;
    if (!scene.name) scene.name = name;
    return scene;
  }

  /** consume every buffered press so the press that closed / opened a scene never leaks into the next */
  function consumeAll() { for (const a of input.actions) input.consume(a); }

  /** @param {string} name @param {any} data @returns {void | Promise<void>} */
  function enterScene(name, data) {
    const scene = instantiate(name, data);
    stack.push({ name, scene, data });
    app.sceneTick = 0;
    app.sceneRng = app.rng.fork(hashString(name));
    if (!scene.enter) return undefined;
    const t0 = clockMs();
    const r = scene.enter(app, data);
    if (r && typeof r.then === 'function') return r.then(() => { app.enterMs = clockMs() - t0; reportBake(name); });
    app.enterMs = clockMs() - t0;
    reportBake(name);
    return r;
  }

  /** ?baketime=1: print the scene's enter time and the bake's per-stage ms (console.info). @param {string} name */
  function reportBake(name) {
    if (!params.baketime || !g.console) return;
    const b = app.bake && app.bake.scene === name ? app.bake : null;
    const head = `[bake] scene "${name}": enter ${app.enterMs.toFixed(1)} ms`;
    if (!b) { g.console.info(`${head} (per-stage times: pass the whole bakeScene result to app.setLayers(baked))`); return; }
    const rows = b.stages.map((st) => `  ${st.name.padEnd(18)} ${st.ms.toFixed(1).padStart(8)} ms`).join('\n');
    g.console.info(`${head}, bake ${b.totalMs.toFixed(1)} ms (${b.msPerScreen.toFixed(1)} ms per screen)\n${rows}${b.warnings.length ? `\n  warnings: ${b.warnings.join(' | ')}` : ''}`);
  }

  /** @param {Scene} scene */
  function leave(scene) {
    if (scene.exit) scene.exit(app);
    if (scene.score && typeof scene.score.stop === 'function') scene.score.stop();
  }

  function exitAll() {
    while (stack.length) leave(/** @type {any} */ (stack.pop()).scene);
  }

  /** The scenes that update this tick: the top, plus scenes below non-modal ones. */
  function updating() {
    let i = stack.length - 1;
    while (i > 0 && stack[i].scene.modal === false) i--;
    return i < 0 ? 0 : i;
  }
  /** Index of the lowest scene that renders: scenes below a transparent one render too. */
  function lowestVisible() {
    let i = stack.length - 1;
    while (i > 0 && stack[i].scene.transparent) i--;
    return i < 0 ? 0 : i;
  }

  /** @param {number} dt */
  function update(dt) {
    app.tick++;
    input.update();                                   // input FIRST, once per tick
    if (tr) stepTransition();
    if (!tr || tr.phase === 'in') {
      const snap = stack.slice(updating());
      for (let i = snap.length - 1; i >= 0; i--) {
        const s = snap[i];
        if (!stack.includes(s)) continue;             // popped by a scene above this tick
        if (s.scene.update) s.scene.update(dt, app);
      }
      app.sceneTick++;
      // a scene's score (audio/score.js) plays from the scene clock, the same time render() reads; not during a seek hold
      const top = stack[stack.length - 1];
      if (top && top.scene.score && audio && app.timeOverride === null) top.scene.score.update(app.loop.frame * STEP + app.timeOffset, audio);
    }
    if (app.feel && typeof app.feel.tick === 'function') app.feel.tick(dt);
    if (opts.onTick) opts.onTick(app);
  }

  /** @param {number} dt */
  function frozenUpdate(dt) {
    app.tick++;
    input.update();
    const top = stack[stack.length - 1];
    if (top && top.scene.frozenUpdate) top.scene.frozenUpdate(dt, app);
    if (app.feel && typeof app.feel.tick === 'function') app.feel.tick(dt);
    if (opts.onTick) opts.onTick(app);
  }

  function stepTransition() {
    if (!tr) return;
    const o = tr.o;
    tr.t++;
    if (tr.phase === 'out') {
      fadeAlpha = o.out > 0 ? Math.min(1, tr.t / o.out) : 1;
      if (tr.t >= o.out) {
        tr.phase = 'enter'; tr.t = 0; fadeAlpha = 1;
        exitAll();
        consumeAll();
        const r = enterScene(tr.name, tr.data);
        if (r && typeof r.then === 'function') {
          const cur = tr;
          tr.pending = r.then(() => { cur.done = true; }, (e) => { cur.done = true; app.error = e; console.error(e); });
        } else tr.done = true;
      }
    } else if (tr.phase === 'enter') {
      fadeAlpha = 1;
      if (tr.done) { tr.phase = 'hold'; tr.t = 0; app.loop.resetAccumulator(); }
    } else if (tr.phase === 'hold') {
      fadeAlpha = 1;
      const waiting = renderer && renderer.lightPending && tr.t < 90;
      if (tr.t >= o.hold && !waiting) { tr.phase = 'in'; tr.t = 0; }
    } else {
      fadeAlpha = o.in > 0 ? Math.max(0, 1 - tr.t / o.in) : 0;
      if (tr.t >= o.in) { fadeAlpha = 0; const res = tr.resolve; tr = null; res(); }
    }
  }

  /** @param {number} alpha */
  function render(alpha) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (lastNow) { fpsT += now - lastNow; fpsN++; if (fpsT >= 500) { fps = (fpsN * 1000) / fpsT; fpsT = 0; fpsN = 0; } }
    lastNow = now;
    app.frames++;
    if (!renderer) { if (!tr) app.ready = true; return; }
    const lo = lowestVisible();
    // camera: the topmost opaque scene's
    let cam = null;
    for (let i = stack.length - 1; i >= lo; i--) { if (stack[i].scene.camera) { cam = stack[i].scene.camera; break; } }
    const named = app.camName && !app.camOverride ? namedCam(app.camName) : null;
    if (app.camOverride) { camOut.x = app.camOverride.x; camOut.y = app.camOverride.y; }
    else if (named) { camOut.x = named.x; camOut.y = named.y; }
    else if (cam && typeof cam.interp === 'function') cam.interp(alpha, camOut);
    else if (cam) { camOut.x = cam.x; camOut.y = cam.y; }
    else { camOut.x = 0; camOut.y = 0; }
    if (typeof renderer.setScreenShake === 'function') {
      const live = cam && !app.camOverride && !named && !tr;
      renderer.setScreenShake(live ? cam.shakeX || 0 : 0, live ? cam.shakeY || 0 : 0);
    }
    const t = app.timeOverride !== null ? app.timeOverride : (app.loop.frame + alpha) * STEP + app.timeOffset;
    renderer.begin(camOut, t);
    for (let i = lo; i < stack.length; i++) { const s = stack[i].scene; if (s.render) s.render(renderer, alpha, app); }
    if (!app.fx && renderer.fx && typeof renderer.fx.clear === 'function') renderer.fx.clear();   // ?nofx=1
    if (app.hud && renderer.ui) { const ui = app.uiUnit > 1 ? scaleUi(renderer.ui, app.uiUnit) : renderer.ui; for (let i = lo; i < stack.length; i++) { const s = stack[i].scene; if (s.drawUi) s.drawUi(ui, app); } }
    if (fadeAlpha > 0 && renderer.ui) renderer.ui.rect(0, 0, width, height, fadeColor, fadeAlpha);
    renderer.end();
    if (audio && typeof audio.setListener === 'function') { audio.setListener(camOut.x + width / 2, camOut.y + height / 2); audio.update(); }
    if (!app.firstFrame) {
      app.firstFrame = true;
      if (!renderer.lightPending) app.ready = true;
    } else if (!app.ready && !renderer.lightPending && !tr) app.ready = true;
  }

  const loop = createLoop({ update, frozenUpdate, render, now: opts.clock?.now, raf: opts.clock?.raf, caf: opts.clock?.caf });

  const app = {
    opts, params, width, height, frame: frameScale(), seed, renderer, input, audio, events, loop,
    rng: makeRng(seed),
    /** this scene's rng (re-forked from the app seed + scene name on every entry) */
    sceneRng: makeRng(seed),
    /** @type {any} assign a feel bridge (app/feel.js) to have it ticked */
    feel: null,
    tick: 0,
    sceneTick: 0,
    frames: 0,
    hud: params.nohud !== true,
    /** px per UI unit of the batch drawUi gets (createApp({ uiUnit }); 1 = renderer.ui as it is) */
    uiUnit: opts.uiUnit === 'frame' ? uiUnit(frameScale()) : Math.max(1, Math.round(/** @type {number} */ (opts.uiUnit) || 1)),
    /** false with ?nofx=1 / nopasses=fx: r.fx is dropped each frame; gate your own background weather on it */
    fx: params.nofx !== true,
    /** @type {{ x: number, y: number } | null} */
    camOverride: params.cam ?? null,
    /** a named camera in use (?cam=<name>, app.setCam('name')): the top scene's `cameras[name]`; '' = none */
    camName: params.camName ?? '',
    /**
     * Point the view: { x, y } or [x, y] (the top-left, world px) · 'x,y' · a NAME from the top scene's `cameras`
     * table · null / '' = back to the scene's own camera. Returns the camera now applied ({ x, y }), the name when no
     * scene on screen knows it (the scene may read app.camName itself), or null. __px.set({ cam }) calls this.
     * @param {{ x: number, y: number } | ArrayLike<number> | string | null | undefined} v
     */
    setCam(v) {
      app.camOverride = null; app.camName = '';
      if (v === null || v === undefined || v === '') return null;
      if (typeof v === 'string') {
        const q = v.split(',').map(Number);
        if (v.includes(',') && Number.isFinite(q[0]) && Number.isFinite(q[1])) { app.camOverride = { x: q[0], y: q[1] }; return app.camOverride; }
        app.camName = v;
        const n = namedCam(v);
        return n ? { x: n.x, y: n.y } : v;
      }
      const a = /** @type {any} */ (v), x = Array.isArray(a) || ArrayBuffer.isView(a) ? +a[0] : +a.x, y = Array.isArray(a) || ArrayBuffer.isView(a) ? +a[1] : +a.y;
      if (Number.isFinite(x) && Number.isFinite(y)) app.camOverride = { x, y };
      return app.camOverride;
    },
    /** @type {number | null} scene time forced by __px.time / ?t= (seconds); held while paused, see releaseTime() */
    timeOverride: /** @type {number | null} */ (null),
    /** seconds added to the loop clock once a seek is released (time continues from the seeked t) */
    timeOffset: 0,
    ready: false,
    firstFrame: false,
    /** @type {any} last error from an async scene enter */
    error: null,
    /** @type {Array<{ name: string, z: number, parallax: number | [number, number] }>} */
    layers: [],
    /** app-defined __px.set() extras */
    extras: /** @type {Record<string, any>} */ ({}),
    stack,
    get scene() { return stack.length ? stack[stack.length - 1].scene : null; },
    get sceneName() { return stack.length ? stack[stack.length - 1].name : ''; },
    get transitioning() { return tr !== null; },
    get fade() { return fadeAlpha; },
    get fps() { return fps; },
    /** the camera handed to the renderer at the last render (world px of the view's top-left; read-only) */
    get camera() { return camOut; },
    /** ms of the last scene.enter() (a returned Promise counts until it resolves) */
    enterMs: 0,
    /** @type {null | { scene: string, stages: Array<{ name: string, ms: number }>, totalMs: number, msPerScreen: number, warnings: string[] }} the last bake handed to setLayers(baked) */
    bake: null,

    /**
     * One URL parameter with a typed default (see readParam): app.param('demo', false), app.param('level', 1).
     * @template T @param {string} name @param {T} fallback @returns {T}
     */
    param(name, fallback) { return readParam(params, name, fallback); },

    /** Begin real-time running. */
    start() { loop.start(); },

    /**
     * End a seek's hold: the render clock continues FROM the seeked time (no jump back to the loop's own clock).
     * __px.pause(false) and __px.step(n) call it; call it yourself before loop.pause(false) after app.seek().
     */
    releaseTime() {
      if (app.timeOverride === null) return;
      app.timeOffset = app.timeOverride - app.loop.frame * STEP;
      app.timeOverride = null;
    },
    stop() { loop.stop(); },

    /**
     * Upload baked layers (renderer.setLayers) and remember their names for __px.layers(). Pass the WHOLE bakeScene
     * result (`app.setLayers(baked)`) to keep its per-stage times too (app.bake, __px.bake(), ?baketime=1).
     * @param {any[] | { layers: any[], stats?: any }} layers @param {any} [o]
     */
    setLayers(layers, o) {
      if (!Array.isArray(layers)) {
        const st = layers && layers.stats;
        if (st && st.ms) {
          const stages = Object.keys(st.ms).filter((k) => k !== 'total').map((k) => ({ name: k, ms: +st.ms[k] || 0 }));
          app.bake = { scene: app.sceneName, stages, totalMs: +st.ms.total || stages.reduce((a, b) => a + b.ms, 0),
            msPerScreen: +st.msPerScreen || 0, warnings: (st.warnings || []).map(String) };
        }
        layers = layers.layers;
      }
      if (!Array.isArray(layers)) throw new Error('app.setLayers: expected the layers array or a bakeScene result ({ layers, stats })');
      app.layers = layers.map((l) => ({ name: l.name, z: l.z, parallax: l.parallax }));
      if (renderer && typeof renderer.setLayers === 'function') renderer.setLayers(layers, o);
    },

    /**
     * Fade to another scene (replaces the whole stack). Resolves when the fade-in has finished.
     * @param {string} name @param {any} [data] @param {TransitionOptions} [o]
     * @returns {Promise<void>}
     */
    switchTo(name, data, o = {}) {
      /** @type {() => void} */
      let resolve = () => {};
      const p = new Promise((res) => { resolve = /** @type {() => void} */ (res); });
      const full = { out: o.out ?? 11, hold: o.hold ?? 2, in: o.in ?? 14, color: o.color ?? 0x000000 };
      fadeColor = full.color;
      tr = { phase: 'out', t: 0, o: full, name, data, pending: null, done: false, resolve };
      return p;
    },

    /**
     * Replace the stack immediately (no fade). Returns the enter() result.
     * @param {string} name @param {any} [data]
     */
    replace(name, data) { exitAll(); consumeAll(); return enterScene(name, data); },

    /**
     * Push an overlay scene (pause menu, dialogue, inventory). Modal by default.
     * @param {string} name @param {any} [data]
     */
    push(name, data) { consumeAll(); return enterScene(name, data); },

    /** Pop the top scene (consumes buffered presses so the closing press does not leak below). */
    pop() {
      const top = stack.pop();
      if (top) leave(top.scene);
      consumeAll();
      return top ? top.scene : null;
    },

    /**
     * Seek the top scene to scene time t (seconds) and render once. With scene.time(t) that is called; otherwise the
     * scene is re-entered (same data, same seed) when t is behind it, then stepped to round(t·60) ticks.
     * Deterministic: the same t gives the same frame. Pauses the loop.
     * @param {number} t
     */
    async seek(t) {
      loop.pause(true);
      const top = stack[stack.length - 1];
      if (!top) return;
      if (top.scene.score) top.scene.score.seek(t);
      if (top.scene.time) {
        app.timeOverride = t;
        top.scene.time(t, app);
        loop.step(0);
        return;
      }
      app.timeOverride = null;
      const target = Math.max(0, Math.round(t / STEP));
      if (target < app.sceneTick) {
        const { name, data } = top;
        stack.pop();
        leave(top.scene);
        input.reset();
        const r = enterScene(name, data);
        if (r && typeof r.then === 'function') await r;
      }
      const n = target - app.sceneTick;
      loop.step(n > 0 ? n : 0);
    },

    /** @internal enter the initial scene and draw the first frame */
    async enterInitial() {
      const r = enterScene(opts.initial, opts.initialData);
      if (r && typeof r.then === 'function') await r;
      if (params.t !== undefined) await app.seek(params.t);
      else loop.step(0);
      // the first frame is SETTLED before createApp resolves: build the scene's frozen light now (instead of sliced
      // over the next frames) and draw once more, so `ready` is true even when nothing else ever renders (tools that
      // freeze requestAnimationFrame, e.g. record.mjs --hold; a still that is captured right away)
      if (renderer && !app.ready && typeof renderer.finishLight === 'function' && !tr) {
        renderer.finishLight();
        loop.step(0);
      }
      if (params.paused) loop.pause(true);
    },
  };
  return app;
}
