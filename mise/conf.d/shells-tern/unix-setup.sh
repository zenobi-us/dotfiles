#!/bin/sh
# Link the custom Tern plugins into the repo config folder.
# Tern replaces symlinks with plain files, so it reads the repo folder
# through TERN_CONFIG_DIR instead of a linked folder. The OS manifests set
# the variable for the login session; this script sets it for itself.
# The mise post-dotfiles hook runs this on every bootstrap: keep it safe to repeat.
set -eu

config_dir=$1
plugin_root=$2
export TERN_CONFIG_DIR="$config_dir"

if ! command -v tern >/dev/null 2>&1; then
	printf '%s\n' 'tern: tern not found; skipped plugin links' >&2
	exit 0
fi

for manifest in "$plugin_root"/*/plugin.toml; do
	[ -f "$manifest" ] || continue
	dir=$(dirname "$manifest")
	id=$(sed -n 's/^id[[:space:]]*=[[:space:]]*"\([^"]*\)".*/\1/p' "$manifest" | head -n 1)
	link="$config_dir/plugins/$id.path"

	if [ -f "$link" ] && [ "$(cat "$link")" = "$dir" ]; then
		continue
	fi
	rm -f "$link"

	tern plugin link "$dir"
	if [ ! -f "$link" ]; then
		printf 'tern: linking %s failed\n' "$id" >&2
		exit 1
	fi
done
