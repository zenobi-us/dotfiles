// @ts-check
// Fixed-timestep loop for games, films and stills (deterministic 1/60 s steps).
//
//   const loop = createLoop({ update(dt) { sim }, render(alpha) { draw }, frozenUpdate(dt) { camera/particles } });
//   loop.start();
//
// - The simulation always advances in exact 1/60 s steps (accumulator, at most 5 catch-up steps per
//   display frame; any larger backlog is dropped so a hitch can never spiral).
// - render(alpha) runs once per display frame; alpha in [0,1) is how far the display is between the
//   last two simulation steps (interpolate camera/entities with it on >60 Hz displays).
// - hitstop(n) freezes the simulation for n ticks while rendering continues. During a frozen tick
//   `frozenUpdate(dt)` is called instead of `update(dt)` so shake, particles and audio stay alive.
// - timeScale < 1 is slow motion (accumulation only; steps stay exactly 1/60 s); slowMo(scale, ticks)
//   sets it for a number of simulation ticks and restores 1 afterwards.
// - pause()/step(n) give deterministic single-stepping for tests and the debug handle; advance(ms)
//   drives the loop from a custom clock (Node tests, video capture).
// Nothing here touches the DOM at import time; the scheduler and clock are injectable.

/** Fixed simulation step in seconds. */
export const STEP = 1 / 60;
/** Maximum simulation steps per display frame before the backlog is dropped. */
export const MAX_CATCHUP_STEPS = 5;

/**
 * @typedef {Object} LoopOptions
 * @property {(dt: number) => void} update                 one fixed simulation step (dt === STEP)
 * @property {(alpha: number) => void} [render]            draw; alpha = interpolation factor between steps
 * @property {(dt: number) => void} [frozenUpdate]         runs instead of update during hitstop
 * @property {number} [step]                               seconds per step (default 1/60)
 * @property {number} [maxSteps]                           catch-up cap (default 5)
 * @property {(cb: (t: number) => void) => any} [raf]      frame scheduler (default requestAnimationFrame, else setTimeout)
 * @property {(handle: any) => void} [caf]                 cancel for the scheduler
 * @property {() => number} [now]                          clock in milliseconds (default performance.now)
 *
 * @typedef {Object} Loop
 * @property {() => void} start                            begin scheduling frames
 * @property {() => void} stop                             stop scheduling frames
 * @property {(flag?: boolean) => void} pause              pause(true) freezes the simulation (render keeps running)
 * @property {() => void} resume
 * @property {(n?: number) => void} step                   run n ticks right now (works while paused), then render once
 * @property {(frames: number) => void} hitstop            freeze the simulation for N ticks (keeps the larger of old/new)
 * @property {(scale: number, ticks: number) => void} slowMo  timeScale = scale for `ticks` simulation steps, then back to 1
 * @property {(ms: number) => number} advance              feed elapsed wall time manually; returns ticks run
 * @property {() => void} resetAccumulator                 forget the backlog AND the time of the frame in progress: call
 *                                                         after a long synchronous job (scene bake, load) so the next
 *                                                         display frame runs exactly one step instead of 5 catch-up ones
 * @property {boolean} running
 * @property {boolean} paused
 * @property {number} frame                                simulation steps executed (update calls)
 * @property {number} tick                                 tick slots consumed (simulation steps + frozen ticks)
 * @property {number} time                                 simulated seconds (frame * step)
 * @property {number} alpha                                last interpolation factor handed to render
 * @property {number} timeScale                            1 = real time; 0.3 = slow motion (affects accumulation only)
 * @property {number} hitstopLeft                          frozen ticks remaining
 * @property {{ stepsLastFrame: number, droppedMs: number, frames: number }} stats
 */

/**
 * @param {LoopOptions} opts
 * @returns {Loop}
 */
export function createLoop(opts) {
  const step = opts.step ?? STEP;
  const stepMs = step * 1000;
  const maxSteps = opts.maxSteps ?? MAX_CATCHUP_STEPS;
  const update = opts.update;
  const render = opts.render ?? (() => {});
  const frozenUpdate = opts.frozenUpdate ?? null;
  const now = opts.now ?? (() => globalThis.performance.now());
  const g = /** @type {any} */ (globalThis);
  const raf = opts.raf ?? (typeof g.requestAnimationFrame === 'function'
    ? (/** @type {(t: number) => void} */ cb) => g.requestAnimationFrame(cb)
    : (/** @type {(t: number) => void} */ cb) => setTimeout(() => cb(now()), 16));
  const caf = opts.caf ?? (typeof g.cancelAnimationFrame === 'function'
    ? (/** @type {any} */ h) => g.cancelAnimationFrame(h)
    : (/** @type {any} */ h) => clearTimeout(h));

  let acc = 0;          // accumulated unsimulated time, ms
  let slowLeft = 0;     // simulation ticks of slow motion remaining (slowMo)
  let dropBacklog = false;   // set by resetAccumulator() while advance() is looping
  let last = -1;        // timestamp of the previous display frame, ms
  /** @type {any} */
  let handle = null;

  /** One tick slot: a real simulation step, or a frozen one while hitstop is active. */
  function tickOnce() {
    loop.tick++;
    if (loop.hitstopLeft > 0) {
      loop.hitstopLeft--;
      if (frozenUpdate) frozenUpdate(step);
      return;
    }
    update(step);
    loop.frame++;
    loop.time = loop.frame * step;
    if (slowLeft > 0 && --slowLeft === 0) loop.timeScale = 1;
  }

  /** @param {number} t */
  function onFrame(t) {
    if (!loop.running) return;
    handle = raf(onFrame);
    const elapsed = last < 0 ? stepMs : t - last;
    last = t;
    loop.advance(elapsed);
  }

  /** @type {Loop} */
  const loop = {
    running: false,
    paused: false,
    frame: 0,
    tick: 0,
    time: 0,
    alpha: 0,
    timeScale: 1,
    hitstopLeft: 0,
    stats: { stepsLastFrame: 0, droppedMs: 0, frames: 0 },

    start() {
      if (loop.running) return;
      loop.running = true;
      last = -1;
      handle = raf(onFrame);
    },

    stop() {
      loop.running = false;
      if (handle !== null) caf(handle);
      handle = null;
    },

    pause(flag = true) {
      loop.paused = flag;
      if (!flag) acc = 0;   // never replay the time spent paused
    },

    resume() { loop.pause(false); },

    step(n = 1) {
      for (let i = 0; i < n; i++) tickOnce();
      acc = 0;
      loop.alpha = 0;
      render(0);
    },

    hitstop(frames) {
      if (frames > loop.hitstopLeft) loop.hitstopLeft = frames | 0;
    },

    slowMo(scale, ticks) {
      loop.timeScale = scale > 0 ? scale : 1;
      slowLeft = Math.max(0, ticks | 0);
      if (slowLeft === 0) loop.timeScale = 1;
    },

    resetAccumulator() {
      acc = 0;
      last = -1;            // the next scheduled frame counts as exactly one step
      dropBacklog = true;   // ...and if we are inside advance() right now, stop its catch-up loop
    },

    advance(ms) {
      let steps = 0;
      if (!loop.paused) {
        // A hitch (tab switch, GC, breakpoint) must not turn into a burst of catch-up work.
        let dt = ms < 0 ? 0 : ms > 250 ? 250 : ms;
        // Snap to display-rate harmonics so vsync jitter (16.4 / 16.9 ms) never yields 0 or 2 steps.
        if (Math.abs(dt - stepMs) < 1.5) dt = stepMs;
        else if (Math.abs(dt - stepMs * 0.5) < 1) dt = stepMs * 0.5;
        else if (Math.abs(dt - stepMs * 2) < 2) dt = stepMs * 2;
        acc += dt * loop.timeScale;
        dropBacklog = false;
        while (acc >= stepMs - 1e-6 && steps < maxSteps) {
          tickOnce();
          steps++;
          if (dropBacklog) { acc = 0; break; }     // resetAccumulator() was called from inside the step
          acc -= stepMs;
        }
        dropBacklog = false;
        if (acc < 0) acc = 0;
        if (acc >= stepMs) {            // still behind after maxSteps: drop the backlog
          loop.stats.droppedMs += acc - (acc % stepMs);
          acc %= stepMs;
        }
        loop.alpha = acc / stepMs;
      }
      loop.stats.stepsLastFrame = steps;
      loop.stats.frames++;
      render(loop.paused ? 0 : loop.alpha);
      return steps;
    },
  };
  return loop;
}
