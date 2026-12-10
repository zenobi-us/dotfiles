// Launches Tern tabs beside the parent pane; process signals determine completion.
// Tern CLI reference: `tern new --help`, `tern ls --help` (Tern 0.9).
import { existsSync } from "node:fs";
import { prepareLaunch, run } from "../shell-launch.ts";
import { waitForRunSignal, writeRunSignal, type RunSignal } from "../signals.ts";
import type { MuxerModule, WaitRequest } from "./types.ts";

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
      "--", ...prepareLaunch(request),
    ])) as { block?: unknown };
    if (typeof opened.block !== "number") throw new Error("tern new tab did not return a block id.");
    const target = String(opened.block);
    if (request.title !== undefined) run(tern, ["rename", target, request.title]);
    return { target };
  },
  wait: waitForTern,
} satisfies MuxerModule;

// The launch script's signal is the completion authority. A pane that closes,
// or a program that dies, before the script reports leaves no signal, so the
// native pane wait records that end instead of letting the run wait forever.
async function waitForTern({ manifest, afterSequence, timeoutMs }: WaitRequest): Promise<RunSignal | null> {
  const signal = waitForRunSignal(manifest.runId, afterSequence, timeoutMs);
  const pane = Bun.spawn([ternCommand(), "wait", manifest.target, "--until", "exit"], { env: process.env, stdout: "ignore", stderr: "pipe" });
  try {
    const first = await Promise.race([
      signal.then(() => undefined),
      Promise.all([pane.exited, new Response(pane.stderr).text()]),
    ]);
    if (first) await recordPaneEnd(manifest.runId, manifest.target, first[0], first[1]);
    return await signal;
  } finally {
    pane.kill();
  }
}

async function recordPaneEnd(runId: string, target: string, exitCode: number, stderr: string): Promise<void> {
  let end: Parameters<typeof writeRunSignal> | undefined;
  if (/the pane was closed|no block is called/.test(stderr)) {
    end = [runId, "cancelled", "process", { detail: `Tern pane ${target} closed before the launch script reported completion.` }];
  } else if (!stderr.trim()) {
    end = [runId, "failed", "process", { exitCode, detail: `Tern pane ${target} program exited before the launch script reported completion.` }];
  }
  // Any other tern error says nothing about the child; keep waiting on its signal.
  if (!end) return;
  try {
    await writeRunSignal(...end);
  } catch (error) {
    // The launch script reported first; its terminal signal stands.
    if (!(error instanceof Error && error.message === "Terminal completion evidence is immutable")) throw error;
  }
}

// Tern sets TERN_EXE in its panes; PATH wins so a caller can pin another build.
// On Windows TERN_EXE names the tern.com console launcher, which Bun cannot
// spawn by path, so the tern.exe installed beside it is used instead.
function ternCommand(): string {
  const fromPath = Bun.which("tern", { PATH: process.env.PATH });
  if (fromPath) return fromPath;
  const configured = process.env.TERN_EXE;
  if (!configured) throw new Error("tern is not on PATH and TERN_EXE is not set.");
  const beside = configured.replace(/\.com$/i, ".exe");
  return beside !== configured && existsSync(beside) ? beside : configured;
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
