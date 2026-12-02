# Adopt contracts in canon source records

## Problem
Provide authoritative canon source and reconciliation contracts with safe real consumers.

## Implementation
Added owner source-record and reconciliation contracts, current content validators, read-only historical readers, exclusive creation, citation-resolving conflict checks and shared-safe append-only commentary. Updated examples and guidance. No historical conversion is declared.

Fix: Project only declared claim fields into conflict reports; preserve resolved citation and source attribution. Reject obsolete schema identity in the common parser before reader, legacy detection and shared mutation interpretation. Keep stored extensions and authored bytes intact.

Current reviewed source: 394a4d98d2a170db1c884c145d4d8bd8d5362b64; tree 58f29cf94623c4c3902f570a388a2c62f06fceb1.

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
Current source passes 10 tests and 107 assertions. The fresh reviewer exercised 60 owning/public-contract commands and 41 explicit behavioral and preservation checks. Parent confirmed mixed identity refuses read and mutation without byte changes. Integration checks remain required on the combined candidate.

## Review history
- [review-0005](../artifacts/reviews/review-review-0005.md): FAILURE on ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b; findings S1, SPEC-1 and SPEC-2.
- [fix-0008](../events/fix-0008.yaml): resolved all three IDs; new source 394a4d98d2a170db1c884c145d4d8bd8d5362b64.
- [review-0011](../artifacts/reviews/review-review-0011.md): SUCCESS on current source; Standards and Spec report zero findings.

## Resolved findings
S1, SPEC-1 and SPEC-2. Historical full findings remain only in review-review-0005.md.

## Remaining findings
None.

## Latest reviewer verdict
SUCCESS, bound to 394a4d98d2a170db1c884c145d4d8bd8d5362b64.

## Merge status
Not integrated or completed. Parent must validate and publish the current-base candidate, then complete the tracker and clean up.

## Durable references
- [Implementation completion](../events/start-complete-0003.yaml)
- [Fix completion](../events/fix-complete-0009.yaml)
- [Latest review result](../events/review-0011.yaml)
- [Latest review completion](../events/review-complete-0012.yaml)
- [Current implementation draft](../artifacts/snapshots/pr-draft-fix-0008.md)
- [Latest runtime checks](../artifacts/evidence/review-0011/commands.json)
- [Parent post-fix proof](../artifacts/evidence/parent-fix-smoke-0001.json)
