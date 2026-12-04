# Adopt contracts in canon source records

## Problem
Provide authoritative source/reconciliation contracts and safe canon consumers.

## Implementation
Added owner source-record and reconciliation contracts, current content validators, read-only historical readers, exclusive creation, citation-resolving conflict checks and shared-safe append-only commentary. Updated examples and guidance. No historical conversion is declared.

Fix: Project only declared claim fields into conflict reports; preserve resolved citation and source attribution. Reject obsolete schema identity in the common parser before reader, legacy detection and shared mutation interpretation. Keep stored extensions and authored bytes intact.

Reviewed source: 394a4d98d2a170db1c884c145d4d8bd8d5362b64; tree 58f29cf94623c4c3902f570a388a2c62f06fceb1.

## Changed files
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/SKILL.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/contracts.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/examples/current-conflict.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/examples/current-source.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/examples/historical-conflict.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/examples/historical-source.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/examples/other-source.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/references/canon-reconciliation-v1.schema.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/references/canon-reconciliation-v2.schema.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/references/canon-source-record-v1.schema.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/references/canon-source-record-v2.schema.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/references/contracts.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/owner.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.test.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/router.ts

## Validation
Source: 10 tests and 107 assertions pass; the fresh review exercised 60 real commands and 41 behavioral/preservation checks. The exact integrated commit passed pre-merge hooks, the owning regression suite and the actual conflict-check command. Full integration output is retained in artifacts/evidence/integration-apply-finish-0013.json and the three integration-check logs.

## Review history
- [review-0005](../artifacts/reviews/review-review-0005.md): FAILURE on ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b; S1, SPEC-1, SPEC-2.
- [fix-0008](../events/fix-0008.yaml): resolved all finding IDs.
- [review-0011](../artifacts/reviews/review-review-0011.md): SUCCESS on 394a4d98d2a170db1c884c145d4d8bd8d5362b64; zero findings in both axes.

## Resolved findings
S1, SPEC-1 and SPEC-2. Original findings remain in their immutable artifact.

## Remaining findings
None.

## Latest reviewer verdict
SUCCESS on the exact integrated source.

## Merge status
FINISHED. Squash 8339c81c3aa15d77279cc1c5dc83fd7d6f45a77d, tree ce9b39073885f149ed04b071a772db3a911407ea, published on origin/master. Tracker completion commit 69dcd1c2871b6694b6d669d0b58317e9d9a92693 is published and descendant of the integration. Named source and candidate branches/worktrees are removed; no owned app spaces remain.

## Durable references
- [Implementation result](../events/implementation-0002.yaml)
- [Fix result](../events/fix-0008.yaml)
- [Latest review result](../events/review-0011.yaml)
- [Prepared plan](../artifacts/snapshots/integration-plan-finish-0013.json)
- [Integration and publication](../events/finish-pushed-0016.yaml)
- [Tracker completion](../events/finish-ticket-completed-0017.yaml)
- [Cleanup proof](../artifacts/evidence/cleanup-observation-finish-0013.json)
- [Terminal finish](../events/finish-finished-0019.yaml)
- [Parent completion](../events/finish-complete-0020.yaml)
