---
title: Release metadata implementation PR draft
type: Concept
---

# Adopt release metadata contracts

## Change

The resolver emits publish-metadata/v1. The owner accepts this format and the original seven-field unversioned format read-only. No upgrades are declared. Source-path tags, latest/next policy, first-parent distance, and run-attempt semantics remain unchanged. Channel and SHA remain native workflow values.

The new export-publish-metadata operation validates the complete record before emitting native GitHub environment lines. npm-publish requires PUBLISH_METADATA and validates before changing package bytes or invoking npm. Source metadata overrides PUBLISH_VERSION. The Pages deployer remains unchanged.

## Verification

The real Moon deployment:test task passed in a disposable workspace. Seven Bats cases passed. The separate owning smoke used current output and output from the original producer at 32f03b1de98d9a5de018ab21106e22fbc6395c65. It exercised npm consumption with a network-free executable. Unsupported identities, conflicting identity fields, malformed records, and unsafe text refused before package writes or extra publication calls. Saved metadata and refused package bytes remained equal.

Public manifest validate and resolve passed for both declarations. Evidence records exact commands, working directories, exit codes, and source commit/tree. No production publication, deployment, tag push, or remote write occurred.

## Compatibility

Callers must save resolver JSON to an absolute PUBLISH_METADATA path before invoking npm-publish. The workflow plan remains a proposal; its component field and Moon-ID tag policy are not the delivered contract. Unknown authored extensions are not rewritten. Historical acceptance does not authorize conversion.

## Source

Commit: b213c49773e23721b4971704939953243688b7c4

The required commit hook set the developer bundle to 0.2.96. It changed mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json and mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json.

## Handoff

Parent owns review, fixes, tracker state, workflow projections, merge, and publication. This implementation does not write latest-status.md or latest-status.yaml. No unresolved implementation questions remain. The parent must wait for the recorded child and broker process identities to exit naturally.



Parent accepted exact-source review SUCCESS; receipt `review-complete-0006`. No real publication or deployment was exercised. Finish remains required.


FINISHED. Published integration `369f57d32a2ffa108b1fe694a0f8a9f38ee0aa70`; canonical ticket completed. Terminal proof: `events/finish-complete-0014.yaml`. Named owned cleanup and installed-base safe producer/consumer smoke passed.
