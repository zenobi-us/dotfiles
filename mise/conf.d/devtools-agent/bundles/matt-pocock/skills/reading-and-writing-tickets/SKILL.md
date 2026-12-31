---
name: reading-and-writing-tickets
description: Set up trackers; read, list, create, update, validate, and migrate initiatives (specs) and tickets; claim, review, complete, and map executable tickets; publish questionnaires to Confluence and sync their answers. Owns versioned record schemas, publication, membership, and results.
user-invocable: true
---

# Reading and writing tickets

Own tracker setup, initiatives, and ticket operations. Use the `iso-24495-1` and `shared-context` skills. Keep setup configuration separate from record changes.

## Idea records

For explicit idea capture, use `capturing-ideas`. For idea create, read, list, check, or approved update, read [Idea operations](references/ideas.md) instead of ticket setup or usage. Ideas require no ticket adapter configuration.

## Subcommand router

1. Select the requested operation and record kind. An initiative holds the complete specification and groups executable tickets. “Spec” and “initiative” name the same record. Publishing a spec creates or updates an initiative, not an executable ticket.
2. For `setup`, read its playbook directly. Tracker configuration need not exist yet. For `questionnaire`, read its playbook directly. It needs no ticket store. For all other subcommands, read [Usage and store routing](references/usage.md), then the task and store playbooks it selects.
3. Execute only the selected playbook. Build and validate the domain result with [Result contract](references/result-contract.md). Use the agent-core `result-delivery` skill to deliver it. Give a human session a short summary and canonical references. Keep required parent handoffs intact.

| Subcommand | Read when | Playbook |
|---|---|---|
| `setup` | Plan, apply, or check tracker and engineering-skill configuration | [Setup](references/tasks/setup.md) |
| `read` | Read a ticket or initiative and its conversation | [Read](references/tasks/read.md) |
| `list` | List tickets or initiatives, or render a dependency graph | [List](references/tasks/list.md) |
| `create` | Create a ticket or publish an initiative/spec | [Create](references/tasks/create.md) |
| `update` | Change a ticket, initiative specification, membership, or comments | [Update](references/tasks/update.md) |
| `check` | Validate selected record schemas, membership, and dependencies without writing | [Check and migrate](references/tasks/migrate.md) |
| `migrate` | Plan, explicitly apply, or verify a content-schema migration | [Check and migrate](references/tasks/migrate.md) |
| `claim` | Claim implementation work | [Claim](references/tasks/claim.md) |
| `review` | Record a review and its artifact reference | [Review](references/tasks/review.md) |
| `complete` | Complete verified, merged, and published work | [Complete](references/tasks/complete.md) |
| `questionnaire` | Publish a questionnaire to Confluence (`publish`), copy its answers into `responses.md` (`sync`), or validate its configuration (`check`) | [Questionnaires](references/tasks/questionnaire.md) |

Use `create initiative <id>`, `read initiative <id>`, `update initiative <id>`, or `create ticket <id> --parent <initiative-id>` as skill request forms, not shell commands. For initiative operations and child membership changes, also read [Initiative publication](references/tasks/initiative.md). `claim`, `review`, and `complete` apply only to executable tickets; initiative completion has no defined operation.

Read [Tracker schemas](references/schema.md) before Local Markdown writes. New initiatives and tickets declare their v2 record schema through `schemaVersion`. Explicit v1 and supported unversioned records remain readable without writes. Otherwise authorized scalar mutation uses `scripts/records.ts update`; explicit conversion uses `scripts/records.ts upgrade`. These owning commands validate the selected kind, canonical path and complete membership before invoking shared safe upgrades. Unsafe or decision-dependent conversion and unknown explicit versions block mutation. Content migration belongs here; `shared-context migrate` changes storage routes, not tracker meaning.

The user-facing `setup-matt-pocock-skills` skill gathers decisions and approval. This skill owns setup scripts, templates, file changes, checks, and publication results.


## Idea explorations

For idea research selections, separately resolved exploration records, and supporting concept links, read [Exploration operations](references/explorations.md). Research uses stable concept identities and never establishes clarification resolution, completed grilling, coverage, or conversion. New grilling uses the separate confirmation operations below.

For idea interviews, explicit confirmation, clarification resolution, and current concept meanings, read [Grilling operations](references/grilling.md). Use the existing exploration interface; do not put interview history in executable tickets.

## Conversion coverage

For explicit conversion, persisted destination proof, user-confirmed coverage, counts, and completion for initiatives or tickets, read [Coverage operations](references/coverage.md). Skills and optional interfaces must use that authority.

## Corrections

For adjustments to confirmed or converted concepts, read [Correction operations](references/corrections.md). Analyze intent before recommending a correction or new idea. Persist scoped proposals, obtain new current user approval, and preserve unaffected confirmations through the same meaning and coverage owners.
