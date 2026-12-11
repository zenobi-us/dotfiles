---
name: creating-tern-plugins
description: Creates and repairs Tern Luau plugins with blocks, command lenses, commands, and window styling. Use when authoring plugins, linking development folders, or debugging reloads and runtime failures; produces a type-checked plugin verified in Tern.
---

# Creating Tern plugins

Use the installed Tern manual as the API authority. Keep host and window work separate, and verify the running feature.

## Workflow

1. Run `tern --version` and `tern plugin --help`. Read `tern docs guides/getting-started`, `tern docs concepts/architecture`, and `tern docs concepts/security`. Use `tern docs search WORD...` to find additional topics.
2. Inspect the existing package and its checks. For a new package or feature, read [Authoring](references/authoring.md). Select the host or window context before choosing APIs.
3. Read the manual pages for the feature using the table below. Create or edit only the required manifest, Luau modules, and styles. Keep existing package conventions.
4. Generate current definitions with `tern plugin types DIR`. After the final edit, run the package's scoped checks. If none exist, use the `luau-lsp analyze` command in Authoring.
5. For an authorized development package, use `tern plugin link DIR`, then `tern plugin reload ID`. Inspect all reported problems. Preserve unrelated plugins, sessions, and user settings.
6. Read [Debugging and verification](references/debugging.md). Exercise the changed feature in a real Tern window. Check both host and window errors. Report observed results and any runtime coverage gap.

## Choose documentation

| Feature | Read with `tern docs PAGE` |
| --- | --- |
| Package declarations | `concepts/packages`, `reference/manifest` |
| Command output lenses | `guides/lenses` |
| Custom blocks | `guides/blocks` |
| Views, actions, and styling | `guides/views`, `guides/design`, `guides/chrome` |
| Commands and keyboard bindings | `guides/commands` |
| Open and link routing | `guides/routing` |
| Host hooks and spawn filters | `guides/hooks` |
| Files, subprocesses, and storage | `guides/io` |
| Timers, reloads, and saved state | `concepts/runtime`, `concepts/lifecycle` |
| Packaging and remote installation | `guides/distribution`, `concepts/support-matrix` |

## Runtime invariants

- Host entries run on the machine serving the panes. Window entries run on the machine showing the window. Put remote filesystem work in the remote host half.
- Use the `cx` supplied to the current callback. A saved window `cx` expires when its call ends. Timer, process, and fetch callbacks receive a fresh one.
- Store caches, logs, and persistent data under `tern.plugin.data` or through `tern.kv`. Package files are watched; runtime writes there can cause reload loops.
- Match every declared block and lens with its host definition. Read the context-specific API pages before calling members: generated types alone do not enforce host/window boundaries.

## Scope

This skill covers Luau packages loaded through `plugin.toml`. For standalone Surface Protocol programs, consult `tern docs protocol/index` and `tern docs protocol/sdks`; those are a different extension mechanism.

For terminal session automation, use the existing muxer skill. For browser automation, use the existing browser skill.

