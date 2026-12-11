// @ts-check
// Busy-page diagnosis: when a page's main thread never answers (an endless loop in a bake stage or in init), say so
// plainly and name WHERE it is stuck, instead of "the contract never appeared".
//
// How: the harness enables the DevTools debugger on every page it opens (cheap: no breakpoints). When an evaluate
// gets no answer, `Debugger.pause` interrupts the running JS, the paused call frames give the stack, and
// `ctx.stage` evaluated on each frame finds the bake stage (world/bake.js keeps the current stage name on its ctx).
// The same trick works in Node through `inspector.Session.connectToMainThread()` from a worker (node-run.mjs).
// These helpers are pure: they format what the debugger returned.

/**
 * @typedef {Object} BusyFrame
 * @property {string} fn     function name ('' = anonymous / module top level)
 * @property {string} url    script URL
 * @property {number} line   1-based
 * @property {number} col    1-based
 *
 * @typedef {Object} BusyInfo
 * @property {number} seconds      how long the page has not answered
 * @property {BusyFrame[]} frames  innermost first ([] when the pause itself failed)
 * @property {string | null} stage  bake stage name found on a ctx in the stack (null = not inside a bake)
 * @property {string} [error]      why the stack could not be read
 */

/**
 * Turn CDP call frames (Debugger.paused) into BusyFrames.
 * @param {any[]} callFrames
 * @param {Map<string, string>} [urls]  scriptId -> url (from Debugger.scriptParsed), for frames without url
 * @returns {BusyFrame[]}
 */
export function framesOf(callFrames, urls) {
  return (callFrames || []).map((c) => ({
    fn: c.functionName || '',
    url: c.url || urls?.get(c.location?.scriptId) || '',
    line: (c.location?.lineNumber ?? 0) + 1,
    col: (c.location?.columnNumber ?? 0) + 1,
  }));
}

/**
 * Short location of a script URL: the path after the host (or after the project folder for file: URLs).
 * @param {string} url
 */
export function shortUrl(url) {
  if (!url) return '(inline)';
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') return u.pathname.split('/').slice(-3).join('/');
    return u.pathname.replace(/^\//, '') || url;
  } catch { return url; }
}

/**
 * One line per frame: "fn (file:line)". Engine frames are kept (they say WHICH primitive spins); at most `max`.
 * @param {BusyFrame[]} frames @param {number} [max]
 */
export function formatFrames(frames, max = 8) {
  const out = frames.slice(0, max).map((f) => `${f.fn || '(top level)'} (${shortUrl(f.url)}:${f.line})`);
  if (frames.length > max) out.push(`... ${frames.length - max} more`);
  return out;
}

/**
 * The plain message for a page whose main thread is blocked.
 * @param {BusyInfo} info
 * @param {string} [what]  what was being waited for ("window.__px", "an evaluate", "the load event")
 */
export function busyMessage(info, what = 'the page') {
  const s = Math.round(info.seconds);
  const head = `page busy for ${s} s while waiting for ${what}: the main thread never answered — likely an endless (or very long) loop in a bake stage or in init.`;
  const lines = [head];
  if (info.stage) lines.push(`  bake stage: "${info.stage}"`);
  const fr = formatFrames(info.frames);
  if (fr.length) {
    lines.push('  stuck in:');
    for (const l of fr) lines.push(`    ${l}`);
  } else if (info.error) lines.push(`  (stack not available: ${info.error})`);
  lines.push('  Usual causes: a draw call with arguments in the wrong order (a colour read as a width or radius makes a shape');
  lines.push('  millions of px wide; framework.md "Drawing signatures"), a while loop whose exit never comes, a scan with step 0.');
  lines.push('  Time the bake outside the browser: node <skill>/scripts/node-run.mjs main.js (per-stage ms, and the same stack on a hang).');
  return lines.join('\n');
}

/** True when an error from the CDP layer means "the page did not answer in time". @param {any} e */
export const isNoResponse = (e) => /no response after \d+ ?ms/.test(String(e && e.message || e));
