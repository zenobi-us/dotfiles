import { expect, test } from "bun:test";
import { join } from "node:path";
import { fixSelectionInputs, fixSelectionOutcome, selectFixFindings, validateFixResult, type FindingReview } from "./fix-findings";

const commit = "a".repeat(40), tree = "b".repeat(40);
const review: FindingReview = {
  id: "review", ref: "events/review.yaml", verdict: "FAILURE", sourceCommit: commit, sourceTree: tree, sourceBranch: "feature",
  outputs: ["artifacts/reviews/review.txt"], fields: {
    findings: [{ id: "B-1", severity: "high", blocking: true }, { id: "N-1", severity: "low", blocking: false }, { id: "N-2", severity: "info", blocking: false }],
    outputs: [{ kind: "review", ref: "artifacts/reviews/review.txt", sha256: "c".repeat(64), bytes: 42, media_type: "text/plain" }],
  },
};
const bound = { review_ref: review.ref, source_commit: commit, source_tree: tree, source_branch: review.sourceBranch, selected_finding_ids: ["N-1"], authorization: "Fix the previously enumerated N-1." };

test("FAILURE selects blockers by default and adds only explicitly selected optional findings", () => {
  expect(selectFixFindings(review)).toMatchObject({ review_verdict: "FAILURE", selected_finding_ids: ["B-1"], optional_finding_ids: [], unselected_finding_ids: ["N-1", "N-2"], authorization: null });
  expect(selectFixFindings(review, bound)).toMatchObject({ review_verdict: "FAILURE", selected_finding_ids: ["B-1", "N-1"], optional_finding_ids: ["N-1"], unselected_finding_ids: ["N-2"], authorization: bound.authorization });
  expect(review.fields.findings).toEqual([{ id: "B-1", severity: "high", blocking: true }, { id: "N-1", severity: "low", blocking: false }, { id: "N-2", severity: "info", blocking: false }]);
});

test("optional selection rejects absent consent, duplicate, unknown, empty and mismatched source IDs", () => {
  for (const [mutation, message] of [
    [{ authorization: undefined }, /explicit user authorization/],
    [{ selected_finding_ids: ["N-1", "N-1"] }, /unique/],
    [{ selected_finding_ids: ["unknown"] }, /unknown/],
    [{ selected_finding_ids: [] }, /empty/],
    [{ review_ref: "other-review" }, /consumed review or source/],
    [{ source_commit: "d".repeat(40) }, /consumed review or source/],
    [{ source_tree: "d".repeat(40) }, /consumed review or source/],
    [{ source_branch: "other" }, /consumed review or source/],
  ] as const) expect(() => selectFixFindings(review, { ...bound, ...mutation })).toThrow(message);
});

test("SUCCESS selection preserves verdict and rejects an empty no-op or blocking contradiction", () => {
  const success = { ...review, verdict: "SUCCESS", fields: { ...review.fields, findings: [{ id: "N-1", severity: "low" }] } };
  expect(selectFixFindings(success, bound)).toMatchObject({ review_verdict: "SUCCESS", selected_finding_ids: ["N-1"] });
  expect(() => selectFixFindings(success)).toThrow(/authorization/);
  expect(() => selectFixFindings({ ...success, fields: { findings: [] } }, { ...bound, selected_finding_ids: [] })).toThrow(/empty/);
  expect(() => selectFixFindings({ ...review, verdict: "SUCCESS" }, bound)).toThrow(/blocking findings/);
});

test("explicit review classification preserves arbitrary source severity and rejects ambiguous coverage", () => {
  const classified = { ...review, fields: { ...review.fields, findings: [{ id: "B-1", severity: "medium" }, { id: "N-1", severity: "style" }], blocking_finding_ids: ["B-1"], non_blocking_finding_ids: ["N-1"] } };
  expect(selectFixFindings(classified, bound).selected_finding_ids).toEqual(["B-1", "N-1"]);
  expect(() => selectFixFindings({ ...classified, fields: { ...classified.fields, non_blocking_finding_ids: ["B-1"] } }, bound)).toThrow(/exactly once/);
  expect(() => selectFixFindings({ ...review, fields: { findings: [{ id: "N-1", severity: "maybe" }] } }, bound)).toThrow(/unclassified/);
  for (const severity of ["medium", "P2", "high"]) {
    const success = { ...review, verdict: "SUCCESS", fields: { findings: [{ id: "N-1", severity }] } };
    expect(selectFixFindings(success, bound).selected_finding_ids).toEqual(["N-1"]);
    expect(success.fields.findings[0]?.severity).toBe(severity);
  }
});

test("fix results retain selection, exact evidence and resolved/unresolved/unselected distinctions", () => {
  const selection = selectFixFindings(review, bound), start = { ...fixSelectionOutcome(selection), inputs: fixSelectionInputs(review, []) };
  const result = { ...start, status: "blocked", resolved_finding_ids: ["B-1"], unresolved_finding_ids: ["N-1"] };
  expect(() => validateFixResult(result, start)).not.toThrow();
  for (const mutation of [
    { fix_selection: { ...selection, review_ref: "other" } },
    { consumed_review_receipts: [] },
    { unselected_finding_ids: [] },
    { inputs: [] },
    { resolved_finding_ids: ["B-1", "N-2"] },
    { unresolved_finding_ids: ["B-1"] },
    { unresolved_finding_ids: [] },
    { status: "completed" },
  ]) expect(() => validateFixResult({ ...result, ...mutation }, start)).toThrow();
  expect(() => validateFixResult({ ...result, status: "completed", resolved_finding_ids: ["B-1", "N-1"], unresolved_finding_ids: [] }, start)).not.toThrow();
});

test("optional dispatch and typed handoff enforce approval before policy capture and preserve recovery", async () => {
  const child = Bun.spawn([process.execPath, "--install=fallback", join(import.meta.dir, "fix-findings.fixture.ts")], { stdout: "pipe", stderr: "pipe", env: { ...process.env, RESULT_DELIVERY_CONTEXT: undefined, MUXER_SUBAGENT_ROLE: undefined, MUXER_SUBAGENT_RUN_ID: undefined, MUXER_SUBAGENT_PARENT_RUN_ID: undefined, MUXER_SUBAGENT_DEPTH: undefined } });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  expect(code, stdout + stderr).toBe(0);
  expect(stdout).toContain("Optional finding dispatch and handoff passed");
}, 10_000);
