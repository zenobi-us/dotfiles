---
description: Source-bound STD-4 lock correction and preserved acceptance
receipt_id: fix-result-78e21e23-2265-45be-a266-672e797b9f8d
schemaVersion: worktree-pr-draft/v1
source_commit: 61e5fa48e7d6615a00bf97739ac0cde48e5ac25b
source_tree: 3fade23af2ed7d1189f6206df8c922c5f7494b75
title: Correct converted ideas without losing valid coverage
type: Concept
workflow_id: idea-capture-and-conversion-07-corrections
---

# Correct converted ideas without losing valid coverage

## Ticket and problem

[Ticket](../../../tracker/tickets/idea-capture-and-conversion-07-corrections.md) · [Complete specification](../../../tracker/initiatives/idea-capture-and-conversion/index.md).

The current blocking finding, STD-4, concerns different locks on the same mutable idea. This fix selects only STD-4.

## Source and scope

Branch: feature/idea-capture-and-conversion-07-corrections. Commit: 61e5fa48e7d6615a00bf97739ac0cde48e5ac25b. Tree: 3fade23af2ed7d1189f6206df8c922c5f7494b75.

The fix changes six owner/test files and two automatic metadata files. Both metadata versions advance from0.1.63 to0.1.64. [All eight fix paths and32 cumulative paths](../artifacts/evidence/78e21e23-2265-45be-a266-672e797b9f8d/source-manifest.json) include exact committed hashes.

## Implementation

All idea writers share the canonical artifact lock with selected coverage upgrades. Ordinary writers acquire .lock first. Existing coverage lets safeUpgrade acquire the artifact lock once. First coverage acquires that same artifact lock before publication. Ancestor aliases resolve to one lock identity.

The shared engine, worktree behavior and pure upgrade hooks remain unchanged. Generic selected record upgrades reject idea artifacts. Cleanup failures retain saved corrections, attachments, coverage changes and answer provenance.

## Validation

108 scoped tests pass. They include11 contention regressions. Eight order/alias cases also retain actual byte snapshots. The exact required coverage filter passes. Historical v1/v2 upgrades, accuracy, current consent, publication, pre-write gates and affected owner consumers pass. [Exact commands](../artifacts/evidence/78e21e23-2265-45be-a266-672e797b9f8d/validation-results.json) and [contention proof](../artifacts/evidence/78e21e23-2265-45be-a266-672e797b9f8d/contention-proof.json) bind this source.

The CLI build, four owner manifests and automatic metadata check pass. Typing remains exit2 with the exact five inherited diagnostics. [Nonpassing checks](../artifacts/evidence/78e21e23-2265-45be-a266-672e797b9f8d/nonpassing-checks.json) retain intermediate harness failures and baseline limitations. No full repository suite or full legacy-records pass is claimed.

## Genuine acceptance

The prior human mutations used committed22f877d5b1. This lock-only fix performs fresh read-only public checks on the new source. The idea remains done2/2. The destination, original text, unaffected reopening authority and17 prior files/modes remain unchanged. No interview, consent, fixture mutation or push occurred. [Current-source proof](../artifacts/evidence/78e21e23-2265-45be-a266-672e797b9f8d/current-source-read-proof.log).

## Review history and remaining findings

[The B185 FAILURE](../artifacts/reviews/review-review-result-5053e50d-078f-4037-a5a319e40976.md) and [earlier implementation](../artifacts/snapshots/pr-draft-start-result-8543ec0f-2784-4d90-90b6-ba10d02f203f.md) remain historical evidence. [The prior fix](../artifacts/snapshots/pr-draft-fix-result-4941d42e-bd6b-4214-bcd5-82edb77f981c.md) resolved STD-1, SPEC-1 and SPEC-2.

[The current22f review](../artifacts/reviews/review-review-result-4556bdc3-ef9f-4fac-b547-63ad90494248.md) independently confirmed those resolutions and Spec PASS. Its Standards axis found STD-4. The retained blocked review attempt and [completion](../events/review-complete-0009.yaml) remain unchanged.

This fixer reports STD-4 resolved. STD-2 and STD-3 remain unselected nonblocking findings. The latest independent verdict remains FAILURE for22f, not this new source. Parent validation and fresh full review remain required.

## Receipts and merge state

[Authorized start](../events/fix-0012.yaml) · [Fix result](../events/fix-result-78e21e23-2265-45be-a266-672e797b9f8d.yaml) · [Fix report](../artifacts/evidence/78e21e23-2265-45be-a266-672e797b9f8d/fix-report.json) · [Evidence inventory](../artifacts/evidence/78e21e23-2265-45be-a266-672e797b9f8d/evidence-manifest.json).

No integration, source push, tracker change, goal change, policy change, source removal or recursive phase dispatch occurred. The worker pane remains alive for parent-owned validation and closure.
