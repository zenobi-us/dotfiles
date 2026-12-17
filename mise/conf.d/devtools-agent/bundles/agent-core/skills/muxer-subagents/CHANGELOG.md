# Changelog

## 2026-12-17

- Group Tern launches by repository. A worktree target now gets a new tab in the session that holds the repository's default-branch checkout. If no session holds it, the tab goes in another session of that repository. If no session relates to the repository, the router creates a session named after the repository. Ties go to the session named after the repository, then the session with the most blocks in it, then the lowest ID. Targets outside Git keep exact-directory placement.

## 2026-12-16

- Add lifecycle verification for Claude. A launch that opts in for an agent accepts the model that its lifecycle hooks last reported, instead of a live probe.
- Record the Claude provider from its routing variables. A custom base URL leaves it unknown.
- Let a verified Claude worker write its startup check at `SessionStart` and receive the released handoff at `UserPromptSubmit`.
- Ignore hook events that carry no model, instead of clearing the lifecycle record.

## 2026-12-14

- Add typed verified model launches with a live caller preflight, a fresh-worker handshake, and withheld phase instructions.
- Block tools after a session model change. Retain immutable selection and check records through launch failure and prompt cleanup.
- Separate Herdr and agent argument delimiters. Reject unsupported verified channels before allocation.


## 2026-12-10

- Verify the Tern route on native Windows. Use `tern.exe` when `TERN_EXE` names `tern.com`. Record a Windows pane close as `cancelled`. Retry record renames that Windows readers block. Exclude the observer process from snapshots.
- Replace the POSIX launch script with `scripts/launch.ts`. On POSIX, a login shell `exec`s it, so the agent environment is unchanged. On Windows, the muxer starts it directly.
- Add macOS (`ps`) and Windows (PowerShell CIM) process snapshots for resource observations. Linux still reads `/proc`.
- Record a Tern child whose pane closes, or whose program dies, before the launch script signals. `wait` now returns `cancelled` or `failed` instead of waiting forever.
- Add the `tern` muxer. Detect it from `TERN_PANE`, after the nested tmux, Zellij, and Herdr TUI markers and before `herdr-app`.
- Open each child as a kept-open Tern tab in the parent pane's session, addressed by session id. The target is the block id.
- Accept `--title` for Tern. Add `tern` to the `muxer-run/v2` muxer enum.
- Verify real completed and failed launches, title, non-focusing creation, capture, close, and confirmed shutdown against Tern 0.9.50.

## 2026-11-21

- Add the muxer contract manifest and authoritative current and historical definitions.
- Produce schemaVersion-based run, completion, resource, contracts, and spawn records. Keep result-delivery as the sole transport owner.
- Retain immutable completion sequences and owned-process identities during cleanup. Reject terminal changes and unsupported records.
- Add explicit read-only historical reads and waits. Preserve old handoffs without conversion.
- Verify a real desktop spawn, completed wait with an intentionally failed domain result, retrieval, acknowledgement, and confirmed owned-process shutdown.

