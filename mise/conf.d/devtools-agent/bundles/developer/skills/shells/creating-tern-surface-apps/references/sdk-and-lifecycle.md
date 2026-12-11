# SDK selection and lifecycle

## Choose the project language

Read `tern docs protocol/sdks` for current packages. The official repository contains language-specific READMEs and examples:

| Language | Package | Source |
| --- | --- | --- |
| Rust | `tern-sdk` | [rust](https://github.com/stencil-hq/tern-sdk/tree/main/rust) |
| Python | `tern-sdk`, import `tern_sdk` | [python](https://github.com/stencil-hq/tern-sdk/tree/main/python) |
| Go | `github.com/stencil-hq/tern-sdk/go/tern` | [go/tern](https://github.com/stencil-hq/tern-sdk/tree/main/go/tern) |
| TypeScript | `@stencil-hq/tern` | [typescript](https://github.com/stencil-hq/tern-sdk/tree/main/typescript) |

Use the project's dependency manager and lockfile. Prefer the SDK's `table`, `ask`, `progress`, `chat`, or `dashboard` example matching the task. Confirm APIs against the selected package version; upstream main can differ.

## Select a surface

| Mode | Use | Lifetime |
| --- | --- | --- |
| `flow` | Static output, questions, progress | Closed output can stay in scrollback |
| `inline` | A session owning the pane while active | Removed when the shell prompt returns |
| `screen` | A full-screen application | Discarded on close |

Read `tern docs protocol/surfaces` before choosing persistence or adoption. Use the SDK's managed session and surface cleanup. Close surfaces before releasing input, drain pending replies, and restore terminal modes on exit, cancellation, and errors.

Static non-listening helpers need no event loop. Interactive applications must service input so handlers and acknowledgements run. Preserve the application's state machine across renders and use stable semantic keys.

## Detection and fallback

Use SDK capability negotiation. `TERM_PROGRAM` is a hint, not proof: ssh can omit it, and users can disable native surfaces. Respect `TERN_TSP=0` and the SDK's unsupported-terminal result.

Let the SDK handle raw mode, replies, chunking, credits, and platform framing. Support only advertised kinds and features, with a fallback for unavailable ones. Do not probe inside screen or zellij. Inside tmux, follow the SDK and installed handshake guide rather than sending the ordinary DA1 probe.

Distinguish an unsupported form from cancellation. In Python, `ask` raises `tern_sdk.Unsupported` without TSP; cancellation returns `None`. A text prompt needs an interactive input channel. Without one, use documented noninteractive arguments or return a clear error instead of blocking on `input()`.

## Python static output example

This example uses `show`, which renders plain text outside Tern. It is not an interactive fallback example.

```python
import tern_sdk
from tern_sdk import ui

tern_sdk.show(
    ui.card(ui.md("Build completed."), head="Build", status="done"),
    font="sans",
)
```

For interactive forms, start from the Python SDK's `ask` example and implement both the unsupported and cancelled branches. Use a managed session for live views.

## Format inventory

| Boundary | Direction | Authority and validator | Compatibility |
| --- | --- | --- | --- |
| Skill metadata | Loader input | Host skill format and loader | Preserve host metadata keys |
| Dependency manifests | Inspected or authored | Project language and dependency manager | Preserve project policy and lockfile |
| TSP messages and view nodes | SDK input/output | Installed `protocol/` and `elements/` references; SDK and Tern parser/renderer | Negotiate protocol, kinds, and features |
| Terminal input events | SDK input | Installed `protocol/input`; SDK parser and application handlers | Route by surface and node; preserve ordinary keys |
| Optional message recording | Diagnostic output | Installed `protocol/operations`; SDK recording and supported replay tool | Inspect as diagnostics, not a private persistent record |
| Prose references | Agent guidance | Behavioural scenarios | No machine record identity |

External formats retain their own fields and ownership. No conversion or internal record contract is declared.

