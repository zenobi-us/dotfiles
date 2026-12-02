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
