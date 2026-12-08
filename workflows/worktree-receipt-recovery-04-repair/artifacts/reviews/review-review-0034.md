# Review review-0034

## Verdict

FAILURE

Timestamp: 2026-12-08T10:01:38.728Z.
Ticket: `tracker/tickets/worktree-receipt-recovery-04-repair.md` (local-markdown).
Publication checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`.
Branch: `resolve/worktree-receipt-recovery-04-repair`; base: `master`.
Frozen source: `7603eac6685cb5abe2516759c4a7f8a6f50e3050`.
Frozen tree: `b57c7b947a97f992a61f9e5aeed25fc2d1ccde36`.
Review base: `504fbca92b370849a8a91d6c2c71a2be8efcb22e`.
Merge parents: `80c2ed0da4ad567faf9ca614b076e6f6a7af24be`, `ce022165b1ddd375010716b2149cebee4f46f694`.

## Scope

Actual comparison: `git diff --no-renames 504fbca92b370849a8a91d6c2c71a2be8efcb22e 7603eac6685cb5abe2516759c4a7f8a6f50e3050`. Additive task changes were also compared with current-base parent ce022165. Inherited unrelated base files were excluded. Previous review-0027 is evidence only.

- `mise.toml`
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/publication-lock.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts`
- `workflows/worktree-receipt-recovery-04-repair/artifacts/snapshots/resolution-pending-0031.json`
- `workflows/worktree-receipt-recovery-04-repair/events/resolution-blocked-0031.yaml`

## Standards

FAILURE: one documented validation-contract violation. The repair publisher validates the holder envelope and live checkout, but omits the shared parent/source relationship check used by the normal writer and inspector. A holder bound to another valid checkout in the same repository can therefore append successfully and immediately invalidate inspection. No additional blocking standards findings. Reviewed additive changes against ce022165b1ddd375010716b2149cebee4f46f694, with the requested actual diff scope. The workflow records absent only from old source are not integration deletions. Historical readers and the v4 writer remain. Validation was static source and contract inspection; tests were not run, as instructed.

### STD-01 — medium

- ADR: None; receipts.md sections Receipt validation and Approved source candidates; initiative Implementation Decisions requires one validator for publication and inspection.
- File: `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts:150`.
- Description: appendApprovedRepair checks the unique tip and chronology, but never checks the new holder against the effective parent with receiptParentIssues. Its source checks only require an internally consistent checkout in the selected Git repository. An approval receipt can therefore identify another valid checkout/branch, pass these checks, and append. Inspection then rejects that v4 holder with invalid_source_transition because operator-approval cannot authorize its own source transition. Normal write-result.ts applies receiptParentIssues before publication; this new publication interface bypasses that documented shared contract.
- Required change: Before publishing the holder, validate it against the effective, path-corrected history tip through the shared parent/source validator. Preserve existing supplements when constructing effective history. Reject invalid holder relationships before publishing any repair event.
- Validation: Add a repair.test.ts case with an unblocked plan and a holder identifying another live same-repository checkout/branch. Assert rejection before append and unchanged original bytes. Retain the approved repair-through-inspection cases. Run bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts.

## Spec

FAILURE: one publication/inspection mismatch. Repair evidence, exact-plan checks, shared publication locking, retained legacy supplements, and original-byte preservation are implemented. However, apply can append a repair holder that inspection immediately rejects. Review compared additive changes against current base ce022165b1ddd375010716b2149cebee4f46f694. Inherited v4 output and base-only publication records are not findings. Validation: static source and regression-test review only; parent owns test execution. LSP references were unavailable because the server could not locate TypeScript.

### SPEC-01 — P1

- ADR: None applicable
- File: `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts:149`.
- Description: appendApprovedRepair checks the holder's live source, parent ID, and chronology, but never applies receiptParentIssues to the proposed holder and effective parent. For example, an approved holder can name another live linked source checkout or a different base_branch. All current apply checks accept that holder. Inspection then reports invalid_source_transition through receipt-diagnostics.ts:28 because operator-approval cannot authorize its own source transition. A review-phase holder using an advanced current HEAD has the same mismatch. The immutable append leaves history blocked, and planning another repair reports the invalid holder. The initiative requires: "Reject inconsistent receipts before publication or successful delivery." It also requires: "Use one validation contract at publication and inspection." The ticket requires: "Let inspection consume supported repairs. Keep ambiguous source identity blocked. Do not alter recorded outcomes or invent source execution evidence."
- Required change: Before publishing either repair artifact or event, validate the proposed holder against its effective, supplemented history-tip parent with the same relationship diagnostics used by normal publication and inspection. Reject unsupported source or base changes without appending history.
- Validation: Add focused cases for a holder with a changed linked checkout, changed base_branch, and a frozen review-phase commit mismatch. Each must reject before append and preserve all original event bytes. Keep an accepted holder-to-inspection case. Tests were not run, as instructed.

## Cross-interface integration hazards

The two findings concern one root cause. They remain separate axis results. Repair publication bypasses the parent relationship check used by normal publication and inspection. A successful append can therefore create invalid history. In repair.ts:123-183, no call checks the proposed holder against its effective parent. receipt-diagnostics.ts:28 rejects changed source identity. source-transition.ts:17 includes base_branch and checkout changes. source-transition.ts:22 permits transitions only on a fresh review phase-start, not an operator-approval. Existing passing tests do not cover these holder mismatches. This blocks completion.

Shared publication locking, exact plan inventory checks, native launch evidence and retained supplements passed scoped tests. The current-base v4 writer and legacy readers remain. Marketplace/plugin versions align at developer 0.2.97 and agent-core 0.1.50. Base-only publication events are not deletions in the three-way integration. No related ADR appears in the authoritative ADR index.

Parent review-start-0033 records scoped ownership and a fresh cross-stream inventory with no hard blockers or proposed reservations. It notes incomplete retained inventory. This session attempted another read-only coordination command; it timed out after 30 seconds. That timeout does not establish compatibility or invalidate the frozen source review. Parent must recheck moving-base integration before finish.

## Validation

All commands ran in the frozen source workspace with BUN_OPTIONS=--install=fallback and an explicit isolated temporary XDG_STATE_HOME. No source files were changed.

- repair.test.ts, receipt-size.test.ts, receipt-policy.test.ts: 22 passed, 0 failed; 103 assertions; 16.31 seconds.
- muxer-subagents/scripts/spawn.test.ts in a separate Bun process: 27 passed, 0 failed; 77 assertions; 3.21 seconds.
- inspect.test.ts filtered by history supplements|input refs|finish workspace repairs|relocation supplements: 4 passed, 0 failed; 78 assertions; 1.323 seconds.

Acceptance coverage includes approved CLI repair through inspection, ambiguity rejection, changed receipt and evidence checksums, stale multi-target no partial append, concurrent approvals, normal writer lock ordering, original-byte preservation, native production manifest binding, retained source ancestry, removed source history and retained supplement consumers. These passes do not refute the uncovered holder-validation findings.

Required integration commands:

- `env BUN_OPTIONS=--install=fallback mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-size.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-policy.test.ts`
- `env BUN_OPTIONS=--install=fallback mise exec -- bun test mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.test.ts`
- `env BUN_OPTIONS=--install=fallback mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts --test-name-pattern history supplements|input refs|finish workspace repairs|relocation supplements`

## Nested sessions and shutdown

Both axes used fresh independent depth-2 sessions through the muxer router. Standards run f19e4d4e-768e-4771-8de7-78416bcfc8c3; Spec run 2b2afeb3-4f2c-4166-98e6-7fcb04796527. Both delivered source-bound code-review-axis/v1 results. Result-delivery verified and acknowledged both payload hashes. Both normal child closures completed; both resource observations report shutdown confirmed. No source edits, commits, merges, push, tracker comments or projections were made. Test state is disposable.

## Axis totals

Standards: 1 finding, worst medium. Spec: 1 finding, worst P1.


