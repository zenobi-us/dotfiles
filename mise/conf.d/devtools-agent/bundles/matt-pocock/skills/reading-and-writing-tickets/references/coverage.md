# Coverage operations

The tracker owns current-meaning coverage for both initiative and executable-ticket destinations. Conversion does not mean implementation. Use only an explicit `/to-spec` or `/to-tickets` user invocation. This interface does not implement the to-tickets playbook.

Resolve `TRACKER_SKILL_ROOT` to the installed reading-and-writing-tickets directory. From the target repository, invoke its absolute `scripts/records.ts` with absolute `--repository` and `--request` paths. Optional `--shared-context-base` selects an isolated store. Intermediate commands do not consume a parent handoff.

| Operation | Request | Effect |
| --- | --- | --- |
| `coverage status` | `idea_ref` | Current authoritative coverage, counts, status; no write |
| `coverage write` | `idea_ref`, `expected_sha256`, `invocation`, `destination` | Repeat all-concept grilling/clarification gate, then normal destination create/update |
| `coverage propose` | Common fields plus `mappings` | Save a current-meaning mapping to validated, published destination bytes |
| `coverage confirm` | Common fields plus `proposal_id`, `confirmation` | Confirm the exact persisted proposal with one actual user response |
| `destination read` | `kind`, `id` | Normal schema and complete membership validation; canonical proof and publication |
| `destination create` | `kind`, `id`, `record`, `body` | Create a normal current-schema destination without overwriting |
| `destination update` | `kind`, `id`, `expected_sha256`, `sections` | Update only named specification sections; preserve metadata, discussion, and children |

Common conversion fields are `idea_ref`, current `expected_sha256`, and `invocation` equal to the actual explicit command. A write destination adds `operation: "create"` or `"update"` to its normal destination request. `/to-spec` writes initiatives only. Ordinary destination operations have no idea gates. Parented ticket creation and membership changes use the existing coordinated membership procedure. Legacy destination updates require the normal owner upgrade, not implicit spec-ticket migration.

A mapping is `{concept_id, explanation, destinations: [{kind, id, ref}]}`. References must match normal discovery. Proposed mappings can cover a subset, but every current concept must pass grilling and clarification checks before any conversion write. The saved proposal receives an ID, current meaning hashes, and exact destination hashes. An ordinary relationship establishes none of these.

Confirm with `{approved: true, question, answer: {text, source}}`. One answer can confirm every mapping in a proposal. The current idea hash, persisted proposal, current meanings, unchanged destination proof, and actual required publication must all validate. The API validates declared user authority and provenance; it cannot authenticate a caller's claim about a human answer. The skill must retain genuine conversation evidence. Manual checkbox edits and stale metadata never satisfy coverage.

## Publication and fresh reads

For a non-Git store, persisted validated bytes are local-only. A Git store requires a local commit. With an upstream, publication requires observing that configured remote branch and exact committed destination bytes. No operation pushes, changes remotes, or creates an upstream. Without an upstream, a committed record remains local-only under shared-context publication rules. Missing credentials or a failed observation blocks the operation; stop rather than retry or change authentication.

Confirmations persist before required idea publication. They remain pending until their exact saved proposal is present in the observed published idea snapshot. Existing published confirmations remain valid while later pending changes are saved. Public reads revalidate current meanings, destinations, and published confirmations. Only their successful projection checks concepts and returns `done` when covered equals total. `record.status` for converted ideas and result `status`, `counts`, and `coverage` come from this authority. Raw authored checkbox fields are not completion authority. Source bytes need no read-time rewrite. Read/list do not migrate history. Default list selects open; use `--status done`, `archived`, or `all` explicitly.

Destination failures return `persisted` when bytes remain. Required publication is not successful publication. A failure cannot confirm new coverage. Preserve pending proposals, prior valid links/confirmations, and exact saved partial state; report each saved record. Never infer success from a process exit.

## Contract inventory

| Boundary | Owner and definition | Validator | Compatibility and upgrade policy |
| --- | --- | --- | --- |
| Compact idea and concepts | Tracker, tracker-idea/v1 | Existing assertRecord/idea reader | Preserve historical bytes and unknown authored fields; no conversion |
| Embedded `conversion` metadata | Tracker, tracker-coverage/v1, contracts/coverage-v1.json | Coverage operation and public coverage projection | New explicit family; no legacy coverage interpretation or upgrade |
| Current meanings and grilling | Tracker, exploration v1/v2 and selection v1 | Existing prepare/status/history validation | Historical grilling never grants confirmation |
| Destination initiatives/tickets | Tracker, current v2 and explicit historical readers | Normal checkRecord discovery/membership | No implicit legacy spec migration |
| CLI operation requests | Tracker public operation arguments documented above | Selected operation validation | Not independently persisted records |
| Operation result | Tracker, tracker-result/v2 | assertTrackerResult | Existing historical v1 reader unchanged |
| Physical targets | Shared-context, shared-context-resolution/v1 | Existing public resolver/path guards | No resolver or route changes |
| Git objects and Markdown | Git and Markdown external formats | Git byte/remote checks; mq/okf | Do not inject internal identities |
| Human answer provenance and skill prose | Opaque conversation reference and host skill format | Real behavioral evidence | No invented machine contract |
