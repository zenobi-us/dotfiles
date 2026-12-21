# Approved Godot session documentation-only decision

Purpose: Record the operator answer and the approved follow-up boundary.
Reader: The repository operator and the Godot documentation maintainer.
Recorded session date: 2026-12-03.

This artifact corrects the follow-up link in the [first decision artifact](operator-decision-documentation-only.md).
Both artifacts record the same operator answer. The first artifact remains unchanged.

## Approved answer

The operator selected: **Correct documentation only**.
The approved description is exact:

> Remove unsupported restoration promises. Leave hooks, preferences, and existing shell behavior unchanged.

The parent relayed this answer from its questionnaire through pane `t351`.
This answer arrived after `implementation-0002` and its assigned result were delivered.
The original [research report](research-report.md) and delivered blocked result remain unchanged.
This decision supersedes only the report's pending-answer state. It does not replace its findings or executable evidence.

## Approved scope

The approved work corrects unsupported documentation claims about the registered TypeScript session hook.
It does not add restoration, change hooks, change preferences, or change existing shell behavior.
The documentation must distinguish the TypeScript path from the shell path.
It must not describe a mode-only shell card as full restoration of level and language preferences.
It must state runtime, launch-permission, silent-output, and host-evidence limits where relevant.

The godot-mentor skill retains preference JSON ownership and validation.
The current research phase changes no Godot source file or personal preference.
The original decision ticket remains `claimed`, not `completed`.

## Scoped implementation follow-up

The [documentation correction ticket](../../../../../tracker/tickets/skill-contract-manifests-39-godot-session-docs.md) owns the separate source-documentation work.
A separate ticket is necessary because this decision phase permits research and decision records, not source edits.
The decision already supplies the start-time policy answer, so the follow-up has no dependency on ticket completion.
The follow-up does not authorize hook repairs or restoration implementation.

## Acceptance checks for the follow-up

- **Promise accuracy:** Remove the claim that the registered TypeScript hook restores mentor preferences.
- **Path distinction:** Describe the shell's mode-only card and existing runtime fallback without promising TypeScript parity.
- **Other claims:** Compare renderer, C#, instructions, and discovery claims with the unchanged actual hook before preserving those claims.
- **Ownership boundary:** Keep godot-mentor as the only preference JSON owner. Do not change contracts or preference files.
- **Behavior preservation:** Compare the hook, registration, and preference-owner source hashes before and after the documentation work.
- **Executable evidence:** Run the unchanged actual path with isolated fixtures. State any permission or card-resolution failure without silently correcting it.
- **Host limits:** Do not infer native host compatibility from environment simulations. Preserve each existing output envelope.
- **Document scope:** Change only unsupported guidance and its directly related examples. Add no restoration, migration, repair, or automatic write behavior.

## Decision-ticket acceptance evidence

The [research report](research-report.md) supplies the mismatch, alternatives, host effects, privacy effects, permission effects, and fallback effects.
The [configured-runtime probe](hook-probe.json) and [missing-runtime probe](hook-probe-no-bun-version.json) supply actual-path evidence and byte-preservation results.
This artifact records the approved answer and follow-up checks.
The follow-up ticket records the remaining documentation implementation without expanding this decision ticket.

## Parent handoff

The assigned `worktree-receipt/v4` result is already immutable and still reports the earlier blocked outcome.
The parent must reconcile that delivered result and append the operator decision through its own workflow operation.
This artifact is new evidence, not a replacement result or a new approval for restoration.
