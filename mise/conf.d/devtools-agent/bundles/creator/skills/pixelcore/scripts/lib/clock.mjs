// @ts-check
// clock — the budget clock of a project folder (.t0: "<epoch seconds> [budget minutes]"), its marks, and the line a
// capture tool prints first. round.mjs re-exports every name.

import fs from 'node:fs';
import path from 'node:path';

/** `dir` and up to two parents. @param {string} dir */
function reach(dir) {
  const out = [path.resolve(dir)];
  for (let i = 0; i < 2; i++) { const up = path.dirname(out[i]); if (up === out[i]) break; out.push(up); }
  return out;
}

/**
 * Find the budget clock: .t0 in `dir` or up to two parent folders.
 * @param {string} dir @returns {string | null}
 */
export function findClock(dir) {
  for (const d of reach(dir)) { const f = path.join(d, '.t0'); if (fs.existsSync(f)) return f; }
  return null;
}

/**
 * Every clock a command run in `dir` could read: .t0 here, up to two folders above and one below.
 * @param {string} dir @returns {string[]}
 */
export function clocksInReach(dir) {
  /** @type {Set<string>} */ const out = new Set();
  for (const d of reach(dir)) { const f = path.join(d, '.t0'); if (fs.existsSync(f)) out.add(f); }
  try { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (!e.isDirectory() || e.name.startsWith('.') || e.name === 'node_modules') continue; const f = path.join(dir, e.name, '.t0'); if (fs.existsSync(f)) out.add(f); } } catch { /* unreadable */ }
  return [...out];
}

/**
 * Parse a .t0 file: "<epoch seconds> [budget minutes]" (a plain `date +%s > .t0` has no budget).
 * @param {string} text @returns {{ start: number, budget: number | null }}
 */
export function parseClock(text) {
  const [a, b] = String(text).trim().split(/\s+/);
  const start = Number(a);
  if (!Number.isFinite(start) || start <= 0) throw new Error(`.t0 does not hold a start time ("${String(text).trim().slice(0, 40)}"); write it with round.mjs --start`);
  const budget = b !== undefined && Number(b) > 0 ? Number(b) : null;
  return { start, budget };
}

/**
 * Milestones of a budget, in minutes (SKILL.md / process.md §1 shares).
 * @param {number} budget
 */
export function milestones(budget) {
  const r = (/** @type {number} */ x) => Math.round(x);
  return {
    read: r(budget * 0.15), firstLo: r(budget * 0.35), firstHi: r(budget * 0.45), stop: r(budget * 0.8), end: budget,
    every: Math.max(3, Math.min(8, r(budget / 10))),
  };
}

/**
 * The minute the final capture should start: the 80 % mark, earlier when the last recording says the capture needs
 * more than the last 20 % (1.5× its measured time plus 1.5 min for checks and notes), never before 60 %.
 * @param {number} budget minutes @param {number | null} [captureSec] the longest capture measured (record.mjs facts)
 */
export function captureStart(budget, captureSec) {
  const stop = milestones(budget).stop;
  if (!(Number(captureSec) > 0)) return stop;
  const need = Math.ceil((Number(captureSec) * 1.5 + 90) / 60);
  return Math.max(Math.round(budget * 0.6), Math.min(stop, budget - need));
}

/**
 * The minute and the share a clock is shown at: rounded, never at a mark it has not reached (23.9 of 30 min, mark at
 * 24: "min 23", "79 %"). The share stays under 80 before the capture mark, under 100 before the end.
 * @param {number} elapsed minutes @param {number} budget minutes @param {number} [mark] the capture mark, minutes
 */
export function shownAt(elapsed, budget, mark) {
  let min = Math.round(elapsed), pct = Math.round((100 * elapsed) / budget);
  for (const [m, top] of [[Number(mark), 79], [budget, 99]]) if (m > 0 && elapsed < m) { min = Math.min(min, Math.ceil(m) - 1); pct = Math.min(pct, top, Math.ceil((100 * m) / budget) - 1); }
  return { min: Math.max(0, min), pct: Math.max(0, pct) };
}

/** Where the clock stands: "48 % (min 22 of 45)". @param {number} elapsed minutes @param {number} budget minutes @param {number} [mark] see shownAt */
export const clockAt = (elapsed, budget, mark) => { const s = shownAt(elapsed, budget, mark); return `${s.pct} % (min ${s.min} of ${budget})`; };

/** @param {string} f */
const mtime = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
/** @param {string} d @returns {string[]} */
const ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } };

/**
 * The line a capture tool prints first; '' without a clock. From the capture mark: FINAL CAPTURE. Before it:
 * SAFETY COPY, or '' once shots/HANDOVER.txt is newer than the code (*.js, *.mjs, *.html, plan.json beside the
 * page). Mark and open count: the newest round.json (shots/rounds/rNN, or a --scene's shots/<scene>/rounds/rNN);
 * no round: the 80 % mark, no count. A .t0 without a budget counts 45 minutes, as a round does.
 * @param {string} cwd the project folder @param {string} tool the name printed first: "record", "shot", "build-single"
 * @param {number} [nowSec] epoch seconds
 */
export function gateLine(cwd, tool, nowSec = Date.now() / 1000) {
  const f = findClock(cwd), shots = path.join(cwd, 'shots');
  let c = null, j = null, code = 0, at = 0, newest = '';
  try { c = f ? parseClock(fs.readFileSync(f, 'utf8')) : null; } catch { /* not a clock */ }
  if (!c) return '';
  const budget = c.budget ?? 45, e = Math.max(0, (nowSec - c.start) / 60);
  for (const d of ['.', ...ls(shots)]) for (const r of ls(path.join(shots, d, 'rounds'))) {
    const file = path.join(shots, d, 'rounds', r, 'round.json'), t = mtime(file);
    if (t > at) { at = t; newest = file; }
  }
  try { j = JSON.parse(fs.readFileSync(newest, 'utf8')); } catch { /* no round yet */ }
  const mark = Number(j?.captureAt) > 0 ? Number(j.captureAt) : milestones(budget).stop;
  if (e >= mark) return `${tool}: FINAL CAPTURE at ${clockAt(e, budget, mark)}. Then the checks and round.mjs --handover.`;
  for (const n of ls(cwd)) if (/\.(m?js|html)$/.test(n) || n === 'plan.json') code = Math.max(code, mtime(path.join(cwd, n)));
  if (mtime(path.join(shots, 'HANDOVER.txt')) > code) return '';
  return `${tool}: SAFETY COPY at ${clockAt(e, budget, mark)}: NOT DONE${Array.isArray(j?.open) ? `, ${j.open.length} open` : ''}. Hand over only after round.mjs --handover.`;
}
