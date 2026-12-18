---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-08-documentation
receipt_id: fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480
source_commit: 8aa6f8784e53ab236a156c10e02a7c0420556a70
source_tree: 2fe7aa43f8278c7b0d2f9665d5f978d2cf529fca
---

# Document and verify phase delegation configuration

Purpose: Record the Tern rollback correction for review. Readers: the dispatcher and reviewer. Date: 2026-12-19.

## Problem

The previous rollback read a target's current manifest to choose the link ID. A missing target stopped the rollback. A changed ID could replace an unrelated link.

## Change

- **STD-001 and SPEC-04:** `mise/conf.d/shells-tern/docs/tern-setup/HOWTO.md` now copies the original `.path` files or records their absence before setup. Rollback restores those exact entries by fixed ID without calling `tern plugin link`. The guide tells readers to stop for missing targets or changed IDs. It separates link recovery from package recovery and load status.
- **Scope:** Only the Tern setup guide changed in `8aa6f8784e53ab236a156c10e02a7c0420556a70`.

## Validation

- [Tern rollback](../evidence/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480/tern-rollback.log): The five authored blocks match the fixture. Tern 0.9.60 passed successful and repeat setup. A malformed second package stopped setup after the first changed. The cases cover original bytes, original absence, a missing target, a changed ID, and a changed ID held by an unrelated plugin. All prior entries compare byte for byte and no unexpected links appear.
- [Runnable Bash assertions](../evidence/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480/tern-rollback.sh) and [command fixture](../evidence/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480/tern-commands.json): Run the script from a checkout that contains `8aa6f8784e53ab236a156c10e02a7c0420556a70`. Pass that commit as its only argument. Keep the command fixture beside the script.
- [Website build](../evidence/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480/website-build.log): One `mise run website:build` passed in an isolated checkout of the committed source. Typecheck, prerender and guide export passed.
- [Browser checks](../evidence/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480/guide-browser.log): The desktop and narrow views render the exact shell blocks. Module → capability → guide → capability works at 1280 and 390 CSS pixels. The narrow return link works with Enter and shows a focus outline. The guide has no page overflow or broken images.
- [Desktop capture](../evidence/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480/tern-guide-1280.png), [narrow capture](../evidence/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480/tern-guide-390.png), and [resource cleanup](../evidence/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480/cleanup.log): The owned browser, preview and isolated checkout daemon stopped. The dispatcher retains the worker pane.

## Remaining review findings

The last review found FAILURE on the pre-fix source. This result resolves STD-001 and SPEC-04 for fresh review. It does not change the prior verdict.

STD-002, STD-003, STD-004, STD-005, STD-006, SPEC-05, and SPEC-03 remain out of scope and unresolved.

## Verification limits

Tern ran on Linux in disposable configuration directories with no daemon. This proves file restoration, not GUI activation, macOS execution, or Windows behavior. The browser used a local static preview; hosted links and a full accessibility audit were not tested. The first two harness runs failed on command extraction and shell variable setup. A browser assertion first expected local scrolling, but the narrow guide wraps code. The retained passing runs correct those harness assumptions without changing the source commit.

## Supporting records

- [Canonical ticket](../../../../tracker/tickets/worktree-phase-delegation-08-documentation.md)
- [Consumed review artifact](../reviews/review-review-result-656e7afc-5bdd-4f46-9c57-6e3bcc56bd98.md), [review result](../../events/review-result-656e7afc-5bdd-4f46-9c57-6e3bcc56bd98.yaml), and [review completion](../../events/review-complete-0026.yaml)
- [Fix authorization](../../events/fix-0027.yaml) and [fix result](../../events/fix-result-7bd1a0fc-4b3d-44ea-9b32-8252166dc480.yaml)
- [Prior draft](pr-draft-fix-result-ba5cf4ce-df94-4ae3-b27a-5a3b0c41a092.md)

No tracker, projection, pull request, merge, or push operation ran. The dispatcher owns acceptance and projection updates.
