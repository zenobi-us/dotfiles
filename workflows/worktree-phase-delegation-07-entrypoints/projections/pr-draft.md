---
receipt_id: start-result-af754123-77c8-4e16-8953-af37022c6db2
schemaVersion: worktree-pr-draft/v1
source_commit: 15278697b6be673c6b3e292e1ca6fcf87162f904
source_tree: 1a0f2681628b6dcf0bd7b35348d405a2f42ab0b0
type: Reference
workflow_id: worktree-phase-delegation-07-entrypoints
---

# Apply phase policy through explorer, goal, and review

## Ticket

[worktree-phase-delegation-07-entrypoints](tracker/tickets/worktree-phase-delegation-07-entrypoints.md). Parent: [worktree-phase-delegation](tracker/initiatives/worktree-phase-delegation/index.md).

## Problem

Explorer confirmation did not identify effective phase policy. Host entry sessions could replace the initiating model. Nested reviewers lacked an explicit verified model path.

## Implementation

Explorer phase actions retain the initiating coordinator and dispatch fresh policy-controlled workers. Confirmation binds canonical main-checkout records, routes, policy bytes, and live caller selection. Nested reviewers use explicit verified review selection; goal accounting and independent review boundaries remain intact.

Source commit: 15278697b6be673c6b3e292e1ca6fcf87162f904. Source tree: 1a0f2681628b6dcf0bd7b35348d405a2f42ab0b0. Branch: worktree-phase-delegation-07-entrypoints. Base branch: master.

## Changed files

- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/pi.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/actions.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/actions.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/index.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/adapter-fixture.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/extension-probe.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/dispatch.md
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/goal.md
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/dispatch.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/entrypoint-checks.fixture.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/entrypoint-policy.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.fixture.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-actions.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-actions.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-preparation.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/code-review/scripts/prepare-review.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/code-review/SKILL.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/implement/SKILL.md

## Validation

73 focused consumer checks and one native OMP/Tern selected-launch check passed. Worktree and code-review contract validators passed. Logs: [consumer checks](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/af754123-77c8-4e16-8953-af37022c6db2/consumer-checks.log), [native selected launch](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/af754123-77c8-4e16-8953-af37022c6db2/native-selected-launch.log), [worktree contracts](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/af754123-77c8-4e16-8953-af37022c6db2/worktree-contracts.log), [review contracts](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/af754123-77c8-4e16-8953-af37022c6db2/review-contracts.log).

Coverage includes all five explorer actions, policy edits during confirmation, stale route/model bindings, caller selection roundtrips, divergent source/main policy and ticket copies, goal run/reservation handoffs, both nested review axes, depth refusal, released activation enforcement, and one source-bound independent review artifact in the consumer fixture.

## Review history

Implementation-local Standards and Spec review used four fresh verified OMP workers across two rounds. Final reviewers selected openai-codex/gpt-6.1-sol and reported no findings. [Reports and model/shutdown evidence](workflows/worktree-phase-delegation-07-entrypoints/artifacts/evidence/af754123-77c8-4e16-8953-af37022c6db2/implementation-local-reviews.json). These are not an independent worktree review phase or verdict. Latest independent reviewer verdict: FAILURE. [Review](../artifacts/reviews/review-review-0008.md); [result](../events/review-result-3bfb7166-42f5-4002-905d-b49a2e796f92.yaml); [completion](../events/review-complete-0010.yaml).

## Resolved findings

The first local Spec review found source-checkout policy selection. Preparation now resolves canonical ticket, workflow, routes, and policy through Worktrunk's surviving main checkout and verifies its real Git common directory. The divergent-checkout consumer check covers the fix.

## Remaining findings

Native explorer acceptance remains unproved. Both independent axes require a supported host run through all five phase actions, policy-change rejection, and verified worker selection. No source regression was demonstrated. No fix or integration is authorized.

## Open questions and verification limits

- OMP 19.4.9 rejects the existing explorer's @earendil-works/pi-tui import before UI creation. The exact host-loader error is retained; this ticket does not migrate the explorer to the reactive OMP TUI API.
- Pi 0.83.0 under Node reaches the existing shared-context contract reader and fails because Bun is not defined. The terminal snapshot also reports no available provider models. A separate Bun-hosted Pi observation timed out after 20 seconds. No successful live explorer confirmation is claimed.
- The TypeScript language server could not locate a valid TypeScript installation. No LSP or typecheck success is claimed. Runtime and consumer checks passed.

## Merge status

Not submitted, merged, or pushed. The ticket remains claimed and incomplete. No source cleanup ran. The dispatcher owns acceptance, shutdown, and the next independent review.

## Receipt history and references

- [start-0001](workflows/worktree-phase-delegation-07-entrypoints/events/start-0001.yaml): phase-start, start, started.
- [start-blocked-0002](workflows/worktree-phase-delegation-07-entrypoints/events/start-blocked-0002.yaml): phase-complete, start, blocked.
- [recovery-approved-0003](workflows/worktree-phase-delegation-07-entrypoints/events/recovery-approved-0003.yaml): operator-approval, start, approved.
- [start-recovery-0004](workflows/worktree-phase-delegation-07-entrypoints/events/start-recovery-0004.yaml): phase-start, start, started.
- [Implementation result](workflows/worktree-phase-delegation-07-entrypoints/events/start-result-af754123-77c8-4e16-8953-af37022c6db2.yaml).
- [Immutable PR draft](workflows/worktree-phase-delegation-07-entrypoints/artifacts/snapshots/pr-draft-start-result-af754123-77c8-4e16-8953-af37022c6db2-validated.md).
