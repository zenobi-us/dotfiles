import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { launchExplorerSession } from "../../../../../agent-core/extensions/pi-shared-context/actions";
import { serveRuntimeProbe } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/extension-probe";
import { LiveRuntime, probeRuntime } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/live";
import { createRun } from "../../../../../agent-core/skills/muxer-subagents/scripts/signals";
import { preflightSelection, releaseWorker, saveCheck, saveSelection } from "../../../../../agent-core/skills/muxer-subagents/scripts/runtime/selection";
import { resolveSharedContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { prepareReview } from "../../../../../matt-pocock/skills/code-review/scripts/prepare-review";
import { execute, type LaunchOptions } from "./phase-dispatch";
import { preparePhaseConfirmation } from "./entrypoint-policy";
import { confirmSessionRequest, prepareSessionRequest, sessionRequestKey } from "./session-preparation";
import type { SessionRequest } from "./session-actions";
import type { PolicyPhase } from "./policy";
import type { TicketWorkflow, WorkflowReceipt } from "./model";

export async function checkExplorerEntry(options: LaunchOptions): Promise<void> {
  const phase = options.context.phase as PolicyPhase;
  const state = (await probeRuntime({ owner: options.caller })).state;
  const sourceRecord = options.context.source;
  assert.ok(sourceRecord && typeof sourceRecord === "object" && "worktree" in sourceRecord);
  const source = String(sourceRecord.worktree);
  await mkdir(join(source, "docs/agents"), { recursive: true });
  await mkdir(join(source, "tracker/tickets"), { recursive: true });
  await writeFile(join(source, "docs/agents/worktree.toml"), 'schemaVersion = "worktree-config/v1"\n[defaults]\nmodel = {model = "stale-source-model", provider = "fixture"}\n');
  const canonicalTicket = await readFile(join(options.repository, "tracker/tickets/T-1.md"), "utf8");
  await writeFile(join(source, "tracker/tickets/T-1.md"), canonicalTicket.replace("Canonical fixture requirement.", "Stale source requirement."));
  const context = await resolveSharedContext(execute, source);
  assert.ok(context && !context.error);
  const ticket = { id: "T-1", ref: "tracker/tickets/T-1.md", title: "Fixture", backend: "local-markdown", status: "claimed", blockedBy: [], body: "Canonical fixture requirement." };
  const receipt = (id: string, kind: string, verdict?: string): WorkflowReceipt => ({
    id, ref: `events/${id}.yaml`, workflowId: ticket.id, phase: kind, status: "completed", createdAt: new Date().toISOString(),
    sourceCommit: "commit", sourceTree: "tree", outputs: [], fields: {}, body: "", ...(verdict ? { verdict } : {}),
  });
  const receipts = phase === "start" ? [] : [receipt("implemented", "implementation")];
  if (["fix", "submit", "finish"].includes(phase)) receipts.push(receipt("independent-review", "review", phase === "fix" ? "FAILURE" : "SUCCESS"));
  const workflow: TicketWorkflow = {
    ticketId: ticket.id, receipts, sourceCommit: "commit", sourceTree: "tree",
    inspection: { historyValid: true, ownership: "inactive", source: { state: "available", dirty: false }, worktrees: [], commits: [],
      artifacts: receipts.filter(row => row.verdict).map(row => ({ receiptId: row.id, ref: "artifacts/reviews/independent.md", state: "readable", matchesSource: true })) },
  };
  const prepare = async () => {
    const confirmation = await preparePhaseConfirmation(context, execute, phase, state);
    assert.equal(confirmation.repository, options.repository);
    assert.equal(confirmation.config.root, options.repository);
    assert.notEqual(confirmation.policy.selection?.model, "stale-source-model");
    const request: SessionRequest = { action: phase, target: { kind: "ticket", ticket }, snapshot: { tickets: [ticket], initiatives: [], backend: "local-markdown" }, workflow, prompt: "", confirmation };
    return { request, key: sessionRequestKey(context, request) };
  };
  if (phase === "start") {
    const stale = { ...ticket, body: "Stale source requirement." };
    const refreshed = await prepareSessionRequest(context, execute, {
      action: "start", target: { kind: "ticket", ticket: stale }, snapshot: { tickets: [stale], initiatives: [], backend: "local-markdown" }, prompt: "",
    }, async () => (await probeRuntime({ owner: options.caller })).state);
    assert.ok(refreshed.request.target.kind === "ticket" && refreshed.request.target.ticket.body.includes("Canonical fixture requirement."));
    assert.equal(refreshed.request.confirmation?.repository, options.repository);
    const path = join(options.repository, "docs/agents/worktree.toml");
    const original = await readFile(path, "utf8");
    let confirmations = 0, invalidations = 0;
    const result = await confirmSessionRequest(prepare, async () => {
      confirmations++;
      if (confirmations === 1) await writeFile(path, original.replace("Default instruction.", "Changed instruction."));
      return confirmations === 1;
    }, async () => {}, () => { invalidations++; });
    assert.equal(result, undefined);
    assert.equal(confirmations, 2); assert.equal(invalidations, 1);
    await writeFile(path, original);
  }
  const { request } = await prepare();
  const events = new EventEmitter();
  serveRuntimeProbe({ emit: (name, value) => { events.emit(name, value); }, on: (name, handler) => { events.on(name, handler); return () => { events.off(name, handler); }; } }, async () => (await probeRuntime({ owner: options.caller })).state);
  const messages: string[] = [];
  const pi = { events, exec: (command: string, args: string[], extra: { cwd?: string }) => execute(command, args, extra.cwd),
    getCommands: () => [{ name: "skill:worktree" }], sendUserMessage: (text: string) => { messages.push(text); },
  } as unknown as ExtensionAPI;
  const ctx = { sessionManager: { getSessionId: () => options.caller.session }, newSession: () => { throw new Error("A phase action must preserve the initiating coordinator and model"); } } as unknown as ExtensionCommandContext;
  await assert.rejects(launchExplorerSession(pi, ctx, { ...request, confirmation: undefined }), /policy-bound confirmation/);
  await assert.rejects(launchExplorerSession(pi, ctx, { ...request, confirmation: { ...request.confirmation!, routes: { changed: true } } }), /confirm again/);
  assert.equal(messages.length, 0);
  assert.equal(await launchExplorerSession(pi, ctx, request), true);
  assert.equal(messages.length, 1);
  assert.ok(messages[0]!.startsWith(`/skill:worktree ${phase} "${ticket.ref}"`));
  assert.ok(messages[0]!.includes("--confirmation"));
  assert.equal((await probeRuntime({ owner: options.caller })).state.observed.model, "caller-model");
  options.confirmation = JSON.parse(JSON.stringify(request.confirmation));
  options.handoff += `\n${messages[0]}`;
  await rm(join(source, "docs"), { recursive: true });
  await rm(join(source, "tracker"), { recursive: true });
}

export async function checkNestedReview(repository: string, worker: LiveRuntime, local = false): Promise<void> {
  const previousDepth = process.env.MUXER_SUBAGENT_DEPTH;
  process.env.MUXER_SUBAGENT_DEPTH = "1";
  const selected = await prepareReview(repository, worker.owner(), local, execute);
  assert.equal(selected.expected.model, "review-model");
  const sessions = new Set<string>();
  for (const axis of ["Standards", "Spec"]) {
    const run = await createRun("tern", "omp", { cwd: repository });
    const checked = await preflightSelection(selected, "omp");
    const record = { schemaVersion: "muxer-selection/v1" as const, runId: run.runId, agent: "omp" as const, ...checked };
    await saveSelection(record);
    const reviewer = new LiveRuntime("omp", "19.4.9");
    try {
      const state = await reviewer.refresh({ session: () => `review-${axis}`, model: () => selected.expected, resolve: () => selected.expected });
      await saveCheck({ schemaVersion: "muxer-model-check/v1", runId: run.runId, stage: "startup", status: "accepted", state });
      const released = await releaseWorker(record);
      assert.equal(released.state!.observed.model, "review-model");
      assert.notEqual(released.state!.session, worker.owner().session);
      sessions.add(released.state!.session);
    } finally { await reviewer.close(); }
  }
  assert.equal(sessions.size, 2);
  process.env.MUXER_SUBAGENT_DEPTH = "2";
  await assert.rejects(prepareReview(repository, worker.owner(), false, execute), /unsupported at this session depth/);
  process.env.MUXER_SUBAGENT_DEPTH = "1";
  await assert.rejects(prepareReview(repository, { ...worker.owner(), instance: "unreleased-activation" }, false, execute), /exact released worker activation/);
  if (previousDepth === undefined) delete process.env.MUXER_SUBAGENT_DEPTH; else process.env.MUXER_SUBAGENT_DEPTH = previousDepth;
}
