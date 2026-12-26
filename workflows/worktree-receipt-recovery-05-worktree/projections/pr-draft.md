---
description: Fix selected recovery findings and retain validation evidence
receipt_id: fix-result-3faa478f-49ab-434d-9bac-dc9383dc1597
schemaVersion: worktree-pr-draft/v1
source_commit: 98f0da951bbca467e00b53a74d6bb10b0bb07413
source_tree: 88fa21eaa2af1d67b7dc0dea7e418cd2801e7c0d
title: Recover moved or removed source
type: Concept
workflow_id: worktree-receipt-recovery-05-worktree
---

# Recover moved or removed source

## Ticket summary

Recover retained source without hiding lost uncommitted work. [Canonical ticket](../../../tracker/tickets/worktree-receipt-recovery-05-worktree.md). [Initiative](../../../tracker/initiatives/worktree-receipt-recovery/index.md).

## Problem

Historical destinations could mutate Worktrunk before rejection. Per-receipt HEAD equality rejected ancestor receipts after recreation. Retained inspection repeated abandoned-path absence checks after approval.

## Implementation

Reject destinations equal to either historical field, including normalized equivalents, before source discovery or Worktrunk mutation. Pin recreated commit and tree in recovery proof. Use that snapshot for exactness and keep per-receipt tree and ancestry checks. Require abandoned paths to remain absent during plan/apply only. Retained inspection still checks the corrected checkout identity.

## Changed files in fix-0008

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts`

## Validation

Source commit: `98f0da951bbca467e00b53a74d6bb10b0bb07413`. Tree: `88fa21eaa2af1d67b7dc0dea7e418cd2801e7c0d`.

89 pass, 0 fail, 571 assertions across five focused files. Runtime: 42.10 seconds. `BUN_OPTIONS=--install=fallback` applies to child CLIs as well as the test runner.

`source-recovery.test.ts`, `repair.test.ts`, `inspect.test.ts`, `recovery.test.ts`, and `inspection-blockers.test.ts` passed after the final source edit. Cases include both historical fields and normalized paths, A-to-B multi-target repair, old-path reuse after approval, occupied original/destination before approval, and distinct-destination success. Snapshot/head/dirty-source, ownership, ambiguous-candidate, lost-source, frozen-review, and replacement-identity guards remain covered.

[Final test log](../artifacts/snapshots/fix-0008-tests-final.log). [Full validation and case mapping](../artifacts/snapshots/fix-0008-validation.json). Earlier failed attempts remain in [attempt 1](../artifacts/snapshots/fix-0008-tests-attempt1.log) and [attempt 2](../artifacts/snapshots/fix-0008-tests-attempt2.log).

LSP references were unavailable because the language server could not locate a workspace TypeScript installation. No static-check success, whole-suite run, integration test, merge, rebase, push, or tracker change is claimed.

## Review history

[Implementation-0002](../events/implementation-0002.yaml) recorded source `f69df15a2798f83ed2f1bc573cc086482803cd8d`. Its [immutable draft](../artifacts/snapshots/pr-draft-implementation-0002.md) retains the original change list and validation.

[Independent review-0006](../artifacts/reviews/review-review-0006.md) returned FAILURE for that source. [Review result](../events/review-result-033a0347-6d5c-4a2e-9df3-ba4b8f8ba538.yaml) and [review completion](../events/review-complete-0007.yaml) retain the verdict and severities. [Fix-start-0008](../events/fix-start-0008.yaml) authorized this fix. [Fix result](../events/fix-result-3faa478f-49ab-434d-9bac-dc9383dc1597.yaml) records the new source.

## Resolved findings

- STD-1 — Medium, blocking: reject historical destinations before mutation.
- STD-2 — Medium, blocking, and SPEC-2 — P2, blocking: retain approved history after unrelated old-path reuse.
- SPEC-1 — P1, blocking: repair retained ancestor receipts at the selected recreated snapshot without rewriting identities.

These are fix-worker resolutions. Fresh independent review remains required. The latest reviewer verdict remains FAILURE for the old source only.

## Remaining findings

STD-3 — Low, non-blocking: Worktrunk inventory duplication. It was not selected or changed. No selected finding remains unresolved.

## Merge status

Committed on `feature/worktree-receipt-recovery-05-worktree`. Not merged or pushed. Ticket state is unchanged. The dispatcher owns independent result validation, worker shutdown, and phase completion.

## Supporting recovery evidence

[Approved source recovery](../events/source-recovery-0004.yaml) retains the source-path supplement. The [diagnosed failures](../artifacts/snapshots/review-0006-reproductions.json) and [reproduction harness](../artifacts/snapshots/review-0006-reproductions.ts) guided the isolated regressions.


## Fix phase closure

[fix-complete-0010](../events/fix-complete-0010.yaml) accepts the checked fix result at commit 98f0da951bbca467e00b53a74d6bb10b0bb07413. All selected blocking findings are resolved. Parent recovery checks: 14 passed, 0 failed. Worker shutdown is confirmed. STD-3 remains unselected. A fresh independent review is required before integration.

## Independent re-review

Verdict: FAILURE for commit 98f0da951bbca467e00b53a74d6bb10b0bb07413. See [review](../artifacts/reviews/review-review-0012.md), [result](../events/review-result-f4e3cb6d-1e98-4e0d-945f-9b240f8daedc.yaml), and [completion](../events/review-complete-0013.yaml). STD-1 remains blocking because a physical destination alias bypasses the pre-mutation guard. STD-3 remains non-blocking. Source is unchanged and unmerged; reviewer shutdown is confirmed.
