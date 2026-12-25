---
blocked_by: 
  - worktree-stream-coordination-11-concurrency-acceptance
id: worktree-stream-coordination-12-documentation
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 12
title: Document the complete coordination workflow
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Operators and agents need one consistent explanation of canonical control, ticket ownership, dirty-check boundaries, publication, integration, and recovery.

## What to build

Skills, guides, README content, documentation website pages, and examples describe the delivered concurrent workflow without conflicting main-clean or global-commit instructions.

## Acceptance criteria

- Document the operator, coordinator, worker, control publisher, and integrator responsibilities and their separate authorities.
- Document designation, explicit adoption or storage-change approval, default behavior, source identity, and repository/shared/mixed routes.
- Document scoped commits, operation-specific dirty gates, duplicate-owner conflicts, publication outcomes, accepted-target integration, and stale-observation recovery.
- Explain local-main lag, pending PRs, partial publication, takeover, dirty/busy cleanup refusal, and post-removal receipt reconciliation.
- Remove conflicting instructions across owning skills and examples. Preserve exact-source review, historical receipts, explicit approvals, and resource guards.
- Validate documented commands and links against delivered behavior. Validate actual rendered website pages when those pages change.
- Use existing documentation surfaces. Do not create a new website or defer essential instructions from earlier implementation slices.

## Testing decisions

Run the documented command examples against disposable configured repositories. Validate link destinations and changed rendered documentation surfaces.

## Scope boundaries

This is the initiative-wide completeness pass. Each earlier ticket includes the instructions required to use and validate its behavior.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

- [Exercise concurrent streams and interrupted publication end to end](worktree-stream-coordination-11-concurrency-acceptance.md)

## Comments
