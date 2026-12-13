# Capture and reopen an idea

## Current state

FINISHED. [Terminal finish receipt](../events/finish-result-0053.yaml) records the verified boundaries. The canonical [ticket](../../../tracker/tickets/idea-capture-and-conversion-01-capture.md) is completed and published.

Reviewed source: `fe73fddd84943add65f2debf6f241206db730620`, tree `90c1e7fb910996e2f58da90e7224f9226940d4af`. Squash integration: `013c8ba4fef27a54f0511c609bf528b00f77c3e6`, tree `a7e5c9c3098c17624e0075898b0946bd3b42ffaa`.

## Problem and delivery

Explicit capture saves a supplied sentence and bounded conversation without starting research, conversion or implementation. Public create, read, list, check and approved update operations support later-session reopening. Original text, stable concept identities, separate suggestions, relationships, authored metadata and YAML comments survive supported edits.

## Changed files

The exact reviewed scope contains these 20 paths. Accepted-base reconciliation remains separate from this feature diff.

- `bun.lock`
- `mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/references/contracts.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/cli.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/package.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/capturing-ideas/how-to-capture-an-idea.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/SKILL.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/contracts.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/contracts/idea-v1.json`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/ideas.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/idea-schema.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/ideas.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/record-schema.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/records.ts`

## Review and findings

[review-0045](../events/review-0045.yaml): SUCCESS on the exact approved source. Standards and Spec have zero findings. [Single immutable review](../artifacts/reviews/review-review-0045.md) and [parent completion](../events/review-complete-0046.yaml) retain the evidence.

All prior relationship, publication-result, reference, concept-metadata and YAML-node preservation findings are resolved for this source. No findings remain. Historical verdicts were not inherited after the [approved source transition](../events/source-approval-0043.yaml).

## Validation

Fresh source checks passed: 24 public/schema tests with 432 assertions; 2 caller tests with 8 assertions; scoped TypeScript; preservation probes; and contract manifests. [Source review evidence](../artifacts/reviews/review-review-0045.md) contains the exact commands and limits.

All five actual integration-candidate entries exited 0: the normal pre-merge hook, frozen-lockfile installation, both prescribed test commands and generated-version validation. [Execution evidence](../artifacts/snapshots/integration-execution-0049.json) binds each check to the actual integration commit and tree. Candidate test logs retain the Bun banner rather than assertion summaries; source counts above come from the fresh review logs.

Accepted-base reconciliation passed 105 scoped tests with 300 assertions and scoped TypeScript. [Final base compatibility review](../artifacts/reviews/review-base-reconciliation-de31ed2e.md) covers that separate input. A broader agent-core typecheck found pre-existing research import errors; [unrelated diagnostics](../artifacts/snapshots/base-reconciliation-unrelated-typecheck-0042.log) remain preserved and unfixed.

## Integration and publication

Configured policy: squash/direct to origin/master. Frozen integration base: `9cf594edaa43f949d8b48f0e68990ff70e4e4e66`. Actual single parent and expected tree matched. The reviewed source stayed unchanged during integration.

[Prepared boundary](../events/finish-prepared-0048.yaml), [merged boundary](../events/finish-merged-0049.yaml) and [published boundary](../events/finish-pushed-0050.yaml) retain the complete mapping. Source publication used a non-force push.

The owning tracker command changed only work_status from claimed to completed. Separate tracker commit `99c046b696b759c67056b0d10ffd2ba1def83209` was published. [Completed-ticket boundary](../events/finish-ticket-completed-0051.yaml) records validation, readback and remote reachability. Later legitimate base advancement does not invalidate this evidence.

## Resources

[Guarded cleanup](../events/finish-worktrees-removed-0052.yaml) confirms deletion and exact path absence for the adopted resolved source and integration candidate. All three current review run inventories are stopped. Their owned Tern blocks are absent; the parent and unrelated sessions remain. Both owned experimental checkouts were removed normally.

The original pre-transition source checkout is preserved. It is not the adopted source and is not a prune candidate. The frozen reviewed Git ref remains retained. User changes, peer worktrees, unrelated stale worktrees and remote branches were not removed.

## Preserved history

[Implementation](../events/implementation-0002.yaml). Corrections: [fix-0011](../events/fix-0011.yaml), [fix-0017](../events/fix-0017.yaml), [fix-0023](../events/fix-0023.yaml), [fix-0029](../events/fix-0029.yaml), [fix-0035](../events/fix-0035.yaml). [Last correction draft](../artifacts/snapshots/pr-draft-fix-0035.md).

Earlier immutable reviews: [review-0008](../artifacts/reviews/review-review-0008.md), [review-0014](../artifacts/reviews/review-review-0014.md), [review-0020](../artifacts/reviews/review-review-0020.md), [review-0026](../artifacts/reviews/review-review-0026.md), [review-0032](../artifacts/reviews/review-review-0032.md), [review-0038](../artifacts/reviews/review-review-0038.md). Review 0038 accepted original source `976e7a20`; review 0045 independently accepted the resolved source. Every historical verdict remains bound to its own commit.

[Interrupted finish 0041](../events/finish-failed-0041.yaml) stopped before integration. [Reconciliation approval 0042](../events/reconciliation-approval-0042.yaml) authorized the later isolated reconciliation. Local staged and remote histories were preserved. No historical receipt or review was rewritten.

## Verification limits

The original live capture and later-session reopen proof remains historical. Current public persistence checks passed after the corrections; no new live capture or native Windows session is claimed by this finish.
