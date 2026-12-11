---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-01-capture
receipt_id: fix-0023
source_commit: 81c2ea4ae5a8c62978552e457ea7faffe4c9e91f
source_tree: 773fc24e2edb7bbe4039fa4e17ec7036d583e6fe
---
# Capture and reopen an idea

## Current state

FIXED; pending fresh independent review. Source commit: `81c2ea4ae5a8c62978552e457ea7faffe4c9e91f`. Source tree: `773fc24e2edb7bbe4039fa4e17ec7036d583e6fe`. Ticket remains claimed. No merge, push, tracker mutation, or publication-store commit ran.

## Ticket and problem

[Canonical ticket](../../../tracker/tickets/idea-capture-and-conversion-01-capture.md) requests bounded capture, exact original wording, stable concept identities, separate suggestions, cross-session reads, and preserved authored metadata.

## Implementation and changed files

Concept wording/order corrections now copy only submitted text onto the saved concept selected by stable ID. Saved unknown metadata remains unchanged. New unknown submitted fields do not enter the saved record. The fix keeps relationships and public result behavior unchanged.

- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts

## Validation

- Public create/update/read, relationship selectors/removal, human references, and write-result tests: 15 passed, 206 assertions; exit 0. [Test log](../artifacts/snapshots/test-fix-0023.log).
- Scoped TypeScript: exit 0. [TypeScript log](../artifacts/snapshots/typecheck-fix-0023.log).
- New regression covers conflicting null metadata, nested object replacement, new unknown fields, wording correction, and reordered stable IDs. Full-record comparisons preserve the original, suggestions, and relationships.
- [Exact commands and source identity](../artifacts/snapshots/validation-fix-0023.json). Checks ran after the final source edit. No source edits followed. No broad boundary run repeated.

## Review and fix history

Initial reviewer launch failed before target creation. [review-0008](../artifacts/reviews/review-review-0008.md) returned FAILURE on 12489cab. [fix-0011](../events/fix-0011.yaml) resolved SPEC-1 with explicit relationship operations. [review-0014](../artifacts/reviews/review-review-0014.md) returned FAILURE on a0c482be. [fix-0017](../events/fix-0017.yaml) resolved STD-01 and STD-02. [review-0020](../artifacts/reviews/review-review-0020.md) returned FAILURE on 5615efd4 with STD-03; Spec had no blocker. Its extra boundary run timed out and remains uncounted. Full findings remain only in their immutable review artifacts.

This fix consumes [review-0020 receipt](../events/review-0020.yaml), [review-complete-0021](../events/review-complete-0021.yaml), and [fix-start-0022](../events/fix-start-0022.yaml). Resolved in this fix scope: STD-03. Prior fixes remain intact: SPEC-1, STD-01, STD-02. Unresolved fix-scope findings: none. No review verdict applies to the new source. Latest historical reviewer verdict: FAILURE on 5615efd4.

## Receipts and supporting artifacts

- [Original implementation](../events/implementation-0002.yaml)
- [Previous draft](../artifacts/snapshots/pr-draft-review-0020.md)
- [Fix result](../events/fix-0023.yaml)
- [Phase context](../artifacts/snapshots/phase-context-fix-0023.json)

## Questions, limits, and cleanup

No open questions. No application service or subagent started. CLI children exited with their checks. Harness-managed language servers remain untouched. Parent owns fixer pane shutdown and workflow/tracker commits. Source remains frozen for fresh review.

## Parent validation and handoff

Parent rerun passed 15 tests and 206 assertions with `--timeout 20000`. Verified authoritative result, twenty-one referenced file hashes and exact clean source. [Parent check](../artifacts/snapshots/parent-fix-check-0024.log), [completion](../events/fix-complete-0024.yaml), [shutdown observation](../artifacts/snapshots/fixer-shutdown-0024.json). Fixer pane closed; tool-managed TypeScript cleanup remains pending. No source review verdict applies yet.
