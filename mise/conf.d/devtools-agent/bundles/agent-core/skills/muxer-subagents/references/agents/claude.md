# Agent contract: claude

## Detection

`CLAUDECODE=1` is set by Claude Code itself. Confirmed in `worktrunk/reference/llm-commits.md` and `vanilla-green/skills/orch/scripts/open-terminal`.

To run a nested, non-interactive `claude` from inside an existing Claude Code session, unset the guard: `CLAUDECODE=`. Without this, `claude -p` refuses to nest.

## Launch

```bash
claude <task or -- @handoff-file>
```

## Non-interactive / one-shot invocation

```bash
CLAUDECODE= claude -p --no-session-persistence --model=haiku --tools='' --disable-slash-commands --setting-sources='' --system-prompt='' <prompt>
```

`--no-session-persistence` keeps this call out of `claude --continue`. Use this form only for short, tool-free text generation (for example commit messages), not for full agent work.

## Resume

`claude --continue` resumes the most recent session in the current directory.


## Selected models

The native adapter forwards `--model <selector>`. A provider argument is unsupported. A live verified launch is unsupported because the lifecycle hook lacks a synchronous work-boundary guard. A launch that opts in to lifecycle verification accepts Claude as caller and worker; see [Lifecycle verification](../model-runtime.md#lifecycle-verification). Read [Session model runtime](../model-runtime.md#verified-launch) before using the typed selection API. Native arguments alone do not verify a session.