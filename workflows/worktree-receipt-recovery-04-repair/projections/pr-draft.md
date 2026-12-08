---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-receipt-recovery-04-repair
receipt_id: finish-failed-0030
source_commit: 80c2ed0da4ad567faf9ca614b076e6f6a7af24be
source_tree: 653592420c3fe7b4f33670484c392ee13bd81997
type: Concept
---

# Receipt path repair

## Ticket and problem

[Ticket](../../../tracker/tickets/worktree-receipt-recovery-04-repair.md). Operators need an exact, read-only repair plan before they approve path corrections. Repairs must preserve original receipt bytes, source identity and parent links.

## Implementation

Repair planning binds checksums, source evidence and native muxer launch records. Application rechecks the exact plan under the common publication lock and appends supported history supplements. Inspection consumes valid supplements and rejects ambiguous source identity. The resolved candidate preserves the generated v4 writer and retained history readers.

## Changed files

Product changes: `path-repair.ts`, `publication-lock.ts`, `repair.ts`, `repair.test.ts`, `workflow.ts`, `write-result.ts`, receipt guidance and aligned plugin manifests. All scripts are under `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/`.

Metadata fix restored three finish events, two logs and one snapshot without changing their bytes. It upgraded the candidate's manifest and latest-status through the owning view writer. [Exact metadata scope](../events/fix-0024.yaml).

## Validation

The post-fix reviewer passed 13 scoped tests with 149 assertions. Checks cover actual repair/inspection, ambiguous paths, changed checksums, stale plans, native launch evidence, publication ordering and historical consumers. The parent passed two owning view checks with 12 assertions. [Review validation](../events/review-0027.yaml).

## Review history

- **Initial review:** [review-0007: FAILURE](../artifacts/reviews/review-review-0007.md), corrected by fix-0011.
- **Original source:** [review-0014: SUCCESS](../artifacts/reviews/review-review-0014.md), valid for its old source only.
- **Resolved candidate:** [review-0021: FAILURE](../artifacts/reviews/review-review-0021.md), corrected by fix-0024.
- **Post-fix candidate:** [review-0027: SUCCESS](../artifacts/reviews/review-review-0027.md), exact source `80c2ed0da4ad567faf9ca614b076e6f6a7af24be`.

## Findings and merge status

Resolved findings: STD-1, STD-2, SPEC-1. Remaining review findings: none. Latest reviewer verdict: SUCCESS.

Finish preparation failed on 11 current-base content/add-add conflicts. No integration or push occurred. Ticket remains claimed. Both source worktrees remain available; every review/fixer child and nested axis stopped. The existing source verdict does not approve conflict-resolution code.

## Supporting records

[Implementation](../events/implementation-0002.yaml), [product fix](../events/fix-0011.yaml), [source approval](../events/source-approval-0019.yaml), [metadata fix](../events/fix-0024.yaml), [fix completion](../events/fix-complete-0025.yaml), [review completion](../events/review-complete-0028.yaml), [finish start](../events/finish-start-0029.yaml), [finish failure](../events/finish-failed-0030.yaml), [full preparation output](../artifacts/evidence/finish-prepare-0030.log).
