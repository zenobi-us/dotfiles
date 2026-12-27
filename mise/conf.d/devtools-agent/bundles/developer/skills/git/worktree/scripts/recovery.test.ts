// Exercises the same decision contract used by inspect and the explorer.
import { expect, test } from "bun:test";
import { recoveryDecision, recoveryState } from "./recovery";
import type { WorkflowInspection } from "./recovery";
import type { WorkflowReceipt, TicketWorkflow } from "./model";
import type { TicketRecord } from "../../../../../matt-pocock/skills/reading-and-writing-tickets/scripts/model";
import { inspectionBlockers } from "./inspection-blockers";
import { fixSelectionInputs, selectFixFindings } from "./fix-findings";

const ticket: TicketRecord = { id: "T-1", title: "Recover", ref: "tracker/tickets/T-1.md", backend: "local-markdown", status: "open", blockedBy: [], body: "" };
const snapshot = { tickets: [ticket], initiatives: [], backend: ticket.backend };
const commit = "a".repeat(40);
const tree = "b".repeat(40);
function receipt(phase: string, overrides: Partial<WorkflowReceipt> = {}): WorkflowReceipt {
  return { id: `${phase}-1`, ref: `workflows/T-1/events/${phase}-1.json`, workflowId: ticket.id, phase, status: "completed", sourceCommit: commit, sourceTree: tree, sourceBranch: "feature/T-1", baseBranch: "main", workspacePath: "/work/T-1", createdAt: "2026-10-01T00:00:00Z", outputs: [], fields: { event: "phase-complete" }, body: "", ...overrides };
}
function workflow(receipts: WorkflowReceipt[] = [], overrides: Partial<WorkflowInspection> = {}): TicketWorkflow {
  return { ticketId: ticket.id, receipts, sourceCommit: commit, sourceTree: tree, inspection: { historyValid: true, source: { state: "available", path: "/work/T-1", branch: "feature/T-1", commit, tree, dirty: false }, ownership: "inactive", worktrees: [], commits: [], artifacts: [], ...overrides } };
}
function reviewed(verdict: "SUCCESS" | "FAILURE"): TicketWorkflow {
  const review = receipt("review", { verdict, outputs: ["workflows/T-1/artifacts/reviews/review-1.md"] });
  return workflow([review], { artifacts: [{ receiptId: review.id, ref: review.outputs[0]!, state: "readable", matchesSource: true }] });
}

test("canonical untouched tracker states allow a new start without takeover", () => {
  const state = workflow([], { source: { state: "missing" }, ownership: "inactive" });
  for (const status of ["open", "todo", "backlog", "queued", "unclaimed", "ready", " READY "]) {
    expect(recoveryDecision({ ...ticket, status }, snapshot, state)).toMatchObject({ action: "start", mode: "begin", requiredApproval: false });
  }
});

test("progress-only aliases do not authorize an initial workflow action", () => {
  const state = workflow([], { source: { state: "missing" }, ownership: "inactive" });
  for (const status of ["new", "to do", " NEW ", " TO DO "]) {
    const decision = recoveryDecision({ ...ticket, status }, snapshot, state);
    expect(decision.mode).toBe("blocked");
    expect(decision.action).toBeUndefined();
  }
});

test("claimed, implemented, and merged tracker states never prove phase completion", () => {
  for (const status of ["claimed", "implemented", "merged"]) {
    const selected = { ...ticket, status };
    const state = workflow([], { source: { state: "missing" }, ownership: "unknown" });
    expect(recoveryDecision(selected, snapshot, state)).toMatchObject({ action: "start", mode: "takeover", requiredApproval: true });
  }
  for (const status of ["implemented", "merged"]) expect(recoveryDecision({ ...ticket, status }, snapshot, workflow([receipt("implementation")]))).toMatchObject({ action: "review", mode: "begin" });
});

test("tracker-only history leaves an unclaimed ticket available without takeover approval", () => {
  const state = workflow([], { source: { state: "missing", candidates: 0 }, ownership: "unknown", commits: [{ commit, paths: [ticket.ref, "workflows/T-1/events/start.json"], kind: "tracker-evidence-only", relatedBy: "ticket-path" }] });
  const decision = recoveryDecision({ ...ticket, status: "unclaimed" }, snapshot, state);
  expect(decision).toMatchObject({ action: "start", mode: "begin", requiredApproval: false });
  expect(recoveryState(decision)).toBe("READY");
});

test("source history and workspaces require inspection without inventing implementation receipts", () => {
  for (const evidence of [
    { source: { state: "missing" as const }, commits: [{ commit, paths: ["src/app.ts"], kind: "source" as const, relatedBy: "message-and-diff" as const }] },
    { source: { state: "available" as const, dirty: true } },
  ]) {
    for (const ownership of ["inactive", "unknown"] as const) {
      const decision = recoveryDecision(ticket, snapshot, workflow([], { ...evidence, ownership }));
      expect(decision).toMatchObject({ action: "start", mode: "takeover", requiredApproval: ownership === "unknown" });
      expect(recoveryState(decision)).toBe("BLOCKED");
    }
  }
});

test("inspection failures block a new start and retain the specific error", () => {
  for (const [failure, error] of [
    [{ inventoryError: "Worktree inventory unavailable" }, "Worktree inventory unavailable"],
    [{ commitsError: "Commit history unavailable" }, "Commit history unavailable"],
    [{ source: { state: "unknown", error: "Source cannot be read" } }, "Source cannot be read"],
  ] satisfies [Partial<WorkflowInspection>, string][]) {
    const decision = recoveryDecision(ticket, snapshot, workflow([], { source: { state: "missing" }, ...failure }));
    expect(decision).toMatchObject({ mode: "blocked", requiredApproval: false });
    expect(decision.action).toBeUndefined();
    expect(decision.reason).toContain(error);
    expect(recoveryState(decision)).toBe("BLOCKED");
  }
});

test("an active owner and unresolved blockers override tracker-only history", () => {
  const state = workflow([], { source: { state: "missing" }, ownership: "active", commits: [{ commit, paths: [ticket.ref], kind: "tracker-evidence-only", relatedBy: "ticket-path" }] });
  expect(recoveryState(recoveryDecision(ticket, snapshot, state))).toBe("ACTIVE");
  state.inspection!.ownership = "inactive";
  expect(recoveryDecision({ ...ticket, blockedBy: ["OTHER"] }, snapshot, state)).toMatchObject({ mode: "blocked" });
});

test("interrupted start preserves work and requires scoped approval for unknown ownership", () => {
  const state = workflow([receipt("start", { status: "started", fields: { event: "phase-start" } })], { ownership: "unknown", source: { state: "available", branch: "feature/T-1", commit, tree, dirty: true } });
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "start", mode: "takeover", requiredApproval: true });
  state.inspection!.ownership = "active";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ mode: "observe", requiredApproval: false });
  expect(recoveryDecision(ticket, snapshot, state).action).toBeUndefined();
});

test("child results reconcile their phase instead of repeating work or claiming success", () => {
  for (const phase of ["implementation", "review", "fix"]) {
    const state = workflow([receipt(phase, { verdict: "SUCCESS", fields: { event: "phase-result" } })], { ownership: "unknown", artifacts: phase === "review" ? [{ receiptId: "review-1", ref: "review.md", state: "readable", matchesSource: true }] : [] });
    expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: phase === "implementation" ? "start" : phase, mode: "reconcile", requiredApproval: true });
  }
});

test.each(["blocked", "failed"])("a %s review without a verdict reconciles before any retry", (status) => {
  const child = receipt("review", { status, fields: { event: "phase-result" } });
  const state = workflow([child]);
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "reconcile" });
  state.receipts.unshift(receipt("review", {
    id: "review-complete",
    status,
    parentReceipt: child.id,
    createdAt: "2026-10-02T00:00:00Z",
    fields: { event: "phase-complete" },
  }));
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
});

test("interrupted review retries in a fresh session", () => {
  expect(recoveryDecision(ticket, snapshot, workflow([receipt("review", { status: "started", fields: { event: "phase-start" } })]))).toMatchObject({ action: "review", mode: "retry" });
});

test("review success needs a readable source-bound artifact and clean current source", () => {
  const state = reviewed("SUCCESS");
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "begin", alternatives: ["submit"] });
  for (const artifact of [[], [{ receiptId: "review-1", ref: "missing", state: "missing" as const }], [{ receiptId: "review-1", ref: "old", state: "readable" as const, matchesSource: false }]]) {
    state.inspection!.artifacts = artifact;
    expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
  }
  state.inspection!.source.dirty = true;
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "start", mode: "takeover", requiredApproval: true });
});

test("current failure offers fix but source changes after either verdict require review", () => {
  expect(recoveryDecision(ticket, snapshot, reviewed("FAILURE"))).toMatchObject({ action: "fix", mode: "begin" });
  for (const verdict of ["SUCCESS", "FAILURE"] as const) {
    const state = reviewed(verdict);
    state.inspection!.source.commit = "c".repeat(40);
    state.inspection!.source.tree = "d".repeat(40);
    expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
  }
});

test("ownership approvals preserve the current failed review decision and inputs", () => {
  const state = reviewed("FAILURE");
  const approval = receipt("fix", {
    id: "fix-handoff", status: "approved", parentReceipt: state.receipts[0]!.id,
    createdAt: "2026-10-02T00:00:00Z", fields: { event: "operator-approval" },
  });
  state.receipts.unshift(approval);
  const decision = recoveryDecision(ticket, snapshot, state);
  expect(decision).toMatchObject({ action: "fix", mode: "begin", parentReceipt: state.receipts[1]!.ref });
  expect(decision.inputs).toContain(approval.ref);
});

test("review ownership approvals are not unusable review results", () => {
  const state = reviewed("FAILURE");
  state.receipts.unshift(receipt("review", {
    id: "review-approval", status: "approved", parentReceipt: state.receipts[0]!.id,
    createdAt: "2026-10-02T00:00:00Z", fields: { event: "operator-approval" },
  }));
  const decision = recoveryDecision(ticket, snapshot, state);
  expect(decision).toMatchObject({ action: "fix", mode: "begin" });
  expect(inspectionBlockers(state, decision)).toEqual([]);
});

test("interrupted fix takes over only traceable findings and preserves dirty source", () => {
  const state = reviewed("FAILURE");
  state.receipts.unshift(receipt("fix", { status: "started", parentReceipt: "review-1", createdAt: "2026-10-02T00:00:00Z", fields: { event: "phase-start" } }));
  state.inspection!.source.dirty = true;
  state.inspection!.ownership = "unknown";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "fix", mode: "takeover", requiredApproval: true });
  state.inspection!.artifacts = [];
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
});

test("missing source does not erase history or block finish reconciliation", () => {
  const state = workflow([receipt("finish", { status: "FINISH_FAILED" })], { source: { state: "missing", error: "Recorded worktree is unavailable" }, finishIntegrated: true });
  state.error = "Recorded worktree is unavailable";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "reconcile", requiredApproval: true });
  state.receipts = [receipt("implementation")];
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ mode: "blocked", label: "Locate source worktree" });
  state.inspection!.historyValid = false;
  state.inspection!.historyError = "Missing receipt parent";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ mode: "blocked", label: "Repair workflow history", reason: "Missing receipt parent" });
});

test("completed tracker state reconciles finish until terminal evidence is verified", () => {
  const selected = { ...ticket, status: "completed" };
  const state = workflow([], { source: { state: "missing" } });
  expect(recoveryDecision(selected, snapshot, state)).toMatchObject({ action: "finish", mode: "reconcile" });
  state.inspection!.finishVerified = true;
  expect(recoveryDecision(selected, snapshot, state)).toMatchObject({ mode: "complete" });
});

test("submission recovery observes existing publication rather than repeating push", () => {
  const state = workflow([receipt("submit", { status: "failed" })], { submission: { remoteCommit: commit, pullRequests: ["https://github.com/example/repo/pull/1"] } });
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "submit", mode: "reconcile", requiredApproval: true });
});

test("detached and different source branches cannot authorize review or finish", () => {
  for (const branch of ["", "feature/OTHER"]) {
    const state = reviewed("SUCCESS");
    state.inspection!.source.branch = branch;
    expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ mode: "blocked", label: "Resolve source branch" });
  }
});

test("unloaded, wrong-ticket, and unknown tracker states cannot start a fresh phase", () => {
  expect(recoveryDecision(ticket, snapshot)).toMatchObject({ mode: "blocked", label: "Inspect workflow" });
  expect(recoveryDecision(ticket, snapshot, { ...workflow(), ticketId: "OTHER" })).toMatchObject({ mode: "blocked", label: "Reload ticket workflow" });
  for (const status of ["constructor", "unavailable", "unknown-state"]) expect(recoveryDecision({ ...ticket, status }, snapshot, workflow([]))).toMatchObject({ mode: "blocked", label: "Inspect tracker state" });
});

test("review child with missing evidence retries without inventing a successful completion", () => {
  const state = workflow([receipt("review", { verdict: "SUCCESS", fields: { event: "phase-result" } })]);
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry", requiredApproval: true });
});

test("start lifecycle completion requires an actual successful product result before review", () => {
  const start = receipt("start", { createdAt: "2026-10-02T00:00:00Z" });
  const state = workflow([start]);
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "start", mode: "reconcile" });
  state.receipts.push(receipt("implementation", { status: "failed" }));
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "start", mode: "reconcile" });
  state.receipts[1]!.status = "completed";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "begin" });
});

test("dirty interrupted review remains a review recovery but must obtain clean source first", () => {
  const state = workflow([receipt("review", { status: "started", fields: { event: "phase-start" } })]);
  state.inspection!.source.dirty = true;
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry", requiredApproval: true });
  expect(recoveryDecision(ticket, snapshot, state).reason).toContain("clean");
});

test("failed child results are reconciled as failures, never promoted to a next-phase success", () => {
  const state = reviewed("FAILURE");
  state.receipts[0]!.fields.event = "phase-result";
  state.receipts[0]!.status = "failed";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "reconcile" });
});

test("legacy phase suffixes and lifecycle aliases keep the interrupted phase", () => {
  for (const phase of ["review-start", "review_phase_start", "REVIEW-phase-start"]) {
    const state = workflow([receipt(phase, { status: "started", fields: {} })]);
    expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
  }
  for (const fields of [{ event_type: "phase-start" }, { stage: "phase_start" }]) {
    const state = workflow([receipt("review", { status: "started", fields })]);
    expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
  }
});

test("missing child permits a failed parent envelope but never claims successful work", () => {
  const state = workflow([receipt("review", { status: "failed", fields: { event: "phase-complete", result_missing: true, failure_reason: "Reviewer exited before writing a result" } })]);
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
  state.receipts[0]!.phase = "start";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "start", mode: "takeover" });
});

test("verified submission leaves publication recovery only with a current successful review", () => {
  const state = reviewed("SUCCESS");
  state.receipts.unshift(receipt("submit", { parentReceipt: "review-1", createdAt: "2026-10-02T00:00:00Z" }));
  state.inspection!.submission = { verified: true, remoteCommit: commit, pullRequests: ["https://github.com/example/repo/pull/1"] };
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "begin" });
  state.inspection!.submission.merged = true;
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "reconcile", requiredApproval: true });
  state.inspection!.submission.merged = false;
  state.inspection!.artifacts = [];
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "submit", mode: "reconcile" });
});

test("branch-only candidates require inspection while ambiguous workspaces block selection", () => {
  const branch = recoveryDecision(ticket, snapshot, workflow([], { source: { state: "unknown", candidates: 1 }, ownership: "unknown" }));
  expect(branch).toMatchObject({ action: "start", mode: "takeover", requiredApproval: true });
  const ambiguous = recoveryDecision(ticket, snapshot, workflow([], { source: { state: "unknown", candidates: 2 } }));
  expect(ambiguous).toMatchObject({ mode: "blocked", label: "Resolve source workspace", requiredApproval: false });
  expect(ambiguous.action).toBeUndefined();
});

test("failed or missing-result review cannot become a successful next phase from a copied verdict", () => {
  for (const status of ["failed", "blocked"]) {
    const state = reviewed("SUCCESS");
    state.receipts[0]!.status = status;
    state.receipts[0]!.fields.result_missing = true;
    expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
  }
});

test("a review completion that repeats the verdict still uses the result receipt's artifact", () => {
  const state = reviewed("FAILURE");
  state.receipts[0]!.fields = { event: "phase-result" };
  state.receipts.push(receipt("review", { id: "review-complete-2", verdict: "FAILURE", parentReceipt: "review-1", createdAt: "2026-10-02T00:00:00Z" }));
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "fix", mode: "begin" });
});

function squashRecovery(state: TicketWorkflow): WorkflowReceipt {
  const parent = state.receipts[0]!;
  const approval = receipt("start", {
    id: "squash-approval", ref: "workflows/T-1/events/squash-approval.json", status: "approved",
    parentReceipt: parent.id, createdAt: "2026-10-03T00:00:00Z",
    fields: {
      schemaVersion: "worktree-receipt/v4", event: "operator-approval", status: "approved",
      squash_recovery: { plan_ref: "artifacts/snapshots/squash-plan.json", plan_sha256: "c".repeat(64) },
    },
  });
  state.receipts.unshift(approval);
  return approval;
}

test.each(["SUCCESS", "FAILURE"] as const)("squash recovery starts a new implementation epoch after old %s", verdict => {
  const state = reviewed(verdict);
  const oldReview = state.receipts[0]!;
  const approval = squashRecovery(state);
  const decision = recoveryDecision(ticket, snapshot, state);
  expect(decision).toMatchObject({ action: "start", mode: "begin", parentReceipt: approval.ref });
  expect(decision.inputs).toContain(oldReview.ref);
  expect(decision.inputs).toContain(approval.ref);
  expect(recoveryState(decision)).toBe("READY");
  expect(recoveryDecision({ ...ticket, status: "completed" }, snapshot, state)).toMatchObject({ action: "start", mode: "begin" });
});

test("fresh implementation after squash recovery does not reuse retired findings", () => {
  const state = reviewed("FAILURE");
  const approval = squashRecovery(state);
  state.receipts.unshift(receipt("implementation", {
    id: "new-implementation", parentReceipt: approval.id, createdAt: "2026-10-04T00:00:00Z",
  }));
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "begin" });
});

test("squash recovery preserves blocker, ownership, availability, and clean-source gates", () => {
  const state = reviewed("SUCCESS");
  squashRecovery(state);
  expect(recoveryDecision({ ...ticket, blockedBy: ["T-2"] }, snapshot, state)).toMatchObject({ mode: "blocked", label: "Resolve blockers" });
  state.inspection!.ownership = "active";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ mode: "observe" });
  state.inspection!.ownership = "unknown";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "start", requiredApproval: true });
  state.inspection!.ownership = "inactive";
  for (const source of [
    { ...state.inspection!.source, state: "missing" as const },
    { ...state.inspection!.source, commit: "d".repeat(40) },
    { ...state.inspection!.source, tree: "d".repeat(40) },
    { ...state.inspection!.source, branch: "other" },
    { ...state.inspection!.source, dirty: true },
    { ...state.inspection!.source, dirty: undefined },
  ]) {
    expect(recoveryDecision(ticket, snapshot, { ...state, inspection: { ...state.inspection!, source } })).toMatchObject({ mode: "blocked" });
  }
  state.inspection!.historyValid = false;
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ mode: "blocked", label: "Repair workflow history" });
});

test("SUCCESS keeps finish as default and offers fix only for actual usable optional findings", () => {
  const state = reviewed("SUCCESS");
  state.receipts[0]!.fields.findings = [{ id: "N-1", severity: "low" }];
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "begin", alternatives: ["submit", "fix"] });
  state.receipts[0]!.fields.findings = [];
  expect(recoveryDecision(ticket, snapshot, state).alternatives).toEqual(["submit"]);
  state.receipts[0]!.fields.findings = [{ id: "N-1", severity: "unknown" }];
  expect(recoveryDecision(ticket, snapshot, state).alternatives).toEqual(["submit", "fix"]);
  state.receipts[0]!.fields.findings = [{ id: "N-1", severity: "low" }];
  state.inspection!.artifacts = [];
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
});

test.each(["SUCCESS", "FAILURE"] as const)("interrupted selected %s fix retains approval and partial dirty source", verdict => {
  const state = reviewed(verdict), review = state.receipts[0]!;
  review.fields.findings = [{ id: "N-1", severity: "low" }];
  review.fields.blocking_finding_ids = [];
  review.fields.non_blocking_finding_ids = ["N-1"];
  const selection = selectFixFindings(review, { review_ref: review.ref, source_commit: commit, source_tree: tree, source_branch: review.sourceBranch, selected_finding_ids: ["N-1"], authorization: "Fix previously enumerated N-1." });
  state.receipts.unshift(receipt("fix", {
    id: "optional-start", status: "started", parentReceipt: review.id, sourceCommit: "c".repeat(40), sourceTree: "d".repeat(40),
    createdAt: "2026-10-02T00:00:00Z", fields: { event: "phase-start", fix_selection: selection, inputs: fixSelectionInputs(review, []) },
  }));
  state.inspection!.source = { ...state.inspection!.source, commit: "c".repeat(40), tree: "d".repeat(40), dirty: true };
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "fix", mode: "takeover", parentReceipt: state.receipts[0]!.ref });
  const start = state.receipts[0]!;
  state.receipts.unshift(receipt("fix", {
    id: "missing-result-complete", status: "blocked", parentReceipt: start.id,
    sourceCommit: "c".repeat(40), sourceTree: "d".repeat(40), createdAt: "2026-10-03T00:00:00Z",
    fields: { event: "phase-complete", result_missing: true },
  }));
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "fix", mode: "takeover", parentReceipt: state.receipts[0]!.ref });
  start.fields.fix_selection = { ...selection, authorization: null };
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
});

test.each(["integrated", "published", "cleanup_pending", "finished", "integration_uncertain"] as const)("optional fix cannot bypass %s finish recovery", finishState => {
  const state = reviewed("SUCCESS");
  state.receipts[0]!.fields.findings = [{ id: "N-1", severity: "low" }];
  state.receipts.unshift(receipt("finish", { status: "FINISH_FAILED", parentReceipt: "review-1", createdAt: "2026-10-02T00:00:00Z", fields: { event: "phase-complete", merged_commit: null, pushed: false } }));
  state.inspection!.finishState = finishState;
  state.inspection!.finishIntegrated = finishState !== "integration_uncertain";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "reconcile" });
  expect(recoveryDecision(ticket, snapshot, state).alternatives).toBeUndefined();
  // A later review must not hide the uncertain prior finish boundary.
  state.receipts.unshift(receipt("review", { id: "later-review", verdict: "SUCCESS", parentReceipt: "finish-1", createdAt: "2026-10-03T00:00:00Z", fields: { event: "phase-complete", findings: [{ id: "N-2", severity: "low" }] } }));
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "reconcile" });
});

test("successful optional fix always returns to fresh review", () => {
  const state = reviewed("SUCCESS");
  state.receipts[0]!.fields.findings = [{ id: "N-1", severity: "low" }];
  state.receipts.unshift(receipt("fix", { id: "optional-complete", parentReceipt: "review-1", createdAt: "2026-10-02T00:00:00Z" }));
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "begin" });
  state.inspection!.source.commit = "c".repeat(40);
  state.inspection!.source.tree = "d".repeat(40);
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
});

function approvedResolution(): TicketWorkflow {
  const state = reviewed("SUCCESS");
  const start = receipt("finish", {
    id: "finish-start", parentReceipt: state.receipts[0]!.id, status: "started", fields: {
      schemaVersion: "worktree-receipt/v4", event: "phase-start", authorized_operation_id: "operation",
      integration_resolution_authorization: "Prepare a separate candidate only.", launch_policy_ref: "policy.json",
    }
  });
  const outcome = { schemaVersion: "worktree-receipt/v4", failure_step: "prepare", merged_commit: null, pushed: false, ticket_completed: false, worktree_removed: false, workspace_closed: false };
  const result = receipt("finish", {
    id: "finish-result", parentReceipt: start.id, status: "blocked", fields: {
      ...outcome, event: "phase-result", delegation_contract: "worktree-delegated-phase/v1", run_id: "run", operation_id: "operation",
      session_id: "worker", launch_policy_ref: "policy.json", worker_model_ref: "model.json",
    }
  });
  const completion = receipt("finish", { id: "finish-complete", parentReceipt: result.id, status: "blocked", fields: { ...outcome, event: "phase-complete", worker_shutdown_ref: "shutdown.json" } });
  const approval = receipt("finish", {
    id: "resolution-approval", parentReceipt: completion.id, status: "approved", fields: {
      event: "operator-approval", authorization: "Approve exact candidate for review",
      source_candidate: { worktree: "/work/resolved", branch: "resolve/T-1", base_branch: "main", commit: "c".repeat(40), tree: "d".repeat(40) },
    }
  });
  for (const row of [start, result, completion]) Object.assign(row.fields, {
    receipt_id: row.id, parent_receipt: row.parentReceipt, phase: row.phase, status: row.status,
    source_commit: row.sourceCommit, source_tree: row.sourceTree, source_branch: row.sourceBranch, base_branch: row.baseBranch,
  });
  state.receipts.unshift(approval, completion, result, start);
  state.inspection!.finishState = "preintegration";
  state.inspection!.preintegration = [{
    start: start.id, result: result.id, completion: completion.id, runId: "run", operationId: "operation", shutdownRef: "shutdown.json",
    observedAt: "2026-10-01T00:00:05Z", baseRef: "refs/heads/main", baseAtStart: commit, baseAtShutdown: commit, baseCurrent: commit,
    remote: "origin", remoteRef: "refs/heads/main", remoteBefore: commit, remoteCurrent: commit,
  }];
  return state;
}

test("approved pre-integration resolution permits only fresh candidate review", () => {
  const state = approvedResolution();
  const decision = recoveryDecision(ticket, snapshot, state);
  expect(decision).toMatchObject({ action: "review", mode: "begin", parentReceipt: state.receipts[0]!.ref, requiredApproval: false });
  expect(decision.alternatives).toBeUndefined();
  state.inspection!.ownership = "unknown";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", requiredApproval: true });
  state.inspection!.worker = { runId: "worker", state: "active" };
  expect(recoveryDecision(ticket, snapshot, state).mode).toBe("observe");
});

test("approved resolution preserves prerequisite, history and completed-ticket gates", () => {
  const state = approvedResolution();
  expect(recoveryDecision({ ...ticket, blockedBy: ["missing"] }, snapshot, state).mode).toBe("blocked");
  expect(recoveryDecision({ ...ticket, status: "completed" }, snapshot, state)).toMatchObject({ action: "finish", mode: "reconcile" });
  state.inspection!.historyValid = false;
  expect(recoveryDecision(ticket, snapshot, state).mode).toBe("blocked");
});

test.each([
  ["missing result", (state: TicketWorkflow) => { state.receipts.splice(2, 1); }],
  ["missing delegated start", (state: TicketWorkflow) => { state.receipts.splice(3, 1); }],
  ["nondelegated result", (state: TicketWorkflow) => { delete state.receipts[2]!.fields.delegation_contract; }],
  ["unconfirmed observation", (state: TicketWorkflow) => { delete state.inspection!.preintegration; }],
  ["wrong observed run", (state: TicketWorkflow) => { state.inspection!.preintegration![0]!.runId = "other"; }],
  ["explicit uncertainty", (state: TicketWorkflow) => { state.inspection!.finishState = "integration_uncertain"; }],
  ["wrong operation", (state: TicketWorkflow) => { state.receipts[2]!.fields.operation_id = "other"; }],
  ["missing completion", (state: TicketWorkflow) => { state.receipts.splice(1, 1); }],
  ["missing shutdown", (state: TicketWorkflow) => { delete state.receipts[1]!.fields.worker_shutdown_ref; }],
  ["unknown publication", (state: TicketWorkflow) => { delete state.receipts[2]!.fields.pushed; }],
  ["published", (state: TicketWorkflow) => { state.receipts[2]!.fields.pushed = true; }],
  ["integrated", (state: TicketWorkflow) => { state.receipts[2]!.fields.merged_commit = commit; }],
  ["checkpoint", (state: TicketWorkflow) => { state.receipts[2]!.fields.checkpoint = "prepared"; }],
  ["later failure", (state: TicketWorkflow) => { state.receipts[2]!.fields.failure_step = "push"; }],
  ["legacy receipt", (state: TicketWorkflow) => { state.receipts[2]!.fields.schemaVersion = "worktree-receipt/v3"; }],
  ["missing authorization", (state: TicketWorkflow) => { delete state.receipts[0]!.fields.authorization; }],
  ["malformed candidate", (state: TicketWorkflow) => { (state.receipts[0]!.fields.source_candidate as Record<string, unknown>).commit = "missing"; }],
  ["different base", (state: TicketWorkflow) => { (state.receipts[0]!.fields.source_candidate as Record<string, unknown>).base_branch = "other"; }],
  ["observed integration", (state: TicketWorkflow) => { state.inspection!.finishIntegrated = true; }],
  ["pending PR", (state: TicketWorkflow) => { state.inspection!.finishState = "pending_pr"; }],
] as const)("approved resolution cannot bypass %s evidence", (_name, mutate) => {
  const state = approvedResolution();
  mutate(state);
  expect(recoveryDecision(ticket, snapshot, state).action).toBe("finish");
});

test("validated candidate transition retires only the closed pre-integration finish", () => {
  const state = approvedResolution();
  const approval = state.receipts[0]!;
  const start = receipt("review", { id: "resolution-review-start", parentReceipt: approval.id, status: "started", sourceCommit: "c".repeat(40), sourceTree: "d".repeat(40), sourceBranch: "resolve/T-1", fields: { event: "phase-start", source_transition: approval.id, worktree: "/work/resolved" } });
  state.receipts.unshift(start);
  state.inspection!.source = { state: "available", path: "/work/resolved", branch: start.sourceBranch, commit: start.sourceCommit, tree: start.sourceTree, dirty: false };
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "retry" });
  const result = receipt("review", { ...start, id: "resolution-review-result", parentReceipt: start.id, status: "completed", verdict: "SUCCESS", fields: { event: "phase-result" } });
  state.receipts.unshift(result);
  state.inspection!.artifacts.push({ receiptId: result.id, ref: "candidate-review.md", state: "readable", matchesSource: true });
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "review", mode: "reconcile" });
  state.receipts.unshift(receipt("review", { ...result, id: "resolution-review-complete", parentReceipt: result.id, verdict: undefined, fields: { event: "phase-complete" } }));
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "begin" });
  // A new finish epoch remains authoritative even when the previous one was independently closed.
  const current = state.receipts[0]!;
  state.receipts.unshift(receipt("finish", { id: "new-finish-start", parentReceipt: current.id, status: "started", fields: { event: "phase-start" } }));
  state.inspection!.finishState = "integration_uncertain";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "reconcile" });
  state.receipts.shift();
  state.inspection!.finishState = "preintegration";
  start.fields.source_transition = "unrelated";
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: "finish", mode: "reconcile" });
});

test.each(["submit", "finish"])("a delivered %s result reconciles without another mutation", phase => {
  const state = workflow([receipt(phase, { status: phase === "finish" ? "FINISHED" : "completed", fields: { event: "phase-result" } })], {
    finishVerified: phase === "finish", submission: { verified: true, merged: true },
  });
  expect(recoveryDecision(ticket, snapshot, state)).toMatchObject({ action: phase, mode: "reconcile" });
  expect(recoveryDecision(ticket, snapshot, state).reason).toContain("Do not repeat push, PR creation or merge");
  state.inspection!.ownership = "active";
  state.inspection!.finishVerified = false;
  expect(recoveryDecision(ticket, snapshot, state).mode).toBe("observe");
});
