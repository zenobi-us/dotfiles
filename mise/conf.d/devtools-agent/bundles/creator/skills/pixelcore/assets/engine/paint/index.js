// @ts-check
// paint/ — the PAINT KIT: content-free painting techniques for baked layers (PixelBuf + the baker's surface fields).
// Brushes take YOUR colours (ramps) and seeds; nothing here holds a palette, a material, a prop or a theme.
//
// THE SURFACE PRIMITIVES (compose any subject from these; the painters below are techniques, presets and examples):
//   form-shape     SHAPE: which px (rect, ellipse, poly, curve, profile, blob, lobes, any mask or layer; boolean ops,
//                  inset, edge treatments, distance fields)
//   form-frame     FORM: which way each px faces and its place ON the surface (flat, a tilted plane with or without a
//                  horizon, round, relief, bevel, a height field, ridges, facets)
//   form-material  MATERIAL: ramp + a pattern laid in the surface's own u, v (courses, boards, panels, tiles, scales,
//                  weave, clumps, streaks, cells, grain, marks) + wear + occluder + light props
//   form-surface   paintSurface(pb, shape, form, material): the three together, on any plane; paintSurfaces(list)
//   form-likeness  is this region a copy of that one (regionSign, signLikeness): position-, size- and mirror-free
//   compose-recipe a thing as a recipe of surfaces: seeded variation, level of detail, stampSet (no two alike)
//   compose-field  receding fields of things (fieldOn), soft / hard masses (massRecipe), tone by facing (facingPattern)
//              and the whole floor of masses to a horizon in one call, with the rows a row-driven kit reads (massField)
//
//   tone       whole-step ramp shading, steppers, atmospheric value compression per depth
//   noise      quiet zones / detail gates, clumps shaded as forms, warped distance classes, strata, coarse noise grids,
//              textureStep (material at three scales as one whole-step offset)
//   surface    edge treatments from surface fields: erosion, edge steps, depth falloff, relief depth, corner chips, growth
//              caps; reliefNormals (faceted normals so the key light models a big mass)
//   pattern    masonry, planks, panels / tiles (parametric, jittered), cracks, tone drift by patches
//   hang       strands, drips, cables, roots, clusters under undersides; wind / sway helpers for per-frame strands
//   scatter    min-distance scatter with density masks, cluster masks, placement along surface runs; varySet: many
//              instances of one recipe that never read as clones; scatterSurface: points ON a form, far to near
//   plate      tone-index canvas: carve openings, beards, form shading, despeckle, flush
//   backdrop   silhouettes for far planes: ridgelines, skylines, puff masses, crown bands, columns / ruins, cloud banks
//   dither     ordered / blue-noise thresholds, dithered seams between ramp steps, banded gradients
//   prop       sprites from primitives: stamp to any layer with haze, selective outline, directional rim, weathering
//   emissive   windows, glowing signs, embers / stars; emissive + constant-GI byte conventions
//   shape      tapered-blade fans, scalloped silhouette edges, masses of small marks, coatings that break by blocks
//   air        skies (banded gradient with a glow, cloud fields lit from one side, stars, light curtains, lit discs) and
//              veilTones: the palette entries a translucent / additive volume needs
//   water      reflections baked into wet ground / water (broken mirrored rows); tileLayer for layers that loop
//   calm       big calm areas that stay alive: large soft structure in 2–3 clean values (softField), rows of streaks
//              packed toward a horizon with a lit path (streakField)
//   clock      a baked layer that changes colour over time (dusk on a painted sky): tone-index keys + a dithered front
//   frame      framing masses at the picture's edges as shaped, lit forms: faceted rock, built members, railings,
//              pointed-leaf clusters (never round noise blobs)
//   tree       tall organic forms as lit masses: trunks (flare, lean, knees, limbs) and crowns of clumps at three scales
//   room       one-point perspective stage: a room / street / hall from a photo as receding planes with depth and
//              normals per px; a fan of beams from a near opening
//   build      built structures as lit forms: walls (front + side planes, door voids, windows, shutters, lit panes,
//              plank and eave shade), roofs (slope / pitched / hip, shingle or plank rows), plank decks, lattice trusses, hulls with strakes, sewn canvas (envelopes, sails, awnings) —
//              a plane normal on every px, material steps only, no painted shade
//   heapfloor   a floor of heaps seen from above (heapFloor: irregular heaps with shade in the valleys, or form 'scallop' =
//              rows of scallops; crestRows for moving marks on the crests); one heaped mass on a level base (heapMass)
//   heap       irregular heaps of unequal lobes shaded in bands that follow the form (heapLobes, heapRow, paintHeap):
//              the generator behind heapMass and heapFloor, for any heaped mass; lobeSpread measures a row's variety
//   cliff      rock as cut facets with cracks, ledges and one continuous lit flank (cliffFace); facetCell
//   ink        framing ink in two or three unlit tones: rope, coils, posts with caps, chain, leaf masses, an inner
//              form line inside any silhouette (inkRope, inkCoil, inkPost, inkChain, inkLeaves, inkForm)
//   rimbake    the key's edge on a background plane, baked: a rim line and a lit flank in flat steps on the silhouette
//              that faces the light (bakeRim), its distance map (edgeTowardLight), a layer's form numbers (bakeLightStats);
//              bakeOcclusion: contact / crevice shade from depth bytes, and a nearer plane's shade on the one behind
//              bakeCast: the cast shadow of any form on what stands behind it along the key, in one buffer (by depth
//              gap) or from a nearer plane (its silhouette thrown; light through its openings is what stays unshaded),
//              written as ao, as key shade (planes behind the play plane) or as tone
export * from './tone.js';
export * from './noise.js';
export * from './surface.js';
export * from './pattern.js';
export * from './hang.js';
export * from './scatter.js';
export * from './plate.js';
export * from './backdrop.js';
export * from './dither.js';
export * from './prop.js';
export * from './emissive.js';
export * from './shape.js';
export * from './air.js';
export * from './water.js';
export * from './calm.js';
export * from './clock.js';
export * from './frame.js';
export * from './tree.js';
export * from './room.js';
export * from './build.js';
export * from './heapfloor.js';
export * from './heap.js';
export * from './cliff.js';
export * from './ink.js';
export * from './rimbake.js';
export * from './form-shape.js';
export * from './form-frame.js';
export * from './form-material.js';
export * from './form-surface.js';
export * from './form-likeness.js';
export * from './compose-recipe.js';
export * from './compose-field.js';
