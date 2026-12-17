# Muxer contract: Tern

## Detection

A non-empty `TERN_PANE` identifies the caller block. Herdr TUI, Zellij and tmux markers take precedence over inherited Tern identity. Tern takes precedence over inherited `HC_TERMINAL_ID`.

`TERM_PROGRAM`, `TERN_WINDOW_KEY` and `TERN_DAEMON_SOCKET` alone do not identify a caller pane. An empty window key can identify the first window. Use `--muxer tern` for explicit selection when detection is unavailable.

## Target-directory session placement

The caller supplies an existing absolute directory through `--cwd`. This skill does not create worktrees.

The router reads `tern ls --json`. Sessions contain `id`, `name`, `shown` and `tabs`. Tabs contain `id`, `shown` and `blocks`. Blocks expose `id`, `cwd`, `focused`, `exited` and `live`.

Group worktrees by repository. The router reads the repository of the target and of each block from `git rev-parse --git-common-dir`, run in each canonical block directory. Do not use the `git` field from the inventory: Tern does not report it for every block, and it names the worktree, not the repository. The default branch comes from `origin/HEAD`. If that is not set, the router uses `init.defaultBranch`, then `main`, then `master`, and takes the first one that exists as a local branch.

For a target in Git, the router puts a fresh tab in the first session that matches:

1. A session with a block in the same repository, on the default branch.
2. A session with any block in the same repository.

With no match, the router creates a session named after the repository. For a non-bare repository, that is the basename of its main checkout. When more than one session matches at the same level, the router takes the session named after the repository (case is ignored), then the session with the most blocks in the repository, then the lowest session ID.

For a target outside Git, the router compares canonical block directories with the target directory. With one match, it creates a fresh tab there. With no match, it creates a session named after the target directory basename. If more than one session matches, the router stops before creation.

Do not select the parent session only because it contains `TERN_PANE`.

## Fresh child launch

Resolve `SKILL_DIR` to the installed skill directory. Run its router by absolute path:

```sh
"$SKILL_DIR/scripts/router.ts" spawn --muxer tern --agent omp \
  --cwd /absolute/existing/worktree --title "TICKET-123 · review" \
  --result-schema <domain-schema> --prompt-file /absolute/handoff.txt
```

All registered agents use `scripts/launch.ts`. On POSIX, the pane program is `sh -lc 'exec <bun> launch.ts <spec>'`. On Windows, it is `<bun.exe> launch.ts <spec>`. The launcher sets depth, role, run identity and delivery context before agent execution.

The router uses `tern new tab <session-id>` or `tern new session <name>`, with `--cwd`, `--keep-open`, `--json` and the launcher after `--`. Creation returns `session`, `tab` and `block`. Positive safe integer IDs and equivalent decimal strings are accepted. The returned target is the block ID as a string; IDs can exceed 2^32. Validate the created session before accepting it.

`--title` sets the child block name through `tern rename`. For ticket work, use the ticket ID and role. Retain the run ID, target, context and delivery fields. If creation or parsing fails, inspect the retained run before retrying. Do not create a second block to hide a failed launch.

Do not use `tern run` or `tern send` to reuse a shell or child. Do not use `tern ctl` for ID-addressed operations. Never run `tern kill session`, `tern ctl quit` or `tern restart`; they affect user sessions or windows.

## Preserve parent focus

Before creation, identify the parent from `TERN_PANE`. Without that marker, use only the unique focused block in the shown tab and session. Do not guess a parent.

After creation, restore the identified block with `tern focus <parent-block-id> --json`. Preserve the parent even when creation fails. This does not authorize selecting another user block.

## Environment

A Tern tab gets its environment from the session daemon, not the caller. On POSIX, the login shell supplies the profile environment. The launcher adds assigned context and run variables. The agent executable must be available on the login PATH, or the Windows user PATH. Do not depend on caller-only PATH or mise activation.

## Wait and read

```sh
"$SKILL_DIR/scripts/router.ts" wait <run-id>
tern capture <child-block-id> --scrollback
```

Launcher lifecycle signals determine process completion. The router also runs `tern wait <block> --until exit` to detect a pane that ends without a signal. A closed or missing pane records `cancelled`. A program exit without error text records `failed` with its exit code. Other Tern errors establish no child outcome; keep waiting on the launcher signal. An existing terminal signal remains authoritative.

OMP remains interactive after its task. Its invocation loads `scripts/omp-completion.ts`. On `agent_end`, that extension validates the assigned result and records completion with source `agent`. No valid result means no completion signal. This does not establish domain success or process shutdown. After result validation, close the owned idle block and observe its resources.

Do not use pane text or `--until idle` as completion evidence. `--keep-open` retains exited blocks for inspection. Verify the typed domain result independently. Tern provides no native structured-result transport.

## Close only the owned child

```sh
"$SKILL_DIR/scripts/router.ts" resources <run-id>
tern close <child-block-id> --json
"$SKILL_DIR/scripts/router.ts" resources <run-id>
```

Record resources before and after closure. Stop owned services through their normal commands. Preserve the session and unrelated blocks. A stale ID returns `no block is called`; inspect inventory before retrying. Closing a running block can record cancellation. Never reuse that run.

Keep process shutdown, domain acceptance and delivery acknowledgement separate. Do not signal unrelated processes or close the workspace to clean up one child.

## Platform scope

The launcher supports Linux, macOS, WSL and native Windows. macOS process snapshot parsing has unit coverage only.

Native Windows panes set `TERN_PANE`, `TERN_EXE` and `TERN_PANE_SOCKET`. PATH takes precedence over `TERN_EXE`. When the configured executable ends in `tern.com`, use the adjacent `tern.exe` if present. Bun cannot spawn the console launcher directly.

Tern runs the Windows command through PowerShell. The profile runs first, and the pane exit status belongs to the shell. Launcher signals remain the completion authority. A large profile can delay startup by about eight seconds.

A pane close can kill the agent as it hangs up the launcher. The launcher waits 100 ms before it selects the signal; native pane waiting also records cancellation. Windows record writes retry blocked renames for about 2.5 seconds.

Windows ownership comes from the registered launcher and descendants. The observer cannot read another process environment and excludes its own PowerShell query. Process observations take about 0.65–0.9 seconds in process, or 1.2 seconds through the router. Closing the last session tab ends that session.

PowerShell profiles can exceed the 8191-character PATH limit in `cmd.exe`. A `.cmd` agent shim can then lose access to other programs. The `claude.exe` mise shim avoids that limit.

## Retained verification

Remote changes record Tern 0.9.50 checks on WSL2 and native Windows on 2026-12-10. Successful and nonzero exits produced separate lifecycle signals. Early pane closure produced cancellation. Typed results remained separate from those signals. Titles, retained blocks and confirmed shutdown were observed. A probe confirmed that children did not inherit caller PATH. These are historical checks, not new native Windows observations from this reconciliation.

Consult installed `tern <command> --help` when command shapes change. The online manual is <https://docs.stencil.so/tern/>.
