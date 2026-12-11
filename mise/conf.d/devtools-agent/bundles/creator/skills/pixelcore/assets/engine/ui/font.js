// @ts-check
// Pixel fonts defined in code as string-art (no image files).
//
//   FONT_UI    5×7 caps, 1 px strokes, clipped corners; lowercase renders as 4×5 small-caps
//   FONT_BOLD  the same forms emboldened to 2 px stems; headings
//   FONT_TINY  3×5 caps for map labels, counters, legends
//
// All fonts are proportional with kerning pairs. Glyph bitmaps are stable Uint8Array instances
// (0/1, row-major) so a UiBatch can cache them by identity. Nothing here allocates per draw call.
//
//   measure(text, font?)                         -> px width of the widest line ('\n' aware)
//   draw(ui, text, x, y, { font, color, alpha, shadow, outline, align, maxWidth, lineHeight, maxChars })
//   wrap(text, maxWidth, font?)                  -> string[]   (allocates: cache the result)
//   textHeight(text, { font, maxWidth, lineHeight })
//   createTypewriter({ cps, onChar })            -> reveal helper for dialogue
//   scaleFont(font, n)                           -> integer-scaled copy (cached)
//   stampText(pixelBuf, text, x, y, { color, font, align, mirror })  -> bake text into a layer (uses its brush)

/** @typedef {import('./uimock.js').UiBatch} UiBatch */
/** @typedef {{ bits: Uint8Array|null, w: number, h: number, adv: number, yo: number }} Glyph */
/**
 * @typedef {object} Font
 * @property {string} name
 * @property {number} height      cap height in px
 * @property {number} lineHeight  default line advance
 * @property {number} space       advance of ' '
 * @property {Map<number, Glyph>} glyphs  keyed by UTF-16 code unit
 * @property {Map<number, number>} kern   key = (a << 16) | b -> px adjustment
 * @property {Glyph} missing
 * @property {number} scale
 */
/**
 * @typedef {object} TextOpts
 * @property {Font} [font]
 * @property {number} [color]       0xRRGGBB (default TEXT)
 * @property {number} [alpha]
 * @property {number|null} [shadow] colour of a 1 px drop shadow (down-right), null/undefined = none
 * @property {number|null} [outline] colour of a 1 px outline (4 neighbours)
 * @property {'left'|'center'|'right'} [align]  x is the left edge / centre / right edge
 * @property {number} [maxWidth]    word-wrap width in px
 * @property {number} [lineHeight]
 * @property {number} [maxChars]    draw only the first N characters (typewriter); wrapping is unaffected
 */

/** Symbols mapped onto BMP code points (use in strings: `${SYM.heart} 5`). */
export const SYM = Object.freeze({
  left: '\u25C0', right: '\u25B6', up: '\u25B2', down: '\u25BC',
  arrowL: '\u2190', arrowR: '\u2192', arrowU: '\u2191', arrowD: '\u2193',
  heart: '\u2665', bolt: '\u26A1', diamond: '\u25C6', dot: '\u2022',
  ellipsis: '\u2026', times: '\u00D7', check: '\u2713', cursor: '\uE002',
});

/** Default ink: a neutral light grey (pass your theme's text colour). */
const DEFAULT_COLOR = 0xe6e6e6;

// ---------------------------------------------------------------------------------------------
// Glyph art. Rows are separated by '/', '#' = ink. Rows beyond the cap height are descenders.
// ---------------------------------------------------------------------------------------------

/** 5×7 capitals, digits, punctuation, symbols. */
const UI_ART = {
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
  B: '####./#...#/#...#/####./#...#/#...#/####.',
  C: '.####/#..../#..../#..../#..../#..../.####',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.',
  E: '#####/#..../#..../####./#..../#..../#####',
  F: '#####/#..../#..../####./#..../#..../#....',
  G: '.####/#..../#..../#.###/#...#/#...#/.####',
  H: '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  I: '###/.#./.#./.#./.#./.#./###',
  J: '..###/...#./...#./...#./...#./#..#./.##..',
  K: '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  N: '#...#/##..#/##..#/#.#.#/#..##/#..##/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....',
  Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.',
  T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/.#.#./.#.#./..#..',
  W: '#...#/#...#/#...#/#.#.#/#.#.#/#.#.#/.#.#.',
  X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..',
  Z: '#####/....#/...#./..#../.#.../#..../#####',
  0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
  1: '.#./##./.#./.#./.#./.#./###',
  2: '.###./#...#/....#/...#./..#../.#.../#####',
  3: '####./....#/....#/.###./....#/....#/####.',
  4: '...#./..##./.#.#./#..#./#####/...#./...#.',
  5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '.###./#..../#..../####./#...#/#...#/.###.',
  7: '#####/....#/...#./...#./..#../..#../..#..',
  8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/....#/.###.',
  '.': './././././#/#',
  ',': './././././#/#/#',
  ':': './#/#/././#/#',
  ';': './#/#/././#/#/#',
  '!': '#/#/#/#/#/./#',
  '?': '.###./#...#/....#/..##./..#../...../..#..',
  "'": '#/#',
  '"': '#.#/#.#',
  '-': '..../..../..../####',
  '+': '...../..#../..#../#####/..#../..#..',
  '/': '....#/....#/...#./..#../.#.../#..../#....',
  '\\': '#..../#..../.#.../..#../...#./....#/....#',
  '(': '.#/#./#./#./#./#./.#',
  ')': '#./.#/.#/.#/.#/.#/#.',
  '[': '##/#./#./#./#./#./##',
  ']': '##/.#/.#/.#/.#/.#/##',
  '%': '##..#/##.#./...#./..#../.#.../.#.##/#..##',
  '#': '.#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.',
  '*': '...../#.#.#/.###./#####/.###./#.#.#',
  '=': '..../..../####/..../####',
  '<': '...#/..#./.#../#.../.#../..#./...#',
  '>': '#.../.#../..#./...#/..#./.#../#...',
  '_': '...../...../...../...../...../...../#####',
  '`': '#./.#',
  '{': '.##/.#./.#./#../.#./.#./.##',
  '}': '##./.#./.#./..#/.#./.#./##.',
  '&': '.##../#..#./#..#./.##../#.#.#/#..#./.##.#',
  '@': '.###./#...#/#.###/#.#.#/#.###/#..../.####',
  '$': '..#../.####/#.#../.###./..#.#/####./..#..',
  '~': '...../...../.#..#/#.##.',
  '^': '.#./#.#',
  '|': '#/#/#/#/#/#/#',
  '\u25C0': '...#/..##/.###/####/.###/..##/...#',
  '\u25B6': '#.../##../###./####/###./##../#...',
  '\u25B2': '......./...#.../..###../.#####./#######',
  '\u25BC': '......./......./#######/.#####./..###../...#...',
  '\u2190': '...../..#../.#.../#####/.#.../..#..',
  '\u2192': '...../..#../...#./#####/...#./..#..',
  '\u2191': '..#../.###./#.#.#/..#../..#../..#../..#..',
  '\u2193': '..#../..#../..#../..#../#.#.#/.###./..#..',
  '\u2665': '......./.##.##./#######/#######/.#####./..###../...#...',
  '\u26A1': '...##/..##./.##../#####/..##./.##../##...',
  '\uE002': '#..../##.../###../####./###../##.../#....',
  '\u25C6': '...../..#../.###./#####/.###./..#..',
  '\u2022': '.../.../.#./###/.#.',
  '\u2026': '...../...../...../...../...../...../#.#.#',
  '\u00D7': '.../.../#.#/.#./#.#',
  '\u2713': '...../....#/...#./#.#../.#...',
  // typographic punctuation: dashes, curly quotes, degree, middle dot, minus, divide, plus-minus
  '\u2013': '...../...../...../#####',
  '\u2014': '......./......./......./#######',
  '\u2018': '.#/##',
  '\u2019': '##/#.',
  '\u201C': '.#.#/####',
  '\u201D': '####/#.#.',
  '\u00B0': '.#./#.#/.#.',
  '\u00B7': './././#',
  '\u2212': '..../..../..../####',
  '\u00F7': '...../..#../...../#####/...../..#..',
  '\u00B1': '...../..#../..#../#####/..#../..#../#####',
};

/** 4×5 small-caps used for lowercase in the UI font (sit on the baseline). */
const UI_SMALL_ART = {
  a: '.##./#..#/####/#..#/#..#',
  b: '###./#..#/###./#..#/###.',
  c: '.###/#.../#.../#.../.###',
  d: '###./#..#/#..#/#..#/###.',
  e: '####/#.../###./#.../####',
  f: '####/#.../###./#.../#...',
  g: '.###/#.../#.##/#..#/.###',
  h: '#..#/#..#/####/#..#/#..#',
  i: '#/#/#/#/#',
  j: '..#/..#/..#/#.#/.#.',
  k: '#..#/#.#./##../#.#./#..#',
  l: '#../#../#../#../###',
  m: '#...#/##.##/#.#.#/#...#/#...#',
  n: '#..#/##.#/#.##/#..#/#..#',
  o: '.##./#..#/#..#/#..#/.##.',
  p: '###./#..#/###./#.../#...',
  q: '.##./#..#/#..#/#.#./.#.#',
  r: '###./#..#/###./#.#./#..#',
  s: '.###/#.../.##./...#/###.',
  t: '###/.#./.#./.#./.#.',
  u: '#..#/#..#/#..#/#..#/.##.',
  v: '#...#/#...#/.#.#./.#.#./..#..',
  w: '#...#/#...#/#.#.#/#.#.#/.#.#.',
  x: '#..#/#..#/.##./#..#/#..#',
  y: '#.#/#.#/.#./.#./.#.',
  z: '####/...#/.##./#.../####',
};

/** Hand-drawn replacements where automatic emboldening closes counters. */
const BOLD_ART = {
  M: '##...##/###.###/#######/##.#.##/##...##/##...##/##...##',
  N: '##..##/###.##/###.##/######/##.###/##.###/##..##',
  W: '##...##/##...##/##...##/##.#.##/##.#.##/#######/.##.##.',
  X: '##..##/##..##/.####./..##../.####./##..##/##..##',
  K: '##..##/##.##./####../###.../####../##.##./##..##',
  V: '##..##/##..##/##..##/##..##/.####./.####./..##..',
  Y: '##..##/##..##/.####./..##../..##../..##../..##..',
  Z: '######/...###/...##./..##../.##.../###.../######',
  0: '.####./##..##/##.###/######/###.##/##..##/.####.',
  2: '.####./##..##/....##/...##./..##../.##.../######',
  4: '...##./..###./.####./##.##./######/...##./...##.',
  7: '######/....##/...##./...##./..##../..##../..##..',
  '%': '##..##/##.##./...##./..##../.##.../.##.##/##..##',
  '#': '.##.##./.##.##./#######/.##.##./#######/.##.##./.##.##.',
  '*': '....../#.##.#/.####./######/.####./#.##.#',
  '/': '....##/....##/...##./..##../.##.../##..../##....',
  '?': '.####./##..##/....##/...##./..##../....../..##..',
  '&': '.###../##.##./##.##./.###../##.###/##.##./.###.#',
  '@': '.####./##..##/##.###/##.#.#/##.###/##..../.#####',
  '\u2665': '......./.##.##./#######/#######/.#####./..###../...#...',
  '\u26A1': '...###/..###./.###../######/..###./.###../###...',
  '\u25C0': '...#/..##/.###/####/.###/..##/...#',
  '\u25B6': '#.../##../###./####/###./##../#...',
  '\u25B2': '......./...#.../..###../.#####./#######',
  '\u25BC': '......./......./#######/.#####./..###../...#...',
  '\uE002': '#..../##.../###../####./###../##.../#....',
  '\u25C6': '...../..#../.###./#####/.###./..#..',
  '\u2713': '....../....##/...##./##.##./.###../..#...',
  '\u2026': '......../......../......../......../......../##.##.##/##.##.##',
  '\u00B0': '.##./#..#/#..#/.##.',
};

/** 3×5 tiny font (caps only; lowercase maps to caps). */
const TINY_ART = {
  A: '.#./#.#/###/#.#/#.#', B: '##./#.#/##./#.#/##.', C: '.##/#../#../#../.##', D: '##./#.#/#.#/#.#/##.',
  E: '###/#../##./#../###', F: '###/#../##./#../#..', G: '.##/#../#.#/#.#/.##', H: '#.#/#.#/###/#.#/#.#',
  I: '#/#/#/#/#', J: '..#/..#/..#/#.#/.#.', K: '#.#/#.#/##./#.#/#.#', L: '#../#../#../#../###',
  M: '#...#/##.##/#.#.#/#...#/#...#', N: '#..#/##.#/#.##/#..#/#..#', O: '.#./#.#/#.#/#.#/.#.',
  P: '##./#.#/##./#../#..', Q: '.#./#.#/#.#/#.#/.##', R: '##./#.#/##./#.#/#.#', S: '.##/#../.#./..#/##.',
  T: '###/.#./.#./.#./.#.', U: '#.#/#.#/#.#/#.#/###', V: '#.#/#.#/#.#/#.#/.#.',
  W: '#...#/#...#/#.#.#/#.#.#/.#.#.', X: '#.#/#.#/.#./#.#/#.#', Y: '#.#/#.#/.#./.#./.#.',
  Z: '###/..#/.#./#../###',
  0: '###/#.#/#.#/#.#/###', 1: '.#/##/.#/.#/.#', 2: '##./..#/.#./#../###', 3: '##./..#/.#./..#/##.',
  4: '#.#/#.#/###/..#/..#', 5: '###/#../##./..#/##.', 6: '.##/#../###/#.#/###', 7: '###/..#/.#./.#./.#.',
  8: '###/#.#/###/#.#/###', 9: '###/#.#/###/..#/##.',
  '.': './././#', ',': './././#/#', ':': './#/./#', '!': '#/#/#/./#', '?': '##./..#/.#./.../.#.',
  '-': '.../.../###', '+': '.../.#./###/.#.', '/': '..#/..#/.#./#../#..', '(': '.#/#./#./#./.#', ')': '#./.#/.#/.#/#.',
  "'": '#/#', '%': '#.#/..#/.#./#../#.#', '=': '.../###/.../###', '<': '..#/.#./#../.#./..#', '>': '#../.#./..#/.#./#..',
  '[': '##/#./#./#./##', ']': '##/.#/.#/.#/##', '_': '.../.../.../.../###', '*': '.../#.#/.#./#.#',
  '\u25C0': '..#/.##/###/.##/..#', '\u25B6': '#../##./###/##./#..', '\u25B2': '...../..#../.###./#####',
  '\u25BC': '...../#####/.###./..#..', '\u2665': '#.#/###/###/.#.', '\u26A1': '..#/.#./###/.#./#..',
  '\u25C6': '.../.#./###/.#.', '\u2022': '.../.../#', '\u00D7': '.../#.#/.#./#.#',
  '\u2713': '.../..#/#.#/.#.', '\uE002': '#../##./###/##./#..',
  '"': '#.#/#.#', '#': '#.#/###/#.#/###/#.#', '$': '.##/##./.#./.##/##.', '&': '.#./#.#/.#./#.#/.##',
  ';': './#/./#/#', '@': '.##./#..#/#.##/#.../.###', '\\': '#../#../.#./..#/..#', '^': '.#./#.#', '`': '#./.#',
  '{': '.#/.#/#./.#/.#', '|': '#/#/#/#/#', '}': '#./#./.#/#./#.', '~': '..../..../.#.#/#.#.',
  '\u2190': '..#../.#.../#####/.#.../..#..', '\u2192': '..#../...#./#####/...#./..#..',
  '\u2191': '..#../.###./#.#.#/..#../..#..', '\u2193': '..#../..#../#.#.#/.###./..#..',
  '\u2026': '...../...../...../...../#.#.#',
  '\u2013': '..../..../####', '\u2014': '....../....../######', '\u2018': '.#/##', '\u2019': '##/#.',
  '\u201C': '.#.#/####', '\u201D': '####/#.#.', '\u00B0': '.#./#.#/.#.', '\u00B7': '././#', '\u2212': '.../.../###',
  '\u00F7': '.#./.../###/.../.#.', '\u00B1': '.#./###/.#./.../###',
};

/** Characters with no art of their own drawn with another glyph (code unit -> stand-in character). */
const STAND_IN = {
  '\u201A': ',', '\u201E': '"', '\u2032': "'", '\u2033': '"', '\u2010': '-', '\u2011': '-', '\u2012': '-',
  '\u2015': '\u2014', '\u2039': '<', '\u203A': '>', '\u00AB': '<', '\u00BB': '>', '\u2715': '\u00D7', '\u2716': '\u00D7',
  '\u2219': '\u00B7', '\u00B4': "'", '\u02BC': '\u2019',
};

/** @param {Map<number, Glyph>} glyphs @param {number} space  blank NBSP + the stand-ins (once, at build) */
function addStandIns(glyphs, space) {
  glyphs.set(0xa0, { bits: null, w: 0, h: 0, adv: space, yo: 0 });           // no-break space
  for (const [ch, to] of Object.entries(STAND_IN)) {
    const g = glyphs.get(to.charCodeAt(0));
    if (g && !glyphs.has(ch.charCodeAt(0))) glyphs.set(ch.charCodeAt(0), g);
  }
}

// ---------------------------------------------------------------------------------------------
// Font construction
// ---------------------------------------------------------------------------------------------

/**
 * Parse '/'-separated string-art into a glyph.
 * @param {string} art @param {number} [yo] rows to shift down
 * @returns {Glyph}
 */
function parseGlyph(art, yo = 0) {
  const rows = art.split('/');
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;
  // trim empty leading rows into the y offset so bitmaps stay tight
  let first = 0;
  while (first < rows.length - 1 && !rows[first].includes('#')) first++;
  const h = rows.length - first;
  const bits = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const r = rows[first + j];
    for (let i = 0; i < r.length; i++) if (r.charCodeAt(i) === 35) bits[j * w + i] = 1;
  }
  return { bits, w, h, adv: w + 1, yo: yo + first };
}

/** Thicken every stem by one pixel to the right. @param {Glyph} g @returns {Glyph} */
function embolden(g) {
  const w = g.w + 1, h = g.h;
  const src = /** @type {Uint8Array} */ (g.bits);
  const bits = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < g.w; i++) {
      if (src[j * g.w + i]) { bits[j * w + i] = 1; bits[j * w + i + 1] = 1; }
    }
  }
  return { bits, w, h, adv: w + 1, yo: g.yo };
}

/**
 * @param {string} pairs space separated two-char pairs
 * @param {number} dx
 * @param {Map<number, number>} out
 */
function addKern(pairs, dx, out) {
  for (const p of pairs.split(' ')) {
    if (p.length !== 2) continue;
    out.set((p.charCodeAt(0) << 16) | p.charCodeAt(1), dx);
  }
}

const KERN_CAPS = 'LT LV LY TA AT AV VA AY YA TJ FA PA FJ PJ VJ YJ WA AW T. T, Y. Y, V. V, P. P, F. F, W. W, 7. 7, L\' A\' \'A /A A\\ T- -T Y- -Y';
const KERN_SMALL = 'lt lv ly ta at av va ay ya tj fa pa fj pj Ta Tc Td Te Tg To Tq Ts Va Ya Fa Pa Ty Tu Tr Tm Tn t. t, y. y, v. v, p. p, f. f, r. r,';

/** @returns {Font} */
function buildUiFont() {
  /** @type {Map<number, Glyph>} */
  const glyphs = new Map();
  for (const [ch, art] of Object.entries(UI_ART)) glyphs.set(ch.charCodeAt(0), parseGlyph(art));
  for (const [ch, art] of Object.entries(UI_SMALL_ART)) glyphs.set(ch.charCodeAt(0), parseGlyph(art, 2));
  /** @type {Map<number, number>} */
  const kern = new Map();
  addKern(KERN_CAPS, -1, kern);
  addKern(KERN_SMALL, -1, kern);
  addKern("L'", -2, kern);
  addStandIns(glyphs, 4);
  return { name: 'ui', height: 7, lineHeight: 10, space: 4, glyphs, kern, missing: parseGlyph('####/#..#/#..#/#..#/#..#/#..#/####'), scale: 1 };
}

/** @param {Font} base @returns {Font} */
function buildBoldFont(base) {
  /** @type {Map<number, Glyph>} */
  const glyphs = new Map();
  for (const [code, g] of base.glyphs) {
    // lowercase in the bold face is drawn as full caps (the bold face is caps-only)
    if (code >= 97 && code <= 122) continue;
    glyphs.set(code, embolden(g));
  }
  for (const [ch, art] of Object.entries(BOLD_ART)) glyphs.set(ch.charCodeAt(0), parseGlyph(art));
  for (let c = 97; c <= 122; c++) glyphs.set(c, /** @type {Glyph} */ (glyphs.get(c - 32)));
  /** @type {Map<number, number>} */
  const kern = new Map();
  addKern(KERN_CAPS, -1, kern);
  addKern(KERN_CAPS.toLowerCase(), -1, kern);
  addStandIns(glyphs, 5);
  return { name: 'bold', height: 7, lineHeight: 11, space: 5, glyphs, kern, missing: parseGlyph('#####/#...#/#...#/#...#/#...#/#...#/#####'), scale: 1 };
}

/** @returns {Font} */
function buildTinyFont() {
  /** @type {Map<number, Glyph>} */
  const glyphs = new Map();
  for (const [ch, art] of Object.entries(TINY_ART)) glyphs.set(ch.charCodeAt(0), parseGlyph(art));
  for (let c = 97; c <= 122; c++) glyphs.set(c, /** @type {Glyph} */ (glyphs.get(c - 32)));
  /** @type {Map<number, number>} */
  const kern = new Map();
  addKern('LT LY LV TA AT TJ', -1, kern);
  addKern('lt ly lv ta at tj', -1, kern);
  addStandIns(glyphs, 3);
  return { name: 'tiny', height: 5, lineHeight: 7, space: 3, glyphs, kern, missing: parseGlyph('###/#.#/#.#/#.#/###'), scale: 1 };
}

export const FONT_UI = buildUiFont();
export const FONT_BOLD = buildBoldFont(FONT_UI);
export const FONT_TINY = buildTinyFont();

/** @type {Map<string, Font>} */
const scaledCache = new Map();

/**
 * Integer-scaled copy of a font (nearest), cached per (font, n).
 * @param {Font} font @param {number} n
 * @returns {Font}
 */
export function scaleFont(font, n) {
  n = Math.max(1, Math.round(n));
  if (n === 1) return font;
  const key = font.name + '@' + n;
  const hit = scaledCache.get(key);
  if (hit) return hit;
  /** @type {Map<Glyph, Glyph>} */
  const done = new Map();
  /** @param {Glyph} g */
  const up = (g) => {
    let o = done.get(g);
    if (o) return o;
    if (!g.bits) { o = { bits: null, w: 0, h: 0, adv: g.adv * n, yo: 0 }; done.set(g, o); return o; }
    const src = g.bits;
    const w = g.w * n, h = g.h * n;
    const bits = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) bits[j * w + i] = src[((j / n) | 0) * g.w + ((i / n) | 0)];
    o = { bits, w, h, adv: g.adv * n, yo: g.yo * n };
    done.set(g, o);
    return o;
  };
  /** @type {Map<number, Glyph>} */
  const glyphs = new Map();
  for (const [code, g] of font.glyphs) glyphs.set(code, up(g));
  /** @type {Map<number, number>} */
  const kern = new Map();
  for (const [k, v] of font.kern) kern.set(k, v * n);
  /** @type {Font} */
  const f = {
    name: key, height: font.height * n, lineHeight: font.lineHeight * n, space: font.space * n,
    glyphs, kern, missing: up(font.missing), scale: n,
  };
  scaledCache.set(key, f);
  return f;
}

// ---------------------------------------------------------------------------------------------
// Measuring / wrapping (allocation-free core)
// ---------------------------------------------------------------------------------------------

/** Characters drawn as the missing-glyph box so far (each is warned about once). @type {Set<string>} */
const MISSING = new Set();

/**
 * The glyph for code unit c. A character with no art falls back once to its base letter (é -> e, Å -> A: Unicode
 * decomposition) and is cached; anything else draws as the font's box and is warned about ONCE (console.warn), so a
 * dash or quote typed in a string never shows as a silent box. Allocates only on the first miss of a character.
 * @param {Font} font @param {number} c
 */
function glyphOf(font, c) {
  const g = font.glyphs.get(c);
  if (g) return g;
  const ch = String.fromCharCode(c), base = ch.normalize('NFD').charCodeAt(0);
  let r = base !== c ? font.glyphs.get(base) : undefined;
  if (!r) {
    r = font.missing;
    if (!MISSING.has(ch)) {
      MISSING.add(ch);
      console.warn(`ui font: no glyph for "${ch}" (U+${c.toString(16).toUpperCase().padStart(4, '0')}) in font ${font.name}: it draws as a box. Write it in ASCII or add art to ui/font.js`);
    }
  }
  font.glyphs.set(c, r);
  return r;
}

/** The characters that have drawn as the missing-glyph box (for a check before delivery). @returns {string[]} */
export function missingGlyphs() { return [...MISSING]; }

let _lineW = 0;      // width of the line found by lineEnd()
let _nextStart = 0;  // index where the following line starts

/**
 * Advance of code unit `c` following `prev` (0 = line start), kerning included.
 * @param {Font} font @param {number} prev @param {number} c
 */
function advance(font, prev, c) {
  if (c === 32) return font.space;
  const g = glyphOf(font, c);
  let a = g.adv;
  if (prev) { const k = font.kern.get((prev << 16) | c); if (k) a += k; }
  return a;
}

/**
 * Width in px of text[i0, i1) on one line (no trailing gap).
 * @param {Font} font @param {string} text @param {number} i0 @param {number} i1
 */
export function measureRange(font, text, i0, i1) {
  let w = 0, prev = 0, last = 0;
  for (let i = i0; i < i1; i++) {
    const c = text.charCodeAt(i);
    w += advance(font, prev, c);
    prev = c; last = c;
  }
  if (last && last !== 32) w -= font.scale; // drop the trailing inter-glyph gap
  return w < 0 ? 0 : w;
}

/**
 * Find the end (exclusive) of the line starting at `start`; sets _lineW/_nextStart.
 * Breaks at '\n', or at the last space that keeps the line within maxWidth (long words overflow).
 * @param {Font} font @param {string} text @param {number} start @param {number} maxWidth
 */
function lineEnd(font, text, start, maxWidth) {
  const n = text.length;
  let w = 0, prev = 0;
  let breakAt = -1, breakW = 0;
  let i = start;
  for (; i < n; i++) {
    const c = text.charCodeAt(i);
    if (c === 10) { _lineW = trimW(font, w, prev); _nextStart = i + 1; return i; }
    if (c === 32) { breakAt = i; breakW = trimW(font, w, prev); }
    const a = advance(font, prev, c);
    if (maxWidth > 0 && c !== 32 && w + a - font.scale > maxWidth && breakAt >= 0) {
      _lineW = breakW;
      let ns = breakAt;
      while (ns < n && text.charCodeAt(ns) === 32) ns++;
      _nextStart = ns;
      return breakAt;
    }
    w += a; prev = c;
  }
  _lineW = trimW(font, w, prev);
  _nextStart = n;
  return n;
}

/** @param {Font} font @param {number} w @param {number} prev */
function trimW(font, w, prev) { return prev && prev !== 32 ? w - font.scale : w; }

/**
 * Width in px of the widest line of `text` ('\n' aware, no wrapping).
 * @param {string} text @param {Font} [font]
 */
export function measure(text, font = FONT_UI) {
  let best = 0, i = 0;
  const n = text.length;
  if (n === 0) return 0;
  do {
    lineEnd(font, text, i, 0);
    if (_lineW > best) best = _lineW;
    i = _nextStart;
  } while (i < n);
  return best;
}

/**
 * Number of lines `text` occupies when wrapped to maxWidth (0 = no wrap).
 * @param {string} text @param {number} [maxWidth] @param {Font} [font]
 */
export function countLines(text, maxWidth = 0, font = FONT_UI) {
  let lines = 0, i = 0;
  const n = text.length;
  if (n === 0) return 0;
  do { lineEnd(font, text, i, maxWidth); i = _nextStart; lines++; } while (i < n);
  if (text.charCodeAt(n - 1) === 10) lines++;
  return lines;
}

/**
 * Pixel height of wrapped text (cap height of the last line included, no trailing leading).
 * @param {string} text @param {{ font?: Font, maxWidth?: number, lineHeight?: number }} [opts]
 */
export function textHeight(text, opts = {}) {
  const font = opts.font || FONT_UI;
  const lh = opts.lineHeight || font.lineHeight;
  const lines = countLines(text, opts.maxWidth || 0, font);
  return lines <= 0 ? 0 : (lines - 1) * lh + font.height;
}

/**
 * Word-wrap into an array of lines. Allocates: call once and cache.
 * @param {string} text @param {number} maxWidth @param {Font} [font]
 * @returns {string[]}
 */
export function wrap(text, maxWidth, font = FONT_UI) {
  /** @type {string[]} */
  const out = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const e = lineEnd(font, text, i, maxWidth);
    out.push(text.slice(i, e));
    i = _nextStart;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------

/**
 * @param {UiBatch} ui @param {Font} font @param {string} text @param {number} i0 @param {number} i1
 * @param {number} x @param {number} y @param {number} color @param {number} alpha
 */
function drawRange(ui, font, text, i0, i1, x, y, color, alpha) {
  let prev = 0;
  for (let i = i0; i < i1; i++) {
    const c = text.charCodeAt(i);
    if (c === 32) { x += font.space; prev = c; continue; }
    const g = glyphOf(font, c);
    if (prev) { const k = font.kern.get((prev << 16) | c); if (k) x += k; }
    if (g.bits) ui.bitmap(g.bits, g.w, g.h, x, y + g.yo, color, alpha);
    x += g.adv; prev = c;
  }
  return x;
}

/**
 * Draw text. Returns the y of the line after the last one drawn.
 * `x` is the left edge, centre or right edge depending on `align`.
 * @param {UiBatch} ui @param {string} text @param {number} x @param {number} y @param {TextOpts} [opts]
 */
export function draw(ui, text, x, y, opts) {
  const font = (opts && opts.font) || FONT_UI;
  const color = opts && opts.color !== undefined ? opts.color : DEFAULT_COLOR;
  const alpha = opts && opts.alpha !== undefined ? opts.alpha : 1;
  const shadow = opts ? opts.shadow : undefined;
  const outline = opts ? opts.outline : undefined;
  const align = (opts && opts.align) || 'left';
  const maxWidth = (opts && opts.maxWidth) || 0;
  const lh = (opts && opts.lineHeight) || font.lineHeight;
  const maxChars = opts && opts.maxChars !== undefined ? opts.maxChars : Infinity;
  const n = text.length;
  const s = font.scale;
  x = Math.round(x); y = Math.round(y);
  if (alpha <= 0) return y;
  let i = 0, ly = y;
  while (i < n) {
    let e = lineEnd(font, text, i, maxWidth);
    const next = _nextStart;
    if (i >= maxChars) break;
    if (e > maxChars) e = maxChars;
    const lx = align === 'center' ? x - (_lineW >> 1) : align === 'right' ? x - _lineW : x;
    if (outline !== undefined && outline !== null) {
      drawRange(ui, font, text, i, e, lx - s, ly, outline, alpha);
      drawRange(ui, font, text, i, e, lx + s, ly, outline, alpha);
      drawRange(ui, font, text, i, e, lx, ly - s, outline, alpha);
      drawRange(ui, font, text, i, e, lx, ly + s, outline, alpha);
    }
    if (shadow !== undefined && shadow !== null) {
      drawRange(ui, font, text, i, e, lx + s, ly + s, shadow, alpha);
      if (outline !== undefined && outline !== null) drawRange(ui, font, text, i, e, lx, ly + 2 * s, shadow, alpha);
    }
    drawRange(ui, font, text, i, e, lx, ly, color, alpha);
    ly += lh;
    i = next;
  }
  return ly;
}

// ---------------------------------------------------------------------------------------------
// Text baked into a pixel surface
// ---------------------------------------------------------------------------------------------

// a UiBatch-shaped adapter that writes the font's bits into anything with put(x, y, color) (a PixelBuf)
const STAMP = {
  /** @type {{ put: (x: number, y: number, c: number) => any } | null} */ pb: null, mirror: false, ax: 0, aw: 0,
  /** @param {Uint8Array} bits @param {number} w @param {number} h @param {number} x @param {number} y @param {number} color */
  bitmap(bits, w, h, x, y, color) {
    const pb = /** @type {{ put: (x: number, y: number, c: number) => any }} */ (this.pb);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (!bits[j * w + i]) continue;
      const px = x + i;
      pb.put(this.mirror ? 2 * this.ax + this.aw - 1 - px : px, y + j, color);
    }
  },
};

/**
 * Stamp text into a PixelBuf (anything with put(x, y, color)) with these fonts: signs, labels, numerals, plaques,
 * lettering on props, a dial or a window read from behind (mirror: true flips the whole block left↔right). The
 * PixelBuf's current brush applies (z / occ / emis), so lettering can glow. Scale with scaleFont(font, n).
 * @param {{ put: (x: number, y: number, c: number) => any }} pb @param {string} text @param {number} x @param {number} y
 * @param {{ color: number, font?: Font, align?: 'left' | 'center' | 'right', mirror?: boolean, outline?: number | null,
 *           shadow?: number | null, lineHeight?: number, maxWidth?: number }} o
 * @returns {number} the width in px of the widest line
 */
export function stampText(pb, text, x, y, o) {
  const font = o.font || FONT_UI, w = measure(text, font), al = o.align || 'left';
  STAMP.pb = pb; STAMP.mirror = !!o.mirror; STAMP.aw = w;
  STAMP.ax = Math.round(al === 'center' ? x - (w >> 1) : al === 'right' ? x - w : x);
  draw(/** @type {any} */ (STAMP), text, x, y, { font, color: o.color, align: al, outline: o.outline, shadow: o.shadow, lineHeight: o.lineHeight, maxWidth: o.maxWidth });
  STAMP.pb = null;
  return w;
}

// ---------------------------------------------------------------------------------------------
// Typewriter
// ---------------------------------------------------------------------------------------------

/**
 * @typedef {object} Typewriter
 * @property {string} text
 * @property {number} count   characters currently visible (pass as `maxChars` to draw)
 * @property {boolean} done
 * @property {(text: string) => void} set   start revealing a new string
 * @property {(dt: number, fast?: boolean) => number} update  returns how many characters appeared
 * @property {() => void} skip  reveal everything now
 */

/**
 * Typewriter reveal with punctuation pauses.
 * `onChar(code, index)` fires for every revealed non-space character (hook for speaker blips).
 * @param {{ cps?: number, onChar?: (code: number, index: number) => void, pauses?: boolean }} [opts]
 * @returns {Typewriter}
 */
export function createTypewriter(opts = {}) {
  const cps = opts.cps || 42;
  const pauses = opts.pauses !== false;
  let wait = 0;
  /** @type {Typewriter} */
  const tw = {
    text: '', count: 0, done: true,
    set(text) { tw.text = text; tw.count = 0; tw.done = text.length === 0; wait = 0; },
    update(dt, fast = false) {
      if (tw.done) return 0;
      wait -= dt * (fast ? 4 : 1);
      let shown = 0;
      const n = tw.text.length;
      while (wait <= 0 && tw.count < n) {
        const c = tw.text.charCodeAt(tw.count);
        tw.count++; shown++;
        let d = 1 / cps;
        if (pauses && tw.count < n) {
          if (c === 46 || c === 33 || c === 63 || c === 0x2026) d += 0.22;      // . ! ? …
          else if (c === 44 || c === 59 || c === 58) d += 0.10;                 // , ; :
          else if (c === 10) d += 0.12;
        }
        wait += d;
        if (c !== 32 && c !== 10 && opts.onChar) opts.onChar(c, tw.count - 1);
      }
      if (tw.count >= n) tw.done = true;
      return shown;
    },
    skip() { tw.count = tw.text.length; tw.done = true; wait = 0; },
  };
  return tw;
}
