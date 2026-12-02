# Implementation log

## implementation-0002
Source commit: ea1bf1cb80b20d16ddaa1cb9b59798aefac1983b. Source tree: 04b4ea27a22a022e6e2bfa2dd9790fa4cbc7e9e3.

[Implementation receipt](../events/implementation-0002.yaml) follows [start-0001](../events/start-0001.yaml).

Delivered owner contracts, validators, historical readers, exclusive creation, conflict checking and safe commentary append. The existing commit hook also updated writing bundle metadata.

### Changed files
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

### Validation
All 25 CLI operations met their expected outcomes. Eight behavioral tests passed with 46 assertions. Source was clean.

- [Command and source identities](../artifacts/evidence/implementation-0002/validation.json)
- [Full CLI transcript](../artifacts/evidence/implementation-0002/cli-transcript.json)
- [Full test log](../artifacts/evidence/implementation-0002/tests.log)
- [Draft snapshot](../artifacts/snapshots/pr-draft-implementation-0002.md)

### Unresolved questions
None. Parent review and integration are pending. No review or fix has run.

## Independent review review-0005

[Immutable review](../artifacts/reviews/review-review-0005.md): FAILURE for the implementation source; S1, SPEC-1 and SPEC-2.

## Fix fix-0008

Source commit: 394a4d98d2a170db1c884c145d4d8bd8d5362b64. Source tree: 58f29cf94623c4c3902f570a388a2c62f06fceb1.

Resolved S1 and SPEC-1 by projecting declared claim fields. Resolved SPEC-2 by rejecting the obsolete schema field in the parser used by readers, detection and the shared owner adapter. Stored extensions and authored text remain unchanged.

### Changed files
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/writing/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/references/contracts.md
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.test.ts
- mise/conf.d/devtools-agent/bundles/writing/skills/fictional/canon-steward/scripts/records.ts

### Validation
Both new regressions failed before the fix. The committed source passes 10 tests with 107 assertions. Thirty source-bound commands exercise current creation, authorised commentary, conflict attribution, historical readers, mixed and malformed identities, the direct shared upgrade adapter and all public contract declarations. Refused mutations preserve bytes. Isolated fixtures were removed.

- [Validation metadata](../artifacts/evidence/fix-0008/validation.json)
- [Full commands and logs](../artifacts/evidence/fix-0008/commands.json)
- [Failing-before regression log](../artifacts/evidence/fix-0008/red.log)
- [Byte checks](../artifacts/evidence/fix-0008/byte-checks.json)
- [Hook metadata](../artifacts/evidence/fix-0008/hook-metadata.log)
- [Consumed review](../events/review-0005.yaml)
- [Fix authorization](../events/fix-start-0007.yaml)
- [Fix result](../events/fix-0008.yaml)

### Open questions
None. Fresh independent review is required. No merge, push or tracker completion was performed.
