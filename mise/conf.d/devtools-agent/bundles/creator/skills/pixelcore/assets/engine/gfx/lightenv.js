// @ts-check
// LightEnv — the field table (documentation as data; renderer.js resolveEnv is the reader). Every field is optional.
// Colours are LINEAR rgb [r, g, b] (palette.js hexToLinear converts 0xRRGGBB). [bg] = shapes light BEHIND the play
// plane: keep it a constant of the layer (never animate it), or the background stops being rigid.
//
// DEFAULTS are the style's PROVEN values (measured on test scenes: no contour rings round point lights, no
// stipple, no boil, fog 24 / 48 / 70 % on the three background bands) with NEUTRAL colours. Smooth light falloffs
// through a palette snap draw concentric contour rings; the defaults break them up (lights.wobble, a 1–2 px dither
// seam), quantise what moves (spark levels 3) and keep what stands smooth (pool levels 0). Blocks that add a LOOK
// (shafts, fog, the sky glow, the cookie) stay off until the scene asks for them.
//
//   import { LIGHT_ENV_FIELDS } from './lightenv.js';   // [path, default, meaning, typical range]
//   env = mergeEnv(env, keyLight({ azimuth: 150, elevation: 20, behind: true }));   // the key in one call (app/app.js mergeEnv)

import { scaleOf } from '../core/scale.js';

/** @type {ReadonlyArray<readonly [string, string, string, string]>} */
export const LIGHT_ENV_FIELDS = Object.freeze([
  // palette + grade
  ['palette', 'null', 'registered palette name or a STABLE colour array; null = no snap', '24–96 colours as hue ramps'],
  ['paletteB / paletteMix', 'null / 0', 'second palette and cross-fade 0..1', ''],
  ['grade.exposure', '1', 'multiplies the lit image before the shoulder', '0.8–1.2'],
  ['grade.contrast', '1', 'contrast about 0.5 (sRGB)', '0.9–1.1'],
  ['grade.saturation', '1', '0 = grey', '0.75–1.1'],
  ['grade.tint', '[1,1,1]', 'multiplies the image (keep ~neutral: tint shifts every material)', ''],
  ['grade.shoulder', '0.6', 'identity below, soft roll-off to 1 above', '0.5–0.8'],
  ['grade.dither', '0.03', 'width of the dithered seam between two palette entries (0 hard, 1 full ordered gradient); wide dither reads as a checker at 1×. Past 0.06 with a palette set the renderer says so once (ditherNotice)', '0–0.06'],
  ['grade.ditherFar', '0', 'the same behind the play plane [bg]', '0'],
  ['grade.bands', '0', '> 0: light quantised to that many perceptual bands before shading', '0'],
  // sky + well
  ['sky.top / sky.bottom', '[.03,.03,.03] / [.05,.05,.05]', 'sky gradient (unlit; × sky.gain) [bg]', ''],
  ['sky.gain', '1', 'sky brightness [bg]', '0.5–1.5'],
  ['sky.glow {x,y,radius,color}', '.5, .1, .6, black', 'glow blob (x, y view fractions; radius of the view height) [bg]', 'radius 0.45–0.6'],
  ['sky.glow {levels,dither,radiusY,ramp}', '3 when sky.glow is given, else 0; 0.2, = radius, –', 'the glow as 1–4 FLAT levels, layer-anchored dither, ellipse, colour per level [bg]. levels > 0 REBUILDS the gradient px the sky pass wrote (z 1.0) from these numbers; a px whose albedo is not that gradient (a painted sky layer, a kit drawn on the sky plane) keeps it, so a sky you painted whole needs no sky.glow block (or levels 0)', 'levels 3, dither 0.2'],
  ['well {x, y?, parallax}', '–, –, 0.25', 'anchor the glow / shaft source in FAR-LAYER px (y for scenes that scroll vertically) [bg]', ''],
  // fill + key
  ['ambient.near / ambient.far', '[.3,.3,.3] / [.4,.4,.4]', 'fill at z = FRONT → at the last background band', 'near 0.05–0.3, far 0.1–0.45'],
  ['ambient.bg1 / bg2 / bg3', '–', 'a background band\'s own constant ambient [bg]', ''],
  ['ambient.ceiling', '– (silent)', 'true, or the share of the key the fill must stay under (0.5): ONE console line per scene when ambient.near is past it — the key = the sun + the strongest light of the frame; past half of it lit and shaded sides sit under a stop apart (flat light). stats.ambientCeiling holds fill / key for every env, asked or not', 'true while lighting a scene'],
  ['ambient.form', '0', 'the fill comes from the sky: a facet facing up gets (1 + form) of it, one facing down (1 − form). The form a mass keeps where no key reaches (in shade, and behind the play plane where the GI is one constant) [rigid]', '0.4–0.7 with relief normals'],
  ['fgLight', '0.1', 'share of key / GI the framing foreground (z < frameZ) gets', '0–0.2'],
  ['sun.enabled', 'true', 'key light on', ''],
  ['sun.dir', '[0.35, 0.94]', 'direction the light TRAVELS (x right, y down)', 'mostly down'],
  ['sun.color / sun.intensity', 'white / 1 (0.6 without a sun block)', 'key light', 'intensity 0–1.6'],
  ['sun.wrap', '0.6', 'normal wrap of the key (face + wrap·N·L)', '0.3–0.9; relief 0.9–1'],
  ['sun.face', '1', 'share of the key a CAMERA-FACING px gets (flat normal); a facet tilted away gets face × nz. < 1 = tops, ledges and lit flanks carry the key, faces sit in half light (high suns). FIGURES TAKE IT TOO: a flat-drawn mover is all camera-facing px, so every px of it gets exactly face × the key (one tone per colour, never a split) and it sits in the same half light as the walls round it. A figure whose ramp was picked for the full key reads a step dark under face < 1: lift it with env.actorLight, or pass keyLight({ face: 1 })', 'noon 0.35–0.5; 1 elsewhere'],
  ['sun.shadowLength / softness / bias / slack / maxDist', '90 / .5 / .012 / .75 / 48', 'depth-offset shadows (shadowLength and maxDist are px that scale with the frame)', ''],
  ['sun.casterMin / casterClamp / farFade / shadowStrength', '.24 / Z.HERO / [WALL+.015, bgStart] / 1', 'who casts; receivers fade before the background', ''],
  ['sun.cast {dist, floor, floorFar, near, spread, soak, topDist}', '160, .2, .55, [40,88], .06, [2.5,6], = dist', 'play-plane cast shadow (umbra floor, steps by distance; spread = the half-tone band at a shadow\'s edge, 2 × spread × distance px wide and drawn from where that is a whole px: within 0.5 / spread px of its caster a shadow is crisp, so a short one is all umbra; spread 0 = crisp at any distance)', 'floor 0.18–0.25, floorFar ~0.55'],
  ['sun.cookie {scale, contrast, speed, coverage, softness, wind, fps, far}', '140, 0 (off), 0, .55, .5, [1,.25], 12, 0', 'dappled light patches (contrast > 0 turns them on; speed > 0 makes the scene boil)', 'contrast ≤ 0.3, speed 0'],
  ['sun.cookie {kind, aspect, farAspect}', "'dapple', 1.5, 3", "kind 'cloud' = CLOUD SHADOW, the key that is SEEN to move: a few large masses (scale px wide, scale / aspect tall) in two flat levels (umbra + a half-tone band `softness` wide) that TRANSLATE by whole px (wind × speed), so a shadow slides and nothing boils. Evaluated at the px's own layer position: with `far` > 0 the planes behind show it too (each at its own scale and speed × its parallax, squashed by farAspect: shadows lying on a sea, a plain), moving in time only, never with the camera [bg, rigid]. The dapple (default) is leaf light: it morphs, and at contrast < 0.3 its drift changes a few px in a hundred. stats.key.cloud says which", "contrast 0.3–0.45, scale 200–300, speed 4–10, far 0.5–0.8"],
  ['sun.cast {casterDist, self}', '48, true', "FORM CASTERS: a play-plane solid painted with occ OCC_CAST (176; gfx/pixelbuf.js) keeps its own light — the key never shades it with its own body — and throws its shadow at most casterDist px: nothing more than casterDist px from a form caster is shaded by it, on the ground or on another form caster. casterDist is ONE length for every form caster of the frame, the CAP: under it each caster throws as far as its own body runs along the light (the casterThrow row), so a low prop's shadow is as long as the prop is tall and only a mass taller than the cap reaches it. keyLight() writes the cap from the elevation (48 up to 45°, 28 at 60°, 13 at 75°, never under 12; its `caster` option sets it outright). A thing whose shadow must be longer than the cap, or lie apart from its body, leaves the per-frame cast: a thin thing held off the ground (a rail, a bar on posts) is painted occ 0 with contact shade (paint/rimbake.js bakeOcclusion), a standing mass gets its own baked cast (bakeCast with its `length` and `perByte`). For a mass with its own normals over what it shades (a hull, an envelope, a tank, a boulder); ground and ledges stay occ 255. self false = every solid is a form caster. A low sun with occ 255 masses otherwise puts each mass and everything `dist` px behind it in umbra", 'casterDist 12–64'],
  ['sun.cast.casterThrow', '1 (0 with a casterDist of your own)', "px of shadow a FORM CASTER throws per px of its OWN BODY along the light, up to casterDist. The cast reads a silhouette, so the body behind the face that looks at a receiver stands for the caster's height: a bar 2 px thick throws 2 px × casterThrow, a prop 9 px tall 9 px × casterThrow, a tall mass the whole casterDist, and a rounded body a rounded shadow. An upright throws from its FOOT by the body straight above it: a pole 2 px thick under a side key throws a line as long as it is tall × casterThrow from its foot (beside its length only its thickness × casterThrow). keyLight() writes cot(elevation), 0.25 … 3 (1.28 at 38°, 1 at 45°, 0.58 at 60°; its `throw` option sets it outright). A COVER is exempt: an awning, a porch roof, a roof over an open side painted occ OCC_COVER (192; gfx/pixelbuf.js) shades everything within casterDist px down-light of it however thin it is. 0 = no such limit for any form caster, and that is what an env gets that sets casterDist itself and no casterThrow (the length it names is thrown by every form caster). Not applied with self false", '0.25–3; 0 for the plain sweep'],
  ['sun.cast.actorDist', '– (no cap of its own)', "px a MOVER throws its shadow: every px the frame drew that is not the play layer's own (a figure, a carried prop, a Batch platform). Caps the depth-offset shadow (a figure onto the wall behind it) and the cast march (a Batch solid) alike; the scene's own relief keeps shadowLength / maxDist / cast.dist. keyLight() sets it (24 px × the frame unit, less under a high key), so a low key that runs the scene's shadows long leaves a figure a short one. Needs the play layer's caster map (the renderer builds it for every scene)", '12–32 × the frame unit'],
  ['sun.farShadowAir', '1', 'share of the shafts and area pools (env.areas) that still lands on a background px in FULL baked key shade (needs sun.farShadow). They are added after the key, so at 1 they lift a baked shade back to the plane\'s mid value [bg, rigid]', '0.2–0.5'],
  ['fog.keepShade', '0', 'share of the haze taken off a background px in FULL baked key shade (needs sun.farShadow; mark door voids, deep undersides, the lee of a mass with paintKeyShade / castKeyShade): the darks of a far plane survive a daylight haze [bg, rigid]', '0.4–0.7'],
  ['rim {plane, minThick}', 'false, 10', "the rim as a LIT PLANE (plane: true — ask for this one): an edge that faces the light along x is round(width × |dir.x|) px wide, one that faces it along y round(width × |dir.y|) (width default 2 here: 2 px where the edge faces the key squarely, 1 where it grazes it), and only a mass at least minThick px thick, into the mass and along the edge, takes it: posts, poles, crate lips, ropes, nets and grass keep their own colour. The foreground takes none unless fg is given (true / 'all'). solid defaults to 0.3; undithered and under the bloom threshold like the line. stats.key.rim = 3", 'width 2, minThick 8–14, gain 1–2.5'],
  ['sun.farWell / farWellRange', '0 / [.05,.35]', 'farWell > 0 WITH env.shafts: background layers get the key only where the frozen shaft haze amount passes farWellRange (the well). 0 = the key reaches every far layer. Without a shafts block the gate is off (a warning says so); a well with no visible haze = shafts.intensity 0 [bg]', '0; 1 with a well'],
  ['sun.farShadow', '– (off)', 'key share left in a baked KEY SHADE behind the play plane: on background layers the occ byte becomes how deep a px sits in the key\'s shadow (paint/surface.js castKeyShade, paintKeyShade). The px keeps its relief and the fill, so the shaded part stays a form [bg, rigid]', '0.1–0.25'],
  ['litClamp', '0.7', 'the brightest channel a non-emissive px reaches (the colour is scaled down whole, hue kept): keeps lit surfaces under the hot palette entries. White under a warm SUN needs 1–1.1, or it stops at a light grey and snaps to whatever pale entry is nearest; white under a warm LAMP is the lamp case (at 1–1.1 its pool sits near white and takes the ramp\'s own top steps)', '0.42–0.7 lamps (on white 0.6–0.8); 1–1.1 sunlit white'],
  ['warmCap {clamp, knee, ratio}', 'off (clamp .45, knee .6, ratio [1.15,1.6])', 'light whose r/g is in ratio stops at clamp through a shoulder', ''],
  ['emissiveGain', '0.5', 'self-brightness of emissive pixels (albedo × emis × 4 × gain)', '0.25–1'],
  // GI
  ['gi.intensity', '1', 'scale of the bounce / emitter light', '0.6–1.4'],
  ['gi.emissiveGain', '1', 'how strongly emissive pixels light the scene', '1–3 (small emitters need more)'],
  ['gi.bgGain', '0.3', 'emitters on background layers, relative', ''],
  ['gi.lightGain', '0.35', 'addLight() disc gain', ''],
  ['gi.sky / gi.skyBelow', '[0,0,0] / 1', 'skylight radiance and its share from below (world-space sky map)', 'outdoors 0.1–0.25; closed 0'],
  ['gi.far', '0.55', 'constant GI behind the play plane = sky × far [bg]', ''],
  ['gi.depthFalloff / normal / dirSign', '2 / .7 / 1', 'GI behind the wall, normal response, direction sign', ''],
  ['gi.absorption / bounce / solidDepth / emitMin / opaqueAt / emitterOpacity / bgOpacity', '.008 / 1 / 4 / .02 / .5 / .1 / 0', 'transport details (passes/gi.js)', 'solidDepth 6–12 in caves'],
  ['gi.cadence / cadenceFrom / lowPool / edgeFade', '2 / 0 / 1 / 0', 'perf knobs', ''],
  // fog + haze
  ['fog {near, far, density, start}', '[.21]×3, [.52]×3, .825 (0 without a block), .46', 'depth fog behind the play plane only; the defaults give 24 / 48 / 70 % at z .68 / .80 / .92 [bg]', 'bg1 ~20–25 %, bg2 ~45 %, bg3 ~75 %'],
  ['fog.hue', '0', 'share of the material\'s own hue the fog colour takes on (its luma unchanged): a warm far mass in bright daylight stays warm and lighter instead of going to the fog\'s grey-blue [bg, rigid]', '0.4–0.6 high-key daylight'],
  ['fog.form', '0', "share of the key's MODELLING (lit facets brighter, shaded facets darker than a flat face) kept through the depth fog: the fog veils the body, the form stays [bg, rigid]", '0.4–0.7 with relief normals behind'],
  ['fog {heightFalloff, baseY, heightRange, mist, mistScale, mistSpeed, mistFps, emissiveCut}', '0, view bottom, view height, 0, 90, 6, 10, 0', 'height fog, quantised mist (no drift when rigid), far emitters cut through [bg]', 'mist ≤ 0.05'],
  ['shafts.enabled / mode / dir / origin', 'true when env.shafts is given, else off / auto / sun.dir / –', 'god rays (parallel or radial); FROZEN per scene in scrolling scenes [bg]', 'parallel'],
  ['shafts.color / intensity / gain', '[1,1,1] / .75 / 1', 'haze colour and strength [bg]', 'intensity 0.3–1'],
  ['shafts.sky', '1', 'share of the haze added over SKY px (z 255). Over a painted sky the haze draws its own discs and arcs round the source: 0–0.2 keeps it on the far layers only [bg]', '0–0.2 over a painted sky'],
  ['shafts.decay / density / zNear / zFar / zFrame', '.985 / 1.5 / .5 / .95 / .2', 'march reach and the volume\'s depth range [bg]', 'decay 0.96–0.99'],
  ['shafts.occlusion / midOcclusion / softness / sourceDepth / farGain / glowWeight / skyLum', '.4 / .15 / .4 / 20 / .9 / 1 / 0', 'volume definition [bg]', ''],
  ['shafts.source {x, y, radius, radiusY, power} / sources[≤2]', 'sky.glow', 'bright source region; radiusY ≫ radius + power 2 = flat-topped column [bg]', ''],
  ['shafts.streak {scale|count, contrast, speed, parallax, sway, breathe}', '{36, .26, 0, .1, 0, 0}', 'beam structure (frozen at t = 0 when rigid) [bg]', 'contrast ≤ 0.3'],
  ['shafts.levels / levelTop', '3 / .9', 'haze resolved to flat levels with binary beam edges at full res [bg]', 'levels 3'],
  ['shafts.peak / peakNear / peakRange', '1 / 1 / [.45,.95]', 'frozen-light resolve: mean vs brightest moment per layer pixel [bg]', ''],
  ['shafts.noise / motes / fps / anchor / overlay', '0 / 0 / 12 / world / –', "dust variation along the beams, mote sparkle, beam animation steps per second (0 = continuous), what the half-res grid is locked to ('world' | 'screen'). overlay: 'far' breaks the rigid rule on purpose: only for seeing a rigid check fail [bg]", ''],
  // bloom
  ['bloom.enabled / threshold / knee / intensity', 'true / .95 / .5 / 1.6', 'glow source and strength', 'threshold 0.9–1.2, intensity 1–3'],
  ['bloom.radius / halo / tight / emissive / sky / max / gain', '10 / .1 / 1.4 / .8 / .1 / 6 / 1', 'shape of the glow (a wide halo on small emitters draws a flat "soap bubble")', 'radius 10, halo 0.1'],
  ['bloom.quant / hyst / half / dither / ditherFar', '.05 / .2 / 0 / 0 / 0', 'glow as flat levels with hysteresis (no flicker between palette steps)', 'quant 0.05'],
  ['bloom.land / landGain / landMax', '.85 / 4 / 1.5', "share of the glow that lands on a surface as light on its material (× albedo × landGain, ≤ landMax × the plain add): bricks round a lamp brighten in their own hue, joints stay dark. Sky, emitters: plain add. 0 = a flat veil (grey / violet discs over dark walls)", 'land .85; 0 only for a lens-glare look'],
  ['bloom.glow {gain, radius, window, threshold, knee, points, step, stepDither}', '{1.8, 8, 10, .02, .04, true, 0, 0}', "a light's presence in the air: wide smooth halo round 'point' lights' emitters", 'gain ≤ 2, radius 6–10'],
  // analytic lights
  ['lights.enabled / k', 'true / 3', 'analytic surface term of addLight kinds point / spark / glow / pools', 'k 2–4'],
  ['lights.falloff / cutoff / steps', '.55 / 2 / [[.635,1.1],[.32,.42],[.15,.15]]', 'u = e^(−d / (falloff·radius)) → value through steps; cut at cutoff·radius', ''],
  ['lights.levels / fade', '0 / .4', 'flat levels of the falloff (0 smooth, −1 three hard steps); fade end. Flat levels on a standing light = hard concentric discs', 'levels 0'],
  ['lights.color / tint / tintNear', 'own / [1,1,1] / [1,1,1]', 'one colour for every point / spark light; multiplier; extra tint near the light', ''],
  ['lights.soak / shadow / free / normal / stride', '28 / 6 / 3 / .3 / 2', 'occlusion march: soak = px a light fades over INSIDE the solid it touches; shadow = px over which it fades through OTHER solids (bigger = lighter shadows); free = px passed for free; normal = how much a surface facing the light gains (bumps, bevels, tilted blocks)', 'speckle: shadow 2, soak 40; figures by a lamp: shadow 12–16'],
  ['lights.penumbra', '0', 'soft occluder shadows: two more rays to the light\'s edges (± penumbra × distance) — the shadow of an occ 255 solid gets a half-tone band that widens away from it instead of a stepped hard wedge (3× the march cost of point / glow lights)', '0.15–0.25 by shelves, beams, props'],
  ['lights.shadowMin', '0', 'least share of a point light that gets through other solids: the floor of every occluder shadow (an occ 255 figure by a lamp throws a readable shadow, not a black cone)', '0.25–0.45'],
  ['lights.dither / wobble / wobbleScale', '.02 / .4 / 9', 'world-anchored dither seam and noise that bends the falloff contours (0 / 0 = the palette draws contour RINGS round every light). A dither past 0.02 stipples every lamp pool with single px: with a palette set the renderer says so once (ditherNotice); break rings with wobble and with ramps that hold the lamp-lit tones instead', 'dither ≤ 0.02, wobble 0.1–0.4'],
  ['lights.breath / breathPeriod / arrive / budget', '.02 / 4.2 / 9 / 12', "slow swell of point lights; ticks to come on; lights shown in full (past it the furthest from the view centre fade: addLight({ important: true }) keeps one, the renderer names the faded ones once)", 'breath ≤ 0.03'],
  // time
  ['loop', '0 (off)', 'seamless-loop length in seconds: every time-driven period (lights.breathPeriod, shafts.streak.swayPeriod / breathePeriod) snaps to a divisor of it and every drift (fog.mistSpeed, sun.cookie.speed, shafts.streak.speed, shaft noise) stops. Time-driven fields otherwise: breath 4.2 s, sway 24 s, breathe 6.5 s', 'the clip length (films / GIF loops)'],
  ['lights.spark {k, reach, lit, self, levels, dither, wobble}', '{.5, 1.5, .12, .2, 3, .1, .35}', 'small carried light; weak on the HERO band (its carrier)', 'levels 3'],
  ['lights.glow {k, reach}', '{1, .6}', "kind 'glow': own colour, lit scenes too", ''],
  ['lights.pool {enabled, k, reach, min, own, normal, levels, dither, wobble}', '{true, 2.2, 1.8, .2, true, .55, 0, 0, = lights.wobble}', "'plain' lights as pools of light in a dark scene", 'k 2–2.5'],
  // darkness + darks
  ['dark / darkGain', '0 / 1', 'darkness of the play plane + foreground (× setDarkMap map)', '0–0.95'],
  ['darkAmbient', '0.6', 'share of the fill that dims with darkness (rest = floor that keeps form)', '0.6–0.85'],
  ['darkFar / darkFarGain / darkFarRate', '= dark / 1 / 3.5', 'constant darkness behind the play plane, eased per second [bg]', ''],
  ['toe', '–', '[r,g,b] darkest lit tone (soft max) or [r,g,b,K] fading lift', 'K 5'],
  ['toeAlbedo', '–', '[gain, refLuma, low]: toe follows albedo (dark keeps form)', '[0.3, 0.014, 0]'],
  ['actorLight', '–', 'least light an actor-band pixel (HERO … ACTOR) receives', 'open-shade level'],
  ['frame', '–', '[r,g,b] or {color, z}: EVERY px nearer than z (default .18: NEAR and FORE) outputs this one flat colour — no light, bloom, dither or detail. A near layer that must show lit detail goes past z (or set z lower)', "the palette's darkest ink; z .1–.18"],
  ['areas / areaGlow {color, gain, levels, spread, height}', '– / {[.2,.2,.2], 1, [1,.55,.25], 1, 110}', 'columns of glow rising from world points, in each layer\'s own px [bg]', ''],
  ['areas[] {x, y, w, h, color, gain, shape, falloff, onMaterial, level}', '≤ 8; color / gain = areaGlow\'s, column, 1, 0, 1', "one SPILL of light onto everything behind the play plane, placed in each layer's own px at the point's home camera (rigid: keep x, y fixed, e.g. a lamp's pivot, never its swinging bob). shape 'column' rises from (x, y); 'pool' is an ellipse w × h round it. gain multiplies areaGlow.gain; falloff = share kept per background band further back (wall 1, bg1 f, bg2 f², bg3 f³, sky f⁴); onMaterial = share that lands × the layer's albedo (sky px: plain); level 0..1 is held to 8 steps (a lamp that kindles) [bg]", 'pool w 80–160; falloff 0.6–0.8; onMaterial 0.5–1'],
  ['areaGlow.wobble', '0.25', "how far a layer-anchored noise bends the edge of a 'pool' spill (0 = clean ellipses) [bg, rigid]", '0.15–0.3'],
  ['rim {dir, width, color, gain, emissive, glow, fg}', '– (off); sun.dir, 1, sun.color, 1, 0, 0, true', "light from BEHIND on silhouette edges: a play-plane or foreground px whose neighbour toward the light (dir = the way the light TRAVELS, snapped to 8 ways; 1–4 px) is a background layer or the sky adds albedo × color × gain. emissive / glow: + that share of the neighbour's own emissive light / of the area glow there (light bleeding through). fg false = play plane only. With env.frame the flat band takes the rim too. Receivers are never behind the play plane", 'gain 0.4–1.5, width 1; glow ≤ 1'],
  ['rim {line, solid, bloom}', 'false, 0.5, false', "the rim as ONE UNBROKEN LINE (line: true; also on when solid or bloom is given; off by default: an env with only rim {width, color, gain} gets the plain albedo × color × gain rim): the share `solid` of it is the light's own colour whatever the albedo under it (an ink outline or a flat black frame px takes it too; albedo alone leaves a dotted edge), a rim px is never dithered by the grade, and it stops just under bloom.threshold, so gain is free of the bloom (bloom true = let it glow; a blooming rim slides its halo over the planes behind). Without line = albedo × color × gain only, dithered: a dotted edge wherever the edge px is dark. fg 'all' = a foreground px takes the rim against the play plane too (rope coils, caps of a fore frame in front of a lit deck), not only against the background. A rim for the planes BEHIND the play plane is baked: paint/rimbake.js bakeRim", 'solid 0.4–0.8; gain 1–3'],
  ['fog.layers {bg1, bg2, bg3: {density, amount, color}}', '– (the one fog curve)', "a background band's own fog: density = fog.density for that band, or amount = its fog share 0..1 outright; color = one flat fog colour for it (else fog.near → fog.far). One haze step per plane [bg, rigid]", 'amount .2 / .45 / .7'],
  ['occlusion {fill, key}', '0.6, 0.3', "how far a px's baked ao byte (paint/rimbake.js bakeOcclusion: contact and crevice darkening from the forms, on any plane) dims the fill and the key (and lamps). 0, 0 = the ao byte is ignored [rigid: a constant of the layer's own px]", 'fill 0.4–0.8, key 0.2–0.4'],
  ['dof {focus, range, strength}', '– (off); the middle of the play band, its half depth + .02, 0.6', 'depth of field on the play band and foreground ONLY: a px mixes toward the mean of its 3 × 3 neighbours of the same scroll layer by strength × how far its z lies outside focus ± range (full at 2 × range). Only out-of-focus px of the same layer are tapped: silhouettes stay crisp; background softness is baked into the layers, never blurred here', 'strength 0.4–0.8'],
]);

/**
 * A time-driven LightEnv period under env.loop: snapped to the nearest divisor of the loop (renderer + light passes).
 * @param {any} env @param {number} p seconds
 */
export function envPeriod(env, p) {
  const T = env && env.loop > 0 ? +env.loop : 0;
  return T > 0 && p > 0 ? T / Math.max(1, Math.round(T / p)) : p;
}

/**
 * A LightEnv drift speed under env.loop: 0 (a drift never repeats). @param {any} env @param {number} v
 */
export const envDrift = (env, v) => (env && env.loop > 0 ? 0 : v);

/**
 * THE KEY LIGHT IN ONE CALL: where it stands, as two angles, → the env fields that must agree (sun.dir, sun.face,
 * sun.wrap, sun.shadowLength, sun.cast.dist, sun.cast.casterDist, sun.cast.casterThrow, sun.cast.actorDist, and the rim when it stands
 * behind the scene). Returns a PATCH of existing
 * fields ({ sun, rim? }); merge it with mergeEnv(env, patch) (app/app.js: nested blocks are merged, not replaced).
 *   azimuth    degrees round the picture: 0 = the light stands to the RIGHT, 90 = straight ABOVE, 180 = to the left,
 *              270 = below. Shadows fall the other way
 *   elevation  degrees out of the picture plane, 0..90: 0 = raking along the picture (long shadows, strong modelling,
 *              faces in half light), 90 = straight on (flat: every face lit, no cast shadow)
 *   behind     the light stands BEHIND the scene: fronts sit in half light, silhouettes take a lit rim plane, depth
 *              shadows run long toward the viewer; a translucent material (gfx/material.js transl) glows
 *   color      linear [r, g, b] · intensity (both left to the env when omitted) · length: the shadow length in px of your frame (else from the
 *              elevation, scaled with the frame) · unit (core/scale.js)
 *   face       sun.face outright (else keyFace(elevation, behind): 0.81 at 45°, 1 straight on). Figures take the face
 *              share like every camera-facing px (see the sun.face row): face 1 keeps flat-drawn movers at the full key
 *   actor      px a mover's own shadow may run (sun.cast.actorDist; default 24 × the unit, less under a high key):
 *              the scene's relief shadows follow `length`, a figure's stays by its body
 *   caster     the most px a FORM CASTER (occ OCC_CAST) throws its shadow (sun.cast.casterDist). Default: 48 × the
 *              unit × cot(elevation), held to 12 … 48 × the unit (48 up to 45°, 28 at 60°, 13 at 75°: a high key throws
 *              a short one); with `length` given, length × 48 / 90, at most 48 × the unit. It is ONE cap for every form
 *              caster of the frame; under it each throws by its own body (`throw`). A mass that must throw farther
 *              gets a larger `caster` or its own baked cast (bakeCast)
 *   throw      px of shadow a form caster throws per px of its own body along the light (sun.cast.casterThrow).
 *              Default: cot(elevation), held to 0.25 … 3 (1 at 45°): a prop's shadow is as long as the prop is tall
 *              × this, a 2 px bar's 2 px × this. 0 = every form caster throws `caster` px whatever its size
 * @param {{ azimuth?: number, elevation?: number, behind?: boolean, color?: ArrayLike<number>, intensity?: number,
 *   length?: number, face?: number, actor?: number, caster?: number, throw?: number, unit?: any }} [o]
 * @returns {{ sun: Record<string, any>, rim?: Record<string, any> }}
 */
export function keyLight(o = {}) {
  // (keyFace is hoisted: the face share of a key at an elevation)
  const RAD = Math.PI / (2 * 90);
  const S = scaleOf(o.unit), az = (o.azimuth ?? 110) * RAD;
  const el = Math.min(90, Math.max(0, o.elevation ?? 45)), er = el * RAD, behind = !!o.behind;
  const sn = Math.sin(er), cs = Math.cos(er);
  // the way the light TRAVELS in the picture (x right, y down): away from where it stands
  const r6 = (/** @type {number} */ v) => Math.round(v * 1e6) / 1e6 + 0;
  const dir = [r6(-Math.cos(az)), r6(Math.sin(az))];
  const color = o.color ? [o.color[0], o.color[1], o.color[2]] : null, intensity = o.intensity ?? 1;
  // shadow length follows cot(elevation), 1 at 45°, held to 0 … 3 × the base
  const cot = sn > 1e-3 ? Math.min(3, cs / sn) : 3;
  const face = o.face !== undefined ? Math.min(1, Math.max(0, o.face)) : keyFace(el, behind);
  const wrap = behind ? 0.9 : 0.6 + 0.35 * cs;
  const len = o.length ?? S.len(90) * cot * (behind ? 1.5 : 1);
  // a form caster's throw follows the key too: cot(elevation) of the default 48, held to 12 … 48 (a high key: short)
  const caster = o.caster ?? Math.min(S.len(48), o.length !== undefined ? (o.length * 48) / 90 : S.len(48) * Math.max(0.25, cot));
  /** @type {{ sun: Record<string, any>, rim?: Record<string, any> }} */
  const patch = { sun: { enabled: true, dir, face: r6(face), wrap: r6(wrap), shadowLength: r6(len), cast: { dist: r6(Math.min(2 * S.len(160), (o.length ?? S.len(160)) * Math.max(0.25, cot))),
    casterDist: r6(Math.max(0, caster)), casterThrow: r6(Math.max(0, o.throw ?? Math.max(0.25, cot))), actorDist: r6(o.actor ?? S.len(24) * Math.min(1, Math.max(0.75, cot))) } } };
  // colour and strength only when given: the env's own stay otherwise
  if (color) patch.sun.color = color;
  if (o.intensity !== undefined) patch.sun.intensity = intensity;
  if (behind) { patch.rim = { plane: true, dir, gain: r6(1.2 * intensity), width: 2 }; if (color) patch.rim.color = color; }
  return patch;
}

/**
 * The share of the key a camera-facing px gets (env.sun.face) under a key at `elevation` degrees out of the picture
 * plane: what keyLight() writes. A flat-drawn figure is lit by exactly this share on every px.
 * @param {number} [elevation] 0..90 @param {boolean} [behind] the key stands behind the scene
 * @returns {number} 0.35 (raking) … 1 (straight on); behind: 0.3 … 0.45
 */
export function keyFace(elevation = 45, behind = false) {
  const sn = Math.sin(Math.min(90, Math.max(0, elevation)) * (Math.PI / (2 * 90)));
  return behind ? 0.3 + 0.15 * sn : 0.35 + 0.65 * sn;
}

/** the widest dither that keeps single px out of a palette frame: the point lights' seam, the grade's seam */
export const DITHER_MAX = Object.freeze({ lights: 0.02, grade: 0.06 });

/**
 * What to say about an env whose dither is past what a palette frame carries: '' when it is fine (no palette, or
 * lights.dither ≤ 0.02 and grade.dither ≤ 0.06), else one line naming the field, its value, the limit and what to do
 * instead. The renderer prints it once per env (console); checks may call it with the env they are given.
 * @param {any} env @returns {string}
 */
export function ditherNotice(env) {
  if (!env || !env.palette) return '';
  const lt = env.lights ? +env.lights.dither : NaN, gr = env.grade ? +env.grade.dither : NaN, why = [];
  if (lt > DITHER_MAX.lights) why.push(`lights.dither ${lt} is over ${DITHER_MAX.lights}`);
  if (gr > DITHER_MAX.grade) why.push(`grade.dither ${gr} is over ${DITHER_MAX.grade}`);
  if (!why.length) return '';
  return `dither: ${why.join(' and ')} with a palette set: the seam between two palette entries becomes a stipple of single px across every lit surface. ` +
    `Keep lights.dither ≤ ${DITHER_MAX.lights} and grade.dither ≤ ${DITHER_MAX.grade}; steps round a lamp are cured by ramps that hold the lamp-lit tones and by lights.wobble 0.1–0.4, not by a wider dither.`;
}
