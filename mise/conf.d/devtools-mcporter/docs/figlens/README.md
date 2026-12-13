# figlens

Read saved Figma `.fig` files offline, as a CLI and as an MCPorter server.

For Dotfiles users. Updated 2026-12-14.

The module requests `github:runkids/figlens` through mise. The file `mcporter.json` adds a local server named `figlens`. MCPorter starts it with `mise x github:runkids/figlens -- figlens mcp`. figlens needs no Figma login and no API token. Only `pull` and the freshness check reach Figma.

The server has no `--root` limit. Add `"--root", "<absolute dir>"` after `mcp` to restrict the folders it can read and write.

## Complete a task

[Use figlens through MCPorter](HOWTO.md)

## Source files

- **Tool:** [mise.toml](../../mise.toml)
- **Server:** [mcporter.json](../../mcporter.json)
- **Upstream:** [runkids/figlens](https://github.com/runkids/figlens)

[Module overview](../../README.md)
