---
schemaVersion: worktree-pr-draft/v1
workflow_id: worktree-phase-delegation-07-entrypoints
receipt_id: fix-result-567f9bed-b27f-4e31-8451-c5fc29c87fc5
source_commit: 2ce38ec4924bd3d130212d78b3182dfbd656cae5
source_tree: 611572442865413ff2c6f68295f7d25ac4e55297
title: Apply phase policy through explorer, goal, and review
type: Reference
---
# Apply phase policy through explorer, goal, and review

Purpose: Review policy-controlled entrypoints and the native OMP integration fix.
Reader: Maintainers and the next independent reviewer. Date: 2026-12-17.

## Overview

The fix resolves STD-1 and S1 on source 2ce38ec4924bd3d130212d78b3182dfbd656cae5, tree 611572442865413ff2c6f68295f7d25ac4e55297. Fresh independent review is required.

The earlier FAILURE verdict applies to source 15278697b6be673c6b3e292e1ca6fcf87162f904, not this changed source. This fix result is not a review verdict.

Ticket: [worktree-phase-delegation-07-entrypoints](tracker/tickets/worktree-phase-delegation-07-entrypoints.md). Initiative: [worktree-phase-delegation](tracker/initiatives/worktree-phase-delegation/index.md). Branch: worktree-phase-delegation-07-entrypoints. Base: master.

## Changes

Explorer actions retain the initiating coordinator and model while the dispatcher launches a fresh policy-controlled worker. Canonical policy, routes, caller identity, independent review, and goal accounting remain enforced.

The [initial implementation draft](workflows/worktree-phase-delegation-07-entrypoints/artifacts/snapshots/pr-draft-start-result-af754123-77c8-4e16-8953-af37022c6db2-validated.md) records the original entrypoint, goal, and review changes. This fix changes the following 19 files.

The [native host adapter](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/host.ts#L22-L32) selects public OMP capabilities without Pi-only UI imports. It retains the Pi path. Native rows, viewport sizing, project input, and keyboard handling use supported interfaces.

The [selected launch environment](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.ts#L103-L111) preserves an empty runtime directory. A muxer daemon cannot choose a different model-probe namespace. The [OMP version guard](file:///run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/worktree-phase-delegation-07-entrypoints/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/model-state.ts#L27-L42) permits only inspected releases 19.4.9 and 19.7.0.

- bun.lock
- mise/conf.d/devtools-agent/bundles/agent-core/package.json
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/host.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/host.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/index.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/explorer.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/modal.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/onboarding.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/terminal-text.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/explorer.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/queues-modal.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/adapter-fixture.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/model-state.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/omp-context.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-fixture.ts

## Native acceptance

Actual OMP 19.7.0 sessions opened /shared-context and delivered genuine confirmations for start, review, fix, submit, and finish. Each action reached a distinct fresh worker through the real dispatcher with the unchanged confirmation.

All five workers reported the expected openai-codex/gpt-6.1-sol model and passed worker authorization. Each deliberately returned blocked before product or publication work. These observations prove native entrypoint and verified-startup behavior, not successful product phase completion.

The initiating native owner retained its session, provider, model, and revision 1. Policy edits required fresh confirmation at both tested boundaries: while the dialog was open, and after Yes before allocation. The latter case used the same canonical fix ticket.

Synthetic history supplied action eligibility only. Test observers retained genuine prompts and refused autonomous coordinator tools. The root dispatcher performed the bound real launches. No UI controls or workflow states were fabricated.

Native keyboard checks covered Escape, paging, subsequence filtering, Ctrl+U, complete emoji-grapheme deletion, 80x24 resizing, Tracker/Files switching, report cancellation, and mutation-free onboarding cancellation. All test application hosts and actual acceptance workers closed. Terminal evidence does not claim a native Tern mouse or pixel audit.

[Own final acceptance](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0017-567f9bed/native197-acceptance.json) and [parent actual-worker acceptance](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/migration-parent-0017/parent-native197-acceptance.json) retain the scope and evidence. Parent evidence publication: b42e1381899906ca67ab52ffb8d187e0ca3888de.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Scoped consumers | 254 passed, 0 failed; 2744 assertions; 19 files | [Log](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0017-567f9bed/native197/logs/native197-verified-consumers.log) |
| TypeScript | Agent-core typecheck passed | [Log](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0017-567f9bed/native197/logs/native197-verified-typecheck.log) |
| Contracts | Runtime manifest, three model contracts, OKF reference passed | [Manifest](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0017-567f9bed/native197-files.json) |
| Native acceptance | Five real workers; both policy timing boundaries passed | [Parent manifest](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/migration-parent-0017/files-v2.json) |
| Source identity | Owning completed-result clean-source gate passed | [Identity](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/fix-0017-567f9bed/native197/logs/source-identity-clean-final.json) |

The final source checks ran after the last product edit. The parent independently passed the same 254 tests and typecheck. Language-server startup failed; no LSP success is claimed.

## Review and publication

Consumed review: review-complete-0010 and review-result-3bfb7166-42f5-4002-905d-b49a2e796f92. Both high-severity findings, STD-1 and S1, are resolved without an ADR waiver.

The [independent review](workflows/worktree-phase-delegation-07-entrypoints/artifacts/reviews/review-review-0008.md) and all earlier blocked attempts remain unchanged. Scope approval migration-approved-0016 authorized this migration after fix-complete-0015.

Produced fix result: [fix-result-567f9bed-b27f-4e31-8451-c5fc29c87fc5](workflows/worktree-phase-delegation-07-entrypoints/events/fix-result-567f9bed-b27f-4e31-8451-c5fc29c87fc5.yaml). The released fix worker remains its original OMP 19.4.9 activation; new native acceptance hosts and workers report their actual 19.7.0 version.

No production ticket state changed. This worker did not recursively dispatch phase workers, merge, push, submit a product, complete a ticket, or remove source checkouts. Parent acceptance workers performed no product or publication operations.

No finding remains open in this fix. Obtain a new independent review of the exact current source before submit or finish. The parent owns final result validation, acknowledgement, and fix-worker shutdown.


## Dispatcher acceptance

[fix-complete-0018](../events/fix-complete-0018.yaml) records completed domain validation, delivery acknowledgement, and confirmed worker shutdown. The dispatcher independently passed 254 scoped tests and typecheck. All five real native worker launches and both policy timing edges passed in isolated acceptance contexts. Source remains preserved for fresh independent review. No merge, push, or ticket completion occurred.


## Current independent review

[review-complete-0020](../events/review-complete-0020.yaml) accepts [SUCCESS](../artifacts/reviews/review-review-0019.md) for source `2ce38ec4924bd3d130212d78b3182dfbd656cae5`, tree `611572442865413ff2c6f68295f7d25ac4e55297`. Standards: no findings. Spec: no findings. The reviewer passed 228 scoped tests and agent-core typecheck. The dispatcher independently passed 130 scoped tests, verified all 19 checksum-bound result artifacts, acknowledged delivery, and confirmed worker shutdown. Prior native evidence was checked, not rerun. Source remains unchanged; no merge, push, ticket completion, or source removal occurred.


## Finish dispatcher closure

[finish-complete-0022](../events/finish-complete-0022.yaml) records blocked integration preparation, validated evidence and confirmed worker shutdown. The reviewed source remains unchanged and preserved. No integration, push, ticket completion, or source removal occurred. Resolve product conflicts in an independently reviewed candidate and reconcile divergent master histories before retrying finish.
