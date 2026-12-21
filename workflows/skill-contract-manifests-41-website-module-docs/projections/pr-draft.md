---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-41-website-module-docs
receipt_id: start-result-6932eff1-3f84-4025-b9fe-8f55f0b8c637
source_commit: d872fa39b055094f2775d4203b5dd251b45fe0fc
source_tree: 64adbea76f57c7594c3cb5d533a7f4fdb8c2c14a
---

# Declare the website module input contract

The website accepts website-module-docs/v1. The contract points directly to the existing schema and filesystem reader. Authors keep writing unversioned files. No installed skill parses or emits them. No reader, renderer, authored module, or installer changed.

## Changed files

- docs/website/contracts.json: declare input support only.
- docs/website/module-docs-contract.md: record owner roles, compatibility, collection constraints and a reproducible CLI example for coverage ticket 18.
- docs/website/src/lib/module-files.test.ts: read an existing module and reject a stamped copy without changing either input.

## Validation

The public resolver returned bytes identical to module-files.ts. All three reader tests passed. The authored assets-fonts manifest kept its original SHA-256. The formatter and linter passed. See workflows/skill-contract-manifests-41-website-module-docs/artifacts/evidence/6932eff1-3f84-4025-b9fe-8f55f0b8c637/final-checks.log.

The local Standards reviewer requested one clarification about unique document paths. The final source includes it. The Spec reviewer found no gaps. See workflows/skill-contract-manifests-41-website-module-docs/artifacts/evidence/6932eff1-3f84-4025-b9fe-8f55f0b8c637/local-review.json. Open questions: none.

## References

- Ticket: tracker/tickets/skill-contract-manifests-41-website-module-docs.md
- Start: workflows/skill-contract-manifests-41-website-module-docs/events/start-0001.yaml
- Implementation result: workflows/skill-contract-manifests-41-website-module-docs/events/start-result-6932eff1-3f84-4025-b9fe-8f55f0b8c637.yaml
- Coverage handoff: docs/website/module-docs-contract.md at d872fa39b055094f2775d4203b5dd251b45fe0fc

