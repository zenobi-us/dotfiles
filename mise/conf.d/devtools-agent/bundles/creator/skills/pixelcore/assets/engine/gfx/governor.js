// @ts-check
// AUTO light quality — the governor behind renderer.setAutoQuality().
// No WebGL in here: the renderer hands in the clock and a way to switch tiers, so the rules can be run in Node
// (tests feed it simulated frame times).
//
// While it is on, the tier follows the SUSTAINED frame time of the frames really displayed:
//   * frames are judged in windows: `win` (120) frames or `winMs` (2000) ms of frame time, whichever comes first
//     (never fewer than 3 frames). A window is SLOW when more than 10 % of its frames took longer than
//     max(slowMs = 18.5 ms, 1.3 × the best window average seen ON THE FLOOR TIER) — the second term keeps a 50 Hz
//     display, or a machine that cannot do better on any tier, from failing every probe;
//   * `downWins` (2) slow windows in a row step one tier down — about 4 s of trouble: one busy second never does;
//   * EVERY frame counts, however long (treating long frames as "a hidden tab" would leave a machine at 870 ms a
//     frame never judged at all). A long frame is a slow frame; its weight in the average is
//     capped at LONG_MS. Only the gap of a page that really was hidden is skipped: hidden() says so
//     (visibilitychange), and a gap over GAP_MS (20 s) is taken for one;
//   * a machine that is hopelessly slow is not made to wait: when the first frames of a window (at least 3,
//     spanning VERY_SPAN_MS = 1 s — or 2 spanning DIRE_SPAN_MS = 3 s) ALL took longer than VERY_SLOW_MS (66 ms:
//     under 15 fps) the tier drops at once, and STRAIGHT TO THE FLOOR: under 15 fps no middle tier
//     reaches 60 (med costs about 0.6 of high), so stopping there would only double the wait. From 'high' at
//     870 ms a frame that is 'low' after 2.6 s. One frame of DIRE_ONE_MS (2 s) is enough on a
//     tier that has not shown a single fast frame yet (a machine at 9 s a frame is on 'low' after its first judged
//     frame; a 3 s hitch in the middle of play is not such a frame);
//   * a step down that buys nothing is taken back: when the first window on the lower tier is not at least 15 %
//     faster than the window that caused the step, the tier was not the bottleneck (a 50 Hz display, a CPU-bound
//     machine) — the governor returns to the tier it came from ('same') and accepts that frame time as this
//     machine's best: from then on "hopeless" is measured against it too (otherwise a machine that is CPU-bound at
//     100 ms a frame steps down, back, down, back … every few seconds);
//   * a SOFTWARE rasteriser is not measured at all: the renderer starts AUTO on the floor there (renderer.js,
//     gl.js caps.software);
//   * never below `floor` — 'low' unless the caller says otherwise;
//   * a step UP is only tried at a scene load (a transition hides the change), after `upAfterMs` (20 s) of good
//     windows; if the higher tier is then slow it is left again and the wait doubles (up to 16×);
//   * the frames right after a scene load or a tier switch (45 frames or 0.75 s, whichever is over first) and
//     re-renders (settle, bench, calibrate: the renderer does not call frame() for them) are not counted.
//
//   const gov = createGovernor({ tier: () => quality, apply: (q, why) => { … } });
//   gov.set({ floor: 'low' });   each displayed frame: gov.frame(performance.now());   new scene: gov.newScene(now)

export const TIERS = /** @type {Array<'low'|'med'|'high'>} */ (['low', 'med', 'high']);
const LONG_MS = 250, GAP_MS = 20000, VERY_SLOW_MS = 66, VERY_SPAN_MS = 1000, DIRE_SPAN_MS = 3000, DIRE_ONE_MS = 2000;
const HOLD_FRAMES = 45, HOLD_MS = 750;

/**
 * @param {{ tier: () => string, apply: (q: 'low'|'med'|'high', why: string) => void }} host
 *   tier(): the current tier; apply(): switch to another one (the governor calls it for 'slow' and 'probe' steps)
 */
export function createGovernor(host) {
  // integers in an object, doubles in a Float64Array: a double stored in an object field is boxed on every store
  const s = { on: false, floor: 0, ceil: 2, win: 120, downWins: 2, n: 0, slow: 0, fast: 0, slowWins: 0, backoff: 1, hold: 0, probing: false, skip: true, verify: false, changes: 0, /** @type {string} */ last: '',
    /** the tier a 'slow' step left (where a step that bought nothing returns to) */ from: 0, /** this tier has shown a frame that was not hopeless */ everFast: false };
  const D = new Float64Array(12);
  const LAST = 0, SUM = 1, MIN_AVG = 2, THR = 3, GOOD = 4, SLOW_MS = 5, UP_AFTER = 6, SPAN = 7, WIN_MS = 8, HOLD_END = 9, AVG = 10, PREV_AVG = 11;
  D[MIN_AVG] = Infinity; D[SLOW_MS] = 18.5; D[THR] = 18.5; D[UP_AFTER] = 20000; D[WIN_MS] = 2000;

  function clearWindow() { s.n = 0; s.slow = 0; s.fast = 0; D[SUM] = 0; D[SPAN] = 0; }
  function hold(/** @type {number} */ frames, /** @type {number} */ now) {
    if (frames > s.hold) s.hold = frames;
    const end = now + HOLD_MS * frames / HOLD_FRAMES;
    if (end > D[HOLD_END]) D[HOLD_END] = end;
  }
  function step(/** @type {number} */ to, /** @type {string} */ why, /** @type {number} */ now) {
    host.apply(TIERS[to], why);
    s.hold = 0; D[HOLD_END] = 0; hold(HOLD_FRAMES, now);
    clearWindow(); s.slowWins = 0; s.everFast = false;
    s.changes++; s.last = why;
  }
  /**
   * @param {number} avg  REAL mean frame time (uncapped) of the window that asks for the step
   * @param {boolean} [toFloor]  hopeless: not one tier, all the way down
   */
  function down(/** @type {number} */ now, /** @type {number} */ avg, toFloor = false) {
    const i = TIERS.indexOf(/** @type {any} */ (host.tier()));
    if (i <= s.floor) return;
    if (s.probing) { s.probing = false; s.backoff = Math.min(16, s.backoff * 2); }
    step(toFloor ? s.floor : i - 1, 'slow', now);
    s.verify = true; s.from = i; D[PREV_AVG] = avg;
  }
  /** First verdict after a step down: did it help? If not, go back up and take this frame time as the machine's best. */
  function verified(/** @type {number} */ now, /** @type {number} */ avg) {
    if (!s.verify) return true;
    s.verify = false;
    if (avg <= 0.85 * D[PREV_AVG]) return true;
    const i = TIERS.indexOf(/** @type {any} */ (host.tier()));
    if (avg > LONG_MS) avg = LONG_MS;
    if (avg < D[MIN_AVG]) D[MIN_AVG] = avg;
    D[THR] = Math.max(D[SLOW_MS], D[MIN_AVG] * 1.3);
    if (i < s.ceil) step(Math.min(s.ceil, Math.max(i + 1, s.from)), 'same', now);
    return false;
  }

  return {
    get on() { return s.on; },
    /**
     * Switch AUTO on (an options object, or true) or off (false). Options: floor ('low') / ceil ('high') bound the
     * tier; slowMs (18.5): a frame longer than this is slow; windowFrames (120) / windowMs (2000): the window;
     * downWindows (2): slow windows in a row before a step down; upAfterMs (20000): good time before a step up is tried.
     * The caller clamps the current tier into [floor, ceil] (floorIndex / ceilIndex).
     * @param {any} o @param {number} [now]
     */
    set(o, now = 0) {
      if (!o) { s.on = false; s.probing = false; return; }
      const c = typeof o === 'object' ? o : {};
      const fl = TIERS.indexOf(c.floor ?? 'low'), ce = TIERS.indexOf(c.ceil ?? 'high');
      s.floor = fl < 0 ? 0 : fl; s.ceil = Math.max(s.floor, ce < 0 ? 2 : ce);
      D[SLOW_MS] = typeof c.slowMs === 'number' && c.slowMs > 0 ? c.slowMs : 18.5;
      D[UP_AFTER] = typeof c.upAfterMs === 'number' && c.upAfterMs >= 0 ? c.upAfterMs : 20000;
      D[WIN_MS] = typeof c.windowMs === 'number' && c.windowMs > 0 ? c.windowMs : 2000;
      s.win = Math.max(3, (typeof c.windowFrames === 'number' ? c.windowFrames : 120) | 0);
      s.downWins = Math.max(1, (typeof c.downWindows === 'number' ? c.downWindows : 2) | 0);
      if (!s.on) {
        clearWindow(); s.slowWins = 0; s.backoff = 1; s.probing = false; s.skip = true; s.verify = false; s.everFast = false;
        D[GOOD] = 0; D[MIN_AVG] = Infinity; D[THR] = D[SLOW_MS]; D[AVG] = 0;
        s.hold = 0; D[HOLD_END] = 0; hold(30, now);
      }
      s.on = true;
    },
    get floorIndex() { return s.floor; },
    get ceilIndex() { return s.ceil; },

    /** One displayed frame at time `now` (ms). */
    frame(/** @type {number} */ now) {
      if (!s.on) return;
      const dt = now - D[LAST];
      D[LAST] = now;
      if (s.skip) { s.skip = false; return; }                    // first frame, or the gap of a hidden page
      if (!(dt > 0) || dt > GAP_MS) return;                      // (a gap this long is a suspended page, not a frame)
      if (s.hold > 0) { if (now < D[HOLD_END]) { s.hold--; return; } s.hold = 0; }
      s.n++; D[SPAN] += dt; D[SUM] += dt > LONG_MS ? LONG_MS : dt;
      if (dt > D[THR]) s.slow++;
      // "not hopeless": under 15 fps is — unless that is what this machine does at its best (MIN_AVG is known from
      // the floor tier or from a step down that bought nothing)
      if (dt < (D[MIN_AVG] < Infinity ? Math.max(VERY_SLOW_MS, D[MIN_AVG] * 1.3) : VERY_SLOW_MS)) { s.fast++; s.everFast = true; }
      // hopeless: every frame of the window so far is under 15 fps — do not wait for the window to fill, and do not
      // stop at the tier in between
      if (s.fast === 0 && ((s.n >= 3 && D[SPAN] >= VERY_SPAN_MS) || (s.n >= 2 && D[SPAN] >= DIRE_SPAN_MS) || (!s.everFast && dt >= DIRE_ONE_MS))) {
        const real = D[SPAN] / s.n;
        D[AVG] = real; D[GOOD] = 0; clearWindow(); s.slowWins = 0;
        if (verified(now, real)) down(now, real, true);
        return;
      }
      if (s.n < 3 || (s.n < s.win && D[SPAN] < D[WIN_MS])) return;
      const avg = D[SUM] / s.n, slowWin = s.slow > s.n * 0.1, span = D[SPAN], real = span / s.n;
      D[AVG] = real;
      // what this machine and display manage at best is only known from the FLOOR tier (a slow 'high' says nothing)
      if (TIERS.indexOf(/** @type {any} */ (host.tier())) <= s.floor && avg < D[MIN_AVG]) D[MIN_AVG] = avg;
      D[THR] = D[MIN_AVG] < Infinity ? Math.max(D[SLOW_MS], D[MIN_AVG] * 1.3) : D[SLOW_MS];
      clearWindow();
      if (!verified(now, real)) return;
      if (!slowWin) {
        s.slowWins = 0; D[GOOD] += span;
        if (s.probing && D[GOOD] > 8000) { s.probing = false; s.backoff = 1; }   // the higher tier holds
        return;
      }
      D[GOOD] = 0;
      if (++s.slowWins < s.downWins) return;
      s.slowWins = 0;
      down(now, real);
    },

    /** A new scene was loaded: the frames around it are not judged, and it is the only moment a step up is tried. */
    newScene(/** @type {number} */ now) {
      clearWindow(); s.slowWins = 0; s.verify = false;
      s.hold = 0; D[HOLD_END] = 0; hold(HOLD_FRAMES, now);
      if (!s.on) return;
      const i = TIERS.indexOf(/** @type {any} */ (host.tier()));
      if (i < s.ceil && D[GOOD] >= D[UP_AFTER] * s.backoff) {
        D[GOOD] = 0; s.probing = true;
        step(i + 1, 'probe', now);
      }
    },

    /** Do not judge the next `frames` frames (a light freeze, a bake view: not the tier's speed). */
    hold(/** @type {number} */ frames, /** @type {number} */ now) { if (s.on) hold(frames, now); },

    /** The page was hidden or shown again: the gap up to the next frame is not a frame. */
    hidden() { s.skip = true; },

    /** State for tools and the options menu (allocates). @param {string} tier */
    info(tier) {
      return { tier, floor: TIERS[s.floor], ceil: TIERS[s.ceil], slowWindows: s.slowWins, probing: s.probing, changes: s.changes, last: s.last,
        thresholdMs: D[THR], goodMs: D[GOOD], avgMs: D[AVG], windowFrames: s.n, held: s.hold };
    },
  };
}
