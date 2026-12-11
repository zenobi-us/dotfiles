// @ts-check
// kind — what DECISIONS.md says the deliverable is. round.mjs, shot.mjs and record.mjs pick their defaults from it;
// round.mjs re-exports every name. Text in, a word out: nothing is read from disk.

import { kindFor } from './routes.mjs';

/** @typedef {'ui' | 'game' | 'film' | 'loop' | 'still' | 'character'} Kind */

/** What follows "Deliverable:" in DECISIONS.md, in lower case, markup dropped ('' without the line). @param {string} [decisions] */
function deliverableValue(decisions) {
  const line = String(decisions || '').split('\n').find((l) => /^\s*[-*]?\s*(\*\*)?deliverable/i.test(l)) || '';
  return line.replace(/^\s*[-*]?\s*(\*\*)?deliverable(\*\*)?\s*:?\s*(\*\*)?/i, '').toLowerCase();
}

/** The Deliverable line of DECISIONS.md in lower case ('' while it is the template). @param {string} [decisions] */
function deliverableLine(decisions) {
  return isTemplate(decisions || '') ? '' : deliverableValue(decisions);
}

/** The words that name another deliverable than a sheet of one figure (the tests of kindFrom, in one). */
const OTHER = /game|platformer|playable|level|film|video|mp4|clip|loop|gif|animat|\bui\b|menu|inventory|\bhud\b|screen|still|poster|wallpaper|picture/;

/**
 * The kind and where it came from. 'word': the FIRST WORD of the Deliverable line names it (still, loop, film, game,
 * character, ui, or poster and sheet; an article before it is skipped), read even while the rest of the page is the
 * template. 'line': the line describes it, a GUESS from its wording: a turnaround, a model sheet or a walk cycle is a
 * character; so is a line that says "character" before any word of another deliverable ("one character, four views,
 * idle.gif"), while "a platformer level with one playable character" or "a loop of a street, a character walking
 * past" is the game or the loop it names first; then the format words. 'flags': the command's own flags. 'default':
 * nothing said, a still.
 * @param {{ decisions?: string, hud?: boolean, input?: boolean }} o decisions: the text of DECISIONS.md
 * @returns {{ kind: Kind, from: 'word' | 'line' | 'flags' | 'default' }}
 */
export function kindFrom(o) {
  const first = (/[a-z]+/.exec(deliverableValue(o.decisions).replace(/^[\s`'"*_([]*((an?|the|one)\s+)?/, '')) || [''])[0];
  const named = kindFor(first);
  if (named) return { kind: named, from: 'word' };
  const d = deliverableLine(o.decisions);
  if (/turnaround|(model|design|pose|sprite|character) sheet|walk cycle|character (design|animation)|animated character/.test(d)) return { kind: 'character', from: 'line' };
  // "3 screens wide", "two screens tall", "full screen", "screenshot" measure or name a frame: they are not a UI brief
  const u = d.replace(/(\d+(\.\d+)?|one|two|three|four|five|six|a few|several|half a)\s*-?\s*screens?(\s*(wide|tall|high|long|across|deep))?|screens?\s*(wide|tall|high|long|across)|full[- ]?screen|screen[- ]?(shot|space|size|shake)s?|on[- ]screen|off[- ]screen/g, (m) => ' '.repeat(m.length));
  const who = u.search(/\bcharacter\b/), other = u.search(OTHER);
  if (who >= 0 && (other < 0 || who < other)) return { kind: 'character', from: 'line' };
  const game = /game|platformer|playable|level/.test(u);
  /** @type {Kind | null} */
  const k = /\bui\b|menu|inventory|\bhud\b/.test(u) || (/screen/.test(u) && !game) ? 'ui'
    : /game|platformer|playable|level/.test(d) ? 'game'
      : /film|video|mp4|clip/.test(d) ? 'film'
        : /loop|gif|animation|animated/.test(d) ? 'loop'
          : /still|poster|wallpaper|png|picture/.test(d) ? 'still' : null;
  if (k) return { kind: k, from: 'line' };
  if (o.hud) return { kind: 'ui', from: 'flags' };
  if (o.input) return { kind: 'game', from: 'flags' };
  return { kind: 'still', from: 'default' };
}

/**
 * The deliverable kind (one of KINDS in routes.mjs): the first word of the Deliverable line of DECISIONS.md, else what
 * the line describes, else the flags (kindFrom).
 * @param {{ decisions?: string, hud?: boolean, input?: boolean }} o decisions: the text of DECISIONS.md
 * @returns {Kind}
 */
export function kindOf(o) {
  return kindFrom(o).kind;
}

/**
 * The budget a clock takes when the user names none, in minutes: 90 for a loop, a film or a game, 45 for everything
 * else and while the kind is not known.
 * @param {Kind | null} [kind]
 */
export function defaultBudget(kind) {
  return kind === 'loop' || kind === 'film' || kind === 'game' ? 90 : 45;
}

/** True when the Deliverable line names only silent formats (GIF, PNG) and no video, game or sound. @param {string} [decisions] */
export function noSoundOf(decisions) {
  const d = deliverableLine(decisions);
  return /\bgif|\bpng|sheet|still|poster/.test(d) && !/mp4|video|film|game|sound|audio|music|score/.test(d);
}

/** True when DECISIONS.md is still the starter's template (two or more of its prompts left in). @param {string} text */
export function isTemplate(text) {
  const t = String(text);
  return ['format (game, still, poster', 'in one sentence.', 'where the key light comes from', 'the ramps (dark → light)', 'what moves, loop length']
    .filter((p) => t.includes(p)).length >= 2;
}
