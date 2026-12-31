import { applyIntegration } from "/home/zenobius/.omp/agent/bundles/developer/skills/git/worktree/scripts/integration.ts";
import { writeFile } from "node:fs/promises";
const repository = process.cwd();
const evidence = repository + "/workflows/idea-capture-and-conversion-07-corrections/artifacts/evidence/dc96f7c8-5dd5-4a7d-8601-3cdba9e024c3";
const plan = await Bun.file(evidence + "/integration-plan.json").json();
const checks = await Bun.file(evidence + "/integration-checks.json").json();
const message = await Bun.file(evidence + "/integration-message.txt").text();
const commands: unknown[] = [];
let sequence = 0;
const exec = async (command: string, argv: string[], cwd = repository) => {
  const n = ++sequence;
  const validation = checks.some((check: { argv: string[] }) => JSON.stringify(check.argv) === JSON.stringify([command, ...argv]));
  const actual = validation ? ["timeout", "--kill-after=5s", command === "mise" && argv.includes("install") ? "120s" : "60s", command, ...argv] : [command, ...argv];
  const process = Bun.spawn(actual, { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited]);
  const entry = { argv: [command, ...argv], actual_argv: actual, cwd, exit_code: code, stdout, stderr };
  await writeFile(`${evidence}/command-${String(n).padStart(3, "0")}.json`, JSON.stringify(entry, null, 2) + "\n", { flag: "wx" });
  commands.push(entry);
  console.log(`COMMAND ${n} EXIT ${code}: ${[command, ...argv].join(" ")}`);
  return { code, stdout: validation || code ? stdout + (stderr ? "\n" + stderr : "") : stdout };
};
try {
  const result = await applyIntegration(repository, "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-idea-capture-and-conversion-07-corrections", plan, checks, message, exec, { remote: "origin", ref: "refs/heads/master" });
  await writeFile(evidence + "/integration-response.json", JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  console.log("INTEGRATION SUCCESS");
} catch (error) {
  await writeFile(evidence + "/integration-failure.json", JSON.stringify({ error: error instanceof Error ? error.message : String(error), commands }, null, 2) + "\n", { flag: "wx" });
  console.log("INTEGRATION FAILED: " + (error instanceof Error ? error.message.split("\n")[0] : String(error)));
  process.exitCode = 1;
}
