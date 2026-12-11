# Framework — engine and app API

**Read this when:** you need the API by module, the page contract the scripts drive (`window.__px`), URL parameters,
per-frame drawing (batch, fx, ui, lights), input, a level with rides and an autopilot, how to extend the engine, or
how to debug a page that hangs.

The engine is mechanism: plain ES modules, WebGL2, zero dependencies. `assets/engine/pixelcore.js` re-exports every
public name; a project made with `scripts/new-project.mjs` imports it as `./engine/pixelcore.js`
(`blockoutScene` and `validatePlan` are also at `./engine/world/blockout.js`). Code is the truth: every module starts
with a header comment that documents it in full: read the header before the body. The primitives a frame is composed
from have their own references and are only listed here: shape, form, material, recipes and fields
(`references/surfaces.md`), light (`references/light.md`), motion (`references/motion.md`). Sizes in examples are
one worked frame;
frame times, memory and bake times quoted below were measured at 640×360 on a plain scene and scale with area: treat
them as orders of magnitude.

## Contents
1. [Four clocks: where code runs](#1-four-clocks-where-code-runs)
2. [The smallest app](#2-the-smallest-app)
3. [App framework (`app/`)](#3-app-framework-app)
4. [Renderer (`gfx/renderer.js`)](#4-renderer-gfxrendererjs)
5. [Per-frame drawing: batch, fx, ui, lights](#5-per-frame-drawing-batch-fx-ui-lights)
6. [Bake time: PixelBuf, bakeScene, depth, palette](#6-bake-time-pixelbuf-bakescene-depth-palette)
7. [Every other module](#7-every-other-module)
8. [Page contract `window.__px`](#8-page-contract-window__px)
9. [URL parameters](#9-url-parameters)
10. [Extending](#10-extending) (10.5: input profiles, a level with a working hero, an autopilot along a route, pickups, slopes, feel)
11. [Performance rules](#11-performance-rules)
12. [Gotchas](#12-gotchas)
13. [Debugging: hangs, bake times, game state](#13-debugging-hangs-bake-times-game-state)

## 1. Four clocks: where code runs

| when | what you write | API | read |
|---|---|---|---|
| bake time (scene entry, once) | layer art: unlit mid-tone albedo + depth + occluder + emissive + normal | `bakeScene`, `PixelBuf`, the paint kit (`paint/`) | scenes.md |
| light (data, read every frame) | the LightEnv object: palette, sky, fill, key, GI, fog, haze, bloom, darkness | `r.setEnvironment(env)`, `LIGHT_ENV_FIELDS` | light.md |
| per frame | actors, effects, moving props, lights, HUD | `r.batch`, `r.fx`, `r.ui`, `r.addLight` inside `scene.render` / `drawUi` | characters.md |
| simulation (fixed 1/60 s tick) | input, physics, springs, AI, timers | `scene.update(dt, app)`, `phys/`, `anim/` | characters.md |

Films and loops add one rule: motion is a pure function of `r.time` (section 3, formats.md).

## 2. The smallest app

`new-project.mjs` writes `index.html` (a full-window canvas `#view`, `image-rendering: pixelated`, startup errors
printed on the page) and a starter `main.js`. Replace `main.js` with your own; this one is complete and runs:

```js
// main.js — the smallest complete app: a palette, two baked layers, a light env, an actor, a point light, a label
import {
  createApp, bakeScene, Z, PARALLAX, rampFrom, buildPalette, registerPalette, hexToLinear,
  valueNoise, createBiped, cycle, createUiTheme, uiText,
} from './engine/pixelcore.js';

const STONE = rampFrom([0x0e1116, 0x46505c, 0xaab4c0], 12);  // your ramps, dark → light
const WARM = rampFrom([0x6a3c1c, 0xffc070, 0xfff2dc], 4);
registerPalette('mine', buildPalette({ ramps: [STONE, WARM] }));
// an actor is a body plan (characters.md §0), drawn occ 0 with a contact shadow; never capsules with stick arms
const actor = createBiped({ H: 28, skin: STONE.slice(8, 12), top: STONE.slice(4, 9), legs: STONE.slice(2, 7), outline: STONE[0], z: Z.ACTOR });
const theme = createUiTheme();

const mainScene = (app) => {
  const W = app.width, H = app.height, floor = H - 60;
  return {
    camera: { x: 0, y: 0 },
    enter() {
      const baked = bakeScene({
        seed: app.seed, view: [W, H], size: [W, H],
        layers: [
          { name: 'far', z: Z.BG2, parallax: PARALLAX.BG2 },
          { name: 'play', z: Z.SURFACE, parallax: 1, finish: true },
        ],
        stages: [
          { name: 'hills', paint(ctx) {
            const F = ctx.layers.far;
            for (let x = 0; x < F.w; x++) {
              const top = Math.round(F.h * (0.4 + 0.2 * valueNoise(x * 0.01, 0, app.seed)));
              F.rect(x, top, 1, F.h - top, STONE[7]);
            }
          } },
          { name: 'ground', paint(ctx) {
            const P = ctx.layers.play;
            P.brush({ z: Z.SURFACE, occ: 255 }).rect(0, floor, W, H - floor, STONE[5]);
          } },
        ],
      });
      app.renderer.setEnvironment({
        palette: 'mine',
        sky: { top: [0.01, 0.012, 0.018], bottom: [0.05, 0.06, 0.08] },
        ambient: { near: [0.1, 0.11, 0.13], far: [0.25, 0.27, 0.31] },
        sun: { dir: [0.3, 0.95], intensity: 0.8 },
        fog: { near: [0.05, 0.055, 0.07], far: [0.1, 0.11, 0.14], start: 0.6 },
      });
      app.renderer.preloadPalette('mine');
      app.setLayers(baked.layers);  // keeps __px.layers() in sync
    },
    render(r) {  // every frame, world px
      const x = W / 2 + Math.sin(r.time) * 60;
      actor.pose.legs = 'walk'; actor.pose.stride = cycle(r.time, 2 * Math.PI, 3); actor.pose.turn = Math.cos(r.time) < 0 ? -1 : 1;
      actor.build(); actor.draw(r, x, floor);
      r.addLight({ x: x + 34, y: floor - 34, color: hexToLinear(0xffb070), intensity: 1.5, radius: 120, kind: 'point' });
    },
    drawUi(ui) { uiText(ui, 'HELLO', 8, 8, theme); },  // view px, exact colours
  };
};

const app = await createApp({
  canvas: document.getElementById('view'), width: 640, height: 360, // px:size
  scenes: { main: mainScene }, initial: 'main',
});
app.start();
```

Serve and shoot it: `node $S/scripts/serve.mjs --port $PX_PORT --detach`, then
`node $S/scripts/shot.mjs index.html --out shots/a.png --view final,depth --scale 2` (formats.md §8).

Without `createApp` the renderer still works (your own loop), but there is no `window.__px`, so shot / record /
rigid cannot drive the page — use `createApp` for anything you will capture:

```js
// main.js — the renderer without createApp (your own loop; no window.__px, so the capture scripts cannot drive it)
import { createRenderer, createLoop, bakeScene, Z, greyRamp, hexToLinear } from './engine/pixelcore.js';

const G = greyRamp(16);
const r = createRenderer(document.getElementById('view'), { width: 320, height: 180 });
const baked = bakeScene({ seed: 1, view: [320, 180], size: [320, 180],
  layers: [{ name: 'play', z: Z.SURFACE, parallax: 1 }],
  stages: [{ name: 'floor', paint(ctx) { ctx.layers.play.brush({ occ: 255 }).rect(0, 140, 320, 40, G[6]); } }] });
r.setLayers(baked.layers);
r.setEnvironment({ palette: G, ambient: { near: [0.2, 0.2, 0.2] } });
const cam = { x: 0, y: 0 };
let t = 0;
createLoop({
  update(dt) { t += dt; },
  render() {
    r.begin(cam, t);
    r.batch.style({ z: Z.ACTOR, occ: 0 }).circle(160 + Math.sin(t) * 80, 130, 9.5, G[12]);
    r.addLight({ x: 160, y: 100, color: hexToLinear(0xffffff), intensity: 1.2, radius: 90, kind: 'point' });
    r.end();
  },
}).start();
```

## 3. App framework (`app/`)

`createApp(opts) → Promise<App>`: creates the renderer (dynamic import of `gfx/renderer.js`), input, audio; installs
`window.__px`; enters `initial`; renders the first frame SETTLED (frozen light finished) before it resolves. Then
call `app.start()`.

| option | default | meaning |
|---|---|---|
| `canvas` | – | the canvas; omit (and `renderer`) for a headless app (tests) |
| `width`, `height` | 640, 360 | internal resolution; any size (formats.md §2) |
| `scenes`, `initial`, `initialData` | – | name → scene object (kept between entries) or factory `(app, data) => scene` (fresh) |
| `seed` | 1 | `?seed=` wins; `app.rng`, and `app.sceneRng` re-forked from seed + scene name on every entry |
| `input` | platformer preset | an Input or `createInput` options (§10.5) |
| `audio` | none | an audio instance or `createAudio` options; `{ manifest: {} }` = synth only (nothing is fetched without `manifestUrl`) |
| `renderer`, `rendererOptions` | – | an instance or `(canvas, opts) => r`; extra `createRenderer` options |
| `params` | `location.search` | URL string or parsed params |
| `pageContract` | true in a browser | install `window.__px` |
| `pointer` | true | attach `input.pointer` to the canvas (mouse / pen / touch in view px, §10.5) |
| `onTick(app)` | – | after every tick (tools) |

**Scene** (every member optional):

| member | called |
|---|---|
| `enter(app, data)` | on entry; bake here. A returned Promise holds the transition on black |
| `exit(app)` | on leave |
| `update(dt, app)` | every fixed tick (top scene, plus scenes under a `modal: false` one); `dt` = 1/60 |
| `frozenUpdate(dt, app)` | instead of `update` during hitstop (particles, shake, HUD) |
| `render(r, alpha, app)` | every displayed frame, bottom scene first; world drawing |
| `drawUi(ui, app)` | after all `render`s; screen space; skipped with `?nohud=1` / `__px.set({ hud: false })` |
| `camera` | `{ x, y, shakeX?, shakeY?, interp?(alpha, out) }`: top-left of the view in world px (float); the topmost scene's is handed to `r.begin` BEFORE `render` runs |
| `time(t, app)` | a seek (`__px.time`, `?t=`, record): pose the scene at t seconds. Without it the app re-enters the scene and replays round(t·60) ticks |
| `set(extras, app)` | app-defined `__px.set()` keys |
| `inspect(app)` | → plain data: your game state, merged into `__px.state()` (§13) |
| `boxes(app)` | → `[{ name, x, y, w, h, role?, state? }]` world px: actor boxes for `__px.boxes()` and `shot.mjs --box <name>`; `role: 'hero'` adds the face test to that box's lit-frame check; `state` (what the actor is doing: `'run'`, `'haul'`) lets the checks judge it per state over a clip (`characters.md` §0.6) |
| `score` | `createScore({ loop, beds, cues, parts })`: sound on the scene clock. The app plays it every tick of the top scene (not while a seek holds), `seek`s it with the scene, stops its beds on exit; `record --audio` renders it for a film (sound.md §9) |
| `modal` (true), `transparent` (false) | scenes below a modal one do not update; scenes below a transparent one still render |

Every member may be left out. A still needs `enter` (bake) and `render` (and `camera` when it is not at 0, 0); with no
`update` and no `time`, a seek replays ticks that do nothing, so it shows the same frame. Give a film `time() {}`.

**Time.** `r.time` = `(loop.frame + alpha) / 60 + app.timeOffset`, or the seek time while a seek holds. A seek holds
until `__px.pause(false)` or `__px.step(n)`; the clock then continues FROM the seeked time. Motion drawn as a pure
function of `r.time` is exact at any seek; give such a scene `time() {}` (even empty) so a seek never replays ticks.

**App members**: `width height seed params renderer input audio events loop rng sceneRng tick sceneTick frames hud
layers extras scene sceneName transitioning fade fps ready timeOffset`, `camera` (the camera handed to the renderer at the
last render, read-only), `enterMs` (the last `scene.enter` in ms), `bake` (the last bake's stage times, §13); settable `feel` (ticked after every update),
`camOverride`, `timeOverride`, `fx` (false with `?nofx=1`: the frame's `r.fx` is dropped, §9). Methods:

| method | does |
|---|---|
| `start()` / `stop()` | real-time loop on / off |
| `setLayers(baked, o)` | `renderer.setLayers` + remembers names for `__px.layers()` (always use this one). Pass the WHOLE `bakeScene` result to keep its per-stage times (§13); the layers array alone works too |
| `switchTo(name, data, { out: 11, hold: 2, in: 14, color })` | fade (ticks) to a new stack; holds on black while `renderer.lightPending` (≤ 90 ticks); resolves after the fade-in. The new scene first updates 14 ticks after the call (formats.md §7 has the table for scripted demos) |
| `replace(name, data)` | swap the stack at once |
| `push(name, data)` / `pop()` | overlay scenes; both consume buffered presses so the closing press does not leak |
| `param(name, fallback)` | one URL parameter with a typed default (§9) |
| `seek(t)` | what `__px.time` calls |
| `releaseTime()` | end a seek's hold |

`app/store.js` `createStore` (saves, §10.6) · `app/feel.js` `createFeel({ table, events, audio, camera, loop, burst })`:
gameplay emits facts on `app.events`; one table maps each to sound + particles + trauma + kick + hitstop + slow
motion; same-tick events give the LARGEST impact once (characters.md has the numbers).

### 3.1 Living kits and effects (`live/`, `fxkit/`, `world/stack.js`, `world/lanes.js`)

How to use them: `life.md`; depth across layers: `scenes.md` §2.1–2.2. All are on the barrel.

| export | signature → result | notes |
|---|---|---|
| `createWind` | `({ x, y, gust, scale, speed, seed, loop })` → `{ sample(x, y, out), at(x, y), update(dt), puff(x, y, r, vx, vy, life), time, loopT, baseX, baseY, gust }` | `sample` goes to `rope.step`, `chainVerletStep`, `ps.update`; `loop: T` = seamless |
| `createLife` | `({ wind, particles, events, collider, emit, view: [w, h], seed, loop, updateMargin, drawMargin, lightMargin, maxLights, maxAreas })` → `{ ctx, kits, stats, add(kit, { plane, x, y }?), remove(kit), actor(box, vx, vy), impact(x, y, r, v), update(dt, camera), draw(batch, pass, camera?), drawFx(fx), lights(r), areas(env), reset() }` | the manager; `box` = `{ x, y, w, h }` top-left, world px; `stats` = `{ kits, active, reactive, lights, particles, moved, reacted }`; the page sets `__px.life = () => life.stats`. Kit hooks it calls: `attach` (on add), `sleep` (left the update range), `tick` (culled, with `areas` or `always`), `sync` (every frame) |
| `bridgeLife`, `splitTable` | `(events, life, table)` → `{ enabled, handle(type, e), stats, dispose() }`; `(table)` → `{ feel, life }` | rows `puff`, `burst`, `disturb`, `scatter`, `when`; fed by `app.events.emit(type, { x, y, vx })` |
| `createDisturbers` | `(cap = 16)` → `{ n, data, add(x, y, w, h, vx, vy, strength, kind), push(x, y, reach), clear() }` | kinds `D_BODY`, `D_IMPACT`, `D_GUST`; `life.ctx.dist` |
| `swing`, `periodOf`, `ampOf`, `instSeed` | `(t, w, ph, T?)`, `(len, seed)`, `(len, gain, seed?)`, `(x, y, seed)` | the kits' motion maths (`periodOf`: 2.2–4.3 s by length × 0.8–1.2 by seed); `CT CDT CCAMX CCAMY CVW CVH CLOOP` index `ctx.v` |
| `createBlades`, `createStrands`, `createFringe` | `(o)` → LiveKit | foliage; presets in `life.md` §2 |
| `createSpan`, `createHanger`, `createNet` | `(o)` → LiveKit + `ends / at`, `tip / glow / push / moveTo / lamp`, `cloth / pins / moveTo` | things that hang |
| `createLamp`, `FLICKER`, `LAMP_OFF … LAMP_SPENT` | `(o)` → LiveKit + `{ state, lit, level, pos, radius, areas, ignite(), douse(), moveTo(x, y) }` | events `lamp:lit`, `lamp:out`; `spill { w, h, shape, gain, falloff, onMaterial, dx, dy, color }`; `fixture` (`FIXTURES`: bracket, post, lantern; `lampGlass(color)`, `glassStep(level)`, `lamp.step`, `lamp.glass`), `daylight` (`DAYLIGHT`), `plane`; an unknown `preset` throws |
| `createCritters` | `(o)` → LiveKit + `{ data, stateOf(i), scatter(x, y, r) }` | `CRITTER_STRIDE` floats each |
| `createRotor`, `createDrifter`, `createBobber`, `createCloudDrift`, `bodyOf` | `(o)` → LiveKit + `{ angle, omega, spin(dw), moveTo }`; `{ pos, face, length, carry(kit, dx, dy), tie(span, end, dx, dy), styles }`; `{ pos, tension, push(vx, vy), moveTo, carry, tie, styles }`; `{ xs, ys, ws }` | the large movers (`live/movers.js`): closed-form in scene time and in a loop; options in `life.md` §2. `art: { layer, name, art }` = a painted body; `styles { body, flat, round, bevel }` for `b.style` inside a `draw`; a carried kit is told `carried(owner)`, `setFace(face)`, `tiltQ(q)` (q = 4096 × px of y per px of x) |
| `createPainted`, `liftArt`, `createRowDrift` | `({ layer, name, art, x, y, anchor, mode, z, tilt, flip, follow, dx, dy, plane })` → LiveKit + `{ pos, at, w, h, slope, moveTo(x, y), tiltTo(slope), setFace(face), compose(), sync(r), remove(), uploads }`; `(layer, x, y, w, h, { z, where, keep })` → PixelBuf; `({ layer, name, x, w, tile, rows: [{ y, h, speed, z, phase }], plane })` → LiveKit + `{ offsets, compose(), sync(r), remove() }` | painted art moved in whole px inside its baked layer (`live/painted.js`): the px under it are kept and restored, one `r.updateLayerRect` when its whole-px place changes (`life.lights(r)` calls `sync`); `life.md` §2.1 |
| `createDeck`, `createFloater`, `createSafeSpot` | `(world, { w, h, x, y, oneWay, lip, tilt, material })` → LiveKit + `{ solid, riders, load, x, y, moveTo, tiltTo, standing(actor), lift(x), remove() }`; `({ water, x, w, h, draft, stiff, damp, sink, heel, recoil, speed, accel, drag, stroke, glide, pitch, tilt, maxTilt, ripple, wake, thud, range, art, shape, draw })` → LiveKit + `{ pos, slope, angle, riders, strokeAt, afloat, drive(dir), push(vx, vy), moveTo(x), carry, tie }`; `(world, { margin, drop, decks, x, y })` → `{ spot, has, deck, note(actor), restore(target), reset(x, y) }` | rides (`live/rides.js`): `world` = `createMoverWorld`; a deck carried by a mover on a background plane is off; tick order in `life.md` §2.1 |
| `createPlane`, `planeAt`, `onPlane`, `createOffsetBatch`, `createOffsetFx` | `(o, depth?)` → Plane `{ name, px, py, z, zb, scale, off, behind }`; `(plane, camX, camY)`; `(kit, plane, x?, y?)`; `()` → `{ bind(batch, dx, dy, zb?, scale?), plane(batch, plane, origin) }` + the batch's primitives; `()` → the same for the fx batch (a plane kit's `drawFx` marks land on its layer px at its depth; a kit whose fx are world px already sets `fxSpace: 'world'`) | kits on a background or fore plane: every kit factory's `plane` option does this; `o` = a `layerStack` plane, a LayerDef, `{ parallax, z, scale }` or a lane. For a kit of your own: `life.add(kit, { plane, x, y })`. A SKY layer's plane is drawn at byte 254 (`plane.sky`: a kit at the sky's own byte would not show). `createLife({ layers })` warns when a free plane's parallax is not its layer's (`planeMismatch`). A carried kit lives on its carrier's plane; a lamp behind the play plane has `casts: false` and takes no light slot |
| `createPuffs`, `PUFF_PRESETS` | `({ x, y, preset, colors, dir, len, rate, life, sizes, lean, light, z, emis, plane })` → LiveKit + `{ on, alive }` | stepped pixel smoke / steam drawn with the batch; `createJet({ puff: true })` draws the same |
| `createAmbience` | `(ps, rows, { seed, density, plane })` → LiveKit + `{ styles, types, maskAt(type, x, y) }` | pass `styles` to `ps.drawInto`; `types[i]` = row i's type id (a private copy when the row is masked); `plane`: the rows' places are that plane's layer px |
| `createCollider` | `({ tilemap, heightfields, rects, water, mask })` → `{ solidAt, waterAt, surfaceY, addRect, moveRect, addWater }` | every part optional; `rects` / `water` rows `[x, y, w, h]` or boxes; drops into `ps.update(dt, col, wind)` |
| `emitterPreset`, `defineEmitters`, `EMITTER_PRESETS`, `splashType` | `(name, over)` → ParticleDesc; `(ps, { name: over })` → ids; `(opt, name, ps, ctx, colors, own, who)` → type id or -1 | 17 presets; `splashType` resolves a kit's `splash` option (`false` \| `true` \| a name \| a type id) |
| `createWeather`, `createPour`, `createJet` | `(ps, o)`, `(o)`, `(o)` → LiveKit (+ `refresh()`; `flow(k)`; `pushed`, `force`, `pushAt(box)`, states `JET_IDLE / JET_TELL / JET_ACTIVE`) | `life.md` §3; weather `sheets: [{ parallax, share, z? }]`, `splash` as below |
| `createWaterSurface`, `floatOn`, `floatSpan` | `(o)` → LiveKit + `{ splash(x, v), heightAt(x), contains(x, y), h, v, press(x0, x1, vDown, dt?, k?), wake(x0, x1, vx, dt?, k?) }`; `(water, x, out)` → boolean; `(water, x0, x1, out)` (the mean line and slope under a hull) | play plane only; `colors` `[crest, body, reflection tint]`; option `splash`: `false` \| `true` \| an emit name \| a type id |
| `createCells`, `CELL`, `CELLS_MAX` | `({ x, y, w, h, layer, renderer, palette, seed, cell })` → LiveKit + `{ fill, set, countOf, solidAt, waterAt, flush }` | ≤ 16 384 cells |
| `createPerspPlane` | `({ horizonY, baseY, pFar, pNear, py, rows, pack, marks: { kind, count, colors, len, period, drift }, wind, view, z, on, loop, seed })` → LiveKit + `drawAt(fx, camX, camY)` | fx air over a baked plate, or lit objects with `rigid: true` (+ `rowY`, `marks.rowColors`, `toneMarks(plateTones, over)`, `kit.cover`); `kind` crest \| tuft \| streak; `view` a width or `[w, h]` (anything else throws); `pFar` = the plate layer's parallax (`scenes.md` §2.2) |
| `layerStack`, `STACK_MIN_DZ`, `STACK_MAX_PLANES`, `HAZE_DAY`, `HAZE_DARK_LIMIT`, `DAYLIGHT_SKY`, `LIGHT_DAY` | `({ planes, play, near, sky, haze, light, fog, ambient })` → `{ layers, depth, env, planes, warnings, tone(), between(), apply(env) }` | `planes[i]` = `{ name, band, z, parallax, haze, color, hex, slot, detail, floor }`, nearest first; `haze: 'day'` / `haze.floor` / `haze.limit`, `light: 'day' \| { cookie, shafts, shadows }` (`apply` lays them over `env.sun` / `env.shafts`): `scenes.md` §2.1, `light.md` §4 |
| `createLane`, `laneAt`, `laneFrom`, `laneWalk`, `laneScale` | `(o, depth?)` → Lane; `(out, lane, lx, ly, camera)`; `(out, lane, wx, wy, camera)`; `(out, a, b, u)` | actors on other depths |
| particles | `ParticleDesc.report: true` → `ps.hits` (`[x, y, type, speed]` × `ps.hitCount`, ≤ `HIT_CAP`), `ps.hitKind` (`HIT_DIE / BOUNCE / STICK / WATER`); `ps.clone(type)` → a new id with the same descriptor | hits reset every `ps.update` |
| renderer | `r.setZoom(k, cx, cy)`, `r.zoom`; `stats.ambientCeiling`; `stats.key { sun, shadows, cast, cookie, drift, cloud, cookieFar, shafts, rim, farShadow }` (what the env ASKS of the key; `rim` 1 edge / 2 line / 3 lit plane, `cloud` 1 = cloud shadow; whether it is SEEN to move is `round.mjs`'s `key motion` row), `RIM_SOLID`, `RIM_PLANE`, `OCC_CAST` (a solid that keeps its own light: `light.md` §4), `cloudShadowLevel` / `cloudThreshold` (the cloud cookie on the CPU); `resolveEnv`, `createResolvedEnv`, `AMBIENT_CEILING` | punch-in is a cut; env fields: `light.md` §11 |

**A kit of your own** is any object with `kind, bounds [x, y, w, h], count, reactive, stat [moved, reactions],
update(dt, ctx)` and optional `draw(b, ctx, pass)`, `drawFx`, `lights`, `areas`, `reset`. A bound that is not finite
means "always" (weather). `ctx` holds `v` (time and view, indices `CT CDT CCAMX CCAMY CVW CVH CLOOP`), `wind`, `dist`,
`events`, `particles`, `collider`, `emit`. Optional hooks: `attach(ctx)` (called by `life.add`: subscribe here),
`sleep(ctx)` (the kit left the update range: stop its emitters; `update` wakes it), `always: true` or `areas` (the
state step runs when culled too: `tick(dt, ctx)` if there is one, else `update`), `sync(r, ctx)` (every frame, in
range or not: painted art uploads its rect here), `moveTo(x, y)` (a mover can then carry it). `lights(r, ctx)` is
called for an unlit kit in range too (`lit: false` takes no light slot), so a baked-emitter switch reaches level 0.
`drawFx` may leave any fx style: the manager resets it. On a plane, `draw` and `drawFx` get offset batches: give
every coordinate in the plane's layer px (`fxSpace: 'world'` opts the fx out). **Motion maths** (the row above;
`ampOf` gives 1 to 3.5 px): target = `swing × amp × (1 + windGain × wind.at(x, y)) + ctx.dist.push(x, y, reach)`,
followed by a spring (k 60–70, c 5–9).

## 4. Renderer (`gfx/renderer.js`)

`createRenderer(canvas, opts)`. Options: `width height` (640×360), `depth` (a depth model, §6), `passes { slot:
factory | false }`, `nopasses` (true or `'gi,bloom'`), `quality` ('high' default | 'med' | 'low'), `scale` (force the
present scale), `autoResize` (true: drawing buffer = CSS size × DPR), `subpixel` (true), `profile`, `gpuTiming`,
`debugGL` (getError after every pass; slow), `guard` (GI guard band, 48 px), `skyMap` (true), `letterbox` ([r,g,b]).

Frame: `gbuffer → extract → sun → gi → shafts → composite → fx → bloom → grade (palette snap) → ui → present`.
Present = largest integer scale that fits the canvas, letterboxed; fractional only when the canvas is smaller than
the view.

| group | API |
|---|---|
| frame | `begin(camera, t?)` · `batch` · `fx` · `ui` · `addLight(l)` · `end()` · read-only `camera`, `time` between begin and end |
| scene | `setLayers(layers, { keep })` (fresh arrays = new scene: re-freezes light) · `updateLayerRect(name, x, y, w, h)` (edit in place, no re-freeze) · `setEnvironment(env)` (read every frame: mutate or lerp it freely) · `preloadPalette(name \| colours, { async })` |
| world maps | `setDarkMap(cols, rows, bytes, { x, y, tile: 8 })` / `clearDarkMap()` (world-space darkness × `env.dark`) · `setCasterRects(xywh, n)` (≤ 64 object solids in the sun's shadow mask) · `setScreenShake(dx, dy)` |
| quality | `setQuality(q)` · `setAutoQuality(true \| { floor, ceil, slowMs: 18.5 })` · `autoQuality` · `setPassEnabled(slot, on)` · `passEnabled(slot)` · `setGuardBand(px)` · `setScale(n)` |
| tools | `debugView` (one of `DEBUG_VIEW_NAMES`) · `capture(view)` → `{ width, height, data }` · `captureDataURL(view, scale)` (settles first) · `settle(n = 8)` · `bench({ frames, rounds })` → GPU ms per pass · `calibrate()` · `stats` · `ctx` · `layout` · `clientToView(clientX, clientY)` |
| loading | `lightPending` (frozen light not finished; hold a transition on it) · `finishLight()` · `skyPending` · `finishSky()` · `layersPending` · `layerStats` |
| context | `onContextRestored` (re-bake + `setLayers` there; arrays not in `keep` were dropped) · `contextLost` · `dispose()` |

`DEBUG_VIEW_NAMES`: `final prelut albedo depth normal emissive occluder scene sun gi shafts fog light lightstops hdr bloom
haze shadow` (`sun` = shadow × cookie; `shadow` = the cast term alone). `light` hatches above light 2; `lightstops` shows it in stops and never clips (light.md §3).
Depth view grey = round((1 − z)·255): sky (z 1) is black, empty px dark magenta or black.

`stats` (per frame): `drawCalls instances batchInstances fxInstances uiInstances lights points pointCandidates
passMs gpuMs glErrors lutBuildMs lightFreezes lightFreezeCams lightFreezeMs skyMap gpuBytes passesOff autoTier
lightBudget lightsInSolid` (the last two: light.md §2, `round.mjs` warns on them).

## 5. Per-frame drawing: batch, fx, ui, lights

Coordinates are world px, +y down; px i covers [i, i+1), centre i + 0.5. Colours `0xRRGGBB` sRGB, unlit mid-tone
albedo. Everything is cleared by `begin()`.

**Drawing signatures — the four surfaces side by side.** The colour is the LAST argument everywhere except two rows:
`PixelBuf.line` takes the colour BEFORE the width, and `r.fx` takes an alpha after the colour. Passing batch order to a
PixelBuf reads a colour (millions) as a width: `PixelBuf.line` and `r.batch.line` throw a `RangeError` that names both
orders.

| shape | `PixelBuf` (bake, colour) | `Plate` (bake, tone index `v`) | `r.batch` (frame, colour) | `r.fx` (frame, colour + alpha) |
|---|---|---|---|---|
| **line** | **`line(x0, y0, x1, y1, color, width = 1)`** | `strip([[x, y], …], width, v)` | **`line(x0, y0, x1, y1, width, color)`** | `line(x0, y0, x1, y1, width, color, a)` |
| rect | `rect(x, y, w, h, color)` | `rect(x, y, w, h, v)` | `rect(x, y, w, h, color, rot = 0)` | `rect(x, y, w, h, color, a)` |
| px | `put(x, y, color)` | `put(x, y, v)` | `pixel(x, y, color)` | `pixel(x, y, color, a)` |
| disc | `disc(cx, cy, r, color)` | `disc(cx, cy, r, v)` | `circle(cx, cy, r, color)` | `circle(x, y, r, color, a)` |
| ellipse | `ellipse(cx, cy, rx, ry, color)` | `ellipse(cx, cy, rx, ry, v)` | `ellipse(cx, cy, rx, ry, rot, color)` | `ellipse(x, y, rx, ry, color, a)` |
| rotated ellipse | `ellipseRot(cx, cy, rx, ry, angle, color)` | `ellipseRot(cx, cy, rx, ry, angle, v)` | (the `rot` above) | – |
| capsule / limb | `capsule(x0, y0, x1, y1, r0, r1, color)` | `limb([[x, y], …], (t) => r, v)` | `capsule(x0, y0, x1, y1, r0, r1, color)` | `band(x0, y0, x1, y1, w0, w1, color, a)` |
| triangle | `tri(x0, y0, x1, y1, x2, y2, color)` | `poly([x0, y0, …], v)` | `tri(x0, y0, x1, y1, x2, y2, color)` | `tri(ax, ay, bx, by, cx, cy, color, a)` |
| polygon | `poly([[x, y], …], color)` (any) | `poly([x0, y0, x1, y1, …], v, n)` (flat) | `poly(points, color)` (CONVEX) | `poly([x0, y0, …], color, a, n)` |
| strip | `strip([[x, y], …], width \| (t) => w, color \| fn)` | `strip([[x, y], …], width, v)` | `strip(points, widths, color)` | – |

Sizes are px: `width` is a full width, `r` a radius. Plates hold tone indices (0 = empty) and reach a layer with
`plate.flush(pb, tones)`.

**`r.batch` — opaque G-buffer primitives** (lit by the engine, sorted by z against the baked layers):
`rect(x, y, w, h, c, rot = 0)` · `pixel` · `line(x0, y0, x1, y1, width, c)` (width < 1.5 = one px per step) ·
`capsule(x0, y0, x1, y1, r0, r1, c)` · `circle(cx, cy, r, c)` (symmetric with centre x.5 + r = k + .5, or centre x.0 +
whole r) · `ellipse(cx, cy, rx, ry, rot, c)` · `tri` · `quad` (convex) · `poly(points, c)` (convex only) ·
`strip(points, widths, c)` · `polyline(xs, ys, n, width, c)` and `lines(buf, n)` (typed arrays: ropes, grass).
Style (`batch.style(s)`, STICKY per field): `z` (0..1, default `Z.ACTOR`), `occ` (0..255 occluder for the 2D light),
`emis` (0..255; 255 = 4× albedo radiance), `emisGI` (constant light fed to GI while `emis` flickers; 0 = glows,
lights nothing; null = off), `outline` (0xRRGGBB 1 px inner band, or null), `shade` ('flat' | 'round' | 'bevel').
Hoist styles: `const S = makeStyle({...})` (0 bytes per call); `liveStyle` for a mutated one; `batch.styleZ(S, zByte)`
for per-instance depth (`zToByte(z)` once per instance).

**`r.fx` — blended primitives after lighting** (glows, particles, beams, tints): `glow(x, y, r, c, a, falloff = 2)`
· `rect` · `line` (wide = capsule, round ends) · `circle` · `point(x, y, size, c, a)` · `pixel` · `points(buf, n)` ·
`tri` · `quad` · `poly(flatPts, c, a, n)` · `band(x0, y0, x1, y1, w0, w1, c, a)` (tapered, square ends: beams) ·
`ring(x, y, r, width, c, a, squash)` · `ellipse(x, y, rx, ry, c, a)` · `star(x, y, r, c, a, core)` (a crisp 4-point
glint: pickups, lens glints, scenes.md §8.26); soft volumes `veil` / `veilRect` / `plume` (knobs
`veilStyle`, including `core` for a solid body and `turn` for slanted streaks) and broken reflection streaks `streak` (knobs `streakStyle`), scenes.md §8.15, §8.18; moving air
`shimmer(x, y, w, h, amp, phase)` (knobs `shimmerStyle`: rows of the frame shifted by whole px, always air); a
reflection of what is drawn this frame below a waterline `mirror(x, y, w, h, srcY, tint, alpha, phase)` (knobs
`mirrorStyle`: `row jitter gap stretch src seed`; reads the frame like shimmer, scenes.md §8.15); and a net
of light `caustic(x, y, w, h, c, a, phase)` (knobs `causticStyle`), scenes.md §8.21–8.22. Style (sticky, reset
per frame): `{ blend: 'alpha' | 'add' | 'mix', lit: false, gain: 1, z: 0, air: false, on: null, absorb: 1 }`
(`'mix'`: a hue-safe air mix, `mixAir`, scenes.md §8.18); `on: [z0, z1]` draws only on px whose depth is in that
band (ground shadows that never reach the sky, scenes.md §8.25); `absorb` < 1 (alpha blend) dims what is behind less than the
colour adds (lit vapour, scenes.md §8.18); `air: true` marks weather and moving
volumes, which `fx.skipAir` (`?noair=1`) drops; `gain > 1` = HDR (feeds bloom); `lit` multiplies by the
scene light at that px: ambient + key + GI, darkness map included, NOT the analytic term of `'point'` lights; `z > 0` hides it behind G-buffer px nearer than z. fx triangles share
edges without double cover: additive fans have no seams. fx drawn per frame in world space slide over the
background when the camera scrolls (not rigid): use them in front of the play plane, or with a locked camera.

Where an fx lands is decided by two style fields (smaller z = nearer; the bands are in §6):

| fx style | what it does | use it for |
|---|---|---|
| `z: 0` (the default) | drawn over EVERYTHING: actors, props, framing ink | sparks, glints, a flash; never a fog bank (it greys the hero) |
| `z` between `Z.ACTOR` (.38) and `Z.WALL` (.56), e.g. `.5` | hidden behind every px nearer than z (actors .38, ground .42, props .46); drawn over the back wall and the background | fog, haze, dust and shafts that sit BEHIND the actors |
| `lit: false` (the default) | the colour as given | marks that must read in the dark: a sleeper's Zz, a signal, embers, smoke against a night sky |
| `lit: true` | multiplied by ambient + key + GI at that px (darkness map included; `'point'` lights only through their GI) | haze that glows near lamps (give them `gi` > 0, `soft: true`); it VANISHES where nothing is lit (dark water, a night sky) |

A lit veil shows each light's GI disc, so a `'plain'` lamp inside one draws a bright disc: keep lit veils thin
(alpha ≤ ~.25) or light them with `soft: true` lights (light.md §7 *Lit fx in the dark*). Fog that changes during play (a bank rolling in, dusk) is the env's fog moved
with `blendEnv` (light.md §17), not a screen veil.

**`r.ui` — screen px, exact colours, after the snap**: `rect(x, y, w, h, c, a)` · `px` · `bitmap(bits, w, h, x, y,
c, a, scale)` (cached by array identity) · `clip` / `unclip`. On top: `font.draw(ui, text, x, y, { font, color,
align, shadow, outline, maxWidth })`, `font.measure` (also exported by name: `measureText(text, font)`), `FONT_UI` (5×7 caps; lowercase = small caps), `FONT_BOLD`,
`FONT_TINY` (3×5), `scaleFont(f, n)`; the kit in `ui/ui.js`: `createUiTheme(colours)`, `panel`, `divider`, `uiText`,
`bar`, `progressBar`, `drawKey`, `makeIcon` / `drawIcon`, `createMenu`, `createDialogueBox`, `createToasts`,
`createTween`, `fade`, and for pointer UIs `createUiHits` (hover / press / click / keyboard focus per region),
`drawButton(ui, x, y, w, h, label, state, theme)`, `drawPointer(ui, input.pointer, theme)` (formats.md §7). **UI
size follows the frame by one rule:** `uiUnit(app)` is whole px per UI unit, `max(1, round(k))` (1 up to 640 × 360
and at portrait 270 × 480, 2 from 960 × 540, 3 at 1920 × 1080); `scaleUi(ui, unit)` returns a batch in which one
unit is that many px, and `createApp({ uiUnit: 'frame' })` hands that batch to `drawUi` (a number pins it; the
default is 1: `drawUi` gets `renderer.ui` itself). Fonts, panels and hit regions are then written once, in units;
`createMenu`, `createUiHits({ unit })` and `drawPointer` divide the pointer by the unit. Build the
theme from a few palette tones. Panels the scene's lamps should light are baked, not drawn here: `stampPanel` /
`stampSlots` into a layer (formats.md §7).

| UI call | arguments and fields |
|---|---|
| `createUiTheme({ … })` | colours `ink fill fillAlpha cell frame frameLo inner text textHi textDim textOff accent barFrom barTo ghost keyCap keyLip keyLegend` (omitted = neutral greys), `font fontBold fontTiny shadow keyLabels actions cursor panels`; returns them plus `panels.window / tag / cell / strip` |
| `panel(ui, x, y, w, h, style, alpha)` | `style` = a `theme.panels.*` or `{ fill, fillAlpha, frame, frameLo, side, inner, cut, notch, ornament, accent }` |
| `createUiHits({ theme, keys })` | `add(id, x, y, w, h, disabled)` · `remove` · `clear` · `setDisabled(id, on)` · `update(input)` → id clicked · `state(id)` · `rect(id)` · `at(x, y)`; fields `hover focus pressed clicked back byKeys` |
| `createMenu(items, { index, wrap, theme })` | items `{ id, label, type: 'action' \| 'slider' \| 'toggle' \| 'choice', value, min, max, step, choices, disabled }`; `update(dt, input)` → `{ type: 'move' \| 'select' \| 'change' \| 'back', id, value, index }` or null (reused object) · `draw(ui, x, y, o)` · `get(id)` · `select(i)` |
| `makeIcon(art, colors)` / `drawIcon(ui, icon, x, y, alpha, tint, tintMix)` / `scaleIcon(icon, n)` | art: rows split by `/`, one character per px, `.` empty; `colors` maps each character to `0xRRGGBB` |
| `font.draw(ui, text, x, y, o)` | `o`: `font color align ('left' 'center' 'right') shadow outline maxWidth`; also `font.measure` = `measureText`, `font.wrap(text, maxW, font)`, `font.countLines`, `font.textHeight` |
| `app.audio.ui(id, gain)` | a sound on the ui bus: `ui_move ui_select ui_back` (any other id resolves like `play`, sound.md §2) |

All three fonts cover printable ASCII, the arrows, `× …`, the `SYM` symbols and typographic punctuation: `– — ‘ ’
“ ” ° · − ÷ ±` and a no-break space (`‚ „ « » ‹ ›` draw with their ASCII look-alikes). An accented letter draws as its
base letter (é → e). Any other character draws as a box and logs ONE `console.warn` naming it; `font.missingGlyphs()`
lists them, so check it before delivering text-heavy screens.

**Lights**: `r.addLight({ x, y, color: [r, g, b] linear, intensity = 1, radius = 64, kind, soft, aspect, gi })`, ≤ 256
per frame. `soft: true`: no core and no `bloom.glow` halo, a flat-topped pool; `aspect` (1) = pool height / width
(.3–.5 a patch on a floor, 2–3 a column on a wall); `gi` (1) = its share fed to the GI, 0 for a flash (light.md §2,
§7–8). `kind`: `'plain'` (GI only; a pool on surfaces in a dark scene), `'point'` (stylised
falloff, occluded by play-plane solids, arrives over 9 ticks, glow halo; 12 shown in full per view —
`env.lights.budget`), `'spark'` (small carried light, flat levels, weak on the HERO band), `'glow'` (own colour,
smooth, lit scenes too). `important: true` keeps a light ahead of the budget; `name` labels it in the console line that
names any light the budget fades and in `stats.lightBudget` (light.md §2). `addAreaLight(r, { shape: 'disc' | 'rect', … })` spreads N point samples just outside a big
emitter (window, screen, fire pit), soft by default; leave `samples` out (`autoSamples` spaces them by the edge length,
3–12); intensity is per sample (start ≈ 0.55 × one light's). Light that
changes during play: `createEmitterSwitch` (baked emitters on / off, no re-freeze) and `blendEnv` (two LightEnvs mixed
in place), light.md §17.

## 6. Bake time: PixelBuf, bakeScene, depth, palette

**`PixelBuf(w, h)`** — CPU surface in G-buffer encoding (Node and browser). `brush({ z, occ, emis, nx, ny, ztest })`
(sticky; a px is written only where empty or the brush is nearer or equal, ties to the last paint, so paint order
does not layer: a detail on its support needs a nearer z, or `ztest: false`; `pb.rejected` counts dropped writes).
Writes: `put` `tint` `setNormal` `erase` `rect` `line` `ellipse` `disc` `ellipseRot` `paintRotated(cx, cy, angle, hw,
hh, fn)` `capsule` `tri` `poly` `strip` `paintRect(x, y, w, h, fn)` `recolorRect(x, y, w, h, fn)` `computeNormals` `blit`.
Reads: `has` `zAt` `colorAt` `isEdge` `clearAbove`. `toLayer(name, z, parallax)` → a BakedLayer.

**`bakeScene({ seed, view: [W, H], grid | size: [w, h], layers, stages, data })`** → `{ layers, buffers, surface,
lights, dynamic, stats, ctx }` (`stats.hidden`: px each stage painted under nearer paint). A layer def: `{ name, z, parallax: p | [px, py], size?, finish?, brush? }`, back to
front; `finish: true` joins lone px, bevels normals. A stage: `{ name, paint(ctx) }` (a generator `*paint` + `if
(ctx.due()) yield` slices it in `bakeSceneAsync`). `ctx`: `layers` (PixelBufs by name), `rng` (a FUNCTION:
`ctx.rng()` → [0, 1), plus `ctx.rng.range(lo, hi)`, `.int(lo, hi)`, `.chance(p)`, `.pick(list)`; forked per stage name, so
adding a stage never reshuffles another), `fork(salt)` (a sub-stream per item), `surface` (null without a grid: build one with `parseGrid(rows)` for edge fields even in a still),
`grid`, `toLayer(name, wx, wy)` (scrolling scenes only), `keep`, `addLight`, `due`, `warn`, `data`, `stage` (the
running stage's name). The painters and the paint kit are scenes.md. Keep the bake free of DOM calls: then
`scripts/node-run.mjs` can time it in Node (§13).

**Depth model** (`gfx/depth.js`): `createDepthModel(bands?, overrides?)`, default `DEPTH`, constants `Z.*` and
`PARALLAX.*`: NEAR .06 (×1.25) · FORE .14 (×1.1) · FRONT .30 · HERO .36 · ACTOR .38 · SURFACE .42 · PROP .46 ·
WALL .56 · BG1 .68 (×.75) · BG2 .80 (×.5) · BG3 .92 (×.25) · SKY 1.0 (×.05). z is a byte: 1/255 ≈ .0039 per step;
`zToByte` / `byteToZ`. Painting at z ≥ `SKY_SNAP_Z` (.97) writes byte 255 = sky (unlit, unfogged). Layers closer
than .045 in nominal z merge into one scroll class (max 8). Behind WALL + .02 the
rigid-background rules apply (light.md).

**Palette** (`gfx/palette.js`): `rampFrom(anchors, steps, { spread })` (Oklab; 3+ anchors bend the hue) · `greyRamp(n)`
· `buildPalette({ ramps, colors, grey })` (≤ 256) · `registerPalette(name, colours)` then `env.palette = name` (or a
STABLE array: LUTs are cached per array identity) · `nearestPaletteColor` · `hexToLinear` for light colours ·
`litRamp` / `mixRamps` / `gradeColor`: the colours a light makes on a material, for the palette · `airRamps`: the
colours haze and fog make over the sky and far planes · `paletteBudget(spec)`: what `buildPalette(spec)` would make,
counted before the page runs, with a plain message near or over 256 (light.md §14).

## 7. Every other module

| module | main exports | detail in |
|---|---|---|
| `core/loop` | `createLoop({ update, render, frozenUpdate })` → `start stop pause step(n) hitstop(n) slowMo(scale, ticks) advance(ms) resetAccumulator`; `STEP` = 1/60 | here |
| `core/period` | `loopT cycle wave pulse snapPeriod loopWind loopParticles periodicEnv` | formats.md §5 |
| `core/rng` | `makeRng(seed)` (`.fork`), `hash1 hash2 hashString valueNoise fbm noise1 worley worleyInto` | scenes.md |
| `core/math` | `clamp lerp invLerp remap smoothstep wrap lerpAngle damp dampTo approach ease.*`, colour: `hexToLinear linearToHex mixHex shadeHex hexToOklab hexToOklch oklabToHex oklchToHex deltaE lightness` | – |
| `core/events` | `createEvents()` → `on once off onAny emit record count` | – |
| `core/input` | `createInput` (keys, pads, `input.pointer`, `input.script.timeline`), `INPUT_PRESETS`, `BASE_ACTIONS`, `createVirtualInput` (an input your code drives: autopilots) | §10.5 |
| `gfx/lightenv` | `LIGHT_ENV_FIELDS` (every env field: path, default, meaning, range), `envPeriod`, `envDrift` | light.md |
| `gfx/arealight` | `addAreaLight`, `areaLightSamples`, `autoSamples`, `createEmitterSwitch`, `blendEnv` | light.md §7, §17 |
| `gfx/governor` | `createGovernor`, `TIERS` (AUTO quality rules) | §11 |
| `gfx/gl` | `createProgram createTarget createTexture drawFullscreen FULLSCREEN_VS hdrFormat gpuMemory` | §10.2 |
| `paint/*` | build (`buildWall` `buildRoof` `buildDeck` `buildTruss` `buildHull` `buildCanvas`: plane normals), heapfloor (`heapFloor` `crestRows` `heapMass`), heap (`heapLobes` `heapRow` `paintHeap` `lobeSpread`), cliff (`cliffFace` `facetCell`), ink (`inkRope` `inkCoil` `inkPost` `inkChain` `inkLeaves` `inkForm`), rimbake (`bakeRim` `edgeTowardLight` `edgeFacingLight` `bakeLightStats`), tone, noise (`textureStep`), surface (`reliefNormals`, `shadeNormals`, `shapeNormals`, `castKeyShade`, `paintKeyShade`), pattern (`blockNormal`), hang, scatter (`varySet`), plate, backdrop (`fogBank`), dither, prop, emissive, shape, air (skies, `veilTones`, `mixAir`, `discBody` and its `haze` option, `discCover`), water (`reflectBand`, `tileLayer`), calm (`softField`, `streakField`), clock (`createToneClock`, `loopSpan`, `flickerIn`, `staggerOn`, `seamSteps`, `stepFlicker`), frame (`frameRock`, `frameMember`, `frameRail`, `frameLeaves`), room (`createRoom`, `paintRoom`, `shaftFan`), tree (`treeTrunk`, `crownMass`) | scenes.md §6, §8.9–8.11, §8.27–8.29, light.md §12–13, §16 |
| `world/grid` | `parseGrid(rows, legend)` (`.` empty `#` solid `-` one-way `H` ladder), `gridBuilder`, `TILE_SIZE` 8 | scenes.md |
| `world/camera` | `createCamera({ viewW, viewH })` (follow, dead zone, look-ahead, zones, shake), `createPathCamera(keys)`, `liveFromLayer` / `liveToLayer`, `wrapNear`, `loopPan` | formats.md §5, scenes.md §8.19–8.20 |
| `world/bake`, `world/blockout` | `bakeScene`, `bakeSceneAsync`, `buildSurface`, `maskSurface`, `layerMask`; a plan: `blockoutScene`, `planGrid` | §6, scenes.md §4–5, light.md §12, translate.md §8 |
| `world/entity`, `registry` | `Entity EntityList SpatialHash`, `registerEntity` / `createEntity` (spawn by type name), `createRegistry` | – |
| `phys/*` | `createTilemap`, `createMoverWorld` + `PLATFORMER_FEEL`, `createPlatformer` (ladders, one-ways, slopes, slide, wall slide / jump, swimming: §10.5), `createRide` (lifts, floating decks, carts), `createPilot` + `lintRoute` (route autopilot and its lint), `createHeightfield` (ground at any angle), `createVerlet makeRope makeCloth createPendulum`, `createParticles` (simulated: cannot loop) | characters.md |
| `anim/*` | game states, cloth tail and the one-call hero `createHero` `createStates` `POSE_STATES` `createClothTail` `contrastRamp` (states.js: characters.md §3.1); body plans `createBiped` (`face`, `pose.feet / crouch / toe / air`, legs `'free'`) `createQuadruped` (body.js), `createPlan` `telescope` `reachLengths` for other bodies (plan.js); key loops `createKeyLoop` `keyLoopAt` (keys.js); wave cloth `createWaveCloth` `waveClothAt` `waveClothDraw` `waveStrip` `ribbonDraw` (cloth.js); `drawTiny` (tiny.js); `figureCheck` `FIGURE_MIN_H`, on the lit frame `figureCheckLit` (`role: 'hero'`, `parts`) `checkActorsLit` (`roles`) `figureMask` `partMasks` `ribbonCheckLit` `colorDistance`, over a clip `figureCover` `occlusionOverClip` `createOcclusionMeter` (readable.js); `createFigure` (figure.js: views by `begin({ yaw })`, `front`, `depth`, `capsuleZ` `limbZ`, `light`); `createWalk` `walkAt` `loopPath` `crowdMember` `layerToWorldX` `loopBlink` `loopBump` `loopSway` (actors.js); springs, IK, chains, gait, rig (pose bank, sculpt grid), creature helpers; wings and flight paths (flight.js), glints (gloss.js), contact / wall shadows (shadow.js), pose sheets, `VIEWS` `turnaroundView` `sheetEnv`, actor boxes `actorBoxFrom` `actorFigure` (sheet.js) | characters.md §0, §0.6–0.8, §3–6, §16–20 |
| `audio/*` | `createAudio` (`audio.note` for synth notes), `parseManifest`, `playSynth`, `SYNTH_RECIPES` `SYNTH_LOOPS`, `registerSynthAlias`, `SYNTH_VOICES` `playVoice` `noteFreq` `noteMidi`, `createSequencer` (music loops without files), `createScore` (sound on a film's clock), loopers `createLooper` `createStreamLooper`, `renderAudioTrace` `renderScore` `encodeWav` `audioLevels` (offline renders), `plug` (a connection that sums in a fixed order offline) | sound.md |
| `ui/*` | §5; `createTypewriter` (letter-by-letter text); `stampText(pb, text, x, y, { color, font, align, mirror })` bakes lettering into a layer; `stampPanel` / `stampSlots` bake lit panels and recessed slots | formats.md §4, §7 |
| `phys/triggers` | `boxesOverlap(a, b, pad)`, `boxContains(b, x, y)`, `createTriggers()` (pickups, checkpoints, zones), `jumpArc(feel)` (re-exported by mover.js) | §10.5 |
| `app/headless` | `createNullRenderer(w, h)`: a GPU-free stand-in (every draw a no-op); `createApp` uses it under `globalThis.__PX_NODE_RUN__` | §13 |

## 8. Page contract `window.__px`

Installed by `createApp` (or `installPageContract(app, { name, target })`). Every script drives it; drive it
yourself from devtools or `harness.mjs run` steps.

| member | does |
|---|---|
| `ready` | true once the first settled frame is shown |
| `stats()` | `renderer.stats` + `{ frame, tick, sceneTick, scene, fps, paused }` |
| `step(n = 1)` | pause, run n ticks, render once (ends a seek's hold) |
| `pause(on = true)` | stop / resume the real-time loop (resume continues from a seek) |
| `time(t)` → Promise | seek: pause, pose the scene at t s, render; same t → same frame |
| `set({ cam, hud, view, env, …extras })` | `cam: {x, y}` (null = scene camera), `hud`, `view` (debug view), `env` (LightEnv patch, deep-merged, accumulates; null drops it); other keys go to `scene.set`. Returns info + `cam` actually applied |
| `capture(view = 'final', scale = 1)` | PNG `data:` URL of the internal frame (settles first) |
| `layers()` | `[{ name, z, parallax }]` (from `app.setLayers`) |
| `lights()` | `[{ name, x, y, radius, kind, intensity, color }]`, world px: the lights queued for the last frame (`renderer.frameLights()`). A page that knows more replaces it after `createApp` (the pages of `assets/pages/` do): a row may carry `layer` (the light is in that layer's own px) and `emis` (the emissive byte of the lamp's body); `round.mjs` measures both. The starter's row named `lamp` carries its `LAMP_EMIS`; a page that paints a lamp body by hand does the same, or `lamp-ramps` cannot measure that body |
| `env()` | `{ palette, litClamp, emissiveGain, lights, bloom, grade }` of the LightEnv in use (`renderer.environment`), or null |
| `life` | not installed: the page sets `__px.life = () => life.stats` after `createApp`, and the round counts the kits from it |
| `state()` | `{ frame tick sceneTick scene fps paused time cam }` + your `scene.inspect(app)` data (§13) |
| `boxes()` | `scene.boxes(app)` with `vx, vy` = view px at the current camera |
| `figures()` | the lit-frame check (`checkActorsLit`, `characters.md` §0.6) on every rig drawn this frame with a `name`, exact silhouettes; null when none (`round.mjs` prints it) |
| `bake()` | `{ scene, enterMs, totalMs, msPerScreen, stages: [{ name, ms }], warnings }` of the last scene entry (stages need `app.setLayers(baked)`); `stats()` carries `enterMs` and `bake` totals |
| `input` | script: `hold release tap(action, ticks) releaseAll timeline(steps) click(x, y, ticks) pointerTo(x, y) pointerButton(down) pointerOff stick(x, y) record play(masks)` (§10.5) |
| `audio` | `events()` (the audio trace) · `render({ from, seconds })` → `{ bytes, chunks, peakDb, rmsDb, events }` (renders the trace offline into a WAV kept in the page); `render({ from, seconds, score: true })` renders the top scene's `score` instead (+ `seamless`, `loop`) · `score()` → `{ loop, beds, hits }` or null · `chunk(i)` → base64 of 1 MB slice i. `record.mjs --audio` uses it |
| `renderer`, `app` | raw handles |

```js
// devtools console or a harness eval step
await __px.time(1.5);
__px.set({ cam: { x: 4, y: 0 }, env: { sun: { intensity: 0.2 } } });
const png = __px.capture('light', 2);  // data:image/png;base64,…
__px.input.tap('cancel'); __px.step(2);  // scripted input, then 2 ticks
__px.input.timeline([{ at: 0, pointer: [120, 80] }, { at: 5, click: [120, 80] }]); __px.step(10);
```

## 9. URL parameters

Parsed by `createApp` (`parseParams`), so every app has them:

| param | effect |
|---|---|
| `seed=n` | app seed |
| `paused=1` | loop paused after the first frame |
| `t=s` | seek to t seconds on load |
| `cam=x,y` or `cam=<name>` | camera override: a place (world px of the view's top-left), or a NAMED view from the scene's `cameras` table (`{ name: { x, y } \| [x, y] \| { cx, cy } \| (app) => … }`); also `app.setCam(v)` and `__px.set({ cam })`, which take `{ x, y }`, `[x, y]`, `'x,y'`, a name, or null for the scene's own camera. `parseParams` returns the name as `camName` |
| `view=name` | debug view (§4) |
| `nohud=1` | no `drawUi` |
| `q=high\|med\|low\|auto` | light quality; `auto` = AUTO governor |
| `nopasses=gi,bloom` | light passes off; `fx` in the list = `nofx=1` |
| `nofx=1` | `app.fx = false` and every `r.fx` primitive of the frame is dropped: `rigid.mjs --nofx` |
| `noair=1` | only fx drawn under `fx.style({ air: true })` is dropped (`renderer.fx.skipAir`): `rigid.mjs --noair` |
| `audiotrace=1` | the audio records every call for an offline render (`record.mjs --audio` adds it) |
| `baketime=1` | `console.info` the enter time and the per-stage bake ms on every scene entry (`shot.mjs --bake` reads them) |
| `mute=1` | audio muted |
| `scale=n` | force the present scale |
| `env=<URL-encoded JSON>` | LightEnv patch deep-merged into every `setEnvironment` (objects merge; numbers, arrays replace); bad JSON → one console error, ignored. `shot.mjs --vary` sweeps it, and names the variants whose palette did not follow the patch (below) |

The scripts add `paused=1 nohud=1 mute=1` (and `t`, `cam`, `seed` from their flags; no `nohud` with `--hud`).

**Your own parameters.** Every parameter, known or not, is kept as a string in `app.params.raw`. Read one with a
typed default; the fallback's type decides the parse:

```js
// in a scene (app is the App)
const demo = app.param('demo', false);  // ?demo=1 -> true; '0' 'false' 'off' 'no' -> false; absent -> false
const level = app.param('level', 1);  // ?level=3 -> 3; not a number -> 1
const mood = app.param('mood', 'day');  // ?mood=night -> 'night'
// before createApp (to pick the initial scene): readParam(location.search, 'scene', 'title')
```

Pass them to the scripts with `--extra 'demo=1&level=3'` (`shot`, `record`, `rigid`), or in the URL.

**Palettes that read the light.** A palette built at module load (`mixRamps` / `litRamp` of the key colour,
light.md §14) is made before any URL patch is applied, so a `--vary` sweep changes the light and not the palette.
To make it follow, build the env through `withUrlEnv`, then the lit ramps from its values:

```js
const ENV = withUrlEnv({ palette: 'p', sun: { color: [1, 0.78, 0.55], intensity: 1 }, ambient: { near: [0.1, 0.1, 0.12] } });
registerPalette('p', buildPalette({ ramps: [STONE, ...mixRamps([STONE], [ENV.sun.color])] }));
// scene.enter: app.renderer.setEnvironment(ENV)
```

The starter and the sheet page build theirs from constants, and a page that reads a plan takes `B.colors` of
`blockoutScene`, lit for the light in `plan.json`: no patch reaches those. Change that light in the code or in
`plan.json`, and shoot again.

## 10. Extending

Add to your project, not the engine copy, unless the extension needs a shader. The engine has no singletons beyond
the palette and light-pass registries.

### 10.1 A new primitive

Compose. Snippets below use names from `./engine/pixelcore.js`.

```js
// Per frame: a primitive is a function over r.batch (or r.fx) that composes the built-in shapes. A star is concave
// (batch.poly takes convex polygons only), so it is a fan of triangles; shared edges are covered exactly once.
function star(b, cx, cy, rOut, rIn, n, color) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, h = Math.PI / n;
    const tx = cx + Math.cos(a) * rOut, ty = cy + Math.sin(a) * rOut;
    b.tri(cx, cy, tx, ty, cx + Math.cos(a + h) * rIn, cy + Math.sin(a + h) * rIn, color);
    b.tri(cx, cy, cx + Math.cos(a - h) * rIn, cy + Math.sin(a - h) * rIn, tx, ty, color);
  }
  return b;
}
// Bake time: a primitive is a function over a PixelBuf. paintRotated maps each DESTINATION px back to (u, v) in the
// shape (u in [-hw, hw], v in [-hh, hh]): no holes under rotation. Return -1 to leave a px alone.
function stripedPlank(pb, cx, cy, angle, len, thick, ramp) {
  pb.paintRotated(cx, cy, angle, len / 2, thick / 2, (u, v) =>
    (Math.abs(v) > thick / 2 - 1 ? ramp[2] : (Math.floor(u / 6) & 1 ? ramp[4] : ramp[5])));
}
```

Rules: no allocation inside (no arrays or closures per call in per-frame code); integer centres and whole radii for
symmetry; never forward-map source px under rotation (a regular hole lattice that looks like dither). A new GPU shape
(rare) = a type id + inside test in `gfx/shaders/batch.glsl.js` (`T_*`, the `TYPES` defines) and a Batch method that
writes one 12-word instance (`_poly3` is the template); fx shapes live in `passes/fx.js` + `shaders/fx.glsl.js`.

### 10.2 A new light pass

```js
// A light pass fills one of four slots: 'sun' (multiplies the key; neutral white), 'gi', 'shafts', 'bloom' (all
// three ADD light; neutral black). factory(gl, caps, size) → { render(ctx[, hdrTex]) → WebGLTexture, setQuality?,
// dispose?, resetHistory? }. size.width / height = the buffer (view + 1 px pad each side). This one replaces the
// bloom with a flat glow: emissive px × env.glowOnly.gain, no blur.
const GLOW_FS = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_alb, u_aux; uniform float u_gain;
void main() {
  vec3 a = texture(u_alb, v_uv).rgb;
  float e = texture(u_aux, v_uv).g;  // gAux.g = emissive 0..1
  o = vec4(pow(a, vec3(2.2)) * e * u_gain, 1.0);  // linear light to add
}`;
function flatGlowPass(gl, caps, size) {
  const prog = createProgram(gl, FULLSCREEN_VS, GLOW_FS, 'flat-glow');
  const target = createTarget(gl, { width: size.width, height: size.height,
    attachments: [{ internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, filter: gl.LINEAR }] });
  return {
    render(ctx) {
      target.bind();
      gl.disable(gl.BLEND);
      prog.use();
      prog.set({ u_alb: { tex: ctx.gAlbedo, unit: 0 }, u_aux: { tex: ctx.gAux, unit: 1 }, u_gain: ctx.env.glowOnly?.gain ?? 2 });
      drawFullscreen(gl);
      return target.tex[0];
    },
    dispose() { target.dispose(); gl.deleteProgram(prog.program); },
  };
}
registerLightPass('bloom', flatGlowPass);  // every renderer created afterwards; or createRenderer(…, { passes: { bloom: flatGlowPass } })
```

To wrap a default rather than replace it, `getLightPass(slot)` returns the registered factory (`LIGHT_PASS_SLOTS`; the
built-ins are also exported: `createSunPass`, `createGIPass`, `createShaftsPass`, `createBloomPass`).

The pass reads the PassContext `ctx`: `gAlbedo` (sRGB rgb, a = occluder), `gAux` (r = z byte, g = emissive, ba =
normal), `scene` (light scene: emission + occluder), `env`, `time dt frame`, `camera` / `cameraF`, `quality`, `lights`
(buffer px), `sunTex giTex shaftsTex`, `width height viewWidth viewHeight pad`. Every program compiled for the
renderer's context gets the depth / view `#define`s (`Z_WALL`, `PLAY_Z_MIN`, `VIEW_W`, …; `gfx/renderer.js` header).
A factory that throws, or a `render` that throws or returns no texture, disables the slot with one console warning and
the neutral texture takes its place. Anything behind the play plane must stay a function of layer position (rigid):
run `scripts/rigid.mjs` after adding a pass.

### 10.3 A new light kind

The four analytic kinds are fixed in the composite shader. A new kind is a function over `addLight`:

```js
// A new light "kind" is a function that calls r.addLight per frame (allocation-free: reuse one object).
// Strip light: a tube / neon bar / lit slot as n point samples along a segment, stepped flicker that loops in T s.
const L = { x: 0, y: 0, color: [1, 1, 1], intensity: 1, radius: 64, kind: 'point' };
function stripLight(r, x0, y0, x1, y1, o) {
  const n = o.samples ?? 4, T = o.loop ?? 6;
  const level = 1 - (o.flicker ?? 0) * pulse(r.time, T, o.blinks ?? 3, 0.1, 0.08);  // a few short dips per loop
  L.color = o.color; L.radius = o.radius ?? 90; L.intensity = ((o.intensity ?? 1) / Math.sqrt(n)) * level;
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    L.x = x0 + (x1 - x0) * u; L.y = y0 + (y1 - y0) * u + (o.offset ?? 3);  // just below the tube, outside its px
    r.addLight(L);
  }
}
```

Each `'point'` sample gets its own bloom-glow bead; for one smooth bar set `env.bloom.glow.points: false` or use kind
`'glow'`. A genuinely new analytic term = `LIGHT_KIND` in `gfx/passes/composite.js` + its branch in
`gfx/shaders/composite.glsl.js` + the kind parsing in `renderer.addLight`; keep its uniforms in typed arrays (no
per-frame allocation).

### 10.4 A new scene type

A scene is an object of optional members (§3). Types that recur: **still** (locked camera, `time() {}`, nothing
moves), **film / loop** (motion = f(`r.time`), formats.md §5), **scrolling game** (`createCamera` in `update`,
`scene.camera = cam`), **overlay** (pause, dialogue, inventory):

```js
// An overlay scene: pushed over the running scene, which keeps rendering (transparent) but stops updating (modal).
// createApp({ scenes: { play: playScene, pause: pauseScene }, … }); in play.update: if (input.pressed('pause')) app.push('pause')
function pauseScene(app) {
  const menu = createMenu([
    { id: 'resume', label: 'RESUME' },
    { id: 'scale', label: 'TEXT SIZE', type: 'choice', value: 'x1', choices: ['x1', 'x2'] },
    { id: 'restart', label: 'RESTART' },
  ], { theme });
  return {
    modal: true, transparent: true,
    update(dt, app) {
      const ev = menu.update(dt, app.input);
      if (!ev) return;
      if (ev.type === 'back' || (ev.type === 'select' && ev.id === 'resume')) app.pop();
      else if (ev.type === 'select' && ev.id === 'restart') app.switchTo('play');
    },
    drawUi(ui, app) {
      fade(ui, 0.55, 0x000000, app.width, app.height);
      panel(ui, app.width / 2 - 70, app.height / 2 - 34, 140, 62, theme.panels.window);
      menu.draw(ui, app.width / 2 - 54, app.height / 2 - 22, { align: 'left', width: 112 });  // values right-aligned
    },
  };
}
```

`menu.draw` defaults to `align: 'center'`, which only suits action rows; rows with values need `align: 'left'` and a
`width`. A scene that bakes a lot: return a Promise from `enter` (use `bakeSceneAsync` with a loading fade) and
`switchTo` holds on black until it resolves and the frozen light is built.

### 10.5 Input profiles

```js
// Input profile: a preset ('platformer' | 'menu' | 'topdown') plus your own actions and keys (KeyboardEvent.code).
// Actions are bits of an int mask: at most 31 per map. Pads use the W3C standard button indices.
const input = createInput({
  preset: 'topdown',
  extraActions: ['map', 'zoom'],
  extraKeys: { KeyM: ['map'], Tab: ['map'], KeyQ: ['zoom'] },
});
// pass it as createApp({ input, … }) (or the options object itself: createApp({ input: { preset: 'menu' } }))
// per tick (app.input is sampled FIRST each tick):  input.pressed('map') · input.down('primary') ·
// input.buffered('primary', 0.1) + input.consume('primary') · input.axisX() / axisY() in -1..1
```

Every preset has `left right up down` (arrows and WASD; pad d-pad 12–15 and the left stick, dead zones .35 / .55)
and `confirm cancel pause`. The rest:

| preset | key → actions | pad button → actions |
|---|---|---|
| `platformer` (default) | Z, Space, K → jump + confirm · X → attack + cancel · J → attack · C, ShiftLeft, L → dash · E → interact · Enter → confirm + interact · Escape → pause + cancel · Backspace → cancel · P → pause | 0 (A) → jump + confirm · 1 (B) → dash + cancel · 2 (X) → attack · 3 (Y) → interact · 5 (RB) → dash · 9 (start) → pause |
| `menu` | Enter, Space, Z → confirm · Escape → cancel + pause · Backspace, X → cancel | 0 → confirm · 1 → cancel · 9 → pause |
| `topdown` | Space, Z → primary + confirm · J → primary · X → secondary + cancel · K, ShiftLeft → secondary · E → interact · Enter → confirm + interact · Escape → pause + cancel · Backspace → cancel | 0 → primary + confirm · 1 → cancel · 2 → secondary · 3 → interact · 9 → pause |

`INPUT_PRESETS.<name>.keys` / `.padButtons` hold the same maps in code. Full replacement: `{ actions, keys,
padButtons }`; `extraKeys` adds to (or overrides) the keyboard map. One key = one meaning per context (a menu reads
`confirm`, play reads `jump`); on a screen with both a menu and hit regions, one of them owns the arrows
(`createUiHits({ keys: false })`).

**Pointer.** `input.pointer` is sampled in the same `update()` as the keys: `x y` (view px, float; -1 before the
first event), `down pressed released` (button 0; a click between two ticks still reads pressed, then released),
`moved inside wheel type`. `createApp` attaches it to the canvas through `renderer.clientToView` (letterbox and
integer scale handled). Without `createApp`: `input.pointer.attach(canvas, (cx, cy) => r.clientToView(cx, cy))`. Hit
regions, buttons and a drawn cursor: formats.md §7.

**Scripted input** drives the same state as the devices, so a recording is deterministic:

```js
// in a scene (app is the App), or from outside: record.mjs --input steps.json, or __px.input.timeline(steps)
if (app.param('demo', false)) app.input.script.timeline([
  { at: 0, hold: 'right' },  // at = ticks after the call; t = seconds (rounded to ticks)
  { t: 0.8, tap: 'jump', ticks: 12 },  // a held jump: tap holds for `ticks` updates (default 1)
  { t: 2, release: 'right' },
  { t: 2.2, stick: [-0.6, 0] },  // analog stick (stickX and the direction bits); null hands it back
  { t: 3, pointer: [200, 90] },  // move the scripted pointer; null hands it back to the mouse
  { t: 3.4, click: [200, 90] },  // press for `ticks` (default 2), then release
]);
// app.input.script.timelineDone -> true once every step has run
```

Unknown action names throw when the timeline is set. Steps at the same tick run in the order given. `input.reset()`
(a seek that re-enters the scene) clears the timeline: scripted input is for step-mode capture (`--mode step`, which
`--input` implies). Record / replay of a live session: `input.script.record()` … `input.script.play(masks)` (keys and
pads only).

**What the platformer reads** (`PlatformerInput`): any object with `down(a)`, `pressed(a)`, `buffered(a, seconds)`,
`consume(a)`, `axisX()`, `axisY()` over the actions `left right up down` and `jump` (or `jumpAction`). `app.input` is
one; `createVirtualInput(actions)` is one your code drives (a demo, an AI rival), and `createPilot` (below) drives one
along a route.

#### A level with a working hero

**A level with a working hero** is tiles from text, the controller, ladders, one-way ledges, water and a ride. Paint
the art from the same grid (scenes.md) so picture and collision agree; a level from a plan is
`planGrid` in `assets/pages/game.js` (translate.md §8.1).

```js
import { parseGrid, TILE, createTilemap, createMoverWorld, createPlatformer, createRide, createPilot } from './engine/pixelcore.js';
// '#' solid · '-' one-way ledge (jump up through, down + jump drops) · 'H' ladder · '~' water surface · 'w' water
const rows = [
  '................................................',
  '................................................',
  '................................................',
  '................######H.........................',
  '......................H...-----.................',
  '......................H.........................',
  '####..########################~~~~~~~~~~########',
  '####..########################wwwwwwwwww########',
  '####..##########################################',
];
const world = createMoverWorld(createTilemap(parseGrid(rows, { '~': [TILE.WATER_SURFACE, 0], w: [TILE.WATER, 0] })));
const hero = createPlatformer(world, 8, 32, { feel: { SWIM: 1 }, onEvent: (type, e) => app.events.emit(type, e) });
// a floating deck that waits at the near edge for a passenger, crosses, and waits again; it bobs and rocks
const deck = createRide(world, { path: [[240, 48], [292, 48]], w: 28, h: 5, speed: 30, wait: 0.6, start: 'board',
  bob: { amp: 1, period: 2.6 }, rock: { amp: 0.04, period: 3.4 }, dip: 2 });
// each fixed tick, in this order: world.update(dt); deck.update(dt); hero.update(dt, app.input);
// draw the deck at (deck.x, deck.y) rotated by deck.angle; stand the hero's drawing on deck.deckY(heroX)
```

- **A walker stops at a kerb.** A run climbs a rise of `STEP_UP` px at most (1), so a step one tile high is an 8 px
  wall: with one direction held the hero stands at the far side of a one-tile recess until the player jumps (the
  pool above is swum, and left by a jump). Where the hero should walk through, end the recess in slope tiles
  (`'/': [TILE.SLOPE_R, 1]`, `'\\': [TILE.SLOPE_L, 1]` in the legend) or lay `world.addWater({ x, y, w, h })` over
  flat floor; `STEP_UP: 8` walks over every one-tile step, blocks included. The autopilot jumps low walls, so a
  `?demo=1` run hides a kerb: check with `node-run.mjs main.js --hold right --ticks 1800 --trace 60 --fields x,vx`.
- **The world's ends.** The controller keeps its body (`BODY_W` 8 px) `feel.END_MARGIN` px (4, a length) inside
  every closed end of the world, on the ground and in the air: `hero.anim.x` rests 8 px from the end, where the
  camera clamps (exactly on `pxW - viewW`), vx 0 and `'idle'`, so a figure up to 16 px wide is whole in the frame.
  A wider figure: `createPlatformer(world, x, y, { feel: { END_MARGIN: n } })`, n = half its drawn width less 4, or
  `createTilemap(grid, { inset: px })` for every body (open where a side exit is; a wall for boxes, points and
  rays, while tile queries keep the grid's edge); the larger holds. `END_MARGIN: 0` lets the body go up to the
  wall. An open side exit and `{ walls: false }` have no margin, a body placed inside the margin walks out of it,
  and other bodies of the world are not held. Solid columns at each end do the same with a visible wall.
- Held against a wall on the ground the controller reports vx 0 and `anim.state` `'idle'`. `hero.anim` is valid from
  construction and after `place()` (`x` the body's centre, `y` the feet): place a figure from it before the first tick.

- **Ladders** (`H`): up or down at a ladder grabs it (from its top too); `hero.anim.state` is `'climb'`, the
  `'ladder'` event fires with `{on}`; jump lets go; the ladder's top is a ledge you can stand on. A ladder that ends
  on a one-way ledge or over a one-way solid sets the climber down on it; a ledge laid ACROSS a ladder's head is
  climbed through both ways. In a route, `{ climb }` takes the ladder within a tile of the given `x`; with none
  there the pilot emits `stuck` with `reason: 'no-ladder'` and `pilot.lint()` lists it. Speeds
  `LADDER_UP / LADDER_DOWN` (60 / 90 px/s); `body.ladderGrab` widens the grab strip.
- **One-way tiles** (`-`): land on them from above, jump up through, down + jump drops (`'drop'` event).
- **Moving solids** (`world.addSolid(x, y, w, h, { oneWay, material })` then `solid.move(dx, dy)` / `moveTo(x, y)`
  each tick, before the actors): everything standing on it rides along, everything it runs into is pushed, and a
  hero who jumps off within 0.1 s of riding keeps the solid's speed (a rising lift adds to the jump). `createRide` wraps this with a path and a clock:

| `createRide` option | meaning | default |
|---|---|---|
| `path` | deck top-left points in world px, in travel order (one point: it only bobs) | – |
| `w` `h` | deck size | – |
| `oneWay` | true: jump up through the deck (a floating deck, a ledge lift); false: a full box that also pushes (cart, crate lift) | true |
| `speed` `wait` | px/s along the path; seconds held at each stop | 40 / 0.8 |
| `stops` | indices of path points that are stops (the others are passed through) | every point |
| `mode` | `'pingpong'`, `'loop'` (last point back to the first), `'once'` | pingpong |
| `start` | `'auto'`: leaves after `wait`; `'board'`: leaves only when someone stepped on since it arrived (it waits for each passenger) | auto |
| `ease` | slow in and out of each stop (peak speed 1.5 × `speed`) | true |
| `bob` `{ amp, period }` | vertical float in px: MOVES the deck, riders go with it | off |
| `rock` `{ amp, period }` | draw-only tilt in radians: `ride.angle`, `ride.deckY(x)`; the collision box stays flat | off |
| `dip` | px the deck sinks (a spring) while loaded | 0 |
| `onEvent` | `'depart'` / `'arrive'` `{stop}`, `'board'` `{riders}`, `'leave'` | – |

  Read `ride.x y` (integer deck), `ride.moving`, `ride.stop` (path index), `ride.riders`; `ride.reset()` puts it back
  at the first point (a film's `time(t)`: reset, then n updates). Deterministic: no clock but `update(dt)`.
- **Water**: water tiles (`TILE.WATER_SURFACE` on top, `TILE.WATER` below, through your legend) or
  `world.addWater({ x, y, w, h })` boxes (levels on heightfields; change the box's `y` to raise the surface). Every
  actor reads `inWater waterDepth waterSurface submerged`. The controller emits `'water'` `{on, x, y, speed}` when the
  feet go in or out (splash size from `speed`) with or without swimming, so water that kills is a respawn on that
  event (`zones.respawn(hero.body)`). With `SWIM: 1` deeper water than `SWIM_DEPTH` (8 px) is swum:

| feel key (default) | meaning |
|---|---|
| `SWIM` (0) | 1 = swim; 0 = water does not change motion (still emits `'water'`, sets `anim.inWater`) |
| `SWIM_DEPTH` (8) | px of water at the feet before swimming starts; shallower is wading (normal walking) |
| `SWIM_FLOAT` (.75) | where the body settles with no input: feet this share of `BODY_H` under the surface (head out) |
| `SWIM_RUN_MAX` / `SWIM_DRAG` (60 / .5) | top speed in water; share of the run accelerations |
| `SWIM_ACCEL` / `SWIM_RISE` / `SWIM_SINK` (500 / 50 / 70) | how fast vy changes; up held / down held speeds |
| `SWIM_STROKE` / `SWIM_JUMP` (120 / 240) | jump deep down = a stroke up (`'stroke'` event); jump near the surface = a jump out |

  `hero.anim.state` is `'swim'`, `hero.swimming` is true; `anim.waterDepth` places a waterline on the drawing.

#### An autopilot along a route

**An autopilot along a route** (`createPilot`): every recorded game needs one (`?demo=1`), and a hand-written one is
where long recordings stall. Give it the steps; it presses what a player would:

```js
const pilot = createPilot(hero, [
  { to: 120 },  // walk to x 120: gaps (a drop deeper than gapDepth) and low walls are jumped
  { climb: 'up', x: 180 },  // walk to the ladder (its centre x), climb until standing on its top
  { to: 136 },  // back along the ledge
  { to: 230 },  // off the ledge (jumped as a gap) to the near edge
  { ride: deck, until: 1 },  // wait until the deck is stopped at this edge, step on, ride to stop 1
  { to: 340 }, { wait: 0.5 },  // a beat: a pause (no bare { jump } here: see "A jump must go somewhere")
  { run: (p, hero) => { p.input.hold('right'); return hero.anim.x > 360; } },  // your own rule; true = done
], { onEvent: (type, e) => { if (type === 'stuck') console.warn('pilot stuck', e); } });
// each tick: world.update(dt); deck.update(dt); pilot.update(dt);
//            hero.update(dt, app.param('demo', false) ? pilot.input : app.input);
```

Steps: `{ to: x, tol }` · `{ climb: 'up' | 'down', x, to }` (`to` = stop at that feet y) · `{ ride, until }` · `{ wait:
s }` · `{ jump: ticks | true, to | dir }` · `{ run: (pilot, hero, dt) => boolean }`. **A jump must go somewhere.** A
bare `{ jump }` is a standing hop, which reads as a bug in a recording: walk `{ to }` across a gap or a wall (the
pilot jumps those itself) or make it a running jump `{ jump: 14, to: 420 }`. `lintRoute(route)` lists such steps
before the run; `pilot.lint()` adds what happened (`standing-jump`, `jump-over-nothing`: every jump is logged with
its take-off, landing and what was under the arc); `pilot.report()` is plain data: return it from the scene's
`inspect` (`inspect: () => ({ pilot: pilot.report() })`) and read `__px.state().pilot.issues`. Options: `probe` (14 px it looks ahead),
`gapDepth` (20), `stuckAfter` (3 s without getting closer: `pilot.stuck`, a `'stuck'` event, and a jump a second),
`actions` (extra buttons for `run` rules). Read `pilot.done`, `pilot.index`, `pilot.step`. Check a route without a
browser: `node-run.mjs main.js --params demo=1 --ticks 5400 --trace 60 --fields x,step,stuck --until "s.done"`
(expose them from `inspect()`).

For rules of your own, sense the level with what the physics uses: `world.collideRect(x, y, w, h)`,
`map.groundBelow(x, y)` / `map.raycast(...)` (tiles), `ground.yAt(x)` (heightfields), `b.wallL` / `b.wallR`.
A press is the false → true edge of `pilot.input.set(a, true)` (`createVirtualInput`).

#### Pickups, checkpoints, zones

The overlap bookkeeping every level rewrites, against the hero's body box:

```js
// once, after the level is built (world px, top-left boxes)
const zones = createTriggers({ spawn: { x: 40, y: 260 } });
for (const g of GEMS) zones.add({ id: g.id, kind: 'pickup', x: g.x, y: g.y, w: 8, h: 8, pad: 3 });  // pad: forgiving
zones.add({ id: 'cp1', kind: 'checkpoint', x: 900, y: 200, w: 16, h: 64 });
zones.add({ id: 'cave', kind: 'zone', x: 1400, y: 0, w: 300, h: 360 });
function onTrigger(type, z) {  // hoisted: no closure per tick
  if (type === 'pickup') app.events.emit('pickup', { x: z.x, y: z.y });  // sound + particles through createFeel
  else if (type === 'enter' && z.id === 'cave') app.audio.setScene('cave');
}
// each tick, after hero.update:   zones.update(hero.body, onTrigger);
// on a death:                     zones.respawn(hero.body);   (the last checkpoint's floor, else the spawn)
// HUD and saves:                  zones.count() → { picked, pickups, reached } · zones.save() / zones.load(s)
```

`boxesOverlap(a, b, pad)` and `boxContains(b, x, y)` are the same tests for anything else (a hazard, a door, an
enemy's reach). Boxes cover `[x, x + w)`: touching edges do not overlap.

#### Reaching something in the air

A gap rule jumps at the edge; a gem above the path needs the jump timed so the arc
passes through it. `jumpArc(feel)` simulates a full-height running jump with the controller's own rules (take-off,
apex half-gravity, MAX_FALL, air acceleration) tick by tick; ask it whether jumping NOW touches the target:

```js
const arc = jumpArc(hero.feel, { vx: hero.feel.RUN_MAX });  // PLATFORMER_FEEL: apex 43 px at tick 19, lands 80 px on
const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump']);  // the hero reads vi: hero.update(dt, vi)
function driveTo(next) {  // next: the nearest box ahead still to reach, or null
  const b = hero.body;
  vi.set('right', true);
  const now = !!next && hero.grounded && arc.reaches(next.x - b.x, next.y - b.y, next.w, next.h, b.w, b.h);
  vi.set('jump', now || (hero.vy < 0 && vi.down('jump')));  // held while rising, released at the top: the arc's default
  vi.update();
}
```

`reaches` asks for the body to get 2 px into the box (the last argument, `inset`): the first take-off that only grazes
it misses once the mover rounds to whole px. `arc.tickAt(…)` gives the tick (−1 never); `arc.apex`, `arc.apexTick`,
`arc.land` are the arc's numbers.
Make a new arc when the feel changes (a mode, a vehicle). Higher than `arc.apex` above the ground cannot be reached
by a jump from the flat: put a step under it. Check a whole route in one Node run: `node-run.mjs main.js --params
demo=1 --ticks 7200 --trace 60 --fields x,picked --until "s.done"` (formats.md §3).

#### Slopes at any angle, slide, walls

Tile slopes are 45°. Any other angle comes from a heightfield ground (a surface y
per px column) added to the mover world; paint the art from the same numbers so picture and collision agree:

```js
const world = createMoverWorld(createTilemap(parseGrid(rows), { walls: false }));
const ground = world.addGround(createHeightfield({ width: levelW }));  // { bottom: true } for overhangs
ground.fromPoints([[0, 300], [240, 300], [330, 250], [420, 250], [450, 300], [800, 300]]);  // straight runs, any angle
ground.clear(600, 640);  // a gap
const hero = createPlatformer(world, 40, 260, { feel: { STEP_UP: 2, SLIDE_ANGLE: 38, WALL_SLIDE_MAX: 70, WALL_JUMP_X: 170 } });
// bake: for (let x = 0; x < P.w; x++) { const y = ground.yAt(x); if (y === y) P.rect(x, y, 1, P.h - y, ROCK[6]); }
```

| feel key (default) | meaning | try |
|---|---|---|
| `STEP_UP` (1) | px a run climbs per px: 1 = 45°, 2 ≈ 63°; steeper is a wall. Also the tallest kerb a walk climbs: 8 walks over one-tile steps. Descents are followed as steep as the ground | 2 for hills |
| `SLIDE_ANGLE` (0 = off) | ground steeper than this (degrees) slides the body downhill at `SLIDE_ACCEL` (700) up to `SLIDE_MAX` (240); a rise that steep is a wall it stands at; jump works while sliding | 38–45 |
| `WALL_SLIDE_MAX` (0 = off) | airborne, falling, pressing into a wall: the fall is capped at this px/s | 60–80 |
| `WALL_JUMP_X` / `WALL_JUMP_Y` (0 = off / 270) | jump in the air within `WALL_REACH` (2) px of a wall, or `WALL_COYOTE` (0.08 s) after leaving it: kick away at X, up at Y; input toward that wall is ignored for `WALL_JUMP_LOCK` (0.14 s) | 150–180 / 260–290 |

New events: `walljump` {x, y, dir}, `slide` {on}, `wallslide` {on}; `hero.anim.state` adds `'slide'` and `'wall'`,
`hero.anim.slope` (dy/dx underfoot, + = down to the right) tilts a rig. `hero.body.groundSlope` is the same for any
actor; `groundMat` is the heightfield's `material` (footstep sounds).

#### Feel at run time: modes and vehicles

`createPlatformer` reads its feel object every tick, so a mode switch swaps
the numbers in place — no second controller:

```js
// a mount / vehicle / water / power-up is a feel patch + its own drawing; keep the patches as data
const MODES = {
  foot:  { ...PLATFORMER_FEEL },
  mount: { RUN_MAX: 220, RUN_ACCEL: 900, RUN_DECEL: 300, AIR_MULT: 0.4, JUMP_SPEED: 240, STEP_UP: 2, SLIDE_ANGLE: 0 },
  swim:  { GRAVITY: 260, MAX_FALL: 60, JUMP_SPEED: 120, AIR_MULT: 1, RUN_MAX: 70 },
};
function setMode(hero, name) { Object.assign(hero.feel, PLATFORMER_FEEL, MODES[name]); hero.mode = name; }
// enter / leave on a fact (a key press near the mount, a water tile) and emit an event for sound + particles:
// if (input.pressed('interact') && near(mount)) { setMode(hero, 'mount'); app.events.emit('mount', { x, y }); }
```

Start each patch from `PLATFORMER_FEEL` (as above) so a key one mode set never leaks into the next. `BODY_W` /
`BODY_H` are read only at creation: a different body size is a new `createPlatformer` at the same position.

### 10.6 Store (saves, settings)

```js
// Saves / settings: versioned JSON in localStorage with an in-memory fallback (private windows, file://, quota).
const settings = createStore({
  key: 'myproject.settings', version: 2,
  defaults: { volume: 0.8, quality: 'auto', textScale: 1 },
  migrate: (data, from) => (from < 2 ? { ...data, textScale: 1 } : data),  // once per version step
  sanitize: (d) => ({ ...d, volume: Math.min(1, Math.max(0, +d.volume || 0)) }),
});
settings.load();
settings.set('volume', 0.5);
settings.saveSoon();  // written after 30 ticks of quiet: call settings.tick() once per tick
```

It never throws; `settings.persistent` says whether storage really works. Unknown keys survive (a newer build's
fields are kept by an older one). `export()` / `import(json)` for save files.

## 11. Performance rules

Measured on a laptop GPU (ANGLE / Metal) unless noted; treat as orders of magnitude.

- **Frame**: whole frame at 640×360 ≈ 2.0 ms on `high`, 1.3 `med`, 0.5 `low`; GI is 80–88 % of it. A standing camera
  takes a static shortcut (≈ 0.4 ms). Software GL (SwiftShader, a proxy for weak machines): ≈ 1.9 s per frame on
  `high`; AUTO dropped it to `low` at ≈ 30 fps within 8 s. Ship anything others will open with
  `app.renderer.setAutoQuality(true)` (or `?q=auto`); AUTO counts a frame > 18.5 ms as slow over 120-frame windows.
- **Once per scene**: frozen light 3–5 ms for one screen, 18–21 ms for a wide scrolling scene (80–90 cameras); palette
  LUT 20–70 ms (call `preloadPalette(name, { async: true })` before the bake); bake budget < 250 ms per 640×360 screen
  of art (typical 30–70 ms); slice bigger bakes with `bakeSceneAsync` (8 ms slices).
- **Garbage**: ≤ 2 KB of JS allocation per rendered frame. No arrays, objects, closures or string building in `render`
  / `update`; hoist styles with `makeStyle`; reuse light objects; particles and ropes in typed arrays
  (`polyline`, `lines`, `fx.points`). Measure after ≥ 900 warm-up ticks (cold code boxes every float).
- **Edits**: change baked art with `updateLayerRect` (no re-freeze); a fresh `setLayers` re-freezes light (a stall).
- **Limits**: 256 `addLight` per frame, 12 analytic point lights in full per view, 64 caster rects, 8 `env.areas`,
  8 scroll classes, 256 palette colours, 31 input actions.
- **Memory**: a layer costs w × h × 8 bytes on the CPU (albedo + aux; + 2 where it carries material bytes) and up to the same on the GPU (empty chunks are
  skipped: four layers of a plain 640×360 scene upload a little over half of their 10 MB). Whole GPU footprint
  (`stats.gpuBytes`): about 33 MB for a 480×270 one-screen loop, about 70 MB for a 640×360 scene 1.5 screens wide. Bake per scene, not the whole world at
  load; to free the CPU copies pass `keep: []` to `setLayers` and drop your own references (then re-bake in
  `onContextRestored`). Budgets for shared builds: formats.md §10.

## 12. Gotchas

- `PixelBuf.line(x0, y0, x1, y1, color, width)` but `r.batch.line(x0, y0, x1, y1, width, color)`: the §5 signature
  table. A swapped call throws a `RangeError` naming both orders; so does a radius over 4096 px in `capsule` /
  `ellipse` (a colour passed as a size). Any other endless loop is reported as "page busy" with the stage (§13).
- Batch styles are sticky PER FIELD: a style without `emis` inherits the previous primitive's glow. Give every style
  all of `z occ emis emisGI outline shade`.
- The scene camera reaches `r.begin` before `render` runs: move a film camera in `camera.interp` (formats.md §5),
  not in `render`. A scrolling scene uses `createCamera`: `cam.update(dt, box)` in `update` with a box `{ x, y, w,
  h, vx?, onGround? }` (a platformer's `hero.body` works as it is) and `scene.camera = cam`.
- `createParticles`, springs and chains simulate: they loop or seek only when replayed (films: `loopParticles`).
- `ctx.toLayer` assumes a camera centred on the point; with a locked camera at (0, 0) layer px = screen px at any
  parallax. Keep background parallax < 1 even when locked (a layer at exactly 1 joins the play plane's scroll class).
- `env.palette` as an array must be the same array every frame (LUT cache by identity).
- Sky and light colours pass the palette snap: put them (or near tones) in the palette, or they snap to an unrelated
  ramp.
- `menu.draw` centres by default (§10.4).
- Sound before the first user gesture: a loop returns a PENDING handle that starts on unlock, one-shots are dropped
  (sound.md §1); with no `manifestUrl` every id plays its synth stand-in (sound.md §2).
- Importing from `pixelcore.js` pulls all 146 engine modules (≈ 2.5 MB as a single file). When download size matters,
  import from the modules themselves (`./engine/gfx/renderer.js`, `./engine/world/bake.js`, …): the §2 renderer-only
  page drops to 36 engine modules, ≈ 0.8 MB (`build-single.mjs` prints both numbers for yours).

## 13. Debugging: hangs, bake times, game state

**A page that never answers.** An endless loop in a bake stage or in `scene.enter` blocks the page's main thread.
`shot`, `record`, `rigid` and `harness` notice it (an evaluate gets no answer), pause the page through the DevTools
debugger and print where it is:

```text
shot: ERROR page busy for 30 s while waiting for window.__px.ready on index.html?...: the main thread never answered
  bake stage: "wires"
  stuck in:
    paint (main.js:138)
```

The usual causes: a loop whose step comes out 0 (or NaN), a `while` whose exit never comes. (Swapped `line`
arguments throw instead, §5.) After 6 s the scripts print a `[busy]` line while they keep waiting; `--timeout <ms>` shortens the wait.

**Time a bake, or step the game, in Node** (no browser, no GPU):

```sh
node $S/scripts/node-run.mjs main.js  # per-stage bake ms of the first scene
node $S/scripts/node-run.mjs main.js --ticks 3600 --state  # one minute of game time, then __px.state() as JSON
node $S/scripts/node-run.mjs main.js --params 'demo=1' --ticks 5400 --state  # does the autopilot finish the level?
node $S/scripts/node-run.mjs main.js --params 'demo=1' --ticks 5400 --trace 30 --fields x,y,vx  # a row every 0.5 s
node $S/scripts/node-run.mjs main.js --params 'demo=1' --ticks 9000 --until 's.done'  # the tick it happens
```

`--trace n` prints the named `inspect()` fields (default: every number and flag) every n ticks of ONE run, instead
of one full bake per probe; `--until <expr>` (`s` = `__px.state()`) stops at the first tick it is true; `--hold
<a,b>` holds input actions for the whole run (`--hold right`: where a hero with one direction held stops; an action
the page lacks is exit 2); `--json <file>` holds the `--trace` rows as `trace: [{ tick, …fields }]`.

It loads the page's own module with a small DOM stand-in; `createApp` gets a null renderer (`app/headless.js`), so
`enter` bakes, `update` simulates and `render` / `drawUi` draw nothing. A hang is paused after `--timeout` seconds
(default 20) with the same stack. It needs the bake and the scene code free of DOM / WebGL calls (keep those in the
page's last lines, as the starter does).

**Per-stage bake times in the page.** Pass the whole bake result: `app.setLayers(baked)`. Then `?baketime=1` prints
the table to the console on every scene entry, `shot.mjs --bake` prints it, and `__px.bake()` returns it. A bake
over 250 ms per screen (§11) is worth slicing or simplifying; the stage table says which one.

**Game state, stepping, boxes.** Give the scene `inspect()` (plain data) and `boxes()` (actor boxes); then step and
read from any script:

```js
// scene members
inspect() { return { hero: { x: hero.body.x, y: hero.body.y, vx: hero.vx, state: hero.anim.state }, score }; },
boxes() { return [{ name: 'hero', x: hero.body.x - 6, y: hero.body.y - 10, w: 20, h: 28 }]; },
```

```sh
cat > steps.json <<'JSON'
[ { "goto": "index.html?paused=1&mute=1" }, { "waitFor": "window.__px && __px.ready" },
  { "eval": "__px.step(300); __px.state()" }, { "eval": "__px.boxes()" } ]
JSON
node $S/scripts/harness.mjs run steps.json  # prints each eval's JSON
node $S/scripts/shot.mjs index.html --out shots/hero.png --step 300 --box hero --scale 2  # + shots/hero_box-hero.png
```

In devtools: `__px.pause(); __px.step(1); __px.state()`; `__px.time(t)` seeks. `__px.boxes()` adds `vx, vy` (view px).

What the scripts read from `state()`: `cam` as `{ x, y }`, a plain number (a side-scroller's camera x) or `[x, y]`
(`record.mjs --game` takes the camera out of the motion map with it; one it cannot read is a WARNING that says what
it is); an actor's state from its `boxes()` row, else `state().<name>.state`, `state().actors.<name>.state`, and
for the hero `state().hero.state`. `__px.figures()` rows carry `parts: { head, body, legs: { px, contrast } }`.