#!/usr/bin/env bash
set -euo pipefail
set -x
here=$(cd -- "$(dirname -- "$0")" && pwd)
source_tern="$PWD/mise/conf.d/shells-tern"
mapfile -t ids < <(printf '%s\n' context-explorer-prototype worktree-sidebar-demo)
command_at() { jq -er ".[${1}]" "$here/tern-commands.json"; }
run_case() (
  set -euo pipefail
  case_name=$1
  case_dir=$(mktemp -d "$here/tern-$case_name.XXXXXX")
  trap 'rm -rf -- "$case_dir"' EXIT
  cd "$case_dir"
  tern_root="$PWD/mise/conf.d/shells-tern"
  mkdir -p "$tern_root/config" "$tern_root/prototypes" "$PWD/runtime"
  chmod 700 "$PWD/runtime"
  unset TERN_PANE TERN_PANE_SOCKET TERN_WINDOW_KEY
  export TERN_CONFIG_DIR="$tern_root/config" XDG_RUNTIME_DIR="$PWD/runtime" TERN_DAEMON_SOCKET="$PWD/runtime/absent.sock"
  ln -s "$source_tern/unix-setup.sh" "$tern_root/unix-setup.sh"
  cp -a "$source_tern/prototypes/context-explorer" "$tern_root/prototypes/01-context"
  if [[ $case_name == successful ]]; then
    cp -a "$source_tern/prototypes/worktree-sidebar" "$tern_root/prototypes/02-sidebar"
    eval "$(command_at 0)"
    eval "$(command_at 1)"
    eval "$(command_at 2)" > "$PWD/before"
    eval "$(command_at 1)"
    eval "$(command_at 2)" | cmp "$PWD/before" -
    grep -q '^context-explorer-prototype .*ready' "$PWD/before"
    grep -q '^worktree-sidebar-demo .*ready' "$PWD/before"
    test ! -e "$TERN_DAEMON_SOCKET"
    exit 0
  fi
  mkdir "$tern_root/prototypes/02-sidebar"
  printf 'id = "worktree-sidebar-demo"\n[malformed\n' > "$tern_root/prototypes/02-sidebar/plugin.toml"
  if [[ $case_name == replaced ]]; then
    tern plugin link "$source_tern/prototypes/context-explorer"
  fi
  tern plugin link "$source_tern/prototypes/worktree-sidebar"
  declare -A before=()
  for plugin_id in "${ids[@]}"; do
    link="$tern_root/config/plugins/$plugin_id.path"
    if [[ -f $link ]]; then before[$plugin_id]=$(< "$link"); fi
  done
  test "${before[worktree-sidebar-demo]}" = "$source_tern/prototypes/worktree-sidebar"
  if [[ $case_name == replaced ]]; then
    test "${before[context-explorer-prototype]}" = "$source_tern/prototypes/context-explorer"
  else
    test ! -v 'before[context-explorer-prototype]'
  fi
  # The Bash script is spawned as its own command (not evaluated in an `if`
  # that could mask errors in the extracted command group).
  status=0
  bash -ec "$(command_at 1)" > "$PWD/setup.out" 2>&1 || status=$?
  cat "$PWD/setup.out"
  test "$status" -eq 1
  grep -q 'unclosed table' "$PWD/setup.out"
  first="$tern_root/config/plugins/context-explorer-prototype.path"
  second="$tern_root/config/plugins/worktree-sidebar-demo.path"
  test "$(< "$first")" = "$tern_root/prototypes/01-context"
  test ! -e "$second"
  for plugin_id in "${ids[@]}"; do
    link="$tern_root/config/plugins/$plugin_id.path"
    if [[ -v 'before[$plugin_id]' ]]; then
      previous_target=${before[$plugin_id]}
      if [[ ! -f $link ]] || [[ $(< "$link") != "$previous_target" ]]; then
        eval "$(command_at 3)"
      fi
    elif [[ -f $link ]]; then
      eval "$(command_at 4)"
    fi
  done
  for plugin_id in "${ids[@]}"; do
    link="$tern_root/config/plugins/$plugin_id.path"
    if [[ -v 'before[$plugin_id]' ]]; then
      test "$(< "$link")" = "${before[$plugin_id]}"
      printf '%s restored to exact prior target %s\n' "$plugin_id" "${before[$plugin_id]}"
    else
      test ! -e "$link"
      printf '%s restored to prior absence\n' "$plugin_id"
    fi
  done
  eval "$(command_at 2)" | tee "$PWD/after"
  grep -q '^worktree-sidebar-demo .*ready' "$PWD/after"
  if [[ $case_name == replaced ]]; then
    grep -q '^context-explorer-prototype .*ready' "$PWD/after"
  else
    ! grep -q '^context-explorer-prototype ' "$PWD/after"
  fi
  test ! -e "$TERN_DAEMON_SOCKET"
)
run_case successful
run_case replaced
run_case absent
printf 'PASS: Extracted setup, list, link and unlink operations; restored both targets and prior absence in isolated Linux fixtures.\n'
