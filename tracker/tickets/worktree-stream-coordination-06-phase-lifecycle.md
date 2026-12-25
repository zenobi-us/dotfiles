---
blocked_by: 
  - worktree-stream-coordination-02-cleanliness-gates
  - worktree-stream-coordination-05-control-publication
id: worktree-stream-coordination-06-phase-lifecycle
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 6
title: Use the control publisher throughout phase lifecycles
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Phase playbooks and helpers do not consistently use one canonical control boundary. Some instructions still resolve from source or require shared-main publication.

## What to build

Start, review, fix, submit, finish, continue, and goal actions use the designated control publisher for canonical tracker and workflow writes. Source checkout identity remains independent.

## Acceptance criteria

- Claims, phase-start/result/completion events, review artifacts, evidence references, draft snapshots, review comments, and ticket completion use their resolved canonical stores.
- CLI, explorer, and goal entrypoints pass the same control identity and ownership generation to authorized fresh workers.
- Frozen source remains clean through review and submit. Control publication does not change its branch, commit, tree, or files.
- Receipts retain exact source and worker identities. Evidence routes remain independent of workflow routes.
- Generated manifests and projections identify the authoritative event tip. A stale writer cannot replace a newer projection with an older view.
- A projection failure preserves the accepted event and reports a view-refresh operation. It does not repeat a phase or erase a valid result.
- Finish retains separate accepted integration, tracker publication, resource cleanup, and worker-shutdown observations.
- Interrupted phases reconcile valid existing effects and results. Historical receipt bytes and explicit takeover gates remain unchanged.

## Testing decisions

Exercise all five phases, continue, and goal dispatch through actual consumers. Cover dirty main, separate evidence storage, stale projection requests, publication interruption, and failed partial-source closure.

## Scope boundaries

Use the operation gates from ticket 2 and publisher from ticket 5. Do not implement target-ref integration in this slice.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

- [Apply operation-specific cleanliness gates](worktree-stream-coordination-02-cleanliness-gates.md)
- [Serialize control-store publication](worktree-stream-coordination-05-control-publication.md)

## Comments
