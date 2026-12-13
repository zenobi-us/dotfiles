---
blocked_by: 
  - worktree-phase-delegation-01-resolution
id: worktree-phase-delegation-02-policy
parent: worktree-phase-delegation
schemaVersion: tracker-ticket/v2
sequence: 2
title: Resolve phase models, aliases, and instructions
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Provide a worktree-owned policy validator and read-only inspection command. Resolve the model selector and additional instructions for all five phases without launching workers. Keep one authoritative policy source through shared-context.

## Acceptance criteria

- Define and declare worktree-config/v1. Accept defaults and the exact phases start, review, fix, submit, and finish.
- Strings select a configured worktree alias or reserved inherit. Tables select an agent-native model with an optional provider. Alias targets contain native selections for each agent.
- Model precedence is phase selection, then defaults, then caller active identity. Explicit inherit bypasses the configured default model.
- Resolve aliases once. Reject unknown aliases, alias chains, inherit-name collisions, and absent mappings for the selected agent. Preserve native selector values without reinterpretation.
- Append default instructions, then phase instructions, to the standard handoff. An empty phase string adds nothing and does not erase default instructions.
- A missing file selects inheritance with no custom instructions. Unreadable files, malformed TOML, unknown keys or phases, unsupported versions, and invalid types fail explicitly.
- Inspection reports selection provenance, effective custom instructions, and whether runtime identity is still required. It creates no pane, worker, or workflow execution record.
- Read policy from the designated context checkout through the resolver. Retain a config reference and digest for launch preparation.
- Add focused parsing and inspection tests plus configuration examples. Preserve existing unknown-resolution rejection.

## Proposed file changes

Paths are relative to mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/.

- Add the policy parser, validator, read-only inspection entrypoint, and focused tests.
- Add references/contracts/config-v1.json and a configuration reference.
- contracts.json and references/contracts.md: declare configuration ownership and compatibility.
- scripts/context-resolution.ts and scripts/context-resolution.test.ts: accept and validate the new resolver kind.
- scripts/router.ts: expose the policy inspection operation when needed by the selected interface.

Do not launch a worker or claim that a native alias is an observed model during inspection. Runtime capture belongs to the runtime and launch tickets.

## Verification

Exercise all five phases, missing and empty overrides, multiline instructions, native selectors, agent-specific aliases, and each rejection path. Run the real inspection command and assert its policy output and absence of launch effects.

## Comments


- 2026-12-13T11:21:09Z: SUCCESS. Reviewed commit `98def6af3d41114b5d5bdac2d310b25b54ba38a0`, tree `fd59512f1bd950942d0323d460fdd59cec41a420`. [Independent review](../../workflows/worktree-phase-delegation-02-policy/artifacts/reviews/review-review-result-0005.md).