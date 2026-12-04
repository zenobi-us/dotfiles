# Shared Context tab strip

<!-- Add a real screenshot with descriptive alt text and a caption, or a redacted terminal capture/diagram for this headless capability. -->

Provide space-local panel selection and tab controls for Herdr App.

For Dotfiles users. Updated 2026-11-27.

The custom tab strip remembers panel selection per space, includes Files/Changes/Shared context controls, and exposes Equalise. Tab controls select, rename, move, and close tabs. The manifest uses place=none and needs the supplied layout.

## Complete a task

[Inspect panel selection per space](HOWTO.md)

## Source files

- **Source:** [app/mods/shared-context-tabs/main.js](main.js)
- **Source:** [app/mods/shared-context-tabs/mod.json](mod.json)

[Module overview](../../../README.md)

## Default layout integration

Set `content.props.actionsOnly` to `true` to show only Equalise and Shared context beside the shipped tab strip. This mode leaves tab controls and per-space panel restoration to the shipped mod.

The layout must include the `equalise-panes` worker and `context`/`tracker` children under `panel-body`, using the `shared-context` mod with the matching `mode` prop. Clone `main` before adding these blocks; Herdr replaces shipped layouts during updates.

The local `main-context` layout uses a personal `context-sheet-tabs` clone of the shipped tab strip. Its Equalise and Shared context buttons sit immediately before the window controls. The separate actions-only block is not used in this layout.
