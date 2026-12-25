---
blocked_by: []
id: worktree-stream-coordination-01-scoped-commits
parent: worktree-stream-coordination
schemaVersion: tracker-ticket/v2
sequence: 1
title: Preserve unrelated changes during scoped commits
triage: ready-for-agent
type: bug
work_status: unclaimed
---

## Problem

The commit procedure requires whole-checkout unstaging and broad change grouping. These instructions conflict with concurrent agents and scoped tracker publication.

## What to build

An agent commits only changes owned by its current operation. Unrelated staged changes and dirty files remain unchanged. The commit procedure does not require a clean main checkout or an implicit rebase.

## Acceptance criteria

- A scoped tracker commit succeeds beside unrelated staged, unstaged, and untracked changes.
- The commit contains only the authorized changes. Unrelated index entries and working-file bytes remain unchanged.
- Concurrent changes in an owned file require line-level ownership or an explicit conflict. A path match alone does not grant ownership.
- The procedure does not unstage the whole checkout, use a shared stash, or rebase a branch without workflow authority.
- A competing commit on the same lines causes a fresh draft or a scoped conflict. It does not include another agent's work.
- Commit instructions and calling tracker/worktree procedures use the same ownership and success rules.

## Testing decisions

Use disposable repositories with mixed index state, same-file edits by separate owners, and a competing commit. Compare exact selected commit content, index entries, and unrelated file bytes.

## Scope boundaries

Keep Conventional Commit rules and resolved ticket references. Do not change product integration or storage routes.

Keep approval, exact-source review, publication, and resource ownership requirements intact. Include essential user and agent instructions with the delivered slice.

## Dependencies

This ticket has no start-time prerequisites.

## Comments
