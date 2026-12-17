---
blocked_by: 
  - worktree-phase-delegation-05-sessions
id: worktree-phase-delegation-07-entrypoints
parent: worktree-phase-delegation
schemaVersion: tracker-ticket/v2
sequence: 7
title: Apply delegation policy through explorer, goal, and review entrypoints
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Use the same phase policy through explorer actions, goal execution, and nested reviewers. Keep explorer chats as coordination entrypoints and apply model selection to the actual phase worker. Preserve independent worktree review.

## Acceptance criteria

- Explorer start/review/fix/submit/finish actions reach the policy-controlled fresh worker path. Creating a host chat alone does not count as the worker launch.
- Prepared launch confirmation includes effective policy identity. If the policy, routes, or relevant selection changes before dispatch, require fresh confirmation.
- Preserve canonical ticket selection and existing action preconditions. Do not trust stale explorer snapshots or source-branch policy copies.
- Goal dispatch reaches the same worker procedures and retains reservation/accounting and approval behavior. Entry sessions do not silently replace the initiating caller's active model with a startup default.
- Nested Standards and Spec reviewers receive the selected review model through an explicit supported delegation path. They cannot bypass model enforcement through a separate default-based mechanism.
- Keep one source-bound worktree review artifact and phase verdict. Implementation-local automatic review does not satisfy or replace the independent review phase.
- Preserve session depth and concurrency limits. Report unsupported nested delegation explicitly rather than silently changing models.
- Add focused explorer confirmation, action, goal dispatch, and nested reviewer checks. Update essential entrypoint instructions.
- Do not add automatic setup scaffolding. A missing policy file already has defined defaults.

## Proposed file changes

Paths are relative to mise/conf.d/devtools-agent/bundles/.

- agent-core/extensions/pi-shared-context/actions.ts and index.ts: coordinator entry sessions and policy-controlled worker delivery.
- Related explorer action/event tests.
- developer/skills/git/worktree/scripts/session-preparation.ts and action/preparation tests: policy-bound confirmation.
- matt-pocock/skills/code-review/SKILL.md: explicit nested model inheritance and shared launch behavior.
- matt-pocock/skills/implement/SKILL.md: separate implementation-local review from phase review.
- Relevant goal handoff checks where required by observed callers.

## Verification

Exercise each explorer phase action, policy edits between confirmation and launch, goal-originated dispatch, and both nested review axes. Assert the actual worker model, standard handoff requirements, independent review evidence, and preserved limits.

## Comments


- 2026-12-16T05:43:01.177Z: Independent review **FAILURE**. Reviewed commit `15278697b6be673c6b3e292e1ca6fcf87162f904`, tree `1a0f2681628b6dcf0bd7b35348d405a2f42ab0b0`. [Review](../../workflows/worktree-phase-delegation-07-entrypoints/artifacts/reviews/review-review-0008.md). [Completion](../../workflows/worktree-phase-delegation-07-entrypoints/events/review-complete-0010.yaml).

- 2026-12-16T22:25:18.460Z: Independent review **SUCCESS**. Reviewed commit `2ce38ec4924bd3d130212d78b3182dfbd656cae5`, tree `611572442865413ff2c6f68295f7d25ac4e55297`. [Review](../../workflows/worktree-phase-delegation-07-entrypoints/artifacts/reviews/review-review-0019.md). [Completion](../../workflows/worktree-phase-delegation-07-entrypoints/events/review-complete-0020.yaml).

- 2026-12-17T00:41:17.675Z: Independent resolved-candidate review **SUCCESS**. Reviewed commit `cb2d8334511f4f63cd536da864db7e1c18c9155c`, tree `9ef6ba7705f3befa9796550775423cc832de3ed0`. [Review](../../workflows/worktree-phase-delegation-07-entrypoints/artifacts/reviews/review-review-resolved-0029.md). [Completion](../../workflows/worktree-phase-delegation-07-entrypoints/events/review-resolved-complete-0030.yaml).
