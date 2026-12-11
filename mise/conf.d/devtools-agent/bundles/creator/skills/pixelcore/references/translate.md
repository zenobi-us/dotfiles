# Translate: from any input to planes, shapes, forms, materials, light and motion

**Read this when:** you start any work, whatever the user brought (words only, a photo, a painting, pixel art, a rough
sketch, a screenshot of their own game, a clip, or only a subject); the reference has perspective, gradients or
detail the engine does not draw as such; a render matches its reference in tone and still reads as the wrong thing;
you cannot tell when to stop comparing.

**Contents:** [1 One method](#1-one-method) · [2 What each input is the authority for](#2-what-each-input-is-the-authority-for) ·
[3 The decomposition pass](#3-the-decomposition-pass) · [4 Choosing the frame](#4-choosing-the-frame) ·
[5 Perspective becomes planes](#5-perspective-becomes-planes) · [6 Intent or accident](#6-intent-or-accident) ·
[7 The plan](#7-the-plan) · [8 The blockout](#8-the-blockout) (8.1 For a game) · [9 Compare by region and by material](#9-compare-by-region-and-by-material) ·
[10 Decision points](#10-decision-points) · [11 When to stop](#11-when-to-stop) ·
[12 Three decompositions](#12-three-decompositions)

Commands assume `S=<skill folder>`. Tools: `scripts/refkit.mjs` (`plan`, `plan-check`, `regions`, `objects`,
`figure`, and the measuring commands), `assets/engine/world/blockout.js`. The six families a plan is written in are in
`references/primitives.md`.

## 1. One method

Every input goes through the same pass and comes out as the same thing: a **plan**, written in fractions of the frame,
that names planes, the shapes on each, the form and material of each shape, the light, and what moves. The plan
loads as a **blockout** (the composition at the right size in flat masses with simple forms and the lights placed),
which you then refine shape by shape with the surface primitives, compare **region by region**, and finish in look
rounds.

The reason for one method: a builder who works straight from an image copies its surface (tones, a silhouette or
two) and loses its structure (which planes, which forms, where the light is); a builder who works straight from words
defaults to what the gallery shows. Writing rows of primitives first forces every thing in the frame to have a
plane, a form, a material and a light before any of it is painted.

**No reference image is ever required.** With words alone, the plan and the frame spec are the target, and every
check that would compare with a picture compares with the plan instead.

## 2. What each input is the authority for

| input | the authority for | you supply | traps |
|---|---|---|---|
| words only | what is in the frame: nouns become shapes, adjectives become materials and light, verbs become motion | everything else, decided from the subject's own materials, place and light, and written down | defaulting to subjects, palettes or layouts the gallery happens to show |
| a photo or a painting | layout, the key's direction and colour, colour mood, the forms of the masses | pixel handling; perspective re-staged as planes (§5); gradients as ramp steps; detail as marks of 2 px or more | tracing it; using it as a texture; keeping its lens accidents (§6) |
| a pixel-art reference | pixel size, ramp count, cluster size, edge handling, how much is outline | un-baking its painted light into albedo plus operators; your own subject | copying its sprites; mixing its grid with yours |
| a sketch or a layout | placement and proportion | form, material, light, motion; a drawn line is a shape boundary, never an outline to render | rendering the lines; reading hatching as texture |
| a screenshot of the user's own game | everything visible: grid, palette, plane count, camera, conventions, UI metrics | only what is new; match it before any default of this skill | "improving" their look; changing their frame size |
| a clip or a GIF | motion: phase order, relative amplitude, what follows what (`references/motion.md`, Timing from observation) | absolute speed, design | copying frames |
| a picture from an image generator | as a photo or painting (or as pixel art, if it is on a true grid) | the same | trusting its "pixels": most are not on a grid (`refkit grid` says) |
| several inputs that disagree | each for the property it was given for; the user's own words over all of them | a line in the spec saying which input wins for what | averaging them |

Precedence, said once: the user's explicit words > the user's own game or style > the reference picture > this
skill's laws > any example or gallery frame > metrics.

A picture made with an image generator (`references/references.md` §3) enters this table as a painting. Without
one, do not look for a substitute: the plan is the target.

## 3. The decomposition pass

One pass, the same for every input. Write ONE ROW PER VISIBLE THING:

`PLANE | SHAPE | FORM | MATERIAL | LIGHT it takes or gives | MOTION`

1. **Squint for value.** Three to five value bands become the planes. Note each band's darkest and lightest tone
   (0–100) and which band holds the frame's darkest dark and lightest light. Measured: `refkit stats <img>`.
2. **Trace each big silhouette as a box or a short outline, in fractions of the frame.** Six to twenty masses. Note
   what overlaps what: that is the depth order, and it is the only depth a flat picture gives you for free.
3. **Name each mass's form from where its light and shade sit.** One tone across it: face-on. A tone that changes
   steadily across it, or edges that converge, or marks that get closer together: a tilted plane (which way does it
   face? where would its lines meet?). A lit side, a body and a shade side with a soft turn: round. Irregular
   patches of light and shade: relief. Repeating lit and shaded stripes: ridged.
4. **Name each material by its repeating unit and its response.** What unit repeats, how large is it against the
   frame, which way does it run? Does the surface show highlights in the light's colour (gloss), show what is across
   from it (reflection), glow from behind (translucent), glow by itself (emissive), or none (matte)?
5. **Find the light.** The key's direction from the shadows and the lit sides (is it in front of the scene or behind
   it?); its colour from a lit neutral; the shade's depth near and far; every local source and what it lands on; what
   the air does (haze by depth, beams); what reflects, about which line.
6. **Say what would move, and by which operator** (`references/motion.md`): what gives to air, what flows, what
   turns, what cycles, what flickers. A still input says nothing about motion: decide it from what each thing is
   made of and how it is held.
7. **Choose the frame** (§4).
8. **Write the plan** (§7) and the frame spec (SKILL.md, The frame spec).

From words only, steps 1–5 are decisions, not readings: make them the same way, in the same order, and write each
down with its reason. `refkit plan --template` prints the eleven questions to answer.

**Rule: the row is about properties, not names.** "Far ridge, relief, clumps at a fiftieth of the short side, matte,
takes haze, still" can be built at any size. "Mountains" cannot be built at all until someone turns it into that row.

## 4. Choosing the frame

The internal size is a design decision made per work; pixel art cannot be cropped closer or resampled afterwards.

1. **Take the aspect from the deliverable** (the user's screen, the platform, the reference's own shape). Any aspect
   works, portrait and square included.
2. **Find the smallest thing that must read** and its pixel floor: a pattern cell, a ridge or a facet 3 px; a part of
   a recurring object 3 px; a joint or an eye 1 px; a line of text its font's height; a figure that must act about 14
   px, a game's hero about 24 (`FIGURE_MIN_H`).
3. **Shorter side ≥ floor ÷ the share of the frame that thing takes.** A thing that must show a 3 px cell and spans a
   fiftieth of the short side needs 150 px or more.
4. **Then take the smallest size that satisfies it** and still shows at a whole-number scale on the target (a 1080 px
   output: 180, 216, 270, 360 or 540 high). Fewer px is more style and less work per frame; more px is more detail to
   keep consistent. The user's own game, or a pixel reference with a clear grid (`refkit grid <img>` prints its
   native size), decides this outright.

`node $S/scripts/new-project.mjs <dir> --size WxH`. Everything after this is written as fractions of the frame or
through the Scale (`references/primitives.md`, Sizes that scale), so a later change of size is one number, with the
floors re-checked.

**What must read at 1×.** Each person, animal and named prop is told by its silhouette at 1×, with no label: a
figure is a body plan at or above its size floor, doing something, and what moves travels 2 px or more. The parts
of one object are sized from ONE unit and parts that close on each other add up (§7: the sizes, and the way out when
an opening must show more than it can): parts sized one by one read as a cutaway.

## 5. Perspective becomes planes

The engine has no perspective camera. A reference drawn in perspective is re-staged, and three devices carry the
depth:

| in the reference | becomes | primitive |
|---|---|---|
| things farther away are smaller, paler, bluer, less detailed | planes, each with a size class, a value range, a haze share and a detail level | `layerStack`, `plane.detail`, `stack.tone` |
| a ground, a floor, a ceiling or a liquid running to a horizon | one surface whose rows converge | `formPlane({ horizon })`; things on it by `fieldOn` or `scatterSurface` (they shrink by `k`) |
| a wall running into the depth | one surface whose columns converge | `formPlane({ vanish: [x, y] })` |
| the top and side of a box seen from above | two more surfaces with oblique axes | `formPlane({ axes, normal })` |
| a room seen down its length | five surfaces meeting at one point | `createRoom`, `room.form(surf)` |
| a camera that moves into the scene | not available: parallax trucks and cranes only | `createPathCamera`; a cut for a change of distance |

Decide the eye line first (the horizon's y as a fraction of the frame): every converging surface shares it. A
top-down or three-quarter view is the same method with the ground as the face-on plane and upright things as pitched
or oblique surfaces; nothing in the engine assumes a side view. Depth still orders the paint: a ground seen from
above or running to a horizon lies BEHIND what stands on it, so it is a backdrop at `Z.WALL` with `occ: 0` and the
things on it are nearer (`references/primitives.md` §4); at the side view's `Z.SURFACE` it hides them with no warning.

## 6. Intent or accident

Before copying a property of an input, decide whether its maker meant it.

| in the input | usually | do |
|---|---|---|
| blur, grain, compression blocks, lens distortion, vignette | accident of the medium | drop |
| a watermark, a caption, an app's own chrome, a cursor | not part of the picture | drop (list them in the spec's BANNED line) |
| blown highlights, crushed blacks | accident of exposure | restore the range: the palette needs both ends |
| one hue over everything | sometimes the mood, sometimes the camera | ask the brief's adjectives; if they do not ask for it, keep the materials' own colours and put the hue in the light |
| an exact repeat of an object | in pixel art often a tile, in a photo a real duplicate | in a game's tile set keep it; anywhere else vary it (`references/surfaces.md`, Recipes) |
| outlines | a style choice in pixel art and sketches | keep only if the user's style has them; a sketch's lines are boundaries |
| painted shadows and highlights | how a still shows light | move them out of the albedo into the key, the fill and the lamps |

List what you drop in the frame spec, so a later round does not "fix" the render toward it.

## 7. The plan

A plan is plain JSON: places and boxes are fractions of the scene box, lengths (`cell`, `period`, `amp`, `radius`)
are fractions of the frame's shorter side, angles are degrees.

```sh
node $S/scripts/refkit.mjs plan ref/input.png --size 480x270 --out plan.json --sheet shots/plan.png
node $S/scripts/refkit.mjs plan --template --size 270x480 > brief.json  # from words: fill it in (a game: add --kind game)
node $S/scripts/refkit.mjs plan --brief brief.json --out plan.json --sheet shots/plan.png
node $S/scripts/refkit.mjs plan-check plan.json  # missing: / invalid: / contradiction: / PLAN:
```

- **`PLAN:` lines are the frame's first faults.** `plan` and `plan-check` print them after the problems (the exit
  code stays), each with the section to read: the planes' shares of the first view, ground in section over 12 % of
  it, a fill near black, two motion rows on one shape, a figure under its height, a named region outside the first
  view, an `emis` under 2, a lamp on a caster. Clear them, or write in the spec why one stays (a region that is a
  later screen of a level).
- **From a picture, the plan is a first pass of guesses**: it is weakest on photographs, interiors,
  small lamps, dim or broken reflections and patterns (read from mark size alone). Open the
  `--sheet` and fix every row against §3 before going on.
- **From words, the plan is your answers with every default made explicit**: a brief entry is loose (`form:
  'plane'`, `pattern: 'courses'`, `moves: 'warp'`), the plan it becomes is exact, and the template's `_fields` block
  says what every entry may hold. **A colour in a brief is a number or `"#rrggbb"` text** (JSON has no `0x…`);
  `plan.json` holds numbers only.
- **What a shape casts** when the brief does not say: a mass on the play plane or in front of it keeps its own
  light and throws a shadow as long as its own body runs along the light, up to the frame's cap (`cast: 'form'`,
  `light.md` §22; a roof over an open side: `occ: OCC_COVER`), or `'none'` when a lamp of the brief stands on it (a
  caster shuts its lamp in: a small hard pool on a dark face); a cast you write is kept. A
  surface that runs to a `horizon` casts nothing, so shadows land on it; a light source and an opening never block
  light. `cast: 'slab'` is only for ground or a ledge seen in SECTION: a slab's face sits in its own shadow under its
  lit top, so anything seen from its front goes dark.
- **The shade is a tone.** `light.fill.near / far` say how light the shade LOOKS (0..1), not `env.ambient`: 0.2 is
  an ambient of 0.03, near black; 0.4 one of 0.13. A brief that names no fill gets 0.4 / 0.5.
- **One motion row per shape and op.** `moves` on a shape is shorthand for one row; a `motion` row for the same
  shape and op merges with it, the row's fields winning. Two such rows are a `contradiction:`.
- **A person or an animal is a box with `figure: true`**, as tall as the figure: it casts nothing and is baked as a
  flat stand-in until a figure from the figure kit draws there.
- **The parts of one object share ONE unit**, a figure's height H where there is one (an opening it walks through:
  about 1.3 H tall, half that wide), and parts that close on each other add up (the leaves together as wide as the
  opening they shut). To show more through an opening than its true size allows, move the camera in or widen the
  whole object, never the hole alone.
- **A scene larger than the frame has a first view**: the frame centred on `start: [x, y]` (a game: where the hero
  stands; default: the left end, at the foot). The blockout and the sheet show that view (a white box in the
  sheet's plan cell; `--cam <x>`, the camera's left edge in scene px, moves it).
- **A pattern's `cell` is one number:** the unit's short side (a board's width, a course's height) as a share of
  the frame's shorter side.
- A picture's plan is `tones: 'seen'`: haze and light are in its tones already, so it loads with no depth fog.

```js
// translate: a brief (only an example: words only, "a glazed pump hall on a terraced slope at midday")
const BRIEF = { size: SIZE, scene: [1, 1], planes: ['mid', 'far'], backdrop: true,
  shapes: [
    { id: 'sky', plane: 'sky', box: [0, 0, 1, 0.6], tone: 0x9ec4e0, form: 'flat' },
    { id: 'ridge', plane: 'far', outline: [[0, 0.44], [0.3, 0.28], [0.62, 0.38], [1, 0.26], [1, 0.62], [0, 0.62]], tone: 0x7c8ea0, form: 'relief' },
    { id: 'slope', plane: 'mid', box: [0, 0.5, 1, 0.5], tone: 0x6c8a4c, form: { kind: 'plane', pitch: 55, ridged: { along: 'u', period: 0.06, profile: 'step' } } },
    { id: 'hall', plane: 'play', box: [0.3, 0.42, 0.4, 0.36], tone: 0xb8d4d0, form: 'flat', pattern: { kind: 'panels', cell: 0.06 }, transl: 0.5, reflect: 0.3 },
    { id: 'ground', plane: 'play', box: [0, 0.78, 1, 0.22], tone: 0x5a4a38, form: { kind: 'plane', pitch: 60, horizon: 0.5 }, pattern: 'courses' },
    { id: 'vine', plane: 'fore', box: [0, 0, 0.16, 0.7], tone: 0x1c2a1c, form: 'relief', edge: { kind: 'scallop', amp: 0.02, cell: 0.06 }, moves: 'warp' },
  ],
  light: { key: { azimuth: 70, elevation: 55, color: 0xfff4dc, intensity: 1.2 }, fill: { near: 0.4, far: 0.5 }, haze: { color: 0xb8cce0, from: 0.15, to: 0.6 } },
  regions: [{ name: 'hall', box: [0.3, 0.42, 0.4, 0.36], shape: 'hall' }] };
const plan = planFromBrief(BRIEF, { size: SIZE });  // what `refkit plan --brief` does
const problems = validatePlan(plan);  // what `refkit plan-check` prints; [] = it loads
```

`plan.json` holds the same fields made exact (the header of `assets/engine/world/blockout.js` lists them). `planes [{ name, depth, value: [lo, hi] }]`: depth 0 is the play plane, up to 1 behind it, below 0 in front;
`sky` is the open backdrop. `group` marks shapes that are instances of one kind of object: the checks look for
twins inside it. A `role: 'light'` shape with no `emis` glows at 110; `emis` is a byte, 0 to 255, never a share
(0.8 glows at nothing; a light's body is 90 to 130). Name a region on every face over 2.5 % of the frame
that must read: each is judged by itself, on its own shape's px. `regions [{ name, box, shape?, L?, expect? }]` are judged against what the plan's light
gives their material: `L: [lo, hi]` (Oklab L × 100) is a region's own tone band when it is meant darker or lighter
than that, `expect: 'shade'` says it is meant to lie in cast shadow, and a lamp-lit region passes only when
`light.lamps` holds the lamp. `key.azimuth` is the screen angle the light comes FROM (0 = the right, 90 = above,
180 = the left); `elevation` 0 grazes the picture plane (long shadows), 90 is straight at the
fronts (flat); `behind: true` puts it behind the scene.

## 8. The blockout

```js
// translate: the blockout
const B = blockoutScene(plan, { view: SIZE, paint });  // both from './engine/pixelcore.js' (or './engine/world/blockout.js')
registerPalette('plan', buildPalette({ colors: B.colors }));  // the plan's colours, the sky's tones, what the key, each lamp and the two together make of each material
const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view: SIZE, size: B.size, seed: B.seed });
const env = B.stack.apply({ ...B.env, palette: 'plan' });  // fog per plane + the plan's key, fill and sky
// frame: for (const l of B.lamps) r.addLight({ x: l.x, y: l.y, radius: l.radius, color: hexToLinear(l.color), kind: 'point' });
// B.mirrors, B.motion, B.regions and B.figures come back in px: the reflections to bake, the operators to attach,
// the boxes to compare, where each figure goes
```

`paint` is `{ shapeOf, formOf, materialOf, paintSurface }` from `./engine/pixelcore.js`; without it every shape is a
flat fill in its body tone with one normal per form kind, which is the better first look at masses and light
(`refkit plan … --blockout out.png` renders that in Node with no browser, and so does the `--sheet`; `--forms` paints
through the primitives instead, patterns included). What the first frame gets without being asked:

- **The palette of the first frame, `B.colors`**: the plan's colours, the sky's tones and, per lit material, what
  the light makes of it: its tones under the fill, under the key at every level and, inside a lamp's radius, under
  the lamp at every level with the key at every level. Tones are added until none lies farther than `PLAN_SNAP`
  (0.025 Oklab) from an entry, so a pool steps through its surface's own tones and does not snap to another hue. It
  holds 256 − `spare` colours at most (`spare`: 40, the room your own ramps get) and usually fills that; when it
  is full and a lit tone is still past `PLAN_SNAP_FAR` (0.04), `B.warnings` names the shape and the distance
  (`blockout: the palette is full (216 of 216 colours): a lit tone of shape "<id>" …`): merge ramps in the plan or
  lower `spare`.
- **The sky in bands**: a plain box on the `sky` plane is painted in 7 tones of its ramp, darkest at its top, seams
  undulating (`tones: 'seen'` keeps a picture's flat fill).
- **Figures as stand-ins**: `B.figures`, the `figure: true` boxes baked flat (`{ figures: false }` leaves them out
  once real figures draw there). `B.start` and `B.first` (`[x, y, w, h]`) are the first view, px of the scene.

`B.warnings` lists what did not load as planned. A lamp's `color` comes back as `0xRRGGBB`: a light takes LINEAR
rgb, so pass it through `hexToLinear` (a plain number is ignored and the light comes out white).

The whole page, as the first working version of a still, is `assets/pages/still.js`: `new-project.mjs <dir> --kind
still` copies it as `main.js` beside a template `plan.json` (the file `refkit regions` reads too). A loop, a game and
a UI screen start from their own pages in `assets/pages/`, which build on it (a game: §8.1).
`node $S/scripts/node-run.mjs main.js --ticks 30 --state` bakes and steps it with no browser (the bake time per stage,
the warnings); the first look is `shot.mjs index.html --out shots/first.png --view
final,prelut,albedo,normal,light,occluder` (the masses and their value order on `prelut`, the key on `light`), and
`?forms=1` on the page, every shape through the surface primitives, is the second. From here on the plan stays the
map and the page becomes the scene: each `B.stages` entry is replaced by a bake stage of your own, each `B.motion`
row by an operator (`references/motion.md`), each `B.mirrors` row by a reflection, and each new ramp joins the
palette beside `B.colors` with its lit ramps (`mixRamps`).

What the blockout must show before anything is refined, at 1× beside the input: the same big masses in the same
places; the same value order of the planes; the key on the same side; every lamp landing on something. What it will
not show: materials, edges, variation, motion. **Never polish a blockout whose masses or light are wrong:** every
later hour inherits the error. Then replace its shapes with real surfaces (`references/surfaces.md`), biggest
region first, and keep the plan file true to what you build: it is what the region checks read.

### 8.1 For a game

A game starts from `assets/pages/game.js` (`new-project.mjs <dir> --kind game`), not from the still page: ONE plan
gives the picture and the collision.

- `planGrid(plan, [W, H], { slopes: true })` is the level: the scene in 8 px tiles, solid where the play plane's
  `cast: 'slab'` shapes are. `slopes` turns a step one tile high into a slope a walker climbs; a taller step is a
  wall to jump, so make it one on purpose. The page's `ground` stage paints those tiles as strata; the other shapes
  come from `blockoutScene` of the plan without its slabs.
- `createTilemap(GRID, { inset: END })`, `END = Math.ceil(HERO_H / 2)`, stands the side walls inside the grid, so
  the figure stays whole in the frame at the world's ends (`planGrid`'s `ends: n` closes them with solid columns).
- The hero starts at the plan's `start` and the first view is the frame round it; each plan lamp is a `createLamp`
  under one `createLife`; `?demo=1` runs the autopilot from the start to the far end.
- Check: `node $S/scripts/node-run.mjs main.js --hold right --ticks 1800 --trace 60 --fields x,vx,state`, and
  account for every stop (`references/formats.md` §3).

## 9. Compare by region and by material

**Rule: judge material, not only tone.** Whole-frame numbers (dark share, value percentiles, edge density, layout
distance) pass while a surface reads as the wrong stuff. Each named region is compared for what it is MADE OF.

```sh
node $S/scripts/refkit.mjs regions shots/now.png ref/input.png --plan plan.json --sheet shots/regions.png
node $S/scripts/refkit.mjs regions shots/now.png --plan plan.json  # no reference: against the plan itself
node $S/scripts/refkit.mjs objects shots/now.png  # areas that repeat px for px
node $S/scripts/refkit.mjs figure shots/state.png --box x,y,w,h --state run  # a figure against what is behind it, part by part
```

Per region `regions` reads, on both pictures at the same scale: edge direction (0 level … 90 upright), mark size (in
units: px as at a 360 px short side), the share in shade, hairline share, edge density, lightness and hue. It prints
the worst number per region and a hint that names a PRIMITIVE:

| worst number | it means | the primitive that moves it |
|---|---|---|
| `edgeDir` | the marks run the wrong way (off by more than about 25°), or every way | the form's `pitch`, `yaw` or `roll`; a pattern with one direction laid in `u, v` |
| `markSize` | the repeating unit is the wrong size (off by more than about 1.6×; with no reference about 2.4× off the size the form shows it at) | the pattern's `cell` (write the cell you built into `plan.json`); the form's `du, dv` |
| `shadeShare` | too much or too little of it lies in shade | the round form's `cut`; `massRecipe({ shade })`; the key's azimuth |
| `hairShare` | 1 px lines where the reference has masses, or the reverse | `detail`; a `keep` on marked darks; drop outlines |
| `edgeDensity` | busier or calmer than the reference | pattern `vary`, `wear`, the plane's `detail`; a second pattern scale |
| `L`, `hue` | tone or colour off; with no reference, a tone outside what the plan's light gives the material, from full shade to a px turned to the key or a plan lamp | `body`; the ramp; `stack.tone` for the plane; the key's colour. Too dark: baked occlusion or a darkness map, a darker body step, a lower fill. Too bright: a lamp `plan.json` does not hold, a lighter body step, a stronger key, heavier haze. Meant so: the region's own `L: [lo, hi]` |

The `--sheet` puts each region at 4× beside the reference's, worst first. Open it: a number says where to look, the
crop says what is wrong. With no reference, `regions` reads each region on its own shape's px and compares it with
what the plan itself predicts: the tone its material takes under the plan's light, and the mark size its pattern's
cell shows on its form (a pitched plane shows marks shorter; on a plane that runs to a horizon the size is a band,
from the mean over the region's rows to the size at its nearest row, `regionExpect`'s `markSize` and `markNear`:
toward the horizon joints fall under the level of detail and the near marks are what is read; a region that holds
under two marks, or marks under 3 px, is not judged by mark size). The 4× crop is judged by one question: **without
knowing the brief, what is this surface made of?**

`regions` also lists whole shapes of one `group` that came out as twins (**nothing is stamped twice**:
`references/surfaces.md`, Recipes), and `objects` finds stamped areas with no plan at all.

A look round does this by itself once it knows the plan: `round.mjs --plan plan.json` (remembered for later rounds;
`plan.json` beside the page is found without the flag, `--plan none` forgets it; `--view x,y,w,h` says which part of
a wide scene the frame shows). It then prints one row per named region, the twins of each `group` and an `objects %`
row beside its whole-frame rows (value structure, layout, far band, repetition, motion by area), and writes each
region enlarged to `shots/rounds/rNN/regions.png`. Open that sheet every round and name its worst region in the
round's notes. A region the view does not show stays in the count and is named (`1 of the plan's 2 not in this view
(…): not judged`). After `round.mjs --done light --na "why"`, rows whose worst number is the light's (L, hue, shade
share) print `acc` (accepted) and are not counted as off. `refkit regions` is the same comparison by hand, for one
picture.

## 10. Decision points

| decide | when | how | why it matters |
|---|---|---|---|
| surface or mark | per thing | will it be 3 px or more at this frame and plane? yes: a surface with a form; no: a mark in its parent's pattern, or nothing | sub-floor things turn to noise and cost bake time |
| where the key is, and whether it is behind | step 5 | shadows and lit sides; with words, from the time and place the brief gives | every form is modelled by it; changing it late re-opens every region |
| what must move (not a still) | step 6 | every plane gets at least one thing that moves in its own px; the focal thing moves most | a still plane reads as a backdrop |
| the target of the look rounds | after the blockout | the user's picture when there is one (it sets subject, layout and key); else the plan and the spec | rounds against a picture of another subject pull the work toward that subject |

## 11. When to stop

- **Stop the pass** when the plan validates, every visible thing has a row with all six columns, and the blockout
  matches the input in masses, value order and key at 1×. Budget: about a tenth of the time. A plan refined past that
  is a painting made the slow way.
- **Stop refining a region** when its worst number is inside its margin AND its 4× crop reads as its material to
  someone who does not know the brief; after three passes that do not move it the fault is upstream (its form, its
  plane's value range, the key).
- **Stop the look rounds** at the capture mark (`CAPTURE NOW`: 80 % of the budget, earlier for a long capture), and
  hand over only through `round.mjs --handover`: before the mark it is refused with what is open, and the next open
  item, region gap or lever is the work. Never loop "until a critic cannot tell it from the reference": a lit,
  moving frame is not a copy of a still.
- **Stop matching a reference** where it conflicts with the brief's words or with the laws (a painted shadow, a
  camera the engine does not have): write the difference in the spec and build the lawful version.

## 12. Three decompositions

Three unlike inputs, frame sizes and cameras: examples of the METHOD, never a subject, palette or layout to start from.

**A. Words only, portrait 270 × 480: "an instrument maker's window on a wet night".** No picture: every row is a decision.

| plane | shape | form | material | light | motion |
|---|---|---|---|---|---|
| fore | a lintel and one jamb, a fifth of the width | flat | unlit ink, two tones, chipped edge | none (unlit) | still |
| play | the wall, full frame | flat, bevelled courses | `courses`, cell a 25th of the short side, wear | key from upper left, low; takes the window's pool | still |
| play | the window, a third of the width | flat | emissive panes, `panels`; frame matte | a lamp inside; spill on the paving | flicker in steps |
| play | three brass dials, different sizes | round (`sphere`, 3 bands) | glossy; needles as `keep` marks | gloss from the lamp | needles: parts on pivots, driven by a described motion |
| play | the paving, the lower quarter | plane to a horizon just above it | `tiles`; reflect, low receive, gloss | mirrors the window and the wall; streak under the lamp | a `noise` field shifts its rows |
| bg1 | the street beyond, a gap at one side | flat value planes | two tones, no joints (far) | haze; one far emitter with a spill | rain as particles in the gap |

**B. A photo, landscape 480 × 270: a quarry at midday.** The photo gives layout, key and colour; the pixel handling
is yours. Its perspective becomes one ground surface to a horizon and three planes of rock.

| plane | shape | form | material | light | motion |
|---|---|---|---|---|---|
| sky | upper third | flat | its own layer, 6–8 tones in bands with undulating seams, no gradient | unlit | a slow drift |
| bg2 | a far rim, an outline with a `step` edge | relief | two flat values, no cracks (far) | haze; baked shade side | cloud shadow, in the layer's px |
| bg1 | a mid bench, an outline | relief + facets | `cells`, sparse | key from the upper right; contact shade at its foot | still |
| play | the near face, two thirds of the height | plane, yawed 30° | `cells` + `streaks` down it; `chip` edge | depth shadow under each ledge | dust: particles at one ledge |
| play | the floor, running back | plane to a horizon at 0.42 | `grain`; rubble by `fieldOn` in 4 bands | cast shadow of the face | still |
| play | a pool at the floor's low point | flat | reflect, low receive | mirrors the face | a `ripple` field |

Dropped as accident: haze blur, the photo's blown sky, a fence at the edge. Kept: the yaw of the face (the photo's
strata run at about 30°, and `regions` will hold the render to that).

**C. The user's own game, 256 × 224, three-quarter top-down: add a boiler room to it.** The screenshot is the
authority for everything: its grid (8 px tiles), its 4-step ramps, its outlines, its lack of haze.

| plane | shape | form | material | light | motion |
|---|---|---|---|---|---|
| play | the floor, face-on (it IS the picture plane here) | flat | their tile, `panels` at one tile | their flat fill; one pool from the door | still |
| play | walls, the upper band | plane with `axes` measured off their wall tiles (height foreshortened as theirs is) | their brick, `courses` | key from above; no cast shadow (their style has none) | still |
| play | crates, a recipe in 4 variations | flat face + oblique top (`axes`) | their wood ramp; outline kept | contact shade only | a tarpaulin over them: a warp, 2 px, one wind |
| play | a skylight over the floor | flat | `transl`; their highlight colour as `gloss` | light through from above | a `pulse` when the door opens |
| fore | the door frame | flat | their two darkest tones, unlit | none | still |

Here the skill's own defaults lose to the user's style on every row; what the skill adds is form under their key,
a material response for the skylight, and motion.
