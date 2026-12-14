# Muxer contract: herdr

## Detection

`HERDR_ENV=1` identifies the older Herdr TUI. The separate desktop app uses herdr-core terminal addresses; read `herdr-app.md` for that route. Do not mix their CLIs or agent state.

## Worktree awareness

Herdr is worktree-native. Use its own worktree commands. Do not open a plain pane and `cd` by hand.

- Resolve the current worktree: `herdr worktree list --cwd "$PWD" --json`
- Open a worktree in its own space: `herdr worktree open --path <worktree-path> --cwd <repository-root>`

## Waiting for completion

For a run started with `scripts/router.ts spawn`, wait by its returned `runId`:

```bash
scripts/router.ts wait <runId>
```

The router waits for Herdr's agent state. `completed` means Herdr reported `done`; `blocked` is not completion. When blocked, resume the same agent through Herdr, then wait again with the blocked signal's sequence:

```bash
scripts/router.ts wait <runId> --after-sequence <sequence>
```

For agents started directly with `herdr agent start`, wait on the agent name:

```bash
herdr agent wait <agent-name> --until done --until blocked --timeout <ms>
```

Only `done` means completed. On `blocked`, resume the agent and wait again. A timeout, an idle pane, or output that looks finished is not proof of completion. Read output after completion or when diagnosing a blocked/failed run; do not use pane text as the completion signal.

## Fresh-shell startup

The spawn router waits through an explicit `agent_pane_busy` rejection only while process inspection proves that the pane foreground contains solely its shell. This bounded wait handles new tabs whose shell prompt is not ready yet. Other failures stop launch. If the expected agent already started despite a readiness timeout, the router retains that session instead of dispatching it again.

## Opening a pane for an agent

1. If the current Herdr space is not the target worktree space, run `herdr worktree open --path <worktree-path> --cwd <repository-root>`. Start the agent in the returned worktree space and root pane.
2. If the current Herdr space already is the target worktree space, create a new tab instead: `herdr tab create --workspace "$HERDR_WORKSPACE_ID" --cwd <worktree-path> --no-focus`. Start the agent in the returned tab's root pane.
3. Start the agent: `herdr agent start <name> --kind <agent-kind> --pane <pane-id> -- @<handoff-file>`.
4. Wait for completion using the guidance above.
5. Read its output: `herdr agent read <agent-name> --source recent-unwrapped --lines 120`.
6. Close the pane when done: `herdr pane close <pane-id>`.

`<agent-kind>` MUST match one of `references/agents/*.md` (`claude`, `omp`, `pi`; `zot` has no detection signal — pass it explicitly).

## Do not

- Do not use `git worktree` directly. Worktrunk (`wt`) creates and removes the worktree; Herdr only opens a pane onto its path.
- Do not use Zellij commands inside a Herdr session.



## Native argument boundaries

Use two distinct delimiters when forwarding agent arguments:

```sh
herdr agent start <name> --kind omp --pane <pane> -- --model <native-model> -- @<bootstrap-file>
```

The first `--` belongs to Herdr. The second belongs to the agent. Keep model/provider values as separate arguments. Use the router for the verified startup handshake; native readiness alone does not authorize phase work.
