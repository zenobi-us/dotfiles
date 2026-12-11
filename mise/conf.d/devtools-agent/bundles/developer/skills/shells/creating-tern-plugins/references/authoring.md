# Authoring a plugin

## Package and execution context

Read `tern docs concepts/packages` and `tern docs reference/manifest` before creating a manifest. A package needs `plugin.toml` and at least one named host or window entry. Use schema `1` only when the installed manual confirms it. Unknown manifest keys are errors.

Declare blocks and lenses in the manifest, and define the same identifiers in the host entry. Commands, bindings, routes, chrome, and layout belong in the window entry. Resolve modules relative to the calling file and keep them inside the package.

Use `--!strict` in Luau entries. Prefer the global `tern`; `require("tern")` works at runtime but can produce an unknown-require diagnostic in luau-lsp.

## Minimal window command

Confirm the command API in `tern docs guides/commands`. This example uses no host entry.

`plugin.toml`:

```toml
schema = 1
id = "hello"
name = "Hello"
version = "0.1.0"
window = "window.luau"
```

`window.luau`:

```lua
--!strict
tern.command({
    id = "hello",
    title = "Say hello",
    run = function(cx)
        cx:toast("info", "Hello from " .. tern.plugin.name)
    end,
})
```

Use this example only for a requested command. For blocks or lenses, start from the corresponding installed guide rather than adding unused entries.

## Type checking

Run from the package directory after the final code edit:

```sh
tern plugin types .
luau-lsp analyze --platform=standard --definitions=@tern=tern.d.luau window.luau
```

Include `host.luau` and other authored modules when present; use their actual paths. Regenerate definitions after a Tern upgrade. Follow existing repository policy for generated files.

If luau-lsp is unavailable, report the missing check. Runtime testing remains required and does not replace type checking.

## Development and distribution

`tern plugin link DIR` loads source in place. Saving normally reloads a linked package; use `tern plugin reload ID` for an explicit reload. Read `tern docs concepts/lifecycle` before relying on state preservation.

Check existing registrations before linking. A link can move an existing linked id. An installed copy with the same id blocks linking. Preserve the existing registration unless replacement is authorized.

Read `tern docs guides/distribution` before installing or sharing. Plugins run with the user's account access. Review external code before loading it. Installation and replacement are separate from writing a plugin.

## Format ownership

| Boundary | Direction | Authority and validation | Compatibility |
| --- | --- | --- | --- |
| Skill frontmatter | Loader input | Host skill format and loader | Preserve `name` and `description` |
| `plugin.toml` | Inspected or authored | Installed `reference/manifest`; Tern package loader | Use the installed schema; no automatic migration |
| Luau and API definitions | Inspected or authored | Installed Tern API; luau-lsp and runtime | Generate definitions for the installed release |
| Styles and view nodes | Inspected or authored | Installed styling and UI references; Tern renderer | Verify the actual view |
| CLI output | Diagnostic input | Installed CLI help and manual | Inspect output; no private parser contract |

These formats are externally owned. The skill defines no persistent record format or converter. Its `contracts.json` has empty support collections. Prose references need no record identifier.

