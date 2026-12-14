# Agent contract: pi

## Detection

`PI_CODING_AGENT=true` is set by pi on its own child processes (confirmed in pi's own docs, `packages/coding-agent/docs/environment-variables.md`). `AI_AGENT=pi` is a second, more generic marker pi also sets.

Caveat: pi only sets these for CLI-launched sessions, not when pi runs embedded via its SDK. A pi session started that way will not self-identify.

Other pi env vars (`PI_SESSION_ID`, `PI_SESSION_FILE`, `PI_PROVIDER`, `PI_MODEL`, `PI_REASONING_LEVEL`) describe the current session, not detection — do not use them to detect pi.

## Launch

```bash
pi <task or -- @handoff-file>
```



## Selected models

The native adapter forwards `--provider <id> --model <id>`. Verified launches require exact IDs and load the owned worker extension. Read [Session model runtime](../model-runtime.md#verified-launch) before using the typed selection API. Native arguments alone do not verify a session.