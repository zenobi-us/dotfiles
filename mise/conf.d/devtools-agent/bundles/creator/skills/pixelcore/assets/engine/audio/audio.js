// @ts-check
// Audio engine on plain Web Audio (no libraries).
//
//   const audio = createAudio({ manifestUrl: 'audio/manifest.json', storageKey: 'myproject.audio' });
//   audio.setScene('forest');                    // music + ambience of a scene (cross-faded) and its sound set
//   audio.setListener(camX + viewW / 2, camY + viewH / 2);   // world px, once per frame
//   audio.play('jump', { x, y, gain, pitch });   // one-shot, panned + attenuated from the listener
//   const h = audio.loop('hum', { x, y }); h.stop(0.3);
//   audio.sfxLoop({ id, key, on, x, y });        // the same by key (handy from an event: { id, key, on })
//   audio.stinger('cue_found');                  // one-shot music cue, ducks the music under it
//   audio.note('pluck', 'E4', { len: 0.2, delay }); // a synth note on the music bus (sequencer.js plays loops of them)
//   audio.setLowpass('pause');                   // 'off' | 'pause' | 'underwater' | Hz
//   audio.setVolume('music', 0.6);               // master | music | ambience | sfx | ui (persisted)
//
// Graph:   music tracks ─▶ duck ─▶ [music] ─┐
//          stingers ───────────────▶ [music] ├▶ low-pass ─┐
//          ambience ─────────────▶ [ambience]┘            ├▶ [master] ─▶ limiter ─▶ out
//          sfx voices (gain ▶ pan) ─▶ [sfx] ───────────────┤
//          ui voices ───────────────▶ [ui] ────────────────┘
//
// - The AudioContext is created lazily and resumed on the first user gesture (pointer/key/touch),
//   so there are no autoplay warnings. Whatever was requested before that starts when it unlocks.
// - MEMORY. Music, ambience and stingers are STREAMED through media elements (stream.js): no PCM buffer
//   (a 150 s stereo track is ~55 MB as PCM, ~2.4 MB as MP3). Sound effects are decoded in sets with an LRU cap
//   (`sfxCapMB`, 16 MB): the manifest's `sets.core` is decoded before the first gesture (through an
//   OfflineAudioContext) and never evicted, so the first jump / landing / hit is the real sample; `sets.common`
//   plus `scenes[id].sfx` are decoded on setScene; anything else is decoded on first use (a few ms late when the
//   bytes arrive fast, else the synth stands in once) and evicted least-recently-used when the cap is reached.
// - Looping music uses CROSS-FADE LOOPING: consecutive passes overlap by `loopXfade` seconds with equal-power
//   fades inside the loop window [`loopStart`, `loopEnd`], so neither MP3 padding nor a faded intro/outro
//   leaves a gap. Decoded buffers (tests, browsers without media-element sources) use the same scheme.
// - Assets are optional. A missing manifest, a missing file or a sound that is not there in time falls back to
//   synth.js (a procedural recipe chosen by the id's name), so calling code never branches and is never silent.
// - LIMITS on one-shots (a crowd asking for one step sound 9 times a second floods the mix). Per id: `max`
//   voices at once (default 3, the oldest is faded), `cooldown` seconds between two starts (default 0.02) and a RATE
//   limit — a token bucket of `burst` starts refilled at `rate` per second (default 12 / 3). When the bucket is
//   nearly empty a quiet (far) request yields to the loud one it would mask. VOICE BUDGETS (opts.voiceBudgets,
//   e.g. { crowd: 14 }) cap how many of the 24 voices a manifest `category` may hold; budgeted categories are the
//   first stolen when the pool is full, so a swarm never cuts the main actor's sounds. `stats().limited` and
//   `idStats(id)` count what was asked for and what started (count starts, not play() calls).
// - ON-DEMAND SETS. Every key of `sets` other than `core` / `common` names a set that is NOT decoded with a scene
//   (a rare encounter, an unlockable): the first request for one of its members — play, loop or
//   `preload(['set:<name>'])` — decodes all of it, so it costs its megabytes only while it is used.
// - `stream: true` on an sfx id plays it through a media element instead of a decoded buffer: for the few one-shots
//   that are long and rare. They cost no PCM memory, keep gain, pan and pitch, take one voice of their own
//   (a second start restarts it), and may begin a few tens of ms late.
// - `hz` on an sfx id decodes it at that sample rate (22050: half the memory) — only for sounds with nothing above
//   5.5 kHz to lose. `aliases` maps other names for a sound to its id.
// - A music track with `duckAmbience` (a gain, 0..1) dips the ambience bed while it is the wanted track.
// - No Web Audio (Node, old browser), `?mute=1` or opts.muted → the same API as silent no-ops (`enabled: false`).
//
// Manifest (see parseManifest): { meta?, music:{id:{file,duration,loop,loopXfade,loopStart?,loopEnd?,gain,duckAmbience?}},
//   ambience:{...}, sfx:{id:{files:[...],gain,gains?,pitchVar,loop, max?,cooldown?,rate?,burst?,maxLoops?,loopXfade?,
//   category?,durations?,hz?,stream?,bus?}}, sets:{core:[...],common:[...],<name>:[...]},
//   scenes:{id:{music,ambience,sfx:[...]}}, aliases:{name:id} }
//   files are relative to the manifest; set entries are ids, `prefix*`, `category:<name>` or `set:<name>`.

import { makeRng } from '../core/rng.js';
import { playSynth, startSynthLoop, playVoice, noteFreq } from './synth.js';
import { plug } from './mix.js';
import { createLooper } from './looper.js';
import { createStreamLooper, deckStats } from './stream.js';
// the offline render of a trace (record.mjs --audio) is part of this module's public API
export { renderAudioTrace, renderScore, encodeWav, audioLevels } from './offline.js';
export { createScore } from './score.js';
export { plug, isOfflineContext } from './mix.js';
// music loops without files: the step sequencer plays audio.note() from the sim clock
export { createSequencer } from './sequencer.js';

export const BUSES = Object.freeze(['master', 'music', 'ambience', 'sfx', 'ui']);

/**
 * @typedef {object} TrackDef
 * @property {string} file @property {number} [duration] @property {boolean} [loop]
 * @property {number} [loopXfade] @property {number} [loopStart] @property {number} [loopEnd] @property {number} [gain]
 * @property {number} [duckAmbience] music only: the ambience bus is held at this gain (0..1) while this track is wanted
 */
/**
 * @typedef {object} SfxDef
 * @property {string[]} files @property {number} [gain] @property {number[]} [gains] per-variant multiplier
 * @property {number} [pitchVar] @property {boolean} [loop]
 * @property {number} [gainVar] @property {number} [max] one-shots of this id at once (default 3)
 * @property {number} [cooldown] seconds between two starts (default 0.02) @property {number} [maxLoops] loops at once (default 8)
 * @property {number} [rate] starts per second over time (token bucket, default 12; 0 = unlimited) @property {number} [burst] bucket size (default 3, or 2 below 6 per second)
 * @property {number} [loopXfade] @property {string} [bus] @property {string} [category] @property {number[]} [durations]
 * @property {number} [hz] decode at this sample rate instead of 44100 (22050 halves the memory of a dull sound)
 * @property {boolean} [stream] long, rare one-shot: played through a media element, never decoded
 */
/**
 * @typedef {object} Manifest
 * @property {Record<string, TrackDef>} music
 * @property {Record<string, TrackDef>} ambience
 * @property {Record<string, SfxDef>} sfx
 * @property {Record<string, { music?: string, ambience?: string, sfx?: string[] }>} scenes
 * @property {Record<string, string[]>} [sets] core, common, and on-demand sets by name
 * @property {Record<string, string>} [aliases] other names for a sound id
 */
/**
 * @typedef {object} PlayOpts
 * @property {number} [x] world px (with y: pan + distance attenuation relative to the listener)
 * @property {number} [y]
 * @property {number} [gain]  multiplier on the manifest gain
 * @property {number} [pitch] playback-rate multiplier
 * @property {number} [pan]   -1..1 when no position is given
 * @property {number} [delay] seconds
 * @property {'sfx'|'ui'} [bus]
 */
/**
 * @typedef {object} LoopHandle
 * @property {string} id
 * @property {boolean} playing   wanted and running (or pending); false once stopped, refused (maxLoops) or muted
 * @property {boolean} pending   asked for before the first user gesture: starts by itself when the audio unlocks
 * @property {(fade?: number) => void} stop                       fade out over `fade` s (default 0.12)
 * @property {(x: number, y: number) => void} setPosition         world px: pan + distance from the listener
 * @property {(gain: number, time?: number) => void} setGain      multiplier on the manifest gain, glided over `time` s
 */
/**
 * @typedef {object} AudioEvent   one call recorded by audio.trace() (record.mjs --audio renders these offline)
 * @property {number} t           seconds on the trace clock (createApp: app.tick / 60)
 * @property {string} op          play stopv loop hstop hgain hpos music amb scene stinger duck lowpass volume muted listener note
 * @property {string|null} [id]
 * @property {Record<string, any>} [o]   copied options
 * @property {number} [h]         handle / voice serial
 * @property {any} [a] @property {any} [b] @property {any} [c] @property {any} [d]
 */
/**
 * @typedef {object} AudioOptions
 * @property {string} [manifestUrl]           fetch this manifest (relative to the page); omitted = synth only, nothing fetched
 * @property {Manifest} [manifest]            use this manifest instead of fetching one
 * @property {BaseAudioContext} [context]     externally owned context (tests: OfflineAudioContext)
 * @property {string|null} [storageKey]       localStorage key for volumes (null = do not persist)
 * @property {boolean} [pauseWhenHidden]      suspend the context while the tab is hidden (default true)
 * @property {boolean} [preloadSfx]           decode the core set at load and the scene set on setScene (default true)
 * @property {Record<string, number>} [voiceBudgets]  manifest category → max sfx voices it may hold (budgeted categories are stolen first)
 * @property {boolean} [muted]                same as ?mute=1: silent no-op API
 * @property {boolean} [stream]               stream music / ambience / stingers through media elements (default true; `?audiostream=0`)
 * @property {number} [sfxCapMB]              LRU cap on decoded sound effects (default 16)
 * @property {number} [seed]                  variation RNG seed
 * @property {boolean} [trace]                record every call for an offline render (also `?audiotrace=1`)
 */

const DEFAULT_VOLUMES = Object.freeze({ master: 1, music: 0.8, ambience: 0.8, sfx: 1, ui: 0.9 });
const SFX_VOICES = 24, UI_VOICES = 6;
const MAX_BUDGETS = 8;        // distinct budgeted categories (opts.voiceBudgets)
const DEFAULT_RATE = 12;      // starts per second of one id over time (manifest `rate`)
const YIELD = 0.5;            // with under two tokens left, a request quieter than this share of the loudest recent start is dropped
const PAN_RANGE = 340;        // px from the listener for full left/right
const REF_DIST = 150;         // px: no attenuation inside
const MAX_DIST = 780;         // px: silent beyond
const LOWPASS = Object.freeze({ off: 20000, pause: 900, underwater: 520 });
const MAX_DECODED = Object.freeze({ music: 2, ambience: 2 });   // decoded-track fallback only (no streaming)
const SFX_CAP_MB = 16;
const DEFER_MAX = 0.15;       // s: a one-shot whose file is still on its way may start this late, not later
const MAX_LOOPS = 8;          // loops of one id at once (manifest `maxLoops`)
const LOOP_CROWD = 2;         // more loops of one id than this share the level (each scaled by sqrt(2 / n))
/** used when the manifest has no `sets.core`: what usually plays in the first seconds */
const DEFAULT_CORE = Object.freeze(['jump', 'land', 'land_*', 'step*', 'hit', 'hit_*', 'hurt', 'pickup', 'ui_*']);

/** @returns {Manifest} */
const emptyManifest = () => ({ music: {}, ambience: {}, sfx: {}, scenes: {} });

/** @type {LoopHandle} */
const NOOP_LOOP = Object.freeze({ id: '', playing: false, pending: false, stop() {}, setPosition() {}, setGain() {} });

/** Synth notes (audio.note) that may sound at once. */
export const NOTE_VOICES = 32;
/** Option fields a trace keeps (copied, so reused option objects are safe). */
const TRACE_KEYS = Object.freeze(['x', 'y', 'gain', 'pitch', 'pan', 'delay', 'bus', 'fadeIn', 'fade', 'duck', 'len']);

/**
 * @param {AudioOptions} [opts]
 */
export function createAudio(opts = {}) {
  const win = typeof window !== 'undefined' ? window : null;
  const external = !!opts.context;
  const AC = /** @type {typeof AudioContext|undefined} */ (win ? (win.AudioContext || /** @type {any} */ (win).webkitAudioContext) : undefined);
  const search = win && win.location ? win.location.search : '';
  // an external context (tests, the offline render of a trace) ignores ?mute=1: it never reaches the speakers
  const urlMuted = (!external && /[?&]mute=1(&|$)/.test(search)) || opts.muted === true;
  const enabled = (external || !!AC) && !urlMuted;
  /** long tracks go through media elements instead of decoded buffers */
  let streamCapable = enabled && !external && opts.stream !== false && !/[?&]audiostream=0(&|$)/.test(search)
    && !!win && typeof win.Audio === 'function' && !!AC && typeof AC.prototype.createMediaElementSource === 'function';
  const storageKey = opts.storageKey === undefined ? 'pixelcore.audio' : opts.storageKey;
  /** budgeted categories: name → index 1..MAX_BUDGETS, and their caps */
  /** @type {Map<string, number>} */
  const budgetIndex = new Map();
  const budgetCap = new Int16Array(MAX_BUDGETS + 1);
  for (const [cat, n] of Object.entries(opts.voiceBudgets ?? {})) {
    if (budgetIndex.size >= MAX_BUDGETS) break;
    budgetIndex.set(cat, budgetIndex.size + 1);
    budgetCap[budgetIndex.size] = Math.max(1, n | 0);
  }
  const catCount = new Int16Array(MAX_BUDGETS + 1);
  /** @type {Array<any>} oldest voice per budgeted category (scratch) */
  const catOldest = new Array(MAX_BUDGETS + 1).fill(null);
  const rng = makeRng(opts.seed === undefined ? 0xA0D10 : opts.seed);
  const capBytes = (opts.sfxCapMB === undefined ? SFX_CAP_MB : opts.sfxCapMB) * 1048576;

  /** @type {Record<string, number>} */
  const volumes = Object.assign({}, DEFAULT_VOLUMES);
  let muted = false;
  try {
    if (storageKey && win && win.localStorage) {
      const saved = JSON.parse(win.localStorage.getItem(storageKey) || 'null');
      if (saved && typeof saved === 'object') {
        for (const b of BUSES) if (typeof saved[b] === 'number') volumes[b] = Math.min(1, Math.max(0, saved[b]));
        muted = !!saved.muted;
      }
    }
  } catch { /* storage unavailable */ }

  /** @type {Manifest} */
  let manifest = opts.manifest ? parseManifest(opts.manifest).manifest : emptyManifest();
  let manifestBase = '';
  let manifestLoaded = !!opts.manifest;

  /** @type {BaseAudioContext|null} */
  let ctx = null;
  /** decodes sound effects, also before the first gesture (no real context yet) @type {BaseAudioContext|null|undefined} */
  let offline;
  /** @type {Record<string, GainNode>} */
  const bus = {};
  /** @type {GainNode|null} */ let duckNode = null;
  /** between the ambience channel and its bus: held down while a track with `duckAmbience` is wanted @type {GainNode|null} */
  let ambDuckNode = null;
  let ambDuck = 1;
  /** @type {BiquadFilterNode|null} */ let filter = null;
  let unlocked = false;
  /** @type {ReturnType<typeof setInterval>|null} */ let timer = null;
  let lx = 0, ly = 0;
  let useCounter = 0;

  // ---- trace: every API call with a clock time, for an offline render of what a capture played
  let tracing = opts.trace === true || /[?&]audiotrace=1(&|$)/.test(search);
  /** nested API calls (stinger -> play) are not logged twice */
  let quiet = 0;
  let handleSerial = 0;
  /** @type {AudioEvent[]} */
  let traceLog = [];
  /** @type {() => number} */
  let clock = () => (ctx ? ctx.currentTime : 0);
  /**
   * @param {string} op @param {string|null} id @param {any} [o] @param {number} [h]
   * @param {any} [a] @param {any} [b] @param {any} [c] @param {any} [d]
   */
  function log(op, id, o, h, a, b, c, d) {
    /** @type {AudioEvent} */
    const e = { t: clock(), op, id };
    if (o) { /** @type {Record<string, any>} */ const k = {}; for (const f of TRACE_KEYS) if (o[f] !== undefined) k[f] = o[f]; e.o = k; }
    if (h !== undefined) e.h = h;
    if (a !== undefined) e.a = a;
    if (b !== undefined) e.b = b;
    if (c !== undefined) e.c = c;
    if (d !== undefined) e.d = d;
    traceLog.push(e);
  }
  /** A silent handle that still records its calls (muted page under a trace). @param {number} serial @param {string} id */
  function tracedNoop(serial, id) {
    return {
      id, playing: false, pending: false,
      stop(/** @type {number} */ fade = 0.12) { if (tracing && !quiet) log('hstop', null, null, serial, fade); },
      setPosition(/** @type {number} */ x, /** @type {number} */ y) { if (tracing && !quiet) log('hpos', null, null, serial, x, y); },
      setGain(/** @type {number} */ g, /** @type {number} */ time = 0.05) { if (tracing && !quiet) log('hgain', null, null, serial, g, time); },
    };
  }

  // ------------------------------------------------------------------------------------------
  // buffers
  // ------------------------------------------------------------------------------------------

  /**
   * @typedef {object} CacheEntry
   * @property {string} url @property {'music'|'ambience'|'sfx'} kind
   * @property {ArrayBuffer|null} data @property {AudioBuffer|null} buffer
   * @property {Promise<ArrayBuffer|null>|null} fetching @property {Promise<AudioBuffer|null>|null} decoding
   * @property {boolean} failed @property {number} used @property {number} pins
   * @property {number} bytes decoded size counted against the sfx cap @property {boolean} core never evicted
   * @property {number} set serial of the sound set it was last asked for
   * @property {number} hz sample rate to decode at (0 = the decoder's own, 44100)
   */
  /** @type {Map<string, CacheEntry>} */
  const cache = new Map();
  /** @type {{ url: string, decode: boolean }[]} */
  const queue = [];
  let active = 0;
  let sfxBytes = 0, evictions = 0, setSerial = 1;
  let fetchMs = 5;      // running estimate of one fetch (decides whether a missing one-shot may wait)
  /** @type {string|null} */ let sceneId = null;
  // counters for verification (stats())
  let deferred = 0, lateMaxMs = 0, fallbacks = 0, dropped = 0;
  /** @type {string[]} */ const missingIds = [];
  /** @type {string[]} */ const lateIds = [];
  /** ids the synth stood in for (file missing, failed, or not there in time) @type {string[]} */ const fallbackIds = [];

  /** @param {string} file */
  function resolveFile(file) {
    if (/^([a-z]+:)?\/\//i.test(file) || file.startsWith('/') || file.startsWith('data:') || file.startsWith('mem:')) return file;
    return manifestBase + file;
  }

  /** @param {string} url @param {CacheEntry['kind']} kind */
  function entryFor(url, kind) {
    let e = cache.get(url);
    if (!e) { e = { url, kind, data: null, buffer: null, fetching: null, decoding: null, failed: false, used: 0, pins: 0, bytes: 0, core: false, set: 0, hz: 0 }; cache.set(url, e); }
    return e;
  }

  /** Fetch the compressed bytes (works before the context exists). @param {CacheEntry} e */
  function fetchData(e) {
    if (e.data) return Promise.resolve(e.data);
    if (e.failed || typeof fetch !== 'function') return Promise.resolve(null);
    if (!e.fetching) {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      e.fetching = fetch(e.url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((d) => {
        e.fetching = null;
        if (!d || d.byteLength === 0) { e.failed = true; return null; }
        if (t0) fetchMs += ((performance.now() - t0) - fetchMs) * 0.25;
        e.data = d;
        return d;
      }, () => { e.fetching = null; e.failed = true; return null; });
    }
    return e.fetching;
  }

  /**
   * The context that decodes sound effects: an offline one at the files' own 44.1 kHz. It needs no gesture (the core
   * set is ready before the first key press), and buffers stay 8 % smaller than at a 48 kHz output rate; one-shots
   * are resampled at play time anyway (pitch variation). Falls back to the real context.
   */
  function decoder(hz = 0) {
    if (external) return ctx;
    if (offline === undefined) {
      offline = null;
      try {
        const OAC = win ? (win.OfflineAudioContext || /** @type {any} */ (win).webkitOfflineAudioContext) : undefined;
        if (OAC && enabled) offline = new OAC(1, 1, 44100);
      } catch { offline = null; }
    }
    if (hz > 0 && hz !== 44100 && offline) {
      // a second decoder at a lower rate (manifest `hz`); a browser that refuses the rate decodes at 44.1 kHz instead
      let lo = lowRate.get(hz);
      if (lo === undefined) {
        lo = null;
        try { lo = new /** @type {any} */ (offline.constructor)(1, 1, hz); } catch { lo = null; }
        lowRate.set(hz, lo);
      }
      if (lo) return lo;
    }
    return offline || ctx;
  }
  /** decoders at other sample rates, by rate (null = refused) @type {Map<number, BaseAudioContext|null>} */
  const lowRate = new Map();

  /** Decoded buffer for a cache entry (null if the file is missing/corrupt or nothing can decode yet). @param {CacheEntry} e */
  function decode(e) {
    e.used = ++useCounter;
    if (e.buffer) return Promise.resolve(e.buffer);
    const c = decoder(e.hz);
    if (e.failed || !c) return Promise.resolve(null);
    if (!e.decoding) {
      e.decoding = fetchData(e).then((d) => {
        if (!d) return null;
        // decodeAudioData detaches its input: decode a copy, the compressed bytes stay for a later re-decode
        return c.decodeAudioData(d.slice(0)).then((b) => b, () => { e.failed = true; return null; });
      }).then((b) => {
        e.decoding = null;
        if (b) {
          e.buffer = b;
          if (e.kind === 'sfx') { e.bytes = b.length * b.numberOfChannels * 4; sfxBytes += e.bytes; evictSfx(e); }
          else evict(e.kind);
        }
        return b;
      });
    }
    return e.decoding;
  }

  /** Keep only the most recently used decoded music/ambience buffers (decoded-track fallback). @param {CacheEntry['kind']} kind */
  function evict(kind) {
    if (kind === 'sfx') return;
    const limit = MAX_DECODED[kind];
    for (;;) {
      let n = 0;
      /** @type {CacheEntry|null} */ let oldest = null;
      for (const e of cache.values()) {
        if (e.kind !== kind || !e.buffer) continue;
        n++;
        if (e.pins === 0 && (!oldest || e.used < oldest.used)) oldest = e;
      }
      if (n <= limit || !oldest) return;
      oldest.buffer = null;
    }
  }

  /**
   * Bring the decoded sound effects back under the cap: first what the current set does not ask for, least
   * recently used first, then the rest of the set. Core, pinned and the entry just decoded stay.
   * @param {CacheEntry|null} keep
   */
  function evictSfx(keep) {
    while (sfxBytes > capBytes) {
      /** @type {CacheEntry|null} */ let victim = null;
      let victimInSet = true;
      for (const e of cache.values()) {
        if (e.kind !== 'sfx' || !e.buffer || e.bytes === 0 || e.pins > 0 || e.core || e === keep) continue;
        const inSet = e.set === setSerial;
        if (!victim || (victimInSet && !inSet) || (inSet === victimInSet && e.used < victim.used)) { victim = e; victimInSet = inSet; }
      }
      if (!victim) return;
      victim.buffer = null;
      sfxBytes -= victim.bytes; victim.bytes = 0;
      evictions++;
    }
  }

  function pump() {
    while (active < 3 && queue.length) {
      const q = /** @type {typeof queue[number]} */ (queue.shift());
      const e = cache.get(q.url);
      if (!e || e.buffer || e.failed) continue;
      active++;
      const p = q.decode && e.kind === 'sfx' && decoder() ? decode(e) : fetchData(e);
      p.then(() => { active--; pump(); });
    }
  }

  /** Queue a file for background loading. @param {string} url @param {CacheEntry['kind']} kind @param {boolean} [decodeIt] sfx: decode, not only fetch */
  function enqueue(url, kind, decodeIt = true) {
    const e = entryFor(url, kind);
    if (e.buffer || e.failed || e.data && (kind !== 'sfx' || !decodeIt)) return;
    const q = queue.find((x) => x.url === url);
    if (q) q.decode = q.decode || decodeIt; else queue.push({ url, decode: decodeIt });
    pump();
  }

  // ------------------------------------------------------------------------------------------
  // graph
  // ------------------------------------------------------------------------------------------

  /**
   * @typedef {object} Voice
   * @property {GainNode} gain @property {StereoPannerNode|null} pan
   * @property {AudioBufferSourceNode|null} src @property {string} id
   * @property {number} start @property {number} end @property {number} gen
   * @property {number} wait gen of a start that waits for its decode, else -1
   * @property {number} cat budgeted category index (1..8, capped by opts.voiceBudgets, stolen first), else 0
   */
  /** @type {Voice[]} */ const sfxVoices = [];
  /** @type {Voice[]} */ const uiVoices = [];
  /**
   * per id: last start, last variant, resolved urls, the rate bucket (tokens as of tAt), the loudest recent start
   * (yield rule) and counters: calls = play() asked, starts = begun, limited = refused by cooldown or rate.
   * @type {Map<string, { last: number, variant: number, urls: string[]|null, tokens: number, tAt: number, loud: number, loudAt: number, calls: number, starts: number, limited: number }>}
   */
  const sfxState = new Map();
  let limitedTotal = 0;
  /** end time of each sounding synth note (audio.note), in context seconds */
  const noteEnds = new Float64Array(NOTE_VOICES);
  let notesPlayed = 0, notesDropped = 0;

  /** @param {BaseAudioContext} c @param {AudioNode} dest @param {number} n @param {Voice[]} out */
  function makeVoices(c, dest, n, out) {
    for (let i = 0; i < n; i++) {
      const gain = c.createGain();
      /** @type {StereoPannerNode|null} */
      const pan = typeof c.createStereoPanner === 'function' ? c.createStereoPanner() : null;
      if (pan) { plug(gain, pan); plug(pan, dest); } else plug(gain, dest);
      out.push({ gain, pan, src: null, id: '', start: 0, end: 0, gen: 0, wait: -1, cat: 0 });
    }
  }

  function buildGraph() {
    const c = /** @type {BaseAudioContext} */ (ctx);
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 6; limiter.ratio.value = 12;
    limiter.attack.value = 0.003; limiter.release.value = 0.15;
    plug(limiter, c.destination);
    for (const b of BUSES) bus[b] = c.createGain();
    plug(bus.master, limiter);
    filter = c.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = LOWPASS.off; filter.Q.value = 0.7;
    plug(filter, bus.master);
    plug(bus.music, filter);
    plug(bus.ambience, filter);
    plug(bus.sfx, bus.master);
    plug(bus.ui, bus.master);
    duckNode = c.createGain();
    plug(duckNode, bus.music);
    ambDuckNode = c.createGain();
    plug(ambDuckNode, bus.ambience);
    makeVoices(c, bus.sfx, SFX_VOICES, sfxVoices);
    makeVoices(c, bus.ui, UI_VOICES, uiVoices);
    applyVolumes(0);
  }

  /** @param {number} tc */
  function applyVolumes(tc) {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const b of BUSES) {
      const v = b === 'master' && muted ? 0 : volumes[b];
      if (tc <= 0) bus[b].gain.value = v; else bus[b].gain.setTargetAtTime(v, now, tc);
    }
  }

  function persist() {
    try {
      if (storageKey && win && win.localStorage) win.localStorage.setItem(storageKey, JSON.stringify(Object.assign({ muted }, volumes)));
    } catch { /* storage unavailable */ }
  }

  function ensureContext() {
    if (ctx || !enabled) return ctx;
    ctx = opts.context || new /** @type {typeof AudioContext} */ (AC)({ latencyHint: 'interactive' });
    buildGraph();
    return ctx;
  }

  const running = () => !!ctx && (external || ctx.state === 'running');

  // ------------------------------------------------------------------------------------------
  // music / ambience channels
  // ------------------------------------------------------------------------------------------

  /** @typedef {import('./looper.js').Looper | import('./stream.js').StreamLooper} AnyLooper */

  /**
   * One cross-fading channel (music or ambience).
   * @param {'music'|'ambience'} kind
   */
  function createChannel(kind) {
    /** @type {{ id: string, looper: AnyLooper, entry: CacheEntry|null }|null} */
    let cur = null;
    /** @type {{ looper: AnyLooper, entry: CacheEntry|null }[]} */
    const dying = [];
    /** a stream created ahead of its use (preloadScene) @type {{ id: string, looper: import('./stream.js').StreamLooper }|null} */
    let warm = null;
    /** @type {string|null} */
    let want = null;
    let wantFade = 1.5;
    let seq = 0;
    /** @type {string|null} */
    let loading = null;

    /** @param {string} id @returns {TrackDef|undefined} */
    const def = (id) => manifest[kind][id];
    const dest = () => (kind === 'music' ? /** @type {GainNode} */ (duckNode) : /** @type {GainNode} */ (ambDuckNode));
    /** @param {TrackDef} d */
    const loopOpts = (d) => ({ loop: d.loop !== false, xfade: d.loopXfade || 0, duration: d.duration, loopStart: d.loopStart, loopEnd: d.loopEnd, onBlocked });
    /** The browser refuses element playback: give up streaming and play the wanted track from a decoded buffer. */
    function onBlocked() {
      streamCapable = false;
      if (warm) { warm.looper.dispose(); warm = null; }
      if (cur && cur.looper.stream) { cur.looper.dispose(); cur = null; }
      loading = null;
      apply();
    }
    /** @param {string} id @param {TrackDef} d */
    const streamable = (id, d) => { const e = cache.get(resolveFile(d.file)); return streamCapable && !!ctx && !(e && e.buffer) && id !== ''; };

    function apply() {
      if (!running() || !manifestLoaded) return;
      const c = /** @type {BaseAudioContext} */ (ctx);
      if (cur && cur.id === want) return;
      if (!want) { fadeOutCurrent(c.currentTime, wantFade); return; }
      const id = want, d = def(id);
      if (!d) { fadeOutCurrent(c.currentTime, wantFade); return; }
      if (loading === id) return;
      loading = id;
      const token = ++seq;
      const gain = d.gain === undefined ? 1 : d.gain;

      if (streamable(id, d)) {
        // streamed: the old track keeps playing until the new one can play, then they cross-fade
        /** @type {import('./stream.js').StreamLooper} */ let s;
        if (warm && warm.id === id) { s = warm.looper; warm = null; }
        else s = createStreamLooper(/** @type {AudioContext} */ (c), resolveFile(d.file), dest(), loopOpts(d));
        s.ready.then((ok) => {
          if (loading === id) loading = null;
          if (token !== seq || want !== id || !ctx) { s.dispose(); return; }
          const now = ctx.currentTime;
          const hadTrack = !!cur;
          fadeOutCurrent(now, wantFade);
          if (!ok) { s.dispose(); return; } // missing file: silence rather than an error
          s.start(now + 0.02, gain, hadTrack ? wantFade : Math.min(wantFade, 0.8));
          cur = { id, looper: s, entry: null };
        });
        return;
      }

      const e = entryFor(resolveFile(d.file), kind);
      e.pins++;
      decode(e).then((buf) => {
        e.pins--;
        if (loading === id) loading = null;
        if (token !== seq || want !== id || !ctx) return;
        const now = ctx.currentTime;
        const hadTrack = !!cur;
        fadeOutCurrent(now, wantFade);
        if (!buf) return; // missing file: silence rather than an error
        const looper = createLooper(ctx, buf, dest(), loopOpts(d));
        e.pins++;
        looper.start(now + 0.02, gain, hadTrack ? wantFade : Math.min(wantFade, 0.8));
        cur = { id, looper, entry: e };
      });
    }

    /** @param {number} now @param {number} fade */
    function fadeOutCurrent(now, fade) {
      if (!cur) return;
      cur.looper.stop(now, fade);
      dying.push(cur);
      cur = null;
    }

    return {
      get id() { return cur ? cur.id : null; },
      get want() { return want; },
      get streamed() { return !!cur && cur.looper.stream; },
      /** live media elements of this channel */
      get elements() {
        let n = warm ? warm.looper.elements : 0;
        if (cur && cur.looper.stream) n += /** @type {import('./stream.js').StreamLooper} */ (cur.looper).elements;
        for (const d of dying) if (d.looper.stream) n += /** @type {import('./stream.js').StreamLooper} */ (d.looper).elements;
        return n;
      },
      get loops() { return cur && cur.looper.stream ? /** @type {import('./stream.js').StreamLooper} */ (cur.looper).loops : 0; },
      /** @param {string|null} id @param {number} fade */
      set(id, fade) { want = id; wantFade = fade; apply(); },
      apply,
      /** Open the stream of a track that is about to be asked for. @param {string|undefined} id */
      warm(id) {
        if (!id || !running() || (cur && cur.id === id) || loading === id || (warm && warm.id === id)) return;
        const d = def(id);
        if (!d || !streamable(id, d)) return;
        if (warm) warm.looper.dispose();
        warm = { id, looper: createStreamLooper(/** @type {AudioContext} */ (ctx), resolveFile(d.file), dest(), loopOpts(d)) };
      },
      /** @param {number} now */
      tick(now) {
        if (cur) cur.looper.tick(now);
        for (let i = dying.length - 1; i >= 0; i--) {
          const d = dying[i];
          if (d.looper.done(now)) { d.looper.dispose(); if (d.entry) d.entry.pins--; dying.splice(i, 1); evict(kind); }
        }
      },
      /** @param {number} now */
      position(now) { return cur ? cur.looper.position(now) : 0; },
      /** @param {boolean} hold */
      hold(hold) {
        if (cur) { if (hold) cur.looper.pause(); else cur.looper.resume(); }
        for (const d of dying) { if (hold) d.looper.pause(); else d.looper.resume(); }
      },
      dispose() {
        if (cur) cur.looper.dispose();
        for (const d of dying) d.looper.dispose();
        if (warm) warm.looper.dispose();
        cur = null; warm = null; dying.length = 0;
      },
    };
  }

  const music = createChannel('music');
  const ambience = createChannel('ambience');
  /** @type {string|null} */
  let wantScene = null;
  let sceneFade = 2;

  // ------------------------------------------------------------------------------------------
  // sound sets
  // ------------------------------------------------------------------------------------------

  /** @param {string} id */
  function stateFor(id) {
    let s = sfxState.get(id);
    if (!s) { s = { last: -1, variant: -1, urls: null, tokens: 1e3, tAt: 0, loud: 0, loudAt: -1, calls: 0, starts: 0, limited: 0 }; sfxState.set(id, s); }
    return s;
  }

  /** @param {string} id @returns {string[]|null} */
  function sfxUrls(id) {
    const s = stateFor(id);
    if (s.urls) return s.urls;
    const d = manifest.sfx[id];
    if (!d || !d.files || !d.files.length) return null;
    s.urls = d.files.map(resolveFile);
    if (d.hz) for (const u of s.urls) entryFor(u, 'sfx').hz = d.hz;
    return s.urls;
  }

  /** The id a name stands for (manifest `aliases`); ids pass through. @param {string} id */
  function resolveId(id) {
    if (manifest.sfx[id] || !manifest.aliases) return id;
    const a = manifest.aliases[id];
    return a === undefined ? id : a;
  }

  /** members of the on-demand sets, by id (built on first use; cleared with the manifest) @type {Map<string, string[]>|null} */
  let groups = null;
  /**
   * `id` is wanted and is not decoded: if it belongs to an on-demand set, decode the whole set (it joins the current
   * set, so the cap evicts it last among what the scene does not list).
   * @param {string} id
   */
  function loadGroupOf(id) {
    if (!groups) {
      groups = new Map();
      const sets = manifest.sets;
      if (sets) for (const name of Object.keys(sets)) {
        if (name === 'core' || name === 'common') continue;
        const ids = expand(sets[name]);
        for (const m of ids) if (!groups.has(m)) groups.set(m, ids);
      }
    }
    const g = groups.get(id);
    if (!g || opts.preloadSfx === false) return;
    for (let i = 0; i < g.length; i++) wantSfx(g[i], true, true);
  }

  /** Sfx ids named by a set: ids, `prefix*`, `category:<name>`. @param {readonly string[]|undefined} patterns */
  function expand(patterns) {
    /** @type {string[]} */ const out = [];
    if (!patterns) return out;
    const ids = Object.keys(manifest.sfx);
    for (const p of patterns) {
      if (p.startsWith('set:')) { const sub = manifest.sets && manifest.sets[p.slice(4)]; if (sub && p !== 'set:core' && p !== 'set:common') for (const id of expand(sub.filter((q) => !q.startsWith('set:')))) if (!out.includes(id)) out.push(id); }
      else if (p.startsWith('category:')) { const c = p.slice(9); for (const id of ids) if (manifest.sfx[id].category === c && !out.includes(id)) out.push(id); }
      else if (p.endsWith('*')) { const pre = p.slice(0, -1); for (const id of ids) if (id.startsWith(pre) && !out.includes(id)) out.push(id); }
      else if (manifest.sfx[p] && !out.includes(p)) out.push(p);
    }
    return out;
  }

  /** Decode the always-loaded set (works before the first gesture). */
  function preloadCore() {
    if (!enabled || opts.preloadSfx === false || !manifestLoaded) return;
    for (const id of expand((manifest.sets && manifest.sets.core) || DEFAULT_CORE)) {
      const urls = sfxUrls(id);
      if (!urls) continue;
      for (const u of urls) { entryFor(u, 'sfx').core = true; enqueue(u, 'sfx'); }
    }
  }

  /**
   * Make `ids` the current set: decode them while they fit under the cap (by the manifest durations), keep only the
   * compressed bytes of the rest (decoded on first use).
   * @param {string[]} ids @param {boolean} decodeIt
   */
  function loadSet(ids, decodeIt) {
    const rate = offline ? 44100 : ctx ? ctx.sampleRate : 44100;
    let est = 0;
    for (const e of cache.values()) if (e.core || e.pins > 0) est += e.bytes;
    for (const id of ids) {
      const urls = sfxUrls(id), d = manifest.sfx[id];
      if (!urls) continue;
      if (streams(d)) { if (decodeIt) wantSfx(id, true, false); continue; }
      for (let k = 0; k < urls.length; k++) {
        const e = entryFor(urls[k], 'sfx');
        if (decodeIt) e.set = setSerial;
        if (e.core) continue;
        est += e.bytes || (d.durations && d.durations[k] ? d.durations[k] : 1) * (d.hz || rate) * 4;
        enqueue(urls[k], 'sfx', decodeIt && est <= capBytes);
      }
    }
  }

  /** @param {string} id scene */
  function sceneIds(id) {
    const r = manifest.scenes[id];
    return expand(manifest.sets && manifest.sets.common).concat(expand(r && r.sfx)).filter((v, i, a) => a.indexOf(v) === i);
  }

  /** Switch the sound set to a scene's. @param {string} id */
  function useSceneSet(id) {
    if (!enabled || opts.preloadSfx === false || !manifestLoaded) return;
    setSerial++;
    loadSet(sceneIds(id), true);
    // on-demand sets: keep their compressed bytes at hand (a few hundred KB), so the first use only has to decode
    const sets = manifest.sets;
    if (sets) for (const name of Object.keys(sets)) if (name !== 'core' && name !== 'common') loadSet(expand(sets[name]), false);
    evictSfx(null);
  }

  // ------------------------------------------------------------------------------------------
  // sfx
  // ------------------------------------------------------------------------------------------

  /** Pan (-1..1) and attenuation (0..1) of a world position; results in _pan/_att. @param {number} x @param {number} y */
  function spatial(x, y) {
    const dx = x - lx, dy = y - ly;
    _pan = dx / PAN_RANGE; if (_pan < -1) _pan = -1; else if (_pan > 1) _pan = 1;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= REF_DIST) _att = 1;
    else if (d >= MAX_DIST) _att = 0;
    else { const k = 1 - (d - REF_DIST) / (MAX_DIST - REF_DIST); _att = k * k; }
  }
  let _pan = 0, _att = 1;

  /**
   * Find a free voice; enforce the per-id limit by fading the oldest voice of that id, and the voice budget of a
   * budgeted category by fading the oldest voice of that category.
   * @param {Voice[]} pool @param {string} id @param {number} max @param {number} now @param {number} cat
   * @returns {Voice|null}
   */
  function allocVoice(pool, id, max, now, cat) {
    /** @type {Voice|null} */ let free = null;
    /** @type {Voice|null} */ let oldestSame = null;
    /** @type {Voice|null} */ let oldest = null;
    /** @type {Voice|null} */ let oldestBudgeted = null;
    let same = 0;
    catCount.fill(0); catOldest.fill(null);
    for (let i = 0; i < pool.length; i++) {
      const v = pool[i];
      if (v.end <= now) { if (!free) free = v; continue; }
      if (!oldest || v.start < oldest.start) oldest = v;
      if (v.id === id) { same++; if (!oldestSame || v.start < oldestSame.start) oldestSame = v; }
      if (v.cat > 0 && v.id !== '') {
        catCount[v.cat]++;
        if (!catOldest[v.cat] || v.start < catOldest[v.cat].start) catOldest[v.cat] = v;
        if (!oldestBudgeted || v.start < oldestBudgeted.start) oldestBudgeted = v;
      }
    }
    if (same >= max && oldestSame) {
      if (oldestSame.cat > 0) { catCount[oldestSame.cat]--; if (catOldest[oldestSame.cat] === oldestSame) catOldest[oldestSame.cat] = null; }
      if (oldestSame === oldestBudgeted) oldestBudgeted = null;
      cutVoice(oldestSame, now);
    }
    if (cat > 0 && catCount[cat] >= budgetCap[cat] && catOldest[cat]) {
      const victim = catOldest[cat];
      if (victim === oldestBudgeted) oldestBudgeted = null;
      cutVoice(victim, now);
    }
    if (!free && oldest) {
      // pool exhausted: hard-steal the oldest budgeted voice, else the oldest voice
      const victim = oldestBudgeted || oldest;
      cutVoice(victim, now);
      if (victim.src) { try { victim.src.stop(now); } catch { /* already stopped */ } }
      free = victim;
    }
    return free;
  }

  /** Fade a voice out quickly and free it. @param {Voice} v @param {number} now */
  function cutVoice(v, now) {
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setTargetAtTime(0, now, 0.006);
    if (v.src) { try { v.src.stop(now + 0.04); } catch { /* already stopped */ } }
    v.end = now + 0.04;
    v.wait = -1;
    v.id = ''; // no longer counts toward its id's limit while it fades
  }

  /** @param {Voice} v @param {AudioBuffer} buf @param {number} when @param {number} rate */
  function startBuffer(v, buf, when, rate) {
    const c = /** @type {BaseAudioContext} */ (ctx);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    plug(src, v.gain);
    src.start(when);
    v.src = src;
    v.end = when + buf.duration / rate + 0.02;
  }

  /** @param {string[]} list @param {string} id */
  const note = (list, id) => { if (list.length < 40 && !list.includes(id)) list.push(id); };

  /** streamed one-shots (manifest `stream`), one media element per id @type {Map<string, { el: HTMLAudioElement, src: MediaElementAudioSourceNode, g: GainNode, pan: StereoPannerNode|null }>} */
  const sfxStreams = new Map();
  /** May this id be streamed now? @param {SfxDef|undefined} d */
  const streams = (d) => !!d && d.stream === true && streamCapable && !!ctx;

  /** The media element of a streamed one-shot (created on first use: call it ahead to have it buffered). @param {string} id @param {SfxDef} d */
  function sfxStream(id, d) {
    let s = sfxStreams.get(id);
    if (!s) {
      const c = /** @type {AudioContext} */ (ctx);
      const el = new Audio();
      el.preload = 'auto';
      /** @type {any} */ (el).preservesPitch = false;
      el.src = resolveFile(d.files[0]);
      const src = c.createMediaElementSource(el), g = c.createGain();
      const pan = typeof c.createStereoPanner === 'function' ? c.createStereoPanner() : null;
      plug(src, g);
      if (pan) { plug(g, pan); plug(pan, bus.sfx); } else plug(g, bus.sfx);
      s = { el, src, g, pan };
      sfxStreams.set(id, s);
    }
    return s;
  }

  /**
   * Start a streamed one-shot. A browser that refuses element playback turns streaming off for this id: it is
   * decoded like any other sound from then on (and this start is played that way).
   * @param {string} id @param {SfxDef} d @param {number} gain @param {number} pan @param {number} rate @param {number} now
   */
  function playStreamed(id, d, gain, pan, rate, now) {
    const s = sfxStream(id, d);
    s.g.gain.cancelScheduledValues(now);
    s.g.gain.setValueAtTime(gain, now);
    if (s.pan) s.pan.pan.setValueAtTime(pan, now);
    try { s.el.currentTime = 0; } catch { /* not seekable yet: it is at 0 anyway */ }
    s.el.playbackRate = rate;
    const pr = s.el.play();
    if (pr && typeof pr.catch === 'function') pr.catch((/** @type {any} */ err) => {
      if (!err || err.name === 'AbortError') return;
      d.stream = false; streamFallbacks++;
      const st = sfxState.get(id);
      if (st) { st.last = -1; st.tokens += 1; }
      _streamOpts.gain = gain / (d.gain !== undefined ? d.gain : 1); _streamOpts.pan = pan; _streamOpts.pitch = rate;
      play(id, _streamOpts);
    });
  }
  let streamFallbacks = 0;

  /** Queue the files of one id: decoded, or (streamed ids) the element opened. @param {string} id @param {boolean} decodeIt @param {boolean} mark */
  function wantSfx(id, decodeIt, mark) {
    const d = manifest.sfx[id];
    if (streams(d)) { if (decodeIt && running()) sfxStream(id, d); return; }
    const urls = sfxUrls(id);
    if (!urls) return;
    for (let k = 0; k < urls.length; k++) { if (mark) entryFor(urls[k], 'sfx').set = setSerial; enqueue(urls[k], 'sfx', decodeIt); }
  }

  /**
   * Play a one-shot. Returns a voice token (0 = nothing was played) usable with `stop`.
   * @param {string} id @param {PlayOpts} [o]
   */
  function play(id, o) {
    const serial = ++handleSerial;
    if (tracing && !quiet) log('play', id, o, serial);
    const token = playNow(id, o);
    if (token && tracing) voiceSerial.set(token, serial);
    return token;
  }
  /** voice token -> play serial (a traced stop() names the play it stops) @type {Map<number, number>} */
  const voiceSerial = new Map();

  /** @param {string} id @param {PlayOpts} [o] */
  function playNow(id, o) {
    if (!running()) return 0;
    const c = /** @type {BaseAudioContext} */ (ctx);
    const now = c.currentTime;
    if (manifest.sfx[id] === undefined) id = resolveId(id);
    const d = manifest.sfx[id];
    const s = stateFor(id);
    s.calls++;
    const cooldown = d && d.cooldown !== undefined ? d.cooldown : 0.02;
    if (now - s.last < cooldown) { s.limited++; limitedTotal++; return 0; }
    let pan = o && o.pan !== undefined ? o.pan : 0, att = 1;
    if (o && o.x !== undefined && o.y !== undefined) { spatial(o.x, o.y); pan = _pan; att = _att; if (att <= 0.002) return 0; }
    // rate limit: a bucket of `burst` starts refilled at `rate` per second; near empty, a quiet request yields
    const perSec = d && d.rate !== undefined ? d.rate : DEFAULT_RATE;
    if (perSec > 0) {
      const cap = d && d.burst !== undefined ? d.burst : perSec < 6 ? 2 : 3;
      let tk = s.tokens + (now - s.tAt) * perSec;
      if (tk > cap) tk = cap;
      const ask = (o && o.gain !== undefined ? o.gain : 1) * att;
      if (now - s.loudAt > 0.6) s.loud = 0;
      s.tokens = tk; s.tAt = now;
      if (tk < 1 || (tk < 2 && ask < s.loud * YIELD)) { s.limited++; limitedTotal++; return 0; }
      s.tokens = tk - 1;
      if (ask >= s.loud) { s.loud = ask; s.loudAt = now; }
    }
    if (streams(d)) {
      s.last = now; s.starts++;
      let sg = (d.gain !== undefined ? d.gain : 1) * (o && o.gain !== undefined ? o.gain : 1) * att;
      let sr = o && o.pitch !== undefined ? o.pitch : 1;
      if (d.pitchVar) sr *= 1 + (rng() * 2 - 1) * d.pitchVar;
      sg *= 1 + (rng() * 2 - 1) * (d.gainVar !== undefined ? d.gainVar : 0.05);
      playStreamed(id, /** @type {SfxDef} */ (d), sg, pan, sr, now);
      return 0;
    }
    const uiBus = (o && o.bus === 'ui') || (d && d.bus === 'ui') || (!o || !o.bus) && id.startsWith('ui_');
    const pool = uiBus ? uiVoices : sfxVoices;
    const cat = d && d.category ? (budgetIndex.get(d.category) ?? 0) : 0;
    const v = allocVoice(pool, id, d && d.max !== undefined ? d.max : 3, now, cat);
    if (!v) return 0;
    s.last = now; s.starts++;
    const when = now + (o && o.delay ? o.delay : 0);
    let gain = (d && d.gain !== undefined ? d.gain : 1) * (o && o.gain !== undefined ? o.gain : 1) * att;
    let rate = o && o.pitch !== undefined ? o.pitch : 1;
    if (d && d.pitchVar) rate *= 1 + (rng() * 2 - 1) * d.pitchVar;
    gain *= 1 + (rng() * 2 - 1) * (d && d.gainVar !== undefined ? d.gainVar : 0.05);

    // variant: random, never the same file twice in a row
    /** @type {AudioBuffer|null} */ let buf = null;
    /** @type {Promise<AudioBuffer|null>|null} */ let pending = null;
    const urls = sfxUrls(id);
    if (urls) {
      let k = urls.length === 1 ? 0 : Math.floor(rng() * urls.length);
      if (urls.length > 1 && k === s.variant) k = (k + 1) % urls.length;
      const e = entryFor(urls[k], 'sfx');
      if (e.buffer) { buf = e.buffer; e.used = ++useCounter; }
      else if (!e.failed) {
        // not decoded (outside the current set, or evicted): another variant that is ready beats waiting
        for (let i = 0; i < urls.length && !buf; i++) { const alt = cache.get(urls[i]); if (alt && alt.buffer) { buf = alt.buffer; alt.used = ++useCounter; k = i; } }
        loadGroupOf(id);     // a member of an on-demand set: the rest of the set is wanted next
        const p = decode(e); // ready for next time
        // ... else wait for it when it can only take a moment (bytes in memory, or fetches are fast here)
        if (!buf && !external && (e.data || fetchMs < 60)) pending = p;
      }
      s.variant = k;
      if (d.gains && d.gains[k] !== undefined) gain *= d.gains[k];
    } else if (!d) note(missingIds, id);

    v.gen++; v.id = id; v.start = now; v.wait = -1; v.cat = cat;
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setValueAtTime(gain, now);
    if (v.pan) v.pan.pan.setValueAtTime(pan, now);
    if (buf) startBuffer(v, buf, when, rate);
    else if (pending) {
      const gen = v.gen;
      v.src = null; v.wait = gen;
      v.end = when + DEFER_MAX + 0.05;
      deferred++; note(lateIds, id);
      pending.then((b) => {
        if (!ctx || v.wait !== gen || v.gen !== gen) return;
        v.wait = -1;
        const t = ctx.currentTime, waited = t - now;
        if (b && waited <= DEFER_MAX) { startBuffer(v, b, Math.max(when, t), rate); if (waited * 1000 > lateMaxMs) lateMaxMs = waited * 1000; }
        else if (!b) { fallbacks++; note(fallbackIds, id); v.end = t + playSynth(ctx, v.gain, id, { pitch: rate, when: Math.max(when, t) }) + 0.03; }
        else { dropped++; v.end = t; }
      });
    } else {
      v.src = null;
      fallbacks++; note(fallbackIds, id);
      v.end = when + playSynth(c, v.gain, id, { pitch: rate, when }) + 0.03;
    }
    return ((pool === uiVoices ? SFX_VOICES : 0) + pool.indexOf(v) + 1) * 65536 + (v.gen & 0xffff);
  }

  /** @param {number} token @param {number} [fade] */
  function stop(token, fade = 0.03) {
    if (tracing && !quiet && token) log('stopv', null, null, voiceSerial.get(token) ?? 0, fade);
    if (!ctx || !token) return;
    const idx = Math.floor(token / 65536) - 1, gen = token & 0xffff;
    const v = idx < SFX_VOICES ? sfxVoices[idx] : uiVoices[idx - SFX_VOICES];
    if (!v || (v.gen & 0xffff) !== gen) return;
    const now = ctx.currentTime;
    if (v.end <= now) return;
    v.wait = -1;
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setTargetAtTime(0, now, Math.max(0.004, fade / 4));
    if (v.src) { try { v.src.stop(now + fade + 0.02); } catch { /* already stopped */ } }
    v.end = now + fade + 0.02;
  }

  /**
   * @typedef {LoopHandle & { _x: number, _y: number, _pos: boolean, _gain: number, _base: number,
   *   _node: GainNode|null, _pan: StereoPannerNode|null, _looper: import('./looper.js').Looper|null,
   *   _synth: { stop: (f?: number) => void }|null, _stopAt: number, _pitch: number, _fadeIn: number, _serial: number }} LoopImpl
   */
  /** @type {LoopImpl[]} */
  const loops = [];

  /** Level share of one loop when several of its id run at once. @param {string} id */
  function crowd(id) {
    let n = 0;
    for (let i = 0; i < loops.length; i++) if (loops[i].id === id && loops[i].playing) n++;
    return n > LOOP_CROWD ? Math.sqrt(LOOP_CROWD / n) : 1;
  }

  /** @param {LoopImpl} h @param {number} tc */
  function placeLoop(h, tc) {
    if (!h._node || !ctx) return;
    let pan = 0, att = 1;
    if (h._pos) { spatial(h._x, h._y); pan = _pan; att = _att; }
    const now = ctx.currentTime;
    h._node.gain.setTargetAtTime(h._base * h._gain * att * crowd(h.id), now, tc);
    if (h._pan) h._pan.pan.setTargetAtTime(pan, now, tc);
  }

  /** @param {string} id */
  function placeLoopsOf(id) { for (let i = 0; i < loops.length; i++) if (loops[i].id === id && loops[i].playing) placeLoop(loops[i], 0.05); }

  /**
   * Start a looping sound. Stop it through the returned handle. Uses the native seamless loop, or
   * cross-fade looping when the manifest entry has `loopXfade`. At most `maxLoops` (8) of one id run at
   * once (further calls return a handle with `playing: false`), and more than two share the level.
   * Before the first user gesture the handle is PENDING (`playing: true, pending: true`): it remembers stop /
   * setGain / setPosition and starts by itself when the audio unlocks. Only `?mute=1` / no Web Audio give a
   * silent handle (`playing: false`).
   * @param {string} id @param {PlayOpts & { fadeIn?: number }} [o]
   * @returns {LoopHandle}
   */
  function loop(id, o) {
    const serial = ++handleSerial;
    if (tracing && !quiet) log('loop', id, o, serial);
    if (!enabled) return tracing ? tracedNoop(serial, id) : NOOP_LOOP;
    if (manifestLoaded && manifest.sfx[id] === undefined) id = resolveId(id);
    const d = manifest.sfx[id];
    let same = 0;
    for (let i = 0; i < loops.length; i++) if (loops[i].id === id && loops[i].playing) same++;
    if (same >= (d && d.maxLoops !== undefined ? d.maxLoops : MAX_LOOPS)) return tracing ? tracedNoop(serial, id) : NOOP_LOOP;
    /** @type {LoopImpl} */
    const h = {
      id, playing: true, pending: true,
      _x: o && o.x !== undefined ? o.x : 0, _y: o && o.y !== undefined ? o.y : 0,
      _pos: !!(o && o.x !== undefined && o.y !== undefined),
      _gain: o && o.gain !== undefined ? o.gain : 1, _base: 1,
      _pitch: o && o.pitch !== undefined ? o.pitch : 1, _fadeIn: o && o.fadeIn !== undefined ? o.fadeIn : 0.08,
      _node: null, _pan: null, _looper: null, _synth: null, _stopAt: Infinity, _serial: serial,
      stop(fade = 0.12) {
        if (tracing && !quiet) log('hstop', null, null, serial, fade);
        if (!h.playing) return;
        h.playing = false;
        if (!ctx || !h._node) { h._stopAt = -1; return; }          // never started: tick() drops it
        const now = ctx.currentTime;
        if (h._looper) h._looper.stop(now, fade);
        if (h._synth) h._synth.stop(fade);
        h._stopAt = now + fade + 0.1;
        placeLoopsOf(h.id);
      },
      setPosition(x, y) { if (tracing && !quiet) log('hpos', null, null, serial, x, y); h._x = x; h._y = y; h._pos = true; placeLoop(h, 0.03); },
      setGain(g, time = 0.05) { if (tracing && !quiet) log('hgain', null, null, serial, g, time); h._gain = g; placeLoop(h, Math.max(0.005, time / 3)); },
    };
    loops.push(h);
    if (running()) startLoop(h);
    return h;
  }

  /** Build the nodes of a loop handle and begin playback (at once, or when the audio unlocks). @param {LoopImpl} h */
  function startLoop(h) {
    const c = /** @type {BaseAudioContext} */ (ctx);
    if (manifest.sfx[h.id] === undefined) h.id = resolveId(h.id);
    const id = h.id, d = manifest.sfx[id];
    h.pending = false;
    h._base = d && d.gain !== undefined ? d.gain : 1;
    const node = c.createGain();
    /** @type {StereoPannerNode|null} */
    const pan = typeof c.createStereoPanner === 'function' ? c.createStereoPanner() : null;
    if (pan) { plug(node, pan); plug(pan, bus.sfx); } else plug(node, bus.sfx);
    h._node = node; h._pan = pan;
    node.gain.value = 0;
    placeLoop(h, 0.005);
    if (crowd(id) < 1) placeLoopsOf(id);
    const urls = sfxUrls(id);
    /** @param {AudioBuffer|null} buf */
    const begin = (buf) => {
      if (!h.playing || !ctx || !h._node) return;
      if (buf) {
        // sfx loops ship seamless (tail baked into the head, decoded without padding): loop them natively
        // unless the manifest asks for a cross-fade
        const xf = d && d.loopXfade !== undefined ? d.loopXfade : 0;
        h._looper = createLooper(ctx, buf, h._node, { loop: true, xfade: xf, rate: h._pitch });
        h._looper.start(ctx.currentTime + 0.01, 1, h._fadeIn);
      } else {
        if (!d) note(missingIds, id);
        fallbacks++; note(fallbackIds, id);
        h._synth = startSynthLoop(ctx, h._node, id, { gain: 1 });
      }
    };
    if (urls) {
      const e = entryFor(urls[0], 'sfx');
      if (e.buffer) { e.used = ++useCounter; begin(e.buffer); } else { loadGroupOf(id); decode(e).then(begin); }
    } else begin(null);
  }

  /** loops started through sfxLoop, by key @type {Map<string, LoopHandle>} */
  const keyed = new Map();

  // ------------------------------------------------------------------------------------------
  // stingers
  // ------------------------------------------------------------------------------------------

  /** streamed one-shot music cues @type {Map<string, { el: HTMLAudioElement, src: MediaElementAudioSourceNode, g: GainNode }>} */
  const stingers = new Map();

  /** @param {string} id @param {TrackDef} d */
  function stingerStream(id, d) {
    let s = stingers.get(id);
    if (!s) {
      const c = /** @type {AudioContext} */ (ctx);
      const el = new Audio();
      el.preload = 'auto';
      el.src = resolveFile(d.file);
      const src = c.createMediaElementSource(el), g = c.createGain();
      plug(src, g); plug(g, bus.music);
      s = { el, src, g };
      stingers.set(id, s);
    }
    return s;
  }

  /** Open the streams of every one-shot music cue (they are small) so the first one starts at once. */
  function warmStingers() {
    if (!streamCapable || !running() || !manifestLoaded) return;
    for (const id of Object.keys(manifest.music)) { const d = manifest.music[id]; if (d.loop === false) stingerStream(id, d); }
  }

  // ------------------------------------------------------------------------------------------
  // tick / unlock
  // ------------------------------------------------------------------------------------------

  function tick() {
    if (!ctx) return;
    const now = ctx.currentTime;
    music.tick(now); ambience.tick(now);
    // the bed makes room for a track that asks for it (a tense cue): down in ~0.6 s, back in ~1.5 s
    const mw = music.want, md = mw ? manifest.music[mw] : undefined;
    const wantDuck = md && md.duckAmbience !== undefined ? md.duckAmbience : 1;
    if (wantDuck !== ambDuck && ambDuckNode) {
      ambDuckNode.gain.cancelScheduledValues(now);
      ambDuckNode.gain.setTargetAtTime(wantDuck, now, wantDuck < ambDuck ? 0.2 : 0.5);
      ambDuck = wantDuck;
    }
    for (let i = loops.length - 1; i >= 0; i--) {
      const h = loops[i];
      if (h._looper) h._looper.tick(now);
      if (now > h._stopAt) {
        if (h._looper) h._looper.dispose();
        if (h._node) h._node.disconnect();
        if (h._pan) h._pan.disconnect();
        h._node = null; h._pan = null; h._looper = null; h._synth = null;
        loops.splice(i, 1);
      }
    }
    for (let i = oneShots.length - 1; i >= 0; i--) {
      if (oneShots[i].done(now)) { oneShots[i].dispose(); oneShots.splice(i, 1); }
    }
  }

  /** @type {import('./looper.js').Looper[]} decoded stingers in flight */
  const oneShots = [];

  function onRunning() {
    if (unlocked) return;
    unlocked = true; audio.unlocked = true;
    removeGestureListeners();
    if (!external && !timer) timer = setInterval(tick, 120);
    applyWanted();
    preloadCore();
    // loops asked for before the gesture start now (stopped ones are dropped by tick)
    for (let i = 0; i < loops.length; i++) if (loops[i].pending && loops[i].playing) startLoop(loops[i]);
  }

  function applyWanted() {
    if (!manifestLoaded) return;
    if (wantScene !== null) {
      const r = manifest.scenes[wantScene];
      if (r) { music.set(r.music || null, sceneFade); ambience.set(r.ambience || null, sceneFade); }
      wantScene = null;
      warmStingers();
    }
    music.apply(); ambience.apply();
  }

  /** @returns {Promise<boolean>} */
  function unlock() {
    const c = ensureContext();
    if (!c) return Promise.resolve(false);
    if (external) { onRunning(); return Promise.resolve(true); }
    const ac = /** @type {AudioContext} */ (c);
    if (ac.state === 'running') { onRunning(); return Promise.resolve(true); }
    return ac.resume().then(() => { if (ac.state === 'running') onRunning(); return ac.state === 'running'; }, () => false);
  }

  const gestureEvents = ['pointerdown', 'keydown', 'touchend'];
  const onGesture = () => { unlock(); };
  let listening = false;
  function addGestureListeners() {
    if (!win || !enabled || external || listening) return;
    listening = true;
    for (const ev of gestureEvents) win.addEventListener(ev, onGesture, { capture: true, passive: true });
  }
  function removeGestureListeners() {
    if (!win || !listening) return;
    listening = false;
    for (const ev of gestureEvents) win.removeEventListener(ev, onGesture, { capture: true });
  }
  addGestureListeners();

  let hiddenSuspended = false;
  if (win && enabled && !external && opts.pauseWhenHidden !== false && win.document) {
    win.document.addEventListener('visibilitychange', () => {
      const ac = /** @type {AudioContext|null} */ (ctx);
      if (!ac || !unlocked) return;
      if (win.document.hidden) {
        // media elements would play on into the suspended context: hold them too
        if (ac.state === 'running') { hiddenSuspended = true; music.hold(true); ambience.hold(true); ac.suspend(); }
      } else if (hiddenSuspended) { hiddenSuspended = false; ac.resume(); music.hold(false); ambience.hold(false); }
    });
  }

  // ------------------------------------------------------------------------------------------
  // manifest
  // ------------------------------------------------------------------------------------------

  /** The manifest is known: start what was asked for meanwhile. */
  function onManifest() {
    manifestLoaded = true;
    sfxState.clear(); groups = null;
    preloadCore();
    if (sceneId !== null) useSceneSet(sceneId);
    if (unlocked) applyWanted();
  }

  /** @type {Promise<void>} */
  let ready;
  if (opts.manifest) {
    manifestBase = opts.manifestUrl ? opts.manifestUrl.replace(/[^/]*$/, '') : '';
    ready = Promise.resolve();
  } else if (!enabled || typeof fetch !== 'function' || !opts.manifestUrl) {
    // no manifest given: synth only, NOTHING is fetched (works under file:// and in projects without audio files)
    manifestLoaded = true;
    ready = Promise.resolve();
  } else {
    const url = opts.manifestUrl;
    manifestBase = url.replace(/[^/]*$/, '');
    ready = fetch(url).then((r) => (r.ok ? r.json() : null)).then((m) => {
      if (m && typeof m === 'object') {
        manifest = parseManifest(m).manifest;
        audio.manifest = manifest;
      }
    }, () => { /* no manifest: synth fallbacks only */ }).then(onManifest);
  }

  // ------------------------------------------------------------------------------------------
  // public API
  // ------------------------------------------------------------------------------------------

  const audio = {
    /** false in no-op mode (no Web Audio, or ?mute=1) */
    enabled,
    /** true once the context is running */
    unlocked: false,
    /** resolves when the manifest has loaded (or failed to) */
    ready,
    manifest,
    /** where the manifest came from (its files are relative to it); '' for an inline manifest */
    manifestUrl: opts.manifestUrl ?? '',
    /** the variation seed (an offline render of a trace uses the same one) */
    seed: opts.seed === undefined ? 0xA0D10 : opts.seed,
    /** @type {BaseAudioContext|null} */
    get context() { return ctx; },

    unlock,

    /**
     * Start (true) or stop (false) recording every API call with a clock time; starting clears the log.
     * `?audiotrace=1` (record.mjs --audio adds it) starts it at creation, before the first scene enters.
     * @param {boolean} [on]
     */
    trace(on = true) { tracing = !!on; if (on) traceLog = []; },
    get tracing() { return tracing; },
    /** The recorded calls (the live array: copy it if you keep it). @returns {AudioEvent[]} */
    traceEvents() { return traceLog; },
    /** The clock trace times come from (createApp sets app.tick / 60). @param {() => number} fn */
    setClock(fn) { clock = fn; },
    /**
     * Decode sounds now and resolve when they are ready (ids, `prefix*`, `category:<name>`, `set:<name>`; no
     * argument = every sfx in the manifest). The offline render waits on it so nothing falls back to the synth.
     * @param {string[]} [ids] @returns {Promise<void>}
     */
    async preloadAsync(ids) {
      if (!enabled) return;
      await ready;
      const list = ids ? expand(ids) : Object.keys(manifest.sfx);
      /** @type {Promise<any>[]} */
      const jobs = [];
      for (const id of list) { const urls = sfxUrls(id); if (urls) for (const u of urls) jobs.push(decode(entryFor(u, 'sfx'))); }
      await Promise.all(jobs);
    },
    /** Call from the game loop (optional: a timer also drives scheduling). */
    update: tick,

    /** @param {string} name one of BUSES @param {number} v 0..1 */
    setVolume(name, v) {
      if (tracing && !quiet) log('volume', name, null, undefined, v);
      if (!(name in volumes)) return;
      volumes[name] = Math.min(1, Math.max(0, v));
      applyVolumes(0.02);
      persist();
    },
    /** @param {string} name */
    getVolume(name) { return volumes[name] === undefined ? 0 : volumes[name]; },
    /** @param {boolean} m */
    setMuted(m) { if (tracing && !quiet) log('muted', null, null, undefined, !!m); muted = !!m; applyVolumes(0.02); persist(); },
    get muted() { return muted || !enabled; },

    /** Listener position in world px (usually the camera centre). @param {number} x @param {number} y */
    setListener(x, y) {
      if (x === lx && y === ly) return;
      if (tracing && !quiet) log('listener', null, null, undefined, x, y);
      lx = x; ly = y;
      for (let i = 0; i < loops.length; i++) if (loops[i]._pos && loops[i].playing) placeLoop(loops[i], 0.04);
    },

    play,
    stop,
    loop,
    /**
     * Keyed loop, driven by the `sfxLoop` event `{ id, key, on, x?, y?, gain?, pitch? }`: `on !== false` starts the
     * loop under `key` (default: the id) or moves / re-levels the running one; `on: false` stops it.
     * @param {{ id: string, key?: string|number, on?: boolean, x?: number, y?: number, gain?: number, pitch?: number, fade?: number }} e
     * @returns {LoopHandle|null}
     */
    sfxLoop(e) {
      if (!e || typeof e.id !== 'string') return null;
      const key = e.key === undefined ? e.id : String(e.key);
      const h = keyed.get(key);
      if (e.on === false) {
        if (h) { h.stop(e.fade === undefined ? 0.15 : e.fade); keyed.delete(key); }
        return null;
      }
      if (h && h.playing && (h.id === e.id || h.id === resolveId(e.id))) {
        if (e.x !== undefined && e.y !== undefined) h.setPosition(e.x, e.y);
        if (e.gain !== undefined) h.setGain(e.gain);
        return h;
      }
      if (h) { h.stop(0.1); keyed.delete(key); }
      const n = loop(e.id, e);
      if (n.playing) keyed.set(key, n);
      return n;
    },
    /** Is a keyed loop running? @param {string|number} key */
    sfxLoopOn(key) { const h = keyed.get(String(key)); return !!h && h.playing; },
    /** Stop every keyed loop (room change, pause, death). @param {number} [fade] */
    stopLoops(fade = 0.1) { for (const h of keyed.values()) h.stop(fade); keyed.clear(); },
    /** One-shot on the UI bus (no position). @param {string} id @param {number} [gain] */
    ui(id, gain = 1) { _uiOpts.gain = gain; return play(id, _uiOpts); },

    /** Cross-fade the music to `id` (null = silence). @param {string|null} id @param {{ fade?: number }} [o] */
    playMusic(id, o) { const f = o && o.fade !== undefined ? o.fade : 1.5; if (tracing && !quiet) log('music', id, null, undefined, f); music.set(id, f); },
    /** @param {number} [fade] */
    stopMusic(fade = 1.5) { if (tracing && !quiet) log('music', null, null, undefined, fade); music.set(null, fade); },
    /** @param {string|null} id @param {{ fade?: number }} [o] */
    playAmbience(id, o) { const f = o && o.fade !== undefined ? o.fade : 2; if (tracing && !quiet) log('amb', id, null, undefined, f); ambience.set(id, f); },
    /**
     * Switch to a scene of the manifest: cross-fade its music + ambience and make its sounds the decoded set
     * (`sets.common` + `scenes[id].sfx`; what the previous scene alone used is evicted as the cap requires).
     * @param {string} id @param {{ fade?: number }} [o]
     */
    setScene(id, o) {
      sceneFade = o && o.fade !== undefined ? o.fade : 2;
      if (tracing && !quiet) log('scene', id, null, undefined, sceneFade);
      wantScene = id;
      if (sceneId !== id) { sceneId = id; useSceneSet(id); }
      audio.preloadScene(id);
      if (running()) applyWanted();
    },
    /**
     * Get a scene ready ahead of a transition: open its music + ambience streams and fetch (not decode) its
     * sounds, so the switch itself has nothing left to wait for.
     * @param {string} id
     */
    preloadScene(id) {
      if (!enabled || !manifestLoaded) return;
      const r = manifest.scenes[id];
      if (!r) return;
      if (streamCapable) { music.warm(r.music); ambience.warm(r.ambience); } else {
        if (r.music && manifest.music[r.music]) enqueue(resolveFile(manifest.music[r.music].file), 'music');
        if (r.ambience && manifest.ambience[r.ambience]) enqueue(resolveFile(manifest.ambience[r.ambience].file), 'ambience');
      }
      if (id !== sceneId && opts.preloadSfx !== false) loadSet(sceneIds(id), false);
    },
    /**
     * Decode specific sounds ahead of use (an encounter's sounds); they join the current set. Entries are
     * ids, `prefix*` or `category:<name>`, as in the manifest sets: `audio.preload(['door_*', 'category:machine'])`.
     * @param {string[]} ids
     */
    preload(ids) {
      if (!enabled || !manifestLoaded) return;
      for (const id of expand(ids)) wantSfx(id, true, true);
    },

    /**
     * Play a one-shot music cue (from `music` or `sfx`) and duck the music under it.
     * @param {string} id @param {{ duck?: number, gain?: number }} [o]
     */
    stinger(id, o) {
      if (tracing && !quiet) log('stinger', id, o);
      if (!running()) return;
      quiet++;
      try { audio._stinger(id, o); } finally { quiet--; }
    },
    /** @internal the stinger itself (stinger() logs once, then calls this quietly) @param {string} id @param {{ duck?: number, gain?: number }} [o] */
    _stinger(id, o) {
      const c = /** @type {BaseAudioContext} */ (ctx);
      if (!manifest.music[id] && manifest.aliases && manifest.aliases[id]) id = manifest.aliases[id];
      const d = manifest.music[id];
      const amount = o && o.duck !== undefined ? o.duck : 0.3;
      const g = (o && o.gain !== undefined ? o.gain : 1) * (d && d.gain !== undefined ? d.gain : 1);
      if (!d) {
        // no dedicated cue: use the sfx (or its synth fallback) and a short duck
        audio.duck(amount, 0.8);
        play(id, _stingOpts);
        return;
      }
      const decoded = () => {
        const e = entryFor(resolveFile(d.file), 'sfx');
        decode(e).then((buf) => {
          if (!ctx) return;
          if (!buf) { audio.duck(amount, 0.8); playSynth(c, bus.music, 'pickup', { gain: g }); return; }
          const looper = createLooper(ctx, buf, bus.music, { loop: false });
          looper.start(ctx.currentTime + 0.01, g, 0);
          oneShots.push(looper);
          audio.duck(amount, Math.max(0.3, buf.duration - 0.6));
        });
      };
      const known = cache.get(resolveFile(d.file));
      if (streamCapable && !(known && known.buffer)) {
        const s = stingerStream(id, d);
        s.g.gain.cancelScheduledValues(c.currentTime);
        s.g.gain.setValueAtTime(g, c.currentTime);
        try { s.el.currentTime = 0; } catch { /* not seekable yet: it is at 0 anyway */ }
        const pr = s.el.play();
        // refused by policy: decode it instead (a missing file ends in the synth cue there)
        if (pr && typeof pr.catch === 'function') pr.catch((/** @type {any} */ err) => { if (!err || err.name === 'AbortError') return; if (err.name === 'NotAllowedError') streamCapable = false; decoded(); });
        audio.duck(amount, Math.max(0.3, (d.duration || 3) - 0.6));
        return;
      }
      decoded();
    },
    /**
     * Dip the music to `amount` (0..1) for `hold` seconds, then recover.
     * @param {number} [amount] @param {number} [hold] @param {number} [attack] @param {number} [release]
     */
    duck(amount = 0.35, hold = 1, attack = 0.08, release = 0.9) {
      if (tracing && !quiet) log('duck', null, null, undefined, amount, hold, attack, release);
      if (!ctx || !duckNode) return;
      const now = ctx.currentTime, p = duckNode.gain;
      p.cancelScheduledValues(now);
      p.setTargetAtTime(amount, now, attack / 3);
      p.setTargetAtTime(1, now + attack + hold, release / 3);
    },
    /**
     * Low-pass on music + ambience: 'off', 'pause', 'underwater' or a cutoff in Hz.
     * @param {'off'|'pause'|'underwater'|number|boolean} mode @param {number} [time]
     */
    setLowpass(mode, time = 0.25) {
      if (tracing && !quiet) log('lowpass', null, null, undefined, mode, time);
      if (!ctx || !filter) return;
      const hz = typeof mode === 'number' ? mode : mode === true ? LOWPASS.pause : mode === false ? LOWPASS.off
        : /** @type {Record<string, number>} */ (LOWPASS)[mode] || LOWPASS.off;
      const now = ctx.currentTime;
      filter.frequency.cancelScheduledValues(now);
      filter.frequency.setTargetAtTime(hz, now, Math.max(0.005, time / 3));
      filter.Q.setTargetAtTime(mode === 'underwater' ? 1.6 : 0.7, now, 0.05);
    },

    /** Register an already decoded buffer under a file path (tests, generated sounds). @param {string} file @param {AudioBuffer} buffer @param {'music'|'ambience'|'sfx'} [kind] */
    registerBuffer(file, buffer, kind = 'sfx') {
      const e = entryFor(resolveFile(file), kind);
      e.buffer = buffer; e.failed = false; e.pins++; // pinned: never evicted, not counted against the cap
    },

    stats() {
      let decoded = 0, failed = 0, bytes = 0, core = 0, compressed = 0;
      for (const e of cache.values()) {
        if (e.buffer) { decoded++; bytes += e.buffer.length * e.buffer.numberOfChannels * 4; if (e.core) core += e.bytes; }
        if (e.data) compressed += e.data.byteLength;
        if (e.failed) failed++;
      }
      const now = ctx ? ctx.currentTime : 0;
      let voices = 0;
      for (const v of sfxVoices) if (v.end > now) voices++;
      for (const v of uiVoices) if (v.end > now) voices++;
      const mb = (/** @type {number} */ b) => Math.round(b / 1048576 * 10) / 10;
      return {
        enabled, unlocked, state: ctx ? ctx.state : 'none', time: now,
        music: music.id, musicWanted: music.want, ambience: ambience.id, ambienceWanted: ambience.want,
        musicPos: music.position(now), voices, loops: loops.length, files: cache.size, decoded, failed,
        queued: queue.length + active, decodedMB: mb(bytes),
        sfxIds: Object.keys(manifest.sfx).length, musicIds: Object.keys(manifest.music).length,
        // memory: decoded sound effects against the cap, compressed bytes kept, live media elements
        sfxMB: mb(sfxBytes), capMB: mb(capBytes), coreMB: mb(core), compressedMB: mb(compressed), evictions,
        streaming: streamCapable, musicStreamed: music.streamed, ambienceStreamed: ambience.streamed,
        streams: music.elements + ambience.elements + stingers.size + sfxStreams.size, musicLoops: music.loops,
        sfxStreams: sfxStreams.size, streamFallbacks,
        // media elements ever made for tracks (they are pooled and reused: this must stay flat over scene changes)
        decks: ctx ? deckStats(ctx).made : 0,
        scene: sceneId, ambienceDuck: ambDuck,
        // lateness: one-shots that had to wait for their file, the longest wait, and synth stand-ins
        deferred, lateMaxMs: Math.round(lateMaxMs * 10) / 10, lateIds: lateIds.slice(), dropped,
        fallbacks, fallbackIds: fallbackIds.slice(), missing: missingIds.slice(),
        // one-shots refused by the per-id cooldown or rate limit (idStats(id) has them per id)
        limited: limitedTotal,
        // synth notes (audio.note): started, and dropped over the NOTE_VOICES cap
        notesPlayed, notesDropped,
      };
    },
    /**
     * One pitched synth note on the MUSIC bus (ducked like music; music volume applies): `voice` is one of
     * SYNTH_VOICES (pluck bass lead pad bell organ bowed kick snare clap hat), `n` a note name ('C#4') or MIDI number (69 = A4;
     * drums: 0 = their own tuning). o.len = seconds held (default per voice), o.gain, o.delay = seconds from now (a sequencer
     * schedules one tick ahead with it). At most NOTE_VOICES notes sound at once (more are dropped and counted in
     * stats().notesDropped). Traced like play(), so record.mjs --audio renders it. Returns the seconds it lasts (0 = not
     * played: before the first gesture, muted, or over the cap).
     * @param {string} voice @param {string | number} n @param {{ len?: number, gain?: number, delay?: number }} [o]
     */
    note(voice, n, o) {
      if (tracing && !quiet) log('note', voice, o, undefined, n);
      if (!running()) return 0;
      const c = /** @type {BaseAudioContext} */ (ctx);
      const when = c.currentTime + (o && o.delay ? Math.max(0, o.delay) : 0);
      let slot = -1;
      for (let i = 0; i < NOTE_VOICES; i++) if (noteEnds[i] <= when) { slot = i; break; }
      if (slot < 0) { notesDropped++; return 0; }
      const dur = playVoice(c, duckNode ?? bus.music, voice, n === 0 ? 0 : noteFreq(n), { len: o && o.len, gain: o && o.gain !== undefined ? o.gain : 1, when });
      noteEnds[slot] = when + dur;
      notesPlayed++;
      return dur;
    },
    /**
     * What was asked of one sound id and what it got: `calls` to play(), `starts` that began, `limited` refused by
     * the cooldown or the rate limit (the rest were out of earshot). For tools: count starts, not calls.
     * @param {string} id
     */
    idStats(id) { const s = sfxState.get(id); return s ? { calls: s.calls, starts: s.starts, limited: s.limited } : { calls: 0, starts: 0, limited: 0 }; },

    /** Stop timers, release the streams and close the context (page teardown / tests). */
    dispose() {
      if (timer) { clearInterval(timer); timer = null; }
      removeGestureListeners();
      music.dispose(); ambience.dispose();
      for (const s of stingers.values()) { s.el.pause(); s.el.removeAttribute('src'); try { s.el.load(); } catch { /* released */ } s.src.disconnect(); s.g.disconnect(); }
      for (const s of sfxStreams.values()) { s.el.pause(); s.el.removeAttribute('src'); try { s.el.load(); } catch { /* released */ } s.src.disconnect(); s.g.disconnect(); if (s.pan) s.pan.disconnect(); }
      stingers.clear(); sfxStreams.clear(); keyed.clear();
      if (ctx && !external) { const ac = /** @type {AudioContext} */ (ctx); if (ac.state !== 'closed') ac.close(); }
      ctx = null;
    },
  };

  if (opts.manifest) preloadCore();
  return audio;
}

/** @type {PlayOpts} */
const _uiOpts = { bus: 'ui', gain: 1 };
/** @type {PlayOpts} */
const _stingOpts = { gain: 1 };
/** @type {PlayOpts} */
const _streamOpts = { gain: 1, pan: 0, pitch: 1 };

/** @typedef {ReturnType<typeof createAudio>} Audio */

/**
 * Validate + normalise a manifest object (from JSON). Never throws: unknown / malformed entries are dropped and
 * reported in `errors`; missing sections become empty. Set patterns and scene sfx lists that name nothing are
 * reported as warnings (an id with no caller or a caller with no id are the two common mistakes).
 * @param {any} m
 * @returns {{ manifest: Manifest, errors: string[], warnings: string[] }}
 */
export function parseManifest(m) {
  /** @type {string[]} */ const errors = [];
  /** @type {string[]} */ const warnings = [];
  /** @type {Manifest} */
  const out = { music: {}, ambience: {}, sfx: {}, scenes: {} };
  if (!m || typeof m !== 'object') { errors.push('manifest is not an object'); return { manifest: out, errors, warnings }; }
  const isNum = (/** @type {any} */ v) => typeof v === 'number' && Number.isFinite(v);
  for (const sec of /** @type {const} */ (['music', 'ambience'])) {
    const src = m[sec] || {};
    for (const id of Object.keys(src)) {
      const t = src[id];
      if (!t || typeof t.file !== 'string' || !t.file) { errors.push(`${sec}.${id}: needs a "file"`); continue; }
      for (const k of ['duration', 'loopXfade', 'loopStart', 'loopEnd', 'gain', 'duckAmbience']) {
        if (t[k] !== undefined && !isNum(t[k])) { errors.push(`${sec}.${id}.${k}: not a number`); }
      }
      if (isNum(t.loopStart) && isNum(t.loopEnd) && t.loopEnd <= t.loopStart) errors.push(`${sec}.${id}: loopEnd <= loopStart`);
      out[sec][id] = { ...t };
    }
  }
  const sfx = m.sfx || {};
  for (const id of Object.keys(sfx)) {
    const d = sfx[id];
    if (!d || !Array.isArray(d.files) || !d.files.length || !d.files.every((/** @type {any} */ f) => typeof f === 'string' && f)) {
      errors.push(`sfx.${id}: needs "files": [non-empty strings]`); continue;
    }
    for (const k of ['gain', 'pitchVar', 'gainVar', 'max', 'cooldown', 'rate', 'burst', 'maxLoops', 'loopXfade', 'hz']) {
      if (d[k] !== undefined && !isNum(d[k])) errors.push(`sfx.${id}.${k}: not a number`);
    }
    if (d.gains !== undefined && (!Array.isArray(d.gains) || d.gains.length !== d.files.length)) warnings.push(`sfx.${id}.gains: length differs from files`);
    out.sfx[id] = { ...d };
  }
  if (m.sets && typeof m.sets === 'object') {
    /** @type {Record<string, string[]>} */ const sets = {};
    for (const name of Object.keys(m.sets)) {
      const list = m.sets[name];
      if (!Array.isArray(list)) { errors.push(`sets.${name}: not a list`); continue; }
      sets[name] = list.filter((/** @type {any} */ p) => typeof p === 'string');
      for (const p of sets[name]) if (!patternMatches(out, p, m.sets)) warnings.push(`sets.${name}: "${p}" matches no sfx`);
    }
    out.sets = sets;
  }
  const scenes = m.scenes || {};
  for (const id of Object.keys(scenes)) {
    const r = scenes[id] || {};
    if (r.music && !out.music[r.music]) warnings.push(`scenes.${id}.music: no music "${r.music}"`);
    if (r.ambience && !out.ambience[r.ambience]) warnings.push(`scenes.${id}.ambience: no ambience "${r.ambience}"`);
    const list = Array.isArray(r.sfx) ? r.sfx.filter((/** @type {any} */ p) => typeof p === 'string') : [];
    for (const p of list) if (!patternMatches(out, p, m.sets)) warnings.push(`scenes.${id}.sfx: "${p}" matches no sfx`);
    out.scenes[id] = { music: r.music, ambience: r.ambience, sfx: list };
  }
  if (m.aliases && typeof m.aliases === 'object') {
    /** @type {Record<string, string>} */ const al = {};
    for (const k of Object.keys(m.aliases)) {
      const v = m.aliases[k];
      if (typeof v !== 'string' || !out.sfx[v]) { warnings.push(`aliases.${k}: no sfx "${v}"`); continue; }
      al[k] = v;
    }
    out.aliases = al;
  }
  if (m.meta && typeof m.meta === 'object') /** @type {any} */ (out).meta = { ...m.meta };
  return { manifest: out, errors, warnings };
}

/** @param {Manifest} man @param {string} p @param {any} sets */
function patternMatches(man, p, sets) {
  const ids = Object.keys(man.sfx);
  if (p.startsWith('set:')) return !!(sets && sets[p.slice(4)]);
  if (p.startsWith('category:')) { const c = p.slice(9); return ids.some((id) => man.sfx[id].category === c); }
  if (p.endsWith('*')) { const pre = p.slice(0, -1); return ids.some((id) => id.startsWith(pre)); }
  return !!man.sfx[p];
}
