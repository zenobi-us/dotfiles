# Adopt contracts in Cloudflare interchange records

## Ticket summary

[tracker/tickets/skill-contract-manifests-37-cloudflare-interchange.md](../../../tracker/tickets/skill-contract-manifests-37-cloudflare-interchange.md) — canonical state: completed; workflow: FINISHED.

## Problem

Connect the named owner’s actual producers and consumers to authoritative manifest contracts while preserving supported records and rejecting unsafe operations. The canonical ticket remains the source of acceptance criteria.

## Implementation

- [implementation-0002](../events/implementation-0002.yaml): DNS CSV production and DNS/redirect CSV acceptance are independently declared and publicly resolved. Explicit historical same-format CSV input remains read-only compatible without upgrades. Native provider JSON remains native. Unknown or unrepresentable record fields fail rather than being silently projected.
- [fix-0008](../events/fix-0008.yaml): Accept neutral native provider metadata without discarding authored or unknown data. Restore content-only NS/PTR semantics alongside A/AAAA/CNAME/TXT. Update owner definition and guidance. All scoped checks pass.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/platform/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/platform/skills/devtools/cloudflare/cloudflare-api/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/platform/skills/devtools/cloudflare/cloudflare-api/contracts.json`
- `mise/conf.d/devtools-agent/bundles/platform/skills/devtools/cloudflare/cloudflare-api/contracts/dns-csv-v1.json`
- `mise/conf.d/devtools-agent/bundles/platform/skills/devtools/cloudflare/cloudflare-api/contracts/redirect-csv-v1.json`
- `mise/conf.d/devtools-agent/bundles/platform/skills/devtools/cloudflare/cloudflare-api/scripts/interchange.py`
- `mise/conf.d/devtools-agent/bundles/platform/skills/devtools/cloudflare/cloudflare-api/scripts/test_interchange.py`

## Validation

Final integrated verification on `fb45a31c687eff732d863a5c4d2e4d9c9682cfc2`: 6 actual command results for this ticket; 6 checked criteria. Complete commands and output: [combined command evidence](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/commands.json). Phase-specific checks are retained in the implementation log and immutable receipts.

## Review history

Recorded verdicts below are historical observations. Only the exact-source current review supplies acceptance.

- [review-0005](../events/review-0005.yaml): recorded **FAILURE**, source `2711e5c74f6bfe33e40b9f389a848cdaeed856e9` / tree `fd69a08be513fdfeaf886c960fb64f0394173ae1`; historical result, not current acceptance.
- [artifacts/snapshots/pr-draft-implementation-0002.md](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [artifacts/evidence/implementation-0002/owner-request-provenance.json](../artifacts/evidence/implementation-0002/owner-request-provenance.json)
- [artifacts/evidence/start-complete-0003/offline-roundtrip-smoke.mjs](../artifacts/evidence/start-complete-0003/offline-roundtrip-smoke.mjs)
- [artifacts/evidence/review-0005/axis-launches.json](../artifacts/evidence/review-0005/axis-launches.json)
- [artifacts/evidence/review-0005/frozen-diff.patch](../artifacts/evidence/review-0005/frozen-diff.patch)
- [artifacts/evidence/review-0005/historical-jq-dns.csv](../artifacts/evidence/review-0005/historical-jq-dns.csv)
- [artifacts/evidence/review-0005/historical-ns-reproduction.json](../artifacts/evidence/review-0005/historical-ns-reproduction.json)
- [artifacts/evidence/review-0005/historical-posts.json](../artifacts/evidence/review-0005/historical-posts.json)
- [artifacts/evidence/review-0005/historical-redirect-producer.json](../artifacts/evidence/review-0005/historical-redirect-producer.json)
- [artifacts/evidence/review-0005/historical-redirects.csv](../artifacts/evidence/review-0005/historical-redirects.csv)
- [artifacts/evidence/review-0005/historical-rules.json](../artifacts/evidence/review-0005/historical-rules.json)
- [artifacts/evidence/review-0005/metadata-preservation.json](../artifacts/evidence/review-0005/metadata-preservation.json)
- [artifacts/evidence/review-0005/own-resources-handoff.json](../artifacts/evidence/review-0005/own-resources-handoff.json)
- [artifacts/evidence/review-0005/own-resources-live.json](../artifacts/evidence/review-0005/own-resources-live.json)
- [artifacts/evidence/review-0005/owned-axis-tabs-closed.json](../artifacts/evidence/review-0005/owned-axis-tabs-closed.json)
- [artifacts/evidence/review-0005/owning-scenarios.json](../artifacts/evidence/review-0005/owning-scenarios.json)
- [artifacts/evidence/review-0005/phase-context.json](../artifacts/evidence/review-0005/phase-context.json)
- [artifacts/evidence/review-0005/realistic-native-refused.json](../artifacts/evidence/review-0005/realistic-native-refused.json)
- [artifacts/evidence/review-0005/required-check-01.json](../artifacts/evidence/review-0005/required-check-01.json)
- [artifacts/evidence/review-0005/required-check-02.json](../artifacts/evidence/review-0005/required-check-02.json)
- [artifacts/evidence/review-0005/required-check-03.json](../artifacts/evidence/review-0005/required-check-03.json)
- [artifacts/evidence/review-0005/required-check-04.json](../artifacts/evidence/review-0005/required-check-04.json)
- [artifacts/evidence/review-0005/required-check-05.json](../artifacts/evidence/review-0005/required-check-05.json)
- [artifacts/evidence/review-0005/source-entry-exit.json](../artifacts/evidence/review-0005/source-entry-exit.json)
- [artifacts/evidence/review-0005/spec-ack.json](../artifacts/evidence/review-0005/spec-ack.json)
- [artifacts/evidence/review-0005/spec-prompt.txt](../artifacts/evidence/review-0005/spec-prompt.txt)
- [artifacts/evidence/review-0005/spec-resources-after-close.json](../artifacts/evidence/review-0005/spec-resources-after-close.json)
- [artifacts/evidence/review-0005/spec-resources-before-close.json](../artifacts/evidence/review-0005/spec-resources-before-close.json)
- [artifacts/evidence/review-0005/spec-result-envelope.json](../artifacts/evidence/review-0005/spec-result-envelope.json)
- [artifacts/evidence/review-0005/standards-ack.json](../artifacts/evidence/review-0005/standards-ack.json)
- [artifacts/evidence/review-0005/standards-prompt.txt](../artifacts/evidence/review-0005/standards-prompt.txt)
- [artifacts/evidence/review-0005/standards-resources-after-close.json](../artifacts/evidence/review-0005/standards-resources-after-close.json)
- [artifacts/evidence/review-0005/standards-resources-before-close.json](../artifacts/evidence/review-0005/standards-resources-before-close.json)
- [artifacts/evidence/review-0005/standards-result-envelope.json](../artifacts/evidence/review-0005/standards-result-envelope.json)
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/evidence/review-0005/upstream-owner-requests-recovery.json](../artifacts/evidence/review-0005/upstream-owner-requests-recovery.json)
- [artifacts/evidence/review-0005/upstream-owner-requests-original.json](../artifacts/evidence/review-0005/upstream-owner-requests-original.json)
- [artifacts/evidence/review-0005/upstream-owner-evidence-sources.json](../artifacts/evidence/review-0005/upstream-owner-evidence-sources.json)

- [review-0011](../events/review-0011.yaml): recorded **SUCCESS**, source `deb780b74baa31fd511c713eda80c0caa18900cc` / tree `f4b545f6e2f4acd73af03fa97e9844befa6b0151`; historical result, not current acceptance.
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/snapshots/pr-draft-fix-0008.md](../artifacts/snapshots/pr-draft-fix-0008.md)
- [artifacts/evidence/fix-complete-0009/native-dns-compatibility-smoke.mjs](../artifacts/evidence/fix-complete-0009/native-dns-compatibility-smoke.mjs)
- [artifacts/evidence/fix-complete-0009/native-dns-compatibility-results.json](../artifacts/evidence/fix-complete-0009/native-dns-compatibility-results.json)
- [artifacts/evidence/review-start-0010/coordination.json](../artifacts/evidence/review-start-0010/coordination.json)
- [artifacts/reviews/review-review-0011.md](../artifacts/reviews/review-review-0011.md)
- [artifacts/evidence/review-0011/axis-launches.json](../artifacts/evidence/review-0011/axis-launches.json)
- [artifacts/evidence/review-0011/common-publication.json](../artifacts/evidence/review-0011/common-publication.json)
- [artifacts/evidence/review-0011/common-source.json](../artifacts/evidence/review-0011/common-source.json)
- [artifacts/evidence/review-0011/context-read.json](../artifacts/evidence/review-0011/context-read.json)
- [artifacts/evidence/review-0011/context.json](../artifacts/evidence/review-0011/context.json)
- [artifacts/evidence/review-0011/diff.json](../artifacts/evidence/review-0011/diff.json)
- [artifacts/evidence/review-0011/entry.json](../artifacts/evidence/review-0011/entry.json)
- [artifacts/evidence/review-0011/independent-owning-scenarios.json](../artifacts/evidence/review-0011/independent-owning-scenarios.json)
- [artifacts/evidence/review-0011/indexes.json](../artifacts/evidence/review-0011/indexes.json)
- [artifacts/evidence/review-0011/metadata-preservation.json](../artifacts/evidence/review-0011/metadata-preservation.json)
- [artifacts/evidence/review-0011/own-resources-handoff.json](../artifacts/evidence/review-0011/own-resources-handoff.json)
- [artifacts/evidence/review-0011/own-resources-live.json](../artifacts/evidence/review-0011/own-resources-live.json)
- [artifacts/evidence/review-0011/owned-tabs-after-close.json](../artifacts/evidence/review-0011/owned-tabs-after-close.json)
- [artifacts/evidence/review-0011/owner-guidance.json](../artifacts/evidence/review-0011/owner-guidance.json)
- [artifacts/evidence/review-0011/prior-review-and-draft.json](../artifacts/evidence/review-0011/prior-review-and-draft.json)
- [artifacts/evidence/review-0011/provenance.json](../artifacts/evidence/review-0011/provenance.json)
- [artifacts/evidence/review-0011/required-check-1.json](../artifacts/evidence/review-0011/required-check-1.json)
- [artifacts/evidence/review-0011/required-check-2.json](../artifacts/evidence/review-0011/required-check-2.json)
- [artifacts/evidence/review-0011/required-check-3.json](../artifacts/evidence/review-0011/required-check-3.json)
- [artifacts/evidence/review-0011/required-check-4.json](../artifacts/evidence/review-0011/required-check-4.json)
- [artifacts/evidence/review-0011/required-check-5.json](../artifacts/evidence/review-0011/required-check-5.json)
- [artifacts/evidence/review-0011/required-check-6.json](../artifacts/evidence/review-0011/required-check-6.json)
- [artifacts/evidence/review-0011/source-bound-producer.json](../artifacts/evidence/review-0011/source-bound-producer.json)
- [artifacts/evidence/review-0011/source-exit-identity.json](../artifacts/evidence/review-0011/source-exit-identity.json)
- [artifacts/evidence/review-0011/source-exit-status.json](../artifacts/evidence/review-0011/source-exit-status.json)
- [artifacts/evidence/review-0011/spec-ack.json](../artifacts/evidence/review-0011/spec-ack.json)
- [artifacts/evidence/review-0011/spec-close.json](../artifacts/evidence/review-0011/spec-close.json)
- [artifacts/evidence/review-0011/spec-prompt.txt](../artifacts/evidence/review-0011/spec-prompt.txt)
- [artifacts/evidence/review-0011/spec-remove.json](../artifacts/evidence/review-0011/spec-remove.json)
- [artifacts/evidence/review-0011/spec-resources-after-close.json](../artifacts/evidence/review-0011/spec-resources-after-close.json)
- [artifacts/evidence/review-0011/spec-resources-before-close.json](../artifacts/evidence/review-0011/spec-resources-before-close.json)
- [artifacts/evidence/review-0011/spec-verified-result.json](../artifacts/evidence/review-0011/spec-verified-result.json)
- [artifacts/evidence/review-0011/standards-ack.json](../artifacts/evidence/review-0011/standards-ack.json)
- [artifacts/evidence/review-0011/standards-close.json](../artifacts/evidence/review-0011/standards-close.json)
- [artifacts/evidence/review-0011/standards-prompt.txt](../artifacts/evidence/review-0011/standards-prompt.txt)
- [artifacts/evidence/review-0011/standards-remove.json](../artifacts/evidence/review-0011/standards-remove.json)
- [artifacts/evidence/review-0011/standards-resources-after-close.json](../artifacts/evidence/review-0011/standards-resources-after-close.json)
- [artifacts/evidence/review-0011/standards-resources-before-close.json](../artifacts/evidence/review-0011/standards-resources-before-close.json)
- [artifacts/evidence/review-0011/standards-verified-result.json](../artifacts/evidence/review-0011/standards-verified-result.json)
- [artifacts/evidence/review-0011/verified-provenance-bindings.json](../artifacts/evidence/review-0011/verified-provenance-bindings.json)

- [review-0019](../events/review-0019.yaml): recorded **SUCCESS**, source `558a75ea5a5e2e84fe309a1df6644dfc03448b36` / tree `027d59d034f6597db00ff49d6e61abe5dbb8e38d`; current accepted review.
- [artifacts/snapshots/pr-draft-source-candidate-0017.md](../artifacts/snapshots/pr-draft-source-candidate-0017.md)
- [artifacts/evidence/review-start-0018/coordination.json](../artifacts/evidence/review-start-0018/coordination.json)
- [artifacts/evidence/finish-0013/source-candidate-verification.json](../artifacts/evidence/finish-0013/source-candidate-verification.json)
- [artifacts/reviews/review-review-0005.md](../artifacts/reviews/review-review-0005.md)
- [artifacts/reviews/review-review-0011.md](../artifacts/reviews/review-review-0011.md)
- [artifacts/evidence/review-0019/prior-review-draft.json](../artifacts/evidence/review-0019/prior-review-draft.json)
- [artifacts/evidence/review-0019/entry.json](../artifacts/evidence/review-0019/entry.json)
- [artifacts/evidence/review-0019/spec-close.json](../artifacts/evidence/review-0019/spec-close.json)
- [artifacts/evidence/review-0019/context-full.json](../artifacts/evidence/review-0019/context-full.json)
- [artifacts/evidence/review-0019/owner-tree-equality.json](../artifacts/evidence/review-0019/owner-tree-equality.json)
- [artifacts/evidence/review-0019/initiative-resolution.json](../artifacts/evidence/review-0019/initiative-resolution.json)
- [artifacts/evidence/review-0019/source-exit-status.json](../artifacts/evidence/review-0019/source-exit-status.json)
- [artifacts/evidence/review-0019/spec-launch.json](../artifacts/evidence/review-0019/spec-launch.json)
- [artifacts/evidence/review-0019/spec-resources-after-close.json](../artifacts/evidence/review-0019/spec-resources-after-close.json)
- [artifacts/evidence/review-0019/context-read.json](../artifacts/evidence/review-0019/context-read.json)
- [artifacts/evidence/review-0019/standards-launch.json](../artifacts/evidence/review-0019/standards-launch.json)
- [artifacts/evidence/review-0019/standards-resources-before-close.json](../artifacts/evidence/review-0019/standards-resources-before-close.json)
- [artifacts/evidence/review-0019/required-check-5.json](../artifacts/evidence/review-0019/required-check-5.json)
- [artifacts/evidence/review-0019/original_request_ref.json](../artifacts/evidence/review-0019/original_request_ref.json)
- [artifacts/evidence/review-0019/standards-metadata-checks.json](../artifacts/evidence/review-0019/standards-metadata-checks.json)
- [artifacts/evidence/review-0019/standards-resources-after-close.json](../artifacts/evidence/review-0019/standards-resources-after-close.json)
- [artifacts/evidence/review-0019/metadata-base-1.json](../artifacts/evidence/review-0019/metadata-base-1.json)
- [artifacts/evidence/review-0019/spec-read.json](../artifacts/evidence/review-0019/spec-read.json)
- [artifacts/evidence/review-0019/standards-close.json](../artifacts/evidence/review-0019/standards-close.json)
- [artifacts/evidence/review-0019/standards-source-identity.json](../artifacts/evidence/review-0019/standards-source-identity.json)
- [artifacts/evidence/review-0019/original-ancestry.json](../artifacts/evidence/review-0019/original-ancestry.json)
- [artifacts/evidence/review-0019/standards-smoke-checks.json](../artifacts/evidence/review-0019/standards-smoke-checks.json)
- [artifacts/evidence/review-0019/identity.json](../artifacts/evidence/review-0019/identity.json)
- [artifacts/evidence/review-0019/outside-owner-metadata.json](../artifacts/evidence/review-0019/outside-owner-metadata.json)
- [artifacts/evidence/review-0019/app-owned-tabs.json](../artifacts/evidence/review-0019/app-owned-tabs.json)
- [artifacts/evidence/review-0019/source-exit-identity.json](../artifacts/evidence/review-0019/source-exit-identity.json)
- [artifacts/evidence/review-0019/standards-remove.json](../artifacts/evidence/review-0019/standards-remove.json)
- [artifacts/evidence/review-0019/own-resources-live.json](../artifacts/evidence/review-0019/own-resources-live.json)
- [artifacts/evidence/review-0019/original-owner-blob.json](../artifacts/evidence/review-0019/original-owner-blob.json)
- [artifacts/evidence/review-0019/owner-guidance.json](../artifacts/evidence/review-0019/owner-guidance.json)
- [artifacts/evidence/review-0019/candidate-parents.json](../artifacts/evidence/review-0019/candidate-parents.json)
- [artifacts/evidence/review-0019/full-spec-read-corrected.json](../artifacts/evidence/review-0019/full-spec-read-corrected.json)
- [artifacts/evidence/review-0019/diff.json](../artifacts/evidence/review-0019/diff.json)
- [artifacts/evidence/review-0019/assessment_ref.json](../artifacts/evidence/review-0019/assessment_ref.json)
- [artifacts/evidence/review-0019/independent-owning-scenarios.json](../artifacts/evidence/review-0019/independent-owning-scenarios.json)
- [artifacts/evidence/review-0019/standards-verified-result.json](../artifacts/evidence/review-0019/standards-verified-result.json)
- [artifacts/evidence/review-0019/required-check-1.json](../artifacts/evidence/review-0019/required-check-1.json)
- [artifacts/evidence/review-0019/required-check-2.json](../artifacts/evidence/review-0019/required-check-2.json)
- [artifacts/evidence/review-0019/spec-resources-before-close.json](../artifacts/evidence/review-0019/spec-resources-before-close.json)
- [artifacts/evidence/review-0019/publication-common.json](../artifacts/evidence/review-0019/publication-common.json)
- [artifacts/evidence/review-0019/required-check-3.json](../artifacts/evidence/review-0019/required-check-3.json)
- [artifacts/evidence/review-0019/spec-prompt.txt](../artifacts/evidence/review-0019/spec-prompt.txt)
- [artifacts/evidence/review-0019/standards-ack.json](../artifacts/evidence/review-0019/standards-ack.json)
- [artifacts/evidence/review-0019/required-check-4.json](../artifacts/evidence/review-0019/required-check-4.json)
- [artifacts/evidence/review-0019/user-config-equality.json](../artifacts/evidence/review-0019/user-config-equality.json)
- [artifacts/evidence/review-0019/owned-tabs-after-close.json](../artifacts/evidence/review-0019/owned-tabs-after-close.json)
- [artifacts/evidence/review-0019/provenance-bindings.json](../artifacts/evidence/review-0019/provenance-bindings.json)
- [artifacts/evidence/review-0019/spec-verified-result.json](../artifacts/evidence/review-0019/spec-verified-result.json)
- [artifacts/evidence/review-0019/context-records.json](../artifacts/evidence/review-0019/context-records.json)
- [artifacts/evidence/review-0019/own-resources-handoff.json](../artifacts/evidence/review-0019/own-resources-handoff.json)
- [artifacts/evidence/review-0019/standards-result-envelope.json](../artifacts/evidence/review-0019/standards-result-envelope.json)
- [artifacts/evidence/review-0019/full-spec-read.json](../artifacts/evidence/review-0019/full-spec-read.json)
- [artifacts/evidence/review-0019/spec-result-envelope.json](../artifacts/evidence/review-0019/spec-result-envelope.json)
- [artifacts/evidence/review-0019/outside-owner-metadata-parent.json](../artifacts/evidence/review-0019/outside-owner-metadata-parent.json)
- [artifacts/evidence/review-0019/metadata-source-1.json](../artifacts/evidence/review-0019/metadata-source-1.json)
- [artifacts/evidence/review-0019/native-session-observation.json](../artifacts/evidence/review-0019/native-session-observation.json)
- [artifacts/evidence/review-0019/metadata-base-0.json](../artifacts/evidence/review-0019/metadata-base-0.json)
- [artifacts/evidence/review-0019/spec-checks.json](../artifacts/evidence/review-0019/spec-checks.json)
- [artifacts/evidence/review-0019/spec-remove.json](../artifacts/evidence/review-0019/spec-remove.json)
- [artifacts/evidence/review-0019/spec-independent-checks.json](../artifacts/evidence/review-0019/spec-independent-checks.json)
- [artifacts/evidence/review-0019/ticket-resolution.json](../artifacts/evidence/review-0019/ticket-resolution.json)
- [artifacts/evidence/review-0019/required-check-6.json](../artifacts/evidence/review-0019/required-check-6.json)
- [artifacts/evidence/review-0019/metadata-preservation.json](../artifacts/evidence/review-0019/metadata-preservation.json)
- [artifacts/evidence/review-0019/metadata-source-0.json](../artifacts/evidence/review-0019/metadata-source-0.json)
- [artifacts/evidence/review-0019/standards-prompt.txt](../artifacts/evidence/review-0019/standards-prompt.txt)
- [artifacts/evidence/review-0019/original-owner-read.json](../artifacts/evidence/review-0019/original-owner-read.json)
- [artifacts/evidence/review-0019/spec-ack.json](../artifacts/evidence/review-0019/spec-ack.json)
- [artifacts/evidence/review-0019/standards-public-resolution.json](../artifacts/evidence/review-0019/standards-public-resolution.json)
- [artifacts/reviews/review-review-0019.md](../artifacts/reviews/review-review-0019.md)
- [artifacts/evidence/review-0019/evidence-index.json](../artifacts/evidence/review-0019/evidence-index.json)

## Resolved and remaining findings

The latest valid review records SUCCESS and no open findings for the exact source below. Earlier failed or cleanup-only attempts remain retained, not erased or promoted to acceptance. No unresolved in-scope acceptance finding remains.

## Latest verdict

**SUCCESS** — [workflows/skill-contract-manifests-37-cloudflare-interchange/events/review-0019.yaml](../events/review-0019.yaml); commit `558a75ea5a5e2e84fe309a1df6644dfc03448b36`; tree `027d59d034f6597db00ff49d6e61abe5dbb8e38d`.

## Merge and publication status

FINISHED via published squash `57d5d9e348c3bb27f4e0ed5640175ddde51447ad` into `origin/master`. Tracker completion commit: `e8df1023056f35c626b5adfe2f72df12ae56a393`. Owned source/candidate workspaces and branches are absent. Process cleanup distinctions and historical startup diagnostics are retained in the final resource audit.

## Scope limits

Only the named owner and its consumed record boundaries are included. Ordinary prose and opaque assets remain exempt. Historical acceptance does not imply an authorised upgrade. No live provider, Cloudflare, npm publication, personal data or media/hardware claim is made by this final verification.

## Supporting receipts and artifacts

- [Terminal finish receipt](../events/finish-complete-0028.yaml)
- [Final goal verification](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/verification.json)
- [Owned-resource audit](../../../workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/artifacts/evidence/final-verification/resource-audit.json)

- [artifacts/evidence/finish-0021/check-01.log](../artifacts/evidence/finish-0021/check-01.log)
- [artifacts/evidence/finish-0021/check-02.log](../artifacts/evidence/finish-0021/check-02.log)
- [artifacts/evidence/finish-0021/check-03.log](../artifacts/evidence/finish-0021/check-03.log)
- [artifacts/evidence/finish-0021/check-04.log](../artifacts/evidence/finish-0021/check-04.log)
- [artifacts/evidence/finish-0021/check-05.log](../artifacts/evidence/finish-0021/check-05.log)
- [artifacts/evidence/finish-0021/check-06.log](../artifacts/evidence/finish-0021/check-06.log)
- [artifacts/evidence/finish-0021/check-07.log](../artifacts/evidence/finish-0021/check-07.log)
- [artifacts/evidence/finish-0021/cleanup-observation.json](../artifacts/evidence/finish-0021/cleanup-observation.json)
- [artifacts/evidence/finish-0021/installed-base-smoke.json](../artifacts/evidence/finish-0021/installed-base-smoke.json)
- [artifacts/evidence/finish-0021/terminal-publication.json](../artifacts/evidence/finish-0021/terminal-publication.json)
