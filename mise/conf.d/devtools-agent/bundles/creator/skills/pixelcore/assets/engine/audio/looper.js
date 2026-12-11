// @ts-check
// Gain fades and the buffer looper of the audio engine (audio.js).
//
//   eqFade(param, t, dur, from, to)        equal-power fade as 8 linear segments
//   makeFader(param, initial)              gain automation that can be interrupted without a click
//   createLooper(ctx, buffer, dest, opts)  one-shot / native loop / cross-fade loop of a decoded AudioBuffer
//
// Cross-fade looping: every pass is its own BufferSource and consecutive passes overlap by `xfade` seconds with
// equal-power fades, so MP3 padding never causes a gap. A loop window (`loopStart`, `loopEnd`) keeps a faded intro
// and outro out of the repeats: the first pass plays from 0, every later pass starts at `loopStart`, and each pass
// hands over `xfade` seconds before `loopEnd`.

const HALF_PI = Math.PI / 2;
import { plug } from './mix.js';

export const LOOKAHEAD = 1.5;        // s: loop passes are scheduled this far ahead

/**
 * Equal-power fade as 8 linear segments (robust against cancelScheduledValues, unlike value curves).
 * @param {AudioParam} param @param {number} t @param {number} dur @param {number} from @param {number} to
 */
export function eqFade(param, t, dur, from, to) {
  param.setValueAtTime(from, t);
  if (dur <= 0) { param.setValueAtTime(to, t); return; }
  const up = to > from;
  for (let i = 1; i <= 8; i++) {
    const k = i / 8;
    const s = up ? Math.sin(k * HALF_PI) : 1 - Math.cos(k * HALF_PI);
    param.linearRampToValueAtTime(from + (to - from) * s, t + dur * k);
  }
}

/**
 * Gain automation with bookkeeping, so a fade can be interrupted without a click.
 * @param {AudioParam} param @param {number} initial
 */
export function makeFader(param, initial) {
  let from = initial, to = initial, t0 = 0, dur = 0;
  param.value = initial;
  const f = {
    /** @param {number} t */
    valueAt(t) {
      if (dur <= 0 || t >= t0 + dur) return to;
      if (t <= t0) return from;
      const k = (t - t0) / dur;
      const s = to > from ? Math.sin(k * HALF_PI) : 1 - Math.cos(k * HALF_PI);
      return from + (to - from) * s;
    },
    /** @param {number} target @param {number} t @param {number} d */
    fade(target, t, d) {
      const v = f.valueAt(t);
      param.cancelScheduledValues(t);
      eqFade(param, t, d, v, target);
      from = v; to = target; t0 = t; dur = d;
    },
    get target() { return to; },
  };
  return f;
}

/**
 * The loop window of a track: S = where repeats start, E = where a pass ends, X = overlap. All in seconds.
 * @param {number} length playable length @param {boolean} loop
 * @param {{ xfade?: number, loopStart?: number, loopEnd?: number }} o
 */
export function loopWindow(length, loop, o) {
  const E = loop && o.loopEnd && o.loopEnd > 0.1 && o.loopEnd < length ? o.loopEnd : length;
  const S = loop && o.loopStart && o.loopStart > 0 && o.loopStart < E - 0.2 ? o.loopStart : 0;
  const X = loop ? Math.max(0, Math.min(o.xfade || 0, (E - S) / 3)) : 0;
  return { S, E, X };
}

/**
 * Buffer looper: plays `buffer` into `dest`; when looping, consecutive passes overlap by `xfade`.
 * @param {BaseAudioContext} ctx @param {AudioBuffer} buffer @param {AudioNode} dest
 * @param {{ loop?: boolean, xfade?: number, duration?: number, rate?: number, loopStart?: number, loopEnd?: number }} o
 */
export function createLooper(ctx, buffer, dest, o) {
  const out = ctx.createGain();
  plug(out, dest);
  const fader = makeFader(out.gain, 0);
  const rate = o.rate && o.rate > 0 ? o.rate : 1;
  const loop = !!o.loop;
  const bufDur = buffer.duration;
  // loop length: the authored duration if it fits inside the decoded buffer (which may carry padding)
  const L = o.duration && o.duration > 0.05 && o.duration < bufDur ? o.duration : bufDur;
  const { S, E, X } = loopWindow(L, loop, o);
  const firstPeriod = (E - X) / rate;      // context seconds from the start of the first pass to the next
  const period = (E - X - S) / rate;       // ... and between later passes
  const fadeT = X / rate;
  /** @type {{ src: AudioBufferSourceNode, g: GainNode, end: number }[]} */
  const segs = [];
  let nextStart = 0, started = false, stopped = false, firstStart = 0;

  /** @param {number} t @param {boolean} fadeIn @param {number} offset @param {number} per */
  function spawn(t, fadeIn, offset, per) {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    plug(src, g); plug(g, out);
    let end = Infinity;
    if (loop && X > 0) {
      if (fadeIn) eqFade(g.gain, t, fadeT, 0, 1); else g.gain.setValueAtTime(1, t);
      eqFade(g.gain, t + per, fadeT, 1, 0);
      end = t + per + fadeT + 0.03;
      src.start(t, offset);
      src.stop(end);
    } else if (loop) {
      src.loop = true; src.loopStart = S; src.loopEnd = E;
      src.start(t, 0);
    } else {
      src.start(t, 0);
      end = t + bufDur / rate + 0.03;
    }
    segs.push({ src, g, end });
  }

  const looper = {
    out, fader, loop, period, xfade: fadeT, length: L, stream: false,
    get stopped() { return stopped; },
    /** Finished on its own (one-shots) or stopped and faded. @param {number} now */
    done(now) { return stopped ? segs.length === 0 || now > segs[segs.length - 1].end : (!loop && started && now > segs[0].end); },
    /** @param {number} t @param {number} gain @param {number} fadeIn */
    start(t, gain, fadeIn) {
      if (started) return;
      started = true; firstStart = t;
      fader.fade(gain, t, fadeIn);
      spawn(t, false, 0, firstPeriod);
      nextStart = t + firstPeriod;
    },
    /** Schedule upcoming passes and release finished ones. @param {number} now */
    tick(now) {
      if (!started || stopped) return;
      if (loop && X > 0) {
        if (nextStart < now) nextStart = now + 0.02; // we were starved (throttled tab): restart cleanly
        while (nextStart - now < LOOKAHEAD) { spawn(nextStart, true, S, period); nextStart += period; }
      }
      while (segs.length > 1 && segs[0].end < now) { const s = /** @type {typeof segs[number]} */ (segs.shift()); s.g.disconnect(); }
    },
    /** @param {number} now @param {number} fade */
    stop(now, fade) {
      if (stopped) return;
      stopped = true;
      fader.fade(0, now, fade);
      const end = now + fade + 0.05;
      for (const s of segs) { try { s.src.stop(end); } catch { /* not started yet */ } s.end = Math.min(s.end, end); }
    },
    dispose() { for (const s of segs) s.g.disconnect(); segs.length = 0; out.disconnect(); },
    /** Seconds into the track. @param {number} now */
    position(now) {
      if (!started) return 0;
      const t = now - firstStart;
      if (t < firstPeriod || period <= 0) return t * rate;
      return S + ((t - firstPeriod) % period) * rate;
    },
    pause() {}, resume() {},
  };
  return looper;
}

/** @typedef {ReturnType<typeof createLooper>} Looper */
