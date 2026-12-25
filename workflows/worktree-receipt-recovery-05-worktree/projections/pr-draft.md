---
receipt_id: implementation-0002
schemaVersion: worktree-pr-draft/v1
source_commit: f69df15a2798f83ed2f1bc573cc086482803cd8d
source_tree: d0f9a5c73aabeeb16ce54c727f0125af71a5e327
type: Concept
workflow_id: worktree-receipt-recovery-05-worktree
---

# Recover moved or removed source

## Ticket summary

Implement [worktree-receipt-recovery-05-worktree](../../../tracker/tickets/worktree-receipt-recovery-05-worktree.md). Recover retained source without hiding lost uncommitted work.

## Problem

Missing source paths blocked path repair. Interrupted start could recommend takeover before source recovery.

## Implementation

Use Worktrunk to locate moved source and recreate retained committed source. Verify the real Git common directory, branch, commit, tree and ancestry. Reject ambiguous candidates and preserve existing changes. Require explicit ownership and uncommitted-source evidence. Feed relocation or recreation proof into the existing approved append-only repair. Inspect recovered source before selecting a phase.

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/start.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts`

## Validation

Committed source: `f69df15a2798f83ed2f1bc573cc086482803cd8d`. Tree: `d0f9a5c73aabeeb16ce54c727f0125af71a5e327`.

```sh
bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-blockers.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-actions.test.ts
```

Result: 92 pass, 0 fail, 584 assertions across 6 files. Runtime: 34.38 seconds.

The tests use actual Worktrunk discovery, relocation, removal and recreation. They exercise approved repair and fresh inspection. [Full command and log](../artifacts/evidence/implementation-0002/focused-tests.log) and [coverage and limits](../artifacts/evidence/implementation-0002/validation.json) bind the checks to committed source. LSP diagnostics timed out; no static-check success is claimed. Temporary dependency links were removed.

## Review history

No separate review phase ran. Latest reviewer verdict: none.

## Findings

Resolved: absent-path repair rejected verified source recovery; interrupted start could select a phase while source remained unavailable. No known implementation findings remain. An independent review is still required.

## Merge status

Source is committed on `feature/worktree-receipt-recovery-05-worktree`. It is not merged or pushed. Ticket completion state is unchanged.

## Open questions

None. Ownership permission and evidence that no uncommitted work was lost remain required inputs to each recovery operation.

## References

- Ticket: `tracker/tickets/worktree-receipt-recovery-05-worktree.md`.
- Initiative: `tracker/initiatives/worktree-receipt-recovery/index.md`.
- Consumed start: [start-0001](../events/start-0001.yaml).
- Produced result: [implementation-0002](../events/implementation-0002.yaml).
- Snapshot: `artifacts/snapshots/pr-draft-implementation-0002.md`.

## Independent review

Verdict: FAILURE for commit f69df15a2798f83ed2f1bc573cc086482803cd8d. See [review](../artifacts/reviews/review-review-0006.md), [result](../events/review-result-033a0347-6d5c-4a2e-9df3-ba4b8f8ba538.yaml), and [completion](../events/review-complete-0007.yaml). Four blocking finding IDs identify three distinct defects. Source remains unmerged. The worker is closed with confirmed process shutdown.
