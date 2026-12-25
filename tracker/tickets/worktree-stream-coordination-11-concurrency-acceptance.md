---
blocked_by: 
  - worktree-stream-coordination-06-phase-lifecycle
  - worktree-stream-coordination-07-scoped-observations
  - worktree-stream-coordination-08-scoped-migrations
  - worktree-stream-coordination-10-hosted-recovery
id: worktree-stream-coordination-11-concurrency-acceptance
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 11
title: Exercise concurrent streams and interrupted publication end to end
triage: ready-for-agent
type: enhancement
work_status: unclaimed
---

## Problem

Owner-level checks do not alone prove that separate agents can complete independent streams without altering the coordinator checkout or duplicating effects.

## What to build

A focused acceptance harness runs multiple independent stream lifecycles through real command boundaries. It proves ownership, publication, integration, and recovery behavior together.

## Acceptance criteria

- Two tickets in one initiative and tickets in different initiatives progress concurrently with a dirty coordinator checkout.
- Two coordinators racing for the same ticket produce one active authorization. A stale owner cannot publish later effects.
- Concurrent review comments and control publication preserve both histories and unrelated staged/file state.
- An advanced target preserves a valid unchanged-source review and requires a newly validated integration candidate.
- Interruption after receipt write, commit, push, host merge, tracker completion, and cleanup recovers only the missing boundary.
- Relevant observation or migration changes stop the affected operation. Unrelated edits do not stop independent streams.
- The harness compares original historical receipt bytes and user HEAD/index/file bytes before and after each protected scenario.
- Each scenario uses disposable resources and deterministic synchronization. Reports name exact commands, observed evidence, coverage gaps, and retained resources.

## Testing decisions

Use focused integration fixtures and real local command processes. Keep hosted interactions isolated behind the owning host seam unless an authorized live acceptance run is available.

## Scope boundaries

Add consumer-visible multi-stream scenarios, not source-text or wiring assertions. Do not replace the regression checks delivered by earlier slices.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

- [Use the control publisher throughout phase lifecycles](worktree-stream-coordination-06-phase-lifecycle.md)
- [Refresh only action-relevant observations](worktree-stream-coordination-07-scoped-observations.md)
- [Scope tracker migrations to affected records](worktree-stream-coordination-08-scoped-migrations.md)
- [Recover hosted integration and cleanup without local-main synchronization](worktree-stream-coordination-10-hosted-recovery.md)

## Comments
