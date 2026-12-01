---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-19-godot-preferences
receipt_id: finish-finished-0028
source_commit: 662d61fec22157eb87a76fc8474291799872a69d
source_tree: 7b8c08a168d9cf2d6063522019a698b0590acbf0
---
# Godot preferences: finished

## Implementation

Fix SPEC-3 only from [review-0011](../events/review-0011.yaml). Resolve the selected project's physical path and containing Git repository. Reject preference destinations inside either boundary before creating state. Resolve existing symlink ancestors and check the created directory again. Keep non-Git project support and lexical project identity unchanged.

Add isolated owner-command coverage for direct repository HOME, symlinked repository state, selected-project storage, and external HOME success with metadata preservation. Update owner guidance with nested-project examples. Contract owners, format versions, and mentor restoration remain unchanged.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/references/preferences.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts

Commit hooks updated generated developer plugin and marketplace versions to 0.2.90. Source commit: 662d61fec22157eb87a76fc8474291799872a69d. Source tree: 7b8c08a168d9cf2d6063522019a698b0590acbf0.

## Validation

The unchanged SPEC-3 probe exits 0. Both forbidden owner merges exit 1 and neither preference file exists. The owner suite passes 10 tests and 85 assertions. Bash syntax and public manifest validation for mentor, brainstorming, and project exit 0. Actual current and both untagged legacy reads preserve bytes. Authorized merges preserve nested authored metadata. Explicit legacy, v99, and collision reads and merges reject with exact byte preservation. Existing normalized-path and non-Git scenarios pass.

[Commands](../artifacts/evidence/fix-0014/commands.json), [persisted-content proof](../artifacts/evidence/fix-0014/persisted-content.json), [source identity](../artifacts/evidence/fix-0014/source.json), and [resource observations](../artifacts/evidence/fix-0014/resources.json) retain full evidence. Native Windows is unverified. No merge-candidate check is claimed.

## Review history

[review-0005](../events/review-0005.yaml) and its [immutable artifact](../artifacts/reviews/review-review-0005.md) remain unchanged. [fix-0008](../events/fix-0008.yaml) and [snapshot](../artifacts/snapshots/pr-draft-fix-0008.md) resolved SPEC-1 and SPEC-2. [review-0011](../events/review-0011.yaml) returned FAILURE for 718bd1df693d564556b37c13cbb68b8bcf439a44. Its [immutable artifact](../artifacts/reviews/review-review-0011.md), [review-complete-0012](../events/review-complete-0012.yaml), and [fix-start-0013](../events/fix-start-0013.yaml) remain authoritative history.

Resolved selected finding: SPEC-3. Unresolved selected findings: none. State: FINISHED. The prior FAILURE is stale for this changed source. Independent review completed; see review-0017 below. The current source now has an independent SUCCESS verdict.

## Resources and publication

No services started. No out-of-band signals sent. Fixer terminal t2yf was removed. Owned fixer process shutdown is confirmed. Temporary smoke fixtures were removed. Source and publication checkouts share the real Git common directory /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/.git.

Reviewed work is squash-integrated and published on origin/master. The ticket is completed; see the terminal record below.

## Open questions

None.

## Canonical references

- tracker/tickets/skill-contract-manifests-19-godot-preferences.md
- workflows/skill-contract-manifests-19-godot-preferences/events/fix-0014.yaml
- workflows/skill-contract-manifests-19-godot-preferences/artifacts/snapshots/pr-draft-fix-0014.md
- workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/fix-0014
- workflows/skill-contract-manifests-19-godot-preferences/projections/pr-draft.md
- workflows/skill-contract-manifests-19-godot-preferences/projections/implementation-log.md
- workflows/skill-contract-manifests-19-godot-preferences/projections/latest-status.yaml


## Parent closure

[fix-complete-0015](../events/fix-complete-0015.yaml) records parent validation of clean source `662d61fec22157eb87a76fc8474291799872a69d`: 10 tests, 85 assertions, and both unchanged SPEC-3 acceptance scenarios. [Parent proof](../artifacts/evidence/fix-0014/parent-validation.json) binds source, delivery, artifact checksums, and confirmed resource shutdown. Delivery acknowledged; fixer terminal removed. Independent review completed; see review-0017 below. No merge or push.


## Current independent review: review-0017

[review-0017](../events/review-0017.yaml): **SUCCESS** for clean source `662d61fec22157eb87a76fc8474291799872a69d`, tree `7b8c08a168d9cf2d6063522019a698b0590acbf0`, against frozen base `abfde79f94df05e518876a67aa350a84d0a5c91d`. [Immutable review](../artifacts/reviews/review-review-0017.md). Standards: one non-blocking P3 recommendation (`STANDARDS-1`, duplicated field registry); Spec: zero findings. Prior `SPEC-1`, `SPEC-2`, and `SPEC-3` are resolved. No blocking findings remain.

[review-complete-0018](../events/review-complete-0018.yaml) records verified delivery and ten artifact checksums, parent validation, canonical tracker verdict publication, and confirmed reviewer/axis shutdown. [Parent proof](../artifacts/evidence/review-0017/parent-validation.json) retains the parent suite (10 tests, 85 assertions) and both containment scenarios. [Review commands](../artifacts/evidence/review-0017/commands.json) retain public manifest, owner read/write, byte-preservation, and shell-consumer checks. Native Windows is unverified.

The review covered frozen source only. Subsequent integration, publication, and cleanup are recorded below.


## Finished: finish-finished-0028

[finish-finished-0028](../events/finish-finished-0028.yaml): **FINISHED**. Independent [review-0017](../artifacts/reviews/review-review-0017.md) covers source `662d61fec22157eb87a76fc8474291799872a69d`. Squash `689d7a564cf5d55254b9314770a5dcc6cd598bbb` with tree `d3f64fe9589790fa17323eb7354ce911ca839a74` is published on `origin/master`. [Ticket publication](../artifacts/evidence/finish-0022/tracker-publication.json) verifies completed canonical tracker state and all six acceptance criteria.

Candidate validation passed 10 tests, 85 assertions, actual current/historical owner reads and authorized merges, byte-preserving rejection, repository containment, shell consumption, and nine public manifest operations. [Full check output](../artifacts/evidence/finish-0022/check-2.log) and [integration mapping](../artifacts/evidence/finish-0022/integration-boundary.json) bind the evidence to the integrated commit. Native Windows remains unverified. `STANDARDS-1` remains a non-blocking P3 recommendation.

The first attempt failed an overly broad HOME-empty smoke assertion caused by Bun cache creation. [finish-failed-0021](../events/finish-failed-0021.yaml) and its evidence are preserved. The corrected acceptance runner checks preference storage specifically and captures full stdout/stderr. No reviewed product source changed.

[finish-worktrees-removed-0027](../events/finish-worktrees-removed-0027.yaml), [Worktrunk cleanup](../artifacts/evidence/finish-0022/cleanup.json), and [absence confirmation](../artifacts/evidence/finish-0022/cleanup-confirmation.json) verify removal of the source and both recorded candidates, including the failed candidate. Their branches, filesystem paths, and desktop workspaces are absent. Phase-owned shutdown is confirmed. Unrelated user files retain their original hashes. No remaining workflow action.
