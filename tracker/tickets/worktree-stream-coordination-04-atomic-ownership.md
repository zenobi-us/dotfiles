---
blocked_by: 
  - worktree-stream-coordination-03-control-checkout
id: worktree-stream-coordination-04-atomic-ownership
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 4
title: Claim tickets and authorize dispatch atomically
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Claim checks, tracker status updates, phase-start publication, and launch authorization happen at separate boundaries. Physical file locks do not establish one ticket owner across checkout copies and initiatives.

## What to build

One ownership transaction reserves a canonical ticket, validates the expected record and event revisions, applies a missing claim, and authorizes one dispatch. Competing owners receive an explicit conflict.

## Acceptance criteria

- Concurrent callers for the same canonical ticket cannot both obtain active claim-and-dispatch authority, including callers from different initiatives or explicit ticket collections.
- Distinct tickets can obtain authority concurrently. Initiative membership does not reserve the repository.
- The transaction binds repository identity, canonical ticket reference, owner session, expected record revision, expected event tip, and a reservation generation.
- A superseded generation cannot publish further authorized effects. A stale record or event tip requires fresh inspection.
- A launch failure preserves consumed goal allowances and its durable ownership evidence. Recovery does not silently clear a live or uncertain owner.
- An already-held claim remains idempotent. Ownership transfer requires explicit scoped approval and a fresh liveness observation.
- Ticket ownership, goal accounting, publication reservations, and exclusive resources remain separate authorities. State the local and cross-machine guarantees explicitly.

## Testing decisions

Race two real callers from linked checkouts, then exercise independent tickets, stale generations, owner shutdown, unknown liveness, interrupted launch, and approved takeover.

## Scope boundaries

Depend on the canonical control identity from ticket 3. Do not invent distributed-lock guarantees from a local lock.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

- [Resolve an explicit canonical control checkout](worktree-stream-coordination-03-control-checkout.md)

## Comments
