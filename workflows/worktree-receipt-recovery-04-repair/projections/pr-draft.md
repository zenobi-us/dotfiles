---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-receipt-recovery-04-repair
receipt_id: finish-0048
source_commit: a2fd2ebf31f09bd390b67069442761bf3f9b4a7e
source_tree: 14341e4abb8ddad893c1bc2ced574eaa522f3d67
type: Concept
---

# Receipt path repair

## Ticket and problem

[Ticket](../../../tracker/tickets/worktree-receipt-recovery-04-repair.md). Operators need a read-only repair plan, exact approval and append-only corrections. Repairs must preserve original receipt bytes and reject source identities that inspection cannot accept.

## Implementation summary

Repair planning binds original checksums, checkout evidence and retained native muxer launch records. Application rechecks the exact plan under the shared publication lock before it appends a supported supplement. The repair holder uses the shared parent/source validator against effective, path-corrected history before artifact or event publication. Existing supplements remain effective.

## Changed files

Under `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/`: receipt guidance and `scripts/path-repair.ts`, `publication-lock.ts`, `repair.ts`, `repair.test.ts`, `workflow.ts`, and `write-result.ts`. Aligned marketplace/developer manifests and the existing mise configuration are included in the reviewed source. [Exact review scope](../events/review-0040.yaml).

## Validation

The final source passed independent Standards and Spec review with no findings. Scoped repair-holder rejection and effective-parent cases passed. Repair/policy/size, muxer spawn, historical consumers, view contracts and manifest alignment passed on exact integration commit `81247021a3e7f352e3067f2d9a0ce67e2a2e7995`. Full helper-captured output and source-bound exit codes remain in [integration evidence](../artifacts/evidence/integration-apply-0044.json). No full-suite or full-bundle typecheck is claimed.

## Review history

- **Initial implementation:** [review-0007: FAILURE](../artifacts/reviews/review-review-0007.md); corrected by fix-0011.
- **Original source:** [review-0014: SUCCESS](../artifacts/reviews/review-review-0014.md); valid for its old source only.
- **Metadata candidate:** [review-0021: FAILURE](../artifacts/reviews/review-review-0021.md); corrected by fix-0024.
- **Earlier candidate:** [review-0027: SUCCESS](../artifacts/reviews/review-review-0027.md); later base conflicts required a separate resolution.
- **Merged candidate:** [review-0034: FAILURE](../artifacts/reviews/review-review-0034.md); shared holder validation corrected by fix-0037.
- **Final source:** [review-0040: SUCCESS](../artifacts/reviews/review-review-0040.md), commit `a2fd2ebf31f09bd390b67069442761bf3f9b4a7e`.

## Findings and outcome

Current findings STD-01 and SPEC-01 are resolved. Earlier findings remain linked to their fixes. No review finding or open question remains.

Squash `81247021a3e7f352e3067f2d9a0ce67e2a2e7995` is published on `origin/master`. The ticket is completed and published. All four workflow checkout directories are removed. The reviewed-source and integration branches were deleted. Older feature/repair branch refs remain as recovery history; their checkouts are removed. The user's merge shell remains open in the base checkout. Concurrent `models.yaml` edits were not committed.

## Supporting records

[Implementation](../events/implementation-0002.yaml), [product fix](../events/fix-0011.yaml), [metadata fix](../events/fix-0024.yaml), [source resolution approval](../events/source-approval-0032.yaml), [holder fix](../events/fix-0037.yaml), [final review completion](../events/review-complete-0041.yaml), [integration plan](../artifacts/snapshots/integration-plan-0043.json), [publication](../events/finish-pushed-0045.yaml), [tracker completion](../events/finish-ticket-completed-0046.yaml), [cleanup observations](../artifacts/snapshots/cleanup-observations-0047.json), [terminal receipt](../events/finish-0048.yaml).
