---
description: Bind recovery destinations and preserve approved source history
receipt_id: fix-result-71ed80ce-4f68-4916-8df6-00455c54a490
schemaVersion: worktree-pr-draft/v1
source_commit: bef8d0deaf3a8d6a1d7fee27209e964001a708b4
source_tree: b914d239d05bbded9bae44384b59dabc6363f47c
title: Recover moved or removed source
type: Concept
workflow_id: worktree-receipt-recovery-05-worktree
---

# Recover moved or removed source

## Ticket summary and problem

Recover retained source without hiding lost uncommitted work. Canonical ticket: tracker/tickets/worktree-receipt-recovery-05-worktree.md. Initiative: tracker/initiatives/worktree-receipt-recovery/index.md. Worktrunk normalized the destination differently from preflight. Retained recovery also resolved abandoned paths after approval.

## Implementation in fix-0020

STD-1 (Medium, blocking): derive one physical destination from Worktrunk's lexical normalization. Reject a raw path whose physical meaning differs before any remove or switch. Compare the effective destination with both recorded historical fields. Use the same effective path for occupancy, Worktrunk configuration, creation, postchecks and returned identity. Ordinary distinct destinations and aliases remain supported.

SPEC-2 (Medium, blocking): do not resolve abandoned original paths for recovery corrections during retained inspection. Preserve absolute-path metadata validation, live plan/apply absence gates, approved-plan checksums, effective physical checkout validation and replacement-source rejection.

Inventory duplication STD-3 remains Low, non-blocking, unselected and unchanged. Ownership, ambiguity, lost source, dirty relocation, clean recreation snapshots, per-receipt ancestor identity and immutable events remain enforced.

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts`

## Validation

Source commit: `bef8d0deaf3a8d6a1d7fee27209e964001a708b4`. Tree: `b914d239d05bbded9bae44384b59dabc6363f47c`. All 97 tests passed across source-recovery.test.ts, repair.test.ts, inspect.test.ts, recovery.test.ts and inspection-blockers.test.ts after the final source edit. Zero failures; 1,022 assertions; 69.19 seconds. Environment: BUN_OPTIONS=--install=fallback.

[Full log](fix-0020-tests.log). [Exact command, case map and limits](fix-0020-validation.json). Coverage includes lexical/physical traversal mismatch, both historical fields and alias directions, nested absence, symlink/parent ambiguity, inaccessible/dangling ancestors, stale registrations, occupied destinations, unchanged rejection state, distinct recovery, approved EACCES/ENOTDIR/ordinary reuse and effective-source replacement rejection. LSP references were unavailable because the server could not locate a usable TypeScript installation. No static-check success or whole-suite run is claimed.

## Review and fix history

- [Implementation-0002](../../events/implementation-0002.yaml), commit f69df15a2798f83ed2f1bc573cc086482803cd8d; [original scope and checks](pr-draft-implementation-0002.md).
- [Review-0006](../reviews/review-review-0006.md): FAILURE for f69df15a2798f83ed2f1bc573cc086482803cd8d. [Result](../../events/review-result-033a0347-6d5c-4a2e-9df3-ba4b8f8ba538.yaml); [completion-0007](../../events/review-complete-0007.yaml).
- [Fix-0008](../../events/fix-result-3faa478f-49ab-434d-9bac-dc9383dc1597.yaml), commit 98f0da951bbca467e00b53a74d6bb10b0bb07413; [draft](pr-draft-fix-0008.md); [completion-0010](../../events/fix-complete-0010.yaml).
- [Review-0012](../reviews/review-review-0012.md): FAILURE for 98f0da951bbca467e00b53a74d6bb10b0bb07413. [Result](../../events/review-result-f4e3cb6d-1e98-4e0d-945f-9b240f8daedc.yaml); [completion-0013](../../events/review-complete-0013.yaml).
- [Fix-0014](../../events/fix-result-355af50b-d2af-459c-9094-ee1b02466836.yaml), commit b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b; [draft](pr-draft-fix-0014.md); [completion-0016](../../events/fix-complete-0016.yaml). Parent confirmed shutdown, acknowledgement and physical-alias checks.
- [Review-0018](../reviews/review-review-0018.md): FAILURE for b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b. [Result](../../events/review-result-26091b7e-4d14-4277-b103-cadf4579dac2.yaml); [completion-0019](../../events/review-complete-0019.yaml). Parent independently reproduced STD-1 and SPEC-2 and confirmed reviewer shutdown.
- [Authorized fix start-0020](../../events/fix-start-0020.yaml), selecting only current STD-1 and SPEC-2; [this result](../../events/fix-result-71ed80ce-4f68-4916-8df6-00455c54a490.yaml). Approved [source recovery](../../events/source-recovery-0004.yaml) remains unchanged.

## Resolved and remaining findings

Fix-worker resolution: STD-1 and SPEC-2 resolved. No selected finding remains unresolved. STD-3 remains Low, non-blocking and unselected. Latest reviewer verdict remains FAILURE only for b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b; no review covers the new source. Earlier reported resolutions do not override review-0018's exact-source findings.

## Merge status and open questions

Committed on feature/worktree-receipt-recovery-05-worktree. Source remains unmerged and unpushed. No rebase, merge, tracker mutation, owner termination, phase dispatch or self-shutdown ran. Separate main preflight and context-explorer edits remain untouched. No open implementation question remains.

The dispatcher owns independent validation, shutdown observations, parent completion and acknowledgement. A fresh independent review is required after acceptance; this worker does not authorize it.

