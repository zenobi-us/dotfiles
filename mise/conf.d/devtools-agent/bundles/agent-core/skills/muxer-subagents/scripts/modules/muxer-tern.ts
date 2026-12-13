import { existsSync, realpathSync } from "node:fs";
import { basename } from "node:path";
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
    const sessions = inventory(JSON.parse(run(tern, ["ls", "--json"])));
    const cwd = realpathSync(request.cwd);
    const matches = sessions.filter((session) => session.tabs.some((tab) =>
      tab.blocks.some((block) => canonicalDirectory(block.cwd) === cwd)));
    if (matches.length > 1) throw new Error("Multiple Tern sessions match the target directory; choose a unique workspace before launching.");
    const parent = process.env.TERN_PANE ? protocolId(process.env.TERN_PANE) : focusedBlock(sessions);
    const destination = matches[0]
      ? ["tab", matches[0].id]
      : ["session", basename(cwd)];
    let created: unknown;
    try {
      created = JSON.parse(run(tern, [
        "new", ...destination, "--cwd", cwd, "--keep-open", "--json", "--",
        ...prepareLaunch(request),
      ]));
    } finally {
      // Creation selects the new block; only restore a parent we can identify.
      if (parent) run(tern, ["focus", parent, "--json"]);
    }
    const result = object(created);
    const session = protocolId(result.session);
    protocolId(result.tab);
    const target = protocolId(result.block);
    if (matches[0] && session !== matches[0].id) throw new Error("Tern created a block in an unexpected session; inspect the retained run before retrying.");
    if (request.title !== undefined) run(tern, ["rename", target, request.title]);
    return { target };
  },
  wait: waitForTern,
} satisfies MuxerModule;

interface Block { id: string; cwd: string; focused: boolean }
interface Tab { id: string; shown: boolean; blocks: Block[] }
interface Session { id: string; shown: boolean; tabs: Tab[] }

function inventory(value: unknown): Session[] {
  return array(object(value).sessions).map((entry) => {
    const session = object(entry);
    return {
      id: protocolId(session.id), shown: session.shown === true,
      tabs: array(session.tabs).map((entry) => {
        const tab = object(entry);
        return {
          id: protocolId(tab.id), shown: tab.shown === true,
          blocks: array(tab.blocks).map((entry) => {
            const block = object(entry);
            if (typeof block.cwd !== "string") throw new Error("Tern inventory block is missing its working directory.");
            return { id: protocolId(block.id), cwd: block.cwd, focused: block.focused === true };
          }),
        };
      }),
    };
  });
}

function focusedBlock(sessions: Session[]): string | undefined {
  const focused = sessions.filter((session) => session.shown).flatMap((session) =>
    session.tabs.filter((tab) => tab.shown).flatMap((tab) => tab.blocks.filter((block) => block.focused)));
  return focused.length === 1 ? focused[0].id : undefined;
}

function canonicalDirectory(cwd: string): string | undefined {
  if (!cwd) return undefined;
  try {
    return realpathSync(cwd);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT" || (error as NodeJS.ErrnoException).code === "ENOTDIR") return undefined;
    throw error;
  }
}

function protocolId(value: unknown): string {
  if ((typeof value === "number" && Number.isSafeInteger(value) && value > 0)
    || (typeof value === "string" && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)))) return String(value);
  throw new Error("Tern returned an invalid ID; expected a positive safe integer. Inspect the retained run before retrying.");
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Tern returned an invalid JSON object.");
  return value as Record<string, unknown>;
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error("Tern inventory is missing a session, tab, or block list.");
  return value;
}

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
