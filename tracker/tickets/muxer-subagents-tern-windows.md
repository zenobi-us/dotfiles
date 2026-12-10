---
schemaVersion: tracker-ticket/v2
id: muxer-subagents-tern-windows
title: Verify the muxer-subagents Tern route on native Windows Tern
type: task
triage: ready-for-agent
work_status: "completed"
blocked_by: []
---

## What to build

The muxer-subagents skill supports Tern since commits `462f5bf17` to `bafa61e5d`. A bun launcher now starts directly on Windows, and a PowerShell CIM snapshot observes Windows processes. Tern runs on this machine as a Windows app. Only WSL panes and the Windows process snapshot, called from WSL, have been checked.

Make sure that a parent agent in a native Windows Tern pane can spawn a child, wait on it, read it, and confirm its shutdown.

## Acceptance criteria

- [x] In a native Windows Tern pane, `TERN_PANE` is set and `router.ts detect-muxer` prints `tern`.
- [x] A router spawn opens a kept-open Tern tab that runs the launcher directly, with no shell. A child exit of 0 records `completed`. A nonzero exit records `failed`.
- [x] The launcher starts agent CLIs that are installed as `.cmd` shims, such as `claude.cmd`.
- [x] A child pane closed early records `cancelled`, and `router.ts resources` reports `confirmed` shutdown.
- [x] Router `spawn`, `wait`, and `resources` pass from the Windows checkout of the dotfiles repository.
- [x] The time that one resource observation takes on Windows is measured and recorded. A follow-up ticket exists only if that time causes a problem.
- [x] The platform section of the Tern muxer contract records the evidence and removes its "not yet verified" list.

## Out of scope

- macOS end-to-end checks.

## Comments

### 2026-12-10 · verification evidence

Checked on native Windows with Tern 0.9.50 and Windows bun 1.4.0. The parent ran in a native Windows Tern pane from the Windows checkout at `f43365b70`.

- `TERN_PANE` is set. `router.ts detect-muxer` printed `tern`.
- A `.cmd` agent shim gave `completed` for three exits with status 0 and `failed` for exit status 3.
- An early pane close gave `cancelled`. All five runs reported `confirmed` shutdown.
- `router.ts detect-muxer`, `contracts`, `wait`, and `resources` passed.
- One resource observation took 0.65 to 0.9 seconds in process, and about 1.2 seconds through `router.ts resources`. No follow-up is needed.

Fixes found during verification: `bb801bc92` (`tern.exe` instead of `tern.com`), `316ee789c` (a pane close is recorded as `cancelled`; the observer process is excluded), and `901524006` (record renames retry when a Windows reader blocks them). `f43365b70` records the evidence in the Tern muxer contract.
