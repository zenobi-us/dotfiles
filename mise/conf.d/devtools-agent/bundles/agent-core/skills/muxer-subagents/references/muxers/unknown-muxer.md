# Muxer contract: unknown-muxer

## Detection

No supported marker identifies a muxer: `HERDR_ENV=1`, non-empty `ZELLIJ`, `TMUX`, `TERN_PANE`, or `HC_TERMINAL_ID`. No `--muxer` override was given. `TERM_PROGRAM`, `TERN_WINDOW_KEY` and `TERN_DAEMON_SOCKET` alone do not identify a caller pane. Treat an absent muxer and an unsupported active muxer the same way.

## Worktree awareness

No muxer can receive the worktree path. Worktrunk can create the worktree, but nothing opens a separate pane for it.

## Running the agent

Run the agent in the foreground, in the worktree directory. Wait for it to finish before continuing:

```bash
wt switch --create <branch>
<agent-cli> <args>
```

There is no background pane to poll, no pane ID to close, and no parallel ticket handling. Use sequential execution.

## Do not

Do not invent a detached run for a muxer that cannot supervise it. Such a run has no supervisor to report failure or required input.
