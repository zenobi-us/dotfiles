# Figures: bodies as jointed shapes, rigs, gaits, cloth, views

**Read this when:** the frame holds anything with a body (a person, an animal, a walking machine, a swarm, a figure
on a far plane); a figure reads as a capsule with stick limbs, as a sprite from another game, or too small; you need
a gait, a pose bank, cloth or a chain, a view other than the side, or a model sheet.

A body is the same six families as everything else (`references/primitives.md`): jointed SHAPES drawn every frame
from parts in rest space, each with a FORM and a MATERIAL in ramp steps, lit by the same operators and moved by the
motion operators of `references/motion.md` (cycles, states, sprung follow) through a body plan. Choose the plan by
the body's PROPERTIES (how many limbs, upright or level, what carries the weight, how it is held), never by what the
creature is called. Heights are shares of the frame's shorter side; px numbers are as at a 360 px short side unless a
row says otherwise. Every block below is a worked example on one subject: take the plan and the method, not the
figure.
**Start at §0.** It is a complete 30 px person in 20 lines (`createBiped`), then each common job as a small
change (§0.1–§0.8); views and model sheets are §19, the page a sheet lives on §19.1, cloth and flags §20.
`createBiped` and `createQuadruped` are body plans, not characters: every look comes from their options, your ramps
and the parts you hang on them.

**Contents:** [0 Start here](#0-start-here-a-figure-in-five-minutes) · [1 Size and detail](#1-size-and-detail-first) ·
[2 Readability tests](#2-silhouette-and-readability-tests) · [3 A figure by hand](#3-a-figure-from-parts-by-hand) ·
[4 The figure kit](#4-the-figure-kit-in-depth) · [5 Motion numbers](#5-motion-numbers-relative-to-height) ·
[6 Loops, films, crowds](#6-loops-films-and-crowds) · [7 Game actors](#7-game-actors-structure-pose-bank-springs) ·
[8 Sculpt grid](#8-hand-built-sculpt-grid) · [9 Creatures in a body frame](#9-creatures-in-a-body-frame) ·
[10 Secondary motion, swarms, cloth](#10-secondary-motion-swarms-cloth) · [11 Emissive accents](#11-emissive-accents) ·
[12 Timing](#12-timing-of-common-actions) · [13 No-pop rules](#13-per-tick-no-pop-rules) ·
[14 Video to numbers](#14-reference-video-to-numbers) · [15 Gotchas](#15-gotchas) ·
[16 Flying creatures](#16-flying-creatures-wings-and-flight-paths) ·
[17 Metal and gloss](#17-metal-and-glossy-materials) · [18 Soft shadows](#18-soft-shadows-for-figures) ·
[19 Views, model sheets, actor boxes](#19-views-model-sheets-turnarounds-actor-boxes) ·
[20 Wave cloth](#20-flags-banners-sails-sheets-sashes-wave-cloth)

## 0. Start here: a figure in five minutes

**Pick the body first.** Every row is a body plan or rig with its views, gait and draw order done for you:

| the subject | use | section |
|---|---|---|
| a person, or anything that stands upright on two legs with arms | `createBiped` | §0 |
| an animal-headed or masked upright character | `createBiped` + `drawHead` (your own head) | §0, §0.8 |
| a four-legged mammal: a dog, a mount, a grazer | `createQuadruped` | §0.4 |
| a squat body on short folded legs, a hopper | `createPlan` + `GAITS.walk` or `{ table: GAITS.hop, hop: true }` | §0.7 |
| a small body high on long legs whose ankles bend back (a long-legged strider) | `createPlan`, legs with `bend: -1` | §0.7 |
| six or eight legs round a shell; a machine on legs, pistons, telescoping arms | `createPlan` + `GAITS.tripod` / `tetrapod`, `finish: 'metal'`, `extend` | §0.7, §17 |
| a flyer (take-off, flap, glide, landing) | wing rig + `loopFlight` | §16 |
| a swarm of small things (sparks, insects, fish) | `createFlock` | §10 |
| a tentacle, a tail, hanging strands | chains, strands, `createTentacle` | §9, §10 |
| a figure under 14 px, a crowd | `drawTiny`, `crowdMember` | §0.5 |
| a light the figure carries (a lamp in the hand, a glowing lens) | `kind: 'spark'` on the HERO band + `createLightFollower` | §11 |
| a long coat, a cape, a robe that hangs and sways | wave cloth panels hung from the shoulders (`pin: 'top'`) | §20 |
| a model sheet: front, three-quarter, side, back | `pose.yaw` + `turnaroundView` + `sheetEnv` | §19, §19.1 |

`createBiped` is a body plan on `createFigure` (§4): a head with a cap of hair, a nose bump and an eye, a torso
with garment folds and a hem, arms that reach rest-space hand targets by IK, hands in skin, legs that stand, walk,
sit, ride or kneel, a contact shadow and an actor box. A 30 px figure: about 100 rects, 0.05 ms a frame.

```js
// figure.js — a 30 px person from a body plan: breathes, looks round, blinks.
import { createBiped, rampFrom, loopSway, loopBump, loopBlink } from './engine/pixelcore.js';

// PLACEHOLDER ramps, dark → light: take them from the brief and add them to buildPalette({ ramps }).
// Plan the VALUES, not just the hues: hair dark, skin light, top mid, legs dark (each 2+ steps from its neighbour).
export const SKIN = rampFrom([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6);
export const COAT = rampFrom([0x0e1420, 0x223448, 0x3c5a74, 0x6688a0, 0xa4c0cc], 6);
export const CLOTH = rampFrom([0x16130f, 0x34302a, 0x5a544a, 0x8a8474, 0xc8c2ae], 6);
export const HAIR = rampFrom([0x0e0a0a, 0x2a1c18, 0x4c3428, 0x74523a], 4);

export function createPerson() {
  const R = createBiped({ H: 30, skin: SKIN, top: COAT, legs: CLOTH, hair: HAIR, outline: 0x0b0a0e, belt: true, name: 'person' });
  /** @param {any} r renderer (inside render) @param {number} x feet @param {number} y ground row @param {number} T loop s */
  function draw(r, x, y, T) {
    const t = r.time, p = R.pose;
    p.breath = loopSway(t, T, 2);  // shoulders and head rise 1 px in a held step, twice per loop
    p.look = loopBump(t, T, 1, 0.3, 0.3);  // a look forward once per loop
    p.blink = loopBlink(t, T, 3, 2);
    R.build();  // pose → outline, form tones, display list
    R.draw(r, x, y);  // figure, eye, contact shadow, actor box 'person'
  }
  return { R, draw };
}
```

Wiring: the four ramps into `buildPalette({ ramps })`; `const person = createPerson()` once in the scene factory;
`person.draw(r, 200, L.floorY, 8)` in `render(r)`. Then look at a 4× crop (`shot.mjs --box person`) and run the
1× check (§0.6).

| option | what it changes | default |
|---|---|---|
| `H` | standing height px (§1: a game hero 24–32, a scene subject 40–64) | 30 |
| `head` | head height / H: 0.2–0.24 an adult in a big frame, 0.3–0.36 small or cute | 0.3 |
| `build` | shoulder and hip width × (0.8 slight … 1.3 broad) | 1 |
| `hem` | where the top garment ends, share of H: 0.42 a short jacket, 0.3 a tunic, 0.05 a robe | 0.36 |
| `sleeve` | `'short'`: the forearm in skin | `'long'` |
| `hair`, `hairLen` | a cap of hair over the top and back; `hairLen` 0.1–0.3 falls down the back | none, 0 |
| `over`, `overSpan` | a front panel over the top: apron, vest, tabard, bib | none |
| `belt`, `folds` | a dark waist band; 0–4 crease lines on the top | off, 2 |
| `parts` + `add(fig, J, layer)` | your own parts: hats, packs, tools, capes. `J` holds the joints in rest space (head, neck, shoulders, elbows, hands, feet, hips); layers `'back'`, `'body'`, `'head'`, `'front'` | — |
| `drawHead(fig, J)` | replaces the head, nose and hair with yours (an animal's head, a helmet, a mask), round `J.headU / headV / headR`; declare its parts with `layer: 'head'`; `eyes: false` when it draws its own eyes | built-in head |
| `brow` | a colour (the hair's darkest step): a 2 × 1 px brow over each eye; the face still reads when a coloured key flattens the skin (§0.6) | none |
| `face` | `true` or `{ lift, eye, white, mouth }`: a lighter face patch under a shallower hair cap, a white beside the eye, a 1 px mouth: a face that reads from 26 px (head 0.3 or more). Under a cap the round may fail it (no eye mark, §0.6) or pass a strip of it: look at the 4× crop | off |
| `z`, `name`, `shadow`, `light` | depth (`Z.HERO`; other actors `Z.ACTOR`; or per call, §0.8; on a receding floor `room.rowZ(feetY)` and scale `room.rowK(feetY)`, `scenes.md` §8.27), actor-box name (and the round's lit check), contact shadow (on the floor, from the ground row down; `'full'`; `false`), direction to the key | |

**Pose fields** (`R.pose`, set them every frame, then `R.build()`): `legs` (`'stand' | 'walk' | 'sit' | 'ride' |
'kneel' | 'none'`), `stride` (walk phase: `cycle(t, T, n)`, `loopPath(...).phase` or `stridePhase` in a game),
`bow` (bend forward at the hips, rad), `lean` (shear for speed), `turn`, `yaw` (a view, §19: front, three-quarter,
back; NaN = use `turn`), `dx` (sub-pixel x), `bob`, `breath`, `hands` (rest-space targets `[nearU, nearV, farU,
farV]`; NaN = hang and swing), `look`, `nod`, `blink`, `seat`. `R.draw(r, x, y, z?, name?)` takes a depth (§0.8) and a box name (§19) per call.
Rest space: u forward, v UP, (0, 0) on the ground between the feet. The body rides in WHOLE px (bob, breath,
`look`), so a small rigid part hung on `J` keeps one silhouette (`smooth: true`: a close-up of 80 px or more).
A game hero: §3.1; a body plan of your own: §3.

### 0.1 A work loop at a bench or counter

An action that repeats in place (planing, hammering, sewing, writing, sweeping, sorting) is three to five key
poses on a cycle. `createKeyLoop` interpolates them smoothly and periodically: put an **anticipation** key (a small
move the other way) just before the action, cover the action itself in a short stretch of the cycle (it snaps),
**hold** it with a repeated key, and let a trailing part sample the same keys a little later (**follow-through**).

```js
// in the scene factory: the person above, legs hidden behind a counter, a tool in the near hand
import { createBiped, createKeyLoop, keyLoopAt, cycle, makeStyle, Z } from './engine/pixelcore.js';
import { SKIN, COAT, CLOTH, HAIR } from './figure.js';
const R = createBiped({ H: 30, skin: SKIN, top: COAT, over: CLOTH, hair: HAIR, outline: 0x0b0a0e, sleeve: 'short', z: Z.ACTOR,
  parts: { tool: { ramp: CLOTH, layer: 'front' } },
  add(fig, J, layer) {  // a tool along the near forearm, past the hand
    if (layer !== 'front') return;
    const du = J.handU[0] - J.elU[0], dv = J.handV[0] - J.elV[0], k = 5 / (Math.hypot(du, dv) || 1);
    fig.capsule(J.handU[0], J.handV[0], J.handU[0] + du * k, J.handV[0] + dv * k, 1, 0.8, fig.part.tool);
  } });
const WORK = createKeyLoop([
  //  c    nearU nearV farU farV  bow      rest-space px for H = 30 (scale by H / 30)
  [0.00,   7,   13,   3,   13,   0.30],  // rest
  [0.18,   6,   15,   2,   15,   0.24],  // anticipation: lift and draw back
  [0.40,  13,   12.5, 9,   12.5, 0.42],  // the action, covered fast
  [0.55,  13,   12.5, 9,   12.5, 0.42],  // hold
  [0.80,   8,   13,   4,   13,   0.32],  // return
]);
const K = new Float64Array(5);
const S_COUNTER = makeStyle({ z: Z.ACTOR - 0.03, occ: 255, emis: 0, emisGI: null, outline: null, shade: 'flat' });
// in render(r): two actions per T-second loop; the counter is drawn NEARER than the figure, so it hides the legs
function drawWorker(/** @type {any} */ r, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ T) {
  keyLoopAt(WORK, cycle(r.time, T, 2), K);
  const p = R.pose;
  p.legs = 'none'; p.bow = K[4]; p.hands[0] = K[0]; p.hands[1] = K[1]; p.hands[2] = K[2]; p.hands[3] = K[3];
  R.build(); R.draw(r, x, y);
  r.batch.style(S_COUNTER); r.batch.rect(x - 16, y - 12, 44, 12, CLOTH[3]);
}
```

- Hand targets sit ON the work surface (its top in rest space: the counter top is 12 px above the feet here) and
  move along it; the bow follows the reach. Hands away from the torso keep the arms readable outside the body.
- Follow-through: a held tool or a sleeve that lags reads as weight. `keyLoopAt(WORK, c - 0.05, LAG)` gives the
  pose a moment earlier; aim the tool from the lagged hand to the current one.
- A contact (a strike, a stamp, a set-down) gets a jolt after it: `p.bow += c > 0.4 ? 0.04 * ringPulse((c - 0.4) * T / 2, 8, 0.3) : 0`
  (c = the cycle position, 0.4 the contact key, T / 2 the cycle's length in s; `ringPulse` rings from 1 to 0).
- Upper body only: `legs: 'none'` skips the legs (cheaper) when a counter, a table or a frame edge hides them.
- Timing (§12): anticipation ≈ 0.1–0.2 of the cycle, the action 0.1–0.2, holds 0.1–0.3; two workers get different
  cycle counts per loop (2 and 3).

### 0.2 Seated, leaning, asleep

```js
// seated on a stool or bench: the hips at the seat's top, feet forward on the floor
p.legs = 'sit'; p.seat = 9;  // seat top, px above the floor
p.bow = 0.3;  // hunched over a table; −0.1 leaning back against a wall
p.hands[0] = 9; p.hands[1] = 12;  // a hand on the table top; NaN = the arm hangs
// asleep: eyes shut, head down, slow DEEP breathing (2 breaths per 8 s loop reads as sleep, 4 as rest). × 3: 2 px
// from out to in; the 1 px breath alone is a FAINT MOVER (record.mjs)
p.blink = 1; p.nod = 0.35; p.breath = 3 * loopSway(r.time, 8, 2);
```

A sleeping or resting animal is `createQuadruped` with `pose.mode = 'curl'` (curled, head tucked, tail round the
front) or `'lie'` (head up), with `breath` from `loopSway` (the back rises in held whole-px steps, 2 px from out to in
on a small body: under 2 px a breath does not read at 1×) and one ear flick (`pose.ear = loopBump(t, T, 1, 0.6, 0.06)`)
and one tail-tip twitch per loop (`pose.tail`).

### 0.3 Riders on a mount or a vehicle

The rider's root is the saddle (or the seat), so it rides every bob of the mount. Draw the mount first, the rider at
a nearer z (the default `Z.HERO` is nearer than a mount at `Z.ACTOR`), and give the rider's legs a value well apart
from the mount's coat, or they vanish into it.

```js
const OUT = 0x0b0a0e, REINS = new Float64Array([9, 9, 7, 10]);  // hands forward at the withers
const mount = createQuadruped({ L: 36, coat: CLOTH, dark: HAIR, legs: 0.62, neck: 0.3, headSize: 0.13, snout: 1.4, tailLen: 0.3, outline: OUT });
const rider = createBiped({ H: 28, skin: SKIN, top: COAT, legs: HAIR, hair: HAIR, outline: OUT, below: 14 });  // below: grid room for the legs
// render:
mount.pose.mode = 'walk'; mount.pose.stride = cycle(r.time, T, 3); mount.build(); mount.draw(r, x, groundY);
rider.pose.legs = 'ride'; rider.pose.bow = 0.1; rider.pose.hands.set(REINS); rider.build();
rider.draw(r, x - 2, groundY - Math.round(mount.J.backV) + 1);  // the saddle: the top of the back, bobbing
```

On a vehicle: the root is the seat's point on the vehicle (its frame of reference, so the rider shakes with it),
`legs: 'sit'` with `seat: 0` for a bench seat or `'ride'` astride; hands on a wheel, a bar or reins at rest-space
targets. Draw the part of the vehicle in front of the rider (a door, a side panel) after the rider at a nearer z.

### 0.4 Four-legged animals

`createQuadruped({ L, coat, belly, dark, outline, … })`: L is the body length (chest to rump), the top of the back stands
about 0.8 L high (`J.backV`). Modes: `'stand'`, `'walk'` (with `stride`), `'sit'`, `'lie'`, `'curl'`. Pose fields: `breath`, `ear`
(0..1 twitch), `tail` (−1..1 swing), `head` (−1 down … 1 up), `look`, `blink`, `turn`, `yaw` (§19), `dx`. It rides in
whole px as the biped does (option `smooth`).

| look | options |
|---|---|
| a stocky dog-like body | `legs: 0.42, ears: 'flop'` (the defaults otherwise) |
| long-legged, long-necked grazer or deer-like | `legs: 0.62, neck: 0.32, headSize: 0.15, snout: 1.2, tailLen: 0.15` |
| a small, short-legged, long-tailed body | `L: 20, legs: 0.34, snout: 0.35, headSize: 0.2, tailLen: 0.6, ears: 'up'` |
| a round-eared, bushy-tailed small animal | `ears: 'round', tailW: 0.09` |
| a big mount | `L: 34–40, legs: 0.6, neck: 0.3, headSize: 0.13, snout: 1.4, tailW: 0.08` |

Sizes from §1: keep L ≥ 16 (ambient life of 3–10 px is a few rects, or `wingToBatch` for flyers). Hang horns, manes, saddles and packs on it with `parts` + `add` (`J.headU/V`, `J.backV`, `J.tailU/V`).

### 0.5 Tiny figures (6–14 px) and crowds

Below about 16 px `createFigure`'s outline eats the body. `drawTiny` places a few rects by rule: a head with a hair
row, a body with a lit column on the key's side, legs that step through 4 frames, a swinging arm, an optional carried
thing. Its colours do the work (hair darker than skin, top a value apart from the legs, `topLit` one step up).

```js
// a lane of far walkers: whole laps per loop (crowdMember), each its own speed, size and colours
const TINY = [
  { skin: 0xc88a64, hair: 0x2a1c18, top: 0x3c5a74, topLit: 0x6688a0, legs: 0x2a2622 },
  { skin: 0x8a5a3c, hair: 0x14100e, top: 0x9a3424, topLit: 0xd0603a, legs: 0x34302a, carry: 0xc8b88c },
];
const CM = createCrowdMember(), CROWD = { laps: [1, 2], twoWay: true }, STEP = { phase: 0, facing: 1 };  // hoisted
const S_TINY = makeStyle({ z: Z.ACTOR, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
// render:
r.batch.style(S_TINY);
for (let i = 0; i < 9; i++) {
  crowdMember(CM, i, 7, CROWD);
  const u = (CM.phase + (r.time / T) * CM.laps) % 1, x = CM.dir > 0 ? 40 + u * 560 : 600 - u * 560;
  STEP.phase = cycle(r.time, T, 8 * CM.laps); STEP.facing = CM.dir;
  drawTiny(r.batch, x, laneY, 10 + (i % 3), TINY[CM.variant % TINY.length], STEP);
}
```

On a background layer, place them with `layerToWorldX` at the layer's z (§6.3), and pick colours from the layer's
fogged ramps so they sit in its air. 6–8 px reads as "a person" only by its walk and a head row; 10–14 px carries
hair, a top and a carried thing.

### 0.6 Reading at 1×

A figure reads when its SHAPE, its VALUES and its SIZE work at 1×, before any detail. Check every figure:

```js
import { figureCheck } from './engine/pixelcore.js';
const rep = figureCheck(R.fig, { role: 'hero', bg: 0x3c4250 });  // bg: the wall's mid tone behind it
if (!rep.ok) console.warn(rep.problems.join('\n'));
```

A face is asked for from `FACE_MIN_H` (24 px) of drawn height up: under it no check wants one; draw a figure of 20
to 23 px AT 24.

| role (`FIGURE_MIN_H`: px of YOUR frame, whatever its size) | minimum drawn height |
|---|---|
| game hero | 24 (16 at 320 × 180) |
| other actors, enemies, companions, a resting animal | 14 |
| the subject of a scene, film or poster | 40 |
| crowd, background walkers | 10 |
| tiny far figures | 6 |
| close-up, character sheet | 80 |

`figureCheck` also flags a head under 7 × 7 px (head and hair together, outline included), a head share under 0.22
between 24 and 40 px, fewer than 4 tones on a figure of 24 px or more, a part of 12+ px in one flat tone (not one
declared `flat: true`, nor a strip under 3 px thick, nor a far limb whose `dim` reaches its mid step, nor what shows
of a part lying wholly in a nearer part's contact shade, every cell on its ramp's darkest step: a snout seen past
the back of the head), a mean value
within 0.10 of the background's, and what the
VIEW must show (§19: problems that start `view-drawn: `, `limb-split: `, `whole-px: `); `notes` is advice that
fails nothing.

**Faces and hands at 24–32 px**
- The face is the skin left in front of a cap of hair: hair over the top and the back of the head, 2+ steps darker
  than the skin. A head mostly covered in hair reads as the back of a head.
- One eye, 1 × 2 px in the outline colour, at the front of the face, a little below the middle; a nose bump on the
  silhouette gives the direction. From 26 px `face: true` (§0's table) adds a lighter face patch, a white beside
  the eye and a mouth: use it wherever a cap, a brim or a coloured light leaves the face a strip of skin.
- Hands are skin ellipses at the wrist, at least 3 px across, against a sleeve 2+ steps away in value.
- In a 3/4 view the near arm hangs at the front edge of the torso and the far arm at the back edge.
- Value plan per figure: neighbouring parts alternate (hair dark / skin light / top mid / legs dark); the figure as
  a whole sits ≥ 0.10 in mean value off the wall behind it, darker on a lit wall, lighter or rim-lit on a dark one.

**Read it on the LIT frame too.** `figureCheck` reads albedo against one colour: under a fire, a lamp or a night key
it fails good figures and passes bad ones.
`checkActorsLit` reads the final frame at every box reported with `actorBoxFrom` (every rig drawn with a `name`),
with the figure's exact silhouette and face as it was drawn at that box, and adds the view problems and `notes`. `round.mjs` runs it each round through `__px.figures()` and prints one
line per actor; in your own code:

```js
// in the page after a render (a debug key, say): read what the viewer sees
import { checkActorsLit } from './engine/pixelcore.js';
for (const rep of checkActorsLit(app.renderer.capture('final'), { camX: cam.x, camY: cam.y }))
  if (!rep.ok) console.warn(rep.name, rep.problems.join(' / '));
```

| field | what | must reach |
|---|---|---|
| `edge` | share of the silhouette's edge pixels ≥ 0.08 in luma off the pixel beside them | ≥ 0.55 |
| `sep` | the figure's median luma against the ring of pixels round its box | ≥ 0.05, or `edge` ≥ 0.75 |
| `range` | p90 − p10 luma inside the figure: its form and value plan under this light | ≥ 0.1 |
| `faceMark` | the strongest mark in the face (a pixel under the middle of its face neighbours: eye, brow) | ≥ max(0.15, 0.5 × the SKIN's luma; with under 12 px of skin, the whole face's median); from behind: no face test |
| `faceSep` | how far the hair, collar and top round the face sit from the SKIN's value (median distance in luma, outline px left out; face px on their part's darkest step are line, not skin). A bald head is not asked | ≥ 0.1; else `face: the skin (±0.00) is the same value as the hair and top round it …` |
| `faceSkin`, `parts[g].range` | px of face in the tone round its strongest mark; p90 − p10 luma inside a part group (≈ 0: one tone) | not judged here: the round fails a head of one value with no eye mark and little skin (`head: … the face is lost`, `checks.md` §1) |

From a script without the page, `figureCheckLit(img, box)` takes any RGBA frame and a box (`__px.boxes()` at `vx, vy`)
and separates the figure from the colours round it; `figureMask(fig)`, `faceMask(fig)` (1 = skin, 2 = a line) and `overMask(fig)` make it exact.

**Per part, per state, over the clip.** One moment of the whole silhouette misses a PART lost against what it
passes (dark legs crossing dark props) and a state that fails only somewhere on the route. `checkActorsLit` (what
`__px.figures()` returns) therefore also reports `parts: { head, body, legs }`, each `{ px, contrast }`: the group's
colour distance from what is LOCALLY behind it (`partGroups(fig)` sorts the parts by name, a plan's limbs, feet,
snout and head-layer parts by what they are; pass `parts: { cape: ['cape'] }` for your own groups). `round.mjs` samples it over the still sample and `record.mjs --game` five times a second over
the clip, per STATE, and names what fails (`WARNING: FIGURE OVER THE SAMPLE`):

```
  figures / clip  hero (exact masks): [run x9] ok; head 0.31, body 0.28, legs 0.07 (lost 67 %) · [idle x4] face 50 %; head 0.12, body 0.30, legs 0.22
```

A part is lost in a sample under 0.12 or with under half of its px showing; over a third of a state's samples
opens the row (`FIGURE_CLIP`). Tell the checks the state: `boxes()` rows may carry
`state` (or return it from `inspect()` as `<name>: { state }`); without it every sample is one state, `all`.

```js
// scene.boxes(app): one row per actor, world px
boxes() { return [{ name: 'hero', role: 'hero', state: hero.states.state, ...heroBox() },
                  { name: 'hand', state: carrying ? 'carry' : 'wave', ...handBox() }]; }
```

| the line says | fix |
|---|---|
| `legs` lost in [run] / [walk] | a lighter boot and knee tone, or trousers in a hue the props do not have: `contrastRamp(color, against)` with `against` = the props' tone; lift the walk line 1–2 px off dark prop feet |
| `head` lost, or `face` in a share of a state | hair two steps off the skin, a shaped hair mass (not a cap the head's width); pass the lamp at a lower level (a day lamp: `cap` .3, `life.md` §2) |
| `body` lost against a wall of its own colour | a top off the wall's hue, or a rim on the key side (`fig.light` toward the key) |
| "no masks: a hint" / "parts not measured" | the actor was not reported with `actorBoxFrom` (no figure): the box is cut in three, a hint that thin limbs or a patterned background mislead. Report it with its figure: the exact-mask verdict (`round.mjs`, `record.mjs`, `shot.mjs --at`) decides |

**Faces at 30–40 px under a strong coloured key** (a fire, a lamp, a sunset: the key multiplies every albedo by its
colour, so skin, hair and a top on the key's hue land on one value):

| rule | how |
|---|---|
| the top OFF the key's hue, two steps under the skin | a cool or neutral top under a warm key; the key lifts the skin, not the cloth |
| the form tones face THE light, not the default upper-left | `R.fig.light(lightX − x, lightY − headY)` before `R.build()` each frame; the lit side of the face is the side toward the fire |
| an eye and a brow mark | the eye is the outline colour (dark × any light stays dark); `brow: HAIR[0]` adds a 2 × 1 mark one row clear above it |
| head share 0.28–0.33 for crowd figures | `head: 0.3`; the face keeps ≥ 5 × 5 px of skin |
| skin and top × the light in the palette | `mixRamps([SKIN, TOP], [light])` (`light.md` §14), or lit skin snaps to the light's own ramp |

### 0.7 Other bodies: createPlan

Anything that is not a person or a four-legged mammal is a plan of numbers: one trunk mass, an optional head, limbs
in mirrored pairs, a gait table. `createPlan` does the views (§19), the IK, the gait, which limbs go behind the body
in each view, the eyes and a contact shadow. Every number is rest px (u forward, v up, z across: + is the side nearer
the camera in profile).

```js
// walker.js — a squat body on short folded legs that walks in place. draw(r, x, y, T) inside render.
import { createPlan, GAITS, rampFrom, cycle, loopSway } from './engine/pixelcore.js';

// PLACEHOLDER ramps, dark → light (§0)
export const HIDE = rampFrom([0x10140a, 0x2a3418, 0x4a5a2a, 0x768a44, 0xa8b870, 0xdce4a8], 7);
export const PAD = rampFrom([0x2e2a14, 0x6a6236, 0xa69c62, 0xd8d09a, 0xf6f0d0], 6);

export function createWalker() {
  const R = createPlan({
    outline: 0x0b0a0e, name: 'walker',
    body: { ramp: HIDE, v: 30, ru: 28, rv: 21, across: 1.3, tilt: 0.12, pattern: (u, v) => (v < 17 ? 2 : v < 22 ? 1 : 0) },
    head: { ramp: HIDE, u: 22, v: 12, ru: 17, rv: 14, across: 1.45 },  // from the body centre
    eyes: { u: 9, v: 12, spread: 12, w: 3, h: 3, glint: 0xf4f0d8 },  // from the head centre, z ± spread
    limbs: [  // each mirrored to −z: 4 legs
      { kind: 'leg', ramp: HIDE, at: [-18, -10, 22], len: [16, 16], bend: 1, r: [10, 6, 4], foot: [14, 4], footRamp: PAD, home: 6 },
      { kind: 'leg', ramp: HIDE, at: [18, -12, 18], len: [11, 11], bend: -1, r: [6, 4.4, 3.6], foot: [8, 3.2], footRamp: PAD, home: 4 },
    ],
    gait: { table: GAITS.walk, stance: 0.7, halfStride: 8, lift: 6, bob: 2 },
  });
  /** @param {any} r renderer (inside render) @param {number} x @param {number} y ground row @param {number} T loop s */
  function draw(r, x, y, T) {
    const p = R.pose;
    p.mode = 'walk'; p.stride = cycle(r.time, T, 4);  // 4 strides per loop
    p.breath = loopSway(r.time, T, 2);
    R.build(); R.draw(r, x, y);  // figure, eyes, contact shadow, actor box 'walker'
  }
  return { R, draw };
}
```

About 56 px tall (58 at the top of a stride), 11 colours, ~540 rects and ~0.5 ms a frame. To travel instead of walking in place, move the root by
`noSlideCycle(halfStride, stance)` px per stride.

| option | what |
|---|---|
| `body: { ramp, v, ru, rv, across, tilt, finish, pattern }` | the trunk: an ellipsoid v px up, ru deep (u), rv tall, `across` × ru wide from the front (1.3–1.5 squat, 0.9–1 narrow) |
| `head: { ramp, u, v, ru, rv, across, neck, snout }` | from the body centre; `neck` a radius or `{ r, bend }` (px it bows along u; `[b1, b2]` an S); `snout: { len, r, drop, ramp, front }` a bill, a muzzle: toward the front its tip hangs under the eye line (`front` 0.35 of len; 0 = an end-on capsule), from behind it is drawn behind the head (part `snoutB`) |
| `eyes: { u, v, spread, w, h, color, glint, emis, emisGI }` | on the head: keep `spread + w / 2 <= head.ru × head.across − 1` (inside its outline) and clear of the snout. `spread` 0 = one centre eye (a lens); each eye shows while its spot faces the camera; `emis` glows, `emisGI` (default 0) keeps a lens from lighting the room |
| `limbs[]: { kind, at, len, bend, r, ramp, foot, hand, splay, home, far, extend, caps, pair, finish, footRamp }` | `kind 'leg'` plants a foot, `'arm'` reaches `pose.hands` (2 numbers per arm, rest space; NaN hangs and swings); `bend` +1 knee forward, −1 an ankle or elbow that points back; `foot: [len, r, across]`, `across` = its px width from the front and back (default from `r` and `len`; without a width a foot there is an ankle-wide dot); `home` a number or `[near, far]`; `far: { dim, ramp }` the far-side limb, a pair's twin or an unpaired limb at −z (`dim` 2 when the joint radius `r[1]` is under 3 px, else 1: thin limbs that cross need two steps or another hue; §4); `splay` puts the foot further out in z; `extend` lets the fore part telescope (nested tubes with `trim` collars); `caps` a knee cap in `trim`. Parts of limb k: `limb<k>`, `limb<k>B` (the far twin), on a thin or `far` pair `limb<k>M` (behind the body without being the far one); `foot<k>`, `foot<k>B` with `footRamp` |
| `gait: { table, stance, halfStride, lift, bob, hop, stagger, smooth }` | instances run near, far, near, far …, the GAITS order (`walk`: 4 legs, `tripod`: 6, `tetrapod`: 8); `hop: true` lifts the whole body in the swing; `stagger`: px the near foot stands ahead and the far one behind at rest (the foot's radius; 0 = side by side, the far leg hidden in profile). The body rides in WHOLE px (bob, breath, crouch, hop, look, feet), so `J` anchors and the small rigid parts hung on them at whole-px offsets keep one silhouette; `smooth: true` turns that off (a body of 80 px or more; under it the figure check reports it) |
| `trim`, `parts` + `add(fig, J, layer)`, `light`, `z`, `name`, `shadow`, `size`, `scale` | as for the biped; `J.bodyU/V`, `J.headU/V`, per limb instance `J.hipU/V/Z`, `J.jointU/V`, `J.tipU/V/Z`; `scale` multiplies every rest number (patterns keep the unscaled u, v) |

**Pose** (`R.pose`): `mode` `'stand' | 'walk' | 'crouch'`, `stride`, `halfStride`, `lift` (px a swinging foot rises;
NaN = the gait's), `feet` (two numbers per LEG instance, near, far, near, far: u from the foot's rest place and v
above the ground; NaN = the mode places it. A one-leg rest: `feet[2] = 0; feet[3] = 12`), `yaw` or `turn`, `breath`,
`bob`, `crouch` (0..1, the body drops 30 % of its height), `look` (head forward px), `nod`, `blink`, `hands`, `swing`
(arm swing while walking, rad), `lean`, `dx`, `sy`.

| a body like | the numbers that make it |
|---|---|
| squat, folded legs (above) | wide body `across` 1.3, big head merged into it, hind legs thick (`r[0]` ≈ 0.35 × body rv) with `bend: 1`, short forelegs `bend: -1`, long feet; eye bumps added on the head layer |
| a small body on long legs | `body.v` ≈ 2.5 × body rv, one leg pair `len` ≈ 0.42 × body.v each, `bend: -1` (the ankle points back), thin shank `r [4.6, 2.2, 1.7]`, `foot: [10, 1.7]` (about 6 px across from the front), `neck` + `snout`; `GAITS.biped`, `lift` 0.1 × leg length |
| six legs round a shell | three leg pairs at u = +15 / 0 / −15, `splay` 12, `home` +12 / 0 / −12, front and middle `bend: 1`, rear `bend: -1`; `GAITS.tripod` |
| a machine | the same with `finish: 'metal'` and a 7-step ramp (`base: 3`), `trim` for caps and collars, a lens `eyes: { spread: 0, emis: 110 }`, an arm with `extend` |

- **Views:** set `R.pose.yaw` (§19). Limbs go behind or in front of the body by their depth in that view; from the back
  the head goes behind the body and the snout behind the head.
- **Draw order** of one build, later over earlier: `add 'back'` → limbs behind the body → [neck, head, snout,
  `add 'head'`, when the head is behind the body] → body → `add 'body'` → [the same, when the head is in front] →
  limbs in front → `add 'front'`. Inside one `add` call later shapes cover earlier ones.
- **Parts on the back** (a shell, a pack, a tail fan): in `add`, draw them in the `'back'` layer, and in the
  `'front'` layer when `fig.front < -0.2`: `if (layer !== (fig.front < -0.2 ? 'front' : 'back')) return;`.
  Wrap every ellipse or poly of yours in `fig.solid(k)` (§19), on the centre line too: without it a part is 0–1 px
  wide from the front and back, and one on the back has NO px from behind (`figureCheck(…).notes` names one at a
  `fig.z(±w)` with px left: see the back cell).
- **Pattern** (`pattern(u, v)`): rest coordinates; on a front view u stays on the screen's horizontal (no 1 px combs;
  a part at `fig.z()`: §4).
  Its steps are ADDED to the form tone and clamp at the ramp's ends: on the shade side, already at step 1 or 0, a −1
  or −2 mark fades or vanishes. Give it room (`base: 3` on 5–6 colours, `base: 4` on 8) or draw the marks as a
  darker part on top. Spots and plates at 2–3 scales (a big patch, a small fleck) beat one noise.

### 0.8 Depth per draw, joints, held tools

**A depth per draw call.** `R.draw(r, x, y, z)` (biped, four-legged, plan) draws at that depth this frame: an actor
that circles a post, a fire or a table passes behind and in front of it with one rig.

```js
// an actor circling a prop drawn at Z.PROP: behind it on the far half of the circle, in front on the near half
const a = (r.time / T) * Math.PI * 2, x = cx + Math.cos(a) * 40;
R.pose.yaw = Math.sin(a) > 0 ? VIEWS.threeQuarterBack : VIEWS.threeQuarter;  // facing along the path
R.pose.turn = Math.sin(a) > 0 ? 1 : -1;
R.build();
R.draw(r, x, floorY, Math.sin(a) > 0 ? Z.PROP + 0.01 : Z.PROP - 0.01);
```

(`yaw` wins over `turn`; set `yaw: NaN` to go back to `turn`.) For a raw `createFigure`, keep one `liveStyle` and set
its `z` before `fig.draw`.

**Joints in the world.** After `build()`, `R.J` holds the joints in rest space (biped: `headU/V`, `neckU/V`,
`shU/V`, `elU/V`, `handU/V`, `footU/V`, index 0 near, 1 far; plan: `hipU/V/Z`, `jointU/V`, `tipU/V/Z` per limb
instance) and `R.at(u, v, out)` turns one into px from the drawn root: world = root + out. For a plan's limb set
the lateral place first: `R.fig.z(R.J.tipZ[i]); R.at(R.J.tipU[i], R.J.tipV[i], out); R.fig.z(0)`. Use it for a
rope two actors carry (a sagging line from one world point to the other), a carried lamp's light, a spark where
a hammer lands, a chain's anchor.

**Held tools** are parts in the `'front'` layer drawn in `add`, from the hand along the forearm (§0.1). A tool that
must stay rigid while the arm moves: aim it from `J.handU/V` with a fixed angle, not along the forearm.

**Telescoping limbs, pistons, antennas.** A plan arm with `extend: px` reaches past `len[0] + len[1]`: the fore part
slides out as 2–4 nested tubes with `trim` collars. On any figure, `telescope(fig, u0, v0, z0, u1, v1, z1, n, r0, r1,
part, collarPart)` draws the tubes, and `reachLengths(l1, l2, extend, dist, out)` gives the bone lengths that reach a
target. A long reach must clear the head: aim the target out in front (u ≥ head u + head radius) before it rises.

## 1. Size and detail first

Decide the height H of every figure before you draw it, as a share of the frame height. At 360 px:

| role | game (side view, 8 px tiles) | scene, film, loop, poster |
|---|---|---|
| player / hero | **24–32 px (7–9 %)** | 40–64 px (11–18 %) when people or creatures are the subject; 27–44 px in a wide establishing shot |
| secondary actor (NPC, enemy, companion) | 14–40 px | 24–48 px |
| big creature, boss, vehicle with a face | 60–180 px (17–50 %) | 80–200 px |
| crowd, background walkers (on a background layer) | 10–16 px | 10–20 px, fogged by their layer |
| ambient life (birds, fish, insects, sparks with a will) | 2–8 px | 3–10 px |
| close-up, character sheet, turnaround | — | 80–180 px (40–60 % of the frame) |

At 480×270 multiply the px by 0.75, at 320×180 by 0.5, never under the floors of §0.6, which are px of your own
frame whatever its size (a body plan 14, a face 24) — except the game hero, which stays 16–24 px at 320×180. A game
hero stays small so the world reads around it; then the frame
needs a bigger creature or prop somewhere to carry detail. Small does not mean simple: a 28 px hero still has 4–5
tones per part, a head ≥ 30 % of H, and 2–3 things that lag the body (ears, a sash, a tail, a strap) — §3.1. In a scene with no player, size the subject from the
right-hand column. Props are sized from H (a door ≈ 1.3 H, a cup ≈ 0.08 H), never by eye.

Detail follows H. "Colours" counts every distinct colour drawn on the figure, outline included (`fig.stats()`);
it is roughly materials × ramp steps:

| H | method | materials | steps per material | colours | parts | face | secondary motion |
|---|---|---|---|---|---|---|---|
| ≤ 12 px | `drawTiny` (§0.5), or `createFigure` with 2–3 parts at 12 px | 1–2 | 2 | 3–5 | silhouette + 1 accent | none or 1 px | none or one 1 px tail / sash |
| 12–24 px | `createFigure` | 2–3 | 3–4 | 6–12 | 4–8 | 1 eye px or one emissive accent | 1–2 (hood tip, tail, cape) |
| 24–48 px | `createFigure` + 1–2 patterns | 2–5 | 4–5 | 9–20 | 8–14, seams between materials | eye 1×2, nose and brow from shape | 2–4 (hair, cloth, carried prop, tail) |
| 48–100 px | `createFigure`, patterns at 2 scales, eyes and accents drawn on top | 2–8 | 5–7 | 14–36 | 12–25, joined masses | eye with a highlight px | 4+; every lock, tuft or strap swings on its own phase |
| ≥ 100 px | `createFigure` for the masses + batch primitives on top for plates, seams, rivets, flecks | 3–8 | 5–8 | 20–40 | 25+ | as above | strand banks, chains, cloth |

How the detail is built at the big end: every mass has form from the light
(a lit band, a mid, a shadow band and a core shadow, a 1 px rim under light-facing edges); material texture at 2–3
scales (big tone patches, mid clumps, small marks: flecks, rivets, stitch lines); clustered growth drawn dark mass →
clumps over their own shadow → lit crowns → flecks; hanging strands each on its own swing; one emissive accent that is
a real light (§11); far-side limbs two steps darker where they are thin (joint radius under 3 px), one where thick (§4, `dim`); joints as rounder, lighter caps.

## 2. Silhouette and readability tests

Run these on every figure at 1× before you add detail, and again at the end.

`figureCheck(fig, { role, bg })` (§0.6) measures size, head, tones, flat parts and value separation in one call;
the rest needs eyes:

| test | how | pass |
|---|---|---|
| black fill | draw the display list in one colour: `fig.G.list` through `drawDisplayList(b, fig.G.list, x, y, BLACK)` with `BLACK = fig.colors.map(() => 0)` | kind (person / animal / machine), facing and action read from the shape alone |
| limbs | the same black fill, mid stride and mid gesture | arms and legs show OUTSIDE the body on at least one side; a limb inside the body vanishes: move it or give it a seam |
| motion | `record.mjs --frames`, 4× crops of 8 frames in one `refkit.mjs sheet` | planted feet still, no pop > the §13 bands, nothing still > 20 ticks |
| 1× read | the full frame at 1×, then at 0.5× | you can tell what it is doing; the accent finds it in the dark |

- **One 1 px dark outline around the union** (createFigure does it). World art has none. Above 32 px the lit side of
  the outline turns to the part's darkest step (selective outline), which keeps big figures from looking cut out.
- **Angled props** (staffs, poles) snap to 45° steps below 30 px.
- **Tiny flyers through `r.fx`**: batch primitives cast depth-offset sun shadows of (z_receiver − z_caster) ·
  `sun.shadowLength` px (≈ 16 px from ACTOR onto WALL at the default 90): rods on the wall behind small things.

## 3. A figure from parts by hand

`createFigure` turns parts in rest space into a lit-looking, outlined figure: ONE outline for the union, form tones from
a light direction (lit band, shadow band, core shadow, rim), a dark seam where a part in front meets one behind,
occlusion under parts in front, and rest-space patterns. The scene light still comes from the engine on top.
`createWalk` / `walkAt` give feet and body bob for a stride phase; `loopPath` walks a stretch and back with whole
stride cycles and narrowed turns; `loopSway` / `loopBlink` / `loopBump` give idle life.

The module below is complete (44 px: it walks a stretch, idles, turns, blinks, breathes and carries a small light):
copy it, then change parts, proportions and ramps for the brief.

```js
// person.js — one figure from parts: walks a stretch and back, idles at each end, blinks, carries a small light.
// A pure function of t: the same in a game, a film replayed from 0, and a seamless loop of T seconds.
import {
  Z, makeStyle, rampFrom, hexToLinear, createFigure, createWalk, walkAt, createLoopPath, loopPath,
  loopSway, loopBlink, loopBump,
} from './engine/pixelcore.js';

// PLACEHOLDER ramps, dark → light (§0)
export const COAT = rampFrom([0x1a1820, 0x3c3644, 0x6a5e6e, 0xa496a0, 0xdcd0d4], 6);
export const SKIN = rampFrom([0x2a1810, 0x7a4a34, 0xc08a68, 0xf0c8a4], 5);
export const BOOT = rampFrom([0x0c0a0c, 0x2a2228, 0x4a3e44], 3);
export const GLOW = rampFrom([0xa05a28, 0xf0b060, 0xfff4dc], 3);
const OUTLINE = 0x0c0a10;

const S_FIG = makeStyle({ z: Z.HERO, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });  // occ 0: see §4
const S_EYE = makeStyle({ z: Z.HERO - 0.004, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
const S_GLOW = makeStyle({ z: Z.HERO - 0.004, occ: 0, emis: 200, emisGI: 120, outline: null, shade: 'flat' });
const LIGHT = { x: 0, y: 0, color: hexToLinear(GLOW[1]), intensity: 0.9, radius: 48, kind: 'spark' };  // weak on HERO

/** @param {{ x0: number, x1: number, floorY: number, T: number, H?: number }} o */
export function createPerson(o) {
  const H = o.H ?? 44;  // standing height, px: every number below is a fraction of H
  const fig = createFigure({
    size: [Math.ceil(H * 1.2), Math.ceil(H * 1.3)], outline: OUTLINE, light: [-0.6, -0.8],
    parts: {  // BACK → FRONT
      armFar: { ramp: COAT, dim: 1 }, legFar: { ramp: COAT, dim: 2 }, bootFar: { ramp: BOOT },  // thin legs: 2 steps apart
      legNear: { ramp: COAT }, bootNear: { ramp: BOOT },
      coat: { ramp: COAT, pattern: (u, v) => (v < H * 0.4 ? -1 : 0) },  // a darker skirt band (rest space)
      hood: { ramp: COAT }, head: { ramp: SKIN },
      armNear: { ramp: COAT }, hand: { ramp: SKIN },
    },
  });
  const P = fig.part, W = createWalk({ stance: 0.62, lift: H * 0.06, bob: Math.max(1, H * 0.03) });
  const path = createLoopPath(), POSE = { turn: 1, dx: 0, shear: 0, sy: 1 }, A = new Float64Array(2);
  const hipV = H * 0.46, shV = H * 0.77, legL = (hipV - 2) * 0.53, armL = H * 0.16;
  // the coat in rest space (u forward, v up), a 3/4 view (a strict profile is a stick): shoulders, then the hem
  const CU = [-H * 0.13, H * 0.11, H * 0.17, -H * 0.18], CV = [shV + 1, shV + 1, H * 0.3, H * 0.3], CVb = new Float64Array(4);
  let x = 0, blink = 0, eyeX = 0, eyeY = 0, handX = 0, handY = 0;

  /** pose everything for time t (seconds) @param {number} t */
  function pose(t) {
    loopPath(path, t, o.T, { x0: o.x0, x1: o.x1, pingpong: true, walk: 0.35, cycleLen: H * 0.62, stance: W.stance });
    W.halfStride = path.halfStride; walkAt(W, path.phase);
    const k = path.moving ? 1 : Math.max(0, 1 - path.still / 0.3);  // 1 walking … 0 standing, eased
    const breath = loopSway(t, o.T, 3), look = loopBump(t, o.T, 2, 0.3, 0.2);
    x = path.x;
    POSE.turn = path.turn; POSE.dx = x - Math.round(x); POSE.shear = 0.06 * k; POSE.sy = 1 + 0.01 * breath * (1 - k);
    fig.begin(POSE);
    const bob = W.body * k, swing = Math.cos(path.phase * 6.2832) * 0.45 * k;
    for (let i = 1; i >= 0; i--) {  // far leg first, then near
      const fu = W.u[i] * k + (i ? -1.5 : 1.5) * (1 - k);
      fig.limb(i ? -1 : 1, hipV + bob, fu, W.v[i] * k + 2, legL, legL, 1, H * 0.06, H * 0.05, H * 0.045, i ? P.legFar : P.legNear);
      fig.capsule(fig.joint.eu - 0.5, fig.joint.ev - 0.5, fig.joint.eu + H * 0.08, fig.joint.ev - 1, H * 0.045, H * 0.04, i ? P.bootFar : P.bootNear);
    }
    // arms swing opposite to the leg on their side and show OUTSIDE the coat at the ends of the swing
    fig.limb(-H * 0.1, shV + bob, -H * 0.1 + 2 * armL * Math.sin(swing), shV + bob - 2 * armL * Math.cos(swing), armL, armL, -1, H * 0.05, H * 0.045, H * 0.04, P.armFar);
    for (let i = 0; i < 4; i++) CVb[i] = CV[i] + bob;
    fig.poly(CU, CVb, 4, P.coat);  // body: one soft mass
    fig.capsule(-H * 0.07, H * 0.84 + bob, -H * 0.02, H * 0.92 + bob, H * 0.12, H * 0.1, P.hood);  // behind the face
    fig.ellipse(H * 0.03, H * 0.86 + bob + 0.4 * breath, H * 0.1, H * 0.11, P.head);
    const nu = H * 0.09 + 2 * armL * Math.sin(-swing), nv = shV + bob - 2 * armL * Math.cos(swing);
    fig.limb(H * 0.09, shV + bob, nu, nv, armL, armL, -1, H * 0.055, H * 0.05, H * 0.045, P.armNear);
    fig.capsule(fig.joint.eu, fig.joint.ev, fig.joint.eu + 0.5, fig.joint.ev - 1, H * 0.045, H * 0.04, P.hand);
    fig.finish();
    fig.at(fig.joint.eu + 1, fig.joint.ev - 3, A); handX = A[0]; handY = A[1];  // the carried light, root-relative
    fig.at(H * 0.09 + look * 0.5, H * 0.87 + bob, A); eyeX = Math.floor(A[0]); eyeY = Math.floor(A[1]);
    blink = loopBlink(t, o.T, 7, 2);
  }

  /** @param {any} r renderer (inside scene.render) */
  function draw(r) {
    const rx = Math.round(x), b = r.batch;
    b.style(S_FIG); fig.draw(b, rx, o.floorY);  // ONE rounded root for every part
    b.style(S_EYE); if (!blink) b.rect(rx + eyeX, o.floorY + eyeY, 1, 2, OUTLINE);
    b.style(S_GLOW); b.rect(Math.round(rx + handX) - 1, Math.round(o.floorY + handY) - 1, 2, 3, GLOW[2]);
    LIGHT.x = rx + handX; LIGHT.y = o.floorY + handY; r.addLight(LIGHT);  // one accent = one real light
  }
  return { pose, draw, fig };
}
```

Wiring: import `{ createPerson, COAT, SKIN, BOOT, GLOW }`, add the four ramps to
`buildPalette({ ramps })` (a colour missing from it snaps to a neighbour), create it once in the scene factory
(`const person = createPerson({ x0: 80, x1: 300, floorY: L.floorY, T: 8 })`) and in `render(r)` call
`person.pose(r.time); person.draw(r);`. For a game, feed `pose` your own phase and position instead of `loopPath`
(§7). Then run the §2 tests, `figureCheck(person.fig, { pairs: [['legNear', 'legFar']] })` (a figure built by hand
names its thin limb pairs, or nothing measures them: `limb-split`, §19), and look at 4× crops of 8 frames.

### 3.1 A 28 px game hero

**The short path: `createHero`** (`anim/states.js`): a `createBiped` with game states, a face and a cloth tail, driven
by the controller's anim record.

```js
// hero: the short path. ctl = createPlatformer's hero: ctl.anim = { x, y (feet), vx, vy, facing, grounded, state }
const hero = createHero({ H: 30, skin: SKIN, top: COAT, legs: CLOTH, hair: HAIR, outline: INK, face: true, name: 'hero',
  cloth: { joint: 'neck', color: 0xe07020, against: 0xf0e6d0 } });  // a scarf pushed off what is behind it
hero.reset(ctl.anim.x, ctl.anim.y);
function tick(dt) { hero.update(dt, ctl.anim, wind.sample); }  // each fixed tick, after ctl.update(dt, input)
function draw(r) { hero.draw(r); }  // cloth behind, the figure, the knot
const rep = figureCheck(hero.R.fig, { role: 'hero', marks: hero.R.faceMarks });  // rep.face, rep.problems
```

- **States** (`hero.states.state`, `POSE_STATES`): idle (breath, blink), run (a flight phase, bent arms that pump),
  anticipate (a crouch on the launch floor), rise / apex / fall (one air pose eased by `vy`: knee up, tuck, legs
  reaching), land (a squash scaled by the fall speed), climb (the BACK to the camera, hands and feet alternating).
  `createStates(R, o)` drives any biped of yours; `S.pose('apex', 0)` holds one pose for a sheet.
- **Face**: `face: true` (§0's table) reads best in profile at 26–32 px; check it on the lit frame.
- **Cloth**: `cloth` = `createClothTail` options: a verlet ribbon on a joint (`neck | head | chest | hip | shoulder |
  hand`), fed the scene's wind. `color + against` builds its ramp with `contrastRamp`, at least 0.25 off the colour
  behind it. Wave-cloth panels, flags and coats: §20; strands: §10.
- **Checks**: a `boxes()` row with `role: 'hero'` gets the face test (`figureCheckLit(img, box, { role: 'hero' })`),
  and with `state: hero.states.state` its head, body and legs are measured per state over the clip (§0.6); `ribbonCheckLit` measures a tail against what is behind it; `figureCover` + `occlusionOverClip`
  (or `createOcclusionMeter`) report a hero hidden behind nearer layers ("hidden for 1.2 s from frame 10"); the
  pilot's route lint catches a standing hop (`framework.md` §10.5).

**By hand**, for a body `createBiped` does not cover (ears, a tail, a sash): the same kit at game size, driven by a
controller's anim record instead of `loopPath` (§7). What makes a small hero look made rather than placeholder, in the module below (≈ 150 rects, 185 at most, and ≈ 0.07 ms a tick in all): one
outline with 4–5 tones per part and seams (`createFigure`, 11 parts); a head ≥ 30 % of H and a body kept round through
a turn (`fig.solid(0.8)`, §4); a distance-driven stride with planted feet (`createWalk` + `stridePhase`), legs tucked
in the air; one spring each for the squash on landing, ears that trail speed and a tail that lifts on a fall; sash
ends that stream back (`createStrandBank`); a contact shadow that shrinks with the jump (`contactShadow`, §18: 4 fx
rows); a box scripts can crop (`actorBoxFrom`, §19).

```js
// hero.js — a 28 px game hero from parts: ears, a sash and a tail that lag the body; run, jump, fall and land poses
// read from the controller's anim record each tick. Pure rig: it never moves the body, it only shows it.
import {
  Z, makeStyle, rampFrom, createFigure, createWalk, walkAt, stridePhase, createTurn, turnFacing,
  createSpring, springStep, springKick, createStrandBank, strandStep, strandTip, contactShadow, actorBoxFrom,
} from './engine/pixelcore.js';

// PLACEHOLDER ramps, dark → light (§0)
export const FUR = rampFrom([0x1c1418, 0x4a3430, 0x8a6450, 0xc89a74, 0xf0d4b0], 5);
export const TUNIC = rampFrom([0x101820, 0x243a4c, 0x3e6278, 0x6a94a8, 0xa8c8d4], 5);
export const SASH = rampFrom([0x2a0c0c, 0x6c1e18, 0xb43c24, 0xec7a40], 4);
const OUT = 0x0c0a10;
const S_FIG = makeStyle({ z: Z.HERO, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
const S_EYE = makeStyle({ z: Z.HERO - 0.004, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });

/** @param {{ H?: number }} [o] */
export function createHero(o = {}) {
  const H = o.H ?? 28;  // every number below is a fraction of H
  const fig = createFigure({
    size: [Math.ceil(H * 2), Math.ceil(H * 1.8)], outline: OUT, light: [-0.6, -0.8],
    parts: {  // BACK → FRONT
      earFar: { ramp: FUR, dim: 1 }, tail: { ramp: FUR, pattern: (u) => (u < -H * 0.33 ? 1 : 0) },
      legFar: { ramp: TUNIC, dim: 2 }, armFar: { ramp: FUR, dim: 1 }, sashTail: { ramp: SASH, dim: 1 },
      legNear: { ramp: TUNIC }, body: { ramp: TUNIC, pattern: (u, v) => (v < H * 0.36 ? -1 : 0) },  // 2 steps off legFar
      head: { ramp: FUR }, sash: { ramp: SASH }, earNear: { ramp: FUR }, armNear: { ramp: FUR },
    },
  });
  const P = fig.part, W = createWalk({ stance: 0.45, halfStride: H * 0.2, lift: H * 0.12, bob: 1 });
  const turn = createTurn(1), sq = createSpring(1), ear = createSpring(0), tailS = createSpring(0);
  const sash = createStrandBank([H * 0.2, H * 0.15], { zeta: 0.2 });
  const POSE = { turn: 1, dx: 0, sy: 1, shear: 0 }, A = new Float64Array(2), T2 = new Float64Array(2);
  const s = { x: 0, y: 0, gy: 0, phase: 0, air: 0, wasGrounded: true, eyeX: 0, eyeY: 0, rx: 0, ry: 0, t: 0, blink: 0 };
  const hipV = H * 0.38, shV = H * 0.62, legL = hipV * 0.52;

  /**
   * One fixed tick. rec = the controller's anim record (never written back).
   * @param {{ x: number, y: number, vx: number, vy: number, grounded: boolean, facing: number, ground?: number }} rec
   *   x, y = the feet (world px); ground = the floor row under it (for the contact shadow)
   * @param {number} dt
   */
  function step(rec, dt) {
    s.t += dt; s.x = rec.x; s.y = rec.y; s.gy = rec.ground ?? rec.y;
    const f = turnFacing(turn, rec.facing), speed = Math.abs(rec.vx);
    if (rec.grounded && !s.wasGrounded) { springKick(sq, -4); springKick(ear, 9); springKick(tailS, -6); }  // landing
    if (!rec.grounded && s.wasGrounded && rec.vy < 0) { springKick(sq, 3); springKick(ear, -7); }  // takeoff
    s.wasGrounded = rec.grounded;
    s.air += ((rec.grounded ? 0 : 1) - s.air) * (1 - Math.exp(-dt * 18));
    if (rec.grounded) s.phase = stridePhase(s.phase, speed * dt, W.cycleLen);
    springStep(sq, 1, 7, 0.35, dt);  // squash: one visible overshoot
    springStep(ear, speed * 0.012 - rec.vy * 0.006, 6, 0.3, dt);  // ears trail speed, lift when falling
    springStep(tailS, -rec.vy * 0.01 + Math.sin(s.t * 2.6) * 0.15, 4, 0.3, dt);
    strandStep(sash, dt, rec.vx, rec.vy, -rec.vx * 9);  // the sash streams back with speed
    if (Math.floor(s.t / 3.7) !== Math.floor((s.t - dt) / 3.7)) s.blink = 6;
    if (s.blink > 0) s.blink--;
    pose(f, speed);
  }

  /** @param {number} f facing ±1 @param {number} speed */
  function pose(f, speed) {
    const run = Math.min(1, speed / (H * 2)) * (1 - s.air);
    walkAt(W, s.phase);
    POSE.turn = turn.faceS; POSE.dx = s.x - Math.round(s.x); POSE.sy = sq.x; POSE.shear = 0.1 * run + 0.04 * s.air;
    fig.begin(POSE);
    const bob = W.body * run;
    const ea = Math.max(-1, Math.min(1.2, ear.x));
    fig.z(-2); fig.capsule(-H * 0.03, H * 0.9 + bob, -H * 0.08 - ea * H * 0.14, H * 1.08 + bob, H * 0.065, H * 0.03, P.earFar);
    fig.z(0); fig.capsule(-H * 0.14, hipV + bob, -H * 0.38, hipV + H * 0.12 + tailS.x * H * 0.2 + bob, H * 0.075, H * 0.05, P.tail);
    for (let i = 1; i >= 0; i--) {  // legs: stride on the ground, tucked in the air
      const tuck = s.air, fu = W.u[i] * run + (i ? -1 : 1) * H * 0.06 * (1 - run) + (i ? -0.12 : 0.12) * H * tuck;
      const fv = W.v[i] * run + H * 0.16 * tuck;
      fig.z(i ? -2 : 2);
      fig.limb(i ? -H * 0.05 : H * 0.05, hipV + bob, fu, fv, legL, legL, 1, H * 0.07, H * 0.06, H * 0.055, i ? P.legFar : P.legNear);
    }
    fig.z(-2); fig.limb(-H * 0.06, shV + bob, -H * 0.08 - H * 0.12 * run, shV - H * 0.22 + bob, H * 0.14, H * 0.12, -1, H * 0.05, H * 0.045, H * 0.045, P.armFar);
    fig.z(0); fig.solid(0.8);
    fig.ellipse(0, H * 0.5 + bob, H * 0.15, H * 0.16, P.body);
    fig.ellipse(H * 0.04, H * 0.8 + bob, H * 0.17, H * 0.16, P.head);  // a big head: ≥ 30 % of H reads at 28 px
    fig.solid(0);
    fig.capsule(-H * 0.1, shV + H * 0.06 + bob, H * 0.1, shV + H * 0.04 + bob, H * 0.06, H * 0.06, P.sash);
    for (let i = 0; i < sash.n; i++) {  // sash ends: pendulums from the neck knot
      strandTip(sash, i, 0, 0, T2);
      const ru = -H * 0.08, rv = shV + H * 0.04 + bob;
      fig.capsule(ru, rv, ru + T2[0] * f, rv - T2[1], H * 0.045, H * 0.03, P.sashTail);
    }
    fig.z(2); fig.capsule(H * 0.06, H * 0.91 + bob, H * 0.03 - ea * H * 0.14, H * 1.1 + bob, H * 0.065, H * 0.03, P.earNear);
    fig.limb(H * 0.06, shV + bob, H * 0.1 + H * 0.16 * run, shV - H * 0.2 + bob + H * 0.15 * s.air, H * 0.14, H * 0.12, -1, H * 0.05, H * 0.045, H * 0.045, P.armNear);
    fig.z(0);
    fig.finish();
    fig.at(H * 0.14, H * 0.82 + bob, A); s.eyeX = Math.floor(A[0]); s.eyeY = Math.floor(A[1]);
  }

  /** @param {any} r renderer (inside scene.render) */
  function draw(r) {
    s.rx = Math.round(s.x); s.ry = Math.round(s.y);
    r.batch.style(S_FIG); fig.draw(r.batch, s.rx, s.ry);  // ONE rounded root
    r.batch.style(S_EYE); if (!s.blink) r.batch.rect(s.rx + s.eyeX, s.ry + s.eyeY, 1, 2, OUT);
    contactShadow(r.fx, s.rx, s.gy, H * 0.55, Z.HERO + 0.004, s.gy - s.ry);
    actorBoxFrom('hero', fig, s.rx, s.ry, r.time);  // scripts crop the hero by this box
  }
  return { s, fig, step, draw };
}
```

Wiring: add `FUR`, `TUNIC`, `SASH` to `buildPalette({ ramps })`; create it once (`const hero = createHero({ H: 28 })`);
in `update(dt)` run your controller, then `hero.step(rec, dt)`; in `render(r)` call `hero.draw(r)`; give the scene
`boxes() { return actorBoxes(); }` so `round.mjs --box hero` crops it (§19). A four-legged hero
is the same module with `createWalk({ legs: 4 })`, two more `limb` calls at `z(±3)` and the body as one `solid`
ellipse longer than it is tall. Check it with `figureCheck(hero.fig, { pairs: [['legNear', 'legFar']] })`,
`fig.stats()` (§1 row 24–48 px: 9–20 colours, ≥ 4 tones) and 4× crops
of 8 frames cropped by the actor box (§19).

## 4. The figure kit in depth

**Rest space**: u forward (the way the figure faces), v UP, (0, 0) on the ground between the feet. The pose frame
(`begin({ sy, sx, shear, rot, turn, yaw, dx, dy })`) maps it to the grid: squash, lean, rotation, a signed turn width (−1
faces left; |turn| < 1 narrows through a turn) or a view angle `yaw` (§19: front, three-quarter, side, back) and the
sub-pixel offset of the root (`dx = x − Math.round(x)`). Rest space has a third axis, z (across the body, + the side
nearer the camera in profile), set with `fig.z` before the shapes. Draw
the display list at ONE rounded root: every part moves together, nothing jitters 1 px against the body. Draw people
and animals in a 3/4 view: a strict profile is a stick (a person's torso ≈ 0.25–0.3 H wide, not 0.15 H).

| call | what |
|---|---|
| `capsule(u0, v0, u1, v1, r0, r1, part)` | tapered segment: limbs, neck, tails, tufts, horns |
| `ellipse(u, v, ru, rv, part, tilt?)` | soft masses: torso, head, belly, hump, hat crown; narrows with the turn unless `solid` |
| `poly(us, vs, n, part)` | any simple polygon (≤ 32 points): coats, aprons, wings, plates; narrows with the turn unless `solid` |
| `line(u0, v0, u1, v1, part)` | 1 px marks inside the figure |
| `limb(u0, v0, tu, tv, l1, l2, bend, r0, r1, r2, part)` | two-bone IK from a root toward a target; on a limb that hangs down `bend` +1 = the joint points forward (a knee), −1 back (an elbow, a hock, a bird's ankle); `fig.joint` = joint and tip |
| `capsuleZ(u0, v0, z0, u1, v1, z1, r0, r1, part)` · `limbZ(u0, v0, z0, tu, tv, tz, …)` | a capsule or a limb with its own z at each end: legs that splay out sideways, a tail that swings across |
| `reframe({ turn, … })` | change the frame for the shapes that follow (a head that narrows only to 80 % in a turn) |
| `z(across)` | shapes that follow sit at that lateral place (shoulders ±half their width, eyes ±a third of the head); off the profile they slide sideways by z · sin(yaw), against the facing from the front and with it from the back. It stays set: `z(0)` before the next centred mass. An ellipse or poly at a z needs `solid(k)` to have a width from the front and back (`fig.squeezed` marks the parts that lack it). A `pattern` on a part at a z reads u round the middle of the part's own u extent, at its drawn width and never under 0.7 px per unit: end-on, a plate w px wide shows about w / 0.7 units of u (the −z twin mirrored), so a pattern that must show whole there depends on v only |
| `solid(k)` | ellipses and polygons that follow are ellipsoids k (0..4) times as wide across as they are deep: 1 a head or a dome, 1.2–1.4 a torso or a squat body, 0.5 a keel. Width × √(cos² + k² sin²) through a turn; centres still move with it. `solid(0)` ends it (begin resets it) |
| `front` · `depth(u, z)` | sin(yaw) of the frame (+1 front, −1 back) · how near the camera a rest point is now: decide what a view shows (a face while `front > -0.2`) and the order of paired parts |
| `light(x, y)` | point the form tones at a light (toward it, screen space): a figure beside a fire or lamp, each frame before `begin` |
| `bounds(x, y, out)` | the drawn box of the last `finish()` at root (x, y): `[x, y, w, h]` world px (crops, actor boxes, shadows) |
| `turn` · `rot` · `facing` | the current frame's turn width, rotation and facing sign (read-only; glints use them) |
| `at(u, v, out)` / `toRest(x, y, out)` | rest ↔ root-relative px: eyes, accents, lights, anchors for chains and props |
| `finish()` · `draw(batch, x, y)` · `stats()` | outline + tones + display list (lone px are taken out: form tones and the cells a pattern changed are cleaned apart, so a 1 px fleck of a pattern stays as drawn; flat parts are left alone) · draw at the root · size, colours, tones, rects |

**Part options** (declare back → front; the order is the layering):

| option | effect |
|---|---|
| `ramp` | 2–8 colours dark → light; the mid tone is step 1 (≤ 4 colours) or 2 (more). Ramps go into `buildPalette` |
| `dim: 1–2` | the whole part steps darker: far legs and arms, the far side of a body. Two steps down a ramp of 3–4 colours is its darkest tone, one flat tone. The body plans dim a far limb 2 when its joint radius is under 3 px (a biped's legs under about 63 px of height, its arms under 72; a quadruped's legs under 68 px of length), else 1; from the front and back a thin far limb is a Mid part, 1 down (`legMid`, `shoeMid`, `armMid`, `handMid`, `legsMid`, `pawsMid`; a plan's `limb<k>M`). An unpaired plan limb at z ≥ 0 has no M part (behind the body it is `limb<k>B`, 1 down), and two unpaired thin legs at ±z are a `limb-split` pair |
| `join: '<earlier part>'` | one mass with that part: no seam, shaded across both (a hump on a back, a rump, a sleeve) |
| `pattern(u, v) → steps` | rest-space material: hem bands, stripes, patches, fur locks (stretched noise), plate seams; sticks to the body through squash and turns. The steps add to the form tone and clamp at the ramp's ends (§0.7) |
| `flat: true` | no form tones (mid + dim + pattern): eyes, buttons, glowing parts drawn over; `figureCheck` asks it for none |
| `seam: false` | no dark seam where a part in front touches this one |
| `base` | which step is the mid tone |
| `finish: 'metal'` | hard bands instead of soft ones: highlight +2, lit +1, a DARK reflection band −2 right after it, mid, shadow −1, a bounce rim +1 on the far edge. A 6–8 step ramp with `base: 3` (§17) |
| `finish: 'gloss'` | the matte bands plus a narrow +2 highlight on the lit edge: lacquer, enamel, wet skin, polished wood |

**Light direction** (`light: [x, y]`, TO the key light, screen space, default [−0.6, −0.8]): match the scene's key so
the form tones agree with the engine's light. Form tones are 1–2 ramp steps; the engine's lights, fog and shadows still
act on the figure.

**Big figures (≥ 60 px)**: grid `size` ≥ figure box + 8, `march` ≈ half the thickest part (default 24 cells). Cost per
tick: ~0.04 ms at 30 px, ~0.15 ms at 56 px, ~0.6 ms at 104 px. Masses as joined ellipses; hair and skirts as
locks (below); fur as a stretched-noise pattern
(locks run down the body), plus big patches at a second scale. Plates, rivets, sheens and flecks go on top as batch
primitives in the same root (`r.batch` rect / line / capsule with `outline` + `shade: 'round'` for engine-lit plates).

**Occluder or not**: a figure drawn with `occ: 255` blocks point lights for everything beside and behind it, and
beside a small light it throws a hard black cone. Draw figures at `occ: 0` and give them soft shadows instead: `contactShadow` under the feet and
`wallShadow` on the wall behind from a near point light (§18). Keep `occ: 255` for a big creature that should really
block a light, far from the light.

**Hair, skirts, manes as locks**: each lock is two capsules, a root joined to the body (`join`: no seam, shaded with
the mass) and a free end as its own part that swings (`loopSway` with a phase lag down the body, plus the walk's bounce
and a drag of 0.05–0.07 × speed). Root heights and lengths vary per lock (hash them once); a skirt of identical tufts
under one straight seam reads as a fringe of icicles.

**Rect count** (`stats().rects`): ~110 at 44 px, ~340 at 60 px with 8 materials, ~2000 at
90 px with fur patterns. Patterns that flip every cell cost the most; coarse patches are cheap.

**Turns and views**: a figure that turns on the spot (`loopPath` turn or `turnFacing`, ~7 ticks) passes through the
front half of the turn; a model sheet sets the view outright (`yaw`). Either way the view comes from where you put
the parts, not from squeezing a profile: the rows of §19 (lateral places with `fig.z`, a `solid(k)` per mass, what
a view hides by `fig.front` or `fig.depth(u, z)`). Forward features (muzzle, belly, a chest panel) at `z(0)` come
to the centre in a front view. A heavy creature also turns slower (`turnRate` 0.08–0.1).

## 5. Motion numbers relative to height

H = standing height in px. At 18 px, 1 px = 5.5 % of H: small numbers are big.

| quantity | value |
|---|---|
| half stride (foot ahead of the hip at touchdown) | walk 0.17–0.2 H, run 0.3 H; `cycleLen = 2 · halfStride / stance` (walk ≈ 0.6 H at stance 0.62) |
| leg length (two bones, hip to ankle) | ≈ hip height − ankle; legs that are too long bend at mid stance and look crouched |
| walk speed | 0.9–1.6 H/s; heavy creature 0.5–0.8 H/s; run ≈ 6.7 H/s (120 px/s at 18 px), a step every 333 ms |
| stance share | walk 0.6–0.72 (heavy 0.7+), run 0.35–0.5; at game run speed 20–30 % |
| walk bob | 1 px at H ≤ 30 (2 px reads as a hop); ≈ 3 % H above |
| foot lift | 5–7 % H (walk), 12–20 % H (run) |
| arm swing | ±0.3–0.45 rad walking, opposite to the leg on the same side; a loaded arm ±0.1–0.15 |
| lean into speed | 0.05–0.12 shear walking, 0.12–0.17 running (≈ 2–3 px at the head) |
| idle breath | 1 px (head and shoulders only, feet fixed) every 2.4–4 s; big bodies `sy` ± 0.8–1.2 % |
| squash on landing | −2 px for 3 ticks, −1 px for 3 ticks (21 → 19 → 17 → 16, not 21 → 17); jump ±1–2 px |
| tail swing | ±10° running (±25° reads as flapping); a flick every 1.5–3 s idle |
| cloak / cape trail | ≤ 4 px behind the idle outline, ≥ 3 px thick |
| hair, tufts, straps | sway 1.5–3 px at the tip, phase lag 0.04 cycle per tuft down the body, drag 0.05–0.07 s × speed |
| look | eye 1 px with the lean, 3–4 px for a look; head turn ≥ 80 % width in a body turn |
| dash pose | flat, ≈ 0.5 H tall × 1.2 H long |

## 6. Loops, films and crowds

A seamless loop needs every motion periodic in T: functions of `r.time` with whole cycles (`core/period.js` `cycle`,
`wave`, `pulse`, `loopWind`, and the actor helpers below) instead of simulation. A film replayed from t = 0 may also
simulate (`castScene`, §10). Check: `__px.time(0)` and `__px.time(T)` byte-identical, `record.mjs --motion` seam ≈ the
mean change per frame, `record.mjs --twice` identical.

### 6.1 Actors that enter and leave a loop

`loopPath(out, t, T, { x0, x1, laps, phase, walk, wait0, pingpong, cycleLen, stance, ease, turnRate })` is a closed-form
path: wait at x0 → walk to x1 → (pingpong: wait, walk back) → wait, `laps` whole times per loop. It returns position,
facing, `turn` (narrowed around each pingpong turn), a stride `phase` with a WHOLE number of cycles per crossing (the
seam meets the same foot pose), the `halfStride` that keeps feet planted at that cycle, `moving`, `speed` and `still`
(seconds to the nearest walk: ease a stand pose in with `min(1, still / 0.3)`).

| the actor should | set |
|---|---|
| cross the frame and leave | x0 / x1 a figure width OFF frame; `walk` < 1 leaves it off frame for the rest of the lap |
| appear from behind something | x0 behind an occluder drawn at a nearer z (a post, a door frame, a wall end) |
| pace and idle | pingpong, x0 / x1 in frame, `walk` 0.3–0.4 |
| come and go several times | `laps` 2–3 (speed rises with laps: keep it in the §5 range) |
| differ from its neighbours | `phase` per actor (0..1 of a lap) |

Pick `cycleLen` from the figure (§5), not from the loop: `loopPath` rounds the crossing to whole cycles. Speed is
|x1 − x0| / (walk · T / laps); pick `walk` and `laps` so it lands in the §5 range.

```js
// inside render: a walker (path = createLoopPath(), W = createWalk(...), height H) that enters from the left,
// crosses and leaves right once per 12 s loop, off frame for the last 30 % of it
loopPath(path, r.time, 12, { x0: -30, x1: 670, walk: 0.7, cycleLen: H * 0.6, stance: W.stance });
W.halfStride = path.halfStride; walkAt(W, path.phase);  // feet + bob for this frame, then pose the figure
```

### 6.2 Crowds

`crowdMember(out, i, seed, { laps: [1, 2], size: 0.08, variants: 3, lanes: 2, twoWay: true })` gives member i a whole
number of laps per loop (speed variety that still loops), a golden-ratio phase (no bunching), a size factor, a variant
(which ramp, hat, prop), a lane (depth row) and a direction. One `createFigure` per member (built once), posed per
frame; 10–16 px members need 2–3 parts and no face (below 16 px `drawTiny`, §0.5). Vary silhouettes first (hat, bag, height), colours second. Lanes
farther back: smaller, fogged by their z, slower in px/s.

### 6.3 Actors on background layers

An actor that lives on a parallax layer (a cart on a far road, walkers on a far ridge, a light crossing a far bridge)
is drawn per frame at `layerToWorldX(layerPx, parallax, r.camera.x)` (and `layerToWorldY`; the scalar form of
`liveFromLayer`, `scenes.md` §8.19), at the layer's z, so fog,
light and parallax match the layer it stands on. Keep it small (crowd row of §1), low contrast and slow; no emissive
accent unless the layer's mood is night.

### 6.4 Bystanders do something

A second figure that only stands (a shopkeeper, a guard, workers on a far platform) is a prop with a face, and a hero who
stands at the goal for the last seconds of a clip is the same. Every named figure on screen gets ONE action with a
start, a hold and a return, on its own cycle count, and the hero's last beat is an action too (light a lamp,
wave, sit, look up):

| action | how (all with `createKeyLoop`, §0.1) | reads at |
|---|---|---|
| carry a load across and back | `loopPath` pingpong between two marks + a crate drawn at the hands (`add`), `bow` .15, a set-down key with a hold | ≥ 14 px |
| wave, hail, point | one hand's target 0.9 H up and out, two quick sways at the top (keys 0.05 apart), hold, drop; the figure faces the hero | ≥ 14 px; the arm must leave the silhouette |
| haul a line, turn a winch, pump | both hands on one target that travels 4–6 px toward the body and back, the bow following (`bow` .2 → .4); the line is a `createSpan` whose near end follows the hands (`span.end(1, x, y)` each tick, `life.md` §2) | ≥ 18 px |
| sweep, scrub, hammer, sort | the work loop of §0.1 | ≥ 20 px |
| far figures (6–14 px, on a background plane) | `drawTiny` with two poses toggled every 20–40 ticks and a 1–2 px carried block; a pair that swaps places | 6 px |

Two figures never share a cycle count (2 and 3 per loop), and none is frozen in its rest pose for more than a
second. In a game the action may wait on the hero: the guard raises a hand as the hero comes within 60 px (start
the key loop's clock then). Give each a `boxes()` row with its `state`, so the checks judge it while it acts (§0.6).

### 6.5 Small looping life

| life | size | motion (whole cycles per loop) |
|---|---|---|
| perched bird, rodent, lizard | 4–10 px | `loopBump` head bobs / pecks (width 0.05–0.1), a tail flick, `loopBlink` |
| flying birds, bats | 3–7 px | `wingToBatch` with `flapAt` (§16), or a `wingPhase` two-pose toggle every 3 ticks, on a `loopFlight` path |
| a bird or bat as a subject | 24–64 px | the wing rig in a figure: `wingPose` + `wingToFigure`, `loopFlight` from perch to perch (§16) |
| insects, motes with a will | 1–3 px | `r.fx` pixels on `loopWind` paths around a point, 3–12 per swarm |
| fish, shapes under water | 4–12 px | slow `loopPath` pingpong, body wave = `wave` with a phase lag per segment |
| a resting creature | any | `createQuadruped` `'lie'` / `'curl'`: breath, an ear twitch, blinks (§0.2) |

Fake a spring along a chain with a phase lag per segment (0.1–0.25 cycle from root to tip) and a small second harmonic
for overshoot.

## 7. Game actors: structure, pose bank, springs

The `js` blocks of §7–§10 are ONE module, `chars.js`, in document order (a function opened in one block closes in a
later one): a 26 px walker built on the sculpt grid by hand (what
`createFigure` does for you), a 16 px four-legged creature that turns through a front view, a vine, a swarm, a banner.
These are SIMULATED (springs, chains, gait): right for games and films replayed from 0. In a
SEAMLESS loop (t = T equals t = 0) no simulated state: the closed-form tools of §3 and §6, and for the scene round
the figure `createLife({ loop: T })` with `createWind({ loop: T })` (`life.md` §4).

`createFigure` works the same in a game: per tick, write pose-bank values (§7.1) and a distance-driven stride phase
(`stridePhase`, §8) into the shapes instead of `loopPath`, then `finish()`; `draw()` replays it.

- **Gameplay and look are separate.** The controller publishes an anim record (position, velocity, grounded, facing,
  state, one-shot event ids); the rig reads it and the ground, never writes back. Cosmetic sims never push a body.
- **One fixed tick, one order:** controller → pose targets → springs → cycles and feet → secondary motion → sculpt or
  frame. `draw()` only replays what the tick built: no simulation in draw.
- **Spawn complete:** `time(0)` draws everything: feet planted, chains reset at their anchor, one sculpt, the light
  follower at full strength, cloth pre-rolled.
- **No allocation per tick**; batch styles are sticky per field: build every style with all six fields (`st` below).

```js
// @ts-check
import {
  Z, STEP, makeStyle, rampFrom, hexToLinear, hash01,
  createPoseBank, createSculptGrid, createAffine, poseAffine, affineApply, affineInverse, createTurn, turnFacing,
  drawDisplayList, rampToward, createLightFollower, createFlicker, flickerAt,
  stridePhase, noSlideCycle, footCycle, createFootSample,
  createChain, chainReset, chainSetRestCurl, chainVerletStep, chainImpulse,
  createGait, gaitSetHome, gaitPlace, gaitUpdate, gaitSupport, createTwoBone, solveTwoBone,
  createBodyFrame, setBodyFrame, bodyToWorld, yawFromFacing, createStrandBank, strandStep, strandKick, strandTip,
  createSpring, springStep, springKick, createTentacle, tentacleStep, tentacleWave, taper,
  createFlock, flockStep, wingPhase, makeCloth, createWindField,
} from './engine/pixelcore.js';
// PLACEHOLDER ramps, dark → light (§0)
export const INK = rampFrom([0x0e1016, 0x262a34, 0x464c5a, 0x767c8c, 0xb0b6c4], 6);
export const COAT = rampFrom([0x2a2026, 0x5c4646, 0x92745e, 0xc4a482, 0xe8d6b8], 6);
export const GLOW = rampFrom([0xa05a28, 0xe8a060, 0xfff0d8], 4);
// Batch styles are sticky PER FIELD: every style sets all six fields, or a glowing part makes the next one glow.
// occ 0: figures do not block lamps for their neighbours (§4); pass { occ: 255 } for a body whose shadow should fall.
const st = (/** @type {number} */ z, o = {}) => makeStyle({ z, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat', ...o });
const S_FIG = st(Z.HERO);
const S_ACCENT = st(Z.HERO - 0.004, { occ: 0, emis: 40 });  // low emissive under the accent: feeds a 1 px bloom ring only
```

### 7.1 Pose bank and springs

A pose is a vector of 5–40 sprung scalars that describe the silhouette (body drop, squash, lean, limb angles, cloth
width, eye offset, prop presence). Each tick: write targets for the state (`to`), add event overlays on top (`add`),
override f/z for this tick only (`tune`), set 1–2 tick poses without a spring (`set`), push with impulses (`kick`),
then `step(dt)` moves all of them in one closed-form call (stable at any dt, step size independent).

Frequencies f (Hz) / damping z that work at 60 Hz on 12–40 px figures: squash 7 / 0.35 (one overshoot) · body drop
13 / 0.75 · body x 12 / 0.8 · lean 5–9 / 0.9 · rotation 7 / 0.55 · look 4–9 / 0.8–0.9 · feet 14 / 0.9 · cloth width and
hem lift 4.5–5.5 / 0.45–0.5 · hem velocity lag 3.6–5 / 0.42 (trailing edge slowest) · dangling tip 3 / 0.3 (2–3 rings) ·
heavy settle 2.5 / 0.7 · breath 1.2 / 1 · strike phases 30–44 / 1 (snap) · follow-through 14–16 / 0.7.

- Presets: `SPRING.squash / lean / look / tip / cloth / pose / snap / whip / drift / aim / heavy` with `springTo`.
- Prop presence is a rate-limited ramp, not a spring: `rampToward(cur, 1, 1/6)` shows ≤ 5 px of a prop per tick.
- Lag → frequency: a part that trails its driver by `lag` s has f ≈ 1 / (2π·lag); count overshoots for z
  (one → 0.35, two to three → 0.3, none → ≥ 0.9).
- Single springs: `createSpring`, `springStep(s, target, f, z, dt)`, `springKick`; never overshoot: `expFollow`.

```js
// ---- FIGURE: pose bank ----
const H = 26;  // figure height px: every motion number is a fraction of H
const POSE = [
  { name: 'bob', f: 13, z: 0.75 },  // body drop px (+ = down)
  { name: 'sy', f: 7, z: 0.35, init: 1 },  // squash / stretch: one visible overshoot
  { name: 'lean', f: 9, z: 0.9 },  // shear, top forward
  { name: 'arm', f: 11, z: 0.6 },  // arm swing, radians
  { name: 'bag', f: 3, z: 0.3 },  // bag hanging from the hand: a loose tip, 2–3 rings
];
/** @param {number} x0 @param {number} floorY @param {number} xMin @param {number} xMax */
export function createWalker(x0, floorY, xMin, xMax) {
  const P = createPoseBank(POSE), I = P.index, B = P.x;
  const G = createSculptGrid(40, 44, { oy: 40 });  // root cell (ox, oy) sits on the floor line
  const M = createAffine(), Mi = createAffine(), turn = createTurn(1), foot = createFootSample();
  const FR = { px: 0, py: 0, sy: 1, shear: 0, turn: 1, rot: 0 };  // hoisted pose frame (no per-tick objects)
  const HALF = 3, STANCE = 0.6, CYCLE = noSlideCycle(HALF, STANCE);  // 10 px of travel = two steps
  const XS = new Float64Array(4), YS = new Float64Array(4), Q = new Float64Array(2), A = new Float64Array(2);
  const TORSO = [-4.6, 7, 4.6, 7, 3, 17.5, -3.2, 17.5];  // rest space: u forward, v UP, (0,0) = feet
  const fx = new Float64Array(2), fy = new Float64Array(2), off = new Float64Array(2), down = new Uint8Array(2);
  const light = createLightFollower(), flick = createFlicker(3);
  const s = { x: x0, vx: 0, dir: 1, phase: 0, wait: 0.6, tick: 0, rx: 0, bagX: 0, bagY: 0, glowX: 0, glowY: 0, eyeX: 0, eyeY: 0, blinkAt: 90 };
  /** form tones in REST space (they stick to the body through squash and turns); the scene light is the engine's */
  const tone = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ p, /** @type {boolean} */ rim) => {
    affineApply(Mi, x + 0.5, y + 0.5, Q);
    if (p === 2) return 2;  // legs: dark cloth
    if (rim) return 5;  // the cell under a top edge
    if (p === 4) return 4;  // head one step lighter than the coat: it must read on its own
    if (Q[1] < 9.5) return 2;  // hem band
    if (Q[0] > 1.2 && Q[1] > 12) return 4;  // front panel, one step lighter
    return 3;
  };
  const CLS = { limbMax: 1, outline: 1, rim: 5, mid: 3, tone };
  const FULL = [2, 3, 4, 5], REDUCED = [3, 5];
  const KEYS = [0, INK[0], COAT[1], COAT[2], COAT[3], COAT[4]];  // tone key → colour: outline, dark, mid, light, rim
```

## 8. Hand-built sculpt grid

`createFigure` (§3–§4) wraps everything below; go down to the grid when you need your own tone function, limbs that
count as empty for the outline, or a rect budget with a reduced mode.

`poseAffine` maps **rest space** (u forward, v UP, origin at the feet) to grid cells: pivot, squash `sy`, `shear`,
`rot`, signed `turn` width. Parts go in as ids: `capsule` (tapered), `polyFill` (any simple polygon), `line` (with
`onlyEmpty` a limb shows only outside the body). `classify`: ONE 1 px outline for the union (ids ≤ `limbMax` count as
empty, so cloth keeps its edge under an arm), a rim tone under top edges, interior tones from your function.
`emitBudget`: rects, silhouette first then tones dark → light; fewer tones over budget, back 8 rects under it.

- **Tone in rest space**: invert the affine (`affineInverse`) and pick bands in (u, v), so folds and hems stay on the
  body through squash and turns: material and form tones within 1–2 ramp steps (the scene light is the engine's).
- **Turn** with `turnFacing(state, want)`: the width closes by 0.22 per tick to 0.34, flips, reopens (7 ticks). Let
  parts read their own amount: body to 72 %, head to 80 %, the eye slides across the head; scaling the whole figure by
  the turn makes a 3 px pillar. Pass `snap = true` for urgent actions (strike, dash, hurt).
- **Feet by distance**: `noSlideCycle(halfStride, stance)` px of travel per cycle, `stridePhase` advances with the px
  moved, `footCycle` gives the canonical foot. A planted foot is pinned to the world pixel it touched down on and is on
  the ground row only while planted. A lifting foot swings from where it really was (a turn moves the canonical path,
  not the planted foot). Stopping mid-swing: keep the phase running at ≥ 6 px/s until both feet are down.

```js
  /** one fixed tick: controller stand-in → targets → springs → feet → sculpt @param {number} dt */
  function step(dt) {
    s.tick++;
    // 1 a stand-in for gameplay: walk, stop at an end, wait, turn back
    if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) s.dir = -s.dir; }
    const want = s.wait > 0 ? 0 : s.dir * 0.9 * H;  // 0.9 H/s
    s.vx += (want - s.vx) * (1 - Math.exp(-10 * dt));
    s.x += s.vx * dt;
    if (s.wait <= 0 && ((s.x > xMax && s.dir > 0) || (s.x < xMin && s.dir < 0))) { s.wait = 1.4; P.kick(I.sy, -1.6); }
    const f = turnFacing(turn, s.dir), speed = Math.abs(s.vx), walking = speed > 4;
    // 2 targets (state pose) + springs
    const t = s.tick / 60;
    P.to(I.bob, walking ? 0 : 0.5 - 0.5 * Math.cos(t * 2.618));  // idle: 1 px breath every 2.4 s
    P.to(I.lean, s.vx / H * 0.12);
    P.to(I.arm, walking ? 0.5 * Math.sin(s.phase * 6.283) : 0.25 + 0.2 * Math.sin(t * 2.7));  // idle: the arm drifts
    P.to(I.bag, walking ? -s.vx * 0.012 : 0.3 * Math.sin(t * 3.3 + 1)); // swings back on starts; idle sway
    P.step(dt);
    // 3 feet: distance-driven cycle; a planted foot is pinned to the world pixel it touched down on
    let adv = speed * dt;
    if (!walking && (s.phase % 0.5) >= STANCE - 0.5) adv = Math.max(adv, 6 * dt);  // finish a swing before standing
    s.phase = stridePhase(s.phase, adv, CYCLE);
    for (let k = 0; k < 2; k++) {
      footCycle(foot, s.phase + k * 0.5, STANCE, HALF, 2);
      const cx = s.x + f * foot.x;
      if (foot.planted) { if (!down[k]) { down[k] = 1; fx[k] = Math.floor(cx) + 0.5; } fy[k] = 0; }
      else {  // swing from where the foot really was (a turn moves the
        if (down[k]) { down[k] = 0; off[k] = fx[k] - cx; }  // canonical path, never the planted foot)
        fx[k] = cx + off[k] * (1 - foot.swing); fy[k] = foot.y;
      }
    }
    sculpt(f);
    // 4 the accent's light follows the accent, rate-limited (not the sprite)
    light.update(0.9, s.glowX + 1, s.glowY + 1);
  }
```

```js
  /** @param {number} f visual facing ±1 */
  function sculpt(f) {
    const R = (s.rx = Math.round(s.x)), w = Math.abs(turn.faceS);
    FR.px = G.ox + (s.x - R); FR.py = G.oy + B[I.bob]; FR.sy = B[I.sy]; FR.shear = B[I.lean];
    FR.turn = f * (0.72 + 0.28 * (w - 0.34) / 0.66);  // narrows to 72 % in a turn (a 2nd affine lets the head stop at 80 %)
    poseAffine(M, FR); affineInverse(M, Mi);
    G.clear();
    for (let k = 0; k < 2; k++) {  // legs: hip (posed) → foot (world)
      affineApply(M, k ? 1.4 : -1.4, 7.5, A);
      const gx = G.ox + fx[k] - R, gy = G.oy - 1 + fy[k];
      G.capsule(A[0], A[1], gx, gy, 1, 0.9, 2);
      G.capsule(gx, gy, gx + f * 1.5, gy, 0.8, 0.8, 2);  // foot points forward
    }
    for (let i = 0; i < 4; i++) { affineApply(M, TORSO[i * 2], TORSO[i * 2 + 1], A); XS[i] = A[0]; YS[i] = A[1]; }
    G.polyFill(XS, YS, 4, 3);
    affineApply(M, 0.6, 22.2, A); G.capsule(A[0], A[1], A[0], A[1], 3.8, 3.8, 4);  // head
    affineApply(M, 1.8, 22.4, A); s.eyeX = R + Math.floor(A[0]) - G.ox; s.eyeY = floorY + Math.floor(A[1]) - G.oy;
    affineApply(M, 0, 16.5, A);  // arm: a 1 px limb, shows only outside the body
    const a = B[I.arm], hx = A[0] + f * 6 * Math.sin(a), hy = A[1] + 6 * Math.cos(a);
    G.line(A[0], A[1], hx, hy, 1);
    s.bagX = R + hx - G.ox + 3 * Math.sin(B[I.bag]); s.bagY = floorY + hy - G.oy + 3 * Math.cos(B[I.bag]);
    affineApply(M, 1.8, 14, A); s.glowX = R + Math.floor(A[0]) - G.ox - 1; s.glowY = floorY + Math.floor(A[1]) - G.oy;  // chest accent
    G.classify(CLS);
    G.emitBudget(1, FULL, REDUCED, 60);
    if (s.tick >= s.blinkAt + 6) s.blinkAt = s.tick + 180 + Math.floor(hash01(s.tick) * 180);  // blink every 3–6 s
  }
```

```js
  const FX_ACCENT = { blend: /** @type {const} */ ('alpha'), lit: false, gain: 1.2, z: Z.HERO - 0.006 };
  const LIGHT = { x: 0, y: 0, color: hexToLinear(GLOW[2]), intensity: 0, radius: 48, kind: 'spark' };
  /** @param {any} r renderer */
  function draw(r) {
    const b = r.batch;
    b.style(S_FIG);
    drawDisplayList(b, G.list, s.rx, floorY, KEYS);  // ONE rounded root, integer offsets
    if (s.tick < s.blinkAt) b.rect(s.eyeX, s.eyeY, 1, 2, INK[5]);  // eye: 1×2, gone for 6 ticks on a blink
    b.rect(Math.round(s.bagX) - 1, Math.round(s.bagY), 3, 3, INK[2]);  // the bag: 3×3, swings on its spring
    b.style(S_ACCENT); b.rect(s.glowX, s.glowY, 2, 2, GLOW[1]);
    FX_ACCENT.gain = 1.2 * flickerAt(flick, s.tick / 60, 9, 0.85, 1);  // the SPRITE flickers …
    r.fx.style(FX_ACCENT); r.fx.rect(s.glowX, s.glowY, 2, 2, GLOW[2], 1);
    LIGHT.x = light.x; LIGHT.y = light.y; LIGHT.intensity = light.g;  // … the light it casts does not
    r.addLight(LIGHT);
  }
  // spawn: feet planted beside the root, one sculpt, the light at full strength: time(0) must already draw it all
  for (let k = 0; k < 2; k++) { down[k] = 1; fx[k] = Math.floor(x0 + (k ? 1.5 : -1.5)) + 0.5; }
  sculpt(1); light.update(0.9, s.glowX + 1, s.glowY + 1);
  return { s, G, step, draw };
}
```

## 9. Creatures in a body frame

Body-local: x forward, y UP, z toward the camera. `bodyToWorld(F, x, y, z, out)` after `setBodyFrame(F, x, y, yaw,
pitch)` gives screen px and `out[2]` = depth toward the camera. `yawFromFacing(smoothedFacing)`: −1 → π, +1 → 0, 0 → a
real front view (both leg rows) instead of a mirror flip. `facesCamera(F, nx, nz)` culls far-side eyes and flecks.

- **Draw order:** far legs (one ramp step darker, z + 0.006) → body (outline + `shade: 'round'` so the engine's light
  wraps it) → head and details → near legs (z − 0.006).
- **Legs:** `createGait(n, opts)` plants feet in world space; a foot steps when it drifts > `stepDist` from its home
  and no foot of another phase group is in the air (`panic` × stepDist forces it), landing `v·lookahead + overshoot`
  ahead. `g.stepped` is a bitmask of feet that touched down this tick: footstep sounds, dust, and kicks to every loose
  part. Joints by `solveTwoBone(out, hip, foot, l1, l2, bend)`: bend = facing puts the knee forward; front and hind
  legs usually bend opposite ways. Reach is clamped to 0.999 so a limb never locks straight and pops.
- **Body rides the feet:** spring its height toward the planted feet, pitch from the `gaitSupport` slope. Tables:
  `GAITS.biped / hop / walk / trot / gallop / bound / tripod / ripple / tetrapod`.
  Gait options for a 16–24 px creature: stepDist 3.5–6 px, stepTime 0.1–0.12 s, lift 2–3 px, lookahead 0.08 s.

```js
// ---- CREATURE: batch primitives in a yawed body frame ----
const S_FAR = st(Z.ACTOR + 0.006), S_NEAR = st(Z.ACTOR - 0.006);
const S_BODY = st(Z.ACTOR, { outline: INK[0], shade: 'round' });
const S_EYE = st(Z.ACTOR - 0.01);
/** @param {number} x0 @param {number} floorY @param {number} xMin @param {number} xMax */
export function createCreature(x0, floorY, xMin, xMax) {
  const HC = 16;  // creature height px
  const HOME = [7, 7, -7, -7], SIDE = [1, -1, 1, -1];  // front / hind × near (+z) / far (−z)
  const g = createGait(4, { stepDist: 3.5, stepTime: 0.11, lift: 2 });  // 4 legs → trot table
  const F = createBodyFrame(), O = new Float64Array(3), J = createTwoBone(), SUP = new Float32Array(3);
  const tail = createChain(5, 2.2, { gravity: 200, drag: 6, pose: 18, poseTip: 0.3, maxStretch: 1.05 });
  const TW = taper(new Float32Array(5), 3, 1);
  const ear = createSpring(0), hy = createSpring(floorY - 9);
  const mane = createStrandBank([2.5, 3.5, 3, 4, 3.5]);
  const s = { x: x0, vx: 0, dir: -1, wait: 0, faceS: -1, tick: 0 };
  /** gait homes follow the yaw (world x offsets, so gaitUpdate gets facing +1) */
  function homes() {
    const yaw = yawFromFacing(s.faceS), c = Math.cos(yaw), sn = Math.sin(yaw);
    for (let i = 0; i < 4; i++) gaitSetHome(g, i, c * HOME[i] - sn * SIDE[i] * 3, 0);
    return yaw;
  }
  /** @param {number} dt */
  function step(dt) {
    s.tick++;
    if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) s.dir = -s.dir; }
    const want = s.wait > 0 ? 0 : s.dir * 1.6 * HC;  // 1.6 H/s
    s.vx += (want - s.vx) * (1 - Math.exp(-6 * dt));
    s.x += s.vx * dt;
    if (s.wait <= 0 && ((s.x > xMax && s.dir > 0) || (s.x < xMin && s.dir < 0))) {
      s.wait = 1.1; chainImpulse(tail, s.dir * 60, -20, dt);  // a stop throws the tail forward
    }
    s.faceS = rampToward(s.faceS, s.dir, 1 / 8);  // 16 ticks through a real front view
    const yaw = homes(), c = Math.cos(yaw);
    gaitUpdate(g, dt, s.x, floorY, s.vx, 0, 1);
    springStep(hy, floorY - 9 - 0.4 * (4 - g.planted), 8, 0.7, dt);  // body rides on the planted feet
    gaitSupport(g, SUP);  // planted feet: mean + slope → pitch
    setBodyFrame(F, s.x, hy.x, yaw, Math.atan(SUP[2]));
    if (g.stepped) { springKick(ear, 7); strandKick(mane, 5, s.tick); }  // every footfall shakes the loose parts
    springStep(ear, 0, 5, 0.3, dt);
    strandStep(mane, dt, s.vx, 0);
    bodyToWorld(F, -9, 1, 0, O);
    chainSetRestCurl(tail, Math.atan2(-0.7, -c), 0.22 * (c >= 0 ? 1 : -1));
    tail.ax = O[0]; tail.ay = O[1]; tail.dt = dt;
    chainVerletStep(tail);
  }
```

```js
  /** @param {any} r */
  function draw(r) {
    const b = r.batch, fc = F.cos >= 0 ? 1 : -1;  // which way the side view faces
    for (let pass = 0; pass < 2; pass++) {  // far legs (−z) first, one step darker
      for (let i = 0; i < 4; i++) {
        bodyToWorld(F, HOME[i], -1, SIDE[i] * 3, O);
        if ((O[2] < 0) !== (pass === 0)) continue;
        solveTwoBone(J, O[0], O[1], g.x[i], g.y[i] - 1, 4.6, 4.6, i < 2 ? fc : -fc);
        b.style(pass ? S_NEAR : S_FAR);
        b.line(O[0], O[1], J.jx, J.jy, 2, pass ? INK[3] : INK[2]);
        b.line(J.jx, J.jy, J.ex, J.ey, 2, pass ? INK[3] : INK[2]);
      }
      if (pass === 0) {  // body between the two leg rows
        b.style(S_BODY);
        b.polyline(tail.x, tail.y, tail.n, TW, INK[4]);
        const x0 = bodyToWorld(F, -7, 0, 0, O)[0], y0 = O[1];
        bodyToWorld(F, 7, 1, 0, O); b.capsule(x0, y0, O[0], O[1], 4.6, 4.2, INK[4]);
        bodyToWorld(F, 11, 4, 0, O); b.circle(O[0], O[1], 3.2, INK[4]);
        const hx = O[0], hyy = O[1];
        b.style(S_NEAR);
        for (let e = -1; e <= 1; e += 2) {  // ears: lines kicked by footfalls
          const a = -1.57 + e * 0.35 + ear.x * 0.08;
          b.line(hx + e, hyy - 2, hx + e + 4 * Math.cos(a), hyy - 2 + 4 * Math.sin(a), 1, INK[3]);
        }
        for (let i = 0; i < mane.n; i++) {  // strands hang from the neck
          bodyToWorld(F, 4 + i * 1.3, 4 - i * 0.2, 0, O);
          strandTip(mane, i, O[0], O[1], SUP);
          b.line(O[0], O[1], SUP[0], SUP[1], 1, INK[2]);
        }
        b.style(S_EYE);
        for (let e = -1; e <= 1; e += 2) {  // an eye shows only on the side facing us
          if (F.sin * 0.7 + F.cos * 0.7 * e <= 0) continue;
          bodyToWorld(F, 12.5, 4.5, e * 1.3, O); b.rect(Math.floor(O[0]), Math.floor(O[1]), 1, 1, INK[5]);
        }
      }
    }
  }
  // spawn: plant the feet, place the frame, lay the tail out at its anchor (a chain left at (0, 0) whips in from there)
  setBodyFrame(F, x0, hy.x, homes());
  gaitPlace(g, x0, floorY, 1);
  bodyToWorld(F, -9, 1, 0, O); chainReset(tail, O[0], O[1], -s.dir, -1);
  return { s, g, step, draw };
}
```

## 10. Secondary motion, swarms, cloth

| part | tool | settings that work |
|---|---|---|
| tail, tip, antenna that keeps a curl | `createChain` + `chainSetRestCurl` + `chainVerletStep` | 4–5 points, gravity 120–200, drag 6–24, `pose` 6–18 (antenna 38–46), `poseTip` 0.3, `maxStretch` 1.05 |
| hair, fringe, tassels, hanging threads | `createStrandBank(lengths)` + `strandStep(B, dt, vx, vy)` | per-strand f = 4.5 − 0.62·len Hz (min 0.8), z 0.12; `strandKick` on footfalls |
| worm, eel, segmented body | `chainFollow(c, x, y, maxBend)` | no inertia: traces the path |
| vine, tentacle, long neck | `createTentacle` + `tentacleStep` + `tentacleWave` + `taper` | control springs 1.2–1.6 Hz z 0.7–0.75; wave amp 1.5–4 px |
| reaching arm, curling limb | `createFabrik` + `fabrikSolve(c, bx, by, tx, ty, iters, tol, bias, gravity)` | starts from the current shape: coherent curls; `bias` stops flips |
| flag, banner, sail, sheet, sash tail in wind | `createWaveCloth` / `waveStrip` + `ribbonDraw` (§20) | closed form: loops, one quad per cell |
| rope, cable, cape, net that reacts to hits | `makeRope`, `makeCloth` (+ `createWindField`) | cloth spacing 3 px, `pinCorners` for a sag that makes folds |
| swarm | `createFlock` + `flockStep` | ≤ 40 boids, orbit 12–20 px, separation 7 px, maxSpeed 40–60 px/s |
| wings | §16 | below 4 px `wingPhase(tick, 3, offset)`: two poses toggled at 10 Hz |

- `chainImpulse` on stops, hits, landings (2 ticks AFTER touchdown: follow-through); `chainShift` on teleports (no
  whip). Wind is a velocity the points approach (`wind` 1/s); a local gust is `windField.puff(x, y, r, vx, vy)`.
- A tentacle strike is a lever, not a spring: set the straightened control points rotated about the root, call
  `tentacleStep(T, 0, …)`; ease rear-ups (smoothstep over 18–30 ticks).
- With an `outline` style a polyline is drawn twice (outline, then the fill 1 px thinner each side): keep widths
  ≥ 3.4 px or the thin end is all outline.

```js
// ---- HANGING VINE (sprung Bézier tentacle), SWARM (flock + 2-pose wings), BANNER (verlet cloth) ----
const S_VINE = st(Z.ACTOR + 0.01, { outline: INK[0] });
const FX_BUG = { blend: /** @type {const} */ ('alpha'), lit: true, gain: 1, z: Z.ACTOR };
const S_CLOTH = st(Z.PROP);
/** @param {number} rootX @param {number} rootY @param {number} seed */
export function createHangers(rootX, rootY, seed) {
  const vine = createTentacle(16, { f: 1.2, z: 0.7 }), GOAL = new Float32Array(6), VW = taper(new Float32Array(16), 6, 3.4);
  const swarm = createFlock(7, rootX - 40, rootY + 50, 12, seed);
  const FP = { tx: rootX - 40, ty: rootY + 50, orbit: 14, maxSpeed: 38, noise: 60, t: 0 };
  const cloth = makeCloth(7, 9, { x: 40, y: rootY + 6, spacing: 3, gravity: 220, pinCorners: true });
  const wind = createWindField({ x: 6, gust: 14, seed });
  const ENV = { wind: wind.sample };
  let t = 0, tick = 0;
  /** @param {number} dt */
  function step(dt) {
    t += dt; tick++;
    GOAL[0] = rootX + 3 * Math.sin(t * 0.7); GOAL[1] = rootY + 22;  // three goals, each sprung: the vine lags and sways
    GOAL[2] = rootX + 8 * Math.sin(t * 0.5 + 1); GOAL[3] = rootY + 44;
    GOAL[4] = rootX + 12 * Math.sin(t * 0.4 + 2); GOAL[5] = rootY + 62;
    tentacleStep(vine, dt, rootX, rootY, GOAL);  // dt 0 = place the control points, no spring
    tentacleWave(vine, t, 1.5);
    if (dt > 0) { FP.t = t; flockStep(swarm, dt, FP); wind.update(dt); cloth.step(dt, ENV); }
  }
  step(0);  // spawn: the vine exists at t = 0 …
  for (let i = 0; i < 60; i++) { wind.update(STEP); cloth.step(STEP, ENV); }  // … and the cloth has hung for 1 s
  /** @param {any} r */
  function draw(r) {
    const b = r.batch;
    b.style(S_VINE); b.polyline(vine.x, vine.y, vine.n, VW, INK[3]);
    r.fx.style(FX_BUG);  // fx: tiny flyers cast no sun streaks on the wall
    for (let i = 0; i < swarm.n; i++) {
      const x = Math.round(swarm.x[i]), y = Math.round(swarm.y[i]), wy = wingPhase(tick, 3, i * 2) ? y - 1 : y;
      r.fx.pixel(x, y, INK[5]); r.fx.pixel(x - 1, wy, INK[4]); r.fx.pixel(x + 1, wy, INK[4]);
    }
    const S = cloth.sim, C = cloth.cols;
    b.style(S_CLOTH); b.rect(38, rootY + 4, 22, 2, INK[1]);  // the bar it hangs from
    for (let rr = 0; rr + 1 < cloth.rows; rr++) for (let c = 0; c + 1 < C; c++) {
      const a = cloth.index(c, rr), d = a + C;
      const w = S.x[a + 1] - S.x[a];  // squeezed cells are folds: one step darker
      b.quad(S.x[a], S.y[a], S.x[a + 1], S.y[a + 1], S.x[d + 1], S.y[d + 1], S.x[d], S.y[d], w < 2.6 ? COAT[2] : COAT[3]);
    }
  }
  return { step, draw };
}
```

```js
// ---- SCENE HOOKS: simulate in update, replay from a fresh cast in time(t), draw in render ----
/** @param {() => { step: (dt: number) => void, draw: (r: any) => void }} make */
export function castScene(make) {
  let cast = make();
  return {
    update(/** @type {number} */ dt) { cast.step(dt); },
    time(/** @type {number} */ t) { cast = make(); for (let i = 0, n = Math.round(t / STEP); i < n; i++) cast.step(STEP); },
    render(/** @type {any} */ r) { cast.draw(r); },
  };
}
```

Wiring: the scene factory in `main.js` returns `{ camera, enter() { /* bake, env, layers as in the starter */ },
...castScene(() => ({ step(dt) { … }, draw(r) { … } })) }` over the three factories; add `INK`, `COAT`, `GLOW` to
`buildPalette({ ramps })`.

## 11. Emissive accents

- **One emissive accent per creature, and it is a real light** (`r.addLight`, radius 2–3× the accent's reach).
  Everything else is dark albedo lit by the engine.
- **The light is not the sprite.** `createLightFollower` (rise 0.03 / fall 0.02 per tick, position eased 0.3) gets the
  OPEN accent's position and intended strength, never the blink, squint or back view. Without it the room dims on
  every blink and hit. Flicker the sprite (`flickerAt(table, t, 9, 0.85, 1)` on its fx gain); the
  cast light swells ±2 % at most.
- **Accent pixels unlit and opaque** through `r.fx` (`blend 'alpha', lit: false, gain 1.18–1.2`, z just in front of
  the body) so room light never tints them. Under them a batch rect with LOW `emis` (7–40) feeds a 1 px bloom ring;
  high `emis` puts a 5 px glow disc over the face. `emisGI` holds the GI feed constant while `emis` pulses.
- Kinds: `'spark'` carried light (weak only on the HERO band: draw its carrier at `Z.HERO`, or the light floods it;
  i 1.1, r 48 for a hand-held light at 640×360), `'point'` pools on walls (≤ ~8 per view), `'glow'` a glowing patch
  in a lit scene.
- Telegraphs pulse hue and an additive halo with emissive × luminance held constant; the real light follows a slow
  heat value (up 8 ticks, hold, down 10). Otherwise the floor strobes.
- In the dark keep the figure a dark silhouette, add a warm additive rim through `r.fx` over its rim rects only, and
  step cloth 1–3 ramp steps darker so it never sits at the wall's value. Do not brighten the room.

## 12. Timing of common actions

| action | timing (ticks at 60 Hz) |
|---|---|
| facing turn | 7 ticks through a narrowed view (rate 0.22, min 0.34); a creature yaw 12–16 ticks; urgent actions snap |
| blink | 6 ticks (100 ms) every 180–360 ticks (3–6 s), from `hash01(tick + seed)` |
| idle | breath 2.4 s, gust on a chain every 3–4 s, look-round after a few seconds; never still > 20 ticks. Give idle motions unrelated periods: when their slow peaks coincide nothing moves |
| jump anticipation | physics leaves at once; tick 1 draws the crouch ON the launch floor, tick 2 neutral, then sprung stretch |
| landing | squash 2 + 3 ticks; tail / cape whip 2 ticks after touchdown |
| strike | 2 wind-up, 4 active, ~10 recovery; slash trail visible ~6 ticks |
| hit | interior flash 2 + 2 draws (outline, eye stay); hit-stop 6 heavy / 12 phase / 20 kill (the game freezes, not the rig) |
| invulnerability | a ghost palette over the same outline and eye, visible 60/60 ticks (never blink the figure out) |
| afterimages | capture every 3–4 ticks, life 14, 3 slots, drawn just behind the figure |
| telegraph | ≥ 0.3 s (18 ticks), lock the aim before the end (`createTelegraph`, `telegraphTick` → TG_LOCK / TG_DONE) |
| contact moment | the action returns ticks-to-contact and fires an event ON that tick; the world reacts then, light ramps 6–10 ticks with ~10 % overshoot |

## 13. Per-tick no-pop rules

| band | limit |
|---|---|
| body box width change | ≤ 4 px per tick |
| body box height change | ≤ 3 px per tick |
| eye travel | ≤ 4 px per tick |
| prop appearing | ≤ 5 px per tick |
| planted foot | 0 px slide, counted on drawn pixels |
| ground row | a foot touches it only on planted ticks |
| idle stillness | ≤ 20 ticks without a changed pixel |
| visibility | the figure is drawn on 60/60 ticks; two legs visible on ≥ 80 % of run ticks |

Measure, do not eyeball: the rig is Node-safe, so the band check below needs no browser. For drawn frames: `record.mjs --frames <dir>`, `refkit.mjs crop … --scale 4`,
`refkit.mjs sheet` of the crops, and `record.mjs --motion` for flicker.

```js
// bands.mjs — per-tick no-pop bands of a rig, measured on its display list (what is drawn), in Node, no browser
import { createWalker } from './chars.js';
const fig = createWalker(110, 150, 70, 170), L = fig.G.list, s = fig.s;
let prev = null, dw = 0, dh = 0, eye = 0, still = 0, longest = 0, ex = 0, ey = 0;
for (let t = 0; t < 60 * 20; t++) {  // 20 s: walks, stops, idles, turns
  fig.step(1 / 60);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, key = `${s.rx},${s.eyeX},${s.eyeY},${Math.round(s.bagX)},${Math.round(s.bagY)}`;
  for (let i = 0; i < L.n; i++) key += `|${L.rx[i]},${L.ry[i]},${L.rw[i]},${L.rh[i]},${L.key[i]}`;
  for (let i = 0; i < L.nSil; i++) {
    x0 = Math.min(x0, L.rx[i]); y0 = Math.min(y0, L.ry[i]); x1 = Math.max(x1, L.rx[i] + L.rw[i]); y1 = Math.max(y1, L.ry[i] + L.rh[i]);
  }
  const b = { w: x1 - x0, h: y1 - y0, key };
  if (prev) {
    dw = Math.max(dw, Math.abs(b.w - prev.w)); dh = Math.max(dh, Math.abs(b.h - prev.h));
    eye = Math.max(eye, Math.abs(s.eyeX - ex) + Math.abs(s.eyeY - ey));
    still = b.key === prev.key ? still + 1 : 0; longest = Math.max(longest, still);
  }
  prev = b; ex = s.eyeX; ey = s.eyeY;
}
console.log(`width step ≤ ${dw} px (band 4) · height step ≤ ${dh} px (band 3) · eye ≤ ${eye} px/tick (band 4) · longest still ${longest} ticks (band 20)`);
process.exitCode = dw > 4 || dh > 3 || eye > 4 || longest > 20 ? 1 : 0;
```

## 14. Reference video to numbers

Period, extremes, timing and the order of parts are read off a clip as for any shape: `references/motion.md` §6
(`motionFromSamples`, `refkit.mjs frames`); getting or generating a clip: `references/references.md` (Motion
references from video). For a body, read three more things: which limb is planted in each frame (the stance share),
how far the root rises and falls (§5), and what trails (§10). In a game, gameplay numbers
override a clip's timing.

## 15. Gotchas

- `createChain` lays the chain out at (0, 0): `chainReset` at the anchor on spawn, or the tail whips across the room.
- `strandStep` divides by dt: never call it with dt 0.
- A sculpted torso narrower than ~6 px at a 26 px figure reads as a stick: check widths in the debug dump of `G.tone`.
- `fig.z(x)` stays set until the next `z` call: a mass drawn after a far leg at `z(-6)` slides off centre in every
  view but the profile. Call `fig.z(0)` before each centred mass.
- `fx` styles are reset each frame; batch styles at `begin()` too; hoisted objects must be re-applied every draw.
- A part of yours that is gone from the front and back views lacks `fig.solid(k)` (§19).

## 16. Flying creatures: wings and flight paths

`anim/flight.js` gives a side-view wing rig and flight paths that loop. A wing seen from the side is not a triangle
toggled between two poses: it is an arm, a patch of secondaries, and a fan of primaries that lag the stroke.

| what the rig does | why it reads |
|---|---|
| a bone at elevation e points along (sweep + lean · cos e, sin e) | level, the wing points at the camera and is SHORT; raised or lowered it shows its length |
| the near wing leans back (`lean` −0.45), the far wing forward (+0.25) | the pair makes a V at the top of the stroke, an inverted V at the bottom |
| the patch runs from the arm toward the tail, full chord | broad when raised or lowered, a blade as it sweeps through level |
| the hand lags the arm by `lagHand` · vel, each primary bends by `lagTip` · vel | the tips trail the stroke: still up while the arm comes down |
| `fan`: primaries spread on the downstroke, close on the way up | the stroke has a power half and a recovery half |
| `open` 0 lays the wing along the flank (arm back and down, primaries over the tail) | a perched bird has its wings folded, and the fold is the same rig |

`flapAt(out, phase, up = 1.05, down = −0.95, downShare = 0.45)` gives one stroke as a pure function of its phase:
`elev`, `vel` (−1 fastest down … +1 fastest up), `fan`, `bob` (body lift, + = up: × 0.08–0.12 H px) and `down`.

| pose | `wingPose(W, su, sv, elev, vel, open, fan)` |
|---|---|
| folded (perched) | open 0 |
| flapping | open 1, elev / vel / fan from `flapAt` |
| gliding | open 1, elev 0.12, vel 0, fan 0.55 |
| soaring | open 1, elev 0.25, vel 0, fan 0.9 |
| landing flare (brake, legs down, tail spread) | open 1, elev 0.95, vel −0.7, fan 1 |
| diving | open 0.35, elev −0.2 |

Sizes from the body length B: arm ≈ hand ≈ 0.25–0.35 B, primLen 0.3–0.45 B, chord 0.2–0.3 B; 5 primaries above 24 px,
2 below, 0 for a membrane wing (bat, dragon, insect: the patch reaches the hand tip, scalloped between the fingers).
Flap rate: 3–5 Hz cruising, 5–7 Hz on takeoff; small birds faster, big ones glide more. Below ~14 px skip the figure:
`wingToBatch(r.batch, W, x, y, facing, wingColour, featherColour)` draws a quad, a triangle and 1 px feathers.

**Paths**: `createFlightPath()`, then `pathMove` and segments — `pathArc(P, x1, y1, h)` (a takeoff or hop rising h px
above the higher end), `pathCircle(P, cx, cy, rx, ry, turns, dir)` (from the current point's angle), `pathCurve(P, cx,
cy, x1, y1)` (a quadratic: a landing that dips under the perch and rises into it), `pathLine` — and `pathEnd(P)` once.
`loopFlight(out, P, t, T, { t0, t1, accel, decel, flapHz, climbHz, glideSlope, flareTime })` is closed form: perched at
the start until t0, takeoff (speed ramps up over `accel` s, flaps at `climbHz` settling to `flapHz`), cruise, landing
(slows over `decel` s, `flare` 0→1 over the last `flareTime` s), perched at the end from t1. It returns position,
direction, speed, `pitch` / `rot` (climb angle, clamped ±0.6), `turn` (the facing width: follows the travel through
|turn| ≥ 0.3, and turns back to the start facing halfway through the end wait), `air`, `open`, `flap` (stroke phase),
`glide` (descending legs glide) and `mode` (0 perched, 1 takeoff, 2 cruise, 3 landing, 4 perched at the end). A path
that ends where it starts loops seamlessly (t and t + T are identical); so does one whose two ends are off frame.

```js
// flyer.js — a ~40 px bird: one figure, two wings, a looping flight from a perch around a circle and back.
import {
  Z, makeStyle, rampFrom, createFigure, createWing, wingPose, flapAt, createFlap, wingToFigure,
  createFlightPath, pathMove, pathArc, pathCircle, pathCurve, pathEnd, loopFlight, createFlightState, contactShadow,
} from './engine/pixelcore.js';

// PLACEHOLDER ramps, dark → light
export const PLUME = rampFrom([0x14100e, 0x3a2e28, 0x6c5848, 0xa48a70, 0xd4c0a4, 0xf4ead8], 7);
export const QUILL = rampFrom([0x0c0a0c, 0x26202a, 0x484050, 0x706878], 5);
export const BILL = rampFrom([0x2a1a08, 0x8a5a18, 0xd8a040, 0xf8d888], 4);
const OUT = 0x0a080a;
const S_FIG = makeStyle({ z: Z.HERO, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });

/** @param {{ perchX: number, perchY: number, floorY: number, T: number }} o */
export function createFlyer(o) {
  const fig = createFigure({
    size: [110, 110], outline: OUT, light: [-0.55, -0.83], root: [55, 70],
    parts: {  // primaries BEFORE their wing: the coverts lie over them
      primFar: { ramp: QUILL, dim: 1 }, wingFar: { ramp: PLUME, dim: 1 }, tail: { ramp: PLUME, dim: 1 },
      legs: { ramp: BILL, dim: 1 }, body: { ramp: PLUME, pattern: (u, v) => (v < 9 && u > -3 ? 1 : 0) },
      head: { ramp: PLUME }, beak: { ramp: BILL, base: 2 }, primNear: { ramp: QUILL }, wingNear: { ramp: PLUME },
    },
  });
  const P = fig.part;
  const near = createWing({ arm: 9, hand: 8, chord: 7, primaries: 5, primLen: 13, lean: -0.45 });
  const far = createWing({ arm: 9, hand: 8, chord: 6, primaries: 5, primLen: 12, lean: 0.25 });
  const path = createFlightPath();  // built once: perch → up and out → one circle → back
  pathMove(path, o.perchX, o.perchY);
  pathArc(path, o.perchX + 160, o.perchY - 86, 30);
  pathCircle(path, o.perchX + 240, o.perchY - 86, 80, 56, 1, 1);
  pathCurve(path, o.perchX + 70, o.perchY + 26, o.perchX, o.perchY);
  pathEnd(path);
  const FS = createFlightState(), FL = createFlap(), POSE = { turn: 1, rot: 0, dx: 0 };
  const TU = new Float64Array(4), TV = new Float64Array(4), BU = [12, 17, 12], BV = [19.5, 17.5, 16.5];
  let x = 0, y = 0;

  /** pose for time t (pure: the same t gives the same frame) @param {number} t */
  function pose(t) {
    loopFlight(FS, path, t, o.T, { t0: 1.2, t1: 6.6, accel: 0.6, decel: 0.9, flapHz: 3.2, climbHz: 5, flareTime: 0.45 });
    flapAt(FL, FS.flap);
    const g = FS.glide, fl = FS.flare;  // flap ↔ glide ↔ flare: blend toward the held poses
    const elev = (FL.elev * (1 - g) + 0.12 * g) * (1 - fl) + 0.95 * fl;
    const vel = FL.vel * (1 - g) * (1 - fl) - 0.7 * fl, fan = (FL.fan * (1 - g) + 0.55 * g) * (1 - fl) + fl;
    const legs = 1 - FS.air * (1 - fl), spread = 2 + 3 * fl;
    x = Math.round(FS.x); y = Math.round(FS.y - 3 * FL.bob * FS.air * (1 - g));
    POSE.turn = FS.turn; POSE.rot = FS.rot * 0.7; POSE.dx = FS.x - x;
    fig.begin(POSE);
    fig.z(-3); wingPose(far, 3, 15, elev + 0.05, vel, FS.open, fan * 0.85); wingToFigure(fig, far, P.primFar, P.wingFar, 1.1);
    fig.z(0);
    TU[0] = -5; TV[0] = 15; TU[1] = -19; TV[1] = 13 + spread; TU[2] = -20; TV[2] = 10 - spread * 0.6; TU[3] = -5; TV[3] = 9;
    fig.poly(TU, TV, 4, P.tail);  // the tail fans out on the flare
    for (let k = 0; k < 2; k++) {  // legs down when perched or landing, tucked in flight
      fig.z(k ? -2 : 2);
      fig.capsule(2 - 2 * k, 8, 2 - 2 * k - 4 * (1 - legs), 8 - 7.5 * legs, 1.2, 1, P.legs);
    }
    fig.z(0); fig.solid(0.85);  // round body and head: they stay wide through a turn
    fig.ellipse(0, 13, 10, 6.5, P.body, 0.12); fig.ellipse(8.5, 18, 5, 4.6, P.head);
    fig.solid(0); fig.poly(BU, BV, 3, P.beak);
    fig.z(3); wingPose(near, 1.5, 15, elev, vel, FS.open, fan); wingToFigure(fig, near, P.primNear, P.wingNear, 1.25);
    fig.z(0); fig.finish();
  }

  /** @param {any} r */
  function draw(r) {
    r.batch.style(S_FIG); fig.draw(r.batch, x, y);
    contactShadow(r.fx, x, o.floorY, 22, Z.HERO + 0.004, o.floorY - y);
  }
  return { pose, draw, fig, state: FS };
}
```

Wiring: `PLUME`, `QUILL`, `BILL` into `buildPalette({ ramps })`; `const bird = createFlyer({ perchX: 140, perchY: 236,
floorY: 300, T: 8 })`; in `render(r)`: `bird.pose(r.time); bird.draw(r);`. Eyes and
a blink go on top as in §3. To check a stroke, draw it as a pose sheet (§19): one cell per `flap` phase 0, 1/8 … 7/8.

## 17. Metal and glossy materials

A metal part under a warm light washes to one flat colour when (a) its ramp is already the colour of the light (warm,
saturated: the light adds the same hue again), (b) its top steps × the light pass `litClamp` (they all clip to one
value), (c) the palette has no lit steps for it, and (d) it is shaded with soft matte bands. Metal reads by value
contrast inside the part — a near-white glint next to a dark reflection band — not by its hue.

| do | how |
|---|---|
| a wide value range, low chroma | the ramp runs near black → light grey with a slight tint (steel blue-grey, brass olive-grey, copper brown); the light brings the warmth |
| keep the top under the clamp | `rampUnderLight(ramp, light, { fill, litClamp })` at build time: `distinct` ≥ steps − 1 and `clipped` ≤ 1. Light = colour × intensity × `lights.k` × ~0.5 near a lamp (`references/light.md` §14) |
| hard bands | part option `finish: 'metal'`, 6–8 steps, `base: 3` |
| glints that face the light | `createGlints` + `glintDome` / `glintTube` / `glintAdd` at build, `glintsDraw` after `fig.draw`, through unlit additive fx |
| the lit colours in the palette | `mixRamps([metal], [light])` (`references/light.md` §14) |
| a seam or engraved line | `pattern: (u, v) => (Math.abs(v − 33) < 0.6 ? −2 : 0)`: a −2 line reads as a plate edge |

`glintsDraw(fx, fig, G, x, y, L, colour, thr = 0.5, sharp = 16, cross = false)` turns every glint normal with the
figure (its turn and rotation), lights it Blinn-Phong style toward `L` — a point light `{ x, y, h, reach }` (h = its
height toward the camera, ~30–40 px) or a direction `{ dx, dy, dz }` — and draws the points above `thr` as 1 px (a 3 px
cross above 0.85 with `cross`). `glintDome` spreads points with sphere normals over a round mass, so only the one
halfway between the light and the viewer shows, and it moves when the light or the turn moves.

```js
// build time (rest space of the figure): a helmet dome, a breastplate, an arm plate
const GL = createGlints(64), FX_GLINT = { blend: /** @type {const} */ ('add'), lit: false, gain: 1.3, z: Z.HERO - 0.008 };
glintDome(GL, 1, 54, 8, 6.5); glintDome(GL, 1, 33, 9, 8.5); glintTube(GL, 5, 37, 9, 27, 3);
const STEEL = rampFrom([0x08090c, 0x1a1d24, 0x343a44, 0x565e6a, 0x7c848e, 0xa4aab2], 8);  // PLACEHOLDER
const check = rampUnderLight(STEEL, [1.9, 1.05, 0.45], { fill: [0.2, 0.2, 0.24] });  // { distinct: 8, clipped: 1 }
// render, after fig.draw(r.batch, x, y):
r.fx.style(FX_GLINT);
glintsDraw(r.fx, fig, GL, x, y, { x: lampX, y: lampY, h: 30, reach: 150 }, 0xfff0d8, 0.45, 16, true);
```

Gloss (`finish: 'gloss'`) is for lacquer, enamel, wet skin: matte bands plus one narrow lit
band; give it a glint or two, not the metal treatment.

## 18. Soft shadows for figures

Figures are drawn at `occ: 0` (§4), so they cast no engine shadow. Give them cheap soft ones through `r.fx`, depth
tested so they fall only on what lies behind the figure:

| helper | what | z |
|---|---|---|
| `contactShadow(fx, x, groundY, w, z, lift = 0, alpha = 0.5, steps = 3, color = 0x000000, full = false)` | the LOWER half of `steps` nested ellipses, as 1 px fx rows from the ground row down, darkest at the core: it stays on the floor and never climbs a wall or a background behind the feet (`full: true`: the whole ellipse, for a floor seen from above); shrinks and fades with `lift` (px above the ground: jumps, flight) and is gone at 1.5 × w. The rigs' own: `shadow: true` (this), `'full'`, `false` | just behind the figure: its z + 0.004 |
| `wallShadow(fx, fig, x, y, lightX, lightY, z, depth = 0.6, alpha = 0.55, reach = 160)` | the figure's silhouette projected from a near point light onto the wall behind (P → L + (P − L)·(1 + depth)), with a larger half-strength penumbra; fades out at `reach` px from the light | just in front of the wall: `Z.WALL − 0.004` |
| `floorShadow(fx, x, groundY, w, H, lightX, lightY, z, alpha = 0.45, reach = 200, maxLen = 3)` | cast ALONG the floor away from a point light: the head's shadow lands at x + (x − lx)·H / (hL − H) (hL = the light's height above the floor), so a fire or a low lamp throws a long tapered band, a light overhead a short one; capped at `maxLen` × H, fades out at `reach`; returns the length | just behind the figure: its z + 0.004 |

`depth` = how far the wall is behind the figure divided by how far the light is in front of it: 0.3 a figure against
the wall (a tight shadow), 1 a figure in the middle of the room (a big, far shadow). The shadow is translucent black
mixed BEFORE the palette snap: below ~0.35 alpha the snap can swallow it on a lit wall (0.6 reads as a soft shadow). Width w of a contact shadow: ≈ 0.5 H for a biped, the body length for a four-legged one.
Call both after `fig.finish()`; they are allocation-free. On a side-view floor (a thin ground strip with a background
layer right above it) set a receiver band first, `r.fx.style({ on: [z0, z1] })`, and draw at `Z.SURFACE − 0.01`, so
the shadow stays on the ground and never smudges the frozen background (`scenes.md` §8.25). (The contact
shadow needs the band only against what lies under the ground row.)

## 19. Views, model sheets, turnarounds, actor boxes

A model sheet shows a character from the front, three-quarter, side and back, then an action strip, all at one scale.
Each view must read as DRAWN from that angle, not as a narrowed profile, and the figure check measures it (the look
items in the table; `view-drawn` in views with |`fig.front`| ≥ 0.85, on bodies from a plan, from 40 px of height).

**Design before code (3–5 min).** Per view, list what it must show: the silhouette's widest part, what faces the
camera (eyes, a chest panel, a bill), what belongs to the back (a shell, a pack, a tail fan), the lateral places and
each mass's width across against its depth. Thumbnail the four silhouettes in black at 1×: if front and side share
an outline, change a mass's `across`.

**The views.** `pose.yaw` on `createBiped`, `createQuadruped` and `createPlan` (or `fig.begin({ yaw })`) sets a view:
`VIEWS.front` (π/2), `threeQuarter` (π/4), `side` (0), `threeQuarterBack` (−π/4), `back` (−π/2), and the same facing
left (`sideLeft`, `threeQuarterLeft`, `threeQuarterBackLeft`). `turnaroundView(i, n, out)` gives the standard sets:
n = 4 front, 3/4, side, back; n = 5 adds the 3/4 back; n = 8 walks all the way round; `out.label` names each.

| what a view needs | how the body plans do it | in your own parts (`add`) |
|---|---|---|
| paired parts beside the body (`side-parts`) | arms at ±the shoulders' half-width (their hands round masses), legs at ±the hips', eyes at ±a third of the head (`fig.z`) | `fig.z(±w)` before each side's shape, `fig.z(0)` after; an ellipse or poly there is wrapped in `fig.solid(k)` (k = width across / depth along u: 0.3–0.5 a flat bag or plate) or it is 0–1 px wide from the front and back (capsules keep their radius); its pattern is read round its own middle, mirrored on the −z twin |
| masses as wide as they really are | `solid(k)`: torso 1.15, head 0.95, plan bodies `across` | `fig.solid(k)` before the mass |
| a face only from the front half (`view-drawn`) | both eyes ON the head from the front, none from the back (`fig.depth(eye) > 0`); nose and `over` panel hidden from the back; a snout or muzzle hangs under the eye line in front and goes behind the head at the back | `if (fig.front > -0.2)`; a face part is drawn before the head while `fig.front < -0.2` |
| both legs and their feet, front and back (`view-drawn`) | a pair's roots sit apart across the body (the z of `at`); a foot or shoe is drawn wider than the leg while \|`fig.front`\| > 0.75 (a plan's `foot: [len, r, across]`); its width is read from the silhouette at the ground, so a part of yours drawn on it counts | `fig.z(z); fig.solid(across / len); fig.ellipse(…)` |
| near and far thin limbs told apart (`limb-split`) | a pair with a joint radius under 3 px (a plan's, a biped's, a quadruped's) draws the far twin 2 ramp steps down (`far: { dim, ramp }`), 1 from the front and back (§4, `dim`) | the far part `dim` 2 below the near one, or a ramp of another hue (`figureCheck(fig, { pairs: [[near, far]] })` measures yours) |
| marks that hold (`marks-hold`) | a `pattern` adds steps to the form tone and clamps at the ramp's ends (§0.7) | 2+ px and two steps off the tone under it, in shade too: `base: 3` on 5–6 colours, or a darker part on top |
| the back of the head, a shell, a pack from behind | hair covers the head while `front < -0.25`; a plan's head goes behind its body | draw it in `'back'`, and in `'front'` while `fig.front < -0.2`, inside `fig.solid(k)` (without it an ellipse or poly has no px from behind) |
| one light for every cell | `sheetEnv()` | the figures' `light` = the sheet's `key` |

```js
// sheet.js — a model sheet: the standard views on the top row, a walk strip on the bottom row, one rig.
import { createPoseSheet, createSheetCell, sheetCell, turnaroundView, sheetEnv } from './engine/pixelcore.js';
import { createWalker } from './walker.js';  // §0.7 (any body plan works the same way)

export const SHEET_ENV = sheetEnv({ key: [-0.55, -0.83] });  // renderer.setEnvironment({ palette, ...SHEET_ENV })
const S = createPoseSheet({ cols: 5, rows: 2, view: [640, 360], pad: 10, label: 12 }), C = createSheetCell();
const V = { yaw: 0, label: '' }, walker = createWalker();
// a box per cell, <name>:<view>: walker:front … walker:walk-5
const NAMES = Array.from({ length: S.n }, (_, i) => (sheetCell(S, i, C),
  `walker:${C.row ? `walk-${C.col + 1}` : turnaroundView(C.col, S.cols, V).label.replace(/\W+/g, '-')}`));

/** @param {any} r renderer (inside render) */
export function renderSheet(r) {
  const R = walker.R, p = R.pose;
  for (let i = 0; i < S.n; i++) {
    sheetCell(S, i, C);
    if (C.row === 0) { turnaroundView(C.col, S.cols, V); p.yaw = V.yaw; p.mode = 'stand'; p.stride = 0; }
    else { p.yaw = NaN; p.turn = 1; p.mode = 'walk'; p.stride = C.col / S.cols; }  // fixed phases through one stride
    R.build(); R.draw(r, C.x, C.floor, undefined, NAMES[i]);  // the 5th argument: this call's actor box
  }
}
```

Labels (`V.label`) go in `drawUi` with `uiText` at `C.lx, C.ly`. Cells are ~116 × 165 px here: a body up to ~110 px wide
and ~130 px tall. A character sheet's figures stand ≥ 80 px where the cells allow (`FIGURE_MIN_H.closeup`), never
under 40. `round.mjs` prints each view's share of its cell's height: one box per cell, the cell the frame over the
grid of the page's `inspect()` `{ views, cells }` (else read from the boxes).

**Check each view**: `figureCheck(R.fig, { role: 'closeup' })` after each cell's `build()` (sizes, head share, flat
parts, the view rows above), and look at a 3–4× crop of the row beside `gallery/source/creature-closeup` at the same scale.

**Actor boxes** let scripts crop the moving actor instead of guessing where it is. In `render`, after drawing:
`actorBoxFrom('hero', fig, x, y, r.time)` (it keeps a copy of the figure's cells, so the lit check reads the silhouette
drawn at THAT box) or `actorBox('hero', x, y, w, h, r.time)` for anything drawn another way. ONE NAME IS ONE BOX, the
last reported: a sheet names a box per cell. `actorBoxes()` returns them as `{ name, x, y, w, h, t }` (`t` tells a
stale box). Give them to the page through the scene, `boxes() { return actorBoxes(); }`: `__px.boxes()`
then returns them (with view px `vx, vy`), `shot.mjs --box hero` writes a crop, and `round.mjs --box walker:side`
adds it to the round sheet (`framework.md` §13).

### 19.1 The sheet page

`new-project.mjs <dir> --kind character` copies `assets/pages/character.js` as `main.js`. A sheet has no
`plan.json`, no `layerStack`, no `keyLight`, no fog and no point lights:

- **Paper.** The palette holds the figure's ramps and a neutral PAPER ramp (10 steps). ONE baked layer: a backdrop
  at `Z.WALL` with `occ: 0` (`occ: 255` puts every figure in shade; with no layer the sheet light's dark sky
  shows) and, under each row, a floor band one step darker at `Z.SURFACE`, `occ: 0`.
- **Light.** `setEnvironment({ palette, ...sheetEnv({ key }) })`: ambient and one soft key, the sun's depth and cast
  shadows off (a scene's sun drops a dark copy of each figure on the paper, a scene lamp tints one side of it).
  A carried light keeps its emitter px and drops its cast light.
- **Floor.** The contact shadow stays on the floor band: it starts on the ground row and goes down, so none lands
  on the backdrop (`r.fx.style({ on: FLOOR_BAND })` in the page keeps it off anything else).
  A sheet with no floor: `shadow: false`.
- **Cells and boxes.** 4 views over a walk strip (2 strides in a 4 s loop), one rig per cell, created WITHOUT
  `name`; each cell reports its own box, `actorBoxFrom('figure:<view>', …)`: `figure:front`, `figure:3-4`,
  `figure:side`, `figure:back`, `figure:walk-1` … (`round.mjs --box figure:front`).
- **Side parts.** A part you add at `fig.z(±w)` or on the back is wrapped in `fig.solid(k)`, or the front and back
  cells lose it.

## 20. Flags, banners, sails, sheets, sashes: wave cloth

Most cloth in a frame only has to ripple in wind and read as cloth: a flag, a pennant, a banner, a sail, laundry, a
curtain, a sash tail. `createWaveCloth` is a small grid moved by travelling waves in closed form, with one ramp step
per cell from the fold's facing: folds read as bands of tone, the cloth foreshortens where it turns, the free edges
ripple together. No simulation, so it loops (pass a cycle value) and costs one quad per cell. Use the verlet cloth
above only when the cloth must react to things.

| cloth | `pin` | settings that work |
|---|---|---|
| flag or banner on a pole, strong wind | `'left'` | cells 3–5 px; `amp` 0.1 × w, `waves` 1.2–1.6, `sag` 0.1–0.15 |
| pennant, streamer, long thin flag | `'left'` | 3 rows; `waves` 1.5–2, `sag` 0.25 |
| a flag in almost no wind | `'left'` | `amp` 0.05 × w, `waves` 0.6, `sag` 0.6 |
| hanging banner, sheet on a line, curtain | `'top'` | `amp` 0.1–0.15 × w (the default, 0.12 × h, is flat on a cloth far wider than tall), `waves` 0.9–1.2, `swing` 2–3 px with `swingPhase` |
| sail, a cloth bulging in a draught | `'top'` | `belly` 0.1–0.13 × w, `amp` 0.03 × w |
| sash tail, streamer, ribbon, reins | `waveStrip` + `ribbonDraw` | 8–10 points, width 3–5 px, `twist` 1–1.5 |

```js
// a flag on a pole and a sash tail streaming from a figure's neck; every motion whole cycles per T-second loop
import { createWaveCloth, waveClothAt, waveClothDraw, waveStrip, ribbonDraw, cycle, makeStyle, rampFrom, Z } from './engine/pixelcore.js';
const FLAG = rampFrom([0x2a0c0c, 0x5e1a16, 0x9a3424, 0xd0603a, 0xf0a070], 6);  // PLACEHOLDER, 5–6 steps
const S_CLOTH = makeStyle({ z: Z.PROP, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
const flag = createWaveCloth({ cols: 10, rows: 6, w: 40, h: 24, pin: 'left' });
const XS = new Float32Array(10), YS = new Float32Array(10);
// options hoisted once and mutated: no object or closure is built per frame
const WIND = { amp: 4, waves: 1.3, sag: 0.12 }, FLAG_DRAW = { pattern: (/** @type {number} */ i, /** @type {number} */ j) => (j === 2 ? 1 : 0) };
const SASH = { twist: 1.5, cyc: 0 };
/** @param {any} r @param {number} T */
function drawCloth(r, T) {
  const b = r.batch;
  b.style(S_CLOTH);
  waveClothAt(flag, cycle(r.time, T, 3), WIND);  // 3 waves pass per loop
  waveClothDraw(b, flag, 61, 42, FLAG, FLAG_DRAW);  // a lighter stripe rides the folds
  // the sash: from the neck knot, streaming behind a figure facing right, drooping a little
  waveStrip(XS, YS, 10, 120, 190, -1, 0.15, 34, 3, 1.2, cycle(r.time, T, 4), 6);
  SASH.cyc = cycle(r.time, T, 2); ribbonDraw(b, XS, YS, 10, 5, 3, FLAG, SASH);
}
```

- `waveClothDraw(b, C, x, y, ramp, { dir, light, base, contrast, edge, pattern })`: `x, y` = the top of the pinned
  edge; `dir: −1` streams left; `light` = the direction to the key (match the scene); `pattern(i, j)` adds steps per
  cell (stripes, a border, an emblem block) that ride the folds.
- A sash on a moving figure: anchor `waveStrip` at the neck point (`R.at(J.neckU, J.neckV, out)` + the root), aim
  it at `(−facing, 0.15)` while running and `(−0.2 · facing, 1)` standing, amplitude up with speed. In a game
  simulate it instead (`createStrandBank`, §3.1) and draw the strand tips with `ribbonDraw`.
- Draw cloth at the z of what holds it (a pole prop: `Z.PROP`; worn: the figure's z − 0.002) and keep the ramp's
  mid step a value apart from the wall: cloth is a big flat area if its folds are only hue.
