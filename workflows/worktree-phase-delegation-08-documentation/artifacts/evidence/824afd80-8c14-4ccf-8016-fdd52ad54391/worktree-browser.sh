#!/usr/bin/env bash
set -euo pipefail
set -x
origin=http://127.0.0.1:39371
here=$(cd -- "$(dirname -- "$0")" && pwd)
ab() { agent-browser --session documentation-review-0031 "$@"; }
for width in 1280 390; do
  ab set viewport "$width" 900
  ab open "$origin/dotfiles/modules/devtools-agent/"
  ab find first 'main a[href="/dotfiles/bundles/developer/"]' click
  ab wait --text 'Worktree workflow'
  ab eval 'JSON.stringify([...document.querySelectorAll("main h1,main h2,main h3,main h4")].map(h=>({tag:h.tagName,text:h.textContent.trim()})))' > "$here/bundle-headings-$width.json"
  ab find role link click --name 'worktree: how-to guides →' --exact
  ab wait --text 'Configure and inspect worktree phases'
  ab eval '({path:location.pathname,width:innerWidth,pageWidth:document.documentElement.scrollWidth,h1:[...document.querySelectorAll("main h1")].map(h=>h.textContent.trim()),brokenImages:[...document.querySelectorAll("main img")].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src),text:document.querySelector("main").innerText.includes("The explorer confirmation binds canonical policy")})' > "$here/worktree-layout-$width.json"
  jq -e --argjson width "$width" '.width==$width and .pageWidth<=.width and (.brokenImages|length)==0 and (.h1|length)==1 and .text' "$here/worktree-layout-$width.json"
  ab screenshot "$here/worktree-guide-$width.png"
  ab snapshot -i > "$here/worktree-snapshot-$width.log"
  ab find role link click --name '← Read the skill' --exact
  ab wait --text 'Phase policy inspection'
  ab find role link click --name 'developer' --exact
  ab wait --text 'Worktree workflow'
  ab errors
  printf 'PASS: Worktree navigation %s CSS pixels\n' "$width"
done
ab open "$origin/dotfiles/bundles/matt-pocock/skill/capturing-ideas/how-to/"
ab eval 'JSON.stringify([...document.querySelectorAll("main h1")].map(h=>h.textContent.trim()))' > "$here/idea-headings.json"
