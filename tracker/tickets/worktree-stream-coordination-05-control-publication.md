---
blocked_by: 
  - worktree-stream-coordination-01-scoped-commits
  - worktree-stream-coordination-04-atomic-ownership
id: worktree-stream-coordination-05-control-publication
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 5
title: Serialize control-store publication
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Independent agents share tracker files, workflow files, an index, and a publication branch. Per-file locks do not serialize Git commits or prove publication of one operation.

## What to build

A control publisher serializes commits and publication for each physical Git store and publication ref. It accepts only authorized owned changes and records operation-specific publication evidence.

## Acceptance criteria

- Concurrent publication requests for one store/ref cannot overwrite each other or include unrelated changes. Independent stores remain independent.
- The publisher validates ticket authority, expected record/event revisions, and the exact authorized write set before persistence and publication.
- Publication evidence identifies the operation, selected records or artifacts, commit, destination ref, and observed remote inclusion.
- An unrelated local HEAD commit or later remote advancement does not invalidate an already-published operation.
- Interruption after persistence, commit, push, or delivery resumes from the observed boundary without repeated domain mutations.
- Local durable writes, committed changes, remote publication, and delivery acknowledgment remain distinct outcomes.
- Non-Git and no-upstream stores retain explicit local-only outcomes. Cross-store operations report each store and any partial publication.
- Retained historical events remain byte-identical. Any changed persistent meaning uses the owning versioned contract and historical reader.

## Testing decisions

Run concurrent scoped publication requests with unrelated index state. Interrupt each publication boundary and advance the remote with an independent commit before recovery.

## Scope boundaries

Use ticket 1 for safe commits and ticket 4 for ticket authority. Do not serialize implementation or review sessions.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

- [Preserve unrelated changes during scoped commits](worktree-stream-coordination-01-scoped-commits.md)
- [Claim tickets and authorize dispatch atomically](worktree-stream-coordination-04-atomic-ownership.md)

## Comments
