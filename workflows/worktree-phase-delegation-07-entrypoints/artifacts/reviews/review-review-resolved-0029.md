# Independent review: resolved entrypoint candidate

## Verdict

SUCCESS. This usable review has no blocking findings. Standards: 0 findings, worst none. Spec: 0 findings, worst none.

Timestamp: 2026-12-17T00:37:40.205Z. This review does not approve integration, publication, tracker completion, or source removal.

## Scope

Ticket: tracker/tickets/worktree-phase-delegation-07-entrypoints.md. Backend: local-markdown.
Initiative: tracker/initiatives/worktree-phase-delegation/index.md.
Source branch: resolve/worktree-phase-delegation-07-entrypoints. Base branch: master.
Candidate commit: cb2d8334511f4f63cd536da864db7e1c18c9155c.
Candidate tree: 9ef6ba7705f3befa9796550775423cc832de3ed0.
review_base_commit: 0478028a7df249e285c8d40dd9fd630585ba4ed6.
Source checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.worktrees/resolve-worktree-phase-delegation-07-entrypoints.
Publication checkout: /run/media/zenobius/Store/Projects/Mine/Github/Dotfiles.

Exact comparison:

```sh
git diff 0478028a7df249e285c8d40dd9fd630585ba4ed6...cb2d8334511f4f63cd536da864db7e1c18c9155c
```

The comparison uses only frozen commits. The preserved original source is 2ce38ec4924bd3d130212d78b3182dfbd656cae5. Its historical SUCCESS is not this review's verdict.

Commits: cb2d8334 resolved merge; 2ce38ec4 inspected OMP UI releases; efb564cd empty runtime namespace; a5afef01 native OMP UI; 15278697 entrypoint feature.

### changed_scope

- bun.lock
- mise/conf.d/devtools-agent/bundles/.claude-plugin/marketplace.json
- mise/conf.d/devtools-agent/bundles/agent-core/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/omp.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/model-runtime/pi.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/actions.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/actions.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/explorer.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/explorer.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/host.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/host.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/index.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/modal.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/onboarding.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/queues-modal.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/terminal-text.ts
- mise/conf.d/devtools-agent/bundles/agent-core/package.json
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/references/model-runtime.md
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/adapter-fixture.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/extension-probe.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/model-state.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/omp-context.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/worker-fixture.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts
- mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/dispatch.md
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/goal.md
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/dispatch.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/entrypoint-checks.fixture.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/entrypoint-policy.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.fixture.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-actions.test.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-actions.ts
- mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-preparation.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/.claude-plugin/plugin.json
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/code-review/SKILL.md
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/code-review/scripts/prepare-review.ts
- mise/conf.d/devtools-agent/bundles/matt-pocock/skills/implement/SKILL.md

### affected_contracts

- PhaseConfirmation and canonical explorer policy freshness
- agent-model-state/v1 activation binding and runtime namespace
- muxer-selection/v1 strict-live default and opt-in Claude lifecycle verification
- worktree-config/v1, worktree-launch-policy/v1 and phase authorization
- goal accounting, independent nested review, native OMP host adapter

No applicable ADR governs these changes. The indexed Pi Ink cleanup ADR is unrelated. Findings, if present, would use NO ADR.

## Standards

Standards: no findings. I found no documented-standard breach or actionable baseline smell in the complete 40-path candidate diff.

Reviewed candidate cb2d8334511f4f63cd536da864db7e1c18c9155c, tree 9ef6ba7705f3befa9796550775423cc832de3ed0, against frozen base 0478028a7df249e285c8d40dd9fd630585ba4ed6. I read both complete specification texts and the merge-resolution evidence.

Coverage included canonical explorer preparation, policy-bound confirmation, coordinator preservation, and phase dispatch. I examined the merged runtime producers and consumers, shared OMP activation, event-bus capture, journal handling, and shutdown. I also examined exact OMP version guards, runtime-namespace forwarding, native UI adaptation, goal-accounting instructions, and nested reviewer selection. The review included affected tests and persistent-contract ownership.

Standards sources were the supplied AGENTS.md, repository context documents, and candidate code-review and muxer-subagents skills. I also used their runtime and worktree dispatch/playbook references. The smell baseline produced no evidence-backed finding.

Limits: this was a read-only static review. I ran no tests, native host sessions, or interactive UI checks. The caller owns scoped validation. Historical SUCCESS and recorded test results do not establish a new verdict for this candidate.

## Spec

No Spec findings. No blocking or nonblocking requirement violation, wrong implementation, or unrequested scope expansion was established.

Reviewed the complete 40-path diff from frozen base 0478028a7df249e285c8d40dd9fd630585ba4ed6 to candidate cb2d8334511f4f63cd536da864db7e1c18c9155c, against the complete entrypoints ticket and delegation initiative. Reviewed merged implementations, focused tests, conflict resolutions, and affected contracts.

Coverage included canonical explorer record and policy loading; policy, route, caller activation, model and revision confirmation; all five phase handoffs; goal reservation identity propagation and approval boundaries; selected-model preparation for both review axes; depth and concurrency instructions; separate implementation-local and independent review evidence; shared OMP host/worker activation; event-bus probing, journal capture and shutdown; exact OMP releases; absent and empty runtime namespaces across five muxers; strict-live defaults and explicit Claude lifecycle opt-in; native OMP UI imports and public viewport/custom-component interfaces; retained manifest versions.

Unsupported nested runtime channels fail explicitly rather than silently using a default model. Accepted base changes were not treated as scope expansion.

Limitations: this axis performed static review only. It did not run tests, launch workers, or exercise the interactive UI. The parent owns scoped verification and final source-bound acceptance. Historical SUCCESS and the resolution assessment were context, not proof of this candidate.

## Resolution and compatibility assessment

The review includes the actual merged code, focused tests, and all combined conflict-resolution hunks. The assessment artifact informed investigation; it did not establish correctness.

- **OMP activation:** extensions/model-runtime/omp.ts retains the shared host/worker runtime singleton and runtime return value. It also retains explorer event-bus capture, latest context, session journal processing, and context clearing at shutdown. Fresh runtime adapter and selected-launch checks cover both inspected releases and host/worker activation equality.
- **Runtime namespace:** selected launches forward absent and empty XDG_RUNTIME_DIR as an explicit empty namespace. Fresh tests cover both cases across Herdr, Herdr-app, Tern, tmux, and Zellij.
- **Policy confirmation:** phase-dispatch.ts resolves canonical policy once before selecting the verification channel. It fills inherited selection from the fresh caller, then validates the effective row against explorer confirmation before publication or launch. Fresh checks cover canonical source divergence, stale routes/policy, model changes and roundtrips, all five actions, and released nested reviewers.
- **Verification policy:** strict live verification remains the default. Claude lifecycle verification requires explicit policy opt-in. It is weaker, last-hook evidence; this review makes no synchronous Claude tool-guard claim. Lifecycle, policy, selection and launcher consumer checks passed.
- **Native UI:** the explorer host adapter and its consumers match the originally reviewed source byte-for-byte. Exact OMP version guards retain 19.4.9 and 19.7.0. Current input, resizing, filtering, cancellation, modal and explorer consumer checks passed.
- **Bundle metadata:** marketplace and manifests agree: agent-core 0.1.68, developer 0.2.118, matt-pocock 0.1.42. Higher accepted versions remain intact.

The candidate retains both original-source and reconciled-master ancestry. The reconciled master parents are eebfa72509e9a6e908f22ecb01eb5c9ac3b7d715 and dc1891e972f5b5544dfae4ecadca6d9c70b7e4c0. The candidate parents are the original source and frozen review base. Fresh evidence confirms the exact clean candidate and common Git directory. No source or base ref changed during this review.

The supplied coordination snapshot reports no target hard blockers or reservations. Recovery-05 overlaps worktree paths; the fresh phase, policy, authorization and launcher checks cover these concrete interfaces. These checks do not establish compatibility with unknown scopes or historical goal errors. Accepted base Tern, Git-agent, configuration and Claude changes are not source scope creep. Unrelated resources and user changes remain untouched.

## Review checks

### integration_checks

```sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-actions.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/session-preparation.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/phase-dispatch.test.ts mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/policy.test.ts mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/actions.test.ts mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/host.test.ts mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/explorer.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/runtime.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-launch.test.ts mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/modal.test.ts mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/onboarding.test.ts mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/queues-modal.test.ts mise/conf.d/devtools-agent/bundles/agent-core/extensions/pi-shared-context/explorer-features.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/runtime/lifecycle.test.ts
```

```sh
mise exec -- bun test mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/selection-publication.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/spawn.test.ts mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/scripts/launch.test.ts
```

```sh
mise exec -- bun run --cwd mise/conf.d/devtools-agent/bundles/agent-core typecheck
```

All three commands ran freshly against candidate cb2d8334511f4f63cd536da864db7e1c18c9155c and tree 9ef6ba7705f3befa9796550775423cc832de3ed0. No source edits occurred.

| Check | Result |
| --- | --- |
| Producer and consumer tests | 181 passed; 0 failed; 2329 assertions; 14 scoped files |
| Launcher consumer tests | 56 passed; 0 failed; 212 assertions; 3 scoped files |
| Agent-core manifest typecheck | Exit 0 |

Full immutable logs: [producer consumers](../evidence/review-resolved-0029/producer-consumers.log), [launcher consumers](../evidence/review-resolved-0029/launcher-consumers.log), [typecheck](../evidence/review-resolved-0029/typecheck.log). Exact commands and source bindings: [validation results](../evidence/review-resolved-0029/validation-results.json).

### Fresh independent reviewer selection

Both axes used new OMP 19.7.0 processes at depth two through verified Tern launches. Both inherited openai-codex/gpt-6.1-sol, revision 1, from this authorized review worker. Their startup, release and fresh live probes matched. The sessions differ from the parent and each other. Two child slots were used; no recursive phase launch occurred.

- **Standards:** run 75239914-9505-4f79-914f-df7d1f8f1235; session 01a28169-b9ef-7788-83a5-1674febb0817. [Model evidence](../evidence/review-resolved-0029/standards-model-evidence.json). [Confirmed shutdown](../evidence/review-resolved-0029/standards-shutdown.json).
- **Spec:** run 1e8ebc65-a926-4c0a-a31f-50b7d4234ae3; session 01a28169-b9f2-7654-9e69-2947829d90bf. [Model evidence](../evidence/review-resolved-0029/spec-model-evidence.json). [Confirmed shutdown](../evidence/review-resolved-0029/spec-shutdown.json).

Both prose deliveries passed schema, run, operation and checksum validation. Both were acknowledged after inspection. Only their owned panes were closed. The owning resource observer confirms all recorded child processes stopped. This review used no LSP server or long-lived service.

### Retained native evidence and limits

This review did not repeat native explorer interactions. It freshly verified all 60 fix-manifest files and all 143 parent-manifest files. Every SHA-256 and byte count matched. The complete explorer UI directory is unchanged from the originally reviewed source. [Fresh hash and identity proof](../evidence/review-resolved-0029/retained-evidence-validation.json).

The retained native OMP 19.7.0 evidence covers genuine confirmation for start, review, fix, submit and finish, plus five distinct live-verified authorized workers. It covers policy changes while confirmation is open and after Yes. The initiating session kept its provider, model and revision. These are retained observations, not new native runs of the resolved candidate.

Each acceptance worker deliberately returned blocked before product or publication operations. Synthetic history supplied eligibility only. Observers retained genuine prompts and prevented autonomous coordinator tools. This evidence proves native entrypoint and startup behavior, not successful lifecycle completion. It makes no native mouse or pixel-audit claim. Current fixture checks cover the changed runtime and policy seams; current nested reviewers supply fresh real model-selection evidence.

Previous findings STD-1 and S1 identified the unusable native explorer path at 15278697. The host fix and checksum-verified genuine native evidence resolve that gap. The earlier FAILURE and SUCCESS remain bound only to their original source identities. This new verdict follows separate independent review of the resolved candidate.

## Next step

The dispatcher must validate this result and its artifacts, then observe and close this phase worker. Any later phase requires its own policy and authorization checks. This review performs no integration, push, tracker mutation, source cleanup, parent closure, or acknowledgement of its own phase result.

Standards: 0 findings, worst none. Spec: 0 findings, worst none.

