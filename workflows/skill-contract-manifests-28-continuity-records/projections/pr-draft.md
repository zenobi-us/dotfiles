---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-28-continuity-records
receipt_id: fix-0008
source_commit: 30d4c1a1aa4832a49b2be63f644119235809ca56
source_tree: fc88803047a909eb2da5b514d06461f89b4fd33d
---
# Adopt continuity record contracts

## Ticket and problem

[Canonical ticket](../../../tracker/tickets/skill-contract-manifests-28-continuity-records.md). [Original implementation](../artifacts/snapshots/pr-draft-implementation-0002.md) retains all six acceptance criteria. CK-001 allowed unknown promise metadata sources: [] to bypass stale required evidence.

## Repair

The validated schemaVersion now selects required evidence. Reviews verify sources; promises verify evidence. Foreign metadata remains opaque. The record writer still preserves raw input bytes. Approval attestation, source ownership, historical readers and unsupported conversion are unchanged.

## Changed files

- **Owner command:** scripts/router.ts selects evidence by family.
- **Regression:** scripts/records.test.ts checks valid and stale evidence with absent, empty and nonempty foreign metadata for both record families.
- **Guidance:** references/records.md explains the evidence boundary.
- **Commit-hook metadata:** writing/.claude-plugin/plugin.json and bundles/.claude-plugin/marketplace.json receive the normal writing version update.

Owner paths are under mise/conf.d/devtools-agent/bundles/writing/skills/fictional/continuity-keeper. No shared-helper or unrelated owner change.

## Validation

[Failing-before regression](../artifacts/evidence/fix-0008/regression-before.json): expected refusal 1, observed creation 0. [Passing-after regression](../artifacts/evidence/fix-0008/regression-after.json): 3 tests, 82 assertions. [Committed-source CLI log](../artifacts/evidence/fix-0008/cli-checks.json): 31 real commands matched expected outcomes, including the full suite.

Stale promise evidence refuses with and without foreign sources. Stale review sources refuse despite foreign evidence. Correct evidence accepts and preserves unrelated and foreign metadata byte for byte. All three readers preserve bytes. Missing/wrong approval and stale approval evidence refuse before output creation. Matching separate authority records a change without editing story prose. Unsupported conversion refuses. Five original fixture files and the prior FAIL verdict remain unchanged.

[Reproduction harness](../artifacts/evidence/fix-0008/smoke.ts) records exact argv, cwd, exit code, output and source binding. TypeScript diagnostics could not run: the configured typescript-language-server failed. No static-type success is claimed.

## Review history and findings

- **Implementation:** [implementation-0002](../events/implementation-0002.yaml), [start-complete-0003](../events/start-complete-0003.yaml).
- **Consumed review:** [review-0005](../events/review-0005.yaml), completed by [review-complete-0006](../events/review-complete-0006.yaml). [Immutable FAILURE review](../artifacts/reviews/review-review-0005.md).
- **Fix authorization:** [fix-start-0007](../events/fix-start-0007.yaml).
- **Produced result:** [fix-0008](../events/fix-0008.yaml). CK-001 resolved by this fix; no unresolved consumed finding.

The prior FAILURE remains immutable and covers only 205345133135e22d99656306ef416e3e2a2aad94. It is not a verdict on the repaired source. No new review or acceptance is claimed. NO ADR applies.

## State and open questions

Source is committed and clean. No unresolved implementation question. Fresh independent exact-source review remains required. No integration, push, tracker change or phase completion was performed.
