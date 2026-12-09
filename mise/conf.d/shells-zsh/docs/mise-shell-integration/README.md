# Mise shell integration

<!-- Add a real screenshot with descriptive alt text and a caption, or a redacted terminal capture/diagram for this headless capability. -->

Activate mise for environment and interactive Zsh phases.

For Dotfiles users. Updated 2026-11-27.

The environment module sets MISE_ACTIVATED and initializes shims through ~/.local/bin/mise. The interactive module activates mise through PATH and selects shims during VS Code environment resolution.

## Complete a task

[Inspect mise activation](HOWTO.md)

## Source files

- **Source:** [modules/mise__env.zsh](../../modules/mise__env.zsh)
- **Source:** [modules/mise__config.zsh](../../modules/mise__config.zsh)
- **Source:** [zinit.zsh](../../zinit.zsh)

[Module overview](../../README.md)
