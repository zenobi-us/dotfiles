---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-19-godot-preferences
receipt_id: fix-0008
source_commit: 718bd1df693d564556b37c13cbb68b8bcf439a44
source_tree: 6a7f88a761747efff68f5f17f973edc9c19ea025
---
# Godot preferences: fix-0008

## Ticket and problem

[Canonical ticket](../../../tracker/tickets/skill-contract-manifests-19-godot-preferences.md): make personal preference identity stable and reject unsupported explicit identities without changing bytes.

## Implementation

SPEC-1: Normalize exposed Git Bash prefixes to a stable canonical result before hashing. Validate the complete new record before opening its destination. Add owner-command creation and readback coverage and update path guidance.

SPEC-2: Reject explicit legacy tags in the owner validator. Add read and authorized-merge rejection coverage with exact byte preservation. Both supported untagged shapes remain readable and losslessly mergeable.

Source commits: 36ff88f6 and 718bd1df. Commit hooks updated generated plugin version metadata. Shared contract owners and restoration behavior remain unchanged.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/references/preferences.md
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/state.ts

## Validation

Both exact review correctness probes exit 0. Owner suite: 9 pass, 0 fail, 73 assertions. Bash syntax and public manifest validation for mentor, brainstorming, and project exit 0. Actual current and both untagged legacy reads and merges preserve metadata. Unknown v99 and explicit legacy reads and merges reject with exact byte preservation. New canonical state is readable through both equivalent spellings.

[Full commands](../artifacts/evidence/fix-0008/commands.json) and [persisted-content proof](../artifacts/evidence/fix-0008/persisted-content.json) bind checks to this source. Native Windows was not available; native-drive and Git Bash spellings were exercised on Linux.

## Review history

[implementation-0002](../events/implementation-0002.yaml) and [original snapshot](../artifacts/snapshots/pr-draft-implementation-0002.md) retain implementation history. [review-0005](../events/review-0005.yaml) returned FAILURE for e286b535992582b448654b4c5975f6660f81f463. Its [immutable review](../artifacts/reviews/review-review-0005.md) remains unchanged. [review-complete-0006](../events/review-complete-0006.yaml) closed that review. [fix-start-0007](../events/fix-start-0007.yaml) authorized this scoped fix.

Resolved findings: SPEC-1, SPEC-2. Unresolved selected findings: none. Latest reviewer verdict: FAILURE from review-0011 for this source; open finding SPEC-3. State: REVIEW_FAILED; SPEC-3 requires a fix. No review success is claimed.

## Merge and resources

Not merged or pushed. Ticket claim and completion state remain unchanged. No owned services were started. The fixer terminal is closed; owned process shutdown is confirmed.

## Open questions

None.

## Canonical outputs

- workflows/skill-contract-manifests-19-godot-preferences/events/fix-0008.yaml
- workflows/skill-contract-manifests-19-godot-preferences/artifacts/snapshots/pr-draft-fix-0008.md
- workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/fix-0008/commands.json
- workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/fix-0008/persisted-content.json
- workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/fix-0008/resources.json
- workflows/skill-contract-manifests-19-godot-preferences/artifacts/evidence/fix-0008/source.json


## Parent completion

[fix-complete-0009](../events/fix-complete-0009.yaml) validates the clean source and five artifact hashes. Parent regression suite: 9 pass, 73 assertions. Owner path roundtrip, explicit legacy rejection with unchanged bytes, and untagged legacy preservation pass. Delivery acknowledged. [Parent evidence](../artifacts/evidence/fix-0008/parent-validation.json). Fresh independent review is required.

## Independent review 2

[review-0011](../events/review-0011.yaml): FAILURE for `718bd1df693d564556b37c13cbb68b8bcf439a44`, against frozen base `29dcd93c625ccbde488c843eb9f86f04c972125a`. Standards: no findings. Spec: SPEC-3 remains blocking; prior SPEC-1 and SPEC-2 are resolved.
[Immutable review](../artifacts/reviews/review-review-0011.md) holds complete findings and validation. Parent suite: 9 pass, 73 assertions; owner smoke passes. [review-complete-0012](../events/review-complete-0012.yaml) records validation and confirmed shutdown after scoped approved cleanup. [Parent evidence](../artifacts/evidence/review-0011/parent-validation.json).
Source unchanged. Not merged or pushed. Next phase: fresh fixer for SPEC-3.
