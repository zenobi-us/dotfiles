#!/usr/bin/env node
// @ts-check
// serve — static file server for a project folder (zero dependencies, Node built-ins only).
//
//   node <skill>/scripts/serve.mjs [--port 8080] [--root .] [--host 127.0.0.1] [--verbose] [--detach]
//   node <skill>/scripts/serve.mjs --status | --stop        (query / stop the instance on that port)
//
// - Cache-Control: no-store on everything, correct MIME types, index.html for directories
// - Range requests (audio/video seeking), HEAD, path-traversal protection
// - If the port is already held by another instance of this server FOR THE SAME ROOT it prints a message and exits 0,
//   so it is safe to start blindly. Another root on that port is an error (exit 1): pages would load the wrong files.
// - --detach: start in the background, wait until it answers, print the URL and exit (no `&` needed).
// - Binds 127.0.0.1 (and ::1) by default; --host with another address exposes the folder to that network.
// - No Access-Control-Allow-Origin header is sent, so a page on another origin cannot read any response.
// - The identity endpoint (/__pixelcore_serve) answers { server, pid, rootHash }: rootHash is the sha256 of the served
//   folder's real path (rootHash() below), never the path itself. Callers hash their own folder and compare.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

/** Default port (also the harness's default base URL port). Override with --port or PX_PORT. */
export const DEFAULT_PORT = Number(process.env.PX_PORT) || 8080;
const ID_PATH = '/__pixelcore_serve';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8',
  '.glsl': 'text/plain; charset=utf-8', '.vert': 'text/plain; charset=utf-8', '.frag': 'text/plain; charset=utf-8',
  '.wgsl': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.avif': 'image/avif', '.bmp': 'image/bmp', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav',
  '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.dat': 'application/octet-stream',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2',
};

/**
 * The id of a folder as the identity endpoint reports it: the sha256 (hex) of its real path.
 * @param {string} dir @returns {string}
 */
export function rootHash(dir) {
  let real = path.resolve(dir);
  try { real = fs.realpathSync(real); } catch { /* keep the resolved path */ }
  return crypto.createHash('sha256').update(real).digest('hex');
}

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * @param {string} root
 * @param {{ verbose?: boolean, log?: (line: string) => void }} [opts]
 * @returns {(req: http.IncomingMessage, res: http.ServerResponse) => void}
 */
function makeHandler(root, { verbose = false, log = console.log } = {}) {
  const rootReal = fs.realpathSync(root);
  const id = JSON.stringify({ server: 'pixelcore-serve', pid: process.pid, rootHash: rootHash(rootReal) });
  return (req, res) => {
    const started = Date.now();
    const base = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const send = (status, headers, body) => {
      res.writeHead(status, { ...base, ...headers });
      if (body && req.method !== 'HEAD') res.end(body); else res.end();
      if (verbose || status >= 500) log(`[serve] ${status} ${req.method} ${req.url} ${Date.now() - started}ms`);
    };
    const text = (status, msg) => send(status, { 'Content-Type': 'text/plain; charset=utf-8' }, msg + '\n');

    if (req.method !== 'GET' && req.method !== 'HEAD') return text(405, 'method not allowed');
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      return text(400, 'bad request');
    }
    if (pathname === ID_PATH) {
      return send(200, { 'Content-Type': 'application/json; charset=utf-8' }, id);
    }
    if (pathname.includes('\0')) return text(400, 'bad request');
    // resolve inside root; reject anything that escapes it (.. segments, symlinks pointing outside)
    let file = path.join(rootReal, path.normalize('/' + pathname));
    if (file !== rootReal && !file.startsWith(rootReal + path.sep)) return text(403, 'forbidden');
    let st;
    try {
      st = fs.statSync(file);
      const real = fs.realpathSync(file);
      if (real !== rootReal && !real.startsWith(rootReal + path.sep)) return text(403, 'forbidden');
    } catch {
      if (pathname === '/favicon.ico') return send(204, {});
      return text(404, `not found: ${pathname}`);
    }
    if (st.isDirectory()) {
      if (!pathname.endsWith('/')) return send(301, { Location: encodeURI(pathname) + '/' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '') });
      const index = path.join(file, 'index.html');
      if (fs.existsSync(index)) { file = index; st = fs.statSync(index); }
      else {
        const items = fs.readdirSync(file, { withFileTypes: true }).filter((d) => !d.name.startsWith('.'))
          .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
        const rows = items.map((d) => `<li><a href="${encodeURIComponent(d.name)}${d.isDirectory() ? '/' : ''}">${esc(d.name)}${d.isDirectory() ? '/' : ''}</a></li>`);
        return send(200, { 'Content-Type': 'text/html; charset=utf-8' },
          `<!doctype html><meta charset="utf-8"><title>${esc(pathname)}</title><body style="font:14px monospace;background:#111;color:#ccc"><h3>${esc(pathname)}</h3><ul>${pathname !== '/' ? '<li><a href="../">../</a></li>' : ''}${rows.join('')}</ul>`);
      }
    }
    if (!st.isFile()) return text(403, 'forbidden');
    const headers = {
      'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Accept-Ranges': 'bytes', 'Last-Modified': st.mtime.toUTCString(),
    };
    let start = 0, end = st.size - 1, status = 200;
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (m && (m[1] || m[2])) {
        if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); }
        else { start = Math.max(0, st.size - Number(m[2])); }
        if (start > end || start >= st.size) return send(416, { 'Content-Range': `bytes */${st.size}`, 'Content-Type': 'text/plain; charset=utf-8' }, 'range not satisfiable\n');
        status = 206;
        headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
      }
    }
    headers['Content-Length'] = st.size === 0 ? 0 : end - start + 1;
    res.writeHead(status, { ...base, ...headers });
    if (req.method === 'HEAD' || st.size === 0) { res.end(); if (verbose) log(`[serve] ${status} ${req.method} ${req.url}`); return; }
    const stream = fs.createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    stream.on('end', () => { if (verbose) log(`[serve] ${status} ${req.method} ${req.url} ${end - start + 1}b ${Date.now() - started}ms`); });
    stream.pipe(res);
  };
}

/**
 * Is one of our servers already answering on this port? Its id: the process id (what --stop signals) and the hash of
 * the folder it serves (compare with rootHash(dir)).
 * @param {number} port @param {string} [host]
 * @returns {Promise<{ server: string, pid: number, rootHash: string } | null>}
 */
export async function probe(port, host = '127.0.0.1') {
  try {
    const r = await fetch(`http://${host}:${port}${ID_PATH}`, { signal: AbortSignal.timeout(1500) });
    const j = await r.json();
    return j && j.server === 'pixelcore-serve' ? j : null;
  } catch {
    return null;
  }
}

/**
 * Start a server. Resolves { port, root, close(), already }; `already` is set (and nothing is started)
 * when another instance of this server already owns the port: it is that instance's id ({ pid, rootHash }), and
 * `root` is then the folder that was asked for, which that instance serves only when already.rootHash equals
 * rootHash(root). Rejects if something else holds the port. Port 0 picks a free port.
 * @param {{ port?: number, root?: string, host?: string, verbose?: boolean, log?: (line: string) => void }} [opts]
 * @returns {Promise<{ port: number, root: string, already: any, close: () => Promise<void> }>}
 */
export function startServer({ port = DEFAULT_PORT, root = process.cwd(), host = '127.0.0.1', verbose = false, log = console.log } = {}) {
  root = path.resolve(root);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return Promise.reject(new Error(`root is not a directory: ${root}`));
  const handler = makeHandler(root, { verbose, log });
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.on('error', async (err) => {
      if (err.code === 'EADDRINUSE') {
        const other = await probe(port, host);
        if (other) return resolve({ port, root, already: other, close: async () => {} });
        return reject(new Error(`port ${port} is in use by another program (not pixelcore serve); pick another with --port`));
      }
      reject(err);
    });
    server.listen(port, host, () => {
      const actual = server.address().port;
      // also answer on IPv6 loopback so http://localhost works whichever address the browser tries first
      let v6 = null;
      if (host === '127.0.0.1') {
        v6 = http.createServer(handler);
        v6.on('error', () => { v6 = null; });
        v6.listen(actual, '::1');
      }
      resolve({
        port: actual, root, already: null,
        close: () => new Promise((done) => { v6?.close(); server.closeAllConnections?.(); v6?.closeAllConnections?.(); server.close(() => done()); }),
      });
    });
  });
}

/**
 * Another instance of this server owns the port: fine for the same root (exit 0), an error for another root (exit 1).
 * The other folder is known only by its hash, so the message names the process id, not the folder.
 * @param {{ pid: number, rootHash: string }} other @param {string} root requested root @param {number} port
 */
function reportAlready(other, root, port) {
  let want = root;
  try { want = fs.realpathSync(root); } catch { /* keep */ }
  if (rootHash(want) === other.rootHash) {
    console.log(`serve: already running on http://localhost:${port}/ (pid ${other.pid}, root ${want}) - nothing to do`);
    process.exit(0);
  }
  console.error(`serve: ERROR port ${port} already serves ANOTHER folder (pid ${other.pid}), not ${want}.
serve: pages on that port would load that folder's files. Use another port for this project, e.g.
serve:   node ${fileURLToPath(import.meta.url)} --port ${port + 1} --root ${want} --detach
serve: and run the scripts with PX_PORT=${port + 1} (or stop the other one: --stop --port ${port}).`);
  process.exit(1);
}

async function main() {
  const argv = process.argv.slice(2);
  /** @type {any} */
  const opt = { port: DEFAULT_PORT, root: process.cwd(), host: '127.0.0.1', verbose: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => (a.includes('=') ? a.slice(a.indexOf('=') + 1) : argv[++i]);
    if (a === '--help' || a === '-h') {
      console.log(`serve — static file server (no caching, Range, MIME types, loopback by default)

  node scripts/serve.mjs [--port ${DEFAULT_PORT}] [--root <dir>] [--host 127.0.0.1] [--verbose] [--detach]
  node scripts/serve.mjs --status | --stop

  --root     folder to serve (default: the current directory)
  --port     default ${DEFAULT_PORT} (env PX_PORT); 0 = any free port
  --host     address to bind (default 127.0.0.1, which also answers on ::1). Any other address, e.g. 0.0.0.0,
             exposes the folder to that network
  --detach   run in the background (detached); returns once the server answers, prints its URL and pid
  --status   print whether an instance of this server runs on the port, and whether it serves --root (exit 0 either way)
  --stop     SIGTERM the instance on the port

Starting it twice on one port for the same root is harmless: the second prints "already running" and exits 0.
Another project's server on the port is an ERROR (exit 1): pick another --port (new-project prints one per project)
and give the scripts the same port (env PX_PORT=<port> or PX_BASE=http://localhost:<port>).
Exit codes: 0 ok / already running for this root, 1 bad arguments, the port serves another root, or the port is held
by another program.`);
      return;
    } else if (a.startsWith('--port')) opt.port = Number(val());
    else if (a.startsWith('--root')) opt.root = val();
    else if (a.startsWith('--host')) opt.host = val();
    else if (a === '--verbose' || a === '-v') opt.verbose = true;
    else if (a === '--status') opt.status = true;
    else if (a === '--stop') opt.stop = true;
    else if (a === '--detach') opt.detach = true;
    else { console.error(`serve: unknown argument ${a}`); process.exit(1); }
  }
  if (!Number.isInteger(opt.port) || opt.port < 0 || opt.port > 65535) { console.error('serve: bad --port'); process.exit(1); }
  if (opt.status || opt.stop) {
    const other = await probe(opt.port, opt.host);
    if (!other) { console.log(`serve: nothing of ours is running on port ${opt.port}`); return; }
    if (opt.status) {
      const root = path.resolve(opt.root);
      console.log(`serve: running on http://localhost:${opt.port}/ (pid ${other.pid}, ${other.rootHash === rootHash(root) ? `root ${root}` : `serving another folder than ${root}`})`);
      return;
    }
    try { process.kill(other.pid, 'SIGTERM'); console.log(`serve: stopped pid ${other.pid} on port ${opt.port}`); } catch (e) { console.error(`serve: could not stop pid ${other.pid}: ${e.message}`); process.exit(1); }
    return;
  }
  if (opt.detach) {
    const root = path.resolve(opt.root);
    const other = opt.port ? await probe(opt.port, opt.host) : null;
    if (other) return reportAlready(other, root, opt.port);
    const args = [fileURLToPath(import.meta.url), '--port', String(opt.port), '--root', root, '--host', opt.host, ...(opt.verbose ? ['--verbose'] : [])];
    if (!opt.port) { console.error('serve: --detach needs a fixed --port (0 = random cannot be reported back)'); process.exit(1); }
    const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore' });
    child.unref();
    for (let i = 0; i < 100; i++) {
      const p = await probe(opt.port, opt.host);
      if (p) {
        if (p.rootHash !== rootHash(root)) return reportAlready(p, root, opt.port);
        console.log(`serve: http://localhost:${opt.port}/  ->  ${fs.realpathSync(root)}   (detached, pid ${p.pid}; stop with --stop --port ${opt.port})`);
        process.exit(0);
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    console.error(`serve: the detached server did not answer on port ${opt.port} within 5 s (port held by another program?)`);
    process.exit(1);
  }
  let srv;
  try {
    srv = await startServer(opt);
  } catch (e) {
    console.error(`serve: ${e.message}`);
    process.exit(1);
  }
  if (srv.already) return reportAlready(srv.already, path.resolve(opt.root), opt.port);
  console.log(`serve: http://localhost:${srv.port}/  ->  ${srv.root}   (pid ${process.pid}, no-store${opt.verbose ? ', verbose' : ''})`);
  const stop = () => { srv.close().then(() => process.exit(0)); setTimeout(() => process.exit(0), 500).unref(); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
