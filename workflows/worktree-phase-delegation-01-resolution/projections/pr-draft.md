---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-01-resolution
receipt_id: implementation-0002
source_commit: 36256f9640c66b139c20710c879192792aef5f2b
source_tree: 84493312799df4a4c48ddc90658242065cfe58d0
---

# Worktree configuration resolution

## Ticket and problem

[Ticket](../../../../tracker/tickets/worktree-phase-delegation-01-resolution.md): resolve the optional worktree policy through shared-context.
Callers need its alignment-owned location without assuming that ticket and workflow stores match.

## Implementation

The typed resolver returns the fixed policy location, store, reference, and publication rule.
It adds no route and does not parse model policy.
Read-only calls preserve absent stores. Escaping and dangling symlinks fail.
Shared initialization preflights configuration conflicts before writes and preserves authored policy bytes.
Alignment migration carries policy through the agent-configuration subtree and rejects conflicts before route changes.
Explicit checkout context remains authoritative when Git executes from another directory.

## Changed files

Paths are relative to mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/.

- scripts/shared-context/lib.ts: typed resolver, initialization preflight, and policy migration containment.
- scripts/shared-context/cli.ts: worktree-config selector.
- scripts/shared-context/test/layout.test.ts: isolated requested acceptance fixtures and CLI coverage.
- references/layout.md: fixed location, examples, and explicit checkout authority.
- references/storage.md: initialization and migration behavior.
- references/contracts.md: resolution and opaque-policy boundary.

## Validation

- PASS: Bun focused tests across layout, shared-context, API, contracts, onboarding, projects, explorer, and explorer-features. 164 tests, 2034 assertions, zero failures.
- PASS: scoped TypeScript check with the project compiler options and shared-context sources and declarations.
- FAIL, unrelated: project `typecheck` reports missing yaml@2.8.1 and mdast-util-from-markdown@2.0.2 in skills/research/scripts/owner.ts, plus resulting type errors.
- Acceptance fixtures ran all repository/shared alignment combinations, mixed independent routes, absent policy/store, linked checkout authority, policy conflicts, source/destination symlink escapes and dangling links, initialization preservation, and migration both ways.
- LSP references unavailable: the server could not locate a TypeScript installation. Text caller discovery selected the caller test files.

Full outputs: [tests](tests-implementation-0002.log), [project typecheck](typecheck-implementation-0002.log), [scoped typecheck](scoped-typecheck-implementation-0002.log).
The temporary ignored-use dependency link was removed. No services were started.

## Review and merge

Original independent review: SUCCESS for source 36256f9640c66b139c20710c879192792aef5f2b. No blocking findings.
Review: [review-0005](../events/review-0005.yaml). Artifact: [independent review](../artifacts/reviews/review-review-0005.md).
Parent review completion: [review-complete-0006](../events/review-complete-0006.yaml).
Source commit: 36256f9640c66b139c20710c879192792aef5f2b. Source tree: 84493312799df4a4c48ddc90658242065cfe58d0.
Final publication and completion are recorded below.

## Open questions

No implementation questions remain. The unrelated research dependencies still prevent a green project-wide typecheck.

## Consumed references

- tracker/tickets/worktree-phase-delegation-01-resolution.md
- workflows/worktree-phase-delegation-01-resolution/events/start-0001.yaml

## Produced references

- workflows/worktree-phase-delegation-01-resolution/events/implementation-0002.yaml
- workflows/worktree-phase-delegation-01-resolution/artifacts/snapshots/pr-draft-implementation-0002.md
- workflows/worktree-phase-delegation-01-resolution/artifacts/snapshots/tests-implementation-0002.log
- workflows/worktree-phase-delegation-01-resolution/artifacts/snapshots/typecheck-implementation-0002.log
- workflows/worktree-phase-delegation-01-resolution/artifacts/snapshots/scoped-typecheck-implementation-0002.log

## Final review and publication

Latest verdict: SUCCESS for resolved source `8bb52b3ea97f6ad0a5b131b7b25ca73f2ab67bc3`.
[Review receipt](../events/review-0011.yaml), [review artifact](../artifacts/reviews/review-review-0011.md), [parent completion](../events/review-complete-0012.yaml).
No blocking findings remain.
Squash integration `b797c949224442e2d5b736b6e4cdc73f4f25c798` is published to origin/master.
Candidate-bound producer/caller tests, scoped TypeScript, plugin coherence, and normal pre-merge hook passed.
The ticket is completed and published. Adopted source and integration workspaces are removed; original source is preserved.
[Terminal receipt](../events/finish-result-0019.yaml).
