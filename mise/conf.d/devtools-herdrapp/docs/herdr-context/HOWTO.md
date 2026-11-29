# Inspect the query helper

For Dotfiles users. Updated 2026-11-27.

## Result

Run target-side shared-context queries through a JSON protocol.

## Prerequisites

Bun, the linked herdr-context executable, and a GNU/Linux Core target.

## Steps

1. Run `herdr-context --help`.
2. Review the documented request envelope and your absolute repository path.
3. Use only a read operation supported by the help and protocol source; keep job UUIDs scoped to their owner.

## Verification

Help returns a protocol-1 envelope with ok=true. Query failures return an error envelope and a nonzero exit.

## Recovery

Inspect the envelope error instead of retrying mutations. The helper bundles the canonical skill validators. If the installed inspector accepts receipts but the panel reports `Unsupported worktree-receipt contract identifier`, rebuild the helper with `bun run build` from `mise/conf.d/devtools-herdrapp`. Reload the panel through a layout round-trip. Preserve the receipts and do not edit the generated helper.

[Capability overview](README.md)
