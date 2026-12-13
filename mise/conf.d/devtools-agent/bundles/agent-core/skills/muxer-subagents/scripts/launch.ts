#!/usr/bin/env -S mise exec -- bun run --install=fallback
// Pane program for tmux, Zellij and Tern children. It replaces the former
// POSIX launch script with the same steps, so it also runs on Windows:
// enter cwd, export the assigned environment, register ownership, signal
// running, run the agent, map its exit to a completion signal, remove the handoff.
import { readFileSync, rmSync, rmdirSync } from "node:fs";
import { constants } from "node:os";
import { dirname } from "node:path";
import { observeResources } from "./resources.ts";
import { writeRunSignal } from "./signals.ts";
import type { LaunchSpec } from "./shell-launch.ts";

// The former script trapped these. Windows delivers only SIGINT and SIGHUP.
const TRAPPED: readonly NodeJS.Signals[] = process.platform === "win32" ? ["SIGINT", "SIGHUP"] : ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"];

const HANGUP_GRACE_MS = 100;

function readSpec(path: string): LaunchSpec {
  const spec = JSON.parse(readFileSync(path, "utf8")) as LaunchSpec;
  const strings = (value: unknown) => typeof value === "object" && value !== null && Object.values(value).every(item => typeof item === "string");
  if (typeof spec.runId !== "string" || typeof spec.cwd !== "string" || typeof spec.promptFile !== "string" ||
    !Number.isInteger(spec.depth) || !Array.isArray(spec.argv) || spec.argv.length === 0 || !strings(spec.argv) || !strings(spec.environment)) {
    throw new Error(`Invalid launch spec: ${path}`);
  }
  return spec;
}

function cleanup(spec: LaunchSpec, specFile: string): void {
  rmSync(spec.promptFile, { force: true });
  rmSync(specFile, { force: true });
  try { rmdirSync(dirname(spec.promptFile)); } catch { /* Not empty or already gone, as `rmdir 2>/dev/null` allowed. */ }
}

// A shell reports a signal death as 128 plus the signal number.
function shellStatus(exitCode: number | null, signal: NodeJS.Signals | null): number {
  if (exitCode !== null) return exitCode;
  return 128 + (signal ? constants.signals[signal] ?? 0 : 0);
}

async function main(specFile: string): Promise<number> {
  const spec = readSpec(specFile);
  process.chdir(spec.cwd);
  if (process.platform !== "win32") process.umask(0o077);
  Object.assign(process.env, { MUXER_SUBAGENT_DEPTH: String(spec.depth) }, spec.environment);
  const { runId } = spec;

  // As a shell trap did, a signal is recorded once the agent ends. The agent
  // shares the terminal, so the terminal already delivers it there.
  let pending: NodeJS.Signals | undefined;
  for (const signal of TRAPPED) process.on(signal, () => { pending ??= signal; });

  await observeResources(runId, process.pid);
  await writeRunSignal(runId, "running", "process");

  const [command, ...args] = spec.argv;
  const executable = Bun.which(command!, { PATH: process.env.PATH ?? "" });
  let status: number;
  if (!executable) {
    console.error(`${command}: command not found`);
    status = 127;
  } else {
    const child = Bun.spawn([executable, ...args], { cwd: spec.cwd, env: process.env, stdio: ["inherit", "inherit", "inherit"] });
    await child.exited;
    status = shellStatus(child.exitCode, child.signalCode as NodeJS.Signals | null);
  }
  // A Windows pane close kills the agent and hangs up this launcher in the
  // same millisecond, after the agent exit is seen. Wait so that hangup counts.
  await Bun.sleep(HANGUP_GRACE_MS);

  try {
    if (pending) {
      status = 128 + (constants.signals[pending] ?? 0);
      await writeRunSignal(runId, "cancelled", "process", { exitCode: status });
    } else if (status === 0) {
      await writeRunSignal(runId, "completed", "process", { exitCode: 0 });
    } else {
      await writeRunSignal(runId, "failed", "process", { exitCode: status });
    }
  } catch (error) {
    if (!(error instanceof Error && error.message === "Terminal completion evidence is immutable")) throw error;
  } finally {
    cleanup(spec, specFile);
  }
  return status;
}

if (import.meta.main) {
  const [specFile] = process.argv.slice(2);
  if (!specFile) throw new Error("usage: launch.ts <launch.json>");
  process.exit(await main(specFile));
}
