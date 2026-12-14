import { createAgentSession, SessionManager, VERSION, type ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { initializeExtensions } from "@oh-my-pi/pi-coding-agent/modes/runtime-init";
import { strict as assert } from "node:assert";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { LiveRuntime } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts";
import { ompContext } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/omp-context.ts";
import { workerExtension } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/native-selection.ts";
import { saveSelection, readCheck, releaseWorker, selectionPath } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts";
import { createRun, readRun } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/signals.ts";
export default function install(pi: ExtensionAPI) {
  let providerRequests = 0;
  pi.on("before_provider_request", () => { providerRequests++; });
  pi.on("session_start", async (_event, ctx) => {
    const caller = new LiveRuntime("omp", VERSION);
    let session;
    try {
      const callerState = await caller.refresh(ompContext(ctx));
      const a = ctx.models.current();
      const b = ctx.models.list().find(model => model.provider === a?.provider && model.id !== a.id);
      assert(a && b && a.id !== b.id, JSON.stringify({ a: a?.id, models: ctx.models.list().map(model => ({ provider: model.provider, id: model.id })) }));
      const run = await createRun("tern", "omp", { cwd: ctx.cwd });
      process.env.MUXER_SUBAGENT_RUN_ID = run.runId;
      const selection = { requested: "native-loader-proof", source: "phase" as const, caller: caller.owner(), native: { provider: a.provider, model: a.id }, expected: callerState.observed, workerVersion: VERSION };
      const record = { schemaVersion: "muxer-selection/v1" as const, runId: run.runId, agent: "omp" as const, selection, callerState };
      await saveSelection(record);
      const handoff = "Authorized native worker handoff: preserve exactly one prior effect.";
      const phasePath = join(dirname(selectionPath(run.runId)), "phase.txt");
      writeFileSync(phasePath, handoff);
      const extensionPath = workerExtension("omp", true)[1];
      const created = await createAgentSession({ cwd: ctx.cwd, model: a, sessionManager: SessionManager.inMemory(ctx.cwd),
        additionalExtensionPaths: [extensionPath], disableExtensionDiscovery: true, agentId: "NativeLoaderProof", bindProcessState: false,
        extensions: [api => { api.on("before_provider_request", () => { providerRequests++; }); }],
        enableLsp: false, enableIrc: false, skipPythonPreflight: true, mcpServers: [], skills: [], contextFiles: [], rules: [], suppressAutoPrewalk: true,
        systemPrompt: "Native API acceptance proof. No provider request.", toolNames: [] });
      session = created.session;
      assert.deepEqual(created.extensionsResult.errors, []);
      const runner = session.extensionRunner;
      assert(runner);
      const loaded = runner.getLoadedExtensions().map(ext => ext.resolvedPath);
      assert(loaded.includes(extensionPath));
      for (const event of ["session_start", "before_agent_start", "tool_call", "before_subagent_spawn"]) assert(runner.hasHandlers(event), event);
      const errors: string[] = [];
      await initializeExtensions(session, {
        reportSendError: (action, error) => errors.push(`${action}: ${error}`),
        reportRuntimeError: error => errors.push(JSON.stringify(error)),
      });
      assert.deepEqual(errors, []);
      const released = await releaseWorker(record, 3000);
      const startup = await readCheck(run.runId, "startup");
      assert.equal(startup?.status, "accepted");
      assert.notEqual(startup!.state!.session, callerState.session);
      assert.notEqual(startup!.state!.instance, callerState.instance);
      assert.deepEqual(startup!.state!.observed, callerState.observed);
      const message = await runner.emitBeforeAgentStart("withheld launch prompt", undefined, []);
      assert.equal(message?.messages?.find(item => item.customType === "verified-phase-handoff")?.content, handoff);
      assert.equal(existsSync(phasePath), false);
      const secondMessage = await runner.emitBeforeAgentStart("second boundary", undefined, []);
      assert(!secondMessage?.messages?.some(item => item.customType === "verified-phase-handoff"));
      let effects = 0;
      const effectPath = join(dirname(selectionPath(run.runId)), "prior-effects.txt");
      const operation = async () => {
        const result = await runner.emitToolCall({ type: "tool_call", toolCallId: "effect-" + effects, toolName: "bash", input: { command: "owned-effect" } });
        if (!result?.block) writeFileSync(effectPath, String(++effects));
        return result;
      };
      assert.equal((await operation())?.block, undefined);
      assert.equal(effects, 1);
      await session.setModel(b);
      await session.setModel(a);
      assert.equal(session.model?.id, a.id);
      const rejected = await operation();
      assert.equal(rejected?.block, true);
      assert.match(rejected!.reason!, /Recovery required; preserve actual effects/);
      assert.equal((await operation())?.block, true);
      assert.equal(effects, 1);
      assert.equal(readFileSync(effectPath, "utf8"), "1");
      const changed = await readCheck(run.runId, "changed");
      assert.equal(changed?.status, "recovery_required");
      assert(changed!.state!.revision >= startup!.state!.revision + 2);
      assert.equal((await readRun(run.runId)).signal.state, "failed");
      assert.deepEqual(errors, []);
      assert.equal(providerRequests, 0);
      const output = { status: "passed", hostVersion: VERSION, extensionPath, loaded, registeredEvents: ["session_start", "before_agent_start", "tool_call", "before_subagent_spawn"], startup, released, changed, handoff, effects, effectBytes: readFileSync(effectPath, "utf8"), stickyBlock: true, journal: session.sessionManager.getEntries().filter(entry => entry.type === "model_change").map(entry => ({ model: entry.model, role: entry.role })), providerRequests, runId: run.runId };
      writeFileSync(process.env.NATIVE_PROOF_RESULT!, JSON.stringify(output, null, 2));
      console.log("NATIVE_WORKER_PROOF_PASSED " + extensionPath);
    } catch (error) {
      writeFileSync(process.env.NATIVE_PROOF_RESULT!, JSON.stringify({ status: "failed", error: String(error), stack: (error as Error).stack }, null, 2));
      console.error("NATIVE_WORKER_PROOF_FAILED", error);
    } finally { await session?.dispose(); await caller.close(); ctx.shutdown(); }
  });
}
