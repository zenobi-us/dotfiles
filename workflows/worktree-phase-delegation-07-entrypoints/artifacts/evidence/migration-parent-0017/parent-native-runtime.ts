import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { installOmpRuntime } from "../../run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts";
export default function(pi: ExtensionAPI): void {
  const runtime = installOmpRuntime(pi);
  pi.on("session_start", async (_event, ctx) => {
    await Bun.write("/tmp/entrypoints-fix-01a27d63/parent-native-owner.json", JSON.stringify(await runtime.capture(ctx), null, 2));
  });
  pi.on("before_agent_start", async (event) => {
    await Bun.write("/tmp/entrypoints-fix-01a27d63/parent-native-prompt.json", JSON.stringify({ prompt: event.prompt }, null, 2));
    if (event.prompt.startsWith("/skill:worktree ")) {
      return { systemPrompt: ["This is an isolated native UI acceptance coordinator. The real explorer phase request is retained unchanged for the parent dispatcher. Do not use tools or execute phases. Reply exactly ACCEPTANCE_HANDOFF_CAPTURED. The parent runs the real policy-controlled phase dispatcher and verifies fresh worker models. Do not claim a phase completed."] };
    }
  });
  pi.on("tool_call", () => ({ block: true, reason: "Native acceptance coordinator delegates phase execution to the parent dispatcher." }));
}
