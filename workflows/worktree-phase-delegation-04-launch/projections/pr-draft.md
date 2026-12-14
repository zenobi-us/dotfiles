---
receipt_id: fix-result-0008
schemaVersion: worktree-pr-draft/v1
source_commit: 6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507
source_tree: a6cd186c1eb714b40d4cc62e40ee102ca410edd3
title: Launch worker review fixes
type: Report
workflow_id: worktree-phase-delegation-04-launch
---

# Launch worker review fixes

## Ticket and problem

Ticket: [worktree-phase-delegation-04-launch](../../../tracker/tickets/worktree-phase-delegation-04-launch.md).
Initiative: [worktree-phase-delegation](../../../tracker/initiatives/worktree-phase-delegation/index.md).

OMP sampled only the current selection. It lost A→B→A changes between guards. Fixture readers could observe empty, incomplete output files.

## Fix summary

SPEC-1: Replay explicit OMP `model_change` journal entries before live captures and probes. Use the supported OMP 19.4.9 `ctx.sessionManager.getEntries()` and `ctx.models.resolve()` APIs. Both caller capture and the worker gate use the adapter. Exclude fallback/prewalk markers. Preserve the existing sticky recovery guard and prior effects.

INTEGRATION-1: Publish fixture outputs and commands through same-directory temporary files and atomic rename. Keep handoff and JSON content assertions. Cover valid empty output and duplicate publications. Exercise OMP and Pi changes and roundtrips with a guarded mutation counter.

## Changed files

- `mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/adapter-fixture.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/fixture-output.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/omp-context.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-fixture.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-omp.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts`

## Validation

- Focused owner and consumer tests: 147 pass, 0 fail, 602 assertions across 10 files. This includes every supported muxer, provider quoting, native aliases, startup mismatch, retained evidence, OMP/Pi sticky changes and roundtrips, and completion/resource consumers.
- Actual OMP 19.4.9 API/journal: `pi.setModel` switched openai/gpt-4.1 → openai/gpt-4o → openai/gpt-4.1 between guards. Revision advanced 1→3. Both later guarded operations rejected recovery. Exactly one prior effect remained. The host process exited zero. No provider request ran.
- The actual-host harness released its own test gate. It does not establish a real delegated-launch handshake. Bundling preserved source-relative schema paths and changed no runtime logic.
- Launch manifest and declared contracts: valid.
- LSP references resolved for LiveContext and WorkerGate after temporary dependency links. Diagnostics remain limited by missing host and Node declarations; no clean typecheck claim.

Evidence: [focused tests](../artifacts/evidence/fix-result-0008/focused-tests.log), [real-host result](../artifacts/evidence/fix-result-0008/real-omp-roundtrip.json), [real-host script](../artifacts/evidence/fix-result-0008/real-omp-roundtrip.ts), [harness builder](../artifacts/evidence/fix-result-0008/build-real-omp-harness.ts), [contracts](../artifacts/evidence/fix-result-0008/launch-contracts.json), [diagnostic limit](../artifacts/evidence/fix-result-0008/diagnostics-limit.log), [resource observations](../artifacts/evidence/fix-result-0008/resource-observations.log).

## Review history

- [Implementation start](../events/start-0001.yaml).
- [Implementation result](../events/implementation-0002.yaml) and [snapshot](../artifacts/snapshots/pr-draft-implementation-0002.md).
- [Implementation completion](../events/start-complete-0003.yaml).
- [Independent review start](../events/review-start-0004.yaml).
- [Independent review result](../events/review-result-0005.yaml): FAILURE. Standards found no blocking violations. Spec found SPEC-1 P1. Parent integration found INTEGRATION-1 P2.
- [Full immutable review](../artifacts/reviews/review-review-result-0005.md). Its findings and evidence remain unchanged.
- [Review completion](../events/review-complete-0006.yaml).
- [Fix authorization](../events/fix-start-0007.yaml).
- [Fix result](../events/fix-result-0008.yaml), pending parent validation and fresh independent review.

## Resolved and remaining findings

SPEC-1 and INTEGRATION-1 are resolved by this fix, pending fresh independent review. No known implementation finding remains. The latest reviewer verdict remains FAILURE for the prior source commit. This fix does not claim review SUCCESS.

## Open limits and questions

The unbundled real-host harness could not resolve the existing version-qualified Ajv import in OMP's extension loader. The bundled harness passed. This result does not claim an unbundled production worker launch or provider-backed request. The public journal API makes a shallow copy per capture; only new entries are replayed. Historical journal entries present before activation do not count as new work-session changes.

The tool-managed language server remains owned by its tool. No process signal was sent. Temporary source dependency links were removed before the source commit. Parent owns pane closure. No tracker state, merge, push, unrelated user changes, or historical artifacts changed.

## Merge status

Not merged or pushed. Ticket remains claimed. Fresh independent review must cover source commit `6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507` and tree `a6cd186c1eb714b40d4cc62e40ee102ca410edd3`.



## Independent review attempt 2

FAILURE for fixed source `6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507`. This update supersedes the prior pending-review status. Prior SPEC-1 and INTEGRATION-1 are addressed. Blocking axis IDs: STD-01, STD-02, SPEC-01, SPEC-02. SMELL-01 is optional. No merge or push.

[Review artifact](../artifacts/reviews/review-review-result-0011.md). [Result](../events/review-result-0011.yaml). [Completion](../events/review-complete-0012.yaml).

147 focused tests passed with temporary Ajv alias. Actual native loader and production publication checks identify remaining defects. Parent contract and artifact validation passed. All owned reviewer processes stopped.