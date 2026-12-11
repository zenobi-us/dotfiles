# References: get them, make them, measure them

**Read this when:** the user brought pictures or clips and you must measure them; you have an image or video
generator and want a target or a motion reference; you need to know what to ignore in a generated picture.

**No reference image is required.** With words alone the plan and the frame spec are the target
(`references/translate.md`, which also says what each kind of input is the authority for). This file is the
tooling round that method: measuring a reference into numbers, making one with a generator when a long budget
allows, motion references from video, and the list of defects not to copy. Paths are relative to the skill folder; commands assume `S=<skill folder>`.

## Contents
1. [What each reference is the authority for](#1-what-each-reference-is-the-authority-for)
2. [Measure a reference into numbers](#2-measure-a-reference-into-numbers)
3. [With an image or video generator](#3-with-an-image-or-video-generator)
4. [Motion references from video](#4-motion-references-from-video)
5. [Without a generator](#5-without-a-generator)
6. [The ignore list](#6-the-ignore-list)

## 1. What each reference is the authority for

The table of inputs (words, a photo or painting, pixel art, a sketch, the user's own game, a clip, a generated
picture), what each is the authority for, what you supply and the traps is in `references/translate.md` (What each
input is the authority for), with the order that settles a disagreement: the user's words, their own game or style,
the reference picture, the laws, examples, metrics. Keep references in `ref/` with role names (`layout.png`,
`style.png`, `motion.mp4`) and a `ref/NOTES.md` saying which property each was given for: a rule that lives only in
your code and not in the notes gets lost.

## 2. Measure a reference into numbers

Builders hit numbers, not adjectives. For each reference, record these:

1. **Pixel grid.** Generated and upscaled art is rarely on an integer grid.
   ```sh
   node $S/scripts/refkit.mjs grid ref/a.png  # BEST: scale 4.30 -> native ~320x179, confidence
   node $S/scripts/refkit.mjs downsample ref/a.png ref/a_native.png --scale 4.3 --mode mode --offset auto
   ```
   Confidence reads `strong` (lattice strength ≥ .45, SNR ≥ 6): use it. `moderate`: check 100 % crops. `weak`/`none`:
   copy proportions, not pixels. Small text does not survive the snap (CLOSE became CLDSE), so keep the original
   for UI lettering.
2. **Scale.** Measure the actor's (or a known object's) height in native px. Then divide every other size by it.
   Generated scenes draw actors 1.4–2× too big and enlarge props with them. A prop read straight off a concept at
   42×56 px is really about 24×40.
3. **Palette.** k-means in Oklab, grouped into ramps dark → light:
   ```sh
   node $S/scripts/refkit.mjs palette ref/a.png --n 32 --accents 4 --out ref/palette.json --swatch ref/palette.png
   ```
   `--accents 4` keeps small distinct colours, such as glows or a UI red, that share-weighted k-means drops. Use the
   ramps directly in the page (runs against the shipped engine; `ramps` is `refkit`'s grouping):
   ```js
   const ref = await (await fetch('ref/palette.json')).json();  // refkit palette --out ref/palette.json
   const hex = (/** @type {string} */ h) => parseInt(h.slice(1), 16);
   const ramps = ref.ramps.map((/** @type {any} */ r) => r.colors.map(hex));  // each ramp is sorted dark -> light
   registerPalette('ref', buildPalette({ ramps }));
   ```
   The palette follows the reference's share: right for the hue family, coarse for a big mid-tone wall (2–3
   usable steps). Better: take hand-picked anchors per material from these ramps and fill the steps with
   `rampFrom(anchors, steps)`, then add the light × material mix ramps (`style.md`). Check the fit by snapping the
   reference to your palette (`checks.md` §3).
4. **Value layout and light.** Record the per-cell lightness grid, value planes and style bands:
   ```sh
   node $S/scripts/refkit.mjs stats ref/a.png --cols 16 --rows 9  # where the light is, as numbers
   node $S/scripts/look.mjs ref/a_native.png --no-fail  # value planes, contrast, flat share, hue entropy
   ```
   Note where light pools sit, how many flat steps a pool has, how far apart pools are, and how dark the frame is
   compared with the room.
5. **Notes.** For every reference write three lists in `ref/NOTES.md`: **numbers** (sizes, palette, planes),
   **rules this reference fixes** ("glows are 2–3 flat rings", "foreground is one flat ink"), and **ignore**
   (§6).

A good light-measuring trick: generate or paint the same frame unlit and lit, pixel-registered, and diff them.
The difference is the light alone. Fit its falloff, for example ΔR ≈ 120·e^(−d/55 px), and use that for the
lamp's radius and steps.

**Look at it at the same scale.** The two refkit commands you will use most, with their real argument order (the
output comes before the inputs for `sheet`, after the input for `crop`):

```sh
node $S/scripts/refkit.mjs crop shots/v07/a.png shots/v07/a_door.png 200 120 160 90 --scale 4  # <img> <out> x y w h
node $S/scripts/refkit.mjs sheet shots/cmp.png ref/anchor_native.png shots/v07/a.png --scale 2 --labels  # <out> <img...>
```

| sheet sizing | cell | use |
|---|---|---|
| (none) | 320×180 | thumbnails; a 640×360 frame is shrunk to half: do not judge pixels on it |
| `--scale N` | the first image × N | side-by-side at the same pixel scale (resize the reference to native first) |
| `--width W` | from W, the columns and the first image's aspect | one sheet that fits a screen |
| `--cell WxH` | exactly that | mixed sizes; whole-number upscale only when the cell is ≥ 2× the image |

The command prints the cell it used.

## 3. With an image or video generator

Any MCP or API that runs image and video models works; the fal MCP is one. Model ids change. Ask the tool
(`recommend_model`, `search_models`) for the current pick of each kind:

| kind | use for | what worked |
|---|---|---|
| image edit that takes several reference images | style-locked stills, sheets, UI screens, scene concepts | `google/nano-banana-2.1/edit`: every gallery image under `assets/gallery/generated/` was made with it |
| image-to-video | motion references from a still | a locked-camera environment model for sway, flicker and particles; a character model for actions, which drifts on design |
| music / sound effects | scores, ambience, sfx | `sound.md` |

### 3.1 Attach style examples as STYLE-ONLY image inputs

Words alone drift off style. "Pixel art" pulls in the model's average pixel art: soft glows, airbrushed gradients,
the wrong pixel size. Always attach images that show the style, and say they are for style only:
- **Use 4× nearest crops, not whole frames.** Take 320×180 crops of engine renders, enlarged 4× with nearest
  neighbour to 1280×720. Use your own renders or `assets/gallery/source/` and `assets/gallery/made-with-engine/`.
  With whole 2× frames, 5 of 12 first-pass images came out soft (grid weak, 2.1–2.9 px). With 4× crops, every
  second-pass image locked to a 4.3 px grid (strength .72–.82).
  ```sh
  node $S/scripts/refkit.mjs crop $S/assets/gallery/made-with-engine/clocktower-interior-dusk.png ref/style-a.png 160 120 320 180 --scale 4
  ```
  Pick crops that show light, edges and texture but no text, symbols or strongly recognisable subject. Models copy
  those too. Use 2–3 crops of different moods so no single subject dominates.
- **State the input order:** image 1 = the master style reference; then a locked sheet or concept; then the
  specific guide (a kit, a room for its darkness). Up to 5–6 inputs worked when the order was spelled out.
- **Upload with neutral file names** (`style-a.png`). Never put the user's name, project or paths into uploads or
  prompts.
- **Settings that worked:** resolution 1K, png, one image per request, a fixed seed. 16:9, 4:3, 3:2, 1:1 and 9:16
  all locked to a grid. 21:9 never did in three tries: generate 16:9 and crop.
- **Match the reference's pixel density to the project's internal size.** A coarser reference makes a coarser
  game: builders match its pixel size. Density follows the style input and the wording, not the output size: 4×
  crops of 320×180 give about 320 art px across at any output size, and a layout image on a coarser grid wins over
  every style input. For 640 across, attach ONE whole 640×360 engine frame ×4 with "Use the attached image as the
  exact style reference: same detailed pixel-art rendering, pixel density and palette discipline." at 2K, and check
  that `refkit grid` reads about 4.3 px (8.6 means ~320). The template below is the 320×180 recipe. To keep a
  composition that exists only on a coarser grid, use §3.3.

Prompt template. Keep the style paragraph identical in every request; only the second paragraph changes.

```text
The attached images are STYLE REFERENCES ONLY (crops of a low-resolution game frame, enlarged with
nearest-neighbour). Copy only how they are rendered: chunky pixel art in which every art pixel is an exact square
block of one flat colour, the whole image drawn at one quarter of the output size and enlarged 4x, so the pixel size
is identical everywhere; hard stair-stepped edges, no anti-aliasing, no blur, no smooth gradients, no airbrushed
glows (glows and light falloff are drawn as 2 to 4 flat stepped bands or a sparse ordered dither); a restrained
palette of short hue-shifted ramps; light that behaves like computed lighting (pools of light on the surfaces
around each emitter, fading with distance; rim light on edges; haze between depth layers); layered parallax depth
with a near-black silhouette foreground fringe; a few small bright emissive accents. Do NOT copy their subject,
layout, props, plants, architecture or colours.

NEW SCENE: <camera: side view / isometric 2:1 / poster>. <subject and layout, big shapes first>. <light sources:
each one, its colour, what it lights>. <background: N flat depth layers fading into <colour> haze>. <foreground:
dark silhouettes of …>. <actor: about 1/N of the frame height>. Palette: <hue families, the one accent>.
No text, no letters, no UI, no logos.
```

For a still that is a sheet (character turnaround, prop kit, UI kit), use a flat neutral background with its hex.
Ask for orthographic views at identical scale, a caption under every element, a TRUE SIZE strip (the sprite at
1×/4×/8×) and 8 palette swatches. Write invariants in CAPS and repeat them ("THREE buttons, never four").

### 3.2 Candidates and the lock

1. **Two candidates per subject in one request**, with different seeds. Write a verdict for each, with the reason.
2. **Check each one before judging taste:**
   - `refkit grid`: it must be strong or moderate;
   - LOOK at 100 % and 2× crops;
   - snap the keeper to its native grid (§2, step 1).
3. **Refine by numbered corrections only:** "Redraw image 2 keeping X exactly the same, with only these
   corrections: 1. … 2. …". If a refinement ignores its corrections, reroll from the other candidate instead of
   pushing.
4. **Lock it:** copy it to `ref/locked/`. Add an entry to `ref/LOCKED.md`:
   - local path, and the hosted URL if the tool gives one, so the image can be the next request's input;
   - prompt and seed;
   - why this take;
   - the rules it fixes;
   - known deviations to ignore.
   Local fixes are allowed and recorded. For example, paint out a wrong detail, re-upload, and make that the input.
5. **Locked images become inputs** for every later generation, so the set descends from images already chosen.
6. **Review contact sheets, not raw tool replies.** Generator replies are large. Sheet the candidates:
   `node $S/scripts/refkit.mjs sheet ref/cands.png ref/cand/*.png --labels --cols 4`.
7. **Measure the locked set** (§2) before building. Generate one step ahead of the build, not everything up front.

## 4. Motion references from video

- **Stage frame first** (image edit): a flat uniform background with its hex, one straight ground strip at 72–82 %
  of the height, and the subject centred at ~30 % of the frame height. "No text, no UI, no other objects, no light
  rays, no vignette, no particles, no drop shadow." Make variants as edits of the stage, adding one prop each, so
  every clip shares scale. They still came out 15–25 % smaller; measure each one.
- **Video prompt skeleton:**
  ```text
  2D side-view pixel-art sprite animation, <action>. <beat by beat: anticipation, action, recovery>. Static
  locked-off camera, no zoom, no pan, the camera does not follow the character. The background stays a flat plain
  <colour>, the ground strip stays in place, no new objects, no text. The character keeps exactly the same design,
  size and colours throughout. Retro pixel art, flat colours, crisp pixels.
  ```
  Cycles (run, fly, swim): ask for it "on a treadmill", so the subject stays centred and the cycle repeats to the
  pixel. Environment clips: "Fixed static camera, locked-off tripod shot … Everything keeps its exact shape,
  position and pixel-art look". Negative prompt: "camera movement, zoom, pan, dolly, parallax, new objects, new
  lights, morphing, character disappearing, blur, smooth shading, 3d render, realistic, lens flare".
- **Turn the clip into numbers:**
  ```sh
  node $S/scripts/refkit.mjs frames ref/clip.mp4 ref/clip_frames --fps 12 --scale 640:-1 --neighbor --sheet ref/clip_sheet.png --cols 8
  ```
  Read from the sheet:
  - phase order;
  - which frames are held;
  - amplitude relative to body height;
  - how much trailing parts (cloth, hair, tails) lag, in frames.
  Write one "use" line per clip, for example "anticipation 0.15 s, strike 2 frames, overshoot 1".
- **Never copy absolute speed.** Models animate on held poses (2–4 identical source frames) and stretch
  anticipation and recovery. Compress travel and anticipation to 0.6–0.8×; keep recovery at about 1×. Gameplay
  numbers win (`characters.md`).
- **Video takes liberties.** Props scroll in, a wind-up turns to 3/4 view, a pole lengthens mid-swing, "locked"
  cameras pan, and counts drift (tendrils, ears). Check every frame against the locked design.

## 5. Without a generator

Most jobs have no generator, and none is needed: do not look for a substitute picture.
- **The plan is the target** (`references/translate.md` §7): describe it in the frame spec as if you had measured
  it (value range per plane, ramps per material and emitter, the light story, the haze share per plane, what is
  calm and what is detailed). The blockout is the sketch: look at it small, sweep the light (`shot.mjs --vary`) and
  repeat until the masses and values are right, then add detail.
- **A style anchor is optional** (`gallery.md` §2): measure it like any reference (§2) and take its light behaviour,
  value planes, pixel density and edge quality, never its subject or colours. Images under `generated/` are model
  output, not engine renders.

## 6. The ignore list

These drift in generated (and many hand-made) references. List the ones that apply next to every locked
reference, so builders do not copy defects:
- **scale:** actors and props 1.4–2× too big; kits with no common scale;
- **identity:** a second eye, a face turning to camera, counts that change (sockets, mouths, limbs, tendrils);
- **pixel grid:** not grid-aligned (≈ 3.6–4.3 source px per art px, varying across the image). Copy proportions,
  not pixels;
- **crushed blacks:** generated darks sit at almost pure black (every channel ≤ 14 of 255). Keep the tint and lift
  to your palette's ink;
- **JPEG-soft or blended colours:** take ramps from flat interiors of shapes, not from edges;
- **geometry the planes cannot stage** (half in perspective and half face-on, two eye lines: re-stage them,
  `references/translate.md` §5) and **duplicated objects**;
- **text and fonts:** specimens are not grid-exact. Use them for letterforms only and build a true bitmap font
  (`ui/font.js`);
- **light painted as soft airbrush glows:** the engine computes light. Take only where light falls and how many
  flat steps it has;
- **video:** absolute speed, camera drift, props scrolling in, design changes mid-clip (§4).
