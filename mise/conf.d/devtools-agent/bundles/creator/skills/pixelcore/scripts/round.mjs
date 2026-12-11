#!/usr/bin/env node
// @ts-check
// round — one look round in one command: shoot the frame and its debug views, sheet it (beside the anchor when one is
// named, at the same pixel scale) with 4x crops of the busiest and the calmest places, read the budget clock (.t0),
// say what is open and print the exact next step; and the hand-over gate (--handover). See --help.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { parseArgs, num, parseXY, runMain, UsageError } from './lib/cli.mjs';
import { createImage, loadImage, saveImage, crop, resizeNearest, resizeBox, blit, drawText, FONT_H } from './lib/image.mjs';
import { decodePNG } from './lib/png.mjs';
import { pixelScale, decimate, prep, lookStats, lightStats, depthZ, FLAT_LIGHT, bandsFromLayers, bandsFromDepth, bandMap, planeChecks, planeHints, valueStructure, valueGate } from './look.mjs';
import { COVER, motionCoverage, coverageWhy, deadText, regionAt } from './lib/coverage.mjs';
import { camExpr, camOf, actorsExpr } from './lib/cam.mjs';
import { repetition, repetitionGate, layoutDistance, keyMotion, keyMotionGate, massMotion, farBand, midShare, figureClip, clipLine, numOf, lookChecks, LOOK_LIMITS } from './lib/measure.mjs';
import { regionCompare, objectRepetition, stampedObjects, OBJECTS } from './lib/region.mjs';
import { NATIVE_SIDE } from './lib/frame.mjs';
import { findClock, clocksInReach, parseClock, milestones, captureStart, clockAt, shownAt } from './lib/clock.mjs';
import { kindFrom, noSoundOf, isTemplate, defaultBudget } from './lib/kind.mjs';
import { ROUTES, LOOK, kindFor, lookLine, stepBytes } from './lib/routes.mjs';

// the clock of a project folder and the kind DECISIONS.md names live in lib/ (the capture tools read them too)
export { findClock, clocksInReach, parseClock, milestones, captureStart, clockAt, shownAt, gateLine } from './lib/clock.mjs';
export { kindOf, kindFrom, noSoundOf, isTemplate, defaultBudget } from './lib/kind.mjs';

const SKILL_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GALLERY = path.join(SKILL_DIR, 'assets', 'gallery');
const KINDS = ['source', 'made-with-engine', 'generated'];
/** Engine renders that are whole scenes: the default anchors when none is named. */
const SCENES = ['daylight-fog-layers', 'vertical-shaft-light-column', 'warm-interior-lamplight', 'cave-village-warm-windows',
  'cave-haze-hanging-lantern', 'dark-cave-single-warm-light', 'arena-creature-emitter'];

const HELP = `round — one look round in one command (process.md §9)

  node $S/scripts/round.mjs [url] [options]          url defaults to index.html (served on $PX_PORT, as shot.mjs)
  node $S/scripts/round.mjs --start --budget 40 --kind still   once, at the very start: start the budget clock (.t0)
                                                     and print the ROUTE of the deliverable (what to read, by when)
  node $S/scripts/round.mjs --clock                  only read the clock and print the NEXT block (no shot)
  node $S/scripts/round.mjs --note "…" "…" "…"       the 3 differences, written under the LATEST round in the LOG
  node $S/scripts/round.mjs --done <lever> "why"     a lever is spent: checked against the numbers (its gap closed or moved)
  node $S/scripts/round.mjs --done <lever> --na "why"   a lever does not apply to this brief
  node $S/scripts/round.mjs --complete               mark "a complete working version exists" in the LOG: the build
                                                     phase ends at once (--complete --undo takes it back)
  node $S/scripts/round.mjs --look                   the look list of the deliverable and the state of every item
  node $S/scripts/round.mjs --tick <id> "what shows it"   tick a look item (--tick <id> --na "why": it does not apply)
  node $S/scripts/round.mjs --handover               the ONLY way to hand over: OK from the capture mark on, REFUSED
                                                     before it with what is open, one row each: "<id>: <text> → <ref>"
                                                     (--handover --early "why" all the same)

What one round does (about 1 s on a live page):
  1. shoots the frame: final, albedo, light, depth, normal, sun, shadow, prelut and material views at 1x into
     <dir>/rounds/rNN/ (NN counts up by itself; a run that fails made no round and its number is used again)
  2. builds <dir>/rounds/rNN/sheet.png: the frame, beside the anchor when one is named (and the --key image or your
     photo) at the SAME pixel scale; albedo and light; 4x crops of the frame's 2 busiest places, its calmest lit
     place, its calmest dark place, its largest one-colour region when that is over the limit ("now flat") and up
     to 2 actor boxes (a character sheet: every cell's box), then the same places of the anchor; and vs-prev.png
     (the last round beside this)
  3. reads the lit frame for every actor box (characters.md §0.6), the page's engine warnings (light budget, lights
     inside a solid, back walls at occ 255), the light's range over the play band (flat light; with a tenth of the
     band at light 2+, where the view clips, the range is not read and the line says to lower the light, never to
     raise the key), a head with a face that is one value with no eye mark (each figure line ends with the
     value span of its part groups, p90 − p10 luma: "spans head 0.40 · body 0.24 · legs 0.04"), what lives on screen
     (the page's __px.life = () => life.stats, or the stats object) and the last recording's time (record.mjs facts)
     · VALUE STRUCTURE against the reference: dark share, L p5 and edge density; outside the margin it is the top lever
       (the screen region furthest off is named only against a picture of this subject: a photo, your own image)
     · LIGHT BY PLANE (normal, light, albedo, sun views): per depth plane the px that carry a normal and the range of
       its light; a flat plane, shade painted into the albedo and a play plane without a cast shadow are named
     · LARGEST FLAT: the largest region of one colour, with its box; over 2.5 % of the frame it is a FLAT REGION
       warning and the plain lever's gap
     A character sheet has none of the scene rows: each view is a row, with its share of its cell's height.
     · MOTION COVER (game, loop, film): --still seconds more at the same camera; the share of 16x9 screen tiles and
       of every depth plane with any change, and the static regions by name. Life = live kits AND cover
     · MOTION BY AREA: the px that ever change (a tile counts when a few px in it do), and every LARGE MASS, a plane
       over 8 % of the frame (the sea, the sky, a ground field), that barely moves or not at all, with where
     · KEY MOTION: the sun (else light) view at the start, middle and end of that sample, on px whose albedo never
       changes: a key the page reports as moving (stats.key cookie and drift) that changes under 3 % of them is named
     · REPETITION: the share of the frame's shapes (one-colour regions of the ALBEDO view, compared as silhouettes
       whatever their size; cells of a tiled material are not shapes) that are one shape 4 times or more, per depth
       plane and screen region, against the reference's own share: a field stamped from one shape is named, with the
       plane and whether it stands in rows · OBJECTS: the share of the frame that is a px-for-px copy of another
       part of it (one whole object drawn once and stamped), and with a plan the shapes of one group that are twins
     · REGIONS (with a plan): every named region against the reference's same region, by what it is made of
     · LAYOUT against the reference (the key / photo, or your own anchor image; never a gallery style anchor): the
       colour distance on a grid of ~2300 square cells (64x36 at 16:9), the worst screen regions by name and how each differs; FAR BAND: the value
       spread and the darks of the planes behind the play plane against the reference at the same px; and the mid
       value plane's share
     · FIGURES OVER THE SAMPLE: per actor box and state (the scene's inspect(): state().<name>.state), the lit check
       of every sample (the page's exact masks) and each part's colour distance to what is behind it, by share of
       the state's samples. record.mjs --game prints the same over the whole clip
  4. prints the numbers with what each means, then ONE block to read: "== NEXT … ==", at most 5 lines. Before a
     complete version exists: LOOK, READ (the steps of the route still to read, with sizes), DO, TIME. After it:
     LOOK, DO (open item 1, whole, while anything is open), LEVER (the section to READ), LIST (the look list), TIME.
     The first line is "round 7 — kind: still (DECISIONS.md) — <clock> — <verdict>" when the Deliverable line opens
     with the kind; a kind read from the line's wording is printed as a guess. The verdict (NOT DONE /
     CAPTURE NOW / OVER BUDGET) is also on the block and on stderr, and NOT DONE says what is open. There is no "all
     levers spent" before the budget ends: when every lever is marked spent, the one with the largest measured gap
     is re-opened, with the region it is in.
     LEVER is the lever that moves open item 1 when that item has one (a flat plane: light); else the levers are
     ranked by what the round measured: between two open gaps the list order decides only while they are of like
     size (a gap twice another's names its lever).
     OPEN (round.json "open"): the warnings that gate (page errors, a seam: the newest record.mjs verdict under
     out/, shots/, clips/, deliver/ or dist/; a palette over 256, a light inside a solid, DECISIONS.md still the
     template, figures failing the exact-mask check, flat light and a flat plane on a scene, a measured look item
     that fails), then the look items not ticked, then the lever's own gap. A warning
     that ends in [advice] is not counted: it holds no hand-over back. Between a fault of the light (flat light, a
     flat plane, a failing two-values item) and figures that fail, the one that holds more of the frame is worked
     first, and DO names the other beside it (round.json "shares": % of the frame each holds).
     With a plan, its own line on ground seen in section is said again each round ([advice]) until the
     ground-face look item is ticked. A page warning is printed whole, remedy included.
  5. appends a stub to <dir>/LOG.md: "## round 07 · min 12/40 · vs <anchor> · <sheet>" and "- r07.1 ?" ... "- r07.3 ?"

Options:
  --anchor <a>     the anchor for structure, modelling and light handling: the path of an image (png, jpg, jpeg,
                   webp, gif) or a gallery name (daylight-fog-layers, source/warm-interior-lamplight ...). Remembered
                   in <dir>/rounds/anchor.txt. Without it: the remembered one, else the Anchor line of DECISIONS.md
                   (its first word: none, a gallery name or an image path, nothing else), else ref/anchor.png, else
                   NO anchor: the frame stands alone on the sheet, the numbers have one column and the frame spec
                   and the plan are the target. --anchor none forgets a remembered one; --anchor auto takes the
                   engine render closest in key and colour as a style anchor (its numbers are advice, no lever).
                   A PHOTO or painting (many colours, not pixel art) is the reference for subject, layout and key only:
                   it takes the key slot, and the style anchor is --style or the engine render closest to it.
  --style <a>      the style anchor when --anchor is a photo (remembered in <dir>/rounds/style.txt)
  --key <k>        a second, key/mood anchor (a --key name from gallery.md §2 such as bright-day, day-interior,
                   night-snow, sheet, or any gallery name or image): it joins the sheet, and its key rows (planes,
                   luma, sat), dark share and L p5 are printed in a column beside the frame's. A gallery key shows
                   another subject, so nothing is judged against it: no warning, no lever, nothing open (how much
                   of a picture is dark follows from what it shows). The value structure stays against the anchor.
                   A picture of your own as --key is the reference for value structure and layout. Remembered in
                   <dir>/rounds/key.txt.
  --anchors        list the gallery names, the --key names and what each teaches, then exit
  --plan <json>    the PLAN of this frame (refkit.mjs plan; world/blockout.js). Without it: the remembered one, else
                   plan.json or ref/plan.json in this folder. With a plan every round also prints one row per NAMED
                   REGION (what it is made of against the reference's same region, or against the plan itself: edge
                   direction, mark size, shade share, L, hue, with the primitive that moves the worst number), the
                   whole shapes of one plan \`group\` that came out as twins, and writes <dir>/rounds/rNN/regions.png
                   (each region whole and its middle enlarged, 4x at a frame whose shorter side is 360, beside the
                   reference's), with the plan's regions outside the view named. --plan none forgets it. A character
                   sheet reads no plan unless --plan names one.
  --view <x,y,w,h> the part of the scene the frame shows, in fractions of the scene (a scene wider than the frame;
                   default: from the camera the page reports, else the scene's left / top)
  --hud            keep the UI drawn by drawUi in the shots (judge the UI, not only the scene behind it): the
                   default when the deliverable is a UI screen (--no-hud leaves it out)
  --kind <k>       the deliverable: still, loop, film, game, character or ui (poster = still, sheet = character).
                   Without it: the FIRST WORD of the Deliverable line of DECISIONS.md, else what that line describes.
                   The kind picks the levers, the look list and what is not judged (a still: no motion; a game: no
                   seam; a character sheet: no plan, regions, scene light, value structure or stamped-object rows)
  --scene <name>   one of several screens or targets (a model sheet and a street, a menu and a map): adds
                   scene=<name> to the URL and uses shots/<name> as --dir, so each keeps its own rounds, anchor, LOG
  --params <q>     more URL parameters for the page, "mode=post&cast=2" (alias --extra; --env <json> a LightEnv
                   patch). Remembered per --dir with --t, --step and --cam: later rounds shoot the same moment;
                   --params "" clears them
  --budget <min>   the budget in minutes (stored in .t0 so later rounds need not repeat it)
                   --start without it: 45, or 90 when --kind (or DECISIONS.md) names a loop, a film or a game
  --start          start the clock now (writes .t0 = "<epoch seconds> <budget>"); refuses to restart a running clock.
                   A clock that ran past its budget is not running: --start starts a new one (a rework of a finished
                   scene: NEXT then names levers from the first round, with no build phase)
  --restart        start it again (only when the user gave a new budget or a new brief)
  --clock          print the clock and the NEXT block, shoot nothing (exits 2 when no clock is found)
  --dir <d>        shots folder (default shots): rounds go to <d>/rounds/, the log is <d>/LOG.md
  --frame <png>    use an existing capture instead of shooting (with optional --albedo <png> --light <png>
                   --depth <png> --normal <png> --shadow <png>: the debug VIEWS, for the flat-light and light-by-plane
                   rows; --still-frames <dir>: PNG frames of the same still camera, for the motion cover)
  --still <sec>    the still-camera sample for the motion cover (default 2 for a game, loop or film; 0 = skip): the
                   page is stepped on (or its time moved) in 0.5 s steps at this view, AFTER the round's shots
  --t <sec> --step <n> --cam <x,y> --input <file> --seed <n>   as shot.mjs (a moment of a film or game). A game is
                   stepped 60 ticks by default (tick 0 shows no hero and no kit); --step 0 shoots tick 0
  --box <name>     crop only the actor box <name> (scene boxes(), shot.mjs --box); without it the 2 tallest boxes
  --calm / --dark  note for the printed numbers: compare with look.mjs --calm / --dark bands (checks.md §2)
  --force          run a round although the last one came under 2 min ago without a note of three words or more,
                   or although this is the fourth round in a row under a minute after the one before (exit 2 else)
  --no-log         do not touch <dir>/LOG.md
  --hook <name> --gpu <mode> --timeout <ms>        as shot.mjs

The LOG (--note, --done, --tick, --complete, --handover):
  --note "a" "b" "c"            fill the "?" lines of the LATEST round (the one just run); it prints which round.
                                Fewer than 3: the empty slots are dropped. Tag a note with the lever it worked on,
                                e.g. "[plain] far haze now holds two silhouettes": NEXT counts the rounds per lever.
                                Write a note as "what falls short -> the change made". With nothing measured open,
                                DO asks about a thing the notes name in 3 rounds and still leave (2 when a note says
                                "still" or sets it aside): a question, never a ruling. It ends when a note says
                                "<thing>: done" or a round's notes no longer name the thing.
  --note --round 7 "…"          the same for round 7
  --note --append "…"           add a line to the round (after its notes are written)
  --note --item 2 "…"           correct line 2 of the round
  --done <lever> "why"          a lever is spent (ids: figures views timing cloth carried focal plain light framing
                                motion sound states level second). SPENT needs EVIDENCE from the rounds: the lever's
                                measured gap is closed, or it moved since it was first measured (flat %, dark share,
                                edge density, light range, plane normals, motion cover, figures). The evidence is
                                written under the SPENT line. An open gap that has not moved is refused, with the numbers.
                                A lever no number measures (sound, timing, …) is taken on the reason alone.
  --done <lever> --na "why"     the lever does not apply to this brief (a GIF has no sound): recorded as n/a, no check.
                                When every lever is spent before the budget ends, NEXT re-opens the one with the largest
                                measured gap and names the region.
  --tick <id> "what shows it"   a look item is shown (ids: round.mjs --look). --tick <id> --na "why": it does not apply.
                                A measured item that fails is refused ("lone-px is measured at 2.6 % (limit 1 %)") and a
                                round that measures it failing un-ticks it. Writes "TICK <id>" to the LOG.
                                What record.mjs left UNVERIFIED (no boxes() row names a mover) is no pass: the tick is
                                taken on your word and says so, and a figure of plan.json with no row of its name is
                                refused and stays open until a recording has the row.
  --handover                    reads the clock and the latest round, shoots nothing. No round, or a .js file beside the
                                page or plan.json newer than it: REFUSED (run one round on what you hand over). Before
                                the capture mark: REFUSED, with the minutes unspent and what is open. From the mark:
                                "HAND OVER: OK" and the line that opens the notes and your last message. It writes the
                                line to shots/HANDOVER.txt and "HANDOVER" to the LOG.
  --handover --early "why"      hand over before the mark all the same (the user's words when they asked for speed):
                                the line says NOT DONE, what is open and the reason.

The clock: .t0 in this folder, up to two folders above or one below; deeper inside a project (its shots, a skill
folder under it) the project's own clock further up, with a warning. Run round.mjs from the project folder (the one
with index.html). The clock --start last wrote down on this machine (a pointer in the temp folder;
PX_CLOCK_POINTER=<file> moves it, =off disables it) is only NAMED when a folder has no clock of its own: its minutes
are never read as this job's.
Exit codes: 0 ok · 1 failure · 2 bad arguments, no clock for --clock, a round, a tick or a hand-over refused ·
3 the page threw.
`;

// ---------------------------------------------------------------- clock

/**
 * Distinct colour literals (0xRRGGBB) in a project's own sources (not engine/, not node_modules): past 256 a single
 * palette cannot hold them and the page fails when it loads. An ESTIMATE made before any page is opened: it counts
 * what is written, not what is registered (tones mixed at run time are missed, literals that never reach a palette
 * are counted). The count that decides is the page's own (round.mjs reads its registered palettes when it loads).
 * @param {string} dir @returns {{ n: number, files: number }}
 */
export function colourLiterals(dir) {
  /** @type {Set<string>} */ const seen = new Set();
  let files = 0;
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let list = [];
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'engine' || e.name === 'shots' || e.name === 'out') continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 3) walk(f, depth + 1); continue; }
      if (!/\.(js|mjs)$/.test(e.name) || files >= 200) continue;
      files++;
      let t = ''; try { t = fs.readFileSync(f, 'utf8'); } catch { continue; }
      for (const m of t.matchAll(/\b0x([0-9a-fA-F]{6})\b/g)) seen.add(m[1].toLowerCase());
    }
  };
  walk(path.resolve(dir), 0);
  return { n: seen.size, files };
}
/** The most colours one palette holds (gfx/palette.js). */
export const PALETTE_MAX = 256;
/** A palette this full gets a note (as paletteBudget's `near`). */
export const PALETTE_NEAR = 224;

/** Where --start writes down the clock it started (PX_CLOCK_POINTER overrides; "off" disables). */
export function clockPointerPath() {
  const e = process.env.PX_CLOCK_POINTER;
  if (e === 'off') return null;
  return e || path.join(os.tmpdir(), 'pixelcore-clock.json');
}

/**
 * Find the clock from wherever the command runs: .t0 here or up to two folders above ('here', 'parent'), in a folder
 * one level below ('child', the newest), else the running clock --start wrote down last ('pointer': a command run
 * from the wrong folder). A pointer whose clock ran past 1.5x its budget (or 3 h without one) is stale and ignored.
 * Before the pointer every folder above is asked, up to the home folder: a .t0 there is the clock ('above': the
 * command runs deep inside its own project, in shots/rounds/rNN or a skill folder under it), and a project there
 * that has no clock means there is none. The pointer names a clock that may be another job's: the caller says so and
 * does not read minutes from it.
 * @param {string} dir @param {number} [nowSec]
 * @returns {{ file: string, how: 'here' | 'parent' | 'above' | 'child' | 'pointer' } | null}
 */
export function findClockWide(dir, nowSec = Date.now() / 1000) {
  const near = findClock(dir);
  if (near) return { file: near, how: path.dirname(near) === path.resolve(dir) ? 'here' : 'parent' };
  let best = null, bestT = -1;
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name === 'node_modules') continue;
      const f = path.join(dir, e.name, '.t0');
      if (fs.existsSync(f)) { const t = fs.statSync(f).mtimeMs; if (t > bestT) { best = f; bestT = t; } }
    }
  } catch { /* unreadable folder: no child clock */ }
  if (best) return { file: best, how: 'child' };
  // a folder that is a project of its own, or lies inside one (up to two folders deep, as .t0 is looked for), never
  // borrows another project's clock: the pointer is for a command run from a stray folder (a temp folder, a tools
  // folder), not for the project next door
  {
    const home = os.homedir();
    let d = path.resolve(dir);
    for (let i = 0; ; i++) {
      if (i >= 3 && fs.existsSync(path.join(d, '.t0'))) return { file: path.join(d, '.t0'), how: 'above' };
      // inside a project: its clock (in its folder or up to two above it) or none
      if (isProjectDir(d)) { const own = findClock(d); return own ? { file: own, how: 'above' } : null; }
      const up = path.dirname(d);
      if (up === d || up === home) break;
      d = up;
    }
  }
  const ptr = clockPointerPath();
  if (!ptr || !fs.existsSync(ptr)) return null;
  try {
    const p = JSON.parse(fs.readFileSync(ptr, 'utf8'));
    if (!p.file || !fs.existsSync(p.file)) return null;
    const c = parseClock(fs.readFileSync(p.file, 'utf8'));
    const live = (nowSec - c.start) / 60 < (c.budget ? c.budget * 1.5 : 180);
    return live ? { file: p.file, how: 'pointer' } : null;
  } catch { return null; }
}

/**
 * Is this folder a project of its own (a page, its decisions or its engine copy)? Such a folder has its own clock or
 * none: it never reads the clock another project wrote down.
 * @param {string} dir
 */
export function isProjectDir(dir) {
  return ['index.html', 'DECISIONS.md', 'engine'].some((f) => fs.existsSync(path.join(dir, f)));
}

/** Write down the clock --start started, so a command run from another folder can name it. @param {string} file */
export function writeClockPointer(file) {
  const ptr = clockPointerPath();
  if (!ptr) return;
  try { fs.writeFileSync(ptr, JSON.stringify({ file: path.resolve(file) }) + '\n'); } catch { /* best effort */ }
}

/**
 * The frame with every px of the EMPTY SKY band (where no layer and no kit drew: lib look.mjs bandMap) set to that
 * band's mean colour, for measures that look for THINGS: nothing stands there, whatever light crosses it. The image
 * itself when there is no band map or no such px.
 * @param {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} img @param {ArrayLike<number> | null | undefined} bmap
 * @param {{ name: string, sky?: boolean }[] | null | undefined} bands
 */
export function withoutSky(img, bmap, bands) {
  const k = bands ? bands.findIndex((b) => b.sky) : -1, N = img.width * img.height;
  if (!bmap || k < 0 || bmap.length !== N) return img;
  let n = 0, r = 0, g = 0, b = 0;
  for (let i = 0, p = 0; i < N; i++, p += 4) if (bmap[i] === k) { n++; r += img.data[p]; g += img.data[p + 1]; b += img.data[p + 2]; }
  if (!n) return img;
  const out = { ...img, data: new Uint8Array(img.data) }, R = Math.round(r / n), G = Math.round(g / n), B = Math.round(b / n);
  for (let i = 0, p = 0; i < N; i++, p += 4) if (bmap[i] === k) { out.data[p] = R; out.data[p + 1] = G; out.data[p + 2] = B; }
  return out;
}

/**
 * Where the hero's box starts from the x a game reports of it: { off } = px from that x to the box's left edge (0 when
 * x is the left edge, minus half the width when x is its middle), so a trace of x says exactly when the frame cuts the
 * figure. {} when either is unknown or they are farther apart than the box is wide (x is then not the hero's place).
 * @param {any} hero the hero's box before any input ({ x, w } world px) @param {any} x the scene's inspect().x then
 * @returns {{ off?: number }}
 */
export function traceOff(hero, x) {
  if (!hero || !Number.isFinite(hero.x) || !Number.isFinite(hero.w) || typeof x !== 'number' || !Number.isFinite(x)) return {};
  const off = hero.x - x;
  return Math.abs(off) <= hero.w ? { off } : {};
}

/**
 * The page's lights (the rows of its lights() hook: world px, or px of the layer a row names) with their place in the
 * shot: vx, vy = view px at the shot's camera, as the page's boxes carry them. A row that has vx, vy keeps them; with
 * no camera the rows pass as they are. A light on a layer behind the play plane scrolls at that layer's parallax.
 * @param {any} lights @param {{ x: number, y: number } | null} cam the camera at the shot (its left, top in world px)
 * @param {any} [layers] the page's layer table ([{ name, parallax }])
 * @returns {any[] | undefined} undefined when the page reported no lights
 */
export function lightsInView(lights, cam, layers) {
  if (!Array.isArray(lights)) return undefined;
  /** @type {Map<string, number[]>} */ const par = new Map();
  for (const l of Array.isArray(layers) ? layers : []) if (l && l.name != null) par.set(String(l.name), Array.isArray(l.parallax) ? l.parallax : [l.parallax, l.parallax]);
  return lights.map((l) => {
    if (!l || typeof l !== 'object' || !cam || Number.isFinite(l.vx) || !Number.isFinite(l.x) || !Number.isFinite(l.y)) return l;
    const p = (typeof l.layer === 'string' && par.get(l.layer)) || [1, 1], px = Number.isFinite(p[0]) ? p[0] : 1, py = Number.isFinite(p[1]) ? p[1] : 1;
    return { ...l, vx: l.x - Math.floor(cam.x * px), vy: l.y - Math.floor(cam.y * py) };
  });
}

/**
 * What to change for one problem of the figure check over a sample (lib/measure.mjs figureClip), by what failed: a
 * covered part, a part on the tone of what it passes, a washed face, a melted outline, a flattened form and a cloth
 * each have another cure.
 * @param {string} problem one string of figureClip().problems
 * @returns {string} the advice, with no full stop
 */
export function figureAdvice(problem) {
  const p = String(problem);
  if (/^cloth /.test(p)) return 'give the cloth an edge tone or a ramp two steps off what it passes, the whole way along';
  if (/face does not read/.test(p)) return 'keep hair, skin and eye two ramp steps apart, and the lights that reach the head in that state under the level that washes it to one tone';
  if (/under half of its px showing/.test(p)) return 'in that state the part is covered, or its px are the colour of what is beside it: move what stands in front of it or pose the part clear of the body, then step its ramp off that neighbour';
  if (/silhouette melts/.test(p)) return 'the outline is lost, not one part: a rim tone or an edge step on the figure, or a quieter, darker or lighter field behind where that state plays';
  if (/same value as its surroundings/.test(p)) return 'move the whole figure a value step from the ground it crosses there (a lighter or darker ramp, or less light on the wall behind), then give it a hue the place does not have';
  if (/flattened by the light/.test(p)) return 'the light there leaves one tone: lower the local light that reaches it or widen the figure\'s ramp, so its form tones survive';
  return 'step the lost part\'s ramp off what it passes there (a lighter tone on the part, or a hue its surroundings do not have: contrastRamp(color, against))';
}

/**
 * The lines of lib/plan.mjs planNotes() that a round says again: the ground seen in section (a slab's cut face over
 * its share of the first view), without the "PLAN: " head. The other plan notes are measured on the frame by the
 * look items (plane-shares) or belong to the plan step alone.
 * @param {string[]} notes planNotes(plan) @returns {string[]}
 */
export function groundNotes(notes) {
  return (Array.isArray(notes) ? notes : []).map(String).filter((l) => /^PLAN: ground seen in section\b/.test(l)).map((l) => l.replace(/^PLAN: /, ''));
}

/** The longest page warning a round prints whole (characters): an engine notice ends with its remedy. */
export const PAGE_WARN_MAX = 720;

/**
 * One console warning of the page as a round prints it ("page warns: …"): whole, remedy included, up to
 * PAGE_WARN_MAX characters; a longer one ends at its last whole sentence inside that length (else at the length).
 * @param {string} text
 */
export function pageWarnText(text) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  if (t.length <= PAGE_WARN_MAX) return t;
  const head = t.slice(0, PAGE_WARN_MAX), end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('; '));
  return `${end > PAGE_WARN_MAX / 2 ? head.slice(0, end + 1) : head.slice(0, PAGE_WARN_MAX - 1)}…`;
}

/**
 * The clock verdict in a few words, printed on the round line, in the NEXT block and on stderr so no filter hides it.
 * @param {number} elapsed @param {number} budget @param {number} [captureAt] captureStart(); default the 80 % mark
 * @param {{ n: number, first?: string, lever?: string } | null} [open] what is open this round (the `open` list of round.json: its
 *   length, its first text, the lever NEXT names): NOT DONE then says what is open, or that nothing measured is and
 *   which lever the minutes go to. The share shown never reaches a mark the clock has not (shownAt).
 */
export function verdict(elapsed, budget, captureAt, open = null) {
  const m = milestones(budget), stop = captureAt ?? m.stop, e = Math.round(elapsed), pct = shownAt(elapsed, budget, stop).pct;
  if (elapsed >= budget) return `OVER BUDGET (${e}/${budget} min): hand over now`;
  if (elapsed >= stop) return `CAPTURE NOW at ${pct} %: ${stop === m.stop ? `80 % reached at min ${m.stop}` : `the final capture starts at min ${stop} (it is long)`}, finish by min ${budget}`;
  const left = Math.max(1, stop - e);
  if (!open) return `NOT DONE at ${pct} %: ${left} min of look rounds left, stop adding at min ${stop}`;
  const what = open.n > 0 ? `${open.n} open, first: ${String(open.first || '').slice(0, 90)}` : `nothing measured is open${open.lever ? `, next lever: ${open.lever}` : ''}`;
  return `NOT DONE at ${pct} %: ${what}; ${left} min of look rounds left, capture from min ${stop}`;
}

const ALL = ['still', 'loop', 'film', 'game', 'ui', 'character'];
/** Every deliverable that is a scene or sits on one: not a character sheet (its figures are flat in the light view by design). */
const SCENE_UI = ['still', 'loop', 'film', 'game', 'ui'];
/** The scene kinds: the plan, the planes and the light of a scene are judged. */
const SCENE = ['still', 'loop', 'film', 'game'];
/** references/life.md (the living-scene reference): the lever and the rows point at it when the skill folder holds it. */
const LIFE_DOC = fs.existsSync(path.join(SKILL_DIR, 'references', 'life.md'));
/**
 * Where to spend the time once a complete version exists (process.md, the levers). `ref` is the reference to READ
 * first, named by the PRIMITIVE the lever moves (a form, a material, a light operator, a motion operator), never by a
 * subject; `kinds` limits a lever to some deliverables.
 * @type {{ id: string, kinds: string[], title: string, how: string, ref: string }[]}
 */
export const LEVERS = [
  { id: 'figures', kinds: ALL, title: 'figures and faces', ref: 'characters.md §0, §0.6', how: 'the right body plan, chosen by the body\'s own properties (never one body with another head on it), every part standing off what is behind it at 1× on the LIT frame, 4–5 tones per part, a pose that says what it does' },
  { id: 'views', kinds: ['character'], title: 'a real silhouette per view', ref: 'characters.md (views and model sheets)', how: 'front: both eyes, both legs, symmetric; back: no face, back-mounted parts in front; three-quarter: near limbs on the near side; each view fills 60–80 % of its cell height; never a side view squeezed narrow (pose.yaw, turnaroundView, sheetEnv)' },
  { id: 'timing', kinds: ['character', 'loop', 'film', 'game'], title: 'action timing and follow-through', ref: 'motion.md (timing, follow-through)', how: 'anticipation, a held key, overshoot and settle on every action; contacts on the beat; nothing at constant speed' },
  { id: 'cloth', kinds: ['character'], title: 'soft and hanging parts', ref: 'motion.md (warp, fields, follow)', how: 'every soft part that hangs from the figure is a shape pinned at one edge and moved by a field (createWarp, a wave), one ramp step per fold, lagging the body' },
  { id: 'carried', kinds: ['character'], title: 'light the figure carries', ref: 'light.md (a light that follows; spill)', how: 'a small light that follows the carrier, weak enough that the carrier keeps its own colours; no disc on the plane behind' },
  { id: 'focal', kinds: ['still', 'loop', 'film', 'game', 'ui'], title: 'detail density at the focal area', ref: 'surfaces.md (materials, patterns, level of detail)', how: '2–3 scales of marks, the strongest value contrast and the crispest edges where the eye lands; compare the busy crops with the reference\'s, and each named region with its own (refkit.mjs regions)' },
  { id: 'plain', kinds: ['still', 'loop', 'film', 'game', 'ui'], title: 'the biggest plain area', ref: 'surfaces.md (form, material) · primitives.md (planes)', how: 'the largest flat region (its box is in the reason when one is over the limit; else the calm crop) gets 2–4 large value steps: a form with more than one facing (round, relief, a plane with ridges or relief: one pitched plane takes one light value) for the key to model, a far shape a step off the haze, a soft pattern in the surface\'s own u, v, or light that crosses it; dark areas keep 2–3 tones' },
  { id: 'light', kinds: SCENE_UI, title: 'the light view alone', ref: 'light.md §7, §12', how: 'pools that land on things, form inside the shade, no discs or rings (--view lightstops for pools); beams and glows from the engine, not overlays' },
  { id: 'framing', kinds: ['still', 'loop', 'film', 'game'], title: 'framing ink with structure', ref: 'surfaces.md (shape edges, unlit materials)', how: 'near shapes in front of the play plane as lit form at z 0.18–0.28, or as ink in two or three unlit tones painted as tones (the ink painters, shade, facingPattern: an unlit material ignores its form), each near shape by itself, with an edge treatment and no outline round it; 10–20 % of the frame, out of the action; in a dark scene a lit edge from the key or a near emitter; no flat dark band' },
  { id: 'motion', kinds: ['loop', 'film', 'game', 'ui'], title: 'life: motion and reaction', ref: LIFE_DOC ? 'life.md §1' : 'motion.md (operators, fields)', how: 'one wind field through everything that hangs or grows, shapes that part and ring when an actor passes, a light that answers an event, a mover on every plane in that plane\'s own px, air in the light; a warp, a cycle or a follow on every soft or hinged part, follow-through after every key pose' },
  { id: 'sound', kinds: ['loop', 'film', 'game', 'ui'], title: 'sound', ref: 'sound.md', how: 'an ambience bed plus the events the eye sees; seamless over a loop' },
  { id: 'states', kinds: ['ui'], title: 'every UI state', ref: 'formats.md (UI screens)', how: 'hover, pressed, focus and disabled for every element, the transitions, icons that fill 60–75 % of their slot at 1×, panels the light reaches (round.mjs --hud)' },
  { id: 'level', kinds: ['game'], title: 'level length and beats', ref: 'formats.md (games)', how: 'measure the autopilot\'s clear time against the brief; add a second hazard, a gap, a ride or a set piece' },
  { id: 'second', kinds: ['still'], title: 'a second shot', ref: 'formats.md (stills)', how: 'another moment, crop or close-up of the same scene, judged in its own round (--t, --cam, --frame)' },
];

/**
 * The rank order per deliverable where it differs from the LEVERS list: a game is carried by its light and by a world
 * that moves and reacts before its detail; a loop or a film ranks light and life above the plain areas.
 * @type {Record<string, string[]>}
 */
export const LEVER_ORDER = {
  game: ['figures', 'light', 'motion', 'timing', 'focal', 'plain', 'framing', 'sound', 'level'],
  loop: ['figures', 'timing', 'focal', 'light', 'motion', 'plain', 'framing', 'sound'],
  film: ['figures', 'timing', 'focal', 'light', 'motion', 'plain', 'framing', 'sound'],
  character: ['views', 'figures', 'timing', 'cloth', 'carried'],
};
/** Live kits on screen under which the life lever moves up (life.stats.active; starting value). */
export const LIFE_MIN = 6;

/**
 * The levers that apply to a deliverable, in its rank order (sound only when the deliverable has sound).
 * @param {string} kind @param {boolean} [noSound]
 */
export function leversFor(kind, noSound = false) {
  const list = LEVERS.filter((L) => L.kinds.includes(kind) && !(L.id === 'sound' && noSound));
  const order = LEVER_ORDER[kind];
  if (!order) return list;
  const at = (/** @type {string} */ id) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  return list.map((L, i) => ({ L, i })).sort((a, b) => at(a.L.id) - at(b.L.id) || a.i - b.i).map((x) => x.L);
}

/**
 * Why the life lever moves up, or '' (pickLever; game, loop, film). `life` is the page's __px.life (life.stats, or a function that returns it):
 * null = the page has none, undefined = not measured (a round on --frame).
 * @param {string} kind @param {{ kits: number, active: number, reactive: number, reacted: number } | null | undefined} life
 * @param {boolean} [piloted] the page was advanced before the shot (--step, --t, --input): reactions can be counted
 */
export function lifeIssue(kind, life, piloted = false) {
  if (!['game', 'loop', 'film'].includes(kind) || life === undefined) return '';
  if (life === null) return kind === 'film' ? '' : 'no life manager: the page has no __px.life (createLife, then window.__px.life = () => life.stats)';
  const ticked = life.active > 0 || piloted, act = ticked ? life.active : life.kits;
  if (act < LIFE_MIN) return `${act} live kit(s) ${ticked ? 'on screen' : 'in the scene'}, under ${LIFE_MIN}`;
  if (kind === 'game' && ticked && life.reactive === 0) return `none of the ${act} live kits on screen reacts to an actor`;
  if (kind === 'game' && piloted && life.reacted === 0) return 'nothing reacted during the run (no actor passed a reactive kit, or life.actor() is not called)';
  return '';
}

/**
 * The share of the play band (%) at light 2 or more from which its range is not read: the light view tops out at 2,
 * so with a tenth of the band there its p90 sits at the top, the range (log2 p90 / p10) is the least it can be and
 * the floor's share of the key the most. The floor itself (p10) is read.
 */
export const LIGHT_CLIP = 10;

/** Is the light's range over the play band a bound, not a reading (LIGHT_CLIP)? @param {{ clipped?: number } | null | undefined} lt lightStats */
export const lightClips = (lt) => !!lt && Number(lt.clipped) >= LIGHT_CLIP;

/**
 * The floor of the play band's light (p10, in light units: 1 = the albedo as painted) from which the band is LIT ALL
 * OVER: a floor that high is the key or a pool reaching every part of it, not a fill, so nothing on the band is in
 * shade. A flat reading there is not cured by a stronger key (which takes the lit side to the clip) and is not laid
 * at the ambient's door.
 */
export const LIGHT_LIT = 1;

/** Is the play band lit all over (LIGHT_LIT)? @param {{ p10?: number } | null | undefined} lt lightStats */
export const litAllOver = (lt) => !!lt && Number(lt.p10) >= LIGHT_LIT;

/**
 * "flat light: 0.7 stops, floor 62 % of the key", or '' (FLAT_LIGHT, look.mjs lightStats). When the band clips
 * (lightClips) the same finding has another cause and is said as what was seen: the view shows under FLAT_LIGHT.range
 * stops because the band sits at its top, and the true range is not read:
 * "flat light at the top of the view: 78 % of the play band at light 2+, floor 1.30" (the floor is p10, in light units).
 * @param {{ range: number, share: number, p10?: number, clipped?: number } | null | undefined} lt
 */
export function flatLight(lt) {
  if (!lt || !Number.isFinite(lt.range) || !(lt.range < FLAT_LIGHT.range || lt.share > FLAT_LIGHT.share)) return '';
  if (lightClips(lt)) return `flat light at the top of the view: ${Math.round(Number(lt.clipped))} % of the play band at light 2+${Number.isFinite(lt.p10) ? `, floor ${Number(lt.p10).toFixed(2)}` : ''}`;
  return `flat light: ${lt.range.toFixed(1)} stops, floor ${Math.round(100 * lt.share)} % of the key`;
}

/**
 * The whole flat-light warning of a round. Read: the ambient does the key's job, so less ambient, more key or a
 * pool. At the clip (lightClips) the range was not read and the key is not weak: the cure is less light on the band
 * or a body step under the clamp, and the headroom look item measures it. With the band lit all over (litAllOver)
 * the key is not weak either and no ambient is blamed: the cure is shade on part of the band.
 * @param {{ range: number, share: number, p10: number, p90: number, clipped?: number }} lt lightStats of the play band @returns {string} '' when the light is not flat
 */
export function flatLightText(lt) {
  const flat = flatLight(lt);
  if (!flat) return '';
  if (lightClips(lt)) return `${flat} (p10; 1 = the albedo as painted): the light view clips at 2, so it shows ${lt.range.toFixed(1)} stops there and the true range is NOT read (it is at least that). The key is not weak: do not raise it. Lower what lights the band (sun.intensity × sun.face, a pool's intensity, then the ambient) until its lit side sits under the top of the view, and paint pale bodies mid-ramp so the lit side keeps its tone steps: the headroom look item measures that (ref.mjs ${LOOK.headroom.ref}). Then the range is read.`;
  if (litAllOver(lt)) return `${flat} (play-band light p10 ${f2(lt.p10)}, p90 ${f2(lt.p90)}; 1 = the albedo as painted): the floor itself is lit, so nothing on the band is in shade. The key is not weak: do not raise it (at 2 the light view clips). Put part of the band in shade: a key from one side or lower (keyLight azimuth, elevation), a caster, forms turned from it; and lower what lights the floor (sun.intensity × sun.face, the fill, an ambient set that high). A lit side that sits at the clamp is the headroom look item (ref.mjs ${LOOK.headroom.ref}).`;
  return `${flat} (play-band light p10 ${f2(lt.p10)}, p90 ${f2(lt.p90)}): the ambient does the key's job. Lower the ambient, raise the key or add a pool, until the light view alone shows the picture (light.md).`;
}

/**
 * The two printed rows of the light's range over the play band: "light range" and "ambient share". At the clip
 * (lightClips) both are bounds and say so ("CAUTION: … the range is at least this"), and "a stronger key" is never
 * printed beside them; a bound under the flat limit is NOT READ (the flat-light warning says why). With the band lit
 * all over (litAllOver) the rows ask for shade, not for a stronger key or less ambient.
 * @param {{ range: number, share: number, clipped?: number, p10?: number }} lt lightStats @param {boolean} [byDepth] the play band was told from the depth view
 * @returns {string[]}
 */
export function lightRangeRows(lt, byDepth = true) {
  const head = `  ${'light range'.padEnd(15)} ${f2(lt.range).padStart(5)} stops   log2(p90 / p10) of the light on the play band${byDepth ? '' : ' (no depth view: every px)'}`;
  const share = `  ${'ambient share'.padEnd(15)} ${String(Math.round(100 * lt.share)).padStart(5)} %       the light's floor (p10) as a share of its key (p90)`;
  if (!lightClips(lt) && litAllOver(lt)) return [`${head} → under ${FLAT_LIGHT.range} reads flat: shade on part of the band, not a stronger key (light.md §10)`, `${share} → the floor is lit itself (p10 ${f2(Number(lt.p10))}; 1 = the albedo as painted): over ${Math.round(100 * FLAT_LIGHT.share)} % nothing on the band is in shade`];
  if (!lightClips(lt)) return [`${head} → under ${FLAT_LIGHT.range} reads flat: less ambient, a stronger key (light.md §10)`, `${share} → over ${Math.round(100 * FLAT_LIGHT.share)} % the ambient is the key`];
  const at = `CAUTION: ${Math.round(Number(lt.clipped))} % of it sits at light 2+, where the view clips: the range is at least this`, tone = 'a lit side that sits at the clamp has lost its tone steps (the headroom look item) (light.md §10, §14)';
  return [
    flatLight(lt) ? `${head} → NOT READ. ${at}, so no "under ${FLAT_LIGHT.range} reads flat" is said of it; the key is not weak, and ${tone}`
      : `${head} → ${at} (over ${FLAT_LIGHT.range}: it does not read flat), and ${tone}`,
    `${share} → at most this: the key (p90) sits at the top of the view`,
  ];
}

/**
 * Why the life lever moves up on the still-camera motion cover, or '' (game, loop, film): under COVER.tiles % of the
 * screen tiles change, or a depth plane is static (lib/coverage.mjs coverageWhy). Life = kits + cover: lifeIssue
 * counts what is simulated, this says WHERE nothing moves. `cov` null / undefined = not measured.
 * @param {string} kind @param {Parameters<typeof coverageWhy>[0]} cov
 */
export function coverageIssue(kind, cov) {
  if (!['game', 'loop', 'film'].includes(kind) || !cov) return '';
  return coverageWhy(cov);
}

/** The value-structure items that are open, by lever: dark share and L p5 are the light's (haze, ambient, darks), edge density the focal detail's. */
const VALUE_LEVER = { dark: 'light', p5: 'light', edge: 'focal' };

/**
 * A value-structure gate (look.mjs valueGate) as a round says it, by the picture each number comes from.
 * `place: false`: the reference shows another subject (a gallery anchor), so where its darks and its detail sit is
 * its own layout: the "(most in the …)" and "(thinnest in the …)" clauses and the items' `region` go. `edgeFrom`:
 * the edge density was taken from another picture than the rest (a photo's edges are soft, so its style anchor gives
 * the detail): the item names that picture and carries no place.
 * @param {ReturnType<typeof valueGate>} value @param {{ place?: boolean, edgeFrom?: string }} [o]
 * @returns {{ off: boolean, washed: boolean, text: string, items: { id: 'dark' | 'p5' | 'edge', now: number, ref: number, gap: number, region?: string, text: string }[] }}
 */
export function valueAgainst(value, o = {}) {
  const bare = (/** @type {string} */ t) => t.replace(/ \((?:most|thinnest) in the [^()]*\)/, '');
  const items = value.items.map((it) => {
    const other = it.id === 'edge' && !!o.edgeFrom;
    if (o.place !== false && !other) return { ...it };
    const { region: _place, ...rest } = it;
    return { ...rest, text: `${bare(it.text)}${other ? ` (against ${o.edgeFrom})` : ''}` };
  });
  return { off: value.off, washed: value.washed, items, text: items.filter((it) => it.gap > 0).map((it) => it.text).join('; ') };
}

/**
 * The measured gap of every lever this round, in margins: > 0 = open (how far past its limit), <= 0 = closed. The
 * evidence a SPENT needs (spentEvidence) and what is re-opened when every lever is marked spent (chooseLever).
 * Only levers something measures get an entry (sound, timing, cloth … have none).
 * @param {{ kind?: string, stats?: Record<string, any>, anchorStats?: Record<string, any>, light?: { range: number, share: number, clipped?: number } | null,
 *   lightIssue?: string | null, value?: ReturnType<typeof valueAgainst> | null, planeHints?: ReturnType<typeof planeHints> | null,
 *   cover?: Parameters<typeof coverageWhy>[0], life?: any, piloted?: boolean, figures?: { name: string, ok: boolean }[],
 *   calmRegion?: string, darkRegion?: string, pilot?: string, rows?: Record<string, any> | null,
 *   look?: { id: string, state: string, text: string, measure?: string }[] | null }} o   look: lookList() of the round; pilot: the route lint's line
 *   (state().pilot.issues): a standing jump, a jump over nothing: the level lever's gap in a game; rows: the measured
 *   rows of lib/measure.mjs (repetition: repetitionGate, layout: layoutDistance, farBand, mid: midShare (not when it is marked `advice`), keyMotion:
 *   keyMotionGate, mass: massMotion, figureClip), each put on the lever that moves it
 * @returns {Record<string, { gap: number, text: string, region?: string }>}
 */
export function leverGaps(o) {
  /** @type {Record<string, { gap: number, text: string, region?: string }>} */ const g = {};
  const put = (/** @type {string} */ id, /** @type {number} */ gap, /** @type {string} */ text, /** @type {string} */ region = '') => {
    if (!Number.isFinite(gap)) return;
    if (!g[id] || gap > g[id].gap) g[id] = { gap: +gap.toFixed(3), text, ...(region ? { region } : {}) };
  };
  const kind = o.kind || 'still';
  // a sheet of views is plain paper under an even light by design: only its figures and its look items are measured
  if (kind === 'character') o = { kind, figures: o.figures, look: o.look, rows: o.rows ? { figureClip: o.rows.figureClip } : null };
  const st = o.stats || {}, an = o.anchorStats || {};
  if (Number.isFinite(st.flat)) put('plain', (st.flat - ((an.flat ?? 22) + 8)) / 8, `flat ${Math.round(st.flat)} % vs ${Math.round(an.flat ?? 22)} %`, o.calmRegion);
  // absolute limits, never stricter than the anchor itself (+20 %): a frame as good as its anchor has no gap
  const lfMax = Math.max(2.5, (an.largestFlat ?? 0) * 1.2), d8Max = Math.max(20, (an.dead8 ?? 0) * 1.2);
  // (the largest one-colour region has its own place, which is not the calm crop's: flatWhere)
  if (Number.isFinite(st.largestFlat)) put('plain', (st.largestFlat - lfMax) / lfMax, `one flat region of ${st.largestFlat.toFixed(1)} % of the frame${Number.isFinite(an.largestFlat) ? ` (anchor ${(+an.largestFlat).toFixed(1)} %)` : ''}`, flatWhere(st) || o.calmRegion);
  if (Number.isFinite(st.dead8)) put('framing', (st.dead8 - d8Max) / d8Max, `dead dark 8×8 blocks ${Math.round(st.dead8)} %${Number.isFinite(an.dead8) ? ` (anchor ${Math.round(an.dead8)} %)` : ''}`, o.darkRegion);
  if (Number.isFinite(st.contrast) && an.contrast > 0) put('focal', (0.8 * an.contrast - st.contrast) / (0.2 * an.contrast), `local contrast ${(+st.contrast).toFixed(2)} vs ${(+an.contrast).toFixed(2)}`);
  if (o.value) {
    // dark share and L p5 are one gap of the light lever (the larger), told together; edge density is the focal lever's
    const lv = o.value.items.filter((it) => VALUE_LEVER[it.id] === 'light'), open = lv.filter((it) => it.gap > 0);
    if (lv.length) put('light', Math.max(...lv.map((it) => it.gap)), (open.length ? open : lv.slice(0, 1)).map((it) => it.text).join('; '), lv[0].region);
    for (const it of o.value.items) if (VALUE_LEVER[it.id] !== 'light') put(VALUE_LEVER[it.id], it.gap, it.text, it.region);
  }
  if (o.light && Number.isFinite(o.light.range)) put('light', (FLAT_LIGHT.range - o.light.range) / FLAT_LIGHT.range, lightClips(o.light) ? `light range not read (${Math.round(Number(o.light.clipped))} % of the play band at light 2+): the view shows ${o.light.range.toFixed(1)} stops` : `light range ${o.light.range.toFixed(1)} stops on the play band`, 'the play band');
  if (o.lightIssue) put('light', 1, o.lightIssue);
  for (const h of o.planeHints || []) put('light', h.gap, h.text, `the ${h.plane} plane`);
  const figs = (o.figures || []).filter((f) => !(/** @type {any} */ (f).off));              // a figure off screen is not judged
  if (figs.length) { const bad = figs.filter((f) => !f.ok); put('figures', bad.length ? bad.length / figs.length : -1, bad.length ? `${bad.length} of ${figs.length} figure(s) fail the lit check (${bad.slice(0, 2).map((f) => f.name).join(', ')})` : `${figs.length} figure(s) read on the lit frame`); }
  if (kind === 'game' && o.pilot) put('level', 1, o.pilot);
  // a measured look item that fails holds its lever open (lookLever)
  for (const it of o.look || []) if (it.state === 'fail' && lookLever(it)) put(lookLever(it), 1, it.text);
  // the rows that name a place (lib/measure.mjs): each feeds the lever that moves it
  // (while the value structure is off the reference it stays the light lever's gap: these are downstream of it)
  const m = o.rows || {}, lightFree = !(o.value && o.value.off);
  if (m.repetition && m.repetition.items.length) { const it = m.repetition.items[0]; put('plain', it.gap, it.text, it.where); }
  // whole objects that are copies of one another, and the named regions of the plan (each on the lever that moves it)
  if (m.objects && Number.isFinite(m.objects.gap) && kind !== 'ui') put('plain', m.objects.gap, m.objects.text || 'no whole object is a copy of another', m.objects.where);
  if (m.regions && Array.isArray(m.regions.rows)) for (const r of m.regions.rows) if (!r.accepted) put(regionLever(r), r.gap - 1, `region ${r.name}: ${r.ok ? `reads as planned (${r.worst} ${r.now ?? '-'})` : r.hint}`, `the region ${r.name}`);
  if (m.layout) {
    const w = m.layout.worst[0], id = w && /lighter|darker|bluer|yellower|redder|greener/.test(w.how) ? 'light' : 'plain';
    if (id !== 'light' || lightFree) put(id, m.layout.gap, m.layout.text, m.layout.worst.slice(0, 3).map((/** @type {any} */ r) => `the ${r.name}`).join(', '));
  }
  if (lightFree && m.farBand && m.farBand.ref) put('light', m.farBand.gap, m.farBand.text, 'the far planes');
  if (lightFree && m.mid && !m.mid.advice) put('light', m.mid.gap, m.mid.text);
  if (lightFree && m.keyMotion && m.keyMotion.claimed) put('light', m.keyMotion.gap, m.keyMotion.text);
  if (m.figureClip && m.figureClip.figures.length) put('figures', m.figureClip.gap, m.figureClip.text || `${m.figureClip.figures.length} figure(s) hold their parts over ${m.figureClip.samples} samples`);
  if (m.mass && m.mass.masses.length && ['game', 'loop', 'film'].includes(kind)) put('motion', m.mass.gap, m.mass.text || `every large mass moves (${m.mass.pxShare.toFixed(0)} % of px ever change)`, m.mass.masses.filter((/** @type {any} */ x) => x.verdict !== 'moves' && x.verdict !== 'marks').map((/** @type {any} */ x) => x.name).join(', '));
  if (['game', 'loop', 'film'].includes(kind)) {
    const lw = lifeIssue(kind, o.life, o.piloted);
    if (lw) put('motion', 1, lw);
    else if (o.life) put('motion', -1, `${o.life.active || o.life.kits} live kit(s)`);
    const cov = o.cover;
    if (cov && Number.isFinite(cov.share)) {
      const nt = cov.cols * cov.rows, why = coverageWhy(cov), dead = deadText(cov.dead, 2);
      let gap = (COVER.tiles - cov.share) / COVER.tiles;
      for (const b of cov.bands) if (b.name !== 'fore' && b.tiles >= (nt * COVER.bandMin) / 100) gap = Math.max(gap, (COVER.band - b.share) / COVER.band);
      put('motion', gap, why || `${Math.round(cov.share)} % of the screen moves at a still camera`, dead.replace(/: static/g, ''));
    }
  }
  return g;
}

/**
 * Where the largest one-colour region is, as look.mjs prints it: "box 101,27 219x24 #649dd8, the upper-centre"
 * (lookStats' largestBox, in the px of the frame it measured); '' when the stats carry none.
 * @param {Record<string, any> | null | undefined} st lookStats of the frame @param {number} [W] @param {number} [H] the frame (for the place name)
 */
export function flatWhere(st, W, H) {
  const b = st && st.largestBox;
  if (!b || !(b.w > 0 && b.h > 0)) return '';
  const fw = W ?? st.width, fh = H ?? st.height, col = Number.isFinite(b.color) ? ` #${Number(b.color).toString(16).padStart(6, '0')}` : '';
  return `box ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)}${col}${fw > 0 && fh > 0 ? `, the ${regionAt(b.x + b.w / 2, b.y + b.h / 2, fw, fh)}` : ''}`;
}

/**
 * The lever a region's worst number belongs to: its tone, hue or shade share is the light's; what it is made of (edge
 * direction, mark size, edge density, hairlines) is the plain lever's on a large mass (a tenth of the scene or more)
 * and the focal lever's on a small one.
 * @param {{ worst: string, box?: number[] }} r
 */
export function regionLever(r) {
  if (r.worst === 'L' || r.worst === 'hue' || r.worst === 'shadeShare') return 'light';
  return r.box && r.box[2] * r.box[3] >= 0.1 ? 'plain' : 'focal';
}

/**
 * The part of the scene a frame shows, in fractions of the scene: all of it for a scene of one frame; else a window
 * of one frame at the camera the page reports (or --view).
 * @param {any} plan @param {{ width: number, height: number }} frame @param {{ x: number, y: number } | null} [cam] world px of the frame's own size
 * @param {string | null} [given] "x,y,w,h"
 * @returns {{ box: number[], why: string }}
 */
export function planView(plan, frame, cam = null, given = null) {
  if (given) {
    const v = String(given).split(',').map(Number);
    if (v.length !== 4 || v.some((x) => !Number.isFinite(x)) || !(v[2] > 0 && v[3] > 0)) throw new UsageError('--view expects x,y,w,h as fractions of the scene');
    return { box: v, why: '--view' };
  }
  const size = Array.isArray(plan.size) ? plan.size : [frame.width, frame.height], sc = Array.isArray(plan.scene) ? plan.scene : size;
  const fw = Math.max(1, sc[0] / size[0]), fh = Math.max(1, sc[1] / size[1]);
  if (fw < 1.01 && fh < 1.01) return { box: [0, 0, 1, 1], why: 'the scene is one frame' };
  const w = 1 / fw, h = 1 / fh, cl = (/** @type {number} */ v, /** @type {number} */ hi) => Math.max(0, Math.min(hi, v));
  if (!cam) return { box: [0, 0, +w.toFixed(4), +h.toFixed(4)], why: 'no camera read: the scene\'s left and top (pass --view x,y,w,h)' };
  return { box: [+cl(cam.x / (frame.width * fw), 1 - w).toFixed(4), +cl(cam.y / (frame.height * fh), 1 - h).toFixed(4), +w.toFixed(4), +h.toFixed(4)], why: `the camera at ${Math.round(cam.x)},${Math.round(cam.y)}` };
}

/**
 * Is a lever spent, by the numbers? `hist` = its gap in every round that measured it, oldest first (gapHistory).
 * ok when the gap is closed now, or it moved by a quarter of its margin or more since its worst earlier round; a
 * lever no round measured is taken on the reason alone (measured: false). Not ok: an open gap that has not moved.
 * @param {{ round: number, gap: number, text: string, region?: string }[]} hist
 * @returns {{ ok: boolean, measured: boolean, text: string }}
 */
export function spentEvidence(hist) {
  if (!hist.length) return { ok: true, measured: false, text: 'no number measures this lever: the reason stands' };
  const now = hist[hist.length - 1], rn = (/** @type {number} */ r) => `r${String(r).padStart(2, '0')}`;
  let base = null;
  for (const h of hist.slice(0, -1)) if (!base || h.gap > base.gap) base = h;
  const was = base && base.gap > 0 && base.text !== now.text ? `; it was ${base.text} in ${rn(base.round)}` : '';
  if (now.gap <= 0) return { ok: true, measured: true, text: `gap closed in ${rn(now.round)}: ${now.text}${was}` };
  if (base && base.gap - now.gap >= 0.25) return { ok: true, measured: true, text: `moved: ${base.text} (${rn(base.round)}) -> ${now.text} (${rn(now.round)}); the gap is still open${now.region ? ` (${now.region})` : ''}` };
  return { ok: false, measured: true, text: `${now.text}${now.region ? ` — ${now.region}` : ''}: open in ${rn(now.round)}${base ? ` and not moved since ${rn(base.round)} (${base.text})` : ', the only round that measured it'}` };
}

/**
 * A lever's measured gap in every round of a rounds folder that has one (round.json `gaps`), oldest first.
 * @param {string} roundsDir @param {string} id
 * @returns {{ round: number, gap: number, text: string, region?: string }[]}
 */
export function gapHistory(roundsDir, id) {
  /** @type {{ round: number, gap: number, text: string, region?: string }[]} */ const out = [];
  let ents = [];
  try { ents = fs.readdirSync(roundsDir); } catch { return out; }
  for (const e of ents.sort()) {
    const m = /^r(\d+)$/.exec(e);
    if (!m) continue;
    const j = readJson(path.join(roundsDir, e, 'round.json')), g = j && j.gaps && j.gaps[id];
    if (g && Number.isFinite(g.gap)) out.push({ round: Number(m[1]), gap: g.gap, text: String(g.text || ''), ...(g.region ? { region: String(g.region) } : {}) });
  }
  return out.sort((a, b) => a.round - b.round);
}

/**
 * Rank the open levers: the list order, moved up by what the round measured, down by the rounds already spent on each.
 * @param {{ kind?: string, noSound?: boolean, boxes?: { h: number }[], frameH?: number, stats?: Record<string, any>,
 *   anchorStats?: Record<string, any>, figures?: { name: string, ok: boolean, problems: string[] }[],
 *   spent?: Set<string> | string[], worked?: Record<string, number>, shown?: string[], lightIssue?: string | null,
 *   light?: { range: number, share: number } | null, life?: { kits: number, active: number, reactive: number, reacted: number } | null,
 *   piloted?: boolean, cover?: Parameters<typeof coverageWhy>[0], value?: ReturnType<typeof valueAgainst> | null,
 *   planeHints?: ReturnType<typeof planeHints> | null, lead?: string | null }} o
 *   lead: the lever that moves open item 1 of the round (leadLever), or none;
 *   lightIssue: an engine light warning this round (a light faded by the budget, a light inside a solid);
 *   light: lightStats of the light view (flat light moves the light lever up); life, piloted: see lifeIssue;
 *   cover: the still-camera motion cover (coverageIssue: life = kits + cover); value: the value-structure gate against
 *   the reference (off = the TOP lever: light for dark share / L p5, focal for edge density alone); planeHints: flat
 *   planes, painted shade, no cast shadow (look.mjs planeHints)
 * @returns {{ id: string, title: string, how: string, ref: string, why: string } | null} null: every lever is spent
 */
export function pickLever(o) {
  const kind = o.kind || 'still', boxes = o.boxes || [], H = o.frameH || 360, st = o.stats || {}, an = o.anchorStats || {};
  const spent = new Set(o.spent || []), worked = o.worked || {}, shown = o.shown || [], figs = (o.figures || []).filter((f) => !(/** @type {any} */ (f).off));
  const gaps = /** @type {Record<string, { gap: number, text: string, region?: string }>} */ (/** @type {any} */ (o).gaps || {});
  /** @type {{ id: string, title: string, how: string, ref: string, why: string } | null} */ let best = null;
  let bestScore = Infinity;
  /** the levers whose place came from the size of their open gap alone @type {{ lever: { id: string, title: string, how: string, ref: string, why: string }, gap: number, turn: number }[]} */ const ranked = [];
  const vOpen = o.value && o.value.off ? o.value.items.filter((it) => it.gap > 0) : [];
  const vLight = vOpen.filter((it) => VALUE_LEVER[it.id] === 'light'), vEdge = vOpen.filter((it) => it.id === 'edge');
  leversFor(kind, o.noSound).forEach((L, i) => {
    if (spent.has(L.id)) return;
    let score = i, why = '';
    if (L.id === 'figures') {
      const bad = figs.filter((f) => !f.ok), small = boxes.filter((b) => b.h < H * 0.065).length;
      if (bad.length) { score -= 20; why = `${bad.length} of ${figs.length} figure(s) fail the lit check: ${bad.slice(0, 2).map((f) => `${f.name} ${f.problems.map((p) => p.split(':')[0]).join('+')}`).join(', ')}`; }
      else if (small) { score -= 20; why = `${small} actor box(es) under 6.5 % of H`; }
      else if (boxes.length) { score -= 2; why = `${boxes.length} actor box(es) reported`; }
      else { score += 3; why = 'if the work has people, animals or vehicles'; }
    }
    if (L.id === 'plain' && (st.flat > (an.flat ?? 22) + 8 || st.largestFlat > 2.5)) { score -= 3; why = `flat ${Math.round(st.flat)} % vs ${Math.round(an.flat ?? 22)} %${st.largestFlat > 2.5 ? `, one flat region ${st.largestFlat.toFixed(1)} %${flatWhere(st) ? ` at ${flatWhere(st)}` : ''}` : ''}`; }
    if (L.id === 'framing' && st.dead8 > 20) { score -= 4; why = `dead dark 8×8 blocks ${Math.round(st.dead8)} %`; }
    if (L.id === 'light') {
      const flat = flatLight(o.light), ph = (o.planeHints || []).slice(0, 2).map((h) => h.text);
      if (o.lightIssue || flat) { score -= 20; why = [o.lightIssue, flat].filter(Boolean).join('; '); }
      else if (ph.length) { score -= 8; }
      if (ph.length) why = [why, ...ph].filter(Boolean).join('; ');
      // the value structure is off the reference: the top lever, above failing figures
      if (vLight.length) { score = Math.min(score, i) - 25; why = [`value structure off the reference${/** @type {any} */ (o.value).washed ? ' (washed: haze and ambient over everything, no darks)' : ''}: ${vLight.map((it) => it.text).join('; ')}`, why].filter(Boolean).join('; '); }
    }
    if (L.id === 'focal' && vEdge.length) { score -= vLight.length ? 4 : 25; why = `value structure off the reference: ${vEdge[0].text}`; }
    if (L.id === 'motion') {
      const lw = lifeIssue(kind, o.life, o.piloted), cw = coverageIssue(kind, o.cover);
      if (lw || cw) { score -= lw && cw ? 8 : 6; why = [lw, cw].filter(Boolean).join('; '); }
    }
    // a measured gap that is open moves its lever up by its SIZE (a margin is worth four places, up to three margins),
    // whichever rule above named it or none did: the largest open gap is not outranked by a small one earlier in the list
    const g = gaps[L.id];
    let byGap = false;
    const led = o.lead === L.id;
    if (g && g.gap > 0) { const sc = i - 6 - 4 * Math.min(3, g.gap); if (sc < score) { score = sc; byGap = true; if (!why && !led) why = `${g.text}${g.region ? ` — ${g.region}` : ''}`; } }
    if (L.id === 'timing' && !boxes.length && kind !== 'character') score += 6;   // no actors reported: little to time
    if (L.id === 'states' || L.id === 'level' || L.id === 'views') score -= 5;     // the format's own lever ranks high
    // the lever that moves open item 1 (the thing the DO line names) leads: DO and LEVER never point two ways
    // (its reason is the item itself, which DO prints whole: it is not printed twice)
    if (led) { score = Math.min(score, i) - 30; byGap = false; if (!why) why = 'it moves open item 1'; }
    const turn = 6 * (worked[L.id] || 0) + 2 * shown.filter((s) => s === L.id).length;
    score += turn;
    const lever = { id: L.id, title: L.title, how: L.how, ref: L.ref, why };
    if (byGap && g) ranked.push({ lever, gap: g.gap, turn });
    if (score < bestScore) { bestScore = score; best = lever; }
  });
  // between two open gaps the list order decides only while they are of like size: a gap twice the chosen one's (and a
  // quarter of a margin more), on a lever worked and named no more often, names its lever instead
  const chosen = ranked.find((r) => r.lever === best);
  if (chosen) {
    let top = chosen;
    for (const r of ranked) if (r.turn <= chosen.turn && r.gap >= 2 * chosen.gap && r.gap - chosen.gap >= 0.25 && r.gap > top.gap) top = r;
    best = top.lever;
  }
  return best;
}

/**
 * This round's lever: the previous round's lever stays until notes tagged [id] show it was worked in 2 rounds (or it
 * was named 4 rounds running), unless another lever moves open item 1 (`lead`) or holds a gap a whole margin larger;
 * a lever is spent by --done or after 3 worked rounds; then the next one by rank.
 * @param {Parameters<typeof pickLever>[0] & { current?: string | null, run?: number, gaps?: Record<string, { gap: number, text: string, region?: string }> | null,
 *   reopen?: boolean, na?: Iterable<string> | null }} o
 *   current: the lever the last round named; run: how many rounds in a row it was named; gaps: leverGaps() of the
 *   round (3 worked rounds spend a lever only when its gap is not open); reopen: the budget is not over, so when
 *   every lever is spent the one with the largest measured gap is opened again (never "all spent"); na: levers marked
 *   n/a (--done --na), re-opened only when nothing else is left
 * @returns {{ lever: { id: string, title: string, how: string, ref: string, why: string } | null, open: string[], spent: string[], kept: boolean, reopened?: string }}
 */
export function chooseLever(o) {
  const worked = o.worked || {}, spent = new Set(o.spent || []), gaps = o.gaps || {};
  for (const [id, n] of Object.entries(worked)) if (n >= 3 && !(gaps[id] && gaps[id].gap > 0)) spent.add(id);
  const avail = leversFor(o.kind || 'still', o.noSound), open = avail.filter((L) => !spent.has(L.id)).map((L) => L.id);
  const spentHere = avail.filter((L) => spent.has(L.id)).map((L) => L.id);
  if (!open.length && o.reopen && avail.length) {
    const na = new Set(o.na || []);
    let L = null;
    for (const x of avail) if (gaps[x.id] && gaps[x.id].gap > 0 && (!L || gaps[x.id].gap > gaps[L.id].gap)) L = x;
    const g = L ? gaps[L.id] : null;
    let near = null;
    if (!L) {
      // no gap is open: the lever whose number sits nearest its limit (the largest REMAINING difference), and not the
      // one the last rounds already named (each naming in the last 8 rounds costs half a margin): never one lever by
      // rank round after round
      const pool = avail.filter((x) => !na.has(x.id)), shown = o.shown || [];
      const scoreOf = (/** @type {typeof LEVERS[number]} */ x) => (gaps[x.id] ? Math.max(-1.5, gaps[x.id].gap) : -1.5) - 0.5 * shown.filter((s) => s === x.id).length;
      for (const x of pool.length ? pool : avail) if (!L || scoreOf(x) > scoreOf(L)) L = x;
      L = L || avail[0];
      near = gaps[L.id] || null;
    }
    const why = g ? `RE-OPENED: every lever was marked spent and the budget is not over; the largest measured gap left is ${g.text}${g.region ? ` — look at ${g.region}` : ''}`
      : near ? `RE-OPENED: every lever was marked spent and the budget is not over; no measured gap is open, so the largest remaining difference: ${near.text}${near.region ? ` — look at ${near.region}` : ''}`
        : 'RE-OPENED: every lever was marked spent and the budget is not over; no measured gap is open and no number measures this lever: find its biggest difference on the sheet';
    return { lever: { id: L.id, title: L.title, how: L.how, ref: L.ref, why }, open: [L.id], spent: spentHere.filter((id) => id !== /** @type {any} */ (L).id), kept: false, reopened: L.id };
  }
  if (!open.length) return { lever: null, open, spent: spentHere, kept: false };
  const cur = o.current && open.includes(o.current) && (worked[o.current] || 0) < 2 && (o.run || 0) < 4 ? o.current : null;
  // the lever of the last round is kept while it is worked, but not against a gap a whole margin larger on another one
  const gOf = (/** @type {string} */ id) => (gaps[id] && gaps[id].gap > 0 ? gaps[id].gap : 0);
  const lead = o.lead && open.includes(o.lead) ? o.lead : null;
  const beaten = !!cur && ((!!lead && lead !== cur) || open.some((id) => id !== cur && gOf(id) >= gOf(cur) + 1));
  if (cur && !beaten) {
    const L = /** @type {typeof LEVERS[number]} */ (LEVERS.find((x) => x.id === cur));
    const ranked = pickLever({ ...o, spent });
    const why = ranked && ranked.id === cur ? ranked.why : '';
    return { lever: { id: L.id, title: L.title, how: L.how, ref: L.ref, why: `${why ? why + '; ' : ''}worked in ${worked[cur] || 0} of 2 rounds` }, open, spent: spentHere, kept: true };
  }
  return { lever: pickLever({ ...o, spent }), open, spent: spentHere, kept: false };
}

/**
 * The phase of the work and the NEXT block: at most 5 lines. In the build phase LOOK, READ (the route's steps still to
 * read, with sizes), DO, TIME; in the rounds phase LOOK, DO (open item 1 while one is open), LEVER, LIST (the look
 * list), TIME. A COMPLETE mark ends the build phase at once; files in out/ or six rounds end it from 35 % of the
 * budget; 45 % ends it anyway. Nothing in it says "wait".
 * @param {{ elapsed: number, budget: number, round: number, sheet?: string, logPath?: string, anchor?: string,
 *   complete?: string | null, converged?: string | null, lever?: { id?: string, title: string, how: string, ref: string, why?: string } | null,
 *   allSpent?: string[] | null, repeat?: { word: string, rounds: number[], text: string, defer?: boolean } | null, captureAt?: number, rework?: string | null,
 *   kind?: string, list?: { n: number, open: string[] } | null,
 *   capture?: { sec: number | null, file?: string, fresh?: boolean | null, motion?: boolean, estimate?: boolean }, open?: { n: number, first?: string, ref?: string, lever?: string, how?: string, beside?: string } | null, clockNote?: string,
 *   regions?: { sheet: string, n: number, off: number, names: string[] } | null }} s   regions: the plan's named regions this round (the 4x sheet,
 *   how many are off): they are looked at before the capture
 *   elapsed and budget in minutes; round = this round's number (0 = clock only); complete = why a complete version
 *   is known to exist (null: not known); converged = why the rounds look converged; lever = chooseLever().lever;
 *   allSpent = the spent levers when none is open (the rounds go on: there is no "all levers spent" verdict); repeat = repeatedDiff(); captureAt = captureStart();
 *   rework = reworkReason(): the clock was started on something already complete, so the build advice is skipped;
 *   capture.sec = the longest recording measured (capture.estimate: only a --dry-estimate), capture.fresh = out/ holds a capture newer than the code;
 *   open = the round's open list (n, the first item's whole text and its ref; how: how a look item closes; beside: openBeside(), the other of a
 *   fault of the light and failing figures when both are open): DO names it, and no repeated word replaces it;
 *   repeat is a prompt on the plain DO line, never a ruling; kind = the deliverable (the READ line); list = the look list (LIST);
 *   anchor: null or 'none' = no anchor, LOOK then asks for the differences from the spec and the plan
 * @returns {{ phase: string, pct: number, next: string, block: string[], nextRoundAt: number | null, verdict: string }}
 */
export function nextStep(s) {
  const m = milestones(s.budget), stop = s.captureAt ?? m.stop, pct = shownAt(s.elapsed, s.budget, stop).pct, e = Math.round(s.elapsed);
  const log = s.logPath || 'shots/LOG.md', cap = s.capture || { sec: null };
  const capTime = cap.sec ? (cap.estimate ? `the capture is estimated at ${Math.round(cap.sec)} s` : `the last recording took ${Math.round(cap.sec)} s`) : 'time it once: record.mjs … --dry-estimate';
  // a rework starts from a complete version: no build phase, the levers from minute 0. A COMPLETE mark is the
  // builder's own assertion and ends the build phase at once; six rounds or files in out/ only from 35 % on
  const marked = /^marked COMPLETE/.test(s.complete || '');
  const done = !!s.rework || marked || (!!s.complete && s.elapsed >= m.firstLo) || s.elapsed >= m.firstHi;
  // every lever marked spent is never a reason to stop before the budget ends: the rounds go on (chooseLever re-opens one)
  const all = done && s.allSpent && s.allSpent.length && !s.lever;
  const open = s.open || null;
  const v = verdict(s.elapsed, s.budget, stop, open ? { n: open.n, first: open.first, lever: open.lever ?? (done && s.lever ? s.lever.id : undefined) } : null);
  /** @type {string[]} */ const block = [];
  /** @type {string} */ let phase;
  if (s.elapsed >= s.budget) {
    phase = 'over';
    block.push('HAND OVER now: round.mjs --handover (its line is the first line of the notes), then the deliverables you have, the checks you ran (checks.md §1) and NOTES with what falls short.');
  } else if (s.elapsed >= stop) {
    phase = 'capture';
    if (s.regions && s.regions.n) block.push(s.regions.off
      ? `REGIONS FIRST: ${s.regions.off} of ${s.regions.n} named region(s) do not read as planned (${s.regions.names.slice(0, 4).join(', ')}). Open ${s.regions.sheet} (each at 4x beside its reference) before the capture: fix the worst, or say in NOTES why it stays.`
      : `REGIONS: all ${s.regions.n} named region(s) read as planned; look at ${s.regions.sheet} at 4x once before the capture.`);
    block.push(cap.fresh
      ? 'CAPTURE: out/ already holds a capture of the current code. Keep it; re-capture only if the code changes. Then the checks (checks.md §1) and round.mjs --handover.'
      : `CAPTURE the deliverables once now (formats.md §8–10; ${capTime}). Then the checks (checks.md §1) and round.mjs --handover.`);
    block.push(`NOTES last: the line round.mjs --handover prints first, then what was made, the numbers, what falls short. Finish by min ${s.budget}.`);
  } else {
    phase = done ? 'rounds' : 'build';
    const from = s.anchor === null || s.anchor === 'none' ? 'the spec and the plan' : 'the anchor';
    if (s.round) block.push(`LOOK at ${s.sheet || 'the sheet'}${s.regions && s.regions.n ? ` and ${s.regions.sheet} (the plan's regions at 4x${s.regions.off ? `, ${s.regions.off} off` : ''})` : ''}, then: round.mjs --note "…" "…" "…" (the 3 biggest differences from ${from}, biggest first, each with where and its lever; they go under round ${s.round} in ${log})`);
    else block.push('LOOK: run a round (round.mjs) after every 2–3 changes.');
    if (!done) {
      const read = readLine(s.kind);
      if (read) block.push(read);
      block.push(s.elapsed < m.firstLo
        ? `DO: ${s.kind === 'character' ? 'the body plan and every view first (characters.md §0, §19)' : 'big shapes and light first (process.md §4–5)'}. First working version by min ${m.firstLo}–${m.firstHi}; then round.mjs --complete.`
        : `DO: finish the first working version (due by min ${m.firstHi}; a game plays end to end, a sheet has every view); then round.mjs --complete.`);
    } else if (open && open.n > 0 && open.first) {
      // what is measured open comes first, whole: no word counted in the notes takes its place
      block.push(`DO: fix open item 1 — ${open.first}${open.ref && !open.first.includes(open.ref) ? ` (${open.ref})` : ''}${open.how ? `: ${open.how}` : ''}${open.beside ? ` Beside it, ${open.beside}.` : ''}${s.converged ? ` CONVERGED (${s.converged}): change lever, not done.` : ''}`);
    } else {
      const r = s.repeat;
      block.push(`DO: fix difference 1 in 1–3 changes.${s.converged ? ` CONVERGED (${s.converged}): change lever, not done.` : ' A difference that survives two rounds needs a different lever.'}`
        + (r ? ` "${r.word}" is in your notes of r${r.rounds.join(', r')}: if that is one thing and it is still open, it is difference 1${r.defer ? ', even if you set it out of scope' : ''} ("${r.text}"); if not, go on: a note "${r.word}: done", or a round whose notes do not name it, ends this prompt.` : ''));
    }
    if (done && s.lever) block.push(`LEVER: READ ${s.lever.ref} — ${s.lever.title}${s.lever.why ? ` (${s.lever.why})` : ''}: ${s.lever.how}. Tag notes [${s.lever.id ?? 'id'}]; round.mjs --done ${s.lever.id ?? 'id'} "why" when spent.`);
    else if (all) block.push(`LEVER: every lever is marked spent (${/** @type {string[]} */ (s.allSpent).join(', ')}), and ${Math.max(1, stop - e)} min of look rounds remain: that is not a reason to stop. Work the biggest difference on the sheet; the next round re-opens the lever with the largest measured gap.`);
    if (done && s.list && s.list.n) block.push(s.list.open.length
      ? `LIST: ${s.list.open.length} of ${s.list.n} look items open (${s.list.open.slice(0, 4).join(', ')}${s.list.open.length > 4 ? ', …' : ''}): round.mjs --look`
      : `LIST: all ${s.list.n} look items are ticked or measured: round.mjs --look`);
    const at = Math.min(stop, e + m.every);
    block.push(`TIME: next round ~min ${at}; final capture from min ${stop} (${capTime}${cap.fresh ? '; out/ has a capture of this code' : ''}). Never wait for the clock: spare minutes go to the lever.${s.clockNote ? ` ${s.clockNote}` : ''} Hand over only through round.mjs --handover.`);
    return { phase, pct, nextRoundAt: at, verdict: v, block, next: block.join('\n') };
  }
  return { phase, pct, nextRoundAt: null, verdict: v, block, next: block.join('\n') };
}

/**
 * The grid of cells of a sheet of views: the page's own count (inspect() returns { views, cells }: `views` columns),
 * else read from the boxes (rows: boxes whose middles lie within half a box height of one another; columns: the
 * fullest row). A cell is the frame over that grid. null with one box or none and no count: nothing says where a
 * cell ends.
 * @param {{ x: number, y: number, w: number, h: number, vx?: number, vy?: number }[]} boxes @param {number} W @param {number} H
 * @param {{ views?: number, cells?: number } | null} [info]
 * @returns {{ cols: number, rows: number, cellW: number, cellH: number, by: string } | null}
 */
export function sheetGrid(boxes, W, H, info = null) {
  let cols = 0, rows = 0, by = '';
  if (info && Number(info.views) > 0 && Number(info.cells) > 0) { cols = Math.round(Number(info.views)); rows = Math.ceil(Number(info.cells) / cols); by = 'the page\'s count'; }
  else {
    const bs = boxes.filter((b) => b.w > 0 && b.h > 0).map((b) => ({ m: (b.vy ?? b.y) + b.h / 2, h: b.h })).sort((a, b) => a.m - b.m);
    if (bs.length < 2) return null;
    const hs = bs.map((b) => b.h).sort((a, b) => a - b), half = hs[hs.length >> 1] / 2;
    let inRow = 0;
    for (let i = 0; i < bs.length; i++) {
      if (i === 0 || bs[i].m - bs[i - 1].m > half) { rows++; inRow = 0; }
      inRow++; cols = Math.max(cols, inRow);
    }
    by = 'read from the boxes';
  }
  return { cols, rows, cellW: Math.round(W / cols), cellH: Math.round(H / rows), by };
}

/** One KB figure as the route prints it: "13.6 KB". @param {number} bytes */
const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`;

/**
 * The READ line of the build phase: the steps of the kind's route after the plan step, each as the command that
 * prints it and its size (lib/routes.mjs). '' for an unknown kind or a route of one step.
 * @param {string | undefined} kind
 */
export function readLine(kind) {
  const route = kind && Object.hasOwn(ROUTES, kind) ? ROUTES[/** @type {keyof typeof ROUTES} */ (kind)] : null;
  const steps = route ? route.steps.filter((st) => st.id !== 'plan') : [];
  if (!steps.length) return '';
  return `READ as you reach each: ${steps.map((st) => `ref.mjs --route ${kind} --step ${st.id} (${kb(stepBytes(st).bytes)}${st.when ? `, when ${st.when}` : ''})`).join(' · ')}`;
}

/**
 * Why a complete version is known to exist, or null: a COMPLETE line in the LOG (round.mjs --complete; the last such
 * line decides, so --complete --undo takes it back), files in out/, or six rounds or more. The mark ends the build
 * phase at once; the other two only from 35 % of the budget (nextStep).
 * @param {{ cwd: string, round: number, logText?: string }} o
 */
export function completeReason(o) {
  const marks = [...String(o.logText || '').matchAll(/^COMPLETE( UNDONE)?\b/gm)];
  if (marks.length && !marks[marks.length - 1][1]) return 'marked COMPLETE in the LOG';
  const out = path.join(o.cwd, 'out');
  try { if (fs.existsSync(out) && fs.readdirSync(out).some((f) => !f.startsWith('.'))) return 'out/ has files'; } catch { /* none */ }
  if (o.round >= 6) return `round ${o.round}`;
  return null;
}

/**
 * Share (%) of px whose colour differs by more than 6 in any channel between two frames of the same size (NaN if not).
 * @param {{ width: number, height: number, data: Uint8Array }} a @param {{ width: number, height: number, data: Uint8Array }} b
 */
export function frameChange(a, b) {
  if (!a || !b || a.width !== b.width || a.height !== b.height) return NaN;
  let n = 0;
  const N = a.width * a.height, A = a.data, B = b.data;
  for (let i = 0, p = 0; i < N; i++, p += 4) if (Math.abs(A[p] - B[p]) > 6 || Math.abs(A[p + 1] - B[p + 1]) > 6 || Math.abs(A[p + 2] - B[p + 2]) > 6) n++;
  return (100 * n) / N;
}

/**
 * Why the rounds look converged, or null: the last two rounds each changed under 0.3 % of the frame; this frame is
 * back to the one two rounds ago (a revert); or the LOG's last two rounds say "revert".
 * @param {{ change: number, prevChange?: number | null, vsTwoBack?: number | null, logText?: string, round: number }} o
 */
export function convergedReason(o) {
  if (Number.isFinite(o.change) && o.prevChange != null && Number.isFinite(o.prevChange) && o.change < 0.3 && o.prevChange < 0.3) return `the last 2 rounds changed ${o.prevChange.toFixed(2)} % and ${o.change.toFixed(2)} % of the frame`;
  if (o.vsTwoBack != null && Number.isFinite(o.vsTwoBack) && o.vsTwoBack < 0.05 && o.change > 0.05) return `this frame is back to round ${o.round - 2}: a revert`;
  const secs = splitRounds(o.logText || '').filter((r) => r.round >= o.round - 2 && r.round < o.round);
  if (secs.length >= 2 && secs.every((r) => /revert/i.test(r.body))) return 'the LOG\'s last 2 rounds were reverts';
  return null;
}

// ---------------------------------------------------------------- anchor

/**
 * Resolve an anchor given as the path of an IMAGE (png, jpg, jpeg, webp, gif) or a gallery name. Returns an absolute
 * path or null: a file that is not an image (a plan, a page, a note) is never an anchor.
 * @param {string} a @param {string} [cwd]
 */
export function resolveAnchor(a, cwd = process.cwd()) {
  if (!a) return null;
  const s = String(a).trim().replace(/^[`'"]+|[`'".,;:)]+$/g, '');
  if (!s) return null;
  const p = path.resolve(cwd, s);
  if (fs.existsSync(p) && fs.statSync(p).isFile()) return IMAGE_FILE.test(p) ? p : null;
  const name = s.replace(/^.*assets\/gallery\//, '').replace(/\.png$/i, '');
  const tries = name.includes('/') ? [name] : KINDS.map((k) => `${k}/${name}`);
  for (const t of tries) {
    const f = path.join(GALLERY, `${t}.png`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

/** What an anchor file is: an image. */
const IMAGE_FILE = /\.(png|jpe?g|webp|gif)$/i;

/**
 * The Anchor line of DECISIONS.md. Its FIRST word decides and nothing after it is read: `none` (also an empty line,
 * "optional", "n/a", "-" or a <placeholder>) means no anchor; a gallery name or the path of an image is the anchor;
 * any other word is 'bad' (the round says so and runs without an anchor).
 * @param {string} text @param {string} [cwd]
 * @returns {{ state: 'missing' | 'none' | 'anchor' | 'bad', file: string | null, token: string }}
 */
export function anchorLine(text, cwd = process.cwd()) {
  const line = String(text).split('\n').find((l) => /^\s*[-*]?\s*(\*\*)?anchor\b/i.test(l));
  if (line === undefined) return { state: 'missing', file: null, token: '' };
  const raw = line.replace(/^\s*[-*]?\s*(\*\*)?anchor(\*\*)?:?(\*\*)?/i, '').split(/[\s,()]+/).find(Boolean) || '';
  const token = raw.replace(/^[`'"*_]+|[`'"*_.,;:)]+$/g, '');
  if (!token || raw.startsWith('<') || /^(none|no|optional|n\/a|na|[-–—]+)$/i.test(token)) return { state: 'none', file: null, token };
  const file = resolveAnchor(token, cwd);
  return file ? { state: 'anchor', file, token } : { state: 'bad', file: null, token };
}

/**
 * The anchor the Anchor line of DECISIONS.md names (anchorLine), or null.
 * @param {string} text @param {string} [cwd]
 */
export function anchorFromDecisions(text, cwd = process.cwd()) {
  return anchorLine(text, cwd).file;
}

/** Gallery names with their "teaches" line, from references/gallery.md §1. */
export function galleryList() {
  const md = fs.readFileSync(path.join(SKILL_DIR, 'references', 'gallery.md'), 'utf8');
  const out = [];
  for (const m of md.matchAll(/^\| `([\w-]+\/[\w-]+)\.png`[^|]*\|[^|]*\|[^|]*\| ([^|]+) \|$/gm)) out.push({ name: m[1], teaches: m[2].trim() });
  return out;
}

/**
 * The --key names: rows of the "Key anchors" table in references/gallery.md §2
 * ("| mood | `name` | `kind/file` | sets | does not set |").
 * @returns {{ name: string, file: string, mood: string, sets: string }[]}
 */
export function galleryKeys() {
  const md = fs.readFileSync(path.join(SKILL_DIR, 'references', 'gallery.md'), 'utf8');
  const out = [];
  for (const m of md.matchAll(/^\| ([^|`]+) \| `([\w-]+)` \| `((?:source|generated|made-with-engine)\/[\w-]+)` \| ([^|]+) \|/gm)) {
    out.push({ mood: m[1].trim(), name: m[2], file: m[3], sets: m[4].trim() });
  }
  return out;
}

/**
 * Resolve a --key: a key name from gallery.md §2, else anything --anchor takes. Absolute path or null.
 * @param {string} k @param {string} [cwd]
 */
export function resolveKey(k, cwd = process.cwd()) {
  const s = String(k || '').trim();
  if (!s) return null;
  const hit = galleryKeys().find((g) => g.name === s);
  return hit ? resolveAnchor(hit.file, cwd) : resolveAnchor(s, cwd);
}

/**
 * Key and colour of a frame, for picking the closest anchor: luma p50, sat p50, dark-plane share, mean hue.
 * @param {{ width: number, height: number, data: Uint8Array }} img
 */
export function mood(img) {
  const I = prep(img), st = lookStats(I);
  let hx = 0, hy = 0;
  for (let i = 0; i < I.N; i += 3) if (I.S[i] > 0.15 && I.V[i] > 0.12) { const a = (I.Hue[i] * Math.PI) / 180; hx += Math.cos(a) * I.S[i]; hy += Math.sin(a) * I.S[i]; }
  return { lum: st.lumP50, sat: st.satP50, dark: st.planeDark / 100, hx: hx / (I.N / 3), hy: hy / (I.N / 3) };
}

/**
 * The engine render whose key and colour are closest to the frame.
 * @param {{ width: number, height: number, data: Uint8Array }} frame
 * @returns {{ file: string, name: string, dist: number }}
 */
export function pickAnchor(frame) {
  const f = mood(frame);
  let best = { file: '', name: '', dist: Infinity };
  for (const n of SCENES) {
    const file = path.join(GALLERY, 'source', `${n}.png`);
    if (!fs.existsSync(file)) continue;
    const g = mood(loadImage(file));
    const dist = 2 * Math.abs(f.lum - g.lum) + Math.abs(f.sat - g.sat) + Math.abs(f.dark - g.dark) + Math.hypot(f.hx - g.hx, f.hy - g.hy);
    if (dist < best.dist) best = { file, name: `source/${n}`, dist };
  }
  return best;
}

/**
 * Bring an anchor to the frame's pixel scale: a whole-number upscale is reduced to its native px; a picture that is
 * still LARGE after that (a photo, a painting: wider than 960 px, or over 540 px on its shorter side, which no
 * pixel-art frame is) is box-resized to the frame's scale: to the frame's width, or, when the frame's height is given,
 * to the smallest size that covers the frame both ways (so an upright picture beside an upright frame is not left at
 * photo size). A native pixel-art anchor stays 1:1, so one art px is one art px in both.
 * @param {{ width: number, height: number, data: Uint8Array }} img @param {number} frameW @param {number} [frameH]
 * @returns {{ img: { width: number, height: number, data: Uint8Array }, how: string }}
 */
export function anchorAtScale(img, frameW, frameH) {
  const k = pixelScale(img);
  let a = decimate(img, k), how = k > 1 ? `reduced ${k}x to native px` : 'native px';
  const large = a.width > 960 || Math.min(a.width, a.height) > NATIVE_SIDE;
  const f = frameH ? Math.max(frameW / a.width, frameH / a.height) : frameW / a.width;
  if (large && f < 1) {
    const w = Math.max(1, Math.round(a.width * f)), h = Math.max(1, Math.round(a.height * f));
    a = resizeBox(a, w, h);
    how += frameH && w !== frameW ? `, box-resized to the frame's scale (${w}x${h})` : `, box-resized to the frame width ${frameW}`;
  }
  return { img: a, how };
}

// ---------------------------------------------------------------- where to look

/**
 * Edge density per tile: the share of px whose luma differs from the right or lower neighbour by more than 0.03.
 * Tiles are cw×ch on a half-tile grid. Returns tiles with their mean luma and their shares of dark-plane px
 * (L < 0.135) and of black px (L < 0.045).
 * @param {{ width: number, height: number, data: Uint8Array }} img @param {number} cw @param {number} ch
 */
export function tileScores(img, cw, ch) {
  const W = img.width, Hh = img.height, d = img.data, L = new Float32Array(W * Hh), E = new Uint8Array(W * Hh);
  for (let i = 0; i < W * Hh; i++) L[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if ((x < W - 1 && Math.abs(L[i] - L[i + 1]) > 0.03) || (y < Hh - 1 && Math.abs(L[i] - L[i + W]) > 0.03)) E[i] = 1;
  }
  // a dither or speckle px (its 4 neighbours alike, itself different) is not structure: drop it and its edge
  for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, n = L[i - 1];
    if (L[i + 1] === n && L[i - W] === n && L[i + W] === n && L[i] !== n) { E[i] = 0; E[i - 1] = 0; E[i - W] = 0; }
  }
  const out = [], sx = Math.max(1, cw >> 1), sy = Math.max(1, ch >> 1);
  for (let y = 0; y + ch <= Hh; y += sy) for (let x = 0; x + cw <= W; x += sx) {
    let e = 0, l = 0, dk = 0, bk = 0;
    for (let yy = y; yy < y + ch; yy++) for (let xx = x; xx < x + cw; xx++) { const i = yy * W + xx; e += E[i]; l += L[i]; if (L[i] < 0.135) dk++; if (L[i] < 0.045) bk++; }
    const n = cw * ch;
    out.push({ x, y, w: cw, h: ch, edges: e / n, lum: l / n, dark: dk / n, black: bk / n });
  }
  return out;
}

/**
 * The n busiest tiles that do not overlap (dither and speckle do not count as busy); the calmest other tile in the
 * mid and light planes (≤ 20 % dark px; else the calmest that is not black); and the calmest mostly dark tile
 * (≥ 80 % dark px, at most half of them black: not framing ink), or null: big calm areas, lit or dark, are where
 * flat fills show.
 * @param {{ width: number, height: number, data: Uint8Array }} img @param {number} cw @param {number} ch @param {number} [n]
 */
export function placesToLook(img, cw, ch, n = 2) {
  const t = tileScores(img, cw, ch);
  const hit = (/** @type {any} */ a, /** @type {any} */ b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const busy = [];
  for (const c of [...t].sort((a, b) => b.edges - a.edges)) { if (busy.length >= n) break; if (!busy.some((b) => hit(b, c))) busy.push(c); }
  const free = t.filter((c) => !busy.some((b) => hit(b, c)));
  const least = (/** @type {typeof t} */ p) => p.reduce((a, b) => (b.edges < a.edges ? b : a), p[0]);
  const lit = free.filter((c) => c.dark <= 0.2), notInk = free.filter((c) => c.lum >= 0.045);
  const calm = least(lit.length ? lit : notInk.length ? notInk : free.length ? free : t);
  const darks = free.filter((c) => c.dark >= 0.8 && c.black <= 0.5 && !hit(c, calm));
  return { busy, calm, dark: darks.length ? least(darks) : null };
}

// ---------------------------------------------------------------- the sheet

/**
 * Compose the round sheet. Rows: [anchor | frame] at zoom k; [albedo | light] at zoom k (when given); the frame's
 * crops at zoom z; the anchor's crops at zoom z. Every image is enlarged by whole numbers only.
 * A key image (`key`, the --key anchor) joins the first row at the same zoom. Without an anchor (`anchor` null) the
 * frame stands alone and there is no row of anchor crops; more than 6 crops go on further rows.
 * @param {{ anchor: any, frame: any, key?: any, keyLabel?: string, albedo?: any, light?: any, crops: { img: any, label: string }[], anchorCrops: { img: any, label: string }[],
 *   k: number, z: number, title: string, labels: [string, string] }} o
 */
export function composeSheet(o) {
  const pad = 6, lh = FONT_H + 3, up = (/** @type {any} */ im, /** @type {number} */ s) => (s > 1 ? resizeNearest(im, im.width * s, im.height * s) : im);
  /** @type {{ img: any, label: string }[][]} */
  const rows = [[...(o.anchor ? [{ img: up(o.anchor, o.k), label: o.labels[0] }] : []), { img: up(o.frame, o.k), label: o.labels[1] }]];
  if (o.key) rows[0].push({ img: up(o.key, o.k), label: o.keyLabel || 'key' });
  if (o.albedo || o.light) rows.push([o.albedo ? { img: up(o.albedo, o.k), label: 'albedo (now)' } : null, o.light ? { img: up(o.light, o.k), label: 'light (now)' } : null].filter((x) => !!x));
  for (const list of [o.crops, o.anchorCrops]) for (let i = 0; i < list.length; i += 6) rows.push(list.slice(i, i + 6).map((c) => ({ img: up(c.img, o.z), label: c.label })));
  const rowW = rows.map((r) => r.reduce((s, c) => s + c.img.width + pad, pad));
  const rowH = rows.map((r) => Math.max(...r.map((c) => c.img.height)) + lh + pad);
  const W = Math.max(...rowW), Hh = pad + lh + rowH.reduce((s, h) => s + h, 0);
  const sheet = createImage(W, Hh, [17, 17, 17, 255]);
  drawText(sheet, pad, pad, o.title, [230, 230, 230, 255]);
  let y = pad + lh;
  rows.forEach((r, ri) => {
    let x = pad;
    for (const c of r) {
      blit(sheet, c.img, x, y);
      drawText(sheet, x, y + c.img.height + 2, c.label.slice(0, Math.max(8, Math.floor(c.img.width / 6))), [200, 200, 200, 255]);
      x += c.img.width + pad;
    }
    y += rowH[ri];
  });
  return sheet;
}

// ---------------------------------------------------------------- the log

const ROUND_HEAD = /^(?:#{1,4}\s*)?round (\d+)\b/i;
/** A difference line: "- r07.2 …" (this stub), or a hand-written "2. …". Group 1 = the item's number, 2 = its text. */
const ITEM = /^(?:[-*]\s*)?(?:r\d+\.(\d+)|(\d+)\.)\s*(.*)$/;
/** An item still open: "?" (a look round's stub) or the capture round's "(capture round …)" line. */
const OPEN = /^(?:\?|\(capture round[^)]*\))\s*$/;
/** A note that says nothing ("-", "—", "?", "…"): refused, it would hide an open slot. */
const EMPTY_NOTE = /^[\s\-—–?.…]*$/;

/** @param {string} line @returns {{ k: number, text: string } | null} */
function itemOf(line) {
  const m = ITEM.exec(line.trim());
  return m ? { k: Number(m[1] ?? m[2]), text: m[3] } : null;
}

/**
 * The LOG cut into rounds: each round's number, its heading line index and the text under it.
 * @param {string} text @returns {{ round: number, at: number, body: string }[]}
 */
export function splitRounds(text) {
  const lines = String(text).split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = ROUND_HEAD.exec(lines[i].trim());
    if (!m) continue;
    let j = i + 1;
    while (j < lines.length && !ROUND_HEAD.test(lines[j].trim())) j++;
    out.push({ round: Number(m[1]), at: i, body: lines.slice(i + 1, j).join('\n') });
  }
  return out;
}

/**
 * The stub round.mjs appends for a round: a heading with the round number, and three numbered "?" lines that carry
 * the round number too, so a difference written under the wrong round shows at once. A capture round (at or after the
 * capture mark) gets one optional line instead, so the LOG never ends on open "?" slots.
 * @param {number} n @param {string} meta "min 12/40 · vs <anchor> · <sheet>" @param {boolean} [capture]
 */
export function logStub(n, meta, capture = false) {
  const r = `r${String(n).padStart(2, '0')}`;
  if (capture) return `## round ${String(n).padStart(2, '0')} · ${meta}\n- ${r}.1 (capture round: what still falls short, optional)\n`;
  return `## round ${String(n).padStart(2, '0')} · ${meta}\n- ${r}.1 ?\n- ${r}.2 ?\n- ${r}.3 ?\n`;
}

/**
 * State of the round log: the highest round number written, and whether a round still has a "?" difference.
 * Reads both stub formats ("## round 07 …" / "- r07.1 ?" and a plain "round 7 …" / "1. ?").
 * @param {string} text @param {number} round the round to check
 */
export function logStatus(text, round) {
  const secs = splitRounds(text);
  const last = secs.reduce((a, r) => Math.max(a, r.round), 0);
  const sec = secs.find((r) => r.round === round);
  if (!sec) return { last, written: false, open: 0 };
  let open = 0, filled = 0;
  for (const raw of sec.body.split('\n')) {
    const it = itemOf(raw);
    if (!it) continue;
    if (/^\?\s*$/.test(it.text)) open++; else if (!OPEN.test(it.text) && it.text.trim()) filled++;
  }
  return { last, written: filled > 0, open };
}

/**
 * A note as written: "r07.2 …" and a leading slot number ("2 …", "2. …") are dropped when they repeat the slot.
 * @param {string} note @param {number} slot
 */
function cleanNote(note, slot) {
  let t = String(note).trim().replace(/^r\d+\.\d+\s*/, '');
  const m = /^(\d+)[.):]?\s+/.exec(t);
  if (m && Number(m[1]) === slot) t = t.slice(m[0].length);
  if (EMPTY_NOTE.test(t)) throw new UsageError(`note ${slot} says nothing ("${String(note).trim()}"): write a difference, or give fewer notes`);
  return t.trim();
}

/**
 * Write differences into a round of the LOG. The round is `o.round`, else the LATEST round (the one just run).
 * Default: fill its open slots in order; notes beyond them are added as more lines; open slots left over are dropped,
 * so a round with notes never keeps a "?". `o.append`: add lines after its notes. `o.item`: replace line K.
 * @param {string} text the LOG @param {string[]} notes
 * @param {number | { round?: number, append?: boolean, item?: number }} [o] (a number = the round)
 * @returns {{ text: string, round: number, filled: number, added: number, dropped: number, heading: string }}
 */
export function fillNotes(text, notes, o = {}) {
  const opt = typeof o === 'number' ? { round: o } : o;
  const secs = splitRounds(text);
  if (!secs.length) throw new UsageError('no round in the LOG yet: run a round first (round.mjs)');
  const sec = opt.round ? secs.find((r) => r.round === opt.round) : secs.reduce((a, r) => (r.round >= a.round ? r : a), secs[0]);
  if (!sec) throw new UsageError(`no round ${opt.round} in the LOG (rounds: ${secs.map((r) => r.round).join(', ')})`);
  const lines = String(text).split('\n');
  let end = sec.at + 1;
  while (end < lines.length && !ROUND_HEAD.test(lines[end].trim())) end++;
  /** @type {number[]} */ const items = [];
  for (let i = sec.at + 1; i < end; i++) if (itemOf(lines[i])) items.push(i);
  const tag = `r${String(sec.round).padStart(2, '0')}`;
  const heading = lines[sec.at].trim();
  if (opt.item) {
    const at = items.find((i) => /** @type {any} */ (itemOf(lines[i])).k === opt.item);
    if (at === undefined) throw new UsageError(`round ${sec.round} has no line ${opt.item} (it has ${items.length})`);
    if (notes.length !== 1) throw new UsageError('--item K takes one note');
    lines[at] = `- ${tag}.${opt.item} ${cleanNote(notes[0], opt.item)}`;
    return { text: lines.join('\n'), round: sec.round, filled: 1, added: 0, dropped: 0, heading };
  }
  const open = items.filter((i) => OPEN.test(/** @type {any} */ (itemOf(lines[i])).text));
  if (!open.length && !opt.append) throw new UsageError(`round ${sec.round} already has its notes: add a line with --note --append "…", correct one with --note --item K "…"`);
  let filled = 0, k = 0;
  if (!opt.append) for (const i of open) { if (k >= notes.length) break; const slot = /** @type {any} */ (itemOf(lines[i])).k; lines[i] = `- ${tag}.${slot} ${cleanNote(notes[k++], slot)}`; filled++; }
  const dropAt = opt.append ? [] : open.slice(filled);
  const kept = items.filter((i) => !dropAt.includes(i));
  let maxK = 0;
  for (const i of kept) maxK = Math.max(maxK, /** @type {any} */ (itemOf(lines[i])).k);
  const extra = notes.slice(k).map((n, j) => `- ${tag}.${maxK + j + 1} ${cleanNote(n, maxK + j + 1)}`);
  const insertAt = (kept.length ? kept[kept.length - 1] : sec.at) + 1;
  lines.splice(insertAt, 0, ...extra);
  for (const i of [...dropAt].sort((a, b) => b - a)) lines.splice(i >= insertAt ? i + extra.length : i, 1);
  return { text: lines.join('\n'), round: sec.round, filled, added: extra.length, dropped: dropAt.length, heading };
}

/**
 * What the LOG says about the levers: SPENT lines (round.mjs --done) and the rounds whose notes carry a [lever] tag.
 * @param {string} text
 * @returns {{ spent: Map<string, string>, worked: Record<string, number>, na: Set<string> }} na: spent as "does not
 *   apply" (--done --na)
 */
export function leverLog(text) {
  /** @type {Map<string, string>} */ const spent = new Map();
  /** @type {Set<string>} */ const na = new Set();
  for (const m of String(text).matchAll(/^SPENT ([\w-]+)([^:\n]*):?\s*(.*)$/gm)) { spent.set(m[1], m[3].trim()); if (/\bn\/a\b/.test(m[2])) na.add(m[1]); else na.delete(m[1]); }
  /** @type {Record<string, number>} */ const worked = {};
  const ids = new Set(LEVERS.map((L) => L.id));
  for (const r of splitRounds(text)) {
    const seen = new Set();
    for (const raw of r.body.split('\n')) {
      const it = itemOf(raw);
      if (!it) continue;
      for (const m of it.text.matchAll(/\[([a-z]+)\]/g)) if (ids.has(m[1])) seen.add(m[1]);
    }
    for (const id of seen) worked[id] = (worked[id] || 0) + 1;
  }
  return { spent, worked, na };
}

const STOP = new Set(('about after again against anchor anchors areas better bigger biggest change changed changes choice close closer ' +
  'colour colours could converged converging capture darker decision every final first frame frames level lever levers light ' +
  'lighter little looks match matches maybe might other reads remain remaining remains revert reverted round rounds scope ' +
  'should since slightly small still there these thing things those under value which while would added adding kept keeps ' +
  'accepted attempted number numbers needs right shows sheet crops issue fixed lacks missing stays photo image reference compare ' +
  'figure figures lower upper focal plain framing motion sound states second views timing cloth carried ' +
  'centre center middle bottom corner corners foreground background plane planes third thirds sides inside outside across ' +
  'nothing anything everything something except weakest worst weaker worse strongest').split(' '));
/** A note that SETS A THING ASIDE (the builder's own word that it stays): never "still" or "remains", which say it is there, not that it was left. */
const DEFER = /out of scope|by (decision|choice)|accepted|not (attempted|pursued|worked)|for this budget|left as\b|no further change|\bleave\b|won'?t fix/i;
/** A clause that says the thing is there AGAIN or is the builder's own worst: the difference survived a round. */
const PERSIST = /\b(still|remains?|again|as before|not yet|weakest|worst)\b/i;
/** A clause that says a thing was DONE: a fix note, not a difference ("heaps replaced by broad billows", "seams removed"). "now" alone is not one: "the sea now reads as stripes" is a difference. */
const FIXED = /\b(fixed|replaced|solved|resolved|closed|done|gone|removed|no longer|added|rebuilt|repainted|repaired|reworked|redone|redrawn|swapped|instead of)\b/i;
/** …unless the same clause says it is not: "not fixed", "still", "not yet". */
const NOT_FIXED = /\b(not|never|still|remains?|yet|barely|hardly|too)\b/i;
/**
 * A clause that reports a state or a value, not something that falls short: "spill unchanged this round", "pool lands
 * on the wall", "glass has 2 tones", "reads well", "key .72" (a thing and its new number). Its words are not counted.
 */
const STATE = /\b(unchanged|same as|ok|okay|fine|good|better|best|works?|lands?|now (has|have)|has \d|raised|lowered|set to|moved to|up to|down to)\b|\breads?(?=\s*(well|fine|now)?\s*(,|$))|^\W*[a-z][a-z -]{2,24}\s+(to\s+)?[.\d][\d.]*\b/i;
/** A note whose last word is its verdict: "… - done", "smoke: fixed" (the thing is closed) or "… - kept" (a state). */
const DONE_END = /(?:^|[-–—:,;]\s*)(done|fixed|solved|resolved|closed|gone)\W*$/i, KEPT_END = /[-–—:,;]\s*(kept|ok|okay|fine|good|holds?)\W*$/i;
/** Words that END the thing a clause is about: what follows says where it is, what it does or what is wrong with it. */
const BOUND = new Set(('of in on at by to from under over above below behind beside between across along through into onto with without against near around ' +
  'past toward towards beneath off per vs than as like is are was were be been being has have had do does did can could will would should may might must ' +
  'that which who where when while because so if then reads read looks look seems seem shows show goes go gets get stays stay sits sit takes take ' +
  'needs need lacks lack makes make gives give says said runs run comes come keeps keep').split(' '));
/** Words a clause may open with before its thing: an article, a count, a "no" or a "still". */
const LEAD = new Set('a an the its their his her this these those each every one two three some any all both no not still now too only just missing few little more less'.split(' '));
/** Qualities: never the thing itself, and no neighbour that tells two things apart ("a small drift", "the fore drift"). */
const QUAL = new Set('small large big tiny little wide narrow tall short long thin thick flat soft hard dark pale light bright dim warm cool cold hot faint weak strong plain empty bare same whole new old near far fore mid left right top main first last lit unlit'.split(' '));

/**
 * A note cut into clauses, each a DIFFERENCE (something that falls short) or a FIX (something that was done about it).
 * Clauses end at ; . : and at "but" / "though" / "->": "heaps replaced by billows, but the crests are still even" is
 * one fix and one difference.
 * @param {string} text @returns {{ text: string, fix: boolean }[]}
 */
export function noteClauses(text) {
  return String(text).split(/[;.:]\s+|\s+->\s+|\s*\((?=[^)]*\))|\)\s*|,?\s+\b(?:but|though|however|yet)\b\s+/i).map((c) => c.trim()).filter(Boolean)
    .map((c) => ({ text: c, fix: FIXED.test(c) && !NOT_FIXED.test(c) }));
}

/** The key a word is counted under: its first 7 letters, a plural "s" dropped ("drifts" and "drift" are one word). @param {string} w */
const wordKey = (w) => (w.length > 5 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w).slice(0, 7);

/**
 * The THINGS a clause is about: the content words (5+ letters, no stop word) that stand before its first verb or
 * preposition, in each part between commas. "the spill on the snow is cream" is about the spill, not the snow; "legs
 * lost in warm lantern light" is about the legs; "run in front of the shed front" names no thing at all. Each comes
 * with the word that stands directly before it and the one directly after it (`prev`, `next`: "snow drift" is a
 * drift with prev "snow"; "front view" a front with next "view"), which tell two things with one name apart.
 * @param {string} clause lower case @returns {{ word: string, prev: string, next: string }[]}
 */
export function noteThings(clause) {
  /** @type {{ word: string, prev: string, next: string }[]} */ const out = [];
  for (const part of String(clause).split(/,\s*/)) {
    const toks = part.match(/[a-z]+(?:'[a-z]+)?|\d[\d.]*|[+&/]/g) || [];
    /** the words of the thing, in order; '' where an "and" breaks the run @type {string[]} */ const run = [];
    let joined = true;
    for (const raw of toks) {
      const t = raw.replace(/'s?$/, '');
      if (t === 'and' || t === 'or' || /^[+&/]$/.test(t)) { if (run.length) { run.push(''); joined = true; } continue; }
      if (LEAD.has(t) && (joined || !run.length)) continue;
      if (/^\d/.test(t) || BOUND.has(t) || LEAD.has(t)) break;
      run.push(t); joined = false;
      if (run.filter(Boolean).length >= 5) break;
    }
    const near = (/** @type {string | undefined} */ w) => (w && w.length >= 3 && !QUAL.has(w) && !STOP.has(w) ? wordKey(w) : '');
    run.forEach((w, k) => { if (w.length >= 5 && !STOP.has(w) && !QUAL.has(w) && !FIXED.test(w)) out.push({ word: w, prev: near(run[k - 1]), next: near(run[k + 1]) }); });
  }
  return out;
}

/**
 * A thing the notes keep naming and leaving: the biggest difference left is often that one. Counted per THING, never
 * per word:
 *   - only what a clause is ABOUT counts (noteThings): a word after a preposition or a verb is a place or a
 *     description ("stipple on the ground", "in front of", "lands on a drift");
 *   - one name for different things is not one thing: mentions whose neighbouring words differ ("snow drift", "cloud
 *     drift"; "front strip", "shed front") are counted apart;
 *   - a clause that says a thing was done ("replaced by …", "removed", a note that ends "- done", "smoke: done")
 *     names nothing that is left and CLEARS its words: earlier rounds no longer count for them. So does what follows
 *     "->" in a note, the change made ("pool too small -> key .72, lamp 1.35"). A clause that reports a state or a
 *     value (STATE, a note that ends "- kept") is neither: its words are not counted;
 *   - a note of the form "difference -> change" is a thing IN WORK: it counts as a round that named the thing, but
 *     it raises nothing while it is the newest word on it, unless what follows the change says the difference is
 *     still there ("-> more puffs; still the weakest mover").
 * It is raised when the thing is named in 3 or more of the last 8 rounds (in 2 when the note says it survived,
 * "still", "remains", "the weakest", or one of them set it aside, "out of scope", "accepted", "by choice", "leave")
 * AND the newest round with notes names it and leaves it. Notes that no longer name it end it. `defer`: a note set
 * it aside (`text` is then that note, else the newest one that names it). The result is a PROMPT for the builder
 * (nextStep), never a ruling.
 * @param {string} text the LOG @param {number} [upTo] only rounds below this number
 * @returns {{ word: string, rounds: number[], text: string, defer: boolean } | null}
 */
export function repeatedDiff(text, upTo = Infinity) {
  const secs = splitRounds(text).filter((r) => r.round < upTo).slice(-8);
  /** @typedef {{ round: number, word: string, prev: string, next: string, left: boolean, persist: boolean, defer: boolean, text: string }} Mention */
  /** @type {Map<string, Mention[]>} */ const seen = new Map();
  let lastNoted = -1;
  for (const r of secs) {
    for (const raw of r.body.split('\n')) {
      const it = itemOf(raw);
      if (!it || OPEN.test(it.text) || !it.text.trim()) continue;
      lastNoted = Math.max(lastNoted, r.round);
      const plain = it.text.toLowerCase().replace(/\[[a-z]+\]|\blever:?\s*[\w-]+|\(?[a-z]+\.md[^),;]*\)?/g, ' ').replace(/\b(nothing|anything|none|all) but\b/g, '$1 except');
      const [head, ...tail] = plain.split(/\s*->\s*/);
      const tails = tail.flatMap((t) => noteClauses(t)), back = tails.filter((c) => PERSIST.test(c.text));
      const done = DONE_END.test(plain), kept = !done && KEPT_END.test(plain);
      // what was done clears its words: a fix clause, the change after "->", every word of a note that ends "done"
      const heads = noteClauses(head), labelled = heads.length > 1 && /^[^:;.,()]{2,40}:\s/.test(head.trim());
      /** @type {{ text: string, fix: boolean, as: { text: string, fix: boolean } }[]} */
      // a label ("smoke: …") is judged by what follows it, unless it carries its own verdict ("tower fixed: …")
      const cls = heads.map((c, k) => ({ ...c, as: labelled && k === 0 && !c.fix && !STATE.test(c.text) ? heads[1] : c }));
      for (const c of [...cls.filter((c) => done || c.as.fix), ...tails.filter((c) => !PERSIST.test(c.text))]) for (const w of c.text.match(/[a-z]{5,}/g) || []) seen.delete(wordKey(w));
      if (done || kept) continue;
      // what is left: the things of every difference clause, and of an "it is still …" that follows the change
      const worked = tail.length > 0 && !back.length;
      const diffs = [...cls.filter((c) => !c.as.fix && !(STATE.test(c.as.text) && !NOT_FIXED.test(c.as.text))).map((c) => ({ text: c.text, persist: PERSIST.test(c.as.text) || back.length > 0 })),
        ...back.map((c) => ({ text: c.text, persist: true }))];
      for (const d of diffs) for (const th of noteThings(d.text)) {
        const k = wordKey(th.word), list = seen.get(k) || [];
        list.push({ round: r.round, ...th, left: !worked, persist: d.persist, defer: DEFER.test(plain), text: it.text.trim() });
        seen.set(k, list);
      }
    }
  }
  let best = null, bestScore = -1;
  for (const ms of seen.values()) {
    // every set of mentions that can be ONE thing: the neighbours that are named agree
    const prevs = [...new Set(ms.map((m) => m.prev).filter(Boolean))], nexts = [...new Set(ms.map((m) => m.next).filter(Boolean))];
    for (const p of prevs.length ? prevs : ['']) for (const q of nexts.length ? nexts : ['']) {
      const g = ms.filter((m) => (!m.prev || m.prev === p) && (!m.next || m.next === q));
      const rounds = [...new Set(g.map((m) => m.round))].sort((a, b) => a - b), n = rounds.length;
      const now = g.filter((m) => m.round === lastNoted && m.left), set = g.filter((m) => m.defer);
      if (!now.length || n < 2 || (n < 3 && !set.length && !now.some((m) => m.persist))) continue;
      const score = n + (set.length ? 2 : 0) + (now.some((m) => m.persist) ? 1 : 0);
      if (score > bestScore) { bestScore = score; best = { word: now[0].word, rounds, text: (set.length ? set[set.length - 1] : now[now.length - 1]).text, defer: set.length > 0 }; }
    }
  }
  return best;
}

// ---------------------------------------------------------------- capture facts

/**
 * Where a project's recordings and their facts files are looked for (each two folders deep): the delivery folders,
 * shots/ and clips/. The guidance writes the working seam check to shots/ or clips/ and the deliverable to out/.
 */
export const CAPTURE_DIRS = Object.freeze(['out', 'shots', 'clips', 'deliver', 'dist']);

/**
 * The longest recording measured in this project: record.mjs writes <out>.json facts with captureMs (twice: × 2);
 * a file with estimateMs (a projected capture) counts too. Looks in CAPTURE_DIRS (two folders deep).
 * `seam`: the seam verdict of the newest facts file that has one (record --motion / --check).
 * @param {string} cwd @returns {{ sec: number, file: string, frames: number, estimate: boolean, seam: { verdict: string, why: string, file: string, check?: boolean, game?: boolean, mtime?: number } | null } | null}
 *   seam.check: the facts came from --check; seam.game: from --game (no seam verdict asked); seam.mtime: the file's time (seamWarning)
 */
export function captureFacts(cwd) {
  /** @type {{ sec: number, file: string, frames: number, estimate: boolean, seam: any } | null} */ let best = null;
  let seam = null, seamT = -1;
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 2 && e.name !== 'rounds' && !e.name.startsWith('.')) walk(p, depth + 1); continue; }
      if (!e.name.endsWith('.json') || e.name === 'round.json') continue;
      try {
        if (fs.statSync(p).size > 4e6) continue;
        const j = JSON.parse(fs.readFileSync(p, 'utf8'));
        const sv = j && j.motion && j.motion.seam;
        if (sv && sv.verdict) { const t = fs.statSync(p).mtimeMs; if (t > seamT) { seamT = t; seam = { verdict: String(sv.verdict), why: String(sv.why || ''), file: p, check: !!j.check, game: !!j.motion.game, mtime: t }; } }
        const ms = j && (j.captureMs > 0 ? j.captureMs : j.estimateMs > 0 ? j.estimateMs : 0);   // a run, or a dry estimate
        if (!(ms > 0 && j.frames > 0)) continue;
        const sec = (ms / 1000) * (j.twice ? 2 : 1);
        if (!best || sec > best.sec) best = { sec, file: p, frames: j.frames, estimate: !(j.captureMs > 0), seam: null };
      } catch { /* not a facts file */ }
    }
  };
  for (const sub of CAPTURE_DIRS) walk(path.join(cwd, sub), 0);
  if (best) best.seam = seam;
  return best;
}

/**
 * The motion-measured look items of the newest recording that has any: record.mjs writes `look: [{ id, ok, measure }]`
 * at the top of its facts file (cadence, whole-px, the mover part of reads-at-1x), and `unverified: [{ id, why,
 * figures? }]` for what no measure looked at (no row of boxes() names a mover; a figure of the plan has no row). null
 * without one. `stale`: the file is older than the code, so it judged an earlier build (a stale pass proves nothing; a
 * stale fail stays open until the check is run again). An unverified item comes back as a row `{ id, ok: true,
 * measure: why, unverified: true, figures }`: no pass and no fail (lookList).
 * @param {string} cwd @param {number} [code] the newest code file's mtime (ms; codeTime)
 * @returns {{ rows: { id: string, ok: boolean, measure: string, stale: boolean, unverified?: boolean, figures?: string[] }[], file: string, stale: boolean } | null}
 */
export function captureLook(cwd, code = 0) {
  /** @type {{ rows: any[], file: string, t: number } | null} */ let best = null;
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 2 && e.name !== 'rounds' && !e.name.startsWith('.')) walk(p, depth + 1); continue; }
      if (!e.name.endsWith('.json') || e.name === 'round.json') continue;
      try {
        const st = fs.statSync(p);
        if (st.size > 4e6 || (best && st.mtimeMs <= best.t)) continue;
        const j = JSON.parse(fs.readFileSync(p, 'utf8'));
        const un = j && Array.isArray(j.unverified) ? j.unverified.filter((/** @type {any} */ u) => u && u.why).map((/** @type {any} */ u) => ({ id: u.id, ok: true, measure: u.why, unverified: true, figures: Array.isArray(u.figures) ? u.figures.map(String) : [] })) : [];
        if (j && ((Array.isArray(j.look) && j.look.length) || un.length)) best = { rows: [...(Array.isArray(j.look) ? j.look : []), ...un], file: p, t: st.mtimeMs };
      } catch { /* not a facts file */ }
    }
  };
  for (const sub of CAPTURE_DIRS) walk(path.join(cwd, sub), 0);
  if (!best) return null;
  const stale = code > 0 && best.t < code;
  return { file: best.file, stale, rows: best.rows.filter((r) => r && Object.hasOwn(LOOK, String(r.id))).map((r) => ({ id: String(r.id), ok: !!r.ok, measure: String(r.measure ?? ''), stale, ...(r.unverified ? { unverified: true, figures: r.figures } : {}) })) };
}

/**
 * Is there a capture in out/ newer than the newest code? true / false, or null without a capture.
 * Code: .js .mjs .html .css files of the project, outside engine/, the capture folders (CAPTURE_DIRS), approved/,
 * ref/, refs/.
 * @param {string} cwd
 */
export function captureFresh(cwd) {
  let media = 0, code = 0;
  try {
    for (const f of fs.readdirSync(path.join(cwd, 'out'))) if (/\.(mp4|gif|png|webm|wav)$/i.test(f)) media = Math.max(media, fs.statSync(path.join(cwd, 'out', f)).mtimeMs);
  } catch { return null; }
  if (!media) return null;
  const skip = new Set(['engine', ...CAPTURE_DIRS, 'approved', 'ref', 'refs', 'node_modules']);
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 3 && !skip.has(e.name)) walk(p, depth + 1); }
      else if (/\.(m?js|html|css)$/.test(e.name)) code = Math.max(code, fs.statSync(p).mtimeMs);
    }
  };
  walk(cwd, 0);
  return media > code;
}

/**
 * True when an image is a photo or painting rather than pixel art: more than 2048 colours at its native px.
 * @param {{ width: number, height: number, data: Uint8Array }} img
 */
export function isPhotoLike(img) {
  const seen = new Set(), d = img.data;
  for (let i = 0; i < d.length; i += 4) { seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); if (seen.size > 2048) return true; }
  return false;
}

/**
 * The SEAM warning of the last loop check (record.mjs --motion / --check facts), or ''. A seam is a loop's business:
 * a game, a still, a UI screen or a character sheet has no loop point, so an old --check file never warns there; a
 * film only when the facts came from --check (someone asked for the loop check). A check older than the code is said
 * to be stale: it judged another build.
 * @param {string} kind the deliverable (kindOf) @param {{ verdict: string, why: string, file: string, check?: boolean, game?: boolean, mtime?: number } | null | undefined} seam
 * @param {{ cwd?: string, codeTime?: number | null }} [o] codeTime: the newest code file's mtime (ms)
 */
export function seamWarning(kind, seam, o = {}) {
  if (!seam || seam.verdict === 'OK' || seam.game) return '';
  if (kind !== 'loop' && !(kind === 'film' && seam.check)) return '';
  const stale = o.codeTime && seam.mtime && seam.mtime < o.codeTime;
  return `the last loop check says SEAM ${seam.verdict} (${o.cwd ? path.relative(o.cwd, seam.file) : seam.file}${stale ? '; OLDER than the code: it judged an earlier build, run record.mjs --check again' : ''}): ${seam.why.slice(0, 200)}`;
}

/** The newest mtime (ms) of the project's code (.js .mjs .html .css outside engine/, the capture folders …), 0 without any. @param {string} cwd */
export function codeTime(cwd) {
  let code = 0;
  const skip = new Set(['engine', ...CAPTURE_DIRS, 'approved', 'ref', 'refs', 'node_modules']);
  const walk = (/** @type {string} */ d, /** @type {number} */ depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 3 && !skip.has(e.name)) walk(p, depth + 1); }
      else if (/\.(m?js|html|css)$/.test(e.name)) code = Math.max(code, fs.statSync(p).mtimeMs);
    }
  };
  walk(cwd, 0);
  return code;
}

/**
 * Is this clock a REWORK of something already complete? Why, or null: a round, a COMPLETE mark or a capture in out/
 * that is older than the clock's start. Then the build phase is over at minute 0: NEXT names levers from the first
 * round, and --complete is never "early".
 * @param {{ cwd: string, roundsDir: string, start: number, logText?: string }} o start: the clock's start, epoch seconds
 */
export function reworkReason(o) {
  let rounds = 0;
  try {
    for (const e of fs.readdirSync(o.roundsDir)) {
      if (!/^r\d+$/.test(e)) continue;
      const j = readJson(path.join(o.roundsDir, e, 'round.json'));
      if (j && Number(j.at) > 0 && Number(j.at) < o.start) rounds++;
    }
  } catch { /* no rounds yet */ }
  if (rounds >= 3) return `${rounds} rounds were run before this clock started`;
  try {
    const out = path.join(o.cwd, 'out');
    for (const f of fs.readdirSync(out)) if (/\.(mp4|gif|png|webm)$/i.test(f) && fs.statSync(path.join(out, f)).mtimeMs / 1000 < o.start) return `out/${f} is older than this clock`;
  } catch { /* no out/ */ }
  return null;
}

/**
 * The page's figure rows (__px.figures(): the lit-frame check with exact masks) made safe to print and count. The
 * page contract sends a NaN as the string "NaN" (an actor off screen has no px, so its sep and luma are NaN): every
 * number is read with numOf, and a figure with no px in the frame is marked `off` (not judged, not counted as failing).
 * @param {any[] | null | undefined} list @param {{ width: number, height: number }} [frame] @param {any[]} [boxes] boxes() rows (view px), to tell "off screen"
 * @returns {{ name: string, ok: boolean, off: boolean, problems: string[], edge: number, sep: number, range: number, px: number, parts?: Record<string, any> }[]}
 */
export function figureRows(list, frame, boxes = []) {
  if (!Array.isArray(list)) return [];
  return list.filter((f) => f && typeof f === 'object').map((f) => {
    const px = numOf(f.px), b = boxes.find((x) => x && x.name === f.name);
    const outside = !!(b && frame && ((b.vx ?? b.x) + b.w <= 0 || (b.vy ?? b.y) + b.h <= 0 || (b.vx ?? b.x) >= frame.width || (b.vy ?? b.y) >= frame.height));
    const off = outside || px === 0;
    const problems = off ? [] : Array.isArray(f.problems) ? f.problems.map(String) : [];
    // the head as the row measured it (headLost): a figure the page passed does not read with its face gone
    const head = off ? '' : headLost(f, problems);
    if (head) problems.push(head);
    return { ...f, name: String(f.name ?? '?'), ok: off ? true : !!f.ok && !head, off, problems,
      edge: numOf(f.edge), sep: numOf(f.sep), range: numOf(f.range), px: Number.isFinite(px) ? px : 0 };
  });
}

/**
 * When a head with a face does not read, by the numbers of the page's figure row (anim/readable.js LitReport; starting
 * values): its part group spans under `range` in luma (hair, skin and eye are one value under this light), no eye
 * mark stands `mark` under lighter px round it, and the skin round the face's strongest mark is under `skin` of the
 * head's px (the skin is hidden or took the tone of what is round it). All three at once: a small face that reads
 * fails none or one of them. Heads under `px` px are not judged (no face fits), nor a figure seen from behind (no face
 * mask: faceSkin is NaN), nor a head that does not stand off what is round it (`parts.head.ok` false: covered by a
 * nearer thing or lost against its ground, which the part rows name).
 */
export const HEAD_READ = Object.freeze({ range: 0.1, mark: 0.15, skin: 0.25, px: 24 });

/** What cures a head that does not read (headLost), as the FIGURES warning says it. */
const FACE_FIX = 'a shallower hair cap or a larger head (head 0.3 or more), a face patch with an eye (createBiped face: true), and the skin mixed with the light that reaches it in the palette so it keeps its own tone';
const HEAD_CURE = `A head of one value with no eye mark is a blob: ${FACE_FIX}`;
const FACE_CURE = `A face reads by an eye mark half the skin's value under it, and by hair or headwear of another value than the skin over it: ${FACE_FIX}`;

/**
 * Why the head of a figure row does not read, or '' (HEAD_READ): judged from `parts.head.range`, `headMark` and
 * `faceSkin` of a row checked with exact masks. Nothing is added to a row that already names its face or head.
 * @param {any} f one row of the page's figures() hook @param {string[]} [problems] the row's own problems
 * @returns {string} "head: one value under this light (spans 0.00), no eye mark, 16 of its 256 px face skin: the face is lost" (the span is p90 − p10 luma;
 *   under figureLine's length, so the line prints it whole)
 */
export function headLost(f, problems = []) {
  const T = HEAD_READ, hd = f && f.parts && typeof f.parts === 'object' ? f.parts.head : null;
  if (!hd || problems.some((p) => /^(face|head)\b/.test(p))) return '';
  const range = numOf(hd.range), hpx = numOf(hd.px), mark = numOf(f.headMark), skin = numOf(f.faceSkin);
  if (!(hpx >= T.px) || !Number.isFinite(range) || !Number.isFinite(skin) || !Number.isFinite(mark)) return '';
  // a head that does not stand off what is round it is covered or lost against its ground: another fault (the part rows)
  if (hd.ok === false) return '';
  if (!(range < T.range && mark < T.mark && skin < T.skin * hpx)) return '';
  return `head: one value under this light (spans ${range.toFixed(2)}), no eye mark, ${Math.round(skin)} of its ${Math.round(hpx)} px face skin: the face is lost`;
}

/**
 * The advice the page's figure rows carry beside their problems (`notes`: it fails no figure, e.g. a side part drawn
 * without fig.solid), one line per distinct note with the figures it was said of, four lines at most.
 * @param {any[]} figs figureRows() @returns {string[]}
 */
export function figureAdviceLines(figs) {
  /** @type {Map<string, string[]>} */ const by = new Map();
  for (const f of figs) if (f && !f.off && Array.isArray(f.notes)) for (const n of f.notes) { const t = String(n).replace(/\s+/g, ' ').trim(); if (t) by.set(t, [...(by.get(t) || []), String(f.name)]); }
  return [...by].slice(0, 4).map(([t, names]) => `note (${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}): ${t}`);
}

/** The length up to which a figure line prints one problem: the lit check's lines end with their cure, and fit. */
export const FIGURE_SAY = 260;

/**
 * One printed line for a figure row: "hero: reads (edge 90 %, sep 0.23)", "keeper: off screen (not judged)". A row
 * checked with exact masks also shows the value span of each part group under this light (p90 − p10 luma inside it:
 * "spans head 0.40 · body 0.24 · legs 0.04"; a group near 0 is one tone). Only the head's span is judged (headLost):
 * small dark legs read at one tone. A problem is printed with its cure, up to FIGURE_SAY characters.
 * @param {ReturnType<typeof figureRows>[number]} f
 */
export function figureLine(f) {
  if (f.off) return `${f.name}: off screen (not judged)`;
  const spans = f.parts && typeof f.parts === 'object' ? Object.keys(f.parts).filter((g) => Number.isFinite(numOf(f.parts[g].range))).map((g) => `${g} ${numOf(f.parts[g].range).toFixed(2)}`).join(' · ') : '';
  const nums = [Number.isFinite(f.edge) ? `edge ${Math.round(100 * f.edge)} %` : '', Number.isFinite(f.sep) ? `sep ${f.sep.toFixed(2)}` : '', spans ? `spans ${spans}` : ''].filter(Boolean).join(', ');
  const say = (/** @type {string} */ p) => { const t = String(p).replace(/\s+/g, ' ').trim(); return t.length > FIGURE_SAY ? `${t.slice(0, FIGURE_SAY - 1)}…` : t; };
  return `${f.name}: ${f.ok ? 'reads' : f.problems.map(say).join(' · ') || 'fails the lit check'}${nums ? ` (${nums})` : ''}`;
}

/**
 * Next round number: one past the highest round folder that holds its round.json. A run that failed before it wrote
 * one (the page threw, an image did not decode) made no round: its number is used again and nothing asks for its notes.
 * @param {string} dir
 */
export function nextRound(dir) {
  if (!fs.existsSync(dir)) return 1;
  let n = 0;
  for (const e of fs.readdirSync(dir)) { const m = /^r(\d+)$/.exec(e); if (m && fs.existsSync(path.join(dir, e, 'round.json'))) n = Math.max(n, Number(m[1])); }
  return n + 1;
}

// ---------------------------------------------------------------- the look list, what is open, the hand-over

/**
 * What the LOG says about the look list: the last TICK or UNTICK line of each id ("TICK sky-built (min 22/45): the
 * albedo view shows six tones", "TICK own-shadow n/a (min 22/45): no caster", "UNTICK lone-px: …").
 * @param {string} text the LOG @returns {Map<string, { na: boolean, why: string }>}
 */
export function tickLog(text) {
  /** @type {Map<string, { na: boolean, why: string }>} */ const out = new Map();
  for (const m of String(text).matchAll(/^(TICK|UNTICK) ([\w-]+)( n\/a)?[^:\n]*:?[ \t]*(.*)$/gm)) {
    if (m[1] === 'UNTICK') out.delete(m[2]); else out.set(m[2], { na: !!m[3], why: m[4].trim() });
  }
  return out;
}

/** "2.6 % (limit 1 %)" as it stands inside brackets: "2.6 %, limit 1 %". @param {string} measure */
const flatMeasure = (measure) => String(measure).replace(/\s*\(([^)]*)\)/g, ', $1').trim();

/**
 * The look list of a deliverable (ROUTES[kind].look, lib/routes.mjs) with the state of every item:
 *   'fail'    a measure of this round fails it: open, whatever was ticked (a measured item cannot be ticked while failing)
 *   'ticked'  the builder showed it (round.mjs --tick <id> "what shows it"); 'na': does not apply (--tick <id> --na "why")
 *   'ok'      a measure of this round passes it and it needs no tick (a stale measure does not count)
 *   'open'    not ticked
 * A row marked `unverified` (the recording says no measure looked at the item's movers) is no pass and no fail: its
 * reason is the item's `note`. When it names figures of the plan that have no row of boxes(), there IS a mover that
 * nothing measured, so the item is 'open' whatever was ticked (`held`), until a recording has the row.
 * @param {{ kind: string, rows?: { id: string, ok: boolean, measure: string, stale?: boolean, unverified?: boolean, figures?: string[] }[] | null, ticks?: Map<string, { na: boolean, why: string }> | null }} o
 *   rows: the measured items of the round (lookChecks, the recording's facts, the page's figure rows)
 * @returns {{ id: string, state: 'fail' | 'ticked' | 'na' | 'ok' | 'open', measure: string, why: string, text: string, short: string, ref: string, measured: boolean, note: string, held: boolean }[]}
 */
export function lookList(o) {
  const route = Object.hasOwn(ROUTES, o.kind) ? ROUTES[/** @type {keyof typeof ROUTES} */ (o.kind)] : ROUTES.still;
  const rows = o.rows || [], ticks = o.ticks || new Map();
  return route.look.map((id) => {
    const mine = rows.filter((r) => r.id === id && !r.unverified), bad = mine.filter((r) => !r.ok), tick = ticks.get(id), ref = `ref.mjs ${LOOK[id].ref}`;
    const un = rows.find((r) => r.id === id && r.unverified && !r.stale), figs = un && Array.isArray(un.figures) ? un.figures : [];
    const base = { id, ref, measured: LOOK[id].measured, note: un ? un.measure : '', held: false };
    if (bad.length) {
      const measure = `${bad[0].measure}${bad.length > 1 ? ` (and ${bad.length - 1} more)` : ''}`, old = bad.every((r) => r.stale) ? ' [measured on an earlier build: run the check again]' : '';
      return { ...base, state: /** @type {const} */ ('fail'), measure, why: '', text: `${lookLine(id, measure)}${old}`, short: `${id} ${flatMeasure(bad[0].measure)}` };
    }
    if (figs.length) {
      const names = `${figs.slice(0, 4).join(', ')}${figs.length > 4 ? ` and ${figs.length - 4} more` : ''}`;
      return { ...base, held: true, state: /** @type {const} */ ('open'), measure: '', why: '', short: `${id} not measured for ${names}`,
        text: `look ${id}: the plan's figure(s) ${names} have no row of boxes(), so the last recording measured no mover for them and a tick does not close this: return a row named as the plan's shape for each, then record again` };
    }
    if (tick) return { ...base, state: tick.na ? /** @type {const} */ ('na') : /** @type {const} */ ('ticked'), measure: mine[0]?.measure ?? '', why: tick.why, text: '', short: '' };
    const good = mine.find((r) => r.ok && !r.stale);
    if (good) return { ...base, state: /** @type {const} */ ('ok'), measure: good.measure, why: '', text: '', short: '' };
    return { ...base, state: /** @type {const} */ ('open'), measure: '', why: '', text: `look ${id}: not ticked`, short: `${id} not ticked` };
  });
}

/** The lever a failing look item belongs to (its gap moves that lever up); '' when no one lever moves it. @param {{ id: string, measure?: string }} r */
export function lookLever(r) {
  switch (r.id) {
    case 'two-values': case 'headroom': case 'lamp-ramps': case 'own-shadow': case 'mirror-strip': return 'light';
    case 'plane-shares': return /near|sliver|fore/i.test(r.measure || '') ? 'framing' : 'plain';
    case 'sky-built': case 'ground-face': case 'lone-px': return '';
    case 'cadence': return 'motion';
    case 'whole-px': return 'timing';
    case 'opening-view': case 'walks-through': return 'level';
    case 'view-drawn': case 'side-parts': case 'floor': return 'views';
    default: return 'figures';
  }
}

/** The open items the light lever moves that a round measures on the frame: flat light, a flat plane, a failing two-values item. */
const LIGHT_FAULT = new Set(['flat-light', 'flat-plane', 'two-values']);

/**
 * How much of the frame (%) the masses of a failing two-values item hold: the largest of the masses its measure names
 * ("the far plane (centre, 12 % of the frame)": 12; "one area of the play plane, 12.8 % of the frame at …": 12.8;
 * "region shed": that region's box inside the view, from the plan's region rows), or LOOK_LIMITS.mass, the least a
 * mass holds, when none is told. What the measure only notes (a plane too small to judge, a mass not read) and the
 * limits it quotes are not sizes of a fault.
 * @param {string} measure the look row's measure @param {{ name: string, box?: number[] }[] | null} [regions] the round's region rows (box in scene fractions)
 * @param {number[] | null} [view] the part of the scene the frame shows, in scene fractions
 */
export function twoValuesShare(measure, regions = null, view = null) {
  const v = Array.isArray(view) && view.length === 4 && view[2] > 0 && view[3] > 0 ? view : [0, 0, 1, 1];
  let best = 0;
  for (const part of String(measure).split('; ')) {
    if (/^(not judged|too small to judge|the play plane's largest flat area was not read)\b/.test(part)) break;
    const pc = /\((?:[a-z-]+|all of it), (\d+(?:\.\d+)?) % of the frame\)/.exec(part) || /^one area of the [\w ]+, (\d+(?:\.\d+)?) % of the frame\b/.exec(part);
    const rg = /^(?:and )?region (.+?): (?:its light spans [\d.]+ stops|[\d.]+ stops|\d+ % of it sits at one light value)/.exec(part);
    if (pc) best = Math.max(best, Number(pc[1]));
    else if (rg) {
      const r = (regions || []).find((x) => x && x.name === rg[1]), b = r && Array.isArray(r.box) && r.box.length === 4 ? r.box : null;
      if (b) best = Math.max(best, (100 * Math.max(0, Math.min(b[0] + b[2], v[0] + v[2]) - Math.max(b[0], v[0])) * Math.max(0, Math.min(b[1] + b[3], v[1] + v[3]) - Math.max(b[1], v[1]))) / (v[2] * v[3]));
    }
  }
  return best > 0 ? +best.toFixed(2) : LOOK_LIMITS.mass;
}

/**
 * How much of the frame (%) each open fault of the light and of the figures holds, by the id it is open under: what
 * decides which of them is worked first (openList). 'flat-light': the play band the range was read on; 'flat-plane':
 * the largest plane with a normals hint; 'two-values': twoValuesShare of the failing item; 'figures': the px of the
 * figures that fail the lit check (their box when the px are not told). An id with nothing open has no entry.
 * @param {{ pixels: number, light?: { n?: number } | null, flatLight?: boolean, planes?: { name: string, share: number }[] | null,
 *   hints?: { id: string, plane: string }[] | null, look?: { id: string, state: string, measure?: string }[] | null,
 *   figures?: { px?: number, w?: number, h?: number }[] | null, regions?: { name: string, box?: number[] }[] | null, view?: number[] | null }} o
 *   pixels: the frame's px; flatLight: the flat-light warning is raised; hints: the plane hints that gate (id 'normals');
 *   figures: the failing figures only
 * @returns {Record<string, number>}
 */
export function faultShares(o) {
  /** @type {Record<string, number>} */ const out = {};
  const N = Math.max(1, o.pixels || 0), put = (/** @type {string} */ id, /** @type {number} */ v) => { if (Number.isFinite(v) && v > 0) out[id] = +Math.max(out[id] || 0, Math.min(100, v)).toFixed(2); };
  if (o.flatLight && o.light && Number(o.light.n) > 0) put('flat-light', (100 * Number(o.light.n)) / N);
  for (const h of o.hints || []) if (h.id === 'normals') { const p = (o.planes || []).find((x) => x.name === h.plane); if (p) put('flat-plane', p.share); }
  const tv = (o.look || []).find((it) => it.id === 'two-values' && it.state === 'fail');
  if (tv) put('two-values', twoValuesShare(tv.measure || '', o.regions, o.view));
  let fpx = 0;
  for (const f of o.figures || []) fpx += Number(f.px) > 0 ? Number(f.px) : Number(f.w) > 0 && Number(f.h) > 0 ? Number(f.w) * Number(f.h) : 0;
  if (fpx > 0) put('figures', (100 * fpx) / N);
  return out;
}

/**
 * The gating warnings and the measured look items that fail, in the order they are worked: the gating warnings as
 * raised, then the failing look items, with one rule between the faults of the light (LIGHT_FAULT) and figures that
 * fail the lit check: the one that holds more of the frame comes first (`shares`: faultShares). So a failing
 * two-values item does not wait behind a figure a hundredth of its size, and a figure that fills the frame is not
 * sent behind a thin flat plane. With no share told for one of the two the order stays as raised.
 * @template {{ id: string }} G @template {{ id: string, state: string }} L
 * @param {G[]} gating @param {L[]} look lookList() of the round @param {Record<string, number> | null} [shares]
 * @returns {(G | L)[]}
 */
export function workOrder(gating, look, shares = null) {
  /** @type {(G | L)[]} */ const out = [...gating, ...look.filter((it) => it.state === 'fail')];
  const iF = out.findIndex((it) => it.id === 'figures' && !('state' in it)), sh = shares || {};
  const faults = out.filter((it) => LIGHT_FAULT.has(it.id) && Number.isFinite(sh[it.id]));
  if (iF < 0 || !faults.length || !Number.isFinite(sh.figures)) return out;
  const fig = out[iF], big = Math.max(...faults.map((it) => sh[it.id]));
  const rest = out.filter((it) => it !== fig);
  if (big >= sh.figures) {
    // every fault of the light that is larger than the figures goes before them: the ones raised later move up
    const up = rest.filter((it, i) => i >= iF && LIGHT_FAULT.has(it.id) && sh[it.id] >= sh.figures), keep = rest.filter((it) => !up.includes(it));
    keep.splice(iF, 0, ...up, fig);
    return keep;
  }
  // the figures hold more of the frame than any fault of the light: they go before the first of those
  const at = rest.findIndex((it) => LIGHT_FAULT.has(it.id));
  rest.splice(at < 0 ? iF : Math.min(at, iF), 0, fig);
  return rest;
}

/** The lever a worked item belongs to, or ''. @param {{ id: string, state?: string, measure?: string }} it */
const leverOf = (it) => ('state' in it && it.state !== undefined ? lookLever(it)
  : it.id === 'flat-light' || it.id === 'flat-plane' || it.id === 'light-in-solid' ? 'light' : it.id === 'figures' ? 'figures' : '');

/**
 * The lever that moves the first open item of a round, or '': flat light, a flat plane and a light inside a solid are
 * the light lever's, figures that fail the exact-mask check the figures lever's, a measured look item that fails its
 * own (lookLever). The page, the seam, the palette, DECISIONS.md and a look item not ticked belong to no one lever.
 * The first item is the first of workOrder(): between a fault of the light and failing figures the larger on the frame.
 * @param {{ id: string }[]} gating the warnings that gate, in order @param {{ id: string, state: string, measure?: string }[]} look lookList() of the round
 * @param {Record<string, number> | null} [shares] faultShares() of the round
 */
export function leadLever(gating, look, shares = null) {
  const first = workOrder(gating, look, shares)[0];
  return first ? leverOf(first) : '';
}

/**
 * What is open after a round, in the order it is worked: the warnings that gate (page errors, a seam, a palette over
 * 256, a light inside a solid, DECISIONS.md still the template, figures that fail the exact-mask check, flat light
 * and a flat plane on a scene, every measured look item that fails), then the look items not ticked, then the
 * lever's own gap when a number of this round holds it open. Warnings printed with "[advice]" are never in it.
 * Between a fault of the light and failing figures the one that holds more of the frame comes first (workOrder).
 * @param {{ gating?: { id: string, text: string, ref?: string, short?: string }[], look?: ReturnType<typeof lookList>,
 *   lever?: { id?: string, ref: string } | null, gaps?: Record<string, { gap: number, text: string, region?: string }> | null,
 *   shares?: Record<string, number> | null }} o
 * @returns {{ id: string, text: string, ref: string, short: string }[]}
 */
export function openList(o) {
  const cut = (/** @type {string} */ t) => (t.length > 64 ? `${t.slice(0, 63)}…` : t);
  const look = o.look || [];
  /** @type {{ id: string, text: string, ref: string, short: string }[]} */
  const out = workOrder(o.gating || [], look, o.shares).map((/** @type {any} */ g) => ({ id: g.id, text: g.text, ref: g.ref || '', short: g.short || cut(g.text) }));
  for (const it of look) if (it.state === 'open') out.push({ id: it.id, text: it.text, ref: it.ref, short: it.short });
  const g = o.lever && o.lever.id && o.gaps ? o.gaps[o.lever.id] : null;
  if (o.lever && g && g.gap > 0) out.push({ id: `lever:${o.lever.id}`, text: `${g.text}${g.region ? ` — ${g.region}` : ''}`, ref: o.lever.ref, short: cut(`lever ${o.lever.id}: ${g.text}`) });
  return out;
}

/**
 * What stands open beside open item 1 when the order between a fault of the light and failing figures was decided
 * (workOrder), as the DO line says it after "Beside it, ": "item 3 is open: FIGURES — 1 of 1 figure(s) fail …; item 1
 * leads because its fault holds 21 % of the frame, that one 0.6 %". '' when item 1 is neither, or the other kind is
 * not open.
 * @param {{ id: string, text: string }[]} open openList() @param {Record<string, number> | null} [shares] faultShares()
 */
export function openBeside(open, shares = null) {
  const first = open[0], measured = (/** @type {{ id: string, text: string }} */ it) => !it.text.startsWith('look ');
  if (!first || !measured(first)) return '';
  const i = first.id === 'figures' ? open.findIndex((it) => LIGHT_FAULT.has(it.id) && measured(it)) : LIGHT_FAULT.has(first.id) ? open.findIndex((it) => it.id === 'figures') : -1;
  if (i < 1) return '';
  const other = open[i], sh = shares || {}, a = sh[first.id], b = sh[other.id];
  const head = other.text.split('. ')[0], said = head.length > 170 ? `${head.slice(0, 169)}…` : head;
  const pc = (/** @type {number} */ v) => `${v >= 10 ? v.toFixed(0) : v.toFixed(1)} %`;
  return `item ${i + 1} is open: ${said}${Number.isFinite(a) && Number.isFinite(b) ? `; item 1 leads because its fault holds ${pc(a)} of the frame, that one ${pc(b)}` : ''}`;
}

/**
 * One open item as a numbered row prints it, always "<id>: <text> → <ref>": every row opens with its id and ends with
 * the reference to read. A look item not ticked keeps its own form ("look <id>: not ticked → <ref>", the id is in it)
 * and a lever's gap reads "lever <id>: …". The text loses a head that only repeats the id ("FLAT PLANE — ", "lone-px — ",
 * "flat light: ") and a closing "(<ref>)", so neither is said twice. A row with no ref ends without the arrow.
 * @param {{ id: string, text: string, ref: string }} it
 */
export function openRow(it) {
  const id = it.id.replace(/^lever:/, 'lever '), text = String(it.text), ref = it.ref || '';
  const tail = ref ? ` → ${ref}` : '';
  if (text.startsWith('look ')) return `${text}${tail}`;
  const esc = (/** @type {string} */ t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let body = text.replace(new RegExp(`^${esc(it.id).replace(/-/g, '[- ]')}(?: — |: )`, 'i'), '');
  if (ref && body.endsWith(` (${ref})`)) body = body.slice(0, -ref.length - 3);
  return `${id}: ${body}${tail}`;
}

/** How a look item that is not ticked closes: what to look at, then the tick. '' for any other open item. @param {{ id: string, text: string } | undefined} it */
const lookHow = (it) => (it && it.text.startsWith('look ') && Object.hasOwn(LOOK, it.id) ? (it.text.includes('a tick does not close this') ? `${LOOK[it.id].rule}. Name each mover in the scene's boxes(), record again, then run a round` : `${LOOK[it.id].rule}. Look at ${LOOK[it.id].shows}; fix what breaks it, then round.mjs --tick ${it.id} "what shows it"`) : '');

/**
 * The hand-over line: the first line of the notes and of the last message.
 * @param {{ elapsed: number, budget: number, mark: number, open: { short?: string, text: string }[], early?: string | null }} o
 *   elapsed, budget, mark (the capture mark) in minutes; early: the reason given to --handover --early
 */
export function handoverLine(o) {
  const s = shownAt(o.elapsed, o.budget, o.mark), n = o.open.length;
  const names = o.open.slice(0, 6).map((it) => it.short || it.text).join('; ') + (n > 6 ? `; and ${n - 6} more` : '');
  const open = n ? `Open: ${n} (${names}).` : 'Open: none.';
  if (o.early != null && o.elapsed < o.mark) return `Handed over early at min ${s.min} of ${o.budget} (${s.pct} %), NOT DONE. ${open} Reason: ${String(o.early).trim().replace(/[.\s]+$/, '')}.`;
  return `Handed over at min ${s.min} of ${o.budget} (${s.pct} %), ${o.elapsed >= o.budget ? 'OVER BUDGET' : 'CAPTURE NOW'}. ${open}`;
}

/**
 * A notes file written before the hand-over: notes*.md or notes*.txt (any case) in the project folder, out/, deliver/
 * or dist/. The path relative to the project, or null.
 * @param {string} cwd
 */
export function notesFile(cwd) {
  for (const sub of ['', 'out', 'deliver', 'dist']) {
    let names = [];
    try { names = fs.readdirSync(path.join(cwd, sub)).sort(); } catch { continue; }
    const hit = names.find((n) => /^notes\b.*\.(md|txt)$/i.test(n));
    if (hit) return sub ? `${sub}/${hit}` : hit;
  }
  return null;
}

/**
 * The first file that changed after a time: a .js file beside the page or plan.json (what a round judges). Its name
 * relative to the project, or null.
 * @param {string} cwd @param {number} sinceMs
 */
export function changedSince(cwd, sinceMs) {
  let names = [];
  try { names = fs.readdirSync(cwd).sort(); } catch { return null; }
  for (const n of names) {
    if (!/\.js$/.test(n) && n !== 'plan.json') continue;
    try { if (fs.statSync(path.join(cwd, n)).mtimeMs > sinceMs) return n; } catch { /* gone */ }
  }
  return null;
}

/** The route of a deliverable as --start prints it. @param {keyof typeof ROUTES} kind @param {number} budget minutes */
export function routeLines(kind, budget) {
  const R = ROUTES[kind], m = milestones(budget);
  return [
    `ROUTE ${kind}, ${budget} min`,
    `  PLAN           by min ${m.read}: read: ref.mjs --route ${kind}; then the frame spec${R.steps.some((st) => st.id === 'forms') ? ' and the plan' : ''}`,
    `  FIRST VERSION  by min ${m.firstLo}–${m.firstHi}: complete = ${R.complete}; then round.mjs --complete. Steps: ${R.steps.map((st) => `${st.id} (${kb(stepBytes(st).bytes)})`).join(' · ')}`,
    `  LOOK ROUNDS    until min ${m.stop}: round.mjs every ~${m.every} min; NEXT names the open item, the lever and the look list (round.mjs --look)`,
    `  CAPTURE        min ${m.stop}–${budget}: capture once, the checks, then round.mjs --handover: its line is the first line of the notes`,
    `NOT FOR A ${kind}: ${R.na.join('; ')}`,
  ];
}

/**
 * A game with one direction held from the start, run in Node with nobody at the keys (node-run.mjs --hold right
 * --trace): the rows the walks-through look item reads. Resolves null when the page's module is not beside the
 * page, does not run in Node, has no input to hold or reports no x.
 * @param {string} cwd the project folder @param {{ main?: string, ticks?: number, every?: number, timeoutMs?: number }} [o]
 *   main: the module index.html loads (main.js); ticks: how long the direction is held (1800 = 30 s of play)
 * @returns {Promise<{ dir: number, rows: Record<string, any>[] } | null>}
 */
export function gameTrace(cwd, o = {}) {
  const main = path.join(cwd, o.main || 'main.js');
  if (!fs.existsSync(main)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(SKILL_DIR, 'scripts', 'node-run.mjs'), main, '--hold', 'right', '--ticks', String(o.ticks ?? 1800), '--trace', String(o.every ?? 20), '--fields', 'x,vx,camX', '--timeout', '15'],
      { cwd, stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), o.timeoutMs ?? 25000);
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('close', (code) => {
      clearTimeout(timer);
      /** @type {Record<string, any>[]} */ const rows = [];
      for (const line of out.split('\n')) {
        const m = /^tick\s+(\d+)\s+(.*)$/.exec(line.trim());
        if (!m) continue;
        /** @type {Record<string, any>} */ const row = { tick: Number(m[1]) };
        for (const kv of m[2].split(/\s+/)) { const j = kv.indexOf('='); if (j > 0 && Number.isFinite(Number(kv.slice(j + 1)))) row[kv.slice(0, j)] = Number(kv.slice(j + 1)); }
        if (Number.isFinite(row.x)) rows.push(row);
      }
      resolve(code === 0 && rows.length >= 3 ? { dir: 1, rows } : null);
    });
  });
}

/** Where round.mjs runs and where the clock is found: one line, the same in --start and new-project.mjs. */
export const FOLDER_LINE = 'run round.mjs from the project folder (the one with index.html); it finds this clock there or up to two folders above';

// ---------------------------------------------------------------- main

/** The numbers on every round: label, lookStats id, what it measures → the lever that moves it. */
const ROWS = [
  ['flat %', 'flat', 'non-dark px in flat 9×9 areas → plain: a form for the key to model, a pattern in the surface\'s own u, v, a far shape off the haze (surfaces.md)'],
  ['local contrast', 'contrast', 'median 9×9 luma range → material at 2–3 scales, lit forms (surfaces.md, light.md)'],
  ['colours', 'palette', 'distinct colours → mix ramps per light × material (light.md)'],
  ['dark plane %', 'planeDark', 'px with luma < .135 → darker tones in the materials, less ambient; then a near plane in two or three tones'],
  ['mid plane %', 'planeMid', 'px with luma .135 to .36 → half-tones: shade that is neither ink nor lit (cast shade, form tones)'],
  ['light plane %', 'planeLight', 'px with luma ≥ .36 → key strength, pools, emitters'],
  ['luma p50', 'lumP50', 'median luma: the key'],
  ['sat p50', 'satP50', 'median saturation: grade and ramps'],
];

/**
 * The still-camera sample for the motion cover: `seconds` more at the view just shot, in 0.5 s steps. A page posed
 * at a time (`t`: a film or loop moment) is moved by time(); any other page is stepped (step()). The camera the page
 * reports is read at every sample, so a camera that follows something is taken out later (motionCoverage).
 * @param {{ eval: (expr: string, o?: any) => Promise<any>, capture: (view: string, file?: string, scale?: number) => Promise<Uint8Array> }} page
 * @param {string} h the page contract global as an expression (px.mjs H)
 * @param {{ frame: any, seconds: number, t?: number, views?: string[], first?: Record<string, any>, boxes?: boolean }} o
 *   frame: the round's own `final` shot, the first sample; views: debug views to shoot as well at the middle and the
 *   last sample (albedo, sun, light: the key's motion), with `first` = those views as the round already shot them;
 *   boxes: read the actor boxes and states at every sample (figures over the clip)
 * @returns {Promise<{ frames: any[], cams: ({ x: number, y: number } | null)[], mode: 'time' | 'step', views: Record<string, any[]>,
 *   actors: { boxes: any[], states: Record<string, string>, figs: any[] | null }[], camWhy: string[] } | null>} null: the page has neither
 *   step() nor time(). cams: a camera reported as a plain number is x (lib/cam.mjs readCam); camWhy: why a reported
 *   camera could not be read. views[v][k]: the view at sample k or null
 */
export async function stillSample(page, h, o) {
  const can = await page.eval(`(() => { const x = ${h}; return { step: typeof x.step === 'function', time: typeof x.time === 'function' } })()`);
  const byTime = o.t !== undefined && !!can.time;
  if (!byTime && !can.step) return null;
  const readCam = camExpr(h);
  /** @type {string[]} */ const camWhy = [];
  const cam = async () => { const c = camOf(await page.eval(readCam)); if (c.why && !camWhy.includes(c.why)) camWhy.push(c.why); return c.cam; };
  // the actors of each sample: their boxes and, when the scene's inspect() tells, the state each is in
  // (state().<name>.state, state().actors.<name>.state; for the hero or a lone actor also state().hero.state / .hstate / .state)
  const readActors = actorsExpr(h);
  const actorsNow = async () => { const a = await page.eval(readActors); return a && Array.isArray(a.boxes) ? { boxes: a.boxes, states: a.states || {}, figs: Array.isArray(a.figs) ? a.figs : null } : { boxes: [], states: {}, figs: null }; };
  const frames = [o.frame], cams = [await cam()];
  const n = Math.max(2, Math.round(o.seconds * 2)), want = o.views || [], mid = n >> 1;
  /** @type {Record<string, any[]>} */ const views = {};
  for (const v of want) views[v] = [o.first ? o.first[v] ?? null : null];
  /** @type {{ boxes: any[], states: Record<string, string>, figs: any[] | null }[]} */ const actors = o.boxes ? [await actorsNow()] : [];
  for (let k = 1; k <= n; k++) {
    await page.eval(byTime ? `${h}.time(${+(/** @type {number} */ (o.t) + (k * o.seconds) / n).toFixed(4)})` : `${h}.step(${Math.max(1, Math.round((60 * o.seconds) / n))})`, { timeout: 60000 });
    frames.push(decodePNG(await page.capture('final', undefined, 1)));
    cams.push(await cam());
    if (o.boxes) actors.push(await actorsNow());
    // the debug views for the key's motion: the middle and the last sample (the first is the round's own shot)
    for (const v of want) { let im = null; if (k === mid || k === n) { try { im = decodePNG(await page.capture(v, undefined, 1)); } catch { im = null; } } views[v].push(im); }
  }
  return { frames, cams, mode: byTime ? 'time' : 'step', views, actors, camWhy };
}

/** Read a JSON file or return null. @param {string} f */
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

/**
 * The lit-frame check on every actor box, in Node (figureCheckLit on the captured frame, no mask): the page's own
 * check (__px.figures, exact masks) wins when the page has one.
 * @param {any} frame @param {any[]} boxes
 */
async function figuresOnFrame(frame, boxes) {
  const usable = boxes.filter((b) => b.w >= 4 && b.h >= 8);
  if (!usable.length) return [];
  const { figureCheckLit } = await import(pathToFileURL(path.join(SKILL_DIR, 'assets', 'engine', 'anim', 'readable.js')).href);
  return usable.map((b) => {
    const r = figureCheckLit(frame, { x: b.vx ?? b.x, y: b.vy ?? b.y, w: b.w, h: b.h }, b.role ? { role: b.role } : {});   // boxes() row { role: 'hero' }: the face test too
    return { name: b.name, ok: r.ok, problems: r.problems, edge: r.edge, sep: r.sep, range: r.range, h: b.h };
  });
}

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), {
    bools: ['start', 'restart', 'clock', 'anchors', 'calm', 'dark', 'no-log', 'hud', 'note', 'complete', 'append', 'force', 'na', 'handover', 'look', 'undo'],
    known: ['anchor', 'style', 'key', 'budget', 'dir', 'scene', 'frame', 'albedo', 'light', 'depth', 'normal', 'sun', 'shadow', 'still', 'still-frames', 't', 'step', 'cam', 'input', 'extra', 'params', 'env',
      'seed', 'box', 'hook', 'gpu', 'timeout', 'zoom', 'round', 'item', 'done', 'plan', 'view', 'kind', 'early', 'tick'],
  });
  if (opt.help) { console.log(HELP); return 0; }
  if (opt.anchors) {
    console.log('gallery names for --anchor (pick by need: gallery.md §2; engine renders under source/ set the bar):');
    for (const g of galleryList()) console.log(`  ${g.name.padEnd(42)} ${g.teaches}`);
    console.log('\n--key names (a second anchor for key and mood only: gallery.md §2 "Key anchors"):');
    for (const g of galleryKeys()) console.log(`  ${g.name.padEnd(16)} ${g.mood}: ${g.sets} (${g.file})`);
    return 0;
  }
  const t0 = Date.now();
  const cwd = process.cwd();
  const budgetOpt = opt.budget !== undefined ? num(opt.budget, 'budget') : null;
  if (budgetOpt !== null && !(budgetOpt > 0)) throw new UsageError('--budget must be > 0 minutes');
  const scene = opt.scene ? String(opt.scene) : '';
  if (scene && !/^[\w-]+$/.test(scene)) throw new UsageError('--scene takes a plain name (letters, digits, - and _)');
  const dir = path.resolve(cwd, opt.dir || (scene ? path.join('shots', scene) : 'shots'));
  const logPath = path.join(dir, 'LOG.md');
  const logRel = path.relative(cwd, logPath) || logPath;
  const decisionsPath = path.join(cwd, 'DECISIONS.md');
  const decisions = fs.existsSync(decisionsPath) ? fs.readFileSync(decisionsPath, 'utf8') : '';
  // the deliverable: --kind, else what DECISIONS.md says (its first word, else its wording); with neither, a --kind an
  // earlier round was given, or for a LOG command the last round's own kind; else the flags, else a still
  if (opt.kind !== undefined && !kindFor(opt.kind)) throw new UsageError(`--kind takes still, loop, film, game, character or ui (also poster, sheet), not "${opt.kind}"`);
  const kindOpt = opt.kind !== undefined ? kindFor(opt.kind) : null;
  const kf = kindFrom({ decisions, hud: opt.hud === true, input: !!(opt.input || opt.step) });
  const lastN = nextRound(path.join(dir, 'rounds')) - 1;
  const lastFile = path.join(dir, 'rounds', `r${String(lastN).padStart(2, '0')}`, 'round.json');
  /** the latest round of this folder, or null @type {any} */
  const lastJson = lastN > 0 ? readJson(lastFile) : null;
  const logOnly = !!(opt.look || opt.handover || opt.tick !== undefined || opt.done !== undefined || opt.complete);
  const said = kf.from === 'word' || kf.from === 'line';
  const kept = lastJson && (logOnly || /^--kind/.test(String(lastJson.kindFrom || ''))) ? kindFor(lastJson.kind) : null;
  const kind = kindOpt ?? (said ? kf.kind : kept ?? kf.kind);
  const kindWhy = kindOpt ? '--kind' : kf.from === 'word' ? 'DECISIONS.md' : said ? 'a guess from the wording of DECISIONS.md: make the kind the first word of its Deliverable line, or pass --kind' : kept ? (/^--kind/.test(String(lastJson.kindFrom || '')) ? '--kind, remembered' : 'the last round') : kf.from === 'flags' ? 'from the flags'
    : 'not named: make it the first word of the Deliverable line of DECISIONS.md';
  const route = ROUTES[kind];
  const noSound = noSoundOf(decisions);
  // the clock of THIS job: never the one another folder wrote down (findClockWide 'pointer')
  // (`min`: the minute as every line of a round shows it, never at a capture mark the clock has not reached: shownAt)
  const clockNow = () => {
    const c = findClockWide(cwd), cl = c && c.how !== 'pointer' ? parseClock(fs.readFileSync(c.file, 'utf8')) : null;
    if (!cl) return null;
    const e = Math.max(0, (Date.now() / 1000 - cl.start) / 60), b = cl.budget ?? 45;
    return { e, b, min: shownAt(e, b, Number(lastJson?.captureAt) > 0 ? Number(lastJson.captureAt) : milestones(b).stop).min };
  };

  // the LOG only: --note, --done, --complete
  if (opt.note || opt.complete || opt.done !== undefined) {
    const text = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
    if (opt.note) {
      if (!pos.length) throw new UsageError('--note takes the differences as arguments: --note "…" "…" "…"');
      const r = fillNotes(text, pos, { round: opt.round !== undefined ? Math.round(num(opt.round, 'round')) : undefined, append: !!opt.append, item: opt.item !== undefined ? Math.round(num(opt.item, 'item')) : undefined });
      fs.writeFileSync(logPath, r.text);
      const what = opt.item ? `corrected line ${opt.item}` : `wrote ${r.filled + r.added} difference(s)`;
      console.log(`round: ${what} under round ${r.round} in ${logRel} (${r.heading.replace(/^#+\s*/, '')})${r.dropped ? `; ${r.dropped} empty slot(s) dropped` : ''}`);
      if (!r.filled && !r.added && !opt.item) console.log('round: nothing written');
      const open = splitRounds(r.text).filter((x) => x.round < r.round && logStatus(r.text, x.round).open);
      if (open.length) console.log(`round: round(s) ${open.map((x) => x.round).join(', ')} still have "?" (--note --round N "…")`);
      return 0;
    }
    fs.mkdirSync(dir, { recursive: true });
    const c = clockNow();
    if (opt.done !== undefined) {
      const ids = String(opt.done).split(',').map((x) => x.trim()).filter(Boolean);
      const known = new Set(LEVERS.map((L) => L.id));
      const bad = ids.filter((x) => !known.has(x));
      if (!ids.length || bad.length) throw new UsageError(`--done takes lever ids (${[...known].join(' ')})${bad.length ? `; unknown: ${bad.join(', ')}` : ''}`);
      if (!pos.length) throw new UsageError('--done <lever> "why": say why the lever is spent or does not apply (it goes in the LOG)');
      const why = pos.join(' ');
      const at = c ? ` (min ${c.min}/${c.b})` : '';
      // SPENT cites evidence: the lever's measured gap closed or moved (the rounds' round.json); --na = does not apply
      const ev = ids.map((id) => {
        const e = spentEvidence(gapHistory(path.join(dir, 'rounds'), id));
        // --na is taken on the reason, but a gap the rounds measure as open is written down with it (and re-opened first)
        return { id, ...(opt.na ? { ok: true, measured: e.measured, text: `n/a: does not apply to this brief (not checked)${e.measured && !e.ok ? `; NOTE the rounds measure it and its gap is open: ${e.text}` : ''}` } : e) };
      });
      const refused = ev.filter((x) => !x.ok);
      if (refused.length) {
        for (const x of refused) {
          const L = /** @type {typeof LEVERS[number]} */ (LEVERS.find((y) => y.id === x.id));
          console.error(`round: refused: ${x.id} is not spent — ${x.text}. A spent lever cites a number that moved or a gap that closed: work it (READ ${L.ref}), run a round, then --done. When it does not apply to this brief at all: round.mjs --done ${x.id} --na "why".`);
        }
        return 2;
      }
      fs.appendFileSync(logPath, `${text && !text.endsWith('\n') ? '\n' : ''}${ev.map((x) => `SPENT ${x.id}${at}${opt.na ? ' n/a' : ''}: ${why}\n  evidence: ${x.text}\n`).join('')}`);
      const ll = leverLog(fs.readFileSync(logPath, 'utf8'));
      const open = leversFor(kind, noSound).filter((L) => !ll.spent.has(L.id) && (ll.worked[L.id] || 0) < 3).map((L) => L.id);
      console.log(`round: marked ${ids.join(', ')} spent in ${logRel}. Open levers for a ${kind}: ${open.join(', ') || 'none — the rounds go on until the budget ends: the next round re-opens the lever with the largest measured gap'}`);
      for (const x of ev) console.log(`  ${x.id}: evidence: ${x.text}`);
      if (opt.na && ids.includes('light')) console.log('  light n/a: region rows whose worst number is the light\'s (L, hue, shade share) print as "acc" (accepted) from the next round on and are not counted as off; edit plan.json or pass --plan none to drop them.');
      return 0;
    }
    const marks = [...text.matchAll(/^COMPLETE( UNDONE)?\b/gm)], isMarked = marks.length > 0 && !marks[marks.length - 1][1];
    const stamp = c ? ` (min ${c.min}/${c.b})` : '';
    if (opt.undo) {
      if (!isMarked) { console.error(`round: refused: nothing to undo: ${logRel} holds no COMPLETE mark`); return 2; }
      fs.appendFileSync(logPath, `${text && !text.endsWith('\n') ? '\n' : ''}COMPLETE UNDONE${stamp}: the first working version is not there yet.\n`);
      console.log(`round: COMPLETE undone in ${logRel}: NEXT gives the build advice again until round.mjs --complete.`);
      return 0;
    }
    if (!lastJson) { console.error('round: refused: run a round first (COMPLETE is a claim about a frame a round has shot)'); return 2; }
    fs.appendFileSync(logPath, `${text && !text.endsWith('\n') ? '\n' : ''}\nCOMPLETE${stamp}: a complete working version exists. From here every round spends the time on the biggest difference or the next lever (process.md §9.1).\n`);
    console.log(`round: marked COMPLETE${c ? ` at ${clockAt(c.e, c.b, Number(lastJson.captureAt) > 0 ? Number(lastJson.captureAt) : milestones(c.b).stop)}` : ''} in ${logRel}. It asserts: ${route.complete}. Not true yet: round.mjs --complete --undo`);
    const cf = findClockWide(cwd), rw = cf && cf.how !== 'pointer' ? reworkReason({ cwd, roundsDir: path.join(dir, 'rounds'), start: parseClock(fs.readFileSync(cf.file, 'utf8')).start }) : null;
    if (rw) console.log(`round: a rework (${rw}): NEXT names a lever from this round on, no build phase.`);
    return 0;
  }

  // the look list and the hand-over: they shoot nothing; they read the LOG, the clock and the latest round.json
  if (opt.look || opt.tick !== undefined || opt.handover) {
    const text = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
    const c = clockNow();
    // what the newest recording left unverified is read now: it may be newer than the last round
    const factsNow = captureLook(cwd, codeTime(cwd));
    const measured = [...(lastJson && lastJson.look && Array.isArray(lastJson.look.rows) ? lastJson.look.rows : []).filter((/** @type {any} */ r) => !(r && r.unverified)), ...(factsNow ? factsNow.rows.filter((r) => r.unverified) : [])];
    const list = lookList({ kind, rows: measured, ticks: tickLog(text) });
    const stillOpen = list.filter((it) => it.state === 'open' || it.state === 'fail');
    if (opt.tick !== undefined) {
      const id = String(opt.tick).trim(), it = list.find((x) => x.id === id);
      if (!it) { console.error(`round: refused: no look item "${id}" for a ${kind} (${route.look.join(' ')})`); return 2; }
      if (!pos.length) throw new UsageError(`--tick ${id} "what shows it" (or --tick ${id} --na "why"): say it, it goes in the LOG`);
      if (it.state === 'fail') { console.error(`round: refused: ${id} is measured at ${it.measure}: fix it and run a round (${it.ref})`); return 2; }
      if (it.held) { console.error(`round: refused: ${it.text.replace(/^look /, '')} (${it.ref})`); return 2; }
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(logPath, `${text && !text.endsWith('\n') ? '\n' : ''}TICK ${id}${opt.na ? ' n/a' : ''}${c ? ` (min ${c.min}/${c.b})` : ''}: ${pos.join(' ')}\n`);
      const left = stillOpen.filter((x) => x.id !== id).map((x) => x.id);
      console.log(`round: ticked ${id}${opt.na ? ' as not applying' : ''} in ${logRel}. Look items open for a ${kind}: ${left.join(', ') || 'none'}`);
      if (it.note) console.log(`round: note: ${id} is ticked on your word alone: the last recording left its movers UNVERIFIED (${it.note})`);
      return 0;
    }
    if (opt.look) {
      console.log(`round: look list of a ${kind}: ${stillOpen.length} of ${list.length} open${lastN > 0 ? ` (measures of round ${lastN})` : ' (no round yet: nothing is measured)'}`);
      const label = { fail: 'FAILS', open: 'open', ok: 'ok', ticked: 'ticked', na: 'n/a' };
      for (const it of list) {
        const L = LOOK[it.id];
        const what = it.state === 'fail' ? `${it.measure}: ${L.rule} (${it.ref})`
          : it.state === 'open' ? `${L.rule} · look at: ${L.shows} (${it.ref})${L.measured ? ' · measured when a round has its input' : ''}`
            : it.state === 'ok' ? `measured: ${it.measure}` : `"${it.why}"`;
        console.log(`  ${label[it.state].padEnd(6)} ${it.id.padEnd(13)} ${it.held ? `${it.text.replace(/^look [\w-]+: /, '')} (${it.ref})` : `${what}${it.note ? ` · movers UNVERIFIED by the last recording: ${it.note}` : ''}`}`);
      }
      console.log('tick what you have looked at: round.mjs --tick <id> "what shows it" · does not apply: round.mjs --tick <id> --na "why" · a FAILS row is measured: fix it and run a round');
      return 0;
    }
    // --handover
    if (!c) { console.error(`round: HAND OVER REFUSED: no clock found (.t0 in ${cwd} or up to two folders above); run it from the project folder.`); return 2; }
    if (!lastJson) { console.error('round: HAND OVER REFUSED: no round yet; run one round on what you hand over.'); return 2; }
    let roundTime = 0;
    try { roundTime = fs.statSync(lastFile).mtimeMs; } catch { /* just read: it exists */ }
    const changed = changedSince(cwd, roundTime);
    if (changed) { console.error(`round: HAND OVER REFUSED: ${changed} changed after round ${lastN}; run one round on what you hand over.`); return 2; }
    const mark = Number(lastJson.captureAt) > 0 ? Number(lastJson.captureAt) : milestones(c.b).stop;
    const ticked = new Set(list.filter((x) => x.state === 'ticked' || x.state === 'na').map((x) => x.id));
    /** @type {{ id: string, text: string, ref: string, short?: string }[]} */
    const open = (Array.isArray(lastJson.open) ? lastJson.open : []).filter((/** @type {any} */ x) => !(String(x.text).startsWith('look ') && ticked.has(x.id)));
    // a mover of the plan that the newest recording could not measure holds its item open, ticked or not
    for (const it of list) if (it.held) { const at = open.findIndex((x) => x.id === it.id && String(x.text).startsWith('look ')); if (at >= 0) open[at] = { id: it.id, text: it.text, ref: it.ref, short: it.short }; else open.push({ id: it.id, text: it.text, ref: it.ref, short: it.short }); }
    const early = opt.early !== undefined ? String(opt.early).trim() : null;
    if (early !== null && !early) throw new UsageError('--handover --early "why": say why (the user\'s words when they asked for speed); it goes in the LOG and in the hand-over line');
    const at = clockAt(c.e, c.b, mark), sh = shownAt(c.e, c.b, mark);
    if (c.e < mark && early === null) {
      const left = Math.max(1, mark - sh.min), lever = lastJson.lever;
      if (open.length) {
        console.error(`round: HAND OVER REFUSED at ${at}: ${left} min of the user's budget are unspent and ${open.length} thing${open.length === 1 ? ' is' : 's are'} open:`);
        open.slice(0, 8).forEach((x, i) => console.error(`  ${i + 1}. ${openRow(x)}`));
        if (open.length > 8) console.error(`  … and ${open.length - 8} more: round.mjs --look`);
        console.error('Work item 1 and run a round. To stop early all the same: round.mjs --handover --early "why".');
      } else {
        console.error(`round: HAND OVER REFUSED at ${at}: ${left} min of the user's budget are unspent; nothing measured is open: the minutes go to ${lever && lever.id ? `lever ${lever.id} (${lever.ref})` : 'the first working version (then round.mjs --complete)'}.`);
        console.error('To stop early all the same: round.mjs --handover --early "why".');
      }
      return 2;
    }
    const isEarly = c.e < mark, line = handoverLine({ elapsed: c.e, budget: c.b, mark, open, early: isEarly ? early : null });
    fs.mkdirSync(path.join(cwd, 'shots'), { recursive: true });
    fs.writeFileSync(path.join(cwd, 'shots', 'HANDOVER.txt'), line + '\n');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(logPath, `${text && !text.endsWith('\n') ? '\n' : ''}\nHANDOVER${isEarly ? ' EARLY' : ''} (min ${sh.min}/${c.b}, ${sh.pct} %)${isEarly ? `: ${early}` : ''}\n`);
    console.log(`round: ${isEarly ? `HAND OVER EARLY at ${at}, recorded in ${logRel}.` : `HAND OVER: OK at ${at}, round ${lastN}.`} First line of the notes and of your last message:`);
    console.log(`  ${line}`);
    return 0;
  }

  // the clock
  const found = findClockWide(cwd);
  let clockFile = found && found.how !== 'pointer' ? found.file : null;
  if (opt.start || opt.restart) {
    // the route of the deliverable: --kind, else the kind DECISIONS.md already names as its first word (new-project --kind)
    const startKind = kindOpt ?? (kf.from === 'word' ? kf.kind : null);
    const here = findClock(cwd);
    const old = here && opt.start && !opt.restart ? parseClock(fs.readFileSync(here, 'utf8')) : null;
    const ranOut = !!old && (Date.now() / 1000 - old.start) / 60 >= (old.budget ?? 45);
    if (ranOut && old) console.log(`round: the old clock ran out (${here}: started ${Math.round((Date.now() / 1000 - old.start) / 60)} min ago, budget ${old.budget ?? 45} min): a new one starts. The earlier rounds stay in the LOG; when a complete version is already there this is a REWORK and NEXT names levers from the first round.`);
    if (here && opt.start && !opt.restart && !ranOut) {
      const c = parseClock(fs.readFileSync(here, 'utf8'));
      const b = budgetOpt ?? c.budget;
      if (budgetOpt !== null && budgetOpt !== c.budget) fs.writeFileSync(here, `${c.start} ${budgetOpt}\n`);
      writeClockPointer(here);
      console.log(`round: the clock already runs (${here}, started ${Math.round((Date.now() / 1000 - c.start) / 60)} min ago${b ? `, budget ${b} min` : ''}); --restart only for a new brief or budget`);
      if (startKind) for (const l of routeLines(startKind, b ?? 45)) console.log(l);
      return 0;
    }
    const b = budgetOpt ?? defaultBudget(startKind);
    clockFile = path.join(cwd, '.t0');
    fs.writeFileSync(clockFile, `${Math.floor(Date.now() / 1000)} ${b}\n`);
    writeClockPointer(clockFile);
    const m = milestones(b);
    console.log(`round: clock started (${clockFile}), budget ${b} min${budgetOpt === null ? ` (none given: ${b}${startKind ? ` for a ${startKind}` : ''}; pass --budget)` : ''}`);
    if (startKind) for (const l of routeLines(startKind, b)) console.log(l);
    else {
      console.log(`  read, decompose, spec, plan         by min ${m.read}`);
      console.log(`  first working version (a blockout)  by min ${m.firstLo}–${m.firstHi}`);
      console.log(`  look rounds (round.mjs every ~${m.every} min) until min ${m.stop}; each round's NEXT names the open item, the lever and where to read about it`);
      console.log(`  capture, checks, round.mjs --handover, notes   min ${m.stop}–${b} (earlier when the recording is long: NEXT says when)`);
      console.log('  name the deliverable for its route: round.mjs --start --kind <still | loop | film | game | character | ui> (the clock keeps running)');
    }
    console.log(`  never wait for the clock: spare minutes go to the next lever; ${FOLDER_LINE}`);
    if (!isProjectDir(cwd)) console.log('  this folder is not a project yet: new-project.mjs <name> next, then cd into it');
    return 0;
  }
  /** @type {string[]} */ const clockWarn = [];
  const lits = colourLiterals(cwd);
  // an ESTIMATE made before any page is opened (colours written as literals; ramps mixed at run time are not counted,
  // and literals that never reach a palette are): the count that decides is read from the page itself, below
  if (lits.n > PALETTE_MAX) clockWarn.push(`PALETTE (estimate) — about ${lits.n} distinct colour literals in this project's ${lits.files} source file(s); one palette holds ${PALETTE_MAX} and the page fails when it loads past that. A count of what is written, not of what is registered: when the page loads, the palette row gives the real number; when it does not, count the spec in Node (paletteBudget in engine/gfx/palette.js). Build tones from a few ramps (mix per light and material) instead of listing colours.`);
  let started = false;
  const hhmm = (/** @type {number} */ sec) => { const d = new Date(sec * 1000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  // the clock --start last wrote down on this machine may be another job's: it is named, never read as this one's
  let strayNote = '';
  if (found?.how === 'pointer') {
    try { const pc = parseClock(fs.readFileSync(found.file, 'utf8')); strayNote = ` The last clock started on this machine is ${found.file} (started ${hhmm(pc.start)}, budget ${pc.budget ?? '?'} min), which may be another job's: it is not read here. If it is yours, cd to its folder.`; } catch { /* unreadable: say nothing */ }
  } else if (found?.how === 'above') {
    clockWarn.push(`the clock is more than two folders above (${found.file}): this folder lies inside that project. Run round.mjs from the project folder (the one with index.html): shots and the LOG go to the folder a round runs in.`);
  } else if (found?.how === 'child') {
    clockWarn.push(`the clock is in a subfolder (${path.relative(cwd, found.file)}): run round.mjs from ${path.dirname(found.file)}.`);
  }
  if (!clockFile) {
    if (opt.clock) {
      console.error(`round: no clock found: no .t0 in ${cwd}, in a folder above it or one below. Run round.mjs --clock from the project folder, or start the clock there: round.mjs --start --budget <min>.${strayNote}`);
      return 2;
    }
    clockFile = path.join(cwd, '.t0');
    fs.writeFileSync(clockFile, `${Math.floor(Date.now() / 1000)}${budgetOpt ? ' ' + budgetOpt : ''}\n`);
    // not written down as "the running clock": only --start does that (a clock a stray round started by itself must
    // not become the clock other folders read)
    started = true;
    clockWarn.push(`no .t0 found here, two folders up or one down: the clock starts NOW in ${cwd}. If the job started earlier, it ran from another folder: stop and run round.mjs from there.${strayNote}`);
  }
  const clock = parseClock(fs.readFileSync(clockFile, 'utf8'));
  if (budgetOpt !== null && budgetOpt !== clock.budget) { fs.writeFileSync(clockFile, `${clock.start} ${budgetOpt}\n`); clock.budget = budgetOpt; }
  const budget = clock.budget ?? 45;
  const elapsed = Math.max(0, (Date.now() / 1000 - clock.start) / 60);
  const others = clocksInReach(cwd).filter((f) => path.resolve(f) !== path.resolve(/** @type {string} */ (clockFile)));
  if (others.length) clockWarn.push(`MORE THAN ONE CLOCK: this run reads ${clockFile} (started ${hhmm(clock.start)}, budget ${budget} min); also in reach: ${others.map((f) => { try { const c = parseClock(fs.readFileSync(f, 'utf8')); return `${f} (started ${hhmm(c.start)}, budget ${c.budget ?? '?'} min)`; } catch { return f; } }).join(', ')}. Two clocks print two totals: delete the stale .t0, or run every command from the folder of the one you mean.`);
  const logText0 = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
  const facts = captureFacts(cwd), captureAt = captureStart(budget, facts?.sec), fresh = captureFresh(cwd);
  const capture = { sec: facts ? facts.sec : null, estimate: !!(facts && facts.estimate), fresh };
  // the minute and the share as they are shown: never at a mark the clock has not reached (the verdict decides on the same)
  const shown = shownAt(elapsed, budget, captureAt);
  const clockLine = `clock: ${shown.min} of ${budget} min (${shown.pct} %), ${Math.max(0, budget - shown.min)} min left`
    + `${clock.budget ? '' : ' [no budget in .t0: 45 assumed; pass --budget M]'}${started ? ' [no .t0 found: the clock starts NOW; start it at the beginning next time]' : ''}`;
  // notes written before the hand-over: wherever they were put
  const handedOver = fs.existsSync(path.join(cwd, 'shots', 'HANDOVER.txt'));
  const early = elapsed < captureAt && !handedOver ? notesFile(cwd) : null;
  if (early) clockWarn.push(`${early} exists at ${shown.pct} %: notes come last; their first line is the hand-over line (round.mjs --handover).`);
  const ll = leverLog(logText0);
  const roundsDir = path.join(dir, 'rounds');
  const n = nextRound(roundsDir), tag = `r${String(n).padStart(2, '0')}`, rdir = path.join(roundsDir, tag);
  const rf = (/** @type {number} */ i) => path.join(roundsDir, `r${String(i).padStart(2, '0')}`);
  /** the lever each of the last rounds named @type {string[]} */ const leverShown = [];
  let prevChange = null, prevAt = null;
  /** when the last rounds were run (epoch seconds), oldest first @type {number[]} */ const ranAt = [];
  for (let i = Math.max(1, n - 8); i < n; i++) {
    const j = readJson(path.join(rf(i), 'round.json'));
    if (!j) continue;
    if (Number(j.at) > 0) ranAt.push(Number(j.at));
    if (j.lever?.id) leverShown.push(j.lever.id);
    if (i === n - 1) { prevChange = j.change ?? null; prevAt = j.at ?? null; }
  }
  /** the gaps the last round measured (--clock, and the levers' evidence) @type {Record<string, any> | null} */
  const lastGaps = (readJson(path.join(rf(n - 1), 'round.json')) || {}).gaps || null;
  const current = leverShown.length ? leverShown[leverShown.length - 1] : null;
  let run = 0;
  for (let i = leverShown.length - 1; i >= 0 && leverShown[i] === current; i--) run++;
  // what is open now, for the commands that shoot nothing: the last round's list less the look items ticked since
  const ticksNow = tickLog(logText0);
  const lookNow = lookList({ kind, rows: lastJson && lastJson.look && Array.isArray(lastJson.look.rows) ? lastJson.look.rows : [], ticks: ticksNow });
  /** @type {{ id: string, text: string, ref: string }[] | null} */
  const openNow = lastJson && Array.isArray(lastJson.open) ? lastJson.open.filter((/** @type {any} */ x) => !(String(x.text).startsWith('look ') && ticksNow.has(x.id))) : null;
  const complete = completeReason({ cwd, round: opt.clock ? 0 : n, logText: logText0 });
  /** a clock started on something already complete: no build phase */
  const rework = reworkReason({ cwd, roundsDir, start: clock.start });

  if (opt.clock) {
    const ch = chooseLever({ kind, noSound, spent: [...ll.spent.keys()], worked: ll.worked, current, run, shown: leverShown, gaps: lastGaps, reopen: true, na: ll.na });
    const ns = nextStep({ elapsed, budget, round: 0, logPath: logRel, complete, lever: ch.lever, allSpent: ch.lever ? null : ch.spent, captureAt, capture,
      repeat: repeatedDiff(logText0), rework, kind, open: openNow ? { n: openNow.length, first: openNow[0]?.text, ref: openNow[0]?.ref, how: lookHow(openNow[0]) } : null,
      list: lastJson ? { n: lookNow.length, open: lookNow.filter((x) => x.state === 'open' || x.state === 'fail').map((x) => x.id) } : null });
    for (const w of clockWarn) console.log(`WARNING: ${w}`);
    console.log(`round: ${clockLine} — ${ns.verdict}`);
    console.log(`== NEXT (${ns.verdict}) ==\n${ns.block.join('\n')}`);
    return 0;
  }

  // a round straight after an un-noted one is a screenshot, not a look: its notes must say something (a note of three
  // words or more), and a fourth round in a row under a minute after the one before is a tweak per round, noted or not
  if (n > 1 && !opt.force && !opt['no-log'] && elapsed < captureAt && prevAt && Date.now() / 1000 - prevAt < 120) {
    const st = logStatus(logText0, n - 1), ago = Math.round(Date.now() / 1000 - prevAt);
    const sec = splitRounds(logText0).find((r) => r.round === n - 1);
    const words = Math.max(0, ...(sec ? sec.body.split('\n') : []).map((l) => { const it = itemOf(l); return it && !OPEN.test(it.text) ? it.text.replace(/\[[a-z]+\]/g, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0; }));
    const sheetOf = path.relative(cwd, path.join(rf(n - 1), 'sheet.png'));
    if (st.open >= 3 || words < 3) {
      console.error(`round: refused: round ${n - 1} came ${ago} s ago and has ${st.open >= 3 ? 'no notes' : 'no note of three words or more'}. A round is a look: open ${sheetOf}, write its differences (round.mjs --note "…" "…" "…"), then change 1–3 things. For a quick check use shot.mjs. --force runs it anyway.`);
      return 2;
    }
    const last = ranAt.slice(-3);
    if (last.length === 3 && ago < 60 && last[2] - last[1] < 60 && last[1] - last[0] < 60) {
      console.error(`round: refused: rounds ${n - 3} to ${n - 1} each came under a minute after the one before, and this one ${ago} s after round ${n - 1}: that is a round per tweak. Make 1–3 changes on what NEXT names, then run it; shot.mjs is the quick check. --force runs it anyway.`);
      return 2;
    }
  }

  /** a sheet of views is judged view by view: no scene light, plan, regions, value structure or stamped-object rows */
  const sheetKind = kind === 'character';
  /** the UI is drawn in the shots: --hud, and by default for a UI screen (--no-hud leaves it out) */
  const hud = opt.hud === true || (opt.hud === undefined && kind === 'ui');
  // the plan (refkit.mjs plan): --plan, else the remembered one, else plan.json / ref/plan.json here
  const planTxt = path.join(roundsDir, 'plan.txt');
  /** @type {string | null} */ let planFile = null;
  if (opt.plan !== undefined) {
    if (opt.plan === '' || opt.plan === 'none') { try { fs.rmSync(planTxt, { force: true }); } catch { /* none */ } planFile = '';
    } else {
      planFile = path.resolve(cwd, String(opt.plan));
      if (!fs.existsSync(planFile)) throw new UsageError(`--plan ${opt.plan}: no such file (write one with refkit.mjs plan <picture | --brief file> --out plan.json)`);
    }
  } else if (sheetKind) planFile = null;          // a sheet of views has no plan and no regions (an explicit --plan is still read)
  else if (fs.existsSync(planTxt) && fs.existsSync(fs.readFileSync(planTxt, 'utf8').trim())) planFile = fs.readFileSync(planTxt, 'utf8').trim();
  else planFile = ['plan.json', path.join('ref', 'plan.json')].map((f) => path.join(cwd, f)).find((f) => fs.existsSync(f)) || null;

  // the frame (a run that failed before it wrote round.json made no round: what it left in the folder goes)
  fs.rmSync(rdir, { recursive: true, force: true });
  fs.mkdirSync(rdir, { recursive: true });
  if (planFile) fs.writeFileSync(planTxt, planFile + '\n');
  /** @type {any} */ let frame, albedo = null, light = null, depth = null, normal = null, sun = null, shadowView = null, boxes = [], code = 0, pageFigs = null, pstats = null;
  /** the frame before the palette snap and the material view (the measured look items read them); the page's lights and light environment; the camera and the boxes before any step (a game's opening view) @type {any} */
  let prelut = null, material = null, pageLights = null, pageEnv = null, entry = null, pageUnlit = null;
  /** what a sheet's page says of its own grid (inspect(): views, cells); null = not said @type {{ views: number, cells: number } | null} */ let sheetInfo = null;
  /** a game with one direction held, run in Node beside the shots (the walks-through look item) @type {ReturnType<typeof gameTrace> | null} */
  const tracing = kind === 'game' && !opt.frame ? gameTrace(cwd) : null;
  /** the warnings that gate (each is in `warn` too) and their texts: every other warning prints as advice @type {{ id: string, text: string, ref: string }[]} */
  const gating = [];
  /** @type {Set<string>} */ const counted = new Set();
  /** the page's layer table (depth bands) and the still-camera sample for the motion cover @type {any} */ let pageLayers = null;
  /** @type {any[] | null} */ let stillFrames = null;
  /** @type {any[] | null} */ let stillCams = null;
  /** the camera at the round's own shot (the plan's view of a scene wider than the frame) @type {{ x: number, y: number } | null} */ let shotCam = null;
  /** the page's registered palettes (name, colour count), read from its own palette module; null = not read @type {{ name: string, count: number }[] | null} */ let pagePalettes = null;
  /** the still sample's debug views (key motion) and actors per sample (figures over the clip) @type {any} */ let stillMore = null;
  const stillOpt = opt.still !== undefined ? Math.max(0, Math.min(12, num(opt.still, 'still'))) : null;
  const stillSec = stillOpt ?? (['game', 'loop', 'film'].includes(kind) ? 2 : 0);
  /** the page's __px.life (life.stats): undefined = not measured, null = the page has none @type {any} */ let lifeSt = undefined;
  let piloted = false;
  /** the autopilot's route lint (state().pilot.issues), as one line; '' = clean or not reported */ let pilotWhy = '';
  /** @type {string[]} */ const warn = [...clockWarn];
  /** @type {string[]} */ const notes = [];
  const gate = (/** @type {string} */ id, /** @type {string} */ text, ref = '') => { warn.push(text); counted.add(text); gating.push({ id, text, ref }); };
  if (!opt.frame && !isProjectDir(cwd)) {
    let kid = '';
    try { kid = fs.readdirSync(cwd, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && fs.existsSync(path.join(cwd, e.name, 'index.html'))).map((e) => e.name).sort()[0] || ''; } catch { /* unreadable */ }
    if (kid) warn.push(`this folder is not a project (no index.html or DECISIONS.md) and ${kid}/ is: shots, the LOG and DECISIONS.md are read from the folder a round runs in. Run round.mjs from ${kid}/.`);
  }
  /** @type {string[]} */ const pageWarn = [];
  let pageLine = '';
  if (opt.frame) {
    const nat = (/** @type {string} */ f) => { const im = loadImage(path.resolve(cwd, f)); return decimate(im, pixelScale(im)); };
    frame = nat(String(opt.frame));
    if (opt.albedo) albedo = nat(String(opt.albedo));
    if (opt.light) light = nat(String(opt.light));
    if (opt.depth) depth = nat(String(opt.depth));
    if (opt.normal) normal = nat(String(opt.normal));
    if (opt.sun) sun = nat(String(opt.sun));
    if (opt.shadow) shadowView = nat(String(opt.shadow));
    if (opt['still-frames']) {
      const sd = path.resolve(cwd, String(opt['still-frames']));
      let names = [];
      try { names = fs.readdirSync(sd).filter((f) => /\.png$/i.test(f)).sort(); } catch { throw new UsageError(`--still-frames ${opt['still-frames']}: not a folder of PNG frames`); }
      stillFrames = names.map((f) => nat(path.join(sd, f))).filter((im) => im.width === frame.width && im.height === frame.height);
      if (stillFrames.length < 2) throw new UsageError(`--still-frames ${opt['still-frames']}: needs 2 or more PNG frames of the frame's size (${frame.width}x${frame.height})`);
    }
  } else {
    const { openPx, withParams, pageParams, H, pageProblems, loadTimeline } = await import('./lib/px.mjs');
    const { DEFAULT_HOOK } = await import('./harness.mjs');
    const hook = opt.hook || DEFAULT_HOOK, h = H(hook);
    let url = pos[0] || 'index.html';
    if (scene && !/[?&]scene=/.test(url)) url = withParams(url, { scene });
    const pageTxt = path.join(roundsDir, 'page.txt');
    if (fs.existsSync(pageTxt)) {
      const was = fs.readFileSync(pageTxt, 'utf8').trim();
      if (was && was !== url) warn.push(`this folder's rounds were of ${was}; now ${url}. A second screen gets its own rounds, anchor and LOG: --scene <name> (or --dir).`);
    }
    fs.writeFileSync(pageTxt, url + '\n');
    // the moment: --params / --t / --step / --cam are remembered per folder, so every round shoots the same thing
    const momentFile = path.join(roundsDir, 'moment.json');
    const was = readJson(momentFile) || {};
    const given = opt.extra !== undefined || opt.params !== undefined || opt.env !== undefined;
    // a game at tick 0 has no hero drawn and no kit run: its rounds step 60 ticks unless --step, --t or --input says otherwise (remembered)
    const stepDefault = kind === 'game' && opt.step === undefined && was.step === undefined && opt.t === undefined && was.t === undefined && !opt.input;
    const moment = {
      params: given ? pageParams(opt) : (was.params || {}),
      t: opt.t !== undefined ? num(opt.t, 't') : was.t,
      step: opt.step !== undefined ? Math.max(0, Math.round(num(opt.step, 'step'))) : stepDefault ? 60 : was.step,
      cam: opt.cam !== undefined ? String(opt.cam) : was.cam,
    };
    fs.writeFileSync(momentFile, JSON.stringify(moment) + '\n');
    const remembered = Object.entries({ params: !given && Object.keys(moment.params).length, t: opt.t === undefined && moment.t !== undefined, step: opt.step === undefined && !stepDefault && moment.step, cam: opt.cam === undefined && moment.cam })
      .filter(([, v]) => v).map(([k]) => k);
    const cam = moment.cam ? parseXY(moment.cam) : undefined;
    const t = moment.t, steps = moment.step || 0;
    const timeline = opt.input ? loadTimeline(String(opt.input)) : null;
    const full = withParams(url, { paused: 1, nohud: hud ? undefined : 1, mute: 1, t, cam: cam ? `${cam.x},${cam.y}` : undefined, seed: opt.seed, ...moment.params });
    pageLine = `page: ${withParams(url, moment.params)}${t !== undefined ? ` t=${t}` : ''}${steps ? ` step=${steps}${stepDefault ? ' (the default for a game: tick 0 shows no hero and no kit; --step 0 shoots it)' : ''}` : ''}${cam ? ` cam=${cam.x},${cam.y}` : ''}${remembered.length ? ` (${remembered.join(', ')} remembered; --params "" clears)` : ''}`;
    const page = await openPx(full, { hook, gpu: opt.gpu, timeout: num(opt.timeout, 'timeout', 30000) });
    try {
      if (cam) await page.eval(`${h}.set && ${h}.set({ cam: ${JSON.stringify(cam)} })`);
      if (t !== undefined) await page.eval(`${h}.time && ${h}.time(${t})`);
      if (timeline) await page.eval(`${h}.input && ${h}.input.timeline && ${h}.input.timeline(${JSON.stringify(timeline)})`);
      // a game's opening view: the camera and the boxes before anything is stepped
      // (and the x the scene's inspect() reports then: what a trace of the game prints as the hero's place)
      if (kind === 'game') { try { entry = { cam: camOf(await page.eval(camExpr(h))).cam, boxes: (await page.eval(`(() => { try { return ${h}.boxes ? ${h}.boxes() : [] } catch (e) { return [] } })()`)) || [],
        x: await page.eval(`(() => { try { const s = ${h}.state ? ${h}.state() : null; return s && Number.isFinite(s.x) ? s.x : null } catch (e) { return null } })()`).catch(() => null) }; } catch { entry = null; } }
      if (steps) await page.eval(`${h}.step && ${h}.step(${steps})`);
      const shoot = async (/** @type {string} */ v) => { const buf = await page.capture(v, path.join(rdir, `${v}.png`), 1); return decodePNG(buf); };
      frame = await shoot('final');
      albedo = await shoot('albedo');
      light = await shoot('light');
      depth = await shoot('depth');
      // the light-by-plane views (a page whose engine lacks one: the rows are then left out)
      try { normal = await shoot('normal'); } catch { normal = null; }
      try { sun = await shoot('sun'); } catch { sun = null; }
      // the shadow term alone. A page whose engine lacks the view shows `final` for it: that is not a shadow view
      try { shadowView = await shoot('shadow'); if (Buffer.compare(Buffer.from(shadowView.data.buffer), Buffer.from(frame.data.buffer)) === 0) shadowView = null; } catch { shadowView = null; }
      // the frame before the palette snap and the material view, for the measured look items. A page whose engine lacks a view shows `final` for it
      const other = async (/** @type {string} */ v) => { try { const im = await shoot(v); return Buffer.compare(Buffer.from(im.data.buffer), Buffer.from(frame.data.buffer)) === 0 ? null : im; } catch { return null; } };
      prelut = await other('prelut');
      material = await other('material');
      pageLights = await page.eval(`(() => { try { const x = ${h}, s = x.stats ? x.stats() : {}; return typeof x.lights === 'function' ? x.lights() : Array.isArray(s.lights) ? s.lights : null } catch (e) { return null } })()`).catch(() => null);
      pageEnv = await page.eval(`(() => { try { const x = ${h}, s = x.stats ? x.stats() : {}; return typeof x.env === 'function' ? x.env() : s.env && typeof s.env === 'object' ? s.env : null } catch (e) { return null } })()`).catch(() => null);
      // the ids of the page's unlit materials (its own gfx/material.js module): their px are not judged for form or light
      pageUnlit = await page.eval(`(async () => { try { const u = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\\/gfx\\/material\\.js(\\?|$)/.test(n)); if (!u) return null; const m = await import(u), ids = []; for (let i = 0; i < m.materialCount(); i++) { const p = m.materialProps(i); if (p && p.unlit) ids.push(i) } return ids } catch (e) { return null } })()`).catch(() => null);
      pageLayers = await page.eval(`(() => { try { return typeof ${h}.layers === 'function' ? ${h}.layers() : null } catch (e) { return null } })()`).catch(() => null);
      try { shotCam = camOf(await page.eval(camExpr(h))).cam; } catch { shotCam = null; }
      // the palettes the page registered, counted in the page (its own gfx/palette.js module, found among its loaded scripts)
      pagePalettes = await page.eval(`(async () => { try { const u = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\\/gfx\\/palette\\.js(\\?|$)/.test(n)); if (!u) return null; const m = await import(u); return m.paletteNames().map((n) => ({ name: String(n), count: (m.getPalette(n) || []).length })) } catch (e) { return null } })()`).catch(() => null);
      piloted = steps > 0 || !!timeline || (t !== undefined && t > 0);
      lifeSt = await page.eval(`(() => { try { const L = ${h}.life, s = typeof L === 'function' ? L() : L; if (!s || typeof s !== 'object') return null; const o = {}; for (const k of ['kits', 'active', 'reactive', 'lights', 'particles', 'moved', 'reacted']) o[k] = +s[k] || 0; return o } catch (e) { return null } })()`);
      boxes = (await page.eval(`(() => { try { return ${h}.boxes ? ${h}.boxes() : [] } catch (e) { return [] } })()`)) || [];
      if (kind === 'character') sheetInfo = await page.eval(`(() => { try { const s = ${h}.state ? ${h}.state() : null; return s && s.cells > 0 ? { views: +s.views || 0, cells: +s.cells || 0 } : null } catch (e) { return null } })()`).catch(() => null);
      pageFigs = await page.eval(`(() => { try { return typeof ${h}.figures === 'function' ? ${h}.figures() : null } catch (e) { return null } })()`);
      pstats = await page.eval(`(() => { try { const s = ${h}.stats ? ${h}.stats() : {}; const b = s.lightBudget || null; return { dropped: b ? b.dropped : 0, candidates: b ? b.candidates : 0, budget: b ? b.budget : 0, inSolid: s.lightsInSolid || 0, ceiling: +s.ambientCeiling || 0, cookie: s.key && isFinite(s.key.cookie) ? +s.key.cookie : null, drift: s.key && isFinite(s.key.drift) ? +s.key.drift : null } } catch (e) { return null } })()`);
      // the autopilot's route lint, when the scene returns pilot.report() from inspect() (framework.md §10.5)
      const pilotIssues = await page.eval(`(() => { try { const s = ${h}.state ? ${h}.state() : null, i = s && s.pilot && s.pilot.issues; return Array.isArray(i) ? i.slice(0, 3).map((x) => String((x && (x.text || x.kind)) || x)) : null } catch (e) { return null } })()`);
      if (Array.isArray(pilotIssues) && pilotIssues.length) {
        pilotWhy = `${pilotIssues.length} issue(s) on the autopilot's route: ${pilotIssues[0]}`;
        warn.push(`PILOT ROUTE — ${pilotWhy}. A jump must cross a gap or an obstacle with a run-up; fix the route step (framework.md, the autopilot).`);
      }
      const seenW = new Set();
      for (const c of page.console) {
        if (c.type !== 'warning' && c.type !== 'warn') continue;
        const tx = String(c.text).replace(/\s+/g, ' ').trim();
        if (!tx || seenW.has(tx)) continue;
        seenW.add(tx);
        if (pageWarn.length < 4) pageWarn.push(pageWarnText(tx));
      }
      // the still-camera sample for the motion cover: LAST, it moves the page on (0.5 s steps at this view)
      if (stillSec > 0) {
        const keyView = sun ? 'sun' : 'light';
        const ss = await stillSample(page, h, { frame, seconds: stillSec, t: !steps && !timeline ? t : undefined, views: ['albedo', keyView], first: { albedo, [keyView]: sun || light }, boxes: boxes.length > 0 });
        if (ss) {
          stillFrames = ss.frames; stillCams = ss.cams; stillMore = { views: ss.views, actors: ss.actors, keyView };
          for (const w of ss.camWhy) warn.push(`CAMERA NOT READ: state().cam is ${w}; the motion cover takes the camera as still. Return cam as { x, y } (or a plain number for x) from the scene's inspect().`);
        }
        else notes.push('motion cover not measured: the page has neither step() nor time() (createApp gives both).');
      }
      if (pageProblems(page, 'round')) { code = 3; gate('page', 'PAGE — the page threw or logged errors while it was shot (they are printed above this round): fix them first; nothing is judged right on a broken page.', 'ref.mjs checks 5'); }
    } finally { await page.close(); }
  }
  if (opt.frame) saveImage(path.join(rdir, 'final.png'), frame);

  // the anchor (a photo goes to the key slot; the style anchor is an engine render). Only what was NAMED is one:
  // --anchor (remembered), else the Anchor line of DECISIONS.md, else ref/anchor.png. Nothing named, or "none": the
  // round runs without an anchor (the spec and the plan are the target); --anchor auto asks for the closest engine render
  const anchorTxt = path.join(roundsDir, 'anchor.txt'), styleTxt = path.join(roundsDir, 'style.txt');
  /** @type {string | null} */ let anchorFile = null;
  let anchorWhy = '', anchorAuto = false;
  /** @type {{ img: any, how: string } | null} */ let A = null;
  const loadAnchor = (/** @type {string} */ f) => { try { return anchorAtScale(loadImage(f), frame.width, frame.height); } catch { return null; } };
  const asked = opt.anchor !== undefined ? String(opt.anchor).trim() : '';
  const told = decisions ? anchorLine(decisions, cwd) : { state: 'missing', file: null, token: '' };
  const keptAnchor = fs.existsSync(anchorTxt) ? fs.readFileSync(anchorTxt, 'utf8').split('\n').map((l) => l.trim()) : [];
  if (/^none$/i.test(asked)) { fs.rmSync(anchorTxt, { force: true }); anchorWhy = '--anchor none'; }
  else if (/^auto$/i.test(asked)) {
    const p = pickAnchor(frame);
    anchorFile = p.file; anchorAuto = true;
    anchorWhy = `--anchor auto: the engine render closest in key and colour, a STYLE anchor only: its numbers are advice and move no lever`;
  } else if (asked) {
    anchorFile = resolveAnchor(asked, cwd);
    if (!anchorFile) throw new UsageError(`--anchor ${opt.anchor}: no such image (png, jpg, jpeg, webp, gif) or gallery name (round.mjs --anchors lists them; --anchor none for no anchor)`);
    anchorWhy = 'from --anchor';
  } else if (keptAnchor[0] && fs.existsSync(keptAnchor[0])) {
    anchorFile = keptAnchor[0]; anchorAuto = keptAnchor[1] === 'auto'; anchorWhy = `remembered from an earlier round${anchorAuto ? ' (--anchor auto: a STYLE anchor only, its numbers are advice)' : ''}; --anchor none forgets it`;
  } else if (told.state === 'anchor') {
    anchorFile = told.file; anchorWhy = 'from the Anchor line of DECISIONS.md';
  } else if (told.state === 'bad') {
    warn.push(`the Anchor line of DECISIONS.md starts with "${told.token}", which is neither none, a gallery name (round.mjs --anchors) nor the path of an image: this round has no anchor. The line holds none, a gallery name or an image path, nothing else first.`);
    anchorWhy = `the Anchor line of DECISIONS.md names no image ("${told.token}")`;
  } else if (told.state === 'none') {
    anchorWhy = 'the Anchor line of DECISIONS.md says none';
  } else if (fs.existsSync(path.join(cwd, 'ref', 'anchor.png'))) {
    anchorFile = path.join(cwd, 'ref', 'anchor.png'); anchorWhy = 'ref/anchor.png';
  } else anchorWhy = 'none named';
  if (anchorFile) {
    A = loadAnchor(anchorFile);
    if (!A) {
      // a file that does not decode is never an anchor, and never stays remembered
      if (asked) throw new UsageError(`--anchor ${opt.anchor}: ${path.relative(cwd, anchorFile) || anchorFile} is not an image that decodes`);
      warn.push(`the anchor ${path.relative(cwd, anchorFile) || anchorFile} (${anchorWhy}) is not an image that decodes: this round has no anchor. Fix the Anchor line of DECISIONS.md or pass --anchor <picture | gallery name>.`);
      if (keptAnchor[0] === anchorFile) fs.rmSync(anchorTxt, { force: true });
      anchorWhy = `${path.basename(anchorFile)} does not decode`; anchorFile = null; anchorAuto = false;
    } else if (asked) fs.writeFileSync(anchorTxt, `${anchorFile}\n${anchorAuto ? 'auto\n' : ''}`);
  }
  const nameOf = (/** @type {string} */ f) => (f.startsWith(GALLERY) ? path.relative(GALLERY, f).replace(/\.png$/, '') : path.relative(cwd, f));
  /** @type {string | null} */ let photoFile = null;
  if (A && anchorFile && isPhotoLike(A.img)) {
    photoFile = anchorFile;
    let styleFile = null, styleWhy = '';
    if (opt.style) {
      styleFile = resolveAnchor(String(opt.style), cwd);
      if (!styleFile) throw new UsageError(`--style ${opt.style}: no such file or gallery name (round.mjs --anchors lists them)`);
      styleWhy = 'from --style';
    } else if (fs.existsSync(styleTxt) && fs.existsSync(fs.readFileSync(styleTxt, 'utf8').trim())) {
      styleFile = fs.readFileSync(styleTxt, 'utf8').trim(); styleWhy = 'remembered';
    } else {
      const p = pickAnchor(A.img);
      styleFile = p.file; styleWhy = `the engine render closest to the photo's key; --style <name> picks another`;
      notes.push(`the anchor is a photo: it is the reference for subject, layout and key (it takes the key slot), not for pixel handling. Measure it once: node $S/scripts/refkit.mjs palette ${path.relative(cwd, photoFile)} --n 24 --swatch ref/palette.png and refkit.mjs stats on it (references.md §1–2); read it into a plan with refkit.mjs plan (translate.md). A room or street seen in perspective: scenes.md §8.27.`);
    }
    const S = loadAnchor(styleFile);
    if (S) {
      fs.writeFileSync(styleTxt, styleFile + '\n');
      anchorWhy = `style anchor for your photo (${styleWhy}); the photo ${nameOf(photoFile)} sets subject, layout and key`;
      anchorFile = styleFile; A = S;
    } else { warn.push(`the style anchor ${path.relative(cwd, styleFile) || styleFile} is not an image that decodes: the photo stands without one (--style <gallery name>).`); anchorFile = null; A = null; anchorWhy = 'the photo has no style anchor'; }
  }
  const anchorName = A && anchorFile ? nameOf(anchorFile) : 'none';
  /** the anchor is a picture from the gallery: another subject, a style reference */
  const anchorGallery = !!anchorFile && anchorFile.startsWith(GALLERY);
  if (A) saveImage(path.join(rdir, 'anchor.png'), A.img);
  // the key anchor (optional; the photo when the anchor is one)
  const keyTxt = path.join(roundsDir, 'key.txt');
  /** @type {string | null} */ let keyFile = null;
  if (photoFile) {
    keyFile = photoFile;
    if (opt.key) warn.push(`--key ${opt.key} ignored: your photo takes the key slot (it sets layout and key)`);
  } else if (opt.key) {
    keyFile = resolveKey(String(opt.key), cwd);
    if (!keyFile) throw new UsageError(`--key ${opt.key}: no such key name, gallery name or file (round.mjs --anchors lists them)`);
    fs.writeFileSync(keyTxt, keyFile + '\n');
  } else if (fs.existsSync(keyTxt) && fs.existsSync(fs.readFileSync(keyTxt, 'utf8').trim())) keyFile = fs.readFileSync(keyTxt, 'utf8').trim();
  const keyLabel = keyFile ? `${photoFile ? 'photo' : 'key'} ${nameOf(keyFile)}` : '';
  let K = null, Kn = null;
  if (keyFile) {
    K = Kn = anchorAtScale(loadImage(keyFile), frame.width, frame.height).img;
    const kk = Math.max(1, Math.floor(Math.min(frame.width / K.width, frame.height / K.height)));
    if (kk > 1) K = resizeNearest(K, K.width * kk, K.height * kk);
  }
  /** the key is a gallery picture of another subject: it sets key and mood, never layout, regions or detail */
  const keyMood = !!keyFile && !photoFile && keyFile.startsWith(GALLERY);

  // where to look
  const cw = Math.max(40, Math.min(96, Math.round(Math.max(frame.width, frame.height) / 8))), ch = Math.round((cw * 9) / 16);
  const z = opt.zoom ? Math.max(2, Math.round(num(opt.zoom, 'zoom'))) : 4;
  const crops = [], anchorCrops = [];
  const fp = placesToLook(frame, cw, ch), ap = A ? placesToLook(A.img, Math.min(cw, A.img.width), Math.min(ch, A.img.height)) : null;
  fp.busy.forEach((b, i) => crops.push({ img: crop(frame, b.x, b.y, b.w, b.h), label: `now busy ${i + 1} @${b.x},${b.y}`, at: b }));
  crops.push({ img: crop(frame, fp.calm.x, fp.calm.y, fp.calm.w, fp.calm.h), label: `now calm @${fp.calm.x},${fp.calm.y}`, at: fp.calm });
  if (fp.dark) crops.push({ img: crop(frame, fp.dark.x, fp.dark.y, fp.dark.w, fp.dark.h), label: `now dark @${fp.dark.x},${fp.dark.y}`, at: fp.dark });
  if (A && ap) {
    ap.busy.forEach((b, i) => anchorCrops.push({ img: crop(A.img, b.x, b.y, b.w, b.h), label: `anchor busy ${i + 1}`, at: b }));
    anchorCrops.push({ img: crop(A.img, ap.calm.x, ap.calm.y, ap.calm.w, ap.calm.h), label: 'anchor calm', at: ap.calm });
    if (ap.dark) anchorCrops.push({ img: crop(A.img, ap.dark.x, ap.dark.y, ap.dark.w, ap.dark.h), label: 'anchor dark', at: ap.dark });
  }
  // numbers that point at the usual gaps (look.mjs has the full set)
  const fs1 = lookStats(prep(frame)), as1 = A ? lookStats(prep(A.img)) : null, ks1 = K ? lookStats(prep(K)) : null;
  fs1.width = frame.width; fs1.height = frame.height;
  // the largest one-colour region: where it is (never the calm crop's place), on the sheet and in a warning when it
  // is past the limit the plain lever's gap uses (2.5 % of the frame, or 1.2x the anchor's own)
  const flatAt = flatWhere(fs1), flatMax = Math.max(2.5, ((as1 && as1.largestFlat) || 0) * 1.2), flatOver = !sheetKind && !!flatAt && fs1.largestFlat > flatMax;
  if (flatOver) {
    const b = /** @type {any} */ (fs1).largestBox, w = Math.min(frame.width, Math.max(cw, Math.min(3 * cw, b.w + 8))), h = Math.min(frame.height, Math.max(ch, Math.min(2 * ch, b.h + 8)));
    const at = { x: Math.max(0, Math.min(frame.width - w, Math.round(b.x + b.w / 2 - w / 2))), y: Math.max(0, Math.min(frame.height - h, Math.round(b.y + b.h / 2 - h / 2))), w, h };
    crops.push({ img: crop(frame, at.x, at.y, at.w, at.h), label: `now flat @${b.x},${b.y} ${b.w}x${b.h}`, at });
    if (SCENE.includes(kind)) warn.push(`FLAT REGION — one colour holds ${fs1.largestFlat.toFixed(1)} % of the frame (${f2(flatMax)} % at most): ${flatAt}; the "now flat" crop on the sheet shows it. Give it 2–4 large value steps: a form for the key to model, a far shape a step off the haze, a soft pattern in the surface's own u, v, or light that crosses it (surfaces.md, primitives.md; the plain lever).`);
  }
  /** @type {string[]} */ const figureNotes = [];
  // a sheet: each view against its own cell (the views lever asks for 60–80 % of the cell's height)
  const grid = sheetKind ? sheetGrid(boxes, frame.width, frame.height, sheetInfo) : null;
  if (grid) figureNotes.push(`  views: ${boxes.length} box(es) on ${grid.cols} x ${grid.rows} cells of ${grid.cellW}x${grid.cellH} px (the frame over that grid; ${grid.by}) → a view fills 60–80 % of its cell's height (characters.md §19)`);
  // on a UI screen a box names an element in its state (a button, a row): it is no figure, so it is listed and
  // cropped and not put to the figure checks; a figure on such a screen says so with a role (boxes() row { role })
  const isElement = (/** @type {any} */ b) => kind === 'ui' && !b.role;
  const figBoxes = boxes.filter((/** @type {any} */ b) => !isElement(b));
  for (const b of boxes) {
    if (isElement(b)) { figureNotes.push(`  element ${b.name}${b.state ? ` [${b.state}]` : ''}: ${Math.round(b.w)}x${Math.round(b.h)} px`); continue; }
    // a figure's size is judged against the frame's SHORTER side (the unit every size scales by: core/scale.js), so a
    // portrait or square frame does not call a hero small because the frame is tall
    const side = Math.min(frame.width, frame.height), pctH = (100 * b.h) / side;
    if (sheetKind) { figureNotes.push(`  view ${b.name}: ${Math.round(b.w)}x${Math.round(b.h)} px = ${grid ? `${Math.round((100 * b.h) / grid.cellH)} % of its cell's height, ` : ''}${pctH.toFixed(0)} % of ${side === frame.height ? 'H' : 'the shorter side (W)'}`); continue; }
    figureNotes.push(`  box ${b.name}: ${Math.round(b.w)}x${Math.round(b.h)} px = ${pctH.toFixed(0)} % of ${side === frame.height ? 'H' : 'the shorter side (W)'}${pctH < 6.5 ? '  <- small: a game hero is 24–32 px at 360 (7–9 % of H), a scene\'s subject 11–18 % of H (characters.md §1)' : ''}`);
  }
  // the lit-frame check of every figure (the page's own check with exact masks when it has one)
  /** @type {ReturnType<typeof figureRows>} */
  let figs = [];
  try { figs = figureRows(Array.isArray(pageFigs) ? pageFigs : await figuresOnFrame(frame, figBoxes), frame, boxes); } catch (e) { figureNotes.push(`  figure check skipped: ${/** @type {any} */ (e).message}`); }
  if (figs.length) {
    figureNotes.push(`  figures on the lit frame (characters.md §0.6${Array.isArray(pageFigs) ? ', exact masks' : ', no masks: a hint'}):`);
    for (const f of figs.slice(0, sheetKind ? 24 : 6)) figureNotes.push(`    ${figureLine(f)}`);
    for (const l of figureAdviceLines(figs)) figureNotes.push(`    ${l}`);
  } else if (figBoxes.length) figureNotes.push('  figures: a body plan (characters.md §0), checked at 1× on the lit frame (§0.6); the box crops are on the sheet');
  const want = opt.box ? boxes.find((/** @type {any} */ b) => b.name === opt.box) : null;
  if (opt.box && !want) figureNotes.push(`  --box ${opt.box}: no such box (scene boxes(): ${boxes.map((/** @type {any} */ b) => b.name).join(', ') || 'none'})`);
  // a sheet crops EVERY cell's box (each view is a figure of its own), in the page's order; a scene its 2 tallest
  const drawn = [...boxes].filter((/** @type {any} */ b) => b.w > 0 && b.h > 0);
  const boxCrops = want ? [want] : opt.box ? [] : sheetKind ? drawn.slice(0, 12) : drawn.sort((/** @type {any} */ a, /** @type {any} */ b) => b.h - a.h).slice(0, 2);
  for (const bx of boxCrops) {
    const bxX = bx.vx ?? bx.x, bxY = bx.vy ?? bx.y;
    const w = Math.max(cw, Math.ceil(bx.w) + 8), h = Math.max(ch, Math.ceil(bx.h) + 8);
    const c = crop(frame, Math.round(bxX + bx.w / 2 - w / 2), Math.round(bxY + bx.h / 2 - h / 2), w, h);
    crops.push({ img: c, label: `now ${bx.name}`, at: { x: bxX, y: bxY, w: bx.w, h: bx.h } });
  }
  const seamW = seamWarning(kind, facts?.seam, { cwd, codeTime: codeTime(cwd) });
  if (seamW) gate('seam', seamW, 'ref.mjs formats 5');
  const palTop = Array.isArray(pagePalettes) && pagePalettes.length ? pagePalettes.reduce((a, b) => (b.count > a.count ? b : a)) : null;
  if (palTop && palTop.count > PALETTE_MAX) gate('palette', `PALETTE — the page's palette "${palTop.name}" holds ${palTop.count} colours; ${PALETTE_MAX} fit: the ones past that are dropped and their tones snap to a neighbour. Merge ramps or drop steps (paletteBudget in engine/gfx/palette.js says what each ramp adds).`, 'ref.mjs light 14');
  else if (palTop && palTop.count > PALETTE_NEAR) notes.push(`palette "${palTop.name}": ${palTop.count} of ${PALETTE_MAX} colours, ${PALETTE_MAX - palTop.count} left (read from the page). Past ${PALETTE_MAX} the page fails when it loads.`);
  if (pstats && pstats.dropped > 0) warn.push(`the light budget faded ${pstats.dropped} of ${pstats.candidates} lights this frame (budget ${pstats.budget}; the console line names them). Mark the key light addLight({ important: true, name }), merge small lights (light.md).`);
  if (pstats && pstats.ceiling > 0) warn.push(`the fill is ${Math.round(100 * pstats.ceiling)} % of the key (ambient.near against the sun + the strongest light; past 50 % lit and shaded sides sit under a stop apart): lower ambient.near or raise the key (light.md, flat light).`);
  if (pstats && pstats.inSolid > 0) gate('light-in-solid', `${pstats.inSolid} light(s) sit inside a play-plane occluder: back walls, building fronts and furniture take occ 0, only ground and real solids occ 255: in a material, cast 'none' for what a light stands in front of and 'slab' for what must block it (light.md).`, 'ref.mjs light 15');

  const k = Math.max(1, Math.floor(Math.min((K ? 1000 : 700) / Math.max(frame.width, A ? A.img.width : 0), 520 / Math.max(frame.height, A ? A.img.height : 0))));
  // the minute on the sheet and in the LOG is the one the clock line shows
  const elapsedR = shown.min;
  const title = `round ${n}  min ${elapsedR}/${budget}  ${A ? `anchor ${anchorName}` : 'no anchor: the spec and the plan'}${keyFile ? `  ${keyLabel}` : ''}  (${k}x, crops ${z}x)`;
  const sheet = composeSheet({ anchor: A ? A.img : null, frame, key: K, keyLabel, albedo, light: sheetKind ? null : light, crops, anchorCrops, k, z, title, labels: [`anchor ${anchorName}`, `now ${tag}`] });
  const sheetPath = path.join(rdir, 'sheet.png');
  saveImage(sheetPath, sheet);
  let prevNote = '';
  const prevFinal = path.join(rf(n - 1), 'final.png');
  let change = NaN, vsTwoBack = null;
  if (n > 1 && fs.existsSync(prevFinal)) {
    const pv = decodePNG(fs.readFileSync(prevFinal));
    change = frameChange(pv, frame);
    const vs = createImage(pv.width * k + frame.width * k + 18, Math.max(pv.height, frame.height) * k + FONT_H + 15, [17, 17, 17, 255]);
    blit(vs, k > 1 ? resizeNearest(pv, pv.width * k, pv.height * k) : pv, 6, 6);
    blit(vs, k > 1 ? resizeNearest(frame, frame.width * k, frame.height * k) : frame, 12 + pv.width * k, 6);
    drawText(vs, 6, 9 + pv.height * k, `r${String(n - 1).padStart(2, '0')} (before)`, [200, 200, 200, 255]);
    drawText(vs, 12 + pv.width * k, 9 + frame.height * k, `${tag} (now)`, [200, 200, 200, 255]);
    saveImage(path.join(rdir, 'vs-prev.png'), vs);
    prevNote = path.relative(cwd, path.join(rdir, 'vs-prev.png'));
    const two = path.join(rf(n - 2), 'final.png');
    if (n > 2 && fs.existsSync(two)) vsTwoBack = frameChange(decodePNG(fs.readFileSync(two)), frame);
  }

  // the log
  const sheetRel = path.relative(cwd, sheetPath);
  const m = milestones(budget);
  if (!opt['no-log']) {
    if (n > 1) {
      const st = logStatus(logText0, n - 1);
      if (st.open) warn.push(`round ${n - 1} in ${logRel} still has ${st.open} empty difference(s) ("?"). Write them now: round.mjs --note --round ${n - 1} "…" "…" "…" (from r${String(n - 1).padStart(2, '0')}/sheet.png and this sheet).`);
      else if (!st.written && st.last < n - 1) warn.push(`${logRel} has no differences for round ${n - 1}. Every round writes its 3 biggest differences.`);
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(logPath, `${logText0 && !logText0.endsWith('\n') ? '\n' : ''}\n${logStub(n, `min ${elapsedR}/${budget} · vs ${A ? anchorName : 'the spec'}${hud ? ' · hud' : ''} · ${sheetRel}`, elapsed >= captureAt)}`);
  }
  if (decisions && isTemplate(decisions)) gate('decisions', `DECISIONS.md is still the template. Write it now, before more code: ${sheetKind ? 'frame, views, cells, parts, loops' : 'frame, planes, shapes, forms, materials, light, motion'} (SKILL.md "The frame spec"; process.md §2).`, 'ref.mjs process 2');
  if (prevAt && Date.now() / 1000 - prevAt < 60) notes.push(`this round came ${Math.round(Date.now() / 1000 - prevAt)} s after the last: make a bigger change between rounds (one lever, 1–3 changes), not a tweak per round; shot.mjs is the quick check.`);
  const keyOff = !!as1 && (Math.abs(fs1.lumP50 - as1.lumP50) > 0.12 || Math.abs(fs1.satP50 - as1.satP50) > 0.15);
  if (!K && keyOff && as1) notes.push(`the frame's key differs from the anchor's (luma ${f2(fs1.lumP50)} vs ${f2(as1.lumP50)}, sat ${f2(fs1.satP50)} vs ${f2(as1.satP50)}). When the brief sets that mood, judge structure, density, modelling and light handling against the anchor, not key or saturation; for key numbers add a mood anchor: --key <name> (round.mjs --anchors).`);
  // one box per cell is what makes a view a figure of its own: fewer boxes than cells leave views uncropped and unchecked
  const cellsSaid = sheetInfo ? sheetInfo.cells : 0;
  if (sheetKind && !opt.frame && boxes.length && (cellsSaid ? boxes.length < cellsSaid : boxes.length === 1)) notes.push(`the sheet reports ${boxes.length} box(es)${cellsSaid ? ` for its ${cellsSaid} cells` : ''}: a view that has no box of its own is not cropped, sized or checked. Report one box per cell, named <name>:<view> (actorBoxFrom per cell: assets/pages/character.js, characters.md §19).`);
  if (kind === 'character' && !boxes.length && !opt.frame) notes.push('a character deliverable with no actor boxes: report them from the scene (boxes(), characters.md §19) so each figure is cropped and checked on the lit frame.');

  const converged = n > 2 ? convergedReason({ change, prevChange, vsTwoBack, logText: logText0, round: n }) : null;
  const lightIssue = pstats && (pstats.dropped > 0 || pstats.inSolid > 0)
    ? [pstats.inSolid ? `${pstats.inSolid} light(s) inside a solid` : '', pstats.dropped ? `${pstats.dropped} light(s) faded by the budget` : ''].filter(Boolean).join(', ') : null;
  // the light's range over the play band (flat light) and what lives on screen
  const sameSize = (/** @type {any} */ im) => !!im && im.width === frame.width && im.height === frame.height;
  // (a sheet of figures is flat in the light view by design: its figures carry their form tones in the albedo)
  const lrange = !sheetKind && sameSize(light) ? lightStats(prep(light), { z: sameSize(depth) ? depthZ(depth) : null }) : null;
  const flatText = lrange ? flatLightText(lrange) : '';
  if (flatText) { if (SCENE.includes(kind)) gate('flat-light', flatText, lightClips(lrange) ? `ref.mjs ${LOOK.headroom.ref}` : 'ref.mjs light 10'); else warn.push(flatText); }
  const lifeWhy = lifeIssue(kind, lifeSt, piloted);
  // the value structure against the reference: the photo or the builder's own key picture when there is one, else the
  // anchor (a gallery anchor of another key is a style anchor only: its darks are not the brief's). A gallery mood key
  // is another subject: how much of its picture is dark and how low its floor sits follow from what it shows, so
  // nothing is concluded from it; its numbers are printed in a column of their own
  const vsNow = valueStructure(frame), vsAnchor = A ? valueStructure(A.img) : null, vsKey = Kn ? valueStructure(Kn) : null;
  const vsOwn = vsKey && !keyMood ? vsKey : null;
  // a photo's edges may be soft: its detail counts only when it is finer than the style anchor's
  const edgeByAnchor = !!vsOwn && !!photoFile && !!vsAnchor && vsOwn.edge < vsAnchor.edge;
  const vsRef = vsOwn ? (edgeByAnchor && vsAnchor ? { ...vsOwn, edge: vsAnchor.edge, edgeBy: vsAnchor.edgeBy } : vsOwn) : vsAnchor;
  const shortName = (/** @type {string} */ f) => { const nm = nameOf(f); return nm.startsWith('..') ? path.basename(f) : nm; };
  const anchorLabel = anchorFile ? `the anchor ${shortName(anchorFile)}` : 'no reference';
  const vsLabel = vsOwn && keyFile ? `the ${photoFile ? 'photo' : 'key'} ${shortName(keyFile)}` : anchorLabel;
  const vsGated = !sheetKind && !!vsRef && (!!vsOwn || !anchorGallery || !keyOff);
  // a place on the screen is compared only with a picture of this subject: against a gallery anchor the gate names none
  const value = vsGated && vsRef ? valueAgainst(valueGate(vsNow, vsRef), { place: !!vsOwn || !anchorGallery, edgeFrom: edgeByAnchor ? anchorLabel : '' }) : null;
  // what an auto-picked anchor says is advice: it is printed, it opens nothing and moves no lever
  const valueSoft = !vsOwn && anchorAuto;
  const valueLever = value && !valueSoft ? value : null;
  if (value && value.off) warn.push(`VALUE STRUCTURE off ${vsLabel}: ${value.text}.${value.washed ? ' The frame is washed out: cut the haze and air light on the far planes, lower the ambient, and give the near frame and the darkest materials real darks (light.md).' : ''}${valueSoft ? ' An auto-picked anchor is another subject: take what the brief asks of it, it names no lever.' : ' It is the top lever until it closes.'}`);
  // light by depth plane: normals, light range, albedo range, cast shadow
  const dz = sameSize(depth) ? depthZ(depth) : null;
  const bands = Array.isArray(pageLayers) && pageLayers.length ? bandsFromLayers(pageLayers) : dz ? bandsFromDepth(dz) : bandsFromLayers(null);
  const bmap = dz ? bandMap(dz, bands) : null;
  const planes = bmap && (sameSize(normal) || sameSize(light)) ? planeChecks({ band: bmap, bands, normal: sameSize(normal) ? normal : null, light: sameSize(light) ? light : null,
    albedo: sameSize(albedo) ? albedo : null, sun: sameSize(sun) ? sun : null, shadow: sameSize(shadowView) ? shadowView : null,
    material: sameSize(material) ? material : null, unlit: Array.isArray(pageUnlit) ? pageUnlit : null,
    cookie: pstats && Number.isFinite(pstats.cookie) ? pstats.cookie : null }) : null;
  // only a sun view with a cloud cookie on (or unknown): the cast shadow cannot be read from it (shadow × cookie)
  if (planes && sameSize(sun) && !sameSize(shadowView) && planes.some((p) => p.name === 'play' && !Number.isFinite(p.shadow))) notes.push("cast shadow not measured: only the sun view (shadow × the cloud cookie) is at hand and the cookie is on or unknown; pass --shadow <png> (the 'shadow' view).");
  const hints = planes && !sheetKind ? planeHints(planes, { daylight: fs1.planeLight > 35 }) : [];
  /** the unlit px were told apart (the material view and the page's unlit ids): a flat plane is flat where light could model it */
  const unlitKnown = sameSize(material) && Array.isArray(pageUnlit);
  for (const hn of hints.slice(0, 3)) {
    if (hn.id === 'normals') {
      const t = `FLAT PLANE — ${hn.text}. Give every surface on it a FORM (a pitched or yawed plane, a round, a ridged or facet modifier: formPlane, formRound, formRidged) so each px carries a normal and the key models it (surfaces.md, light.md).${unlitKnown ? '' : ' Px of an unlit material count as flat here (the material view was not read): where the flat part is unlit on purpose, say so in the notes.'}`;
      if (SCENE.includes(kind)) gate('flat-plane', t, 'ref.mjs light 12'); else warn.push(t);
      continue;
    }
    warn.push(hn.id === 'painted' ? `PAINTED SHADE? — ${hn.text}. Keep the local colour in the albedo and let the form's normals, the key and cast shade make the dark side (light.md).`
        : `NO CAST SHADOW — ${hn.text}. Surfaces that should cast take material cast 'slab' (occ 255) or 'form'; set the key with keyLight so its direction, length and cast distance agree (light.md).`);
  }
  // the still-camera motion cover: where anything moves at all
  /** @type {any} */ let cover = null;
  /** @type {ReturnType<typeof massMotion> | null} */ let mass = null;
  if (stillFrames && stillFrames.length > 1) {
    const c = motionCoverage(stillFrames, { cams: stillCams, band: bmap, bandNames: bands.map((b) => b.name) });
    // a sample pair whose camera moved past a quarter of the frame cannot be registered: it is left out and said;
    // with none left the cover is NOT measured (never "nothing is static")
    if (!c.pairs) notes.push(`motion cover not measured: the camera moved more than a quarter of the frame between every sample (${c.skipped} pair(s)). Shoot it at a view where the camera holds, or pass --still-frames from a still camera.`);
    else cover = { share: +c.share.toFixed(1), pxShare: +c.pxShare.toFixed(2), cols: c.cols, rows: c.rows, bands: c.bands.map((b) => ({ ...b, share: +b.share.toFixed(1) })),
      regions: c.regions.map((r) => ({ ...r, share: +r.share.toFixed(1) })), dead: c.dead, alive: Array.from(c.alive), frames: c.frames, seconds: opt.frame ? null : stillSec, moved: c.moved, meanChangedPx: Math.round(c.mean),
      pairs: c.pairs, skipped: c.skipped, unknownPct: +c.unknownPct.toFixed(1), maxMove: c.maxMove };
    // by area, and per large mass (a plane that fills 8 % of the frame): does it move at all
    if (c.pairs) mass = massMotion(c.heat, frame.width, frame.height, { band: bmap, bandNames: bands.map((b) => b.name), frames: c.moved ? null : stillFrames });
  }
  const coverWhy = coverageIssue(kind, cover);
  if (coverWhy) warn.push(`LIFE: ${coverWhy}. Kits count what is simulated; this is WHERE nothing moves: give every static plane something that moves in its own layer px (a drift, a bob, a turn, a sway)${LIFE_DOC ? ' (life.md §1)' : ''}.`);
  if (mass && mass.text && ['game', 'loop', 'film'].includes(kind)) warn.push(`STILL MASS — ${mass.text}. Tile cover counts a tile when a few px in it change; a mass moves when its own surface does: slow drift between its rows or bands, marks that travel over it, light that crosses it, all in its own layer px${LIFE_DOC ? ' (life.md §1)' : ''}.`);
  // ---- the rows that name a place (lib/measure.mjs)
  // the picture this frame is meant to match in layout: the key / photo, or the user's own anchor (never a gallery style anchor)
  // (a gallery mood key shows another subject: its places are not this frame's)
  const layoutRef = Kn && !keyMood ? Kn : A && !anchorGallery ? A.img : null;
  // shapes are read on the ALBEDO view when there is one: on the lit frame the bands of a light are one-colour regions too
  const repOnAlbedo = sameSize(albedo);
  const repPic = layoutRef || (A ? A.img : null);
  const repNow = repetition(repOnAlbedo ? albedo : frame, { band: bmap, bandNames: bands.map((b) => b.name) }), repRef = repPic ? repetition(repPic) : null;
  const rep = repetitionGate(repNow, repRef);
  // (the views of one figure are the same shapes by design: a sheet is not read for repetition or stamped objects)
  if (rep.gap > 0 && !sheetKind) warn.push(`REPETITION — ${rep.text}. A field stamped from one shape reads as mechanical: vary the size widely (1 : 4 and more), break and overlap the outlines, merge neighbours, and take the shapes off shared baselines; draw what recurs from one recipe with a seed per instance (stampSet, fieldOn), silhouette first (surfaces.md).`);
  // straight level edges behind the play plane: said, never counted (a horizon and the bands of calm water are ruled by nature)
  if (!sheetKind && kind !== 'ui') for (const r of rep.ruled.slice(0, 2)) warn.push(`RULED EDGE — ${r.text} (ref.mjs ${LOOK['ground-face'].ref}).`);
  // whole objects: areas of the frame that are a px-for-px copy of another part of it (lib/region.mjs)
  // (px where nothing was drawn — the empty sky band of the depth view — hold no object: the streaks of a shaft or
  // the steps of a glow over them are light, and light repeats without anything being stamped. They are levelled
  // to one tone before the measure.)
  // (on the ALBEDO view when there is one: on the lit frame every copy takes its own light, and the ends of the
  // shadows of one key are alike without anything being stamped)
  const stampNow = stampedObjects(withoutSky(repOnAlbedo ? albedo : frame, bmap, bands)), stampRef = layoutRef ? stampedObjects(layoutRef) : null;
  const stampOpen = stampNow.flagged && kind !== 'ui' && !sheetKind && stampNow.share > (stampRef ? stampRef.share * 1.5 + 1 : 0);
  const stampTop = stampNow.sets[0];
  /** @type {{ share: number, ref: number | null, offsets: number, copies: number, flagged: boolean, gap: number, text: string, where: string, groups: any[] }} */
  const objects = { share: stampNow.share, ref: stampRef ? stampRef.share : null, offsets: stampNow.sets.length, copies: stampNow.copies, flagged: stampOpen,
    gap: stampOpen ? +Math.max(0.1, (stampNow.share - OBJECTS.copyShare) / OBJECTS.share100).toFixed(3) : -1, text: stampOpen ? stampNow.text : '',
    where: stampOpen && stampTop ? `the ${regionAt((stampTop.box[0] + stampTop.box[2] / 2) * frame.width, (stampTop.box[1] + stampTop.box[3] / 2) * frame.height, frame.width, frame.height)}` : '', groups: [] };
  if (stampOpen) warn.push(`OBJECTS — ${stampNow.text} (surfaces.md, recipes).`);
  // ---- the plan: every named region by what it is made of, and the whole shapes of one group
  /** @type {any} */ let regions = null;
  /** @type {any} */ let plan = null;
  /** what the plan itself says of the ground's cut face (lib/plan.mjs planNotes; refkit plan and plan-check print it once) @type {string[]} */ let planSaid = [];
  /** the light lever is marked n/a: a region whose worst number is the light's is accepted, not off */
  const lightNa = ll.na.has('light');
  if (planFile) {
    const planRel = path.relative(cwd, planFile) || planFile;
    try { plan = JSON.parse(fs.readFileSync(planFile, 'utf8')); } catch (e) { warn.push(`PLAN — ${planRel} cannot be read (${/** @type {any} */ (e).message}): no region rows this round. Write it again: refkit.mjs plan <picture | --brief file> --out ${planRel}.`); }
    if (plan && typeof plan === 'object') {
      const { validatePlan } = await import(pathToFileURL(path.join(SKILL_DIR, 'assets', 'engine', 'world', 'blockout.js')).href);
      const problems = validatePlan(plan);
      if (problems.length) warn.push(`PLAN — ${planRel} has ${problems.length} problem(s), the first: ${problems[0]}. All of them: refkit.mjs plan-check ${planRel}.`);
      try { planSaid = groundNotes((await import('./lib/plan.mjs')).planNotes(plan)); } catch { /* a plan that does not load gives no note */ }
      const pv = planView(plan, frame, shotCam, opt.view !== undefined ? String(opt.view) : null);
      // the reference shows the same view as the frame, unless its shape is the whole scene's
      const sc = Array.isArray(plan.scene) && Array.isArray(plan.size) ? plan.scene[0] / plan.scene[1] : frame.width / frame.height, fa = frame.width / frame.height;
      const refView = layoutRef && pv.box[2] < 0.99 && Math.abs(Math.log(layoutRef.width / layoutRef.height / sc)) < Math.abs(Math.log(layoutRef.width / layoutRef.height / fa)) ? [0, 0, 1, 1] : pv.box;
      const rr = regionCompare(frame, layoutRef, plan, { view: pv.box, refView, shadow: sameSize(shadowView) ? shadowView : null });
      const og = objectRepetition(repOnAlbedo ? albedo : frame, plan, { view: pv.box });
      objects.groups = og.groups;
      if (og.text) { warn.push(`OBJECTS — ${og.text} (surfaces.md, recipes).`); objects.flagged = true; if (!(objects.gap > 1)) { objects.gap = 1; objects.text = og.text; objects.where = `group ${og.groups.find((g) => g.flagged)?.group ?? ''}`; } }
      const against = layoutRef ? vsLabel : `the plan ${planRel} (no reference picture: tone and pattern size only)`;
      /** @type {string | null} */ let regSheet = null;
      if (rr.length) {
        const { regionSheet } = await import('./refkit.mjs');
        regSheet = path.join(rdir, 'regions.png');
        saveImage(regSheet, regionSheet(frame, layoutRef, rr, pv.box, refView));
      }
      const accepted = (/** @type {any} */ r) => lightNa && !r.ok && regionLever(r) === 'light';
      const off = rr.filter((r) => !r.ok && !accepted(r));
      const judged = new Set(rr.map((r) => r.name));
      const skipped = (Array.isArray(plan.regions) ? plan.regions : []).map((/** @type {any} */ r) => String(r && r.name)).filter((/** @type {string} */ nm) => !judged.has(nm));
      regions = { plan: planFile, against, view: pv.box, viewWhy: pv.why, n: rr.length, off: off.length, sheet: regSheet, skipped,
        rows: rr.map((r) => ({ name: r.name, shape: r.shape, ok: r.ok, accepted: accepted(r), worst: r.worst, gap: r.gap, now: r.now, ref: r.ref, hint: r.hint, box: r.box, ...(r.shadow !== undefined ? { shadow: r.shadow } : {}) })) };
      if (off.length) warn.push(`REGIONS — ${off.length} of ${rr.length} named region(s) do not read as ${layoutRef ? 'the reference\'s' : 'planned'}: ${off.slice(0, 3).map((r) => `${r.name} (${r.hint})`).join('; ')}. A region can pass every whole-frame number and still be the wrong material: open ${path.relative(cwd, /** @type {string} */ (regSheet))} (each at 4x${layoutRef ? ' beside the reference\'s' : ''}), say what each is made of, fix the worst first.`);
      else if (!rr.length) notes.push(`the plan ${planRel} names no region the frame shows (regions: [{ name, box, shape }]; view ${pv.box.join(',')}: ${pv.why}).`);
    }
  }
  const layout = layoutRef ? layoutDistance(frame, layoutRef) : null;
  if (layout && layout.gap > 0) warn.push(`LAYOUT off ${vsLabel}: ${layout.text}. The value structure can match while a region is the wrong colour: open the sheet at the regions named and repaint the largest field there toward the reference's colour and shapes.`);
  const far = bmap ? farBand(frame, layoutRef, bmap, bands) : null;
  if (far && far.gap > 0) warn.push(`FAR BAND — ${far.text}. Haze lifts the far planes' darks: keep openings, undersides and the shade side of every form as real darks there (a deeper body step, baked occlusion or key shade on the far layers, a lower haze share), and one or two lit accents (light.md).`);
  // (the mid plane's share against a gallery mood key or an auto-picked anchor is advice, as its darks are: it is
  // kept in round.json, it is no gap of the light lever and it holds nothing open)
  const midRef = ks1 || (vsGated ? as1 : null), midRow = midRef ? { ...midShare(fs1.planeMid, midRef.planeMid), advice: keyMood || valueSoft } : null;
  // the key's motion: the sun (or light) view over the still sample, on px whose albedo never changed
  /** @type {ReturnType<typeof keyMotion> | null} */ let km = null;
  /** @type {(ReturnType<typeof keyMotionGate> & { view: string }) | null} */ let keyRow = null;
  if (stillMore && stillMore.views) {
    const kv = stillMore.views[stillMore.keyView] || [], av = stillMore.views.albedo || [];
    const idx = kv.map((/** @type {any} */ im, /** @type {number} */ i) => (sameSize(im) && sameSize(av[i]) ? i : -1)).filter((/** @type {number} */ i) => i >= 0);
    if (idx.length >= 2) {
      km = keyMotion(idx.map((/** @type {number} */ i) => kv[i]), { albedos: idx.map((/** @type {number} */ i) => av[i]) });
      keyRow = { ...keyMotionGate(km, pstats ? { cookie: pstats.cookie, drift: pstats.drift } : null, { view: stillMore.keyView, seconds: stillSec }), view: stillMore.keyView };
      if (keyRow.claimed && keyRow.gap > 0) warn.push(`KEY STILL — ${keyRow.text}. What stats.key reports is what the env asks for, not what is seen: raise the cookie's contrast, let its shade cross the play plane, and give the planes behind a cookie placed in their own layer px (rigid) until the light view changes (light.md).`);
    }
  }
  // figures over the still sample, per state and part (the whole clip: record.mjs --game)
  /** @type {ReturnType<typeof figureClip> | null} */ let fclip = null;
  if (stillMore && stillFrames && stillMore.actors && stillMore.actors.length === stillFrames.length) {
    try {
      const rd = await import(pathToFileURL(path.join(SKILL_DIR, 'assets', 'engine', 'anim', 'readable.js')).href);
      fclip = figureClip(stillFrames.map((f, i) => ({ frame: f, boxes: stillMore.actors[i].boxes, states: stillMore.actors[i].states, page: stillMore.actors[i].figs, t: i })), rd);
      for (const p of fclip.problems.slice(0, 3)) warn.push(`FIGURE OVER THE SAMPLE — ${p}. A figure is judged in every state it shows, not at one moment: ${figureAdvice(p)} (characters.md).`);
    } catch (e) { notes.push(`figures over the sample not checked: ${/** @type {any} */ (e).message}`); }
  }
  const rows = { repetition: rep, objects, regions, layout, farBand: far, mid: midRow, keyMotion: keyRow, mass, figureClip: fclip };
  const regionsFor = regions && regions.n ? { sheet: path.relative(cwd, regions.sheet), n: regions.n, off: regions.off, names: regions.rows.filter((/** @type {any} */ r) => !r.ok && !r.accepted).map((/** @type {any} */ r) => r.name) } : null;
  // ---- the look list: what this round measured of it (lib/measure.mjs lookChecks on the views; the newest recording's
  // facts; the page's figure rows whose problem starts with a look id), the ticks in the LOG, and what stays open
  /** @type {{ id: string, ok: boolean, measure: string, stale?: boolean }[]} */ const lookRows = [];
  /** @type {any} */ let trace = null;
  if (tracing) {
    const tr = await tracing, hero = entry && Array.isArray(entry.boxes) ? entry.boxes.find((/** @type {any} */ b) => b && b.role === 'hero') || entry.boxes[0] : null;
    if (tr) trace = { ...tr, view: [frame.width, frame.height], ...(hero && Number.isFinite(hero.w) ? { w: hero.w } : {}), ...traceOff(hero, entry ? entry.x : null) };
    else notes.push('walks-through not measured: main.js beside the page did not run in Node with a direction held (node $S/scripts/node-run.mjs main.js --hold right --ticks 1800 --trace 60 says why).');
  }
  try {
    const got = lookChecks({ kind, size: { width: frame.width, height: frame.height }, views: { final: frame, albedo, light, depth, normal, shadow: shadowView, prelut, material },
      bands, plan, view: regions ? regions.view : undefined, lights: lightsInView(pageLights, shotCam, pageLayers), boxes, env: pageEnv || undefined, unlit: Array.isArray(pageUnlit) ? pageUnlit : undefined, trace,
      .../** @type {any} */ ({ entry }) });
    for (const r of Array.isArray(got) ? got : []) if (r && Object.hasOwn(LOOK, String(r.id))) lookRows.push({ id: String(r.id), ok: !!r.ok, measure: String(r.measure ?? '') });
  } catch (e) { notes.push(`the measured look items were not checked this round: ${/** @type {any} */ (e).message}`); }
  const factsLook = captureLook(cwd, codeTime(cwd));
  if (factsLook) lookRows.push(...factsLook.rows);
  for (const f of figs) for (const p of f.problems) { const hit = /^([a-z][a-z0-9-]*): (.+)$/s.exec(p); if (hit && Object.hasOwn(LOOK, hit[1])) lookRows.push({ id: hit[1], ok: false, measure: `${f.name}: ${hit[2].trim()}` }); }
  const ticks = tickLog(logText0);
  const look = lookList({ kind, rows: lookRows, ticks });
  for (const it of look) if (it.note && !it.held && it.state !== 'fail') notes.push(`${it.id}: the last recording left its movers UNVERIFIED (${it.note}). This is no pass: ${it.state === 'ticked' ? 'the item is ticked on your word alone' : 'look at each mover at 1× before you tick it'}.`);
  // the plan's own line on the ground's cut face is said again every round until the ground-face look item is ticked:
  // it is read from plan.json, not measured on the frame, so it is advice and the look at the frame closes it
  if (planSaid.length && !ticks.has('ground-face')) for (const l of planSaid) warn.push(`PLAN — ${l}. The plan says this (${path.relative(cwd, /** @type {string} */ (planFile)) || planFile}); the frame is not measured for it: look at the cut face${route.look.includes('ground-face') ? ', then round.mjs --tick ground-face "what shows it" ends this line' : ''}.`);
  for (const it of look) if (it.state === 'fail') { warn.push(it.text); counted.add(it.text); }
  // a measured item that fails is un-ticked: the tick was for another frame
  const unticked = look.filter((it) => it.state === 'fail' && ticks.has(it.id));
  if (unticked.length && !opt['no-log']) fs.appendFileSync(logPath, unticked.map((it) => `UNTICK ${it.id}: round ${n} measures ${it.measure}\n`).join(''));
  // figures that fail the page's own lit check with exact masks gate (a figure whose only problems are look items is in the look list)
  /** @type {typeof figs} */ let badFigs = [];
  if (Array.isArray(pageFigs)) {
    const own = (/** @type {typeof figs[number]} */ f) => f.problems.filter((p) => { const hit = /^([a-z][a-z0-9-]*): /.exec(p); return !(hit && Object.hasOwn(LOOK, hit[1])); });
    const bad = badFigs = figs.filter((f) => !f.off && !f.ok && (own(f).length || !f.problems.length));
    // the cure follows what failed: a head of one value, or a face that does not read, is not cured by stepping a
    // part off what is behind it
    const heads = bad.length > 0 && bad.every((f) => (own(f)[0] || '').startsWith('head: ')), faces = bad.length > 0 && bad.every((f) => /^(head|face): /.test(own(f)[0] || ''));
    if (bad.length) gate('figures', `FIGURES — ${bad.length} of ${figs.filter((f) => !f.off).length} figure(s) fail the lit check with exact masks: ${bad.slice(0, 3).map((f) => `${f.name} (${(own(f)[0] || 'fails').split(':')[0]})`).join(', ')}. ${heads ? HEAD_CURE : faces ? FACE_CURE : 'Each part stands off what is behind it at 1× on the lit frame: step its ramp, or move the thing behind it'} (characters.md §0.6).`, 'ref.mjs characters 0.6');
  }
  // how much of the frame each fault of the light and of the figures holds: the larger one is worked first
  const shares = faultShares({ pixels: frame.width * frame.height, light: lrange, flatLight: !!flatText && SCENE.includes(kind), planes, hints: SCENE.includes(kind) ? hints.slice(0, 3) : [], look,
    figures: badFigs.map((f) => { const bx = boxes.find((/** @type {any} */ q) => q && q.name === f.name); return { px: f.px, w: bx ? bx.w : 0, h: bx ? bx.h : 0 }; }),
    regions: regions ? regions.rows : null, view: regions ? regions.view : null });
  const mid = (/** @type {any} */ b) => (b ? regionAt(b.x + b.w / 2, b.y + b.h / 2, frame.width, frame.height) : '');
  const gaps = leverGaps({ kind, stats: fs1, anchorStats: as1 || {}, light: lrange, lightIssue, value: valueLever, planeHints: hints, cover, life: lifeSt, piloted, figures: figs, pilot: pilotWhy, rows, look,
    calmRegion: mid(fp.calm) && `the calm crop, ${mid(fp.calm)}`, darkRegion: mid(fp.dark) && `the dark crop, ${mid(fp.dark)}` });
  const ch1 = chooseLever({ kind, noSound, boxes: figBoxes, frameH: Math.min(frame.width, frame.height), stats: fs1, anchorStats: as1 || {}, figures: figs, spent: [...ll.spent.keys()], worked: ll.worked,
    current: lightIssue || (valueLever && valueLever.off) ? null : current, run, shown: leverShown, lightIssue,
    light: lrange, life: lifeSt, piloted, cover, value: valueLever, planeHints: hints, gaps, reopen: true, na: ll.na, lead: leadLever(gating, look, shares) });
  const repeat = repeatedDiff(logText0, n);
  // what is open: the warnings that gate, the look items not ticked, and the lever's own gap by the numbers that count
  // (the region, object and repetition rows are advice: they rank the levers, they hold nothing open)
  const inRounds = !!rework || /^marked COMPLETE/.test(complete || '') || (!!complete && elapsed >= m.firstLo) || elapsed >= m.firstHi;
  const gapsCounted = leverGaps({ kind, stats: fs1, anchorStats: as1 || {}, light: lrange, lightIssue, value: valueLever, planeHints: hints, cover, life: lifeSt, piloted, figures: figs, pilot: pilotWhy,
    rows: { ...rows, repetition: null, objects: null, regions: null }, look });
  const open = openList({ gating, look, lever: inRounds && elapsed < captureAt ? ch1.lever : null, gaps: gapsCounted, shares });
  const ns = nextStep({ elapsed, budget, round: n, sheet: sheetRel, logPath: logRel, anchor: A ? anchorName : null, complete, converged, lever: ch1.lever, kind,
    open: { n: open.length, first: open[0]?.text, ref: open[0]?.ref, how: lookHow(open[0]), beside: openBeside(open, shares) }, list: { n: look.length, open: look.filter((it) => it.state === 'open' || it.state === 'fail').map((it) => it.id) }, clockNote: `CLOCK: started ${hhmm(clock.start)}, read from ${clockFile}.`, regions: regionsFor,
    allSpent: ch1.lever ? null : ch1.spent, repeat, captureAt, capture, rework });
  const keyRows = new Set(['planeDark', 'planeMid', 'planeLight', 'lumP50', 'satP50']);
  const json = {
    round: n, at: Math.floor(Date.now() / 1000), elapsedMin: +elapsed.toFixed(2), budgetMin: budget, pct: ns.pct, phase: ns.phase, verdict: ns.verdict, nextRoundAt: ns.nextRoundAt, clock: clockFile,
    kind, kindFrom: kindWhy, open, shares, look: { rows: lookRows, items: look.map((it) => ({ id: it.id, state: it.state, measure: it.measure })) },
    complete, converged, change: Number.isFinite(change) ? +change.toFixed(3) : null, lever: ns.phase === 'rounds' ? ch1.lever : null, levers: { open: ch1.open, spent: ch1.spent, worked: ll.worked, kept: ch1.kept, reopened: ch1.reopened ?? null },
    gaps, value: { now: vs(vsNow), ref: vsRef ? vs(vsRef) : null, against: vsLabel, gated: vsGated, advice: valueSoft, off: !!(value && value.off), washed: !!(value && value.washed), items: value ? value.items : [],
      ...(keyMood && vsKey && keyFile ? { key: { name: nameOf(keyFile), dark: +vsKey.dark.toFixed(2), p5: vsKey.p5, judged: false } } : {}) },
    planes, planeHints: hints, cover,
    palettes: pagePalettes,
    rows: { repetition: { on: repOnAlbedo ? 'albedo' : 'final', cells: repNow.cells, share: repNow.share, shapes: repNow.shapes, rows: repNow.rows, ref: repRef ? repRef.share : null, limit: rep.limit, gap: rep.gap, planes: repNow.planes, byRegion: repNow.byRegion, items: rep.items.slice(0, 4), ruled: rep.ruled },
      objects, regions,
      layout: layout ? { dE: layout.dE, offShare: layout.offShare, gap: layout.gap, regions: layout.regions } : null, farBand: far, mid: midRow,
      keyMotion: km && keyRow ? { ...km, gap: keyRow.gap, claimed: keyRow.claimed, view: keyRow.view, text: keyRow.text } : null, mass,
      figureClip: fclip ? { samples: fclip.samples, gap: fclip.gap, figures: fclip.figures, problems: fclip.problems } : null },
    repeat, captureAt, capture: { ...capture, file: facts?.file ?? null }, hud,
    anchor: { file: A ? anchorFile : null, name: anchorName, why: anchorWhy, auto: anchorAuto, scale: A ? A.how : null, width: A ? A.img.width : null, height: A ? A.img.height : null }, photo: photoFile,
    key: keyFile ? { file: keyFile, name: nameOf(keyFile) } : null,
    frame: { width: frame.width, height: frame.height }, zoom: { sheet: k, crops: z },
    crops: crops.map((c) => ({ label: c.label, ...c.at })), anchorCrops: anchorCrops.map((c) => ({ label: c.label, ...c.at })),
    boxes, figures: figs, lightStats: pstats, lightRange: lrange, life: lifeSt ?? null, piloted, pageWarnings: pageWarn, planNotes: planSaid,
    numbers: Object.fromEntries(ROWS.map(([, id]) => [id, { now: fs1[id], anchor: as1 ? as1[id] : null, ...(ks1 ? { key: ks1[id] } : {}) }])), sheet: sheetPath, warnings: warn, advice: warn.filter((w) => !counted.has(w)), notes, next: ns.block,
  };
  fs.writeFileSync(path.join(rdir, 'round.json'), JSON.stringify(json, null, 2));

  console.log(`round ${n} — kind: ${kind} (${kindWhy}) — ${clockLine} — ${ns.verdict}`);
  if (pageLine) console.log(pageLine);
  console.log(`anchor: ${A ? `${anchorName} (${anchorWhy}; ${A.how})` : `none (${anchorWhy}): the frame spec and the plan are the target. --anchor <picture | gallery name> names one, --anchor auto takes the closest engine render as a style anchor`}${keyFile && !photoFile ? `; key: ${nameOf(keyFile)}${keyMood ? ' (a mood key: another subject; its key rows, dark share and L p5 are shown in a column, nothing is judged against it)' : ''}` : ''}`);
  console.log(`numbers (now${as1 ? ' | anchor' : ''}${ks1 ? ` | ${photoFile ? 'photo' : 'key'}` : ''}${opt.calm || opt.dark ? `; look.mjs ${[opt.dark ? '--dark' : '', opt.calm ? '--calm' : ''].filter(Boolean).join(' ')} bands` : ''}):`);
  // (a sheet of views is plain paper under an even light, with one figure drawn several times: the rows that judge a
  // scene's flat areas, value planes, light, repetition and stamped objects say nothing of it and are left out)
  for (const [label, id, what] of ROWS) if (!sheetKind || id === 'palette') console.log(`  ${label.padEnd(15)} ${f2(fs1[id]).padStart(5)}${as1 ? ` | ${f2(as1[id]).padStart(5)}` : ''}${ks1 ? ` | ${keyRows.has(id) ? f2(ks1[id]).padStart(5) : '    –'}` : ''}   ${what}`);
  if (!sheetKind && Number.isFinite(fs1.largestFlat)) console.log(`  ${'largest flat %'.padEnd(15)} ${f2(fs1.largestFlat).padStart(5)}${as1 ? ` | ${f2(as1.largestFlat).padStart(5)}` : ''}${ks1 ? '    –'.padStart(8) : ''}   the largest region of one colour (non-dark)${flatAt && fs1.largestFlat >= 1 ? `: ${flatAt}` : ''} → over ${f2(flatMax)} % it reads as empty: the plain lever`);
  if (sheetKind) console.log('  (a sheet of views: the scene rows — flat areas, value planes, value structure, light by plane, repetition, stamped objects — are not read; each view is judged by its own rows below)');
  if (ks1 && as1) console.log(`  structure rows (flat, contrast, colours): judge against the anchor; key rows (planes, luma, sat): ${keyMood ? 'beside the mood key\'s (another subject: its luma and saturation are the mood, its plane shares are its own picture\'s)' : `against the ${photoFile ? 'photo' : 'key'}`}`);
  if (lrange && Number.isFinite(lrange.range)) for (const l of lightRangeRows(lrange, sameSize(depth))) console.log(l);
  const vsCol = (/** @type {number} */ v) => (vsRef ? ` | ${f2(v).padStart(5)}` : '');
  // a gallery mood key's own darks stand in a last column: shown, never judged (its detail is not shown at all)
  const moodCol = (/** @type {number} */ v) => (keyMood && vsKey ? ` | ${f2(v).padStart(5)}` : '');
  if (!sheetKind) {
    console.log(`  ${'dark share %'.padEnd(15)} ${f2(vsNow.dark).padStart(5)}${vsCol(vsRef ? vsRef.dark : NaN)}${moodCol(vsKey ? vsKey.dark : NaN)}   px with Oklab L < .2${vsRef ? `, against ${vsLabel}${vsGated ? (valueSoft ? ' (advice: another subject)' : '') : ' (not gated: a gallery anchor of another key)'}` : ''}${keyMood && keyFile ? `; last column: the mood key ${shortName(keyFile)}, another subject (how much of a picture is dark and how low its floor sits follow from what it shows): shown, not judged` : ''} → the VALUE STRUCTURE: real darks near, less haze and ambient (light.md §10)`);
    console.log(`  ${'L p5'.padEnd(15)} ${f2(vsNow.p5).padStart(5)}${vsCol(vsRef ? vsRef.p5 : NaN)}${moodCol(vsKey ? vsKey.p5 : NaN)}   the floor of the values (x100) → a floor far above the reference's is a wash`);
    console.log(`  ${'edge density'.padEnd(15)} ${f2(vsNow.edge).padStart(5)}${vsCol(vsRef ? vsRef.edge : NaN)}${moodCol(NaN)}   mean Sobel of L at a shorter side of 360 px (x100)${edgeByAnchor ? `, against ${anchorLabel} (the photo's own edges are softer)` : ''} → marks at 2–3 scales, lit forms, crisp silhouettes`);
  }
  if (planes && !sheetKind) {
    const pl = planes.filter((r) => !r.sky && r.share >= 1), cast = planes.find((r) => r.name === 'play' && Number.isFinite(r.shadow));
    console.log(`  ${'light by plane'.padEnd(15)} ${pl.map((r) => `${r.name} ${Number.isFinite(r.normals) ? `${Math.round(r.normals)} % normals` : 'normals –'} · ${f2(r.light)} stops${r.unlit >= 1 ? ` (${Math.round(r.unlit)} % of it unlit: not counted)` : ''}`).join(' | ')}   px that carry a normal and the light's range, per depth plane → a flat plane takes one light value (light.md §12)${cast ? `; ${cast.shadow.toFixed(1)} % of the play plane in the key's cast shadow` : ''}`);
  }
  if (cover) {
    const dead = deadText(cover.dead, 3);
    console.log(`  ${'motion cover'.padEnd(15)} ${String(Math.round(cover.share)).padStart(5)} % of ${cover.cols}x${cover.rows} screen tiles change${cover.seconds ? ` over ${cover.seconds} s` : ` over ${cover.frames} frames`} at a still camera${cover.moved ? ` (the camera moved up to ${cover.maxMove} px a sample: taken out per tile${cover.unknownPct >= 1 ? `; ${cover.unknownPct} % of the frame came into view and is not judged` : ''}${cover.skipped ? `; ${cover.skipped} sample pair(s) NOT measured, the camera moved over a quarter of the frame` : ''})` : ''}${cover.bands.length ? ` (${cover.bands.map((/** @type {any} */ b) => `${b.name} ${Math.round(b.share)} %`).join(', ')})` : ''}${dead ? ` · ${dead}` : ''}   → ${COVER.tiles} %+ and no static plane: life = kits + cover`);
  }
  if (mass && cover) console.log(`  ${'motion by area'.padEnd(15)} ${f2(mass.pxShare).padStart(5)} % of px ever change (tiles count a tile when a few px in it do)${mass.masses.length ? ` · large masses: ${mass.masses.map((x) => `${x.name} ${x.moved.toFixed(1)} %${x.verdict === 'moves' ? '' : x.verdict === 'marks' ? ' (marks pass over it)' : x.verdict === 'static' ? ' STATIC' : x.verdict === 'flicker' ? ' FLICKER' : ' barely'}`).join(', ')}${mass.masses.some((x) => Number.isFinite(x.soft)) ? ` · cells that shift in tone: ${mass.masses.map((x) => `${x.name} ${Number.isFinite(x.soft) ? x.soft.toFixed(0) : '-'} %`).join(', ')}` : ''}` : ''}   → every mass over 8 % of the frame moves: 6 %+ of its px change, or 15 %+ of its cells shift in tone (slow soft motion); px that change with no tone travelling are marks passing over it (sparse: fine) or a boil (noise)`);
  if (keyRow && km) console.log(`  ${'key motion'.padEnd(15)} ${f2(km.changed).padStart(5)} % of the static px change in the ${keyRow.view} view over ${stillSec} s${km.region ? ` (most in the ${km.region})` : ''}${keyRow.claimed ? `; the page reports a cookie of ${f2(pstats.cookie)} drifting ${f2(pstats.drift)} px/s` : ''}   → a key that is said to move changes 3 %+ of them`);
  if (!sheetKind) console.log(`  ${'repetition %'.padEnd(15)} ${f2(repNow.share).padStart(5)}${repRef ? ` | ${f2(repRef.share).padStart(5)}` : ''}   shapes that are one silhouette 4 times or more, of ${repNow.shapes}${rep.items[0] ? `; most in ${rep.items[0].where}: ${f2(rep.items[0].share)} %` : ''}${repNow.rows >= 40 && repNow.repeated >= 8 ? `, ${repNow.rows} % of them in rows` : ''} → over ${f2(rep.limit)} % a field reads as stamped${repOnAlbedo ? ' (read on the albedo view: the bands of a light are not shapes' : ' (read on the lit frame: pass --albedo, bands of light count as shapes here'}${repNow.cells ? `; ${repNow.cells} cell(s) of tiled materials left out` : ''})`);
  if (!sheetKind) console.log(`  ${'objects %'.padEnd(15)} ${f2(objects.share).padStart(5)}${objects.ref != null ? ` | ${f2(objects.ref).padStart(5)}` : '        '}   of the frame is a px-for-px copy of another part of it${repOnAlbedo ? ' (read on the albedo view)' : ''}${objects.offsets ? ` (${objects.offsets} offset(s), the largest area at ${objects.copies} places)` : ''} → whole objects stamped: over ${OBJECTS.share100} %, or one area at ${OBJECTS.copies}+ places${objects.groups.length ? ` · plan groups: ${objects.groups.map((/** @type {any} */ g) => `${g.group} ${g.twins} of ${g.n} twins${g.flagged ? ' OFF' : ''}`).join(', ')}` : ''}`);
  if (regions && regions.n) {
    console.log(`  ${'regions'.padEnd(15)} ${String(regions.off).padStart(5)} of ${regions.n} named region(s) off ${regions.against}; view ${regions.view.join(',')} (${regions.viewWhy})${regions.skipped.length ? `; ${regions.skipped.length} of the plan's ${regions.n + regions.skipped.length} not in this view (${regions.skipped.slice(0, 6).join(', ')}): not judged` : ''}   → a gap over 1 is seen; the hint names the primitive that moves the worst number (translate.md)`);
    for (const r of regions.rows) console.log(`    ${r.ok ? 'ok ' : r.accepted ? 'acc' : 'OFF'} ${String(r.name).padEnd(12)} ${String(r.worst).padEnd(11)} ${String(r.now ?? '-').padStart(6)} ${r.ref != null ? `ref ${String(r.ref).padStart(6)}` : ''.padStart(10)}  gap ${Number(r.gap).toFixed(2)}${r.ok ? '' : `  ${r.hint}`}`);
  }
  if (palTop) console.log(`  ${'palette'.padEnd(15)} ${String(palTop.count).padStart(5)} of ${PALETTE_MAX} colours in the page's palette "${palTop.name}" (read from the page)`);
  if (layout) console.log(`  ${'layout dE'.padEnd(15)} ${f2(layout.dE).padStart(5)}         mean colour distance to ${vsLabel} on a ${layout.grid.join('x')} grid; ${Math.round(layout.offShare)} % of the frame off${layout.worst.length ? ` · worst: ${layout.worst.slice(0, 3).map((r) => `${r.name} ${r.dE.toFixed(0)}`).join(', ')}` : ''}   → the regions named are the wrong colour or the wrong shapes`);
  if (far && far.now && !sheetKind) console.log(`  ${'far band'.padEnd(15)} ${f2(far.now.spread).padStart(5)}${far.ref ? ` | ${f2(far.ref.spread).padStart(5)}` : '        '}   L spread (p95 - p5) of the planes behind the play plane${far.ref ? `; its darks at L ${f2(far.now.p10)} | ${f2(far.ref.p10)}` : `; its darks at L ${f2(far.now.p10)}`} → a far band without darks is haze over everything`);
  if (fclip && fclip.figures.length) console.log(`  ${'figures / clip'.padEnd(15)} ${fclip.figures.map(clipLine).join(' | ')}   the lit check and each part's colour distance to what is behind it, per state over ${fclip.samples} samples → no problem in over a third of a state's samples, parts 0.12+`);
  if (lifeSt) console.log(`  ${'life'.padEnd(15)} ${String(lifeSt.active).padStart(5)} on screen (${lifeSt.reactive} reactive) of ${lifeSt.kits} kits · ${lifeSt.lights} lights · ${lifeSt.particles} particles · moved ${f2(lifeSt.moved)} px · reacted ${lifeSt.reacted}${lifeSt.active === 0 && lifeSt.kits > 0 && !piloted ? '   (the page has not ticked: --step 60 counts what is on screen)' : ''}   → ${LIFE_MIN}+ live kits on screen, some reactive${LIFE_DOC ? ' (life.md §1)' : ''}`);
  else if (lifeWhy) console.log(`  ${'life'.padEnd(15)}     –   ${lifeWhy}`);
  for (const l of figureNotes) console.log(l);
  for (const w of pageWarn) console.log(`page warns: ${w}`);
  // a warning that ends in [advice] is not counted as open: it holds no hand-over back
  for (const w of warn) console.log(`WARNING: ${w}${counted.has(w) ? '' : ' [advice]'}`);
  for (const x of notes) console.log(`NOTE: ${x}`);
  if (prevNote) console.log(`before/after: ${prevNote}${Number.isFinite(change) ? ` (${change.toFixed(2)} % of px changed)` : ''}`);
  if (regions && regions.sheet) console.log(`REGIONS (open it and LOOK, each region at 4x): ${path.relative(cwd, regions.sheet)}`);
  console.log(`SHEET (open it and LOOK): ${sheetRel}   [round took ${((Date.now() - t0) / 1000).toFixed(1)} s]`);
  console.log(`== NEXT (${ns.verdict}) ==\n${ns.block.join('\n')}`);
  console.error(`round ${n} STATUS: ${ns.verdict}${ns.phase === 'rounds' && ch1.lever ? `; lever: READ ${ch1.lever.ref} — ${ch1.lever.title}` : ''}`);
  return code;
}

/** The plain numbers of a valueStructure result (no typed arrays). @param {ReturnType<typeof valueStructure>} v */
function vs(v) { return { dark: +v.dark.toFixed(2), p5: v.p5, p50: v.p50, p95: v.p95, edge: +v.edge.toFixed(2) }; }

/** @param {number} v */
function f2(v) { return Number.isFinite(v) ? (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2)) : '–'; }

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) runMain('round', main);
