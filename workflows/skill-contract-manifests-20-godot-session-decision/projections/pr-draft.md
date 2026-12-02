---
schemaVersion: worktree-pr-draft/v1
workflow_id: skill-contract-manifests-20-godot-session-decision
receipt_id: implementation-0002
source_commit: 64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825
source_tree: ccaf77fcb9e29a9a780efdc4bad9da837975a0db
---
# Godot session decision: research complete, operator answer pending

## Ticket and problem

Ticket: [Resolve the Godot mentor restoration mismatch](../../../tracker/tickets/skill-contract-manifests-20-godot-session-decision.md).
The project guidance promises mentor restoration through the registered TypeScript hook.
Actual direct execution fails on permissions. The Bun invocation is silent and contains no preference reader.

## Implementation summary

This phase produced research and executable evidence only.
It changed no source hook, owner contract, stored preference, or restoration policy.
Status: blocked on the operator answer. This is not a completed implementation or decision.

## Changed files

The source branch has no changed files.
Publication adds the research report, probe programs, full JSON logs, source inventory, run metadata, and resource metadata under `artifacts/evidence/implementation-0002/`.
This snapshot and generated projections record the blocked state.

## Validation results

The [full configured-runtime probe](../artifacts/evidence/implementation-0002/hook-probe.json) contains 26 scenarios and direct launch evidence.
The [missing-runtime probe](../artifacts/evidence/implementation-0002/hook-probe-no-bun-version.json) proves the ordinary-context fallback.
All synthetic preference digests, byte counts, and modes match before and after each path.
The shell restores the mentor card with configured Bun. TypeScript emits no context through Bun.
No native host session or Windows execution was exercised.

## Open questions

Which policy do you approve: A, add read-only TypeScript mentor restoration in a separate scoped ticket; or B, correct documentation only?
The [research report](../artifacts/evidence/implementation-0002/research-report.md) gives privacy, permission, fallback, calibration, and host effects.
It also gives proposed acceptance checks for either choice.
No answer or follow-up ticket exists yet.

## Review history

No review was requested or completed. No reviewer verdict exists.

## Resolved and remaining findings

No formal review findings exist. The policy decision remains open.
The evidence records the launch permission and card-root defects without changing them.

## Merge status

Not merged. No publication to the source branch or remote was requested.

## Consumed and produced records

Consumed: the ticket, initiative, `events/start-0001.yaml`, and source commit `64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825`.
Produced: `events/implementation-0002.yaml`, this snapshot, the evidence run, manifest, and projections.
Read the [start receipt](../events/start-0001.yaml), [implementation receipt](../events/implementation-0002.yaml), and [source inventory](../artifacts/evidence/implementation-0002/source-inventory.json).
