---
title: Runtime review
type: Report
---

# Runtime review

## Identity

Timestamp: 2026-12-13T21:03:53.556Z.

Canonical ticket and tracker ref: tracker/tickets/worktree-phase-delegation-03-runtime.md (local-markdown).

Canonical initiative: tracker/initiatives/worktree-phase-delegation/index.md.

Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.

Source workspace: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/feature-worktree-phase-delegation-03-runtime.

Source branch: feature/worktree-phase-delegation-03-runtime. Base branch: master.

Frozen source commit: 19a231a336786c9f48acfbc977f9a1045f1ee699.

Frozen source tree: cfe7e1262658b9bc6ebf0d4b40ac2163c04f3146.

review_base_commit: f4dde2cf088a28fd8b9356633331d8dc20711540.

Diff: git diff f4dde2cf088a28fd8b9356633331d8dc20711540...19a231a336786c9f48acfbc977f9a1045f1ee699.

Source commits: 0b57090a9944d4048c487b3ca8427e3fed6cb5c9 and 19a231a336786c9f48acfbc977f9a1045f1ee699.

## Changed scope

- **Path:** mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/pi.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/zot/extension.json
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/zot/main.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/hooks/hooks.json
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/hooks/pre/muxer-session.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/package.json
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/SKILL.md
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/contracts.json
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/contracts/agent-model-state-v1.json
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/adapter-fixture.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/channels.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/claude-hook.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/model-state.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/probe.ts
- **Path:** mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts

## Producer and consumer contracts

- **Contract:** agent-model-state/v1
- **Contract:** session-bound live probe and model revision guards
- **Contract:** OMP 19.4.9 and Pi 0.83.0 extension lifecycle APIs
- **Contract:** Claude 2.1.294 model lifecycle hooks
- **Contract:** Codex 0.72.0 explicitly unsupported capture and worker observation
- **Contract:** Zot 0.4.20 protocol 1 interception
- **Contract:** agent-core package and plugin metadata

Both independent axes reviewed all 20 changed paths, including generated marketplace and plugin versions. NO ADR applies. Generated Herdr integration remains unchanged.

## Coordination

The source and publication checkouts share the same Git common directory. The authoritative start is workflows/worktree-phase-delegation-03-runtime/events/review-0011.yaml. Its coordination snapshot reports no direct blockers or reservations. The current owner has scoped approval. Overlap is cleanup-only. Historical missing checkouts, divergent ticket copies, unknown scopes and malformed goal events leave inventory incomplete. No concrete runtime resource conflict is established. Unrelated streams remain unchanged. Base movement alone does not invalidate this frozen source review. Integration with a later base requires its own compatibility checks.

## Checks and limits

The coordinator ran every exact integration check after both axes completed. All three exited 0. The focused runtime/session-context tests passed: 27 tests, 121 assertions. The native Claude lifecycle CLI fixture passed. Strict scoped TypeScript passed. The additional skill-contracts validation exited 0.

Exact recorded integration checks:

```json
[
  {
    "argv": [
      "mise",
      "exec",
      "--",
      "bun",
      "test",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/session-context.test.ts"
    ]
  },
  {
    "argv": [
      "bash",
      "-c",
      "set -euo pipefail\nR=$(mktemp -d /tmp/amr-native-XXXXXX)\ntrap 'rm -rf \"$R\"' EXIT\nexport XDG_RUNTIME_DIR=\"$R\"\nHOOK=mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/claude-hook.ts\nprintf '%s\\n' '{\"hook_event_name\":\"SessionStart\",\"session_id\":\"native-hook-fixture\",\"model\":\"claude-sonnet-5\"}' | mise exec -- bun \"$HOOK\"\nprintf '%s\\n' '{\"hook_event_name\":\"PostModelSwitch\",\"session_id\":\"native-hook-fixture\",\"from_model\":\"claude-sonnet-5\",\"to_model\":\"claude-opus-5\",\"requested_model\":\"opus\"}' | mise exec -- bun \"$HOOK\"\njq -se 'map(select(has(\"observed\"))) | length == 1 and .[0].observed.model == \"claude-opus-5\" and .[0].observed.provider == null and .[0].revision == 2' \"$R\"/agent-model-runtime/*.json\nprintf '%s\\n' '{\"hook_event_name\":\"SessionEnd\",\"session_id\":\"native-hook-fixture\"}' | mise exec -- bun \"$HOOK\"\ntest -z \"$(find \"$R\" -type f -print -quit)\"\njq -e '.hooks.SessionStart and .hooks.PostModelSwitch and .hooks.SessionEnd' mise/conf.d/devtools-agent/bundles/agent-core/hooks/hooks.json\nzot --version\nzot --help | grep -E -- '--model|--provider|--ext'\nclaude --version\nclaude --help | grep -A 2 -- '--model'\n"
    ]
  },
  {
    "argv": [
      "node_modules/typescript/bin/tsc",
      "--noEmit",
      "--target",
      "esnext",
      "--module",
      "esnext",
      "--moduleResolution",
      "bundler",
      "--allowImportingTsExtensions",
      "--strict",
      "--skipLibCheck",
      "--types",
      "bun",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/model-state.ts",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/live.ts",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/channels.ts",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/claude-hook.ts",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/probe.ts",
      "mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts",
      "mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/pi.ts",
      "mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/zot/main.ts"
    ]
  }
]
```

Each checksum-bound check artifact retains full stdout/stderr, exact argv, cwd, exit code and frozen source identity:

- **Check 1:** workflows/worktree-phase-delegation-03-runtime/artifacts/snapshots/review-check-1-review-result-0012.json; exit 0.
- **Check 2:** workflows/worktree-phase-delegation-03-runtime/artifacts/snapshots/review-check-2-review-result-0012.json; exit 0.
- **Check 3:** workflows/worktree-phase-delegation-03-runtime/artifacts/snapshots/review-check-3-review-result-0012.json; exit 0.
- **Check 4:** workflows/worktree-phase-delegation-03-runtime/artifacts/snapshots/review-check-4-review-result-0012.json; exit 0.

The validation and owned-axis shutdown snapshot is workflows/worktree-phase-delegation-03-runtime/artifacts/snapshots/review-validation-review-result-0012.json.

The focused tests exercise model switches after startup, session switches, same-cwd callers, stale parent metadata, missing identity, native aliases, unsupported versions and selection-change signaling. Codex fixtures reject unsupported construction, publication, retained reads, worker verification and probe execution.

OMP 19.4.9 and Pi 0.83.0 evidence uses version-scoped host API fixtures and real local socket probes. It does not prove a provider-backed session. Claude 2.1.294 lifecycle input lacks provider identity and synchronous tool-boundary refresh. Zot 0.4.20 (0ef02f0) evidence uses the real subprocess protocol with fixture frames; arbitrary tool-boundary refresh is unsupported. Codex 0.72.0 capture and worker observation remain explicitly unsupported. Research protocol fields do not establish a runtime producer. Unsupported host versions fail explicitly.

No whole suite, repository-wide typecheck, paid/provider request or authenticated-browser call ran. No source, test, configuration or generated metadata changed during review. Launch forwarding, worktree policy and phase enforcement belong to later tickets. Provider-internal request routing remains outside the proof boundary.

## Standards

No documented-standard violations or actionable heuristic smells found in the 20 changed paths. Reviewed the complete pinned diff against AGENTS.md, CONTEXT-MAP.md, CONTEXT.md, the domain rules, applicable engineering guidance, and all twelve smell categories. NO ADR applies. Runtime state, native adapters, lifecycle transport, and policy ownership remain separate. Host-specific APIs remain distinct. The contract has one declared owner and definition. The skill uses a conditional reference pointer for runtime details. Marketplace and plugin versions agree. The current change removes the unused Codex producer and reports capture and worker observation as unsupported. This Standards result does not replace the independent Spec result or coordinator checks.

## Spec

No confirmed Spec findings. All 20 changed paths were compared with the canonical runtime ticket and initiative, including generated plugin versions. NO ADR applies. SPEC-01 is resolved: Codex 0.72.0 reports caller capture and worker observation unsupported, removes the unused parser, and rejects construction, publication, retained reads, worker verification and live probes. This follows the prior review’s permitted unsupported-capability correction. OMP and Pi use separate lifecycle APIs and session-bound live probes. State separates agent, version, session and activation; model revisions, alias resolution and worker comparison remain explicit. Claude and Zot expose scoped lifecycle observations with documented freshness, provider and live-probe limits. No policy parsing, launch forwarding, phase enforcement or generated Herdr integration was added. No additional missing requirement, incorrect implementation or scope creep was confirmed.

## Findings

None. Standards: 0 findings. Spec: 0 findings. The prior SPEC-01 is resolved for this source through honest unsupported-capability reporting.

## Axis shutdown

Fresh Standards run 8a807171-56c5-40d4-a3c9-b5a1181278f2 and Spec run 2a47069e-f241-40c2-b021-acdb5bc5d1f0 returned typed review-axis/v1 results. The coordinator verified envelopes, hashes, frozen identities and all 20 scope paths before acknowledgement. It captured owned resources before closure and after closure. Both panes closed. Both resource observers report confirmed shutdown. No owned service remains pending. No unrelated or tool-managed process was signaled. The parent owns closure of this coordinator pane after receipt validation.

## Verdict

SUCCESS. Standards: 0 findings, no blocking issue. Spec: 0 findings, no blocking issue. This verdict binds only to the frozen source commit and tree above.

