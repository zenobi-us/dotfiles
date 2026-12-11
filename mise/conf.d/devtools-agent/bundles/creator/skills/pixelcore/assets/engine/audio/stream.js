// @ts-check
// Streamed looper: plays a long track (music, ambience) through HTMLAudioElements routed into the Web Audio graph
// with MediaElementAudioSourceNodes, so the browser keeps only the compressed stream and a small decode window
// instead of a full PCM buffer (a 150 s stereo track is ~55 MB decoded, ~2.4 MB as MP3).
//
//   const s = createStreamLooper(ctx, url, dest, { loop, xfade, duration, loopStart, loopEnd });
//   await s.ready;                        // true once the first element can play, false if the file cannot load
//   s.start(t, gain, fadeIn); s.tick(now) every frame / timer; s.stop(now, fade); s.done(now) -> s.dispose()
//
// Same surface as createLooper (looper.js). Looping is the same cross-fade loop: two elements take turns, the
// idle one waits rewound at `loopStart`, and `xfade` seconds before `loopEnd` it starts while equal-power gain
// ramps (sample-accurate AudioParams) hand the track over. Element start latency (a few 10 ms) only moves the
// overlap, it cannot open a gap.

import { eqFade, makeFader, loopWindow } from './looper.js';
import { plug } from './mix.js';

/**
 * Element + source node + gain, reused: an element is bound to its MediaElementAudioSourceNode for good, and the
 * browser frees neither promptly once made (measured: ~3.5 MB of resident memory per scene change when every
 * track made new ones). A released deck keeps no source, so it holds no stream.
 * @typedef {{ el: HTMLAudioElement, src: MediaElementAudioSourceNode, g: GainNode, until: number, resume: boolean }} Deck
 */
/** @type {WeakMap<BaseAudioContext, Deck[]>} */
const idle = new WeakMap();
/** decks ever created, per context (stats) @type {WeakMap<BaseAudioContext, number>} */
const made = new WeakMap();

/** @param {AudioContext} ctx @returns {Deck} */
function acquire(ctx) {
  const free = idle.get(ctx);
  /** @type {Deck|undefined} */
  let d = free && free.pop();
  if (!d) {
    const el = new Audio();
    el.preload = 'auto';
    const src = ctx.createMediaElementSource(el), g = ctx.createGain();
    plug(src, g);
    d = { el, src, g, until: 0, resume: false };
    made.set(ctx, (made.get(ctx) || 0) + 1);
  }
  d.until = 0; d.resume = false;
  d.g.gain.cancelScheduledValues(ctx.currentTime);
  d.g.gain.value = 0;
  return d;
}

/** @param {AudioContext} ctx @param {Deck} d */
function release(ctx, d) {
  d.el.pause();
  d.el.removeAttribute('src');
  try { d.el.load(); } catch { /* already empty */ }
  d.g.disconnect();
  let free = idle.get(ctx);
  if (!free) { free = []; idle.set(ctx, free); }
  free.push(d);
}

/** Decks ever created for a context and how many of them are idle. @param {BaseAudioContext} ctx */
export function deckStats(ctx) { const f = idle.get(ctx); return { made: made.get(ctx) || 0, idle: f ? f.length : 0 }; }

/**
 * @param {AudioContext} ctx @param {string} url @param {AudioNode} dest
 * @param {{ loop?: boolean, xfade?: number, duration?: number, loopStart?: number, loopEnd?: number, timeout?: number,
 *   onBlocked?: () => void }} o  onBlocked: the browser refused element playback (a policy that wants a gesture per
 *   element): the caller should fall back to a decoded buffer
 */
export function createStreamLooper(ctx, url, dest, o) {
  const out = ctx.createGain();
  plug(out, dest);
  const fader = makeFader(out.gain, 0);
  const loop = !!o.loop;
  /** @typedef {Deck} Pass */
  /** @type {Pass[]} */
  const passes = [];
  let cur = 0, started = false, stopped = false, stopAt = Infinity, paused = false, switching = false, disposed = false, failed = false, blocked = false;
  /** @type {ReturnType<typeof setTimeout>|null} */ let timer = null;

  function makePass() {
    const p = acquire(ctx);
    p.el.src = url;
    plug(p.g, out);
    passes.push(p);
    return p;
  }

  /** @param {Pass} p @param {number} at */
  function playAt(p, at) {
    try { if (Math.abs(p.el.currentTime - at) > 0.01) p.el.currentTime = at; } catch { /* not seekable yet: plays from 0 */ }
    const pr = p.el.play();
    if (pr && typeof pr.catch === 'function') {
      pr.catch((/** @type {any} */ err) => {
        // source removed (dispose, AbortError): nothing to do; refused by policy: tell the owner once
        if (err && err.name === 'NotAllowedError' && !disposed && !blocked) { blocked = true; if (o.onBlocked) o.onBlocked(); }
      });
    }
  }

  const first = makePass();
  /** settle `ready` (dispose calls it so no listener outlives this looper on a reused element) @type {(ok: boolean) => void} */
  let settle = () => {};
  /** @type {Promise<boolean>} */
  const ready = new Promise((resolve) => {
    let settled = false;
    /** @param {boolean} ok */
    const fin = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(to);
      first.el.removeEventListener('canplay', onOk); first.el.removeEventListener('error', onErr);
      failed = !ok;
      resolve(ok);
    };
    settle = fin;
    const onOk = () => fin(true), onErr = () => fin(false);
    first.el.addEventListener('canplay', onOk);
    first.el.addEventListener('error', onErr);
    // a slow network: start anyway and let the element buffer (the old track has been kept playing meanwhile)
    const to = setTimeout(() => fin(!first.el.error), o.timeout || 6000);
    if (first.el.readyState >= 3) fin(true);
  });

  const length = () => (o.duration && o.duration > 0.05 ? o.duration : Number.isFinite(first.el.duration) ? first.el.duration : 0);
  /** the loop window, fixed once the length is known (tick() runs every frame: no garbage) @type {{ S: number, E: number, X: number }|null} */
  let fixed = null;
  const win = () => {
    if (fixed) return fixed;
    const L = length();
    const w = loopWindow(L, loop, o);
    if (loop && w.X < 0.05) w.X = Math.min(0.05, w.E / 3); // a hard wrap still needs the two-element hand-over
    if (L > 0) fixed = w;
    return w;
  };

  /** Hand the track from the playing element to the rewound one. @param {number} t */
  function swap(t) {
    switching = false;
    if (stopped || paused || disposed) return;
    const { S, X } = win();
    const from = passes[cur], to = passes[1 - cur] || makePass();
    to.until = 0;
    playAt(to, S);
    to.g.gain.cancelScheduledValues(t); from.g.gain.cancelScheduledValues(t);
    eqFade(to.g.gain, t, X, 0, 1);
    eqFade(from.g.gain, t, X, 1, 0);
    from.until = t + X + 0.15;
    cur = passes.indexOf(to);
    looper.loops++;
  }

  const looper = {
    out, fader, loop, stream: true, ready,
    /** the file could not be loaded */
    get failed() { return failed; },
    /** number of loop hand-overs so far */
    loops: 0,
    get stopped() { return stopped; },
    get elements() { return passes.length; },
    /** @param {number} now */
    done(now) { return stopped ? now > stopAt : (!loop && started && first.el.ended); },
    /** @param {number} t @param {number} gain @param {number} fadeIn */
    start(t, gain, fadeIn) {
      if (started || disposed) return;
      started = true;
      fader.fade(gain, t, fadeIn);
      first.g.gain.setValueAtTime(1, ctx.currentTime);
      playAt(first, 0);
      if (loop) {
        // the second element buffers now and waits at the loop start
        const spare = makePass();
        const { S } = win();
        if (S > 0) { try { spare.el.currentTime = S; } catch { /* set again at the hand-over */ } }
      }
    },
    /** @param {number} now */
    tick(now) {
      if (!started || stopped || paused || disposed) return;
      const w = win();
      for (let i = 0; i < passes.length; i++) {
        const p = passes[i];
        if (p.until && now > p.until) { p.until = 0; p.el.pause(); try { p.el.currentTime = w.S; } catch { /* rewound at the hand-over */ } }
      }
      if (!loop || switching || w.E <= 0) return;
      const c = passes[cur];
      const remain = w.E - w.X - c.el.currentTime;
      if (c.el.ended || remain <= 0.02) swap(now);
      else if (remain < 0.3) { switching = true; timer = setTimeout(() => { timer = null; swap(ctx.currentTime); }, remain * 1000); }
    },
    /** @param {number} now @param {number} fade */
    stop(now, fade) {
      if (stopped) return;
      stopped = true;
      if (timer) { clearTimeout(timer); timer = null; }
      fader.fade(0, now, fade);
      stopAt = now + fade + 0.1;
    },
    /** Hand the elements back (they drop their stream). */
    dispose() {
      if (disposed) return;
      disposed = true; stopped = true;
      if (timer) { clearTimeout(timer); timer = null; }
      settle(false);
      for (const p of passes) release(ctx, p);
      passes.length = 0;
      out.disconnect();
    },
    /** Seconds into the track. */
    position() { return started && passes[cur] ? passes[cur].el.currentTime : 0; },
    /** The context is being suspended (hidden tab): elements would run on silently, so hold them. */
    pause() {
      if (paused || disposed) return;
      paused = true;
      if (timer) { clearTimeout(timer); timer = null; switching = false; }
      for (const p of passes) { p.resume = !p.el.paused; if (p.resume) p.el.pause(); }
    },
    resume() {
      if (!paused || disposed) return;
      paused = false;
      for (const p of passes) {
        if (!p.resume) continue;
        p.resume = false;
        const pr = p.el.play();
        if (pr && typeof pr.catch === 'function') pr.catch(() => { /* stays silent */ });
      }
    },
  };
  return looper;
}

/** @typedef {ReturnType<typeof createStreamLooper>} StreamLooper */
