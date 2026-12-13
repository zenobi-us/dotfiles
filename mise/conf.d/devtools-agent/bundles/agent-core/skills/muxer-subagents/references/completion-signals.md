# Completion signal contract

## Run identity

`spawn` creates a UUID `runId` and prints it with the target information. The parent uses this ID with `wait`:

```bash
scripts/router.ts wait <run-id>
```

Run records live under `$XDG_STATE_HOME/muxer-subagents/runs/<run-id>`. If `XDG_STATE_HOME` is unset, the router uses `~/.local/state`.

## Signal record

The router produces `muxer-run/v2`, `muxer-completion/v2`, `muxer-resources/v2`, and `muxer-owned-process/v2`. Each record uses only `schemaVersion`. `contracts.json` references the authoritative JSON definitions under `references/contracts/`. No upgrades are declared for immutable history.

The router writes each completion to an exclusive `signal-<sequence>.json` file, then replaces the `signal.json` projection atomically. Terminal completion is immutable. Cleanup retains the run, completion sequences, ownership records, delivery context, result, and acknowledgement. Only temporary prompts are removed.

```json
{
  "schemaVersion": "muxer-completion/v2",
  "runId": "<uuid>",
  "sequence": 2,
  "state": "completed",
  "source": "process",
  "timestamp": "<iso-timestamp>",
  "exitCode": 0
}
```

`sequence` increases for each signal. The `source` field is `launcher`, `process`, or `agent`.

## States

- `starting`: the router created the run record.
- `running`: the agent launch succeeded.
- `blocked`: Herdr TUI or herdr-core reports that the agent is blocked. This state is not terminal.
- `completed`: the process exited with code `0`, Herdr reported `done`, or the owned Tern OMP extension accepted its assigned result at `agent_end`. Tern OMP completion can precede process exit. It proves neither domain success nor resource shutdown.
- `failed`: the agent process exited with a non-zero code.
- `cancelled`: the launcher caught an interrupt or termination signal.

For Herdr, `wait` uses Herdr's agent state. It does not read pane text. It returns `blocked` or `completed`.

For herdr-app, `wait` reads native herdr-core state through `hc wait --json`. It accepts explicit `done`, `blocked`, `error`, or a confirmed process exit. Startup idle and terminal loss without an exit code or signal do not confirm completion. Read `muxers/herdr-app.md` for message interruptions and resumption.

For tmux, Zellij and Tern, the cross-platform launcher writes `running` before agent execution. After process exit, it publishes a terminal signal only if no terminal signal exists. It preserves an existing terminal signal and cleans up its handoff. The actual process exit status remains separate.

For Tern OMP, the owned completion extension accepts only `agent_end` with a valid delivered result for the assigned run. It writes `completed` with source `agent` while the interactive process can remain live. Artifact presence and pane idleness alone cannot complete a run. The parent must validate the domain result, close the owned pane and observe resource shutdown separately.

## Waiting and resuming

`wait <run-id>` blocks until it receives `blocked` or a terminal state. It prints `schemaVersion: muxer-wait/v2`, the unchanged completion record under `signal`, and a separate `resources` observation. A timeout returns exit code `124`, the current record under `signal`, and `timedOut: true`.

If a run is blocked, resume it through its muxer or agent. Then pass the blocked signal's sequence to the next wait:

```bash
scripts/router.ts wait <run-id> --after-sequence <sequence>
```

Terminal and blocked waits retain the run record. After normal pane and service closure, run `scripts/router.ts resources <run-id>` to record shutdown. The observer reports `pending`, `confirmed`, or `unconfirmed`; an empty registry is unconfirmed. It never sends signals. Run and resource records remain available for recovery.

## Result delivery is separate

`spawn --result-schema <domain-schema>` allocates a typed result context before launch. The output includes `contextFile`, `deliveryContext`, and `resultTarget`, plus the child `runId`, optional `parentRunId`, and `operationId`. Save these values for the phase handoff before waiting. The contracts command reports the explicit session role and identities, the assigned context, and truthful transport capabilities. No muxer provides a native structured-result channel. Artifact-reference transport requires Linux with `/proc/self/fd` available. The contracts capability reports whether this backend is available.

The child receives `RESULT_DELIVERY_CONTEXT`, `MUXER_SUBAGENT_RUN_ID`, and an explicit child role. When known, `MUXER_SUBAGENT_PARENT_RUN_ID` preserves the incoming run identity. Herdr receives the same context through tab `--env` flags; shell-launched muxers export it before starting the agent. The handoff tells the child to use the result-delivery skill through its operation CLI or shared library, not a second reporting CLI.

Default contexts and transport artifacts live under `$XDG_STATE_HOME/result-delivery/runs/<run-id>`, or `~/.local/state/result-delivery/runs/<run-id>`. Terminal muxer cleanup does not remove them. Custom `--result-target <absolute-file>` and `--result-ref <approved-reference>` must be paired. The target parent directory must already exist. `--operation-id` defaults to the child run ID.

A completed process can return a failed domain result. A published result can exist before the process completes. Neither artifact presence nor exit code zero establishes domain success. After completion, the parent reads and verifies the result with the saved delivery context, validates the domain result, and acknowledges the verified hash. Acknowledgement creates `<target>.ack.json`; it does not delete the result.

## Historical reads

Use the absolute installed router path from any caller directory:

```sh
"$SKILL_DIR/scripts/router.ts" read <run-id>
"$SKILL_DIR/scripts/router.ts" read <old-run-id> --historical
"$SKILL_DIR/scripts/router.ts" wait <old-run-id> --historical
```

The historical reader accepts the complete legacy unversioned run and owned-process shapes, and `version: 1` completion and resource shapes. It preserves original fields and bytes. Unknown explicit `schemaVersion` values, mixed run/signal generations, malformed identities, conflicting fields, and symlinked state descendants fail before mutation. The default reader accepts only current records. The read response uses `muxer-evidence/v1`; resource observations use `muxer-resource-report/v2`. These CLI views do not relabel their nested evidence records. Historical waits return existing blocked or terminal evidence only. They do not observe resources or delete prompts. Start a new run for new execution.

Transport history belongs to result-delivery. Its explicit historical reader accepts `schema: result-delivery/v1`; new contexts, envelopes, references, and acknowledgements use `schemaVersion: result-delivery/v2`. Muxer does not redefine either version.

## Limits

The router does not parse pane output. It does not ask the child agent to run a second reporting CLI. The launcher records process exit; Herdr TUI and herdr-app supply native agent state through their separate CLIs.

If the launcher cannot publish its final signal, another authoritative source must establish completion. Tern's native pane wait records a closed or missing pane as `cancelled`, or an unsignalled program exit as `failed`. Other Tern errors establish no completion. An existing terminal signal remains unchanged. Without authoritative evidence, a timed-out wait reports no terminal signal; it does not infer success or emit `lost`.


## Resource ownership is separate

The manifest preserves the operation identity, parent run identity, target directory, and muxer target. `resources.json` records owned PID, boot identity, start ticks, command name, working directory when readable, and shutdown observations. Immutable per-process records preserve discovered identities across concurrent observations. PID reuse does not transfer ownership. Permission failures for unrelated processes do not prevent confirmation that registered owners stopped. Unreadable registered identities or unreadable processes with run-ownership evidence keep shutdown unconfirmed.

Observe owned services while they are live, before closing the pane, and after their normal shutdown. Preserve the assigned run identity in service environments. Unregistered resources and resources outside the process observer need separate ownership and shutdown evidence from their owning tools. Follow the owned-resource rules in `SKILL.md`.

A completed signal does not confirm resource shutdown. Confirmed process shutdown does not establish domain success. Report published acceptance and pending cleanup as separate outcomes.
