---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-29-faction-records
receipt_id: fix-complete-0009
source_commit: 46adf7a1dee43f76282ba97003b2ca012a0555c1
source_tree: 3bac1d2094c51b63f7450424fc21078904c63be4
---
# Reject lossy faction note requests

## Ticket and source
[Canonical ticket](../../../../tracker/tickets/skill-contract-manifests-29-faction-records.md). Branch feature/skill-contract-manifests-29-faction-records; base master. Source 46adf7a1dee43f76282ba97003b2ca012a0555c1; tree 3bac1d2094c51b63f7450424fc21078904c63be4.

## Problem and repair
SPEC-001 reports malformed UTF-16 note strings being replaced during UTF-8 persistence. The owner now rejects ill-formed strings with String.isWellFormed(). No replacement, sanitisation or normalisation occurs. Existing valid notes, metadata, faction relationships/resources/agendas, references and narrative retain their behavior. The stored v1/v2 contracts are unchanged.

## Changed files
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/owner.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/records.test.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/records.md
- mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json

Only the named owner and required writing hook metadata changed. No shared helper or unrelated owner repair.

## Verification
[Source-bound complete checks](../evidence/fix-0008/complete-checks.json) record the committed suite: 5 tests and 116 assertions, 20 real owning operations, public manifest validation and both resolutions. [Failing-before regression](../evidence/fix-0008/regression-before.txt) and [smoke harness](../evidence/fix-0008/smoke-harness.ts) are retained.

[Parent real-operation proof](../evidence/fix-complete-0009/parent-smoke.json) independently verifies current high-surrogate refusal and historical low-surrogate refusal with exact original bytes, plus valid non-emoji supplementary text surviving historical upgrade and append exactly. No static-type success is claimed.

## Review history
- [Implementation](pr-draft-implementation-0002.md) and [implementation completion](../../events/start-complete-0003.yaml).
- [Consumed FAILURE review](../reviews/review-review-0005.md), [result](../../events/review-0005.yaml), [completion](../../events/review-complete-0006.yaml).
- [Fix result](../../events/fix-0008.yaml). Resolved finding claim: SPEC-001; no unresolved consumed finding. Fresh independent exact-source review remains required; no acceptance is claimed.

## Handoff reconciliation
The child-bound [original snapshot](pr-draft-fix-0008.md) contained a malformed 14-byte fragment. It remains immutable and is not the active draft. The parent reconstructed this version from the verified fix receipt, source-bound checks and independent owning-operation proof. No source or earlier event/artifact was changed.

## Publication state
Source committed clean on its feature branch. No source integration, source push or tracker completion has occurred. Parent owns workflow publication and later phases.

## Latest finished state

FINISHED. Exact source `46adf7a1dee43f76282ba97003b2ca012a0555c1` / tree `3bac1d2094c51b63f7450424fc21078904c63be4` passed [independent review](../artifacts/reviews/review-review-0011.md). Direct squash integration `ffb1ead756759f4db7af74b7add7b32380e1b50c` and tracker completion are published on origin/master. Seven candidate checks passed; all six acceptance criteria are complete.

[Terminal completion](../events/finish-complete-0023.yaml); [integration result](../events/finish-finished-0022.yaml). Named source and candidate branches/workspaces are removed, live desktop spaces absent, and all eight owned runs stopped. The broker had already exited; no signal was sent. Unrelated user OMP configuration was preserved and excluded from this workflow.
