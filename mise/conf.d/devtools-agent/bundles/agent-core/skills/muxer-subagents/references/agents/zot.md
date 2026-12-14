# Agent contract: zot

## Detection

The upstream zot project does not document a self-identifying environment variable. This router uses `AGENT=zot` as an explicit local marker. Set it in zot's process environment to enable automatic detection. Otherwise, pass `--agent zot`.

`command -v zot` only proves the binary is installed, not that the current process is zot.

## Launch

```bash
zot <task or -- @handoff-file>
```


## Selected models

The native adapter forwards `--provider <id> --model <id>`. Verified launch is unsupported because interception does not cover arbitrary work boundaries. Herdr TUI rejects Zot before allocation. Read [Session model runtime](../model-runtime.md#verified-launch) before using the typed selection API. Native arguments alone do not verify a session.