# Independent worktree review

Review delegated lifecycle and recovery safety for maintainers. Date: 2026-12-14T08:08:04.441Z.

Contents: [Overview](#overview), [Frozen source and scope](#frozen-source-and-scope), [Validation](#validation), [Standards](#standards), [Spec](#spec), [Independent session evidence](#independent-session-evidence), [Verdict](#verdict).

## Overview

Verdict: FAILURE. Standards has two blocking hard failures. Spec has one blocking requirements failure. Neither axis reports heuristic smells. The axes remain separate. Their removed-source finding identifies the same defect from separate requirements.

The prior unbound-child and independent-owner defects pass their focused regression paths. The remaining failures concern invalid retained evidence and declared-contract downgrade. These failures block acceptance despite 62 passing focused tests.

Ticket: `tracker/tickets/worktree-phase-delegation-06-recovery.md`. Specification: `tracker/initiatives/worktree-phase-delegation/index.md`. Use the canonical ticket for the requested behavior, not this review as an implementation plan.

## Frozen source and scope

- **Source branch:** `feature/worktree-phase-delegation-06-recovery`.
- **Base branch:** `master`.
- **Reviewed source commit:** `d719a60d888f65e397faf4d25373a389c7451a1e`.
- **Reviewed source tree:** `7a6ff898cb214d49df51180bc90f88fb75142995`.
- **Review base commit:** `e9a2ed688b3ca46e5e849382bb43aae224ea06a4`.
- **Source workspace:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`.
- **Publication checkout:** `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`.
- **Diff:** `git diff e9a2ed688b3ca46e5e849382bb43aae224ea06a4...d719a60d888f65e397faf4d25373a389c7451a1e`. Committed source changes only.
- **Commits:** `be5ef66e feat(worktree): recover worktree-phase-delegation-06-recovery`; `d719a60d fix(worktree): harden worktree-phase-delegation-06-recovery`.

Exact cumulative changed scope, including `scripts/workflow.ts`:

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
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts`

Affected contracts and consumers:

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

The review consumed canonical `fix-result-0011`, `fix-complete-0012`, the latest fix draft, `review-start-0013`, and `review-assessment-0013.json`. Prior `review-result-0008` is historical, not the current verdict. The assessment records parent ownership and confirmed prior-worker shutdown. It retains overlap risks with unrelated recovery work and generated catalogs. Its inventory is incomplete. This read-only source review does not authorize integration or resolve those other streams. Base movement does not repin the source.

## Validation

The reviewer changed no repository source, tests, configuration, generated catalog, ticket, branch, or projection. Final source observation retained the exact commit/tree above and a clean status. Both checkouts use the same real Git common directory.

The checks below ran against this frozen source. Every listed command exited zero. Negative reproductions assert observed bugs, not successful product behavior.

### Check 1

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.test.ts","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.test.ts"]
```

48 tests passed; 184 assertions.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/receipt-recovery.log`.

### Check 2

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts","--test-name-pattern","delegated submit|finish checkpoints retain|policy capture"]
```

3 tests passed; 67 assertions. Assigned and unbound finish delivery, authorization/source/repository mismatches, checkpoints, final slot, shutdown, policy capture and ancestor rejection passed.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/delegated-delivery.log`.

### Check 3

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts","--test-name-pattern","active .*worker|stopped worker|delegated .*evidence|phase evidence"]
```

4 tests passed; 119 assertions. Active outside-source workers and missing/changed launch/model/shutdown history evidence passed.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/history-inspection.log`.

### Check 4

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts","--test-name-pattern","stopped prior .*worker"]
```

2 tests passed; 8 assertions. Both phases preserve independent active workspace ownership.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/active-ownership.log`.

### Check 5

```json
["mise","exec","--","bun","test","mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts","--test-name-pattern","generated v1 identity|owning start/result/inspection preserves|retained v3 results"]
```

5 tests passed; 52 assertions. Retained v1-v3 identity and byte-preservation paths passed.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/historical-delivery.log`.

### Check 6

```json
["/home/zenobius/.omp/agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts","validate","--skill","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree"]
```

Owner manifest and definition discovery passed. This does not prove runtime acceptance.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/contracts.log`.

### Check 7

```json
["mise","exec","--","bun","/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/history-auth.ts"]
```

Bug reproduced through actual workflow/recovery consumers: invalid removed-source child history accepted; recovery recommends reconciliation; receipt bytes unchanged.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/durable-history-auth.log`.

### Check 8

```json
["mise","exec","--","bun","/tmp/review-0014-authorization-probe.ts"]
```

Boundary mismatch reproduced: shared evidence accepts the missing authorization/checkpoint; removed-source authorization rejects it.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/authorization-probe.log`.

### Check 9

```json
["mise","exec","--","bun","/tmp/standards-repro.ts"]
```

Independent consumer reproduction confirmed both Standards failures and a valid delegated-submit control. Providerless/mixed-identity observations are not separate findings.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/standards-repro.log`.

### Check 10

```json
["mise","exec","--","bun","/tmp/spec-prior-fixes-0014.ts"]
```

Prior unbound finish gate and independent ownership fixes passed; both phases detect outside-source active workers.

Working directory: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery`. Evidence: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/spec-prior-fixes.log`.


Integration checks are Checks 1–6. They cover receipt/recovery, delegated delivery, history inspection, ownership, retained records, and owner definitions. No live push, pull request, merge, or cleanup mutation ran. Real temporary Git repositories supplied isolated reader evidence. The recorded implementation/fixer checks remain context only. No broad suite or bundle typecheck ran.

The TypeScript language server could not find a valid TypeScript installation. References therefore used static caller tracing. No applicable architecture decision record (ADR) exists for this recovery scope. Findings use NO ADR.

## Standards

FAILURE. Two blocking hard violations; NO ADR. Reviewed cumulative e9a2ed688b3ca46e5e849382bb43aae224ea06a4...d719a60d888f65e397faf4d25373a389c7451a1e, including workflow/history, publication, coordination and session-preparation consumers.

STD-3 — High — phase-evidence.ts:63-85. Removed-source authorization is checked by generateReceipt but not by the shared history/publication evidence validator. A real loadTicketWorkflow reproduction accepts a delegated source_removed:true finish result without finish_authorization_ref or any worktree_removed checkpoint: historyValid:true, diagnostics:[], recovery mode:reconcile. This violates references/contracts.md Publication and references/receipts.md Delegated submit and finish. Apply the same durable authorization, checkpoint and repository/source bindings when consuming history and before subsequent publication.

STD-4 — High — phase-evidence.ts:63,79; receipt-contract.ts:8. Removing run_id, operation_id, launch_policy_ref and worker_model_ref while retaining delegation_contract:worktree-delegated-phase/v1 disables delegated validation. loadTicketWorkflow returns valid history without errors, and recovery selects reconcile. The declared delegated-phase-v1.json required fields and separate shutdown rules are therefore not enforced by consumers. Validate the explicit extension before selecting compatibility behavior; missing required identity cannot make a marked child historical parent output.

Prior-fix conclusion: the originally reported launch/model/shutdown reference and artifact checks now reach both history and subsequent publication; active ownership is preserved; delegated generation requires its assigned handoff and exact removed-source authorization. V1-v3 skip the new evidence validator. These repairs do not cover the two additional consumer paths above.

Heuristic, nonblocking: Duplicated Code in phase-evidence.ts:19-20,43-44 repeats the inputs/outputs concatenation and matching-ref lookup. One private artifact lookup would centralize that shape.

Verification: owner manifest discovery passed; an isolated /tmp consumer reproduction passed all assertions and preserved receipt bytes. Parent-owned focused suites were not rerun. LSP references failed because the server cannot locate TypeScript. No live publication/cleanup, source edits, or full suites. Providerless/mixed-identity probe observations were not promoted to blockers.

**Prior-fix assessment:** Static review confirms prior STD-1 missing launch/model/shutdown references and missing/changed artifact bytes now reach inspectPhaseEvidence in both workflow.ts:305 and write-result.ts:193. Prior STD-2/SPEC-2 ownership overwrite is repaired by inspection.ts preserving active ownership. Prior SPEC-1 unbound generation is rejected by phase-context.ts:59-61; assigned removed-source generation invokes authorizeRemovedFinish at line 113, and frozen-object/source/repository checks remain. The new validator returns immediately for v1-v3 and does not rewrite history. Targeted regression bodies were examined, but this axis did not rerun parent-owned focused suites or independently claim their results. Two additional cumulative-scope hard failures remain: retained removed-source validation omits authorization/checkpoints, and marked delegated results can disable validation by dropping required run identity.

### STD-3: High — NO ADR

**Location:** [mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts:63](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts#L63-L85).

**Requirement:** references/contracts.md, Publication: CLI, recovery and explorers share validated history. references/receipts.md, Delegated submit and finish: removed-source child results consume the exact authorization bytes and same-worker worktree_removed checkpoint, with frozen Git objects and physical repository identity. references/contracts/finish-authorization-v1.json x-compatibility requires the same bindings.

**Evidence:** Own reproduction: mise exec -- bun /tmp/standards-repro.ts, output case 'removed finish without authorization or checkpoint'. It builds a disposable real Git repository and workflow, writes checksum-bound valid launch/model snapshots, and calls actual loadTicketWorkflow and recoveryDecision. The v4 finish phase-result has run_id, operation_id, delegation_contract and source_removed:true, but no finish_authorization_ref and directly parents phase-start, with no checkpoint. Observed historyValid:true, diagnostics:[], action:finish, mode:reconcile. The only workflow error is expected missing-source freshness ENOENT, not failed authorization. Original event bytes remain identical. Code: phase-context.ts:113 invokes authorizeRemovedFinish only during generation; validatePhaseEvidence has no corresponding removed-source validation. workflow.ts:305 and write-result.ts:193 trust inspectPhaseEvidence for retained ancestors.

**Description:** History and subsequent publication can accept a removed-source delegated result that fails the new-publication authorization/checkpoint requirements. The generation-only guard does not protect retained result consumption. Passing artifact hash checks does not establish permission to deliver after removal.

**Why this blocks:** Recovery can reconcile an unauthorized removed-source child result, and the writer's ancestor evidence check does not restore the missing permission/checkpoint invariant. No actual unauthorized external mutation was attempted.

**Required change:** Factor durable removed-source validation into a shared path used by generation, normal history inspection, and subsequent publication. For v4 delegated source_removed results require checksum-bound authorization matching the phase start, workflow, frozen source and physical repository, plus a same-worker durable worktree_removed checkpoint with verified flags. Pass the surviving checkout/Exec context where necessary for Git proof. Preserve historical unmarked parent finish semantics and v1-v3 bytes. Add negative history and next-publication cases for missing/changed authorization, absent/wrong-worker checkpoint, and wrong repository/source, plus valid removed-source history.

**Validation command:**

```json
[
  [
    "mise",
    "exec",
    "--",
    "bun",
    "/tmp/standards-repro.ts"
  ]
]
```

Exit 0; actual consumer accepted the invalid removed-source history. This is a bug-detection reproduction: after the fix that scenario must report historyValid:false with invalid_phase_evidence and recovery blocked, rather than satisfy its current acceptance assertion.

Retained reproduction source: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/standards-repro.ts`. The reproduction asserts the current bug. Its exit code zero is not product acceptance.

### STD-4: High — NO ADR

**Location:** [mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts:63](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts#L63-L79).

**Requirement:** references/contracts/delegated-phase-v1.json requires schemaVersion, delegation_contract, run_id, operation_id, launch_policy_ref and worker_model_ref. references/receipts.md Delegated submit and finish requires recorded assigned worker identity, model evidence, and separately confirmed worker shutdown. references/contracts.md Publication requires the same validated history at consumer boundaries.

**Evidence:** Own actual-reader reproduction case 'declared delegation missing run operation and all result evidence' deletes run_id, operation_id, launch_policy_ref and worker_model_ref from a valid v4 submit result but retains delegation_contract:worktree-delegated-phase/v1 and its matching start. loadTicketWorkflow returns historyValid:true, diagnostics:[], no error; recoveryDecision returns action:submit, mode:reconcile. Byte-preservation assertions pass. validateReceiptContract validates only the marker value. validatePhaseEvidence selects its child checks with receipt.run_id != null and selects completion shutdown checks with ancestors[0].run_id != null; both checks disappear once the required discriminator is removed.

**Description:** A malformed explicitly versioned delegated result is treated as an unmarked compatibility record when its required worker fields are missing. This bypasses launch/model validation and makes downstream worker/shutdown checks conditional on the very identity they must require.

**Why this blocks:** An explicit current delegated contract can lose its ownership and model evidence while remaining eligible for reconciliation. The same predicate suppresses the separate shutdown gate for later parent completion. This is distinct from missing removed-source authorization: it affects submit as well as finish and requires mandatory extension identity validation.

**Required change:** Validate declared delegated-phase required fields before branching on optional worker values. Use the explicit extension marker, and available matching delegated-start identity, to distinguish delegated results from retained parent finish records. Reject missing or empty run/operation/model/policy fields, and derive completion shutdown requirements from the validated delegated result contract, not optional run_id presence alone. Cover deletion of each required field and combinations through both loadTicketWorkflow and next parent-completion/publication; preserve unmarked historical parent finish handling.

**Validation command:**

```json
[
  [
    "mise",
    "exec",
    "--",
    "bun",
    "/tmp/standards-repro.ts"
  ]
]
```

Exit 0; actual consumer accepted the marked result missing required fields. After the fix the downgrade scenario must report invalid history and blocked recovery, rather than satisfy its current acceptance assertion.

Retained reproduction source: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/standards-repro.ts`. The reproduction asserts the current bug. Its exit code zero is not product acceptance.


## Spec

FAILURE: one blocking requirement failure, SPEC-3 (High, NO ADR). Ticket line 25 requires: ‘Permit a finish child result after source removal through frozen Git objects, verified repository identity, explicit authorization, and durable checkpoint evidence. Do not broadly skip source checks.’ The writer’s new-child generation enforces this, but its shared history/ancestor validator does not. A v4 delegated source_removed result with valid policy/model artifacts and neither finish authorization nor a removal checkpoint remains historyValid:true with no diagnostics. Recovery recommends reconciliation instead of rejecting that invalid result. The same missing-evidence case is rejected by authorizeRemovedFinish. Move the invariant into validation shared by history and subsequent publication, without retroactively constraining v1-v3 or retained parent finish semantics.

Prior SPEC-1 and SPEC-2 are resolved in their reported forms: an unbound delegated child now fails the assigned-handoff gate; a stopped recorded worker cannot clear an independent active workspace owner. Independent smoke checks also verified outside-source active submit/finish workers produce observe decisions.

Reviewed cumulative d719a60d changes, lifecycle/checkpoint relationships, policy capture, model/shutdown bindings, recovery decisions, workflow.ts readers, coordination’s full-verification boundary, and write-result.ts ancestor publication. No unrequested scope expansion or heuristic smells found. Positive assigned finish and historical compatibility paths were inspected, not rerun as broad acceptance tests. No live push, PR, merge, cleanup, source edit, or permanent test edit occurred. LSP references were attempted but unavailable because the TypeScript server could not locate TypeScript. No applicable recovery ADR exists.

**Prior-fix assessment:** Prior SPEC-1 RESOLVED: generateReceipt rejects an unbound delegated removed-source finish result before source bypass. Prior SPEC-2 RESOLVED: inspectWorkflow preserves independent active workspace ownership when the recorded worker has stopped; submit and finish both remain observe. Outside-source active-worker detection also passed for both phases. The shared launch/model/shutdown validator now reaches normal history inspection and publication ancestors; the distinct remaining removed-source authorization omission is SPEC-3, not a reopening of the original unbound-writer gate. Positive finish and historical-reader cases were statically inspected; this child did not rerun the parent-owned focused test suites.

### SPEC-3: High — NO ADR

**Location:** [mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts:63](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-06-recovery/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts#L63).

**Requirement:** /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/tracker/tickets/worktree-phase-delegation-06-recovery.md:25: “Permit a finish child result after source removal through frozen Git objects, verified repository identity, explicit authorization, and durable checkpoint evidence. Do not broadly skip source checks.”

**Evidence:** Independently ran /tmp/review-0014-history-auth.ts against the frozen workspace. Actual loadTicketWorkflow returned historyValid:true, diagnostics:[], with an ENOENT freshness error for the removed source; recoveryDecision nevertheless returned action:finish, mode:reconcile. The v4 delegated blocked result sets source_removed:true and has valid checksum-bound launch-policy/model snapshots, but no finish_authorization_ref or worktree_removed checkpoint. Original receipt bytes stayed unchanged. Independently ran /tmp/review-0014-authorization-probe.ts: validatePhaseEvidence accepted this evidence, while authorizeRemovedFinish rejected it for missing explicit authorization and a durable checkpoint.

**Description:** validatePhaseEvidence checks matching start, launch policy, model evidence and worker checkpoint identity, but never applies the removed-source authorization/checkpoint/repository invariant. authorizeRemovedFinish runs only inside generateReceipt for a newly generated delegated child. Therefore invalid retained v4 children, including results produced by the earlier bypass, enter the common inspection/recovery path as valid history. write-result.ts also uses the incomplete shared validator for existing ancestors, so subsequent publication does not itself repair this trust gap.

**Why this blocks:** Recovery may reconcile and allow completion from a child result that never satisfied the ticket’s explicit removed-source safety boundary. A freshness error does not block it because recovery trusts historyValid. Current publication safety must also reject invalid retained ancestors; enforcing only fresh child generation leaves the required end-to-end recovery invariant incomplete.

**Required change:** Validate removed-source delegated finish evidence in the shared history and publication-ancestor path: exact start-bound checksum-verified authorization, matching durable worktree_removed checkpoint, frozen Git objects and physical repository identity. Do not infer authorization from source_removed alone. Reject missing or mismatched evidence before valid-history/reconciliation acceptance. Preserve v1-v3 bytes and retained unmarked parent finish behavior. Add focused history and subsequent-publication regressions, including an otherwise valid source-removed blocked result missing authorization/checkpoint and a valid assigned removed-source result.

**Validation command:**

```json
[
  [
    "mise",
    "exec",
    "--",
    "bun",
    "/tmp/review-0014-history-auth.ts"
  ],
  [
    "mise",
    "exec",
    "--",
    "bun",
    "/tmp/review-0014-authorization-probe.ts"
  ],
  [
    "mise",
    "exec",
    "--",
    "bun",
    "test",
    "mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts",
    "--test-name-pattern",
    "removed-source|delegated"
  ]
]
```

The two temporary reproducers currently assert the observed invalid acceptance; after fixing it, adapt those expectations to rejection. The test command is the required focused regression check after adding the missing cases, not a claim it ran in this review.

Retained reproduction source: `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/history-auth.ts`. The reproduction asserts the current bug. Its exit code zero is not product acceptance.


## Independent session evidence

The Standards and Spec reviewers ran in separate fresh OMP sessions at depth 2. Neither reviewer delegated. The parent probed its live model immediately before both launches. Verified launch selection inherited `openai-codex/gpt-6.1-sol`. Requested selection and observed workers remain separate muxer records.

- **Standards run:** `bdf1dc3e-3539-41cd-b43f-aee99aa1176f`. Its assigned report hash is `8fc31ddf5a9293ba95e187915d6dbae42e2416226ee330a36aaa75aa3a4b3093`.
- **Spec run:** `e775d947-6340-4ce9-9b01-e936a36d8573`. Its assigned report hash is `18712f19ecc357271ae19a60c70ca0f7fc42e7aea10eae00dbd976eec9805e1b`.
- **Shutdown evidence:** `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/standards-shutdown.json` and `workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/review-result-0014/spec-shutdown.json` record confirmed shutdown. Each run has two stopped registered processes.

The parent validated and acknowledged both assigned reports before it closed only the owned child panes. The source workspace and unrelated sessions remain open. Completion signals, report acceptance, and process shutdown are separate observations. The parent owns this review worker's later validation, acknowledgement, closure, ticket comment, and phase completion.

## Verdict

FAILURE. Standards: 2 findings, worst severity High (STD-3 and STD-4). Spec: 1 finding, worst severity High (SPEC-3).
