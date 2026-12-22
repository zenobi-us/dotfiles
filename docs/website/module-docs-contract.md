# Module `docs.json` input

`website-module-docs/v1` names the website's input contract for `mise/conf.d/<module>/docs.json`. It is not a field in the file. Keep existing files unversioned. The strict schema rejects extra fields, including `schema` and `schemaVersion`. There is no upgrade or write on read.

[The website declaration](contracts.json) points directly to [the reader and its schema](src/lib/module-files.ts). `moduleManifestSchema` checks the JSON shape; `moduleFiles` also checks the module tree and link destinations.

## What the reader accepts

- Supply `title`, `description`, and a nonempty `items` array. Use nonblank text for titles and descriptions.
- Give each item a unique module-local `id`, `title`, `description`, `kind`, and nonempty `sources` array. Module names and item IDs use lowercase letters and digits, with single hyphens between groups. `kind` is one of `tool`, `command`, `extension`, `plugin`, `integration`, `configuration`, or `bundle`.
- For a local item, set both `readme` and `howto` to existing `README.md` and `HOWTO.md` files. For a linked item, set only `href` instead of those two fields. Link to an existing bundle or a local item page, not another linked item.
- Keep a `README.md` in the module root. Use existing module-relative paths for sources and documents. `moduleFile` checks containment, including symlink targets, and rejects credential paths.

## Who reads and writes the file

Module authors write `docs.json`. The website reads it; it does not generate it. `vite.config.ts` uses `moduleFiles` for static routes. [The module collections](src/lib/module-collections.ts) use the same reader and schema for discovery and summaries. Each local item needs its own document paths. The collection rejects a path shared with the module overview or another item. Markdown page frontmatter and generated `{html, source}` page files are separate formats.

`website-documentation` gives authors guidance. It does not implement a manifest reader or writer. No installed skill needs a copy of the website's definition or a new input or output declaration for this format.

## Reproduce the coverage check

From the repository root, use the website's locked dependencies and the public `skill-contracts` command. The command resolves the definition; the test runs the actual reader.

```sh
set -eu
bun install --filter @zenobis/agent-bundle-agent-core --frozen-lockfile --ignore-scripts
(cd docs/website && bun install --frozen-lockfile --ignore-scripts)
cli=mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/scripts/router.ts
module=mise/conf.d/assets-fonts/docs.json
before=$(sha256sum "$module")
"$cli" resolve --skill "$PWD/docs/website" --contract website-module-docs/v1
bun test docs/website/src/lib/module-files.test.ts -t 'authored module contract'
test "$before" = "$(sha256sum "$module")"
```

Expect `reference: file:src/lib/module-files.ts` in the JSON result. The test reads a copy of the `assets-fonts` module, then adds an unsupported field to that copy. It checks the accepted items, the rejection, and the exact file bytes after both reads.

