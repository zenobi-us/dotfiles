// Muxers that start a pane program share the launcher argv, not terminal commands.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LaunchRequest } from "./modules/types.ts";

export function run(command: string, args: readonly string[], cwd?: string): string {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || `${command} exited with status ${result.status}`);
  }
  return result.stdout.trim();
}

export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

// What scripts/launch.ts reads. It lives beside the prompt, so launch cleanup removes both.
export interface LaunchSpec {
  runId: string;
  cwd: string;
  depth: number;
  promptFile: string;
  environment: Record<string, string>;
  argv: string[];
}

export function launchSpecPath(promptFile: string): string {
  return join(dirname(promptFile), "launch.json");
}

// Writes the launch spec and returns the pane program. On POSIX a login shell
// execs the launcher, so the agent keeps the profile environment (PATH, mise)
// that the muxer server's own environment can lack. Windows has no login
// shell; the pane environment is already the user's environment.
export function prepareLaunch(request: LaunchRequest, platform: NodeJS.Platform = process.platform): string[] {
  const spec: LaunchSpec = {
    runId: request.runId,
    cwd: request.cwd,
    depth: request.depth,
    promptFile: request.promptFile,
    environment: { ...request.environment },
    argv: [...request.agent.argv],
  };
  const specFile = launchSpecPath(request.promptFile);
  writeFileSync(specFile, `${JSON.stringify(spec)}\n`, { mode: 0o600, flag: "wx" });
  const launcher = fileURLToPath(new URL("./launch.ts", import.meta.url));
  if (platform === "win32") return [process.execPath, launcher, specFile];
  return ["sh", "-lc", `exec ${[process.execPath, launcher, specFile].map(shellQuote).join(" ")}`];
}
