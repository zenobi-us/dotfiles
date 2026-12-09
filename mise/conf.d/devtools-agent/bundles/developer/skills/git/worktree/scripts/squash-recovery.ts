import { createHash } from "node:crypto";
import { lstat, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { Exec, SharedAgentContext } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { resolveContextRecord } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import type { DocumentReadSession, ParsedDocument } from "./document-cache";
import { observeSource, repairFingerprint } from "./path-repair";
import { validateReceipt, validateSourceWorktree } from "./receipt-validation";
import { inspectReceiptDiagnostics, receiptParentIssues } from "./receipt-diagnostics";
import { validateReceiptArtifacts } from "./receipt-size";

export type Fields = Record<string, unknown>;
export type SquashRecoveryRequest = {
 schemaVersion: "worktree-squash-recovery-request/v1";
 liveness: { ownership: "inactive"; observed_at: string; operator: string; evidence: string };
 ticket_ref: string; targets: string[]; source_commit: string; integration_commit: string;
 target_branch: string; continuation_worktree: string; merge_base?: string;
};
type Digest = { ref: string; sha256: string };
type EncodedBytes = { encoding: "base64"; content: string; sha256: string; bytes: number };
export type SquashRecoveryPlan = {
 schemaVersion: "worktree-squash-recovery-plan/v1"; request: SquashRecoveryRequest;
 workflow: { root: string; ref: string; path: string; store: string };
 inventory: Digest[]; targets: Digest[]; tip: string;
 source: { commit: string; tree: string };
 integration: { commit: string; tree: string; target_commit: string; target_tree: string; base_parent: string; merge_base: string; expected_tree: string;
  merge_result: { exit_code: 0 | 1; output: EncodedBytes }; difference: EncodedBytes };
 continuation: { worktree: string; branch: string; base_branch: string; commit: string; tree: string };
 coordination: { sha256: string; ownership: string; reservation_refs: string[]; blockers: string[] };
 blockers: string[];
};

export function isSquashRecoveryApproval(fields: Fields): boolean {
 return fields.schemaVersion === "worktree-receipt/v4" && fields.event === "operator-approval" && fields.status === "approved"
  && fields.squash_recovery !== null && typeof fields.squash_recovery === "object" && !Array.isArray(fields.squash_recovery);
}

export async function validateSquashRecovery(holder: Fields, documents: Map<string, ParsedDocument>, record: { root: string; ref: string; path?: string; store?: string }, context: SharedAgentContext, session: DocumentReadSession, exec: Exec): Promise<{ targets: string[]; plan: SquashRecoveryPlan }> {
 if (!isSquashRecoveryApproval(holder) || "schema" in holder || holder.history_supplements != null || holder.source_transition != null || holder.squash_continuation != null) throw new Error("Squash recovery requires a standalone v4 approved operator receipt.");
 validateReceipt(holder);
 text(holder.history_repair_authorization, "Squash recovery authorization");
 const recovery = object(holder.squash_recovery);
 if (Object.keys(recovery).some(key => !["plan_ref", "plan_sha256", "difference_sha256"].includes(key))) throw new Error("Squash recovery contains unsupported approval fields.");
 const ref = text(recovery.plan_ref, "Squash recovery plan reference");
 const local = ref.startsWith("artifacts/") ? ref : ref.startsWith(record.ref + "/artifacts/") ? ref.slice(record.ref.length + 1) : "";
 if (!local) throw new Error("Squash recovery plan must be a workflow artifact.");
 const path = eventPath(join(record.root, record.ref), local);
 const artifact = [...array(holder.inputs), ...array(holder.outputs)].map(object).filter(item => item.ref === ref);
 if (artifact.length !== 1 || artifact[0]!.kind !== "artifact" || artifact[0]!.media_type !== "application/json") throw new Error("Squash recovery requires one checksum-bound JSON plan artifact.");
 const workflow = { ...record, path: record.path ?? join(record.root, record.ref) };
 await validateReceiptArtifacts(holder, workflow);
 const plan = (await session.read(path, record.root)).fields as unknown as SquashRecoveryPlan;
 if (session.digest(path) !== artifact[0]!.sha256 || squashPlanHash(plan) !== recovery.plan_sha256) throw new Error("Squash recovery plan checksum or approval fingerprint differs.");
 if (plan.schemaVersion !== "worktree-squash-recovery-plan/v1" || !Array.isArray(plan.blockers) || plan.blockers.length) throw new Error("Squash recovery requires an unblocked supported plan.");
 if (Object.keys(plan).some(key => !["schemaVersion", "request", "workflow", "inventory", "targets", "tip", "source", "integration", "continuation", "coordination", "blockers"].includes(key))) throw new Error("Squash recovery plan contains unsupported fields.");
 const shapes: [unknown, string[]][] = [
  [plan.workflow, ["root", "ref", "path", "store"]],
  [plan.source, ["commit", "tree"]],
  [plan.integration, ["commit", "tree", "target_commit", "target_tree", "base_parent", "merge_base", "expected_tree", "merge_result", "difference"]],
  [plan.integration.merge_result, ["exit_code", "output"]],
  [plan.integration.merge_result.output, ["encoding", "content", "sha256", "bytes"]],
  [plan.integration.difference, ["encoding", "content", "sha256", "bytes"]],
  [plan.continuation, ["worktree", "branch", "base_branch", "commit", "tree"]],
  [plan.coordination, ["sha256", "ownership", "reservation_refs", "blockers"]],
 ];
 for (const [value, keys] of shapes) if (Object.keys(object(value)).some(key => !keys.includes(key))) throw new Error("Squash recovery proof contains unsupported fields.");
 for (const item of [...plan.inventory, ...plan.targets]) if (Object.keys(object(item)).some(key => !["ref", "sha256"].includes(key)) || typeof item.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(item.sha256)) throw new Error("Squash inventory entries require exact references and SHA-256 checksums.");
 validateRequest(plan.request);
 if (recovery.difference_sha256 !== plan.integration.difference.sha256) throw new Error("Squash recovery lacks explicit approval of its exact integration difference.");
 const attestationAge = Date.parse(String(holder.created_at)) - Date.parse(plan.request.liveness.observed_at);
 if (attestationAge < 0 || attestationAge > 10 * 60 * 1000) throw new Error("Squash approval did not retain a current liveness attestation.");
 if (!plan.coordination || !["unknown", "inactive"].includes(plan.coordination.ownership) || !Array.isArray(plan.coordination.reservation_refs) || !Array.isArray(plan.coordination.blockers) || plan.coordination.reservation_refs.length || plan.coordination.blockers.length || !/^[a-f0-9]{64}$/.test(plan.coordination.sha256)) throw new Error("Squash recovery has unresolved ownership or reservation evidence.");
 if (plan.workflow.root !== record.root || plan.workflow.ref !== record.ref || plan.workflow.path !== workflow.path || plan.workflow.store !== record.store) throw new Error("Squash recovery workflow route differs.");
 const identity = object(holder.workflow);
 if (identity.root !== record.root || identity.ref !== record.ref || identity.store !== record.store || holder.ticket_ref !== plan.request.ticket_ref) throw new Error("Squash recovery holder identity differs.");
 const source = plan.continuation;
 if (holder.worktree !== source.worktree || holder.workspace_path !== source.worktree || holder.source_branch !== source.branch || holder.base_branch !== source.base_branch || holder.source_commit !== source.commit || holder.source_tree !== source.tree) throw new Error("Squash recovery holder must identify the exact approved continuation.");
 const approved = new Map<string, ParsedDocument>();
 const seen = new Set<string>();
 for (const item of plan.inventory) {
  const file = eventPath(record.root, item.ref);
  if (!item.ref.startsWith(record.ref + "/events/") || seen.has(file) || !documents.has(file) || session.digest(file) !== item.sha256) throw new Error("Squash recovery inventory changed or contains duplicate events.");
  seen.add(file); approved.set(file, documents.get(file)!);
 }
 const targets = await validateSquashHistory(plan, approved, context, session, exec);
 for (const [file, doc] of documents) {
  if (doc.fields.receipt_id !== holder.receipt_id && !approved.has(file) && Date.parse(String(doc.fields.created_at)) <= Date.parse(String(holder.created_at))) throw new Error("Squash recovery omits a historical event from its approved inventory.");
 }
 const tip = [...approved.values()].find(doc => doc.fields.receipt_id === plan.tip)?.fields;
 if (!tip || holder.parent_receipt !== plan.tip || Date.parse(String(holder.created_at)) <= Date.parse(String(tip.created_at))) throw new Error("Squash recovery holder must follow the approved unique history tip.");
 if (holder.workflow_id !== tip.workflow_id || repairFingerprint(holder.ticket) !== repairFingerprint(tip.ticket)) throw new Error("Squash recovery holder ticket differs from its historical parent.");
 if ([...approved.values()].some(doc => doc.fields.receipt_id === holder.receipt_id)) throw new Error("Squash recovery holder duplicates a historical receipt ID.");
 const parentIssues = receiptParentIssues(holder, tip).filter(issue => issue.severity === "error");
 if (parentIssues.length) throw new Error(parentIssues.map(issue => `[${issue.code}] ${issue.message}`).join("\n"));
 for (const target of plan.targets) if (!array(holder.inputs).some(value => object(value).kind === "receipt" && object(value).ref === target.ref)) throw new Error("Squash recovery inputs omit a historical target.");
 const all = [...documents.values()].map(doc => doc.fields);
 const sameId = all.filter(row => row.receipt_id === holder.receipt_id);
 if (sameId.length > 1 || sameId.length === 1 && repairFingerprint(sameId[0]) !== repairFingerprint(holder)) throw new Error("Squash approval holder ID is duplicated or inconsistent.");
 if (!sameId.length) all.push(holder);
 const allIds = new Map(all.map(row => [row.receipt_id, row]));
 const approvedIds = new Set([...approved.values()].map(doc => doc.fields.receipt_id));
 if (allIds.size !== all.length) throw new Error("Squash history contains duplicate receipt IDs.");
 for (const row of all) {
  if (row === holder || row.receipt_id === holder.receipt_id || approvedIds.has(row.receipt_id)) continue;
  validateReceipt(row);
  let child = row; const visited = new Set<unknown>();
  while (child.receipt_id !== holder.receipt_id) {
   if (visited.has(child.receipt_id)) throw new Error("Squash continuation graph contains a cycle.");
   visited.add(child.receipt_id);
   const parent = allIds.get(child.parent_receipt);
   if (!parent || Date.parse(String(parent.created_at)) >= Date.parse(String(child.created_at))) throw new Error("Squash continuation must descend from its approval with valid chronology.");
   child = parent;
  }
 }
 await validateSquashMapping(plan, context, exec, false);
 return { targets, plan };
}

export function squashPlanHash(plan: SquashRecoveryPlan): string { return repairFingerprint(plan); }

export async function captureSquashMapping(request: SquashRecoveryRequest, context: SharedAgentContext, exec: Exec): Promise<Pick<SquashRecoveryPlan, "source" | "integration" | "continuation">> {
 oid(request.source_commit); oid(request.integration_commit);
 validateRequest(request);
 await git(context.repositoryRoot, ["check-ref-format", "--branch", text(request.target_branch, "Target branch")], exec);
 const source = { commit: request.source_commit, tree: await git(context.repositoryRoot, ["rev-parse", "--verify", `${request.source_commit}^{tree}`], exec) };
 const commit = request.integration_commit;
 const tree = await git(context.repositoryRoot, ["rev-parse", "--verify", `${commit}^{tree}`], exec);
 const parents = (await git(context.repositoryRoot, ["rev-list", "--parents", "-n", "1", commit], exec)).split(" ");
 if (parents.length !== 2) throw new Error("Squash integration must have exactly one parent.");
 const base_parent = parents[1]!;
 const bases = (await git(context.repositoryRoot, ["merge-base", "--all", base_parent, source.commit], exec)).split("\n");
 const merge_base = request.merge_base ?? (bases.length === 1 ? bases[0]! : "");
 oid(merge_base);
 if (!bases.includes(merge_base)) throw new Error("Explicit merge base must identify an actual merge base of the historical source and squash parent.");
 const merge_result = await mergeProof(context.repositoryRoot, merge_base, base_parent, source.commit, exec);
 const expected_tree = Buffer.from(merge_result.output.content, "base64").toString("utf8").split("\n")[0]!;
 oid(expected_tree);
 const difference = await differenceProof(context.repositoryRoot, expected_tree, tree, exec);
 const target_commit = await git(context.repositoryRoot, ["rev-parse", "--verify", `refs/heads/${request.target_branch}^{commit}`], exec);
 const target_tree = await git(context.repositoryRoot, ["rev-parse", "--verify", `${target_commit}^{tree}`], exec);
 const observed = await observeSource(request.continuation_worktree, exec);
 const continuation = { worktree: observed.root, branch: observed.branch, base_branch: request.target_branch, commit: observed.commit, tree: observed.tree };
 const mapping = { source, integration: { commit, tree, target_commit, target_tree, base_parent, merge_base, expected_tree, merge_result, difference }, continuation };
 await validateSquashMapping({ ...mapping, request } as SquashRecoveryPlan, context, exec, true);
 return mapping;
}

export async function validateSquashMapping(plan: SquashRecoveryPlan, context: SharedAgentContext, exec: Exec, live: boolean): Promise<void> {
 const { source, integration, continuation, request } = plan;
 if (live) validateLiveAttestation(request);
 if (source.commit !== request.source_commit || integration.commit !== request.integration_commit || continuation.base_branch !== request.target_branch || continuation.worktree !== request.continuation_worktree) throw new Error("Squash mapping differs from its request.");
 for (const row of [source, integration, continuation]) {
  oid(row.commit); oid(row.tree);
  if (await git(context.repositoryRoot, ["rev-parse", "--verify", `${row.commit}^{tree}`], exec) !== row.tree) throw new Error("Squash proof commit and tree differ.");
 }
 oid(integration.base_parent); oid(integration.merge_base); oid(integration.expected_tree);
 if (await git(context.repositoryRoot, ["rev-list", "--parents", "-n", "1", integration.commit], exec) !== `${integration.commit} ${integration.base_parent}`) throw new Error("Squash integration parent differs.");
 const bases = (await git(context.repositoryRoot, ["merge-base", "--all", integration.base_parent, source.commit], exec)).split("\n");
 if (!bases.includes(integration.merge_base) || request.merge_base != null && request.merge_base !== integration.merge_base) throw new Error("Squash merge base differs.");
 const merge = await mergeProof(context.repositoryRoot, integration.merge_base, integration.base_parent, source.commit, exec);
 const expected = Buffer.from(merge.output.content, "base64").toString("utf8").split("\n")[0];
 if (expected !== integration.expected_tree || repairFingerprint(merge) !== repairFingerprint(integration.merge_result) || repairFingerprint(await differenceProof(context.repositoryRoot, integration.expected_tree, integration.tree, exec)) !== repairFingerprint(integration.difference)) throw new Error("Squash integration difference or conflict proof changed.");
 await git(context.repositoryRoot, ["check-ref-format", "--branch", continuation.base_branch], exec);
 await git(context.repositoryRoot, ["check-ref-format", "--branch", continuation.branch], exec);
 oid(integration.target_commit); oid(integration.target_tree);
 if (await git(context.repositoryRoot, ["rev-parse", "--verify", `${integration.target_commit}^{tree}`], exec) !== integration.target_tree) throw new Error("Squash observed target commit and tree differ.");
 await git(context.repositoryRoot, ["merge-base", "--is-ancestor", integration.commit, integration.target_commit], exec);
 await git(context.repositoryRoot, ["merge-base", "--is-ancestor", integration.target_commit, `refs/heads/${continuation.base_branch}`], exec);
 await git(context.repositoryRoot, ["merge-base", "--is-ancestor", integration.target_commit, continuation.commit], exec);
 if (live && await git(context.repositoryRoot, ["rev-parse", "--verify", `refs/heads/${continuation.base_branch}^{commit}`], exec) !== integration.target_commit) throw new Error("Squash target branch moved after planning.");
 if (continuation.branch === continuation.base_branch || !isAbsolute(continuation.worktree)) throw new Error("Squash recovery requires a separate continuation branch and absolute workspace.");
 if (live) {
  const [observed, repository] = await Promise.all([observeSource(continuation.worktree, exec), observeSource(context.repositoryRoot, exec)]);
  if (observed.common_dir !== repository.common_dir || observed.root !== continuation.worktree || observed.branch !== continuation.branch || observed.commit !== continuation.commit || observed.tree !== continuation.tree) throw new Error("Squash continuation source changed or belongs to another repository.");
  if ((await git(continuation.worktree, ["status", "--porcelain=v1", "--untracked-files=all"], exec)).length) throw new Error("Squash continuation must be clean.");
  if (await realpath(plan.workflow?.root ?? context.repositoryRoot) === observed.root) throw new Error("Squash publication requires a separate context checkout.");
 }
}

export async function validateSquashHistory(plan: SquashRecoveryPlan, documents: Map<string, ParsedDocument>, context: SharedAgentContext, session: DocumentReadSession, exec: Exec): Promise<string[]> {
 if (!Array.isArray(plan.targets) || !plan.targets.length || !Array.isArray(plan.inventory) || !plan.inventory.length) throw new Error("Squash recovery requires historical targets and inventory.");
 const targets = new Set<string>();
 for (const target of plan.targets) {
  const path = eventPath(plan.workflow.root, target.ref);
  if (targets.has(path) || !plan.inventory.some(item => item.ref === target.ref && item.sha256 === target.sha256) || !documents.has(path) || session.digest(path) !== target.sha256) throw new Error("Squash recovery target checksum, reference or uniqueness differs.");
  targets.add(path);
 }
 if (repairFingerprint(plan.request.targets) !== repairFingerprint(plan.targets.map(item => item.ref))) throw new Error("Squash target request differs.");
 const rows = [...documents.values()].map(doc => doc.fields);
 const ids = new Map<unknown, Fields>();
 const expectedTicket = rows[0]?.ticket;
 for (const [file, doc] of documents) {
  const row = doc.fields;
  validateReceipt(row);
  if (row.status === "FINISHED") throw new Error("Squash continuation cannot reopen terminal FINISHED history.");
  if (row.schemaVersion === "worktree-receipt/v4") {
   let evidence;
   if (row.evidence != null) {
    const identity = object(row.evidence);
    evidence = await resolveContextRecord(context, { kind: "evidence", workflow: String(row.workflow_id), run: text(identity.ref, "Evidence reference").split("/").at(-1)! });
    if (identity.ref !== evidence.ref || identity.store !== evidence.store) throw new Error("Historical evidence route differs.");
   }
   await validateReceiptArtifacts(row, plan.workflow, evidence ? { ...evidence } : undefined);
  }
  if (ids.has(row.receipt_id)) throw new Error("Squash history contains duplicate receipt IDs.");
  ids.set(row.receipt_id, row);
  const workflow = object(row.workflow);
  if (row.ticket_ref !== plan.request.ticket_ref || repairFingerprint(row.ticket) !== repairFingerprint(expectedTicket) || row.workflow_id !== rows[0]?.workflow_id || workflow.ref !== plan.workflow.ref || workflow.store !== plan.workflow.store || row.base_branch !== plan.request.target_branch) throw new Error("Squash history mixes ticket, workflow or intended target branch identities.");
  if (row.squash_recovery != null || row.history_supplements != null) throw new Error("Squash recovery cannot overlap another history repair.");
  if (targets.has(file)) {
   await retiredPath(text(row.worktree, "Historical worktree"));
   await retiredPath(text(row.workspace_path, "Historical workspace"));
   for (const path of new Set([text(row.repository, "Historical repository"), text(workflow.root, "Historical workflow root")])) {
    if (path !== context.repositoryRoot && path !== plan.workflow.root) await retiredPath(path);
   }
   if (workflow.root !== plan.workflow.root && workflow.root !== row.worktree && workflow.root !== row.repository) throw new Error("Historical workflow root does not identify its recorded repository or source.");
  } else {
   if (workflow.root !== plan.workflow.root) throw new Error("Uncovered historical workflow root differs.");
   await validateSourceWorktree(row, exec);
   const repo = await observeSource(String(row.repository), exec);
   const current = await observeSource(context.repositoryRoot, exec);
   if (repo.common_dir !== current.common_dir) throw new Error("Uncovered historical repository identity differs.");
  }
  await git(context.repositoryRoot, ["merge-base", "--is-ancestor", String(row.source_commit), plan.source.commit], exec);
 }
 const tips = rows.filter(row => !rows.some(child => child.parent_receipt === row.receipt_id));
 if (tips.length !== 1 || tips[0]!.receipt_id !== plan.tip || tips[0]!.source_commit !== plan.source.commit || tips[0]!.source_tree !== plan.source.tree) throw new Error("Squash source must identify the unique historical tip.");
 for (const row of rows) {
  const seen = new Set<unknown>(); let current: Fields | undefined = row;
  while (current?.parent_receipt != null) {
   const parent = ids.get(current.parent_receipt);
   if (!parent || seen.has(current.parent_receipt) || Date.parse(String(parent.created_at)) >= Date.parse(String(current.created_at))) throw new Error("Squash history has a cycle, missing parent or inconsistent chronology.");
   seen.add(current.parent_receipt); current = parent;
  }
 }
 const issues = await inspectReceiptDiagnostics([...documents].map(([file, doc]) => ({ ref: relative(plan.workflow.root, file), fields: doc.fields })), context.repositoryRoot, exec);
 const errors = issues.filter(issue => issue.severity === "error");
 if (errors.length) throw new Error(errors.map(issue => `[${issue.code}] ${issue.message}`).join("\n"));
 return [...targets];
}

async function retiredPath(path: string): Promise<void> {
 if (!isAbsolute(path)) throw new Error("Historical paths must be absolute.");
 try {
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Historical path has been reused or is not a retired directory.");
 } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return; throw error; }
 try { await lstat(join(path, ".git")); }
 catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return; throw error; }
 throw new Error("Historical path now contains a Git checkout; squash recovery cannot retire reused paths.");
}

export function validateRequest(request: SquashRecoveryRequest): void {
 if (!request || request.schemaVersion !== "worktree-squash-recovery-request/v1" || Object.keys(request).some(key => !["schemaVersion", "ticket_ref", "targets", "source_commit", "integration_commit", "target_branch", "continuation_worktree", "merge_base", "liveness"].includes(key)) || typeof request.ticket_ref !== "string" || !Array.isArray(request.targets) || !request.targets.length || request.targets.some(ref => typeof ref !== "string")) throw new Error("Squash recovery requires a v1 request with an exact ticket, event targets and Git mapping.");
 text(request.ticket_ref, "Canonical ticket reference");
 oid(request.source_commit); oid(request.integration_commit);
 text(request.target_branch, "Target branch");
 if (!isAbsolute(text(request.continuation_worktree, "Continuation worktree"))) throw new Error("Continuation worktree must be absolute.");
 if (new Set(request.targets).size !== request.targets.length || request.targets.some(ref => !ref.trim())) throw new Error("Squash event targets must be nonempty and unique.");
 if (request.merge_base != null) oid(request.merge_base);
 const liveness = object(request.liveness);
 if (Object.keys(liveness).some(key => !["ownership", "observed_at", "operator", "evidence"].includes(key)) || liveness.ownership !== "inactive" || typeof liveness.observed_at !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(liveness.observed_at) || !Number.isFinite(Date.parse(liveness.observed_at))) throw new Error("Squash recovery requires explicit operator-owned inactive liveness evidence.");
 text(liveness.operator, "Liveness operator"); text(liveness.evidence, "Liveness evidence");
}

export function validateLiveAttestation(request: SquashRecoveryRequest): void {
 validateRequest(request);
 const age = Date.now() - Date.parse(request.liveness.observed_at);
 if (age < 0 || age > 10 * 60 * 1000) throw new Error("Squash liveness attestation must be from the past ten minutes; obtain a fresh plan and approval.");
}

async function mergeProof(repository: string, base: string, parent: string, source: string, exec: Exec): Promise<SquashRecoveryPlan["integration"]["merge_result"]> {
 const result = await exec("bash", ["-c", 'git -C "$1" merge-tree --write-tree "--merge-base=$2" "$3" "$4" | base64 --wrap=0; printf "\\n%s" "${PIPESTATUS[0]}"', "--", repository, base, parent, source]);
 const split = result.stdout.lastIndexOf("\n");
 const exit = result.stdout.slice(split + 1);
 if (result.code || !["0", "1"].includes(exit)) throw new Error("Squash expected merge proof is unavailable.");
 const content = result.stdout.slice(0, split);
 if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(content)) throw new Error("Squash merge proof bytes are malformed.");
 const bytes = Buffer.from(content, "base64");
 oid(bytes.toString("utf8").split("\n")[0]);
 return { exit_code: Number(exit) as 0 | 1, output: { encoding: "base64", content, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length } };
}

async function differenceProof(repository: string, expected: string, actual: string, exec: Exec): Promise<SquashRecoveryPlan["integration"]["difference"]> {
 const result = await exec("bash", ["-o", "pipefail", "-c", 'git -C "$1" -c core.quotePath=true diff --binary --full-index --no-ext-diff --no-textconv --no-color "$2" "$3" -- | base64 --wrap=0', "--", repository, expected, actual]);
 if (result.code || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(result.stdout)) throw new Error("Squash difference bytes are unavailable.");
 const bytes = Buffer.from(result.stdout, "base64");
 return { encoding: "base64", content: result.stdout, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length };
}

function eventPath(root: string, ref: string): string {
 if (typeof ref !== "string" || !ref || isAbsolute(ref)) throw new Error("Squash references must be relative.");
 const path = resolve(root, ref); const local = relative(root, path);
 if (!local || local === ".." || local.startsWith("../") || isAbsolute(local) || local !== ref) throw new Error("Squash reference escapes its store or is not canonical.");
 return path;
}
function object(value: unknown): Fields { if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Squash proof requires an object."); return value as Fields; }
function array(value: unknown): unknown[] { if (!Array.isArray(value)) throw new Error("Squash approval references must be arrays."); return value; }
function text(value: unknown, label: string): string { if (typeof value !== "string" || !value.trim()) throw new Error(`${label} is required.`); return value; }
function oid(value: unknown): void { if (typeof value !== "string" || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value)) throw new Error("Squash proof requires full Git object IDs."); }
async function git(path: string, args: string[], exec: Exec): Promise<string> { const result = await exec("git", ["--no-optional-locks", "-C", path, ...args]); if (result.code) throw new Error("Squash Git proof is unavailable or inconsistent."); return result.stdout.trim(); }
