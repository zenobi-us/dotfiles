---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-27-character-records
receipt_id: implementation-0002
source_commit: da268f2e4de6f1e3c54f7a7ccb81049072247465
source_tree: 595e6e1629f7c168efe4980e05dc3435963fb252
---
# Adopt character record contracts

## Ticket and problem

Canonical ticket: [skill-contract-manifests-27-character-records](../../../tracker/tickets/skill-contract-manifests-27-character-records.md).

Reusable character facets had no explicit metadata contract or safe executable persistence boundary. The owner fallback template has stable identity and canon labels. Backstory and dialogue guides define prose rules, not separate structured records.

## Implementation

Declare current character-record/v2 production independently from v1 and v2 acceptance. Recognise only the historical unversioned owner fallback as v1. Insert one identifier through the declared lossless upgrade before an authorised append or explicit upgrade. Preserve every original byte during conversion. Keep local templates and workspace, canon and timeline definitions under their existing owners.

Add owning read, create, append-note and upgrade commands. Use the shared manifest resolver and safe writer. Reject unsupported identities, duplicate or competing identity fields, immutable records, evidence paths, unsafe filesystem targets and malformed requests. Reader output nests extension metadata below authoritative source attribution.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/contracts.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/examples/current.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/examples/historical.md`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/references/character-record-v1.schema.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/references/character-record-v2.schema.json`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/references/upgrade-character-v1-v2.txt`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/owner.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.test.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/writing/skills/fictional/character-designer/scripts/router.ts`

The required commit hooks updated writing plugin metadata to 0.1.4 in both plugin.json and marketplace.json.

## Verification

Source: `da268f2e4de6f1e3c54f7a7ccb81049072247465`, tree `595e6e1629f7c168efe4980e05dc3435963fb252`.

- The complete owner regression suite passed: 5 tests, 53 assertions.
- The isolated real-operation smoke passed: 28 commands, including public manifest validation and both declaration resolutions from a foreign working directory.
- Current create, read and append passed. Historical LF and BOM/CRLF reads preserved bytes; authorised appends converted losslessly. Explicit upgrade and current no-op passed.
- Unsupported, malformed, competing and duplicate identities refused writes. Immutable content, evidence paths, symlinks, hardlinks, invalid UTF-8, invalid requests, historical creation and overwrites refused writes. Stored bytes stayed unchanged.
- Language-server diagnostics were unavailable. All TypeScript language servers failed. Runtime verification passed.

## Review and integration

Parent owns the independent review, fixes and finish. No review verdict exists. No merge, push or tracker change occurred. No findings were resolved or deferred in this implementation phase.

## Open questions

None. Automated narrative updates are append-only notes. Broader story revisions remain authored work; the commands do not rewrite voice, relationships or fate.

## Canonical references

- [Start receipt](../events/start-0001.yaml)
- [Implementation receipt](../events/implementation-0002.yaml)
- [Operation transcript](../artifacts/evidence/implementation-0002/operations.json)
- [Regression log](../artifacts/evidence/implementation-0002/regressions.log)
- [Smoke log](../artifacts/evidence/implementation-0002/smoke.log)
- [Scope and compatibility](../artifacts/evidence/implementation-0002/scope-and-compatibility.json)

