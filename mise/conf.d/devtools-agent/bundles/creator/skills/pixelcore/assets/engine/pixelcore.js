// @ts-check
// pixelcore — the one import for projects. Re-exports the public API of every engine module.
//
//   import { createApp, bakeScene, createDepthModel, buildPalette, rampFrom, font } from './engine/pixelcore.js';
//
// THE PRIMITIVES a builder composes any subject from (each works the same on any surface, any plane, any frame size):
//   surfaces    paint/form-*: SHAPE (which px) × FORM (which way they face, their own u, v: flat, a tilted plane, round,
//               relief, bevel, ridges, facets) × MATERIAL (ramp, a pattern laid in u, v, wear, occluder, light props)
//               → paintSurface(layer, shape, form, material)
//   things      paint/compose-*: a recipe of surfaces with seeded variation and level of detail (createRecipe,
//               stampSet: no two alike), receding fields of them (fieldOn), soft / hard masses (massRecipe)
//   light       gfx/material (receive, gloss, transl, reflect, unlit per px) · gfx/reflect (bakeReflection,
//               createReflection: a mirror about a row or a column) · bakeOcclusion (contact, crevice, plane onto
//               plane) · keyLight (the key from two angles) · areasFromEmitters (spill from what glows)
//   motion      live/field (createField: one displacement field many things read) · live/painted (createPart: art on
//               a pivot with a parent; createWarp: painted px moved by a field, one edge pinned) · life.attach ·
//               anim/motion (motionOf, motionFromSamples: motion described or fitted from observation) · createCycle
//               (any number of limbs) · createBodyStates (states for any body)
//   translate   world/blockout (validatePlan, blockoutScene: a plan of planes, shapes, forms, materials, light and
//               motion → a lit blockout) · form-likeness (regionSign, signLikeness: is this a copy of that)
//   any size    core/scale (setFrame, scaleOf: px written as at 640 × 360 follow the frame)
//
// Modules (import a module directly when you want a smaller dependency graph — they work standalone):
//   core/    loop (fixed 1/60 s) · scale (the frame unit: createScale, setFrame, scaleOf, unitOf, scaleTable) · period
//            (seamless-loop helpers) · rng (seeded, noise) · math (easing, colour, Oklab) · events · input (actions)
//   gfx/     renderer (deferred lighting pipeline, light-pass registry) · depth (depth model) · palette (ramps,
//            palette snap LUT) · pixelbuf (bake-time pixel surface; OCC_CAST: a solid that keeps its own light) ·
//            batch (per-frame pixel primitives) · governor
//            (AUTO quality) · gl (WebGL2 helpers, for custom passes) · lightenv (LightEnv field table; keyLight) ·
//            material (light props per px: materialId, the `mat` / `ao` bytes of PixelBuf; re-exported by pixelbuf) ·
//            reflect (bakeReflection, createReflection; re-exported by fxkit/plane) ·
//            arealight (area lights as point-light samples; createEmitterSwitch for baked emitters switched in play,
//            blendEnv for two LightEnvs; areasFromEmitters) · palette also has litRamp / mixRamps / airRamps (colours light and air make)
//            and paletteBudget (count a palette before the page runs) · passes/ (the built-in light passes and fx /
//            ui batches, picked below by name: for custom pipelines; cloudShadowLevel / cloudThreshold: the cloud
//            cookie of the key on the CPU)
//   world/   grid (ASCII mask) · bake (layered scene baker + surface fields, maskSurface / layerMask for any painted
//            mask) · camera (follow, paths, liveFromLayer / liveToLayer, wrapNear, loopPan) · entity · registry ·
//            stack (layerStack: n planes of depth, haze and fog in one call; haze 'day', the daylight key) · lanes
//            (walk between depth planes) · blockout (a scene plan → validatePlan, planStack, blockoutScene)
//   live/    the living-scene kits: core (one wind, disturbers, swing; planes: a kit on a background or fore layer,
//            createPlane / onPlane / createOffsetBatch; re-exports field: createField, fieldSum, fieldOf,
//            createDriver) · life (createLife: the manager, culling, light and spill caps, stats; attach: any kit
//            rides any kit) · bridge (events -> puffs, bursts, pushes) · foliage (blades, strands, fringe) · hang (span,
//            hanger, net) · lamps (state machine, kindle, spill, fixtures, daylight, tones from the palette) ·
//            critters · ambience · movers (rotor, drifter, bobber, cloud drift: what moves above and behind the play
//            band) · painted (createPainted: painted art moved inside its baked layer; liftArt, createRowDrift;
//            turnArt, createPart, createWarp) ·
//            rides (createDeck, createFloater, createSafeSpot: bodies that are walked on while they move)
//   fxkit/   simulated effects: collide (one collider over tilemap, rects, heightfields, water) · emitters (particle
//            presets, weather sheets, pour, jet, stepped pixel puffs) · water (spring surface, floatOn) · plane (a
//            perspective plane of marks to the horizon; rigid mode) · cells (falling-sand cells on the play layer)
//   paint/   the paint kit: content-free brushes for baked layers — whole-step ramp shading, quiet-zone / clump noise,
//            edge treatments from surface fields, masonry / plank / panel patterns, hanging strands / cables / roots,
//            min-distance scatter, tone-index plates (carve, beards, form shading), backdrop silhouettes, dither
//            seams, sprites stamped with haze + outline / rim / weathering, emissive windows / signs / embers, relief
//            normals (relief, shade, shape, block) + material texture for big masses, skies, veil tones, hue-safe air
//            mixes, reflections, tiled layers, calm big areas (softField, streakField), tone clocks for layers that
//            change colour over time, framing masses (frameRock / frameMember / frameRail / frameLeaves), key shade
//            baked into far layers (castKeyShade / paintKeyShade), fog banks, one-point rooms (createRoom), trees,
//            loop-safe events (staggerOn, stepFlicker), built structures with plane normals (buildWall, buildRoof,
//            buildDeck, buildTruss, buildHull, buildCanvas; wallOpenings: door voids and windows), a floor of heaps and
//            heaped mass as irregular heaps (heapFloor, heapMass; heapLobes / heapRow / paintHeap for your own masses),
//            round forms in bands that follow them (bandNormal), rock as cut facets (cliffFace), framing ink in two
//            or three unlit tones (inkRope, inkCoil, inkPost, inkChain, inkLeaves, inkForm), the key's edge baked
//            into far planes as a line or a lit plane (bakeRim), contact and crevice occlusion (bakeOcclusion);
//            form-* and compose-*: the surface primitives and recipes above (the painters named here are presets and
//            worked examples over them)
//   phys/    tilemap · mover (actors / solids, platformer feel; re-exports heightfield: ground at any angle) ·
//            platformer (slopes, slide, wall slide / jump, ladders, swimming; re-exports ride: lifts and moving
//            decks, pilot: a route autopilot and its route lint) · verlet (ropes, cloth, pendulum) · particles ·
//            triggers (boxesOverlap, createTriggers for pickups / checkpoints / zones, jumpArc; re-exported by mover)
//   anim/    spring · ik · chain · gait · rig (pose bank, sculpt grid) · creature (body frame, strands, flocks) ·
//            figure (createFigure) · actors (walk, loopPath, crowd, layer placement, loop life) · flight (wings, flight
//            paths) · gloss (glints) · shadow (contact / wall shadows) · sheet (pose sheets, actor boxes) · body
//            (createBiped, createQuadruped) · plan (createPlan: other bodies) · keys (createKeyLoop) · cloth
//            (createWaveCloth, ribbonDraw) · tiny (drawTiny) · readable (figureCheck, figureCheckLit on the lit frame,
//            ribbon and occlusion checks) · states (createHero: game states, a face, a cloth tail on a biped;
//            createStateBlend, createBodyStates for any body) · motion (motionOf, motionFromSamples)
//   ui/      ui (theme-driven kit; stampPanel / stampSlots bake lit panels) · font (bitmap fonts: exported as the
//            namespace `font`) · uimock (Node tests)
//   audio/   audio (buses, manifest, voices, trace; re-exports offline, score, sequencer, mix) · synth (procedural
//            recipes and loop beds) · looper · stream · offline (render a trace to WAV) · sequencer (music loops from
//            synth voices) · score (createScore / renderScore: sound on a film's clock) · mix (plug: deterministic summing)
//   app/     app (scene stack + loop wiring + URL params) · debug (page contract window.__px) · store · feel ·
//            headless (createNullRenderer for node-run.mjs; re-exported by app.js)
//
// Name clashes resolved here (every other name is exported once, from its own module):
//   * font.js exports draw / measure / wrap / … — use `font.draw(...)`; FONT_UI / FONT_BOLD / FONT_TINY / SYM are
//     also exported directly. `wrap` (no namespace) is core/math.js's numeric wrap.
//   * hexToLinear / hexToOklab / oklabToHex exist in core/math.js and gfx/palette.js (identical results);
//     the core/math.js ones are exported.
//   * DEPTH is the default depth model (gfx/depth.js), not the GLSL chunk of the same name.

// ---- core
export * from './core/loop.js';
export * from './core/scale.js';
export * from './core/period.js';
export * from './core/rng.js';
export * from './core/math.js';
export * from './core/events.js';
export * from './core/input.js';

// ---- gfx
export * from './gfx/renderer.js';
export * from './gfx/depth.js';
export * from './gfx/palette.js';
export * from './gfx/pixelbuf.js';
export * from './gfx/batch.js';
export * from './gfx/governor.js';
export * from './gfx/gl.js';
export * from './gfx/arealight.js';
export { envPeriod, envDrift, ditherNotice, DITHER_MAX } from './gfx/lightenv.js';
export { LIGHT_KIND, POINT_BUDGET, COMPOSITE_MODE } from './gfx/passes/composite.js';
export { FxBatch, FX_POINT_STRIDE } from './gfx/passes/fx.js';
export { UiBatch } from './gfx/passes/uipass.js';
export { objZByte, OBJ_ZB, createSunPass, cloudShadowLevel, cloudThreshold, castStride } from './gfx/passes/sun.js';
export { createGIPass, GI_TIERS } from './gfx/passes/gi.js';
export { createShaftsPass } from './gfx/passes/shafts.js';
export { createBloomPass } from './gfx/passes/bloom.js';

// ---- world
export * from './world/grid.js';
export * from './world/bake.js';
export * from './world/camera.js';
export * from './world/entity.js';
export * from './world/registry.js';
export * from './world/stack.js';
export * from './world/lanes.js';
export * from './world/blockout.js';

// ---- paint (the paint kit)
export * from './paint/index.js';

// ---- phys
export * from './phys/tilemap.js';
export * from './phys/mover.js';
export * from './phys/platformer.js';
export * from './phys/verlet.js';
export * from './phys/particles.js';

// ---- live (the living-scene kits) and fxkit (simulated effects)
export * from './live/core.js';
export * from './live/life.js';
export * from './live/bridge.js';
export * from './live/foliage.js';
export * from './live/hang.js';
export * from './live/lamps.js';
export * from './live/critters.js';
export * from './live/ambience.js';
export * from './live/movers.js';
export * from './live/painted.js';
export * from './live/rides.js';
export * from './fxkit/collide.js';
export * from './fxkit/emitters.js';
export * from './fxkit/water.js';
export * from './fxkit/plane.js';
export * from './fxkit/cells.js';

// ---- anim (spring, ik, chain, gait, rig, creature, figure, actors)
export * from './anim/index.js';

// ---- ui
export * from './ui/ui.js';
export * from './ui/uimock.js';
export * as font from './ui/font.js';
export { SYM, scaleFont, createTypewriter, stampText } from './ui/font.js';

// ---- audio
export * from './audio/audio.js';
export * from './audio/synth.js';
export * from './audio/looper.js';
export * from './audio/stream.js';

// ---- app
export * from './app/app.js';
export * from './app/debug.js';
export * from './app/store.js';
export * from './app/feel.js';

// ---- explicit picks for names that two modules define differently (explicit exports win over `export *`)
export { hexToLinear, hexToOklab, oklabToHex, wrap } from './core/math.js';
export { DEPTH } from './gfx/depth.js';
