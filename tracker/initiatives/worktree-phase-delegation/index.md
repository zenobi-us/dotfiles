---
id: worktree-phase-delegation
schemaVersion: tracker-initiative/v2
title: Configure worktree phase delegation
type: Concept
---

## Problem Statement

Delegated worktree sessions use agent startup defaults instead of the caller's active model. Users cannot select phase models or add phase instructions through one project policy. Submit and finish also lack the same independent-session contract as start, review, and fix.

## Solution

Add an optional worktree.toml policy in the active alignment store. Resolve its location through shared-context. Keep policy parsing in worktree and session mechanics in muxer-subagents. Apply the policy to start, review, fix, submit, and finish. Run each phase in a fresh authorized session. Keep tasks, goal preparation, and goal coordination in the caller session.

## Success criteria

- Resolve the policy through repository, shared, and mixed storage routes without initializing storage during reads.
- Select a model for each phase and append default and phase instructions to its standard handoff.
- Without a model override, inherit the caller's active session-selected model at dispatch time. Never substitute an agent startup default.
- Support portable aliases such as small with separate native targets for each agent.
- Reject unavailable inheritance, unsupported mappings, malformed policy, and selected-model mismatches explicitly.
- Verify the worker's selected model before phase work. Preserve requested and observed identities separately.
- Run all five phases in distinct fresh sessions without recursive worker dispatch.
- Preserve approval gates, exact reviewed-source identity, independent review, and result validation.
- Reconcile interrupted publication and integration without duplicate effects.
- Deliver finish results after source removal and record worker shutdown separately from source cleanup.
- Apply the same policy through explorer, goal, and nested review entrypoints.
- Preserve durable policy evidence and verify user documentation against delivered behavior.

## User Stories

1. As a user, I can assign more capable models to implementation and review, and smaller models to routine publication work.
2. As a maintainer, I can add project and phase instructions without editing installed skills.
3. As a caller, I can delegate work without losing my current model selection.
4. As an operator, I can recover a failed phase without repeating a successful push, pull request, or merge.
5. As a reviewer, I can identify the policy and selected model that governed each phase attempt.

## Implementation Decisions

Resolve docs/agents/worktree.toml through the existing alignment route. Add a typed worktree-config resolver kind; do not add an independent storage route. A missing file means caller-model inheritance and no custom instructions. An unreadable or invalid file is an error.

Worktree owns worktree-config/v1 and its validator. Use the five exact phase names. Model precedence is phase selection, then defaults, then the caller's active model. Explicit inherit selects the caller's active model even when defaults name another model.

Strings select a configured worktree alias or reserved inherit. Tables select native model and optional provider values. Alias entries contain native targets for each agent. Reject unknown aliases, alias chains, reserved-name collisions, and missing agent mappings. Preserve native selectors such as OMP @smol and Claude haiku. Native default selectors are not active-model inheritance.

Append default instructions, then phase instructions, to the standard handoff. Custom instructions do not remove phase authorization, source identity, validation, result, or cleanup requirements. Use inline multiline TOML instructions in the initial contract. Do not add instruction-file imports.

Capture active model identity through agent-specific runtime adapters. Bind it to agent and session identity, not cwd. Refresh it at supported model/session changes and delegation boundaries. Inheritance means the session-selected model, not a temporary per-turn backend fallback. Verify installed-version capabilities for each adapter. Complete Codex and Zot investigation before claiming their capabilities. Fail explicitly for unsupported cases; never guess from saved defaults.

Pass resolved model selection through the common launch API and native agent adapters. Cover all supported muxers, including Herdr TUI's direct agent launch and its argument delimiter. Preserve quoting, focus, compatibility checks, completion, and owned-resource rules.

Use a startup handshake before phase work. Compare the observed worker model with the resolved expectation. Stop on mismatch without automatic model substitution. If the selected model changes during execution, prevent further phase work and preserve effects for recovery. Do not claim proof of the backend that served every request.

Separate phase dispatch from worker execution. Bind worker execution to explicit authorization and assigned result context. Each phase uses parent start, fresh worker, typed result, parent validation, acknowledgement, and closure. Intermediate finish checkpoints do not consume the final result slot.

Run finish from a surviving designated context checkout. Keep execution cwd separate from reviewed-source identity. Validate removed-source results through frozen Git objects and durable authorization. Preserve busy-process cleanup guards. The parent observes worker shutdown after result delivery.

Retain a durable launch-policy snapshot with config reference/hash, phase, caller identity, requested selector, selected agent, native target, effective custom instructions, and observed worker identity when available. Store large content in workflow artifacts and reference it from bounded receipts. Version changed persistent contracts and retain historical bytes and readers.

Treat explorer-created chats as coordinator entrypoints. Include policy identity in prepared launch confirmation. Pass the review model into nested reviewers. Implementation-local review does not replace the independent review phase.

## Testing Decisions

Use focused owner tests and complete consumer-visible paths. Cover storage routes, divergent linked checkouts, missing and invalid policy, symlink escapes, all five phases, precedence, aliases, instructions, and no-write resolution.

Cover runtime model/session changes, concurrent callers in one directory, stale parent metadata, unsupported capabilities, cross-agent incompatibility, and native aliases. Verify model/provider arguments on every launch route and reject invalid policy before resource allocation.

Cover startup mismatch, mid-session selection change, distinct worker identities, recursive-launch prevention, interrupted submit and finish, pending pull requests, removed source, checkpoint delivery, resource shutdown, and immutable launch evidence. Preserve historical records.

Verify explorer confirmation, goal dispatch accounting, and nested review behavior. Verify documentation commands, examples, links, and actual website rendering where website content changes. Keep essential instructions in each implementation ticket. Use the final documentation ticket for completeness and consistency.

## Out of Scope

- Implement these tickets during ticket publication.
- Make submit mandatory for direct integration workflows.
- Change Worktrunk into a model-policy owner or weaken its busy-process guards.
- Add setup scaffolding, instruction imports, layered policy files, alias chains, or automatic model fallback.
- Rewrite historical tracker or workflow records.
- Prove provider-internal per-request routing that the runtime does not expose.
- Create a new documentation website.

## Research

[Cross-skill impact report](../../../docs/research/worktree-delegation-config-impact.md) records primary-source evidence, risks, and focused acceptance cases. Recheck source paths before implementation because the repository can change.

## Approval

The user approved this new initiative, the seven group tickets, the final documentation ticket, and the proposed direct blockers in this conversation. The implementation file notes preserve the user's requested breakdown.

## Comments

## Tickets

- [Resolve worktree configuration through shared-context](../../tickets/worktree-phase-delegation-01-resolution.md)
- [Resolve phase models, aliases, and instructions](../../tickets/worktree-phase-delegation-02-policy.md)
- [Capture and verify active session models](../../tickets/worktree-phase-delegation-03-runtime.md)
- [Launch workers with verified model selections](../../tickets/worktree-phase-delegation-04-launch.md)
- [Dispatch all five phases into fresh sessions](../../tickets/worktree-phase-delegation-05-sessions.md)
- [Recover delegated phases and finish after source removal](../../tickets/worktree-phase-delegation-06-recovery.md)
- [Apply delegation policy through explorer, goal, and review entrypoints](../../tickets/worktree-phase-delegation-07-entrypoints.md)
- [Document and verify phase delegation configuration](../../tickets/worktree-phase-delegation-08-documentation.md)

