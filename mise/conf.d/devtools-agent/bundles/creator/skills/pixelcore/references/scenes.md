# Scenes: planes, the baker, the paint kit, worked build blocks

**Read this when:** you set up the planes of a frame (layers, depth bands, parallax, haze per plane) or the bake; you
need the layer or brush API that a primitive sits on; a far plane is as dark or as busy as a near one; you want a
block to paste on the bench to see one mechanism working (framing, haze, an emitter, a soft volume, a loop event).

This file is the PLANE family in depth (§1–§5), the named paint kit (§6), a one-page bench (§7) and worked build
blocks (§8). The model, the table that chooses primitives by a thing's properties and the surface primitives are in
`references/primitives.md` and `references/surfaces.md`: reach for those first. The painters of §6 and the blocks of
§8 are presets and WORKED EXAMPLES, each written on one subject at one frame size. Read them for the mechanism,
never as the way to draw that subject and never as a list of what a scene contains. Px numbers in them are as at a
360 px short side (`S.px(n)` gives them at your frame; places are better written `S.fx(f)`, `S.fy(f)`). Light:
`references/light.md`; motion: `references/motion.md`; the engine and app API: `references/framework.md`.

**Contents:** [1 Model](#1-the-model) · [2 Layers, depth](#2-layers-and-depth-bands) (the layer stack §2.1, depth and
light across layers §2.2) ·
[3 Parallax](#3-parallax-and-placement) · [4 Baker](#4-the-baker) · [5 Grid, surface fields](#5-grid-and-surface-fields) ·
[6 Paint kit](#6-the-paint-kit-brush-by-brush) · [7 Bench](#7-the-bench) ·
[8 Worked build blocks](#8-worked-build-blocks-examples-not-a-menu) (planes §8.7–8.11, emitters §8.12, particles and
layer px §8.13–8.14, a liquid surface §8.15, soft volumes §8.18, time and loops §8.19–8.23 and §8.29, high key §8.24,
contact shadows §8.25, feedback §8.26, a one-point stage §8.27, framing ink §8.30) · [9 Composition](#9-composition-games-vs-stills) ·
[10 Density](#10-detail-density-rules) · [11 Gotchas](#11-gotchas)

## 1. The model

- A scene = **baked layers** (static art, once) + **per-frame drawing** (what moves) + **light** (engine, per frame).
- A baked px holds: unlit albedo `0xRRGGBB` from your ramps, a depth byte, an occluder byte (blocks the 2D light),
  an emissive byte (glows, feeds bloom and GI) and a 2D normal. Nothing is lit at bake time.
- **Never paint light or shadow into albedo.** Paint material in mid-tones; form comes from depth steps, normals and
  the engine's light. A worn top at most 1–2 ramp steps over its body; no painted belly shadow.
- Shade by **whole ramp steps** only. A colour that is not a ramp entry snaps to something unrelated.
- Everything is seeded and a function of px position: same seed → byte-identical bake. Never `Math.random`.

## 2. Layers and depth bands

z runs 0 (nearest) … 1 (sky) and is stored as a byte, `round(z·255)` (1/255 ≈ 0.0039 per step; byte 0 = empty).
Default bands (`Z.*`, `PARALLAX.*`, from `assets/engine/gfx/depth.js`; build your own with `createDepthModel`):

| band | z | byte | parallax | what lives there | light it gets |
|---|---|---|---|---|---|
| NEAR / FORE | .06 / .14 | 15 / 36 | 1.25 / 1.10 | framing silhouettes / foreground dressing | z < .18 = framing band: `env.frame` (one flat ink) when set, else `fgLight` (.1) of the key |
| FRONT | .30 | 77 | 1 | front edge of the play band | full 2D light |
| HERO / ACTOR | .36 / .38 | 92 / 97 | 1 | main actor / other actors (Batch default) | full |
| SURFACE | .42 | 107 | 1 | walkable surfaces, terrain (PixelBuf default) | full, occludes |
| PROP | .46 | 117 | 1 | props on / against surfaces | full |
| WALL | .56 | 143 | 1 | back wall of the play band | last depth that casts / receives play light |
| BG1 / BG2 / BG3 | .68 / .80 / .92 | 173 / 204 / 235 | .75 / .5 / .25 | background planes | frozen, rigid; with a fog block 24 / 48 / 70 % fog |
| SKY | 1.0 | 255 | .05 | painted sky | unlit, unfogged |

- Give each layer its own nominal z, ≥ 0.045 apart (closer layers merge into one scroll class; the baker warns).
- Between bands, parallax is a step of z (`DEPTH.parallaxOf(z)`, which the sun and composite passes use to place a
  px in the world): z < .10 → 1.25, < .22 → 1.10, ≤ .62 → 1, < .74 → .75, < .86 → .5, < .96 → .25, then sky. Declare
  each layer's `parallax` as that step gives for its z: framing at z .2 moves at 1.1, at .24 with the play plane.
- Inside a layer, vary px z by up to ±0.03 for relief: caps and lips −4…−6 bytes (nearer: they cast contact shadow),
  mortar and recesses +1…+6 bytes. Depth-offset shadows need ≥ 3 bytes of gap.
- More planes than bands (a stack of machinery): write raw bytes, `pb.zb = 109` or Batch `styleZ(style, 109)`.
- Play band = `FRONT − 0.05` … `WALL`: only px in it occlude and emit into the 2D light. Beyond `WALL + 0.02` is
  "behind the play plane": constant, frozen light, and the rigid rule (`references/light.md`).
- Layer count: games 5–7 (sky, 2–3 backgrounds, play, 1–2 foreground); stills 4–6.

### 2.1 The layer stack

`layerStack` gives the LayerDefs, the depth model and one haze step per background plane from a few numbers, kept in
step with each other. Use it whenever a scene has more than the three default background bands, or its own haze.

```js
// stack: planes, haze and the light across them
const stack = layerStack({ planes: 4, near: 1, haze: { color: 0x9aa4b0, to: 0.7 } });  // bg1 … bg4, the play plane, fore
const P4 = stack.planes[3], far = stack.tone('bg4', ROCK[4]);  // P4.z, P4.parallax …; a bake colour pulled toward bg4's haze
const baked = bakeScene({ seed: 3, view: [640, 360], layers: stack.layers, stages: [
  { name: 'far', paint(ctx) { const L = ctx.layers.bg4; L.rect(0, 210, L.w, 150, far); } }] });  // the plane's plate
const env = stack.apply({  // adds fog { density, start, near, far, layers: { bg1, bg2 } }
  sun: { dir: [0.4, 0.9], color: [1, 0.86, 0.7], intensity: 1.2 },
  shafts: { mode: 'parallel', dir: [0.2, 1], color: [1, 0.9, 0.7], intensity: 0.3, ...stack.between('bg2', 'bg3') },
  rim: { plane: true, gain: 0.9 },  // the key on big play-plane masses where they face it
  areas: [{ x: 320, y: 250, w: 140, h: 90, shape: 'pool', color: WARM, gain: 0.6, falloff: 0.7, onMaterial: 0.6 }],
  dof: { strength: 0.5 },  // play band and foreground only
});
const sea = createPerspPlane({ horizonY: 210, baseY: 330, pFar: P4.parallax, pNear: 0.9, z: P4.z - 0.035,
  on: [P4.z - 0.03, P4.z + 0.03], marks: { kind: 'crest', count: 180, colors: [ROCK[6], ROCK[5]] }, view: [640, 360] });
// life.add(sea) (or sea.update + sea.drawAt); createApp({ …, rendererOptions: { depth: stack.depth } }); r.setEnvironment(env)
```

- `planes`: a count (bg1 … bgN, nearest first, 1 to 7: the renderer scrolls 7 parallax layers on their own) or
  `[{ name, depth | z, parallax, haze, color, detail }]`. z is spread over .68 … .92, at least 0.05 apart (closer
  throws). Parallax is a ramp of z in 1/16 steps, .75 at z .68 to .25 at z .92 (3 planes: .75 / .5 / .25; 4: .75 /
  .5625 / .4375 / .25; 5: .75 / .625 / .5 / .375 / .25): read it, never guess it. `stack.planes[i]` (nearest first)
  = `{ name, band, z, parallax, haze, color, hex, slot, detail, floor }`: `band` is its key in `stack.depth.Z` (`BG4`),
  `haze` its share, `color` (linear) / `hex` its haze colour, `detail` 1 nearest … 0.4 farthest (scale mark counts
  and contrast by it), `floor` the sRGB value its black is lifted to (nothing on that plane shows darker).
- Layers, back to front (`stack.layers`): `sky` (with `sky: true`), `bgN … bg1`, `surface` (the play layer takes its
  band's name), then the framing planes of `near: 0 | 1 | 2`: `fore`, `near` (or your own). Play-band z is unchanged:
  brushes and actors use the imported `Z`. `bakeScene` needs only `stack.layers`; the renderer needs `stack.depth`.
- `haze { color, near, from, to }`: the share of the haze colour on the nearest and farthest plane, the rest on the
  fog curve (three planes: 24 / 48 / 70 %, a dusk or interior fog). By DAY that washes the darks out: `haze: 'day'`
  or `{ preset: 'day', color }` (`light.md` §4). Three background slots (bg1, bg2 and everything further): past three
  planes `fog.layers` holds bg1 and bg2 only, and a per-plane `haze` or `color` further back is ignored with a
  warning. `ambient: { from, to }` also writes `ambient.bg1..3`.
- `tone(name, color, strength = 0.5)`: bake far planes in colours already pulled toward their haze (the fog adds the
  rest), and ADD the toned colours to the palette, as with `planeTones`. `between(a, b)`: `shafts.zNear / zFar`, so
  a shaft volume sits between two planes.

### 2.2 Depth and light across layers

Everything behind the play plane is frozen and rigid (`light.md` §5). How light and depth still cross the layers:

| want | use | rigid because |
|---|---|---|
| the light of a place on the planes behind it (a lamp's pool, a fire's column) | `env.areas[]`, ≤ 8, `shape: 'pool' \| 'column'`, `falloff` per plane, `onMaterial`; from a kit: a lamp's `spill` + `life.areas(env)` (`life.md` §2) | it is placed in each layer's own px at the anchor's home camera. Keep x, y fixed (a lamp's own x, y; a hanger: the bob's REST point, never the swinging bob); only `level` changes, in 8 steps |
| the key on the edge of masses; glow bleeding round an edge | `env.rim { plane: true, width, minThick, gain }`: a LIT PLANE, 2 px where a mass ≥ `minThick` px thick faces the key, nothing on posts, ropes, crates or the frame (`light.md` §4). `line` / the plain edge are outlines: only for a subject that is drawn outlined. `emissive`, `glow`, `fg`: `light.md` §11 | only play-plane and foreground px receive it, where the neighbour toward the light is a background px |
| one haze step per plane; shafts between two planes | `env.fog.layers { bg1, bg2, bg3 }` (the stack writes it); `stack.between(a, b)` | a constant per band; frozen with the haze |
| the key's edge and lit flank on far masses | `bakeRim(layer, { dir: env.sun.dir, color, plane: true, width: 2, minThick: 8, flank, steps })` in the plane's bake stage, after its normals (`paint/rimbake.js`; `plane` = big masses only, per px axis; without it every lattice and pole is stroked; `mode: 'both'` adds a little emissive) | written once into the layer's own px; `env.rim` never reaches a background plane |
| the key SEEN to move behind the play plane (cloud shadow crossing far masses); darks that hold under a day haze | `sun.cookie { kind: 'cloud', far: .5–.8 }` (`layerStack({ light: { cookie: { far: 0.6 } } })`); `fog.keepShade` + `sun.farShadowAir` with baked key shade (`light.md` §4) | the shadow is evaluated at each px's own layer position and moves in time only; the shade is a baked byte |
| things that MOVE on a far plane (turning, travelling, hanging or drifting things; the rows of a level surface) | any live kit with `plane: stack.planes[i]`, the movers; painted art with `createPainted`, sliding rows with `createRowDrift` (`life.md` §2–2.1) | objects placed in that layer's px, scrolled with it to the pixel; they cast no light there |
| a focus pull; a punch-in | `env.dof { focus, range, strength }`: play band and foreground only. `r.setZoom(k, cx, cy)`, whole k, a cut and never a move (no smooth zoom or dolly with per-layer scale: a layer draws 1 texel = 1 px; depth moves are parallax trucks and cranes, `createPathCamera`) | background softness is BAKED (fewer tones, `softField`, the plane's `detail`): a blur there would re-form at occluder edges; a zoom crops the lit frame, nothing is re-lit |
| a ground to the horizon (any level surface seen in depth) | `createPerspPlane` over a baked PLATE: one background layer filled from `horizonY` down in 2–3 toned steps (`stack.tone`; `softField` / `streakField`, §8.21). `horizonY` / `baseY` are that layer's px, `pFar` is that layer's parallax (`stack.planes[i].parallax`), `pNear` (≤ 1) the base row's: row v scrolls at `mix(pFar, pNear, v)`, marks foreshortened. `marks.kind`: `crest` = 1 px dashes that hold, shorten and go (wave crests, glitter); `tuft` = clumps whose top row leans in the wind (a floor of heaps, grass heads); `streak` = long steady dashes that drift (swell lines, blown snow). `z` hides the marks behind nearer layers, `on: [z0, z1]` keeps them on the plate's depth band (off islands and the sky), `view` = the view width or `[w, h]` | the marks are air placed at a parallax: `rigid.mjs --air-planes` exempts them (plain `rigid` counts them as light): never set `pNear = pFar` to pass. `rigid: true` draws them as lit objects in the plate's tones (`toneMarks(plateTones)`; on a `heapFloor`: `...crestRows(sea)`); the plate must hold the picture alone |
| an actor at another depth (a walker on a far road, a step into the background) | `createLane`, `laneAt`, `laneWalk` (`world/lanes.js`): z, parallax and size in whole steps 1, .75, .5 | it is drawn per frame in flat tones of its layer (`stack.tone`); cross the back of the play band in one frame, behind an occluder or on a cut |
| moving volumes between layers | `fx.veil` / `fx.plume` at the layer's parallax under `fx.style({ air: true })` (§8.18) | a veil is light to `rigid.mjs`, never exempt: keep it faint, check the background with `--noair` |

## 3. Parallax and placement

- A layer px lands on screen at `L − floor(cam·p)`. Buffer size per layer:
  `layerSize = ceil(max(0, sceneW − viewW)·p) + viewW` (same for y); parallax 1 = the scene size.
- **Scrolling scene**: `ctx.toLayer(name, X, Y)` = `X·p + view/2·(1 − p)` maps a world point to layer px so the two
  line up **when the camera is centred on it**; `ctx.fromLayer` inverts it. Paint far art in layer px; anchor with it.
- **Fixed camera** (still, film, loop; camera at 0, 0, scene = view size): every layer px IS a screen px at any
  parallax. Paint every layer in screen px; do not use toLayer (it shifts far art by up to `view/2·(1 − p)` px:
  −60 px at p 1.25 on a 480 px view). Kit calls that take WORLD coords on a parallax layer (`stampSprite`) need
  `ctx.fromLayer(layer, screenX, screenY)` first.
- Keep background parallax < 1 even with a fixed camera: a layer at exactly 1 joins the play plane's scroll class.
- Per-axis parallax: `parallax: [px, py]` (vertical scenes scroll y less).
- **Per frame** (fx, Batch, lights that belong to a background layer): `liveFromLayer(out, lx, ly, p, r.camera)` gives
  the world px that lands on layer px (lx, ly) for THIS frame's camera; `liveToLayer` inverts it (§8.19). Not
  `ctx.fromLayer`: that one assumes the camera centred on the point.
- A loop whose camera travels one way needs layers that repeat at their own parallax (§8.20).

## 4. The baker

`bakeScene({ seed, view, grid | size, layers, stages, data })` → `{ layers, buffers, surface, lights, dynamic, stats }`
(`assets/engine/world/bake.js`). `renderer.setLayers(result.layers)` (or `app.setLayers`) uploads it.

- `layers`: back → front, `{ name, z, parallax, finish?, size?, brush? }`; default brush = the layer's z, occ 255 on a
  parallax-1 layer in or in front of the play band (z ≤ WALL + .02), else 0. Or `layersFromDepth(DEPTH, ['BG3', 'BG2', 'SURFACE', 'NEAR'])`.
- `stages`: in order, `{ name, paint(ctx) }`; `ctx.rng` is forked from the stage NAME (a new stage never reshuffles
  another), `ctx.fork(salt)` per item. A generator `paint` that `yield`s when `ctx.due()` lets `bakeSceneAsync` spread
  the bake over frames.
- `ctx`: `layers` (PixelBuf by name), `defs`, `surface` (null without a grid), `grid`, `width/height`, `seed`,
  `toLayer / fromLayer`, `keep(x, y)` (exempt declared sparkle from finishing), `addLight`, `addDynamic`, `data`.
- `finish: true` on the play layer runs, after all stages: join pass (lone px and 1 px slivers under 4 px take a
  neighbour's colour; shapes never change), bevel normals on silhouettes and depth steps (thin marks ≤ 2 px stay flat),
  normal join. `{ despeckle: true }` adds the orphan fix inside the grid's solid mask.
- `stats.msPerScreen`: keep < 250 ms per view-sized screen. Use `noiseGrid` for low-frequency fields over whole layers.
- Edit after baking: change `result.buffers.<name>` and call `renderer.updateLayerRect(name, x, y, w, h)` (§8.14).
- **The z-test inside a bake.** A px is written only when its slot is empty or the brush is as near or NEARER (a tie:
  the later paint wins). Paint order alone does not layer things: a detail painted after its support at a farther z is
  silently dropped (a lamp on a post, glass in a window frame, a sign on a wall). Give the detail a nearer z (one
  byte = 0.004 is enough: `brush({ z: Z.PROP - 0.004 })`) or `ztest: false`. Things that stand ON land seen from
  above (bushes, stones, a path) must be nearer than the land, not at PROP behind it. A recess painted after its
  surround (a pool in a floor, mortar after blocks) needs `ztest: false` for the same reason.

## 5. Grid and surface fields

Build a grid for **any scene with masses, even a still**: without one `ctx.surface` is null and every edge brush
(`erodeEdge`, `edgeStep`, `reliefZ`, `capColumn`, `scatterRuns(S.tops)`) is unusable.

- `parseGrid(rows, legend)`: 8 px tiles. Default legend `.` empty, `#` solid mat 1, `-` one-way mat 1, `H` ladder.
  Opt in to more with `[TILE.kind, material]` entries, e.g. `'/': [TILE.SLOPE_R, 1]`; kinds `SLOPE_L`, `HAZARD`,
  `WATER`, `WATER_SURFACE`, `CRUMBLE`, `BREAKABLE`. Material ids are opaque numbers your painters interpret.
- **Back structure**: `[TILE.EMPTY, mat]` = no collision but a material; paint it at WALL depth, `occ 0`
  (walls, trunks, pillars behind the action). Chars not in the legend become `grid.marks` (spawn points, anchors).
- `gridBuilder(w, h)` builds rows in code: `.rect(ch, x0, y0, x1, y1)` (inclusive), `.under`, `.put`,
  `.fringe(ch, x0, x1, y0, max)` (ragged underside), `.rows()`.
- Surface fields (`ctx.surface`, per px, row-major `i = y·S.w + x`):

| field | meaning |
|---|---|
| `solid[i]`, `back[i]` | material id of collision terrain / back structure (0 = none) |
| `dist[i]`, `distOut[i]` | px to the nearest air (inside solid) / to the nearest solid (in air) |
| `up dn lf rt [i]` | solid run to air in that direction; 1 = the surface px (`up 1` = top row) |
| `sky(x, y)`, `roofed(x, y)` | open-sky exposure 0..1; share of upward rays blocked (1 = interior) |
| `tops undersides walls slopes ladders` | runs `{ x, y, len, mat, kind, side?, dir?, sky? }` for dressers |
| `corners` | outline corners `{ x, y, convex, sx, sy }` (`cornerChips`) |

## 6. The paint kit, brush by brush

All in `assets/engine/paint/` (headers are the full docs). Every brush takes your colours and a seed; none holds a
colour. **Choose by what a thing IS, not by its name:** `references/primitives.md` (Choosing by properties) maps a
thing's properties to a shape, a form and a material, and `paintSurface` paints that on any plane. The painters in
this section are presets over the same ideas, each named after a kind of mass or structure: a silhouette
source (`ridgeline`, `scallopLine`, a `Plate`), a form (`reliefNormals`, `shapeNormals`, `bandNormal`, the `build*`
plane normals), a texture (`textureStep`, `patchStep`) and a far-plane treatment (`planeTones`, `bakeRim`). Use one
when it fits as it is; when it reads wrong for your subject, do not tune its options for long: compose the thing
from the primitives. The blocks below are worked examples of that composition, each on one subject.
**Give built things normals.** A structure painted as flat fills takes ONE light value and reads as cut paper
(check `--view normal`: flat grey = no form). Every face gets the normal of its plane: a face turned up lighter than
the upright one under it, a side face darker than the front, an underside turning into shade, while the albedo moves
only by material steps. Never darken an underside in the albedo: turn its normal away and the key shades it. With the
primitives that is one surface per face (`formPlane` with the face's pitch and yaw: `references/surfaces.md`); the
`build*` presets of `paint/build.js` below do the same for a few fixed kinds of face. Then `bakeRim` (§2.2) on far planes.

```js
// build: a shed with a hip roof, a lattice mast and a deck on one background plane; L = ctx.layers.bg2 in a bake stage
L.brush({ z: stack.planes[1].z, occ: 0 });  // the brush's z / occ are used; ramps are YOURS, dark → light
buildWall(L, 200, 120, 46, 30, { ramp: WOOD, courses: 'plank', side: 9, sideOn: 'right', openings: [{ x: 8, y: 9, w: 6, h: 8 }] });
buildRoof(L, { x: 196, y: 104, w: 63, h: 17, kind: 'hip', ramp: SLATE, rows: 'shingle' });  // slope | pitched | hip
buildTruss(L, 300, 150, 300, 60, 12, { ramp: IRON, bay: 12, pattern: 'x' });  // chords, posts, diagonals
buildDeck(L, 180, 150, 140, 8, { ramp: WOOD });  // lit boards over a fascia
bakeRim(L, { dir: SUN_DIR, color: 0xffd9a0, width: 1, flank: 8, steps: 2 });  // the key's edge, baked
const form = bakeLightStats(L);  // { relief, dark, p5, p95 … }: relief = share of non-flat normals
```

**Presets for soft and cut masses.** The block below runs five presets on background planes: a floor of
heaped lobes, one heaped mass, a face recut into facets, a wall with marked darks and a banded round form. Each is the
general idea in `references/surfaces.md` fixed to one kind of mass (`massRecipe`, `fieldOn`, `formFacet`,
`formRound({ bands })`, recipes with `keep` parts): read it for what the bytes are, and compose from the primitives
when a preset reads wrong for your subject. The rules behind them are in `style.md` §13.

```js
// natural: a floor of heaps and one heaped mass, a face recut into facets, a far wall with its darks, a round form in bands.
// S, R, T = background layers of a bake stage (ctx.layers.bgN); ramps are YOURS, dark → light; KEY = toward the sun
const KEY = [0.6, -0.8];  // picture direction TOWARD the key (up-right here)
S.brush({ z: stack.planes[2].z, occ: 0 });
const FLOOR = [MIST[2], MIST[5], MIST[7], MIST[8]];  // [valley, body, rim, sparkle]: the valley tone ONLY in the valleys
const sea = heapFloor(S, 0, 210, S.w, 130, FLOOR, { lightX: 1, far: [MIST[3], MIST[4], MIST[6]], seed: 3 });  // heaps
const crests = createPerspPlane({ ...crestRows(sea, { tone: 'spark', thick: true }), pFar: stack.planes[2].parallax,
  pNear: 0.9, z: stack.planes[2].z, rigid: true, view: [640, 360] });  // marks a step lighter than their crest
heapMass(S, { x: 330, y: 205, w: 190, h: 90, tones: [MIST[4], MIST[7], MIST[8]], light: KEY, seed: 5 });  // one soft mass
const spread = lobeSpread(sea.lobes, { group: sea.rows - 1 });  // the nearest row: alike 0 and ratio ≥ 2, or reseed

R.brush({ z: stack.planes[1].z, occ: 0 });
R.poly([[40, 300], [86, 96], [120, 140], [168, 70], [236, 300]], ROCK[4]);  // the silhouette, any way you like
const rock = cliffFace(R, 40, 70, 200, 230, { ramp: ROCK, body: 4, lightX: 1, flank: 9, flankRamp: GOLD, seed: 5 });

T.brush({ z: stack.planes[0].z, occ: 0 });
buildWall(T, 300, 150, 64, 36, { ramp: WOOD, courses: 'board', side: 9, shadow: 1, eave: 3, deep: true,
  openings: wallOpenings(64, 36, { doors: 1, lit: 0.3, color: 0xffc070, seed: 3 }) });  // a door void, 4 windows, 2 lit
buildRoof(T, { x: 296, y: 131, w: 82, h: 20, kind: 'pitched', ramp: SLATE, deep: true });
buildCanvas(T, 420, 40, 150, 84, { ramp: CLOTH, shape: 'envelope', seam: 2, seamStep: -2, patches: 3, ragged: 0.6, crown: 2, seed: 4 });
T.ellipse(235, 85, 35, 25, SLATE[5]);  // a tank end: albedo first, then its form
shapeNormals(T, 200, 60, 70, 50, 'sphere', { light: KEY }); // over 40 px: 5 bands that follow the form, by itself
```

| preset | what it is, in primitives | set |
|---|---|---|
| `heapFloor(pb, x, y, w, h, tones, o)` | a receding field of soft masses: overlapping rows of lobes of clearly unequal size, small far and big near, a normal on every px, the darkest tone only where one lobe stands in front of another | `tones [valley, body, rim, sparkle]`; `far` / `alt` tone sets go to whole lobes; `lobe: [far, near]` mean width; `lightX`; `steps`. `form: 'scallop'` (thin equal rows) only for a thin, far, calm band |
| `heapMass(pb, o)` | one soft mass on a level base: a few big unequal lobes, small ones behind their rims, bands with a lit crown and shade under the base | `tones [belly, body, rim]`, `light` (toward the key), `lean`, `lobes`; keep `belly` 0 where the engine lights the layer |
| `heapLobes(o)` / `heapRow(o)` + `paintHeap(pb, lobes, o)` | the lobe generator itself, then rasterised and shaded in bands; any heaped material by its ramp | `paintHeap` needs `tones` and `clip: [x0, y0, x1, y1]`; `lobeSpread(lobes, { group })` → `{ alike, ratio }` checks a row before the bake |
| `bandNormal(nx, ny, { light, steps })`, `shapeNormals(…, 'dome' \| 'sphere', { light, bands })` | a round form in bands that follow it, one normal per band | pass the scene's key as `light`; `bands: 0` (ring × sector cells) only for cut forms and small balls |
| `cliffFace(pb, x, y, w, h, o)` | recuts a mass ALREADY PAINTED in the rect (or through `mask`) into angular facets: one normal and one material step per facet, cracks on a share of the borders, broken ledges, a lit cap, one unbroken lit flank | `ramp`, `body`, `size`, `flank`, `flankRamp`, `ledge`, `crack`; `deep: 0..1` writes key shade into cracks and undercuts behind the play plane; it reads low-poly when a facet is under about 6 px: pass the plane's `detail`, or use `formRelief` far away |
| `buildWall(…, { openings, shadow, eave, deep, keyShade })`, `wallOpenings(w, h, o)` | a front and a side face with openings by `kind` (`'void'`, `'door'`, `'window'`, `'shutter'`, `'lit'`), board shadow, shade under an overhang | on a far plane `deep: true` (voids at ramp step 0), `shadow: 1`, `eave: 2–3`; under `sun.farShadow` also `keyShade: 1` (behind the play plane only: on it that byte is the occluder). A face with no opening is a pale card |
| `buildCanvas(…, { seam, seamStep, seamRamp, patchSize, ragged, crown })` | a sewn sheet over a round or flat form, banded so that tone steps fall on its seams | `seam`, `seamStep`; `ragged` .5–.8 for torn patches; `crown` rows a step lighter along the top |

**I want X → use Y:**

| brush | solves | knobs (defaults) |
|---|---|---|
| `rampAt(R, i)`, `rampT(R, t)`, `createStepper(ramps)` | shade by steps, never maths; ±n steps along a px's own ramp | clamped; a colour in no ramp stays |
| `compressTones(R, haze, t)`, `hazeAmount(z)` | same material on a far plane: fewer, closer values | `hazeAmount` ≈ .24 / .48 / .72 at z .68 / .80 / .92 |
| `planeTones(R, z, haze, n)` | n tones for one plane | `strength` 1, `from/to` .15/.75; **add the result to the palette** |
| `clusterGate(x, y, seed)` | where detail may appear (rests) | `quiet` .62 (≈ 30 % detail), patches ~35 × 22 px |
| `clumpTone(x, y, seed)` | stones / clods / leaf clusters as lit forms: −1, 0, +1 | `cell` 8, `aspect` 1.4, `gap` .14 |
| `warpedClass(dist, x, y, seed)` | edge / body / deep zones, borders never parallel to the outline | bounds [4, 10, 19], warp ±3 px |
| `strata`, `tailLen`, `noiseGrid`, `fb2` | lenses / grain; long-tailed lengths; fast low-freq field; 2-octave noise | `strata` fx .014 fy .2 |
| `erodeEdge(S, i, x, y, seed)` | tile-shaped masses → natural silhouette | `under` 6, `side` 3, `top` 0 px |
| `edgeStep(S, i, x, y, seed)` | every edge reads: worn top +1, underside −1 | `topRows` 2, `underRows` 1, `wallCols` 0 |
| `depthFalloff`, `reliefZ(S, i)` | darker core (material, not shadow); lips nearer / deep body farther | `lip` 4, `lipRows` 2, `deep` 2 past 10 px |
| `cornerChips(S, seed)`, `skySmooth`, `backEdge` | square tile corners; exposure without 8 px steps; ragged back-structure outline | `r` 2, `share` .7 |
| `capColumn / capOwner / capZone` | growth / snow / sand / dust settled on tops as lumps with bald gaps | one lump / 11 px, bald 6–10 %, depth 4–22 px |
| `createMasonry`, `createPlanks`, `createPanels` | built surfaces: `at(x, y)` → `{ joint, id, lx, ly, cx, cy, … }` | courses [8,7,9…], joint 18 ±5, tall .27; boards 5 × 34; panels 24 × 16 |
| `blockCrack(c, amount)`, `patchStep(cx, cy, seed)` | cracks as 2 px staircases; tone drift by patches of whole blocks, stretched along the courses | up .3, down .1, `aspect` 2.5 |
| `blockNormal(c, seed, o)` → `BLOCK_N` | each block / board / panel a little out of plane + 1 px bevels: a lamp's bands step unit by unit | `tilt` .4–.5, `swap` for vertical boards (`light.md` §13) |
| `strand`, `drip`, `cable`, `roots` | hanging lines, tapered drips, slack lines, forking tendrils / cracks | `sway`, `sag` (12 % of span), `forks` 2 |
| `hangUnder(pb, { colors })`, `decoPut` | beards / icicles / roots under every underside, clustered; deco that occludes only over solid | `density` .35, `min/max` 2/12 px |
| `windAt`, `swayAt`, `windRate` | per-frame sway of strands (NOT periodic; loops use `loopWind`) | tip p50 ≈ 1.5 px, p90 ≈ 3.5 px |
| `scatter`, `clusterMask`, `scatterRuns` | min-distance placement in groups with gaps; along surface runs | `minDist`, `density`, `share` .45 (~80 px groups) |
| `Plate` (+ `poly`, `ellipseRot`, `limb`, `spike`, `spire`, `blob`, `flush`) | tone-index canvas: carve, hang, prune, then flush 2–4 tones | `flush` despeckles first |
| `carveOpening`, `beards`, `softCap`, `plateTexture`, `formShade` | negative space (pillars = what stays between openings); spikes; slope limit; broad tone plates; rim / lit / body / shadow by distance to the edge along the light | `amount` .45; `litAt` .3, `shAt` .6 |
| `ridgeline`, `skyline`, `cloudBank`, `column` | hills / roofs; blocky masses (returns blocks); flat-bottomed clouds; pillars / ruins | `freq` .006, `slope` 2; widths 14–56 |
| `puffMass`, `crownBand` | soft round masses (smoke, cloud); read as BUBBLES for foliage, crowds, rubble | use the shape brushes there |
| `bladeFan(pb, x, y, o)` | pointed parts from one root: leaves, grass, feathers, flames, splashes | `n` 7, `len` 30, `width` 4, `spread` 1.6, `droop` .35 |
| `scallopLine(P, o)` | edges made of round parts: tree lines, hedges, crowds, foam | `rMin/rMax` 5/12, `gap` .9, lit cap 2 px |
| `markMass(pb, mask, o)` | many small parts with forms and rests: ivy, scales, shingles, gravel | `mark` [3, 2], `minDist` 2.2, `cell` 10 |
| `blockBreak(x, y, o)` | a coating (plaster, paint, snow) failing block by block | `cell` [16, 8], `coverage` .5, `jitter` .07 |
| `ditherPick`, `ditherStep`, `ditherBands` | two-step seams ≤ 6 px wide; straight banded gradients (a glow edge, depth; a sky wants `skyGradient`) | `bayer4` / `bayer8` / `ign`, `seam` 4 px |
| `createSprite`, `stampSprite` | props drawn once, stamped on any layer (hazed + flattened on far ones) | sprite z .46, occ 0 |
| `propOutline`, `propRim`, `slab`, `bandedCylinder` | selective outline (shadow side); lit edge / dark belly by steps; even beams; pipes / barrels as step bands | `sides` 'all' (pass 'shadow'), `steps` 1 |
| `weatherStains`, `weatherRuns` | rust, grime, soot, water marks hanging down in clusters | `amount` .3; limit with `z: [z0, z1]` / `only(c)` |
| `skyGradient(pb, x, y, w, h, tones, o)` | a sky that is never flat or a few straight stripes: undulating bands, narrow dithered seams, a glow round the sun / moon that lifts toward the BRIGHT end of any tone order | `seam` 5, `warp` 6 px, `glow.steps` 2, `glow.toward` 'bright' |
| `cloudField(P, o)` | cloud masses with the edge that faces the light lit, a rim, shaded bellies (tone indices on a Plate) | `cover` .45, `cell` [90, 22], `light` [−1, −.5] |
| `starField`, `discBody`, `lightCurtain` | 1 px stars in clusters (+ a few bright, returned for twinkle); a lit disc with phase; a hanging sheet of light | `density` 14 / 10 000 px; `phase` 0; `len`, `amp` 18 |
| `veilTones(behind, color, amounts, mode)` | the palette entries a translucent ('alpha'), additive ('add') or hue-safe ('mix') volume makes over what it covers | amounts = levels × alpha |
| `mixAir(behind, color, a)` | one hue-safe air mix: no grey-violet between far-apart hues (what fx blend `'mix'` draws) | close hues mix as Oklab |
| `softField(pb, x, y, w, h, tones, o)` | a big calm area (open water, a big sky, a far plane, a fogged wall) as 2–3 clean values with large soft shapes | `cell` [160, 32], `amp` 1.2 steps, `seam` 2 px |
| `streakField(pb, x, y, w, h, colors, o)` | rows of dashes packed toward a horizon: swell lines, glitter in a lit path (`focus`), wind streaks, thin wisps | `gap` [2, 7], `len` [5, 26], `density` .3 |
| `createToneClock(layer, keys, o)` | a baked layer whose colours change over time (dusk on a painted sky, a far plane cooling): tone-index keys, a dithered front, changed rows only | `sweep` .8, `dir` 'down' |
| `reflectBand(dst, src, o)` | mirrored rows under a waterline, darker by your `tone`, breaking up with distance | `gap` .45, `jitter` 2, `stretch` 1 |
| `tileLayer(pb, period)`, `ridgeline({ period })` | a layer that repeats exactly (seamless pans, §8.20) | period = parallax × camera travel |
| `windowGrid`, `glowSign`, `embers` | lit windows by floor; glowing signs with fake text; hot points in 2 px clumps | `lit` .35, `emis` 200 |
| `maskSurface(mask, w, h, o)`, `layerMask(pb, o)` | the surface fields of §5 for ANY painted mask (a Plate's `P.d`, a layer), no grid | `cell` 4, `edgeSolid` none (`light.md` §12) |
| `reliefNormals(pb, S, o)` | a big mass that reads as a lit form: faceted normals the key light models; `ledges` for a high sun | `round` 10, `grain` 1, `facets` 8, `ledges` off (`light.md` §12) |
| `shadeNormals(pb, S, o)` | px the sun cannot reach (under overhangs, arches, in recesses) face away from it: shadow on far masses | `dir` = `env.sun.dir`, `reach` 48 (`light.md` §12) |
| `buildWall`, `wallOpenings`, `buildRoof`, `buildDeck`, `buildTruss`, `buildHull`, `buildCanvas` | presets for built faces as lit forms: front + side planes with openings and board shadow, sloping planes, boards over a fascia, lattices, a curved shell in strakes, a sewn sheet | `courses`, `side`, `openings`, `deep`, `kind`, `rows`, `pattern` z / n / x, `shape` (headers of `paint/build.js`); anything else: one `formPlane` surface per face |
| `heapFloor(pb, x, y, w, h, tones, o)`, `crestRows`, `heapMass(pb, o)`, `heapLobes`, `heapRow`, `paintHeap`, `lobeSpread` | presets for heaped soft masses: a receding floor of irregular lobes, marks on its crests, one heaped mass, the lobe generator and its repetition check | `tones [valley, body, rim, sparkle]`, `lobe`, `lightX`; `tones [belly, body, rim]`; table above; or `massRecipe` + `fieldOn` |
| `cliffFace(pb, x, y, w, h, o)`, `facetCell` | rock as cut facets with cracks, ledges and a lit flank | `size` [17, 28], `flank` 8, `ledge` 26 (above) |
| `inkRope`, `inkCoil`, `inkPost`, `inkChain`, `inkLeaves`, `inkForm` | framing ink in two or three unlit tones | `inks [darkest, +1, +2]`, `emis` (§8.10) |
| `bakeRim(pb, o)`, `edgeTowardLight`, `bakeLightStats` | a rim line and a lit flank on the edge that faces the key, in flat steps; the form numbers of a baked layer | `amount` .7, `flank` 0, `mode` albedo / emissive / both, `normal` 0 |
| `shapeNormals(pb, x, y, w, h, kind, o)`, `bandNormal` | built forms modelled by the light: `'sphere' 'dome' 'cylinder' 'cylinderX' 'cone' 'box'` | a sphere / dome over 40 px: bands that follow the form; else quantised facets (`light.md` §16) |
| `textureStep(x, y, seed, o)` | material at three scales (patches, clumps, 2 px marks) as one whole-step offset; patches FOLLOW STRUCTURE | `align` 'rows' (long low strata) \| 'cols' \| 'facets' (cut rock) \| 'none', `course` 10, `run` 38, `{ block: cell }` on a pattern (`light.md` §12–13); short runs on a low course read as square mottle |
| `litRamp`, `mixRamps`, `airRamps`, `paletteBudget` (`gfx/palette.js`) | the colours a light (or the air) makes on a material, for the palette; the count before the page runs | `steps`, `fill`, `fog` (`light.md` §14) |
| `emisGIOcc(level)` | emissive px that feed the GI a CONSTANT level (flicker without boiling the room) | 0 = glows, casts nothing |
| `paintRotated`, `ellipseRot`, `stampText` | rotated shapes, inverse-mapped (no holes); lettering baked into a layer (can glow, `mirror`) | `scaleFont(FONT_BOLD, 2)` |
| `frameRock(pb, o)` | a faceted rock / rubble / root mass growing from a frame edge (`from` 'bottom' 'top' 'left' 'right'): straight facets, each its own normal, notches, creases | `n` 7, `tilt` .75, `chip` .35, `vary` .4 |
| `frameMember(pb, x0, y0, x1, y1, width, o)` | a beam, post, girder, plank, strut: square ends, lips that face out (lit top, dark underside), board seams, bolts | `lip` 1 (2 if ≥ 10 px), `joints` 0, `bolts` 0 |
| `frameRail(pb, o)`, `frameLeaves(pb, o)` | a railing (posts, rails, balusters); a branch of pointed-leaf clusters with gaps, each leaf facing out of its cluster | `gap` 36; `clusters` 5, `leaf` [9, 4], `leaves` 7 |
| `treeTrunk(pb, o)`, `crownMass(pb, o)` | a trunk that flares, leans, bows, with knees and limbs (returns the limb tips); a crown of clumps at three scales with gaps and droop, normals per clump | `flare` w·.6, `limbs` 0; `clumps` 4, `gaps` .25, `droop` .25, `flat` 0 (.5 = conifer tiers) |
| `varySet(n, spec, o)` | n knob sets from ranges / options, each as far as it can be from the 3 before it; options never 3 in a row | `tries` 10, `window` 3 |
| `createRoom(o)`, `paintRoom(pb, room, fn)`, `shaftFan(out, win, src, len, n)` | one-point stage: which plane a px is on (`SURF`), its z, normal, plane coordinates and seam sizes; beams that spread from a near opening | `focal` .7·W, `zBack` .56, `zNear` .31, `slant` .7 |
| `fogBank(P, o)` | a fog band as a form: rolling lobed top with a lit rim, body, deeper lower patches, wisps, a streaky fringe, shaped glows round emitters (tone indices) | `roll` depth·.35, `cell` 70, `wisps` .35 |
| `discCover(disc, front, x, y, r, ramp)` | does a disc still read whole: share covered, visible pieces, covering px near its value | whole: `pieces` ≤ 2, `nearValue` ≤ .1 |

## 7. The bench

Every block in §8 plugs into this file (a project from `scripts/new-project.mjs`, replace `main.js`). A fixed-camera
still / loop: layer px = screen px. Blocks push bake stages to `STAGES`, per-frame drawing to `FRAME`, tone lists
to `RAMPS`, simulations to `RESET` / `TICK`, or edit `ENV`. Snippets use bare names exported by
`engine/pixelcore.js`: add each to the destructuring line.

```js
// main.js: the BENCH. Fixed camera, scene = view, so every layer px is a screen px.
import * as px from './engine/pixelcore.js';
const { createApp, bakeScene, parseGrid, gridBuilder, TILE, Z, PARALLAX, STEP, rampFrom, buildPalette,
  registerPalette, skyGradient, loopT } = px;  // add the names your blocks use

const W = 640, H = 360, T = 6;  // view px, loop length s
// Ramps dark → light, UNLIT mid-tone albedo. Placeholders: build yours from the user's references.
const STONE = rampFrom([0x15141b, 0x4a4652, 0x8a8278, 0xd4c8b0], 10);
const EARTH = rampFrom([0x1a1210, 0x5a3e2a, 0x9c7650, 0xdcc096], 8);
const LEAF = rampFrom([0x0f170f, 0x2e4a2c, 0x6a884c, 0xc4d48c], 8);
const SKY = rampFrom([0x4e5c78, 0x8ea2bc, 0xdfe4dc], 6);
const GLOW = rampFrom([0x8a4a1a, 0xf0a040, 0xfff0c0], 4);
const RAMPS = [STONE, EARTH, LEAF, SKY, GLOW];  // every tone you paint with must be in here

// Layout in 8 px tiles: '#' solid (mat 1), '=' solid (mat 2), 'b' back wall (no collision, mat 3).
const g = gridBuilder(W / 8, H / 8);
g.rect('#', 0, 38, 79, 44).rect('#', 34, 20, 46, 22).rect('=', 50, 29, 63, 37).rect('b', 6, 14, 30, 37);
const GRID = parseGrid(g.rows(), { '=': [TILE.SOLID, 2], b: [TILE.EMPTY, 3] });

const LAYERS = [  // back → front
  { name: 'sky', z: Z.SKY, parallax: PARALLAX.SKY },
  { name: 'far', z: Z.BG3, parallax: PARALLAX.BG3 },
  { name: 'mid', z: Z.BG2, parallax: PARALLAX.BG2 },
  { name: 'near', z: Z.BG1, parallax: PARALLAX.BG1 },
  { name: 'play', z: Z.SURFACE, parallax: 1, finish: true },
  { name: 'front', z: Z.NEAR, parallax: PARALLAX.NEAR },
];
const STAGES = [{ name: 'base', paint(ctx) {  // a banded sky and a flat floor to start from
  skyGradient(ctx.layers.sky, 0, 0, W, H, SKY.slice(1, 5), { seam: 5, warp: 6, seed: ctx.seed });
  const S = ctx.surface, P = ctx.layers.play;
  for (let i = 0; i < S.w * S.h; i++) if (S.solid[i]) P.put(i % S.w, (i / S.w) | 0, STONE[4]);
} }];
/** @type {any[]} */ const FRAME = [], TICK = [], RESET = [];  // (r, t) per frame · (dt) per tick · () fresh sims
/** @type {any} */ let BAKED = null;  // the bake result (BAKED.buffers.<layer>)
/** @type {Record<string, any>} */ const ENV = {  // LightEnv, linear rgb: references/light.md
  palette: 'bench', loop: T, ambient: { near: [0.16, 0.16, 0.19], far: [0.34, 0.36, 0.4] },
  sun: { dir: [0.45, 0.89], color: [1, 0.9, 0.75], intensity: 1.3 }, gi: { sky: [0.1, 0.11, 0.14] },
  fog: { near: [0.3, 0.34, 0.4], far: [0.55, 0.6, 0.66], start: 0.6 }, bloom: { threshold: 0.9, intensity: 1.2, radius: 8 },
  grade: { dither: 0, ditherFar: 0 }, litClamp: 0.7, emissiveGain: 0.5,
};

// ---- blocks go here: each pushes to STAGES / FRAME / RAMPS / RESET / TICK or edits ENV ----

const scene = (/** @type {any} */ app) => ({
  camera: { x: 0, y: 0 },
  enter() {
    registerPalette('bench', buildPalette({ ramps: RAMPS }));
    BAKED = bakeScene({ seed: app.seed, view: [W, H], grid: GRID, layers: LAYERS, stages: STAGES });
    app.renderer?.setEnvironment(ENV); app.renderer?.preloadPalette('bench'); app.setLayers(BAKED.layers);
    for (const f of RESET) f();
  },
  update(/** @type {number} */ dt) { for (let i = 0; i < TICK.length; i++) TICK[i](dt); },
  time(/** @type {number} */ t) {  // __px.time(t): replay simulations up to t
    for (const f of RESET) f();
    for (let n = Math.round(t / STEP); n > 0; n--) for (let i = 0; i < TICK.length; i++) TICK[i](STEP);
  },
  render(/** @type {any} */ r) { const t = loopT(r.time, T); for (let i = 0; i < FRAME.length; i++) FRAME[i](r, t); },
});
const canvas = /** @type {any} */ (document.getElementById('view'));
(await createApp({ canvas, width: W, height: H, seed: 7, scenes: { bench: scene }, initial: 'bench' })).start();
```

A scrolling game differs in: a grid several views wide, a following camera (`createCamera`), far art anchored with
`ctx.toLayer`, simulations in `update`.

## 8. Worked build blocks (examples, not a menu)

**Worked examples, not a menu.** Each block shows ONE mechanism working on the bench of §7, on one subject, at the
bench's frame size. None of them is a part to copy into a scene, and none of their subjects, layouts, colours or px
numbers is a starting point: take the mechanism, then build your own thing from the primitives
(`references/primitives.md`), sized through the Scale. A type you need and do not find here is composed the same
way; the contract in `references/primitives.md` (A primitive of your own) is what keeps it in the style.

How to build any surface (a natural mass, a built face, a dressed edge, a prop, many of one kind, a floor in depth)
is `references/surfaces.md` (shape, form, material, recipes, fields), not a block here. The block numbers are stable
ids; some numbers are unused.

### 8.1 Ramp (and the tones light needs)

A ramp = 4–10 unlit steps of one material, dark → light, hue-shifted (darks cool, lights warm), all sharing the same
near-black. Make big light × material mixes their own ramp, or additive light changes HUE through the palette snap.

```js
const STONE_WARM = rampFrom([0x2a2026, 0x7a5e52, 0xc89a72], 6);  // stone seen through warm air (beams, haze)
const FAR_STONE = planeTones(STONE, Z.BG3, SKY[3], 3);  // 3 tones for a z .92 plane
RAMPS.push(STONE_WARM, FAR_STONE);  // into the palette, or the snap merges them
```

### 8.7 Backdrop silhouette planes

Paint tone indices on a `Plate`, shape them, flush 2–4 tones per plane. Farther = fewer, closer, lighter tones and
smaller features. Everything in the layer's own px (rigid).

```js
const FAR_T = planeTones(STONE, Z.BG3, SKY[3], 3), MID_T = planeTones(LEAF, Z.BG2, SKY[3], 3, { strength: 0.6 });
RAMPS.push(FAR_T, MID_T);
STAGES.push({ name: 'backdrop', paint(ctx) {
  const far = ctx.layers.far, mid = ctx.layers.mid, seed = ctx.seed;
  const A = new Plate(far.w, far.h);
  ridgeline(A, { base: 0.5, amp: 0.22, tone: 2, lit: 3, dark: 1, seed });  // hills, drifts, roofs
  A.flush(far, FAR_T);  // tone k → FAR_T[k − 1]; tone 0 stays empty
  const B = new Plate(mid.w, mid.h);
  scallopLine(B, { base: 0.6, tone: 3, rMin: 10, rMax: 22, seed: seed + 1 });  // back row: lighter
  scallopLine(B, { base: 0.74, tone: 1, lit: 2, rMin: 7, rMax: 16, seed: seed + 2 });  // front row: darker, lit rim
  plateTexture(B, 1, 2, seed, { amount: 0.3 });  // broad streaks, no noise
  B.flush(mid, MID_T);
} });
```

### 8.8 Backdrop with emitters

Blocky masses with lit windows: the far emitters are baked emissive px (they feed bloom and a little GI).

```js
const NEAR_T = planeTones(STONE, Z.BG1, SKY[2], 2, { strength: 0.5 });
RAMPS.push(NEAR_T);
STAGES.push({ name: 'skyline', paint(ctx) {
  const L = ctx.layers.near, P = new Plate(L.w, L.h);
  const blocks = skyline(P, { base: 0.87, tone: 1, edge: 2, minH: 50, maxH: 130, gap: 0.4, seed: ctx.seed + 5 });
  P.flush(L, NEAR_T);
  for (const b of blocks) windowGrid(L, b[0], b[1], b[2], b[3], { colors: [GLOW[2], GLOW[1]], lit: 0.25, emis: 140,
    emisGI: 0, seed: b[0] });  // glow, but no light pool on the plane
} });
ENV.bloom = { ...ENV.bloom, emissive: 0.25 };  // many small emitters: else a bloom disc round each
```

### 8.9 Sky (painted) and what is seen through openings

A sky is never one colour or a few wide stripes. Build it from blocks: a banded gradient with undulating edges and a
glow round the light, cloud masses lit from one side, and for night stars, a disc, a sheet of light.

**Which sky.** A layer painted at z ≥ 0.97 (`SKY_SNAP_Z`; use `Z.SKY`, 1.0) is sky: unlit and never fogged, its
colours exact. Below 0.97 a layer is a lit, fogged far plane. The env sky (`sky.top / bottom`) is a smooth gradient that the palette snap cuts into a few wide
hard bands: use it only for slivers seen through openings. A `sky.glow` block REBUILDS every sky px from env numbers:
with a painted sky give the env no glow block (or `levels: 0`). Put every sky, cloud and star colour in the palette.

```js
const SKYT = rampFrom([0x2a3050, 0x6a6a90, 0xc89a8a, 0xf2c89a], 9);  // placeholders: top → horizon
const CLOUD = rampFrom([0x3a3456, 0x8a7090, 0xe8a890, 0xfff0d8], 5), STAR = [0x5a6480, 0x9aa4c0, 0xe8ecff];
const CURT = veilTones([SKYT[2]], 0x80e0c0, [0.15, 0.3, 0.5, 0.75], 'add');  // a light sheet: faint → bright
RAMPS.push(SKYT, CLOUD, STAR, CURT);
let BRIGHT = [];  // bright stars, for the twinkle
STAGES.push({ name: 'sky', paint(ctx) {
  const S = ctx.layers.sky, seed = ctx.seed;
  skyGradient(S, 0, 0, W, H, SKYT, { seam: 5, warp: 7, glow: { x: 470, y: 230, r: 240, ry: 140, steps: 2.5 }, seed });
  BRIGHT = starField(S, 0, 0, W, 150, STAR, { density: 10, seed, mask: (x, y) => !(x > 200 && y < 120) });
  discBody(S, 110, 60, 12, CLOUD, { light: [1, -0.3], phase: 0.3, seed });  // moon / planet: lit side
  lightCurtain(S, { x0: 220, x1: 560, y: 110, len: 70, tones: CURT, seed });  // dir −1: streaks rise
  const P = new Plate(S.w, S.h);  // clouds last: they cover what is behind
  cloudField(P, { top: 120, bottom: 200, cover: 0.4, cell: [120, 18], tones: { shade: 1, body: 2, lit: 3, rim: 4 },
    light: [1, 0.8], seed: seed + 3 });  // light: direction TOWARD the light
  P.flush(S, CLOUD.slice(0, 4));
} });
FRAME.push((r, t) => {  // twinkle: a few bright stars blink, whole cycles
  r.fx.style({ blend: 'add', lit: false, gain: 1, z: Z.SKY });
  for (let k = 0; k < BRIGHT.length; k += 2)
    if (pulse(t, T, 1 + (k % 3), hash2(k, 5, 1), 0.15)) r.fx.rect(BRIGHT[k], BRIGHT[k + 1], 1, 1, STAR[2], 0.6);
});
```

- **Bands**: 6–10 tones for a full-height sky (`curve` > 1 packs them toward the horizon); `warp` 5–8 px; seams ≤ 6 px.
- **Clouds**: wide cells ([90–140, 12–24]) for banks and streets, taller ones for towers; two fields at two heights
  read as depth (the lower one lighter, smaller). Lit tones face the light; never outline them.
- **Stars** are the one lone-px exception. Keep them off clouds and the horizon glow (`mask`), thin toward the
  horizon (`fade`). The bright ones get `emis` 90 (option `emis`) and bloom a little: if they swell into round blobs,
  lower `emis` (≤ ~60, `light.md` §15) or `env.bloom.emissive` (§8.8).
- **A sheet of light** that must move: `fx.plume` across the sky with a tall, narrow noise cell (§8.18).
- **Smoke, steam and drifting cloud** are connected masses that taper, never separate discs or slabs: `createPuffs`
  and `createJet` (presets `'smoke'`, `'steam'`: stepped puffs lit by the scene, one column that thins toward its
  tip), `createCloudDrift` (a `'wisp'` is a lens of one-row rects with tails), `life.md` §2–§3.
- **Glow direction.** The glow moves the tone index toward the BRIGHTER end of `tones`, whatever the order. A sky that
  is brightest at the top (under a water surface, inside a cave mouth looking up, fog lit from above) needs nothing
  special: list its tones top → bottom (bright first) and the glow still brightens. `glow.toward: 'dark'` darkens
  instead (a storm core, a shadowed patch). On a Plate (tone INDICES, §8.23) the list is just numbers: say
  `toward: 'end'` or `'start'`.
- **Big empty stretches** of sky (more than ~a third of the frame) need large soft structure, wisps and distant
  silhouettes, not more noise: §8.21.

**A disc behind things (moon, sun, planet)** must read as ONE whole body. Painted first and then covered by fog-toned
cloud plates, a noise-masked fog band and tree crowns near its value, it comes out chopped into blotches.

| what crosses it | do | never |
|---|---|---|
| haze, a cloud wisp, a fog band | paint it INTO the disc: `discBody(…, { haze: (x, y) => density, hazeTo: 1 })` with the density the clouds beside it use; keep those clouds off the disc's px | opaque plates or a masked band over it in tones near its value |
| silhouettes (a branch, a ridge, a roof) | one or two clean shapes in the darkest 2 steps of their ramp, crossing its edge rather than its middle | fog-toned crowns or trunks over it (they read as holes); many thin crossings |
| a per-frame veil | keep it off the disc, or `dither: 0` there | a dithered veil edge across the rim |
| its reflection | mirror the sky into the water BEFORE painting the disc; lay its path with `streakField` (`focus` under it) | a mirrored second disc |

```js
const MOON = rampFrom([0x5c6478, 0x9aa0a8, 0xd2d2c8, 0xf4f0e0], 6);  // placeholders
RAMPS.push(MOON);
const WISP = (x, y) => Math.max(0, 1 - Math.abs(y - 92) / 8) * valueNoise(x * 0.03, y * 0.15, 3);  // a band across it
STAGES.push({ name: 'moon', paint(ctx) {  // after the sky stage (and after its water mirror)
  discBody(ctx.layers.sky, 470, 90, 22, MOON, { light: [-0.4, -0.3], seed: ctx.seed, haze: (x, y) => WISP(x, y) * 1.4, hazeTo: 1 });
} });
```

Check it after the bake: `discCover(BAKED.buffers.sky, [BAKED.buffers.mid, BAKED.buffers.near], 470, 90, 22, MOON)`
→ `pieces` ≤ 2 and `nearValue` ≤ 0.1.

### 8.10 Foreground frame (framing masses)

The nearest plane: the darkest values in the picture, massed at the edges, never over the action. It must HOLD
something: shaped parts the light can model (rock facets, beam lips, leaf clusters with gaps), never round blobs
(ellipses and noise thresholds read as bubbles) and never a flat band of ink. The `frame*` builders give each part
its own normal; put them on a lit framing layer so the key models them at a share of its strength.

```js
const INK = rampFrom([0x07080c, 0x141820, 0x242c38, 0x384452], 6);  // placeholder: the darkest plane's own ramp
RAMPS.push(INK, litRamp(INK, [0.7, 0.66, 0.6], { fill: ENV.ambient.near, steps: 4, from: 0, to: 1 }));
LAYERS[5].z = 0.24;  // the bench's 'front' layer: lit, not flat ink
STAGES.push({ name: 'frame', paint(ctx) {
  const F = ctx.layers.front, seed = ctx.seed;
  F.brush({ z: 0.24, occ: 0 });
  frameRock(F, { x: 50, y: 362, w: 150, h: 80, n: 8, lean: 0.25, ramp: INK, body: 2, seed });  // a pile, bottom-left
  F.brush({ z: 0.235 });  // the nearer rock last, a byte nearer
  frameRock(F, { x: 130, y: 362, w: 90, h: 40, n: 6, lean: -0.3, ramp: INK, body: 2, seed: seed + 1 });
  bladeFan(F, 170, 362, { n: 9, len: [16, 34], width: 4, spread: 1.5, ramp: INK, body: 2, seed });
  frameMember(F, 612, -4, 620, 210, 14, { ramp: INK, body: 2, seed });  // a post, right edge
  frameMember(F, 500, 22, 644, 22, 9, { ramp: INK, body: 2, joints: 30, bolts: 15, seed });  // a beam across it
  frameLeaves(F, { x: 530, y: 26, dir: [-0.3, 1], reach: 80, clusters: 4, ramp: INK, body: 2, seed: seed + 2 });
} });
```

| rule | numbers |
|---|---|
| depth | z .2–.26: lit at a share of the key, so facets and lips read (`fgLight` .1 at z .18 rising to full at .28). z < .18 is the flat framing band: one ink with `env.frame` (detail there never shows), `fgLight` without it. Pure silhouettes only there. `occ 0` |
| value | the darkest 2–3 steps of its own ramp (cool or warm ink, not black: true black under ~0.5 % of the frame) |
| area | 10–20 % of the frame (a still: 1–2 corners; a game: scene ends and corners, the centre under 5 %) |
| silhouette | breaks every 30–60 px: a notch, a gap showing the scene, a part standing out of the edge (grass, a post, a leaf cluster) |
| a full-width band (a counter front, a lintel, a ceiling, a bank) | members with joints and lips, things on it or hanging off it, gaps; never one rectangle |
| a dark scene (night, a cave, dim dusk) | a weak key cannot model z .2–.26, and the masses vanish into the dark: rim them from a light near them (a soft `'point'` placed so its edge grazes them), or paint them as ink in two or three unlit tones (§8.30) with a 1 px lit edge row on the side toward the light. Pale grey framing means its lit ramp was built for a stronger key than the scene has: build it from the real key (`litRamp(INK, key colour × intensity)`) |

**Ink in two or three tones:** §8.30. For ink that must hold one exact tone under any light, give the painter
`unlit: true` (a material that ignores key, fill and lamps: `light.md` §18) instead of tuning `env.frame`.

### 8.11 Fog and haze

Atmosphere is not painted: fog hazes everything behind the play plane by depth (24 / 48 / 70 % at BG1 / BG2 / BG3),
shafts add frozen god rays from a source anchored in far-layer px. Mist, smoke and dust walls that have a shape or
move are volumes (§8.18). Put the fog colours (or near neighbours) in the
palette. Plane tones + full fog add up: use `planeTones(…, { strength: .5–.6 })` with fog on.

```js
ENV.fog = { near: hexToLinear(SKY[1]), far: hexToLinear(SKY[3]), start: 0.6, density: 1 };
ENV.well = { x: 470, parallax: PARALLAX.BG3 };  // the light source, in FAR-layer px
ENV.shafts = { mode: 'parallel', dir: [-0.3, 1], color: [1, 0.92, 0.78], intensity: 0.5, levels: 3,
  source: { x: 0.74, y: 0, radius: 0.12, radiusY: 0.8, power: 2 }, streak: { contrast: 0.2 } };
```

**Fog lying in bands** (on water, in a valley, between rows of trees) is a FORM, not one flat mid-tone area (a flat
band became the largest single-colour region of a test frame: 6.7 % against the 2.5 % bar). `fogBank` paints it as
tone indices: a rolling top of lobes at two scales with a lit rim on the side facing the light, the body, deeper
patches in its lower half, wisps lifting off the top, a fringe that breaks into streak rows, and shaped glows round
emitters inside it (wider than tall: never discs). Put it on its own layer between two planes, so what is behind sinks
into it and what is in front stands out of it.

```js
const FOGT = [0x2a3850, 0x38485f, 0x56687e, 0x8a826e];  // deep, body, lit rim, glow (placeholders)
RAMPS.push(FOGT);
STAGES.push({ name: 'fog bank', paint(ctx) {
  const P = new Plate(W, H);
  fogBank(P, { top: 236, depth: 22, roll: 8, cell: 90, light: [0.5, -1], lights: [300, 244, 18], seed: ctx.seed });
  P.flush(ctx.layers.mid.brush({ z: Z.BG2, occ: 0 }), FOGT);  // tone k → FOGT[k − 1]
} });
```

- Values: 3–4 tones a step apart, the rim the lightest, the deep tone a step over what is behind it.
- **Fog that changes during play** (it rolls in, thins at dawn): recolour the baked bank with `createToneClock` (keys =
  the same Plate, thin → thick colours, §8.23), change env fog and light with the env blend (`references/light.md` §17).
  A per-frame veil for the moving part is drawn BEHIND the actors: `fx.style({ z: Z.WALL − 0.01 })`. A veil at
  `z: 0` lies over the actors and greys them.

| fx style | what it does | use it for |
|---|---|---|
| `z: 0` | on top of everything, actors included | glints, sparks, marks over the action |
| `z: Z.WALL − 0.01` (or a layer's z) | hidden behind anything nearer: actors stay whole | volumes, beams, fog in the play band |
| `lit: true` | × the scene light at the px (ambient, key, GI): in the dark it vanishes | dust or smoke in lit areas |
| `lit: false` | its own colour | reflections, ripples, glows, marks that must read at night |

### 8.12 Light with an emitter

A light = emissive px (what you see glow) + an `addLight` (what it lights) + bloom (the air around it). Keep the GI
level of flickering px constant (`emisGIOcc`), flicker the flame, step the cast light in a few levels (≤ ±10 %).

```js
const LAMP = { x: 252, y: 250 };  // world px of the flame
STAGES.push({ name: 'lamp', paint(ctx) {
  const P = ctx.layers.play;
  P.brush({ z: Z.PROP, occ: 0, emis: 0 }).rect(LAMP.x - 1, LAMP.y + 4, 2, 50, STONE[2]).rect(LAMP.x - 4, LAMP.y - 5, 8, 2, STONE[2]);
  P.brush({ occ: emisGIOcc(160), emis: 120 }).rect(LAMP.x - 2, LAMP.y - 3, 4, 7, GLOW[2]);  // a lamp body: emis 90–130
  P.brush({ z: Z.SURFACE, occ: 255, emis: 0 });
} });
FRAME.push((r, t) => {
  const f = 1 + 0.03 * Math.round(2 * wave(t, T, 7) + wave(t, T, 13, 0.3));  // whole cycles per loop, 7 levels
  r.addLight({ x: LAMP.x, y: LAMP.y, color: hexToLinear(0xffb062), intensity: 1.6 * f, radius: 140, kind: 'point' });
});
```

**Flicker** the emitter's own px (a two-level flame shape) and keep a smooth swing of the cast light within ±5 %: a whole-room light that
steps visibly reads as a strobe. Stepped cast light in a loop uses `stepFlicker(t, T, hz)` (§8.29): its steps change
half a step off the seam, so no step lands on the loop's last frame.

**Area emitter.** Light a big emitter (window, screen, dial, fire pit) with soft samples ON its frame (`offset` 0–2;
leave `samples` out, the edge length sets it); one central light sits in its own bars and is soaked. Bars and frame in
the darkest steps, `occ 0`. Where its light lands out of view: a landing light; a visible beam: §8.18 (`light.md` §7).

```js
const WIN = { x: 96, y: 150, w: 44, h: 60 };
STAGES.push({ name: 'window', paint(ctx) {
  const P = ctx.layers.play;
  P.brush({ z: Z.WALL - 0.01, occ: 0, emis: 150 }).rect(WIN.x, WIN.y, WIN.w, WIN.h, GLOW[2]);
  P.brush({ emis: 0 });
  for (let x = WIN.x; x < WIN.x + WIN.w; x += 14) P.rect(x, WIN.y, 2, WIN.h, STONE[1]);
  P.rect(WIN.x, WIN.y + 28, WIN.w, 2, STONE[1]).brush({ z: Z.SURFACE, occ: 255 });
} });
FRAME.push((r) => addAreaLight(r, { shape: 'rect', ...WIN, edges: 'lrb', offset: 2,
  color: hexToLinear(0xffc890), intensity: 0.5, radius: 130 }));  // every sample counts against the 12-light budget
```

### 8.13 Particles

Draw air (motes, dust, weather, drifting volumes) under `fx.style({ air: true })`: `fx.skipAir = true` then drops it
and keeps every glow, so a rigid-light check can look at the background without it.

**Games and films replayed from 0: simulated.** `createParticles` is deterministic per seed and call order, never
periodic: create the pool in `RESET`, `ps.update(dt)` in `TICK`, `ps.drawInto(r.batch, r.fx)` in `FRAME`. Marks ≥ 2
px; emissive ones tiny. Named presets (`defineEmitters`: smoke, embers, sparks, dust, motes …), emitters bound to
lit places (`createAmbience`) and bursts from gameplay events (`bridgeLife`): `life.md` §1–3.

**Seamless loops (t = T equals t = 0): no simulated state.** `createLife({ loop: T })` and `createWind({ loop: T })`
run every kit closed-form (`life.md` §4); by hand, `loopParticles`: age = `frac(t / life + phase)`, `life` snapped to
a divisor of T. Hoist the callback (a closure per frame allocates).

```js
const MOTES = loopParticles({ count: 40, life: 3, T, seed: 3 });
let MFX = null, MT = 0;
const mote = (/** @type {number} */ i, /** @type {number} */ age, /** @type {number} */ r1, /** @type {number} */ r2) => {
  const x = 60 + r1 * 520 + loopWind(r1 * 600, MT, T, 6), y = 296 - age * 150 - r2 * 50;
  MFX.rect(Math.round(x), Math.round(y), 2, 1, GLOW[3], 0.7 * Math.sin(Math.PI * age));
};
FRAME.push((r, t) => { MFX = r.fx; MT = t; MFX.style({ blend: 'add', lit: true, gain: 1.3, z: 0.2 }); MOTES.each(t, mote); });
```

### 8.14 Animated layer pixels

(a) Strands, banners, grass on / in front of the play plane: draw per frame with the Batch, swayed by a periodic
wind. (b) A baked px that changes state (a sign switches, a tile breaks): edit the CPU buffer, re-upload that rect.
Behind the play plane keep time changes to switching emitters. Many baked emitters switching in turn (windows at dusk,
a row of lamps): `createEmitterSwitch` does the bookkeeping (`light.md` §17).

```js
const VS = makeStyle({ z: Z.PROP, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
const VX = new Float32Array(8), VY = new Float32Array(8);
let signOn = -1;
FRAME.push((r, t) => {
  r.batch.style(VS);
  for (let v = 0; v < 7; v++) {  // (a) vines under the ledge
    const x0 = 280 + v * 14, len = 12 + ((hash2(v, 3, 7) * 30) | 0), w = loopWind(x0, t, T);
    for (let k = 0; k < 8; k++) { const d = (k / 7) * len; VX[k] = x0 + swayAt(d, len, w, 3); VY[k] = 184 + d; }
    r.batch.polyline(VX, VY, 8, 1, LEAF[3]);
  }
  const on = pulse(t, T, 2, 0, 0.7);  // (b) a sign that switches twice per loop
  if (on === signOn || !BAKED) return;
  signOn = on;
  BAKED.buffers.play.brush({ z: Z.WALL - 0.01, occ: 0, emis: on ? 200 : 0 }).rect(176, 120, 14, 6, on ? GLOW[2] : STONE[2]);
  r.updateLayerRect('play', 176, 120, 14, 6);
});
```

### 8.15 A liquid surface

**Start from the operator:** a liquid, wet or polished surface is a material with `light: { reflect, receive, gloss }`
plus a reflection of each plane in that plane (`references/light.md`, Reflection), moved by a field
(`references/motion.md`, Fields). Without those three a liquid reads as a painted band. The block below is the
kit path on one small recess: a recess painted after its surround needs the z-test off, and the surface life
(glints, ripples) is per-frame fx.

```js
const POOL = { x0: 128, x1: 236, y: 304, d: 12 };
STAGES.push({ name: 'water', paint(ctx) {
  const P = ctx.layers.play;
  P.brush({ z: Z.SURFACE + 0.03, occ: 0, ztest: false });  // deeper than the floor it is cut into
  for (let y = POOL.y; y < POOL.y + POOL.d; y++) for (let x = POOL.x0; x <= POOL.x1; x++)
    P.put(x, y, y === POOL.y ? SKY[4] : ditherPick(x, y, (y - POOL.y) / POOL.d, SKY[2], STONE[2], { width: 0.3 }));
  P.brush({ z: Z.SURFACE, occ: 255, ztest: true });
} });
FRAME.push((r, t) => {
  r.fx.style({ blend: 'add', lit: false, gain: 1, z: 0 });
  for (let x = POOL.x0 + 4; x < POOL.x1 - 4; x += 7)  // glints: 2 px dashes blinking in turn
    if (pulse(t, T, 3, hash2(x, 1, 7), 0.3)) r.fx.rect(x, POOL.y + 2 + (x % 3), 2, 1, SKY[5], 0.45);
  const k = cycle(t, T, 2);  // a ripple, 2 per loop
  r.fx.ring((POOL.x0 + POOL.x1) / 2, POOL.y + 6, 4 + k * 40, 1, SKY[5], 0.4 * (1 - k), 0.2);
});
```

**Reflections.** Still water shows the SKY (lighter) with the silhouettes darker in it, and every light as a broken
vertical streak. Each depth has its OWN waterline: a far shore's reflection hangs from the far waterline and moves with
the far layer. So:

| what reflects | how | why |
|---|---|---|
| the sky | `reflectBand(sky, sky, …)` from the horizon to the bottom of the sky layer (exact colours) | it is the water's base colour everywhere |
| each background plane | `reflectBand(L, L, …)` below ITS waterline, in its own px, a step or two darker (`tone`) | one baked mirror in the play layer moves at parallax 1 under far things that move at .25–.75: it slides |
| what stands on the near waterline and moves (actors, a floating platform, posts, lamps) | `fx.mirror` per frame, `src` = the play band | baked, it cannot follow a bob or a walk |
| lights | `fx.streak` under each, as long as the light is high above the water | |

Leave the play layer EMPTY over open water (or paint only its own reflections and marks): every nearer layer that
paints water rows hides the reflections of the layers behind it.

```js
const WLINE = { far: 220, mid: 250, near: 300 };  // waterline of each plane (layer px; fixed camera)
STAGES.push({ name: 'reflect', paint(ctx) {  // after the planes are painted
  const down = createStepper([STONE, EARTH, LEAF, SKY]), seed = ctx.seed;
  const S = ctx.layers.sky, F = ctx.layers.far, M = ctx.layers.mid;
  reflectBand(S, S, { x: 0, y: WLINE.far, w: W, h: H - WLINE.far, srcY: WLINE.far, gap: 0, jitter: 0, emis: 0.4 });
  reflectBand(F, F, { x: 0, y: WLINE.far, w: W, h: 40, srcY: WLINE.far, tone: (c) => down(c, -1), gap: 0.4, seed });
  reflectBand(M, M, { x: 0, y: WLINE.mid, w: W, h: 70, srcY: WLINE.mid, tone: (c) => down(c, -2), gap: 0.35, seed });
} });
const MIR = { row: 1, jitter: 1, gap: 0.45, stretch: 1, src: [Z.FRONT - 0.05, Z.WALL], seed: 4 };  // hoisted
FRAME.push((r, t) => {
  const step = Math.floor(cycle(t, T, 1) * T * 6);  // 6 re-rolls a second, whole per loop
  const bob = Math.round(1.2 * wave(t, T, 2)), top = WLINE.near - 5 + bob;  // a platform rides 1–2 px
  r.batch.style({ z: Z.PROP, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
  for (let y = top; y < WLINE.near; y++) r.batch.rect(200, y, 40, 1, y === top ? EARTH[5] : EARTH[3]);  // cut at the line
  r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.PROP + 0.02 }).mirrorStyle(MIR)
    .mirror(0, WLINE.near, W, H - WLINE.near, WLINE.near, 0x8090b0, 0.85, step);  // tint: darker, cooler than the thing
  r.fx.style({ z: 0 }).rect(198 - (bob > 0 ? 2 : 0), WLINE.near, 44 + (bob > 0 ? 4 : 0), 1, SKY[4], 0.8);  // contact line
  for (let k = 0; k < 16; k++) {  // ripples: UNLIT, in the sky's lighter tones
    const y = WLINE.mid + 6 + Math.floor(hash2(k, 7, 1) * 100), x = Math.round((hash2(k, 8, 1) * W + cycle(t, T, 1, hash2(k, 9, 1)) * 40) % W);
    if (pulse(t, T, 2, hash2(k, 10, 1), 0.7)) r.fx.rect(x, y, 4 + Math.round((y - WLINE.mid) / 10), 1, SKY[4], 0.7);
  }
});
```

- **`fx.mirror(x, y, w, h, srcY, tint, alpha, phase)`** copies the frame as the composite left it: a px d rows under
  `srcY` shows row `srcY − 1 − d · stretch`, rows shifted by up to `jitter` px, a share dropping out toward the bottom
  (`gap`), re-rolled by a whole `phase`. `src: [z0, z1]` copies only px of that depth band; `style({ z })` keeps it off
  things nearer than the water. Emissive lamps and their bloom come along, so a lamp on the dock reflects as it glows.
- **Ripples on dark water are reflections, not lit surfaces**: `lit: false`, coloured from the sky (or the light) they
  reflect. Drawn `lit: true` they are multiplied by the night light and vanish.
- **Floating things.** Cut them at the waterline (draw only the rows above it), or, over water painted on the play
  layer, draw them at a z just FARTHER than the water: the water hides the part under the line. A 1 px lighter contact
  line that widens when the thing sinks, and its reflection (`fx.mirror`) bobbing with it, sell the float.
- Order in the bake: sky, then silhouettes (`tone` one or two steps darker), then near edges. A light h px above the
  water reflects h px below it. `keep(x, y)` limits a reflection to a puddle's mask. `stretch` > 1 compresses the
  image toward the line: a strip h px deep seen in SECTION shows only h × stretch px above it, so a thin one sets
  `stretch` = px of scene to show / px of strip, or it mirrors just its own bank (`light.md` §19).
- Wet ground (no standing water): only short streaks under lights (≈ the light's height × 0.3), no mirrored silhouettes.
- **Open water** (a large share of the frame) is a calm area: mirrored sky plus soft swells, swell lines, a lit path,
  shimmer and caustics (§8.21).
- Add the streak colour mixed over the water (`veilTones(…, 'add')`) to the palette.

### 8.18 Soft volumes (mist, steam, smoke, dust walls, light sheets)

A soft volume fails through the palette snap in three ways: alpha discs turn into rings, noise drawn as rects turns
into blocks, and a thin colour over a saturated one snaps to an unrelated hue. `fx.veil` / `veilRect` / `plume` draw
it the way this style needs: a DENSITY (shape falloff × noise) resolved to 2–4 FLAT levels, the seams between levels an
ordered dither anchored to the layer, the edge that faces the light a step brighter. Its colours: `veilTones`.

| knob (`fx.veilStyle`) | mist bank | smoke / steam | dust wall, a front of weather | light sheet |
|---|---|---|---|---|
| shape | `veilRect` wide, low | `plume` (base → top, r0 → r1, `bend`, `fade`) | `veilRect` tall | `plume` across the sky |
| `cell` | [48–64, 8–10] | [10–16, 10–16] | [24–32, 18–24] | [3–5, 40–50] |
| `levels` / `grain` / `edge` | 3 / .75 / .9 | 3 / .7 / .55 | 4 / .8 / .35 | 3 / .9 / .7 |
| `shade` (lit side) | 0 | .3–.4 | .4–.5 | 0 |
| blend | alpha, `lit: true` on the play plane | alpha, `lit: true`; steam / spray `absorb` .2–.4 | `mix` when its hue is far from what it covers; `core` 1 to hide what is behind | `add`, `lit: false`, `z: Z.SKY` |

```js
const VCOL = { mist: SKY[4], smoke: STONE[6], curtain: 0x80e0c0 };
RAMPS.push(veilTones([SKY[2], SKY[3], STONE[4], LEAF[3]], VCOL.mist, [0.2, 0.4, 0.6]),  // levels × alpha
  veilTones([SKY[2], SKY[3]], VCOL.smoke, [0.3, 0.6, 0.9]), veilTones([SKY[1], SKY[2]], VCOL.curtain, [0.17, 0.33, 0.5], 'add'));
const MISTV = { levels: 3, cell: [56, 9], grain: 0.75, edge: 0.9, wrap: 8, seed: 1 };  // hoisted: no per-frame object
const SMOKEV = { levels: 3, cell: [14, 14], grain: 0.7, edge: 0.55, shade: 0.35, light: [-0.6, -0.8], wrap: 9, seed: 2 };
const SHEETV = { levels: 3, cell: [4, 46], grain: 0.9, edge: 0.7, parallax: PARALLAX.SKY, wrap: 40, seed: 3 };
FRAME.push((r, t) => {
  const fx = r.fx, u = t / T;  // 0..1 over the loop
  fx.style({ blend: 'alpha', lit: true, gain: 1, z: 0, air: true });
  fx.veilStyle(MISTV).veilRect(-20, 290, W + 40, 36, VCOL.mist, 0.6, -u * 8 * 56, 0);  // drifts one wrap per loop
  fx.veilStyle(SMOKEV).plume(450, 250, 500, 110, 6, 30, VCOL.smoke, 0.9, 40 + loopWind(0, t, T, 8), 0.35, 0, u * 9 * 14);
  fx.style({ blend: 'add', lit: false, z: Z.SKY });  // behind everything: only open sky shows it
  fx.veilStyle(SHEETV).plume(200, 60, 520, 40, 26, 34, VCOL.curtain, 0.5, 30, 0, u * 40 * 4, 0);
});
```

- **Levels, not gradients.** 2–4 levels; `dither` ≤ 0.3 of a level (wider reads as a checker over a slow gradient).
  `alpha` is the top level's opacity: the levels are alpha × 1/n … n/n.
- **Through the snap.** `alpha` mixes toward the volume colour: give the palette `veilTones(behind, color, levels)` for
  the colours it covers. `add` brightens and shifts hue over saturated colours: for light only, with its own mixes.
  `env.grade.dither` 0 keeps the levels flat.
- **Hue-safe air (`blend: 'mix'`).** A volume far in hue from what it covers (ochre smoke over a blue sky, a
  cyan beam over violet, red haze over green) goes grey-violet midway with `alpha`, even with every mix in the
  palette: that IS the linear mix. `fx.style({ blend: 'mix' })` draws `mixAir`: lightness mixes by the level, the
  hue stays the volume's own (close hues still mix normally). Palette: `veilTones(behind, color, levels, 'mix')`.
  It reads the frame before the fx pass: two `mix` volumes that overlap do not stack (the later one wins), and it
  writes opaque px (no `lit` falloff through it).

| air term | drawn by | its palette entries |
|---|---|---|
| fx volume (mist, smoke, a dust wall, a curtain) | `fx.veil` / `veilRect` / `plume` | `veilTones(behind, color, levels × alpha, 'alpha' \| 'add' \| 'mix')` |
| engine haze / god rays, depth fog | `env.shafts`, `env.fog` | `airRamps(behind, env, { fogAt })` (`gfx/palette.js`, `light.md` §14) |
| glints, caustics, streaks (light) | `fx.streak` / `fx.caustic` / additive rects | `veilTones(behind, color, levels, 'add')` |

- **Motion.** `ox` / `oy` move the noise, not the shape. Games: drift by time. Loops: `wrap: n` makes the noise repeat
  every n cells, so a drift of n × cell per loop is seamless (both axes); or move the offset round a circle.
- **Lit.** `lit: true` multiplies by ambient + key + GI at each px (dark in shadow, warm by a lamp whose `gi` > 0;
  the analytic `'point'` term is not in it, light.md §7): play-plane volumes. `shade`
  is the volume's own form: the edge facing `light` × (1 + shade), the far edge × (1 − shade).
- **Steam, spray, dust in mixed or weak light.** A lit `alpha` volume lays a grey film wherever the light is weak (it
  replaces the scene by alpha and adds only the dim lit colour); an unlit one is a flat pasted-on white. Vapour
  scatters light: draw it `lit: true` with `absorb` .2–.4 (`fx.style`): it adds its lit colour but dims the scene behind
  only by alpha × absorb, so it glows by the lamp and stays clear in the dark. Palette: `veilTones(behind, c, levels,
  'scatter', absorb)` with c = the volume colour × each big light's colour. Side by side on three columns in a lamp-lit
  room: alpha lit reads grey, unlit reads pasted on, absorb .3 glows and stays translucent.
- **A volume that must HIDE what is behind it** (a dust wall in front of clouds, a smoke mass over a sign): `alpha` 1
  and `veilStyle({ core: 1 })`: inside the rim the density never drops below the top level, the body's border wobbles
  with the noise and the rim stays carved. Without `core` the noise carves holes everywhere, and with `blend: 'mix'`
  each hole keeps the lightness of what it covers (the cloud shows through). The solid body is one flat colour: lay
  billows over it with a second, lighter veil (`core` 0, alpha .4–.6). Emitters behind it still bloom through (bloom
  weighs the G-buffer's emissive byte): switch them off or keep them out from behind it.

```js
const STEAM = 0xe8ecf0, LAMP = [1, 0.62, 0.3];  // placeholders
RAMPS.push(veilTones([STONE[3], STONE[4], EARTH[3]], 0xf8c890, [0.2, 0.4, 0.6], 'scatter', 0.3),  // steam × the lamp
  veilTones([EARTH[2]], EARTH[4], [0.25, 0.5]));  // billows on the solid wall
const STEAMV = { levels: 3, cell: [12, 14], grain: 0.7, edge: 0.55, shade: 0.35, light: [0.8, -0.6], wrap: 9, seed: 4 };
const WALLV = { levels: 4, cell: [26, 20], grain: 0.8, edge: 0.4, shade: 0.4, light: [0, -1], core: 1, wrap: 8, seed: 5 };
const BILLOWV = { levels: 2, cell: [22, 16], grain: 0.9, edge: 0.5, dither: 0, core: 0, wrap: 8, seed: 6 };
FRAME.push((r, t) => {
  r.addLight({ x: 420, y: 230, color: LAMP, intensity: 1.6, radius: 220, kind: 'point' });
  r.fx.style({ blend: 'alpha', lit: true, gain: 1.6, z: 0, absorb: 0.3 }).veilStyle(STEAMV)
    .plume(330, 300, 340, 120, 7, 34, STEAM, 0.6, 30, 0.35, 0, (t / T) * 9 * 14);  // one wrap per loop
  r.fx.style({ blend: 'mix', lit: false, absorb: 1 }).veilStyle(WALLV).veilRect(-40, 60, 200, 250, EARTH[2], 1, (t / T) * 8 * 26, 0);
  r.fx.style({ blend: 'alpha' }).veilStyle(BILLOWV).veilRect(-30, 70, 170, 220, EARTH[4], 0.5, (t / T) * 8 * 22, 0);
});
```

**Shafts: engine light or an fx overlay.** Light that must land on things (a pool on the floor, a lit actor in the
beam) is engine light: `env.shafts` for haze outdoors, a soft `'point'` light (or area light, `light.md` §7) at the
opening and a second one where the beam lands. An fx beam is only the visible air. Hard additive triangles
(`fx.band` / `fx.poly`) drawn at z 0 read as a pasted overlay and cross the actors. Draw the air as a volume instead:

| knob | value | why |
|---|---|---|
| shape | `plume(opening → landing, r0 → r1)`, r1 ≈ 1.5 × r0 | a column that widens, not a wedge with ruled sides |
| `turn` | `'axis'` | the noise cell's long side follows the beam: streaks ALONG it |
| `cell` / `grain` / `edge` | [6–8, 60–80] / .4–.5 / .9–.95 | soft sides, a few long streaks, no hair |
| `levels`, alpha, `fade` | 3, .3–.4, .5–.6 | thins toward the landing in flat steps |
| style | `blend: 'add', lit: false, z: Z.WALL − 0.01, air: true` | only over the back wall: actors in front stay whole; rigid checks can drop it |

```js
const BEAMV = { levels: 3, cell: [7, 70], grain: 0.45, edge: 0.95, dither: 0.3, turn: 'axis', seed: 7 };
RAMPS.push(veilTones([STONE[2], STONE[3], STONE[4]], 0xfff0c8, [0.12, 0.24, 0.36], 'add'));
FRAME.push((r) => {
  r.addLight({ x: 150, y: 60, color: [1, 0.94, 0.8], intensity: 0.8, radius: 220, kind: 'point', soft: true });
  r.fx.style({ blend: 'add', lit: false, gain: 1, z: Z.WALL - 0.01, air: true }).veilStyle(BEAMV)
    .plume(150, 60, 300, 300, 34, 56, 0xfff0c8, 0.36, 0, 0.55);
});
```
- **Behind the play plane** (a bank on a far layer): `parallax` = that layer's parallax, the shape placed with
  `liveFromLayer` (§8.19) and `z` just nearer than the layer. Noise, dither and shape then scroll with the layer and pass
  `scripts/rigid.mjs` (measured: 0.00 % light change; the same bank anchored to the play plane: 7 %).
- Static haze stays the engine's fog (§8.11); a volume is for what has a shape or moves.

### 8.19 Per-frame things on a background layer

A blinking window on a far building, a cart on a far road, a bird over a distant ridge, smoke from a far chimney:
draw them per frame where their layer px lands for this frame's camera, with that layer's z so nearer layers cover
them. Then they scroll exactly with the layer and stay rigid.

```js
const P_MID = { x: 0, y: 0 };
FRAME.push((r, t) => {
  liveFromLayer(P_MID, 200, 120, PARALLAX.BG2, r.camera);  // layer px (200, 120) of the 'mid' layer
  r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.BG2 });  // an opaque palette colour: survives the snap
  if (pulse(t, T, 3, 0, 0.5)) r.fx.rect(P_MID.x, P_MID.y, 3, 3, GLOW[2], 1);
});
```

- With a fixed camera at (0, 0) the result is the layer px itself; the call makes the code right for any camera.
- An actor that lives on a far layer: move it in that layer's px, convert per frame, draw it with the Batch at that
  layer's z (`styleZ`), scale its size and value like the plane (smaller, fewer tones, hazed: `planeTones`).
- `liveToLayer` inverts the mapping (which layer px is under a world point). `layerToWorldX / Y` (anim) are the same
  formula as scalars (`characters.md` §6.3).

### 8.20 Seamless pans (a loop whose camera travels)

A loop can scroll one way: the camera travels `dx` px per loop and jumps back at the seam. That is seamless when every
layer repeats with period p × dx (p = its parallax). `loopPan` checks the numbers and drives the camera; `tileLayer`
and `ridgeline({ period })` make the layers repeat.

```js
const pan = loopPan({ T, dx: 1280, parallax: [0, PARALLAX.BG3, PARALLAX.BG2, PARALLAX.BG1, 1] });  // throws if p·dx is not whole
// on the bench: LAYERS[0].parallax = 0 (the sky never moves); the grid (and its rects) W + pan.dx wide. Every other
// layer: paint one period, then tile it (this stage runs last).
STAGES.push({ name: 'tile', paint(ctx) {
  const far = ctx.layers.far, A = new Plate(far.w, far.h);
  ridgeline(A, { base: 0.5, amp: 0.2, tone: 2, lit: 3, seed: ctx.seed, period: pan.period(PARALLAX.BG3) });
  A.flush(far, [STONE[3], STONE[4], STONE[5]]);
  for (const name of ['mid', 'near', 'play']) tileLayer(ctx.layers[name], pan.period(ctx.defs[name].px));
} });
// camera: scene.camera.interp = (alpha, out) => pan.at(clockSeconds, out)  (formats.md §5: a camera from the clock)
```

- Things that cross the seam of a layer: paint them at x and x + period (or paint by `x % period`), then tile.
- Actors, lights and fx on a repeating layer: draw the copy nearest the view, `wrapNear(x, cam.x + W / 2, pan.period(1))`
  (for a layer of parallax p use `cam.x · p + W / 2` and that layer's period). A walker in a pan crosses k whole periods
  per loop (k = 0: it walks with the camera).
- Weather sheets: `span = pan.span(p, W)`, plus `pan.drift(p, span) · t / T` on every position. Veils behind the
  play plane: `wrap` × cell = a divisor of that layer's period.
- Choose dx so the farthest tiled layer's period is ≥ 1.5 views (a 160 px period repeats visibly), or put it at
  parallax 0. Background light must repeat too: avoid light terms placed in far-layer px (`env.well`, shaft sources)
  unless they repeat; check the seam with `record.mjs --motion` (seam ≈ 1× the mean change; measured 1.1× tiled, 3.2×
  untiled).
- Cheaper alternative: an out-and-back camera (eased there and back): no tiling, but the motion reverses.

### 8.21 Calm big areas

Any open expanse that covers a third of the frame or more goes dead as one flat colour, and noisy as speckle. It
reads rich with five things, whatever the expanse is:

1. **Large soft shapes** in 2–3 close values with clean, narrow seams (`softField`, or a slow pattern at a large
   cell on the surface itself).
2. **Lines that follow the surface**: marks laid in the surface's own coordinates, so they pack toward the horizon
   when it recedes (`streakField`, or `patternOf('streaks')` on a `formPlane({ horizon })`).
3. **Distant silhouettes** a step off the haze (`planeTones`, `veilTones`), on the plane behind.
4. **Light that moves over it** (`fx.shimmer`, `fx.caustic`, a lit path under a light) or, where the surface
   mirrors, its reflection moved by a field (`light.md` §19).
5. **A few sparse motes** (`loopParticles` under `fx.style({ air: true })`).

| element | settings that worked, relative to the frame | fails when |
|---|---|---|
| soft shapes (`softField`) | 3–4 tones, `amp` 1.2–1.5 steps; cells about half the short side wide and a 25th tall on a receding surface, a third by a tenth on an upright one; `seam` 2 px | `amp` > 2 (camouflage); cells under a sixth of the short side (noise) |
| surface lines (`streakField`) | `gap` 2 to 8–10 px, `len` up to a ninth of the short side, `density` 0.1–0.2, one lighter and one darker step | density > 0.3 (a ruled grid); 1 px dashes |
| a lit path | `focus` under the light, `boost` 6–8, the two brightest steps | wider than about an eighth of the view |
| silhouettes | 1–2 tones a step off the haze | more than 3 values, or detail finer than 2 px |
| shimmer (§8.22) | `row` 1, `amp` 1 over the open area; `amp` 2 on a lit path | `amp` ≥ 3 (the picture tears) |
| caustics (`fx.caustic`) | blend `add`, `width` 1, `fade` with depth; cells squashed where the surface is seen at a slant | `width` > 2 (a fill); on a surface no moving medium lights |
| motes | `S.count(6)`–`S.count(20)` in view, 2 × 1 px | more than about 30 as at 640 × 360, or 1 px |

- **Which plane it lives on.** A far expanse that takes its colour from the backdrop is painted on the backdrop's
  layer (colours stay exact, and it scrolls with it); a near one goes on its own lit layer (`occ` 0) with `litRamp`
  colours.
- **Moving light on it is light**, not paint: per frame, additive, anchored to the layer (`parallax`) so it stays
  rigid; it fades by dropping whole stretches of line, never by alpha.
- **A plain far plane or a wall of haze**: `softField` on a Plate with 2–3 indices, flushed with `planeTones` (§8.7),
  plus silhouettes one step off the haze.

### 8.22 Moving air (heat shimmer, air over water, a mirage, a wobbly pane)

`fx.shimmer(x, y, w, h, amp, phase)` shifts rows of the finished frame sideways by whole px inside the rect: no new
colours (a shifted px is still a palette colour), cheap (one copy of the frame per frame, only when used).

```js
const HEAT = { row: 1, cell: 10, edge: 0.4, parallax: 1, seed: 3 };  // above something hot: small cells, fast
const MIRAGE = { row: 2, cell: 48, edge: 0.25, parallax: PARALLAX.BG3, seed: 4 };  // a far band: wide cells, slow
const HP = { x: 0, y: 0 };
FRAME.push((r, t) => {
  r.fx.style({ z: 0 }).shimmerStyle(HEAT).shimmer(300, 190, 40, 110, 2, (6 * t) / T);
  liveFromLayer(HP, 0, 226, PARALLAX.BG3, r.camera);  // the band belongs to the far layer
  r.fx.style({ z: Z.BG3 - 0.01 }).shimmerStyle(MIRAGE).shimmer(HP.x, HP.y, W, 14, 1, (2 * t) / T);  // only far px move
});
```

- **Knobs** (`fx.shimmerStyle`): `row` px per moving row (1–2), `cell` px along a row after which the shift changes
  (0 = whole rows), `edge` share of the smaller half size over which the shift fades to 0 at the rim, `parallax` the
  layer the rows are anchored to, `seed`. `amp` px (1–2; ≥ 3 tears). `phase` has period 1: a game passes
  `time × speed`, a loop `k · t / T` with whole k (seamless).
- **Depth.** With `fx.style({ z })` > 0 only px farther than z move, and nothing nearer is pulled into them (an actor in
  front of a mirage stays whole).
- **Rigid.** Rows are anchored to their layer, and a shimmer is always AIR: `fx.skipAir` drops it, so
  `rigid.mjs --noair` passes with it in the scene.
- It bends the frame as it was BEFORE the fx pass: fx drawn the same frame are not bent, and two shimmers that overlap
  do not stack (the later one wins). For a refraction that must bend fx too, draw those fx on a layer instead.

### 8.23 A sky that changes over time (dusk falling, a storm coming, a day cycle)

A baked sky cannot be re-lit, and an fx rect darkening it turns its bands into off-palette mush. Paint it as TONE
INDICES on Plates, one Plate + colour list per KEY (day, dusk, night), and let `createToneClock` recolour the baked
layer in place between keys: each px switches from key A's colour to key B's at its own dither threshold, the switch
travelling through the layer as a narrow dithered front. Only changed rows are re-uploaded (`updateLayerRect`: no
re-freeze). Every px always shows an exact palette colour.

```js
const DAYC = rampFrom([0x4a6a96, 0x9ab4cc, 0xe8eee8], 8), DUSKC = rampFrom([0x2e2c58, 0x9a5a72, 0xf0a868], 8);
const NIGHTC = rampFrom([0x0a0c1c, 0x1a2040, 0x30365a], 8);  // placeholders: index k − 1 = tone k
RAMPS.push(DAYC, DUSKC, NIGHTC);
const KEYS = [];
let CLOCK = null;
STAGES.push({ name: 'sky keys', paint(ctx) {
  const idx = [1, 2, 3, 4, 5, 6, 7, 8];
  const plate = (gy) => {  // the glow where that key's sun is
    const P = new Plate(W, H);
    skyGradient(P, 0, 0, W, H, idx, { seam: 5, warp: 6, glow: { x: 470, y: gy, r: 260, ry: 120, steps: 2, toward: 'end' }, seed: ctx.seed });
    return P;
  };
  const A = plate(80), B = plate(250);  // the glow sinks with the sun
  A.flush(ctx.layers.sky, DAYC, { despeckle: false });
  KEYS.push({ plate: A, colors: DAYC }, { plate: B, colors: DUSKC }, { plate: B, colors: NIGHTC });
} });
FRAME.push((r, t) => {
  const u = (2 * t) / T;  // 0 day · 1 dusk · 2 night (a game: its own clock)
  if (!CLOCK && BAKED) CLOCK = createToneClock(BAKED.buffers.sky, KEYS, { sweep: 0.85, dir: 'down' });
  if (CLOCK && CLOCK.set(u)) r.updateLayerRect('sky', 0, CLOCK.y0, W, CLOCK.y1 - CLOCK.y0);
  ENV.sun.intensity = 1.3 - 0.5 * u;  // lit planes follow through the env (read every frame)
});
```

- **Keys.** Same Plate size for every key. Plates may differ (the glow sinks, clouds thin out); a tone 0 px is left as
  it is. Clouds: `cloudField` onto the same Plates with their own indices after the bands.
- **Front.** `sweep` 0 = an even dissolve of the whole layer (reads as a checker mid-way), 0.8–0.9 = a seam of
  1/5–1/10 of the layer moving `dir` ('down': dusk comes from the top; 'left' / 'right': a front crossing).
- **Water that mirrors the sky**: give the mirrored rows their own clock with `dir: 'up'` (split each key Plate at
  the waterline; `o.y` places it), so each mirrored row turns with the sky row it shows.
- **Far planes** follow with their own clock (keys = the same Plate, colours = `planeTones` per key). Lit planes follow
  through the env (`sun`, `ambient`: read every frame). Keep the [bg] env fields (`fog`, `shafts`, `sky.glow`)
  constant: changing them re-freezes the background; change the far planes' colours with a clock instead.
- **On the changing sky, draw per frame** what a key cannot hold: stars (positions from your own hash list, shown by
  count `hash < visibility`, never dimmer), the sun / moon disc and its glow (`fx.circle` + `fx.glow` at `z: Z.SKY`),
  windows that switch on (§8.14, `createEmitterSwitch` in `light.md` §17). Put every key's colours in the palette (3 keys × 8–12 tones).
- Cost (measured in Node): a full recolour of a 640 × 360 layer ~1.3 ms; a moving front (`sweep` .85) ~0.04 ms a
  frame, plus the upload of the rows it changed.

### 8.24 A bright open exterior (high key: open land, a big sky, distant ranges)

A bright day goes thin in three ways: a big flat sky, far planes washed into pale boxes by fog, and no darks. It
reads rich with: (1) a VALUE ANCHOR per plane (framing ink, a lit mid plane, far planes a step apart, the sky above
them); (2) DARKS in the near plane (framing masses, §8.10); (3) far silhouettes a step off the haze, each with its own
HUE and modelled by the key; (4) cloud MASSES lit from one side at two heights; (5) detail massed at the focus,
calm stretches between.

| plane | build | value / hue |
|---|---|---|
| sky (z 1) | `skyGradient` 8–10 tones, `curve` 1.3, a glow toward the sun; `cloudField` twice (high thin streets `cell` [170, 10], a heaped band [120, 34] with bellies); `cloudBank` on the horizon behind the ranges | deep at the top, pale at the horizon; cloud shade a step under the sky, lit tops the brightest values |
| far range (BG3) | the UNION of two `ridgeline`s (`freq` .003 and .009, `slope` 2–3): peaks of different heights, never a row of teeth; bare tops on the highest only; `reliefNormals` + `ledges` every 14–18 px, `shadeNormals` | a step under the horizon sky, cool |
| middle range (BG2) | rounder, lower, forested | its OWN hue (greener or warmer), a step darker |
| near hills (BG1) | broad; tree lines and hedges (`scallopLine`, small `rMin`/`rMax`) | darker and more saturated still |
| land (play) | seen from above: normals UP (`ny` −.7) and `occ 0`, or the key leaves it in half light and its body casts shadow over itself; fields as wide strips taller toward the viewer, each tilted ± .25 in `nx` so the LIGHT makes the patchwork; what stands on it and its shadow: `light.md` §22 | the brightest lit plane |
| focus | props, ruins, trees (`frameMember` + `frameLeaves` in mid tones), growth massed here; on the land: a nearer z (§4) | full range |
| frame | framing masses at z .24, 10–20 % of the frame | darkest |

Env: `fog.density` .35–.45 (not .8–1.1), `start` .55, `fog.form` .6–.7; `sun.face` .5–.6, `wrap` .9; a `litRamp` per
far plane with its own fog share (`light.md` §14). On a test scene, dark / mid / light planes went from 4.5 / 24 /
71 % (a smooth sky, two fogged tones per plane, round ink blobs) to 10.1 / 25 / 65 % and the flat share 74 → 27 %.

```js
const RANGE = rampFrom([0x1a2038, 0x3c4a74, 0x6a7ca4, 0x9eb0cc, 0xd0dae6], 10);  // placeholders: one hue per plane
const WOODED = rampFrom([0x0c1820, 0x1e3a40, 0x3a6062, 0x6a8e84, 0xa8c0ac], 10);
Object.assign(ENV, { fog: { near: [0.38, 0.5, 0.66], far: [0.6, 0.7, 0.8], start: 0.55, density: 0.4, form: 0.65 },
  sun: { ...ENV.sun, intensity: 1.55, wrap: 0.9, face: 0.55 } });
const SUN = ENV.sun.color.map((c) => c * 1.55 * 1.7);
RAMPS.push(RANGE, WOODED, litRamp(RANGE, SUN, { fill: ENV.ambient.far, fog: ENV.fog.far, fogAmount: 0.45, steps: 7 }),
  litRamp(WOODED, SUN, { fill: ENV.ambient.far, fog: ENV.fog.near, fogAmount: 0.25, steps: 7 }),
  ...mixRamps([LEAF.slice(2, 8)], [SUN], { fill: ENV.ambient.near, steps: 7, from: 0, to: 1 }));
STAGES.push({ name: 'ranges', paint(ctx) {
  const seed = ctx.seed, A = new Plate(W, H), B = new Plate(W, H);
  ridgeline(A, { base: 0.46, amp: 0.15, tone: 1, ridge: 0.6, freq: 0.0032, slope: 3, seed });  // big peaks
  ridgeline(A, { base: 0.51, amp: 0.09, tone: 1, ridge: 0.4, freq: 0.009, slope: 2.2, seed: seed + 1 });  // ∪ smaller
  ridgeline(B, { base: 0.6, amp: 0.07, tone: 1, ridge: 0.3, freq: 0.007, slope: 1.5, seed: seed + 2 });
  for (const [P, L, R, z, every] of [[A, ctx.layers.far, RANGE, Z.BG3, 16], [B, ctx.layers.mid, WOODED, Z.BG2, 11]]) {
    L.brush({ z, occ: 0 });
    const S = maskSurface(P.d, W, H, { edgeSolid: { bottom: true } });
    for (let i = 0; i < W * H; i++) if (S.solid[i]) L.put(i % W, (i / W) | 0, rampAt(R, 3 + textureStep(i % W, (i / W) | 0, seed, { mid: 0, small: 0, course: 4, run: 40, grain: 2 })));
    reliefNormals(L, S, { seed, round: 12, bulge: 8, bumps: [[0.012, 8], [0.05, 2]], grain: 0.5, ledges: { every, lip: 1, shade: 2, gaps: 0.7, wobble: 4 } });
    shadeNormals(L, S, { dir: ENV.sun.dir, reach: 60 });
  }
} });
STAGES.push({ name: 'land', paint(ctx) {  // land seen from above: faces up, no occluder
  const P = ctx.layers.play, seed = ctx.seed;
  for (let y = 250; y < 304; y++) for (let x = 0; x < W; x++) {
    const strip = Math.floor(Math.sqrt(y - 250) * 1.4), tilt = (hash2(Math.floor(x / 140 + strip * 0.7), strip, seed) - 0.5) * 0.5;
    P.brush({ z: Z.SURFACE, occ: 0, nx: tilt, ny: -0.72 }).put(x, y, rampAt(LEAF, 5 + textureStep(x, y, seed + strip, { mid: 0, small: 0.025, course: 2, run: 24, grain: 3 })));
  }
  P.brush({ nx: 0, ny: 0, occ: 255 });
} });
```

- **Fog is one step, not a wash.** With `density` ~1 the far planes come out as pale boxes of one or two values; the
  key's modelling (`fog.form`) and a plane's own hue need the lower density. Separate planes by value and hue in their
  ramps (`planeTones` / `litRamp`), not by more fog.
- **The sky is a third of the frame or more**: build it as structure (bands, two cloud heights, a bank on the horizon,
  a few birds as 3–5 px shapes drawn per frame), §8.9 and §8.21; lower the horizon for a game so the sky share drops.
- **Far planes stay lit without visible haze** where the key reaches them; how far-plane key light is gated: `light.md`
  (`sun.farWell`, `farWellRange`).

### 8.25 Ground contact shadows outdoors (props and actors on a side-view floor)

A short soft shadow under everything that stands on the ground anchors it in strong sun. `contactShadow`
(`anim/shadow.js`) draws the lower half of nested ellipses, from the ground row down, so nothing lands on the layer
above the ground (`full: true`, its 10th argument, gives the whole ellipse). Drawn at a prop's own depth (PROP .46
behind SURFACE .42) the ground HIDES it; drawn in front of the ground it also darkens whatever else lies in those
rows. Make the ground the RECEIVER:

```js
const GROUND_BAND = [Z.SURFACE - 0.02, Z.SURFACE + 0.03];  // the ground's own depth range (relief included)
FRAME.push((r) => {
  r.fx.style({ on: GROUND_BAND });  // sticky: contactShadow's own style keeps it
  contactShadow(r.fx, 330, 305, 30, Z.SURFACE - 0.01, 0, 0.6, 3);  // z just in front of the ground: a nearer actor
  contactShadow(r.fx, 470, 305, 16, Z.SURFACE - 0.01, 0, 0.6, 3);  // or prop still hides it, the ground receives it
  r.fx.style({ on: null });
});
```

- `fx.style({ on: [z0, z1] })` draws only on px whose G-buffer depth lies in that band (empty px never match): a
  shadow, a scorch, a splash or caustics stay on their surface and never spill onto the background or the sky.
- Under a high sun: `w` ≈ the footprint, `alpha` .5–.7, 2–3 steps; it shrinks with `lift` (a jump). Leave the
  engine's cast shadow for tall things; the contact shadow is the dark line where they meet the ground.
- Check: `rigid.mjs` on a scrolling scene (no background layer may change with the actors), and a 3× crop at the
  feet: with the ground band the shadow sits on the ground only.

### 8.26 Pickups and "something happened" feedback

An event must read in a still frame and in motion: a change of VALUE first (a flash), then SHAPE (a ring, glints),
then motion (sparks), then light and sound. Every part is a pure function of the time since the event (`tc`), so a
replay or a recording shows the same frames.

| beat | when (tc) | draw |
|---|---|---|
| idle | before | the item 2–3 tones + a 1–2 px highlight, a 1–2 px bob, a glint (`fx.star`, r 3) for 0.25 s every 1–1.5 s, `emis` 40–60 |
| flash | 0–0.05 s (3 frames) | the item in white / its brightest tone, `emis` 200; a `'point'` light, `soft: true`, fading over 0.3 s |
| ring | 0–0.22 s | `fx.ring` 2 px, radius 4 → 24, alpha falling to 0 (crisp, never a soft disc) |
| glints | 0–0.35 s | 3–4 `fx.star` thrown outward, r 3 then 2, blinking in turn |
| sparks | from 0 | a `createParticles` burst: 8–12, `size` [2, 1], `blend: 'add'`, `emissive` [1, .3], life .25–.45 s |
| the rest | from 0 | a sound (`sound.md`), a counter that pops (scale 1 → 2 → 1 over 0.15 s in the UI), a 0.1–0.15 camera `shake` only for big events |

```js
const GOLD = rampFrom([0x6a4a10, 0xc08a20, 0xf0c850, 0xfff0b0], 4);  // placeholders
RAMPS.push(GOLD, veilTones([SKY[2], SKY[3], STONE[3]], GOLD[3], [0.5, 1], 'add'));
const ITEM = { x: 300, y: 280, at: 2 };  // collected at t = 2 s
FRAME.push((r, t) => {
  const tc = t - ITEM.at, fx = r.fx;
  fx.style({ blend: 'add', lit: false, gain: 1.3, z: 0 });
  if (tc < 0) {  // idle
    r.batch.style({ z: Z.ACTOR, occ: 0, emis: 50, emisGI: null, outline: null, shade: 'flat' });
    r.batch.rect(ITEM.x - 3, ITEM.y - 4, 6, 8, GOLD[2]).rect(ITEM.x - 2, ITEM.y - 3, 2, 5, GOLD[3]);
    if (t % 1.2 < 0.25) fx.star(ITEM.x + 3, ITEM.y - 4, 3, GOLD[3], 0.9);
    return;
  }
  if (tc < 0.05) {
    r.batch.style({ z: Z.ACTOR, occ: 0, emis: 200, emisGI: null, outline: null, shade: 'flat' });
    r.batch.rect(ITEM.x - 4, ITEM.y - 5, 8, 10, 0xffffff);
  }
  if (tc < 0.22) fx.ring(ITEM.x, ITEM.y, 4 + tc * 90, 2, GOLD[3], 0.8 * (1 - tc / 0.22));
  for (let g = 0; g < 4 && tc < 0.35; g++) {
    const a = g * 1.57, d = 6 + tc * 60;
    if (((tc * 20 + g) | 0) % 3) fx.star(ITEM.x + Math.cos(a) * d, ITEM.y + Math.sin(a) * d, tc < 0.15 ? 3 : 2, GOLD[3], tc < 0.2 ? 1 : 0.5);
  }
  if (tc < 0.3) r.addLight({ x: ITEM.x, y: ITEM.y, color: [1, 0.8, 0.4], intensity: 0.8 * (1 - tc / 0.3), radius: 48, kind: 'point', soft: true });
});
```

Sparks: a pool from `createParticles` made once, `ps.burst(desc, x, y)` on the tick of the event, `ps.update(dt)` per
tick and `ps.drawInto(r.batch, r.fx)` per frame (§8.13). A hit, a door opening, a switch: the same beats in the
event's own colours, scaled to its importance (a big event: a longer flash, a wider ring, a shake).

### 8.27 A room or a street from a perspective photo (the one-point stage)

A photo of a room, a hall, a corridor or a street is a ONE-POINT view: a back wall (or the street's far end), and the
floor, ceiling and two side walls receding to one vanishing point. Flattened into frontal planes (the back wall over
the whole frame, the window pasted on it, beams as parallel stripes) it loses the depth that made the photo, and its
layout error stays large however much detail goes on. `createRoom` keeps the photo's geometry: every px knows its
plane, its depth z, its normal and its coordinates ON the plane.

| from the photo | into the stage |
|---|---|
| the back wall's rectangle, the eye height (where the floor and ceiling lines meet) | `back: [x0, y0, x1, y1]`, `vp: [x, y]` (inside the back rect) |
| how steep the side walls run (wide lens: steep) | `focal` .5–.7·W wide, 1–1.2·W long |
| an open far end (a street, a doorway), the sky above a street | `backWall: false`, `ceiling: false`: those px stay empty, the layers behind show |
| boards, tiles, courses, joists, windows | patterns in the PLANE's coordinates: `q.X` across, `q.Y` up, `q.b` depth (px in front of the back wall); a 1 px seam where `frac · L < q.px` (across) or `< q.pb` (along the depth) |
| things standing on the floor | `room.project(X, floorY, b, out)`: screen point, scale `out.k`, depth `out.z`; size × `k`, z just nearer |
| actors walking on the floor | `room.rowZ(feetY)` for their z, `room.rowK(feetY)` for their scale |
| a window near the viewer with low sun | `shaftFan`: beams leave between the bars, spreading from a virtual source behind the opening (a near window gives a fan, not parallel stripes); a sun patch where each lands |
| the photo's object density | count things per region of the photo and match within ±30 %; small props 9–18 px at the back, larger by `k` in front |

```js
const ROOM = createRoom({ view: [W, H], back: [250, 100, 440, 262], vp: [340, 176], focal: 0.62 * W });
const BEAM = 0xfff0c8, OUT = { x: 0, y: 0, k: 1, z: 0 };
RAMPS.push(veilTones([STONE[3], STONE[4], EARTH[3], EARTH[4]], BEAM, [0.12, 0.24, 0.36], 'add'));
STAGES.push({ name: 'room', paint(ctx) {
  const P = ctx.layers.play.brush({ ztest: false });  // the room owns every px of this layer
  paintRoom(P, ROOM, (q) => {
    if (q.surf === SURF.FLOOR) {  // boards along the depth: seams meet at the eye
      const u = (q.X - ROOM.vx) / 16, board = Math.floor(u), off = hash2(board, 1, 7) * 60;
      return rampAt(EARTH, (u - board) * 16 < q.px || (q.b + off) % 60 < q.pb ? 2 : 5);
    }
    if (q.surf === SURF.CEIL) return rampAt(EARTH, q.b % 46 < 8 ? 3 : 1);  // joists across
    const u = q.surf === SURF.BACK ? q.X : q.b;  // material in the plane's coordinates: it recedes
    return rampAt(STONE, 5 + textureStep(Math.round(u), Math.round(q.Y), ctx.seed, { mid: 0, course: 7, run: 34 }));
  }, { dz: (q) => (q.surf === SURF.CEIL && q.b % 46 < 8 ? -4 : 0) });  // joists nearer than the ceiling
  P.brush({ ztest: true });
  ROOM.project(300, 262, 120, OUT);  // a crate 120 px in front of the back wall
  const w = Math.round(24 * OUT.k), h = Math.round(18 * OUT.k), x0 = Math.round(OUT.x - w / 2), y0 = Math.round(OUT.y) - h;
  P.brush({ z: OUT.z - 0.004, occ: 0 }).rect(x0, y0, w, h, EARTH[5]);
  shapeNormals(P, x0, y0, w, h, 'box', { w, h });
  P.brush({ z: Z.SURFACE, occ: 255 });
} });
const FAN = new Float32Array(6 * 5), BEAMV = { levels: 3, cell: [7, 70], grain: 0.45, edge: 0.95, dither: 0.3, turn: 'axis', seed: 7 };
FRAME.push((r) => {
  const n = shaftFan(FAN, { x: 60, y: 70, w: 60, h: 130 }, [-260, -320], 320, 5, { spread: 1.7 });  // window in the left wall
  r.fx.style({ blend: 'add', lit: false, gain: 1, z: ROOM.rowZ(H - 1), air: true }).veilStyle(BEAMV);
  for (let k = 0; k < n; k++) r.fx.plume(FAN[k * 6], FAN[k * 6 + 1], FAN[k * 6 + 2], FAN[k * 6 + 3], FAN[k * 6 + 4], FAN[k * 6 + 5], BEAM, 0.34, 0, 0.55);
});
```

- **Occluders.** Walls, floor and ceiling take `occ 0` (`paintRoom`'s default): a wall painted occ 255 puts every light
  inside a blocker (a hard star-shaped core instead of a lit wall). Props on a receding floor take `occ 0` too, with a
  contact shadow under them (`fx.ellipse` scaled by `k`): 2D cast shadows fan across a receding floor the wrong way.
- **Light.** Each plane has its own normal (`slant` .7), so a lamp lights the side wall that faces it and a window's
  light falls on the floor beside it. Put the window's light just inside it and a soft landing light where the beams
  land (`references/light.md` §7).
- **A street**: the same stage with `ceiling: false` (a sky layer behind) and `backWall: false` (a far layer at the
  street's end); facades are the side walls, with windows laid out in (`q.b`, `q.Y`).
- What it changes: frontal planes with a pasted window and parallel stripes become receding walls, boards and
  joists, props sized by depth and a fan of beams. Cost: `paintRoom` over 640 × 360 ≈ 4–9 ms (Node).

### 8.28 Many of one kind

Anything that appears more than once is a recipe drawn with a new variation per instance, silhouette first:
`createRecipe` + `stampSet` (which re-draws an instance while it reads as a copy of a neighbour), and `fieldOn` for
things that recede on a ground. `references/surfaces.md` (Recipes, sets and fields; Is it a copy). `varySet` gives
seeded per-instance numbers when you draw the instances yourself.

### 8.29 One-time events inside a seamless loop

A loop has no start. Anything that happens once (lights coming on, a door opening, a fire catching) must UNHAPPEN
inside the loop, or it pops at the seam: a cascade of lamps lighting at the start must go dark again before the end,
and the viewer sees every lamp go out at once. Make the undoing part of the story:

| pattern | helper | reads as |
|---|---|---|
| a rolling relight: each of n lamps is dark for a short window at its own time, then stutters back on | `staggerOn(i, n, t, T, { dark })` (0 dark … 1 lit) | lamps being lit one after another, always about the same number lit |
| the event and its reverse, far apart | `loopSpan(t, T, on, off, ease)` (wraps across the seam) | a door opens at 1.5 s and swings shut at 4.5 s |
| switching on with a stutter | `flickerIn(age, dur)` (two levels) | a lamp catching, a sign starting |
| hide the reset | the reset frame under a passing occluder (an actor, a cart, a cloud of steam) or inside a flash | nothing: the eye is elsewhere |
| stepped flicker | `stepFlicker(t, T, hz, seed, amp)` / `seamSteps` | firelight that never steps ON the seam |

```js
const LIT = [[200, 120], [232, 118], [262, 124], [300, 120], [330, 122]];
FRAME.push((r, t) => {
  r.fx.style({ blend: 'alpha', lit: false, gain: 1.4, z: 0 });
  for (let k = 0; k < LIT.length; k++) {
    const on = staggerOn(k, LIT.length, t, T, { dark: 0.8 });  // at most one dark at a time
    if (on > 0) r.fx.rect(LIT[k][0], LIT[k][1], 3, 4, on === 1 ? GLOW[2] : GLOW[1], 1);
  }
  const shut = 1 - loopSpan(t, T, 1.5, 4.5, 0.3);  // a door: open 1.5 s → 4.5 s, eased 0.3 s
  r.fx.rect(420, 250, Math.round(14 * shut), 40, EARTH[3], 1);
  r.addLight({ x: 252, y: 250, color: [1, 0.7, 0.4], intensity: 1.4 * (1 + stepFlicker(t, T, 8, 3, 0.05)), radius: 140, kind: 'point' });
});
```

- `seamSteps(t, T, hz)` snaps to a whole number of steps per loop and changes them half a step off the seam: the last
  frame and the first frame are in the same step. `Math.floor(t * hz)` puts a step change exactly on the seam.
- Check with `record.mjs --check` (the seam verdict) and look at frames just before and after the seam: a cascade
  leaves every far window dark across it, `staggerOn` keeps 6–8 of 8 lit at every frame.

A new type: name it by the problem it solves, give it knobs and a seed, keep it a function of px position, and test
it on the bench (the kit's other brushes: §6).

### 8.30 Framing ink in two or three unlit tones

**Ink in two or three tones.** A frame that is one flat ink is a cut-out; an outline round it (a rim line on the
frame) reads as a sticker. What reads as ink is turns, caps and links INSIDE the silhouette, a step or
two off the darkest ink and unlit. The `ink*` painters write flat normals and FINAL tones (`inks: [darkest, +1,
+2]`, from the dark end of your palette, 4–8 % apart in value; the third sparingly), on a layer just PAST the flat
band: inside `env.frame`'s z every px is one colour and the detail is lost.

```js
// ink: a post with a line wound round it, a coil, a slack line, a chain and a spray of leaves, in three unlit inks.
// F = a framing layer at z .2, inside a bake stage: layerStack({ near: [{ name: 'fore', z: 0.2, parallax: 1.1 }] })
const INKS = [0x0c0e19, 0x1b1e30, 0x2c3048];  // darkest, +1, +2: add all three to the palette
F.brush({ z: 0.2, occ: 0 });
inkPost(F, 40, 362, 22, 112, { inks: INKS, cap: 4, rope: 14, light: 1 });  // (x, y) = the middle of its foot
inkCoil(F, 78, 334, 46, 24, { inks: INKS, round: 3 });  // turns that step in and out
inkRope(F, 51, 268, 190, 330, 4, { inks: INKS, sag: 16 });  // its lay as slanted turns
inkChain(F, 600, -2, 600, 120, { inks: INKS, link: 7, width: 5 });  // links face-on and edge-on by turns
inkLeaves(F, { x: 560, y: 30, rx: 70, ry: 34, inks: INKS, light: [0.6, -0.8] });
inkForm(F, 0, 0, F.w, F.h, { inks: INKS, light: [0.6, -0.8] });  // an inner form line; the outline px stay darkest
```

- Keep `env.rim` off the frame: `rim.plane` takes no foreground unless `fg` is given. Do not give it.
- The key reaches z .2 at about a fifth of its strength. If it still lifts or tints the inks (a strong warm key),
  give the painters `emis: 4–10` (the px carry their own light; ink never blooms) instead of moving the layer.
- Shape first: a post that fills the edge as one bar reads as a black stripe. Break it with a cap wider than the
  shaft, rope, a lean, a gap showing the scene.

## 9. Composition: games vs stills

**Both.** Write one light sentence first ("low warm sun from the upper left through a broken roof; the hall beyond is
hazy"). Build three value planes: a dark framing near plane, a detailed lit middle, a pale hazy back. Compose masses
WITH the light openings: far plane inside the opening, mid plane on its rim, near plane hanging into it. Big shapes
first, detail last.

| | game (scrolling) | still / film / loop (fixed camera) |
|---|---|---|
| scene size | 1.5–4 views wide; 8 px grid is also collision | = the view; grid for surface fields only |
| far art | layer px, anchored with `toLayer`; must pass `scripts/rigid.mjs` | screen px; skip `rigid` camera moves (`--fixed`) |
| focal point | the actor and the path; detail on walkable top edges and around interactables | where the light lands + the highest contrast + the subject |
| actor size | hero 24–32 px at 360 px H (7–9 %; `characters.md` §1) | the subject 40–64 px (11–18 %) |
| foreground frame | denser at scene ends; never over a jump or a path; centre < 5 % dark | massed in 1–2 corners; frames the focal point |
| set pieces | 1 per screen per plane, no kind twice in a row | 1–3 total; one dominant |
| light pools | spaced ≥ 80–110 px; ≤ 5 per view (≤ 2 in near-dark) | 1 key + 1–3 accents |
| motion | simulations in `update` | every motion `f(t mod T)`, `env.loop = T` (`references/formats.md`) |

Readability (games): every walkable top keeps a lighter worn edge or a dark seam; nothing hangs across a jump; a back
wall one step under the solid in front with a 2 px darker seam where they meet; exits and ladders kept clear.

## 10. Detail density rules

Starting numbers measured on frames in this style (640×360); verify with `scripts/look.mjs`, judge by eye first.

- **Calm vs detail**: ~70 % of a surface calm (one tone over tens of px), ~30 % detail, the detail in clusters.
- **Marks ≥ 2 px.** 1 px marks only as connected lines (strands, cables, glazing bars). A px alone in the albedo ends
  alone in the final frame 93 % of the time; a 1×2 mark 26 %. Isolated px ≤ 2.5 % of the frame.
- **Flat**: ≤ 22 % of the frame in flat 9×9 areas (L range < 0.04); median 9×9 L range ≥ 0.11; the largest
  single-colour region ≤ 2.5 % of the frame.
- **Planes**: 2–4 tones per background plane, ≥ 0.15 albedo L apart; no stretch of a mid plane wider than ~180 px left
  empty; a silhouette repeated (correlation ≥ 0.8) reads as copy-paste.
- **Edges**: walkable tops within 2 px of the collision line; undersides erode 0–6 px (thicker masses more); caps
  4–22 px thick (p10–p90) with 6–10 % bald columns.
- **Tone drift** by patches of 40–50 px (~30 % one step up, ~10 % one down) made of whole blocks, courses or
  boards (`light.md` §13): never a round blob, never one tone per block.
- **Hanging things** in clusters with rests; lengths long-tailed (many short, few long); strands ≥ 6 px end in a
  2 px tip.
- **Sizes**: props 9–18 px; emitters ≥ 2×2 px (a flame that must read as fire ≥ 30–40 px at high value).
- **Dither** only in seams ≤ 6 px wide; a dither field over half a surface reads as a checker: add a colour instead.
- **Lattices** (grilles, glass roofs) are inherently busy: vary bar tone with distance, keep quiet zones elsewhere.

## 11. Gotchas

- **z-test**: a detail painted after its support at a farther z (or a recess after its surround) writes nothing (§4).
- **Rotation**: rotate by inverse mapping (`paintRotated`, `ellipseRot`, `Plate.poly` of rotated points), never by
  moving source px forward (`style.md` §2).
- **Palette**: `planeTones` / `compressTones` / sky / fog / mix colours not in the palette get merged or snapped to an
  unrelated hue. Every entry is a snap target for every lit px: greenish plane tones captured lit grey stone of the
  same L (seen in the final view, not the albedo view): add that material's lit tones or move the entries apart.
  Silhouettes next to strong lights need the darkest two steps of their ramp or they turn brown.
- **Stipple / checker in dark areas** = the palette snap's dither (`env.grade.dither`) on lit values between two
  entries: set it 0 (the bench does) or add a ramp step there.
- **Coatings**: a smooth noise threshold draws contour-map squiggles; break them along joints (`blockBreak`). A 1 px
  lip line along the break makes it worse.
- **`weatherStains`** recolours everything non-emissive in its rect: limit it with `z` / `only`.
- **Batch styles are sticky per field**: give every style all of z / occ / emis / emisGI / outline / shade.
- **`windAt`** and `createParticles` are not periodic: in loops use `loopWind` / `loopParticles`. A lamp that
  flickers over a big flat wall boils: §8.12.
- **Sky layer z**: only z ≥ 0.97 (`SKY_SNAP_Z`) is sky, unlit and unfogged; a sky layer at 0.95 takes the fog colour (§8.9).
- **Air through the snap**: a translucent or additive fx over a colour the palette has no mix for snaps to an
  unrelated hue (additive over a saturated sky: a checker of other colours). Add `veilTones` mixes, or draw opaque
  palette colours (§8.18).
- **Air over a far-off hue** (red haze over green water, a cyan beam over violet) goes grey-violet with
  `alpha` even when the palette holds every mix: draw it with `blend: 'mix'` and `veilTones(…, 'mix')` (§8.18).
- **A sky darkened over time with an fx rect** snaps its bands to off-palette mush and stops at the clouds' edges:
  recolour the baked layer with `createToneClock` (§8.23).
- **A calm area that reads flat** (open water, a big sky, a fogged wall): large soft shapes + streak rows + distant
  silhouettes + moving light (§8.21), not finer noise. A dithered seam must be a few PX wide: a seam set as a share of
  a step on a slow gradient spreads into a wide checker (`softField` takes `seam` in px).
- **Per-frame things behind the play plane** placed in screen px (or with `ctx.fromLayer`) slide over their layer and
  fail `rigid`: place them with `liveFromLayer` (§8.19); weather goes under `fx.style({ air: true })`.
- **A perspective photo flattened** into frontal planes: the layout never matches however much detail goes on. Build
  the one-point stage (§8.27); patterns go in the plane's coordinates, not screen px.
- **Clones**: one recipe with one set of knobs repeated across the view. `varySet` per instance, silhouette first (§8.28).
- **A chopped moon**: cloud or fog plates painted over a disc in tones near its value. Paint the haze into the disc
  and check `discCover` (§8.9).
- **A once-per-loop event at the seam** (everything relights at frame 0) and a stepped flicker whose step lands on the
  seam: §8.29.
- **One baked reflection for every depth** slides under the far planes; **lit ripples** vanish on dark water (§8.15).
- **Thin occluders** (teeth, rungs, railings, glazing bars) make point-light streak fans that break into lone px:
  bake them `occ 0` (lying over a solid: that solid's occ, `light.md` §22), keep rims and big parts occluding
  (`style.md` §3).
