# Muxer contract: tern

## Detection

Tern sets `TERN_PANE` to the current block id inside each pane, for example `32`. The router selects `tern` when this value is non-empty and no nested tmux, Zellij, or Herdr TUI marker is present. Those muxers inherit `TERN_PANE` when started inside a Tern pane, so their own markers win. `TERN_PANE` wins over an inherited `HC_TERMINAL_ID`.

`TERM_PROGRAM=tern` alone does not select Tern. It survives into nested muxers and SSH sessions.

## Commands

Tern 0.9 has two command surfaces. Use only the `tern` CLI with block ids:

| Step | Command |
|---|---|
| Inspect | `tern ls --json`, `tern process <block> --json` |
| Open and launch | `tern new tab <sessionId> --cwd <dir> --keep-open --json -- <argv>` |
| Name | `tern rename <block> <title>` |
| Read | `tern capture <block> --scrollback` |
| Close | `tern close <block>` |

Do not use `tern ctl` for child panes. Its commands act on the focused pane, not on an id. Do not use `tern run` or `tern send` to start an agent; they type into a shell. Never run `tern kill session`, `tern ctl quit`, or `tern restart`. They end the user's sessions or windows.

Run `tern <command> --help` for the installed syntax. The online manual is at <https://docs.stencil.so/tern/>.

## Opening a pane for an agent

Use the router:

```sh
"$SKILL_DIR/scripts/router.ts" spawn --muxer tern --agent claude \
  --cwd <target-directory> --title "TICKET-123 · review" \
  --result-schema <domain-schema> --prompt-file <prompt>
```

The router does these steps:

1. Reads `tern ls --json` and finds the session that holds `TERN_PANE`. It fails before it opens anything if no session holds that block.
2. Opens a new tab in that session by session **id**. Session names need not be unique.
3. Passes `--keep-open`, so a child that exits with status 0 stays readable until the caller closes it.
4. Starts the launcher (`scripts/launch.ts`) with a launch spec. On POSIX the pane program is `sh -lc 'exec <bun> launch.ts <spec>'`. On Windows it is `<bun.exe> launch.ts <spec>`. The launcher sets depth, run identity, role, and result context, then runs the agent.
5. Applies `--title` with `tern rename`. Without a title, Tern shows the program title.

The returned `target` is the new block id as a decimal string. Block ids can exceed 2^32.

The new tab does not become the shown tab, and the window keeps its shown session. Do not focus the child unless the user asks.

## Environment

A Tern tab gets its environment from the Tern session daemon, not from the caller. On POSIX, the login shell adds the profile environment, and the launcher adds only the variables that the router assigns. The child does not get the caller's `PATH`, mise activation, or shell variables. The agent CLI MUST be on the login `PATH` (POSIX) or the user `PATH` (Windows). Do not rely on a caller-only `PATH` entry or shim.

## Wait and read

```sh
"$SKILL_DIR/scripts/router.ts" wait <runId>
tern capture <block> --scrollback
```

The process signal from the launch script is the completion authority. The router also runs `tern wait <block> --until exit`, but only to detect a child that ended without a signal:

| `tern wait` result | Recorded signal |
|---|---|
| `the pane was closed` or `no block is called` | `cancelled`, source `process` |
| Exit status with no error text | `failed`, with that `exitCode` |
| Any other `tern` error | none; the router keeps waiting on the launch script |

A terminal signal from the launch script always wins. Do not use pane text as proof of completion.

## Close only the child

Close the child after `wait` returns a terminal signal and after you collect the results:

```sh
"$SKILL_DIR/scripts/router.ts" resources <runId>
tern close <block>
"$SKILL_DIR/scripts/router.ts" resources <runId>
```

`tern close` on a stale id fails with ``no block is called `<id>` ``. Inspect `tern ls --json` before you retry.

If you close a block before its run ends, the launch script's signal traps do not run. The router `wait` then records `cancelled` from the Tern pane wait. Do not reuse the run.

## Platform scope

The launcher runs on Linux, macOS, WSL, and Windows. Native Windows Tern is not yet verified end to end (Phase 3):

- Confirm that `TERN_PANE` is set in a Windows pane.
- Confirm that `tern.exe new tab -- bun.exe launch.ts <spec>` starts the launcher.
- Confirm that `Bun.spawn` starts `.cmd` agent shims, such as `claude.cmd`.
- Confirm what closing a ConPTY pane delivers to the launcher.

On Windows, process ownership comes from the launcher PID and its descendants only. The Windows snapshot was checked against real Windows from WSL. macOS snapshot parsing is covered by unit tests only.

## Verification

Checked 2026-12-10 against Tern 0.9.50 on WSL2.

- `tern new tab <sessionId> ... --json` returned `{"session","tab","block"}`. The session name and the session id both worked.
- Real launches with exit status 0 and 3 produced `completed` and `failed` signals. Their output stayed readable with `--keep-open`, and the titles were applied. Neither tab became the shown tab. After `tern close`, `resources` reported `confirmed`.
- A child closed during its run left the signal at `running`. Shutdown was still `confirmed`. After the fix, a real early close produced `cancelled`, and real exits with status 0 and 5 still produced `completed` and `failed`.
- A probe showed that the child did not inherit the caller's `PATH`.
