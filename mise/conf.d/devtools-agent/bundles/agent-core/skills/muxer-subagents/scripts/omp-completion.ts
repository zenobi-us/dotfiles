import { loadDeliveryContext, readDeliveredResult } from "../../result-delivery/scripts/delivery.ts";
import { writeRunSignal } from "./signals.ts";

interface ExtensionAPI {
  on(event: "agent_end", handler: () => Promise<void>): void;
}

export default function supervisedCompletion(api: ExtensionAPI): void {
  api.on("agent_end", async () => {
    if (process.env.MUXER_SUBAGENT_ROLE !== "child") return;
    const context = await loadDeliveryContext();
    if (context.mode !== "artifact-reference" || context.runId !== process.env.MUXER_SUBAGENT_RUN_ID) {
      throw new Error("Interactive child completion requires its assigned run and typed result context.");
    }
    try {
      await readDeliveredResult(context);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    await writeRunSignal(context.runId!, "completed", "agent", {
      detail: "Agent turn ended after typed result delivery. Domain outcome and process shutdown require separate validation.",
    });
  });
}
