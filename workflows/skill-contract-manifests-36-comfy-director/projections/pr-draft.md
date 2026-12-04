# Adopt contracts in director recovery records

## Ticket summary

[tracker/tickets/skill-contract-manifests-36-comfy-director.md](../../../tracker/tickets/skill-contract-manifests-36-comfy-director.md) — canonical state: completed; workflow: FINISHED.

## Problem

Connect the named owner’s actual producers and consumers to authoritative manifest contracts while preserving supported records and rejecting unsafe operations. The canonical ticket remains the source of acceptance criteria.

## Implementation

- [implementation-0002](../events/implementation-0002.yaml): Implemented and committed owner-only director mapping and recovery/QC contracts with coordinated offline record/resume/QC operations. Preserved append-only identity/history, historical prose and native external formats. All isolated acceptance checks passed; no media/service operation ran.
- [fix-0008](../events/fix-0008.yaml): Resolved STD-01 by discriminating complete JSON documents and JSON rows before headerless token parsing. No format, conversion, native-state inference or mutation authority added. Committed clean source and verified all scoped checks. Fresh full independent review remains required.
- [fix-0014](../events/fix-0014.yaml): Resolved STD-01 by validating exact prospective serialized mapping and both log bytes through readState before any destination opens. Final eight tests and both offline owning smokes pass. Clean committed source requires fresh independent review; no acceptance or integration claimed.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/creator/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/contracts.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/references/event-v1.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/references/job-map-v1.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/references/records.md`
- `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/references/view-v1.json`
- `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.test.ts`
- `mise/conf.d/devtools-agent/bundles/creator/skills/comfy-director/scripts/records.ts`

## Validation

Final integrated verification on `fb45a31c687eff732d863a5c4d2e4d9c9682cfc2`: 4 actual command results for this ticket; 6 checked criteria. Complete commands and output: [combined command evidence](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json). Phase-specific checks are retained in the implementation log and immutable receipts.

## Review history

Recorded verdicts below are historical observations. Only the exact-source current review supplies acceptance.

- [review-0005](../events/review-0005.yaml): recorded **FAILURE**, source `6ccba64352ecf09615890becb2e67512eeca79c2` / tree `4cc6a61cc6b16727ae143042d682064d9cfdcf7e`; historical result, not current acceptance.
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-start-0004/coordination.json](../artifacts/evidence/review-start-0004/coordination.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/integration-checks.json](../artifacts/evidence/review-0005/integration-checks.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/acceptance-driver.mjs](../artifacts/evidence/review-0005/acceptance-driver.mjs)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/source-exit.json](../artifacts/evidence/review-0005/source-exit.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/mapping-envelope-defect.json](../artifacts/evidence/review-0005/mapping-envelope-defect.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/standards-result.json](../artifacts/evidence/review-0005/standards-result.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/axis-lifecycle.json](../artifacts/evidence/review-0005/axis-lifecycle.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/spec-result.json](../artifacts/evidence/review-0005/spec-result.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/review-live-resources.json](../artifacts/evidence/review-0005/review-live-resources.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/spec-prompt.txt](../artifacts/evidence/review-0005/spec-prompt.txt)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/phase-context.json](../artifacts/evidence/review-0005/phase-context.json)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/standards-prompt.txt](../artifacts/evidence/review-0005/standards-prompt.txt)
- [workflows/skill-contract-manifests-36-comfy-director/artifacts/evidence/review-0005/acceptance-checks.json](../artifacts/evidence/review-0005/acceptance-checks.json)

- [review-0011](../events/review-0011.yaml): recorded **FAILURE**, source `857f87eaec66246924577b7de6e2878bc9b1cf45` / tree `6d2edf062468b1d7915815a047f13546dde78130`; historical result, not current acceptance.
- [artifacts/evidence/fix-complete-0009/producer-roundtrip-failure.json](../artifacts/evidence/fix-complete-0009/producer-roundtrip-failure.json)
- [artifacts/snapshots/pr-draft-fix-0008.md](../artifacts/snapshots/pr-draft-fix-0008.md)
- [artifacts/evidence/review-start-0010/coordination.json](../artifacts/evidence/review-start-0010/coordination.json)
- [artifacts/reviews/review-review-0011.md](../artifacts/reviews/review-review-0011.md)
- [artifacts/evidence/review-0011/integration-checks.json](../artifacts/evidence/review-0011/integration-checks.json)
- [artifacts/evidence/review-0011/spec-launch.json](../artifacts/evidence/review-0011/spec-launch.json)
- [artifacts/evidence/review-0011/standards-launch.json](../artifacts/evidence/review-0011/standards-launch.json)
- [artifacts/evidence/review-0011/provenance.json](../artifacts/evidence/review-0011/provenance.json)
- [artifacts/evidence/review-0011/failed-launches.json](../artifacts/evidence/review-0011/failed-launches.json)
- [artifacts/evidence/review-0011/owning-scenarios.json](../artifacts/evidence/review-0011/owning-scenarios.json)
- [artifacts/evidence/review-0011/source-exit.json](../artifacts/evidence/review-0011/source-exit.json)
- [artifacts/evidence/review-0011/standards-result.json](../artifacts/evidence/review-0011/standards-result.json)
- [artifacts/evidence/review-0011/axis-lifecycle.json](../artifacts/evidence/review-0011/axis-lifecycle.json)
- [artifacts/evidence/review-0011/spec-result.json](../artifacts/evidence/review-0011/spec-result.json)
- [artifacts/evidence/review-0011/review-live-resources.json](../artifacts/evidence/review-0011/review-live-resources.json)
- [artifacts/evidence/review-0011/failed-launch-observations.json](../artifacts/evidence/review-0011/failed-launch-observations.json)
- [artifacts/evidence/review-0011/spec-prompt.txt](../artifacts/evidence/review-0011/spec-prompt.txt)
- [artifacts/evidence/review-0011/contract-resolution.json](../artifacts/evidence/review-0011/contract-resolution.json)
- [artifacts/evidence/review-0011/phase-context.json](../artifacts/evidence/review-0011/phase-context.json)
- [artifacts/evidence/review-0011/standards-prompt.txt](../artifacts/evidence/review-0011/standards-prompt.txt)

- [review-0017](../events/review-0017.yaml): recorded **SUCCESS**, source `27fbdcdad2d101404a369e7e1f2534c2e3016297` / tree `62088fe37a31de9b212d07c43aee5a4585a22415`; current accepted review.
- [artifacts/snapshots/pr-draft-fix-0014.md](../artifacts/snapshots/pr-draft-fix-0014.md)
- [artifacts/evidence/review-start-0016/coordination.json](../artifacts/evidence/review-start-0016/coordination.json)
- [artifacts/evidence/review-0017/axis-launches.json](../artifacts/evidence/review-0017/axis-launches.json)
- [artifacts/evidence/review-0017/axis-lifecycle.json](../artifacts/evidence/review-0017/axis-lifecycle.json)
- [artifacts/evidence/review-0017/axis-preclose.json](../artifacts/evidence/review-0017/axis-preclose.json)
- [artifacts/evidence/review-0017/integration-checks.json](../artifacts/evidence/review-0017/integration-checks.json)
- [artifacts/evidence/review-0017/lead-handoff-resources.json](../artifacts/evidence/review-0017/lead-handoff-resources.json)
- [artifacts/evidence/review-0017/live-resources.json](../artifacts/evidence/review-0017/live-resources.json)
- [artifacts/evidence/review-0017/owning-scenarios.json](../artifacts/evidence/review-0017/owning-scenarios.json)
- [artifacts/evidence/review-0017/phase-context.json](../artifacts/evidence/review-0017/phase-context.json)
- [artifacts/evidence/review-0017/public-resolution.json](../artifacts/evidence/review-0017/public-resolution.json)
- [artifacts/evidence/review-0017/source-exit.json](../artifacts/evidence/review-0017/source-exit.json)
- [artifacts/evidence/review-0017/source-provenance.json](../artifacts/evidence/review-0017/source-provenance.json)
- [artifacts/evidence/review-0017/spec-prompt.txt](../artifacts/evidence/review-0017/spec-prompt.txt)
- [artifacts/evidence/review-0017/spec-result.json](../artifacts/evidence/review-0017/spec-result.json)
- [artifacts/evidence/review-0017/standards-prompt.txt](../artifacts/evidence/review-0017/standards-prompt.txt)
- [artifacts/evidence/review-0017/standards-result.json](../artifacts/evidence/review-0017/standards-result.json)
- [artifacts/reviews/review-review-0017.md](../artifacts/reviews/review-review-0017.md)

## Resolved and remaining findings

The latest valid review records SUCCESS and no open findings for the exact source below. Earlier failed or cleanup-only attempts remain retained, not erased or promoted to acceptance. No unresolved in-scope acceptance finding remains.

## Latest verdict

**SUCCESS** — [workflows/skill-contract-manifests-36-comfy-director/events/review-0017.yaml](../events/review-0017.yaml); commit `27fbdcdad2d101404a369e7e1f2534c2e3016297`; tree `62088fe37a31de9b212d07c43aee5a4585a22415`.

## Merge and publication status

FINISHED via published squash `ee913dbd34eb13366dc194cd5c4b75d540838f1e` into `origin/master`. Tracker completion commit: `7dfb337c051745babd931d133ece9fb7d8b37cc1`. Owned source/candidate workspaces and branches are absent. Process cleanup distinctions and historical startup diagnostics are retained in the final resource audit.

## Scope limits

Only the named owner and its consumed record boundaries are included. Ordinary prose and opaque assets remain exempt. Historical acceptance does not imply an authorised upgrade. No live provider, Cloudflare, npm publication, personal data or media/hardware claim is made by this final verification.

## Supporting receipts and artifacts

- [Terminal finish receipt](../events/finish-complete-0026.yaml)
- [Final goal verification](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/verification.json)
- [Owned-resource audit](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/resource-audit.json)

- [artifacts/evidence/finish-0019/cleanup-observation.json](../artifacts/evidence/finish-0019/cleanup-observation.json)
- [artifacts/evidence/finish-0019/terminal-publication.json](../artifacts/evidence/finish-0019/terminal-publication.json)
- [artifacts/evidence/finish-0019/terminal-base-smoke.json](../artifacts/evidence/finish-0019/terminal-base-smoke.json)
- [artifacts/evidence/finish-0019/integration-check-01.txt](../artifacts/evidence/finish-0019/integration-check-01.txt)
- [artifacts/evidence/finish-0019/integration-check-02.txt](../artifacts/evidence/finish-0019/integration-check-02.txt)
- [artifacts/evidence/finish-0019/integration-check-03.txt](../artifacts/evidence/finish-0019/integration-check-03.txt)
- [artifacts/evidence/finish-0019/integration-check-04.txt](../artifacts/evidence/finish-0019/integration-check-04.txt)
- [artifacts/evidence/finish-0019/integration-check-05.txt](../artifacts/evidence/finish-0019/integration-check-05.txt)
