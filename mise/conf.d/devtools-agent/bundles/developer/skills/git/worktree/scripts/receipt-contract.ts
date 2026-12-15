// Historical receipts remain immutable; v4 adds bounded metadata and artifact references.
import { isAbsolute } from "node:path";
import { strictReceipt } from "./contract-identity";
import { validateReceiptSize } from "./receipt-size";
export function validateReceiptContract(fields: Record<string, unknown>): void {
  validateReceiptSize(fields);
  if (!strictReceipt(fields)) return;
  if (fields.delegation_contract != null && fields.delegation_contract !== "worktree-delegated-phase/v1") throw new Error("Unsupported delegated phase contract");
  if (fields.delegation_contract === "worktree-delegated-phase/v1") {
    if (fields.schemaVersion !== "worktree-receipt/v4" || fields.event !== "phase-result" || !["implementation", "review", "fix", "submit", "finish"].includes(String(fields.phase))) throw new Error("Delegated phase contract requires a v4 worker result");
    for (const key of ["run_id", "operation_id", "launch_policy_ref", "worker_model_ref"]) {
      if (typeof fields[key] !== "string" || !String(fields[key]).trim()) throw new Error(`Delegated phase contract requires non-empty ${key}`);
    }
  }
  if (!["start", "implementation", "review", "fix", "submit", "finish"].includes(String(fields.phase))) throw new Error("V2 receipts require a canonical phase name.");
  if (fields.phase === "review" && fields.event === "phase-complete" && fields.verdict != null) throw new Error("A parent review completion cannot supply its own verdict.");
  if (fields.phase === "review" && fields.status === "completed" && fields.event !== "phase-complete") {
    if (typeof fields.review_base_commit !== "string" || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(fields.review_base_commit)) throw new Error("V2 review requires an exact review_base_commit.");
    for (const key of ["changed_scope", "affected_contracts"]) if (!Array.isArray(fields[key]) || (fields[key] as unknown[]).some(value => typeof value !== "string" || !value)) throw new Error(`V2 review requires ${key} as an array of names.`);
    if (!Array.isArray(fields.integration_checks) || fields.integration_checks.length === 0 || fields.integration_checks.some(check => !check || typeof check !== "object" || !Array.isArray(check.argv) || check.argv.length === 0 || check.argv.some((arg: unknown) => typeof arg !== "string"))) throw new Error("V2 review requires non-empty integration_checks argv commands.");
  }
  if (fields.phase !== "finish") return;
  if (fields.integration_via !== undefined && fields.integration_via !== "direct" && fields.integration_via !== "pull-request") throw new Error("Finish integration_via must be direct or pull-request.");
  if (fields.integration_via === "pull-request" && fields.status !== "FINISH_FAILED") {
    const integrated = fields.merged_commit != null;
    if (!integrated && (fields.pushed === true || fields.ticket_completed === true || fields.worktree_removed === true || fields.workspace_closed === true)) throw new Error("A pending pull request cannot complete publication, ticket completion or cleanup.");
    if (integrated && (
      typeof fields.pull_request_url !== "string" || !/^https:\/\/[^/\s]+\/\S+$/.test(fields.pull_request_url)
      || !Number.isSafeInteger(fields.pull_request_number) || Number(fields.pull_request_number) < 1
      || fields.pull_request_head !== fields.reviewed_source_commit
      || fields.pull_request_base !== fields.base_branch
      || fields.pull_request_state !== "merged"
      || fields.pull_request_merge_commit !== fields.merged_commit
    )) throw new Error("Pull-request integration requires a merged PR matching the reviewed source, target branch and actual integration commit.");
  }
  if (fields.status === "FINISHED") {
    for (const key of ["pushed", "ticket_completed", "worktree_removed", "workspace_closed"]) if (fields[key] !== true) throw new Error(`A FINISHED receipt requires top-level ${key}: true.`);
  }
  const integrated = fields.merged_commit != null;
  if (fields.status === "FINISHED" && !integrated) throw new Error("FINISHED requires complete integration evidence including merged_commit.");
  if (!integrated && fields.status !== "FINISHED" && fields.checkpoint !== "prepared") return;
  if (integrated && (typeof fields.candidate_workspace !== "string" || !isAbsolute(fields.candidate_workspace) || typeof fields.candidate_branch !== "string" || !fields.candidate_branch)) throw new Error("V2 integration requires its exact candidate workspace and branch.");
  for (const key of ["review_receipt", "base_before", "expected_merge_tree", "reviewed_source_commit", "reviewed_source_tree", "remote", "remote_ref"]) {
    if (typeof fields[key] !== "string" || !String(fields[key]).trim()) throw new Error(`V2 finish requires ${key}.`);
  }
  if (fields.integration_method !== "merge" && fields.integration_method !== "squash") throw new Error("V2 finish requires an explicit merge or squash integration_method.");
  if (fields.source_commit !== fields.reviewed_source_commit || fields.source_tree !== fields.reviewed_source_tree) throw new Error("V2 finish source must identify the exact reviewed source, not the integration candidate.");
  if (!integrated) return;
  const parents = fields.merged_parents;
  const expected = fields.integration_method === "merge" ? [fields.base_before, fields.reviewed_source_commit] : [fields.base_before];
  if (fields.status === "FINISH_FAILED") return;
  if (!Array.isArray(parents) || parents.length !== expected.length || parents.some((parent, index) => parent !== expected[index])) throw new Error("V2 finish parents do not match its integration method and frozen inputs.");
  if (fields.merged_tree !== fields.expected_merge_tree) throw new Error("V2 finish merged_tree must match the expected integration tree.");
  if (fields.status === "FINISHED" || fields.pushed === true || fields.ticket_completed === true) {
    const checks = fields.validation_results;
    if (!Array.isArray(checks) || checks.length === 0 || checks.some(check => {
      if (!check || typeof check !== "object") return true;
      const row = check as Record<string, unknown>;
      return !Array.isArray(row.argv) || row.argv.length === 0 || row.argv.some(arg => typeof arg !== "string") || typeof row.cwd !== "string" || !row.cwd || row.exit_code !== 0 || row.source_commit !== fields.merged_commit || row.source_tree !== fields.merged_tree;
    })) throw new Error("V2 publication requires passing argv checks bound to the exact integration commit and tree.");
  }
}
