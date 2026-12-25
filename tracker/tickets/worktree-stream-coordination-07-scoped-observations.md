---
blocked_by: []
id: worktree-stream-coordination-07-scoped-observations
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 7
title: Refresh only action-relevant observations
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Broad tracker and linked-checkout observations can change during unrelated work. A stale mirror or damaged unrelated workflow can become an unnecessary global stop.

## What to build

Action preparation validates its actual read set and reports broader inventory as observations. Relevant changes require a scoped refresh, while independent streams continue.

## Acceptance criteria

- An action binds its canonical ticket, direct and transitive prerequisite facts, relevant membership, policy, routes, ownership, and event tip.
- Unrelated ticket comments, record creation, or base-only advancement do not invalidate an action whose required inputs remain unchanged.
- Changes to relevant dependencies, membership, policy, ownership, or source invalidate the affected action before its mutation.
- Linked-checkout drift remains visible with canonical references and observed revisions. It does not replace the designated canonical state.
- Malformed proposed records and unresolved prerequisites stop the affected action. Unrelated damaged workflows do not impose a repository-wide stop.
- Unknown scope and overlapping files require a recorded assessment. Distinct files alone do not prove interface or resource compatibility.
- Read-only preparation does not repair records, release reservations, or create workflow state.

## Testing decisions

Change relevant and unrelated records between preparation and dispatch. Include malformed linked copies, active owners without goal reservations, same/different initiatives, and collection membership changes.

## Scope boundaries

Keep normal tracker validation strict. Narrow action invalidation rather than hiding diagnostics or caching authorization.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

This ticket has no start-time prerequisites.

## Comments
