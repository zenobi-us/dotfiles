---
name: creating-tern-surface-apps
description: Creates standalone terminal programs with Tern Surface Protocol SDKs. Use for native CLI output, interactive forms, streamed views, or full-screen apps in Rust, Python, Go, or TypeScript; produces a capability-negotiated app with a usable plain-text fallback.
---

# Creating Tern Surface apps

Use an official SDK to describe semantic views. Let Tern own layout and animation; keep application state and actions in the program.

## Workflow

1. Read `tern docs protocol/index`, `tern docs protocol/sdks`, and `tern docs guides/design`. Record `tern --version`. Inspect the application's language, dependencies, entry point, and scoped checks.
2. Choose the existing project language. Read that SDK's current README and examples from [stencil-hq/tern-sdk](https://github.com/stencil-hq/tern-sdk). Confirm APIs against the installed dependency version. Read [SDK selection and lifecycle](references/sdk-and-lifecycle.md).
3. Choose the surface mode and fallback contract before writing code. Use static output helpers for reports, form helpers for one question, and a managed session for live applications. This is a standalone process; it needs no Luau `plugin.toml`.
4. Read the protocol pages selected below. Implement the application with SDK builders and handlers. Use stable keys, semantic controls, visible keyboard shortcuts, and explicit loading, empty, error, and success states.
5. Preserve ordinary CLI behaviour. Keep redirected output free of protocol bytes. When native forms are unavailable, use the program's documented text or noninteractive path. Never silently submit default values.
6. After the final edit, run scoped application checks and the cases in [Verification](references/verification.md). Observe the actual surface in a Tern pane and the fallback outside native mode. Report any unavailable environment rather than claiming it passed.

## Choose documentation

| Task | Read with `tern docs PAGE` |
| --- | --- |
| Detection and capability fallback | `protocol/handshake` |
| Modes, regions, cleanup, and scrollback | `protocol/surfaces` |
| Keys, forms, editing, and pointer actions | `protocol/input`, relevant `elements/` page |
| Updates, node identities, and frames | `protocol/documents` |
| Backpressure, retention, and recording | `protocol/operations` |
| Theme and optional styling | `protocol/theme`, `styles/index` |
| Implementing a wire client, only if required | `protocol/transport` |

## Design and safety

Prefer semantic kinds and props over custom CSS. Use the installed design guide for typography, tables, detail cards, and theme tokens. Implement keyboard actions in the program; showing a key hint alone does not bind the key.

Treat user input and process output as data. Keep protocol emission in the SDK transport. Read `protocol/operations` before embedding untrusted rich content or adding persistence.

Use SDK reconciliation and flow control instead of timer-driven frame output. Update when state changes. Tern clocks its own spinner and elapsed components.

## Boundaries

For Luau blocks and command lenses, use `creating-tern-plugins`. For terminal session management, use the existing muxer skill.

The skill owns no record format or upgrade procedure. See the format inventory in SDK selection and lifecycle. Its contract support collections are empty.

