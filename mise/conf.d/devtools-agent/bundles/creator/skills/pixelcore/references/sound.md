# Sound: synth recipes, manifest, generation, mixing, loading

**Read this when:** the deliverable has sound (a game, a film, a loop with audio), you need placeholder sounds that
cost nothing, a score that follows scenes, or loudness targets for a recording.

The audio engine is plain Web Audio with no libraries (`assets/engine/audio/`). Calling code never branches: a
missing manifest, file or decode falls back to a procedural synth recipe chosen by the sound id's name. Commands
assume `S=<skill folder>` and `ffmpeg` on PATH.

## Contents
1. [How audio works](#1-how-audio-works)
2. [Start with synth placeholders](#2-start-with-synth-placeholders)
3. [Wire sounds to events](#3-wire-sounds-to-events)
   - [Music without files: synth voices and a step sequencer](#music-without-files-synth-voices-and-a-step-sequencer)
4. [The manifest](#4-the-manifest)
5. [Generate music, ambience and sfx](#5-generate-music-ambience-and-sfx)
6. [Post-process with ffmpeg](#6-post-process-with-ffmpeg)
7. [Loudness targets and mixing](#7-loudness-targets-and-mixing)
8. [Lazy loading and memory](#8-lazy-loading-and-memory)
9. [Sound for films and loops](#9-sound-for-films-and-loops)
10. [Checks](#10-checks)

## 1. How audio works

```text
music tracks ─▶ duck ─▶ [music] ─┐
stingers ───────────────▶ [music] ├▶ low-pass ─┐
ambience ─────────────▶ [ambience]┘            ├▶ [master] ─▶ limiter ─▶ out
sfx voices (gain ▶ pan) ─▶ [sfx] ───────────────┤
ui voices ───────────────▶ [ui] ────────────────┘
```

- **Buses:** `master music ambience sfx ui`. Defaults are 1 / .8 / .8 / 1 / .9. `setVolume(bus, v)` persists to
  `localStorage` under `storageKey`; give each project its own key.
- **Unlock:** the AudioContext is created lazily and resumed on the first pointer, key or touch, so there are no
  autoplay warnings. What was asked for before that starts on unlock: the scene's music and ambience, and every
  `loop()` (its handle is `pending` until then and remembers `setGain`, `setPosition` and `stop`). One-shots asked
  for before the gesture are dropped (a late jump sound is worse than none). Audio suspends while the tab is hidden.
- **`?mute=1`, or no Web Audio:** the same API, as silent no-ops (`audio.enabled === false`).
- **Voices:** 24 sfx + 6 ui. Per id: at most `max` at once (default 3; the oldest fades), `cooldown` .02 s, and a
  token bucket of `rate` starts per second (12) with `burst` 3. When the bucket is nearly empty, a quiet (far)
  request yields to a loud one.
- **Positional sound:** `play(id, { x, y })` pans over ±340 px. It does not attenuate within 150 px and is silent
  beyond 780 px. `createApp` moves the listener to the camera centre every frame.

## 2. Start with synth placeholders

A project with no audio files still sounds. `audio: { manifest: {} }` fetches nothing, and every id goes to a recipe:

```js
const app = await createApp({ canvas, width: 640, height: 360, scenes, initial: 'main',
  audio: { manifest: {}, storageKey: 'myproject.audio' } });  // synth only; ?mute=1 silences it
// anywhere in update():
app.audio.play('jump');
app.audio.play('door_slam', { x: 300, y: 200 });  // keyword 'slam' -> the 'hit' recipe
const hum = app.audio.loop('machine_hum', { x: 400, y: 220 }); // loop bed by keyword; hum.stop(0.3)
```

- **One-shot recipes** (`SYNTH_RECIPES`): `jump land land_hard whoosh hit hurt pickup ignite ui_move ui_select
  ui_back dash step blip error death splash growl explosion generic`.
- **Loop beds** (`SYNTH_LOOPS`): `hum machine rain wind water fire`. Any other looped id gets a soft filtered-noise
  bed.
- **How an id is resolved:**
  1. an exact recipe;
  2. an alias, for example `footstep_metal` → step × 1.6, `coin` → pickup × 1.2, `thunder` → explosion × .5;
  3. a keyword, for example `step|foot`, `jump|bounce|hop`, `hit|smash|break|slam`, `pickup|chime|coin`,
     `select|confirm|open`, `back|cancel|close`, `splash|water|drip`, `roar|growl|rumble|creak`;
  4. otherwise a generic blip, pitched from a hash of the id, so different unknown sounds stay distinguishable.
- **Loop handles** (`audio.loop(id, o)`, `sfxLoop` returns the same):

  | member | does |
  |---|---|
  | `playing` | wanted: running, or pending until the gesture; false once stopped, refused (`maxLoops`) or muted |
  | `pending` | asked for before the gesture; starts by itself on unlock |
  | `setGain(g, time = 0.05)` | multiplier on the manifest gain, glided over `time` s |
  | `setPosition(x, y)` | world px: pan and distance from the listener (camera centre) |
  | `stop(fade = 0.12)` | fade out and free the voice |

  Options of `loop(id, { x, y, gain, pitch, fadeIn })` and `play(id, { x, y, gain, pitch, pan, delay, bus })`.
  `play` returns a voice token for `stop(token, fade)`.
- **Name ids by what they are** (`ui_select`, `footstep_wood`, `gate_slam`) and they get a sensible stand-in for
  free.
- **Map a project id explicitly** with `registerSynthAlias('door_open', 'ignite', 0.8)`.

Check that a recipe is audible without speakers by rendering it offline in the page (inside an async function, e.g. a
harness `eval` step):

```js
const { playSynth } = await import('./engine/pixelcore.js');
const ctx = new OfflineAudioContext(1, 44100, 44100);
const dur = playSynth(ctx, ctx.destination, 'hit', { gain: 1 });
const d = (await ctx.startRendering()).getChannelData(0);
let pk = 0, s = 0; for (const v of d) { pk = Math.max(pk, Math.abs(v)); s += v * v; }
({ dur, peakDb: 20 * Math.log10(pk), rmsDb: 10 * Math.log10(s / d.length) });  // hit: .13 s, -2.6 dB peak
```

Synth sounds are placeholders: thin, and the same every time. Replace the ones heard most (steps,
landings, hits, UI) first.

## 3. Wire sounds to events

Gameplay emits facts on the event bus. One table turns each fact into sound, particles, camera trauma and hitstop
(`createFeel`, `app/feel.js`). Tune feedback in one place:

```js
const camera = createCamera({ viewW: 640, viewH: 360 });  // its addTrauma / kick take the feel's shake
const ps = createParticles({ capacity: 64, seed: 1 });  // ps.update(dt) in the scene's update
const TYPES = {
  dust: ps.define({ burst: 4, speed: [5, 10], life: [0.2, 0.4], colors: [0x888888], size: [1, 1] }),
  sparks: ps.define({ burst: 4, speed: [5, 10], life: [0.2, 0.4], colors: [0xffcc88], size: [1, 1] }),
};
app.feel = createFeel({ events: app.events, audio: app.audio, camera, loop: app.loop,
  burst: (name, x, y) => ps.burst(TYPES[/** @type {'dust'|'sparks'} */ (name)], x, y),
  table: {
    jump: { sfx: 'jump', particles: 'dust' },
    land: { sfx: (e) => (e.fall >= 48 ? 'land_hard' : 'land'), particles: 'dust' },
    hit:  { sfx: 'hit', particles: 'sparks', trauma: 0.15, hitstop: 3 },
  } });
app.events.emit('land', { x, y, fall: 60 });
```

- **Footsteps come from the rig's foot contacts, not a timer**: a timer fires steps the feet do not take.
- **Classify landings by fall height:** ≥ 48 px is hard. Otherwise every jump sounds like a hard landing.
- **Use keyed loops** for anything that runs while a state holds: `app.events.emit('sfxLoop', { id: 'machine_hum',
  key: 'm1', on: true, x, y })`, and the same with `on: false` to stop it. The feel bridge handles the `sfx` and
  `sfxLoop` events; without one, call `app.audio.sfxLoop({ … })` directly.
- **Same-tick rule:** several events in one tick give the largest trauma or hitstop once, never the sum. Sounds
  still play per event, within the per-id limits.
- **A crowd floods the mix.** One request asked for one step sound 9 times a second. The per-id token bucket cut it
  to 3.2 starts/s. Give swarms a `category` and a voice budget, e.g. `createAudio({ voiceBudgets: { crowd: 14 } })`,
  so they never steal the main actor's voices. Count `idStats(id).starts`, not your `play()` calls.

### Music without files: synth voices and a step sequencer

A loop of synth notes, played from the simulation clock, so it seeks with the scene and `record.mjs --audio` puts it in
the video. Notes go to the MUSIC bus (music volume, ducked by stingers like a track).

```js
const seq = createSequencer({ bpm: 100, stepsPerBeat: 4, tracks: [  // 16th steps; 2 bars of 16 = 4.8 s
  { voice: 'kick',  steps: 'x...|....|x.x.|....' },  // '|' and spaces are only for reading
  { voice: 'snare', steps: '....|x...|....|x...', gain: 0.8 },
  { voice: 'hat',   steps: '..x.|..x.|..x.|..xX', gain: 0.5 },  // X = accent (x 1.4)
  { voice: 'bass',  steps: ['A1', null, null, 'A1', null, null, 'E2', null], len: 2 },  // len in STEPS
  { voice: 'pluck', steps: 'x.x.x.xx', notes: ['A3', 'C4', 'E4', 'A4', 'G4', 'E4'] },  // hits walk the list
] });
// scene.update (fixed tick):  seq.update(app.sceneTick / 60, app.audio);
// scene.time(t) (a seek):      seq.seek(t);
// a pulse on the beat:         const k = 1 - seq.beat(t);   seq.stepAt(t) for patterns in the picture
```

| piece | what |
|---|---|
| `audio.note(voice, note, { len, gain, delay })` | one note now (+ `delay` s). `note` = `'C#4'` or MIDI (69 = A4); drums take 0 = their own tuning. Returns its length (0 = not played: before the gesture, muted, or 32 notes already sounding) |
| `SYNTH_VOICES` | `pluck bass lead pad bell organ bowed` (pitched) · `kick snare clap hat` (drums). Default lengths .3 / .28 / .25 / 1.2 / .1 (+1.4 s ring) / .4 / .6 / .25 / .16 / .14 / .05 s. `bowed`: a held string (slow bow attack, vibrato after .15 s, bow noise); `clap`: three bursts and a short room tail (a crowd clapping: several `clap` cues with `vary`) |
| `createSequencer({ bpm, stepsPerBeat, swing, start, tracks })` | tracks of `{ voice, steps, note?, notes?, gain?, len?, mute? }`; each loops on its own length; `seq.mute(k, on)` brings layers in and out |
| `noteMidi('Bb3')` 58 · `noteFreq('A4')` 440 | the note helpers |
| `playVoice(ctx, dest, voice, hz, { len, gain, when })` | the voice on any `BaseAudioContext` (an `OfflineAudioContext` to check it, as above) |

- **Timing:** `update(t)` plays every step that starts before the next tick, with `delay` = how far ahead it is, so
  notes land on the exact step time. Steps per tick do not
  have to divide: 100 bpm 16ths are 0.15 s = 9 ticks, 128 bpm ones 7.03 ticks.
- **Write music as data**, like the picture: a key (A minor above), a bass on the roots, a pluck on chord tones, drums
  sparse at first; then layers come in with `seq.mute(k, false)` at story beats (a gate opens, the chase starts).
  Change the patterns at a fact (`createSequencer` again with `start` = the bar's time), not per tick.
- **It is loud** (five tracks peak near −0.7 dBFS in a recording):
  set `app.audio.setVolume('music', 0.6)` under sound effects, or give tracks `gain` 0.5–0.8.
- **What it is not:** a placeholder-quality synth (raw oscillators, no reverb). For a finished soundtrack, generate
  music (§5) and keep the sequencer for prototypes, jingles and reactive layers.

## 4. The manifest

Put files under `audio/` in the project and point the app at the manifest:
`audio: { manifestUrl: 'audio/manifest.json', storageKey: 'myproject.audio' }`. Paths in the manifest are relative
to the manifest file.

```json
{
  "meta": { "musicLufs": -18, "ambienceLufs": -18, "sfxPeakDb": -3 },
  "music": {
    "theme": { "file": "music/theme.mp3", "duration": 11.77, "loop": true, "loopXfade": 2, "loopStart": 1.5, "loopEnd": 10.5, "gain": 0.8 }
  },
  "ambience": {
    "room": { "file": "amb/room.mp3", "duration": 6.5, "loop": true, "loopXfade": 0.5, "gain": 0.5 }
  },
  "sfx": {
    "hit": { "files": ["sfx/hit_1.mp3"], "gain": 0.31, "pitchVar": 0.06, "category": "impact" },
    "step": { "files": ["sfx/hit_1.mp3"], "gain": 0.12, "pitchVar": 0.1, "max": 2, "rate": 6, "category": "foley" }
  },
  "sets": { "core": ["hit", "step"] },
  "scenes": { "main": { "music": "theme", "ambience": "room", "sfx": ["hit", "step"] } },
  "aliases": { "impact": "hit" }
}
```

```js
scene.enter = (app) => { app.audio.setScene('main'); };  // cross-fades music + ambience, decodes the scene set
app.audio.stinger('theme_end');  // one-shot cue that ducks the music
app.audio.setLowpass('pause');  // 'off' | 'pause' | 'underwater' | Hz
app.audio.duck(0.35, 1);  // dip the music to 35 % for 1 s
```

| field | meaning |
|---|---|
| `music` / `ambience` `{ file, duration, loop, loopXfade, loopStart, loopEnd, gain, duckAmbience }` | streamed tracks. A loop cross-fades `loopXfade` s inside [`loopStart`, `loopEnd`]: the first pass plays from 0, later passes start at `loopStart`. MP3 padding and model fade-ins never open a gap. `duckAmbience` holds the ambience bus at that gain while the track plays. |
| `sfx.<id>.files` | variants; one is picked per play (seeded). `gains` gives a per-variant multiplier. |
| `gain`, `pitchVar`, `gainVar` | level and random variation per play |
| `max`, `cooldown`, `rate`, `burst`, `maxLoops` | per-id limits (§1) |
| `loop: true` | the file is a seamless whole-file loop (§6) |
| `category` | voice budgets and set patterns (`category:foley`) |
| `hz: 22050` | decode at half rate, half the memory, for dull sounds with nothing above 5.5 kHz |
| `stream: true` | a long, rare one-shot played through a media element: no decoded memory, may start a few tens of ms late |
| `sets.core` | decoded before the first gesture and never evicted. The first jump, landing and hit are the real sample. |
| `sets.common`, `scenes.<id>.sfx` | decoded on `setScene` |
| `sets.<name>` (any other) | on demand: the first request for one member decodes the whole set |
| `aliases` | other names for an id |

Validate the manifest with `parseManifest(json)` → `{ errors, warnings }`. Warnings list ids that match nothing.
The two common mistakes are an id with no caller and a caller with no id. Generate files only for ids that code
already plays.

## 5. Generate music, ambience and sfx

Model kinds that worked through the fal MCP. Ask `recommend_model` for the current id.

| kind | example model | settings that worked |
|---|---|---|
| music, stingers | `elevenlabs/music/v2.5` | 110–150 s for loops, 5–6 s for stingers, instrumental only, mp3 44.1 kHz 192k |
| ambience, sfx | `elevenlabs/sound-effects/v3` | 0.5 s for footsteps and one-shots, ~28 s for ambience; prompt influence .5 (one-shots) / .45 (ambience); loop on for beds |

**Music prompt** has four parts. Repeat parts 1, 3 and 4 word for word in every track; that is what makes ten
tracks sound like one score.
1. **Shared palette:** genre and mood, plus ONE instrument palette, for example "close-mic'd felt piano, bowed
   glass, soft low strings and cello drones, gentle tape hiss; minor/modal harmony".
2. **Per track:** the scene in one sentence, key or mode, BPM, the lead instrument and texture.
3. **Negative tail:** "No drums, no percussion beat, no vocals, no choir, no synth leads, no EDM, no guitars".
   Adapt the list to the score.
4. **Loop clause:** "Even dynamics from start to finish with no big intro or outro so it can loop seamlessly."

**Stinger:** "A N second instrumental musical stinger … starts immediately … rings out into silence."

**SFX prompt:** "Single <action> of <object> on <material>, <2–3 adjectives>, close-mic, dry, no reverb, isolated
one-shot." For ambience: "Steady <place> ambience, continuous, even level, no close sounds, no sudden events, no
music."

Lessons:
- **One event per prompt.** A two-event prompt ("hurt, then die, separated by silence") rarely comes back as two
  clean events. Describe the sound only, never the game.
- **Rises and builds come back steady.** For a charge-up, use a variable-rate resample plus a gain ramp in ffmpeg,
  or reverse a decaying take.
- **Music models fade in and out even when told not to**, so a plain cross-fade loop dips 6–22 dB. Set
  `loopStart` / `loopEnd` from measurement (§6).
- **Quiet takes raised 20–30 dB carry codec hiss.** A slow attack (more than 60 ms to peak −6 dB) or more than
  30 ms of leading silence feels late on impacts.
- **Listen**: numbers catch level and seams, not wrong sounds.

## 6. Post-process with ffmpeg

Run these from the project folder. Keep generated originals in `audio-src/`, OUTSIDE
the folder you ship or embed (`build-single --embed audio` takes every file under `audio/`). Ship only processed files.

```sh
# music: trim silent ends, -18 LUFS-I, true peak -1 dB, 128k stereo
ffmpeg -y -i audio-src/music.wav -af "silenceremove=start_periods=1:start_threshold=-60dB,areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse,loudnorm=I=-18:TP=-1:LRA=11" -ar 44100 -c:a libmp3lame -b:a 128k audio/music/theme.mp3

# music loop window: first / last moment within 3 LU of the -18 programme level -> loopStart / loopEnd
ffmpeg -hide_banner -nostats -i audio/music/theme.mp3 -af ebur128 -f null - 2>&1 | sed -nE 's/.* t: *([0-9.]+) .* M: *(-?[0-9.]+) .*/\1 \2/p' | awk -v floor=-21 '$2 > floor { if (a == "") a = $1; b = $1 } END { printf "loopStart %.2f  loopEnd %.2f\n", a, b }'

# ambience / looped sfx: a seamless whole-file loop. The last 1.5 s is cross-faded into the head; output = input - 1.5 s
ffmpeg -y -i audio-src/amb.wav -filter_complex "[0]atrim=0:1.5,asetpts=PTS-STARTPTS[h];[0]atrim=1.5,asetpts=PTS-STARTPTS[b];[b][h]acrossfade=d=1.5:c1=qsin:c2=qsin,loudnorm=I=-18:TP=-1.5" -ar 44100 -c:a libmp3lame -b:a 112k audio/amb/room.mp3

# sfx: trim leading silence, mono, peak -3 dBFS, 96k. Step 1 finds the peak; step 2 sets it
ffmpeg -hide_banner -nostats -i audio-src/hit.wav -af "silenceremove=start_periods=1:start_threshold=-50dB,volumedetect" -f null - 2>&1 | grep max_volume
ffmpeg -y -i audio-src/hit.wav -af "silenceremove=start_periods=1:start_threshold=-50dB,volume=-3dB" -ac 1 -ar 44100 -c:a libmp3lame -b:a 96k audio/sfx/hit_1.mp3

# measure: integrated loudness (LUFS-I) and true peak -> theme: I -18.2 LUFS, Peak -9.8 dBFS
ffmpeg -hide_banner -nostats -i audio/music/theme.mp3 -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):"
# measure: loudest momentary loudness (LUFS-M, 400 ms), the number for short sfx -> hit_1: -9.8
ffmpeg -hide_banner -nostats -i audio/sfx/hit_1.mp3 -af ebur128 -f null - 2>&1 | grep -oE "M: *-?[0-9.]+" | awk 'NR==1||$2>m{m=$2} END{print m}'
```

- In step 2 of the sfx recipe, set `volume` to −3 minus the measured `max_volume`. The example reads max 0.0 dB,
  hence −3 dB. Measure again after encoding: MP3 overshoots on noisy sounds. Re-run with the
  overshoot subtracted.
- **Write numbers literally in shell filter strings.** In zsh, `$X:c1` inside a filter string is a modifier, not
  "$X then :c1". Use `${X}` or plain numbers.
- `loudnorm` in one pass is fine for beds. Very short clips (< 3 s) are better peak-normalised and then levelled
  with the manifest `gain` (§7). `loudnorm` rides the level, so on a seamless loop the end can stop meeting the
  start: if the ambience loop above pops at its seam, measure it (`ebur128`, last recipe) and swap `loudnorm` for
  ONE constant gain, `volume=<target − I>dB`. A recorded clip does this itself: `record.mjs --audio --loudness -16`.
- A DC offset inside a baked loop cannot be filtered out without breaking the seam. Fix it before the cross-fade.
- **Bitrates:** music 128k stereo, ambience 112k stereo, sfx 96k mono. Stingers ≤ 6 s with a fade, at −18 LUFS.

## 7. Loudness targets and mixing

Peak-normalising is not mixing. With every file at −3 dBFS peak and hand-set gains, played loudness spread 20 LU
inside one class. Set targets per class, then write each id's manifest `gain` from measurement:

`gain = 10 ^ ((target − measured) / 20)`, capped at 1.25. Measure LUFS-M max for sfx and LUFS-I for beds.

| class | target | class | target |
|---|---|---|---|
| footsteps | −31 LUFS-M | hits, telegraphs | −20 |
| UI | −29 | player hurt | −18 |
| idle creature sounds | −29 | big events | −17 |
| movement (jump, dash) | −27 | music | −22 LUFS-I |
| cues, pickups | −26 | stingers | −19 |
| world (doors, machines) | −24 | ambience | −28 |
| hurt reactions | −23 | | |
| attacks, deaths | −21 | | |

Worked example: the test `hit` measured −9.8 LUFS-M. The class target is −20, so `gain = 10^(−10.2/20) ≈ .31`.
That is the manifest above. Using these targets, ids more than 6 LU off target dropped from 38 to 1, and the mean
error from 3.7 to 0.4 LU.

- The master limiter catches overs. Files peak at −3 dBFS, so gains above 1.25 just drive the limiter.
- Duck the music under stingers and dialogue (`stinger` does it automatically). Use `duckAmbience` (e.g. .35) on a
  track that must sit alone.
- Low-pass music and ambience for pause (900 Hz) or underwater (520 Hz). Leave sfx dry.
- Reserve variation for repeats: `pitchVar` .05–.1 and 2–4 `files` for steps and hits. Never vary UI sounds.

## 8. Lazy loading and memory

- **Music, ambience and stingers stream** through pooled media elements: no PCM buffer. A 150 s stereo track is
  ~55 MB as PCM and ~2.4 MB as MP3. Elements are pooled because the browser does not free them promptly (~3.5 MB
  per scene change when new ones were made).
- **Sfx decode in sets** into an LRU cache capped at `sfxCapMB` (16). `core` decodes at load, the scene set on
  `setScene`, and other sets on first use.
- `audio.preloadScene(id)` opens the next scene's streams and fetches its sounds ahead of a transition.
- **Single-file builds:** audio is skipped unless asked for, because base64 audio is large.
  `build-single.mjs index.html --out dist/game.html --embed audio --audio --audio-bitrate 64k` embeds it lazily,
  decoded on first request. Keep the whole file under the 8 MB budget (`checks.md` §9).
  **Gotcha:** streamed music and ambience load through media elements, which bypass the embed shim. The
  single file then requests `audio/music/*.mp3` from the server and plays NO music (404s, `music: null`). For a
  single-file build, create the audio with `stream: false`
  (`audio: { manifestUrl: 'audio/manifest.json', stream: false }`, or `?audiostream=0` to try it). Tracks are then decoded from the embedded
  bytes, and music and ambience play, at the cost of PCM memory (~0.35 MB per stereo second).

## 9. Sound for films and loops

Two paths, one per kind of clock. Both render offline in the page (an `OfflineAudioContext`), both give the same WAV
on every run, and `record.mjs --audio` muxes the result into the MP4 as AAC and writes `clip.mp4.wav` beside it.

| the picture is driven by | sound comes from | record with |
|---|---|---|
| ticks (a game, a UI demo, a simulated film) | the audio calls `update` makes, traced on the sim clock | `--audio` (step mode) |
| `r.time` alone (a loop, a film with `time() {}`) | the scene's `score`: cues on the scene clock | `--audio` (time mode, picked automatically) |

**A score** is sound written like the picture: a pure function of time. Give the scene a `score` member; `createApp`
plays it live from the same clock `render` reads (not during a seek hold), and record renders it:

```js
// a 6 s loop with sound: beds under everything, cues at times on the loop, a little music
const T = 6;
const score = createScore({
  loop: T,  // cues repeat every T s; 0 = a film (no wrap)
  beds: [{ id: 'fire', gain: 0.5 }, { id: 'hum', gain: 0.25 }],  // synth loop beds (or manifest loops)
  cues: [
    { at: 0.4, play: 'whoosh', gain: 0.7 },  // once per loop, at 0.4 s
    { at: [1.0, 1.3, 4.1], play: 'hit', gain: 0.4, vary: 0.08 },  // several times; ±8 % pitch and gain
    { every: 1.5, at: 0.2, play: 'step', gain: 0.25, pan: -0.3 },  // 0.2, 1.7, 3.2, 4.7
    { at: 3, note: 'bell', n: 'E5', len: 0.4, gain: 0.5 },  // a synth voice note (music bus)
  ],
  parts: [createSequencer({ bpm: 120, tracks: [{ voice: 'pluck', steps: 'x.x.x...', notes: ['A3', 'C4', 'E4'] }] })],
});
const scene = { score, time() {}, render(r) { /* motion from r.time, as in formats.md §5 */ } };
// createApp({ …, audio: { manifest: {} } }) — synth only, no files
```

```sh
node $S/scripts/record.mjs index.html --out out/loop.mp4 --seconds 6 --audio --twice
# record: audio -> out/loop.mp4.wav (the scene's score, 21 cues, seamless over the 6 s loop, peak -7.8 dBFS, …)
# record: --twice audio OK: WAV byte-identical
```

| field | what |
|---|---|
| `loop` | seconds. Cue times repeat every `loop`; `every` snaps to `loop / n`; a part that does not repeat a whole number of times per loop throws at creation (the seam would jump) |
| `beds: [{ id, gain }]` | steady loops from t = 0: the synth beds `hum machine rain wind water fire` (any other id: a soft noise bed) or a manifest sfx with `loop: true` |
| `cues: [{ at, every?, play \| note, … }]` | `play`: a sound id (manifest sfx, or a recipe by name: `whoosh hit step ignite pickup splash …`) with `gain pitch pan`; `note`: a voice from `SYNTH_VOICES` with `n` ('E5' or MIDI) and `len`. `vary` 0–0.5 = a per-hit pitch and gain spread, the same every loop |
| `parts: [seq]` | anything with `update(t, audio)` and `seek(t)`: a `createSequencer`. Its pattern length × step must divide `loop` (120 bpm 16ths: 8 steps = 1 s) |

- **Seamless by construction.** When `--seconds` is a whole number of loops, the render starts 2 s early (tails and
  beds are already sounding at the first sample) and the 0.5 s after the end is cross-faded into the head, so the
  last sample runs into the first. Other lengths render plainly and record says the audio is NOT seamless.
- **Sync to the picture** by sharing numbers: the cue at `at` is frame `at × fps`; a hit that matches a motion
  `pulse(t, T, n, phase)` sits at `at: phase * T / n` with `every: T / n`.
- **Levels:** the same buses as a game (§1, §7). A score of beds + a few cues lands near −24 dBFS RMS; set beds
  0.2–0.6 and cues 0.3–0.8, then deliver at −14 to −16 LUFS-I if the clip goes to the web with `record … --audio
  --loudness -16`: it measures the WAV and applies ONE constant gain (true peak capped at −1 dBFS), so the loop seam
  is untouched (never `loudnorm` a loop, §6).
- **What it renders** is the engine's synth (placeholder quality: raw oscillators and filtered noise) or the files of
  the manifest. For a finished soundtrack generate files (§5), list them in the manifest and keep the same cue sheet.
- In your own code: `renderScore(score, { from, seconds })` → `{ buffer, seamless }`, then `encodeWav(buffer)`;
  `score.events(t0, t1)` lists the cues as trace events.

**The traced path** (ticks). The capture runs the page muted with `?audiotrace=1`; every audio call (play, loop and
its handle, music, ambience, scene, stinger, duck, low-pass, volume, listener, `audio.note`) is logged on the
simulation clock (`app.tick / 60`). After the last frame the trace is replayed offline. It needs step mode
(`--audio` without a score, or `--input`, implies it) and sounds played from `update` / events; a loop started in
`enter()` is in the trace from t = 0.

```sh
node $S/scripts/record.mjs index.html --out clips/play.mp4 --seconds 8 --input clips/route.json --hud --audio
# record: audio -> clips/play.mp4.wav (15 traced calls, peak -14.7 dBFS, rms -36.6 dBFS)   (a synth-only UI demo)
```

"SILENT" in that line means nothing was played during the clip. Sound-effect files in the manifest are decoded before
the render starts, and at each event the render waits for the decodes it started, so nothing falls back to the synth
for being late. The same render in the page: `__px.audio.render({ from, seconds })` (add `score: true` for the
score).

**Byte-identical renders.** Chrome adds up three or more connections into one audio node in an order
that changes from run to run; the float rounding then flips a few 16-bit samples. Every engine connection goes
through `plug()` (`audio/mix.js`),
which on an offline context chains the inputs so no node sums more than two; `--twice` compares the WAV byte for byte.
If it differs (your own nodes connected with `.connect` into a shared
node), record prints how many samples differ and by how much: up to 2 LSB is that rounding; more means the two runs
played different sounds — compare `__px.audio.events()` of two runs.

- **For a looping clip, the audio must be exactly the loop length** (6.000 s for 6.000 s of video), or the seam
  clicks on every repeat. GIFs carry no sound.
- **Films:** build the soundtrack in parts like the picture, one score per shot or one score with `loop: 0`, with
  the same sample rate and codec; lay stems over at the join. A hand-made bed from a file can still be muxed:
  `ffmpeg -y -i clips/loop.mp4 -i bed.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 160k -shortest clips/loop_sound.mp4`.

## 10. Checks

Run in the page through a harness `eval` step, after a key press so the context unlocks:

```json
{ "steps": [
  { "goto": "index.html" },
  { "waitFor": "window.__px && __px.ready", "timeout": 20000 },
  { "key": "Space", "action": "press" },
  { "wait": 3000 },
  { "eval": "(() => { const s = __px.app.audio.stats(); return { state: s.state, music: s.music, ambience: s.ambience, failed: s.failed, fallbacks: s.fallbacks, fallbackIds: s.fallbackIds, missing: s.missing, sfxMB: s.sfxMB }; })()" }
] }
```

- **Pass:** `state: 'running'`; the scene's `music` and `ambience` ids are playing; `failed: 0`; `missing` lists
  only ids you mean to leave as synth. Headless Chrome runs the audio graph, so this works in CI.
- `idStats(id)` → `{ calls, starts, limited }`. Use it to find floods (many calls, few starts) and dead ids (0 calls).
- Loops: no click at the seam (§6 cross-fade), and a music dip at the loop of ≤ 6 dB.
- Listen once to every file, in the page, at the levels the game sets.
