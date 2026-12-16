#!/usr/bin/env -S mise exec -- bun
// Claude invokes this command with lifecycle JSON on stdin. Only a SessionStart
// creates an activation; inherited environment never selects the record.
//
// In a verified worker launch (MUXER_SUBAGENT_RUN_ID with a selection record),
// SessionStart also writes the worker startup check, and UserPromptSubmit
// releases the phase handoff after the parent accepts that startup.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { ClaudeChannel, claudeProvider } from "./channels.ts";
import { assertBound, nonempty, publish, readState, removeState, stateRoot, verifyWorker, type ModelState, type SessionIdentity } from "./model-state.ts";
// selection.ts and signals.ts load schema validators (about 0.25 s). Only worker
// sessions need them, so the worker functions import them on demand.
const workerModules = async () => ({ ...await import("./selection.ts"), ...await import("../signals.ts") });

const LIFECYCLE_EVENTS = new Set(["SessionStart", "PostModelSwitch", "SessionEnd"]);

export function ownerIndexPath(sessionId: string, root = stateRoot()): string {
  const key = createHash("sha256").update(sessionId).digest("hex").slice(0, 32);
  return join(root, `claude-${key}.owner.json`);
}

export function handleClaudeHook(input: Record<string, unknown>, version: string, root = stateRoot(), provider: string | null = null): object {
  return recordClaudeLifecycle(input, version, root, provider).output;
}

export function recordClaudeLifecycle(input: Record<string, unknown>, version: string, root = stateRoot(), provider: string | null = null): { output: object; state?: ModelState } {
  if (input.agent_id) return { output: {} }; // Child tool events cannot overwrite a main worker.
  // Other events carry no model. Passing one to the channel would clear the record.
  if (!LIFECYCLE_EVENTS.has(String(input.hook_event_name))) return { output: {} };
  const id = nonempty(input.session_id, "Claude session_id");
  const index = ownerIndexPath(id, root);
  let owner: SessionIdentity | undefined;
  let previous;
  if (input.hook_event_name !== "SessionStart") {
    owner = JSON.parse(readFileSync(index, "utf8")) as SessionIdentity;
    previous = readState(owner, root, undefined, Infinity);
    assertBound(previous, owner, previous.capturedAt);
  } else {
    // Resume/restart replaces only this session's activation, not another caller.
    try {
      const old = JSON.parse(readFileSync(index, "utf8")) as SessionIdentity;
      removeState(old, root);
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  try {
    const state = new ClaudeChannel(version, owner, previous, provider).receive(input);
    if (!state) {
      if (owner) removeState(owner, root);
      rmSync(index, { force: true });
      return { output: {} };
    }
    publish(state, root);
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const nextOwner = { agent: state.agent, version: state.version, session: state.session, instance: state.instance };
    const temporary = `${index}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(nextOwner), { flag: "wx", mode: 0o600 });
    renameSync(temporary, index);
    return { state, output: { hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: `Runtime model lifecycle identity: ${JSON.stringify(nextOwner)}. Use it as your --caller or --runtime identity. Claude reports model changes through lifecycle hooks after they happen, so only a launch policy with lifecycle verification accepts this identity.` } } };
  } catch (error) {
    if (owner) removeState(owner, root);
    rmSync(index, { force: true });
    throw error;
  }
}

/** Write the startup check of a verified Claude worker. Returns false outside a verified launch. */
export async function claudeWorkerStartup(state: ModelState, runId: string): Promise<boolean> {
  const { readCheck, readSelection, saveCheck } = await workerModules();
  const record = await readSelection(runId);
  if (!record) return false;
  try {
    if (record.agent !== "claude" || state.version !== record.selection.workerVersion) throw new Error("Unexpected worker host");
    verifyWorker(record.selection.caller, state, state, record.selection.expected);
    await saveCheck({ schemaVersion: "muxer-model-check/v1", runId, stage: "startup", status: "accepted", state });
  } catch (error) {
    if (!await readCheck(runId, "startup")) await saveCheck({ schemaVersion: "muxer-model-check/v1", runId, stage: "startup", status: "recovery_required", state, reason: String(error) });
    throw error;
  }
  return true;
}

/**
 * Release the phase handoff once, after the parent accepted this activation.
 * The handoff can exceed the hook context limit, so the hook moves it to a
 * released path and names that path.
 */
export async function claudeWorkerHandoff(input: Record<string, unknown>, runId: string, root = stateRoot(), timeoutMs = 20000): Promise<object> {
  if (input.agent_id) return {};
  const { readSelection, selectionPath, waitCheck, writeRunSignal } = await workerModules();
  const record = await readSelection(runId);
  if (!record) return {};
  const directory = dirname(selectionPath(runId));
  const pending = join(directory, "phase.txt");
  if (!existsSync(pending)) return {};
  try {
    const owner = JSON.parse(readFileSync(ownerIndexPath(nonempty(input.session_id, "Claude session_id"), root), "utf8")) as SessionIdentity;
    const release = await waitCheck(runId, "released", timeoutMs);
    if (release.status !== "accepted" || !release.state || release.state.instance !== owner.instance || release.state.session !== owner.session) throw new Error("Worker release rejected");
    const current = readState(owner, root, undefined, Infinity);
    if (current.revision !== release.state.revision) throw new Error("Session model selection changed");
    const delivered = join(directory, "phase-released.md");
    renameSync(pending, delivered);
    return { hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: `The verified phase handoff for run ${runId} is released. Read all of ${delivered} before any other work, then follow it. It replaces the waiting instruction in this prompt.` } };
  } catch (error) {
    const detail = `Recovery required; preserve actual effects: ${String(error)}`;
    await writeRunSignal(runId, "failed", "agent", { detail });
    return { decision: "block", reason: detail };
  }
}

if (import.meta.main) {
  try {
    const input = await Bun.stdin.json() as Record<string, unknown>;
    const runId = process.env.MUXER_SUBAGENT_ROLE === "child" ? process.env.MUXER_SUBAGENT_RUN_ID : undefined;
    if (input.hook_event_name === "UserPromptSubmit") {
      console.log(JSON.stringify(runId ? await claudeWorkerHandoff(input, runId) : {}));
    } else {
      const version = execFileSync("claude", ["--version"], { encoding: "utf8" }).trim().split(" ")[0]!;
      const { output, state } = recordClaudeLifecycle(input, version, stateRoot(), claudeProvider(process.env));
      if (runId && state && input.hook_event_name === "SessionStart") await claudeWorkerStartup(state, runId);
      console.log(JSON.stringify(output));
    }
  } catch (error) { console.error(String(error)); process.exitCode = 1; }
}
