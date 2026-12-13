---
receipt_id: implementation-0002
schemaVersion: worktree-pr-draft/v1
source_commit: 9f11deb4b567b585429f563dec037cd1c34dce16
source_tree: ac1c048f27f0efab033008cfa1981c166d1241b5
type: Report
workflow_id: worktree-phase-delegation-04-launch
---

# Verified worker launch implementation

## Ticket summary

Launch workers with verified model selections.

## Problem statement

Workers used startup defaults without a verified caller-to-worker model binding.

## Implementation summary

Add typed model-selection preflight, native argument forwarding, a fresh-worker startup handshake, withheld phase handoffs, sticky work-boundary guards, immutable launch evidence, explicit historical readers and usage instructions. Preserve muxer placement, focus, completion and owned-resource behavior. Separate Herdr and agent argument delimiters.

## Source

- Commit: `9f11deb4b567b585429f563dec037cd1c34dce16`
- Tree: `ac1c048f27f0efab033008cfa1981c166d1241b5`
- Branch: `feature/worktree-phase-delegation-04-launch`

## Changed files

- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/CHANGELOG.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/contracts.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/claude.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/codex.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/omp.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/pi.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/agents/zot.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/cli-v2.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/muxer-model-check-v1.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/muxer-selection-v1.json`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/muxers/herdr.md`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/evidence.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-claude.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-codex.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-omp.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-pi.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/agent-zot.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/muxer-herdr.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/native-selection.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/types.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/router.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/selection.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-fixture.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-omp.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-pi.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/signals.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/wait.ts`
- `mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/SKILL.md`

## Validation

- `bun test`: 143 passed, 0 failed, 577 assertions across 10 focused files.
- Skill contract manifest validation: passed.
- Router malformed-selection preflight: rejected input without run or delivery allocation.
- Actual caller runtime probe: retained. Child startup observations use native-API subprocess fixtures.

## Open questions and limits

- Launch matrix uses subprocess native-API fixtures, not provider-backed child sessions. The actual caller live probe is retained separately.
- Verified workers support OMP 19.4.9 and Pi 0.83.0. Claude, Codex and Zot reject verified requests before allocation because synchronous guards are unavailable.
- OMP detects changes at exposed work boundaries and probes. Neither host proves unobserved transient changes or provider-internal request routing.
- Generic launches without a typed selection remain session-only. Phase callers must provide a selection; worktree phase wiring belongs to ticket 05.
- LSP initialization failed because its server could not locate TypeScript. No LSP diagnostics or whole-repository typecheck is claimed.

## Canonical references

- [Ticket](../../../tracker/tickets/worktree-phase-delegation-04-launch.md)
- [Initiative](../../../tracker/initiatives/worktree-phase-delegation/index.md)
- [Start receipt](../events/start-0001.yaml)
- [Implementation receipt](../events/implementation-0002.yaml)
- [Validation details](../artifacts/evidence/implementation-0002-validation.json)
- [Test output](../artifacts/evidence/implementation-0002-validation.log)
- [Contract validation](../artifacts/evidence/implementation-0002-contracts.json)
- [Caller runtime probe](../artifacts/evidence/implementation-0002-runtime-probe.json)

## Review and integration

Independent review is pending. No review verdict, merge, push, or ticket completion is claimed.

## Review history

No independent review has run.

## Resolved findings

No reviewer findings have been recorded.

## Remaining findings

No independent findings assessment is available.

## Latest reviewer verdict

None.

## Merge status

Not merged or pushed. The parent owns independent review and phase completion.


## Independent review update

FAILURE for source `9f11deb4b567b585429f563dec037cd1c34dce16`. This update supersedes the earlier pending review status. Open findings: SPEC-1 (P1), INTEGRATION-1 (P2). No findings are resolved.

[Review](../artifacts/reviews/review-review-result-0005.md). [Review result](../events/review-result-0005.yaml). [Parent completion](../events/review-complete-0006.yaml).

Reviewer checks: 140 passed, 3 failed. Parent reproduced the model-roundtrip gap. Reviewer pane closed; tool-managed language-server cleanup pending. No merge or push.