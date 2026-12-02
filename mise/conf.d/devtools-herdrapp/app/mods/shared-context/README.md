# Shared Context panel

<!-- Add a real screenshot with descriptive alt text and a caption, or a redacted terminal capture/diagram for this headless capability. -->

Browse repository context, tracker records, and workflow activity in Herdr App.

For Dotfiles users. Updated 2026-11-27.

The mod retains context/tracker views, fetches target-side query results, and displays repository records and workflow activity. Its manifest uses place=none; the supplied layout must mount it. Configuration links do not install Herdr App.

## Complete a task

[Inspect the Shared Context panel](HOWTO.md)

## Source files

- **Source:** [app/mods/shared-context/main.js](main.js)
- **Source:** [app/mods/shared-context/mod.json](mod.json)
- **Source:** [app/preferences/shared-context.json](../../preferences/shared-context.json)

[Module overview](../../../README.md)

The ticket header shows each prerequisite in **Blocked by** with the same status
icon, label, and colour as the file tree. Completed prerequisites show DONE.
Missing prerequisites show UNKNOWN and remain unavailable to open.
