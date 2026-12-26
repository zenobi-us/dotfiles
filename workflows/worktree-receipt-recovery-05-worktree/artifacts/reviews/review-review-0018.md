---
description: Independent review of frozen b76c4896 source
title: Review moved and removed source recovery
type: Concept
---

# Review moved and removed source recovery

## Verdict

FAILURE for source b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b, tree a9c6e06d28ff30e2b2d3e6da7fb8917bfb7e0a45. Two Medium blocking findings remain: STD-1 and SPEC-2. STD-3 remains Low, non-blocking, and unselected. Passing focused tests do not establish acceptance.

Timestamp: 2026-12-26T09:56:13.416Z. This review grants no integration, production, tracker, or cleanup authority.

## Scope and identity

Ticket: tracker/tickets/worktree-receipt-recovery-05-worktree.md. Backend: local-markdown. Initiative: tracker/initiatives/worktree-receipt-recovery/index.md. Source branch: feature/worktree-receipt-recovery-05-worktree. Base branch: master. review_base_commit: 2196031d844df6c65d6b7211d4975f8f16362316.

Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree. Publication and canonical context checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Context, tracker, initiative and workflow routes are repository-backed. Both checkouts share the real Git common directory /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. Installed authorization accepted review-start-0017 for operation d77415a1-057d-4bd0-97b7-52c1358d6a56. Initial and final inspection found valid history, one candidate, and this exact clean source.

Full comparison: git diff 2196031d844df6c65d6b7211d4975f8f16362316...b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b -- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree.

Also inspected 98f0da951bbca467e00b53a74d6bb10b0bb07413..b76c48969df1319fc7ad4ce9b4d1ff2fc745b96b. Review covers the full ticket, not only fixes. Commits: b76c4896 physical paths; 98f0da95 repair source proof; f69df15a source recovery; 9c221182 ticket claim; 84b9643d quoted schemas.

Changed scope, relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/:

- references/playbooks/start.md
- references/receipts.md
- scripts/inspection.ts
- scripts/path-repair.ts
- scripts/recovery.ts
- scripts/repair.ts
- scripts/source-recovery.test.ts
- scripts/source-recovery.ts
- scripts/workflow.ts

Affected contracts: Worktrunk source inventory and physical Git identity; source recovery permission and preservation; path-repair proofs; receipt history supplements; inspector recovery; source-bound phase selection.

Canonical ticket, initiative, CONTEXT-MAP.md, CONTEXT.md, domain configuration, tracker configuration, and ADR index were read through mq. No relevant ADR applies. The indexed Pi Ink cleanup ADR does not govern this module.

## Standards

Standards: SUCCESS. No blocking documented-standard breach found in the full committed worktree-skill change. Reviewed canonical ticket tracker/tickets/worktree-receipt-recovery-05-worktree.md, its initiative, supplied AGENTS.md, canonical context, receipts.md, start playbook, and module contracts.

STD-1 — resolved by static inspection. scripts/source-recovery.ts:51–58 compares both historical fields against the destination before Worktrunk discovery or mutation. Its physical walk at :95–111 resolves existing ancestors before later parent components, retains absent suffixes, and propagates dangling-link and permission errors. Both alias directions therefore reach the same identity check. Distinct physical destinations remain eligible. This meets references/receipts.md:569: “destination” must be “different from the historical source paths.” No further change required for the reported defect. Parent verification should cover both historical fields, nested absence, symlink/.. traversal, unreadable ancestors, unchanged registrations/events, and successful distinct destinations.

STD-3 — Low, non-blocking; unchanged, unselected judgement call: possible Duplicated Code. scripts/source-recovery.ts:28–30 and :75–77 repeat inventory decoding; scripts/path-repair.ts:46–50 repeats the same shape. Baseline heuristic: “same logic shape … extract shared shape.” No documented repository rule requires extraction. Recommended change, if separately selected: share inventory decoding while preserving each caller’s proof checks. Verify array/schema-2 inputs, malformed inventory rejection, ambiguity, and repair behavior. This is not a release blocker.

The full change preserves explicit ownership assertions, lost/unknown-source refusal, dirty relocation, exact clean recreation, and ancestor proof for older events. Approved supplements replace effective source paths without rewriting commit/tree or event bytes. Retained inspection no longer requires abandoned paths to remain absent, but still rejects replacement recovered checkouts. These match receipts.md and the path-repair.ts module contract.

Limits: read-only static review; no tests or reproduction commands ran. Parent owns focused runtime verification. No integration candidate was evaluated. Base-only preflight work is not a finding against this source.

## Spec

Verdict: FAILURE. One Medium blocking finding remains. Reviewed the complete committed worktree-skill change against 2196031d844df6c65d6b7211d4975f8f16362316, not only the latest fix. Canonical ticket: tracker/tickets/worktree-receipt-recovery-05-worktree.md; initiative: tracker/initiatives/worktree-receipt-recovery/index.md. Paths below are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

SPEC-2 — Medium, blocking, partially resolved — scripts/path-repair.ts:75-76,161-164. Ticket requirement: ‘Record relocation or recreation through the approved append-only repair procedure. Inspect the recovered source before selecting the next phase.’ [INFERENCE] Approved recovery still depends on resolving abandoned historical paths during retained inspection. Although line 42 now gates absence with recheck, line 75 unconditionally calls optionalRealpath(path), including when correction.recovery exists and recheck is false. If an abandoned path is subsequently a symlink into an unreadable directory, or a historical parent becomes a regular file, realpath throws EACCES or ENOTDIR. The helper suppresses only ENOENT. Inspection then rejects the approved history even though the effective recovered checkout is unchanged. Ordinary-directory old-path reuse is fixed; inaccessible or non-directory reuse is not. Required change: skip historical realpath observations for recovery supplements during retained inspection; continue checking the effective checkout and all live plan/apply preconditions. Verification: approve recovery, repurpose only an abandoned path or its parent in each described way, then require valid history and unchanged recovered identity and historical bytes. Also retain effective-checkout replacement rejection. Main retains the same unconditional call, so its separate preflight changes do not resolve this edge.

Other acceptance criteria are implemented statically: Worktrunk discovery, physical repository/branch/object/ancestor proof, ambiguity rejection, explicit ownership permission, exact clean recreation snapshots, dirty relocation preservation, lost-source rejection, and append-only repair. SPEC-1’s A/B ancestor repair remains fixed. STD-1’s physical-alias preflight appears resolved in both directions, including missing components and symlink/parent traversal. No scope creep identified.

Limits: read-only source, canonical specification, diff, and regression-definition review. No tests or phase commands ran. LSP references failed because the workspace lacks TypeScript. Parent owns runtime verification and integration checks.

## Independent runtime verification and required changes

The axis reports above remain separate and unchanged. Runtime verification disproves the Standards report's broad STD-1 resolution claim. It confirms the Spec report's retained-history finding. Prior FAILURE remains source-bound to 98f0da95; this verdict uses fresh b76c4896 evidence.

### STD-1 — Preflight and Worktrunk interpret the destination differently

NO ADR : Recreation can still occupy a historical source path before reporting an error.

- Severity: Medium. Classification: blocking. Status: partially resolved.
- File: mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts:54 and :85. Physical walk: :95-111.
- Rule: references/receipts.md requires a new unoccupied destination different from historical source paths. The initiative requires rejection before side effects.
- Observed fixture: historical path R/historical-alias/original, with historical-alias pointing to R. Destination R/hop/../original, with hop pointing to R/nested/child. Both historical fields use the historical alias. Worktrunk has removed the original checkout; its branch retains the exact committed source.
- The guard interprets the raw destination physically as R/nested/original. Its lexical comparison sees R/original versus R/historical-alias/original. Both comparisons pass. Worktrunk normalizes its configured destination to R/original and creates the historical checkout. The final raw-path realpath call throws ENOENT. Recorded mutation contains wt switch; historical_exists is true and physical_destination_exists is false.
- Impact: unsupported recovery mutates the checkout and occupies the old physical path. Required append-only repair cannot accept the occupied historical path. The original simple parent-alias reproduction now rejects safely, but this combined interpretation still blocks completion.
- Required change: bind preflight identity to the exact destination Worktrunk uses. Do not validate one path interpretation and pass another to mutation. Compare the effective physical destination with both historical fields before remove or switch. Preserve occupied-path gates and distinct physical destination recovery.
- Required validation: add this combined historical-alias and destination symlink/parent case for each historical field to source-recovery.test.ts. Require no remove/switch, unchanged registration/event bytes, and historical absence. Retain both alias directions, nested absence, inaccessible ancestors, and distinct destination success.
- Reproduction: BUN_OPTIONS=--install=fallback bun artifacts/snapshots/review-0018-traversal.ts. Output: artifacts/snapshots/review-0018-traversal.json. Isolated fixture removes only its own repository. Exit zero records the defect, not a safety pass.

### SPEC-2 — Retained inspection still observes abandoned paths

NO ADR : Unrelated inaccessible or non-directory reuse invalidates approved recovery history.

- Severity: Medium. Classification: blocking. Status: partially resolved.
- File: mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts:75-76 and :161-164.
- Ticket rule: “Record relocation or recreation through the approved append-only repair procedure. Inspect the recovered source before selecting the next phase.” The initiative requires unchanged approved preconditions and immutable history.
- Live plan/apply alone now checks historical absence. The later loop still calls optionalRealpath on every abandoned path during retained inspection. That helper suppresses only ENOENT.
- Observed fixtures first recreate source and approve valid recovery. One replaces only the abandoned path with a symlink into an unreadable directory. The other replaces only its abandoned parent with a regular file. Inspection reports historyValid false with EACCES and ENOTDIR respectively. Both recovered checkouts remain available, clean, on the expected branch, at the recorded commit/tree. Original event and approved supplement bytes stay unchanged.
- Impact: unrelated reuse blocks the repaired workflow although approved effective source remains intact. Ordinary-directory reuse is fixed; these forms are not.
- Required change: do not resolve abandoned historical paths when inspecting retained recovery supplements. Keep recorded absolute-path checks, live plan/apply absence checks, exact approved proof, and effective-checkout identity checks.
- Required validation: approve recovery, exercise unreadable-symlink and non-directory-parent reuse, and require valid history with exact effective source and unchanged bytes. Retain effective-checkout replacement rejection.
- Reproduction: BUN_OPTIONS=--install=fallback bun test artifacts/snapshots/review-0018-history.test.ts. Both defect assertions pass, 18 assertions in 3.77 seconds. Log: artifacts/snapshots/review-0018-history.log. These are defect reproductions, not safety acceptance tests.

### STD-3 — Inventory duplication remains unselected

NO ADR : Possible Duplicated Code. Severity: Low. Classification: non-blocking. Locations: scripts/source-recovery.ts:28-30,75-77 and scripts/path-repair.ts:46-50, relative to the worktree skill. The Standards report gives the full heuristic, optional change and checks. No documented-rule breach exists. This does not itself block completion.

### Earlier findings

Original simple physical-parent alias now rejects before mutation. artifacts/snapshots/review-0018-original-alias.json records an empty mutation list and absent historical checkout. This does not cover STD-1's combined interpretations.

SPEC-1 remains resolved for start A and implementation B repaired together at retained B. Focused tests preserve both source identities and original event bytes. STD-2/SPEC-2's ordinary-directory old-path reuse case passes. SPEC-2's inaccessible and non-directory cases fail as above. Effective-source replacement remains rejected.

## Validation

Executed on exact frozen source with BUN_OPTIONS=--install=fallback:

bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-blockers.test.ts

92 pass, 0 fail, 893 assertions, 52.85 seconds. Log: artifacts/snapshots/review-0018-tests.log. These are this worker's results, not inherited fix claims.

Coverage: moved dirty checkout preservation; physical repository and branch identity; committed recreation; stale absent registration; both historical fields; both alias directions; nested absence; symlink/parent traversal; normalized equivalents; dangling/unreadable ancestors; occupied paths; distinct physical destination success; A/B ancestor repair; changed recreated HEAD, tracked/untracked snapshots; lost/unknown/absent retained source; ambiguous candidates; pre-approval occupation; approved ordinary reuse; effective-source replacement; immutable events and phase selection.

Additional checks: original alias rejects without mutation; mixed lexical/physical traversal reproduces STD-1; two retained-history reuse cases reproduce SPEC-2. An initial traversal fixture had a syntax error; it was corrected before the recorded reproduction. No source code changed.

No whole suite, merge, rebase, push, tracker mutation, integration candidate or phase dispatch ran. Spec reviewer LSP references were unavailable because the workspace lacks TypeScript. No static-check success is claimed.

## Compatibility and coordination

Separate base preflight and phase work overlaps inspection.ts, recovery.ts, repair.ts, path-repair.ts and receipt guidance. Base extracts its own SourceRecoveryProof/helper; source owns snapshot-backed proof in source-recovery.ts. Base still has SPEC-2's unconditional historical realpath call. Base-only differences are compatibility context, not source findings.

Integration must preserve base publication/dispatch and squash recovery safeguards, ambiguity checks, inactive ownership, recreation snapshots, per-receipt ancestor identity, immutable supplements and effective-source checks. Reconcile product code and run the declared five-file check on the actual combined candidate. No candidate or resolution is approved here. Base movement does not alter this frozen verdict.

Caller owns the completed fix chain; fix-complete-0016 confirms prior fixer shutdown. No proposed reservations were supplied. Canonical review-coordination-0017.json remains consumed authority. Stale linked copies without the approved supplement are not publication authority. Source remains clean and exact; unrelated resources remain unchanged.

## Evidence and handoff

Consumed canonical refs: tracker/tickets/worktree-receipt-recovery-05-worktree.md; tracker/initiatives/worktree-receipt-recovery/index.md; CONTEXT-MAP.md; CONTEXT.md; docs/agents/domain.md; docs/agents/issue-tracker.md; docs/adr/index.md; workflows/worktree-receipt-recovery-05-worktree/events/fix-complete-0016.yaml; workflows/worktree-receipt-recovery-05-worktree/events/fix-result-355af50b-d2af-459c-9094-ee1b02466836.yaml; artifacts/snapshots/pr-draft-fix-0014.md; prior artifacts/reviews/review-review-0012.md; artifacts/snapshots/review-coordination-0017.json. Original alias script: artifacts/snapshots/review-0012-physical-destination.ts. Relative artifacts resolve inside this workflow.

This worker: OMP 19.7.0; session 01a2b1b4-1b3c-702b-85c1-b0627a74ad8c; instance 8a3b7ea4-1891-4aa6-af81-b0f622359a1a; run 26091b7e-4d14-4277-b103-cadf4579dac2. Released model: openai-codex/gpt-6.1-sol, revision 1.

Standards: run f85bfa4f-64d8-4af2-8e31-42816158f468; OMP 19.7.0; session 01a2b1b6-097f-768a-ac7d-f4c69888d1e8; instance e729941c-eaae-4b60-b4da-39d0f9898ee6. Spec: run 3cd0dea6-1276-4e14-83bc-0db5ecd231f3; OMP 19.7.0; session 01a2b1b6-097c-714a-8e60-735c905f77d0; instance 3096c81f-0667-44a4-a556-107eebaf0554. Both fresh depth-two activations released openai-codex/gpt-6.1-sol, revision 1. Selection used the live released caller, not startup defaults. Separate code-review-axis/v1 results passed schema, source, identity, model and transport-hash validation.

Both axis results were acknowledged after validation. Only owned panes closed. Resource observations confirmed both shutdowns. artifacts/snapshots/review-0018-axis-handoffs.json retains exact releases, transport references/hashes and shutdowns, without report duplication.

This is the sole review body: artifacts/reviews/review-review-0018.md. Result: events/review-result-26091b7e-4d14-4277-b103-cadf4579dac2.yaml. Parent owns final validation, tracker verdict, worker closure/shutdown and acceptance. Worker must not close itself.

Axis totals: independent Standards has 1 Low non-blocking finding; runtime verification adds 1 Medium blocking Standards finding and disproves static STD-1 resolution. Spec has 1 Medium blocking finding. Overall verdict: FAILURE. Next: parent validates and closes this worker before a separately authorized fix.

