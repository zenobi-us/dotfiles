---
title: Runtime review
type: Report
---

# Runtime review

## Identity

Timestamp: 2026-12-13T19:08:40.235Z.

Canonical ticket and tracker ref: tracker/tickets/worktree-phase-delegation-03-runtime.md (local-markdown).

Canonical initiative: tracker/initiatives/worktree-phase-delegation/index.md.

Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.

Source branch: feature/worktree-phase-delegation-03-runtime. Base branch: master.

Frozen source commit: 0b57090a9944d4048c487b3ca8427e3fed6cb5c9.

Frozen source tree: 848967d40399e8a899c856c1bcb75b439454d520.

review_base_commit: aaadb5bb19ac8f8d8d12623b5ee3ff772ff88ad5.

Diff: git diff aaadb5bb19ac8f8d8d12623b5ee3ff772ff88ad5...0b57090a9944d4048c487b3ca8427e3fed6cb5c9.

## Changed scope

- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/pi.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/zot/extension.json
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/zot/main.ts
- mise/conf.d/devtools-agent/bundles/agent-core/hooks/hooks.json
- mise/conf.d/devtools-agent/bundles/agent-core/hooks/pre/muxer-session.ts
- mise/conf.d/devtools-agent/bundles/agent-core/package.json
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/SKILL.md
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/contracts.json
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/agent-model-state-v1.json
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/adapter-fixture.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/channels.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/claude-hook.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/model-state.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/probe.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts

## Producer and consumer contracts

- agent-model-state/v1
- session-bound live probe and model revision guards
- OMP 19.4.9 and Pi 0.83.0 extension lifecycle APIs
- Claude 2.1.294 model lifecycle hooks
- Codex 0.72.0 app-server JSON-RPC response correlation
- Zot 0.4.20 protocol 1 interception
- agent-core package and plugin metadata

Both independent axes reviewed all 20 changed paths. This includes hook-generated marketplace and agent-core plugin versions. NO ADR applies. Generated Herdr integration remains unchanged.

## Checks and limits

The review coordinator ran the three exact frozen integration_checks. All exited 0. The focused runtime/session-context tests passed: 26 tests, 117 assertions. Scoped strict TypeScript passed. The native Claude hook CLI lifecycle fixture passed. The skill-contracts manifest validation also exited 0.

The checksum-bound validation snapshot retains exact argv, cwd, exit codes, frozen identities and owned-axis resource observations: workflows/worktree-phase-delegation-03-runtime/artifacts/snapshots/review-validation-review-result-0005.json.

No whole suite or repository-wide typecheck ran. The broad repository typecheck is known non-green. No provider-backed capture, paid provider request or authenticated browser action ran. OMP/Pi native API fixtures and local probe transports are fixture evidence. Claude lifecycle fixtures do not establish synchronous tool-boundary refresh or provider identity. Codex fixtures exercise owned app-server 0.72.0 response parsing, not an attached TUI. Zot fixtures exercise 0.4.20 interception, not arbitrary current-model queries.

The Standards and Spec reports remain separate below. Their findings are neither merged nor reranked.

## Standards

No blocking Standards findings. Reviewed all 20 frozen paths, including both version metadata updates. NO ADR applies.

Trust boundaries remain explicit: records bind agent/version/session/activation, state filenames hash that identity, and probes query a live activation rather than accepting inherited environment or cwd. Requested selectors remain separate from observed and resolved identities. Revision guards and worker checks reject mismatched selections and parent identity. Runtime files retain no credentials or transcript bodies. Unknown supported-host versions and explicit state schema versions fail closed.

Verified real registration beyond fixtures: devtools-omp/config.yml loads hooks/pre, muxer-session.ts installs the OMP adapter, package.json registers Pi, and hooks/hooks.json registers Claude lifecycle commands. The versioned OMP model facade and installed Pi runner retain live getters. Zot has an explicit executable manifest and documented --ext loading. CodexChannel is an owned-connection library with no production callsite in this patch; this is a capability/consumer coverage limit, not proof of attached-TUI capture.

The host-specific adapters and shared state/transport seam have distinct responsibilities. Minor repeated owner projections do not justify another abstraction. No smell is promoted into a standards blocker. Metadata versions agree, and generated Herdr integration is outside the changed scope.

## Spec

FAILURE. SPEC-01 (high, blocking): Codex capture is advertised but has no runtime producer. At skills/muxer-subagents/scripts/runtime/model-state.ts:33, capabilities("codex", "0.72.0") reports callerCapture:true; line 35 also reports workerObservation:true. Requirement: "implement verified channels, and report unsupported capabilities explicitly"; "Give delegation a session-bound source of current model selection." Yet CodexChannel has only its declaration and runtime.test.ts references (LSP and scoped source search). No registered entrypoint owns an app-server connection, invokes request/response, publishes the resulting state, or exposes its activation to the caller. Consequently the advertised owned-connection capability cannot supply caller or worker evidence through any delivered runtime entrypoint; unit fixtures construct the parser directly. This is missing runtime capture, not ticket 04's generic launch-argument/startup verification. NO ADR. Correction: supply an owned app-server runtime entrypoint and evidence handoff, or explicitly report these capabilities unsupported until such a producer exists. Validation: add a real-entrypoint app-server fixture to runtime.test.ts, then run mise exec -- bun test mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts; verify correlated thread responses reach the caller without direct construction of CodexChannel.

All 20 changed paths were checked, including both version metadata files. OMP/Pi registrations, Claude lifecycle handling, Zot opt-in entrypoint, identity isolation, revisions, aliases and scoped limitations were compared with the canonical ticket/initiative. No additional confirmed Spec blocker. Launch forwarding, policy parsing, portable aliases and enforcement remain ticket 04 scope.

## Axis resources

Both fresh depth-2 axis panes completed typed delivery, passed envelope/hash/scope validation, received acknowledgements, and were closed. Resources were recorded before and after closure. Both launchers and agents are stopped. Their owned node language-server processes remain running; shutdown is pending. No scoped normal shutdown command was available after pane closure. No unapproved signal was sent. Cleanup status does not change the review verdict. Resource identities remain in the checksum-bound validation snapshot.

## Verdict

FAILURE. Standards: 0 findings, no blocking issue. Spec: 1 finding; worst within Spec is SPEC-01 (high).

