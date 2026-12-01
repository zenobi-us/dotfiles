import { afterEach, expect, test } from "bun:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyIntegration, prepareIntegration, publishIntegration, pullRequestIntegration, verifyIntegration, withIntegrationReservation } from "./integration";
import { validateReceiptContract } from "./receipt-contract";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
const exec: Exec = async (command, argv, cwd) => {
  const child = Bun.spawn([command, ...argv], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1" } });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code, stdout: code ? `${stdout}\n${stderr}` : stdout };
};
async function git(repo: string, ...args: string[]): Promise<string> {
  const result = await exec("git", ["-C", repo, ...args]);
  if (result.code) throw new Error(result.stdout);
  return result.stdout.trim();
}
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "worktree-integration-")); roots.push(root);
  const repo = join(root, "repo"); await mkdir(repo);
  await git(repo, "init", "--quiet", "-b", "main");
  await git(repo, "config", "user.name", "Integration Tests");
  await git(repo, "config", "user.email", "integration@example.invalid");
  await git(repo, "config", "commit.gpgsign", "false");
  await git(repo, "config", "core.hooksPath", "/dev/null");
  await writeFile(join(repo, "first.txt"), "original\n");
  await writeFile(join(repo, "second.txt"), "original\n");
  await git(repo, "add", "."); await git(repo, "commit", "--quiet", "-m", "initial");
  const initial = await git(repo, "rev-parse", "HEAD");
  await git(repo, "switch", "-c", "feature/A");
  await writeFile(join(repo, "first.txt"), "reviewed A\n");
  await git(repo, "add", "."); await git(repo, "commit", "--quiet", "-m", "A");
  const source = await git(repo, "rev-parse", "HEAD");
  await git(repo, "switch", "main");
  return { root, repo, initial, source };
}

test("base advancement preserves the reviewed source and combines independent initiative changes", async () => {
  const { repo, source } = await fixture();
  await writeFile(join(repo, "second.txt"), "accepted B\n");
  await git(repo, "add", "."); await git(repo, "commit", "--quiet", "-m", "B");
  for (const method of ["merge", "squash"] as const) {
    const plan = await prepareIntegration(repo, source, "main", method, exec);
    const parents = ["-p", plan.base_before, ...(method === "merge" ? ["-p", source] : [])];
    const commit = await git(repo, "commit-tree", plan.expected_merge_tree, ...parents, "-m", "integrate A");
    await verifyIntegration(repo, plan, commit, exec);
    expect(await git(repo, "show", `${commit}:first.txt`)).toBe("reviewed A");
    expect(await git(repo, "show", `${commit}:second.txt`)).toBe("accepted B");
    expect(await git(repo, "rev-parse", "feature/A")).toBe(source);
    await expect(verifyIntegration(repo, { ...plan, expected_merge_tree: plan.reviewed_source_tree }, commit, exec)).rejects.toThrow("Integration does not match");
  }
});

test("product conflicts stop candidate preparation before base mutation", async () => {
  const { repo, source } = await fixture();
  await writeFile(join(repo, "first.txt"), "incompatible B\n");
  await git(repo, "add", "."); await git(repo, "commit", "--quiet", "-m", "conflicting B");
  const before = await git(repo, "rev-parse", "main");
  await expect(prepareIntegration(repo, source, "main", "merge", exec)).rejects.toThrow("merge-tree failed");
  expect(await git(repo, "rev-parse", "main")).toBe(before);
  expect(await git(repo, "rev-parse", "feature/A")).toBe(source);
});

test("target reservations exclude competing integration but release after failure", async () => {
  const { repo } = await fixture();
  await withIntegrationReservation(repo, "main", exec, async () => {
    await expect(withIntegrationReservation(repo, "main", exec, async () => 2)).rejects.toThrow("Integration is reserved");
    expect(await withIntegrationReservation(repo, "release", exec, async () => 3)).toBe(3);
  });
  await expect(withIntegrationReservation(repo, "main", exec, async () => { throw new Error("validation failed"); })).rejects.toThrow("validation failed");
  expect(await withIntegrationReservation(repo, "main", exec, async () => 4)).toBe(4);
});

test("v2 published receipts require checks bound to the actual integration and preserve v1", () => {
  const source = "1".repeat(40), base = "2".repeat(40), merged = "3".repeat(40), tree = "4".repeat(40);
  const receipt = { schema: "worktree-receipt/v2", phase: "finish", status: "FINISHED", source_commit: source, source_tree: tree, reviewed_source_commit: source, reviewed_source_tree: tree, review_receipt: "review-1", base_before: base, expected_merge_tree: tree, integration_method: "merge", merged_commit: merged, merged_tree: tree, merged_parents: [base, source], candidate_branch: "integration/test", candidate_workspace: "/candidate", remote: "origin", remote_ref: "refs/heads/main", pushed: true, ticket_completed: true, worktree_removed: true, workspace_closed: true, validation_results: [{ argv: ["bun", "test"], cwd: "/candidate", exit_code: 0, source_commit: merged, source_tree: tree }] };
  validateReceiptContract(receipt);
  expect(() => validateReceiptContract({ ...receipt, validation_results: [{ ...receipt.validation_results[0], source_commit: source }] })).toThrow("exact integration");
  expect(() => validateReceiptContract({ ...receipt, integration_method: "squash" })).toThrow("parents");
  expect(() => validateReceiptContract({ ...receipt, workspace_closed: undefined })).toThrow("workspace_closed");
  expect(() => validateReceiptContract({ ...receipt, merged_commit: undefined })).toThrow("merged_commit");
  validateReceiptContract({ schema: "worktree-receipt/v1" });
});

test.each(["merge", "squash"] as const)("actual Worktrunk %s integration preserves reviewed source on a moving base", async (method) => {
  const { root, repo, source } = await fixture();
  const config = join(root, "wt.toml"); await writeFile(config, 'pre-merge = "test {{ args | length }} -eq 0"\n[merge]\nff = false\n');
  const isolatedExec: Exec = (command, argv, cwd) => exec(command, command === "wt" ? ["--config", config, ...argv] : argv, cwd);
  const checked = await isolatedExec("wt", ["-C", repo, "switch", "feature/A", "--no-cd", "--no-hooks"]);
  if (checked.code) throw new Error(checked.stdout);
  const list = await isolatedExec("wt", ["-C", repo, "list", "--format=json"]);
  const inventory = JSON.parse(list.stdout); const rows = Array.isArray(inventory) ? inventory : inventory.items;
  const row = rows.find((item: { branch: string }) => item.branch === "feature/A");
  const sourceWorkspace = row.worktree?.path ?? row.path;
  await writeFile(join(repo, "second.txt"), "accepted B\n"); await git(repo, "add", "."); await git(repo, "commit", "--quiet", "-m", "B");
  const plan = await prepareIntegration(repo, source, "main", method, isolatedExec);
  const incompatibleConsumer = [{ argv: [process.execPath, "-e", 'const producer=await Bun.file("first.txt").text(); const consumer=await Bun.file("second.txt").text(); if(producer!==consumer)process.exit(1);'] }];
  await expect(applyIntegration(repo, sourceWorkspace, plan, incompatibleConsumer, "test: reject incompatible T-A consumer", isolatedExec)).rejects.toThrow("Integration validation failed");
  expect(await git(repo, "rev-parse", "main")).toBe(plan.base_before);
  expect(await git(repo, "rev-parse", "feature/A")).toBe(source);
  await expect(applyIntegration(repo, sourceWorkspace, plan, [{ argv: ["git", "commit", "--allow-empty", "-m", "unexpected validation commit"] }], "test: reject changed T-A candidate", isolatedExec)).rejects.toThrow("Validation changed the candidate HEAD");
  expect(await git(repo, "rev-parse", "main")).toBe(plan.base_before);
  expect(await git(repo, "rev-parse", "feature/A")).toBe(source);
  const result = await applyIntegration(repo, sourceWorkspace, plan, [{ argv: [process.execPath, "-e", 'const a=await Bun.file("first.txt").text(); const b=await Bun.file("second.txt").text(); if(a!=="reviewed A\\n"||b!=="accepted B\\n")process.exit(1);'] }], "feat: integrate T-A reviewed change", isolatedExec);
  expect(await git(repo, "rev-parse", "main")).toBe(String(result.merged_commit));
  expect(await git(repo, "rev-parse", "feature/A")).toBe(source);
  expect(await readFile(join(repo, "first.txt"), "utf8")).toBe("reviewed A\n");
  await verifyIntegration(repo, plan, String(result.merged_commit), isolatedExec);
  const remote = join(root, "remote.git");
  const initialized = await exec("git", ["init", "--bare", "--quiet", "-b", "main", remote]);
  if (initialized.code) throw new Error(initialized.stdout);
  await git(repo, "remote", "add", "origin", remote);
  await git(repo, "push", "origin", `${plan.base_before}:refs/heads/main`);
  const publication = await publishIntegration(repo, plan, String(result.merged_commit), { remote: "origin", ref: "refs/heads/main" }, isolatedExec);
  expect(publication).toMatchObject({ pushed: true, already_published: false, integration_reachable: true });
  const recovered = await publishIntegration(repo, plan, String(result.merged_commit), { remote: "origin", ref: "refs/heads/main" }, isolatedExec);
  expect(recovered).toMatchObject({ pushed: true, already_published: true, integration_reachable: true });
  expect(await git(repo, "rev-parse", "main")).toBe(String(result.merged_commit));
  if (method === "squash") {
    const sharedReview = await exec("git", ["-C", sourceWorkspace, "rev-parse", "--verify", String(result.reviewed_source_ref)]);
    if (sharedReview.code !== 0) throw new Error(sharedReview.stdout);
    expect(sharedReview.stdout.trim()).toBe(source);
    const removed = await isolatedExec("wt", ["-C", repo, "remove", "feature/A", "--foreground", "--no-hooks"]);
    if (removed.code !== 0) throw new Error(removed.stdout);
    await git(repo, "reflog", "expire", "--expire=now", "--all");
    await git(repo, "gc", "--prune=now");
    expect(await git(repo, "rev-parse", `${source}^{tree}`)).toBe(plan.reviewed_source_tree);
    await verifyIntegration(repo, plan, String(result.merged_commit), isolatedExec);
  }
}, 60_000);

async function hostedFixture(method: "merge" | "squash") {
  const fixtureData = await fixture();
  const { root, repo } = fixtureData;
  let source = fixtureData.source;
  await writeFile(join(repo, "second.txt"), "accepted B\n");
  await git(repo, "add", "."); await git(repo, "commit", "--quiet", "-m", "B");
  const base = await git(repo, "rev-parse", "main");
  const reviewedTree = (await git(repo, "merge-tree", "--write-tree", base, source)).split("\n")[0]!;
  source = await git(repo, "commit-tree", reviewedTree, "-p", base, "-m", "reviewed source on current base");
  await git(repo, "update-ref", "refs/heads/feature/A", source, fixtureData.source);
  const remote = join(root, "remote.git");
  const initialized = await exec("git", ["init", "--bare", "--quiet", "-b", "main", remote]);
  if (initialized.code) throw new Error(initialized.stdout);
  await git(repo, "remote", "add", "origin", remote);
  await git(repo, "push", "origin", `${base}:refs/heads/main`);
  const testMerge = await git(repo, "commit-tree", reviewedTree, "-p", base, "-p", source, "-m", "GitHub test merge");
  await git(repo, "push", "origin", `${testMerge}:refs/pull/7/merge`);
  const alignment = join(root, "alignment");
  await mkdir(join(alignment, "docs/agents"), { recursive: true });
  const policyFile = join(alignment, "docs/agents/issue-tracker.md");
  await writeFile(policyFile, `---\nintegration-method: ${method}\nintegration-via: pull-request\n---\n# Tracker\n`);
  const config = join(root, "wt.toml");
  await writeFile(config, `pre-merge = 'test "{{ target_worktree_path }}" = "${repo}" && test {{ args | length }} -eq 0'\n`);
  const host = { pending: true, created: 0, merges: 0, exists: false, head: source, base, baseBranch: "main", url: "https://github.com/example/product.git", pushUrls: [] as string[], actual: "", wrongTree: false, protected: true, testMerge, successfulTest: "", advanceBaseOnMerge: false };
  const checkedHeads: string[] = [];
  const hostedExec: Exec = async (command, argv, cwd) => {
    if (command.endsWith("/scripts/shared-context/cli.ts")) {
      expect(cwd).toBe(repo);
      return { code: 0, stdout: JSON.stringify({ path: alignment }) };
    }
    if (command === "git" && argv.includes("get-url")) return { code: 0, stdout: argv.includes("--push") && host.pushUrls.length ? host.pushUrls.join("\n") : host.url };
    if (command === "git" && argv.includes("push") && argv.some(arg => arg.endsWith(":refs/heads/main"))) throw new Error("Forbidden direct target push");
    if (command === "wt" && argv.includes("merge")) throw new Error("Forbidden direct target update");
    if (command === "gh") {
      const pr = { number: 7, html_url: "https://github.com/example/product/pull/7", state: host.actual ? "closed" : "open", merged: Boolean(host.actual), merged_at: host.actual ? "2026-01-01T00:00:00Z" : null, merge_commit_sha: host.actual || host.testMerge, head: { sha: host.head, ref: "feature/A", repo: { full_name: "example/product" } }, base: { sha: host.base, ref: host.baseBranch, repo: { full_name: "example/product" } } };
      if (argv[0] === "api") {
        const path = argv.find(arg => arg.startsWith("repos/"))!;
        if (path.includes("/protection")) return { code: 0, stdout: JSON.stringify(host.protected ? { required_status_checks: { strict: true, contexts: ["worktree/integration"], checks: [] }, enforce_admins: { enabled: true } } : {}) };
        if (path.includes(`/commits/${source}/statuses`)) return { code: 0, stdout: JSON.stringify([[]]) };
        if (path.includes(`/commits/${source}/check-runs`)) return { code: 0, stdout: JSON.stringify([{ total_count: 0, check_runs: [] }]) };
        if (path.includes("/statuses/")) {
          expect(path.endsWith("/" + host.testMerge)).toBe(true);
          if (argv.some(arg => arg === "state=success")) host.successfulTest = host.testMerge;
          return { code: 0, stdout: "{}" };
        }
        if (path.includes("pulls?")) {
          const { merged: _, ...listed } = pr;
          return { code: 0, stdout: JSON.stringify([host.exists ? [listed] : []]) };
        }
        return { code: 0, stdout: JSON.stringify(pr) };
      }
      if (argv[1] === "create") {
        host.created++; host.exists = true;
        expect(await git(remote, "rev-parse", "feature/A")).toBe(source);
        return { code: 0, stdout: pr.html_url };
      }
      if (argv[1] === "merge") {
        expect(argv).toContain(`--${method}`);
        expect(argv[argv.indexOf("--match-head-commit") + 1]).toBe(source);
        expect(argv).not.toContain("--admin"); expect(argv).not.toContain("--auto");
        host.merges++;
        if (host.advanceBaseOnMerge) {
          host.base = await git(repo, "commit-tree", await git(repo, "rev-parse", `${base}^{tree}`), "-p", base, "-m", "Other writer advances base");
          await git(repo, "push", "origin", `${host.base}:refs/heads/main`);
          host.testMerge = await git(repo, "commit-tree", reviewedTree, "-p", host.base, "-p", source, "-m", "New GitHub test merge");
        }
        if (host.successfulTest !== host.testMerge) return { code: 1, stdout: "Required worktree/integration status missing for current test merge" };
        if (host.pending) return { code: 1, stdout: "Required approval pending" };
        const tree = host.wrongTree ? await git(repo, "rev-parse", `${base}^{tree}`) : (await git(repo, "merge-tree", "--write-tree", base, source)).split("\n")[0]!;
        host.actual = await git(repo, "commit-tree", tree, "-p", base, ...(method === "merge" ? ["-p", source] : []), "-m", "host merge metadata");
        await git(repo, "push", "origin", `${host.actual}:refs/heads/main`);
        return { code: 0, stdout: "Merged" };
      }
      throw new Error("Unexpected hosted command");
    }
    if (command === process.execPath && cwd) checkedHeads.push(await git(cwd, "rev-parse", "HEAD"));
    return exec(command, command === "wt" ? ["--config", config, ...argv] : command === "git" ? argv.map(arg => arg === host.url ? "origin" : arg) : argv, cwd);
  };
  const checked = await hostedExec("wt", ["-C", repo, "switch", "feature/A", "--no-cd", "--no-hooks"]);
  if (checked.code) throw new Error(checked.stdout);
  const listing = await hostedExec("wt", ["-C", repo, "list", "--format=json"]);
  const inventory = JSON.parse(listing.stdout);
  const rows = Array.isArray(inventory) ? inventory : inventory.items;
  const row = rows.find((item: { branch: string }) => item.branch === "feature/A");
  const sourceWorkspace: string = row.worktree?.path ?? row.path;
  const plan = await prepareIntegration(repo, source, "main", undefined, hostedExec);
  const checks = [{ argv: [process.execPath, "-e", 'if(await Bun.file("first.txt").text()!=="reviewed A\\n"||await Bun.file("second.txt").text()!=="accepted B\\n")process.exit(1)'] }];
  const finish = (commands = checks) => pullRequestIntegration(repo, sourceWorkspace, plan, commands, "feat: reviewed source", { remote: "origin", sourceBranch: "feature/A" }, hostedExec);
  return { ...fixtureData, source, base, remote, host, checkedHeads, hostedExec, plan, sourceWorkspace, finish, checks, policyFile };
}

test.each(["merge", "squash"] as const)("PR %s finish preserves pending resources and reconciles actual host metadata", async method => {
  const f = await hostedFixture(method);
  const pending = await f.finish();
  expect(pending).toMatchObject({ status: "pending", pushed: false, pull_request_state: "open" });
  expect(pending.merged_commit).toBeUndefined();
  expect(await git(f.repo, "rev-parse", "main")).toBe(f.base);
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.base);
  const synthetic = await git(String(pending.candidate_workspace), "rev-parse", "HEAD");
  f.host.pending = false;
  const merged = await f.finish();
  expect(merged).toMatchObject({ integration_via: "pull-request", pushed: true, integration_reachable: true, pull_request_state: "merged", pull_request_number: 7, pull_request_head: f.source, pull_request_base: "main", merged_commit: f.host.actual, pull_request_merge_commit: f.host.actual });
  expect(f.host.actual).not.toBe(synthetic);
  const validation = merged.validation_results as { source_commit: string; source_tree: string; exit_code: number }[];
  expect(validation.every(check => check.source_commit === f.host.actual && check.source_tree === f.plan.expected_merge_tree && check.exit_code === 0)).toBe(true);
  expect(f.checkedHeads).toContain(synthetic); expect(f.checkedHeads).toContain(f.host.actual);
  expect(await git(f.repo, "rev-parse", "main")).toBe(f.base);
  expect(await git(f.repo, "rev-parse", "feature/A")).toBe(f.source);
  expect(await git(f.repo, "rev-parse", String(merged.reviewed_source_ref))).toBe(f.source);
  await verifyIntegration(f.repo, f.plan, f.host.actual, f.hostedExec);
  const recovered = await f.finish();
  expect(recovered.merged_commit).toBe(f.host.actual);
  expect(f.host.created).toBe(1); expect(f.host.merges).toBe(2);
}, 60_000);

test("configured method and PR-only route reject direct bypass, including stale plans", async () => {
  const f = await hostedFixture("squash");
  await expect(prepareIntegration(f.repo, f.source, "main", "merge", f.hostedExec)).rejects.toThrow("conflicts with tracker policy");
  await expect(applyIntegration(f.repo, f.sourceWorkspace, { ...f.plan, integration_via: undefined }, f.checks, "message", f.hostedExec)).rejects.toThrow("use pull-request");
  await expect(publishIntegration(f.repo, { ...f.plan, integration_via: undefined }, f.source, { remote: "origin", ref: "refs/heads/main" }, f.hostedExec)).rejects.toThrow("use pull-request");
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.base);
  expect(f.host.created).toBe(0);
}, 60_000);

test("unsupported PR hosts fail without target or source publication", async () => {
  const f = await hostedFixture("merge");
  f.host.url = "git@gitlab.com:example/product.git";
  await expect(f.finish()).rejects.toThrow("GitLab and other hosts are unsupported");
  expect(f.host.created).toBe(0);
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.base);
  const source = await exec("git", ["-C", f.remote, "show-ref", "--verify", "--quiet", "refs/heads/feature/A"]);
  expect(source.code).toBe(1);
}, 60_000);

test("PR validation failure preserves target, and actual-host failure cannot reuse synthetic evidence", async () => {
  const f = await hostedFixture("merge");
  await expect(f.finish([{ argv: [process.execPath, "-e", "process.exit(3)"] }])).rejects.toThrow("Integration validation failed");
  expect(f.host.merges).toBe(0);
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.base);
  f.host.pending = false;
  const actualFailure = [{ argv: [process.execPath, "-e", 'const result=Bun.spawnSync(["git","log","-1","--format=%s"]);if(new TextDecoder().decode(result.stdout).includes("host merge metadata"))process.exit(4)'] }];
  await expect(f.finish(actualFailure)).rejects.toThrow("Integration validation failed");
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.host.actual);
  const recovered = await f.finish();
  expect(recovered.merged_commit).toBe(f.host.actual);
  expect(f.host.merges).toBe(1);
}, 60_000);

test("PR source/base mismatch and unexpected host tree stop completion", async () => {
  const f = await hostedFixture("merge");
  await f.finish();
  f.host.head = f.base;
  await expect(f.finish()).rejects.toThrow("different head");
  f.host.head = f.source; f.host.baseBranch = "release";
  await expect(f.finish()).rejects.toThrow("source/head/base identity");
  f.host.baseBranch = "main"; f.host.base = f.source;
  await expect(f.finish()).rejects.toThrow("base advanced");
  f.host.base = f.base; f.host.pending = false; f.host.wrongTree = true;
  await expect(f.finish()).rejects.toThrow("Integration does not match");
  expect(await git(f.repo, "rev-parse", "main")).toBe(f.base);
}, 60_000);

test.each(["integration-method", "integration-via"])("explicit null %s policy is invalid, not a legacy default", async field => {
  const f = await hostedFixture("merge");
  await writeFile(f.policyFile, `---\nintegration-method: ${field === "integration-method" ? "null" : "merge"}\nintegration-via: ${field === "integration-via" ? "null" : "pull-request"}\n---\n# Tracker\n`);
  await expect(prepareIntegration(f.repo, f.source, "main", undefined, f.hostedExec)).rejects.toThrow("must be");
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.base);
}, 60_000);

test("PR publication rejects split push destinations before publishing source", async () => {
  const f = await hostedFixture("merge");
  f.host.pushUrls = [f.host.url, "git@github.com:unrelated/private.git"];
  await expect(f.finish()).rejects.toThrow("every effective push URL");
  expect(f.host.created).toBe(0);
  expect((await exec("git", ["-C", f.remote, "show-ref", "--verify", "--quiet", "refs/heads/feature/A"])).code).toBe(1);
}, 60_000);

test("PR validation rechecks the publication destination before hosted mutation", async () => {
  const f = await hostedFixture("merge");
  const changing: Exec = async (command, argv, cwd) => {
    const result = await f.hostedExec(command, argv, cwd);
    if (command === process.execPath) f.host.pushUrls = ["git@github.com:unrelated/private.git"];
    return result;
  };
  await expect(pullRequestIntegration(f.repo, f.sourceWorkspace, f.plan, f.checks, "feat: reviewed source", { remote: "origin", sourceBranch: "feature/A" }, changing)).rejects.toThrow("every effective push URL");
  expect(f.host.merges).toBe(0);
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.base);
}, 60_000);

test("PR candidate checks cannot change the reviewed source and still merge", async () => {
  const f = await hostedFixture("merge");
  const changed = join(f.sourceWorkspace, "unreviewed.txt");
  await expect(f.finish([{ argv: [process.execPath, "-e", `await Bun.write(${JSON.stringify(changed)}, "preserve this source change");`] }])).rejects.toThrow("reviewed source changed");
  expect(f.host.merges).toBe(0);
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.base);
  expect(await readFile(changed, "utf8")).toBe("preserve this source change");
}, 60_000);

test("PR actual-commit checks preserve source changes and do not report completion", async () => {
  const f = await hostedFixture("squash");
  f.host.pending = false;
  const changed = join(f.sourceWorkspace, "after-host.txt");
  const check = `const p=Bun.spawnSync(["git","log","-1","--format=%s"]);if(new TextDecoder().decode(p.stdout).includes("host merge metadata"))await Bun.write(${JSON.stringify(changed)}, "preserve after host merge");`;
  await expect(f.finish([{ argv: [process.execPath, "-e", check] }])).rejects.toThrow("reviewed source changed");
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.host.actual);
  expect(await readFile(changed, "utf8")).toBe("preserve after host merge");
}, 60_000);

test("PR merge stays pending without protected required integration checks", async () => {
  const f = await hostedFixture("merge");
  f.host.protected = false; f.host.pending = false;
  const pending = await f.finish();
  expect(pending.status).toBe("pending");
  expect(pending.merged_commit).toBeUndefined();
  expect(f.host.merges).toBe(0);
  expect(await git(f.remote, "rev-parse", "main")).toBe(f.base);
}, 60_000);

test("host-required merge checks reject a base advance after local validation", async () => {
  const f = await hostedFixture("merge");
  f.host.pending = false; f.host.advanceBaseOnMerge = true;
  const pending = await f.finish();
  expect(pending.status).toBe("pending");
  expect(pending.merged_commit).toBeUndefined();
  expect(f.host.actual).toBe("");
  expect(await git(f.remote, "show", "main:first.txt")).toBe("original");
  expect(await git(f.repo, "rev-parse", "feature/A")).toBe(f.source);
}, 60_000);
