---
blocked_by: []
id: worktree-stream-coordination-02-cleanliness-gates
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 2
title: Apply operation-specific cleanliness gates
triage: ready-for-agent
type: bug
work_status: unclaimed
---

## Problem

Agents can treat unrelated dirt in the coordinator checkout as a reason to stop an independent source phase. Current cleanliness requirements do not identify one consistent operation boundary.

## What to build

Each operation evaluates only the checkout and paths that it reads or changes. Read-only work, independent dispatch, and scoped metadata writes can proceed beside unrelated dirt.

## Acceptance criteria

- Inspection, goal preparation, and phase dispatch do not stop solely because the coordinator checkout has unrelated changes.
- Review, submit, and new integration still require the exact clean reviewed source. Relevant source changes invalidate the review.
- Authorized implementation and partial-fix recovery preserve dirty partial source and the existing approval boundary.
- An operation that cannot safely update a checkout stops only that operation. Its result identifies the checkout, conflicting paths, ownership evidence, and supported isolation or recovery action.
- Dirty or unreadable policy and tracker inputs receive relevant validation. Unrelated files do not become configuration errors.
- No gate discards, stashes, silently commits, or resets another owner's changes.

## Testing decisions

Exercise clean source beside dirty main, dirty reviewed source, recoverable partial source, relevant configuration changes, and an unsafe target update. Assert exact operation outcomes and unchanged unrelated state.

## Scope boundaries

Keep review freshness and busy-resource guards. This ticket does not remove target-checkout mutation from finish.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

This ticket has no start-time prerequisites.

## Comments
