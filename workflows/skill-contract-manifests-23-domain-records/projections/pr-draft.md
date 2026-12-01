---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-23-domain-records
receipt_id: review-complete-0030
source_commit: 0a8701e27e4126adc406a8432aa477bd6a44ce8e
source_tree: 93ba8312db2591ddd21c76d014b8a1123eff6b54
---
# Domain record contracts

## Summary and problem

Adopt independently declared glossary, navigation and ADR record contracts without versioning ordinary prose. Canonical ticket: tracker/tickets/skill-contract-manifests-23-domain-records.md.

## Implementation

Public owning creation, reading, checking, correction, append, status and lossless upgrade operations preserve authored terms, decisions, metadata, comments and links. Reject unsupported or unsafe changes without persistence. Resolution source merges the accepted base, preserves original reviewed domain code byte-for-byte and resolves shared plugin metadata consistently. Original source 7c4f743a remains preserved.

## Changed files

Within mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling:

- ADR-FORMAT.md
- CHANGELOG.md
- CONTEXT-FORMAT.md
- SKILL.md
- contracts.json
- references/contracts.md
- references/upgrades.md
- scripts/owner.ts
- scripts/records.test.ts
- scripts/records.ts

Shared metadata: bundles/.claude-plugin/marketplace.json, bundles/matt-pocock/.claude-plugin/plugin.json and bundles/developer/.claude-plugin/plugin.json under mise/conf.d/devtools-agent.

## Validation

Twelve tests, 302 assertions; all six manifest definitions and three procedures resolve. Both affected plugin versions match marketplace metadata. Actual historical repository navigation read passes. Isolated public operations pass16 scenario assertions/42 commands. Source clean and unchanged.

## Review history

- [review-0005](../artifacts/reviews/review-review-0005.md): FAILURE, historical original source.
- [review-0011](../artifacts/reviews/review-review-0011.md): FAILURE, historical first fix.
- [review-0017](../artifacts/reviews/review-review-0017.md): FAILURE, historical second fix.
- [review-0023](../artifacts/reviews/review-review-0023.md): SUCCESS for7c4f743a.
- [review-0029](../artifacts/reviews/review-review-0029.md): current SUCCESS for0a8701e27e4126adc406a8432aa477bd6a44ce8e. Standards0 blockers; Spec0 blockers.

## Findings and questions

DOMAIN-STD-001 and DOMAIN-SPEC-001 through DOMAIN-SPEC-004 resolved. No open findings or implementation questions.

## Canonical references and merge status

Consumes implementation-0002, fix-0020, source-approved-0027 and review-0029. Parent completion review-complete-0030 validates typed delivery, artifact checksums and shutdown. Original finish preparation conflict remains in finish-failed-0026. Current source is approved and independently reviewed. Integration, publication, tracker completion and scoped cleanup remain required.
