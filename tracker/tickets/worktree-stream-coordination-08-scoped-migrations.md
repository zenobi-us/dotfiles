---
blocked_by: []
id: worktree-stream-coordination-08-scoped-migrations
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 8
title: Scope tracker migrations to affected records
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Migration plans capture all discovered tracker documents and their HEAD provenance. Unrelated edits and commits can invalidate an otherwise unchanged migration.

## What to build

A migration plan records the affected records, membership, and inbound-reference predicates. Unrelated activity does not invalidate it or require every writer to stop.

## Acceptance criteria

- An unrelated ticket edit or unrelated HEAD commit does not invalidate a plan with unchanged relevant content and predicates.
- Changed selected content, children, parents, inbound links, relevant routes, or destination occupancy invalidates the plan before persistence.
- The read set detects a newly created inbound link or newly affected child after planning. A narrower snapshot must not miss these changes.
- Only writers that can affect the migration need coordinated pause or handoff. Unknown relevant ownership still blocks apply.
- An incomplete earlier migration blocks overlapping records or required publication, not every disjoint migration solely because it shares a workflow collection.
- Partial failures preserve exact persisted changes and guarded rollback evidence. Every affected store requires its configured publication.
- Historical plans and events remain byte-identical and retain their original verification semantics. New semantics use an explicit owning contract version.

## Testing decisions

Apply plans after unrelated content and HEAD changes. Reject new backlinks, new children, stale content, occupied destinations, and conflicting migrations. Exercise cross-store publication and partial rollback.

## Scope boundaries

Keep explicit migration approval and writer-safety requirements. Do not migrate retained plans implicitly.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

This ticket has no start-time prerequisites.

## Comments
