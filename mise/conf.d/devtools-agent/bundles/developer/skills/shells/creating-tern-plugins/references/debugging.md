# Debugging and verification

Read `tern docs guides/debugging` first. Read `tern help dev` and the relevant `scripts/` page before driving a window through developer commands.

## Check the right context

`tern plugin list` reports the host catalog. A host status of `ready` does not prove that the window entry loaded. Check Preferences > Plugins, window toasts, and window logs too.

Without a running daemon, `list` can validate package structure without executing Luau. Treat that result as a manifest check, not runtime proof. Reload requires a running daemon.

Invoke the actual changed command, lens, block, or binding. Observe its visible result and error paths. For lenses, exercise both matching input and nonmatching output that should remain raw. For saved-state changes, exercise the documented reload or restart path in an isolated development session.

## Common failures

| Symptom | Action |
| --- | --- |
| Timer fails after a command returns | Replace the saved window `cx` with the fresh callback parameter |
| Plugin reloads repeatedly | Move runtime writes from the package to `tern.plugin.data` |
| Host says ready, but command fails | Inspect window entry failures and invoke the command again after repair |
| Host-only API fails in window code | Move the operation to the correct context; types do not enforce this split |
| Plugin stops responding after a toast | Inspect handler budget failures; move slow work out of synchronous handlers |
| Binding does nothing | Check default key conflicts and `plugin bind left out` log messages |
| Remote file check reads local data | Perform the filesystem operation in the host half on that remote machine |

## Logs and scripted proof

Use the installed guide for current log paths and filters. Host halves normally log to `tern-daemon.log`; window halves log to `tern.log`. The default filter drops plugin `print`, info, and debug messages. `tern.log.warn` is visible by default.

When full plugin logging is needed, set `STENCIL_LOG=warn,stencil=info,tern::plugin=debug` before starting an isolated development process. Existing daemons keep their startup environment. Avoid restarting the user's daemon to change a log filter.

Use `tern ctl` only against the intended window or an explicit development control endpoint. A control command in a user pane can act on the surrounding window. Preserve the user's tabs and running programs.

The installed debugging guide documents `plugins run`, `plugins expect`, `tree`, and `state`. Use these to invoke actions and inspect the resulting surface. Capture and inspect the visible view when layout or styling changes.

`plugins fixtures` loads Tern's own test fixtures in supported developer runs. It is not a loader for an arbitrary user plugin.

## Completion

Report the Tern version, scoped check results, invoked feature, visible outcome, and relevant host/window errors. If the runtime is unavailable, state that limit. Do not claim the plugin is verified from types, a successful link, or host `ready` alone.

