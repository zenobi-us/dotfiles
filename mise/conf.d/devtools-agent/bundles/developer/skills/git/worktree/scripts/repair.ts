#!/usr/bin/env -S mise x -- bun --install=fallback
// Plans path supplements without writes; apply binds approval to every observed precondition.
import { mkdir, readFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join, relative, resolve } from "node:path";
import { resolveSharedContext, resolveContextRecord } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { Exec, SharedAgentContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { DocumentReadSession } from "./document-cache";
import { loadExplorerSnapshot, loadTicketWorkflow } from "./workflow";
import { observeSource, provePathCorrection, repairFingerprint } from "./path-repair";
import type { PathCorrection, SourceRecoveryProof } from "./path-repair";
import { validateReceipt, validateSourceWorktree } from "./receipt-validation";
import { publishImmutableFile } from "../../../../../agent-core/skills/result-delivery/scripts/delivery";
import { inspectReceiptDiagnostics, receiptParentIssues } from "./receipt-diagnostics";
import { acquirePublicationLock } from "./publication-lock";
import { validateReceiptArtifacts, validateReceiptSize } from "./receipt-size";
import { runSquashRepair } from "./squash-repair";

type Request = { ticket_ref: string; targets: { ref: string; source_path: string; launch_ref?: string; source_ref?: string; recovery?: SourceRecoveryProof }[] };
export type RepairPlan = {
 schema: "worktree-path-repair-plan/v1"; request: Request;
 workflow: { root: string; ref: string; path: string; store: string };
 inventory: { ref: string; sha256: string }[];
 repairs: { ref: string; sha256: string; path_correction: PathCorrection }[];
 blockers: string[];
};
type RepairApproval = { plan_sha256: string; authorization: string; receipt: Record<string, unknown> };

export async function planRepair(request: Request, context: SharedAgentContext, exec: Exec): Promise<RepairPlan> {
 const snapshot = await loadExplorerSnapshot(context, exec, { ref: request.ticket_ref });
 const ticket = snapshot.tickets.find(item => item.ref === request.ticket_ref);
 if (!ticket) throw new Error("Repair requires an exact canonical ticket reference.");
 const record = await resolveContextRecord(context, { kind: "workflow", id: ticket.backend === "github" ? `GH-${ticket.id}` : ticket.id });
 if (!record.root || !record.path || !record.store) throw new Error("Repair requires a file-backed workflow.");
 const workflow = { root: record.root, ref: record.ref, path: record.path, store: record.store };
 const session = new DocumentReadSession(context, exec);
 const files = await session.collect(join(record.path, "events"), /\.(md|yaml|yml|json)$/, record.root);
 const { documents, errors } = await session.readAll(files.map(file => ({ file, root: record.root! })));
 const plan: RepairPlan = { schema: "worktree-path-repair-plan/v1", request, workflow, inventory: [], repairs: [], blockers: [] };
 for (const file of files) {
  if (errors.has(file)) throw errors.get(file);
  plan.inventory.push({ ref: relative(record.root, file), sha256: session.digest(file) });
 }
 plan.inventory.sort((a, b) => a.ref.localeCompare(b.ref));
 if (!Array.isArray(request.targets) || !request.targets.length) throw new Error("Repair requires at least one target.");
 const seen = new Set<string>();
 const effective = new Map<string, Record<string, unknown>>();
 const repository = await observeSource(context.repositoryRoot, exec);
 for (const target of request.targets) {
  try {
   if (seen.has(target.ref)) throw new Error("Duplicate repair target.");
   seen.add(target.ref);
   const file = join(record.root, target.ref);
   const doc = documents.get(file);
   if (!doc || !plan.inventory.some(item => item.ref === target.ref)) throw new Error("Repair target must be an exact event reference in this workflow.");
   if ([...documents.values()].some(item => Array.isArray(item.fields.history_supplements) && item.fields.history_supplements.some((value: unknown) => value !== null && typeof value === "object" && "ref" in value && value.ref === target.ref))) throw new Error("Target already has a history supplement.");
   const correction: PathCorrection = {
    source_path: target.source_path,
    original_paths: { worktree: doc.fields.worktree, workspace_path: doc.fields.workspace_path },
    original_roots: target.recovery
     ? { worktree: String(doc.fields.worktree), workspace_path: String(doc.fields.workspace_path) }
     : { worktree: await realpath(String(doc.fields.worktree)), workspace_path: await realpath(String(doc.fields.workspace_path)) },
    source: await observeSource(target.source_path, exec),
    parent: await observeSource(String(doc.fields.repository), exec),
    ...(target.recovery ? { recovery: target.recovery } : {}),
   };
   if (correction.source.common_dir !== repository.common_dir) throw new Error("Target source belongs to another repository.");
   if (target.launch_ref) {
    const launch = (await session.read(join(record.root, target.launch_ref), record.root)).fields;
    if (typeof launch.cwd !== "string") throw new Error("Launch evidence requires the retained source cwd.");
    correction.launch_source_path = launch.cwd;
    correction.launch_source_root = await realpath(launch.cwd);
    correction.launch_ref = target.launch_ref;
    correction.launch_sha256 = session.digest(join(record.root, target.launch_ref));
   }
   if (target.source_ref) {
    await session.read(join(record.root, target.source_ref), record.root);
    correction.source_ref = target.source_ref;
    correction.source_sha256 = session.digest(join(record.root, target.source_ref));
   }
   const fields = await provePathCorrection(doc.fields, correction, record.root, record.ref, session, exec);
   validateReceipt(fields);
   const identity = fields.ticket as Record<string, unknown>;
   const envelope = fields.workflow as Record<string, unknown>;
   if (fields.workflow_id !== (ticket.backend === "github" ? `GH-${ticket.id}` : ticket.id)
    || identity.id !== ticket.id || identity.backend !== ticket.backend || identity.ref !== ticket.ref || fields.ticket_ref !== ticket.ref) throw new Error("Target ticket identity differs.");
   if (envelope.ref !== record.ref || envelope.store !== record.store) throw new Error("Target workflow identity differs.");
   if (envelope.root !== record.root) {
    if (record.store !== "repository" || (envelope.root !== fields.repository && envelope.root !== fields.worktree)
     || (await observeSource(String(envelope.root), exec)).common_dir !== repository.common_dir) throw new Error("Target workflow root differs from the resolved store.");
   }
   effective.set(target.ref, fields);
   plan.repairs.push({ ref: target.ref, sha256: session.digest(file), path_correction: correction });
  } catch (error) { plan.blockers.push(`${target.ref}: ${error instanceof Error ? error.message : String(error)}`); }
 }
 const history = await loadTicketWorkflow(context, ticket, exec, { mode: "coordination" });
 if (history.error && !history.events?.length) plan.blockers.push(history.error);
 for (const event of history.events ?? []) {
  if (event.error && !seen.has(event.ref)) plan.blockers.push(`${event.ref}: ${event.error}`);
 }
 const envelopes = [...documents].map(([file, doc]) => {
  const ref = relative(record.root!, file);
  return { ref, fields: effective.get(ref) ?? history.receipts.find(item => item.ref === ref)?.fields ?? doc.fields };
 });
 for (const diagnostic of await inspectReceiptDiagnostics(envelopes, context.repositoryRoot, exec)) {
  if (diagnostic.severity === "error") plan.blockers.push(`${diagnostic.ref}: [${diagnostic.code}] ${diagnostic.message}`);
 }
 await session.validate();
 return plan;
}

export function repairPlanHash(plan: RepairPlan): string {
 return repairFingerprint(plan);
}

export async function applyRepair(plan: RepairPlan, approval: RepairApproval, context: SharedAgentContext, exec: Exec): Promise<string> {
 if (plan.schema !== "worktree-path-repair-plan/v1" || approval.plan_sha256 !== repairPlanHash(plan) || !approval.authorization?.trim()) throw new Error("Exact repair plan approval is required.");
 if (plan.blockers.length) throw new Error("Repair plan has unresolved blockers.");
 const fresh = await planRepair(plan.request, context, exec);
 if (repairFingerprint(fresh) !== repairFingerprint(plan)) throw new Error("Stale repair plan: receipt checksums, source evidence, workflow route or inventory changed.");
 const release = await acquirePublicationLock(join(fresh.workflow.path, "events"));
 try {
  return await appendApprovedRepair(plan, approval, context, exec);
 } finally { await release(); }
}

async function appendApprovedRepair(plan: RepairPlan, approval: RepairApproval, context: SharedAgentContext, exec: Exec): Promise<string> {
 const fresh = await planRepair(plan.request, context, exec);
 if (repairFingerprint(fresh) !== repairFingerprint(plan)) throw new Error("Stale repair plan: preconditions changed while acquiring the repair lock.");
 const receipt: Record<string, unknown> = { ...approval.receipt, history_repair_reason: "Approved targeted source path repair", history_repair_authorization: approval.authorization, history_repair_plan_sha256: approval.plan_sha256, history_supplements: plan.repairs };
 if (receipt.event !== "operator-approval" || receipt.status !== "approved" || receipt.schemaVersion !== "worktree-receipt/v4" || "schema" in receipt) throw new Error("Repair holder must be a v4 operator-approval receipt.");
 validateReceipt(receipt);
 await validateSourceWorktree(receipt, exec);
 const workflow = receipt.workflow as Record<string, unknown>;
 if (workflow.root !== plan.workflow.root || workflow.ref !== plan.workflow.ref || workflow.store !== plan.workflow.store || receipt.ticket_ref !== plan.request.ticket_ref) throw new Error("Repair holder must use the planned ticket and workflow.");
 const source = await observeSource(String(receipt.worktree), exec);
 if (source.commit !== receipt.source_commit || source.tree !== receipt.source_tree || source.branch !== receipt.source_branch) throw new Error("Repair holder source identity is stale.");
 const parentRepository = await observeSource(String(receipt.repository), exec);
 const currentRepository = await observeSource(context.repositoryRoot, exec);
 if (source.common_dir !== parentRepository.common_dir || source.common_dir !== currentRepository.common_dir) throw new Error("Repair holder must belong to the selected repository.");
 const ticket = receipt.ticket as Record<string, unknown>;
 const snapshot = await loadExplorerSnapshot(context, exec, { ref: plan.request.ticket_ref });
 const selected = snapshot.tickets.find(item => item.ref === plan.request.ticket_ref);
 if (!selected || ticket.id !== selected.id || ticket.backend !== selected.backend || receipt.workflow_id !== (selected.backend === "github" ? `GH-${selected.id}` : selected.id)) throw new Error("Repair holder ticket identity differs.");
 if (await realpath(plan.workflow.root) === source.root) throw new Error("Repair publication requires a separate context checkout.");
 const session = new DocumentReadSession(context, exec);
 const files = await session.collect(join(plan.workflow.path, "events"), /\.(md|yaml|yml|json)$/, plan.workflow.root);
 const { documents, errors } = await session.readAll(files.map(file => ({ file, root: plan.workflow.root })));
 if (errors.size) throw errors.values().next().value;
 const rows = [...documents.values()].map(doc => doc.fields);
 const ids = new Set(rows.map(row => row.receipt_id));
 if (ids.size !== rows.length || ids.has(receipt.receipt_id)) throw new Error("Repair history contains duplicate receipt IDs.");
 const tips = rows.filter(row => !rows.some(other => other.parent_receipt === row.receipt_id));
 if (tips.length !== 1 || receipt.parent_receipt !== tips[0]!.receipt_id) throw new Error("Repair holder must follow the unique history tip.");
 for (const row of rows) {
  if (row.parent_receipt == null) continue;
  const parent = rows.find(item => item.receipt_id === row.parent_receipt);
  if (!parent || Date.parse(String(row.created_at)) <= Date.parse(String(parent.created_at))) throw new Error("Repair history has inconsistent parent chronology.");
 }
 if (rows.some(row => row.parent_receipt != null && !ids.has(row.parent_receipt))) throw new Error("Repair history has a missing parent.");
 if (rows.some(row => Date.parse(String(row.created_at)) >= Date.parse(String(receipt.created_at)))) throw new Error("Repair holder must follow all retained events.");
 const refs = (receipt.inputs as { ref: string }[]).map(item => item.ref);
 for (const repair of plan.repairs) {
  for (const ref of [repair.ref, repair.path_correction.launch_ref, repair.path_correction.source_ref]) if (ref && !refs.includes(ref)) throw new Error("Repair inputs must retain each target and supporting launch and source artifacts.");
 }
 const history = await loadTicketWorkflow(context, selected, exec, { mode: "coordination" });
 const effective = new Map(history.receipts.map(item => [item.ref, item.fields]));
 for (const repair of plan.repairs) {
  const fields = await provePathCorrection(documents.get(join(plan.workflow.root, repair.ref))!.fields, repair.path_correction, plan.workflow.root, plan.workflow.ref, session, exec);
  validateReceipt(fields);
  effective.set(repair.ref, fields);
 }
 const parentRef = [...documents].find(([, doc]) => doc.fields.receipt_id === receipt.parent_receipt)![0];
 const parent = effective.get(relative(plan.workflow.root, parentRef));
 if (!parent) throw new Error("The validated historical parent is unavailable.");
 const issues = receiptParentIssues(receipt, parent).filter(issue => issue.severity === "error");
 if (issues.length) throw new Error(issues.map(issue => `[${issue.code}] ${issue.message}`).join("\n"));
 await session.validate();
 const final = await planRepair(plan.request, context, exec);
 if (repairFingerprint(final) !== repairFingerprint(plan)) throw new Error("Stale repair plan: preconditions changed before append.");
 if (repairFingerprint(await observeSource(String(receipt.worktree), exec)) !== repairFingerprint(source)) throw new Error("Repair holder source changed before append.");
 const planBytes = JSON.stringify(plan, null, 2);
 const planRef = `artifacts/snapshots/repair-plan-${approval.plan_sha256}.json`;
 const planPath = join(await realpath(plan.workflow.path), planRef);
 const planArtifact = { kind: "artifact", ref: planRef, sha256: createHash("sha256").update(planBytes).digest("hex"), bytes: Buffer.byteLength(planBytes), media_type: "application/json" };
 receipt.history_repair_plan_ref = planRef;
 receipt.outputs = [...receipt.outputs as Record<string, unknown>[], planArtifact];
 validateReceiptSize(receipt);
 await mkdir(join(await realpath(plan.workflow.path), "artifacts/snapshots"), { recursive: true });
 if (!await publishImmutableFile(planPath, planBytes) && await readFile(planPath, "utf8") !== planBytes) throw new Error("Repair plan artifact differs from its approved bytes.");
 await validateReceiptArtifacts(receipt, plan.workflow);
 const path = join(plan.workflow.path, "events", `${String(receipt.receipt_id)}.yaml`);
 const storagePath = join(await realpath(plan.workflow.root), relative(plan.workflow.root, path));
 if (!await publishImmutableFile(storagePath, Bun.YAML.stringify(receipt))) throw new Error("Repair receipt already exists; inspect it instead of repeating apply.");
 return relative(plan.workflow.root, path);
}

if (import.meta.main) {
 try {
  if (["--help", "-h"].includes(process.argv[2] ?? "")) {
   console.log("Usage: repair.ts plan <request.json> | apply <plan.json> <approval.json> | squash plan <request.json> | squash apply <plan.json> <approval.json>");
  } else if (process.argv[2] === "squash") {
   await runSquashRepair(process.argv.slice(3));
  } else {
   const [mode, input, approvalFile, ...extra] = process.argv.slice(2);
   if (!input || extra.length || !["plan", "apply"].includes(mode ?? "") || (mode === "apply" && !approvalFile) || (mode === "plan" && approvalFile)) throw new Error("Usage: repair.ts plan <request.json> | apply <plan.json> <approval.json> | squash plan <request.json> | squash apply <plan.json> <approval.json>");
   const exec: Exec = async (command, args, cwd) => {
    const child = Bun.spawn([command, ...args], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" } });
    const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    return { stdout: code ? `${stdout}\n${stderr}` : stdout, code };
   };
   const context = await resolveSharedContext(exec, process.cwd());
   if (!context || context.error) throw new Error(context?.error ?? "Repair requires a configured repository.");
   const data = JSON.parse(await readFile(resolve(input), "utf8"));
   if (mode === "plan") {
    const plan = await planRepair(data, context, exec);
    console.log(JSON.stringify({ ...plan, plan_sha256: repairPlanHash(plan) }, null, 2));
   } else {
    const { plan_sha256: _digest, ...plan } = data;
    const ref = await applyRepair(plan as RepairPlan, JSON.parse(await readFile(resolve(approvalFile!), "utf8")), context, exec);
    console.log(JSON.stringify({ receipt: ref }));
   }
  }
 } catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; }
}
