# Capture and reopen an idea

## Current state

REVIEW_FAILED. Frozen commit: `12489cabd906cd85dfcd00c1e818e7988a5df99c`. Not merged or pushed. Ticket remains claimed.

## Implementation and changed files

[Implementation snapshot](../artifacts/snapshots/pr-draft-implementation-0002.md) retains the complete change list and original verification. [Current snapshot](../artifacts/snapshots/pr-draft-review-0008.md) records the review state.

## Validation

Parent acceptance check: ideas.test.ts passed 7 tests and 114 assertions. Reviewer checks passed, but public create/update/read reproductions demonstrated the blocking defect. [Command evidence](../artifacts/reviews/review-review-0008-evidence.log).

## Review history

Initial launch failed before a reviewer target existed. Fresh retry returned FAILURE: Standards has no findings; Spec has one blocker. [Single immutable review](../artifacts/reviews/review-review-0008.md).

## Findings

Resolved: none. Remaining: SPEC-1. Full finding details remain in the review artifact only.

## Receipts

- [Implementation](../events/implementation-0002.yaml)
- [Failed launch](../events/review-launch-failed-0006.yaml)
- [Fresh review start](../events/review-start-0007.yaml)
- [Review result](../events/review-0008.yaml)
- [Review completion](../events/review-complete-0009.yaml)

## Next action

Fix the current FAILURE finding in a fresh session after inspecting ownership and source. No source changes occurred during review.
