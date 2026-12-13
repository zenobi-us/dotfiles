---
name: figlens
description: Reads saved Figma .fig files offline through the figlens MCP server that MCPorter runs, or the figlens CLI. Use when given a .fig file, a Figma link with a local copy, or a screen to implement, plan or audit; when exporting design assets or tokens; when searching a design; or when comparing two saved copies. Produces design data, assets and reference renders from the local file, with guidance that matches the installed figlens version.
---

# figlens

figlens reads a `.fig` snapshot (Figma: **File > Save local copy**). It needs no Figma login, token or API quota. A newer design needs a newer saved copy.

The dotfiles install the `figlens` binary through mise and register an MCPorter server named `figlens`. This skill holds no design guidance of its own. The server supplies it, so the guidance always matches the installed version.

## Choose the access path

1. If the session lists native `figlens` MCP tools, use them.
2. Otherwise, call the MCPorter server: `mcporter call figlens.<tool> key=value ...`.
3. If MCPorter fails, use the CLI: `figlens <command> ...`.

Do not use `npx @runkids/figlens`. The mise binary is already installed.

## Load the guidance first

Before the first design call in a task, read the workflow topic that matches the request:

| Request | Topic |
|---|---|
| Build or reuse UI from a design | `build` |
| Compare existing UI with a design, fix confirmed differences | `audit` |
| Prepare images for a website | `images` |
| Index, usages, follow changes | `search` |
| Write a scoped plan | `plan` |
| Page or multi-page work, unresolved dependencies | `planning-details` |
| Autonomous build, only when the user asks for it | `yolo` |

```sh
mcporter call figlens.workflow topic=build
# CLI fallback
figlens workflow build
```

Follow the guidance it returns. A `workflow:<topic>` link means: read that topic the same way.

## Call tools through MCPorter

```sh
mcporter list figlens                                   # tool names and arguments
mcporter call figlens.tree file=/abs/design.fig topFrames=true
mcporter call figlens.find file=/abs/design.fig query="Checkout"
mcporter call figlens.inspect file=/abs/design.fig node=12:34
```

- Pass absolute paths for `file` and every output path.
- Run `mcporter list figlens` when an argument name is unclear. Do not guess argument names.
- Put scratch output under `.figlens/exports/<scope>/` at the project root, as the `build` topic says.

## Common mistakes

| Mistake | Fix |
|---|---|
| Calling design tools before reading a topic | Read the matching `workflow` topic first |
| Relative `file` path | Use an absolute path |
| Treating the `.fig` as live Figma | It is a snapshot; ask for a new saved copy when it is stale |
| Running `npx @runkids/figlens` | Use `mcporter call figlens.*` or the `figlens` binary |
