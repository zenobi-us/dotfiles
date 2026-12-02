---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-27-character-records
receipt_id: review-complete-0006
source_commit: da268f2e4de6f1e3c54f7a7ccb81049072247465
source_tree: 595e6e1629f7c168efe4980e05dc3435963fb252
---
# Adopt character record contracts

## Ticket
[Canonical ticket](../../../tracker/tickets/skill-contract-manifests-27-character-records.md).

## Implementation
Added metadata-only character-record/v2 production and independent v1/v2 input acceptance. Added owner create/read/append-note/upgrade commands through shared resolution and safe writes. Declared one byte-preserving historical upgrade; preserved narrative, voice, relationships, unknown YAML and references. Added guidance, examples and five CLI regressions. Required hooks updated writing plugin and marketplace metadata to 0.1.4. Source committed; no tracker, merge, push or review phase changes.

[Full implementation draft and acceptance evidence](../artifacts/snapshots/pr-draft-implementation-0002.md).

## Review
FAILURE for the exact source above. Open finding IDs: STD-1, SPEC-01.

[Immutable independent review](../artifacts/reviews/review-review-0005.md).

## State
Implementation is not accepted. Fresh independent fix is next, then fresh exact-source review. No integration or ticket completion has occurred.

## References
- [Review result](../events/review-0005.yaml)
- [Review completion](../events/review-complete-0006.yaml)
- [Parent owning-operation evidence](../artifacts/evidence/review-complete-0006/parent-smoke.json)
