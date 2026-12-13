// OMP has no Pi model_select event. Read its live model facade at every tool
// boundary and on demand; do not substitute a request-level fallback model.
import { VERSION, type ExtensionAPI, type ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { LiveRuntime } from "../../skills/muxer-subagents/scripts/runtime/live.ts";
import { nonempty, type ModelState } from "../../skills/muxer-subagents/scripts/runtime/model-state.ts";

export function installOmpRuntime(pi: ExtensionAPI): { capture(ctx: ExtensionContext): Promise<ModelState> } {
  const runtime = new LiveRuntime("omp", VERSION);
  runtime.onChange(state => pi.events.emit("agent_model_selection_changed", state));
  const capture = (ctx: ExtensionContext): Promise<ModelState> => runtime.refresh({
    session: () => ctx.sessionManager.getSessionId(),
    model: () => {
      const model = ctx.models.current();
      return { provider: nonempty(model?.provider, "provider"), model: nonempty(model?.id, "model") };
    },
    resolve: selection => {
      const model = ctx.models.resolve(selection.provider ? `${selection.provider}/${selection.model}` : selection.model);
      if (!model) throw new Error(`Unresolved OMP native selector: ${selection.model}`);
      return { provider: model.provider, model: model.id };
    },
  });
  pi.on("session_start", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_switch", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_clear", async (_event, ctx) => { await capture(ctx); });
  pi.on("tool_call", async (_event, ctx) => { await capture(ctx); });
  pi.on("before_subagent_spawn", async (_event, ctx) => { await capture(ctx); });
  pi.on("session_shutdown", async () => { await runtime.close(); });
  return { capture };
}
