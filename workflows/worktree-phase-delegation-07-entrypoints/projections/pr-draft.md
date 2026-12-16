---
receipt_id: fix-result-7734d999-fd33-4681-974d-4624c19b1fcd
schemaVersion: worktree-pr-draft/v1
source_commit: 15278697b6be673c6b3e292e1ca6fcf87162f904
source_tree: 1a0f2681628b6dcf0bd7b35348d405a2f42ab0b0
title: Entrypoint fix acceptance boundary
type: Reference
workflow_id: worktree-phase-delegation-07-entrypoints
---

# Apply phase policy through explorer, goal, and review

## Current result

The fix phase is blocked. Findings STD-1 and S1 remain unresolved. Both findings have high severity and NO ADR.

## Ticket and source

Ticket: [worktree-phase-delegation-07-entrypoints](tracker/tickets/worktree-phase-delegation-07-entrypoints.md).
Initiative: [worktree-phase-delegation](tracker/initiatives/worktree-phase-delegation/index.md).
Branch: worktree-phase-delegation-07-entrypoints. Base: master.
Source commit: 15278697b6be673c6b3e292e1ca6fcf87162f904.
Source tree: 1a0f2681628b6dcf0bd7b35348d405a2f42ab0b0.

The source remains unchanged. This attempt changed no product files.

## Problem and implementation

Explorer actions must reach fresh policy-controlled workers without changing the initiating model.
The existing implementation binds confirmation to canonical policy, routes, caller activation, and model selection.
It also preserves independent review and goal accounting.
The [source-bound implementation draft](workflows/worktree-phase-delegation-07-entrypoints/artifacts/snapshots/pr-draft-start-result-af754123-77c8-4e16-8953-af37022c6db2-validated.md) contains the implementation file list.

## Native observation

Pi 0.83.0 opens the real tracker modal through `/shared-context` under Bun 1.4.4.
The successful invocation runs the installed Pi `dist/cli.js` directly with Bun.
It loads the source explorer and model-runtime extensions explicitly.
The [native protocol record](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0014-7734d999/pi-bun-session-native.json) contains the exact command and terminal responses.
The [terminal snapshot](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0014-7734d999/pi-bun-explorer-snapshot.txt) shows the tracker modal.

Pi also reports `No models available. Use /login to log into a provider via OAuth or API key.`
This observation does not establish model-bound confirmation, coordinator prompt delivery, or verified worker selection.
The session closed through termscope with exit code 0.

## Remaining findings and scope blocker

STD-1 and S1 require native acceptance for start, review, fix, submit, and finish.
They also require policy-change rejection, initiating-model preservation, and actual fresh-worker model evidence.
None of those native acceptance cases passed in this attempt.
The [acceptance record](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0014-7734d999/acceptance.json) records each blocked case separately.

The retained OMP loader rejects `@earendil-works/pi-tui` before explorer creation.
Supported OMP integration requires changes across `index.ts`, `explorer.ts`, `modal.ts`, `onboarding.ts`, and `terminal-text.ts`.
That work also includes the project-filter `Input` component and native keyboard behavior.
This attempt did not perform that broader UI migration.

The retained Node-hosted Pi failure reaches `Bun.TOML.parse` in shared-context configuration.
Worktree policy parsing also uses `Bun.TOML.parse`.
Direct Bun execution avoids that observed prerequisite without a source patch.
Full acceptance still needs a supported model-backed coordinator session.
This attempt did not inspect, copy, change, or provision credentials.

## Validation

| Check | Result |
|---|---|
| Six scoped consumer test files | 73 passed, 0 failed, 288 assertions |
| Actual Pi explorer through `/shared-context` | Tracker modal observed |
| All five native phase actions | Blocked before model-bound confirmation and worker launch |
| Native policy-change reconfirmation | Not reached |
| Initiating and actual worker model preservation | Not established |
| Own released runtime probe | openai-codex/gpt-6.1-sol, revision 1, exact released activation |
| LSP definition request | Failed because no valid TypeScript installation was available |

The [consumer log](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0014-7734d999/consumer-checks.log) records the scoped test run.
Fixture success is not native explorer acceptance.
The first termscope exec attempt timed out after 15 seconds without a snapshot.
The subsequent session-protocol observation produced the native snapshot.

## Review and recovery history

The [independent review](workflows/worktree-phase-delegation-07-entrypoints/artifacts/reviews/review-review-0008.md) returned FAILURE on the unchanged source.
Review result: review-result-3bfb7166-42f5-4002-905d-b49a2e796f92.
Parent review completion: review-complete-0010.
The earlier local reviews remain implementation-local evidence, not an independent phase verdict.

This attempt consumes fix-blocked-0012 and recovery-approved-0013 through fix-recovery-0014.
The exact released worker activation passed an independent live probe before worker authorization.
Run: 7734d999-fd33-4681-974d-4624c19b1fcd.
Operation: a12b7b9c-0032-49bc-a0d8-03bba385634d.
Result: [fix-result-7734d999-fd33-4681-974d-4624c19b1fcd](workflows/worktree-phase-delegation-07-entrypoints/events/fix-result-7734d999-fd33-4681-974d-4624c19b1fcd.yaml).

The [canonical inspection](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0014-7734d999/publication-inspection.json) uses the surviving publication checkout.
The separate source-local inspection found no local receipt history and did not authorize any action.

## Publication and resource boundaries

No ticket state changed. No phase worker was recursively dispatched.
No merge, push, submit, ticket completion, or source removal occurred.
No native acceptance success is claimed.
The [resource observation](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0014-7734d999/resources-owned-native-closed.json) preserves process ownership evidence.
The parent still owns result validation, acknowledgement, worker shutdown, and recovery decisions.

## Next decision

An authenticated supported coordinator can establish native acceptance through the existing Bun-hosted Pi surface.
Alternatively, explicit scope approval can permit the OMP explorer migration.
The current review FAILURE remains authoritative. This blocked fix does not authorize integration or fresh review.



## Dispatcher acceptance

[fix-complete-0015](../events/fix-complete-0015.yaml) accepts this blocked result. Delivery acknowledged; owned worker shutdown confirmed. The dispatcher independently passed all 73 scoped consumer tests. Findings STD-1 and S1 remain unresolved. Source unchanged and preserved. No integration or remote publication occurred.
