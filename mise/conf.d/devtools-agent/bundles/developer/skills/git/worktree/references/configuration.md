# Phase policy

Worktree owns `worktree-config/v1`. The optional TOML file uses the shared-context `worktree-config` resolver. Pass the designated context checkout explicitly. A linked source checkout does not select policy authority.

## Read-only inspection

```sh
./scripts/inspect-policy.ts --repository /absolute/context-checkout --agent omp
./scripts/router.ts inspect-policy --repository /absolute/context-checkout --agent omp
```

Paths above are relative to the installed worktree skill. Both commands print JSON. They create no panes, workers, workflow records, or missing configuration files. Each phase reports `provenance`, `requested`, `selection`, `runtime_identity_required`, and custom `instructions`. The config reports its resolved reference, path, store, presence, and SHA-256 of exact file bytes. A missing file has a null digest.

Native selectors remain selectors, not observed worker identities. Inspection does not capture runtime identity. Optional `--caller-model` and `--caller-provider` accept an explicitly supplied active caller selection. Without that input, inheritance reports `runtime_identity_required: true` and a null selection. Never supply startup defaults as caller identity.

## Configuration example

```toml
schemaVersion = "worktree-config/v1"

[defaults]
model = "small"
instructions = """Use the canonical ticket.
Preserve unrelated changes."""

[aliases.small]
omp = { model = "@smol" }
claude = { model = "haiku" }

[phases.start]
model = { model = "native-model", provider = "native-provider" }
instructions = "Run focused checks."

[phases.review]
model = "inherit"
instructions = "Inspect the exact source commit."

[phases.fix]
instructions = ""

[phases.submit]
model = "small"

[phases.finish]
model = "inherit"
```

To accept an agent that reports its model only through lifecycle hooks, such as Claude Code, add:

```toml
[verification]
claude = "lifecycle"
```

## Selection and instructions

The five exact phases are `start`, `review`, `fix`, `submit`, and `finish`. Phase model selection takes precedence over defaults. Absent selections inherit the active caller model. Explicit `inherit` bypasses a configured default. Native tables require `model` and accept optional `provider`. Values pass through unchanged.

Strings select a declared worktree alias or reserved `inherit`. Alias entries map agent names to native tables. Resolution performs one lookup. It rejects unknown aliases, alias chains, reserved-name collisions, and missing selected-agent mappings. It does not substitute another agent mapping. Agent names are opaque keys; runtime support belongs to launch adapters.

`appendPolicyInstructions` retains the standard handoff and appends default instructions, then phase instructions, separated by blank lines. An absent or empty phase instruction adds nothing. It does not erase defaults or change authorization.

## Model verification

`verification` maps an agent name to `live` or `lifecycle`. An absent agent uses `live`. `live` requires a probe that the host answers and a guard at every tool call: OMP and Pi provide both. `lifecycle` accepts the model that the host last reported to its lifecycle hooks. It applies only to an agent without a live probe, so it never weakens OMP or Pi.

The opt-in covers the caller and the worker separately. A Claude dispatcher with an OMP worker needs `claude = "lifecycle"` for the caller probe. With lifecycle verification, a model change during a phase reaches the record only through a hook, and nothing blocks the next tool call. The launch-policy snapshot records the verification that each launch passed in `model_verification`.

## Errors and compatibility

Only an absent file selects empty policy. Unreadable files, invalid TOML, unknown keys or phases, unsupported or absent versions, and invalid types fail explicitly. Empty files are invalid. The parser validates all configured phases, including unselected phases. No unversioned policy or automatic policy upgrade is supported.

The structural definition is `references/contracts/config-v1.json`. `scripts/policy.ts` owns TOML and semantic validation. Inspection is read-only; launch preparation can retain its config reference and digest without treating the report as runtime verification.
