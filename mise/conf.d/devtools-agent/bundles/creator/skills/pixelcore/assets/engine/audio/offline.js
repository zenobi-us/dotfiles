// @ts-check
// Offline render of an audio trace: what a frame-stepped capture PLAYED, rendered to a buffer with no speakers and
// no wall clock. record.mjs --audio uses it to give an MP4 a deterministic soundtrack.
//
//   const audio = createAudio({ manifest: {}, trace: true });     // or ?audiotrace=1 in the page URL
//   audio.setClock(() => app.tick / 60);                           // createApp does this
//   … the capture steps the app; every play / loop / handle / music call is logged with its tick time …
//   const buf = await renderAudioTrace(audio.traceEvents(), { from: 0, seconds: 6, manifest: audio.manifest });
//   const wav = encodeWav(buf);                                    // Uint8Array, 16-bit PCM
//
// A film or loop driven by r.time has no ticks to trace: give the scene a `score` (score.js) and
//   const { buffer, seamless } = await renderScore(score, { from: 0, seconds: 8 });   // 8 s = whole loops: seamless
//
// How: a fresh createAudio() on an OfflineAudioContext replays the calls in order. The context is suspended at every
// event time (rounded to its 128-frame render quantum) and every 0.1 s (looper ticks); while it is suspended the
// calls for that moment are made and any file decodes they started are awaited, so files never arrive "late" and
// the same trace always renders the same samples. Every node connection goes through mix.js plug(), which on an
// OfflineAudioContext never lets one node sum more than two inputs (Chrome sums 3+ in a run-dependent order), so the
// WAV is byte-identical run to run. Events before `from` are applied at `from` (loops, music, volume,
// listener); one-shots more than 0.25 s before `from` are dropped. Only works in a browser (OfflineAudioContext).

import { createAudio } from './audio.js';

/**
 * @typedef {import('./audio.js').AudioEvent} AudioEvent
 *
 * @typedef {Object} RenderTraceOptions
 * @property {number} seconds               length of the render
 * @property {number} [from]                trace time that becomes 0 in the output (default 0)
 * @property {number} [sampleRate]          default 44100
 * @property {number} [channels]            default 2
 * @property {any} [manifest]               an inline manifest (audio.manifest); default {} = synth only
 * @property {string} [manifestUrl]         fetch the manifest from here instead (files are relative to it)
 * @property {Record<string, number>} [volumes]   bus volumes (master music ambience sfx ui) of the live audio
 * @property {number} [seed]                variation seed (the live audio's, for the same pitch / variant picks)
 * @property {number} [tickEvery]           seconds between audio.update() calls (default 0.1)
 */

const ONE_SHOTS = new Set(['play', 'stinger', 'duck', 'stopv', 'note']);

/**
 * Render a trace to an AudioBuffer.
 * @param {AudioEvent[]} events @param {RenderTraceOptions} o
 * @returns {Promise<AudioBuffer>}
 */
export async function renderAudioTrace(events, o) {
  const OAC = /** @type {any} */ (globalThis).OfflineAudioContext;
  if (typeof OAC !== 'function') throw new Error('renderAudioTrace: no OfflineAudioContext (browser only)');
  const sr = o.sampleRate ?? 44100, from = o.from ?? 0, seconds = Math.max(0.05, o.seconds);
  const length = Math.ceil(seconds * sr);
  /** @type {OfflineAudioContext} */
  const ctx = new OAC(o.channels ?? 2, length, sr);
  // with a manifest URL the manifest is fetched again: a muted capture page (?mute=1) never loaded it
  const audio = createAudio({ context: ctx, manifest: o.manifestUrl ? undefined : o.manifest ?? {}, manifestUrl: o.manifestUrl || undefined,
    storageKey: null, seed: o.seed, pauseWhenHidden: false });
  if (o.volumes) for (const [k, v] of Object.entries(o.volumes)) audio.setVolume(k, v);
  await audio.unlock();
  await audio.preloadAsync();

  // events -> output time; stable order; stale one-shots dropped
  const q = 128 / sr;
  /** @type {Map<number, AudioEvent[]>} quantum index -> events */
  const at = new Map();
  for (const e of events) {
    let t = e.t - from;
    if (t < 0) { if (ONE_SHOTS.has(e.op) && t < -0.25) continue; t = 0; }
    if (t >= seconds) continue;
    const k = Math.floor(t / q + 1e-6);
    let list = at.get(k);
    if (!list) { list = []; at.set(k, list); }
    list.push(e);
  }
  const every = Math.max(q, o.tickEvery ?? 0.1);
  for (let t = every; t < seconds; t += every) { const k = Math.floor(t / q + 1e-6); if (!at.has(k)) at.set(k, []); }

  /** @type {Map<number, any>} */ const handles = new Map();
  /** @type {Map<number, number>} */ const voices = new Map();
  /** @param {AudioEvent} e */
  const apply = (e) => {
    const id = /** @type {any} */ (e.id);
    switch (e.op) {
      case 'play': { const tok = audio.play(id, e.o); if (tok && e.h !== undefined) voices.set(e.h, tok); break; }
      case 'stopv': audio.stop(voices.get(/** @type {number} */ (e.h)) ?? 0, e.a); break;
      case 'loop': handles.set(/** @type {number} */ (e.h), audio.loop(id, e.o)); break;
      case 'hstop': handles.get(/** @type {number} */ (e.h))?.stop(e.a); break;
      case 'hgain': handles.get(/** @type {number} */ (e.h))?.setGain(e.a, e.b); break;
      case 'hpos': handles.get(/** @type {number} */ (e.h))?.setPosition(e.a, e.b); break;
      case 'music': if (id === null) audio.stopMusic(e.a); else audio.playMusic(id, { fade: e.a }); break;
      case 'amb': audio.playAmbience(id, { fade: e.a }); break;
      case 'scene': audio.setScene(id, { fade: e.a }); break;
      case 'stinger': audio.stinger(id, e.o); break;
      case 'note': audio.note(id, e.a, e.o); break;
      case 'duck': audio.duck(e.a, e.b, e.c, e.d); break;
      case 'lowpass': audio.setLowpass(e.a, e.b); break;
      case 'volume': audio.setVolume(id, e.a); break;
      case 'muted': audio.setMuted(e.a); break;
      case 'listener': audio.setListener(e.a, e.b); break;
      default: break;
    }
  };
  /** wait until the decodes the calls started have finished (bounded) */
  const settle = async () => {
    for (let i = 0; i < 200 && audio.stats().queued > 0; i++) await new Promise((r) => setTimeout(r, 10));
  };

  const keys = [...at.keys()].sort((a, b) => a - b);
  const first = at.get(0);
  if (first) { for (const e of first) apply(e); audio.update(); await settle(); }
  for (const k of keys) {
    if (k === 0) continue;
    const list = /** @type {AudioEvent[]} */ (at.get(k));
    ctx.suspend(k * q).then(async () => {
      for (const e of list) apply(e);
      audio.update();
      await settle();
      ctx.resume();
    });
  }
  const buf = await ctx.startRendering();
  audio.dispose();
  return buf;
}

/**
 * @typedef {Object} RenderScoreOptions
 * @property {number} seconds        length of the output
 * @property {number} [from]         scene time of the first sample (default 0)
 * @property {number} [pre]          seconds rendered before `from` and dropped, so tails and beds are already sounding
 *                                   at the first sample (default 2)
 * @property {number} [xfade]        seam cross-fade (s) for a whole number of loops (default 0.5, at most seconds / 4)
 * @property {number} [sampleRate]   default 44100
 * @property {any} [manifest]        @property {string} [manifestUrl]
 * @property {Record<string, number>} [volumes]   @property {number} [seed]
 */

/**
 * Render a score (score.js) offline for [from, from + seconds). When `seconds` is a whole number of the score's
 * loops, the result loops seamlessly: what sounds after the end (tails, beds) is cross-faded into the head, so the
 * last sample runs into the first. Returns the buffer (an AudioBuffer-like object for encodeWav / audioLevels).
 * @param {{ loop: number, events: (t0: number, t1: number, origin?: number) => AudioEvent[] }} score
 * @param {RenderScoreOptions} o
 * @returns {Promise<{ buffer: { sampleRate: number, numberOfChannels: number, length: number, getChannelData: (c: number) => Float32Array }, seamless: boolean, xfade: number, events: number }>}
 */
export async function renderScore(score, o) {
  const sr = o.sampleRate ?? 44100, from = o.from ?? 0, seconds = Math.max(0.05, o.seconds);
  const pre = Math.max(0, o.pre ?? 2);
  const reps = score.loop > 0 ? seconds / score.loop : 0;
  const seamless = reps > 0 && Math.abs(reps - Math.round(reps)) < 1e-6;
  const X = seamless ? Math.min(o.xfade ?? 0.5, seconds / 4) : 0;
  const t0 = from - pre, t1 = from + seconds + X;
  const events = score.events(t0, t1, t0);
  const raw = await renderAudioTrace(events, { from: 0, seconds: t1 - t0, sampleRate: sr, manifest: o.manifest, manifestUrl: o.manifestUrl,
    volumes: o.volumes, seed: o.seed });
  const P = Math.round(pre * sr), N = Math.round(seconds * sr), XN = Math.round(X * sr);
  /** @type {Float32Array[]} */
  const chans = [];
  for (let c = 0; c < raw.numberOfChannels; c++) {
    const src = raw.getChannelData(c), out = new Float32Array(N);
    out.set(src.subarray(P, P + N));
    // the seam: blend the continuation after the end (P + N + i) into the head (P + i), so out[N-1] -> out[0] is the
    // same step as src[P+N-1] -> src[P+N]; periodic content is unchanged (both sides are the same sound)
    for (let i = 0; i < XN; i++) { const w = i / XN; out[i] = src[P + i] * w + src[P + N + i] * (1 - w); }
    chans.push(out);
  }
  const buffer = { sampleRate: sr, numberOfChannels: chans.length, length: N, getChannelData: (/** @type {number} */ c) => chans[c] };
  return { buffer, seamless, xfade: X, events: events.length };
}

/**
 * Encode audio as a 16-bit PCM WAV file.
 * @param {AudioBuffer | { sampleRate: number, numberOfChannels: number, length: number, getChannelData: (c: number) => Float32Array }} buf
 * @returns {Uint8Array}
 */
export function encodeWav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate;
  const bytes = 44 + n * ch * 2;
  const out = new Uint8Array(bytes);
  const v = new DataView(out.buffer);
  const str = (/** @type {number} */ p, /** @type {string} */ s) => { for (let i = 0; i < s.length; i++) out[p + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, bytes - 8, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  /** @type {Float32Array[]} */
  const data = [];
  for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
  let p = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      v.setInt16(p, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
      p += 2;
    }
  }
  return out;
}

/**
 * Peak and RMS level of a buffer in dBFS (-Infinity for silence): a quick "is there sound" check.
 * @param {{ numberOfChannels: number, length: number, getChannelData: (c: number) => Float32Array }} buf
 * @returns {{ peakDb: number, rmsDb: number }}
 */
export function audioLevels(buf) {
  let pk = 0, s = 0, n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > pk) pk = x; s += x * x; n++; }
  }
  return { peakDb: pk > 0 ? 20 * Math.log10(pk) : -Infinity, rmsDb: s > 0 ? 10 * Math.log10(s / n) : -Infinity };
}
