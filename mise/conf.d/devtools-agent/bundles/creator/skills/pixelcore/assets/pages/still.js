// @ts-check
// A still or a poster: plan.json (refkit.mjs plan) as its first lit frame. `new-project --kind still` copies this
// file as main.js. Without being asked the frame has: the sky in bands on its own layer, every lamp of the plan as a
// point light (soft on a lit pane), and a palette that holds what the key, each lamp and the two together make of each material
// (B.colors), so a lamp's pool steps through its own surface's tones and does not snap to another hue.
//
//   node $S/scripts/shot.mjs index.html --out shots/first.png --view final,prelut,albedo,normal,light,occluder --scale 2
//
// Judge the MASSES and their value order on `prelut` (the frame before the palette snap) and the key on `light`;
// those views of this frame are the test strip. `?forms=1` paints every shape through the surface primitives
// (patterns and forms): the second look, never the first. From here the plan stays the map and this file becomes
// the scene: replace B.stages entry by entry with bake stages of your own, the largest region first, and add each
// new ramp to the palette beside B.colors with its lit ramps (mixRamps).
import plan from './plan.json' with { type: 'json' };
import { createApp, setFrame, withUrlEnv, bakeScene, blockoutScene, buildPalette, registerPalette, hexToLinear,
  planShapeBox, shapeOf, formOf, materialOf, paintSurface } from './engine/pixelcore.js';

const [W, H] = plan.size;
setFrame(W, H);                                              // every default length follows the plan's frame
const FORMS = new URLSearchParams(globalThis.location?.search ?? '').get('forms') === '1';
const B = blockoutScene(plan, { view: [W, H], paint: FORMS ? { shapeOf, formOf, materialOf, paintSurface } : null });
registerPalette('plan', buildPalette({ colors: B.colors }));

// The plan's key, fill and sky, one haze step per plane. A lamp stays a lamp, not a disc: no bloom halo, and its
// body (a plan shape with role 'light') glows at emissive 90–130. lights.dither over .02 speckles a pool.
const ENV = withUrlEnv(B.stack.apply({ ...B.env, palette: 'plan', bloom: { halo: 0 }, lights: { dither: 0.02 } }));
/** The plan's lamps as point lights (a light takes LINEAR rgb), made once. One set on a pane or an opening that lies
 *  on a wall (another shape of its plane) is SOFT at .3: its pool is the wall's own glow, and a plain point light
 *  draws that pool as hard rings (ref.mjs light 7). A lamp that should differ: edit its row here. */
const LIGHTS = B.lamps.map((l, i) => {
  const [w, h] = B.layerBox[l.layer], on = [0, 0];
  for (const s of /** @type {any[]} */ (plan.shapes)) {
    const b = B.layerOf[s.plane] === l.layer && !s.figure && planShapeBox(s.shape), u = b && l.x / w - b[0], v = b && l.y / h - b[1];
    if (b && u >= 0 && u <= b[2] && v >= 0 && v <= b[3]) on[/light|opening/.test(s.role) ? 0 : 1]++;
  }
  return { name: `lamp${i + 1}`, ...l, color: hexToLinear(l.color), kind: 'point', ...(on[0] && on[1] ? { soft: true, intensity: 0.3 } : {}) };
});

/** @param {any} app */
const scene = (app) => ({
  camera: { x: B.first[0], y: B.first[1] },                  // locked on the plan's first view
  enter() {
    const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view: [W, H], size: B.size, seed: B.seed });
    app.renderer.setEnvironment(ENV);
    app.renderer.preloadPalette('plan');
    app.setLayers(baked);                                    // the whole result: per-stage bake times in node-run.mjs
  },
  /** @param {any} r */
  render(r) { for (const l of LIGHTS) r.addLight(l); },
  // what the scripts read: __px.state() merges inspect(); boxes() names what round.mjs and shot.mjs --box crop
  inspect: () => ({ warnings: B.warnings, lamps: LIGHTS.length, motion: B.motion.length, regions: B.regions.length }),
  boxes: () => B.figures.map((f) => ({ name: f.id, x: f.box[0], y: f.box[1], w: f.box[2], h: f.box[3] })),
});

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H,
  seed: B.seed, rendererOptions: { depth: B.stack.depth }, scenes: { main: scene }, initial: 'main' });
const px = /** @type {any} */ (globalThis).__px;
if (px) px.lights = () => LIGHTS;                             // the lights of the frame, for the checks
app.start();
