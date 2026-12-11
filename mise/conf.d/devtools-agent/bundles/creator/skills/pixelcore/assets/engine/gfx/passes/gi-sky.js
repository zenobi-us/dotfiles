// @ts-check
// Sky map — the sky light of the play plane as a property of the SCENE.
//
// If every ray that left the buffer returned env.gi.sky, the sky light a play-plane pixel receives would depend on
// where the SCREEN ends — a wall scrolling out of view lets light in, and 1-12 % of the play plane's pixels change
// colour on a vertical camera move with nothing in the world changing. So that light is baked once per scene, in
// world space:
//   * the renderer renders the static scene (baked layers, no Batch, no emitters) at a short row of cameras along
//     the scene and asks the GI pass for its sky-only trace of each (pass.bakeSky: sky = 1, no bounce);
//   * add() blends those views into one scene-sized map with trapezoid weights — 1 in the middle of a view, a linear
//     ramp over the stretch it shares with its neighbour — so the map has no seam, every camera on the row shows
//     exactly its own trace, and each texel is a fixed function of its world position;
//   * finish() resolves the weighted sums into the RGBA8 map the GI pass samples (gi-glsl.js SKY_MAP_GLSL):
//       r = sqrt(openness)   openness = fluence under a sky of radiance 1 (the solid fill included)
//       g, b = direction towards that light, x 127 + 128      a = 1 where a view covered the texel
// The sky's colour and strength (env.gi.sky x the darkness scale) are applied when the map is read, so a light
// switching on or a change of darkness needs no new bake. A tile edit re-bakes the views around it (rect mode: begin() with
// a rectangle only clears, sums and resolves inside it).
//
//   const sky = createSkyMap(gl, caps, { width: 642, height: 362 });
//   sky.begin(x, y, w, h[, rect]);            world rectangle of the play layer; rect = [x, y, w, h] in map texels
//   sky.add(tex, dir, camX, camY, rx, ry);    one view: bakeSky() output, integer camera, ramp widths in px
//   sky.finish();                             → sky.texture / sky.map = { tex, x, y, w, h, rev }
//   sky.release();  sky.dispose();
// Memory: the map is w x h x 4 bytes (a 1920 x 360 scene: 2.8 MB); the RGBA16F sums exist only between begin() and
// finish(). Needs float render targets (createSkyMap returns an object whose `ok` is false without them).

import { createProgram, createTarget, drawFullscreen, FULLSCREEN_VS } from '../gl.js';

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/** one view into the sums: rgb = w · openness · (1, dir.x, dir.y), a = w */
const ADD_FS = /* glsl */`${HEAD}
uniform sampler2D u_tex;      // bakeSky fluence (r = openness), buffer size
uniform sampler2D u_dir;      // bakeSky direction (rg)
uniform ivec2 u_org;          // map texel of view px (0, 0)
uniform vec2 u_view;          // view size in px
uniform vec2 u_ramp;          // 1 / ramp width per axis (px)
uniform int u_pad;            // buffer px of view px 0
out vec4 o;
void main() {
  ivec2 v = ivec2(gl_FragCoord.xy) - u_org;
  vec2 c = vec2(v) + 0.5;
  vec2 e = min(c, u_view - c) * u_ramp;                       // 0 at the edge of the view, 1 inside the ramp
  float w = clamp(e.x, 0.0, 1.0) * clamp(e.y, 0.0, 1.0);
  float op = max(texelFetch(u_tex, v + u_pad, 0).r, 0.0);
  vec2 d = texelFetch(u_dir, v + u_pad, 0).rg;
  o = vec4(op, op * d.x, op * d.y, 1.0) * w;
}
`;

const RESOLVE_FS = /* glsl */`${HEAD}
uniform sampler2D u_acc;
out vec4 o;
void main() {
  vec4 a = texelFetch(u_acc, ivec2(gl_FragCoord.xy), 0);
  if (a.a <= 1.0e-6) { o = vec4(0.0, 128.0 / 255.0, 128.0 / 255.0, 0.0); return; }
  float op = a.r / a.a;
  vec2 d = a.r > 1.0e-7 ? a.gb / a.r : vec2(0.0);
  float l = length(d);
  if (l > 1.0) d /= l;
  o = vec4(sqrt(clamp(op, 0.0, 1.0)), (d * 127.0 + 128.0) / 255.0, 1.0);
}
`;

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number }} size   buffer size (view + 2 · pad)
 * @param {{ pad?: number }} [opts]
 */
export function createSkyMap(gl, caps, size, opts = {}) {
  const PAD = opts.pad ?? 1;
  const VW = size.width - 2 * PAD, VH = size.height - 2 * PAD;
  const ok = !!caps.floatTargets;
  const max = Math.min(caps.maxTextureSize, 8192);
  /** @type {import('../gl.js').Program|null} */ let pAdd = null;
  /** @type {import('../gl.js').Program|null} */ let pRes = null;
  /** @type {import('../gl.js').Target|null} */ let map = null;
  /** @type {import('../gl.js').Target|null} */ let acc = null;
  const rect = new Int32Array(4);        // what begin() cleared: only that part is summed and resolved
  const F2 = new Float32Array(2), ZERO = new Float32Array(4);
  /** what the GI pass reads (ctx.skyMap): the texture and the world rectangle it covers; rev changes with every finish() */
  const info = { /** @type {WebGLTexture|null} */ tex: null, x: 0, y: 0, w: 0, h: 0, rev: 0 };
  let building = false;

  function programs() {
    if (pAdd) return;
    pAdd = createProgram(gl, FULLSCREEN_VS, ADD_FS, 'sky.add');
    pAdd.use();
    gl.uniform1i(pAdd.loc.u_tex, 0); gl.uniform1i(pAdd.loc.u_dir, 1);
    pRes = createProgram(gl, FULLSCREEN_VS, RESOLVE_FS, 'sky.resolve');
    pRes.use();
    gl.uniform1i(pRes.loc.u_acc, 0);
  }

  return {
    /** false without float render targets: nothing is built and `map` stays null */ ok,
    /** the finished map for the GI pass, or null while there is none */
    get map() { return info.tex ? info : null; },
    get building() { return building; },
    /** bytes of GPU storage held right now */
    get bytes() { return (map ? map.width * map.height * 4 : 0) + (acc ? acc.width * acc.height * 8 : 0); },

    /**
     * Start a bake over the world rectangle (x, y, w, h) of the play layer. With `r` = [x, y, w, h] in map texels the
     * existing map is kept and only that rectangle is rebuilt (a tile edit). `keep` = the map of the same scene is
     * being built again (another tier): the old picture stays in use until finish(). @returns {boolean} false: cannot bake
     * @param {number} x @param {number} y @param {number} w @param {number} h @param {ArrayLike<number>|null} [r] @param {boolean} [keep]
     */
    begin(x, y, w, h, r, keep) {
      if (!ok || !(w > 0 && h > 0) || w > max || h > max) return false;
      programs();
      const same = !!map && map.width === w && map.height === h && info.x === x && info.y === y;
      const partial = !!r && same && !!info.tex;
      if (!partial) {
        if (map && (map.width !== w || map.height !== h)) { map.dispose(); map = null; }
        if (!map) map = createTarget(gl, { width: w, height: h, attachments: [{}] });
        if (!(keep && same)) info.tex = null;               // the old picture belongs to another scene
        info.x = x; info.y = y; info.w = w; info.h = h;
        rect[0] = 0; rect[1] = 0; rect[2] = w; rect[3] = h;
      } else {
        const rr = /** @type {ArrayLike<number>} */ (r);
        const x0 = Math.max(0, Math.floor(rr[0])), y0 = Math.max(0, Math.floor(rr[1]));
        rect[0] = x0; rect[1] = y0;
        rect[2] = Math.max(0, Math.min(w, Math.ceil(rr[0] + rr[2])) - x0); rect[3] = Math.max(0, Math.min(h, Math.ceil(rr[1] + rr[3])) - y0);
      }
      if (acc && (acc.width !== w || acc.height !== h)) { acc.dispose(); acc = null; }
      if (!acc) acc = createTarget(gl, { width: w, height: h, attachments: [{ internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT }] });
      acc.bind();
      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(rect[0], rect[1], rect[2], rect[3]);
      gl.clearBufferfv(gl.COLOR, 0, ZERO);
      gl.disable(gl.SCISSOR_TEST);
      building = true;
      return true;
    },

    /**
     * Add one view. @param {WebGLTexture} tex @param {WebGLTexture} dir  bakeSky() output (buffer size)
     * @param {number} camX @param {number} camY  integer camera of that view (world px of view px 0, 0)
     * @param {number} rx @param {number} ry  ramp width per axis in px (the stretch shared with the next view)
     */
    add(tex, dir, camX, camY, rx, ry) {
      if (!building || !acc || !pAdd) return;
      const ox = camX - info.x, oy = camY - info.y;
      // the view on the map, cut to what is being rebuilt
      const x0 = Math.max(rect[0], ox), y0 = Math.max(rect[1], oy);
      const x1 = Math.min(rect[0] + rect[2], ox + VW), y1 = Math.min(rect[1] + rect[3], oy + VH);
      if (x1 <= x0 || y1 <= y0) return;
      acc.bind();
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, y0, x1 - x0, y1 - y0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      pAdd.use();
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dir);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2i(pAdd.loc.u_org, ox, oy);
      F2[0] = VW; F2[1] = VH; gl.uniform2fv(pAdd.loc.u_view, F2);
      F2[0] = 1 / Math.max(1, rx); F2[1] = 1 / Math.max(1, ry); gl.uniform2fv(pAdd.loc.u_ramp, F2);
      gl.uniform1i(pAdd.loc.u_pad, PAD);
      drawFullscreen(gl);
      gl.disable(gl.BLEND);
      gl.disable(gl.SCISSOR_TEST);
    },

    /** Resolve the sums into the map and drop them. */
    finish() {
      if (!building || !acc || !map || !pRes) { building = false; return; }
      map.bind();
      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(rect[0], rect[1], rect[2], rect[3]);
      pRes.use();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, acc.tex[0]);
      drawFullscreen(gl);
      gl.disable(gl.SCISSOR_TEST);
      acc.dispose(); acc = null;
      building = false;
      info.tex = map.tex[0];
      info.rev = (info.rev + 1) | 0;
    },

    /** Abandon a bake in progress (the map keeps what it had). */
    cancel() { if (acc) { acc.dispose(); acc = null; } building = false; },

    /** Free the map (a tier that does not use it, a scene without a play layer). */
    release() {
      if (acc) { acc.dispose(); acc = null; }
      if (map) { map.dispose(); map = null; }
      info.tex = null; info.w = 0; info.h = 0; building = false;
    },

    dispose() {
      if (acc) acc.dispose();
      if (map) map.dispose();
      acc = null; map = null; info.tex = null; building = false;
      if (pAdd) gl.deleteProgram(pAdd.program);
      if (pRes) gl.deleteProgram(pRes.program);
      pAdd = null; pRes = null;
    },
  };
}
