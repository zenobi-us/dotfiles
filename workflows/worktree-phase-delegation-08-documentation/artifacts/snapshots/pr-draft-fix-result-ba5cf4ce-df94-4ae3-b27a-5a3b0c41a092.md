---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-08-documentation
receipt_id: fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092
source_commit: 24991480ac21b1805df31a50c1475b2340c16176
source_tree: 3e5a5010cb9f55c8f908256e554deee5134daeb9
---

# Document and verify phase delegation configuration

Purpose: Record the exact documentation fix for fresh review. Readers: the dispatcher and reviewer. Date: 2026-12-18.

## Problem

A failed Tern setup can leave earlier link changes in place. The phase policy reference did not distinguish same-agent explorer confirmation from cross-agent review dispatch.

## Changes

- **STD-001:** `mise/conf.d/shells-tern/docs/tern-setup/HOWTO.md` records every affected ID and target or absence. The rollback uses Tern link and unlink, then compares the targets before checking load status.
- **SPEC-01:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md` explains the explorer's live probe and same-agent limit. It links to the explicit cross-agent review path, including Claude Code dispatch to OMP or Pi with exact model IDs.

## Validation

- [Frozen diff](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/diff-check.log): Both whitespace checks passed.
- [Tern rollback](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/tern-rollback.log): The malformed second package failed after the first link changed. Rollback restored both prior targets. A separate case restored absence after the first link was added.
- [Explorer owner](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/explorer-confirmation.log): The same-agent row passed. The different-agent row and changed revision failed as expected. The owner parsed the documented policy examples.
- [Inspector](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/policy-inspection.log) and [source links](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/links.log): Entry points agreed for all five phases. The changed guide and policy links reached their expected owners.
- [Website build](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/website-build.log) and [browser assertions](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/browser-assertions.json): Build, navigation, rollback instructions and layout passed at 1280 and 390 CSS pixels. The owned preview and tab stopped.
- [Desktop Tern guide](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/tern-guide-1280.png) and [narrow Tern guide](../evidence/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092/tern-guide-390.png).

## Review and integration

The last independent verdict was FAILURE for the pre-fix source. This change resolves STD-001 and SPEC-01 and needs fresh review. No integration or push ran.

Non-blocking findings remain unresolved: STD-002, STD-003, STD-004, STD-005, STD-006, SPEC-02, SPEC-03.

## Coverage limits

- Tern 0.9.60 on Linux, disposable configuration, no daemon. No GUI, macOS, or Windows execution.
- The explorer check uses the owner confirmation validator with a fixture runtime identity. No phase worker, Claude Code, Pi, or model provider was launched.
- Local Chromium and static preview only. The policy reference is a source link, not a rendered article. No hosted Pages or GitHub navigation.

## Supporting records

- [Canonical ticket](../../../../tracker/tickets/worktree-phase-delegation-08-documentation.md)
- [Implementation result](../../events/start-result-b96d1abd-5339-4bd1-b5db-aae08d161e4e.yaml)
- [Prior draft](pr-draft-fix-result-6253247a-1400-4edf-a5b0-6d4c869cb781.md)
- [Consumed review](../reviews/review-review-result-16233e2e-500a-43eb-86b3-c172822237c5.md) and [completion](../../events/review-complete-0022.yaml)
- [Fix authorization](../../events/fix-0023.yaml) and [fix result](../../events/fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092.yaml)
- [Implementation and fix history](../../projections/implementation-log.md)
