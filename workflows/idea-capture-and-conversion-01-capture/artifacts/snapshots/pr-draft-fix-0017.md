---
schemaVersion: worktree-pr-draft/v1
workflow_id: idea-capture-and-conversion-01-capture
receipt_id: fix-0017
source_commit: 5615efd4f4319ff9799de32d872eea153171ef98
source_tree: cb9bcced9af997b619d006204406e8b4c4a00b4f
---
# Capture and reopen an idea

## Current state

FIXED. Source commit `5615efd4f4319ff9799de32d872eea153171ef98`, tree `cb9bcced9af997b619d006204406e8b4c4a00b4f`, needs fresh review. The historical FAILURE does not cover this changed source. Not merged or pushed. Ticket remains claimed.

## Problem and fix

Consumed [review-0014](../../events/review-0014.yaml). Resolved STD-01 and STD-02. Idea writes now report actual changed fields, empty dependency-edge arrays, and observed publication requirements. Git-backed stores require publication; non-Git stores report local-only. Read, list, check, and unchanged approved updates return no write changes or publication claim. The existing shared presenter receives canonical idea references through its supported references field. Ideas remain distinct from tickets and initiatives.

The prior SPEC-1 fix remains intact. Explicit relationship add, update, and remove operations preserve canonical and unresolved authored metadata. No applicable ADR exists for these findings.

## Changed files

- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts

## Validation

- Public ideas: 14 tests passed, 196 assertions, with --timeout 20000. Repository, shared, mixed, external-ticket, and historical routes pass. Human create/read/list show canonical references, including multiple list records. Machine results pass tracker-result/v2 validation. No-op updates preserve bytes. SPEC-1 metadata, ambiguity, no-match, and removal cases pass.
- Direct caller/result boundaries: 82 tests passed, 436 assertions. Existing negative-fixture mq diagnostics are expected.
- Scoped TypeScript: passed with no diagnostics.
- [Source-bound commands](validation-fix-0017.json), [idea log](test-fix-0017.log), [boundary log](boundaries-fix-0017.log), [TypeScript log](typecheck-fix-0017.log).

## Review and fix history

[Implementation](../../events/implementation-0002.yaml) retains original acceptance proof. [review-0008](../../events/review-0008.yaml) returned FAILURE on the first implementation. [fix-0011](../../events/fix-0011.yaml) resolved SPEC-1. [review-0014](../../artifacts/reviews/review-review-0014.md) returned FAILURE on a0c482beedddd704c51d5c508b9a0fc9e38dc111 for STD-01 and STD-02. Its full review remains unchanged. This fix consumes only those findings under [fix-start-0016](../../events/fix-start-0016.yaml). [fix-0017](../../events/fix-0017.yaml) records the result. All earlier reviews, fixes, and snapshots remain authoritative history.

## Open questions and limits

No open question or unresolved finding remains in the authorized fix scope. Fresh independent review remains required. No storage initialization, migration, conversion, tracker mutation, merge, push, or completion ran. Broader unrelated domain-modeling/research import failures remain outside scope. No application service started. Harness-managed language servers remain untouched. The parent owns pane shutdown and workflow artifact commits.
