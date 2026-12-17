import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { deliverResult, readDeliveredResult } from "../../result-delivery/scripts/delivery.ts";
import { readRun } from "./signals.ts";
import { spawnAgent } from "./spawn.ts";
import { waitForAgent } from "./wait.ts";

type Session = { id: number | string; name?: string; shown: boolean; tabs: Array<{ id: number; shown: boolean; blocks: Array<{ id: number; cwd: string; focused: boolean }> }> };
interface FakeState {
  sessions: Session[];
  calls: string[][];
  launches: string[][];
  response?: unknown;
  failure?: string;
  focusFailure?: boolean;
}

const fakeTern = `#!${process.execPath}
import { readFileSync, watch, writeFileSync } from "node:fs";
const file = process.env.FAKE_TERN_STATE;
const state = JSON.parse(readFileSync(file, "utf8"));
const args = process.argv.slice(2);
state.calls.push(args);
writeFileSync(file, JSON.stringify(state));
if (args[0] === "ls" && args[1] === "--json") {
  console.log(JSON.stringify({ sessions: state.sessions, detached: [] }));
} else if (args[0] === "new") {
  const boundary = args.indexOf("--");
  if (boundary < 0 || args[boundary + 1] !== "sh" || args[boundary + 2] !== "-lc" || args.length !== boundary + 4) throw new Error("Expected a fresh shell wrapper");
  state.launches.push(args.slice(boundary + 1));
  const cwd = args[args.indexOf("--cwd") + 1];
  const id = 8589934594 + state.launches.length - 1;
  const sessionId = args[1] === "tab" ? args[2] : 4294967297;
  if (!state.failure) {
    const tab = { id: id + 100, shown: true, blocks: [{ id, cwd, focused: true }] };
    if (args[1] === "session") state.sessions.push({ id: sessionId, shown: true, tabs: [tab] });
    else state.sessions.find((session) => String(session.id) === sessionId).tabs.push(tab);
  }
  writeFileSync(file, JSON.stringify(state));
  if (state.failure) { console.error(state.failure); process.exit(1); }
  if (state.response === "invalid-json") console.log("not JSON");
  else console.log(JSON.stringify(state.response ?? { session: sessionId, tab: id + 100, block: id }));
} else if (args[0] === "focus" && args[2] === "--json") {
  if (state.focusFailure) { console.error("focus failed"); process.exit(1); }
  console.log(JSON.stringify({ block: Number(args[1]) }));
} else {
  if (args[0] === "wait") {
    watch(file, () => {});
    await new Promise(() => {});
  }
  throw new Error("Unexpected Tern command");
}
`;

const deliveryModule = new URL("../../result-delivery/scripts/delivery.ts", import.meta.url).href;
const fakeAgent = `#!${process.execPath}
import { readFileSync, writeFileSync } from "node:fs";
import { loadDeliveryContext, deliverResult } from ${JSON.stringify(deliveryModule)};
const context = await loadDeliveryContext();
const promptFile = process.argv.at(-1).slice(1);
writeFileSync(process.env.FAKE_TERN_CAPTURE, JSON.stringify({
  argv: process.argv.slice(2), cwd: process.cwd(), context,
  contextFile: process.env.RESULT_DELIVERY_CONTEXT,
  runId: process.env.MUXER_SUBAGENT_RUN_ID,
  parentRunId: process.env.MUXER_SUBAGENT_PARENT_RUN_ID,
  depth: process.env.MUXER_SUBAGENT_DEPTH,
  role: process.env.MUXER_SUBAGENT_ROLE,
  promptFile, prompt: readFileSync(promptFile, "utf8"),
}));
if (process.env.FAKE_TERN_DELIVER === "1") await deliverResult({ schema: context.target.schema, status: "failed", checks: ["domain rejection"] }, context);
process.exit(Number(process.env.FAKE_TERN_EXIT ?? 0));
`;

describe("Tern fresh-session launch", () => {
  let root: string;
  let cwd: string;
  let stateFile: string;
  const keys = ["PATH", "TMPDIR", "XDG_STATE_HOME", "TERN_PANE", "TERN_WINDOW_KEY", "FAKE_TERN_STATE", "FAKE_TERN_CAPTURE", "FAKE_TERN_EXIT", "FAKE_TERN_DELIVER", "RESULT_DELIVERY_CONTEXT", "MUXER_SUBAGENT_RUN_ID", "MUXER_SUBAGENT_PARENT_RUN_ID", "MUXER_SUBAGENT_ROLE", "MUXER_SUBAGENT_DEPTH", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_NOSYSTEM"];
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    root = mkdtempSync(join(tmpdir(), "tern-test-"));
    cwd = join(root, "work tree's $literal; target");
    mkdirSync(cwd);
    stateFile = join(root, "tern.json");
    for (const [name, content] of Object.entries({ tern: fakeTern, omp: fakeAgent, sh: '#!/bin/sh\nshift\nexec /bin/sh -c "$1"\n' })) {
      const file = join(root, name);
      writeFileSync(file, content);
      chmodSync(file, 0o755);
    }
    for (const key of keys) delete process.env[key];
    process.env.PATH = `${root}:/usr/bin:/bin`;
    process.env.TMPDIR = root;
    process.env.XDG_STATE_HOME = join(root, "state's spool");
    process.env.FAKE_TERN_STATE = stateFile;
    process.env.FAKE_TERN_CAPTURE = join(root, "agent.json");
    process.env.TERN_PANE = "4294967305";
    process.env.GIT_CONFIG_GLOBAL = "/dev/null";
    process.env.GIT_CONFIG_NOSYSTEM = "1";
    configure([]);
  });

  afterEach(() => {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    rmSync(root, { recursive: true, force: true });
  });

  function configure(sessions: Session[], extra: Partial<FakeState> = {}): void {
    writeFileSync(stateFile, JSON.stringify({ sessions, calls: [], launches: [], ...extra }));
  }

  function state(): FakeState { return JSON.parse(readFileSync(stateFile, "utf8")); }

  function session(id: number, directory: string, shown = false): Session {
    return { id, shown, tabs: [{ id: id + 100, shown, blocks: [{ id: id + 200, cwd: directory, focused: true }] }] };
  }

  function git(directory: string, ...args: string[]): void {
    const result = Bun.spawnSync(["git", "-C", directory, "-c", "user.name=test", "-c", "user.email=test@example.invalid", ...args]);
    if (result.exitCode !== 0) throw new Error(result.stderr.toString());
  }

  // A repository on main with two feature worktrees: <root>/repo, <root>/repo.worktrees/{a,b}.
  function repository(): { main: string; a: string; b: string } {
    const main = join(root, "repo");
    mkdirSync(main);
    git(main, "init", "--quiet", "-b", "main");
    git(main, "commit", "--quiet", "--allow-empty", "-m", "init");
    const a = join(root, "repo.worktrees", "a"), b = join(root, "repo.worktrees", "b");
    git(main, "worktree", "add", "--quiet", "-b", "feat/a", a);
    git(main, "worktree", "add", "--quiet", "-b", "feat/b", b);
    return { main, a, b };
  }

  function spawn(target = cwd) {
    return spawnAgent({ muxer: "tern", agent: "omp", prompt: "quoted 'task' $HOME; do not expand", cwd: target, depth: 1, resultSchema: "tern-result/v1", operationId: "operation-123" });
  }

  async function executeWrapper(index = 0): Promise<{ exitCode: number; stderr: string }> {
    const command = state().launches[index];
    const child = Bun.spawn([join(root, command[0]), ...command.slice(1)], { env: { ...process.env }, stdout: "pipe", stderr: "pipe" });
    const [exitCode, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]);
    return { exitCode, stderr };
  }

  test("reuses the canonical target session rather than the parent or shown session", async () => {
    const alias = join(root, "target-alias");
    symlinkSync(cwd, alias);
    configure([session(10, root, true), session(20, alias), session(30, join(root, "deleted"))]);
    const spawned = await spawn();
    expect(spawned.target).toBe("8589934594");
    expect(state().calls.slice(0, 3)).toEqual([
      ["ls", "--json"],
      ["new", "tab", "20", "--cwd", cwd, "--keep-open", "--json", "--", ...state().launches[0]],
      ["focus", "4294967305", "--json"],
    ]);
  });

  test("creates a named session once and fresh tabs thereafter without replacing old blocks", async () => {
    configure([session(10, root, true)]);
    const first = await spawn();
    const second = await spawn();
    const creations = state().calls.filter((args) => args[0] === "new");
    expect(creations[0].slice(0, 3)).toEqual(["new", "session", basename(cwd)]);
    expect(creations[1].slice(0, 3)).toEqual(["new", "tab", "4294967297"]);
    expect(second.target).not.toBe(first.target);
    expect(state().sessions[0]).toEqual(session(10, root, true));
  });

  test("rejects ambiguous sessions before launching", async () => {
    configure([session(10, cwd), session(20, cwd + "/./")]);
    await expect(spawn()).rejects.toThrow("Multiple Tern sessions");
    expect(state().calls).toEqual([["ls", "--json"]]);
  });

  test("places a worktree in the session that holds the default-branch checkout", async () => {
    const repo = repository();
    configure([session(10, root, true), session(20, repo.b), session(30, repo.main)]);
    await spawn(repo.a);
    expect(state().calls[1].slice(0, 3)).toEqual(["new", "tab", "30"]);
  });

  test("falls back to any session in the repository when none holds the default branch", async () => {
    const repo = repository();
    configure([session(10, root, true), session(20, repo.b)]);
    await spawn(repo.a);
    expect(state().calls[1].slice(0, 3)).toEqual(["new", "tab", "20"]);
  });

  test("creates a session named after the repository when no session relates to it", async () => {
    const repo = repository();
    configure([session(10, root, true)]);
    await spawn(repo.a);
    await spawn(repo.b);
    const creations = state().calls.filter((args) => args[0] === "new");
    expect(creations[0].slice(0, 3)).toEqual(["new", "session", "repo"]);
    expect(creations[1].slice(0, 3)).toEqual(["new", "tab", "4294967297"]);
  });

  test("breaks default-branch ties by repository name, then repository block count, then lowest ID", async () => {
    const repo = repository();
    const crowded: Session = { id: 40, shown: false, tabs: [session(40, repo.main).tabs[0], session(41, repo.b).tabs[0]] };
    const placed = async (sessions: Session[]) => {
      configure(sessions);
      await spawn(repo.a);
      return state().calls[1].slice(0, 3);
    };
    expect(await placed([session(30, repo.main, true), crowded, { ...session(50, repo.main), name: "Repo" }])).toEqual(["new", "tab", "50"]);
    expect(await placed([session(30, repo.main, true), crowded])).toEqual(["new", "tab", "40"]);
    expect(await placed([session(60, repo.main), session(30, repo.main)])).toEqual(["new", "tab", "30"]);
  });

  test("restores the uniquely shown focused block when no parent marker is exported", async () => {
    delete process.env.TERN_PANE;
    process.env.TERN_WINDOW_KEY = "";
    configure([session(10, root, true), session(20, cwd)]);
    await spawn();
    expect(state().calls.at(-1)).toEqual(["focus", "210", "--json"]);
  });

  test("does not guess focus when shown parent blocks are ambiguous", async () => {
    delete process.env.TERN_PANE;
    configure([session(10, root, true), session(20, root, true)]);
    await spawn();
    expect(state().calls.some((args) => args[0] === "focus")).toBe(false);
  });

  test.each([
    "invalid-json",
    { session: 4294967297, tab: 8589934593 },
    { session: 4294967297, tab: 8589934593, block: Number.MAX_SAFE_INTEGER + 1 },
    { session: 4294967297, tab: "-1", block: 8589934594 },
  ])("retains malformed creation response %j without a second launch", async (response) => {
    configure([], { response });
    await expect(spawn()).rejects.toThrow("retained run");
    expect(state().launches).toHaveLength(1);
    expect(state().calls.at(-1)).toEqual(["focus", "4294967305", "--json"]);
  });

  test("retains a failed CLI launch and restores focus without retrying", async () => {
    configure([], { failure: "creation failed" });
    await expect(spawn()).rejects.toThrow("creation failed");
    expect(state().launches).toHaveLength(1);
    expect(state().calls.at(-1)).toEqual(["focus", "4294967305", "--json"]);
  });

  test("reports focus failure without creating another child", async () => {
    configure([], { focusFailure: true });
    await expect(spawn()).rejects.toThrow("focus failed");
    expect(state().launches).toHaveLength(1);
  });

  test("accepts safe string IDs without truncating real protocol addresses", async () => {
    configure([], { response: { session: "4294967297", tab: "8589934593", block: "8589934594" } });
    expect((await spawn()).target).toBe("8589934594");
  });

  test("rejects a mismatched created session without launching again", async () => {
    configure([session(20, cwd)], { response: { session: 30, tab: 8589934593, block: 8589934594 } });
    await expect(spawn()).rejects.toThrow("unexpected session");
    expect(state().launches).toHaveLength(1);
    expect(state().calls.at(-1)).toEqual(["focus", "4294967305", "--json"]);
  });

  test.each([0, 7])("runs the quoted wrapper with typed delivery and separate process status %i", async (exitCode) => {
    process.env.MUXER_SUBAGENT_RUN_ID = "parent-run";
    process.env.FAKE_TERN_EXIT = String(exitCode);
    process.env.FAKE_TERN_DELIVER = "1";
    const spawned = await spawn();
    // An artifact alone cannot complete a process-backed Tern run.
    await deliverResult({ schema: "tern-result/v1", status: "failed", checks: ["domain rejection"] }, spawned.deliveryContext);
    expect(await waitForAgent({ runId: spawned.runId, afterSequence: 0, timeoutMs: 10 })).toBeNull();
    expect(await executeWrapper()).toEqual({ exitCode, stderr: "" });
    const observed = JSON.parse(readFileSync(process.env.FAKE_TERN_CAPTURE!, "utf8"));
    expect(observed).toMatchObject({
      cwd,
      context: spawned.deliveryContext, contextFile: spawned.contextFile,
      runId: spawned.runId, parentRunId: "parent-run", depth: "1", role: "child",
    });
    expect(observed.prompt).toContain("quoted 'task' $HOME; do not expand");
    expect(existsSync(observed.promptFile)).toBe(false);
    expect(await waitForAgent({ runId: spawned.runId, afterSequence: 0 })).toMatchObject({ state: exitCode === 0 ? "completed" : "failed", exitCode });
    expect((await readRun(spawned.runId)).manifest.target).toBe(spawned.target);
    expect((await readDeliveredResult(spawned.deliveryContext)).result).toEqual({ schema: "tern-result/v1", status: "failed", checks: ["domain rejection"] });
    expect(state().calls.some((args) => ["run", "capture", "close"].includes(args[0]))).toBe(false);
  });
});
