---
receipt_id: implementation-0002
schemaVersion: worktree-pr-draft/v1
source_commit: a7adcdb6e936390d78f74570046c35e50137d184
source_tree: 56f1a9345186cd5e73302a9933aeb1d4fe4483de
workflow_id: worktree-phase-delegation-05-sessions
---

# Fresh workers for five worktree phases

## Summary

Add a shared verified dispatch boundary for start, review, fix, submit, and finish. Bind each fresh operation to its start, policy snapshot, observed worker, typed result, and independent parent closure. Keep finish in the surviving context checkout. Keep direct integration and caller-owned goal coordination.

## Problem

Submit ran in the caller. Start, review, and fix did not use the shared policy-bound verified launch path. All five phases need one explicit dispatcher/worker boundary.

## Implementation

- Add dispatch.ts launch, worker, validate, and accept commands.
- Reuse the muxer verified launcher, policy capture, receipt writer, and result-delivery owner.
- Refuse recursive phase dispatch, wrong authorization, changed source, model mismatch, duplicate final publication, and unconfirmed shutdown.
- Retain goal reservation identity and recover active/result-bearing attempts without duplicate launch.
- Update the five phase playbooks, continue, goal recovery, receipts, and concurrency instructions.

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/contracts.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/delegated-phase-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/receipt-v4.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/capture-policy.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/dispatch.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-context.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.fixture.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-contract.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/concurrency.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/dispatch.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/goal-recovery.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/continue.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/finish.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/fix.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/goal.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/review.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/start.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/submit.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/SKILL.md`

## Validation

- 83 behavior checks passed.
- 4 selected writer/policy checks passed.
- Scoped TypeScript compilation passed.
- Contract manifest and definitions passed.
- Bundle-wide typecheck remains non-green on unrelated browser, report, cleanup, and historical test typing errors. No unrelated fixes were made.

The five-phase fixture uses live local runtime sockets and real selection/release/result/artifact validators. Its process creation, inspection inventory, and shutdown observations are controlled fixtures. It does not claim five provider-backed production sessions or actual Tern pane closure.

## Review and merge

Independent review completed with FAILURE. No merge, push, ticket completion, or source cleanup occurred.

## Questions

No implementation question remains. The parent validated the source and handoff, acknowledged delivery, and confirmed worker shutdown.

## Canonical references

- Ticket: tracker/tickets/worktree-phase-delegation-05-sessions.md
- Start: workflows/worktree-phase-delegation-05-sessions/events/start-0001.yaml
- Implementation: workflows/worktree-phase-delegation-05-sessions/events/implementation-0002.yaml
- Code commit: c1c4108709cde2d5ffb53df97335586268c57160
- Instructions commit: a7adcdb6e936390d78f74570046c35e50137d184
- Launch policy: workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/launch-policy-start-0001.json
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/worker-model-implementation-0002.json
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/validation-behavior-implementation-0002.log
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/validation-writer-implementation-0002.log
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/validation-typecheck-implementation-0002.log
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/typecheck-config-implementation-0002.json
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/validation-contracts-implementation-0002.json


## Review history

- review-result-0006: FAILURE for a7adcdb6e936390d78f74570046c35e50137d184. Standards: 2 blocking findings. Spec: 4 blocking findings; one issue appears in both axes.
- Artifact: workflows/worktree-phase-delegation-05-sessions/artifacts/reviews/review-review-result-0006.md
- Start: workflows/worktree-phase-delegation-05-sessions/events/review-start-0005.yaml
- Result: workflows/worktree-phase-delegation-05-sessions/events/review-result-0006.yaml
- Completion: workflows/worktree-phase-delegation-05-sessions/events/review-complete-0007.yaml
- Parent validation: 83 tests passed; zero failures; 474 assertions.
- Resolved findings: none. Remaining finding IDs: STD-01, STD-02, SPEC-01, SPEC-02, SPEC-03, SPEC-04. Full findings remain only in the review artifact.
- Merge status: not merged; not pushed; ticket remains claimed.
- Next action: fresh fix worker after shared inspection.
