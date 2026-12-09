---
schemaVersion: tracker-ticket/v2
id: muxer-subagents-tern-windows
title: Verify the muxer-subagents Tern route on native Windows Tern
type: task
triage: ready-for-agent
work_status: unclaimed
blocked_by: []
---

## What to build

The muxer-subagents skill supports Tern since commits `462f5bf17` to `bafa61e5d`. A bun launcher now starts directly on Windows, and a PowerShell CIM snapshot observes Windows processes. Tern runs on this machine as a Windows app. Only WSL panes and the Windows process snapshot, called from WSL, have been checked.

Make sure that a parent agent in a native Windows Tern pane can spawn a child, wait on it, read it, and confirm its shutdown.

## Acceptance criteria

- [ ] In a native Windows Tern pane, `TERN_PANE` is set and `router.ts detect-muxer` prints `tern`.
- [ ] A router spawn opens a kept-open Tern tab that runs the launcher directly, with no shell. A child exit of 0 records `completed`. A nonzero exit records `failed`.
- [ ] The launcher starts agent CLIs that are installed as `.cmd` shims, such as `claude.cmd`.
- [ ] A child pane closed early records `cancelled`, and `router.ts resources` reports `confirmed` shutdown.
- [ ] Router `spawn`, `wait`, and `resources` pass from the Windows checkout of the dotfiles repository.
- [ ] The time that one resource observation takes on Windows is measured and recorded. A follow-up ticket exists only if that time causes a problem.
- [ ] The platform section of the Tern muxer contract records the evidence and removes its "not yet verified" list.

## Out of scope

- macOS end-to-end checks.

## Comments
