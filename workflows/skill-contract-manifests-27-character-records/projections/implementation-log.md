# Adopt contracts in character records — implementation log

Current state: FINISHED. This projection summarises immutable receipts; phase lifecycle completion is not independent acceptance.

## Implementation and fix history

### implementation-0002

- Result: [workflows/skill-contract-manifests-27-character-records/events/implementation-0002.yaml](../events/implementation-0002.yaml)
- Parent: [workflows/skill-contract-manifests-27-character-records/events/start-0001.yaml](../events/start-0001.yaml)
- Recorded lifecycle status: `completed`
- Source: `da268f2e4de6f1e3c54f7a7ccb81049072247465`; tree: `595e6e1629f7c168efe4980e05dc3435963fb252`

Added metadata-only character-record/v2 production and independent v1/v2 input acceptance. Added owner create/read/append-note/upgrade commands through shared resolution and safe writes. Declared one byte-preserving historical upgrade; preserved narrative, voice, relationships, unknown YAML and references. Added guidance, examples and five CLI regressions. Required hooks updated writing plugin and marketplace metadata to 0.1.4. Source committed; no tracker, merge, push or review phase changes.

#### Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/contracts.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/examples/current.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/examples/historical.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/references/character-record-v1.schema.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/references/character-record-v2.schema.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/references/upgrade-character-v1-v2.txt`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/owner.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.test.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/router.ts`

#### Validation

Recorded validation rows: 5. Exit observations (not reclassified as acceptance):

| Recorded exit and expectation | Rows |
|---|---:|
| observed 0, expected not declared | 5 |

- [artifacts/evidence/implementation-0002/regressions.log](../artifacts/evidence/implementation-0002/regressions.log)
- [artifacts/evidence/implementation-0002/smoke.log](../artifacts/evidence/implementation-0002/smoke.log)
- [artifacts/evidence/implementation-0002/operations.json](../artifacts/evidence/implementation-0002/operations.json)

- [artifacts/evidence/implementation-0002/operations.json](../artifacts/evidence/implementation-0002/operations.json)
- [artifacts/evidence/implementation-0002/owner-requests-original.json](../artifacts/evidence/implementation-0002/owner-requests-original.json)
- [artifacts/evidence/implementation-0002/owner-requests-recovery.json](../artifacts/evidence/implementation-0002/owner-requests-recovery.json)
- [artifacts/evidence/implementation-0002/regressions.log](../artifacts/evidence/implementation-0002/regressions.log)
- [artifacts/evidence/implementation-0002/scope-and-compatibility.json](../artifacts/evidence/implementation-0002/scope-and-compatibility.json)
- [artifacts/evidence/implementation-0002/smoke.log](../artifacts/evidence/implementation-0002/smoke.log)
- [artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)

#### Questions recorded at this phase

None recorded.

### fix-0008

- Result: [workflows/skill-contract-manifests-27-character-records/events/fix-0008.yaml](../events/fix-0008.yaml)
- Parent: [workflows/skill-contract-manifests-27-character-records/events/fix-start-0007.yaml](../events/fix-start-0007.yaml)
- Recorded lifecycle status: `completed`
- Source: `40153d4683f0b5d0987afe93578a43d7d3bab63f`; tree: `ebc4da229fa8a837eb1c0f68bb4dfc3cb9e6e1e7`

Resolved both numeric-loading findings by returning exact metadataYaml instead of decoded metadata. Stored contracts and mutation bytes remain unchanged. Six tests and 37 committed CLI operations passed. Source committed and clean; fresh review required.

#### Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/examples/current.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/examples/historical.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.test.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/router.ts`

#### Validation

Recorded validation rows: 6. Exit observations (not reclassified as acceptance):

| Recorded exit and expectation | Rows |
|---|---:|
| observed 0, expected not declared | 6 |

- [artifacts/evidence/fix-0008/operations.json](../artifacts/evidence/fix-0008/operations.json)
- [artifacts/evidence/fix-0008/regressions.log](../artifacts/evidence/fix-0008/regressions.log)

- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [artifacts/evidence/fix-0008/final-source-identity.json](../artifacts/evidence/fix-0008/final-source-identity.json)
- [artifacts/evidence/fix-0008/operations-working.json](../artifacts/evidence/fix-0008/operations-working.json)
- [artifacts/evidence/fix-0008/operations.json](../artifacts/evidence/fix-0008/operations.json)
- [artifacts/evidence/fix-0008/regression-before.log](../artifacts/evidence/fix-0008/regression-before.log)
- [artifacts/evidence/fix-0008/regressions.log](../artifacts/evidence/fix-0008/regressions.log)
- [artifacts/evidence/fix-0008/scope-and-validation.json](../artifacts/evidence/fix-0008/scope-and-validation.json)
- [artifacts/snapshots/pr-draft-fix-0008.md](../artifacts/snapshots/pr-draft-fix-0008.md)

#### Questions recorded at this phase

None recorded.

## Independent review history

- [review-0005](../events/review-0005.yaml): recorded **FAILURE**, source `da268f2e4de6f1e3c54f7a7ccb81049072247465` / tree `595e6e1629f7c168efe4980e05dc3435963fb252`; historical result, not current acceptance.
- [artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [artifacts/evidence/review-start-0004/coordination.json](../artifacts/evidence/review-start-0004/coordination.json)
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/evidence/review-0005/checks.json](../artifacts/evidence/review-0005/checks.json)
- [artifacts/evidence/review-0005/exact-diff.txt](../artifacts/evidence/review-0005/exact-diff.txt)
- [artifacts/evidence/review-0005/final-source-identity.json](../artifacts/evidence/review-0005/final-source-identity.json)
- [artifacts/evidence/review-0005/read-precision.json](../artifacts/evidence/review-0005/read-precision.json)
- [artifacts/evidence/review-0005/smoke.json](../artifacts/evidence/review-0005/smoke.json)
- [artifacts/evidence/review-0005/spec-before-shutdown.json](../artifacts/evidence/review-0005/spec-before-shutdown.json)
- [artifacts/evidence/review-0005/spec-daemon-closure.json](../artifacts/evidence/review-0005/spec-daemon-closure.json)
- [artifacts/evidence/review-0005/spec-final-shutdown.json](../artifacts/evidence/review-0005/spec-final-shutdown.json)
- [artifacts/evidence/review-0005/spec-result.json](../artifacts/evidence/review-0005/spec-result.json)
- [artifacts/evidence/review-0005/spec-shutdown.json](../artifacts/evidence/review-0005/spec-shutdown.json)
- [artifacts/evidence/review-0005/standards-result.json](../artifacts/evidence/review-0005/standards-result.json)
- [artifacts/evidence/review-0005/standards-shutdown.json](../artifacts/evidence/review-0005/standards-shutdown.json)

- [review-0011](../events/review-0011.yaml): recorded **SUCCESS**, source `40153d4683f0b5d0987afe93578a43d7d3bab63f` / tree `ebc4da229fa8a837eb1c0f68bb4dfc3cb9e6e1e7`; current accepted review.
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/snapshots/pr-draft-fix-0008.md](../artifacts/snapshots/pr-draft-fix-0008.md)
- [artifacts/evidence/review-start-0010/coordination.json](../artifacts/evidence/review-start-0010/coordination.json)
- [artifacts/reviews/review-review-0011.md](../artifacts/reviews/review-review-0011.md)
- [artifacts/evidence/review-0011/app-after-close.json](../artifacts/evidence/review-0011/app-after-close.json)
- [artifacts/evidence/review-0011/bulk.json](../artifacts/evidence/review-0011/bulk.json)
- [artifacts/evidence/review-0011/checks.json](../artifacts/evidence/review-0011/checks.json)
- [artifacts/evidence/review-0011/exact-diff.txt](../artifacts/evidence/review-0011/exact-diff.txt)
- [artifacts/evidence/review-0011/final-source-identity.json](../artifacts/evidence/review-0011/final-source-identity.json)
- [artifacts/evidence/review-0011/merge-base-diff.txt](../artifacts/evidence/review-0011/merge-base-diff.txt)
- [artifacts/evidence/review-0011/scope.json](../artifacts/evidence/review-0011/scope.json)
- [artifacts/evidence/review-0011/smoke.json](../artifacts/evidence/review-0011/smoke.json)
- [artifacts/evidence/review-0011/spec-before-shutdown.json](../artifacts/evidence/review-0011/spec-before-shutdown.json)
- [artifacts/evidence/review-0011/spec-result.json](../artifacts/evidence/review-0011/spec-result.json)
- [artifacts/evidence/review-0011/spec-shutdown.json](../artifacts/evidence/review-0011/spec-shutdown.json)
- [artifacts/evidence/review-0011/standards-before-shutdown.json](../artifacts/evidence/review-0011/standards-before-shutdown.json)
- [artifacts/evidence/review-0011/standards-result.json](../artifacts/evidence/review-0011/standards-result.json)
- [artifacts/evidence/review-0011/standards-shutdown.json](../artifacts/evidence/review-0011/standards-shutdown.json)

## Current acceptance and publication

[workflows/skill-contract-manifests-27-character-records/events/review-0011.yaml](../events/review-0011.yaml) records SUCCESS for `40153d4683f0b5d0987afe93578a43d7d3bab63f` / `ebc4da229fa8a837eb1c0f68bb4dfc3cb9e6e1e7`. [workflows/skill-contract-manifests-27-character-records/events/finish-complete-0020.yaml](../events/finish-complete-0020.yaml) records terminal FINISHED. Final combined command evidence: [workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json).

## Unresolved questions

None within the approved ticket. Only the named owner and its consumed record boundaries are included. Ordinary prose and opaque assets remain exempt. Historical acceptance does not imply an authorised upgrade. Earlier phase questions and failed acceptance attempts above remain historical.
