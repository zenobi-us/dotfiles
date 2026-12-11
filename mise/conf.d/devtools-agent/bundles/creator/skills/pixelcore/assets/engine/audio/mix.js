// @ts-check
// Deterministic mixing for offline renders.
//
// Chrome adds up the connections into one AudioNode in an order that changes from run to run. With three or more
// sounding connections the float rounding then differs (~1e-8), enough to flip a few 16-bit samples: the same trace
// rendered twice then gives WAVs that are not byte-identical (record.mjs --twice --audio compares them). Two connections always add up
// the same way (a + b = b + a). So on an OfflineAudioContext `plug(src, dest)` sends the 2nd, 3rd, … connection into
// `dest` through a chain of unity GainNodes, each with at most two inputs: (s1 + (s2 + (s3 + …))), a fixed order.
// A live AudioContext connects directly: what you hear needs no bit-exactness, and a chain would only grow.
//
//   plug(osc, voiceGain);  plug(voiceGain, bus);      // instead of osc.connect(voiceGain) …
//
// AudioParam targets (an LFO into a frequency) take one connection each: connect them directly.

/** @type {WeakMap<AudioNode, AudioNode>} per destination: the node with a free input (the chain's open end) */
const open = new WeakMap();

/**
 * True for an OfflineAudioContext (the renders that must be reproducible).
 * @param {BaseAudioContext | null | undefined} ctx
 */
export function isOfflineContext(ctx) {
  return !!ctx && typeof /** @type {any} */ (ctx).startRendering === 'function';
}

/**
 * Connect `src` into `dest`. Offline: through a fan-in chain, so no node ever sums more than two inputs.
 * @param {AudioNode} src @param {AudioNode} dest
 */
export function plug(src, dest) {
  const ctx = dest.context;
  if (!isOfflineContext(ctx)) { src.connect(dest); return; }
  const end = open.get(dest);
  if (!end) { open.set(dest, dest); src.connect(dest); return; }
  const a = ctx.createGain();       // unity gain: the next link of the chain
  a.connect(end);
  src.connect(a);
  open.set(dest, a);
}
