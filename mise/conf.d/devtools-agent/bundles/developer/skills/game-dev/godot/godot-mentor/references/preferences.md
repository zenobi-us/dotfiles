# Godot project preferences v1

The godot-mentor skill owns `godot-project-preferences/v1`. Use `scripts/preferences.ts` from the installed owner directory. Resolve that directory from its SKILL.md location. Commands accept any working directory and use the current user's home directory.

## Identity and storage

Canonicalize project paths lexically. Convert backslashes to forward slashes and Git Bash `/c/` prefixes to `C:/`. Uppercase the drive letter. Collapse repeated separators, dot segments, and parent segments. If this exposes a Git Bash drive prefix, convert that prefix too. Normalization must be idempotent: /tmp/../c/game and /c/game both become C:/game. Remove trailing separators except at filesystem roots. Require an absolute POSIX path or a native drive path. Reject UNC paths and NUL characters. Preserve component case, Unicode spelling, and symlink spelling. Do not resolve symlinks: project aliases deliberately have separate preference identities. Pass the project root, not a child directory.

Validate each complete new record before opening its destination. Hash the UTF-8 canonical project path without a newline with SHA-256. Use the first 16 lowercase hexadecimal characters. Store `<key>.json` only under `~/.godot-prompter/state/`. Before creating state, the command resolves the physical destination and rejects storage inside the selected project or its containing Git repository. It checks existing symlink ancestors too. For non-Git projects, the selected-project guard still applies. For example, if /games/demo/source/project.godot belongs to /games/demo, HOME=/games/demo/personal is rejected. An external HOME whose state directory links into /games/demo is also rejected. Use an external HOME with storage physically outside both boundaries. Project identity and its storage key remain lexical.

On every read and mutation, require exact equality between the stored `project` and requested canonical path. A filename match alone proves nothing. Reject collisions without overwriting or relocating the file. Refuse final-component symlinks, hard links, and nonregular files.

## Content

JSON object with `schemaVersion: godot-project-preferences/v1` and canonical `project`. At least one preference field must be present. Fields may be absent when only the instructions offer has been answered.

| Field | Allowed values | Meaning when present | Meaning when absent |
| --- | --- | --- | --- |
| project | Canonical absolute path | Project identity and collision guard | Invalid |
| mode | mentor, normal | Apply or stop the five teaching beats | Normal delivery |
| level | beginner, intermediate | Teaching detail | Ask once when activating mentor mode |
| language | gdscript, csharp | Leading example language, not project engine language | GDScript leads |
| section_offer | declined | User refused the instructions section | No stored refusal; check instructions before offering |

Unknown keys are developer-authored metadata. Preserve them, including nested values. Do not store engine version or renderer here. A `schema` field is not an alias for `schemaVersion`. Explicit unknown or malformed identities fail; they never use legacy detection. Numeric metadata must survive JSON parsing and serialization exactly; otherwise mutation stops. An `immutable: true` record can be read but cannot be changed.

## Owner operations

Run the installed entrypoint by absolute path; its mise shebang selects Bun. The shared skill-contracts skill must be installed with this owner.

```sh
"$GODOT_MENTOR_ROOT/scripts/preferences.ts" read "$PROJECT"
"$GODOT_MENTOR_ROOT/scripts/preferences.ts" read "$PROJECT" section_offer
# Only after the user asks to activate teaching and selects the level:
"$GODOT_MENTOR_ROOT/scripts/preferences.ts" merge "$PROJECT" '{"mode":"mentor","level":"beginner","language":"gdscript"}'
# Only after the user refuses the instructions section:
"$GODOT_MENTOR_ROOT/scripts/preferences.ts" merge "$PROJECT" '{"section_offer":"declined"}'
# Only after the user asks to stop teaching:
"$GODOT_MENTOR_ROOT/scripts/preferences.ts" merge "$PROJECT" '{"mode":"normal"}'
```

`path PROJECT` prints the storage path. `read PROJECT` prints the stored object or JSON null when absent. A field read prints its value or an empty line when absent. Reads never add defaults or upgrade state. `merge` accepts only the four preference fields and their allowed values. It preserves all other keys. New records use v1. Existing records use the shared safe-upgrade writer before mutation. Output is the resulting stored object. Exit 0 means the operation completed; exit 1 means rejection or a reported persistence/cleanup error. Authorization comes from the calling workflow, not the command name.

The shell project reader uses this command. Brainstorming uses it to read and save refusal. The TypeScript session hook does not currently restore mentor state; this contract does not change that behavior.

## Inventory

| Boundary | Input/output | Owner and validator | Compatibility and upgrades |
| --- | --- | --- | --- |
| Personal preference JSON | Mentor and brainstorming read/write; project reads | godot-mentor, scripts/state.ts | Current v1 and exactly detected unversioned legacy; declared legacy-to-v1 upgrade |
| Owner stdout object | Stored preference object or null | Same owner and definition | No independent record family |
| Field/path stdout | Plain command projection | Owner command | Not a persistent record |
| Teaching prose, design examples, plans | Human guidance | Existing skills | No structural consumer; exempt |
| project.godot and host hook envelopes | Existing external boundaries | Godot and host owners | Unchanged in this slice; no competing definition |
