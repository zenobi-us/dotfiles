// @ts-check
// Composite / shade: G-buffer + sun + GI + shafts → hdr (linear). Every pixel, by its depth z:
//
//   L      = ambient(z) + sunColor·sunVis·sunN·fgW + gi·giIntensity·giDepth(z)·giN·fgW
//   points = Σ analytic point lights  colour·value(e^(−d/falloff)·vis·N)        (play plane and foreground only)
//   lit    = cap(albedo·(L + points)) + albedo·emissive·4·emissiveGain
//   out    = mix(lit + albedo·rim, fogColor(z), fog(z)) + albedo·keyModelling·fog(z)·fog.form + shafts·smoothstep(zNear, zFar, z) + areaGlow
//            (fog: behind the play plane; fog.form keeps the key's lit / shaded facets through the fog)
//
// ambient(z)   env.ambient.near at z = FRONT → env.ambient.far at Z_FAR (last background band); a background band
//              may have its own constant (env.ambient.bg1 / bg2 / bg3); × (1 − ambient.form · n.y): up-facing facets
//              get more of the fill (it comes from the sky), down-facing less
// sunVis       play plane: the sun pass (shadow × cookie). Behind it (z > Z_BEHIND) the sun follows the light well
//              when env.sun.farWell > 0 AND env.shafts is on: mix(1, smoothstep(lo, hi, shaft amount), farWell); and
//              with env.sun.farShadow set, × mix(1, farShadow, occ byte): key shade baked into the layer
//              (paint/surface.js castKeyShade / paintKeyShade)
// sunN         face + sunWrap · dot(n, toLight)         (sun.face 1 = default: flat normals → 1; face < 1: a
//              camera-facing px gets `face` of the key, a facet tilted away face·nz — tops lit, faces in half light)
// giDepth(z)   1 on the play plane (z ≤ WALL), exp(-(z-WALL)·depthFalloff·3) behind it
// giN          1 + giNormal · conf · dot(n, lightDir)   lightDir = GI direction texture when the GI pass provides one,
//              else the gradient of the fluence (toward brighter light)
// fgW          foreground weight: env.fgLight (≈0.1) for z < Z_FRAME rising to 1 at Z_FULL_FG, so the framing
//              foreground receives almost no sun / GI and stays a near-black silhouette. With env.frame set, pixels
//              nearer than its z (default Z_FRAME) output that one colour instead (pre-inverted through the grade on the CPU).
// cap          no non-emissive light above env.litClamp (0.70 linear: keeps lit surfaces under the palette's hot
//              colours): the colour is scaled down whole until its brightest channel is at the clamp (hue kept). Optional env.warmCap: light whose r/g ratio is in warmCap.ratio stops at warmCap.clamp
//              through a shoulder (identity below knee·clamp), so warm lit surfaces stay one step under the palette's
//              flame colours. Off by default.
// fog(z)       1 - exp(-2·density·d²), d = (z-start)/(1-start), never on the play plane (z ≤ Z_BEHIND);
//              × height falloff; × quantised mist noise evaluated in the pixel's OWN layer space.
//              Fog colour = mix(fog.near, fog.far, d), × the material's own hue by fog.hue (albedo / its luma).
// shafts       env.shafts.levels > 0: the raw shaft amount (shafts.a) is quantised to that many flat levels and the
//              beam structure is made binary HERE, at full resolution, so the edges of the haze bands are beam
//              geometry and not contour lines of a smooth field (smooth fields + palette snap = crawling contours).
// SKY pixels (z byte 255) are output UNLIT: their albedo (the sky gradient the G-buffer wrote) decoded to linear ×
//              env.sky.gain, plus the air light (shafts × env.shafts.sky, area glow); no fog, no ambient.
// Empty pixels (z byte 0) cannot occur after the sky pass; they output black.
//
// ANALYTIC POINT LIGHTS (renderer.addLight kinds 'point', 'spark', 'glow', and 'plain' lights as pools in the dark;
// composite.js gathers ≤ MAX_POINTS per view, POINT_BUDGET of them in full, the rest fading by rank):
//   u   = e^(−d / (falloff·radius)) · vis · N                d = px to the light in the pool's shape (d.y / aspect),
//                                                            cut at cutoff·radius
//         SOFT lights (addLight soft): u = T.y · (1 + s²/h²)^−1.5, s = d / D — a lamp standing in front of the
//         surface: flat on top, no core, peaks at the second step and still reaches as far
//   penumbra (env.lights.penumbra > 0, point / glow kinds): vis = mean of three marches, to the light and to its edges
//         ± penumbra × d across the ray — a shadow edge with half tones that widen away from the solid
//   vis = e^(−own/soakOwn) · e^(−max(other − free, 0)/soakOther): a march through the play-plane solids (scene.a)
//         from the pixel to the light in `stride` px steps. `own` = the receiver's own body (light soaks a few px into
//         the face of the solid the light stands on), `other` = any other solid on the way (a ledge shades what is
//         under it; ≤ `free` px of bumps are ignored).
//   value(u) runs piecewise-linearly through env.lights.steps (u = steps[i][0] → steps[i][1]) and on down to nothing
//         at fade·steps[2][0], then optionally resolves to `levels` flat levels (0 = smooth; −1 = three hard steps).
//   kind 'point' (u_ptCol.a > 0): smooth falloff with a world-anchored dither seam and a world-fixed WOBBLE noise that
//         bends the falloff contours (circles snapped to a palette read as CG; irregular patches read as light).
//   kind 'spark' (u_ptCol.a < 0): a small carried light — its own gain/reach (env.lights.spark), flat levels so a
//         moving pool changes pixels only at its ring edges, weak on the HERO band's own pixels (its carrier).
//   'plain' lights as POOLS (u_ptCol.a == 0): in a dark scene, k × darkness of the receiving pixel; own levels,
//         dither and wobble (env.lights.pool), normal strength pool.normal.
//   hdr.a flags point-lit pixels: the grade pass does not dither them (stipple on lit surfaces reads as noise).
//
// ACTOR LIGHT: pixels in the actor band (HERO … ACTOR) never receive less light than env.actorLight, so in a dark
//   scene a character keeps the tones that separate its parts.
//
// TOE: env.toe is the darkest tone a lit pixel can have. Two shapes:
//   env.toe = [r, g, b]      soft maximum — every tone under the toe lands on it (they merge)
//   env.toe = [r, g, b, K]   fading lift (K ≥ 1.5): toe · e^(−l / (K·toe)) is added — black lands on the toe and the
//                            tones under it keep 1 − 1/K of their separation
//   env.toeAlbedo [gain, ref, low] scales the toe by 1 + gain × clamp(albedo luma / ref − 1, low, 1): dark keeps
//   black-on-black form (a lighter material lands one palette step above a darker one).
//
// AREA GLOW: env.areas[] = { x, y, w, h } world points (a glowing pit, a fire, an opening) — behind the play plane
//   (z ≥ Z_AIR: back wall, background layers, sky) every pixel adds three flat levels of env.areaGlow.color shaped as
//   three nested tapering columns rising from the point, evaluated at the pixel's OWN LAYER position (the point's place
//   on that layer = where it lines up with the play plane at the point's home camera). Rigid on every layer.
//   Per area (≤ MAX_AREAS, each optional; unset = the env.areaGlow values):
//   its own colour × gain × level (u_areaCol.rgb), shape 'pool' (three nested flat ellipses round the point, the edge
//   bent by a noise of the pixel's own layer position) instead of the column, falloff (share kept per background band
//   further back) and onMaterial (the share that lands × the layer's albedo; sky px take the plain add).
//   OVERLAPS: where areas overlap the brightest wins per channel (a max, never a sum), and an area's shape depends
//   only on its own fields (a pool's edge noise is offset by the point's x, y, not by its place in the list). So the
//   order of env.areas does not matter, adding or dropping one area never moves another, and two identical areas
//   render exactly like one.
//
// RIM (env.rim): light from behind on the silhouette edge that faces it. A play-plane or foreground px (z ≤ Z_BEHIND)
//   whose neighbour 1 … width px toward the light is a background layer or the sky adds albedo × rim colour, plus
//   rim.emissive × that neighbour's own emissive light and rim.glow × the area glow at the neighbour's layer position
//   (light bleeding through from behind). Added after the cap and the toe; the framing band (env.frame) takes it too
//   unless rim.fg is false. The receivers are never behind the play plane, so nothing there is re-lit.
//   THE WORLD'S END IS NOT AN EDGE: a neighbour beyond the play layers' own extent (u_rimExt: the buffer's pad ring
//   when the camera rests on a scene bound, or whatever shows past a play layer smaller than the view) is never
//   "open", so a mass that runs off the end of the level takes no rim there, in any of the three forms. Nor is it
//   mass: the plane rim counts a member's thickness INSIDE the world only (a post in the world's last column, a bar
//   on its last row stay thin), and the plain and line rims read the nearest px inside instead (a top edge keeps
//   its rim up to the last column; the face the world's end cuts stays dark).
//   LINE (rim.line: true; off by default: an env that only sets rim { width, color, gain } gets the plain rim): the rim is one unbroken line. The share rim.solid of it is the light's own colour
//   whatever the receiver's albedo (an ink outline, a flat black frame px take it too: albedo alone leaves gaps
//   wherever the edge px is dark); a rim px is never dithered by the grade (hdr.a = 1); and it stops under the bloom
//   threshold (u_rimK.w) unless rim.bloom, so its gain is free of the bloom (a px over the threshold before the rim
//   keeps its value). rim.fg 'all': a foreground px also takes it where the neighbour is the play plane.
//   Without the line = albedo × rim only, dithered, free to bloom. The framing
//   band (env.frame) follows the same rule: a rim-line px there is undithered too (alpha 1).
//   PLANE (rim.plane: true — the rim to ask for): the rim is a LIT PLANE of a big mass, not an outline round everything.
//   The two px axes are tested apart: an edge that faces the light along x (a side) is round(rim.width × |light.x|) px
//   wide, one that faces it along y (a top) round(rim.width × |light.y|) — up to width (default 2) where the edge
//   faces the key squarely, 1 px where it only grazes it, none on the far side. A px takes it only when its mass is at
//   least rim.minThick px (default 10) both INTO the mass and ALONG the edge, so a post, a pole, a crate lip, a rope, a
//   net, a blade of grass keep their own colour, and the rim runs on under them along the mass they stand on (the
//   width is asked on the px's own row and on the row minThick px in: where two thin members cross — a strand or a
//   post under a bar — neither is a mass). The
//   foreground takes none unless rim.fg is given (true, or 'all'). It has the line's qualities: rim.solid of it is the
//   light's own colour (default 0.3 here), never dithered, held under the bloom threshold unless rim.bloom.
//
// BAKED KEY SHADE AND WHAT COMES AFTER IT (env.sun.farShadow on; a background px whose occ byte is s = 0..1 deep in
//   shade, non-emissive): the haze, the shafts and the area pools are all added AFTER the key, so on their own they
//   lift a baked shade back to the plane's mid value. env.fog.keepShade k: the px takes the haze × (1 − k·s) — a door
//   void, the lee of a far mass keep their dark under a daylight haze. env.sun.farShadowAir a: it takes shafts and
//   area glow × mix(1, a, s) (default 1 = all of it). Functions of the layer's own
//   px: rigid.
//
// FOG PER LAYER (env.fog.layers.bg1 / bg2 / bg3): a background band's own density (or its fog share outright) and its
//   own flat fog colour replace the one curve on that band — constants of the layer.
//
// u_mode: 0 normal · 1 fog only · 2 light only (incl. point lights) · 3 air light as composited (frozen shafts × depth
//         weight + area glow; the 'shafts' debug view shows the pass's texture, which in a scrolling scene is the
//         frozen ATLAS of per-layer bands, not a screen image)
//
// RIGID BACKGROUND (on when the scene has a far background layer, u_giFar.a = 1). Behind the play plane nothing may
// be recomputed from the screen, or it re-forms while the layers scroll past each other:
//   shafts   the FROZEN light of the scene (renderer.js freezeLight, shafts.js FROZEN LIGHT): every pixel — sky, far
//            layers, nearer layers, back walls — reads the band of its OWN scroll layer at its own layer position (the
//            light that layer pixel has over all cameras that show it), and the beam pattern / levels are evaluated at
//            that same layer position. On each layer the light is a fixed picture in the layer's own pixels.
//            (env.shafts.overlay 'far': every layer reads the far layer's band instead — one overlay that slides over
//            the nearer layers; NOT rigid, a known-bad mode for checking the rigid test.)
//   far sun  follows the frozen shaft amount
//   gi       the constant u_giFar instead of the GI texture (play-plane lights and emitters do not paint patches that
//            slide over the far layers)
//   fog      height measured at the pixel's home world y; mist = quantised noise of the pixel's own layer position,
//            without drift
//   dark     env.dark dims the play plane and foreground; everything behind the play plane dims by the scene's
//            constant darkness only (u_*F, fog, shaft / sky gain, giFar: renderer.js resolveEnv, env.darkFar)
//
// DARKNESS MAP (renderer.setDarkMap). Darkness belongs to the PLACE: with a map set, a play-plane or foreground pixel is
// dimmed by  dk = env.dark × map(world position)  — one R8 texel per tile in world space, read bilinearly at the
// pixel's WORLD position, so nothing on the play plane re-tones when the camera or an actor moves: the fill dims by
// darkAmbient × dk, the key by dk, and the skylight share of the GI is re-scaled from the scene's one sky scale
// (u_dark.z, what the GI pass traced with) to 1 − dk:
//     gi' = gi + min(gi, giSky × skyScale) × ((1 − dk) / skyScale − 1)
// (exact for a pixel lit by the sky alone). Pools grow with the darkness of the RECEIVING pixel. Pixels behind the play
// plane never read the map (their darkness is the constant env.darkFar).
//
// Further terms (each a function of the pixel's own layer or world position, so rigid):
//   * SKY LEVELS: env.sky.glow.levels > 0 — the well of the sky is rebuilt here from the numbers the sky pass uses
//     (home view of the far layer), with an elliptical radius (glow.radiusY) and resolved to that many flat levels;
//     level edges are an ordered dither anchored in the sky's own layer, glow.dither wide. glow.ramp = the linear
//     colour of each level, else base + colour × level. Only the sky pass's OWN px are rebuilt: a sky px whose albedo
//     is not the gradient the sky pass writes there (a painted sky layer, a kit drawn on the sky plane: clouds, birds,
//     a far flyer at z 1) keeps its albedo.
//   * a background pixel's own EMISSIVE byte cuts the fog in front of it (env.fog.emissiveCut, 0 = off).
//   * per-layer background ambient: env.ambient.bg1 / bg2 / bg3 replace the near-to-far mix on that layer.

// MATERIALS (gMat: r = material id, g = ao; gfx/material.js). A px whose id is 0 and whose ao is 0 takes none of the
//   branches below, so a scene without materials is unaffected. Every term is a function of the px's own
//   bytes (and, for the lamps' gloss, of play-plane lights on play-plane px), so each holds on any plane and is rigid.
//   ao       fill × (1 − ao × occlusion.fill), key and lamps × (1 − ao × occlusion.key)          (env.occlusion)
//   receive  L = fill + receive × (key + GI + lamps): < 1 keeps a surface in its own ramp under a coloured light
//   gloss    + gloss × the light's OWN colour in two flat levels where the normal (n, nz) faces the half vector of the
//            view and the light (the key: toward it, 45° out of the picture; a lamp: from its place, as high over the
//            surface as its falloff length), held under the bloom threshold. A flat normal takes none from the key and
//            a two-level disc under a lamp
//   transl   + albedo × transl × (the share of the key the px's front does NOT get: 1 − face − wrap·N·L, so a facet
//            that turns away, or every px under a key that stands behind the scene (sun.face < 1) + the area glow at the
//            px's own layer position)
//   unlit    the px's albedo is its final tone: the grade the LUT pass applies is undone here (exposure, tint, contrast),
//            no light, toe, cap or rim; haze and air still apply behind the play plane; hdr.a = 2 tells the grade pass
//            to add no bloom and no dither. It wins over env.frame.

import { HEADER, SRGB, DEPTH, BAYER, NOISE, SCROLL_CLASS, HOME_VIEW } from './common.glsl.js';
import { MAT_RECEIVE_SCALE } from '../material.js';

/** uniform slots of the analytic point lights. composite.js shows POINT_BUDGET (12) of them in full and fades the rest
 *  in the remaining slots; the loop stops at u_ptCount, so unused slots cost nothing. */
export const MAX_POINTS = 16;
export const MAX_AREAS = 8;

export const COMPOSITE_FS = /* glsl */`${HEADER}
#define MAX_POINTS ${MAX_POINTS}
#define MAX_AREAS ${MAX_AREAS}
#define PT_TAPS 72
${SRGB}
${DEPTH}
${BAYER}
${NOISE}
float parallaxOf(float z) { return PARALLAX_OF(z); }
${SCROLL_CLASS}
${HOME_VIEW}
uniform ivec2 u_clsScroll[MAX_CLS];   // per scroll class: layer px = buffer px + scroll (world px on the play plane)
uniform vec2 u_clsPar[MAX_CLS];       // per scroll class: parallax
uniform vec2 u_camRange;              // camera travel of the scene (px)
uniform vec2 u_farPar;                // parallax of the far layer (the frozen light's own space)
uniform vec4 u_frz;                   // frozen light: xy = 1 / atlas size (half-res texels), z = on
uniform vec4 u_frzBand[MAX_CLS];      // per scroll class: band y (texels), width, height, 1 = the class has a band
uniform int u_frzCls;                 // >= 0: every pixel reads THIS class's band at its position there (overlay mode)
uniform vec4 u_giFar;                 // rgb = constant GI behind the play plane, a = rigid background on
uniform sampler2D u_albedo;
uniform sampler2D u_aux;
uniform sampler2D u_sunTex;
uniform sampler2D u_giTex;
uniform sampler2D u_giDir;
uniform sampler2D u_shaftsTex;
uniform sampler2D u_scene;  // a = play-plane occluder (point-light visibility)
uniform vec2 u_invBuf;
uniform vec2 u_camera;      // integer world px of buffer pixel (1,1)
uniform float u_time;
uniform vec3 u_ambNear;
uniform vec3 u_ambFar;
uniform vec3 u_sunColor;    // colour × intensity
uniform vec3 u_ambNearF;    // ambient / sun colour for pixels BEHIND the play plane: dimmed by the scene's constant
uniform vec3 u_ambFarF;     //   darkness only (env.darkFar), never by env.dark, so the background does not re-tone
uniform vec3 u_sunColorF;   //   when the darkness of the place an actor stands in changes
uniform vec4 u_sun;         // toLight.x, toLight.y, wrap, face (share of the key a camera-facing px gets)
uniform vec4 u_gi;          // intensity, depthFalloff, normal strength, direction source (0 gradient, ±1 texture)
uniform vec4 u_light;       // fgLight, emissiveGain, bands, skyGain
uniform vec3 u_fogNear;
uniform vec3 u_fogFar;
uniform vec4 u_fog;         // density, start, heightFalloff, mist
uniform vec4 u_fog2;        // height base y (world px), 1/height range, 1/mist scale, mist speed
uniform vec3 u_shaft;       // zNear, zFar, gain
uniform vec4 u_shaftCol;    // rgb = shaft colour × intensity × 0.4 (what the pass multiplies its amount by), a = beam contrast
uniform vec4 u_shaftQ;      // x levels (0 = smooth, as rendered), y amount of the top level, z far-sun well lo, w far-sun well hi
uniform vec4 u_far;         // x farWell (0..1), y lit-clamp, z mist fps, w fog.form (share of the key's modelling kept through fog)
uniform vec4 u_warm;        // warm cap: x clamp, y shoulder knee (fraction of the clamp), zw r/g ratio range (z >= w: off)
uniform vec4 u_beamA;       // x 1/scale (0 = threshold the half-res beams instead), yzw = octave phases
uniform vec4 u_beamB;       // xy = toward the light (parallel) or origin px (radial), zw = lateral origin px
uniform vec4 u_beamC;       // x radial (0/1), y reference radius, z breathe amplitude, w breathe phase
uniform vec4 u_frame;       // rgb = colour to output for z < a (already grade-inverted), a = env.frame's z (0 = off)
uniform vec4 u_far2;        // x = 1: behind the play plane the occ byte is KEY SHADE (env.sun.farShadow), y = key share in
                            // full shade, z = ambient.form (the fill models normals: up-facing lighter), w = fog.hue
uniform vec4 u_misc;        // x = share of the shaft haze added over SKY px (env.shafts.sky), y = lights.penumbra, z = share of the shafts
                            // and area glow that lands on a px in full baked key shade (sun.farShadowAir; 1 = all), w = share of the
                            // haze taken off such a px (fog.keepShade; 0 = none)
uniform int u_ptCount;
uniform vec4 u_ptPos[MAX_POINTS];    // xy = buffer px, z = falloff length (px; < 0: a soft light, no core), w = cutoff (px)
uniform vec4 u_ptCol[MAX_POINTS];    // rgb = colour × intensity (× lights.tint), a = kind: > 0 point / glow, < 0 spark, 0 pool
uniform vec4 u_ptExt[MAX_POINTS];    // x = aspect (pool height / width), y = 1 soft (flat-topped bell, no core), zw unused
uniform vec3 u_ptT;         // falloff thresholds on u, descending
uniform vec3 u_ptV;         // value of each step × lights.k
uniform vec4 u_ptOpt;       // x shadowMin (least share passing other solids), y soakOwn px, z soakOther px, w free px
uniform vec2 u_ptN;         // x normal strength, y march stride px
uniform vec3 u_ptNear;      // extra tint of the surface term inside the first step (gone halfway to the second)
uniform vec4 u_ptQ;         // x levels (0 smooth, < 0 three hard steps), y fade end (fraction of the last threshold),
                            // z spark light on its carrier's pixels (0..1), w unused
uniform vec4 u_actor;       // rgb = least light an actor pixel receives (linear), a = on
uniform vec4 u_toe;         // rgb = the darkest a lit pixel gets (linear), a = on
uniform int u_areaCount;
uniform vec4 u_area[MAX_AREAS];      // xy = world px of the glow's base (centre), z = half width px, w = height px
uniform vec4 u_areaCol[MAX_AREAS];   // rgb = linear light added at the core level (colour × gain × level), a = onMaterial share
uniform vec4 u_areaK[MAX_AREAS];     // x = shape (0 column, 1 pool), y = share kept per background band further back,
                                     // z = wobble of a pool's edge, w unused
uniform vec3 u_areaLv;      // share of u_areaCol at the core / middle / outer level
uniform vec4 u_rim;         // xy = whole-px step toward the rim light, z = width px (1 … 4), w = 1: the foreground takes it too (2: against the play plane as well)
uniform vec4 u_rimCol;      // rgb = rim colour × gain (linear), a = 1 when env.rim is on
uniform vec4 u_rimK;        // x = share of the neighbour's own emissive light, y = share of the area glow there, z = 0 (albedo × rim) or 1 + rim.solid (the line), w = luminance the rim stops under (0 = none)
uniform vec4 u_rimP;        // the rim as a LIT PLANE (rim.plane): xy = px wide on an edge facing the light along x / y, signed toward the
                            // light (0 = that axis takes none), z = least member thickness px (0 = off: the edge / line rim), w unused
uniform ivec4 u_rimExt;     // the play layers' extent in buffer px, inclusive (x0, y0, x1, y1): a neighbour outside it is never an open edge
uniform vec4 u_fogL[3];     // rgb = flat fog colour of bg1 / bg2 / bg3 (dimmed by the scene's darkness), a = 1 when set
uniform vec4 u_fogLK[3];    // x = 0 the one curve, 1 own density (y), 2 own fog share (y)
uniform sampler2D u_darkMap; // R8 darkness map of the scene: one texel per tile, world space; 1 = env.dark in full
uniform vec4 u_darkRect;    // xy = world px of the map's top-left corner, zw = 1 / the map's size in px
uniform vec4 u_dark;        // x = env.dark (what a map value of 1 stands for), y = darkAmbient, z = the sky scale the GI pass
                            // traced with (one per scene), w = 1 while a map is set (0: the uniforms are already dimmed)
uniform vec3 u_giSky;       // env.gi.sky × that sky scale: the most skylight a GI texel can hold
uniform vec4 u_ptDith;      // x = width of the world-anchored dither on a point light's smooth falloff (share of the value; 0 = off),
                            // y = flat levels of the spark's falloff (0 = smooth), z = dither between those levels
                            // (share of a level), w unused
uniform vec4 u_ptW;         // x = wobble of a point light's falloff (share of the value), y = wobble of the spark's,
                            // z = normal strength of pools (< 0: the point lights'), w = 1 / cell size of the wobble noise (px)
uniform vec4 u_poolQ;       // pools of plain lights: x = flat levels (0 = smooth), y = dither between levels, z = wobble, w unused
uniform vec4 u_skyA;        // rgb = sky top (linear), a = flat levels of the well (0 = off: the sky pass's gradient as written)
uniform vec4 u_skyB;        // rgb = sky bottom, a = dither between two levels (share of a level)
uniform vec4 u_skyG;        // rgb = glow colour, a = 1: u_skyRamp holds the colour of each level
uniform vec4 u_skyP;        // xy = glow centre (home view px), zw = 1 / radius x, y (px)
uniform vec4 u_skyQ;        // xy = parallax the glow centre scrolls with per axis, z = view height px, w unused
uniform vec3 u_skyRamp[4];  // linear colour of level 1 … 4 (u_skyG.a = 1)
uniform vec4 u_toe2;        // x = how far the toe follows the albedo (0 = off), y = 1 / reference albedo luma, z = fog cut per unit
                            // of a background pixel's emissive (0 = off), w = lower limit of the albedo term (−1 … 0)
uniform vec4 u_ambL[3];     // rgb = ambient of bg1 / bg2 / bg3 pixels (already dimmed by the scene's darkness), a = 1 when set
uniform sampler2D u_mat;    // gMat: r = material id, g = ao
uniform sampler2D u_matTab; // MAT_MAX × 2: row 0 = receive × 112 / 255, gloss, transl, reflect; row 1 = unlit
uniform vec4 u_matK;        // x = 1 while materials or ao are in use, y = occlusion.fill, z = occlusion.key, w = luminance the gloss stops under (0 = none)
uniform vec4 u_unlit;       // undo of the grade for an unlit px: x = 1 / contrast, yzw = 1 / (exposure × tint)
uniform int u_mode;
out vec4 o;
float g_gloss = 0.0;        // gloss of this px's material (the lamps add their highlight to g_spec)
vec3 g_spec = vec3(0.0);
// two flat levels of a highlight: the cosine between the px's normal and the half vector of view and light
float glossLevel(vec2 n, vec3 toL) {
  float sp = dot(vec3(n, sqrt(max(1.0 - dot(n, n), 0.0))), normalize(normalize(toL) + vec3(0.0, 0.0, 1.0)));
  return sp >= 0.985 ? 1.0 : sp >= 0.94 ? 0.5 : 0.0;
}
float g_poolK = 1.0;        // pools (lights with u_ptCol.a == 0) × the darkness of the receiving pixel (darkness map)
float g_dith = 0.5;         // world-anchored Bayer threshold of this pixel (falloff dither)
float g_wob = 0.0;          // world-anchored low-frequency noise of this pixel, −0.5 … 0.5 (irregular falloff contours)
uniform float u_giRange;    // 0 = u_giTex holds linear fluence; > 0 = RGBA8 sqrt-encoded (rgb·rgb·range)

vec3 giFetch(vec2 uv) {
  vec3 g = textureLod(u_giTex, uv, 0.0).rgb;
  return u_giRange > 0.0 ? g * g * u_giRange : g;
}

vec3 bandLight(vec3 L, float n, float thr) {
  float l = max(max(L.r, L.g), L.b);
  if (l <= 1e-5) return L;
  float s = sqrt(l);                                        // band on a perceptual axis
  float q = max(floor(s * n + 0.5 + (thr - 0.5) * 0.6), 0.0) / n;
  return L * (q * q / l);
}

float vnoise1(float x) {
  float i = floor(x), u = x - i; u = u * u * (3.0 - 2.0 * u);
  return mix(hash21(ivec2(int(i), 77)), hash21(ivec2(int(i) + 1, 77)), u);
}
// Shaft light at this pixel; amt = raw amount (0 … ~1) for the far-sun term.
// Frozen (u_frz.z): the band of a scroll layer read at the layer position llp (px), beams measured there too;
// else the per-frame pass at the screen position.
vec3 shaftLight(vec2 uv, vec2 llp, vec4 band, out float amt) {
  vec4 sh;
  if (u_frz.z > 0.5) {
    if (band.w < 0.5) { amt = 0.0; return vec3(0.0); }
    vec2 t = clamp((llp + 1.5) * 0.5, vec2(0.5), band.yz - 0.5);
    sh = textureLod(u_shaftsTex, (t + vec2(0.0, band.x)) * u_frz.xy, 0.0);
  } else sh = textureLod(u_shaftsTex, uv, 0.0);
  amt = sh.a;
  if (u_shaftQ.x < 0.5 || sh.a <= 1e-5) return sh.rgb * u_shaft.z;
  float q = min(floor(sh.a / u_shaftQ.y * u_shaftQ.x + 0.5), u_shaftQ.x + 1.0) * (u_shaftQ.y / u_shaftQ.x);
  float fb;
  if (u_beamA.x > 0.0) {
    // the pass's beam pattern (shafts.js stage 2) re-evaluated per full-res pixel and made binary
    vec2 p = u_frz.z > 0.5 ? llp + 1.5 : gl_FragCoord.xy;
    float a;
    if (u_beamC.x > 0.5) { vec2 rel = p - u_beamB.xy; a = atan(rel.x, rel.y) * u_beamC.y; }
    else a = dot(p - u_beamB.zw, vec2(-u_beamB.y, u_beamB.x));
    a *= u_beamA.x;
    float b = 0.46 * vnoise1(a + u_beamA.y) + 0.24 * vnoise1(a * 2.37 + u_beamA.z) + 0.30 * vnoise1(a * 0.41 + u_beamA.w);
    fb = 1.0 + u_shaftCol.a * (b >= 0.5 ? 1.0 : -1.0);
    if (u_beamC.z > 0.0) fb *= 1.0 + u_beamC.z * sin(u_beamC.w + 12.566 * vnoise1(a * 0.37 + 5.3));
  } else {
    float base = luma(u_shaftCol.rgb) * sh.a;
    float beam = base > 1e-6 ? luma(sh.rgb) / base : 1.0;   // 1 ± contrast (+ motes) as rendered at half res
    fb = 1.0 + u_shaftCol.a * (beam >= 1.0 ? 1.0 : -1.0);
  }
  return u_shaftCol.rgb * (q * fb * u_shaft.z);
}

// Transmittance of the play-plane solids between this pixel and a light (see the header).
float pointVis(vec2 p, vec2 lp, float dist, bool solid) {
  float n = clamp(ceil(dist / u_ptN.y), 1.0, float(PT_TAPS));
  vec2 dv = (lp - p) / n;
  float s = dist / n, own = 0.0, other = 0.0;
  bool inOwn = solid;
  ivec2 hi = textureSize(u_scene, 0) - 1;
  for (int i = 0; i < PT_TAPS; i++) {
    if (float(i) >= n - 0.5) break;
    float c = texelFetch(u_scene, clamp(ivec2(p + dv * (float(i) + 0.75)), ivec2(0), hi), 0).a;
    if (inOwn) { if (c >= 0.5) own += s; else inOwn = false; }
    else if (c >= 0.5) { other += s; if (other > u_ptOpt.w + 4.0 * u_ptOpt.z) return exp(-own / u_ptOpt.y) * u_ptOpt.x; }
  }
  return exp(-own / u_ptOpt.y) * max(exp(-max(other - u_ptOpt.w, 0.0) / u_ptOpt.z), u_ptOpt.x);
}

// Falloff: u = e^(−d/falloff)·vis·N → value (see the header).
float pointValue(float u) {
  if (u_ptQ.x < -0.5) return u >= u_ptT.x ? u_ptV.x : u >= u_ptT.y ? u_ptV.y : u >= u_ptT.z ? u_ptV.z : 0.0;
  float end = u_ptT.z * u_ptQ.y;
  float v = u >= u_ptT.x ? u_ptV.x
          : u >= u_ptT.y ? mix(u_ptV.y, u_ptV.x, (u - u_ptT.y) / (u_ptT.x - u_ptT.y))
          : u >= u_ptT.z ? mix(u_ptV.z, u_ptV.y, (u - u_ptT.z) / (u_ptT.y - u_ptT.z))
          : u_ptV.z * clamp((u - end) / max(u_ptT.z - end, 1.0e-4), 0.0, 1.0);
  if (u_ptQ.x > 0.5) v = floor(v / u_ptV.x * u_ptQ.x + 0.5) * (u_ptV.x / u_ptQ.x);
  return v;
}

// Surface light of all analytic lights (rgb). carrier: the pixel belongs to the HERO band (a spark barely lights the one
// who carries it).
vec3 pointLight(vec2 p, vec2 n, bool solid, bool carrier) {
  vec3 sum = vec3(0.0);
  float uMin = u_ptQ.x < -0.5 ? u_ptT.z : u_ptT.z * u_ptQ.y;
  for (int i = 0; i < MAX_POINTS; i++) {
    if (i >= u_ptCount) break;
    vec4 lp = u_ptPos[i], ex = u_ptExt[i];
    vec2 d = lp.xy - p;
    float dist = length(d);
    float de = length(vec2(d.x, d.y / ex.x));              // distance in the pool's own shape (aspect = height / width)
    if (de >= lp.w) continue;
    vec4 col = u_ptCol[i];
    float u;
    if (ex.y > 0.5) {
      // soft: NO CORE — the light of a lamp that stands a little IN FRONT of the surface (height h): flat on top,
      // peaks at the SECOND step, a long gentle tail, u' = T.y · (1 + (s / h)²)^−1.5 with s = d / D, D = −ln(T.z) ·
      // falloff (where the plain falloff reaches the third step) and h chosen so u' = T.z at s = 1. The light's own
      // position is no brighter than the plateau round it: a light can stand ON a wall or land on a floor
      float s = de / (-log(u_ptT.z) * lp.z);
      float h2 = 1.0 / (pow(u_ptT.z / u_ptT.y, -2.0 / 3.0) - 1.0);
      u = u_ptT.y * pow(1.0 + s * s / h2, -1.5);
    } else u = exp(-de / lp.z);
    if (u < uMin) continue;
    // form: point lights and sparks with lights.normal; pools with their own strength (rims that face the light are lit)
    float nk = col.a == 0.0 && u_ptW.z >= 0.0 ? u_ptW.z : u_ptN.x;
    float nr = max(0.5, min(nk, 0.75));
    float nn = dot(n, n) > 0.001 && dist > 1.0 ? clamp(1.0 + nk * dot(n, d / dist), 1.0 - nr, 1.0 + nr) : 1.0;
    u *= nn;
    if (u < uMin) continue;
    float vis = pointVis(p, lp.xy, dist, solid);
    if (u_misc.y > 0.0 && col.a > 0.0) {
      // penumbra: two more rays to the light's edges (± penumbra × distance, across the ray): the shadow of a solid
      // gets a half-tone band that widens with its distance from the receiver instead of a stepped hard wedge
      vec2 pr = vec2(-d.y, d.x) * u_misc.y;
      vis = (vis + pointVis(p, lp.xy + pr, length(d + pr), solid) + pointVis(p, lp.xy - pr, length(d - pr), solid)) * (1.0 / 3.0);
    }
    u *= vis;
    // gloss: the lamp's own colour where the surface mirrors it toward the viewer (never a spark on its carrier)
    if (g_gloss > 0.0 && !(col.a < 0.0 && carrier)) g_spec += col.rgb * (vis * glossLevel(n, vec3(d, max(abs(lp.z), 1.0))) * (col.a == 0.0 ? g_poolK : 1.0));
    float v = pointValue(u);
    if (col.a < 0.0 && carrier) v *= u_ptQ.z;
    if (col.a > 0.0) {
      // a point light: the smooth falloff is dithered in WORLD space — where the palette would draw a closed contour
      // arc on a bare surface it draws an ordered-dither seam that stays on the surface — and bent by the wobble
      v *= 1.0 + (g_dith - 0.5) * u_ptDith.x + g_wob * u_ptW.x;
    } else {
      // a spark MOVES: flat levels, so the moving pool changes pixels at two or three ring edges instead of along every
      // palette contour; the edges are bent by the world-fixed wobble and carry a narrow ordered seam. Pools of plain
      // lights STAND: their own levels / dither / wobble (lights.pool.*; levels 0 = smooth, the palette resolves the
      // falloff per material).
      bool pl = col.a == 0.0;
      float lvN = pl ? u_poolQ.x : u_ptDith.y;
      v *= 1.0 + g_wob * (pl ? u_poolQ.z : u_ptW.y);
      if (lvN > 0.5) v = floor(v / u_ptV.x * lvN + 0.5 + (g_dith - 0.5) * (pl ? u_poolQ.y : u_ptDith.z)) * (u_ptV.x / lvN);
      if (pl) v *= g_poolK;
    }
    // optional extra tint next to the light (lights.tintNear), plain light colour further out
    sum += col.rgb * mix(vec3(1.0), u_ptNear, smoothstep(0.5 * (u_ptT.y + u_ptT.x), u_ptT.x, u)) * v;
  }
  return sum;
}

// Area glow at the layer position lp of a pixel of scroll class cls (see the header): three flat levels per area, the
// brightest area per channel. mat = what the landed share (onMaterial) is multiplied by (the layer's albedo × 4; 1 on
// sky px), band = background bands behind the back wall (0 wall, 1 … 3 bg1 … bg3, 4 sky).
vec3 areaGlow(vec2 lp, int cls, vec3 mat, float band) {
  vec3 g = vec3(0.0);
  vec2 par = u_clsPar[cls];
  for (int i = 0; i < MAX_AREAS; i++) {
    if (i >= u_areaCount) break;
    vec4 pt = u_area[i], k = u_areaK[i];
    // the point's place on this layer: where it lines up with the play plane at the point's home camera
    vec2 hc = clamp(pt.xy - VIEW_HALF, vec2(0.0), u_camRange);
    vec2 d = lp + 0.5 - (pt.xy - hc * (vec2(1.0) - par));
    float lv;
    if (k.x > 0.5) {
      // a pool: three nested flat ellipses round the point (pt.zw = half width, half height); the edge is bent by a
      // noise of the pixel's own layer position, so the levels are patches of light and not clean discs
      float e = length(d / pt.zw);
      if (e >= 1.5) continue;
      // (the noise is offset by the point's own place, never by its index in the list: an area keeps its edge when
      // others are added, dropped or reordered, and two identical areas are one)
      // (k.w: the noise cell of a frame that is not 640 × 360-class, 1 / px; 0 = the 9 px cell)
      if (k.z > 0.0) e *= 1.0 + k.z * ((k.w > 0.0 ? vnoise(lp * k.w + pt.xy * vec2(0.37, 0.61)) : vnoise(lp * (1.0 / 9.0) + pt.xy * vec2(0.37, 0.61))) - 0.5);
      lv = e < 0.40 ? u_areaLv.x : e < 0.72 ? u_areaLv.y : e < 1.0 ? u_areaLv.z : 0.0;
    } else {
      float ax = abs(d.x) / pt.z, up = -d.y / pt.w;        // up: 0 at the base, 1 at the top of the glow
      if (up < -0.1 || up >= 1.0 || ax >= 1.0) continue;
      up = max(up, 0.0);
      // three nested tapering columns, each one flat
      lv = ax < 0.40 * pow(max(1.0 - up / 0.42, 0.0), 0.6) ? u_areaLv.x
         : ax < 0.72 * pow(max(1.0 - up / 0.72, 0.0), 0.6) ? u_areaLv.y
         : ax < pow(1.0 - up, 0.6) ? u_areaLv.z : 0.0;
    }
    vec4 col = u_areaCol[i];
    vec3 c = col.rgb * lv;
    if (k.y != 1.0 && band > 0.5) c *= pow(k.y, band);     // weaker on every band further back
    if (col.a > 0.0) c *= mix(vec3(1.0), mat, col.a);      // the share that lands on the layer's material
    g = max(g, c);
  }
  return g;
}

// Background bands behind the back wall, for the per-area falloff: 0 wall, 1 … 3 bg1 … bg3, 4 sky.
float areaBand(float z, float zb) {
  return zb > 254.5 ? 4.0 : z <= Z_BG_START ? 0.0 : z < Z_BG_SPLIT1 ? 1.0 : z < Z_BG_SPLIT2 ? 2.0 : 3.0;
}

// is buffer px q beyond the play layers' own extent (the world's end)? What shows there is not behind an edge.
bool rimBeyond(ivec2 q) { return q.x < u_rimExt.x || q.y < u_rimExt.y || q.x > u_rimExt.z || q.y > u_rimExt.w; }

// ---- the rim as a LIT PLANE (rim.plane; see the header)
#define RIM_T 24
// is buffer px q OPEN to a rim receiver: a background layer or the sky (fgAll: anything behind the foreground)?
bool rimOpen(ivec2 q, ivec2 hi, bool fgAll, out vec4 na) {
  na = texelFetch(u_aux, clamp(q, ivec2(0), hi), 0);
  if (rimBeyond(q)) return false;                           // past the end of the world: not an edge
  float nzb = floor(na.r * 255.0 + 0.5), nz = nzb / 255.0;
  return nzb > 0.5 && (fgAll ? nz >= PLAY_Z_MIN : nz > Z_BEHIND);
}
// One px axis: s = the whole-px step toward the light along it, w = px the rim is wide there, T = least thickness.
// true = px is within w px of an open px that way AND its mass is ≥ T px into the mass and ≥ T px along the edge, on
// the px's own row and on the row T px in.
bool rimAxis(ivec2 px, ivec2 s, int w, int T, ivec2 hi, bool fgAll, out ivec2 q, out vec4 na) {
  int k = 0;
  for (int i = 1; i <= 4; i++) {
    if (i > w) break;
    if (rimOpen(px + s * i, hi, fgAll, na)) { k = i; break; }
  }
  if (k == 0) return false;
  q = clamp(px + s * k, ivec2(0), hi);
  vec4 t;
  // The thickness is counted INSIDE the world: a px beyond the play layers' extent is neither open nor mass, so it
  // ends a run and adds nothing to it (a member that only touches the world's end is as thin as it shows)
  for (int j = 1; j <= RIM_T; j++) {                         // into the mass (away from the light)
    if (j > T - k) break;
    if (rimBeyond(px - s * j) || rimOpen(px - s * j, hi, fgAll, t)) return false;
  }
  // along the edge: the member's width on the px's own row AND on the row T px into the mass. A thin member standing
  // under a thin one (a strand or a post under a bar, a comb of strands) is deep on its own column and long on the
  // bar's row, yet narrow on the far row: neither is a mass
  ivec2 p = abs(s.yx);
  for (int r = 0; r < 2; r++) {
    ivec2 o = r == 0 ? px : px - s * max(T - k, 0);
    int run = 1;
    for (int j = 1; j < RIM_T; j++) { if (run >= T || rimBeyond(o + p * j) || rimOpen(o + p * j, hi, fgAll, t)) break; run++; }
    for (int j = 1; j < RIM_T; j++) { if (run >= T || rimBeyond(o - p * j) || rimOpen(o - p * j, hi, fgAll, t)) break; run++; }
    if (run < T) return false;
  }
  return true;
}
vec3 rimPlane(ivec2 px, float z) {
  if (u_rimCol.a < 0.5 || z > Z_BEHIND || (u_rim.w < 0.5 && z < PLAY_Z_MIN)) return vec3(0.0);
  ivec2 hi = textureSize(u_aux, 0) - 1, q;
  bool fgAll = u_rim.w > 1.5 && z < PLAY_Z_MIN;
  int T = int(u_rimP.z + 0.5), wx = int(abs(u_rimP.x) + 0.5), wy = int(abs(u_rimP.y) + 0.5);
  vec4 na;
  bool hit = wy > 0 && rimAxis(px, ivec2(0, u_rimP.y > 0.0 ? 1 : -1), wy, T, hi, fgAll, q, na);
  if (!hit) hit = wx > 0 && rimAxis(px, ivec2(u_rimP.x > 0.0 ? 1 : -1, 0), wx, T, hi, fgAll, q, na);
  if (!hit) return vec3(0.0);
  float nzb = floor(na.r * 255.0 + 0.5), nz = nzb / 255.0;
  vec3 r = u_rimCol.rgb;
  if (nz <= Z_BEHIND) return r;
  if (u_rimK.x > 0.0 && na.g > 0.0) r += srgbToLinear(texelFetch(u_albedo, q, 0).rgb) * (na.g * 4.0 * u_light.y * u_rimK.x);
  if (u_rimK.y > 0.0 && u_areaCount > 0) {
    int nc = scrollClass(nzb);
    r += areaGlow(vec2(q + u_clsScroll[nc]), nc, vec3(1.0), areaBand(nz, nzb)) * u_rimK.y;
  }
  return r;
}


// Rim light of a play-plane or foreground px (env.rim; see the header): its colour when a neighbour toward the light
// is behind the play plane, plus what bleeds through from that neighbour. × the receiver's albedo by the caller.
vec3 rimLight(ivec2 px, float z) {
  if (u_rimP.z > 0.5) return rimPlane(px, z);              // rim.plane: the lit plane instead of the edge
  if (u_rimCol.a < 0.5 || z > Z_BEHIND || (u_rim.w < 0.5 && z < PLAY_Z_MIN)) return vec3(0.0);
  ivec2 st = ivec2(u_rim.xy), hi = textureSize(u_aux, 0) - 1;
  if (rimBeyond(px)) return vec3(0.0);                     // a px that is itself past the world's end has no edge
  // the world ends at the play layers' extent: a neighbour past it is read at the nearest px inside, so the face the
  // world's end cuts meets only its own mass (no rim) and an edge that runs up to the end keeps its rim to the last px
  ivec2 lo = max(ivec2(0), u_rimExt.xy), up = min(hi, u_rimExt.zw);
  // rim.fg 'all': a foreground px stands against whatever is behind the foreground (the play plane too)
  bool fgAll = u_rim.w > 1.5 && z < PLAY_Z_MIN;
  for (int k = 1; k <= 4; k++) {
    if (float(k) > u_rim.z + 0.5) break;
    ivec2 q = clamp(px + st * k, lo, up);
    vec4 na = texelFetch(u_aux, q, 0);
    float nzb = floor(na.r * 255.0 + 0.5), nz = nzb / 255.0;
    if (nzb < 0.5 || (fgAll ? nz < PLAY_Z_MIN : nz <= Z_BEHIND)) continue;   // still the play plane / foreground: look one px further
    vec3 r = u_rimCol.rgb;
    if (nz <= Z_BEHIND) return r;                          // (fg 'all') a play-plane neighbour: the rim colour, no bleed
    if (u_rimK.x > 0.0 && na.g > 0.0) r += srgbToLinear(texelFetch(u_albedo, q, 0).rgb) * (na.g * 4.0 * u_light.y * u_rimK.x);
    if (u_rimK.y > 0.0 && u_areaCount > 0) {
      int nc = scrollClass(nzb);
      r += areaGlow(vec2(q + u_clsScroll[nc]), nc, vec3(1.0), areaBand(nz, nzb)) * u_rimK.y;
    }
    return r;
  }
  return vec3(0.0);
}

// The rim on its receiver: c + rim × albedo, of which the share rim.solid is the light's own colour whatever the
// albedo; then held under the bloom threshold (u_rimK.w > 0), unless the px was over it before the rim.
vec3 rimAdd(vec3 c, vec3 albedo, vec3 r) {
  vec3 v = c + r * mix(albedo, vec3(1.0), max(u_rimK.z - 1.0, 0.0));
  if (u_rimK.w > 0.0) {
    float cap = max(u_rimK.w, luma(c)), m = luma(v);
    if (m > cap) v *= cap / m;
  }
  return v;
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy * u_invBuf;
  vec4 alb = texelFetch(u_albedo, px, 0);
  vec4 aux = texelFetch(u_aux, px, 0);
  float zb = floor(aux.r * 255.0 + 0.5);
  vec3 albedo = srgbToLinear(alb.rgb);
  // the pixel's own layer, its home view and the far-layer position its frozen light comes from
  int cls = scrollClass(zb);
  vec2 lp = vec2(px + u_clsScroll[cls]), homeCam;
  vec2 hv = homeView(lp, u_clsPar[cls], u_camRange, homeCam);
  // frozen light: read in the pixel's own layer (rigid on every layer), or — overlay mode — in one layer's
  // space for every pixel
  int lc = u_frzCls >= 0 ? u_frzCls : cls;
  float shAmt;
  vec3 shafts = shaftLight(uv, vec2(px + u_clsScroll[lc]), u_frzBand[lc], shAmt);
  bool rigid = u_giFar.a > 0.5;

  if (zb > 254.5) {                                         // sky: unlit backdrop + air light
    vec3 air = shafts * u_misc.x;                           // env.shafts.sky: the haze over a painted sky (1 = all of it)
    if (u_areaCount > 0) air += areaGlow(lp, cls, vec3(1.0), 4.0);
    vec3 skyC = albedo;
    if (u_skyA.a > 0.5) {
      // the well in flat levels: the sky pass's own expression at the pixel's home view, elliptical, resolved to
      // u_skyA.a levels whose edges are an ordered dither in the sky's own layer
      vec2 v = hv + 0.5;
      vec2 gc = u_skyP.xy - floor(homeCam * u_skyQ.xy);
      vec3 base = mix(u_skyA.rgb, u_skyB.rgb, clamp(v.y / u_skyQ.z, 0.0, 1.0));
      // only the sky pass's OWN px: what it wrote here is this gradient + its round glow (gbuffer.glsl.js SKY_FS). A px
      // that holds anything else was painted on the sky layer or drawn there by a kit, and keeps its albedo
      float g0 = clamp(1.0 - length(v - gc) * u_skyP.z, 0.0, 1.0);
      vec3 own = linearToSrgb(clamp(base + u_skyG.rgb * (g0 * g0 * (3.0 - 2.0 * g0)), 0.0, 1.0));
      vec3 dv = abs(own - alb.rgb);
      if (max(max(dv.r, dv.g), dv.b) < 2.5 / 255.0) {
        float g = clamp(1.0 - length((v - gc) * u_skyP.zw), 0.0, 1.0);
        g = g * g * (3.0 - 2.0 * g);
        float lv = clamp(floor(g * u_skyA.a + 0.5 + (bayer4(ivec2(lp)) - 0.5) * u_skyB.a), 0.0, u_skyA.a);
        skyC = lv < 0.5 ? base : u_skyG.a > 0.5 ? u_skyRamp[int(min(lv, 4.0)) - 1] : base + u_skyG.rgb * (lv / u_skyA.a);
      }
    }
    vec3 c = skyC * u_light.w + air;
    o = vec4(u_mode == 1 ? vec3(0.0) : u_mode == 2 ? vec3(1.0) : u_mode == 3 ? air : c, 0.0);
    return;
  }
  if (zb < 0.5) { o = vec4(0.0, 0.0, 0.0, 0.0); return; }

  float z = zb / 255.0;
  // the px's material row and baked occlusion (id 0, ao 0 = plain shading)
  vec4 mrow = vec4(1.0, 0.0, 0.0, 0.0);
  float mao = 0.0;
  bool munlit = false;
  if (u_matK.x > 0.5) {
    vec2 mb = texelFetch(u_mat, px, 0).rg;
    int mid = int(mb.r * 255.0 + 0.5);
    mao = mb.g;
    if (mid > 0) {
      mrow = texelFetch(u_matTab, ivec2(mid, 0), 0);
      mrow.x *= ${MAT_RECEIVE_SCALE.toFixed(7)};
      munlit = texelFetch(u_matTab, ivec2(mid, 1), 0).r > 0.5;
    }
  }
  // (an unlit material wins over the framing band: its own tone, not the band's)
  if (u_frame.a > 0.0 && z < u_frame.a) if (!munlit) {      // framing band: one fixed tone (env.frame, nearer than its z)
    vec3 fc = u_frame.rgb, fr = vec3(0.0);
    if (u_rimCol.a > 0.5) { fr = rimLight(px, z); fc = rimAdd(fc, albedo, fr); }   // env.rim: the edge of the flat band that faces the light
    // a rim-LINE px is never dithered, on the flat frame as on the play plane (alpha 1 = the grade leaves it alone)
    o = vec4(u_mode != 0 ? vec3(0.0) : fc, u_rimK.z > 0.5 && max(max(fr.r, fr.g), fr.b) > 0.0 ? 1.0 : 0.0);
    return;
  }
  vec2 n = (aux.ba * 255.0 - 128.0) / 127.0;
  float nl = dot(n, n);
  vec2 world = u_camera + gl_FragCoord.xy - 1.5;            // integer world px
  bool behind = z > Z_BEHIND;                               // background layers
  // darkness of the PLACE: play plane and foreground only, read at the pixel's world position
  float dk = 0.0;
  if (u_dark.w > 0.5 && !behind) {
    dk = u_dark.x * textureLod(u_darkMap, (world + 0.5 - u_darkRect.xy) * u_darkRect.zw, 0.0).r;
    g_poolK = smoothstep(0.05, 0.30, dk);
  }
  g_dith = bayer4(ivec2(world));

  // ---- light
  float fgW = mix(u_light.x, 1.0, smoothstep(Z_FRAME, Z_FULL_FG, z));
  vec3 L = mix(behind ? u_ambNearF : u_ambNear, behind ? u_ambFarF : u_ambFar, clamp((z - Z_FRONT) / (Z_FAR - Z_FRONT), 0.0, 1.0));
  int li = z < Z_BG_SPLIT1 ? 0 : z < Z_BG_SPLIT2 ? 1 : 2;   // background band of a px beyond Z_BG_START (bg1 … bg3)
  if (behind) {                                             // a far layer's own ambient (env.ambient.bg1 … bg3)
    if (z > Z_BG_START && u_ambL[li].a > 0.5) L = u_ambL[li].rgb;
  }
  L *= 1.0 - u_dark.y * dk;                                 // the fill keeps a floor in the dark (darkAmbient)
  // ambient.form: the fill comes from the sky, so a facet that faces up gets more of it and one that faces down less —
  // the form a mass keeps where no key reaches it (in shade, behind the play plane where the GI is one constant)
  if (u_far2.z > 0.0 && nl > 0.001) L *= max(1.0 - u_far2.z * n.y, 0.0);
  // baked contact / crevice occlusion dims the fill, and the key less (env.occlusion)
  float aoKey = 1.0;
  if (mao > 0.0) { L *= 1.0 - mao * u_matK.y; aoKey = 1.0 - mao * u_matK.z; }
  vec3 Lfill = L;

  float sunVis = textureLod(u_sunTex, uv, 0.0).r;
  if (behind && u_far.x > 0.0) sunVis *= mix(1.0, smoothstep(u_shaftQ.z, u_shaftQ.w, shAmt), u_far.x);
  // key shade baked into a background layer (paint/surface.js castKeyShade / paintKeyShade write the occ byte there):
  // a function of the layer's own px, so rigid
  if (behind && u_far2.x > 0.5) sunVis *= mix(1.0, u_far2.y, alb.a);
  // how deep this px sits in that baked shade, for what is added after the key (haze, shafts, pools); an emitter's
  // occ byte is its GI level, never shade
  float shade = behind && u_far2.x > 0.5 && aux.g <= 0.0 ? alb.a : 0.0;
  // sun.face < 1: a camera-facing px gets that share of the key, a facet tilted toward the light more, one rolling away
  // less (its face share × nz) — high suns light tops and ledges, faces stay in half light (face 1 = 1 + wrap·N·L)
  float face = u_sun.w < 0.999 ? mix(1.0, sqrt(max(1.0 - nl, 0.0)), 1.0 - u_sun.w) * u_sun.w : 1.0;
  float sunN = clamp(face + u_sun.z * dot(n, u_sun.xy), 0.0, 2.0);
  vec3 sunK = (behind ? u_sunColorF : u_sunColor) * (sunVis * fgW * (1.0 - dk) * aoKey);
  L += sunK * sunN;
  vec3 sunMod = sunK * (sunN - u_sun.w);                   // the key's MODELLING: lit facets +, shaded facets − (fog.form)

  bool giConst = rigid && behind;                           // constant skylight behind the play plane
  vec3 gi = giConst ? u_giFar.rgb / max(u_gi.x, 1.0e-4) : giFetch(uv);
  // darkness map: the GI was traced with ONE sky scale for the scene; give this pixel the skylight of its own place
  if (u_dark.w > 0.5 && !giConst) gi += min(gi, u_giSky) * ((1.0 - dk) / max(u_dark.z, 1.0e-3) - 1.0);
  float giD = z <= Z_WALL ? 1.0 : exp(-(z - Z_WALL) * u_gi.y * 3.0);
  float giN = 1.0;
  if (!giConst && nl > 0.001 && u_gi.z > 0.0) {
    vec2 dir; float conf;
    if (u_gi.w != 0.0) {
      dir = textureLod(u_giDir, uv, 0.0).rg * u_gi.w;       // toward the dominant light
      float dl = length(dir);
      conf = clamp(dl * 4.0, 0.0, 1.0);
      dir = dl > 1e-5 ? dir / dl : vec2(0.0);
    } else {
      vec2 e = 2.0 * u_invBuf;
      float gx = luma(giFetch(uv + vec2(e.x, 0.0))) - luma(giFetch(uv - vec2(e.x, 0.0)));
      float gy = luma(giFetch(uv + vec2(0.0, e.y))) - luma(giFetch(uv - vec2(0.0, e.y)));
      dir = vec2(gx, gy);
      float gl = length(dir);
      conf = clamp(gl / (luma(gi) * 0.2 + 1e-4), 0.0, 1.0);   // relative change over 4 px
      dir = gl > 1e-7 ? dir / gl : vec2(0.0);
    }
    giN = clamp(1.0 + u_gi.z * conf * dot(n, dir), 0.0, 2.0);
  }
  L += gi * (u_gi.x * giD * giN * fgW);

  if (u_light.z > 0.5) L = bandLight(L, u_light.z, bayer4(ivec2(lp)));
  // actors keep a least light: the tones of a character survive in a dark scene
  bool actor = zb >= ZB_ACTOR_MIN && zb <= ZB_ACTOR_MAX;
  if (u_actor.a > 0.5 && actor) L = max(L, u_actor.rgb);

  // ---- analytic point lights: surface term on the play plane and the foreground (never behind it: it would slide)
  vec3 ptL = vec3(0.0);
  if (u_ptCount > 0 && !behind) {
    if (u_ptW.x > 0.0 || u_ptW.y > 0.0) {
      vec2 wq = world * u_ptW.w;
      g_wob = 0.62 * vnoise(wq) + 0.38 * vnoise(wq * 2.3 + 31.7) - 0.5;
    }
    bool solid = z >= PLAY_Z_MIN - 0.004 && alb.a >= 0.5;
    g_gloss = mrow.y;
    ptL = pointLight(gl_FragCoord.xy, n, solid, actor && zb < ZB_HERO_MAX) * (fgW * aoKey);
    g_spec *= fgW * aoKey;
  }
  // receive: the share of the key, the bounce and the lamps a material takes on top of its fill
  if (mrow.x != 1.0) { L = Lfill + (L - Lfill) * mrow.x; ptL *= mrow.x; }

  // Non-emissive light stays under litClamp; with env.warmCap, warm light (r/g in the ratio range) stops at the warm
  // clamp through a shoulder (identity below the knee), so what it lights keeps its material and form
  vec3 lit = albedo * (L + ptL);
  float m = max(max(lit.r, lit.g), lit.b);
  float warm = u_warm.z < u_warm.w ? smoothstep(u_warm.z, u_warm.w, lit.r / max(lit.g, 1e-4)) : 0.0;
  float cap = mix(u_far.y, min(u_far.y, u_warm.x), warm);
  float knee = cap * mix(1.0, u_warm.y, warm);
  if (m > knee) lit *= (cap - knee > 1.0e-4 ? knee + (cap - knee) * (1.0 - exp(-(m - knee) / (cap - knee))) : cap) / m;
  // toe: nothing lit sinks under env.toe (see the header)
  if (u_toe.a > 0.5) {
    float tl = max(max(u_toe.r, u_toe.g), u_toe.b), ml = max(max(lit.r, lit.g), lit.b);
    // u_toe.a = 1: soft maximum (the darks all land ON the toe). u_toe.a = 1 + K (K ≥ 1.5): the lift fades as
    // e^(−l / (K·toe)) — slope 1 − 1/K at black, so tones darker than the toe keep most of their separation.
    // toeAlbedo: the lift is scaled by the albedo, its shape is not
    float tk = u_toe2.x > 0.0 ? 1.0 + u_toe2.x * clamp(luma(albedo) * u_toe2.y - 1.0, u_toe2.w, 1.0) : 1.0;
    lit += u_toe.rgb * (tk * (u_toe.a > 1.5 ? exp(-ml / ((u_toe.a - 1.0) * max(tl, 1.0e-5))) : (sqrt(ml * ml + tl * tl) - ml) / max(tl, 1.0e-5)));
  }
  lit += albedo * (aux.g * 4.0 * u_light.y);
  // transl: light through the px (the key its front does not get; the area glow of its own layer position)
  if (mrow.z > 0.0) {
    vec3 thr = sunK * clamp(1.0 - sunN, 0.0, 1.0);
    if (u_areaCount > 0) thr += areaGlow(lp, cls, vec3(1.0), areaBand(z, zb));
    lit += albedo * thr * mrow.z;
  }
  // gloss: the light's own colour in flat levels, under the bloom threshold
  if (mrow.y > 0.0) {
    vec3 sp = g_spec + sunK * glossLevel(n, vec3(u_sun.xy, 1.0));
    if (max(max(sp.r, sp.g), sp.b) > 0.0) {
      vec3 v = lit + sp * mrow.y;
      if (u_matK.w > 0.0) { float cp = max(u_matK.w, luma(lit)), mv = luma(v); if (mv > cp) v *= cp / mv; }
      lit = v;
    }
  }
  // env.rim: light from behind on the silhouette edge that faces it (play plane and foreground only)
  vec3 rimL = vec3(0.0);
  if (u_rimCol.a > 0.5 && !behind && !munlit) { rimL = rimLight(px, z); lit = rimAdd(lit, albedo, rimL); }
  // unlit: the albedo is the final tone (the grade undone); nothing above reaches it
  if (munlit) lit = srgbToLinear(clamp((alb.rgb - 0.5) * u_unlit.x + 0.5, 0.0, 1.0)) * u_unlit.yzw;
  // the line is never dithered (a seam between two palette entries would dot it)
  bool rimLine = u_rimK.z > 0.5 && max(max(rimL.r, rimL.g), rimL.b) > 0.0;

  // ---- depth fog (never on the play plane)
  float d = clamp((z - u_fog.y) / max(1.0 - u_fog.y, 1e-3), 0.0, 1.0);
  float f = behind ? 1.0 - exp(-2.0 * u_fog.x * d * d) : 0.0;
  // a background band's own fog (env.fog.layers): its density on the same curve, or its share outright
  bool fogBand = behind && z > Z_BG_START;
  if (fogBand && u_fogLK[li].x > 0.5) f = u_fogLK[li].x > 1.5 ? u_fogLK[li].y : 1.0 - exp(-2.0 * u_fogLK[li].y * d * d);
  // height: at the pixel's home world y when rigid (the world row it sits behind when it crosses the centre)
  if (u_fog.z != 0.0) f *= exp(-u_fog.z * max((u_fog2.x - (rigid ? hv.y + homeCam.y : world.y)) * u_fog2.y, 0.0));
  if (u_fog.w > 0.0 && f > 0.0) {
    // the pixel's own layer space: mist bands move with the layer they fog, not with the play plane
    vec2 wp = rigid ? floor(lp * 0.5) : floor(((gl_FragCoord.xy - 1.5) + floor(u_camera * parallaxOf(z))) * 0.5);   // 2×2 layer blocks
    // rigid background: the mist does not drift (a drifting quantised field re-forms its bands)
    float t = rigid ? 0.0 : (u_far.z > 0.0 ? floor(u_time * u_far.z) / u_far.z : u_time) * u_fog2.w;
    float mn = 0.65 * vnoise(wp * (2.0 * u_fog2.z) + vec2(t, t * 0.31) * u_fog2.z)
             + 0.35 * vnoise(wp * (5.4 * u_fog2.z) - vec2(t * 1.7, t * 0.2) * u_fog2.z + 17.0);
    mn = floor(mn * 6.0 + 0.5) / 6.0;                       // quantised → flat pixel-art bands
    f = clamp(f * (1.0 + u_fog.w * (mn * 2.0 - 1.0) * 2.0), 0.0, 1.0);
  }
  if (u_toe2.z > 0.0 && behind) f *= 1.0 - clamp(aux.g * 4.0 * u_toe2.z, 0.0, 1.0);   // a far emitter's own glow reaches through the haze
  // fog.keepShade: a px in baked key shade takes less of the haze (the dark end of a far plane survives a day haze)
  if (u_misc.w > 0.0 && shade > 0.0) f *= 1.0 - u_misc.w * shade;
  vec3 fogCol = mix(u_fogNear, u_fogFar, d);
  if (fogBand && u_fogL[li].a > 0.5) fogCol = u_fogL[li].rgb;
  // fog.hue: the haze takes on the material's own hue (its luma unchanged), so a warm far mass in bright daylight stays
  // warm and lighter instead of going to the fog's grey
  if (u_far2.w > 0.0 && f > 0.0) fogCol *= mix(vec3(1.0), clamp(albedo / max(luma(albedo), 1.0e-3), vec3(0.0), vec3(2.5)), u_far2.w);
  vec3 c = mix(lit, fogCol, f);
  // fog.form: the fog veils the body but keeps this share of the key's modelling (lit ledges, shaded flanks) — a
  // function of the pixel's own normal and depth, so it stays rigid
  if (u_far.w > 0.0 && f > 0.0 && !munlit) c = max(c + albedo * sunMod * (f * u_far.w), vec3(0.0));

  // ---- shafts live between zNear..zFar: the play plane occludes them, far layers are washed
  vec3 air = shafts * smoothstep(u_shaft.x, u_shaft.y, z);
  if (u_areaCount > 0 && z >= Z_AIR) air += areaGlow(lp, cls, min(albedo * 4.0, vec3(2.0)), areaBand(z, zb));
  // sun.farShadowAir: shafts and sun pools do not undo a baked shade
  if (u_misc.z < 1.0 && shade > 0.0) air *= mix(1.0, u_misc.z, shade);
  c += air;

  if (u_mode == 1) c = fogCol * f;
  else if (u_mode == 2) c = L + ptL + rimL;
  else if (u_mode == 3) c = air;
  // a = 1 where a point light lights the surface: the grade pass does not dither there
  o = vec4(c, rimLine || max(max(ptL.r, ptL.g), ptL.b) > 0.02 ? 1.0 : 0.0);
  if (munlit) o.a = 2.0;                                    // a fixed tone: the grade adds no bloom and no dither
}
`;
