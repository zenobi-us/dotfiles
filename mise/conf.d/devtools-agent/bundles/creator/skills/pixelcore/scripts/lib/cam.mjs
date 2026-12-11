// @ts-check
// cam — reading the camera a page reports (state().cam), the same way in every script: round.mjs (the motion cover's
// still sample) and record.mjs (--motion, --game). No imports: round.mjs loads it without the browser harness.

/**
 * The camera of a state() result, as [x, y]. Taken: { x, y } (y optional), a plain number (a side-scroller's camera
 * x: [x, 0]) and an [x, y] array. null: no state or no cam. A string: a cam is there but cannot be read (what it is),
 * so the caller can say so instead of treating the camera as still.
 * This function runs in the page too (camExpr inlines its source): keep it free of outer names and of comments.
 * @param {any} s @returns {[number, number] | string | null}
 */
export function readCam(s) {
  if (!s || s.cam === null || s.cam === undefined) return null;
  const c = s.cam;
  if (typeof c === 'number') return isFinite(c) ? [c, 0] : 'a number that is not finite';
  if (Array.isArray(c)) return c.length && isFinite(c[0]) && c[0] !== null ? [+c[0], isFinite(c[1]) && c[1] !== null ? +c[1] : 0] : 'an array without numbers';
  if (typeof c === 'object') return isFinite(c.x) && c.x !== null && c.x !== undefined ? [+c.x, isFinite(c.y) && c.y !== null && c.y !== undefined ? +c.y : 0] : 'an object without a finite x';
  return 'a ' + typeof c;
}

/** The in-page expression that reads the camera of `h` (the page contract global as an expression). @param {string} h */
export const camExpr = (h) => `(() => { try { return (${readCam.toString()})(${h}.state ? ${h}.state() : null) } catch (e) { return null } })()`;

/**
 * camExpr's result ([x, y], or an { x, y } object) as a camera, and why not when a reported camera is unreadable.
 * @param {any} v @returns {{ cam: { x: number, y: number } | null, why: string }}
 */
export function camOf(v) {
  if (Array.isArray(v) && Number.isFinite(+v[0])) return { cam: { x: +v[0], y: Number.isFinite(+v[1]) ? +v[1] : 0 }, why: '' };
  if (v && typeof v === 'object' && Number.isFinite(+v.x)) return { cam: { x: +v.x, y: Number.isFinite(+v.y) ? +v.y : 0 }, why: '' };
  return { cam: null, why: typeof v === 'string' ? v : '' };
}

/**
 * The in-page expression that reads the actors of this moment: { boxes, states, figs }. boxes: the page's boxes()
 * rows (view px). states: per box name the state its actor is in: the box row's own `state` when the page passes one
 * on, else what the scene's inspect() tells: state().<name>.state or state().actors.<name>.state; for the hero (role 'hero') or a lone actor also
 * state().hero.state, state().hstate or state().state. figs: the page's own lit-frame check of this moment
 * (figures(): exact silhouettes), or null.
 * @param {string} h the page contract global as an expression
 */
export const actorsExpr = (h) => `(() => { try { const x = ${h}, s = x.state ? x.state() : null, bs = (x.boxes ? x.boxes() : []) || [], st = {}; for (const b of bs) { let v = b.state || (s && ((s[b.name] && s[b.name].state) || (s.actors && s.actors[b.name] && s.actors[b.name].state))); if (!v && s && (b.role === 'hero' || bs.length === 1)) v = (s.hero && s.hero.state) || s.hstate || s.state; if (typeof v === 'string' && v) st[b.name] = v; } let figs = null; if (bs.length && typeof x.figures === 'function') { try { figs = x.figures() } catch (e) { figs = null } } return { boxes: bs, states: st, figs } } catch (e) { return { boxes: [], states: {}, figs: null } } })()`;
