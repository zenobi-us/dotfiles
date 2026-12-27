---
blocked_by: []
id: worktree-legacy-finish-attempts
schemaVersion: tracker-ticket/v2
title: Scope retained finish attempts to their own phase
triage: ready-for-agent
type: bug
work_status: "implemented"
---

# Correct legacy finish attempt comparison

## What to build

Keep attempt counters scoped to their phases at the retained, nondelegated review-to-finish prepared boundary. Preserve all original receipts. Do not add a mutation or repair exception for modern delegated work.

## Acceptance criteria

- Accept a retained, nondelegated prepared finish checkpoint after a completed review with a different review attempt.
- Preserve errors for same-finish attempt drift, incomplete review parents, other checkpoint transitions, and delegated or authorized publication.
- Preserve ticket, source, timestamp, outcome, and matching-start checks.
- Exercise review attempts 1, 2, and 3 and negative authorization cases.
- Inspect the seven Hollow Road histories without writing their original files.

## Basis

User approved owner support and resumption for the-hollow-road. Research30 bound the seven historical histories and original hashes. The implementation must correct the reader, not rewrite the evidence.

## Comments



### Implementation-local review — fa9f47e5ebe6a201c6f557f42c33612e71e6635e

Reviewed source: . Verdict: FAILURE. Scope: the two receipt-diagnostics files. Validation: 27 diagnostic tests, one repair consumer, and two delegated publication callers passed. Both fresh review models matched the verified selection. Both review workers stopped and their results were acknowledged.

#### Standards

Standards axis: PASS.

Reviewed commit fa9f47e5ebe6a201c6f557f42c33612e71e6635e against ff3cbdf6a6b6a7e15ad67396c2b3b0cc87a59310. Scope: only receipt-diagnostics.ts and receipt-diagnostics.test.ts under mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/.

No findings. I found no hard standards violations or actionable baseline smells in the changed lines.

Primary evidence: receipt-diagnostics.ts:31-38 names the retained finish boundary directly. The comment explains why review and finish attempts differ. This follows AGENTS.md's plain technical language rule, code-comments' “explain why” rule, and iso-24495-code's naming rule. The predicate stays beside the existing attempt check. It adds no speculative abstraction, duplicated production policy, or exported type surface.

receipt-diagnostics.test.ts:83-150 reuses retained receipt fixtures and table-driven cases. This follows the existing test convention without adding a competing pattern. The change introduces no TypeScript casts that bypass safety checks.

Validation: static review of the exact committed diff and full contents of both committed files. I ran no project tests and made no repository or historical receipt changes. Supplied passing checks were not rerun. This standards verdict does not claim full goal completion. The four missing parent completions remain separate reconciliation issues, not reader failures.

#### Spec

Spec axis — commit fa9f47e5ebe6a201c6f557f42c33612e71e6635e

Finding: Medium — the retained boundary also exempts authorization-only publication.

Requirement: tracker/tickets/worktree-legacy-finish-attempts.md, Acceptance criteria: ‘Preserve errors for … delegated or authorized publication.’

Primary evidence: mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.ts:33–37 excludes six worker-binding fields, but does not exclude finish_authorization_ref. A prepared finish checkpoint with that authorization reference, no other binding fields, and a different completed-review attempt now loses parent_attempt_mismatch. Previously, that edge failed. This is not merely an unvalidated artifact case: phase-evidence.ts:100 validates the authorization artifact, but only the delegated branch checks its matching finish start and frozen source through authorizeRemovedFinish. Thus, a valid authorization artifact does not prevent this new exemption. The negative cases in receipt-diagnostics.test.ts:104 omit finish_authorization_ref as well. Add that field to the exclusion and negative cases. This finding does not claim that a normally worker-bound delegated receipt bypasses validation.

Other acceptance criteria: the predicate confines the intended attempt exception to prepared finish checkpoints after completed review parents. The added cases cover review attempts 1, 2, and 3 across v2–v4; same-finish drift; other checkpoint transitions; incomplete review parents; and ticket, source, and timestamp errors. Existing outcome and matching-start checks remain unchanged. The two-file patch adds no receipt mutation or repair artifacts.

Validation: static review only; no project tests or mutations ran. Caller-supplied results report 27 diagnostic/unit cases, one repair consumer, and two delegated callers passing. Caller-supplied read-only inspection covers all seven histories: 02/05/06 complete; 07–10 require missing-parent-completion reconciliation. Those four states are not reader failures. This review does not claim full goal completion.

Verdict: one Spec finding; address the authorization-only exception.



### Implementation-local review — 46313f356a11b713924941cf64ba9309c3d18292

Reviewed source: . Verdict: SUCCESS. Validation: 28 diagnostic cases, one repair consumer, and two delegated publication callers passed after the final edit. Both reviewer activations and released models matched. Both workers stopped and their results were acknowledged.

#### Standards

Standards axis: PASS.

Reviewed source commit: 46313f356a11b713924941cf64ba9309c3d18292. Compared against ff3cbdf6a6b6a7e15ad67396c2b3b0cc87a59310. Scope: the full cumulative diff of receipt-diagnostics.ts and receipt-diagnostics.test.ts under mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/.

No findings. No documented-standard violations or actionable baseline smell findings in the changed lines. No severity applies.

Primary evidence: receipt-diagnostics.ts:31–38 uses the descriptive retainedFinishBoundary name and explains why the counters differ. This follows AGENTS.md’s plain technical language rule. The exception stays beside the existing attempt check. It adds no exported API, speculative abstraction, duplicated production policy, or unrelated responsibility. The finish_authorization_ref guard is present in the reviewed commit.

receipt-diagnostics.test.ts:83–150 follows the existing fixture and table-driven test conventions. Cases exercise independent review attempts across v2–v4, all seven binding fields, invalid phase edges, ticket/source/chronology errors, and the phase-evidence consumer. The tests assert consumer-visible diagnostics rather than implementation text.

Validation: static review of the exact committed diff and both committed files. No project tests ran. The caller supplied passing results for 28 diagnostic cases, one repair consumer, and two delegated publication callers; I did not rerun them. I made no source, ticket, or historical receipt changes.

This standards verdict does not claim full goal completion. The four missing parent completions remain separate reconciliation issues, not reader failures.

#### Spec

Spec axis: PASS. No findings.

Reviewed commit 46313f356a11b713924941cf64ba9309c3d18292 against ff3cbdf6a6b6a7e15ad67396c2b3b0cc87a59310. Scope: the full cumulative diff in receipt-diagnostics.ts and receipt-diagnostics.test.ts under mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/.

Specification: tracker/tickets/worktree-legacy-finish-attempts.md, all five acceptance criteria.

Primary evidence: receipt-diagnostics.ts:31–38 limits the attempt exception to a prepared finish checkpoint after a completed review. Review and finish retain independent counters. The predicate excludes run_id, operation_id, authorized_operation_id, launch_policy_ref, worker_model_ref, delegation_contract, and finish_authorization_ref. The previous authorization-only finding is resolved: an authorization reference alone now prevents the exception, and receipt-diagnostics.test.ts:104–110 includes its negative case.

The exception changes only parent_attempt_mismatch. Existing workflow-parent, ticket, chronology, source-transition, completion-outcome, delegated checkpoint, and matching-start checks remain intact. Same-finish drift, incomplete review parents, other events, and other checkpoints do not qualify. The patch adds no mutation path or repair artifact.

receipt-diagnostics.test.ts:93–101 covers review attempts 1, 2, and 3 across receipt versions v2–v4. Lines 112–151 cover invalid boundaries, ticket/source/time errors, retained phase evidence without an invented start, and delegated evidence rejection.

Validation: static review of both complete committed files and the unchanged phase-evidence consumer. No project tests or receipt mutations ran. Caller-supplied checks report 28 diagnostic/unit cases, one repair consumer, and two delegated publication callers passing. Caller-supplied read-only inspection covers all seven histories: 02/05/06 complete; 07–10 require missing-parent-completion reconciliation. Those four states are not reader failures. This verdict does not claim full goal completion or independently verify original receipt hashes.


