---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-27-character-records
receipt_id: fix-0008
source_commit: 40153d4683f0b5d0987afe93578a43d7d3bab63f
source_tree: ebc4da229fa8a837eb1c0f68bb4dfc3cb9e6e1e7
---
# Preserve character metadata when loading

## Fix

Resolve STD-1 and SPEC-01 from review-0005. The public reader now returns exact frontmatter as metadataYaml instead of a decoded metadata map. YAML-to-JavaScript conversion rounded unsafe integers; JSON serialization removed negative-zero signs. Returning exact YAML preserves all numeric spellings, nested extension data, comments and internal line endings. The body and authoritative contract remain separate.

Stored character-record/v1 and v2 definitions, acceptance, creation, upgrades and append operations remain unchanged. No compatibility shim or historical evidence rewrite was added. Owning tests, guidance and both examples use the new reader representation.

## Changed files

- character-designer/scripts/records.ts: exact metadataYaml reader representation.
- character-designer/scripts/router.ts: reader serialization comment.
- character-designer/scripts/records.test.ts: public CLI regression and consumer migration.
- character-designer/SKILL.md: exact representation and consumer cutover.
- character-designer/examples/current.md and examples/historical.md: numeric extensions.
- Required commit hook: writing/.claude-plugin/plugin.json and bundles/.claude-plugin/marketplace.json.

All owner paths are under mise/conf.d/devtools-agent/bundles/writing/skills/fictional/. No other source owners changed. Parent must recheck shared generated plugin metadata at integration.

## Verification

Committed source 40153d4683f0b5d0987afe93578a43d7d3bab63f, tree ebc4da229fa8a837eb1c0f68bb4dfc3cb9e6e1e7.

- Failing-before public reader regression retained in ../evidence/fix-0008/regression-before.log.
- Passing committed owner suite: six tests, 69 assertions.
- 37 committed actual owner/public CLI operations passed. Current and historical LF/BOM-CRLF fixtures returned exact metadata and body. Create, upgrade and append retained exact expected bytes. Unsupported, competing, duplicate and immutable operations refused writes with byte equality.
- Public manifest validation and both definition resolutions passed from a foreign working directory. Both owning examples read successfully.
- LSP references failed because the workspace has no valid TypeScript installation. Scoped consumer searches were used. No static-type success is claimed.
- All isolated fixtures were removed. No personal or production records were used.

## Review and publication

This is a fix result, not a review or acceptance. Fresh independent review is required. Previous FAILURE evidence remains unchanged. No push, merge, tracker edit, phase completion or review launch occurred. Parent owns workflow commits and publication.

## Open questions

None. Consumers must use metadataYaml and preserve its exact values when parsing it. Broader narrative revisions remain authored work.

## Canonical references

- Ticket: tracker/tickets/skill-contract-manifests-27-character-records.md
- Initiative: tracker/initiatives/skill-contract-manifests/index.md
- [Consumed review](../reviews/review-review-0005.md)
- [Implementation snapshot](pr-draft-implementation-0002.md)
- [Fix authorization](../../events/fix-start-0007.yaml)
- [Fix result](../../events/fix-0008.yaml)
- [Committed operation transcript](../evidence/fix-0008/operations.json)
- [Regression log](../evidence/fix-0008/regressions.log)
- [Scope and limits](../evidence/fix-0008/scope-and-validation.json)
