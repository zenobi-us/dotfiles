# Installation

From the Dotfiles repository root, install the Chrome DevTools package that mise declares:

```sh
mise install npm:chrome-devtools-mcp
mise exec -- chrome-devtools --version
```

In a mise-activated shell, run `chrome-devtools` directly. In a script without shell activation, run it through mise:

```sh
mise exec -- chrome-devtools list_pages
```

## Troubleshooting

- **Command not found:** Run `mise which chrome-devtools`. If mise cannot find the executable, install the declared package from the Dotfiles repository root.
- **Unexpected version:** Compare `chrome-devtools --version` with `mise exec -- chrome-devtools --version`. If the results differ, use `mise exec` to select the managed executable.
