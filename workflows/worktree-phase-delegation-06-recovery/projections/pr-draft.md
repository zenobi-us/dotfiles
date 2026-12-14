---
receipt_id: fix-result-0011
schemaVersion: worktree-pr-draft/v1
source_commit: d719a60d888f65e397faf4d25373a389c7451a1e
source_tree: 7a6ff898cb214d49df51180bc90f88fb75142995
title: Delegated recovery fix
type: Concept
workflow_id: worktree-phase-delegation-06-recovery
---

# Recover delegated phases and finish after source removal

## Ticket summary

Implement the fixes for tracker/tickets/worktree-phase-delegation-06-recovery.md.

## Problem statement

History readers accepted incomplete delegated evidence. A stopped worker cleared independent active ownership. Unbound child results bypassed removed-source authorization.

## Implementation summary

- Use one phase-evidence inspector at the writer and normal history-reader boundaries. Validate ancestor evidence before further publication.
- Retain independent active ownership. Keep the stopped worker observation separate from workspace ownership.
- Require the assigned handoff for delegated child publication. Apply removed-source authorization to delegated child identity, not transport presentation.
- Preserve exact frozen Git objects, repository identity, source bindings, checkpoint bindings, and retained parent finish handling.
- Keep historical receipt bytes, recovery decisions, remote-effect reconciliation, and cleanup guards unchanged.

## Source identity

- Commit: `d719a60d888f65e397faf4d25373a389c7451a1e`
- Tree: `7a6ff898cb214d49df51180bc90f88fb75142995`
- Branch: `feature/worktree-phase-delegation-06-recovery`
- Base: `master`

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-context.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts`

## Validation results

| Check | Result |
| --- | --- |
| History, inspection, and recovery | 82 tests passed |
| Delegated delivery and retained publication | 6 tests passed |
| Coordination and receipt callers | 46 tests passed |
| Scoped production TypeScript | Passed |
| Owner contract definitions | Passed |
| Test-inclusive TypeScript | Nine existing YAML typing errors outside changed lines |

The 134 tests passed after the final source edit and source commit. Logs retain all output. The regressions cover both submit and finish history, missing references, missing files, changed bytes, and no-write rejection. They also cover an active independent owner with a stopped worker and active workers outside the source cwd.

Removed-source checks cover assigned and unbound child calls, missing authorization, missing checkpoints, mismatched repository/source/start/workflow authorization, valid authorization, retained parent finish, and frozen-object rejection.

LSP references were unavailable because the TypeScript server could not locate TypeScript. The scoped production compiler passed. No full monorepo check ran.

## Review history

- Implementation-local review corrected shutdown-record validation before implementation-0002.
- Independent review attempt 1 failed before reviewer allocation.
- Independent review attempt 2 returned FAILURE for commit be5ef66e9335ce625624d0c70108942e5477e340 and tree 58b7d57d8dc6facbfe938ac6c7312421aeee595b.
- Review result: workflows/worktree-phase-delegation-06-recovery/events/review-result-0008.yaml.
- Parent completion: workflows/worktree-phase-delegation-06-recovery/events/review-complete-0009.yaml.
- Immutable findings: workflows/worktree-phase-delegation-06-recovery/artifacts/reviews/review-review-result-0008.md.
- This fix consumes review-result-0008. Independent review attempt 3 returned FAILURE for d719a60d888f65e397faf4d25373a389c7451a1e. Result: workflows/worktree-phase-delegation-06-recovery/events/review-result-0014.yaml. Completion: workflows/worktree-phase-delegation-06-recovery/events/review-complete-0015.yaml. Full findings: workflows/worktree-phase-delegation-06-recovery/artifacts/reviews/review-review-result-0014.md.

## Resolved findings

| ID | Fix and regression |
| --- | --- |
| STD-1 | Shared evidence and ancestor validation rejects invalid history and further publication. |
| STD-2 | A stopped worker cannot clear independent active ownership. |
| SPEC-1 | Delegated publication requires its assigned handoff and exact removed-source authorization. |
| SPEC-2 | Recovery observes the active owner instead of permitting reconciliation. |

## Remaining findings

Prior findings pass their reported regression paths. Current open IDs: STD-3, STD-4, SPEC-3. Full evidence and required changes remain only in the immutable review artifact.

## Latest reviewer verdict

FAILURE at d719a60d888f65e397faf4d25373a389c7451a1e. Standards: two High blocking findings. Spec: one High blocking finding. Current state: REVIEW_FAILED.

## Merge status

Not merged or pushed. The source worktree and workspace remain available. The parent owns result validation, acknowledgement, shutdown, and the next review.

## Open questions

None. The missing recovery-05 history and unrelated journal problems remain unchanged.

## Consumed references

- tracker/tickets/worktree-phase-delegation-06-recovery.md
- tracker/initiatives/worktree-phase-delegation/index.md
- workflows/worktree-phase-delegation-06-recovery/events/implementation-0002.yaml
- workflows/worktree-phase-delegation-06-recovery/events/review-result-0008.yaml
- workflows/worktree-phase-delegation-06-recovery/events/review-complete-0009.yaml
- workflows/worktree-phase-delegation-06-recovery/events/fix-start-0010.yaml
- workflows/worktree-phase-delegation-06-recovery/artifacts/reviews/review-review-result-0008.md
- workflows/worktree-phase-delegation-06-recovery/artifacts/snapshots/pr-draft-implementation-0002.md
- workflows/worktree-phase-delegation-06-recovery/artifacts/snapshots/fix-assessment-0010.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/snapshots/launch-policy-fix-0010.json

## Produced references

- workflows/worktree-phase-delegation-06-recovery/events/fix-result-0011.yaml
- workflows/worktree-phase-delegation-06-recovery/artifacts/snapshots/pr-draft-fix-result-0011.md
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/committed-history-inspection-recovery.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/committed-delegated-delivery.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/committed-reader-callers.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/committed-types.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/committed-contracts.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/types-tests-preexisting.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/tsconfig.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0011/tsconfig-production.json

