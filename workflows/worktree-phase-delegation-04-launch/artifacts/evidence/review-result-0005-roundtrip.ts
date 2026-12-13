import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LiveRuntime } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts";
import { WorkerGate } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts";
const root = mkdtempSync(join(tmpdir(), "omp-roundtrip-"));
const runtime = new LiveRuntime("omp", "19.4.9", root);
let selected = { provider: "p", model: "a" };
try {
 const baseline = await runtime.refresh({ session: () => "worker", model: () => selected, resolve: () => selected });
 const gate = new WorkerGate("roundtrip", runtime);
 Object.defineProperty(gate, "baseline", { value: baseline, writable: true });
 selected = { provider: "p", model: "b" };
 selected = { provider: "p", model: "a" };
 await gate.guard();
 console.log("OMP a→b→a allowed; baseline revision=" + baseline.revision + ", current=" + runtime.probe({ owner: baseline }).state.revision);
} finally { await runtime.close(); rmSync(root, { recursive: true, force: true }); }
