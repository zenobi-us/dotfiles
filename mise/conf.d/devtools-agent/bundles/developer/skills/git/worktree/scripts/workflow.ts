// Owns the shared read-only tracker adapter and receipt validator for CLI and UI.
import { lstat, realpath, stat } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveContextRecord } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { validateRelativePath } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/layout";
import type { Exec, SharedAgentContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { WorkflowEvent, WorkflowReceipt, TicketWorkflow } from "./model";
import type { InitiativeRecord, TrackerSnapshot, TicketRecord } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/model";
import { assertRecord, INITIATIVE_SCHEMA, validateInitiativeMembership } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/record-schema";
import { MIRROR_SCHEMA } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/jira-mirror";
import { inspectWorkflow } from "./inspection";
import { chronologicalReceipts, receiptEvent, receiptPhase } from "./recovery";
import { DocumentReadSession } from "./document-cache";
import type { ParsedDocument, DocumentReadProgress } from "./document-cache";
import { validateReceiptContract } from "./receipt-contract";
import { inspectReceiptDiagnostics } from "./receipt-diagnostics";
import type { ReceiptDiagnostic } from "./receipt-diagnostics";
import { linkedWorkflowRoot, repositoryIdentity, validateReceipt, validateSourcePaths, validateSourceWorktree } from "./receipt-validation";
import { relocateRepository } from "./repository-relocation";
import { validateReceiptArtifacts } from "./receipt-size";
import { provePathCorrection, repairFingerprint } from "./path-repair";
import type { PathCorrection } from "./path-repair";
import { isSquashRecoveryApproval, validateSquashRecovery } from "./squash-recovery";
import { inspectPhaseEvidence } from "./phase-evidence";

type Fields = Record<string, unknown>;
type Document = ParsedDocument;

/**
 * Strict by default. A diagnostic sink opts into partial record inventory for
 * coordination; configuration, backend, and read-race failures remain fatal.
 * A Jira blocker that is not in the mirror is a warning in both modes: it goes
 * to the sink when one is given, and the ticket keeps the blocker.
 * Local Markdown reads historical schema v1 and current schemaVersion v2
 * without upgrading files. Both contracts enforce direct-parent membership;
 * only unversioned indexes retain whole-document link discovery.
 */
export async function loadExplorerSnapshot(context: SharedAgentContext, exec: Exec, scope?: { ref: string; kind?: "ticket" | "initiative" }, diagnostics?: { ref: string; error: string }[], onProgress?: (progress: DocumentReadProgress) => void): Promise<TrackerSnapshot> {
 if (context.error) throw new Error(context.error);
 const session = new DocumentReadSession(context, exec, onProgress);
 let backend = context.routes.tickets.adapter;
 let config: Fields = {};
 let localDefinition: { file: string; root: string } | undefined;
 if (context.checkoutAvailable !== false || context.routes.alignment.store === "shared") {
  const alignment = await resolveContextRecord(context, { kind: "alignment" });
  if (!alignment.path) throw new Error("Alignment has no file-backed tracker definition.");
  const definition = join(alignment.path, "docs/agents/issue-tracker.md");
  if (!await exists(definition)) throw new Error(`Missing tracker definition: ${definition}. Configure docs/agents/issue-tracker.md before opening the explorer.`);
  await contained(alignment.path, definition);
  if (backend === "local-markdown") localDefinition = { file: definition, root: alignment.path };
  else {
   config = (await session.read(definition, alignment.path)).fields;
   backend = text(config.backend, "tracker backend");
   if (backend !== context.routes.tickets.adapter) throw new Error("Tracker backend disagrees with the resolved tickets route. Update the tracker definition or route configuration.");
  }
 }
 onProgress?.({ phase: "discover", completed: 0, total: null });
 const snapshot = backend === "local-markdown" ? await localSnapshot(context, session, localDefinition, diagnostics, onProgress)
  : backend === "github" ? await githubSnapshot(context, exec, scope)
   : backend === "jira" ? await jiraSnapshot(context, session, config, onProgress)
    : (() => { throw new Error(`Unsupported tracker backend: ${backend}`); })();
 const known = new Set(snapshot.tickets.map(ticket => ticket.id));
 const unmirrored = snapshot.backend === "jira" ? snapshot.tickets.flatMap(ticket => ticket.blockedBy.filter(id => !known.has(id)).map(blocker => ({ ticket, blocker }))) : [];
 // Relations without unmirrored Jira blockers. Cycle detection still covers every mirrored edge.
 const relations = unmirrored.length ? snapshot.tickets.map(ticket => ({ ...ticket, blockedBy: ticket.blockedBy.filter(id => known.has(id)) })) : snapshot.tickets;
 if (!diagnostics && !scope) validateRelations(relations, "ticket blocker");
 else if (diagnostics) {
  const byId = new Map<string, TicketRecord[]>();
  for (const ticket of relations) {
   const existing = byId.get(ticket.id);
   if (existing) existing.push(ticket);
   else byId.set(ticket.id, [ticket]);
  }
  for (const ticket of relations) {
   const seen = new Set<string>();
   const pending = [ticket.id];
   const reachable: TicketRecord[] = [];
   while (pending.length) {
    const id = pending.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const row of byId.get(id) ?? []) { reachable.push(row); pending.push(...row.blockedBy); }
   }
   try { validateRelations(reachable, "ticket blocker"); }
   catch (error) { diagnostics.push({ ref: ticket.ref, error: error instanceof Error ? error.message : String(error) }); }
  }
 }
 const assigned = new Set(snapshot.initiatives.flatMap(item => item.ticketIds));
 // GitHub specs and Jira epics are also tracker records. Their initiative holds them.
 if (snapshot.backend === "github" || snapshot.backend === "jira") for (const initiative of snapshot.initiatives) assigned.add(initiative.id);
 const unassigned = snapshot.tickets.filter(ticket => !assigned.has(ticket.id)).map(ticket => ticket.id);
 let groupId = "unassigned";
 while (snapshot.initiatives.some(item => item.id === groupId)) groupId = `_${groupId}`;
 const collectionRef = snapshot.backend === "local-markdown"
  ? (await resolveContextRecord(context, { kind: "tickets" })).ref
  : snapshot.backend === "jira" ? `${jiraSite(config)}/issues`
   : `https://${context.canonicalOrigin.replace(/^https?:\/\//, "").replace(/\.git$/, "")}/issues`;
 snapshot.initiatives.push({ id: groupId, title: "Ungrouped", ref: collectionRef, ticketIds: unassigned, rootTicketIds: [...unassigned], body: "Records without an assigned initiative.", group: true });
 await session.validate();
 const result = scope ? scopedSnapshot(snapshot, scope) : snapshot;
 if (!diagnostics && scope) {
  const scoped = new Set(result.tickets.map(ticket => ticket.id));
  validateRelations(relations.filter(ticket => scoped.has(ticket.id)), "ticket blocker");
 }
 for (const { ticket, blocker } of unmirrored) {
  if (!result.tickets.includes(ticket)) continue;
  diagnostics?.push({ ref: ticket.ref, error: `Blocker not in the mirror: ${blocker}. Jira issue ${ticket.id} is blocked by ${blocker}. Add blockers to mirror.closure, then run jira-mirror.ts sync.` });
 }
 return result;
}

/** Discover numbered ADRs in the resolved alignment store, not the ticket store. */
export async function loadExplorerAdrs(context: SharedAgentContext, exec: Exec): Promise<TicketRecord[]> {
 if (context.error) throw new Error(context.error);
 const alignment = await resolveContextRecord(context, { kind: "alignment" });
 if (!alignment.path || !alignment.root) throw new Error("Alignment has no file-backed ADR collection.");
 if (context.checkoutAvailable === false && alignment.store === "repository") return [];
 const session = new DocumentReadSession(context, exec);
 const directory = join(alignment.path, "docs/adr");
 const files = (await session.collect(directory, /\.md$/, alignment.root)).filter(file => dirname(file) === directory && /^\d+(?:-[^/]+)?\.md$/.test(basename(file)));
 const { documents, errors } = await session.readAll(files.map(file => ({ file, root: alignment.root! })));
 if (errors.size) throw errors.values().next().value;
 const records: TicketRecord[] = [];
 for (const file of files) {
  const id = /^(\d+)/.exec(basename(file))![1]!;
  const record = await resolveContextRecord(context, { kind: "adr", id });
  if (record.path !== file) throw new Error("ADR identity does not match its resolved alignment record.");
  const doc = documents.get(file)!;
  records.push({ id, title: doc.fields.title == null ? basename(file, ".md") : text(doc.fields.title, "ADR title"), ref: record.ref, backend: "local-markdown", documentType: "adr", fields: { ...doc.fields, record_kind: "adr" }, status: doc.fields.status == null ? "unavailable" : text(doc.fields.status, "ADR status"), blockedBy: [], body: doc.body });
 }
 await session.validate();
 return records;
}

function scopedSnapshot(snapshot: TrackerSnapshot, scope: { ref: string; kind?: "ticket" | "initiative" }): TrackerSnapshot {
 const initiative = scope.kind === "initiative" ? snapshot.initiatives.find(item => item.ref === scope.ref) : undefined;
 const selected = initiative ? initiative.ticketIds : snapshot.tickets.filter(item => item.ref === scope.ref).map(item => item.id);
 const tickets = new Map(snapshot.tickets.map(ticket => [ticket.id, ticket]));
 const included = new Set<string>();
 const visit = (id: string): void => {
  if (included.has(id)) return;
  included.add(id);
  for (const blocker of tickets.get(id)?.blockedBy ?? []) visit(blocker);
 };
 for (const id of selected) visit(id);
 return {
  backend: snapshot.backend, tickets: snapshot.tickets.filter(ticket => included.has(ticket.id)),
  initiatives: snapshot.initiatives.filter(item => initiative ? item === initiative : item.ticketIds.some(id => included.has(id))).map(item => ({ ...item, ticketIds: item.ticketIds.filter(id => included.has(id)), ...(item.rootTicketIds ? { rootTicketIds: item.rootTicketIds.filter(id => included.has(id)) } : {}) })),
 };
}

export interface WorkflowReadResult extends TicketWorkflow {
 inventory?: { envelopesValid: boolean };
 diagnostics?: ReceiptDiagnostic[];
}

/** Observation mode validates envelopes, never source objects, phase outcomes, or publication. */
export interface WorkflowReadOptions {
 mode: "coordination";
 repositoryIdentities?: Map<string, Promise<string | undefined>>;
}

/**
 * Load immutable workflow history without changing receipt fields.
 * Closed tickets can retain historical repository-worktree roots, older envelopes
 * without evidence, and null finish panes. This read-only archive requires a
 * FINISHED receipt, recorded publication/completion, an integrated merge commit,
 * and matching source commit/tree pairs. It never reports current source freshness.
 * Active workflows still require the current routes and a usable source worktree.
 * Coordination mode returns separate envelope observations and leaves
 * inspection.historyValid false; those observations do not authorize a phase.
 */
export async function loadTicketWorkflow(context: SharedAgentContext, ticket: TicketRecord, exec: Exec, options?: WorkflowReadOptions): Promise<WorkflowReadResult> {
 const session = new DocumentReadSession(context, exec);
 const result = await loadWorkflowHistory(context, ticket, exec, session, options);
 if (!options) result.inspection = await inspectWorkflow(context, ticket, result, exec);
 const archive = ["completed", "closed", "done", "resolved", "complete"].includes(ticket.status.trim().toLowerCase());
 if (!options && !archive && result.inspection!.historyValid && !result.error) {
  const source = result.inspection!.source;
  if (source.state === "available") {
   result.sourceCommit = source.commit;
   result.sourceTree = source.tree;
  } else if (result.receipts.length) {
   result.error = source.error ?? "Recorded worktree is unavailable; current source freshness cannot be established.";
  }
 }
 try { await session.validate(); }
 catch (error) {
  result.error = error instanceof Error ? error.message : String(error);
  if (result.inventory) result.inventory.envelopesValid = false;
  result.inspection!.historyValid = false;
  result.inspection!.historyError = result.error;
  delete result.recordedAttempts;
  delete result.sourceCommit;
  delete result.sourceTree;
 }
 return result;
}

async function loadWorkflowHistory(context: SharedAgentContext, ticket: TicketRecord, exec: Exec, session: DocumentReadSession, options?: WorkflowReadOptions): Promise<WorkflowReadResult> {
 const result: WorkflowReadResult = {
  ticketId: ticket.id, receipts: [], events: [], recordedAttempts: { review: 0, fix: 0 },
  inspection: { historyValid: false, source: { state: "unknown" }, ownership: "unknown", worktrees: [], commits: [], artifacts: [] },
 };
 let historyValidated = false;
 const type = ticket.documentType?.trim().toLowerCase();
 if (type && !["ticket", "issue", "task", "bug", "fix", "feature", "enhancement", "chore"].includes(type)) return result;
 const archive = ["completed", "closed", "done", "resolved", "complete"].includes(ticket.status.trim().toLowerCase());
 try {
  const workflowId = ticket.backend === "github" ? `GH-${ticket.id}` : ticket.id;
  const record = await resolveContextRecord(context, { kind: "workflow", id: workflowId });
  if (!record.path || !record.root) throw new Error("Workflow route is not file-backed.");
  if (context.checkoutAvailable === false && record.store === "repository") throw new Error("Workflow context requires a usable repository checkout.");
  const events = join(record.path, "events");
  const eventFiles = await session.collect(events, /\.(md|yaml|yml|json)$/, record.root);
  const { documents, errors: readErrors } = await session.readAll(eventFiles.map(file => ({ file, root: record.root! })));
  const repositoryIdentities = options?.repositoryIdentities ?? new Map<string, Promise<string | undefined>>();
  const retired = new Set<string>();
  for (const doc of documents.values()) {
   if (doc.fields.squash_recovery == null) continue;
   if (!isSquashRecoveryApproval(doc.fields)) throw new Error("Squash recovery requires an approved v4 operator receipt.");
   if (options) throw new Error("Squash recovery Git proof is unverified in coordination mode; inspect with repository Git access.");
   const recovery = await validateSquashRecovery(doc.fields, documents, { ...record, root: record.root }, context, session, exec);
   for (const file of recovery.targets) {
    if (retired.has(file)) throw new Error("Duplicate squash recovery target.");
    retired.add(file);
   }
  }
  const supplements = await historySupplements(documents, { root: record.root, ref: record.ref }, context, workflowId, session, exec);
  const envelopes: { ref: string; fields: Fields }[] = [];
  const validationCodes = new Map<string, string>();
  for (const file of eventFiles) {
   const ref = `${record.ref}/events/${relative(events, file).split("\\").join("/")}`;
   const event: WorkflowEvent = { id: ref, ref };
   result.events!.push(event);
   let validationCode = "invalid_receipt";
   try {
    if (readErrors.has(file)) throw readErrors.get(file);
    const doc = documents.get(file)!;
    const fields = supplements.get(file) ?? doc.fields;
    if (retired.has(file) && supplements.has(file)) throw new Error("Squash recovery cannot replace historical receipt fields through supplements.");
    envelopes.push({ ref, fields });
    event.fields = doc.fields;
    event.body = doc.body;
    validateReceiptContract(fields);
    if (fields.workflow_id !== workflowId) throw new Error("Receipt workflow_id does not match the selected ticket.");
    const identity = object(fields.ticket, "receipt ticket");
    if (String(identity.id) !== ticket.id || identity.backend !== ticket.backend || identity.ref !== ticket.ref || fields.ticket_ref !== ticket.ref) throw new Error("Receipt ticket identity or ref does not match the selected ticket.");
    const workflow = object(fields.workflow, "receipt workflow");
    validationCode = "path_inconsistency";
    const repository = text(fields.repository, "receipt repository");
    const workspacePath = validateSourcePaths(fields);
    const historicalWorktree = archive && workflow.store === "repository" && repository === workspacePath;
    const retiredSource = retired.has(file);
    const compatibleRoot = !retiredSource && await linkedWorkflowRoot(fields, record, exec, repositoryIdentities);
    for (const field of ["ref", "store", "root"] as const) {
     if (workflow[field] !== record[field] && !(field === "root" && ((retiredSource && typeof workflow.root === "string" && isAbsolute(workflow.root)) || (historicalWorktree && workflow.root === workspacePath) || compatibleRoot))) {
      if (field === "root" && typeof workflow.root === "string" && isAbsolute(workflow.root) && !await exists(workflow.root)) throw new Error("[historical_root_unavailable] Receipt workflow.root is unavailable; establish its repository identity before repairing the historical storage reference.");
      throw new Error(`Receipt workflow.${field} does not match the resolved workflow${field === "root" ? " store root (not the workflow directory)" : ""}.`);
     }
    }
    if (!isAbsolute(repository)) throw new Error("Receipt repository does not match the current repository.");
    if (resolve(repository) !== resolve(context.repositoryRoot) && !historicalWorktree && !retiredSource) {
     const [recordedIdentity, currentIdentity] = await Promise.all([repositoryIdentity(repository, exec, repositoryIdentities), repositoryIdentity(context.repositoryRoot, exec, repositoryIdentities)]);
     if (!recordedIdentity || recordedIdentity !== currentIdentity) throw new Error("Receipt repository does not match the current repository.");
    }
    validationCode = "invalid_receipt";
    const { status, outputs, createdAt, parentReceipt } = validateReceipt(fields);
    if (!options && fields.schemaVersion === "worktree-receipt/v4") {
     let evidenceRecord;
     if (fields.evidence != null) {
      const evidence = object(fields.evidence, "receipt evidence");
      const run = text(evidence.ref, "receipt evidence ref").split("/").at(-1)!;
      evidenceRecord = await resolveContextRecord(context, { kind: "evidence", workflow: workflowId, run });
      if (evidenceRecord.store !== evidence.store || evidenceRecord.ref !== evidence.ref) throw new Error("Receipt evidence differs from the resolved evidence run.");
     }
     await validateReceiptArtifacts(fields, { ...record }, evidenceRecord ? { ...evidenceRecord } : undefined);
    }
    // Historical receipts can outlive removed worktrees.
    if (!retiredSource && await exists(workspacePath)) {
     validationCode = "path_inconsistency";
     await validateSourceWorktree(fields, exec);
    }
    result.receipts.push({
     id: text(fields.receipt_id, "receipt receipt_id"), ref,
     workflowId, phase: text(fields.phase, "receipt phase"), status, parentReceipt,
     sourceCommit: hash(fields.source_commit, "receipt source_commit"), sourceTree: hash(fields.source_tree, "receipt source_tree"),
     createdAt, workspacePath, sourceBranch: text(fields.source_branch, "receipt source_branch"), baseBranch: text(fields.base_branch, "receipt base_branch"),
     sessionId: fields.session_id == null ? undefined : text(fields.session_id, "receipt session_id"),
     verdict: fields.verdict == null ? undefined : text(fields.verdict, "receipt verdict"), outputs, fields, body: doc.body,
    });
   } catch (error) {
    event.error = error instanceof Error ? error.message : String(error);
    validationCodes.set(event.ref, validationCode);
   }
  }
  result.events!.sort((left, right) => {
   const leftTime = Date.parse(String(left.fields?.created_at ?? ""));
   const rightTime = Date.parse(String(right.fields?.created_at ?? ""));
   return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0) || left.ref.localeCompare(right.ref);
  });
  result.receipts = chronologicalReceipts(result.receipts).reverse();
  const diagnostics = await inspectReceiptDiagnostics(envelopes, options ? undefined : context.repositoryRoot, options ? undefined : exec);
  if (!options) diagnostics.push(...await inspectPhaseEvidence(envelopes, { ...record }, context.repositoryRoot, exec));
  for (const event of result.events!) {
   if (event.error) diagnostics.push({ ref: event.ref, code: event.error.startsWith("[historical_root_unavailable]") ? "historical_root_unavailable" : validationCodes.get(event.ref) ?? "invalid_receipt", severity: "error", message: event.error });
   const issues = diagnostics.filter(issue => issue.ref === event.ref && issue.severity === "error");
   if (issues.length) event.error = issues.map(issue => `[${issue.code}] ${issue.message.replace(/^\[historical_root_unavailable\] /, "")}`).join("\n");
  }
  result.diagnostics = diagnostics;
  const errors = result.events!.filter(event => event.error).map(event => `${event.ref}: ${event.error}`);
  delete result.recordedAttempts;
  const byId = new Map<string, WorkflowReceipt>();
  for (const receipt of result.receipts) {
   if (byId.has(receipt.id)) continue;
   byId.set(receipt.id, receipt);
  }
  try {
   validateRelations([...byId.values()].map(item => ({ id: item.id, blockedBy: item.parentReceipt ? [item.parentReceipt] : [] })), "receipt parent");
  } catch (error) {
   const message = error instanceof Error ? error.message : String(error);
   diagnostics.push({ ref: record.ref, code: "invalid_parent_graph", severity: "error", message });
   errors.push(`[invalid_parent_graph] ${message}`);
  }
  result.recordedAttempts = {
   review: result.receipts.filter(receipt => receiptPhase(receipt) === "review" && receiptEvent(receipt) !== "operator-approval").length,
   fix: result.receipts.filter(receipt => receiptPhase(receipt) === "fix" && receiptEvent(receipt) !== "operator-approval").length,
  };
  historyValidated = true;
  if (errors.length) {
   result.error = errors.join("\n");
   result.inspection!.historyError = result.error;
   return result;
  }
  if (options?.mode === "coordination") {
   result.inventory = { envelopesValid: true };
   return result;
  }
  const newest = result.receipts[0];
  result.inspection!.historyValid = true;
  if (archive && newest) {
   if (receiptPhase(newest) === "finish" && newest.status === "FINISH_FAILED" && newest.fields.pushed === true && newest.fields.ticket_completed === true && newest.fields.worktree_removed === false) {
    const message = "The receipt records publication and ticket completion, but cleanup remains pending. Verify finish state without repeating implementation or integration.";
    diagnostics.push({ ref: newest.ref, code: "cleanup_pending", severity: "error", message });
    throw new Error(`[cleanup_pending] ${message}`);
   }
   if (receiptPhase(newest) !== "finish" || newest.status !== "FINISHED" || newest.fields.pushed !== true || newest.fields.ticket_completed !== true) throw new Error("Completed history requires a terminal FINISHED receipt with pushed and ticket_completed.");
   const mergedCommit = hash(newest.fields.merged_commit, "finish merged_commit");
   await run(exec, "git", ["-C", context.repositoryRoot, "merge-base", "--is-ancestor", mergedCommit, "HEAD"]);
   return result;
  }
 } catch (error) {
  if (!historyValidated) delete result.recordedAttempts;
  result.error = error instanceof Error ? error.message : String(error);
  if (!result.inspection!.historyValid) result.inspection!.historyError = result.error;
  delete result.sourceCommit;
  delete result.sourceTree;
 }
 return result;
}

async function historySupplements(
 documents: Map<string, Document>,
 record: { root: string; ref: string },
 context: SharedAgentContext,
 workflowId: string,
 session: DocumentReadSession,
 exec: Exec,
): Promise<Map<string, Fields>> {
 const effective = new Map<string, Fields>();
 const evidenceRoot = await resolveContextRecord(context, { kind: "evidence", workflow: workflowId, run: "history-repair" });
 for (const [holder, doc] of documents) {
  if (doc.fields.history_supplements == null) continue;
  text(doc.fields.history_repair_reason, "history repair reason");
  text(doc.fields.history_repair_authorization, "history repair authorization");
  const inputs = references(doc.fields.inputs, "history repair inputs");
  for (const value of list(doc.fields.history_supplements, "history supplements")) {
   const supplement = object(value, "history supplement");
   if (Object.keys(supplement).some(key => !["ref", "sha256", "evidence", "normalize_workflow_root", "normalize_finish_workspace", "input_refs", "relocate_repository", "path_correction"].includes(key))) throw new Error("History supplement contains an unsupported correction.");
   const ref = text(supplement.ref, "history supplement ref");
   const file = join(record.root, ref);
   const original = documents.get(file);
   if (!original || file === holder || !inputs.includes(ref)) throw new Error("History supplement must reference an earlier receipt in its inputs and current event collection.");
   if (effective.has(file)) throw new Error("Duplicate history supplement target.");
   if (!(Date.parse(String(original.fields.created_at)) < Date.parse(String(doc.fields.created_at)))) throw new Error("History supplement must follow its target.");
   const digest = session.digest(file);
   if (supplement.sha256 !== digest) throw new Error(`History supplement checksum mismatch: ${ref}`);
   let fields = { ...original.fields };
   if (supplement.relocate_repository != null) {
    fields = await relocateRepository(fields, supplement.relocate_repository, doc.fields, context.repositoryRoot, record.ref, exec);
   }
   if (supplement.path_correction != null) {
    validateReceipt(doc.fields);
    const current = doc.fields.schemaVersion === "worktree-receipt/v4";
    if ((!current && doc.fields.schema !== "worktree-receipt/v2") || doc.fields.event !== "operator-approval" || doc.fields.status !== "approved") throw new Error("Path repair requires a v2 or v4 operator-approval holder.");
    let plan: Fields;
    if (current) {
     const planRef = text(doc.fields.history_repair_plan_ref, "history repair plan ref");
     const artifact = [...list(doc.fields.inputs, "repair inputs"), ...list(doc.fields.outputs, "repair outputs")].map(value => object(value, "repair reference")).find(value => value.ref === planRef);
     const localRef = planRef.startsWith("artifacts/") ? `${record.ref}/${planRef}` : planRef;
     const path = await contained(join(record.root, record.ref, "artifacts"), join(record.root, localRef));
     plan = (await session.read(path, record.root)).fields;
     if (!artifact || session.digest(path) !== artifact.sha256) throw new Error("Path repair plan artifact checksum mismatch.");
    } else {
     plan = object(doc.fields.history_repair_plan, "history repair plan");
    }
    if (plan.schema !== "worktree-path-repair-plan/v1" || repairFingerprint(plan) !== doc.fields.history_repair_plan_sha256
     || repairFingerprint(plan.repairs) !== repairFingerprint(doc.fields.history_supplements) || !Array.isArray(plan.blockers) || plan.blockers.length) throw new Error("Path repair lacks exact unblocked plan approval.");
    if (Object.keys(supplement).some(key => !["ref", "sha256", "path_correction"].includes(key))) throw new Error("Path repair cannot include other envelope changes.");
    const correction = object(supplement.path_correction, "path correction");
    if (Object.keys(correction).some(key => !["source_path", "original_paths", "original_roots", "source", "parent", "launch_ref", "launch_sha256", "launch_source_path", "launch_source_root", "source_ref", "source_sha256", "recovery"].includes(key))) throw new Error("Path correction contains unsupported fields.");
    for (const ref of [correction.launch_ref, correction.source_ref]) if (ref && !inputs.includes(String(ref))) throw new Error("Path repair must retain launch and source evidence in inputs.");
    Object.assign(fields, await provePathCorrection(fields, correction as PathCorrection, record.root, record.ref, session, exec, false));
   }
   if (supplement.evidence != null) {
    if (fields.evidence != null) throw new Error("History supplements cannot replace existing evidence.");
    const evidence = object(supplement.evidence, "supplement evidence");
    const evidenceRef = text(evidence.ref, "supplement evidence ref");
    if (evidence.store !== evidenceRoot.store || !evidenceRoot.root || !evidenceRoot.path || isAbsolute(evidenceRef)) throw new Error("Supplement evidence must use the resolved evidence store and a relative ref.");
    await contained(dirname(evidenceRoot.path), join(evidenceRoot.root, evidenceRef));
    fields.evidence = evidence;
   }
   if (supplement.normalize_workflow_root != null) {
    if (supplement.normalize_workflow_root !== true) throw new Error("normalize_workflow_root must be true.");
    const workflow = object(fields.workflow, "historical workflow");
    if (workflow.store !== "repository" || workflow.ref !== record.ref || workflow.root !== fields.worktree || workflow.root === record.root || fields.repository !== context.repositoryRoot) throw new Error("Only a historical repository-worktree workflow root can be normalized.");
    fields.workflow = { ...workflow, root: record.root };
   }
   if (supplement.normalize_finish_workspace != null) {
    // Old parent-side finishes recorded their own checkout instead of the removed source workspace.
    if (supplement.normalize_finish_workspace !== true || fields.schema !== "worktree-receipt/v1" || fields.phase !== "finish"
     || !isAbsolute(String(fields.worktree)) || fields.worktree === fields.repository
     || fields.workspace_path !== fields.repository || fields.source_workspace_path !== fields.worktree) {
     throw new Error("Only a historical v1 finish with a recorded parent checkout and matching source_workspace_path can normalize its workspace.");
    }
    fields.workspace_path = fields.worktree;
   }
   if (supplement.input_refs != null) {
    const repairs = list(supplement.input_refs, "supplement input refs");
    if (!repairs.length) throw new Error("Supplement input refs must not be empty.");
    const patched = list(fields.inputs, "historical inputs").map(value => ({ ...object(value, "historical input") }));
    for (const value of repairs) {
     const repair = object(value, "supplement input ref");
     if (Object.keys(repair).some(key => !["index", "ref"].includes(key))) throw new Error("Input ref supplements may only supply an index and ref.");
     const index = repair.index;
     if (typeof index !== "number" || !Number.isSafeInteger(index) || index < 0 || index >= patched.length) throw new Error("Supplement input index is out of range.");
     const input = patched[index]!;
     if ("ref" in input) throw new Error("Input ref supplements cannot replace an existing ref.");
     text(input.kind, "historical input kind");
     const inputRef = text(repair.ref, "supplement input ref");
     if (isAbsolute(inputRef) || !inputs.includes(inputRef)) throw new Error("Supplement input refs must be relative artifacts listed in the repair inputs.");
     const artifact = await contained(join(record.root, record.ref, "artifacts"), join(record.root, inputRef));
     if (!(await stat(artifact)).isFile()) throw new Error("Supplement input ref must identify an existing workflow artifact file.");
     input.ref = inputRef;
    }
    fields.inputs = patched;
   }
   if (supplement.evidence == null && supplement.normalize_workflow_root == null && supplement.normalize_finish_workspace == null && supplement.input_refs == null && supplement.relocate_repository == null && supplement.path_correction == null) throw new Error("History supplement has no envelope repair.");
   effective.set(file, fields);
  }
 }
 return effective;
}

async function localSnapshot(context: SharedAgentContext, session: DocumentReadSession, definition?: { file: string; root: string }, diagnostics?: { ref: string; error: string }[], onProgress?: (progress: DocumentReadProgress) => void): Promise<TrackerSnapshot> {
 const ticketsRecord = await resolveContextRecord(context, { kind: "tickets" });
 const initiativesRecord = await resolveContextRecord(context, { kind: "initiatives" });
 if (!ticketsRecord.path || !ticketsRecord.root || !initiativesRecord.path || !initiativesRecord.root || !["markdown", "local-markdown"].includes(initiativesRecord.adapter)) throw new Error("Local Markdown requires file-backed ticket and initiative routes.");
 const ticketFiles = context.checkoutAvailable === false && ticketsRecord.store === "repository" ? [] : await session.collect(ticketsRecord.path, /\.md$/, ticketsRecord.root);
 const initiativeFiles = context.checkoutAvailable === false && initiativesRecord.store === "repository" ? [] : await session.collect(initiativesRecord.path, /\.md$/, initiativesRecord.root);
 const { documents, errors } = await session.readAll([...(definition ? [definition] : []), ...ticketFiles.map(file => ({ file, root: ticketsRecord.root! })), ...initiativeFiles.filter(file => relative(initiativesRecord.path!, file).split(/[\\/]/).length === 2 && file.endsWith("/index.md")).map(file => ({ file, root: initiativesRecord.root! }))]);
 onProgress?.({ phase: "records", completed: 0, total: null });
 if (!diagnostics && errors.size) throw errors.values().next().value;
 if (definition && errors.has(definition.file)) throw errors.get(definition.file);
 if (definition && text(documents.get(definition.file)!.fields.backend, "tracker backend") !== context.routes.tickets.adapter) throw new Error("Tracker backend disagrees with the resolved tickets route. Update the tracker definition or route configuration.");
 const tickets: TicketRecord[] = [];
 const paths = new Map<string, string>();
 const parents = new Map<string, string>();
 for (const file of ticketFiles) {
  const ref = `${ticketsRecord.ref}/${relative(ticketsRecord.path, file).split("\\").join("/")}`;
  try {
   if (errors.has(file)) throw errors.get(file);
   const doc = documents.get(file)!;
   assertRecord(doc.fields, "ticket", { allowLegacy: true, expectedId: basename(file, ".md") });
   const id = scalar(doc.fields.id, "ticket id");
   const documentType = doc.fields.type == null ? undefined : text(doc.fields.type, "ticket type");
   const parent = doc.fields.parent == null ? undefined : scalar(doc.fields.parent, "ticket parent");
   const ticket: TicketRecord = { id, title: text(doc.fields.title, "ticket title"), documentType, fields: doc.fields, ref, backend: "local-markdown", status: doc.fields.work_status == null ? doc.fields.status == null ? "unavailable" : text(doc.fields.status, "record status") : text(doc.fields.work_status, "ticket work_status"), blockedBy: list(doc.fields.blocked_by ?? [], "ticket blocked_by").map(value => scalar(value, "ticket blocker")), body: doc.body };
   paths.set(session.actual(file), id);
   if (parent) parents.set(id, parent);
   tickets.push(ticket);
  } catch (error) {
   const message = `Unreadable record ${file}: ${error instanceof Error ? error.message : String(error)}`;
   if (!diagnostics) throw new Error(message);
   diagnostics.push({ ref, error: message });
  }
 }
 const initiatives: InitiativeRecord[] = [];
 for (const file of initiativeFiles) {
  if (relative(initiativesRecord.path, file).split(/[\\/]/).length !== 2 || !file.endsWith("/index.md")) continue;
  const id = dirname(relative(initiativesRecord.path, file));
  const ref = `${initiativesRecord.ref}/${id}/index.md`;
  try {
   if (errors.has(file)) throw errors.get(file);
   const doc = documents.get(file)!;
   assertRecord(doc.fields, "initiative", { allowLegacy: true, expectedId: id });
   const ticketIds: string[] = [];
   for (const rawLink of doc.links) {
    const url = text(object(rawLink, "initiative link").url, "initiative link URL");
    if (url.startsWith("#") || url.startsWith("//") || (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(url) && !url.startsWith("file:"))) continue;
    const target = url.startsWith("file:") ? fileURLToPath(new URL(url)) : resolve(dirname(file), decodeURIComponent(url.split(/[?#]/, 1)[0]!));
    if (context.checkoutAvailable === false && ticketsRecord.store === "repository") continue;
    if (!within(ticketsRecord.path, target) || !target.endsWith(".md")) continue;
    try {
     await contained(ticketsRecord.path, target);
     const linkedId = paths.get(await realpath(target));
     if (!linkedId) throw new Error("Initiative links to a missing or unknown ticket.");
     ticketIds.push(linkedId);
    } catch (error) {
     if (!diagnostics) throw error;
     diagnostics.push({ ref, error: `${target}: ${error instanceof Error ? error.message : String(error)}` });
    }
   }
   if (doc.fields.schema === "tracker-initiative/v1" || doc.fields.schemaVersion === INITIATIVE_SCHEMA) {
    const errors = validateInitiativeMembership(id, ticketIds, tickets.map(ticket => ({ id: ticket.id, parent: parents.get(ticket.id) })));
    if (errors.length) {
     if (!diagnostics) throw new Error(errors.join(" "));
     diagnostics.push({ ref, error: errors.join(" ") });
    }
   }
   initiatives.push({ id, title: doc.fields.title == null ? id : text(doc.fields.title, "initiative title"), ref, ticketIds: [...new Set(ticketIds)], rootTicketIds: [...new Set(ticketIds)], body: doc.body, ...(typeof doc.fields.phase === "string" && doc.fields.phase.trim() ? { phase: doc.fields.phase } : {}) });
  } catch (error) {
   if (!diagnostics) throw error;
   diagnostics.push({ ref, error: error instanceof Error ? error.message : String(error) });
  }
 }
 try { validateRelations([...parents].map(([id, parent]) => ({ id, blockedBy: parents.has(parent) ? [parent] : [] })), "ticket hierarchy"); }
 catch (error) {
  if (!diagnostics) throw error;
  diagnostics.push({ ref: ticketsRecord.ref, error: error instanceof Error ? error.message : String(error) });
 }
 for (const [id, parent] of parents) {
  if (context.checkoutAvailable === false && initiativesRecord.store === "repository" && !tickets.some(ticket => ticket.id === parent)) continue;
  if (!tickets.some(ticket => ticket.id === parent) && !initiatives.some(item => item.id === parent)) {
   const error = `Record ${id} refers to missing parent ${parent}.`;
   if (!diagnostics) throw new Error(error);
   diagnostics.push({ ref: tickets.find(ticket => ticket.id === id)!.ref, error });
   continue;
  }
  let current: string | undefined = parent;
  const seen = new Set<string>();
  while (current && !seen.has(current)) {
   seen.add(current);
   for (const initiative of initiatives) if (initiative.id === current || initiative.ticketIds.includes(current)) initiative.ticketIds = [...new Set([...initiative.ticketIds, id])];
   current = parents.get(current);
  }
 }
 return { backend: "local-markdown", tickets, initiatives };
}

async function githubSnapshot(context: SharedAgentContext, exec: Exec, scope?: { ref: string; kind?: "ticket" | "initiative" }): Promise<TrackerSnapshot> {
 const match = /^github\.com\/([^/\s]+)\/([^/\s]+)$/.exec(context.canonicalOrigin.replace(/^https?:\/\//, "").replace(/\.git$/, ""));
 if (!match) throw new Error("GitHub backend requires a github.com OWNER/REPO canonical origin.");
 const repository = `${match[1]}/${match[2]}`;
 const base = `https://github.com/${repository}/issues/`;
 const selectedId = scope?.ref.startsWith(base) ? scope.ref.slice(base.length) : undefined;
 if (scope && (!selectedId || !/^[1-9]\d*$/.test(selectedId))) throw new Error(`GitHub record reference must be ${base}<NUMBER>.`);
 const descendants = new Set<string>(scope?.kind === "initiative" && selectedId ? [selectedId] : []);
 const tickets = new Map<string, TicketRecord>();
 const initiatives = new Map<string, InitiativeRecord>();
 const parents = new Map<string, string>();
 const childrenById = new Map<string, string[]>();
 const pending = scope ? [selectedId!] : (await pages(exec, `repos/${repository}/issues?state=all&per_page=100`)).filter(value => !object(value, "GitHub issue").pull_request).map(value => issueNumber(object(value, "GitHub issue").number));
 while (pending.length) {
  const id = pending.shift()!;
  const existing = tickets.get(id);
  const expandChildren = !scope || descendants.has(id);
  if (existing && (!expandChildren || childrenById.has(id))) continue;
  const related = async (endpoint: string): Promise<string[]> => (await pages(exec, `repos/${repository}/issues/${id}/${endpoint}?per_page=100`)).map(value => {
   const relation = object(value, "GitHub issue relationship");
   const number = issueNumber(relation.number);
   if (relation.html_url !== `${base}${number}`) throw new Error("GitHub relationship refers to an unsupported cross-repository or noncanonical issue.");
   return number;
  });
  const blockedBy = existing?.blockedBy ?? await related("dependencies/blocked_by");
  const children = expandChildren ? childrenById.get(id) ?? await related("sub_issues") : [];
  if (expandChildren) childrenById.set(id, children);
  if (scope && descendants.has(id)) for (const child of children) descendants.add(child);
  if (existing) {
   const initiative = initiatives.get(id);
   if (initiative) { initiative.rootTicketIds = children; initiative.ticketIds = [...children]; }
   pending.push(...children);
   continue;
  }
  const issue = object(JSON.parse(await run(exec, "gh", ["issue", "view", id, "--repo", repository, "--json", "number,title,body,state,labels,issueType,parent"])), "GitHub issue");
  if (issueNumber(issue.number) !== id) throw new Error("GitHub returned a different issue identity.");
  const title = text(issue.title, "GitHub issue title");
  const body = string(issue.body, "GitHub issue body");
  const labels = list(issue.labels, "GitHub labels").map(value => text(object(value, "GitHub label").name, "GitHub label name"));
  const type = issue.issueType == null ? undefined : text(object(issue.issueType, "GitHub issue type").name, "GitHub issue type name");
  tickets.set(id, { id, title, documentType: type, fields: { labels }, ref: `${base}${id}`, backend: "github", status: text(issue.state, "GitHub issue state"), blockedBy, body });
  if (labels.includes("wayfinder:map") || type?.toLowerCase() === "spec") initiatives.set(id, { id, title, ref: `${base}${id}`, ticketIds: [...children], rootTicketIds: children, body });
  if (issue.parent != null) {
   const parent = object(issue.parent, "GitHub parent");
   const parentId = issueNumber(parent.number);
   if (parent.url !== undefined && parent.url !== `${base}${parentId}`) throw new Error("GitHub parent belongs to another repository.");
   parents.set(id, parentId);
   pending.push(parentId);
  }
  pending.push(...blockedBy, ...children);
 }
 validateRelations([...tickets.keys()].map(id => ({ id, blockedBy: parents.has(id) ? [parents.get(id)!] : [] })), "GitHub parent");
 for (const ticket of tickets.values()) {
  let parent = parents.get(ticket.id);
  while (parent) {
   const initiative = initiatives.get(parent);
   if (initiative && !initiative.ticketIds.includes(ticket.id)) initiative.ticketIds.push(ticket.id);
   parent = parents.get(parent);
  }
 }
 return { backend: "github", tickets: [...tickets.values()], initiatives: [...initiatives.values()] };
}

/**
 * Read the Jira mirror that `jira-mirror.ts sync` writes: one `<KEY>.md` file for each issue.
 * Epics become initiatives. `parent` gives membership, and `blocked_by` gives ticket edges.
 */
async function jiraSnapshot(context: SharedAgentContext, session: DocumentReadSession, config: Fields, onProgress?: (progress: DocumentReadProgress) => void): Promise<TrackerSnapshot> {
 const site = jiraSite(config);
 if (config.mirror == null) throw new Error("docs/agents/issue-tracker.md has no mirror block. Add mirror.root and mirror.queries, then run jira-mirror.ts sync.");
 const alignment = await resolveContextRecord(context, { kind: "alignment" });
 if (!alignment.root) throw new Error("Alignment has no file-backed store for the Jira mirror.");
 const mirrorRoot = join(alignment.root, validateRelativePath(object(config.mirror, "Jira mirror").root, "mirror.root"));
 const files = (await session.collect(mirrorRoot, /\.md$/, alignment.root)).filter(file => dirname(file) === mirrorRoot);
 if (!files.length) throw new Error(`Jira mirror ${mirrorRoot} has no issue files. Run jira-mirror.ts sync --repository ${context.repositoryRoot} to fill it.`);
 const { documents, errors } = await session.readAll(files.map(file => ({ file, root: alignment.root! })));
 onProgress?.({ phase: "records", completed: 0, total: null });
 if (errors.size) throw errors.values().next().value;
 const tickets: TicketRecord[] = [];
 const parents = new Map<string, string>();
 const epics: InitiativeRecord[] = [];
 for (const file of files) {
  const doc = documents.get(file)!;
  const label = `Jira mirror file ${basename(file)}`;
  if (doc.fields.schema !== MIRROR_SCHEMA) throw new Error(`${label} schema ${String(doc.fields.schema)} is not ${MIRROR_SCHEMA}. Run jira-mirror.ts sync with the same version of these scripts.`);
  const id = text(doc.fields.id, `${label} id`);
  if (`${id}.md` !== basename(file)) throw new Error(`${label} id ${id} does not match its file name ${basename(file)}.`);
  const ref = `${site}/browse/${id}`;
  if (doc.fields.ref !== ref) throw new Error(`${label} ref must be ${ref}.`);
  const title = text(doc.fields.title, `${label} title`);
  const issueType = text(doc.fields.type, `${label} type`);
  const statusName = text(doc.fields.status, `${label} status`);
  const status = jiraStatus({ name: statusName, statusCategory: { key: text(doc.fields.status_category, `${label} status_category`) } }, `${label} status`);
  // `jira-mirror.ts sync --full` writes `mirror_status: stale` for a key that no query returns.
  if (doc.fields.mirror_status != null && doc.fields.mirror_status !== "stale") throw new Error(`${label} mirror_status ${String(doc.fields.mirror_status)} is not stale. Remove the field or run jira-mirror.ts sync.`);
  const parent = doc.fields.parent == null ? undefined : text(doc.fields.parent, `${label} parent`);
  if (parent) parents.set(id, parent);
  const epic = issueType.toLowerCase() === "epic";
  tickets.push({
   id, title, ref, backend: "jira", documentType: epic ? "epic" : "issue", status: status.state, body: doc.body,
   blockedBy: list(doc.fields.blocked_by ?? [], `${label} blocked_by`).map(value => text(value, `${label} blocker`)),
   fields: { issueType, status: statusName, ...(parent ? { parent } : {}), ...(doc.fields.mirror_status === "stale" ? { stale: true } : {}), ...(doc.fields.synced_at == null ? {} : { synced_at: doc.fields.synced_at }) },
  });
  if (epic) epics.push({ id, title, ref, ticketIds: [], rootTicketIds: [], body: doc.body });
 }
 // A parent outside the mirror leaves its child in "Ungrouped".
 validateRelations([...parents].map(([id, parent]) => ({ id, blockedBy: parents.has(parent) ? [parent] : [] })), "Jira parent");
 const byId = new Map(epics.map(epic => [epic.id, epic]));
 for (const ticket of tickets) {
  byId.get(parents.get(ticket.id) ?? "")?.rootTicketIds!.push(ticket.id);
  for (let current = parents.get(ticket.id); current; current = parents.get(current)) byId.get(current)?.ticketIds.push(ticket.id);
 }
 return { backend: "jira", tickets, initiatives: epics };
}

function jiraStatus(value: unknown, label: string): { name: string; state: string } {
 const status = object(value, label);
 const name = text(status.name, `${label} name`);
 const category = text(object(status.statusCategory, `${label} category`).key, `${label} category key`);
 const state = { new: "todo", indeterminate: "in_progress", done: "done" }[category];
 if (!state) throw new Error(`${label} category ${category} is not new, indeterminate or done.`);
 return { name, state };
}

function jiraSite(config: Fields): string {
 const site = text(config.site, "Jira tracker site").replace(/\/+$/, "");
 if (!/^https:\/\/[^/\s]+$/.test(site)) throw new Error("Jira tracker site must be an https origin such as https://example.atlassian.net.");
 return site;
}

async function pages(exec: Exec, endpoint: string): Promise<unknown[]> {
 const result = JSON.parse(await run(exec, "gh", ["api", "--paginate", "--slurp", endpoint]));
 return list(result, "GitHub pages").flatMap(page => list(page, "GitHub page; pagination must return complete arrays"));
}

function validateRelations(rows: { id: string; blockedBy: string[] }[], label: string): void {
 const byId = new Map<string, { id: string; blockedBy: string[] }>();
 for (const row of rows) {
  if (byId.has(row.id)) throw new Error(`Duplicate ${label} ID: ${row.id}`);
  byId.set(row.id, row);
 }
 const path: string[] = [];
 const done = new Set<string>();
 const visit = (id: string): void => {
  const start = path.indexOf(id);
  if (start >= 0) throw new Error(`Cycle in ${label} graph: ${[...path.slice(start), id].join(" -> ")}`);
  if (done.has(id)) return;
  const row = byId.get(id);
  if (!row) throw new Error(`Missing ${label}: ${id}`);
  path.push(id);
  for (const blocker of row.blockedBy) visit(blocker);
  path.pop();
  done.add(id);
 };
 for (const row of rows) visit(row.id);
}


async function exists(path: string): Promise<boolean> {
 try {
  await stat(path);
  return true;
 } catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  try {
   if ((await lstat(path)).isSymbolicLink()) throw new Error("Record path contains a dangling symlink.");
  } catch (linkError) {
   if ((linkError as NodeJS.ErrnoException).code !== "ENOENT") throw linkError;
  }
  return false;
 }
}
function within(root: string, target: string): boolean {
 const path = relative(resolve(root), resolve(target));
 return path === "" || (path !== ".." && !path.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) && !isAbsolute(path));
}
async function contained(root: string, target: string): Promise<string> {
 if (!within(root, target)) throw new Error("Record path escapes its configured store.");
 const actual = await realpath(target);
 if (!within(await realpath(root), actual)) throw new Error("Record symlink escapes its configured store.");
 return actual;
}
async function run(exec: Exec, command: string, args: string[]): Promise<string> {
 const result = await exec(command, args);
 if (result.code !== 0) throw new Error(`${command} failed (exit ${result.code}): ${result.stdout}`);
 return result.stdout;
}
function object(value: unknown, label: string): Fields {
 if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object.`);
 return value as Fields;
}
function list(value: unknown, label: string): unknown[] {
 if (!Array.isArray(value)) throw new Error(`${label} must be a list.`);
 return value;
}
function string(value: unknown, label: string): string {
 if (typeof value !== "string") throw new Error(`${label} must be a string.`);
 return value;
}
function text(value: unknown, label: string): string {
 const result = string(value, label).trim();
 if (!result) throw new Error(`${label} must not be empty.`);
 return result;
}
function scalar(value: unknown, label: string): string {
 return typeof value === "number" && Number.isFinite(value) ? String(value) : text(value, label);
}
function issueNumber(value: unknown): string {
 const id = scalar(value, "GitHub issue number");
 if (!/^[1-9]\d*$/.test(id)) throw new Error("GitHub issue number must be a positive integer.");
 return id;
}
function hash(value: unknown, label: string): string {
 const result = text(value, label);
 if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(result)) throw new Error(`${label} must be a full Git object ID.`);
 return result;
}
function references(value: unknown, label: string): string[] {
 return list(value, label).map(item => {
  const fields = object(item, label);
  text(fields.kind, `${label} kind`);
  return text(fields.ref, `${label} ref`);
 });
}

