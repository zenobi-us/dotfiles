# Use figlens through MCPorter

For Dotfiles users. Updated 2026-12-14.

## Result

You can call figlens tools on a local `.fig` file through MCPorter.

## Prerequisites

Mise, MCPorter and an activated shell. Save the design in Figma with **File > Save local copy**.

## Steps

1. Run `mise install` to install `github:runkids/figlens`.
2. Run `figlens --version` to check the binary.
3. Run `mcporter list figlens` to list the server tools.
4. Run `mcporter call figlens.workflow topic=build` to read the build guidance.
5. Run `mcporter call figlens.tree file=/absolute/path/design.fig topFrames=true` to list the screens.

## Verification

Step 3 lists tools such as `tree`, `find`, `inspect`, `bundle` and `workflow`.

## Recovery

If `mcporter list figlens` fails, run `mise x github:runkids/figlens -- figlens mcp --help`. That command shows whether mise can resolve the tool.

[Capability overview](README.md)
