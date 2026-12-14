---
receipt_id: fix-result-0024
schemaVersion: worktree-pr-draft/v1
source_commit: f9620aff122a721003519c083432338ece9162a7
source_tree: 301245c8fa72d3c5eb5eae38d5d778ae722b1259
title: Delegated recovery artifact validation fix
type: Concept
workflow_id: worktree-phase-delegation-06-recovery
---

# Recover delegated phases and finish after source removal

## Ticket and scope
tracker/tickets/worktree-phase-delegation-06-recovery.md. Resolve blocking STD-5 and STD-6 from review-result-0021.

## Preserved implementation
- Durable delegated submit/finish recovery and source-removed delivery.
- Exact reviewed-source, authorization, checkpoint, repository, and worker-session bindings.
- Required delegated fields, independent shutdown evidence, pending effects, cleanup guards, and remote-effect reconciliation.

## Review history
- implementation-0002 supplied the initial implementation.
- Review attempt 1 failed before allocation. review-result-0008 returned FAILURE. fix-result-0011 resolved STD-1, STD-2, SPEC-1, and SPEC-2.
- review-result-0014 returned FAILURE. fix-result-0018 resolved STD-3, STD-4, and SPEC-3.
- review-result-0021 returned FAILURE at 40a24b62727272d924436eefda48ee5e1f9696d6. Standards reported STD-5 and STD-6 as blocking, plus nonblocking STD-H1. Spec had no findings. review-complete-0022 preserves that verdict.
- fix-start-0023 authorizes this fresh fix, attempt 5.

## Changed files
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/delivery-integration.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-evidence.ts`

## Final check references
- Owner contract manifest and definition discovery passed. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-worktree-contracts.log
- 48 pass;  0 fail;  184 expect() calls. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-receipt-recovery.log
- Owner contract manifest and definition discovery passed. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-muxer-contracts.log
- Scoped production TypeScript passed. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-types.log
- 9 pass;  28 filtered out;  0 fail;  315 expect() calls. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-history-readers.log
- 40 pass;  0 fail;  368 expect() calls. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-model-owner.log
- 42 pass;  0 fail;  150 expect() calls. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-reader-callers.log
- 1 pass;  78 filtered out;  0 fail;  238 expect() calls. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-removed-source.log
- 2 pass;  77 filtered out;  0 fail;  202 expect() calls. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-required-fields.log
- 5 pass;  74 filtered out;  0 fail;  892 expect() calls. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-owning-consumers.log
- 8 pass;  71 filtered out;  0 fail;  180 expect() calls. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-retained-delivery.log
- Source clean. workflows/worktree-phase-delegation-06-recovery/artifacts/evidence/fix-result-0024/verified-source-clean.log

## Current fix


## Fix result fix-result-0024

This fresh fix consumes review-result-0021 and review-complete-0022. It resolves STD-5 and STD-6 only. STD-H1 remains a nonblocking heuristic outside this fix.

### Current source
- Commit: `f9620aff122a721003519c083432338ece9162a7`
- Tree: `301245c8fa72d3c5eb5eae38d5d778ae722b1259`
- Branch: feature/worktree-phase-delegation-06-recovery; base: master.

### Current implementation
- Compile the owning launch-policy and finish-authorization definitions before interpreting artifact fields. Reject mixed, unknown, and missing explicit identities.
- Reuse the muxer owner's model-check validator for both live checks and retained worker snapshots. It validates the owning check/state definitions and existing runtime bindings.
- Require a valid captured_at calendar timestamp. Compare capture with the matching phase start and durable worker observation. Do not use the current clock to invent historical launch evidence.
- Keep the shared history/publication boundary, retained v1-v3 bytes, unmarked parent finish handling, authorization/checkpoint guards, and earlier STD-3, STD-4, and SPEC-3 fixes.

### Current validation
155 focused tests and 2,529 assertions passed after the final source edit and commit. Scoped production TypeScript and both worktree/muxer owner contract checks passed. The source-clean check found no staged, unstaged, or untracked files. No whole suite ran.

The new cases use actual loadTicketWorkflow, recoveryDecision, and next publication. They reject mixed/unknown/missing policy, authorization, check, and state identities; invalid owning content; missing/malformed/calendar-invalid/after-start/after-result captures; and a policy captured after its worker boundary. Valid prelaunch controls and retained-version byte-preservation controls pass. The old review probe's BUG-acceptance assertions are not acceptance evidence.

- [Result](../../events/fix-result-0024.yaml)
- [Snapshot](../snapshots/pr-draft-fix-result-0024.md)
- [Exact commands and results](../evidence/fix-result-0024/validation-results.json)
- [All attempts](../evidence/fix-result-0024/validation-attempts.json)
- [Consumed review](../reviews/review-review-result-0021.md)

### Current limits and ownership
LSP could not locate TypeScript. Static caller tracing and the scoped compiler supplied source checks. Initial checks found a TypeScript assertion error and an old authorization-message assertion; both corrections passed final checks. The commit amendment selected one assertion but also reported plugin catalog paths. The discrepancy was reported; no unrelated edits were discarded.

The state is FIXED, not REVIEW_PASSED. The retained FAILURE covers the old source. The parent owns receipt validation, acknowledgement, worker shutdown, completion 0025, and any later review. No merge, rebase, push, finish, ticket completion, source cleanup, or review launch ran.


