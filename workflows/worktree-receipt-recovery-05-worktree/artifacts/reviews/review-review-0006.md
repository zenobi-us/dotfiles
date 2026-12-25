---
description: Independent Standards and Spec review of the frozen source
title: Review moved and removed source recovery
type: Concept
---

# Review moved and removed source recovery

Review the frozen implementation for safe source recovery. Reader: the dispatcher and the source fixer. Date: 2026-12-25T19:00:10.840Z.

## Overview

Verdict: FAILURE. Standards has three findings: two blocking Medium findings and one non-blocking Low smell. Spec has two blocking findings: P1 and P2. STD-2 and SPEC-2 identify the same defect. Three distinct blocking defects remain. The focused tests pass, but isolated recovery cases reproduce all three defects. Fix the blocking findings in a new source attempt, then obtain a fresh review. This review does not approve integration or tracker completion.

Navigation: [Scope](#scope), [Standards](#standards), [Spec](#spec), [Required changes](#required-changes), [Validation](#validation), [Compatibility and preservation](#compatibility-and-preservation), [Evidence and handoff](#evidence-and-handoff).

## Scope

- **Ticket:** tracker/tickets/worktree-receipt-recovery-05-worktree.md. Backend: local-markdown. Initiative: tracker/initiatives/worktree-receipt-recovery/index.md.
- **Source branch:** feature/worktree-receipt-recovery-05-worktree. Base branch: master.
- **Frozen source:** f69df15a2798f83ed2f1bc573cc086482803cd8d. Tree: d0f9a5c73aabeeb16ce54c727f0125af71a5e327.
- **Review base:** dd8b2edeab5c1edd38221c9efec21cf66e0b6a7a. Base tree: eebdff1619324cfa6829b0f812b2613d7006c123.
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree.
- **Publication checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Both checkouts resolve to the same real Git common directory, /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git.
- **Diff command:** git diff dd8b2edeab5c1edd38221c9efec21cf66e0b6a7a...f69df15a2798f83ed2f1bc573cc086482803cd8d -- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree.
- **Commits:** f69df15a implements recovery; 9c221182 claims the ticket; 84b9643d updates quoted tracker schema handling. Only the worktree skill diff is reviewed.

Changed files:

- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/start.md
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts

Affected contracts: Worktrunk source inventory and physical Git identity; source recovery permission and preservation; path-repair proofs; checksum-bound receipt history supplements; inspector recovery; source-bound phase selection. No relevant architecture decision record applies. The existing Pi Ink cleanup decision does not govern this code.

## Standards

Standards axis — frozen source f69df15a2798f83ed2f1bc573cc086482803cd8d against dd8b2edeab5c1edd38221c9efec21cf66e0b6a7a. Scope: mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/ (paths below relative to this directory). Read-only static review; no tests run. No relevant ADR.

Documented-standard breaches

STD-1 — Medium, blocking — scripts/source-recovery.ts:61. The destination guard accepts either absent historical source path. With destination equal to fields.worktree, recoverSource recreates the branch checkout there and returns success, but the resulting repair request necessarily fails provePathCorrection's historical-path-absence check. This contradicts references/receipts.md, “Moved or removed source recovery”: recreation requires a new path different from historical source paths. Reject destinations resolving to either historical path before pruning registrations or invoking Worktrunk. Validation: request recreation at the missing historical path; assert rejection before any checkout/registration mutation, then verify a distinct destination succeeds.

STD-2 — Medium, blocking — scripts/path-repair.ts:40-42. The live absence check runs even when recheck=false, the retained-proof path called by scripts/workflow.ts:399. After an approved recovery, creating an unrelated ordinary directory at the abandoned historical path makes subsequent inspection reject the previously approved supplement, although the recovered checkout and all retained bytes are unchanged. The targeted-path-plan contract in references/receipts.md preserves verified historical corrections; the function's own contract separates live approval checks from retained-proof validation. Keep historical-path absence checks in plan/apply's live recheck branch; retain replacement-checkout checks for the effective source path. Validation: apply recovery, create a plain directory at the former path, and verify history remains valid; retain the existing pre-apply reoccupation rejection case.

Baseline smells — judgement calls, not documented rules

STD-3 — Low, non-blocking — scripts/source-recovery.ts:28,68 and scripts/path-repair.ts:45. Duplicated Code: Worktrunk inventory invocation, schema decoding and path extraction are implemented separately in discovery, recreation and repair proof. A new inventory schema or path representation requires coordinated edits and risks inconsistent identity decisions. Extract one read-only inventory adapter; keep operation-specific identity and ancestry gates explicit. Validate existing discovery, recreation and repair cases against both accepted inventory representations.

No additional actionable standards findings in the remaining changed hunks.

## Spec

Verdict: FAILURE. Reviewed frozen source f69df15a2798f83ed2f1bc573cc086482803cd8d, not later main repairs. Paths below are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

(a) Missing/partial requirements; (c) wrong implementation:

SPEC-1 — P1, blocking — scripts/path-repair.ts:58-59; callers scripts/repair.ts:81,169. Spec: ‘Record relocation or recreation through the approved append-only repair procedure. Inspect the recovered source before selecting the next phase.’ A normal history starts at commit A and completes implementation at descendant B. Recreating the retained branch at B cannot repair the earlier A receipt: every recreated correction requires current HEAD/tree to equal that individual historical receipt. Repairing only B instead leaves parent/child workspace identities inconsistent (scripts/source-transition.ts:16-18). The documented same-evidence multi-target repair therefore cannot recover this ordinary history. Bind recreation exactness to the selected recovery snapshot, while validating older receipts through retained commit/tree and ancestry proof without rewriting their source identities.

SPEC-2 — P2, blocking — scripts/path-repair.ts:40-42; inspector caller scripts/workflow.ts:398. Spec: ‘Use one validator for the writer and inspector’ and ‘Require an approved repair plan and unchanged preconditions’ (initiative). Absence of historical paths is required even when recheck=false consumes an already approved supplement. After successful recovery, another owner can legitimately reuse the old directory; inspection then rejects the immutable repair, marks history invalid, and blocks the recovered workflow despite unchanged retained approval and recovered source. Restrict historical-path absence checks to live plan/apply validation; historical inspection must validate retained proof and the corrected checkout identity, not require the abandoned location to stay vacant forever.

(b) Scope creep: none identified.

Evidence: one isolated provePathCorrection reproduction returned ‘Recreated committed source changed; prepare a new recovery plan’ for an ancestor receipt, and ‘Recovery original paths must remain absent’ during retained inspection after old-path reuse. Worktrunk/source discovery, repair publication, supplement consumption, and recovery decision callers were traced statically. No repository changes or whole-suite runs.

## Required changes

All source locations below are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree. Every blocking item uses NO ADR because no relevant architecture decision exists.

### STD-1 — Reject historical recreation destinations

NO ADR : The command mutates source registration before it rejects an unsupported historical destination.

- **Location:** scripts/source-recovery.ts:61-83. Severity: Medium. Classification: blocking.
- **Observed failure:** recoverSource accepts the missing historical path as destination, creates a checkout there, and returns recreated proof. The resulting repair plan rejects that path because it is no longer absent.
- **Required change:** reject a destination equal to either historical source path, including equivalent normalized paths, before pruning or creating a checkout. Keep an unrelated occupied destination unchanged.
- **Validation:** request recreation at each historical path and verify rejection before Worktrunk mutation. Verify that a distinct destination still completes approved repair and inspection. The retained reproduction command below demonstrates the current defect.
- **Completion impact:** the documented new-destination contract fails after mutation. A returned recovery request cannot complete its required append-only repair.

### STD-2 and SPEC-2 — Keep approved history independent of abandoned-path reuse

NO ADR : Historical inspection repeats a live approval precondition after immutable repair publication.

- **Location:** scripts/path-repair.ts:40-42; consumer scripts/workflow.ts:398-399. Severity: Medium / P2. Classification: both axis IDs are blocking.
- **Observed failure:** approved repair first produces valid history. Creating an unrelated plain directory at the former path then makes history invalid with “Recovery original paths must remain absent.” The recovered checkout and original receipts remain unchanged.
- **Required change:** require old-path absence during live plan/apply validation. Retained inspection must use the approved proof and corrected checkout identity, not require the abandoned location to remain vacant. Preserve the effective-source replacement checks.
- **Validation:** apply repair, inspect valid history, create unrelated data at the former path, then inspect again. Preserve that data and require valid history. Keep the pre-apply reoccupation rejection case.
- **Completion impact:** unrelated later filesystem use blocks an already approved workflow. This defeats durable recovery history.

### SPEC-1 — Repair ordinary ancestor receipts after recreation

NO ADR : Per-receipt current-HEAD equality rejects a valid retained ancestor during multi-target path repair.

- **Location:** scripts/path-repair.ts:58-59; callers scripts/repair.ts:81,169. Severity: P1. Classification: blocking.
- **Observed failure:** a start records commit A and implementation records descendant B. Recovering the branch at B succeeds. A plan targeting both events rejects A with “Recreated committed source changed” and reports an invalid source transition for B.
- **Required change:** bind recreated source exactness to its selected recovery snapshot. Validate each older receipt through its retained commit/tree and ancestry without rewriting those identities. Preserve exact frozen-phase source checks and clean recreated checkout checks.
- **Validation:** create start at A and implementation at B, remove the source, recreate B through Worktrunk, approve a repair for both events, and inspect valid recovered history. Preserve the original event bytes. The retained reproduction command demonstrates the current rejection.
- **Completion impact:** an ordinary implementation history cannot complete its documented same-evidence append-only source repair.

### STD-3 — Consider one Worktrunk inventory adapter

NO ADR : Possible Duplicated Code. Severity: Low. Classification: non-blocking. Locations: scripts/source-recovery.ts:28,68 and scripts/path-repair.ts:45. The Standards report records the full judgement and suggested change. This smell does not block completion by itself.

## Validation

- **Source checks:** bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts. Prepared runtime result: 23 pass, 0 fail, 150 assertions. The child CLI runtime used --install=fallback through an external PATH wrapper. No source files or dependency links changed.
- **Initial environment result:** the same source checks initially produced 21 pass and 2 fail because child CLI processes could not resolve the version-qualified @crustjs/core package. The external runtime wrapper resolved that environment failure. Both logs are retained; it is not counted as a product defect.
- **Base compatibility checks:** bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts from /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Result: 57 pass, 0 fail, 734 assertions. Observed base commit and tree match the pinned review base.
- **Isolated blocking cases:** bun --install=fallback /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-receipt-recovery-05-worktree/artifacts/snapshots/review-0006-reproductions.ts. Three independent temporary repositories exercise ancestor-event recreation, post-approval old-path reuse, and historical-destination recreation. Each case reproduces the stated failure while preserving unrelated data. The script removes only its own temporary fixtures.
- **Existing edge coverage:** focused source tests exercise moved dirty source, removed committed source, stale removed registration, ambiguous Worktrunk candidates, absent retained branch and source objects, lost or unknown uncommitted work, inactive-owner permission, occupied destinations, changed retained branch, and pre-apply old-path reoccupation. Passing cases preserve original event bytes and tracked/untracked source.
- **Review limits:** no combined integration candidate was built or tested. No whole suite, typecheck, merge, rebase, push, or tracker mutation ran. A passing focused suite does not cancel the reproduced blocking findings.

Integration checks for a future resolved candidate:

```sh
bun --install=fallback test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts
```

Add regression coverage for the three required blocking cases before a fresh source review. Run the candidate checks against the actual resolved source and current base, not these separate historical results.

## Compatibility and preservation

The pinned base already contains recovery-aware path-repair proof support and later repair/inspection changes. Its proof type lives in path-repair.ts. The frozen source instead imports SourceRecoveryProof from source-recovery.ts and adds per-historical-receipt recreated commit/tree equality. The base repair path accepts retained ancestors and separately checks recreated cleanliness. Preserve that base behaviour when resolving the source; do not replace it with the stricter frozen-source rule that causes SPEC-1.

Both sides change path-repair.ts, repair.ts, inspection.ts, recovery.ts, workflow.ts and receipt guidance. Integration needs explicit product-code reconciliation and a new independent review of any resolved source. Base-only changes were inspected as compatibility context, never counted as implementation in this review. No merge or rebase changed the frozen source.

The authorized recovery binds this sole source checkout. Current inspector evidence identifies the exact frozen source as available and clean. No competing reservation was proposed in the released coordination handoff. Stale linked workflow copies lack the latest supplement; they are not the publication authority. The source-recovery-0004 supplement retains original event hashes and changes only effective paths. This review leaves the source, branch, tracker, prior receipts, unrelated work, and the parent worker pane unchanged.

## Evidence and handoff

- **Consumed records:** implementation-0002, source-recovery-0004, review-start-0005, and artifacts/snapshots/pr-draft-implementation-0002.md in this workflow.
- **Source diff:** artifacts/snapshots/review-0006-source.patch. Base repair context: artifacts/snapshots/review-0006-base-repair.patch.
- **Source logs:** artifacts/snapshots/review-0006-source-tests-initial.log and artifacts/snapshots/review-0006-source-tests.log.
- **Base log:** artifacts/snapshots/review-0006-base-tests.log.
- **Reproduction evidence:** artifacts/snapshots/review-0006-reproductions.ts and artifacts/snapshots/review-0006-reproductions.json.
- **Independent axes:** artifacts/snapshots/review-0006-axis-handoffs.json retains assigned transport references/hashes, accepted model releases, and confirmed owned-process shutdown for both fresh reviewers. Both used openai-codex/gpt-6.1-sol through verified Tern launches. Their typed results were validated and acknowledged before their owned panes closed.
- **Publication:** this is the only immutable review body, artifacts/reviews/review-review-0006.md. Generated result receipt identity: review-result-033a0347-6d5c-4a2e-9df3-ba4b8f8ba538. The dispatcher owns result validation, tracker comment, final worker shutdown, and phase completion.

Axis totals: Standards 3 findings, worst Medium; Spec 2 findings, worst P1. Verdict: FAILURE for the exact frozen source only.

