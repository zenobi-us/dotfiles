#!/usr/bin/env bash
set -euo pipefail
D=$(cd -- "$(dirname -- "$0")" && pwd)
S=$(git rev-parse --show-toplevel)
P=/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles
A="$S/mise/conf.d/devtools-agent/bundles"
W="$A/developer/skills/git/worktree"
T="$S/mise/conf.d/shells-tern"
cd "$S"
set -x
git rev-parse HEAD 'HEAD^{tree}'
git diff --check e22a628eb4ad015e24f729446337f2ff14e7e50b...2843723f71d0eb39b4b24c164e2e385c92717e4d
(
 cd "$P"
 "$A/agent-core/skills/shared-context/scripts/shared-context/cli.ts" resolve worktree-config --json > "$D/policy-route.json"
 "$W/scripts/inspect-policy.ts" --repository "$P" --agent omp > "$D/policy-direct.json"
 "$W/scripts/router.ts" inspect-policy --repository "$P" --agent omp > "$D/policy-router.json"
 cmp "$D/policy-direct.json" "$D/policy-router.json"
 jq -e '[.phases[].phase] == ["start","review","fix","submit","finish"]' "$D/policy-direct.json"
 jq . "$D/policy-route.json" "$D/policy-direct.json"
)
mise exec -- bun test "$A/agent-core/skills/shared-context/scripts/shared-context/test/layout.test.ts" --test-name-pattern policy
review="$A/matt-pocock/skills/code-review/scripts/prepare-review.ts"
blocked=0
env -u MUXER_SUBAGENT_DEPTH -u MUXER_SUBAGENT_ROLE -u MUXER_SUBAGENT_RUN_ID -u MUXER_SUBAGENT_PARENT_RUN_ID -u RESULT_DELIVERY_CONTEXT "$review" --repository "$S" --runtime '{"agent":"claude","version":"2.1.294","session":"docs-check","instance":"docs-check"}' --output "$D/forbidden-review-selection.json" > "$D/claude-guard.out" 2>&1 || blocked=$?
sed -n '1,20p' "$D/claude-guard.out"
test "$blocked" -eq 1
grep -qFx 'Live refresh is unsupported for claude' "$D/claude-guard.out"
test ! -e "$D/forbidden-review-selection.json"
printf 'Claude guard rejected the unsupported live probe and wrote no selection (exit %s).\n' "$blocked"
(
 mkdir -p "$D/tern/config" "$D/tern/runtime" "$D/tern/bad/context-explorer"
 chmod 700 "$D/tern/runtime"
 unset TERN_PANE TERN_PANE_SOCKET TERN_WINDOW_KEY
 export TERN_CONFIG_DIR="$D/tern/config" XDG_RUNTIME_DIR="$D/tern/runtime" TERN_DAEMON_SOCKET="$D/tern/runtime/absent.sock"
 tern --version
 sh "$T/unix-setup.sh" "$TERN_CONFIG_DIR" "$T/prototypes"
 tern plugin list | tee "$D/tern/before"
 grep -q '^worktree-sidebar-demo .*ready' "$D/tern/before"
 grep -q '^context-explorer-prototype .*ready' "$D/tern/before"
 sh "$T/unix-setup.sh" "$TERN_CONFIG_DIR" "$T/prototypes"
 tern plugin list | cmp "$D/tern/before" -
 link="$TERN_CONFIG_DIR/plugins/context-explorer-prototype.path"
 IFS= read -r previous_target < "$link" || test -n "$previous_target"
 test "$previous_target" = "$T/prototypes/context-explorer"
 printf 'id = "context-explorer-prototype"\n[malformed\n' > "$D/tern/bad/context-explorer/plugin.toml"
 replacement=0
 sh "$T/unix-setup.sh" "$TERN_CONFIG_DIR" "$D/tern/bad" > "$D/tern/replacement.out" 2>&1 || replacement=$?
 sed -n '1,20p' "$D/tern/replacement.out"
 test "$replacement" -eq 1
 grep -q 'unclosed table' "$D/tern/replacement.out"
 test ! -e "$link"
 TERN_CONFIG_DIR="$TERN_CONFIG_DIR" tern plugin link "$previous_target"
 TERN_CONFIG_DIR="$TERN_CONFIG_DIR" tern plugin list | tee "$D/tern/after"
 cmp "$D/tern/before" "$D/tern/after"
 cmp "$link" <(printf '%s' "$previous_target") || test "$(< "$link")" = "$previous_target"
 test ! -e "$TERN_DAEMON_SOCKET"
 printf 'Tern rejected the malformed link and restored the same prior target and ready listing without a daemon.\n'
)
