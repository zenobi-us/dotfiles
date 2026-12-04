# Adopt contracts in release publish metadata — implementation log

Current state: FINISHED. This projection summarises immutable receipts; phase lifecycle completion is not independent acceptance.

## Implementation and fix history

### implementation-0002

- Result: [workflows/skill-contract-manifests-35-release-metadata/events/implementation-0002.yaml](../events/implementation-0002.yaml)
- Parent: [workflows/skill-contract-manifests-35-release-metadata/events/start-0001.yaml](../events/start-0001.yaml)
- Recorded lifecycle status: `completed`
- Source: `b213c49773e23721b4971704939953243688b7c4`; tree: `7420778732b66fa8a0efdaa58abc5432ba89a4ef`

Adopted publish-metadata/v1 with explicit read-only historical acceptance. Preserved source-path tag and channel/version/distance semantics. Added full-record preflight and native environment export; npm consumption refuses invalid records before writes. Isolated real Moon task, pinned historical producer, current/historical npm smoke, byte preservation, and public contract resolution passed.

#### Changed files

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

#### Validation

Recorded validation rows: 5. Exit observations (not reclassified as acceptance):

| Recorded exit and expectation | Rows |
|---|---:|
| observed 0, expected not declared | 5 |

- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/owning-smoke.json](../artifacts/evidence/implementation-0002/owning-smoke.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/manifest-validate.json](../artifacts/evidence/implementation-0002/manifest-validate.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/resolve-current.json](../artifacts/evidence/implementation-0002/resolve-current.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/resolve-legacy.json](../artifacts/evidence/implementation-0002/resolve-legacy.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/source-clean.json](../artifacts/evidence/implementation-0002/source-clean.json)

- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/smoke.mjs](../artifacts/evidence/implementation-0002/smoke.mjs)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/current.json](../artifacts/evidence/implementation-0002/current.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/historical.json](../artifacts/evidence/implementation-0002/historical.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/package-after-current.json](../artifacts/evidence/implementation-0002/package-after-current.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/package-after-historical.json](../artifacts/evidence/implementation-0002/package-after-historical.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/smoke-checks.json](../artifacts/evidence/implementation-0002/smoke-checks.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/owning-smoke.json](../artifacts/evidence/implementation-0002/owning-smoke.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/manifest-validate.json](../artifacts/evidence/implementation-0002/manifest-validate.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/resolve-current.json](../artifacts/evidence/implementation-0002/resolve-current.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/resolve-legacy.json](../artifacts/evidence/implementation-0002/resolve-legacy.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/changed-files.json](../artifacts/evidence/implementation-0002/changed-files.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/validation-results.json](../artifacts/evidence/implementation-0002/validation-results.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/source-identity.json](../artifacts/evidence/implementation-0002/source-identity.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/source-clean.json](../artifacts/evidence/implementation-0002/source-clean.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/draft-validation.json](../artifacts/evidence/implementation-0002/draft-validation.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/resources.json](../artifacts/evidence/implementation-0002/resources.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/phase-context.json](../artifacts/evidence/implementation-0002/phase-context.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/owner-request-provenance.json](../artifacts/evidence/implementation-0002/owner-request-provenance.json)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [workflows/skill-contract-manifests-35-release-metadata/artifacts/evidence/implementation-0002/artifact-index.json](../artifacts/evidence/implementation-0002/artifact-index.json)

#### Questions recorded at this phase

None recorded.

## Independent review history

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

## Current acceptance and publication

[workflows/skill-contract-manifests-35-release-metadata/events/review-0005.yaml](../events/review-0005.yaml) records SUCCESS for `b213c49773e23721b4971704939953243688b7c4` / `7420778732b66fa8a0efdaa58abc5432ba89a4ef`. [workflows/skill-contract-manifests-35-release-metadata/events/finish-complete-0014.yaml](../events/finish-complete-0014.yaml) records terminal FINISHED. Final combined command evidence: [workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json).

## Unresolved questions

None within the approved ticket. Only the named owner and its consumed record boundaries are included. Ordinary prose and opaque assets remain exempt. Historical acceptance does not imply an authorised upgrade. Earlier phase questions and failed acceptance attempts above remain historical.
