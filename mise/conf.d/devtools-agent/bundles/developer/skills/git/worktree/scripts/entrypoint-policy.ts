import { isDeepStrictEqual } from "node:util";
import { realpath } from "node:fs/promises";
import { isAbsolute } from "node:path";
import type { Exec, SharedAgentContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { resolveSharedContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { probeRuntime } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/live";
import type { ModelState, SessionIdentity } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/model-state";
import { inspectPolicy, type PolicyInspection, type PolicyPhase, type ResolvedPhasePolicy } from "./policy";

export interface PhaseConfirmation {
  repository: string;
  routes: unknown;
  config: PolicyInspection["config"];
  policy: ResolvedPhasePolicy;
  caller: SessionIdentity;
  revision: number;
  model: ModelState["observed"];
}

export function phaseConfirmation(context: SharedAgentContext, policy: PolicyInspection, phase: PolicyPhase, state: ModelState): PhaseConfirmation {
  const { agent, version, session, instance } = state;
  return {
    repository: context.repositoryRoot,
    routes: { alignmentRoot: context.alignmentRoot, routes: context.routes, layout: context.layout ?? null, candidateSharedRoot: context.candidateSharedRoot ?? null },
    config: policy.config,
    policy: policy.phases.find(row => row.phase === phase)!,
    caller: { agent, version, session, instance }, revision: state.revision, model: state.observed,
  };
}
export async function resolveCoordinatorContext(context: SharedAgentContext, exec: Exec): Promise<SharedAgentContext> {
  const inventory = await exec("wt", ["-C", context.repositoryRoot, "--config-set", "list.full=false", "--config-set", "list.summary=false", "list", "--format=json", "--branches"], context.repositoryRoot);
  if (inventory.code) throw new Error("Cannot resolve the surviving context checkout: " + inventory.stdout);
  const value = JSON.parse(inventory.stdout);
  if (value?.schema !== 2 || !Array.isArray(value.items)) throw new Error("Unsupported Worktrunk context inventory");
  const candidates = value.items.filter((row: { worktree?: { main?: boolean; path?: string } }) => row.worktree?.main === true);
  const repository = candidates.length === 1 ? candidates[0].worktree.path : undefined;
  if (typeof repository !== "string" || !isAbsolute(repository)) throw new Error("No unique surviving main context checkout. Open the designated context checkout explicitly.");
  const current = await resolveSharedContext(exec, repository);
  if (!current || current.error || current.slug !== context.slug || current.canonicalOrigin !== context.canonicalOrigin) throw new Error("The surviving context checkout has a different project identity");
  const common = await Promise.all([context.repositoryRoot, current.repositoryRoot].map(async path => {
    const result = await exec("git", ["-C", path, "rev-parse", "--path-format=absolute", "--git-common-dir"], path);
    if (result.code) throw new Error("Cannot verify context checkout Git identity: " + result.stdout);
    return realpath(result.stdout.trim());
  }));
  if (common[0] !== common[1]) throw new Error("Context checkout belongs to a different Git repository");
  return current;
}

export async function preparePhaseConfirmation(context: SharedAgentContext, exec: Exec, phase: PolicyPhase, state: ModelState): Promise<PhaseConfirmation> {
  context = await resolveCoordinatorContext(context, exec);
  const live = await probeRuntime({ owner: state, expectedRevision: state.revision });
  const policy = await inspectPolicy(context.repositoryRoot, state.agent, exec, {
    model: live.state.observed.model, ...(live.state.observed.provider ? { provider: live.state.observed.provider } : {}),
  });
  return phaseConfirmation(context, policy, phase, live.state);
}

export async function validatePhaseConfirmation(confirmed: PhaseConfirmation, repository: string, policy: PolicyInspection, phase: PolicyPhase, state: ModelState, exec: Exec): Promise<void> {
  const context = await resolveSharedContext(exec, repository);
  if (!context || context.error || !isDeepStrictEqual(confirmed, phaseConfirmation(context, policy, phase, state))) {
    throw new Error("Explorer policy, routes or model selection changed. Reopen the explorer and confirm again.");
  }
}
