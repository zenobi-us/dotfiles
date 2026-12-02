---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-26-canon-records
receipt_id: implementation-0002
source_commit: ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b
source_tree: 04b4ea27a22a022e6e2bfa2dd9790fa4cbc7e9e3
---

# Adopt contracts in canon source records

## Problem
The source and reconciliation templates had no versioned reader or content validator. Prose claims could not be converted without a decision.

## Implementation
Source commit: ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b. Source tree: 04b4ea27a22a022e6e2bfa2dd9790fa4cbc7e9e3.

The owner produces v2 source records and reconciliation notes. Both exact unversioned v1 templates remain read-only inputs. Current claims keep citations, canon layers, uncertainty, era, interpretation kind and affected facets. Conflict checks resolve both claims without ranking sources.

The append-note operation uses the shared safe writer and retains all original bytes as a prefix. Historical, unknown, relabelled and immutable records reject mutation. No upgrade is declared. Source creation is exclusive. Ordinary commentary and external sources remain exempt.

The existing commit hook bumped the writing bundle version from 0.1.1 to 0.1.2 in plugin.json and marketplace.json. Coordinate these shared metadata changes during integration.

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
- Public validate and resolve succeeded for every produced and accepted contract.
- The owning CLI smoke exercised 25 commands from an isolated caller directory. It checked current creation, reads, conflict checking, authorised commentary, both historical readers, rejected conversion and mixed bulk outcomes. Persisted field and byte comparisons passed.
- Eight consumer tests passed with 46 assertions.
- The committed source worktree was clean.

## Review history
No independent review has run. The parent coordinator owns review, fixes and finish.

## Resolved findings
None. This is the implementation phase.

## Remaining findings
Independent review is pending. No implementation finding is known.

## Latest reviewer verdict
Not reviewed.

## Merge status
Not merged or pushed. This phase did not change tracker state.

## Open questions
None. Historical conversion is intentionally unsupported.

## Durable references
- [Start receipt](../../events/start-0001.yaml)
- [Implementation receipt](../../events/implementation-0002.yaml)
- [Consumer evidence](../evidence/implementation-0002/consumer-boundaries.json)
- [Validation commands](../evidence/implementation-0002/validation.json)
- [CLI transcript](../evidence/implementation-0002/cli-transcript.json)
- [Smoke harness](../evidence/implementation-0002/smoke.ts)
- [Test log](../evidence/implementation-0002/tests.log)
- [Clean source log](../evidence/implementation-0002/clean.log)
- [Shared metadata changes](../evidence/implementation-0002/hook-metadata.json)
- Goal dispatch: workflows/goal-tickets-2d90ff8bddd436a5505503d64d9e083a32340c16ecc62ec326c6c9b51c8909e7/events/dispatch-reserved-0002.yaml
