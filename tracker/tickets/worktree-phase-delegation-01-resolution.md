---
blocked_by: []
id: worktree-phase-delegation-01-resolution
parent: worktree-phase-delegation
schemaVersion: tracker-ticket/v2
sequence: 1
title: Resolve worktree configuration through shared-context
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Expose a read-only worktree configuration resolver through shared-context. Return the optional policy location under the active alignment store with its canonical reference, store, and publication rule. Preserve an authored policy during initialization and alignment migration.

## Acceptance criteria

- The typed worktree-config resolver identifies docs/agents/worktree.toml through the alignment route, independent of ticket, workflow, and evidence routes.
- Repository, shared, and mixed routes return the correct location and reference. No additional storage route is required.
- Read-only resolution works when the optional file is absent. It creates no directories, identity files, or policy files.
- Path containment rejects escaping or dangling symlinks. Missing policy and invalid path resolution remain distinct outcomes.
- Initialization preserves an existing authored policy. Conflicting destination content remains intact and receives an explicit report.
- Alignment migration carries the policy with the existing agent-configuration subtree and rejects conflicting destinations before route mutation.
- Linked checkouts retain explicit checkout authority. Changing execution cwd cannot silently select another policy during a prepared launch.
- Document the new resolver and location with focused examples. Focused resolution, initialization, and migration tests pass.

## Proposed file changes

Paths are relative to mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/.

- scripts/shared-context/lib.ts: add typed record resolution and the initialization carry behavior.
- scripts/shared-context/cli.ts: accept the new resolver kind.
- references/layout.md: describe the fixed location and alignment ownership.
- references/storage.md and references/contracts.md: describe route, initialization, migration, and read-only behavior.
- test/layout.test.ts: cover store combinations, linked checkouts, conflicts, containment, and no-write resolution.

Keep model policy parsing out of shared-context. The worktree policy ticket owns content validation.

## Verification

Use the installed resolver against isolated repository/shared/mixed fixtures. Assert returned paths, references, publication rules, and unchanged storage after read-only calls. Exercise initialization and migration with authored and conflicting files.

## Comments


- 2026-12-13T05:26:47.344Z: SUCCESS. Reviewed commit `36256f9640c66b139c20710c879192792aef5f2b`, tree `84493312799df4a4c48ddc90658242065cfe58d0`. [Independent review](../../workflows/worktree-phase-delegation-01-resolution/artifacts/reviews/review-review-0005.md).

- 2026-12-13T09:37:42.007Z: SUCCESS. Reviewed resolved commit `8bb52b3ea97f6ad0a5b131b7b25ca73f2ab67bc3`, tree `bdfb38318dd5b4c42c1e51109880b20bb2ba0bc4`. [Independent resolution review](../../workflows/worktree-phase-delegation-01-resolution/artifacts/reviews/review-review-0011.md).
