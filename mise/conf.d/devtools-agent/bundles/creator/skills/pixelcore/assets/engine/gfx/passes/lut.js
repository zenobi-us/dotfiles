// @ts-check
// Grade + palette snap pass and the debug views → `final` (RGBA8, BUF size).
// final.rgb = sRGB bytes for the screen; final.a = scroll class index / 255 (present.js).
// Shader maths: shaders/lut.glsl.js. LUT construction: palette.js.

import { createProgram, createTarget, createTexture, FULLSCREEN_VS } from '../gl.js';
import { GRADE_FS, DEBUG_FS, DEBUG_VIEWS, LIGHT_VIEW_STOPS, LIGHT_VIEW_TOP } from '../shaders/lut.glsl.js';
import { getPaletteLUT } from '../palette.js';

/**
 * @param {WebGL2RenderingContext} gl
 * @param {import('../gl.js').GLCaps} caps
 * @param {{ width: number, height: number }} size   BUF size
 */
export function createGradePass(gl, caps, size) {
  const W = size.width, H = size.height;
  // LINEAR so the present pass can do sharp-bilinear at non-integer scales; every exact read
  // uses texelFetch, which ignores the filter.
  const target = createTarget(gl, { width: W, height: H, attachments: [{ filter: gl.LINEAR }] });
  /** second target for capture(view) of a view that is not the one on screen */
  const scratch = createTarget(gl, { width: W, height: H, attachments: [{ filter: gl.LINEAR }] });

  const prog = createProgram(gl, FULLSCREEN_VS, GRADE_FS, 'grade');
  const L = prog.loc;
  gl.useProgram(prog.program);
  gl.uniform1i(L.u_hdr, 0);
  gl.uniform1i(L.u_bloom, 1);
  gl.uniform1i(L.u_aux, 2);
  gl.uniform1i(L.u_palA, 3);
  gl.uniform1i(L.u_palB, 4);
  gl.uniform1i(L.u_lutA, 5);
  gl.uniform1i(L.u_lutB, 6);
  gl.uniform1i(L.u_albedo, 7);
  gl.uniform2f(L.u_invBuf, 1 / W, 1 / H);

  const dbg = createProgram(gl, FULLSCREEN_VS, DEBUG_FS, 'debugview');
  const D = dbg.loc;
  gl.useProgram(dbg.program);
  gl.uniform1i(D.u_albedo, 0);
  gl.uniform1i(D.u_aux, 1);
  gl.uniform1i(D.u_tex, 2);
  gl.uniform2f(D.u_invBuf, 1 / W, 1 / H);

  // placeholders so no sampler is ever left without a texture
  const dummyLut = createTexture(gl, { width: 1, height: 1, depth: 1, data: new Uint8Array([0, 0, 0, 255]) });
  const dummyPal = createTexture(gl, { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 255]) });

  const opts = new Float32Array(4), gain1 = new Float32Array(1), post = new Float32Array(4), land = new Float32Array(4), lview = new Float32Array(4);

  /** @typedef {{ lut: WebGLTexture, pal: WebGLTexture, size: number, buildMs: number }} GpuPalette */
  /** @type {Map<any, GpuPalette|null>} */
  const cache = new Map();
  const warned = new Set();

  /**
   * GPU palette for a registered name or a colour array (built + uploaded once, then cached).
   * @param {string|ArrayLike<number>|null|undefined} palette
   * @returns {GpuPalette|null}
   */
  function resolve(palette) {
    if (palette === null || palette === undefined) return null;
    const hit = cache.get(palette);
    if (hit !== undefined) return hit;
    const built = getPaletteLUT(palette);
    if (!built) {
      // unknown name: not cached, so a palette registered later is picked up
      if (!warned.has(palette)) { warned.add(palette); console.warn(`[lut] palette "${String(palette)}" is not registered — passing colours through`); }
      return null;
    }
    const N = built.size;
    const gp = {
      lut: createTexture(gl, { width: N, height: N, depth: N, data: built.data }),
      pal: createTexture(gl, { width: 256, height: 1, data: built.palette }),
      size: N, buildMs: built.buildMs,
    };
    cache.set(palette, gp);
    gl.bindTexture(gl.TEXTURE_3D, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return gp;
  }

  function setClasses(loc, cls) {
    gl.uniform1fv(loc.u_clsZ, cls.z);
    gl.uniform1i(loc.u_clsWorld, cls.world);
    gl.uniform1i(loc.u_clsSky, cls.sky);
    gl.uniform1i(loc.u_clsCount, cls.count);
  }

  return {
    target, scratch,
    get texture() { return target.tex[0]; },
    resolve,
    /**
     * @param {WebGLTexture} hdr @param {WebGLTexture} bloom @param {WebGLTexture} gAux
     * @param {any} E resolved environment
     * @param {any} cls scroll classes (gbuffer.js)
     * @param {boolean} snap false → 'prelut' (grade only)
     * @param {import('../gl.js').Target} [out]
     * @param {WebGLTexture|null} [gAlbedo] material colours, for the share of the bloom that lands on surfaces
     *   (env.bloom.land; without it the bloom is a plain add everywhere)
     */
    render(hdr, bloom, gAux, E, cls, snap, out = target, gAlbedo = null) {
      const pa = snap ? resolve(E.palette) : null;
      const pb = pa && E.opts[1] > 0 ? resolve(E.paletteB) : null;
      out.bind();
      gl.disable(gl.BLEND);
      gl.useProgram(prog.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hdr);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bloom);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, gAux);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, pa ? pa.pal : dummyPal);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, pb ? pb.pal : dummyPal);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_3D, pa ? pa.lut : dummyLut);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_3D, pb ? pb.lut : dummyLut);
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, gAlbedo || dummyPal);
      land[0] = gAlbedo && E.land ? E.land[0] : 0; land[1] = E.land ? E.land[1] : 0; land[2] = E.land ? E.land[2] : 0;
      gl.uniform4fv(L.u_land, land);
      gl.uniform4fv(L.u_grade, E.grade);
      gl.uniform3fv(L.u_tint, E.tint);
      opts[0] = E.opts[0]; opts[1] = E.opts[1]; opts[2] = pa ? (pb ? 2 : 1) : 0; opts[3] = E.opts[3];
      gl.uniform4fv(L.u_opts, opts);
      // bloom quantum, dither behind the play plane, flat framing band (renderer.js resolveEnv)
      const ep = E.post;
      post[0] = ep ? ep[0] : 0; post[1] = ep ? ep[1] : E.grade[3]; post[2] = E.frame ? E.frame[3] : 0;   // the framing band's z (0 = none)
      if (E.ctx && E.ctx.bloomQuantized) post[0] = 0;   // the bloom pass already resolved its levels (with hysteresis)
      post[3] = E.ptQ ? 1 : 0;     // hdr.a = point-lit flag (composite.glsl.js): no dither there
      gl.uniform4fv(L.u_post, post);
      gl.uniform2iv(L.u_clsAnchor, cls.anchor);
      setClasses(L, cls);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_3D, null);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_3D, null);
      return out.tex[0];
    },
    /**
     * Draw a debug view into `out`.
     * @param {keyof typeof DEBUG_VIEWS} view
     * @param {WebGLTexture} gAlbedo @param {WebGLTexture} gAux
     * @param {WebGLTexture} tex the inspected texture (ignored by the G-buffer views)
     * @param {any} cls scroll classes
     * @param {number} [gain]
     * @param {import('../gl.js').Target} [out]
     */
    renderDebug(view, gAlbedo, gAux, tex, cls, gain = 1, out = target) {
      out.bind();
      gl.disable(gl.BLEND);
      gl.useProgram(dbg.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gAlbedo);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gAux);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(D.u_view, DEBUG_VIEWS[view] || DEBUG_VIEWS.linear);
      gain1[0] = gain;
      gl.uniform1fv(D.u_gain, gain1);
      lview[0] = 1; lview[1] = LIGHT_VIEW_STOPS; lview[2] = LIGHT_VIEW_TOP;
      gl.uniform4fv(D.u_lview, lview);
      setClasses(D, cls);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return out.tex[0];
    },
    dispose() {
      target.dispose();
      scratch.dispose();
      gl.deleteProgram(prog.program);
      gl.deleteProgram(dbg.program);
      gl.deleteTexture(dummyLut);
      gl.deleteTexture(dummyPal);
      for (const gp of cache.values()) if (gp) { gl.deleteTexture(gp.lut); gl.deleteTexture(gp.pal); }
      cache.clear();
    },
  };
}
