import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { resolveSharedContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { applySquashRepair, planSquashRepair, squashPlanHash } from "./squash-repair";
import type { SquashRepairApproval } from "./squash-repair";
import type { Fields, SquashRecoveryPlan, SquashRecoveryRequest } from "./squash-recovery";
import { inspectTicket } from "./inspect";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
const exec: Exec = async (command, args, cwd) => {
 const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
 const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
 return { stdout: code ? `${stdout}\n${stderr}` : stdout, code };
};
async function run(command: string, args: string[], cwd?: string): Promise<string> {
 const result = await exec(command, args, cwd); if (result.code) throw new Error(result.stdout); return result.stdout.trim();
}
async function put(path: string, content: string): Promise<void> { await mkdir(dirname(path), { recursive: true }); await writeFile(path, content); }
async function fixture(conflict = false) {
 const root = await mkdtemp(join(tmpdir(), "squash-repair-")); roots.push(root);
 const base = join(root, "repo"); const oldSource = join(root, "old-source"); const oldPublisher = join(root, "old-publisher"); const continuation = join(root, "continuation");
 await run("git", ["init", "-q", "-b", "main", base]);
 const git = (args: string[]) => run("git", ["-C", base, ...args]);
 await git(["config", "user.name", "Fixture"]); await git(["config", "user.email", "fixture@example.invalid"]);
 await git(["remote", "add", "origin", `https://github.com/example/${root.split("/").at(-1)}.git`]);
 await put(join(base, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\n---\n");
 await put(join(base, "tracker/tickets/T-1.md"), "---\nid: T-1\ntitle: Continue squash history\nwork_status: claimed\nblocked_by: []\n---\n");
 await put(join(base, "policy.txt"), "initial\n"); await git(["add", "."]); await git(["commit", "-qm", "initial"]);
 await git(["worktree", "add", "-qb", "feature/T-1", oldSource]);
 await git(["worktree", "add", "-qb", "old-context", oldPublisher]);
 await put(join(oldSource, "policy.txt"), "historical storage policy\n");
 await run("git", ["-C", oldSource, "commit", "-qam", "T-1 implementation"]);
 const source_commit = await run("git", ["-C", oldSource, "rev-parse", "HEAD"]);
 const source_tree = await run("git", ["-C", oldSource, "rev-parse", "HEAD^{tree}"]);
 if (conflict) { await put(join(base, "policy.txt"), "retained main policy\n"); await git(["commit", "-qam", "main policy"]); }
 await put(join(base, "policy.txt"), conflict ? "retained main policy plus approved integration\n" : "historical storage policy\n");
 await git(["commit", "-qam", "squash implementation"]);
 const integration_commit = await git(["rev-parse", "HEAD"]);
 await git(["worktree", "add", "-qb", "recovery/T-1", continuation]);
 const tree = await git(["rev-parse", "HEAD^{tree}"]);
 const ticket = { backend: "local-markdown", id: "T-1", ref: "tracker/tickets/T-1.md" };
 const historical: Fields = { schema: "worktree-receipt/v1", receipt_id: "old-start", workflow_id: "T-1", phase: "start", event: "phase-start", status: "started", attempt: 1, parent_receipt: null, repository: oldPublisher, worktree: oldSource, workspace_path: oldSource, source_branch: "feature/T-1", base_branch: "main", source_commit, source_tree, created_at: "2026-01-01T00:00:00Z", muxer: "herdr-app", pane_id: "isolated-fixture", session_id: "fixture-session", agent: "omp", ticket, ticket_ref: ticket.ref, workflow: { root: oldPublisher, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [] };
 const startRef = "workflows/T-1/events/old-start.json"; const reviewRef = "workflows/T-1/events/old-review.json";
 const review = { ...historical, receipt_id: "old-review", phase: "review", event: "phase-result", status: "completed", verdict: "SUCCESS", parent_receipt: "old-start", created_at: "2026-01-02T00:00:00Z", outputs: [{ kind: "review", ref: "workflows/T-1/artifacts/reviews/old.md" }] };
 const originals = new Map([[startRef, JSON.stringify(historical)], [reviewRef, JSON.stringify(review)]]);
 for (const [ref, bytes] of originals) await put(join(base, ref), bytes);
 await put(join(base, "workflows/T-1/artifacts/reviews/old.md"), `Historical successful review for ${source_commit}.\n`);
 await git(["worktree", "remove", oldSource]); await git(["worktree", "remove", oldPublisher]);
 const context = await resolveSharedContext(exec, base); if (!context || context.error) throw new Error(context?.error ?? "No context");
 const request: SquashRecoveryRequest = { schemaVersion: "worktree-squash-recovery-request/v1", ticket_ref: ticket.ref, targets: [startRef, reviewRef], source_commit, integration_commit, target_branch: "main", continuation_worktree: continuation, liveness: { ownership: "inactive", observed_at: new Date(Date.now() - 1000).toISOString(), operator: "isolated fixture owner", evidence: "This disposable repository has no live external owner or dispatch." } };
 const receipt: Fields = { ...historical, schemaVersion: "worktree-receipt/v4", receipt_id: "squash-approval", phase: "start", event: "operator-approval", status: "approved", attempt: 0, parent_receipt: "old-review", repository: base, worktree: continuation, workspace_path: continuation, source_branch: "recovery/T-1", source_commit: integration_commit, source_tree: tree, created_at: new Date().toISOString(), pane_id: null, workflow: { root: base, store: "repository", ref: "workflows/T-1" }, inputs: [startRef, reviewRef].map(ref => ({ kind: "receipt", ref })), outputs: [] };
 delete receipt.schema;
 const approve = (plan: SquashRecoveryPlan): SquashRepairApproval => ({ schemaVersion: "worktree-squash-recovery-approval/v1", plan_sha256: squashPlanHash(plan), difference_sha256: plan.integration.difference.sha256, authorization: "The fixture operator approves the full plan, all retained differences and a fresh implementation epoch.", receipt });
 return { root, base, oldSource, oldPublisher, continuation, context, request, historical, receipt, originals, approve, git, startRef, reviewRef };
}

async function assertOriginals(f: { base: string; originals: Map<string, string> }): Promise<void> {
 for (const [ref, bytes] of f.originals) expect(await readFile(join(f.base, ref), "utf8")).toBe(bytes);
}

test("public CLI plans without writes, approves conflict differences and publishes a fresh start through the real writer", async () => {
 const f = await fixture(true);
 const cli = fileURLToPath(new URL("./repair.ts", import.meta.url));
 const requestPath = join(f.root, "request.json"); await put(requestPath, JSON.stringify(f.request));
 const before = (await readdir(join(f.base, "workflows/T-1/events"))).sort();
 const preview = JSON.parse(await run("bun", [cli, "squash", "plan", requestPath], f.base));
 expect(preview.blockers).toEqual([]); expect(preview.integration.merge_result.exit_code).toBe(1); expect(preview.integration.difference.bytes).toBeGreaterThan(0);
 expect((await readdir(join(f.base, "workflows/T-1/events"))).sort()).toEqual(before);
 const { plan_sha256, ...plan } = preview;
 const planPath = join(f.root, "plan.json"); const approvalPath = join(f.root, "approval.json");
 await put(planPath, JSON.stringify(preview)); await put(approvalPath, JSON.stringify(f.approve(plan)));
 const applied = JSON.parse(await run("bun", [cli, "squash", "apply", planPath, approvalPath], f.base));
 expect(applied.receipt).toBe("workflows/T-1/events/squash-approval.json");
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.decision.action).toBe("start"); expect(inspected.decision.action).not.toBe("finish");
 const published = JSON.parse(await readFile(join(f.base, applied.receipt), "utf8"));
 expect(published.squash_recovery.plan_sha256).toBe(plan_sha256);
 expect(published.squash_recovery.difference_sha256).toBe(plan.integration.difference.sha256);
 const phase = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", receipt_id: "fresh-start", workflow_id: "T-1", phase: "start", event: "phase-start", attempt: 1, parent_receipt: "squash-approval", ticket: f.receipt.ticket, source: { worktree: f.continuation, branch: "recovery/T-1", base_branch: "main", commit: plan.continuation.commit, tree: plan.continuation.tree }, session: { muxer: "herdr-app", agent: "omp", pane_id: null, session_id: "fresh-isolated-session" } };
 const phasePath = join(f.root, "phase.json"); const outcomePath = join(f.root, "outcome.json");
 await put(phasePath, JSON.stringify(phase)); await put(outcomePath, JSON.stringify({ status: "started", squash_continuation: "squash-approval", inputs: [{ kind: "receipt", ref: applied.receipt }], outputs: [] }));
 const writer = fileURLToPath(new URL("./write-result.ts", import.meta.url));
 await run("bun", [writer, "--repository", f.base, "--phase-context", phasePath, "--input", outcomePath, "--parent-event", "--format", "json"], f.base);
 const after = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(after.workflow.inspection?.historyValid).toBe(true);
 expect(after.workflow.receipts.find(row => row.id === "fresh-start")?.fields.squash_continuation).toBe("squash-approval");
 expect(after.decision.action).toBe("start"); expect(after.decision.action).not.toBe("finish");
 await assertOriginals(f);
}, 120_000);

test("the fresh-start writer rejects a source change after generation and before publication", async () => {
 const f = await fixture();
 const plan = await planSquashRepair(f.request, f.context, exec);
 const recovery = await applySquashRepair(plan, f.approve(plan), f.context, exec);
 const phase = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", receipt_id: "raced-start", workflow_id: "T-1", phase: "start", event: "phase-start", attempt: 2, parent_receipt: "squash-approval", ticket: f.receipt.ticket, source: { worktree: f.continuation, branch: "recovery/T-1", base_branch: "main", commit: plan.continuation.commit, tree: plan.continuation.tree }, session: { muxer: "herdr-app", agent: "omp", pane_id: null, session_id: "fresh-isolated-session" } };
 const phasePath = join(f.root, "raced-phase.json"), outcomePath = join(f.root, "raced-outcome.json"), preload = join(f.root, "race.js");
 await put(phasePath, JSON.stringify(phase));
 await put(outcomePath, JSON.stringify({ status: "started", squash_continuation: "squash-approval", inputs: [{ kind: "receipt", ref: recovery }], outputs: [] }));
 await put(preload, `
import { writeFileSync } from "node:fs";
const original = Bun.spawnSync.bind(Bun);
Bun.spawnSync = (args, options) => {
 const result = original(args, options);
 if (Array.isArray(args) && args[0] === "git" && args.includes("status") && args.includes(${JSON.stringify(f.continuation)})) {
  writeFileSync(${JSON.stringify(join(f.continuation, "racing-change.txt"))}, "source changed after the snapshot");
 }
 return result;
};
`);
 const writer = fileURLToPath(new URL("./write-result.ts", import.meta.url));
 const result = await exec("bun", ["--preload", preload, writer, "--repository", f.base, "--phase-context", phasePath, "--input", outcomePath, "--parent-event", "--format", "json"], f.base);
 expect(result.code).toBe(1);
 expect(result.stdout).toContain("source changed or is dirty");
 expect(await Bun.file(join(f.continuation, "racing-change.txt")).text()).toBe("source changed after the snapshot");
 expect(await Bun.file(join(f.base, "workflows/T-1/events/raced-start.yaml")).exists()).toBe(false);
 await assertOriginals(f);
}, 60_000);

test("exact plan approval rejects changed history, source and unacknowledged differences without append", async () => {
 const f = await fixture(); const plan = await planSquashRepair(f.request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 await expect(applySquashRepair(plan, { ...f.approve(plan), difference_sha256: "0".repeat(64) }, f.context, exec)).rejects.toThrow("difference approval");
 await put(join(f.base, f.startRef), JSON.stringify({ ...f.historical, agent: "different" }));
 await expect(applySquashRepair(plan, f.approve(plan), f.context, exec)).rejects.toThrow(/Stale|identity/);
 await put(join(f.base, f.startRef), f.originals.get(f.startRef)!);
 await run("git", ["-C", f.continuation, "commit", "--allow-empty", "-qm", "advanced continuation"]);
 await expect(applySquashRepair(plan, f.approve(plan), f.context, exec)).rejects.toThrow(/Stale|source/);
 expect((await readdir(join(f.base, "workflows/T-1/events"))).sort()).toEqual(["old-review.json", "old-start.json"]);
 await assertOriginals(f);
}, 60_000);

test("empty retired directories qualify but path reuse and downgrading historical source fail closed", async () => {
 const f = await fixture(); await mkdir(f.oldSource); await mkdir(f.oldPublisher);
 const plan = await planSquashRepair(f.request, f.context, exec); expect(plan.blockers).toEqual([]);
 await expect(planSquashRepair({ ...f.request, source_commit: await f.git(["rev-parse", `${f.request.source_commit}^`]) }, f.context, exec)).rejects.toThrow(/historical tip|Git proof/);
 await run("git", ["init", "-q", f.oldSource]);
 await expect(planSquashRepair(f.request, f.context, exec)).rejects.toThrow("Git checkout");
 await assertOriginals(f);
}, 60_000);

test("mixed ticket identities and malformed historical verdicts cannot receive retirement exceptions", async () => {
 const f = await fixture();
 await put(join(f.base, f.startRef), JSON.stringify({ ...f.historical, ticket: { backend: "local-markdown", id: "T-2", ref: "tracker/tickets/T-2.md" }, ticket_ref: "tracker/tickets/T-2.md" }));
 await expect(planSquashRepair(f.request, f.context, exec)).rejects.toThrow("ticket identity");
 await put(join(f.base, f.startRef), f.originals.get(f.startRef)!);
 const review = JSON.parse(f.originals.get(f.reviewRef)!); delete review.verdict;
 await put(join(f.base, f.reviewRef), JSON.stringify(review));
 await expect(planSquashRepair(f.request, f.context, exec)).rejects.toThrow("completed review");
}, 60_000);

test("concurrent squash approvals serialize and publish exactly one immutable holder", async () => {
 const f = await fixture(); const plan = await planSquashRepair(f.request, f.context, exec);
 const second = f.approve(plan); second.receipt = { ...second.receipt, receipt_id: "other-approval" };
 const results = await Promise.allSettled([applySquashRepair(plan, f.approve(plan), f.context, exec), applySquashRepair(plan, second, f.context, exec)]);
 expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
 expect((await readdir(join(f.base, "workflows/T-1/events"))).filter(name => name.includes("approval"))).toHaveLength(1);
 await assertOriginals(f);
}, 120_000);

test("retained approval survives source advance and rejects altered artifacts, approval fields and reused historical paths", async () => {
 const f = await fixture(); const plan = await planSquashRepair(f.request, f.context, exec);
 const ref = await applySquashRepair(plan, f.approve(plan), f.context, exec);
 await run("git", ["-C", f.continuation, "commit", "--allow-empty", "-qm", "later source"]);
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(true);
 await f.git(["worktree", "remove", f.continuation]);
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(true);
 const holderPath = join(f.base, ref); const original = await readFile(holderPath, "utf8"); const holder = JSON.parse(original);
 holder.squash_recovery.difference_sha256 = "0".repeat(64); await put(holderPath, JSON.stringify(holder));
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(false);
 await put(holderPath, original);
 const artifactPath = join(f.base, "workflows/T-1", holder.squash_recovery.plan_ref); const artifact = await readFile(artifactPath, "utf8");
 await put(artifactPath, artifact + " ");
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(false);
 await put(artifactPath, artifact);
 await run("git", ["init", "-q", f.oldSource]);
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(false);
 await assertOriginals(f);
}, 120_000);

test("a writer racing the final checks cannot publish inside the squash publication lock", async () => {
 const f = await fixture(); const plan = await planSquashRepair(f.request, f.context, exec);
 let attempted = false;
 const competing: Exec = async (command, args, cwd) => {
  if (!attempted && await Bun.file(join(f.base, "workflows/T-1/events/.publication.lock")).exists()) {
   attempted = true;
   const checkpoint = { ...f.historical, receipt_id: "racing-writer", event: "phase-checkpoint", parent_receipt: null, repository: f.base, worktree: f.continuation, workspace_path: f.continuation, source_branch: "recovery/T-1", source_commit: plan.continuation.commit, source_tree: plan.continuation.tree, workflow: { root: f.base, store: "repository", ref: "workflows/T-1" }, created_at: new Date().toISOString() };
   const input = join(f.root, "racing.json"); await put(input, JSON.stringify(checkpoint));
   const writer = fileURLToPath(new URL("./write-result.ts", import.meta.url));
   const result = await exec("bun", [writer, "--repository", f.base, "--input", input, "--parent-event", "--format", "json"], f.base);
   expect(result.code).toBe(1); expect(result.stdout).toContain("workflow lock");
  }
  return exec(command, args, cwd);
 };
 await applySquashRepair(plan, f.approve(plan), f.context, competing);
 expect(attempted).toBe(true);
 expect(await Bun.file(join(f.base, "workflows/T-1/events/racing-writer.yaml")).exists()).toBe(false);
 await assertOriginals(f);
}, 120_000);

test("target advancement invalidates a plan even when integration remains reachable", async () => {
 const f = await fixture(); const plan = await planSquashRepair(f.request, f.context, exec);
 await f.git(["commit", "--allow-empty", "-qm", "main advanced"]);
 await expect(applySquashRepair(plan, f.approve(plan), f.context, exec)).rejects.toThrow(/Git proof|target|Stale/);
 expect((await readdir(join(f.base, "workflows/T-1/events"))).sort()).toEqual(["old-review.json", "old-start.json"]);
 await assertOriginals(f);
}, 60_000);

test("active ownership and reservations block repair while prerequisites gate the next start", async () => {
 const f = await fixture();
 const active: Exec = async (command, args, cwd) => {
  const result = await exec(command, args, cwd);
  if (command !== "wt" || result.code) return result;
  const inventory = JSON.parse(result.stdout);
  const rows = Array.isArray(inventory) ? inventory : inventory.items;
  for (const row of rows) if (row.branch === "recovery/T-1") row.marker = "active";
  return { code: 0, stdout: JSON.stringify(inventory) };
 };
 const owned = await planSquashRepair(f.request, f.context, active);
 expect(owned.blockers.some(message => message.includes("active owner"))).toBe(true);
 await expect(applySquashRepair(owned, f.approve(owned), f.context, active)).rejects.toThrow("blockers");
 const goal = { schemaVersion: "worktree-goal/v2", event_id: "reserved", parent_event: null, kind: "dispatch_reserved", run_id: "isolated-pending", repository: f.base, workflow: { root: f.base, store: "repository", ref: "workflows/goal-fixture" }, created_at: new Date().toISOString(), frozen_ticket_refs: [f.request.ticket_ref], initiative_ref: null, ticket_ref: f.request.ticket_ref, phase: "start", coordinator: { session_id: "isolated-fixture-owner", muxer: "herdr-app", pane_id: null } };
 await put(join(f.base, "workflows/goal-fixture/events/reserved.json"), JSON.stringify(goal));
 const reserved = await planSquashRepair(f.request, f.context, exec);
 expect(reserved.blockers.some(message => message.includes("reservations"))).toBe(true);
 expect(reserved.coordination.reservation_refs).toContain("workflows/goal-fixture/events/reserved.json");
 await rm(join(f.base, "workflows/goal-fixture"), { recursive: true });
 await put(join(f.base, f.request.ticket_ref), "---\nid: T-1\ntitle: Continue squash history\nwork_status: claimed\nblocked_by: [T-2]\n---\n");
 await put(join(f.base, "tracker/tickets/T-2.md"), "---\nid: T-2\ntitle: Required prerequisite\nwork_status: claimed\nblocked_by: []\n---\n");
 await f.git(["add", "tracker/tickets"]);
 await f.git(["commit", "-qm", "record unfinished prerequisite"]);
 await run("git", ["-C", f.continuation, "merge", "--ff-only", "main"]);
 const blocked = await planSquashRepair(f.request, f.context, exec);
 f.receipt.source_commit = blocked.continuation.commit;
 f.receipt.source_tree = blocked.continuation.tree;
 expect(blocked.blockers).toEqual([]);
 await applySquashRepair(blocked, f.approve(blocked), f.context, exec);
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.decision.mode).toBe("blocked");
 expect(inspected.decision.action).toBeUndefined();
 expect(inspected.decision.reason).toContain("T-2");
 await assertOriginals(f);
}, 120_000);

test("ownership binds the exact continuation even when its branch does not contain the ticket ID", async () => {
 const f = await fixture();
 await run("git", ["-C", f.continuation, "branch", "-m", "independent-continuation"]);
 const active: Exec = async (command, args, cwd) => {
  const result = await exec(command, args, cwd);
  if (command !== "wt" || result.code) return result;
  const inventory = JSON.parse(result.stdout);
  const rows = Array.isArray(inventory) ? inventory : inventory.items;
  for (const row of rows) if (row.branch === "independent-continuation") row.marker = "active";
  return { code: 0, stdout: JSON.stringify(inventory) };
 };
 const plan = await planSquashRepair(f.request, f.context, active);
 expect(plan.blockers.some(message => message.includes("active owner"))).toBe(true);
 await expect(applySquashRepair(plan, f.approve(plan), f.context, active)).rejects.toThrow("blockers");
 await assertOriginals(f);
});

test("unrelated damaged history does not block a metadata-only squash repair", async () => {
 const f = await fixture();
 await put(join(f.base, "tracker/tickets/OTHER.md"), "---\nid: OTHER\ntitle: Independent work\nwork_status: claimed\nblocked_by: []\n---\n");
 const other = { ...f.historical, receipt_id: "other-start", workflow_id: "OTHER", ticket_ref: "tracker/tickets/OTHER.md", ticket: { backend: "local-markdown", id: "OTHER", ref: "tracker/tickets/OTHER.md" }, workflow: { root: f.oldPublisher, store: "repository", ref: "workflows/OTHER" } };
 await put(join(f.base, "workflows/OTHER/events/other.json"), JSON.stringify(other));
 const plan = await planSquashRepair(f.request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 await applySquashRepair(plan, f.approve(plan), f.context, exec);
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.decision.action).toBe("start");
 await assertOriginals(f);
});

test("completed tickets, cyclic history and duplicated event IDs cannot be recovered", async () => {
 const f = await fixture();
 await put(join(f.base, f.request.ticket_ref), "---\nid: T-1\ntitle: Continue squash history\nwork_status: completed\nblocked_by: []\n---\n");
 await expect(planSquashRepair(f.request, f.context, exec)).rejects.toThrow("completed ticket");
 await put(join(f.base, f.request.ticket_ref), "---\nid: T-1\ntitle: Continue squash history\nwork_status: claimed\nblocked_by: []\n---\n");
 await put(join(f.base, f.startRef), JSON.stringify({ ...f.historical, parent_receipt: "old-review" }));
 await expect(planSquashRepair(f.request, f.context, exec)).rejects.toThrow(/tip|cycle/);
 await put(join(f.base, f.startRef), f.originals.get(f.startRef)!);
 await put(join(f.base, "workflows/T-1/events/duplicate.json"), f.originals.get(f.startRef)!);
 await expect(planSquashRepair({ ...f.request, targets: [...f.request.targets, "workflows/T-1/events/duplicate.json"] }, f.context, exec)).rejects.toThrow("duplicate receipt IDs");
}, 60_000);

test("a publication inserted before lock acquisition invalidates the full historical inventory", async () => {
 const f = await fixture(); const plan = await planSquashRepair(f.request, f.context, exec); let inserted = false;
 const competing: Exec = async (command, args, cwd) => {
  if (!inserted) {
   inserted = true;
   await put(join(f.base, "workflows/T-1/events/competing.json"), JSON.stringify({ ...f.historical, receipt_id: "competing", parent_receipt: "old-review", created_at: "2026-01-03T00:00:00Z" }));
  }
  return exec(command, args, cwd);
 };
 await expect(applySquashRepair(plan, f.approve(plan), f.context, competing)).rejects.toThrow();
 expect(inserted).toBe(true);
 expect(await Bun.file(join(f.base, "workflows/T-1/events/squash-approval.json")).exists()).toBe(false);
 await assertOriginals(f);
}, 60_000);

test("artifact-directory symlinks cannot redirect squash publication outside its workflow", async () => {
 const f = await fixture(); const outside = join(f.root, "outside"); await mkdir(outside);
 await symlink(outside, join(f.base, "workflows/T-1/artifacts/snapshots"));
 const plan = await planSquashRepair(f.request, f.context, exec);
 await expect(applySquashRepair(plan, f.approve(plan), f.context, exec)).rejects.toThrow();
 expect(await readdir(outside)).toEqual([]);
 expect(await Bun.file(join(f.base, "workflows/T-1/events/squash-approval.json")).exists()).toBe(false);
 await assertOriginals(f);
}, 60_000);
