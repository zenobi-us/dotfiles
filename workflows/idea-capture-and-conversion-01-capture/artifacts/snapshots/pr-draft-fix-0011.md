---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-01-capture
receipt_id: fix-0011
source_commit: a0c482beedddd704c51d5c508b9a0fc9e38dc111
source_tree: 16431496d96f3d4f1ec0d46ae358403df2564d85
---
# Capture and reopen an idea: SPEC-1 fix

## Ticket and problem
[Canonical ticket](../../../../tracker/tickets/idea-capture-and-conversion-01-capture.md). Approved relationship corrections must preserve unknown authored metadata.

## Changes
Relationship updates now use explicit add, update, and remove lists. Corrections merge known fields into exactly one selected saved relationship. Canonical selectors use kind and ref. Unresolved selectors use kind and saved name. Ambiguous, unmatched, conflicting, and replacement-array requests reject before saving. Unknown metadata survives retained relationships.

- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts

## Checks
Public create/update/read tests: 11 passed, 0 failed, 136 assertions. Includes canonical corrections, unresolved renames, ambiguous selectors, unchanged bytes on rejection, explicit removal, and additions. Scoped TypeScript passed.

- [Test log](test-fix-0011.log)
- [TypeScript log](typecheck-fix-0011.log)
- [Retained scoped configuration](typecheck-config-implementation-0002.json)

## Findings and review history
Resolved: SPEC-1. Unresolved: none in this fix scope. Fresh review is required; no verdict applies to the new source yet. The prior FAILURE applies only to commit 12489cabd906cd85dfcd00c1e818e7988a5df99c and tree 23617dd34aa1483d7e1b036057a6a1aa3a773541. Standards had no findings.

Initial review launch failed before a reviewer target existed. Fresh review produced the single immutable finding record. This fix consumes review-0008 without replacing that history.

## Consumed and produced records
- [Implementation receipt](../../events/implementation-0002.yaml)
- [Original implementation snapshot](pr-draft-implementation-0002.md)
- [Failed review launch](../../events/review-launch-failed-0006.yaml)
- [Review result](../../events/review-0008.yaml)
- [Review completion](../../events/review-complete-0009.yaml)
- [Single immutable review](../reviews/review-review-0008.md)
- [Review evidence](../reviews/review-review-0008-evidence.log)
- [Prior review snapshot](pr-draft-review-0008.md)
- [Fix authority](../../events/fix-start-0010.yaml)
- [Fix result](../../events/fix-0011.yaml)
- [Current draft projection](../../projections/pr-draft.md)
- [Implementation log](../../projections/implementation-log.md)

## Limits and status
No merge, push, tracker-state change, or workflow change in capture behavior. No service was started. The assigned pane remains for parent closure. Unrelated checkouts and processes were not inventoried or changed. Prior unrelated bundle-wide TypeScript failures remain outside this scope. No open questions.
