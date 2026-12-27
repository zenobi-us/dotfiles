# Layout

Read this before you write an ingested source or authored note. Each file-backed
record can use a different store.

## Typed path rule

Resolve the record kind with `shared-context resolve <kind> ... --json`. Use its
`path` for file access and `ref` for cross-store links. Never join paths under
the alignment root or select a store from `mode`.

| Record | Command | Result |
|---|---|---|
| Alignment | `resolve alignment` | Alignment store root |
| Ticket | Ticket skill; local Markdown uses `resolve ticket --id <ID>` | External ticket reference or local file |
| Initiative | `resolve initiative --id <ID>` | Configured initiative directory |
| Workflow | `resolve workflow --id <ID>` | Configured workflow directory |
| Evidence | `resolve evidence --workflow <ID> --run <RUN>` | Configured evidence directory |
| Ticket source | `resolve source --ticket <ID> --source <SOURCE>` | Configured source directory |
| Library source | `resolve source --library --source <SOURCE>` | Configured source directory |
| ADR | `resolve adr --id <ID>` | Unique matching file in the alignment store, or the proposed file path |

The resolver prints a location and does not create it or prove that the workflow exists. For recovery, inspect existing events at the resolved location; do not initialize or migrate storage. Workflow evidence and phase receipts are different records: resolve evidence separately, and let the worktree skill validate progress and recovery. Create the resolved directory,
or its parent for a file path, only when the operation writes there. IDs cannot
contain a slash or `..`. A source request must select exactly one of `--ticket`
and `--library`.

`<SOURCE>` starts with a lowercase letter and contains only lowercase letters,
numbers, and dashes: `confluence`, `jira`, `web`, `document`, `library-docs`,
or `local`. It must not contain slashes, dots, underscores, or uppercase letters.
Use an existing source name before you add one.

## Filename rule

One source, one file. Pick the name with the first rule that applies.

| Condition | Filename | Example |
|---|---|---|
| The source has a native id | `<id>.md` | `4280287398.md`, `RWR-16627.md` |
| The source is a file on disk | kebab-case of the filename stem | `superstream-spec.pdf` → `superstream-spec.md` |
| Neither | kebab-case slug of the title | `rfc-2119.md` |

A file on disk uses its filename, not its title. The Markdown then sits beside the
original binary under the same stem.

You **MUST NOT** write `4280287398-2.md`, `-copy`, or a date suffix. A second copy
of one source is a defect.

## Frontmatter contract

Every ingested Markdown file **MUST** open with these seven fields, in this order:

```yaml
---
schemaVersion: "shared-context-source/v1"
source: "confluence"
id: "4280287398"
title: "Leave Management - Phase 1 - Leave screen"
url: "https://reckon.atlassian.net/wiki/pages/viewpage.action?pageId=4280287398"
fetched_at: "2026-09-14T04:10:06.000Z"
linked_from: ["RWR-16627"]
---
```

- `schemaVersion` — `shared-context-source/v1` for a new or refreshed owned source copy.
- `source` — the source directory name.
- `id` — the native identifier. Use the filename stem when there is none.
- `title` — the title the source itself reports. Trust the fetch over an older
  copy.
- `url` — the canonical remote address. For a file taken from disk, the absolute
  path it came from. That path records provenance and may not exist on another
  machine, so add `local_copy` naming the copy inside the store.
- `fetched_at` — UTC, ISO 8601.
- `linked_from` — work keys that reference this file. `[]` for a `library/` file.

Add source-specific fields after those seven: `space`, `version`, `parent_id`,
`status`, `assignee`, `updated`, `sha256`, `converter`, `page_count`, `local_copy`.

Historical unversioned source copies remain readable without writes. Externally owned explicit formats remain opaque; do not stamp or convert them during indexing.

`page_id` is a legacy alias for `id`, and older files use other shapes. A refresh
is a rewrite: bring the frontmatter to this contract in the same write. Do not open
an older file only to reformat it.

## Authored-content guard

Some files at ingest paths hold hand-written analysis, not a fetched body. They
look like ingests and are not.

Before you overwrite, read the target. **STOP and ask the user** when any of these
is true:

- The body is analysis about the source rather than the source's own content.
- The frontmatter `id` or `url` does not match the source you are fetching.
- The file holds headings the source does not have, such as "Why this page matters".

Losing that work is worse than a stale copy. Ask.

A file can hold both a fetched body and authored analysis. There is no automatic
merge. Offer the user this split and wait for an answer:

- Move the analysis to a sibling `<id>-notes.md` with its own frontmatter.
- Refresh `<id>.md` from the source.
- Link the two with `linked_from`.

## Refresh rule

1. Check whether the target file exists. If it does not, write it.
2. Apply the authored-content guard.
3. Compare the existing copy against the fetch, using the comparator for the source:

   | Source | Comparator |
   |---|---|
   | Confluence | `version` |
   | Jira | `updated` |
   | Document, local file | `sha256` of the original |
   | Web page | the body text |

4. If the values match, skip the write and report the skip.
5. If they differ, overwrite the whole file and set a new `fetched_at`.

Most fetch tools return the body and the metadata together. Comparing after the
fetch is normal. The comparison decides whether to write, not whether to fetch.

## Index rule

After you add or remove a file in a source directory, rebuild its index:

```bash
shared-context index "<source directory>"
```

The command reads every sibling `.md` file's frontmatter and writes the list
between these markers:

```
<!-- shared-context:index start -->
<!-- shared-context:index end -->
```

Text outside the markers is kept. An `index.md` with no markers is treated as
hand-written and the command refuses to touch it.

Adding the markers to a hand-written `index.md` is itself an edit to someone's
work. Ask before you do it. Then run the command again. Use `--force` only when the
user agrees to lose the existing file.

Do not hand-write the list inside the markers. Hand-written indexes drifted into
three different shapes in this store.

## Binary assets

Keep a source binary beside the Markdown that describes it.

- Put a screenshot used as ticket source material under the ticket's `local`
  source directory.
- Put workflow test screenshots under
  `workflows/<ticket>/artifacts/evidence/<run-id>/screenshots/`. The worktree
  skill owns that path.
- Keep a converted document beside its Markdown, for example
  `sources/library/document/superstream-spec.pdf` next to
  `superstream-spec.md`.
Copy the original into the store. Do not move it. The user's own copy stays where
it is.

Record the original in the Markdown frontmatter with `sha256`, `converter`, and
`local_copy`. Binary files carry no frontmatter, so `index` ignores them.


## Configurable record layout

Storage routes select **which store** holds each record. Layout selects the relative
directory **inside that selected store**. Neither setting changes the other.

Optionally add `docs/agents/context-layout.toml` under the active alignment root:

```toml
schemaVersion = "shared-context-layout/v2"

[paths]
tracker = "docs/tracker"
sources = "docs/sources"
```

Without this file, the bases remain `tracker` and `sources`. Only `tracker` and
`sources` can be overridden. Paths must be non-empty relative directories without
absolute paths, traversal, or symlink escapes. Invalid configuration fails; it
never silently falls back to default paths.

For a local Markdown tracker, `issue-root` and `initiative-root` in
`docs/agents/issue-tracker.md` frontmatter take precedence for ticket and initiative
collections. Each is relative to its own routed store, not the alignment root.
Absent fields default to `<tracker>/tickets` and `<tracker>/initiatives`. The
tracker collection itself still uses the configured tracker base. Workflows,
evidence, and ADR layouts do not change.

Use these collection selectors instead of rebuilding directory names:

```text
resolve tracker --json
resolve tickets --json
resolve initiatives --json
resolve sources --json
```

Each result has the same adapter, store, root, path, ref, and publication fields
as a singular record. `root` is the selected store; `path` is the exact collection
directory. `path tracker` remains available. Local ticket collections are not
available when an external tracker owns tickets.

`migrate tickets`, `migrate initiatives`, and `migrate sources` copy the configured
collection paths. Alignment migration carries the layout and tracker configuration
with the other alignment records. Initialization carries these two configuration
files into a newly selected shared alignment root without overwriting existing
files. Resolve again after changing routes or configuration.


## Worktree configuration

`resolve worktree-config --json` returns `docs/agents/worktree.toml` in the alignment store.
The fixed location does not use the tracker layout or another storage route.
Repository storage returns `ref: docs/agents/worktree.toml` and `publication: repository`.
Shared storage returns `ref: shared://docs/agents/worktree.toml` and `publication: push-if-remote`.

The policy is optional. Resolution returns its location even when the file or store directory is absent.
Resolution creates no files or directories. Escaping and dangling symlinks fail instead of reporting an absent policy.
Shared-context does not parse policy content.

Pass the intended checkout explicitly to `resolveSharedContext(exec, checkout, sharedBase)` before a prepared launch.
Retain that context for `resolveContextRecord(context, { kind: "worktree-config" })`.
The execution directory does not replace the selected checkout.

## Idea-owned explorations

Resolve an idea's exploration collection with `resolve explorations --idea <idea-id> --json`. Resolve one record with `resolve exploration --idea <idea-id> --id <record-id> --json`. Both use the initiative store and publication rule. Collection paths are `<layout.tracker>/explorations/<idea-id>`; record paths append `<record-id>.md`. Keep these targets separate from idea files and executable tickets. Shared-context validates location safety; the tracker validates exploration content and ownership.
