---
name: godot-project
description: Use when starting a session in a Godot project — explains the registered TypeScript hook, the separate shell hook, and their context limits
---

# Godot Project Session Context

This skill owns the Godot project session-start integration.
Resolve this installed skill directory from this SKILL.md location. Script paths below are relative to that directory.
Both scripts inspect the session's current working directory; run them from the project or session directory.

## Registered TypeScript hook

`../hooks/sessionstart.json` registers `scripts/session_start.ts` for startup, resume, clear, and compact events.
It does not register `scripts/session_start.sh` as a fallback.

The TypeScript hook checks the current directory, then at most four parent directories, for `project.godot`.
It does not search below the current directory or use the host's session-root environment variable.
If its session card loads, it appends the first quoted `config/features` token as the Godot version.
It does not detect the renderer or C# status, read mentor preferences, or check agent instructions.

The current card-root calculation points outside the Godot skill directory.
In the isolated Linux probe, an explicit Bun command exited 0 without output, including inside a valid Godot project.
A missing project or missing session card also returns without output. Silence does not confirm context injection or mentor activation.

The registered direct command failed with permission denied because the TypeScript file had mode `0644` in the probed checkout.
An interpreter command can inspect that behavior; it does not prove that the registered launch works.
Keep launch permissions and card resolution unchanged during documentation-only work.

## Separate shell hook

`scripts/session_start.sh` has different behavior. Its presence does not give the registered TypeScript hook the same features.

- **Discovery:** Check the current directory and four parents first. Then search up to three directory levels below the current directory.
  If needed, search below the host's session root. The downward search prunes vendored, generated, hidden, and example directories.
- **Live project context:** Read version, renderer, and C# tokens from `project.godot`.
  A detected C# project gets a C#-first instruction; this is not a saved language preference.
- **Mentor card:** Use the preference owner to read `mode`. If it is `mentor`, append the static mentor card and preference-file path.
  The card does not inject saved `level` or `language` values. It is mode-only context, not full preference restoration.
- **Instructions offer:** Check project and applicable session-root instructions for a `## GodotPrompter` section.
  Read `section_offer` separately. A stored `declined` value suppresses the offer; a failed read can permit the offer again.
  The hook emits an offer for the agent. It does not write instructions or save a refusal itself.

The shell's preference reads require the owner's mise/Bun runtime and read access.
With no configured Bun version, the probe emitted ordinary project context and an instructions offer, without a mentor card.
Missing, malformed, unsupported-version, mismatched-project, or unreadable preferences also left ordinary context available without mentor activation.
Read errors can appear on stderr while the hook exits 0. They do not authorize repair, migration, or preference writes.
If no project or session card is available, the shell also returns without context.

## Related skills

- `using-godot-prompter` — Godot skill catalog and workflow.
- `godot-mentor` — mentor-mode behaviour and per-project state.
- `godot-project-setup` — project structure and initial configuration.

## Preference reader

The shell hook uses [godot-mentor's preference owner](../godot-mentor/references/preferences.md) for reads and authorized refusal writes. Its produces list is empty for preferences; its accepts list names current and supported unversioned state independently. Read errors do not authorize rewriting the file. The TypeScript hook does not currently read or restore preferences; keep that behavior unchanged.

Use the owner command to read teaching preferences when mentor mode is requested. Calibrate from those values, not from the shell card alone.
Keep godot-mentor as the sole preference JSON owner. Keep personal state under `~/.godot-prompter/state/`, outside the game repository.
Add a `## GodotPrompter` instructions section only after user agreement, through the relevant skill's workflow.

## Host evidence limits

The shell probe used Linux environment simulations, not native host sessions.
It observed `hookSpecificOutput.additionalContext` for Claude, `additional_context` for Cursor, and `additionalContext` for Copilot and generic environments.
Keep these existing envelopes unchanged. They do not establish native host registration, context consumption, PowerShell, Windows, or macOS compatibility.

