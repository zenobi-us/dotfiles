# Grilling operations

Use the same public `scripts/records.ts exploration` interface and shared-context exploration resolver as research. The tracker owns validation, current references, and lifecycle. The grilling skill owns the interview, not a second storage adapter.

Resolve `TRACKER_SKILL_ROOT` to the installed `reading-and-writing-tickets` directory. Invoke its absolute `scripts/records.ts` path from the selected repository. Pass an absolute `--repository` and a JSON `--request`. Optional `--shared-context-base` selects an isolated store. Intermediate operations never consume the final caller handoff.

| Operation | Request | Meaning |
| --- | --- | --- |
| `prepare` | `idea_ref`, optional `concept_ids`, optional `expected_sha256` | Existing selection plus compact `idea` and selected `meanings`; no write |
| `persist` | Complete `tracker-exploration/v2` record | Exclusive immutable interview snapshot |
| `read` | `idea_ref`, `id` | Validate the saved snapshot and complete prior chain; no write |
| `resolve` | `idea_ref`, `id`, `expected_sha256` | Attach explicitly confirmed current-meaning conclusions; preserve evidence |
| `status` | `idea_ref` | Check each current concept's confirmation and unresolved clarification links; no write |

`attach` remains research-only. Historical `tracker-exploration/v1` research and grilling stay readable without rewriting. Historical grilling `completed` never grants user confirmation. New grilling uses v2; research continues to use v1. No implicit upgrade exists.

## Snapshot contract

The authoritative definition is `contracts/exploration-v2.json`. `selection` retains `tracker-exploration-selection/v1`. `meanings` maps each selected stable ID to the hash returned by prepare. Copy both exactly. Each new snapshot has a new `id`. Every later snapshot names `previous: {id, sha256}`. The tracker verifies its canonical owner, chain, transitions, and hashes.

States are `running`, `proposed`, `confirmed`, `interrupted`, and `failed`. Failed snapshots need `failure_reason`. A new attempt starts running. Failed or confirmed attempts are terminal. Interrupted attempts resume as running. No state is inferred from process exit.

`turns` contains `{concept_id, question, answer?: {text, source}}`. Preserve actual answers and their provenance. Persist at most one new unanswered question. Answer it in a separate snapshot before another question. `conclusions` contains `{concept_id, text, resolves}`. A proposal needs answered questions and conclusions for all selected concepts.

Each `resolves` entry is `{ref, exploration_id}` for an original research clarification. An empty list is valid for concepts without research. To resolve a clarification, the saved research must belong to this idea, contain a question for that concept, and match its current evidence link.

Only a prior persisted proposal can receive `confirmation: {approved: true, question, answer: {text, source}}`. Record one actual positive user confirmation at a time. The API checks this declared authority and provenance; it cannot authenticate a caller's claim about a human conversation. The playbook must retain the genuine conversation evidence. Do not generate approvals or use defaults. `confirmed` requires explicit confirmation for every selected conclusion.

## Current meaning and preservation

Meaning binds repository identity, idea identity, stable concept ID, and the shared current-meaning owner. Its original basis is concept text plus the writer-owned `meaning_revision`. An explicitly approved accuracy-equivalence chain can preserve that basis across wording corrections. Changed meaning or questioned coverage gets a new revision, including a change back to old wording. Existing records without a revision remain readable without mutation. Reordering or unrelated metadata changes do not invalidate unaffected confirmations. Use [Correction operations](corrections.md) before changing confirmed concepts.

`resolve` compares selected current meanings, not the full old idea hash. This permits separately scoped interviews to attach without invalidating each other. It stores `{ref, exploration_id, sha256, meaning}` under each selected concept's `grilling_confirmations`. It changes only explicitly resolved evidence labels to CLARIFIED and adds `grilling_results` while retaining research references and unknown metadata. Other NEEDS CLARIFICATION links remain unresolved.

`status` returns `completed_grilling` and `unresolved_clarifications` per concept. `grilling_ready` requires current confirmed grilling and no unresolved clarifications. This is only the grilling prerequisite; it is not conversion coverage or idea completion. The operation reopens and validates linked confirmation records. Missing or changed history fails rather than returning success.

Questions, answers, conclusions, and proposed scope changes stay in explorations. Only compact references go in the idea. An approved meaning change or questioned coverage reopens only affected CLARIFIED labels as NEEDS CLARIFICATION while retaining all evidence. Approved accuracy equivalence preserves those labels. An unapproved change cannot write. Use the idea owner's correction proposal and current approval for confirmed wording changes.

## Partial writes and publication

Results retain `tracker-result/v2`. `persisted`, `attached`, and `publication` are separate. A saved interview can remain available when locking, freshness, missing research, or publication reporting prevents resolution. `ok: false` never means the saved record was removed. A required publication is pending, not published. Follow the resolved store's publishing procedure and report failures without repeating an exclusive write.

## Contract inventory

| Boundary | Owner and definition | Validation | Compatibility and upgrades |
| --- | --- | --- | --- |
| Interview snapshot | Tracker, `tracker-exploration/v2`, `contracts/exploration-v2.json` | Persist/read, prior-chain and transition checks | v2 new grilling only; no conversion |
| Research and old grilling | Tracker, `tracker-exploration/v1` | Existing research validation | Read v1 without implicit migration or confirmation |
| Selection | Tracker, `tracker-exploration-selection/v1` | Current idea and concept selection | Existing contract unchanged |
| Compact confirmation references | Tracker, Current meaning section above | Resolve/status plus saved result validation | Additive idea metadata, no schema rewrite |
| Operation result | Tracker, `tracker-result/v2` | Existing result validator | Existing consumers accept added fields |
| Physical targets | Shared-context, `shared-context-resolution/v1` | Public resolver and path guards | Resolver unchanged |
| Skill prose and human-message provenance | Host guidance and opaque human references | Real interview evidence | No invented machine identity |

The interview emits no ticket, initiative, coverage record, or worktree event. Its prose playbook needs no independent record schema. The tracker manifest declares the versioned inputs and outputs.
