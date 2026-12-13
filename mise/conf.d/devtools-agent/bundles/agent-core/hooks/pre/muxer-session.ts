import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { installOmpRuntime } from "../../extensions/model-runtime/omp.ts";

import {
  detectAgent,
  detectMuxer,
  renderSessionContext,
} from "../../skills/muxer-subagents/scripts/session-context.ts";

export default function muxerSession(pi: ExtensionAPI): void {
  pi.setLabel("Muxer Session");
  const runtime = installOmpRuntime(pi);

  let contextBlock: string | undefined;

  function refresh(): void {
    contextBlock = renderSessionContext(detectMuxer(), detectAgent("omp"));
  }

  pi.on("session_start", () => {
    refresh();
  });

  pi.on("session_switch", () => {
    refresh();
  });

  pi.on("before_agent_start", async (event, ctx) => {
    const state = await runtime.capture(ctx);
    const owner = { agent: state.agent, version: state.version, session: state.session, instance: state.instance };
    const runtimeBlock = `Runtime model probe identity: ${JSON.stringify(owner)}. Probe the live runtime immediately before delegation; inherited environment is not worker evidence.`;
    if (!contextBlock) return;

    return {
      systemPrompt: [...event.systemPrompt, contextBlock, runtimeBlock],
    };
  });
}
