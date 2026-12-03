# Story record operations

## Boundaries and ownership

| Boundary | Produced | Accepted | Owner and validation | Update policy |
|---|---|---|---|---|
| Type-based story frontmatter | Explicit narrative-facet/v1 | Explicit and unversioned narrative-facet/v1 | narrative-repo-setup definition; story reader also requires type story and story-prefixed ID | Create current records; append authorised notes to explicit current records |
| Five-field fallback frontmatter | No | Unversioned story-record/v1 | story-architect references/story-record-v1.schema.json and scripts/records.ts | Read-only; no upgrade |
| Causal arc, choices, chronology, links, scene prose | Authored Markdown | Authored Markdown | Story Contract and human/agent review | Preserve existing body bytes during additive operations |
| Local templates and other owners' facets | No | No automatic interpretation | Repository or specialist owner | Use that owner; do not relabel |

The fallback comes from Story Storage at source commit `32f03b1de98d9a5de018ab21106e22fbc6395c65`. It requires title, status, pov, time, and location. It has no explicit schemaVersion, ID, type, or kind. The historical example reproduces its exact documented metadata. Common unversioned metadata comes from the existing narrative workspace guidance. These are historical readers, not invented version conversions.

The public manifest accepts inputs independently from produced outputs. Both declarations resolve through skill-contracts. No upgrade edges exist. Adding ID, canon, era, or converting idea to draft requires authored decisions. Unknown explicit identity, alternate reserved identity fields, duplicate YAML keys, and malformed metadata stop interpretation without fallback.

Readers return authoritative contract attribution outside metadataYaml. The exact YAML and body preserve unknown metadata, unsafe integers, signed zero, comments, BOM/CRLF source bytes, decisions, chronology, and references. Read-only commands never persist or convert content. Narrative workspace reopen consumes common story metadata without a competing story definition. It does not consume the older fallback.

## Commands

Resolve the directory containing this SKILL.md as `STORY_ARCHITECT_ROOT`. Paths to scripts are relative to that installed directory, not the caller repository. Run from any directory. Resolve target paths from the repository's narrative-domain guidance first.

```sh
"$STORY_ARCHITECT_ROOT/scripts/router.ts" read /workspace/stories/dry-run.md
"$STORY_ARCHITECT_ROOT/scripts/router.ts" create /drafts/dry-run.md /workspace/stories/dry-run.md
"$STORY_ARCHITECT_ROOT/scripts/router.ts" append-note /workspace/stories/dry-run.md /requests/note.json
"$STORY_ARCHITECT_ROOT/scripts/router.ts" upgrade /workspace/stories/dry-run.md
```

Create validates a complete explicit current draft and copies its exact bytes to a new file. It never overwrites. Use examples/current.md for common metadata and retain the repository's authored template headings. Review duplicates and dependencies before creation.

Append-note accepts only `{"note":"Authorised development note"}`. The note must contain nonblank, well-formed Unicode. It appends without replacing any existing metadata, causal decision, date, chronology, reference, or narrative text. Preserve existing conclusions unless the user explicitly authorises a conflicting creative revision; such revisions require review through the full story process, not automatic conversion.

The shared safe writer resolves the complete manifest before mutation and validates the resulting story before atomic persistence. Immutable flags, receipt/evidence paths, symlinks, hard links, malformed UTF-8, and unknown contracts refuse writes. Validate linked facets and timeline changes through their owners separately; this command does not claim a multi-file transaction.

Upgrade is an explicit preflight: current records remain byte-identical and no-op. Historical fallback conversion fails. Unversioned common records remain readable but append-note refuses them because no identity conversion is declared. No bulk conversion is supported. Ordinary prose remains outside these commands.

## Examples and checks

- **Current story:** examples/current.md uses the shared common definition and includes an authored causal arc.
- **Historical fallback:** examples/historical.md reproduces the original five-field storage example without adding identity fields.
- **Historical common:** remove only schemaVersion from a common example to exercise the workspace's supported unversioned structural reader. This does not simulate an older version.

Resolve declarations with the installed skill-contracts router `validate --skill "$STORY_ARCHITECT_ROOT"` and `resolve --skill "$STORY_ARCHITECT_ROOT" --contract narrative-facet/v1` (also story-record/v1). Exercise actual create, read, append-note, and workspace reopen commands on isolated fixtures. Compare persisted content and refused-write bytes. The storage validator does not prove narrative quality, link existence, canon truth, or duplicate-free workspace identity; check these through the story process and workspace consumer.

