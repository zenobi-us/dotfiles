import { VERSION, type ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { LiveRuntime } from "./live.ts";
import { nonempty } from "./model-state.ts";
import { ompContext } from "./omp-context.ts";
import { WorkerGate } from "./selection.ts";

export default function workerRuntime(pi: ExtensionAPI): void {
  const runtime = new LiveRuntime("omp", VERSION);
  const gate = new WorkerGate(nonempty(process.env.MUXER_SUBAGENT_RUN_ID, "worker run"), runtime);
  pi.on("session_start", async (_event, ctx) => {
    await runtime.refresh(ompContext(ctx));
    void gate.start().catch(() => { /* Tool boundaries return the retained rejection. */ });
  });
  pi.on("before_agent_start", async () => {
    const content = await gate.handoff();
    if (content) return { message: { customType: "verified-phase-handoff", content, display: false } };
  });
  pi.on("tool_call", async () => {
    try { await gate.start(); await gate.guard(); }
    catch (error) { return { block: true, reason: String(error) }; }
  });
  pi.on("before_subagent_spawn", async () => {
    try { await gate.start(); await gate.guard(); }
    catch (error) { return { block: true, reason: String(error) }; }
  });
  pi.on("session_shutdown", async () => { await runtime.close(); });
}
