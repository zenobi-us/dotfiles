import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { installOmpRuntime } from "../run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts";
export default function (pi: ExtensionAPI): void {
  const runtime = installOmpRuntime(pi);
  pi.on("session_start", async (_event, ctx) => {
    const state = await runtime.capture(ctx);
    await Bun.write("/tmp/fix-migration-0017-native-owner.json", JSON.stringify(state, null, 2));
  });
}
