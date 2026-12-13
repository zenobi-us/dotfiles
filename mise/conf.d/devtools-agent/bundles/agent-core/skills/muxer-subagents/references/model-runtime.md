---
title: Session model runtime
type: Reference
---

# Session model runtime

Use `scripts/runtime/live.ts` for live probes. Use `model-state.ts` for identity binding and worker comparison. Worktree policy and portable aliases belong to worktree, not these adapters.

## Verified capabilities

Each row applies only to its exact version and channel. Other versions fail explicitly. A lifecycle observation is not a live delegation probe.

| Host | Version | Explicit selection | Caller capture | Native aliases | Worker observation | Fresh delegation probe |
| --- | --- | --- | --- | --- | --- | --- |
| OMP | 19.4.9 | Yes | Live extension | `ctx.models.resolve` | Own extension activation | Yes |
| Pi | 0.83.0 | Yes | Live extension | Unsupported; exact provider/id only | Own extension activation | Yes |
| Claude Code | 2.1.294 | `--model` | SessionStart/PostModelSwitch | Unsupported without session-bound resolver | Own lifecycle activation; provider unavailable | Unsupported |
| Codex | 0.72.0 | app-server model/modelProvider | Unsupported; no owned runtime producer | Unsupported | Unsupported; no activation handoff | Unsupported |
| Zot | 0.4.20 (0ef02f0), protocol 1 | `--provider`/`--model` | before_agent_start interception | Unsupported | Own subprocess/session activation | Unsupported at arbitrary tool boundaries |

Unsupported means the cited channel lacks the required evidence. Binary availability is not capability evidence. Codex protocol research applies only to the inspected release. It does not establish runtime capture support.

## Delegation interface

The extension publishes its actual agent, version, session and random activation instance in runtime context. Send that exact identity to `probeRuntime({owner, selection?, expectedRevision?})` immediately before delegation. The native `selection` remains separate from the resolved provider/model. For shell callers, send the same JSON to `scripts/runtime/probe.ts` on stdin.

A Unix socket answers from the live host context. The probe cannot discover a caller from cwd, saved settings or inherited environment. Two activations use different state paths and sockets, even in one directory. Session switches remove the prior activation. Shutdown closes the socket and removes state. Abrupt exits may leave files; they cannot answer a live probe.

Workers publish their own state. Use `verifyWorker(caller, workerState, expectedWorker, selected)` to reject parent identity, session mismatch and model mismatch. The launch owner must establish `expectedWorker` from the fresh worker handshake, not from caller metadata. A missing provider fails exact provider verification. Claude therefore cannot prove an exact provider/model launch through these hooks.

`ModelSession.onChange` reports selection revisions. `ModelSession.guard` rejects a changed revision. OMP and Pi emit `agent_model_selection_changed` on their event bus. OMP has no Pi `model_select` event: it checks the live model at tool, agent-start, subagent-start and session boundaries, and on each probe. Pi consumes its real `model_select` event. Pi re-emits `session_start` when sessions change; it has no OMP `session_switch` event.

Ticket 04 must guard each work boundary and stop on a changed selection. These primitives do not enforce startup authorization or launch arguments. They cannot stop effects that already occurred. They do not prove invisible provider-internal per-request fallback.

## Lifecycle channels and limits

Claude hooks consume `SessionStart.model`, `PostModelSwitch.to_model` and `SessionEnd.session_id`. They keep the requested alias outside the observed model. Claude does not expose a provider here. PostModelSwitch runs asynchronously and cannot prove a synchronous pre-tool selection. Subagent events share the parent session_id; these adapters reject them as worker evidence. Install the owned hooks through `hooks/hooks.json`. The hook checks `claude --version`, not user settings.

Load Zot with `zot --ext <agent-core>/extensions/model-runtime/zot`. The subprocess checks hello_ack protocol/version, but ignores its unbound startup model. It observes only model-bearing before_agent_start interceptions and invalidates state on session boundaries. Zot reruns this interception after a model change. It does not expose a live synchronous model query between interceptions. Host interception failures can preserve the original prompt; they are not launch enforcement. Ticket 04 must fail when no verified probe exists.

Codex capture and worker observation are unsupported. The inspected app-server protocol exposes model/modelProvider in thread responses, but this bundle has no owned connection or activation handoff. Protocol fields alone do not prove the caller or worker identity. The runtime rejects Codex observations, including retained state from the former parser. The probe reports unsupported capture before it opens a socket. Explicit native selectors remain separate from capture. Generic native launch forwarding remains outside this ticket.

Lifecycle state expires after five seconds for consumers. Retaining a revision baseline across lifecycle hooks does not refresh its model. No adapter treats startup defaults or a global last-used model as current evidence.

## Ownership and retained readers

Muxer-subagents owns `agent-model-state/v1`, declared in `contracts.json`. The definition is `references/contracts/agent-model-state-v1.json`. State contains no credentials or transcript bodies. Readers reject unknown explicit schema versions. Keep immutable snapshots and receipts in their original schema; do not rewrite retained history. Transient files are disposable and never establish launch authorization.

## Primary sources

- **OMP 19.4.9:** [extension context, model facade and lifecycle declarations](https://github.com/can1357/oh-my-pi/blob/v19.4.9/packages/coding-agent/src/extensibility/extensions/types.ts), [live context getter](https://github.com/can1357/oh-my-pi/blob/v19.4.9/packages/coding-agent/src/extensibility/extensions/runner.ts).
- **Pi 0.83.0:** [published package](https://www.npmjs.com/package/@earendil-works/pi-coding-agent/v/0.83.0). The inspected distribution exposes `dist/core/extensions/types.d.ts`, `runner.js`, `agent-session.js`, `model-registry.d.ts` and `session-manager.d.ts`.
- **Claude 2.1.294:** [release changelog](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md#21294), [SessionStart and PostModelSwitch payloads](https://code.claude.com/docs/en/hooks), [model selection](https://code.claude.com/docs/en/model-config). The changelog introduces PreModelSwitch and PostModelSwitch in this exact installed version.
- **Codex rust-v0.72.0:** [app-server protocol](https://github.com/openai/codex/blob/rust-v0.72.0/codex-rs/app-server/README.md), [versioned response structures](https://github.com/openai/codex/blob/rust-v0.72.0/codex-rs/app-server-protocol/src/protocol/v2.rs). ThreadStartResponse and ThreadResumeResponse report model/model_provider; TurnStartResponse does not.
- **Zot 0ef02f0:** [protocol and lifecycle documentation](https://github.com/patriceckhart/zot/blob/0ef02f0/docs/extensions.md), [before-start implementation](https://github.com/patriceckhart/zot/blob/0ef02f0/packages/agent/extensions/before_start.go), [session lifecycle implementation](https://github.com/patriceckhart/zot/blob/0ef02f0/packages/agent/extensions/lifecycle.go).

## Verification scope

Version-scoped fixtures exercise the native channel shapes and extension callbacks. The extension fixture runs in a separate process so mocked host packages cannot affect other tests. The probe and Zot protocol entrypoints run as real subprocesses against local fixture hosts. These checks do not claim a live provider-backed session or a paid model request.

