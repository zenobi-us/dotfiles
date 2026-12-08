---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-receipt-recovery-04-repair
receipt_id: fix-0037
source_commit: a2fd2ebf31f09bd390b67069442761bf3f9b4a7e
source_tree: 14341e4abb8ddad893c1bc2ced574eaa522f3d67
type: Concept
---

# Receipt path repair

## Ticket and problem

[Ticket](../../../tracker/tickets/worktree-receipt-recovery-04-repair.md). Operators need exact approval for path repairs that preserve receipt bytes. Repair publication must reject holders that inspection rejects.

## Implementation summary

Repair planning binds original checksums, source evidence and native launch records. Application rechecks the approved plan under the publication lock. Inspection consumes supported supplements without rewriting history.

Fix-0037 applies receiptParentIssues to the effective history tip before any artifact or event publication. Existing supplements remain effective. This plan's path corrections take precedence for repaired targets. No exported interface changed.

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts`: validate the proposed holder against the effective corrected parent.
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts`: reject another live linked checkout, changed base_branch and a frozen review commit mismatch; retain valid supplement chains.

## Validation results

- [Focused checks](../artifacts/evidence/focused-fix-0037.log): 26 passed, 0 failed, 125 assertions. Includes all three rejection cases and the existing-supplement chain.
- [Inspection consumers](../artifacts/evidence/consumers-fix-0037.log): 4 passed, 0 failed, 78 assertions. Covers history supplements, input refs, finish workspace repairs and relocation supplements.
- Both commands used separate temporary XDG_STATE_HOME directories. No spawn.test.ts process was combined with repair tests.
- TypeScript LSP could not initialize because it could not find TypeScript. No LSP validation is claimed.

## Review history

- [review-0007: FAILURE](../artifacts/reviews/review-review-0007.md): Native launch evidence and publication locking; fixed by fix-0011.
- [review-0014: SUCCESS](../artifacts/reviews/review-review-0014.md): Original source only.
- [review-0021: FAILURE](../artifacts/reviews/review-review-0021.md): Missing historical records and obsolete views; fixed by fix-0024.
- [review-0027: SUCCESS](../artifacts/reviews/review-review-0027.md): Earlier candidate only; finish preparation later encountered base conflicts.
- [review-0034: FAILURE](../artifacts/reviews/review-review-0034.md): STD-01 and SPEC-01 identify missing effective-parent validation; addressed by fix-0037.

## Findings

Resolved in this fix: STD-01 and SPEC-01. Unresolved findings: none. Latest reviewer verdict remains FAILURE from review-0034. This changed source requires fresh independent review.

## Merge status and open questions

Not integrated or pushed. Ticket remains claimed. Parent completion is pending. No open implementation questions.

## Supporting records

[Implementation](../events/implementation-0002.yaml), [native evidence fix](../events/fix-0011.yaml), [metadata fix](../events/fix-0024.yaml), [failed finish](../events/finish-failed-0030.yaml), [candidate approval](../events/source-approval-0032.yaml), [consumed review](../events/review-0034.yaml), [fix start](../events/fix-start-0036.yaml), [fix result](../events/fix-0037.yaml).
