# Adopt contracts in release publish metadata

## Ticket summary

[tracker/tickets/skill-contract-manifests-35-release-metadata.md](../../../tracker/tickets/skill-contract-manifests-35-release-metadata.md) — canonical state: completed; workflow: FINISHED.

## Problem

Connect the named owner’s actual producers and consumers to authoritative manifest contracts while preserving supported records and rejecting unsafe operations. The canonical ticket remains the source of acceptance criteria.

## Implementation

- [implementation-0002](../events/implementation-0002.yaml): Adopted publish-metadata/v1 with explicit read-only historical acceptance. Preserved source-path tag and channel/version/distance semantics. Added full-record preflight and native environment export; npm consumption refuses invalid records before writes. Isolated real Moon task, pinned historical producer, current/historical npm smoke, byte preservation, and public contract resolution passed.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/contracts.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/pkgs-tools-deployment/export-publish-metadata`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/pkgs-tools-deployment/moon.yml`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/pkgs-tools-deployment/npm-publish`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/pkgs-tools-deployment/publish-metadata.bats`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/pkgs-tools-deployment/resolve-publish-metadata`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/pkgs-tools-deployment/validate-publish-metadata`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/publish-metadata-legacy-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/publish-metadata-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/devtools/publishing-with-release-please-and-moonrepo-on-github-actions/references/release-publish-channel-and-metadata-plan.md`

## Validation

Final integrated verification on `fb45a31c687eff732d863a5c4d2e4d9c9682cfc2`: 2 actual command results for this ticket; 6 checked criteria. Complete commands and output: [combined command evidence](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json). Phase-specific checks are retained in the implementation log and immutable receipts.

## Review history

Recorded verdicts below are historical observations. Only the exact-source current review supplies acceptance.

- [review-0005](../events/review-0005.yaml): recorded **SUCCESS**, source `b213c49773e23721b4971704939953243688b7c4` / tree `7420778732b66fa8a0efdaa58abc5432ba89a4ef`; current accepted review.
- [artifacts/evidence/review-0005/standards-resources-closed.json](../artifacts/evidence/review-0005/standards-resources-closed.json)
- [artifacts/evidence/review-0005/spec-resources-live.json](../artifacts/evidence/review-0005/spec-resources-live.json)
- [artifacts/evidence/review-0005/integration-2.json](../artifacts/evidence/review-0005/integration-2.json)
- [artifacts/evidence/review-0005/source-exit.json](../artifacts/evidence/review-0005/source-exit.json)
- [artifacts/evidence/review-0005/standards-result.json](../artifacts/evidence/review-0005/standards-result.json)
- [artifacts/evidence/review-0005/axis-runs.json](../artifacts/evidence/review-0005/axis-runs.json)
- [artifacts/evidence/review-0005/owning-smoke/package-after-current.json](../artifacts/evidence/review-0005/owning-smoke/package-after-current.json)
- [artifacts/evidence/review-0005/owning-smoke/current.json](../artifacts/evidence/review-0005/owning-smoke/current.json)
- [artifacts/evidence/review-0005/owning-smoke/smoke-checks.json](../artifacts/evidence/review-0005/owning-smoke/smoke-checks.json)
- [artifacts/evidence/review-0005/owning-smoke/package-after-historical.json](../artifacts/evidence/review-0005/owning-smoke/package-after-historical.json)
- [artifacts/evidence/review-0005/owning-smoke/historical.json](../artifacts/evidence/review-0005/owning-smoke/historical.json)
- [artifacts/evidence/review-0005/spec-result.json](../artifacts/evidence/review-0005/spec-result.json)
- [artifacts/evidence/review-0005/spec-prompt.txt](../artifacts/evidence/review-0005/spec-prompt.txt)
- [artifacts/evidence/review-0005/owning-smoke.json](../artifacts/evidence/review-0005/owning-smoke.json)
- [artifacts/evidence/review-0005/standards-resources-live.json](../artifacts/evidence/review-0005/standards-resources-live.json)
- [artifacts/evidence/review-0005/spec-resources-closed.json](../artifacts/evidence/review-0005/spec-resources-closed.json)
- [artifacts/evidence/review-0005/policy-scenarios.json](../artifacts/evidence/review-0005/policy-scenarios.json)
- [artifacts/evidence/review-0005/spec-axis-result.json](../artifacts/evidence/review-0005/spec-axis-result.json)
- [artifacts/evidence/review-0005/standards-prompt.txt](../artifacts/evidence/review-0005/standards-prompt.txt)
- [artifacts/evidence/review-0005/integration-1.json](../artifacts/evidence/review-0005/integration-1.json)
- [artifacts/evidence/review-0005/reviewer-resources.json](../artifacts/evidence/review-0005/reviewer-resources.json)
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)

## Resolved and remaining findings

The latest valid review records SUCCESS and no open findings for the exact source below. Earlier failed or cleanup-only attempts remain retained, not erased or promoted to acceptance. No unresolved in-scope acceptance finding remains.

## Latest verdict

**SUCCESS** — [workflows/skill-contract-manifests-35-release-metadata/events/review-0005.yaml](../events/review-0005.yaml); commit `b213c49773e23721b4971704939953243688b7c4`; tree `7420778732b66fa8a0efdaa58abc5432ba89a4ef`.

## Merge and publication status

FINISHED via published squash `369f57d32a2ffa108b1fe694a0f8a9f38ee0aa70` into `origin/master`. Tracker completion commit: `6c5b228b47e124c2713835913fefe70cb03e5714`. Owned source/candidate workspaces and branches are absent. Process cleanup distinctions and historical startup diagnostics are retained in the final resource audit.

## Scope limits

Only the named owner and its consumed record boundaries are included. Ordinary prose and opaque assets remain exempt. Historical acceptance does not imply an authorised upgrade. No live provider, Cloudflare, npm publication, personal data or media/hardware claim is made by this final verification.

## Supporting receipts and artifacts

- [Terminal finish receipt](../events/finish-complete-0014.yaml)
- [Final goal verification](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/verification.json)
- [Owned-resource audit](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/resource-audit.json)

- [artifacts/evidence/finish-0007/cleanup-observation.json](../artifacts/evidence/finish-0007/cleanup-observation.json)
- [artifacts/evidence/finish-0007/terminal-publication.json](../artifacts/evidence/finish-0007/terminal-publication.json)
- [artifacts/evidence/finish-0007/terminal-base-smoke.json](../artifacts/evidence/finish-0007/terminal-base-smoke.json)
- [artifacts/evidence/finish-0007/integration-check-01.txt](../artifacts/evidence/finish-0007/integration-check-01.txt)
- [artifacts/evidence/finish-0007/integration-check-02.txt](../artifacts/evidence/finish-0007/integration-check-02.txt)
- [artifacts/evidence/finish-0007/integration-check-03.txt](../artifacts/evidence/finish-0007/integration-check-03.txt)
