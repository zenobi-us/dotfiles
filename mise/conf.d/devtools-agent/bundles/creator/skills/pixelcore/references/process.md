# Process: brief to finished work

**Read this when:** you plan the time of a build, are inside the look rounds, need the lever list `round.mjs` names,
want a critic pass, or a round keeps naming the same difference.

How to spend the time: decide, block out, light, then detail and move. SKILL.md holds the workflow and the frame
spec, and `references/translate.md` the pass from any input to a plan; this file is the clock, the hand-over, the
one-file blockout, the look rounds and their levers. Paths are relative to the skill folder. Commands assume
`S=<skill folder>` (set it yourself) and that `PX_PORT` is exported in the project folder;
`scripts/new-project.mjs` prints the port. Px numbers are as at a 360 px short side.

## Contents
1. [Pick a plan by time budget](#1-pick-a-plan-by-time-budget)
2. [Brief → one page of decisions](#2-brief--one-page-of-decisions)
3. [References](#3-references)
4. [Blockout](#4-blockout)
5. [Light](#5-light)
6. [Detail: the quality levers](#6-detail-the-quality-levers)
7. [Motion](#7-motion)
8. [Sound, capture, check](#8-sound-capture-check)
9. [The build → look → fix loop](#9-the-build--look--fix-loop) — 9.1 [levers](#91-levers-where-the-rest-of-the-time-goes), 9.2 [a character or model sheet](#92-a-character-or-model-sheet)
10. [Judge against the reference](#10-judge-against-the-reference)
11. [Keep what is better, revert what is worse](#11-keep-what-is-better-revert-what-is-worse)
12. [Critic passes](#12-critic-passes)
13. [Time traps](#13-time-traps)

## 1. Pick a plan by time budget

**Use the whole budget. The first working version is a blockout, not the deliverable.** It usually arrives at
30–55 % of the budget, and stopping there is the commonest failure: flat masses, round-blob texture, empty calm
areas, small figures. The quality comes from the look rounds after it works (§9), which are binding, so the clock
and the rounds are one command, `scripts/round.mjs`.

- **The budget** is the user's. If none is given, plan 45 min for a still or a UI screen and 90 min for a loop, a film
  or a small game, and say so in the first message.
- **Start the clock first.** Elapsed time is easy to misjudge. The first command of the job:
  ```sh
  node $S/scripts/round.mjs --start --budget 40 --kind still  # writes .t0, prints the ROUTE of the kind: what to read, by when
  node $S/scripts/round.mjs --clock  # elapsed / remaining and the next step, no shot
  ```
  Run `round.mjs` from the project folder (the one with `index.html`): it finds `.t0` there, up to two folders above
  or one below; deeper inside a project it takes the project's own clock and warns. A clock started elsewhere on the
  machine is never read: `--clock` with no clock in reach exits 2 and only names it. `--start --kind` on a running
  clock prints the route and leaves the clock alone; on a clock that ran past its budget `--start` starts a new one.
  A minute or a share is never shown at a mark the clock has not reached (under 80 % before the capture mark). **A
  rework** (three rounds, or a capture
  in `out/`, older than the clock) has no build phase: NEXT names a lever from the first round.
- **Stop adding at 80 %, never wait for it.** Every round's first line (`round 7 — kind: still (DECISIONS.md) —
  clock: … — <verdict>`; a kind read from the wording of the Deliverable line, not from its first word, is
  printed as `a guess`: make it the first word, or pass `--kind`), its NEXT block and its last line on stderr carry
  the verdict, so a grep cannot hide it:
  `NOT DONE at 49 %: 3 open, first: …; 14 min of look rounds left, capture from min 36`, then `CAPTURE NOW`. Until
  then every minute goes to the open item NEXT names, then to a lever (§9.1). Sleeping in a shell loop to reach
  80 % is a failure, not a finish (§13). Marking levers spent never ends the rounds: `--done` needs evidence, and
  when every lever is spent NEXT re-opens the one with the largest measured gap (§9.1).
- **Hand over only through `round.mjs --handover`.** It shoots nothing: it reads the clock and the latest round.
  From the capture mark on it answers `HAND OVER: OK` and prints the line that opens the notes and your last
  message (kept in `shots/HANDOVER.txt`). Before the mark it answers `HAND OVER REFUSED` (exit 2) with the minutes
  unspent and what is open, each row `<id>: <text> → <ref>`; with no round yet, or code changed since the last one, it asks for a round on what you
  hand over. The budget is the user's: "it works", "the checks pass", "the advice does not fit" and "the last
  rounds were reverts" release nothing. To stop early all the same: `--handover --early "why"` (the user's words
  when they asked for speed); its line says NOT DONE and why. Notes come last: a notes file found before the mark
  is a WARNING.
- **Capture once, early enough.** Record the deliverable when NEXT says CAPTURE NOW. That mark moves before 80 % when
  the last recording shows the capture is long (`record.mjs` writes its time into `<out>.json`; NEXT prints it): a
  long game clip in step mode with audio takes well over twice its length. Time one once with
  `record.mjs … --dry-estimate`. `record.mjs`, `build-single.mjs` and a `shot.mjs` into `out/`, `deliver/` or `dist/`
  say first which capture this is: a `SAFETY COPY` before the mark (NOT DONE: keep working) or the `FINAL CAPTURE`.
  When the code has not changed since a capture, NEXT says to keep it. While working, check a loop with
  `record --check` and a game with a short clip (`formats.md` §5, §3).

**Milestones.** The same shares hold for every deliverable; a game reaches "plays" later than a still reaches "lit".

| milestone | share | 30 min | 45 min | 90 min | 2 h+ |
|---|---|---|---|---|---|
| read SKILL.md + the route's `plan` step (`ref.mjs --route <kind>`) | ~8 % | 3 | 4 | 7 | 10–20 |
| decisions (§2) + the plan; what the user brought, measured (§3) | ~7 % | 2 | 3 | 6 | 15–120 |
| first working version: the kind's page lit (still, loop, UI, sheet) | by ~35 % | 11 | 16 | 32 | |
| first working version: a game that plays start to end | by ~45 % | 13 | 20 | 40 | |
| look rounds (§9, `round.mjs` every 3–8 min): what is open, then forms, texture, calm areas, figures, motion | until 80 % | to 24 | to 36 | to 72 | |
| capture, checks, `round.mjs --handover`, notes (§8, §10, §12) | last 20 % | 24–30 | 36–45 | 72–90 | |

**Scope per deliverable.** What fits, so the look rounds still get their share. Every column adds to the one before.

| deliverable | 30 min | 45 min | 90 min |
|---|---|---|---|
| still or poster | locked camera, one key + 1–2 emitters, three value planes, every big mass a lit form | + a built sky or soft volume, one figure at its §1 size (`characters.md`), dressing where the eye goes | + a second light colour, full dressing, mix ramps for every big lit area, a critic pass |
| loop or film | 4–6 s locked loop, 1–2 things that move in whole cycles | + a figure that walks or works (`loopPath`, `walkAt`), air (`fx.veil`, weather) | 8–12 s; a camera pan (`loopPan`) or path, ambient life or a crowd, synth sound |
| small playable game | one screen: move, jump, one goal; synth sound; recorded with `--input` | 2–3 screens scrolling, one hazard, HUD, rigid check | a short level with a hazard or enemy, title and win screens, recorded with `--input --hud --audio` |
| UI screen | one screen over a lit still, every element in its four states, keyboard + pointer | + 2–3 tabs, a live scene behind, a recorded demo with `--input --hud` | + transitions, sound, every tab filled, a critic pass |
| character or model sheet | one rig, 4 real views (front, three-quarter, side, back) on a plain lit backdrop, one loop | + 5–8 views, walk and idle loops as GIFs cropped to the actor (`record --box`), a scale and palette row | + an action loop, the character in a lit scene, a critic pass |

Budget rules: light comes before the look rounds, since detail on wrong light is wasted. At 2 h and more the same
shares hold; the extra time goes to references (generate and lock, `references.md`), more look rounds and critic
passes (§12).

## 2. Brief → one page of decisions

The page of decisions is the **frame spec** in SKILL.md (The frame spec): FRAME, OPENING VIEW, INPUT, PLANES, SHAPES,
FORMS, MATERIALS, LIGHT, MOTION (a still: `none: still`), PALETTE, FORMAT; a character writes VIEWS, CELLS, PARTS and
LOOPS in place of PLANES to LIGHT (§9.2). Write it into `DECISIONS.md` before any code and keep the user's own brief
in its own file: the spec is your reading of it. `round.mjs` reads the FIRST WORD of two lines: Deliverable is the
kind (still, loop, film, game, character, ui; poster and sheet are read too) and Anchor is `none`, a gallery name
or the path of an image; any other first word there gets a WARNING and the round runs without an anchor. Three
lines that are most often left vague:

- **The light story, as one sentence**, before painting: where the key stands and its colour, what it falls across,
  what casts, what glows, what the air does. It decides the key's two angles, the casters, the emitters and the haze,
  and every later light change is judged against it.
- **Sizes, as shares of the frame's shorter side.** Lay the frame out round its subject, not the subject into the
  space left over, and size everything else from it, never by eye. A thing under its pixel floor at the chosen frame
  (`references/translate.md`, Choosing the frame) is a reason to change the frame or the framing, not to draw smaller.
- **The palette count.** Count it before the page runs with `paletteBudget` (`light.md` §14): mix ramps and air ramps
  add up fast, and `buildPalette` throws past 256.

## 3. References

The TARGET of a build is, in this order: the user's own picture when there is one (it sets subject, layout and key);
else the plan and the frame spec. `references/translate.md` says what each kind of input is the authority for and
how to turn it into the plan. A style anchor is optional: a gallery frame chosen for ONE property the work needs
most (`gallery.md` §2 and its anchor table), never for its subject. `round.mjs --anchor <file or gallery name>` takes
it, brings it to the frame's pixel scale and remembers it (`--anchor none` forgets it). With no anchor named the
round has none: the numbers have one column and LOOK asks for the differences from the spec and the plan.
`--anchor auto` takes the engine render closest in key and colour as a style anchor: its numbers are advice.
Measure what the user brought into numbers (`refkit stats`, `refkit palette`, `look --ref`, `refkit plan`) before
painting. Generating candidates and locking them belongs to long budgets only (`references.md` §3).

## 4. Blockout

Every big mass is a flat block on its own layer, at its final depth, in its final value plane. Use one key light and
one emitter. Add no texture and no detail. The goal is a frame that reads at thumbnail size. Lit, this is the first
working version: the start of the look rounds (§9), not the deliverable. `new-project.mjs --kind` starts a project
there: its page shows the plan this way (`?forms=1` is the second look, through the primitives).

With words alone the plan comes from a filled brief (`refkit.mjs plan --template > brief.json`, then `plan --brief
brief.json --out plan.json`) and the page shows it: no blockout is written by hand.

```sh
node $S/scripts/shot.mjs index.html --out shots/v01/a.png --view final,albedo,light,depth --scale 2
node $S/scripts/round.mjs  # the first look round (§9)
```

Then judge the blockout:
- **Thumbnail test:** shrink the frame (and the reference, when there is one) to 160 px wide: masses, value planes
  and the light pool must already read. Use `--width`: `--to WxH` stretches a picture with another aspect.
  ```sh
  node $S/scripts/refkit.mjs resize shots/v01/a.png shots/v01/thumb.png --width 160
  ```
- **A blockout gets the masses, the layers, the depths and the opening right**, in flat tones, and fails `look` on
  flat share and contrast, as it should. Do not chase checks yet.
- Rules that hold (`scenes.md`, `light.md` §15): a recess painted after its surround is dropped by the z-test, so
  paint recesses first or use `brush({ ztest: false })`; with a locked camera every layer is painted in its own px
  (`ctx.toLayer` is for scrolling scenes); what is seen through an opening goes on a sky layer (z ≥ 0.97) and keeps
  its exact colours; back walls, pillars and counters a lamp must light past are `occ: 0` (a wall at `occ 255` hides
  every lamp behind it).

## 5. Light

Order: key → fill (ambient) → emitters → air (fog, shafts, fx beams) → bloom → grade. Change one family per
iteration. Field meanings and ranges are in `light.md`.

**Sweep instead of guessing.** Tune numbers through the URL with `env=`, a LightEnv patch merged into the scene's
env, and shoot variants into one labelled sheet:

```sh
node $S/scripts/shot.mjs index.html --out shots/v02/sweep.png --cols 3 \
  --vary base= \
  --vary 'amb.2={"ambient":{"near":[0.2,0.19,0.22]}}' \
  --vary 'sun.8={"sun":{"intensity":0.8}}'
```

**Light × material needs in-between palette tones.** Coloured light over a material snaps to the nearest palette
entry; without in-between steps it jumps hue, and the blockout's warm pool shows an orange outer ring. `litRamp` and
`mixRamps` compute the missing ramps from the env (`light.md` §14); the pages made by `new-project.mjs --kind` build
them from the plan's lamps. A mix ramp catches everything near it in colour: keep it narrow (a wide one recolours
the whole lit wall), then look at the full frame again.

Rules that held across finished frames (fields in `light.md`):
- **Key against shade.** Aim for a key : shade luminance of about 1.7–2 : 1 on mid-tone albedo. A high fill with a
  weak key (about 1.2–1.4 : 1) looks flat whatever the colours.
- **A big emitter** (a large glowing opening or panel) is `addAreaLight` or `areasFromEmitters`: a point light
  inside it is soaked by its own occluders. Silhouettes near strong lights are `unlit` or in their darkest steps.
- **A lamp with no fixture in front of its wall** (a lit window, a glowing pane) is a `soft: true` light, intensity
  .3–.5, its pane at emissive 90–130, `bloom.halo` 0 (`light.md` §7). `addLight` and `createLamp` make plain point
  lights unless told: on a plain wall such a pool breaks into hard bands that glow gain, bloom and `lights.wobble`
  do not move. `lamp-ramps` names them from four thin bands on (`rings round lamp K …`) and passes fewer, wider
  ones (`checks.md` §1.1). The pages of `assets/pages/` make a plan lamp `soft: true, intensity: 0.3` themselves
  when its place lies inside a shape of its plane with role `light` or `opening` AND inside another shape of that
  plane that is not a figure (the wall the pane lies on; boxes are tested). Every other plan lamp is a plain point
  light at intensity 1; a lamp that should be stronger is edited in the page's `LIGHTS` rows.

## 6. Detail: the quality levers

The look rounds (§9) spend most of the budget here. Each round's three biggest differences almost always come from
these tables; fix the biggest first. Detail goes where the eye goes (walkable tops, emitters,
interactables, the subject); keep about 70 % of the frame calm and 30 % detailed.

What the frame shows, why, and what to do instead is kept in three tables, by family, so a difference maps to a
primitive and not to a subject: `references/surfaces.md` (Failures and what fixes them: flat fills, wrong material,
face-on slopes, stamps, speckle), `references/motion.md` (Failures and what fixes them) and `style.md` §16 (common
misses). Light faults go by operator: `references/primitives.md` (Light operators: the "without it / when
wrong" column), with the fields in `light.md` §10–§15. Judge each large region for what it is MADE OF, not only its
tone (`references/translate.md`, Compare by region and by material).
The rules that hold while detailing (clusters, not speckle; built surfaces broken with wear and growth; organic
masses from edge and mark kits, never noise puffs; rotated shapes inverse-mapped) are `style.md` §3, §9 and
`scenes.md` §6.

## 7. Motion

Games: simulation lives in `update(dt)` with fixed 1/60 s ticks. Films and loops: make every motion a pure function
of `r.time` and set `env.loop` to the loop length; every period divides the loop, and a part that turns or steps
holds each step for a whole number of frames (`motion.md` §3). The loop page (`new-project.mjs --kind loop`) is the
working skeleton: a loop length, one wind, the plan's motion rows as movers under one life manager. A still writes
`none: still` and skips this section.

Check the seam and the motion:

```sh
node $S/scripts/shot.mjs index.html --out shots/seam/t0.png --t 0
node $S/scripts/shot.mjs index.html --out shots/seam/t8.png --t 8
cmp shots/seam/t0.png shots/seam/t8.png && echo seamless
node $S/scripts/record.mjs index.html --out clips/loop.mp4 --seconds 8 --twice --motion
```

`record --motion` prints the mean change per frame, the seam (last → first frame), the cadence of held steps, a
`FAINT MOVER` for a row of the page's `boxes()` that stays in place and whose change nowhere reaches 2 px across
or is only edges that go 1 px (a 1 px breath of a shaded body, a one-line stretch), and `movers UNVERIFIED` when
`boxes()` names no mover (not a pass): `checks.md` §6, §7 and §1.1 say what each measures and what it does not
see. A person, an animal or a prop is measured as a mover only through its row
in `boxes()`: return one for each. No line judges flicker or boil; read them on the motion map, and flicker a
flame's own px (shape and emissive), not its cast light.

## 8. Sound, capture, check

- **Sound** (`sound.md`): synth placeholders cost nothing. The starter's `audio: { manifest: {} }` plays every id
  through a recipe. Generate real files last, only for ids that have a caller.
- **Capture** (`formats.md`): `shot.mjs --scale 2|3` for stills, `record.mjs` for mp4 / gif, `build-single.mjs`
  for one shareable HTML file.
- **Check** (`checks.md` §1): 0 console / GL errors (`shot.mjs … --strict`); determinism (`--twice`; a still: two
  shots at `--t 0`, equal bytes); the loop seam; `rigid.mjs` for scrolling scenes; a played clip:
  `record.mjs --game`, the pilot's route lint; `look.mjs` against the references; frame time and load for games;
  last, `round.mjs --handover` (§1).

## 9. The build → look → fix loop

One iteration = one family of change → shoot → LOOK → write one line → keep or revert. Aim for 1–3 min per
iteration.

1. **Shoot into a numbered folder**, always with the same views:
   `node $S/scripts/shot.mjs index.html --out shots/v07/a.png --view final,albedo,light --scale 2`.
2. **Look at the image itself** with the Read tool, every time:
   - the full frame at 1× (or ×2);
   - 2–4× crops of three places: the focal point, the darkest area and the busiest area. For example:
     `node $S/scripts/refkit.mjs crop shots/v07/a.png shots/v07/c1.png 200 120 160 90 --scale 4`
   - the debug views. `albedo` shows painted light or a missing value plane. `light` shows the light shapes, rings
     and soaked emitters. `depth` shows a layer at the wrong z. `emissive` and `occluder` show what glows and what
     casts.
3. **After every 2–3 iterations, a look round** (binding, until the capture mark). One command does the work:
   ```sh
   node $S/scripts/round.mjs  # the page is index.html; add --t / --step / --cam as shot.mjs
   ```
   It shoots final, albedo, light, depth, normal, sun, shadow, prelut and material at 1× into `shots/rounds/rNN/`,
   writes `sheet.png` (the frame, beside the anchor at the same pixel scale when one is named; albedo and light; 4×
   crops of the frame's 2 busiest places, its calmest lit place, its calmest dark place and the two tallest actor
   boxes) and `vs-prev.png`. It prints the numbers with what each measures, every actor's lit-frame check
   (`characters.md` §0.6), the page's engine warnings (a light the budget faded, a light inside a solid, a back wall
   at `occ 255`), the look items it can measure, and last a block of at most 5 lines: `== NEXT (verdict) ==`. Read
   that block whole; it is the only part that tells you what to do.
   - **NEXT.** Before a complete version: LOOK, READ (the steps of the route still to read, each as
     `ref.mjs --route <kind> --step <step>`), DO, TIME. After it: LOOK, DO, LEVER (the section to READ first), LIST,
     TIME. While anything is open, DO is `fix open item 1 — <the item> (<what to read>)`; else it is the first
     difference of your notes. LIST counts the look items still open; TIME ends
     `Hand over only through round.mjs --handover.`
   - **What is open** (`round.json`: `open`, in this order): the warnings that gate (page errors, a seam on a loop, a
     palette over 256, a light inside a solid, `DECISIONS.md` still the template, figures failing the page's
     exact-mask check, flat light and a FLAT PLANE on a still, loop, film or game, every measured look item that
     fails), then the look items not ticked, then the lever's own gap when a counted number holds it open. Between
     a fault of the light (flat light, a FLAT PLANE, a failing `two-values`) and figures that fail, the one that
     holds more of the frame comes first (`round.json` `shares`), and DO names both: `… Beside it, item 3 is open:
     FIGURES — …; item 1 leads because its fault holds 5.7 % of the frame, that one 0.2 %.` Every other warning
     ends in ` [advice]`: it ranks the levers and holds nothing open. One is the plan's own line, said every round
     until `ground-face` is ticked: `WARNING: PLAN — ground seen in section (cast 'slab') holds 20 % of the first
     view (12 % at most as one face): … the frame is not measured for it: look at the cut face, then round.mjs
     --tick ground-face "what shows it" ends this line. [advice]`. `page warns:` lines are printed whole (to 720 characters).
   - **The look list** (`round.mjs --look`): the rules to look for in this kind of work, each with a state: `open`,
     `FAILS` (a measure of the round fails it), `ok` (measured), `ticked` or `n/a`. A measured item needs no tick
     while it passes and takes none while it fails (`refused: lone-px is measured at 2.6 % (limit 1 %)`); a round
     that measures a ticked item failing un-ticks it. An `open` item that says
     `measured when a round has its input` wants that input before any tick: for `reads-at-1x` a row of the page's
     `boxes()` per person, animal and named prop, for `cadence` a `record.mjs … --check` of the page as it is. The
     others you tick once you have looked:
     `round.mjs --tick <id> "what shows it"`, or `round.mjs --tick <id> --na "why"` when one does not apply. The LOG
     keeps both (`TICK`, `UNTICK`).
   - LOOK at the sheet: the full frames first, then each crop. The busy crops show texture and form at pixel
     level; the calm crops show whether a big lit or dark area holds anything (`style.md` §16).
   - Write the **3 biggest differences**, biggest first, each as `problem -> change` with where it shows, tagged
     with the lever id when it is one (`[plain]`): `round.mjs --note "…" "…" "…"` fills the LATEST round (the one
     just run) and prints which. Judge what the eye sees at 1×: a flat mass, round-blob texture, an empty calm
     area, a crude figure, rings in a pool. Not a metric.
     ```text
     ## round 03 · min 21/45 · vs the spec · shots/rounds/r03/sheet.png
     - r03.1 right mass is a flat cut-out with no lit side -> light.md §12 on the mid layer
     - r03.2 [plain] far plane is one fill -> 2 faint silhouettes a step off the haze (scenes.md §8.21)
     - r03.3 [figures] walker is a capsule with stick arms -> the body plan of characters.md §0
     ```
     `--round N` writes to another round; `--append "…"` adds a line; `--item 2 "…"` corrects line 2. Fewer than 3
     notes drop the empty slots.
   - Fix difference 1 next, in 1–3 changes; the next round says whether it is gone. A difference that survives two
     rounds needs a different lever. `problem -> change` is the form the tool reads: what follows `->` is the
     change made, and a clause that says a thing was fixed, replaced or rebuilt, or that reports a state or a value
     ("unchanged", "now has", a noun and its new number), is not a difference. With nothing measured open, DO asks
     about a THING the notes keep naming and leaving (what a clause is about: the words before its first verb or
     preposition): raised when 3 of the last 8 rounds name it (2 when a note says it survived or set it aside) and
     the newest round with notes names it and leaves it. A note "<thing>: done", or a round whose notes do not
     name it, ends the question.
   - **Read the measured rows before the notes.** After `value structure` the round prints `layout dE`, `far band`,
     `mid plane %`, `repetition %`, `motion by area`, `key motion` and `figures / clip`, each with a WARNING when
     off: `LAYOUT off`, `FAR BAND`, `REPETITION`, `STILL MASS`, `KEY STILL`, `FIGURE OVER THE SAMPLE` (`checks.md`
     §1). They are advice: they see what the tone rows miss (a wrong-coloured third of the frame, a field of one
     stamped shape, a mass that never moves, legs lost in one state) and rank the levers. A figure off screen at
     the still is "off screen (not judged)", never a failure.
   - **A round is a look, not a screenshot.** A round under 2 min after one that has no note of three words or more
     is refused, and so is a fourth round in a row under a minute after the one before, whatever its notes (exit
     2; `--force` runs it anyway). `shot.mjs` is the quick check.
   - **The anchor**, when one is named, is remembered in `shots/rounds/anchor.txt`; `--anchor` changes it and
     `--anchor none` forgets it. `--key <name>` adds a mood key: shown in a column, never judged (`gallery.md` §2). **A photo or painting as
     `--anchor`** sets subject, layout and key only; style is judged against an engine render (`--style <name>`).
   - **The moment:** `--params "mode=b&n=2"`, `--t`, `--step` and `--cam` are remembered per shots folder, so every
     round shoots the same frame; `--params ""` clears them. A game is stepped 60 ticks before the shot unless told
     otherwise (tick 0 shows no hero and no kit; `--step 0` shoots it). `--frame <png>` runs a round on a capture
     you have.
   - **A UI screen** keeps its UI in the round's shots (`--no-hud` leaves it out). **Several screens or targets**
     (a model sheet and its scene, a menu and a map): `round.mjs --scene <name>` (its own `shots/<name>/`, anchor
     and LOG), alternating.
   - When a complete version exists (what the route's COMPLETE line says: every element of the brief at its place
     and lit; a game that plays start to end; every view of a sheet; a film with every beat), say so once:
     `round.mjs --complete`. It ends the build phase at once: NEXT then names what is open and the levers of §9.1.
     Marked too early: `round.mjs --complete --undo`. Before the first round it is refused: it is a claim about a
     frame a round has shot. Files in `out/` or six rounds end the build phase too, from 35 % of the budget; 45 %
     ends it anyway.
   - By hand, when you need other crops: `refkit.mjs sheet … --scale 1` and `refkit.mjs crop` (`references.md` §2).
4. **Write one line per iteration** in `shots/LOG.md`: what changed, what got better, what got worse, keep or
   revert. This log becomes the method notes at the end.
5. **When a number says something is wrong but you cannot see where,** use `look.mjs --maps` (red isolated px,
   cyan flat areas, yellow largest flat region) and `record --motion` (where pixels change).

### 9.1. Levers: where the rest of the time goes

A revert means the lever is spent, not the work. Once a complete version exists, every NEXT names one lever and the
section to READ for it. LEVER is the lever that moves open item 1 when that item has one (flat light, a flat plane,
a light inside a solid: `light`; figures that fail the exact-mask check: `figures`; a failing measured look item:
its own lever), so DO and LEVER never point two ways. Otherwise the levers are ranked by what the round measured
and filtered by deliverable; between two open gaps the list order decides only while they are of like size: a gap
at least twice another's (and a quarter margin larger) names its lever, and a lever in work is dropped for one
whose gap is a whole margin larger. A lever **stays** until notes tagged
with its id show it was worked in 2 rounds (or it was named 4 rounds running); it is **spent** after 3 worked rounds
whose measured gap is not open, or with `round.mjs --done <id> "why"`. **Spent needs evidence**: the lever's own
number (value structure, flat %, edge density, light range, plane normals, motion cover, figures) must have closed
or moved since it was first measured; an open gap that has not moved is refused, with the numbers, and the evidence
is written under the SPENT line. A lever no number measures (sound, timing) is taken on the reason; one that does
not apply (no sound in a GIF brief): `--done <id> --na "why"`. There is no "all levers spent" before the budget
ends: NEXT re-opens the lever with the largest measured gap and names the region; with no gap open at all it names
the lever whose number is NEAREST its limit, and a lever named in the last 8 rounds counts for less, so they rotate.
Never idle instead. The measured rows feed the same levers: repetition and layout → `plain` (layout → `light` when a
region is off in value), far band, mid values and key motion → `light` (mid values against a gallery mood key or an
auto-picked anchor are advice: no gap), still masses → `motion`, figures over the
clip → `figures`. A SEAM warning is printed for a loop only (never for a game, a still, a UI or a sheet), and says
when the `--check` file it read is older than the code.

| id | lever (ranked) | what to do | READ | for |
|---|---|---|---|---|
| `figures` | figures and faces | the right body plan (non-humans are not a biped with another head), face and hands that read at 1× on the lit frame, 4–5 tones per part | `characters.md` §0, §0.6 | all |
| `views` | a real silhouette per view | front: both eyes, both legs; back: no face; three-quarter: near limbs on the near side; each view fills 60–80 % of its cell | `characters.md` §19, §0.7 | character |
| `timing` | action timing and follow-through | anticipation, a held key, overshoot and settle; contacts on the beat | `characters.md` §12, §5 | character, loop, film, game |
| `cloth` | cloth and hanging parts | coats, capes, straps as wave-cloth panels pinned at the top, a ramp step per fold | `characters.md` §20, §10 | character |
| `carried` | light the figure carries | kind spark on the hero band with a light follower; the carrier keeps its colours | `characters.md` §11 | character |
| `focal` | detail density at the focal area | 2–3 scales of marks, the strongest value contrast and the crispest edges where the eye lands | `style.md` §9, §6 here | still, loop, film, game, UI |
| `plain` | the biggest plain area | the largest flat region (the round names its box: row `largest flat %`, WARNING FLAT REGION, the "now flat" crop; else the calm crop): 2–4 large value steps, a far silhouette a step off the haze, soft fields, a shaped fog bank, moving light | `scenes.md` §8.21, §8.11 | still, loop, film, game, UI |
| `light` | the light view alone | pools that land on things, form inside the shade, no discs or rings (`--view lightstops`) | `light.md` §7, §12 | still, loop, film, game, UI |
| `framing` | framing ink with structure | shaped masses with a rim, 10–20 % of the frame; in a dark scene a rim from the key or a near emitter | `scenes.md` §8.10 | still, loop, film, game |
| `motion` | life: motion and reaction | one wind through everything that hangs or grows, things that part and ring when an actor passes, a light that answers an event, air in the light; follow-through on soft parts | `life.md` §1; `characters.md` §20, §0.1 | loop, film, game, UI |
| `sound` | sound | an ambience bed plus the events the eye sees; seamless over a loop | `sound.md` §9, §3 | loop, film, game, UI (not GIF/PNG only) |
| `states` | every UI state | hover, pressed, focus, disabled; transitions; icons 60–75 % of the slot | `formats.md` §7 | UI |
| `level` | level length and beats | the autopilot's clear time against the brief; a hazard, a gap, a ride, a set piece | `formats.md` §3 | game |
| `second` | a second shot | another moment, crop or close-up, in its own round (`--t`, `--cam`) | `formats.md` §4 | still |

**Order by deliverable.** The table's order holds for stills and UI; a character's levers are `views`, `figures`,
`timing`, `cloth`, `carried`, in that order, and no others. A game is carried by its light and by a world that moves
and reacts before its detail: `figures`, `light`, `motion`, `timing`, `focal`, `plain`, `framing`, `sound`, `level`.
A loop or a film ranks `light` and `motion` above `plain`. Two measurements move a lever to the front: **flat
light** (`light range` under 0.9 stops, or the fill over the ceiling: `light.md` §10) names `light`; **too little
life** (under 6 live kits, a game with nothing reactive or nothing that reacted during a piloted run, a
`motion cover` under 45 % of the screen tiles or 20 % of a depth plane: `life.md` §5) names `motion`, with the
static regions. Above both, the **value structure** off the reference (`checks.md` §1) is the top lever: `light` for darks
("washed": cut the haze, `light.md` §4 day-stack), `focal` for edges alone. The `LIGHT BY PLANE` hints join the
`light` lever's why.

Before the last lever, take one fresh full-frame look at 1× and at 3× beside the target: the biggest difference
you have stopped seeing is usually the next round's first line.

### 9.2. A character or model sheet

This replaces workflow steps 2–4: the deliverable is the figure, so there is no `plan.json`, no blockout and no
test strip, the spec has VIEWS, CELLS, PARTS and LOOPS in place of PLANES to LIGHT, and the rounds judge the figure.
`new-project.mjs --kind character` starts from the sheet page; `ref.mjs --route character` names what to read.
1. **Design before code** (3–5 min): thumbnail the silhouette of each view at 1×, and list what each view must show
   (both eyes from the front, no face from behind, which parts swap sides). A locked generator concept per
   `references.md` §3 when the brief allows one. Pick the body plan from the §0 table, never a biped for a non-human.
2. **The round of a character** reads no plan and picks no scene anchor (each view is judged by itself; `--key
   sheet` may join the sheet). It crops every box the page reports (up to 12) and prints `views: 8 box(es) on 4 x
   2 cells of 120x135 px (the frame over that grid; the page's count | read from the boxes) → a view fills 60–80 %
   of its cell's height`, then per box `view <name>: 41x84 px = 62 % of its cell's height, 31 % of H`. A sheet has
   no scene number rows (flat %, local contrast, largest flat, value planes, value structure, light by plane,
   repetition, objects, far band), no scene gap and none of their warnings; fewer boxes than cells gets a NOTE
   asking for one box per cell named `<name>:<view>`. The figure kit paints its form tones in albedo, so a figure is
   flat in
   the `normal` and `light` views by design (SKILL.md, law 3): judge it by the figure rows.
3. **Two targets, two folders:** a sheet and the character's scene each get `--scene`
   (`round.mjs --scene sheet --params "mode=sheet" --key sheet`, then `--scene street`), alternating, so the
   primary deliverable is judged every other round. The sheet's views come from `pose.yaw` and `turnaroundView`,
   lit by `sheetEnv()` (no ghost shadow on the backdrop).
4. **Loops** (walk, idle, an action) are whole cycles, checked with `record --check`, captured as GIFs cropped to the
   actor (`record.mjs … --gif --box <actor>`), upscaled by whole numbers. The levers: §9.1, Order by deliverable.

## 10. Judge against the reference

Statistics can match while the picture does not: a mood score of 85 can sit beside a frame a viewer would score 55.
Judge in this order, against the user's picture when there is one and against the plan and the spec when not:

1. **Same scale, side by side.** `round.mjs` brings a named anchor to the frame's pixel scale and sheets them
   together with 4× crops.
2. **Region by region, for material.** `refkit.mjs regions` compares each named region's mark direction, mark size
   and shade share and names the primitive that moves the worst one (`references/translate.md` §9). At 4×, without
   knowing the brief, say what each large surface is made of.
3. **Numbers last.** `look.mjs frame.png --ref target.png` (`checks.md`). `refkit compare` measures mood only: below
   about 75 the mood or palette is wrong, and above about 80 it stops tracking what a viewer sees.
4. **Authority when sources disagree:** `references.md` §1. Clips win only on motion; in a game, gameplay numbers
   override animation timing.
5. **Expect gaps the subject causes and write them down** (a fine-grid subject measures a higher local contrast
   than a calm reference), then keep the calm areas calm.

## 11. Keep what is better, revert what is worse

- **Keep an approved state.** When a frame is clearly better than everything before it, snapshot the code and its
  captures (`mkdir -p approved/v07 && cp -R main.js src shots/v07 approved/v07/`), shot at fixed cameras and times
  (`--t`, `--cam`): the baseline.
- **Every change gets a before / after pair** at the same cameras, times and scale. Promote a change only when it
  is **better than the approved state, not merely different**: region by region (§10), not only on a metric.
- **Revert at once when a change makes things worse**, even if it fixed the metric it targeted. Do not stack fixes
  on a regression.
- **Know which build is being judged**: the URL, port and build the user looks at. A fix on a stale copy is wasted.
- **One variable per iteration while tuning numbers.** Sweep (§5) when there are several candidates. When two
  metrics fight, the eye and the reference decide.

## 12. Critic passes

A critic is a fresh pass with no stake in the work: another agent, or you after switching context. It is read-only
on the code.
- **When:** after the light step (about 40 % of the budget), after detail, and before the capture. In a 30 min job,
  one self-critic at minute 20.
- **What the critic receives:** the brief page, the references and their ignore lists, the capture set (final,
  albedo and light at 1× and in crops), the previous verdict, and the instruction to LOOK at every capture.
- **Scores, 0–100 each** (90+ could pass for the reference's own work; 70 is correct but plainly weaker; 50 is a
  correct block-in): style, light, motion, composition and readability; for games also feel and perf.
- **Output:** one finding per line with its evidence (a capture and a crop), a severity and a target number.
- **Act on it:** blockers and majors first, one finding per iteration, re-shoot the same captures, then re-run the
  critic on the changed areas only. A metric that is true by construction proves nothing.

## 13. Time traps

The traps that cost the most time, and what to do instead:
- **Stopping early, or idling to the mark.** Besides stopping at the first working version (§1): stopping at 60–70 %
  because the last rounds were reverts, sleeping in a shell loop until 80 %, or stopping early for fear of the
  capture time. Every NEXT names the open item or a lever and its section; spend the minutes there (§9.1). To stop
  early when the user asked for speed: `round.mjs --handover --early "why"` (§1).
- **Filtering the round's output.** Piping `round.mjs` through `grep`, `tail` or `cut` cuts off the section that
  names the fix. The output ends with one `== NEXT ==` block of at most 5 lines; read it whole.
- **Faking a light problem with overlays or palette tricks.** Star-shaped cores come from a back wall left at
  `occ 255`, and a key lamp vanishes silently over the light budget: no bloom or soft-light sweep fixes either. The
  round prints both engine warnings; read them before tuning (`style.md` §16).
- **Rebuilding what the kit has.** The parts most often rebuilt by hand: platformer physics and demo bots
  (`createPlatformer`, `createPilot`: `framework.md` §10.5), pointer hit tests (`createUiHits`, `formats.md` §7),
  smoke and fog (`fx.plume`, `fogBank`: `scenes.md` §8.18, §8.11), many of one kind (`varySet`, §8.28), non-human
  bodies, wings and flocks (`createPlan`, `createWing`, `createFlock`: `characters.md` §0.7, §16, §10), pose sheets
  (`turnaroundView`, `sheetEnv`: §19), music loops (`createSequencer`, `sound.md` §3), GIF crops (`record --box`)
  and Node bake runners (`node-run.mjs`, `framework.md` §13). Search the references' contents lists before inventing.
- **A bake that hangs.** A swapped argument (`PixelBuf.line` takes `color, width`; `batch.line` takes `width, color`)
  throws a `RangeError` naming both orders. Any other endless loop prints "page busy … stuck in" with the stage and
  line; read that, or run `node $S/scripts/node-run.mjs main.js` (`framework.md` §13).
- **Wrong server or port.** The scripts refuse a relative URL when the server on the port serves another folder.
  Use the port `new-project` prints. A shot of the wrong project looks like "my change did nothing".
- **Heavy parallel captures heat the machine**: at most 2–3 headless captures at once.
