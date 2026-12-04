// Isolates real CLI reads from GitHub. The fixture rejects every unrecognised command.
import { chmod, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveCommand } from "./core.ts";

export async function makeFixture(): Promise<{ root: string; repo: string; gh: string; env: Record<string, string> }> {
  const root = await mkdtemp(join(tmpdir(), "pr-results-"));
  const repo = join(root, "repo");
  const bin = join(root, "bin");
  await mkdir(repo);
  await mkdir(bin);
  const gh = join(bin, "gh");
  await writeFile(gh, `#!${process.execPath}
const args = process.argv.slice(2);
const query = args.find(arg => arg.startsWith("query=")) ?? "";
const cursor = args.find(arg => arg.startsWith("cursor="));
const log = process.env.PR_FIXTURE_LOG;
await Bun.write(log, (await Bun.file(log).exists() ? await Bun.file(log).text() : "") + JSON.stringify(args) + "\\n");
const author = login => ({ __typename: "User", login });
const body = "  Authored **body**\\n\\nkeep trailing spaces  ";
const item = (id, login, extra = {}) => ({ id, url: "https://github.com/fixture/repo/pull/7#" + id, body, createdAt: "2026-12-01T00:00:00Z", author: author(login), ...extra });
const block = (nodes, next = null) => ({ nodes, pageInfo: { hasNextPage: next !== null, endCursor: next } });
const comment = i => ({ body: body + i, author: author("reviewer"), createdAt: "2026-12-01T00:00:00Z", path: "a.ts", line: 3 });
const thread = (id, resolved, comments) => ({ id, isResolved: resolved, isOutdated: false, path: "a.ts", line: 3, comments, schemaVersion: "external/v99" });
let result;
if (args[0] === "repo" && args.includes("defaultBranchRef")) result = "main";
else if (args[0] === "repo") result = { nameWithOwner: "fixture/repo" };
else if (args[0] === "pr" && args[1] === "list") result = [{ number: 7, title: "Fixture PR", url: "https://github.com/fixture/repo/pull/7", schemaVersion: "native/v99" }];
else if (args[0] === "pr" && args[1] === "view") result = { number: 7, url: "https://github.com/fixture/repo/pull/7", state: "CLOSED", isDraft: false, baseRefName: "main", headRefName: "feature/fixture", headRefOid: "a".repeat(40), createdAt: "2026-11-01T00:00:00Z", reviews: [], schemaVersion: "native/v99" };
else if (args[0] === "pr" && args[1] === "checks") result = [{ name: "test", bucket: "pass", workflow: "CI", link: "https://example.com/check" }];
else if (args[0] === "api" && args[1]?.includes("/git/commits/")) result = { committer: { date: "2026-11-30T00:00:00Z" } };
else if (args[0] === "api" && args[1] === "graphql" && !query.includes("mutation")) {
  if (query.includes("node(id:")) result = { data: { node: { comments: block([comment(100)]) } } };
  else {
    let connection, value;
    if (query.includes("reviewThreads(")) { connection = "reviewThreads"; value = cursor ? block([thread("T2", true, block([]))]) : block([thread("T1", false, block(Array.from({ length: 100 }, (_, i) => comment(i)), "C1"))], "T2"); }
    else if (query.includes("reviews(")) { connection = "reviews"; value = block([item("R1", "reviewer", { state: "CHANGES_REQUESTED", submittedAt: "2026-12-02T00:00:00Z" })]); }
    else { connection = "comments"; value = cursor ? block([item("C2", "reviewer"), item("ignored", "CUSTOM")]) : block([item("author", "owner"), item("bot", "robot", { author: { __typename: "Bot", login: "robot" } }), item("minimized", "reviewer", { isMinimized: true })], "C2"); }
    result = { data: { repository: { pullRequest: { author: author("owner"), [connection]: value } } }, schemaVersion: "external/v99" };
  }
} else { console.error("Fixture refused command: " + JSON.stringify(args)); process.exit(99); }
console.log(typeof result === "string" ? result : JSON.stringify(result));
`);
  await chmod(gh, 0o755);
  const git = resolveCommand("git")!;
  const gitEnv = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" };
  const run = (args: string[], cwd = repo) => {
    const result = Bun.spawnSync([git, ...args], { cwd, env: gitEnv, stdout: "pipe", stderr: "pipe" });
    if (result.exitCode) throw new Error(new TextDecoder().decode(result.stderr));
  };
  run(["init", "--bare", join(root, "origin.git")], root);
  run(["init", "-b", "main"]);
  run(["config", "user.name", "Fixture"]);
  run(["config", "user.email", "fixture@example.invalid"]);
  await writeFile(join(repo, "a.ts"), "export const fixture = true;\n");
  run(["add", "a.ts"]);
  run(["-c", "core.hooksPath=/dev/null", "commit", "-m", "fixture", "--no-gpg-sign"]);
  run(["remote", "add", "origin", join(root, "origin.git")]);
  run(["push", "origin", "main"]);
  run(["switch", "-c", "feature/fixture"]);
  await writeFile(join(repo, "b.ts"), "export const changed = true;\n");
  run(["add", "b.ts"]);
  run(["-c", "core.hooksPath=/dev/null", "commit", "-m", "change", "--no-gpg-sign"]);
  const config = join(root, "gh-config");
  await mkdir(config);
  return { root, repo, gh, env: {
    PATH: `${bin}:${process.env.PATH}`, MISE_DISABLE_TOOLS: "github-cli", GH_CONFIG_DIR: config,
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
    GH_TOKEN: "fixture-invalid", GITHUB_TOKEN: "fixture-invalid", GH_ENTERPRISE_TOKEN: "fixture-invalid", GITHUB_ENTERPRISE_TOKEN: "fixture-invalid",
    GH_HOST: "github.com", GH_PROMPT_DISABLED: "1", PR_FIXTURE_LOG: join(root, "requests.jsonl"),
  } };
}
