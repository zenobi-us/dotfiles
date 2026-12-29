---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-06-to-tickets
receipt_id: start-result-9cc9a64b-e23a-4f83-93aa-7971c19fe3fb
source_commit: 01fa62976d7344a981a2e8e0af8282cc1c83191a
source_tree: 029e0677ffc36908471106aa682a7ea4886bd871
---

# Convert a canonical idea directly into tickets

## Ticket and problem

[Canonical ticket](../../../tracker/tickets/idea-capture-and-conversion-06-to-tickets.md). Ideas need approved executable-ticket conversion without a forced initiative or implementation workflow.

## Implementation

- Add explicit canonical-idea /to-tickets conversion with complete breakdown approval, separate from persisted concept-coverage confirmation.
- Extend the normal destination writer for whole-plan create/update, optional existing-initiative membership and exact partial persistence outcomes.
- Reuse complete membership and dependency validators over proposed records before any write. Preserve existing IDs, work state, metadata, intent, comments, specification and unrelated children.
- Require containing-initiative publication for ticket coverage, including split stores. Parentless tickets remain valid and need no initiative.
- Fix the shared named-section updater so adding a missing section preserves frontmatter, intent and discussion.

## Changed files

- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/coverage.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/tasks/initiative.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/coverage.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/coverage.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/destinations.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-markdown.mq`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-migration.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/to-tickets/references/idea-conversion.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/to-tickets/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`

## Validation

39 conversion/graph tests and five affected record callers pass. The actual CLI bundle, release metadata and owner contract checks pass. Genuine separate breakdown and coverage approvals produced done 2/2 through later public reads for parentless and existing-initiative mixed plans. All destination work states remain unclaimed. Acceptance is local-only, not remotely pushed. Actual-module typing retains three unchanged preintegration diagnostics. Full records legacy identity baseline was not rerun. See [immutable evidence](../artifacts/evidence/9cc9a64b-e23a-4f83-93aa-7971c19fe3fb/implementation-evidence.md).

## Review history and findings

Initial implementation-local review identified Markdown ownership and containing-initiative publication defects. Both were fixed and their regression cases pass. Final local Standards and Spec reviewers inspected 01fa62976d7344a981a2e8e0af8282cc1c83191a; both pass. Standards retains one optional low-severity parent-navigation duplication smell. No independent worktree review verdict exists. See [final local review](../artifacts/evidence/9cc9a64b-e23a-4f83-93aa-7971c19fe3fb/local-review-final.md).

## Open questions and merge state

No unresolved product questions. Source remains committed, clean, unintegrated and unpushed. Parent owns independent review and any later integration. No generated tickets were claimed, implemented, reviewed or finished.

## Receipts and evidence

- Authorized parent: start-0002.
- Implementation result: ../events/start-result-9cc9a64b-e23a-4f83-93aa-7971c19fe3fb.yaml.
- Genuine consent, requests, public readback, commands, logs, model releases, shutdowns and sealed fixture: ../artifacts/evidence/9cc9a64b-e23a-4f83-93aa-7971c19fe3fb/inventory.json.
- Original preparation and failed dispatch43 remain immutable historical provenance; no new preparation is claimed.

## Parent validation — 2026-12-29T07:30:05.748Z

Result `start-result-9cc9a64b-e23a-4f83-93aa-7971c19fe3fb` is unusable as success because its checks include exit2 actual-module typing. All3 diagnostics are the retained unchanged worktree/preintegration.ts baseline; failing source is unchanged against the pinned base. The44 passing feature/caller tests, build, actual approvals, archived fixture and fresh no-host public read remain retained. Parent `start-complete-0003` is **blocked**, original result unacknowledged, worker shutdown confirmed. Source `01fa62976d7344a981a2e8e0af8282cc1c83191a` remains clean and preserved. No merge/publication acceptance is claimed; fresh source-preserving verification is required.

