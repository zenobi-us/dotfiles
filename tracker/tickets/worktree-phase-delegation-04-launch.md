---
blocked_by: 
  - worktree-phase-delegation-02-policy
  - worktree-phase-delegation-03-runtime
id: worktree-phase-delegation-04-launch
parent: worktree-phase-delegation
schemaVersion: tracker-ticket/v2
sequence: 4
title: Launch workers with verified model selections
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Launch independent workers through the common delegation API with the resolved model and provider. Verify the worker's selected model before phase work. Preserve launch evidence for failures and recovery across every supported muxer route.

## Acceptance criteria

- Accept typed resolved selections through the router, spawn API, agent invocation, and native adapters. Preserve requested selector, source, caller identity, and expected native identity.
- Pass native model/provider arguments correctly for OMP, Claude, Pi, Codex, and Zot where their verified capabilities permit the request.
- Cover Herdr TUI, Herdr desktop, Tern, tmux, and Zellij. Herdr TUI receives its own argument delimiter before forwarded agent arguments, while the agent's delimiter remains intact.
- Preserve argument quoting, target-directory placement, focus behavior, compatibility rejection, and completion behavior. Zot on Herdr remains unsupported before resource allocation.
- Reject malformed policy, missing runtime evidence, unsupported capabilities, and incompatible cross-agent inheritance before creating a run or pane.
- Start a runtime handshake before releasing phase work. Resolve native aliases through the native registry and compare the observed worker identity with the expected identity.
- On a model mismatch, stop before phase mutations and retain expected/observed evidence. Do not substitute or retry on another model automatically.
- If the selected session model changes during work, prevent further phase work, preserve actual effects, and return an explicit recovery outcome.
- Retain non-secret launch selection evidence through launch failure and prompt cleanup. Keep selected-model verification distinct from claims about provider-internal request routing.
- Declare required persistent-contract changes with historical readers. Include usage instructions and focused consumer-visible launch tests.

## Proposed file changes

Paths are relative to mise/conf.d/devtools-agent/bundles/agent-core/skills/muxer-subagents/.

- scripts/router.ts and scripts/spawn.ts: selection input, preflight, startup handshake, and evidence.
- scripts/modules/types.ts: typed selections and adapter capabilities.
- scripts/modules/agent-omp.ts, agent-claude.ts, agent-pi.ts, agent-codex.ts, and agent-zot.ts: native argument translation.
- scripts/modules/muxer-herdr.ts: correct outer argument delimiter.
- scripts/session-context.ts: session-bound runtime evidence.
- scripts/signals.ts, scripts/records.ts, and scripts/evidence.ts: retained selection evidence and inspection.
- contracts.json and affected contract definitions: declare record changes without rewriting history.
- SKILL.md, agent references, the Herdr reference, and focused spawn/Tern/session/record tests.

Worktree continues to own configuration and phase policy. This ticket establishes generic launch evidence; the recovery ticket binds worktree snapshots to receipts.

## Verification

Assert actual child arguments and observed startup selection on every muxer route. Cover quotes, provider IDs, native aliases, invalid preflight without resources, startup mismatch, model change, failed launches, and retained historical bytes.

## Comments


- 2026-12-13T22:59:45Z: FAILURE. Reviewed commit `9f11deb4b567b585429f563dec037cd1c34dce16`, tree `ac1c048f27f0efab033008cfa1981c166d1241b5`. [Independent review](../../workflows/worktree-phase-delegation-04-launch/artifacts/reviews/review-review-result-0005.md).
- 2026-12-14T01:06:39Z: FAILURE. Reviewed commit `6fd68b37386abc2c8c1c3ae5dd9e45c526d2c507`, tree `a6cd186c1eb714b40d4cc62e40ee102ca410edd3`. [Independent review](../../workflows/worktree-phase-delegation-04-launch/artifacts/reviews/review-review-result-0011.md).
- 2026-12-14T03:45:07Z: SUCCESS. Reviewed commit `cd35b2553c03355dd82887264d9d081e6a1f1ec9`, tree `7754568f71cce8381d4472f9970edaa39299a01b`. [Independent review](../../workflows/worktree-phase-delegation-04-launch/artifacts/reviews/review-review-result-0017.md).