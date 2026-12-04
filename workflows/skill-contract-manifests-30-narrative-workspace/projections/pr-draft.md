# Adopt contracts in narrative workspace metadata

## Ticket summary

[tracker/tickets/skill-contract-manifests-30-narrative-workspace.md](../../../tracker/tickets/skill-contract-manifests-30-narrative-workspace.md) — canonical state: completed; workflow: FINISHED.

## Problem

Connect the named owner’s actual producers and consumers to authoritative manifest contracts while preserving supported records and rejecting unsafe operations. The canonical ticket remains the source of acceptance criteria.

## Implementation

- [implementation-0002](../events/implementation-0002.yaml): Implemented owner contracts, missing-only setup and read-only reopen. Authored anchors and accepted historical/current facets remain byte-preserved. Unknown or unsafe inputs refuse before writes. Source committed and clean; parent retains review and integration ownership.
- [fix-0008](../events/fix-0008.yaml): Resolved complete destination-plan collisions and ordinary YAML prose refusal. All source changes committed; executable setup/reopen preservation scenarios and public manifest validation passed. Parent owns fresh review and final agent closure.
- [fix-0028](../events/fix-0028.yaml): Resolved Standards-1 by directly launching the absolute executable router at both regression sites. All behavioral assertions pass with empty node_modules. Fresh independent review required.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/contracts.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/examples/layout.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/references/narrative-facet-v1.schema.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.test.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/CONTEXT.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/narrative-domain.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/narrative-workflow.md`

## Validation

Final integrated verification on `fb45a31c687eff732d863a5c4d2e4d9c9682cfc2`: 8 actual command results for this ticket; 6 checked criteria. Complete commands and output: [combined command evidence](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json). Phase-specific checks are retained in the implementation log and immutable receipts.

## Review history

Recorded verdicts below are historical observations. Only the exact-source current review supplies acceptance.

- [review-0005](../events/review-0005.yaml): recorded **FAILURE**, source `37f3d4cfa9967ac4dc144579e7a6379d59256abc` / tree `4844d77cd0b3c48ed91786e199b4520bcbd63495`; historical result, not current acceptance.
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/evidence/review-0005/integration-checks.json](../artifacts/evidence/review-0005/integration-checks.json)
- [artifacts/evidence/review-0005/independent-scenarios.json](../artifacts/evidence/review-0005/independent-scenarios.json)
- [artifacts/evidence/review-0005/ordinary-prose-scenario.json](../artifacts/evidence/review-0005/ordinary-prose-scenario.json)
- [artifacts/evidence/review-0005/standards-result-envelope.json](../artifacts/evidence/review-0005/standards-result-envelope.json)
- [artifacts/evidence/review-0005/spec-result-envelope.json](../artifacts/evidence/review-0005/spec-result-envelope.json)
- [artifacts/evidence/review-0005/axes-lifecycle.json](../artifacts/evidence/review-0005/axes-lifecycle.json)
- [artifacts/evidence/review-0005/lead-resources-live.json](../artifacts/evidence/review-0005/lead-resources-live.json)
- [artifacts/evidence/review-0005/tabs-after-close.json](../artifacts/evidence/review-0005/tabs-after-close.json)
- [artifacts/evidence/review-0005/launches.json](../artifacts/evidence/review-0005/launches.json)

- [review-0011](../events/review-0011.yaml): recorded **SUCCESS**, source `89a50ca2e49167a96b302497d1a52da03020a6f0` / tree `4a4ade7483496860ad51ca6314356ca1b5ba2ceb`; historical result, not current acceptance.
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/reviews/review-review-0011.md](../artifacts/reviews/review-review-0011.md)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/source-exit.json](../artifacts/evidence/review-0011/source-exit.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/tabs-after-close.json](../artifacts/evidence/review-0011/tabs-after-close.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/axes-lifecycle.json](../artifacts/evidence/review-0011/axes-lifecycle.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/spec-resources-before-close.json](../artifacts/evidence/review-0011/spec-resources-before-close.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/spec-result-envelope.json](../artifacts/evidence/review-0011/spec-result-envelope.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/standards-result-envelope.json](../artifacts/evidence/review-0011/standards-result-envelope.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/owned-resources-live.json](../artifacts/evidence/review-0011/owned-resources-live.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/independent-scenarios.json](../artifacts/evidence/review-0011/independent-scenarios.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/integration-checks.json](../artifacts/evidence/review-0011/integration-checks.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/launches-retry.json](../artifacts/evidence/review-0011/launches-retry.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/launches.json](../artifacts/evidence/review-0011/launches.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/spec-prompt.txt](../artifacts/evidence/review-0011/spec-prompt.txt)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0011/standards-prompt.txt](../artifacts/evidence/review-0011/standards-prompt.txt)

- [review-0025](../events/review-0025.yaml): recorded **FAILURE**, source `639e4eac1b89298ce9820627e4aa05b9df0f9ced` / tree `112f4443e429ebc5f42be131264418684eabab0e`; historical result, not current acceptance.
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/snapshots/pr-draft-fix-0008.md](../artifacts/snapshots/pr-draft-fix-0008.md)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-start-0024/coordination.json](../artifacts/evidence/review-start-0024/coordination.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-start-0024/integration-smoke.mjs](../artifacts/evidence/review-start-0024/integration-smoke.mjs)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/final-launch-recovery/source-candidate.json](../artifacts/evidence/final-launch-recovery/source-candidate.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/owner-requests-provenance.json](../artifacts/evidence/review-0025/owner-requests-provenance.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/reviews/review-review-0025.md](../artifacts/reviews/review-review-0025.md)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/spec-native-completion.json](../artifacts/evidence/review-0025/spec-native-completion.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/receipt-publication-attempt-1.json](../artifacts/evidence/review-0025/receipt-publication-attempt-1.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/integration-checks.json](../artifacts/evidence/review-0025/integration-checks.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/owned-resources-live.json](../artifacts/evidence/review-0025/owned-resources-live.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/standards-resources-before-close.json](../artifacts/evidence/review-0025/standards-resources-before-close.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/axes-lifecycle.json](../artifacts/evidence/review-0025/axes-lifecycle.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/source-identity-proof.json](../artifacts/evidence/review-0025/source-identity-proof.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/standards-native-completion.json](../artifacts/evidence/review-0025/standards-native-completion.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/owned-resources-handoff.json](../artifacts/evidence/review-0025/owned-resources-handoff.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/source-exit.json](../artifacts/evidence/review-0025/source-exit.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/retained-process-identities.json](../artifacts/evidence/review-0025/retained-process-identities.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/source-bound-consumers.json](../artifacts/evidence/review-0025/source-bound-consumers.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/spec-resources-before-close.json](../artifacts/evidence/review-0025/spec-resources-before-close.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/spec-prompt.txt](../artifacts/evidence/review-0025/spec-prompt.txt)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/standards-result-envelope.json](../artifacts/evidence/review-0025/standards-result-envelope.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/spec-closure.json](../artifacts/evidence/review-0025/spec-closure.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/spec-result-envelope.json](../artifacts/evidence/review-0025/spec-result-envelope.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/tabs-after-close.json](../artifacts/evidence/review-0025/tabs-after-close.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/standards-closure.json](../artifacts/evidence/review-0025/standards-closure.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/launches.json](../artifacts/evidence/review-0025/launches.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/public-scenarios.json](../artifacts/evidence/review-0025/public-scenarios.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/standards-prompt.txt](../artifacts/evidence/review-0025/standards-prompt.txt)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/receipt-publication-attempt-2.json](../artifacts/evidence/review-0025/receipt-publication-attempt-2.json)
- [workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/review-0025/public-contract-resolution.json](../artifacts/evidence/review-0025/public-contract-resolution.json)

- [review-0031](../events/review-0031.yaml): recorded **SUCCESS**, source `a58cd2513380d38b261f3503adbfb927d215cbac` / tree `c7bf0db8c9f3250dcd09dc575ca6ac563b209526`; current accepted review.
- [artifacts/snapshots/pr-draft-fix-0028.md](../artifacts/snapshots/pr-draft-fix-0028.md)
- [artifacts/evidence/review-start-0030/coordination.json](../artifacts/evidence/review-start-0030/coordination.json)
- [artifacts/evidence/review-start-0024/integration-smoke.mjs](../artifacts/evidence/review-start-0024/integration-smoke.mjs)
- [artifacts/reviews/review-review-0031.md](../artifacts/reviews/review-review-0031.md)
- [artifacts/evidence/review-0031/lead-resources-handoff.json](../artifacts/evidence/review-0031/lead-resources-handoff.json)
- [artifacts/evidence/review-0031/integration-checks.json](../artifacts/evidence/review-0031/integration-checks.json)
- [artifacts/evidence/review-0031/lead-resources-live.json](../artifacts/evidence/review-0031/lead-resources-live.json)
- [artifacts/evidence/review-0031/standards-lifecycle.json](../artifacts/evidence/review-0031/standards-lifecycle.json)
- [artifacts/evidence/review-0031/spec-lifecycle.json](../artifacts/evidence/review-0031/spec-lifecycle.json)
- [artifacts/evidence/review-0031/frozen-diff.json](../artifacts/evidence/review-0031/frozen-diff.json)
- [artifacts/evidence/review-0031/historical-specialist-provenance.json](../artifacts/evidence/review-0031/historical-specialist-provenance.json)
- [artifacts/evidence/review-0031/axis-native-results.json](../artifacts/evidence/review-0031/axis-native-results.json)
- [artifacts/evidence/review-0031/source-exit.json](../artifacts/evidence/review-0031/source-exit.json)
- [artifacts/evidence/review-0031/spec-read.json](../artifacts/evidence/review-0031/spec-read.json)
- [artifacts/evidence/review-0031/retained-process-identities.json](../artifacts/evidence/review-0031/retained-process-identities.json)
- [artifacts/evidence/review-0031/source-entry.json](../artifacts/evidence/review-0031/source-entry.json)
- [artifacts/evidence/review-0031/spec-prompt.txt](../artifacts/evidence/review-0031/spec-prompt.txt)
- [artifacts/evidence/review-0031/owner-provenance.json](../artifacts/evidence/review-0031/owner-provenance.json)
- [artifacts/evidence/review-0031/standards-result-envelope.json](../artifacts/evidence/review-0031/standards-result-envelope.json)
- [artifacts/evidence/review-0031/spec-result-envelope.json](../artifacts/evidence/review-0031/spec-result-envelope.json)
- [artifacts/evidence/review-0031/tabs-after-close.json](../artifacts/evidence/review-0031/tabs-after-close.json)
- [artifacts/evidence/review-0031/standards-read.json](../artifacts/evidence/review-0031/standards-read.json)
- [artifacts/evidence/review-0031/spec-native-checkin.json](../artifacts/evidence/review-0031/spec-native-checkin.json)
- [artifacts/evidence/review-0031/launches.json](../artifacts/evidence/review-0031/launches.json)
- [artifacts/evidence/review-0031/public-scenarios.json](../artifacts/evidence/review-0031/public-scenarios.json)
- [artifacts/evidence/review-0031/standards-prompt.txt](../artifacts/evidence/review-0031/standards-prompt.txt)
- [artifacts/evidence/review-0031/spec-independent-scenarios.json](../artifacts/evidence/review-0031/spec-independent-scenarios.json)

## Resolved and remaining findings

The latest valid review records SUCCESS and no open findings for the exact source below. Earlier failed or cleanup-only attempts remain retained, not erased or promoted to acceptance. No unresolved in-scope acceptance finding remains.

## Latest verdict

**SUCCESS** — [workflows/skill-contract-manifests-30-narrative-workspace/events/review-0031.yaml](../events/review-0031.yaml); commit `a58cd2513380d38b261f3503adbfb927d215cbac`; tree `c7bf0db8c9f3250dcd09dc575ca6ac563b209526`.

## Merge and publication status

FINISHED via published squash `0c89f58b57e5b42220d68f9e6493f8dae957bb0a` into `origin/master`. Tracker completion commit: `721f8d10b582f42157cdf9d8565d9a8189a678a1`. Owned source/candidate workspaces and branches are absent. Process cleanup distinctions and historical startup diagnostics are retained in the final resource audit.

## Scope limits

Only the named owner and its consumed record boundaries are included. Ordinary prose and opaque assets remain exempt. Historical acceptance does not imply an authorised upgrade. No live provider, Cloudflare, npm publication, personal data or media/hardware claim is made by this final verification.

## Supporting receipts and artifacts

- [Terminal finish receipt](../events/finish-complete-0040.yaml)
- [Final goal verification](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/verification.json)
- [Owned-resource audit](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/resource-audit.json)

- [artifacts/evidence/finish-0033/check-1.json](../artifacts/evidence/finish-0033/check-1.json)
- [artifacts/evidence/finish-0033/check-2.json](../artifacts/evidence/finish-0033/check-2.json)
- [artifacts/evidence/finish-0033/check-3.json](../artifacts/evidence/finish-0033/check-3.json)
- [artifacts/evidence/finish-0033/check-4.json](../artifacts/evidence/finish-0033/check-4.json)
- [artifacts/evidence/finish-0033/check-5.json](../artifacts/evidence/finish-0033/check-5.json)
- [artifacts/evidence/finish-0033/check-6.json](../artifacts/evidence/finish-0033/check-6.json)
- [artifacts/evidence/finish-0033/check-7.json](../artifacts/evidence/finish-0033/check-7.json)
- [artifacts/evidence/finish-0033/check-8.json](../artifacts/evidence/finish-0033/check-8.json)
- [artifacts/evidence/finish-0033/check-9.json](../artifacts/evidence/finish-0033/check-9.json)
- [artifacts/evidence/finish-0033/cleanup-observation.json](../artifacts/evidence/finish-0033/cleanup-observation.json)
- [artifacts/evidence/finish-0033/installed-public-smoke.json](../artifacts/evidence/finish-0033/installed-public-smoke.json)
- [artifacts/evidence/finish-0033/terminal-publication.json](../artifacts/evidence/finish-0033/terminal-publication.json)
- [artifacts/evidence/finish-0033/historical-source-cleanup.json](../artifacts/evidence/finish-0033/historical-source-cleanup.json)
