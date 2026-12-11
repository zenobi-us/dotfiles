// @ts-check
// The page contract: `window.__px`, the handle every script (shot, record, rigid, harness, round) drives.
// createApp() installs it; call installPageContract(app) yourself if you build your own loop around the engine
// (any object with the same fields works — see the App typedef in app.js).
//
//   __px.ready            true once the first settled frame is shown (scene entered, layers baked, light frozen)
//   __px.stats()          renderer.stats + { frame, tick, sceneTick, scene, fps, paused, enterMs, bake }
//   __px.step(n = 1)      pause the loop, advance n fixed ticks, render once
//   __px.pause(on = true) stop / resume the real-time loop
//   __px.time(t)          SEEK: pause the loop, set scene time to t seconds (scene.time(t) or a deterministic replay),
//                         render once. The time stays held at t (any number of renders/captures show t) until the
//                         loop is released: pause(false) resumes real time and step(n) advances n ticks, both
//                         CONTINUING from t (the render clock never jumps back). Calling time() while the loop runs
//                         is fine: it pauses it first. Same t → same frame, whatever ran before.
//   __px.set({ cam, hud, view, env, ... })   cam {x, y} | [x, y] | 'x,y' | a NAME from the scene's `cameras` table (null = the
//                         scene camera), hud on/off, view = debug view, env = a LightEnv patch
//                         deep-merged on top of the scene's env (accumulates; env: null drops it), other keys → scene.set();
//                         returns stats-like info plus `cam`: the camera actually applied (or null)
//   __px.capture(view = 'final', scale = 1) → data:URL PNG of the internal frame (settles first)
//   __px.layers()         [{ name, z, parallax }]
//   __px.lights()         the lights of the last frame, world px: [{ name, x, y, radius, kind, intensity, color }]
//                         (renderer.frameLights()). A page that knows more replaces it after createApp: a row may
//                         name its `layer` (a light in a far layer's own px) and carry `emis`, the emissive byte of
//                         the lamp's body (round.mjs measures both)
//   __px.env()            what the light environment in use sets of palette, litClamp, emissiveGain, lights, bloom
//                         and grade (plain data), or null
//   __px.state()          game state for debugging: { scene, tick, sceneTick, time, paused, cam, ...scene.inspect(app) }
//                         (give the scene an inspect(app) member that returns plain data: hero x/y/vx, flags, score...)
//   __px.boxes()          actor boxes from scene.boxes(app) ([{ name, x, y, w, h, role?, state? }] world px), each with
//                         vx, vy = view px at the current camera (shot.mjs --box <name> crops a capture to one). role:
//                         'hero' turns the face test of the lit-frame check on for that box (figures() and round.mjs);
//                         state: what the actor is doing now ('run', 'haul'): the checks over a clip are per state
//   __px.figures()        the lit-frame figure check (anim/readable.js checkActorsLit) on every actor the last frame
//                         reported with actorBoxFrom, with its exact silhouette: [{ name, ok, problems, edge, sep, range,
//                         faceMark, faceSep, parts: { head, body, legs: { px, contrast } }, … }], or null when no actor
//                         was reported that way (round.mjs then checks the scene's boxes() without masks)
//   __px.bake()           the last bake's times: { scene, enterMs, totalMs, msPerScreen, stages: [{ name, ms }],
//                         warnings } (stages need app.setLayers(baked) with the whole bakeScene result), or null
//   __px.input            the input script for scripted runs: hold / release / tap / timeline(steps) / click / pointerTo /
//                         stick / record / play (core/input.js)
//   __px.audio            the audio trace (record.mjs --audio): events() · render({ from, seconds }) renders the trace
//                         offline into a WAV kept in the page and returns { bytes, chunks, peakDb, rmsDb, events } ·
//                         render({ from, seconds, score: true }) renders the top scene's `score` instead (a film driven
//                         by r.time; + { seamless, xfade, loop }) · score() → { loop, beds, hits } or null ·
//                         chunk(i) → base64 of 1 MB slice i
//   __px.renderer, __px.app       raw handles for tools
//
// Everything returns plain data or a Promise of plain data (Runtime.evaluate with awaitPromise works).

import { renderAudioTrace, renderScore, encodeWav, audioLevels } from '../audio/offline.js';
import { actorBoxes, actorFigure } from '../anim/sheet.js';
import { checkActorsLit } from '../anim/readable.js';

const WAV_CHUNK = 1 << 20;
const round1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;

/**
 * A JSON-safe copy of inspect() output: typed arrays to arrays, functions dropped, depth ≤ 6, cycles cut.
 * @param {any} v @param {number} [depth] @param {Set<any>} [seen]
 * @returns {any}
 */
export function plainData(v, depth = 0, seen = new Set()) {
  if (v === null || typeof v !== 'object') return typeof v === 'function' ? undefined : (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v);
  if (seen.has(v) || depth > 6) return '[…]';
  seen.add(v);
  if (ArrayBuffer.isView(v)) return Array.from(/** @type {any} */ (v)).slice(0, 256);
  if (Array.isArray(v)) return v.slice(0, 256).map((x) => plainData(x, depth + 1, seen));
  /** @type {Record<string, any>} */
  const o = {};
  for (const k of Object.keys(v)) { const x = plainData(v[k], depth + 1, seen); if (x !== undefined) o[k] = x; }
  return o;
}

/**
 * @typedef {Object} PageContract
 * @property {boolean} ready
 * @property {() => Record<string, any>} stats
 * @property {(n?: number) => Record<string, any>} step
 * @property {(on?: boolean) => boolean} pause
 * @property {(t: number) => Promise<Record<string, any>>} time
 * @property {(o: Record<string, any>) => Record<string, any>} set
 * @property {(view?: string, scale?: number) => any} capture
 * @property {() => Array<{ name: string, z: number, parallax: number | [number, number] }>} layers
 * @property {() => Array<Record<string, any>>} lights
 * @property {() => Record<string, any> | null} env
 * @property {() => Record<string, any>} state
 * @property {() => Array<{ name: string, x: number, y: number, w: number, h: number, vx: number, vy: number }>} boxes
 * @property {() => Array<Record<string, any>> | null} figures
 * @property {() => Record<string, any> | null} bake
 * @property {any} input
 * @property {{ events: () => any[], render: (o: { from?: number, seconds: number, score?: boolean }) => Promise<any>, score: () => any, chunk: (i: number) => string }} audio
 * @property {any} renderer
 * @property {any} app
 */

/**
 * Install `target[name]` (default window.__px).
 * @param {any} app  an App from createApp()
 * @param {{ name?: string, target?: any }} [o]
 * @returns {PageContract}
 */
export function installPageContract(app, o = {}) {
  const target = o.target ?? globalThis;
  const name = o.name ?? '__px';
  /** @type {Uint8Array | null} the last rendered trace as a WAV file */
  let wav = null;
  /** the score of the topmost scene that has one @returns {any} */
  const topScore = () => {
    const st = app.stack || [];
    for (let i = st.length - 1; i >= 0; i--) if (st[i].scene && st[i].scene.score) return st[i].scene.score;
    return null;
  };
  const info = () => ({ frame: app.loop.frame, tick: app.tick, sceneTick: app.sceneTick, scene: app.sceneName, fps: Math.round(app.fps * 10) / 10, paused: app.loop.paused });
  /** @type {PageContract} */
  const px = {
    get ready() { return !!app.ready; },
    set ready(v) { app.ready = v; },
    stats() {
      const r = app.renderer && app.renderer.stats ? app.renderer.stats : {};
      return { ...r, ...info(), enterMs: round1(app.enterMs || 0), bake: app.bake ? { totalMs: round1(app.bake.totalMs), msPerScreen: round1(app.bake.msPerScreen) } : null };
    },
    state() {
      const s = app.scene, cam = app.camera;
      /** @type {Record<string, any>} */
      const base = { ...info(), time: app.renderer && Number.isFinite(app.renderer.time) ? app.renderer.time : app.tick / 60,
        cam: cam ? { x: cam.x, y: cam.y } : null };
      if (s && typeof s.inspect === 'function') Object.assign(base, plainData(s.inspect(app)));
      return base;
    },
    boxes() {
      const s = app.scene, cam = app.camera || { x: 0, y: 0 };
      if (!s || typeof s.boxes !== 'function') return [];
      return (s.boxes(app) || []).map((/** @type {any} */ b) => ({ name: String(b.name), x: +b.x, y: +b.y, w: +b.w, h: +b.h,
        vx: Math.round(+b.x - Math.floor(cam.x)), vy: Math.round(+b.y - Math.floor(cam.y)),       // the renderer draws at X − floor(cam)
        ...(b.role ? { role: String(b.role) } : null),                                            // role: 'hero' = the face test too
        ...(b.state ? { state: String(b.state) } : null) }));                                     // state: what the actor is doing (checks per state)
    },
    figures() {
      const r = app.renderer;
      if (!r || typeof r.capture !== 'function') return null;
      let t = -Infinity;
      /** @type {string[]} */ const names = [];
      for (const b of actorBoxes()) if (actorFigure(b.name) && b.t > t) t = b.t;
      for (const b of actorBoxes()) if (actorFigure(b.name) && b.t === t) names.push(b.name);   // this frame's figures only
      if (!names.length) return null;
      app.loop.step(0);
      const cam = app.camera || { x: 0, y: 0 }, s = app.scene;
      /** @type {Record<string, string>} */ const roles = {};                                     // boxes() rows that carry a role
      if (s && typeof s.boxes === 'function') for (const b of s.boxes(app) || []) if (b && b.role) roles[String(b.name)] = String(b.role);
      return plainData(checkActorsLit(r.capture('final'), { camX: cam.x, camY: cam.y, names, roles }));
    },
    bake() {
      if (!app.bake) return app.enterMs ? { scene: app.sceneName, enterMs: round1(app.enterMs), stages: [], totalMs: 0, msPerScreen: 0, warnings: [] } : null;
      return { ...app.bake, totalMs: round1(app.bake.totalMs), msPerScreen: round1(app.bake.msPerScreen), enterMs: round1(app.enterMs || 0), stages: app.bake.stages.map((/** @type {any} */ x) => ({ name: x.name, ms: round1(x.ms) })) };
    },
    step(n = 1) {
      app.loop.pause(true);
      if (typeof app.releaseTime === 'function') app.releaseTime(); else app.timeOverride = null;
      app.loop.step(Math.max(0, n | 0));
      return info();
    },
    pause(on = true) {
      if (!on && typeof app.releaseTime === 'function') app.releaseTime();   // resume continues from a seeked time
      app.loop.pause(!!on);
      return app.loop.paused;
    },
    async time(t) {
      await app.seek(Number(t) || 0);
      return info();
    },
    set(opts) {
      /** @type {Record<string, any>} */
      const rest = {};
      for (const k of Object.keys(opts || {})) {
        const v = opts[k];
        if (k === 'cam') { if (typeof app.setCam === 'function') app.setCam(v); else app.camOverride = v && Number.isFinite(v.x) && Number.isFinite(v.y) ? { x: +v.x, y: +v.y } : null; }
        else if (k === 'hud') app.hud = !!v;
        else if (k === 'view' && app.renderer) app.renderer.debugView = String(v);
        else if (k === 'env' && app.renderer && app.renderer.patchEnvironment) app.renderer.patchEnvironment(v);
        else rest[k] = v;
      }
      if (Object.keys(rest).length) {
        Object.assign(app.extras, rest);
        const s = app.scene;
        if (s && typeof s.set === 'function') s.set(rest, app);
      }
      if (app.loop.paused) app.loop.step(0);        // show the change at once while stepping
      // `cam` = the camera actually applied (scripts such as rigid.mjs register layers by it); null = scene camera
      // (a named camera: the place its name resolves to now, with `camName`)
      const ap = app.camOverride ? { x: app.camOverride.x, y: app.camOverride.y } : app.camName && app.camera ? { x: app.camera.x, y: app.camera.y } : null;
      return app.camName ? { ...info(), cam: ap, camName: app.camName } : { ...info(), cam: ap };
    },
    capture(view = 'final', scale = 1) {
      const r = app.renderer;
      if (!r || typeof r.captureDataURL !== 'function') return null;
      app.loop.step(0);                              // a fresh frame of the current state
      return r.captureDataURL(view, scale);
    },
    layers() {
      return app.layers.map((/** @type {any} */ l) => ({ name: l.name, z: l.z, parallax: l.parallax }));
    },
    lights() {
      const r = app.renderer, rows = r && typeof r.frameLights === 'function' ? r.frameLights() : null;
      return Array.isArray(rows) ? rows : [];
    },
    env() {
      const e = app.renderer ? app.renderer.environment : null;
      if (!e || typeof e !== 'object') return null;
      return plainData({ palette: typeof e.palette === 'string' ? e.palette : null, litClamp: e.litClamp, emissiveGain: e.emissiveGain, lights: e.lights, bloom: e.bloom, grade: e.grade });
    },
    get input() { return app.input.script; },
    audio: {
      events() { const a = app.audio; return a && typeof a.traceEvents === 'function' ? a.traceEvents().slice() : []; },
      score() {
        const sc = topScore();
        return sc ? { loop: sc.loop, beds: (sc.beds || []).map((/** @type {any} */ b) => b.id), hits: sc.hits ?? 0 } : null;
      },
      async render(o) {
        const a = app.audio;
        if (!a || typeof a.traceEvents !== 'function') return null;
        /** @type {Record<string, number>} */
        const volumes = {};
        for (const b of ['master', 'music', 'ambience', 'sfx', 'ui']) volumes[b] = a.getVolume(b);
        if (o.score) {
          const sc = topScore();
          if (!sc) return { error: 'the scene has no score (give it score: createScore({ … }), sound.md §9)' };
          const r = await renderScore(sc, { from: o.from ?? 0, seconds: o.seconds, manifest: a.manifest, manifestUrl: a.manifestUrl, volumes, seed: a.seed });
          wav = encodeWav(r.buffer);
          return { bytes: wav.length, chunks: Math.ceil(wav.length / WAV_CHUNK), sampleRate: r.buffer.sampleRate, channels: r.buffer.numberOfChannels,
            events: r.events, seamless: r.seamless, xfade: r.xfade, loop: sc.loop, ...audioLevels(r.buffer) };
        }
        const events = a.traceEvents();
        const buf = await renderAudioTrace(events, { from: o.from ?? 0, seconds: o.seconds, manifest: a.manifest, manifestUrl: a.manifestUrl, volumes, seed: a.seed });
        wav = encodeWav(buf);
        return { bytes: wav.length, chunks: Math.ceil(wav.length / WAV_CHUNK), sampleRate: buf.sampleRate, channels: buf.numberOfChannels, events: events.length, ...audioLevels(buf) };
      },
      chunk(i) {
        if (!wav) return '';
        const part = wav.subarray(i * WAV_CHUNK, Math.min(wav.length, (i + 1) * WAV_CHUNK));
        let bin = '';
        for (let k = 0; k < part.length; k += 32768) bin += String.fromCharCode.apply(null, /** @type {any} */ (part.subarray(k, k + 32768)));
        return btoa(bin);
      },
    },
    get renderer() { return app.renderer; },
    get app() { return app; },
  };
  try { target[name] = px; } catch { /* frozen global: tools can still use the return value */ }
  return px;
}

// ---- overlays for the motion operators (live/field.js, live/painted.js createPart) ----------------------------------

const DBG = new Float32Array(2);

/**
 * Draw a displacement field as vectors: one 1 px line from each grid point to where the field pushes it (x `gain`),
 * with a dot at the foot. Call it in drawFx while tuning a field; nothing in a shipped frame should call it. The marks
 * are fx marks: they pass through the scene's palette snap and show in the palette's nearest colours (a cyan
 * `color` on a grey-and-brown palette draws pale grey), so give `color` a tone the palette has and the
 * scene behind it does not; __px.set({ view: … }) views are not snapped.
 * @param {any} fx the fx batch (r.fx) @param {{ at: (x: number, y: number, out: Float32Array) => void }} field
 * @param {number} x @param {number} y @param {number} w @param {number} h the rect to sample (the reader's coordinates)
 * @param {{ step?: number, gain?: number, color?: number, alpha?: number }} [o] step: px between samples (w / 16)
 */
export function debugField(fx, field, x, y, w, h, o = {}) {
  const step = Math.max(2, Math.round(o.step ?? Math.max(w, h) / 16)), gain = o.gain ?? 3, color = o.color ?? 0x40ffd0, alpha = o.alpha ?? 0.9;
  let n = 0;
  for (let j = y + (step >> 1); j < y + h; j += step) {
    for (let i = x + (step >> 1); i < x + w; i += step) {
      field.at(i, j, DBG);
      fx.point(i, j, 1, color, alpha);
      const ex = Math.round(i + DBG[0] * gain), ey = Math.round(j + DBG[1] * gain);
      if (ex !== i || ey !== j) fx.line(i + 0.5, j + 0.5, ex + 0.5, ey + 0.5, 1, color, alpha * 0.7);
      n++;
    }
  }
  return n;
}

/**
 * Draw the pivots of parts (createPart): a cross on each pivot, a line to its tip, a line to its parent's pivot.
 * `ox, oy`: add to the parts' coordinates (a part on a plane: plane.off).
 * @param {any} fx @param {ArrayLike<any>} parts @param {{ color?: number, alpha?: number, ox?: number, oy?: number }} [o]
 */
export function debugParts(fx, parts, o = {}) {
  const color = o.color ?? 0xff40c0, alpha = o.alpha ?? 0.9, ox = o.ox ?? 0, oy = o.oy ?? 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], x = Math.round(p.pos[0]) + ox, y = Math.round(p.pos[1]) + oy;
    fx.line(x - 2, y + 0.5, x + 3, y + 0.5, 1, color, alpha); fx.line(x + 0.5, y - 2, x + 0.5, y + 3, 1, color, alpha);
    if (typeof p.tip === 'function') { p.tip(DBG); fx.line(x + 0.5, y + 0.5, DBG[0] + ox + 0.5, DBG[1] + oy + 0.5, 1, color, alpha * 0.5); }
    if (p.parent && p.parent.pos) fx.line(x + 0.5, y + 0.5, Math.round(p.parent.pos[0]) + ox + 0.5, Math.round(p.parent.pos[1]) + oy + 0.5, 1, 0xffffff, alpha * 0.4);
  }
  return parts.length;
}
