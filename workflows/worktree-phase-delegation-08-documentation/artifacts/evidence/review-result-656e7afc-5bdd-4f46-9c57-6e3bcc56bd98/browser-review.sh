#!/usr/bin/env bash
set -euo pipefail
b() { agent-browser --session review0025 "$@"; }
base=/dotfiles
origin=http://127.0.0.1:42725
tern="$base/modules/shells-tern/"
item="${tern}items/tern-setup/"
bundle="$base/bundles/developer/"
skill="${bundle}skill/worktree/"
dir=$(dirname "$0")
open_link() {
  local path=$1 locator="main a[href=\"$1\"]"
  if [[ ${2-} == keyboard ]]; then b focus "$locator"; b press Enter; else b click "$locator"; fi
  b wait --fn "location.pathname.replace(/\/$/, '') === '${path%/}'"
  printf 'Navigation: %s (%s)\n' "$path" "${2-click}"
}
read_page() {
  local title=$1 width=$2
  b wait --fn "document.querySelector('main h1')?.textContent.trim() === '$title'"
  b eval '({heading: document.querySelector("main h1").textContent.trim(), width: innerWidth, renderedWidth: document.documentElement.scrollWidth, brokenImages: [...document.images].filter(i=>i.complete&&!i.naturalWidth).length})' | tee "$dir/browser-state.json" | jq -e --argjson width "$width" '.width==$width and .renderedWidth<=$width and .brokenImages==0' >/dev/null
  jq -c . "$dir/browser-state.json"
}
trap 'b close' EXIT
for width in 1280 390; do
  b set viewport "$width" 900
  b open "$origin$base/modules/"
  open_link "$tern"
  open_link "$item"
  open_link "${item}how-to/"
  read_page 'Tern configuration and plugin links: how-to' "$width"
  b eval '[...document.querySelectorAll("main h2")].some(h=>h.textContent.includes("Roll back the whole setup"))' | jq -e '.==true'
  b screenshot "$dir/tern-$width.png"
  if [[ $width == 390 ]]; then open_link "$item" keyboard; else open_link "$item"; fi
  read_page 'Tern configuration and plugin links' "$width"
  b open "$origin$base/modules/devtools-agent/"
  open_link "$bundle"
  open_link "${skill}how-to/"
  read_page 'Configure and inspect worktree phases' "$width"
  b eval 'document.querySelector("main a[href$=\"/references/configuration.md#sessions-and-entrypoints\"]")?.href' | jq -e '.=="https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md#sessions-and-entrypoints"'
  b screenshot "$dir/worktree-$width.png"
  b open "$origin$base/bundles/matt-pocock/skill/capturing-ideas/how-to/"
  b eval '[...document.querySelectorAll("main h1")].map(h=>h.textContent.trim())'
done
b errors
printf 'PASS: documented links and layouts at both widths.\n'
