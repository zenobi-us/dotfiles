# Review: worktree-phase-delegation-05-sessions

## Verdict

FAILURE

## Identity

- **Timestamp:** 2026-12-15T21:23:06.762Z.
- **Ticket:** tracker/tickets/worktree-phase-delegation-05-sessions.md. Backend: local-markdown.
- **Source branch:** feature/worktree-phase-delegation-05-sessions.
- **Base branch:** master.
- **Review base:** b3a7881f9ced71e4ee4e0a2679b9d83c46a456c6.
- **Source commit:** a7adcdb6e936390d78f74570046c35e50137d184.
- **Source tree:** 56f1a9345186cd5e73302a9933aeb1d4fe4483de.
- **Source checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-05-sessions.
- **Publication checkout:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.
- **Review start:** review-start-0005. Result: review-result-0006. Attempt: 1.

## Scope

The review used the fixed three-dot diff from the review base to the frozen source. It covers all 28 changed files.

- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/contracts.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/concurrency.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/delegated-phase-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/receipt-v4.json`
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

The affected contracts are worktree-phase-context/v2, worktree-receipt/v4, worktree-delegated-phase/v1, verified muxer launch, result delivery, and phase policy. The review traced producers, callers, authorization, source cleanliness, finish removal, recursion, reservations, model selection, and instruction binding.

## Independent axes

Standards and Spec used separate fresh verified OMP sessions. The review keeps each axis and its severity unchanged. The duplicate partial-source finding remains in both axes. No pertinent ADR applies.

- **Standards run:** e623800e-d236-4e25-b218-5fce7f0ee625. Session: 01a27b8c-5f24-7525-8123-57d18094bb26.
- **Spec run:** 73b906e6-fba1-4c53-b98c-8b1a18e92a88. Session: 01a27b8c-5f23-76d9-bc68-d7206e1da100.
- **Closure:** Both axis results passed transport identity/hash checks. Both owned panes closed. Both resource observations report confirmed shutdown. Both results received acknowledgements.

## Standards

### STD-01: Retained release evidence expires before worker authorization

- **Severity:** high. Blocking.
- **File and line:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts:151`.
- **ADR:** NO ADR. No pertinent ADR applies.
- **Description:** The runtime contract requires fresh probes. `authorizeWorker` instead passes the immutable released state to `verifyWorker` before its live probe. `verifyWorker` rejects observations older than five seconds. Therefore, an unchanged worker fails authorization after that interval. This blocks all five phases during normal agent startup and instruction reads.
- **Required change:** Probe the released activation and expected revision first. Pass the fresh state to `verifyWorker`. Keep the original released bytes unchanged as receipt evidence.
- **Validation:** The review probe reproduced the stale-state rejection with a six-second-old release and an unchanged live worker. A fresh probe passed. Add authorization coverage beyond five seconds. Keep rejection coverage for a changed model, revision, session, and activation.
- **Evidence:**
  - Standard: mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md, Delegation interface and Lifecycle channels and limits: use live probes; lifecycle state expires after five seconds for consumers.
  - Producer: runtime/selection.ts releaseWorker writes model-released.json once; readCheck validates retained state at its capturedAt rather than treating it as current state.
  - Consumer: phase-dispatch.ts:151 calls verifyWorker on check.state; line 152 requests the live probe only afterward.
  - Owner enforcement: runtime/model-state.ts verifyWorker calls assertBound(worker, expectedWorker); assertBound defaults to Date.now() and maxAge=5000.

### STD-02: Parent validation rejects supported dirty partial-source closure

- **Severity:** medium. Blocking.
- **File and line:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts:182`.
- **ADR:** NO ADR. No pertinent ADR applies.
- **Description:** `references/receipts.md:181` permits parent closure of received failed or blocked implementation/fix results with dirty partial source. `validateHandoff` rejects every dirty checkout. Because `acceptPhase` calls this validator first, the parent cannot complete or acknowledge these valid outcomes. The new fixture asserts this incompatible rejection.
- **Required change:** Permit dirty source for the existing failed/blocked implementation/fix closure cases. Keep exact branch, commit, tree, history, artifact, and shutdown checks. Require clean source for successful results and frozen phases.
- **Validation:** The review probe generated valid results for implementation/blocked, implementation/failed, fix/blocked, and fix/failed with dirty partial files. Transport accepted each result. Dispatch validation rejected each result. Add end-to-end acceptance coverage that preserves files and records `source_dirty: true`.
- **Evidence:**
  - Standard: mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md:181: the parent can close a received failed or blocked result; the writer permits dirty partial source and records source_dirty from Git.
  - Consumer: phase-dispatch.ts:182 unconditionally rejects observed.dirty before acceptPhase can write parent completion or acknowledge.
  - Existing producer support: phase-context.ts partialResultClosure permits dirty start/implementation/fix completions with failed or blocked child results and records source_dirty.
  - Changed fixture: phase-dispatch.fixture.ts sets dirty=true and requires validateHandoff to reject, including its blocked implementation and fix results.

## Spec

### SPEC-01: Normal start preparation gains a recovery-approval requirement

- **Severity:** high. Blocking.
- **File and line:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts:106`.
- **ADR:** NO ADR. No pertinent ADR applies.
- **Description:** Requirement: "Preserve human approval gates and repository integration policy." The start procedure claims the ticket and creates the worktree before dispatch. The launch recheck sees a claimed ticket or unknown-owner source without receipts. The real recovery decision classifies this prepared initial start as takeover. Line 106 then requires `recovery_authorization`, although no interrupted work exists.
- **Required change:** Retain the authorized initial-start preparation identity across the launch recheck. Distinguish a new caller-owned claim/worktree from unknown existing work. Keep real takeover approval gates.
- **Validation:** A controlled inventory probe used the real recovery decision and launch guard. The prepared claimed/new-source state required takeover approval and launch failed without `recovery_authorization`. Add a real-inspector initial-start case that launches once after normal preparation. Keep unknown pre-existing work blocked.
- **Evidence:**
  - references/playbooks/start.md Process steps 1, 3 and 6 claim/create before dispatch.ts launch.
  - scripts/phase-dispatch.ts:97-106 reinspects and requires recovery_authorization.
  - scripts/inspection.ts:17-20 initializes ownership unknown; :42-57 can establish worker ownership only from an existing run-bearing receipt.
  - scripts/recovery.ts:128-133 selects takeover with requiredApproval for an available unknown-owner workspace or a claimed ticket.

### SPEC-02: Blocked and failed outcomes cannot complete the new parent boundary

- **Severity:** high. Blocking.
- **File and line:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts:182`.
- **ADR:** NO ADR. No pertinent ADR applies.
- **Description:** Requirements: "Use parent start, verified worker launch, one typed result, independent parent validation, acknowledgement, and closure for all five phases." Verification includes "blocked outcomes". Dirty partial-source rejection occurs before result acceptance. Thus, valid blocked/failed implementation and fix results cannot reach parent completion and acknowledgement without source changes or a false missing-result claim.
- **Required change:** Apply the existing partial-source closure rules during handoff validation. Preserve the result source identity and all other checks. Restrict dirty-source permission to failed/blocked implementation and fix results.
- **Validation:** The review probe reproduced rejection for all four phase/status combinations. Add delegated result acceptance after owned-worker shutdown. Preserve the partial files and exact result identity. Keep changed HEAD/branch and dirty successful results rejected.
- **Evidence:**
  - scripts/phase-dispatch.ts:181-183 rejects dirty source for every nonremoved result; :200 runs the same check before acceptance.
  - scripts/phase-context.ts:73-76,125-127 deliberately permits dirty source when closing a blocked/failed implementation/fix result.
  - scripts/delivery-integration.test.ts:723-763 documents and exercises this existing publication/closure contract, but does not use the new acceptPhase path.
  - scripts/phase-dispatch.fixture.ts:160-163 instead asserts dirty rejection while its result status remains blocked.

### SPEC-03: Recovery examines the oldest receipt and permits duplicate dispatch

- **Severity:** high. Blocking.
- **File and line:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts:102`.
- **ADR:** NO ADR. No pertinent ADR applies.
- **Description:** Requirement: "Update continue and goal recovery instructions to observe active workers and reconcile existing effects instead of duplicate dispatch." Production workflow history is newest-first. `resumeEffects` reads `receipts.at(-1)`, which normally identifies the initial start. A latest submit/finish result therefore passes the new-launch guard when remaining operations exist and ownership is inactive. The parent must reconcile that result instead.
- **Required change:** Use the authoritative newest receipt for recovery eligibility. Refuse another worker when the latest usable final result requires parent reconciliation. Keep authorized interrupted-start/checkpoint recovery separate.
- **Validation:** Controlled newest-first histories used the real recovery decision and launch guard for submit and finish. Both existing final results passed the dispatch-refusal guard. The probe stopped before policy capture or process creation. Add zero-spawn coverage for these histories and positive coverage for authorized recovery without a usable result.
- **Evidence:**
  - scripts/workflow.ts:303 assigns chronologicalReceipts(result.receipts).reverse(), so receipts[0] is newest.
  - scripts/inspection.ts:35 uses receipts[0] as latest.
  - scripts/recovery.ts:65 selects reconcile for an existing submit/finish phase-result.
  - scripts/phase-dispatch.ts:100-105 uses receipts.at(-1) to exempt reconcile from the launch refusal.
  - scripts/phase-dispatch.fixture.ts:54 supplies events in insertion order instead of the production newest-first order.

### SPEC-04: Mandatory instructions capture the launch policy twice

- **Severity:** medium. Blocking.
- **File and line:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md:576`.
- **ADR:** NO ADR. No pertinent ADR applies.
- **Description:** Requirement: "Resolve policy once per prepared dispatch and bind its identity to the launch snapshot." The new delegated-phases section requires shared dispatch. Its retained instruction also requires standalone `capture-policy.ts` before the start and launch. Both commands resolve policy and publish `launch-policy-<receipt>.json`. The second exclusive write fails before worker launch.
- **Required change:** Replace the standalone capture instruction for new dispatches with launch-owned capture. Separate any retained/manual compatibility guidance from the new five-phase path.
- **Validation:** Static review traced both mandatory instructions to the same exclusive snapshot writer. The focused fixture also exercises duplicate snapshot refusal. Add a documented-sequence check that resolves policy once and publishes one snapshot, one start, and one worker launch.
- **Evidence:**
  - references/receipts.md:576 requires the new shared dispatch boundary; :580 still requires standalone capture-policy.ts.
  - references/dispatch.md Dispatcher steps 4-5 assign start publication and policy capture to dispatch.ts launch.
  - scripts/phase-dispatch.ts:109,118 resolves policy and calls retainLaunchPolicy unconditionally.
  - scripts/capture-policy.ts:16,23 uses launch-policy-${receipt}.json and rejects an already existing snapshot.

## Validation

The requested five-file behavior command passed: 83 tests, 0 failures, and 474 assertions. It includes 19 removal/history cases plus existing-source and generation controls.

```sh
mise exec -- bun --install=fallback test \
  mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.test.ts \
  mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts \
  mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts \
  mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-policy.test.ts \
  mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/removed-finish-consumer.test.ts
```

The boundary probe passed its assertions and reproduced the stale-release, prepared-start, and newest-first recovery defects. The partial-source probe passed its assertions and reproduced dirty-source rejection for four supported blocked/failed outcomes. Passing these probes proves the defects, not acceptance. Both probes used temporary files outside the frozen source. The first partial-source probe had an incomplete synthetic parent envelope. The corrected probe passed all four cases.

The review consumed the recorded implementation checks without a whole-suite rerun: four selected writer/policy checks, scoped TypeScript compilation, and contract validation. The recorded bundle-wide typecheck has unrelated failures. LSP references were unavailable because the server could not locate TypeScript. Static caller inspection supplied those references.

## Coordination and limits

The parent recorded no hard blockers or ticket reservations and confirmed implementation-worker shutdown. The parent authorized this fresh review through review-approval-0004. Historical noncanonical goal events and the missing unrelated checkout remain unchanged. Source and publication share the real Git common directory.

The five-phase test controls process creation, inspection inventory, and shutdown observations. The boundary probes also control inventory. They use real runtime, receipt, delivery, recovery, or dispatch functions at the stated boundaries. They do not prove five production provider-backed phase launches. This review created no source, test, configuration, or generated-file changes. Publication consists only of this review, its model snapshot, and its result receipt. The parent owns tracker updates, review completion, publication commits, and this review worker's closure.

## Axis summary

Standards: 2 blocking findings. Worst severity: high. Spec: 4 blocking findings. Worst severity: high.

## Next step

The parent must validate this result and complete review closure. Current blocking findings require a fresh fix worker. This review authorizes no implementation or integration.

