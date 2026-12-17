---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-08-documentation
receipt_id: start-result-070b0f2d-46e7-4e9c-a941-b4fca62afcc4
source_commit: 642d9403d8241022dc39c1c2853db7647dfe90f3
source_tree: ca8abf7866709d256670982d03cbfb0a6fc48359
---

# Worktree phase delegation documentation

## Overview

Start recovery, attempt 2, for [the canonical ticket](../../../../tracker/tickets/worktree-phase-delegation-08-documentation.md). The documentation is preserved. Acceptance stays blocked because the existing website workflow cannot build the affected pages with the current module inventory.

## Implementation

The preserved commit documents policy storage, the five phases, active model selection, verified workers, and publication recovery. Its how-to uses the existing module, bundle, and skill navigation. Attempt 2 changed no source files.

## Changed files

These are the files in the preserved source commit, including prior bundle-version metadata:

- `README.md`
- `docs/website/content/bundles/developer/04-worktree-workflow.md`
- `docs/website/content/bundles/developer/skills/worktree/source-note.md`
- `mise/conf.d/devtools-agent/README.md`
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/storage.md`
- `mise/conf.d/devtools-agent/bundles/developer/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/how-to-configure-phases.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md`
- `mise/conf.d/devtools-agent/docs.json`

## Validation

- **Read-only commands:** [Resolver and both policy inspection entrypoints](../../artifacts/evidence/documentation-recovery-start-0005/documented-commands.log) passed. The two inspection reports matched and both resolved five phases.
- **Examples and links:** [Both TOML blocks, five policy selections, 20 introduced local links, and three introduced website links](../../artifacts/evidence/documentation-recovery-start-0005/examples-and-links.log) passed. The previous broader check covered 48 local links and fragments.
- **Owner tests:** [38 policy tests](../../artifacts/evidence/documentation-recovery-start-0005/policy-tests.log) and [15 selected storage tests](../../artifacts/evidence/documentation-recovery-start-0005/storage-tests.log) passed.
- **Retained browser evidence:** [The prior Chromium checks](../../artifacts/evidence/documentation-start-0001/browser-checks.json) covered the module, bundle, skill, and guide at 1280 and 390 pixels. They exercised module-to-bundle-to-guide, guide-to-skill by keyboard, and the return link. The prior isolated development preview excluded the unrelated shells-tern module. This was not a production build. Attempt 2 checked the evidence hashes and inspected the retained narrow captures; it did not launch a new browser.
- **Build blocked:** [The earlier unmodified build](../../artifacts/evidence/documentation-start-0001/website-build.log) failed because shells-tern/docs.json is missing. [Workflow inspection](../../artifacts/evidence/documentation-recovery-start-0005/website-scope.log) found no supported scoped build or preview without changing module discovery. The failed build was not rerun.

## Review and publication

No independent review ran. No reviewer verdict or review findings exist. No source commit, merge, push, tracker change, or new service occurred in attempt 2.

The affected site still needs a production build and browser check once the out-of-scope module manifest issue is resolved. The earlier preview also reported missing title frontmatter in an unrelated capturing-ideas guide. Policy checks do not prove provider access or invisible provider routing. Unsupported adapter boundaries remain documented in the owner reference.

## Supporting records

- [Authorized start](../../events/start-0005.yaml) and [current blocked result](../../events/start-result-070b0f2d-46e7-4e9c-a941-b4fca62afcc4.yaml).
- [Prior result](../../events/start-result-7c63c637-4891-4eb1-914f-0f51a6ec7f9c.yaml) and [acceptance blocker](../../events/start-acceptance-blocked-0003.yaml).
- [Retained evidence index](../../artifacts/snapshots/evidence-index-start-result-7c63c637-4891-4eb1-914f-0f51a6ec7f9c.json) and [hash verification](../../artifacts/evidence/documentation-recovery-start-0005/prior-evidence-check.log).
- [Launch policy](../../artifacts/snapshots/launch-policy-start-0005.json) and [released worker model](../../artifacts/snapshots/worker-model-start-0005-070b0f2d-46e7-4e9c-a941-b4fca62afcc4.json).

