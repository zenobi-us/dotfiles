// @ts-check
// Procedural sounds (oscillators + filtered noise). audio.js uses these whenever a requested sfx id has no
// asset (missing from the manifest, file failed to load, or not decoded yet), so a project is never silent —
// and a project with no audio files at all gets placeholder sound by NAMING CONVENTION: an id is matched to a
// recipe exactly, then by alias, then by keyword ('door_slam' → hit, 'coin_get' → pickup, 'ui_tick' → ui_move),
// else a generic blip pitched from the id's hash (different unknown sounds stay distinguishable).
// Deterministic: the only "randomness" is a seeded noise buffer.
//
// One-shot recipes: jump land land_hard whoosh hit hurt pickup ignite ui_move ui_select ui_back dash step blip
//                   error death splash growl explosion generic
// Loop beds (startSynthLoop): hum rain wind water machine fire, anything else → a soft filtered-noise bed.
//
//   resolveSynth(id)                         -> [recipe, pitch] for any id (exact, alias, keyword, 'generic')
//   playSynth(ctx, dest, id, { gain, pitch, when }) -> duration in seconds (0 if nothing was scheduled)
//   startSynthLoop(ctx, dest, id, { gain })  -> { stop(fade) }   sustained bed for looped ids
//   SYNTH_RECIPES                            list of recipe names (to list or audition them)
//
// Pitched voices for music without files (audio.note / sequencer.js use these):
//   playVoice(ctx, dest, voice, freq, { len, gain, when }) -> seconds   one note of a voice at freq Hz
//   SYNTH_VOICES   pluck bass lead pad bell organ bowed (pitched) · kick snare clap hat (drums: freq > 0 tunes them, 0 = default)
//   noteFreq('A4') = 440 · noteFreq(69) = 440 (a number is MIDI, fractions allowed) · noteMidi('C#3') = 49
//
// Recipes only touch the BaseAudioContext passed in, so they also run on an OfflineAudioContext.

import { makeRng } from '../core/rng.js';
import { plug } from './mix.js';

/** @typedef {{ gain?: number, pitch?: number, when?: number }} SynthOpts */
/** @typedef {(ctx: BaseAudioContext, out: AudioNode, t: number, p: number, g: number) => number} Recipe */

/** @type {WeakMap<BaseAudioContext, AudioBuffer>} */
const noiseCache = new WeakMap();

/** One second of deterministic white noise per context. @param {BaseAudioContext} ctx */
export function noiseBuffer(ctx) {
  let b = noiseCache.get(ctx);
  if (b) return b;
  const n = Math.floor(ctx.sampleRate);
  b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  const rng = makeRng(0x5EED);
  for (let i = 0; i < n; i++) d[i] = rng() * 2 - 1;
  noiseCache.set(ctx, b);
  return b;
}

// ---- building blocks ------------------------------------------------------------------------

/**
 * Oscillator with a pitch sweep and a percussive envelope.
 * @param {BaseAudioContext} ctx @param {AudioNode} out @param {OscillatorType} type
 * @param {number} t start @param {number} f0 @param {number} f1 @param {number} dur
 * @param {number} peak @param {number} [attack]
 */
function tone(ctx, out, type, t, f0, f1, dur, peak, attack = 0.004) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(1, f0), t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  plug(o, g); plug(g, out);
  o.start(t); o.stop(t + dur + 0.02);
  return o;
}

/**
 * Filtered noise burst with a filter sweep.
 * @param {BaseAudioContext} ctx @param {AudioNode} out @param {BiquadFilterType} ftype
 * @param {number} t @param {number} f0 @param {number} f1 @param {number} q @param {number} dur
 * @param {number} peak @param {number} [attack] @param {number} [offset] start offset in the noise buffer
 */
function noise(ctx, out, ftype, t, f0, f1, q, dur, peak, attack = 0.003, offset = 0) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuffer(ctx);
  s.loop = true;
  f.type = ftype; f.Q.value = q;
  f.frequency.setValueAtTime(Math.max(10, f0), t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  plug(s, f); plug(f, g); plug(g, out);
  s.start(t, offset % 0.9); s.stop(t + dur + 0.02);
}

// ---- recipes --------------------------------------------------------------------------------
// (ctx, out, t, pitch, gain) -> duration

/** @type {Record<string, Recipe>} */
const R = {
  // short rising blip
  jump(ctx, out, t, p, g) {
    tone(ctx, out, 'square', t, 250 * p, 540 * p, 0.10, 0.10 * g);
    tone(ctx, out, 'triangle', t, 500 * p, 1080 * p, 0.08, 0.10 * g);
    return 0.12;
  },
  // soft thud: sine drop + dull noise tick
  land(ctx, out, t, p, g) {
    tone(ctx, out, 'sine', t, 130 * p, 48 * p, 0.14, 0.5 * g, 0.002);
    noise(ctx, out, 'lowpass', t, 900, 220, 0.7, 0.07, 0.22 * g);
    return 0.16;
  },
  land_hard(ctx, out, t, p, g) {
    tone(ctx, out, 'sine', t, 110 * p, 36 * p, 0.24, 0.7 * g, 0.002);
    noise(ctx, out, 'lowpass', t, 1600, 180, 0.7, 0.16, 0.4 * g);
    return 0.26;
  },
  // air swish: band-passed noise sweeping up
  whoosh(ctx, out, t, p, g) {
    noise(ctx, out, 'bandpass', t, 700 * p, 3200 * p, 1.4, 0.17, 0.5 * g, 0.03, 0.31);
    return 0.19;
  },
  // crunchy impact
  hit(ctx, out, t, p, g) {
    noise(ctx, out, 'highpass', t, 900, 2400, 0.7, 0.07, 0.42 * g, 0.001, 0.12);
    tone(ctx, out, 'square', t, 210 * p, 80 * p, 0.09, 0.22 * g, 0.001);
    tone(ctx, out, 'sine', t, 95 * p, 50 * p, 0.12, 0.4 * g, 0.001);
    return 0.13;
  },
  // falling buzz with a wobble
  hurt(ctx, out, t, p, g) {
    const o = tone(ctx, out, 'sawtooth', t, 330 * p, 110 * p, 0.28, 0.2 * g, 0.004);
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 28; lg.gain.value = 26;
    plug(l, lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.3);
    noise(ctx, out, 'bandpass', t, 1200, 400, 1, 0.16, 0.22 * g, 0.002, 0.5);
    return 0.3;
  },
  // two-note chime
  pickup(ctx, out, t, p, g) {
    tone(ctx, out, 'sine', t, 1175 * p, 1175 * p, 0.22, 0.2 * g, 0.002);
    tone(ctx, out, 'sine', t + 0.06, 1760 * p, 1760 * p, 0.32, 0.2 * g, 0.002);
    tone(ctx, out, 'triangle', t + 0.06, 3520 * p, 3520 * p, 0.14, 0.05 * g, 0.002);
    return 0.4;
  },
  // ignition: rising noise + warm swell + a small chime on top (something lights up / powers on)
  ignite(ctx, out, t, p, g) {
    noise(ctx, out, 'bandpass', t, 240, 2600, 0.9, 0.55, 0.45 * g, 0.12, 0.2);
    tone(ctx, out, 'sine', t, 196 * p, 392 * p, 0.7, 0.22 * g, 0.15);
    tone(ctx, out, 'sine', t + 0.22, 784 * p, 784 * p, 0.5, 0.12 * g, 0.01);
    tone(ctx, out, 'sine', t + 0.30, 1175 * p, 1175 * p, 0.5, 0.10 * g, 0.01);
    return 0.85;
  },
  ui_move(ctx, out, t, p, g) {
    tone(ctx, out, 'triangle', t, 700 * p, 700 * p, 0.045, 0.22 * g, 0.002);
    return 0.06;
  },
  ui_select(ctx, out, t, p, g) {
    tone(ctx, out, 'triangle', t, 660 * p, 660 * p, 0.06, 0.22 * g, 0.002);
    tone(ctx, out, 'triangle', t + 0.055, 990 * p, 990 * p, 0.12, 0.22 * g, 0.002);
    return 0.19;
  },
  ui_back(ctx, out, t, p, g) {
    tone(ctx, out, 'triangle', t, 560 * p, 560 * p, 0.06, 0.2 * g, 0.002);
    tone(ctx, out, 'triangle', t + 0.055, 392 * p, 392 * p, 0.12, 0.2 * g, 0.002);
    return 0.19;
  },
  dash(ctx, out, t, p, g) {
    noise(ctx, out, 'bandpass', t, 500, 2600, 0.8, 0.2, 0.5 * g, 0.012, 0.66);
    tone(ctx, out, 'sawtooth', t, 420 * p, 140 * p, 0.16, 0.08 * g, 0.004);
    return 0.22;
  },
  step(ctx, out, t, p, g) {
    noise(ctx, out, 'lowpass', t, 1400 * p, 500 * p, 0.8, 0.045, 0.22 * g, 0.001, 0.4);
    return 0.05;
  },
  blip(ctx, out, t, p, g) {
    tone(ctx, out, 'square', t, 440 * p, 420 * p, 0.04, 0.09 * g, 0.002);
    return 0.05;
  },
  error(ctx, out, t, p, g) {
    tone(ctx, out, 'square', t, 150 * p, 140 * p, 0.07, 0.14 * g, 0.002);
    tone(ctx, out, 'square', t + 0.1, 120 * p, 110 * p, 0.1, 0.14 * g, 0.002);
    return 0.22;
  },
  death(ctx, out, t, p, g) {
    tone(ctx, out, 'sawtooth', t, 420 * p, 55 * p, 0.9, 0.2 * g, 0.006);
    tone(ctx, out, 'sine', t, 210 * p, 40 * p, 0.9, 0.3 * g, 0.006);
    noise(ctx, out, 'lowpass', t, 3000, 200, 0.7, 0.7, 0.25 * g, 0.01, 0.05);
    return 0.95;
  },
  splash(ctx, out, t, p, g) {
    noise(ctx, out, 'lowpass', t, 3800 * p, 500 * p, 0.6, 0.36, 0.45 * g, 0.006, 0.77);
    tone(ctx, out, 'sine', t, 300 * p, 90 * p, 0.12, 0.2 * g, 0.002);
    return 0.4;
  },
  growl(ctx, out, t, p, g) {
    const o = tone(ctx, out, 'sawtooth', t, 90 * p, 60 * p, 0.6, 0.3 * g, 0.05);
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 17; lg.gain.value = 14;
    plug(l, lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.62);
    noise(ctx, out, 'lowpass', t, 500, 260, 1, 0.5, 0.2 * g, 0.05, 0.6);
    return 0.62;
  },
  // boom: low noise burst with a long lowpass tail + a sub sine drop + a bright crack on top
  explosion(ctx, out, t, p, g) {
    noise(ctx, out, 'lowpass', t, 2400 * p, 120 * p, 0.8, 0.9, 0.7 * g, 0.004, 0.1);
    tone(ctx, out, 'sine', t, 90 * p, 30 * p, 0.7, 0.8 * g, 0.003);
    noise(ctx, out, 'highpass', t, 2500, 1200, 0.7, 0.08, 0.3 * g, 0.001, 0.45);
    return 0.95;
  },
  generic(ctx, out, t, p, g) {
    tone(ctx, out, 'sine', t, 520 * p, 480 * p, 0.08, 0.2 * g, 0.003);
    return 0.1;
  },
};

export const SYNTH_RECIPES = Object.freeze(Object.keys(R));

/** Common alternative ids → [recipe, pitch multiplier]. Extend with registerSynthAlias(). */
/** @type {Record<string, [string, number]>} */
const ALIAS = {
  land_soft: ['land', 1], land_heavy: ['land_hard', 1], double_jump: ['jump', 1.5], wall_jump: ['jump', 1.18],
  swing: ['whoosh', 1], swish: ['whoosh', 1.2], throw: ['whoosh', 1.3], flap: ['whoosh', 0.6], gust: ['whoosh', 0.4],
  footstep: ['step', 1], footstep_stone: ['step', 1.2], footstep_metal: ['step', 1.6], footstep_wood: ['step', 1],
  footstep_soft: ['step', 0.8], footstep_water: ['splash', 2.2], ladder_step: ['step', 1.4],
  break: ['hit', 0.8], smash: ['hit', 0.7], crumble: ['hit', 0.6], coin: ['pickup', 1.2], save: ['pickup', 0.75],
  power_on: ['ignite', 1], power_up: ['ignite', 1.3], ui_pause: ['ui_select', 0.75], ui_open: ['ui_select', 1.25],
  ui_close: ['ui_back', 1], splash_in: ['splash', 1], splash_out: ['splash', 1.3], drip: ['pickup', 2.2],
  thunder: ['explosion', 0.5], boom: ['explosion', 1], roar: ['growl', 0.8], creak: ['growl', 1.8],
};

/**
 * Map an id to a recipe (project-specific names: registerSynthAlias('portal_open', 'ignite', 0.8)).
 * @param {string} id @param {string} recipe @param {number} [pitch]
 */
export function registerSynthAlias(id, recipe, pitch = 1) {
  if (!R[recipe]) throw new Error(`registerSynthAlias: no recipe "${recipe}"`);
  ALIAS[id] = [recipe, pitch];
  resolved.delete(id);
}

/** Keyword → recipe, checked in order for ids that are neither a recipe nor an alias. */
/** @type {[RegExp, string, number][]} */
const KEYWORDS = [
  [/step|foot/, 'step', 1], [/jump|bounce|boing|hop/, 'jump', 1], [/land|thud|drop/, 'land', 1],
  [/explo|boom|blast|thunder/, 'explosion', 1],
  [/swing|whip|swish|whoosh|throw|gust|flap|puff|vent|slash|swipe/, 'whoosh', 1], [/hit|smash|break|clank|fire|impact|punch|slam|knock/, 'hit', 1],
  [/hurt|pain|damage/, 'hurt', 1], [/pickup|chime|coin|gem|collect|get|recover|read/, 'pickup', 1],
  [/ignite|light|power|burn|activate/, 'ignite', 1], [/select|confirm|open/, 'ui_select', 1], [/back|cancel|close/, 'ui_back', 1],
  [/^ui|move|tick|hover/, 'ui_move', 1], [/dash|charge|rush/, 'dash', 1], [/die|death/, 'death', 1],
  [/splash|water|drip|swim/, 'splash', 1], [/blip|talk|voice/, 'blip', 1], [/fail|error|deny/, 'error', 1],
  [/roar|growl|rumble|creak/, 'growl', 1],
];

/** @type {Map<string, [string, number]>} */
const resolved = new Map();

/**
 * Recipe + pitch for any sound id (never fails: unknown ids get a pitched generic blip).
 * @param {string} id @returns {[string, number]}
 */
export function resolveSynth(id) {
  let r = resolved.get(id);
  if (r) return r;
  const key = id.replace(/-/g, '_');
  if (key !== id) { r = resolveSynth(key); resolved.set(id, r); return r; }
  if (R[id]) r = [id, 1];
  else if (ALIAS[id]) r = ALIAS[id];
  else {
    for (const [re, name, p] of KEYWORDS) if (re.test(id)) { r = [name, p]; break; }
    if (!r) {
      // stable pseudo-pitch from the id so different unknown sounds are at least distinguishable
      let h = 0;
      for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
      r = ['generic', 0.7 + (h % 13) / 12];
    }
  }
  resolved.set(id, r);
  return r;
}

/** True when `id` has a purpose-made recipe or alias (not just the generic blip). @param {string} id */
export function hasSynth(id) { return resolveSynth(id)[0] !== 'generic'; }

/**
 * Schedule a procedural sound into `dest`. Returns its duration in seconds.
 * @param {BaseAudioContext} ctx @param {AudioNode} dest @param {string} id @param {SynthOpts} [opts]
 */
export function playSynth(ctx, dest, id, opts) {
  const [name, pitch] = resolveSynth(id);
  const g = opts && opts.gain !== undefined ? opts.gain : 1;
  if (g <= 0) return 0;
  const p = pitch * (opts && opts.pitch !== undefined ? opts.pitch : 1);
  const t = Math.max(ctx.currentTime, opts && opts.when !== undefined ? opts.when : 0) + 0.001;
  return R[name](ctx, dest, t, p, g);
}

/**
 * Loop beds: [filter type, frequency, Q, level, tone Hz (0 = none), LFO Hz on the filter (0 = none), LFO depth Hz].
 * @type {Record<string, [BiquadFilterType, number, number, number, number, number, number]>}
 */
const LOOPS = {
  hum: ['lowpass', 260, 1.2, 0.14, 55, 0, 0],
  machine: ['lowpass', 320, 1.5, 0.18, 48, 3.3, 80],
  rain: ['highpass', 2400, 0.5, 0.12, 0, 0, 0],
  wind: ['bandpass', 520, 0.8, 0.16, 0, 0.13, 320],
  water: ['lowpass', 900, 0.7, 0.12, 0, 0.4, 260],
  fire: ['bandpass', 1300, 0.6, 0.1, 0, 7, 500],
  default: ['lowpass', 800, 0.6, 0.1, 0, 0, 0],
};

/** Names of the loop beds. */
export const SYNTH_LOOPS = Object.freeze(Object.keys(LOOPS).filter((k) => k !== 'default'));

/** @param {string} id */
function loopFor(id) {
  if (LOOPS[id]) return LOOPS[id];
  const k = id.replace(/-/g, '_');
  for (const name of SYNTH_LOOPS) if (k.includes(name)) return LOOPS[name];
  return LOOPS.default;
}

/**
 * Sustained procedural bed for a looped sound id (exact name, or an id containing one of SYNTH_LOOPS).
 * @param {BaseAudioContext} ctx @param {AudioNode} dest @param {string} id @param {{ gain?: number }} [opts]
 * @returns {{ stop: (fade?: number) => void }}
 */
export function startSynthLoop(ctx, dest, id, opts) {
  const [ftype, freq, q, level, hz, lfoHz, lfoDepth] = loopFor(id);
  const g = (opts && opts.gain !== undefined ? opts.gain : 1) * level;
  const t = ctx.currentTime + 0.001;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), out = ctx.createGain();
  s.buffer = noiseBuffer(ctx); s.loop = true;
  f.type = ftype; f.frequency.value = freq; f.Q.value = q;
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(g, t + 0.08);
  plug(s, f); plug(f, out); plug(out, dest);
  s.start(t);
  /** @type {OscillatorNode|null} */
  let o = null;
  if (hz > 0) {
    o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = hz; og.gain.value = 0.5;
    plug(o, og); plug(og, out); o.start(t);
  }
  /** @type {OscillatorNode|null} */
  let lfo = null;
  if (lfoHz > 0) {
    lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = lfoHz; lg.gain.value = lfoDepth;
    plug(lfo, lg); lg.connect(f.frequency); lfo.start(t);
  }
  let stopped = false;
  return {
    stop(fade = 0.1) {
      if (stopped) return;
      stopped = true;
      const now = ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setTargetAtTime(0, now, Math.max(0.005, fade / 4));
      s.stop(now + fade + 0.05);
      if (o) o.stop(now + fade + 0.05);
      if (lfo) lfo.stop(now + fade + 0.05);
    },
  };
}

// ---- pitched voices (music without files) ---------------------------------------------------

const NOTE_INDEX = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/**
 * A note as a MIDI number: a name ('C4', 'f#2', 'Bb3'; octave 4 holds A4 = 69) or a number (returned as is).
 * Throws on a malformed name.
 * @param {string | number} n
 */
export function noteMidi(n) {
  if (typeof n === 'number') return n;
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(n).trim());
  if (!m) throw new Error(`note "${n}" is not a note (C4, F#3, Bb2 or a MIDI number)`);
  const semi = /** @type {Record<string, number>} */ (NOTE_INDEX)[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return (Number(m[3]) + 1) * 12 + semi;
}

/** A note name or MIDI number as Hz (A4 = 69 = 440 Hz). @param {string | number} n */
export const noteFreq = (n) => 440 * Math.pow(2, (noteMidi(n) - 69) / 12);

/**
 * Gain envelope on a fresh GainNode: attack to `peak`, hold until `t + len`, release to silence.
 * @param {BaseAudioContext} ctx @param {number} t @param {number} a @param {number} peak @param {number} len @param {number} rel
 */
function envGain(ctx, t, a, peak, len, rel) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  if (len > a) g.gain.setValueAtTime(peak, t + len);
  g.gain.setTargetAtTime(0, Math.max(t + a, t + len), rel / 4);
  return g;
}

/**
 * @param {BaseAudioContext} ctx @param {AudioNode} out @param {OscillatorType} type @param {number} f
 * @param {number} t @param {number} stop @param {number} [detune] cents
 */
function osc(ctx, out, type, f, t, stop, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(Math.max(1, f), t);
  if (detune) o.detune.setValueAtTime(detune, t);
  plug(o, out); o.start(t); o.stop(stop);
  return o;
}

/** @typedef {(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, len: number, g: number) => number} Voice */

/** @type {Record<string, { len: number, play: Voice }>} default length (s) and the voice */
const V = {
  // plucked string: bright attack, a low-pass that closes as it decays
  pluck: { len: 0.3, play(ctx, out, t, f, len, g) {
    const rel = 0.18, end = t + len + rel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(Math.min(16000, f * 8), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(80, f * 1.5), t + len + rel);
    const e = envGain(ctx, t, 0.004, 0.16 * g, 0.02, len + rel);
    plug(lp, e); plug(e, out);
    osc(ctx, lp, 'sawtooth', f, t, end + 0.05); osc(ctx, lp, 'triangle', f * 2, t, end + 0.05);
    return len + rel;
  } },
  // round bass: saw under a low low-pass, plus a sine an octave down
  bass: { len: 0.28, play(ctx, out, t, f, len, g) {
    const rel = 0.08, end = t + len + rel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(Math.min(4000, f * 6), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(60, f * 2), t + Math.min(0.2, len));
    const e = envGain(ctx, t, 0.006, 0.22 * g, len, rel);
    plug(lp, e); plug(e, out);
    osc(ctx, lp, 'sawtooth', f, t, end + 0.05); osc(ctx, e, 'sine', f / 2, t, end + 0.05);
    return len + rel;
  } },
  // square lead with a slow vibrato
  lead: { len: 0.25, play(ctx, out, t, f, len, g) {
    const rel = 0.06, end = t + len + rel;
    const e = envGain(ctx, t, 0.01, 0.09 * g, len, rel);
    plug(e, out);
    const o = osc(ctx, e, 'square', f, t, end + 0.05);
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.3, len));
    plug(l, lg); lg.connect(o.frequency); l.start(t); l.stop(end + 0.05);
    return len + rel;
  } },
  // soft pad: two detuned saws, slow attack and release
  pad: { len: 1.2, play(ctx, out, t, f, len, g) {
    const rel = 0.6, end = t + len + rel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7; lp.frequency.value = Math.min(6000, f * 3);
    const e = envGain(ctx, t, Math.min(0.35, len * 0.4), 0.07 * g, len, rel);
    plug(lp, e); plug(e, out);
    osc(ctx, lp, 'sawtooth', f, t, end + 0.05, -7); osc(ctx, lp, 'sawtooth', f, t, end + 0.05, 7);
    return len + rel;
  } },
  // bell: a sine plus an inharmonic partial, long decay
  bell: { len: 0.1, play(ctx, out, t, f, len, g) {
    const dec = 1.4 + len, end = t + dec;
    const e1 = envGain(ctx, t, 0.002, 0.14 * g, 0.002, dec); plug(e1, out);
    const e2 = envGain(ctx, t, 0.002, 0.06 * g, 0.002, dec * 0.4); plug(e2, out);
    osc(ctx, e1, 'sine', f, t, end + 0.05); osc(ctx, e2, 'sine', f * 2.76, t, end + 0.05);
    return dec;
  } },
  // organ: octave-stacked sines, flat sustain
  organ: { len: 0.4, play(ctx, out, t, f, len, g) {
    const rel = 0.05, end = t + len + rel;
    const e = envGain(ctx, t, 0.01, 0.08 * g, len, rel); plug(e, out);
    osc(ctx, e, 'sine', f, t, end + 0.05); osc(ctx, e, 'sine', f * 2, t, end + 0.05); osc(ctx, e, 'triangle', f / 2, t, end + 0.05);
    return len + rel;
  } },
  // bowed string: a saw through a body resonance, slow bow attack, delayed vibrato, a little bow noise
  bowed: { len: 0.6, play(ctx, out, t, f, len, g) {
    const rel = 0.16, end = t + len + rel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.value = Math.min(9000, f * 5);
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 900; body.Q.value = 1.4; body.gain.value = 5;
    const e = envGain(ctx, t, Math.min(0.09, len * 0.3), 0.1 * g, len, rel);
    plug(lp, body); plug(body, e); plug(e, out);
    const o = osc(ctx, lp, 'sawtooth', f, t, end + 0.05), o2 = osc(ctx, lp, 'sawtooth', f, t, end + 0.05, 4);
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + Math.min(0.15, len * 0.5));
    lg.gain.linearRampToValueAtTime(f * 0.009, t + Math.min(0.4, len));
    plug(l, lg); lg.connect(o.frequency); lg.connect(o2.frequency); l.start(t); l.stop(end + 0.05);
    noise(ctx, e, 'bandpass', t, f * 3, f * 3, 1.5, len + rel * 0.5, 0.05, Math.min(0.08, len * 0.3));
    return len + rel;
  } },
  // drums: freq (if > 0) tunes the body
  kick: { len: 0.25, play(ctx, out, t, f, len, g) {
    const f0 = f > 0 ? f : 140;
    tone(ctx, out, 'sine', t, f0, f0 * 0.32, len, 0.75 * g, 0.002);
    noise(ctx, out, 'lowpass', t, 2400, 300, 0.7, 0.03, 0.2 * g, 0.001);
    return len;
  } },
  snare: { len: 0.16, play(ctx, out, t, f, len, g) {
    noise(ctx, out, 'bandpass', t, 2600, 1400, 0.8, len, 0.45 * g, 0.001, 0.4);
    tone(ctx, out, 'triangle', t, f > 0 ? f : 200, (f > 0 ? f : 200) * 0.7, len * 0.6, 0.25 * g, 0.001);
    return len;
  } },
  // hand clap: three quick noise bursts a few ms apart, then a short room tail
  clap: { len: 0.14, play(ctx, out, t, f, len, g) {
    const fc = f > 0 ? f : 1500;
    for (let k = 0; k < 3; k++) noise(ctx, out, 'bandpass', t + k * 0.011, fc, fc, 1.1, 0.02, 0.38 * g, 0.001, 0.13 * k);
    noise(ctx, out, 'bandpass', t + 0.03, fc, fc * 0.7, 0.9, len, 0.2 * g, 0.002, 0.5);
    return len + 0.03;
  } },
  hat: { len: 0.05, play(ctx, out, t, f, len, g) {
    noise(ctx, out, 'highpass', t, f > 0 ? f : 7000, f > 0 ? f : 7000, 0.9, len, 0.22 * g, 0.001, 0.7);
    return len;
  } },
};

/** Voice names for audio.note / the sequencer. */
export const SYNTH_VOICES = Object.freeze(Object.keys(V));
/** Default note length (s) of a voice (unknown voice: the pluck's). @param {string} voice */
export const voiceLength = (voice) => (V[voice] ?? V.pluck).len;

/**
 * One note. `len` = seconds the note is held (default per voice); the release follows. Returns the seconds until it
 * is silent. Unknown voice names play the pluck.
 * @param {BaseAudioContext} ctx @param {AudioNode} dest @param {string} voice @param {number} freq Hz (drums: 0 = default)
 * @param {{ len?: number, gain?: number, when?: number }} [o]
 */
export function playVoice(ctx, dest, voice, freq, o = {}) {
  const v = V[voice] ?? V.pluck;
  const t = Math.max(ctx.currentTime, o.when ?? ctx.currentTime);
  return v.play(ctx, dest, t, freq, Math.max(0.01, o.len ?? v.len), o.gain ?? 1);
}
