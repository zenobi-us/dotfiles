---
blocked_by: []
id: worktree-phase-delegation-03-runtime
parent: worktree-phase-delegation
schemaVersion: tracker-ticket/v2
sequence: 3
title: Capture and verify active session models
triage: ready-for-agent
type: enhancement
work_status: "completed"
---

## What to build

Expose trustworthy active-model identity through agent-specific runtime adapters. Give delegation a session-bound source of current model selection and explicit capability information. Investigate supported Codex and Zot runtime channels before enabling their capabilities.

## Acceptance criteria

- Report separate capabilities for explicit selection, caller active-model capture, native-alias resolution, and worker-model observation. Verify each capability against the supported host version.
- Bind records to agent and session identity. Two callers in one directory cannot overwrite or consume each other's state.
- Capture exact provider/model identity where available. Refresh identity on supported session/model changes and before delegation. Reject stale or mismatched session evidence.
- A worker publishes its own identity. Inherited parent environment cannot masquerade as worker state.
- Use the OMP and Pi runtime APIs appropriate to each host. Do not assume their event names or shell metadata behavior are identical.
- Consume supported Claude lifecycle and model-change input. Complete primary-source and version-specific Codex and Zot investigation, implement verified channels, and report unsupported capabilities explicitly.
- Never infer the active session model from global last-used settings, startup defaults, unstable transcript parsing, or cwd.
- Expose runtime-native alias resolution and observed worker identity for launch verification. An unresolved or unobservable selection produces an explicit error.
- Define active inheritance as the session-selected model, not an invisible per-request fallback. Document supported versions and enforcement limits.
- Provide selection-change notifications or guards that the launch integration can use to stop further phase work.

## Proposed file changes

Paths are relative to mise/conf.d/devtools-agent/bundles/agent-core/.

- hooks/pre/muxer-session.ts: read live OMP runtime context at supported lifecycle boundaries.
- hooks/hooks.json: register owned Claude model capture and change handling.
- package.json: register the required runtime adapters.
- Add owned runtime adapters, session-state transport, capability definitions, and focused tests.
- Keep generated Herdr integration unchanged; it is not the owner of this feature.

Keep worktree TOML parsing and portable alias policy outside runtime adapters.

## Verification

Exercise model switches after startup, session switches, two same-cwd sessions, stale parent metadata, missing identity, native aliases, unsupported versions, and selection-change signaling. Verify Codex and Zot through version-scoped fixtures or supported runtime execution rather than saved user settings.

## Comments


- 2026-12-13T19:11:16Z: FAILURE. Reviewed commit `0b57090a9944d4048c487b3ca8427e3fed6cb5c9`, tree `848967d40399e8a899c856c1bcb75b439454d520`. [Independent review](../../workflows/worktree-phase-delegation-03-runtime/artifacts/reviews/review-review-result-0005.md).
- 2026-12-13T21:05:23.370Z: SUCCESS. Reviewed commit `19a231a336786c9f48acfbc977f9a1045f1ee699`, tree `cfe7e1262658b9bc6ebf0d4b40ac2163c04f3146`. [Independent review](../../workflows/worktree-phase-delegation-03-runtime/artifacts/reviews/review-review-result-0012.md).
