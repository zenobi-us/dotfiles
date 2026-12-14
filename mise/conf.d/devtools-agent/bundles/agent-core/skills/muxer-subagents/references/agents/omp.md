# Agent contract: OMP

## Detection

`OMPCODE=1` identifies OMP in its spawned shells. The OMP extension also supplies `agent="omp"` as an explicit caller identity.

When several environment markers identify different agents, `detect-agent` returns `unknown-agent`. An explicit caller identity takes precedence. Do not infer OMP from `command -v omp`; that only proves that the executable is installed.

## Launch

```bash
omp <task or -- @handoff-file>
```

Herdr's built-in agent kind for this agent is `omp`.

## Non-interactive invocation

```bash
omp -p --no-session <prompt>
```

Use this form only for short one-shot work. Use the interactive launch for full agent work.

## Resume

`omp --continue` resumes the most recent session in the current directory.


## Selected models

The native adapter forwards `--provider <id> --model <selector>`. Native aliases use the live registry. Verified launches load the owned worker extension. Read [Session model runtime](../model-runtime.md#verified-launch) before using the typed selection API. Native arguments alone do not verify a session.