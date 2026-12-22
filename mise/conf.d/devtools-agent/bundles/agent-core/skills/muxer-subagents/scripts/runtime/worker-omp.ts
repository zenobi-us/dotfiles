import { type ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { installOmpRuntime } from "../../../../extensions/model-runtime/omp.ts";
import { nonempty } from "./model-state.ts";
import { WorkerGate } from "./selection.ts";

export default function workerRuntime(pi: ExtensionAPI): void {
  const { runtime } = installOmpRuntime(pi);
  const gate = new WorkerGate(nonempty(process.env.MUXER_SUBAGENT_RUN_ID, "worker run"), runtime);
  pi.on("session_start", async (_event, ctx) => {
    if (ctx.agent.kind === "sub") return;
    void gate.start().catch(() => { /* Tool boundaries return the retained rejection. */ });
  });
  pi.on("before_agent_start", async (_event, ctx) => {
    if (ctx.agent.kind === "sub") return;
    const content = await gate.handoff();
    if (content) return { message: { customType: "verified-phase-handoff", content, display: false } };
  });
  pi.on("tool_call", async (_event, ctx) => {
    if (ctx.agent.kind === "sub") return;
    try { await gate.start(); await gate.guard(); }
    catch (error) { return { block: true, reason: String(error) }; }
  });
  pi.on("before_subagent_spawn", async (_event, ctx) => {
    if (ctx.agent.kind === "sub") return;
    try { await gate.start(); await gate.guard(); }
    catch (error) { return { block: true, reason: String(error) }; }
  });
}
