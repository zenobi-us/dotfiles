# Faction record boundaries

## Ownership and consumers

The fallback facet remains one Markdown file in `world/factions/`. Repository narrative-domain guidance can select another path or metadata owner. Do not convert those external formats through this adapter.

Faction design consumes identity, name, draft status, canon label, era, resources, relationships, goals, and source notes. World-builder links the faction rather than duplicating it. Character-designer links members and leaders. Continuity-keeper reads identity, chronology, directed and time-bound relationships, public/private relationships, source claims, and metadata. Narrative-session-recorder updates linked factions only after approved session changes. None requires JSON agendas, numbered prose sections, or a common shared facet schema.

The owner validates only fallback frontmatter: stable `faction.<slug>` ID, `kind: faction`, and nonblank name, status, canon, era. Status and canon labels remain project terms, not closed enumerations. `status` is editorial state; social status belongs to representatives. Public/private agendas, representative goals, internal interests, resources, relationships, and source locators can remain YAML extensions or prose. No new structure is imposed on those fields. Preserve direction, time conditions, benefits, costs, secrecy, and attribution when you author changes.

## Compatibility

- `faction-record/v1` describes only the existing unversioned fallback metadata example. It is accepted, never produced. It requires no explicit identity field.
- `faction-record/v2` is produced and accepted. It requires `schemaVersion: faction-record/v2` in frontmatter.
- The only declared upgrade inserts that identity line. It preserves all original bytes, BOM, newline style, comments, extension metadata, authored numbers, body, resources, agendas, relationships, and source references.
- Unknown or malformed explicit identities never fall back to legacy. Reserved root fields `schema`, `schema_version`, `contract`, and `contractVersion` are rejected even beside a supported identity. Nested extension fields remain opaque.
- Reject duplicate YAML keys, aliases, incomplete metadata, non-UTF-8 bytes, and incompatible local templates. Read-only access never mutates. No other historical format or upgrade path is claimed.

Schemas in this directory define the parsed validation envelope, not a JSON replacement for the Markdown facet. The reader returns exact YAML instead of decoded metadata, because JSON would round large authored integers and lose signed zero. The validated source `contract` is separate from opaque metadata; metadata fields cannot override it. Ordinary prose, this guidance, and opaque assets need no independent identifiers. Canon source records remain owned by canon-steward; do not redefine them here.

## Owning commands

Resolve `SKILL_ROOT` to the installed faction-designer directory. Authorise the change before you invoke a writer.

```sh
"$SKILL_ROOT/scripts/router.ts" read path/to/faction.md
"$SKILL_ROOT/scripts/router.ts" create "$SKILL_ROOT/examples/current.md" path/to/new-faction.md
"$SKILL_ROOT/scripts/router.ts" append-note path/to/faction.md "$SKILL_ROOT/examples/append-note.json"
"$SKILL_ROOT/scripts/router.ts" upgrade path/to/faction.md
```

Create validates a current draft and writes its exact bytes to a new destination. It never overwrites an existing facet. Search existing IDs, names, and aliases before creation; this command does not select the repository's identity or invent missing relationships.

Append-note accepts a JSON object with only a nonblank `note` string. The string must contain well-formed Unicode. Unpaired UTF-16 surrogates are rejected before persistence, including historical identity insertion. Valid surrogate pairs and other legitimate text remain exact; the command does not normalise or replace text. It safely upgrades a supported mutable historical record before it appends the approved text. It changes no existing metadata or prose. Use the owning repository workflow for changes to existing facts; this command grants no authority to change canon, relationships, or sources.

Explicit upgrade changes only the declared identity line. A current record stays byte-identical. The shared skill-contracts `bulk-upgrade` command can use `--owner file:scripts/owner.ts` and an explicit selected-path list. Partial results retain each item's real outcome.

Writers reject `immutable: true`, event/receipt/artifact/snapshot/evidence directories, symlinks, hard links, malformed UTF-8, and unsafe conversions. Canonical ancestor checks prevent directory aliases from bypassing immutable storage. Refusal leaves original bytes unchanged. Historical evidence stays read-only.

## Examples

[Current fallback](../examples/current.md) and [historical fallback](../examples/historical.md) contain agendas, resources, a directed relationship with a time condition, a representative's social status, source notes, and exact numeric extension metadata. They are isolated authored examples, not licensed canon or invented historical wire formats.

