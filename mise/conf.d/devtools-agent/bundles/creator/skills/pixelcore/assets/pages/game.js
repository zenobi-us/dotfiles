// @ts-check
// A game: plan.json as a level that plays. `new-project --kind game` copies this file as main.js.
//
// ONE plan gives the picture and the collision. blockoutScene paints the plan's shapes, sky in bands, and returns the
// palette of the first frame (the lit ramps of every material: B.colors). planGrid turns the play plane's
// `cast: 'slab'` shapes (ground and ledges seen in section) into the 8 px collision grid, and the `ground` stage
// below paints exactly those tiles, so what looks solid is solid.
//   the level   a step one tile high becomes a slope (`slopes`): a walker holding one direction climbs it instead of
//               stopping dead. The world's two side walls stand INSIDE the grid (createTilemap `inset`): the grid's
//               own end stops the 8 px body, not the figure drawn round it, which the frame would cut. A taller step
//               is a wall the player jumps: make it one on purpose.
//   the ground  its cut face is painted as strata. Keep it to 12 % of the frame or less, or give it more than one
//               kind of layer: a tall face in one tone is the dead slab at the foot of the frame.
//   the hero    createPlatformer on that grid, drawn by createHero, starts at the plan's `start`; the camera
//               follows, so the FIRST VIEW is the frame round `start`: stage it like a still (the hero and the
//               subjects the brief names are in it).
//   the lamps   each lamp of the plan is a kit under ONE life manager (round.mjs reads __px.life). A lamp's body is
//               a plan shape with role 'light' at emissive 90–130; no bloom halo. A lamp set on a pane or an opening
//               that lies on a wall is SOFT at .3: its pool is the wall's glow, hard rings as a plain point light.
//   ?demo=1     an autopilot walks from start to the far end (every recorded game needs one). REPLACE its route.
//
//   node $S/scripts/node-run.mjs main.js --hold right --ticks 1800 --trace 60 --fields x,vx,state   # holding one way: account for every stop
//   node $S/scripts/shot.mjs index.html --out shots/first.png --view final,prelut,albedo,normal,light,occluder --step 60 --scale 2
//
// From here the plan stays the map and this file becomes the game: replace ART.stages entry by entry with bake
// stages of your own, and add every new ramp to the palette beside B.colors with its lit ramps (mixRamps).
import plan from './plan.json' with { type: 'json' };
import {
  createApp, STEP, setFrame, withUrlEnv, bakeScene, blockoutScene, planGrid, planShapeBox, Z, FACE_MIN_H,
  rampFrom, buildPalette, registerPalette, hexToLinear,
  shapeMask, shapeFn, formRelief, formPlane, patternOf, paintSurface,
  createTilemap, createMoverWorld, createPlatformer, createPilot, createVirtualInput, createCamera, createHero,
  createWind, createLife, createLamp, createCollider,
} from './engine/pixelcore.js';

const [W, H] = plan.size, S = setFrame(W, H), px = S.px;      // every default length follows the plan's frame

// ---- 1. The plan: its picture, its palette, its collision -----------------------------------------------------
const PLAY = (plan.planes.find((/** @type {any} */ p) => p.depth === 0 && p.name !== 'sky') ?? {}).name;
/** ground and ledges seen in section: the collision grid, painted by the `ground` stage @param {any} s */
const isSlab = (s) => s.plane === PLAY && s.material?.cast === 'slab' && s.figure !== true;
const B = blockoutScene(plan, { view: [W, H], figures: false });      // light, lamps, regions, start, the palette
const ART = blockoutScene({ ...plan, shapes: plan.shapes.filter((/** @type {any} */ s) => !isSlab(s)) }, { view: [W, H], figures: false });
const GRID = planGrid(plan, [W, H], { slopes: true });
const slab = plan.shapes.filter(isSlab).sort((/** @type {any} */ a, /** @type {any} */ b) => b.shape.box?.[2] * b.shape.box?.[3] - a.shape.box?.[2] * a.shape.box?.[3])[0];
/** the ground's ramp and body step: those of the plan's largest slab */
const GROUND = (slab && plan.palette.ramps[slab.material.ramp]) || [0x2b313c, 0x454d5a, 0x5f6878, 0x848e9d, 0xa9b3c2];
const GBODY = Math.min(GROUND.length - 2, Math.max(1, slab?.material.body ?? GROUND.length >> 1));

// PLACEHOLDER hero ramps, dark → light: REPLACE. A value plan even for a stand-in: dark legs, a light top, light skin,
// the darkest outline, one accent the scene behind does not hold, and hair darker than the skin in a hue of its own:
// a head in greys is lost against a grey sky, dark or light.
const SKIN = rampFrom([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6);
const TOP = rampFrom([0x3a4250, 0x6c7684, 0xa4aeba, 0xdfe4ea], 6);
const LEGS = rampFrom([0x0e1016, 0x232832, 0x3c4452], 5);
const ACCENT = rampFrom([0x0e3a40, 0x1c8a8c, 0x6fe0c8], 5);
const HAIR = rampFrom([0x3a100a, 0x9a3418, 0xe0702c], 5);
registerPalette('plan', buildPalette({ colors: B.colors, ramps: [SKIN, TOP, LEGS, ACCENT, HAIR] }));

// The plan's key, fill and sky, one haze step per plane. areas: where life.areas writes the lamps' spill.
const ENV = withUrlEnv(B.stack.apply({ ...B.env, palette: 'plan', areas: [], bloom: { halo: 0 }, lights: { dither: 0.02 } }));

/** the plan's lamps as the checks read them (a light takes LINEAR rgb); soft at .3 on a pane or an opening on a wall */
const LIGHTS = B.lamps.map((l, i) => {
  const [w, h] = B.layerBox[l.layer], on = [0, 0];
  for (const s of /** @type {any[]} */ (plan.shapes)) {
    const b = B.layerOf[s.plane] === l.layer && !s.figure && planShapeBox(s.shape), u = b && l.x / w - b[0], v = b && l.y / h - b[1];
    if (b && u >= 0 && u <= b[2] && v >= 0 && v <= b[3]) on[/light|opening/.test(s.role) ? 0 : 1]++;
  }
  return { name: `lamp${i + 1}`, ...l, color: hexToLinear(l.color), kind: 'point', intensity: 1, ...(on[0] && on[1] ? { soft: true, intensity: 0.3 } : {}) };
});

/** The ground, from the grid's own tiles. @type {import('./engine/world/bake.js').StageDef} */
const ground = {
  name: 'ground', paint(ctx) {
    const P = ctx.layers.surface, s = /** @type {NonNullable<typeof ctx.surface>} */ (ctx.surface), seed = ctx.seed;
    const body = shapeMask(s.solid, s.w, s.h), crust = shapeFn(0, 0, s.w, s.h, (x, y) => (s.solid[y * s.w + x] && s.up[y * s.w + x] <= 2 ? 1 : 0));
    // STRATA: long courses laid along the ground on a relief body, so the cut face shows layers and takes the key on
    // its bumps. occ 255: the ground is what lamps must not shine through. Bumps under about 0.02 leave the form flat.
    paintSurface(P, body, formRelief({ surface: s, round: px(8), bumps: [[0.02 / S.k, S.len(9)], [0.06 / S.k, S.len(4)]], seed }),
      { ramp: GROUND, body: GBODY, pattern: patternOf('courses', { cell: [px(46), px(7)], seed: seed + 1 }), wear: 0.35, occ: 255, seed: seed + 1 }, { z: Z.SURFACE });
    // the top two px face UP: the lit edge the hero walks on
    paintSurface(P, crust, formPlane({ pitch: 60 }), { ramp: GROUND, body: GBODY + 1, occ: 255 }, { z: Z.SURFACE, ztest: false });
  },
};

// ---- 2. The hero ------------------------------------------------------------------------------------------------
// A face is judged from FACE_MIN_H px up and needs 8 px of skin round its eye: this rig has them 2 px above that
// height. A hero that would come out just under it is drawn AT it.
const AH = px(26), HERO_H = AH >= 20 && AH < FACE_MIN_H + 2 ? FACE_MIN_H + 2 : AH;
/** the side walls stand half the hero's height inside the world: the figure (a stride wider than its body) stays whole in the frame */
const END = Math.ceil(HERO_H / 2);
const MAP = createTilemap(GRID, { inset: END });
const HERO = createHero({ H: HERO_H, skin: SKIN, top: TOP, legs: LEGS, hair: HAIR, brow: LEGS[0], outline: 0x0a0c11, head: 0.32, z: Z.HERO,
  name: 'hero', face: true, cloth: { joint: 'neck', ramp: ACCENT, n: 6 },
  ground: (x, y) => MAP.groundBelow(x, y - 2, H) });
const IDLE = createVirtualInput(['left', 'right', 'up', 'down', 'jump']);   // what a replay with nobody at the keys reads

/** the first standing place at or after column x: [x, y of the ground's top] @param {number} x */
function standAt(x) {
  for (let e = (END >> 3) + 1, tx = Math.max(e, Math.min(GRID.w - 1 - e, x >> 3)); tx < GRID.w - e; tx++)
    for (let ty = 1; ty < GRID.h; ty++) if (GRID.kinds[ty * GRID.w + tx] === 1 && GRID.kinds[(ty - 1) * GRID.w + tx] === 0) return [tx * 8 + 4, ty * 8];
  return [x, GRID.pxH - 8];
}

/**
 * The running game, built fresh on every reset (same seed = the same run again).
 * @param {any} app
 */
function createSim(app) {
  const seed = app.seed, demo = !!app.param('demo', false), [sx, sy] = standAt(B.start[0]), goal = GRID.pxW - px(40);
  const cam = createCamera({ viewW: W, viewH: H, seed });
  const sim = {
    cam, goal, done: false, stuck: 0,
    world: /** @type {any} */ (null), ctl: /** @type {any} */ (null), pilot: /** @type {any} */ (null),
    life: /** @type {any} */ (null), wind: /** @type {any} */ (null),
    reset() {
      sim.world = createMoverWorld(MAP);
      sim.ctl = createPlatformer(sim.world, sx - 4, sy - 16, { onEvent: (/** @type {string} */ type, /** @type {any} */ e) => app.events.emit(type, e) });
      // the route: walk to the far end (gaps and low walls are jumped). REPLACE with the level's own steps
      sim.pilot = createPilot(sim.ctl, [{ to: goal }], { onEvent: (/** @type {string} */ type) => { if (type === 'stuck') sim.stuck++; } });
      sim.done = false; sim.stuck = 0;
      HERO.reset(sim.ctl.anim.x, sim.ctl.anim.y, 1);
      // ONE wind and ONE manager for everything alive: add blades, hangers, critters, weather here (life.add)
      sim.wind = createWind({ x: S.len(10), gust: S.len(16), seed });
      ENV.areas.length = 0;
      sim.life = createLife({ wind: sim.wind, events: app.events, collider: createCollider({ tilemap: MAP }), view: [W, H], seed, layers: B.stack });
      for (const [i, l] of B.lamps.entries()) {
        const plane = B.stack.planes.find((p) => p.name === l.layer);   // a lamp behind the play plane lives in that layer's px
        const { name, color, intensity, soft } = LIGHTS[i];
        sim.life.add(createLamp({ x: l.x, y: l.y, color, intensity, soft, radius: l.radius, model: 'steady', important: i === 0, name, ...(plane ? { plane } : {}) }));
      }
      cam.setScene({ pxW: GRID.pxW, pxH: GRID.pxH });
      cam.snap(sim.ctl.body);                                  // the first view: the frame round the start
    },
    /** One fixed tick. @param {number} dt @param {any} input the keys, or the autopilot's */
    step(dt, input) {
      const { world, ctl, pilot, life, wind } = sim;
      world.update(dt);
      if (demo) pilot.update(dt);
      ctl.update(dt, demo ? pilot.input : input);
      if (ctl.body.y > GRID.pxH + px(40)) { ctl.body.x = sx - 4; ctl.body.y = sy - 16; }   // fell out of the world: back to the start
      if (ctl.anim.x >= goal) sim.done = true;
      HERO.update(dt, ctl.anim, wind.sample);                  // the figure reads the controller; it never moves it
      life.actor(ctl.body, ctl.anim.vx, ctl.anim.vy);          // the hero parts and bumps things this tick
      life.update(dt, cam);
      cam.update(dt, ctl.body);
    },
  };
  sim.reset();
  return sim;
}

// ---- 3. The scene and the app -----------------------------------------------------------------------------------
/** the life counts of the running scene (round.mjs reads __px.life) */
let lifeStats = () => /** @type {any} */ (null);

/** @param {any} app */
function level(app) {
  const baked = bakeScene({ grid: GRID, layers: B.stack.layers, stages: [ground, ...ART.stages], view: [W, H], size: B.size, seed: B.seed });
  const sim = createSim(app);
  lifeStats = () => sim.life.stats;
  return {
    camera: sim.cam,
    enter() {
      app.renderer.setEnvironment(ENV);
      app.renderer.preloadPalette('plan');
      app.setLayers(baked);                                    // the whole result: per-stage bake times in node-run.mjs
    },
    update(/** @type {number} */ dt) { sim.step(dt, app.input); },
    time(/** @type {number} */ t) {                             // a still or a clip: the state at scene time t, replayed
      sim.reset();
      for (let i = 0, n = Math.round(t / STEP); i < n; i++) sim.step(STEP, IDLE);
    },
    render(/** @type {any} */ r) {
      sim.life.draw(r.batch, 0, r.camera);                     // kits behind the hero
      HERO.draw(r);
      sim.life.draw(r.batch, 1);                               // kits in front
      sim.life.drawFx(r.fx);
      sim.life.lights(r);                                      // the lamps (the nearest ten lit a frame)
      sim.life.areas(ENV);                                     // their spill on the planes behind
    },
    // __px.state() merges inspect(): what node-run.mjs --trace prints and what a test asserts
    inspect() {
      const A = sim.ctl.anim;
      return { x: Math.round(A.x), y: Math.round(A.y), vx: Math.round(A.vx), vy: Math.round(A.vy), grounded: !!A.grounded, state: A.state, pose: HERO.states.state,
        camX: Math.round(sim.cam.x), goal: sim.goal, inset: END, done: sim.done, stuck: sim.stuck, warnings: [...B.warnings, ...sim.life.warnings], lamps: B.lamps.length, regions: B.regions.length, life: { ...sim.life.stats } };
    },
    // role 'hero' turns the face test of the lit-frame check on; state: the checks over a clip are per state
    boxes() { const A = sim.ctl.anim; return [{ name: 'hero', role: 'hero', state: HERO.states.state, x: A.x - px(8), y: A.y - HERO_H - 2, w: px(16), h: HERO_H + 2 }]; },
  };
}

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({ canvas, width: W, height: H, seed: B.seed, scenes: { level }, initial: 'level',
  input: { preset: 'platformer' }, rendererOptions: { depth: B.stack.depth }, audio: { manifest: {}, storageKey: 'game.audio' } });
const page = /** @type {any} */ (globalThis).__px;
if (page) { page.life = () => lifeStats(); page.lights = () => LIGHTS; }   // the kits and the lights, for the checks
app.start();
canvas.focus();
