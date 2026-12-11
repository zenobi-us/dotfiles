// @ts-check
// Feel bridge: gameplay emits FACTS on the event bus ('jump', 'land', 'hit', 'pickup'…); one table turns them
// into sound + particles + camera trauma / kick + hitstop + slow motion. Gameplay code never calls audio,
// particles or the camera directly, so feedback is tuned in one place and can be switched off for tests.
//
//   const feel = createFeel({ events: app.events, audio: app.audio, camera, loop: app.loop, burst: (name, x, y) => ps.burst(TYPES[name], x, y),
//     table: {
//       jump: { sfx: 'jump', particles: 'dust' },
//       land: { sfx: (e) => (e.hard ? 'land_hard' : 'land'), particles: 'dust', kick: (e) => (e.hard ? [0, 3] : null) },
//       hit:  { sfx: 'hit', particles: 'sparks', trauma: 0.15, hitstop: 3 },
//       kill: { sfx: 'death', trauma: 0.3, hitstop: 5 },
//       hurt: { sfx: 'hurt', trauma: 0.5, hitstop: 8 },
//       finale: { trauma: 1, hitstop: 20, slowmo: { scale: 0.35, ticks: 40 } },
//     } });
//   app.feel = feel;              // the app ticks it after every update (or call feel.tick() yourself)
//
// Same-tick rule: several events in one tick give the LARGEST trauma / hitstop / kick / slow motion ONCE, never
// the sum (ten simultaneous hits must not freeze the game for 30 ticks). Sounds and particles fire per event
// (audio.js limits voices per id). Built-in events: 'sfx' { id, x, y, gain, pitch } plays a sound;
// 'sfxLoop' { id, key, on, x, y } starts / stops a keyed loop.
//
// Measured starting values (640×360 side view, trauma is LINEAR, shake 6×4 px at trauma 1): hit 3 ticks +
// 0.15 · kill 5 + 0.30 · hurt 8 + 0.5 · death 12 · heavy impact 6 + 0.45 · phase change 12 + 0.7 · finale 20 + 1.0
// with slow motion. Hard landing (fall ≥ 48 px) → a 2–4 px downward kick. Drive footstep sounds from the rig's
// foot contacts, not a timer; classify landings by fall height.

/**
 * @typedef {Object} FeelEntry
 * @property {string | ((e: any) => string | null | undefined)} [sfx]          sound id (or a function of the payload)
 * @property {number} [gain] @property {number} [pitch]
 * @property {string | ((e: any) => string | null | undefined)} [particles]    burst name handed to opts.burst
 * @property {number | ((e: any) => number)} [trauma]                          camera trauma 0..1
 * @property {[number, number] | ((e: any) => [number, number] | null | undefined)} [kick]   camera kick px
 * @property {number | ((e: any) => number)} [hitstop]                         frozen ticks
 * @property {{ scale: number, ticks: number } | ((e: any) => { scale: number, ticks: number } | null | undefined)} [slowmo]
 * @property {(e: any) => boolean} [when]                                      filter
 *
 * @typedef {Object} FeelOptions
 * @property {Record<string, FeelEntry>} table
 * @property {import('../core/events.js').Events} [events]   subscribe automatically (else call feel.handle(type, e))
 * @property {any} [audio]                                    { play(id, opts), sfxLoop(o) }
 * @property {any} [camera]                                   { addTrauma(a), kick(dx, dy) }
 * @property {any} [loop]                                     { hitstop(n), slowMo(scale, ticks) }
 * @property {(name: string, x: number, y: number, e: any) => void} [burst]   particle hook
 * @property {boolean} [enabled]
 */

/**
 * @param {FeelOptions} opts
 */
export function createFeel(opts) {
  const table = opts.table;
  let trauma = 0, hitstop = 0, kx = 0, ky = 0, kk = 0, smScale = 1, smTicks = 0;
  /** @type {Array<() => void>} */
  const offs = [];
  /** what the last tick() applied (reused object) */
  const applied = { trauma: 0, hitstop: 0, kickX: 0, kickY: 0, slowScale: 1, slowTicks: 0 };
  /** @type {{ x: number | undefined, y: number | undefined, gain: number | undefined, pitch: number | undefined }} */
  const playOpts = { x: undefined, y: undefined, gain: undefined, pitch: undefined };

  /** @template T @param {T | ((e: any) => T) | undefined} v @param {any} e @returns {T | undefined} */
  const val = (v, e) => (typeof v === 'function' ? /** @type {any} */ (v)(e) : v);

  const feel = {
    enabled: opts.enabled !== false,
    table,
    stats: { events: 0, sounds: 0, bursts: 0, hitstops: 0, maxTrauma: 0 },

    /**
     * Feed one event (done automatically when `events` was given).
     * @param {string} type @param {any} [e]
     */
    handle(type, e = {}) {
      if (!feel.enabled) return;
      const p = e || {};
      if (type === 'sfx' && opts.audio && p.id) {
        playOpts.x = p.x; playOpts.y = p.y; playOpts.gain = p.gain; playOpts.pitch = p.pitch;
        opts.audio.play(p.id, playOpts); feel.stats.sounds++;
        return;
      }
      if (type === 'sfxLoop' && opts.audio && typeof opts.audio.sfxLoop === 'function') { opts.audio.sfxLoop(p); return; }
      const d = table[type];
      if (!d || (d.when && !d.when(p))) return;
      feel.stats.events++;
      const id = val(d.sfx, p);
      if (id && opts.audio) {
        playOpts.x = p.x; playOpts.y = p.y; playOpts.gain = d.gain; playOpts.pitch = d.pitch;
        opts.audio.play(id, playOpts); feel.stats.sounds++;
      }
      const pname = val(d.particles, p);
      if (pname && opts.burst && Number.isFinite(p.x) && Number.isFinite(p.y)) { opts.burst(pname, p.x, p.y, p); feel.stats.bursts++; }
      const tr = val(d.trauma, p) ?? 0;
      if (tr > trauma) trauma = tr;
      const hs = val(d.hitstop, p) ?? 0;
      if (hs > hitstop) hitstop = hs;
      const k = val(d.kick, p);
      if (k) { const m = k[0] * k[0] + k[1] * k[1]; if (m > kk) { kk = m; kx = k[0]; ky = k[1]; } }
      const sm = val(d.slowmo, p);
      if (sm && (sm.scale < smScale || (sm.scale === smScale && sm.ticks > smTicks))) { smScale = sm.scale; smTicks = sm.ticks; }
    },

    /** Apply this tick's largest impact once; call once per tick (createApp does when assigned to app.feel). Returns a reused record. */
    tick() {
      if (trauma > 0 && opts.camera && typeof opts.camera.addTrauma === 'function') opts.camera.addTrauma(trauma);
      if (trauma > feel.stats.maxTrauma) feel.stats.maxTrauma = trauma;
      if (kk > 0 && opts.camera && typeof opts.camera.kick === 'function') opts.camera.kick(kx, ky);
      if (hitstop > 0 && opts.loop) { opts.loop.hitstop(hitstop); feel.stats.hitstops++; }
      if (smTicks > 0 && opts.loop && typeof opts.loop.slowMo === 'function') opts.loop.slowMo(smScale, smTicks);
      applied.trauma = trauma; applied.hitstop = hitstop; applied.kickX = kx; applied.kickY = ky;
      applied.slowScale = smTicks > 0 ? smScale : 1; applied.slowTicks = smTicks;
      trauma = 0; hitstop = 0; kx = ky = kk = 0; smScale = 1; smTicks = 0;
      return applied;
    },

    /** Stop listening. */
    dispose() { for (const off of offs) off(); offs.length = 0; },
  };

  if (opts.events) offs.push(opts.events.onAny((payload, type) => feel.handle(type, payload)));
  return feel;
}
