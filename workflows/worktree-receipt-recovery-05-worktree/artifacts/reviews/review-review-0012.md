---
description: Independent Standards and Spec review of the fixed frozen source
title: Review moved and removed source recovery
type: Concept
---

# Review moved and removed source recovery

## Verdict

FAILURE for source 98f0da951bbca467e00b53a74d6bb10b0bb07413 only. Standards has one blocking Medium finding and one non-blocking Low smell. Spec reports no remaining findings. The parent independently reproduced the Standards blocker. Passing focused tests do not cancel that failure.

Review timestamp: 2026-12-26T00:55:05.984Z. Audience: the dispatcher and the source fixer. No integration, tracker completion, or source change is approved.

## Scope and identities

- **Ticket:** tracker/tickets/worktree-receipt-recovery-05-worktree.md. Backend: local-markdown. Initiative: tracker/initiatives/worktree-receipt-recovery/index.md.
- **Branches:** source feature/worktree-receipt-recovery-05-worktree; base master.
- **Frozen source:** commit 98f0da951bbca467e00b53a74d6bb10b0bb07413; tree 88fa21eaa2af1d67b7dc0dea7e418cd2801e7c0d.
- **Review base:** 5c524f01bbcb161e7036d83bb08b2e90b2da22fc; tree 498c1e6c6b2decbc6b8b73f92acff84a3aaa669b. Publication HEAD matched this base during review.
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/recovered-worktree-receipt-recovery-05-worktree.
- **Publication checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles. Canonical alignment, tracker, initiatives, and workflow stores are repository-backed here.
- **Physical repository:** both checkouts share /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git. Initial source inspection found one candidate, valid history, and clean exact source.

Full committed comparison:

```sh
git diff 5c524f01bbcb161e7036d83bb08b2e90b2da22fc...98f0da951bbca467e00b53a74d6bb10b0bb07413 -- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree
```

Also inspected the fix diff f69df15a2798f83ed2f1bc573cc086482803cd8d..98f0da951bbca467e00b53a74d6bb10b0bb07413. Review was not limited to fixes. Commits: 98f0da95 recovery proof; f69df15a source recovery; 9c221182 ticket claim; 84b9643d quoted tracker schemas. Only the worktree skill's committed ticket changes are findings scope.

Changed scope, relative to the repository:

- **Start procedure:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/start.md.
- **Receipt contract:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md.
- **Inspection:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts.
- **Path proof:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts.
- **Recovery decision:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts.
- **Repair procedure:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts.
- **Recovery tests:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts.
- **Source recovery:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts.
- **History consumer:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts.

Affected contracts: Worktrunk source inventory and physical Git identity; source recovery permission and preservation; path-repair proofs; receipt history supplements; inspector recovery; source-bound phase selection.

Canonical CONTEXT-MAP.md, CONTEXT.md, domain configuration, tracker configuration, ticket, initiative, and ADR index were read through mq. No relevant ADR applies. The sole indexed Pi Ink cleanup ADR does not govern this code.

## Standards

Verdict: FAILURE. One blocking documented-standard finding remains; one non-blocking smell remains. Paths below are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

STD-1 — Medium, blocking, partially resolved — scripts/source-recovery.ts:51,75-82. Rule: references/receipts.md, ‘Moved or removed source recovery’, requires a new destination different from historical source paths. The added guard compares ‘resolve(path) === resolve(destination)’. This resolves lexical components, not symlinked parents. [INFERENCE] With absent /root/original and /root/alias pointing to /root, destination /root/alias/original passes the guard. Worktrunk can recreate the historical physical path; the postcheck compares realpath(destination) with the observed root and accepts it. Repair then rejects the now-occupied historical path at scripts/path-repair.ts:42. Thus recovery can still mutate registrations/checkouts before rejecting an unsupported destination. Required fix: compare physical parent identities and unresolved path suffixes for destination and both historical paths before Worktrunk mutation. Validation: add a parent-symlink alias case; require rejection before remove/switch, unchanged registrations and receipts, and no recreated historical checkout. Existing lexical-equivalence coverage does not exercise this case.

STD-2 — Resolved for the reported defect — scripts/path-repair.ts:42 now gates historical-path absence with recheck. Retained inspection still verifies the corrected checkout identity. The added regression covers unrelated ordinary-directory reuse after approval and rejection of a replacement at the effective source. The snapshot change also removes the old per-receipt HEAD equality for ancestor repairs. These are static conclusions, not claimed test results.

STD-3 — Low, non-blocking judgement call — Possible Duplicated Code remains at scripts/source-recovery.ts:28-30,69-71 and scripts/path-repair.ts:45-49. Each repeats ‘Array.isArray(...) ? ... : ....schema === 2 ? ....items : undefined’ and Worktrunk inventory setup. Extract one read-only inventory adapter; retain operation-specific identity checks. Validate discovery, recreation and repair against both inventory representations. This is not a documented-rule breach.

Limits: reviewed the full committed diff and fix diff; no tests, source writes, or phase execution. The Pi Ink cleanup ADR is unrelated. Main changes overlap proof types, inspection and recovery; integration must preserve both contracts. No combined candidate was assessed. The prior FAILURE remains historical; this verdict concerns only the stated source.

## Spec

Verdict: SUCCESS for the static Spec axis. No remaining missing requirements, incorrect implementations, or scope creep identified. Scope: worktree skill only; source 98f0da951bbca467e00b53a74d6bb10b0bb07413 against 5c524f01bbcb161e7036d83bb08b2e90b2da22fc. Canonical specification: tracker/tickets/worktree-receipt-recovery-05-worktree.md and its initiative. No relevant ADR applies.

SPEC-1 — resolved. The ticket requires: ‘Record relocation or recreation through the approved append-only repair procedure.’ scripts/source-recovery.ts:82 pins the selected recreation snapshot. scripts/path-repair.ts:59-64 compares current source against that snapshot, while lines 56-57 and 84-85 validate each receipt’s ancestry and original commit/tree. The returned correction changes paths only. The A-to-B multi-target regression checks both identities and original bytes. Frozen-phase relationship checks remain in source-transition.ts and receipt-diagnostics.ts; the snapshot does not replace receipt identities or authorize a reused verdict.

SPEC-2 — resolved. The initiative requires: ‘Require an approved repair plan and unchanged preconditions.’ scripts/path-repair.ts:42 now limits abandoned-path absence to live plan/apply checks. Retained inspection still verifies effective checkout identities at lines 88-89. Regression definitions cover post-approval old-path reuse, replacement-source rejection, and pre-approval reoccupation.

Full acceptance is implemented statically: Worktrunk discovery verifies repository, branch, objects and ancestry; ambiguous candidates block without cwd fallback; recreation requires explicit inactive-owner permission, no lost uncommitted work, an exact retained branch, and an unoccupied distinct destination. Historical paths and normalized equivalents reject before mutation. Existing changes and owners remain untouched. Checksum-bound approved repair, fresh inspection, and normal phase gates remain separate. Regression definitions cover moved dirty source, removed source, stale registration, ambiguity, absent retained source, changed snapshot, occupied paths and lost/unknown work.

Validation limits: read-only diff, specification, implementation and regression-definition review. No tests executed, no integration candidate reviewed, and no source or workflow records changed. Parent owns runtime checks. Prior FAILURE applies to f69df15a only; this result does not approve merge or completion.

## Parent verification and required fixes

### STD-1 — Physical aliases still recreate a historical destination

NO ADR : Recovery mutates a checkout before it rejects an unsupported physical destination.

- **Severity:** Medium. Classification: blocking. The original destination defect is only partially resolved.
- **Location:** mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts:51 and :75-82. Repair rejection: scripts/path-repair.ts:42, relative to that skill.
- **Documented rule:** references/receipts.md, “Moved or removed source recovery”, requires a new unoccupied destination different from historical paths. Lexical normalization alone does not establish physical difference.
- **Observed case:** an isolated repository had a missing historical original path. A sibling alias symlink pointed to its parent. Recovery used alias/original as destination. recoverSource returned success with source_path equal to the historical original physical path. A Worktrunk switch ran, and historical_path_exists became true.
- **Completion impact:** the returned recovery request cannot satisfy the required append-only repair because the historical path is occupied. The safety check must reject this destination before Worktrunk mutation, not after creating source.
- **Required fix:** compare physical existing-ancestor identities and remaining absent path components for the destination and both historical fields before remove or switch. Preserve normal distinct-destination recovery and occupied-path protection.
- **Required validation:** extend source-recovery.test.ts with symlinked-parent aliases to both historical fields. Require rejection before remove/switch, unchanged registrations and event bytes, and no historical checkout. Include nested absent components and the current lexical-equivalence cases.

The parent reproduction confirms the Standards report's inference. Its retained script uses a temporary repository and removes only its own fixture. Evidence: artifacts/snapshots/review-0012-physical-destination.ts and review-0012-physical-destination.json.

### STD-3 — Inventory duplication remains

NO ADR : Possible Duplicated Code. Severity: Low. Classification: non-blocking. Locations: scripts/source-recovery.ts:28-30,69-71 and scripts/path-repair.ts:45-49, relative to the worktree skill. The Standards report records the repeated schema decoder and suggested adapter. It remains unselected and does not itself block completion. Validation for an optional change must cover discovery, recreation, and repair with both inventory representations.

### Resolved prior blocking findings

STD-2 and SPEC-2 are resolved for abandoned-path reuse. Live plan/apply still requires absence; retained inspection verifies the effective checkout instead. The runtime regression preserved unrelated old-path data and rejected a replacement at the effective source.

SPEC-1 is resolved for start A and implementation B. The selected recreated snapshot binds exactness at B. Per-receipt tree and ancestry checks preserve A and B identities. The runtime regression repaired both events together and retained original bytes.

The independent Spec report describes lexical normalized equivalents as covered. That static statement does not cover the separately reproduced physical alias. Keep the axes separate: Standards fails; Spec's static report passes. The combined verdict remains FAILURE because STD-1 blocks completion.

## Validation and acceptance coverage

Executed from the exact source checkout with BUN_OPTIONS=--install=fallback:

```sh
bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-blockers.test.ts
```

Result: 89 pass, 0 fail, 571 assertions, 42.42 seconds. Log: artifacts/snapshots/review-0012-tests.log. These are this worker's results, not inherited implementation claims.

| Requirement or edge | Observed result |
| --- | --- |
| Moved dirty checkout, physical Git identity, tracked and untracked changes | Focused test passes; changes and original receipt bytes survive approved repair |
| Removed committed source, including stale absent registration | Focused tests pass through Worktrunk recreation and inspection |
| Both historical fields and lexical normalized destinations before mutation | Focused test passes; no remove/switch and unchanged registrations |
| Physical parent-symlink equivalent destination | Isolated reproduction fails safety contract; Worktrunk recreates historical physical path |
| Start A and implementation B repaired together at retained B | Focused test passes; both source identities and original bytes survive |
| Approved history after unrelated old-path reuse | Focused test passes; history remains valid and unrelated data survives |
| Occupied destination or historical path before approval | Focused tests reject without overwriting data |
| Recreated HEAD, tracked, or untracked changes | All three focused cases reject before approval |
| Lost, unknown, or absent retained source | Focused cases reject recovery from a commit alone |
| Multiple candidates | Focused test blocks without cwd fallback or repair append |
| Effective-source replacement | Focused case makes history invalid and preserves replacement data |
| Immutable events and normal phase selection | Focused repair/inspection/recovery checks pass |

The isolated alias command ran with the same prepared Bun fallback setting and exit code zero. It demonstrated the product defect, not a passing safety check. Its JSON records returned proof, Worktrunk mutation, and occupied historical path.

LSP references were unavailable: typescript-language-server could not locate a workspace TypeScript installation. Imports and source call sites were inspected directly. No static-check success is claimed. No whole suite, merge, rebase, push, tracker mutation, or integration candidate ran.

## Compatibility and preservation

The designated base contains separate preflight, phase dispatch, path-repair, and recovery work. Two-dot source-versus-base comparison includes those base-only differences; they are compatibility context, not ticket-source defects. The committed three-dot ticket diff above remains the review scope.

Both sides change path-repair.ts, repair.ts, inspection.ts, recovery.ts, workflow.ts, and receipt guidance. The base defines its own recovery proof and helper; the source adds snapshot-backed recreation in source-recovery.ts. Integration must preserve base publication/dispatch safeguards, ancestor receipt support, historical-path reuse, effective checkout identity, and source snapshot checks. A clean text merge would not prove compatibility.

A future resolved source needs targeted product-code reconciliation and independent review. Run the declared five-file integration check on the actual combined candidate. This source review approves no resolution or candidate. Base movement alone does not invalidate this verdict; source commit/tree changes require fresh review.

Canonical history inspection was valid and identified the exact clean source. The assigned coordinator retained ownership; the prior fixer had confirmed shutdown. No proposed-ticket goal reservation was supplied. Stale linked workflow copies lack the approved supplement and are not publication authority. This review preserves original hashes, prior receipts, source, branch, tracker, unrelated resources, and the parent pane.

## Evidence and handoff

- **Consumed records:** fix-complete-0010.yaml; fix-result-3faa478f-49ab-434d-9bac-dc9383dc1597.yaml; artifacts/snapshots/pr-draft-fix-0008.md; prior artifacts/reviews/review-review-0006.md and its source-bound finding IDs.
- **Independent reviewers:** Standards run 2594eaf4-884f-470f-a683-f14f58bbda3f; Spec run c316893c-71cf-4673-9577-b53036808690. Both were fresh verified Tern workers at depth two.
- **Model evidence:** both released OMP 19.7.0 activations used openai-codex/gpt-6.1-sol. The caller live probe bound the released parent activation before selection. Separate typed prose results passed schema, source, model, and transport-hash validation.
- **Closure evidence:** both results were acknowledged after validation. Only their owned panes closed. Resource observations confirmed shutdown for both. artifacts/snapshots/review-0012-axis-handoffs.json retains releases, assigned references, hashes, and closure observations without duplicating report bodies.
- **Publication boundary:** this is the sole review body, artifacts/reviews/review-review-0012.md. Result receipt identity: review-result-f4e3cb6d-1e98-4e0d-945f-9b240f8daedc. The dispatcher owns final result validation, tracker verdict, this worker's shutdown, and parent acceptance.

Axis totals: Standards 2 remaining findings, worst Medium and blocking; Spec 0 remaining findings. Verdict: FAILURE for the exact frozen source.

