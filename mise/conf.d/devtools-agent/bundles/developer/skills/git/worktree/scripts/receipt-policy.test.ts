import { expect, test } from "bun:test";
import { validateReceiptContract } from "./receipt-contract";

const source = "1".repeat(40), base = "2".repeat(40), merged = "3".repeat(40), tree = "4".repeat(40);
function published(): Record<string, unknown> {
  return {
    schemaVersion: "worktree-receipt/v4", phase: "finish", status: "FINISHED",
    source_commit: source, source_tree: tree, base_branch: "main",
    reviewed_source_commit: source, reviewed_source_tree: tree, review_receipt: "review-1",
    base_before: base, expected_merge_tree: tree, integration_method: "squash", integration_via: "pull-request",
    merged_commit: merged, merged_tree: tree, merged_parents: [base],
    candidate_branch: "integration/test", candidate_workspace: "/candidate",
    remote: "origin", remote_ref: "refs/heads/main", pushed: true, ticket_completed: true,
    worktree_removed: true, workspace_closed: true,
    pull_request_url: "https://github.com/example/repo/pull/7", pull_request_number: 7,
    pull_request_head: source, pull_request_base: "main", pull_request_state: "merged", pull_request_merge_commit: merged,
    validation_results: [{ argv: ["bun", "test"], cwd: "/candidate", exit_code: 0, source_commit: merged, source_tree: tree }],
  };
}

test("a published PR receipt binds its host identity to reviewed source and actual integration", () => {
  validateReceiptContract(published());
  for (const override of [
    { pull_request_state: "open" }, { pull_request_head: base }, { pull_request_base: "release" },
    { pull_request_merge_commit: source }, { pull_request_number: 0 }, { pull_request_url: "file:///tmp/pr" },
  ]) expect(() => validateReceiptContract({ ...published(), ...override })).toThrow("merged PR matching");
});

test.each(["pushed", "ticket_completed", "worktree_removed", "workspace_closed"])("a pending PR cannot claim %s", (field) => {
  const pending = { schemaVersion: "worktree-receipt/v4", phase: "finish", status: "blocked", integration_via: "pull-request" };
  validateReceiptContract(pending);
  expect(() => validateReceiptContract({ ...pending, [field]: true })).toThrow("pending pull request");
});

test("historical direct receipts do not require PR evidence", () => {
  const receipt = published();
  delete receipt.integration_via;
  for (const key of Object.keys(receipt)) if (key.startsWith("pull_request_")) delete receipt[key];
  validateReceiptContract(receipt);
  for (const integration_via of ["invalid", null]) expect(() => validateReceiptContract({ ...receipt, integration_via })).toThrow("integration_via");
});
