#!/usr/bin/env bash
# Use each release's installer: it owns generated configs and app-version-specific mod copies.
set -euo pipefail

export HERDR_APP_HOME="${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}"
herdr-app status >/dev/null
mise install github:ChmaraX/herdr-gitview github:ChmaraX/herdr-nvim github:ChmaraX/herdr-chat

gitview=$(mise where github:ChmaraX/herdr-gitview)
nvim=$(mise where github:ChmaraX/herdr-nvim)
chat=$(mise where github:ChmaraX/herdr-chat)

bash "$gitview/herdr-app/install.sh" --binary "$gitview/bin/herdr-gitview"
bash "$nvim/herdr-app/install.sh" --binary "$nvim/bin/herdr-nvim" --panel-width 368
# Keep agent instructions and subagent routing under the existing dotfiles setup.
HERDR_CHAT_INSTALL_CMD='mise run herdrapp:install-mods' bash "$chat/install/app.sh" --no-subagents
