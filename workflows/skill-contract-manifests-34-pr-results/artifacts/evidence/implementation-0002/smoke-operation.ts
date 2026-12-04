#!/usr/bin/env -S mise exec -- bun run --install=fallback
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile, cp, chmod, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeFixture } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-34-pr-results/mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/fixture.ts";
import { formatHuman as formatMeta } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-34-pr-results/mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/meta.ts";
import { formatHuman as formatThreads } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-34-pr-results/mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/threads.ts";
const source = "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-34-pr-results";
const owner = join(source, "mise/conf.d/devtools-agent/bundles/developer/skills/git/pr");
const contracts = "/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts";
const evidence = await mkdtemp(join(tmpdir(), "pr-smoke-evidence-"));
const fixture = await makeFixture();
const checks: Record<string, unknown>[] = [];
const artifacts: Record<string, string> = {};
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
async function run(id: string, argv: string[], cwd: string, expected = 0, env: Record<string, string> = {}) {
  const startedAt = new Date().toISOString();
  const child = Bun.spawn(argv, { cwd, env: { ...process.env, ...env }, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, exitCode] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const record = { id, argv, cwd, expected, exitCode, startedAt, stdout, stderr };
  checks.push({ id, argv, cwd, expected, exitCode, startedAt, ref: id + ".json" });
  artifacts[id + ".json"] = JSON.stringify(record, null, 2) + "\n";
  assert.equal(exitCode, expected, `${id}: ${stderr}`);
  return stdout;
}
try {
  const identity = (await run("source-identity", ["git", "rev-parse", "HEAD", "HEAD^{tree}"], source)).trim().split("\n");
  const changed = (await run("changed-files", ["git", "show", "--format=", "--name-only", "HEAD"], source)).trim().split("\n");
  const sourceBefore = await run("source-clean", ["git", "status", "--porcelain"], source);
  assert.equal(sourceBefore, "");
  const before = await Promise.all(["a.ts", "b.ts"].map(file => readFile(join(fixture.repo, file), "utf8")));
  const meta = JSON.parse(await run("metadata", [join(owner, "scripts/pr.ts"), "meta", "--json"], fixture.repo, 0, fixture.env));
  assert.equal(meta.schemaVersion, "pr-metadata/v1");
  assert.deepEqual(meta.changedFiles, ["b.ts"]);
  assert.equal(meta.changedFilesCount, 1);
  assert.equal(meta.hasExistingPr, true);
  assert.equal(meta.prNumber, 7);
  assert.equal(meta.prTitle, "Fixture PR");
  assert.equal(meta.currentBranch, "feature/fixture");
  assert.equal(meta.remoteHeadSha, null);
  assert.match(formatMeta(meta), /changedFiles:\nb.ts/);
  const reviewText = await run("threads", [join(owner, "scripts/pr.ts"), "threads", "list", "7", "--json", "--ignore-author", "custom"], fixture.repo, 0, fixture.env);
  const review = JSON.parse(reviewText);
  assert.deepEqual([review.total, review.unresolved], [2, 1]);
  assert.equal(review.schemaVersion, "pr-review-state/v1");
  assert.deepEqual(review.threads.map((thread: { id: string }) => thread.id), ["T1", "T2"]);
  assert.equal(review.threads[0].comments.length, 101);
  assert.equal(review.threads[0].comments[100].body, "  Authored **body**\n\nkeep trailing spaces  100");
  assert.equal(review.threads[0].comments[100].author, "reviewer");
  assert.deepEqual(review.comments.map((item: { id: string; author: string }) => [item.id, item.author]), [["C2", "reviewer"], ["R1", "reviewer"]]);
  assert.match(formatThreads(review), /T1/);
  const watch = JSON.parse(await run("watch", [join(owner, "scripts/pr.ts"), "watch", "7"], fixture.repo, 12, fixture.env));
  assert.equal(watch.schemaVersion, "pr-watch-event/v1");
  assert.equal(watch.event, "closed");
  assert.equal(watch.threads.unresolved, 1);
  const valid = JSON.parse(await run("branch-build", [join(owner, "scripts/pr.ts"), "branch", "build", "fix", "retained body", "--ticket", "ABC-7", "--json"], fixture.repo, 0, fixture.env));
  assert.equal(valid.branch, "fix/ABC-7-retained-body");
  const invalid = JSON.parse(await run("branch-invalid", [join(owner, "scripts/pr.ts"), "branch", "validate", "main", "--json"], fixture.repo, 1, fixture.env));
  assert.equal(invalid.schemaVersion, "branch-verdict/v1");
  assert.equal(invalid.valid, false);
  const beforeRequests = (await readFile(fixture.env.PR_FIXTURE_LOG, "utf8")).trim().split("\n").length;
  await run("unsafe-repository", [join(owner, "scripts/pr.ts"), "threads", "list", "https://github.com/another/repo/pull/7", "--json"], fixture.repo, 1, fixture.env);
  const afterRequests = (await readFile(fixture.env.PR_FIXTURE_LOG, "utf8")).trim().split("\n").length;
  assert.equal(afterRequests - beforeRequests, 1);
  const preservation: unknown[] = [];
  for (const [id, record, read] of [["metadata", meta, formatMeta], ["review", review, formatThreads]] as const) {
    for (const [name, change, rejects] of [["current", { authored: { body: "  exact\nbody  ", schemaVersion: "opaque/v99" } }, false], ["unknown", { schemaVersion: "unknown/v99" }, true], ["conflicting", { schema: "other/v1" }, true], ["malformed", { schemaVersion: null }, true]] as const) {
      const file = join(fixture.root, id + "-" + name + ".json");
      const bytes = " \n" + JSON.stringify({ ...record, ...change }, null, 2) + "\n\n";
      await writeFile(file, bytes);
      const parsed: unknown = JSON.parse(await readFile(file, "utf8"));
      if (rejects) assert.throws(() => read(parsed)); else read(parsed);
      const after = await readFile(file, "utf8");
      assert.equal(after, bytes);
      preservation.push({ id, name, rejected: rejects, beforeSha256: hash(bytes), afterSha256: hash(after), bytes: Buffer.byteLength(bytes) });
      artifacts[id + "-" + name + ".json"] = bytes;
    }
  }
  assert.deepEqual(await Promise.all(["a.ts", "b.ts"].map(file => readFile(join(fixture.repo, file), "utf8"))), before);
  const base = join(fixture.root, "baseline");
  for (const file of ["scripts/pr.ts", "scripts/core.ts", "scripts/commands/meta.ts", "scripts/commands/threads.ts", "scripts/commands/branch.ts", "scripts/commands/watch.ts"]) {
    const text = await run("baseline-" + file.replaceAll("/", "-"), ["git", "show", "32f03b1de98d9a5de018ab21106e22fbc6395c65:mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/" + file], source);
    const path = join(base, file);
    await mkdir(join(path, ".."), { recursive: true });
    await writeFile(path, text);
    if (file === "scripts/pr.ts") await chmod(path, 0o755);
  }
  const old = JSON.parse(await run("baseline-thread-operation", [join(base, "scripts/pr.ts"), "threads", "list", "7", "--json", "--ignore-author", "custom"], fixture.repo, 0, fixture.env));
  assert.equal(old.threads[0].comments.length, 100);
  const copied = join(fixture.root, "integrated-skill");
  await cp(owner, copied, { recursive: true });
  await mkdir(join(copied, "node_modules"));
  await writeFile(join(copied, "package.json"), "{\"private\":true}\n");
  const integrated = JSON.parse(await run("existing-node-modules", [join(copied, "scripts/pr.ts"), "branch", "validate", "feature/fixture", "--json"], fixture.repo, 0, fixture.env));
  assert.equal(integrated.valid, true);
  assert.equal(integrated.schemaVersion, "branch-verdict/v1");
  await run("regressions", ["mise", "exec", "--", "bun", "test", join(owner, "scripts/results.test.ts")], source);
  await run("manifest-validate", [contracts, "validate", "--skill", owner], "/tmp");
  const manifest = JSON.parse(await readFile(join(owner, "contracts.json"), "utf8"));
  for (const id of Object.keys(manifest.contracts)) await run("resolve-" + id.replace("/", "-"), [contracts, "resolve", "--skill", owner, "--contract", id], "/tmp");
  const requests = await readFile(fixture.env.PR_FIXTURE_LOG, "utf8");
  for (const args of requests.trim().split("\n").map(line => JSON.parse(line) as string[])) {
    assert(!args.some(arg => arg.includes("mutation")));
    assert(!args.includes("POST"));
    assert(!args.includes("PATCH"));
    assert(!args.includes("DELETE"));
  }
  artifacts["github-fixture-requests.jsonl"] = requests;
  artifacts["preservation.json"] = JSON.stringify(preservation, null, 2) + "\n";
  const summary = { sourceCommit: identity[0], sourceTree: identity[1], changedFiles: changed, checks, fixtureOnly: true, networkWrites: 0, historicalReaders: [], historicalExplanation: "No saved result import existed. Current internal readers require explicit current identities; no legacy import or conversion was invented.", baselineNestedComments: old.threads[0].comments.length, currentNestedComments: review.threads[0].comments.length, authoredFilesUnchanged: true, preservedRecords: preservation.length, ownedServices: "LSP initialization unavailable: TypeScript installation missing; mux service registered separately.", artifacts: Object.keys(artifacts) };
  artifacts["summary.json"] = JSON.stringify(summary, null, 2) + "\n";
  for (const [name, text] of Object.entries(artifacts)) await writeFile(join(evidence, name), text, { flag: "wx" });
  console.log(JSON.stringify({ evidence, checks: checks.length, sourceCommit: identity[0], sourceTree: identity[1], authoredFilesUnchanged: true, preservedRecords: preservation.length, baselineNestedComments: 100, currentNestedComments: 101 }));
} finally { await rm(fixture.root, { recursive: true, force: true }); }
