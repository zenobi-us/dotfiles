// @ts-check
// Scene extract pass → ctx.scene for the GI pass.
//
//   scene.rgb = albedo_linear · emissive(0..4) · env.gi.emissiveGain   for play-range pixels
//               (background emitters, z > WALL, × env.gi.bgGain; framing foreground and sky emit nothing)
//             + injected point lights (r.addLight) drawn as small HDR discs
//   scene.a   = occluder opacity (gAlbedo.a) for play-range pixels; -1 marks an emitter on a
//               background layer (emits without absorbing, GI pass); else 0
//
// The pass works at any size: with a guard band the renderer creates a second instance of
// (BUF + 2g)² fed by gbuffer.renderWide() and fills the BUF-sized scene with copyFrom().
//
// Point-light convention: a light {color, intensity, radius} is injected as a disc of radius
//   a = clamp(radius · 0.04, 1.5, 4) px   with radiance   color · intensity · lightGain · radius / a
// so the fluence a 2D light transport produces at distance d ≈ color · intensity · lightGain ·
// radius / (π d): roughly `intensity` at d ≈ radius/9 and a 1/d tail (lightGain = env.gi.lightGain,
// default 0.35). A SOFT light (addLight `soft`) is a disc of radius clamp(radius · 0.3, 4, 32) whose radiance falls to
// the rim ((1 − ρ²)², same flux); a light's `gi` (0..1, default 1) scales what it injects (0 = none: a flash that must
// not swing the whole room's bounce). Lights outside the buffer are clamped to its border and dimmed by their distance
// falloff so they fade in instead of popping. The un-clamped list is exposed as ctx.lights
// (buffer px) for analytic fallbacks.

import { createProgram, createTarget, hdrFormat, FULLSCREEN_VS } from '../gl.js';
import { EXTRACT_FS, LIGHT_VS, LIGHT_FS } from '../shaders/extract.glsl.js';

export const MAX_LIGHTS = 256;
const LIGHT_FLOATS = 7;   // x, y, disc radius, soft (1 / 0), r, g, b

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number }} size   BUF size
 */
export function createExtractPass(gl, caps, size) {
  const W = size.width, H = size.height;
  const target = createTarget(gl, { width: W, height: H, attachments: [{ ...hdrFormat(gl, caps), filter: gl.NEAREST }] });
  const prog = createProgram(gl, FULLSCREEN_VS, EXTRACT_FS, 'extract');
  gl.useProgram(prog.program);
  gl.uniform1i(prog.loc.u_albedo, 0);
  gl.uniform1i(prog.loc.u_aux, 1);
  const lightProg = createProgram(gl, LIGHT_VS, LIGHT_FS, 'extract.light');
  gl.useProgram(lightProg.program);
  gl.uniform2f(lightProg.loc.u_bufSize, W, H);

  const data = new Float32Array(MAX_LIGHTS * LIGHT_FLOATS);
  const DRAW0 = [gl.COLOR_ATTACHMENT0];
  let lastLights = 0;
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.STREAM_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, LIGHT_FLOATS * 4, 0);
  gl.vertexAttribDivisor(0, 1);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, LIGHT_FLOATS * 4, 16);
  gl.vertexAttribDivisor(1, 1);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  return {
    target,
    get texture() { return target.tex[0]; },
    /**
     * @param {WebGLTexture} gAlbedo @param {WebGLTexture} gAux
     * @param {any} E resolved environment
     * @param {Array<{ x: number, y: number, color: Float32Array, intensity: number, radius: number }>} lights  buffer px
     * @param {number} count number of valid entries in `lights`
     * @param {number} [off] added to every light position (guard band: buffer px → this target's px)
     * @returns {number} draw calls
     */
    render(gAlbedo, gAux, E, lights, count, off = 0) {
      lastLights = 0;
      target.bind();
      gl.disable(gl.BLEND);
      gl.useProgram(prog.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gAlbedo);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gAux);
      gl.uniform2fv(prog.loc.u_gain, E.gain);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (count <= 0) return 1;

      let n = 0;
      for (let i = 0; i < count && n < MAX_LIGHTS; i++) {
        const l = lights[i];
        if (!(l.intensity > 0) || !(l.radius > 0)) continue;
        // l.gi: the light's own share of the GI (renderer.addLight `gi`, 1 = default, 0 = the analytic term only)
        const gs = /** @type {any} */ (l).gi;
        if (gs !== undefined && !(gs > 0)) continue;
        // a soft light spreads its GI disc over ~30 % of its radius with a radiance that falls to the rim: the same
        // flux, a far lower peak and no step at the disc's edge (a uniform 4–12 px disc read as a hot dot on the wall)
        const soft = !!(/** @type {any} */ (l).soft);
        const a = soft ? Math.min(32, Math.max(4, l.radius * 0.3)) : Math.min(4, Math.max(1.5, l.radius * 0.04));
        let x = l.x + off, y = l.y + off, k = l.intensity * E.lightGain * l.radius / a * (gs === undefined ? 1 : gs);
        // clamp off-buffer lights to the border, dimmed by their falloff
        const cx = Math.min(W - 1 - a, Math.max(a + 1, x)), cy = Math.min(H - 1 - a, Math.max(a + 1, y));
        if (cx !== x || cy !== y) {
          const f = 1 - Math.sqrt((cx - x) * (cx - x) + (cy - y) * (cy - y)) / l.radius;
          if (f <= 0) continue;
          k *= f * f; x = cx; y = cy;
        }
        const o = n * LIGHT_FLOATS;
        data[o] = x; data[o + 1] = y; data[o + 2] = a; data[o + 3] = soft ? 1 : 0;
        data[o + 4] = l.color[0] * k; data[o + 5] = l.color[1] * k; data[o + 6] = l.color[2] * k;
        n++;
      }
      lastLights = n;
      if (n === 0) return 1;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.colorMask(true, true, true, false);
      gl.useProgram(lightProg.program);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * LIGHT_FLOATS);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.bindVertexArray(null);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.BLEND);
      return 2;
    },
    /** light discs drawn by the last render() (0 = no injected light reaches this target) */
    get lightsDrawn() { return lastLights; },
    /**
     * Fill this target with the centre of a wider scene (same format): pixel (g, g) of `src`
     * becomes pixel (0, 0). Used instead of render() when the guard-band scene exists.
     * @param {import('../gl.js').Target} src @param {number} g
     */
    copyFrom(src, g) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fbo);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target.fbo);
      gl.drawBuffers(DRAW0);
      gl.blitFramebuffer(g, g, g + W, g + H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    },
    dispose() {
      target.dispose();
      gl.deleteProgram(prog.program);
      gl.deleteProgram(lightProg.program);
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(vbo);
    },
  };
}
