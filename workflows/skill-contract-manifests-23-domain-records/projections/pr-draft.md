# Domain record contracts

## Ticket and source

Ticket: `tracker/tickets/skill-contract-manifests-23-domain-records.md`.
Initiative: `tracker/initiatives/skill-contract-manifests/index.md`.
Branch: feature/skill-contract-manifests-23-domain-records. Base: master.
Source commit: 0ccc07bb34f5acbddf701f287a26f171324bd014. Source tree: 7366e7b2f8192f52557ee88750d429955a4f69b2.

## Problem

The domain owner had Markdown conventions but no declared record identities, content validator or safe mutation command. The approved owner assessment identifies glossaries, context maps, numbered ADRs and the ADR index. Ordinary term definitions and decision prose remain unversioned within their records.

## Implementation

Declare domain-glossary, domain-navigation and architecture-decision independently. Produce v2 only. Accept their explicitly defined unversioned v1 shapes and tagged v2 records. Keep manifest validation and atomic upgrade persistence in skill-contracts. Domain-modeling owns content validation and the declared lossless conversions.

Add creation, byte-preserving reads, checks, append, ADR status and explicit single/bulk conversion commands. Preserve metadata, comments, links, spelling and decision prose. Reject unsupported identities, unsafe YAML, duplicate glossary terms, malformed requests, unsafe paths, immutable records and symlinks without rewriting source bytes. Creation never overwrites a file. Bulk conversion reports actual partial persistence.

Update the owner guidance, current templates and changelog. Existing consumer evidence: CONTEXT-FORMAT.md, ADR-FORMAT.md, SKILL.md, diagnosing-bugs, codebase-design/DESIGN-IT-TWICE.md and tdd. The command summaries and approved request JSON are operational inputs, not separately persisted interchange formats. YAML and Markdown retain their external owners. No shared owner definition or retired Cyberpunk/Cyberwise skill changed.

## Changed files

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/ADR-FORMAT.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CHANGELOG.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CONTEXT-FORMAT.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/references/upgrades.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.ts`

The repository commit hook updated the two plugin version fields from 0.1.18 to 0.1.19. All implementation logic, definitions, tests and guidance remain under the named owner.

## Validation

- Regression suite: 5 tests passed, 111 assertions, zero failures. [Full regression log](../artifacts/evidence/regression-implementation-0002.log).
- Public manifest validation and resolution: all six accepted/produced declarations and all upgrade procedures resolved from /tmp. [Full manifest log](../artifacts/evidence/manifest-implementation-0002.log).
- Actual owning-command smoke: read existing glossary, map, ADR index and numbered ADR; create and check current records; append a term; change ADR status; reject an unsupported status; verify source and rejection byte equality. [Full owning-command log](../artifacts/evidence/owning-smoke-implementation-0002.log).
- The regression suite also verifies historical/current reads, exclusive creation, automatic lossless status conversion, explicit upgrades, bulk partial results, unsafe YAML, unknown identities, malformed requests, immutable paths and symlink rejection.

All final checks ran against source commit 0ccc07bb34f5acbddf701f287a26f171324bd014 and tree 7366e7b2f8192f52557ee88750d429955a4f69b2. The logs retain exact argv, cwd and exit codes. No independent review was launched. No agent-compliance claim is made from command tests.

## Review and merge status

Review history: none. Latest reviewer verdict: none. Resolved findings: none. Remaining findings: none recorded; parent review is pending. No push, merge, finish or ticket completion occurred.

## References and open questions

Consumed: tracker/tickets/skill-contract-manifests-23-domain-records.md; tracker/initiatives/skill-contract-manifests/index.md; workflows/skill-contract-manifests-23-domain-records/events/start-0001.yaml; workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json.

Produced: [implementation-0002](../events/implementation-0002.yaml), the [immutable PR draft snapshot](../artifacts/snapshots/pr-draft-implementation-0002.md), checksum-bound validation logs and generated workflow projections.

Open questions: none. Parent must validate the receipt, artifacts and exact source before the next phase.

Supporting start receipt: [start-0001](../events/start-0001.yaml).



## Review review-0005

Verdict: **FAILURE** for source `0ccc07bb34f5acbddf701f287a26f171324bd014`. Standards: one blocking P2; Spec: two blocking P2 findings. See the [immutable review](../artifacts/reviews/review-review-0005.md), [result receipt](../events/review-0005.yaml), [parent completion](../events/review-complete-0006.yaml), and [validation evidence](../artifacts/evidence/review-0005-validation.json).

Existing suite: five tests, 111 assertions passed. Public manifest validation and parent ADR smoke passed. Real CLI fixtures expose blocking defects. No source changes, fixes, merge or push. Reviewer and axis tabs closed; process shutdown confirmed after approved scoped cleanup. Next action: fix the current recorded findings.


## Fix fix-0008 — current source

This section supersedes earlier current-status statements and preserves their history. [Fix result](../events/fix-0008.yaml), [immutable snapshot](../artifacts/snapshots/pr-draft-fix-0008.md), [consumed review](../artifacts/reviews/review-review-0005.md), [parent authorisation](../events/fix-start-0007.yaml).

Source: 3c8dd6be14e0b1d0a99ec197cea0fc699a739b40; tree: 4308990e17ca1b72d9b5d8f0152a262a82216174. State: FIXED. Latest review verdict for this source: null. Review history remains review-0005 FAILURE for the prior source; fresh review is required.

Resolved: DOMAIN-STD-001 scalar boundaries; DOMAIN-SPEC-001 existing-definition corrections; DOMAIN-SPEC-002 canonical labels inside Language. All retain NO ADR. Unresolved findings and open questions: none.

Changed files:
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/CONTEXT-FORMAT.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/SKILL.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/references/contracts.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/owner.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.test.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/domain-modeling/scripts/records.ts

The two plugin metadata changes are hook-only 0.1.19 → 0.1.20 increments. Product changes stay inside domain-modeling.

Verification: 8 tests, 201 assertions passed; public manifest validation passed; independent public smoke passed 14 commands. Rejections and unrelated authored content remained byte-identical. The initial standalone fixture-encoding failure and expected before-fix regression failures remain in immutable logs. See [focused suite](../artifacts/evidence/fix-0008/focused-final.json), [manifest](../artifacts/evidence/fix-0008/manifest-final.json), [smoke](../artifacts/evidence/fix-0008/owning-smoke-corrected-final.json), and the snapshot for complete evidence links.

No review launch, merge, rebase, push or ticket completion occurred. All command processes were awaited; no services or child agents were launched. Parent completion and terminal closure remain with the parent.


## Parent validation fix-complete-0009

Verified [fix-0008](../events/fix-0008.yaml) and [completion](../events/fix-complete-0009.yaml) for source `3c8dd6be14e0b1d0a99ec197cea0fc699a739b40`. All three finding IDs resolved; prior review retained as historical. [Independent parent smoke](../artifacts/evidence/parent-fix-smoke-0009.json) exercised correction, inline emphasis validation and block-scalar status preservation. Fixer tab closed and process shutdown confirmed. A fresh review is required; no current SUCCESS verdict, merge or push.


## Review review-0011

Verdict: **FAILURE** for source `3c8dd6be14e0b1d0a99ec197cea0fc699a739b40`. Standards: zero blockers. Spec: one P2, DOMAIN-SPEC-003. Prior DOMAIN-STD-001, DOMAIN-SPEC-001 and DOMAIN-SPEC-002 are resolved. See the [immutable review](../artifacts/reviews/review-review-0011.md), [result](../events/review-0011.yaml), [completion](../events/review-complete-0012.yaml) and [validation](../artifacts/evidence/review-0011-validation.json).

Eight tests/201 assertions and public manifest validation passed; isolated CLI fixtures exposed the new append boundary defect. Source unchanged. Reviewer and axis panes closed; shutdown confirmed. Next action: fix current recorded finding. No merge or push.
