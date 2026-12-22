// Runs in a separate process so native package mocks cannot leak into any
// unrelated tests. Shapes follow inspected OMP releases and Pi v0.83.0.
import { mock } from "bun:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { probeRuntime } from "./live.ts";
import type { ModelState } from "./model-state.ts";
import { EventEmitter } from "node:events";
import { requestRuntimeProbe } from "./extension-probe";
const root = mkdtempSync(join(tmpdir(), "amr-adapter-"));
process.env.XDG_RUNTIME_DIR = root;
const ompVersion = process.argv[2] ?? "19.4.9";
mock.module("@oh-my-pi/pi-coding-agent", () => ({ VERSION: ompVersion }));
mock.module("@earendil-works/pi-coding-agent", () => ({ VERSION: "0.83.0" }));
const { installOmpRuntime } = await import("../../../../extensions/model-runtime/omp.ts");
// Static imports would evaluate native VERSION before the host mocks exist.
const { default: installPiRuntime } = await import("../../../../extensions/model-runtime/pi.ts");
for (const agent of ["omp", "pi"] as const) {
  const handlers = new Map<string, Array<(event: unknown, ctx: unknown) => unknown>>();
  const changes: ModelState[] = [];
  const bus = new EventEmitter();
  const api = {
    events: {
      emit: (name: string, data: unknown) => { if (name === "agent_model_selection_changed") changes.push(data as ModelState); bus.emit(name, data); },
      on: (name: string, handler: (data: unknown) => void) => { bus.on(name, handler); return () => { bus.off(name, handler); }; },
    },
    on: (name: string, handler: (event: unknown, ctx: unknown) => unknown) => {
      handlers.set(name, [...(handlers.get(name) ?? []), handler]);
    },
  };
  // The runtime packages are supplied by their hosts, not this test process.
  if (agent === "omp") installOmpRuntime(api as never); else installPiRuntime(api as never);
  let model = { provider: "openai", id: "gpt-5.1-codex" }, session = `${agent}-first`;
  const entries: Array<{ type: "model_change"; model: string; role: string; resolvedModelIsFallback?: boolean }> = [];
  const ctx = {
    get model() { return model; },
    sessionManager: { getSessionId: () => session, getEntries: () => entries.slice() },
    models: {
      current: () => model, resolve: (spec: string) => {
        if (spec === "@smol") return { provider: "anthropic", id: "claude-haiku-4-5" };
        const split = spec.indexOf("/");
        return split < 0 ? undefined : { provider: spec.slice(0, split), id: spec.slice(split + 1) };
      }
    },
    modelRegistry: { find: (provider: string, id: string) => provider === model.provider && id === model.id ? model : undefined },
  };
  const emit = async (name: string) => {
    for (const handler of handlers.get(name) ?? []) await handler({ systemPrompt: [] }, ctx);
  };
  try {
    await emit("session_start");
    const first = changes.at(-1)!;
    const captured = await requestRuntimeProbe(api.events, session);
    assert.equal(first.version, agent === "omp" ? ompVersion : "0.83.0");
    assert.equal(captured.instance, first.instance);
    assert.deepEqual(captured.observed, first.observed);
    if (agent === "omp") {
      const parent = installOmpRuntime(api as never);
      const siblingApi = { ...api };
      assert.equal(installOmpRuntime(siblingApi as never), parent);
      const childBus = new EventEmitter();
      const childApi = {
        events: {
          emit: (name: string, data: unknown) => { childBus.emit(name, data); },
          on: (name: string, handler: (data: unknown) => void) => {
            childBus.on(name, handler);
            return () => { childBus.off(name, handler); };
          },
        },
        on: () => {},
      };
      const child = installOmpRuntime(childApi as never);
      try {
        const childState = await child.capture({
          ...ctx,
          sessionManager: { getSessionId: () => "native-child", getEntries: () => [] },
        } as never);
        await emit("tool_call");
        assert.equal(parent.runtime.probe({ owner: first }).state.instance, first.instance);
        assert.equal((await requestRuntimeProbe(childApi.events, "native-child")).instance, childState.instance);
      } finally { await child.runtime.close(); }
      assert.equal((await probeRuntime({ owner: first })).state.instance, first.instance);
    }
    model = { provider: "anthropic", id: "claude-sonnet-4-5" };
    if (agent === "pi") await emit("model_select");
    else await emit("tool_call");
    assert.equal(changes.at(-1)!.revision, 2);
    const result = await probeRuntime({ owner: first });
    assert.deepEqual(result.state.observed, { provider: model.provider, model: model.id });
    if (agent === "omp") {
      assert.equal(handlers.has("model_select"), false);
      const alias = await probeRuntime({ owner: first, selection: { model: "@smol" } });
      assert.deepEqual(alias.requested, { model: "@smol" });
      assert.deepEqual(alias.resolved, { provider: "anthropic", model: "claude-haiku-4-5" });
      entries.push({ type: "model_change", model: "openai/gpt-5.1-codex", role: "temporary" });
      entries.push({ type: "model_change", model: "anthropic/claude-sonnet-4-5", role: "temporary" });
      const roundtrip = await probeRuntime({ owner: first });
      assert.equal(roundtrip.state.revision, result.state.revision + 2);
      assert.deepEqual(roundtrip.state.observed, result.state.observed);
      entries.push({ type: "model_change", model: "anthropic/claude-sonnet-4-5", role: "temporary" });
      entries.push({ type: "model_change", model: "openai/gpt-5.1-codex", role: "fallback" });
      entries.push({ type: "model_change", model: "openai/gpt-5.1-codex", role: "prewalk" });
      entries.push({ type: "model_change", model: "openai/gpt-5.1-codex", role: "default", resolvedModelIsFallback: true });
      assert.equal((await probeRuntime({ owner: first })).state.revision, roundtrip.state.revision);
    } else {
      assert.equal(handlers.has("session_switch"), false);
      await assert.rejects(probeRuntime({ owner: first, selection: { model: "@smol" } }), /aliases are unsupported/);
    }
    session = `${agent}-second`;
    await emit(agent === "omp" ? "session_switch" : "session_start");
    const second = changes.at(-1)!;
    await assert.rejects(requestRuntimeProbe(api.events, `${agent}-first`), /session changed/);
    assert.equal((await requestRuntimeProbe(api.events, session)).instance, second.instance);
    assert.notEqual(second.instance, first.instance);
    await assert.rejects(probeRuntime({ owner: first }));
    await emit("before_agent_start");
    assert.equal((await probeRuntime({ owner: second })).state.session, session);
  } finally { await emit("session_shutdown"); }
}
rmSync(root, { recursive: true, force: true });
console.log(`OMP ${ompVersion} and Pi 0.83.0 adapter fixture passed`);
