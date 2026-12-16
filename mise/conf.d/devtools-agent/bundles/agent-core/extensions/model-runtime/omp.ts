// OMP journal capture preserves explicit model roundtrips between boundaries.
import { VERSION, type ExtensionAPI, type ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { LiveRuntime } from "../../skills/muxer-subagents/scripts/runtime/live.ts";
import { type ModelState } from "../../skills/muxer-subagents/scripts/runtime/model-state.ts";
import { ompContext } from "../../skills/muxer-subagents/scripts/runtime/omp-context.ts";
import type { LiveContext } from "../../skills/muxer-subagents/scripts/runtime/live.ts";

interface OmpRuntime {
  runtime: LiveRuntime;
  capture(ctx: ExtensionContext): Promise<ModelState>;
}
const runtimeKey = Symbol.for("agent-core.omp-runtime");
const host = globalThis as typeof globalThis & { [runtimeKey]?: OmpRuntime };

export function installOmpRuntime(pi: ExtensionAPI): OmpRuntime {
  if (host[runtimeKey]) return host[runtimeKey];
  const runtime = new LiveRuntime("omp", VERSION);
  runtime.onChange(state => pi.events.emit("agent_model_selection_changed", state));
  let context: LiveContext | undefined;
  let session: string | undefined;
  const capture = (ctx: ExtensionContext): Promise<ModelState> => {
    const currentSession = ctx.sessionManager.getSessionId();
    if (!context || currentSession !== session) {
      context = ompContext(ctx);
      session = currentSession;
    }
    return runtime.refresh(context);
  };
  pi.on("session_start", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_switch", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_clear", async (_event, ctx) => { await capture(ctx); });
  pi.on("tool_call", async (_event, ctx) => { await capture(ctx); });
  pi.on("before_subagent_spawn", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_shutdown", async () => { await runtime.close(); });
  return host[runtimeKey] = { runtime, capture };
}
