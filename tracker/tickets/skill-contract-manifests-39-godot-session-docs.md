---
schemaVersion: tracker-ticket/v2
id: skill-contract-manifests-39-godot-session-docs
parent: skill-contract-manifests
sequence: 39
title: Correct Godot session restoration documentation
type: task
triage: ready-for-agent
work_status: "completed"
blocked_by: []
---

## What to build

Apply the operator's approved documentation-only policy from [the decision ticket](skill-contract-manifests-20-godot-session-decision.md).
Remove unsupported restoration promises. Leave hooks, preferences, and existing shell behavior unchanged.

The registered TypeScript session hook does not restore mentor preferences.
Correct its project guidance and directly related examples without changing runtime behavior.
Keep godot-mentor as the sole preference JSON owner.

## Approved decision

The operator selected **Correct documentation only** through the parent questionnaire.
The approved description is exact:

> Remove unsupported restoration promises. Leave hooks, preferences, and existing shell behavior unchanged.

Read the [immutable decision artifact](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002/operator-decision-documentation-only-0002.md) and [research report](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002/research-report.md).
The answer is already recorded. Completion of the decision ticket is not a start-time dependency.

## Scope boundaries

Change only unsupported Godot session guidance and directly related examples.
The primary path is `mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/SKILL.md`.
Review directly related mentor guidance for consistency. Preserve correct owner definitions and commands.

Do not change hook code, registration, executable permissions, preference code, contracts, or stored preferences.
Do not correct the TypeScript card-root defect as part of this documentation change.
Do not implement restoration, automatic migration, fallback changes, or instructions writes.
Do not claim native host compatibility without native host evidence.

## Acceptance criteria

- [ ] Remove the unsupported claim that the registered TypeScript hook restores mentor preferences.
- [ ] Distinguish the TypeScript path from the existing shell's mode-only mentor card.
- [ ] State existing runtime fallback and calibration limits without changing behavior.
- [ ] Compare renderer, C#, discovery, and instructions claims with the unchanged actual hook. Correct unsupported claims in scope.
- [ ] Preserve godot-mentor preference JSON ownership and all hooks, registrations, permissions, preference code, contracts, and stored preferences.
- [ ] Run the actual unchanged path with isolated fixtures. Record permission or card-resolution failures truthfully.
- [ ] Compare source hashes and modes before and after the documentation work to prove excluded behavior remains unchanged.
- [ ] Update directly related examples and guidance so no conflicting restoration promise remains in the scoped owner documentation.

## Verification

Read the decision report and reproduce its isolated-HOME probe against the unchanged source hook.
Run the registered command and an explicit interpreter command if launch permissions prevent direct execution.
Do not change permissions to hide the failure. Do not read or change personal preferences.
Compare fixture bytes and the excluded source hashes before and after the documentation change.
Read the final documentation through mq and compare every preserved promise with source and observed output.

## Evidence

The [configured-runtime evidence](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002/hook-probe.json) and [missing-runtime evidence](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002/hook-probe-no-bun-version.json) bind the original observation to source commit `64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825`.
New implementation evidence must bind to the follow-up's exact source commit and tree.

## Comments

Published from the approved answer to ticket 20. This follow-up changes documentation only.


Review SUCCESS at 2026-12-21T18:41:56.487Z. Reviewed commit `bac950b3660d2079c898d475f7fc43a6cf6a215c`, tree `2cc2b89c786c0229e175bb51b66c5d156ebb92eb`. [Immutable review](../../workflows/skill-contract-manifests-39-godot-session-docs/artifacts/reviews/review-review-result-1d028a57-1bcd-48d2-a3e9-799ac10f7739.md).
