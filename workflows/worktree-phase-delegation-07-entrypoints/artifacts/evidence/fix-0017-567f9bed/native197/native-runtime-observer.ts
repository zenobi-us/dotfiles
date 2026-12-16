import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { installOmpRuntime } from "../run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts";
import { stateRoot } from "../run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/model-state.ts";

export default function (pi: ExtensionAPI): void {
  const runtime = installOmpRuntime(pi);
  pi.on("tool_call", () => ({ block: true, reason: "Native surface acceptance cannot dispatch phase workers or use agent tools." }));
  pi.on("session_start", async (_event, ctx) => {
    const state = await runtime.capture(ctx);
    await Bun.write("/tmp/fix-migration-0017-native-owner-v2.json", JSON.stringify({ state, runtime_root: stateRoot() }, null, 2));
  });
}
