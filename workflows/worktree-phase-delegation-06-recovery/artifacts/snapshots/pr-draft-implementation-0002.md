---
receipt_id: implementation-0002
schemaVersion: worktree-pr-draft/v1
source_commit: be5ef66e9335ce625624d0c70108942e5477e340
source_tree: 58b7d57d8dc6facbfe938ac6c7312421aeee595b
title: Delegated recovery implementation
type: Concept
workflow_id: worktree-phase-delegation-06-recovery
---

# Recover delegated phases and finish after source removal

## Ticket summary

Implement tracker/tickets/worktree-phase-delegation-06-recovery.md.

## Problem statement

The writer rejected submit and finish child results. Inspection inferred activity from the source workspace. Removed-source child publication lacked a bounded authorization path.

## Implementation summary

- Extend delegated submit and finish start/result/completion bindings without changing historical receipt bytes.
- Capture complete launch policy in immutable artifacts and keep observed worker identity separate.
- Authorize removed-source finish results through exact checkpoint, frozen source and physical Git repository identity.
- Reconcile delivered results without replaying publication; retain pending PR, uncertain integration and cleanup states.
- Require separate owner-validated, post-result worker shutdown evidence before parent completion.

## Source identity

- Commit: `be5ef66e9335ce625624d0c70108942e5477e340`
- Tree: `58b7d57d8dc6facbfe938ac6c7312421aeee595b`
- Branch: `feature/worktree-phase-delegation-06-recovery`
- Base: `master`

## Changed files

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

The repository commit hook updated the two plugin catalog files.

## Validation results

| Check | Result |
| --- | --- |
| Recovery units and callers | 138 passed |
| Delegated delivery | 8 passed |
| Finish and ownership inspection | 7 passed |
| Coordination callers | 8 passed |
| Scoped TypeScript | Passed |
| Contract manifest | Passed |
| Bundle-wide TypeScript | Existing unrelated failures; see retained log |

All focused checks ran after the final source edit. The 161 tests cover authorized and rejected removed-source delivery, parent chains, pending PRs, missing completion, outside-source worker identity, checkpoint capacity, artifact hashes, cleanup pending and mutation replay prevention.

## Review history

Implementation-local standards and specification review corrected incomplete shutdown-record validation. Independent review has not run.

## Resolved findings

Shutdown evidence now uses the muxer owner validator. Stale observations and incomplete process identities are rejected.

## Remaining findings

None from implementation-local review.

## Latest reviewer verdict

Not reviewed. The parent owns independent review.

## Merge status

Not merged or pushed. Keep the source worktree for review.

## Open questions

None.

## References

- Ticket: tracker/tickets/worktree-phase-delegation-06-recovery.md
- Initiative: tracker/initiatives/worktree-phase-delegation/index.md
- Parent: workflows/worktree-phase-delegation-06-recovery/events/start-0001.yaml
- Result: workflows/worktree-phase-delegation-06-recovery/events/implementation-0002.yaml
- workflows/worktree-phase-delegation-06-recovery/artifacts/snapshots/start-assessment-0001.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/snapshots/launch-policy-start-0001.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/snapshots/implementation-launch-0001.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/snapshots/implementation-startup-0001.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/implementation-0002/units.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/implementation-0002/delivery.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/implementation-0002/inspection.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/implementation-0002/types.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/implementation-0002/contracts.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/implementation-0002/tsconfig.json
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/implementation-0002/coordination.log
- workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/implementation-0002/bundle-typecheck-preexisting.log

