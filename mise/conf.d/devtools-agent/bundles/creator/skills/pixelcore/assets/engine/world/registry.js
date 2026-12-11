// @ts-check
// Registries: content modules call register*() at import time; scenes create things by type name from data
// (spawn lists, ASCII marks, level files) without importing every content module directly.
//
//   registerEntity('walker', (spawn, world) => new Walker(spawn));
//   const e = createEntity({ type: 'walker', x: 40, y: 80 }, world);
//
//   const props = createRegistry('prop');          // your own kinds of things
//   props.register('banner', { bake(ctx, p) {...}, create(ctx, p) {...} });
//   props.create('banner', ctx, p)                 // calls the registered value if it is a function, or its .create()

/**
 * @template V
 * @typedef {Object} Registry
 * @property {string} name
 * @property {(type: string, value: V) => void} register
 * @property {(type: string) => V | undefined} get
 * @property {(type: string) => boolean} has
 * @property {() => string[]} types
 * @property {(type: string, ...args: any[]) => any} create
 *           factory function → called; object with create() → create(...args); unknown type → throws
 * @property {(type: string) => boolean} unregister
 * @property {() => void} clear
 */

/**
 * @template V
 * @param {string} name   used in error messages
 * @returns {Registry<V>}
 */
export function createRegistry(name) {
  /** @type {Map<string, V>} */
  const map = new Map();
  return {
    name,
    register(type, value) { map.set(type, value); },
    get(type) { return map.get(type); },
    has(type) { return map.has(type); },
    types() { return [...map.keys()]; },
    unregister(type) { return map.delete(type); },
    clear() { map.clear(); },
    create(type, ...args) {
      const v = /** @type {any} */ (map.get(type));
      if (v === undefined) throw new Error(`${name} registry: unknown type "${type}" (registered: ${[...map.keys()].join(', ') || 'none'})`);
      if (typeof v === 'function') return v(...args);
      if (v && typeof v.create === 'function') return v.create(...args);
      throw new Error(`${name} registry: "${type}" has no factory`);
    },
  };
}

/** @typedef {(spawn: Record<string, any> & { type: string }, world?: any) => any} EntityFactory */

/** The shared entity registry. @type {Registry<EntityFactory>} */
export const entities = createRegistry('entity');

/** Register an entity factory: (spawn: { type, x, y, ... }, world) => entity. @param {string} type @param {EntityFactory} factory */
export function registerEntity(type, factory) { entities.register(type, factory); }
/** @param {string} type */
export const getEntity = (type) => entities.get(type);
export const entityTypes = () => entities.types();

/**
 * Create an entity from a spawn record ({ type, x, y, ...params }).
 * @param {Record<string, any> & { type: string }} spawn @param {any} [world]
 */
export function createEntity(spawn, world) { return entities.create(spawn.type, spawn, world); }

/**
 * Spawn every record of a list (e.g. from a grid's marks or a scene file); unknown types are reported once,
 * not thrown, so a scene still loads while content is missing.
 * @param {Array<Record<string, any> & { type: string }>} list @param {any} [world]
 * @param {(msg: string) => void} [warn]
 * @returns {any[]}
 */
export function spawnAll(list, world, warn = () => {}) {
  /** @type {any[]} */
  const out = [];
  /** @type {Set<string>} */
  const missing = new Set();
  for (const s of list) {
    if (!entities.has(s.type)) { if (!missing.has(s.type)) { missing.add(s.type); warn(`spawnAll: no entity type "${s.type}"`); } continue; }
    out.push(createEntity(s, world));
  }
  return out;
}
