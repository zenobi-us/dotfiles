# Adopt contracts in faction records — implementation log

Current state: FINISHED. This projection summarises immutable receipts; phase lifecycle completion is not independent acceptance.

## Implementation and fix history

### implementation-0002

- Result: [workflows/skill-contract-manifests-29-faction-records/events/implementation-0002.yaml](../events/implementation-0002.yaml)
- Parent: [workflows/skill-contract-manifests-29-faction-records/events/start-0001.yaml](../events/start-0001.yaml)
- Recorded lifecycle status: `completed`
- Source: `aa1735fa895a3ea123ce3b40ea74fda999c7ca35`; tree: `b79b373bf77305a8b88b18e2ffbe101e39536b4a`

Implemented faction fallback record contracts and create/read/append-note/upgrade operations. Historical unversioned fallback is accepted separately from current production. Exact YAML and narrative bytes survive supported conversion and authorised append. Unknown identities, conflicting reserved fields, incompatible templates, immutable records and unsafe requests refuse without mutation. Public manifest validation/resolution and current/historical real-command scenarios passed.

#### Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/contracts.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/examples/append-note.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/examples/current.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/examples/historical.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/faction-record-v1.schema.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/faction-record-v2.schema.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/records.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/upgrade-faction-v1-v2.txt`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/owner.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/records.test.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/router.ts`

#### Validation

Recorded validation rows: 11. Exit observations (not reclassified as acceptance):

| Recorded exit and expectation | Rows |
|---|---:|
| observed 0, expected not declared | 11 |

- [workflows/skill-contract-manifests-29-faction-records/artifacts/evidence/implementation-0002/operations.json](../artifacts/evidence/implementation-0002/operations.json)

- [workflows/skill-contract-manifests-29-faction-records/artifacts/evidence/implementation-0002/owner-requests-source.json](../artifacts/evidence/implementation-0002/owner-requests-source.json)
- [workflows/skill-contract-manifests-29-faction-records/artifacts/evidence/implementation-0002/operations.json](../artifacts/evidence/implementation-0002/operations.json)
- [workflows/skill-contract-manifests-29-faction-records/artifacts/evidence/implementation-0002/boundaries.json](../artifacts/evidence/implementation-0002/boundaries.json)
- [workflows/skill-contract-manifests-29-faction-records/artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)

#### Questions recorded at this phase

None recorded.

### fix-0008

- Result: [workflows/skill-contract-manifests-29-faction-records/events/fix-0008.yaml](../events/fix-0008.yaml)
- Parent: [workflows/skill-contract-manifests-29-faction-records/events/fix-start-0007.yaml](../events/fix-start-0007.yaml)
- Recorded lifecycle status: `completed`
- Source: `46adf7a1dee43f76282ba97003b2ca012a0555c1`; tree: `3bac1d2094c51b63f7450424fc21078904c63be4`

Resolved SPEC-001 P2, NO ADR. The note request validator rejects every ill-formed UTF-16 string with String.isWellFormed() before persistence. No replacement or normalization occurs. Consumer regression and real owning commands prove atomic refusal, no historical identity insertion on refusal, and exact valid text. Source committed clean; parent owns workflow publication, completion and fresh review.

#### Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/records.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/owner.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/records.test.ts`

#### Validation

Recorded validation rows: 5. Exit observations (not reclassified as acceptance):

| Recorded exit and expectation | Rows |
|---|---:|
| observed 0, expected not declared | 5 |

- [workflows/skill-contract-manifests-29-faction-records/artifacts/evidence/fix-0008/complete-checks.json](../artifacts/evidence/fix-0008/complete-checks.json)

- [workflows/skill-contract-manifests-29-faction-records/artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [workflows/skill-contract-manifests-29-faction-records/artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [workflows/skill-contract-manifests-29-faction-records/artifacts/evidence/fix-0008/complete-checks.json](../artifacts/evidence/fix-0008/complete-checks.json)
- [workflows/skill-contract-manifests-29-faction-records/artifacts/evidence/fix-0008/regression-before.txt](../artifacts/evidence/fix-0008/regression-before.txt)
- [workflows/skill-contract-manifests-29-faction-records/artifacts/evidence/fix-0008/smoke-harness.ts](../artifacts/evidence/fix-0008/smoke-harness.ts)
- [workflows/skill-contract-manifests-29-faction-records/artifacts/snapshots/pr-draft-fix-0008.md](../artifacts/snapshots/pr-draft-fix-0008.md)

#### Questions recorded at this phase

None recorded.

## Independent review history

- [review-0005](../events/review-0005.yaml): recorded **FAILURE**, source `aa1735fa895a3ea123ce3b40ea74fda999c7ca35` / tree `b79b373bf77305a8b88b18e2ffbe101e39536b4a`; historical result, not current acceptance.
- [artifacts/evidence/review-start-0004/coordination.json](../artifacts/evidence/review-start-0004/coordination.json)
- [artifacts/evidence/implementation-0002/boundaries.json](../artifacts/evidence/implementation-0002/boundaries.json)
- [artifacts/evidence/implementation-0002/operations.json](../artifacts/evidence/implementation-0002/operations.json)
- [artifacts/evidence/implementation-0002/owner-requests-source.json](../artifacts/evidence/implementation-0002/owner-requests-source.json)
- [artifacts/evidence/start-complete-0003/parent-smoke.json](../artifacts/evidence/start-complete-0003/parent-smoke.json)
- [artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/evidence/review-0005/commands.json](../artifacts/evidence/review-0005/commands.json)
- [artifacts/evidence/review-0005/smoke.json](../artifacts/evidence/review-0005/smoke.json)
- [artifacts/evidence/review-0005/bulk-and-refusals.json](../artifacts/evidence/review-0005/bulk-and-refusals.json)
- [artifacts/evidence/review-0005/source-identity.json](../artifacts/evidence/review-0005/source-identity.json)
- [artifacts/evidence/review-0005/standards.json](../artifacts/evidence/review-0005/standards.json)
- [artifacts/evidence/review-0005/spec.json](../artifacts/evidence/review-0005/spec.json)
- [artifacts/evidence/review-0005/spec-consumer-smoke.json](../artifacts/evidence/review-0005/spec-consumer-smoke.json)
- [artifacts/evidence/review-0005/spec-smoke-harness.ts](../artifacts/evidence/review-0005/spec-smoke-harness.ts)
- [artifacts/evidence/review-0005/nested-resources.json](../artifacts/evidence/review-0005/nested-resources.json)
- [artifacts/evidence/review-0005/desktop-resources.json](../artifacts/evidence/review-0005/desktop-resources.json)

- [review-0011](../events/review-0011.yaml): recorded **SUCCESS**, source `46adf7a1dee43f76282ba97003b2ca012a0555c1` / tree `3bac1d2094c51b63f7450424fc21078904c63be4`; current accepted review.
- [artifacts/snapshots/pr-draft-fix-0008-reconciled-0009.md](../artifacts/snapshots/pr-draft-fix-0008-reconciled-0009.md)
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/evidence/review-start-0010/coordination.json](../artifacts/evidence/review-start-0010/coordination.json)
- [artifacts/evidence/fix-complete-0009/draft-reconciliation.json](../artifacts/evidence/fix-complete-0009/draft-reconciliation.json)
- [artifacts/reviews/review-review-0011.md](../artifacts/reviews/review-review-0011.md)
- [artifacts/evidence/review-0011/standards-resources-before.json](../artifacts/evidence/review-0011/standards-resources-before.json)
- [artifacts/evidence/review-0011/two-dot-paths.txt](../artifacts/evidence/review-0011/two-dot-paths.txt)
- [artifacts/evidence/review-0011/inspection.json](../artifacts/evidence/review-0011/inspection.json)
- [artifacts/evidence/review-0011/standards.json](../artifacts/evidence/review-0011/standards.json)
- [artifacts/evidence/review-0011/smoke.json](../artifacts/evidence/review-0011/smoke.json)
- [artifacts/evidence/review-0011/retained-broker.json](../artifacts/evidence/review-0011/retained-broker.json)
- [artifacts/evidence/review-0011/spec-resources-before.json](../artifacts/evidence/review-0011/spec-resources-before.json)
- [artifacts/evidence/review-0011/owned-service-stop.json](../artifacts/evidence/review-0011/owned-service-stop.json)
- [artifacts/evidence/review-0011/desktop-after.json](../artifacts/evidence/review-0011/desktop-after.json)
- [artifacts/evidence/review-0011/standards-resources-after.json](../artifacts/evidence/review-0011/standards-resources-after.json)
- [artifacts/evidence/review-0011/product-diff.txt](../artifacts/evidence/review-0011/product-diff.txt)
- [artifacts/evidence/review-0011/source-identity.json](../artifacts/evidence/review-0011/source-identity.json)
- [artifacts/evidence/review-0011/checks.json](../artifacts/evidence/review-0011/checks.json)
- [artifacts/evidence/review-0011/public-and-phase-checks.json](../artifacts/evidence/review-0011/public-and-phase-checks.json)
- [artifacts/evidence/review-0011/spec.json](../artifacts/evidence/review-0011/spec.json)
- [artifacts/evidence/review-0011/launches.json](../artifacts/evidence/review-0011/launches.json)
- [artifacts/evidence/review-0011/spec-final-resources.json](../artifacts/evidence/review-0011/spec-final-resources.json)
- [artifacts/evidence/review-0011/spec-resources-after.json](../artifacts/evidence/review-0011/spec-resources-after.json)

## Current acceptance and publication

[workflows/skill-contract-manifests-29-faction-records/events/review-0011.yaml](../events/review-0011.yaml) records SUCCESS for `46adf7a1dee43f76282ba97003b2ca012a0555c1` / `3bac1d2094c51b63f7450424fc21078904c63be4`. [workflows/skill-contract-manifests-29-faction-records/events/finish-complete-0023.yaml](../events/finish-complete-0023.yaml) records terminal FINISHED. Final combined command evidence: [workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json).

## Unresolved questions

None within the approved ticket. Only the named owner and its consumed record boundaries are included. Ordinary prose and opaque assets remain exempt. Historical acceptance does not imply an authorised upgrade. Earlier phase questions and failed acceptance attempts above remain historical.
