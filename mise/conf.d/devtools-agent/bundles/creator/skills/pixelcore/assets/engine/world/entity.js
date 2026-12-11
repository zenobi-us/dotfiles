// @ts-check
// Entity base class, deterministic entity list with deferred add/remove, and hitbox-vs-hurtbox
// overlap queries backed by a spatial hash.
//
//   class Walker extends Entity { update(dt, world) {...} draw(r, alpha) {...} onHit(dmg, src) {...} }
//   registerEntity('walker', (spawn, world) => new Walker(spawn));     // world/registry.js
//
//   const list = new EntityList();
//   list.add(createEntity({ type: 'walker', x: 300, y: 200 }, world));
//   list.update(dt, world);                       // each tick: updates, applies adds/removes, rebuilds the hash
//   const n = list.query(hitbox, out);            // entities whose hurtbox overlaps the rect
//
// Boxes are { x, y, w, h } with x, y = top-left in world px (same as math.js aabbOverlap).

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} Box
 */

let nextId = 1;

export class Entity {
  /**
   * @param {{ type?: string, x?: number, y?: number, w?: number, h?: number, hp?: number, facing?: number }} [spawn]
   */
  constructor(spawn = {}) {
    /** unique, increasing: also the deterministic tie-break order */
    this.id = nextId++;
    this.type = spawn.type ?? 'entity';
    /** top-left of the body box, px */
    this.x = spawn.x ?? 0;
    this.y = spawn.y ?? 0;
    this.w = spawn.w ?? 8;
    this.h = spawn.h ?? 8;
    this.vx = 0;
    this.vy = 0;
    this.hp = spawn.hp ?? 1;
    /** -1 left, +1 right */
    this.facing = spawn.facing ?? 1;
    /** set to true to have the list drop this entity at the end of the tick */
    this.dead = false;
    /** false = skipped by hit queries (invulnerable phases, pickups) */
    this.hittable = true;
    /** @type {Box} reused by the default hurtbox() */
    this._box = { x: 0, y: 0, w: 0, h: 0 };
    /** query de-duplication stamp (internal) */
    this._q = 0;
  }

  /** @param {number} _dt @param {any} _world */
  update(_dt, _world) {}

  /** @param {any} _r renderer @param {number} _alpha interpolation factor */
  draw(_r, _alpha) {}

  /**
   * Box that can be struck (null = cannot be hit right now). The default is the body box; the
   * returned object is reused between calls.
   * @returns {Box | null}
   */
  hurtbox() {
    const b = this._box;
    b.x = this.x; b.y = this.y; b.w = this.w; b.h = this.h;
    return b;
  }

  /**
   * Box that damages others on contact (null = harmless). Default: none.
   * @returns {Box | null}
   */
  hitbox() { return null; }

  /**
   * Take a hit. Return true if the hit landed, false if it was ignored (armoured, invulnerable). Games may
   * return their own strings for special reactions (e.g. 'deflect') — the list never interprets the value.
   * @param {number} dmg
   * @param {{ x?: number, y?: number, dir?: string, dirX?: number, dirY?: number, attacker?: any }} [_source]
   * @returns {boolean | string}
   */
  onHit(dmg, _source) {
    this.hp -= dmg;
    if (this.hp <= 0) this.dead = true;
    return true;
  }

  /** Called once when the list removes the entity (drop loot, free props). @param {any} _world */
  onRemove(_world) {}

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
}

/** Reset the id counter (tests / new game) so runs are reproducible. */
export function resetEntityIds(start = 1) { nextId = start; }

/** True when two boxes overlap (touching edges do not count). @param {Box} a @param {Box} b */
export const boxOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * Uniform-grid spatial hash over integer cell keys. Rebuilt every tick (clear + insert), queried
 * many times. A bucket keeps its storage between rebuilds: clear() only resets its count (and drops the
 * references), so steady-state use allocates nothing. (Setting `length = 0` instead hands the backing store
 * back to the heap: every occupied cell then allocates again on the next insert — measured at ~1.6 KB per tick
 * in a crowded scene.)
 * @template T
 */
export class SpatialHash {
  /** @param {number} [cell] cell size in px (default 32: a little larger than most creatures) */
  constructor(cell = 32) {
    this.cell = cell;
    /** cell key → bucket; `n` items of `items` are live (the array itself is never shortened) */
    /** @type {Map<number, { items: (T | null)[], n: number }>} */
    this.cells = new Map();
    /** buckets that currently hold something */
    /** @type {{ items: (T | null)[], n: number }[]} */
    this.used = [];
    /** number of entries in `used` (the array is never shortened either) */
    this.usedN = 0;
  }

  clear() {
    const used = this.used;
    for (let i = 0; i < this.usedN; i++) {
      const b = used[i], it = b.items;
      for (let j = 0; j < b.n; j++) it[j] = null;       // no stale references to removed entities
      b.n = 0;
    }
    this.usedN = 0;
  }

  /** @param {number} cx @param {number} cy */
  key(cx, cy) { return (cx + 0x4000) * 0x8000 + (cy + 0x4000); }

  /** @param {T} item @param {number} x @param {number} y @param {number} w @param {number} h */
  insert(item, x, y, w, h) {
    const c = this.cell;
    const x0 = Math.floor(x / c), x1 = Math.floor((x + w) / c);
    const y0 = Math.floor(y / c), y1 = Math.floor((y + h) / c);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const k = this.key(cx, cy);
        let bucket = this.cells.get(k);
        if (!bucket) { bucket = { items: [], n: 0 }; this.cells.set(k, bucket); }
        if (bucket.n === 0) {
          if (this.usedN < this.used.length) this.used[this.usedN] = bucket; else this.used.push(bucket);
          this.usedN++;
        }
        if (bucket.n < bucket.items.length) bucket.items[bucket.n] = item; else bucket.items.push(item);
        bucket.n++;
      }
    }
  }

  /**
   * Append every item in the cells a rect touches to `out`. An item that spans several cells can
   * appear more than once — callers de-duplicate (EntityList.query does).
   * @param {number} x @param {number} y @param {number} w @param {number} h @param {T[]} out
   */
  collect(x, y, w, h, out) {
    const c = this.cell;
    const x0 = Math.floor(x / c), x1 = Math.floor((x + w) / c);
    const y0 = Math.floor(y / c), y1 = Math.floor((y + h) / c);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const bucket = this.cells.get(this.key(cx, cy));
        if (!bucket) continue;
        const it = bucket.items;
        for (let i = 0; i < bucket.n; i++) out.push(/** @type {T} */ (it[i]));     // empty buckets add nothing
      }
    }
    return out;
  }

  /** Forget every cell and its storage (room change). */
  reset() {
    this.cells.clear();
    this.used.length = 0;
    this.usedN = 0;
  }
}

export class EntityList {
  constructor() {
    /** live entities in insertion order — iteration order is deterministic */
    /** @type {Entity[]} */
    this.items = [];
    /** @type {Entity[]} */
    this.pending = [];
    /** @type {SpatialHash<Entity>} */
    this.hash = new SpatialHash(32);
    /** @type {Map<number, Entity>} */
    this.byId = new Map();
    this.updating = false;
    this.queryStamp = 0;
  }

  get count() { return this.items.length; }

  /**
   * Add an entity. During update() the add is deferred to the end of the tick.
   * @template {Entity} E @param {E} e @returns {E}
   */
  add(e) {
    if (this.updating) this.pending.push(e);
    else { this.items.push(e); this.byId.set(e.id, e); }
    return e;
  }

  /** Mark an entity for removal at the end of the current/next tick. @param {Entity} e */
  remove(e) { e.dead = true; }

  /** @param {number} id */
  get(id) { return this.byId.get(id) ?? null; }

  /**
   * First live entity of a type (handy for singletons like a boss).
   * @param {string} type @returns {Entity | null}
   */
  first(type) {
    for (let i = 0; i < this.items.length; i++) if (this.items[i].type === type && !this.items[i].dead) return this.items[i];
    return null;
  }

  /**
   * Update every entity in insertion order, then drop the dead, admit the pending and rebuild
   * the spatial hash.
   * @param {number} dt @param {any} world
   */
  update(dt, world) {
    this.updating = true;
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e.dead) e.update(dt, world);
    }
    this.updating = false;
    this.flush(world);
  }

  /**
   * Apply deferred removals/additions and rebuild the hash without updating (after spawning a
   * room's entities, or when the simulation is frozen).
   * @param {any} [world]
   */
  flush(world) {
    const items = this.items;
    let w = 0;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (e.dead) { this.byId.delete(e.id); e.onRemove(world); }
      else items[w++] = e;
    }
    items.length = w;
    if (this.pending.length) {
      for (let i = 0; i < this.pending.length; i++) {
        const e = this.pending[i];
        if (e.dead) continue;
        items.push(e);
        this.byId.set(e.id, e);
      }
      this.pending.length = 0;
    }
    this.rebuild();
  }

  /** Rebuild the spatial hash from current hurtboxes. */
  rebuild() {
    const hash = this.hash;
    hash.clear();
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e.hittable) continue;
      const b = e.hurtbox();
      if (b) hash.insert(e, b.x, b.y, b.w, b.h);
    }
  }

  /**
   * Draw every entity in insertion order.
   * @param {any} r @param {number} alpha
   */
  draw(r, alpha) {
    const items = this.items;
    for (let i = 0; i < items.length; i++) if (!items[i].dead) items[i].draw(r, alpha);
  }

  /**
   * Collect the live, hittable entities whose hurtbox overlaps `box` into `out` (cleared first),
   * sorted by id so results are deterministic. Returns the number found.
   * @param {Box} box @param {Entity[]} out @param {((e: Entity) => boolean) | null} [filter]
   */
  query(box, out, filter = null) {
    out.length = 0;
    const stamp = ++this.queryStamp;
    this.hash.collect(box.x, box.y, box.w, box.h, out);
    let n = 0;
    for (let i = 0; i < out.length; i++) {
      const e = out[i];
      if (e._q === stamp) continue;          // already seen through another cell
      e._q = stamp;
      if (e.dead || !e.hittable) continue;
      const b = e.hurtbox();
      if (!b || !boxOverlap(box, b)) continue;
      if (filter && !filter(e)) continue;
      out[n++] = e;
    }
    out.length = n;
    for (let i = 1; i < n; i++) {            // insertion sort by id: tiny lists, no allocation
      const e = out[i];
      let j = i - 1;
      while (j >= 0 && out[j].id > e.id) { out[j + 1] = out[j]; j--; }
      out[j + 1] = e;
    }
    return n;
  }

  /**
   * First entity (lowest id) whose HITBOX (damaging box) overlaps `box` — "what is hurting this
   * body right now". Linear scan: only entities that define a hitbox pay for it.
   * @param {Box} box @returns {Entity | null}
   */
  hitting(box) {
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (e.dead) continue;
      const b = e.hitbox();
      if (b && boxOverlap(box, b)) return e;
    }
    return null;
  }

  /** Remove everything (scene change). @param {any} [world] */
  clear(world) {
    for (let i = 0; i < this.items.length; i++) this.items[i].onRemove(world);
    this.items.length = 0;
    this.pending.length = 0;
    this.byId.clear();
    this.hash.reset();
  }
}
