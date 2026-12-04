# Adopt contracts in derived PR results

## Ticket summary

[tracker/tickets/skill-contract-manifests-34-pr-results.md](../../../tracker/tickets/skill-contract-manifests-34-pr-results.md) — canonical state: completed; workflow: FINISHED.

## Problem

Connect the named owner’s actual producers and consumers to authoritative manifest contracts while preserving supported records and rejecting unsafe operations. The canonical ticket remains the source of acceptance criteria.

## Implementation

- [implementation-0002](../events/implementation-0002.yaml): Committed PR-owned result contracts and coordinated producers/readers. Seven outputs and four executable inputs resolve through the public validator. Real configured fixture operations prove metadata, complete thread pagination, watch and branch decisions, safe refusal, and byte preservation. No PR/review write command ran.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/contracts.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/contracts/results.schema.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/github-api.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/playbooks/branch.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/playbooks/create.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/playbooks/resolve.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/references/playbooks/watch.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/branch.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/meta.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/threads.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/commands/watch.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/fixture.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/pr.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/reader-scenarios.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/results.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/pr/scripts/results.ts`

## Validation

Final integrated verification on `fb45a31c687eff732d863a5c4d2e4d9c9682cfc2`: 3 actual command results for this ticket; 6 checked criteria. Complete commands and output: [combined command evidence](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json). Phase-specific checks are retained in the implementation log and immutable receipts.

## Review history

Recorded verdicts below are historical observations. Only the exact-source current review supplies acceptance.

- [review-0005](../events/review-0005.yaml): recorded **SUCCESS**, source `3c4b08d0423bd6683a25e48a299b792e55faec72` / tree `a6b3992cade085ff9a2e5b803fbec9b94031c5d7`; current accepted review.
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/standards-prompt.txt](../artifacts/evidence/review-0005/standards-prompt.txt)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/spec-prompt.txt](../artifacts/evidence/review-0005/spec-prompt.txt)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/axis-launches.json](../artifacts/evidence/review-0005/axis-launches.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/integration-1.json](../artifacts/evidence/review-0005/integration-1.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/integration-2.json](../artifacts/evidence/review-0005/integration-2.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/integration-3.json](../artifacts/evidence/review-0005/integration-3.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/owning-smoke.mjs](../artifacts/evidence/review-0005/owning-smoke.mjs)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/owning-smoke.json](../artifacts/evidence/review-0005/owning-smoke.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/reader-scenarios.json](../artifacts/evidence/review-0005/reader-scenarios.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/resolve-pr-metadata-v1.json](../artifacts/evidence/review-0005/resolve-pr-metadata-v1.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/resolve-branch-verdict-v1.json](../artifacts/evidence/review-0005/resolve-branch-verdict-v1.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/resolve-pr-review-state-v1.json](../artifacts/evidence/review-0005/resolve-pr-review-state-v1.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/resolve-pr-watch-event-v1.json](../artifacts/evidence/review-0005/resolve-pr-watch-event-v1.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/resolve-pr-thread-reply-v1.json](../artifacts/evidence/review-0005/resolve-pr-thread-reply-v1.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/resolve-pr-thread-resolution-v1.json](../artifacts/evidence/review-0005/resolve-pr-thread-resolution-v1.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/resolve-pr-line-comment-v1.json](../artifacts/evidence/review-0005/resolve-pr-line-comment-v1.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/original-owner-producers.json](../artifacts/evidence/review-0005/original-owner-producers.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/original-metadata-producer.json](../artifacts/evidence/review-0005/original-metadata-producer.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/original-watch-producer.json](../artifacts/evidence/review-0005/original-watch-producer.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/original-branch-producer.json](../artifacts/evidence/review-0005/original-branch-producer.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/original-cli-readers.json](../artifacts/evidence/review-0005/original-cli-readers.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/spec-delivery-read.json](../artifacts/evidence/review-0005/spec-delivery-read.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/spec-ack.json](../artifacts/evidence/review-0005/spec-ack.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/spec-resources-before-close.json](../artifacts/evidence/review-0005/spec-resources-before-close.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/spec-close.json](../artifacts/evidence/review-0005/spec-close.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/spec-remove.json](../artifacts/evidence/review-0005/spec-remove.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/spec-resources-after-close.json](../artifacts/evidence/review-0005/spec-resources-after-close.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/standards-delivery-read.json](../artifacts/evidence/review-0005/standards-delivery-read.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/standards-ack.json](../artifacts/evidence/review-0005/standards-ack.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/standards-resources-before-close.json](../artifacts/evidence/review-0005/standards-resources-before-close.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/standards-close.json](../artifacts/evidence/review-0005/standards-close.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/standards-remove.json](../artifacts/evidence/review-0005/standards-remove.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/standards-resources-after-close.json](../artifacts/evidence/review-0005/standards-resources-after-close.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/app-after-axis-close.json](../artifacts/evidence/review-0005/app-after-axis-close.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/lead-live-resources.json](../artifacts/evidence/review-0005/lead-live-resources.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/source-exit-status.json](../artifacts/evidence/review-0005/source-exit-status.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/source-exit-identity.json](../artifacts/evidence/review-0005/source-exit-identity.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/source-common-directory.json](../artifacts/evidence/review-0005/source-common-directory.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/context-common-directory.json](../artifacts/evidence/review-0005/context-common-directory.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/scoped-frozen-diff.json](../artifacts/evidence/review-0005/scoped-frozen-diff.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/owned-service-inventory.json](../artifacts/evidence/review-0005/owned-service-inventory.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/owned-lsp-stop.json](../artifacts/evidence/review-0005/owned-lsp-stop.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/owned-service-after-stop.json](../artifacts/evidence/review-0005/owned-service-after-stop.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/lead-resources-after-service-stop.json](../artifacts/evidence/review-0005/lead-resources-after-service-stop.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/standards-run-record.json](../artifacts/evidence/review-0005/standards-run-record.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/spec-run-record.json](../artifacts/evidence/review-0005/spec-run-record.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/evidence/review-0005/index.json](../artifacts/evidence/review-0005/index.json)
- [workflows/skill-contract-manifests-34-pr-results/artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)

## Resolved and remaining findings

The latest valid review records SUCCESS and no open findings for the exact source below. Earlier failed or cleanup-only attempts remain retained, not erased or promoted to acceptance. No unresolved in-scope acceptance finding remains.

## Latest verdict

**SUCCESS** — [workflows/skill-contract-manifests-34-pr-results/events/review-0005.yaml](../events/review-0005.yaml); commit `3c4b08d0423bd6683a25e48a299b792e55faec72`; tree `a6b3992cade085ff9a2e5b803fbec9b94031c5d7`.

## Merge and publication status

FINISHED via published squash `43538e0099b57949c3f4f1ab78af9a6b9013751e` into `origin/master`. Tracker completion commit: `6e2e4b57815d3ed039f4e87a05244a8ed098d155`. Owned source/candidate workspaces and branches are absent. Process cleanup distinctions and historical startup diagnostics are retained in the final resource audit.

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
- [artifacts/evidence/finish-0007/integration-check-04.txt](../artifacts/evidence/finish-0007/integration-check-04.txt)
