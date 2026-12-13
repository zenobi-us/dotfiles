// Runs the real launcher with disposable shell agents; never starts an AI agent.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareLaunch } from "./shell-launch.ts";
import { createRun, readRun } from "./signals.ts";
import type { LaunchRequest } from "./modules/types.ts";

const launcher = fileURLToPath(new URL("./launch.ts", import.meta.url));
let root: string;
const savedState = process.env.XDG_STATE_HOME;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "muxer-launch-"));
  process.env.XDG_STATE_HOME = join(root, "state");
});

afterEach(() => {
  if (savedState === undefined) delete process.env.XDG_STATE_HOME;
  else process.env.XDG_STATE_HOME = savedState;
  rmSync(root, { recursive: true, force: true });
});

async function request(argv: string[]): Promise<LaunchRequest> {
  const run = await createRun("tern", "claude", { cwd: root });
  const handoff = mkdtempSync(join(tmpdir(), "muxer-subagents-"));
  const promptFile = join(handoff, "prompt.md");
  writeFileSync(promptFile, "task", { mode: 0o600 });
  return {
    runId: run.runId, cwd: root, depth: 1, promptFile,
    environment: { XDG_STATE_HOME: join(root, "state"), MUXER_SUBAGENT_RUN_ID: run.runId, MUXER_SUBAGENT_ROLE: "child" },
    agent: { id: "claude", argv },
  };
}

async function launch(launchRequest: LaunchRequest, signal?: NodeJS.Signals): Promise<number> {
  const argv = prepareLaunch(launchRequest, "linux");
  const child = Bun.spawn(argv, { env: { ...process.env }, stdout: "pipe", stderr: "pipe" });
  if (signal) {
    while ((await readRun(launchRequest.runId)).signal.state !== "running") await Bun.sleep(20);
    child.kill(signal);
  }
  return child.exited;
}

test("POSIX launches keep the login shell and exec the launcher", async () => {
  const launchRequest = await request(["true"]);
  const argv = prepareLaunch(launchRequest, "linux");
  const spec = join(launchRequest.promptFile, "..", "launch.json");
  expect(argv).toEqual(["sh", "-lc", `exec '${process.execPath}' '${launcher}' '${spec}'`]);
  expect(statSync(spec).mode & 0o777).toBe(0o600);
  expect(JSON.parse(readFileSync(spec, "utf8"))).toEqual({
    runId: launchRequest.runId, cwd: root, depth: 1, promptFile: launchRequest.promptFile,
    environment: launchRequest.environment, argv: ["true"],
  });
});

test("Windows launches start the launcher without a shell", async () => {
  const launchRequest = await request(["claude.exe"]);
  const spec = join(launchRequest.promptFile, "..", "launch.json");
  expect(prepareLaunch(launchRequest, "win32")).toEqual([process.execPath, launcher, spec]);
});

test.each([[0, "completed"], [3, "failed"]] as const)("maps agent exit %i to %s and removes the handoff", async (code, state) => {
  const launchRequest = await request(["sh", "-c", `test "$MUXER_SUBAGENT_DEPTH" = 1 && test "$PWD" = "${root}" || exit 99; exit ${code}`]);
  expect(await launch(launchRequest)).toBe(code);
  expect((await readRun(launchRequest.runId)).signal).toMatchObject({ state, source: "process", exitCode: code });
  expect(existsSync(join(launchRequest.promptFile, ".."))).toBe(false);
});

test("a launcher signal is recorded as cancelled after the agent ends", async () => {
  const launchRequest = await request(["sh", "-c", "sleep 0.3"]);
  expect(await launch(launchRequest, "SIGTERM")).toBe(143);
  expect((await readRun(launchRequest.runId)).signal).toMatchObject({ state: "cancelled", exitCode: 143 });
  expect(existsSync(launchRequest.promptFile)).toBe(false);
});

test("an agent killed by a signal fails with the shell's status", async () => {
  const launchRequest = await request(["sh", "-c", "kill -9 $$"]);
  expect(await launch(launchRequest)).toBe(137);
  expect((await readRun(launchRequest.runId)).signal).toMatchObject({ state: "failed", exitCode: 137 });
});

test("a missing agent fails like the shell's command-not-found status", async () => {
  const launchRequest = await request(["muxer-subagents-no-such-agent"]);
  expect(await launch(launchRequest)).toBe(127);
  expect((await readRun(launchRequest.runId)).signal).toMatchObject({ state: "failed", exitCode: 127 });
});

test("a hangup that arrives just after the agent dies is recorded as cancelled", async () => {
  // A Windows pane close kills the agent and hangs up the launcher in the same millisecond.
  const launchRequest = await request(["sh", "-c", 'launcher=$PPID; (sleep 0.03; kill -HUP "$launcher") & exit 58']);
  expect(await launch(launchRequest)).toBe(129);
  expect((await readRun(launchRequest.runId)).signal).toMatchObject({ state: "cancelled", exitCode: 129 });
});

test.each([[0, false, 0], [7, false, 7], [0, true, 143]] as const)(
  "preserves agent completion and cleans up after exit %i with cancellation %s",
  async (code, cancelled, expectedStatus) => {
    const agent = join(root, "completed-agent.ts");
    writeFileSync(agent, `
import { writeRunSignal } from ${JSON.stringify(new URL("./signals.ts", import.meta.url).href)};
await writeRunSignal(process.env.MUXER_SUBAGENT_RUN_ID!, "completed", "agent", { detail: "Typed result accepted" });
${cancelled ? 'process.kill(process.ppid, "SIGTERM");' : ""}
process.exit(${code});
`);
    const launchRequest = await request([process.execPath, agent]);
    expect(await launch(launchRequest)).toBe(expectedStatus);
    expect((await readRun(launchRequest.runId)).signal).toMatchObject({
      state: "completed", source: "agent", detail: "Typed result accepted",
    });
    expect(existsSync(launchRequest.promptFile)).toBe(false);
    expect(existsSync(join(launchRequest.promptFile, "..", "launch.json"))).toBe(false);
    expect(existsSync(join(launchRequest.promptFile, ".."))).toBe(false);
  },
);
