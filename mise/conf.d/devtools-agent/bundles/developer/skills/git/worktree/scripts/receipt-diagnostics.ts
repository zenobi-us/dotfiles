// Shared relationship checks keep publication and read-only inspection consistent.
import type { Exec } from "../../../../../agent-core/skills/shared-context/scripts/shared-context/lib";
import { approvedSourceTransition, approvedSquashContinuation, sourceIdentityChanged, sourceTransitionAncestryIssue } from "./source-transition";
import { isSquashRecoveryApproval } from "./squash-recovery";

type Fields = Record<string, unknown>;
export interface ReceiptIssue {
  code: string;
  severity: "error" | "warning" | "info";
  message: string;
}
export interface ReceiptDiagnostic extends ReceiptIssue { ref: string }

/** V1 source changes remain visible as warnings; new v2 completions must bind their result exactly. */
export function receiptParentIssues(receipt: Fields, parent?: Fields): ReceiptIssue[] {
  const issues: ReceiptIssue[] = [];
  const strict = receipt.schema === "worktree-receipt/v2" || ["worktree-receipt/v3", "worktree-receipt/v4"].includes(String(receipt.schemaVersion));
  const squashContinuation = parent && approvedSquashContinuation(receipt, parent);
  if ((Object.hasOwn(receipt, "squash_continuation") || parent && isSquashRecoveryApproval(parent)) && !squashContinuation) issues.push({ code: "invalid_squash_continuation", severity: "error", message: "Squash recovery requires its explicit approval marker on an exact fresh v4 start." });
  if (receipt.parent_receipt == null) {
    if (strict && ((receipt.event === "phase-result" && (receipt.phase !== "finish" || receipt.run_id != null)) || (receipt.event === "phase-complete" && ["completed", "FINISHED"].includes(String(receipt.status))))) issues.push({ code: "missing_parent", severity: "error", message: "A child result or successful phase completion requires its parent receipt." });
    return issues;
  }
  if (!parent || parent.receipt_id !== receipt.parent_receipt || parent.workflow_id !== receipt.workflow_id) {
    issues.push({ code: "missing_parent", severity: "error", message: "The parent event is missing or belongs to another workflow." });
    return issues;
  }
  if (receipt.receipt_id === parent.receipt_id) issues.push({ code: "self_parent", severity: "error", message: "A receipt cannot name itself as its parent." });
  if (Date.parse(String(parent.created_at)) > Date.parse(String(receipt.created_at))) issues.push({ code: "parent_after_child", severity: "error", message: "The receipt timestamp precedes its parent timestamp." });
  if (strict && receipt.ticket_ref !== parent.ticket_ref) issues.push({ code: "parent_ticket_mismatch", severity: "error", message: "The parent event identifies a different ticket." });
  // Retained nondelegated finishes can begin with a prepared checkpoint.
  // Review and finish attempts count different phases. Worker-bound checkpoints still require a finish start.
  const retainedFinishBoundary = receipt.phase === "finish" && receipt.event === "phase-checkpoint" && receipt.checkpoint === "prepared"
    && parent.phase === "review" && parent.event === "phase-complete" && parent.status === "completed"
    && receipt.run_id == null && receipt.operation_id == null && receipt.authorized_operation_id == null
    && receipt.launch_policy_ref == null && receipt.worker_model_ref == null && receipt.delegation_contract == null
    && receipt.finish_authorization_ref == null;
  if (strict && !retainedFinishBoundary && ["phase-result", "phase-complete", "phase-checkpoint"].includes(String(receipt.event)) && receipt.attempt != null && parent.attempt != null && receipt.attempt !== parent.attempt) issues.push({ code: "parent_attempt_mismatch", severity: "error", message: "A phase result, checkpoint or completion must retain its attempt." });
  if ((receipt.source_transition != null || strict && sourceIdentityChanged(receipt, parent))
    && !approvedSourceTransition(receipt, parent) && !squashContinuation
    && !(isSquashRecoveryApproval(receipt) && receipt.source_transition == null && receipt.squash_continuation == null)) issues.push({ code: "invalid_source_transition", severity: "error", message: "A source transition requires an exact approved candidate and a fresh review start, or a validated squash recovery and fresh start." });
  const delegatedPublication = receipt.schemaVersion === "worktree-receipt/v4" && ["submit", "finish"].includes(String(receipt.phase)) && typeof receipt.run_id === "string";
  if (strict && receipt.event === "phase-result" && (["implementation", "review", "fix"].includes(String(receipt.phase)) || delegatedPublication)) {
    const phase = receipt.phase === "implementation" ? "start" : receipt.phase;
    const checkpoint = delegatedPublication && receipt.phase === "finish" && parent.event === "phase-checkpoint" && parent.phase === "finish" && parent.attempt === receipt.attempt;
    if (!(parent.event === "phase-start" && parent.phase === phase) && !checkpoint) issues.push({ code: "result_parent_not_start", severity: "error", message: "A child result must name its matching phase-start or finish checkpoint as parent." });
  }
  if (delegatedPublication && receipt.phase === "finish" && receipt.event === "phase-checkpoint"
    && (parent.phase !== "finish" || parent.attempt !== receipt.attempt || !["phase-start", "phase-checkpoint"].includes(String(parent.event)))) issues.push({ code: "checkpoint_parent_mismatch", severity: "error", message: "A finish checkpoint must continue the same finish attempt." });
  const completion = receipt.event === "phase-complete" && (["start", "implementation", "review", "fix"].includes(String(receipt.phase)) || receipt.schemaVersion === "worktree-receipt/v4" && ["submit", "finish"].includes(String(receipt.phase)) && (typeof parent.run_id === "string" || parent.launch_policy_ref != null));
  if (!completion) return issues;
  const phase = receipt.phase === "start" ? "implementation" : receipt.phase;
  const result = parent.event === "phase-result" && parent.phase === phase;
  // Failed launches can close an attempt without a child result. They cannot claim success.
  if (!result) {
    if (["completed", "FINISHED"].includes(String(receipt.status))) issues.push({ code: "completion_parent_not_result", severity: strict ? "error" : "warning", message: "A successful phase completion must name its matching child result as parent; legacy reconciliation requires separate evidence." });
    return issues;
  }
  if (["source_commit", "source_tree", "source_branch"].some(key => receipt[key] !== parent[key])) issues.push({ code: "completion_source_mismatch", severity: strict ? "error" : "warning", message: "The phase completion source commit, tree or branch differs from its child result." });
  const rejectedResult = receipt.schemaVersion === "worktree-receipt/v4" && receipt.result_missing === true
    && ["failed", "blocked"].includes(String(receipt.status))
    && ["implementation", "review", "fix"].includes(String(phase));
  if (receipt.status !== parent.status && !rejectedResult) issues.push({ code: "completion_status_mismatch", severity: strict ? "error" : "warning", message: "The phase completion status differs from its child result." });
  return issues;
}

/** Inspect raw envelopes too, so an identity error cannot hide missing source objects or broken links. */
export async function inspectReceiptDiagnostics(entries: { ref: string; fields: Fields }[], repository?: string, exec?: Exec): Promise<ReceiptDiagnostic[]> {
  const diagnostics: ReceiptDiagnostic[] = [];
  const byId = new Map<unknown, Fields>();
  for (const { ref, fields } of entries) {
    if (typeof fields.receipt_id !== "string") continue;
    if (byId.has(fields.receipt_id)) diagnostics.push({ ref, code: "duplicate_receipt_id", severity: "error", message: "Multiple events use the same receipt ID." });
    else byId.set(fields.receipt_id, fields);
  }
  const trees = new Map<string, Promise<{ code: number; stdout: string }>>();
  for (const { ref, fields } of entries) {
    for (const issue of receiptParentIssues(fields, byId.get(fields.parent_receipt))) diagnostics.push({ ref, ...issue });
    const parent = byId.get(fields.parent_receipt);
    if (parent && approvedSourceTransition(fields, parent)) {
      const issue = await sourceTransitionAncestryIssue(fields, parent, repository, exec);
      if (issue) diagnostics.push({ ref, ...issue });
    }
    if (Array.isArray(fields.history_supplements) && fields.history_supplements.length > 0) diagnostics.push({ ref, code: "history_supplement_applied", severity: "info", message: "Validated checksum-bound supplements repair earlier envelopes without changing their bytes." });
    if (!repository || !exec || typeof fields.source_commit !== "string" || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(fields.source_commit)) continue;
    let tree = trees.get(fields.source_commit);
    if (!tree) {
      tree = exec("git", ["-C", repository, "rev-parse", "--verify", `${fields.source_commit}^{tree}`]);
      trees.set(fields.source_commit, tree);
    }
    const observed = await tree;
    if (observed.code !== 0) diagnostics.push({ ref, code: "source_object_unavailable", severity: "error", message: "The recorded source commit is unavailable in this repository; recover its Git objects before validating history." });
    else if (observed.stdout.trim() !== fields.source_tree) diagnostics.push({ ref, code: "source_tree_mismatch", severity: "error", message: "Receipt source_tree does not match its source_commit." });
  }
  return diagnostics;
}
