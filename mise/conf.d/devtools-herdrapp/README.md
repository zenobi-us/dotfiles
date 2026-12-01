# Herdr App workspace

Configure Herdr App presentation, shared-context queries, and local mods.

For Dotfiles users. Updated 2026-11-27.

## Notable items

- **[Herdr context query helper](docs/herdr-context/README.md)** — Run target-side shared-context queries through a JSON protocol.
- **[Shared Context panel](app/mods/shared-context/README.md)** — Browse repository context, tracker records, and workflow activity in Herdr App.
- **[Shared Context tab strip](app/mods/shared-context-tabs/README.md)** — Provide space-local panel selection and tab controls for Herdr App.
- **[Equalise panes mod](app/mods/equalise-panes/README.md)** — Restore equal pane dimensions after splits and closes.
- **[Herdr App workspace presentation](docs/workspace-presentation/README.md)** — Provide the MonoSlate theme, preferences, and zenobius layout.

## Space Deck

The `zenobius` layout uses [Space Deck](https://github.com/dougcunha/herdr-mods/tree/main/space-deck-app) for its Spaces sidebar. Right-click a space, then choose **New agent…** to start an installed agent in a new tab of that space. **Herdr options…** opens the original rename, worktree, and close actions.

`mise.toml` pins the upstream checkout to commit `18c21e8c78738021f7c0ed04011fcf9aad4c8e48`. Bootstrap clones it into `~/.local/share/herdr-app/community/herdr-mods` before linking its `space-deck` directory into `~/.config/herdr-app/mods/space-deck`. No build or extra mod bundle is required.

Run `mise bootstrap --yes` on a new machine. To repair only this existing checkout and link:

```sh
mise bootstrap repos update ~/.local/share/herdr-app/community/herdr-mods --yes
mise dotfiles apply ~/.config/herdr-app/mods/space-deck --yes
herdr-app check ~/.config/herdr-app/mods/space-deck
```

To upgrade, change the pinned commit in `mise.toml`, run the commands above, then switch from `zenobius` to another existing layout and back. Check `herdr-app status` and inspect the sidebar and agent picker. Bootstrap keeps the reviewed revision; it does not track upstream changes automatically.

Space Deck replaces the whole Spaces panel. It does not retain the shipped sidebar’s rebuilt-machine reconnect button or repository filesystem watchers. Agent choices create tabs, not split panes.

## GitView, Neovim and Chat

Added 2026-12-01. Mise pins [herdr-gitview](https://github.com/ChmaraX/herdr-gitview) 0.6.0, [herdr-nvim](https://github.com/ChmaraX/herdr-nvim) 1.3.1 and [herdr-chat](https://github.com/ChmaraX/herdr-chat) 0.7.0. Mise downloads verified release bundles; no Rust build or npm install is needed.

With Herdr open, run `mise run herdrapp:install-mods`. Bootstrap and `mise dotfiles apply` also run this task after deployment when the window is open. Without a window, open Herdr and run the task afterwards.

The task uses upstream installers for generated mod configs, the Neovim runtime and Chat copies of shipped Herdr mods. Layout and keys use dotfile copies because these installers replace files atomically. Edit their repository sources, not the live copies. The personal `zenobius` layout keeps Space Deck, shared-context panels and its 368px side panel.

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
