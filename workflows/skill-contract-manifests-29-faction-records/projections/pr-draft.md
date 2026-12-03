# Faction record implementation

## Ticket and source

- Ticket: tracker/tickets/skill-contract-manifests-29-faction-records.md
- Source commit: aa1735fa895a3ea123ce3b40ea74fda999c7ca35
- Source tree: b79b373bf77305a8b88b18e2ffbe101e39536b4a
- Parent: [start-0001](../events/start-0001.yaml)
- Result: implementation-0002; independent implementation only.

## Problem

Faction fallback metadata lacked explicit identity and executable read/write compatibility. Independently consumed faction facts include status, agendas, resources, directed relationships, time conditions and source references. Ordinary prose requires no structural version.

## Implementation

Produce faction-record/v2. Accept the exact historical unversioned fallback as faction-record/v1 and current v2. The sole declared conversion inserts one identity line. No invented historical structured format, common shared facet schema, external format conversion, or retired skill was introduced.

Create validates and exclusively writes current bytes. Read returns exact metadataYaml and body under validated source attribution. Append-note accepts only approved appended text and upgrades supported mutable historical input first. Explicit single and shared bulk upgrades use the owning adapter and shared persistence. Unknown/conflicting identities, unsupported templates and unsafe requests refuse before persistence. Original YAML, prose, source notes, numeric lexemes and unrelated metadata remain preserved.

## Changed files

- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/SKILL.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/contracts.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/examples/append-note.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/examples/current.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/examples/historical.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/faction-record-v1.schema.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/faction-record-v2.schema.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/records.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/references/upgrade-faction-v1-v2.txt
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/owner.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/records.test.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/records.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/faction-designer/scripts/router.ts
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json

The required commit hook advanced writing to 0.1.8. Only the two listed plugin/marketplace paths changed outside the faction owner.

## Verification

Public manifest validate and both resolve operations passed. Four command-level regressions passed with 84 assertions. Actual smoke commands exercised current/historical reads, current creation, current/historical authorised append-note, explicit upgrade, current no-op upgrade, unsupported/conflicting/malformed/local-template/immutable refusals, unsafe request refusal, and partial bulk conversion. Persisted bytes were compared after operations. Refused writes retained exact hashes. Temporary fixture directory was removed. No service was started.

[Source-bound argv, cwd, exits, stdout/stderr and byte-preservation assertions](../artifacts/evidence/implementation-0002/operations.json).

## Consumer evidence

Approved owner-request-12 names faction-designer Facet Storage, Faction Design Model and social-status-and-agenda.md. Current owner guidance confirms only fallback frontmatter structure. World-builder links faction depth rather than duplicating it. Character-designer links members. Continuity-keeper reads identities and directed/time-bound public/private relationships. Narrative-session-recorder carries approved session consequences into linked facets. The new record guidance retains those meanings without imposing schemas on narrative agendas or social status.

## Review and merge status

No review performed. Latest reviewer verdict: none. Resolved findings: none. Remaining review findings: not assessed. No merge or push. Parent owns later review, fixes, workflow commit and finish.

## Open questions and limits

No implementation blocker. Repository-specific templates remain with their owners. The command does not replace existing facts; use the repository-authorised workflow for those edits. No personal data, production service or historical evidence was mutated.
