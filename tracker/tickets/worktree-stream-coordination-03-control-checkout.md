---
blocked_by: []
id: worktree-stream-coordination-03-control-checkout
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 3
title: Resolve an explicit canonical control checkout
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Explorer actions select the main checkout as the control checkout. Source and control copies of tracker records can diverge, and a dedicated control checkout cannot replace main through one explicit designation.

## What to build

An operator designates the canonical control checkout and its publication ref. CLI, explorer, and goal preparation resolve that same identity independently from source and integration checkouts.

## Acceptance criteria

- Resolution distinguishes coordinator execution, canonical control publication, reviewed source, and integration workspace roles.
- An explicit designation replaces the hard-coded main-checkout selection for worktree actions.
- Resolution validates physical checkout identity and the real Git common directory. An equal origin URL alone is insufficient.
- Repository, shared, and mixed storage routes retain their resolved record paths and publication rules.
- Without an explicit designation, the existing main-context behavior remains available through one documented default.
- Missing, ambiguous, moved, unrelated, and unsafe designated checkouts produce scoped errors without fallback to source copies.
- Read-only resolution creates no checkout, branch, directory, or storage migration. Existing history requires explicit approved adoption or repair when identity changes.

## Testing decisions

Resolve from main and linked source checkouts against the same designation. Cover missing main, divergent source copies, mixed routes, moved paths, and no-write reads.

## Scope boundaries

Do not migrate storage or rewrite historical receipt roots. Include essential designation and adoption instructions with this slice.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

This ticket has no start-time prerequisites.

## Comments
