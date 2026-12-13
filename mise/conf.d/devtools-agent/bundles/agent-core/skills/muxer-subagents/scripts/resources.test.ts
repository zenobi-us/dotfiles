// Uses real disposable child processes; never signals a process discovered from cwd.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { observeResources, parseDarwinSnapshot, parseWindowsSnapshot, type ProcessAccess, type ProcessSnapshot, type ProcessSnapshotSource } from "./resources.ts";
import { createRun, readRun, runSignalPath, writeRunSignal } from "./signals.ts";
import { waitForAgent } from "./wait.ts";

let directory: string;
const savedState = process.env.XDG_STATE_HOME;
const children: Bun.Subprocess[] = [];
const servicePids: number[] = [];
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "muxer-resources-"));
  process.env.XDG_STATE_HOME = directory;
});
afterEach(async () => {
  for (const child of children.splice(0)) { child.kill(); await child.exited; }
  for (const pid of servicePids.splice(0)) {
    try { process.kill(pid, "SIGTERM"); }
    catch (error) { if (!(error instanceof Error && "code" in error && error.code === "ESRCH")) throw error; }
  }
  if (savedState === undefined) delete process.env.XDG_STATE_HOME;
  else process.env.XDG_STATE_HOME = savedState;
  await rm(directory, { recursive: true, force: true });
});

test("completion retains owned services until shutdown without claiming unrelated cwd processes", async () => {
  const run = await createRun("tmux", "omp", { cwd: directory, operationId: "phase-review", parentRunId: "parent" });
  const owned = Bun.spawn(["sleep", "30"], { cwd: directory, env: { ...process.env, MUXER_SUBAGENT_RUN_ID: run.runId } });
  const unrelated = Bun.spawn(["sleep", "30"], { cwd: directory, env: { ...process.env, MUXER_SUBAGENT_RUN_ID: "another-run" } });
  children.push(owned, unrelated);
  const running = await observeResources(run.runId);
  expect(running.shutdown).toBe("pending");
  expect(running.processes).toContainEqual(expect.objectContaining({ pid: owned.pid, state: "running", startTicks: expect.stringMatching(/^\d+$/), bootId: expect.any(String) }));
  expect(running.processes.some(item => item.pid === unrelated.pid)).toBe(false);

  await writeRunSignal(run.runId, "completed", "agent");
  expect(await waitForAgent({ runId: run.runId, afterSequence: 0 })).toMatchObject({ state: "completed" });
  expect((await observeResources(run.runId)).shutdown).toBe("pending");
  owned.kill();
  await owned.exited;
  const stopped = await observeResources(run.runId);
  expect(stopped.shutdown).toBe("confirmed");
  expect(stopped.processes.find(item => item.pid === owned.pid)?.state).toBe("stopped");
  expect((await readRun(run.runId)).manifest).toMatchObject({ cwd: directory, operationId: "phase-review", parentRunId: "parent" });
  expect(() => process.kill(unrelated.pid, 0)).not.toThrow();
});

test("an empty registry does not prove shutdown", async () => {
  const run = await createRun("tmux", "omp");
  expect(await observeResources(run.runId)).toMatchObject({ shutdown: "unconfirmed", processes: [] });
});

test("PID reuse cannot claim or signal the current unrelated process", async () => {
  const run = await createRun("tmux", "omp");
  const unrelated = Bun.spawn(["sleep", "30"], { env: { ...process.env, MUXER_SUBAGENT_RUN_ID: "another-run" } });
  children.push(unrelated);
  const stat = await readFile(`/proc/${unrelated.pid}/stat`, "utf8");
  const ticks = stat.slice(stat.lastIndexOf(")") + 2).trim().split(/\s+/)[19]!;
  const bootId = (await readFile("/proc/sys/kernel/random/boot_id", "utf8")).trim();
  await writeFile(join(dirname(runSignalPath(run.runId)), "resources.json"), JSON.stringify({
    schemaVersion: "muxer-resources/v2", runId: run.runId, observedAt: new Date().toISOString(), shutdown: "pending",
    processes: [{ pid: unrelated.pid, bootId, startTicks: String(BigInt(ticks) + 1n), command: "old-owner", state: "running" }],
  }));
  const result = await observeResources(run.runId);
  expect(result).toMatchObject({ shutdown: "confirmed", processes: [{ pid: unrelated.pid, command: "old-owner", state: "stopped" }] });
  expect(() => process.kill(unrelated.pid, 0)).not.toThrow();
});

test("immutable ownership survives a stale observation overwriting the summary", async () => {
  const run = await createRun("tmux", "omp");
  const owned = Bun.spawn(["sleep", "30"], { env: { ...process.env, MUXER_SUBAGENT_RUN_ID: run.runId } });
  children.push(owned);
  await observeResources(run.runId);
  await writeFile(join(dirname(runSignalPath(run.runId)), "resources.json"), JSON.stringify({
    schemaVersion: "muxer-resources/v2", runId: run.runId, observedAt: new Date().toISOString(), shutdown: "unconfirmed", processes: [],
  }));
  owned.kill();
  await owned.exited;
  expect(await observeResources(run.runId)).toMatchObject({ shutdown: "confirmed", processes: [expect.objectContaining({ pid: owned.pid, state: "stopped" })] });
});

test("a worker descendant remains owned after its launcher exits", async () => {
  const run = await createRun("tmux", "omp");
  const launcher = Bun.spawn(["/bin/sh", "-c", 'sleep 30 & echo "$!"; wait'], {
    env: { ...process.env, MUXER_SUBAGENT_RUN_ID: run.runId }, stdout: "pipe",
  });
  children.push(launcher);
  const reader = launcher.stdout.getReader();
  const first = await reader.read();
  reader.releaseLock();
  const servicePid = Number(new TextDecoder().decode(first.value).trim());
  if (!Number.isSafeInteger(servicePid) || servicePid <= 0) throw new Error("Launcher did not report its service PID");
  servicePids.push(servicePid);
  await observeResources(run.runId);
  launcher.kill("SIGKILL");
  await launcher.exited;
  const remaining = await observeResources(run.runId);
  expect(remaining.shutdown).toBe("pending");
  expect(remaining.processes).toContainEqual(expect.objectContaining({ pid: launcher.pid, state: "stopped" }));
  expect(remaining.processes).toContainEqual(expect.objectContaining({ pid: servicePid, state: "running" }));
});

for (const uncertainty of ["unrelated", "registered", "tagged"] as const) {
  test(`permission failures stay scoped to ${uncertainty} processes`, async () => {
    const run = await createRun("tmux", "omp");
    let stopped = false;
    const denied = () => Object.assign(new Error("Permission denied"), { code: "EACCES" });
    const access: ProcessAccess = {
      async readdir() { return ["11", "22"]; },
      async readlink() { return directory; },
      async readFile(path) {
        if (path === "/proc/sys/kernel/random/boot_id") return "00000000-0000-4000-8000-000000000000";
        if (path === "/proc/11/stat") {
          if (stopped && uncertainty === "registered") throw denied();
          return `11 (owned) ${stopped ? "Z" : "S"} 1 ${"0 ".repeat(17)}123`;
        }
        if (path === "/proc/11/environ") {
          if (stopped) throw denied();
          return `MUXER_SUBAGENT_RUN_ID=${run.runId}\0`;
        }
        if (path === "/proc/22/stat") throw denied();
        if (path === "/proc/22/environ") return uncertainty === "tagged" ? `MUXER_SUBAGENT_RUN_ID=${run.runId}\0` : "";
        throw new Error("Unexpected process fixture path");
      },
    };
    expect((await observeResources(run.runId, undefined, access)).shutdown).toBe("pending");
    stopped = true;
    const result = await observeResources(run.runId, undefined, access);
    expect(result.shutdown).toBe(uncertainty === "unrelated" ? "confirmed" : "unconfirmed");
    expect(result.processes[0]?.state).toBe(uncertainty === "registered" ? "unconfirmed" : "stopped");
  });
}

test("an in-process launcher registers its own PID", async () => {
  const run = await createRun("tern", "omp");
  const saved = process.env.MUXER_SUBAGENT_RUN_ID;
  process.env.MUXER_SUBAGENT_RUN_ID = run.runId;
  try {
    const result = await observeResources(run.runId, process.pid);
    expect(result.processes).toContainEqual(expect.objectContaining({ pid: process.pid, state: "running" }));
  } finally {
    if (saved === undefined) delete process.env.MUXER_SUBAGENT_RUN_ID;
    else process.env.MUXER_SUBAGENT_RUN_ID = saved;
  }
});

describe("snapshot process sources", () => {
  const bootId = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0";
  function source(processes: ProcessSnapshot[]): ProcessSnapshotSource {
    return { kind: "snapshot", snapshot: async () => ({ bootId, processes }) };
  }
  const launcher: ProcessSnapshot = { pid: 40, parentPid: 1, bootId, startTicks: "100", command: "bun.exe", state: "running" };
  const agent: ProcessSnapshot = { pid: 41, parentPid: 40, bootId, startTicks: "101", command: "claude.exe", state: "running" };
  const unrelated: ProcessSnapshot = { pid: 50, parentPid: 1, bootId, startTicks: "102", command: "claude.exe", state: "running" };

  test("claim the registered launcher and its descendants, then confirm their absence", async () => {
    const run = await createRun("tern", "omp");
    const saved = process.env.MUXER_SUBAGENT_RUN_ID;
    process.env.MUXER_SUBAGENT_RUN_ID = run.runId;
    try {
      const running = await observeResources(run.runId, process.pid, source([{ ...launcher, pid: process.pid }, { ...agent, parentPid: process.pid }, unrelated]));
      expect(running.shutdown).toBe("pending");
      expect(running.processes.map(item => item.pid).sort()).toEqual([41, process.pid].sort());
      const stopped = await observeResources(run.runId, undefined, source([unrelated]));
      expect(stopped).toMatchObject({ shutdown: "confirmed" });
      expect(stopped.processes.every(item => item.state === "stopped")).toBe(true);
    } finally {
      if (saved === undefined) delete process.env.MUXER_SUBAGENT_RUN_ID;
      else process.env.MUXER_SUBAGENT_RUN_ID = saved;
    }
  });

  test("a failed snapshot leaves shutdown unconfirmed", async () => {
    const run = await createRun("tern", "omp");
    const failing: ProcessSnapshotSource = { kind: "snapshot", snapshot: async () => { throw new Error("powershell unavailable"); } };
    expect(await observeResources(run.runId, undefined, failing)).toMatchObject({ shutdown: "unconfirmed", processes: [] });
  });

  test("parses a Windows CIM snapshot with exact 64-bit times", () => {
    const parsed = parseWindowsSnapshot(JSON.stringify({
      boot: "134089344000000001",
      processes: [
        { pid: 4, ppid: 0, name: "System", start: "0" },
        { pid: 812, ppid: 4, name: "claude.exe", start: "134089344123456789" },
      ],
    }));
    expect(parsed.bootId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(parseWindowsSnapshot(JSON.stringify({ boot: "134089344000000001", processes: [] })).bootId).toBe(parsed.bootId);
    expect(parsed.processes).toContainEqual({ pid: 812, parentPid: 4, bootId: parsed.bootId, startTicks: "134089344123456789", command: "claude.exe", state: "running" });
  });

  test("excludes the observer process from a snapshot", () => {
    const windows = parseWindowsSnapshot(JSON.stringify({ boot: "1", processes: [{ pid: 9, ppid: 4, name: "powershell.exe", start: "7" }, { pid: 10, ppid: 4, name: "a.exe", start: "8" }] }), 9);
    expect(windows.processes.map(item => item.pid)).toEqual([10]);
    const darwin = parseDarwinSnapshot("  9 4 R Thu Dec 10 10:00:00 2026 ps\n  10 4 S Thu Dec 10 10:00:00 2026 a\n", "{ sec = 1 }", 9);
    expect(darwin.processes.map(item => item.pid)).toEqual([10]);
  });

  test("parses a single-process Windows snapshot", () => {
    const parsed = parseWindowsSnapshot(JSON.stringify({ boot: "1", processes: { pid: 9, ppid: 4, name: "a.exe", start: "7" } }));
    expect(parsed.processes).toHaveLength(1);
  });

  test("parses a macOS ps snapshot", () => {
    const parsed = parseDarwinSnapshot(
      "  812     1 Ss   Thu Dec 10 10:00:00 2026     /usr/bin/claude code\n  813   812 Z    Thu Dec 10 10:00:05 2026     sleep\n",
      "{ sec = 1765300000, usec = 12345 } Thu Dec 10 00:00:00 2026",
    );
    expect(parsed.processes).toEqual([
      { pid: 812, parentPid: 1, bootId: parsed.bootId, startTicks: String(Date.parse("Thu Dec 10 10:00:00 2026") / 1000), command: "/usr/bin/claude code", state: "running" },
      { pid: 813, parentPid: 812, bootId: parsed.bootId, startTicks: String(Date.parse("Thu Dec 10 10:00:05 2026") / 1000), command: "sleep", state: "stopped" },
    ]);
  });
});
