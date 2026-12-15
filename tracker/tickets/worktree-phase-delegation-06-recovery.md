---
blocked_by: 
  - worktree-phase-delegation-04-launch
id: worktree-phase-delegation-06-recovery
parent: worktree-phase-delegation
schemaVersion: tracker-ticket/v2
sequence: 6
title: Recover delegated phases and finish after source removal
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Extend worktree lifecycle and recovery support for delegated submit and finish operations. Bind durable launch-policy evidence to bounded receipts. Permit authorized finish delivery after source removal without weakening reviewed-source or cleanup rules.

## Acceptance criteria

- Validate matching start/result/completion relationships for submit and finish as well as existing phases. Preserve finish checkpoint chains and exact source identity.
- Store a launch-policy snapshot before launch. Retain config reference/hash, phase, caller identity, requested selector, selected agent, native target, and complete effective custom instructions.
- Keep observed worker identity separate from requested selection. Reference snapshots from bounded receipts with verified artifact metadata. Temporary prompt deletion does not erase policy evidence.
- A valid child result without parent completion requires reconciliation, not a new push, pull request, or merge. Confirm actual remote effects before retrying interrupted operations.
- Observe submit and finish workers by recorded run/session identity even when execution occurs in a surviving checkout. Do not infer ownership from source cwd alone.
- Permit a finish child result after source removal through frozen Git objects, verified repository identity, explicit authorization, and durable checkpoint evidence. Do not broadly skip source checks.
- Intermediate finish checkpoints preserve final delivery capacity. The final worker result and parent completion remain distinct.
- Keep control-session shutdown separate from source/candidate cleanup. The parent verifies worker shutdown after result delivery. Preserve cleanup's busy-process and ownership guards.
- Preserve pending pull requests, partial publication, failed cleanup, and uncertain effects as explicit recovery states. Never invent FINISHED.
- Declare required contract versions and retain historical records unchanged. Add focused receipt, delivery, recovery, and artifact checks.

## Proposed file changes

Paths are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

- scripts/receipt-diagnostics.ts: extend child parent/completion relationships.
- scripts/phase-context.ts and scripts/write-result.ts: authorized source-removed child publication and checkpoint delivery.
- scripts/recovery.ts and scripts/inspection.ts: observed worker ownership and side-effect reconciliation.
- Affected receipt/context definitions, contracts.json, validators, and bounded artifact handling.
- scripts/receipt-diagnostics.test.ts, delivery-integration.test.ts, recovery.test.ts, and related focused receipt/policy tests.

The preceding launch ticket supplies verified worker selection and retained generic launch evidence. This ticket supplies safe worktree lifecycle support before fresh submit/finish dispatch.

## Verification

Exercise removed-source child delivery, matching and mismatching parent chains, pending PRs, push/merge success followed by missing completion, active workers outside source cwd, checkpoint delivery, artifact hashes, and cleanup pending. Assert that recovery does not repeat verified mutations.

## Comments


- 2026-12-14T06:01:44.983Z: FAILURE. Reviewed commit `be5ef66e9335ce625624d0c70108942e5477e340`, tree `58b7d57d8dc6facbfe938ac6c7312421aeee595b`. [Independent review](../../workflows/worktree-phase-delegation-06-recovery/artifacts/reviews/review-review-result-0008.md).

- 2026-12-14T08:09:54.415Z: FAILURE. Reviewed commit `d719a60d888f65e397faf4d25373a389c7451a1e`, tree `7a6ff898cb214d49df51180bc90f88fb75142995`. [Independent review](../../workflows/worktree-phase-delegation-06-recovery/artifacts/reviews/review-review-result-0014.md).


- 2026-12-14T11:29:40.919Z: FAILURE. Reviewed commit `40a24b62727272d924436eefda48ee5e1f9696d6`, tree `3caf281edc1a0e2fe6ffab97cfbfe73d2f40ca7c`. [Independent review](../../workflows/worktree-phase-delegation-06-recovery/artifacts/reviews/review-review-result-0021.md).

- 2026-12-14T12:20:56.532Z: FAILURE. Reviewed commit `f9620aff122a721003519c083432338ece9162a7`, tree `301245c8fa72d3c5eb5eae38d5d778ae722b1259`. [Independent review](../../workflows/worktree-phase-delegation-06-recovery/artifacts/reviews/review-review-result-0027.md).

- 2026-12-15T00:51:38.961Z: SUCCESS. Reviewed commit `c596db5c5f226162fea3d97fa71c1f528d0b87cd`, tree `d788e3ff8d1d32dfefc20d3f2926fef2d444695c`. [Independent review](../../workflows/worktree-phase-delegation-06-recovery/artifacts/reviews/review-review-result-0034.md).
