#!/usr/bin/env -S mise exec -- bun
// Claude invokes this command with lifecycle JSON on stdin. Only a SessionStart
// creates an activation; inherited environment never selects the record.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { ClaudeChannel } from "./channels.ts";
import { assertBound, nonempty, publish, readState, removeState, stateRoot, type SessionIdentity } from "./model-state.ts";

export function handleClaudeHook(input: Record<string, unknown>, version: string, root = stateRoot()): object {
  if (input.agent_id) return {}; // Child tool events cannot overwrite a main worker.
  const id = nonempty(input.session_id, "Claude session_id");
  const key = createHash("sha256").update(id).digest("hex").slice(0, 32);
  const index = join(root, `claude-${key}.owner.json`);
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
    const state = new ClaudeChannel(version, owner, previous).receive(input);
    if (!state) {
      if (owner) removeState(owner, root);
      rmSync(index, { force: true });
      return {};
    }
    publish(state, root);
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const nextOwner = { agent: state.agent, version: state.version, session: state.session, instance: state.instance };
    const temporary = `${index}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(nextOwner), { flag: "wx", mode: 0o600 });
    renameSync(temporary, index);
    return { hookSpecificOutput: { hookEventName: input.hook_event_name, additionalContext: `Runtime model lifecycle identity: ${JSON.stringify(nextOwner)}. Live tool-boundary model refresh is unsupported; do not treat lifecycle state as a delegation probe.` } };
  } catch (error) {
    if (owner) removeState(owner, root);
    rmSync(index, { force: true });
    throw error;
  }
}
if (import.meta.main) {
  try {
    const version = execFileSync("claude", ["--version"], { encoding: "utf8" }).trim().split(" ")[0]!;
    console.log(JSON.stringify(handleClaudeHook(await Bun.stdin.json(), version)));
  } catch (error) { console.error(String(error)); process.exitCode = 1; }
}
