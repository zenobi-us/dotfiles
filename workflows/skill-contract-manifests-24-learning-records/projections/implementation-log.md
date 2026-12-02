# Implementation log

## implementation-0002

Parent: [start-0001](../events/start-0001.yaml).
Result: [implementation-0002](../events/implementation-0002.yaml).
Source: `4f5f8715a45208905dd069bb92f5576acecd6b89`, tree `9e1e5de276a44ff6c988dfa3c1072cc162ef8071`.

Teach now owns versioned creation, read-only resume, authorized mutation, and declared shared upgrades for four record families.
The final source has two passing owning regressions, a passing scoped typecheck, and 78 passing public/owning smoke scenarios. Refusal digests and outside-caller checks also passed.
Changed files and complete validation history are in the [immutable draft](../artifacts/snapshots/pr-draft-implementation-0002.md). Full logs remain under `artifacts/evidence/implementation-0002`.

## Unresolved questions

None. Independent review, merge, publication, ticket completion, and pane closure remain parent operations. No smoke service was started. All finite smoke commands were awaited and temporary workspaces were removed.

## Review attempt 1

Verdict: FAILURE. Reviewed source: `4f5f8715a45208905dd069bb92f5576acecd6b89`. Open findings: `STD-01`, `SPEC-01`.

[Immutable review](../artifacts/reviews/review-review-0005.md). [Review result](../events/review-0005.yaml). [Parent completion](../events/review-complete-0006.yaml).

At review completion, source remained unchanged and a fix was required. No merge or push occurred.


## fix-0008

Parent: [fix-start-0007](../events/fix-start-0007.yaml). Result: [fix-0008](../events/fix-0008.yaml). Consumed review: [review-0005](../events/review-0005.yaml). Full findings remain in the [immutable review](../artifacts/reviews/review-review-0005.md).

Source: `18abf6d247f6919195120af440d0bc5c8c5a9606`, tree `d6e4274996be5aa1b1c26e1e318b7e259a5140e7`. Source changed and prior FAILURE is stale; no reviewer verdict covers the new source. A fresh review is required.

Resolved STD-01 through workspace-relative selection before shared writes. Resolved SPEC-01 through structural rather than title-word detection. Four owning regressions, public manifest validation, and focused real owning CLI scenarios passed at the new source. Nested records and read-only history retained exact bytes; title conversion retained authored bytes and metadata.

Changed paths:
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/CHANGELOG.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/LEARNING-RECORD-FORMAT.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/WORKSPACE-CONTRACTS.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/contracts/records.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/records.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts`

[Immutable fix draft](../artifacts/snapshots/pr-draft-fix-0008.md), [test log](../artifacts/evidence/fix-0008/workspace-tests.log), [manifest log](../artifacts/evidence/fix-0008/manifest-validation.log), [owning smoke and byte checks](../artifacts/evidence/fix-0008/owning-smoke.log). Required hooks advanced only matt-pocock version entries from 0.1.26 to 0.1.28.

Open questions: none for selected fixes. No merge, push, ticket completion, claim change, rebase, or new review ran. No service was started. Parent validation, acknowledgement, child closure, and fix phase completion remain pending.

## Parent fix completion

[fix-complete-0009](../events/fix-complete-0009.yaml) records verified source, artifact checks, owning CLI smoke, child closure, and confirmed process shutdown. [Parent smoke evidence](../artifacts/evidence/fix-0008/parent-smoke-0009.json). Fresh independent review is next; no verdict covers this source.

## Review attempt 2

Verdict: FAILURE. Reviewed source: `18abf6d247f6919195120af440d0bc5c8c5a9606`. Earlier findings STD-01 and SPEC-01 are resolved. Current open findings: STD-02 and SPEC-02.

[Immutable review](../artifacts/reviews/review-review-0011.md). [Review result](../events/review-0011.yaml). [Parent completion](../events/review-complete-0012.yaml).

Source remains unchanged. A fresh fix is required. No merge or push occurred.

## fix-0014

# Teach review fixes

## Implementation

STD-02: records.ts disables mq lockfiles without changing the OKF import or permissions. Resume and unsupported conversion preserve both empty caller directories and existing stale caller locks.

SPEC-02: workspace.ts selects only direct learning-records/ children before validation and numbering. Nested lookalikes are ignored. Malformed direct records still fail. Nested mutation and conversion remain refused.

## Source

Commit: e589d890c6a108e04a15a6c076a375826bf3afd6. Tree: 64dbf00b35d5d93d0a9c8beda561ddf203f8246e. Branch: feature/skill-contract-manifests-24-learning-records. Base: master.

Atomic source commits: a386c6174f28e89a4f76836471764a0924e0eae5 and e589d890c6a108e04a15a6c076a375826bf3afd6. Required hooks changed only matt-pocock plugin and marketplace version entries outside teach.

## Changed files

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/CHANGELOG.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/WORKSPACE-CONTRACTS.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/records.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts

## Validation

Six owning tests passed with 62 assertions. Public skill-contracts manifest validation passed. Real owning CLI proof ran from an isolated caller against a separate workspace: resume returned owned records only, unsupported conversion preserved bytes and caller contents, existing caller lock remained unchanged, direct learning-record creation allocated 0002 despite nested 999999, and nested conversion and mutation refused unchanged. Full argv, cwd, exit codes and source hashes are in [evidence](../evidence/fix-0014/owning-smoke.log).

The first test invocation lost its tool VM at the default deadline. The subsequent complete scoped invocation passed. Temporary smoke workspaces were removed. No service was started.

## Review history and next action

Consumes [review-0011](../../events/review-0011.yaml) and its [immutable findings](../reviews/review-review-0011.md). STD-02 and SPEC-02 are resolved. Previous STD-01 and SPEC-01 behavior remains covered by the four retained tests. All earlier events and artifacts remain unchanged. The source changed; the prior FAILURE verdict is stale. No verdict exists for this new source. Fresh independent review is required.

## Open questions

None for the selected findings. Parent completion and independent review remain required. No review, merge, push, ticket completion, claim change, reset or rebase occurred. Source is committed and clean. All workflow publication is outside source.

## Canonical references

- Ticket: tracker/tickets/skill-contract-manifests-24-learning-records.md
- Initiative: tracker/initiatives/skill-contract-manifests/index.md
- Consumed start: events/fix-start-0013.yaml
- Produced result: events/fix-0014.yaml
- Previous draft: artifacts/snapshots/pr-draft-fix-0008.md
- Validation: artifacts/evidence/fix-0014/workspace-tests.log, manifest-validation.log, owning-smoke.log, source-final.json


## Parent completion of fix-0014

[fix-complete-0015](../events/fix-complete-0015.yaml) records verified source/evidence, actual owning checks, delivery validation and confirmed child shutdown. [Parent owning smoke](../artifacts/evidence/fix-0014/parent-smoke-0015.json). New source is clean and requires fresh independent review.

## Review attempt 3

Verdict: FAILURE. Reviewed source: `e589d890c6a108e04a15a6c076a375826bf3afd6`. Prior STD-01, SPEC-01, STD-02 and SPEC-02 are resolved. Standards has one current blocker, STD-03; Spec has no blockers.

[Immutable review](../artifacts/reviews/review-review-0017.md). [Review result](../events/review-0017.yaml). [Parent completion](../events/review-complete-0018.yaml).

Source remains unchanged. A fresh fix is required before another review. No integration or push occurred in this phase.

## fix-0020

Parent: [fix-start-0019](../events/fix-start-0019.yaml). Result: [fix-0020](../events/fix-0020.yaml). Consumed review: [review-0017](../events/review-0017.yaml). Full findings remain in the [immutable review](../artifacts/reviews/review-review-0017.md).

Source: `b33cb851a7eef09c6c10c9c6f5a8bee6f9f8abf9`, tree `c5d7a65fdb97293c97621a9f3e9451f2a60ca6b1`. STD-03 is resolved by exact physical parent ownership after workspace-root normalization. Existing containment checks and shared upgrade behavior remain. Earlier STD-01, SPEC-01, STD-02 and SPEC-02 fixes remain covered.

Changed paths:
- **Changed path:** `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/CHANGELOG.md`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/WORKSPACE-CONTRACTS.md`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.test.ts`
- **Changed path:** `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/teach/scripts/workspace.ts`

Seven owning tests passed with 100 assertions. Public manifest validation passed. Eight actual CLI scenarios passed, including six expected exit-1 refusals with byte equality and two direct successes. Caller state and stale mq.lock stayed unchanged. Full commands, source identities and logs are in [validation evidence](../artifacts/evidence/fix-0020/validation-results.json). The required hook advanced only matt-pocock plugin/marketplace version entries to 0.1.31.

[Immutable draft](../artifacts/snapshots/pr-draft-fix-0020.md). Source is committed and clean. Prior review FAILURE is stale; no verdict covers this commit. No selected finding or open question remains. Fresh independent review is required. No review, merge, push, ticket completion, claim change, reset or rebase ran. Temporary fixtures were removed; no service was launched. Parent owns acknowledgement, child shutdown and fix completion.

## Parent completion of fix-0020

[fix-complete-0021](../events/fix-complete-0021.yaml) records validated source, immutable artifact checks, parent owning smoke, delivered-result verification, child closure and confirmed process shutdown. [Parent owning smoke](../artifacts/evidence/fix-0020/parent-smoke-0021.json). Fresh independent review must cover this new source.

## Review attempt 4

Verdict: SUCCESS. Reviewed source: `b33cb851a7eef09c6c10c9c6f5a8bee6f9f8abf9`. Standards and Spec have no blockers. All five earlier findings are resolved.

[Immutable review](../artifacts/reviews/review-review-0023.md). [Review result](../events/review-0023.yaml). [Parent completion](../events/review-complete-0024.yaml).

Source remains unchanged and clean. Integration is the next phase; this review did not merge or push source or complete the ticket.

## Finish

Reviewed source `b33cb851a7eef09c6c10c9c6f5a8bee6f9f8abf9` passed independent Standards and Spec review. Squash integration `971b325182bfb03b8b40a97fcc9f8b6812afe97d` was validated in its isolated candidate and published to `origin/master`. The canonical ticket is completed and published in `bb31b4d0ef1771f579f0129fda7a3b08bed2381f`.

Candidate pre-merge hooks, owning regressions, public manifest validation and real create/resume/append/historical-upgrade/refused-alias operations passed. Authored history, refused targets, caller lock and the developer catalogue entry remained intact.

Only the recorded source and candidate branches/workspaces were removed; no cleanup refusals remain. The squash reviewed-source retention ref remains. Unrelated dirty settings and Herdr files retain their original bytes.

[Terminal finish receipt](../events/finish-0031.yaml). [Candidate plan](../artifacts/snapshots/integration-plan-finish-0025.json). [Integration evidence](../artifacts/evidence/finish-0025/integration-apply.json). [Tracker publication](../artifacts/evidence/finish-0025/tracker-publication.json). [Cleanup verification](../artifacts/evidence/finish-0025/cleanup-verification.json).
