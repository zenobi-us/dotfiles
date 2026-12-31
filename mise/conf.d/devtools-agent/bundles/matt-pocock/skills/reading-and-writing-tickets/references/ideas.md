# Idea operations

Ideas are non-executable records. Use these operations before the ticket and initiative playbooks. No ticket tracker definition is required. Existing resolver configuration controls storage; no operation initializes or migrates it.

Resolve `TRACKER_SKILL_ROOT` to the absolute installed `reading-and-writing-tickets` directory. Run its `scripts/records.ts` from the repository. Pass the session's absolute repository path. Optional `--shared-context-base` selects an isolated shared-context base for tests.

```sh
"$TRACKER_SKILL_ROOT/scripts/records.ts" create --repository "$REPOSITORY" --idea "$ID" --request /absolute/idea.json
"$TRACKER_SKILL_ROOT/scripts/records.ts" read --repository "$REPOSITORY" --idea "$ID"
"$TRACKER_SKILL_ROOT/scripts/records.ts" list --repository "$REPOSITORY" --ideas
"$TRACKER_SKILL_ROOT/scripts/records.ts" check --repository "$REPOSITORY" --idea "$ID"
"$TRACKER_SKILL_ROOT/scripts/records.ts" update --repository "$REPOSITORY" --idea "$ID" --request /absolute/update.json
```

Create input is a `tracker-idea/v1` frontmatter object. The authoritative [idea schema](contracts/idea-v1.json) and canonical `validateRecord(..., "idea")` validator govern it. Supply `schemaVersion`, `id`, `title`, `original`, `expansion`, `concepts`, `suggestions`, and `relationships`. The writer fills `repository` from the canonical origin and defaults `status` to `open`. Supplied values must match that identity and state.

Each concept has `id` and `text`. Suggestions are strings. Each relationship has `kind` (`initiative` or `ticket`), `name`, and an optional canonical `ref`. Unknown relationships retain their names without invented references. Multiple associations are allowed. Associations never establish coverage. No ticket execution fields, claims, receipts, or conversion coverage are accepted.

Records live in `<resolved tracker directory>/ideas/<id>.md`, in the resolved initiative store. Resolve `ideas` or `idea --id <id>` through the public shared-context CLI for a typed collection or record target. This works with repository, shared, mixed, and external-ticket routes. Existing six-table route configuration remains unchanged.

Results use `tracker-result/v2` with `ideas` entries containing `id`, `ref`, `path`, `record`, `sha256`, and `source`. List returns the selected status in stable filename order and defaults to open. Read and list validate records and never rewrite them. New records use exclusive creation. Errors preserve an existing record.

Update input is an operation request: `{"approved":true,"expected_sha256":"<read sha256>","fields":{"title":"Corrected title"}}`. It has no independent persisted schema. Require the user's approval and the current read hash. Update permits title, expansion, concepts, suggestions, relationships, and open/archive status. Wording and order changes retain the complete set of concept IDs and unknown concept metadata. Identity, original text, unknown authored metadata, comments, and body remain intact. Completion belongs to later conversion work. A stale hash, unknown field, changed concept identity, or invalid schema rejects the write.

Relationship updates use `fields.relationships` as an operations object, not a replacement array. Use `add` for new relationship objects, `update` for corrections, and `remove` for explicit removal. Each operation is a list. For updates, supply `{"match":{"kind":"ticket","ref":"tracker/tickets/example.md"},"fields":{"name":"Corrected name"}}`. For unresolved relationships, match the saved `kind` and `name` instead of `ref`. A selector must match exactly one saved relationship. Updates merge known fields (`kind`, `name`, `ref`) and retain unknown authored metadata. Omitted relationships remain unchanged. Removal takes selectors, for example `{"remove":[{"kind":"initiative","name":"Unresolved name"}]}`. Unknown or ambiguous selectors, repeated selections, and replacement arrays reject the complete request before writing.

Use `--deliver` or `--delivery-context` only at a caller's requested result boundary. Intermediate reads do not consume an inherited handoff. Publish a shared record with a usable Git remote through shared-context's publication playbook. A non-Git shared store remains local.

## Research and exploration

For research selections, immutable exploration records, and supporting concept links, read [Exploration operations](explorations.md). These operations do not require scope-change approval and cannot resolve clarification, grilling, coverage, or conversion.

## Approved concept scope changes

Wording and order corrections still use `fields.concepts` and retain all current identities. To add or remove scope explicitly, use `fields.concept_changes`, for example `{"add":[{"id":"search","text":"Search notes"}],"remove":["obsolete"]}`. This requires `approved: true` and the current idea hash. Do not combine it with `fields.concepts`. Additions accept only new `id` and `text`; they cannot import confirmation or coverage. Retained concepts and authored comments stay intact. Removal is explicit. The original sentence remains immutable. Exploration suggestions alone grant no update authority.

Confirmed wording changes use [Correction operations](corrections.md), not a bare approved update. Their persisted proposal and new current user answer establish the scoped meaning and coverage decision. Accuracy corrections preserve valid confirmations only when both meaning and coverage remain unchanged. Changed meaning or questioned coverage receives a new revision and reopens only affected CLARIFIED links. Confirmed display-order and explicit add/remove updates require the additional current checklist confirmation described there. Unconfirmed initial corrections keep the existing approved-update contract. Read [Grilling operations](grilling.md) for the shared current-meaning check.

For conversion proposals, explicit user confirmation, destination proof, counts, and authoritative completion, read [Coverage operations](coverage.md). Public list defaults to open ideas; use `--status done`, `archived`, or `all` explicitly. Readers preserve existing concept coverage metadata. Capture cannot create coverage, and these update operations cannot add or replace it. Grilling only checks its own prerequisite; the coverage owner provides conversion and coverage writes.
