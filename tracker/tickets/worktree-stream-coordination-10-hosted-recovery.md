---
blocked_by: 
  - worktree-stream-coordination-09-direct-integration
id: worktree-stream-coordination-10-hosted-recovery
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 10
title: Recover hosted integration and cleanup without local-main synchronization
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Hosted finish requires a clean local base synchronization before tracker publication and cleanup. That requirement couples verified remote acceptance to unrelated user changes.

## What to build

Hosted finish and recovery use exact remote-acceptance evidence without requiring local-main synchronization. Tracker publication and authorized local cleanup resume independently.

## Acceptance criteria

- A verified hosted merge can complete tracker publication beside dirty or lagging local main. The user checkout remains unchanged.
- Hosted integration retains exact PR head/base identity, actual commit/tree/parents, protected checks, approvals, and remote reachability.
- A pending PR remains pending. No result claims merge, ticket completion, or successful finish before the corresponding evidence exists.
- Recovery after a host merge reuses that PR and runs required checks on the actual hosted commit. It does not create another merge.
- Direct and hosted cleanup identify every retained source/candidate resource and validate accepted-target integration through the owning Worktrunk boundary.
- Dirty, busy, reused, unrelated, and uncertain resources remain intact. No alternate deletion or weakened integration check bypasses Worktrunk.
- Cleanup refusal preserves published acceptance and reports only remaining cleanup. Source removal and final worker shutdown remain separate observations.
- A missing terminal receipt after verified cleanup can be reconciled from durable evidence without recreating source or repeating publication.

## Testing decisions

Exercise pending and merged PR paths, dirty/lagging main, actual-commit check failure, cleanup refusals, removed source, retained failed candidates, and interruption at each recovery boundary.

## Scope boundaries

Use the accepted-target identity and evidence from ticket 9. Do not bypass host protection, explicit takeover, or cleanup authorization.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

- [Integrate direct workflows without updating dirty main](worktree-stream-coordination-09-direct-integration.md)

## Comments
