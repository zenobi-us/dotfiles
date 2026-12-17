import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname } from "node:path";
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
    const placement = placeLaunch(sessions, cwd);
    const parent = process.env.TERN_PANE ? protocolId(process.env.TERN_PANE) : focusedBlock(sessions);
    const destination = placement.session
      ? ["tab", placement.session.id]
      : ["session", placement.name];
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
    if (placement.session && session !== placement.session.id) throw new Error("Tern created a block in an unexpected session; inspect the retained run before retrying.");
    if (request.title !== undefined) run(tern, ["rename", target, request.title]);
    return { target };
  },
  wait: waitForTern,
} satisfies MuxerModule;

// A Git target joins its repository's session, so every worktree of one
// repository shares a session: first the session that holds the default-branch
// checkout, then any session with a block in the repository, else a new session
// named after the repository. A target outside Git keeps exact-directory placement.
function placeLaunch(sessions: Session[], cwd: string): { session?: Session; name: string } {
  const repository = checkout(cwd);
  if (!repository) {
    const matches = sessions.filter((session) => blocks(session).some((block) => canonicalDirectory(block.cwd) === cwd));
    if (matches.length > 1) throw new Error("Multiple Tern sessions match the target directory; choose a unique workspace before launching.");
    return { session: matches[0], name: basename(cwd) };
  }
  const name = repositoryName(repository.commonDir);
  const defaultBranch = repositoryDefaultBranch(cwd);
  const checkouts = new Map<string, Checkout | undefined>();
  const inRepository = (block: Block) => {
    const directory = canonicalDirectory(block.cwd);
    if (!directory) return undefined;
    if (!checkouts.has(directory)) checkouts.set(directory, checkout(directory));
    const found = checkouts.get(directory);
    return found?.commonDir === repository.commonDir ? found : undefined;
  };
  const related = sessions
    .map((session) => ({ session, found: blocks(session).map(inRepository).filter((found) => found !== undefined) }))
    .filter(({ found }) => found.length > 0);
  const onDefault = defaultBranch ? related.filter(({ found }) => found.some((entry) => entry.branch === defaultBranch)) : [];
  const candidates = onDefault.length > 0 ? onDefault : related;
  return { session: preferredSession(candidates, name), name };
}

// Ties go to the session named after the repository, then the session with the
// most blocks in it, then the oldest (lowest) ID.
function preferredSession(candidates: Array<{ session: Session; found: Checkout[] }>, name: string): Session | undefined {
  const named = (session: Session) => session.name.toLowerCase() === name.toLowerCase() ? 1 : 0;
  return [...candidates].sort((a, b) =>
    named(b.session) - named(a.session)
    || b.found.length - a.found.length
    || (BigInt(a.session.id) < BigInt(b.session.id) ? -1 : 1))[0]?.session;
}

interface Checkout { commonDir: string; branch: string }

function checkout(directory: string): Checkout | undefined {
  const lines = git(directory, ["rev-parse", "--path-format=absolute", "--git-common-dir", "--abbrev-ref", "HEAD"])?.split(/\r?\n/);
  if (!lines || lines.length !== 2) return undefined;
  const commonDir = canonicalDirectory(lines[0]);
  return commonDir ? { commonDir, branch: lines[1] } : undefined;
}

function repositoryDefaultBranch(directory: string): string | undefined {
  const remote = git(directory, ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]);
  if (remote) return remote.replace(/^origin\//, "");
  const configured = git(directory, ["config", "--get", "init.defaultBranch"]);
  const local = (branch: string) => git(directory, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]) !== undefined;
  return [configured, "main", "master"].find((branch) => branch && local(branch));
}

// A bare repository is its own common directory; otherwise it is <top>/.git.
function repositoryName(commonDir: string): string {
  return basename(commonDir) === ".git" ? basename(dirname(commonDir)) : basename(commonDir).replace(/\.git$/, "");
}

function git(directory: string, args: string[]): string | undefined {
  const result = spawnSync("git", ["-C", directory, ...args], { encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : undefined;
}

function blocks(session: Session): Block[] {
  return session.tabs.flatMap((tab) => tab.blocks);
}

interface Block { id: string; cwd: string; focused: boolean }
interface Tab { id: string; shown: boolean; blocks: Block[] }
interface Session { id: string; name: string; shown: boolean; tabs: Tab[] }

function inventory(value: unknown): Session[] {
  return array(object(value).sessions).map((entry) => {
    const session = object(entry);
    return {
      id: protocolId(session.id), name: typeof session.name === "string" ? session.name : "", shown: session.shown === true,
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
