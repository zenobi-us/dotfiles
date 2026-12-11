# Checks: what can be measured

**Read this when:** a frame is ready to be measured; you need the threshold of a row `round.mjs` or `look.mjs`
printed; you want to see ONE light operator, one region or one motion alone; a check fails and you must decide
whether the frame or the band is wrong.

**Passing checks is not the goal. Matching the target (the user's brief and pictures, or the plan and the spec when
there are none) comes first. A check says where to look, not what to do. A frame can pass every band and still be
wrong; a frame that matches its target can fail a band, and then the band is wrong for that subject. Look at the
image first, and only then read the numbers.** Whole-frame numbers do not say what a surface is made of: region and
material checks are §11.

Commands assume `S=<skill folder>` and `PX_PORT` exported in the project folder (`new-project.mjs`
prints the port). Every script prints a one-line summary and exits non-zero on failure. Px thresholds are as at a
360 px short side.

## Contents
1. [The checklist](#1-the-checklist)
2. [Style metrics: look.mjs](#2-style-metrics-lookmjs)
3. [Palette fit](#3-palette-fit)
4. [Rigid background light: rigid.mjs](#4-rigid-background-light-rigidmjs)
5. [Zero console and GL errors](#5-zero-console-and-gl-errors)
6. [Determinism and loop seams](#6-determinism-and-loop-seams)
7. [Motion and boil](#7-motion-and-boil)
8. [Frame time](#8-frame-time)
9. [Load time, memory, size](#9-load-time-memory-size)
10. [Measurement traps](#10-measurement-traps)
11. [One operator, one region, one motion at a time](#11-one-operator-one-region-one-motion-at-a-time)

## 1. The checklist

| check | command | pass | when |
|---|---|---|---|
| looks like its target | `round.mjs` (the frame, beside the anchor at the same scale when one is named, + 4× crops), LOOK, 3 biggest differences in `shots/LOG.md` (`process.md` §9–10) | region by region, mostly a match | every 2–3 changes until `round.mjs` says CAPTURE NOW |
| budget used, handed over | `round.mjs --handover` (`round.mjs --clock`: the verdict alone) | `HAND OVER: OK`, from the capture mark on; before it REFUSED with what is open, unless `--handover --early "why"` (the user asked for speed). Spent levers never end the rounds (`process.md` §1, §9.1) | before you hand over |
| the look list holds | `round.mjs --look` (`process.md` §9; the measured items: the table below) | no item `open` or `FAILS` | every round |
| a UI judged with its UI | `round.mjs` and `shot.mjs` keep a UI deliverable's UI by themselves (`--no-hud`: without; one `--scene` per screen) | the UI's states, icons and panels are judged, not only the scene behind | UI screens, every round |
| big masses are lit forms | `shot.mjs … --view final,normal,light` | facets on every big mass in `normal`; the key models it in `light` (`light.md` §12) | after the blockout, every look round |
| figures read on the lit frame | `round.mjs` prints each actor box's height and its lit-frame check (`figureCheckLit`, `characters.md` §0.6) and crops the two tallest; `figureCheck(fig, { role })` for the drawn figure, `fig.stats()` (`characters.md` §1) | "reads" for every actor; height, head and tones inside the row for its role. With exact masks the round also judges the HEAD: a head group of 24 px or more that stands off its ground fails when its span (`parts.head.range`) is under 0.1 AND `headMark` under 0.15 AND `faceSkin` under a quarter of its px (`<name>: head: one value under this light (spans 0.00), no eye mark, 16 of its 256 px face skin: the face is lost`; cure: a shallower cap or a larger head, `face: true`, the skin mixed with its light in the palette). Figure lines end with the spans of the part groups (`spans body 0.24 · legs 0.04 · head 0.40`): body and legs are printed, not judged | each figure, every round |
| no engine light warnings | `round.mjs` ("page warns", WARNING lines), `--view lightstops` | no light faded by the budget, none inside a solid, no back wall at `occ 255` (`light.md` §2, §4) | every round |
| the light has range | `round.mjs` rows `light range` and `ambient share` (`look.mjs` `lightStats`: the `light` view over the play band, p90 against p10) | ≥ 0.9 stops, floor ≤ 54 % of the key; `stats.ambientCeiling` 0 (`light.md` §10). Flat light is open on a still, loop, film or game, advice on a UI, not judged on a character sheet | every round |
| the value structure holds | `round.mjs` row `value structure` (`look.mjs --ref`): dark share (Oklab L < 0.2), L p5 and edge density against the reference; against a picture of this subject (a photo, your own image as `--anchor` or `--key`) with the screen region furthest off (`(most in the lower-left: 0 % vs 100 %)`), against a gallery anchor without. A photo's edges are held to its style anchor (`… (against the anchor <name>)`) | dark share within 3 points or 40 %, p5 within 6, edge density not 15 % under; OFF = the top lever, `light` (or `focal` for edges alone), "washed" when haze and fill sit over everything (`light.md` §4 day-stack); advice only against `--anchor auto`. A gallery mood key is not judged: its dark share and L p5 stand in a column (`round.json` `value.key`, `judged: false`) | every round with a reference |
| the picture matches by region | `round.mjs` row `layout dE` (with a picture of this subject): mean Oklab colour distance on a 64×36 grid, the worst of the nine screen regions by name and how each differs | under 22 % of the grid off by 14 or more; else `LAYOUT off`: a third of the frame can be the wrong colour while `value structure` says ok. Repaint the largest field in the regions named | every round with a reference |
| the far band keeps its darks | `round.mjs` rows `far band` (L spread p95 − p5 and darks p10 of every plane behind play, against the reference at the same px) and `mid plane %` (px with luma .135–.36) | spread no more than 25 % short of the reference's, darks no more than 7 L above; mid share within 4 points or 35 %. Else `FAR BAND`: real darks on the far layers (voids, undersides; `fog.keepShade`, `light.md` §4) | every round with a reference |
| no mechanical pattern | `round.mjs` row `repetition %`, on the albedo view: one-colour regions compared as size-normalised silhouettes (a shape with 3+ twins is repeated; the cells of a tiled material are not shapes), per plane and screen region; and whole MASSES of one plane that share one outline at other sizes, whatever they are painted with | ≤ 14 % of a plane's or region's shapes, or the reference's worst + 10 points; fewer than 4 masses of one outline, and fewer than 3 that stand in a row on one baseline and agree with each other pair by pair. Else `REPETITION`: vary size 1 : 4 and more, break and overlap outlines, leave the shared baseline (`style.md` §13). Width, height and lean keep an outline; a slumped side, a cut face, a merged pair or an added part changes it. Straight level edges over a quarter of the frame's width behind the play plane print as `RULED EDGE`. Advice; not printed for a character sheet | every round |
| nothing is stamped whole | `round.mjs` row `objects %`, on the albedo view when the round has it: areas that are a px-for-px copy of another part of the frame (from 26 grid units a side at every frame size; empty sky levelled first); with a plan, the twins inside each `group` | under 4 % of the frame, and no area at 3 or more places; no group with twins. Else `OBJECTS` (advice): one object stamped, or two things alike in that part. An area counts when a thing stands inside it (one of its tones is closed in, told by lightness or by hue) or rises whole, 13 units or more, from a field of level or upright layers (the bands of a sky, a level ground line, a wall top), so a one-tone silhouette on a level ground or wall of its own tone counts. Left out: like ends of shadows, clouds or bands, one cap or trunk on two different things, the dithered line between two bands, one shared corner. On a lit frame two like casters throw like shadows: read the albedo view. Look first; then one recipe with a seed per instance, silhouette first (`surfaces.md`, Recipes) | every round |
| each named region reads as planned | `round.mjs` rows `regions` (the plan beside the page is found by itself) and `rounds/rNN/regions.png` with each region enlarged | per region the worst of edge direction, mark size, shade share, tone, against the reference's same region. With no reference a region is read on the px of its own plan shape and held to the tone band the plan's light gives its material (12 L outside is OFF), to the mark size its pattern's `cell` makes as the form shows it, and to more than one tone only where the plan gives a form or a pattern (`translate.md` §9). `REGIONS` is advice | every round, from the first lit frame |
| every plane is lit as a form | `round.mjs` table `LIGHT BY PLANE` (`look.mjs shots/rounds/rNN/final.png` reads that round's depth, normal, light, albedo, sun and shadow views by itself; elsewhere `<name>_<view>.png` beside the frame) | per depth plane: ≥ 50 % of px carry a non-flat normal (25 % on the play plane); light range ≥ 0.5 stops unless the albedo is flat too (light under 0.5 over an albedo of 1.5+ stops = shade painted in); some of the play plane in the key's cast shadow. Sky px are their own band. The round leaves px of an unlit material out (`(N % of it unlit: not counted)`; `look.mjs` alone counts them as flat). In `look.mjs` these are hints; in the round a FLAT PLANE is open on a still, loop, film or game | after the blockout, every round |
| motion covers the frame | `round.mjs` row `motion cover` (a still camera, `--still 2`); `record.mjs --game` / `--motion` print the same line for a clip | ≥ 45 % of 16×9 screen tiles and ≥ 20 % of every depth plane change; dead regions are named ("upper third: static") and move `motion` up (`life.md` §1, §5) | games, loops, films: every round |
| the large masses move | `round.mjs` row `motion by area` (`record.mjs --game` / `--motion` print it for a clip): px that ever change, and every plane over 8 % of the frame as moves / barely / static, with its stillest region | each mass ≥ 6 % of its own px changing (under 1 % = static). Else `STILL MASS` (`life.md` §1) | games, loops, films: every round |
| the key is seen to move | `round.mjs` row `key motion`: the `sun` (else `light`) view at the start, middle and end of the still sample, on px whose ALBEDO never changes | ≥ 3 % of the static px change. Gated only when the page claims a drifting cookie (`stats.key.cookie` and `drift` > 0) that does not show: `KEY STILL` (`light.md` §4). Not measured with `--frame` | daylight games, loops, films |
| the hero reads, face and cloth too | a `boxes()` row with `role: 'hero'` (`figureCheckLit(…, { role: 'hero' })`: an eye-sized mark in the head, a value range in it); `ribbonCheckLit` for a scarf or cape; `figureCover` + `occlusionOverClip` over a clip (`characters.md` §3.1) | "reads" with no face problem; 60 % of the cloth's points ≥ 0.12 (`colorDistance`) off what is behind it; hidden (under half showing) for ≤ 15 % of the clip and ≤ 0.5 s in one run | game heroes, every round and on the final clip |
| figures read in every state, part by part | `round.mjs` row `figures / clip` (the still sample), `record.mjs --game` ("figure over the clip", five samples a second): per actor and STATE, the lit check's problems by share of samples and the colour distance of head, body and legs to what is locally behind them (`__px.figures()` rows carry `parts`; `boxes()` rows `state`) | no problem and no part under 0.12 in over a third of a state's samples. Else `FIGURE OVER THE SAMPLE`: `characters.md` §0.6. "no masks: a hint" = report the actor with `actorBoxFrom` | every named actor, every round and on the final clip |
| the route is played, not hopped | `lintRoute(route)` before the run, `pilot.lint()` / `pilot.report().issues` after it (return the report from `inspect` and `round.mjs` prints the issues as a NOTE; `framework.md` §10.5) | no `standing-jump`, no `jump-over-nothing`, `stuck` false | every recorded game |
| the scene is alive | `round.mjs` row `life` (the page sets `__px.life = () => life.stats`; pilot it with `--step 60`, `--t` or `--input`) | ≥ 6 live kits on screen; a game: ≥ 1 reactive, and `reacted` > 0 after the run (`life.md` §5) | games, loops, films: every round |
| palette count | `paletteBudget(spec)` (`light.md` §14) | under 256 with room for the air's colours | when building the palette |
| style metrics | `look.mjs a.png --ref ref.png` | bands from the refs, with subject gaps explained | after light, at the end |
| palette fit | `refkit quantize` the ref with your palette, then `compare` | mean ΔE ≤ ~2–3, nothing important changes hue | when building the palette |
| rigid background | `rigid.mjs index.html` (fx air counts as light; `--air-planes` exempts small marks placed at a parallax, §4) | light re-formed ≤ 0.30 %, anything changed ≤ 7 % and content off its layer ≤ 0.1 % (`--max-off`) per background layer (the summary prints the worsts) | scrolling scenes, after every light change |
| locked camera | `rigid.mjs index.html --fixed` | report only: what changes behind the play plane | stills, films, loops |
| errors | `shot.mjs index.html --out shots/boot.png --strict` (§5) | `0 console errors, 0 exceptions, 0 failed requests, 0 GL errors`, exit 0 | every build you hand over |
| determinism | `record.mjs … --twice`; two shots + `cmp` | byte-identical | films, loops, stills |
| loop seam | while working: `record --check` (a verdict: OK / CHECK / FAIL, and the CADENCE line: held steps of equal length); at the end: shot `--t 0` vs `--t T` + `cmp`, `record --motion` | identical; SEAM OK (≈ 1–1.6 × mean change); `CADENCE OK` | loops |
| capture time | `record.mjs … --dry-estimate` once; later rounds read `<out>.json` | the final capture starts when NEXT says and ends before the budget (`process.md` §1) | films, games, long loops |
| boil at rest | `record --motion`, read by eye on the motion map (record prints no boil verdict; §7) | lamps lit, nothing moving: ≤ ~0.4 % of the frame changes per frame | lit scenes |
| frame time | harness `perf` step, `--uncapped` | p95 well under 16.7 ms, with headroom for weaker machines | games, interactive pages |
| gamepad | harness `{"pad": {"buttons": [0]}}` step (§8) | the game reacts to a standard-mapping pad as to the keys | games that promise a gamepad |
| load / memory / size | harness `eval` + `build-single.mjs` | ready, heap, GPU bytes, file size within the budget you set | shareable builds |

**The measured look items** gate while they fail and take no tick then. A failing one prints
`WARNING: <id> — <measure>: <rule> (ref.mjs <file> <§>)`; the limits are `LOOK_LIMITS` in `scripts/lib/measure.mjs`.

| item | measured as |
|---|---|
| `lone-px` | px with no equal 4-neighbour: under 1 % of the frame (`look.mjs`'s `isolated` band is the looser 2.5 %) |
| `two-values` | each connected part of a plane over 2.5 % of the frame (sky and near frame left out), each named plan region of that size, and a whole plane behind the play plane of 5 % or more that stands in parts, spans 0.5 stops in the `light` view (log2 p90 / p10; where that view clips, at light 2+, the light is read from `prelut` over the albedo). With the `normal` view the line says the cause per mass: `a flat face: N % of its px carry a normal`, `a lone face: N % of its normals point one way` (80 % or more), or normals `in more than one direction: the key is too weak against the fill to model it` (a stronger key or less ambient on that plane, `light.md` §12). Though a span passes, it also fails on a named flat or lone face with 50 % or more of it at one light value (`region <name>: NN % of it sits at one light value …`: a pool or a shadow crosses it), and on the play plane's largest connected area of one normal and one light value (within a quarter stop) from 10 % of the frame, plan or no plan (`one area of the play plane, NN.N % of the frame at X,Y (WxH), has one light value …`). After `; ` it says what it left: `not judged: …` (a mass at light 2+ with no `prelut` to read), `too small to judge: …`, `… largest flat area was not read (…)` |
| `headroom` | fails when one final colour holds 30 % of the px at the clamp (albedo × light reaches `litClamp` on a channel), or 30 % of the px at light 2 or more (the top of the `light` view, whatever `litClamp` the page set), and 2.5 % of the frame; at the top of the view a colour of ONE albedo tone counts only near the clamp itself (brightest channel at 0.8 of `litClamp`): a dark surface in one tone passes. The line says how many albedo tones land on that colour (`where 24 albedo tones land on it`, `all of one albedo tone`). It also reads each surface (connected lit px at one depth, albedo neighbours within 0.12 Oklab): `NN % of the lit side of <a surface at X,Y (WxH) | region NAME> is one colour at litClamp C, #rrggbb, on N.N % of the frame` fails from 60 % of the lit side (its px at half of its p90 light or more) and 1 % of the frame |
| `plane-shares` | each plane behind the play plane 8 % or more, sky + play 85 % at most, a near plane 10–20 % in 2 tones or more, under 60 % of its inner edge in straight runs. Tones are counted per connected near shape at one depth, from 0.5 % of the frame (`a near shape is one tone: N.N % of the frame at X,Y (WxH), #rrggbb`: under two colours hold 8 % of it and its commonest holds 50 %); a one-colour block of that size in a toned shape likewise (`a flat block of a near shape is one tone: …`); `the near plane is one tone` when every near shape is such a cut-out or none reaches that size |
| `lamp-ramps` | `prelut` against `final`; `lights.dither` .02 at most; emissive 90–130 on each row of the page's `lights()` that carries `emis` (the pages of `new-project.mjs --kind`: the body of a plan lamp; with no such row, only a plan lamp body over 130 is named). Five readings: (1) a connected area from 30 px (at a 360 px short side) whose hue moves 30°, named with its box, the colour it snapped to and the plan ramp that holds it; (2) `a glow ends in a hard edge the snap made: N px …, take #a beside #b on one surface, over the lit cap, where prelut is smooth: a disc or a ring round the emitter` (one albedo colour lit to 80 % of `litClamp` or more, a step of 0.045 Oklab in the frame; it takes the albedo and light views and the page's env, `litClamp` 0.7 where it sets none); (3) `an area of N px …, inside lamp K's radius, loses the pool's hue at the palette snap: prelut is about #a there, the frame #b`: pale px (`prelut` chroma 0.012 or more) that keep under a quarter of it, in areas from 4 × the px of (1) (`light.md` §14); (4) `a glow is cut into rings where nothing is lit (the sky | a plane behind the play plane): …`; (5) `rings round lamp K (at X,Y): 4 of the 32 rays out of it cross N bands of W px or under that the snap made (3 at most), …`: make the light `soft: true`, intensity .3–.5 (`process.md` §5), or its ramps fewer and wider. (3) and (5) need a lamp the page's lights or the plan name. What was not read ends the row after `; `, failing or passing (`… were not read (no lamp is known: …)`, `a glow's rim was not read (…)`). Not seen: §1.1 |
| `own-shadow` | daylight frames: a named region whose shape casts lies 50 % at most in the key's cast shadow (the `shadow` view); `expect: 'shade'` is not judged |
| `reads-at-1x` | only the rows of the page's `boxes()`: each stands off what is behind it, part by part, and in a recording is no `FAINT MOVER` (§7). With no row the item stays `open` and only a hand tick holds it: first return a row for every person, animal and named prop, the hand-built too (`still.js` and `loop.js` return one per plan shape marked `figure: true`, `game.js` the hero); `record.mjs` then prints `movers UNVERIFIED`, which is no pass (§7); for a plan `figure: true` shape with no row `--tick` is refused |
| `cadence` | `record.mjs`: every held step the same whole number of frames |
| `opening-view` | no named region cut by the first view or starting under 15 % of a view past its edge; the hero's box whole in it |
| `walks-through` | `main.js` run in Node, one direction held for 1800 ticks: no stop of 6 ticks or more short of the world's end, never cut by the frame |
| `view-drawn`, `limb-split`, `whole-px` | a character: the page's figure rows (`characters.md` §19) |

### 1.1 Not seen

What the measures above pass without having looked: the sheet and a 4× crop are the check for each.

- **`lamp-ramps`**: a glow cut into rings on a play-plane surface under the lit cap, its colours within 30° of
  `prelut`, or over a FORMED plane behind (px with a normal: the row counts them); a pool in a few WIDE bands, or a blotchy stepped contour in three bands or fewer, of its surface's own
  hue (a ring is a band up to 2.2 % of the shorter side wide; under about 3 px the frame follows `prelut`); a pale hue loss under 4 × the hue limit,
  or outside every lamp's radius; the emissive of a lamp body that neither a `lights()` row (`emis`) nor the plan
  states (one you paint, a `createLamp` fixture). The pages soften only a plan lamp placed INSIDE the box of a pane
  or opening that lies inside the box of another shape of its plane: a lamp beside its pane, a kit lamp and an
  `addLight` of your own stay plain point lights.
- **`two-values`**: the play plane's flat area where the light is 2+ and `prelut` or the albedo is missing, or
  where the px sit at the clamp (from 50 % of the plane the row says `was not read`); a textured slab at light 2+
  can read smaller than it is; a flat slab BEHIND the play plane is judged only as a whole plane (FLAT PLANE),
  from 5 % of the frame (`too small to judge`); with no plan region on it, a flat slab that a pool or a beam cuts
  into parts under 10 % of the frame each passes. No row reads the light of the whole frame.
- **`headroom`**: a pale thing under 1 % of the frame, or one whose albedo steps are over 0.12 Oklab apart; a pool
  flat at the clamp on under 60 % of its surface's lit side (read its steps on `prelut`); with
  no light environment (a picture from files) the clamp is taken as 0.7 and no surface in one albedo tone fails.
- **`plane-shares`**: a near shape under 0.5 % of the frame. A flat block passes where 8 % of another tone lies within
  half its thickness: a bar with a toned mass all along it, or 12 px wide with a 1 px edge row. **`ground-face`**: nothing on the frame; the round
  repeats the plan's line while `plan.json` has a `cast: 'slab'` face over 12 % of the first view, and a tick ends
  it whatever the face looks like.
- **The light's range** with a tenth or more of the play band at light 2+ is a lower bound (`CAUTION`,
  `NOT READ`): lower the light, then it is read. **A gallery mood key** is never judged. **The order of the open
  list** between a light fault and failing figures goes by estimated sizes: a named region by its plan box inside
  the view, a figure by its mask px. **The test strip** is checked by no round.
- **Figures.** A face left as a strip of skin under a cap or hair with a dark brow band has the head span, eye
  mark and skin count of a face that reads: the round prints `reads`. The head is judged only from the page's
  `figures()` rows with exact masks, on a head group of 24 px or more, seen from a side that shows a face, that
  stands off what is round it (`parts.head.ok`). Body and legs spans are printed, never judged. `faceSep` reads
  VALUE: a face that differs from its hair in hue alone is reported under a coloured key, and so is one under hair
  of another value whose top takes the skin's; a bald head is not asked. Under 12 px of skin the marks are held to
  the whole face's median, lines included. `limb-split` compares a pair's declared mid tones, not
  the cells that touch: a near limb's dark edge can meet its far twin with no seam.
- **Movers** (§7). One px that shows 2 px of travel passes its whole box: a body whose breath is 1 px passes on a
  tail tip, an ear or a blink 2 px across, and on anything else that changes inside the box. A few px in the pass line's count (`N of its M changed px show it`) is one small part: give the
  mover a tighter box. A change in place 2 px across (an eye that opens, a flame) counts as travel, and
  so does a 1 px creep on a diagonal. With a moving camera nothing is measured. A mover of `plan.json`: any change in
  its box, however small. A box with more states than the measure keeps (4,194,304 px of box content a clip) is read by
  the px across alone (`movers UNVERIFIED`). A still is
  not asked for movers, and a `DECISIONS.md` left as the template reads as a still.
- **`objects %`, `refkit.mjs objects`**: px-for-px copies only, never a copy at another size, mirrored or with
  its own texture. A one-tone thing joined to a ground or wall of its own tone counts only where that edge is level
  or upright and the field behind lies in level or upright layers: on a sloping or uneven ground line it reads
  0 %. Things alike only in part read 0 % (one crown on trunks of other lengths, one cap on bodies of other
  heights). Not found: a bare post on a ground of its tone (with a cap or a crossbar it is), things stamped on a ground of per-px noise. At a shorter side other than 360, 180 or 120 px the frame is resampled, and
  things 1 px apart in size count as copies. With no albedo view, an end with a tone of its own
  (the shaded cap of a cloud end) counts as `two things alike in that part`. A picture with edges soft over two px
  or more (an upscaled video frame, a photo) is not judged reliably. Blocks, boards or tiles of ONE tone that agree in a patch are left out as a
  material; a pattern that repeats whole, tile by tile, is named.
- **`repetition %`**: masses of one outline at other sizes are found only where WHOLE masses (three in a row, or four)
  show a clean skyline; where nearer things cross it no `REPETITION` is printed, and nothing else sees scaled copies.
- **Cast shadow.** `own-shadow` reads how much of a region lies in shadow, not the shadow's shape: the ground
  beside the whole length of a thin upright form caster is shaded for its thickness × `casterThrow`; a thin thing that LEANS throws only its chord × `casterThrow`; a thin SOLID (`occ` 255) caster of
  1 to 2 px more than 8 px from its receiver can show as two half-tone lines. A thin upright's line is a half-tone
  band 6 to 8 px wide with stray darker px, mottled under a body on legs (`spread` 0: a clean line); a mass taller
  than `casterDist` throws only the cap (`light.md` §22).
- **Turned parts** (`motion.md` §2): the stair of a turned edge, pieces 4 px thin and under, a ridged face that
  is one tone where its ridges run along the key; on the loop page a turning part takes nearly one light at the
  step where its length lies along the key's direction in the picture. A FLAT face (no normal) is one tone at every
  step: only `createPart` says so, once, on the console (60 % of the art flat, a steady turn).
- **The starter** (no `--kind`): `sky-built` cannot pass (it has no sky layer); its first round prints
  `FLAT REGION` [advice] for the sky band.

## 2. Style metrics: look.mjs

```sh
node $S/scripts/shot.mjs index.html --out shots/final/a.png --view final,depth  # depth lets look find the near frame
node $S/scripts/look.mjs shots/final/a.png --ref ref/closest.png
node $S/scripts/look.mjs shots/final/a.png --ref ref/a.png,ref/b.png --maps shots/final/maps
```

Measure engine captures at internal resolution (`--scale 1`). Luma L is Rec.709 luma of sRGB bytes, 0–1.

| metric | what it measures | generic band | `--dark` band | `--calm` band | when it fails, look at |
|---|---|---|---|---|---|
| `isolated` | px with no equal 4-neighbour | ≤ 2.5 % | ≤ 2.5 % | ≤ 2.5 % | `--maps` red px: light occlusion fans, rotated edges, dither, thin parts. Stars, sparks and glints are deliberate 1 px marks (`style.md` §3) and count here. The round's `lone-px` item holds the same number to 1 % |
| `flat` | share of 9×9 windows with L range < .04 (non-dark) | ≤ 22 % | ≤ 22 % | ≤ 50 % | big untextured areas, a light pool resolved to one tone |
| `contrast` | median 9×9 L range | ≥ .11 | ≥ .06 | ≥ .05 | flat albedo, too much fill light |
| `largestFlat` | largest one-colour region (non-dark) | ≤ 2.5 % | ≤ 2.5 % | ≤ 2.5 % | `--maps` yellow: a wall or sky band with no variation |
| `planeDark` / `planeMid` / `planeLight` | share of L < .135 / .135–.36 / ≥ .36 | dark ≤ 40 %, others info | info | dark ≤ 40 %, others info | value planes against the reference's |
| `black` | L < .045 | info | 5–30 % | info | crushed blacks (lift to the palette's ink) |
| `hueEntropy` | hue spread, 10° bins | ≥ 1.5 bits | ≥ 1.5 bits | ≥ 1.5 bits | one-hue mush, or a rainbow |
| `dead8` | 8×8 blocks with L range < .02 and mean < .135 | ≤ 15 % | ≤ 35 % | ≤ 30 % | featureless dark (a dark scene needs ink < room black < strands) |
| `frameVsScene` | near frame median L − scene median L | ≤ +.02 | ≤ +.02 | ≤ +.02 | a near frame lighter than the scene it frames |
| `hot` | L > .75 and S > .5 | ≤ .5 % | ≤ 1 % | ≤ .5 % | saturated highlights; only small emitters may be hot |
| `palette` | distinct colours | ≤ 256 | ≤ 256 | ≤ 256 | a missing palette snap |
| `lumP50`, `satP50` | median luma and HSV saturation | info | info | info | overall key and colour against the reference |
| `calmSteps` | value steps the flat (calm) areas hold: colours with ≥ 2 % of the flat px | info | info | ≥ 3 | one flat fill over a big calm area; give it 2–4 large steps with narrow seams (`scenes.md` §8.21) |

How the bands work:
- **Without `--ref`:** generic pixel-style bands, as in the table. Add `--dark` for night and cave scenes, `--calm`
  for frames with big calm areas on purpose (open sky, water, a plain wall over half the frame); `--calm` keeps
  `largestFlat` at 2.5 %, since a calm area is steps, not one fill.
- **Style rows and subject rows.** Four metrics follow the SUBJECT, not the style: `planeDark`, `black`,
  `hueEntropy`, `hot`. Outside a generic band such a row prints `NOTE (generic; a subject metric: not counted)` and
  does not fail the run; against `--ref` it is judged like every other row. The other rows are style rules and
  FAIL. The last line counts both: `look: FAIL — 2 of 9 banded metrics outside their band (isolated, largestFlat);
  7 pass; 1 subject metric outside its generic band, not counted (hueEntropy) over 1 image(s) (generic bands, calm)`.
- **Upscaled exports** (a 2× or 3× file) are reduced to their native px first. Bloom and additive fx add colours
  after the palette snap, so `palette` can exceed the registered palette on a correct frame.
- **With `--ref`:** each band is the range of the reference set, widened by 15 % plus a small absolute slack, on the
  side where failing is possible. `isolated`, `largestFlat` and `palette` always use the generic band (§10).
- **Declared framing ink:** `--frame x,y,w,h` (repeatable, native px) or `--frame near` (every px nearer than `--near`
  in the depth view: a round's `final.png` has its `depth.png` beside it) leaves a framing band out of `dead8` and `flat`, so the numbers show the dead areas inside the
  scene. The frame itself still needs shape and a rim (`scenes.md` §8.10).
- **Where the largest flat region is:** its box and colour are printed under the row; a net of thin lines (mortar,
  grout) is named as a net and not counted. `--maps` outlines it and the dead blocks. `round.mjs` prints it as the
  row `largest flat %` with its box (`box 101,27 219x24 #649dd8, the upper-centre`) and, past 2.5 % of the frame
  (or 1.2 × the anchor's), as `WARNING: FLAT REGION — one colour holds N % of the frame …`, shown in the "now flat"
  crop of the sheet: the `plain` lever's gap.
- **Several references:** `--ref a.png,b.png` or a repeated `--ref` (`--ref a b` treats `b` as another frame to
  judge). Diverse references make bands so wide that almost anything passes: `look` names the metrics whose
  references disagree by more than 2×; judge against the closest reference alone too.
- **Near frame:** `look` reads `<name>_depth.png` next to the frame when it exists (z < `--near`, default .2).
  Otherwise it uses the outer 8 % ring.
- **Exit codes:** 0 all pass, 1 a metric failed, 2 bad arguments. `--no-fail` always exits 0; `--json`: only JSON.

In practice a blockout and the grey starter fail the flat band by design (check bands after the light and detail
steps), and a finished scene can fail a band its subject causes: a sunlit scene under a fine lattice measured flat
7.2 % against 16.4. Keep calm zones calm and explain the gap; do not blur the subject.

## 3. Palette fit

Snap the reference to your palette before painting with it. If the reference cannot survive your palette, neither
will your frame. Export the registered palette from the page, quantize, compare:

```sh
cat > checks/palette.json <<'EOF'
{ "steps": [
  { "goto": "index.html" },
  { "waitFor": "window.__px && __px.ready", "timeout": 20000 },
  { "evalToFile": { "expr": "import('./engine/pixelcore.js').then((m) => JSON.stringify(m.getPalette('starter').map((c) => '#' + c.toString(16).padStart(6, '0'))))", "out": "checks/pal.json" } }
] }
EOF
node $S/scripts/harness.mjs run checks/palette.json
node $S/scripts/refkit.mjs quantize ref/a.png checks/ref_snapped.png --palette checks/pal.json
node $S/scripts/refkit.mjs compare ref/a.png checks/ref_snapped.png --diff checks/snap_diff.png
```

Replace `starter` with your registered palette name. Read `mean dE` from `quantize`; Oklab ΔE × 100, where about 2 is
just noticeable. Then LOOK at `snap_diff.png`: a palette with no near-black lifts the darks and greys the blues while
`compare` still scores about 80, so do not trust the score here.

## 4. Rigid background light: rigid.mjs

The rule: behind the play plane, every light, haze, fog, sky and dither term is a function of the pixel's own layer
position. A background layer may only translate when the camera moves. It must never re-form, and it must still look
lit.

```sh
node $S/scripts/rigid.mjs index.html --out shots/rigid/r.png  # scrolling scenes: pans 8 and 64 px
node $S/scripts/rigid.mjs index.html --moves "8;160" --axis x  # add a long pan
node $S/scripts/rigid.mjs index.html --still  # + a still camera 15 ticks apart
node $S/scripts/rigid.mjs index.html --fixed --out shots/rigid/f.png  # locked camera: report only, exit 0
node $S/scripts/rigid.mjs index.html --nofx  # weather drawn with r.fx left out
node $S/scripts/rigid.mjs index.html --noair  # only fx marked as air left out (below)
node $S/scripts/rigid.mjs --selftest  # proves the check catches a known-bad mode
```

- **Pass:**
  - light re-formed ≤ 0.30 % of each background layer's px per move (`--max-light`);
  - anything changed ≤ 7 % (`--max-total`; bloom and animation count here);
  - content OFF ITS LAYER ≤ 0.1 %, at least 24 px (`--max-off`): albedo that changes under the paused move and is
    found again at one other shift is a body at another parallax (`object`) or one that stays on the screen
    (`screen`): a kit on a plane drawn without the camera (`life.draw(batch, 0, r.camera)`), a mover placed in world
    px on a far layer. It fails however small. Marks that shear line by line (a rigid `createPerspPlane` with
    `pNear` > `pFar`) are classed `rows`: reported, never gated;
  - with `--still`, light changed ≤ 1 %. A plain scene passes at 0.00–0.03 % of light re-formed; the rest is bloom.
- **No background, no verdict.** When no plane behind the play plane shows (the layer table lists none with a
  parallax under 1, or none holds 200 px of the view: the template plan of `new-project.mjs --kind`) it prints
  `rigid: NO BACKGROUND - …: there is no background to check. This is not a PASS and not a FAIL of the rule. …`
  and exits 0 (JSON: `pass: null`, `background: false`, `noBackground`). Do not report it as passing: run it at a
  camera that shows the background (`--cam x,y`). Exit 1 is a FAIL, or a camera that could not be moved.
- **Heat maps** (`--out`): red = light re-formed, blue = bloom, magenta = scene. A `.png` out is a prefix
  (`r_move_8_0.png`, `r.json`); a folder stays a folder.
- **Locked-camera work** (stills, films, loops): camera rigidity does not apply. Use `--fixed`: no camera moves, and
  it reports what changes behind the play plane over 15 ticks. Without it, per-frame fx air beams over a background
  layer fail: fine for a locked camera, wrong for a scroller.
- **Intentional moving fx (rain, snow, grit, drifting fog banks, sparks) are not background light, and must not
  fail the check.** Without a switch, `rigid` counts every `r.fx` primitive over a background layer as light that
  re-formed (screen-anchored rain fails). Two switches:
  - `--nofx` adds `?nofx=1`: the app drops every `r.fx` primitive and sets `app.fx = false`. Draw any other per-frame
    weather behind the play plane only `if (app.fx)`. It also drops glows, streaks
    and blinking far windows drawn with `r.fx`, so those go unchecked.
  - `--noair` (narrower, preferred) adds `?noair=1`: draw weather and moving volumes under
    `r.fx.style({ air: true })` and every app drops just those (`renderer.fx.skipAir`); no page code needed. Glows,
    streaks and layer-anchored blinking stay in the check (`life.md` §3, `scenes.md` §8.19).
- **The kits and the check** (`life.md`): `createWeather` sheets and `createPerspPlane` rows are air PLACED AT A
  PARALLAX. By default `rigid` counts every air mark as light and says what it found. `--air-planes` exempts SMALL
  marks that slide at their plane's rate; never a veil (soft or large air: over 4 px both ways) and never air that
  stays on the same screen px. So a perspective plane keeps `pNear` > `pFar` (never flatten it to pass), or runs
  `rigid: true` (its marks are then objects in the albedo). Kits on a `plane` and the movers are objects too. Under
  `--noair` a plane's baked plate must hold the picture alone. Lamp spill (`env.areas`), `env.rim` and `fog.layers`
  are in the check as they are; a lamp that kindles DURING a move shows as changed px: run the check with the lamps
  in a steady state.
- **A background volume passes as it is** when its parallax and its shape are anchored to its own layer (`fx.veil`
  at the layer's parallax, `scenes.md` §8.18): 0.00 % on the mid layer, 7.0 % with its noise on the play plane.
- **What breaks rigidity:**
  - screen-space noise or haze;
  - glows drawn per frame over far layers in screen px (draw them at `liveFromLayer`, `scenes.md` §8.19);
  - fx beams in a scrolling scene;
  - animated noise in fog;
  - a background layer with parallax exactly 1. It joins the play plane's scroll class whatever its z.
- **Bloom** of play-plane lamps sliding over a dark background counts in `--max-total` ("changed"), not in "light".
  If it fails there, lower `bloom.intensity` or `radius` near the background (`light.md` §5).
- **Rigid must not mean flat.** A fix that makes the background dead is the wrong fix.

## 5. Zero console and GL errors

```sh
node $S/scripts/shot.mjs index.html --out shots/boot.png --t 0 --strict
```

- `shot.mjs` prints `shot: 0 console errors, 0 exceptions, 0 failed requests, 0 GL errors` on every run; with
  `--strict` the line ends ` — --strict: OK` (exit 0) or ` — --strict: FAIL` (exit 3, on any count above zero).
- `harness.mjs` takes a command first (`shot`, `run`, `probe`); its `--strict` fails on `console.error`, uncaught
  exceptions, failed requests and GL errors (exit 2).
- `record.mjs` exits 3 when the page threw.
- **GL errors** are the lines Chrome logs for the page's WebGL context (`WebGL: INVALID_…`), so neither script
  needs a debug flag. The renderer option `debugGL` (`rendererOptions: { debugGL: true }`) calls `gl.getError()`
  after every pass, which is slow; turn it on to NAME the pass: `__px.stats().glErrors` and `passesOff` (a pass
  that failed to build falls back to a neutral texture, so the frame looks "almost right" while light is missing).
- Check every size and format you ship: `new-project --size` presets, `?q=low|med|high`, and each scene or room.
  Check the single-file build too (`build-single.mjs`, opened over `file://` or served).

## 6. Determinism and loop seams

- **Same input, same frame.** Seeded rng only, never `Math.random`. Count time in ticks, never wall-clock time.
  ```sh
  node $S/scripts/shot.mjs index.html --out shots/det/a.png --t 2.5
  node $S/scripts/shot.mjs index.html --out shots/det/b.png --t 2.5
  cmp shots/det/a.png shots/det/b.png && echo deterministic
  node $S/scripts/record.mjs index.html --out clips/c.mp4 --seconds 4 --twice  # fresh page each pass, every frame compared
  ```
  `record --twice` ends with `--twice OK: all N frames byte-identical`, or `--twice FAILED` naming the first frames
  that differ (exit 1).
- **Loop seam:** `--t 0` and `--t T` must be byte-identical. Then `record --motion` compares the seam (last → first
  frame) with the mean change per frame (seamless loops measured 0.91–1.6 × the mean, a non-loop 3 ×).

  Common breaks:
  - a time-driven env field without `env.loop` (light breath 4.2 s, shaft sway 24 s, breathe 6.5 s);
  - `createParticles`, springs or chains, which simulate state;
  - `windAt`, which is not periodic (use `loopWind`);
  - a fractional cycle count;
  - a one-time event keyed to the loop's start, or a stepped flicker whose step lands on the seam (`scenes.md` §8.29).

  `record --check --motion` ends with `SEAM OK / CHECK / FAIL` and the likely cause (`formats.md` §5).

## 7. Motion and boil

```sh
node $S/scripts/record.mjs index.html --out clips/rest.mp4 --seconds 4 --motion  # writes clips/rest.mp4.motion.png
```

`record.mjs --game` is the same for a PLAYED clip or a pan: no SEAM verdict (`--no-seam` alone drops just that), and
the camera is taken out: each tile is compared at its own plane's shift (the page's `state().cam` per frame, else
estimated from the frames, and it says so), so the map shows what moved in the world, not a solid field.

The motion map is the frame dimmed, with per-pixel change counts as heat. A boiling wall shows as a solid hot area,
flicker as hot palette-band edges, and noise as scattered hot px.
- **At rest, with lamps lit and nothing meant to move:** ≤ ~0.4 % of the frame should change per frame.
- **What `record.mjs` judges** (`--motion`, `--check`): the cadence of held steps (`CADENCE OK`, a CADENCE WARNING
  with the uneven holds and the even step counts, or a note), a `FAINT MOVER` and, on a character crop, marks that
  change silhouette. A `FAINT MOVER` is a row of `boxes()` that stays in place and whose px change, but either
  nowhere 2 px across (`… none of the change 2 px across`) or only as edges that go 1 px (`… all of it edges that
  go under 2 px`): a 1 px breath of a shaded body, a shade that shifts inside a still outline. A pass names what
  carried it: `record: movers - 1 mover(s) move 2 px or more: name (N of its M changed px show it, first at x,y)`.
  A mover `plan.json` lists (not for a still) fails only when no px of its box change, and passes as `… of the plan
  change in the clip (how far is not measured)`; boxes in which nothing changes are `taken for still things, not
  judged`. Only what `boxes()` names is measured: with a still camera and no row, or a plan shape marked
  `figure: true` without a row of its name, record prints `record: movers UNVERIFIED - …` (in the facts file:
  `unverified`, and no passing `reads-at-1x` row): not a pass.
  Watch each box at 1× (what a pass misses: §1.1). No line judges flicker or boil: that is this map, by eye, and
  the round's `motion by area` row.
- **Fix:** flicker the flame's own pixels, not its cast light: a ±10 % smooth flicker on one lamp triples the px
  that change (keep the cast light within ±5 %; stepped flicker in a loop with `stepFlicker`, `scenes.md` §8.12,
  §8.29). Never let fog, haze or a DAPPLE cookie drift in a lit scene
  (it morphs: every px re-snaps). The moving key of a day scene is cloud shadow (`sun.cookie.kind: 'cloud'`): flat
  masses that translate by whole px, so only their edges change (`light.md` §4).
- **A moving mass is not boil.** A sea whose rows slide, crest marks and cloud shadow change px every frame on
  purpose; judge boil on a frame with those kits still (`?nofx=1`, a paused life manager) or by the map's shape:
  boil is a solid hot area, a moving mass is hot edges.

## 8. Frame time

```sh
cat > checks/perf.json <<'EOF'
{ "steps": [
  { "goto": "index.html" },
  { "waitFor": "window.__px && __px.ready", "timeout": 20000 },
  { "perf": { "seconds": 4 } },
  { "eval": "__px.renderer.bench({ frames: 60 })" }
] }
EOF
node $S/scripts/harness.mjs run checks/perf.json --uncapped --strict
```

- **`perf`** prints ms per frame (avg, p50, p95, p99, max), frames over 20 / 34 ms, long tasks, heap MB and the
  renderer stats. Without `--uncapped` every frame reads ≈ 16.7 ms.
- **`bench`** gives GPU ms per light pass by subtraction. Bounce (gi) dominates: about three quarters of a plain
  scene's GPU time, 80–88 % in a large game. The cost follows the px count: measure your own frame size.
- **Budget.** 60 Hz leaves 16.7 ms. Keep p95 ≤ ~8 ms on the development machine so a machine 2–4× slower still
  holds 60. Check `?q=low` and `?q=med` too. `?q=auto` lets the governor step tiers down after about 4 s of slow
  windows.
- **Per-frame allocation:** steady growth of `heap.usedMB` across a long `perf` run is per-frame garbage.
- `__px.stats().passMs` is CPU submit time per pass, not GPU cost. Use `bench` for the GPU.
- **Gamepad, headless.** A `{"pad": {"buttons": [0], "axes": [1, 0, 0, 0]}}` step plugs in a virtual standard-mapping
  pad (buttons: 0 A, 1 B, 2 X, 3 Y, 9 start, 12–15 d-pad; axes `[lx, ly, rx, ry]`) until `{"pad": null}`. Hold a button
  across a `wait` step, then `eval` the state the press should change, as with a key.

## 9. Load time, memory, size

```json
{ "eval": "({ readyMs: Math.round(performance.now()), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null, gpuMB: Math.round(__px.stats().gpuBytes / 1e6), glErrors: __px.stats().glErrors })" }
```

**The starter, for scale** (the step above and `build-single` print yours): ready in a few hundred ms, JS heap about
20–25 MB, GPU textures about 60–70 MB, a single-file build of about 2.5 MB
(`build-single.mjs index.html --out dist/game.html`; it warns above 8 MB with `--budget`).

**Budgets to set before building something shareable:**

| what | budget | why |
|---|---|---|
| time to `__px.ready` | ≤ 2 s on the development machine | bake lazily per scene; slice bakes (`bakeSceneAsync`) behind a fade |
| JS heap | ≤ ~150 MB | baked layers are CPU buffers too; drop references to old scenes |
| GPU bytes | ≤ ~256 MB | four 640 × 360-class layers with a play plane 1.5 views wide already hold about 70 MB (`stats.gpuBytes` prints yours); a huge scrolling world needs smaller layers or splitting into scenes |
| single HTML file | ≤ 8 MB | audio inlined as base64 can push a build past 11 MB, and the tab freezes at ~700 MB |
| audio | streamed music and ambience; sfx decode capped at 16 MB | `sound.md` |

- After each scene change, re-measure `heapMB` and `gpuMB`. They must return to the same level, not climb.
- Audio: `__px.app.audio.stats()` should show `failed 0` and, for shipped files, an empty `missing` list (`sound.md`).

## 10. Measurement traps

- **Generated references are not pixel-exact.** Gallery renders hold ~2000 colours from bloom and dither: palette
  size and isolated px compare only roughly, so those metrics use generic bands.
- **Light painted into albedo matches statistics and breaks everything else:** in the `albedo` and `light` views,
  lighting a lamp must visibly change the frame.
- **Pass on the wrong build.** Judge the URL, port and folder you mean: the scripts refuse a relative URL when the
  port serves another folder (override: an absolute URL or `PX_ANY_ROOT=1`).
- **Scripts that hang:** set `PX_TIMEOUT=<s>` for any script, and `rigid.mjs --timeout`.

## 11. One operator, one region, one motion at a time

A look that is tuned as one blend cannot be debugged. Each operator has a view or a patch that shows it alone; use
them on the test strip (`references/primitives.md`, The test strip) and whenever a round names a light fault.

| to see | run | it must show | a metric proves little until |
|---|---|---|---|
| the forms | `shot.mjs index.html --out shots/n.png --view normal,depth` | every large mass reads without colour; relief inside surfaces; distinct depth bands | you have seen it go flat with the form removed |
| the material bytes | `--view albedo,material,occluder,emissive` | flat mid-tone albedo with no painted light; each response its own id; back walls not occluders; few emissive px | — |
| the key alone | `--view sun,shadow`, or `--vary 'key={"ambient":{"near":[0,0,0],"far":[0,0,0]},"lights":{"k":0}}'` | a lit side and a shade side on every mass; every standing thing throws a shadow the same way | the key's azimuth moved and the shadows followed |
| the fill alone | `--vary 'fill={"sun":{"intensity":0}}'` | shade that holds one readable step, near darker than far | — |
| lamps and bounce | `--view light,lightstops,gi` | every pool lands on a surface and falls off in even steps, not hard bands (a light with no fixture is `soft: true`); no emitter without a pool | a lamp moved and its pool followed |
| contact and crevice | `--view occlusion` | feet, joints, recesses and the plane behind a nearer one are anchored | `bakeOcclusion` removed and the frame floated |
| the air | `--view fog,haze,shafts` | `fog`: each plane its own haze share; `haze` and `shafts`: beams and area glow between planes (black when the scene has neither); no haze on the play plane's darks unless meant | — |
| bloom and the snap | `--view bloom`, `--view prelut` against `final`; `round.mjs` names each area whose hue moves or pales at the snap, each glow that ends in a hard edge or in rings, and rings round a light (look item `lamp-ramps`) | glow only round real emitters; no rings or hue jumps at the snap | — |
| a reflection | `--view material` (where `reflect` > 0) and `final` at 4× | what stands across the line, flipped, in the surface's own ramp; lights as streaks | the thing above moved or changed and the reflection did |
| one region's material | `refkit.mjs regions <render> [ref] --plan plan.json --sheet shots/regions.png` | the 4× crop reads as its material to someone who does not know the brief | — |
| stamps | `refkit.mjs objects <render>` (px-for-px copies, best on the albedo view); `objectSpread` on a set | no two whole things alike | a deliberate copy was flagged |
| one motion | `shot.mjs index.html --out shots/cycle.png --at a=0 --at b=8 --at c=16 --at d=24 --box <name>` | the extremes differ; whole px; no frame that is a blend which never existed (`shots/cycle_box-<name>.png`: the figure's crops, when it is small in the frame) | — |
| the rigid rule | `rigid.mjs index.html` | PASS with its default camera moves | a screen-anchored term was added and it failed |

Prove a metric responds to its knob before tuning against it: change the knob, re-run, and see the number move the
right way. A PASS means "not obviously off", never "matches".