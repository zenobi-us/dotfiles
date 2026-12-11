// @ts-check
// Grade + palette snap and the debug-view shader. Both write `final`:
//   rgb = sRGB bytes shown on screen, a = scroll class index / 255 (see common.glsl.js).
//
// Grade, in order: hdr + bloom → × exposure × tint → soft shoulder (identity below `shoulder`,
// asymptotic to 1 above; shoulder ≥ 1 = hard clip) → sRGB encode → contrast about 0.5 →
// saturation → PALETTE SNAP.
//
// Snap: the LUT cell gives the nearest palette entry i1, its dither partner i2 and t ∈ [0,0.5]
// (position between them). The partner is chosen where  p(t) > bayer4(layerPixel)  with
//   p(t) = max(0, 0.5 - (0.5 - t) / dither)
// so `grade.dither` is the WIDTH of the dithered transition between two palette colours:
// 0 = hard nearest-colour edges, 0.15 = a narrow checkered seam, 1 = a full ordered gradient.
// The Bayer pattern is anchored to the pixel's own layer (world px on the play plane), so it
// scrolls with the art and never crawls. Two palettes cross-fade with env.paletteMix.
//
// Further rules:
//   * env.bloom.quant > 0: the bloom add is resolved to two flat levels (1× and 2× quant, linear)
//     before it is added, so an emissive gets a tight flat halo instead of a soft gradient that the
//     snap turns into dithered rings;
//   * env.bloom.land (0.85): the share of the glow that LANDS on a surface pixel as light on its material
//     (bloom × albedo × env.bloom.landGain, at most landMax × the plain add) instead of a veil added over it. A plain add
//     over a dark wall is one flat colour that hides the wall's texture, and a warm glow over a cool wall sums to a grey
//     the palette snaps to a grey or violet ramp: the "soap-bubble" disc round a small lamp or a bright window. Landed,
//     the bricks round the lamp brighten in the wall's own hue × the lamp's, the joints stay dark, so it reads as
//     light on the wall. Sky pixels, emissive pixels and empty pixels keep the plain add (glow in the air, glow on the
//     emitter). 0 = a plain add everywhere;
//   * env.grade.ditherFar: dither width for pixels BEHIND the play plane (z > WALL + 0.02, sky
//     included). 0 = far layers and haze resolve to flat tones with hard edges;
//   * the framing band (z < Z_FRAME, with env.frame set) takes no bloom and no dither: it stays one flat tone
//     (composite.glsl.js writes env.frame there).
//   * surfaces lit by an analytic point light (hdr.a = 1, written by the composite) are not dithered — a lit surface
//     would stipple between two palette entries. Only when the renderer says hdr.a carries the flag (u_post.w; debug
//     textures pass 0).
//   * env.dof (u_grade[1]; off by default): depth of field on the PLAY BAND AND FOREGROUND only. Before the grade a px
//     mixes toward the mean of its 3 × 3 neighbours by strength × how far its depth lies outside focus ± range. Only
//     neighbours of the SAME scroll layer that are out of focus themselves are tapped, so a layer never bleeds over
//     another and a sharp silhouette stays crisp; the result is still snapped, so pixels stay 1 px. Never behind the
//     play plane: taps rejected at an occluder's edge would re-form as the layers scroll (softness there is baked).

import { HEADER, SRGB, BAYER, SCROLL_CLASS } from './common.glsl.js';

export const GRADE_FS = /* glsl */`${HEADER}
${SRGB}
${BAYER}
${SCROLL_CLASS}
uniform sampler2D u_hdr;
uniform sampler2D u_bloom;
uniform sampler2D u_aux;
uniform sampler2D u_albedo;  // material colour (sRGB) for the landed share of the bloom
uniform vec4 u_land;         // x = landed share of the bloom on surfaces, y = gain on albedo, z = cap (× plain add)
uniform sampler3D u_lutA;
uniform sampler3D u_lutB;
uniform sampler2D u_palA;
uniform sampler2D u_palB;
uniform vec2 u_invBuf;
uniform vec4 u_grade[2];     // [0] exposure, contrast, saturation, dither · [1] env.dof: focus z, range, strength (0 = off), 1 / range
uniform vec3 u_tint;
uniform vec4 u_opts;         // shoulder, palette mix, snap (0/1/2 = off / A / A+B), bloom gain
uniform vec4 u_post;         // bloom quantum (0 = smooth), dither behind the play plane, framing band z (0 = none), hdr.a flags point light (0/1)
uniform ivec2 u_clsAnchor[MAX_CLS];
out vec4 o;

vec3 snap(sampler3D lut, sampler2D pal, vec3 s, float thr, float width) {
  int n = textureSize(lut, 0).x;
  vec4 e = texelFetch(lut, min(ivec3(s * float(n)), ivec3(n - 1)), 0);
  int i1 = int(e.r * 255.0 + 0.5), i2 = int(e.g * 255.0 + 0.5);
  float t = e.b * 0.5;                                    // 0 .. 0.5
  float p = width > 0.0 ? max(0.0, 0.5 - (0.5 - t) / width) : 0.0;
  return texelFetch(pal, ivec2(p > thr ? i2 : i1, 0), 0).rgb;
}

// env.dof: how far out of focus a px of depth byte zb is, 0 … 1 (0 behind the play plane, on sky and empty px).
float dofW(float zb) {
  if (zb < 0.5 || zb > Z_BEHIND * 255.0) return 0.0;
  return clamp((abs(zb / 255.0 - u_grade[1].x) - u_grade[1].y) * u_grade[1].w, 0.0, 1.0);
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy * u_invBuf;
  float zb = floor(texelFetch(u_aux, px, 0).r * 255.0 + 0.5);
  bool frame = u_post.z > 0.0 && zb > 0.5 && zb < u_post.z * 255.0;
  vec3 bloom = textureLod(u_bloom, uv, 0.0).rgb * u_opts.w;
  if (u_post.x > 0.0) {                                   // two flat levels: ≥ ½ quant → quant, ≥ 1½ quant → 2 quant
    float bl = max(max(bloom.r, bloom.g), bloom.b);
    bloom *= bl > 1e-5 ? min(floor(bl / u_post.x + 0.5), 2.0) * u_post.x / bl : 0.0;
  }
  vec4 hdr = texelFetch(u_hdr, px, 0);                    // a = 1: lit by a point light (composite) → no dither
  if (u_post.w > 0.5 && hdr.a > 1.5) frame = true;        // a = 2: an UNLIT material px (fixed tone): no bloom, no dither
  if (u_grade[1].z > 0.0) {                               // env.dof (see the header)
    float w = dofW(zb);
    if (w > 0.0) {
      int c0 = scrollClass(zb);
      ivec2 hi = textureSize(u_hdr, 0) - 1;
      vec3 sum = hdr.rgb;
      float n = 1.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        if (i == 0 && j == 0) continue;
        ivec2 q = clamp(px + ivec2(i, j), ivec2(0), hi);
        float qz = floor(texelFetch(u_aux, q, 0).r * 255.0 + 0.5);
        if (dofW(qz) <= 0.0 || scrollClass(qz) != c0) continue;
        sum += texelFetch(u_hdr, q, 0).rgb; n += 1.0;
      }
      hdr.rgb = mix(hdr.rgb, sum / n, w * u_grade[1].z);
    }
  }
  if (u_land.x > 0.0 && zb > 0.5 && zb < 254.5) {
    vec4 ax = texelFetch(u_aux, px, 0);
    if (ax.g < 0.002) {                                   // a lit surface (not an emitter): the glow lands on its material
      vec3 alb = srgbToLinear(texelFetch(u_albedo, px, 0).rgb);
      bloom = mix(bloom, min(bloom * alb * u_land.y, bloom * u_land.z), u_land.x);
    }
  }
  vec3 c = hdr.rgb + (frame ? vec3(0.0) : bloom);
  c = max(c * u_grade[0].x * u_tint, vec3(0.0));
  float sh = u_opts.x;
  if (sh < 0.999) c = mix(c, sh + (1.0 - sh) * (1.0 - exp(-(c - sh) / (1.0 - sh))), step(vec3(sh), c));
  vec3 s = linearToSrgb(min(c, vec3(1.0)));
  s = (s - 0.5) * u_grade[0].y + 0.5;
  s = mix(vec3(luma(s)), s, u_grade[0].z);
  s = clamp(s, 0.0, 1.0);

  int cls = scrollClass(zb);
  if (u_opts.z > 0.5) {
    float thr = bayer4(px + u_clsAnchor[cls]);
    float width = frame || (u_post.w > 0.5 && hdr.a > 0.5) ? 0.0 : zb > Z_BEHIND * 255.0 ? u_post.y : u_grade[0].w;
    vec3 a = snap(u_lutA, u_palA, s, thr, width);
    if (u_opts.z > 1.5) a = mix(a, snap(u_lutB, u_palB, s, thr, width), u_opts.y);
    s = a;
  }
  o = vec4(s, float(cls) / 255.0);
}
`;

export const DEBUG_VIEWS = Object.freeze({
  albedo: 1, depth: 2, normal: 3, emissive: 4, occluder: 5, scene: 6, sun: 7, gi: 8, shafts: 9,
  linear: 10,   // any linear RGB texture (fog / hdr / bloom)
  lightHatch: 11,   // the light view: light × gain, clipped at 1, and a hatch over the clipped px whose density is the stop
  lightStops: 12,   // light in stops (log2), hue kept — never clips
  shadow: 13,       // the sun pass's SHADOW TERM alone (its G channel: 1 = unshadowed), without the cloud cookie
  material: 14,     // gMat ids: 0 = dark grey, every other id its own flat hue (gfx/material.js)
  occlusion: 15,    // gMat ao: white = open, darker = deeper in baked contact / crevice occlusion
});

/** Light view: stops from black to white, and the light (log2) shown white — 9 stops, white at 8 (light 1 ≈ 0.67 grey). */
export const LIGHT_VIEW_STOPS = 9, LIGHT_VIEW_TOP = 3;

/** Debug views of the pipeline's intermediate textures, written to `final` like the grade pass. */
export const DEBUG_FS = /* glsl */`${HEADER}
${SRGB}
${SCROLL_CLASS}
uniform sampler2D u_albedo;
uniform sampler2D u_aux;
uniform sampler2D u_tex;     // the texture being inspected (scene / sun / gi / shafts / linear)
uniform vec2 u_invBuf;
uniform int u_view;
uniform float u_gain;
uniform vec4 u_lview;        // lightStops view: x unused, y = stops black → white, z = log2 of the light shown white
out vec4 o;
vec3 tone(vec3 c) { return linearToSrgb(c / (1.0 + c)); }   // Reinhard, so HDR values stay readable
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy * u_invBuf;
  vec4 alb = texelFetch(u_albedo, px, 0);
  vec4 aux = texelFetch(u_aux, px, 0);
  float zb = floor(aux.r * 255.0 + 0.5);
  vec4 t = textureLod(u_tex, uv, 0.0);
  vec3 c;
  if (u_view == 1) c = alb.rgb;
  else if (u_view == 2) c = zb < 0.5 ? vec3(0.4, 0.0, 0.4) : vec3(1.0 - aux.r);                 // near = white
  else if (u_view == 3) c = vec3(aux.b, aux.a, 0.5);                                            // flat = grey
  else if (u_view == 4) c = alb.rgb * min(aux.g * 4.0, 1.0) + vec3(aux.g > 0.0 ? 0.0 : 0.02);
  else if (u_view == 5) c = mix(alb.rgb * 0.2, vec3(1.0), alb.a);                               // occluders white
  else if (u_view == 6) c = mix(tone(t.rgb * u_gain), vec3(0.10, 0.16, 0.36), t.a * 0.7);       // occluders blue
  else if (u_view == 7) c = vec3(t.r);                                                          // sun visibility (shadow × cookie)
  else if (u_view == 13) c = vec3(t.g);                                                         // the shadow term alone
  else if (u_view == 14) {
    float id = floor(t.r * 255.0 + 0.5);
    c = zb < 0.5 ? vec3(0.0) : id < 0.5 ? vec3(0.12) : 0.55 + 0.45 * cos(6.2831853 * (id * 0.381966 + vec3(0.0, 0.33, 0.67)));
  }
  else if (u_view == 15) c = zb < 0.5 ? vec3(0.4, 0.0, 0.4) : vec3(1.0 - t.g);
  else if (u_view == 8) c = tone(t.rgb * u_gain);
  else if (u_view == 9) c = tone(t.rgb * u_gain);
  else if (u_view == 11) {
    // the light view: light × u_gain (the renderer passes 0.5: light 2 = white); ABOVE white a diagonal hatch whose
    // density is the stop: 1 line in 4 for light 2–4, 2 in 4 for 4–8, 3 in 4 for 8 and more. A pool brighter than 2
    // shows its shape as hatch bands instead of a flat white floor.
    vec3 x = max(t.rgb * u_gain, vec3(0.0));
    c = linearToSrgb(min(x, vec3(1.0)));
    float m = max(max(x.r, x.g), x.b);
    if (m >= 1.0) {
      float k = min(floor(log2(m)), 2.0);
      if (float((px.x + px.y) & 3) <= k) c *= 0.72;
    }
  }
  else if (u_view == 12) {
    // 'lightstops': light in STOPS, never clips. Every doubling is one equal step of grey (u_lview.y stops from black to
    // white, white at light 2^u_lview.z), hue kept: light 1 ≈ 0.67, 2 ≈ 0.78, 4 ≈ 0.89, 8 = white, 1/8 ≈ 0.33.
    vec3 x = max(t.rgb, vec3(0.0));
    float m = max(max(x.r, x.g), x.b);
    float v = clamp((log2(max(luma(x), 1.0e-6)) - u_lview.z) / u_lview.y + 1.0, 0.0, 1.0);
    c = m > 1.0e-6 ? v * linearToSrgb(x / m) : vec3(0.0);     // the hue as the eye reads it (sRGB), value in stops
  }
  else c = linearToSrgb(clamp(t.rgb * u_gain, 0.0, 1.0));
  o = vec4(c, float(scrollClass(zb)) / 255.0);
}
`;
