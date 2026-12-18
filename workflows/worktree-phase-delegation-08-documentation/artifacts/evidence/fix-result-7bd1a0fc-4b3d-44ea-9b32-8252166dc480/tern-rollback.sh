#!/usr/bin/env bash
set -euo pipefail
set -x

# Run from a checkout that has the source commit: bash tern-rollback.sh <commit>
commit=$(git rev-parse --verify "${1:?pass the source commit}^{commit}")
here=$(cd -- "$(dirname -- "$0")" && pwd)
root=mise/conf.d/shells-tern
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/source"
git archive "$commit" "$root/unix-setup.sh" "$root/prototypes" "$root/docs/tern-setup/HOWTO.md" | tar -x -C "$work/source"
source_tern="$work/source/$root"
mise exec -- mq --no-lockfile --allow-http-import -I markdown -F json -A \
  'import "github.com/harehare/okf.mq" | ..code | .value' \
  "$source_tern/docs/tern-setup/HOWTO.md" | jq 'map(select(type == "string"))' > "$work/authored.json"
cmp "$here/tern-commands.json" "$work/authored.json"
jq -e 'length == 5 and all(.[]; type == "string" and length > 0)' "$work/authored.json"
mapfile -t commands < <(jq -r '.[] | @base64' "$work/authored.json")
for i in "${!commands[@]}"; do commands[$i]=$(base64 -d <<< "${commands[$i]}"); done

run_case() (
  case_name=$1
  mkdir "$work/case $case_name"
  cd "$work/case $case_name"
  config="$PWD/$root/config"
  prototypes="$PWD/$root/prototypes"
  mkdir -p "$config/plugins" "$prototypes" "$PWD/runtime" "$PWD/home" "$PWD/tmp" "$PWD/before"
  chmod 700 "$PWD/runtime"
  unset TERN_PANE TERN_PANE_SOCKET TERN_WINDOW_KEY
  export TERN_CONFIG_DIR="$config" XDG_RUNTIME_DIR="$PWD/runtime"
  export TERN_DAEMON_SOCKET="$PWD/runtime/absent.sock" HOME="$PWD/home" TMPDIR="$PWD/tmp"
  export XDG_CONFIG_HOME="$HOME/config" XDG_DATA_HOME="$HOME/data"
  export XDG_STATE_HOME="$HOME/state" XDG_CACHE_HOME="$HOME/cache"
  cp "$source_tern/unix-setup.sh" "$PWD/$root/unix-setup.sh"
  cp -a "$source_tern/prototypes/context-explorer" "$prototypes/01-context"
  sidebar_id=worktree-sidebar-demo
  context_id=context-explorer-prototype
  other_id=unrelated-plugin
  first="$config/plugins/$context_id.path"
  second="$config/plugins/$sidebar_id.path"
  other="$config/plugins/$other_id.path"

  eval "${commands[0]}"
  if [[ $case_name == success ]]; then
    cp -a "$source_tern/prototypes/worktree-sidebar" "$prototypes/02-sidebar"
    eval "${commands[1]}"
    eval "${commands[2]}"
    eval "${commands[3]}" | tee "$PWD/first-list"
    grep -q "^$context_id .*ready" "$PWD/first-list"
    grep -q "^$sidebar_id .*ready" "$PWD/first-list"
    cp -a "$config/plugins/." "$PWD/before/"
    eval "${commands[2]}"
    eval "${commands[3]}" | cmp "$PWD/first-list" -
    diff -r "$PWD/before" "$config/plugins"
  else
    mkdir "$prototypes/02-sidebar"
    printf 'id = "%s"\n[malformed\n' "$sidebar_id" > "$prototypes/02-sidebar/plugin.toml"
    cp -a "$source_tern/prototypes/worktree-sidebar" "$PWD/old-sidebar"
    cp -a "$source_tern/prototypes/context-explorer" "$PWD/old-context"
    cp -a "$source_tern/prototypes/context-explorer" "$PWD/other"
    sed -i "s/^id = \"$context_id\"$/id = \"$other_id\"/" "$PWD/other/plugin.toml"
    # Trailing newlines must survive even though the setup script reads only the target text.
    printf '%s\n\n' "$PWD/old-sidebar" > "$second"
    if [[ $case_name != absent ]]; then printf '%s\n\n' "$PWD/old-context" > "$first"; fi
    if [[ $case_name != changed-id ]]; then printf '%s\n\n' "$PWD/other" > "$other"; fi
    printf '%s\n' "$PWD/other" > "$config/plugins/another-unrelated-plugin.path"
    cp -a "$config/plugins/." "$PWD/before/"
    eval "${commands[1]}"
    case $case_name in
      missing) mv "$PWD/old-context" "$PWD/moved-context" ;;
      changed-id|occupied-id)
        sed -i "s/^id = \"$context_id\"$/id = \"$other_id\"/" "$PWD/old-context/plugin.toml"
        grep -Fx "id = \"$other_id\"" "$PWD/old-context/plugin.toml"
        ;;
    esac

    export tern_root
    status=0
    sh -ec "${commands[2]}" > "$PWD/setup.log" 2>&1 || status=$?
    cat "$PWD/setup.log"
    [[ $status == 1 && $(< "$first") == "$prototypes/01-context" && ! -e $second ]]
    grep -q 'unclosed table' "$PWD/setup.log"
    eval "${commands[4]}"
    diff -r "$PWD/before" "$config/plugins"
    cmp "$PWD/before/$sidebar_id.path" "$second"
    if [[ $case_name == absent ]]; then [[ ! -e $first ]]; else cmp "$PWD/before/$context_id.path" "$first"; fi
    if [[ $case_name == changed-id ]]; then [[ ! -e $other ]]; else cmp "$PWD/before/$other_id.path" "$other"; fi
    if [[ $case_name == missing ]]; then [[ ! -d $(< "$first") ]]; fi
    # Snapshot what the offline CLI reports. Its output does not prove a plugin loaded.
    eval "${commands[3]}"
  fi
  [[ ! -e $TERN_DAEMON_SOCKET ]]
  printf 'PASS: %s\n' "$case_name"
)

for case_name in success existing absent missing changed-id occupied-id; do run_case "$case_name"; done
