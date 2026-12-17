---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-08-documentation
receipt_id: start-result-7c63c637-4891-4eb1-914f-0f51a6ec7f9c
source_commit: 642d9403d8241022dc39c1c2853db7647dfe90f3
source_tree: ca8abf7866709d256670982d03cbfb0a6fc48359
---

# Document phase delegation configuration

## Ticket and problem

[Canonical ticket](../../../tracker/tickets/worktree-phase-delegation-08-documentation.md).
Maintainers need one policy procedure that matches the delivered five-phase behavior and adapter limits.

## Implementation summary

The canonical policy reference now covers storage, selection, approvals, live-model evidence, and interrupted publication recovery.
The adjacent how-to guide uses the existing website route. Module, bundle, skill, and README links make it reachable.
Shared-context and muxer guides link their respective owners. No product behavior or contract definition changed.

## Changed files

- **Source:** `docs/website/content/bundles/developer/04-worktree-workflow.md`.
- **Source:** `docs/website/content/bundles/developer/skills/worktree/source-note.md`.
- **Source:** `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md`.
- **Source:** `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/storage.md`.
- **Source:** `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/SKILL.md`.
- **Source:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/how-to-configure-phases.md`.
- **Source:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md`.
- **Source:** `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/SKILL.md`.
- **Source:** `mise/conf.d/devtools-agent/docs.json`.
- **Source:** `mise/conf.d/devtools-agent/README.md`.
- **Source:** `README.md`.

## Validation results

- **Policy owner:** 38 tests passed.
- **Storage owner:** 15 selected policy tests passed. The cases include mixed stores, initialization, migration, conflicts, and symlink rejection.
- **Examples and links:** Both TOML blocks passed the delivered parser. All five phase selections and 48 local links/fragments passed.
- **Read-only commands:** The shared-context resolver and both policy inspection entrypoints passed from the designated context checkout.
- **Actual rendering:** Module, bundle, skill, and guide navigation passed in Chromium at desktop and narrow widths. Keyboard back navigation passed.
- **Build limit:** The full build failed on the unrelated absent `mise/conf.d/shells-tern/docs.json`. The isolated preview excluded only that module.
- **Content limit:** The existing capturing-ideas how-to lacks title frontmatter. Production static build success remains unverified.
- **Runtime limit:** Examples passed syntax and policy checks, not provider-access checks. No destructive demonstration or extra phase launch occurred.

## Review history

No independent review ran in this implementation phase. No reviewer verdict exists.
No findings were resolved or accepted through this phase.

## Open questions and remaining findings

The pre-existing website inventory and content issues need their own owner. They remain unchanged.
No implementation design question remains open. Runtime and verification limits remain explicit in the guides.

## Merge status

The source is committed on `worktree-phase-delegation-08-documentation`.
No merge, push, ticket completion, or review launch occurred.
The parent owns result acceptance and worker shutdown.

## Supporting records

- **Authorization:** [Phase start](../events/start-0001.yaml).
- **Result:** [Implementation result](../events/start-result-7c63c637-4891-4eb1-914f-0f51a6ec7f9c.yaml).
- **Launch policy:** [Immutable selection policy](../artifacts/snapshots/launch-policy-start-0001.json).
- **Worker evidence:** [Released model observation](../artifacts/snapshots/worker-model-start-0001-7c63c637-4891-4eb1-914f-0f51a6ec7f9c.json).
- **Verification:** [Complete summary](../artifacts/evidence/documentation-start-0001/verification-summary.json).
- **Browser checks:** [Measured layout and navigation](../artifacts/evidence/documentation-start-0001/browser-checks.json).
- **Build log:** [Unmodified build failure](../artifacts/evidence/documentation-start-0001/website-build.log).
- **Policy checks:** [38 passing tests](../artifacts/evidence/documentation-start-0001/policy-owner-tests-complete.log).
- **Storage checks:** [15 passing tests](../artifacts/evidence/documentation-start-0001/policy-storage-owner-tests.log).
- **Example checks:** [Parser and link output](../artifacts/evidence/documentation-start-0001/documentation-checks-after-final-edit.log).
- **Commands:** [Final read-only command output](../artifacts/evidence/documentation-start-0001/documented-commands-after-final-edit.log).

