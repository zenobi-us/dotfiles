// @ts-check
// Present pass: crop the 1 px pad, upscale the W×H view to the canvas at
// the largest integer scale that fits (letterboxed), shift each scroll class by its camera
// remainder × scale, composite the UI layer on top. Falls back to a fractional (sharp-bilinear)
// scale when the canvas is smaller than the view. Also composes the capture image.
//
// Screen shake: render(..., shake) displaces the WORLD image by (dx, dy) internal
// pixels (snapped to device pixels at an integer scale). Texels pulled in from outside the buffer
// repeat its edge; the UI layer does not move; the capture image is never shaken.
//
// Punch-in: setZoom(k, cx, cy) shows the window of view / k px round (cx, cy) at k × the scale (whole k only: a CUT to
// a closer framing, never a move — a zoom that glides would resample every layer). Each scroll class keeps its own
// sub-pixel remainder at the new scale; the UI layer is not zoomed; the capture image shows the punch-in too.

import { createProgram, createTexture, FULLSCREEN_VS } from '../gl.js';
import { HEADER } from '../shaders/common.glsl.js';
import { MAX_CLS } from './gbuffer.js';

// * Sharp-bilinear upscale: at an integer scale every device pixel lands exactly on a texel
//   centre (pure nearest, perfectly crisp); at a non-integer scale texels blend only inside a
//   1-device-pixel band at their seams.
// * Per-layer sub-pixel scroll: final.a holds the pixel's scroll class (world plane, a parallax
//   layer, or the sky). Each class has its own camera remainder `frac[class]`; the shader looks
//   for the NEAREST class (classes are sorted near → far) whose shifted sample really is of that
//   class. The play plane therefore scrolls smoothly with the camera's fractional position while
//   every parallax layer scrolls smoothly at its own rate — no 1 px wobble of the background.
// * The UI layer is composited on top WITHOUT any shift or shake.
export const PRESENT_FS = /* glsl */`${HEADER}
#define MAX_CLS ${MAX_CLS}
uniform sampler2D u_final;     // BUF, RGBA8, LINEAR; a = scroll class / 255
uniform sampler2D u_ui;        // VIEW, RGBA8 premultiplied, LINEAR
uniform vec4 u_view;           // x, y of the view's top-left (device px, y down), scale, flip height (0 = no flip)
uniform vec2 u_bufSize;
uniform vec2 u_viewSize;
uniform vec2 u_frac[MAX_CLS];
uniform vec2 u_shake;          // displacement of the world image, view px
uniform vec3 u_zoom;           // punch-in: xy = view px of the window's top-left, z = whole factor (1 = off)
uniform int u_clsCount;
uniform int u_clsWorld;
out vec4 o;

vec2 sharp(vec2 t, float s) {
  vec2 seam = floor(t + 0.5);
  return seam + clamp((t - seam) * s, -0.5, 0.5);
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  if (u_view.w > 0.0) fc.y = u_view.w - fc.y;
  vec2 v = (fc - u_view.xy) / u_view.z;            // continuous view px, (0,0) = top-left
  // Where the world image is sampled. Device pixels the shake pulls in from outside the view show
  // what the view's outermost device pixel shows (the edge repeats; the pad row is not used for
  // this: at a scene boundary it lies outside the baked layers).
  float zs = u_view.z * u_zoom.z;                  // device px per px of the world image
  vec2 edge = vec2(0.5 / zs);
  vec2 vw = clamp(u_zoom.xy + (v - u_shake) / u_zoom.z, edge, u_viewSize - edge);
  ivec2 hi = ivec2(u_bufSize) - 1;
  // nearest class whose own shifted sample really is of that class
  vec2 hitTs = vec2(0.0), weakTs = vec2(0.0), worldTs = vec2(0.0);
  bool found = false, weak = false;
  for (int i = 0; i < MAX_CLS; i++) {
    if (i >= u_clsCount) break;
    vec2 ts = sharp(vw + u_frac[i], zs);
    int c = int(texelFetch(u_final, clamp(ivec2(floor(ts)) + 1, ivec2(0), hi), 0).a * 255.0 + 0.5);
    if (i == u_clsWorld) worldTs = ts;
    if (c == i) { hitTs = ts; found = true; break; }
    if (c > i) { weakTs = ts; weak = true; }              // class i is absent here: something farther shows
  }
  // Disocclusion (a farther layer's own sample is hidden behind a nearer one in the buffer):
  // show what lies beside the occluder's edge in the occluder's own frame — the sample of the
  // FARTHEST class that still saw through to something farther — instead of smearing the occluder.
  vec2 ts = found ? hitTs : weak ? weakTs : worldTs;
  vec3 col = textureLod(u_final, (ts + 1.0) / u_bufSize, 0.0).rgb;
  vec4 ui = textureLod(u_ui, sharp(v, u_view.z) / u_viewSize, 0.0);
  o = vec4(col * (1.0 - ui.a) + ui.rgb, 1.0);
}
`;

/**
 * @param {WebGL2RenderingContext} gl
 * @param {{ width: number, height: number }} view   VIEW size
 * @param {{ width: number, height: number }} buf    BUF size
 */
export function createPresentPass(gl, view, buf) {
  const prog = createProgram(gl, FULLSCREEN_VS, PRESENT_FS, 'present');
  const L = prog.loc;
  gl.useProgram(prog.program);
  gl.uniform1i(L.u_final, 0);
  gl.uniform1i(L.u_ui, 1);
  gl.uniform2f(L.u_bufSize, buf.width, buf.height);
  gl.uniform2f(L.u_viewSize, view.width, view.height);
  const noUi = createTexture(gl, { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 0]) });
  const frac = new Float32Array(MAX_CLS * 2);
  const zero = new Float32Array(MAX_CLS * 2);
  const view4 = new Float32Array(4);
  const shake2 = new Float32Array(2);
  /** punch-in: view px of the window's top-left (x, y) and the whole factor k (1 = off) */
  const zoom3 = new Float32Array([0, 0, 1]);

  /** Where the view sits on the canvas (device px, y down). Updated by render(). */
  const layout = { scale: 1, x: 0, y: 0, w: view.width, h: view.height, canvasW: 0, canvasH: 0, integer: true };

  function draw(finalTex, uiTex, cls, fracs, x, y, scale, flipH, sx, sy) {
    gl.disable(gl.BLEND);
    gl.useProgram(prog.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, finalTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, uiTex || noUi);
    view4[0] = x; view4[1] = y; view4[2] = scale; view4[3] = flipH;
    gl.uniform4fv(L.u_view, view4);
    gl.uniform2fv(L.u_frac, fracs);
    shake2[0] = sx; shake2[1] = sy;
    gl.uniform2fv(L.u_shake, shake2);
    gl.uniform3fv(L.u_zoom, zoom3);
    gl.uniform1i(L.u_clsCount, cls.count);
    gl.uniform1i(L.u_clsWorld, cls.world);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    layout,
    /** The punch-in as set: [window x, window y (view px), k]. */
    zoom: zoom3,
    /**
     * Punch-in: show the view / k window centred on (cx, cy) view px at k × the scale. Whole k (1 … 8; 1 = off); the
     * window is held inside the view and on whole px. A cut, not a move: set it on the frame the shot changes.
     * @param {number} k @param {number} [cx] @param {number} [cy]
     */
    setZoom(k, cx = view.width / 2, cy = view.height / 2) {
      const z = Math.min(8, Math.max(1, Math.round(+k || 1))), w = view.width / z, h = view.height / z;
      zoom3[2] = z;
      zoom3[0] = z > 1 ? Math.min(Math.floor(view.width - w), Math.max(0, Math.round(cx - w / 2))) : 0;
      zoom3[1] = z > 1 ? Math.min(Math.floor(view.height - h), Math.max(0, Math.round(cy - h / 2))) : 0;
    },
    /**
     * Draw to the canvas.
     * @param {WebGLTexture} finalTex @param {WebGLTexture|null} uiTex
     * @param {any} cls scroll classes (gbuffer.js) with per-class camera remainders
     * @param {number} canvasW drawing-buffer size @param {number} canvasH
     * @param {number} forcedScale 0 = automatic
     * @param {Float32Array} letterbox rgba 0..1
     * @param {boolean} subpixel apply the camera remainders
     * @param {Float32Array} [shake] displacement of the world image in view px (dx, dy)
     */
    render(finalTex, uiTex, cls, canvasW, canvasH, forcedScale, letterbox, subpixel, shake) {
      let scale = forcedScale > 0 ? forcedScale : Math.floor(Math.min(canvasW / view.width, canvasH / view.height));
      if (scale < 1) scale = Math.min(canvasW / view.width, canvasH / view.height);   // tiny window: fractional
      const integer = Number.isInteger(scale);
      const w = Math.round(view.width * scale), h = Math.round(view.height * scale);
      const x = Math.floor((canvasW - w) / 2), y = Math.floor((canvasH - h) / 2);
      layout.scale = scale; layout.x = x; layout.y = y; layout.w = w; layout.h = h;
      layout.canvasW = canvasW; layout.canvasH = canvasH; layout.integer = integer;

      // integer scale: snap each remainder to whole device pixels so the image stays crisp (× the punch-in factor)
      const zs = scale * zoom3[2];
      for (let i = 0; i < cls.count * 2; i++) {
        const f = subpixel ? cls.frac[i] : 0;
        frac[i] = integer ? Math.round(f * zs) / zs : f;
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvasW, canvasH);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearBufferfv(gl.COLOR, 0, letterbox);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.max(0, x), Math.max(0, canvasH - y - h), w, h);
      // shake in whole device pixels at an integer scale (the image stays crisp)
      let sx = shake ? shake[0] : 0, sy = shake ? shake[1] : 0;
      if (integer) { sx = Math.round(sx * scale) / scale; sy = Math.round(sy * scale) / scale; }
      draw(finalTex, uiTex, cls, frac, x, y, scale, canvasH, sx, sy);
      gl.disable(gl.SCISSOR_TEST);
    },
    /**
     * Compose `finalTex` (pad cropped, no sub-pixel shift) + UI into a VIEW-sized target whose
     * row 0 is the top row (used by renderer.capture()).
     * @param {WebGLTexture} finalTex @param {WebGLTexture|null} uiTex
     * @param {any} cls @param {import('../gl.js').Target} target
     */
    compose(finalTex, uiTex, cls, target) {
      target.bind();
      draw(finalTex, uiTex, cls, zero, 0, 0, 1, 0, 0, 0);
    },
    dispose() {
      gl.deleteProgram(prog.program);
      gl.deleteTexture(noUi);
    },
  };
}
