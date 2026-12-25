// Disposable repositories exercise authorization, identity and all-or-nothing history preservation.
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { resolveSharedContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { planRepair, applyRepair, repairPlanHash } from "./repair";
import { inspectTicket } from "./inspect";
import type { RepairPlan } from "./repair";
import { createRun, updateRunTarget, removeRun } from "../../../../../agent-core/skills/muxer-subagents/scripts/signals";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
const exec: Exec = async (command, args, cwd) => {
 const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
 const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
 return { stdout: code ? `${stdout}\n${stderr}` : stdout, code };
};
async function run(command: string, args: string[], cwd?: string): Promise<string> {
 const result = await exec(command, args, cwd);
 if (result.code) throw new Error(result.stdout);
 return result.stdout.trim();
}
async function put(path: string, value: string): Promise<void> {
 await mkdir(dirname(path), { recursive: true }); await writeFile(path, value);
}
async function fixture(parentMismatch = true) {
 const root = await mkdtemp(join(tmpdir(), "receipt-repair-")); roots.push(root);
 const base = join(root, "repo");
 await run("git", ["init", "--quiet", "-b", "main", base]);
 await run("git", ["-C", base, "config", "user.name", "Fixture"]);
 await run("git", ["-C", base, "config", "user.email", "fixture@example.invalid"]);
 await run("git", ["-C", base, "remote", "add", "origin", `https://github.com/example/${root.split("/").at(-1)}.git`]);
 await put(join(base, "docs/agents/issue-tracker.md"), "---\nbackend: local-markdown\n---\n");
 await put(join(base, "tracker/tickets/T-1.md"), "---\nid: T-1\ntitle: Repair receipt\nwork_status: claimed\nblocked_by: []\n---\n");
 await run("git", ["-C", base, "add", "."]);
 await run("git", ["-C", base, "commit", "-qm", "Initial tracker"]);
 await run("wt", ["switch", "--create", "feature/T-1", "--no-cd", "--no-hooks"], base);
 const source = await run("git", ["-C", base, "rev-parse", "--path-format=absolute", "--git-common-dir"]);
 const inventory = JSON.parse(await run("wt", ["list", "--format=json"], base));
 const items = Array.isArray(inventory) ? inventory : inventory.items;
 const sourcePath = items.find((item: { branch: string }) => item.branch === "feature/T-1").worktree.path as string;
 // Worktrunk's path template may place a fixture next to the fixture repository.
 if (!sourcePath.startsWith(`${root}/`)) roots.push(sourcePath);
 const commit = await run("git", ["-C", sourcePath, "rev-parse", "HEAD"]);
 const tree = await run("git", ["-C", sourcePath, "rev-parse", "HEAD^{tree}"]);
 const alias = join(root, "source-alias"); await symlink(sourcePath, alias);
 const event = { schema: "worktree-receipt/v1", receipt_id: "start-1", workflow_id: "T-1", phase: "start", event: "phase-start", status: "started", attempt: 1, parent_receipt: null, repository: base, worktree: sourcePath, workspace_path: parentMismatch ? base : alias, source_branch: "feature/T-1", base_branch: "main", source_commit: commit, source_tree: tree, created_at: "2026-10-01T00:00:00Z", muxer: "herdr-app", pane_id: "fixture", session_id: "fixture-session", agent: "omp", ticket: { backend: "local-markdown", id: "T-1", ref: "tracker/tickets/T-1.md" }, ticket_ref: "tracker/tickets/T-1.md", workflow: { root: base, store: "repository", ref: "workflows/T-1" }, inputs: [], outputs: [] };
 const ref = "workflows/T-1/events/start-1.json";
 await put(join(base, ref), JSON.stringify(event));
 const launchRef = "workflows/T-1/artifacts/snapshots/retained-launch.json";
 const launchRun = await createRun("herdr-app", "omp", { cwd: sourcePath });
 await updateRunTarget(launchRun.runId, "fixture");
 const stateRoot = process.env.XDG_STATE_HOME || join(process.env.HOME!, ".local/state");
 const launchBytes = await readFile(join(stateRoot, "muxer-subagents/runs", launchRun.runId, "run.json"), "utf8");
 await removeRun(launchRun.runId);
 event.session_id = "herdr-app:fixture";
 const originalEvent = JSON.stringify(event);
 await put(join(base, ref), originalEvent);
 await put(join(base, launchRef), launchBytes);
 const sourceRef = "workflows/T-1/artifacts/snapshots/retained-start.json";
 await put(join(base, sourceRef), JSON.stringify({ ...event, workspace_path: sourcePath }));
 const context = await resolveSharedContext(exec, base); if (!context || context.error) throw new Error(context?.error ?? "No fixture context");
 const request = { ticket_ref: event.ticket_ref, targets: [{ ref, source_path: sourcePath, ...(parentMismatch ? { launch_ref: launchRef, source_ref: sourceRef } : {}) }] };
 const { schema: _schema, ...identity } = event;
 const artifact = (ref: string, bytes: string) => ({ kind: "artifact", ref, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: Buffer.byteLength(bytes), media_type: "application/json" });
 const receipt = { ...identity, schemaVersion: "worktree-receipt/v4", receipt_id: "repair-2", event: "operator-approval", status: "approved", attempt: 0, parent_receipt: "start-1", workspace_path: sourcePath, created_at: "2026-10-02T00:00:00Z", inputs: [{ kind: "receipt", ref }, artifact(launchRef, launchBytes), artifact(sourceRef, JSON.stringify({ ...event, workspace_path: sourcePath }))], outputs: [{ kind: "receipt", ref: "workflows/T-1/events/repair-2.yaml" }] };
 const approve = (plan: RepairPlan) => ({ plan_sha256: repairPlanHash(plan), authorization: "Fixture operator approves this exact plan", receipt });
 return { root, base, sourcePath, context, request, receipt, approve, ref, original: originalEvent, launchRef, sourceRef, launchBytes, source };
}

test("recreated source repairs absent paths without changing historical receipt bytes", async () => {
 const f = await fixture(false);
 const original = { ...JSON.parse(f.original), workspace_path: f.sourcePath };
 const originalBytes = JSON.stringify(original);
 await put(join(f.base, f.ref), originalBytes);
 await run("wt", ["remove", "feature/T-1", "--no-delete-branch", "--no-hooks", "--foreground"], f.base);
 const destination = join(f.root, "recreated");
 await run("wt", ["--config-set", `worktree-path=${JSON.stringify(destination)}`, "switch", "feature/T-1", "--no-cd", "--no-hooks"], f.base);
 const request = { ticket_ref: f.request.ticket_ref, targets: [{ ref: f.ref, source_path: destination, recovery: { kind: "recreated" as const, ownership: "inactive" as const, uncommitted: "none" as const, authorization: "Restore retained committed source in the new checkout" } }] };
 const plan = await planRepair(request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 const approval = f.approve(plan);
 approval.receipt.worktree = destination;
 approval.receipt.workspace_path = destination;
 await applyRepair(plan, approval, f.context, exec);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(originalBytes);
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.workflow.receipts.find(item => item.id === "start-1")?.workspacePath).toBe(destination);
 await put(join(f.sourcePath, "unrelated.txt"), "New unrelated data at the abandoned path");
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(true);
 expect(await readFile(join(f.sourcePath, "unrelated.txt"), "utf8")).toBe("New unrelated data at the abandoned path");
}, 60_000);

test("source recreation rejects lost work, live ownership, occupied paths, ambiguous inventory and dirty source", async () => {
 const f = await fixture(false);
 await put(join(f.base, f.ref), JSON.stringify({ ...JSON.parse(f.original), workspace_path: f.sourcePath }));
 const proof = { kind: "recreated" as const, ownership: "inactive" as const, uncommitted: "none" as const, authorization: "Recover source" };
 const destination = join(f.root, "recreated");
 const request = { ticket_ref: f.request.ticket_ref, targets: [{ ref: f.ref, source_path: destination, recovery: proof }] };
 await run("wt", ["remove", "feature/T-1", "--no-delete-branch", "--no-hooks", "--foreground"], f.base);
 await run("wt", ["--config-set", `worktree-path=${JSON.stringify(destination)}`, "switch", "feature/T-1", "--no-cd", "--no-hooks"], f.base);
 for (const recovery of [{ ...proof, uncommitted: "lost" }, { ...proof, uncommitted: "unknown" }, { ...proof, ownership: "active" }, { ...proof, authorization: "" }]) {
  const plan = await planRepair({ ...request, targets: [{ ...request.targets[0]!, recovery: recovery as typeof proof }] }, f.context, exec);
  expect(plan.blockers.join(" ")).toContain("Recovery requires");
 }
 await mkdir(f.sourcePath);
 expect((await planRepair(request, f.context, exec)).blockers.join(" ")).toContain("remain absent");
 await rm(f.sourcePath, { recursive: true });
 await put(join(destination, "partial.txt"), "Uncommitted source");
 expect((await planRepair(request, f.context, exec)).blockers.join(" ")).toContain("must be clean");
 await rm(join(destination, "partial.txt"));
 const ambiguous: Exec = async (command, args, cwd) => command === "wt" && args?.includes("list")
  ? { code: 0, stdout: JSON.stringify([{ branch: "feature/T-1", path: destination }, { branch: "feature/T-1", path: f.base }]) }
  : exec(command, args, cwd);
 expect((await planRepair(request, f.context, ambiguous)).blockers.join(" ")).toContain("ambiguous");
 expect((await planRepair(request, f.context, exec)).blockers).toEqual([]);
}, 60_000);

test("parent-checkout repair requires retained launch evidence; aliases identify the same checkout", async () => {
 const f = await fixture();
 const missingLaunch = structuredClone(f.request); delete missingLaunch.targets[0]!.launch_ref;
 const blocked = await planRepair(missingLaunch, f.context, exec);
 expect(blocked.blockers[0]).toContain("retained launch records");
 await expect(applyRepair(blocked, f.approve(blocked), f.context, exec)).rejects.toThrow("blockers");
 expect(await readdir(join(f.base, "workflows/T-1/events"))).toEqual(["start-1.json"]);
 const alias = await fixture(false);
 const plan = await planRepair(alias.request, alias.context, exec);
 expect(plan.blockers).toEqual([]);
 await applyRepair(plan, alias.approve(plan), alias.context, exec);
 expect((await inspectTicket(alias.request.ticket_ref, exec, alias.base)).workflow.inspection?.historyValid).toBe(true);
}, 60_000);

test("changed target, launch evidence, source and exact approval reject without appending", async () => {
 const f = await fixture();
 const plan = await planRepair(f.request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 await expect(applyRepair(plan, { ...f.approve(plan), plan_sha256: "0".repeat(64) }, f.context, exec)).rejects.toThrow("Exact");
 await writeFile(join(f.base, f.ref), `${f.original}\n`);
 await expect(applyRepair(plan, f.approve(plan), f.context, exec)).rejects.toThrow("Stale");
 await writeFile(join(f.base, f.ref), f.original);
 const launch = await readFile(join(f.base, f.launchRef), "utf8");
 await writeFile(join(f.base, f.launchRef), `${launch}\n`);
 await expect(applyRepair(plan, f.approve(plan), f.context, exec)).rejects.toThrow("Stale");
 await writeFile(join(f.base, f.launchRef), launch);
 await run("git", ["-C", f.sourcePath, "commit", "--allow-empty", "-qm", "Advance source"]);
 await expect(applyRepair(plan, f.approve(plan), f.context, exec)).rejects.toThrow("Stale");
 expect(await readdir(join(f.base, "workflows/T-1/events"))).toEqual(["start-1.json"]);
 const current = await planRepair(f.request, f.context, exec);
 expect(current.blockers).toEqual([]);
 const newCommit = await run("git", ["-C", f.sourcePath, "rev-parse", "HEAD"]);
 const approval = f.approve(current);
 approval.receipt.source_commit = newCommit;
 await applyRepair(current, approval, f.context, exec);
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.receipts.find(item => item.id === "start-1")?.sourceCommit).toBe(JSON.parse(f.original).source_commit);
}, 60_000);

test("actual CLI previews, rejects changed checksum and ambiguity, applies approval and feeds inspector", async () => {
 const f = await fixture();
 const cli = fileURLToPath(new URL("./repair.ts", import.meta.url));
 const inspector = fileURLToPath(new URL("./inspect.ts", import.meta.url));
 const requestPath = join(f.root, "request.json"), planPath = join(f.root, "plan.json"), approvalPath = join(f.root, "approval.json");
 await put(requestPath, JSON.stringify(f.request));
 const output = JSON.parse(await run("bun", [cli, "plan", requestPath], f.base));
 expect(output.blockers).toEqual([]);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
 expect(await readdir(join(f.base, "workflows/T-1/events"))).toEqual(["start-1.json"]);
 await put(planPath, JSON.stringify(output));
 const { plan_sha256, ...plan } = output;
 await put(approvalPath, JSON.stringify({ ...f.approve(plan), plan_sha256 }));
 await writeFile(join(f.base, f.ref), `${f.original}\n`);
 const stale = await exec("bun", [cli, "apply", planPath, approvalPath], f.base);
 expect(stale.code).toBe(1); expect(stale.stdout).toContain("Stale");
 await writeFile(join(f.base, f.ref), f.original);
 const ambiguous = { ...f.request, targets: [{ ref: f.ref, source_path: f.base }] };
 await put(requestPath, JSON.stringify(ambiguous));
 const rejection = JSON.parse(await run("bun", [cli, "plan", requestPath], f.base));
 expect(rejection.blockers[0]).toContain("recorded source branch");
 await put(planPath, JSON.stringify(rejection)); await put(approvalPath, JSON.stringify({ ...f.approve(rejection), plan_sha256: rejection.plan_sha256 }));
 expect((await exec("bun", [cli, "apply", planPath, approvalPath], f.base)).code).toBe(1);
 expect(await readdir(join(f.base, "workflows/T-1/events"))).toEqual(["start-1.json"]);
 await put(planPath, JSON.stringify(output)); await put(approvalPath, JSON.stringify({ ...f.approve(plan), plan_sha256 }));
 expect(JSON.parse(await run("bun", [cli, "apply", planPath, approvalPath], f.base)).receipt).toBe("workflows/T-1/events/repair-2.yaml");
 const inspection = JSON.parse(await run("bun", [inspector, f.request.ticket_ref, "--json"], f.base));
 expect(inspection.workflow.inspection.historyValid).toBe(true);
 const repaired = inspection.workflow.receipts.find((item: { id: string }) => item.id === "start-1");
 expect(repaired.workspacePath).toBe(f.sourcePath);
 expect(repaired.fields.status).toBe("started"); expect(repaired.parentReceipt).toBeUndefined();
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
 // Advancing source invalidates review freshness, not the verified historical path correction.
 await run("git", ["-C", f.sourcePath, "commit", "--allow-empty", "-qm", "Advance source"]);
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(true);
 await writeFile(join(f.base, f.ref), `${f.original}\n`);
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.error).toContain("checksum mismatch");
}, 120_000);

test("one changed target rejects the complete multi-target repair before any append", async () => {
 const f = await fixture();
 const secondRef = "workflows/T-1/events/checkpoint-2.json";
 const second = { ...JSON.parse(f.original), receipt_id: "checkpoint-2", event: "phase-checkpoint", parent_receipt: "start-1", workspace_path: join(f.root, "source-alias"), created_at: "2026-10-01T01:00:00Z" };
 const secondBytes = JSON.stringify(second);
 await put(join(f.base, secondRef), secondBytes);
 const request = { ...f.request, targets: [...f.request.targets, { ref: secondRef, source_path: f.sourcePath }] };
 const plan = await planRepair(request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 const approval = f.approve(plan);
 approval.receipt.parent_receipt = "checkpoint-2";
 approval.receipt.inputs.push({ kind: "receipt", ref: secondRef });
 await writeFile(join(f.base, secondRef), `${secondBytes}\n`);
 await expect(applyRepair(plan, approval, f.context, exec)).rejects.toThrow("Stale");
 expect((await readdir(join(f.base, "workflows/T-1/events"))).sort()).toEqual(["checkpoint-2.json", "start-1.json"]);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
 await writeFile(join(f.base, secondRef), secondBytes);
 await applyRepair(plan, approval, f.context, exec);
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.workflow.receipts.find(item => item.id === "checkpoint-2")?.parentReceipt).toBe("start-1");
 expect(await readFile(join(f.base, secondRef), "utf8")).toBe(secondBytes);
}, 60_000);

test("retained repair proof survives detached HEAD and normal worktree removal", async () => {
 const f = await fixture();
 const plan = await planRepair(f.request, f.context, exec);
 await applyRepair(plan, f.approve(plan), f.context, exec);
 await run("git", ["-C", f.sourcePath, "switch", "--detach"]);
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(true);
 await run("wt", ["remove", f.sourcePath, "--no-delete-branch", "--no-hooks", "--foreground"], f.base);
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.workflow.receipts.find(item => item.id === "start-1")?.workspacePath).toBe(f.sourcePath);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
}, 60_000);

test("aggregate supplement failures and non-path target defects remain plan blockers", async () => {
 const f = await fixture();
 const unrelatedRef = "workflows/T-1/events/unrelated.json";
 const unrelated = { ...JSON.parse(f.original), receipt_id: "unrelated", workspace_path: f.sourcePath, parent_receipt: "start-1", created_at: "2026-10-01T01:00:00Z" };
 await put(join(f.base, unrelatedRef), JSON.stringify(unrelated));
 await put(join(f.base, "workflows/T-1/events/old-repair.json"), JSON.stringify({
  ...f.receipt, receipt_id: "old-repair", parent_receipt: "unrelated",
  history_repair_reason: "Retained fixture repair", history_repair_authorization: "Fixture",
  history_supplements: [{ ref: unrelatedRef, sha256: "0".repeat(64), normalize_finish_workspace: true }],
  inputs: [{ kind: "receipt", ref: unrelatedRef }],
 }));
 const blocked = await planRepair(f.request, f.context, exec);
 expect(blocked.blockers.some(item => item.includes("checksum mismatch"))).toBe(true);
 await expect(applyRepair(blocked, f.approve(blocked), f.context, exec)).rejects.toThrow("blockers");
 expect((await readdir(join(f.base, "workflows/T-1/events"))).sort()).toEqual(["old-repair.json", "start-1.json", "unrelated.json"]);

 const wrong = await fixture();
 const invalid = JSON.parse(wrong.original); invalid.workflow.ref = "workflows/other";
 await writeFile(join(wrong.base, wrong.ref), JSON.stringify(invalid));
 const plan = await planRepair(wrong.request, wrong.context, exec);
 expect(plan.repairs).toEqual([]);
 await expect(applyRepair(plan, wrong.approve(plan), wrong.context, exec)).rejects.toThrow("blockers");
 expect(await readdir(join(wrong.base, "workflows/T-1/events"))).toEqual(["start-1.json"]);
}, 60_000);

test("concurrent approvals cannot append duplicate corrections under different receipt IDs", async () => {
 const f = await fixture();
 const plan = await planRepair(f.request, f.context, exec);
 const first = f.approve(plan);
 const second = structuredClone(first);
 second.receipt.receipt_id = "repair-3";
 second.receipt.outputs = [{ kind: "receipt", ref: "workflows/T-1/events/repair-3.yaml" }];
 const results = await Promise.allSettled([applyRepair(plan, first, f.context, exec), applyRepair(plan, second, f.context, exec)]);
 expect(results.map(item => item.status).sort()).toEqual(["fulfilled", "rejected"]);
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.workflow.receipts.filter(item => item.fields.history_supplements).map(item => item.id)).toEqual([results[0].status === "fulfilled" ? "repair-2" : "repair-3"]);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
}, 60_000);

test("production run manifest and retained v1/v2 source receipts bind the actual source", async () => {
 for (const schema of ["worktree-receipt/v1", "worktree-receipt/v2"]) {
  const f = await fixture();
  const sourceBytes = await readFile(join(f.base, f.sourceRef), "utf8");
  const source = { ...JSON.parse(sourceBytes), schema };
  await put(join(f.base, f.sourceRef), JSON.stringify(source));
  const input = f.receipt.inputs.find(item => item.ref === f.sourceRef)!;
  Object.assign(input, { sha256: createHash("sha256").update(JSON.stringify(source)).digest("hex"), bytes: Buffer.byteLength(JSON.stringify(source)) });
  const plan = await planRepair(f.request, f.context, exec);
  expect(plan.blockers).toEqual([]);
  await applyRepair(plan, f.approve(plan), f.context, exec);
  expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(true);
  expect(await readFile(join(f.base, f.launchRef), "utf8")).toBe(f.launchBytes);
  expect(await readFile(join(f.base, f.sourceRef), "utf8")).toBe(JSON.stringify(source));
  expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
 }
 const f = await fixture();
 const source = JSON.parse(await readFile(join(f.base, f.sourceRef), "utf8"));
 await put(join(f.base, f.sourceRef), JSON.stringify({ ...source, worktree: f.base, workspace_path: f.base }));
 expect((await planRepair(f.request, f.context, exec)).blockers.some(item => item.includes("another source checkout"))).toBe(true);
 await put(join(f.base, f.sourceRef), JSON.stringify(source));
 await put(join(f.base, f.launchRef), JSON.stringify({ ...JSON.parse(f.launchBytes), target: "another-child" }));
 expect((await planRepair(f.request, f.context, exec)).blockers.some(item => item.includes("child session"))).toBe(true);
}, 120_000);

async function publishCheckpoint(f: { original: string; root: string; base: string; sourcePath: string }) {
 const parent = JSON.parse(f.original);
 const context = { schemaVersion: "worktree-phase-context/v2", receipt_schema: "worktree-receipt/v4", receipt_id: "checkpoint-2", workflow_id: parent.workflow_id, event: "phase-start", phase: "start", attempt: 2, parent_receipt: null, ticket: parent.ticket, source: { worktree: f.sourcePath, branch: parent.source_branch, base_branch: parent.base_branch, commit: parent.source_commit, tree: parent.source_tree }, session: { muxer: "herdr-app", agent: "omp", pane_id: null, session_id: "fixture-parent" } };
 const input = join(f.root, "checkpoint.json"), contextPath = join(f.root, "checkpoint-context.json");
 await put(input, JSON.stringify({ status: "started", inputs: [], outputs: [] }));
 await put(contextPath, JSON.stringify(context));
 return exec("bun", [fileURLToPath(new URL("./write-result.ts", import.meta.url)), "--repository", f.base, "--parent-event", "--phase-context", contextPath, "--input", input], f.base);
}

test("normal writer cannot publish inside repair's final checks and immutable append", async () => {
 const f = await fixture();
 const plan = await planRepair(f.request, f.context, exec);
 let competed = false;
 const competing: Exec = async (command, args, cwd) => {
  if (!competed && await Bun.file(join(f.base, "workflows/T-1/events/.publication.lock")).exists()) {
   competed = true;
   const result = await publishCheckpoint(f);
   expect(result.code).toBe(1);
   expect(result.stdout).toContain("workflow lock");
   expect(await Bun.file(join(f.base, "workflows/T-1/events/checkpoint-2.yaml")).exists()).toBe(false);
  }
  return exec(command, args, cwd);
 };
 await applyRepair(plan, f.approve(plan), f.context, competing);
 expect(competed).toBe(true);
 expect((await inspectTicket(f.request.ticket_ref, exec, f.base)).workflow.inspection?.historyValid).toBe(true);
 expect((await readdir(join(f.base, "workflows/T-1/events"))).sort()).toEqual(["repair-2.yaml", "start-1.json"]);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
}, 60_000);

test("normal publication before repair acquires the lock rejects the stale plan without partial repair", async () => {
 const f = await fixture();
 const plan = await planRepair(f.request, f.context, exec);
 let competed = false;
 const competing: Exec = async (command, args, cwd) => {
  if (!competed) {
   competed = true;
   expect((await publishCheckpoint(f)).code).toBe(0);
  }
  return exec(command, args, cwd);
 };
 await expect(applyRepair(plan, f.approve(plan), f.context, competing)).rejects.toThrow(/Stale|Records changed/);
 expect(competed).toBe(true);
 expect((await readdir(join(f.base, "workflows/T-1/events"))).sort()).toEqual(["checkpoint-2.yaml", "start-1.json"]);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
}, 60_000);

test("retained phase-start source binds an implementation that advanced after launch", async () => {
 const f = await fixture();
 const start = JSON.parse(f.original);
 await put(join(f.base, f.ref), JSON.stringify({ ...start, workspace_path: f.sourcePath }));
 await run("git", ["-C", f.sourcePath, "commit", "--allow-empty", "-qm", "Implementation"]);
 const commit = await run("git", ["-C", f.sourcePath, "rev-parse", "HEAD"]);
 const ref = "workflows/T-1/events/implementation-2.json";
 const result = { ...start, receipt_id: "implementation-2", phase: "implementation", event: "phase-result", status: "completed", parent_receipt: "start-1", source_commit: commit, created_at: "2026-10-01T01:00:00Z" };
 await put(join(f.base, ref), JSON.stringify(result));
 const request = { ...f.request, targets: [{ ...f.request.targets[0]!, ref }] };
 const plan = await planRepair(request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 const approval = f.approve(plan);
 approval.receipt.parent_receipt = result.receipt_id;
 approval.receipt.source_commit = commit;
 approval.receipt.inputs.push({ kind: "receipt", ref });
 await applyRepair(plan, approval, f.context, exec);
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.workflow.receipts.find(item => item.id === result.receipt_id)?.sourceCommit).toBe(commit);
}, 60_000);

test("repair holder rejects another live linked checkout before any artifact or event append", async () => {
 const f = await fixture();
 await run("wt", ["switch", "--create", "feature/other", "--no-cd", "--no-hooks"], f.base);
 const inventory = JSON.parse(await run("wt", ["list", "--format=json"], f.base));
 const other = (Array.isArray(inventory) ? inventory : inventory.items).find((item: { branch: string }) => item.branch === "feature/other").worktree.path;
 if (!other.startsWith(`${f.root}/`)) roots.push(other);
 const plan = await planRepair(f.request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 const approval = f.approve(plan);
 Object.assign(approval.receipt, { worktree: other, workspace_path: other, source_branch: "feature/other" });
 const artifacts = await readdir(join(f.base, "workflows/T-1/artifacts/snapshots"));
 await expect(applyRepair(plan, approval, f.context, exec)).rejects.toThrow("invalid_source_transition");
 expect(await readdir(join(f.base, "workflows/T-1/events"))).toEqual(["start-1.json"]);
 expect(await readdir(join(f.base, "workflows/T-1/artifacts/snapshots"))).toEqual(artifacts);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
}, 60_000);

test("repair holder rejects changed base_branch before any artifact or event append", async () => {
 const f = await fixture();
 const plan = await planRepair(f.request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 const approval = f.approve(plan);
 approval.receipt.base_branch = "another-base";
 const artifacts = await readdir(join(f.base, "workflows/T-1/artifacts/snapshots"));
 await expect(applyRepair(plan, approval, f.context, exec)).rejects.toThrow("invalid_source_transition");
 expect(await readdir(join(f.base, "workflows/T-1/events"))).toEqual(["start-1.json"]);
 expect(await readdir(join(f.base, "workflows/T-1/artifacts/snapshots"))).toEqual(artifacts);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
}, 60_000);

test("repair holder rejects frozen review commit mismatch before any artifact or event append", async () => {
 const f = await fixture();
 await run("git", ["-C", f.sourcePath, "commit", "--allow-empty", "-qm", "Advance review source"]);
 const plan = await planRepair(f.request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 const approval = f.approve(plan);
 approval.receipt.phase = "review";
 approval.receipt.source_commit = await run("git", ["-C", f.sourcePath, "rev-parse", "HEAD"]);
 const artifacts = await readdir(join(f.base, "workflows/T-1/artifacts/snapshots"));
 await expect(applyRepair(plan, approval, f.context, exec)).rejects.toThrow("invalid_source_transition");
 expect(await readdir(join(f.base, "workflows/T-1/events"))).toEqual(["start-1.json"]);
 expect(await readdir(join(f.base, "workflows/T-1/artifacts/snapshots"))).toEqual(artifacts);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
}, 60_000);

test("repair holder uses corrected tip while preserving existing supplement chains", async () => {
 const f = await fixture();
 const first = await planRepair(f.request, f.context, exec);
 await applyRepair(first, f.approve(first), f.context, exec);
 const firstHolder = await readFile(join(f.base, "workflows/T-1/events/repair-2.yaml"), "utf8");
 const ref = "workflows/T-1/events/checkpoint-3.json";
 const checkpoint = { ...JSON.parse(f.original), receipt_id: "checkpoint-3", event: "phase-checkpoint", parent_receipt: "repair-2", workspace_path: join(f.root, "source-alias"), created_at: "2026-10-03T00:00:00Z" };
 const bytes = JSON.stringify(checkpoint);
 await put(join(f.base, ref), bytes);
 const request = { ...f.request, targets: [{ ref, source_path: f.sourcePath }] };
 const plan = await planRepair(request, f.context, exec);
 expect(plan.blockers).toEqual([]);
 const approval = f.approve(plan);
 Object.assign(approval.receipt, { receipt_id: "repair-4", parent_receipt: "checkpoint-3", created_at: "2026-10-04T00:00:00Z" });
 approval.receipt.inputs.push({ kind: "receipt", ref });
 approval.receipt.outputs = [{ kind: "receipt", ref: "workflows/T-1/events/repair-4.yaml" }];
 await applyRepair(plan, approval, f.context, exec);
 const inspected = await inspectTicket(f.request.ticket_ref, exec, f.base);
 expect(inspected.workflow.inspection?.historyValid).toBe(true);
 expect(inspected.workflow.receipts.find(item => item.id === "start-1")?.workspacePath).toBe(f.sourcePath);
 expect(inspected.workflow.receipts.find(item => item.id === "checkpoint-3")?.workspacePath).toBe(f.sourcePath);
 expect(await readFile(join(f.base, f.ref), "utf8")).toBe(f.original);
 expect(await readFile(join(f.base, ref), "utf8")).toBe(bytes);
 expect(await readFile(join(f.base, "workflows/T-1/events/repair-2.yaml"), "utf8")).toBe(firstHolder);
}, 60_000);
