// @ts-check
// Versioned JSON save / settings store with an in-memory fallback. Never throws: private windows, file://,
// full quota or blocked storage silently keep working in memory (`persistent` tells you which).
//
//   const save = createStore({ key: 'myproject.save', version: 2, defaults: { level: 1, flags: {} },
//     migrate: (data, from) => (from < 2 ? { ...data, flags: data.flags ?? {} } : data),
//     sanitize: (data) => ({ ...data, level: Math.max(1, data.level | 0) }) });
//   save.load();  save.data.level = 3;  save.save();   // or save.set('level', 3) + save.saveSoon()
//
// Rules: unknown keys are preserved (a newer build's fields survive an older build); `migrate` runs once per
// version step on load; `sanitize` runs on every load and import (hand-edited files); defaults fill missing keys
// (shallow per top-level key, deep for plain objects). Throttle frequent saves with saveSoon() + tick().

/**
 * @typedef {Object} StorageLike
 * @property {(k: string) => string | null} getItem
 * @property {(k: string, v: string) => void} setItem
 * @property {(k: string) => void} removeItem
 */

/**
 * @template T
 * @typedef {Object} Store
 * @property {T} data
 * @property {string} key
 * @property {number} version
 * @property {boolean} persistent          storage really works (false = memory only)
 * @property {number} loadedVersion        version found in storage (0 = none)
 * @property {() => T} load
 * @property {() => boolean} save          true if written to persistent storage
 * @property {(ticks?: number) => void} saveSoon   mark dirty; tick() saves after `ticks` (default 30) ticks
 * @property {() => boolean} tick          call once per tick; returns true when it saved
 * @property {boolean} dirty
 * @property {() => T} reset               defaults (not saved until save())
 * @property {() => void} clear            remove from storage and reset
 * @property {(path: string) => any} get   dotted path
 * @property {(path: string, v: any) => void} set
 * @property {() => string} export         JSON text { v, data }
 * @property {(json: string) => boolean} import
 */

/** @param {any} v */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** @param {any} base @param {any} over */
function fill(base, over) {
  if (!isObj(over)) return structuredCloneSafe(base);
  const out = { ...over };
  for (const k of Object.keys(base)) {
    if (!(k in out)) out[k] = structuredCloneSafe(base[k]);
    else if (isObj(base[k]) && isObj(out[k])) out[k] = fill(base[k], out[k]);
  }
  return out;
}

/** @param {any} v */
function structuredCloneSafe(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

/** @returns {StorageLike | null} */
function defaultStorage() {
  try {
    const ls = /** @type {any} */ (globalThis).localStorage;
    if (!ls) return null;
    const probe = '__pixelcore_probe__';
    ls.setItem(probe, '1'); ls.removeItem(probe);
    return ls;
  } catch { return null; }
}

/**
 * @template T
 * @param {{ key: string, version?: number, defaults: T, migrate?: (data: any, fromVersion: number) => any,
 *   sanitize?: (data: any) => any, storage?: StorageLike | null }} o
 * @returns {Store<T>}
 */
export function createStore(o) {
  const version = o.version ?? 1;
  const storage = o.storage === undefined ? defaultStorage() : o.storage;
  /** @type {Map<string, string>} */
  const mem = new Map();
  let countdown = -1;

  /** @param {string} k */
  const read = (k) => { try { return storage ? storage.getItem(k) : (mem.get(k) ?? null); } catch { return mem.get(k) ?? null; } };
  /** @param {string} k @param {string} v */
  const write = (k, v) => {
    mem.set(k, v);
    if (!storage) return false;
    try { storage.setItem(k, v); return true; } catch { return false; }
  };

  /** @param {any} raw @returns {T} */
  function upgrade(raw) {
    let v = 0, data = /** @type {any} */ (undefined);
    if (isObj(raw) && typeof raw.v === 'number' && 'data' in raw) { v = raw.v; data = raw.data; }
    else if (isObj(raw)) { v = 0; data = raw; }
    store.loadedVersion = v;
    if (o.migrate && data !== undefined) {
      for (let from = v; from < version; from++) {
        try { data = o.migrate(data, from); } catch { /* keep what we have */ }
      }
    }
    let out = fill(o.defaults, data);
    if (o.sanitize) { try { out = o.sanitize(out) ?? out; } catch { out = fill(o.defaults, undefined); } }
    return /** @type {T} */ (out);
  }

  /** @type {Store<T>} */
  const store = {
    key: o.key, version,
    data: /** @type {T} */ (fill(o.defaults, undefined)),
    persistent: !!storage,
    loadedVersion: 0,
    dirty: false,
    load() {
      const txt = read(o.key);
      let raw = null;
      if (txt) { try { raw = JSON.parse(txt); } catch { raw = null; } }
      store.data = upgrade(raw);
      store.dirty = false;
      return store.data;
    },
    save() {
      store.dirty = false; countdown = -1;
      return write(o.key, JSON.stringify({ v: Math.max(version, store.loadedVersion), data: store.data }));
    },
    saveSoon(ticks = 30) { store.dirty = true; if (countdown < 0 || ticks < countdown) countdown = ticks; },
    tick() {
      if (countdown < 0) return false;
      if (--countdown > 0) return false;
      store.save();
      return true;
    },
    reset() { store.data = /** @type {T} */ (fill(o.defaults, undefined)); return store.data; },
    clear() {
      mem.delete(o.key);
      try { if (storage) storage.removeItem(o.key); } catch { /* ignore */ }
      store.reset(); store.loadedVersion = 0;
    },
    get(path) {
      let cur = /** @type {any} */ (store.data);
      for (const k of path.split('.')) { if (cur == null) return undefined; cur = cur[k]; }
      return cur;
    },
    set(path, v) {
      const ks = path.split('.');
      let cur = /** @type {any} */ (store.data);
      for (let i = 0; i < ks.length - 1; i++) { if (!isObj(cur[ks[i]])) cur[ks[i]] = {}; cur = cur[ks[i]]; }
      cur[ks[ks.length - 1]] = v;
      store.dirty = true;
    },
    export() { return JSON.stringify({ v: Math.max(version, store.loadedVersion), data: store.data }); },
    import(json) {
      try { store.data = upgrade(JSON.parse(json)); store.dirty = true; return true; } catch { return false; }
    },
  };
  return store;
}
