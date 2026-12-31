# Coverage operations

The tracker owns current-meaning coverage for both initiative and executable-ticket destinations. Conversion does not mean implementation. Use only an explicit `/to-spec` or `/to-tickets` user invocation. The to-tickets playbook owns breakdown interaction; this interface owns its complete pre-write transaction.

Resolve `TRACKER_SKILL_ROOT` to the installed reading-and-writing-tickets directory. From the target repository, invoke its absolute `scripts/records.ts` with absolute `--repository` and `--request` paths. Optional `--shared-context-base` selects an isolated store. Intermediate commands do not consume a parent handoff.

| Operation | Request | Effect |
| --- | --- | --- |
| `coverage status` | `idea_ref` | Current authoritative coverage, counts, status; no write |
| `coverage write` | `idea_ref`, `expected_sha256`, `invocation`, `destination` for to-spec or `breakdown` for to-tickets | Repeat all-concept grilling/clarification gate, then normal destination create/update |
| `coverage propose` | Common fields plus `mappings` | Save a current-meaning mapping to validated, published destination bytes |
| `coverage confirm` | Common fields plus `proposal_id`, `confirmation` | Confirm the exact persisted proposal with one actual user response |
| `destination read` | `kind`, `id` | Normal schema and complete membership validation; canonical proof and publication |
| `destination create` | `kind`, `id`, `record`, `body` | Create a normal current-schema destination without overwriting |
| `destination batch` | `destinations` | Validate the complete create/update graph and coordinated existing-initiative membership before any write |
| `destination update` | `kind`, `id`, `expected_sha256`, `sections`, optional ticket `planning` | Update only named specification sections; preserve metadata, discussion, and children |

Common conversion fields are `idea_ref`, current `expected_sha256`, and `invocation` equal to the actual explicit command. A write destination adds `operation: "create"` or `"update"` to its normal destination request. `/to-spec` writes initiatives only. Ordinary destination operations have no idea gates. For `/to-tickets`, supply `breakdown: {destinations, confirmation}`. The complete disclosed breakdown requires its own actual user approval with `{approved: true, question, answer: {text, source}}`, separate from coverage confirmation. Every destination is a ticket create/update. The owner validates all candidates together before any write. Ordinary `destination batch` uses the same transaction without idea gates. Ticket create permits an optional existing initiative parent. Ticket update permits approved `planning` changes to `parent`, `sequence`, and `blocked_by`; it preserves work status and identity. The owner coordinates parent fields and initiative links through the normal membership validators. Existing hierarchy changes require separate reparenting authority, not conversion. Missing parents never cause initiative creation. Duplicate destinations, ambiguous or missing blockers, self-edges, cycles, and inconsistent membership reject the complete plan. Sequence never creates an edge. Legacy destination updates require the normal owner upgrade, not implicit spec-ticket migration.

A mapping is `{concept_id, explanation, destinations: [{kind, id, ref}]}`. References must match normal discovery. Proposed mappings can cover a subset, but every current concept must pass grilling and clarification checks before any conversion write. The saved proposal receives an ID, an exact approval question containing that ID and its complete mappings, current meaning hashes, exact destination hashes, and a requirement-content hash that excludes only destination `work_status`. An ordinary relationship establishes none of these.

New `tracker-coverage/v3` confirmations use `{approved: true, question, answer: {text, source}}`. Present and repeat the saved proposal’s exact `question`. Use a genuine new answer source; a retained coverage answer cannot confirm another proposal, even with an updated question. Repeated answer wording is valid with genuinely new provenance. Historical proposals without a saved question remain history; propose again rather than adding a question or relabelling an old answer. One answer can confirm every mapping in a proposal. The current idea hash, persisted proposal, current meanings, current requirement-content proof, and actual exact-byte publication must all validate. A `work_status`-only edit does not change confirmed requirements. Other destination content and scope changes stale proof. Use [Correction operations](corrections.md) for explicit accuracy equivalence or selective meaning/coverage reopening. The API validates declared user authority and provenance; it cannot authenticate a caller's claim about a human answer. The skill must retain genuine conversation evidence. Manual checkbox edits and stale metadata never satisfy coverage.

## Publication and fresh reads

For a non-Git store, persisted validated bytes are local-only. A Git store requires a local commit. With an upstream, publication requires observing that configured remote branch and exact committed destination bytes. No operation pushes, changes remotes, or creates an upstream. Without an upstream, a committed record remains local-only under shared-context publication rules. Missing credentials or a failed observation blocks the operation; stop rather than retry or change authentication.

Confirmations persist before required idea publication. They remain pending until their exact saved proposal is present in the observed published idea snapshot. Existing published confirmations remain valid while later pending changes are saved. Public reads revalidate current meanings, destinations, and published confirmations. For a parented ticket, destination proof also requires publication of the containing initiative membership, including when the two records use different stores. Local membership alone cannot complete coverage. This requires no initiative concept mapping and adds no parent to a parentless ticket. Only their successful projection checks concepts and returns `done` when covered equals total. `record.status` for converted ideas and result `status`, `counts`, and `coverage` come from this authority. Raw authored checkbox fields are not completion authority. Source bytes need no read-time rewrite. Read/list do not migrate history. Default list selects open; use `--status done`, `archived`, or `all` explicitly.

Destination failures return `persisted` and exact `persisted_records` with canonical references and hashes when bytes remain. A multi-record failure can leave inconsistent membership; reconcile it before further conversion. Required publication is not successful publication. A failure cannot confirm new coverage. Preserve pending proposals, prior valid links/confirmations, and exact saved partial state; report each saved record. Never infer success from a process exit.

## Contract inventory

| Boundary | Owner and definition | Validator | Compatibility and upgrade policy |
| --- | --- | --- | --- |
| Compact idea and concepts | Tracker, tracker-idea/v1 | Existing assertRecord/idea reader | Preserve historical bytes and unknown authored fields; no conversion |
| Embedded `conversion` metadata | Tracker, tracker-coverage/v3, contracts/coverage-v3.json; historical v1/v2 remain readable | Coverage operation and public coverage projection | Selected safe v1-to-v2-to-v3 upgrade through the shared writer; [procedure](contracts/coverage-upgrade.md) preserves every historical proposal |
| Current meanings and grilling | Tracker, exploration v1/v2 and selection v1 | Existing prepare/status/history validation | Historical grilling never grants confirmation |
| Destination initiatives/tickets | Tracker, current v2 and explicit historical readers | Normal checkRecord discovery/membership | No implicit legacy spec migration |
| CLI operation requests | Tracker public operation arguments documented above | Selected operation validation | Not independently persisted records |
| Operation result | Tracker, tracker-result/v2 | assertTrackerResult | Existing historical v1 reader unchanged |
| Physical targets | Shared-context, shared-context-resolution/v1 | Existing public resolver/path guards | No resolver or route changes |
| Git objects and Markdown | Git and Markdown external formats | Git byte/remote checks; mq/okf | Do not inject internal identities |
| Human answer provenance and skill prose | Opaque conversation reference and host skill format | Real behavioral evidence | No invented machine contract |

## Membership and cleanup failures

A published initiative can use relative ticket links only within the same Git tree. Before writes and during normal discovery, reject links that leave that tree. Separate local-only stores remain supported. No hosted cross-repository mapping is assumed.

A lock cleanup failure returns `ok: false` with `cleanup_errors`. Each entry identifies `file`, `operation` (`close` or `unlink`), and `error`. The result retains primary errors, exact `persisted_records`, and saved `changes`. Cleanup attempts both operations for every acquired lock, including the outer idea lock. Inspect failed locks before retrying. A cleanup failure does not confirm coverage.
