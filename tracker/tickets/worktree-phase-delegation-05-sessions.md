---
blocked_by: 
  - worktree-phase-delegation-06-recovery
id: worktree-phase-delegation-05-sessions
parent: worktree-phase-delegation
schemaVersion: tracker-ticket/v2
sequence: 5
title: Dispatch all five phases into fresh sessions
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Apply the policy and verified launch path to start, review, fix, submit, and finish. Give every phase a fresh authorized worker while the caller retains coordination and result validation. Preserve existing integration policy and approval gates.

## Acceptance criteria

- Each phase receives a distinct new worker run and session. Never resume or reuse an earlier phase session.
- Resolve policy once per prepared dispatch and bind its identity to the launch snapshot. Pass effective model selection and default/phase instructions to the actual worker.
- Keep standard handoff requirements authoritative. Custom instructions cannot remove authorization, source identity, review, result, or cleanup gates.
- Separate dispatcher and worker execution. A worker with an assigned phase authorization executes that operation instead of spawning another worker recursively. Depth alone does not grant authority.
- Use parent start, verified worker launch, one typed result, independent parent validation, acknowledgement, and closure for all five phases. Intermediate checkpoints do not consume final delivery.
- Run finish from the surviving context checkout, not the source worktree that it can remove. Keep execution cwd separate from source identity.
- Keep tasks, goal preparation, and goal coordination in the caller. Goal dispatch counts and reservations cover the actual mutating phase attempts.
- Preserve human approval gates and repository integration policy. Direct finish workflows do not gain a mandatory submit step.
- Update continue and goal recovery instructions to observe active workers and reconcile existing effects instead of duplicate dispatch.
- Add focused five-phase dispatch checks and the instructions required to use each changed phase.

## Proposed file changes

Paths are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

- SKILL.md: require fresh workers for all five phases and remove submit's no-child exception.
- references/playbooks/start.md, review.md, fix.md, submit.md, and finish.md: policy, handoff, launch, verification, result, and closure procedures.
- references/playbooks/continue.md and goal.md: shared dispatch behavior.
- references/goal-recovery.md: observation, reservations, and recovery behavior.
- references/receipts.md and references/concurrency.md: authorization and checkpoint/cleanup boundaries.
- Add or extend focused dispatch checks against the supported execution interface.

The direct blocker supplies safe receipt and removed-source support before submit and finish gain new workers.

## Verification

Exercise all five phase entrypoints with distinct worker identities. Verify selected models and instructions, recursion prevention, parent result validation, direct integration without submit, blocked outcomes, and normal worker/resource closure.

## Comments



- Review FAILURE at 2026-12-15T21:24:18.698Z. Reviewed commit `a7adcdb6e936390d78f74570046c35e50137d184`, tree `56f1a9345186cd5e73302a9933aeb1d4fe4483de`. [Review artifact](../../workflows/worktree-phase-delegation-05-sessions/artifacts/reviews/review-review-result-0006.md).

- Review SUCCESS at 2026-12-15T22:42:01.772Z. Reviewed commit `c7f279c2b0bfde9c241010243f410517bb95e361`, tree `52487ac694d45808f049aee77ea3fce225db8d36`. [Review artifact](../../workflows/worktree-phase-delegation-05-sessions/artifacts/reviews/review-review-result-0012.md).
