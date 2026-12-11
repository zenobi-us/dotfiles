// @ts-check
// Follow camera for side views: dead-zone window + committed look-ahead on X, platform-snapping on Y (only
// re-centres when the target is anchored to something), exponential smoothing, scene-bounds clamp, designer
// zones (lock / offset / vista), arena lock, and a screen shake that is reported SEPARATELY from the view.
// Also createPathCamera() for films / stills: keyframed {x, y} over time (anything with x/y works as a camera).
//
//   const cam = createCamera({ viewW: 640, viewH: 360 });
//   cam.setScene({ pxW, pxH, zones });   // bounds + camera zones
//   cam.snap(target);             // after a teleport / scene change
//   cam.update(dt, target);       // every fixed tick (during hitstop call cam.shake(dt) instead)
//   renderer.setScreenShake(cam.shakeX, cam.shakeY);   // px at internal resolution, shifts the presented image
//   renderer.begin(cam);          // cam.x / cam.y = FLOAT top-left of the view; the renderer floors
//
// cam.x / cam.y is the clamped base WITHOUT shake and never leaves the bounds (bounds smaller than the view
// are centred on that axis). cam.shakeX / shakeY = trauma (LINEAR) × (6, 4) px × noise in ±1, plus the
// directional kicks: trauma 0.15 / 0.3 / 0.5 peaks at 0.9 / 1.8 / 3 px. Because the shake is a screen-space
// shift applied AFTER the clamp it also works in scenes exactly one screen wide or tall (a shake that moves
// the camera gets clamped to nothing there — and squared trauma makes small hits invisible).
//
//   * FRAME — whatever a zone's offset or vista asks, the target stays inside the view with FRAME_BOTTOM px
//     under its feet, FRAME_TOP px over its head and FRAME_SIDE px beside it (the bounds and a lock still win).
//   * ARRIVAL — snap(target, { dirX, dirY }) (or a `camArrive` field on the target, used up by snap()) frames an
//     arrival with look-room in the direction of travel; ARRIVE_LOOK_Y > 0 (off by default) adds vertical room.
//   * ARENA LOCK — setLock(x0, x1, { y0?, y1?, blend? }) confines the view to that span, eased in over
//     LOCK_BLEND_TIME — or, when the view has further to go, over distance / LOCK_PAN_SPEED; clearLock() eases
//     it out the same way. setScene() drops it; snap() applies it at once.
//
// Look-ahead: the view only starts to scroll once the target has pushed the dead zone; the look direction
// flips only after DEADZONE_X px (or LOOKAHEAD_FLIP_TIME s) of travel in the new direction, so quick turns
// never swing the view; it holds when the target stops (no glide), and a steady run really sits LOOKAHEAD_X
// px behind the view centre (the smoothing lag is compensated in the goal).

import { hash1 } from '../core/rng.js';
import { approach, clamp, damp } from '../core/math.js';

/** px from its target at which the smoothed view is taken to have arrived (exponential smoothing never lands) */
const SETTLE = 1e-3;
import { frameScale, scaleTable } from '../core/scale.js';

/** Camera feel constants, written for k = 1 (a 640×360-class view): createCamera scales every px and px/s entry (CAMERA_LENGTHS) by its view's unit
 *  (core/scale.js), so the same framing holds at any size. Override per camera via createCamera({ tuning }): those values are px of YOUR view, taken as given. */
export const CAMERA_TUNING = {
  /** focus point = target centre + this (px): the target sits slightly below screen centre */
  FOCUS_OFFSET_Y: -18,
  /** px the view centre leads the target while it travels steadily (measured on screen: the dead zone
   *  and the smoothing lag are compensated) */
  LOOKAHEAD_X: 40,
  /** px/s the look-ahead slides toward its goal (it eases out over the last LOOKAHEAD_EASE_PX) */
  LOOKAHEAD_SPEED: 110,
  LOOKAHEAD_EASE_PX: 10,
  /** seconds of sustained travel in a new direction that also flip the look-ahead (slow movers that
   *  never cover DEADZONE_X quickly: charging, wading) */
  LOOKAHEAD_FLIP_TIME: 0.3,
  /** width in px of the horizontal dead zone: the target moves freely inside it without scrolling */
  DEADZONE_X: 24,
  /** px the target may rise/fall from the last anchored height before the view follows while airborne */
  AIR_BAND_Y: 56,
  /** fall speed in px/s beyond which the view tracks the fall and looks down */
  FALL_TRACK_SPEED: 220,
  /** px of look-down while falling fast */
  FALL_LOOK_Y: 32,
  /** smoothing rates in 1/s: horizontal, vertical, vertical while falling fast. K_X is stiff so the
   *  view stops with the target (4 px of tail at run speed instead of 15) */
  K_X: 24,
  K_Y: 5,
  K_FALL: 10,
  /** seconds up/down must be held while idle before the view pans */
  LOOK_HOLD_TIME: 0.6,
  /** px of manual look pan */
  LOOK_PAN_Y: 64,
  /** px/s of the manual pan in / out */
  LOOK_PAN_SPEED: 160,
  /** seconds to blend into / out of a camera zone */
  ZONE_BLEND_TIME: 0.4,
  /** FRAME: px kept between the target's feet and the bottom edge of the view, its head
   *  and the top edge, its body and either side edge, whatever a zone offset or a vista asks */
  FRAME_BOTTOM: 30,
  FRAME_TOP: 28,
  FRAME_SIDE: 28,
  /** ARRIVAL: px of vertical look-room added in the direction of travel after a scene change (a fall looks
   *  down, a climb looks up), seconds the target must be anchored before it eases out, and the px/s of that ease.
   *  0 by default: an arrival through a scene edge already has the scene ahead of it (the view is clamped on
   *  that edge) and a long fall has FALL_LOOK_Y; measured with 40, a short drop made the view dip 13 px and come
   *  back. A scene whose entry lies deep inside it can set it through createCamera({ tuning }). */
  ARRIVE_LOOK_Y: 0,
  ARRIVE_HOLD: 0.5,
  ARRIVE_EASE: 40,
  /** ARENA LOCK (setLock / clearLock): seconds to ease in / out — at least; a lock that has to carry the view
   *  further than LOCK_BLEND_TIME x LOCK_PAN_SPEED px takes distance / LOCK_PAN_SPEED seconds instead (a 250 px
   *  move in a fixed 0.6 s peaked at 9.5 px a tick and read as a jolt; by distance it is 1.25 s and 5 px). A
   *  `blend` given to setLock / clearLock is used as it is. */
  LOCK_BLEND_TIME: 0.6,
  /** px/s, the mean speed of that pan (its fastest step is 1.5 times this) */
  LOCK_PAN_SPEED: 200,
  /** maximum shake offset in px at trauma 1 (the offset is LINEAR in trauma) */
  SHAKE_MAX_X: 6,
  SHAKE_MAX_Y: 4,
  /** rattle frequency of the shake in 1/s (direction reverses at this rate) */
  SHAKE_SPEED: 25,
  /** an addTrauma() of at least this much restarts the rattle at full swing (a new impact) */
  SHAKE_RESTART: 0.1,
  /** trauma lost per second (linear) */
  TRAUMA_DECAY: 2.0,
  /** directional kicks spring back at this rate in 1/s */
  KICK_DECAY: 14,
};
/** the CAMERA_TUNING entries that are px or px/s: createCamera scales these with its view (core/scale.js); times and rates stay */
export const CAMERA_LENGTHS = Object.freeze(['FOCUS_OFFSET_Y', 'LOOKAHEAD_X', 'LOOKAHEAD_SPEED', 'LOOKAHEAD_EASE_PX', 'DEADZONE_X', 'AIR_BAND_Y',
  'FALL_TRACK_SPEED', 'FALL_LOOK_Y', 'LOOK_PAN_Y', 'LOOK_PAN_SPEED', 'FRAME_BOTTOM', 'FRAME_TOP', 'FRAME_SIDE', 'ARRIVE_LOOK_Y', 'ARRIVE_EASE',
  'LOCK_PAN_SPEED', 'SHAKE_MAX_X', 'SHAKE_MAX_Y']);

/**
 * @typedef {Object} CameraTarget
 * @property {number} x            top-left of the target's box, px
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {number} [vx]         px/s
 * @property {number} [vy]
 * @property {boolean} [onGround]
 * @property {boolean} [camAnchored]  grounded / climbing / swimming / wall-sliding / grappling — when true the
 *                                    view re-centres vertically; defaults to onGround
 * @property {number} [camLook]       -1 look up / +1 look down request (held while idle), 0 none
 * @property {boolean} [camHoldLook]  true = this tick's travel must not move or flip the look-ahead (knockback)
 *
 * @typedef {Object} CameraZone        zone records whose type starts with 'camera-' (others are ignored)
 * @property {'camera-lock' | 'camera-offset' | 'camera-vista'} type
 * @property {[number, number, number, number]} rect   trigger area [x, y, w, h] in px: active while the focus is inside
 * @property {[number, number, number, number]} [bounds]  lock: the view is confined to this rect (default: rect).
 *                                                        An axis no larger than the view is fixed on its centre.
 * @property {boolean} [lockX]         lock: confine horizontally (default true)
 * @property {boolean} [lockY]         lock: confine vertically (default true)
 * @property {[number, number]} [offset]   offset: px added to the focus (look further ahead/up/down)
 * @property {[number, number]} [target]   vista: world point the view centres on (default: rect centre)
 * @property {number} [blend]          seconds to blend in/out (default ZONE_BLEND_TIME)
 *
 * @typedef {ReturnType<typeof createCamera>} Camera
 */

/**
 * @param {{ viewW?: number, viewH?: number, seed?: number, tuning?: Partial<typeof CAMERA_TUNING>, unit?: any }} [opts]
 *   viewW / viewH default to the ambient frame; unit: what the tuning's px scale against (default: this view)
 */
export function createCamera(opts = {}) {
  const amb = frameScale();
  const viewW = opts.viewW ?? amb.w;
  const viewH = opts.viewH ?? amb.h;
  const T = { ...scaleTable(CAMERA_TUNING, CAMERA_LENGTHS, opts.unit ?? [viewW, viewH]), ...(opts.tuning || {}) };
  const seed = opts.seed ?? 11;

  // follow state (all in "view centre" coordinates until the end)
  let windowX = 0;        // dead-zone-filtered focus x
  let anchorY = 0;        // platform-snapped focus y
  let lookX = 0;          // current look-ahead
  let lookSide = 0;       // committed look direction: -1 / 0 (none yet) / +1
  let runDir = 0;         // direction of the current stretch of travel
  let runPx = 0;          // px travelled in runDir since it last changed
  let runT = 0;           // seconds spent moving in runDir since it last changed
  let lastFx = NaN;       // focus x on the previous tick
  let leadSpeed = 0;      // fastest |vx| seen while travelling the committed way (sizes the lag compensation)
  let fallLook = 0;       // current look-down while falling fast
  let panY = 0;           // manual look pan
  let lookHeld = 0;       // seconds camLook has been held
  let lookDir = 0;
  let baseX = 0, baseY = 0;   // smoothed view top-left before shake
  let shakeT = 0;             // seconds since the current rattle started
  let shakeN = 0;             // rattles started so far (varies the pattern, alternates the first direction)
  let kickX = 0, kickY = 0;
  let fallingFast = false;
  let bx = 0, by = 0, bw = viewW, bh = viewH;     // scene bounds
  /** @type {CameraZone[]} */
  let zones = [];
  /** @type {CameraZone | null} */
  let zone = null;
  let zoneW = 1;                // blend weight toward the current mode (zone or free)
  let zoneBlend = T.ZONE_BLEND_TIME;
  let fromX = 0, fromY = 0;     // target at the moment the mode last changed
  let started = false;
  let tL = 0, tT = 0, tR = 0, tB = 0;       // the target's box on the last update / snap (FRAME)
  let arriveY = 0, arriveHold = 0;          // vertical look-room of an arrival, and the anchored seconds left before it eases out
  let lockOn = false, lockW = 0, lockBlend = T.LOCK_BLEND_TIME;       // arena lock: on / eased weight 0..1
  let lockX0 = 0, lockX1 = 0, lockY0 = 0, lockY1 = 0, lockHasY = false;
  let lockMeasure = false;      // the blend time of the lock change in progress is still to be sized to its distance
  let freeX = 0, freeY = 0;     // resolve(): the view before the arena lock is applied
  let lockFromX = 0, lockFromY = 0;   // the view when the lock was set: where its ease-in starts

  /** FRAME: the view x / y nearest to the one asked that keeps the target inside the margins. */
  const frameX = (/** @type {number} */ x) => {
    const lo = tR + T.FRAME_SIDE - viewW, hi = tL - T.FRAME_SIDE;
    return lo > hi ? (lo + hi) / 2 : x < lo ? lo : x > hi ? hi : x;
  };
  const frameY = (/** @type {number} */ y) => {
    const lo = tB + T.FRAME_BOTTOM - viewH, hi = tT - T.FRAME_TOP;
    return lo > hi ? (lo + hi) / 2 : y < lo ? lo : y > hi ? hi : y;
  };

  /** Clamp a view top-left to a rect; an axis smaller than the view is centred. */
  const clampX = (/** @type {number} */ x, /** @type {number} */ rx, /** @type {number} */ rw) =>
    (rw <= viewW ? rx + (rw - viewW) / 2 : clamp(x, rx, rx + rw - viewW));
  const clampY = (/** @type {number} */ y, /** @type {number} */ ry, /** @type {number} */ rh) =>
    (rh <= viewH ? ry + (rh - viewH) / 2 : clamp(y, ry, ry + rh - viewH));

  /** @param {number} fx @param {number} fy @returns {CameraZone | null} */
  function zoneAt(fx, fy) {
    for (let i = 0; i < zones.length; i++) {
      const r = zones[i].rect;
      if (fx >= r[0] && fx < r[0] + r[2] && fy >= r[1] && fy < r[1] + r[3]) return zones[i];
    }
    return null;
  }

  /**
   * Rattle signal in [-1, 1]: lattice points at integer `u` alternate in sign with magnitude 0.6..1
   * (exactly 1 at u = 0, the moment of impact), smoothstep in between.
   * @param {number} u @param {number} salt
   */
  function rattle(u, salt) {
    const i = Math.floor(u);
    let f = u - i;
    f = f * f * (3 - 2 * f);
    const a = (i & 1 ? -1 : 1) * (i === 0 ? 1 : 0.6 + 0.4 * hash1(i, salt));
    const b = (i & 1 ? 1 : -1) * (i === -1 ? 1 : 0.6 + 0.4 * hash1(i + 1, salt));
    return a + (b - a) * f;
  }

  // scratch for resolve()
  let outX = 0, outY = 0;

  /** Where the view's top-left wants to be under the current mode (zone or free follow). */
  function resolve() {
    let cx = windowX + lookX;
    let cy = anchorY + fallLook + panY + arriveY;
    if (zone) {
      if (zone.type === 'camera-offset' && zone.offset) { cx += zone.offset[0]; cy += zone.offset[1]; }
      else if (zone.type === 'camera-vista') {
        const r = zone.rect;
        cx = zone.target ? zone.target[0] : r[0] + r[2] / 2;
        cy = zone.target ? zone.target[1] : r[1] + r[3] / 2;
      }
    }
    let x = frameX(cx - viewW / 2), y = frameY(cy - viewH / 2);
    if (zone && zone.type === 'camera-lock') {
      const b = zone.bounds || zone.rect;
      if (zone.lockX !== false) x = clampX(x, b[0], b[2]);
      if (zone.lockY !== false) y = clampY(y, b[1], b[3]);
    }
    freeX = x; freeY = y;
    if (lockW > 0) {                                  // arena lock, eased by its own weight
      const e = lockW * lockW * (3 - 2 * lockW);
      const lx = clampX(x, lockX0, lockX1 - lockX0);
      // easing IN: from where the view stood when the lock was set, whatever the free follow does meanwhile (so a
      // zone still blending out cannot swing the view the wrong way first); easing OUT: back to the follow
      x = lockOn ? lockFromX + (lx - lockFromX) * e : x + (lx - x) * e;
      if (lockHasY) { const ly = clampY(y, lockY0, lockY1 - lockY0); y = lockOn ? lockFromY + (ly - lockFromY) * e : y + (ly - y) * e; }
    }
    outX = clampX(x, bx, bw);
    outY = clampY(y, by, bh);
  }

  const cam = {
    /** FLOAT top-left of the view in world px: the smoothed base, clamped to the bounds, WITHOUT shake. */
    x: 0, y: 0,
    /** output of the previous update, for render interpolation on >60 Hz displays */
    prevX: 0, prevY: 0,
    /** screen shake + kick in px at internal resolution: a screen-space shift for the present pass
     *  (renderer.setScreenShake). Never clamped by the bounds. 0 while shakeEnabled is false. */
    shakeX: 0, shakeY: 0,
    viewW, viewH,
    /** 0..1; shake amplitude is LINEAR in trauma: trauma × (SHAKE_MAX_X, SHAKE_MAX_Y) */
    trauma: 0,
    /** accessibility toggle: false disables shake and kicks */
    shakeEnabled: true,
    tuning: T,

    /** View centre in world px. */
    get cx() { return cam.x + viewW / 2; },
    get cy() { return cam.y + viewH / 2; },
    /** Same as x / y: the smoothed view top-left without shake. */
    get baseX() { return baseX; },
    get baseY() { return baseY; },
    /** Current look-ahead offset in px and the committed look direction (-1 / 0 / +1), for debug overlays. */
    get lookX() { return lookX; },
    get lookSide() { return lookSide; },
    /** The zone currently steering the camera, if any. */
    get zone() { return zone; },
    /** Arena lock set with setLock(): on / off, and its eased weight 0..1 (1 = the view is fully confined). */
    get locked() { return lockOn; },
    get lockWeight() { return lockW; },
    /** Vertical look-room of the arrival in progress, px (0 once it has eased out). */
    get arriveLook() { return arriveY; },
    /** Current dead-zone window rect in world px [x, y, w, h] (debug drawing). */
    get window() { return [windowX - T.DEADZONE_X / 2, anchorY - T.AIR_BAND_Y, T.DEADZONE_X, T.AIR_BAND_Y * 2]; },

    /**
     * Set the world rect the view must stay inside.
     * @param {number} x @param {number} y @param {number} w @param {number} h
     */
    setBounds(x, y, w, h) { bx = x; by = y; bw = w; bh = h; },

    /** @param {CameraZone[] | null | undefined} list */
    setZones(list) {
      zones = (list || []).filter((z) => z && typeof z.type === 'string' && z.type.startsWith('camera-') && z.rect);
      zone = null;
    },

    /**
     * New scene: bounds = (0, 0, pxW, pxH), zones = its camera zones (`zones` or `def.zones`); drops the lock.
     * @param {{ pxW: number, pxH: number, zones?: any[], def?: { zones?: any[] } }} scene
     */
    setScene(scene) {
      cam.setBounds(0, 0, scene.pxW, scene.pxH);
      cam.setZones(scene.zones ?? (scene.def && scene.def.zones) ?? null);
      lockOn = false; lockW = 0; lockMeasure = false; // an arena lock belongs to the scene it was set in
      arriveY = 0; arriveHold = 0;
    },

    /** Alias of setScene. @param {{ pxW: number, pxH: number, zones?: any[], def?: { zones?: any[] } }} scene */
    setRoom(scene) { cam.setScene(scene); },

    /**
     * Arena lock: confine the view to world x in [x0, x1] (its left edge >= x0, its right edge <= x1; a
     * span narrower than the view is centred), eased in over `blend` seconds (default LOCK_BLEND_TIME). With
     * y0 / y1 the view is confined vertically as well. The scene bounds still clamp; a camera zone keeps
     * working inside the lock. The target is NOT kept in frame outside the span: seal the doors.
     * @param {number} x0 @param {number} x1
     * @param {{ y0?: number, y1?: number, blend?: number }} [opts]
     */
    setLock(x0, x1, opts) {
      const nx0 = Math.min(x0, x1), nx1 = Math.max(x0, x1);
      const hasY = !!opts && typeof opts.y0 === 'number' && typeof opts.y1 === 'number';
      const ny0 = hasY && opts ? Math.min(/** @type {number} */ (opts.y0), /** @type {number} */ (opts.y1)) : 0;
      const ny1 = hasY && opts ? Math.max(/** @type {number} */ (opts.y0), /** @type {number} */ (opts.y1)) : 0;
      // the lock that is already on, asked for again: nothing restarts (a caller may repeat it every tick)
      if (lockOn && nx0 === lockX0 && nx1 === lockX1 && hasY === lockHasY && (!hasY || (ny0 === lockY0 && ny1 === lockY1))) return;
      lockX0 = nx0; lockX1 = nx1; lockHasY = hasY; lockY0 = ny0; lockY1 = ny1;
      lockBlend = opts && typeof opts.blend === 'number' ? Math.max(0, opts.blend) : T.LOCK_BLEND_TIME;
      lockMeasure = !(opts && typeof opts.blend === 'number');      // no blend given: sized to the distance on the next update
      lockFromX = baseX; lockFromY = baseY;                          // the ease-in starts from the view as it stands
      lockW = 0;
      lockOn = true;
      if (!started || lockBlend <= 0) lockW = 1;
    },

    /**
     * End the arena lock: the view eases back to the free follow over `blend` seconds (default: LOCK_BLEND_TIME,
     * or distance / LOCK_PAN_SPEED when the follow is further away than that). Safe to call when no lock is set.
     * @param {{ blend?: number }} [opts]
     */
    clearLock(opts) {
      if (opts && typeof opts.blend === 'number') { lockBlend = Math.max(0, opts.blend); lockMeasure = false; }
      else if (lockOn) { lockBlend = T.LOCK_BLEND_TIME; lockMeasure = true; }
      lockOn = false;
      if (!started || lockBlend <= 0) lockW = 0;
    },

    /**
     * Add screen-shake trauma (hit 0.15, kill 0.3, hurt 0.5, boss 0.7-1.0).
     * @param {number} amount
     */
    addTrauma(amount) {
      if (!(amount > 0)) return;
      // a new impact restarts the rattle at full swing, first in the direction opposite to the last one
      if (cam.trauma <= 0 || amount >= T.SHAKE_RESTART) { shakeT = 0; shakeN++; }
      cam.trauma = clamp(cam.trauma + amount, 0, 1);
    },

    /**
     * One-off directional nudge in px that springs back (opposite to a hit; +y dip on a hard landing).
     * @param {number} dx @param {number} dy
     */
    kick(dx, dy) { kickX += dx; kickY += dy; },

    /**
     * Jump straight to where the camera wants to be for this target (teleport, scene change).
     * @param {CameraTarget} t
     * @param {{ dirX?: number, dirY?: number } | null} [hint]   ARRIVAL: direction of travel (-1 / 0 / +1 each;
     *        dirY +1 = downward). Default: `t.camArrive` when the target carries one (it is then cleared).
     */
    snap(t, hint) {
      windowX = t.x + t.w / 2;
      anchorY = t.y + t.h / 2 + T.FOCUS_OFFSET_Y;
      tL = t.x; tT = t.y; tR = t.x + t.w; tB = t.y + t.h;
      lookX = 0; fallLook = 0; panY = 0; lookHeld = 0; lookDir = 0;
      lookSide = 0; runDir = 0; runPx = 0; runT = 0; lastFx = windowX; leadSpeed = 0;
      arriveY = 0; arriveHold = 0;
      // ARRIVAL: look-room in the direction of travel (explicit hint, or the one the target carries after a scene change)
      const h = hint || /** @type {any} */ (t).camArrive;
      if (h) {
        if (h.dirX > 0 || h.dirX < 0) { lookSide = h.dirX > 0 ? 1 : -1; lookX = lookSide * (T.LOOKAHEAD_X + T.DEADZONE_X / 2); }
        if (h.dirY > 0 || h.dirY < 0) { arriveY = (h.dirY > 0 ? 1 : -1) * T.ARRIVE_LOOK_Y; arriveHold = T.ARRIVE_HOLD; }
        if (/** @type {any} */ (t).camArrive === h) /** @type {any} */ (t).camArrive = null;      // used up
      }
      if (lockOn) lockW = 1;
      zone = zoneAt(windowX, anchorY);
      zoneW = 1;
      resolve();
      baseX = fromX = outX;
      baseY = fromY = outY;
      kickX = kickY = 0;
      cam.x = cam.prevX = baseX;
      cam.y = cam.prevY = baseY;
      cam.shakeX = cam.shakeY = 0;
      started = true;
    },

    /**
     * PLACE the camera: its view's top-left at (x, y), now, with no easing (a still, a cut, a film shot, a test).
     * Setting cam.x alone does nothing lasting: the next update() eases from the camera's own state, and the frame
     * interpolates from prevX. This sets the position, the previous position and the follow state together, clamped
     * to the scene bounds (zones and framing are not applied: the place is yours). It stays here until update(dt,
     * target) is called: the follow then takes over from this place (prevX is this place, so nothing interpolates
     * from where the camera was before). For "centre on this point" use placeCentre(cx, cy).
     * @param {number} x @param {number} y
     */
    place(x, y) {
      windowX = x + viewW / 2; anchorY = y + viewH / 2;
      lookX = 0; fallLook = 0; panY = 0; lookHeld = 0; lookDir = 0;
      lookSide = 0; runDir = 0; runPx = 0; runT = 0; lastFx = windowX; leadSpeed = 0;
      arriveY = 0; arriveHold = 0;
      zone = null; zoneW = 1;
      baseX = fromX = outX = clampX(x, bx, bw); baseY = fromY = outY = clampY(y, by, bh);
      kickX = kickY = 0;
      cam.x = cam.prevX = baseX; cam.y = cam.prevY = baseY;
      cam.shakeX = cam.shakeY = 0;
      started = true;
      return cam;
    },
    /** place() by the view's centre. @param {number} cx @param {number} cy */
    placeCentre(cx, cy) { return cam.place(cx - viewW / 2, cy - viewH / 2); },

    /**
     * Advance one tick.
     * @param {number} dt @param {CameraTarget} t
     */
    update(dt, t) {
      if (!started) cam.snap(t);
      cam.prevX = cam.x;
      cam.prevY = cam.y;
      const vx = t.vx || 0, vy = t.vy || 0;
      const fx = t.x + t.w / 2;
      const fy = t.y + t.h / 2 + T.FOCUS_OFFSET_Y;
      tL = t.x; tT = t.y; tR = t.x + t.w; tB = t.y + t.h;

      // X: dead-zone window — the view does not scroll until the target pushes one of its edges
      const half = T.DEADZONE_X / 2;
      if (fx > windowX + half) windowX = fx - half;
      else if (fx < windowX - half) windowX = fx + half;

      // look-ahead: commit to a direction only after DEADZONE_X px (or LOOKAHEAD_FLIP_TIME s) of travel
      // that way; slide toward the goal only while travelling in the committed direction; hold otherwise
      let dx = fx - lastFx;
      lastFx = fx;
      if (dx !== dx || Math.abs(dx) > 32 || t.camHoldLook) dx = 0;      // first tick / teleport / knockback
      const d = dx > 0 ? 1 : dx < 0 ? -1 : 0;
      if (d !== 0) {
        if (d !== runDir) { runDir = d; runPx = 0; runT = 0; }
        runPx += dx * d;
        runT += dt;
        if (runDir !== lookSide && (runPx >= T.DEADZONE_X || runT >= T.LOOKAHEAD_FLIP_TIME - 1e-6)) { lookSide = runDir; leadSpeed = 0; }
        if (d === lookSide) {
          // goal: the view centre LOOKAHEAD_X px ahead of the target itself — the window trails the
          // target by half the dead zone and the smoothing by speed × (1 - a) / a, so add both back.
          // The speed used is the fastest seen this way (not the current one: the goal must not
          // breathe with every acceleration, or quick turns would sway the view again)
          const a = damp(T.K_X, dt);
          leadSpeed = Math.max(leadSpeed, Math.min(Math.abs(vx), 200));
          const lag = leadSpeed * dt * (1 - a) / a;
          const goal = lookSide * (T.LOOKAHEAD_X + half + lag);
          const rest = Math.abs(goal - lookX);
          const full = T.LOOKAHEAD_SPEED * dt;
          const step = rest >= T.LOOKAHEAD_EASE_PX ? full : Math.max(full * 0.12, full * rest / T.LOOKAHEAD_EASE_PX);
          lookX = approach(lookX, goal, step);
        }
      }

      // Y: re-centre only when anchored; in the air hold until the band is left or the fall is fast
      const anchored = t.camAnchored !== undefined ? t.camAnchored : !!t.onGround;
      // "falling fast" only counts once the target is below where it last stood: the tail of an
      // ordinary jump (which also exceeds the speed) must not make the view dip
      fallingFast = !anchored && vy > T.FALL_TRACK_SPEED && fy > anchorY;
      if (anchored || fallingFast) anchorY = fy;
      else if (fy < anchorY - T.AIR_BAND_Y) anchorY = fy + T.AIR_BAND_Y;
      else if (fy > anchorY + T.AIR_BAND_Y) anchorY = fy - T.AIR_BAND_Y;
      fallLook = approach(fallLook, fallingFast ? T.FALL_LOOK_Y : 0, 120 * dt);
      // ARRIVAL look-room holds while the target is still travelling, then eases out once it has stood a moment
      if (arriveY !== 0) {
        if (anchored && arriveHold > 0) arriveHold -= dt;
        if (arriveHold <= 0) arriveY = approach(arriveY, 0, T.ARRIVE_EASE * dt);
      }
      if (lockMeasure) {
        // a lock (or its release) that has far to carry the view takes longer: distance / LOCK_PAN_SPEED
        lockMeasure = false;
        resolve();
        const sx = lockOn ? lockFromX : freeX, sy = lockOn ? lockFromY : freeY;      // where this ease starts or ends
        let far = Math.abs(clampX(freeX, lockX0, lockX1 - lockX0) - sx);
        if (lockHasY) far = Math.max(far, Math.abs(clampY(freeY, lockY0, lockY1 - lockY0) - sy));
        if (T.LOCK_PAN_SPEED > 0 && far / T.LOCK_PAN_SPEED > lockBlend) lockBlend = far / T.LOCK_PAN_SPEED;
      }
      if (lockOn ? lockW < 1 : lockW > 0) lockW = lockBlend > 0 ? approach(lockW, lockOn ? 1 : 0, dt / lockBlend) : lockOn ? 1 : 0;

      // manual look: hold up/down while idle
      const want = t.camLook || 0;
      if (want !== 0 && want === lookDir) lookHeld += dt;
      else { lookHeld = 0; lookDir = want; }
      panY = approach(panY, lookHeld >= T.LOOK_HOLD_TIME ? want * T.LOOK_PAN_Y : 0, T.LOOK_PAN_SPEED * dt);

      // zones: blend from wherever the target was when the mode changed
      const z = zoneAt(fx, fy);
      if (z !== zone) {
        resolve();
        const e0 = zoneW * zoneW * (3 - 2 * zoneW);
        fromX += (outX - fromX) * e0;
        fromY += (outY - fromY) * e0;
        zoneBlend = (z && z.blend !== undefined ? z.blend : zone && zone.blend !== undefined ? zone.blend : T.ZONE_BLEND_TIME);
        zone = z;
        zoneW = zoneBlend > 0 ? 0 : 1;
      }
      if (zoneW < 1) zoneW = Math.min(1, zoneW + dt / zoneBlend);
      resolve();
      const e = zoneW * zoneW * (3 - 2 * zoneW);
      let tx = fromX + (outX - fromX) * e;
      let ty = fromY + (outY - fromY) * e;
      // FRAME also holds in the middle of a blend (a lock is the one thing that may let the target near an edge)
      if (zoneW < 1 && lockW <= 0 && !(zone && zone.type === 'camera-lock')) {
        tx = clampX(frameX(tx), bx, bw);
        ty = clampY(frameY(ty), by, bh);
      }

      // smoothing + clamp
      baseX += (tx - baseX) * damp(T.K_X, dt);
      baseY += (ty - baseY) * damp(fallingFast ? T.K_FALL : T.K_Y, dt);
      // the smoothing closes on its target without ever landing on it: within SETTLE px it is there. Without this a
      // camera at the upper clamp rests at pxW − viewW − 1e-13, which floors to one px short of the scene's end (the
      // lower clamp floors to itself), and a body at rest scrolls the view by fractions of a px for seconds
      if (tx - baseX < SETTLE && baseX - tx < SETTLE) baseX = tx;
      if (ty - baseY < SETTLE && baseY - ty < SETTLE) baseY = ty;
      baseX = clampX(baseX, bx, bw);
      baseY = clampY(baseY, by, bh);

      cam.shake(dt);
    },

    /**
     * Shake/kick only (also what update() ends with). Call this instead of update() during
     * hitstop so the world holds still but the impact still rattles the view.
     * @param {number} dt
     */
    shake(dt) {
      let sx = 0, sy = 0;
      if (cam.trauma > 0) {
        // linear in trauma; X starts at full swing on the impact tick, Y runs a quarter turn behind it
        const u = shakeT * T.SHAKE_SPEED;
        const flip = shakeN & 1 ? -1 : 1;
        sx = T.SHAKE_MAX_X * cam.trauma * flip * rattle(u, seed + shakeN * 7);
        sy = T.SHAKE_MAX_Y * cam.trauma * rattle(u - 0.5, seed + 57 + shakeN * 13);
        cam.trauma = Math.max(0, cam.trauma - T.TRAUMA_DECAY * dt);
      }
      shakeT += dt;
      const k = damp(T.KICK_DECAY, dt);
      kickX -= kickX * k;
      kickY -= kickY * k;
      if (Math.abs(kickX) < 0.05) kickX = 0;
      if (Math.abs(kickY) < 0.05) kickY = 0;
      if (!cam.shakeEnabled) { sx = sy = 0; }
      else { sx += kickX; sy += kickY; }
      // the view itself stays the clamped base; the shake is a separate screen-space shift
      cam.x = baseX;
      cam.y = baseY;
      cam.shakeX = sx;
      cam.shakeY = sy;
    },

    /**
     * Interpolated position between the last two ticks (alpha from the loop), for smooth
     * scrolling on displays faster than the simulation.
     * @param {number} alpha @param {{ x: number, y: number }} out
     */
    interp(alpha, out) {
      out.x = cam.prevX + (cam.x - cam.prevX) * alpha;
      out.y = cam.prevY + (cam.y - cam.prevY) * alpha;
      return out;
    },

    /**
     * Is a world rect (plus margin) inside the view? Cull entities with this.
     * @param {number} x @param {number} y @param {number} w @param {number} h @param {number} [margin]
     */
    sees(x, y, w, h, margin = 16) {
      return x + w > cam.x - margin && x < cam.x + viewW + margin && y + h > cam.y - margin && y < cam.y + viewH + margin;
    },
  };
  return cam;
}

/**
 * @typedef {Object} CameraKey
 * @property {number} t        seconds
 * @property {number} x        view top-left, world px
 * @property {number} y
 * @property {(t: number) => number} [ease]   easing INTO this key from the previous one (default smoothstep)
 */

/**
 * Keyframed camera for films, loops and stills: `cam.at(t)` sets cam.x / cam.y; pass `cam` to renderer.begin().
 * Positions are floats (the renderer floors); hold a key by repeating it. Before the first key / after the
 * last the camera holds. Add shake yourself via cam.shakeX/Y if wanted (screen-space, like createCamera).
 * @param {CameraKey[]} keys   sorted by t
 */
export function createPathCamera(keys) {
  const K = [...keys].sort((a, b) => a.t - b.t);
  const smooth = (/** @type {number} */ u) => u * u * (3 - 2 * u);
  const cam = {
    x: K.length ? K[0].x : 0,
    y: K.length ? K[0].y : 0,
    prevX: 0, prevY: 0, shakeX: 0, shakeY: 0,
    keys: K,
    /** duration (last key time) */
    get duration() { return K.length ? K[K.length - 1].t : 0; },
    /** Put it at (x, y) with no easing and no interpolation from where it was. @param {number} x @param {number} y */
    place(x, y) { cam.x = cam.prevX = x; cam.y = cam.prevY = y; return cam; },
    /** @param {number} t seconds @returns {{ x: number, y: number }} */
    at(t) {
      cam.prevX = cam.x; cam.prevY = cam.y;
      if (!K.length) return cam;
      if (t <= K[0].t) { cam.x = K[0].x; cam.y = K[0].y; return cam; }
      for (let i = 1; i < K.length; i++) {
        if (t <= K[i].t) {
          const a = K[i - 1], b = K[i];
          const span = b.t - a.t;
          const u = span > 0 ? (t - a.t) / span : 1;
          const e = (b.ease ?? smooth)(u);
          cam.x = a.x + (b.x - a.x) * e;
          cam.y = a.y + (b.y - a.y) * e;
          return cam;
        }
      }
      const z = K[K.length - 1];
      cam.x = z.x; cam.y = z.y;
      return cam;
    },
  };
  return cam;
}

// ---- layer-anchored drawing and looping pans --------------------------------------------------------------------
//
// A baked layer of parallax p draws its layer px L at screen px L − floor(cam · p); the Batch and the fx draw in WORLD
// px (screen px + floor(cam)). So per-frame things that belong to a background layer (a light that blinks on a far
// building, a cart on a far road, smoke over a far chimney) are drawn at
//   world = L − floor(cam · p) + floor(cam)          liveFromLayer()
// with the frame's camera (r.camera, set by r.begin): they then sit on their layer px exactly, at any camera, and scroll
// with that layer. Give them that layer's z (batch styleZ / fx z) so nearer layers hide them. ctx.fromLayer at bake
// time is a different mapping (the camera centred on the point); use it only to place baked art.

/**
 * Layer px → the world px to draw at THIS frame so it lands on that layer px. No allocation: writes `out`.
 * @template {{ x: number, y: number }} O
 * @param {O} out @param {number} lx @param {number} ly layer px
 * @param {number | ArrayLike<number>} parallax the layer's parallax (number, or [px, py])
 * @param {{ x: number, y: number }} camera the frame's camera (r.camera: float top-left of the view)
 * @returns {O}
 */
export function liveFromLayer(out, lx, ly, parallax, camera) {
  const px = typeof parallax === 'number' ? parallax : parallax[0], py = typeof parallax === 'number' ? parallax : parallax[1];
  out.x = lx - Math.floor(camera.x * px) + Math.floor(camera.x);
  out.y = ly - Math.floor(camera.y * py) + Math.floor(camera.y);
  return out;
}

/**
 * World px → the layer px under it THIS frame (the inverse of liveFromLayer). No allocation: writes `out`.
 * @template {{ x: number, y: number }} O
 * @param {O} out @param {number} wx @param {number} wy @param {number | ArrayLike<number>} parallax
 * @param {{ x: number, y: number }} camera
 * @returns {O}
 */
export function liveToLayer(out, wx, wy, parallax, camera) {
  const px = typeof parallax === 'number' ? parallax : parallax[0], py = typeof parallax === 'number' ? parallax : parallax[1];
  out.x = wx + Math.floor(camera.x * px) - Math.floor(camera.x);
  out.y = wy + Math.floor(camera.y * py) - Math.floor(camera.y);
  return out;
}

/**
 * The copy of a repeating thing (period px apart) nearest to `ref`: x + k·period. Actors and fx on a layer that
 * repeats (tileLayer) are drawn at wrapNear(x, cameraCentreOnThatLayer, period) so they stay with the view.
 * @param {number} x @param {number} ref @param {number} period
 */
export function wrapNear(x, ref, period) {
  if (!(period > 0)) return x;
  return x + Math.round((ref - x) / period) * period;
}

/**
 * A camera that travels `dx` (and `dy`) px per loop of T s at constant speed and jumps back at the seam, for a
 * seamless loop that scrolls one way. Seamless only when every layer repeats with period p·dx (tileLayer), so p·dx
 * must be a whole number for every parallax p (p 0 never moves). Throws, naming the nearest distance that works,
 * unless `snap` is set (then `dx` / `dy` are raised to it).
 *   const pan = loopPan({ T: 12, dx: 640, parallax: [0.25, 0.5, 0.75, 1] });
 *   camera.interp = (a, out) => pan.at(clockSeconds, out);  ·  bake size [W + pan.dx, H]  ·  tileLayer(L, pan.period(p))
 * @param {{ T: number, dx: number, dy?: number, x0?: number, y0?: number, parallax: ArrayLike<number>, snap?: boolean }} o
 */
export function loopPan(o) {
  const T = +o.T, par = Array.from(o.parallax), x0 = o.x0 ?? 0, y0 = o.y0 ?? 0;
  const whole = (/** @type {number} */ v) => Math.abs(v - Math.round(v)) < 1e-6;
  const fits = (/** @type {number} */ d) => par.every((p) => whole(p * d));
  const fix = (/** @type {number} */ d, /** @type {string} */ axis) => {
    if (!d || fits(d)) return d;
    let n = Math.ceil(d);
    while (!fits(n) && n < d * 4 + 4096) n++;
    if (!fits(n)) throw new Error(`loopPan: no ${axis} distance near ${d} makes p·${axis} whole for parallax ${par.join(', ')}`);
    if (o.snap) return n;
    throw new Error(`loopPan: p·${axis} must be a whole number of px for every parallax (${par.join(', ')}); ${axis} ${d} → use ${n} (or snap: true)`);
  };
  if (!(T > 0)) throw new Error('loopPan: T must be > 0');
  const dx = fix(+o.dx || 0, 'dx'), dy = fix(+(o.dy ?? 0) || 0, 'dy');
  return {
    T, dx, dy, x0, y0,
    /** the period (px) a layer of parallax p must repeat with along x (y with axis 'y') @param {number} p @param {'x'|'y'} [axis] */
    period: (p, axis = 'x') => Math.round(p * (axis === 'y' ? dy : dx)),
    /**
     * A span for a sheet of parallax p wrapped round the view (phys/particles.js wrapSpan): the smallest divisor of
     * p·dx that is ≥ view + 2·margin (the sheet then lines up at the seam by itself), else view + 2·margin (then add
     * drift(p, span) · t / T to every particle's sheet position).
     * @param {number} p @param {number} view @param {number} [margin]
     */
    span(p, view, margin = 16) {
      const P = Math.round(p * dx), need = view + 2 * margin;
      for (let k = Math.floor(P / need); k >= 1; k--) if (P % k === 0) return P / k;
      return need;
    },
    /** px a sheet of parallax p and this span must drift per loop to line up at the seam (0 when span divides p·dx)
     *  @param {number} p @param {number} span */
    drift: (p, span) => { const P = Math.round(p * dx); return span > 0 ? ((P % span) + span) % span : 0; },
    /** camera at time t (wraps at T) into `out` @template {{ x: number, y: number }} O @param {number} t @param {O} out @returns {O} */
    at(t, out) {
      const u = (t - Math.floor(t / T) * T) / T;
      out.x = x0 + dx * u; out.y = y0 + dy * u;
      return out;
    },
  };
}
