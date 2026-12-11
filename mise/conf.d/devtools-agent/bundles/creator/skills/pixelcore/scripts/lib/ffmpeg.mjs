// @ts-check
// Find ffmpeg / ffprobe even when they are not on PATH. A shell started without a login profile often misses the
// package-manager folders (Homebrew on Apple silicon installs to /opt/homebrew/bin), so every script that encodes
// video or reads non-PNG images asks here instead of spawning the bare name.
//
//   const ff = findTool('ffmpeg');       // { path: '/opt/homebrew/bin/ffmpeg' | null, looked: [...] }
//   if (ff.path) spawnSync(ff.path, args);
//
// Order: $PX_FFMPEG / $PX_FFPROBE (a full path), PATH, then the usual install folders. PX_NO_FFMPEG=1 hides both
// (forces the PNG-sequence path). Results are cached per process.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/** Folders tried after PATH, in order (Homebrew on Apple silicon, Homebrew on Intel / manual installs, MacPorts,
 *  Linux packages, snaps). */
export const TOOL_DIRS = Object.freeze(['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin', '/usr/bin', '/snap/bin']);

/** @type {Map<string, { path: string | null, looked: string[] }>} */
const cache = new Map();

/**
 * Does running `bin -version` succeed?
 * @param {string} bin
 */
function runs(bin) {
  const r = spawnSync(bin, ['-hide_banner', '-version'], { stdio: 'ignore' });
  return r.status === 0;
}

/**
 * Locate ffmpeg or ffprobe.
 * @param {'ffmpeg' | 'ffprobe'} name
 * @param {{ env?: NodeJS.ProcessEnv, dirs?: readonly string[], fresh?: boolean, skipPath?: boolean }} [o]  env / dirs / skipPath:
 *   overrides for a caller that needs a controlled lookup
 * @returns {{ path: string | null, looked: string[] }}
 */
export function findTool(name, o = {}) {
  const env = o.env ?? process.env;
  const key = `${name}|${o.skipPath ? 'nopath' : ''}|${o.dirs ? o.dirs.join(':') : ''}|${env.PX_NO_FFMPEG ? 1 : 0}|${env.PX_FFMPEG || ''}|${env.PX_FFPROBE || ''}`;
  if (!o.fresh && cache.has(key)) return /** @type {any} */ (cache.get(key));
  /** @type {string[]} */ const looked = [];
  const done = (/** @type {string | null} */ p) => { const r = { path: p, looked }; cache.set(key, r); return r; };
  if (env.PX_NO_FFMPEG) { looked.push('PX_NO_FFMPEG is set'); return done(null); }
  const override = name === 'ffmpeg' ? env.PX_FFMPEG : env.PX_FFPROBE || (env.PX_FFMPEG ? path.join(path.dirname(env.PX_FFMPEG), 'ffprobe') : '');
  if (override) {
    looked.push(override);
    if (fs.existsSync(override) && runs(override)) return done(override);
  }
  if (!o.skipPath) {
    looked.push('PATH');
    if (runs(name)) return done(name);
  }
  for (const d of o.dirs ?? TOOL_DIRS) {
    const p = path.join(d, name);
    looked.push(p);
    if (fs.existsSync(p) && runs(p)) return done(p);
  }
  return done(null);
}

/** ffmpeg to spawn (a full path when it is off PATH), or null. */
export function ffmpegBin() { return findTool('ffmpeg').path; }

/** ffprobe to spawn, or null. */
export function ffprobeBin() { return findTool('ffprobe').path; }

/**
 * One line for a missing tool: where it looked and how to fix it.
 * @param {'ffmpeg' | 'ffprobe'} name
 */
export function missingNote(name) {
  const r = findTool(name);
  if (r.path) return '';
  return `${name} not found (looked in: ${r.looked.join(', ')}). Install it, or point at it: PX_${name.toUpperCase()}=/full/path/to/${name}`;
}

// ---------------------------------------------------------------- MP4 colour: chroma, factor, GIF delays

/** The pixel formats record.mjs encodes an MP4 in: 4:2:0 (plays everywhere) and 4:4:4 (full colour per px). */
export const PIX_FMTS = Object.freeze(['yuv420p', 'yuv444p']);

/**
 * The automatic MP4 upscale of a w x h frame: the smallest whole factor that brings the SHORTER side to 720 px, never
 * past 1920 px on the longer side, and EVEN whenever an even factor fits (the next one up, else the one below): 4:2:0
 * video stores one colour sample per 2x2 output px, so only an even factor keeps every art px on whole samples.
 * @param {number} w @param {number} h
 */
export function autoUpscale(w, h) {
  const cap = Math.max(1, Math.floor(1920 / Math.max(w, h)));
  const n = Math.max(1, Math.min(Math.ceil(720 / Math.min(w, h)), cap));
  if (!(n & 1)) return n;
  return n + 1 <= cap ? n + 1 : n > 1 ? n - 1 : 1;
}

/**
 * What an MP4 at upscale `n` in pixel format `pixFmt` does to the art's colour: '' when every art px keeps its own
 * colour (an even factor, or 4:4:4), else one sentence naming the cause and the ways out.
 * @param {number} n the whole-number upscale @param {string} [pixFmt]
 */
export function chromaNote(n, pixFmt = 'yuv420p') {
  if (pixFmt !== 'yuv420p' || !(n & 1)) return '';
  return `x${n} in yuv420p stores one colour sample per 2x2 output px, so at an odd factor 1 px colour detail is averaged with its neighbours and smears${n === 1 ? ' (x1 is the art\'s own size)' : ''}. `
    + 'Ways out: an even --upscale (the automatic one is even), --pix-fmt yuv444p (full colour at any factor; not every player decodes it), or the GIF / PNG frames for a file at the art\'s own size (ref.mjs formats 9)';
}

/**
 * ffmpeg arguments that encode the PNG sequence f_00000.png … of `dir` as H.264: whole-number nearest upscale, padded
 * to the output size (4:2:0: at an even offset, so the pad does not shift the art off the colour grid), BT.709.
 * @param {string} dir @param {number} fps @param {string} out @param {{ n: number, outW: number, outH: number }} g
 * @param {number} crf @param {string} [pixFmt] one of PIX_FMTS
 * @returns {string[]}
 */
export function mp4Args(dir, fps, out, g, crf, pixFmt = 'yuv420p') {
  if (!PIX_FMTS.includes(pixFmt)) throw new Error(`pixel format "${pixFmt}" is not one of ${PIX_FMTS.join(', ')}`);
  const at = pixFmt === 'yuv420p' ? 'trunc((ow-iw)/4)*2:trunc((oh-ih)/4)*2' : '(ow-iw)/2:(oh-ih)/2';
  const vf = `scale=iw*${g.n}:ih*${g.n}:flags=neighbor,pad=${g.outW}:${g.outH}:${at}:black,`
    + `scale=out_color_matrix=bt709:out_range=tv:flags=neighbor,format=${pixFmt}`;
  return ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, 'f_%05d.png'),
    '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', pixFmt,
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', out];
}

/**
 * The delays a GIF at `fps` holds its frames for, in hundredths of a second (a GIF delay is a whole number of them):
 * frame i starts at round(100 i / fps). `even` is false when they are not all the same.
 * @param {number} fps @returns {{ delays: number[], even: boolean, text: string }} delays: the distinct values, ascending;
 *   text: '' when even, else one sentence
 */
export function gifDelays(fps) {
  /** @type {Set<number>} */ const seen = new Set();
  const n = Math.max(2, Math.min(600, Math.round(fps * 4)));
  for (let i = 0; i < n; i++) seen.add(Math.round((100 * (i + 1)) / fps) - Math.round((100 * i) / fps));
  const delays = [...seen].sort((a, b) => a - b), even = delays.length === 1;
  return { delays, even, text: even ? '' : `a GIF holds each frame a whole number of hundredths of a second, and 100 / ${fps} is not whole: its frames last ${delays.join(' and ')} cs in turn, so steady motion steps unevenly in the GIF. `
    + 'Even delays: --fps 20, 25 or 50 (step mode: 10 or 20)' };
}
