// Answers a probe from the state that a host lifecycle hook last published.
// Use it only when the launch policy opted in to lifecycle verification: the
// host is not asked again, so a model change that the host never reported to
// its hook stays invisible until the next hook event.
import { capabilities, readState, sameModel, stateRoot, type ModelState } from "./model-state.ts";
import type { ProbeRequest, ProbeResult } from "./live.ts";

export function probeLifecycle(request: ProbeRequest, root = stateRoot(), now = Date.now()): ProbeResult {
  const { owner } = request;
  if (!capabilities(owner.agent, owner.version).lifecycleProbe) throw new Error(`Lifecycle probe is unsupported for ${owner.agent}`);
  let recorded: ModelState;
  try { recorded = readState(owner, root, now, Infinity); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new Error(`No lifecycle evidence for this ${owner.agent} activation: the session ended, or its lifecycle hook is not installed`);
    throw error;
  }
  if (request.expectedRevision !== undefined && request.expectedRevision !== recorded.revision) throw new Error("Session model selection changed");
  // The hook removes the record at SessionEnd and on a restart, so a readable
  // record names the activation's latest reported model as of this probe.
  const state: ModelState = { ...recorded, observed: { ...recorded.observed }, capturedAt: now };
  if (!request.selection) return { state };
  const requested = { ...request.selection };
  const candidate = { model: requested.model, provider: requested.provider ?? state.observed.provider };
  // Without a native registry, only the active model resolves.
  if (!sameModel(candidate, state.observed)) throw new Error(`Lifecycle evidence resolves only the active ${owner.agent} model`);
  return { state, requested, resolved: { ...state.observed } };
}
