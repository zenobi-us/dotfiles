// @ts-check
// world/blockout — a PLAN becomes a first render. A plan is plain JSON that says what a picture is made of, from any
// source (a reference read by scripts/refkit.mjs plan, or a text brief filled in by hand): depth PLANES, the big
// SHAPES on each plane as simple geometry with a FORM and a MATERIAL, the LIGHT (key, fill, haze, local sources,
// mirrors) and where things MOVE. Nothing in a plan is px of one frame: places and boxes are fractions of the scene
// box, lengths (cell, period, amp, radius) are fractions of the frame's SHORTER side, so one plan builds at any size.
//
//   const problems = validatePlan(plan);                        // what is missing, invalid or contradictory
//   const B = blockoutScene(plan, { view: [W, H] });            // or { view, paint: { shapeOf, formOf, materialOf, paintSurface } }
//   registerPalette('plan', buildPalette({ colors: B.colors }));   // the plan's colours, the sky's tones, the lit tones
//   const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view: [W, H], size: B.size, seed: B.seed });
//   const env = B.stack.apply({ ...B.env, palette: 'plan' });   // fog per plane + the key, fill and sky of the plan
//   for (const l of B.lamps) r.addLight({ x: l.x, y: l.y, radius: l.radius, color: hexToLinear(l.color), kind: 'point' });   // a light takes LINEAR rgb
//   const grid = planGrid(plan, [W, H]);                        // a game: collision from the same plan (bakeScene({ grid, … }))
//
// The blockout is the composition at the right size with flat masses in the right tones, simple forms (a normal per
// form kind) and the lights placed: a START the builder refines shape by shape with the surface primitives, and
// compares region by region (refkit regions). It is not final art, and it never reads the reference's px.
//
// What the first frame gets without being asked:
//   the sky     a box on the 'sky' plane is painted in PLAN_SKY_TONES tones of its ramp, darkest at its top, with
//               seams that undulate along the layer's own px (tones: 'seen' keeps the flat fill a picture gave)
//   B.colors    the palette of the first frame: the plan's colours, the sky's tones and, for every lit material, what
//               the light makes of it: its tones under the fill, under the key at every level and, inside a lamp's
//               radius, under the lamp at every level WITH the key at every level (the key held while the lamp falls
//               off is in it). Tones are added until none lies farther than PLAN_SNAP (Oklab) from an entry, or the
//               palette is full bar `spare`; then B.warnings names a lit tone left past PLAN_SNAP_FAR. Without them
//               the palette snap turns a lamp's pool into rings of another hue
//   B.figures   the shapes marked figure: true (a person, an animal), in px: where a figure from the figure kit
//               goes. They are baked as flat stand-ins; { figures: false } leaves them out once the real ones draw
//
// Plan (version 1; every field of a shape is optional except id, plane, shape):
//   tones 'local' | 'seen'  local (default): a material's own colour, the haze and light come on top · seen: read from a
//                          picture, both are already in the tones, so the stack loads with no depth fog
//   size [w, h]            the frame the plan was written for · scene [w, h] the scene box in px of that frame (≥ size)
//   start [x, y]           a scene larger than the frame: the point the FIRST VIEW is centred on, as fractions of the
//                          scene (a game: where the hero stands). Default: the scene's left end, at its foot
//   palette { colors, ramps: { name: [0xRRGGBB dark → light] } }          at most 256 colours in all
//   planes [{ name, depth, parallax?, haze?, value: [lo, hi] }]            depth 0 = the play plane, 0 … 1 behind it
//                          (1 farthest; a plane named 'sky' is the open backdrop), < 0 in front. value = L ×100 it spans.
//   shapes [{ id, plane, shape, form?, material?, role?, tone?, group?, figure? }]
//     shape    { box: [x, y, w, h], kind?: 'rect' | 'ellipse' } | { outline: [[x, y], …] } | { mask, index }, + edge?
//     form     { kind: 'flat' | 'plane' | 'round' | 'relief', pitch?, yaw?, horizon?, of?, bands?, ridged?, facet? }   (degrees)
//     material { ramp: name | [colours], body?, pattern?: { kind, cell }, wear?, emis?, cast?, light?: { receive, gloss, transl, reflect, unlit } }
//              cast 'none' (light lands on it) | 'form' (keeps its own light, throws a short shadow: the default a brief gives a
//              mass on the play plane) | 'slab' (lit top, its face in its own umbra: ground or a ledge seen in section)
//     role     'mass' | 'opening' | 'accent' | 'light' · group: shapes that are instances of one kind of object
//     figure   true: the box of a person or an animal (its height is the figure's height); never a caster
//   light  { key: { azimuth, elevation, behind?, color, intensity }, fill: { near, far }, haze: { color, from, to },
//            lamps: [{ x, y, plane, color, radius }], mirrors: [{ axis: 'x' | 'y', line, plane }] }
//            azimuth: the screen angle the key COMES FROM (0 = from the right, 90 = from above, 180 = from the left);
//            elevation: 0 = it grazes the picture plane (long shadows, lit flanks) … 90 = straight at the fronts.
//            fill.near / fill.far are TONES 0..1: how light the shade LOOKS near and far (sRGB), not env.ambient.
//            ambient = linear(fill), tinted toward the haze colour (its strongest channel keeps the whole value, a
//            channel the haze lacks keeps half): fill 0.2 → ambient 0.03, 0.4 → 0.13, 0.5 → 0.21. An env.ambient.near
//            of .10–.20 is a fill.near of 0.35–0.48; under fill 0.25 (ambient 0.05) the shade is close to black.
//   motion [{ shape, op: 'move' | 'turn' | 'warp' | 'flow' | 'cycle' | 'flicker', field?, amp?, period? }]
//            one row per shape and op: two rows that move one shape the same way are a contradiction
//   regions [{ name, box, shape?, L?, expect? }]                            what the region checks compare. L: the tone
//            (Oklab L x 100) or the [low, high] band the region is meant to hold, when the plan's light cannot say;
//            expect: 'shade' = it is meant to lie in cast shadow (the own-shadow look item leaves it out)
//
// No import from paint/ or live/: the painters are handed in (`paint`). The key is the engine's one key convention
// (gfx/lightenv.js keyLight: the same two angles give the same env fields here and in a scene written by hand).

import { layerStack, STACK_MAX_PLANES } from './stack.js';
import { parseGrid, TILE, TILE_SIZE } from './grid.js';
import { scaleOf } from '../core/scale.js';
import { hexToOklab, oklabToHex } from '../core/math.js';
import { keyLight } from '../gfx/lightenv.js';
import { gradeColor } from '../gfx/palette.js';
import { OCC_CAST } from '../gfx/pixelbuf.js';

export const PLAN_VERSION = 1;
/** most colours one palette holds (gfx/palette.js) */
export const PLAN_MAX_COLORS = 256;
export const PLAN_FORMS = Object.freeze(['flat', 'plane', 'round', 'relief']);
export const PLAN_ROUND = Object.freeze(['sphere', 'dome', 'cylinder', 'cylinderX', 'cone']);
/** the pattern kinds of paint/form-material.js patternOf (the flat blockout ignores them; `paint` lays them) */
export const PLAN_PATTERNS = Object.freeze(['courses', 'boards', 'panels', 'tiles', 'scales', 'weave', 'clumps', 'streaks', 'cells', 'grain', 'marks', 'none']);
export const PLAN_OPS = Object.freeze(['move', 'turn', 'warp', 'flow', 'cycle', 'flicker']);
/** the field kinds of live/field.js createField (FIELD_KINDS there; no import from live/: keep the two lists equal) */
export const PLAN_FIELDS = Object.freeze(['wind', 'wave', 'ripple', 'noise', 'pulse', 'disturb']);
export const PLAN_ROLES = Object.freeze(['mass', 'opening', 'accent', 'light']);
export const PLAN_EDGES = Object.freeze(['wobble', 'chip', 'scallop', 'step']);
/** the tones a sky box is painted in, top to bottom (a sky is 6 to 8 tones, never one fill) */
export const PLAN_SKY_TONES = 7;
/** what a lamp's pool reaches: its colour × this (a point light of intensity 1: lights.k 3 × about .5) */
export const PLAN_LAMP_REACH = 1.5;
/** the farthest (Oklab) a lit tone of the first frame may lie from a palette entry while the palette has room */
export const PLAN_SNAP = 0.025;
/** past this (Oklab) a lit tone can snap to another hue: a full palette that leaves one farther says so */
export const PLAN_SNAP_FAR = 0.04;
/** levels of the key and of a lamp a lit material is sampled at, and the composite's cap on lit colour (env.litClamp) */
const LIT_LEVELS = 12, LIT_CLAMP = 0.7;
const CASTS = ['none', 'form', 'slab'], PROFILES = ['round', 'saw', 'step', 'vee'];

const isNum = (/** @type {any} */ v) => typeof v === 'number' && Number.isFinite(v);
const isPair = (/** @type {any} */ v) => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);
const isColor = (/** @type {any} */ v) => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
const in01 = (/** @type {any} */ v) => isNum(v) && v >= 0 && v <= 1;

/** Bounding box [x, y, w, h] of a shape description (scene fractions), or null. @param {any} d @returns {number[] | null} */
export function planShapeBox(d) {
  if (!d || typeof d !== 'object') return null;
  if (Array.isArray(d.box) && d.box.length === 4 && d.box.every(isNum)) return d.box.slice();
  if (Array.isArray(d.outline) && d.outline.length >= 3 && d.outline.every(isPair)) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of d.outline) { if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; }
    return [x0, y0, x1 - x0, y1 - y0];
  }
  return null;
}

/**
 * What a plan lacks or contradicts. Each line starts with `missing:`, `invalid:` or `contradiction:` and names the
 * field. An empty list means blockoutScene can load it.
 * @param {any} plan @returns {string[]}
 */
export function validatePlan(plan) {
  /** @type {string[]} */ const out = [];
  const miss = (/** @type {string} */ s) => out.push(`missing: ${s}`), bad = (/** @type {string} */ s) => out.push(`invalid: ${s}`), con = (/** @type {string} */ s) => out.push(`contradiction: ${s}`);
  if (!plan || typeof plan !== 'object') return ['invalid: the plan is not an object'];
  if (plan.version !== PLAN_VERSION) bad(`version is ${JSON.stringify(plan.version)}, this loader reads ${PLAN_VERSION}`);
  if (!isPair(plan.size) || plan.size[0] < 16 || plan.size[1] < 16) miss('size [w, h]: the frame in px (any size and aspect)');
  if (plan.tones != null && plan.tones !== 'seen' && plan.tones !== 'local') bad(`tones is "${plan.tones}": 'local' (a material's own colour; the haze and the light come on top) or 'seen' (read from a picture: both are already in them)`);
  if (plan.scene != null && !isPair(plan.scene)) bad('scene must be [w, h] px of the frame in `size`');
  else if (isPair(plan.scene) && isPair(plan.size) && (plan.scene[0] < plan.size[0] || plan.scene[1] < plan.size[1])) con(`scene ${plan.scene.join('x')} is smaller than the frame ${plan.size.join('x')}: a scene is one frame or more`);
  if (plan.start != null && !(isPair(plan.start) && in01(plan.start[0]) && in01(plan.start[1]))) bad('start is [x, y]: the point the first view is centred on, as fractions of the scene (0..1)');
  // palette
  const ramps = plan.palette && plan.palette.ramps && typeof plan.palette.ramps === 'object' ? plan.palette.ramps : null;
  if (!ramps || !Object.keys(ramps).length) miss('palette.ramps: at least one named ramp of colours, dark → light');
  const all = new Set();
  if (ramps) for (const k of Object.keys(ramps)) {
    const r = ramps[k];
    if (!Array.isArray(r) || !r.length || !r.every(isColor)) { bad(`palette.ramps.${k} must be a list of 0xRRGGBB numbers`); continue; }
    if (r.length < 2) miss(`palette.ramps.${k} has one colour: a form needs a shade and a light step (3 to 6 is usual)`);
    for (const c of r) all.add(c);
  }
  for (const c of (plan.palette && plan.palette.colors) || []) if (isColor(c)) all.add(c); else bad(`palette.colors holds ${JSON.stringify(c)}, not a 0xRRGGBB number`);
  if (all.size > PLAN_MAX_COLORS) bad(`the palette holds ${all.size} colours; the page accepts ${PLAN_MAX_COLORS}. Merge ramps or drop steps now: past the limit the page fails when it loads`);
  // planes
  const planes = Array.isArray(plan.planes) ? plan.planes : [];
  if (!planes.length) miss('planes: the depth planes, each { name, depth, value: [lo, hi] } (depth 0 = the play plane)');
  const names = new Set();
  let play = 0, behind = 0, front = 0;
  for (const p of planes) {
    if (!p || typeof p.name !== 'string' || !p.name) { bad('a plane has no name'); continue; }
    if (names.has(p.name)) bad(`two planes are named "${p.name}"`);
    names.add(p.name);
    if (!isNum(p.depth)) { miss(`planes.${p.name}.depth (0 play, 0 … 1 behind, < 0 in front)`); continue; }
    if (p.depth > 1) bad(`planes.${p.name}.depth ${p.depth} is past 1 (the farthest)`);
    if (p.name !== 'sky') { if (p.depth === 0) play++; else if (p.depth > 0) behind++; else front++; }
    if (p.value != null && !(isPair(p.value) && p.value[0] <= p.value[1])) bad(`planes.${p.name}.value must be [lo, hi] in L 0..100`);
    if (p.haze != null && !in01(p.haze)) bad(`planes.${p.name}.haze is a share 0..1`);
    if (p.parallax != null && !(isNum(p.parallax) && p.parallax > 0)) bad(`planes.${p.name}.parallax must be > 0`);
  }
  if (planes.length && play !== 1) (play ? con : miss)(play ? `${play} planes have depth 0: exactly one plane is the play plane` : 'a play plane: one plane with depth 0');
  if (behind > STACK_MAX_PLANES) bad(`${behind} planes behind the play plane; a stack holds ${STACK_MAX_PLANES}`);
  if (front > 2) bad(`${front} planes in front of the play plane; a stack holds 2`);
  // farther planes lose contrast under haze: a far plane with a wider value range than a nearer one contradicts the haze
  const bg = planes.filter((/** @type {any} */ p) => isNum(p.depth) && p.depth > 0 && p.name !== 'sky' && isPair(p.value)).sort((/** @type {any} */ a, /** @type {any} */ b) => a.depth - b.depth);
  const hazeTo = plan.light && plan.light.haze && isNum(plan.light.haze.to) ? plan.light.haze.to : 0;
  for (let i = 1; i < bg.length; i++) {
    const a = bg[i - 1], b = bg[i];
    if (plan.tones !== 'seen' && hazeTo >= 0.3 && b.value[1] - b.value[0] > (a.value[1] - a.value[0]) * 1.5 + 6) con(`plane "${b.name}" is farther than "${a.name}" but spans more value (${b.value.join('–')} against ${a.value.join('–')}) under a haze of ${hazeTo}: either it is nearer, or the haze is thinner`);
  }
  // shapes
  const shapes = Array.isArray(plan.shapes) ? plan.shapes : [];
  if (!shapes.length) miss('shapes: the big masses of each plane, each { id, plane, shape, form, material }');
  const ids = new Set(), reflectOn = new Set();
  let onPlay = 0;
  const playName = (planes.find((/** @type {any} */ p) => p && p.depth === 0 && p.name !== 'sky') || {}).name;
  for (const s of shapes) {
    const id = s && typeof s.id === 'string' && s.id ? s.id : null;
    if (!id) { bad('a shape has no id'); continue; }
    if (ids.has(id)) bad(`two shapes have the id "${id}"`);
    ids.add(id);
    if (!names.has(s.plane)) bad(`shapes.${id}.plane "${s.plane}" is not a plane`);
    if (s.plane === playName) onPlay++;
    const d = s.shape;
    if (!d || typeof d !== 'object') miss(`shapes.${id}.shape: { box: [x, y, w, h] } or { outline: [[x, y], …] } in fractions of the scene`);
    else if (d.mask != null) { if (typeof d.mask !== 'string' || !Number.isInteger(d.index)) bad(`shapes.${id}.shape: a mask shape is { mask: file, index: n }`); }
    else {
      const b = planShapeBox(d);
      if (!b) bad(`shapes.${id}.shape needs box [x, y, w, h] or an outline of 3 or more [x, y] points`);
      else {
        if (!(b[2] > 0 && b[3] > 0)) bad(`shapes.${id}.shape has no area`);
        if (b[0] > 1.5 || b[1] > 1.5 || b[0] + b[2] < -0.5 || b[1] + b[3] < -0.5 || b[2] > 4 || b[3] > 4) bad(`shapes.${id}.shape lies outside the scene: places are FRACTIONS of the scene box (0..1), not px`);
      }
      if (d.kind != null && d.kind !== 'rect' && d.kind !== 'ellipse') bad(`shapes.${id}.shape.kind "${d.kind}" (rect, ellipse)`);
      if (d.edge != null && (!PLAN_EDGES.includes(d.edge.kind) || !(d.edge.amp >= 0) || !(d.edge.cell > 0))) bad(`shapes.${id}.shape.edge needs kind (${PLAN_EDGES.join(', ')}), amp and cell as fractions of the shorter side`);
    }
    const f = s.form;
    if (f != null) {
      if (!PLAN_FORMS.includes(f.kind)) bad(`shapes.${id}.form.kind "${f.kind}" (${PLAN_FORMS.join(', ')})`);
      for (const k of ['pitch', 'yaw']) if (f[k] != null && !(isNum(f[k]) && Math.abs(f[k]) < 90)) bad(`shapes.${id}.form.${k} is degrees in −90 … 90`);
      if (f.horizon != null && !isNum(f.horizon)) bad(`shapes.${id}.form.horizon is a y as a fraction of the scene`);
      if (f.kind === 'flat' && (f.pitch || f.yaw || f.horizon != null)) con(`shapes.${id}.form is flat but has a pitch, yaw or horizon: a turned surface is kind 'plane'`);
      if (f.kind === 'round' && f.of != null && !PLAN_ROUND.includes(f.of)) bad(`shapes.${id}.form.of "${f.of}" (${PLAN_ROUND.join(', ')})`);
      if (f.horizon != null && f.kind === 'plane' && isNum(f.horizon) && f.pitch != null) {
        const b = planShapeBox(d);
        if (b && ((f.pitch > 0 && f.horizon > b[1] + b[3] * 0.5) || (f.pitch < 0 && f.horizon < b[1] + b[3] * 0.5))) con(`shapes.${id}.form: a plane that faces ${f.pitch > 0 ? 'up' : 'down'} recedes ${f.pitch > 0 ? 'upward' : 'downward'}, but its horizon ${f.horizon} lies on the other side of the shape`);
      }
      if (f.ridged != null && (!['u', 'v'].includes(f.ridged.along) || !(f.ridged.period > 0) || (f.ridged.profile != null && !PROFILES.includes(f.ridged.profile)))) bad(`shapes.${id}.form.ridged needs along 'u' | 'v', a period (fraction of the shorter side) and a profile (${PROFILES.join(', ')})`);
      if (f.facet != null && !(f.facet.cell > 0)) bad(`shapes.${id}.form.facet.cell must be > 0`);
    }
    const m = s.material;
    if (m == null) { if (!isColor(s.tone)) miss(`shapes.${id}.material (a ramp and a body step) or a tone`); }
    else {
      const ramp = Array.isArray(m.ramp) ? m.ramp : ramps ? ramps[m.ramp] : null;
      if (!ramp) (m.ramp == null ? miss : bad)(m.ramp == null ? `shapes.${id}.material.ramp` : `shapes.${id}.material.ramp "${m.ramp}" is not in palette.ramps`);
      else if (m.body != null && !(Number.isInteger(m.body) && m.body >= 0 && m.body < ramp.length)) bad(`shapes.${id}.material.body ${m.body} is not a step of its ramp (0 … ${ramp.length - 1})`);
      if (m.pattern != null) {
        if (!PLAN_PATTERNS.includes(m.pattern.kind)) bad(`shapes.${id}.material.pattern.kind "${m.pattern.kind}" (${PLAN_PATTERNS.join(', ')})`);
        else if (m.pattern.kind !== 'none' && !(m.pattern.cell > 0 && m.pattern.cell < 1)) bad(`shapes.${id}.material.pattern.cell is a fraction of the frame's shorter side (0 … 1), not px`);
      }
      if (m.wear != null && !in01(m.wear)) bad(`shapes.${id}.material.wear is 0..1`);
      if (m.emis != null && !(isNum(m.emis) && m.emis >= 0 && m.emis <= 255)) bad(`shapes.${id}.material.emis is 0..255`);
      if (m.cast != null && !CASTS.includes(m.cast)) bad(`shapes.${id}.material.cast "${m.cast}" (${CASTS.join(', ')})`);
      const lp = m.light;
      if (lp != null) {
        for (const k of ['receive', 'gloss', 'transl', 'reflect']) if (lp[k] != null && !in01(lp[k])) bad(`shapes.${id}.material.light.${k} is 0..1`);
        if (lp.unlit && (lp.gloss > 0 || lp.reflect > 0 || lp.transl > 0)) con(`shapes.${id}.material.light is unlit and also glossy, reflective or translucent: an unlit surface shows its own tone and takes no light`);
        if (lp.reflect > 0) reflectOn.add(s.plane);
      }
    }
    if (s.role != null && !PLAN_ROLES.includes(s.role)) bad(`shapes.${id}.role "${s.role}" (${PLAN_ROLES.join(', ')})`);
    if (s.figure != null && typeof s.figure !== 'boolean') bad(`shapes.${id}.figure is true or false (true: the box of a person or an animal)`);
    if (s.figure === true && m && (m.cast === 'slab' || m.cast === 'form')) con(`shapes.${id} is a figure and its material casts (cast '${m.cast}'): a figure is drawn by the figure kit and throws its own contact shadow; the loader paints its stand-in with cast 'none'`);
    if (s.role === 'light' && m && !(m.emis > 0)) con(`shapes.${id} has the role light but its material emits nothing (material.emis)`);
    if ((s.role === 'light' || s.role === 'opening') && m && (m.cast === 'slab' || m.cast === 'form')) con(`shapes.${id} is ${s.role === 'light' ? 'a light source' : 'an opening'} and its material casts (cast '${m.cast}'): a light source and a hole in a mass do not block light; the loader paints them with cast 'none'`);
  }
  if (shapes.length && playName && !onPlay) miss(`a shape on the play plane "${playName}": the plane the eye and any actor stand on has nothing`);
  // light
  const L = plan.light;
  if (!L || typeof L !== 'object') miss('light: { key, fill, haze, lamps, mirrors }');
  else {
    const k = L.key;
    if (!k) miss('light.key: { azimuth, elevation, color, intensity } (azimuth: the screen angle the light comes from, 90 = from above)');
    else {
      if (!isNum(k.azimuth)) miss('light.key.azimuth');
      if (!(isNum(k.elevation) && k.elevation >= 0 && k.elevation <= 90)) miss('light.key.elevation (0 grazing … 90 straight at the fronts)');
      if (k.color != null && !isColor(k.color)) bad('light.key.color is 0xRRGGBB');
      if (k.intensity != null && !(isNum(k.intensity) && k.intensity >= 0)) bad('light.key.intensity is ≥ 0');
      if (k.behind && k.elevation > 60) con(`light.key is behind the scene and also at elevation ${k.elevation} (straight at the fronts): a light behind leaves the fronts in half light, elevation under 45`);
    }
    if (L.fill != null && !(in01(L.fill.near) && in01(L.fill.far))) bad('light.fill is { near, far }, each 0..1');
    if (L.haze != null) {
      if (!isColor(L.haze.color)) bad('light.haze.color is 0xRRGGBB');
      if (!(in01(L.haze.from) && in01(L.haze.to))) bad('light.haze.from and .to are shares 0..1');
      else if (L.haze.from > L.haze.to) con(`light.haze.from ${L.haze.from} is more than .to ${L.haze.to}: haze grows with depth`);
    }
    for (const [i, l] of (L.lamps || []).entries()) {
      if (!isNum(l.x) || !isNum(l.y)) bad(`light.lamps[${i}] needs x, y as fractions of the scene`);
      if (!names.has(l.plane)) bad(`light.lamps[${i}].plane "${l.plane}" is not a plane`);
      if (!(l.radius > 0 && l.radius < 4)) bad(`light.lamps[${i}].radius is a fraction of the frame's shorter side`);
      if (!isColor(l.color)) bad(`light.lamps[${i}].color is 0xRRGGBB`);
    }
    const mirrored = new Set();
    for (const [i, mr] of (L.mirrors || []).entries()) {
      if (mr.axis !== 'x' && mr.axis !== 'y') bad(`light.mirrors[${i}].axis is 'y' (a level line at y) or 'x' (an upright line at x)`);
      if (!isNum(mr.line)) bad(`light.mirrors[${i}].line is a fraction of the scene`);
      if (!names.has(mr.plane)) bad(`light.mirrors[${i}].plane "${mr.plane}" is not a plane`);
      mirrored.add(mr.plane);
      if (!reflectOn.has(mr.plane)) con(`light.mirrors[${i}] is on plane "${mr.plane}", where no shape has material.light.reflect > 0: nothing would show the mirror`);
    }
    for (const p of reflectOn) if (!mirrored.has(p)) con(`a shape on plane "${p}" reflects (material.light.reflect) but light.mirrors has no line on that plane: say where it mirrors`);
  }
  // motion, regions
  /** @type {Map<string, number>} the first row of each shape and op */ const moved = new Map();
  for (const [i, mo] of (plan.motion || []).entries()) {
    const twin = moved.get(`${mo.shape}\n${mo.op}`);
    if (twin !== undefined) con(`motion[${twin}] and motion[${i}] both move shape "${mo.shape}" (${mo.op}, ${mo.op}): keep one row per shape and op, with its amp and period`);
    else moved.set(`${mo.shape}\n${mo.op}`, i);
    if (!ids.has(mo.shape)) bad(`motion[${i}].shape "${mo.shape}" is not a shape`);
    if (!PLAN_OPS.includes(mo.op)) bad(`motion[${i}].op "${mo.op}" (${PLAN_OPS.join(', ')})`);
    if (mo.field != null && !PLAN_FIELDS.includes(mo.field)) bad(`motion[${i}].field "${mo.field}" (${PLAN_FIELDS.join(', ')})`);
    if ((mo.op === 'warp' || mo.op === 'flow') && mo.field == null) miss(`motion[${i}].field: a ${mo.op} follows a field (${PLAN_FIELDS.join(', ')})`);
    if (mo.period != null && !(mo.period > 0)) bad(`motion[${i}].period is seconds > 0`);
  }
  const rn = new Set();
  for (const [i, r] of (plan.regions || []).entries()) {
    if (!r || typeof r.name !== 'string' || !(Array.isArray(r.box) && r.box.length === 4 && r.box.every(isNum) && r.box[2] > 0 && r.box[3] > 0)) { bad(`regions[${i}] needs a name and box [x, y, w, h]`); continue; }
    if (rn.has(r.name)) bad(`two regions are named "${r.name}"`);
    rn.add(r.name);
    if (r.shape != null && !ids.has(r.shape)) bad(`regions.${r.name}.shape "${r.shape}" is not a shape`);
    if (r.expect != null && r.expect !== 'shade') bad(`regions.${r.name}.expect is 'shade' (the region is meant to lie in cast shadow) or left out`);
    if (r.L != null && !(isNum(r.L) || (Array.isArray(r.L) && r.L.length === 2 && r.L.every(isNum)))) bad(`regions.${r.name}.L is a tone 0..100 or a band [low, high]`);
  }
  if (shapes.length && !(plan.regions || []).length) miss('regions: name the 3 to 8 largest masses so the region checks have something to compare');
  return out;
}

/** The plan's planes sorted and split. @param {any} plan */
function splitPlanes(plan) {
  const all = (plan.planes || []).filter((/** @type {any} */ p) => p && typeof p.name === 'string' && isNum(p.depth));
  const sky = all.find((/** @type {any} */ p) => p.name === 'sky') || null, rest = all.filter((/** @type {any} */ p) => p !== sky);
  const play = rest.find((/** @type {any} */ p) => p.depth === 0) || null;
  const back = rest.filter((/** @type {any} */ p) => p.depth > 0).sort((/** @type {any} */ a, /** @type {any} */ b) => a.depth - b.depth).slice(0, STACK_MAX_PLANES);
  const front = rest.filter((/** @type {any} */ p) => p.depth < 0).sort((/** @type {any} */ a, /** @type {any} */ b) => b.depth - a.depth).slice(0, 2);
  return { sky, play, back, front };
}

/**
 * Options for layerStack from a plan: its planes behind the play plane (spread evenly in the plan's order, so any
 * depths load), up to two in front, a sky, and the haze. The play layer is named 'surface'.
 * @param {any} plan @returns {{ planes: { name: string, depth: number, parallax?: number }[], near: { name: string, z: number, parallax: number }[],
 *   sky: boolean, haze: Record<string, any>, quiet: boolean, fog?: false }}
 */
export function planStack(plan) {
  const { sky, back, front } = splitPlanes(plan);
  const list = back.length ? back : [{ name: 'bg1', depth: 0.5 }];
  const n = list.length;
  const planes = list.map((/** @type {any} */ p, /** @type {number} */ i) => {
    /** @type {{ name: string, depth: number, parallax?: number }} */
    const o = { name: p.name, depth: n === 1 ? 0.55 : 0.12 + (0.88 * i) / (n - 1) };
    if (isNum(p.parallax) && p.parallax > 0 && p.parallax < 1) o.parallax = p.parallax;
    return o;
  });
  const near = front.map((/** @type {any} */ p, /** @type {number} */ i) => ({ name: p.name, z: i === 0 ? 0.14 : 0.06, parallax: isNum(p.parallax) && p.parallax > 1 ? p.parallax : i === 0 ? 1.1 : 1.25 }));
  const hz = (plan.light && plan.light.haze) || {};
  /** @type {Record<string, any>} */ const haze = {};
  if (isColor(hz.color)) haze.color = hz.color;
  if (in01(hz.to)) haze.to = Math.min(0.97, Math.max(0.01, hz.to));
  if (in01(hz.from)) haze.from = Math.min(haze.to ?? 0.7, Math.max(0.005, hz.from));
  // tones read from a picture already hold its haze: no depth fog on top (the haze is then what stack.tone() bakes)
  return { planes, near, sky: !!sky, haze, quiet: true, ...(plan.tones === 'seen' ? { fog: false } : {}) };
}

const lin1 = (/** @type {number} */ c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const linOf = (/** @type {number} */ hex) => [lin1((hex >> 16) & 255), lin1((hex >> 8) & 255), lin1(hex & 255)];

/** Body tone of a plan shape. @param {any} s @param {Record<string, number[]>} ramps @returns {number} 0xRRGGBB */
export function planTone(s, ramps) {
  const m = s.material || {}, ramp = Array.isArray(m.ramp) ? m.ramp : ramps[m.ramp];
  if (ramp && ramp.length) return ramp[Math.max(0, Math.min(ramp.length - 1, Number.isInteger(m.body) ? m.body : ramp.length >> 1))];
  return isColor(s.tone) ? s.tone : 0x808080;
}

/**
 * The normal a simple form gives a px at (u, v) of its box (0..1), for the flat blockout: enough for the key to model
 * a turned plane and a round body. Written into `out` [nx, ny].
 * @param {any} form @param {number} u @param {number} v @param {number[]} out
 */
export function blockoutNormal(form, u, v, out) {
  out[0] = 0; out[1] = 0;
  if (!form) return;
  if (form.kind === 'plane') {
    out[1] = -Math.sin(((form.pitch || 0) * Math.PI) / 180) * 0.9;        // pitch > 0 faces up
    out[0] = -Math.sin(((form.yaw || 0) * Math.PI) / 180) * 0.9;          // yaw > 0 faces left
  } else if (form.kind === 'round') {
    const of = form.of || 'sphere', bands = form.bands > 1 ? form.bands : 5;
    const q = (/** @type {number} */ t) => (Math.min(bands - 1, Math.floor(t * bands)) + 0.5) / bands * 2 - 1;
    if (of !== 'cylinderX') out[0] = q(u) * 0.9;
    if (of === 'sphere' || of === 'cylinderX') out[1] = q(v) * 0.9;
    else if (of === 'dome') out[1] = -(1 - Math.min(1, Math.floor(v * bands) / bands)) * 0.9;
  }
}

/**
 * Load a plan: the layer stack, one bake stage per plane, the light as an env patch, and the lamps, mirrors, motion
 * and regions in px of this view. Throws when validatePlan finds a problem that stops the load (no size, no planes).
 * @param {any} plan
 * @param {{ view?: [number, number], seed?: number, figures?: boolean, spare?: number,
 *   paint?: { shapeOf: Function, formOf: Function, materialOf: Function, paintSurface: Function } | null }} [o]
 *   view: the frame to build at (default plan.size; any size: the plan is fractions) · paint: the surface primitives
 *   (paint/form-*.js); without them every shape is a flat fill in its body tone with the normal of its form kind ·
 *   figures: false leaves the figure: true shapes unpainted (the real figures draw there) · spare: the colours of the
 *   palette kept free for the page's own ramps (default 40): `colors` holds PLAN_MAX_COLORS − spare at most
 * @returns {{ stack: import('./stack.js').LayerStack, stages: import('./bake.js').StageDef[], size: [number, number], view: [number, number], seed: number,
 *   env: Record<string, any>, key: Record<string, any> | null, layerOf: Record<string, string>, layerBox: Record<string, [number, number]>,
 *   lamps: { x: number, y: number, layer: string, color: number, radius: number, emis?: number }[],
 *   mirrors: { axis: 'x' | 'y', line: number, layer: string }[],
 *   motion: { shape: string, layer: string, op: string, field: string | null, amp: number, period: number | null, box: number[] }[],
 *   regions: { name: string, shape: string | null, box: number[] }[],
 *   figures: { id: string, layer: string, box: number[] }[], colors: number[], start: [number, number], first: [number, number, number, number],
 *   warnings: string[] }}
 *   A place in a plan is a fraction of ITS PLANE'S own box, so x, y, line and the box of a motion row or a figure are
 *   px of that plane's layer (layerBox[layer]: the scene's size on the play plane, smaller behind it); regions are px
 *   of the scene; radius and amp are px of this view. colors: the palette of the first frame (the plan's colours, the
 *   sky's tones, the lit tones: see the header). start: the point the first view is centred on, first: that view as
 *   [x, y, w, h], both px of the scene
 */
export function blockoutScene(plan, o = {}) {
  if (!plan || !isPair(plan.size)) throw new Error('blockoutScene: the plan has no size (run validatePlan)');
  const view = /** @type {[number, number]} */ (o.view ?? [plan.size[0], plan.size[1]]), S = scaleOf(view);
  const sc = isPair(plan.scene) ? plan.scene : plan.size;
  // the scene keeps its size in FRAMES: 2.5 frames wide stays 2.5 frames wide at any view
  const W = Math.max(view[0], Math.round((sc[0] / plan.size[0]) * view[0])), H = Math.max(view[1], Math.round((sc[1] / plan.size[1]) * view[1]));
  const side = Math.min(view[0], view[1]), seed = o.seed ?? plan.seed ?? 1;
  const { sky, play, back, front } = splitPlanes(plan);
  if (!play) throw new Error('blockoutScene: the plan has no play plane (a plane with depth 0)');
  const stack = layerStack(planStack(plan));
  /** @type {Record<string, string>} */ const layerOf = { [play.name]: stack.layers.find((l) => l.finish)?.name ?? 'surface' };
  for (const p of back) layerOf[p.name] = p.name.toLowerCase();
  if (!back.length) layerOf.bg1 = 'bg1';
  for (const p of front) layerOf[p.name] = p.name.toLowerCase();
  if (sky) layerOf.sky = 'sky';
  const ramps = /** @type {Record<string, number[]>} */ ((plan.palette && plan.palette.ramps) || {});
  /** @type {string[]} */ const warnings = [...stack.warnings];
  const every = (plan.shapes || []).filter((/** @type {any} */ s) => s && layerOf[s.plane] && s.shape);
  const shapes = o.figures === false ? every.filter((/** @type {any} */ s) => s.figure !== true) : every;
  // a sky box in its own tones, top to bottom (a picture's tones are kept as they were read)
  /** @type {Map<string, number[]>} */ const skyOf = new Map();
  if (sky && plan.tones !== 'seen') for (const s of shapes) if (isSkyBox(s)) skyOf.set(s.id, skyTones(s, ramps));
  // the direction TOWARD the key in the picture (x right, y down), for forms that band toward it (formOf `light`)
  const ka = plan.light && plan.light.key && isNum(plan.light.key.azimuth) ? (plan.light.key.azimuth * Math.PI) / 180 : null;
  const toKey = ka === null ? undefined : [Math.cos(ka), -Math.sin(ka)];
  const N2 = [0, 0];
  /** @type {Record<string, number>} a plane's level of detail (StackPlane.detail; 1 on the play plane and in front) */ const detailOf = {};
  for (const p of back) detailOf[p.name] = stack.planes.find((q) => q.name === p.name.toLowerCase())?.detail ?? 1;

  /** flat fill of one shape, with the normal of its form kind */
  const flat = (/** @type {any} */ ctx, /** @type {any} */ pb, /** @type {string} */ layer, /** @type {any} */ s) => {
    const d = s.shape, b = planShapeBox(d);
    if (!b) return;
    // a place on a plane is a fraction of THAT PLANE'S own box (its layer buffer): one frame at parallax 1 or 0.3 alike
    const X = (/** @type {number} */ fx) => fx * pb.w, Y = (/** @type {number} */ fy) => fy * pb.h;
    const x0 = Math.round(X(b[0])), y0 = Math.round(Y(b[1])), x1 = Math.round(X(b[0] + b[2])), y1 = Math.round(Y(b[1] + b[3]));
    const tone = planTone(s, ramps), m = s.material || {}, f = s.form || null, bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
    pb.brush({ emis: m.emis ? Math.round(m.emis) : 0, nx: 0, ny: 0, mat: m.light || 0 });
    const modelled = f && (f.kind === 'plane' || f.kind === 'round');
    // what this shape writes = the px that hold its tone after the fill and did not before
    const before = modelled ? snapshot(pb, x0, y0, bw, bh) : null;
    if (Array.isArray(d.outline)) pb.poly(d.outline.map((/** @type {number[]} */ p) => [X(p[0]), Y(p[1])]), tone);
    else if (d.kind === 'ellipse') pb.ellipse((x0 + x1) / 2, (y0 + y1) / 2, bw / 2, bh / 2, tone);
    else pb.rect(x0, y0, bw, bh, tone);
    if (before) {
      for (let y = Math.max(0, y0); y < Math.min(pb.h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(pb.w, x1); x++) {
        const i = (y * pb.w + x) * 4, j = ((y - y0) * bw + (x - x0)) * 4;
        if (pb.aux[i] === 0 || ((pb.albedo[i] << 16) | (pb.albedo[i + 1] << 8) | pb.albedo[i + 2]) !== tone) continue;
        if (before[j + 3] !== 0 && ((before[j] << 16) | (before[j + 1] << 8) | before[j + 2]) === tone) continue;   // another shape's px of the same tone
        blockoutNormal(f, (x - x0 + 0.5) / bw, (y - y0 + 0.5) / bh, N2);
        pb.setNormal(x, y, N2[0], N2[1]);
      }
    }
  };

  /** @type {import('./bake.js').StageDef[]} */ const stages = [];
  const order = [...(sky ? [sky] : []), ...back.slice().reverse(), play, ...front];
  for (const pl of order) {
    const layer = layerOf[pl.name], mine = shapes.filter((/** @type {any} */ s) => s.plane === pl.name);
    if (!mine.length) continue;
    // large first, so a small shape lies over the mass it belongs to
    mine.sort((/** @type {any} */ a, /** @type {any} */ b) => { const A = planShapeBox(a.shape), B = planShapeBox(b.shape); return (B ? B[2] * B[3] : 0) - (A ? A[2] * A[3] : 0); });
    stages.push({ name: `plan:${pl.name}`, paint: (ctx) => {
      const pb = ctx.layers[layer];
      if (!pb) { ctx.warn(`blockout: no layer "${layer}" for plane "${pl.name}"`); return; }
      const def = ctx.defs[layer], solid = pl === play || front.includes(pl);
      const box = [0, 0, pb.w, pb.h];                       // the plane's own box: plan places are fractions of it
      for (const s of mine) {
        // a shape that IS a light source, and an opening (a hole in a mass), never block light, whatever their
        // material says: a lamp painted as an occluder would shut its own light in
        const m0 = s.material || {}, open = s.role === 'light' || s.role === 'opening' || m0.emis > 0 || s.figure === true;
        const m = open && m0.cast !== 'none' ? { ...m0, cast: 'none' } : m0;
        // cast as materialOf reads it: 'slab' = a solid that sits in its own umbra under its lit top (ground seen in
        // section), 'form' = a mass that keeps its own light and throws a short shadow, none = light lands on it
        pb.brush({ z: def.z, occ: !solid ? 0 : m.cast === 'slab' ? 255 : m.cast === 'form' ? OCC_CAST : 0, emis: 0, nx: 0, ny: 0 });
        const tones = skyOf.get(s.id);
        if (tones) { skyBands(pb, /** @type {number[]} */ (planShapeBox(s.shape)), tones, side, seed); continue; }
        if (o.paint) {
          try {
            const P = o.paint, po = { short: side, seed: seed + stages.length * 131 + mine.indexOf(s) };
            const shape = P.shapeOf(s.shape, box, po), form = P.formOf(s.form || { kind: 'flat' }, box, { ...po, shape, light: toKey });
            const mat = P.materialOf(m.ramp != null ? m : { ...m, ramp: [planTone(s, ramps)] }, ramps, { ...po, detail: detailOf[pl.name] });
            // painter's order within a plane (large first): a small shape lies over the mass it belongs to even where
            // that mass's form bulges a few depth bytes nearer (an opening or a lamp on a round body)
            P.paintSurface(pb, shape, form, mat, { z: def.z, ztest: false });
            continue;
          } catch (e) { ctx.warn(`blockout: shape "${s.id}" fell back to a flat fill (${/** @type {any} */ (e).message})`); }
        }
        flat(ctx, pb, layer, s);
      }
      pb.brush({ z: def.z, occ: 0, emis: 0, nx: 0, ny: 0, mat: 0 });
    } });
  }

  // ---- light: the key and the fill as an env patch of existing fields (stack.apply lays the fog per plane under it)
  const L = plan.light || {}, k = L.key || null;
  /** @type {Record<string, any>} */ const env = {};
  if (k && isNum(k.azimuth)) {
    // keyLight: the direction the light TRAVELS, how much of it a face-on px takes, how long its shadows run and,
    // behind the scene, the lit rim plane: one answer for these two angles everywhere in the engine
    const r4 = (/** @type {number} */ v) => Math.round(v * 1e4) / 1e4;
    const patch = keyLight({ azimuth: k.azimuth, elevation: isNum(k.elevation) ? k.elevation : 45, behind: !!k.behind,
      color: linOf(isColor(k.color) ? k.color : 0xffffff).map(r4), intensity: isNum(k.intensity) ? k.intensity : 1, unit: S });
    env.sun = patch.sun;
    if (patch.rim) env.rim = patch.rim;
  }
  if (L.fill && in01(L.fill.near) && in01(L.fill.far)) {
    const hz = isColor(L.haze && L.haze.color) ? linOf(L.haze.color) : [1, 1, 1], mx = Math.max(hz[0], hz[1], hz[2], 1e-3);
    const tint = (/** @type {number} */ v) => hz.map((c) => Math.round(lin1(v * 255) * (0.5 + 0.5 * (c / mx)) * 1e4) / 1e4);
    env.ambient = { near: tint(L.fill.near), far: tint(L.fill.far) };
  }
  const skyShapes = sky ? shapes.filter((/** @type {any} */ s) => s.plane === 'sky') : [];
  if (skyShapes.length) {
    // the open backdrop's own tones, top and bottom, for the env's unlit sky gradient
    const top = skyShapes.slice().sort((/** @type {any} */ a, /** @type {any} */ b) => (planShapeBox(a.shape) || [0, 0])[1] - (planShapeBox(b.shape) || [0, 0])[1]);
    const t0 = skyOf.get(top[0].id), t1 = skyOf.get(top[top.length - 1].id);
    env.sky = { top: linOf(t0 ? t0[0] : planTone(top[0], ramps)), bottom: linOf(t1 ? t1[t1.length - 1] : planTone(top[top.length - 1], ramps)) };
  }
  // a layer's own box: the view plus the scene's overhang times its parallax (world/bake.js layerSize)
  /** @type {Record<string, [number, number]>} */ const layerBox = {};
  for (const l of stack.layers) { const p = Array.isArray(l.parallax) ? l.parallax : [l.parallax, l.parallax]; layerBox[l.name] = [Math.round(view[0] + (W - view[0]) * p[0]), Math.round(view[1] + (H - view[1]) * p[1])]; }
  const lw = (/** @type {string} */ layer) => (layerBox[layer] || [W, H])[0], lh = (/** @type {string} */ layer) => (layerBox[layer] || [W, H])[1];
  // a lamp's BODY: the glowing shape of its plane that holds the lamp's place, else the nearest one inside its reach
  const bodyEmis = (/** @type {any} */ l, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ reach) => {
    let emis = 0, best = Infinity;
    const w = lw(layerOf[l.plane]), h = lh(layerOf[l.plane]);
    for (const sh of shapes) {
      const e = sh.material && sh.material.emis, b = sh.plane === l.plane && e > 0 ? planShapeBox(sh.shape) : null;
      if (!b) continue;
      const dx = Math.max(b[0] * w - x, 0, x - (b[0] + b[2]) * w), dy = Math.max(b[1] * h - y, 0, y - (b[1] + b[3]) * h), d = Math.hypot(dx, dy);
      if (d <= reach && d < best) { best = d; emis = Math.round(e); }
    }
    return emis;
  };
  const lamps = (L.lamps || []).filter((/** @type {any} */ l) => layerOf[l.plane] && isNum(l.x) && isNum(l.y)).map((/** @type {any} */ l) => {
    const x = Math.round(l.x * lw(layerOf[l.plane])), y = Math.round(l.y * lh(layerOf[l.plane])), radius = Math.max(2, Math.round((l.radius || 0.15) * side));
    const emis = bodyEmis(l, x, y, radius);
    return { x, y, layer: layerOf[l.plane], color: isColor(l.color) ? l.color : 0xffffff, radius, ...(emis ? { emis } : {}) };
  });
  const mirrors = (L.mirrors || []).filter((/** @type {any} */ m) => layerOf[m.plane] && isNum(m.line)).map((/** @type {any} */ m) => (
    { axis: /** @type {'x' | 'y'} */ (m.axis === 'x' ? 'x' : 'y'), line: Math.round(m.line * (m.axis === 'x' ? lw(layerOf[m.plane]) : lh(layerOf[m.plane]))), layer: layerOf[m.plane] }));
  const pxBox = (/** @type {number[]} */ b, /** @type {string} */ layer = '') => { const w = layer ? lw(layer) : W, h = layer ? lh(layer) : H; return [Math.round(b[0] * w), Math.round(b[1] * h), Math.max(1, Math.round(b[2] * w)), Math.max(1, Math.round(b[3] * h))]; };
  const byId = new Map(shapes.map((/** @type {any} */ s) => [s.id, s]));
  const motion = (plan.motion || []).filter((/** @type {any} */ m) => byId.has(m.shape)).map((/** @type {any} */ m) => {
    const s = byId.get(m.shape);
    return { shape: m.shape, layer: layerOf[s.plane], op: m.op, field: m.field ?? null, amp: Math.max(1, Math.round((m.amp ?? 0.006) * side)), period: m.period ?? null, box: pxBox(planShapeBox(s.shape) || [0, 0, 1, 1], layerOf[s.plane]) };
  });
  const regions = (plan.regions || []).filter((/** @type {any} */ r) => r && Array.isArray(r.box)).map((/** @type {any} */ r) => ({ name: r.name, shape: r.shape ?? null, box: pxBox(r.box) }));
  const figures = every.filter((/** @type {any} */ s) => s.figure === true && planShapeBox(s.shape)).map((/** @type {any} */ s) => ({ id: s.id, layer: layerOf[s.plane], box: pxBox(/** @type {number[]} */ (planShapeBox(s.shape)), layerOf[s.plane]) }));

  // ---- the colours of the first frame: the plan's own, the sky's tones, and what the light makes of each material.
  // Every lit shape gives a CLOUD of graded colours: the steps it paints under fill + key × a + lamp × b, with a and b
  // each from none to full, for each lamp colour that reaches it. The cloud is then COVERED: the colour farthest from
  // every entry joins the palette until none is farther than PLAN_SNAP or the palette is full bar `spare`.
  /** @type {Set<number>} */ const colors = new Set();
  for (const c of (plan.palette && plan.palette.colors) || []) if (isColor(c)) colors.add(c);
  for (const r of Object.values(ramps)) if (Array.isArray(r)) for (const c of r) if (isColor(c)) colors.add(c);
  for (const t of skyOf.values()) for (const c of t) colors.add(c);
  const room = PLAN_MAX_COLORS - Math.max(0, o.spare ?? 40), amb = env.ambient || { near: [0.1, 0.1, 0.1], far: [0.1, 0.1, 0.1] };
  const keyMax = env.sun ? env.sun.color.map((/** @type {number} */ c) => c * (env.sun.intensity ?? 1) * 1.75) : null;
  const fogOf = new Map(stack.planes.map((p) => [p.name, p]));
  /** @type {Map<number, number>} graded colour → its row in the cloud */ const rowOf = new Map();
  /** @type {number[]} */ const cHex = [], cW = [];
  /** @type {string[]} */ const cWho = [];
  /** @type {Set<string>} */ const done = new Set();
  const c3 = [0, 0, 0];
  /** one material under one light field @param {string} id @param {number[]} ramp @param {number[]} fill @param {number[] | null} lamp @param {any} fog @param {number} w */
  const cloud = (id, ramp, fill, lamp, fog, w) => {
    const sig = `${ramp}|${fill}|${lamp}|${fog ? fog.haze : 0}|${w}`;
    if (done.has(sig)) return;
    done.add(sig);
    const nk = keyMax ? LIT_LEVELS : 1, nl = lamp ? LIT_LEVELS : 1;
    for (const hex of ramp) {
      const a = linOf(hex);
      for (let i = 0; i < nk; i++) for (let j = 0; j < nl; j++) {
        // levels even in t³: about even steps of lightness
        const ka = nk > 1 ? (i / (nk - 1)) ** 3 : 0, la = nl > 1 ? (j / (nl - 1)) ** 3 : 0;
        let m = 0;
        for (let q = 0; q < 3; q++) { c3[q] = a[q] * (fill[q] + (keyMax ? keyMax[q] * ka : 0) + (lamp ? lamp[q] * la : 0)); if (c3[q] > m) m = c3[q]; }
        if (m > LIT_CLAMP) for (let q = 0; q < 3; q++) c3[q] *= LIT_CLAMP / m;
        if (fog) for (let q = 0; q < 3; q++) c3[q] += (fog.color[q] - c3[q]) * fog.haze;
        const g = gradeColor(c3), at = rowOf.get(g);
        if (at === undefined) { rowOf.set(g, cHex.length); cHex.push(g); cW.push(w); cWho.push(id); } else if (cW[at] < w) { cW[at] = w; cWho[at] = id; }
      }
    }
  };
  for (const s of shapes) {
    const m = s.material || {}, pl = s.plane, layer = layerOf[pl], bx = planShapeBox(s.shape);
    if (pl === 'sky' || !bx || (m.light && m.light.unlit) || m.emis > 0 || front.some((/** @type {any} */ p) => p.name === pl)) continue;
    const full = Array.isArray(m.ramp) ? m.ramp : ramps[m.ramp], body = full ? Math.max(0, Math.min(full.length - 1, Number.isInteger(m.body) ? m.body : full.length >> 1)) : 0;
    // the steps this shape really paints: its body and two each side
    const ramp = full && full.length ? full.slice(Math.max(0, body - 2), body + 3).filter(isColor) : [planTone(s, ramps)];
    if (!ramp.length) continue;
    const fogged = pl === play.name ? null : fogOf.get(layer), fog = fogged && plan.tones !== 'seen' && fogged.haze > 0 ? fogged : null;
    // the play plane counts whole; a plane behind it, and a shape under 1 % of its plane, may land a little farther off
    const w = (pl === play.name ? 1 : 0.7) * (bx[2] * bx[3] < 0.01 ? 0.8 : 1), fill = pl === play.name ? amb.near : amb.far;
    const [px0, py0, pw, ph] = pxBox(bx, layer);
    let lampLit = false;
    for (const l of lamps) {
      if (l.layer !== layer) continue;
      const dx = Math.max(px0 - l.x, 0, l.x - (px0 + pw)), dy = Math.max(py0 - l.y, 0, l.y - (py0 + ph));
      if (dx * dx + dy * dy >= l.radius * l.radius) continue;
      lampLit = true;
      cloud(s.id, ramp, fill, linOf(l.color).map((c) => c * PLAN_LAMP_REACH), fog, w);
    }
    if (!lampLit) cloud(s.id, ramp, fill, null, fog, w);
  }
  const N = cHex.length, cL = new Float64Array(N), cA = new Float64Array(N), cB = new Float64Array(N), cD = new Float64Array(N).fill(Infinity);
  for (let i = 0; i < N; i++) { const q = hexToOklab(cHex[i]); cL[i] = q[0]; cA[i] = q[1]; cB[i] = q[2]; }
  /** an entry joins: every cloud colour learns how near it is (squared Oklab distance) @param {number} hex */
  const entry = (hex) => {
    const q = hexToOklab(hex);
    for (let i = 0; i < N; i++) { const d = (cL[i] - q[0]) ** 2 + (cA[i] - q[1]) ** 2 + (cB[i] - q[2]) ** 2; if (d < cD[i]) cD[i] = d; }
  };
  for (const c of colors) entry(c);
  for (;;) {
    let far = -1, most = PLAN_SNAP * PLAN_SNAP;
    for (let i = 0; i < N; i++) { const d = cD[i] * cW[i] * cW[i]; if (d > most) { most = d; far = i; } }
    if (far < 0) break;
    if (colors.size >= room) {
      // full: say how far the worst lit tone is left from an entry, and whose it is
      let worst = 0, at = -1;
      for (let i = 0; i < N; i++) if (cD[i] > worst) { worst = cD[i]; at = i; }
      if (Math.sqrt(worst) > PLAN_SNAP_FAR) warnings.push(`blockout: the palette is full (${colors.size} of ${room} colours): a lit tone of shape "${cWho[at]}" is left ${Math.sqrt(worst).toFixed(3)} (Oklab) from its nearest entry, far enough to snap to another hue (${PLAN_SNAP_FAR} at most); merge ramps in the plan or lower \`spare\``);
      break;
    }
    colors.add(cHex[far]);
    entry(cHex[far]);
  }
  const { start, first } = planFirstView(plan, view);
  return { stack, stages, size: [W, H], view, seed, env, key: k, layerOf, layerBox, lamps, mirrors, motion, regions, figures, colors: [...colors], start, first, warnings };
}

/**
 * The first view of a plan: the frame centred on the plan's `start`, kept inside the scene (no start: the scene's left
 * end, at its foot). A scene of one frame has one view.
 * @param {any} plan @param {[number, number]} [view] the frame (default plan.size)
 * @returns {{ size: [number, number], start: [number, number], first: [number, number, number, number] }}
 *   px of the scene at this view: its size, the start point, the first view as [x, y, w, h]
 */
export function planFirstView(plan, view) {
  const v = view ?? plan.size, sc = isPair(plan.scene) ? plan.scene : plan.size;
  const W = Math.max(v[0], Math.round((sc[0] / plan.size[0]) * v[0])), H = Math.max(v[1], Math.round((sc[1] / plan.size[1]) * v[1]));
  const given = isPair(plan.start) && in01(plan.start[0]) && in01(plan.start[1]), st = given ? plan.start : [0, 1];
  const fx = Math.max(0, Math.min(W - v[0], Math.round(st[0] * W - v[0] / 2))), fy = Math.max(0, Math.min(H - v[1], Math.round(st[1] * H - v[1] / 2)));
  return { size: [W, H], start: given ? [Math.round(st[0] * W), Math.round(st[1] * H)] : [fx + (v[0] >> 1), fy + (v[1] >> 1)], first: [fx, fy, v[0], v[1]] };
}

/** Is this shape a plain box of open sky (painted in bands)? @param {any} s */
function isSkyBox(s) {
  const d = s.shape, m = s.material || {};
  return s.plane === 'sky' && d && Array.isArray(d.box) && d.kind !== 'ellipse' && !d.edge && !(m.emis > 0) && (!s.form || s.form.kind === 'flat') && (!m.pattern || m.pattern.kind === 'none');
}

/**
 * The tones a sky box is painted in, top → bottom: PLAN_SKY_TONES steps, even in Oklab, from just under its body tone
 * to just over it (the lighter end at the foot, where a horizon is).
 * @param {any} s a plan shape @param {Record<string, number[]>} ramps @returns {number[]}
 */
export function skyTones(s, ramps) {
  const m = s.material || {}, ramp = Array.isArray(m.ramp) ? m.ramp : ramps[m.ramp], tone = planTone(s, ramps);
  if (!ramp || ramp.length < 2) return [tone];
  const n = ramp.length, b = Math.max(0, Math.min(n - 1, Number.isInteger(m.body) ? m.body : n >> 1));
  const T = hexToOklab(tone), A = hexToOklab(ramp[Math.max(0, b - 1)]), Z = hexToOklab(ramp[Math.min(n - 1, b + 1)]);
  /** @type {number[]} */ const out = [];
  for (let i = 0; i < PLAN_SKY_TONES; i++) {
    const t = (i / (PLAN_SKY_TONES - 1)) * 2 - 1, E = t < 0 ? A : Z, u = Math.abs(t) * 0.6;
    const c = oklabToHex(T[0] + (E[0] - T[0]) * u, T[1] + (E[1] - T[1]) * u, T[2] + (E[2] - T[2]) * u);
    if (out[out.length - 1] !== c) out.push(c);
  }
  return out;
}

/**
 * Paint a sky box in bands: one tone per band, the seams undulating along x and stepping a px on alternate columns.
 * Every px is a function of the layer's own px (nothing here follows the screen).
 * @param {any} pb the sky layer @param {number[]} b the box, fractions of the layer @param {number[]} tones top → bottom
 * @param {number} side the frame's shorter side, px @param {number} seed
 */
function skyBands(pb, b, tones, side, seed) {
  const x0 = Math.max(0, Math.round(b[0] * pb.w)), x1 = Math.min(pb.w, Math.round((b[0] + b[2]) * pb.w));
  const y0 = Math.max(0, Math.round(b[1] * pb.h)), y1 = Math.min(pb.h, Math.round((b[1] + b[3]) * pb.h)), n = tones.length;
  if (n < 2 || y1 - y0 < n * 3) { pb.rect(x0, y0, x1 - x0, y1 - y0, tones[n >> 1]); return; }
  const band = (y1 - y0) / n, amp = Math.min(band * 0.3, side * 0.02), f = (2 * Math.PI) / (side * 1.3), ph = (seed % 97) * 0.37;
  for (let x = x0; x < x1; x++) {
    let top = y0;
    for (let k = 0; k < n; k++) {
      const wave = Math.sin(x * f + k * 1.7 + ph) + 0.5 * Math.sin(x * f * 2.3 + k * 2.9 + ph);
      const seam = k === n - 1 ? y1 : Math.max(top, Math.min(y1, Math.round(y0 + band * (k + 1) + amp * wave) + ((x + k) & 1)));
      if (seam > top) pb.rect(x, top, 1, seam - top, tones[k]);
      top = seam;
    }
  }
}

/**
 * The collision grid of a plan (a game): the plan's scene box at this view size in 8 px tiles, solid where the play
 * plane's `cast: 'slab'` shapes are (ground and ledges seen in section; a box by its rounded edges, an ellipse or an
 * outline where a tile's centre lies inside it). Hand it to bakeScene({ grid, … }) and createTilemap(grid): picture and
 * collision then come from one plan.
 * @param {any} plan @param {[number, number]} [view] the frame the page runs at (default plan.size)
 * @param {{ ends?: number, slopes?: boolean }} [o] ends: solid columns that close each end of the world, top to
 *   bottom (default 0; the grid's own ends stop the 8 px body, so a figure drawn wider than that is cut by the frame:
 *   2 keeps it whole) · slopes: true = where the ground steps up by one tile the step is a slope a walker climbs
 * @returns {import('./grid.js').Grid}
 */
export function planGrid(plan, view, o = {}) {
  if (!plan || !isPair(plan.size)) throw new Error('planGrid: the plan has no size (run validatePlan)');
  const v = view ?? plan.size, sc = isPair(plan.scene) ? plan.scene : plan.size;
  const W = Math.max(v[0], Math.round((sc[0] / plan.size[0]) * v[0])), H = Math.max(v[1], Math.round((sc[1] / plan.size[1]) * v[1]));
  const cols = Math.ceil(W / TILE_SIZE), rows = Math.ceil(H / TILE_SIZE), { play } = splitPlanes(plan);
  /** @type {string[][]} */ const g = Array.from({ length: rows }, () => new Array(cols).fill('.'));
  for (const s of plan.shapes || []) {
    const m = s && s.material, b = s && planShapeBox(s.shape);
    if (!b || !play || s.plane !== play.name || !m || m.cast !== 'slab' || s.role === 'light' || s.role === 'opening' || s.figure === true) continue;
    const d = s.shape, tx0 = Math.max(0, Math.round((b[0] * W) / TILE_SIZE)), ty0 = Math.max(0, Math.round((b[1] * H) / TILE_SIZE));
    const tx1 = Math.min(cols, Math.max(tx0 + 1, Math.round(((b[0] + b[2]) * W) / TILE_SIZE))), ty1 = Math.min(rows, Math.max(ty0 + 1, Math.round(((b[1] + b[3]) * H) / TILE_SIZE)));
    for (let ty = ty0; ty < ty1; ty++) for (let tx = tx0; tx < tx1; tx++) {
      const u = ((tx + 0.5) * TILE_SIZE) / W, w = ((ty + 0.5) * TILE_SIZE) / H;
      if (Array.isArray(d.outline) ? inOutline(d.outline, u, w) : d.kind === 'ellipse' ? ((u - b[0] - b[2] / 2) / (b[2] / 2)) ** 2 + ((w - b[1] - b[3] / 2) / (b[3] / 2)) ** 2 <= 1 : true) g[ty][tx] = '#';
    }
  }
  const ends = Math.max(0, Math.min(cols >> 2, Math.round(o.ends ?? 0)));
  for (let ty = 0; ty < rows; ty++) for (let e = 0; e < ends; e++) { g[ty][e] = '#'; g[ty][cols - 1 - e] = '#'; }
  if (o.slopes) {
    const at = (/** @type {number} */ tx, /** @type {number} */ ty) => (tx < 0 || tx >= cols || ty < 0 || ty >= rows ? '#' : g[ty][tx]);
    for (let ty = 1; ty < rows - 1; ty++) for (let tx = 1; tx < cols - 1; tx++) {
      // air standing on ground beside a step one tile high, with air over the step and room on the low side
      if (at(tx, ty) !== '.' || at(tx, ty + 1) !== '#' || at(tx, ty - 1) !== '.') continue;
      if (at(tx + 1, ty) === '#' && at(tx + 1, ty - 1) === '.' && at(tx - 1, ty) === '.') g[ty][tx] = '/';
      else if (at(tx - 1, ty) === '#' && at(tx - 1, ty - 1) === '.' && at(tx + 1, ty) === '.') g[ty][tx] = '\\';
    }
  }
  return parseGrid(g.map((r) => r.join('')), { '/': [TILE.SLOPE_R, 1], '\\': [TILE.SLOPE_L, 1] }, { seed: plan.seed ?? 1 });
}

/** Is (x, y) inside a polygon (even-odd)? @param {number[][]} pts @param {number} x @param {number} y */
function inOutline(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** albedo + z byte of a px rect (4 bytes per px: r, g, b, z), to tell what a fill wrote. */
function snapshot(/** @type {any} */ pb, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ w, /** @type {number} */ h) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x0 + x, sy = y0 + y;
    if (sx < 0 || sy < 0 || sx >= pb.w || sy >= pb.h) continue;
    const i = (sy * pb.w + sx) * 4, j = (y * w + x) * 4;
    out[j] = pb.albedo[i]; out[j + 1] = pb.albedo[i + 1]; out[j + 2] = pb.albedo[i + 2]; out[j + 3] = pb.aux[i];
  }
  return out;
}
