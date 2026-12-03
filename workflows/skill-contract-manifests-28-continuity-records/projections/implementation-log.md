# Implementation log

## implementation-0002

Source: `205345133135e22d99656306ef416e3e2a2aad94`.

[Receipt](../events/implementation-0002.yaml). [Changed files and source binding](../artifacts/evidence/implementation-0002/source-binding.json). [Validation](../artifacts/evidence/implementation-0002/checks.json).

No unresolved implementation question. Independent review remains with the parent.


## fix-0008

Source: 30d4c1a1aa4832a49b2be63f644119235809ca56. [Receipt](../events/fix-0008.yaml). [Immutable draft](../artifacts/snapshots/pr-draft-fix-0008.md).

CK-001 resolved: schemaVersion selects required evidence; foreign metadata cannot bypass checksum checks. Changed router.ts, records.test.ts and references/records.md under continuity-keeper. Commit hooks updated writing plugin and marketplace versions.

[Regression before](../artifacts/evidence/fix-0008/regression-before.json) failed on unexpected creation. [Regression after](../artifacts/evidence/fix-0008/regression-after.json) passed. [Source-bound CLI validation](../artifacts/evidence/fix-0008/cli-checks.json): 31 expected command outcomes, 3 tests and 82 assertions. Raw drafts, story, prior FAIL review and unknown metadata remain intact. TypeScript language server failed; no typecheck claim.

[Consumed FAILURE review](../artifacts/reviews/review-review-0005.md), [review receipt](../events/review-0005.yaml) and [parent completion](../events/review-complete-0006.yaml) remain immutable. No unresolved consumed finding or implementation question. Fresh exact-source review is required; acceptance and integration remain pending.
