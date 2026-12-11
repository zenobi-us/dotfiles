// @ts-check
// routes — what each deliverable reads, skips and is judged by, as data: ref.mjs prints it, round.mjs and
// new-project.mjs follow it, SKILL.md's Start table repeats it and the tests hold them together.
//   KINDS, ALIASES   the deliverable kinds and the other words a brief uses; kindFor(word) resolves both
//   ROUTES[kind]     { page, steps, na, complete, look }: page is a file of assets/pages/; steps are
//                    [{ id, refs, oneOf?, when? }] in reading order, id one of plan forms light motion format
//                    figure body views loops (oneOf: read ONE of the refs; when: only then); na: what the kind
//                    skips; complete: what a complete version asserts; look: LOOK ids
//   LOOK[id]         { rule, shows, ref, measured, kinds }: rule (200 characters at most) is what must hold, shows
//                    where to look, ref the pointer to read; measured: a check gates it. lookLine prints one.
//   CAP_*            byte limits: the plan step, any step, a whole route, the first page
//   resolveRef       the text a pointer names; sectionsOf lists a file; stepBytes sizes a step
// A pointer is "<file> <§>" (the section with its children) or "<file> <§> --own" (its text up to the first
// child heading): "light 14", "characters 0 --own". <file> is references/<file>.md.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL_DIR = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

/** @typedef {'still' | 'loop' | 'film' | 'game' | 'character' | 'ui'} Kind */
/** @typedef {{ id: string, refs: string[], oneOf?: true, when?: string }} Step */
/** @typedef {{ page: string, steps: Step[], na: string[], complete: string, look: string[] }} Route */
/** @typedef {{ rule: string, shows: string, ref: string, measured: boolean, kinds: Kind[] }} Look */

/** @type {readonly Kind[]} */
export const KINDS = Object.freeze(['still', 'loop', 'film', 'game', 'character', 'ui']);
/** @type {Readonly<Record<string, Kind>>} */
export const ALIASES = Object.freeze({ poster: 'still', sheet: 'character' });

/** The kind a word names ("Poster" is still), or null. @param {unknown} word @returns {Kind | null} */
export function kindFor(word) {
  const w = String(word ?? '').trim().toLowerCase();
  return KINDS.find((k) => k === w) ?? (Object.hasOwn(ALIASES, w) ? ALIASES[w] : null);
}

/** Bytes: the plan step, any one step, a whole route (a one-of step counts its largest), the first page. */
export const CAP_FIRST = 13000;
export const CAP_STEP = 16000;
/** @type {Readonly<Record<Kind, number>>} */
export const CAP_ROUTE = Object.freeze({ still: 50000, loop: 62000, film: 62000, game: 66000, character: 40000, ui: 12000 });
/** @type {Readonly<Record<Kind, number>>} */
export const CAP_PAGE = Object.freeze({ still: 5120, loop: 6144, film: 6144, game: 16384, character: 6144, ui: 6144 });

/** @type {Kind[]} */ const SCENE = ['still', 'loop', 'film', 'game'];
/** @type {Kind[]} */ const MOVING = ['loop', 'film', 'game'];
/** @type {Kind[]} */ const GAME = ['game'];
/** @type {Kind[]} */ const SHEET = ['character'];
/** @type {(measured: boolean, kinds: Kind[], ref: string, rule: string, shows: string) => Look} */
const look = (measured, kinds, ref, rule, shows) => ({ rule, shows, ref, measured, kinds });

/** @type {Readonly<Record<string, Look>>} */
export const LOOK = Object.freeze({
  'two-values': look(true, SCENE, 'surfaces 10',
    'a mass over 2.5 % of the frame shows a lit and a shade side in the light view; a lone face gets relief, ridges or a second surface',
    'the light view: every large mass in two tones'),
  headroom: look(true, SCENE, 'light 14',
    'no material sits at litClamp over its whole lit side; pale bodies are painted mid-ramp',
    'the prelut view beside the frame: lit sides keep their tone steps'),
  'plane-shares': look(true, SCENE, 'primitives 4',
    'each plane behind the play plane shows 8 %+ of the frame; sky plus play plane 85 % at most; a near plane of 10–20 % in 2–3 tones, edge broken',
    'the depth view and the round\'s light-by-plane row'),
  'sky-built': look(false, SCENE, 'scenes 8.9',
    'a sky that shows is painted on its own layer in 6–8 tones; smoke, steam and cloud are connected, tapering masses',
    'the albedo view: the sky layer and every soft mass in it'),
  'lamp-ramps': look(true, SCENE, 'light 14',
    'the palette holds each material in a lamp\'s radius mixed to its full strength, and key plus lamp where both land; lamp bodies emissive 90–130; lights.dither .02 at most',
    'the prelut view against the frame inside each lamp\'s radius: the same hues'),
  'own-shadow': look(true, SCENE, 'light 22',
    'a form caster\'s shadow is as long as its body: keyLight sets the throw; a roof over an open side is a cover (OCC_COVER); a mass taller than the cap gets its own baked cast',
    'the shadow view: no named thing more than half dark'),
  'reads-at-1x': look(true, SCENE, 'translate 4',
    'each person, animal and named prop reads by silhouette at 1×: a body plan at its size floor, acting, moving 2+ px; parts sized from one unit',
    'the frame at 1×: each box named without its label. A hand-built mover returns a boxes() row: without one nothing measures it'),
  'ground-face': look(false, SCENE, 'surfaces 8',
    'ground in section is 12 % of the frame at most or shows strata; no ruled edge over a quarter of it',
    'the frame: the cut face of the ground'),
  'lone-px': look(true, [...KINDS], 'style 16',
    'isolated single px stay under 1 % of the frame',
    'the round\'s lone px number'),
  cadence: look(true, MOVING, 'motion 3',
    'every period divides the loop; a turning part takes whole frames per step; pinned thin cloth is wave cloth; a mover in baked shade is lifted from it',
    'the recording frame by frame, across the loop point'),
  'opening-view': look(true, GAME, 'formats 3',
    'the first view holds the hero and the subjects the brief names',
    'the first frame, before any input'),
  'walks-through': look(true, GAME, 'formats 3',
    'holding one direction the hero never stops and is never cut by the frame',
    'node-run.mjs --trace holding one direction, end to end'),
  'mirror-strip': look(false, GAME, 'light 19',
    'a thin reflective strip seen in section sets stretch',
    'the strip at 4×: the reflection fills it'),
  'view-drawn': look(true, SHEET, 'characters 19',
    'front: both eyes, both legs, feet; back: no face',
    'each view cell at 4×'),
  'side-parts': look(false, SHEET, 'characters 19',
    'a part placed with fig.z() is wrapped in fig.solid(k)',
    'the side view: no part shows through the body'),
  'limb-split': look(true, SHEET, 'characters 19',
    'near and far thin limbs differ by two ramp steps or a hue',
    'the side view in mid stride: both legs and both arms told apart'),
  'marks-hold': look(false, SHEET, 'characters 19',
    'marks are 2+ px and two steps off the tone under them, in shade too',
    'each mark at 1× on the shaded side'),
  'whole-px': look(true, SHEET, 'motion 8',
    'the root moves in whole px; small rigid marks keep one silhouette',
    'the loop frame by frame: every mark keeps its shape'),
  floor: look(false, SHEET, 'characters 19.1',
    'the contact shadow stays on the floor band',
    'each cell: the shadow under the feet, none on the backdrop'),
});

/** A broken rule in one line, printed after "WARNING: ". @param {string} id @param {string} measure "2.6 % (limit 1 %)" */
export function lookLine(id, measure) {
  if (!Object.hasOwn(LOOK, id)) throw new Error(`no look item "${id}"`);
  return `${id} — ${measure}: ${LOOK[id].rule} (ref.mjs ${LOOK[id].ref})`;
}

/** @param {Kind} k */
const lookFor = (k) => Object.keys(LOOK).filter((id) => LOOK[id].kinds.includes(k));
const LIT = 'every element of the brief at its place and lit';
/** @type {Step[]} */
const SCENE_STEPS = [
  { id: 'plan', refs: ['translate 7', 'primitives 3', 'primitives 4'] },
  { id: 'forms', refs: ['surfaces 1', 'surfaces 3', 'surfaces 6', 'primitives 8'] },
  { id: 'light', refs: ['light 3', 'light 14', 'light 21'] },
];
/** @type {Step} */
const FIGURE = { id: 'figure', refs: ['characters 0 --own'], when: 'the plan has a person or an animal' };
/** @type {Step} */
const LOOP_MOTION = { id: 'motion', refs: ['motion 3', 'formats 5'] };
const LOOP_NA = ['sound unless the brief asks for it', 'movers on planes under 8 % of the frame'];

/** @type {Readonly<Record<Kind, Route>>} */
export const ROUTES = Object.freeze({
  still: { page: 'still.js', steps: [...SCENE_STEPS, { id: 'format', refs: ['formats 4'] }, FIGURE],
    na: ['MOTION (write "none: still")', 'workflow step 7', 'the Motion check', 'rigid.mjs', 'sound'],
    complete: LIT, look: lookFor('still') },
  loop: { page: 'loop.js', steps: [...SCENE_STEPS, LOOP_MOTION, FIGURE], na: LOOP_NA,
    complete: `${LIT}, every mover moving, the seam closed`, look: lookFor('loop') },
  film: { page: 'loop.js', steps: [...SCENE_STEPS, LOOP_MOTION, FIGURE], na: LOOP_NA,
    complete: `${LIT}, every mover moving, every beat on screen`, look: lookFor('film') },
  game: { page: 'game.js',
    steps: [...SCENE_STEPS, { id: 'motion', refs: ['motion 3', 'life 1'] }, { id: 'format', refs: ['formats 3', 'translate 8.1'] }, FIGURE],
    na: ['the seam check'],
    complete: `${LIT}, the hero plays from start to goal on the autopilot`, look: lookFor('game') },
  character: { page: 'character.js',
    steps: [{ id: 'plan', refs: ['characters 0 --own', 'characters 1'] },
      { id: 'body', refs: ['characters 0.4', 'characters 0.7', 'characters 16'], oneOf: true },
      { id: 'views', refs: ['characters 19', 'characters 0.6'] },
      { id: 'loops', refs: ['motion 7', 'formats 6'] }],
    na: ['plan.json, the blockout and the test strip', 'the spec lines PLANES to LIGHT (VIEWS, CELLS, PARTS, LOOPS instead)',
      'rigid.mjs', 'look.mjs', 'regions', 'the light view'],
    complete: 'every view drawn and lit, every loop a whole cycle', look: lookFor('character') },
  ui: { page: 'ui.js', steps: [{ id: 'plan', refs: ['formats 7'] }],
    na: ['planes, light and motion beyond the backdrop'],
    complete: 'every element on screen in its four states', look: lookFor('ui') },
});

/** @typedef {{ sec: string, level: number, heading: string, start: number, end: number, own: number }} Section */
/** @type {Map<string, { text: string, heads: Section[] }>} */
const parsed = new Map();

/**
 * A reference file split at its headings (fenced code skipped). A section with its children is
 * text.slice(start, end); its own text ends at `own`.
 * @param {string} name "light", "light.md" or "references/light.md" @param {string} root the skill folder
 */
function parse(name, root) {
  const file = String(name).replace(/^references\//, '').replace(/\.md$/, '');
  const key = `${root}\n${file}`, hit = parsed.get(key);
  if (hit) return { file, ...hit };
  const f = path.join(root, 'references', `${file}.md`);
  if (!/^[\w-]+$/.test(file) || !fs.existsSync(f)) throw new Error(`no reference file references/${file}.md`);
  const text = fs.readFileSync(f, 'utf8');
  /** @type {Section[]} */ const heads = [];
  let fence = false, at = 0;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const m = fence ? null : /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (m) heads.push({ sec: (/^(\d+(?:\.\d+)*)\.?(?=\s|$)/.exec(m[2]) || ['', ''])[1], level: m[1].length, heading: m[2], start: at, end: 0, own: 0 });
    at += line.length + 1;
  }
  for (let i = 0; i < heads.length; i++) {
    const after = heads.slice(i + 1).find((h) => h.level <= heads[i].level);
    heads[i].own = heads[i + 1]?.start ?? text.length;
    heads[i].end = after?.start ?? text.length;
  }
  parsed.set(key, { text, heads });
  return { file, text, heads };
}

/**
 * The numbered sections of a reference file, in order. @param {string} file @param {string} [root]
 * @returns {{ sec: string, level: number, heading: string, bytes: number }[]}
 */
export function sectionsOf(file, root = SKILL_DIR) {
  const p = parse(file, root);
  return p.heads.filter((h) => h.sec).map((h) => ({ sec: h.sec, level: h.level, heading: h.heading, bytes: Buffer.byteLength(p.text.slice(h.start, h.end)) }));
}

/**
 * The text a pointer names. Throws when the file or the § does not exist, or when two headings carry the §.
 * @param {string} pointer "<file> <§> [--own]" ("§14" and "light.md" are read too) @param {string} [root] the skill folder
 * @returns {{ file: string, sec: string, own: boolean, heading: string, text: string, bytes: number }}
 *   file: "references/light.md"; heading: "14. Mix ramps: the colours light makes"; text ends with one newline
 */
export function resolveRef(pointer, root = SKILL_DIR) {
  const words = String(pointer).trim().split(/\s+/), own = words.includes('--own');
  const [name, raw] = words.filter((w) => w !== '--own');
  const sec = String(raw ?? '').replace(/^§/, '').replace(/\.$/, '');
  if (!name || !sec) throw new Error(`a pointer is "<file> <§>" or "<file> <§> --own", not "${pointer}"`);
  const p = parse(name, root), hits = p.heads.filter((h) => h.sec === sec);
  if (hits.length !== 1) throw new Error(`${hits.length ? `${hits.length} headings carry` : 'no'} § ${sec} in references/${p.file}.md`);
  const h = hits[0], text = `${p.text.slice(h.start, own ? h.own : h.end).trimEnd()}\n`;
  return { file: `references/${p.file}.md`, sec, own, heading: h.heading, text, bytes: Buffer.byteLength(text) };
}

/**
 * The bytes a step asks for: the sum of its pointers, the largest of a one-of step. A pointer that does not
 * resolve counts 0 and is named in `missing`.
 * @param {Step} step @param {string} [root] the skill folder @returns {{ bytes: number, missing: string[] }}
 */
export function stepBytes(step, root = SKILL_DIR) {
  /** @type {string[]} */ const missing = [];
  const sizes = step.refs.map((r) => { try { return resolveRef(r, root).bytes; } catch { missing.push(r); return 0; } });
  return { bytes: step.oneOf ? Math.max(0, ...sizes) : sizes.reduce((a, b) => a + b, 0), missing };
}
