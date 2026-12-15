---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-05-sessions
receipt_id: fix-result-0009
source_commit: c7f279c2b0bfde9c241010243f410517bb95e361
source_tree: 52487ac694d45808f049aee77ea3fce225db8d36
---

# Fresh workers for five worktree phases

## Ticket and problem

Ticket: tracker/tickets/worktree-phase-delegation-05-sessions.md.

All five phases need fresh, policy-bound workers and independent parent validation. Review found five boundary defects across six finding IDs.

## Implementation and fixes

The implementation adds launch, worker, validate, and accept commands. It keeps goal coordination in the caller and finish execution in the surviving checkout. Direct finish does not require submit.

- STD-01: Probe the released activation and expected revision before live model verification. Preserve exact released bytes.
- STD-02 and SPEC-02: Accept dirty failed/blocked implementation and fix results after shutdown. Preserve branch, commit, tree, files, artifacts, and acknowledgement checks.
- SPEC-01: Bind initial caller-owned preparation before claim/worktree creation. Recheck the exact new clean source. Unknown pre-existing source still requires recovery approval.
- SPEC-03: Inspect the newest non-approval receipt. Reconcile final submit/finish results without another worker. Keep scoped recovery for incomplete checkpoints.
- SPEC-04: Let launch own the single policy snapshot, start, and worker launch. Keep standalone capture only for retained manual procedures.

## Changed files in this fix

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/dispatch.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/start.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/dispatch.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.fixture.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/start-preparation.fixture.ts`

The original implementation file list remains in workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/pr-draft-implementation-0002.md.

## Validation

Checks ran after the source commit above.

- Five-file dispatch/policy/recovery/receipt/removal command: 83 tests passed; zero failures; 474 assertions.
- Selected partial-result writer callers: 5 tests passed; zero failures; 43 assertions.
- Scoped TypeScript compilation: exit 0.

The dispatch fixture covers release age over five seconds; changed model/revision/session/activation rejection; four dirty failed/blocked implementation/fix closures; dirty successful/frozen rejection; changed HEAD/branch rejection; real-inspector initial preparation; newest-first zero-spawn reconciliation; scoped checkpoint recovery; and one policy snapshot/start/launch.

Process creation, inventory, and shutdown observations use controlled fixtures. Runtime sockets, selection/release records, receipt generation, typed delivery, artifact validation, recovery decisions, and the initial-start writer are real. These checks do not prove five provider-backed production launches. LSP initialization still cannot locate TypeScript; static caller inspection supplied references. The unrelated bundle-wide typecheck failures were not rerun or changed.

## Review history

- review-start-0005 launched attempt 1.
- review-result-0006: FAILURE for a7adcdb6e936390d78f74570046c35e50137d184. Standards: 2 blocking findings. Spec: 4 blocking findings. One defect appears in both axes.
- Full immutable review: workflows/worktree-phase-delegation-05-sessions/artifacts/reviews/review-review-result-0006.md.
- Parent review completion: workflows/worktree-phase-delegation-05-sessions/events/review-complete-0007.yaml.
- Fix start: workflows/worktree-phase-delegation-05-sessions/events/fix-start-0008.yaml.
- Fix result: workflows/worktree-phase-delegation-05-sessions/events/fix-result-0009.yaml.
- Resolved finding IDs: STD-01, STD-02, SPEC-01, SPEC-02, SPEC-03, SPEC-04. No finding remains unresolved by this fix.
- The prior FAILURE remains historical evidence. The changed source requires a fresh independent review; this fix claims no SUCCESS verdict.

## Questions and publication

No implementation question remains. Source changes are committed. Workflow artifacts remain in the publication checkout for the parent's publication commit. No push, merge, ticket completion, source removal, parent acknowledgement, or worker shutdown occurred in this worker. The parent owns validation, acknowledgement, closure, and completion.

## Canonical references

- Implementation: workflows/worktree-phase-delegation-05-sessions/events/implementation-0002.yaml.
- Original draft: workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/pr-draft-implementation-0002.md.
- Launch policy: workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/launch-policy-fix-start-0008.json.
- Worker model: workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/worker-model-fix-result-0009.json.
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/validation-dispatch-fix-result-0009.log
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/validation-partial-writer-fix-result-0009.log
- workflows/worktree-phase-delegation-05-sessions/artifacts/snapshots/validation-typecheck-fix-result-0009.log


## Parent fix closure

fix-complete-0010 validates fix-result-0009 at c7f279c2b0bfde9c241010243f410517bb95e361. Result identity and artifact hashes passed. Delivery acknowledged; owned pane closed; worker shutdown confirmed. Source worktree preserved. Fresh review required. No push, merge, or ticket completion occurred.
