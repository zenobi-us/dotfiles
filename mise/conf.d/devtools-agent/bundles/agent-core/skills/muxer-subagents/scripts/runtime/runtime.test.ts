// Consumer-visible identity, freshness and selection failures across the pinned
// host channels. No provider calls, user settings or transcript fixtures.
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ModelSession, identity, assertBound, capabilities, publish, readState, statePath, verifyWorker, type ModelState } from "./model-state.ts";
import { LiveRuntime, probeRuntime } from "./live.ts";
import { ClaudeChannel, ZotChannel } from "./channels.ts";
import { handleClaudeHook } from "./claude-hook.ts";

const selected = { provider: "openai", model: "gpt-5.1-codex" };
const next = { provider: "anthropic", model: "claude-sonnet-4-5" };
const temp = (): string => mkdtempSync(join(tmpdir(), "amr-"));
const ownerOf = (state: ModelState) => ({ agent: state.agent, version: state.version, session: state.session, instance: state.instance });

describe("session-bound runtime", () => {
  test("enforces inspected OMP versions and the existing version floors for other channels", () => {
    for (const [agent, version] of [["omp", "19.4.9"], ["pi", "0.83.0"], ["claude", "2.1.294"], ["codex", "0.72.0"], ["zot", "0.4.20"]] as const) {
      expect(capabilities(agent, version).explicitSelection).toBe(true);
      if (agent === "omp") expect(() => capabilities(agent, "999.0.0")).toThrow("Unverified");
      else expect(capabilities(agent, "999.0.0").explicitSelection).toBe(true);
      expect(() => capabilities(agent, "0.0.1")).toThrow("Unverified");
      expect(() => capabilities(agent, "latest")).toThrow("Unverified");
    }
    expect(capabilities("claude", "2.1.348").explicitSelection).toBe(true);
    expect(() => capabilities("claude", "2.1.293")).toThrow("Unverified");
    expect(capabilities("omp", "19.4.9").nativeAliasResolution).toBe(true);
    expect(capabilities("omp", "19.7.0").nativeAliasResolution).toBe(true);
    for (const version of ["19.4.10", "19.6.0", "20.0.0"]) expect(() => capabilities("omp", version)).toThrow("Unverified");
    expect(capabilities("pi", "0.83.0").nativeAliasResolution).toBe(false);
    expect(() => new LiveRuntime("codex", "0.72.0")).toThrow("unsupported");
    expect(() => new LiveRuntime("claude", "2.1.294")).toThrow("unsupported");
  });
  test("missing identity, stale and future captures fail", () => {
    expect(() => identity("omp", "19.4.9", "")).toThrow("session identity");
    const owner = identity("omp", "19.4.9", "caller");
    const session = new ModelSession(owner, "live-extension");
    const state = session.observe(selected, 1000);
    expect(() => assertBound(state, owner, 6001)).toThrow("Stale");
    expect(() => assertBound(state, owner, 999)).toThrow("Stale");
    expect(() => assertBound(state, { ...owner, session: "other" }, 1000)).toThrow("session");
    expect(() => session.observe({ model: "", provider: null })).toThrow("model");
    session.close();
    expect(() => session.snapshot()).toThrow("No active");
  });
  test("same-cwd callers and parent metadata cannot overwrite or verify a worker", () => {
    const root = temp();
    try {
      const caller = new ModelSession(identity("omp", "19.4.9", "caller-a"), "live-extension");
      const worker = new ModelSession(identity("omp", "19.4.9", "worker-b"), "live-extension");
      const a = caller.observe(selected), b = worker.observe(next);
      publish(a, root); publish(b, root);
      expect(statePath(a, root)).not.toBe(statePath(b, root));
      expect(readState(a, root).observed).toEqual(selected);
      expect(readState(b, root).observed).toEqual(next);
      expect(() => verifyWorker(a, a, b, selected)).toThrow("Mismatched");
      expect(() => verifyWorker(a, a, a, selected)).toThrow("Parent");
      expect(() => verifyWorker(a, b, b, selected)).toThrow("mismatch");
      verifyWorker(a, b, b, next);
      expect(() => verifyWorker(a, { ...b, observed: { ...next, provider: null } }, b, next)).toThrow("provider");
      expect(() => readState(a, root, a.capturedAt + 5001)).toThrow("Stale");
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  test("model switches emit revisions; same selection refreshes without false change", () => {
    const session = new ModelSession(identity("pi", "0.83.0", "pi-a"), "live-extension");
    const notifications: number[] = [];
    const unsubscribe = session.onChange(state => notifications.push(state.revision));
    const initial = session.observe(selected);
    session.observe(selected);
    expect(notifications).toEqual([1]);
    session.observe(next);
    expect(() => session.guard(initial)).toThrow("selection changed");
    expect(notifications).toEqual([1, 2]);
    unsubscribe(); session.observe(selected);
    expect(notifications).toEqual([1, 2]);
    session.close();
  });
  test("live delegation probe refreshes switched models and resolves native aliases separately", async () => {
    const root = temp(), runtime = new LiveRuntime("omp", "19.4.9", root);
    let model = selected, session = "first";
    const context = {
      session: () => session, model: () => model, resolve: (selection: { model: string }) => {
        if (selection.model !== "@smol") throw new Error("Unresolved native selector");
        return next;
      }
    };
    try {
      const initial = await runtime.refresh(context);
      model = next;
      const result = await probeRuntime({ owner: initial, selection: { model: "@smol" } }, root);
      expect(result.state.observed).toEqual(next);
      expect(result.requested).toEqual({ model: "@smol" });
      expect(result.resolved).toEqual(next);
      expect(result.state.revision).toBe(2);
      await expect(probeRuntime({ owner: initial, expectedRevision: 1 }, root)).rejects.toThrow("selection changed");
      await expect(probeRuntime({ owner: initial, selection: { model: "@missing" } }, root)).rejects.toThrow("Unresolved");
      session = "second";
      await expect(probeRuntime({ owner: initial }, root)).rejects.toThrow("Session switched");
      const switched = await runtime.refresh(context);
      expect(switched.instance).not.toBe(initial.instance);
      await expect(probeRuntime({ owner: initial }, root)).rejects.toThrow();
      expect((await probeRuntime({ owner: switched }, root)).state.session).toBe("second");
    } finally { await runtime.close(); rmSync(root, { recursive: true, force: true }); }
  });
  test("two live callers in the same directory have isolated transports", async () => {
    const root = temp(), a = new LiveRuntime("pi", "0.83.0", root), b = new LiveRuntime("pi", "0.83.0", root);
    try {
      const one = await a.refresh({ session: () => "a", model: () => selected, resolve: () => selected });
      const two = await b.refresh({ session: () => "b", model: () => next, resolve: () => next });
      expect((await probeRuntime({ owner: one }, root)).state.observed).toEqual(selected);
      expect((await probeRuntime({ owner: two }, root)).state.observed).toEqual(next);
      await expect(probeRuntime({ owner: { ...one, instance: two.instance } }, root)).rejects.toThrow();
    } finally { await a.close(); await b.close(); rmSync(root, { recursive: true, force: true }); }
  });
  test("probe CLI reads the live host instead of inherited parent environment", async () => {
    const dir = temp();
    const root = join(dir, "agent-model-runtime");
    const runtime = new LiveRuntime("omp", "19.4.9", root);
    try {
      const state = await runtime.refresh({ session: () => "actual-worker", model: () => selected, resolve: () => selected });
      const child = Bun.spawn([process.execPath, join(import.meta.dir, "probe.ts")], { stdin: "pipe", stdout: "pipe", stderr: "pipe", env: { ...process.env, XDG_RUNTIME_DIR: dir, OMP_SESSION_ID: "inherited-parent", ANTHROPIC_MODEL: "wrong-default" } });
      child.stdin.write(JSON.stringify({ owner: ownerOf(state) }));
      child.stdin.end();
      const stdout = await new Response(child.stdout).text();
      const stderr = await new Response(child.stderr).text();
      expect(await child.exited, stderr).toBe(0);
      const output = JSON.parse(stdout);
      expect(output.state.session).toBe("actual-worker");
      expect(output.state.observed).toEqual(selected);
    } finally { await runtime.close(); rmSync(dir, { recursive: true, force: true }); }
  });
});

describe("version-scoped native channels", () => {
  test("Claude 2.1.294 lifecycle captures switches without inventing a provider", () => {
    const channel = new ClaudeChannel("2.1.294");
    const initial = channel.receive({ hook_event_name: "SessionStart", session_id: "c", model: "claude-sonnet-5" })!;
    const changed = channel.receive({ hook_event_name: "PostModelSwitch", session_id: "c", from_model: "claude-sonnet-5", to_model: "claude-opus-5", requested_model: "opus" })!;
    expect(changed.observed).toEqual({ model: "claude-opus-5", provider: null });
    expect(changed.revision).toBe(initial.revision + 1);
    expect(() => channel.receive({ hook_event_name: "PostModelSwitch", session_id: "other", to_model: "x" })).toThrow("Mismatched");
    expect(() => channel.receive({ hook_event_name: "PostModelSwitch", session_id: "c", agent_id: "sub", to_model: "x" })).toThrow("subagent");
    expect(channel.receive({ hook_event_name: "SessionEnd", session_id: "c" })).toBeUndefined();
  });
  test("Claude hook persists lineage, isolates sessions and invalidates missing model input", () => {
    const root = temp();
    try {
      handleClaudeHook({ hook_event_name: "SessionStart", session_id: "c1", model: "claude-sonnet-5" }, "2.1.294", root);
      handleClaudeHook({ hook_event_name: "SessionStart", session_id: "c2", model: "claude-haiku-4-5" }, "2.1.294", root);
      const index = readdirSync(root).find(path => path.endsWith("owner.json") && JSON.parse(readFileSync(join(root, path), "utf8")).session === "c1")!;
      const owner = JSON.parse(readFileSync(join(root, index), "utf8"));
      handleClaudeHook({ hook_event_name: "PostModelSwitch", session_id: "c1", to_model: "claude-opus-5" }, "2.1.294", root);
      expect(readState(owner, root).revision).toBe(2);
      handleClaudeHook({ hook_event_name: "SessionEnd", session_id: "c2" }, "2.1.294", root);
      expect(readState(owner, root).observed.model).toBe("claude-opus-5");
      expect(() => handleClaudeHook({ hook_event_name: "PostModelSwitch", session_id: "c1" }, "2.1.294", root)).toThrow("model");
      expect(() => readState(owner, root)).toThrow();
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  test("Codex capture and worker verification reject unsupported observations", () => {
    const owner = identity("codex", "0.72.0", "thread");
    const state: ModelState = { ...owner, schemaVersion: "agent-model-state/v1", observed: selected, revision: 1, capturedAt: Date.now(), channel: "codex-app-server-response" };
    const root = temp();
    try {
      expect(capabilities("codex", "0.72.0").callerCapture).toBe(false);
      expect(capabilities("codex", "0.72.0").workerObservation).toBe(false);
      expect(() => new ModelSession(owner, state.channel)).toThrow("capture is unsupported for codex");
      expect(() => publish(state, root)).toThrow("observation is unsupported for codex");
      writeFileSync(statePath(owner, root), JSON.stringify(state));
      expect(() => readState(owner, root)).toThrow("observation is unsupported for codex");
      expect(() => verifyWorker(identity("omp", "19.4.9", "caller"), state, owner, selected)).toThrow("observation is unsupported for codex");
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  test("probe CLI reports unsupported Codex capture without using saved or inherited state", async () => {
    const dir = temp();
    try {
      for (const version of ["0.72.0", "0.0.1"]) {
        const child = Bun.spawn([process.execPath, join(import.meta.dir, "probe.ts")], {
          stdin: "pipe", stdout: "pipe", stderr: "pipe",
          env: { ...process.env, XDG_RUNTIME_DIR: dir, CODEX_THREAD_ID: "parent-thread", OPENAI_MODEL: selected.model },
        });
        child.stdin.write(JSON.stringify({ owner: { agent: "codex", version, session: "parent-thread", instance: "inherited-parent" } }));
        child.stdin.end();
        const stdout = await new Response(child.stdout).text();
        const stderr = await new Response(child.stderr).text();
        expect(await child.exited).toBe(1);
        expect(stdout).toBe("");
        expect(stderr).toContain(version === "0.72.0" ? "Live refresh is unsupported for codex" : "Unverified codex host version");
      }
      expect(readdirSync(dir)).toEqual([]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  test("Zot 0.4.20 ignores handshake defaults and captures model/session changes", () => {
    const channel = new ZotChannel();
    expect(channel.receive({ type: "hello_ack", protocol_version: 1, zot_version: "0.4.20", model: "wrong-startup-default" })).toBeUndefined();
    const frame = { type: "event_intercept", event: "before_agent_start", session_id: "z1", provider: "anthropic", model: "claude-sonnet-4-5" };
    const first = channel.receive(frame)!;
    expect(first.observed).toEqual(next);
    const changed = channel.receive({ ...frame, model: "claude-opus-4-5" })!;
    expect(changed.revision).toBe(2);
    expect(() => channel.guard(first)).toThrow("selection changed");
    channel.receive({ type: "event", event: "session_end", session_id: "z1" });
    expect(() => channel.guard(changed)).toThrow("No Zot");
    const second = channel.receive({ ...frame, session_id: "z2" })!;
    expect(second.instance).not.toBe(first.instance);
    expect(() => channel.receive({ ...frame, session_id: "" })).toThrow("session_id");
    expect(() => new ZotChannel().receive({ type: "hello_ack", protocol_version: 1, zot_version: "0.4.19" })).toThrow("Unverified");
    expect(() => new ZotChannel().receive({ type: "hello_ack", protocol_version: 2, zot_version: "0.4.20" })).toThrow("protocol");
    channel.close();
  });
  test("Zot entrypoint performs the native handshake and intercept response", async () => {
    const root = temp();
    try {
      const script = resolve(import.meta.dir, "../../../../extensions/model-runtime/zot/main.ts");
      const child = Bun.spawn([process.execPath, script], { stdin: "pipe", stdout: "pipe", stderr: "pipe", env: { ...process.env, XDG_RUNTIME_DIR: root } });
      child.stdin.write([
        { type: "hello_ack", protocol_version: 1, zot_version: "0.4.20", provider: "wrong", model: "wrong" },
        { type: "event_intercept", id: "start-1", event: "before_agent_start", session_id: "z1", provider: "anthropic", model: "claude-sonnet-4-5", system_prompt: "Original host prompt" },
        { type: "shutdown" },
      ].map(frame => JSON.stringify(frame)).join("\n") + "\n");
      child.stdin.end();
      const stdout = await new Response(child.stdout).text();
      const stderr = await new Response(child.stderr).text();
      expect(await child.exited, stderr).toBe(0);
      const frames = stdout.trim().split("\n").map(line => JSON.parse(line));
      expect(frames[0].type).toBe("hello");
      expect(frames.find(frame => frame.type === "subscribe").intercept).toEqual(["before_agent_start"]);
      expect(frames.find(frame => frame.type === "event_intercept_response")).toMatchObject({ id: "start-1" });
      expect(frames.find(frame => frame.type === "event_intercept_response").system_prompt).toContain("Original host prompt");
      expect(frames.at(-1).type).toBe("shutdown_ack");
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  test.each(["19.4.9", "19.7.0"])("OMP %s and Pi use their distinct native extension APIs", async version => {
    const child = Bun.spawn([process.execPath, join(import.meta.dir, "adapter-fixture.ts"), version], { stdout: "pipe", stderr: "pipe" });
    const stdout = await new Response(child.stdout).text();
    const stderr = await new Response(child.stderr).text();
    expect(await child.exited, stderr).toBe(0);
    expect(stdout).toContain(`OMP ${version} and Pi 0.83.0 adapter fixture passed`);
  });
});
