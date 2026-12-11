---
name: debugging-tern-plugins
description: Diagnoses and repairs Tern Luau plugin failures. Use for failed loads, missing window commands, stale views, reload loops, handler budget pauses, or remote-context errors; produces a scoped fix with host and window runtime evidence.
---

# Debugging Tern plugins

Find the failing execution context before changing code. A host catalog status is not proof that the window feature works.

## Diagnostic workflow

1. Record the reported failure, affected plugin id, and `tern --version`. Read `tern docs guides/debugging` and `tern plugin --help`. Treat the user's observed failure as evidence.
2. Read [Runtime diagnostics and verification](../creating-tern-plugins/references/debugging.md). This shared reference owns log setup, control commands, runtime checks, and common failures.
3. Inspect `tern plugin list --json`, the package manifest, and relevant code. Identify whether the failure occurs during manifest loading, host entry loading, window entry loading, or a handler call. Inspect window toasts, Preferences > Plugins, and window logs when the window half is involved.
4. Read the manual pages selected below. Trace the failing callback and its callers. If the cause remains unclear, reproduce once in an isolated development session. Preserve the user's programs and settings.
5. Fix the cause in the correct half. For package changes, read [Plugin authoring](../creating-tern-plugins/references/authoring.md). Keep the change scoped; preserve saved state unless a migration is explicitly required.
6. After the final edit, regenerate API definitions and run existing scoped checks or the authoring reference's Luau check. Reload only the affected plugin, invoke the failing feature, and check relevant host and window logs.
7. Run the reported input and ordering again. For intermittent callbacks, observe repeated calls beyond the original failure point. Report the observed result and any checks that could not run.

## Select the next source

| Evidence | Read with `tern docs PAGE` | Investigate |
| --- | --- | --- |
| Manifest or entry fails | `reference/manifest`, `concepts/packages` | Unknown fields, missing files, declaration/definition agreement |
| Budget toast, then no response | `concepts/runtime` | Exact hook, synchronous work, pause state, callback duration |
| Save or reload changes behaviour | `concepts/lifecycle` | State save/restore, timers, entry side effects, watched files |
| Window command or binding missing | `guides/commands`, `reference/api-window` | Window load errors, action id, binding conflicts |
| Remote data is wrong | `concepts/architecture`, `guides/io` | Machine executing filesystem and process calls |
| View or style stays wrong | `guides/views`, `guides/chrome` | Render requests, formatter cache, node ids, CSS selectors |

## Budget failures

Read the installed runtime guide for current limits and pause rules. Identify the exact hook in the error. A paused callback class can affect other callbacks of that class in the same plugin VM.

Move slow I/O or subprocess work to the documented asynchronous API. Split bounded computation across callbacks when needed. Use each callback's fresh window `cx`. Preserve cancellation and state consistency.

Reload after repair to clear the pause, then exercise repeated invocations. Repeated reloads, blanket exception handlers, and larger budgets hide the defect; they do not repair it.

## Boundaries and completion

Use this skill for Luau plugins, not standalone Surface Protocol clients. Use `creating-tern-surface-apps` for those clients.

This skill defines no record format or converter. It consumes externally owned Tern manifests, source, CLI diagnostics, and logs. Their authorities and validators are listed in the shared authoring reference. Its contract support collections are empty.

Finish with the cause, changed files, scoped check results, and observed runtime result. If no Tern runtime is available, name that gap instead of declaring the repair verified.

