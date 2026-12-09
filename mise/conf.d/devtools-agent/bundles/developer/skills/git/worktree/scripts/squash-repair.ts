#!/usr/bin/env -S mise x -- bun --install=fallback
import { mkdir, open, readFile, realpath } from "node:fs/promises";
import { constants } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative, resolve } from "node:path";
import { resolveSharedContext, resolveContextRecord } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { Exec, SharedAgentContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { publishImmutableFile } from "../../../../../agent-core/skills/result-delivery/scripts/delivery";
import { isCompleted } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/model";
import { DocumentReadSession } from "./document-cache";
import { loadExplorerSnapshot, loadTicketWorkflow } from "./workflow";
import { loadCoordination } from "./coordination";
import { acquirePublicationLock } from "./publication-lock";
import { receiptParentIssues } from "./receipt-diagnostics";
import { validateReceipt } from "./receipt-validation";
import { validateReceiptSize } from "./receipt-size";
import { repairFingerprint } from "./path-repair";
import { captureSquashMapping, squashPlanHash, validateRequest, validateSquashHistory, validateSquashMapping, validateSquashRecovery } from "./squash-recovery";
import type { Fields, SquashRecoveryPlan, SquashRecoveryRequest } from "./squash-recovery";
export { squashPlanHash } from "./squash-recovery";
export type SquashRepairApproval = { schemaVersion: "worktree-squash-recovery-approval/v1"; plan_sha256: string; difference_sha256: string; authorization: string; receipt: Fields };

export async function planSquashRepair(request: SquashRecoveryRequest, context: SharedAgentContext, exec: Exec): Promise<SquashRecoveryPlan> {
 validateRequest(request);
 const snapshot = await loadExplorerSnapshot(context, exec, { ref: request.ticket_ref });
 const ticket = snapshot.tickets.find(item => item.ref === request.ticket_ref);
 if (!ticket) throw new Error("Squash recovery requires an exact canonical ticket reference.");
 if (isCompleted(ticket)) throw new Error("Squash continuation cannot reopen a completed ticket.");
 const record = await resolveContextRecord(context, { kind: "workflow", id: ticket.backend === "github" ? `GH-${ticket.id}` : ticket.id });
 if (!record.root || !record.path || !record.store) throw new Error("Squash recovery requires a file-backed workflow.");
 const workflow = { root: record.root, ref: record.ref, path: record.path, store: record.store };
 const session = new DocumentReadSession(context, exec);
 const files = await session.collect(join(record.path, "events"), /\.(md|yaml|yml|json)$/, record.root);
 const { documents, errors } = await session.readAll(files.map(file => ({ file, root: record.root! })));
 if (errors.size) throw errors.values().next().value;
 const inventory = files.map(file => ({ ref: relative(record.root!, file), sha256: session.digest(file) })).sort((a, b) => a.ref.localeCompare(b.ref));
 const rows = [...documents.values()].map(doc => doc.fields);
 const tips = rows.filter(row => !rows.some(child => child.parent_receipt === row.receipt_id));
 if (tips.length !== 1 || typeof tips[0]!.receipt_id !== "string") throw new Error("Squash recovery requires a unique historical tip.");
 const targets = request.targets.map(ref => {
  const entry = inventory.find(item => item.ref === ref);
  if (!entry) throw new Error("Squash target must be an exact event reference in the selected workflow.");
  return entry;
 });
 const mapping = await captureSquashMapping(request, context, exec);
 const plan: SquashRecoveryPlan = { schemaVersion: "worktree-squash-recovery-plan/v1", request, workflow, inventory, targets, tip: tips[0]!.receipt_id, ...mapping, coordination: { sha256: "", ownership: "unknown", reservation_refs: [], blockers: [] }, blockers: [] };
 for (const row of rows) {
  const identity = row.ticket as Fields | undefined;
  if (!identity || String(identity.id) !== ticket.id || identity.backend !== ticket.backend || identity.ref !== ticket.ref || row.workflow_id !== (ticket.backend === "github" ? `GH-${ticket.id}` : ticket.id)) throw new Error("Squash history differs from the selected ticket identity.");
 }
 await validateSquashHistory(plan, documents, context, session, exec);
 const history = await loadTicketWorkflow(context, ticket, exec, { mode: "coordination" });
 let workspaceInventory: Promise<{ code: number; stdout: string }> | undefined;
 const inventoryExec: Exec = (command, args, cwd) => command === "wt" && args.includes("list")
  ? workspaceInventory ??= exec(command, args, cwd) : exec(command, args, cwd);
 const coordination = await loadCoordination(context, request.ticket_ref, [], inventoryExec);
 if (!workspaceInventory) throw new Error("Squash recovery requires an exact continuation ownership inventory.");
 const observedInventory = await workspaceInventory;
 if (observedInventory.code) throw new Error("Squash recovery continuation ownership inventory is unavailable.");
 const parsed = JSON.parse(observedInventory.stdout);
 const inventoryRows: unknown = Array.isArray(parsed) ? parsed : parsed?.schema === 2 ? parsed.items : undefined;
 if (!Array.isArray(inventoryRows)) throw new Error("Worktrunk returned an unsupported continuation inventory.");
 const workspaces = await Promise.all(inventoryRows.map(async value => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Worktrunk returned an invalid continuation inventory row.");
  const row = value as Fields;
  const nested = row.worktree && typeof row.worktree === "object" ? row.worktree as Fields : undefined;
  const path = typeof row.path === "string" ? row.path : typeof nested?.path === "string" ? nested.path : undefined;
  return { path: path ? await realpath(path).catch(() => path) : undefined, branch: row.branch, marker: row.marker };
 }));
 const continuationOwners = workspaces.filter(row => row.path === plan.continuation.worktree || row.branch === plan.continuation.branch);
 const historicalErrors = new Set<string>();
 if (history.error) historicalErrors.add(`${ticket.ref}: ${history.error}`);
 historicalErrors.add(`${ticket.ref}: Recorded source workspace is unavailable in the current inventory. A matching branch does not establish a replacement workspace.`);
 const unrelatedRefs = new Set([
  ...coordination.streams.map(stream => stream.ticket.ref),
  ...coordination.ambiguities.map(item => item.ref),
  ...coordination.recordDiagnostics.map(item => item.ref),
 ].filter(ref => ref !== request.ticket_ref));
 const blockers = coordination.errors.filter(error => !historicalErrors.has(error)
  && ![...unrelatedRefs].some(ref => error.startsWith(`${ref}:`) || error.startsWith(`${ref} (`)));
 if (!continuationOwners.some(row => row.path === plan.continuation.worktree)) blockers.push("The approved continuation is missing from the ownership inventory.");
 if (continuationOwners.some(row => row.path !== plan.continuation.worktree)) blockers.push("The approved continuation branch has ambiguous workspace ownership.");
 const continuationActive = continuationOwners.some(row => typeof row.marker === "string" && /🤖|💬|(?:^|\W)(?:working|waiting|active)(?:$|\W)/i.test(row.marker));
 if (continuationActive) blockers.push("The approved continuation has an active owner.");
 if (coordination.proposed.ownership === "active") blockers.push("Squash recovery has an active owner.");
 if (coordination.proposed.reservations.length) blockers.push("Squash recovery has unresolved or ambiguous dispatch reservations.");
 if (coordination.ambiguities.some(item => item.ref === request.ticket_ref) || coordination.recordDiagnostics.some(item => item.ref === request.ticket_ref)) blockers.push("Squash recovery ticket inventory is ambiguous or invalid.");
 for (const stream of coordination.streams) {
  if (!stream.cleanupOnly && stream.owners.some(owner => owner.workspacePath === plan.continuation.worktree || owner.sourceBranch === plan.continuation.branch)) {
   blockers.push(`The approved continuation is also assigned to ${stream.ticket.ref}.`, ...stream.errors);
  }
 }
 for (const observation of coordination.proposed.sourceObservations) {
  if ((observation.source.candidates ?? 0) > 1) blockers.push("Squash recovery has ambiguous source workspaces.");
 }
 plan.coordination = { sha256: repairFingerprint({ coordination, continuationOwners }), ownership: continuationActive ? "active" : coordination.proposed.ownership, reservation_refs: coordination.proposed.reservations.map(item => item.ref), blockers: [...new Set(blockers)].sort() };
 plan.blockers = [...new Set(blockers)].sort();
 await session.validate();
 await validateSquashMapping(plan, context, exec, true);
 return plan;
}

export async function applySquashRepair(plan: SquashRecoveryPlan, approval: SquashRepairApproval, context: SharedAgentContext, exec: Exec): Promise<string> {
 if (approval.schemaVersion !== "worktree-squash-recovery-approval/v1" || Object.keys(approval).some(key => !["schemaVersion", "plan_sha256", "difference_sha256", "authorization", "receipt"].includes(key)) || plan.schemaVersion !== "worktree-squash-recovery-plan/v1" || approval.plan_sha256 !== squashPlanHash(plan) || approval.difference_sha256 !== plan.integration.difference.sha256 || typeof approval.authorization !== "string" || !approval.authorization.trim()) throw new Error("Exact squash plan and difference approval with operator authorization are required.");
 if (!Array.isArray(plan.blockers) || plan.blockers.length) throw new Error("Squash recovery plan has unresolved blockers.");
 const fresh = await planSquashRepair(plan.request, context, exec);
 if (squashPlanHash(fresh) !== squashPlanHash(plan)) throw new Error("Stale squash recovery plan: inventory, Git proof, ownership or reservations changed.");
 const release = await acquirePublicationLock(join(plan.workflow.path, "events"));
 try { return await appendSquashApproval(plan, approval, context, exec); }
 finally { await release(); }
}

async function appendSquashApproval(plan: SquashRecoveryPlan, approval: SquashRepairApproval, context: SharedAgentContext, exec: Exec): Promise<string> {
 const fresh = await planSquashRepair(plan.request, context, exec);
 if (squashPlanHash(fresh) !== squashPlanHash(plan)) throw new Error("Stale squash recovery plan: preconditions changed while acquiring the publication lock.");
 const planBytes = JSON.stringify(plan, null, 2);
 const planRef = `artifacts/snapshots/squash-recovery-${approval.plan_sha256}.json`;
 const artifact = { kind: "artifact", ref: planRef, sha256: createHash("sha256").update(planBytes).digest("hex"), bytes: Buffer.byteLength(planBytes), media_type: "application/json" };
 const receipt: Fields = { ...approval.receipt, history_repair_authorization: approval.authorization, squash_recovery: { plan_ref: planRef, plan_sha256: approval.plan_sha256, difference_sha256: approval.difference_sha256 } };
 if ("schema" in receipt || receipt.schemaVersion !== "worktree-receipt/v4" || receipt.event !== "operator-approval" || receipt.status !== "approved" || receipt.history_supplements != null || receipt.source_transition != null || receipt.squash_continuation != null) throw new Error("Squash recovery holder must be a standalone v4 operator approval.");
 if (!Array.isArray(receipt.inputs) || !Array.isArray(receipt.outputs)) throw new Error("Squash approval requires inputs and outputs.");
 if ([...receipt.inputs, ...receipt.outputs].some(item => item && typeof item === "object" && (item as Fields).ref === planRef)) throw new Error("Squash plan artifact is managed by the publisher.");
 receipt.outputs = [...receipt.outputs, artifact];
 validateReceipt(receipt); validateReceiptSize(receipt);
 const identity = receipt.workflow as Fields;
 const approvalAge = Date.now() - Date.parse(String(receipt.created_at));
 if (approvalAge < 0 || approvalAge > 10 * 60 * 1000 || Date.parse(String(receipt.created_at)) < Date.parse(plan.request.liveness.observed_at)) throw new Error("Squash approval timestamp must follow its current liveness attestation and be from the past ten minutes.");
 if (identity.root !== plan.workflow.root || identity.ref !== plan.workflow.ref || identity.store !== plan.workflow.store || receipt.ticket_ref !== plan.request.ticket_ref || receipt.parent_receipt !== plan.tip) throw new Error("Squash holder ticket, workflow or parent differs from its plan.");
 const source = plan.continuation;
 if (receipt.worktree !== source.worktree || receipt.workspace_path !== source.worktree || receipt.source_branch !== source.branch || receipt.base_branch !== source.base_branch || receipt.source_commit !== source.commit || receipt.source_tree !== source.tree) throw new Error("Squash holder must identify the exact approved continuation.");
 const repository = await realpath(String(receipt.repository));
 if (repository !== await realpath(context.repositoryRoot)) throw new Error("Squash approval repository must identify the selected context checkout.");
 const inputs = receipt.inputs as Fields[];
 for (const target of plan.targets) if (!inputs.some(input => input.kind === "receipt" && input.ref === target.ref)) throw new Error("Squash approval inputs must retain every historical target.");
 const session = new DocumentReadSession(context, exec);
 const files = await session.collect(join(plan.workflow.path, "events"), /\.(md|yaml|yml|json)$/, plan.workflow.root);
 const { documents, errors } = await session.readAll(files.map(file => ({ file, root: plan.workflow.root })));
 if (errors.size) throw errors.values().next().value;
 const parent = [...documents.values()].find(doc => doc.fields.receipt_id === plan.tip)?.fields;
 if (!parent || [...documents.values()].some(doc => doc.fields.receipt_id === receipt.receipt_id) || Date.parse(String(receipt.created_at)) <= Date.parse(String(parent.created_at))) throw new Error("Squash approval must follow the unique historical tip without duplicate IDs.");
 if (receipt.workflow_id !== parent.workflow_id || repairFingerprint(receipt.ticket) !== repairFingerprint(parent.ticket)) throw new Error("Squash approval ticket identity differs from its historical parent.");
 const issues = receiptParentIssues(receipt, parent).filter(issue => issue.severity === "error");
 if (issues.length) throw new Error(issues.map(issue => `[${issue.code}] ${issue.message}`).join("\n"));
 await session.validate();
 const final = await planSquashRepair(plan.request, context, exec);
 if (squashPlanHash(final) !== squashPlanHash(plan)) throw new Error("Stale squash recovery plan: preconditions changed before append.");
 const storage = await realpath(plan.workflow.path);
 await prepareArtifactDirectory(storage);
 await publishImmutableFile(join(storage, planRef), planBytes);
 await validateSquashRecovery(receipt, documents, plan.workflow, context, session, exec);
 await session.validate();
 await validateSquashMapping(plan, context, exec, true);
 const path = join(storage, "events", `${String(receipt.receipt_id)}.json`);
 if (!await publishImmutableFile(path, JSON.stringify(receipt, null, 2))) throw new Error("Squash approval already exists; inspect it instead of applying again.");
 return `${plan.workflow.ref}/events/${String(receipt.receipt_id)}.json`;
}

async function prepareArtifactDirectory(storage: string): Promise<void> {
 const flags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
 let directory = await open("/", flags);
 try {
  for (const component of storage.split("/").filter(Boolean)) {
   const next = await open(`/proc/self/fd/${directory.fd}/${component}`, flags);
   await directory.close(); directory = next;
  }
  for (const component of ["artifacts", "snapshots"]) {
   const path = `/proc/self/fd/${directory.fd}/${component}`;
   try { await mkdir(path); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
   const next = await open(path, flags);
   await directory.close(); directory = next;
  }
 } finally { await directory.close(); }
}

export async function runSquashRepair(args: string[]): Promise<void> {
 const [mode, input, approvalFile, ...extra] = args;
 if (!input || extra.length || !["plan", "apply"].includes(mode ?? "") || (mode === "apply" && !approvalFile) || (mode === "plan" && approvalFile)) throw new Error("Usage: repair.ts squash plan <request.json> | squash apply <plan.json> <approval.json>");
 const exec: Exec = async (command, argv, cwd) => {
  const child = Bun.spawn([command, ...argv], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout: code ? `${stdout}\n${stderr}` : stdout, code };
 };
 const context = await resolveSharedContext(exec, process.cwd());
 if (!context || context.error) throw new Error(context?.error ?? "Squash recovery requires a configured repository.");
 const data = JSON.parse(await readFile(resolve(input), "utf8"));
 if (mode === "plan") {
  const plan = await planSquashRepair(data, context, exec);
  console.log(JSON.stringify({ ...plan, plan_sha256: squashPlanHash(plan) }, null, 2));
 } else {
  const { plan_sha256: _digest, ...plan } = data;
  const ref = await applySquashRepair(plan as SquashRecoveryPlan, JSON.parse(await readFile(resolve(approvalFile!), "utf8")), context, exec);
  console.log(JSON.stringify({ receipt: ref }));
 }
}

if (import.meta.main) {
 try { await runSquashRepair(process.argv.slice(2)); }
 catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }
}
