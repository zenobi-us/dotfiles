#!/usr/bin/env node
// @ts-check
// selftest — does this machine run the pixelcore tooling? Node version, PNG codec, Chrome found and launched,
// WebGL2 + float render targets, real key/mouse input, non-blank screenshots, rAF rate, the page contract
// (fixture capture), ffmpeg. See --help.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseArgs, runMain } from './lib/cli.mjs';
import { launch, findChrome } from './harness.mjs';
import { startServer } from './serve.mjs';
import { decodePNG, encodePNG } from './lib/png.mjs';
import { createImage, drawText, fillRect, resizeBox, rgbToOklab, oklabToRgb } from './lib/image.mjs';
import { ffmpegBin, missingNote } from './lib/ffmpeg.mjs';

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));

const HELP = `selftest — check that this machine can run the pixelcore scripts

  node scripts/selftest.mjs [--out <dir>] [--gpu auto|hardware|swiftshader|...]

Checks: Node >= 22 (global WebSocket), PNG/Oklab helpers, Chrome/Chromium found (CHROME=/path overrides),
headless launch, WebGL2 + EXT_color_buffer_float, keyboard + mouse input reach the page, screenshots are exactly
the viewport size and not blank, rAF ~60 Hz (warning only: battery saver halves it), the page contract
(fixture page: __px.ready, capture('final'|'depth') decode, step/time), ffmpeg (optional: video).
Writes screenshots to --out (default: a temp folder). Exit codes: 0 all required checks pass · 1 a check failed.
`;

/** @param {{ width: number, height: number, data: Uint8Array }} img */
function imgStats(img) {
  const uniq = new Set(); let min = 255, max = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    const l = (img.data[i] * 2 + img.data[i + 1] * 5 + img.data[i + 2]) >> 3;
    if (l < min) min = l; if (l > max) max = l;
    uniq.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
  }
  return { unique: uniq.size, min, max };
}

async function main() {
  const { opt } = parseArgs(process.argv.slice(2), { known: ['out', 'gpu'] });
  if (opt.help) { console.log(HELP); return 0; }
  const out = path.resolve(opt.out || path.join(os.tmpdir(), 'pixelcore-selftest'));
  fs.mkdirSync(out, { recursive: true });
  let fails = 0, warns = 0;
  const ok = (/** @type {string} */ m) => console.log(`ok    ${m}`);
  const warn = (/** @type {string} */ m) => { warns++; console.log(`WARN  ${m}`); };
  const fail = (/** @type {string} */ m) => { fails++; console.log(`FAIL  ${m}`); };
  const check = (/** @type {boolean} */ cond, /** @type {string} */ good, /** @type {string} */ bad) => { if (cond) ok(good); else fail(bad); return cond; };

  const major = Number(process.versions.node.split('.')[0]);
  check(major >= 22 && !!globalThis.WebSocket, `Node ${process.versions.node} (global WebSocket)`, `Node ${process.versions.node}: need >= 22 for the global WebSocket the harness uses`);

  const img = createImage(97, 41, [12, 34, 56, 200]);
  fillRect(img, 5, 5, 40, 20, '#ff8800'); drawText(img, 2, 30, 'pixelcore', '#ffffff');
  const rt = decodePNG(encodePNG(img));
  const same = rt.width === 97 && rt.height === 41 && Buffer.compare(Buffer.from(rt.data), Buffer.from(img.data)) === 0;
  const lab = oklabToRgb(...rgbToOklab(200, 100, 50));
  check(same && lab.join() === '200,100,50' && resizeBox(img, 10, 5).width === 10, 'PNG encode/decode round-trip, Oklab, resize', 'PNG / Oklab helpers are broken');

  const ffBin = ffmpegBin();
  const ff = ffBin ? spawnSync(ffBin, ['-hide_banner', '-version'], { encoding: 'utf8' }) : null;
  if (ff && ff.status === 0) ok(`ffmpeg: ${ffBin} — ${ff.stdout.split('\n')[0].slice(0, 60)}`);
  else warn(`${missingNote('ffmpeg')}. Without it record.mjs writes PNG sequences instead of MP4/GIF and non-PNG images cannot be read`);

  const chrome = findChrome();
  if (!check(!!chrome, `Chrome: ${chrome}`, 'Chrome/Chromium not found: install it or set CHROME=/path/to/chrome')) return 1;

  const srv = await startServer({ port: 0, root: path.join(SCRIPTS_DIR, 'selftest'), log: () => {} });
  const base = `http://127.0.0.1:${srv.port}`;
  let page = null;
  try {
    page = await launch({ width: 800, height: 450, gpu: opt.gpu, rafCheck: 'silent', base, autoServe: false });
    const g = page.gpu;
    if (!check(!!g?.webgl2, `WebGL2 via ${g?.renderer} (${g?.hardware ? 'hardware' : 'SOFTWARE'}, gpu=${page.gpuMode})`, 'no WebGL2 context')) return 1;
    if (!g.hardware) warn('software WebGL2 (SwiftShader): correct but slow; frame-time numbers mean nothing');
    check(!!g.floatFbo, 'EXT_color_buffer_float (float render targets)', 'EXT_color_buffer_float missing: HDR lighting passes cannot render');
    if (page.raf && !page.raf.ok) warn(`rAF ${page.raf.fps} fps on about:blank (expected 60): ${page.raf.warning ?? ''}`);
    else if (page.raf) ok(`rAF ${page.raf.fps} fps`);

    const lines = [];
    page.on('console', (m) => lines.push(m.text));
    await page.goto('webgl2.html');
    await page.waitFor('window.__selftest && (__selftest.ok || __selftest.error)', { timeout: 10000 });
    const info = await page.eval('({ ok: __selftest.ok, error: __selftest.error, floatFbo: __selftest.floatFbo, fbo: __selftest.fboFormat })');
    check(info.ok && lines.some((t) => t.includes('selftest: OK')), `WebGL2 test page rendered (FBO ${info.fbo}), console captured`, `WebGL2 test page failed: ${info.error}`);

    const a = decodePNG(await page.shot(path.join(out, 'selftest_a.png')));
    const sa = imgStats(a);
    check(a.width === 800 && a.height === 450 && sa.unique > 500 && sa.max - sa.min > 60, `screenshot 800x450, not blank (${sa.unique} colours)`, `screenshot wrong size or blank (${a.width}x${a.height}, ${JSON.stringify(sa)})`);

    await page.key('ArrowLeft', 'down'); await page.wait(500); await page.key('ArrowLeft', 'up');
    await page.key('ArrowDown', 'press', 300);
    await page.mouse('click', 400, 225);
    const st = await page.eval('({ pos: __selftest.pos, clicks: __selftest.mouse.clicks, log: __selftest.keyLog })');
    check(st.pos.x < -0.25 && st.pos.y < -0.1 && st.clicks === 1 && st.log.includes('down:ArrowLeft:ArrowLeft:37'),
      'keyboard + mouse input delivered', `input did not reach the page (${JSON.stringify(st.pos)}, clicks ${st.clicks})`);

    const perf = await page.perf(1);
    if (perf.fps > 50 && perf.fps < 70) ok(`page rAF ${perf.fps} fps (p95 ${perf.p95Ms} ms)`); else warn(`page rAF ${perf.fps} fps (expected ~60; battery saver or a loaded machine)`);
    check(!!(perf.stats && perf.stats.frames > 0), 'perf picks up window.__px.stats()', 'window.__px.stats() not picked up by perf');

    await page.goto('fixture.html?paused=1&nohud=1');
    await page.waitFor('window.__px && __px.ready', { timeout: 10000 });
    const f1 = decodePNG(await page.capture('final', path.join(out, 'fixture_final.png')));
    const d1 = decodePNG(await page.capture('depth', path.join(out, 'fixture_depth.png')));
    const sf = imgStats(f1);
    check(f1.width === 320 && f1.height === 180 && sf.unique > 10 && d1.width === 320, `page contract: __px.capture final/depth decoded (${f1.width}x${f1.height}, ${sf.unique} colours)`, 'page contract capture failed on the fixture');
    await page.eval('__px.time(1.5)');
    const t1 = (await page.capture('final')).toString('base64');
    await page.eval('__px.step(10)');
    await page.eval('__px.time(1.5)');
    const t2 = (await page.capture('final')).toString('base64');
    check(t1 === t2, 'page contract: time(t) is reproducible (same t -> same bytes)', 'time(t) gave different frames for the same t');
    check(page.errors.length === 0, 'no uncaught page errors', `page errors: ${page.errors.join('; ')}`);
  } catch (e) {
    fail(`${e.message.split('\n')[0]}`);
  } finally {
    if (page) await page.close();
    await srv.close();
  }
  console.log(`selftest: ${fails ? 'FAIL' : 'PASS'} (${fails} failed, ${warns} warning(s)); screenshots in ${out}`);
  return fails ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('selftest', main);
