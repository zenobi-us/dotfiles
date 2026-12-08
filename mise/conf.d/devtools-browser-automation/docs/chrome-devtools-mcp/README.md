# Chrome DevTools

<!-- Add a real, redacted terminal capture or diagram with descriptive alt text and a caption showing this tool in use. -->

Debug and automate Chrome from the terminal with `chrome-devtools`.

## Module configuration

[The tool declaration](../../mise.toml) requests `npm:chrome-devtools-mcp` at `latest`. `latest` tracks the newest available release when resolved.

The package provides the `chrome-devtools` CLI and the `chrome-devtools-mcp` server. Installation does not launch Chrome or register an MCP client.

## Get started

Use the [direct CLI guide](HOWTO.md) to list pages and inspect a page without configuring an MCP client.

## MCP clients

If your client requires MCP, configure it to run `mise exec -- chrome-devtools-mcp` from a working directory with the package in its active mise configuration. See the [upstream MCP client guide](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/client-configurations.md) for client-specific setup.

[Back to the module](../../README.md).

