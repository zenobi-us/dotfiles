# Life: scenes that move, react and carry light

**Read this when:** a kit already assembled fits the thing as it is (sway, hang, glow, flee, weather, a pour, a liquid
line, a mover on a far plane). For any other shape use the operators in `references/motion.md`; these kits are those
operators assembled: `assets/engine/live/` and `assets/engine/fxkit/`. Mechanism only: neutral greys until you pass
`colors`; px defaults scale with the frame. Depth across layers: `scenes.md` §2; the light fields: `light.md` §11.
**Contents:** [1 Bring a scene to life](#1-bring-a-scene-to-life) · [2 Kits and presets](#2-kits-and-presets)
([2.1 painted bodies and rides](#21-painted-bodies-and-rides)) · [3 Simulated effects](#3-simulated-effects) · [4 Loops versus games](#4-loops-versus-games) ·
[5 Counts and budgets](#5-counts-and-budgets)

## 1. Bring a scene to life

The checklist for one screen of a game, a film or a loop. `round.mjs` counts it (the `life` row, §5).

1. **One wind.** `createWind` once; the kits, the ropes, the particles and the weather all sample it. Two unrelated
   winds read as two unrelated pictures.
2. **Three things per screen that give way to the actor**: blades that part, strands that lean, a hanger that
   rings, a net, a water line, a span that sags under a passing body.
3. **One light that an event drives**: a lamp that kindles when someone comes near, on an event, or on a fuse that
   travels down a row; its spill lands on the planes behind.
4. **One flock** that flees and comes back: birds on a ledge, bats under an arch, fish, insects.
5. **Air bound to the lit places**: motes only inside the shaft, dust only round a burning lamp.
6. **Weather or water**: sheets of rain or snow at two depths, a surface that ripples under what touches it.
7. **Motion above and behind the play band**: a rotor, a drifter, clouds, kits on far planes (§2). Every LARGE MASS
   moves too (a sea, a floor of heaps, a sky: `createRowDrift`, visible crest marks, cloud shadow), or `round.mjs` says
   STILL MASS; tiles touched by a mover do not count for it (§5).
8. **One event table** (`bridgeLife`): gameplay emits facts; the table turns them into puffs, bursts and pushes.
9. `window.__px.life = () => life.stats`, and call `life.actor(...)` for every body that should be felt.

```js
// life: one scene. CAPS are YOUR ramps (0xRRGGBB, dark to light, 8 steps here). hero is any { box, vx, vy } with
// box = { x, y, w, h }: top-left, world px (here 8 x 28, standing on the ground line y 304). tilemap: your
// createTilemap (every collider part is optional); decks: solid rects, rows [x, y, w, h] or boxes; drawHero: yours.
// Gameplay only emits facts for the bridge:  app.events.emit('land', { x, y, vx })   (world px; vx or dir optional)
import { createWind, createCollider, createLife, createParticles, defineEmitters, bridgeLife, createBlades,
  createStrands, createHanger, createCritters, createAmbience, createWaterSurface, createWeather } from './engine/pixelcore.js';

const wind = createWind({ x: 14, gust: 22, seed: 3 });  // ONE wind
const ps = createParticles({ capacity: 512, seed: 3 });
const emit = defineEmitters(ps, { dust: { colors: [DUST[5], DUST[3]] }, splash: { colors: [SEA[7], SEA[5]] },
  sparks: { colors: [HOT[7], HOT[5], HOT[3]] } });  // emitters: colours over the particle's life
const col = createCollider({ tilemap, rects: decks });  // solid and wet, for particles, weather, perches
const life = createLife({ wind, particles: ps, events: app.events, collider: col, emit, view: [640, 360], seed: 7 });
life.add(createBlades({ x: 40, y: 304, w: 140, colors: GRASS, preset: 'grass' }));  // a ramp, dark to light
life.add(createStrands({ x: 300, y: 236, w: 90, len: 50, colors: VINE, preset: 'vine' }));  // tips at head height
const lantern = life.add(createHanger({ x: 420, y: 214, len: 30, preset: 'lantern', colors: IRON,  // bob at y 248
  light: { color: 0xffc890, radius: 90, model: 'flame', lit: false, proximity: { radius: 70, hold: 3 },
    spill: { w: 120, h: 90, falloff: 0.7, onMaterial: 0.6 } } }));
life.add(createCritters({ spots: [[500, 262], [512, 262]], preset: 'birds', colors: [INK[1], INK[0], INK[5]] }));  // on a deck
const amb = life.add(createAmbience(ps, [
  { source: 'shaft', x: 260, w: 40, y0: 60, y1: 304, emit: 'motes', rate: 6 },
  { source: 'light', lamp: lantern.lamp, emit: 'motes', colors: [HOT[7]], rate: 3 }]));
const sea = life.add(createWaterSurface({ x: 560, y: 306, w: 400, mirror: true,
  colors: [SEA[7], SEA[4], SEA[2]] }));  // by role: crest, body, reflection tint
life.add(createWeather(ps, { kind: 'rain', density: 0.6, water: sea }));
bridgeLife(app.events, life, {
  land: { puff: [28, 60, 0.3], burst: ['dust', 6, -90], disturb: [20, 80] },
  hit: { burst: ['sparks', 8], disturb: [14, 160], scatter: 90 },
});

function tick(dt) {  // scene.update, the fixed tick
  life.actor(hero.box, hero.vx, hero.vy);  // before update: this body parts the grass and the vines, kindles the
  life.update(dt, camera);  // lantern, scares the birds, wades the pool (never also call wind.update)
  ps.update(dt, col, wind.sample);  // particles in the same wind, on the same collider
}
function frame(r) {  // scene.render
  life.draw(r.batch, 0, r.camera); drawHero(r); life.draw(r.batch, 1);  // pass 0 behind the actors (r.camera: plane kits), 1 in front
  ps.drawInto(r.batch, r.fx, amb.styles);  // amb.styles: the ambience mask
  life.drawFx(r.fx); life.lights(r); life.areas(env);  // env: the object given to setEnvironment
}
window.__px.life = () => life.stats;  // the round's `life` row; a function still answers after a rebuild
```

- **Reach.** `proximity.radius` and `scare` are measured from the CENTRE of the body box to the lamp (a hanger: its
  bob) or the critter's home: hang the bob and put the perch that near a walker's middle (above: 42 and 28 px).
- **Seeks.** A game or a film replayed from 0 rebuilds this block in its reset (the starter's `createWorld`): a fresh
  wind, pool and kit set with the same seed repeat the same motion. Dispose the old bridge and empty `env.areas`
  first (a new manager keeps entries it did not write). `life.reset()` alone puts the kits and the clock back but
  leaves the particle pool and live wind puffs as they are.
- **`env.areas`** must exist before `setEnvironment` (`areas: []`) and the env object must stay the same one:
  `life.areas(env)` rewrites that array each frame, after any areas of your own.
- **The camera** handed to `life.update` is the view's top-left (`createCamera`, or any `{ x, y }`). It only decides
  what is updated and drawn. A lamp subscribes to its events when it joins (`life.add`) and keeps its state step
  while culled, so an event lights a lamp anywhere in the world and its spill never depends on where the camera is.

## 2. Kits and presets

Each factory returns a `LiveKit` for `life.add`. Shared options: `seed`, `colors` (0xRRGGBB from your ramps, in the
kit's own order: below), `preset`, `z`, `front` (the share of instances, or ≥ 0.5 = the whole kit, drawn in pass 1),
`density`, `windGain`, `plane` (a kit on a plane behind or in front: below), `unit`. An unknown lamp preset throws.
Every length in the tables is the DEFAULT as at a 360 px short side: the kit scales it with the frame (`S.px(n)`); a
length you pass is px of your own frame. `createDeck`, `createFloater` and `createSafeSpot` do not scale theirs.

| `colors` of | order |
|---|---|
| blades, strands, fringe, span, hanger, net | a ramp, dark to light (the kit picks tones along it); a lamp: its flame ramp, dark to bright, ≥ 3 |
| critters | by role: `[body, wing, detail]` |
| water, pour | by role, LIGHT to dark: `[crest, body, reflection tint]`, `[streak, body]` |
| emitter presets, ambience rows | over the particle's life, first = at birth (bright first for sparks, fire, embers) |
| weather, plane marks | tints in any order, one per drop or mark (a `tuft`'s top row takes the next entry: body, then top) |

| factory | key options (default) | presets | what it does |
|---|---|---|---|
| `createBlades(o)` | `x, y, w, count, height` 7, `heightVar` .35, `stiff` 65, `damp` 7, `reach` 9 | grass, reeds, wheat, sprouts | ≤ 48 three-point blades on the line y, 1 px wide (on a small frame they count toward the lone-px limit, 1 % of the frame), one spring each; they lean away from a body and spring back |
| `createStrands(o)` | `x, y, w` 0, `len`, `lenVar` .3, `nodes` 5, `loops`, `leaves`, `gain` 1 | vine, rope, chain, ribbon, root, beads | `w: 0` one strand, a width a curtain (about 18 per 100 px); the tip lags the root |
| `createFringe(o)` | `x, y, w, len, sway` 1, `rows`, `shape` | moss, cloth, icicle (rigid), beads | a ragged mass under an edge; rows shear by whole px, in sections |
| `createSpan(o)` | `x0, y0, x1, y1, sag` (len / 8), `strands`, `dangle`, `fray`, `riders[]` or `every` + `rider`, `sim` false | cable, rope, garland, bulbs | a line between two points: closed form, or a verlet rope with `sim: true`; riders: bulb (`emissive` 120 in `bulbs`), flag, bead, drop |
| `createHanger(o)` | `x, y, len, chain` rope / chain / rod, `bob { w, h, draw }`, `bump` true, `light` | lantern, sign, crate, bell, hook | idle sway + a pendulum that rings when pushed (`push(vx)`); `tip`, `glow`; `light` = lamp options, and the glass then glows at `emissive` 110 (a lamp body keeps its tones at 90–130) |
| `createNet(o)` | `x, y, w, h, cols, rows, pin` top / corners / sides / four, `fill`, `windResponse` | net, banner, sail, awning | a cloth grid in the wind, dragged by bodies; lines or filled cells |
| `createLamp(o)` | `x, y, color, radius` 80, `intensity` 1, `model` steady, `lit` true, `igniteOn[]`, `douseOn[]`, `proximity { radius, hold }` (from a body box's centre), `timer { delay, travel, duration, gutter, rearm }`, `follow`, `switch`, `spill`, `fixture`, `daylight`, `soft`, `warm`, `cap`, `palette` | wall, hanging, beacon, timed, remote, day | off → kindling (12 ticks: radius 0.3× → 1.1× → 1×) → lit → gutter → spent; emits `lamp:lit`, `lamp:out`. A light with nothing drawn over its core (a lit window, a lamp in front of a wall): `soft: true`, `intensity` .3–.5, or its pool is a hot core in stepped rings (`soft` is on by itself only from `daylight` .5). `fixture.emissive`: the glass at full level (210; 90–130 keeps a small glass from blooming white) |
| `createCritters(o)` | `spots[]` or `x, y, count, spacing`; `scare` 56 (px, a body box's centre to the home), `back` 1.7, `perch` top / under / none | birds, bats, fish, insects | perch, flee, away, return; `scatter(x, y, r)`; perches snap to the collider |
| `createAmbience(ps, rows, { plane })` | row: `source` shaft / opening / view / emitter / light, `emit`, `rate`, `x, y, w, y0, y1`, `mask`, `lamp`, `parallax` | – | emitters bound to lit places; alpha masked by distance to the shaft or the lamp; with `plane` every row is anchored in THAT plane's layer px (a shaft or vent painted on a far layer) |
| `createRotor(o)` | `x, y, r, blades, speed` (rad/s), `windGain, inertia, squash` 1, `steps`; `colors [spar, panel, hub]` | sail, prop, wheel | blades round a hub: cloth sails on spars, a propeller, a wheel; the speed fixed, or led by the wind; `spin(dw)`, `moveTo` |
| `createDrifter(o)` | `path` or `x, y, dx, dy`; `speed` px/s, `mode` wrap / ping, `bob { amp, period }`, `w, h, shape` crate / hull / pod / buoy, `draw(b, x, y, kit)`, or `art: { layer, name, art }` (painted: §2.1) | – | a body that travels, closed-form in scene time (it keeps going while culled); `carry(kit, dx, dy)` rides a rotor, a lamp, a hanger, a net, painted art or a deck on it; `tie(span, end, dx, dy)` keeps one end of a `createSpan` on it |
| `createBobber(o)` | rest `x, y`, `bob, sway, lean, press`, `moor: [{ x, y, dx, dy, slack }]`, body as a drifter | – | a moored body: bobs, leans with the wind, dips under a load; a line out of slack goes taut (`tension[i]`) and pulls it back |
| `createCloudDrift(o)` | band `x, y, w, h`, `count` (w / 90), `speed`, `kind` wisp / puff / mix, `size` (wisps 44–120 px, puffs 26–64), `shear` .5; `colors [shade, body, light]` | – | clouds that cross a band and wrap, the rows sliding past each other: make the band the plane's own width. A wisp is 3–8 stepped rows stacked into a lens, both ends tapering to a tail one row thick: for OPEN sky, a step or two off its tone. Over a painted cloud bank use `puff`, or move the painted rows (`createRowDrift`) |
| `createPainted(o)` | `layer` (the baked buffer), `name`, `art` (a sprite), `x, y, anchor, mode` z / over / under, `z, tilt, flip, follow` | – | PAINTED art (any body painted with the surface primitives) moved in whole px inside its own layer, so it is lit, hazed and scrolled as the layer is; `moveTo`, `tiltTo`, or carried by any mover (§2.1) |
| `liftArt(layer, x, y, w, h, o)`, `createRowDrift(o)` | `{ z, where, keep }`; `layer, name, rows: [{ y, h, speed, z }]`, `tile` mirror / repeat | – | cut what the bake painted out as a sprite to move; rows of a baked field (billows of a floor of heaps, far water) that slide past each other, 1–3 px/s apart |
| `createDeck(world, o)` | `w, h` 4, `oneWay` true, `lip` 2, `tilt` 3 | – | the COLLISION of a ride (a mover-world solid): carried by a mover it moves in the same whole px as the art, carries who stands on it and reports the load; `standing(actor)`, `lift(x)`, `riders` |
| `createFloater(o)` | `water, x, w, h, draft, sink` 1.5, `heel` .05, `recoil` .25, `speed, stroke, range, tilt` 3, body or `art` as a drifter | – | a body afloat in a `createWaterSurface`'s line: it sinks and heels under a load, recoils as the load moves, `drive(dir)` propels it, and it presses and wakes the surface |
| `createSafeSpot(world, o)` | `margin` 24, `drop` 3, `decks` ride / shore | – | `note(actor)` every tick, `restore(hero)` after a fall: 24 px in from the lip it fell from (the middle of a narrow ledge), or the deck it rode where that deck is now |

- **Lamp models** (`FLICKER`): steady, flame, gutter, pulse, neon, strobe. Only the second, `gi: 0` light swings; the
  main light carries the GI and stays still (`light.md` §8, §10 boil).
- **Spill**: `spill: { w, h, shape: 'pool' | 'column', gain, falloff, onMaterial, dx, dy, color }` becomes one
  `env.areas` entry centred on the lamp's own x, y. A hanger: the bob's REST point (pivot x, pivot y + `len` + half
  the bob), never the swinging bob. `dx` / `dy` move it from there; `color` defaults to the light's. Only its level
  changes, in eighths, so the planes behind stay rigid (`scenes.md` §2).
- **Planes.** Every kit above (ambience keeps its own row `parallax`) and `createPuffs` takes `plane`: a `layerStack`
  plane, a LayerDef or `{ parallax, z, scale }`. Its x, y and sizes are then THAT layer's px; the manager draws it at
  the plane's depth and scrolls it with the layer to the pixel, so `rigid.mjs` passes with it moving (a kit left in
  world px on a far layer is "off its layer" and fails `--max-off`: call `life.draw(batch, 0, r.camera)`). Give it the
  plane's tones (`stack.tone`). It feels no body; behind the play plane a lamp is its glass and its spill only.
- **A lamp by day.** `fixture: 'bracket' | 'post' | 'lantern'` draws the holder and a glass that steps with the level
  (dark when out). `daylight: true` cuts light, reach and spill (`DAYLIGHT`), and the lamp is then `soft` (no hot
  core), `warm` (.5: a deeper hue, so the pool reads by colour beside a bright key) and its glass glows at 137, not
  210 (no white bloom). Preset `day` also sets `cap: 0.3`: the most it casts, main + swing, whatever `intensity`
  says; above that a face passing under it turns into an orange blob (`round.mjs` FIGURE OVER THE SAMPLE).
- **Lamp tones and the palette.** `palette: [...]` (the colours you build the LUT from) picks the glass, core and
  flame FROM it by hue; or add `lamp.tones` / `lampTones(color)` to it. Otherwise the glass snaps to a neighbour's cream.
- **A shaft on a far plane.** `env.shafts` and `env.well` live in far-layer px. Give the ambience row that layer's
  `parallax` and its x in layer px: the motes then stay inside the beam as the camera moves.
- **`emit` in an ambience row**: a type id, a `ParticleDesc`, or a name looked up in `createLife({ emit })` and then
  in four neutral built-ins (motes, dust, spores, sparkle; pass `colors`). A masked row always emits a private copy
  of its type (`amb.types[i]`), so the same `dust` burst elsewhere is never masked.
- **Custom parts**: `bob.draw(b, x, y, angle)` for a hanger, `poses` for critters (rows `[dx, dy, w, colour index]`),
  a mover's `draw(b, x, y, kit)`. `shade: 'round'` shades EVERY primitive of that draw (a seam becomes a stud, a
  crown ellipse a dark cap): switch inside it with `b.style(kit.styles.round)` for the volume and
  `b.style(kit.styles.flat)` for seams, patches and lines. A kit of your own and the motion maths: `framework.md` §3.1.

**The bridge.** `bridgeLife(events, life, table)`: one row per event type, each output fires once per event that has a
finite `x, y` and passes `when`.

| row key | value | does |
|---|---|---|
| `puff` | `[r, speed, life?]` | a wind puff at the event, along `vx` / `dir` when it has one, else outward both ways |
| `burst` | `[name, count?, angle?, spread?]` | `particles.burst` of the type `emit[name]` |
| `disturb` | `[r, v?]` | `life.impact`: kits bend away for a tick, hangers ring |
| `scatter` | `r` | every flock within r takes off |
| `when` | `(e) => boolean` | filter |

`splitTable(table)` → `{ feel, life }` when one table also carries `createFeel` keys (sfx, trauma, hitstop …).

```js
const FAR = { parallax: 0.25, z: 0.92 }, MID = { parallax: 0.5, z: 0.8 };  // life: movers on planes (or stack.planes[i]); x, y in THAT layer's px
const mill = life.add(createRotor({ x: 500, y: 150, r: 14, preset: 'sail', colors: IRON, plane: FAR }));
const ship = life.add(createDrifter({ x: 80, y: 120, dx: 300, speed: 6, mode: 'ping', shape: 'pod', w: 40, h: 14, colors: IRON, plane: MID }));
ship.carry(createRotor({ r: 4, preset: 'prop', colors: IRON }), -22, 4);  // rides along, turning
life.add(createCloudDrift({ x: 0, y: 30, w: 900, h: 60, count: 7, speed: 3, colors: DUST.slice(5), plane: FAR }));
const raft = life.add(createBobber({ x: 590, y: 300, w: 30, h: 8, shape: 'hull', colors: IRON, moor: [{ x: 560, y: 304, dx: -14, slack: 0.1 }] }));
```

### 2.1 Painted bodies and rides

The batch draws primitives: a mover's `shape` is a few of them. A body painted as surfaces (`paintSurface`) is a
sprite that `createPainted` or `createPart` moves inside the baked layer it belongs to (`references/motion.md`). A
body that is STOOD ON is three things moving as one: the art, a `createDeck` (its collision), and what rides along;
never bob the art and shift the actor's drawing by hand. The block is one worked case: any carrier (a lift, a cart,
a platform on a chain) is the same three things.

```js
// life: a ride. buf = bakeScene(...).buffers.surface (the play layer's PixelBuf); world = your createMoverWorld;
// hero = a createPlatformer (hero.body is its mover Actor); sea = the water kit of §1; input = your createInput
const HULL = createSprite(140, 24, { z: Z.PROP, occ: 0 });  // paint ONCE, with any painter
buildHull(HULL, { x: 0, y: 0, w: 140, h: 24, ramp: IRON, sheer: 0 });  // sheer 0: a deck to walk on is level
const hull = life.add(createBobber({ x: 436, y: 296, w: 140, h: 24, bob: { amp: 1.5, period: 5 },
  art: { layer: buf, name: 'surface', art: HULL }, moor: [{ x: 350, y: 286, dx: -66, dy: -8 }] }));
const deck = hull.carry(createDeck(world, { w: 132 }), 0, -12);  // the deck's top, from the body's centre
hull.carry(createLamp({ x: 0, y: 0, preset: 'day', fixture: 'lantern' }), -50, -26);  // glass and light ride along
const boat = life.add(createFloater({ water: sea, x: 620, w: 56, h: 14, colors: IRON }));  // AFTER the water kit
const planks = boat.carry(createDeck(world, { w: 50 }), 0, -5);
const safe = createSafeSpot(world);
function rideTick(dt, dir) {  // ORDER: the world, then life (decks move and carry), then the actor
  world.update(dt); life.actor(hero.body, hero.vx, hero.vy); life.update(dt, camera); hero.update(dt, input);
  boat.drive(planks.riders ? dir : 0); safe.note(hero.body);  // dir -1..1 while it is driven
  if (hero.body.y > 420) safe.restore(hero);  // fell out of the world
}
// a frame: life.lights(r) uploads the moved art (kit.sync); draw the rider deck.lift(x) px off the deck line
```

- **Where the art lives.** `layer` is the buffer (`baked.buffers[name]`), `name` the layer's name in `setLayers`.
  Behind the play plane give the carrier `plane: stack.planes[i]`: a far carrier is then lit, hazed and rigid as
  its layer is. Several pieces at different rates (an envelope 2 px over a hull 1 px): two movers.
- **A body the bake painted**, with everything on it: `liftArt(buf, x, y, w, h, { z: [near, far] })` cuts it out
  as the sprite. A deck on a body behind the play plane is switched off (nothing walks there).
- **What rides**: any kit with `moveTo` (lamp, rotor, hanger, net, painted art, deck), other kits drawn moved (build
  them round 0, 0), a tied span. A carried lamp's SPILL stays where it was set (a spill is a fixed anchor: rigid).
- **Low sun.** Paint a big body `occ: OCC_CAST` (`light.md` §4 "What casts"), never 255: it would shade itself.

## 3. Simulated effects

```js
// life: effects on the same manager
const EM = defineEmitters(ps, { embers: { colors: [HOT[7], HOT[5]] }, mist: { preset: 'steam', rate: 4 } });  // your names
ps.emitter(EM.embers, 300, 240);
const fall = life.add(createPour({ x: 600, y: 96, width: 5, colors: [SEA[7], SEA[4]], water: sea }));  // streak, body
const vent = life.add(createJet({ x: 300, y: 240, dir: -90, len: 60, idle: 2, tell: 0.5, active: 1.2, preset: 'steam' }));
```

| name | signature | notes |
|---|---|---|
| presets | `emitterPreset(name, over)`, `defineEmitters(ps, { name: over })` → ids | smoke, steam, fire, embers, sparks, rain, snow, leaves, petals, dust, motes, spores, drip, splash, spray, bubbles, ash; all greys until `colors`; sparks, drip, rain and snow report their contacts in `ps.hits` |
| weather | `createWeather(ps, { kind, density, sheets, collider, splash, water, colors, view })` → + `refresh()` | kind: rain, snow, leaves, petals, ash, dust. Closed-form drops on sheets at depths, wrapped round the view, drawn as fx air. Only the play sheet (parallax 1) collides: see below |
| pour | `createPour({ x, y, width, rate, colors, emissive, light, water })` | a falling column from a spout to what it lands on; loose drops and spray; with `light`, one light rides the head down and one sits at the landing |
| jet, puffs | `createJet({ x, y, dir, len, idle, tell, active, push, preset, puff })`, `createPuffs({ x, y, preset, colors, len, rate, apart, sizes, plane })` | a vent on a clock (steam, flame, smoke, spray, air); `idle + tell = 0` is always on; `pushed`, `force`, `pushAt(box)` for the actor. Smoke and steam are STEPPED PIXEL PUFFS at every frame size (`createPuffs`, or a jet with preset smoke or steam; `colors [lit, body, shade]`): opaque blobs drawn with the batch and lit by the scene, ONE connected column that starts small, grows, tapers and breaks up only at the tip. Without `rate` the kit takes the puffs ALIVE that keep it connected (25–33 for smoke, 16–21 for steam, by frame size). `rate` (puffs a second) makes the column denser, never sparser: under the connected count (about 10 a second for smoke, 13 for steam) the kit takes that; 48 alive at most. Puffs meant to come apart (a chuffing stack, a signal): `apart: true` keeps `rate` as given (default a quarter of the connected count). `puff: false`: soft alpha points, which a palette snap swallows under about 0.35 alpha |
| water | `createWaterSurface({ x, y, w, cols, tension, damping, spread, amp, depth, colors, mirror, splash })` | a row of coupled springs on the play plane: `splash(x, v)` (a burst from 60 px/s), ripples from bodies, impacts and particle hits; `heightAt(x)`; `floatOn(water, x, out)` → y, slope, speed; `press(x0, x1, vDown)` / `wake(x0, x1, vx)` for a floating body (`createFloater`, §2.1). A body touches the line when its box spans y ± 2 |
| collider | `createCollider({ tilemap, heightfields, rects, water, mask })` | one `solidAt / waterAt / surfaceY` over everything solid or wet; `addRect`, `moveRect` for moving decks; `ps.update(dt, col, wind.sample)` |
| cells | `createCells({ x, y, w, h, layer, renderer, palette })` | sand, water, smoke and fire as cells written into the play layer (≤ 16 384 cells, one `updateLayerRect` a tick); `fill`, `set`, `countOf`; it is a collider too |
| plane | `createPerspPlane({ horizonY, baseY, pFar, pNear, marks, on, view, rigid, rowY })` | crest, tuft or streak marks to the horizon over a baked plate: `scenes.md` §2.2. Keep `pNear` > `pFar` (that is the depth); `rigid: true` draws the marks as lit objects in the plate's albedo tones (`toneMarks`, `crestRows(sea, { tone: 'spark', thick: true })`: ONE STEP LIGHTER than the crest they sit on, 4–12 px, or no px changes) |

- **Where weather lands.** A play-sheet drop that meets a solid or a body is gone until it wraps and bursts
  `splash` there; on a `water` surface it makes a ripple and no burst. `splash` (the same forms on the water
  kit): `false` none, `true` the `splash` type, a name (in `createLife({ emit })`, else an emitter preset), or a
  particle type id. Default: `true` for rain, `false` for the other kinds.
- **Cover.** Whenever a drop wraps (the first tick, each fall, a pan, a camera cut) the column above it is tested:
  nothing falls under a roof. `weather.refresh()` tests again after a room changed in place. A default
  `createTilemap` is solid above its grid, which roofs the whole map: outdoors give the collider
  `createTilemap(grid, { walls: false })`, or only the far sheets show.
- **Sheets**: `sheets: [{ parallax, share, z? }]`, nearest first, shares summing to 1 (default `[{ parallax: 1,
  share: .6 }, { parallax: .6, share: .4 }]`). A far sheet's default z assumes the three default bands: with a
  `layerStack` give it a plane's `parallax` and a z just in front of that plane (`stack.planes[i].z - 0.035`).
- **Weather on a scroller**: fx air counts as light in `rigid.mjs`; `--air-planes` exempts small placed marks (`checks.md` §4).
- **A pour or a pool on the play plane only.** `fx.mirror` reads the frame; far water is baked (`scenes.md` §8.15).
- **Fire cells** change the emissive byte as they burn: keep such a region small, or it boils the GI (`light.md` §10).
- **Hits**: a particle type with `report: true` appends `[x, y, type, speed]` to `ps.hits` (64 a tick, reset every
  update; the contact kind is in `ps.hitKind`). Read it after `ps.update` for your own landings.

## 4. Loops versus games

**In a SEAMLESS loop (t = T equals t = 0) no simulated state: `createLife({ loop: T })` and `createWind({ loop: T })`
run every kit closed-form. Games and films replayed from 0 simulate freely: use the kits.**

```js
// life: a seamless loop of T seconds
const T = 6;
const loopWindT = createWind({ x: 14, gust: 22, seed: 3, loop: T });
const loopLife = createLife({ wind: loopWindT, view: [640, 360], seed: 7, loop: T });
loopLife.add(createStrands({ x: 300, y: 96, w: 90, len: 34, preset: 'vine' }));
loopLife.add(createHanger({ x: 420, y: 80, len: 46, preset: 'lantern', light: { color: 0xffc890, model: 'flame' } }));
// scene.time(t): replay the ticks of t mod T from a reset (tick T is tick 0, so the seam is the same state)
const N = Math.round(T * 60);
function seek(t) { loopLife.reset(); for (let i = 0, n = Math.round(t * 60) % N || N; i < n; i++) loopLife.update(1 / 60, camera); }
```

- In loop mode every period snaps to a divisor of T, springs and ropes are not stepped, nobody flees, disturbers
  and puffs are ignored, weather does not collide and particles are not spawned (ambience draws closed-form specks
  through `life.drawFx`). A weather drop travels at least one span per loop (slow kinds fall faster in a short
  one). The manager counts time in ticks and wraps it, so the seam is exact.
- `createLife({ loop })` and the wind's `loop` must be the same number (it throws otherwise). Also set
  `env.loop = T` (`formats.md` §5).
- One-time events inside a loop (a lamp lit at second 2 and out by second 5) are stepped clocks: `scenes.md` §8.29.
- A game needs none of this: simulate, and make `scene.time(t)` reset and replay ticks.

## 5. Counts and budgets

`life.stats` (`__px.life`: the object, or a function that returns it): `kits` in the manager, `active` on screen
this tick, `reactive` of those that react to bodies, `lights` submitted, `particles` alive, `moved` px last tick,
`reacted` reactions since the reset.

| check (`round.mjs`) | passes when | applies to |
|---|---|---|
| `life`: a manager, live kits, reaction | the page sets `__px.life = () => life.stats`; `active` ≥ 6; a game: `reactive` > 0, and `reacted` > 0 after a piloted run (`--step`, `--t`, `--input`) | game, loop, film |
| `motion cover` | at a still camera for 2 s (`--still`), ≥ 45 % of 16×9 screen tiles and ≥ 20 % of each depth plane change; static regions are named ("upper third: static") | game, loop, film |
| `motion by area` | every plane over 8 % of the frame moves on its own surface: ≥ 6 % of its px change during the sample (under that it "barely moves", under 1 % it is static, and a STILL MASS warning names it). A sea or a sky crossed by one small mover is still dead | game, loop, film |

A miss moves the lever "life: motion and reaction" up (`process.md` §9.1).

| budget | value |
|---|---|
| kits updated / drawn / lit | within `S.px(40)` / `S.px(96)` / `S.px(160)` of the view (`updateMargin`, `drawMargin`, `lightMargin`); a culled kit keeps its state, a lamp keeps stepping, ambience and pours stop emitting |
| lamps lit per frame | 10 kits (`maxLights`), the nearest to the view centre, `important` first; the engine's own budget is 12 lights in full (`light.md` §2), and a flame lamp is 2 |
| spill areas | 8 (`env.areas`, `maxAreas`), with your own; never culled by the view (a far plane shows them long after the anchor left). Past 8 the first added win, whatever the camera, with one console warning |
| blades / strands | 48 per patch / about 18 per 100 px: several patches, not one long one |
| disturbers | 16 a tick (`createLife({ disturbers })`): bodies, impacts, gusts |
| particles | the pool you made (`capacity`); weather takes none of it |
