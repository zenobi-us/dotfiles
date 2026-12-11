// @ts-check
// Thin WebGL2 helpers shared by every gfx module. No state caching beyond what is here —
// passes bind what they need.
//
// SHADER DEFINES: setShaderDefines(gl, text) registers a block of `#define`s (the renderer's depth model, view size)
// that compileShader() inserts right after the `#version` line of every shader compiled for that context — so any
// pass, built-in or user-written, can use Z_FRONT, PLAY_Z_MIN, PARALLAX_OF(z), VIEW_W … (see depth.js, renderer.js).

/**
 * @typedef {Object} GLCaps
 * @property {boolean} floatTargets   RGBA16F renderable (EXT_color_buffer_float or half_float)
 * @property {boolean} floatLinear    linear filtering of float textures
 * @property {number}  maxTextureSize
 * @property {number}  maxDrawBuffers
 * @property {string}  renderer
 * @property {boolean} software       the renderer names a CPU rasteriser (SwiftShader, llvmpipe, WARP, …)
 * @property {any}     timerExt       EXT_disjoint_timer_query_webgl2 or null
 */

/**
 * Create a WebGL2 context configured for a low-res pixel pipeline.
 * @param {HTMLCanvasElement} canvas
 * @returns {{ gl: WebGL2RenderingContext, caps: GLCaps }}
 */
export function createContext(canvas) {
  const gl = /** @type {WebGL2RenderingContext|null} */ (canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false,
    premultipliedAlpha: false, preserveDrawingBuffer: false,
    powerPreference: 'high-performance', desynchronized: true,
  }));
  if (!gl) throw new Error('WebGL2 is required but not available');
  const extFloat = gl.getExtension('EXT_color_buffer_float');
  const extHalf = gl.getExtension('EXT_color_buffer_half_float');
  const extLinear = gl.getExtension('OES_texture_float_linear');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  /** @type {GLCaps} */
  const caps = {
    floatTargets: !!(extFloat || extHalf),
    floatLinear: !!extLinear,
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    maxDrawBuffers: gl.getParameter(gl.MAX_DRAW_BUFFERS),
    renderer: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER)),
    software: false,
    timerExt: gl.getExtension('EXT_disjoint_timer_query_webgl2'),
  };
  // a CPU rasteriser by its own name (SwiftShader, Mesa llvmpipe / softpipe, Microsoft's WARP "Basic Render Driver",
  // Apple's software renderer): AUTO quality starts on its floor there instead of measuring frames that take a
  // second each (renderer.js setAutoQuality / calibrate)
  caps.software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(caps.renderer);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
  trackMemory(gl);
  return { gl, caps };
}

// ---- GPU memory bookkeeping -------------------------------------------------------------------
// Every texture made by createTexture() and every depth renderbuffer of createTarget() is counted with its storage
// size; gl.deleteTexture / gl.deleteRenderbuffer of this context are wrapped once so a delete from anywhere takes it
// off again. gpuMemory(gl) is then the bytes of texture storage the engine holds — without hooking texImage2D from
// a test. Mip chains made with generateMipmap are not counted (about +33 % for the few targets that have one).
// gpuMemoryList(gl) is the same storage as an inventory: one row per size and format.
/** @type {WeakMap<object, { bytes: number, sizes: WeakMap<object, { b: number, k: string }>, kinds: Map<string, { n: number, bytes: number }> }>} */
const MEMORY = new WeakMap();
function trackMemory(/** @type {WebGL2RenderingContext} */ gl) {
  let m = MEMORY.get(gl);
  if (m) { m.bytes = 0; m.sizes = new WeakMap(); m.kinds.clear(); return m; }      // context restored: every object is gone
  const rec = m = { bytes: 0, sizes: new WeakMap(), kinds: new Map() };
  MEMORY.set(gl, rec);
  const wrap = (/** @type {'deleteTexture'|'deleteRenderbuffer'} */ name) => {
    const del = /** @type {any} */ (gl)[name].bind(gl);
    try {
      /** @type {any} */ (gl)[name] = (/** @type {any} */ o) => {
        if (o) {
          const e = rec.sizes.get(o);
          if (e) { rec.bytes -= e.b; rec.sizes.delete(o); const k = rec.kinds.get(e.k); if (k) { k.n--; k.bytes -= e.b; if (k.n <= 0) rec.kinds.delete(e.k); } }
        }
        del(o);
      };
    } catch { /* a frozen context object: deletes are then not seen and the figure only grows */ }
  };
  wrap('deleteTexture'); wrap('deleteRenderbuffer');
  return rec;
}
/** bytes per texel of the internal formats the engine uses (unknown formats count as 4) */
function texelBytes(/** @type {WebGL2RenderingContext} */ gl, /** @type {number} */ f) {
  switch (f) {
    case gl.RGBA16F: case gl.RGBA16UI: case gl.RGBA16I: return 8;
    case gl.RGBA32F: return 16;
    case gl.R8: return 1;
    case gl.RG8: case gl.R16F: return 2;
    case gl.RGB8: return 3;
    default: return 4;            // RGBA8, R11F_G11F_B10F, RG16F, R32F, DEPTH_COMPONENT24
  }
}
function countMemory(/** @type {WebGL2RenderingContext} */ gl, /** @type {object} */ obj, /** @type {number} */ bytes, /** @type {string} */ kind) {
  const m = MEMORY.get(gl) || trackMemory(gl);
  m.sizes.set(obj, { b: bytes, k: kind }); m.bytes += bytes;
  const k = m.kinds.get(kind);
  if (k) { k.n++; k.bytes += bytes; } else m.kinds.set(kind, { n: 1, bytes });
}
/** name of an internal format for the inventory */
function formatName(/** @type {WebGL2RenderingContext} */ gl, /** @type {number} */ f) {
  switch (f) {
    case gl.RGBA8: return 'RGBA8'; case gl.RGBA16F: return 'RGBA16F'; case gl.RGBA16UI: return 'RGBA16UI'; case gl.RG8: return 'RG8';
    case gl.R8: return 'R8'; case gl.RG16F: return 'RG16F'; case gl.R16F: return 'R16F'; case gl.RGBA32F: return 'RGBA32F';
    case gl.R11F_G11F_B10F: return 'R11F_G11F_B10F'; case gl.RGB8: return 'RGB8';
    default: return '0x' + f.toString(16);
  }
}
/** Bytes of texture and depth-buffer storage created through this module and not deleted yet. */
export function gpuMemory(/** @type {WebGL2RenderingContext} */ gl) {
  const m = MEMORY.get(gl);
  return m ? m.bytes : 0;
}
/**
 * The storage behind gpuMemory() as an inventory, largest first: one row per width × height (× depth) and format
 * (`kind`, e.g. "642x362 RGBA16F" or "706x426 depth"), with the number of live objects and their bytes. Tools only
 * (it allocates the list).
 * @returns {Array<{ kind: string, n: number, bytes: number }>}
 */
export function gpuMemoryList(/** @type {WebGL2RenderingContext} */ gl) {
  const m = MEMORY.get(gl), out = [];
  if (m) for (const [kind, v] of m.kinds) out.push({ kind, n: v.n, bytes: v.bytes });
  return out.sort((a, b) => b.bytes - a.bytes);
}

/** Vertex shader for a full-screen triangle. Provides `v_uv` in [0,1]. */
export const FULLSCREEN_VS = /* glsl */`#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * @typedef {Object} Program
 * @property {WebGLProgram} program
 * @property {Record<string, WebGLUniformLocation|null>} loc   uniform locations by name
 * @property {Record<string, number>} attr                     attribute locations by name
 * @property {() => void} use
 * @property {(values: Record<string, any>) => void} set       set uniforms by name (numbers, arrays, textures via {tex, unit})
 */

/**
 * Compile + link a program. Throws with annotated source on error.
 * Uniforms are introspected so `set({u_name: value})` picks the right gl.uniform* call.
 * Texture uniforms: pass `{ tex: WebGLTexture, unit: n, target?: gl.TEXTURE_2D }`.
 * @param {WebGL2RenderingContext} gl
 * @param {string} vsSource
 * @param {string} fsSource
 * @param {string} [name]
 * @returns {Program}
 */
export function createProgram(gl, vsSource, fsSource, name = 'program') {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource, name + '.vs');
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource, name + '.fs');
  const program = /** @type {WebGLProgram} */ (gl.createProgram());
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`[gl] link failed for ${name}: ${log}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  /** @type {Record<string, WebGLUniformLocation|null>} */
  const loc = {};
  /** @type {Record<string, (v: any) => void>} */
  const setters = {};
  const nUniforms = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < nUniforms; i++) {
    const info = gl.getActiveUniform(program, i);
    if (!info) continue;
    const base = info.name.replace(/\[0\]$/, '');
    const l = gl.getUniformLocation(program, info.name);
    loc[base] = l;
    setters[base] = makeSetter(gl, info.type, info.size, l);
  }
  /** @type {Record<string, number>} */
  const attr = {};
  const nAttr = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < nAttr; i++) {
    const info = gl.getActiveAttrib(program, i);
    if (info) attr[info.name] = gl.getAttribLocation(program, info.name);
  }
  return {
    program, loc, attr,
    use() { gl.useProgram(program); },
    set(values) {
      for (const k in values) {
        const s = setters[k];
        if (s) s(values[k]); // silently ignore uniforms optimised out by the compiler
      }
    },
  };
}

/** @type {WeakMap<object, string>} per-context `#define` block (setShaderDefines) */
const DEFINES = new WeakMap;

/**
 * Register the `#define` block every shader compiled for this context gets (inserted after `#version`).
 * The renderer calls it with its depth model's `glsl` + the view size before it creates any pass.
 * @param {WebGL2RenderingContext} gl @param {string} text
 */
export function setShaderDefines(gl, text) { DEFINES.set(gl, text || ''); }
/** @param {WebGL2RenderingContext} gl @returns {string} the registered block ('' when none) */
export function getShaderDefines(gl) { return DEFINES.get(gl) || ''; }

function compileShader(gl, type, source, name) {
  const sh = /** @type {WebGLShader} */ (gl.createShader(type));
  const defs = DEFINES.get(gl);
  if (defs) {
    const m = /^\s*#version[^\n]*\n/.exec(source);
    if (m) source = m[0] + defs + (defs.endsWith('\n') ? '' : '\n') + source.slice(m[0].length);
  }
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || '';
    const numbered = source.split('\n').map((l, i) => String(i + 1).padStart(4) + ': ' + l).join('\n');
    gl.deleteShader(sh);
    throw new Error(`[gl] compile failed for ${name}:\n${log}\n${numbered}`);
  }
  return sh;
}

function makeSetter(gl, type, size, l) {
  const arr = size > 1;
  switch (type) {
    case gl.FLOAT: return arr ? (v) => gl.uniform1fv(l, v) : (v) => gl.uniform1f(l, v);
    case gl.FLOAT_VEC2: return (v) => gl.uniform2fv(l, v);
    case gl.FLOAT_VEC3: return (v) => gl.uniform3fv(l, v);
    case gl.FLOAT_VEC4: return (v) => gl.uniform4fv(l, v);
    case gl.INT: case gl.BOOL: return arr ? (v) => gl.uniform1iv(l, v) : (v) => gl.uniform1i(l, v);
    case gl.INT_VEC2: case gl.BOOL_VEC2: return (v) => gl.uniform2iv(l, v);
    case gl.INT_VEC3: case gl.BOOL_VEC3: return (v) => gl.uniform3iv(l, v);
    case gl.INT_VEC4: case gl.BOOL_VEC4: return (v) => gl.uniform4iv(l, v);
    case gl.FLOAT_MAT2: return (v) => gl.uniformMatrix2fv(l, false, v);
    case gl.FLOAT_MAT3: return (v) => gl.uniformMatrix3fv(l, false, v);
    case gl.FLOAT_MAT4: return (v) => gl.uniformMatrix4fv(l, false, v);
    case gl.SAMPLER_2D: case gl.SAMPLER_3D: case gl.SAMPLER_2D_ARRAY:
    case gl.INT_SAMPLER_2D: case gl.UNSIGNED_INT_SAMPLER_2D: {
      const target = type === gl.SAMPLER_3D ? gl.TEXTURE_3D
        : type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
      return (v) => {
        // v = { tex, unit } or a bare unit number
        if (typeof v === 'number') { gl.uniform1i(l, v); return; }
        gl.activeTexture(gl.TEXTURE0 + v.unit);
        gl.bindTexture(v.target || target, v.tex);
        gl.uniform1i(l, v.unit);
      };
    }
    default: return () => { throw new Error('[gl] unsupported uniform type 0x' + type.toString(16)); };
  }
}

/**
 * @typedef {Object} TexOpts
 * @property {number} width
 * @property {number} height
 * @property {number} [depth]            >0 creates a TEXTURE_3D
 * @property {number} [internalFormat]   default gl.RGBA8
 * @property {number} [format]           default gl.RGBA
 * @property {number} [type]             default gl.UNSIGNED_BYTE
 * @property {number} [filter]           default gl.NEAREST
 * @property {number} [wrap]             default gl.CLAMP_TO_EDGE
 * @property {ArrayBufferView|null} [data]
 */

/**
 * Create a 2D (or 3D) texture with immutable-ish storage via texImage.
 * @param {WebGL2RenderingContext} gl
 * @param {TexOpts} o
 * @returns {WebGLTexture}
 */
export function createTexture(gl, o) {
  const tex = /** @type {WebGLTexture} */ (gl.createTexture());
  const target = o.depth ? gl.TEXTURE_3D : gl.TEXTURE_2D;
  const internalFormat = o.internalFormat ?? gl.RGBA8;
  const format = o.format ?? gl.RGBA;
  const type = o.type ?? gl.UNSIGNED_BYTE;
  const filter = o.filter ?? gl.NEAREST;
  const wrap = o.wrap ?? gl.CLAMP_TO_EDGE;
  gl.bindTexture(target, tex);
  if (o.depth) {
    gl.texImage3D(target, 0, internalFormat, o.width, o.height, o.depth, 0, format, type, /** @type {any} */ (o.data ?? null));
    gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrap);
  } else {
    gl.texImage2D(target, 0, internalFormat, o.width, o.height, 0, format, type, /** @type {any} */ (o.data ?? null));
  }
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
  countMemory(gl, tex, o.width * o.height * (o.depth || 1) * texelBytes(gl, internalFormat),
    `${o.width}x${o.height}${o.depth ? 'x' + o.depth : ''} ${formatName(gl, internalFormat)}`);
  return tex;
}

/**
 * @typedef {Object} Target
 * @property {WebGLFramebuffer} fbo
 * @property {WebGLTexture[]} tex        colour attachments
 * @property {WebGLRenderbuffer|null} depth
 * @property {number} width
 * @property {number} height
 * @property {() => void} bind           binds the FBO, sets viewport + drawBuffers
 * @property {() => void} dispose
 */

/**
 * Create a render target with 1..N colour attachments and optional depth.
 * @param {WebGL2RenderingContext} gl
 * @param {{ width:number, height:number, depth?:boolean,
 *           attachments?: Array<{internalFormat?:number, format?:number, type?:number, filter?:number, wrap?:number}> }} o
 * @returns {Target}
 */
export function createTarget(gl, o) {
  const attachments = o.attachments ?? [{}];
  const fbo = /** @type {WebGLFramebuffer} */ (gl.createFramebuffer());
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const tex = attachments.map((a, i) => {
    const t = createTexture(gl, { width: o.width, height: o.height, ...a });
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    return t;
  });
  /** @type {WebGLRenderbuffer|null} */
  let depth = null;
  if (o.depth) {
    depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, o.width, o.height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    if (depth) countMemory(gl, depth, o.width * o.height * 4, `${o.width}x${o.height} depth`);
  }
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('[gl] framebuffer incomplete: 0x' + status.toString(16));
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const drawBuffers = tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i);
  return {
    fbo, tex, depth, width: o.width, height: o.height,
    bind() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, o.width, o.height);
      gl.drawBuffers(drawBuffers);
    },
    dispose() {
      gl.deleteFramebuffer(fbo);
      tex.forEach((t) => gl.deleteTexture(t));
      if (depth) gl.deleteRenderbuffer(depth);
    },
  };
}

/** Bind the default framebuffer (the canvas). */
export function bindScreen(gl) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
}

/** Draw the full-screen triangle (use with FULLSCREEN_VS). Needs no VAO state. */
export function drawFullscreen(gl) {
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** Half-float type/format helpers for HDR targets with graceful fallback to RGBA8. */
export function hdrFormat(gl, caps) {
  return caps.floatTargets
    ? { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT }
    : { internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE };
}

/**
 * Simple GPU pass timer (EXT_disjoint_timer_query_webgl2). No-op when unsupported.
 * Usage: const t = createGpuTimer(gl, caps); t.begin('gi'); ...; t.end(); each frame t.poll() -> {gi: ms}
 * Query objects and their bookkeeping records are pooled: after the first few frames begin() /
 * end / poll create nothing (no WebGLQuery is created or deleted per frame).
 * Queries do not nest: a begin() while another query is open is ignored.
 */
export function createGpuTimer(gl, caps) {
  const MAX_PENDING = 64;
  const ext = caps.timerExt;
  /** @type {Record<string, number>} */
  const results = {};
  /** @type {WebGLQuery[]} */ const free = [];
  /** @type {Array<{ name: string, q: WebGLQuery|null }>} */ const pending = [];   // oldest first
  /** @type {Array<{ name: string, q: WebGLQuery|null }>} */ const records = [];   // spare records
  /** @type {WebGLQuery|null} */
  let active = null;
  return {
    results,
    /** queries waiting for their result / spare query objects (tests) */
    get pendingCount() { return pending.length; },
    get poolSize() { return free.length; },
    begin(name) {
      // results only arrive between tasks: a synchronous burst of frames (bench, calibrate) must
      // not pile up queries, so nothing new is issued while MAX_PENDING are outstanding
      if (!ext || active || pending.length >= MAX_PENDING) return;
      const q = free.length ? /** @type {WebGLQuery} */ (free.pop()) : gl.createQuery();
      if (!q) return;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      active = q;
      const r = records.length ? /** @type {{ name: string, q: WebGLQuery|null }} */ (records.pop()) : { name: '', q: null };
      r.name = name; r.q = q;
      pending.push(r);
    },
    end() {
      if (!ext || !active) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      active = null;
    },
    poll() {
      if (!ext || pending.length === 0) return results;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      let keep = 0;
      for (let i = 0; i < pending.length; i++) {
        const p = pending[i], q = /** @type {WebGLQuery} */ (p.q);
        if (q !== active && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
          if (!disjoint) results[p.name] = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          free.push(q);
          p.q = null;
          records.push(p);
        } else {
          pending[keep++] = p;
        }
      }
      pending.length = keep;
      return results;
    },
    /** Delete every query object (context teardown). */
    dispose() {
      if (active) { gl.endQuery(ext.TIME_ELAPSED_EXT); active = null; }
      for (const p of pending) if (p.q) gl.deleteQuery(p.q);
      for (const q of free) gl.deleteQuery(q);
      pending.length = 0; free.length = 0; records.length = 0;
    },
  };
}
