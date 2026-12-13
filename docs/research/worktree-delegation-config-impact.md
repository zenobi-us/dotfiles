---
description: Primary-source impact research for phase model selection, custom handoff instructions, and five independent phase sessions.
title: "Worktree delegation configuration: cross-skill impact"
type: Concept
---

# Worktree delegation configuration: cross-skill impact

## Scope and result

The requested feature affects workflow execution, not only TOML parsing. Each of `start`, `review`, `fix`, `submit`, and `finish` requires a fresh session. Each session receives a model selection and additional handoff instructions. Named aliases such as `small` map to agent-specific selectors. Without an override, the worker inherits the caller's active session model.

This report separates current implementation facts from proposed changes. It does not implement the feature or change tracker state.

## Recommended ownership

| Owner | Responsibility |
| --- | --- |
| shared-context | Resolve the policy file through the alignment route. Preserve containment, stable references, and publication rules. |
| worktree | Parse the policy, resolve defaults and phase overrides, resolve aliases, and assemble the handoff. |
| muxer-subagents | Capture caller model identity, translate the resolved selection into native launch arguments, and preserve launch evidence. |
| agent runtime adapter | Report the active model for the current session. Config defaults are not active-session evidence. |
| result-delivery | Preserve its existing separation between domain results, transport, and process completion. |

The proposed file is `docs/agents/worktree.toml` in the resolved alignment store. The proposed `resolve worktree-config --json` selector does not exist yet. A separate storage route is unnecessary.

## Required changes

### 1. Add typed configuration resolution

**Current fact:** `resolveContextRecord` and CLI kind parsing have no worktree configuration selector. Worktree's `readContextResolution` also rejects unknown kinds.

**Proposed change:** Add the selector to shared-context, map it to the alignment route, and extend the worktree consumer allowlist. Keep content validation in worktree. Keep the path fixed under `docs/agents/`; do not put model policy into the machine storage config or `context-layout.toml`.

**Additional impact:** Alignment migration already copies `docs/agents`. However, `initializeSharedContext` copies only layout and tracker definitions explicitly. Its carry list needs the new policy file if initialization must preserve an authored policy. Preserve existing destination content and report conflicts. Read-only resolution must not initialize storage.

Sources: [shared-context resolver and initialization][sc-lib], [CLI][sc-cli], [worktree resolution consumer][wt-resolution].

### 2. Define a worktree-owned policy contract

**Current fact:** Worktree has no configuration contract or parser for this feature.

**Proposed change:** Define `worktree-config/v1`, declare it in the worktree manifest, and implement one validator. Accept the five exact phase names. Reject unknown fields, unsupported versions, malformed TOML, and invalid value types before launch.

Model precedence remains phase selection, then defaults, then the caller's active model. Explicit `inherit` bypasses a configured default model and selects the caller's active model. Default instructions precede phase instructions. Both supplement the standard handoff and preserve its authorization and result requirements.

A missing file selects inheritance and no extra instructions. An unreadable or invalid file is an error, not an absent file.

**Selector ambiguity:** Alias-first lookup plus arbitrary native-string fallback cannot reliably distinguish an unknown alias from a native model ID. Define this grammar before implementation. A typed alias/native selector is one option. Plain configured names such as `small` remain possible, but their precedence and error behavior need an explicit rule. Reserve `inherit`. Reject alias chains and missing target-agent mappings.

Sources: [worktree manifest][wt-manifest], [contract specification][contract-manifest], [shared-context configuration adapters][sc-contracts].

### 3. Capture the caller's active model

**Current fact:** Muxer session metadata contains role, run identity, and delivery context, but no model. The OMP hook caches context at session start or switch. It ignores runtime context when it builds that metadata.

**Proposed change:** Use a session-bound runtime model record or an equivalent explicit runtime channel. Include agent identity, session identity, and exact provider/model when available. Refresh it after a model change or immediately before delegation. Two sessions in the same directory must not overwrite each other's state. A worker must publish its own active identity instead of retaining the parent's record.

The OMP and Pi extension APIs differ. OMP exposes runtime `ctx.model`; Pi also exposes a model-selection event and conditional `PI_PROVIDER`/`PI_MODEL` shell metadata. Do not assume one event interface works for both hosts.

Claude's existing SessionStart route discards hook input. Its adapter needs the exact model and session identity from supported lifecycle hooks. Current first-party documentation also exposes model-switch hooks. Codex and Zot need their own supported runtime channels. Zot active-model capture remains unverified. Codex is absent locally.

**Recommended definition:** Inheritance means the caller's session-selected model at dispatch time, not a temporary per-turn fallback. If inheritance cannot be established, fail before creating a pane. Cross-agent inheritance must also fail when the selected model cannot be represented by the target agent.

Sources: [OMP hook][omp-hook], [session metadata][muxer-session], [Claude hooks][claude-hooks], [OMP extension API][omp-api], [Pi adapter registration][pi-adapter].

### 4. Carry selections through every launch route

**Current fact:** `SpawnOptions` has no model field. `AgentModule.command` accepts only the muxer and prompt file. All five agent modules omit model arguments.

**Proposed change:** Pass a typed resolved selection through the router, spawn API, agent invocation, and native agent adapter. Keep model parsing and alias policy outside muxer modules. Preserve provider identity where the native CLI requires it.

**Herdr TUI needs a specific change:** It calls `herdr agent start` directly and forwards agent arguments without a separate Herdr-level argument delimiter. Model flags before the agent's existing delimiter can reach the wrong parser. Add the outer delimiter while preserving the inner agent delimiter. Changes confined to `shellLaunch` will miss this route.

Herdr desktop receives an argv array. Tern, tmux, and Zellij use the shell wrapper. Preserve quoting, focus behavior, compatibility checks, and completion behavior on each route.

Sources: [spawn API][muxer-spawn], [module interfaces][muxer-types], [Herdr TUI][herdr-launch], [module registration][muxer-index].

### 5. Preserve agent-native aliases

**Current fact:** Upstream OMP supports native role selectors such as `@smol`, with `@` as the canonical role prefix. Claude supports native aliases such as `haiku`, `sonnet`, and `opus`. These are not a common cross-agent alias registry.

**Proposed change:** Worktree aliases map to agent-native selectors or explicit provider/model targets. For example, `small` can map to OMP `@smol` and Claude `haiku`. Pass mapped selectors as model argument values, never as positional prompt-file references.

`@default`, `*`, and Claude `default` are native defaults, not caller-model inheritance. Record requested selection separately from an observed worker model. A native alias can resolve inside the worker, and some CLIs can fall back. Requested argv alone does not prove actual model use. Verify installed-version support before relying on upstream-only features.

Sources: [OMP role definitions][omp-roles], [OMP model resolver][omp-resolver], [Claude model configuration][claude-models], [Zot first-party repository][zot].

### 6. Dispatch all five phases into fresh workers

**Current fact:** Worktree requires fresh sessions only for start, review, and fix. The submit playbook explicitly prohibits a child launch. Finish executes integration and cleanup without a corresponding fresh-worker procedure.

**Proposed change:** Update `SKILL.md` and all five playbooks together. Each phase needs a parent start event, a fresh worker run, a typed result, independent parent validation, acknowledgement, and normal worker closure. Preserve submit and finish approval, source-review, publication, and recovery gates.

Separate the dispatcher from the worker operation. A worker that receives a phase handoff must execute that phase, not recursively dispatch another worker. Bind worker execution to its explicit phase authorization and assigned result context. Depth alone is not authorization.

Keep `tasks`, goal preparation, and goal coordination in the caller. Update `continue`, goal scheduling, dispatch accounting, and recovery wording so they use the same five-phase dispatch rules. Do not make submit mandatory on workflows that use direct finish integration.

Sources: [worktree rules][wt-skill], [submit][wt-submit], [finish][wt-finish], [continue][wt-continue], [goal][wt-goal].

### 7. Extend receipt chains and recovery

**Current fact:** `receiptParentIssues` enforces matching child-result and successful-completion parent relationships for implementation, review, and fix. Submit and finish are absent from those phase lists. Recovery handles submit and finish before its generic child-result reconciliation.

**Proposed change:** Extend parent/result/completion validation to the new delegated phases while retaining finish's checkpoint chain. Preserve exact reviewed commit/tree identity. A valid child result without parent completion requires reconciliation, not another publish or merge. A live submit or finish worker requires observation, not duplicate dispatch.

Ownership inspection currently looks for active markers on source-worktree inventory entries. A submit or finish worker in a surviving checkout also needs liveness tied to its recorded run/session. A matching source cwd cannot establish that ownership.

Sources: [parent diagnostics][wt-diagnostics], [receipt identity generator][wt-phase-context], [recovery][wt-recovery], [inspection][wt-inspection].

### 8. Make finish safe after source removal

**Current fact:** `generateReceipt` handles missing source roots for finish when frozen Git identity remains available. However, `write-result.ts` still includes `receipt.worktree` in Git common-directory checks for child writes. A delegated finish result therefore cannot use the existing removed-source path without further changes.

Cleanup also refuses a worktree if a process still has its cwd there. A finish worker inside the source worktree blocks its own cleanup.

**Proposed change:** Run the finish worker from the surviving designated context checkout. Keep execution cwd separate from source identity. Validate removed-source results through frozen objects, verified repository identity, authorization, and checkpoint evidence. Preserve the reviewed-source checks rather than broadly skipping them.

Intermediate checkpoints must not fill the final delivery slot. Keep one final worker result. The parent then verifies it, closes the finish worker, and records shutdown. Distinguish control-session shutdown from source/candidate cleanup so the worker does not need to prove its own exit before reporting its result.

Sources: [result writer][wt-writer], [phase context][wt-phase-context], [source freeze rules][wt-source], [cleanup busy guard][cleanup], [delivery boundary][delivery].

### 9. Preserve durable launch evidence

**Current fact:** Muxer run records retain no model or instruction policy. Their current schema rejects additional properties. Temporary prompts are removed. Worktree v4 receipts also limit strings and total narrative size.

**Proposed change:** Write a launch-policy snapshot before launch. Retain the config reference/hash, phase, caller identity, requested selector, selected agent, resolved native target, and effective custom instructions. Record observed worker identity separately when available. Preserve instruction content in the snapshot, not only hashes of files that can disappear.

Put the snapshot under workflow artifacts and reference it from bounded receipts. Decide whether muxer needs a small generic selection record or a reference to the worktree-owned snapshot. If persistent contracts change, declare the new versions and preserve historical bytes. Avoid copying full worktree policy into result-delivery or generic muxer schemas.

Sources: [muxer run schema][muxer-run], [worktree receipt schema][wt-receipt], [receipt size rules][wt-size], [contract specification][contract-manifest].

### 10. Cover explorer and nested skill entrypoints

**Current fact:** The Pi/OMP shared-context explorer opens a new host chat with a worktree command. It does not apply a model or call muxer spawn. Its approval hash excludes policy content.

**Proposed change:** Treat the explorer chat as a coordinator entrypoint, then apply the same phase policy to the actual worker. Include the effective config identity in prepared launch confirmation so a policy change requires fresh confirmation. Do not assume explorer session creation already satisfies the phase-worker model requirement.

The code-review skill requests two nested reviewers through a different agent mechanism. Make its inherited review model explicit, or route its children through the shared launch contract. Keep one worktree review artifact and one phase verdict. Implementation's automatic code-review instruction must not replace the independently dispatched review phase.

Setup is optional scope. If setup will create worktree.toml, extend the ticket skill's existing setup owner, plan, managed-file checks, and questionnaire. Shared-context initialization must not become a second policy author. Worktrunk continues to own worktree mechanics; its TOML files do not become model-policy files.

Sources: [explorer actions][explorer-actions], [prepared requests][wt-preparation], [code-review][review-skill], [implementation][implement-skill], [setup questionnaire][setup-skill].

## Implementation order

1. Define selector grammar, active-model semantics, and the configuration contract.
2. Add shared-context resolution and worktree policy parsing.
3. Add active-model capture and typed model forwarding across launch adapters.
4. Add durable launch snapshots and required contract declarations.
5. Convert submit and finish to fresh workers with safe checkpoint and cleanup boundaries.
6. Update recovery, goal dispatch, explorer confirmation, and nested review instructions.
7. Update focused tests and the affected skill references together.

## Focused acceptance checks for implementation

| Area | Required cases |
| --- | --- |
| Resolution | Repository/shared/mixed stores; divergent linked checkouts; absent file; read-only lookup; symlink escape. |
| Parsing | All five phases; defaults; explicit inherit; multiline instructions; invalid TOML/types/version/keys; empty overrides. |
| Alias policy | Same alias maps differently by agent; missing agent entry; reserved inherit; native OMP role and Claude alias; no alias chains. |
| Inheritance | Runtime model switch; session switch; two callers in one directory; stale parent environment; unavailable active identity; cross-agent incompatibility. |
| Launch | Explicit model/provider reaches every muxer path; Herdr outer delimiter; quoted selectors; failure before pane creation for invalid policy. |
| Lifecycle | Five distinct worker runs; no recursive worker launch; one typed result; no duplicate submit/merge after interruption. |
| Finish | Worker outside source cwd; removed-source result; intermediate checkpoint does not consume final result; pending PR; parent closes worker after delivery. |
| Provenance | Policy edit between confirmation and launch; durable instructions after prompt cleanup; requested versus observed model; historical bytes unchanged. |
| Existing consumers | Explorer actions/preparation; recovery and receipt tests; code-review handoff; setup preservation if scaffolding is included. |

Existing scoped test files include muxer `spawn.test.ts`, `tern.test.ts`, `session-context.test.ts`, and `records.test.ts`; shared-context `test/layout.test.ts`; worktree `context-resolution.test.ts`, `delivery-integration.test.ts`, `receipt-diagnostics.test.ts`, `recovery.test.ts`, and `session-preparation.test.ts`; explorer `actions.test.ts`. These are proposed implementation checks, not results from this research.

## Research verification and limits

Primary repository source, contract definitions, playbooks, and existing test source informed these findings. Two read-only researchers covered storage resolution and launch/runtime integration. Their typed result envelopes passed identity/hash checks and received acknowledgements. Both research panes closed. Their resource observations report confirmed shutdown.

No implementation tests ran because this was an investigation. No feature code, ticket, or workflow receipt changed. The final report receives an OKF document check.

Active-model capture for Zot remains unverified. Codex is absent locally. Upstream OMP APIs and roles need installed-version compatibility checks during implementation. No claim here establishes actual model selection merely from launch arguments.

## Sources

[sc-lib]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/lib.ts
[sc-cli]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/cli.ts
[sc-contracts]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/shared-context/scripts/shared-context/contracts.ts
[wt-resolution]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/context-resolution.ts
[wt-manifest]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/contracts.json
[contract-manifest]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/skill-contracts/references/manifest.md
[omp-hook]: ../../mise/conf.d/devtools-agent/bundles/agent-core/hooks/pre/muxer-session.ts
[muxer-session]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/session-context.ts
[claude-hooks]: https://code.claude.com/docs/en/hooks
[omp-api]: https://github.com/can1357/oh-my-pi/blob/main/packages/coding-agent/src/extensibility/extensions/types.ts
[pi-adapter]: ../../mise/conf.d/devtools-agent/bundles/agent-core/extensions/shared-context/pi.ts
[muxer-spawn]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.ts
[muxer-types]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/types.ts
[herdr-launch]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/muxer-herdr.ts
[muxer-index]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/modules/index.ts
[omp-roles]: https://github.com/can1357/oh-my-pi/blob/main/packages/coding-agent/src/config/model-roles.ts
[omp-resolver]: https://github.com/can1357/oh-my-pi/blob/main/packages/coding-agent/src/config/model-resolver.ts
[claude-models]: https://code.claude.com/docs/en/model-config
[zot]: https://github.com/patriceckhart/zot
[wt-skill]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/SKILL.md
[wt-submit]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/submit.md
[wt-finish]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/finish.md
[wt-continue]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/continue.md
[wt-goal]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/goal.md
[wt-diagnostics]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-diagnostics.ts
[wt-phase-context]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-context.ts
[wt-recovery]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/recovery.ts
[wt-inspection]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection.ts
[wt-writer]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/write-result.ts
[wt-source]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/source-transition.ts
[cleanup]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/cleanup-merged/scripts/cleanup-merged.ts
[delivery]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/result-delivery/references/delegated-agent.md
[muxer-run]: ../../mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/muxer-run-v2.json
[wt-receipt]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/contracts/receipt-v4.json
[wt-size]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/receipt-size.ts
[explorer-actions]: ../../mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/actions.ts
[wt-preparation]: ../../mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-preparation.ts
[review-skill]: ../../mise/conf.d/devtools-agent/bundles/matt-pocock/skills/code-review/SKILL.md
[implement-skill]: ../../mise/conf.d/devtools-agent/bundles/matt-pocock/skills/implement/SKILL.md
[setup-skill]: ../../mise/conf.d/devtools-agent/bundles/matt-pocock/skills/setup-matt-pocock-skills/SKILL.md

