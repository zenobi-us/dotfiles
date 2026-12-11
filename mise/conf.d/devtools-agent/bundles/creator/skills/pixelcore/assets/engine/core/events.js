// @ts-check
// Tiny synchronous event bus. Gameplay code (actors, tiles, scripts) emits facts such as
// 'jump', 'land', 'step', 'hit'; audio, particles, camera shake and the HUD subscribe
// (see app/feel.js for the table-driven bridge from events to feedback).
// Emitting is allocation-free apart from the payload object the caller passes in.
//
//   const events = createEvents();
//   const off = events.on('land', (e) => audio.play('land', { x: e.x, y: e.y }));
//   events.emit('land', { speed: 240, material: 1, x, y });
//   off();
//
// Listeners run in subscription order (deterministic). A listener may unsubscribe itself or
// others while an emit is in flight; listeners added during an emit first run on the next emit.

/**
 * @typedef {(payload: any, type: string) => void} Listener
 * @typedef {Object} Events
 * @property {(type: string, fn: Listener) => () => void} on      subscribe; returns an unsubscribe function
 * @property {(type: string, fn: Listener) => () => void} once    subscribe for a single emit
 * @property {(type: string, fn: Listener) => void} off
 * @property {(fn: Listener) => () => void} onAny                 subscribe to every event (debug overlays, audio router)
 * @property {(type: string, payload?: any) => void} emit
 * @property {(max?: number) => void} record                      keep the last `max` events in `history` (0 = stop)
 * @property {Array<{ type: string, payload: any, seq: number }>} history
 * @property {(type: string) => number} count                     number of events of a type emitted since creation/reset
 * @property {() => void} clear                                   drop all listeners, history and counters
 */

/** @returns {Events} */
export function createEvents() {
  /** @type {Map<string, Listener[]>} */
  const map = new Map();
  /** @type {Listener[]} */
  let any = [];
  /** @type {Map<string, number>} */
  const counts = new Map();
  let recordMax = 0;
  let seq = 0;

  /** @type {Events} */
  const bus = {
    history: [],

    on(type, fn) {
      const list = map.get(type);
      // copy-on-write so an emit in flight keeps iterating its own snapshot
      map.set(type, list ? [...list, fn] : [fn]);
      return () => bus.off(type, fn);
    },

    once(type, fn) {
      /** @type {Listener} */
      const wrap = (payload, t) => { bus.off(type, wrap); fn(payload, t); };
      return bus.on(type, wrap);
    },

    off(type, fn) {
      const list = map.get(type);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i < 0) return;
      if (list.length === 1) map.delete(type);
      else map.set(type, list.filter((_, j) => j !== i));
    },

    onAny(fn) {
      any = [...any, fn];
      return () => { any = any.filter((f) => f !== fn); };
    },

    emit(type, payload) {
      seq++;
      counts.set(type, (counts.get(type) || 0) + 1);
      if (recordMax > 0) {
        bus.history.push({ type, payload, seq });
        if (bus.history.length > recordMax) bus.history.splice(0, bus.history.length - recordMax);
      }
      const list = map.get(type);
      if (list) for (let i = 0; i < list.length; i++) list[i](payload, type);
      const all = any;
      for (let i = 0; i < all.length; i++) all[i](payload, type);
    },

    record(max = 256) {
      recordMax = max;
      if (max === 0) bus.history.length = 0;
    },

    count(type) { return counts.get(type) || 0; },

    clear() {
      map.clear();
      any = [];
      counts.clear();
      bus.history.length = 0;
    },
  };
  return bus;
}
