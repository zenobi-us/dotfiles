// @ts-check
// Sun pass — directional key-light visibility: depth-offset shadows × cookie.
// Light-pass contract (renderer.js LIGHT PASSES): factory(gl, caps, size) → { render(ctx) → WebGLTexture, setQuality?,
// dispose? }; `size` = { width, height } of the buffer (+ `depth`, the renderer's depth model).
//
//   const sun = createSunPass(gl, caps, { width: BUF_W, height: BUF_H });
//   const tex = sun.render(ctx);     // RGBA8 at BUF size, NEAREST
//       R = sun visibility 0..1  (shadow × cookie; sky pixels = 1)
//       G = shadow term only     (1 = unshadowed) = min(depth-offset shadow, play-plane cast shadow)
//       B = cookie term only        A = 1
//
// Depth-offset shadows: for a pixel at depth z we march N steps from the pixel TOWARD the light in
// screen space. A texel at distance t whose depth zo is nearer than z - bias occludes when
//     (z - zo) * shadowLength >= t - slack
// i.e. every surface drags a shadow behind it whose length grows with the depth gap, which is what
// makes the flat layers read as 3D (done per frame so actors cast too).
// The taps hit every pixel of the first 8 px (4 px on 'low') and spread out after that, so thin
// casters (cables, rungs) are never skipped next to the receiver. NO dither: the far end of each
// shadow is a ramp whose width grows with the shadow's length, and the result is resolved to two
// levels (full / half) — a flat half-tone band at least 2 px wide instead of Bayer stipple (stipple
// reads as noise at 1×). `softness` scales the ramp (0 = hard 1-bit shadows).
//
// Play-plane cast shadow: the depth-offset test only shades pixels DEEPER than the caster, so a ledge
// would shade nothing at its own depth and the light term would be flat. Receivers with
// z ≤ WALL + 0.04 are also tested against play-plane SOLIDS (gAlbedo.a ≥ 0.5 in the play depth
// range — the same occluders the GI uses):
//   * a pre-pass dilates the solid mask 8 px toward the light (r = any solid in the next 8 px,
//     g = solid here), so the long march below takes 8 px strides and still cannot step over a
//     thin ledge;
//   * a free receiver (prop, wall, actor) marches two rays fanned ±`cast.spread` around the light
//     direction for `cast.dist` px: both blocked = umbra (`cast.floor`), one = half tone, none = lit.
//     The fan makes the half-tone band grow with the distance to the occluder. Where the band would be under a px
//     wide (within 0.5 / spread px of the caster: 8 px at the default) the two rays are one and the edge is crisp,
//     so a short shadow is all umbra; a form caster thinner than the fan is found by a ray down the middle;
//   * a solid receiver (the face of a slab) first counts its own body above it: ≤ `cast.soak[0]` px
//     = lit top, ≤ `cast.soak[1]` px = half tone, deeper = umbra; then the march continues from the
//     slab's top so a ledge under another ledge is shaded too.
// WORLD-SPACE CASTERS. Marched over the frame's G-buffer the two shadow terms would be functions of the SCREEN: a
// ledge that scrolled off the top of the view would stop shading, and the play plane would re-tone as the camera
// moves. The play plane is one rigid layer, so its casters are a property of the SCENE:
//   * setCasterMap(data, w, h, x, y) takes the scene's play layer as an RG8 mask in world px (r = z byte,
//     g = occluder opacity; renderer.js freezeCast builds it from the baked layer and refreshes it after edits;
//     the opacity of its non-solid px is rewritten in place: the slot mark, or 0);
//     a second world-space texture holds the solid mask dilated 8 px toward the light (rebuilt when the mask or
//     the light direction changes);
//   * both marches read the STATIC casters from those textures at the tap's world position — the same answer at
//     every camera, and a caster above the view still shades;
//   * what the frame drew on top of the scene (actors, moving platforms, prop instances: the Batch) is read from
//     the G-buffer and only exists while it is on screen (a tap outside the buffer finds nothing); a screen pixel
//     that is the scene's own solid is not counted twice.
// Without a caster map everything is marched over the G-buffer (edge texels extended).
// updateCasterMap(data, w, x, y, rw, rh) re-uploads ONE rectangle of the mask and re-dilates it under a scissor grown
// by the dilation length — an edited tile costs a few hundred texels instead of the whole scene. Static solids that
// OBJECTS own (renderer.setCasterRects) are stamped into the same mask with the z byte objZByte, so they shade whether
// or not they are on screen; a receiver pixel inside such a rect is the face of that object (its own body is not its
// shadow).
//
// Cookie: world-anchored drifting noise (fbm + cell blobs) so light arrives in dappled patches.
// It is evaluated in the pixel's own layer space (screen + camera × parallax(z)), so it sticks to
// far layers as they parallax, and it is displaced along the light by depth exactly like the
// shadows, so the pattern on a back wall sits offset from the same patch on the surface in front.
// (A drifting cookie makes a still frame boil once palette-snapped: scenes usually set cookie.speed 0.)
//
// CLOUD SHADOW (env.sun.cookie.kind 'cloud'): the key under a slow sky. The dapple above is leaf light: flecks, a
// field that MORPHS as it drifts, a contrast under one palette step — a key that is animated in the numbers and
// still in the picture. The cloud kind is the other thing: a few large masses (cookie.scale px wide, scale / aspect
// tall) with TWO FLAT LEVELS (umbra, and a half-tone band cookie.softness wide round it), and the whole field
// TRANSLATES by whole px (wind × speed × time), so a shadow slides and nothing boils: per frame only the px along its
// two edges change. It is evaluated at the px's OWN LAYER position — the layer's integer scroll, exactly the one the
// G-buffer drew it with (ctx.cls) — so on the planes behind the play plane (cookie.far > 0) it is a picture fixed in
// each plane's own px that moves in TIME only: at one moment it is the same at every camera (rigid). A plane behind
// shows the field at its own scale and speed (× its parallax: smaller, slower shadows with depth) and squashed
// (cookie.farAspect): shadows lying on a sea, a plain, a far slope.
// MEASURED (a 320 × 176 scene, t = 1 s against t = 13 s): a dapple at contrast 0.22, scale 280, 5 px/s on the play
// plane only changes 5.4 % of the sun view and 1.4 % of the final picture — its dark share is small, its step is
// under a palette step on most materials, and the planes behind (most of a wide scene) take none of it. The cloud
// kind at contrast 0.45 with far 0.7 changes 28 % and 17 %.
// cloudShadowLevel() below is the same field on the CPU.
//
// FORM CASTERS (occ byte OCC_CAST, or env.sun.cast.self false for every solid). A classic solid (occ 255) is a SLAB:
// its face is lit for cast.soak px under its top and sits in its own umbra below that. Right for ground and ledges,
// wrong for a hull, an envelope, a tank, a boulder: a mass with its own normals that should stay modelled by the
// key and still throw a shadow. A solid painted with occ OCC_CAST (176) is such a mass:
//   * it never shades itself: no soak, and the march of a px on it (or of an actor standing in front of it) first
//     leaves the body before it looks for casters — only OTHER solids shade it;
//   * it shades other receivers like any solid, but no farther than cast.casterDist px (default 48): under a low sun
//     the shadow of a big mass would otherwise run the length of the scene. The length is measured from the RECEIVER
//     to the caster, on every receiver: a px of a form caster that has another one up-light of it (a bar over a
//     body, a cap's overhang, a second mass) is shaded only within casterDist px of that caster, never down the
//     whole body behind it. A mover's cap (cast.actorDist) is measured the same way.
//   * and no farther than ITS OWN BODY runs along the light × cast.casterThrow (default 1): the mask the march reads
//     is a silhouette with no height, so the px of body behind the face that looks at the receiver stand for the
//     caster's height. A bar 2 px thick throws 2 px × casterThrow, a low prop its own height × casterThrow, a tall
//     mass the whole casterDist: on a ground seen from above each thing's shadow is as long as the thing is tall, and
//     a rounded body throws a rounded one. AN UPRIGHT THROWS FROM ITS FOOT: where a ray comes in at the lowest px
//     of a body, the body straight above that foot counts as well, so a pole 2 px thick under a side key throws a
//     line as long as the pole is tall × casterThrow (up to casterDist) from its foot, not 2 px of it. Beside its
//     length such a pole still shades only its thickness × casterThrow: the ground there is behind it.
//     keyLight() writes casterThrow = cot(elevation) (a low key: long shadows, a
//     high one: short) and casterDist, the cap. casterThrow 0 = no such limit: every form caster sweeps casterDist px
//     whatever its size; an env that sets casterDist and no casterThrow gets exactly that (the length it names is the
//     length every form caster throws). cast.self false (every solid a form caster) keeps the plain sweep too.
//   * A COVER (occ byte OCC_COVER, 192: the upper part of the band) is a form caster that is exempt from that: an
//     awning, a porch roof, a roof over an open side shades everything within casterDist px down-light of it however
//     thin it is.
//   * A MARK PAINTED ON A FORM CASTER belongs to it. One px holds one occ byte and the nearest paint owns it, so an
//     occ-0 door, window, panel or band painted over a casting body would be a hole in its silhouette: a lit gap in
//     its shadow, a break in its body's run, and the body above the hole shading the body below it. The caster mask
//     (markSlots, when the map is set or edited) therefore marks every px that is no solid, lies between two px of a
//     form caster in its row or in its column no more than slotReach px apart (24 as at 360) with nothing solid
//     between, and sits AT THAT BODY'S DEPTH (within 8 depth bytes of both px). Such a px casts, counts in the run and
//     is "own body" exactly like the caster round it, and is itself lit as part of it. What shows THROUGH a gap (the
//     ground between two posts, a wall behind a ladder) lies at another depth and is left alone.
//   A thing whose shadow must be longer than the cap, or lie apart from its body (a bar on posts), leaves the
//   per-frame cast: occ 0 with contact shade, or a baked cast of its own (bakeCast).
//
// LightEnv fields read (all optional):
//   env.sun.enabled        true      false → texture is all 1
//   env.sun.dir            [0.35,0.94]  direction the light TRAVELS on screen (x right, y down)
//   env.sun.shadowLength   90        px of shadow per unit of depth difference
//   env.sun.softness       0.5       0 = hard 1-bit edge … 1 = wide penumbra
//   env.sun.bias           0.012     min depth gap that casts (≈3 depth bytes)
//   env.sun.slack          0.75      px of slack
//   env.sun.maxDist        48        px, longest march (caps cost + keeps shadows local) [scaled default]
//   env.sun.casterMin      0.24      geometry nearer than this never casts (framing foreground: parallax ≠ 1)
//   env.sun.casterClamp    Z.HERO    casters nearer than this cast as if they were AT this depth:
//                                    FRONT dressing (tufts, lips on a ledge) is in front only by draw-order
//                                    convention and would otherwise rake ~11 px shadows down its own platform
//   env.sun.farFade        [WALL+0.015, bgStart]  receivers fade out of the shadow test between these depths
//                                    (background layers scroll at another parallax: no sliding shadows; capped so
//                                    the first background band receives exactly none)
//   env.sun.shadowStrength 1         0..1 darkness of the depth shadows
//   env.sun.cookie.scale   140       px size of the largest light patches
//   env.sun.cookie.contrast 0        0 = no cookie (default: off) … 1 = fully dark between patches
//   env.sun.cookie.speed   0         px/s drift (> 0 makes a still frame boil)
//   env.sun.cookie.coverage 0.55     fraction of the surface that is lit
//   env.sun.cookie.softness 0.5      edge softness of the patches
//   env.sun.cookie.wind    [1,0.25]  drift direction
//   env.sun.cookie.fps     12        animation is stepped at this rate (0 = continuous)
//   env.sun.cookie.far     0         cookie strength left on background layers (receivers past farFade)
//   env.sun.cookie.kind    'dapple'  'cloud' = large flat-stepped shadows that translate by whole px (see above)
//   env.sun.cookie.aspect  1.5       cloud: a mass is scale px wide and scale / aspect tall on the play plane
//   env.sun.cookie.farAspect 3       cloud: the same on the planes behind (shadows lying on a floor)
//   env.sun.cast.enabled   true      play-plane cast shadow (needs ctx.gAlbedo)
//   env.sun.cast.dist      160       px marched toward the light
//   env.sun.cast.floor     0.2       sun visibility in the umbra (the space under a ledge keeps form)
//   env.sun.cast.spread    0.06      half-angle (tan) of the two-ray fan → penumbra ≈ 2·spread·distance px, drawn from
//                                    where it is a whole px wide (0.5 / spread px from the caster: nearer, the edge is
//                                    crisp); 0 = every shadow edge crisp at any distance
//   env.sun.cast.soak      [2.5, 6]  px of own body above a solid receiver: lit top / half tone / umbra
//   env.sun.cast.floorFar  0.55      sun visibility in the umbra FAR from its caster: the floor rises in two
//   env.sun.cast.near      [40, 88]  flat steps, at these distances (px, scaled default) to the first caster — dark right under a
//                                    ledge, soft a storey below it (skylight wraps round what is far above)
//   env.sun.cast.topDist   = dist    px marched from the LIT TOP of a slab (a solid receiver with no more than soak[0]
//                                    px of its own body above it): shorter than `dist` = a ledge two storeys up no
//                                    longer shades the tops below it (keeps the top : underside light ratio high)
//   env.sun.cast.casterDist 48       the most px a FORM CASTER (occ OCC_CAST) throws its shadow (≤ dist), counted from the
//                                    receiver; keyLight() writes it (48 up to 45° of elevation, shorter under a higher key)
//   env.sun.cast.casterThrow 1       px of shadow a form caster throws per px of its own body along the light (its
//                                    height on a ground seen from above), up to casterDist; keyLight() writes
//                                    cot(elevation), 0.25 … 3. 0 = no such limit (every form caster throws casterDist),
//                                    which is also the default of an env that sets casterDist itself and no casterThrow
//   env.sun.cast.self      true      false = every solid is a form caster: none shades itself, each casts casterDist px
//   env.sun.cast.actorDist – (no cap) px a MOVER throws its shadow: everything the frame drew that is not the play
//                                    layer's own px (a figure, a carried prop, a Batch platform; needs the caster map
//                                    the renderer builds from the play layer). Caps both shadows: the depth-offset one
//                                    (a figure onto the wall behind it) and the cast march (a Batch solid). Unset =
//                                    no cap of its own (maxDist / dist apply). keyLight() sets it, so a low key that
//                                    runs the scene's relief shadows long leaves a figure a short one, not a band
//                                    down the wall
// Every px DEFAULT above scales with the frame (core/scale.js); the march stride (8 px at 640 × 360) does too, so the
// longest cast march is 24 strides at any size. soak, slack and the 4 px penumbra floor are line weights: whole px.
// ctx fields read: gAux, gAlbedo, camera, time, cls (scroll classes: the cloud cookie's layer positions), quality
// ('high' 16 steps | 'med' 12 | 'low' 8; 'low' casts with one ray).

import { createProgram, createTarget, createTexture, drawFullscreen, FULLSCREEN_VS } from '../gl.js';
import { DEPTH } from '../depth.js';
import { envDrift } from '../lightenv.js';
import { unitOf } from '../../core/scale.js';
import { OCC_CAST, OCC_COVER } from '../pixelbuf.js';
import { SCROLL_CLASS } from '../shaders/common.glsl.js';
import { MAX_CLS } from './gbuffer.js';

const STEPS = { high: 16, med: 12, low: 8 };
/** px the solid mask is dilated toward the light = stride of the cast march: 8 at k = 1, scaled with the frame (4 … 16) @param {number} k */
export const castStride = (k) => Math.min(16, Math.max(4, Math.round(8 * k)));
const CAST_TAPS = 24;             // × the stride = longest cast march (192 px at k = 1)
const RUN_TAPS = 16;              // px (then even steps) of a form caster's own body looked at behind its face
/** the default of sun.cast.casterThrow: px of shadow a form caster throws per px of its own body along the light */
export const CASTER_THROW = 1;
/** z byte of an object-owned solid stamped into the caster map (renderer.js freezeCast): SURFACE + 1, used by nothing baked
 *  @param {import('../depth.js').DepthModel} D */
export const objZByte = (D) => Math.round(D.Z.SURFACE * 255) + 1;
/** objZByte of the default depth model */
export const OBJ_ZB = objZByte(DEPTH);
const f = (/** @type {number} */ n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
/** opacity range (occ byte / 255) that marks a FORM CASTER in the solid masks: OCC_CAST ± 24 */
const FORM_LO = (OCC_CAST - 24) / 255, FORM_HI = (OCC_CAST + 24) / 255;
/** opacity byte the caster mask gives a SLOT: a non-solid px that is a mark painted on a form caster (see the header) */
const SLOT_BYTE = 64;
/** depth bytes a slot may lie from the form-caster px on either side of it */
const SLOT_Z = 8;
/** px an opening in a form caster may span, along a row or a column, and still be a mark on it: 24 at k = 1 (6 … 48) @param {number} k */
export const slotReach = (k) => Math.min(48, Math.max(6, Math.round(24 * k)));
/**
 * Mark the SLOTS of a caster mask inside a rectangle, in place. `m` is the RG8 mask (2 bytes a px: z byte, occluder
 * opacity). A px with opacity under 128 becomes SLOT_BYTE when it lies between two form-caster px (opacity in the
 * OCC_CAST band, z byte in zLo … zHi) of its own row, or of its own column, at most `reach` px apart with no solid
 * between them, and its z byte is within SLOT_Z of both; every other non-solid px of the rectangle becomes 0.
 * Reads up to `reach` px beyond the rectangle; allocates nothing.
 * @param {Uint8Array} m @param {number} w @param {number} h the mask, px
 * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 the rectangle (x1, y1 exclusive; clipped)
 * @param {number} reach px @param {number} zLo @param {number} zHi z bytes of the play band
 * @returns {number} px marked
 */
export function markSlots(m, w, h, x0, y0, x1, y1, reach, zLo, zHi) {
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, x1 | 0); y1 = Math.min(h, y1 | 0);
  if (x1 <= x0 || y1 <= y0) return 0;
  const F0 = OCC_CAST - 24, F1 = OCC_CAST + 24;
  let n = 0;
  // every non-solid px of the rectangle starts unmarked
  for (let y = y0; y < y1; y++) for (let x = x0, q = (y * w + x0) * 2 + 1; x < x1; x++, q += 2) if (m[q] < 128) m[q] = 0;
  // two sweeps: along the rows (step 2 bytes), along the columns (step 2 w bytes). `last` = the form-caster px the
  // run of non-solid px since then started after (-1: none, or a solid that is no form caster came between)
  for (let pass = 0; pass < 2; pass++) {
    const rows = pass === 0, a0 = rows ? y0 : x0, a1 = rows ? y1 : x1;           // the lines swept
    const b0 = Math.max(0, (rows ? x0 : y0) - reach - 1), b1 = Math.min(rows ? w : h, (rows ? x1 : y1) + reach + 1), c0 = rows ? x0 : y0, c1 = rows ? x1 : y1;
    const step = rows ? 2 : 2 * w;
    for (let a = a0; a < a1; a++) {
      let last = -1, lastZ = 0;
      for (let b = b0, q = rows ? (a * w + b0) * 2 : (b0 * w + a) * 2; b < b1; b++, q += step) {
        const op = m[q + 1];
        if (op < 128) continue;
        const z = m[q], form = op >= F0 && op <= F1 && z >= zLo && z <= zHi;
        if (form && last >= 0 && b - last > 1 && b - last - 1 <= reach) {
          // the px between `last` and b: marks on this caster where they sit at its depth
          for (let c = Math.max(last + 1, c0), k = q - (b - c) * step; c < b && c < c1; c++, k += step) {
            const zz = m[k];
            if (m[k + 1] !== SLOT_BYTE && Math.abs(zz - z) <= SLOT_Z && Math.abs(zz - lastZ) <= SLOT_Z) { m[k + 1] = SLOT_BYTE; n++; }
          }
        }
        if (form) { last = b; lastZ = z; } else last = -1;
      }
    }
  }
  return n;
}
/** the upper part of that band is a COVER (OCC_COVER): a form caster that throws casterDist px whatever its thickness */
const COVER_LO = (OCC_CAST + OCC_COVER) / 2 / 255;
/** cloud cookie: threshold on its noise sum that leaves the share c of the surface lit, c = 0, 0.1 … 1 (measured) */
const CLOUD_THR = [0.95, 0.688, 0.627, 0.579, 0.537, 0.497, 0.458, 0.416, 0.369, 0.308, 0.06];
/** @param {number} c lit share 0..1 → threshold on the cloud noise */
export function cloudThreshold(c) {
  const v = Math.min(1, Math.max(0, c)) * 10, i = Math.min(9, Math.floor(v));
  return CLOUD_THR[i] + (CLOUD_THR[i + 1] - CLOUD_THR[i]) * (v - i);
}
const h21 = (/** @type {number} */ x, /** @type {number} */ y) => {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 8) / 16777216;
};
const vnoise = (/** @type {number} */ x, /** @type {number} */ y) => {
  const ix = Math.floor(x), iy = Math.floor(y);
  let ux = x - ix, uy = y - iy;
  ux = ux * ux * (3 - 2 * ux); uy = uy * uy * (3 - 2 * uy);
  const a = h21(ix, iy), b = h21(ix + 1, iy), c = h21(ix, iy + 1), d = h21(ix + 1, iy + 1);
  return a + (b - a) * ux + (c + (d - c) * ux - (a + (b - a) * ux)) * uy;
};
/**
 * The CLOUD SHADOW of the pass on the CPU (the shader's own expression in doubles; build time, checks and kits that
 * want to know whether a place is under a cloud: a sail that dulls, a figure that looks up). Returns the cookie level
 * at a layer position: 1 lit, 0.5 the half-tone band, 0 the umbra. The key there is 1 − contrast × (1 − level).
 * @param {number} lx @param {number} ly  layer px of the plane (world px on the play plane)
 * @param {number} time seconds
 * @param {{ scale?: number, coverage?: number, softness?: number, speed?: number, wind?: ArrayLike<number>, aspect?: number, farAspect?: number }} [ck] env.sun.cookie
 * @param {{ parallax?: number, behind?: boolean, cls?: number }} [plane]  a plane behind the play plane: its parallax
 *   and its scroll class index (renderer.scrollClasses; each plane shows its own part of the field). Default: the play plane
 * @returns {0 | 0.5 | 1}
 */
export function cloudShadowLevel(lx, ly, time, ck = {}, plane = {}) {
  const scale = Math.max(4, num(ck.scale, 140 * unitOf())), wind = ck.wind || DEFAULT_WIND, wl = Math.hypot(wind[0], wind[1]) || 1;
  const px = num(ck.speed, 0) * time, behind = plane.behind === true, c = plane.cls || 0;
  const pk = behind ? Math.min(1, Math.max(0.2, num(plane.parallax, 1))) : 1;
  const asp = Math.min(8, Math.max(0.25, behind ? num(ck.farAspect, 3) : num(ck.aspect, 1.5)));
  const x = Math.floor(lx) - Math.floor((wind[0] / wl) * px * pk), y = Math.floor(ly) - Math.floor((wind[1] / wl) * px * pk);
  const qx = x / (scale * pk) + c * 7.31, qy = (y * asp) / (scale * pk) + c * 3.17;
  const n = 0.60 * vnoise(qx, qy) + 0.27 * vnoise(qx * 2.07 + 17.3, qy * 2.07 + 17.3) + 0.13 * vnoise(qx * 4.3 + 41.7, qy * 4.3 + 41.7);
  const thr = cloudThreshold(Math.min(0.98, Math.max(0.02, num(ck.coverage, 0.55)))), w = 0.03 * Math.max(0, num(ck.softness, 0.5));
  return n >= thr + w ? 1 : n >= thr - w ? 0.5 : 0;
}

/** GLSL: is the mask value `v` the slot mark? @param {string} v */
const SLOT_GLSL = (v) => `(${v} > ${f((SLOT_BYTE - 24) / 255)} && ${v} < ${f((SLOT_BYTE + 24) / 255)})`;

/** GLSL: layer parallax as a step function of depth (depth.js PARALLAX_OF define). */
const PARALLAX_GLSL = /* glsl */`
float parallaxOf(float z) { return PARALLAX_OF(z); }`;

/** play-band test of a z value (depth model literals, so the thresholds are exact) @param {import('../depth.js').DepthModel} D */
const solidZ = (D) => `z >= ${f(D.playMin - 0.004)} && z <= ${f(D.playMax + 0.02)}`;

/** Caster-map pre-pass (WORLD space, on change only): the scene's solid mask dilated DIL px toward the light. r = any
 *  caster in [0, DIL) px, g = what is here; both hold the solid's occluder OPACITY (occ 255 = 1; the OCC_CAST band =
 *  a form caster), r the most opaque one in reach. A SLOT (a mark painted on a form caster: the mask's SLOT_BYTE)
 *  casts as that caster does, so it counts as OCC_CAST in r; in g it keeps its own value (under 0.5: no solid). */
const MAP_DILATE_FS = (/** @type {string} */ SOLID_Z, /** @type {number} */ DIL) => /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D u_map;     // world px: r = z byte, g = occluder opacity (${SLOT_BYTE} / 255: a slot)
uniform vec2 u_toLight;
out vec4 o_color;
// x = what casts at q (a solid's opacity; a slot as a form caster), y = what is there (a solid's opacity, the slot mark, 0)
vec2 castAt(ivec2 q) {
  vec2 t = texelFetch(u_map, q, 0).rg;
  float z = t.r;
  if (t.g >= 0.5) { float a = (${SOLID_Z}) ? t.g : 0.0; return vec2(a, a); }
  return ${SLOT_GLSL('t.g')} ? vec2(${f(OCC_CAST / 255)}, t.g) : vec2(0.0);
}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), hi = textureSize(u_map, 0) - 1;
  vec2 own = castAt(ip);
  float m = own.x;
  for (int j = 1; j < ${DIL}; j++) {
    if (m > ${f(FORM_HI)}) break;
    m = max(m, castAt(clamp(ip + ivec2(floor(u_toLight * float(j) + 0.5)), ivec2(0), hi)).x);
  }
  o_color = vec4(m, own.y, 0.0, 1.0);
}`;

/**
 * Frame pre-pass (screen): play-plane solids of the frame dilated DIL px toward the light. With a caster map only
 * the solids the map does NOT hold (moving platforms, doors, crates: the Batch) — the scene's own are marched in
 * world space — and nothing outside the buffer; without one every solid, edge texels extended.
 * r = any such solid in [0, DIL) px, g = here.
 */
const DILATE_FS = (/** @type {string} */ SOLID_Z, /** @type {number} */ DIL) => /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D u_gAlbedo;  // a = occluder opacity
uniform sampler2D u_gAux;     // r = z byte
uniform sampler2D u_mapOcc;   // world px: g = the scene's own solid
uniform ivec4 u_mapRect;      // xy: map texel = buffer px + xy, zw = map size - 1 (z < 0: no caster map)
uniform vec2 u_toLight;
out vec4 o_color;
float solidAt(ivec2 q, ivec2 hi) {
  if (u_mapRect.z >= 0) { if (q.x < 0 || q.y < 0 || q.x > hi.x || q.y > hi.y) return 0.0; }
  else q = clamp(q, ivec2(0), hi);
  float z = texelFetch(u_gAux, q, 0).r, a = texelFetch(u_gAlbedo, q, 0).a;
  if (!(${SOLID_Z} && a >= 0.5)) return 0.0;
  if (u_mapRect.z >= 0 && texelFetch(u_mapOcc, clamp(q + u_mapRect.xy, ivec2(0), u_mapRect.zw), 0).g > 0.5) return 0.0;
  return a;
}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy), hi = textureSize(u_gAux, 0) - 1;
  float own = solidAt(ip, hi), m = own;
  for (int j = 1; j < ${DIL}; j++) {
    if (m > ${f(FORM_HI)}) break;
    m = max(m, solidAt(ip + ivec2(floor(u_toLight * float(j) + 0.5)), hi));
  }
  o_color = vec4(m, own, 0.0, 1.0);
}`;

const sunFS = (/** @type {number} */ steps, /** @type {number} */ rays, /** @type {import('../depth.js').DepthModel} */ D, /** @type {number} */ DIL) => /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define STEPS ${steps}
#define NEAR ${steps >= 12 ? 8 : 4}
uniform sampler2D u_gAux;     // r = z byte, g = emissive, ba = normal
uniform sampler2D u_occ;      // the FRAME's play-plane solids, dilated (r = within ${DIL} px toward the light, g = here)
uniform sampler2D u_map;      // WORLD px, the scene's play layer: r = z byte, g = occluder opacity
uniform sampler2D u_mapOcc;   // WORLD px, the scene's solids dilated like u_occ (g under 0.5: 0, or the mark of a slot in a form caster)
uniform ivec4 u_mapRect;      // xy: map texel = buffer px + xy, zw = map size - 1 (z < 0: no caster map)
uniform vec2  u_camera;       // integer world px of buffer pixel (1,1)
uniform vec2  u_toLight;      // unit vector receiver -> light (screen space, y down)
uniform vec4  u_shadow;       // x shadowLength, y bias, z slack, w softness
uniform vec4  u_range;        // x maxDist, y casterMin, z fadeZ0, w fadeZ1
uniform float u_strength;     // shadow strength
uniform float u_clampZ;       // casters nearer than this cast as if they were at this depth
uniform vec4  u_cookie;       // x 1/scale, y contrast, z threshold, w edge softness
uniform vec4  u_drift;        // xy = drift of octave A, zw = drift of octave B (noise units)
uniform vec4  u_cast;         // x march px (0 = off), y floor, z spread (tan), w cookie strength on far layers
uniform vec2  u_soak;         // px of own body above a solid receiver: x = still lit, y = still half tone
uniform vec3  u_castFar;      // x umbra floor far from the caster, y / z = caster distances (px) of the two steps toward it
uniform float u_castTop;      // px marched from the lit top of a slab (<= u_cast.x)
uniform vec2  u_form;         // x = px a form caster (occ OCC_CAST) throws its shadow, y = 1: every solid is one (cast.self false)
uniform float u_formRun;      // px of shadow a form caster throws per px of its own body along the light (0 = no such limit)
uniform float u_actor;        // px a mover (a frame px that is not the play layer's own) throws its shadow (1e4 = no cap)
uniform vec4  u_cloud;        // x = 1: the cookie is CLOUD SHADOW, y = aspect on the play plane, z = on the planes behind, w = half-tone band (noise units)
out vec4 o_color;

${PARALLAX_GLSL}
${SCROLL_CLASS}
uniform ivec2 u_clsScroll[MAX_CLS];   // per scroll class: layer px = buffer px + scroll
uniform vec2  u_clsPar[MAX_CLS];      // per scroll class: parallax
// a solid of the masks that keeps its own light (the OCC_CAST band of occluder opacity, or every solid)
bool isForm(float v) { return v > 0.5 && (u_form.y > 0.5 || (v > ${f(FORM_LO)} && v < ${f(FORM_HI)})); }
// the BODY of a form caster: its solid px, and the marks painted on it (the mask's slots: no solids, yet part of it)
bool isBody(float v) { return isForm(v) || ${SLOT_GLSL('v')}; }

uint hashu(ivec2 p) {
  uint h = (uint(p.x) * 0x27d4eb2du) ^ (uint(p.y) * 0x165667b1u);
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15;
  return h;
}
float h21(ivec2 p) { return float(hashu(p) >> 8) * (1.0 / 16777216.0); }
float vnoise(vec2 p) {
  ivec2 i = ivec2(floor(p)); vec2 u = fract(p); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(h21(i), h21(i + ivec2(1, 0)), u.x), mix(h21(i + ivec2(0, 1)), h21(i + ivec2(1, 1)), u.x), u.y);
}
float cellF1(vec2 p) {            // distance to the nearest feature point, in cell units
  ivec2 i = ivec2(floor(p)); vec2 u = fract(p); float d = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = i + ivec2(x, y);
    vec2 o = vec2(float(x), float(y)) + vec2(h21(c), h21(c + ivec2(7919, 104729))) - u;
    d = min(d, dot(o, o));
  }
  return sqrt(d);
}

float cookie(vec2 cp) {
  vec2 q = cp * u_cookie.x;
  // domain warp → irregular patches; cell flecks break their rims into leaf-gap dapples
  vec2 wv = vec2(vnoise(q * 1.9 + u_drift.zw + 13.1), vnoise(q * 1.9 - u_drift.zw + 71.9)) - 0.5;
  float n = 0.58 * vnoise(q + wv * 0.9 + u_drift.xy) + 0.28 * vnoise(q * 2.3 - wv * 0.7 + u_drift.zw)
          + 0.14 * vnoise(q * 5.3 + u_drift.xy * 2.1);
  float cell = cellF1(q * 6.5 + wv * 2.5 + u_drift.zw * 2.3);
  float m = n + (0.38 - cell) * 0.20;
  float c = smoothstep(u_cookie.z - u_cookie.w, u_cookie.z + u_cookie.w, m);
  return 1.0 - u_cookie.y * (1.0 - c);
}

// CLOUD SHADOW at the layer position lp of a px (see the header): large masses in two flat levels, translated by
// whole px. behind: a plane behind the play plane shows the field at its own scale and speed (× its parallax).
float cloudCookie(vec2 lp, vec2 par, bool behind, int c) {
  float pk = behind ? clamp(par.x, 0.2, 1.0) : 1.0;
  vec2 p = lp - floor(u_drift.xy * pk);
  vec2 q = vec2(p.x, p.y * (behind ? u_cloud.z : u_cloud.y)) * (u_cookie.x / pk) + float(c) * vec2(7.31, 3.17);
  float n = 0.60 * vnoise(q) + 0.27 * vnoise(q * 2.07 + 17.3) + 0.13 * vnoise(q * 4.3 + 41.7);
  float lv = n >= u_cookie.z + u_cloud.w ? 1.0 : n >= u_cookie.z - u_cloud.w ? 0.5 : 0.0;
  return 1.0 - u_cookie.y * (1.0 - lv);
}

// One caster of the depth-offset shadow: depth zo at t px toward the light → 0..1 (far-end ramp included).
float occl(float zo, float z, float t, bool solid) {
  float gap = z - max(zo, u_clampZ);                       // front decoration casts like an actor would
  if (zo < u_range.y || gap <= u_shadow.y) return 0.0;     // framing fg / empty / not nearer
  // dressing that sits ON a slab (tufts, lips at FRONT depth) shades the slab's hidden top, not its face
  if (solid && zo < u_clampZ - 0.002) return 0.0;
  float reach = gap * u_shadow.x;                          // this occluder's shadow length
  // far-end ramp: at least 4 px wide when soft, so the half-tone band below is ≥ 2 px
  float w = u_shadow.w > 0.0 ? max(4.0, u_shadow.w * (2.0 + 0.6 * reach)) : 1.0e-3;
  return clamp((reach + u_shadow.z - t) / w, 0.0, 1.0);
}

// Depth-offset shadow, 0 = lit … 1 = shadowed, resolved to {0, 0.5, 1} (no dither).
float shadowTerm(ivec2 ip, float z, ivec2 size, bool solid) {
  float len = u_shadow.x;
  float maxT = min((z - u_range.y) * len + u_shadow.z, u_range.x);
  if (maxT < 1.0) return 0.0;
  bool hasMap = u_mapRect.z >= 0;
  float sh = 0.0;
  for (int i = 0; i < STEPS; i++) {
    // every pixel of the first NEAR px, then spreading out to maxT
    float k = float(i - NEAR + 1) / float(STEPS - NEAR);
    float t = i < NEAR ? float(i + 1) : float(NEAR) + (maxT - float(NEAR)) * k * sqrt(k);
    if (t > maxT) break;
    ivec2 q = ip + ivec2(floor(u_toLight * t + 0.5));
    if (hasMap) {
      // the scene's own casters, at the tap's world position (the same at every camera) …
      float zm = texelFetch(u_map, clamp(q + u_mapRect.xy, ivec2(0), u_mapRect.zw), 0).r;
      sh = max(sh, occl(zm, z, t, solid));
      // … and whatever the frame drew there (actors, moving props); nothing outside the buffer. A px that is not the
      // play layer's own is a MOVER: it shades no farther than u_actor px
      if (q.x >= 0 && q.y >= 0 && q.x < size.x && q.y < size.y) {
        float zf = texelFetch(u_gAux, q, 0).r;
        if (t <= u_actor || abs(zf - zm) < 0.002) sh = max(sh, occl(zf, z, t, solid));
      }
    } else sh = max(sh, occl(texelFetch(u_gAux, clamp(q, ivec2(0), size - 1), 0).r, z, t, solid));   // z byte / 255 = z; 0 = empty
  }
  return sh < 0.25 ? 0.0 : sh < 0.75 ? 0.5 : 1.0;
}

// Play-plane solids at buffer px q: x = any solid within ${DIL} px toward the light, y = solid here. The scene's
// own from the world mask (exists outside the view too), the frame's from u_occ (inside the buffer only).
vec2 occAt(ivec2 q, ivec2 hi) {
  if (u_mapRect.z < 0) return texelFetch(u_occ, clamp(q, ivec2(0), hi), 0).rg;
  vec2 o = texelFetch(u_mapOcc, clamp(q + u_mapRect.xy, ivec2(0), u_mapRect.zw), 0).rg;
  if (q.x >= 0 && q.y >= 0 && q.x <= hi.x && q.y <= hi.y) o = max(o, texelFetch(u_occ, q, 0).rg);
  return o;
}
// The same for a CASTER d px from its receiver: with a caster map the frame's own solids (u_occ: the movers) count
// only within u_actor px.
float casterAt(ivec2 q, ivec2 hi, float d) {
  if (u_mapRect.z < 0) return texelFetch(u_occ, clamp(q, ivec2(0), hi), 0).r;
  float o = texelFetch(u_mapOcc, clamp(q + u_mapRect.xy, ivec2(0), u_mapRect.zw), 0).r;
  if (d <= u_actor && q.x >= 0 && q.y >= 0 && q.x <= hi.x && q.y <= hi.y) o = max(o, texelFetch(u_occ, q, 0).r);
  return o;
}

// The exact px from a march sample to the caster its dilated value saw (0 … ${DIL - 1}; a solid, or a slot of a form
// caster): the march steps ${DIL} px at a time, so without it the distance to a caster would depend on where in a
// stride the receiver sits.
float aheadTo(ivec2 q, ivec2 hi) {
  for (int j = 0; j < ${DIL}; j++) { float v = occAt(q + ivec2(floor(u_toLight * float(j) + 0.5)), hi).y; if (v > 0.5 || ${SLOT_GLSL('v')}) return float(j); }
  return float(${DIL - 1});
}

// Does the FORM CASTER a march sample saw at q (dilated: its face is aheadTo px on) shade a receiver t px from q?
// Only within u_form.x px of its face, and (unless it is a cover) only as far as its own body runs along the light ×
// u_formRun: the body must go on for (distance / u_formRun) px behind that face, or, where the face is the body's
// foot, straight above it. Looked at px by px up to ${RUN_TAPS} px, in ${RUN_TAPS} even
// steps past that (a slot narrower than a step does not end a long body).
bool formHit(ivec2 q, ivec2 hi, float t) {
  float a = aheadTo(q, hi), d = t + a;
  if (d > u_form.x) return false;
  if (u_formRun <= 0.0 || u_form.y > 0.5) return true;
  if (occAt(q + ivec2(floor(u_toLight * a + 0.5)), hi).y > ${f(COVER_LO)}) return true;   // a cover: the plain sweep
  float need = d / u_formRun;
  if (need <= 1.0) return true;
  float st = max(1.0, ceil(need / ${f(RUN_TAPS)}));
  bool along = true;
  for (int j = 1; j <= ${RUN_TAPS}; j++) {
    float r = float(j) * st;
    if (r >= need) break;
    if (!isBody(occAt(q + ivec2(floor(u_toLight * (a + r) + 0.5)), hi).y)) { along = false; break; }
  }
  if (along) return true;
  // AN UPRIGHT. The ray came in at the body's FOOT (no body 2 px under the face): what stands for the caster's height
  // is the body straight above the foot, whatever the light's side angle. A pole 2 px thick under a side key has
  // 2 px of body along the light and its whole height above its foot.
  ivec2 face = q + ivec2(floor(u_toLight * a + 0.5));
  if (isBody(occAt(face + ivec2(0, 1), hi).y) && isBody(occAt(face + ivec2(0, 2), hi).y)) return false;
  for (int j = 1; j <= ${RUN_TAPS}; j++) {
    float r = float(j) * st;
    if (r >= need) break;
    if (!isBody(occAt(face - ivec2(0, int(r)), hi).y)) return false;
  }
  return true;
}

// Play-plane cast shadow → sun visibility in {floor, half tone, 1}. here = the solid under this px (its opacity; 0 =
// none; the slot mark on a px painted over a form caster): on a FORM CASTER — its own face, a mark on it, or an
// actor standing in front of it — the march first leaves that body.
float castTerm(ivec2 ip, ivec2 size, bool solid, float here) {
  ivec2 hi = size - 1;
  float fl = u_cast.y, half_ = 0.5 * (1.0 + fl);
  float lvl = 1.0, start = 1.0, spread = u_cast.z, reach = u_cast.x, base = 0.0;
  bool form = isBody(here);
  if (form) {
    if (solid) spread = 0.0;                               // (its own face: one ray, like a slab's)
  } else if (solid) {
    // the face of a slab: how much of its own body lies between this pixel and the light?
    float run = float(${Math.max(DIL, 8)} + 1);                 // (soak is whole px at any frame size: at least 8 px looked at)
    for (int k = 1; k <= ${Math.max(DIL, 8)}; k++) {
      if (occAt(ip + ivec2(floor(u_toLight * float(k) + 0.5)), hi).y < 0.5) { run = float(k); break; }
    }
    if (run > u_soak.y + 0.5) return fl;
    lvl = run <= u_soak.x + 0.5 ? 1.0 : half_;
    start = run; spread = 0.0;
    if (lvl > 0.99) reach = min(reach, u_castTop);
  }
  vec2 p0 = vec2(ip) + 0.5, perp = vec2(-u_toLight.y, u_toLight.x);
  float ta = 1.0e4, tb = 1.0e4;                            // px to the first caster on each ray
  bool own = form;                                         // still inside the form caster this px belongs to
  for (int i = 0; i < ${CAST_TAPS}; i++) {
    float t = start + float(i * ${DIL});
    vec2 c = p0 + u_toLight * t;
    if (own) {
      if (isBody(occAt(ivec2(floor(c)), hi).y)) continue;  // its own body (a mark painted on it too): not its shadow
      own = false; base = t - 1.0;                         // left it here: the cast distance counts from this point
      // … at the exact px, not the sample: a form caster's reach is a hard length, and measured from a sample it
      // would end one stride sooner or later from column to column (a comb along the shadow's far end)
      for (int k = 1; k < ${DIL}; k++) {
        float tk = t - float(k);
        if (tk < start || isBody(occAt(ivec2(floor(p0 + u_toLight * tk)), hi).y)) break;
        base = tk - 1.0;
      }
    }
    if (t - base > reach) break;
    // the fan's half width at this distance (the caster a sample sees lies up to a stride on: half a stride is
    // added). While it is under half a px at the sample itself the two rays are ONE: a penumbra narrower than a px
    // cannot be drawn, and two rays a fraction of a px apart land in different px on every second column, which
    // rings a short shadow with a flat half-tone px. So a shadow is crisp near its caster and soft from where the
    // band is a whole px wide (0.5 / spread px from the receiver: 8 px at the default spread)
    bool fan = spread * (t - base) >= 0.5;
    vec2 lat = fan ? perp * (spread * (t - base + float(${DIL / 2}))) : vec2(0.0);
    // (a form caster shades no farther than u_form.x px and than its own body allows, a mover no farther than
    // u_actor px: all counted from the RECEIVER, t, not from where the ray left the receiver's own body, or one thin
    // caster above a tall form caster would shade the whole column of it; past that the ray goes on to the next caster)
    if (ta > 9.0e3) { ivec2 q = ivec2(floor(c + lat)); float o = casterAt(q, hi, t); if (o > 0.5 && (!isForm(o) || formHit(q, hi, t))) ta = t; }
${rays > 1 ? /* glsl */`    if (!fan) tb = ta;
    else {
      if (tb > 9.0e3) { ivec2 q = ivec2(floor(c - lat)); float o = casterAt(q, hi, t); if (o > 0.5 && (!isForm(o) || formHit(q, hi, t))) tb = t; }
      // a form caster thinner than the fan stands BETWEEN the two rays (a pole, a rail): a ray down the middle finds
      // it, within the reach of a form caster only. One ray of three: its shadow goes on as a half tone, in one piece
      if (min(ta, tb) > 9.0e3 && t <= u_form.x + float(${DIL})) { ivec2 q = ivec2(floor(c)); float o = casterAt(q, hi, t); if (isForm(o) && formHit(q, hi, t)) ta = t; }
    }
    if (max(ta, tb) < 9.0e3) break;` : /* glsl */`    tb = ta;
    if (ta < 9.0e3) break;`}
  }
  float blk = (ta < 9.0e3 ? 1.0 : 0.0) + (tb < 9.0e3 ? 1.0 : 0.0);
  if (blk < 0.5) return lvl;
  // The umbra lightens with the distance to its caster, in flat steps: black-ish right under a
  // ledge, softer a storey below it — skylight wraps round what is far above. cast.floorFar = cast.floor: one floor.
  float th = (blk > 1.5 ? max(ta, tb) : min(ta, tb)) - (form ? base : start);
  float fd = th < u_castFar.y ? fl : th < u_castFar.z ? 0.5 * (fl + u_castFar.x) : u_castFar.x;
  return min(lvl, blk > 1.5 ? fd : 0.5 * (1.0 + fd));
}

void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  ivec2 size = textureSize(u_gAux, 0);
  float z = texelFetch(u_gAux, ip, 0).r;
  if (z < 0.002 || z > 0.985) { o_color = vec4(1.0); return; }    // empty or sky: fully lit

  float far = smoothstep(u_range.z, u_range.w, z);                  // 0 play plane … 1 background layers
  float strength = u_strength * (1.0 - far);
  bool castOn = u_cast.x > 0.5 && z >= u_range.y && z <= ${f(D.Z.WALL + 0.04)};      // wall relief included
  // a slab's own face: a solid the frame drew, or the scene's solid when this pixel IS the scene's pixel (an actor
  // standing in front of a solid is a free receiver)
  bool solid = castOn && texelFetch(u_occ, ip, 0).g > 0.5;
  if (castOn && !solid && u_mapRect.z >= 0) {
    ivec2 rq = clamp(ip + u_mapRect.xy, ivec2(0), u_mapRect.zw);
    float rz = texelFetch(u_map, rq, 0).r;
    // (an object-owned solid is stamped with its own z byte: whatever the frame drew there is that object's face)
    solid = texelFetch(u_mapOcc, rq, 0).g > 0.5 && (abs(rz - z) < 0.003 || abs(rz * 255.0 - ${f(objZByte(D))}) < 0.5);
  }
  float sh = strength > 0.001 ? shadowTerm(ip, z, size, solid) * strength : 0.0;
  float lit = 1.0 - sh;
  if (castOn) lit = min(lit, castTerm(ip, size, solid, occAt(ip, size - 1).y));

  // cookie in the pixel's own layer space, displaced along the light by depth; off on the far layers
  float ckAmt = mix(1.0, u_cast.w, far);
  float ck = 1.0;
  if (u_cookie.y * ckAmt > 0.001) {
    if (u_cloud.x > 0.5) {
      // cloud shadow: at the px's own layer position (the layer's integer scroll), so it is rigid on every plane
      int c = scrollClass(floor(z * 255.0 + 0.5));
      ck = mix(1.0, cloudCookie(vec2(ip + u_clsScroll[c]), u_clsPar[c], z > Z_BEHIND, c), ckAmt);
    } else {
      vec2 lp = (gl_FragCoord.xy - 1.5) + floor(u_camera * parallaxOf(z));
      vec2 cp = lp + u_toLight * (z - ${f(D.Z.SURFACE)}) * u_shadow.x;
      ck = mix(1.0, cookie(cp), ckAmt);
    }
  }
  o_color = vec4(lit * ck, lit, ck, 1.0);
}`;

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number, depth?: import('../depth.js').DepthModel }} size   buffer size (BUF_W × BUF_H)
 */
export function createSunPass(gl, caps, size) {
  // px DEFAULTS scale with the frame (core/scale.js); a value the env gives is px of the caller's frame
  // (the VIEW's unit: `size` is the buffer, 2 px larger each way, which is never the ambient frame — a pinned unit and
  // k = 1 at 640 × 360 would both be lost)
  const UK = unitOf(/** @type {any} */ (size).viewWidth || size.width - 2, /** @type {any} */ (size).viewHeight || size.height - 2);
  const D = size.depth || DEPTH, SOLID_Z = solidZ(D), OBJ = objZByte(D), DIL = castStride(UK);
  // slots of the caster mask (marks painted on a form caster): their reach and the play band in z bytes
  const SLOT_R = slotReach(UK), SLOT_Z0 = Math.ceil((D.playMin - 0.004) * 255), SLOT_Z1 = Math.floor((D.playMax + 0.02) * 255);
  // receivers behind the play plane take NO depth shadow: the fade is capped below the first background band
  const FADE_CAP0 = D.bgStart - 0.02, FADE_CAP1 = D.bgStart + 0.01;
  const DEFAULT_FADE = [D.Z.WALL + 0.015, D.bgStart];
  const target = createTarget(gl, { width: size.width, height: size.height, attachments: [{ filter: gl.NEAREST }] });
  // dilated play-plane solids for the cast march (RG8 is colour-renderable in WebGL2)
  const occ = createTarget(gl, { width: size.width, height: size.height, attachments: [{ internalFormat: gl.RG8, format: gl.RG, type: gl.UNSIGNED_BYTE, filter: gl.NEAREST }] });
  const dilate = createProgram(gl, FULLSCREEN_VS, DILATE_FS(SOLID_Z, DIL), 'sun.dilate');
  const mapDilate = createProgram(gl, FULLSCREEN_VS, MAP_DILATE_FS(SOLID_Z, DIL), 'sun.mapDilate');
  /** @type {Record<string, import('../gl.js').Program>} */
  const programs = {};
  let quality = 'high';
  const RG = { internalFormat: gl.RG8, format: gl.RG, type: gl.UNSIGNED_BYTE, filter: gl.NEAREST };
  const maxTex = Math.min((caps && caps.maxTextureSize) || 4096, 8192);

  // world-space casters of the scene (see the header): the uploaded mask and its dilation toward the light
  /** @type {WebGLTexture|null} */ let mapTex = null;
  /** @type {import('../gl.js').Target|null} */ let mapOcc = null;
  let mapW = 0, mapH = 0, mapX = 0, mapY = 0, mapDirty = false, mapLX = NaN, mapLY = NaN;
  // rectangles of the mask changed by updateCasterMap() since the last dilate (x, y, w, h in map texels); more → all of it
  const MAX_DIRTY = 16, dirty = new Int32Array(MAX_DIRTY * 4);
  let dirtyN = 0;
  const mapRect = new Int32Array([0, 0, -1, -1]);
  // placeholder for the map samplers while there is no caster map (never the frame's own targets: feedback loop)
  const noMap = createTexture(gl, { width: 1, height: 1, data: new Uint8Array([0, 0]), ...RG });

  // persistent uniform blocks: mutated in place, never reallocated
  const UD = {
    u_gAlbedo: { tex: /** @type {WebGLTexture|null} */ (null), unit: 0 },
    u_gAux: { tex: /** @type {WebGLTexture|null} */ (null), unit: 1 },
    u_mapOcc: { tex: /** @type {WebGLTexture|null} */ (noMap), unit: 2 },
    u_mapRect: mapRect,
    u_toLight: new Float32Array(2),
  };
  const UR = { u_map: { tex: /** @type {WebGLTexture|null} */ (null), unit: 0 }, u_toLight: UD.u_toLight };
  const U = {
    u_gAux: { tex: /** @type {WebGLTexture|null} */ (null), unit: 0 },
    u_occ: { tex: /** @type {WebGLTexture|null} */ (occ.tex[0]), unit: 1 },
    u_map: { tex: /** @type {WebGLTexture|null} */ (noMap), unit: 2 },
    u_mapOcc: { tex: /** @type {WebGLTexture|null} */ (noMap), unit: 3 },
    u_mapRect: mapRect,
    u_camera: new Float32Array(2), u_toLight: UD.u_toLight,
    u_shadow: new Float32Array(4), u_range: new Float32Array(4), u_strength: 1, u_clampZ: D.Z.HERO,
    u_cookie: new Float32Array(4), u_drift: new Float32Array(4),
    u_cast: new Float32Array(4), u_soak: new Float32Array(2), u_castFar: new Float32Array(3), u_castTop: 192,
    u_form: new Float32Array(2), u_formRun: CASTER_THROW, u_actor: 1e4, u_cloud: new Float32Array(4),
    u_clsScroll: new Int32Array(MAX_CLS * 2), u_clsPar: new Float32Array(MAX_CLS * 2).fill(1),
    u_clsZ: new Float32Array(MAX_CLS).fill(-10), u_clsWorld: 0, u_clsSky: -1, u_clsCount: 1,
  };
  // scroll classes while the renderer hands none (a pass used on its own): one world class at the camera
  const CLS_Z0 = new Float32Array(MAX_CLS).fill(-10), CLS_PAR0 = new Float32Array(MAX_CLS * 2).fill(1), CLS_SCROLL0 = new Int32Array(MAX_CLS * 2);

  const program = (q) => {
    const key = q in STEPS ? q : 'high';
    return programs[key] || (programs[key] = createProgram(gl, FULLSCREEN_VS, sunFS(STEPS[key], key === 'low' ? 1 : 2, D, DIL), 'sun.' + key));
  };
  program(quality);

  return {
    /** @param {any} ctx PassContext @returns {WebGLTexture} R = sun visibility 0..1 (G shadow, B cookie) */
    render(ctx) {
      const env = ctx.env || {}, sun = env.sun || {}, ck = sun.cookie || {}, cast = sun.cast || EMPTY;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.CULL_FACE); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true);
      if (sun.enabled === false || !ctx.gAux) {
        target.bind();
        gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return target.tex[0];
      }
      // direction
      const d = sun.dir || DEFAULT_DIR;
      let dx = +d[0] || 0, dy = +d[1] || 0;
      const dl = Math.hypot(dx, dy);
      if (dl < 1e-6) { dx = 0; dy = 1; } else { dx /= dl; dy /= dl; }
      U.u_toLight[0] = -dx; U.u_toLight[1] = -dy;
      const cam = ctx.camera;
      U.u_camera[0] = cam ? Math.floor(cam.x) : 0; U.u_camera[1] = cam ? Math.floor(cam.y) : 0;
      // shadows
      const len = num(sun.shadowLength, 90 * UK);
      const fade = sun.farFade || DEFAULT_FADE;
      U.u_shadow[0] = len; U.u_shadow[1] = num(sun.bias, 0.012); U.u_shadow[2] = num(sun.slack, 0.75);
      U.u_shadow[3] = Math.max(0, num(sun.softness, 0.5));
      U.u_range[0] = num(sun.maxDist, 48 * UK); U.u_range[1] = num(sun.casterMin, 0.24);
      // rigid background: receivers behind the play plane take NO depth shadow (the first background band must get
      // exactly 0): a shadow cast by the play plane onto a background layer slides across it at the play plane's
      // speed. The caps keep an env override from re-introducing it.
      U.u_range[2] = Math.min(num(fade[0], DEFAULT_FADE[0]), FADE_CAP0); U.u_range[3] = Math.min(Math.max(num(fade[1], DEFAULT_FADE[1]), U.u_range[2] + 1e-3), FADE_CAP1);
      U.u_clampZ = num(sun.casterClamp, D.Z.HERO);
      U.u_strength = len > 0 ? Math.min(1, Math.max(0, num(sun.shadowStrength, 1))) : 0;
      // play-plane cast shadow
      const castOn = cast.enabled !== false && !!ctx.gAlbedo;
      const soak = cast.soak || DEFAULT_SOAK;
      U.u_cast[0] = castOn ? Math.min(CAST_TAPS * DIL, Math.max(0, num(cast.dist, 160 * UK))) : 0;
      U.u_cast[1] = Math.min(1, Math.max(0, num(cast.floor, 0.2)));
      U.u_cast[2] = Math.max(0, num(cast.spread, 0.06));
      U.u_cast[3] = Math.min(1, Math.max(0, num(ck.far, 0)));
      U.u_soak[0] = Math.max(0, num(soak[0], 2.5)); U.u_soak[1] = Math.max(U.u_soak[0], num(soak[1], 6));
      const near = cast.near || DEFAULT_NEAR;
      U.u_castFar[0] = Math.min(1, Math.max(U.u_cast[1], num(cast.floorFar, 0.55)));
      U.u_castFar[1] = Math.max(0, num(near[0], 40 * UK)); U.u_castFar[2] = Math.max(U.u_castFar[1], num(near[1], 88 * UK));
      U.u_castTop = Math.max(0, Math.min(U.u_cast[0], num(cast.topDist, U.u_cast[0])));
      // form casters (occ OCC_CAST; cast.self false = every solid): how far they throw their shadow
      U.u_form[0] = Math.max(0, Math.min(U.u_cast[0], num(cast.casterDist, 48 * UK))); U.u_form[1] = cast.self === false ? 1 : 0;
      // (a casterDist set without a casterThrow is the length every form caster throws: the plain sweep)
      U.u_formRun = Math.max(0, num(cast.casterThrow, typeof cast.casterDist === 'number' ? 0 : CASTER_THROW));
      // movers (cast.actorDist): unset = no cap of their own
      U.u_actor = Math.max(0, num(cast.actorDist, 1e4));
      // cookie
      const scale = Math.max(4, num(ck.scale, 140 * UK));
      const coverage = Math.min(0.98, Math.max(0.02, num(ck.coverage, 0.55)));
      const fps = num(ck.fps, 12);
      const time = +ctx.time || 0;
      const t = fps > 0 ? Math.floor(time * fps) / fps : time;
      const wind = ck.wind || DEFAULT_WIND;
      const wl = Math.hypot(wind[0], wind[1]) || 1;
      const adv = (envDrift(env, num(ck.speed, 0)) * t) / scale;
      U.u_cookie[0] = 1 / scale; U.u_cookie[1] = Math.min(1, Math.max(0, num(ck.contrast, 0)));
      U.u_cookie[2] = 0.5 + (0.5 - coverage) * 0.55;                 // threshold on the noise sum
      U.u_cookie[3] = 0.004 + 0.03 * Math.max(0, num(ck.softness, 0.5));
      U.u_drift[0] = -(wind[0] / wl) * adv; U.u_drift[1] = -(wind[1] / wl) * adv;
      U.u_drift[2] = (wind[1] / wl) * adv * 0.6 + 11.3; U.u_drift[3] = -(wind[0] / wl) * adv * 0.45 + 4.7;
      // cloud shadow: its own threshold (the lit share is `coverage`), a half-tone band, and the drift in PX of the
      // play plane (continuous time: the shader moves the field by whole px, so nothing is stepped twice)
      const cloud = ck.kind === 'cloud';
      U.u_cloud[0] = cloud ? 1 : 0;
      if (cloud) {
        const px = envDrift(env, num(ck.speed, 0)) * time;
        U.u_cookie[2] = cloudThreshold(coverage);
        U.u_cloud[1] = Math.min(8, Math.max(0.25, num(ck.aspect, 1.5))); U.u_cloud[2] = Math.min(8, Math.max(0.25, num(ck.farAspect, 3)));
        U.u_cloud[3] = 0.03 * Math.max(0, num(ck.softness, 0.5));
        U.u_drift[0] = (wind[0] / wl) * px; U.u_drift[1] = (wind[1] / wl) * px;
        const cls = ctx.cls;
        if (cls) {
          U.u_clsScroll = cls.scroll; U.u_clsPar = cls.par; U.u_clsZ = cls.z; U.u_clsWorld = cls.world; U.u_clsSky = cls.sky; U.u_clsCount = cls.count;
        } else {
          CLS_SCROLL0[0] = U.u_camera[0] - 1; CLS_SCROLL0[1] = U.u_camera[1] - 1;
          U.u_clsScroll = CLS_SCROLL0; U.u_clsPar = CLS_PAR0; U.u_clsZ = CLS_Z0; U.u_clsWorld = 0; U.u_clsSky = -1; U.u_clsCount = 1;
        }
      }

      // the scene's world-space casters: dilate the mask toward the light when it or the direction changed
      const mapOn = !!mapTex && !!mapOcc;
      if (mapOn && mapOcc && (mapDirty || mapLX !== U.u_toLight[0] || mapLY !== U.u_toLight[1])) {
        mapDirty = false; dirtyN = 0; mapLX = U.u_toLight[0]; mapLY = U.u_toLight[1];
        UR.u_map.tex = mapTex;
        mapOcc.bind(); mapDilate.use(); mapDilate.set(UR); drawFullscreen(gl);
      } else if (mapOn && mapOcc && dirtyN > 0) {
        // a few rectangles changed: re-dilate each one grown by the dilation length (a solid reaches DIL px down-light)
        UR.u_map.tex = mapTex;
        mapOcc.bind(); mapDilate.use(); mapDilate.set(UR);
        gl.enable(gl.SCISSOR_TEST);
        for (let i = 0; i < dirtyN; i++) {
          const x0 = Math.max(0, dirty[i * 4] - DIL), y0 = Math.max(0, dirty[i * 4 + 1] - DIL);
          const x1 = Math.min(mapW, dirty[i * 4] + dirty[i * 4 + 2] + DIL), y1 = Math.min(mapH, dirty[i * 4 + 1] + dirty[i * 4 + 3] + DIL);
          if (x1 <= x0 || y1 <= y0) continue;
          gl.scissor(x0, y0, x1 - x0, y1 - y0);
          drawFullscreen(gl);
        }
        gl.disable(gl.SCISSOR_TEST);
        dirtyN = 0;
      }
      // map texel = buffer px + (camera − 1 − map origin): buffer px (1,1) is world px floor(camera)
      mapRect[0] = U.u_camera[0] - 1 - mapX; mapRect[1] = U.u_camera[1] - 1 - mapY;
      mapRect[2] = mapOn ? mapW - 1 : -1; mapRect[3] = mapOn ? mapH - 1 : -1;
      const rOcc = mapOn && mapOcc ? mapOcc.tex[0] : noMap;
      if (U.u_cast[0] > 0.5) {
        UD.u_gAlbedo.tex = ctx.gAlbedo; UD.u_gAux.tex = ctx.gAux; UD.u_mapOcc.tex = rOcc;
        occ.bind(); dilate.use(); dilate.set(UD); drawFullscreen(gl);
      }
      U.u_gAux.tex = ctx.gAux;
      U.u_map.tex = mapOn ? mapTex : noMap; U.u_mapOcc.tex = rOcc;
      target.bind();
      const p = program(ctx.quality || quality);
      p.use(); p.set(U);
      drawFullscreen(gl);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return target.tex[0];
    },
    /**
     * World-space casters of the scene: the play layer as an RG8 mask, one texel per world px, row 0 = top
     * (r = z byte, g = occluder opacity), whose texel (0,0) is world px (x, y). Call again after the layer was edited;
     * `null` = no map (everything is marched over the frame's G-buffer). The opacity bytes of the non-solid px of
     * `data` are rewritten in place first (markSlots: the slot mark, or 0); then the data is copied to the GPU and
     * the caller may reuse the array.
     * @param {Uint8Array|null} data w·h·2 bytes @param {number} [w] @param {number} [h] @param {number} [x] @param {number} [y]
     * @returns {boolean} true when the mask is in use
     */
    setCasterMap(data, w = 0, h = 0, x = 0, y = 0) {
      if (!data || !(w > 0 && h > 0) || w > maxTex || h > maxTex || data.length < w * h * 2) {
        if (mapTex) gl.deleteTexture(mapTex);
        if (mapOcc) mapOcc.dispose();
        mapTex = null; mapOcc = null; mapW = mapH = 0;
        return false;
      }
      markSlots(data, w, h, 0, 0, w, h, SLOT_R, SLOT_Z0, SLOT_Z1);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (!mapTex || !mapOcc || w !== mapW || h !== mapH) {
        if (mapTex) gl.deleteTexture(mapTex);
        if (mapOcc) mapOcc.dispose();
        mapTex = createTexture(gl, { width: w, height: h, data, ...RG });
        mapOcc = createTarget(gl, { width: w, height: h, attachments: [RG] });
        mapW = w; mapH = h;
      } else {
        gl.bindTexture(gl.TEXTURE_2D, mapTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RG, gl.UNSIGNED_BYTE, data);
      }
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      mapX = x | 0; mapY = y | 0; mapDirty = true;
      return true;
    },
    /**
     * Re-upload one rectangle of the caster map after `data` (the same w·h·2 array given to setCasterMap) was changed
     * in place, and re-dilate only around it. The slots are marked again as far as the change can reach (the
     * rectangle grown by slotReach), and that larger rectangle is what is uploaded.
     * @param {Uint8Array} data @param {number} w row length of `data` in texels (the map's width)
     * @param {number} x @param {number} y @param {number} rw @param {number} rh the rectangle, map texels
     * @returns {boolean} false when there is no caster map of that width (call setCasterMap instead)
     */
    updateCasterMap(data, w, x, y, rw, rh) {
      if (!mapTex || !mapOcc || w !== mapW || !data || data.length < mapW * mapH * 2) return false;
      if (Math.min(mapW, (x | 0) + (rw | 0)) <= Math.max(0, x | 0) || Math.min(mapH, (y | 0) + (rh | 0)) <= Math.max(0, y | 0)) return true;
      const x0 = Math.max(0, (x | 0) - SLOT_R), y0 = Math.max(0, (y | 0) - SLOT_R), x1 = Math.min(mapW, (x | 0) + (rw | 0) + SLOT_R), y1 = Math.min(mapH, (y | 0) + (rh | 0) + SLOT_R);
      markSlots(data, mapW, mapH, x0, y0, x1, y1, SLOT_R, SLOT_Z0, SLOT_Z1);
      gl.bindTexture(gl.TEXTURE_2D, mapTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, mapW); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0, y1 - y0, gl.RG, gl.UNSIGNED_BYTE, data);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.bindTexture(gl.TEXTURE_2D, null);
      if (dirtyN >= MAX_DIRTY) mapDirty = true;
      else { dirty[dirtyN * 4] = x0; dirty[dirtyN * 4 + 1] = y0; dirty[dirtyN * 4 + 2] = x1 - x0; dirty[dirtyN * 4 + 3] = y1 - y0; dirtyN++; }
      return true;
    },
    /** z byte that marks an object-owned solid in the caster map (see objZByte) */
    objZByte: OBJ,
    /** true while a caster map is in use (the casters are world-space) */
    get hasCasterMap() { return !!mapTex; },
    /** @param {'high'|'med'|'low'} q default quality when ctx.quality is absent (compiles the variant now) */
    setQuality(q) { quality = q in STEPS ? q : 'high'; program(quality); },
    /** Debug: the dilated play-plane solid mask of the last frame (r = solid within ${DIL} px toward the light, g = solid). */
    get occluderTexture() { return occ.tex[0]; },
    dispose() {
      target.dispose(); occ.dispose();
      if (mapTex) gl.deleteTexture(mapTex);
      if (mapOcc) mapOcc.dispose();
      gl.deleteTexture(noMap);
      gl.deleteProgram(dilate.program); gl.deleteProgram(mapDilate.program);
      for (const k in programs) gl.deleteProgram(programs[k].program);
    },
  };
}

const EMPTY = Object.freeze({});
const DEFAULT_SOAK = [2.5, 6], DEFAULT_NEAR = [40, 88];
const DEFAULT_DIR = [0.35, 0.94], DEFAULT_WIND = [1, 0.25];
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
