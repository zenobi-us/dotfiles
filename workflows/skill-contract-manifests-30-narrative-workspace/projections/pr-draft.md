# Narrative workspace implementation

Ticket: skill-contract-manifests-30-narrative-workspace

## Source

Commit: 37f3d4cfa9967ac4dc144579e7a6379d59256abc

Tree: 4844d77cd0b3c48ed91786e199b4520bcbd63495

## Delivered behaviour

Setup validates all existing facet inputs before creating missing anchors. Reopen is read-only. Both operations preserve authored domain/workflow documents and existing facet bytes. Unknown identities, conflicting reserved fields, malformed metadata, and unsafe conversion requests fail without writes. Layout overrides preserve existing equivalent locations.

The common narrative-facet/v1 definition covers type-based frontmatter. Character and faction inputs resolve to their specialist owners. Setup produces prose anchors, not versioned domain records; produces remains empty. No conversion is declared or performed.

## Verification

The committed owning commands passed 19 manual/public-contract scenarios and seven file/directory preservation comparisons. The committed regression file passed four tests and 37 assertions. Before commit, the full narrative suite passed 28 tests and 411 assertions. Checks include exact source-bound argv, cwd, exit codes, stdout, stderr, and before/after file hashes.

Evidence: workflows/skill-contract-manifests-30-narrative-workspace/artifacts/evidence/implementation-0002/checks.json

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/SKILL.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/contracts.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/examples/layout.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/references/narrative-facet-v1.schema.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.test.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/scripts/router.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/CONTEXT.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/narrative-domain.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/templates/narrative-workflow.md

The commit hook updated writing bundle versions from 0.1.9 to 0.1.10 in the two .claude-plugin files listed above. No tracker or runtime preferences changed.

## Scope and limits

Existing instruction pointers and authored anchor prose require manual review. Setup preserves them rather than merging content. Custom layouts require review of newly generated prose. No historical workspace migration is supported. Ordinary prose and opaque assets remain exempt.

## Cleanup

Removed the isolated manual fixture. Stopped phase-owned omp.lsp.mux through its scoped owner command. Did not signal the broker. Source is clean. No pending cleanup or unresolved questions.


## Current review status

FAILURE for `37f3d4cfa9967ac4dc144579e7a6379d59256abc`. Blocking finding IDs: STD-01, SPEC-1, SPEC-2. [Immutable independent review](../artifacts/reviews/review-review-0005.md); [completed parent handoff](../events/review-complete-0006.yaml). No integration is authorised until a fresh fix and independent review complete. Earlier implementation claims remain draft history.
