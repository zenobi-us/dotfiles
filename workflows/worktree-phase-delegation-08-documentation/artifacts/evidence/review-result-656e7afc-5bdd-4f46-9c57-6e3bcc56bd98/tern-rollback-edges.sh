#!/usr/bin/env bash
set -euo pipefail
source_tern="$PWD/mise/conf.d/shells-tern"
commands="$(dirname "$0")/tern-commands.json"
setup=$(jq -er '.[1]' "$commands")
rollback=$(jq -er '.[3]' "$commands")
for edge in missing changed-id occupied-id; do (
  f=$(mktemp -d "$(dirname "$0")/edge-$edge.XXXXXXXX")
  trap 'rm -rf -- "$f"' EXIT
  cd "$f"
  tern_root="$PWD/mise/conf.d/shells-tern"
  mkdir -p "$tern_root/config" "$tern_root/prototypes/02-sidebar" "$PWD/runtime"
  chmod 700 "$PWD/runtime"
  unset TERN_PANE TERN_PANE_SOCKET TERN_WINDOW_KEY
  export TERN_CONFIG_DIR="$tern_root/config" XDG_RUNTIME_DIR="$PWD/runtime" TERN_DAEMON_SOCKET="$PWD/runtime/absent.sock"
  ln -s "$source_tern/unix-setup.sh" "$tern_root/unix-setup.sh"
  cp -a "$source_tern/prototypes/context-explorer" "$PWD/original"
  cp -a "$source_tern/prototypes/context-explorer" "$tern_root/prototypes/01-context"
  printf 'id = "worktree-sidebar-demo"\n[malformed\n' > "$tern_root/prototypes/02-sidebar/plugin.toml"
  tern plugin link "$PWD/original"
  tern plugin link "$source_tern/prototypes/worktree-sidebar"
  context="$TERN_CONFIG_DIR/plugins/context-explorer-prototype.path"
  previous_target=$(< "$context")
  [[ "$previous_target" == "$PWD/original" ]]
  if [[ $edge == missing ]]; then
    mv "$PWD/original" "$PWD/moved"
  else
    original_manifest=$(< "$PWD/original/plugin.toml")
    [[ "$original_manifest" == *'id = "context-explorer-prototype"'* ]]
    other_id=review-unrelated-plugin
    unrelated="$TERN_CONFIG_DIR/plugins/$other_id.path"
    if [[ $edge == occupied-id ]]; then
      cp -a "$PWD/original" "$PWD/unrelated"
      printf '%s\n' "${original_manifest/context-explorer-prototype/$other_id}" > "$PWD/unrelated/plugin.toml"
      tern plugin link "$PWD/unrelated"
      [[ $(< "$unrelated") == "$PWD/unrelated" ]]
    fi
    printf '%s\n' "${original_manifest/context-explorer-prototype/$other_id}" > "$PWD/original/plugin.toml"
  fi
  setup_exit=0
  bash -ec "$setup" || setup_exit=$?
  [[ $setup_exit == 1 && $(< "$context") == "$tern_root/prototypes/01-context" ]]
  rollback_exit=0
  eval "$rollback" || rollback_exit=$?
  printf 'Edge %s: setup exit %s; documented rollback exit %s\n' "$edge" "$setup_exit" "$rollback_exit"
  [[ $(< "$context") == "$tern_root/prototypes/01-context" ]]
  if [[ $edge == missing ]]; then
    [[ $rollback_exit == 1 ]]
    printf 'Reproduced: missing previous target cannot be restored.\n'
  elif [[ $edge == changed-id ]]; then
    [[ $rollback_exit == 0 && $(< "$unrelated") == "$PWD/original" ]]
    printf 'Reproduced: rollback created a link for the new ID and left the recorded ID unrestored.\n'
  else
    [[ $rollback_exit == 0 && $(< "$unrelated") == "$PWD/original" ]]
    printf 'Reproduced: rollback redirected the valid unrelated link and left the recorded ID unrestored.\n'
  fi
  [[ ! -e "$TERN_DAEMON_SOCKET" ]]
); done
