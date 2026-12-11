#!/usr/bin/env node
// @ts-check
// ref — print what a deliverable reads, or one section of a reference file. See --help.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs, runMain, UsageError } from './lib/cli.mjs';
import { KINDS, ALIASES, ROUTES, LOOK, CAP_STEP, kindFor, resolveRef, sectionsOf, stepBytes } from './lib/routes.mjs';

const SKILL_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const HELP = `ref — the reading of one deliverable, or one section of a reference file

  node scripts/ref.mjs --route <kind>              the steps a deliverable reads, in order, with their sizes
  node scripts/ref.mjs --route <kind> --step <s>   the text of one step
  node scripts/ref.mjs <file> <§> [--own]          one section ("light 14"; --own: without its sub-sections)
  node scripts/ref.mjs <file>                      the numbered sections of references/<file>.md, with sizes

  <kind>   ${KINDS.join(', ')} (${Object.entries(ALIASES).map(([a, k]) => `${a} = ${k}`).join(', ')})
  <s>      a step of that route: plan forms light motion format figure body views loops
  <file>   a reference file by name: light, light.md or references/light.md

Read the \`plan\` step before the plan and each other step as the work reaches it. Everything else in references/ is
look-up: one section, when a NEXT block, a warning or a look item names it. A section over ${CAP_STEP / 1000} KB prints its
sub-headings instead of its text: ask for one of them.
Exit codes: 0 ok · 2 bad arguments, an unknown kind, step, file or §.
`;

const kb = (/** @type {number} */ b) => `${(b / 1000).toFixed(1)} KB`;

/** Resolve or fail as a usage error (exit 2). @param {string} pointer @param {string} root */
function need(pointer, root) {
  try { return resolveRef(pointer, root); } catch (e) { throw new UsageError(/** @type {any} */ (e).message); }
}

/** The line a step prints where its text changes file. @param {string} name a reference file without .md */
export const fromLine = (name) => `=== from references/${name}.md: a bare §N below is this file's (ref.mjs ${name} N) ===\n`;

/**
 * The lines of a route: its page, each step with its size and pointers, what the kind skips, what complete means
 * and its look items.
 * @param {import('./lib/routes.mjs').Kind} kind @param {string} [root] the skill folder @returns {string[]}
 */
export function routeLines(kind, root = SKILL_DIR) {
  const R = ROUTES[kind];
  /** @type {string[]} */ const rows = [];
  let total = 0;
  for (const s of R.steps) {
    const b = stepBytes(s, root);
    total += b.bytes;
    const refs = s.refs.map((r) => (b.missing.includes(r) ? `${r} (no such section)` : r)).join(s.oneOf ? ' | ' : ' · ');
    rows.push(`  ${s.id.padEnd(7)} ${kb(b.bytes).padStart(8)}  ${s.oneOf ? 'ONE of: ' : ''}${refs}${s.when ? `   (only when ${s.when})` : ''}`);
  }
  return [
    `ROUTE ${kind}: ${kb(total)} in ${R.steps.length} step(s); the first page is assets/pages/${R.page} (new-project.mjs --kind ${kind})`,
    ...rows,
    `Read \`plan\` before the plan, each other step as you reach it: ref.mjs --route ${kind} --step <step>`,
    `NOT FOR A ${kind}: ${R.na.join('; ')}`,
    `COMPLETE: ${R.complete}`,
    `LOOK (${R.look.length}): ${R.look.join(', ')}   (round.mjs --look)`,
  ];
}

/**
 * The text of one step: its sections one after the other, a line naming the file wherever the file changes (a bare
 * § inside a section points into that section's own file); a one-of step lists its choices instead.
 * @param {import('./lib/routes.mjs').Kind} kind @param {string} id @param {string} [root] @returns {string}
 */
export function stepText(kind, id, root = SKILL_DIR) {
  const step = ROUTES[kind].steps.find((s) => s.id === id);
  if (!step) throw new UsageError(`a ${kind} has no step "${id}" (its steps: ${ROUTES[kind].steps.map((s) => s.id).join(', ')})`);
  if (step.oneOf) {
    return [`STEP ${id} of a ${kind}: read ONE of these, the one the body table of the plan step names:`,
      ...step.refs.map((r) => { const s = need(r, root); return `  ref.mjs ${r}   ${kb(s.bytes).padStart(8)}  ${s.heading}`; })].join('\n');
  }
  /** @type {string[]} */ const out = [];
  let last = '';
  for (const r of step.refs) {
    try {
      const s = resolveRef(r, root), name = path.basename(s.file, '.md');
      if (name !== last) out.push(fromLine(last = name));
      out.push(s.text);
    } catch (e) { out.push(`(${r}: ${/** @type {any} */ (e).message})\n`); }
  }
  return out.join('\n');
}

/**
 * One section, or its sub-headings when it is over CAP_STEP bytes.
 * @param {string} pointer @param {string} [root] @returns {string}
 */
export function sectionText(pointer, root = SKILL_DIR) {
  const s = need(pointer, root);
  if (s.bytes <= CAP_STEP) return s.text;
  const subs = sectionsOf(s.file, root).filter((h) => h.sec.startsWith(`${s.sec}.`));
  if (s.own || !subs.length) return s.text;
  const file = path.basename(s.file, '.md');
  return [`§ ${s.heading} is ${kb(s.bytes)}: print one of its parts.`,
    `  ref.mjs ${file} ${s.sec} --own   ${kb(need(`${file} ${s.sec} --own`, root).bytes).padStart(8)}  its own text`,
    ...subs.map((h) => `  ref.mjs ${file} ${h.sec}${' '.repeat(Math.max(1, 9 - h.sec.length))}${kb(h.bytes).padStart(8)}  ${h.heading}`)].join('\n');
}

/** The numbered sections of a file. @param {string} file @param {string} [root] @returns {string[]} */
export function fileLines(file, root = SKILL_DIR) {
  /** @type {ReturnType<typeof sectionsOf>} */ let list;
  try { list = sectionsOf(file, root); } catch (e) { throw new UsageError(/** @type {any} */ (e).message); }
  const name = path.basename(String(file), '.md');
  return list.map((h) => `${'  '.repeat(Math.max(0, h.level - 2))}ref.mjs ${name} ${h.sec.padEnd(6)} ${kb(h.bytes).padStart(8)}  ${h.heading}`);
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { bools: ['own'], known: ['route', 'step'] });
  if (opt.help) { console.log(HELP); return 0; }
  if (opt.route !== undefined) {
    const kind = kindFor(opt.route);
    if (!kind) throw new UsageError(`--route expects one of ${KINDS.join(', ')} (or ${Object.keys(ALIASES).join(', ')}); got "${opt.route}"`);
    if (pos.length) throw new UsageError('--route takes no file: ref.mjs --route <kind> [--step <step>]');
    console.log(opt.step !== undefined ? stepText(kind, String(opt.step)).trimEnd() : routeLines(kind).join('\n'));
    return 0;
  }
  if (opt.step !== undefined) throw new UsageError('--step needs --route <kind>');
  if (!pos.length) throw new UsageError(`give --route <kind>, or a file and a §: ref.mjs light 14 (--help; a look item: ${Object.keys(LOOK)[0]} reads ${LOOK[Object.keys(LOOK)[0]].ref})`);
  if (pos.length === 1) { console.log(fileLines(pos[0]).join('\n')); return 0; }
  console.log(sectionText(`${pos[0]} ${pos[1]}${opt.own ? ' --own' : ''}`).trimEnd());
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('ref', main);
