# Herdr App workspace

Configure Herdr App presentation, shared-context queries, and local mods.

For Dotfiles users. Updated 2026-11-27.

## Notable items

- **[Herdr context query helper](docs/herdr-context/README.md)** — Run target-side shared-context queries through a JSON protocol.
- **[Shared Context panel](app/mods/shared-context/README.md)** — Browse repository context, tracker records, and workflow activity in Herdr App.
- **[Shared Context tab strip](app/mods/shared-context-tabs/README.md)** — Provide space-local panel selection and tab controls for Herdr App.
- **[Equalise panes mod](app/mods/equalise-panes/README.md)** — Restore equal pane dimensions after splits and closes.
- **[Herdr App workspace presentation](docs/workspace-presentation/README.md)** — Provide the MonoSlate theme, preferences, and zenobius layout.

## GitView, Neovim and Chat

Added 2026-12-01. Mise pins [herdr-gitview](https://github.com/ChmaraX/herdr-gitview) 0.6.0, [herdr-nvim](https://github.com/ChmaraX/herdr-nvim) 1.3.1 and [herdr-chat](https://github.com/ChmaraX/herdr-chat) 0.7.0. Mise downloads verified release bundles; no Rust build or npm install is needed.

These integrations ship Linux and macOS builds only, so `mise.unix.toml` declares the task and its hook. Windows skips both. With Herdr open, run `mise run herdrapp:install-mods`. Bootstrap and `mise dotfiles apply` also run this task after deployment when the window is open. Without a window, open Herdr and run the task afterwards.

The task uses upstream installers for generated mod configs, the Neovim runtime and Chat copies of shipped Herdr mods. Layout and keys use dotfile copies because these installers replace files atomically. Edit their repository sources, not the live copies. The personal `zenobius` layout keeps the shipped Spaces sidebar, shared-context panels and its 368px side panel.

| Linux shortcut | Action |
| --- | --- |
| Ctrl+Alt+Shift+G | GitView Changes panel |
| Ctrl+Alt+G | GitView tab |
| Ctrl+Alt+N | Neovim sidebar |
| Ctrl+Alt+O | Neovim file picker |
| Ctrl+Alt+Shift+N | Reveal file in tree |
| Ctrl+Alt+Shift+P | Chat launcher |

The Neovim config template resolves the mise-managed binary because the desktop app does not inherit terminal PATH. Chat automatic update checks are disabled so mise owns version changes. Chat installs its Pi session-lock extension, but `--no-subagents` leaves existing agent instructions and subagent routing unchanged. Restart existing Pi TUIs when convenient to load that extension.

To upgrade, change the relevant version in `mise.toml`, run `mise run herdrapp:install-mods`, switch to another existing layout and back, then inspect `herdr-app status` and the window. Reinstall after Herdr updates because Chat copies parts of shipped mods. Chat 0.7.0 warns that Herdr 0.1.18 and core 0.1.22 are newer than its tested versions.
