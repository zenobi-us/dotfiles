import { VERSION, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { LiveRuntime } from "./live.ts";
import { nonempty } from "./model-state.ts";
import { WorkerGate } from "./selection.ts";

export default function workerRuntime(pi: ExtensionAPI): void {
  const runtime = new LiveRuntime("pi", VERSION);
  const gate = new WorkerGate(nonempty(process.env.MUXER_SUBAGENT_RUN_ID, "worker run"), runtime);
  const capture = async (ctx: ExtensionContext) => runtime.refresh({
    session: () => ctx.sessionManager.getSessionId(),
    model: () => ({ provider: nonempty(ctx.model?.provider, "provider"), model: nonempty(ctx.model?.id, "model") }),
    resolve: selection => {
      if (!selection.provider) throw new Error("Pi worker requires an exact provider and model");
      const model = ctx.modelRegistry.find(selection.provider, selection.model);
      if (!model) throw new Error("Unresolved worker native selector");
      return { provider: model.provider, model: model.id };
    },
  });
  pi.on("session_start", async (_event, ctx) => {
    await capture(ctx);
    void gate.start().catch(() => { /* Tool boundaries return the retained rejection. */ });
  });
  pi.on("model_select", async (_event, ctx) => { await capture(ctx); });
  pi.on("before_agent_start", async () => {
    const content = await gate.handoff();
    if (content) return { message: { customType: "verified-phase-handoff", content, display: false } };
  });
  pi.on("tool_call", async () => {
    try { await gate.start(); await gate.guard(); }
    catch (error) { return { block: true, reason: String(error) }; }
  });
  pi.on("session_shutdown", async () => { await runtime.close(); });
}
