---
blocked_by: 
  - worktree-stream-coordination-06-phase-lifecycle
id: worktree-stream-coordination-09-direct-integration
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 9
title: Integrate direct workflows without updating dirty main
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Direct finish validates an isolated candidate but then advances the base checkout. Dirty main and control commits can still stop an independent reviewed stream.

## What to build

Direct finish builds and validates an isolated candidate against the accepted target ref. A per-target integration queue publishes that candidate without updating the user's main checkout.

## Acceptance criteria

- Merge and squash integration succeed with unrelated staged, unstaged, and untracked changes in the user checkout. Its HEAD, index, and working-file bytes remain unchanged.
- The accepted target is the explicitly observed and fetched publication ref, not an assumed current local main branch.
- The queue serializes final acceptance by repository and destination ref. Validation binds the exact candidate commit, tree, parents, reviewed source, and accepted base.
- If the target advances, the operation preserves the old candidate and validates a new candidate from the unchanged reviewed source. It does not require automatic full source re-review.
- Publication uses a safe non-force update. A remote race triggers explicit reconciliation and never reports an unverified push as accepted.
- Product-code conflict resolution preserves the original source and requires independent review of the resolved source.
- Checks and hook approvals remain effective. Finish preserves exact review objects, all candidate identities, and operation-specific publication evidence.
- No force update, stash, reset, implicit user-checkout synchronization, or silent rewrite of reviewed source occurs.

## Testing decisions

Exercise real merge and squash candidates with dirty main, concurrent local streams, remote target advancement, failed checks, publication interruption, and required conflict-resolution review.

## Scope boundaries

Use ticket 6 for lifecycle publication. Keep hosted integration and post-publication cleanup changes in ticket 10.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

- [Use the control publisher throughout phase lifecycles](worktree-stream-coordination-06-phase-lifecycle.md)

## Comments
