// @ts-check
// Tiny shared CLI helpers for the pixelcore scripts (Node built-ins only).

/**
 * Parse argv into positionals and options. `--k v`, `--k=v`, boolean flags listed in `bools`, `-h` = --help.
 * Repeatable options listed in `multi` collect into arrays. Options in `optional` take a value only when the next
 * argument does not start with '-' (else they are `true`). `--no-<name>` sets a bool / optional option to false.
 * `known` lists the value options; with it, any option that is not known / bool / multi / optional is a UsageError
 * (a misspelt or foreign flag must fail loudly, never be ignored or swallow a positional).
 * @param {string[]} argv
 * @param {{ bools?: string[], multi?: string[], optional?: string[], known?: string[] }} [spec]
 * @returns {{ pos: string[], opt: Record<string, any> }}
 */
export function parseArgs(argv, { bools = [], multi = [], optional = [], known } = {}) {
  const B = new Set(['help', ...bools]), M = new Set(multi), O = new Set(optional);
  const K = known ? new Set([...known, ...B, ...M, ...O]) : null;
  /** @type {string[]} */ const pos = [];
  /** @type {Record<string, any>} */ const opt = {};
  for (const k of M) opt[k] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') { opt.help = true; continue; }
    if (!a.startsWith('--') || a.length === 2) { pos.push(a); continue; }
    const eq = a.indexOf('=');
    const key = eq < 0 ? a.slice(2) : a.slice(2, eq);
    if (K && !K.has(key) && !(key.startsWith('no-') && K.has(key.slice(3)))) {
      throw new UsageError(`unknown option --${key} (accepted: ${[...K].filter((k) => k !== 'help').map((k) => '--' + k).join(' ')})`);
    }
    let val;
    if (eq >= 0) val = a.slice(eq + 1);
    else if (B.has(key)) val = true;
    else if (key.startsWith('no-') && (B.has(key.slice(3)) || O.has(key.slice(3)))) { opt[key.slice(3)] = false; continue; }
    else if (O.has(key)) val = i + 1 < argv.length && !argv[i + 1].startsWith('-') ? argv[++i] : true;
    else {
      if (i + 1 >= argv.length) throw new UsageError(`option --${key} needs a value`);
      val = argv[++i];
    }
    if (M.has(key)) opt[key].push(val); else opt[key] = val;
  }
  return { pos, opt };
}

/** Error for bad command-line usage (scripts exit with code 2 on it). */
export class UsageError extends Error {}

/**
 * Number option with validation.
 * @param {any} v @param {string} name @param {number} [def]
 * @returns {number}
 */
export function num(v, name, def) {
  if (v === undefined || v === null || v === '') {
    if (def === undefined) throw new UsageError(`--${name} is required`);
    return def;
  }
  const n = Number(v);
  if (!Number.isFinite(n)) throw new UsageError(`--${name} expects a number, got "${v}"`);
  return n;
}

/**
 * Parse "WxH" (also "W,H") into [w, h] positive integers.
 * @param {string} s @param {string} [name]
 * @returns {[number, number]}
 */
export function parseSize(s, name = 'size') {
  const m = /^(\d+)\s*[x,X]\s*(\d+)$/.exec(String(s).trim());
  if (!m || +m[1] <= 0 || +m[2] <= 0) throw new UsageError(`--${name} expects WxH (e.g. 640x360), got "${s}"`);
  return [Number(m[1]), Number(m[2])];
}

/**
 * Parse "x,y" into {x, y} numbers.
 * @param {string} s @param {string} [name]
 */
export function parseXY(s, name = 'cam') {
  const p = String(s).split(',').map(Number);
  if (p.length !== 2 || !p.every(Number.isFinite)) throw new UsageError(`--${name} expects x,y (e.g. 120,0), got "${s}"`);
  return { x: p[0], y: p[1] };
}

/**
 * Run an async main(), mapping errors to exit codes: UsageError -> 2, other errors -> 1. main() returns the exit code.
 * env PX_TIMEOUT=<s> exits 1 after that many seconds.
 * @param {string} name script name for messages
 * @param {() => Promise<number | void> | number | void} main
 */
export function runMain(name, main) {
  // PX_TIMEOUT=<seconds>: a watchdog for any script (macOS has no `timeout` command)
  const limit = Number(process.env.PX_TIMEOUT);
  if (limit > 0) setTimeout(() => { console.error(`${name}: TIMEOUT after ${limit} s (PX_TIMEOUT)`); process.exit(1); }, limit * 1000).unref();
  Promise.resolve().then(main).then(
    (code) => process.exit(code ?? 0),
    (e) => {
      if (e instanceof UsageError) { console.error(`${name}: ${e.message} (see --help)`); process.exit(2); }
      console.error(`${name}: ERROR ${process.env.PX_DEBUG ? e.stack : e.message}`);
      process.exit(1);
    },
  );
}

/** @param {number} bytes */
export function fmtBytes(bytes) {
  return bytes >= 1e6 ? `${(bytes / 1e6).toFixed(2)} MB` : bytes >= 1e3 ? `${(bytes / 1e3).toFixed(1)} KB` : `${bytes} B`;
}
