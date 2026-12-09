// Launches Tern tabs beside the parent pane; process signals determine completion.
// Tern CLI reference: `tern new --help`, `tern ls --help` (Tern 0.9).
import { run, shellLaunch } from "../shell-launch.ts";
import { waitForRunSignal } from "../signals.ts";
import type { MuxerModule } from "./types.ts";

export const muxer = {
  id: "tern",
  contract: "references/muxers/tern.md",
  promptLifetime: "process",
  detect: (environment) => Boolean(environment.TERN_PANE),
  supports: () => true,
  async launch(request) {
    const tern = ternCommand();
    const session = parentSession(tern);
    // --keep-open keeps a successful child readable until the caller closes it.
    const opened = JSON.parse(run(tern, [
      "new", "tab", session, "--cwd", request.cwd, "--keep-open", "--json",
      "--", "sh", "-lc", shellLaunch(request),
    ])) as { block?: unknown };
    if (typeof opened.block !== "number") throw new Error("tern new tab did not return a block id.");
    const target = String(opened.block);
    if (request.title !== undefined) run(tern, ["rename", target, request.title]);
    return { target };
  },
  wait: ({ manifest, afterSequence, timeoutMs }) => waitForRunSignal(manifest.runId, afterSequence, timeoutMs),
} satisfies MuxerModule;

// Tern sets TERN_EXE in its panes; PATH wins so a caller can pin another build.
function ternCommand(): string {
  const command = Bun.which("tern", { PATH: process.env.PATH }) || process.env.TERN_EXE;
  if (!command) throw new Error("tern is not on PATH and TERN_EXE is not set.");
  return command;
}

// Session names need not be unique, so the child tab is addressed by session id.
function parentSession(tern: string): string {
  const pane = process.env.TERN_PANE;
  if (!pane) throw new Error("tern requires TERN_PANE to locate the parent session.");
  const listing = JSON.parse(run(tern, ["ls", "--json"])) as {
    sessions: Array<{ id: number; tabs: Array<{ blocks: Array<{ id: number }> }> }>;
  };
  const session = listing.sessions.find((entry) => entry.tabs.some((tab) => tab.blocks.some((block) => String(block.id) === pane)));
  if (!session) throw new Error(`no Tern session holds block ${pane}.`);
  return String(session.id);
}
