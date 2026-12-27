// Relationship failures must not promote a child result into a different source or outcome.
import { expect, test } from "bun:test";
import { receiptParentIssues } from "./receipt-diagnostics";
import { inspectPhaseEvidence } from "./phase-evidence";

const child = {
  schema: "worktree-receipt/v2", receipt_id: "fix-2", workflow_id: "T-1",
  phase: "fix", event: "phase-result", status: "completed", parent_receipt: "start-1",
  source_commit: "a".repeat(40), source_tree: "b".repeat(40), source_branch: "feature/T-1",
  created_at: "2026-11-01T00:00:00Z",
};
const complete = { ...child, receipt_id: "complete-3", event: "phase-complete", parent_receipt: child.receipt_id, created_at: "2026-11-01T00:01:00Z" };

test.each(["source_commit", "source_tree", "source_branch"])("rejects a completion that changes the child's %s", key => {
  expect(receiptParentIssues({ ...complete, [key]: "c".repeat(40) }, child)).toEqual(expect.arrayContaining([expect.objectContaining({ code: "completion_source_mismatch", severity: "error" })]));
  expect(receiptParentIssues(complete, child)).toEqual([]);
});

test("preserves explicit legacy reconciliation as a diagnostic, not new v2 authority", () => {
  const legacy = { ...complete, schema: "worktree-receipt/v1", source_commit: "c".repeat(40) };
  expect(receiptParentIssues(legacy, child)).toEqual([expect.objectContaining({ code: "completion_source_mismatch", severity: "warning" })]);
  const start = { ...child, event: "phase-start" };
  expect(receiptParentIssues(complete, start)).toEqual([expect.objectContaining({ code: "completion_parent_not_result", severity: "error" })]);
  expect(receiptParentIssues({ ...complete, status: "failed" }, start)).toEqual([]);
});

test("requires existing workflow parents and causal timestamps", () => {
  expect(receiptParentIssues(child)).toEqual([expect.objectContaining({ code: "missing_parent", severity: "error" })]);
  expect(receiptParentIssues(complete, { ...child, workflow_id: "other" })).toEqual([expect.objectContaining({ code: "missing_parent", severity: "error" })]);
  expect(receiptParentIssues({ ...complete, created_at: "2026-10-31T23:59:00Z" }, child)).toEqual([expect.objectContaining({ code: "parent_after_child", severity: "error" })]);
  expect(receiptParentIssues(complete, { ...child, status: "blocked" })).toEqual([expect.objectContaining({ code: "completion_status_mismatch", severity: "error" })]);
});

test.each(["failed", "blocked"])("v4 can record a %s rejection of an unusable child", status => {
  const result = { ...child, schema: undefined, schemaVersion: "worktree-receipt/v4", attempt: 1 };
  const rejection = { ...complete, schema: undefined, schemaVersion: "worktree-receipt/v4", status, attempt: 1, result_missing: true };
  expect(receiptParentIssues(rejection, result)).toEqual([]);
  for (const patch of [
    { result_missing: undefined }, { result_missing: false }, { result_missing: "true" },
    { schemaVersion: "worktree-receipt/v3" },
    { schema: "worktree-receipt/v2", schemaVersion: undefined },
  ]) {
    expect(receiptParentIssues({ ...rejection, ...patch }, result)).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "completion_status_mismatch", severity: "error" })]),
    );
  }
  for (const key of ["source_commit", "source_tree", "source_branch"]) {
    expect(receiptParentIssues({ ...rejection, [key]: "c".repeat(40) }, result)).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "completion_source_mismatch", severity: "error" })]),
    );
  }
  expect(receiptParentIssues({ ...rejection, attempt: 2 }, result)).toEqual(
    expect.arrayContaining([expect.objectContaining({ code: "parent_attempt_mismatch", severity: "error" })]),
  );
});

test("an unusable-result flag cannot promote a failed or blocked child to success", () => {
  const result = { ...child, schema: undefined, schemaVersion: "worktree-receipt/v4" };
  const completion = { ...complete, schema: undefined, schemaVersion: "worktree-receipt/v4", result_missing: true };
  for (const status of ["failed", "blocked"]) {
    expect(receiptParentIssues(completion, { ...result, status })).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "completion_status_mismatch", severity: "error" })]),
    );
  }
});

test.each(["submit", "finish"])("unusable-result rejection cannot override %s publication outcomes", phase => {
  const result = { ...child, schema: undefined, schemaVersion: "worktree-receipt/v4", phase, run_id: "worker-run" };
  const rejection = { ...complete, schema: undefined, schemaVersion: "worktree-receipt/v4", phase, status: "failed", result_missing: true };
  expect(receiptParentIssues(rejection, result)).toEqual(
    expect.arrayContaining([expect.objectContaining({ code: "completion_status_mismatch", severity: "error" })]),
  );
});

test("binds child results to the matching ticket and launch phase", () => {
  const start = { ...child, receipt_id: child.parent_receipt, event: "phase-start", ticket_ref: "tracker/tickets/T-1.md" };
  const result = { ...child, ticket_ref: start.ticket_ref };
  expect(receiptParentIssues(result, start)).toEqual([]);
  expect(receiptParentIssues(result, { ...start, phase: "review" })).toEqual([expect.objectContaining({ code: "result_parent_not_start", severity: "error" })]);
  expect(receiptParentIssues(result, { ...start, ticket_ref: "tracker/tickets/T-2.md" })).toEqual([expect.objectContaining({ code: "parent_ticket_mismatch", severity: "error" })]);
});

const retainedReview = {
  ...child, schema: undefined, schemaVersion: "worktree-receipt/v4",
  receipt_id: "retained-review", event: "phase-complete", phase: "review", status: "completed", attempt: 2,
  ticket_ref: "tracker/tickets/T-1.md", created_at: "2026-10-31T23:59:00Z",
};
const retainedFinish = {
  ...retainedReview, receipt_id: "retained-prepared", parent_receipt: retainedReview.receipt_id,
  event: "phase-checkpoint", phase: "finish", status: "FINISHING", checkpoint: "prepared", attempt: 1,
  created_at: "2026-11-01T00:00:00Z",
};

test.each([1, 2, 3])("retained prepared finish keeps its own attempt after review attempt %s", attempt => {
  for (const identity of [
    { schema: "worktree-receipt/v2", schemaVersion: undefined },
    { schema: undefined, schemaVersion: "worktree-receipt/v3" },
    { schema: undefined, schemaVersion: "worktree-receipt/v4" },
  ]) {
    expect(receiptParentIssues({ ...retainedFinish, ...identity }, { ...retainedReview, ...identity, attempt })).toEqual([]);
  }
});

test.each(["run_id", "operation_id", "authorized_operation_id", "launch_policy_ref", "worker_model_ref", "delegation_contract", "finish_authorization_ref"])(
  "publication bound by %s cannot use the retained finish boundary", key => {
    expect(receiptParentIssues({ ...retainedFinish, [key]: "bound" }, retainedReview)).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "parent_attempt_mismatch", severity: "error" })]),
    );
  },
);

test("retained boundary leaves other phase edges and same-finish attempt drift invalid", () => {
  for (const [receipt, parent] of [
    [{ ...retainedFinish, checkpoint: "merged" }, retainedReview],
    [{ ...retainedFinish, event: "phase-result" }, retainedReview],
    [retainedFinish, { ...retainedReview, status: "failed" }],
    [retainedFinish, { ...retainedReview, phase: "fix" }],
    [retainedFinish, { ...retainedReview, event: "phase-result" }],
    [{ ...retainedFinish, checkpoint: "merged" }, { ...retainedReview, phase: "finish", event: "phase-checkpoint" }],
  ] as const) {
    expect(receiptParentIssues(receipt, parent)).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "parent_attempt_mismatch", severity: "error" })]),
    );
  }
});

test("retained boundary preserves ticket, source and chronology errors", () => {
  for (const [patch, code] of [
    [{ ticket_ref: "tracker/tickets/T-2.md" }, "parent_ticket_mismatch"],
    [{ source_commit: "c".repeat(40) }, "invalid_source_transition"],
    [{ created_at: "2026-10-31T23:58:00Z" }, "parent_after_child"],
  ] as const) {
    expect(receiptParentIssues({ ...retainedFinish, ...patch }, retainedReview)).toEqual(
      expect.arrayContaining([expect.objectContaining({ code, severity: "error" })]),
    );
  }
});

test("phase evidence reads the retained boundary without inventing a worker start", async () => {
  const result = {
    ...retainedFinish, receipt_id: "retained-finished", parent_receipt: retainedFinish.receipt_id,
    event: "phase-result", status: "FINISHED", created_at: "2026-11-01T00:01:00Z",
  };
  const entries = [retainedReview, retainedFinish, result].map(fields => ({ ref: fields.receipt_id, fields }));
  const exec = async () => { throw new Error("Retained boundary must not invent worker or Git evidence."); };
  expect(await inspectPhaseEvidence(entries, {}, "/unused", exec)).toEqual([]);
  const delegated = entries.map(entry => entry.fields === result
    ? { ...entry, fields: { ...result, run_id: "new-worker" } } : entry);
  expect(await inspectPhaseEvidence(delegated, {}, "/unused", exec)).toEqual(
    expect.arrayContaining([expect.objectContaining({ ref: result.receipt_id, code: "invalid_phase_evidence" })]),
  );
});

const squashApproval = {
  ...child, schema: undefined, schemaVersion: "worktree-receipt/v4", receipt_id: "squash-approval",
  parent_receipt: child.receipt_id, event: "operator-approval", status: "approved", phase: "start",
  ticket_ref: "tracker/tickets/T-1.md", ticket: { id: "T-1", backend: "local-markdown", ref: "tracker/tickets/T-1.md" },
  worktree: "/continuation", workspace_path: "/continuation", base_branch: "main",
  source_branch: "continuation/T-1", source_commit: "c".repeat(40), source_tree: "d".repeat(40),
  created_at: "2026-11-01T00:01:00Z",
  squash_recovery: { plan_ref: "artifacts/snapshots/squash-plan.json", plan_sha256: "e".repeat(64) },
};
const continuation = {
  ...squashApproval, receipt_id: "fresh-start", parent_receipt: squashApproval.receipt_id,
  event: "phase-start", status: "started", squash_recovery: undefined,
  squash_continuation: squashApproval.receipt_id, created_at: "2026-11-01T00:02:00Z",
};

test("squash approval permits its changed source but requires an explicit exact fresh start child", () => {
  expect(receiptParentIssues(squashApproval, { ...child, ticket_ref: squashApproval.ticket_ref })).toEqual([]);
  expect(receiptParentIssues(continuation, squashApproval)).toEqual([]);
  for (const changes of [
    { squash_continuation: undefined }, { squash_continuation: true }, { squash_continuation: "another-approval" },
    { phase: "review" }, { phase: "finish" }, { event: "phase-result" }, { event: "phase-complete" },
    { schemaVersion: "worktree-receipt/v3" }, { source_commit: child.source_commit }, { source_tree: child.source_tree },
    { source_branch: child.source_branch }, { base_branch: "other" }, { worktree: "/other", workspace_path: "/other" },
    { source_transition: squashApproval.receipt_id },
    { workspace_path: "/other" }, { ticket_ref: "tracker/tickets/T-2.md" },
    { ticket: { ...continuation.ticket, id: "T-2" } }, { workflow_id: "T-2" },
  ]) {
    expect(receiptParentIssues({ ...continuation, ...changes }, squashApproval)).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "invalid_squash_continuation", severity: "error" })]),
    );
  }
});

test("squash markers cannot authorize ordinary approvals, roots, or review source transitions", () => {
  const ordinary = { ...squashApproval, squash_recovery: undefined };
  expect(receiptParentIssues(continuation, ordinary)).toEqual(
    expect.arrayContaining([expect.objectContaining({ code: "invalid_squash_continuation" })]),
  );
  expect(receiptParentIssues({ ...continuation, parent_receipt: null })).toEqual(
    expect.arrayContaining([expect.objectContaining({ code: "invalid_squash_continuation" })]),
  );
  expect(receiptParentIssues({ ...child, parent_receipt: null, squash_continuation: null })).toEqual(
    expect.arrayContaining([expect.objectContaining({ code: "invalid_squash_continuation" })]),
  );
  const review = {
    ...continuation, phase: "review", squash_continuation: undefined, source_transition: squashApproval.receipt_id,
  };
  expect(receiptParentIssues(review, {
    ...squashApproval,
    source_candidate: { worktree: review.worktree, branch: review.source_branch, base_branch: review.base_branch, commit: review.source_commit, tree: review.source_tree },
  })).toEqual(expect.arrayContaining([expect.objectContaining({ code: "invalid_source_transition" })]));
});

test.each(["submit", "finish"])("delegated %s preserves matching start, result and completion", phase => {
  const result = { ...child, schema: undefined, schemaVersion: "worktree-receipt/v4", phase, run_id: "worker-run" };
  const start = { ...result, receipt_id: result.parent_receipt, event: "phase-start", status: "started" };
  expect(receiptParentIssues(result, start)).toEqual([]);
  expect(receiptParentIssues(result, { ...start, phase: "review" }).some(issue => issue.code === "result_parent_not_start")).toBe(true);
  const completion = { ...result, event: "phase-complete", receipt_id: "complete", parent_receipt: result.receipt_id };
  expect(receiptParentIssues(completion, result)).toEqual([]);
  expect(receiptParentIssues({ ...completion, source_tree: "c".repeat(40) }, result).some(issue => issue.code === "completion_source_mismatch")).toBe(true);
  expect(receiptParentIssues({ ...completion, status: "blocked" }, result).some(issue => issue.code === "completion_status_mismatch")).toBe(true);
  if (phase === "finish") {
    const checkpoint = { ...start, event: "phase-checkpoint", status: "FINISHING" };
    expect(receiptParentIssues(result, checkpoint)).toEqual([]);
    expect(receiptParentIssues(result, { ...checkpoint, attempt: 2 }).some(issue => issue.code === "result_parent_not_start")).toBe(true);
  }
});
