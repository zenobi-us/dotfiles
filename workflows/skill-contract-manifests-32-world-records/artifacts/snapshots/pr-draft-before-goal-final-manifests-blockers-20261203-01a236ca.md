---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-32-world-records
receipt_id: implementation-0002
source_commit: 49ac8283dcd273f2e52e2cb72b3f8cf7179840ee
source_tree: f600be930e082f3e3c37f29794ab7585d4fe71cf
---

# Adopt contracts in world records

## Summary

World-builder independently produces and accepts the existing `narrative-facet/v1` contract. It references the authoritative narrative-repo-setup definition. A package is a linked set of facet files, not a new wire format. Ordinary lore prose and opaque assets remain exempt.

Real commands create current world facets, read current and documented historical facets, and append authorised consequences without replacing existing lore. Creation validates all package inputs and destinations before writing. Historical records remain read-only; no conversion is declared.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/world-builder/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/world-builder/contracts.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/world-builder/examples/current-place.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/world-builder/examples/historical-place.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/world-builder/scripts/owner.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/world-builder/scripts/records.test.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/world-builder/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/world-builder/scripts/router.ts`

The two `.claude-plugin` paths changed through the required bundle metadata commit hook. No tracker, runtime preferences, or out-of-scope narrative owner changed.

## Verification

The unchanged workspace setup/reopen consumer recognised all six created types: place, faction placeholder, technology, history, term, and event. A documented historical facet also reopened without conversion. Nine CLI and workspace regression tests passed with 126 assertions.

Actual commands exercised current reads, multi-facet creation, additive changes, manifest validation and resolution, and no-change upgrade preflight. Rejected cases include unknown/null/duplicate/reserved identities, type/ID mismatch, malformed frontmatter and UTF-8, immutable records, symlinks, hard links, historical writes, malformed new Unicode, and invalid later package inputs or destinations. Persisted bytes preserve BOM, CRLF, comments, unsafe integer and signed-zero lexemes, unknown metadata, relationships, source references, institutions, conflicts, and authored lore. Valid supplementary Unicode survives.

Full argv, cwd, exit status, stdout, stderr, byte comparisons, persisted snapshots, source hashes, and post-commit smoke checks are in `../evidence/implementation-0002/`. Two initial test commands failed dependency resolution; the final CLI-based tests pass.

## Compatibility and storage

Use project narrative-domain paths. Default storage is `world/places`, `world/factions`, `world/technology`, `world/history`, `world/terms`, and `timeline`. Source attribution and identity remain separate from extension metadata. No shared definition is copied. No new external format or identity is invented.

Package preflight is not rollback infrastructure. A runtime I/O failure can leave earlier creations persisted. Search existing workspace IDs and review story meaning before creation.

## Canonical references

- Ticket: `tracker/tickets/skill-contract-manifests-32-world-records.md`.
- Specification: `tracker/initiatives/skill-contract-manifests/index.md`.
- Consumed owner evidence: owner-request-15 in `workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json`, originating request 28.
- Shared contract: `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/narrative-repo-setup/references/narrative-facet-v1.schema.json`.
- Produced evidence: `workflows/skill-contract-manifests-32-world-records/artifacts/evidence/implementation-0002/summary.json`.

## Open questions and handoff

No domain questions remain. Parent owns independent review, mutable workflow views, tracker, merge, push, and finish. The LSP mux service is stopped. The child agent and registered broker remain pending normal parent closure. No raw process signal was sent.

## Latest accepted source review

SUCCESS. [Independent review](../artifacts/reviews/review-review-0005.md); [parent completion](../events/review-complete-0006.yaml). Both fresh axes assessed all six original criteria.

## Latest finished state

FINISHED. Integration `7d74e5d563613099a0ac0cb7dc7c1e4548500db8` and tracker completion `3f726700630e3916429811ebee147a0d7a10f567` are published on origin/master. Five candidate-bound checks passed. [Terminal completion](../events/finish-complete-0014.yaml). Named source/candidate branches and workspaces removed; all four allocated runs stopped. Worktrunk hooks were skipped to avoid a global port-kill hook; no force or raw signal. All ten unrelated user files preserved. The documented configured executable passed in the integrated base checkout.
