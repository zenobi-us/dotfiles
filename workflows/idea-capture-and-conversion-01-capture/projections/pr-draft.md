# Capture and reopen an idea

## Current state

FIXED on commit `976e7a208089f9672b74a16bbc0603df6b09d74a`, tree `2136087ea406a6d4065ab3e58799bde7b1db3223`. Fresh independent review required. Ticket remains claimed. Not merged or pushed.

## Correction

[fix-0035](../events/fix-0035.yaml) consumed [review-0032](../events/review-0032.yaml) under [fix-start-0034](../events/fix-start-0034.yaml). STD-05 is resolved in this fix scope. Retained suggestion scalar nodes and their sequence keep authored comments during approved list changes. Duplicate strings match saved occurrences in original order. Only additions create nodes. Previous concept, relationship, metadata, selector and public-result protections remain. Full finding content stays in the [immutable review](../artifacts/reviews/review-review-0032.md).

## Validation

Parent public regression rerun passed 18 tests and 383 assertions with --timeout 20000. Fixer scoped TypeScript passed without diagnostics. Public cases cover sequence/block/inline comments, append, reorder, duplicate values and removal, unrelated field changes, original text, unknown metadata and body. Identical no-op preserves exact bytes and returns null changes/publication. Source remained exact and clean; sixteen referenced file hashes verified before updating current views.

- [Parent tests](../artifacts/snapshots/parent-fix-check-0036.log)
- [Fixer tests](../artifacts/snapshots/test-fix-0035.log)
- [TypeScript](../artifacts/snapshots/typecheck-fix-0035.log)
- [Source-bound commands](../artifacts/snapshots/validation-fix-0035.json)
- [Parent completion](../events/fix-complete-0036.yaml)
- [Immutable current draft](../artifacts/snapshots/pr-draft-fix-0035.md)

## Preserved history

[Original implementation](../events/implementation-0002.yaml). Prior fixes: [fix-0011](../events/fix-0011.yaml), [fix-0017](../events/fix-0017.yaml), [fix-0023](../events/fix-0023.yaml), [fix-0029](../events/fix-0029.yaml). Prior immutable reviews: [review-0008](../artifacts/reviews/review-review-0008.md), [review-0014](../artifacts/reviews/review-review-0014.md), [review-0020](../artifacts/reviews/review-review-0020.md), [review-0026](../artifacts/reviews/review-review-0026.md), [review-0032](../artifacts/reviews/review-review-0032.md). Earlier correction draft: [pr-draft-fix-0029](../artifacts/snapshots/pr-draft-fix-0029.md). Earlier verdicts apply only to their recorded source; none accepts this new commit.

## Resources and limits

OMP fixer pane 781684047874 closed. Tool-managed TypeScript cleanup remains pending; [exact observation](../artifacts/snapshots/fixer-shutdown-0036.json). No application service or nested agent started. No new UI or live capture session is claimed. Unrelated inventory and bundle import limits remain out of scope. User changes and unrelated panes remain untouched.
