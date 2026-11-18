# PR draft: Add parents, epic children, outside blockers, and incremental sync

- **Ticket:** [jira-tracker-mirror-04-closure-incremental](../../../../tracker/tickets/jira-tracker-mirror-04-closure-incremental.md)
- **Initiative:** [jira-tracker-mirror](../../../../tracker/initiatives/jira-tracker-mirror/index.md)
- **Receipt:** [fix-0014](../../events/fix-0014.yaml), parent [fix-start-0013](../../events/fix-start-0013.yaml)
- **Source:** `feat/jira-tracker-mirror-04-closure-incremental` at `5a6be2befbc40e9a106d6e92541655f1e8798df7`, tree `ffb13d5b382aa59de0b868d26c1ffd6d9c43627c`, rebased onto `master` `9d77a70c`

## Problem

The mirror held only the issues that the configured queries return. Epic children and blockers outside the queries were missing, so the blocker graph was incomplete. Each sync also ran every query in full. In the Herdr-app Tracker pane, a blocker loop stopped the load.

## Implementation

`jira-mirror.ts sync` now has three modes and an optional closure.

- **Closure.** `mirror.closure: [parents, children, blockers]` in the tracker definition. `parents` fetches the parent of each mirrored issue with `key in (...) AND statusCategory != Done`. `children` fetches the children of each mirrored epic with `parent in (...)`. `blockers` fetches each blocker that is not mirrored with `key in (...)`. The closure repeats until a round finds no new parent, epic, or blocker. Batches hold 100 keys. The closure makes no call for one ticket.
- **Incremental (default).** Each query gets `AND updated >= "<time>"`, one day before the newest `jira_updated` in the mirror. A query that no mirror file lists runs in full.
- **`--full`.** Runs every query and the closure without the filter. Each mirrored key that nothing returns gets `mirror_status: "stale"`. No file is deleted.
- **`--key <KEY>`.** Syncs one issue. It keeps the query names and runs no closure.
- The tracker commit counts changed files with `git diff --cached --shortstat`.
- **Worktree inspection.** `createInspectionExecutor` reads the history once per sweep for ticket searches (848 s to 49 s for reckonone).
- **Herdr-app backend (rebased onto the master design).** `build/read-session.ts` `readSnapshot` loads every snapshot with a diagnostics sink, also in the `withReadSession` check, and copies the diagnostics to an optional caller sink. `build/data.ts` `tracker()` returns `warnings` on the full and the `treeOnly` path. `detail` and `prepare` read through `readSnapshot`, so a loop does not stop them. `tracker()` leaves out ticket bodies; `detail` still returns the body. `app/bin/herdr-context.mjs` is rebuilt with `bun build/build-helper.ts`.
- **Herdr-app mod.** `main.js` shows a warning summary above the tree. `graph.js` leaves out the edge that closes a blocker loop, draws every ticket, and returns the loop as a warning; `graph-view.js` shows it above the graph.

## Changed files

- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/jira-mirror.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/jira-mirror.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/stores/jira.md`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-exec.ts`
- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-exec.test.ts`
- `mise/conf.d/devtools-herdrapp/build/read-session.ts`
- `mise/conf.d/devtools-herdrapp/build/data.ts`
- `mise/conf.d/devtools-herdrapp/build/data.test.ts`
- `mise/conf.d/devtools-herdrapp/app/bin/herdr-context.mjs` (generated)
- `mise/conf.d/devtools-herdrapp/app/mods/shared-context/{graph.js,graph-view.js,main.js,ui.js}`
- `mise/conf.d/devtools-herdrapp/tests/graph.test.mjs`
- `mise/conf.d/devtools-herdrapp/tests/ui-model.test.mjs`

Commits: `8336ec19` (feat), `6e529d80` (docs), `6d8e32a9` (parents closure), `afda6719` (loop warnings), `99a6d11c` (commit count fix), `633aa5c5` (inspection cache), `5a6be2be` (body removal).

## Validation

Fix run fix-0014, at `5a6be2be`:

| Command | cwd | Exit | Result |
| --- | --- | --- | --- |
| `git merge-tree --write-tree master HEAD` | worktree | 0 | No conflict |
| `mise exec -- bun run test` | `devtools-herdrapp` | 0 | node: 63 pass, 0 fail (includes `tests/graph.test.mjs` loop test); bun: 20 pass, 0 fail (includes `build/data.test.ts` loop tests) |
| `bun test skills/reading-and-writing-tickets/scripts` | `bundles/matt-pocock` | 0 | 77 pass, 0 fail |
| `bun test skills/git/worktree/scripts` | `bundles/developer` | 0 | 117 pass, 0 fail |
| `bun run typecheck` | `bundles/matt-pocock` | 0 | Base-checkout `node_modules` linked for the run, then removed |
| `bun run typecheck` | `bundles/developer` | 2 | 28 errors, all in `collect-feedback` and `collect-evidence`; the base checkout at `9d77a70c` has the same 28 |
| `tsc --noEmit -p .` | `devtools-herdrapp` | 2 | 2 errors in `agent-core/extensions/pi-shared-context/actions.ts` (missing `@earendil-works/pi-coding-agent` in the linked `node_modules`); none in `build/` |
| `herdr-context request` `tracker` (live, rebased helper) | WSL | 0 | 3798 tickets, 20 epics, 547 blocker edges, 30 warnings (11 loops), no bodies; 39 s; 2.1 MB |

## Open

- Criterion 12 (F5): the Tracker pane for reckonone did not finish loading in the live app. The mod removes and restarts the tracker job about every 20 s. See `artifacts/evidence/fix-0014/README.md`.
