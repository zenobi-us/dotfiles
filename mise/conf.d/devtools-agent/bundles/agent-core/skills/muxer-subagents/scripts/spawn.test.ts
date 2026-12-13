import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { deliverResult, readDeliveredResult } from "../../result-delivery/scripts/delivery.ts";
import { removeRun, runPromptPath, writeRunSignal } from "./signals.ts";
import { spawnAgent } from "./spawn.ts";
import { waitForAgent } from "./wait.ts";

// A fake herdr CLI answers the calls spawnHerdr makes and records the
// `agent start` arguments, so the test can find the prompt file it was given.
const fakeHerdr = `#!/usr/bin/env bun
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
const log = process.env.FAKE_HERDR_LOG;
if (log) appendFileSync(log, JSON.stringify(args) + "\\n");
if (args[0] === "worktree" && args[1] === "list") {
  const cwd = args[args.indexOf("--cwd") + 1];
  console.log(JSON.stringify({ result: { worktrees: [{ path: cwd, open_workspace_id: "w1" }] } }));
} else if (args[0] === "tab" && args[1] === "create") {
  const contextArgument = args.find((value) => value.startsWith("RESULT_DELIVERY_CONTEXT="));
  if (!contextArgument) throw new Error("Missing context before tab creation");
  const context = JSON.parse(readFileSync(contextArgument.slice("RESULT_DELIVERY_CONTEXT=".length), "utf8"));
  if (!context.target?.schema || context.mode !== "artifact-reference") throw new Error("Invalid assigned context");
  const environment = Object.fromEntries(args.flatMap((value, index) => {
    if (args[index - 1] !== "--env") return [];
    const separator = value.indexOf("=");
    return [[value.slice(0, separator), value.slice(separator + 1)]];
  }));
  appendFileSync(log + ".environment", JSON.stringify(environment));
  console.log(JSON.stringify({ result: { pane_id: "w1:p1" } }));
} else if (args[0] === "agent" && args[1] === "start") {
  if (process.env.FAKE_HERDR_STARTUP && !existsSync(log + ".busy")) {
    writeFileSync(log + ".busy", "rejected before dispatch");
    console.error(JSON.stringify({ error: { code: "agent_pane_busy" } }));
    process.exit(1);
  }
  if (process.env.FAKE_AGENT_CAPTURE) {
    const environment = JSON.parse(readFileSync(log + ".environment", "utf8"));
    const child = spawnSync(process.execPath, [process.env.FAKE_AGENT_EXECUTABLE, "--", args.at(-1)], {
      env: { ...process.env, ...environment }, encoding: "utf8",
    });
    if (child.status !== 0) {
      console.error(child.stderr);
      process.exit(child.status ?? 1);
    }
  }
  console.log("{}");
} else if (args[0] === "agent" && args[1] === "get") {
  process.exit(1);
} else if (args[0] === "pane" && args[1] === "process-info") {
  const foreground = process.env.FAKE_HERDR_STARTUP === "other-process" ? 200 : 100;
  console.log(JSON.stringify({ result: { process_info: { shell_pid: 100, foreground_processes: [{ pid: foreground }] } } }));
} else {
  process.exit(1);
}
`;

describe("muxer spawn", () => {
  let root: string;
  let log: string;
  const saved = { ...process.env };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "muxer-subagents-test-"));
    log = join(root, "herdr.log");
    const herdr = join(root, "herdr");
    writeFileSync(herdr, fakeHerdr);
    chmodSync(herdr, 0o755);
    process.env.PATH = `${root}:${saved.PATH}`;
    process.env.XDG_STATE_HOME = join(root, "state");
    process.env.FAKE_HERDR_LOG = log;
    delete process.env.RESULT_DELIVERY_CONTEXT;
    delete process.env.MUXER_SUBAGENT_RUN_ID;
    delete process.env.MUXER_SUBAGENT_PARENT_RUN_ID;
    delete process.env.FAKE_AGENT_CAPTURE;
    delete process.env.FAKE_AGENT_EXECUTABLE;
    delete process.env.FAKE_HERDR_STARTUP;
    delete process.env.HERDR_APP_BIN;
    delete process.env.TERN_EXE;
    process.env.TERN_PANE = "32";
  });

  afterEach(() => {
    process.env.PATH = saved.PATH;
    process.env.XDG_STATE_HOME = saved.XDG_STATE_HOME;
    delete process.env.FAKE_HERDR_LOG;
    for (const key of ["RESULT_DELIVERY_CONTEXT", "MUXER_SUBAGENT_RUN_ID", "MUXER_SUBAGENT_PARENT_RUN_ID", "XDG_CONFIG_HOME", "HC_TERMINAL_ID", "FAKE_AGENT_CAPTURE", "FAKE_AGENT_EXECUTABLE", "FAKE_HERDR_STARTUP", "HERDR_APP_BIN", "TERN_PANE", "TERN_EXE", "FAKE_TERN_WAIT"]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    rmSync(root, { recursive: true, force: true });
  });

  function startedPromptFile(): string {
    const start = readFileSync(log, "utf8").trim().split("\n")
      .map((line) => JSON.parse(line) as string[])
      .find((args) => args[0] === "agent" && args[1] === "start");
    const handoff = start?.at(-1);
    if (!handoff?.startsWith("@")) throw new Error("herdr agent start got no @prompt argument");
    return handoff.slice(1);
  }

  function prepareFakeAgent(): string {
    const capture = join(root, "agent-observation.json");
    const executable = join(root, "claude");
    const deliveryModule = new URL("../../result-delivery/scripts/delivery.ts", import.meta.url).href;
    writeFileSync(executable, `#!${process.execPath}
import { readFileSync, writeFileSync } from "node:fs";
import { loadDeliveryContext, deliverResult } from ${JSON.stringify(deliveryModule)};
const context = await loadDeliveryContext();
const promptFile = process.argv.at(-1).slice(1);
writeFileSync(process.env.FAKE_AGENT_CAPTURE, JSON.stringify({
  context,
  argv: process.argv.slice(2),
  operationId: context.operationId,
  contextFile: process.env.RESULT_DELIVERY_CONTEXT,
  runId: process.env.MUXER_SUBAGENT_RUN_ID,
  parentRunId: process.env.MUXER_SUBAGENT_PARENT_RUN_ID,
  role: process.env.MUXER_SUBAGENT_ROLE,
  depth: process.env.MUXER_SUBAGENT_DEPTH,
  promptFile,
  prompt: readFileSync(promptFile, "utf8"),
}));
await deliverResult({ schema: context.target.schema, status: "failed", checks: ["domain failure"] }, context);
`);
    chmodSync(executable, 0o755);
    process.env.FAKE_AGENT_CAPTURE = capture;
    process.env.FAKE_AGENT_EXECUTABLE = executable;
    return capture;
  }

  test("rejects an unsupported agent before creating a terminal or run", async () => {
    await expect(spawnAgent({
      muxer: "herdr", agent: "zot", prompt: "task", cwd: root, depth: 1,
      resultSchema: "test-result/v1",
    })).rejects.toThrow("does not support zot");
    expect(existsSync(log)).toBe(false);
    expect(existsSync(join(root, "state", "muxer-subagents", "runs"))).toBe(false);
  });

  test.each(["", " \t\n"])("rejects a blank title %j before allocating resources", async (title) => {
    await expect(spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "task", cwd: root, depth: 1,
      resultSchema: "test-result/v1", title,
    })).rejects.toThrow("non-empty title");
    expect(existsSync(join(root, "state"))).toBe(false);
    expect(existsSync(log)).toBe(false);
  });

  test.each(["herdr", "tmux", "zellij"] as const)("rejects a title for %s before allocating resources", async (muxer) => {
    await expect(spawnAgent({
      muxer, agent: "omp", prompt: "task", cwd: root, depth: 1,
      resultSchema: "test-result/v1", title: "TICKET-123",
    })).rejects.toThrow("does not support custom titles");
    expect(existsSync(join(root, "state"))).toBe(false);
    expect(existsSync(log)).toBe(false);
  });

  function prepareDesktop(spaces: Array<Record<string, unknown>>, binary = "herdr-app"): () => Array<{ command: string; request: Record<string, unknown> }> {
    process.env.HC_TERMINAL_ID = "t7";
    // Machine-routing fixtures must not resolve an installed native app before
    // their fake Windows executable. Each fake uses Bun's absolute shebang.
    process.env.PATH = root;
    const state = join(root, "desktop.json");
    writeFileSync(state, JSON.stringify({ spaces, calls: [] }));
    const desktop = join(root, binary);
    writeFileSync(desktop, `#!${process.execPath}
import { readFileSync, writeFileSync } from "node:fs";
const file = ${JSON.stringify(state)};
const state = JSON.parse(readFileSync(file, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "ls") {
  console.log(JSON.stringify({ spaces: state.spaces }));
} else if (args[0] === "do") {
  const request = JSON.parse(args[2]);
  state.calls.push({ command: args[1], request });
  // The app prefixes addresses on another machine with that machine's name.
  const machine = request.machine || (String(request.space ?? "").includes("/") ? String(request.space).split("/")[0] : "");
  const terminal = (machine ? machine + "/" : "") + "child-" + state.calls.length;
  if (args[1] === "space.new") {
    state.spaces.push({ id: (machine ? machine + "/" : "") + "created", folder: request.folder, machine: request.machine, tabs: [{ terminals: [{ terminal }] }] });
  }
  writeFileSync(file, JSON.stringify(state));
  console.log(JSON.stringify({ terminal }));
} else {
  process.exit(1);
}
`);
    chmodSync(desktop, 0o755);
    return () => JSON.parse(readFileSync(state, "utf8")).calls;
  }

  function parentSpace(): Record<string, unknown> {
    return { id: "parent", folder: join(root, "orchestrator"), machine: null, tabs: [{ terminals: [{ terminal: "t7" }] }] };
  }

  test("opens a fresh tab in the target directory space rather than the parent or focused space", async () => {
    const calls = prepareDesktop([
      { id: "focused", folder: join(root, "other"), active: true, tabs: [] },
      parentSpace(),
      { id: "remote", folder: root, machine: "remote-host", tabs: [] },
      { id: "worktree", folder: root + "/nested/../", machine: null, tabs: [] },
    ]);
    const spawned = await spawnAgent({
      muxer: "herdr-app", agent: "codex", prompt: "review", cwd: root + "/./", depth: 1, resultSchema: "test-result/v1",
    });
    expect(calls()).toMatchObject([{ command: "tab.new", request: { space: "worktree", folder: root } }]);
    await removeRun(spawned.runId);
  });

  test("creates a local target space once and reuses it for later fresh sessions", async () => {
    const calls = prepareDesktop([
      parentSpace(),
      { id: "remote", folder: root, machine: "remote-host", tabs: [] },
    ]);
    const first = await spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "implement", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    const second = await spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    expect(calls()).toMatchObject([
      { command: "space.new", request: { folder: root, machine: "" } },
      { command: "tab.new", request: { space: "created", folder: root } },
    ]);
    expect(first.target).not.toBe(second.target);
    await removeRun(first.runId);
    await removeRun(second.runId);
  });

  test("rejects ambiguous local target spaces without opening a terminal", async () => {
    const calls = prepareDesktop([
      parentSpace(),
      { id: "worktree-a", folder: root, tabs: [] },
      { id: "worktree-b", folder: root + "/", tabs: [] },
    ]);
    await expect(spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    })).rejects.toThrow("worktree-a, worktree-b");
    expect(calls()).toEqual([]);
  });

  test("requires a visible local parent before creating a target space", async () => {
    const calls = prepareDesktop([{ id: "unrelated", folder: root, tabs: [] }]);
    await expect(spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    })).rejects.toThrow("did not report a space containing t7");
    expect(calls()).toEqual([]);
  });

  test("opens a tab on the parent's machine when the app sees the parent as remote (WSL)", async () => {
    const calls = prepareDesktop([
      { id: "wsl/parent", folder: join(root, "orchestrator"), machine: "wsl", tabs: [{ terminals: [{ terminal: "wsl/t7" }] }] },
      { id: "windows-space", folder: root, machine: null, tabs: [] },
      { id: "wsl/worktree", folder: root, machine: "wsl", tabs: [] },
    ], "herdr-app.exe");
    const spawned = await spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    expect(calls()).toMatchObject([{ command: "tab.new", request: { space: "wsl/worktree", folder: root } }]);
    expect(spawned.target).toBe("child-1");
    await removeRun(spawned.runId);
  });

  test("creates a missing target space on the parent's machine", async () => {
    const calls = prepareDesktop([
      { id: "wsl/parent", folder: join(root, "orchestrator"), machine: "wsl", tabs: [{ terminals: [{ terminal: "wsl/t7" }] }] },
    ], "herdr-app.exe");
    const spawned = await spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    expect(calls()).toMatchObject([{ command: "space.new", request: { folder: root, machine: "wsl" } }]);
    expect(spawned.target).toBe("child-1");
    await removeRun(spawned.runId);
  });

  test("uses HERDR_APP_BIN when the app command is not on PATH", async () => {
    const calls = prepareDesktop([parentSpace(), { id: "worktree", folder: root, machine: null, tabs: [] }], "custom-app");
    process.env.HERDR_APP_BIN = join(root, "custom-app");
    const spawned = await spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    expect(calls()).toMatchObject([{ command: "tab.new", request: { space: "worktree" } }]);
    await removeRun(spawned.runId);
  });

  test("names the fix when no app command is available", async () => {
    const calls = prepareDesktop([parentSpace()], "not-the-app");
    process.env.PATH = root;
    await expect(spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    })).rejects.toThrow("HERDR_APP_BIN");
    expect(calls()).toEqual([]);
  });

  test("ignores an unprefixed address in another machine's space", async () => {
    const calls = prepareDesktop([{ ...parentSpace(), machine: "remote-host" }]);
    await expect(spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    })).rejects.toThrow("did not report a space containing t7");
    expect(calls()).toEqual([]);
  });

  test("rejects a parent address reported on more than one machine", async () => {
    const calls = prepareDesktop([
      parentSpace(),
      { id: "wsl/parent", folder: root, machine: "wsl", tabs: [{ terminals: [{ terminal: "wsl/t7" }] }] },
    ]);
    await expect(spawnAgent({
      muxer: "herdr-app", agent: "omp", prompt: "review", cwd: root, depth: 1, resultSchema: "test-result/v1",
    })).rejects.toThrow("on more than one machine");
    expect(calls()).toEqual([]);
  });

  test("launches once the fresh shell becomes available after an explicit rejection", async () => {
    process.env.FAKE_HERDR_STARTUP = "shell";
    prepareFakeAgent();
    const spawned = await spawnAgent({
      muxer: "herdr", agent: "claude", prompt: "produce result", cwd: root, depth: 1,
      resultSchema: "test-result/v1",
    });
    expect((await readDeliveredResult(spawned.deliveryContext)).result).toEqual({
      schema: "test-result/v1", status: "failed", checks: ["domain failure"],
    });
    await removeRun(spawned.runId);
  });

  test("does not retry a busy pane with another foreground process", async () => {
    process.env.FAKE_HERDR_STARTUP = "other-process";
    const capture = prepareFakeAgent();
    await expect(spawnAgent({
      muxer: "herdr", agent: "claude", prompt: "produce result", cwd: root, depth: 1,
      resultSchema: "test-result/v1",
    })).rejects.toThrow("agent_pane_busy");
    expect(existsSync(capture)).toBe(false);
  });

  test("keeps the prompt file after spawnAgent returns", async () => {
    const { runId } = await spawnAgent({ muxer: "herdr", agent: "claude", prompt: "do the task", cwd: root, depth: 1, resultSchema: "test-result/v1" });
    const promptFile = startedPromptFile();
    expect(existsSync(promptFile)).toBe(true);
    expect(readFileSync(promptFile, "utf8")).toStartWith("do the task\n\nResult handoff:");
    await removeRun(runId);
    expect(existsSync(promptFile)).toBe(false);
  });

  test("deletes the prompt file when wait sees a terminal state", async () => {
    const { runId } = await spawnAgent({ muxer: "herdr", agent: "claude", prompt: "do the task", cwd: root, depth: 1, resultSchema: "test-result/v1" });
    const promptFile = startedPromptFile();
    expect(promptFile).toBe(runPromptPath(runId));
    const signal = await writeRunSignal(runId, "completed", "agent");
    expect(await waitForAgent({ runId, afterSequence: signal.sequence - 1 })).toMatchObject({ state: "completed" });
    expect(existsSync(promptFile)).toBe(false);
    await removeRun(runId);
  });

  test("keeps the prompt file while the agent is blocked", async () => {
    const { runId } = await spawnAgent({ muxer: "herdr", agent: "claude", prompt: "do the task", cwd: root, depth: 1, resultSchema: "test-result/v1" });
    const signal = await writeRunSignal(runId, "blocked", "agent");
    expect(await waitForAgent({ runId, afterSequence: signal.sequence - 1 })).toMatchObject({ state: "blocked" });
    expect(existsSync(runPromptPath(runId))).toBe(true);
    await removeRun(runId);
  });

  test("allocates a typed persistent handoff before Herdr launch and retains it after cleanup", async () => {
    process.env.MUXER_SUBAGENT_RUN_ID = "parent-run";
    const capture = prepareFakeAgent();
    const spawned = await spawnAgent({
      muxer: "herdr", agent: "claude", prompt: "produce result", cwd: root, depth: 1,
      resultSchema: "test-result/v1", operationId: "ticket-123",
    });
    expect(spawned.parentRunId).toBe("parent-run");
    expect(spawned.deliveryContext).toEqual({
      schemaVersion: "result-delivery/v2", kind: "context", audience: "agent", mode: "artifact-reference",
      runId: spawned.runId, operationId: "ticket-123", target: spawned.resultTarget,
    });
    expect(JSON.parse(readFileSync(spawned.contextFile, "utf8"))).toEqual(spawned.deliveryContext);
    const observed = JSON.parse(readFileSync(capture, "utf8"));
    expect(observed).toMatchObject({
      contextFile: spawned.contextFile,
      context: spawned.deliveryContext,
      runId: spawned.runId,
      operationId: "ticket-123",
      parentRunId: "parent-run",
      role: "child",
      depth: "1",
    });
    const result = { schema: "test-result/v1", status: "failed", checks: ["domain failure"] };
    expect((await readDeliveredResult(spawned.deliveryContext)).result).toEqual(result);
    await writeRunSignal(spawned.runId, "completed", "agent");
    expect(await waitForAgent({ runId: spawned.runId, afterSequence: 0 })).toMatchObject({ state: "completed" });
    await removeRun(spawned.runId);
    expect(existsSync(spawned.contextFile)).toBe(true);
    expect((await readDeliveredResult(spawned.deliveryContext)).result).toEqual(result);
  });

  test("default handoffs remain deliverable through a symlinked state directory", async () => {
    const actual = join(root, "actual-state");
    mkdirSync(actual);
    const alias = join(root, "state-alias");
    symlinkSync(actual, alias);
    process.env.XDG_STATE_HOME = alias;
    prepareFakeAgent();
    const spawned = await spawnAgent({
      muxer: "herdr", agent: "claude", prompt: "produce result", cwd: root, depth: 1,
      resultSchema: "test-result/v1",
    });
    expect((await readDeliveredResult(spawned.deliveryContext)).result).toEqual({
      schema: "test-result/v1", status: "failed", checks: ["domain failure"],
    });
    await removeRun(spawned.runId);
  });

  test("requires a schema and paired custom target and reference before launching", async () => {
    const options = { muxer: "herdr" as const, agent: "claude" as const, prompt: "task", cwd: root, depth: 1, resultSchema: "" };
    await expect(spawnAgent(options)).rejects.toThrow("schema");
    await expect(spawnAgent({ ...options, resultSchema: "test-result/v1", resultTarget: join(root, "result.json") })).rejects.toThrow("together");
    await expect(spawnAgent({ ...options, resultSchema: "test-result/v1", resultRef: "file:///result.json" })).rejects.toThrow("together");
    await expect(spawnAgent({ ...options, resultSchema: "test-result/v1", resultTarget: join(root, "missing", "result.json"), resultRef: "file:///result.json" })).rejects.toThrow();
    expect(existsSync(log)).toBe(false);
  });

  test("preserves caller-assigned target and reference", async () => {
    const resultTarget = join(root, "custom-result.json");
    const spawned = await spawnAgent({
      muxer: "herdr", agent: "claude", prompt: "task", cwd: root, depth: 1,
      resultSchema: "test-result/v1", resultTarget, resultRef: "artifact://caller-approved",
    });
    expect(spawned.resultTarget).toEqual({ path: resultTarget, ref: "artifact://caller-approved", schema: "test-result/v1" });
    expect(spawned.operationId).toBe(spawned.runId);
    await removeRun(spawned.runId);
  });

  // A fake Tern CLI reports the parent pane 32 in session 31 and answers
  // `new tab` with a block id, as Tern 0.9 does.
  function fakeTern(sessions: unknown = [{ id: 31, tabs: [{ id: 33, blocks: [{ id: 32, cwd: root }] }] }]): string {
    return `#!/usr/bin/env bun
import { appendFileSync } from "node:fs";
const args = process.argv.slice(2);
appendFileSync(process.env.FAKE_HERDR_LOG, JSON.stringify(args) + "\\n");
if (args[0] === "ls") console.log(JSON.stringify({ sessions: ${JSON.stringify(sessions)}, detached: [] }));
else if (args[0] === "new") console.log(JSON.stringify({ session: 31, tab: 4294967297, block: 4294967298 }));
else if (args[0] === "rename" || args[0] === "focus") console.log(JSON.stringify({ block: Number(args[1]) }));
else if (args[0] === "wait") {
  const mode = process.env.FAKE_TERN_WAIT ?? "running";
  if (mode === "closed") { console.error("tern wait: the pane was closed"); process.exit(1); }
  if (mode === "missing") { console.error("tern wait: no block is called \`" + args[1] + "\`"); process.exit(1); }
  if (mode === "error") { console.error("tern wait: no daemon running"); process.exit(1); }
  if (mode.startsWith("exit:")) process.exit(Number(mode.slice(5)));
  setInterval(() => {}, 1 << 30);
}
else process.exit(1);
`;
  }

  function installFakeTern(sessions?: unknown): void {
    const executable = join(root, "tern");
    writeFileSync(executable, fakeTern(sessions));
    chmodSync(executable, 0o755);
  }

  function ternCalls(): string[][] {
    return readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line) as string[]);
  }

  test("opens a kept-open Tern tab in the target session and titles it", async () => {
    installFakeTern();
    const spawned = await spawnAgent({
      muxer: "tern", agent: "claude", prompt: "task", cwd: root, depth: 1,
      resultSchema: "test-result/v1", title: "TICKET-123 · review",
    });
    expect(spawned.target).toBe("4294967298");
    const calls = ternCalls();
    const open = calls.find((args) => args[0] === "new");
    expect(open?.slice(0, 9)).toEqual(["new", "tab", "31", "--cwd", root, "--keep-open", "--json", "--", "sh"]);
    expect(calls.find((args) => args[0] === "rename")).toEqual(["rename", "4294967298", "TICKET-123 · review"]);
    await removeRun(spawned.runId);
  });

  test("uses the tern.exe beside a TERN_EXE that names the tern.com console launcher", async () => {
    const install = join(root, "Tern");
    mkdirSync(install);
    writeFileSync(join(install, "tern.exe"), fakeTern());
    chmodSync(join(install, "tern.exe"), 0o755);
    process.env.PATH = dirname(process.execPath);
    process.env.TERN_EXE = join(install, "tern.com");
    const spawned = await spawnAgent({
      muxer: "tern", agent: "claude", prompt: "task", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    expect(spawned.target).toBe("4294967298");
    await removeRun(spawned.runId);
  });

  test("creates a target session when the parent session has another directory", async () => {
    installFakeTern([{ id: 8, tabs: [{ id: 16, blocks: [{ id: 15, cwd: "" }] }] }]);
    const spawned = await spawnAgent({
      muxer: "tern", agent: "claude", prompt: "task", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    expect(ternCalls().find((args) => args[0] === "new")?.slice(0, 2)).toEqual(["new", "session"]);
    await removeRun(spawned.runId);
  });

  async function spawnTern(): Promise<string> {
    installFakeTern();
    const spawned = await spawnAgent({
      muxer: "tern", agent: "claude", prompt: "task", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    await writeRunSignal(spawned.runId, "running", "process");
    return spawned.runId;
  }

  test.each(["closed", "missing"])("records a Tern pane that is %s before completion as cancelled", async (mode) => {
    const runId = await spawnTern();
    process.env.FAKE_TERN_WAIT = mode;
    expect(await waitForAgent({ runId, afterSequence: 0 })).toMatchObject({
      state: "cancelled", source: "process", detail: "Tern pane 4294967298 closed before the launch script reported completion.",
    });
    await removeRun(runId);
  });

  test("records a Tern pane program that exits without a signal as failed", async () => {
    const runId = await spawnTern();
    process.env.FAKE_TERN_WAIT = "exit:137";
    expect(await waitForAgent({ runId, afterSequence: 0 })).toMatchObject({
      state: "failed", source: "process", exitCode: 137,
      detail: "Tern pane 4294967298 program exited before the launch script reported completion.",
    });
    await removeRun(runId);
  });

  test("keeps the launch script's terminal signal when the Tern pane also ends", async () => {
    const runId = await spawnTern();
    await writeRunSignal(runId, "completed", "process", { exitCode: 0 });
    process.env.FAKE_TERN_WAIT = "exit:0";
    expect(await waitForAgent({ runId, afterSequence: 0 })).toMatchObject({ state: "completed", exitCode: 0 });
    await removeRun(runId);
  });

  test.each(["running", "error"])("keeps waiting on the launch script while tern wait is %s", async (mode) => {
    const runId = await spawnTern();
    process.env.FAKE_TERN_WAIT = mode;
    expect(await waitForAgent({ runId, afterSequence: 0, timeoutMs: 100 })).toBeNull();
    await removeRun(runId);
  });

  test("allows an explicit Tern launch without a parent marker in a known target session", async () => {
    installFakeTern();
    delete process.env.TERN_PANE;
    const spawned = await spawnAgent({
      muxer: "tern", agent: "claude", prompt: "task", cwd: root, depth: 1, resultSchema: "test-result/v1",
    });
    expect(spawned.target).toBe("4294967298");
    expect(ternCalls().some((args) => args[0] === "focus")).toBe(false);
    await removeRun(spawned.runId);
  });

  for (const muxer of ["tmux", "zellij", "tern"] as const) {
    test(`propagates context and run identities through ${muxer} without starting an agent`, async () => {
      const commands: string[][] = [];
      process.env.MUXER_SUBAGENT_RUN_ID = "parent-run";
      const capture = prepareFakeAgent();
      const shell = join(root, "sh");
      writeFileSync(shell, `#!/bin/sh\nshift\nexec /bin/sh -c "$1"\n`);
      chmodSync(shell, 0o755);
      if (muxer === "tern") installFakeTern();
      else {
        const executable = join(root, muxer);
        writeFileSync(executable, `#!/usr/bin/env bun\nimport { appendFileSync } from "node:fs";\nappendFileSync(process.env.FAKE_HERDR_LOG, JSON.stringify(process.argv.slice(2)) + "\\n");\nconsole.log("%fake-pane");\n`);
        chmodSync(executable, 0o755);
      }
      let promptFile: string | undefined;
      try {
        const spawned = await spawnAgent({
          muxer, agent: "claude", prompt: "task", cwd: root, depth: 1, resultSchema: "test-result/v1",
        });
        commands.push(...readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line)));
        const launch = commands.find((command) => muxer === "tmux"
          ? command[0] === "split-window"
          : muxer === "tern"
            ? command[0] === "new" && command[1] === "tab"
            : command[0] === "action" && command[1] === "new-pane")?.at(-1);
        if (!launch) throw new Error("Fake muxer did not capture a launch command");
        await deliverResult({ schema: "test-result/v1", status: "failed", checks: ["domain failure"] }, spawned.deliveryContext);
        expect(await waitForAgent({ runId: spawned.runId, afterSequence: 0, timeoutMs: 10 })).toBeNull();
        const child = Bun.spawn([shell, "-c", launch], { env: { ...process.env }, stdout: "pipe", stderr: "pipe" });
        const [exitCode, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]);
        expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: "" });
        const observed = JSON.parse(readFileSync(capture, "utf8"));
        promptFile = observed.promptFile;
        expect(observed).toMatchObject({
          contextFile: spawned.contextFile,
          context: spawned.deliveryContext,
          runId: spawned.runId,
          operationId: spawned.operationId,
          parentRunId: "parent-run",
          role: "child",
          depth: "1",
        });
        expect(await waitForAgent({ runId: spawned.runId, afterSequence: 0 })).toMatchObject({ state: "completed", exitCode: 0 });
        expect(existsSync(observed.promptFile)).toBe(false);
        await removeRun(spawned.runId);
        expect(existsSync(spawned.contextFile)).toBe(true);
        expect((await readDeliveredResult(spawned.deliveryContext)).result).toEqual({
          schema: "test-result/v1", status: "failed", checks: ["domain failure"],
        });
      } finally {
        if (promptFile) rmSync(promptFile, { force: true });
      }
    });
  }
});
