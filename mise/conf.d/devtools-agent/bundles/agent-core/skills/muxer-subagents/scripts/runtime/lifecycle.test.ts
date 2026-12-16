// Lifecycle verification for agents that report their model only through hooks:
// the opt-in gate, the probe answers, and the Claude worker startup, release and
// handoff, without a muxer or a live Claude process.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { claudeProvider } from "./channels.ts";
import { claudeWorkerHandoff, claudeWorkerStartup, recordClaudeLifecycle } from "./claude-hook.ts";
import { probeRuntime } from "./live.ts";
import { capabilities, stateRoot, type ModelState, type SessionIdentity } from "./model-state.ts";
import { preflightSelection, readCheck, releaseWorker, saveSelection, selectionPath, type LaunchSelection, type SelectionRecord } from "./selection.ts";
import { createRun, readRun } from "../signals.ts";

const version = "2.1.346";
const model = "claude-opus-5-5";
let root: string;
const saved = { state: process.env.XDG_STATE_HOME, runtime: process.env.XDG_RUNTIME_DIR };
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "lifecycle-"));
  process.env.XDG_STATE_HOME = join(root, "state");
  process.env.XDG_RUNTIME_DIR = join(root, "runtime");
});
afterEach(() => {
  process.env.XDG_STATE_HOME = saved.state; process.env.XDG_RUNTIME_DIR = saved.runtime;
  rmSync(root, { recursive: true, force: true });
});
const ownerOf = (state: ModelState): SessionIdentity => ({ agent: state.agent, version: state.version, session: state.session, instance: state.instance });
function start(session: string, observed = model, provider: string | null = "anthropic"): ModelState {
  return recordClaudeLifecycle({ hook_event_name: "SessionStart", session_id: session, model: observed }, version, stateRoot(), provider).state!;
}

test("Claude provider comes from its own routing variables and stays unknown for a custom endpoint", () => {
  expect(claudeProvider({})).toBe("anthropic");
  expect(claudeProvider({ ANTHROPIC_BASE_URL: "https://api.anthropic.com/" })).toBe("anthropic");
  expect(claudeProvider({ CLAUDE_CODE_USE_BEDROCK: "1" })).toBe("bedrock");
  expect(claudeProvider({ CLAUDE_CODE_USE_VERTEX: "true" })).toBe("vertex");
  expect(claudeProvider({ CLAUDE_CODE_USE_BEDROCK: "0" })).toBe("anthropic");
  expect(claudeProvider({ CLAUDE_CODE_USE_BEDROCK: "1", CLAUDE_CODE_USE_VERTEX: "1" })).toBeNull();
  expect(claudeProvider({ ANTHROPIC_BASE_URL: "https://gateway.example" })).toBeNull();
});

test("a lifecycle probe needs the opt-in and answers only from the current hook record", async () => {
  expect(capabilities("claude", version)).toMatchObject({ liveRefresh: false, lifecycleProbe: true });
  expect(capabilities("omp", "19.4.9").lifecycleProbe).toBe(false);
  const state = start("caller");
  const owner = ownerOf(state);
  await expect(probeRuntime({ owner })).rejects.toThrow("Live refresh is unsupported for claude");
  const probed = await probeRuntime({ owner, lifecycle: true, selection: { model } });
  expect(probed.resolved).toEqual({ model, provider: "anthropic" });
  expect(probed.state.revision).toBe(1);
  expect(probed.state.capturedAt).toBeGreaterThanOrEqual(state.capturedAt);
  await expect(probeRuntime({ owner, lifecycle: true, selection: { model: "opus" } })).rejects.toThrow("resolves only the active claude model");
  await expect(probeRuntime({ owner, lifecycle: true, selection: { model, provider: "bedrock" } })).rejects.toThrow("resolves only");
  recordClaudeLifecycle({ hook_event_name: "PostModelSwitch", session_id: "caller", to_model: "claude-sonnet-5-5" }, version, stateRoot(), "anthropic");
  await expect(probeRuntime({ owner, lifecycle: true, expectedRevision: 1 })).rejects.toThrow("selection changed");
  recordClaudeLifecycle({ hook_event_name: "SessionEnd", session_id: "caller" }, version, stateRoot(), "anthropic");
  await expect(probeRuntime({ owner, lifecycle: true })).rejects.toThrow("session ended");
});

test("events without a model leave the lifecycle record intact", async () => {
  const owner = ownerOf(start("caller"));
  for (const event of ["UserPromptSubmit", "PreToolUse", "Stop"]) expect(recordClaudeLifecycle({ hook_event_name: event, session_id: "caller" }, version).output).toEqual({});
  expect((await probeRuntime({ owner, lifecycle: true })).state.observed.model).toBe(model);
});

async function launch(workerModel = model): Promise<{ record: SelectionRecord; worker: ModelState }> {
  const caller = ownerOf(start("caller"));
  const selection: LaunchSelection = { requested: "inherit", source: "caller", caller, native: { model }, expected: { model, provider: "anthropic" }, workerVersion: version };
  await expect(preflightSelection(selection, "claude")).rejects.toThrow("Verified launch is unsupported for claude");
  await expect(preflightSelection(selection, "claude", { lifecycle: ["omp"] })).rejects.toThrow("Verified launch is unsupported for claude");
  const checked = await preflightSelection(selection, "claude", { lifecycle: ["claude"] });
  const run = await createRun("tern", "claude", { cwd: root });
  const record = { schemaVersion: "muxer-selection/v1" as const, runId: run.runId, agent: "claude" as const, ...checked };
  await saveSelection(record);
  writeFileSync(join(dirname(selectionPath(run.runId)), "phase.txt"), "Phase handoff.\n", { mode: 0o600 });
  return { record, worker: start("worker", workerModel) };
}

test("a Claude worker writes startup, waits for release and receives the handoff once", async () => {
  const { record, worker } = await launch();
  expect(await claudeWorkerStartup(worker, record.runId)).toBe(true);
  expect(await readCheck(record.runId, "startup")).toMatchObject({ status: "accepted", state: { session: "worker" } });
  const pending = claudeWorkerHandoff({ hook_event_name: "UserPromptSubmit", session_id: "worker" }, record.runId);
  await releaseWorker(record);
  const output = await pending as { hookSpecificOutput: { additionalContext: string } };
  const delivered = join(dirname(selectionPath(record.runId)), "phase-released.md");
  expect(output.hookSpecificOutput.additionalContext).toContain(delivered);
  expect(readFileSync(delivered, "utf8")).toBe("Phase handoff.\n");
  expect(await claudeWorkerHandoff({ hook_event_name: "UserPromptSubmit", session_id: "worker" }, record.runId)).toEqual({});
});

test("a Claude worker on another model records recovery and never releases", async () => {
  const { record, worker } = await launch("claude-haiku-4-5");
  await expect(claudeWorkerStartup(worker, record.runId)).rejects.toThrow("mismatch");
  expect(await readCheck(record.runId, "startup")).toMatchObject({ status: "recovery_required" });
  await expect(releaseWorker(record, 500)).rejects.toThrow();
});

test("a model switch between release and handoff blocks the prompt and fails the run", async () => {
  const { record, worker } = await launch();
  await claudeWorkerStartup(worker, record.runId);
  await releaseWorker(record);
  recordClaudeLifecycle({ hook_event_name: "PostModelSwitch", session_id: "worker", to_model: "claude-haiku-4-5" }, version, stateRoot(), "anthropic");
  const output = await claudeWorkerHandoff({ hook_event_name: "UserPromptSubmit", session_id: "worker" }, record.runId) as { decision: string; reason: string };
  expect(output.decision).toBe("block");
  expect(output.reason).toContain("selection changed");
  expect(existsSync(join(dirname(selectionPath(record.runId)), "phase.txt"))).toBe(true);
  expect((await readRun(record.runId)).signal.state).toBe("failed");
});

test("outside a verified launch the worker hooks do nothing", async () => {
  const run = await createRun("tern", "claude", { cwd: root });
  expect(await claudeWorkerStartup(start("plain"), run.runId)).toBe(false);
  expect(await claudeWorkerHandoff({ hook_event_name: "UserPromptSubmit", session_id: "plain" }, run.runId)).toEqual({});
});
