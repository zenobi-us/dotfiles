# Adopt contracts in faction records

## Ticket summary

[tracker/tickets/skill-contract-manifests-29-faction-records.md](../../../tracker/tickets/skill-contract-manifests-29-faction-records.md) — canonical state: completed; workflow: FINISHED.

## Problem

Connect the named owner’s actual producers and consumers to authoritative manifest contracts while preserving supported records and rejecting unsafe operations. The canonical ticket remains the source of acceptance criteria.

## Implementation

- [implementation-0002](../events/implementation-0002.yaml): Implemented faction fallback record contracts and create/read/append-note/upgrade operations. Historical unversioned fallback is accepted separately from current production. Exact YAML and narrative bytes survive supported conversion and authorised append. Unknown identities, conflicting reserved fields, incompatible templates, immutable records and unsafe requests refuse without mutation. Public manifest validation/resolution and current/historical real-command scenarios passed.
- [fix-0008](../events/fix-0008.yaml): Resolved SPEC-001 P2, NO ADR. The note request validator rejects every ill-formed UTF-16 string with String.isWellFormed() before persistence. No replacement or normalization occurs. Consumer regression and real owning commands prove atomic refusal, no historical identity insertion on refusal, and exact valid text. Source committed clean; parent owns workflow publication, completion and fresh review.

## Changed files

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

## Validation

Final integrated verification on `fb45a31c687eff732d863a5c4d2e4d9c9682cfc2`: 3 actual command results for this ticket; 6 checked criteria. Complete commands and output: [combined command evidence](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json). Phase-specific checks are retained in the implementation log and immutable receipts.

## Review history

Recorded verdicts below are historical observations. Only the exact-source current review supplies acceptance.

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

## Resolved and remaining findings

The latest valid review records SUCCESS and no open findings for the exact source below. Earlier failed or cleanup-only attempts remain retained, not erased or promoted to acceptance. No unresolved in-scope acceptance finding remains.

Retained non-actionable diagnostics:

```json
[
  {
    "code": "unusable_review_evidence",
    "receiptRefs": [
      "workflows/skill-contract-manifests-29-faction-records/events/review-cleanup-verified-0014.yaml"
    ],
    "evidence": {
      "verdict": null,
      "status": "started",
      "artifacts": []
    },
    "missingEvidence": [
      "Usable review verdict and readable artifact bound to the reviewed source commit."
    ],
    "requiredApproval": false,
    "recoveryActions": []
  }
]
```

## Latest verdict

**SUCCESS** — [workflows/skill-contract-manifests-29-faction-records/events/review-0011.yaml](../events/review-0011.yaml); commit `46adf7a1dee43f76282ba97003b2ca012a0555c1`; tree `3bac1d2094c51b63f7450424fc21078904c63be4`.

## Merge and publication status

FINISHED via published squash `ffb1ead756759f4db7af74b7add7b32380e1b50c` into `origin/master`. Tracker completion commit: `19a93c30af7abc14ffe844a618fc985c517808c5`. Owned source/candidate workspaces and branches are absent. Process cleanup distinctions and historical startup diagnostics are retained in the final resource audit.

## Scope limits

Only the named owner and its consumed record boundaries are included. Ordinary prose and opaque assets remain exempt. Historical acceptance does not imply an authorised upgrade. No live provider, Cloudflare, npm publication, personal data or media/hardware claim is made by this final verification.

## Supporting receipts and artifacts

- [Terminal finish receipt](../events/finish-complete-0023.yaml)
- [Final goal verification](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/verification.json)
- [Owned-resource audit](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/resource-audit.json)

- [artifacts/evidence/finish-0022/cleanup-execution.json](../artifacts/evidence/finish-0022/cleanup-execution.json)
- [artifacts/evidence/finish-0022/cleanup-observation.json](../artifacts/evidence/finish-0022/cleanup-observation.json)
- [artifacts/evidence/finish-0022/ticket-publication.json](../artifacts/evidence/finish-0022/ticket-publication.json)
- [artifacts/evidence/finish-0022/integration-apply.json](../artifacts/evidence/finish-0022/integration-apply.json)
- [artifacts/evidence/finish-0022/unrelated-user-config.json](../artifacts/evidence/finish-0022/unrelated-user-config.json)
- [artifacts/evidence/finish-0022/check-01.log](../artifacts/evidence/finish-0022/check-01.log)
- [artifacts/evidence/finish-0022/check-02.log](../artifacts/evidence/finish-0022/check-02.log)
- [artifacts/evidence/finish-0022/check-03.log](../artifacts/evidence/finish-0022/check-03.log)
- [artifacts/evidence/finish-0022/check-04.log](../artifacts/evidence/finish-0022/check-04.log)
- [artifacts/evidence/finish-0022/check-05.log](../artifacts/evidence/finish-0022/check-05.log)
- [artifacts/evidence/finish-0022/check-06.log](../artifacts/evidence/finish-0022/check-06.log)
- [artifacts/evidence/finish-0022/check-07.log](../artifacts/evidence/finish-0022/check-07.log)
