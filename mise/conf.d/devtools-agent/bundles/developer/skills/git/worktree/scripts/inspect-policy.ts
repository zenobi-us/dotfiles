#!/usr/bin/env -S mise x -- bun --install=fallback
import { isAbsolute } from "node:path";
import { inspectPolicy } from "./policy";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";

export async function runPolicyCommand(args: string[]): Promise<void> {
  try {
    const flags = new Map<string, string>();
    for (let index = 0; index < args.length; index += 2) {
      const key = args[index]!;
      const value = args[index + 1];
      if (!["--repository", "--agent", "--caller-model", "--caller-provider"].includes(key) || flags.has(key) || !value || value.startsWith("--")) throw new Error("Usage: inspect-policy.ts --repository <absolute-context-checkout> --agent <agent> [--caller-model <selector> [--caller-provider <provider>]]");
      flags.set(key, value);
    }
    const repository = flags.get("--repository");
    const agent = flags.get("--agent");
    if (!repository || !isAbsolute(repository) || !agent) throw new Error("An absolute designated context checkout and agent are required.");
    if (flags.has("--caller-provider") && !flags.has("--caller-model")) throw new Error("Caller provider requires caller model.");
    const exec: Exec = async (command, argv, cwd) => {
      const child = Bun.spawn([command, ...argv], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
      const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
      return { stdout: code === 0 ? stdout : `${stdout}\n${stderr}`, code };
    };
    const caller = flags.has("--caller-model") ? { model: flags.get("--caller-model")!, ...(flags.has("--caller-provider") ? { provider: flags.get("--caller-provider")! } : {}) } : undefined;
    console.log(JSON.stringify(await inspectPolicy(repository, agent, exec, caller), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
if (import.meta.main) await runPolicyCommand(process.argv.slice(2));
