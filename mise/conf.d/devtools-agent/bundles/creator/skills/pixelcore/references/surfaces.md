# Surfaces: shape, form, material

**Read this when:** you paint anything into a layer; a mass reads as a flat fill, a low-poly mosaic, a sticker or the
wrong material; a turned or sloping face is drawn face-on; a pattern reads as noise far away or as blobs up close; a
row of things reads as one thing stamped; you need a surface that is glossy, lit through, mirroring or unlit.

**Contents:** [1 One call](#1-one-call) · [2 Shape](#2-shape-which-px) · [3 Form](#3-form-which-way-each-px-faces) ·
[4 Surface coordinates](#4-surface-coordinates-u-v) · [5 Material](#5-material) · [6 Patterns](#6-patterns) ·
[7 How a material answers light](#7-how-a-material-answers-light) · [8 Recipes, sets and fields](#8-recipes-sets-and-fields) ·
[9 Is it a copy](#9-is-it-a-copy) · [10 Failures and what fixes them](#10-failures-and-what-fixes-them) ·
[11 The named painters](#11-the-named-painters)

The choosing table is `references/primitives.md` §3; this file is the reference for the three surface families. Sources: `assets/engine/paint/form-shape.js`, `form-frame.js`, `form-material.js`, `form-surface.js`,
`compose-recipe.js`, `compose-field.js`, `form-likeness.js`, `scatter.js` (each header lists every option). All names
are exported from `./engine/pixelcore.js`. Lengths you pass are px of your own frame: write them through the Scale
(`references/primitives.md` §9). Angles are degrees. Every example below is only an example: the calls do not know
what they draw.

## 1. One call

```js
paintSurface(pb, shape, form, material, { z, clip, part, ztest, shade, origin })  // → px written
paintSurfaces(pb, [{ shape, form, material, z, clip, part, shade }, …], { z, dz, ztest, origin })
```

Per px of the shape, the form gives a frame (`u, v, du, dv, nx, ny, dz, k`); the material's pattern returns a whole
ramp step in `u, v`; wear adds its marks; the px is written with the form's normal, the material's occluder, emission
and light props, and a depth byte = the base `z` + the form's `dz` + the pattern's `dz`, kept within ± 6 bytes
(`RELIEF_BYTES`: lips nearer, joints and recesses farther, which the light reads as relief). `pb` is a `PixelBuf`: a
layer inside a bake stage (`ctx.layers.<name>`), or a sprite (`createSprite`) you move later. `z` is the surface's
base depth 0..1; take it from the plane (`stack.planes[i].z`, or `Z.*` on the play plane).

`origin: [x, y]` says where the surface's INSIDE is counted from: the `u, v` of a form with no origin of its own
(`formFlat()`, `formRelief`, `formBevel`; `formAnchor(form)` tells) and the lattice of wear. Give a thing drawn at
several places its own foot as `origin` and its pattern, bumps and wear come out the same wherever it stands
(`paintRecipe` does this per instance); without it they are cut from one field over the whole buffer.

`paintSurface` paints material and never light. The one exception is a material that is `unlit` (§7): nothing else
will shade it, so `shade: { light: [x, y], steps }` adds whole band steps from the form's normal.

## 2. Shape: which px

`Shape = { x, y, w, h, m }`: a box in the buffer's px and a mask (0 out, 1..255 in; the value is a part id).

| source | call | for |
|---|---|---|
| ruled | `shapeRect(x, y, w, h)` · `shapeEllipse(cx, cy, rx, ry)` · `shapePoly(pts)` (flat list or pairs) | faces, quads seen in depth, openings |
| a smooth outline or a stroke | `shapeCurve(pts, { closed, width, tension })`; `width` may be a function of t = 0..1 (a taper) | anything bent: a limb, a cable, a path, a leaf |
| a profile | `shapeProfile(c, start, len, half, { axis, lean })`: `half(t)` is the half-width at t | anything turned, tapering, flaring or waisted |
| an organic mass | `shapeBlob(cx, cy, rx, ry, { amp, lobes, flat, seed })` · `shapeLobes(cx, cy, rx, ry, { n, r, core, top, seed })` | rounded masses with no ruled arc; heaped or billowing ones |
| anything else | `shapeFn(x, y, w, h, fn)` · `shapeMask(m, w, h, x, y)` · `shapeOfLayer(pb, { zMin, zMax, colors, x, y, w, h })` · `shapeOfPlate(P, { min, max, x, y })` | a function, an imported mask, what is already painted |
| a plan entry | `shapeOf(desc, box, { short, seed, masks })` | `references/translate.md` |

Combine and adjust: `shapeOp(a, b, 'or' | 'and' | 'sub')`, `shapeInset(s, n)`, `shapeMove(s, dx, dy)`, `shapeTrim(s)`,
`shapeHas(s, x, y)`, `shapeArea(s)`. `shapeFields(s)` gives the distance to the edge and the runs to it (cached), which
`formBevel` and `formRelief` use. `shapeFill(pb, s, color)` is a flat fill for a blockout.

**No silhouette is a ruled line** unless the thing is machined:

```js
shapeEdge(shape, { kind: 'wobble' | 'chip' | 'scallop' | 'step', amp, cell, seed, share, sides })  // → Shape
```

`wobble` wanders in by 0..`amp` px over `cell` px (hand-cut, worn). `chip` takes whole-px bites from a `share` of the
cells (breaks, missing pieces). `scallop` is a row of arcs `cell` wide and up to `amp` deep (lobed, tufted). `step`
sets runs of `cell` px back by 0..`amp` (ragged). `sides: 'top' | 'bottom' | 'left' | 'right'` limits it. An edge only
removes px, so make the source a little generous. Break a silhouette at three scales: the big outline (the source),
the middle (lobes, an `or` of a second shape, a `sub` of a notch) and the small (`shapeEdge`). One scale alone reads
as a template with a filter on it.

```js
// surfaces: a profile with a flare (only an example: a termite mound)
const S = setFrame(320, 180), pb = new PixelBuf(S.w, S.h);
const LIME = rampFrom([0x1c1a18, 0x6c6458, 0xd8d0b8], 7);
const floorY = S.fy(0.62), h = S.px(150);  // the line it stands on; its height
const half = (t) => S.px(4) + S.px(26) * t ** 1.6;  // half-width at t = 0 (tip) … 1 (foot): a taper that flares
const spike = shapeEdge(shapeProfile(S.fx(0.26), floorY - h, h, half, { lean: (t) => S.px(6) * (1 - t) }), { kind: 'wobble', amp: 1, seed: 2 });
paintSurface(pb, spike, formRound({ of: 'cone', box: [spike.x, spike.y, spike.w, spike.h] }),
  { ramp: LIME, body: 3, pattern: patternOf('streaks', { along: 'v', seed: 2 }), wear: 0.3, occ: OCC_CAST }, { z: 0.5 });
```

## 3. Form: which way each px faces

A form is an object `{ kind, at(x, y, F), to?(u, v, out) }`. `at` fills the shared slot `FRAME` for a buffer px and
returns false off the form; `to` maps a surface point back to the picture (what scatter needs). A form never paints,
holds no tone and is a pure function of the px, so on a background plane it is rigid.

| kind | call | when the thing… |
|---|---|---|
| face-on | `formFlat({ origin })` | faces the viewer squarely; far cut-outs; UI plates |
| a tilted plane | `formPlane({ origin, pitch, yaw, roll, horizon, vanish, axes, normal, tilt, depth, span })` | is flat and turned away |
| round | `formRound({ of: 'sphere' \| 'dome' \| 'cylinder' \| 'cylinderX' \| 'cone', box, bands, light, cut, tilt, frontal, depth })` | turns continuously about an axis or a centre |
| an organic mass | `formRelief({ shape, round, bulge, bumps, facets, tilt, grain, ledges, seed, depth })` | is irregular: its relief comes from its own outline |
| an edge profile | `formBevel(shape, { width, profile: 'bevel' \| 'chamfer' \| 'round' \| 'ridge' \| 'groove', tilt, facets, depth })` | is a slab, a board, a sunk panel, a blade, a fold |
| a height field | `formHeight(base, { height: (u, v) => px, gain, facets, tilt, depth })` | has relief you can write as a function |
| ridges on a base | `formRidged(base, { along: 'u' \| 'v', period, profile: 'round' \| 'saw' \| 'step' \| 'vee', depth, tilt, jitter, seed })` | is fluted, pleated, lapped, stepped, furrowed |
| facets on a base | `formFacet(base, { cell, seed, tilt, shear })` | is cut into angular faces |
| a plan entry | `formOf(desc, box, { shape, short, seed, light })` | `references/translate.md` |

**`formPlane`: a flat face that is turned.** `pitch > 0` faces up (its top edge is farther), `< 0` faces down;
`yaw > 0` faces left (its right edge is nearer), `< 0` right; `roll` turns it in the picture, so courses can run up a
slope. One screen px covers `1 / cos(yaw)` surface px along u and `1 / cos(pitch)` along v, so whatever is laid on it
is squeezed the way the plane is, and its normal says which way it faces. `horizon` (a y in px) makes its rows converge
there and sizes shrink to nothing (a ground, a ceiling, a liquid seen in depth); `vanish: [x, y]` without a horizon
does the same for a wall running into the depth. `axes: [ax, ay, bx, by]` gives the projection outright (the screen
vector of one surface px along u, and along v) with `normal: [nx, ny]`: use it for an oblique box top, a sheared side,
or any face whose edges you measured off a reference. With `horizon` or `vanish`, `roll` tilts the horizon itself
(a banked floor) and `yaw` turns the plane's axes on it (a floor seen corner-on). Angles clamp at 83°.

**Rule: a pitched plane is drawn tilted.** If the reference shows a face whose far edge is shorter, or whose courses
get closer together, or whose two halves take different light, it is a `formPlane`, not a rectangle with a pattern.
Two faces of one fold (the two slopes of a ridge, the top and side of a box) are two surfaces with two forms: the
difference in their normals is what makes the key separate them. Drawn face-on, a sloping course pattern reads as
vertical boards. **One plane takes ONE light value** (one normal): a pitched face seen alone is one tone, the same
as any plane of its material at a near pitch, whatever the key. Give it ridges or relief (`formRidged`, `formRelief`
over the plane), a second surface for its thickness, or a body step apart from its neighbour.

**`formRound`: tone in bands that follow the form.** The coordinates wrap (u is arc length round the axis), so a
pattern crowds toward the limb as the thing turns away. The tone falls in whole bands toward `light` (the direction
TOWARD the key in the picture, default `[-0.5, -1]`): a lit cap or stripe, a body, a shade side, one normal per band.
`bands: 0` picks 3, 4 or 5 by the box in px; `cut: [a, b, …]` sets your own band limits 0..1 from lit to shade, which
is how you give a shade side real width. `tilt: [lit, …, shade]` sets how hard the key models each band (the signed
length of its normal along the light, most lit first): a soft mass takes a gentle one (`[0.6, -0.3]`) so its shade
side stays a tone of the mass and never falls to black. A point placed ON a round form (`form.to`,
`scatterSurface`) shrinks toward the limb. Never ring × sector cells: a round thing shaded as a mosaic reads as low-poly.

**`formRelief`, `formFacet`, `formRidged` drop out when small.** A ridge or facet under 3 px on screen is left out and
the base form stands alone. That is the right behaviour: do not fight it with a smaller period.

**`formRelief` turns only its outline by default** (over `round` px): a face deeper than that stays flat, in one
tone, unless its `bumps` have height × frequency near 0.2 (e.g. `[[0.05, 4], [0.14, 1.4]]`), it has `ledges`, or
`formFacet` lies over it (§10).

```js
// surfaces: two faces of a fold (only an example: a ridge tent)
const TENT = rampFrom([0x2c2418, 0x8c7450, 0xe8d8b0], 7);
const apex = [S.fx(0.72), S.fy(0.24)], footL = [S.fx(0.52), floorY], mid = [S.fx(0.76), floorY], footR = [S.fx(0.94), floorY];
const left = shapePoly([...apex, ...footL, ...mid]), right = shapePoly([...apex, ...mid, ...footR]);
const pleat = { along: 'v', profile: 'vee', period: S.px(16) };
const cloth = { ramp: TENT, body: 3, wear: 0.2, light: { transl: 0.4 } };
paintSurface(pb, left, formRidged(formPlane({ origin: apex, yaw: 40 }), pleat), cloth, { z: 0.5 });  // faces left
paintSurface(pb, right, formRidged(formPlane({ origin: apex, yaw: -55 }), pleat), cloth, { z: 0.5 });  // faces right: another tone under the key
```

## 4. Surface coordinates: u, v

`FRAME = { u, v, du, dv, nx, ny, dz, k, ux, uy, vx, vy, x, y }`, one shared slot, no allocation per px.

- `u, v`: the px's place in the surface's own, un-foreshortened px. Patterns, ridges, facets and scatter work in
  these, so they foreshorten, converge and wrap with the form for free.
- `du, dv`: surface px per screen px along each axis (1 face-on; larger where the surface turns away; capped).
  A pattern compares its cell with these: at `cell / du < 3` screen px it stops drawing joints (`PATTERN_MIN_PX`).
- `nx, ny`: the 2D normal the light reads. `dz`: depth bytes off the base (< 0 nearer).
- `k`: the drawn size of a unit of the surface here (1 at the form's origin … 0 at a horizon). Scale what you place
  on the surface by it.
- `ux, uy, vx, vy`: the screen directions of the two surface axes (what a ridge tilts along).
- `x, y`: the buffer px, set by `paintSurface`: for marks that must stay whole px (wear).

Anything laid in screen px on a turned surface is the fault surface coordinates remove: the marks keep their
face-on size and direction while the surface under them turns, so the eye reads a flat card with a picture on it.

## 5. Material

```js
/** @typedef {{ ramp, body?, pattern?, wear?, vary?, emis?, occ?, light?, detail?, seed?, unit? }} Material */
```

| field | meaning | notes |
|---|---|---|
| `ramp` | YOUR colours, dark → light | the same ramp serves every form; the light makes the rest |
| `body` | the step the surface sits on (default: the middle) | mid-tone: leave steps above and below for the pattern and for light |
| `pattern` | `(FRAME, material) => whole step offset`, laid in `u, v` | §6; `null` = plain |
| `wear` | 0..1, or `{ amount, step, run, cluster }` | small ragged marks, 2 … `run` px long, one or two rows tall, gathered in patches; never blobs. Off below `detail` 0.67 |
| `vary` | 0..1: how much whole cells differ in tone (0.3) | |
| `emis` | emission byte 0..255 | a glowing material is also a light: `references/light.md` |
| `occ` | 0 casts nothing · `OCC_CAST` a form that keeps its own light and throws a shadow · 255 a slab that blocks | back walls and fronts 0; ground and real solids 255; a big body under a low key `OCC_CAST` |
| `light` | `LightProps { receive, gloss, transl, reflect, unlit }` | §7; absent = plain matte |
| `detail` | 0..1, the plane's level of detail | pass `stack.planes[i].detail`; recipes pass it for you |

`materialOf(desc, ramps, { short, seed, detail })` builds one from a plan entry (`cast: 'none' | 'form' |
'cover' | 'slab'` becomes `occ`; `'cover'` is `OCC_COVER`, 192: a form caster that shades all within
`sun.cast.casterDist` px under it however thin, an awning or a porch roof; an unknown word throws).

**Rule: judge material, not only tone** (`references/translate.md` §9). What says what a surface IS: the size of
its marks against the frame, the direction they run, how regular they are, the share of the surface in shade, and
how it answers light.

## 6. Patterns

```js
patternOf(kind, { cell, joint, jitter, seed, step, relief, … })  // → Pattern
patternSum(a, b, …)  // steps add; depth adds
```

`cell` is `[along u, along v]` in SURFACE px, or ONE number: the unit's short side (a board's width, a course's
height, a streak's thickness), the kind keeping its own proportions (`PATTERN_CELLS` holds each kind's unit;
`patternMark(kind, c)` is the mark size a check will read from a cell `c` on a FACE-ON surface: on a tilted plane it
expects the mark shorter by the cosine of the tilt, toward a horizon smaller). Defaults scale with the frame. `step` is the
offset of a joint (−1), `relief` the depth bytes a joint sits back (2; 0 = none). Squeezed along its courses, a
coursed pattern merges blocks (× 2, 4, 8) and keeps its bed joints, so a wall in depth stays coursed and never turns
to patchwork; past the far state every kind returns the body tone.

| kind | lays | extra options |
|---|---|---|
| `'courses'` | blocks in courses, staggered and jittered joints, some two courses tall | `jitter` 0..0.5, `tall` 0..1 |
| `'boards'` | long members side by side with butt ends | `along: 'u' \| 'v'`, `jitter` |
| `'panels'` · `'tiles'` | a grid of plates with seams; tiles shift every other row half a cell | `stagger`, `bevel` |
| `'scales'` | rows of overlapping rounded lobes, each shading the row under it | |
| `'weave'` | strands over and under | |
| `'clumps'` | small rounded lumps with creases between | `gap` (0.14 reads as packed stones; about 0.06 for a loose heap), `lightV` |
| `'streaks'` | long thin lenses of another tone | `along`, `amount` |
| `'cells'` | angular cut cells, a share of their borders cracked | `cracks` 0..1, `shear` |
| `'grain'` | texture at three scales: patches that follow courses, lumps, flecks | `align: 'rows' \| 'cols' \| 'facets' \| 'none'`, `small` |
| `'marks'` | sparse 2 px flecks only; on a pitched or receding plane (the form runs over 1.5 surface px to the screen px) they are counted in screen px, still 2 px wide, and thinned by the foreshortening, so the ground thins toward its horizon; none where the plane's `detail` is under 0.67 | `amount` |
| `'none'` | nothing | |

- **Texture follows structure.** Choose the pattern by the unit that repeats on the real thing and the direction it
  runs, then sum a slow one on top (`patternSum(patternOf('boards', …), patternOf('streaks', …))`) so there are two or
  three scales. Round noise blobs read as mould on anything built.
- **A pattern is a plain function.** When no kind fits, write `(F, M) => step` reading `F.u, F.v`; set `PAT.dz`,
  `PAT.nx`, `PAT.ny`, `PAT.emis` for relief, a tilt in the surface's axes, or emission. `frameHash(F, cell, seed)`
  gives a seeded value per cell. `facingPattern({ light, lit, shade })` steps the ALBEDO by which way the form faces:
  for an unlit surface, and for far masses that must hold their form under haze.
- **Far surfaces go calm by themselves.** Where a cell would be under 3 screen px, or `detail` is under 0.34, a
  pattern keeps only its patch drift. Do not add a second, smaller pattern "for the distance".
- A plan file takes the same twelve kinds (`PLAN_PATTERNS`), its `cell` a fraction of the frame's shorter side.

## 7. How a material answers light

`light: { receive, gloss, transl, reflect, unlit }` is written through the buffer's brush as a material id (32 rows a
page; values are held in steps of 1/16, so merge materials that differ by less). Any painter can set it:
`pb.brush({ mat: { reflect: 0.6, receive: 0.4, gloss: 0.5 } })`; per-frame primitives:
`batch.style({ mat: materialId({ unlit: true }) })`. A px with no material is plain matte.

| prop | range | what the composite does | reach for it when the thing… | starting value |
|---|---|---|---|---|
| `receive` | 0..2 (1) | `L = fill + receive × (key + bounce + lamps)` | should keep its own ramp under a coloured light, and show the light as gloss and reflection instead | 0.3–0.6 |
| `gloss` | 0..1 (0) | adds the LIGHT'S OWN colour in at most two flat levels where the normal faces the light's mirror direction, under the bloom threshold | is polished, glazed, wet, metallic | 0.3–0.8 |
| `transl` | 0..1 (0) | adds albedo × transl × (the key its front does not get + the area glow at its own layer position) | is thin and lit from behind | 0.3–0.7 |
| `reflect` | 0..1 (0) | a reflection lands only where `reflect > 0`, by that share (`references/light.md`, Reflection) | mirrors what is across a line | 0.4–0.8 |
| `unlit` | bool | albedo is the final tone, whatever its form: no key, fill, bounce, lamps, toe, bloom or dither; haze and fx still apply | must hold one exact tone | `true` |

The starting values are places to begin a sweep (`shot.mjs --vary`), not targets. `--view material` shows the ids.

**Rule: a reflective surface shows what is above it.** A band in the right colour with a ruled top edge and nothing
mirrored in it reads as a painted floor, and a lamp over it multiplies into its albedo as a third, muddy hue. Three
things together make it read: `reflect` with a reflection of each plane in that plane (`bakeReflection`), a low
`receive` so the surface stays in its own ramp, and `gloss` or light streaks in the light's own colour. A reflective
strip seen in SECTION (a channel, a puddle a few px deep) shows only its own depth × `stretch` px of what lies beyond
its line: set `stretch` = px of scene to show ÷ px of strip, or it mirrors only the edge just above it
(`references/light.md` §19).

```js
// surfaces: a floor to a horizon that mirrors (only an example: a polished concourse)
const STONE = rampFrom([0x14161c, 0x505868, 0xb8c0cc], 7);
const floor = shapeRect(0, floorY, S.w, S.h - floorY);
const plane = formPlane({ origin: [S.fx(0.5), S.h], horizon: S.fy(0.5), pitch: 62 });
const polished = { ramp: STONE, body: 2, pattern: patternOf('tiles', { cell: [S.px(46), S.px(46)] }), occ: 0,
  light: { reflect: 0.5, receive: 0.5, gloss: 0.3 } };
paintSurface(pb, floor, plane, polished, { z: Z.WALL });  // a ground to a horizon is a backdrop: behind what stands on it
const mirrored = bakeReflection(pb, pb, { axis: 'y', line: floorY, onMat: true, gap: 0.3, jitter: 1,
  tone: (c, under, reflect) => mixHex(under, c, reflect) });  // AFTER what stands above the line is painted; → px recoloured
```

`tone` decides what a mirrored colour becomes: here a mix toward the surface's own colour by the material's `reflect`
share. A reflection in the full colour of what it mirrors reads as a second object lying on the floor.

## 8. Recipes, sets and fields

**Rule: nothing is stamped twice.** A thing that appears more than once is a recipe drawn with a new variation each
time, never one painted instance blitted, mirrored or recoloured. The eye finds two identical silhouettes in under a
second and from then on reads the row as wallpaper.

```js
createRecipe(parts /* (v, R) => RecipePart[] */, spec /* your knobs */, { size, lean, sag })  // → Recipe
recipeVary(recipe, n, { seed, window, tries })  // → n variations, each unlike the `window` before it
paintRecipe(pb, recipe, v, { x, y, k, w, h }, { z, detail, contrast, seed, ztest })  // one instance → { box, px, parts, v }
stampSet(pb, recipe, places, { seed, window, detail, contrast, z, distinct, retries, twin })  // → Instance[]
objectSpread(instances, { window })  // → 0..1; 0 = two are the same thing; a clean set is over 0.12
rampContrast(ramp, contrast, mid)  // the same ramp closed on its middle: fewer steps, no new colour
fieldOn(pb, form, shape, recipe, { minDist, density, bands, size, contrast, detail, thin, z, depth, minK, max, mask })
scatterSurface(form, shape, { minDist, density, seed, max, minK, mask })  // → Float32Array rows [x, y, k, u, v], far → near
massRecipe({ ramp, edge: 'soft' | 'hard', size, shade, lit, light, lobes, tones, tilt, pattern, wear, cast, props, flat, cell, frontal })
massField(pb, x, y, w, h, { ramp, edge, ground, body, size, scale, bands, minDist, thin, seed, z, recipe })  // → { rows, count, lineY, crestY, v, lit, body, field }
```

- A part is `{ shape, form, material, z | dz, lod, keep, edge, far, clip }`. `place.x, y` is the middle of the
  instance's foot. `size` is `[w, h]` as at a 360 px short side (scaled with the frame); `place.k` scales it; `place.w,
  h` set it outright.
- `spec` entries are `[min, max]` or `[min, max, 'int']`; they arrive as `v.<name>`. Put the differences a viewer
  would notice in the spec: proportions, how many of a feature, whether a feature exists (`R.has`), where it sits.
- `places` for `stampSet` is a list of `{ x, y, k?, detail?, contrast?, z? }` or the rows `scatterSurface` returns.
- `fieldOn` needs a form with `to` (flat, plane, round). Defaults: `bands` 4, `contrast: [far, near]` `[0.55, 1]`,
  `detail` `[0.25, 1]`, `thin` `[0.5, 1]`, `depth` 6 bytes from the nearest band to the farthest.
- `massRecipe`: `shade` (0.34) and `lit` (0.24) are shares of each form's px; `tones > 0` also steps the albedo by
  band, which a mass behind the play plane needs to hold its form.

- `massField` is the commonest field in one call: a ground plane to the horizon (y = the horizon row, y + h the near
  edge) with `massRecipe` scattered on it by `fieldOn`, every default theirs. By ramp and `edge` it is any floor of
  masses seen from above. Its result carries one entry per size band (`lineY`, `crestY`, `v`, `lit`, `body`), which
  is what a row-driven kit reads: `createPerspPlane({ ...crestRows(field) })` for marks on the crests, or a
  `createWarp` over a band's rows to make it drift.

- **A set that shares one outline at other sizes is still one stamp**: vary the outline's kind (a slumped side, a
  cut face, a merged pair, a part added), not only width and height. **No ruled level edge runs over a quarter of
  the frame's width** on a plane behind the play plane (two of them read as rails or a road): break it with what
  stands on it or with `shapeEdge`. **Ground seen in section** (a slab's cut face) holds 12 % of the frame at most,
  or shows strata: courses of two or three tones on a relief form, never one flat face.

A worked recipe and a field are in `references/primitives.md` (Composing).

## 9. Is it a copy

```js
regionSign(src, box | shape, { grid, zMin, zMax, bg })  // a signature: the thing fitted to a small grid
signLikeness(a, b, { flip })  // → { shape, inner, all, flipped }, each 0..1
regionLikeness(srcA, boxA, srcB, boxB)  // both steps
likenessTable(signs)  // → { n, pairs, twins, mean, worst }
```

`src` is a `PixelBuf` or an RGBA image `{ width, height, data }`. `all ≥ LIKENESS_TWIN` (0.88) means the same thing
drawn twice. The measure ignores place, size and frame, counts a mirrored copy as a copy, and averages out speckle:
two instances that differ only in texture noise are twins. For a rendered frame: `refkit objects <img>` (areas that
repeat px for px) and `refkit regions … --plan` (whole shapes of one plan `group` that came out as twins).

## 10. Failures and what fixes them

| at 4× the surface shows | why | do instead |
|---|---|---|
| one flat tone under any light | a fill: no normal, no depth step | give it a form; check `--view normal` |
| a shade side that ignores the lamp | shading painted into the albedo | body tone only; let the form and the key shade it |
| courses, slats or tiles running upright on a slope | pattern laid in screen px, or the face drawn face-on | `formPlane` with the face's pitch and yaw; the same pattern |
| both sides of a fold in one tone | one surface for two faces | one surface per face, each with its own facing |
| a large face in one tone, the same as the ground beside it, though it has a form | one `formPlane` takes one light value, and a lone face has no second face to differ from | relief or ridges on it, a second surface for its thickness, or a body step apart; in the `light` view every mass over 2.5 % of the frame shows a lit and a shade side (a face named as a region in `plan.json` is judged alone) |
| an organic mass whose middle is one flat tone | a `formRelief` px turns only where the height changes by about 0.2 px per px (half of `tilt[0]`): the default bumps turn under a fiftieth of a face deeper than `round` px; given bumps that leave it flat say so once on the console (`[formRelief] bumps … turn 0 % of the face …`) | bumps (`[[frequency per px, height px], …]`) with height × frequency near 0.2, `ledges`, or `formFacet` over it |
| a mosaic of rings and sectors on a round thing | facets on a curved form | `formRound` bands; `cut` for your own limits |
| angular shards on something small or far | facets or cracks under their size floor | `detail` from the plane; `massRecipe` picks flat value planes when far |
| oval blobs and blocky patches for wear | wear as noise patches | `wear` (whole-px runs in patches); a `'marks'` pattern |
| speckle on a far plane | joints drawn under 3 px | pass `detail`; let the pattern drop them |
| a ruled outline on something grown, worn or built by hand | the raw source shape | `shapeEdge`; break the outline at three scales |
| the same object several times | a blit, or a recipe with one variation | `stampSet` with `distinct`; add silhouette knobs to the spec |
| rows of equal things marching to the horizon | places on a screen grid, one size | `fieldOn`: surface spacing, size bands, far to near |
| a shade side one px wide on a soft mass | band limits left to the default at a small size | `formRound({ cut })`, `massRecipe({ shade })` |
| a liquid or polished floor that reads as paint or mud | matte response, nothing mirrored | §7: `reflect` + a reflection per plane, low `receive`, `gloss` |
| a pane or thin sheet that reads as card | opaque response | `transl`, with a key behind or a spill |
| framing ink that changes with every lamp, or goes black | lit ink | `light: { unlit: true }`; an unlit material ignores its form, so its two or three tones come from `shade`, `facingPattern` or the ink painters, or it is one flat cut-out |
| a thing that sits on the picture, not in it | no contact shade | `bakeOcclusion` after painting; `--view occlusion` |

## 11. The named painters

The engine also ships painters named after kinds of mass and structure (`references/scenes.md`, The paint kit;
`references/light.md`, Big masses as lit forms): presets over the primitives and worked examples of composing
them, not the way to draw that subject.
`buildWall`, `buildRoof`, `buildDeck`, `cliffFace`, `treeTrunk`, `crownMass` and `heapMass` take `surface: true`
and then build through `paintSurface` (each header lists the `{ shape, form, material }` parts it becomes: read one
as a worked composition); `createRoom` hands out forms and shapes (`room.form(surf)`, `room.shape(surf)`). Their px
defaults follow the frame (`unit` overrides); an edge treatment measured against collision tiles (`erodeEdge`,
`capColumn`) stays in tile px. When a preset reads wrong for your subject, do not tune its options for long:
compose the thing from §2–§8.
