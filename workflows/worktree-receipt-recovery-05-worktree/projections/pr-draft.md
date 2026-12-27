---
receipt_id: fix-result-e8af4431-ad83-409c-ba13-dcdbf0936931
schemaVersion: worktree-pr-draft/v1
source_commit: 39fe0af441bff9e5ba7e7fb2e37481fa355b7f82
source_tree: e514a138c6a4fe12d7883cdef40bbbf172c5339a
title: Canonical ancestry replay correction
type: Concept
workflow_id: worktree-receipt-recovery-05-worktree
---

# Canonical ancestry replay correction

Ticket: tracker/tickets/worktree-receipt-recovery-05-worktree.md.

Source: 39fe0af441bff9e5ba7e7fb2e37481fa355b7f82; tree: e514a138c6a4fe12d7883cdef40bbbf172c5339a. Prior partial source6b remains an ancestor. Original source36b remains an ancestor.

## Narrow correction

Port ae53427f into preintegration.ts and inspect.test.ts only. Normalize whitespace-only merge-base --is-ancestor output for exit0/1. Preserve exact argv, exit codes, non-whitespace diagnostics, object/hash/NUL-path output, artifact hashes and model/shutdown identities. Both files exactly match canonical ae53427f. No accepted-base code or metadata changed.

## Validation and findings

Source replay/consumer checks:40 pass,0 fail,96 assertions. Source recovery acceptance:11 pass,0 fail,75 assertions. Both top-level checks bind this final source commit/tree. Initial parallel runs hit five-second fixture limits; their immutable logs remain. Sequential runs used a twenty-second per-test limit. The interrupted source run has no claimed result. Final acceptance and canonical inspection used explicit noninteractive Git guards. Canonical reader reports historyValid:true,errors:[]; this is separate publication-context evidence, not a source check.

BASE-1 and BASE-2 resolved by this fixer after validation. STD-3 remains Low, optional and unselected. Review0037 remains FAILURE on reviewed724f only. Fresh independent review is mandatory for this new source. No review verdict or severity changed.

## Exact base comparison and remaining boundary

The full tree differs from ae53427f only in the original eight resolution paths. All other accepted-base content, including metadata, matches. Accepted-base Git ancestry remains absent. Prior real merge-tree reports five product conflicts. This worker did not merge, push, clean up or claim FINISHED. Parent owns one human ancestry-only merge preserving this exact tree, then fresh independent review.

## Evidence and recovery provenance

- [Current result](../events/fix-result-e8af4431-ad83-409c-ba13-dcdbf0936931.yaml)
- [Immutable source validation](../artifacts/snapshots/fix-0041-validation.json)
- [Source diff](../artifacts/snapshots/fix-0041-source.diff)
- [Full tree comparison](../artifacts/snapshots/fix-0041-final-comparison.log)
- [Prior unusable result](../events/fix-result-637c7fca-ff26-401b-9049-adda6ec088b0.yaml)
- [Prior blocked closure](../events/fix-blocked-0040.yaml)
- [Unchanged independent review](../artifacts/reviews/review-review-0037.md)

The prior result, transport and proof bytes remain unchanged. Every original finding selection and consumed reference is retained.

## Retained previous projection (historical; not current acceptance)

# Current fix candidate

BASE-1 and BASE-2 are resolved. STD-3 remains unselected optional Low work. The latest independent review remains FAILURE on source 724f26fd90f3527337ea3085be5c934ea8850403. Fresh exact-source review is mandatory. Earlier local Standards/Spec reports are stale and informational, not acceptance.

## Exact source and base

Source commit: 6b5e372c31d5ac1353aa0a7931e3877a3ea08161

Source tree: cf47e14146a0f5d2cba1d8b34be8ba00544d8116

Source parent: ba849f5eff139e75aa5344c4098832c30de9a03e

Accepted base commit: f9565edee81307622072a3f97872448860821b54

Accepted base tree: 14d653716e7c6384383b80a0e2b30458302d17ef

Base gate commits: 38b75a59044bf188c3e7ad0cb492868d8e60fd78, d3fa49de73391b907cf78491b2c2b0788ba47966, f9565edee81307622072a3f97872448860821b54. All remain ordinary descendants; the captured immutable observation retains its original base object.

## Repairs

- BASE-1: Require the exact authorized delegated v4 prepare-only start/result/completion chain, canonical released model and exact canonical shutdown snapshot. Check local effects through confirmed shutdown and the unchanged remote target. Missing, contradictory or uncertain evidence still requires finish reconciliation.
- BASE-2: Require a positive read-only pre-integration observation. Retire only after the exact approved source transition, immutable Git-object checks and canonical evidence replay. Later finish attempts retain priority. Later legitimate publication or historical source removal does not invalidate a proven closed epoch.
- Preserve strict phase links without reinterpreting older raw source-repair envelopes. The owning inspector continues to validate effective repaired history.

## Validation

Source consumer tests: 226 pass, 0 fail. Base lifecycle tests: 83 pass, 0 fail. Base inspector cases: 39 pass, 0 fail. Source and base publication cases: 24 pass each, 0 fail. After the final metadata-only sync, source and base gate cases: 61 pass each, 0 fail. Three accepted metadata/ticket blobs match exactly.

The original immutable historical reproducer is retained. Its old defect assertion fails on the corrected code; the positive companion checks all three cases still select finish/reconcile. New cases use canonical receipt, model, resource and observation validation rather than mocked history validity.

## Integration boundary

The exhaustive committed-tree comparison differs only on the eight known ticket-resolution paths. Every other accepted base blob matches, including diagnostics, proof/helper/schema/test gates, developer metadata 0.2.137 and the standalone legacy ticket. Original 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf remains an ancestor.

Real merge-tree still reports five ancestry conflicts: start.md, receipts.md, path-repair.ts, recovery.ts and repair.ts. The source carried base content without a corresponding Git merge parent. No integration, push, cleanup or ancestry shortcut occurred. Parent owns any human ancestry-only merge, then fresh exact-source review.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/contracts.json
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts.md
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/preintegration-base-advance-approval-v1.json
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/preintegration-observation-v1.json
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/preintegration.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts
- tracker/tickets/worktree-legacy-finish-attempts.md

## Evidence

- [Validation](../artifacts/snapshots/fix-0039-validation-v2.json)
- [Full committed-tree comparison](../artifacts/snapshots/fix-0039-frozen-full-tree-compatibility-v2.log)
- [Retained pre-integration observation](../artifacts/snapshots/fix-0039-preintegration-observation.json)
- [Exact base-advance approval](../artifacts/snapshots/preintegration-base-advance-approval-0039.json)
- [Local review provenance, stale](../artifacts/snapshots/fix-0039-local-review.json)
- [Read-only canonical publication preflight](../artifacts/snapshots/fix-0039-writer-preflight.ts)


## Retained previous projection

# Recover moved or removed source

## Current fix: BASE-1 and BASE-2

Source: `ba849f5eff139e75aa5344c4098832c30de9a03e`, tree `9b73bc26d2306ba3e20c1f02b4b8e194ad9fe255`. Accepted base: `d3fa49de73391b907cf78491b2c2b0788ba47966`, tree `6164d10930e84b0163877cb29b1f310e555d57ff`.

The fix requires an authorized delegated v4 start, result and completion. It binds the retained model and shutdown artifacts to exact canonical released-model and process observations. The inspector verifies local target history through confirmed shutdown and checks the named remote. It accepts only exact independently approved base advances.

A checksum-bound observation can retire that closed epoch only after the exact approved source transition. Later publication and historical source removal do not invalidate the proof. Active owners, uncertain effects and later finish attempts retain priority.

Validation: source226 tests; base83 tests plus39 inspector cases; source and base24 publication cases each. Final inspect/recovery consumers:139 tests each. Post-metadata gate filter:61 tests. All passed. [Validation](../artifacts/snapshots/fix-0039-validation.json). [Fix result](../events/fix-result-637c7fca-ff26-401b-9049-adda6ec088b0.yaml).

BASE-1 and BASE-2 are resolved by this fixer. STD-3 remains Low, optional and unselected. The latest independent review remains FAILURE for candidate724f, not this new source. [Review0037](../artifacts/reviews/review-review-0037.md). Local review reports are stale and informational; they establish no acceptance for this source. A fresh independent review is mandatory.

## Integration boundary

The full committed tree differs from the final accepted base only in the ticket's eight known resolution paths. Accepted diagnostics, tests, contracts, helper code, plugin metadata0.2.136 and standalone legacy ticket match. Git still reports five ancestry-related merge conflicts. The candidate did not record its carried base as a parent. The required commit API cannot create a merge parent. No merge, push, tracker completion or cleanup occurred. [Full-tree proof](../artifacts/snapshots/fix-0039-frozen-full-tree-compatibility.log). Parent owns the next decision.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/contracts.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/preintegration-base-advance-approval-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/preintegration-observation-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/preintegration.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts`
- `tracker/tickets/worktree-legacy-finish-attempts.md`

## Supporting evidence

- [Independent observation](../artifacts/snapshots/fix-0039-preintegration-observation.json)
- [Exact base advance approval](../artifacts/snapshots/preintegration-base-advance-approval-0039.json)
- [Base gate patch](../artifacts/snapshots/fix-0039-base-gate.diff)
- [Source patch](../artifacts/snapshots/fix-0039-source.diff)



## Retained previous projection

# Recover moved or removed source

## Current independent review

Verdict: SUCCESS for `36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf`, tree `aee60d5c2ffcc986dd84eeabe04b3fb14c15eb28`. [Immutable review](../artifacts/reviews/review-review-0030.md). [Result](../events/review-result-4b73ce6b-fca4-4bf8-adcc-c58de775e171.yaml). [Completion](../events/review-complete-0031.yaml). No blocking finding remains. STD-3 stays Low and optional. SPEC-3 is independently confirmed resolved.

Reviewer checks: 104 recovery tests and 10 changed tracker cases passed. Parent acceptance: 11 recovery cases passed, 75 assertions, zero failures. [Parent log](../artifacts/snapshots/review-0031-parent-tests.log). [Reviewer validation](../artifacts/snapshots/review-0029-validation.json). Output hashes match. Worker shutdown is confirmed and delivery is acknowledged. The canonical ticket records the source-bound verdict.

Source remains unchanged and unmerged. This verdict does not approve an integration candidate. The base has conflicting later product changes; preserve them, resolve the candidate separately and obtain required independent review before integration. No open implementation question remains.

## Retained source-root fix history

### Source-root continuity fix-0026

Source: 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf. Tree: aee60d5c2ffcc986dd84eeabe04b3fb14c15eb28. [Fix result](../events/fix-result-4f07b3ef-c2a8-44a8-bbbb-7f709f3a6945.yaml). [Immutable draft](../artifacts/snapshots/pr-draft-fix-0026.md). [Validation](../artifacts/snapshots/fix-0026-validation.json). [Test log](../artifacts/snapshots/fix-0026-tests.log). [Local review evidence](../artifacts/snapshots/fix-0026-local-review.json).

SPEC-3 is resolved by this fix worker. The approved path supplement normalizes only a proven original source-workspace root to the matching repository store. Unrelated roots and replacement checkouts remain invalid. Original bytes and exact-plan approval remain enforced. STD-3 remains Low, non-blocking and unselected.

Changed files:
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`

After the final source edit, all 104 tests passed across the five requested files. Zero failures and 1,070 assertions. Seven new cases cover moved/removed source-root recovery, mismatch rejection, replacement rejection and source/approval invalidation. Existing traversal, ambiguity and preservation cases pass. LSP references were unavailable. No static-check success is claimed. Both implementation-local review axes reported zero findings and confirmed shutdown.

The independent [review-0024](../artifacts/reviews/review-review-0024.md) remains FAILURE only for bef8d0deaf3a8d6a1d7fee27209e964001a708b4. Its original findings, severity and history remain unchanged. No phase verdict covers this new commit. Fresh independent review follows parent validation, worker shutdown and acceptance. Source remains unmerged and unpushed. No open implementation question remains.

## Retained earlier projection

# Recover moved or removed source

## Current independent review

Verdict: FAILURE for `bef8d0deaf3a8d6a1d7fee27209e964001a708b4`, tree `b914d239d05bbded9bae44384b59dabc6363f47c`. [Immutable review](../artifacts/reviews/review-review-0024.md). [Result](../events/review-result-9dddde80-1fbd-4c7f-bb71-4abef86c0253.yaml). [Completion](../events/review-complete-0025.yaml).

SPEC-3 is Medium and blocking. STD-3 is Low and non-blocking. STD-1 and SPEC-2 are independently confirmed resolved. Full findings remain only in the immutable review.

Reviewer checks: 97 recovery tests and 39 tracker tests passed. Parent checks: 22 recovery tests passed; the source-root reproduction confirmed the blocker for both moved and recreated checkouts. [Parent log](../artifacts/snapshots/review-0025-parent-tests.log). [Parent reproduction](../artifacts/snapshots/review-0025-parent-root-repro.json). Source is unchanged and unmerged. Delivery is acknowledged; reviewer shutdown is confirmed. A separately authorized fix is required before fresh review.

## Prior fix-0020

Source commit: `bef8d0deaf3a8d6a1d7fee27209e964001a708b4`. Tree: `b914d239d05bbded9bae44384b59dabc6363f47c`. [Fix result](../events/fix-result-71ed80ce-4f68-4916-8df6-00455c54a490.yaml). [Immutable draft](../artifacts/snapshots/pr-draft-fix-0020.md). [Full validation](../artifacts/snapshots/fix-0020-validation.json). [Test log](../artifacts/snapshots/fix-0020-tests.log).

STD-1 and SPEC-2 are resolved by this worker. No selected finding remains unresolved. STD-3 remains Low, non-blocking, unselected and unchanged. Worktrunk validation, occupancy, mutation and postchecks use one effective destination. Ambiguous symlink/parent traversal rejects before mutation. Retained recovery inspection no longer resolves abandoned historical paths. Live plan/apply and effective-checkout checks remain enforced.

Changed files:
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts`

Validation after the final source edit: 97 tests passed across the five requested files. Zero failures. 1,022 assertions. LSP references were unavailable. No static-check success or whole-suite run is claimed.

[Review-0018](../artifacts/reviews/review-review-0018.md) remains FAILURE for b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b only. [Consumed result](../events/review-result-26091b7e-4d14-4277-b103-cadf4579dac2.yaml). [Parent completion](../events/review-complete-0019.yaml). No review covers the new source. Fresh independent review follows only after parent validation, closure and acknowledgement.

Source remains unmerged and unpushed. No rebase, merge, tracker mutation, phase dispatch or self-shutdown ran. No open implementation question remains.

## Retained earlier draft history

# Recover moved or removed source

## Ticket summary

Recover retained source without hiding lost uncommitted work. [Canonical ticket](../../tracker/tickets/worktree-receipt-recovery-05-worktree.md). [Initiative](../../tracker/initiatives/worktree-receipt-recovery/index.md).

## Problem

Lexical normalization did not detect symlinked parents. Recovery recreated a historical physical path before repair rejected it.

## Implementation

Compare the destination with both historical fields before source discovery or Worktrunk mutation. Keep the lexical normalized-equivalence rejection. Resolve each existing ancestor physically before interpreting later parent components. Retain missing components until an existing ancestor becomes reachable again. Reject dangling or unreadable identities.

The fix leaves inventory decoding, permission, lost-source, snapshot, ancestry, ambiguity, and immutable repair safeguards unchanged. STD-3 remains outside the authorized selection.

## Changed files in fix-0014

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts`

## Validation

Source commit: `b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b`. Tree: `a9c6e06d28ff30e2b2d3e6da7fb8917bfb7e0a45`.

92 tests passed, 0 failed, with 893 assertions across five focused files. Runtime: 51.15 seconds. The command set `BUN_OPTIONS=--install=fallback`.

`source-recovery.test.ts`, `repair.test.ts`, `inspect.test.ts`, `recovery.test.ts`, and `inspection-blockers.test.ts` passed after the final source edit.

Cases cover aliases in either direction for both historical fields, nested absent components, symlink-before-parent traversal, normalized paths, dangling ancestors, and unreadable ancestors. Rejections preserve registration files, event bytes, payloads, and historical path absence. Distinct physical destinations pass recreation, approved repair, and inspection. Existing preservation and recovery gates pass.

[Passing test log](../artifacts/snapshots/fix-0014-tests-attempt2.log). [Full validation and case map](../artifacts/snapshots/fix-0014-validation.json). [Earlier failed fixture attempt](../artifacts/snapshots/fix-0014-tests-final.log). The earlier attempt exposed guard ordering before receipt validation. The final run covers valid matching-field receipts and isolated-field preflight inputs.

The [original review reproduction](../artifacts/snapshots/review-0012-physical-destination.ts) now rejects recovery with no Worktrunk mutation and no historical checkout. [Observed result](../artifacts/snapshots/fix-0014-physical-destination.json). [Stderr log](../artifacts/snapshots/fix-0014-physical-destination.stderr.log).

LSP references failed because the server could not locate a workspace TypeScript installation. No static-check success, whole-suite run, or integration candidate is claimed.

## Review and fix history

- [Implementation-0002](../events/implementation-0002.yaml) recorded commit `f69df15a2798f83ed2f1bc573cc086482803cd8d`. Its [immutable draft](../artifacts/snapshots/pr-draft-implementation-0002.md) retains the original scope and checks.
- [Review-0006](../artifacts/reviews/review-review-0006.md) returned FAILURE for that source. [Result](../events/review-result-033a0347-6d5c-4a2e-9df3-ba4b8f8ba538.yaml). [Completion](../events/review-complete-0007.yaml).
- [Fix-0008 draft](../artifacts/snapshots/pr-draft-fix-0008.md), [result](../events/fix-result-3faa478f-49ab-434d-9bac-dc9383dc1597.yaml), and [completion-0010](../events/fix-complete-0010.yaml) recorded commit `98f0da951bbca467e00b53a74d6bb10b0bb07413`.
- [Review-0012](../artifacts/reviews/review-review-0012.md) returned FAILURE for that exact source. [Result](../events/review-result-f4e3cb6d-1e98-4e0d-945f-9b240f8daedc.yaml). [Completion-0013](../events/review-complete-0013.yaml). Its physical-parent reproduction confirmed STD-1. STD-2, SPEC-1, and SPEC-2 remained resolved for their reported defects.
- [Authorized fix start-0014](../events/fix-start-0014.yaml) selected only STD-1. [This fix result](../events/fix-result-355af50b-d2af-459c-9094-ee1b02466836.yaml) records the new source and evidence.

## Resolved findings

STD-1 — Medium, blocking: reject historical physical destinations before any Worktrunk remove or switch. This is the fix-worker resolution. Fresh independent review remains required.

## Remaining findings and reviewer verdict

No selected finding remains unresolved. STD-3 — Low, non-blocking: inventory duplication remains unselected and unchanged. The latest reviewer verdict remains FAILURE for commit `98f0da951bbca467e00b53a74d6bb10b0bb07413` only. No verdict covers the new source.

## Merge status and questions

Committed on `feature/worktree-receipt-recovery-05-worktree`. No merge, rebase, push, tracker mutation, owner termination, or phase dispatch ran. The publication checkout remains separate from source. Base-only preflight repair changes remain untouched. No open implementation question remains.

The dispatcher owns independent validation, worker shutdown, acknowledgement, and parent completion. A fresh review follows only after that acceptance.

## Supporting recovery evidence

[Approved source recovery](../events/source-recovery-0004.yaml) retains the immutable source-path supplement. [Parent physical reproduction](../artifacts/snapshots/review-0013-parent-physical-destination.json) confirms the prior defect. Earlier receipt and artifact bytes remain unchanged.


## Physical-path fix closure

[fix-complete-0016](../events/fix-complete-0016.yaml) accepts the physical-alias fix at b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b. Selected STD-1 is resolved; STD-3 remains unselected. Parent checks: 17 recovery tests passed. The original reproduction now rejects before mutation with no historical checkout. Worker shutdown is confirmed and delivery is acknowledged. Fresh independent review is required; source remains unmerged.

## Independent physical-path review

Verdict: FAILURE for b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b. See [review](../artifacts/reviews/review-review-0018.md), [result](../events/review-result-26091b7e-4d14-4277-b103-cadf4579dac2.yaml), and [completion](../events/review-complete-0019.yaml). STD-1 and SPEC-2 remain blocking; STD-3 remains non-blocking. Parent independently reproduced both blockers. Source is unchanged and unmerged. Delivery acknowledged and reviewer shutdown confirmed.

## Traversal and retained-history fix closure

[fix-complete-0022](../events/fix-complete-0022.yaml) accepts bef8d0deaf3a8d6a1d7fee27209e964001a708b4. Selected STD-1 and SPEC-2 are resolved; STD-3 remains unselected. Parent checks: 22 recovery tests passed, including EACCES/ENOTDIR retained-history reuse. Original traversal reproduction rejects before mutation. Delivery acknowledged; worker shutdown confirmed. Fresh independent review is required; source remains unmerged.


## Source-root fix closure

[fix-complete-0028](../events/fix-complete-0028.yaml) accepts 36b2f0e4d2f3c2636a6d2cf6857833c7f593c9bf. Selected SPEC-3 is resolved; STD-3 remains non-blocking and unselected. [Fix result](../events/fix-result-4f07b3ef-c2a8-44a8-bbbb-7f709f3a6945.yaml). [Immutable draft](../artifacts/snapshots/pr-draft-fix-0026.md). Parent checks: seven source-root regressions passed, with 48 assertions and zero failures. [Parent validation](../artifacts/snapshots/fix-0028-parent-tests.log). Moved and recreated source-root history passes approved append and inspection; unrelated roots, replacement checkouts, changed source and approval data remain rejected. Delivery acknowledged; fixer shutdown confirmed. Fresh independent review is required for the new source. Source remains unmerged and unpushed.


## Preserved finish checkpoint: fix-complete-0042

[Accepted correction](../events/fix-complete-0042.yaml) records source39fe0af441bff9e5ba7e7fb2e37481fa355b7f82, treee514a138c6a4fe12d7883cdef40bbbf172c5339a. Source checks:40 replay/consumer cases and11 recovery cases passed. Independent parent checks:21 passed. BASE-1 and BASE-2 are resolved; STD-3 remains optional. No independent phase review covers this corrected source. The previous FAILURE remains bound to724f26fd.

Finish is blocked on a human-created accepted-base ancestry commit because the required assistant commit API cannot represent merge parents. The operator selected not_completed. Source and evidence are preserved; no merge, push, ticket completion or cleanup occurred. [Exact guarded handoff](../artifacts/snapshots/manual-ancestry-handoff-0042.txt). Authentication must remain command-scoped and noninteractive; failures stop checks instead of opening prompts.
