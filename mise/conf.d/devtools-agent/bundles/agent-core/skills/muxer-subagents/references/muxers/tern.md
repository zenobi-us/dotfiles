# Muxer contract: Tern

## Detection and window scope

A non-empty `TERN_PANE` identifies the caller's Tern block. Herdr TUI, Zellij, and tmux markers take precedence over an inherited Tern pane; Tern takes precedence over inherited `HC_TERMINAL_ID`.

`TERN_WINDOW_KEY` and `TERN_DAEMON_SOCKET` alone do not establish that the caller is in Tern. An empty window key is valid for the first window, not proof of an active pane. When the user explicitly selects Tern, pass `--muxer tern` even if pane detection is unavailable.

The CLI scopes commands to the window owning `TERN_PANE`, otherwise `TERN_WINDOW_KEY`, otherwise the first window. A global `--window <key>` selects another window. Keep this option before the child-command separator `--`; otherwise it becomes a child argument. Do not guess another window or modify unrelated user blocks.

## Target-directory session placement

The caller supplies an existing absolute directory through `--cwd`. This skill does not create worktrees.

The router reads `tern ls --json`. The inventory has `sessions` and `detached`; each session has `id`, `name`, `shown`, and `tabs`. Tabs contain `id`, `shown`, and `blocks`. Blocks expose `id`, `cwd`, `focused`, `exited`, and `live`.

Match sessions using canonical block working directories against the requested target directory, not the parent's session or the shown session. With one matching session, open a fresh tab there. With none, create a session named after the target directory's basename. Multiple matching sessions are ambiguous: stop before creation. Names are display labels, not placement identifiers.

## Fresh child launch

Resolve `SKILL_DIR` to the absolute installed directory containing this skill's `SKILL.md`. Run the router by its absolute path from any working directory:

```sh
"$SKILL_DIR/scripts/router.ts" contracts --muxer tern --agent omp
"$SKILL_DIR/scripts/router.ts" spawn --muxer tern --agent omp \
  --cwd /absolute/existing/worktree --result-schema <domain-schema> \
  --prompt-file /absolute/handoff.txt
```

All registered agents use the shared shell launcher. Custom `--title` remains herdr-app-only; omit it for Tern. Save the returned run ID, target block, and delivery fields before waiting.

The router uses these creation forms, with the shell launcher as the first process:

```sh
tern new tab <session-id> --cwd <directory> --keep-open --json -- sh -lc <shell-launch-wrapper>
tern new session <name> --cwd <directory> --keep-open --json -- sh -lc <shell-launch-wrapper>
```

The shared wrapper passes the assigned delivery context, run identity, parent identity when known, child role, and depth before starting the agent. It records process lifecycle signals. Do not replace it with typed input to an existing block. Never use `tern run` to reuse or resume a previous child.

Creation returns an object with `session`, `tab`, and `block` IDs. Numeric IDs must be positive safe integers; equivalent positive decimal string IDs are also accepted. The router returns the block ID as a string target. If creation fails or its response is malformed, inspect the retained run before retrying. Do not create another block merely because the response could not be parsed.

## Preserve parent focus

Tern creation has no non-focusing flag. Before creation, record the parent from `TERN_PANE`, or from the unique focused block in the shown tab of the shown session in the inventory. Do not guess an unrelated parent.

After creation, restore that block:

```sh
tern focus <parent-block-id> --json
```

The response identifies `block`. This restores the original caller after opening a new tab or session; it does not authorize selecting another user block.

## Wait and read

Use the router's signal waiter for the formal handoff:

```sh
"$SKILL_DIR/scripts/router.ts" wait <run-id>
tern capture <child-block-id>
```

The shell wrapper records `completed` for exit code zero, `failed` for nonzero exit, or `cancelled` for a caught termination signal. The router waits on those lifecycle records, not pane text or idleness. `--keep-open` retains the exited block for inspection. Verify the typed domain result separately with the saved delivery context; process completion does not prove domain success. Tern provides no native structured-result transport.

OMP stays interactive after its initial task. Its Tern invocation loads the owned `scripts/omp-completion.ts` extension.
On the real `agent_end` event, the extension validates the assigned typed result and records `completed` with source `agent`.
Without a result, it records no completion. An invalid result does not establish completion.
This signal proves the agent turn ended, not that the domain result succeeded or the process stopped.
After result validation, close the owned idle block and observe its process shutdown.

For direct process diagnostics, `tern wait <block-id> --until exit --timeout <seconds>` returns the program's exit status. Do not use `--until idle` as completion evidence or as a replacement for router lifecycle records. `tern capture` also accepts `--html`, `--ansi`, `--scrollback`, and `--surfaces`. `tern inspect --json` inspects the current scope and accepts no block argument.

## Close only the owned child

After verified lifecycle completion and result collection, record resources, stop owned services through their normal commands, and close only the block created for this run:

```sh
"$SKILL_DIR/scripts/router.ts" resources <run-id>
tern close <child-block-id> --json
"$SKILL_DIR/scripts/router.ts" resources <run-id>
```

The close response identifies `block`. Preserve the session and all unrelated blocks; do not kill processes or remove a workspace to clean up one child. Keep resource-shutdown evidence separate from process completion and domain acceptance. Retain the run and delivery artifacts for recovery.

## CLI authority

These command shapes and inventory fields come from the installed `tern --help` and observed `ls`, `new tab`, `focus`, and `close` JSON responses. Consult the installed command help when the CLI changes; do not substitute another muxer's protocol.