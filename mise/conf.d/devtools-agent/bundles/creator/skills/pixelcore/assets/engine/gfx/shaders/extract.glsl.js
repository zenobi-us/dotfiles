// @ts-check
// Scene extract: G-buffer → the 2D light scene consumed by the GI pass.
//   rgb = linear emitted radiance on the play plane
//   a   = occluder opacity 0..1 (gAlbedo.a of play-plane pixels);
//         -1 for an EMITTER ON A BACKGROUND LAYER (z beyond the play band): the GI pass lets it
//         emit without absorbing, so a glowing sign on a background layer does not shadow the play
//         plane behind it. An RGBA8 scene target clamps the -1 to 0.
// batch.js `emisGI`: a pixel whose occluder byte is 1 … 15 is a glow that keeps its own light
// level — it never occludes, and what it emits INTO THE LIGHT is albedo × (byte − 1) / 14 × 4 (0 = nothing),
// whatever its emissive byte says (that one still drives the composite and the bloom). An emissive byte of 0
// (an outline pixel, a glow switched off) emits nothing either way.

import { HEADER, SRGB, DEPTH } from './common.glsl.js';

export const EXTRACT_FS = /* glsl */`${HEADER}
${SRGB}
${DEPTH}
uniform sampler2D u_albedo;
uniform sampler2D u_aux;
uniform vec2 u_gain;     // x = emissive gain on the play plane, y = gain of background emitters
out vec4 o;
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec4 alb = texelFetch(u_albedo, px, 0);
  vec4 aux = texelFetch(u_aux, px, 0);
  float zb = floor(aux.r * 255.0 + 0.5);
  float z = zb / 255.0;
  if (zb < 0.5 || zb > 254.5 || z < PLAY_Z_MIN) { o = vec4(0.0); return; }   // empty, sky, framing foreground
  // play range [FRONT-0.05, WALL]: full gain; behind it the gain falls to bgGain within 0.06 z
  float back = smoothstep(PLAY_Z_MAX + 0.005, PLAY_Z_MAX + 0.06, z);
  float emis = aux.g * 4.0;                                   // 255 → 4× albedo radiance
  float ob = floor(alb.a * 255.0 + 0.5);
  bool own = ob > 0.5 && ob < 15.5;                           // batch.js emisGI: its own light level, no occlusion
  if (own) emis = emis > 0.0 ? (ob - 1.0) * (4.0 / 14.0) : 0.0;
  vec3 rad = srgbToLinear(alb.rgb) * (emis * mix(u_gain.x, u_gain.y, back));
  float occ = z <= PLAY_Z_MAX + 0.02 ? (own ? 0.0 : alb.a) : (emis > 0.0 ? -1.0 : 0.0);
  o = vec4(rad, occ);
}
`;

/** Injected point lights: small HDR discs added to the scene radiance (occluder untouched). */
export const LIGHT_VS = /* glsl */`#version 300 es
precision highp float;
layout(location = 0) in vec4 a_light;   // x, y (buffer px), disc radius, 1 = soft (radiance falls off to the rim)
layout(location = 1) in vec3 a_rad;     // linear radiance
uniform vec2 u_bufSize;
flat out vec4 v_light;
flat out vec3 v_rad;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  vec2 pos = a_light.xy + c * (a_light.z + 1.0);
  v_light = a_light;
  v_rad = a_rad;
  gl_Position = vec4(pos / u_bufSize * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const LIGHT_FS = /* glsl */`${HEADER}
flat in vec4 v_light;
flat in vec3 v_rad;
out vec4 o;
void main() {
  vec2 q = gl_FragCoord.xy - v_light.xy;
  float r2 = dot(q, q) / (v_light.z * v_light.z);
  if (r2 > 1.0) discard;
  // soft: radiance (1 − ρ²)² × 3 (the same flux as the flat disc): no rim where the fluence would step
  float w = v_light.w > 0.5 ? 3.0 * (1.0 - r2) * (1.0 - r2) : 1.0;
  o = vec4(v_rad * w, 0.0);
}
`;
