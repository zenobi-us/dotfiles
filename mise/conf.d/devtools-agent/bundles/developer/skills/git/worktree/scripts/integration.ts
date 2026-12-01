#!/usr/bin/env -S mise x -- bun --install=fallback
// Keeps the reviewed source immutable while integrating it onto the current base.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { enforceIntegrationPolicy, integrationPolicy } from "./integration-policy";
import { requiredHostedMergeGate, setHostedIntegrationStatus } from "./integration-host-gate";

export interface IntegrationPlan {
  schema: "worktree-integration/v2";
  integration_method: "merge" | "squash";
  integration_via?: "direct" | "pull-request";
  reviewed_source_commit: string;
  reviewed_source_tree: string;
  base_branch: string;
  base_before: string;
  expected_merge_tree: string;
}
export interface IntegrationCheck { argv: string[] }
type PullRequest = { number: number; html_url: string; state: string; merged: boolean; merged_at?: string | null; merge_commit_sha: string | null; head: { sha: string; ref: string; repo: { full_name: string } | null }; base: { sha: string; ref: string; repo: { full_name: string } } };
type Publication = { remote: string; sourceBranch: string };
const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;

async function run(exec: Exec, repository: string, args: string[]): Promise<string> {
  const result = await exec("git", ["-C", repository, ...args]);
  if (result.code !== 0) throw new Error(`git ${args[0]} failed (${result.code}): ${result.stdout}`);
  return result.stdout.trim();
}
function validatePlan(plan: IntegrationPlan): void {
  if (plan.schema !== "worktree-integration/v2" || !["merge", "squash"].includes(plan.integration_method)) throw new Error("Expected a worktree-integration/v2 merge or squash plan.");
  if (plan.integration_via !== undefined && !["direct", "pull-request"].includes(plan.integration_via)) throw new Error("Expected a direct or pull-request integration route.");
  for (const key of ["reviewed_source_commit", "reviewed_source_tree", "base_before", "expected_merge_tree"] as const) {
    if (!oid.test(plan[key])) throw new Error(`Invalid integration ${key}.`);
  }
  if (!plan.base_branch || plan.base_branch.startsWith("-")) throw new Error("An exact base branch is required.");
}

export async function prepareIntegration(repository: string, source: string, baseBranch: string, method: "merge" | "squash" | undefined, exec: Exec): Promise<IntegrationPlan> {
  if (!oid.test(source)) throw new Error("Use the exact reviewed source commit, not a moving ref.");
  if (!baseBranch || baseBranch.startsWith("-")) throw new Error("An exact base branch is required.");
  const policy = await integrationPolicy(repository, exec);
  if (method && policy.method && method !== policy.method) throw new Error(`Integration method conflicts with tracker policy: use ${policy.method}.`);
  method ??= policy.method ?? "merge";
  await run(exec, repository, ["check-ref-format", "--branch", baseBranch]);
  const base = await run(exec, repository, ["rev-parse", "--verify", `refs/heads/${baseBranch}^{commit}`]);
  const tree = await run(exec, repository, ["rev-parse", "--verify", `${source}^{tree}`]);
  const expected = (await run(exec, repository, ["merge-tree", "--write-tree", base, source])).split("\n")[0]!;
  const plan: IntegrationPlan = { schema: "worktree-integration/v2", integration_method: method, integration_via: policy.via, reviewed_source_commit: source, reviewed_source_tree: tree, base_branch: baseBranch, base_before: base, expected_merge_tree: expected };
  validatePlan(plan);
  return plan;
}

export async function verifyIntegration(repository: string, plan: IntegrationPlan, commit: string, exec: Exec): Promise<void> {
  validatePlan(plan);
  if (!oid.test(commit)) throw new Error("An exact integration commit is required.");
  const sourceTree = await run(exec, repository, ["rev-parse", "--verify", `${plan.reviewed_source_commit}^{tree}`]);
  const expected = (await run(exec, repository, ["merge-tree", "--write-tree", plan.base_before, plan.reviewed_source_commit])).split("\n")[0];
  const tree = await run(exec, repository, ["rev-parse", "--verify", `${commit}^{tree}`]);
  const parents = (await run(exec, repository, ["show", "-s", "--format=%P", commit])).split(/\s+/);
  const wanted = plan.integration_method === "merge" ? [plan.base_before, plan.reviewed_source_commit] : [plan.base_before];
  if (sourceTree !== plan.reviewed_source_tree || expected !== plan.expected_merge_tree || tree !== expected || parents.length !== wanted.length || parents.some((parent, index) => parent !== wanted[index])) throw new Error("Integration does not match the reviewed source, current base, expected tree and selected parent shape.");
}

/** The shared Git directory coordinates all local checkouts, not just one initiative. */
export async function withIntegrationReservation<T>(repository: string, baseBranch: string, exec: Exec, operation: () => Promise<T>): Promise<T> {
  const common = await run(exec, repository, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const directory = join(common, "worktree-integration");
  await mkdir(directory, { recursive: true });
  const lock = join(directory, createHash("sha256").update(baseBranch).digest("hex") + ".lock");
  try { await mkdir(lock); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    throw new Error(`Integration is reserved for ${baseBranch}. Inspect ${join(lock, "owner.json")} and owner liveness; do not remove or take over a live reservation.`);
  }
  try {
    await writeFile(join(lock, "owner.json"), JSON.stringify({ pid: process.pid, created_at: new Date().toISOString(), repository, base_branch: baseBranch }));
    return await operation();
  } finally { await rm(lock, { recursive: true }); }
}

export async function applyIntegration(repository: string, sourceWorkspace: string, plan: IntegrationPlan, checks: IntegrationCheck[], message: string, exec: Exec, publication?: { remote: string; ref: string }): Promise<Record<string, unknown>> {
  validatePlan(plan);
  await enforceIntegrationPolicy(repository, plan.integration_method, "direct", exec);
  if (plan.integration_via === "pull-request") throw new Error("Use pull-request for this plan; direct integration is forbidden.");
  if (!message.trim() || !Array.isArray(checks) || checks.length === 0 || checks.some(check => !check || !Array.isArray(check.argv) || check.argv.length === 0 || check.argv.some(arg => typeof arg !== "string" || arg.includes("\0")))) throw new Error("A reviewed commit message and at least one explicit argv validation command are required.");
  if (publication && (!publication.remote || publication.remote.startsWith("-") || !publication.ref.startsWith("refs/heads/"))) throw new Error("Publication requires an exact remote and branch ref.");
  return withIntegrationReservation(repository, plan.base_branch, exec, async () => {
    const ensureInputs = async () => {
      const [base, source, dirty, sourceCommon, baseCommon] = await Promise.all([
        run(exec, repository, ["rev-parse", `refs/heads/${plan.base_branch}`]),
        run(exec, sourceWorkspace, ["rev-parse", "HEAD"]),
        run(exec, sourceWorkspace, ["status", "--porcelain=v1"]),
        run(exec, sourceWorkspace, ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
        run(exec, repository, ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
      ]);
      if (await realpath(sourceCommon) !== await realpath(baseCommon) || source !== plan.reviewed_source_commit || dirty) throw new Error("The reviewed source changed, is dirty, or belongs to another repository. Review changed source before integration.");
      if (base !== plan.base_before) throw new Error("Base advanced. Prepare and validate a new integration candidate; the unchanged source review remains valid.");
    };
    await ensureInputs();
    const recomputed = await prepareIntegration(repository, plan.reviewed_source_commit, plan.base_branch, plan.integration_method, exec);
    for (const key of Object.keys(recomputed) as (keyof IntegrationPlan)[]) if (key !== "integration_via" && recomputed[key] !== plan[key]) throw new Error("Prepared integration inputs or expected tree changed.");
    // Squash does not retain source ancestry; keep its review objects through local GC.
    const reviewedSourceRef = plan.integration_method === "squash" ? `refs/worktree-reviews/${plan.reviewed_source_commit}` : undefined;
    if (reviewedSourceRef) {
      const retained = await exec("git", ["-C", repository, "show-ref", "--verify", "--quiet", reviewedSourceRef]);
      if (retained.code === 1) await run(exec, repository, ["update-ref", reviewedSourceRef, plan.reviewed_source_commit, "0".repeat(plan.reviewed_source_commit.length)]);
      else if (retained.code !== 0 || await run(exec, repository, ["rev-parse", reviewedSourceRef]) !== plan.reviewed_source_commit) throw new Error("The retained reviewed-source ref is inconsistent. Preserve it and reconcile before integration.");
    }
    const parents = ["-p", plan.base_before, ...(plan.integration_method === "merge" ? ["-p", plan.reviewed_source_commit] : [])];
    const candidate = await run(exec, repository, ["commit-tree", plan.expected_merge_tree, ...parents, "-m", message]);
    const branch = `integration/${randomUUID()}`;
    const created = await exec("wt", ["-C", repository, "switch", "--create", branch, "--base", candidate, "--no-cd", "--no-hooks"]);
    if (created.code !== 0) throw new Error(`Candidate creation failed; preserve ${candidate}: ${created.stdout}`);
    const listing = await exec("wt", ["-C", repository, "--config-set", "list.full=false", "--config-set", "list.summary=false", "list", "--format=json"]);
    if (listing.code !== 0) throw new Error(`Cannot inventory candidate ${branch}: ${listing.stdout}`);
    const inventory = JSON.parse(listing.stdout);
    const rows = Array.isArray(inventory) ? inventory : inventory.schema === 2 ? inventory.items : undefined;
    if (!Array.isArray(rows)) throw new Error("Worktrunk returned an unsupported candidate inventory.");
    const row = rows.find(item => item.branch === branch);
    const workspace = row?.worktree?.path ?? row?.path;
    if (typeof workspace !== "string" || !workspace) throw new Error(`Cannot locate candidate ${branch}; preserve it for recovery.`);
    const validation: Record<string, unknown>[] = [];
    try {
      const target = rows.find(item => item.branch === plan.base_branch);
      const targetPath = target?.worktree?.path ?? target?.path;
      // Forced bindings stay out of {{ args }} even when a hook does not use target.
      const hookArgs = ["-C", workspace, "hook", "pre-merge", "--var", `target=${plan.base_branch}`, ...(typeof targetPath === "string" ? ["--var", `target_worktree_path=${targetPath}`] : [])];
      const hooks = await exec("wt", hookArgs, workspace);
      validation.push({ argv: ["wt", ...hookArgs], cwd: workspace, exit_code: hooks.code, output: hooks.stdout, source_commit: candidate, source_tree: plan.expected_merge_tree });
      if (hooks.code !== 0) throw new Error(`Pre-merge hooks failed or require approval: ${hooks.stdout}`);
      for (const check of checks) {
        const result = await exec(check.argv[0]!, check.argv.slice(1), workspace);
        validation.push({ argv: check.argv, cwd: workspace, exit_code: result.code, output: result.stdout, source_commit: candidate, source_tree: plan.expected_merge_tree });
        if (result.code !== 0) throw new Error(`Integration validation failed: ${check.argv.join(" ")}`);
      }
      if (await run(exec, workspace, ["status", "--porcelain=v1"])) throw new Error("Validation changed the candidate workspace. Preserve it and inspect the changes.");
      const [candidateHead, candidateTree, candidateBranch, candidateCommon, repositoryCommon] = await Promise.all([
        run(exec, workspace, ["rev-parse", "HEAD"]), run(exec, workspace, ["rev-parse", "HEAD^{tree}"]),
        run(exec, workspace, ["symbolic-ref", "--short", "HEAD"]),
        run(exec, workspace, ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
        run(exec, repository, ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
      ]);
      if (candidateHead !== candidate || candidateTree !== plan.expected_merge_tree || candidateBranch !== branch || await realpath(candidateCommon) !== await realpath(repositoryCommon)) throw new Error("Validation changed the candidate HEAD, tree, branch or repository. Preserve it; base was not integrated.");
      await ensureInputs();
      await verifyIntegration(repository, plan, candidate, exec);
      await enforceIntegrationPolicy(repository, plan.integration_method, "direct", exec);
      const merged = await exec("wt", ["-C", workspace, "--config-set", "merge.ff=true", "merge", plan.base_branch, "--no-commit", "--no-rebase", "--no-remove", "--no-hooks", "--format=json"]);
      if (merged.code !== 0) throw new Error(`Worktrunk integration stopped: ${merged.stdout}. Inspect the actual base before retrying.`);
      if (await run(exec, repository, ["rev-parse", `refs/heads/${plan.base_branch}`]) !== candidate) throw new Error("Worktrunk did not install the exact validated candidate. Inspect actual integration before retrying.");
      await verifyIntegration(repository, plan, candidate, exec);
      if (publication) await enforceIntegrationPolicy(repository, plan.integration_method, "direct", exec);
      const publicationResult = publication ? await publishVerifiedIntegration(repository, candidate, publication, exec) : undefined;
      return { ...plan, merged_commit: candidate, merged_tree: plan.expected_merge_tree, merged_parents: plan.integration_method === "merge" ? [plan.base_before, plan.reviewed_source_commit] : [plan.base_before], validation_results: validation, candidate_branch: branch, candidate_workspace: workspace, pushed: Boolean(publication), ...(reviewedSourceRef ? { reviewed_source_ref: reviewedSourceRef } : {}), ...publicationResult };
    } catch (error) {
      throw new Error(`${error instanceof Error ? error.message : String(error)}\nRetained candidate ${candidate}, branch ${branch}, workspace ${workspace}. Validation: ${JSON.stringify(validation)}`);
    }
  });
}

export async function publishIntegration(repository: string, plan: IntegrationPlan, commit: string, publication: { remote: string; ref: string }, exec: Exec): Promise<Record<string, unknown>> {
  return withIntegrationReservation(repository, plan.base_branch, exec, async () => {
    await enforceIntegrationPolicy(repository, plan.integration_method, "direct", exec);
    if (plan.integration_via === "pull-request") throw new Error("Use pull-request for this plan; direct publication is forbidden.");
    await verifyIntegration(repository, plan, commit, exec);
    await run(exec, repository, ["merge-base", "--is-ancestor", commit, `refs/heads/${plan.base_branch}`]);
    return publishVerifiedIntegration(repository, commit, publication, exec);
  });
}

async function publishVerifiedIntegration(repository: string, commit: string, publication: { remote: string; ref: string }, exec: Exec): Promise<Record<string, unknown>> {
  if (!publication.remote || publication.remote.startsWith("-") || !publication.ref.startsWith("refs/heads/")) throw new Error("Publication requires an exact remote and branch ref.");
  await run(exec, repository, ["check-ref-format", publication.ref]);
  const observe = async (): Promise<string | undefined> => {
    const observed = (await run(exec, repository, ["ls-remote", "--heads", publication.remote, publication.ref])).split(/\s+/)[0];
    if (!observed) return undefined;
    if (!oid.test(observed)) throw new Error("The remote branch tip could not be verified; reconcile without merging again.");
    const object = await exec("git", ["-C", repository, "cat-file", "-e", `${observed}^{commit}`]);
    if (object.code !== 0) await run(exec, repository, ["fetch", "--no-tags", publication.remote, publication.ref]);
    return observed;
  };
  let observed = await observe();
  if (observed) {
    const reachable = await exec("git", ["-C", repository, "merge-base", "--is-ancestor", commit, observed]);
    if (reachable.code === 0) return { pushed: true, already_published: true, remote_observed_commit: observed, integration_reachable: true };
    if (reachable.code !== 1) throw new Error(`Remote ancestry verification failed: ${reachable.stdout}`);
  }
  const pushed = await exec("git", ["-C", repository, "push", publication.remote, `${commit}:${publication.ref}`]);
  if (pushed.code !== 0) throw new Error(`Integration exists locally; publication failed. Preserve ${commit} and reconcile without merging again: ${pushed.stdout}`);
  observed = await observe();
  if (!observed) throw new Error("Publication succeeded but its remote branch is unavailable; reconcile without merging again.");
  await run(exec, repository, ["merge-base", "--is-ancestor", commit, observed]);
  return { pushed: true, already_published: false, remote_observed_commit: observed, integration_reachable: true };
}

/** No target update or target push occurs here. Pending PRs retain the candidate and reviewed source. */
export async function pullRequestIntegration(repository: string, sourceWorkspace: string, plan: IntegrationPlan, checks: IntegrationCheck[], message: string, publication: Publication, exec: Exec): Promise<Record<string, unknown>> {
  validatePlan(plan);
  await enforceIntegrationPolicy(repository, plan.integration_method, "pull-request", exec);
  if (plan.integration_via !== "pull-request") throw new Error("Prepare a pull-request integration plan using the active tracker policy.");
  if (!publication.remote || publication.remote.startsWith("-") || !publication.sourceBranch || publication.sourceBranch === plan.base_branch) throw new Error("Pull requests require a remote and a distinct reviewed source branch.");
  if (!message.trim() || !Array.isArray(checks) || !checks.length || checks.some(check => !Array.isArray(check?.argv) || !check.argv.length || check.argv.some(arg => typeof arg !== "string" || arg.includes("\0")))) throw new Error("A reviewed message and explicit argv validation commands are required.");
  const git = (...args: string[]) => command(exec, repository, "git", ["-C", repository, ...args]);
  await git("check-ref-format", "--branch", publication.sourceBranch);
  await git("check-ref-format", "--branch", plan.base_branch);
  // Plan and tree checks run before any target publication.
  const destination = await publicationDestination(repository, publication.remote, exec);
  const { slug } = destination;
  const pinnedPublication = { remote: destination.fetchUrl, sourceBranch: publication.sourceBranch, pushUrl: destination.pushUrl };
  const api = async (path: string): Promise<unknown> => JSON.parse(await command(exec, repository, "gh", ["api", "--hostname", "github.com", `repos/${slug}/${path}`]));
  const listPullRequests = async (state: "all" | "open"): Promise<PullRequest[]> => {
    const path = `repos/${slug}/pulls?state=${state}&head=${encodeURIComponent(`${slug.split("/")[0]}:${publication.sourceBranch}`)}&base=${encodeURIComponent(plan.base_branch)}&per_page=100`;
    const pages = JSON.parse(await command(exec, repository, "gh", ["api", "--hostname", "github.com", "--paginate", "--slurp", path]));
    if (!Array.isArray(pages) || pages.some(page => !Array.isArray(page))) throw new Error("GitHub returned an invalid pull-request inventory.");
    return pages.flat();
  };
  const inspect = async (number: number): Promise<PullRequest> => {
    const pr = await api(`pulls/${number}`) as PullRequest;
    if (!Number.isSafeInteger(pr.number) || pr.number !== number || pr.html_url.toLowerCase() !== `https://github.com/${slug}/pull/${number}` || pr.head.sha !== plan.reviewed_source_commit || pr.head.ref !== publication.sourceBranch || pr.head.repo?.full_name.toLowerCase() !== slug || pr.base.ref !== plan.base_branch || pr.base.repo.full_name.toLowerCase() !== slug) throw new Error("Pull request source/head/base identity differs from the reviewed plan. Preserve resources and reconcile; do not merge.");
    return pr;
  };
  return withIntegrationReservation(repository, plan.base_branch, exec, async () => {
    await assertReviewedSource(repository, sourceWorkspace, publication.sourceBranch, plan, exec);
    const identity = createHash("sha256").update(JSON.stringify([plan, slug, publication.sourceBranch])).digest("hex").slice(0, 24);
    const branch = `integration/pr-${identity}`;
    const sourceRef = `refs/worktree-reviews/${plan.reviewed_source_commit}`;
    const existingSource = await exec("git", ["-C", repository, "show-ref", "--verify", "--quiet", sourceRef]);
    if (existingSource.code === 1) await git("update-ref", sourceRef, plan.reviewed_source_commit, "0".repeat(plan.reviewed_source_commit.length));
    else if (existingSource.code !== 0 || await git("rev-parse", sourceRef) !== plan.reviewed_source_commit) throw new Error("Retained reviewed-source ref is inconsistent.");
    const retained = await exec("git", ["-C", repository, "show-ref", "--verify", "--quiet", `refs/heads/${branch}`]);
    if (retained.code === 1) {
      const candidate = await git("commit-tree", plan.expected_merge_tree, "-p", plan.base_before, ...(plan.integration_method === "merge" ? ["-p", plan.reviewed_source_commit] : []), "-m", message);
      await verifyIntegration(repository, plan, candidate, exec);
      await command(exec, repository, "wt", ["-C", repository, "switch", "--create", branch, "--base", candidate, "--no-cd", "--no-hooks"]);
    } else if (retained.code !== 0) throw new Error("Cannot inspect retained pull-request candidate.");
    await command(exec, repository, "wt", ["-C", repository, "switch", branch, "--no-cd", "--no-hooks"]);
    const inventory = JSON.parse(await command(exec, repository, "wt", ["-C", repository, "--config-set", "list.full=false", "--config-set", "list.summary=false", "list", "--format=json"]));
    const rows = Array.isArray(inventory) ? inventory : inventory.schema === 2 ? inventory.items : undefined;
    if (!Array.isArray(rows)) throw new Error("Worktrunk returned an unsupported candidate inventory.");
    const row = rows.find(item => item.branch === branch);
    const workspace = row?.worktree?.path ?? row?.path;
    if (typeof workspace !== "string" || !workspace) throw new Error(`Cannot locate candidate ${branch}; preserve it for recovery.`);
    const target = rows.find(item => item.branch === plan.base_branch);
    const targetPath = target?.worktree?.path ?? target?.path;
    let candidate = await git("rev-parse", `refs/heads/${branch}`);
    await verifyPrCandidate(repository, plan, candidate, exec);
    const evidence = { ...plan, integration_via: "pull-request", candidate_branch: branch, candidate_workspace: workspace, reviewed_source_ref: sourceRef, remote: publication.remote, remote_ref: `refs/heads/${plan.base_branch}` };
    try {
      const matches = await listPullRequests("all");
      // Branch reuse is not permission to reuse a PR for another reviewed head.
      const matching = matches.filter(pr => pr.head.sha === plan.reviewed_source_commit && (pr.state === "open" || pr.merged_at || pr.merged));
      if (matching.length > 1) throw new Error("Multiple pull requests match this reviewed source; reconcile before finish.");
      if (!matching.length && matches.some(pr => pr.state === "open")) throw new Error("An open pull request uses this source branch with a different head. Review it before finish.");
      let pr: PullRequest;
      if (matching.length) pr = await inspect(matching[0]!.number);
      else {
        await enforceIntegrationPolicy(repository, plan.integration_method, "pull-request", exec);
        await assertPublicationDestination(repository, publication.remote, destination, exec);
        await assertReviewedSource(repository, sourceWorkspace, publication.sourceBranch, plan, exec);
        await publishSource(repository, pinnedPublication, plan.reviewed_source_commit, exec);
        await command(exec, repository, "gh", ["pr", "create", "--repo", `github.com/${slug}`, "--head", publication.sourceBranch, "--base", plan.base_branch, "--title", message.trim().split("\n")[0]!, "--body", message]);
        const created = await listPullRequests("open");
        if (!Array.isArray(created) || created.length !== 1) throw new Error("Cannot identify the newly created PR; preserve resources and retry discovery.");
        pr = await inspect(created[0]!.number);
      }
      const prEvidence = { pull_request_url: pr.html_url, pull_request_number: pr.number, pull_request_head: pr.head.sha, pull_request_base: pr.base.ref };
      if (!pr.merged) {
        if (pr.state !== "open") throw new Error("The pull request is closed without integration. Preserve resources and reopen or reconcile it.");
        const remoteBase = await remoteTip(repository, destination.fetchUrl, `refs/heads/${plan.base_branch}`, exec);
        if (remoteBase !== plan.base_before || pr.base.sha !== plan.base_before) throw new Error("Remote PR base advanced. Prepare a new frozen-base plan and validate again; reviewed source remains unchanged.");
        let gate = await requiredHostedMergeGate(repository, slug, plan.base_branch, plan.reviewed_source_commit, exec);
        if (!gate.ready) return { ...evidence, ...prEvidence, status: "pending", pull_request_state: "open", pending_reason: gate.reason, pushed: false };
        const testMerge = pr.merge_commit_sha;
        if (!testMerge || !oid.test(testMerge)) return { ...evidence, ...prEvidence, status: "pending", pull_request_state: "open", pending_reason: "GitHub has not prepared an exact test merge commit.", pushed: false };
        await git("fetch", "--no-tags", destination.fetchUrl, `refs/pull/${pr.number}/merge`);
        if (await git("rev-parse", "FETCH_HEAD") !== testMerge) throw new Error("GitHub test merge changed. Inspect the PR and prepare a fresh plan.");
        await verifyIntegration(repository, { ...plan, integration_method: "merge" }, testMerge, exec);
        await assertCandidate(workspace, branch, candidate, plan.expected_merge_tree, exec);
        if (candidate !== testMerge) {
          await command(exec, workspace, "git", ["reset", "--hard", testMerge]);
          candidate = testMerge;
        }
        await setHostedIntegrationStatus(repository, slug, testMerge, "pending", exec);
        await validateCandidate(workspace, branch, testMerge, plan, checks, exec, targetPath);
        await enforceIntegrationPolicy(repository, plan.integration_method, "pull-request", exec);
        await assertReviewedSource(repository, sourceWorkspace, publication.sourceBranch, plan, exec);
        await assertPublicationDestination(repository, publication.remote, destination, exec);
        await publishSource(repository, pinnedPublication, plan.reviewed_source_commit, exec);
        pr = await inspect(pr.number);
        if (pr.base.sha !== plan.base_before || pr.merge_commit_sha !== testMerge) throw new Error("PR base or test merge advanced during validation. Prepare and validate a new plan.");
        gate = await requiredHostedMergeGate(repository, slug, plan.base_branch, plan.reviewed_source_commit, exec);
        if (!gate.ready) return { ...evidence, ...prEvidence, status: "pending", pull_request_state: "open", pending_reason: gate.reason, pushed: false };
        await setHostedIntegrationStatus(repository, slug, testMerge, "success", exec);
        await assertReviewedSource(repository, sourceWorkspace, publication.sourceBranch, plan, exec);
        await assertPublicationDestination(repository, publication.remote, destination, exec);
        const merged = await exec("gh", ["pr", "merge", String(pr.number), "--repo", `github.com/${slug}`, `--${plan.integration_method}`, "--match-head-commit", plan.reviewed_source_commit, "--subject", message.trim().split("\n")[0]!, "--body", message], repository);
        pr = await inspect(pr.number);
        if (!pr.merged) return { ...evidence, ...prEvidence, status: "pending", pull_request_state: "open", pending_reason: merged.code ? merged.stdout : "Awaiting host checks, approvals or merge queue.", pushed: false };
      }
      const actual = pr.merge_commit_sha;
      if (!actual || !oid.test(actual)) throw new Error("Merged PR has no exact integration commit; reconcile without merging again.");
      await git("fetch", "--no-tags", destination.fetchUrl, `refs/heads/${plan.base_branch}`);
      await git("cat-file", "-e", `${actual}^{commit}`);
      await verifyIntegration(repository, plan, actual, exec);
      const observed = await remoteTip(repository, destination.fetchUrl, `refs/heads/${plan.base_branch}`, exec);
      if (!observed) throw new Error("Cannot verify the remote integration branch.");
      await git("fetch", "--no-tags", destination.fetchUrl, `refs/heads/${plan.base_branch}`);
      await git("merge-base", "--is-ancestor", actual, observed);
      // The host chooses metadata. Rebind the retained candidate and run checks on the actual object.
      await assertCandidate(workspace, branch, candidate, plan.expected_merge_tree, exec);
      if (candidate !== actual) {
        await command(exec, workspace, "git", ["reset", "--hard", actual]);
        candidate = actual;
      }
      const validation = await validateCandidate(workspace, branch, actual, plan, checks, exec, targetPath);
      await enforceIntegrationPolicy(repository, plan.integration_method, "pull-request", exec);
      await assertReviewedSource(repository, sourceWorkspace, publication.sourceBranch, plan, exec);
      await assertPublicationDestination(repository, publication.remote, destination, exec);
      return { ...evidence, ...prEvidence, pull_request_state: "merged", pull_request_merge_commit: actual, merged_commit: actual, merged_tree: plan.expected_merge_tree, merged_parents: plan.integration_method === "merge" ? [plan.base_before, plan.reviewed_source_commit] : [plan.base_before], validation_results: validation, pushed: true, integration_reachable: true, remote_observed_commit: observed };
    } catch (error) {
      throw new Error(`${error instanceof Error ? error.message : String(error)}\nRetained pull-request candidate ${candidate}, branch ${branch}, workspace ${workspace}, source ${sourceRef}. Retry pull-request with the same plan after reconciliation.`);
    }
  });
}

type PublicationDestination = { slug: string; fetchUrl: string; pushUrl: string };
async function publicationDestination(repository: string, remote: string, exec: Exec): Promise<PublicationDestination> {
  const fetchUrls = (await command(exec, repository, "git", ["-C", repository, "remote", "get-url", "--all", remote])).split("\n");
  const pushUrls = (await command(exec, repository, "git", ["-C", repository, "remote", "get-url", "--push", "--all", remote])).split("\n");
  const slugs = [...fetchUrls, ...pushUrls].map(url => {
    const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/.exec(url);
    if (!match) throw new Error("Pull-request integration supports GitHub remotes only. GitLab and other hosts are unsupported; no direct fallback is allowed.");
    return `${match[1]}/${match[2]}`.toLowerCase();
  });
  if (!fetchUrls[0] || !pushUrls[0] || new Set(slugs).size !== 1) throw new Error("PR fetch and every effective push URL must identify the same GitHub repository. No source was published.");
  return { slug: slugs[0]!, fetchUrl: fetchUrls[0], pushUrl: pushUrls[0] };
}
async function assertPublicationDestination(repository: string, remote: string, expected: PublicationDestination, exec: Exec): Promise<void> {
  const current = await publicationDestination(repository, remote, exec);
  if (current.slug !== expected.slug || current.fetchUrl !== expected.fetchUrl || current.pushUrl !== expected.pushUrl) throw new Error("PR publication destination changed during validation. Preserve resources and inspect the remote configuration.");
}
async function assertReviewedSource(repository: string, workspace: string, branch: string, plan: IntegrationPlan, exec: Exec): Promise<void> {
  const [sourceCommon, common, head, currentBranch, dirty] = await Promise.all([
    command(exec, workspace, "git", ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
    command(exec, repository, "git", ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
    command(exec, workspace, "git", ["rev-parse", "HEAD"]),
    command(exec, workspace, "git", ["symbolic-ref", "--short", "HEAD"]),
    command(exec, workspace, "git", ["status", "--porcelain=v1"]),
  ]);
  if (await realpath(sourceCommon) !== await realpath(common) || head !== plan.reviewed_source_commit || currentBranch !== branch || dirty) throw new Error("The reviewed source changed HEAD, branch, files or repository. Preserve it and review the changed source before finish.");
}
async function verifyPrCandidate(repository: string, plan: IntegrationPlan, commit: string, exec: Exec): Promise<void> {
  // A squash PR is checked on GitHub's two-parent test merge before its single-parent result exists.
  const parents = (await run(exec, repository, ["show", "-s", "--format=%P", commit])).split(/\s+/);
  await verifyIntegration(repository, { ...plan, integration_method: plan.integration_method === "squash" && parents.length === 2 ? "merge" : plan.integration_method }, commit, exec);
}

async function command(exec: Exec, cwd: string, name: string, args: string[]): Promise<string> {
  const result = await exec(name, args, cwd);
  if (result.code) throw new Error(`${name} ${args[0]} failed (${result.code}): ${result.stdout}`);
  return result.stdout.trim();
}
async function remoteTip(repository: string, remote: string, ref: string, exec: Exec): Promise<string | undefined> {
  const value = (await command(exec, repository, "git", ["-C", repository, "ls-remote", "--heads", remote, ref])).split(/\s+/)[0];
  if (value && !oid.test(value)) throw new Error("Remote branch returned an invalid commit identity.");
  return value || undefined;
}
async function publishSource(repository: string, publication: Publication & { pushUrl: string }, source: string, exec: Exec): Promise<void> {
  const ref = `refs/heads/${publication.sourceBranch}`;
  const observed = await remoteTip(repository, publication.remote, ref, exec);
  if (observed === source) return;
  await command(exec, repository, "git", ["-C", repository, "push", publication.pushUrl, `${source}:${ref}`]);
  if (await remoteTip(repository, publication.remote, ref, exec) !== source) throw new Error("Remote source branch differs from the exact reviewed head after publication.");
}
async function assertCandidate(workspace: string, branch: string, commit: string, tree: string, exec: Exec): Promise<void> {
  const git = (...args: string[]) => command(exec, workspace, "git", args);
  if (await git("status", "--porcelain=v1") || await git("rev-parse", "HEAD") !== commit || await git("rev-parse", "HEAD^{tree}") !== tree || await git("symbolic-ref", "--short", "HEAD") !== branch) throw new Error("Candidate workspace changed HEAD, tree, branch or files. Preserve it before retrying.");
}
async function validateCandidate(workspace: string, branch: string, commit: string, plan: IntegrationPlan, checks: IntegrationCheck[], exec: Exec, targetPath?: string): Promise<Record<string, unknown>[]> {
  await assertCandidate(workspace, branch, commit, plan.expected_merge_tree, exec);
  const validation: Record<string, unknown>[] = [];
  const commands = [["wt", "-C", workspace, "hook", "pre-merge", "--var", `target=${plan.base_branch}`, ...(typeof targetPath === "string" ? ["--var", `target_worktree_path=${targetPath}`] : [])], ...checks.map(check => check.argv)];
  for (const argv of commands) {
    const result = await exec(argv[0]!, argv.slice(1), workspace);
    validation.push({ argv, cwd: workspace, exit_code: result.code, output: result.stdout, source_commit: commit, source_tree: plan.expected_merge_tree });
    if (result.code) throw new Error(`Integration validation failed or needs approval: ${argv.join(" ")}: ${result.stdout}\nValidation: ${JSON.stringify(validation)}`);
  }
  await assertCandidate(workspace, branch, commit, plan.expected_merge_tree, exec);
  return validation;
}
if (import.meta.main) {
  const args = process.argv.slice(2);
  const flag = (name: string): string => { const index = args.indexOf(name); if (index < 0 || !args[index + 1] || args[index + 1]!.startsWith("--")) throw new Error(`Missing ${name}.`); return args[index + 1]!; };
  try {
    if (args.includes("--help") || args.length === 0) {
      console.log("integration.ts prepare --source <reviewed-sha> --base <branch> [--method merge|squash]\nintegration.ts apply --input <plan.json> --source-workspace <path> --checks <argv-checks.json> --message <message-file> [--remote <remote> --remote-ref refs/heads/<branch>]\nintegration.ts pull-request --input <plan.json> --source-workspace <path> --checks <argv-checks.json> --message <message-file> --remote <remote> --source-branch <branch>\nintegration.ts publish --input <plan.json> --commit <sha> --remote <remote> --remote-ref refs/heads/<branch>\nintegration.ts verify --input <plan.json> --commit <sha>\nRun from the repository. Tracker policy selects method and route. Pull-request supports GitHub only and reports pending without completing. The caller validates review, ownership and receipt authorization. Candidate workspaces remain for scoped cleanup.");
    } else {
      const exec: Exec = async (command, argv, cwd) => {
        const child = Bun.spawn([command, ...argv], { cwd, stdout: "pipe", stderr: "pipe" });
        const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
        return { code, stdout: code ? `${stdout}\n${stderr}` : stdout };
      };
      const repository = process.cwd();
      if (args[0] === "prepare") {
        const method = args.includes("--method") ? flag("--method") : undefined;
        if (method !== undefined && method !== "merge" && method !== "squash") throw new Error("--method must be merge or squash.");
        console.log(JSON.stringify(await prepareIntegration(repository, flag("--source"), flag("--base"), method, exec), null, 2));
      } else {
        const plan = JSON.parse(await readFile(flag("--input"), "utf8")) as IntegrationPlan;
        if (args[0] === "verify") { await verifyIntegration(repository, plan, flag("--commit"), exec); console.log(JSON.stringify({ valid: true })); }
        else if (args[0] === "pull-request") {
          console.log(JSON.stringify(await pullRequestIntegration(repository, flag("--source-workspace"), plan, JSON.parse(await readFile(flag("--checks"), "utf8")), await readFile(flag("--message"), "utf8"), { remote: flag("--remote"), sourceBranch: flag("--source-branch") }, exec), null, 2));
        }
        else if (args[0] === "publish") console.log(JSON.stringify(await publishIntegration(repository, plan, flag("--commit"), { remote: flag("--remote"), ref: flag("--remote-ref") }, exec), null, 2));
        else if (args[0] === "apply") console.log(JSON.stringify(await applyIntegration(repository, flag("--source-workspace"), plan, JSON.parse(await readFile(flag("--checks"), "utf8")), await readFile(flag("--message"), "utf8"), exec, args.includes("--remote") ? { remote: flag("--remote"), ref: flag("--remote-ref") } : undefined), null, 2));
        else throw new Error("Expected prepare, apply, publish, pull-request or verify.");
      }
    }
  } catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }
}
