---
title: Independent worktree review
type: Concept
---

# Independent worktree review

## Verdict

FAILURE. Standards has one Medium blocking hard violation and one Low nonblocking heuristic. Spec has no findings.

Timestamp: 2026-12-14T12:20:29.254Z.

## Frozen source and scope

- Ticket: `tracker/tickets/worktree-phase-delegation-06-recovery.md`; backend `local-markdown`.
- Source branch: `feature/worktree-phase-delegation-06-recovery`. Base branch: `master`.
- Source commit: `f9620aff122a721003519c083432338ece9162a7`.
- Source tree: `301245c8fa72d3c5eb5eae38d5d778ae722b1259`.
- Review base commit: `c52e0fad0225d161007b4d08028724faf8be1584`.
- Frozen source checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`.
- Publication checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`. Both checkouts share the same real Git common directory.
- Cumulative committed diff: `git diff c52e0fad0225d161007b4d08028724faf8be1584...f9620aff122a721003519c083432338ece9162a7`.
- Commits: `be5ef66e`, `d719a60d`, `40a24b62`, `f9620aff`. This review does not reduce scope to the latest fix.

### changed_scope

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts`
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
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts`

### affected_contracts

- `worktree-receipt/v4`
- `worktree-phase-context/v2`
- `worktree-delegated-phase/v1`
- `worktree-launch-policy/v1`
- `worktree-finish-authorization/v1`
- `muxer-run/v2`
- `muxer-resources/v2`
- `muxer-model-check/v1`
- `agent-model-state/v1`
- `result-delivery/v2`
- `retained worktree-receipt/v1-v3 readers`
- `recovery side-effect reconciliation`

## Inputs and coordination

Consumed fix-result-0024, fix-complete-0025, review-start-0026, artifacts/snapshots/pr-draft-fix-result-0024.md, projections/pr-draft.md, and artifacts/snapshots/review-assessment-0026.json under the resolved workflow. Prior review-result-0021 and its review artifact remain historical findings, not current truth. STD-5 and STD-6 were assessed independently.

Shared-context resolved the canonical ticket, workflow and evidence from the publication checkout. Alignment, repository and shared roots equal that checkout. Alignment, tickets, initiatives, workflows and sources use repository storage. Evidence inherits workflows. All workflow writes stay outside frozen source.

The parent retains ownership after explicit review authorization. Its assessment reports prior fixer shutdown, no direct blockers and no reservations. The inventory remains incomplete because of unrelated damaged journals, stale linked copies and the missing recovery-05 overlap. This uncertainty does not approve integration or authorize changes to another stream. Base advancement never repins reviewed source.

The only indexed ADR concerns Pi Ink cleanup. No recovery ADR applies.

## Validation

The reviewer ran 121 focused tests with 2,497 assertions. All passed. The Spec session independently ran 2 tests with 27 assertions. The scoped production compiler and both owner contract manifests passed. No whole suite ran.

LSP could not initialize because its TypeScript installation was unavailable. Static import/caller tracing and the production compiler supplied navigation and type checks.

The Standards session ran an isolated 19-case owning-consumer probe. The reviewer read the probe and reran all 19 cases. Both runs confirmed STD-7. Probe exit 0 means the diagnostic matched observed behavior; it does not mean the product passed the two invalid-acceptance cases. The probe uses actual loadTicketWorkflow, recoveryDecision and write-result.ts parent completion, with no remote mutations. It preserves prior event bytes. Evidence: `artifacts/evidence/review-result-0027/standards-consumer-probe.ts`, `standards-consumer-final.log` and `reviewer-consumer-confirmation.log`.

Each check below ran in `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery` and binds to source commit `f9620aff122a721003519c083432338ece9162a7`, tree `301245c8fa72d3c5eb5eae38d5d778ae722b1259`.

### Check 1

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.test.ts","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts"]
```

Exit 0. 48 tests passed; 184 assertions. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/integration-0.log`.

### Check 2

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts","--test-name-pattern","active .*worker|stopped .*worker|delegated .*evidence|phase evidence"]
```

Exit 0. 9 tests passed; 315 assertions. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/integration-3.log`.

### Check 3

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts","mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-publication.test.ts","mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts"]
```

Exit 0. 40 tests passed; 368 assertions. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/integration-5.log`.

### Check 4

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts","--test-name-pattern","declared delegated"]
```

Exit 0. 2 tests passed; 202 assertions. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/integration-1.log`.

### Check 5

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts","--test-name-pattern","finish checkpoints retain"]
```

Exit 0. 1 tests passed; 238 assertions. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/integration-2.log`.

### Check 6

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts","--test-name-pattern","owning .* validation blocks"]
```

Exit 0. 5 tests passed; 892 assertions. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/integration-4.log`.

### Check 7

```json
["mise/conf.d/devtools-agent/bundles/developer/node_modules/.bin/tsc","--noEmit","-p","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/tsconfig-production.json"]
```

Exit 0. Static validation passed. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/production-types.log`.

### Check 8

```json
["/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts","validate","--skill","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree"]
```

Exit 0. Static validation passed. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/worktree-contracts.json`.

### Check 9

```json
["/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts","validate","--skill","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents"]
```

Exit 0. Static validation passed. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/muxer-contracts.json`.

### Check 10

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts","--test-name-pattern","delegated submit|policy capture|generated v1 identity|owning start/result/inspection preserve|retained v3|current v4 child|v2 output requires"]
```

Exit 0. 10 tests passed; 202 assertions. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/retained-policy.log`.

### Check 11

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts","--test-name-pattern","removed source permits|submission verification|historical v1|checksum-bound history|start written|blocked CLI"]
```

Exit 0. 6 tests passed; 96 assertions. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0027/recovery-callers.log`.


### integration_checks

The six exact declared commands remain unchanged in the result receipt. Checks 1-6 above correspond to the original integration checks in execution order 0, 3, 5, 1, 2, 4. All six passed. Additional checks cover policy capture, retained v1-v3 delivery, reader callers, submission verification, source removal and blocked recovery.

## Independent sessions and shutdown

Standards and Spec ran concurrently in fresh depth-2 OMP sessions through muxer-subagents. Both inherited the reviewer's live verified openai-codex/gpt-6.1-sol selection. Startup and released records bind independent worker activation identities. No earlier axis pane was reused.

- Standards: run `93176e92-81f2-43d7-8285-76d6ba593cdc`; pane `4118873636866`; session `01a27475-e3d5-7479-b412-02996a52e841`.
- Spec: run `ddefbf50-34fe-4bba-bf97-7337fc4f5e50`; pane `4127463571458`; session `01a27475-e41b-704e-a0fa-24c54373cc6e`.

The reviewer validated each typed report and transport hash before acknowledgement. Resource observations precede and follow owned pane closure. Both final observations confirm two stopped owned processes and confirmed shutdown. The parent owns closure of this reviewer.

The first launch request rejected an incomplete native selector before allocation. Corrected verified launches used fresh sessions. A handoff path interpolation error was corrected by explicit IPC messages before either report completed. Neither event changed product source.

## Standards

FAILURE. The cumulative diff has one Medium blocking hard violation and one Low nonblocking heuristic. The review covers tracker/tickets/worktree-phase-delegation-06-recovery.md at f9620aff122a721003519c083432338ece9162a7. NO ADR: the index contains only the unrelated Pi Ink cleanup decision. Source citations below use the worktree skill directory.

### STD-7 — Medium, blocking hard violation

NO ADR — No recovery ADR applies; the indexed Pi Ink cleanup ADR is unrelated: removed-source authorization can be bypassed.

- [mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts:114] scripts/phase-evidence.ts:114 invokes removed-source authorization only when source_removed === true. scripts/workflow.ts:280-284 permits unavailable historical source roots. A declared v4 delegated finish result can state worktree_removed:true, omit or falsify source_removed, and bypass authorization and the removal checkpoint. This violates references/receipts.md, Delegated submit and finish, and references/contracts/finish-authorization-v1.json:18. These rules require exact authorization bytes, frozen objects, repository identity and a same-worker checkpoint for removed-source child delivery.

The independent actual-consumer probe supplies valid policy/model evidence, an absent source checkout, worktree_removed:true, and no authorization or checkpoint. With source_removed:true, history is invalid and next parent completion fails. With source_removed absent or false, loadTicketWorkflow reports historyValid:true and no diagnostics. recoveryDecision selects finish/reconcile. Actual write-result.ts then publishes phase-complete with valid stopped-worker evidence, exit 0. All existing events remain byte-identical. These are explicitly delegated results, not retained unmarked parent finish records. Validate durable removal claims independently of this optional flag. Reject missing or inconsistent removal evidence before history interpretation and subsequent publication.

### STD-H1 — Low, nonblocking heuristic

 possible Duplicated Code. scripts/phase-evidence.ts:39-40 and :63-65 repeat input/output artifact lookup. The hunk repeats '[...(Array.isArray(receipt.inputs) ? receipt.inputs : []), ...(Array.isArray(receipt.outputs) ? receipt.outputs : [])]' and '.find(entry => entry?.ref === ...)'. One private lookup helper can prevent future divergence. No hard rule requires this refactor.

STD-5 and STD-6 are resolved in their reported forms. The probe independently rejects nine mixed/unknown/missing policy/check/state identities and six capture failures, including calendar-invalid and after-worker timestamps. The valid prelaunch control passes. Owning authorization/content validators and retained-version controls received static review. Parent-owned integration matrices were not duplicated.

Validation: standards-consumer-probe.ts completed 19 cases in 6.24 seconds. Its bug cases document invalid acceptance, not product acceptance. LSP references failed because TypeScript is unavailable. No product source or historical bytes changed.

## Spec

PASS. No missing, partial, incorrect, or unrequested behavior found in the cumulative diff for tracker/tickets/worktree-phase-delegation-06-recovery.md, acceptance criteria and Verification. Reviewed feature/worktree-phase-delegation-06-recovery against master at the supplied base.

Source citations below are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

The requirement to ‘Validate matching start/result/completion relationships’ is covered by scripts/receipt-diagnostics.ts:15-57. Delegated results require matching starts or same-attempt finish checkpoint chains, exact source identity, and matching completion status.

‘Store a launch-policy snapshot before launch’ and separate observed worker identity are implemented by scripts/capture-policy.ts:28-46 and scripts/phase-evidence.ts:79-123. Complete instructions stay in immutable artifacts. Hash-bound receipts retain policy, worker evidence, and independent shutdown evidence. Owning validators reject unsupported identities and invalid content. Capture timestamps must be valid calendar dates and precede both the matching start and worker observation.

‘Reconciliation, not a new push, pull request, or merge’ is preserved by scripts/recovery.ts:59-76 and scripts/inspection.ts:103-121,151-235. Recorded run/session observation does not depend on source cwd; active workspace ownership remains authoritative (inspection.ts:40-55). Pending PR, uncertain integration, publication, and cleanup states remain explicit. Inspection does not repeat remote mutations.

Removed-source delivery requires the assigned handoff, exact authorization, same-worker removal checkpoint, physical repository identity, and frozen Git objects (scripts/phase-context.ts:55-60,134-148; scripts/phase-evidence.ts:146-169). Intermediate parent-event checkpoints do not fill the final transport slot. Parent completion separately requires confirmed stopped processes after the result (phase-evidence.ts:115-121). Cleanup guards remain unchanged.

Historical v1-v3 readers remain separate and do not rewrite retained bytes. Inspected consumer matrices exercise invalid identities/content/timestamps through actual history, recovery, and next publication, with valid and retained controls (scripts/delivery-integration.test.ts:787-828,1297-1468,1497-1591; scripts/inspect.test.ts:1235 onward).

Consumed publication fix-result-0024, fix-complete-0025, the immutable PR-draft snapshot, and its current projection. Their current source bindings match this review; prior verdicts were not adopted.

Independent verification: focused policy capture and delegated submit delivery tests passed: 2 tests, 27 assertions, 0 failures. LSP initialization failed because TypeScript was unavailable; static caller tracing supplied navigation. Parent owns the declared integration matrices. No live push, merge, PR, or cleanup ran.

ADR: none applies. The sole indexed ADR concerns Pi Ink cleanup, not delegated worktree recovery.

Verdict: PASS; 0 blocking findings. Timestamp: 2026-12-14.

## Per-axis totals

| Axis | Hard findings | Heuristics | Blocking | Worst severity |
|---|---:|---:|---:|---|
| Standards | 1 | 1 | 1 | Medium |
| Spec | 0 | 0 | 0 | None |

The reports remain separate. The aggregate verdict is FAILURE because STD-7 remains blocking. STD-H1 alone would not block completion.

## Preservation and next boundary

Before and after review, source status was clean and source branch, commit and tree matched the frozen handoff. No source, test, configuration, catalog, ticket or generated-view edits occurred. No source commits, live push, merge, PR operation or cleanup ran. The new review and its checksum-bound evidence live only in the publication checkout. Historical events remain unchanged.

Parent validation, acknowledgement, reviewer shutdown, completion0028, ticket comment and any subsequent phase remain parent-owned. The current blocking finding requires a fresh authorized fix; this review does not authorize integration.

