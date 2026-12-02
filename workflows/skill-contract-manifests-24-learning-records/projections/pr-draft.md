---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-24-learning-records
receipt_id: fix-0014
source_commit: e589d890c6a108e04a15a6c076a375826bf3afd6
source_tree: 64dbf00b35d5d93d0a9c8beda561ddf203f8246e
---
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


## Retained review history

- Review attempt 1: FAILURE at `4f5f8715a45208905dd069bb92f5576acecd6b89`; [review-0005](../events/review-0005.yaml) and [immutable findings](../artifacts/reviews/review-review-0005.md). STD-01 and SPEC-01 were resolved by fix-0008.
- Review attempt 2: FAILURE at `18abf6d247f6919195120af440d0bc5c8c5a9606`; [review-0011](../events/review-0011.yaml) and [immutable findings](../artifacts/reviews/review-review-0011.md). STD-02 and SPEC-02 are addressed by fix-0014. Neither historical verdict covers the current changed source.

## Parent completion of fix-0014

[fix-complete-0015](../events/fix-complete-0015.yaml) records verified source/evidence, actual owning checks, delivery validation and confirmed child shutdown. [Parent owning smoke](../artifacts/evidence/fix-0014/parent-smoke-0015.json). New source is clean and requires fresh independent review.

## Review attempt 3

Verdict: FAILURE. Reviewed source: `e589d890c6a108e04a15a6c076a375826bf3afd6`. Prior STD-01, SPEC-01, STD-02 and SPEC-02 are resolved. Standards has one current blocker, STD-03; Spec has no blockers.

[Immutable review](../artifacts/reviews/review-review-0017.md). [Review result](../events/review-0017.yaml). [Parent completion](../events/review-complete-0018.yaml).

Source remains unchanged. A fresh fix is required before another review. No integration or push occurred in this phase.
