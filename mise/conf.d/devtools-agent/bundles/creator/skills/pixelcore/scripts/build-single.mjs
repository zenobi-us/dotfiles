#!/usr/bin/env node
// @ts-check
// build-single — inline a project's ES-module graph (and optional assets) into ONE self-contained HTML file that
// works over http(s) and from file:// with no other files. See --help.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs, runMain, UsageError, fmtBytes } from './lib/cli.mjs';
import { ffmpegBin } from './lib/ffmpeg.mjs';
import { gateLine } from './lib/clock.mjs';

const HELP = `build-single — one self-contained HTML file from a project's index.html + ES modules

  node scripts/build-single.mjs <index.html> --out dist/game.html [options]

  --out <file>        output HTML (required)
  --title <text>      replace the <title>
  --embed <dir>       embed every file under <dir> (relative to the html; repeatable). App code keeps reaching them
                      with fetch('<dir>/<file>'): a tiny shim answers those fetches from the page, decoding
                      each file only when it is first requested (lazy). Audio files are skipped unless --audio.
  --audio             include audio files (mp3 ogg wav flac m4a aac opus) from the --embed folders
  --audio-bitrate <k> re-encode embedded audio to MP3 at this bitrate with ffmpeg (e.g. 64k) to save space
  --exclude <text>    drop modules whose path contains <text> (repeatable); their side-effect imports are removed
  --keep-comments     do not strip whole-line // comments and standalone /** */ blocks
  --budget <MB>       warn when the output is bigger (default 8)

How: walks static imports (import/export ... from, import '...', literal import('...')) from every
<script type="module"> of the html, rewrites relative specifiers to "@app/<path>", and puts each module in an
importmap as a data: URL. Local stylesheets and classic scripts are inlined; modulepreload links are dropped.
Warnings: non-literal import(), import.meta.url (relative URLs against it break inside a data: module), bare or
remote specifiers (kept as they are), fetches of files that were not embedded.
With a budget clock (round.mjs --start) in the current folder the first line says whether this build is a SAFETY COPY
or the FINAL CAPTURE; it never changes the exit code.
Exit codes: 0 ok (warnings allowed) · 1 build error (missing module, unreadable html) · 2 bad arguments.
`;

const AUDIO_EXT = new Set(['.mp3', '.ogg', '.oga', '.opus', '.wav', '.flac', '.m4a', '.aac']);
const MIME = {
  '.json': 'application/json', '.txt': 'text/plain', '.csv': 'text/plain', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg',
  '.wav': 'audio/wav', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wasm': 'application/wasm', '.glsl': 'text/plain',
  '.bin': 'application/octet-stream', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.js': 'text/javascript', '.mjs': 'text/javascript',
};

// static import / export-from at statement start (multi-line clauses allowed), side-effect imports, literal dynamic imports
const IMPORT_RE = /((?<=^|[;\n}])[ \t]*(?:import|export)\s+(?:[^;'"`]*?\s+from\s+)?)(['"])([^'"\n]+)\2/g;
const DYN_RE = /(\bimport\s*\(\s*)(['"])([^'"\n]+)\2(\s*\))/g;
const DYN_ANY_RE = /\bimport\s*\(\s*(?!['"])/g;

/**
 * Strip standalone JSDoc blocks and whole-line // comments (never touching code on the same line).
 * @param {string} src
 */
export function stripComments(src) {
  let out = src.replace(/^[ \t]*\/\*\*(?:(?!\*\/)[\s\S])*?\*\/[ \t]*\r?\n/gm, '');
  out = out.replace(/^[ \t]*\/\/[^\n]*\r?\n/gm, '');
  return out.replace(/\n{3,}/g, '\n\n');
}

/** @param {string} spec */
const isRelative = (spec) => spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('/');

/**
 * Build the single HTML. Returns { html, modules, assets, warnings, bytes }.
 * @param {{ html: string, title?: string, embed?: string[], audio?: boolean, audioBitrate?: string, exclude?: string[], keepComments?: boolean }} o
 */
export function buildSingle(o) {
  const htmlFile = path.resolve(o.html);
  const root = path.dirname(htmlFile);
  let html = fs.readFileSync(htmlFile, 'utf8');
  /** @type {string[]} */ const warnings = [];
  const warn = (/** @type {string} */ m) => { if (!warnings.includes(m)) warnings.push(m); };
  const exclude = o.exclude ?? [];
  const excluded = (/** @type {string} */ rel) => exclude.some((x) => rel.includes(x));
  /** @type {Map<string, string>} */ const modules = new Map();
  /** @type {string[]} */ const queue = [];
  const toRel = (/** @type {string} */ abs) => path.relative(root, abs).split(path.sep).join('/');
  const resolveSpec = (/** @type {string} */ fromAbsDir, /** @type {string} */ spec) => {
    const clean = spec.split(/[?#]/)[0];
    return clean.startsWith('/') ? path.join(root, clean) : path.resolve(fromAbsDir, clean);
  };

  /** rewrite imports of a module's source; `fromDir` = its directory; `name` for messages */
  const rewrite = (/** @type {string} */ src, /** @type {string} */ fromDir, /** @type {string} */ name) => {
    if (!o.keepComments) src = stripComments(src);
    // comment spans left in the code (inline JSDoc such as {import('./x.js').T}): imports there are types, not code
    /** @type {Array<[number, number]>} */ const cspans = [];
    const findComments = () => {
      cspans.length = 0;
      for (const m of src.matchAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g)) cspans.push([/** @type {number} */ (m.index), /** @type {number} */ (m.index) + m[0].length]);
    };
    findComments();
    const inComment = (/** @type {number} */ i) => cspans.some(([a, b]) => i >= a && i < b);
    for (const m of src.matchAll(DYN_ANY_RE)) {
      const i = /** @type {number} */ (m.index), line = src.slice(src.lastIndexOf('\n', i) + 1, src.indexOf('\n', i) >>> 0);
      if (inComment(i) || src[i - 1] === '.' || /^\s*import\s*\([^)]*\)\s*\{/.test(line)) continue;   // a type, a.import(), a method
      warn(`${name}: import() with a non-literal specifier cannot be inlined and will fail in the single file`);
      break;
    }
    if (/\bimport\.meta\.url\b/.test(src)) warn(`${name}: uses import.meta.url - URLs built from it point into a data: URL in the single file (use fetch of an --embed file instead)`);
    const fix = (/** @type {string} */ whole, /** @type {string} */ prefix, /** @type {string} */ q, /** @type {string} */ spec, /** @type {string} */ suffix = '', dynamic = false) => {
      if (!isRelative(spec)) {
        if (/^(https?:)?\/\//.test(spec)) warn(`${name}: remote import "${spec}" kept (needs the network)`);
        else if (!spec.startsWith('@app/')) warn(`${name}: bare import "${spec}" kept (needs an importmap entry)`);
        return whole;
      }
      const abs = resolveSpec(fromDir, spec);
      const rel = toRel(abs);
      if (excluded(rel)) {
        if (!dynamic && /^\s*import\s+$/.test(prefix)) return '';
        warn(`${name}: imports excluded module ${rel} by name - it will fail at run time`);
        return whole;
      }
      if (!fs.existsSync(abs)) throw new Error(`${name}: missing module ${spec} (-> ${rel})`);
      if (!modules.has(rel) && !queue.includes(rel)) queue.push(rel);
      if (dynamic) warn(`${name}: dynamic import('${spec}') inlined (it now loads from the importmap)`);
      return `${prefix}${q}@app/${rel}${q}${suffix}`;
    };
    src = src.replace(IMPORT_RE, (w, p, q, s) => fix(w, p, q, s));
    findComments();                                   // offsets moved with the static rewrites
    src = src.replace(DYN_RE, (w, p, q, s, e, at) => (inComment(at) ? w : fix(w, p, q, s, e, true)));
    return src;
  };

  // 1. module scripts in the html (src= entries and inline modules)
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (whole, attrs, body) => {
    const isModule = /\btype\s*=\s*["']?module["']?/i.test(attrs);
    const srcM = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (/\btype\s*=\s*["']?importmap/i.test(attrs)) { warn('the html already has an importmap: its entries are merged'); return whole; }
    if (isModule) {
      if (srcM) {
        const spec = srcM[1];
        if (!isRelative(spec) && !/^[\w.-]/.test(spec)) return whole;
        if (/^(https?:)?\/\//.test(spec)) { warn(`remote module script ${spec} kept`); return whole; }
        const abs = resolveSpec(root, spec.startsWith('.') || spec.startsWith('/') ? spec : './' + spec);
        if (!fs.existsSync(abs)) throw new Error(`html: missing module script ${spec}`);
        const rel = toRel(abs);
        if (!modules.has(rel) && !queue.includes(rel)) queue.push(rel);
        return `<script type="module">import '@app/${rel}';</script>`;
      }
      return `<script type="module">${rewrite(body, root, 'inline module')}</script>`;
    }
    if (srcM && !/^(https?:)?\/\//.test(srcM[1]) && !srcM[1].startsWith('data:')) {
      const abs = resolveSpec(root, srcM[1].startsWith('.') || srcM[1].startsWith('/') ? srcM[1] : './' + srcM[1]);
      if (!fs.existsSync(abs)) throw new Error(`html: missing script ${srcM[1]}`);
      const code = fs.readFileSync(abs, 'utf8').replace(/<\/script/gi, '<\\/script');
      const rest = attrs.replace(/\bsrc\s*=\s*["'][^"']*["']/i, '');
      return `<script${rest}>${code}</script>`;
    }
    return whole;
  });
  // 2. walk the graph
  while (queue.length) {
    const rel = /** @type {string} */ (queue.shift());
    if (modules.has(rel)) continue;
    const abs = path.join(root, rel);
    modules.set(rel, ''); // reserve (cycles)
    modules.set(rel, rewrite(fs.readFileSync(abs, 'utf8'), path.dirname(abs), rel));
  }
  // 3. links: drop modulepreload, inline local stylesheets
  html = html.replace(/<link\b[^>]*\brel\s*=\s*["']?modulepreload["']?[^>]*>\s*/gi, '');
  html = html.replace(/<link\b([^>]*)\brel\s*=\s*["']?stylesheet["']?([^>]*)>/gi, (whole, a, b) => {
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(a + b);
    if (!href || /^(https?:)?\/\//.test(href[1]) || href[1].startsWith('data:')) return whole;
    const abs = resolveSpec(root, href[1].startsWith('.') || href[1].startsWith('/') ? href[1] : './' + href[1]);
    if (!fs.existsSync(abs)) { warn(`stylesheet ${href[1]} not found - link kept`); return whole; }
    return `<style>${fs.readFileSync(abs, 'utf8').replace(/<\/style/gi, '<\\/style')}</style>`;
  });
  if (o.title !== undefined) {
    const t = o.title.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
    if (/<title>[\s\S]*?<\/title>/i.test(html)) html = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${t}</title>`);
    else html = html.replace(/<head[^>]*>/i, (h) => `${h}\n<title>${t}</title>`);
  }
  // 4. assets
  /** @type {{ key: string, bytes: number, type: string }[]} */ const assets = [];
  let assetTags = '';
  for (const dir of o.embed ?? []) {
    const absDir = path.resolve(root, dir);
    if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) throw new Error(`--embed ${dir}: not a directory under ${root}`);
    const walk = (/** @type {string} */ d) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (ent.name.startsWith('.')) continue;
        const f = path.join(d, ent.name);
        if (ent.isDirectory()) { walk(f); continue; }
        const ext = path.extname(f).toLowerCase();
        if (AUDIO_EXT.has(ext) && !o.audio) continue;
        let buf = fs.readFileSync(f), type = MIME[/** @type {keyof typeof MIME} */ (ext)] || 'application/octet-stream';
        if (AUDIO_EXT.has(ext) && o.audioBitrate) {
          const r = spawnSync(ffmpegBin() || 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', f, '-c:a', 'libmp3lame', '-b:a', o.audioBitrate, '-f', 'mp3', 'pipe:1'], { maxBuffer: 1 << 28 });
          if (r.status === 0 && r.stdout?.length) { buf = r.stdout; type = 'audio/mpeg'; } else warn(`ffmpeg could not re-encode ${toRel(f)} - embedded as is`);
        }
        const key = toRel(f);
        assets.push({ key, bytes: buf.length, type });
        assetTags += `<script type="text/plain" data-px-asset="${key.replace(/"/g, '&quot;')}" data-type="${type}">${buf.toString('base64')}</script>\n`;
      }
    };
    walk(absDir);
  }
  const shim = assets.length ? `<script>
(() => { // embedded assets: answered from the page, each decoded on first use
  // asset tags sit at the end of <body>: index them on first use (module code runs after parsing, so they exist)
  const els = new Map(); const scan = () => { if (!els.size) for (const e of document.querySelectorAll('script[data-px-asset]')) els.set(e.dataset.pxAsset, e); };
  const cache = new Map(); const realFetch = window.fetch.bind(window);
  const find = (u) => { scan(); let p; try { p = decodeURIComponent(new URL(u, document.baseURI).pathname); } catch (e) { return null; }
    for (const k of els.keys()) if (p === '/' + k || p.endsWith('/' + k)) return k; return null; };
  const bytes = (k) => { let b = cache.get(k); if (!b) { const s = atob(els.get(k).textContent.trim()); b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); cache.set(k, b); } return b; };
  window.fetch = (input, init) => { const u = typeof input === 'string' ? input : input && input.url; const k = u && find(u);
    if (!k) return realFetch(input, init);
    return Promise.resolve(new Response(bytes(k), { status: 200, headers: { 'Content-Type': els.get(k).dataset.type } })); };
  window.__pxAssets = { list: () => (scan(), [...els.keys()]), bytes };
})();
</script>\n` : '';
  // 5. importmap + assemble
  const importMap = { imports: /** @type {Record<string, string>} */ ({}) };
  // (a .json module keeps its own type: `import data from './data.json' with { type: 'json' }` needs a JSON response)
  for (const [rel, src] of modules) importMap.imports[`@app/${rel}`] = `data:${/\.json$/i.test(rel) ? 'application/json' : 'text/javascript'};base64,` + Buffer.from(src, 'utf8').toString('base64');
  const headInsert = `<script type="importmap">${JSON.stringify(importMap)}</script>\n${shim}`;
  // after <meta charset> (it must stay within the first 1024 bytes), else right after <head>
  const charset = /<meta\s+charset\s*=\s*["']?[\w-]+["']?\s*\/?>/i;
  if (charset.test(html)) html = html.replace(charset, (m) => `${m}\n${headInsert}`);
  else if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, (h) => `${h}\n<meta charset="utf-8">\n${headInsert}`);
  else html = `<meta charset="utf-8">\n${headInsert}${html}`;
  if (assetTags) {
    if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, (b) => assetTags + b);
    else html += assetTags;
  }
  // fetches of local files that were not embedded
  for (const [rel, src] of modules) {
    for (const m of src.matchAll(/\bfetch\s*\(\s*(['"`])([^'"`]+)\1/g)) {
      const u = m[2];
      if (/^(https?:|data:|blob:)/.test(u)) continue;
      const covered = assets.some((a) => a.key.endsWith(u.replace(/^\.?\//, '')));
      if (!covered) warn(`${rel}: fetch('${u}') is not embedded (add --embed <dir>${AUDIO_EXT.has(path.extname(u).toLowerCase()) ? ' --audio' : ''})`);
    }
  }
  let moduleBytes = 0; for (const s of modules.values()) moduleBytes += Buffer.byteLength(s);
  const assetBytes = assets.reduce((s, a) => s + a.bytes, 0);
  return { html, modules: [...modules.keys()], moduleBytes, assets, assetBytes, warnings, bytes: Buffer.byteLength(html) };
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { bools: ['audio', 'keep-comments'], multi: ['embed', 'exclude'],
    known: ['out', 'title', 'audio-bitrate', 'budget'] });
  if (opt.help) { console.log(HELP); return 0; }
  if (!pos[0]) throw new UsageError('missing <index.html>');
  if (!opt.out) throw new UsageError('missing --out <file.html>');
  if (!fs.existsSync(pos[0])) throw new UsageError(`no such file: ${pos[0]}`);
  // a build is a capture: it says first what it is on the budget clock (nothing without one)
  let gate = '';
  try { gate = gateLine(process.cwd(), 'build-single'); } catch { gate = ''; }
  if (gate) console.log(gate);
  const r = buildSingle({ html: pos[0], title: opt.title, embed: opt.embed, audio: !!opt.audio, audioBitrate: opt['audio-bitrate'], exclude: opt.exclude, keepComments: !!opt['keep-comments'] });
  fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true });
  fs.writeFileSync(opt.out, r.html);
  for (const w of r.warnings) console.log(`build-single: WARNING ${w}`);
  const budget = Number(opt.budget ?? 8) * 1e6;
  if (r.bytes > budget) console.log(`build-single: WARNING output is ${fmtBytes(r.bytes)}, over the ${fmtBytes(budget)} budget (large single files load slowly; drop or re-encode audio)`);
  console.log(`build-single: OK ${opt.out} ${fmtBytes(r.bytes)} — ${r.modules.length} modules (${fmtBytes(r.moduleBytes)} source), ${r.assets.length} assets (${fmtBytes(r.assetBytes)})${r.warnings.length ? `, ${r.warnings.length} warning(s)` : ''}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('build-single', main);
