---
title: Session model runtime
type: Reference
---

# Session model runtime

Use `scripts/runtime/live.ts` for live probes. Use `model-state.ts` for identity binding and worker comparison. Worktree policy and portable aliases belong to worktree, not these adapters.

## Verified capabilities

Rows describe inspected version and channel pairs. OMP permits only the listed exact versions. Other adapters retain their existing minimum-version guards. A lifecycle observation is not a live delegation probe.

| Host | Version | Explicit selection | Caller capture | Native aliases | Worker observation | Fresh delegation probe |
| --- | --- | --- | --- | --- | --- | --- |
| OMP | 19.4.9 | Yes | Live extension | `ctx.models.resolve` | Own extension activation | Yes |
| OMP | 19.7.0 | Yes | Live extension | `ctx.models.resolve` | Own extension activation | Yes |
| Pi | 0.83.0 | Yes | Live extension | Unsupported; exact provider/id only | Own extension activation | Yes |
| Claude Code | 2.1.294 | `--model` | SessionStart/PostModelSwitch | Unsupported without session-bound resolver | Own lifecycle activation; routed provider under opt-in | Lifecycle opt-in only |
| Codex | 0.72.0 | app-server model/modelProvider | Unsupported; no owned runtime producer | Unsupported | Unsupported; no activation handoff | Unsupported |
| Zot | 0.4.20 (0ef02f0), protocol 1 | `--provider`/`--model` | before_agent_start interception | Unsupported | Own subprocess/session activation | Unsupported at arbitrary tool boundaries |

Unsupported means the cited channel lacks the required evidence. Binary availability is not capability evidence. Codex protocol research applies only to the inspected release. It does not establish runtime capture support.

## Active-session model semantics

Inheritance captures the caller's current host-selected model immediately before delegation, not its startup default.
A fresh worker reports its own activation and model. Inherited environment cannot establish worker evidence.
Requested aliases, resolved native targets, and observed provider/model remain separate values.
A policy inspection report alone proves none of these runtime observations.

Worktree owns [phase policy and the configuration example](../../../../developer/skills/git/worktree/references/configuration.md).
Agent-adapter maintainers must preserve the capability limits in this reference.
Native CLI model flags do not grant verified capture, release, or work-boundary enforcement.

## Delegation interface

The extension publishes its actual agent, version, session and random activation instance in runtime context. Send that exact identity to `probeRuntime({owner, selection?, expectedRevision?})` immediately before delegation. The native `selection` remains separate from the resolved provider/model. For shell callers, send the same JSON to `scripts/runtime/probe.ts` on stdin.

A Unix socket answers from the live host context. The probe cannot discover a caller from cwd, saved settings or inherited environment. Two activations use different state paths and sockets, even in one directory. Session switches remove the prior activation. Shutdown closes the socket and removes state. Abrupt exits may leave files; they cannot answer a live probe.

Workers publish their own state. Use `verifyWorker(caller, workerState, expectedWorker, selected)` to reject parent identity, session mismatch and model mismatch. The launch owner must establish `expectedWorker` from the fresh worker handshake, not from caller metadata. A missing provider fails exact provider verification. Claude requires the lifecycle opt-in and a known routed provider, as described below.

`ModelSession.onChange` reports selection revisions. `ModelSession.guard` rejects a changed revision. OMP and Pi emit `agent_model_selection_changed` on their event bus. OMP has no Pi `model_select` event. It consumes new explicit `model_change` entries through the public `ctx.sessionManager.getEntries()` journal before each live capture or probe. This preserves A→B→A changes between boundaries. It excludes fallback and prewalk entries, then samples the current model. The public journal snapshot requires a shallow array copy per capture; journal replay processes only new entries. Pi consumes its real `model_select` event. Pi re-emits `session_start` when sessions change; it has no OMP `session_switch` event.

The launch gate below uses these primitives at startup and work boundaries. It preserves completed effects and does not prove provider-internal per-request fallback.

## Lifecycle channels and limits

Claude hooks consume `SessionStart.model`, `PostModelSwitch.to_model` and `SessionEnd.session_id`. They keep the requested alias outside the observed model. Claude does not expose a provider in these payloads; the lifecycle opt-in uses its own routing variables. PostModelSwitch runs asynchronously and cannot prove a synchronous pre-tool selection. Subagent events share the parent session_id; these adapters reject them as worker evidence. Install the owned hooks through `hooks/hooks.json`. The hook checks `claude --version`, not user settings.

Load Zot with `zot --ext <agent-core>/extensions/model-runtime/zot`. The subprocess checks hello_ack protocol/version, but ignores its unbound startup model. It observes only model-bearing before_agent_start interceptions and invalidates state on session boundaries. Zot reruns this interception after a model change. It does not expose a live synchronous model query between interceptions. Host interception failures can preserve the original prompt; they are not launch enforcement. Verified phase launch fails when no supported probe exists.

Codex capture and worker observation are unsupported. The inspected app-server protocol exposes model/modelProvider in thread responses, but this bundle has no owned connection or activation handoff. Protocol fields alone do not prove the caller or worker identity. The runtime rejects Codex observations, including retained state from the former parser. The probe reports unsupported capture before it opens a socket. Explicit native selectors remain separate from capture. Generic native launch forwarding remains outside this ticket.

Lifecycle state expires after five seconds for ordinary consumers. The explicit lifecycle opt-in reads the activation's latest hook record until session end. Retaining a revision baseline across lifecycle hooks does not refresh its model. No adapter treats startup defaults or a global last-used model as current evidence.

## Ownership and retained readers

Muxer-subagents owns `agent-model-state/v1`, declared in `contracts.json`. The definition is `references/contracts/agent-model-state-v1.json`. State contains no credentials or transcript bodies. Readers reject unknown explicit schema versions. Keep immutable snapshots and receipts in their original schema; do not rewrite retained history. Transient files are disposable and never establish launch authorization.

## Primary sources

- **OMP 19.4.9:** [extension context, model facade and lifecycle declarations](https://github.com/can1357/oh-my-pi/blob/v19.4.9/packages/coding-agent/src/extensibility/extensions/types.ts), [live context getter](https://github.com/can1357/oh-my-pi/blob/v19.4.9/packages/coding-agent/src/extensibility/extensions/runner.ts).
- **OMP 19.7.0:** [published package](https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent/v/19.7.0), [public extension and model interfaces](https://github.com/can1357/oh-my-pi/blob/v19.7.0/packages/coding-agent/src/extensibility/extensions/types.ts), [rows and viewport interfaces](https://github.com/can1357/oh-my-pi/blob/v19.7.0/packages/coding-agent/src/extensibility/extensions/render-types.ts), [session journal](https://github.com/can1357/oh-my-pi/blob/v19.7.0/packages/coding-agent/src/session/session-manager.ts).
- **Pi 0.83.0:** [published package](https://www.npmjs.com/package/@earendil-works/pi-coding-agent/v/0.83.0). The inspected distribution exposes `dist/core/extensions/types.d.ts`, `runner.js`, `agent-session.js`, `model-registry.d.ts` and `session-manager.d.ts`.
- **Claude 2.1.294:** [release changelog](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md#21294), [SessionStart and PostModelSwitch payloads](https://code.claude.com/docs/en/hooks), [model selection](https://code.claude.com/docs/en/model-config). The changelog introduces PreModelSwitch and PostModelSwitch in this exact installed version.
- **Codex rust-v0.72.0:** [app-server protocol](https://github.com/openai/codex/blob/rust-v0.72.0/codex-rs/app-server/README.md), [versioned response structures](https://github.com/openai/codex/blob/rust-v0.72.0/codex-rs/app-server-protocol/src/protocol/v2.rs). ThreadStartResponse and ThreadResumeResponse report model/model_provider; TurnStartResponse does not.
- **Zot 0ef02f0:** [protocol and lifecycle documentation](https://github.com/patriceckhart/zot/blob/0ef02f0/docs/extensions.md), [before-start implementation](https://github.com/patriceckhart/zot/blob/0ef02f0/packages/agent/extensions/before_start.go), [session lifecycle implementation](https://github.com/patriceckhart/zot/blob/0ef02f0/packages/agent/extensions/lifecycle.go).

## Verification scope

Version-scoped fixtures exercise the native channel shapes and extension callbacks. The extension fixture runs in a separate process so mocked host packages cannot affect other tests. The probe and Zot protocol entrypoints run as real subprocesses against local fixture hosts. These checks do not claim a live provider-backed session or a paid model request.


## Verified launch

Pass `--selection-file <absolute-json-file>` to `scripts/router.ts spawn`. The API accepts the same value as `SpawnOptions.selection`.

```json
{
  "requested": "small",
  "source": "phase",
  "caller": {"agent": "omp", "version": "19.4.9", "session": "<live-session>", "instance": "<live-activation>"},
  "native": {"model": "@smol"},
  "expected": {"provider": "anthropic", "model": "claude-haiku-4-5"},
  "workerVersion": "19.4.9"
}
```

Use the current context's exact caller identity. Resolve `expected` through its live native registry before constructing this value. `requested` retains the policy selector. `native` retains its native target. `source` is `caller`, `defaults`, or `phase`. Worktree owns policy parsing and portable aliases.

Before allocation, the router probes the caller again and checks the expected native identity. Inheritance requires the same agent and caller model. Cross-agent explicit selection requires exact provider/model IDs. Pi requires exact IDs. OMP resolves native aliases through `ctx.models.resolve`.

Verified OMP workers require 19.4.9 or 19.7.0. Verified Pi workers retain the existing minimum-version guard. Claude can run a verified launch only under lifecycle verification, described below. Codex and Zot fail before run or pane creation: their inspected channels cannot enforce synchronous work-boundary verification. Their native adapters retain supported model arguments, but this does not authorize verified work. Unknown host versions also fail. Omitting `selection` retains the generic session-only launch API; it does not inherit or verify a model. Phase callers must supply a selection.

Selected launches preserve the caller's `XDG_RUNTIME_DIR`, including an empty value. This prevents a muxer daemon from choosing another live runtime namespace.

The selected launch passes only a bootstrap prompt to the agent. The extension reports its own fresh activation and blocks phase handoff until the parent probes that activation and releases it. A missing or broken extension never receives phase instructions. Startup mismatch retains both identities and requires recovery; it does not retry or substitute a model.

The extension checks each tool boundary and agent start. OMP also checks native subagent starts. Pi captures `model_select`. A changed model, provider, revision, or session permanently rejects further tools in that activation. The run reports `failed` with an explicit recovery reason. Preserve actual effects; they cannot be rolled back by this gate. OMP can observe model changes only at its exposed boundaries and live probes. Neither host proves an invisible change that starts and ends between observations, or provider-internal request routing.

`selection.json` uses `muxer-selection/v1`. Immutable `model-startup.json`, `model-released.json`, `model-changed.json`, and `model-failed.json` use `muxer-model-check/v1` when those stages occur. `read <runId>` includes these records. `selectionEvidence` in the spawn result identifies the selection file. Selection and check records survive launch failure and prompt cleanup. Old runs without these files remain readable; historical reads preserve original bytes and never synthesize verification.
## Native worker dependencies

Install the agent-core bundle dependencies before loading verified OMP or Pi workers. From the Dotfiles repository root, run:

```sh
mise exec -- bun install --filter @zenobis/agent-bundle-agent-core --frozen-lockfile --ignore-scripts
```

Workers use the bundle-owned Ajv entry point. Do not add version-qualified package aliases or global dependency links to repair a launch. Selection and handshake records become visible only after their complete bytes are ready. A competing producer cannot replace an existing stage. Malformed retained records remain errors.

## Lifecycle verification

Claude reports its model only through lifecycle hooks: `SessionStart`, `PostModelSwitch` and `SessionEnd`. It has no live probe. A launch can accept that evidence only when the caller opts in for each agent: pass `lifecycle: ["claude"]` to `spawnAgent` or `preflightSelection`. The worktree skill sets it from the `[verification]` table of `worktree.toml`.

With the opt-in, a probe reads the record that the hook last published (`scripts/runtime/lifecycle.ts`). The record must exist for that exact activation; `SessionEnd` and a restart remove it. It resolves only the active model, because no native registry is available.

The hook takes the provider from Claude's own routing variables: `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `CLAUDE_CODE_USE_FOUNDRY`, or `anthropic` without them. A custom `ANTHROPIC_BASE_URL` leaves the provider unknown, so verification fails explicitly.

A verified Claude worker uses the same records as OMP and Pi:

1. `SessionStart` writes the `startup` check after it compares the worker model with the selection.
2. The parent releases the worker after a lifecycle probe.
3. `UserPromptSubmit` waits for the release and checks that the model revision is unchanged. It then moves `phase.txt` to `phase-released.md` and names that file in the prompt context. A failure blocks the prompt and records a `failed` run signal.

Limits: a model change reaches the record only when Claude runs a hook. Nothing stops a tool call after a mid-phase change; the next probe with an expected revision fails instead. The installed Claude plugin must include these hooks.
