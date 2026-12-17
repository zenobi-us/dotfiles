// Pi exposes model_select, unlike OMP. Context getters remain live between
// lifecycle calls, so delegation probes do not reuse a startup snapshot.
import { VERSION, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { LiveRuntime } from "../../skills/muxer-subagents/scripts/runtime/live.ts";
import { nonempty, type ModelState } from "../../skills/muxer-subagents/scripts/runtime/model-state.ts";
import { serveRuntimeProbe } from "../../skills/muxer-subagents/scripts/runtime/extension-probe";

export default function modelRuntime(pi: ExtensionAPI): void {
  const runtime = new LiveRuntime("pi", VERSION);
  runtime.onChange(state => pi.events.emit("agent_model_selection_changed", state));
  let latest: ExtensionContext | undefined;
  const capture = (ctx: ExtensionContext): Promise<ModelState> => {
    latest = ctx;
    return runtime.refresh({
    session: () => ctx.sessionManager.getSessionId(),
    model: () => ({ provider: nonempty(ctx.model?.provider, "provider"), model: nonempty(ctx.model?.id, "model") }),
    resolve: selection => {
      if (!selection.provider) throw new Error("Pi native resolution requires an exact provider and model; aliases are unsupported");
      const model = ctx.modelRegistry.find(selection.provider, selection.model);
      if (!model) throw new Error(`Unresolved Pi model: ${selection.provider}/${selection.model}`);
      return { provider: model.provider, model: model.id };
    },
    });
  };
  serveRuntimeProbe(pi.events, () => {
    if (!latest) throw new Error("No active Pi runtime context");
    return capture(latest);
  });
  pi.on("session_start", async (_event, ctx) => { await capture(ctx); });
  pi.on("model_select", async (_event, ctx) => { await capture(ctx); });
  pi.on("tool_call", async (_event, ctx) => { await capture(ctx); });
  pi.on("before_agent_start", async (_event, ctx) => {
    const state = await capture(ctx);
    return { message: { customType: "agent-model-runtime", content: `Runtime model probe identity: ${JSON.stringify({ agent: state.agent, version: state.version, session: state.session, instance: state.instance })}`, display: false } };
  });
  pi.on("session_shutdown", async () => { latest = undefined; await runtime.close(); });
}
