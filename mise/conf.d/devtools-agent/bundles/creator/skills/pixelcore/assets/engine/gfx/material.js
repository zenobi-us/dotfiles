// @ts-check
// MATERIAL LIGHT PROPS — how a px answers light, as a row of a small table. Runs in the browser and in Node.
//
// A px of the G-buffer carries two more bytes (PixelBuf.mat, the gMat attachment): [id, ao].
//   id  0..31  a row of MATERIAL_TABLE = { receive, gloss, transl, reflect, unlit }. Row 0 is plain shading: a scene
//              that never names a material is unaffected.
//   ao  0..255 baked contact / crevice occlusion (paint/rimbake.js bakeOcclusion): dims the fill and, less, the key.
//
// The light operators never ask WHAT a px is, only what its row says (passes/composite, passes/fx):
//   receive  0..2  share of the key, the bounce and the lamps the px takes on top of the fill: L = fill + receive ×
//                  (key + GI + lamps). < 1 = a surface that keeps its own ramp under a coloured lamp (a liquid, glass,
//                  lacquer: the lamp shows on it as gloss and as a reflection, not as a tint of the albedo)
//   gloss    0..1  adds the LIGHT'S OWN colour in at most two flat levels where the px's normal faces the mirror
//                  direction of the key or of a lamp; held under the bloom threshold
//   transl   0..1  light THROUGH the px: albedo × transl × (the key the front does not get: a px facing away from it, or
//                  a key that stands behind the scene) + the area glow at the px's own layer position
//   reflect  0..1  the px shows a reflection: fx.style({ onMat: true }) lands only where reflect > 0, alpha × reflect
//                  (gfx/reflect.js createReflection); a baked reflection reads it as its own strength
//   unlit    bool  the px outputs its albedo as the final tone: no key, fill, GI, lamps, toe, cap, bloom or dither.
//                  Haze and fx still apply. Framing ink, a title card, a silhouette that light must not wash.
//
//   pb.brush({ mat: { reflect: 0.6, receive: 0.4, gloss: 0.5 } }).rect(...)      // any painter, any plane
//   batch.style({ mat: materialId({ unlit: true }) })                            // dynamic primitives
//
// Values are held in 1/16 steps, so the same props always give the same id. 32 rows per page; past that materialId
// throws (merge materials that differ by less than a step).

/** @typedef {{ receive?: number, gloss?: number, transl?: number, reflect?: number, unlit?: boolean }} LightProps */

export const MAT_MAX = 32;
/** floats per row: receive, gloss, transl, reflect, unlit, 0, 0, 0 */
export const MAT_STRIDE = 8;
/** a shader multiplies the table texture's receive channel by this (bytes hold receive × 112) */
export const MAT_RECEIVE_SCALE = 255 / 112;
/** rows `receive, gloss, transl, reflect, unlit, 0, 0, 0`; row 0 = plain shading */
export const MATERIAL_TABLE = new Float32Array(MAT_MAX * MAT_STRIDE);
MATERIAL_TABLE[0] = 1;

const Q = 16;
/** @type {Map<number, number>} quantised key → id */
const IDS = new Map([[Q, 0]]);
let count = 1, version = 1;

const q01 = (/** @type {any} */ v, /** @type {number} */ d, /** @type {number} */ hi) => {
  const n = v === undefined || v === null ? d : +v;
  return Math.max(0, Math.min(hi * Q, Math.round((n === n ? n : d) * Q)));
};

/**
 * The table row of a set of light props (made on first use). The same props, held to 1/16, give the same id; `{}`,
 * null and undefined give 0 (plain shading). A number is taken as an id and returned.
 * @param {LightProps | number | null | undefined} props @returns {number} 0..31
 */
export function materialId(props) {
  if (typeof props === 'number') {
    if (!(props >= 0 && props < MAT_MAX)) throw new RangeError(`materialId: id ${props} is outside 0..${MAT_MAX - 1}`);
    return props | 0;
  }
  if (!props) return 0;
  const r = q01(props.receive, 1, 2), g = q01(props.gloss, 0, 1), t = q01(props.transl, 0, 1), f = q01(props.reflect, 0, 1);
  const key = r + g * 64 + t * 64 * 32 + f * 64 * 32 * 32 + (props.unlit ? 64 * 32 * 32 * 32 : 0);
  const have = IDS.get(key);
  if (have !== undefined) return have;
  if (count >= MAT_MAX) throw new RangeError(`materialId: more than ${MAT_MAX} distinct materials (light props are held in 1/16 steps: merge the ones that differ by less)`);
  const id = count++, o = id * MAT_STRIDE;
  MATERIAL_TABLE[o] = r / Q; MATERIAL_TABLE[o + 1] = g / Q; MATERIAL_TABLE[o + 2] = t / Q; MATERIAL_TABLE[o + 3] = f / Q;
  MATERIAL_TABLE[o + 4] = props.unlit ? 1 : 0;
  IDS.set(key, id);
  version++;
  return id;
}

/** The props of a row. @param {number} id @returns {Required<LightProps>} */
export function materialProps(id) {
  const o = (id >= 0 && id < count ? id | 0 : 0) * MAT_STRIDE, T = MATERIAL_TABLE;
  return { receive: T[o], gloss: T[o + 1], transl: T[o + 2], reflect: T[o + 3], unlit: T[o + 4] > 0.5 };
}

/** One field of a row without an object (per-px code). @param {number} id @param {number} field 0 receive … 4 unlit */
export const materialField = (id, field) => MATERIAL_TABLE[(id < count ? id : 0) * MAT_STRIDE + field];

/** Rows in use (1 = only plain shading) and a counter that grows with every new row (the GPU table re-uploads on it). */
export const materialCount = () => count;
export const materialVersion = () => version;

/** true when any row in use is unlit (the renderer's "a setting defeats the unlit tone" warning asks) */
export function materialsUnlit() {
  for (let i = 1; i < count; i++) if (MATERIAL_TABLE[i * MAT_STRIDE + 4] > 0.5) return true;
  return false;
}

/**
 * The table as bytes for a MAT_MAX × 2 RGBA8 texture: row 0 = receive × 112 / 255 (MAT_RECEIVE_SCALE: 1/16 steps are whole bytes), gloss, transl, reflect; row 1 = unlit, 0, 0, 0.
 * @param {Uint8Array} [out] MAT_MAX × 2 × 4 bytes @returns {Uint8Array}
 */
export function materialBytes(out = new Uint8Array(MAT_MAX * 8)) {
  for (let i = 0; i < MAT_MAX; i++) {
    const o = i * MAT_STRIDE, T = MATERIAL_TABLE, used = i < count;
    out[i * 4] = Math.round((used ? T[o] : 1) * 112); out[i * 4 + 1] = Math.round(T[o + 1] * 255);
    out[i * 4 + 2] = Math.round(T[o + 2] * 255); out[i * 4 + 3] = Math.round(T[o + 3] * 255);
    const u = (MAT_MAX + i) * 4;
    out[u] = T[o + 4] > 0.5 ? 255 : 0; out[u + 1] = 0; out[u + 2] = 0; out[u + 3] = 0;
  }
  return out;
}

/** Forget every row but 0 (tests; a tool that builds many unrelated scenes in one process). Ids baked into buffers
 *  that are still alive lose their meaning. */
export function resetMaterials() {
  MATERIAL_TABLE.fill(0); MATERIAL_TABLE[0] = 1;
  IDS.clear(); IDS.set(Q, 0);
  count = 1; version++;
}
