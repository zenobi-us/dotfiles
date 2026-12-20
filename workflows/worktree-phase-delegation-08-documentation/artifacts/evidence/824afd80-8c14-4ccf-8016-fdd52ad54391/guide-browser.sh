#!/usr/bin/env bash
set -euxo pipefail

origin=${1:?pass the preview origin}
here=$(cd -- "$(dirname -- "$0")" && pwd)
base=/dotfiles/modules
module="$base/shells-tern/"
capability="${module}items/tern-setup/"
guide="${capability}how-to/"
for width in 1280 390; do
  agent-browser set viewport "$width" 900
  agent-browser open "$origin$base/"
  agent-browser find first "main a[href=\"$module\"]" click
  agent-browser wait --url "**${module%/}"
  agent-browser find first "main a[href=\"$capability\"]" click
  agent-browser wait --url "**${capability%/}"
  agent-browser find first "main a[href=\"$guide\"]" click
  agent-browser wait --url "**${guide%/}"
  agent-browser wait --text 'Roll back the whole setup'
  agent-browser eval --stdin < "$here/guide-layout.js" > "$here/layout-$width.json"
  jq -e --arg guide "$guide" --argjson width "$width" --slurpfile fixture "$here/tern-commands.json" '
    (.path | rtrimstr("/")) == ($guide | rtrimstr("/")) and .width == $width and .pageWidth <= .width and .h1Count == 1
    and .rollbackOrdered and (.brokenImages | length == 0) and .scripts == $fixture[0]
    and all(.codeLayout[]; .fitsViewport and .scrollWidth <= .width)
    and (if $width == 390 then all(.codeLayout[]; .whiteSpace == "pre-wrap") else true end)
  ' "$here/layout-$width.json"
  rollback=$(jq -er .rollbackId "$here/layout-$width.json")
  agent-browser scrollintoview "#$rollback"
  agent-browser screenshot "$here/tern-guide-$width.png"
  agent-browser snapshot -i > "$here/guide-snapshot-$width.log"
  return_ref=$(sed -nE 's/.*link "← Capability overview" \[ref=(e[0-9]+)\].*/@\1/p' "$here/guide-snapshot-$width.log")
  if [[ $width == 390 ]]; then
    agent-browser press Tab
    agent-browser focus "$return_ref"
    agent-browser eval '({focus:document.activeElement.textContent.trim(),outline:getComputedStyle(document.activeElement).outlineStyle})' \
      | jq -e '.focus == "← Capability overview" and .outline != "none"'
    agent-browser press Enter
  else
    agent-browser click "$return_ref"
  fi
  agent-browser wait --url "**${capability%/}"
  agent-browser get url
  agent-browser errors
  printf 'PASS: %s CSS pixels\n' "$width"
done
