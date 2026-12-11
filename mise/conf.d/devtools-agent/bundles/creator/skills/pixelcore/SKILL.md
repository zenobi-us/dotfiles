---
name: pixelcore
description: "Builds pixel-art scenes, games, films and seamless loops, stills, posters, UI screens and animated characters that are lit, layered and alive, on a bundled zero-dependency WebGL2 engine. Works for any subject from whatever the user brings (words alone, a photo, a painting, pixel art, a sketch, a screenshot of their own game, a clip), at any frame size. Composes everything from general primitives: depth planes; surfaces with a shape, a form and a material; computed 2D light with shadows, occlusion, reflections, gloss, haze and glow; motion operators for any painted shape. Procedural, no sprite sheets. Ships Node scripts for planning from a reference, capture, timed look rounds and recording. Use when the user asks for pixel art, retro or 16-bit visuals, a 2D game, side-scroller, platformer or top-down game, a pixel animation, walk cycle or creature, a parallax scene, 2D lighting, a pixel GIF, loop or wallpaper, or a pixel menu or HUD, even with no engine named. Not for vector, 3D or photoreal art."
license: MIT
metadata:
  version: "0.2.0"
---

# pixelcore

A method and the machinery for lit, layered, living pixel art: a WebGL2 engine with deferred 2D light
(`assets/engine/`), a first page per deliverable (`assets/pages/`), Node scripts that plan, capture and check
(`scripts/`), references (`references/`) and a gallery (`assets/gallery/`). The engine is mechanism: it ships
no subject, palette or layout. You compose every work from primitives, from the user's brief. **The brief always wins**
over anything here. Paths are relative to this skill's folder (`${CLAUDE_SKILL_DIR}`), written `$S` in commands.

## What a frame is

A frame is a **stack of planes**. Each plane holds **surfaces**. A surface is three independent choices: a **shape**
(which px), a **form** (which way each px faces, and its place on the surface) and a **material** (what it is made of,
how it answers light). **Light operators** run over the stack and read only bytes, never what a thing is. **Motion
operators** move shapes over time. The lit frame is **snapped to a palette**. Every subject, at every frame size, from
every kind of input, is a composition of these six families. Think in them: "a pitched plane in overlapping courses,
glossy, casting, behind a warped drape that reads the scene's wind" can be built; a noun has to be looked up, and the
lookup fails for the thing nobody listed.

## The six families

| family | what it is | ask of any thing | engine side | read |
|---|---|---|---|---|
| PLANE | a layer: depth band, parallax, value range, haze share, detail level | how far; does it scroll; how dark may its darks go | `layerStack`, `bakeScene` | `references/primitives.md`, `references/scenes.md` |
| SHAPE | a mask from any source, its edge broken on purpose | what is its silhouette; where is it quiet | `shapePoly`, `shapeProfile`, `shapeBlob`, `shapeEdge` | `references/surfaces.md` |
| FORM | per px: surface coordinates `u, v`, a normal, a depth offset | where would light and shade sit; which way does it turn | `formFlat`, `formPlane`, `formRound`, `formRelief`, `formRidged` | `references/surfaces.md` |
| MATERIAL | a ramp, a pattern laid in `u, v`, wear, emission, cast, light props | what unit repeats; matte, glossy, lit through, mirroring, unlit | `patternOf`, `paintSurface`, `createRecipe`, `stampSet`, `fieldOn` | `references/surfaces.md` |
| LIGHT OPERATOR | one cause in the lit frame, with its own switch and debug view | which operators touch it; which does it cause | `keyLight`, `addLight`, `bakeOcclusion`, `bakeReflection`, `areasFromEmitters`, the env | `references/light.md` |
| MOTION OPERATOR | a way a painted shape changes with time | what moves it; with what phase; does its light follow | `createPart`, `createWarp`, `createField`, `motionOf`, `life.attach` | `references/motion.md` |

## The laws

1. **One art pixel = one internal pixel**, shown at whole-number scales. Resampling makes px of unequal size: it reads as a blurry upscale.
2. **No sprite sheets, no pre-drawn bitmaps.** A pasted image has its light painted in and no normals or depth: a sticker. References are measured, never used as textures.
3. **Light is computed, never painted.** Albedo is unlit mid-tone material in whole ramp steps. Painted shade is lit twice and ignores every lamp. The `light` view alone must show the picture's structure. Figures from the figure kit are the exception: their form tones are painted in albedo and they are flat in the `normal` and `light` views; judge them by the round's figure rows.
4. **Every surface has a shape, a form and a material.** A flat fill gives the light nothing to model: a cut-out, however good its colour. A mass over 2.5 % of the frame shows a lit and a shade side in the `light` view; a lone face gets relief, ridges or a second surface.
5. **Depth is planes.** Distinct depth bands, parallax, a value range and a haze share per plane; about 70 % calm, 30 % detail, and calm is never empty. Each plane behind the play plane holds 8 % or more of the frame (less is a strip), sky plus play plane 85 % at most, a near plane 10–20 % in 2–3 tones. Behind the play plane light is **rigid**: a function of the px's own layer position, never of the screen, and it still looks lit.
6. **Ramps and a palette that holds the colours light makes** (`mixRamps`, `litRamp`, `paletteBudget`): each material in a lamp's radius mixed up to the lamp's full strength, or the snap turns its pool into rings and foreign hues. A lamp's body is emissive 90–130 and `lights.dither` .02 at most; a lit window with no fixture is a `soft: true` light, intensity .3–.5 (`ref.mjs light 7`): a plain point light, what `addLight` and `createLamp` make, breaks its pool on a plain wall into hard bands no bloom setting moves (the pages soften a plan lamp on a pane).
7. **Clusters, not speckle.** Marks are 2 px or more; lone px stay under 1 % of the frame (stars, sparks, glints); no outlines on world art unless the user's style has them; texture follows structure. Noise blobs read as mould.
8. **Emissive accents are few, small and real lights**, each with something to land on; glow comes from bloom, never from a drawn halo.
9. **Motion in whole px, in held steps, from shared causes**, on a fixed 1/60 s tick; loops are pure functions of time and close to the byte: every period divides the loop, and a turning part takes whole frames per step. Sub-px motion shimmers; per-frame noise boils; uneven holds stutter; private sines read as machinery.
10. **Any size, deterministic.** Sizes are fractions of the frame or go through the Scale (`S.px(n)`: n as at a 360 px short side); line weights and the smallest marks stay whole px. Every person, animal and named prop, however incidental, reads by silhouette at 1×: a body plan at its size floor (14 px or more of THIS frame), acting, moving 2 px or more. Give each a row in the page's `boxes()`: without one no check measures it. Seeded rng, never `Math.random`.

## From any input to a plan

One pass for any input (`references/translate.md`). Write one row per visible thing: `PLANE | SHAPE | FORM | MATERIAL | LIGHT | MOTION`.

1. Squint for value: 3–5 bands become planes. 2. Trace each big silhouette as a box or outline in fractions of the
frame; note what overlaps what. 3. Name each form from where its light and shade sit. 4. Name each material by its
repeating unit and its response to light. 5. Find the key (direction, in front or behind), every local source, the
air, what reflects. 6. Say what moves, by which operator. 7. Choose the frame: the smallest thing that must read sets
a pixel floor, the floor and its share of the frame set the size. 8. Write the plan and the spec.

| input | the authority for | you supply |
|---|---|---|
| words only | what is in the frame (nouns → shapes, adjectives → materials and light, verbs → motion) | everything else, decided from the subject and written down |
| photo or painting | layout, key, colour mood, forms | pixel handling; perspective re-staged as planes; gradients as ramp steps |
| pixel-art reference | pixel size, ramp count, cluster size, edges | its painted light un-baked into albedo plus operators; your own subject |
| sketch or layout | placement and proportion (a line is a boundary, never an outline) | form, material, light, motion |
| the user's own game | everything visible: grid, palette, camera, conventions | only what is new; match it before any default here |
| clip or GIF | motion: phase order, relative amplitude, what follows what | absolute speed, design |

**No reference image or image generator is required.** With words alone the spec and the plan are the target.
`refkit.mjs plan` turns a picture (a first guess, to correct) or a filled brief into `plan.json`; the
deliverable's page shows it lit.

## The frame spec

Fill every line with numbers into `DECISIONS.md` before code. `round.mjs` reads the FIRST WORD of two of its lines:
Deliverable (the kind) and Anchor (`none`, a gallery name or an image path).

```
FRAME      W×H and why (the smallest thing that must read: … px, … of the short side); output scale; camera and view
OPENING VIEW  a game, or a scene larger than the frame: what the first view holds; the plan's start
INPUT      what the user brought, what each is the authority for, what is dropped as accident
PLANES     per plane: what is on it, value range, haze share, detail; which holds the darkest dark and the lightest light
SHAPES     the 6–20 masses as boxes or outlines in fractions; edge treatment; which recur (→ recipes)
FORMS      per mass: flat | plane (pitch, yaw, horizon) | round | relief, + ridged or facet
MATERIALS  per mass: ramp; repeating unit, its size as a share of the short side, its direction; response; cast
LIGHT      key (azimuth, elevation, behind?, colour); fill near / far; each lamp and what it lands on; air; reflections; contact
MOTION     a still: none: still. Else per plane at least one mover: thing → operator → driver → period and amplitude; loop length
PALETTE    ramps dark → light, the mixed ramps light needs, the count (≤ 256), the accent and how rare it is
FORMAT     deliverable, length, files, budget · BANNED: what this build will not do or copy · QA: 3–8 regions, the target
A character writes VIEWS, CELLS, PARTS, LOOPS in place of PLANES to LIGHT.
```

Then audit it: **would I write this exact spec for any similar prompt?** If yes, push the silhouettes, the materials'
units, the palette and the motion toward this subject's own world. Decide an open axis from the subject's materials,
place and light, and say it: one direction, not many.

## Start

```sh
S=<absolute path of this skill's folder>
node $S/scripts/round.mjs --start --budget 45 --kind still  # the clock, before anything else (min); prints the kind's route
node $S/scripts/selftest.mjs  # once per machine: Node ≥ 22, Chrome, WebGL2, ffmpeg (optional)
node $S/scripts/new-project.mjs my-work --kind still --size 480x270  # the kind's first page as main.js; ANY WxH and aspect
cd my-work && export PX_PORT=<the port it printed>  # use it for every script; run round.mjs from this folder
node $S/scripts/serve.mjs --port $PX_PORT --detach  # safe to run twice
node $S/scripts/refkit.mjs plan ref/input.png --size 480x270 --out plan.json --sheet shots/plan.png  # a picture; words only: plan --template > brief.json, fill it, plan --brief brief.json --out plan.json
```

`new-project.mjs --kind` copies the kind's page from `assets/pages/` with `DECISIONS.md` and, where the page reads one,
a template `plan.json`: `main.js` runs at once; without `--kind`, the grey demo of `assets/starter/`.
Keep the user's brief file untouched.
Read only what your row names: `node $S/scripts/ref.mjs --route <kind>` prints it. Everything else in `references/` is look-up: one section, when a NEXT block, a warning or a look item names it (`ref.mjs light 14`).

| deliverable (`--kind`) | page | read before the plan | read while building | not for this deliverable |
|---|---|---|---|---|
| still (poster) | `still.js` | references/translate.md §7, references/primitives.md §3, §4 | references/surfaces.md §1, §3, §6, references/primitives.md §8, references/light.md §3, §14, §21, references/formats.md §4; a person or an animal in the plan: references/characters.md §0 (own text) | MOTION (write `none: still`); workflow step 7; the Motion check; `rigid.mjs`; sound |
| loop, film | `loop.js` | references/translate.md §7, references/primitives.md §3, §4 | references/surfaces.md §1, §3, §6, references/primitives.md §8, references/light.md §3, §14, §21, references/motion.md §3, references/formats.md §5; a person or an animal: references/characters.md §0 (own text) | sound unless the brief asks for it; movers on planes under 8 % of the frame |
| game | `game.js` | references/translate.md §7, references/primitives.md §3, §4 | references/surfaces.md §1, §3, §6, references/primitives.md §8, references/light.md §3, §14, §21, references/motion.md §3, references/life.md §1, references/formats.md §3, references/translate.md §8.1; a person or an animal: references/characters.md §0 (own text) | the seam check |
| character (sheet) | `character.js` | references/characters.md §0, §1 (§0: own text) | the body, ONE of references/characters.md §0.4, §0.7, §16; then references/characters.md §19, §0.6, references/motion.md §7, references/formats.md §6 | `plan.json`, the blockout and the test strip; the spec lines PLANES to LIGHT; `rigid.mjs`; `look.mjs`; regions; the `light` view |
| ui | `ui.js` | references/formats.md §7 | a new backdrop: the still row | planes, light and motion beyond the backdrop |

Read references, not engine source, except the header comment of a module you are about to call (it lists every
option). Every script has `--help` and exits non-zero on failure (3 = the page threw).

## Workflow

Decide, block out, light, move, then look. Never polish a frame whose big shapes or light are wrong.

1. **Clock** (`round.mjs --start`). 2. **Decompose** the input and write the **spec** and the **plan** (`plan-check` clean; its `PLAN:` lines are the frame's first faults).
3. **First version**: the kind's page shows the plan lit; masses, value order and key match at 1× (masses are judged on `prelut`).
4. **Test strip** (a scene): that frame in the `albedo`, `normal`, `light` and `occluder` views, the first command below. Fix here; every later surface inherits it.
5. **Forms and materials**, biggest region first. 6. **Light, one operator at a time**: key → fill → lamps → cast and contact → air → reflections → bloom → snap.
7. **Motion** (loop, film, game): at least one mover per plane, one wind. 8. **Look rounds** with `regions` until `CAPTURE NOW`.
9. **Capture once, check, `round.mjs --handover`, then honest notes**: its line first, then what was made, the numbers that matter, what falls short and what was not verified.

```sh
node $S/scripts/shot.mjs index.html --out shots/first.png --view final,prelut,albedo,normal,light,occluder --scale 2  # the first look (a game: --step 60)
node $S/scripts/round.mjs  # after every 2–3 changes, from the first lit frame on
node $S/scripts/round.mjs --note "…" "…" "…"  # the 3 biggest differences, biggest first, as "problem -> change"
node $S/scripts/round.mjs --complete  # once: what the route's COMPLETE line says holds (--undo takes it back)
node $S/scripts/round.mjs --look  # the look list; --tick <id> "what shows it" (--na "why")
node $S/scripts/round.mjs --handover  # the only way to hand over
```

`round.mjs` (1 s) sheets the frame and its views with 4× crops, measures them, ends with ONE block `== NEXT
(verdict) ==`: LOOK, READ (at first), DO, LEVER, LIST (later), TIME. Read it whole, do it; a warning ending in `[advice]` holds nothing open.
Verdicts: `NOT DONE` (it names what is open), then `CAPTURE NOW` (80 %, earlier for a long capture; time one with
`record.mjs … --dry-estimate`) or `OVER BUDGET`.
**Hand over only through `round.mjs --handover`.** From the capture mark on it answers `HAND OVER: OK`; before it, `REFUSED`, with the minutes unspent and what is open. The budget is the user's: "it works", "the checks pass" and "the advice does not fit" release nothing. A lever that does not apply: `--done <lever> --na "why"`, then the next one. To stop early all the same: `--handover --early "why"` (the user's words when they asked for speed). The line it prints is the first line of your notes and of your last message. A capture made before `OK` is a safety copy.
With no budget given: 45 min for a still or UI screen, 90 for a loop, film or small game (say so).

| milestone | share | 30 min | 45 min | 90 min |
|---|---|---|---|---|
| read, decompose, spec, plan | ≤ 15 % | 5 | 7 | 13 |
| first working version (blockout lit, test strip proven; a game plays) | by 35–45 % | 11–13 | 16–20 | 32–40 |
| look rounds by region (`round.mjs` every 3–8 min) | until 80 % | to 24 | to 36 | to 72 |
| capture, checks, notes | last 20 % | 24–30 | 36–45 | 72–90 |

## Pick an anchor

Optional, and only when named: with `Anchor: none` a round judges the frame against the spec and the plan. The user's
picture (`round.mjs --anchor ref/theirs.png`) sets subject, layout and key, and style is judged against the closest
engine render (`--style <name>`). With words alone a gallery frame may serve as a STYLE anchor for the one property
the work needs most; take the property, never the subject. `--key <name>` adds a mood key (`references/gallery.md` §2).

| the frame needs most | `--anchor` |
|---|---|
| many planes read through haze; big masses under a key | `daylight-fog-layers` |
| pools of local light on large surfaces, with no rings | `warm-interior-lamplight` |
| form held inside deep shade; one pool in darkness | `dark-cave-single-warm-light` |
| one emitter lighting its surroundings in cool air | `cave-haze-hanging-lantern` |
| many small emitters, each a real light | `cave-village-warm-windows` |
| a tall frame; a column of light | `vertical-shaft-light-column` |
| one large lit figure; a strong emitter low in the frame | `arena-creature-emitter` (detail: `creature-closeup`) |
| a figure or model sheet on a plain ground | none: each view is judged by itself (`--key sheet`) |
| UI over a scene | `ui-menu-over-scene` |

## Quality levers

What separates a lit, material frame from a flat one; each round's differences map to one (`references/style.md` §16).

1. **Judge material, not only tone**: at 4×, without the brief, say what each large surface is made of (`refkit.mjs regions` measures it per region and names the primitive that moves each).
2. **Nothing is stamped twice**: never rows of one shape. What recurs is a recipe with a new variation per instance (`stampSet`, `objectSpread`), silhouette first; a field that recedes is `fieldOn`.
3. **A pitched plane is drawn tilted** (`formPlane`, the pattern in its `u, v`): face-on, sloping courses read as upright boards.
4. **A reflective surface shows what is above it**: `reflect` + `bakeReflection` of each plane + low `receive` + `gloss`; without them a liquid is a painted band.
5. **Things touch**: `bakeOcclusion` after painting. **Light has causes**: `keyLight` sets the fields that must agree; emitters spill (`areasFromEmitters`); the rim is a lit plane (`rim: { plane: true }`); a big mass under a low key is `occ: OCC_CAST`; back walls and fronts are `occ 0`.
6. **Painters named after things** (`cliffFace`, `buildRoof`, `heapFloor`, `createRoom`) are presets and worked examples: when one reads wrong, compose the thing from the primitives.
7. **Figures are a body plan chosen by the body's properties, at size, acting**: `references/characters.md` (Start here; bystanders act (§6.4)); things that carry figures: `references/life.md` (painted bodies and rides §2.1).

## Which reference to read

By family: the table above. By question (`ref.mjs <file>` lists a file's sections):

| question | read |
|---|---|
| which primitive; a thing with no helper (§11); sizes at another frame; far things | `references/primitives.md` |
| any input to a plan, a blockout, region checks; when to stop | `references/translate.md` |
| ready-made living things: sway, hang, flee, weather, liquid surfaces, far movers | `references/life.md` |
| bodies, rigs, gaits, cloth (wave cloth §20), views, model sheets, figures read at 1× | `references/characters.md` |
| the look's rules with reasons; common misses and their fixes | `references/style.md` |
| time plan, look rounds, the look list, levers, a critic | `references/process.md` |
| format and size; game, loop, film, UI; recording | `references/formats.md` |
| API by module, the page contract, URL parameters, input, extending, a hang | `references/framework.md` |
| what can be measured, per operator and per region | `references/checks.md` |
| references measured or generated; anchors; sound | `references/references.md`, `references/gallery.md`, `references/sound.md` |

## Check the frame

Look first, at the size it ships and at 4×; numbers last.

- **Planes**: `--view depth` shows distinct bands; value order holds when squinting; `rigid.mjs index.html` passes on anything that scrolls.
- **Shapes**: no ruled or repeated silhouette (the round's repetition row; `refkit.mjs objects` finds px-for-px copies only).
- **Forms**: `--view normal` reads without colour; every large mass shows a lit side and a shade side under the key alone.
- **Materials**: `--view albedo` is flat mid-tone with no painted light; each region at 4× reads as its material (`regions --sheet`); `--view material` shows the responses.
- **Light**: `--view light` shows the structure by itself; `shadow`, `occlusion`, `fog` (each plane's haze share), `bloom` each show their operator; no rings or bands (`prelut` against `final`); every emitter lights something.
- **Motion** (loop, film, game): every plane has a mover; `record.mjs … --check` reports no seam and an even cadence; whole px; a loop is byte-identical at t = 0 and t = T. Boil is read on the motion map.
- **Frame**: `shot.mjs … --strict` prints 0 console errors, 0 exceptions, 0 failed requests, 0 GL errors; whole-number output scale; the same seed and time give the same bytes; captured at its own size.

```sh
node $S/scripts/shot.mjs index.html --out shots/boot.png --t 0 --strict  # the error check; a still: twice, to two files, then cmp
node $S/scripts/record.mjs index.html --out shots/chk.mp4 --seconds 8 --check  # seam verdict and motion measures, no video kept
node $S/scripts/record.mjs index.html --out out/loop.mp4 --seconds 8 --fps 25 --gif --twice --motion  # once, at CAPTURE NOW (25 fps: even GIF delays)
node $S/scripts/look.mjs shots/rounds/r09/final.png --ref ref/input.png  # style metrics; on a round's final.png also LIGHT BY PLANE, from its views
```

**Checks are a floor.** A frame can pass every band and still be wrong; when one that matches its target fails a band,
the band is wrong for this subject: explain the gap.

## Gotchas

- Depth z ≥ 0.97 is unlit sky. `env.frame` flattens everything nearer than z 0.18 to one colour (a deliberate silhouette only): near shapes are lit form at z 0.18–0.28, or ink in 2–3 unlit tones (the `ink*` painters, `shade`, `facingPattern`; an `unlit` material ignores its form).
- Inside a bake the nearer paint wins whatever the order; `fieldOn` paints OVER what is there (lay it first). A brush's material is sticky: `paintSurface` resets it, your own `pb.brush({ mat })` does not.
- A scene module that builds kits at top level calls `setFrame(w, h)` first; a number you pass is px of YOUR frame.
- 32 material rows and 256 palette colours per page: past either the page throws when it loads (`plan-check` warns). A colour in a brief is a number or `"#rrggbb"` text; in `plan.json` it is a NUMBER; a light's `color` is linear rgb (`hexToLinear(0x…)`). In a plan `cast: 'slab'` is for ground seen in section only: a slab's face is in its own shadow.
- Painted parts and warps change layer px: call `.remove()` on each before a world is rebuilt (a seek, a scene switch).
- fx drawn with `lit: true` vanish in the dark; a mark that must read takes `lit: false`.
- A UI's rounds and shots keep the UI, a game's come after `--step 60`; a recording has no UI without `--hud`. A page that hangs: `node $S/scripts/node-run.mjs main.js`.
