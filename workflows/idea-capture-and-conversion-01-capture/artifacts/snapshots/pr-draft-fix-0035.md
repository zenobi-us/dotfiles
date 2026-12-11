---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-01-capture
receipt_id: fix-0035
source_commit: 976e7a208089f9672b74a16bbc0603df6b09d74a
source_tree: 2136087ea406a6d4065ab3e58799bde7b1db3223
---
# Capture and reopen an idea

## Current state

FIXED on commit `976e7a208089f9672b74a16bbc0603df6b09d74a`, tree `2136087ea406a6d4065ab3e58799bde7b1db3223`. Fresh independent review is required. No merge or push ran. The ticket remains claimed.

## Correction

Consumed [review-0032](../../events/review-0032.yaml), [completion](../../events/review-complete-0033.yaml), and [fix authority](../../events/fix-start-0034.yaml). Resolved STD-05 in this fix scope. Full findings remain in the [immutable review](../reviews/review-review-0032.md).

Retained suggestions keep their saved YAML scalar nodes. The existing sequence keeps its comments. Only additions create nodes. Duplicate strings select the first unmatched saved occurrence in original order. Removing a duplicate removes the last unmatched occurrence and its own comments. No suggestion IDs or schema changes were added. Concept and relationship protections remain unchanged.

## Changed files

- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts

## Validation

Checks ran after the final source edit. The commit contains the checked bytes. Public ideas.test.ts passed 18 tests and 383 assertions with --timeout 20000. Scoped TypeScript passed without diagnostics.

Public create/read/approved-update/read verifies sequence, block and inline comments; append; reorder; duplicate strings; removal of the second duplicate; unrelated title changes; unknown metadata; original text; body; and persisted source. An identical no-op preserves exact bytes and returns changes:null and publication:null. Existing concept, relationship, selector and public-output tests passed.

- [Exact commands and source binding](validation-fix-0035.json)
- [Public tests](test-fix-0035.log)
- [Scoped TypeScript](typecheck-fix-0035.log)

## History

[Original implementation](../../events/implementation-0002.yaml). [Previous correction](pr-draft-fix-0029.md). Earlier corrections SPEC-1 and STD-01 through STD-04 remain intact. All previous reviews and snapshots remain historical and unchanged.

## Questions and limits

No open question or unresolved finding remains in this fix scope. This fix does not establish review acceptance. No whole suite, default-timeout run, live capture session, or UI check ran. Public CLI cases provide persistence evidence. Existing capture-session evidence remains historical. Unrelated bundle import failures remain out of scope. Inventory limitations from unrelated missing checkouts and legacy goals remain.

No application service or nested agent started. Tool-managed language servers remain untouched. The parent owns this pane, acknowledgement, workflow commits and the next review dispatch.

## Outputs

- [Fix result](../../events/fix-0035.yaml)
- [Phase context](phase-context-fix-0035.json)
- [PR projection](../../projections/pr-draft.md)
- [Implementation log](../../projections/implementation-log.md)
- [Latest status](../../projections/latest-status.yaml)
