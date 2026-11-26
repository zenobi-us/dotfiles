# Design source metadata

The web-design skill owns this catalog family. `assets/sources.json` is the bundled catalog. `scripts/source-metadata.ts` owns exact identity detection, content validation, historical reading, selection, and pure conversion.

## Inventory

| Boundary | Direction | Definition and validator | Reading and conversion |
| --- | --- | --- | --- |
| Source catalog | Input; current conversion output | This definition; `validateCatalog` and `readCatalog` | Numeric v1 and string v2; explicit shared upgrade only |
| `contracts.json` | Declaration | Shared built-in `skill-contract-manifest/v1`; shared validator | Shared manifest reader |
| Design Markdown, task guidance, CLI display text | Human guidance or opaque asset bytes | Not independent structured records | No injected identity or conversion |

## Exact identities

| Declared contract | Wire identity | Support |
| --- | --- | --- |
| `design-source-metadata/v1` | JSON number `schemaVersion: 1` | Known historical input only |
| `design-source-metadata/v2` | String `schemaVersion: "design-source-metadata/v2"` | Current input and explicit conversion output |

The historical identifier names the existing numeric format. The historical wire format does not accept the string `design-source-metadata/v1`. There is no supported unversioned format. Reject unknown numeric values, unknown strings, null, malformed identifiers, duplicate object keys, and any top-level `schema` field, including mixed identities. Rejection precedes interpretation or conversion. `identify` returns null only when the identifier is absent; `detectLegacy` returns no matches.

## Content and meaning

Both formats contain a JSON object with `capturedAt` and a nonempty ordered `sources` array. `capturedAt` is a valid UTC ISO timestamp with milliseconds. Each source contains:

- `style`: `report-dashboard`, `widget-grid-dashboard`, or `project-info`.
- `asset`: an installed `styles/<style>/<UPPERCASE-OR-HYPHEN-NAME>.md` path relative to the skill's `assets` directory.
- `source`: an object with nonempty `repository`, `path`, and `localPath` strings.
- `sha256`: 64 lowercase hexadecimal digits for the bundled asset bytes.

Each `(style, asset)` pair is unique. Array order is meaningful and stays unchanged. Unknown authored properties remain allowed at every object level. Preserve their bytes during conversion, including number lexemes that JSON cannot round-trip exactly.

`source.repository`, `source.path`, and `source.localPath` are provenance and refresh metadata only. Runtime reads always use the installed bundled copy. A caller-selected catalog changes metadata input, not the bundled asset root. Resolve that root from the owning module, independently of cwd. Reject asset symlinks that resolve outside that root.

`readCatalog` rejects malformed UTF-8 bytes before JSON parsing, without normalization or implicit BOM removal. Valid Unicode, including an intentionally encoded U+FFFD, remains supported. It validates structure and verifies every referenced asset's SHA-256. `selectSource` selects exactly one `(style, asset)` pair and returns that entry, its bundled path, and verified text. Equal hashes or text never merge styles, companions, or provenance. Integrity failures stop consumption without repair or writes.

## Commands

Resolve `WEB_DESIGN_ROOT` to the installed directory containing `SKILL.md`. All entrypoint paths below are skill-relative. Invoke absolute entrypoints from any cwd. The mise shebang selects Bun.

```sh
"$WEB_DESIGN_ROOT/scripts/sources.ts" validate
"$WEB_DESIGN_ROOT/scripts/sources.ts" validate /absolute/historical-sources.json
"$WEB_DESIGN_ROOT/scripts/sources.ts" select project-info styles/project-info/DESIGN.md
"$WEB_DESIGN_ROOT/scripts/sources.ts" select widget-grid-dashboard styles/widget-grid-dashboard/UI-FOUNDATION.md
```

Validation prints the catalog identity, capture time, and ordered associations. Selection prints provenance, the verified bundled path, and selected text. These are human-facing displays, not persistent result records. Neither command writes or upgrades. For deliberate conversion, use [the declared upgrade procedure](source-metadata-upgrade.md).


## Native regression check

Run `"$WEB_DESIGN_ROOT/tests/source-metadata-smoke.ts"` from any cwd. It exercises public manifest resolution, both readers, malformed catalog bytes at validate/select boundaries, valid Unicode provenance, style/provenance selection, shared single and bulk conversion, byte-preserving refusals, and checksum failure with isolated fixtures. It removes only its temporary directory. It needs the adjacent installed skill-contracts owner and the mise/Bun runtime. It does not use `bun test` or change dependencies.

