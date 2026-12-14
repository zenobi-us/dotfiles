// Runs in a separate process so native package mocks cannot leak into any
// unrelated tests. Shapes follow OMP v19.4.9 and Pi v0.83.0 declarations.
import { mock } from "bun:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { probeRuntime } from "./live.ts";
import type { ModelState } from "./model-state.ts";
const root = mkdtempSync(join(tmpdir(), "amr-adapter-"));
process.env.XDG_RUNTIME_DIR = root;
mock.module("@oh-my-pi/pi-coding-agent", () => ({ VERSION: "19.4.9" }));
mock.module("@earendil-works/pi-coding-agent", () => ({ VERSION: "0.83.0" }));
const { installOmpRuntime } = await import("../../../../extensions/model-runtime/omp.ts");
// Static imports would evaluate native VERSION before the host mocks exist.
const { default: installPiRuntime } = await import("../../../../extensions/model-runtime/pi.ts");
for (const agent of ["omp", "pi"] as const) {
  const handlers = new Map<string, Array<(event: unknown, ctx: unknown) => unknown>>();
  const changes: ModelState[] = [];
  const api = {
    events: { emit: (_name: string, state: ModelState) => changes.push(state) },
    on: (name: string, handler: (event: unknown, ctx: unknown) => unknown) => {
      handlers.set(name, [...(handlers.get(name) ?? []), handler]);
    },
  };
  // The runtime packages are supplied by their hosts, not this test process.
  if (agent === "omp") installOmpRuntime(api as never); else installPiRuntime(api as never);
  let model = { provider: "openai", id: "gpt-5.1-codex" }, session = `${agent}-first`;
  const entries: Array<{ type: "model_change"; model: string; role: string }> = [];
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
      assert.equal((await probeRuntime({ owner: first })).state.revision, roundtrip.state.revision);
    } else {
      assert.equal(handlers.has("session_switch"), false);
      await assert.rejects(probeRuntime({ owner: first, selection: { model: "@smol" } }), /aliases are unsupported/);
    }
    session = `${agent}-second`;
    await emit(agent === "omp" ? "session_switch" : "session_start");
    const second = changes.at(-1)!;
    assert.notEqual(second.instance, first.instance);
    await assert.rejects(probeRuntime({ owner: first }));
    await emit("before_agent_start");
    assert.equal((await probeRuntime({ owner: second })).state.session, session);
  } finally { await emit("session_shutdown"); }
}
rmSync(root, { recursive: true, force: true });
console.log("OMP 19.4.9 and Pi 0.83.0 adapter fixture passed");
