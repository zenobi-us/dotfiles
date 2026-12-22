import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnAgent } from "./spawn.ts";
import { agents } from "./modules/index.ts";
import { LiveRuntime, probeRuntime } from "./runtime/live.ts";
import { type LaunchSelection, readCheck, readSelection, saveCheck } from "./runtime/selection.ts";
import { readRun, removeRun } from "./signals.ts";
import { readRunEvidence } from "./evidence.ts";
import { publishFixture } from "./runtime/fixture-output.ts";

const fakeMuxer = `#!${process.execPath}
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2), name = process.argv[1].split("/").at(-1), root = process.env.FIXTURE_ROOT;
process.chdir(root);
appendFileSync(root + "/calls", JSON.stringify({ name, args }) + "\\n");
function launch(argv, environment = {}) {
  // Keep the fixture PATH; login-shell behavior has separate launcher tests.
  if (argv[0] === "sh" && argv[1] === "-lc") argv[1] = "-c";
  const child = Bun.spawn(argv, { env: { ...process.env, ...(process.env.FIXTURE_DAEMON_RUNTIME_DIR ? { XDG_RUNTIME_DIR: process.env.FIXTURE_DAEMON_RUNTIME_DIR } : {}), ...environment }, stdout: "ignore", stderr: "ignore", stdin: "ignore" });
  child.unref();
}
if (name === "herdr") {
  if (args[0] === "worktree") console.log(JSON.stringify({ result: { worktrees: [{ path: process.cwd(), open_workspace_id: "w1" }] } }));
  else if (args[0] === "tab") {
    const environment = Object.fromEntries(args.flatMap((value, index) => args[index-1] === "--env" ? [[value.slice(0, value.indexOf("=")), value.slice(value.indexOf("=")+1)]] : []));
    writeFileSync(root + "/environment", JSON.stringify(environment)); console.log(JSON.stringify({ result: { pane_id: "w1:p1" } }));
  } else if (args[0] === "agent" && args[1] === "start") {
    const delimiter = args.indexOf("--");
    if (delimiter < 0) throw new Error("Missing Herdr argument delimiter");
    launch([process.env.FIXTURE_AGENT, ...args.slice(delimiter + 1)], JSON.parse(readFileSync(root + "/environment", "utf8"))); console.log("{}");
  } else process.exit(1);
} else if (name === "herdr-app") {
  if (process.env.FIXTURE_FAIL === "1") throw new Error("fixture launch failure");
  if (args[0] === "ls") console.log(JSON.stringify({ spaces: [{ id: "space", folder: process.cwd(), tabs: [{ terminals: [{ terminal: "parent" }] }] }] }));
  else { const request = JSON.parse(args[2]); const argv = request.argv.slice(1); let i = 0; const environment = {}; for (; i < argv.length && argv[i].includes("="); i++) { const split = argv[i].indexOf("="); environment[argv[i].slice(0, split)] = argv[i].slice(split+1); } launch(argv.slice(i), environment); console.log(JSON.stringify({ terminal: "child" })); }
} else if (name === "tern") {
  if (args[0] === "ls") console.log(JSON.stringify({ sessions: [{ id: 1, shown: true, tabs: [{ id: 2, shown: true, blocks: [{ id: 3, cwd: process.cwd(), focused: true }] }] }], detached: [] }));
  else if (args[0] === "new") { launch(args.slice(args.indexOf("--") + 1)); console.log(JSON.stringify({ session: 1, tab: 4, block: 5 })); }
  else if (args[0] === "focus") console.log("{}");
  else process.exit(1);
} else if (name === "tmux") { launch(args.slice(args.indexOf("sh"))); console.log("%2"); }
else if (name === "zellij") { if (args[1] === "new-pane") launch(args.slice(args.indexOf("--") + 1)); }
`;
let root: string, caller: LiveRuntime, selection: LaunchSelection;
const saved = { ...process.env };
const model = { provider: "provider's id", model: "model with 'quotes'" };
async function file(path: string): Promise<string> {
  // The event releases this promise. The timer is only a deadlock deadline.
  const changed = Promise.withResolvers<void>();
  const watcher = watch(root, (_event, name) => { if (name === path.slice(root.length + 1)) changed.resolve(); });
  const timer = setTimeout(() => changed.reject(new Error(`No fixture output: ${path}`)), 5000);
  try { if (!existsSync(path)) await changed.promise; return readFileSync(path, "utf8"); }
  finally { clearTimeout(timer); watcher.close(); }
}
beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "selection-fixture-"));
  const bin = join(root, "bin"); mkdirSync(bin);
  for (const name of ["herdr", "herdr-app", "tern", "tmux", "zellij"]) { writeFileSync(join(bin, name), fakeMuxer); chmodSync(join(bin, name), 0o755); }
  for (const name of ["omp", "pi"]) {
    writeFileSync(join(bin, name), `#!/bin/sh\nexec '${process.execPath}' '${join(import.meta.dir, "runtime/worker-fixture.ts")}' "$@"\n`); chmodSync(join(bin, name), 0o755);
  }
  Object.assign(process.env, { PATH: `${bin}:${saved.PATH}`, XDG_RUNTIME_DIR: root, XDG_STATE_HOME: join(root, "state"), FIXTURE_ROOT: root, FIXTURE_PREFIX: join(root, "worker"), FIXTURE_AGENT: "omp", HC_TERMINAL_ID: "parent", TERN_PANE: "3", HERDR_APP_BIN: join(bin, "herdr-app") });
  delete process.env.RESULT_DELIVERY_CONTEXT; delete process.env.MUXER_SUBAGENT_RUN_ID;
  caller = new LiveRuntime("omp", "19.4.9");
  const state = await caller.refresh({ session: () => "caller", model: () => model, resolve: () => model });
  selection = { requested: "small", source: "phase", caller: { agent: state.agent, version: state.version, session: state.session, instance: state.instance }, native: { model: "@native" }, expected: model, workerVersion: "19.4.9" };
});
afterEach(async () => {
  if (existsSync(join(root, "worker.effect")) && !existsSync(join(root, "worker.stopped"))) { publishFixture(join(root, "command"), "stop"); await file(join(root, "worker.stopped")); }
  await caller.close();
  for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
  Object.assign(process.env, saved);
  rmSync(root, { recursive: true, force: true });
});
for (const muxer of ["herdr", "herdr-app", "tern", "tmux", "zellij"] as const) for (const [agent, version] of [["omp", "19.4.9"], ["omp", "19.7.0"], ["pi", "0.83.0"]] as const) {
  test(`native API fixture observes ${agent} ${version} child argv and startup on ${muxer}`, async () => {
    process.env.FIXTURE_AGENT = agent;
    process.env.FIXTURE_OMP_VERSION = version;
    const chosen = { ...selection, ...(agent === "pi" ? { native: model } : {}), workerVersion: version };
    const result = await spawnAgent({ muxer, agent, prompt: "Implement the unique authorized fixture operation", cwd: root, depth: 1, resultSchema: "fixture/v1", selection: chosen });
    expect((await readSelection(result.runId))?.selection).toEqual(chosen);
    const startup = await readCheck(result.runId, "startup");
    expect(startup).toMatchObject({ status: "accepted", state: { observed: model, agent, version } });
    expect(startup!.state!.instance).not.toBe(selection.caller.instance);
    expect(await readCheck(result.runId, "released")).toMatchObject({ status: "accepted" });
    const args = JSON.parse(await file(join(root, "worker.argv")));
    expect(args.cwd).toBe(root);
    expect(args.argv.slice(0, agent === "omp" ? 2 : 4)).toEqual(agent === "omp" ? ["--model", "@native"] : ["--provider", model.provider, "--model", model.model]);
    expect(args.argv.at(-2)).toBe("--");
    expect(args.argv.at(-1)).toStartWith("@");
    expect(args.bootstrap).not.toContain("Implement the unique authorized fixture operation");
    expect(await file(join(root, "worker.handoff"))).toContain("Implement the unique authorized fixture operation");
    expect(JSON.parse(await file(join(root, "worker.effect")))).not.toContainEqual(expect.objectContaining({ block: true }));
    if (muxer === "herdr") {
      const start = readFileSync(join(root, "calls"), "utf8").trim().split("\n").map(line => JSON.parse(line)).find(call => call.args[1] === "start");
      expect(start.args[start.args.indexOf("--") + 1]).toBe(agent === "omp" ? "--model" : "--provider");
      expect(start.args.filter((arg: string) => arg === "--")).toHaveLength(2);
    }
    const before = readFileSync(result.selectionEvidence!, "utf8");
    await removeRun(result.runId);
    expect((await readRunEvidence(result.runId)).selection).toMatchObject({ selection: chosen });
    expect(readFileSync(result.selectionEvidence!, "utf8")).toBe(before);
  });
}
for (const muxer of ["herdr", "herdr-app", "tern", "tmux", "zellij"] as const) for (const namespace of ["absent", "empty"] as const) {
  test(`verified ${muxer} launch preserves ${namespace} caller runtime namespace over the daemon`, async () => {
    await caller.close();
    if (namespace === "absent") delete process.env.XDG_RUNTIME_DIR;
    else process.env.XDG_RUNTIME_DIR = "";
    process.env.FIXTURE_DAEMON_RUNTIME_DIR = join(root, "daemon-runtime");
    caller = new LiveRuntime("omp", "19.4.9");
    const state = await caller.refresh({ session: () => "home-state-caller", model: () => model, resolve: () => model });
    const chosen = { ...selection, caller: { agent: state.agent, version: state.version, session: state.session, instance: state.instance } };
    try {
      const result = await spawnAgent({ muxer, agent: "omp", prompt: "Authorized cross-namespace operation", cwd: root, depth: 1, resultSchema: "fixture/v1", selection: chosen });
      const released = await readCheck(result.runId, "released");
      expect(released).toMatchObject({ status: "accepted", state: { observed: model } });
      const observed = await probeRuntime({ owner: released!.state! });
      expect(observed.state.observed).toEqual(model);
      expect(observed.state.instance).not.toBe(chosen.caller.instance);
      expect(await file(join(root, "worker.handoff"))).toContain("Authorized cross-namespace operation");
      expect(await file(join(root, "worker.mutations"))).toBe("1");
    } finally {
      if (existsSync(join(root, "worker.argv")) && !existsSync(join(root, "worker.stopped"))) {
        const [runId] = await readdir(join(root, "state/muxer-subagents/runs"));
        const released = await readCheck(runId!, "released");
        if (released?.status === "accepted") {
          await file(join(root, "worker.effect"));
          publishFixture(join(root, "command"), "stop");
        } else if (!released) {
          await saveCheck({ schemaVersion: "muxer-model-check/v1", runId: runId!, stage: "released", status: "recovery_required", reason: "Fixture cleanup after failed live child verification" });
        }
        await file(join(root, "worker.stopped"));
      }
    }
  });
}
test("OMP host identity matches the verified worker activation", async () => {
  process.env.FIXTURE_HOST_RUNTIME = "1";
  const result = await spawnAgent({ muxer: "tern", agent: "omp", prompt: "phase work", cwd: root, depth: 1, resultSchema: "fixture/v1", selection });
  const host = JSON.parse(await file(join(root, "worker.host")));
  const released = await readCheck(result.runId, "released");
  expect(released!.state).toMatchObject({ agent: host.agent, version: host.version, session: host.session, instance: host.instance });
  await file(join(root, "worker.effect"));
});

for (const version of ["19.4.9", "19.7.0"]) test(`OMP ${version} native helpers do not claim their parent's verified run`, async () => {
  process.env.FIXTURE_HOST_RUNTIME = "1";
  process.env.FIXTURE_NATIVE_CHILD = "1";
  process.env.FIXTURE_OMP_VERSION = version;
  const result = await spawnAgent({ muxer: "tern", agent: "omp", prompt: "private parent phase", cwd: root, depth: 1, resultSchema: "fixture/v1", selection: { ...selection, workerVersion: version } });
  const child = JSON.parse(await file(join(root, "worker.native")));
  const parentEffect = JSON.parse(await file(join(root, "worker.effect")));
  expect(child.error).toBeUndefined();
  expect(child.before_agent_start).not.toContainEqual(expect.objectContaining({ message: expect.anything() }));
  expect(child.tool_call).not.toContainEqual(expect.objectContaining({ block: true }));
  expect(child.before_subagent_spawn).not.toContainEqual(expect.objectContaining({ block: true }));
  expect(parentEffect).not.toContainEqual(expect.objectContaining({ block: true }));
  expect((await readCheck(result.runId, "startup"))!.state!.instance).toBe((await readCheck(result.runId, "released"))!.state!.instance);
  expect(await readCheck(result.runId, "changed")).toBeUndefined();
});

for (const agent of ["omp", "pi"] as const) for (const command of ["change", "roundtrip"]) test(`${agent} ${command} recovery prevents later tool effects and retains earlier effects`, async () => {
  process.env.FIXTURE_AGENT = agent;
  const exact = { ...selection, native: model, workerVersion: agent === "omp" ? "19.4.9" : "0.83.0" };
  const result = await spawnAgent({ muxer: "herdr-app", agent, prompt: "phase work", cwd: root, depth: 1, resultSchema: "fixture/v1", selection: exact });
  expect(JSON.parse(await file(join(root, "worker.argv"))).argv.slice(0, 4)).toEqual(["--provider", model.provider, "--model", model.model]);
  const effect = await file(join(root, "worker.effect"));
  publishFixture(join(root, "command"), command);
  const observation = JSON.parse(await file(join(root, "worker.blocked")));
  expect(observation.blocked).toContainEqual(expect.objectContaining({ block: true }));
  expect(observation.sticky).toContainEqual(expect.objectContaining({ block: true }));
  expect(await readCheck(result.runId, "changed")).toMatchObject({ status: "recovery_required", state: { observed: { model: command === "roundtrip" ? model.model : "changed-model" } } });
  expect(readFileSync(join(root, "worker.effect"), "utf8")).toBe(effect);
  expect(await file(join(root, "worker.mutations"))).toBe("1");
  expect((await readRun(result.runId)).signal).toMatchObject({ state: "failed", detail: expect.stringContaining("preserve actual effects") });
});
test("complete fixture publication accepts empty content and duplicate publications", async () => {
  const path = join(root, "empty");
  const ready = file(path);
  publishFixture(path, "");
  publishFixture(path, "");
  expect(await ready).toBe("");
  expect(await file(path)).toBe("");
});
test("startup mismatch retains expected and observed identities without phase effects", async () => {
  process.env.FIXTURE_MISMATCH = "1";
  await expect(spawnAgent({ muxer: "herdr-app", agent: "omp", prompt: "phase work", cwd: root, depth: 1, resultSchema: "fixture/v1", selection })).rejects.toThrow("retained run");
  const [runId] = await readdir(join(root, "state/muxer-subagents/runs"));
  expect(await readCheck(runId!, "startup")).toMatchObject({ status: "recovery_required", state: { observed: { model: "wrong-model" } } });
  expect((await readSelection(runId!))!.selection.expected).toEqual(model);
  expect(existsSync(join(root, "worker.effect"))).toBe(false);
  await file(join(root, "worker.stopped"));
});
test("malformed, absent runtime, unsupported and cross-agent inherited selections allocate nothing", async () => {
  const opts = { muxer: "tmux" as const, agent: "omp" as const, prompt: "phase", cwd: root, depth: 1, resultSchema: "fixture/v1" };
  for (const bad of [{ ...selection, unexpected: true }, { ...selection, workerVersion: "19.6.0" }, { ...selection, caller: { ...selection.caller, instance: "missing" } }, { ...selection, expected: { ...model, model: "not-native" } }]) {
    await expect(spawnAgent({ ...opts, selection: bad as LaunchSelection })).rejects.toThrow();
  }
  for (const [agent, version] of [["claude", "2.1.294"], ["codex", "0.72.0"], ["zot", "0.4.20"]] as const) {
    await expect(spawnAgent({ ...opts, agent, selection: { ...selection, workerVersion: version } })).rejects.toThrow("unsupported");
  }
  await expect(spawnAgent({ ...opts, agent: "pi", selection: { ...selection, source: "caller", workerVersion: "0.83.0" } })).rejects.toThrow("Cross-agent inheritance");
  await expect(spawnAgent({ ...opts, muxer: "herdr", agent: "zot", selection })).rejects.toThrow("does not support");
  expect(existsSync(join(root, "state/muxer-subagents"))).toBe(false);
  expect(existsSync(join(root, "calls"))).toBe(false);
});
test("native adapters preserve their own delimiters and supported provider arguments", () => {
  for (const agent of ["omp", "pi", "zot", "codex"] as const) {
    const argv = agents[agent].command({ muxer: "tmux", promptFile: "/path with 'quotes'/prompt.md", selection: model });
    expect(argv.at(-2)).toBe("--"); expect(argv.at(-1)).toBe("@/path with 'quotes'/prompt.md");
    expect(argv[argv.indexOf("--model") + 1]).toBe(model.model);
    if (agent === "codex") expect(argv[argv.indexOf("-c") + 1]).toBe(`model_provider=${JSON.stringify(model.provider)}`);
    else expect(argv[argv.indexOf("--provider") + 1]).toBe(model.provider);
  }
  expect(agents.claude.command({ muxer: "tmux", promptFile: "prompt", selection: { model: "sonnet" } })).toEqual(["claude", "--model", "sonnet", "--", "@prompt"]);
  expect(() => agents.claude.command({ muxer: "tmux", promptFile: "prompt", selection: model })).toThrow("provider");
});
test("failed launches retain immutable selection evidence after prompt cleanup", async () => {
  process.env.FIXTURE_FAIL = "1";
  await expect(spawnAgent({ muxer: "herdr-app", agent: "omp", prompt: "phase", cwd: root, depth: 1, resultSchema: "fixture/v1", selection })).rejects.toThrow("retained run");
  const [runId] = await readdir(join(root, "state/muxer-subagents/runs"));
  const record = await readSelection(runId!);
  expect(record!.selection).toEqual(selection);
  expect(await readCheck(runId!, "failed")).toMatchObject({ status: "recovery_required", reason: expect.stringContaining("fixture launch failure") });
  await removeRun(runId!);
  expect((await readRunEvidence(runId!)).selection).toEqual(record);
});
