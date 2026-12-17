#!/usr/bin/env -S mise x -- bun --install=fallback
import { writeFile } from "node:fs/promises";
import { Crust } from "@crustjs/core@^0.0.19";
import { helpPlugin } from "@crustjs/plugins@^0.1.2";
import { currentSubagentDepth, sessionMetadata } from "../../../../agent-core/skills/muxer-subagents/scripts/session-context";
import { probeRuntime } from "../../../../agent-core/skills/muxer-subagents/scripts/runtime/live";
import { readCheck, preflightSelection, type LaunchSelection } from "../../../../agent-core/skills/muxer-subagents/scripts/runtime/selection";
import { sameModel, type SessionIdentity } from "../../../../agent-core/skills/muxer-subagents/scripts/runtime/model-state";
import { inspectPolicy } from "../../../../developer/skills/git/worktree/scripts/policy";
import type { Exec } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib";

export async function prepareReview(repository: string, owner: SessionIdentity, local: boolean, exec: Exec): Promise<LaunchSelection> {
  const depth = currentSubagentDepth();
  if (depth < 0 || depth >= 2) throw new Error("Nested review is unsupported at this session depth. Preserve the source; do not use default-model reviewers.");
  const { runId, role } = sessionMetadata();
  let revision: number | undefined;
  if (role === "child") {
    if (!runId) throw new Error("Nested review requires the assigned worker run");
    const release = await readCheck(runId, "released");
    if (release?.status !== "accepted" || !release.state || (["agent", "version", "session", "instance"] as const).some(key => release.state![key] !== owner[key])) {
      throw new Error("Nested review requires the exact released worker activation");
    }
    revision = release.state.revision;
  }
  const caller = await probeRuntime({ owner, expectedRevision: revision });
  let selected: LaunchSelection = {
    requested: "inherit", source: "caller", caller: owner,
    native: { model: caller.state.observed.model, ...(caller.state.observed.provider ? { provider: caller.state.observed.provider } : {}) },
    expected: caller.state.observed, workerVersion: owner.version,
  };
  if (local || role !== "child") {
    const policy = await inspectPolicy(repository, owner.agent, exec, selected.native);
    const review = policy.phases.find(row => row.phase === "review")!;
    if (!review.selection) throw new Error("Review model is unresolved");
    const resolved = await probeRuntime({ owner, selection: review.selection, expectedRevision: caller.state.revision });
    if (!resolved.resolved) throw new Error("Review model has no supported live resolver");
    selected = { ...selected, requested: review.requested, source: review.provenance, native: review.selection, expected: resolved.resolved };
  }
  const checked = await preflightSelection(selected, owner.agent);
  if (checked.callerState.revision !== caller.state.revision || !sameModel(checked.callerState.observed, caller.state.observed)) throw new Error("Review caller selection changed");
  return selected;
}

if (import.meta.main) new Crust("prepare-review").flags({
  repository: { type: "string", required: true }, runtime: { type: "string", required: true },
  output: { type: "string", required: true }, local: { type: "boolean", default: false },
}).run(async ({ flags }) => {
  try {
    const exec: Exec = async (command, args, cwd) => {
      const child = Bun.spawnSync([command, ...args], { cwd, stdout: "pipe", stderr: "pipe" });
      return { code: child.exitCode, stdout: new TextDecoder().decode(child.stdout) };
    };
    const selected = await prepareReview(flags.repository, JSON.parse(flags.runtime), flags.local, exec);
    await writeFile(flags.output, JSON.stringify(selected, null, 2) + "\n", { flag: "wx" });
    console.log(flags.output);
  } catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }
}).use(helpPlugin()).execute();
