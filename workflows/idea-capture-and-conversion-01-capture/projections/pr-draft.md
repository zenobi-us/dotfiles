# Capture and reopen an idea

## Current state
FIXED. Current source: `a0c482beedddd704c51d5c508b9a0fc9e38dc111`, tree `16431496d96f3d4f1ec0d46ae358403df2564d85`. Fresh review is required. Not merged or pushed. Ticket remains claimed.

## Problem and implementation
Capture preserves exact intent and authored metadata. The implementation snapshot retains the full original scope. The fix replaces relationship-array updates with explicit operations that preserve metadata and reject ambiguous selectors.

## Changed files and validation
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts

Public operations: 11 tests passed, 136 assertions. Scoped TypeScript passed. [Current fix snapshot](../artifacts/snapshots/pr-draft-fix-0011.md) records checks, changes, and limits.

## Review history
Initial launch failed before a reviewer target existed. Fresh retry returned FAILURE on old source `12489cabd906cd85dfcd00c1e818e7988a5df99c`. Standards had no findings. Spec reported SPEC-1. [Single immutable review](../artifacts/reviews/review-review-0008.md). [Review evidence](../artifacts/reviews/review-review-0008-evidence.log).

Resolved in fix-0011: SPEC-1. Remaining in fix scope: none. Latest historical verdict: FAILURE on old source only. Current-source verdict: pending fresh review.

## Supporting history
- [Implementation receipt](../events/implementation-0002.yaml)
- [Implementation snapshot](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [Failed review launch](../events/review-launch-failed-0006.yaml)
- [Fresh review start](../events/review-start-0007.yaml)
- [Review result](../events/review-0008.yaml)
- [Review completion](../events/review-complete-0009.yaml)
- [Prior review snapshot](../artifacts/snapshots/pr-draft-review-0008.md)
- [Fix authority](../events/fix-start-0010.yaml)
- [Fix result](../events/fix-0011.yaml)
- [Test log](../artifacts/snapshots/test-fix-0011.log)
- [TypeScript log](../artifacts/snapshots/typecheck-fix-0011.log)
- [Implementation log](implementation-log.md)

## Parent fix validation

The default 5-second per-test run timed out in three CLI-heavy cases. The same unmodified 11 cases passed with `--timeout 20000`: 136 assertions. Scoped TypeScript passed in the fixer session. Both parent logs remain available. Fixer pane closed; four tool-managed TypeScript processes remain. Fresh review is required.

- [Default-timeout log](../artifacts/snapshots/parent-fix-check-0012.log)
- [Passing explicit-timeout log](../artifacts/snapshots/parent-fix-check-timeout-0012.log)
- [Fix completion](../events/fix-complete-0012.yaml)
- [Shutdown observation](../artifacts/snapshots/fixer-shutdown-0012.json)
