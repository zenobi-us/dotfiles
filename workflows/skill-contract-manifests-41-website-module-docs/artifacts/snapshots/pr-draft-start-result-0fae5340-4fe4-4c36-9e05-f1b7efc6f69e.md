---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-41-website-module-docs
receipt_id: start-result-0fae5340-4fe4-4c36-9e05-f1b7efc6f69e
source_commit: d872fa39b055094f2775d4203b5dd251b45fe0fc
source_tree: 64adbea76f57c7594c3cb5d533a7f4fdb8c2c14a
---

# Declare the website module input contract

The coverage inventory needs to distinguish the website reader from skills that only guide authors. The website accepts website-module-docs/v1. Authors keep their docs.json files unversioned. No rendering, installer, reader, or authored manifest changes are required.

## Implementation

- docs/website/contracts.json declares input support only, without upgrades.
- docs/website/module-docs-contract.md distinguishes this input from page metadata, documents owner roles and containment, and gives the reproduction command for coverage ticket 18.
- docs/website/src/lib/module-files.test.ts checks the real assets-fonts module and a stamped copy against the website reader.

## Validation at d872fa39b055094f2775d4203b5dd251b45fe0fc

The public validate command reported one accepted contract, no outputs and no upgrades. The public resolve command returned file:src/lib/module-files.ts; the returned path and bytes matched the website reader. All three reader tests passed, including byte-preserving acceptance and rejection, source traversal and symlink containment, and canonical link resolution. The authored manifest retained SHA-256 0ad0d3ab4a82289eab00c60f971c35a8bcf6db7d25d2a00077ad1e2e80d6ae67. Scoped formatting and lint passed.

## History and state

Attempt 1 retained the implementation. Its local review led to a clarification about unique document paths. Parent closure start-complete-0003 rejected the result because its checks lacked command and source identity. Attempt 2 ran the checks again on the unchanged commit. No new source commit. No formal review, verdict, merge or push. No open questions or remaining local findings.

## Records (repository-relative)

- Ticket: tracker/tickets/skill-contract-manifests-41-website-module-docs.md
- Prior draft: workflows/skill-contract-manifests-41-website-module-docs/artifacts/snapshots/pr-draft-start-result-6932eff1-3f84-4025-b9fe-8f55f0b8c637.md
- Prior closure: workflows/skill-contract-manifests-41-website-module-docs/events/start-complete-0003.yaml
- Assigned start: workflows/skill-contract-manifests-41-website-module-docs/events/start-0004.yaml
- Implementation result: workflows/skill-contract-manifests-41-website-module-docs/events/start-result-0fae5340-4fe4-4c36-9e05-f1b7efc6f69e.yaml
- Complete command records and output: workflows/skill-contract-manifests-41-website-module-docs/artifacts/evidence/0fae5340-4fe4-4c36-9e05-f1b7efc6f69e/validation.log

