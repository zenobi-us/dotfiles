---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-01-capture
receipt_id: fix-0029
source_commit: 1493e948121e18729d1fcff3574fde25b3067b9b
source_tree: ed2cfb3ce73e5be8f1a7c1523a241bf89f3cd676
---
# Capture and reopen an idea

## Current state

FIXED on commit `1493e948121e18729d1fcff3574fde25b3067b9b`, tree `ed2cfb3ce73e5be8f1a7c1523a241bf89f3cd676`. Pending fresh independent review. Not merged or pushed. Ticket remains claimed. The previous FAILURE applies only to 81c2ea4ae5a8c62978552e457ea7faffe4c9e91f.

## Correction

Consumed [review-0026](../../events/review-0026.yaml) and [review completion](../../events/review-complete-0027.yaml) under [fix-start-0028](../../events/fix-start-0028.yaml). Resolved STD-04 in this fix scope. Retained concept nodes follow stable IDs across approved wording and order changes. Retained relationship nodes survive explicit add, update and remove. Validation and prior metadata protections remain unchanged. Full findings remain in the [immutable review](../reviews/review-review-0026.md).

## Changed files

- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts

## Validation

Public ideas.test.ts passed 17 tests and 298 assertions with --timeout 20000. Scoped TypeScript passed without diagnostics. Checks ran after the final source edit. The commit contains those checked bytes. Public tests cover wording, ordering, nested metadata, block and inline comments, retained canonical/unresolved relationships, selected removal, metadata attacks, selector rejection, public results and human references.

- [Public test log](test-fix-0029.log)
- [TypeScript log](typecheck-fix-0029.log)
- [Source-bound commands](validation-fix-0029.json)

## History

Original implementation: [implementation-0002](../../events/implementation-0002.yaml). Earlier corrections: [fix-0011](../../events/fix-0011.yaml), [fix-0017](../../events/fix-0017.yaml), [fix-0023](../../events/fix-0023.yaml). Earlier reviews: [review-0008](../reviews/review-review-0008.md), [review-0014](../reviews/review-review-0014.md), [review-0020](../reviews/review-review-0020.md), [review-0026](../reviews/review-review-0026.md). Earlier resolved findings: SPEC-1, STD-01, STD-02, STD-03. No unresolved finding remains in this fix scope. This correction does not establish review acceptance.

## Questions and limits

No open questions. No broad suites, slow benchmarks or known default-timeout runs repeated. Existing capture-session evidence remains historical; this fix ran public CLI create/update/read cases. No new live capture session or UI check was needed for YAML persistence. Unrelated domain-modeling/research import failures remain out of scope. Inventory remains incomplete for unrelated missing checkouts and legacy goal records.

No application services or child agents started. Tool-managed language servers remain untouched. Parent owns pane shutdown, workflow/tracker commits, and the next review dispatch. Source is frozen.

## Outputs

- [Fix result](../../events/fix-0029.yaml)
- [Phase context](phase-context-fix-0029.json)
- [PR projection](../../projections/pr-draft.md)
- [Implementation log](../../projections/implementation-log.md)
- [Latest status](../../projections/latest-status.yaml)
