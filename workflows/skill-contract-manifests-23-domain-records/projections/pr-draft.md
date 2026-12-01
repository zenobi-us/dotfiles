---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-23-domain-records
receipt_id: review-complete-0035
source_commit: bc55cb3b76295e450cc0959042882d04b531c7e5
source_tree: fd29cd59a5e3f851032b51f707f6785bc6cff2e0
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

Twelve tests, 302 assertions; all six manifest definitions and three procedures resolve. Both affected plugin versions match marketplace metadata. Actual historical repository navigation read passes. Isolated public operations pass10 scenario assertions/55 commands. Source clean and unchanged.

## Review history

- [review-0005](../artifacts/reviews/review-review-0005.md): FAILURE, historical original source.
- [review-0011](../artifacts/reviews/review-review-0011.md): FAILURE, historical first fix.
- [review-0017](../artifacts/reviews/review-review-0017.md): FAILURE, historical second fix.
- [review-0023](../artifacts/reviews/review-review-0023.md): SUCCESS for7c4f743a.
- [review-0029](../artifacts/reviews/review-review-0029.md): historical SUCCESS for0a8701e27e4126adc406a8432aa477bd6a44ce8e. Standards0 blockers; Spec0 blockers.

## Findings and questions

DOMAIN-STD-001 and DOMAIN-SPEC-001 through DOMAIN-SPEC-004 resolved. No open findings or implementation questions.

## Canonical references and merge status

Consumes implementation-0002, fix-0020, source-approved-0027 and review-0029. Parent completion review-complete-0030 validates typed delivery, artifact checksums and shutdown. Original finish preparation conflict remains in finish-failed-0026. Current source is approved and independently reviewed. Integration, publication, tracker completion and scoped cleanup remain required.

## Current accepted source

Source bc55cb3b76295e450cc0959042882d04b531c7e5, tree fd29cd59a5e3f851032b51f707f6785bc6cff2e0 merges accepted basec228d984. The domain subtree is unchanged; all142 prior and159 accepted-base immutable files remain exact. Tracker/projection views match the accepted base. Additional changed metadata: mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json, version0.1.48; developer0.2.91 and matt-pocock0.1.23 remain consistent. [review-0034](../artifacts/reviews/review-review-0034.md): current SUCCESS, Standards0 blockers, Spec0 blockers. Exact approval source-approved-0032; parent review-complete-0035. All required checks pass, including durable recovered suite12 tests/302 assertions and55 public commands/10 persisted-byte scenarios. Initial unavailable capture is documented; no product failure inferred. All review resources stopped after approved cleanup. Integration/publication remains pending.

## Finished finish-0042

[Terminal receipt](../events/finish-0042.yaml). Reviewed source `bc55cb3b76295e450cc0959042882d04b531c7e5` integrated by squash `d4ab6fdce5aad700747e30fa4b5788aef145e02a` and published to origin/master. All five isolated candidate checks passed; real base navigation read passed. Ticket completed, all six criteria checked, tracker publication `56d510226daff74c591c3292dadf18ed49559cf8` verified on remote. Current source and integration candidate worktrees/branches removed; owned panes/processes closed and shutdown confirmed. Historical original-source worktrees remain preserved as non-prune candidates. No open findings or remaining ticket action. Unrelated user mise.toml edit retained. Full immutable evidence: [checks](../artifacts/evidence/finish-0038/apply-result.json), [cleanup](../artifacts/evidence/finish-0038/cleanup.json), [current review](../artifacts/reviews/review-review-0034.md).
