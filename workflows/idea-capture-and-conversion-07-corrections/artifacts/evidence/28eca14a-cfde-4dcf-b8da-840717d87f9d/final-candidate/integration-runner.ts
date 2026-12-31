import { applyIntegration } from "/home/zenobius/.omp/agent/bundles/developer/skills/git/worktree/scripts/integration.ts";
import { writeFile, realpath, stat } from "node:fs/promises";
const repository = process.cwd();
const evidence = repository + "/workflows/idea-capture-and-conversion-07-corrections/artifacts/evidence/28eca14a-cfde-4dcf-b8da-840717d87f9d/final-candidate";
const plan = await Bun.file(evidence + "/integration-plan.json").json();
const checks = await Bun.file(evidence + "/integration-checks.json").json();
const message = await Bun.file(evidence + "/integration-message.txt").text();
const commands: unknown[] = [];
let sequence = 0;
const exec = async (command: string, argv: string[], cwd = repository) => {
  const n = ++sequence;
  const validation = checks.some((check: { argv: string[] }) => JSON.stringify(check.argv) === JSON.stringify([command, ...argv]));
  const install = validation && command === "mise" && argv.includes("install");
  if (install) {
    const actualPath = await realpath(cwd);
    const home = await stat("/var/home/zenobius");
    const candidate = await stat(actualPath);
    if (!actualPath.startsWith("/var/home/zenobius/.cache/idea-goal.FYfrvk/finish-worktrees/integration-") || candidate.dev !== home.dev) throw new Error("Actual candidate is not on the approved home filesystem; install not started.");
    const df = Bun.spawnSync(["df", "-Pk", actualPath]);
    if (df.exitCode) throw new Error("Cannot observe actual candidate capacity before install.");
    await writeFile(evidence + "/candidate-placement.json", JSON.stringify({ observed_at: new Date().toISOString(), actual_path: actualPath, device: candidate.dev, home_device: home.dev, placement_env: process.env.WORKTRUNK_WORKTREE_PATH, capacity: df.stdout.toString() }, null, 2) + "\n", { flag: "wx" });
    console.log("CANDIDATE PLACEMENT VERIFIED: " + actualPath);
  }
  const actual = validation ? ["timeout", "--kill-after=5s", install ? "120s" : argv.some(arg => arg.endsWith("/coverage.test.ts")) ? "300s" : "60s", command, ...argv] : [command, ...argv];
  const child = Bun.spawn(actual, { cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const entry = { argv: [command, ...argv], actual_argv: actual, cwd, exit_code: code, stdout, stderr };
  await writeFile(`${evidence}/command-${String(n).padStart(3, "0")}.json`, JSON.stringify(entry, null, 2) + "\n", { flag: "wx" });
  commands.push(entry);
  console.log(`COMMAND ${n} EXIT ${code}: ${[command, ...argv].join(" ")}`);
  if (/(authentication failed|could not read Username|could not read Password|HTTP[^\n]*(401|403)|credential[^\n]*(cancel|missing)|Permission denied \(publickey\))/i.test(stdout + "\n" + stderr)) throw new Error("Git authentication failed; stopped without retry.");
  return { code, stdout: validation || code || (command === "wt" && argv.includes("hook")) ? stdout + (stderr ? "\n" + stderr : "") : stdout };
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
