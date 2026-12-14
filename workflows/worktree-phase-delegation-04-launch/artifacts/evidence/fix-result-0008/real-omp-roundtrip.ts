// Real OMP 19.4.9 extension API and journal, without provider requests.
import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { LiveRuntime } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts";
import { ompContext } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/omp-context.ts";
import { WorkerGate, saveSelection, saveCheck, readCheck } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts";
import { createRun, readRun } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/signals.ts";
export default function install(pi: ExtensionAPI): void {
  pi.on("session_start", async (_event, ctx) => {
    const runtime = new LiveRuntime("omp", "19.4.9");
    try {
      const first = await runtime.refresh(ompContext(ctx));
      const a = ctx.models.current(), b = ctx.models.resolve("openai/gpt-4o");
      assert(a && b && a.id !== b.id);
      const run = await createRun("tern", "omp", { cwd: ctx.cwd });
      const callerState = { ...first, session: "isolated-verification-caller", instance: randomUUID() };
      const caller = { agent: callerState.agent, version: callerState.version, session: callerState.session, instance: callerState.instance };
      await saveSelection({ schemaVersion: "muxer-selection/v1", runId: run.runId, agent: "omp", callerState, selection: { requested: "real-host-roundtrip", source: "phase", caller, native: { provider: a.provider, model: a.id }, expected: first.observed, workerVersion: "19.4.9" } });
      // This harness releases its own test gate, not a delegated production run.
      await saveCheck({ schemaVersion: "muxer-model-check/v1", runId: run.runId, stage: "released", status: "accepted", state: first });
      const gate = new WorkerGate(run.runId, runtime);
      await gate.start();
      let effects = 0;
      const phaseOperation = async () => { await gate.guard(); effects++; };
      await phaseOperation();
      assert(await pi.setModel(b));
      assert(await pi.setModel(a));
      assert.equal(ctx.models.current().id, a.id);
      await assert.rejects(phaseOperation(), /Recovery required; preserve actual effects/);
      await assert.rejects(phaseOperation(), /Recovery required; preserve actual effects/);
      assert.equal(effects, 1);
      const changed = await readCheck(run.runId, "changed");
      assert.equal(changed?.status, "recovery_required");
      assert(changed!.state!.revision > first.revision);
      assert.equal((await readRun(run.runId)).signal.state, "failed");
      writeFileSync(process.env.REAL_OMP_RESULT!, JSON.stringify({ status: "passed", host: "omp", version: "19.4.9", initial: first.observed, returned: changed?.state?.observed, baselineRevision: first.revision, changedRevision: changed?.state?.revision, effects, journal: ctx.sessionManager.getEntries().filter(entry => entry.type === "model_change").map(entry => ({ model: entry.model, role: entry.role })) }, null, 2));
    } catch (error) {
      writeFileSync(process.env.REAL_OMP_RESULT!, JSON.stringify({ status: "failed", error: String(error), stack: (error as Error).stack }));
    } finally { await runtime.close(); ctx.shutdown(); }
  });
}
