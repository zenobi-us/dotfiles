---
receipt_id: fix-0024
schemaVersion: worktree-pr-draft/v1
source_commit: 80c2ed0da4ad567faf9ca614b076e6f6a7af24be
source_tree: 653592420c3fe7b4f33670484c392ee13bd81997
type: Concept
workflow_id: worktree-receipt-recovery-04-repair
---

# Metadata fix: worktree-receipt-recovery-04-repair

## Ticket and problem

Ticket: `tracker/tickets/worktree-receipt-recovery-04-repair.md`.
The approved candidate omitted six immutable finish records and downgraded generated views.

## Implementation

Restore only the six authoritative publication-checkout files. Their bytes match frozen review base `78c6b059cd20e8f7f8ddd87d2f7f949a31e33435`.
Upgrade source views through installed `write-view.ts`. Retain `finish-failed-0018` and `FINISH_FAILED`; clear the stale current SUCCESS.
Product code and all existing historical bytes remain unchanged. Source is frozen at commit `80c2ed0da4ad567faf9ca614b076e6f6a7af24be`, tree `653592420c3fe7b4f33670484c392ee13bd81997`.
New lifecycle records remain only in the publication checkout. Normal three-way integration retains base-only additions.

## Changed files

- `workflows/worktree-receipt-recovery-04-repair/artifacts/evidence/candidate-focused-check-0018.log`.
- `workflows/worktree-receipt-recovery-04-repair/artifacts/evidence/candidate-history-check-0018.log`.
- `workflows/worktree-receipt-recovery-04-repair/artifacts/snapshots/finish-blocked-0018.json`.
- `workflows/worktree-receipt-recovery-04-repair/events/finish-approval-0016.yaml`.
- `workflows/worktree-receipt-recovery-04-repair/events/finish-failed-0018.yaml`.
- `workflows/worktree-receipt-recovery-04-repair/events/finish-start-0017.yaml`.
- `workflows/worktree-receipt-recovery-04-repair/manifest.yaml`.
- `workflows/worktree-receipt-recovery-04-repair/projections/latest-status.yaml`.

## Validation

- Six byte and SHA-256 comparisons against both publication files and frozen review base passed.
- Both owning schema validators passed. Retained receipt parents and artifact checksums passed.
- Narrow view-contracts tests: 2 passed, 0 failed; 28 unrelated tests filtered out.
- Commit hooks ran through the selective commit operation.
- Earlier product checks were not rerun for this metadata-only change.

## Review history

- [review-0007: FAILURE](../reviews/review-review-0007.md), consumed by the earlier product fix.
- [review-0014: SUCCESS](../reviews/review-review-0014.md), valid only for its old source.
- [review-0021: FAILURE](../reviews/review-review-0021.md), consumed by this metadata fix.

## Findings and questions

Resolved: STD-1, STD-2, SPEC-1. Remaining findings: none from the consumed review.
Open questions: none. Latest review verdict: FAILURE on the previous candidate; the new commit requires independent review.
Merge status: not merged or pushed. Parent owns completion, review and finish.

## Inputs and outputs

- [Review receipt](../../events/review-0021.yaml).
- [Parent fix start](../../events/fix-start-0023.yaml).
- [Fix result](../../events/fix-0024.yaml).
- [Metadata validation](../evidence/metadata-check-fix-0024.log).
- [View-contracts validation](../evidence/view-contracts-fix-0024.log).
- Historical finish records: [approval](../../events/finish-approval-0016.yaml), [start](../../events/finish-start-0017.yaml), [failure](../../events/finish-failed-0018.yaml).
- Historical artifacts: [focused check](../evidence/candidate-focused-check-0018.log), [history check](../evidence/candidate-history-check-0018.log), [blocked snapshot](finish-blocked-0018.json).

