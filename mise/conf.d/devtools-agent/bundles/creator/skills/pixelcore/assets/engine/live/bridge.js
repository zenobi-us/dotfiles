// @ts-check
// live/bridge — gameplay FACTS on the event bus make the scene react: one table turns 'land', 'hit', 'step' … into
// a wind puff, a particle burst, an impact on the life manager's disturbers and a scatter of its critters. The world
// half of app/feel.js (sound, shake, hitstop): gameplay code never calls the wind, particles or kits directly.
//
//   bridgeLife(app.events, life, {
//     land: { puff: [28, 60, 0.3], burst: ['dust', 6, -90], disturb: [20, 80] },
//     hit:  { burst: ['sparks', 8], disturb: [14, 160], scatter: 90, when: (e) => e.hard },
//   });
//
// Row outputs (each fires ONCE per event that passes `when`; a value may be a function of the payload):
//   puff: [r, speed, life?]       wind.puff at (e.x, e.y): along e.vx (or e.dir) when the event has one, else two
//                                 puffs blowing outward left and right (a landing parts the grass both ways)
//   burst: [name, count?, angle?, spread?]   particles.burst(life.ctx.emit[name], …) with the event's velocity
//   disturb: [r, v?]              life.impact(e.x, e.y, r, v): kits bend away for one tick, bumped kits ring
//   scatter: r                    every kit with scatter(x, y, r) (critters) flees
//   when: (e) => boolean          filter
// Every output needs a finite e.x, e.y. One table can drive both bridges: splitTable(table) -> { feel, life }.

import { unitOf } from '../core/scale.js';

/** @typedef {{ puff?: any, burst?: any, disturb?: any, scatter?: any, when?: (e: any) => boolean }} LifeRow */

const FEEL_KEYS = ['sfx', 'gain', 'pitch', 'particles', 'trauma', 'kick', 'hitstop', 'slowmo'];
const LIFE_KEYS = ['puff', 'burst', 'disturb', 'scatter'];

/**
 * Split one event table into the feel half (app/feel.js: sfx, gain, pitch, particles, trauma, kick, hitstop, slowmo)
 * and the life half (puff, burst, disturb, scatter). `when` goes to both; a row with nothing for a half is left out
 * of it; an unknown key throws (a typo would otherwise be silent). Build time only.
 * @param {Record<string, Record<string, any>>} table
 * @returns {{ feel: Record<string, import('../app/feel.js').FeelEntry>, life: Record<string, LifeRow> }}
 */
export function splitTable(table) {
  /** @type {Record<string, any>} */ const feel = {};
  /** @type {Record<string, any>} */ const life = {};
  for (const type of Object.keys(table)) {
    const row = table[type] || {};
    /** @type {Record<string, any> | null} */ let f = null;
    /** @type {Record<string, any> | null} */ let l = null;
    for (const k of Object.keys(row)) {
      if (k === 'when') continue;
      if (FEEL_KEYS.includes(k)) (f ??= {})[k] = row[k];
      else if (LIFE_KEYS.includes(k)) (l ??= {})[k] = row[k];
      else throw new Error(`splitTable: row "${type}" has an unknown key "${k}" (feel: ${FEEL_KEYS.join(', ')}; life: ${LIFE_KEYS.join(', ')}; when)`);
    }
    if (f) { if (row.when) f.when = row.when; feel[type] = f; }
    if (l) { if (row.when) l.when = row.when; life[type] = l; }
  }
  return { feel, life };
}

/**
 * Subscribe a life manager to the event bus through a table.
 * @param {import('../core/events.js').Events | null} events null: call bridge.handle(type, e) yourself
 * @param {ReturnType<typeof import('./life.js').createLife>} life
 * @param {Record<string, LifeRow>} table event type -> row
 * @returns {{ enabled: boolean, table: Record<string, LifeRow>, handle: (type: string, e?: any) => void,
 *   stats: { events: number, puffs: number, bursts: number, disturbs: number, scatters: number, missed: number },
 *   dispose: () => void }}  stats.missed: bursts whose name is not in life.ctx.emit
 */
export function bridgeLife(events, life, table) {
  for (const type of Object.keys(table)) {
    for (const k of Object.keys(table[type])) {
      if (k !== 'when' && !LIFE_KEYS.includes(k)) throw new Error(`bridgeLife: row "${type}" has an unknown key "${k}" (${LIFE_KEYS.join(', ')}, when); splitTable() separates a shared table`);
    }
  }
  const ctx = life.ctx;
  /** @type {Array<() => void>} */
  const offs = [];
  /** @param {any} x @param {any} e */
  const val = (x, e) => (typeof x === 'function' ? x(e) : x);

  const bridge = {
    enabled: true,
    table,
    stats: { events: 0, puffs: 0, bursts: 0, disturbs: 0, scatters: 0, missed: 0 },

    /** Feed one event (done automatically when `events` was given). @param {string} type @param {any} [e] */
    handle(type, e) {
      const row = table[type], p = e || {};
      if (!bridge.enabled || !row || (row.when && !row.when(p))) return;
      const x = p.x, y = p.y, st = bridge.stats;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      st.events++;
      const pf = val(row.puff, p);
      if (pf && ctx.wind) {
        const r = pf[0], sp = pf[1] ?? 60 * unitOf(), dir = p.vx > 0 || p.dir > 0 ? 1 : p.vx < 0 || p.dir < 0 ? -1 : 0;
        if (dir) ctx.wind.puff(x, y, r, dir * sp, 0, pf[2]);
        else { ctx.wind.puff(x - r * 0.5, y, r, -sp, 0, pf[2]); ctx.wind.puff(x + r * 0.5, y, r, sp, 0, pf[2]); }
        st.puffs++;
      }
      const bu = val(row.burst, p);
      if (bu && ctx.particles) {
        const id = ctx.emit[bu[0]];
        if (id === undefined) st.missed++;
        else {
          ctx.particles.burst(id, x, y, bu[1], bu[2] ?? NaN, Number.isFinite(p.vx) ? p.vx : 0, Number.isFinite(p.vy) ? p.vy : 0, bu[3] ?? NaN);
          st.bursts++;
        }
      }
      const di = val(row.disturb, p);
      if (di) { life.impact(x, y, di[0], di[1]); st.disturbs++; }
      const sc = val(row.scatter, p);
      if (sc > 0) {
        for (let i = 0; i < life.kits.length; i++) {
          const k = /** @type {any} */ (life.kits[i]);
          if (typeof k.scatter === 'function') k.scatter(x, y, sc);
        }
        st.scatters++;
      }
    },

    /** Stop listening. */
    dispose() { for (const off of offs) off(); offs.length = 0; },
  };

  if (events) for (const type of Object.keys(table)) offs.push(events.on(type, (payload, t) => bridge.handle(t, payload)));
  return bridge;
}
