---
description: Frozen candidate review through independent Standards and Spec axes
title: "Independent review: worktree-receipt-recovery-04-repair"
type: Concept
---

# Independent review: worktree-receipt-recovery-04-repair

Review the approved conflict-resolution candidate before integration.

Reader: the worktree coordinator and fixer. Date: 2026-12-08T02:03:59.523585+00:00.

## Overview

Verdict: FAILURE. Preserve the deleted workflow history and correct the generated views before a fresh review.
The scoped checks passed. They do not approve the history deletions.

## Frozen scope

Ticket: `tracker/tickets/worktree-receipt-recovery-04-repair.md`. Backend: `local-markdown`.
Initiative: `tracker/initiatives/worktree-receipt-recovery/index.md`.
Source branch: `repair/worktree-receipt-recovery-04-repair`. Base branch: `master`.
Source commit: `1f8fd736d642941efeb2334cb2c17d22bc313992`.
Source tree: `d01de9946506c31157e57443363c561f97ea0f67`.
Review base: `78c6b059cd20e8f7f8ddd87d2f7f949a31e33435`.
Publication checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles`.
Source checkout: `/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/repair-worktree-receipt-recovery-04-repair`.
Approval: `source-approval-0019`. Parent start: `review-start-0020`. Attempt: 4.

The exact two-commit diff contains 18 paths. The inherited base update is outside this review.
The previous SUCCESS covers only the old source `07c1cc32fcc9d2012dd3a370236100034ad6f51f`.

```sh
git diff --no-renames 78c6b059cd20e8f7f8ddd87d2f7f949a31e33435 1f8fd736d642941efeb2334cb2c17d22bc313992
```

### Reviewed paths

- **Path:** `mise.toml`.
- **Path:** `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`.
- **Path:** `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`.
- **Path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md`.
- **Path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/path-repair.ts`.
- **Path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/publication-lock.ts`.
- **Path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts`.
- **Path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.ts`.
- **Path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/workflow.ts`.
- **Path:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts`.
- **Path:** `workflows/worktree-receipt-recovery-04-repair/artifacts/evidence/candidate-focused-check-0018.log`.
- **Path:** `workflows/worktree-receipt-recovery-04-repair/artifacts/evidence/candidate-history-check-0018.log`.
- **Path:** `workflows/worktree-receipt-recovery-04-repair/artifacts/snapshots/finish-blocked-0018.json`.
- **Path:** `workflows/worktree-receipt-recovery-04-repair/events/finish-approval-0016.yaml`.
- **Path:** `workflows/worktree-receipt-recovery-04-repair/events/finish-failed-0018.yaml`.
- **Path:** `workflows/worktree-receipt-recovery-04-repair/events/finish-start-0017.yaml`.
- **Path:** `workflows/worktree-receipt-recovery-04-repair/manifest.yaml`.
- **Path:** `workflows/worktree-receipt-recovery-04-repair/projections/latest-status.yaml`.

### Affected contracts

- **Contract:** Checksum-bound path-repair plan and append-only supplements.
- **Contract:** Shared publication locking for normal writers and repairs.
- **Contract:** Generated v4 receipt writer and legacy history readers.
- **Contract:** Muxer native launch evidence and v4 result-delivery handoff.

### Coordination assessment

The parent inventory was incomplete. It reported no hard blockers and no proposed reservations.
The previous finish owner stopped. The approved source remains separate from the publication checkout.
No observed record identifies a competing live owner of this read-only review target.
Shared publication and legacy-reader contracts require the scoped producer and consumer checks below.
This review does not approve future integration against a changed base.
The sole listed architecture decision concerns Pi Ink cleanup and does not apply here.

## Standards

Standards: FAILURE. STD-1 (high, NO ADR): restore the six deleted immutable workflow records and artifacts. STD-2 (medium, NO ADR): remove the generated-view schema downgrades and stale SUCCESS rewind. See finding fields for exact rules, locations, required changes, and validation commands. Coverage: all 18 paths in the exact requested diff; repair planning/application, retained identity proof, shared publication lock, writer integration, supplement consumer, production muxer fixtures, plugin manifests, mise configuration, and workflow merge resolution. No additional baseline smell findings. Validation: read-only exact diff and source inspection; no source changes or tests. Parent owns scoped runtime checks. Risk: runtime and concurrency behavior were not independently executed in this axis review.

### STD-1: high — NO ADR

File: `workflows/worktree-receipt-recovery-04-repair/events/finish-failed-0018.yaml`. Line: 1.

The candidate deletes finish-approval-0016, finish-start-0017, finish-failed-0018, both candidate check logs, and finish-blocked-0018.json. CONTEXT-MAP.md Ownership and worktree references/receipts.md Workflow layout require append-only events and immutable artifacts. The separate authoritative publication checkout does not authorize deleting retained files from the integration candidate.

Required change: Restore all six files byte-for-byte from the review base. Preserve subsequent publication-checkout history during integration; append recovery records instead of removing earlier attempts.

Validation:

```sh
git diff --no-renames 78c6b059cd20e8f7f8ddd87d2f7f949a31e33435 HEAD -- workflows/worktree-receipt-recovery-04-repair/events workflows/worktree-receipt-recovery-04-repair/artifacts
```

### STD-2: medium — NO ADR

File: `workflows/worktree-receipt-recovery-04-repair/manifest.yaml`. Line: 1.

The candidate downgrades manifest schemaVersion worktree-workflow/v3 to schema worktree-workflow/v2 and latest-status schemaVersion worktree-latest-status/v2 to schema worktree-latest-status/v1. It also rewinds both views from finish-failed-0018 to the old review-complete-0015 SUCCESS. Worktree references/contracts.md Current and historical records and Publication require current generated-view formats and owner-controlled updates. references/receipts.md Projection requirements requires views supported by retained receipts, not the earlier source approval.

Required change: Keep current view identities. Regenerate the views through write-view.ts from authoritative history after preserving the finish attempt; do not restore an obsolete successful-review projection.

Validation:

```sh
git diff --no-renames 78c6b059cd20e8f7f8ddd87d2f7f949a31e33435 HEAD -- workflows/worktree-receipt-recovery-04-repair/manifest.yaml workflows/worktree-receipt-recovery-04-repair/projections/latest-status.yaml
```

## Spec

FAILURE. SPEC-1 (high; NO ADR): workflows/worktree-receipt-recovery-04-repair/events/finish-failed-0018.yaml:1. The frozen candidate deletes three published finish receipts and their three evidence artifacts. The ticket requires: ‘Preserve every original receipt and parent link.’ The initiative forbids: ‘Rewrite historical receipts or change recorded outcomes.’ The accompanying projections conceal FINISH_FAILED behind the older REVIEW_PASSED state. Restore the original bytes and retain subsequent authoritative events. Reconcile through an appended record, not deletion. Validation: run the finding’s git diff command; these paths must not appear. Then inspect the retained workflow.

Coverage: exact 18-path diff between 78c6b059cd20e8f7f8ddd87d2f7f949a31e33435 and 1f8fd736d642941efeb2334cb2c17d22bc313992; ticket and initiative; checksum-bound plans/supplements; live and retained source proofs; native muxer run producer; generated v4 writer locking; legacy inspection; focused repair test assertions. No additional implementation finding established. No runtime test result claimed; parent owns scoped execution. LSP initialization failed because TypeScript was unavailable. No source edits or workflow receipts published.

### SPEC-1: high — NO ADR

File: `workflows/worktree-receipt-recovery-04-repair/events/finish-failed-0018.yaml`. Line: 1 (deleted file, original base line).

The candidate deletes finish-approval-0016.yaml, finish-start-0017.yaml, finish-failed-0018.yaml and their two logs and snapshot. It also rolls manifest/projection state from FINISH_FAILED back to REVIEW_PASSED. This violates the ticket requirement: ‘Append an immutable repair record with correction, evidence, and authorization. Preserve every original receipt and parent link.’ The initiative also forbids ‘Rewrite historical receipts or change recorded outcomes.’ Integration would erase the retained failed finish attempt and its checksum-bound evidence.

Required change: Restore the three receipts and three artifacts byte-for-byte from the reviewed base. Preserve subsequent authoritative history. Derive projections from retained history; use a new append-only record for any authorized reconciliation.

Validation:

```sh
git diff --diff-filter=D --name-only 78c6b059cd20e8f7f8ddd87d2f7f949a31e33435 <fixed-candidate> -- workflows/worktree-receipt-recovery-04-repair/events workflows/worktree-receipt-recovery-04-repair/artifacts
```

## Validation and evidence

The parent reviewer inspected the exact diff and confirmed that the frozen candidate lacks `finish-failed-0018.yaml`.
The authoritative publication checkout still contains all three finish events and their evidence.
The candidate also restores old view schemas and the earlier REVIEW_PASSED state.
These are candidate regressions, not missing records in the publication checkout.

The following checks ran in the frozen source checkout. Both returned exit code 0.
The first command passed 49 tests with 180 assertions across four files in 18.64 seconds.
It covers approved repair through inspection, ambiguous paths, changed checksums, stale plans, preserved bytes, native launch evidence, and competing publication.
The second command passed four historical-consumer tests with 78 assertions in 1.02 seconds.

```sh
BUN_OPTIONS=--install=fallback mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/repair.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-size.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-policy.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.test.ts
BUN_OPTIONS=--install=fallback mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect.test.ts --test-name-pattern 'history supplements|input refs|finish workspace repairs|relocation supplements'
```

Initial attempts failed before repair and spawn tests because version-qualified AJV imports lacked local dependencies.
The final checks used physical copies of existing isolated packages through an ignored `node_modules` link.
No package installation, tracked source change, full suite, or full build occurred.
Raw command output remains temporary transport evidence, not an authoritative output artifact.

Both independent axes used fresh muxer sessions and delivered validated `review-axis/v1` transport results.
Standards run: `7ce8a02d-e5e8-4a4d-9866-fe38c11a6dd9`.
Spec run: `18f35beb-57b5-4761-ae29-b2ac1a7d0c93`.
Both owned terminals closed normally through the muxer contract.
Subsequent resource observations reported `shutdown: confirmed` for both runs.
The source files remain unchanged. No commit, push, merge, tracker update, or projection update occurred.

## Verdict

FAILURE. Standards: two findings, worst severity high. Spec: one finding, worst severity high.
STD-1 and SPEC-1 describe the same history loss through separate review axes.
Preserve both reports. Restore immutable history and regenerate the current views before a fresh candidate review.

