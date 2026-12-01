---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-21-campaign-persistence
receipt_id: fix-start-0043
source_commit: 86b0bff21b164d97bdc497cdc9a3bce0b4b93131
source_tree: 3e75bbfede76b1c92e7b3d0759ecb45c911fcdf0
---
# Campaign persistence — review attempt 7

## Current source and status

State: FIXING. Fix attempt7 is active for P-010. Latest fix result: fix-0038. Branch: feature/skill-contract-manifests-21-campaign-persistence. Base: master.
Commit: 86b0bff21b164d97bdc497cdc9a3bce0b4b93131. Tree: 3e75bbfede76b1c92e7b3d0759ecb45c911fcdf0.
Formal review-0041 resolves P-003 on exercised contexts but keeps P-010 partially unresolved and blocking. No SUCCESS applies. The source stays unchanged. Parent review-complete-0042 records acknowledged delivery and confirmed shutdown of all13 owned identities. No automatic fix, integration, push or ticket completion is authorized.

## Full feature context

The ttrpg-gm owner persists complete campaign Markdown through scripts/campaign.ts. Creation produces ttrpg-campaign/v2. Readers accept complete unversioned ttrpg-campaign/v1 and declared v2 without changing saved bytes. The public manifest separates production from acceptance and resolves authoritative owner definitions. Explicit upgrade and authorized mutation use only the declared lossless v1-to-v2 prefix conversion.

Default reads expose only the validated title, visible metadata and public Current Situation. GM reads return exact private saved bytes. Updates require exact expected content and preserve unrelated narrative, hidden state, safety settings and unknown sections. Identity ambiguity, malformed structure, stale writes and delimiter injections fail without changing the save. Extracted .skill archives use SKILL_CONTRACTS_ROOT for the installed authoritative shared runtime.

The exercised prior fixes remain: S-001/P-001 title and metadata privacy; P-002 installed runtime; S-002 opaque adult notes; R-001 exact actual adult header and SETTINGS changes; P-005 unique Lines/Veils; P-004 private corruption recovery; S-003 comment-aware ranges; P-006 public-only resumes; P-007 bounded hooks; P-008 complete visible level-two heading selection; P-009 retained heading text, order and count. Genuine duplicate, missing, reversed or newly introduced structure remains invalid. Earlier P-003 closure claims were incomplete; review-0035 selected it again. Historical claims remain unchanged and do not establish current acceptance.

## Selected resolutions

P-003: Evaluate replacement identity fields with the actual saved line prefix. A scalar begins after its metadata label, not at the start of a saved line. Schema-like narrative can save in Character, Location, Session, Universe, Lines and Veils when the reader accepts it. Actual line-start or comment-opener declarations remain invalid. No phrase allowlist or weakened source/destination validation was added.

P-010: Use one comment-retention guard for every supported selected body and scalar, rather than a hooks-only branch. Preserve exact comment bytes, order and count. Reject new, changed, removed, reordered or extra comments and delimiters. Mask retained comments with spaces while preserving LF and offsets for heading checks. Keep existing heading text/order/count and real insertion context. Preserve bounded hooks and every byte outside the selected range.

No new target, format version, Markdown dialect, compatibility shim or shared abstraction was added. No ADR applies. Existing owning definitions, guidance and changelog now state the common preservation boundary.

## Changed files and commits

- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign-owner.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/scripts/campaign.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/contracts/campaign-v2.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/session-management.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/ttrpg-gm/CHANGELOG.md`

Source commits: 6d1b560a90a77b513e8a222c8abb10e528c9784c implements the shared guard and regressions; 9a34787f84a6f2ce8196143f402c8bb84ad8f036 removes only this session's two hook-generated global bundle bumps; 86b0bff21b164d97bdc497cdc9a3bce0b4b93131 documents the public function contracts identified by Standards. No history rewrite occurred. The bundle-version hook rejected a version decrement; only that generated-version step was skipped for the removal and comment-only commits. No campaign safety check was bypassed. The net source change from the consumed review stays inside the six owner paths above.

## Source-only reviews

Fresh Standards and Spec axes read the full owner comparison against b07c92448e90641bbc5d5cf5960e7a75e509e9e7, not only this fix. Standards initially identified missing public function contracts. The final comment-only commit resolves that finding. Both axes then read the complete exact final comparison and bind this commit/tree. Standards reports no remaining hard violations and two optional duplication smells. Spec reports no actionable source findings or scope creep. Optional duplication cleanup remains out of scope.

Original reports, final rechecks, prompt-submission correction and native turn-2 completion remain in auxiliary evidence. The axes used explicit human result contexts and unversioned prose. They did not run tests, build, lint or formatters. Their conclusions are not formal review or runtime acceptance.

## Verification

The owner suite ran once on the exact final clean committed source, after both substantive source-only axes and their exact-source rechecks. It returned exit 0: 13 tests passed, 0 failed, 2,720 assertions. The verifier used a 900-second command deadline and a 600-second subprocess deadline, not the interrupted 30-second capture from the historical review.

Public manifest validation and resolution of both ttrpg-campaign/v1 and ttrpg-campaign/v2 returned exit 0. The final real-command matrix passed all 760 checks across 912 commands. It covers accepted raw historical/current reads; exact v2 creation from either; prefix-only explicit upgrade; all six scalar narrative targets; exact retained comments in all nine marked bodies, SITUATION, hooks and six scalar targets; an original PC Motivation update; full persisted-file and private reload equality; public privacy; stale writes; new/changed/removed/reordered/extra/fragment comments; true declarations; heading/context rejection; actual package.ts archive creation/extraction; installed SKILL_CONTRACTS_ROOT commands; and missing/invalid runtime controls.

The final proof uses only synthetic fixtures and removes them afterward. Its full scripts, argv, cwd, stdout, stderr, exit codes, assertions and exact source binding remain in checksum-bound JSON evidence. The earlier post-fix matrix passed 756 checks across 902 commands. Two earlier harness expectations were incorrect: an unrelated header label in Safety Settings is not prohibited, and text after PC_START on the same line is inline. Original scripts and observed logs remain intact beside the corrections. No product guard was weakened to satisfy a harness.

Both source-only tabs completed native turn 2 and closed normally. Their exact OMP identities remained suspended. The parent approved SIGCONT then SIGTERM for only PID1820690/start21414371 and PID1820691/start21414371 on boot5991de78-8389-4819-a4c0-3afc5e717e55. Fresh boot/start/run checks preceded each signal. Bound pidfds observed both exits, the resource observer reports stopped, and independent /proc checks show both absent. No SIGKILL or unrelated signal occurred. Main terminal is closed; all owned process shutdown is confirmed.

Evidence: artifacts/evidence/fix-0038/validation.json, command-smoke.json, precommit-smoke.json, auxiliary.json and history-preservation.json.

## Historical formal reviews

All six FAILURE verdicts bind only their original source. All earlier events, snapshots, reviews and referenced evidence remain byte-identical.

| Review | Verdict | Reviewed commit | Immutable artifact |
| --- | --- | --- | --- |
| review-0005 | FAILURE | `0e94094fd2a33de6396b4954f08f3f1ef0a550cc` | artifacts/reviews/review-review-0005.md |
| review-0011 | FAILURE | `964fd6f25026b5f2ab55fca4a726d2ef1566157a` | artifacts/reviews/review-review-0011.md |
| review-0017 | FAILURE | `a0d1887d776ebf1550754913a1de6507c1db1d07` | artifacts/reviews/review-review-0017.md |
| review-0023 | FAILURE | `a8c8b7e38483706ed8cc92a875f87a090cf512c0` | artifacts/reviews/review-review-0023.md |
| review-0029 | FAILURE | `57285f1ff17ff58c3a9cd7510c29555a739317b1` | artifacts/reviews/review-review-0029.md |
| review-0035 | FAILURE | `74d9c5436d8721822581cf75bdc4aa932ee9faee` | artifacts/reviews/review-review-0035.md |

Review-0035 confirms the exercised P-009 fix and selects partially unresolved P-003 plus new P-010. Its original matrix contains a documented SITUATION selector error. Its corrected whole-level-two-boundary proof and genuine product failures remain historical evidence. No old-source failure was rerun merely to confirm it.

## Publication coordination

The parent held all campaign workflow and projection writes while domain23 completed reserved master integration and publication. All source work, final verification and result preparation remained separate and temporary. Native message notifications later arrived without their control text. The parent supplied an explicit temporary publication-control file; this fixer read its release and checked the exact clean source, canonical destinations and all89 prior immutable file hashes before publishing. No suite rerun or source change followed the hold. The parent reports domain23 complete and retains all master metadata commits, acknowledgement, main closure and fix-complete-0039.

## Ownership and limits

No static typecheck, LSP initialization or live GM execution is claimed. Only synthetic fixtures were used. The known TypeScript prerequisite remains unavailable. No tracker mutation, claim change or ticket completion occurred. No formal review was started. The original parent retains the claim. Formal delivery is acknowledged; main and auxiliary sessions are closed with confirmed shutdown. Parent completion is fix-complete-0039.

Canonical consumed records: events/fix-start-0037.yaml, events/review-0035.yaml, events/review-complete-0036.yaml, events/implementation-0002.yaml, events/fix-0032.yaml, events/fix-complete-0033.yaml, artifacts/snapshots/pr-draft-fix-0032.md, original owner-request-4 evidence, canonical ticket and initiative.
Canonical outputs: events/fix-0038.yaml, artifacts/snapshots/pr-draft-fix-0038.md, artifacts/evidence/fix-0038/ files, manifest.yaml and projections/latest-status.yaml, pr-draft.md, implementation-log.md. Mutable projections have no checksum-bound artifact pointers.


## Parent completion: fix-complete-0039

[Completion](../events/fix-complete-0039.yaml) records exact authoritative receipt/artifact/source validation, formal delivery acknowledgement and confirmed main/axis shutdown. All 21 registered run-owned identities are stopped. Main closure needed no extra signal; only the two exact approved auxiliary identities received CONT/TERM.

[Independent parent proof](../artifacts/evidence/parent-fix-smoke-0039.json) passes 60 actual commands on both accepted inputs: exact retained comments in PC/SITUATION/Location/Lines; inline schema-like scalar prose with and without comments; full persisted bytes and declared historical prefix; safe private/default reloads; no-write rejection for stale, introduced/changed/removed/reordered/extra/fragment comments, new headings and true declarations. Final suite: 13 tests / 2,720 assertions. Final runtime matrix: all 760 checks across 912 commands pass.

The publication hold was respected until domain23 owner explicitly reported finish/publication and released it. A readable temporary control file recovered dropped native message text. Campaign publication occurred once afterward; domain artifacts, plugin versions and unrelated edits stay outside exact-path metadata commits. No campaign integration, push, tracker mutation or completion.

No static typecheck or live GM claim. P-003/P-010 are resolved implementation claims, not formal SUCCESS. Changed source needs a fresh independent review. All six historical formal reviews remain source-bound and unchanged.


## Formal review attempt 7: review-start-0040

[Start](../events/review-start-0040.yaml) freezes `86b0bff21b164d97bdc497cdc9a3bce0b4b93131` / tree `3e75bbfede76b1c92e7b3d0759ecb45c911fcdf0` against observed base `74886aa630fd560e8a501448316c86a43e5342b1`. A fresh reviewer checks all13 owner paths and every acceptance criterion through separate Standards and Spec axes plus real owning commands. Both full owner comparisons are byte-identical (94390 bytes; SHA256 `2f3dab0b831e23461f92e22d8080dbbe72688447a723a47ebd594369cadbb872`).

Fix0038 claims P-003/P-010 resolved; its snapshot and checksum-bound evidence remain immutable. All six earlier formal verdicts stay source-bound. Review attempt7 has no verdict yet. Same parent retains the claim. Latest source sessions are stopped; no reservations, blockers or observed overlaps prevent dispatch. Domain23 publication hold is released. Unrelated edits and domain records are preserved. Source remains read-only; no integration, campaign push or ticket completion is authorized.


## Formal review result: review-0041

[Review](../artifacts/reviews/review-review-0041.md) and [result](../events/review-0041.yaml) bind the unchanged source86b0bff2. Verdict: FAILURE. Standards identifies one P2 finding mapped to P-010; Spec has no source-only blocker. P-003 and the other12 historical findings are resolved for exercised cases. P-010 remains partially unresolved: accepted multiline-comment scalar values cannot perform a preserving update. Full finding, commands and evidence live only in the immutable review artifact.

The suite ran once:13pass/0fail/2720assertions. Corrected matrix:706checks passed; original42 harness-control errors remain retained.24 multiline cases reproduce P-010. Recovery/resume walkthrough:14checks passed, not live GM execution. Independent parent single-line acceptance:14 campaign commands plus4 MQ fixture commands passed; this does not clear P-010. No static typecheck is claimed.

Delivery is independently validated and acknowledged. Both source-only axes closed normally. Main pane removal succeeded, but the exact main OMP identity and its registered Python child remain alive after normal closure. At result publication, scoped additional-signal approval was required; parent completion below records its resolution. No SIGKILL or unrelated signals. Acceptance is recorded separately from pending cleanup. No automatic fix, integration, push or ticket completion. All six earlier formal review bodies remain unchanged.


## Parent completion: review-complete-0042

[Completion](../events/review-complete-0042.yaml) records independently verified authoritative/delivered equality, all artifact hashes/bytes, readable source-bound review, unchanged clean source and acknowledged delivery. [Independent parent proof](../artifacts/evidence/parent-review-smoke-0042.json) retains18 actual commands, including14 campaign commands, exact single-line comment/identity acceptance, public/private/full-file checks, stale and changed-comment no-write rejection, direct scalar-boundary inspection and complete lifecycle evidence. It does not clear P-010 or duplicate the reported multiline failures.

Normal main-pane closure left one suspended OMP and its registered Python child. The user explicitly approved only their exact boot/start identities. Fresh identity/run or lineage checks and bound pidfds preceded SIGCONT then SIGTERM to the main OMP. The Python child exited without a direct signal. Both pidfd exit events were observed; all13 registered run-owned identities are stopped. No SIGKILL or unrelated signal occurred. The source-only axes closed normally earlier.

Current verdict: FAILURE on unchanged86b0bff2. P-010 is the only blocking finding; P-003 and the other12 prior findings are resolved for exercised cases. All seven formal review artifacts retain their source-bound identities and original bytes. Only exact campaign workflow/tracker metadata paths are committed locally. Domain23 artifacts, current plugin versions and unrelated edits remain outside these commits. No campaign source change, automatic fix, integration, push or ticket completion.


## Fix attempt 7: fix-start-0043

[Start](../events/fix-start-0043.yaml) consumes current [review-0041](../events/review-0041.yaml) and [completion](../events/review-complete-0042.yaml). A fresh independent fixer resolves only P-010 on source `86b0bff21b164d97bdc497cdc9a3bce0b4b93131` / `3e75bbfede76b1c92e7b3d0759ecb45c911fcdf0`. Accepted multiline opaque comments must remain whole in scalar update ranges. Existing historical acceptance, private/default behavior, exact unselected bytes and all thirteen other exercised finding dispositions remain protected.

The24 reported accepted-read/rejected-update pairs are authoritative failing-before evidence, not rerun merely to confirm. New-source acceptance must exercise the complete cases and boundary controls. Same parent retains claim; prior reviewer/axes all13 owned identities stopped. Fresh coordination reports no reservations, blockers or overlaps; unrelated unknown inventory remains incomplete. No takeover, master publication hold, automatic review, integration, push or ticket completion. Domain artifacts/current plugin versions and unrelated edits are preserved.
