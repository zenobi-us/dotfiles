// @ts-check
// Neutral UI kit on top of a UiBatch (renderer.ui or ui/uimock.js): theme object, tweens, procedural panels,
// text, string-art icons, key caps, progress bars, buttons / menu lists with input handling, a dialogue box
// with a typewriter, and toasts. Everything is styled by a THEME the project passes (createUiTheme); the
// default theme is neutral greys — build yours from the scene's palette (few, flat, shared tones: a HUD that
// adds dozens of near-duplicate colours reads as noise).
// Pure drawing/state: no DOM, no game logic, no per-frame allocations in draw calls.
//
//   const theme = createUiTheme({ fill: 0x1b1d24, frame: 0x8a90a0, text: 0xe8e4da, accent: 0x7ab0e0 });
//   panel(ui, 10, 10, 120, 40, theme.panels.window);
//   uiText(ui, 'HELLO', 20, 20, theme);                     // or font.draw(ui, str, x, y, opts) for full control
//   const menu = createMenu([{ id: 'start', label: 'START' }, { id: 'quit', label: 'QUIT' }], { theme });
//   const ev = menu.update(dt, input); menu.draw(ui, 320, 200);
//   const box = createDialogueBox({ theme }); box.say('Text appears letter by letter.'); box.update(dt, input); box.draw(ui, 20, 280, 600, 64);
//   const toasts = createToasts({ theme }); toasts.push('Saved'); toasts.update(dt); toasts.draw(ui, 320, 20);
//   const hits = createUiHits({ theme });  hits.add('play', 20, 40, 80, 15);     // regions in view px (once, or per tick)
//   const clicked = hits.update(app.input);       // per tick: hover / press / click / keyboard focus
//   drawButton(ui, 20, 40, 80, 15, 'PLAY', hits.state('play'), theme);  drawPointer(ui, app.input.pointer, theme);
// Menus (createMenu) follow the pointer too: hover moves the cursor, a click selects.
//   measureText('PLAY', FONT_UI) → px width (the same as font.measure), for centring and layout.
// LIT panels (a frame the scene's lamps light, recessed slots): bake them into a layer with stampPanel / stampSlots
// at a prop z, occ 0; then draw only text and icons on the UI layer (formats.md §7, "Panels the light reaches").
//
// SIZE. Everything here is drawn in UI UNITS: the bitmap fonts (7 px and 5 px glyphs), a key cap 11 units tall, a
// 1-unit frame line. A unit is 1 px unless the batch says otherwise, and glyphs cannot shrink: under 640 x 360 the UI
// keeps 1 px units (lay it out from ui.width / ui.height: fewer units fit). From 960 x 540 up a unit is 2 px or more:
//   const u = uiUnit(app)               // the rule: max(1, round(shorter side / 360)) = 1 up to 539 px, 2 from 540, 3 from 900
//   const sui = scaleUi(ui, u)          // a UiBatch in which 1 unit = u px: sui.width / sui.height are in units
//   panel(sui, 10, 10, 120, 40, …)      // every component draws through it unchanged, u times as large
// createApp({ uiUnit: 'frame' }) hands drawUi that batch. Pointer positions stay in view px: createMenu, drawPointer
// (through the batch they draw on) and createUiHits({ unit }) divide by the unit themselves. Lay out in FRACTIONS of
// ui.width / ui.height or from measureText, never in px of one frame size.

import { draw as drawText, measure, FONT_UI, FONT_TINY, FONT_BOLD, createTypewriter } from './font.js';
import { clamp, lerp, dampTo, approachRate, ease } from '../core/math.js';
import { frameScale, scaleOf } from '../core/scale.js';

/** @typedef {import('./uimock.js').UiBatch} UiBatch */
/** @typedef {import('./font.js').Font} Font */
/** @typedef {import('./font.js').TextOpts} TextOpts */

// ---------------------------------------------------------------------------------------------
// The UI unit (how large the UI is drawn at a frame size)
// ---------------------------------------------------------------------------------------------

/**
 * The UI unit of a frame: whole px per UI unit, max(1, round(k)) with k the frame's unit (core/scale.js: shorter
 * side / 360). 1 at 320 x 180, 640 x 360 and portrait 270 x 480; 2 at 960 x 540 and 1280 x 720; 3 at 1920 x 1080.
 * @param {any} [src] what names the frame (scaleOf: an app, a renderer, [w, h], a UiBuffer; nothing = the ambient frame)
 * @returns {number}
 */
export function uiUnit(src) { return Math.max(1, Math.round(scaleOf(src).k)); }

/** @type {WeakMap<object, Map<number, any>>} */
const SCALED = new WeakMap();

/**
 * A UiBatch in which one unit is `unit` px of `ui` (default uiUnit(ui)): rect, px, bitmap and clip take units,
 * `width` / `height` are the batch's size in units (rounded down), `unit` is the factor and `base` the batch under it.
 * Unit 1 returns `ui` itself. The same (ui, unit) gives the same object, so calling it every frame allocates nothing.
 * @param {any} ui a UiBatch (renderer.ui, createUiBuffer) @param {number} [unit]
 * @returns {UiBatch & { unit: number, width: number, height: number, base: any }}
 */
export function scaleUi(ui, unit = uiUnit(ui)) {
  const u = Math.max(1, Math.round(unit));
  if (u === 1) return ui;
  let m = SCALED.get(ui);
  if (!m) SCALED.set(ui, m = new Map());
  let s = m.get(u);
  if (!s) {
    s = {
      unit: u, base: ui,
      get width() { return Math.floor((ui.width ?? frameScale().w) / u); },
      get height() { return Math.floor((ui.height ?? frameScale().h) / u); },
      rect: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ c, /** @type {number} */ a) => ui.rect(x * u, y * u, w * u, h * u, c, a),
      px: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ c, /** @type {number} */ a) => ui.rect(Math.round(x) * u, Math.round(y) * u, u, u, c, a),
      bitmap: (/** @type {Uint8Array} */ bits, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ c, /** @type {number} */ a, sc = 1) => ui.bitmap(bits, w, h, Math.round(x) * u, Math.round(y) * u, c, a, sc * u),
      clip: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => ui.clip(x * u, y * u, w * u, h * u),
      unclip: () => ui.unclip(),
    };
    m.set(u, s);
  }
  return s;
}

// ---------------------------------------------------------------------------------------------
// Colour + easing maths
// ---------------------------------------------------------------------------------------------

/** Linear (sRGB byte) blend of two 0xRRGGBB colours. @param {number} a @param {number} b @param {number} t */
export function uiMix(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
}

/** Multiply a colour's brightness. @param {number} c @param {number} f */
export function uiShade(c, f) {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * f));
  const b = Math.min(255, Math.round((c & 255) * f));
  return (r << 16) | (g << 8) | b;
}

// clamp / lerp / dampTo / approachRate / ease are the engine's (core/math.js), re-exported for UI code (same
// bindings, so a barrel that re-exports both modules sees no conflict).
export { clamp, lerp, dampTo, approachRate, ease };

/**
 * @typedef {object} Tween
 * @property {number} value  current eased value
 * @property {number} t      seconds since start (after the delay)
 * @property {boolean} done
 * @property {(dt: number) => number} update
 * @property {(from?: number, to?: number, dur?: number, delay?: number) => Tween} reset
 * @property {(to: number, dur?: number) => Tween} to  retarget from the current value
 */

/**
 * Fade/slide tween.
 * @param {number} from @param {number} to @param {number} dur seconds
 * @param {(t: number) => number} [fn] @param {number} [delay]
 * @returns {Tween}
 */
export function createTween(from, to, dur, fn = ease.outCubic, delay = 0) {
  let a = from, b = to, d = dur, wait = delay;
  /** @type {Tween} */
  const tw = {
    value: from, t: 0, done: dur <= 0 && delay <= 0,
    update(dt) {
      if (tw.done) return tw.value;
      if (wait > 0) { wait -= dt; if (wait > 0) return tw.value; dt = -wait; wait = 0; }
      tw.t += dt;
      const k = d <= 0 ? 1 : tw.t / d;
      if (k >= 1) { tw.value = b; tw.done = true; } else tw.value = a + (b - a) * fn(k);
      return tw.value;
    },
    reset(from2 = a, to2 = b, dur2 = d, delay2 = 0) {
      a = from2; b = to2; d = dur2; wait = delay2;
      tw.t = 0; tw.value = a; tw.done = d <= 0 && wait <= 0;
      if (tw.done) tw.value = b;
      return tw;
    },
    to(to2, dur2 = d) { return tw.reset(tw.value, to2, dur2, 0); },
  };
  if (tw.done) tw.value = to;
  return tw;
}

/**
 * Full-screen colour wash (fades, dimming). Size from the batch (ui.width / ui.height) when it has them.
 * @param {UiBatch & { width?: number, height?: number }} ui @param {number} alpha @param {number} [color]
 * @param {number} [w] @param {number} [h]
 */
export function fade(ui, alpha, color = 0x000000, w = ui.width ?? frameScale().w, h = ui.height ?? frameScale().h) {
  if (alpha > 0) ui.rect(0, 0, w, h, color, alpha > 1 ? 1 : alpha);
}

// ---------------------------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} PanelStyle
 * @property {number} fill
 * @property {number} [fillAlpha]
 * @property {number} frame        frame colour (top edge)
 * @property {number} [side]       left/right frame colour (defaults to frame)
 * @property {number} [frameLo]    bottom frame colour (defaults to frame)
 * @property {number|null} [inner] darker line just inside the frame (strong under the top edge, soft elsewhere)
 * @property {boolean} [innerFlat] the three soft sides of the inner line share one alpha (one blended tone, not three)
 * @property {number} [cut]        corner clip in px: 0 = square, 1 = corner pixel removed,
 *                                 2 = bracket corners joined by a diagonal dot
 * @property {boolean} [notch]     2 px gap in the middle of the left/right frame
 * @property {boolean} [ornament]  small studs in the corners
 * @property {number} [accent]     ornament colour
 */

/**
 * @typedef {object} UiThemeColors
 * @property {number} ink        deepest tone: text shadow, separators
 * @property {number} fill       window fill
 * @property {number} fillAlpha
 * @property {number} cell       small cells / bar tracks
 * @property {number} frame      window frame
 * @property {number} frameLo    window frame bottom edge
 * @property {number} inner      inner line of windows
 * @property {number} text       body text
 * @property {number} textHi     selected / emphasised text
 * @property {number} textDim    secondary text
 * @property {number} textOff    disabled text (inside a window)
 * @property {number} accent     highlights, cursor, slider knob
 * @property {number} barFrom    progress bar gradient start
 * @property {number} barTo      progress bar gradient end
 * @property {number} ghost      damage / drain trail
 * @property {number} keyCap     key cap face
 * @property {number} keyLip     key cap lip
 * @property {number} keyLegend  key cap legend
 *
 * @typedef {UiThemeColors & {
 *   font: Font, fontBold: Font, fontTiny: Font, shadow: number|null,
 *   panels: { window: PanelStyle, tag: PanelStyle, cell: PanelStyle, strip: PanelStyle },
 *   keyLabels: Record<string, string>,
 *   actions: { up: string, down: string, left: string, right: string, confirm: string, cancel: string },
 *   cursor: string,
 * }} UiTheme
 */

/** Neutral grey defaults. Replace them with tones from your palette. */
export const DEFAULT_UI_COLORS = Object.freeze({
  ink: 0x0c0c0e, fill: 0x1c1c20, fillAlpha: 0.94, cell: 0x26262b, frame: 0x8c8c94, frameLo: 0x5a5a62, inner: 0x111114,
  text: 0xdedee2, textHi: 0xffffff, textDim: 0x9a9aa2, textOff: 0x5c5c64, accent: 0xd0d0d8,
  barFrom: 0x6a6a72, barTo: 0xb4b4bc, ghost: 0xf0f0f0, keyCap: 0xc4c4cc, keyLip: 0x7a7a82, keyLegend: 0x1c1c20,
});

/**
 * Build a UI theme. Colours you omit come from DEFAULT_UI_COLORS; panel styles derive from the colours.
 * @param {Partial<UiThemeColors> & { font?: Font, fontBold?: Font, fontTiny?: Font, shadow?: number|null,
 *   keyLabels?: Record<string, string>, actions?: Partial<UiTheme['actions']>, cursor?: string,
 *   panels?: Partial<UiTheme['panels']> }} [o]
 * @returns {UiTheme}
 */
export function createUiTheme(o = {}) {
  const c = { ...DEFAULT_UI_COLORS, ...o };
  /** @type {UiTheme['panels']} */
  const panels = {
    window: { fill: c.fill, fillAlpha: c.fillAlpha, frame: c.frame, frameLo: c.frameLo, inner: c.inner, cut: 1, ornament: true, accent: c.accent },
    tag: { fill: c.fill, fillAlpha: c.fillAlpha, frame: c.frame, frameLo: c.frameLo, inner: null, cut: 1 },
    cell: { fill: c.cell, frame: c.frameLo, inner: null, cut: 1 },
    strip: { fill: c.fill, fillAlpha: Math.min(c.fillAlpha, 0.86), frame: c.frame, frameLo: c.frame, inner: null, cut: 0 },
    ...(o.panels ?? {}),
  };
  return {
    ...c,
    font: o.font ?? FONT_UI, fontBold: o.fontBold ?? FONT_BOLD, fontTiny: o.fontTiny ?? FONT_TINY,
    shadow: o.shadow === undefined ? c.ink : o.shadow,
    panels,
    keyLabels: { left: '\u2190', right: '\u2192', up: '\u2191', down: '\u2193', confirm: 'Z', cancel: 'X', pause: 'ESC', ...(o.keyLabels ?? {}) },
    actions: { up: 'up', down: 'down', left: 'left', right: 'right', confirm: 'confirm', cancel: 'cancel', ...(o.actions ?? {}) },
    cursor: o.cursor ?? '\uE002',
  };
}

/** The neutral default theme. */
export const DEFAULT_UI_THEME = createUiTheme();

// ---------------------------------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------------------------------

/**
 * Procedural nine-slice style panel.
 * @param {UiBatch} ui @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {PanelStyle} [style] @param {number} [alpha]
 */
export function panel(ui, x, y, w, h, style = DEFAULT_UI_THEME.panels.window, alpha = 1) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  if (w < 3 || h < 3 || alpha <= 0) return;
  const cut = style.cut === undefined ? 1 : style.cut;
  const fa = (style.fillAlpha === undefined ? 1 : style.fillAlpha) * alpha;
  const lo = style.frameLo === undefined ? style.frame : style.frameLo;
  const side = style.side === undefined ? style.frame : style.side;
  // fill (inside the frame)
  ui.rect(x + 1, y + 1, w - 2, h - 2, style.fill, fa);
  // darker inner line: full strength under the top edge, softer on the other three sides
  if (style.inner !== null && style.inner !== undefined && w > 6 && h > 6) {
    const c = style.inner;
    ui.rect(x + 2, y + 1, w - 4, 1, c, alpha);
    ui.rect(x + 2, y + h - 2, w - 4, 1, c, alpha * 0.45);
    ui.rect(x + 1, y + 2, 1, h - 4, c, alpha * 0.45);
    ui.rect(x + w - 2, y + 2, 1, h - 4, c, alpha * (style.innerFlat ? 0.45 : 0.6));
  }
  // frame
  if (cut === 0) {
    ui.rect(x, y, w, 1, style.frame, alpha);
    ui.rect(x, y + h - 1, w, 1, lo, alpha);
    ui.rect(x, y + 1, 1, h - 2, side, alpha);
    ui.rect(x + w - 1, y + 1, 1, h - 2, side, alpha);
  } else {
    ui.rect(x + cut, y, w - 2 * cut, 1, style.frame, alpha);
    ui.rect(x + cut, y + h - 1, w - 2 * cut, 1, lo, alpha);
    if (style.notch && h >= 12) {
      const m = y + (h >> 1) - 1, gap = 2;
      ui.rect(x, y + cut, 1, m - (y + cut), side, alpha);
      ui.rect(x, m + gap, 1, y + h - cut - (m + gap), side, alpha);
      ui.rect(x + w - 1, y + cut, 1, m - (y + cut), side, alpha);
      ui.rect(x + w - 1, m + gap, 1, y + h - cut - (m + gap), side, alpha);
    } else {
      ui.rect(x, y + cut, 1, h - 2 * cut, side, alpha);
      ui.rect(x + w - 1, y + cut, 1, h - 2 * cut, side, alpha);
    }
    if (cut >= 2) {
      // diagonal joint pixels of the bracket corners
      ui.px(x + 1, y + 1, side, alpha);
      ui.px(x + w - 2, y + 1, side, alpha);
      ui.px(x + 1, y + h - 2, lo, alpha);
      ui.px(x + w - 2, y + h - 2, lo, alpha);
    }
  }
  if (style.ornament && w >= 24 && h >= 24) {
    const a = style.accent === undefined ? style.frame : style.accent;
    cornerOrnament(ui, x + 3, y + 3, a, alpha);
    cornerOrnament(ui, x + w - 6, y + 3, a, alpha);
    cornerOrnament(ui, x + 3, y + h - 6, a, alpha);
    cornerOrnament(ui, x + w - 6, y + h - 6, a, alpha);
  }
}

/** 3×3 corner stud. @param {UiBatch} ui @param {number} x @param {number} y @param {number} c @param {number} a */
function cornerOrnament(ui, x, y, c, a) {
  ui.px(x + 1, y, c, a * 0.8); ui.px(x, y + 1, c, a * 0.8); ui.px(x + 2, y + 1, c, a * 0.8); ui.px(x + 1, y + 2, c, a * 0.8);
  ui.px(x + 1, y + 1, c, a);
}

/**
 * Width in px of the widest line of `text` in `font` (default FONT_UI): the same as `font.measure`, exported by name.
 * @param {string} text @param {Font} [font]
 */
export function measureText(text, font = FONT_UI) { return measure(text, font); }

/**
 * A panel the scene's light reaches: bake it into a layer's PixelBuf (scene.enter), not into the UI. A frame `border`
 * px wide around a recessed face. The frame's outer `bevel` px face outward and its inner `bevel` px face the centre,
 * so a lamp to one side lights one lip and leaves the other dark; the face sits `recess` deeper (farther z). occ 0:
 * a panel never throws hard shadows. Draw text and icons on top in drawUi (exact colours, unlit).
 *
 *   stampPanel(P, 200, 40, 240, 180, { z: Z.PROP, frame: WOOD[6], face: WOOD[3] });
 *   stampSlots(P, 212, 60, 6, 4, 28, 4, { z: Z.PROP, frame: WOOD[5], face: WOOD[2] });   // 6×4 recessed cells
 *
 * @param {{ brush: (b: any) => any, rect: (x: number, y: number, w: number, h: number, c: number) => any, setNormal: (x: number, y: number, nx: number, ny: number) => any, w: number, h: number }} pb
 *   a PixelBuf
 * @param {number} x @param {number} y @param {number} w @param {number} h  outer box, layer px
 * @param {{ z: number, frame: number, face: number, border?: number, bevel?: number, recess?: number, tilt?: number, lip?: number }} o
 *   z of the frame (0..1) · frame / face colours · border px (3) · bevel px of each lip (1) · recess: face z − frame z
 *   (0.02) · tilt: lip normal strength 0..1 (0.8) · lip: colour of a 1 px shadow line inside the frame's top / left
 *   edge (optional; light does the rest)
 * @returns {{ x: number, y: number, w: number, h: number }} the face box (where content goes)
 */
export function stampPanel(pb, x, y, w, h, o) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const b = Math.max(1, Math.min(o.border ?? 3, (Math.min(w, h) >> 1) - 1)), bv = Math.max(1, Math.min(o.bevel ?? 1, b));
  const k = o.tilt ?? 0.8, d = Math.SQRT1_2 * k, recess = o.recess ?? 0.02;
  // the face first (farther), then the frame ring nearer, so the z test keeps both
  pb.brush({ z: Math.min(0.96, o.z + recess), occ: 0, emis: 0, nx: 0, ny: 0 });
  pb.rect(x + b, y + b, w - 2 * b, h - 2 * b, o.face);
  pb.brush({ z: o.z, occ: 0, emis: 0, nx: 0, ny: 0 });
  pb.rect(x, y, w, b, o.frame); pb.rect(x, y + h - b, w, b, o.frame);
  pb.rect(x, y + b, b, h - 2 * b, o.frame); pb.rect(x + w - b, y + b, b, h - 2 * b, o.frame);
  if (o.lip !== undefined) { pb.brush({ z: o.z + recess * 0.5 }); pb.rect(x + b, y + b, w - 2 * b, 1, o.lip); pb.rect(x + b, y + b + 1, 1, h - 2 * b - 1, o.lip); }
  // outer lips face out, inner lips face the centre (a recess)
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const ix = px - x, iy = py - y;
      if (ix >= b && ix < w - b && iy >= b && iy < h - b) continue;          // the face
      let nx = ix < bv ? -1 : ix >= w - bv ? 1 : 0, ny = iy < bv ? -1 : iy >= h - bv ? 1 : 0;
      if (!nx && !ny) {                                                    // inner lips of the ring
        nx = ix >= b - bv && ix < b && iy >= b - bv && iy < h - b + bv ? 1 : ix >= w - b && ix < w - b + bv && iy >= b - bv && iy < h - b + bv ? -1 : 0;
        ny = iy >= b - bv && iy < b && ix >= b - bv && ix < w - b + bv ? 1 : iy >= h - b && iy < h - b + bv && ix >= b - bv && ix < w - b + bv ? -1 : 0;
      }
      if (!nx && !ny) continue;
      if (px < 0 || py < 0 || px >= pb.w || py >= pb.h) continue;
      if (nx && ny) pb.setNormal(px, py, nx * d, ny * d); else pb.setNormal(px, py, nx * k, ny * k);
    }
  }
  return { x: x + b, y: y + b, w: w - 2 * b, h: h - 2 * b };
}

/**
 * A grid of recessed cells (inventory slots, a keypad, a shelf of boxes) baked like stampPanel: `cols` × `rows` cells
 * of `size` px with `gap` px between them, each a 1 px lit frame around a deeper face. Returns the cell boxes
 * (layer px) for hit regions and icons.
 * @param {Parameters<typeof stampPanel>[0]} pb @param {number} x @param {number} y
 * @param {number} cols @param {number} rows @param {number | [number, number]} size  px (or [w, h])
 * @param {number} gap @param {{ z: number, frame: number, face: number, border?: number, bevel?: number, recess?: number, tilt?: number, lip?: number }} o
 * @returns {Array<{ x: number, y: number, w: number, h: number }>}
 */
export function stampSlots(pb, x, y, cols, rows, size, gap, o) {
  const [cw, ch] = Array.isArray(size) ? size : [size, size];
  /** @type {Array<{ x: number, y: number, w: number, h: number }>} */
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const box = stampPanel(pb, x + c * (cw + gap), y + r * (ch + gap), cw, ch, { border: 1, recess: 0.03, ...o });
    cells.push({ x: x + c * (cw + gap), y: y + r * (ch + gap), w: cw, h: ch });
    void box;
  }
  return cells;
}

/**
 * Horizontal divider with end caps (window title separator).
 * @param {UiBatch} ui @param {number} x @param {number} y @param {number} w @param {number} [color] @param {number} [alpha]
 */
export function divider(ui, x, y, w, color = DEFAULT_UI_THEME.frameLo, alpha = 1) {
  ui.rect(x + 2, y, w - 4, 1, color, alpha);
  ui.rect(x, y - 1, 1, 3, color, alpha);
  ui.rect(x + w - 1, y - 1, 1, 3, color, alpha);
  ui.px(x + 1, y, color, alpha);
  ui.px(x + w - 2, y, color, alpha);
}

// ---------------------------------------------------------------------------------------------
// Icons (string-art → one bitmap layer per colour key)
// ---------------------------------------------------------------------------------------------

/** @typedef {{ w: number, h: number, layers: { bits: Uint8Array, color: number }[] }} Icon */

/**
 * Build an icon from '/'-separated rows. Each non-'.' character is a layer; `colors` maps the
 * character to its 0xRRGGBB colour (unmapped characters use `colors['#']` or the default text colour).
 * @param {string} art @param {Record<string, number>} [colors]
 * @returns {Icon}
 */
export function makeIcon(art, colors = {}) {
  const rows = art.split('/');
  const h = rows.length;
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  /** @type {Map<string, Uint8Array>} */
  const byChar = new Map();
  for (let j = 0; j < h; j++) {
    const r = rows[j];
    for (let i = 0; i < r.length; i++) {
      const ch = r[i];
      if (ch === '.' || ch === ' ') continue;
      let bits = byChar.get(ch);
      if (!bits) { bits = new Uint8Array(w * h); byChar.set(ch, bits); }
      bits[j * w + i] = 1;
    }
  }
  const layers = [];
  for (const [ch, bits] of byChar) {
    const color = colors[ch] !== undefined ? colors[ch] : colors['#'] !== undefined ? colors['#'] : DEFAULT_UI_COLORS.text;
    layers.push({ bits, color });
  }
  return { w, h, layers };
}

/**
 * Draw an icon. `tint` ≥ 0 replaces every layer colour; `tintMix` blends toward it instead.
 * @param {UiBatch} ui @param {Icon} icon @param {number} x @param {number} y
 * @param {number} [alpha] @param {number} [tint] @param {number} [tintMix]
 */
export function drawIcon(ui, icon, x, y, alpha = 1, tint = -1, tintMix = 1) {
  x = Math.round(x); y = Math.round(y);
  for (let i = 0; i < icon.layers.length; i++) {
    const l = icon.layers[i];
    const c = tint < 0 ? l.color : tintMix >= 1 ? tint : uiMix(l.color, tint, tintMix);
    ui.bitmap(l.bits, icon.w, icon.h, x, y, c, alpha);
  }
}

/** @type {Map<Icon, Map<number, Icon>>} */
const _scaledIcons = new Map();
/**
 * Integer-scaled copy of an icon (nearest), cached.
 * @param {Icon} icon @param {number} n
 * @returns {Icon}
 */
export function scaleIcon(icon, n) {
  n = Math.max(1, Math.round(n));
  if (n === 1) return icon;
  let per = _scaledIcons.get(icon);
  if (!per) { per = new Map(); _scaledIcons.set(icon, per); }
  let out = per.get(n);
  if (out) return out;
  const w = icon.w * n, h = icon.h * n;
  out = {
    w, h,
    layers: icon.layers.map((l) => {
      const bits = new Uint8Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) bits[j * w + i] = l.bits[((j / n) | 0) * icon.w + ((i / n) | 0)];
      return { bits, color: l.color };
    }),
  };
  per.set(n, out);
  return out;
}

/** A few neutral icons (single colour, tint them with drawIcon). Make your own with makeIcon. */
export const ICONS = Object.freeze({
  /** 7×6 heart */
  heart: makeIcon('.##.##./#######/#######/.#####./..###../...#...'),
  /** 5×5 diamond */
  diamond: makeIcon('..#../.###./#####/.###./..#..'),
  /** 5×3 down chevron ("more" marker of dialogue boxes) */
  more: makeIcon('#####/.###./..#..'),
  /** 4×7 menu cursor (right-pointing wedge) */
  cursor: makeIcon('#.../##../###./####/###./##../#...'),
  /** 5×5 marker dot */
  marker: makeIcon('.###./#####/##.##/#####/.###.'),
});

// ---------------------------------------------------------------------------------------------
// Key caps (button prompts)
// ---------------------------------------------------------------------------------------------

/**
 * Width in px of a key cap for `label` (a legend, or an action name found in theme.keyLabels).
 * @param {string} label @param {UiTheme} [theme]
 */
export function keyWidth(label, theme = DEFAULT_UI_THEME) {
  const mapped = theme.keyLabels[label];
  if (mapped) label = mapped;
  const tw = label.length > 1 ? measure(label, theme.fontTiny) : measure(label, theme.font);
  return Math.max(9, tw + 4);
}

/**
 * Draw a key cap (pale cap, dark legend, 1 px lip). Height 11 px (10 when pressed). Returns its width.
 * @param {UiBatch} ui @param {string} label key legend ('Z', 'ESC', '↑'…) — or an action name from theme.keyLabels
 * @param {number} x @param {number} y @param {boolean} [pressed] @param {number} [alpha] @param {UiTheme} [theme]
 */
export function drawKey(ui, label, x, y, pressed = false, alpha = 1, theme = DEFAULT_UI_THEME) {
  const mapped = theme.keyLabels[label];
  if (mapped) label = mapped;
  const small = label.length > 1;
  const w = keyWidth(label, theme);
  x = Math.round(x); y = Math.round(y) + (pressed ? 1 : 0);
  ui.rect(x + 1, y, w - 2, 9, theme.keyCap, alpha);
  ui.rect(x, y + 1, w, 7, theme.keyCap, alpha);
  ui.rect(x + 1, y, w - 2, 1, theme.textHi, alpha * 0.6);
  if (!pressed) { ui.rect(x, y + 8, w, 1, theme.keyLip, alpha); ui.rect(x + 1, y + 9, w - 2, 1, theme.keyLip, alpha); ui.rect(x + 1, y + 10, w - 2, 1, theme.ink, alpha * 0.6); }
  else { ui.rect(x + 1, y + 9, w - 2, 1, theme.ink, alpha * 0.6); }
  _kt.font = small ? theme.fontTiny : theme.font; _kt.color = theme.keyLegend; _kt.alpha = alpha;
  drawText(ui, label, x + (w >> 1), y + (small ? 2 : 1), _kt);
  return w;
}
/** @type {TextOpts} */
const _kt = { font: FONT_TINY, color: 0, align: 'center', alpha: 1 };

// ---------------------------------------------------------------------------------------------
// Progress bars
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} BarOpts
 * @property {number} from          fill colour at the left
 * @property {number} [to]          fill colour at the right end of the *bar* (gradient across full width)
 * @property {number} [track]       empty colour (omit = transparent)
 * @property {number} [steps]       gradient segments across the full width (default: one per 4 px)
 * @property {number} [segments]    number of equal cells separated by 1 px gaps of `gapColor`
 * @property {number} [gapColor]
 * @property {number} [ghost]       0..1 lagging value drawn behind the fill (damage/drain trail)
 * @property {number} [ghostColor]
 * @property {number} [tip]         colour of a 1–2 px bright tip at the fill edge
 * @property {boolean} [gloss]      lighter top row + darker bottom row
 * @property {number} [alpha]
 */

/**
 * Gradient progress bar (no frame: draw a `panel` behind it).
 * @param {UiBatch} ui @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {number} frac 0..1 @param {BarOpts} o
 */
export function progressBar(ui, x, y, w, h, frac, o) {
  x = Math.round(x); y = Math.round(y);
  const alpha = o.alpha === undefined ? 1 : o.alpha;
  const f = clamp(frac, 0, 1);
  const fw = f <= 0 ? 0 : Math.max(1, Math.round(w * f));
  if (o.track !== undefined) ui.rect(x, y, w, h, o.track, alpha);
  if (o.ghost !== undefined && o.ghost > f) {
    const gw = Math.round(w * clamp(o.ghost, 0, 1));
    ui.rect(x + fw, y, gw - fw, h, o.ghostColor === undefined ? DEFAULT_UI_COLORS.ghost : o.ghostColor, alpha);
  }
  if (fw > 0) {
    const to = o.to === undefined ? o.from : o.to;
    if (to === o.from) ui.rect(x, y, fw, h, o.from, alpha);
    else {
      const steps = Math.max(1, o.steps || Math.ceil(w / 4));
      for (let s = 0; s < steps; s++) {
        const x0 = Math.round((w * s) / steps), x1 = Math.round((w * (s + 1)) / steps);
        if (x0 >= fw) break;
        const c = uiMix(o.from, to, steps === 1 ? 0 : s / (steps - 1));
        ui.rect(x + x0, y, Math.min(x1, fw) - x0, h, c, alpha);
      }
    }
    if (o.gloss && h >= 3) {
      ui.rect(x, y, fw, 1, 0xffffff, 0.16 * alpha);
      ui.rect(x, y + h - 1, fw, 1, 0x000000, 0.22 * alpha);
    }
    if (o.tip !== undefined && fw < w) ui.rect(x + fw - 1, y, 1, h, o.tip, alpha);
  }
  if (o.segments && o.segments > 1) {
    const gc = o.gapColor === undefined ? DEFAULT_UI_COLORS.ink : o.gapColor;
    for (let s = 1; s < o.segments; s++) ui.rect(x + Math.round((w * s) / o.segments), y, 1, h, gc, alpha);
  }
}

/**
 * Theme-coloured bar in a cell panel: the common "health / progress" read. `ghost` (optional) is the lagging value.
 * @param {UiBatch} ui @param {number} x @param {number} y @param {number} w @param {number} h @param {number} frac
 * @param {UiTheme} [theme] @param {{ ghost?: number, segments?: number, alpha?: number }} [o]
 */
export function bar(ui, x, y, w, h, frac, theme = DEFAULT_UI_THEME, o = {}) {
  const a = o.alpha ?? 1;
  panel(ui, x - 2, y - 2, w + 4, h + 4, theme.panels.cell, a);
  _bo.from = theme.barFrom; _bo.to = theme.barTo; _bo.track = theme.cell; _bo.ghost = o.ghost; _bo.ghostColor = theme.ghost;
  _bo.segments = o.segments; _bo.gapColor = theme.ink; _bo.alpha = a;
  progressBar(ui, x, y, w, h, frac, _bo);
}
/** @type {BarOpts} */
const _bo = { from: 0, to: 0, track: 0, gloss: true, alpha: 1 };

// ---------------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------------

/** @type {TextOpts} */
const _tx = { font: FONT_UI, color: 0, alpha: 1, align: 'left', shadow: null };

/**
 * Themed text (body font, theme text colour, 1 px shadow in the theme ink). Returns the y after the text.
 * @param {UiBatch} ui @param {string} str @param {number} x @param {number} y @param {UiTheme} [theme]
 * @param {{ align?: 'left'|'center'|'right', color?: number, alpha?: number, font?: Font, maxWidth?: number, maxChars?: number }} [o]
 */
export function uiText(ui, str, x, y, theme = DEFAULT_UI_THEME, o = {}) {
  _tx.font = o.font ?? theme.font; _tx.color = o.color ?? theme.text; _tx.alpha = o.alpha ?? 1;
  _tx.align = o.align ?? 'left'; _tx.shadow = theme.shadow; _tx.maxWidth = o.maxWidth ?? 0; _tx.maxChars = o.maxChars;
  return drawText(ui, str, x, y, _tx);
}

// ---------------------------------------------------------------------------------------------
// Input helpers + menu list
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} UiInput  subset of core/input.js
 * @property {(action: string) => boolean} pressed
 * @property {(action: string) => boolean} [down]
 * @property {UiPointer} [pointer]
 *
 * @typedef {object} UiPointer  subset of core/input.js's input.pointer (view px)
 * @property {number} x @property {number} y
 * @property {boolean} down @property {boolean} pressed @property {boolean} released
 * @property {boolean} moved @property {boolean} inside
 */

/** @param {UiInput|null|undefined} input @param {string} a */
export function uiPressed(input, a) { return !!(input && input.pressed(a)); }
/** @param {UiInput|null|undefined} input @param {string} a */
export function uiHeld(input, a) { return !!(input && input.down && input.down(a)); }
/** Confirm pressed (theme.actions.confirm). @param {UiInput|null|undefined} input @param {UiTheme} [theme] */
export function confirmPressed(input, theme = DEFAULT_UI_THEME) { return uiPressed(input, theme.actions.confirm); }
/** Cancel / back pressed (theme.actions.cancel). @param {UiInput|null|undefined} input @param {UiTheme} [theme] */
export function backPressed(input, theme = DEFAULT_UI_THEME) { return uiPressed(input, theme.actions.cancel); }

/**
 * @typedef {object} MenuItem
 * @property {string} id
 * @property {string} label
 * @property {'action'|'slider'|'toggle'|'choice'} [type]  default 'action'
 * @property {number|boolean|string} [value]
 * @property {number} [min] @property {number} [max] @property {number} [step]   slider
 * @property {string[]} [choices]  choice labels (value = one of them)
 * @property {boolean} [disabled]
 */
/** @typedef {{ type: 'move'|'select'|'change'|'back', id: string, value?: number|boolean|string, index: number }} MenuEvent */
/**
 * @typedef {object} MenuDrawOpts
 * @property {'left'|'center'} [align]  center: x is the centre line. left: x is the label edge
 * @property {number} [lineHeight]  default 13 px × font scale
 * @property {number} [width]      row width for left-aligned menus with values (values right-aligned)
 * @property {Font} [font]
 * @property {number} [alpha]
 * @property {number} [disabledColor]  ink of disabled rows (default theme.textOff)
 * @property {number|null} [shadow]
 * @property {number|null} [outline]
 */
/**
 * @typedef {object} Menu
 * @property {MenuItem[]} items
 * @property {number} index
 * @property {number} time  seconds, drives the cursor bob
 * @property {(dt: number, input: UiInput|null) => MenuEvent|null} update
 * @property {(ui: UiBatch, x: number, y: number, opts?: MenuDrawOpts) => void} draw
 * @property {(id: string) => MenuItem|undefined} get
 * @property {(index: number) => void} select
 */

/**
 * Vertical menu list with a cursor, key repeat (0.36 s, then every 0.11 s) and value editing
 * (sliders/toggles/choices). Reads the theme's action names (up/down/left/right/confirm/cancel).
 * `update` returns one event per call at most (the object is reused — copy what you keep).
 * A row of buttons is a menu too: draw it with `align: 'center'`.
 * @param {MenuItem[]} items @param {{ index?: number, wrap?: boolean, theme?: UiTheme }} [opts]
 * @returns {Menu}
 */
export function createMenu(items, opts = {}) {
  const wrapAround = opts.wrap !== false;
  const TH = opts.theme ?? DEFAULT_UI_THEME, ACT = TH.actions, CURSOR = TH.cursor;
  let repeat = 0, repeatDir = '';
  let bump = 0; // cursor nudge after a move
  /** @type {BarOpts} */
  const _so = { from: 0, to: 0, track: 0, steps: 8, gloss: true, alpha: 1 };
  /** @type {MenuEvent} */
  const evt = { type: 'move', id: '', value: undefined, index: 0 };
  /** @type {import('./font.js').TextOpts} */
  const to = { font: TH.font, color: TH.text, alpha: 1, align: 'left', shadow: TH.shadow, outline: undefined };
  // where draw() put each row (x0, x1 per row; rows start at rowY, rowH apart): the pointer hit-tests the last frame
  let rowX = new Float32Array(16), rowY = 0, rowH = 0, rowN = 0, rowU = 1;   // rowU: px per unit of the batch it was drawn on

  /** Row under the pointer, or -1. @param {UiPointer} p */
  function rowAt(p) {
    if (!rowN || !p.inside) return -1;
    const px = p.x / rowU, py = p.y / rowU;
    const i = Math.floor((py - rowY + 2) / rowH);
    if (i < 0 || i >= rowN || i >= menu.items.length) return -1;
    return px >= rowX[i * 2] && px < rowX[i * 2 + 1] ? i : -1;
  }

  /** @param {UiInput|null} input @param {string} a @param {number} dt */
  function stepPressed(input, a, dt) {
    if (uiPressed(input, a)) { repeat = 0.36; repeatDir = a; return true; }
    if (repeatDir === a) {
      if (!uiHeld(input, a)) { repeatDir = ''; return false; }
      repeat -= dt;
      if (repeat <= 0) { repeat += 0.11; return true; }
    }
    return false;
  }

  /** @param {number} dir */
  function move(dir) {
    const n = menu.items.length;
    if (n === 0) return false;
    let i = menu.index;
    for (let k = 0; k < n; k++) {
      i += dir;
      if (i < 0) { if (!wrapAround) return false; i = n - 1; }
      if (i >= n) { if (!wrapAround) return false; i = 0; }
      if (!menu.items[i].disabled) break;
    }
    if (i === menu.index) return false;
    menu.index = i; bump = 1;
    return true;
  }

  /** @param {MenuItem} it @param {number} dir */
  function adjust(it, dir) {
    if (it.type === 'slider') {
      const min = it.min === undefined ? 0 : it.min, max = it.max === undefined ? 1 : it.max, step = it.step || (max - min) / 10;
      const v = clamp(Math.round((Number(it.value) + dir * step) / step) * step, min, max);
      if (v === it.value) return false;
      it.value = Math.round(v * 1000) / 1000;
      return true;
    }
    if (it.type === 'toggle') { it.value = !it.value; return true; }
    if (it.type === 'choice' && it.choices && it.choices.length) {
      const n = it.choices.length;
      let i = it.choices.indexOf(String(it.value));
      i = ((i < 0 ? 0 : i) + dir + n) % n;
      it.value = it.choices[i];
      return true;
    }
    return false;
  }

  /** @param {MenuEvent['type']} type @param {MenuItem|undefined} it */
  function emit(type, it) {
    evt.type = type; evt.id = it ? it.id : ''; evt.value = it ? it.value : undefined; evt.index = menu.index;
    return evt;
  }

  /** @type {Menu} */
  const menu = {
    items,
    index: clamp(opts.index || 0, 0, Math.max(0, items.length - 1)),
    time: 0,
    get(id) { return menu.items.find((it) => it.id === id); },
    select(i) { menu.index = clamp(i, 0, Math.max(0, menu.items.length - 1)); },
    update(dt, input) {
      menu.time += dt;
      bump = bump > 0 ? Math.max(0, bump - dt * 8) : 0;
      if (menu.items.length === 0) return null;
      if (menu.items[menu.index] && menu.items[menu.index].disabled) move(1);
      const p = input && input.pointer;
      if (p && (p.moved || p.pressed)) {
        const r = rowAt(p);
        if (r >= 0 && !menu.items[r].disabled) {
          if (r !== menu.index) { menu.index = r; bump = 1; if (!p.pressed) return emit('move', menu.items[r]); }
          if (p.pressed) {
            const pit = menu.items[r], pt = pit.type || 'action';
            if (pt === 'action') return emit('select', pit);
            return adjust(pit, 1) ? emit('change', pit) : null;
          }
        }
      }
      if (stepPressed(input, ACT.up, dt)) return move(-1) ? emit('move', menu.items[menu.index]) : null;
      if (stepPressed(input, ACT.down, dt)) return move(1) ? emit('move', menu.items[menu.index]) : null;
      const it = menu.items[menu.index];
      const type = it.type || 'action';
      if (type !== 'action') {
        if (stepPressed(input, ACT.left, dt)) return adjust(it, -1) ? emit('change', it) : null;
        if (stepPressed(input, ACT.right, dt)) return adjust(it, 1) ? emit('change', it) : null;
      }
      if (confirmPressed(input, TH)) {
        if (type === 'toggle' || type === 'choice') return adjust(it, 1) ? emit('change', it) : null;
        if (type === 'action') return emit('select', it);
      }
      if (backPressed(input, TH)) return emit('back', it);
      return null;
    },
    draw(ui, x, y, o) {
      const align = (o && o.align) || 'center';
      const font = (o && o.font) || TH.font;
      const u = font.scale;
      const lh = (o && o.lineHeight) || 13 * u;
      const alpha = o && o.alpha !== undefined ? o.alpha : 1;
      const width = (o && o.width) || 0;
      to.font = font; to.alpha = alpha;
      to.shadow = o && o.shadow !== undefined ? o.shadow : TH.shadow; to.outline = o ? o.outline : undefined;
      const bob = Math.round(Math.sin(menu.time * 6) * 0.6 + bump * 2) * u;
      rowU = /** @type {any} */ (ui).unit || 1;
      if (rowX.length < menu.items.length * 2) rowX = new Float32Array(menu.items.length * 2);
      rowY = y; rowH = lh; rowN = menu.items.length;
      for (let i = 0; i < menu.items.length; i++) {
        const it = menu.items[i];
        const sel = i === menu.index;
        const ly = y + i * lh;
        if (align === 'center' && (it.type || 'action') === 'action' && !width) {
          const hw = (measure(it.label, font) >> 1) + 10 * u;
          rowX[i * 2] = x - hw; rowX[i * 2 + 1] = x + hw;
        } else {
          const lx0 = align === 'center' ? x - (width >> 1) : x;
          rowX[i * 2] = lx0 - 10 * u; rowX[i * 2 + 1] = lx0 + Math.max(width, measure(it.label, font)) + 2 * u;
        }
        to.color = it.disabled ? (o && o.disabledColor !== undefined ? o.disabledColor : TH.textOff) : sel ? TH.textHi : TH.text;
        const type = it.type || 'action';
        if (align === 'center' && type === 'action') {
          to.align = 'center';
          drawText(ui, it.label, x, ly, to);
          if (sel) {
            const tw = measure(it.label, font);
            to.align = 'left';
            drawText(ui, CURSOR, x - (tw >> 1) - 8 * u - bob, ly, to);
          }
        } else {
          const lx = align === 'center' ? x - (width >> 1) : x;
          to.align = 'left';
          drawText(ui, it.label, lx, ly, to);
          if (sel) drawText(ui, CURSOR, lx - 8 * u - bob, ly, to);
          const rx = lx + width;
          if (type === 'slider') {
            const min = it.min === undefined ? 0 : it.min, max = it.max === undefined ? 1 : it.max;
            const f = clamp((Number(it.value) - min) / (max - min || 1), 0, 1);
            const bw = 44 * u, bh = 3 * u, bx = rx - bw, by = ly + 2 * u;
            panel(ui, bx - 2, by - 2, bw + 4, bh + 4, TH.panels.cell, alpha);
            _so.from = TH.barFrom; _so.to = sel ? TH.accent : TH.barTo; _so.track = TH.cell; _so.alpha = alpha;
            progressBar(ui, bx, by, bw, bh, f, _so);
            // knob
            const kx = bx + Math.round((bw - 1) * f);
            ui.rect(kx - u, by - 2 * u, 2 * u + 1, bh + 4 * u, sel ? TH.textHi : TH.accent, alpha);
            ui.rect(kx - u, by + bh + 2 * u - 1, 2 * u + 1, 1, TH.frameLo, alpha);
          } else if (type === 'toggle') {
            to.align = 'right';
            to.color = it.value ? (sel ? TH.textHi : TH.text) : TH.textDim;
            drawText(ui, it.value ? 'ON' : 'OFF', rx, ly, to);
          } else if (type === 'choice') {
            to.align = 'right';
            const label = String(it.value);
            const aw = 6 * u;
            drawText(ui, label, rx - (sel ? aw : 0), ly, to);
            if (sel) {
              const tw = measure(label, font);
              drawText(ui, '\u25B6', rx, ly, to);
              drawText(ui, '\u25C0', rx - aw - tw - 2 * u, ly, to);
            }
          }
        }
      }
    },
  };
  return menu;
}

// ---------------------------------------------------------------------------------------------
// Dialogue box
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} DialogueBox
 * @property {import('./font.js').Typewriter} tw
 * @property {string} speaker
 * @property {boolean} open
 * @property {boolean} waiting     all text shown, waiting for confirm
 * @property {(str: string, speaker?: string) => void} say
 * @property {(dt: number, input: UiInput|null) => 'next'|null} update   confirm: finish the line, then 'next'
 * @property {(ui: UiBatch, x: number, y: number, w: number, h: number, alpha?: number) => void} draw
 * @property {() => void} close
 */

/**
 * Dialogue window with a typewriter (speeds up ×4 while confirm is held; first confirm completes the line,
 * the next returns 'next'). onChar(code, index) is called per revealed non-space character (its char code, its
 * index in the text): the hook for speaker blips.
 * @param {{ theme?: UiTheme, cps?: number, onChar?: (code: number, index: number) => void }} [o]
 * @returns {DialogueBox}
 */
export function createDialogueBox(o = {}) {
  const TH = o.theme ?? DEFAULT_UI_THEME;
  const tw = createTypewriter({ cps: o.cps ?? 42, onChar: o.onChar });
  let t = 0;
  /** @type {TextOpts} */
  const opts = { font: TH.font, color: TH.text, alpha: 1, align: 'left', shadow: TH.shadow, maxWidth: 0, maxChars: 0 };
  /** @type {DialogueBox} */
  const box = {
    tw, speaker: '', open: false, waiting: false,
    say(str, speaker = '') { tw.set(str); box.speaker = speaker; box.open = true; box.waiting = false; t = 0; },
    close() { box.open = false; },
    update(dt, input) {
      if (!box.open) return null;
      t += dt;
      const fast = uiHeld(input, TH.actions.confirm);
      if (!tw.done) {
        tw.update(dt, fast);
        if (confirmPressed(input, TH) && t > 0.1) { tw.count = tw.text.length; tw.done = true; }
        box.waiting = tw.done;
        return null;
      }
      box.waiting = true;
      return confirmPressed(input, TH) ? 'next' : null;
    },
    draw(ui, x, y, w, h, alpha = 1) {
      if (!box.open) return;
      panel(ui, x, y, w, h, TH.panels.window, alpha);
      let ty = y + 7;
      if (box.speaker) {
        opts.font = TH.fontBold; opts.color = TH.accent; opts.alpha = alpha; opts.maxWidth = 0; opts.maxChars = undefined;
        drawText(ui, box.speaker, x + 8, ty, opts);
        ty += TH.fontBold.lineHeight + 2;
      }
      opts.font = TH.font; opts.color = TH.text; opts.alpha = alpha; opts.maxWidth = w - 16; opts.maxChars = tw.count;
      drawText(ui, tw.text, x + 8, ty, opts);
      if (box.waiting && ((t * 2.5) | 0) % 2 === 0) drawIcon(ui, ICONS.more, x + w - 12, y + h - 8, alpha, TH.accent);
    },
  };
  return box;
}

// ---------------------------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} Toasts
 * @property {(msg: string, seconds?: number) => void} push
 * @property {(dt: number) => void} update
 * @property {(ui: UiBatch, cx: number, y: number) => void} draw   centred on cx, stacked downward
 * @property {() => void} clear
 */

/**
 * Short messages that slide in, hold and fade (save notices, pickups). At most `max` visible; older drop.
 * @param {{ theme?: UiTheme, max?: number, seconds?: number }} [o]
 * @returns {Toasts}
 */
export function createToasts(o = {}) {
  const TH = o.theme ?? DEFAULT_UI_THEME, MAX = o.max ?? 3, DUR = o.seconds ?? 2.2;
  /** @type {{ msg: string, t: number, dur: number }[]} */
  const list = [];
  /** @type {TextOpts} */
  const opts = { font: TH.font, color: TH.text, alpha: 1, align: 'center', shadow: TH.shadow };
  return {
    push(msg, seconds = DUR) { list.push({ msg, t: 0, dur: seconds }); while (list.length > MAX) list.shift(); },
    update(dt) { for (let i = list.length - 1; i >= 0; i--) { list[i].t += dt; if (list[i].t >= list[i].dur) list.splice(i, 1); } },
    clear() { list.length = 0; },
    draw(ui, cx, y) {
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const a = Math.min(1, e.t / 0.15, (e.dur - e.t) / 0.4);
        const slide = Math.round((1 - Math.min(1, e.t / 0.15)) * -6);
        const w = measure(e.msg, TH.font) + 14, h = TH.font.lineHeight + 6;
        const x = Math.round(cx - w / 2), yy = y + i * (h + 3) + slide;
        panel(ui, x, yy, w, h, TH.panels.tag, a);
        opts.alpha = a;
        drawText(ui, e.msg, cx, yy + 4, opts);
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Pointer + keyboard hit regions, buttons, the pointer cursor
// ---------------------------------------------------------------------------------------------

/** @typedef {'idle'|'hover'|'press'|'disabled'} UiState */
/**
 * @typedef {object} UiHits
 * @property {(id: string, x: number, y: number, w: number, h: number, disabled?: boolean) => void} add
 *           add a region or move an existing one (same id); later regions are on top. Static layouts add once.
 * @property {(id: string) => void} remove
 * @property {() => void} clear
 * @property {(id: string, disabled: boolean) => void} setDisabled
 * @property {(input: UiInput|null) => string|null} update
 *           once per tick after input.update(): pointer hover / press / click and keyboard focus; returns the id
 *           clicked this tick (pointer released over the region it went down on, or confirm on the focus), else null
 * @property {string|null} hover    region under the pointer (null when the pointer is outside every region)
 * @property {string|null} focus    the region that reads as hovered: the pointer's region while it moves (null over
 *                                  nothing); arrows move it by geometry (from the first enabled region when null)
 * @property {string|null} pressed  region the pointer (or confirm) is holding down
 * @property {string|null} clicked  region clicked this tick
 * @property {boolean} back         cancel pressed this tick
 * @property {boolean} byKeys       the focus was last moved by keys (draw a focus ring, hide the hover tooltip …)
 * @property {(id: string) => UiState} state   for drawing: disabled > press > hover (focus) > idle
 * @property {(id: string) => { x: number, y: number, w: number, h: number } | null} rect
 * @property {(x: number, y: number) => string|null} at   topmost enabled region at view px
 */

/**
 * Hit regions for UI screens and menus built from your own layout: hover, press, click and keyboard focus with
 * one state per region. Keys: the theme's up / down / left / right move the focus to the nearest region in that
 * direction, confirm clicks it (and reads as `press` while held), cancel sets `back`. No allocation per tick for
 * regions that already exist. One component owns the keys at a time: `keys: false` makes the regions pointer-only
 * (e.g. when a menu on the same screen reads the arrows). `unit`: px per UI unit of the batch the regions are drawn on
 * (scaleUi; default 1): regions are then given in units, like everything drawn through that batch.
 * @param {{ theme?: UiTheme, keys?: boolean, unit?: number }} [o]
 * @returns {UiHits}
 */
export function createUiHits(o = {}) {
  const ACT = (o.theme ?? DEFAULT_UI_THEME).actions, KEYS = o.keys !== false, HU = Math.max(1, Math.round(o.unit ?? 1));
  /** @type {{ id: string, x: number, y: number, w: number, h: number, disabled: boolean }[]} */
  const list = [];
  /** @type {Map<string, number>} */
  const index = new Map();
  let keyHeld = false;
  const reindex = () => { index.clear(); for (let i = 0; i < list.length; i++) index.set(list[i].id, i); };
  /** @param {string} id */
  const get = (id) => { const i = index.get(id); return i === undefined ? null : list[i]; };

  /** nearest enabled region from the focus in a direction @param {number} dx @param {number} dy */
  function nav(dx, dy) {
    const f = hits.focus !== null ? get(hits.focus) : null;
    if (!f) { for (const r of list) if (!r.disabled) return r.id; return null; }
    const fx = f.x + f.w / 2, fy = f.y + f.h / 2;
    let best = null, bs = Infinity;
    for (const r of list) {
      if (r.disabled || r === f) continue;
      const ex = r.x + r.w / 2 - fx, ey = r.y + r.h / 2 - fy;
      const along = ex * dx + ey * dy, across = Math.abs(ex * dy) + Math.abs(ey * dx);
      if (along <= 0) continue;
      const sc = along + 2 * across;
      if (sc < bs) { bs = sc; best = r.id; }
    }
    return best ?? hits.focus;
  }

  /** @type {UiHits} */
  const hits = {
    hover: null, focus: null, pressed: null, clicked: null, back: false, byKeys: false,
    add(id, x, y, w, h, disabled = false) {
      const r = get(id);
      if (r) { r.x = x; r.y = y; r.w = w; r.h = h; r.disabled = disabled; return; }
      list.push({ id, x, y, w, h, disabled });
      index.set(id, list.length - 1);
    },
    remove(id) {
      const i = index.get(id);
      if (i === undefined) return;
      list.splice(i, 1); reindex();
      if (hits.focus === id) hits.focus = null;
      if (hits.hover === id) hits.hover = null;
      if (hits.pressed === id) hits.pressed = null;
    },
    clear() { list.length = 0; index.clear(); hits.hover = hits.focus = hits.pressed = hits.clicked = null; },
    setDisabled(id, disabled) { const r = get(id); if (r) r.disabled = disabled; },
    rect(id) { return get(id); },
    at(x, y) {
      for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i];
        if (!r.disabled && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r.id;
      }
      return null;
    },
    update(input) {
      hits.clicked = null; hits.back = false;
      if (hits.focus !== null && (!get(hits.focus) || /** @type {any} */ (get(hits.focus)).disabled)) hits.focus = null;
      const p = input && input.pointer;
      if (p) {
        hits.hover = p.inside ? hits.at(Math.floor(p.x / HU), Math.floor(p.y / HU)) : null;
        // the pointer owns the highlight while it moves: over nothing (or a disabled region) nothing is lit
        if (p.moved || p.pressed) { hits.focus = hits.hover; hits.byKeys = false; }
        if (p.pressed) hits.pressed = hits.hover;
        if (p.released) {
          if (hits.pressed !== null && hits.pressed === hits.hover) hits.clicked = hits.pressed;
          hits.pressed = null;
        }
      }
      if (input && KEYS) {
        let k = null;
        if (uiPressed(input, ACT.up)) k = nav(0, -1);
        else if (uiPressed(input, ACT.down)) k = nav(0, 1);
        else if (uiPressed(input, ACT.left)) k = nav(-1, 0);
        else if (uiPressed(input, ACT.right)) k = nav(1, 0);
        if (k !== null) { hits.focus = k; hits.byKeys = true; }
        if (hits.focus !== null && uiPressed(input, ACT.confirm)) { keyHeld = true; hits.pressed = hits.focus; }
        if (keyHeld && !uiHeld(input, ACT.confirm)) {
          keyHeld = false;
          if (hits.pressed !== null && hits.pressed === hits.focus) hits.clicked = hits.pressed;
          if (!(p && p.down)) hits.pressed = null;
        }
        if (uiPressed(input, ACT.cancel)) hits.back = true;
      }
      return hits.clicked;
    },
    state(id) {
      const r = get(id);
      if (!r) return 'idle';
      if (r.disabled) return 'disabled';
      if (hits.pressed === id && (hits.hover === id || keyHeld)) return 'press';
      if (hits.focus === id) return 'hover';
      return 'idle';
    },
  };
  return hits;
}

/** @type {WeakMap<UiTheme, Record<UiState, PanelStyle>>} */
const _buttonStyles = new WeakMap();
/** @param {UiTheme} th */
function buttonStyles(th) {
  let s = _buttonStyles.get(th);
  if (s) return s;
  const base = th.panels.tag;
  s = {
    idle: base,
    hover: { ...base, fill: uiMix(th.fill, th.accent, 0.22), frame: th.accent, frameLo: th.frame },
    press: { ...base, fill: uiMix(th.fill, th.ink, 0.35), frame: th.accent, frameLo: th.frameLo },
    disabled: { ...base, fill: uiMix(th.fill, th.ink, 0.25), frame: th.frameLo, frameLo: th.frameLo },
  };
  _buttonStyles.set(th, s);
  return s;
}
/** @type {TextOpts} */
const _bt = { font: FONT_UI, color: 0, align: 'center', alpha: 1, shadow: null };

/**
 * A button in one of four states (from hits.state(id)): idle, hover (also keyboard focus), press (drawn 1 px lower,
 * darker) and disabled. The label is centred; text and frame colours come from the theme.
 * @param {UiBatch} ui @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {string} label @param {UiState} [state] @param {UiTheme} [theme] @param {number} [alpha]
 */
export function drawButton(ui, x, y, w, h, label, state = 'idle', theme = DEFAULT_UI_THEME, alpha = 1) {
  const st = buttonStyles(theme)[state] ?? buttonStyles(theme).idle;
  const dy = state === 'press' ? 1 : 0;
  if (state !== 'press') ui.rect(Math.round(x) + 1, Math.round(y + h), Math.round(w) - 2, 1, theme.ink, 0.6 * alpha);   // drop lip
  panel(ui, x, y + dy, w, h, st, alpha);
  _bt.font = theme.font; _bt.alpha = alpha; _bt.shadow = state === 'disabled' ? null : theme.shadow;
  _bt.color = state === 'disabled' ? theme.textOff : state === 'idle' ? theme.text : theme.textHi;
  drawText(ui, label, Math.round(x + w / 2), Math.round(y + dy + (h - theme.font.height) / 2), _bt);
}

const POINTER_ART = 'X...../XX..../XoX.../XooX../XoooX./XooooX/XooXXX/XoX.../XX..../X.....';
/** @type {WeakMap<UiTheme, { out: Icon, press: Icon }>} */
const _pointerIcons = new WeakMap();

/**
 * Draw a pixel arrow cursor with its tip at the pointer (view px). Headless captures have no OS cursor: draw this
 * in drawUi whenever a recording shows mouse use. Pressed = the fill takes the accent colour.
 * @param {UiBatch} ui @param {UiPointer | { x: number, y: number, down?: boolean, inside?: boolean }} p
 * @param {UiTheme} [theme] @param {number} [alpha]
 */
export function drawPointer(ui, p, theme = DEFAULT_UI_THEME, alpha = 1) {
  if (p.inside === false || p.x < 0) return;
  let ic = _pointerIcons.get(theme);
  if (!ic) {
    ic = { out: makeIcon(POINTER_ART, { X: theme.ink, o: theme.textHi }), press: makeIcon(POINTER_ART, { X: theme.ink, o: theme.accent }) };
    _pointerIcons.set(theme, ic);
  }
  const pu = /** @type {any} */ (ui).unit || 1;                 // the pointer is in view px; a scaled batch draws in units
  drawIcon(ui, p.down ? ic.press : ic.out, Math.floor(p.x / pu), Math.floor(p.y / pu), alpha);
}

export { FONT_UI, FONT_TINY, FONT_BOLD };
