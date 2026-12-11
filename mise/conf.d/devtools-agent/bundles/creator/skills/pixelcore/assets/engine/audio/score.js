// @ts-check
// A score: sound for a film or loop that is driven by its clock (r.time), not by ticks. Cues are times on the loop;
// beds are steady synth loops; parts are sequencers. The same score plays live in the page and renders offline:
// record.mjs --audio (time mode) asks the page for score.events() and renders a WAV that loops seamlessly.
//
//   const score = createScore({
//     loop: 8,                                              // seconds; whole repeats of every cue (0 = a film, no wrap)
//     beds: [{ id: 'fire', gain: 0.5 }, { id: 'hum', gain: 0.2 }],          // synth loop beds (or manifest loop ids)
//     cues: [
//       { at: 0.25, play: 'whoosh', gain: 0.7 },                           // once per loop
//       { at: [1.0, 1.4, 5.2], play: 'hit', gain: 0.4, vary: 0.08 },       // a list of times; vary = ±8 % pitch/gain
//       { every: 2, at: 0.5, play: 'step', gain: 0.3, pan: -0.4 },         // 0.5, 2.5, 4.5, 6.5 (every snaps to T / n)
//       { at: 3, note: 'bell', n: 'E5', len: 0.4, gain: 0.5 },             // a synth voice note (music bus)
//     ],
//     parts: [createSequencer({ bpm: 120, tracks: [...] })],              // anything with update(t, audio) + seek(t)
//   });
//   const scene = { score, time() {}, render(r) { … } };                  // createApp plays it live from the clock
//
// Times are seconds on the scene clock (r.time); a cue at `at` sounds at at, at + loop, at + 2·loop, … Everything is
// a pure function of time: vary picks come from a hash of (cue, occurrence within the loop), so loop n sounds exactly
// like loop 0. Nothing is allocated per update.

/** @typedef {import('./audio.js').AudioEvent} AudioEvent */

/**
 * @typedef {Object} ScoreCue
 * @property {number | number[]} [at]   time(s) in the loop (s; default 0). With `every`: the first hit
 * @property {number} [every]           repeat interval (s); with a loop it snaps to loop / round(loop / every)
 * @property {string} [play]            a sound id: a manifest sfx or a synth recipe name (synth.js)
 * @property {string} [note]            a synth voice (pluck bass lead pad bell organ bowed kick snare clap hat) instead of play
 * @property {string | number} [n]      the note's pitch ('E5' or MIDI; drums 0 = their own tuning); default 'C4'
 * @property {number} [len]             note length (s)
 * @property {number} [gain]            default 1
 * @property {number} [pitch]           playback rate of `play` (default 1)
 * @property {number} [pan]             -1..1 (play only)
 * @property {number} [vary]            0..0.5: per-hit pitch and gain spread, deterministic (default 0)
 *
 * @typedef {Object} ScoreBed
 * @property {string} id                a synth loop bed (hum rain wind water machine fire, anything else = soft noise) or
 *                                      a manifest sfx with `loop: true`
 * @property {number} [gain]            default 1
 *
 * @typedef {{ update: (t: number, audio: any) => void, seek: (t: number) => void, stepDur?: number, tracks?: Array<{ n: number }> }} ScorePart
 *
 * @typedef {Object} ScoreOptions
 * @property {number} [loop]            loop length (s); 0 = no wrap (a film). Default 0
 * @property {ScoreBed[]} [beds]
 * @property {ScoreCue[]} [cues]
 * @property {ScorePart[]} [parts]
 */

const TICK = 1 / 60;

/** Deterministic 0..1 from two ints. @param {number} a @param {number} b */
function hash01(a, b) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * @param {ScoreOptions} o
 */
export function createScore(o = {}) {
  const loop = o.loop && o.loop > 0 ? o.loop : 0;
  const beds = (o.beds ?? []).map((b, i) => {
    if (!b || typeof b.id !== 'string') throw new Error(`score bed ${i}: needs an id (a synth loop bed such as 'hum', 'wind', 'fire')`);
    return { id: b.id, gain: b.gain ?? 1 };
  });
  // flatten cues into hits: one entry per (cue, time in the first period)
  /** @type {Array<{ t: number, period: number, cue: number, k: number, play: string | null, note: string | null, n: string | number, len: number | undefined, gain: number, pitch: number, pan: number | undefined, vary: number }>} */
  const hits = [];
  (o.cues ?? []).forEach((c, ci) => {
    if (!c || (!c.play && !c.note)) throw new Error(`score cue ${ci}: needs play (a sound id) or note (a synth voice)`);
    let period = loop;
    if (c.every !== undefined) {
      if (!(c.every > 0)) throw new Error(`score cue ${ci}: every must be > 0`);
      period = loop ? loop / Math.max(1, Math.round(loop / c.every)) : c.every;
    }
    const ats = Array.isArray(c.at) ? c.at : [c.at ?? 0];
    ats.forEach((a, k) => {
      if (!Number.isFinite(a)) throw new Error(`score cue ${ci}: at must be a number or a list of numbers`);
      const t = period > 0 ? ((a % period) + period) % period : a;
      hits.push({ t, period, cue: ci, k, play: c.play ?? null, note: c.note ?? null, n: c.n ?? 'C4', len: c.len,
        gain: c.gain ?? 1, pitch: c.pitch ?? 1, pan: c.pan, vary: Math.max(0, Math.min(0.5, c.vary ?? 0)) });
    });
  });
  const parts = o.parts ?? [];
  // a part that does not repeat a whole number of times per loop would jump at the seam
  if (loop) parts.forEach((p, pi) => {
    if (!p.stepDur || !p.tracks) return;
    for (const tr of p.tracks) {
      const per = tr.n * p.stepDur, reps = loop / per;
      if (Math.abs(reps - Math.round(reps)) > 1e-6) throw new Error(`score part ${pi}: a track repeats every ${per.toFixed(3)} s; the loop is ${loop} s, not a whole number of repeats (change bpm, steps or loop)`);
    }
  });

  const playOpts = { gain: 1, pitch: 1, pan: /** @type {number | undefined} */ (undefined), delay: 0 };
  const noteOpts = { gain: 1, len: /** @type {number | undefined} */ (undefined), delay: 0 };
  /** @type {any[]} live bed handles */
  let bedHandles = [];
  let cursor = -Infinity;
  /** the hoisted live callback (no closure per tick) reads these */
  let liveT = 0;
  /** @type {any} */ let liveAudio = null;
  /** @param {number} time @param {typeof hits[number]} h @param {number} gain @param {number} pitch */
  const livePlay = (time, h, gain, pitch) => {
    const delay = time > liveT ? time - liveT : 0;
    if (h.play) { playOpts.gain = gain; playOpts.pitch = pitch; playOpts.pan = h.pan; playOpts.delay = delay; liveAudio.play(h.play, playOpts); }
    else { noteOpts.gain = gain; noteOpts.len = h.len; noteOpts.delay = delay; liveAudio.note(/** @type {string} */ (h.note), h.n, noteOpts); }
  };

  /**
   * Call fn for every hit with a time in [t0, t1), in time order per cue.
   * @param {number} t0 @param {number} t1
   * @param {(time: number, h: typeof hits[number], gain: number, pitch: number) => void} fn
   */
  function each(t0, t1, fn) {
    for (const h of hits) {
      if (h.period > 0) {
        // the first occurrence at or after t0, with the same float tests on both sides of a window edge (a hit on the
        // edge of [a, b) and [b, c) belongs to exactly one of them)
        let r = Math.ceil((t0 - h.t) / h.period);
        if (h.t + (r - 1) * h.period >= t0) r--;
        if (h.t + r * h.period < t0) r++;
        for (let time = h.t + r * h.period; time < t1; r++, time = h.t + r * h.period) {
          // occurrence index within the loop: loop n repeats loop 0 exactly
          const occ = loop ? ((r % Math.round(loop / h.period)) + Math.round(loop / h.period)) % Math.round(loop / h.period) : r;
          const v1 = h.vary ? (hash01(h.cue * 131 + h.k, occ) * 2 - 1) * h.vary : 0;
          const v2 = h.vary ? (hash01(h.cue * 131 + h.k + 77, occ) * 2 - 1) * h.vary : 0;
          fn(time, h, h.gain * (1 + v2), h.pitch * (1 + v1));
        }
      } else if (h.t >= t0 && h.t < t1) fn(h.t, h, h.gain, h.pitch);
    }
  }

  const score = {
    loop,
    beds,
    /** number of cue hits per period (for tests and stats) */
    hits: hits.length,
    /**
     * Live: play every hit in [last t, t + one tick) with a delay that lands it on its exact time, and start the beds
     * on the first call. createApp calls this every tick for the top scene's `score` (not during a seek hold).
     * @param {number} t scene seconds @param {any} audio an audio instance (createAudio)
     */
    update(t, audio) {
      if (!audio) return;
      if (!bedHandles.length && beds.length) {
        bedHandles = beds.map((b) => audio.loop(b.id, { gain: b.gain, fadeIn: 0.3 }));
      }
      const until = t + TICK;
      if (cursor === -Infinity || t < cursor - 0.5) cursor = t;     // first call, or the clock jumped back: no burst
      if (until > cursor) {
        liveT = t; liveAudio = audio;
        each(cursor, until, livePlay);
        liveAudio = null;
        cursor = until;
      }
      for (const p of parts) p.update(t, audio);
    },
    /** A seek: play nothing between the old time and t. @param {number} t */
    seek(t) { cursor = t; for (const p of parts) p.seek(t); },
    /** Stop the live beds (createApp calls it when the scene exits). @param {number} [fade] */
    stop(fade = 0.3) { for (const h of bedHandles) if (h && h.stop) h.stop(fade); bedHandles = []; cursor = -Infinity; },
    /**
     * The audio trace of [t0, t1) in the format audio.traceEvents() gives (renderAudioTrace input), times relative to
     * `origin` (default t0). Beds start at t0. Parts are sampled tick by tick.
     * @param {number} t0 @param {number} t1 @param {number} [origin]
     * @returns {AudioEvent[]}
     */
    events(t0, t1, origin = t0) {
      /** @type {AudioEvent[]} */
      const out = [];
      beds.forEach((b, i) => {
        out.push({ t: t0 - origin, op: 'loop', id: b.id, o: { gain: b.gain, fadeIn: 0.3 }, h: 1000 + i });
      });
      each(t0, t1, (time, h, gain, pitch) => {
        if (h.play) {
          /** @type {Record<string, number>} */ const po = { gain, pitch };
          if (h.pan !== undefined) po.pan = h.pan;
          out.push({ t: time - origin, op: 'play', id: h.play, o: po });
        } else {
          /** @type {Record<string, number>} */ const no = { gain };
          if (h.len !== undefined) no.len = h.len;
          out.push({ t: time - origin, op: 'note', id: h.note, o: no, a: h.n });
        }
      });
      if (parts.length) {
        let tick = t0;
        const rec = {
          note(/** @type {string} */ voice, /** @type {string | number} */ n, /** @type {any} */ op) {
            const tt = tick + (op && op.delay ? op.delay : 0);
            if (tt < t0 || tt >= t1) return 0;
            /** @type {Record<string, number>} */ const no = { gain: op && op.gain !== undefined ? op.gain : 1 };
            if (op && op.len !== undefined) no.len = op.len;
            out.push({ t: tt - origin, op: 'note', id: voice, o: no, a: n });
            return 0;
          },
          play(/** @type {string} */ id, /** @type {any} */ op) {
            const tt = tick + (op && op.delay ? op.delay : 0);
            if (tt < t0 || tt >= t1) return 0;
            /** @type {Record<string, number>} */ const po = {};
            for (const k of ['gain', 'pitch', 'pan']) if (op && op[k] !== undefined) po[k] = op[k];
            out.push({ t: tt - origin, op: 'play', id, o: po });
            return 0;
          },
        };
        for (const p of parts) p.seek(t0);
        for (let k = 0; (tick = t0 + k * TICK) < t1; k++) for (const p of parts) p.update(tick, rec);
        for (const p of parts) p.seek(cursor === -Infinity ? 0 : cursor);
      }
      out.sort((a, b) => a.t - b.t);
      return out;
    },
  };
  return score;
}
