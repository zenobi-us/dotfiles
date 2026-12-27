---
description: Preserve proven source-root history through approved recovery
receipt_id: fix-result-4f07b3ef-c2a8-44a8-bbbb-7f709f3a6945
schemaVersion: worktree-pr-draft/v1
source_commit: 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf
source_tree: aee60d5c2ffcc986dd84eeabe04b3fb14c15eb28
title: Recover moved or removed source
type: Concept
workflow_id: worktree-receipt-recovery-05-worktree
---

# Recover moved or removed source

## Ticket summary and problem

Canonical ticket: tracker/tickets/worktree-receipt-recovery-05-worktree.md. Initiative: tracker/initiatives/worktree-receipt-recovery/index.md. Supported retained source-root history failed after recovery changed the effective source path.

## Implementation in fix-0026

SPEC-3 is Medium and blocking. Approved recovery now normalizes an effective workflow.root that names the original source workspace to the resolved repository store root. The workflow reference must match. The store must share the recorded parent proof's real Git common directory. Other historical roots remain invalid.

The exact approved plan binds the original receipt checksum and resolved workflow root. Normal source, ancestry, ownership, inventory, destination, traversal and publication-lock checks remain unchanged. Original receipt bytes, source commit/tree, status, verdict and parent links remain unchanged. Ordinary path repairs retain their previous root behavior.

STD-3 remains Low, non-blocking, unselected and unchanged.

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`

## Validation

Source: 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf. Tree: aee60d5c2ffcc986dd84eeabe04b3fb14c15eb28. After the final source edit, 104 tests passed across source-recovery.test.ts, repair.test.ts, inspect.test.ts, recovery.test.ts and inspection-blockers.test.ts. Zero failures. 1,070 assertions. Runtime: 60.28 seconds. Environment: BUN_OPTIONS=--install=fallback.

Seven new cases cover moved and removed source-root histories, exact approved append, valid inspection and unchanged original bytes. They also cover unrelated and mismatched roots, replacement checkouts, changed source HEAD, changed target bytes and wrong approval digests. Existing destination/traversal, ambiguity and preservation checks pass in the same run.

[Full log](fix-0026-tests.log). [Command, cases and limits](fix-0026-validation.json). [Separate local review axes, model evidence and shutdown](fix-0026-local-review.json). Both local axes report zero findings. This is not an independent phase verdict. LSP references were unavailable because the server could not find TypeScript. No static-check success is claimed. The receipt guide retains its ordinary Markdown format.

## Review and fix history

- [Implementation-0002](../../events/implementation-0002.yaml), commit f69df15a2798f83ed2f1bc573cc086482803cd8d.
- [Review-0006](../reviews/review-review-0006.md): FAILURE for that exact implementation. [Fix-0008](pr-draft-fix-0008.md) recorded 98f0da951bbca467e00b53a74d6bb10b0bb07413.
- [Review-0012](../reviews/review-review-0012.md): FAILURE for 98f0da951bbca467e00b53a74d6bb10b0bb07413. [Fix-0014](pr-draft-fix-0014.md) recorded b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b.
- [Review-0018](../reviews/review-review-0018.md): FAILURE for b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b. [Fix-0020](pr-draft-fix-0020.md) recorded bef8d0deaf3a8d6a1d7fee27209e964001a708b4. [Completion-0022](../../events/fix-complete-0022.yaml) retains independent parent checks.
- [Review-0024](../reviews/review-review-0024.md): FAILURE for bef8d0deaf3a8d6a1d7fee27209e964001a708b4, tree b914d239d05bbded9bae44384b59dabc6363f47c. [Result](../../events/review-result-9dddde80-1fbd-4c7f-bb71-4abef86c0253.yaml). [Completion-0025](../../events/review-complete-0025.yaml). SPEC-3 is blocking. STD-3 is non-blocking. STD-1 and SPEC-2 are confirmed resolved on that source.
- [Authorized fix-start-0026](../../events/fix-start-0026.yaml) selects only SPEC-3. [This result](../../events/fix-result-4f07b3ef-c2a8-44a8-bbbb-7f709f3a6945.yaml) records the new source. [Approved source recovery](../../events/source-recovery-0004.yaml) remains unchanged.

## Resolved and remaining findings

Fix-worker resolution: SPEC-3 resolved. No selected finding remains unresolved. STD-3 remains unselected. The latest independent verdict remains FAILURE only for bef8d0deaf3a8d6a1d7fee27209e964001a708b4. No phase review covers the new source.

## Merge status and open questions

Committed on feature/worktree-receipt-recovery-05-worktree. Source remains unmerged and unpushed. The publication checkout stays separate from source. Unrelated context-explorer work remains untouched. No tracker mutation, owner termination, rebase, merge or push ran. No open implementation question remains.

The dispatcher owns independent validation, this worker's shutdown, acknowledgement and parent completion. Fresh independent review is required after acceptance.

