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

The process signal from the launcher is the completion authority. The router also runs `tern wait <block> --until exit`, but only to detect a child that ended without a signal:

| `tern wait` result | Recorded signal |
|---|---|
| `the pane was closed` or `no block is called` | `cancelled`, source `process` |
| Exit status with no error text | `failed`, with that `exitCode` |
| Any other `tern` error | none; the router keeps waiting on the launcher |

A terminal signal from the launcher always wins. Do not use pane text as proof of completion.

## Close only the child

Close the child after `wait` returns a terminal signal and after you collect the results:

```sh
"$SKILL_DIR/scripts/router.ts" resources <runId>
tern close <block>
"$SKILL_DIR/scripts/router.ts" resources <runId>
```

`tern close` on a stale id fails with ``no block is called `<id>` ``. Inspect `tern ls --json` before you retry.

If you close a block before its run ends, the launcher or the Tern pane wait records `cancelled`. Do not reuse the run.

## Platform scope

The launcher runs on Linux, macOS, WSL, and native Windows. macOS snapshot parsing is covered by unit tests only.

### Native Windows

A native Windows Tern pane sets `TERN_PANE` (block id), `TERN_EXE`, and `TERN_PANE_SOCKET` (a named pipe). The router runs `bun.exe launch.ts <spec>` with no POSIX shell. These Windows facts affect the route:

- Tern runs the `--` command through the user's PowerShell. The block program is `pwsh.exe`, the PowerShell profile runs first, and the block exit status is the shell's, not the agent's. The launcher signal stays the completion authority. Startup to `running` takes about 8 seconds with a large profile.
- `TERN_EXE` names the `tern.com` console launcher. Bun cannot spawn it by path, so the router uses the `tern.exe` beside it when `tern` is not on `PATH`.
- A pane close kills the agent and hangs up the launcher in the same millisecond, after the agent exit is seen. The launcher waits 100 ms before it chooses the signal, and the Tern pane wait also records `cancelled`.
- Windows refuses to rename over `signal.json` while another process reads it. Record writes retry `EPERM`, `EACCES`, and `EBUSY` renames for about 2.5 seconds.
- Process ownership comes from the launcher PID and its descendants only. Windows cannot read another process's environment. The observer excludes its own `powershell.exe` query.
- One resource observation takes 0.65 to 0.9 seconds in process, and about 1.2 seconds through `router.ts resources`.
- Closing the last tab of a session ends the session.
- A PowerShell profile can make `PATH` longer than the 8191 characters that `cmd.exe` accepts. Then `cmd.exe` ignores `PATH`, so a `.cmd` agent shim cannot find other programs through it. mise warns about this. The `claude` mise shim is `claude.exe` and is not affected.

## Verification

Checked 2026-12-10 against Tern 0.9.50 on WSL2.

- `tern new tab <sessionId> ... --json` returned `{"session","tab","block"}`. The session name and the session id both worked.
- Real launches with exit status 0 and 3 produced `completed` and `failed` signals. Their output stayed readable with `--keep-open`, and the titles were applied. Neither tab became the shown tab. After `tern close`, `resources` reported `confirmed`.
- A child closed during its run left the signal at `running`. Shutdown was still `confirmed`. After the fix, a real early close produced `cancelled`, and real exits with status 0 and 5 still produced `completed` and `failed`.
- A probe showed that the child did not inherit the caller's `PATH`.

Checked 2026-12-10 on native Windows with Tern 0.9.50 and Windows bun 1.4.0. The parent ran in a native Windows Tern pane from the Windows checkout of the dotfiles repository. A `.cmd` agent shim gave `completed` for three exits with status 0 and `failed` for exit status 3. An early close gave `cancelled`. All five runs reported `confirmed` shutdown. `router.ts detect-muxer`, `contracts`, `wait`, and `resources` passed from the Windows checkout.
