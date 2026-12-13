---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-02-policy
receipt_id: finish-0016
source_commit: 98def6af3d41114b5d5bdac2d310b25b54ba38a0
source_tree: fd59512f1bd950942d0323d460fdd59cec41a420
---

# Phase policy implementation

## Summary

Implemented strict worktree-config/v1 parsing, five-phase selector precedence, explicit inheritance, per-agent aliases, instruction append, designated-checkout inspection, and config reference/digest retention.

## Problem

Worktree needs one read-only policy source before worker launch. Native selectors must remain separate from observed runtime models.

## Changed files

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/contracts.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/config-v1.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/context-resolution.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/context-resolution.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspect-policy.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/router.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/SKILL.md`

## Checks

88 focused policy, resolution, and view tests passed. One focused writer test passed. The real direct and router inspection commands passed and produced equal JSON. Contract validation passed. Repository typecheck exited 2 with existing diagnostics and version-qualified import declaration errors.

Exact argv, cwd, exit codes, source commit, and source tree appear in the validation artifact. Initial broad publication-test attempts exceeded 30/60-second deadlines; the scoped writer boundary passed in 2.15 seconds.

## Review and merge status

Review review-result-0005: SUCCESS for commit 98def6af3d41114b5d5bdac2d310b25b54ba38a0. Standards and Spec contain no blocking findings. Squash integration 418ff280e9a68b91e8ba50b49ed266fda8ab9e83 is published on origin/master. The ticket is completed.

## Open questions

- Repository typecheck remains non-green because of existing diagnostics and version-qualified module declarations; full output is retained. Runtime capture and launch verification remain outside this ticket.

## Canonical references

- Ticket: tracker/tickets/worktree-phase-delegation-02-policy.md
- Initiative: tracker/initiatives/worktree-phase-delegation/index.md
- Parent authorization: workflows/worktree-phase-delegation-02-policy/events/start-0001.yaml
- Implementation result: workflows/worktree-phase-delegation-02-policy/events/implementation-0002.yaml
- Validation: workflows/worktree-phase-delegation-02-policy/artifacts/snapshots/validation-implementation-0002.json
- workflows/worktree-phase-delegation-02-policy/artifacts/snapshots/focused-tests-implementation-0002.txt
- workflows/worktree-phase-delegation-02-policy/artifacts/snapshots/writer-test-implementation-0002.txt
- workflows/worktree-phase-delegation-02-policy/artifacts/snapshots/typecheck-implementation-0002.txt
- workflows/worktree-phase-delegation-02-policy/artifacts/snapshots/policy-cli-implementation-0002.json
- workflows/worktree-phase-delegation-02-policy/artifacts/snapshots/policy-router-implementation-0002.json
- workflows/worktree-phase-delegation-02-policy/artifacts/snapshots/contract-validation-implementation-0002.json


## Review history

- SUCCESS: [review-result-0005](../artifacts/reviews/review-review-result-0005.md). Frozen source: 98def6af3d41114b5d5bdac2d310b25b54ba38a0. Parent completion: events/review-complete-0006.yaml.
- Parent validation: 88 focused tests and real policy CLI passed. Review and axis panes closed. Phase-owned process shutdown is confirmed.

## Finish

Squash integration: 418ff280e9a68b91e8ba50b49ed266fda8ab9e83. Published to origin/master. Ticket completion is published. Source and both recorded integration candidates are removed. Phase-owned resource shutdown is confirmed.

Candidate validation: pre-merge hook, focused policy/resolution/view tests, and real policy CLI passed on the integrated commit. Source review remains bound to 98def6af3d41114b5d5bdac2d310b25b54ba38a0.

Terminal receipt: events/finish-0016.yaml. Integration evidence: artifacts/snapshots/integration-result-finish-0012.json. Cleanup evidence: artifacts/snapshots/cleanup-result-finish-0015.json.