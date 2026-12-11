// @ts-check
// pixelcore starter — ONE deliberately plain demo scene, composed from the engine's general PRIMITIVES.
//
// Everything marked "REPLACE ME" is placeholder content, neutral on purpose so it never becomes the look of your
// project: take subject, palette, layout and light from your brief and references, then delete what you do not need.
// Nothing below is a kit for a thing: the same few calls make ANY subject, on any plane, at any frame size.
//
// What it demonstrates, top to bottom:
//   1. a palette built from ramps (palette snap + dither happen in the renderer)
//   2. a layer stack (layerStack: two background planes, the play plane, a near frame, one haze step per plane)
//   3. SURFACES: every mass is a SHAPE x a FORM x a MATERIAL through paintSurface (paint/form-*.js). A TILTED PLANE
//      (formPlane: what is laid on it foreshortens with it, its normal is what the key lights), round forms in bands,
//      a face-on wall, a REFLECTIVE inlay (material light props), contact shade from the forms' own depth
//      (bakeOcclusion). The albedo holds material only: light and shadow come from the engine
//   4. LIGHT: the key in one call (keyLight: direction, modelling, shadow length), a form caster that throws a CAST
//      SHADOW (occ OCC_CAST), fill, fog per plane, cloud shadows that slide, bloom, a rim plane on big masses
//   5. MOTION of painted things: ONE field of air (createField) read by A MOVING PART on its pivot with a part that
//      hangs from it (createPart, on a plane behind) and by A DEFORMED SHAPE (createWarp: rows shift, one edge
//      pinned, it gives way to the walker); a live REFLECTION moved by a ripple field (createReflection)
//   6. a small hero with game states and a scarf (createHero) and the LIVING kits under one manager (life.md): grass
//      that parts, a hanging lantern that kindles when the walker comes near (its spill lands on the planes behind),
//      a steady lamp, motes in the lit places, ?weather=rain|snow, clouds on the far plane, and one event table that
//      turns gameplay facts into puffs, bursts and pushes (bridgeLife). __px.life holds the counts.
//   7. the app framework: fixed 1/60 s loop, scene object, `time(t)` for deterministic stills / clips
// createApp() honours the page-contract URL params (seed, paused, t, cam, view, nohud, q, nopasses, nofx, noair, mute,
// scale, and env=<URL-encoded JSON LightEnv patch>, deep-merged into the env below) and installs window.__px, which
// every script in the skill drives (shot, record, rigid, look). Your own URL parameters: app.param('demo', false).
// Films / loops / stills with a locked camera: whole cycles per loop (core/period.js) and `loop: <seconds>` in the
// env and in createLife / createWind, so fields, parts, warps and the engine's time-driven light repeat too.

import {
  createApp, STEP, withUrlEnv, mergeEnv, setFrame,
  bakeScene, parseGrid, layerStack, Z, OCC_CAST,
  rampFrom, buildPalette, registerPalette, hexToLinear, mixRamps,
  valueNoise, hash1, clamp, dampTo, createSprite,
  shapeRect, shapePoly, shapeEllipse, shapeOp, shapeEdge, shapeFill, shapeFn, shapeMask, formFlat, formPlane, formRound, formBevel, formRidged, formRelief,
  patternOf, paintSurface, bakeOcclusion, keyLight,
  createParticles, createTilemap, createCamera, createHero, createWind, createLife, bridgeLife, createCollider,
  defineEmitters, createBlades, createHanger, createLamp, createAmbience, createWeather, createCloudDrift,
  createField, createPart, createWarp, createReflection,
  createUiTheme, panel, uiText, FACE_MIN_H,
} from './engine/pixelcore.js';

// THE FRAME. Any size and aspect works. Every px number below is written "as at 640 × 360" and goes through px() (whole
// px) or S.len() (speeds, float lengths): core/scale.js, the unit is the shorter side / 360. Line weights, dither and
// the smallest marks (1–2 px) stay plain numbers; tiles stay 8 px. A number YOU pass to the engine is px of your frame.
const FRAME = { width: 640, height: 360, // px:size  (new-project --size rewrites this line)
};
const S = setFrame(FRAME.width, FRAME.height), px = S.px;

// ---- 1. Palette — REPLACE ME. Build yours from the user's references (ramps dark → light, hue-shifted, with the
//    in-between steps the light needs). The renderer snaps the lit image to it with a layer-anchored dither.
const STONE = rampFrom([0x0a0c11, 0x2b313c, 0x5f6878, 0xa9b3c2, 0xe6ebf2], 20);   // blue-grey: everything solid
const WARM = rampFrom([0x8a5530, 0xe0a060, 0xffd9a6, 0xfff6e8], 5);                // the lamp's glow needs warm steps
const LAMP_COLOR = hexToLinear(0xffb36b), LAMP_POWER = 1.6, LAMP_EMIS = 110;   // the warm point light (linear rgb), the lamp post's intensity, the glow of its own px (emissive 90–130: higher blooms a small lamp into a pale disc)
// What the lamp makes of the stone up to the FULL strength of its pool (colour × intensity × lights.k 3 × ~.5): a palette
// that stops short sends the pool's brightest tone to the nearest accent ramp, and the pool turns into rings (light.md §14).
const STONE_LIT = mixRamps([STONE.slice(4, 16)], [0.3, 0.65, 1].map((u) => LAMP_COLOR.map((c) => c * u * LAMP_POWER * 1.5)), { fill: [0.15, 0.16, 0.19], steps: 8 });
registerPalette('starter', buildPalette({ ramps: [STONE, WARM, ...STONE_LIT] }));

// ---- 2. Layout + stack — REPLACE ME. A collision grid (8 px tiles) gives the bake its surface fields. Places are shares
//    of the frame, sizes go through px(): the same scene at any size and aspect.

/** Scene layout derived from the view size, so `new-project --size` works for any aspect. @param {number} W @param {number} H */
function makeLayout(W, H) {
  const cols = Math.ceil((W * 1.5) / 8), rows = Math.ceil(H / 8);
  const ground = rows - Math.max(4, Math.round(rows * 0.16));          // first solid row of the floor (the ground band is 16 % of the frame here: over 12 % its cut face wants strata, see its paint below)
  const stepX = Math.round(cols * 0.66), stepW = Math.min(px(16), cols - stepX), stepH = px(4);   // (tile counts scale too)
  const ledgeX = Math.round(cols * 0.22), ledgeN = px(9), ledgeY = ground - ledgeN;
  const grid = [];
  for (let y = 0; y < rows; y++) {
    let s = '';
    for (let x = 0; x < cols; x++) {
      if (y >= ground) s += '#';
      else if (x >= stepX && x < stepX + stepW && y >= ground - stepH) s += '#';   // a raised step
      else if (y === ledgeY && x >= ledgeX && x < ledgeX + ledgeN) s += '-';           // a thin one-way ledge
      else s += '.';
    }
    grid.push(s);
  }
  const mid = Math.round(cols * 0.42) * 8, floorY = ground * 8;         // the lamp's column; the floor's top edge (world px)
  return {
    grid: parseGrid(grid), worldW: cols * 8, worldH: rows * 8, floorY,
    // the actor's patrol span: clear of the corner framing ink (a figure behind it fails the lit-frame check)
    walkMin: Math.max(px(40), Math.round(W * 0.3)), walkMax: stepX * 8 - px(14),
    lamp: { x: mid + px(3), y: floorY },
    ledge: { x: ledgeX * 8, y: ledgeY * 8, w: ledgeN * 8 },             // the one-way ledge (things hang under it)
    inlay: { x: mid - px(20), w: px(120), depth: px(10) },              // a polished strip of the floor, under the lamp
    wellX: Math.round((W + (cols * 8 - W) * 0.25) * 0.68),              // the sky shaft / light well, in far-layer px
    wall: { x: mid - px(112), y: floorY - px(84), w: px(180), h: px(84) },   // the back wall behind the lamp ...
    door: { x: mid - px(76), y: floorY - px(40), w: px(20) },           // ... and a dark opening in it (world px)
    box: { x: mid - px(50), w: px(20), h: px(22) },                     // a box that stands against the wall
    // a big box and a post, in MID-layer px: right of the back wall, where the play plane leaves the mid plane open
    mass: { x: Math.round(W * 0.72), y: H - Math.round(H * 0.27) },
  };
}

// The layer stack: ONE call gives the LayerDefs (back → front, z at least 0.05 apart), the depth model for the
// renderer and one haze step per background plane (env.fog + fog.layers). More planes: add rows (scenes.md §2).
const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],   // parallax follows z: 0.5 and 0.25
  near: 1,                                                        // one framing plane: 'fore' (z .14, parallax 1.1)
  haze: { color: [0.12, 0.135, 0.17], near: [0.06, 0.07, 0.095], to: 0.62 },
});

// ---- 3. Surfaces — REPLACE ME. A thing is a list of surfaces; a surface is a SHAPE (which px), a FORM (which way they
//    face, their own u, v) and a MATERIAL (ramp, a pattern laid in u, v, wear, what it casts, how it answers light).

/** One material of the scene's ramp: body = the ramp step, kind + cell = its pattern in surface px (form-material.js).
 * @param {number} body @param {string} kind @param {number[]} cell @param {number} seed @param {Record<string, any>} [more] */
const stuff = (body, kind, cell, seed, more) => ({ ramp: STONE, body, pattern: patternOf(kind, { cell, seed }), wear: 0.3, seed, ...more });

/**
 * A BOX from three surfaces: the front face-on, the top and the side as TILTED PLANES (the plane's two axes as they
 * project; `pitch` / `yaw` / `horizon` give the same from angles). Courses laid on a face foreshorten with it and each
 * face takes its own light. The same call paints it on the play plane and on a plane behind it.
 * @param {any} pb a layer or a sprite @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {number | undefined} z depth (the buffer's own when undefined) @param {(body: number) => any} mat
 */
function paintBox(pb, x, y, w, h, z, mat) {
  const ex = Math.round(w * 0.34), ey = Math.round(w * 0.24), front = shapeRect(x, y, w, h);   // one box-depth on screen
  paintSurface(pb, front, formBevel(front, { width: 1 }), mat(5), { z });
  paintSurface(pb, shapePoly([x, y, x + w, y, x + w + ex, y - ey, x + ex, y - ey]),
    formPlane({ origin: [x, y], axes: [1, 0, -ex / w, ey / w], normal: [0, -0.8] }), mat(7), { z });        // faces up
  paintSurface(pb, shapePoly([x + w, y, x + w + ex, y - ey, x + w + ex, y + h - ey, x + w, y + h]),
    formPlane({ origin: [x + w, y], axes: [ex / w, -ey / w, 0, 1], normal: [0.7, 0] }), mat(4), { z });     // faces right
}

/** @param {ReturnType<typeof makeLayout>} L @param {number} seed @param {[number, number]} view */
function bake(L, seed, view) {
  const baked = bakeScene({
    seed, view, grid: L.grid,
    layers: STACK.layers,                                         // far, mid, surface (the play plane), fore
    stages: [
      {
        // Far silhouettes, painted in the far layer's OWN pixels (everything behind the play plane must be a
        // function of the layer pixel, never of the screen: that keeps background light rigid when the camera moves).
        name: 'far', paint(ctx) {
          const F = ctx.layers.far, top = new Int16Array(F.w);
          for (let x = 0; x < F.w; x++) {
            const h = 0.42 + 0.22 * valueNoise((x * 0.011) / S.k, 0, seed) + 0.05 * valueNoise((x * 0.05) / S.k, 3, seed);
            top[x] = Math.round(F.h * (1 - h));
          }
          // a far mass is still a SURFACE: a shape from its profile, a RELIEF form for the key, a calm material (`detail`)
          const ridge = shapeFn(0, 0, F.w, F.h, (x, y) => (y >= top[x] ? 1 : 0));
          paintSurface(F, ridge, formRelief({ shape: ridge, round: px(36), bumps: [[0.012 / S.k, S.len(24)], [0.04 / S.k, S.len(10)]], seed }),
            { ramp: STONE, body: 8, pattern: patternOf('grain', { cell: [px(56), px(5)], small: 0, seed: seed + 5 }), detail: STACK.planes[1].detail, seed });
        },
      },
      {
        name: 'mid', paint(ctx) {                                  // round columns, a big box, a post: REPLACE ME
          const M = ctx.layers.mid, detail = STACK.planes[0].detail;   // a far plane's materials go calm by its `detail`
          for (let i = 0, x = px(12); x < M.w; i++) {                  // sized as shares of the plane, tall and close: a plane behind the play plane shows 8 % of the frame or more
            const w = Math.round(M.w * (0.018 + 0.018 * hash1(i, seed))), h = Math.round(M.h * (0.36 + 0.3 * hash1(i + 50, seed)));
            if (x < L.walkMin + px(18) && x + w > L.walkMin - px(18)) x = L.walkMin + px(18);   // calm behind the actor's rest place: a figure stands off what is behind it
            const top = M.h - h, cap = hash1(i + 99, seed) < 0.5;   // half of them end in a round cap
            const shape = cap ? shapeOp(shapeRect(x, top + w / 2, w, h), shapeEllipse(x + w / 2, top + w / 2, w / 2, w / 2), 'or') : shapeRect(x, top, w, h);
            // a ROUND form: the courses wrap round it and its tone falls in bands toward the key (tilt: a hard lit and shade side, so the plane shows two values)
            paintSurface(M, shape, formRound({ of: 'cylinder', box: [x, top, w, h], tilt: [0.9, -0.8] }), stuff(5, 'courses', [px(12), px(6)], seed + i, { detail }));
            x += w + Math.round(M.w * (0.018 + 0.028 * hash1(i + 7, seed)));
          }
          const { x: mx, y: my } = L.mass;                          // the same box as on the play plane, larger
          paintBox(M, mx - px(8), my, px(96), M.h - my, undefined, (b) => stuff(b, 'courses', [px(16), px(7)], seed + 40 + b, { detail }));
          const post = [mx + px(66), my - px(70), px(3), px(64)];    // the post the moving part turns on (section 5)
          paintSurface(M, shapeRect(post[0], post[1], post[2], post[3]), formRound({ of: 'cylinder', box: post }), stuff(4, 'none', [8, 8], seed));
        },
      },
      {
        // OCCLUSION (the occ byte) decides what BLOCKS point lights. A parallax-1 layer paints occ 255 unless the brush
        // (or a material's `occ`) says otherwise, which is right for only one kind of thing:
        //   occ 255  things a lamp must NOT light through: the ground and floor slab, solid rock, a thick wall the
        //            camera sees in section, a pillar standing IN FRONT of a light (it throws a shadow)
        //   occ 0    everything the light lands ON: a room's back wall, a building front seen face-on, shelves, furniture
        //            and fixtures against a wall, frames, bars, figures, thin parts (over a solid: that solid's occ)
        //   OCC_CAST a FORM CASTER: a solid with its own normals that keeps its own light; all throw ONE length (light.md §22)
        // A back wall left at 255 makes every lamp in front of it a small hard star that lights nothing (light.md §15).
        // Check with `--view occluder` (white = blocks light): only the ground and real solids should be white.
        name: 'surface', paint(ctx) {                              // the play surface from the grid's surface fields
          const P = ctx.layers.surface, s = /** @type {NonNullable<typeof ctx.surface>} */ (ctx.surface);
          // The ground, from the grid's surface fields: a RELIEF body (bumps under ~0.02 leave it flat), its top two px a plane that faces UP. occ 255
          // (see above): in its own shade under its lit top its cut face is a dark mass: 12 % of the frame at most, or strata on it (here the near bank hides them).
          const body = shapeMask(s.solid, s.w, s.h), crust = shapeFn(0, 0, s.w, s.h, (x, y) => (s.solid[y * s.w + x] && s.up[y * s.w + x] <= 2 ? 1 : 0));
          paintSurface(P, body, formRelief({ surface: s, round: px(8), bumps: [[0.02 / S.k, S.len(9)], [0.06 / S.k, S.len(4)]], seed }),
            { ramp: STONE, body: 6, pattern: patternOf('courses', { cell: [px(46), px(7)], seed: seed + 1 }), wear: 0.35, occ: 255, seed: seed + 1 }, { z: Z.SURFACE });
          paintSurface(P, crust, formPlane({ pitch: 60 }), { ramp: STONE, body: 9, occ: 255 }, { z: Z.SURFACE, ztest: false });   // (laid over the body: a relief sits a few depth bytes nearer in its middle)
          // A REFLECTIVE surface is a material, not a kit: `light` says how the px answers light (gfx/material.js).
          // reflect: a reflection may land here · receive < 1: it keeps its own ramp under the lamp · gloss: the lamp's
          // own colour where it faces it. Section 5 puts the live reflection on exactly these px (onMat).
          const I = L.inlay;
          paintSurface(P, shapeRect(I.x, L.floorY, I.w, I.depth), formFlat(), { ramp: STONE, body: 3, occ: 255, light: { reflect: 0.7, receive: 0.5, gloss: 0.4 } }, { z: Z.SURFACE, ztest: false });
          // a few back pillars at WALL depth (no collision, occ 0): round forms the key models
          for (let x = px(70); x < s.w - px(40); x += px(150) + Math.round(ctx.rng() * px(80))) {
            const box = [x, L.floorY - px(120), px(14), px(120)];
            paintSurface(P, shapeRect(box[0], box[1], box[2], box[3]), formRound({ of: 'cylinder', box }), stuff(6, 'none', [8, 8], seed), { z: Z.WALL });
          }
          // a BACK WALL behind the lamp (a room's back wall, a building front): occ 0, so the lamp's pool lands on it.
          // Face-on courses, a chipped top edge, a dark opening cut out of the shape. REPLACE ME.
          const { x: wx, y: wy, w: ww, h: wh } = L.wall, D = L.door;
          const wall = shapeOp(shapeEdge(shapeRect(wx, wy, ww, wh), { kind: 'chip', sides: 'top', seed }), shapeRect(D.x, D.y, D.w, wy + wh - D.y), 'sub');
          paintSurface(P, wall, formFlat({ origin: [wx, wy] }), stuff(6, 'courses', [px(18), px(7)], seed + 21, { occ: 0 }), { z: Z.WALL });
          P.brush({ z: Z.WALL + 0.02, occ: 0 }); P.rect(D.x, D.y, D.w, wy + wh - D.y, STONE[2]);
          // a box against the wall, a FORM CASTER: it throws a CAST SHADOW on the wall behind it (key and lamp)
          paintBox(P, L.box.x, L.floorY - L.box.h, L.box.w, L.box.h, Z.PROP, (b) => stuff(b, 'boards', [px(40), px(5)], seed + 60 + b, { occ: OCC_CAST }));
          P.brush({ z: Z.SURFACE, occ: 255 });
        },
      },
      {
        name: 'lamp', paint(ctx) {                                 // a lamp post: REPLACE ME (any emitter works)
          const P = ctx.layers.surface, { x, y } = L.lamp;
          P.brush({ z: Z.PROP, occ: 0 });                          // fixtures occ 0, or the post casts a black wedge
          P.rect(x - 1, y - px(44), 2, px(44), STONE[4]);            // (the post stays 2 px wide: a line weight)
          P.rect(x - 3, y - px(50), 6, 2, STONE[4]);
          P.rect(L.ledge.x, L.ledge.y, L.ledge.w, 3, STONE[6]);    // the ledge: a beam on two back posts
          P.brush({ z: Z.WALL, occ: 0 });
          for (const q of [L.ledge.x + 3, L.ledge.x + L.ledge.w - 5]) P.rect(q, L.ledge.y + 3, 2, y - L.ledge.y - 3, STONE[5]);
          P.brush({ z: Z.PROP, occ: 0, emis: LAMP_EMIS });         // glowing pixels: emissive, no occluder
          P.rect(x - 2, y - px(50) + 2, 4, 4, WARM[3]);
          P.brush({ z: Z.SURFACE, occ: 255, emis: 0 });
          // CONTACT SHADE, baked once from the forms' own depth bytes: a px beside a nearer form (the foot of the wall,
          // round the box and the posts) and inside an opening is dimmed in flat steps. Any plane, any forms.
          bakeOcclusion(P); bakeOcclusion(ctx.layers.mid);
        },
      },
      {
        // FRAMING INK in front of everything: a low bank along the foot of the frame, higher toward the two ends of the scene, under
        // the action band, its top edge stepped (scenes.md §8.10). REPLACE ME:
        // a near plane that frames a view holds 10–20 % of it in two or three ink tones (here three bands, UNLIT: the albedo is the final tone) or is lit form at z .2–.26.
        name: 'fore', paint(ctx) {
          const N = ctx.layers.fore, end = N.w * 0.17;
          const rise = (/** @type {number} */ x) => N.h * (0.135 + 0.2 * Math.max(0, 1 - Math.min(x, N.w - x) / end));   // higher toward the two ends
          N.brush({ mat: { unlit: true } });
          for (const [k, tone, sd] of [[1, STONE[4], 0], [0.7, STONE[2], 3], [0.4, STONE[1], 7]])
            shapeFill(N, shapeEdge(shapeFn(0, 0, N.w, N.h, (x, y) => (y >= N.h - rise(x) * k ? 1 : 0)), { kind: 'step', sides: 'top', amp: px(6), cell: px(11), seed: seed + sd }), tone);
        },
      },
    ],
  });
  // THE PIECES THAT MOVE are painted once, each into its own sprite, by the same paintSurface; live/painted.js then
  // moves them inside the baked layer they belong to (section 5). An arm, a tag that hangs from it, a drape.
  const zM = STACK.planes[0].z, arm = createSprite(px(40), px(5), { z: zM }), tag = createSprite(px(9), px(13), { z: zM });
  paintSurface(arm, shapeRect(0, 0, arm.w, arm.h), formRound({ of: 'cylinderX', box: [0, 0, arm.w, arm.h] }), stuff(6, 'boards', [px(14), px(3)], seed));
  const tagS = shapeRect(0, 0, tag.w, tag.h);
  paintSurface(tag, tagS, formBevel(tagS, { width: 1 }), stuff(5, 'none', [8, 8], seed));
  const drape = createSprite(px(40), px(46), { z: Z.WALL - 0.02 });
  const cloth = shapeEdge(shapeRect(0, 0, drape.w, drape.h), { kind: 'scallop', sides: 'bottom', amp: px(5), cell: px(10), seed });
  paintSurface(drape, cloth, formRidged(formFlat(), { along: 'v', period: px(8), profile: 'round' }), stuff(4, 'streaks', [px(3), px(20)], seed + 80));
  return { baked, art: { arm, tag, drape } };
}

// ---- 4. Light — REPLACE ME. Colours are LINEAR rgb. keyLight turns WHERE THE KEY STANDS (two angles) into the env fields
//    that must agree: sun.dir, how much a face-on px takes, shadow length, cast distance (and, behind the scene, the
//    rim). The rest: fill, fog per plane (the stack's haze steps), frozen haze behind the play plane, bloom for the
//    warm lamps, cloud shadows that slide over the play plane. See LIGHT_ENV_FIELDS.
// ENV is a module constant with the page's env=<json> URL patch merged in (withUrlEnv): build palettes that read
// light colours from it AFTER this line. setEnvironment gets the same object (plus the light well).
const KEY = keyLight({ azimuth: 103, elevation: 60 });           // from above, a little to the left; shadows fall right
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'starter',
  sky: { top: [0.02, 0.025, 0.04], bottom: [0.08, 0.09, 0.12] },
  ambient: { near: [0.15, 0.16, 0.19], far: [0.28, 0.31, 0.36] },
  // THE KEY MOVES: cloud shadows (large flat masses that slide by whole px). Play plane only here; the planes behind
  // take theirs with cookie.far, each in its own layer px (light.md §4).
  sun: { color: [0.74, 0.84, 1.0], intensity: 1.0, cast: { floor: 0.22, floorFar: 0.5 },
    cookie: { kind: 'cloud', contrast: 0.3, scale: 240, speed: 6 } },
  gi: { sky: [0.09, 0.11, 0.15], skyBelow: 0.15, emissiveGain: 2 },
  rim: { plane: true, width: 2, color: [0.62, 0.72, 0.9], gain: 1.1 },  // a LIT PLANE: 2 px where a big mass faces the key; thin members and the frame take none
  areas: [],                                                     // life.areas(env) writes the lamps' spill here
  shafts: { mode: 'parallel', dir: [0.12, 1], color: [0.7, 0.8, 1.0], intensity: 0.3, levels: 3, streak: { contrast: 0.2 },
    source: { x: 0.7, y: 0, radius: 0.14, radiusY: 0.8, power: 2 } },
  bloom: { threshold: 0.9, intensity: 1.4, radius: S.len(8), halo: 0, quant: 0.05, glow: { gain: 1.2, radius: S.len(7), window: S.len(9) } },   // halo 0: a small lamp stays a lamp
  lights: { wobble: 0.2, dither: 0.02 },
  grade: { dither: 0.04, ditherFar: 0 },
  toe: [0.02, 0.022, 0.03, 5], actorLight: [0.13, 0.14, 0.17],
  litClamp: 0.65, emissiveGain: 0.5,
}, KEY)));
Object.assign(ENV.sun.cookie, { scale: S.len(ENV.sun.cookie.scale), speed: S.len(ENV.sun.cookie.speed) });   // env px follow the frame too
/** @param {number} wellX the light well, anchored in far-layer px (the env object stays the same: life.areas writes it) */
const makeEnv = (wellX) => Object.assign(ENV, { well: { x: wellX, parallax: STACK.depth.PARALLAX.FAR } });

// ---- 5. Motion + the living scene — REPLACE ME. Everything that moves is a kit under ONE life manager (life.md): it
//    sways in one wind, gives way to the actor and answers events. All simulation lives in step(dt) so `time(t)` can
//    replay it deterministically.
// The actor is the one-call game hero (createHero = createBiped + game states + a cloth tail: characters.md §3.1): it
// reads an anim record { x, y, vx, vy, facing, grounded } each tick (createPlatformer's hero.anim fits as is).
// REPLACE ME: height, proportions, ramps and parts from the brief (characters.md §0). A value plan even for a
// placeholder: dark hair and legs, a light top, light skin, the darkest outline, a scarf OFF the colours behind it.
const AH = px(26), ACTOR_H = AH >= 20 && AH < FACE_MIN_H ? FACE_MIN_H : AH;   // just under the height a face reads at: drawn AT it; well under, read without one
const ACTOR = createHero({ H: ACTOR_H, skin: STONE.slice(13, 19), top: STONE.slice(11, 17), legs: STONE.slice(1, 6),
  hair: STONE.slice(1, 5), brow: STONE[1], outline: STONE[0], head: 0.32, z: Z.ACTOR, name: 'actor',   // name: an actor box + the round's lit-frame check (__px.figures)
  face: true, states: { runSpeed: S.len(60) }, cloth: { joint: 'neck', ramp: WARM, n: 7 },      // a warm scarf on cold stone
  ground: () => FLOOR_Y });                                       // the contact shadow stays on the floor in a hop
let FLOOR_Y = 0;                                                 // set by createSim (the layout's floor line)
const HEAD = new Float64Array(2);                                // scratch: the top of the head, root-relative px

// Gameplay FACTS -> the world's answer, in one table (bridgeLife). The sim only emits events.
const BRIDGE = {
  turn: { puff: [px(26), S.len(60), 0.3], burst: ['dust', 6, -90] },        // the actor turns: a gust along the new way, dust
  step: { disturb: [px(8), S.len(60)] },                                 // a footfall: blades and the drape give
  'lamp:lit': { burst: ['sparks', 5, -90] },                       // the lantern catches: sparks
  'lamp:out': { puff: [px(30), S.len(40), 0.5] },                          // it goes out: a breath of air
};

/**
 * Everything alive in the scene, built fresh on every reset (same seed = same motion again).
 * @param {ReturnType<typeof makeLayout>} L @param {ReturnType<typeof bake>} B the bake and the sprites that move
 * @param {number} seed @param {number} W @param {number} H @param {any} events the app's event bus
 * @param {string} weather '' | rain | snow | leaves …
 */
function createWorld(L, B, seed, W, H, events, weather) {
  const wind = createWind({ x: S.len(10), gust: S.len(16), seed });            // ONE wind for kits, particles and weather
  const ps = createParticles({ capacity: 384, seed });
  const emit = defineEmitters(ps, { dust: { colors: [STONE[11], STONE[8]] }, sparks: { colors: [WARM[3], WARM[2], WARM[1]] } });
  // ONE collider for particles and weather (walls: false = open above the grid, or weather stops under a default roof)
  const col = createCollider({ tilemap: createTilemap(L.grid, { walls: false }), rects: [[L.wall.x, L.wall.y, L.wall.w, 3]] });
  const life = createLife({ wind, particles: ps, events, collider: col, emit, view: [W, H], seed });
  const mid = B.baked.buffers.mid, play = B.baked.buffers.surface, under = L.ledge.y + 3;   // the ledge's underside
  // FIELDS: how far a point is pushed, now. Not things: what things READ, so the scene moves as one body of air.
  const air = life.add(createField('wind', { amp: px(3) }));                  // the scene's wind, as px
  const pond = life.add(createField('ripple', { x: L.inlay.x, w: L.inlay.w, y: L.floorY, swell: 1 }));   // a spring row
  // A MOVING PART: painted art with a pivot. The arm sweeps on its post (a function of scene time); the tag hangs from
  // the arm's end, keeps its own angle and swings in the air field and when the arm jerks. Both live in the MID
  // plane's own layer px (`plane`): they scroll, haze and take light as that layer does (rigid).
  const M = L.mass, arm = life.add(createPart({ layer: mid, name: 'mid', art: B.art.arm, x: M.x + px(67), y: M.y - px(68),
    pivot: [px(5), B.art.arm.h >> 1], angles: 24, plane: STACK.planes[0] }));
  arm.follow((/** @type {number} */ t) => 16 * Math.sin(t * 0.7) - 6, { f: 0.8, z: 0.5 });
  const tag = life.add(createPart({ layer: mid, name: 'mid', art: B.art.tag, parent: arm, at: [px(32), 1], pivot: [B.art.tag.w >> 1, 0], angles: 16, inherit: false }));
  tag.follow(air, { f: 0.9, z: 0.15, gain: 5, drag: 0.3 });
  // A DEFORMED SHAPE: the drape's rows shift by the air field in whole px, its top edge pinned under the ledge; a
  // body that passes pushes it and a spring lets it recover (react). No re-bake: one rect upload per held step.
  const drape = life.add(createWarp({ layer: play, name: 'surface', art: B.art.drape, x: L.ledge.x + px(4), y: under,
    field: air, pin: 'top', amp: px(4), gain: 1.4, react: { reach: px(16) } }));
  // A LIVE REFLECTION: the strip mirrors the frame across the floor line, only where the MATERIAL reflects (onMat),
  // its rows moved by the ripple field. Planes behind bake theirs once: bakeReflection(layer, layer, { line }).
  const I = L.inlay, mirror = life.add(createReflection({ line: L.floorY, x: I.x, y: L.floorY, w: I.w, h: I.depth, onMat: true, field: pond, alpha: 0.8, fade: 0.4, seed }));
  life.add(createBlades({ x: L.wall.x + px(6), y: L.floorY, w: px(80), colors: STONE.slice(6, 11), preset: 'grass', seed }));
  // a lantern on a chain: dark until a body's centre comes within px(52), out 2.5 s after it left. Its light follows
  // the bob; its spill on the planes behind stays at the bob's REST point and only changes level (rigid).
  const lantern = life.add(createHanger({ x: L.ledge.x + L.ledge.w - px(10), y: under, len: px(14), preset: 'lantern', colors: [STONE[2], STONE[4], STONE[6], WARM[2]],
    light: { color: LAMP_COLOR, radius: px(76), model: 'flame', lit: false, proximity: { radius: px(52), hold: 2.5 },
      spill: { w: px(130), h: px(90), gain: 0.55, falloff: 0.7, onMaterial: 0.6 } } }));
  // the lamp post's steady light (its glowing px are baked): cast light steady, nothing flickers but flame pixels
  const post = life.add(createLamp({ x: L.lamp.x, y: L.lamp.y - px(50) + 4, color: LAMP_COLOR, intensity: LAMP_POWER, radius: px(130),
    model: 'steady', important: true, name: 'lamp' }));
  // air bound to the LIT places: motes only inside the sky shaft (it lies on the far plane: `parallax` keeps the
  // row on it as the camera moves) and in the lamplight; masked through amb.styles
  const amb = life.add(createAmbience(ps, [
    { source: 'shaft', x: L.wellX, w: px(100), y0: px(20), y1: L.floorY, parallax: STACK.depth.PARALLAX.FAR, emit: 'motes', colors: [STONE[15]], rate: 8 },
    { source: 'light', lamp: post, emit: 'motes', colors: [WARM[3], WARM[2]], rate: 3 },
    { source: 'light', lamp: lantern.lamp, emit: 'motes', colors: [WARM[3], WARM[2]], rate: 3 }], { seed }));
  if (weather) life.add(createWeather(ps, { kind: weather, view: [W, H], colors: [STONE[17], STONE[13]], seed }));
  // the top of the frame moves too (round.mjs `motion cover` names a static third): wisps in the FAR plane's own px
  life.add(createCloudDrift({ x: 0, y: Math.round(H * 0.07), w: W * 2, h: Math.round(H * 0.22), count: 14, speed: S.len(7), kind: 'mix', size: [px(22), px(56)],
    colors: [STONE[5], STONE[6], STONE[7]], plane: STACK.planes[1], seed }));
  const bridge = bridgeLife(events, life, BRIDGE);
  /** put the painted pieces back as they were baked (a fresh world lifts the layers clean again) */
  const dispose = () => { bridge.dispose(); tag.remove(); arm.remove(); drape.remove(); };
  return { wind, ps, col, life, amb, pond, mirror, post, dispose };
}

/** @param {ReturnType<typeof makeLayout>} L @param {ReturnType<typeof bake>} B @param {any} app */
function createSim(L, B, app) {
  const W = app.width, H = app.height, seed = app.seed, weather = String(app.param('weather', '')); FLOOR_Y = L.floorY;
  const EV = { x: 0, y: 0, dir: 1 };                              // one reused event payload (no allocation per tick)
  const sim = {
    x: 0, y: 0, vx: 0, vy: 0, dir: 1, phase: 0, foot: 0,         // y: height over the floor (≤ 0 in a hop)
    anim: { x: 0, y: 0, vx: 0, vy: 0, facing: 1, grounded: true },  // what the hero's states read (reused)
    world: /** @type {ReturnType<typeof createWorld>} */ (/** @type {any} */ (null)),
    // the follow camera (dead zone, look-ahead, bounds clamp); `focus` is the box it follows
    cam: createCamera({ viewW: W, viewH: H, seed }),
    focus: { x: 0, y: 0, w: px(8), h: ACTOR_H + 2, vx: 0, onGround: true },
    /** keep the focus box on the actor (reused object: no allocation per tick) */
    aim() { sim.focus.x = sim.x - sim.focus.w / 2; sim.focus.y = L.floorY - sim.focus.h; sim.focus.vx = sim.vx; return sim.focus; },
    reset() {
      sim.x = L.walkMin; sim.y = sim.vx = sim.vy = 0; sim.dir = 1; sim.phase = 0; sim.foot = 0;
      ACTOR.reset(sim.x, L.floorY, 1); sim.pose(0);
      if (sim.world) sim.world.dispose();
      ENV.areas.length = 0;                                         // the old manager's spill entries go with it
      sim.world = createWorld(L, B, seed, W, H, app.events, weather);   // fresh kits, wind and fields = the same sequence again
      sim.cam.setScene({ pxW: L.worldW, pxH: L.worldH });
      sim.cam.snap(sim.aim());
    },
    /** a gameplay fact at the actor's feet @param {string} type */
    fact(type) { EV.x = sim.x; EV.y = L.floorY - 1; EV.dir = sim.dir; app.events.emit(type, EV); },
    /** One fixed tick. @param {number} dt @param {any} input (null while replaying) @param {any} [audio] */
    step(dt, input, audio) {
      const { life, ps, col, wind, pond } = sim.world;
      const steer = input ? input.axisX() : 0;
      let want = steer !== 0 ? steer : sim.dir;
      if (!steer && (sim.x <= L.walkMin || sim.x >= L.walkMax)) want = sim.x <= L.walkMin ? 1 : -1;
      if (want !== sim.dir) {                                       // turn: a hop, a fact for the bridge, a soft sound
        sim.dir = want; if (sim.y === 0) sim.vy = S.len(-150);
        sim.fact('turn');
        if (audio) audio.play('step', { x: sim.x, y: L.floorY, gain: 0.4 });
      }
      sim.vx = dampTo(sim.vx, sim.dir * S.len(46), 8, dt);
      sim.x = clamp(sim.x + sim.vx * dt, L.walkMin, L.walkMax);
      if (sim.vy !== 0 || sim.y < 0) { sim.vy += S.len(720) * dt; sim.y = Math.min(0, sim.y + sim.vy * dt); if (sim.y === 0) sim.vy = 0; }
      sim.phase += (Math.abs(sim.vx) * dt * 0.22) / S.k;
      const foot = Math.floor(sim.phase * 0.5 / Math.PI);           // one footfall per half stride
      if (foot !== sim.foot) { sim.foot = foot; sim.fact('step'); pond.splash(sim.x, S.len(90)); }   // (off the strip: nothing)
      sim.pose(dt, wind.sample);                                    // the hero reads the sim; it never moves it
      life.actor(sim.aim(), sim.vx, 0);                             // the actor parts and bumps things this tick
      life.update(dt, sim.cam);                                     // clock, wind, fields, the kits near the view
      ps.update(dt, col, wind.sample);                              // particles in the same wind, on the same collider
      sim.cam.update(dt, sim.aim());
    },
    /** hand the hero this tick's anim record: its states pick the pose, the scarf follows in the scene's wind
     * @param {number} dt @param {any} [windFn] */
    pose(dt, windFn) {
      const A = sim.anim, R = ACTOR.R;
      A.x = sim.x; A.y = L.floorY + sim.y; A.vx = sim.vx; A.vy = sim.vy; A.facing = sim.dir; A.grounded = sim.y === 0 && sim.vy === 0;
      if (dt > 0) ACTOR.update(dt, A, windFn);
      R.at(R.J.headU, R.J.headV + R.J.headR, HEAD);                  // rest point → root-relative px
    },
    headY() { return L.floorY + sim.y + HEAD[1]; },
    /** @param {any} r renderer */
    draw(r) {
      const { life, ps, amb, mirror, post } = sim.world;
      life.draw(r.batch, 0, r.camera);                              // kits behind the actor (r.camera: kits on a plane stay on their layer)
      ACTOR.draw(r);                                                // scarf, figure, eye, contact shadow (posed in step)
      life.draw(r.batch, 1);                                        // kits in front (front blades)
      ps.drawInto(r.batch, r.fx, amb.styles);                       // particles, the ambience masked to its lit places
      mirror.light(post.x, post.y, 0xffb36b, px(130));              // the lamp's streak in the strip, in its own colour
      life.drawFx(r.fx);                                            // weather, the reflection
      life.lights(r);                                               // the lamps (≤ 10 lit a frame); moved parts and warps upload their rects
      life.areas(ENV);                                              // their spill on the planes behind (≤ 8, rigid)
    },
  };
  sim.reset();
  return sim;
}

// ---- 6. The scene (enter / update / render / drawUi / time) and the app. --------------------------------------
const theme = createUiTheme();                                    // neutral greys: REPLACE ME with your UI colours
/** the life counts of the running scene (round.mjs reads __px.life: kits on screen, reactions, lights; and __px.lights: the lamp post's row carries the glow of its own px) */
let lifeStats = () => /** @type {any} */ (null);

/** @param {any} app */
function demoScene(app) {
  const W = app.width, H = app.height, L = makeLayout(W, H);
  const B = bake(L, app.seed, [W, H]);                            // baked before the kits: parts and warps live in its layers
  const sim = createSim(L, B, app);
  lifeStats = () => sim.world.life.stats;
  return {
    camera: sim.cam,
    enter() {
      app.renderer?.setEnvironment(makeEnv(L.wellX));
      app.renderer?.preloadPalette('starter');
      app.setLayers(B.baked);   // the whole result: __px.layers() + per-stage bake ms (?baketime=1, __px.bake(), node-run.mjs)
    },
    update(/** @type {number} */ dt) { sim.step(dt, app.input, app.audio); },
    time(/** @type {number} */ t) {                               // films / stills: the state at scene time t
      sim.reset();
      for (let i = 0, n = Math.round(t / STEP); i < n; i++) sim.step(STEP, null);
    },
    render(/** @type {any} */ r) { sim.draw(r); },
    drawUi(/** @type {any} */ ui) {
      panel(ui, 6, 6, 88, 15, theme.panels.tag);
      uiText(ui, 'STARTER SCENE', 11, 9, theme);
    },
    // debugging: __px.state() merges inspect(); __px.boxes() / shot.mjs --box actor read boxes() (world px; a game
    // hero's row takes role: 'hero' (the face test of the lit-frame check) and its state (checked per state): characters.md §0.6)
    inspect() { return { x: sim.x, y: sim.y, vx: sim.vx, dir: sim.dir, pose: ACTOR.states.state, particles: sim.world.ps.count, life: { ...sim.world.life.stats } }; },
    boxes() { const f = sim.aim(); return [{ name: 'actor', role: 'hero', state: ACTOR.states.state, x: f.x - 2, y: sim.headY() - 4, w: f.w + 4, h: L.floorY - sim.headY() + 4 }]; },
  };
}
// Every scene member is optional: a still can drop update / time / drawUi. Keep time() {} for films (a seek never replays ticks).
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({
  canvas, ...FRAME, seed: 1,
  scenes: { demo: demoScene },
  initial: 'demo',
  input: { preset: 'platformer' },
  rendererOptions: { depth: STACK.depth },                        // the stack's depth bands in every shader
  // no manifest yet: every sound is a procedural synth recipe (sound.md: audio/manifest.json + `manifestUrl`). ?mute=1
  audio: { manifest: {}, storageKey: 'starter.audio' },
});
{ const dbg = /** @type {any} */ (globalThis).__px, fl = dbg && dbg.lights; if (dbg) Object.assign(dbg, { life: () => lifeStats(), lights: () => fl().map((/** @type {any} */ l) => (l.name === 'lamp' ? { ...l, emis: LAMP_EMIS } : l)) }); }
app.start();
canvas.focus();
