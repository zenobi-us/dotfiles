// @ts-check
// Tiny figures (6–14 px tall): far walkers, crowds, figures on background layers, people seen from far off in a vista.
// At this size createFigure's outline eats the body, so a tiny figure is a few rects placed by hand-tuned rules: a
// head with a hair row, a body block with a lit column on the key's side, legs that switch through a 4-frame step,
// one arm. It reads by its silhouette and two or three values, like a far figure in a painting.
//
//   drawTiny(r.batch, x, groundY, 10, TINY, { phase: cycle(t, T, 6), facing: -1 });
//
// TINY = { skin, hair, top, topLit, legs, carry? } colours (0xRRGGBB). Values do the work: hair or hat darker than
// the skin, the top one value apart from the legs, topLit one step lighter than top. A carried thing (`carry`
// colour, a bag, a basket, a lamp) reads at 2 × 2 px.
//
// Deterministic, allocation-free, Node-import-safe.

/** shared empty options: a default `= {}` would allocate on every call */
const NONE = Object.freeze({});

/**
 * @typedef {Object} TinyColors
 * @property {number} skin @property {number} hair @property {number} top @property {number} legs
 * @property {number} [topLit]   the lit column of the body (default: top)
 * @property {number} [arm]      the swinging arm column (default: legs, a value apart from the top)
 * @property {number} [carry]    a carried thing, drawn at the near hand (default none)
 */

/**
 * Draw one tiny figure standing on `y` (its feet on the row above y).
 * @param {{ rect: (x: number, y: number, w: number, h: number, c: number) => any }} b  r.batch (style set by the caller)
 * @param {number} x   centre, world px
 * @param {number} y   the ground row (feet end on y − 1)
 * @param {number} H   height px, 6–14
 * @param {TinyColors} C
 * @param {{ phase?: number, facing?: number, walk?: number, light?: number }} [o]
 *   phase: stride phase 0..1 (4 frames per cycle) · facing ±1 · walk: 0 standing … 1 walking (default 1 when a phase
 *   is given) · light: side of the key, −1 left (default) or 1 right
 * @returns {number} rects drawn
 */
export function drawTiny(b, x, y, H, C, o = NONE) {
  const h = Math.max(6, Math.min(14, Math.round(H))), f = (o.facing ?? 1) < 0 ? -1 : 1;
  const walking = (o.walk ?? (o.phase === undefined ? 0 : 1)) > 0.5;
  const ph = o.phase ?? 0, frame = walking ? Math.floor((ph - Math.floor(ph)) * 4) & 3 : 0;   // 0 pass, 1 stride, 2 pass, 3 stride
  const stride = frame === 1 || frame === 3;
  const hd = h <= 8 ? 2 : 3, bw = h <= 8 ? 2 : h <= 11 ? 3 : 4, bh = Math.max(2, Math.round(h * 0.36));
  const neck = h >= 12 ? 1 : 0, lh = Math.max(1, h - hd - bh - neck) - (stride ? 1 : 0);   // a stride sits 1 px lower
  const cx = Math.round(x), gy = Math.round(y), bx = cx - (bw >> 1);
  let n = 0;
  // legs: two 1 px columns, together on a passing frame, apart on a stride
  const ly = gy - lh;
  if (stride) {
    const sp = h >= 10 ? 2 : 1;
    b.rect(cx - sp, ly, 1, lh, C.legs); b.rect(cx + sp - (bw & 1 ? 0 : 1), ly, 1, lh, C.legs);
    n += 2;
  } else if (bw > 2) { b.rect(bx + 1, ly, 1, lh, C.legs); b.rect(bx + bw - 2, ly, 1, lh, C.legs); n += 2; }
  else { b.rect(bx + (f > 0 ? 1 : 0), ly, 1, lh, C.legs); n++; }
  // body, its lit column on the key's side, the arm: a column on the front edge that swings 1 px with the stride
  const by = ly - bh, lit = (o.light ?? -1) < 0 ? bx : bx + bw - 1;
  b.rect(bx, by, bw, bh, C.top);
  b.rect(lit, by, 1, bh - 1, C.topLit ?? C.top);
  n += 2;
  if (h >= 9) {
    const swing = stride ? (frame === 1 ? 1 : -1) : 0, armX = (f > 0 ? bx + bw - 1 : bx) + swing;
    b.rect(armX, by + 1, 1, bh - 1, C.arm ?? C.legs); n++;
  }
  if (C.carry !== undefined) { b.rect(f > 0 ? bx + bw : bx - 2, by + bh - 2, 2, 2, C.carry); n++; }
  // head: hair on the top row and the back column, skin in front
  const hy = by - neck - hd, hx = hd === 2 ? cx - (f > 0 ? 0 : 1) : cx - 1;
  b.rect(hx, hy, hd, hd, C.skin);
  b.rect(hx, hy, hd, 1, C.hair);
  if (hd === 3) b.rect(f > 0 ? hx : hx + 2, hy, 1, 2, C.hair);
  n += hd === 3 ? 3 : 2;
  if (neck) { b.rect(cx, by - 1, 1, 1, C.skin); n++; }
  return n;
}
