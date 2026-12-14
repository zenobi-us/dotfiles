---
receipt_id: fix-result-0014
schemaVersion: worktree-pr-draft/v1
source_commit: cd35b2553c03355dd82887264d9d081e6a1f1ec9
source_tree: 7754568f71cce8381d4472f9970edaa39299a01b
title: Verified launch blocking fixes
type: Report
workflow_id: worktree-phase-delegation-04-launch
---

# Verified launch blocking fixes

## Summary and source

Ticket: [worktree-phase-delegation-04-launch](../../../tracker/tickets/worktree-phase-delegation-04-launch.md).
Initiative: [worktree-phase-delegation](../../../tracker/initiatives/worktree-phase-delegation/index.md).
Source commit: cd35b2553c03355dd82887264d9d081e6a1f1ec9. Source tree: 7754568f71cce8381d4472f9970edaa39299a01b.
Source commits: 43da0566b8 (native loader) and cd35b2553c (exclusive publication).

## Resolved findings

STD-01 and SPEC-01: Load the declared Ajv CommonJS entry through one bundle-owned module. Both record validation and contract validation use it. The raw OMP worker graph loads through the supported native loader. No bundle, manual dependency alias, global environment edit, retry or alternate resolver is used. Install declared bundle dependencies through the documented frozen-lockfile command. The same dependency entry serves the Pi worker graph; focused Pi launch and adapter callers pass.

STD-02 and SPEC-02: Write complete selection and model-check bytes to a private same-directory temporary file. Link that file exclusively into the final name. Existing stages cannot be replaced. Remove temporary files after success and rejected publication. Readers retain strict corruption errors.

No blocking finding remains known in this fix. Optional SMELL-01 remains unchanged and out of scope. Prior SPEC-1 and INTEGRATION-1 behavior remains covered. Fresh independent review is required; this result does not claim review SUCCESS.

## Changed files

- mise/conf.d/devtools-agent/bundles/agent-core/schema-validator.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/records.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-publication.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md
- mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/contracts.ts

## Validation

- Focused tests: 193 pass, 0 fail, 852 assertions across 12 files. This includes the requested selection-launch, spawn, Tern, session-context, records, runtime, launch, wait, OMP completion and resources consumers, plus contract readers.
- Deterministic production publication tests delay partially written temporary bytes while real readers and handshake consumers run. Startup and release stages stay absent until complete. Concurrent producers have one winner. Duplicate writes preserve original bytes. Interrupted writes clean up. Corrupt retained JSON raises SyntaxError in consumers rather than a retry.
- Actual OMP 19.4.9 native SDK: supported loader loads exactly the raw path returned by workerExtension. Standard initializeExtensions registers and runs the startup hook. The parent live-probes the observed worker and calls releaseWorker. The real registered before-agent hook returns the actual withheld handoff once. Native tool hooks allow one prior file effect, then reject twice after real model changes return A→B→A. Revision advances 1→3. The prior file remains "1". The observed provider-request count is zero.
- The current native registry uses openai-codex/gpt-6.1-sol and openai-codex/gpt-5.6-luna. Earlier proof setup with openai/gpt-4.1 could not resolve a second registered OpenAI model. No production behavior was changed for that fixture limitation.
- Manifest validation and muxer-model-check/v1 resolution pass. Historical readers and schema validation remain enabled.
- LSP cannot initialize its TypeScript server in this checkout. No clean diagnostics or typecheck claim is made.

Evidence: [focused tests](../artifacts/evidence/fix-result-0014/focused-tests-final.log), [native proof result](../artifacts/evidence/fix-result-0014/native-result-final.json), [native proof script](../artifacts/evidence/fix-result-0014/native-worker-proof.ts), [native host log](../artifacts/evidence/fix-result-0014/native-host-final.log), [validation commands](../artifacts/evidence/fix-result-0014/validation.json).

## Retained history

- [Implementation result](../events/implementation-0002.yaml).
- [Initial independent review](../artifacts/reviews/review-review-result-0005.md) and [result](../events/review-result-0005.yaml).
- [Prior fix result](../events/fix-result-0008.yaml) and [snapshot](../artifacts/snapshots/pr-draft-fix-result-0008.md).
- [Current independent review](../artifacts/reviews/review-review-result-0011.md), [result](../events/review-result-0011.yaml) and [completion](../events/review-complete-0012.yaml): FAILURE at the previous source commit.
- [Current fix authorization](../events/fix-start-0013.yaml).
- [Current fix result](../events/fix-result-0014.yaml), pending parent validation and fresh independent review.

## Limits and resources

No paid provider request or provider-internal routing proof. The native proof uses real SDK session and extension-runner APIs without sending an agent prompt to a provider. No full repository suite or build ran. No website or UI changed.

The native host process exited zero after the SDK session disposal and runtime closure. No long-lived service was started. The tool-managed language server remains untouched. Parent owns fixer-pane closure and subsequent shutdown observation.

Historical workflow records, tracker state, unrelated base edits, optional duplication, merge and push remain untouched. No separate evidence-run record is invented.

## Merge status

Not merged or pushed. Ticket remains claimed. Latest independent reviewer verdict remains FAILURE for the old source. The current source needs a fresh independent review.


[Current immutable fix snapshot](../artifacts/snapshots/pr-draft-fix-result-0014.md).


## Independent review attempt 3

SUCCESS for source `cd35b2553c03355dd82887264d9d081e6a1f1ec9`. This update supersedes prior pending review and earlier failed-source verdicts for the current source. No blocking findings remain; optional prior duplication remains out of scope.

[Review artifact](../artifacts/reviews/review-review-result-0017.md). [Result](../events/review-result-0017.yaml). [Completion](../events/review-complete-0018.yaml).

Reviewer: 228 focused tests passed, native OMP handshake and guards passed, native Pi loader passed. Parent: 7 publication tests passed; artifact/source checks passed. All owned reviewer processes stopped. No merge, push or ticket completion.

## Published finish

FINISHED. Squash integration `54fdb8c244d36b7e32cde3cd1b6537f14d30e549` is published to origin/master. Ticket completed and published by `83e733653c9011680ae1a564a937ab0155976639`. This update supersedes earlier not-merged status.

Reviewed source: `cd35b2553c03355dd82887264d9d081e6a1f1ec9`. Candidate-bound dependency setup, normal pre-merge hook check and focused producer/consumer tests passed. Independent source review remains SUCCESS.

Source and integration worktrees/branches removed through guarded cleanup. All phase-owned processes stopped; no matching Tern blocks remain. Unrelated user edits preserved.

[Finish receipt](../events/finish-complete-0025.yaml). [Integration mapping](../events/finish-merged-0021.yaml). [Publication](../events/finish-pushed-0022.yaml). [Cleanup](../artifacts/evidence/finish-0024-cleanup.json).