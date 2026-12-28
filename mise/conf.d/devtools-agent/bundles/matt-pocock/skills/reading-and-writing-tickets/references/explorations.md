# Exploration operations

Explorations belong to ideas, not executable tickets. The tracker owns validation and supporting-link mutation. Shared-context owns typed location resolution. Research uses this interface; later grilling can reuse its storage without gaining decision-resolution authority.

Resolve `TRACKER_SKILL_ROOT` to the absolute installed `reading-and-writing-tickets` directory. Run its `scripts/records.ts` from the selected repository with an absolute `--repository`. Optional `--shared-context-base` selects an isolated shared store. No command initializes or migrates storage.

| Operation | Request | Result |
| --- | --- | --- |
| `exploration prepare` | `idea_ref`, optional `concept_ids`, optional `expected_sha256` | Fresh versioned selection; no write |
| `exploration persist` | Complete exploration record | Exclusive persisted record and publication requirement |
| `exploration read` | `idea_ref`, `id` | Validated saved record and hash; no write |
| `exploration attach` | `idea_ref`, `id`, `expected_sha256` | Supporting links or an accurate partial outcome |

Pass every request with `--request /absolute/request.json`. Results use `tracker-result/v2`. They add `selection` or `exploration`, `persisted`, and `attached`. `exploration` contains `id`, `ref`, `path`, `sha256`, and `record`. `ok: false, persisted: true, attached: false` means the saved record remains available but attachment failed. CLI exit status is nonzero. Delivery uses the existing optional tracker handoff flags. Intermediate operations never consume an inherited final handoff.

## Example

Prepare `{ "idea_ref": "tracker/ideas/example.md", "concept_ids": ["retention"] }`. Omit `concept_ids` for the whole idea. Empty, duplicate, missing, or non-string IDs fail. The canonical reference must resolve exactly in this repository and selected store.

```sh
"$TRACKER_SKILL_ROOT/scripts/records.ts" exploration prepare --repository "$REPOSITORY" --request /absolute/selection-request.json
```

Copy the returned selection into a new record:

```json
{
  "schemaVersion": "tracker-exploration/v1",
  "id": "retention-research",
  "kind": "research",
  "title": "Retention findings",
  "selection": "Replace this example string with the returned selection object",
  "status": "completed",
  "findings": [{"concept_id": "retention", "summary": "State the finding supported by the source.", "citations": [{"title": "Primary source title", "url": "https://example.org/official-specification"}]}],
  "questions": [{"concept_id": "retention", "question": "Which retention period does the user require?"}]
}
```

This example is not a runnable record until the exact selection and real primary-source findings replace the example values. Persist it, read it, then attach with its saved hash.

## Contracts and authority

| Boundary | Owner and definition | Validator | Compatibility and upgrade policy |
| --- | --- | --- | --- |
| `tracker-exploration-selection/v1` | Tracker, `contracts/exploration-selection-v1.json` | Exploration prepare and current-selection validation | v1 only; no implicit conversion |
| `tracker-exploration/v1` | Tracker, `contracts/exploration-v1.json` | Exploration persist/read | v1 only; unknown versions fail without rewriting |
| Supporting links | Tracker, this section | Exploration attach | Additive supporting links only; retain existing links and metadata |
| `tracker-result/v2` | Existing tracker result contract | Existing result validator and delivery | Existing readers unchanged |
| `shared-context-resolution/v1` | Shared-context, its layout and contracts references | Typed resolver | Existing route/layout contracts unchanged |
| Source citations | HTTPS URLs and source-owned content | URL checks and research source inspection | External format; no injected source identity |
| Skill guidance and findings prose | Human/agent text | Playbook execution and review | No separate record version |

Selection records contain canonical repository identity, idea ID/ref/hash, scope, and stable concept IDs with current text. Persist and attach compare the complete idea hash. A changed wording, order, concept set, metadata, or checked state requires a new selection. Read does not require the saved snapshot to remain current, but it validates the record's owner and filename.

Each completed record accounts for every selected concept with findings or questions. Findings require citations. Questions and findings outside the selection fail. Failed records require `failure_reason`. Records use exclusive creation and have no update operation. A new attempt uses a new ID. The `kind` can be research or grilling, but only completed research can attach supporting links. A record's completed status never establishes concept grilling completion.

Attachment adds `evidence_links` beneath relevant concept objects. Each new entry has `label` (CITATION or NEEDS CLARIFICATION), `ref` (the separately resolved exploration reference), and `exploration_id`. It adds no summaries. Existing links, unknown metadata, comments, authored body, original sentence, concept text/order, checkboxes, scope, coverage, and statuses remain intact. It cannot remove links, emit CLARIFIED, or resolve decisions. User approval remains necessary for scope changes through the appropriate later operation.

Locks coordinate public idea writers. Current hashes detect edits from other tools before replacement. A missing or failed record never gains a supporting link. If attachment fails, the result names the persisted record and preserves it. If publication fails later, report that boundary without repeating persistence. Apply the resolved store's publication rules separately.

## Confirmed grilling

For new immutable interviews, explicit user confirmation, current-meaning checks, and clarification resolution, read [Grilling operations](grilling.md). The v1 rules above remain unchanged. The shared interface also accepts `tracker-exploration/v2` for new grilling snapshots. `exploration resolve` is separate from research-only `attach`; `exploration status` reads the current grilling prerequisite without starting conversion.
