# Independent worktree review

Review the delegated lifecycle and recovery changes for maintainers. Date: 2026-12-14T06:00:12.846Z.

Contents: [Overview](#overview), [Frozen source and scope](#frozen-source-and-scope), [Validation](#validation), [Standards](#standards), [Spec](#spec), [Independent session evidence](#independent-session-evidence), [Verdict](#verdict).

## Overview

Verdict: FAILURE. Standards: two blocking hard failures, no heuristic smells. Spec: two blocking requirements failures. Both axes remain separate; they share one ownership defect. Fix the blocking findings before a new review.

Ticket: `tracker/tickets/worktree-phase-delegation-06-recovery.md`. Specification: `tracker/initiatives/worktree-phase-delegation/index.md`.

## Frozen source and scope

- **Source branch:** `feature/worktree-phase-delegation-06-recovery`.
- **Base branch:** `master`.
- **Source commit:** `be5ef66e9335ce625624d0c70108942e5477e340`.
- **Source tree:** `58b7d57d8dc6facbfe938ac6c7312421aeee595b`.
- **Review base commit:** `b9f8045194ffe5fcc4b6df268cb5cf153dbdf5be`.
- **Source workspace:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`.
- **Diff:** `git diff b9f8045194ffe5fcc4b6df268cb5cf153dbdf5be...be5ef66e9335ce625624d0c70108942e5477e340`. Committed changes only. Commit: `be5ef66e feat(worktree): recover worktree-phase-delegation-06-recovery`.

Exact changed scope from `events/implementation-0002.yaml`:

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/contracts.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/delegated-phase-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/finish-authorization-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/launch-policy-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/capture-policy.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-context.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-contract.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts`

Affected contracts:

- `worktree-receipt/v4`
- `worktree-phase-context/v2`
- `worktree-delegated-phase/v1`
- `worktree-launch-policy/v1`
- `worktree-finish-authorization/v1`
- `muxer-model-check/v1`
- `muxer-resources/v2`
- `result-delivery/v2`
- `retained worktree-receipt/v1-v3 readers`
- `recovery side-effect reconciliation`

## Validation

No repository source or tests changed. Review covered the ticket acceptance criteria, actual changes, and affected writer, history, inspection, recovery, policy and model consumers. Recorded implementation checks were context, not new proof.

Focused checks ran on the exact source commit and tree above:

### Check 1

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.test.ts","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts"]
```

Exit code: 0. 48 tests passed; 184 assertions. Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/receipt-recovery.log`.

### Check 2

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts","--test-name-pattern","delegated submit|finish checkpoints retain|policy capture"]
```

Exit code: 0. 3 tests passed; 36 assertions; 69 filtered out. Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/delegated-delivery.log`.

### Check 3

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts","--test-name-pattern","active .*worker"]
```

Exit code: 0. 2 tests passed; 9 assertions; 28 filtered out. Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/worker-inspection.log`.

### Check 4

```json
["/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts","validate","--skill","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree"]
```

Exit code: 0. Owner manifest and definition discovery passed. This does not validate runtime content. Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/owner-contracts.json`.

### Check 5

```json
["mise","exec","--","bun","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/standards-repro.ts"]
```

Exit code: 0. Both Standards failures reproduced: invalid history accepted and active ownership overwritten. Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/standards-repro.log`.

### Check 6

```json
["mise","exec","--","bun","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/spec-repro.ts"]
```

Exit code: 0. Both Spec failures reproduced at the domain generator/inspection boundaries. Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/spec-repro.log`.

### Check 7

```json
["mise","exec","--","bun","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/reader-probe.ts"]
```

Exit code: 0. Writer evidence rejection and reader history acceptance reproduced. Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/reader-probe.log`.

The existing tests pass, but the isolated negative cases expose the blocking failures. The removed-source reproduction tests `generateReceipt`; it does not claim a real unauthorized finish mutation or end-to-end unbound writer publication. No live push, pull request, merge or cleanup operation ran.

LSP references were unavailable because the server could not locate TypeScript. The known unrelated bundle-wide type errors were not rerun or changed. The real workflow inspector reported valid history and the exact clean reviewed commit/tree during investigation. No applicable recovery ADR exists; findings use NO ADR.

## Standards

Hard standard failures (paths below are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/):

STD-1 — High — NO ADR — scripts/write-result.ts:193; scripts/phase-evidence.ts:78-83. Standard: references/contracts.md, Publication, requires CLI, recovery and explorers to share validated history; references/receipts.md, Delegated submit and finish, requires separate shutdown evidence. The new evidence validator runs only during publication. The affected reader, scripts/workflow.ts:269-277,303, checks artifact bytes and old diagnostics but never calls it. An isolated reproduction loaded a v4 delegated submit result/completion without launch/model/shutdown references: loadTicketWorkflow returned historyValid:true and no error, while validatePhaseEvidence rejected the same completion for missing worker_shutdown_ref. Blocking: recovery accepts history that violates the new lifecycle contract. Required change: apply the same phase-evidence and ancestor-chain validation during normal history inspection, preserving historical exceptions. Validation: mise exec -- bun /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/standards-repro.ts; add corresponding inspect.test.ts rejection cases.

STD-2 — High — NO ADR — scripts/inspection.ts:53-55. Standard: references/receipts.md, Shared recovery decision, requires observation of a known live owner; muxer-subagents/SKILL.md, Owned resources at phase handoff, requires preserving unrelated resources and rejects cwd as ownership proof. After line 41 detects an active source-worktree marker, line 55 overwrites ownership with inactive when one recorded worker has stopped. That observation cannot establish that a different session no longer owns the source. The isolated reproduction supplied an active working marker plus a stopped recorded worker; inspection returned ownership:inactive and recovery mode:reconcile instead of observe. Blocking: recovery can proceed despite independent active-owner evidence. Required change: preserve active ownership when any independent observation is active; retain per-worker state separately. Validation: mise exec -- bun /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/standards-repro.ts; add the active-marker/stopped-worker case to inspect.test.ts.

Heuristic smells: none reported. Reviewed committed diff be5ef66e and affected writer/history/recovery/model consumers. The isolated reproduction confirmed both failures; no repository source changes or suites run. LSP references were unavailable because the server could not locate TypeScript.

## Spec

Blocking requirements failures (NO ADR):

SPEC-1 — High — mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-context.ts:110. Ticket: ‘Permit a finish child result after source removal through ... explicit authorization, and durable checkpoint evidence. Do not broadly skip source checks.’ authorizeRemovedFinish runs only when a transport handoff exists, not when publishing a delegated child result. An unbound invocation can retain run_id/operation_id and generate source_removed=true without either authorization or a worktree_removed checkpoint. write-result.ts:118 then omits the missing source from repository checks. The separate model/policy validator does not restore the removed-source authorization check. Reproduction generated this result successfully. Blocking: changing transport mode bypasses a required domain safety boundary. Require an assigned handoff for delegated child results and enforce removed-source authorization independently of presentation mode; preserve historical parent/checkpoint publication. Validate: `mise exec -- bun /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/spec-repro.ts`; its first output currently reports true without authorization/checkpoint/handoff. Add a negative unbound-child writer case.

SPEC-2 — High — mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts:55. Ticket: ‘Preserve cleanup’s busy-process and ownership guards.’ Inspection first detects an active source-worktree marker, then overwrites ownership with inactive when the recorded worker has stopped. The marker can belong to another live coordinator or worker; the shutdown record proves only the recorded run stopped. Reproduction supplied an active worktree marker plus a stopped prior worker and returned ownership=inactive. Blocking: recovery loses a known ownership guard and can recommend mutation instead of observation while another owner remains active. Preserve active workspace ownership unless evidence binds that marker to the stopped run. Validate: `mise exec -- bun /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/spec-repro.ts`; its second output currently reports inactive. Add the active-marker/stopped-worker recovery case.

Heuristic smells: none reported. Scope covered the committed lifecycle/recovery changes and affected publisher/inspection consumers, not ticket 05 dispatch or ticket 07 entrypoints. No source changes or full suites. Two isolated reproductions ran successfully. LSP references were unavailable because the server could not locate TypeScript.

## Independent session evidence

The Standards and Spec reviewers used fresh parallel OMP sessions at depth 2. They did not delegate further. Both inherited the live-probed review model. Their delivered report hashes were validated and acknowledged. Each owned pane was closed after result validation. Separate process observations confirmed shutdown for both runs; every registered process was stopped. Retained evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/standards-shutdown.json` and `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0008/spec-shutdown.json`.

No source mutation, ticket mutation, push, merge, projection update, or parent completion is authorized by this review. The parent owns those later boundaries. Historical receipts and artifacts remain unchanged.

## Verdict

FAILURE. Standards: 2 findings; worst severity High (STD-1). Spec: 2 findings; worst severity High (SPEC-1).

