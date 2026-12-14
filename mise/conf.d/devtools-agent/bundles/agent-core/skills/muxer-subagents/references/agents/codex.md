# Agent contract: codex

## Detection

`AGENT=codex` identifies Codex for this router. The router also accepts the other documented agent markers; when several match, it uses the priority in `scripts/session-context.ts`.

## Launch

```bash
codex <task or @handoff-file>
```


## Selected models

The native adapter forwards `--model <id> -c model_provider="<provider>"`. Verified launch is unsupported because no owned live runtime producer exists. Read [Session model runtime](../model-runtime.md#verified-launch) before using the typed selection API. Native arguments alone do not verify a session.