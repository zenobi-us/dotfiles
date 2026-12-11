// @ts-check
// A UI screen: the still page (plan.json lit: the sky in bands, the lit ramps in the palette, the plan's lamps) as
// the backdrop, plus a `drawUi` block. `new-project --kind ui` copies this file as main.js. The UI layer is drawn
// after the palette snap in exact colours and is never lit; a panel the light must reach is world geometry
// (stampPanel in a bake stage). Every interactive element shows its four states: idle, hover (also keyboard
// focus), press, disabled. One state per still, or all of them in one run:
//
//   node $S/scripts/shot.mjs index.html --hud --input ui/demo.json --out shots/ui.png --at idle=10 --at hover=40 --at press=52 --scale 2
//
// A new backdrop is a still of its own: build it as the still page says (`ref.mjs --route still`), then lay the UI
// over it. REPLACE the theme tones (4 to 8 from your palette, ONE accent), the labels and the layout below.
import plan from './plan.json' with { type: 'json' };
import { createApp, setFrame, withUrlEnv, bakeScene, blockoutScene, planShapeBox, buildPalette, registerPalette, hexToLinear,
  createUiTheme, createUiHits, panel, uiText, drawButton, drawPointer } from './engine/pixelcore.js';

const [W, H] = plan.size;
setFrame(W, H);                                              // every default length follows the plan's frame
const B = blockoutScene(plan, { view: [W, H] });
registerPalette('plan', buildPalette({ colors: B.colors }));
// no bloom halo and lamp bodies at emissive 90–130 keep a lamp a lamp; lights.dither over .02 speckles a pool
const ENV = withUrlEnv(B.stack.apply({ ...B.env, palette: 'plan', bloom: { halo: 0 }, lights: { dither: 0.02 } }));
/** the plan's lamps as point lights (a light takes LINEAR rgb), made once; soft at .3 on a pane or an opening on a wall, as in the still page */
const LIGHTS = B.lamps.map((l, i) => {
  const [w, h] = B.layerBox[l.layer], on = [0, 0];
  for (const s of /** @type {any[]} */ (plan.shapes)) {
    const b = B.layerOf[s.plane] === l.layer && !s.figure && planShapeBox(s.shape), u = b && l.x / w - b[0], v = b && l.y / h - b[1];
    if (b && u >= 0 && u <= b[2] && v >= 0 && v <= b[3]) on[/light|opening/.test(s.role) ? 0 : 1]++;
  }
  return { name: `lamp${i + 1}`, ...l, color: hexToLinear(l.color), kind: 'point', ...(on[0] && on[1] ? { soft: true, intensity: 0.3 } : {}) };
});

// ---- the UI: whole px on the frame's own grid (one margin all round; a third of the frame at most, so the lit
// scene keeps the rest). Text does not scale with the frame: a row is as tall as the font needs.
const theme = createUiTheme(), hits = createUiHits({ theme });
const M = Math.max(6, Math.round(Math.min(W, H) * 0.045)), ROW = 15, BW = Math.max(72, Math.round(W * 0.22));
const BUTTONS = [['start', 'START'], ['options', 'OPTIONS'], ['locked', 'LOCKED']];
BUTTONS.forEach(([id], i) => hits.add(id, M + 6, M + 24 + i * (ROW + 4), BW, ROW));   // view px, added once
hits.setDisabled('locked', true);
let picked = '';

/** @param {any} app */
const scene = (app) => ({
  camera: { x: B.first[0], y: B.first[1] },                  // locked on the plan's first view
  update() { const id = hits.update(app.input); if (id) picked = id; },   // the id clicked this tick, or confirm on the focus
  /** @param {any} ui */
  drawUi(ui) {
    panel(ui, M, M, BW + 12, 30 + BUTTONS.length * (ROW + 4), theme.panels.window);
    uiText(ui, 'TITLE', M + 6, M + 7, theme);
    for (const [id, label] of BUTTONS) { const r = hits.rect(id); drawButton(ui, r.x, r.y, r.w, r.h, label, hits.state(id), theme); }
    drawPointer(ui, app.input.pointer, theme);               // a headless capture has no cursor of its own
  },
  enter() {
    const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view: [W, H], size: B.size, seed: B.seed });
    app.renderer.setEnvironment(ENV);
    app.renderer.preloadPalette('plan');
    app.setLayers(baked);                                    // the whole result: per-stage bake times in node-run.mjs
  },
  /** @param {any} r */
  render(r) { for (const l of LIGHTS) r.addLight(l); },
  // what the scripts read: __px.state() merges inspect(); boxes() names what round.mjs and shot.mjs --box crop
  inspect: () => ({ warnings: B.warnings, lamps: LIGHTS.length, regions: B.regions.length, picked, hover: hits.hover, focus: hits.focus }),
  // every button as a box named by its id, in world px: round.mjs and shot.mjs --box crop each state
  boxes: () => BUTTONS.map(([id]) => { const r = hits.rect(id); return { name: id, state: hits.state(id), x: r.x + B.first[0], y: r.y + B.first[1], w: r.w, h: r.h }; }),
});

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H,
  seed: B.seed, rendererOptions: { depth: B.stack.depth }, scenes: { main: scene }, initial: 'main', input: { preset: 'menu' } });
const px = /** @type {any} */ (globalThis).__px;
if (px) px.lights = () => LIGHTS;                             // the lights of the frame, for the checks
app.start();
