# Implementation log: jira-tracker-mirror-04-closure-incremental

## Receipt history

| Receipt | Phase | Status | Source commit | Source tree |
| --- | --- | --- | --- | --- |
| [start-0001](../events/start-0001.yaml) | start | started | `a7e7964b5a40c7bbdc166275a045f75b574dfa7c` | `3460dcfdf310b885e198b706fbb5b2dc4b46d843` |
| [implementation-0002](../events/implementation-0002.yaml) | implementation | completed, one criterion blocked | `17ae33962bb15eb7aead9c0cc08986a7b5ba2983` | `ac0e81e19b6f2d44f294c33cee14ab472797519e` |
| [start-complete-0003](../events/start-complete-0003.yaml) | start | completed | `17ae33962bb15eb7aead9c0cc08986a7b5ba2983` | `ac0e81e19b6f2d44f294c33cee14ab472797519e` |
| [review-start-0004](../events/review-start-0004.yaml) | review | started | `17ae33962bb15eb7aead9c0cc08986a7b5ba2983` | `ac0e81e19b6f2d44f294c33cee14ab472797519e` |
| [review-0005](../events/review-0005.yaml) | review | completed, FAILURE (F1-F5) | `17ae33962bb15eb7aead9c0cc08986a7b5ba2983` | `ac0e81e19b6f2d44f294c33cee14ab472797519e` |
| [review-complete-0006](../events/review-complete-0006.yaml) | review | completed | `17ae33962bb15eb7aead9c0cc08986a7b5ba2983` | `ac0e81e19b6f2d44f294c33cee14ab472797519e` |
| [fix-start-0007](../events/fix-start-0007.yaml) | fix | started | `17ae33962bb15eb7aead9c0cc08986a7b5ba2983` | `ac0e81e19b6f2d44f294c33cee14ab472797519e` |
| [fix-0008](../events/fix-0008.yaml) | fix | blocked: F1-F4 fixed, F5 blocked | `f140779ab071df0efc40c314431eb901d71ed20a` | `9c2d44f3eecda84b65e146f73c893710d5ec9eaf` |

## Changed files: implementation-0002

- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/jira-mirror.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/jira-mirror.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/stores/jira.md`

## Validation: implementation-0002

| Command | cwd | Exit | Result |
| --- | --- | --- | --- |
| `bun test skills/reading-and-writing-tickets/scripts` | `bundles/matt-pocock` | 0 | 75 pass, 0 fail |
| `bun run typecheck` | `bundles/matt-pocock` | 0 | Passed, with base `node_modules` linked |
| `mise exec -- bun test` | `bundles/developer/skills/git/worktree` | 0 | 105 pass, 0 fail |
| Live `jira-mirror.ts sync --full` | `reckonone-monorepo` | 0 | 10,199 issues, commit `72fb5776`, not pushed |
| Live `jira-mirror.ts sync` | `reckonone-monorepo` | 0 | Incremental, 78 issues, nothing written |
| Live strict `loadExplorerSnapshot` | `reckonone-monorepo` | 1 | `Cycle in ticket blocker graph at RM-2183` |

## Unresolved questions

- Live Jira holds blocker cycles. The strict snapshot load in the Herdr-app mod now throws for reckonone. Decide in ticket 03 or 05 scope whether cycles become warnings.
- The Tracker pane capture is blocked: the `collect-evidence` `gui` driver supports Linux X11 only, and the Herdr-app window runs on the Windows host.
- Commit or revert the `closure` line in the reckonone tracker definition. Keep or revert mirror commit `72fb5776`.
- Schedule `--full` runs, because an incremental sync cannot see an issue that left a query or epic without an update.

## Changed files: fix-0008

- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/jira-mirror.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/jira-mirror.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/stores/jira.md`
- `mise/conf.d/devtools-herdrapp/app/mods/shared-context/data.ts`, `graph.js`, `graph-view.js`, `main.js`, `ui.js`
- `mise/conf.d/devtools-herdrapp/app/tests/panel-state.fixture.mjs`, `request.test.ts`, `tree.test.ts`

Commits: `e3b29197` (F1, N2), `5fe717c6` (F4), `f140779a` (commit count fix found in F3).

## Validation: fix-0008

| Command | cwd | Exit | Result |
| --- | --- | --- | --- |
| `bun test skills/reading-and-writing-tickets/scripts` | `bundles/matt-pocock` | 0 | 77 pass, 0 fail |
| `bun run typecheck` | `bundles/matt-pocock` | 0 | Passed, with base `node_modules` linked |
| `mise exec -- bun test tests` | `devtools-herdrapp/app` | 0 | 45 pass, 0 fail; `panel-state.test.ts` flaky at `17ae3396` too |
| `bun test` | `bundles/developer/skills/git/worktree` | 0 | 105 pass, 0 fail |
| Live `jira-mirror.ts sync --full` | `reckonone-monorepo` | 0 | 3,798 issues, 8,779 stale, zeno commit `18c1eece`; first run exited 1 with `ENOBUFS` |
| Live `request.ts` `tracker` | `reckonone-monorepo` | 0 | 3,798 tickets, 30 loop warnings, 848 s |

## Side effects: fix-0008

Zeno commits, not pushed: `1248308d` (definition), `18c1eece` (sync), `5909f930` (delete 8,779 stale files). The `pre-commit` hook added `context.json` to each. The live Herdr-app mod links pointed at the worktree for the capture, then were restored.

## Unresolved: fix-0008

- F5: the reckonone Tracker request takes 848 s, and the mod client stops at 600 s. The pane cannot show the tree. Decide on a faster `tracker()` or a longer timeout.
- Keep or split the `context.json` changes in the zeno commits before a push.

## Changed files: fix-0014

Rebased onto `master` `9d77a70c`. 15 files against `master`:

- `mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/scripts/inspection-exec.ts`, `inspection-exec.test.ts`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/references/stores/jira.md`
- `mise/conf.d/devtools-agent/bundles/matt-pocock/skills/reading-and-writing-tickets/scripts/jira-mirror.ts`, `jira-mirror.test.ts`
- `mise/conf.d/devtools-herdrapp/app/bin/herdr-context.mjs`
- `mise/conf.d/devtools-herdrapp/app/mods/shared-context/graph-view.js`, `graph.js`, `main.js`, `ui.js`
- `mise/conf.d/devtools-herdrapp/build/data.ts`, `data.test.ts`, `read-session.ts`
- `mise/conf.d/devtools-herdrapp/tests/graph.test.mjs`, `ui-model.test.mjs`

Commits: `8336ec19`, `6e529d80`, `6d8e32a9`, `afda6719` (F4 ported, F6), `99a6d11c`, `633aa5c5`, `5a6be2be` (body removal ported, F6).

## Validation: fix-0014

| Command | cwd | Exit | Result |
| --- | --- | --- | --- |
| `git merge-tree --write-tree master HEAD` | worktree | 0 | No conflict |
| `mise exec -- bun run test` | `devtools-herdrapp` | 0 | 63 pass (with loop test); `build/` 20 pass (with loop tests) |
| `bun test skills/reading-and-writing-tickets/scripts` | `bundles/matt-pocock` | 0 | 77 pass |
| `bun test skills/git/worktree/scripts` | `bundles/developer` | 0 | 117 pass |
| `bun run typecheck` | `bundles/matt-pocock` | 0 | Clean |
| `bun run typecheck` | `bundles/developer` | 2 | 28 errors in `collect-feedback` and `collect-evidence`; same 28 on `master` |
| `tsc --noEmit -p .` | `devtools-herdrapp` | 2 | 2 errors: `@earendil-works/pi-coding-agent` missing from linked `node_modules` |
| `herdr-context` `tracker` request | reckonone | 0 | 39 s, 3,798 tickets, 20 epics, 30 warnings, no bodies |

## Side effects: fix-0014

The Windows `mods/shared-context` link and the WSL `~/.local/bin/herdr-context` link pointed at the rebased mod and helper for the capture, then were restored. The Windows link is now a junction to the same target; before, it was a symlink. App and core were not restarted.

## Unresolved: fix-0014

- F5: the Tracker pane for reckonone stays on "Resolving repository context" for 450 s. The mod cancels the tracker job about 10 s after it starts and starts a new one about every 20 s (`core.js` `queryJob` cancel, called from `data.js`). The cause is not proven. Decide whether a separate ticket fixes the master mod first.
- Keep the junction, or restore the symlink.
