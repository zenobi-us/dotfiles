# Phase policy

Worktree owns `worktree-config/v1`. This reference defines policy behavior for project maintainers.
The [configuration guide](../how-to-configure-phases.md) gives the ordered procedure.
The [runtime reference](../../../../../agent-core/skills/muxer-subagents/references/model-runtime.md) owns adapter capabilities and enforcement limits.

## Policy location

Resolve `worktree-config` through shared-context from the designated surviving context checkout.
The fixed path is `docs/agents/worktree.toml` in the alignment store.
The tracker layout and workflow route do not select this path.

| Storage routes | Policy authority |
| --- | --- |
| Repository alignment | `docs/agents/worktree.toml` in the designated context checkout |
| Shared alignment | `docs/agents/worktree.toml` in the origin-keyed shared store, with a `shared://` reference |
| Mixed stores | The alignment route alone selects policy, even when tickets, workflows, or evidence use other stores |

A linked source checkout does not select policy authority. The dispatcher passes the context checkout explicitly.
Resolution creates no files or directories. An absent policy selects empty policy and inherits the active caller model.
An empty, unreadable, or invalid policy fails instead of selecting defaults. Escaping or dangling symlinks also fail.

Shared-context owns [initialization and migration](../../../../../agent-core/skills/shared-context/references/storage.md#worktree-policy-storage).
Initialization preserves authored policy and rejects different destination content before writes.
Alignment migration carries policy bytes and rejects conflicts. Child routes retain their stores when their parent route changes.
Policy inspection never initializes or migrates storage. No unversioned policy or automatic policy upgrade exists.

## Read-only inspection

Set `WORKTREE_SKILL_ROOT` to the absolute installed worktree skill directory.
Set `CONTEXT_CHECKOUT` to the absolute designated context checkout.
Run either entrypoint from that checkout:

```sh
"$WORKTREE_SKILL_ROOT/scripts/inspect-policy.ts" --repository "$CONTEXT_CHECKOUT" --agent omp
"$WORKTREE_SKILL_ROOT/scripts/router.ts" inspect-policy --repository "$CONTEXT_CHECKOUT" --agent omp
```

Both commands print JSON. They create no panes, workers, workflow records, or missing policy files.
Each phase reports `provenance`, `requested`, `selection`, `runtime_identity_required`, and additive `instructions`.
The report includes the resolved policy reference, path, store, presence, and SHA-256 of exact bytes.
An absent policy has a null digest.

Native selectors are requests, not observed worker identities. Inspection does not capture a live model.
Optional `--caller-model` and `--caller-provider` accept an explicitly supplied active caller selection.
Without that input, inheritance reports `runtime_identity_required: true` and a null selection.
Startup defaults, saved settings, and inherited environment are not caller evidence.

## Configuration example

This complete OMP example uses exact provider/model IDs. The account and live registry must support those IDs.
Replace each native target with an available model before launch. Parsing alone does not prove model access.
The alias includes a Pi mapping to demonstrate portability. Pi requires exact IDs rather than native aliases.

```toml
schemaVersion = "worktree-config/v1"

[defaults]
model = "steady"
instructions = """Use the canonical ticket.
Preserve unrelated changes."""

[aliases.steady]
omp = { model = "gpt-6.1-sol", provider = "openai-codex" }
pi = { model = "gpt-6.1-sol", provider = "openai-codex" }

[phases.start]
model = { model = "gpt-6.1-sol", provider = "openai-codex" }
instructions = "Run focused checks."

[phases.review]
model = "inherit"
instructions = "Inspect the exact source commit."

[phases.fix]
instructions = ""

[phases.submit]
model = "steady"

[phases.finish]
model = "inherit"
```

To accept Claude Code lifecycle evidence, add this explicit opt-in:

```toml
[verification]
claude = "lifecycle"
```

The opt-in weakens observation guarantees. It does not grant a live pre-tool guard or bypass version and provider requirements.

## Selection and instructions

Model precedence is phase selection, then default selection, then active caller inheritance.
Explicit `inherit` bypasses a configured default. It selects the dispatcher's active model, not its startup model or the previous worker.
Inheritance requires the same agent. Cross-agent explicit selection requires exact provider/model IDs.

| Exact phase | Worker operation | Example selection |
| --- | --- | --- |
| `start` | Implement, run checks, commit source, publish implementation result | Native table |
| `review` | Independently review the exact source commit | Active caller, despite the default |
| `fix` | Resolve persisted findings and run checks | Default `steady` alias |
| `submit` | Publish the optional reviewed-source PR route | `steady` alias |
| `finish` | Integrate, publish, complete the ticket, and clean owned resources | Active caller, despite the default |

A string selects a declared portable alias or reserved `inherit`. A native model ID belongs in a table, not a bare string.
Native tables require `model` and accept optional `provider`. OMP can resolve native aliases such as `@smol` through its live registry.
Portable aliases map agent names to native tables. Resolution performs one lookup and never substitutes another agent mapping.
Unknown aliases, alias chains, reserved-name collisions, and missing selected-agent mappings fail explicitly.
Agent keys do not establish adapter support.

Instructions remain additive: the standard handoff comes first, then default instructions, then phase instructions.
Blank lines separate the blocks. An absent or empty phase instruction adds nothing and does not erase default instructions.
Custom instructions cannot override authorization, approvals, independent review, integration policy, or required checks.

## Sessions and entrypoints

The dispatcher retains coordination. Each of the five mutating phases uses a distinct fresh authorized worker.
The worker verifies its released activation before phase work. It executes only that phase and publishes one typed result.
The dispatcher independently validates the result and observes worker shutdown before phase completion.
Tasks, goal preparation, and goal scheduling remain in the initiating caller.

The explorer resolves the surviving main checkout through Worktrunk and verifies the real Git common directory.
It reads canonical tickets, routes, and policy there, even when the explorer opens from a source checkout.
The explorer probes the caller's live runtime before it confirms the policy row for the caller's agent.
The confirmation binds policy bytes, routes, caller activation, model, and revision.
Dispatch compares that confirmation with the worker's policy row. The explorer can dispatch only to the same agent.
If the confirmation no longer matches, reopen the explorer and confirm again. Opening a host chat alone does not launch a worker.

The [goal playbook](playbooks/goal.md) keeps the initiating active model and probes it before each dispatch.
Read-only preparation grants no mutation authority. Active execution needs approved scope, operations, ownership, and limits.
A goal reservation does not grant finish approval or reset accounting.

The [code-review skill](../../../../../matt-pocock/skills/code-review/SKILL.md) starts separate Standards and Spec reviewers through verified selection.
Nested and standalone code review require an OMP or Pi session with live model probes. Claude Code lifecycle evidence does not meet this requirement.
For cross-agent review, use the [review playbook](playbooks/review.md) outside the explorer.
Select a supported worker with `dispatch.ts launch --agent`. For a Claude Code dispatcher, select `omp` or `pi`.
Set `[phases.review].model` to a table with exact `provider` and `model` IDs for the selected worker.
Do not use `inherit`: it cannot select a worker from a different agent.

An independent review worker passes its released review model to both reviewers.
Implementation-local and standalone review resolve review policy from the designated context checkout.
Depth or capacity limits block review rather than selecting default-model reviewers.
Local review never replaces the independent review phase.

A current SUCCESS covers only the frozen source commit and tree. A new source change requires a fresh review.
Direct integration can proceed to finish without submit. Submit remains optional, subject to the configured publication route.
Claims, host approvals, finish approval, and source-removal authorization remain separate gates.

## Model verification

`verification` maps an agent name to `live` or `lifecycle`. An absent entry uses `live`.
OMP and Pi provide live probes and tool-boundary guards. Lifecycle opt-in never weakens their live checks.
Claude Code requires lifecycle opt-in and its owned hooks. It reports the last hook observation, not synchronous pre-tool state.
Caller and worker opt-ins apply separately. A Claude caller with an OMP worker still needs the Claude caller opt-in.

The canonical [verified capability table](../../../../../agent-core/skills/muxer-subagents/references/model-runtime.md#verified-capabilities) records inspected agent/version pairs.
OMP accepts only 19.4.9 and 19.7.0. Pi and Claude retain their documented version-floor guards.
Codex capture and worker observation remain unsupported. Zot cannot enforce synchronous work boundaries.
Neither can run verified worktree delegation through the inspected channels. Executable availability is not capability evidence.

Startup selection mismatch blocks release of the phase handoff. The gate retains actual identities without retry or fallback.
A changed OMP/Pi model, provider, revision, or session blocks subsequent phase work in that activation.
Completed effects remain intact. Recovery needs fresh authorization, not silent continuation in a changed model.
Claude hook observations are weaker: they cannot stop a tool call after a mid-phase model change.
No adapter proves invisible provider-internal routing or per-request fallback.

## Evidence and recovery

The immutable launch-policy snapshot retains exact policy digest, selector provenance, native target, expected model, instructions, and verification level.
The requested selector remains separate from the worker's observed provider/model and activation.
The accepted released model record is checksum-bound workflow evidence, not inherited caller metadata.
Selection and startup/release/change/failure records remain available after a rejected launch.
Historical runs without these records remain unverified history. Readers never synthesize model evidence.

Interrupted submit and finish require inspection of actual Git, remote, PR, tracker, and cleanup effects before a fresh attempt.
Recovery authorization names only the remaining operations. A valid existing result is reconciled rather than repeated.
An open PR is pending, not proof of integration, target publication, or ticket completion.

Finish runs from the surviving context checkout. Its source identity remains the reviewed worktree, commit, and tree.
Removed-source delivery requires exact source-removal authorization and the same worker's checkpoint chain.
The writer verifies retained Git objects through the surviving checkout.
Published integration and cleanup remain separate facts. Unfinished owned resources keep cleanup pending rather than erase accepted integration evidence.
The parent records independent worker shutdown after delivery. A result, closed pane, or removed source alone does not prove shutdown.

The [dispatch procedure](dispatch.md) owns phase authorization and recovery.
The [receipt reference](receipts.md) owns artifact metadata and bounded records.
The [runtime reference](../../../../../agent-core/skills/muxer-subagents/references/model-runtime.md#verified-launch) owns selection and model-check formats.

## Errors and compatibility

Unreadable files, invalid TOML, unknown keys or phases, unsupported or absent versions, and invalid types fail explicitly.
The parser checks every configured phase, including unselected phases.
The structural definition is [config-v1.json](contracts/config-v1.json).
The delivered `scripts/policy.ts` parser owns TOML and semantic validation. Other guides link this definition instead of copying it.
