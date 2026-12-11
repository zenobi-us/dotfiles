# Style — what makes the look, and how to aim it at the user's brief

**Read this when:** you need a look rule with its number and its check; a frame reads as fake pixel art (mixed pixel
sizes, gradients, speckle, outlines, drawn halos); the palette snap misbehaves; you must aim the style at a brief's
adjectives; you want the list of common misses and the fix for each.

The laws, each with its reason, are in SKILL.md (The laws); what a frame is made of is in
`references/primitives.md`. This file is the look in numbers: a low internal resolution shown at a whole-number
scale; every surface in flat **ramp steps** of a deliberate palette; **unlit mid-tone albedo** that the engine lights;
the lit frame **snapped back to the palette** with a dither anchored to each layer; value planes that separate by
depth; silhouettes made of **clusters with quiet zones**; a few small **emissive accents** that are real lights;
motion in whole pixels. Subject, palette, layout and mood always come from the user. Nothing below is a default
subject or a default palette.

Paths are relative to the skill folder; commands assume `S=<skill folder>` (absolute path). Code imports from
`./engine/pixelcore.js`, the copy `scripts/new-project.mjs` makes. Every snippet below runs against the shipped engine;
together they make one test still, a WORKED EXAMPLE on one small subject at one frame size whose numbers are quoted
where they teach something: take the rule, not the subject. Px numbers are as at a 360 px short side.

## Contents
1. [The rules at a glance](#1-the-rules-at-a-glance)
2. [Pixel grid: internal resolution and scale](#2-pixel-grid-internal-resolution-and-scale)
3. [One-pixel rules](#3-one-pixel-rules)
4. [Value planes](#4-value-planes)
5. [Light does the value work](#5-light-does-the-value-work)
6. [Ramps, not gradients](#6-ramps-not-gradients)
7. [Palette discipline and the snap](#7-palette-discipline-and-the-snap)
8. [Dither anchored to layers](#8-dither-anchored-to-layers)
9. [Silhouettes, clusters, quiet zones](#9-silhouettes-clusters-quiet-zones)
10. [Emissive accents](#10-emissive-accents)
11. [Depth: layers, fog, value compression](#11-depth-layers-fog-value-compression)
12. [Motion style](#12-motion-style)
13. [Anti-defaults: what not to reach for](#13-anti-defaults-what-not-to-reach-for)
14. [From the user's prompt and references to style decisions](#14-from-the-users-prompt-and-references-to-style-decisions)
15. [Checklist before you show a frame](#15-checklist-before-you-show-a-frame)
16. [Common misses, and the fix for each](#16-common-misses-and-the-fix-for-each)

---

## 1. The rules at a glance

| rule | number to aim for | check |
|---|---|---|
| one art pixel = one internal px, shown at an integer scale | the output is a whole multiple of the internal size (e.g. 480×270 → ×4 = 1920×1080) | `shot.mjs --scale 2` |
| no lone pixels on surfaces (points of light excepted, §3) | isolated px under 1 % of the frame in every round (the lone-px look item, §16); `look.mjs` alone flags from 2.5 % | the round's lone px number; `look.mjs --maps` |
| marks are ≥ 2 px; 1 px lines only when connected | — | 3–4× crops |
| every big mass a lit form; material at 2–3 scales | facets on every big mass in the normal view; no surface one flat tone over about a ninth of the short side | `--view normal,light`, crops |
| three value planes | dark plane (luma < 0.135) ≤ 40 %; framing ink darker than the scene | `look.mjs` planeDark, frameVsScene |
| unlit mid-tone albedo, light does the value work | light view alone shows the structure; tops : undersides ≥ 3 : 1 | `--view albedo,light` |
| whole ramp steps, no gradients | ramp step ΔL 0.06–0.15 (Oklab) | §6 snippet |
| every colour the light makes is in the palette | 24–96 colours; a full scene uses 82–90 | `--view prelut` vs `final` |
| dither only in seams | `grade.dither` 0–0.06, `ditherFar` 0, bake seams ≤ 6 px | 1× look for checker |
| calm vs busy | ~70 % calm / 30 % detail; flat share ≤ 22 %; local contrast ≥ 0.11 | `look.mjs` |
| few, small, bright accents that are real lights | emissive gain 0.25–0.5; glow only through bloom | `--view emissive,bloom` |
| fog per band | ~24 / 48 / 70 % at the three background bands | `--view fog` |
| motion in whole px, no pops, no boil | ≤ 1 % of the play plane changes per 0.25 s at rest | `record.mjs --motion` |

`look.mjs` units: luma = Rec.709 of sRGB bytes (0..1). Ramp maths uses Oklab L (0..1). Both are given where they differ.

## 2. Pixel grid: internal resolution and scale

- **The internal resolution is the art**, decided once per work (`references/translate.md` §4; presets:
  `formats.md` §2). The renderer shows the frame at the largest whole-number scale that fits, letterboxed. Never
  resample an art pixel by a fraction, never mix pixel sizes (a scaled-up sprite next to native art is the
  commonest tell of fake pixel art).
- **Fewer px is more style, more px is more to keep consistent.** At half the short side each art px reads twice as
  large at the same output size, and a 1 px move is twice the share of a figure: a 2 px bob on an 18 px figure is
  already a hop. If a key detail needs more px than the frame gives it, change the framing or the frame; never draw
  detail under 2 px.
- **Sizes are shares of the short side** (figures by role and format: `characters.md` §1). As a worked size, at a 360
  px short side a game's hero is about 24–32 px (7–9 %), the subject of a still or film 40–64 px (11–18 %), a figure
  that only populates a wide shot 27–44 px; a figure of 11–20 px in a scene that is about it reads as a sprite from
  another game. Props are sized from the figure. Tiles are the caller's (8 px in the starter) and do not scale.
- **Position art on the grid.** Bake-time art is on the grid by construction. Per-frame actors: interpolate only the
  root, round it once, put every part at an integer offset from it: parts rounded separately shimmer against each other.
- **Rotation is inverse-mapped.** `PixelBuf.ellipseRot`, `PixelBuf.paintRotated`, `Plate.ellipseRot`, `Plate.poly`,
  `turnArt` map each destination px back to the shape. Forward-mapping source px leaves a regular lattice of holes
  that looks exactly like palette dither: check the rotation before blaming the grade.

## 3. One-pixel rules

A 1 px mark does not survive the light + the palette snap: measured on frames in this style, 93 % of px that
are alone in the albedo, and 23–26 % of the px of 1×2 / 1×3 marks, end up as lone px in the final frame (2 % inside a
broad tone). So:

- **Marks are clumps and strokes of 2–3 px**; dabs join their neighbours. Glints are 2 px dashes; strand / drip tips
  end in 2 px; a ladder rung is one 2 px bar; a crack is a staircase of 2 px runs, never a diagonal of single px.
- **1 px lines only when connected** along their whole length (threads, cables, glazing bars, a rim): continuity makes
  them read; a dotted 1 px line becomes speckle.
- **Never write `hash(x, y) < p` straight to a colour** except declared sparkle (stars, glints: `ctx.keep(x, y)`).
- **Points of light are the exception.** The no-lone-pixel rule is for surfaces, where a 1 px mark breaks up under
  light and snap. A star, a spark, a glint or a far window on a dark field reads at 1 px: paint it on the sky layer
  (`starField`, no finish pass), make it emissive (the join pass skips emissive px) or `ctx.keep(x, y)` it. Keep far
  ones dim (§10). They count in
  `look.mjs isolated`: a starfield adds about its star count / frame px, so say so instead of removing them.
  Layers baked with `finish: true` join lone px and 1 px slivers into their neighbours and give thin marks flat normals.
- **Thin parts do not occlude point lights.** The occlusion march through teeth, rungs, railings and chains draws fine
  streak fans that break into lone px: bake thin parts with `occ: 0` (over a solid: that solid's occ, `light.md` §22), keep rims and big parts occluding,
  and use
  `lights: { shadow: 2, soak: 40 }`. Flat shading (`shade: 'flat'`) on small
  rotating parts.
- **Outlines are selective.** World art has no outline: edges come from value and depth steps. Actors get a 1 px dark
  outline only where they separate from the background. Rings drawn round every clump read as cracked mud.
- Find stray px with `look.mjs shots/a.png --maps shots/maps` (red = isolated px): the number says how much, the map
  says where.

## 4. Value planes

Every frame reads as three planes with gaps between them:

1. **The near plane** (framing): two or three ink tones, or lit form, never one flat bar. Each near
   shape by itself: one flat ink is a cut-out, beside a modelled mass too. What reads is turns, caps and links
   INSIDE the silhouette, a step or two off the darkest ink (`inkRope`, `inkPost`, `inkChain` …, unlit, on a layer at z .2: `scenes.md` §8.30), or masses the key models
   at z 0.18–0.28 (`light.md` §15). `env.frame` flattens every px nearer than z 0.18 to one colour, so nothing
   painted there shows: use it only for a deliberate silhouette. The darkest ink is darker than the darkest thing
   it frames (a frame lighter than the scene reads as pale bars); no outline round it. It takes 10–20 % of the
   frame with a broken edge, anchored in the world, denser at the scene's ends and corners, ≤ 5 % of the centre,
   never over the action, never a constant-width strip.
2. **The mid plane** (the play band, z 0.30–0.56): all detail, all contrast, all light pools.
3. **The haze** (background bands): fewer, paler, closer tones per plane; no fine detail; a function of the layer px
   only (never of the screen — see `light.md` §5).

- **Calm vs busy ≈ 70 / 30.** Big calm shapes first; detail goes where a low-frequency gate allows it (`clusterGate`)
  and along edges people look at (walkable tops, around interactable things, the subject).
- **Numbers.** Dark plane (luma < 0.135) ≤ 40 %; true black (luma < 0.045) close to 0 outside dark scenes (frames in
  this style hold 0.02 % below luma 0.10); flat share (9×9 luma range < 0.04) ≤ 22 % (frames in this style: 8–17 %);
  local contrast (median 9×9 range) ≥ 0.11 (frames in this style: 0.14–0.155); largest single-colour region ≤ 2.5 %
  of the frame.
- **Dark scenes are darkness with pools, not murk.** Three dark tones in fixed order: framing ink < room black ≈ the
  frame's median < strands / silhouettes. Black-on-black form stays readable (dead 8×8 blocks ≤ 15 % in the generic
  `look.mjs` band; `--dark` allows 35 %). See `light.md`.
- A frame of flat planes measures badly at once: this file's test still (sky bands, one-tone hills, a hut) gives flat
  share 76 %, local contrast 0.00 and a 23 % single-colour region while its isolated px are fine (0.46 %). The numbers
  point to the fix: give each plane 2–4 tones, a set piece, and broken edges (§9, §11).

## 5. Light does the value work

Light is computed by the engine, never painted into albedo. A build whose frame matched its reference statistically
had painted the light ramp into the albedo: tops : undersides 1.41 : 1 in the light term, and lighting a lamp changed
2.7 % of the frame. With mid-tone albedo + engine light the same scene reached 4 : 1 and good rooms changed 73–84 % of
the frame when a lamp came on.

- **Albedo = material, mid-tone, unlit.** Bodies sit on a middle step of their ramp (luma ≈ 0.22–0.40); a worn top
  ≤ 2 steps above its body; no painted top light, no painted under-shadow, no painted glow round a lamp. Relief comes
  from depth steps (mortar 3 bytes deeper, a ledge 0.03 nearer), normals and the light.
- **Every big mass is a form, not a fill.** A cliff, tower, hull, trunk or wall painted as one albedo with flat
  normals is a cut-out the key lifts evenly. Give it fields (`maskSurface`), a silhouette broken at three scales,
  material at three scales (`textureStep`) and relief normals (`reliefNormals`), so the key light models it
  (`light.md` §12). Check `--view normal`: a mass that is one flat colour there will read flat.
- **Low fill, strong key.** Contrast comes from the ratio, not from dark paint: sunlit interior `ambient.near`
  0.07–0.12 with `sun.intensity` 1.4–1.6 → sun : shadow ≈ 1.7–2 : 1 on mid-tone albedo (ambient 0.25 / sun 1.15 gave a
  flat 1.2–1.4 : 1). Outdoors `ambient.near` 0.15–0.28, key ~1.0–1.2. Recipes per mood: `light.md` §4.
- **Lit surfaces stop under the emitters.** Under lamps `litClamp` 0.42–0.70 keeps lit non-emissive px below the
  palette's hot entries (white under a warm lamp 0.6–0.8); otherwise lit walls snap to flame yellow and the accent
  is lost. Sunlit white or pale stone needs 1–1.1 (below that it greys); both in one frame .7–.8 (`light.md` §14).
- **Check it:** `shot.mjs index.html --out shots/a.png --view final,albedo,light`. Albedo = flat mid tones with
  material differences only; light = all the structure (pools, cast shadows, sky exposure) on its own.

The test still's light block (dusk: low cool fill, warm low key, fog and frame colours from the palette):

```js
import { hexToLinear } from './engine/pixelcore.js';

const makeEnv = () => ({  // SKY, HAZE, INK: the palette in §6
  palette: 'scene',
  ambient: { near: [0.07, 0.07, 0.09], far: [0.30, 0.28, 0.34] },  // low fill …
  sun: { dir: [0.6, 0.8], color: hexToLinear(0xffd2a8), intensity: 1.5,  // … strong key from the upper left
    wrap: 0.5, cast: { floor: 0.22, floorFar: 0.5 } },  // umbra is not black
  gi: { sky: [0.08, 0.08, 0.11], emissiveGain: 2 },
  fog: { near: hexToLinear(SKY[3]), far: hexToLinear(HAZE), start: 0.6 },  // fog colours are palette colours
  bloom: { threshold: 0.9, intensity: 1.4, radius: 9, halo: 0.1 },
  grade: { dither: 0.03, ditherFar: 0 },
  frame: hexToLinear(INK), litClamp: 0.65, emissiveGain: 0.5,
});
// enter(): app.renderer.setEnvironment(makeEnv()); app.renderer.preloadPalette('scene');
```

## 6. Ramps, not gradients

A ramp is an array of colours, dark → light, for one material. Painters pick a step and move by **whole steps**; they
never invent a colour, blend two, or shade per pixel. Half-steps and smooth fields are what make procedural art look
airbrushed, and the palette snap then turns them into contour rings and speckle.

- **4–10 steps per material ramp, Oklab ΔL 0.06–0.15 between steps.** The snap's dither partner limit
  (`MAX_DITHER_DIST` 0.25) must exceed the step, or neighbours stop dithering.
- **Hue shifts along the ramp**: darks drift cooler and toward one shared near-black, lights drift warmer (or toward the
  key light's hue); saturation peaks in the middle. Three anchors to `rampFrom` bend the ramp in Oklab.
- **All ramps share their darks** (step 0 near the same ink): that glues materials into one picture.
- **Variation by patches, not per pixel:** ~30 % of an area one step up and ~10 % one step down, in patches about an
  eighth of the short side across (`S.px(40)`–`S.px(50)`; `patchStep`); tone bands never run parallel to an outline (`warpedClass`); no "pillow shading" (a dark rim
  and light centre on every shape).
- **A far plane gets fewer, closer steps**: `compressTones` / `planeTones` (§11).

The test still's palette (cool-violet darks → warm-cream lights for stone; every colour the frame needs is listed):

```js
import { rampFrom, buildPalette, registerPalette, planeTones, Z } from './engine/pixelcore.js';

const STONE = rampFrom([0x1b1626, 0x5e4652, 0xb08a78, 0xead2b4], 8);  // hue shifts along the ramp
const SLATE = rampFrom([0x10141f, 0x2f3a52, 0x7d8ca6], 6);  // a second material, its own hue band
const SKY = rampFrom([0x262a4e, 0x6a5a86, 0xd89a86, 0xf6d2a2], 7);  // sky and fog colours are entries too
const LAMP = rampFrom([0x6e2e18, 0xd8743a, 0xffcf86, 0xfff4e0], 5);  // the emitter's own ramp, up to near-white
const STONE_LIT = rampFrom([0x3a2228, 0x7d4942, 0xae6958, 0xd37c5b, 0xf2a874], 7); // stone under the lamp: measured (§7)
const INK = 0x0a0a12;  // framing ink, darker than every step 0
const HAZE = SKY[4];
const FAR = planeTones(SLATE, Z.BG3, HAZE, 2, { from: 0.3, to: 0.9 });  // 2 tones for the farthest plane
const MID = planeTones(SLATE, Z.BG2, HAZE, 3, { from: 0.2, to: 0.8 });  // 3 tones for the next one
registerPalette('scene', buildPalette({ ramps: [STONE, SLATE, SKY, LAMP, STONE_LIT, FAR, MID], colors: [INK] }));
```

Painting by whole steps (masonry whose joints the light draws, tone drift by patches):

```js
import { rampAt, createStepper, createMasonry, patchStep } from './engine/pixelcore.js';

const step = createStepper([STONE, SLATE, STONE_LIT]); // step(c, ±n): n whole steps along whichever ramp holds c
const BODY = 3;  // the unlit mid step; the light lifts it, the paint never does
const wall = createMasonry({ courses: [8, 7, 9], joint: 18, seed: 5 });
function paintWall(pb, x, y, z) {  // pb: a baked layer (PixelBuf)
  const c = wall.at(x, y);
  pb.brush({ z: c.joint ? z + 3 / 255 : z });  // mortar 3 depth bytes deeper: relief from depth, not paint
  pb.put(x, y, c.joint ? rampAt(STONE, BODY - 1) : rampAt(STONE, BODY + patchStep(c.cx, c.cy, 5)));
}
```

## 7. Palette discipline and the snap

The renderer lights the frame in full colour, then snaps every px to the palette (Oklab nearest, dither between the two
nearest entries of one ramp, exact palette colours pinned). The palette therefore decides what the LIGHT can look like,
not only what the paint looks like.

- **Size: 24–96 colours.** A full scene: 12–13 ramps of 4–10 steps + plane tones ≈ 82–90 colours in the frame.
  Cover each material's hue band with its own ramp; a palette that is mostly one hue band cannot hold an accent hue
  (a rust that is 11 % of a reference can come out at 0.5 % of the frame).
- **Every colour the light makes must have a home.** Additive light on a material makes in-between colours; with no
  entry near them they snap to an unrelated ramp (warm beams over violet stone turn to khaki "brown paper"). For each
  light × material pair that covers a large area, add that MIX as a ramp, measured from the unsnapped frame:

  ```sh
  node $S/scripts/shot.mjs index.html --out shots/a.png --view final,prelut
  node $S/scripts/refkit.mjs crop shots/a_prelut.png shots/lit.png 320 200 160 95  # the lit area, x y w h
  node $S/scripts/refkit.mjs palette shots/lit.png --n 10  # its colours, dark → light
  ```

  Without the mix ramp a ring of another hue sits round the light. Re-measure after changing the albedo: one body
  step off, and the lit values fall between ramps again.
- **Sky, fog, glow and plane tones are palette entries.** A cool sky top snapped to the water ramp's blue-green; plane
  tones left out of the palette merge into neighbouring ramps (`buildPalette({ ramps: [..., FAR, MID] })`).
- **Adding a ramp moves other areas.** New entries are candidates for every px: after each palette change re-shoot the
  whole frame, not just the area you fixed.
- **Light above the lightest neutral snaps to the hottest hue.** Keep haze below ≈ 0.75 linear or give the palette a
  pale cream / near-white; give the emitter its own ramp up to near-white.
- **Saturation is low except accents.** Typical frame saturation p50 ≈ 0.3–0.43 (HSV); only emissives above ~0.6. A
  deep saturated lamp colour has one palette entry and everything it lights snaps to it ("flat salmon"); a lighter tint
  (e.g. linear [1, 0.72, 0.30]) lifts each material along its own ramp.
- **Fill and grade tint stay near neutral.** A green fill turned rust olive; a cyan grade turned flames yellow-green.
  Hue comes from albedo, far layers, fog and emitters.
- **Test the palette before painting:**

  ```js
  import { getPalette, hexToOklab, nearestPaletteColor } from './engine/pixelcore.js';

  const PAL = getPalette('scene');
  const okL = (c) => hexToOklab(c)[0];
  console.log(PAL.length, 'colours');  // 39
  console.log(STONE.slice(1).map((c, i) => (okL(c) - okL(STONE[i])).toFixed(3)).join(' ')); // 0.090 … 0.104
  console.log(nearestPaletteColor(PAL, 0x7e8696).toString(16));  // where a colour you will light with lands
  ```

  Keep the palette in its own module (no DOM, e.g. `palette.mjs`) so Node can import it, then snap the user's
  reference to it: what the reference loses there, your frame can never have.

  ```sh
  node --input-type=module -e "import { getPalette } from './engine/pixelcore.js'; await import('./palette.mjs');
    console.log(JSON.stringify(getPalette('scene').map((c) => '#' + c.toString(16).padStart(6, '0'))))" > pal.json
  node $S/scripts/refkit.mjs quantize ref.png shots/ref_snapped.png --palette pal.json  # prints mean ΔE
  ```

  An engine render snapped to the test still's 39 colours used 19 of them at mean ΔE 4.6, and its warm greys turned
  violet: that palette could not paint that reference.

## 8. Dither anchored to layers

- **The snap dithers only seams.** `grade.dither` = width of the seam between two entries: 0 hard, 0.03 default, keep
  0–0.06. Wider reads as a checker / stipple at 1× (it only ever fired in dark mid-tones and drew stipple fields:
  0.06 → 0 halved one frame's isolated px). `grade.ditherFar` 0. Lamp-lit px are never dithered.
- **The Bayer pattern is anchored per scroll layer**, so a dithered seam scrolls with its art and never crawls.
- **Bake-time dither only in bands ≤ 6 px** where two steps meet along a gradient (sky bands, a glow edge, a haze edge).
  If dither would cover half a surface, add a colour instead.
- **Light falloff is bent, not dithered.** Smooth falloffs through a snap draw concentric rings round every light;
  `lights.wobble` bends the contours into irregular patches, `lights.dither` ≤ 0.02 adds a 1–2 px seam. On a
  textured surface (blocks, planks, `textureStep`) keep `wobble` .1–.2: the material breaks the bands. .3–.4 only on
  untextured surfaces, where it otherwise draws camouflage blotches on a big wall (`light.md` §13). Standing lights
  stay smooth (`lights.levels` 0); quantise what moves (sparks, 3 levels).

The test still's sky (z 1.0 = unlit sky: exact colours, never fogged; with no `sky.glow` block the engine keeps them).
A sky is built, never one colour or straight stripes: bands with undulating edges and 4 px dithered seams, a glow that
lifts the bands round the low sun, one cloud bank lit from it. Stars, a disc and a light sheet: `scenes.md` §8.9.

```js
import { Plate, ridgeline, scallopLine, skyGradient, cloudField } from './engine/pixelcore.js';

const skyStage = { name: 'sky', paint(ctx) {
  const S = ctx.layers.sky.brush({ z: 1, occ: 0 });
  skyGradient(S, 0, 0, S.w, S.h * 0.6, SKY.slice(0, 6), { seam: 4, warp: 6, seed: 2,  // top → horizon
    glow: { x: 90, y: S.h * 0.5, r: 240, ry: 110, steps: 1.5 } });  // the sun is low on the left
  const P = new Plate(S.w, S.h);
  cloudField(P, { top: S.h * 0.12, bottom: S.h * 0.34, cover: 0.4, cell: [110, 20],
    tones: { shade: 1, body: 2, lit: 3, rim: 4 }, light: [-1, 0.6], seed: 3 });  // light: toward the sun
  P.flush(S, [SKY[1], SKY[2], SKY[4], SKY[5]]);  // tone k → the k-th colour
} };
```

## 9. Silhouettes, clusters, quiet zones

- **Silhouettes by subtraction.** Start from the mass and erode it: undersides scalloped 0–6 px, edges chipped 1–2 px,
  walkable tops within 2 px of the collision line (`erodeEdge`, `edgeStep`, `cornerChips` on a grid's surface fields;
  build a grid even for a still if it has masses).
- **Lumpy, irregular masses with rests.** Vary size and spacing; leave bald gaps (6–10 % of a growth line); long-tailed
  lengths for hanging things (`tailLen`). Hero shapes stay shapes: lollipop trees, box machines, ruled 45° beams and
  stacked discs read as primitives.
- **Pick the shape tool by what the subject is made of.** Round parts (tree lines, hedges, clouds, crowds, foam):
  `scallopLine`. Pointed parts from one root (grass, strap leaves, feathers, flames, splashes): `bladeFan`. Many small
  parts (ivy, scales, shingles, gravel): `markMass`. Soft noise masses (`puffMass`, `crownBand`) read as bubbles for
  these; `ridgeline` at tree-line frequency reads as a sawtooth.
- **No repetition.** A repeated silhouette is spotted at once (template correlation ≥ 0.8 reads as copy-paste): one set
  piece per screen and plane, no kind twice in a row, no stretch of a mid plane wider than about half the short side left empty.
- **Built surfaces read straighter than organic ones.** Masonry and timber need chipped edges, hanging growth, thread
  marks and clutter to break the ruled lines; a coating (plaster, paint, snow) fails block by block along joints
  (`blockBreak`), never along a smooth noise contour.
- **A fine-grid subject is busy by nature** (a glass roof measured local contrast 0.35 vs 0.14 on calm references):
  vary bar tone with distance and haze, use lighter 1 px bars against bright sky, keep quiet zones elsewhere, and do
  not chase the calm numbers.
- **Silhouettes near strong lights need the darkest steps** (0–1): mid-step iron next to a point light turns brown.

The test still's two background planes (tone indices into a `Plate`, colours at flush):

```js
const farStage = { name: 'far', paint(ctx) {
  const P = new Plate(ctx.layers.far.w, ctx.layers.far.h);
  ridgeline(P, { base: 0.42, amp: 0.16, tone: 1, lit: 2, seed: 3 });  // one landform, lit flank = tone 2
  P.flush(ctx.layers.far.brush({ z: Z.BG3, occ: 0 }), FAR);
} };
const midStage = { name: 'mid', paint(ctx) {
  const P = new Plate(ctx.layers.mid.w, ctx.layers.mid.h);
  scallopLine(P, { base: 0.62, rMin: 6, rMax: 16, tone: 2, lit: 3, seed: 4 }); // round parts: a tree line
  P.flush(ctx.layers.mid.brush({ z: Z.BG2, occ: 0 }), MID);
} };
```

## 10. Emissive accents

- **Few, small, bright, and real.** An accent is a handful of emissive px (`emis` byte, `occ: 0`: a light source never
  blocks light) from the emitter's own ramp, plus a real light at its position with a radius 2–4× the accent. Exactly
  one accent per creature reads best.
- **The engine makes the glow.** Presence in the air = bloom of the emitter's own px (`bloom.glow` gain ≤ 2, radius
  7–10). Never draw halo discs, flares or glow rings (on far layers they slide; on the play plane they read as soap
  bubbles). A correct halo lifts its surroundings by +0.02–0.03 luma over 2–3 px. A tiny emitter in front of a
  one-tone plane still gets a flat disc one palette step bright (a 3×5 px flame over flat haze: a ~20 px disc;
  `bloom.emissive` 0.2 only shrank it): set small emitters against textured surfaces, where the step breaks up.
- **Tiny far emitters stay dim.** A 1–2 px star or far window at `emis` 220 blooms into an ~11 px disc; at `emis` ≤ ~60,
  or as plain albedo on the sky layer, it stays 2 px (`light.md` §15). Only the few emitters that should glow get more.
- **Cores stay under white.** `emissiveGain` 0.25–0.5 so the core does not sit on the palette's hottest entry; a flame
  needs ≥ 30–40 px at luma ≥ 0.70 to read as a flame (7 px reads as a speck).
- **Contrast of hue, chosen per brief.** An accent reads when it is ≥ 40° of hue from the scene's dominant light. A
  warm accent in a cool scene is ONE option; a cool accent in a warm scene, or two accents of different hue each
  lighting their own area, are just as valid.
- **Flicker the shape, not the light.** Cast-light flicker re-snaps whole walls every frame (one loop: 5.6 % of the
  frame changing per frame from four lamps). Keep the light's GI level constant (`emisGI`), flicker the flame's px, and
  if the cast light must move, keep a smooth swing within ±5 % or step it (a few levels per second, ≤ ±10 %).

```js
function paintDoor(pb, x, y, w, h) {  // y = the sill line, layer px
  pb.brush({ z: Z.WALL - 0.01, occ: 0, emis: 110 });
  pb.rect(x, y - h, w, h, LAMP[2]);
  pb.rect(x + 3, y - h + 3, w - 6, h - 3, LAMP[3]);  // the hot core one step up, inset
  pb.brush({ emis: 0 });
}
// per frame, in render(r): the accent is also a light
const doorLight = (r, x, y) => r.addLight({ x, y, color: hexToLinear(LAMP[2]), intensity: 1.2, radius: 80, kind: 'point' });
```

## 11. Depth: layers, fog, value compression

- **Depth is layers at distinct z** (the bands, their bytes and parallax: `scenes.md` §2; `framework.md` §6).
  Anything painted at z ≥ 0.97 is sky: unlit, unfogged, exact colours. Planes stacked inside the play band need
  ≥ 3 depth bytes between them for depth-offset shadows.
- **Atmospheric perspective by numbers.** Fog share ~24 / 48 / 70 % at BG1 / BG2 / BG3 (env.fog defaults). Fog is
  applied behind the play plane only (`fog.start` 0.46–0.6).
- **Each plane farther = fewer tones, closer to the haze, smaller detail.** Far planes carry 2–4 tones ≥ 0.15 albedo
  luma apart (closer ones merge after fog + snap). `planeTones(ramp, z, haze, n)` picks them; use it OR heavy fog at
  full strength, not both (they add up). Shrink features with distance (`detail` < 1 in the backdrop generators).
- **Planes are composed with the light openings**: far plane inside the opening, mid plane on its rim
  (`carveOpening`), framing ink at the edges.
- **Parallax < 1 for every background layer**, even with a locked camera (`scenes.md` §3).

## 12. Motion style

- **Fixed 1/60 s step, whole-pixel results.** Interpolate the root only, round once, parts at integer offsets.
- **Small numbers at small sizes.** At an 18 px figure: bob 1 px (2 px reads as a hop), tail swing ±10°, a hood or head
  ≥ 7 px in every frame. Scale with height: these are 5 % of H per px.
- **No pops.** Per tick: silhouette width change ≤ 4 px, height change ≤ 3 px, ≤ 5 px of a prop appearing; a turn takes
  ~7 ticks through a narrowed view; urgent actions (strike, dash, hurt) may snap.
- **Never a statue.** Longest stretch without a changed px ≤ ~12 ticks for a living thing: 1 px breath every ~2.4 s,
  blinks, wind on chains. Secondary motion lags 80–120 ms with one overshoot (`createChain`, springs).
- **Environment sway is visible but small**: p50 ≈ 1.5 px, p90 ≈ 3.5 px; under 1 px reads as static.
- **The picture must not boil.** At rest ≤ 1 % of play-plane px change colour per 0.25 s, ≤ 0.2 % of the background.
  Behind the play plane nothing animates except slow, shape-preserving change; drifting noise through a snap crawls.
- **Films and loops**: every motion a pure function of `r.time` with whole cycles per loop (`cycle`, `wave`,
  `loopWind`, `loopParticles`), `env.loop` = the loop length. The test still with the flame below: t = 0 and t = 6
  differ without `env.loop` (the default light breath has a 4.2 s period), are byte-identical with `loop: 6`. Seam
  checks: `formats.md`. Actors that walk into or out of a loop: `loopPath` (`characters.md` §6.1); a camera that
  travels one way: `loopPan` (`scenes.md` §8.20).

A flame that flickers by whole px while its light stays still (constant GI from the body, the tip glows but casts
nothing):

```js
import { makeStyle, wave } from './engine/pixelcore.js';

const S_FLAME = makeStyle({ z: Z.PROP, occ: 0, emis: 120, emisGI: 170, outline: null, shade: 'flat' });
const S_TIP = makeStyle({ z: Z.PROP, occ: 0, emis: 120, emisGI: 0, outline: null, shade: 'flat' });
function drawFlame(r, x, y, T = 6) {  // (x, y) = flame base, world px; T = loop length (s)
  const tip = Math.max(0, Math.round(1 + wave(r.time, T, 7) + 0.6 * wave(r.time, T, 13, 0.3)));  // 0–2 px
  r.batch.style(S_FLAME); r.batch.rect(x - 1, y - 4, 3, 4, LAMP[2]);
  if (tip) { r.batch.style(S_TIP); r.batch.rect(x - 1, y - 4 - tip, 2, tip, LAMP[3]); }
}
```

## 13. Anti-defaults: what not to reach for

These are defaults to avoid **when the brief leaves the choice to you**. They are what a model reaches for when a
brief says "pixel art", or the look of the frames this engine was first built for (see `gallery.md`). When the brief
asks for one (a cosy room, a lantern, a chest of items, a sunset), it is the subject, not a cliché: build it as well
as anything else, with the same light, forms and figures, and spend no time arguing with this list.

**Generic pixel-art clichés**
- A 1 px black outline round every object and tile; pillow shading; a painted top-left highlight on every sprite.
- Smooth radial gradients, airbrushed glows, lens flares, vignettes, soft drop shadows, glow discs round every light.
- CRT scanlines, chromatic aberration, film grain, screen-space "retro" filters.
- Mixed pixel sizes: upscaled sprites, rotated bitmaps with jaggies, half-pixel offsets, text that is not on the grid.
- Per-pixel random noise on every surface; full-surface ordered-dither gradients (checker fields).
- A visible tile grid of identical tiles; stamped copies of the same tree / rock / house; perfect symmetry; the subject
  dead centre with empty bands round it.
- Fixed retro-console palettes (16 colours, pure black and pure white) or rainbow-saturated palettes.
- The "default cool subjects": purple–pink synthwave sunset with a striped sun and palms, neon-rain cyberpunk alley,
  glowing-mushroom forest, cozy cottage with fireflies, knight / slime / treasure chest, chibi big-head characters.
- God rays, floating dust and fireflies in every scene as decoration rather than as a light story.

**Motifs of the frames this engine was first built for** (fine on request, never as a starting point)
- A small hooded or cloaked figure with a single glowing eye, a hooked staff or a lantern.
- Olive / yellow-green daylight haze over overgrown industrial ruins: girders, cranes, cables, moss caps on rusted
  beams, crows on wires, boilers, water towers.
- A blue-green cave with one warm flame or hanging lantern, cyan glowing plants and mushrooms, giant root arches.
- Lamp posts or lanterns that the player lights as the core verb; lanterns hanging on chains.
- A large multi-legged machine creature with a furnace on its back overgrown with moss.
- Dark maroon UI panels with notched corners; an invented glyph script on signs.
- A near-black fringe of hanging strands along the top of every frame.

The gallery's other works (the two made-with-engine loops and the generated scenes) are examples of range, not
subjects to repeat either.

**What the quickest call makes** (true for any subject; each has a row in `round.mjs` or a view that shows it:
`checks.md` §1)

| never | why it fails | reach for instead | what shows it |
|---|---|---|---|
| **rows of one repeated shape**: equal scallops, a comb of identical crests, stamped copies on a shared baseline | the eye reads the pattern before the subject, and a frame can be mostly pattern while every tone check passes | a recipe drawn anew per instance (`stampSet`, checked by `objectSpread`); a receding field (`fieldOn`: sizes in clear bands, far to near); masses of clearly unequal size that overlap, small ones in the gaps, no straight seam (`massRecipe`; the heap painters `heapRow` and `heapFloor` are presets of the same idea) | `repetition %`; `refkit.mjs objects` |
| **a facet mosaic on a dome**: ring × sector normals on any round form bigger than a small ball | the palette snap gives each cell its own tone: a low-poly ball | bands that follow the form, one normal per band (`formRound({ bands })`, `bandNormal`) | the `normal` view |
| **a rim that is an outline**: a line rim on everything, thin members and the framing ink included | a pale stroke round every post and lattice; a lit edge is a plane, never a stroke | the rim as a LIT PLANE: `rim: { plane: true }`, 2 px where a big mass faces the key, nothing on thin members or the frame; `bakeRim({ plane: true })` behind the play plane | 4× crops |
| **a large mass that never moves** (any plane over a tenth of the frame) | one small mover crossing a dead third still counts tiles; the mass itself is a backdrop | its own surface moves under a shared field: a warp, or rows that slide past each other (`createWarp`, `createRowDrift`), marks one step lighter than what they sit on, a shadow that crosses it | `motion by area` (STILL MASS) |
| **far buildings as pale lit boxes**, and any far built mass with no darks | under a day haze a far band loses every dark and turns to card | marked darks that survive distance: openings at the ramp's lowest step (a `keep` part of the recipe; `wallOpenings` on the wall preset), a shade under every overhang, `fog.keepShade` to hold them under the haze | `far band` |
| **a key that moves in the numbers only**: a faint cookie whose light view is the same seconds apart | contrast under one palette step on most materials; nothing on the planes behind | cloud shadow in whole steps: `sun.cookie { kind: 'cloud', contrast: .3–.45 }`, with `far` on the planes behind, each in its own layer px | `key motion` (KEY STILL) |
| **a natural face as noise mottle**; **framing ink as one flat cut-out**; **a bystander who only stands** | square patches of slightly different tone; a silhouette with nothing inside it; a prop with a face | marks that follow the mass's structure (`formFacet`, `formRelief`, strata in `u, v`; `cliffFace` is a preset); unlit ink in two or three tones with interior marks (`unlit: true`; `scenes.md` §8.10); one action per named figure (`characters.md` §6.4) | look; `figures / clip` |

## 14. From the user's prompt and references to style decisions

The decisions and their order are the frame spec (SKILL.md, The frame spec; the pass that fills it:
`references/translate.md` §3). Open it with a light story in one sentence: where light enters, its one or two
colours, what stays dark, what moves, and whether the scene is OPEN (sky or background visible) or CLOSED (a back
wall everywhere). From a reference, the palette is anchors, not loose colours: `refkit.mjs palette ref.png --n 32
--accents 4` (k-means in Oklab, grouped into ramps), then `rampFrom` on those anchors.

How brief words become numbers:

| the user says | decide |
|---|---|
| "cozy", "warm", "inviting" | warm key or lamp pools on mid-tone albedo; fill low but not black; saturation p50 ≈ 0.35–0.45; small bright accents |
| "moody", "dark", "lonely" | CLOSED or night; fill 0.05–0.12; darkness map + pools; three dark tones; 1–2 accents |
| "misty", "dreamy", "vast" | 3 background planes, fog toward 26 / 59 / 79 %; pale haze ramp; contrast only in the mid plane |
| "crisp", "sunny", "noon" | sun 1.1–1.6 mostly downward; hard cast shadows; fill 0.15–0.25; light haze |
| "retro", "8-bit", "chunky" | a smaller canvas (320×180, a 200×200 square), not fewer palette colours or outlines |
| "detailed", "busy", "lush" | a larger internal size (a short side of 360 or more); more clusters in the mid plane, never in the haze; keep 30 % calm |
| "cinematic", "wide" | a wide frame (21:9), or 16:9 letterboxed by framing ink; strong value planes |
| "loop", "GIF", "wallpaper" | locked camera, `env.loop`, every motion `f(t mod T)`; flicker stepped or tiny |
| a named palette ("pastel", "earthy", "neon") | hue bands of the ramps and the emitters; value structure stays the style's |

When the user gives references, each is the authority for what it was given for (`references/translate.md` §2) and
is measured, never traced (`references.md` §2: grid, native size, palette, value layout). Downsample a photo or a
painting to your internal size and `refkit.mjs quantize` it to your palette: what survives there is what the style
can carry. Several references that disagree: one wins per aspect, and `look.mjs` notes metrics whose references
differ by more than 2×.

## 15. Checklist before you show a frame

SKILL.md (Check the frame) and `checks.md` §1, §11; then read the frame against §13 and §16.

## 16. Common misses, and the fix for each

These are the commonest misses. Each one reads at once beside an engine render. Look
for them in every round sheet (`round.mjs`): the 4× crops of the busiest and the calmest places are where they show.

| the frame shows | why it happens | the fix | where |
|---|---|---|---|
| **tone patches as round blobs ("camouflage")** on a wall, a facade, a floor, a cliff | patches cut from a free noise threshold are round whatever the surface is made of; a lamp's bands then wobble round them | patches are unions of the surface's own units: `textureStep` (aligned to courses by default, `align: 'cols'` for vertical structure, `{ block: cell }` for blocks), `patchStep` stretched along courses, `blockNormal` per block; a coating breaks block by block (`blockBreak`); few, large, aligned patches | `light.md` §13, §9 here |
| **a big flat plane**: a wall, cliff, hull or ground strip as one tone with marks painted on | flat normals, so the key lifts it evenly; a high sun and depth fog erase what relief there is | mask → `maskSurface` → three-scale silhouette → `reliefNormals` with `ledges` (lit tops, shade under lips) → `shadeNormals` under overhangs; domes, columns, pipes and boxes take `shapeNormals`; under a high sun `sun.face` below 1 and `fog.form` so far planes keep their form; check the `light` view alone | `light.md` §12, §16, noon recipe §4 |
| **calm areas with nothing in them**: open sky, water, a plain far plane or a dark front as flat bands or one fill | "calm" read as "empty"; a slow gradient spread into wide checker seams | 2–3 large soft shapes with narrow seams (`softField`), lines that follow the surface (`streakField`), distant silhouettes a step off the haze, moving light (`fx.shimmer`, `fx.caustic`); dark areas keep 2–3 tones; judge with `look.mjs --calm` (`calmSteps` ≥ 3) | `scenes.md` §8.21–8.22, §4 here |
| **crude figures**: capsule bodies with stick arms and no hands, one tone per part, a loaf for an animal; or a figure under the size guidance | the figure was hand-built from primitives because the rig looked long, or sized by eye | copy a body plan first (`createBiped`, `createQuadruped`; a work loop from `createKeyLoop`; `drawTiny` for 6–14 px figures), size it from §2, check each with `figureCheck` at 1× | `characters.md` §0–§0.6, §1 |
| **framing ink as round blobs, or as one flat bar**: bubbles along an edge; a band of near-black with nothing in it | a dark-plane number was chased with the quickest shape; everything nearer than `env.frame`'s z is flattened to one value | shaped masses that catch light (`frameRock`, `frameMember`, `frameRail`, `frameLeaves`) on layers at z 0.2–0.26, anchored at the frame's corners and ends, out of the action band, a break every tenth to sixth of the short side; or ink in two or three unlit tones (§4) | `scenes.md` §8.10, §8.30, `light.md` §15 |
| **an overlay instead of light**: a shaft as additive triangles in front of the actors, a glow as rings, a pool painted on | the engine light showed a hot core or discs, so it was replaced by drawing | a landing light (`addLight({ soft: true, aspect })`) for light from an opening; a soft beam (plume with `turn: 'axis'`) behind the actors; panels baked as geometry (`stampPanel`) so the scene lights them | `light.md` §7, `scenes.md` §8.18, `formats.md` §7 |
| **far planes washed to pale boxes in daylight**; a shaded band flattened to one value | fog tuned for dim scenes; normals turned away from the key to shade part of a band | the high-key daylight recipe (`fog.hue`, `fog.form`, each far plane its own hue a step off the haze); key shade with `castKeyShade` / `paintKeyShade` | `light.md` §4, §12, `scenes.md` §8.24 |
| **a flash that boils the whole frame**; steam that turns to grey film | an intensity swing feeds the GI everywhere; a lit alpha volume darkens what it covers | a steady light plus a flash part with `gi: 0`; vapour `lit: true` with `absorb` .2–.4 | `light.md` §8, `scenes.md` §8.18 |
| **lone px over 1 % of the frame** (the lone-px look item: every round measures it, for every kind); busy speckle in the detail plane | single px and 1 px marks, a dithered pool, thin parts that occlude a lamp | clusters ≥ 2 px with quiet gaps (`markMass`, `scallopLine`, `bladeFan`) and connected lines; `lights.dither` .02 at most; thin parts `occ: 0`; `look.mjs --maps` shows the isolated px | §3, §8, §9 |
| a veil or smoke over a saturated sky turning grey or mauve | the alpha mix of two far-apart hues lands on a grey the palette snaps to | `fx.style({ blend: 'mix' })` with `veilTones(…, 'mix')`; for engine shafts and fog, `airRamps` | `scenes.md` §8.18, `light.md` §14 |
| a time change faked by one darkening rect | the baked sky and windows cannot change on their own | tone-index plates and `createToneClock` for the sky; `createEmitterSwitch` for windows that light one by one | `scenes.md` §8.23, `light.md` §17 |
| a hard black cone behind a figure next to a lamp | the figure was drawn as a light blocker (`occ 255`) | figures stay `occ: 0` with `contactShadow` / `wallShadow`; `lights.shadowMin` lifts the floor of every cast shadow | `characters.md` §18, `light.md` §4 |
| **hard star-shaped cores** round lamps on a wall, pools that light only a thin band | the back wall was painted as a solid (`occ 255`, the play layer's default), so every light sits inside a blocker | back walls, building fronts and furniture take `occ 0`; only ground and real solids block; the round prints "light(s) inside a play-plane occluder" | `light.md` §4 Interior, §2 |
| **the key lamp vanishes** after one more fill light | more lights than the budget: the renderer fades the ones furthest from the view centre | `addLight({ important: true, name })` on the key; merge strings of small lamps into a few lights; the round prints how many were faded | `light.md` §2 |
| **grey or violet rings and discs** round small lamps, lit windows and bright openings | glow added over a dark surface lands between ramps and snaps to a neutral grey | glow lands on the wall by default (`bloom.land`); if a disc remains: `halo 0`, radius 5–8, emissive 90–130, no neutral grey ramp in the palette | `light.md` §7, §10 |
| **a fog band as one flat mid tone**; a moon chopped into pieces by trees and veil dither | fog faked with a flat veil; a disc left behind clutter at the same value | a shaped fog bank (`fogBank`), fog that changes in play through the env blend; haze painted into the disc, things in front as clean dark shapes 2+ steps off it | `scenes.md` §8.11, §8.9, `light.md` §17 |
| **the same thing again and again** | one recipe copied with a new x | per-instance knobs (`varySet`, `stampSet`): the outline's kind first, then size; never two equal silhouettes in view | `scenes.md` §8.28, `surfaces.md` §8 |
| **a room from a photo flattened into frontal planes**; props as 1 px outlines and flat fills | no perspective stage; small props drawn as lines | the one-point stage (`createRoom`, `paintRoom`, props placed by `rowZ` / `rowK`); props ≥ 2 px thick with `shapeNormals`, a lit top edge and a contact shadow | `scenes.md` §8.27, `light.md` §16 |
| **a non-human character on a human body**: an animal head on a biped, a machine or bird with human legs | the biped was the only body plan opened | pick the body from the table at the top of `characters.md` §0: `createPlan` for squat, stilt-legged, many-legged and mechanical bodies; an upright animal is `createBiped` + `drawHead` | `characters.md` §0, §0.7 |
| **front and back views that are the side view squeezed narrow** | a turn that only scales width | real views from `pose.yaw` (front: both eyes and legs; back: no face); `turnaroundView` for the view set; `sheetEnv()` so no ghost shadow lands on the backdrop | `characters.md` §19 |
| **a one-time event that resets at the loop seam** (lights all go out, then cascade on) | the event was keyed to the loop's start | a rolling relight (`staggerOn`), the event and its reverse inside the loop (`loopSpan`), or the reset hidden behind an occluder | `scenes.md` §8.29 |
| **stopping with a third of the budget left, or idling to the 80 % mark** | the first version felt finished, the last rounds were reverts, or ideas ran out | hand over only through `round.mjs --handover`: before the capture mark it is refused with what is open, and "it works" releases nothing. Work the first open item; a lever that does not apply is `--done <lever> --na "why"`; to stop early all the same, `--handover --early "why"` (the user's words when they asked for speed) | `process.md` §1, §9.1 |
