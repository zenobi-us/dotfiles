---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-01-capture
receipt_id: review-0008
source_commit: 12489cabd906cd85dfcd00c1e818e7988a5df99c
source_tree: 23617dd34aa1483d7e1b036057a6a1aa3a773541
---
# Capture and reopen an idea

## Summary and implementation

Add persistent idea capture and public record operations. Preserve original intent, stable concepts and separate suggestions. Use typed context resolution independently of ticket storage.

## Changed files and validation

[Implementation snapshot](pr-draft-implementation-0002.md) retains the complete changed-file list and original checks. Source remains frozen. Parent review check: ideas.test.ts passed 7 tests and 114 assertions. Reviewer checks passed; a separate public create/update/read reproduction demonstrated the blocking defect.

## Review history

Initial reviewer launch failed before creating a target. Retry completed with verdict FAILURE. Standards: no findings. Spec: one blocking finding.

## Resolved findings

None.

## Remaining findings

SPEC-1 remains open. See the single immutable [review artifact](../reviews/review-review-0008.md) for evidence and required changes.

## Merge status

Not merged or pushed. Ticket remains claimed. No source fixes were made during review.

## Supporting references

- [Implementation receipt](../../events/implementation-0002.yaml)
- [Review launch failure](../../events/review-launch-failed-0006.yaml)
- [Fresh review start](../../events/review-start-0007.yaml)
- [Review result](../../events/review-0008.yaml)
- [Parent review completion](../../events/review-complete-0009.yaml)
- [Review evidence](../reviews/review-review-0008-evidence.log)
- [Parent check](parent-review-check-0009.log)

## Next action

Use a fresh fix session for the current FAILURE findings. Reinspect ownership, reservations and source before dispatch.
