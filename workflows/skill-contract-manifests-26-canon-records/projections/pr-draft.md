# Adopt contracts in canon source records

## Problem
Canon source and reconciliation records need authoritative contracts and safe consumers.

## Implementation
Added owner source-record and reconciliation contracts, current content validators, read-only historical readers, exclusive creation, citation-resolving conflict checks and shared-safe append-only commentary. Updated examples and guidance. No historical conversion is declared.

Source commit: ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b. Source tree: 04b4ea27a22a022e6e2bfa2dd9790fa4cbc7e9e3.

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
Implementation: owning CLI smoke and 8 regression tests (46 assertions) passed. Parent exercised exclusive creation, refused historical writes with byte preservation and authorised current commentary. Independent review reproduced attribution collisions and mixed identity acceptance despite the passing baseline.

## Review history
- [review-0005](../artifacts/reviews/review-review-0005.md): FAILURE for ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b. Standards S1; Spec SPEC-1 and SPEC-2.
- [Review completion](../events/review-complete-0006.yaml): result/artifacts verified; reviewer and nested processes stopped.

## Resolved findings
None.

## Remaining findings
S1, SPEC-1, SPEC-2. Full findings remain only in the immutable review artifact.

## Latest reviewer verdict
FAILURE. Source must be fixed and independently reviewed again.

## Merge status
Not integrated. Tracker remains claimed.

## Durable references
- [Implementation](../events/implementation-0002.yaml)
- [Implementation completion](../events/start-complete-0003.yaml)
- [Implementation draft](../artifacts/snapshots/pr-draft-implementation-0002.md)
- [Review result](../events/review-0005.yaml)
- [Review runtime evidence](../artifacts/evidence/review-0005/commands.json)
- [Parent smoke evidence](../artifacts/evidence/parent-smoke-0001.json)
