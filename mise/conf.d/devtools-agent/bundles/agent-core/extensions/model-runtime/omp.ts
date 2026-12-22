// OMP journal capture preserves explicit model roundtrips between boundaries.
import { VERSION, type ExtensionAPI, type ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { LiveRuntime } from "../../skills/muxer-subagents/scripts/runtime/live.ts";
import { type ModelState } from "../../skills/muxer-subagents/scripts/runtime/model-state.ts";
import { ompContext } from "../../skills/muxer-subagents/scripts/runtime/omp-context.ts";
import type { LiveContext } from "../../skills/muxer-subagents/scripts/runtime/live.ts";
import { serveRuntimeProbe } from "../../skills/muxer-subagents/scripts/runtime/extension-probe";

interface OmpRuntime {
  runtime: LiveRuntime;
  capture(ctx: ExtensionContext): Promise<ModelState>;
}
const runtimeKey = Symbol.for("agent-core.omp-runtimes");
const host = globalThis as typeof globalThis & { [runtimeKey]?: WeakMap<ExtensionAPI["events"], OmpRuntime> };
const runtimes = host[runtimeKey] ??= new WeakMap<ExtensionAPI["events"], OmpRuntime>();

export function installOmpRuntime(pi: ExtensionAPI): OmpRuntime {
  const installed = runtimes.get(pi.events);
  if (installed) return installed;
  const runtime = new LiveRuntime("omp", VERSION);
  runtime.onChange(state => pi.events.emit("agent_model_selection_changed", state));
  let context: LiveContext | undefined;
  let session: string | undefined;
  let latest: ExtensionContext | undefined;
  const capture = (ctx: ExtensionContext): Promise<ModelState> => {
    latest = ctx;
    const currentSession = ctx.sessionManager.getSessionId();
    if (!context || currentSession !== session) {
      context = ompContext(ctx);
      session = currentSession;
    }
    return runtime.refresh(context);
  };
  serveRuntimeProbe(pi.events, () => {
    if (!latest) throw new Error("No active OMP runtime context");
    return capture(latest);
  });
  pi.on("session_start", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_switch", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_clear", async (_event, ctx) => { await capture(ctx); });
  pi.on("tool_call", async (_event, ctx) => { await capture(ctx); });
  pi.on("before_subagent_spawn", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_shutdown", async () => { latest = undefined; await runtime.close(); });
  const installedRuntime = { runtime, capture };
  runtimes.set(pi.events, installedRuntime);
  return installedRuntime;
}
