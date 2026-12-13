#!/usr/bin/env bash
set -eu
root=$(mktemp -d /tmp/launch-preflight-XXXXXX)
trap 'rm -rf "$root"' EXIT
printf '%s\n' '{"broken":true}' > "$root/selection.json"
router=/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-04-launch/mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/router.ts
set +e
XDG_STATE_HOME="$root/state" "$router" spawn --muxer tmux --agent omp --prompt fixture --result-schema fixture/v1 --selection-file "$root/selection.json" > "$root/stdout" 2> "$root/stderr"
code=$?
set -e
cat "$root/stderr"
test "$code" -eq 1
test ! -e "$root/state/muxer-subagents"
test ! -e "$root/state/result-delivery"
printf '%s\n' 'Malformed CLI selection rejected without run or delivery allocation: PASS'
