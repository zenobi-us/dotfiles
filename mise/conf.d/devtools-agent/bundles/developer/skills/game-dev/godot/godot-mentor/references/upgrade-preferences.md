# Upgrade historical preferences

Procedure from `godot-project-preferences-legacy/v1` to `godot-project-preferences/v1`, owned by godot-mentor.

Use the installed `scripts/owner.ts` adapter through the shared skill-contracts safeUpgrade API. Validate the legacy shape and canonical project identity first. Copy every existing field unchanged and add only `schemaVersion: godot-project-preferences/v1`. Compare preserved content without schemaVersion. Validate the destination before applying the authorized preference merge and before committing bytes. This procedure does not grant mutation authority.

Only mutable personal state at the project-derived filename can be changed. Reject unknown identities, unsupported shapes, collisions, immutable records, and metadata that cannot round-trip. Rejections preserve the source bytes. Read-only operations never call this procedure. No bulk conversion is exposed by the preference command.
