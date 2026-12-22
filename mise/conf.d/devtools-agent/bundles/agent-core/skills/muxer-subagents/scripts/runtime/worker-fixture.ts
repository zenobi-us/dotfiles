// Subprocess native-API fixture. This is not provider-backed runtime evidence.
import { mock } from "bun:test";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { watch } from "node:fs";
import { publishFixture } from "./fixture-output.ts";
import { readFile } from "node:fs/promises";
const agent = process.env.FIXTURE_AGENT ?? "omp";
mock.module("@oh-my-pi/pi-coding-agent", () => ({ VERSION: process.env.FIXTURE_OMP_VERSION ?? "19.4.9" }));
mock.module("@earendil-works/pi-coding-agent", () => ({ VERSION: "0.83.0" }));
const handlers = new Map<string, Array<(event: unknown, ctx: unknown) => Promise<unknown>>>();
const bus = new EventEmitter();
const api = {
  events: {
    emit: (name: string, data: unknown) => { bus.emit(name, data); },
    on: (name: string, handler: (data: unknown) => void) => { bus.on(name, handler); return () => { bus.off(name, handler); }; },
  },
  on(name: string, handler: (event: unknown, ctx: unknown) => Promise<unknown>) { handlers.set(name, [...(handlers.get(name) ?? []), handler]); },
};
const argv = process.argv.slice(2);
let model = { provider: argv[argv.indexOf("--provider") + 1], id: argv[argv.indexOf("--model") + 1] };
if (model.id === "@native") model = { provider: "provider's id", id: "model with 'quotes'" };
if (process.env.FIXTURE_MISMATCH === "1") model.id = "wrong-model";
const session = randomUUID();
const entries: Array<{ type: "model_change"; model: string; role: string }> = [];
const original = { ...model };
async function select(id: string): Promise<void> {
  model = { provider: model.provider, id };
  if (agent === "omp") entries.push({ type: "model_change", model: `${model.provider}/${id}`, role: "temporary" });
  else await emit("model_select");
}
const ctx = {
  agent: { kind: "main", id: "Main", name: "main", depth: 0 },
  get model() { return model; }, sessionManager: { getSessionId: () => session, getEntries: () => entries.slice() },
  models: { current: () => model, resolve: (value: string) => value === "@native" ? { provider: "provider's id", id: "model with 'quotes'" } : value.startsWith(`${model.provider}/`) ? { provider: model.provider, id: value.slice(model.provider.length + 1) } : model },
  modelRegistry: { find: () => model },
};
// Native package mocks must exist before these runtime-selected host modules load.
const hostRuntime = agent === "omp" && process.env.FIXTURE_HOST_RUNTIME === "1"
  ? (await import("../../../../extensions/model-runtime/omp.ts")).installOmpRuntime(api as never)
  : undefined;
const { default: install } = await import(agent === "omp" ? "./worker-omp.ts" : "./worker-pi.ts");
install(api as never);
async function emit(name: string): Promise<unknown[]> {
  const results: unknown[] = [];
  for (const handler of handlers.get(name) ?? []) results.push(await handler({}, ctx));
  return results;
}
const prefix = process.env.FIXTURE_PREFIX!;
let mutations = 0;
async function tool(): Promise<unknown[]> {
  const result = await emit("tool_call");
  if (!result.some(value => (value as { block?: boolean } | undefined)?.block)) {
    publishFixture(prefix + ".mutations", String(++mutations));
  }
  return result;
}
publishFixture(prefix + ".argv", JSON.stringify({ argv, cwd: process.cwd(), pid: process.pid, bootstrap: await readFile(argv.at(-1)!.slice(1), "utf8") }));
await emit("session_start");
if (hostRuntime) publishFixture(prefix + ".host", JSON.stringify(await hostRuntime.capture(ctx as never)));
try {
  const started = await emit("before_agent_start");
  publishFixture(prefix + ".handoff", JSON.stringify(started));
  if (agent === "omp" && process.env.FIXTURE_NATIVE_CHILD === "1") {
    const childHandlers = new Map<string, Array<(event: unknown, ctx: unknown) => Promise<unknown>>>();
    const childBus = new EventEmitter();
    const childApi = {
      events: {
        emit: (name: string, data: unknown) => { childBus.emit(name, data); },
        on: (name: string, handler: (data: unknown) => void) => {
          childBus.on(name, handler);
          return () => { childBus.off(name, handler); };
        },
      },
      on(name: string, handler: (event: unknown, ctx: unknown) => Promise<unknown>) {
        childHandlers.set(name, [...(childHandlers.get(name) ?? []), handler]);
      },
    };
    install(childApi as never);
    const childContext = {
      ...ctx,
      agent: { kind: "sub", id: "helper", name: "task", depth: 0, parentId: "Main" },
      sessionManager: { getSessionId: () => "native-helper", getEntries: () => [] },
    };
    const childResults: Record<string, unknown> = {};
    try {
      for (const name of ["session_start", "before_agent_start", "tool_call", "before_subagent_spawn"]) {
        childResults[name] = await Promise.all((childHandlers.get(name) ?? []).map(handler => handler({}, childContext)));
      }
    } catch (error) { childResults.error = String(error); }
    finally {
      for (const handler of childHandlers.get("session_shutdown") ?? []) await handler({}, childContext);
    }
    publishFixture(prefix + ".native", JSON.stringify(childResults));
  }
  const initial = await tool();
  const changed = Promise.withResolvers<void>();
  let previous = "";
  const watcher = watch(process.env.FIXTURE_ROOT!, async (_event, name) => {
    if (name !== "command") return;
    try {
      const command = await readFile(process.env.FIXTURE_ROOT! + "/command", "utf8");
      if (command === previous) return;
      previous = command;
      if (command === "change" || command === "roundtrip") {
        await select("changed-model");
        if (command === "roundtrip") await select(original.id);
        const blocked = await tool();
        await select(original.id);
        const sticky = await tool();
        publishFixture(prefix + ".blocked", JSON.stringify({ blocked, sticky }));
      }
      if (command === "stop") changed.resolve();
    } catch (error) { console.error(error); changed.resolve(); }
  });
  publishFixture(prefix + ".effect", JSON.stringify(initial));
  await changed.promise;
  watcher.close();
} catch (error) { publishFixture(prefix + ".error", String(error)); }
finally { await emit("session_shutdown"); publishFixture(prefix + ".stopped", "stopped"); }
