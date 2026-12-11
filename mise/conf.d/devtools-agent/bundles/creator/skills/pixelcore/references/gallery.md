# Gallery: what each frame teaches, and how to use one as an anchor

**Read this when:** you want a style anchor for one property (planes through haze, pools on big surfaces, form held
in shade, many small emitters), you need the name `round.mjs --anchor` or `--key` takes, or you want to see what the
renderer reaches. **An anchor is optional.** With the user's picture, that picture is the target; with words alone the
plan and the frame spec are (`references/translate.md`). None of these frames is where a new work starts.

`assets/gallery/` holds three kinds of image. Keep them apart: they prove different things.

| folder | kind | what it proves |
|---|---|---|
| `source/` | **engine render** — real frames of an earlier side-view game built on this engine (deferred light, frozen shafts, bloom, palette snap), captured at the native 640×360, HUD off, every px one art pixel | the quality bar of the renderer: value planes, light pools, haze, dither, silhouettes |
| `made-with-engine/` | **made with the engine by an agent** — an exemplar build from a short brief with only the shipped engine, paint kit and scripts; not hand-made, not the earlier game | what a fresh project reaches, its method, numbers and known shortfalls |
| `generated/` | **generated with an image model** (`google/nano-banana-2.1/edit`) using engine renders as style-only inputs, then snapped to their own art-pixel grid | the style's range on subjects far from the engine renders; pictures, NOT engine output: no light was computed |

**No single example is the default.** The subject, palette, layout and mood come from the user's prompt and
references; the gallery shows how the style handles light, value and pixels across very different briefs. Use an
image for the property named in its "teaches" line, never for its subject (`style.md` §13: what not to reach for).

Paths are relative to the skill folder. `@2x` / `@3x` / `@4x` files are nearest-neighbour enlargements of the 1× file
and nothing else.

## Contents
1. [Index](#1-index)
2. [Pick by need](#2-pick-by-need)
3. [Engine renders (`source/`)](#3-engine-renders-source)
4. [Made with the engine by an agent (`made-with-engine/`)](#4-made-with-the-engine-by-an-agent-made-with-engine)
5. [Generated with an image model (`generated/`)](#5-generated-with-an-image-model-generated)
6. [Reproducing the generated images](#6-reproducing-the-generated-images)
7. [What the frames share, and what changes](#7-what-the-frames-share-and-what-changes)
8. [A brief none of these frames answers](#8-a-brief-none-of-these-frames-answers)

## 1. Index

| file (under `assets/gallery/`) | kind | size, aspect | teaches |
|---|---|---|---|
| `source/daylight-fog-layers.png` (+`@2x`) | engine render | 640×360, 16:9 | atmospheric perspective: each plane one flat step paler |
| `source/vertical-shaft-light-column.png` (+`@2x`) | engine render | 640×360 | a vertical composition and a rigid light column in a 16:9 frame |
| `source/warm-interior-lamplight.png` (+`@2x`) | engine render | 640×360 | light does the value work on flat mid-tone albedo |
| `source/cave-village-warm-windows.png` (+`@2x`) | engine render | 640×360 | many small emitters reading against a cool field |
| `source/cave-haze-hanging-lantern.png` (+`@2x`) | engine render | 640×360 | one warm emitter lighting its surroundings in a cool scene |
| `source/dark-cave-single-warm-light.png` (+`@2x`) | engine render | 640×360 | darkness with a pool, black-on-black form kept |
| `source/arena-creature-emitter.png` (+`@2x`) | engine render | 640×360 | one large lit actor with a strong emitter lighting the floor |
| `source/creature-closeup.png` (+`@4x`) | engine render (crop) | 240×180, 4:3 | a procedurally drawn creature at true pixel scale |
| `source/render-passes-sheet.png` | engine render (debug views) | 1936×754 sheet | albedo / normal / depth / emissive / light / final of one frame |
| `source/ui-menu-over-scene.png` (+`@2x`) | engine render | 640×360 | UI in the world's pixel font and pixel size |
| `made-with-engine/clocktower-interior-dusk.png` (+`@2x`, `-loop.mp4`, `-loop.gif`) | made with the engine by an agent | 640×360; 6 s loop | interior lit by lamps and a backlit disc; painted sky layer; seamless machinery loop |
| `made-with-engine/glasshouse-afternoon.png` (+`@2x`, `-loop.mp4`, `-loop.gif`) | made with the engine by an agent | 480×360, 4:3; 6 s loop | patterned sunlight through a lattice (darkness map as a gobo); plants from blade and mark brushes |
| `generated/rain-neon-night-street.png` (+`@2x`) | generated | 320×178, 16:9 | night street: stepped lamp cone, neon reflections as broken streaks |
| `generated/desert-courtyard-late-sun.png` (+`@2x`) | generated | 320×137, 21:9 | hard late sun, lilac shade, sky in wide bands with dither seams |
| `generated/underwater-station-floodlights.png` (+`@2x`) | generated | 320×178, 16:9 | flat stepped light cones; one warm signal in a cold scene |
| `generated/snowy-dome-interior.png` (+`@2x`) | generated | 320×238, 4:3 | two light colours each lighting their own area |
| `generated/kitchen-dawn-window-light.png` (+`@2x`) | generated | 258×172, 3:2 | window light as flat bright shapes; a bulb glow as two flat rings |
| `generated/hangar-ship-floodlights.png` (+`@2x`) | generated | 320×178, 16:9 | many lights, each lighting its own neighbourhood |
| `generated/storm-lighthouse-poster.png` (+`@2x`) | generated | 178×320, 9:16 | poster format; a lantern lighting the wave beside it |
| `generated/windowsill-still-life.png` (+`@3x`) | generated | 200×200, 1:1 | very large art pixels; hard shadow shapes |
| `generated/inventory-screen-ui.png` (+`@2x`, `-original`) | generated | 320×178 (original 1376×768) | a UI screen: bevelled slots, 1 px borders, emissive item preview |
| `generated/creature-turnaround-sheet.png` (+`@2x`) | generated | 320×178, 16:9 | a model sheet: identical-scale views, selective outline, palette row |
| `generated/autumn-market-dusk.png` (+`@2x`) | generated | 320×178, 16:9 | a busy scene that stays readable |
| `generated/isometric-floating-teahouse.png` (+`@3x`) | generated | 200×200, 1:1 | the style under a 2:1 isometric camera |

## 2. Pick by need

**An anchor is a frame chosen for ONE property, never for its subject.** The user's own picture is always the
target when there is one (`round.mjs --anchor ref/theirs.png`); with words alone the plan and the spec are the target
and a gallery frame may stand beside each look round as a STYLE anchor. The `source/` renders are the quality bar of
the renderer at the one size they were captured at (640×360); they say nothing about what size, aspect or camera
your work should have. `scripts/round.mjs --anchor <name>` takes the name without folder or `.png`
(`--anchor daylight-fog-layers`, `--anchor generated/windowsill-still-life`), sheets the frame beside it at the same
pixel scale every round, and remembers it; `round.mjs --anchors` lists every name with its "teaches" line (read from
§1 here) and every `--key` name below. With no anchor named a round has none: the frame is judged against the spec
and the plan (`--anchor none` forgets a remembered one; `--anchor auto` takes the `source/` render closest in key
and colour, whose numbers are advice). A build that stares at an anchor drifts toward its subject: name in the
spec's BANNED line what you will not take from it.

The table that picks an anchor by the property the frame needs most is in SKILL.md (Pick an anchor); the tables
below pick a key anchor by mood and a frame by what you need to see.

**When the brief's mood differs from the anchor's** (a bright noon exterior against a misty render, a warm cosy room
against a dim hall), the anchor still sets the bar for **structure, density, modelling and light handling**: lit
forms, texture that follows structure, value planes, pools that land on things, framing. Do not chase its key or
saturation. Name a second, **key anchor** for the mood with `round.mjs --key <name>`: it joins the sheet, and its
key rows (dark, mid and light plane, luma, saturation), its dark share and its L p5 are printed in a column beside
the frame's. Nothing is judged against it: it shows another subject, and how much of a picture is dark and how low
its floor sits follow from what it shows (an interior holds more shade than an open scene). No warning is headed
by it, it moves no gap and no lever and holds nothing open; the value structure stays against the anchor, and
layout, regions, far band and edge density are never compared with it (its edge-density column prints `–`). A
picture of your own as `--key` is the reference for value structure and layout. Most key anchors are generated
pictures: they show a key and a colour mood, never computed light.

**Key anchors** (`--key` names; `round.mjs` reads this table):

| mood the brief sets | `--key` | image | sets | does not set |
|---|---|---|---|---|
| bright daylight outdoors, hard sun, a high key | `bright-day` | `generated/desert-courtyard-late-sun` | pale lit faces, coloured shade, a sky in wide bands, little black | computed light: judge forms and light against `daylight-fog-layers` |
| a daylight interior, window light plus a lamp | `day-interior` | `generated/kitchen-dawn-window-light` | a bright warm room: window light as flat shapes, a second light colour, mid-dark corners | light handling: `warm-interior-lamplight` |
| daylight through a pattern (glazing, a lattice, leaves) | `day-pattern` | `made-with-engine/glasshouse-afternoon` | a high-key interior with patterned sun (engine light, from a short brief) | the bar for detail: `source/` |
| night with snow or frost, cool light plus a warm source | `night-snow` | `generated/snowy-dome-interior` | a cool dark key with one warm area, pale snow kept off white | light handling: `cave-haze-hanging-lantern`; the dark share of an exterior (the picture is an interior) |
| a wet night outdoors, coloured lights | `night-wet` | `generated/rain-neon-night-street` | a blue-violet night key, saturated small lights, reflections | light handling: `cave-village-warm-windows` |
| dusk outdoors with many warm lights | `dusk-lights` | `generated/autumn-market-dusk` | a warm-on-cool dusk key, a busy scene that stays readable | light handling: `cave-village-warm-windows` |
| an interior at dusk with a sky seen through openings | `dusk-interior` | `made-with-engine/clocktower-interior-dusk` | lamp pools against a cool painted sky (engine light) | the bar for detail: `source/` |
| a UI grid: slots, icons, a preview panel | `ui-grid` | `generated/inventory-screen-ui` | layout, slot fill, icon size against the slot, a quiet panel | colours: take the scene's mood |
| a character or model sheet on a plain backdrop | `sheet` | `generated/creature-turnaround-sheet` | identical-scale views that fill their cells, a quiet backdrop, a scale and palette row | form and pixel handling: look at `creature-closeup`, a lit creature in a scene, never as the sheet's anchor |

A bright or cosy UI: `--anchor ui-menu-over-scene` for how UI sits on a lit scene, `--key` the scene's mood
(`day-interior`, `dusk-lights`, `night-snow`), and a second look at `ui-grid` for slot and icon fill. A dark cave,
lamp-lit or misty brief needs no key anchor: its `source/` anchor already has the key.

- **A character or model sheet:** no scene anchor; each view is judged by itself, and `--key sheet` may join the
  round's sheet (`round.mjs --scene sheet --key sheet`). A scene anchor is for the character in its world
  (`process.md` §9.2).
- **The user's photo** (`--anchor ref/theirs.png`): `round.mjs` sees it is a photo, puts it in the key slot (subject,
  layout, key) and anchors style on the closest engine render (`--style <name>` picks one), so pixel handling is
  judged against the bar, never against the photo (`references.md` §1).
- **An open-air night or dusk** (a big sky, water, strings of small lights): no engine render has that setting.
  Anchor structure on `cave-haze-hanging-lantern` (one emitter lighting its surroundings) or `cave-village-warm-windows`
  (many small emitters), and take the key from `night-wet`, `night-snow` or `dusk-lights`: judge the lights, forms
  and value planes against the anchor, never its dark-plane share.

| you need | look at | for |
|---|---|---|
| big masses as lit forms, material at 2–3 scales | `source/arena-creature-emitter` (the pale rock behind), `source/daylight-fog-layers` (the trunks) | faceted planes the light picks out, tone patches + clumps + small marks, broken silhouettes (`light.md` §12) |
| a big wall lit by lamps | `source/warm-interior-lamplight` | the bricks break each pool into steps: no rings, no blotches (`light.md` §13) |
| texture that follows structure | `source/warm-interior-lamplight` (brick courses), `source/daylight-fog-layers` (planks, trunks) | tone changes by whole blocks, boards and strata, never round blobs (`style.md` §16) |
| big calm areas that still hold something | `source/daylight-fog-layers` (the upper haze), `source/vertical-shaft-light-column` (the haze behind the platforms) | faint silhouettes one step off the haze, few large tones with narrow seams (`scenes.md` §8.21) |
| patterned light (blinds, lattice, foliage) | `made-with-engine/glasshouse-afternoon` | darkness map as a gobo, sun : shadow ≈ 1.7–1.8 : 1 |
| light seen through openings | `made-with-engine/clocktower-interior-dusk` | a painted unlit sky layer at z 1.0 |
| a seamless loop | both `made-with-engine/*-loop.*` | whole cycles per loop, `env.loop`, seam checks |
| a character or creature | `source/creature-closeup`, `generated/creature-turnaround-sheet` | outline only where the silhouette separates, one emissive accent; detail that follows height (`characters.md` §1) |
| a sky or soft volumes | `generated/storm-lighthouse-poster`, `generated/isometric-floating-teahouse`, `source/vertical-shaft-light-column` | lit cloud undersides, flat stepped clouds, a light column as frozen haze (`scenes.md` §8.9, §8.18) |
| wet ground, reflections | `generated/rain-neon-night-street` | lights reflected as broken vertical streaks (`scenes.md` §8.15) |

## 3. Engine renders (`source/`)

Frames of an earlier game made with this engine. They set the rendering bar. Their content is that game's, not the
style: do not imitate the small cloaked actor (visible small in several frames), the large six-legged machine creature
with a furnace on its back, the two palette families on view (yellow-green daylight haze; blue-green cave with warm
accents), the overgrown girders, hanging cables, glowing mushrooms, root arches and hanging lanterns, the small framed
symbols on walls and doors (an invented script), or the dark red menu frame.

**`source/daylight-fog-layers.png`** (+`@2x`) — *Teaches:* atmospheric perspective done right: 4+ background planes each one flat step
paler, near-black hanging shapes in the near corners only, crisp silhouettes, no smooth gradient anywhere.

**`source/vertical-shaft-light-column.png`** (+`@2x`) — *Teaches:* a vertical composition inside 16:9; the light column is frozen per-layer haze (rigid while scrolling), not
a screen overlay; dark side walls hold the eye in the middle.

**`source/warm-interior-lamplight.png`** (+`@2x`) — *Teaches:* light does the value work: albedo is flat mid-tone, candles and lamp pick out
bricks and steps, everything else stays in deep warm shadow; cool slits behind give contrast. Same frame as the pass
sheet.

**`source/cave-village-warm-windows.png`** (+`@2x`) — *Teaches:* the densest dressed frame that still reads: many small warm emitters against a cool field, layered
arches, a near-black fringe top and bottom.

**`source/cave-haze-hanging-lantern.png`** (+`@2x`) — *Teaches:* one warm emitter against a cool world, rim light on the arches, layer-anchored shafts. This exact pairing
is listed as an anti-default (`style.md` §13): use it to study a single emitter, not as a mood to repeat.

**`source/dark-cave-single-warm-light.png`** (+`@2x`) — *Teaches:* darkness with a pool, not murk: the unlit half keeps black-on-black form, the lit roots fall off in stepped
tones.

**`source/arena-creature-emitter.png`** (+`@2x`) — *Teaches:* arena composition: one big lit actor in the
centre, a strong emitter lighting the floor round it, symmetric side ledges. The creature is that game's design:
study the light, not the creature.

**`source/creature-closeup.png`** (240×180, +`@4x` 960×720) — *Teaches:* a procedurally rigged creature at true pixel scale: a 1 px dark outline only where it separates
from the background, the emitter lights the growth above it, smoke as flat blobs.

**`source/render-passes-sheet.png`** (1936×754) — *Teaches:* light is never painted into albedo: the albedo is flat mid-tone, the
light view carries all the structure, final = albedo × light + emissive + haze, snapped to the palette. With the scripts:
`shot.mjs index.html --out shots/v.png --view final,albedo,normal,depth,emissive,light` then
`refkit.mjs sheet shots/views.png shots/v_albedo.png shots/v_normal.png shots/v_depth.png shots/v_emissive.png
shots/v_light.png shots/v.png --cols 3 --labels`.

**`source/ui-menu-over-scene.png`** (+`@2x`) — *Teaches:* in-scene UI in the same pixel font and pixel size as the world, key glyphs in the hints.
The dark red frame is that game's UI scheme.

## 4. Made with the engine by an agent (`made-with-engine/`)

Each was made by one agent from a short brief with only the shipped engine, paint kit and scripts (project from
`scripts/new-project.mjs`). The briefs are reconstructed from the agents' notes; the deliverables are exact. Both show
techniques that are now engine features; both have named shortfalls — read them before copying a number.

### clocktower-interior-dusk

| file | what |
|---|---|
| `made-with-engine/clocktower-interior-dusk.png` / `@2x.png` | still, 640×360 / 1280×720 |
| `made-with-engine/clocktower-interior-dusk-loop.mp4` | 6 s seamless loop, 1280×720 (×2), H.264, 180 frames at 30 fps, 1.08 MB |
| `made-with-engine/clocktower-interior-dusk-loop.gif` | the same loop at 640×360 (×1), 30 fps, 2.75 MB |

*Prompt (the brief):* "The inside of a clock tower at dusk, seen from the side: the big clock face backlit by the
sunset, its gears turning, a pendulum, a bell, a keeper who climbs a ladder to oil a gear, pigeons. Warm lamps, beams
of evening light with dust. A 640×360 still and a 6 s seamless loop."

*Teaches (techniques, with today's API):*
- Everything seen through openings painted on ONE unlit sky layer at z 1.0 (sky bands with dithered seams, skyline
  plates, lit windows, frosted glass computed per px): exact colours, never fogged. No `sky.glow` block, so the engine
  keeps the painted sky.
- The backlit dial as an area light: point-light samples just outside the rim (`addAreaLight`), not one light at the
  centre (soaked by the gears); the glazing frame `occ: 0`.
- Interior beams as additive fx shapes (`fx.band` / `fx.poly`), three nested lengths = three flat levels at alpha
  0.020 / 0.022 / 0.026, `fx.style({ blend: 'add', z: 0.2 })` so the near frame stays dark; a light × stone MIX ramp so
  warm air over violet stone keeps its hue. Today a beam with soft, broken edges or dust in it can also be a
  `fx.veilRect` / `fx.plume` (`scenes.md` §8.18), and the mix ramp comes from `litRamp` (`light.md` §14).
- Speckle control: teeth, chains and bars `occ: 0`, `lights: { shadow: 2, soak: 40 }`, `grade.dither 0` (isolated px
  3.6 % → 2.3–2.9 %).
- Loop: every motion a function of `r.time` with whole cycles per 6 s (gears R = 1.25·N so any two mesh; a gear with
  N teeth and S spokes loops when T·S/N is whole), `env.loop` (then: `lights.breath 0`).

*Shortfalls:* straight-edged walls and landings, little hanging growth; the keeper is small for a figure in a scene
(27 px; `characters.md` §1 gives 40–64 px for a subject); the band under the dial is a muddy mid-value;
more stray single px than the engine renders; the lamp flicker changes ~5.6 % of the frame every frame (visible in the
motion map) — keep flicker on big walls within ±5 % smooth, or ≤ ±10 % stepped.

### glasshouse-afternoon

| file | what |
|---|---|
| `made-with-engine/glasshouse-afternoon.png` / `@2x.png` | still, 480×360 / 960×720 (4:3) |
| `made-with-engine/glasshouse-afternoon-loop.mp4` | 6 s seamless loop, 1920×1440 (×4), H.264, 180 frames at 30 fps, 0.69 MB |
| `made-with-engine/glasshouse-afternoon-loop.gif` | the same loop at 960×720 (×2), 15 fps, 0.67 MB |

*Prompt (the brief):* "A botanical glasshouse in golden afternoon light: an iron-ribbed glass dome whose lattice casts
shadows across the floor, the wall and the plants; a pond with koi, a gardener on a ladder, a cat asleep on a bench in
the sun; the garden beyond the glass hazy gold. A 4:3 still and a 6 s seamless loop."

*Teaches:*
- The lattice shadow is the darkness map used as a world-space gobo: one transmission function `sunAt(x, y)` →
  `setDarkMap(W, H, data, { tile: 1 })` with `dark 0.9`, `darkAmbient 0.1`; the same function drives beams, mist and
  motes so they all agree.
- Lower fill, stronger key: ambient.near .25 → .09 and sun 1.15 → 1.6 took sun : shadow from 1.2–1.4 : 1 (flat) to
  1.7–1.8 : 1.
- Backdrops from scalloped crown lines (`scallopLine`), not puff masses (which read as bubbles); plants from blade fans
  (`bladeFan`) and small-leaf masses (`markMass`); rotated leaves inverse-mapped (forward mapping left a hole lattice).
- A perspective floor band in a side view: rows 3, 4, 5 … px tall toward the front, z per row from WALL to SURFACE.
- Sky colours and plane tones put into the palette (a cool sky top had snapped to the water ramp).

*Shortfalls:* busier than the engine renders (local contrast .35 vs .14: a lattice on bright sky is busy by nature);
more colourful (hue entropy 3.5 vs 1.8 bits); the gardener is small (44 px; `characters.md` §1); the fx air beams are
fine with this locked camera but would not be rigid in a scrolling scene (mark them `air`, `checks.md` §4); the sky
glow and bloom leave a hard, near-vertical pale-to-tan edge in the dome sky left of centre, which is not a seam.

## 5. Generated with an image model (`generated/`)

Made with `google/nano-banana-2.1/edit`, with crops of the engine renders as STYLE-ONLY inputs. They show range: night
neon, desert sun, underwater, interiors, a poster, a still life, UI, a character sheet, isometric. They are not engine
output — no light was computed, and their art pixels are coarser (each was snapped to its own grid of ~4.3 output px
per art px, so the native files are ~320 px wide, not 640). Use them for composition, light story and palette ideas,
never as proof of what the renderer does, and never as a default subject. The image-model recipe is in §6.

**`generated/rain-neon-night-street.png`** (320×178, +`@2x`) — *Teaches:* a stepped flat lamp cone, neon reflected as broken vertical streaks,
near-black scaffold framing, three flat skyline planes.

**`generated/desert-courtyard-late-sun.png`** (320×137, 21:9, +`@2x`) — *Teaches:* hard late sun with crisp cast shadows, lilac shade, warm bounce under arches,
sky in a few wide bands with dither seams (an engine sky adds undulating edges, a glow and clouds: `scenes.md` §8.9),
a dark foreground wall. Generated at 16:9 and cropped: 21:9 never held a grid.

**`generated/underwater-station-floodlights.png`** (320×178, +`@2x`) — *Teaches:* flat stepped light cones that light the rocks they hit; one warm signal
in a cold scene; kelp silhouettes in front.

**`generated/snowy-dome-interior.png`** (320×238, 4:3, +`@2x`) — *Teaches:* two light colours (cold moonlight beam, warm lamp and stove pools) each lighting
its own area; the beam as a flat translucent shape; framing beams as near-black silhouettes.

**`generated/kitchen-dawn-window-light.png`** (258×172, 3:2, +`@2x`) — *Teaches:* window light as flat bright parallelograms on floor and wall; a bulb glow as two flat rings, not a blur;
a cool corner against a warm beam. The model drew a dark frame round the picture; the file is the picture inside it.

**`generated/hangar-ship-floodlights.png`** (320×178, +`@2x`) — *Teaches:* every light lights its own neighbourhood (a beacon on the
girders, sparks on the hull); flat stepped cones; a pale exterior through the door.

**`generated/storm-lighthouse-poster.png`** (178×320, 9:16, +`@2x`) — *Teaches:* poster format; the beams lighting the rain inside them; a small emitter
lighting the wave crest next to it; lightning lighting cloud undersides.

**`generated/windowsill-still-life.png`** (200×200, 1:1, +`@3x`) — *Teaches:* very large art pixels (one per ~5 output px); hard shadow shapes from a low backlight; a lace
curtain as a dark silhouette.

**`generated/inventory-screen-ui.png`** (320×178, +`@2x`; `inventory-screen-ui-original.png` 1376×768) — *Teaches:* bevelled slot grid, 1 px borders, a pixel font on the art grid, an
emissive item preview lighting its pedestal. Small text does not survive a grid snap (CLOSE reads as CLDSE), so the
original is kept.

**`generated/creature-turnaround-sheet.png`** (320×178, +`@2x`) — *Teaches:* a model sheet with
identical-scale views, a 1 px outline only on the silhouette, an emissive part lighting the shell edge in every view,
a palette row. The strip shows the same art at three scales on purpose.

**`generated/autumn-market-dusk.png`** (320×178, +`@2x`) — *Teaches:* a busy scene that stays readable: warm emitters each light a small
patch, the last sun catches only the highest edges, three hazy hill planes, a dark tree fringe in the top corners.

**`generated/isometric-floating-teahouse.png`** (200×200, 1:1, +`@3x`) — *Teaches:* the light rules survive a 2:1 isometric camera:
clean two-across-one-up lines, lantern pools on the deck, flat stepped clouds.

## 6. Reproducing the generated images

The `generated/` pictures came from an image model given 4× nearest-neighbour crops or whole frames of the engine
renders as STYLE-ONLY inputs, one image per request and a fixed seed, each measured with `refkit.mjs grid` and
reduced to one px per art px (`refkit.mjs downsample`). The recipe, with what fixed a soft first pass:
`references.md` §3.

## 7. What the frames share, and what changes

**Shared by every frame here, and by every work in the style:** the laws of SKILL.md.

**What changes from work to work, and is decided from the brief every time:** the frame's size and aspect; the
camera (side, top-down, three-quarter, a one-point stage); how many planes and what is on them; every silhouette;
every material and its repeating unit; the key's two angles and colour; how dark the darks go; whether there are
outlines; what moves and how. A new work that shares anything from the second list with a gallery frame, without
the brief asking for it, has copied the gallery.

## 8. A brief none of these frames answers

"A field of radio dishes on a dry plateau under a hard noon sun, square." No frame above shows it, and none is
needed: the method is the same as for any input (`references/translate.md` §12 works three briefs through). Take
the steps, never a subject.
