---
blocked_by: 
  - skill-contract-manifests-19-godot-preferences
id: skill-contract-manifests-20-godot-session-decision
parent: skill-contract-manifests
schemaVersion: tracker-ticket/v2
sequence: 20
title: Resolve the Godot mentor restoration mismatch
triage: ready-for-agent
type: task
work_status: "completed"
---

## What to build

Decide whether session start restores mentor preferences or whether the guidance must stop claiming restoration.

Implement this owner-specific slice under the existing initiative. Preserve its scope limits and contract ownership.

Produce a research report using the research skill.
## Acceptance criteria

- [x] Compare the documented restoration promise with the actual hook and record the mismatch with executable evidence.
- [x] Present the restoration and documentation-only choices, their host compatibility, privacy, permission, and fallback effects. Obtain the operator decision before changing behaviour.
- [x] Record the approved decision and acceptance checks for implementation. If implementation needs separate work, publish its scoped follow-up through the ticket skill.
- [x] Keep preference JSON ownership with godot-mentor. Do not change stored preferences or implement restoration as part of this decision ticket.

## Scope boundaries

This is a decision ticket. Do not choose or implement a restoration policy without the recorded operator decision.

## Verification

Run the actual session-start path against isolated fixtures and compare the observed output with the documented claim. Record evidence, the alternatives, and the approved answer. Do not change personal preference files.

## Evidence

Derived from approved group `godot-session-integration-question` in the [recovery owner assessment](../../workflows/skill-contract-manifests-18-manifest-coverage/artifacts/evidence/manifest-coverage-recovery-0006/owner-requests.json). This assessment is bound to source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. Verify the cited producer and consumer evidence before implementation.

Keep Cyberpunk/Cyberwise requests retired. Do not recreate their deleted skills.

## Comments



### Operator decision: documentation only

The operator selected **Correct documentation only** through the parent questionnaire, as relayed by pane `t351`.
The approved description is exact:

> Remove unsupported restoration promises. Leave hooks, preferences, and existing shell behavior unchanged.

The [immutable decision artifact](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002/operator-decision-documentation-only-0002.md) records the answer, scope, and acceptance checks.
It corrects a relative link in the first decision artifact without changing either the original research report or the delivered result.
The [research report](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002/research-report.md) and actual-path probes supply the mismatch, alternatives, host effects, privacy effects, permission effects, fallback effects, and byte-preservation evidence.

Published [documentation-only follow-up](skill-contract-manifests-39-godot-session-docs.md) because this decision phase permits research and decision records, not source edits.
That follow-up owns removal of unsupported promises and explicitly excludes hooks, preferences, permissions, and restoration implementation.
The decision deliverable now has its approved answer and scoped acceptance checks.
The assigned `implementation-0002` result was already delivered as blocked before this answer arrived. It remains unchanged.
The parent must reconcile that result and append the approved decision through its workflow operation.
Ticket status remains `claimed`; this comment does not complete, merge, or publish source implementation.


- 2026-12-02T14:23:05.965Z — Review SUCCESS. Commit: `64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825`. Tree: `ccaf77fcb9e29a9a780efdc4bad9da837975a0db`. [Review artifact](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/reviews/review-review-0010.md).


- 2026-12-02T14:32:54.609393+00:00 — Completed after [independent review](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/reviews/review-review-0010.md), candidate-bound validation, and published squash `84fdc56f3f8723a040ac8a47447fee4c3410cbb4` on `origin/master`. Documentation implementation remains in [follow-up 39](skill-contract-manifests-39-godot-session-docs.md).

## Answer

See the [approved documentation-only decision and acceptance checks](../../workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002/operator-decision-documentation-only-0002.md).

## Worktree terminal finish

- Integration: `84fdc56f3f8723a040ac8a47447fee4c3410cbb4` (squash; origin/master).
- Terminal record: [Verified finish](../../workflows/skill-contract-manifests-20-godot-session-decision/events/finish-finished-0018.yaml).
