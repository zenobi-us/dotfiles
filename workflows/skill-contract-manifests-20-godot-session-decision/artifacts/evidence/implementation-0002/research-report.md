# Godot mentor session-start decision research

Purpose: Give the operator evidence and choices for mentor restoration at session start.
Reader: The repository operator and the Godot integration maintainer.
Date: 2026-12-03. Decision status: Awaiting operator answer.
Source commit: `64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825`. Source tree: `ccaf77fcb9e29a9a780efdc4bad9da837975a0db`.

Contents: [Overview](#overview), [Compare the promise with the source](#compare-the-promise-with-the-source), [Run the actual paths with isolated fixtures](#run-the-actual-paths-with-isolated-fixtures), [Compare the policy choices](#compare-the-policy-choices), [Host limits apply to both choices](#host-limits-apply-to-both-choices), [Record the operator answer before implementation](#record-the-operator-answer-before-implementation), [Proposed acceptance checks after the answer](#proposed-acceptance-checks-after-the-answer), [Acceptance status for this ticket](#acceptance-status-for-this-ticket).

## Overview

The documented restoration promise does not match the registered hook.
The hook configuration names `project/scripts/session_start.ts`, not the shell implementation.
Direct execution of this TypeScript file fails with a permission error in this checkout.
An explicit Bun command runs the file but produces no output for a valid Godot project.
The script looks for its session card one directory outside the Godot owner directory.
It also contains no preference read or mentor-card operation. [S1–S3]

The shell implementation restores the mentor card when its runtime and preference reads work.
It reads only `mode` and `section_offer`. It does not insert saved `level` or `language` values into the card.
With no configured Bun version, it emits ordinary project context without mentor restoration. [S4, E1, E2]

No policy change is approved. No hook, guidance, or stored preference was changed.
The operator must choose restoration or documentation-only correction before implementation work starts.
For preference operations, use the [godot-mentor owner definition](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/references/preferences.md).

## Compare the promise with the source

| Boundary | Primary source | Observed or documented behavior |
| --- | --- | --- |
| Project guidance | [S1: project/SKILL.md, lines 10–13](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/SKILL.md#L10-L13) | Claims version, renderer, C# detection, mentor restoration, and instructions checks for the TypeScript hook. |
| Registered command | [S2: sessionstart.json, lines 3–13](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/hooks/sessionstart.json#L3-L13) | Names the TypeScript file for command, Bash, and PowerShell. Matches startup, resume, clear, and compact. |
| TypeScript implementation | [S3: session_start.ts, lines 18–30](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.ts#L18-L30) | Searches upward only. Resolves the card root with `../../..`. Does not read preferences, renderer, C# status, or instructions. |
| Shell implementation | [S4: session_start.sh, lines 134–155](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.sh#L134-L155) | Uses the preference owner for read-only mode access. Adds the mentor card only for `mode=mentor`. |
| Refusal behavior | [S5: session_start.sh, lines 215–248](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.sh#L215-L248) | Reads refusal separately. Failed reads permit the instructions offer again. Never writes the instructions itself. |
| Current owner guidance | [S6: godot-mentor/SKILL.md, section 3](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/SKILL.md#L55-L65) | Explicitly says the TypeScript hook does not restore mentor mode. |
| Preference ownership | [S7: preferences.ts, lines 10–58](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/godot-mentor/scripts/preferences.ts#L10-L58) | Validates through the owner. Read operations never call the merge writer. |

The root calculation in S3 resolves to `skills/game-dev`, not `skills/game-dev/godot`.
The card read catches a missing file and returns an empty string. The hook then returns without output.
This explains the observed silent result without a preference-specific exception. [S3, E1]

These source findings do not prove that every host registers this nested configuration.
They prove what this configuration names and what both named source paths do on Linux.

## Run the actual paths with isolated fixtures

[E1: Full configured-runtime evidence](hook-probe.json) contains each command, working directory, environment override, stdout, stderr, and exit code.
It also contains before-and-after SHA-256 values, byte counts, and modes for each synthetic preference file.
[E2: Missing-runtime evidence](hook-probe-no-bun-version.json) records the same matrix without an explicit Bun version.
[E3: Probe program](hook-probe.py) and [E4: missing-runtime probe](hook-probe-no-bun-version.py) preserve the fixture procedure.

The configured-runtime command was:

```sh
mise exec -- python3 /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002/hook-probe.py /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-skill-contract-manifests-20-godot-session-decision /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/workflows/skill-contract-manifests-20-godot-session-decision/artifacts/evidence/implementation-0002
```

The probe set `MISE_BUN_VERSION=1.4.4` for the configured-runtime run.
The missing-runtime run used the same command with its retained probe program before that setting was added.
Both runs used temporary HOME directories outside the fixture game repository.
The probe supplied synthetic JSON directly. It did not call a preference mutation operation.
The probe retained the existing mise runtime directory but replaced home, configuration, and cache locations.
It never opened the operator's `.godot-prompter` directory.

The fixture used Godot `4.5`, `C#`, and `Forward Plus` feature tokens.
It included `mode`, `level`, `language`, refusal, and nested synthetic metadata.
Each run exercised 26 interpreter-command cases. Direct file execution was also attempted for the 22 project-root cases.
The TypeScript file had mode `0644`. The shell and preference commands had mode `0755`.
The probe used `bun FILE` after the direct TypeScript execution error. It did not change executable permissions.

| Fixture or condition | TypeScript via Bun | Shell with Bun 1.4.4 | Preference preservation |
| --- | --- | --- | --- |
| Current mentor, four host environments | Exit 0, empty stdout | Mentor card, version, C# note; no instructions offer | Exact SHA-256, byte counts, and modes unchanged |
| Current normal | Exit 0, empty stdout | No mentor card; no offer because refusal is stored | Unchanged |
| Supported unversioned mentor | Exit 0, empty stdout | Mentor card; no automatic upgrade | Unchanged |
| Missing preferences | Exit 0, empty stdout | Ordinary context and instructions offer | No preference file created |
| Malformed JSON | Exit 0, empty stdout | Ordinary context, offer, parse error on stderr | Unchanged |
| Unknown explicit version | Exit 0, empty stdout | Ordinary context, offer, owner rejection on stderr | Unchanged |
| Stored project mismatch | Exit 0, empty stdout | Ordinary context, offer, collision rejection on stderr | Unchanged |
| Unreadable preference file | Exit 0, empty stdout | Ordinary context, offer, EACCES on stderr | Bytes and original mode unchanged after the probe restored temporary read access |
| Session at repository root, project in source/ | Exit 0, empty stdout | Finds nested project and adds mentor card | Unchanged |
| No Godot project | Exit 0, empty stdout | Exit 0, empty stdout | Unchanged |
| No configured Bun version | Exit 0, empty stdout via explicit Bun | Ordinary context and offer; no mentor card | Unchanged |

The missing-runtime stderr began with `mise ERROR No version is set for shim: bun`.
The malformed fixture produced `JSON Parse error: Expected '}'` twice.
The unreadable fixture produced `EACCES: permission denied, open ...` twice.
The shell reads mode and refusal separately, so each read can report the same failure. [S4, S5, E1, E2]

The shell emits a state-file path with the mentor card. It does not emit the complete preference object.
The output contains no saved `level` or `language` field values as preference data.
The C# lead instruction comes from `project.godot`, not the saved language preference. [S4, E1]

## Compare the policy choices

This comparison targets a normal terminal report view. Each row names one decision effect.
All implementation effects in this table are proposals, not approved behavior.

| Effect | A: Restore through the TypeScript hook | B: Correct documentation only |
| --- | --- | --- |
| Scope | Add read-only owner integration and mentor context in a separate implementation ticket. Resolve launch and card-root defects as explicit prerequisites. | Remove the TypeScript restoration promise. State current shell-only behavior and its runtime limits. Change no hook. |
| Host compatibility | Retain each host envelope. Prove native execution and context consumption for each supported host before claiming support. | State only observed support. Skills can still be invoked manually. No new runtime dependency or host guarantee. |
| Privacy | Session startup reads personal preferences automatically. Inject only mode, selected teaching fields, and necessary context. Do not expose unknown metadata or the home path. | No new automatic personal-data read. Existing shell reads and state-path disclosure remain unchanged and must be named. |
| Permissions | Requires owner read access and an available Bun/mise runtime. Never request write access or automatic elevation. | Adds no permission requirement. Existing direct TypeScript execution remains blocked in this checkout. |
| Fallback | Proposed: preserve ordinary project context on missing or rejected preferences. Emit no mentor claim and never repair or migrate state. Operator approval must cover this fallback. | Describe current no-restoration result. Do not present a silent hook or failed owner read as successful restoration. |
| Calibration | Define how saved level and language reach the session. Define precedence against live C# detection before implementation. | Describe current limits. Do not claim full preference restoration from the shell's mode-only card. |
| Ownership | Use only godot-mentor read operations and accepted contracts. Keep one validator and one JSON owner. | Keep all preference contracts and owner operations unchanged. |
| Cost and risk | Adds host-specific behavior and automatic access to personal state. Requires executable acceptance evidence. | Lowest behavior risk. Saved mentor preferences do not become automatic TypeScript session context. |

B is the conservative recommendation because it changes no startup behavior or personal-data access.
This recommendation is not operator approval.
Selecting A does not authorize restoration implementation in this decision ticket.
It authorizes a scoped follow-up proposal after the operator records the selected fields, fallback, and host scope.

### Host limits apply to both choices

The shell emitted `hookSpecificOutput.additionalContext` with `hookEventName=SessionStart` for the Claude environment.
It emitted `additional_context` for Cursor and `additionalContext` for Copilot and the generic environment. [S8, E1]
These were environment simulations on Linux, not native host sessions.
PowerShell, Windows path behavior, macOS, and actual Cursor or Copilot context consumption were not exercised.
No host-specific compatibility claim extends beyond that evidence.

[S8: shell output branches](https://github.com/zenobi-us/dotfiles/blob/64b00cbd2b05f5a2971ad04c3e50cbbd8dfaf825/mise/conf.d/devtools-agent/bundles/developer/skills/game-dev/godot/project/scripts/session_start.sh#L268-L275) define those local envelopes.
[Claude Code's official hook reference](https://code.claude.com/docs/en/hooks#sessionstart-decision-control) documents `hookSpecificOutput.additionalContext` for session context.
It also states that a hook's stderr is not visible to Claude when that hook exits 0.
Thus the shell's exit-0 fallback can hide a preference-read failure from the model.
Native host acceptance remains a follow-up acceptance boundary, not a result of the environment simulation.

## Record the operator answer before implementation

Operator question:

**Which policy do you approve: A, add read-only TypeScript mentor restoration in a separate scoped ticket; or B, correct documentation only?**

For A, the proposed boundary is current and supported legacy reads through godot-mentor, no state writes, and ordinary context on read failure.
The follow-up must also resolve teaching-field precedence and identify the native hosts that it will support.
For B, the correction must name the registered TypeScript path, shell-only restoration, runtime fallback, and current calibration limits.
Neither choice authorizes a stored preference change.

The approved answer is absent. No follow-up ticket was published because its policy scope depends on that answer.
The parent must obtain and record the answer before it can close this decision ticket.

### Proposed acceptance checks after the answer

- **Decision record:** Retain the operator's exact answer, date, policy boundary, and any conditions. Do not infer approval from this report.
- **Documentation choice:** Read all Godot session and mentor guidance. Remove conflicting promises without changing hooks or preference records.
- **Restoration choice:** Publish one scoped implementation follow-up through the ticket skill. Preserve godot-mentor JSON ownership.
- **Restoration evidence:** Run the registered command, not only an interpreter workaround. Prove launch permissions, card resolution, and host context consumption.
- **Preference boundaries:** Prove mentor, normal, absent, legacy, malformed, future, collision, and permission-denied outcomes with isolated HOME directories.
- **Data preservation:** Compare exact fixture bytes and metadata before and after every startup path. Preserve unknown JSON keys and all stored preferences.
- **Fallback behavior:** Prove ordinary context survives rejected preference reads. Prove there is no migration, repair, preference write, or misleading mentor claim.
- **Teaching fields:** Prove approved level and language behavior, including precedence against live project language detection.
- **Host coverage:** Run each approved native host. State any unexercised host rather than inferring support from an environment variable.

### Acceptance status for this ticket

- **Evidence complete:** The report compares the documented claim with actual executable paths.
- **Alternatives complete:** The report gives restoration and documentation-only choices with effects and proposed checks.
- **Decision pending:** The operator has not supplied the approved policy. The decision criterion remains incomplete.
- **Ownership preserved:** No source hook, owner contract, or personal preference changed. No restoration was implemented.
