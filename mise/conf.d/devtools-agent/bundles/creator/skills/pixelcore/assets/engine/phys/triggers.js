// @ts-check
// Small game plumbing every level needs: box overlap tests, pickups, checkpoints and trigger zones against an actor
// box, and the jump arc an autopilot uses to reach something in the air. Pure data, no rendering, no clock.
//
//   const zones = createTriggers();
//   zones.add({ id: 'gem1', kind: 'pickup', x: 300, y: 196, w: 8, h: 8 });           // gone after the first touch
//   zones.add({ id: 'cp1', kind: 'checkpoint', x: 900, y: 150, w: 16, h: 64 });      // the respawn point moves here
//   zones.add({ id: 'cave', kind: 'zone', x: 1200, y: 0, w: 200, h: 360 });          // enter / exit every time
//   // each tick, after hero.update:  zones.update(hero.body, onTrigger)   (onTrigger hoisted: no closure per tick)
//   function onTrigger(type, z) { if (type === 'pickup') app.events.emit('pickup', z); }   // 'pickup' 'checkpoint' 'enter' 'exit'
//   // on death:  zones.respawn(hero.body)  → the body's top-left at the last checkpoint (or the start you set)
//
//   const arc = jumpArc(hero.feel, { vx: hero.feel.RUN_MAX });     // a full-height running jump, tick by tick
//   arc.reaches(dx, dy, w, h, b.w, b.h)                            // jump now → does the body box get into that box?
//
// Boxes are { x, y, w, h } in world px, top-left; touching edges do not overlap (a box covers [x, x + w)).

/** @typedef {{ x: number, y: number, w: number, h: number }} Box */

/**
 * Two boxes overlap (edges that only touch do not). `pad` grows box b on every side (a forgiving pickup).
 * @param {Box} a @param {Box} b @param {number} [pad]
 */
export function boxesOverlap(a, b, pad = 0) {
  return a.x < b.x + b.w + pad && b.x - pad < a.x + a.w && a.y < b.y + b.h + pad && b.y - pad < a.y + a.h;
}

/**
 * A point is inside a box ([x, x + w) × [y, y + h)).
 * @param {Box} b @param {number} x @param {number} y
 */
export function boxContains(b, x, y) {
  return x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
}

/**
 * @typedef {Object} Trigger
 * @property {string} id
 * @property {'pickup' | 'checkpoint' | 'zone'} kind
 * @property {number} x @property {number} y @property {number} w @property {number} h
 * @property {number} [pad]        grow the box by this many px when testing (pickups: 2–4 px feels fair)
 * @property {number} [spawnX]     checkpoint: where the body's top-left goes on respawn (default: the box's
 * @property {number} [spawnY]     bottom-centre, standing on its floor)
 * @property {any} [data]          yours
 * @property {boolean} [taken]     pickup: collected · checkpoint: reached (set by update)
 * @property {boolean} [inside]    zone: the body is in it now
 */

/**
 * A set of pickups, checkpoints and zones tested against one actor box per tick.
 * @param {{ spawn?: { x: number, y: number } }} [o]  the respawn point before any checkpoint (body top-left)
 */
export function createTriggers(o = {}) {
  /** @type {Trigger[]} */
  const list = [];
  const t = {
    list,
    /** the active checkpoint, or null before the first */
    checkpoint: /** @type {Trigger | null} */ (null),
    spawn: { x: o.spawn ? o.spawn.x : 0, y: o.spawn ? o.spawn.y : 0 },
    /** Add a trigger (returns it). Ids must be unique. @param {Trigger} z */
    add(z) {
      if (!z || !z.id) throw new Error('createTriggers.add: needs an id');
      if (z.kind !== 'pickup' && z.kind !== 'checkpoint' && z.kind !== 'zone') throw new Error(`trigger ${z.id}: kind must be pickup, checkpoint or zone`);
      if (list.some((q) => q.id === z.id)) throw new Error(`trigger ${z.id}: the id is taken`);
      z.taken = !!z.taken; z.inside = false;
      list.push(z);
      return z;
    },
    /** @param {string} id */
    get(id) { return list.find((z) => z.id === id) ?? null; },
    /**
     * Test the body against every live trigger and report what happened this tick, in list order:
     * 'pickup' (once per pickup), 'checkpoint' (once per checkpoint, the newest becomes the respawn point),
     * 'enter' / 'exit' (zones, every time). Allocation-free.
     * @param {Box} body @param {(type: 'pickup' | 'checkpoint' | 'enter' | 'exit', z: Trigger) => void} [on]
     */
    update(body, on) {
      for (let i = 0; i < list.length; i++) {
        const z = list[i];
        if (z.kind !== 'zone' && z.taken) continue;
        const hit = boxesOverlap(body, z, z.pad ?? 0);
        if (z.kind === 'zone') {
          if (hit !== z.inside) { z.inside = hit; if (on) on(hit ? 'enter' : 'exit', z); }
        } else if (hit) {
          z.taken = true;
          if (z.kind === 'checkpoint') t.checkpoint = z;
          if (on) on(z.kind, z);
        }
      }
    },
    /** Pickups collected / total, checkpoints reached. */
    count() {
      let picked = 0, pickups = 0, reached = 0;
      for (const z of list) { if (z.kind === 'pickup') { pickups++; if (z.taken) picked++; } else if (z.kind === 'checkpoint' && z.taken) reached++; }
      return { picked, pickups, reached };
    },
    /**
     * Put a body at the respawn point: the last checkpoint's spawn (default its bottom-centre, the body standing on
     * its floor), else `spawn`. Zeroes vx / vy when the body has them. Returns the body.
     * @template {Box & { vx?: number, vy?: number }} B @param {B} body
     */
    respawn(body) {
      const c = t.checkpoint;
      body.x = c ? (c.spawnX ?? Math.round(c.x + c.w / 2 - body.w / 2)) : t.spawn.x;
      body.y = c ? (c.spawnY ?? c.y + c.h - body.h) : t.spawn.y;
      if (body.vx !== undefined) body.vx = 0;
      if (body.vy !== undefined) body.vy = 0;
      return body;
    },
    /** Ids of the taken pickups and reached checkpoints (a save) and the active checkpoint. */
    save() { return { taken: list.filter((z) => z.taken).map((z) => z.id), checkpoint: t.checkpoint ? t.checkpoint.id : null }; },
    /** Restore a save(): taken flags and the active checkpoint. @param {{ taken?: string[], checkpoint?: string | null }} s */
    load(s) {
      const set = new Set(s.taken ?? []);
      for (const z of list) { z.taken = set.has(z.id); z.inside = false; }
      t.checkpoint = s.checkpoint ? t.get(s.checkpoint) : null;
    },
    /** Everything back to untaken, no checkpoint (a level restart). */
    reset() { for (const z of list) { z.taken = false; z.inside = false; } t.checkpoint = null; },
  };
  return t;
}

/**
 * @typedef {Object} JumpArc
 * @property {Float32Array} dx      px travelled forward after tick k+1 (k = 0 is the take-off tick)
 * @property {Float32Array} dy      px of the feet relative to the take-off height (negative = up)
 * @property {number} ticks         ticks simulated until the feet are back at take-off height (or the cap)
 * @property {number} apexTick      @property {number} apex  px above take-off at the top (positive)
 * @property {number} land          px forward when the feet are back at take-off height
 * @property {(dx: number, dy: number, w: number, h: number, bodyW: number, bodyH: number, inset?: number) => boolean} reaches
 *   jump now: does the body box get `inset` px (default 2) into the box at (dx, dy) relative to the body's top-left,
 *   at some tick? The inset matters: the first take-off that only grazes a box misses once the mover rounds to px
 * @property {(dx: number, dy: number, w: number, h: number, bodyW: number, bodyH: number, inset?: number) => number} tickAt
 *   the first tick it does (-1 = never)
 */

/**
 * The path of a ground jump with the platformer's own rules (createPlatformer): take-off at -JUMP_SPEED, gravity,
 * the half-gravity apex while held, the release cut, MAX_FALL; horizontal speed approaching `dir · RUN_MAX` at the
 * air rate. Flat ground, no walls. An autopilot uses it to time a jump for something in the air:
 *   jump when grounded && arc.reaches(gem.x - b.x, gem.y - b.y, gem.w, gem.h, b.w, b.h), then hold jump while rising.
 * Re-make it when the feel changes (a mode, a vehicle).
 * @param {Record<string, any>} feel   hero.feel or PLATFORMER_FEEL (missing keys take the PLATFORMER_FEEL defaults)
 * @param {{ vx?: number, dir?: number, hold?: number | 'rise', maxTicks?: number }} [o]
 *   vx: speed at take-off (default RUN_MAX) · dir: 1 / -1 held direction (default the sign of vx, else 1; 0 = no
 *   input) · hold: 'rise' (default) = jump held while rising and released at the top, as the autopilot recipe does;
 *   a number = ticks held (1 = a tap; Infinity = held through the fall, a floatier top) · maxTicks (default 240)
 * @returns {JumpArc}
 */
export function jumpArc(feel, o = {}) {
  const F = /** @type {any} */ (feel);
  const dt = 1 / 60;
  const JS = F.JUMP_SPEED ?? 285, G = F.GRAVITY ?? 900, HALF = F.HALF_GRAV_THRESHOLD ?? 40, CUT = F.JUMP_CUT_MULT ?? 0.45;
  const MAXF = F.MAX_FALL ?? 300, RUN = F.RUN_MAX ?? 120, AIR = F.AIR_MULT ?? 0.65;
  const ACC = (F.RUN_ACCEL ?? 1200) * AIR, DEC = (F.RUN_DECEL ?? 1400) * AIR;
  let vx = o.vx ?? RUN;
  const dir = o.dir ?? (vx < 0 ? -1 : 1);
  const hold = o.hold ?? 'rise', cap = o.maxTicks ?? 240;
  const dxs = new Float32Array(cap), dys = new Float32Array(cap);
  let x = 0, y = 0, vy = -JS, canCut = true, k = 0, apexTick = 0, apex = 0;
  const approach = (/** @type {number} */ v, /** @type {number} */ to, /** @type {number} */ d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));
  for (; k < cap; k++) {
    const held = hold === 'rise' ? vy < 0 : k < hold;
    vx = dir !== 0 ? approach(vx, dir * RUN, ACC * dt) : approach(vx, 0, DEC * dt);
    if (canCut) { if (vy >= 0) canCut = false; else if (!held) { vy *= CUT; canCut = false; } }
    let g = G;
    if (held && Math.abs(vy) < HALF) g *= 0.5;
    vy = approach(vy, MAXF, g * dt);
    x += vx * dt; y += vy * dt;
    dxs[k] = x; dys[k] = y;
    if (-y > apex) { apex = -y; apexTick = k; }
    if (k > 0 && y >= 0) { k++; break; }
  }
  const ticks = k;
  /** @param {number} tx @param {number} ty @param {number} w @param {number} h @param {number} bw @param {number} bh @param {number} [inset] */
  const tickAt = (tx, ty, w, h, bw, bh, inset = 2) => {
    const k = Math.min(inset, w / 2, h / 2);                 // a small target keeps at least its centre
    for (let i = 0; i < ticks; i++) {
      const bx = dxs[i], by = dys[i];                       // body top-left moves with the feet
      if (bx < tx + w - k && tx + k < bx + bw && by < ty + h - k && ty + k < by + bh) return i;
    }
    return -1;
  };
  return {
    dx: dxs.subarray(0, ticks), dy: dys.subarray(0, ticks), ticks, apexTick, apex, land: ticks ? dxs[ticks - 1] : 0,
    tickAt,
    reaches: (tx, ty, w, h, bw, bh, inset = 2) => tickAt(tx, ty, w, h, bw, bh, inset) >= 0,
  };
}
