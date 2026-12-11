// @ts-check
// A tiny step sequencer for music loops without files. It is driven by the SIMULATION clock, so it is deterministic,
// seeks with the scene, and everything it plays goes through audio.note() — which the audio trace records, so
// record.mjs --audio puts the music in the video.
//
//   const seq = createSequencer({ bpm: 112, stepsPerBeat: 4, tracks: [
//     { voice: 'kick',  steps: 'x...x...x...x...' },
//     { voice: 'hat',   steps: '..x...x...x...x.', gain: 0.6 },
//     { voice: 'bass',  steps: ['C2', null, null, 'C2', null, null, 'G1', null], len: 1.5 },   // len in STEPS
//     { voice: 'pluck', steps: 'x.x.x.x.', notes: ['E4', 'G4', 'B4', 'G4'] },                  // x takes the next note
//   ] });
//   // scene.update (fixed tick):   seq.update(app.sceneTick / 60, app.audio);
//   // scene.time(t) (a seek):       seq.seek(t);
//   // visuals on the beat:          seq.beat(t) -> 0..1 within the beat, seq.stepAt(t) -> step index
//
// Steps: a string ('x' hit, 'X' accent ×1.4 gain, '.' or '-' rest; spaces and '|' are ignored, so 'x... x...|' works)
// or an array (a note name / MIDI number plays it, null / '.' rests). A string hit plays the track's `note`, or
// walks `notes` in order (one per hit, wrapping). Each track loops over its own length (polymeter is fine).
// Timing: update(t) plays every step that starts before t + one tick, with `delay` = how far ahead it is, so notes land
// on the exact step time (not on the tick). Nothing is allocated per update.

import { noteMidi, SYNTH_VOICES } from './synth.js';

const TICK = 1 / 60;

/**
 * @typedef {Object} SeqTrack
 * @property {string} voice                      one of SYNTH_VOICES
 * @property {string | Array<string | number | null>} steps
 * @property {string | number} [note]            what a string hit plays: name or MIDI (default 'C4'; drums: 0 = own tuning)
 * @property {Array<string | number>} [notes]    string hits walk this list instead
 * @property {number} [gain]                     default 1
 * @property {number} [len]                      note length in STEPS (default: the voice's own length)
 * @property {boolean} [mute]
 *
 * @typedef {Object} SeqOptions
 * @property {number} [bpm]            beats per minute (default 120)
 * @property {number} [stepsPerBeat]   default 4 (16th notes)
 * @property {number} [swing]          0..0.5: odd steps are pushed late by this fraction of a step (default 0)
 * @property {number} [start]          sim time (s) of step 0 (default 0)
 * @property {SeqTrack[]} tracks
 */

/**
 * @param {SeqOptions} o
 */
export function createSequencer(o) {
  const bpm = o.bpm ?? 120, spb = o.stepsPerBeat ?? 4, swing = Math.min(0.5, Math.max(0, o.swing ?? 0));
  const stepDur = 60 / bpm / spb, start = o.start ?? 0;
  const drums = new Set(['kick', 'snare', 'clap', 'hat']);
  const tracks = o.tracks.map((tr, ti) => {
    if (!SYNTH_VOICES.includes(tr.voice)) throw new Error(`sequencer track ${ti}: unknown voice "${tr.voice}" (${SYNTH_VOICES.join(' ')})`);
    /** per step: MIDI note (0 = a drum's own tuning), -1 = rest; and a gain multiplier */
    const raw = typeof tr.steps === 'string' ? [...tr.steps.replace(/[\s|]/g, '')] : tr.steps;
    if (!raw.length) throw new Error(`sequencer track ${ti}: no steps`);
    /** per step: MIDI (array tracks) or -2 = "the next note of the list" (string hits); -1 = rest */
    const midi = new Float64Array(raw.length), amp = new Float64Array(raw.length), hitIdx = new Int32Array(raw.length);
    const list = Float64Array.from(tr.notes && tr.notes.length ? tr.notes : [tr.note ?? (drums.has(tr.voice) ? 0 : 'C4')], noteMidi);
    let hits = 0;
    raw.forEach((st, i) => {
      if (st === null || st === '.' || st === '-' || st === undefined) { midi[i] = -1; return; }
      if (typeof tr.steps === 'string') {
        if (st !== 'x' && st !== 'X') throw new Error(`sequencer track ${ti}: step "${st}" (use x X . -)`);
        midi[i] = -2; hitIdx[i] = hits++;
        amp[i] = st === 'X' ? 1.4 : 1;
      } else { midi[i] = noteMidi(st); amp[i] = 1; }
    });
    return { voice: tr.voice, midi, amp, hitIdx, hits, list, n: raw.length, gain: tr.gain ?? 1, len: tr.len, mute: !!tr.mute };
  });
  /** sim time up to which steps have been played */
  let cursor = start;
  const opts = { len: 0, gain: 1, delay: 0 };

  /** Start time (s) of global step i. @param {number} i */
  const stepTime = (i) => start + i * stepDur + (i % 2 === 1 ? swing * stepDur : 0);

  const seq = {
    bpm, stepsPerBeat: spb, stepDur,
    tracks,
    /** notes handed to audio.note so far */
    played: 0,
    /**
     * Play every step that starts in [cursor, t + one tick) through audio.note (a step ahead of t gets a delay, so it
     * lands on its exact time). Call once per fixed tick with the scene's sim time.
     * @param {number} t sim seconds @param {{ note: (voice: string, n: number, o: any) => number } | null} audio
     */
    update(t, audio) {
      const until = t + TICK;
      if (until <= cursor) return;
      let i = Math.max(0, Math.floor((cursor - start) / stepDur) - 1);
      for (; stepTime(i) < until; i++) {
        const st = stepTime(i);
        if (st < cursor) continue;
        for (let k = 0; k < tracks.length; k++) {
          const tr = tracks[k];
          if (tr.mute) continue;
          const j = i % tr.n;
          let m = tr.midi[j];
          if (m === -1) continue;
          // a string hit: the next note of the list, counted over every pass of the pattern (wraps)
          if (m === -2) m = tr.list[(Math.floor(i / tr.n) * tr.hits + tr.hitIdx[j]) % tr.list.length];
          if (audio) {
            opts.gain = tr.gain * tr.amp[j];
            opts.delay = st > t ? st - t : 0;
            opts.len = tr.len !== undefined ? tr.len * stepDur : /** @type {any} */ (undefined);
            audio.note(tr.voice, m, opts);
          }
          seq.played++;
        }
      }
      cursor = until;
    },
    /** Jump to sim time t without playing what lies before it (a seek, a scene re-entry). @param {number} t */
    seek(t) { cursor = t; },
    /** Global step index at sim time t (-1 before the start). @param {number} t */
    stepAt(t) { return t < start ? -1 : Math.floor((t - start) / stepDur); },
    /** Phase within the current beat, 0 at the beat .. 1 just before the next (for pulses on the beat). @param {number} t */
    beat(t) { const b = (t - start) / (stepDur * spb); return t < start ? 0 : b - Math.floor(b); },
    /** Mute / unmute track k (layers that come in later). @param {number} k @param {boolean} on */
    mute(k, on) { if (tracks[k]) tracks[k].mute = !!on; },
  };
  return seq;
}
