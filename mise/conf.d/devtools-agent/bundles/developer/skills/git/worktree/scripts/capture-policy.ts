#!/usr/bin/env -S mise x -- bun --install=fallback
import { Crust } from "@crustjs/core@^0.0.19";
import { helpPlugin } from "@crustjs/plugins@^0.1.2";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { resolveContextRecord, resolveSharedContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { publishImmutableFile } from "../../../../../agent-core/skills/result-delivery/scripts/delivery";
import { preflightSelection } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/selection";
import type { Agent } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/model-state";
import { inspectPolicy, POLICY_PHASES, type PolicyPhase } from "./policy";
import { artifactMetadata } from "./phase-evidence";

new Crust("capture-worktree-policy").flags({
  repository: { type: "string", required: true },
  id: { type: "string", required: true },
  receipt: { type: "string", required: true },
  phase: { type: "string", required: true },
  agent: { type: "string", required: true },
  selection: { type: "string", required: true },
}).run(async ({ flags }) => {
  try {
    if (![flags.id, flags.receipt].every(value => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value)) || !POLICY_PHASES.includes(flags.phase as PolicyPhase)) throw new Error("Invalid workflow, receipt or phase");
    const execute = async (command: string, args: string[]) => {
      const child = Bun.spawnSync([command, ...args], { stdout: "pipe", stderr: "pipe" });
      return { code: child.exitCode, stdout: new TextDecoder().decode(child.stdout) };
    };
    const { selection, callerState } = await preflightSelection(await Bun.file(flags.selection).json(), flags.agent as Agent);
    const policy = await inspectPolicy(flags.repository, flags.agent, execute, { model: callerState.observed.model, ...(callerState.observed.provider ? { provider: callerState.observed.provider } : {}) });
    const phase = policy.phases.find(row => row.phase === flags.phase)!;
    const target = selection.requested === "inherit" ? selection.expected : selection.native;
    if (!isDeepStrictEqual(phase.requested, selection.requested) || phase.provenance !== selection.source
      || phase.selection?.model !== target.model || phase.selection?.provider !== target.provider) throw new Error("Launch selection differs from resolved phase policy");
    const context = await resolveSharedContext(execute, flags.repository);
    if (!context || context.error) throw new Error(context?.error ?? "Cannot resolve publication repository");
    const workflow = await resolveContextRecord(context, { kind: "workflow", id: flags.id });
    if (!workflow.path || !workflow.ref) throw new Error("Cannot resolve workflow");
    const name = `launch-policy-${flags.receipt}.json`;
    const bytes = Buffer.from(JSON.stringify({ schemaVersion: "worktree-launch-policy/v1", workflow_id: flags.id, phase: flags.phase, phase_start: flags.receipt, captured_at: new Date().toISOString(),
      config: policy.config, caller: selection.caller, caller_state: callerState, requested_selector: selection.requested,
      selection_source: selection.source, selected_agent: flags.agent, native_target: selection.native,
      expected_model: selection.expected, worker_version: selection.workerVersion, instructions: phase.instructions }, null, 2) + "\n");
    const directory = join(workflow.path, "artifacts/snapshots");
    await mkdir(directory, { recursive: true });
    if (!await publishImmutableFile(join(directory, name), bytes.toString("utf8"))) throw new Error("Launch-policy snapshot already exists");
    console.log(JSON.stringify(artifactMetadata(`${workflow.ref}/artifacts/snapshots/${name}`, bytes)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}).use(helpPlugin()).execute();
