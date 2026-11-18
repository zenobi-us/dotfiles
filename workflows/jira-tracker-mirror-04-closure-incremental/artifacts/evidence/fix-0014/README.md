# Evidence: fix-0014

Run `fix-0014` of workflow `jira-tracker-mirror-04-closure-incremental`. Source commit `5a6be2befbc40e9a106d6e92541655f1e8798df7`, tree `ffb13d5b382aa59de0b868d26c1ffd6d9c43627c`.

Result for F5: **blocked**. The Tracker pane did not finish loading for reckonone. No image shows epics, a blocker graph and a loop warning.

## Files

| File | Content |
| --- | --- |
| `tracker-response-summary.json` | Summary of one `tracker` request through the rebased helper for reckonone. |
| `tracker-pane-0s.png` | `herdr-app shot` just after the Tracker tab opened (left pane: reckonone). |
| `tracker-pane-150s.png` | The same pane after about 150 s. "Resolving repository context", 3 s elapsed. |
| `tracker-pane-210s.png` | After about 210 s. 12 s elapsed. |
| `tracker-pane-450s.png` | After about 450 s. 1 s elapsed. The pane never leaves the loading state. |

## Deploy

1. The Windows app loads `mods/shared-context` through a link in `C:\Users\zeno.jiricek\.config\herdr-app\mods`. The link was changed to a junction to a copy of the rebased mod. `herdr-app check` passed.
2. The WSL link `~/.local/bin/herdr-context` was changed to the rebased helper `app/bin/herdr-context.mjs` in the source worktree.
3. Layout round-trip `zenobius` -> `main` -> `zenobius`. `herdr-app status` showed no errors.
4. A new background tab `tracker-fix-0014` showed the mod with props `{"mode":"tracker","cwd":"/home/zenobius/Projects/reckonone-monorepo","machine":"wsl-docker"}`.
5. After the captures, the tab was closed and both links were restored to their original targets. The Windows link is now a junction to the same target. Before, it was a symlink.

The app and core were not stopped or restarted.

## Helper result (F4, body removal)

`herdr-context request '{"protocol":1,"operation":"tracker","cwd":"/home/zenobius/Projects/reckonone-monorepo","fields":{}}'` on WSL:

- Exit 0 after 39 s. Response size 2.1 MB (7.2 MB before the body removal).
- 3798 tickets, 20 epics, 547 blocker edges, 30 warnings (11 distinct loops). No ticket carries `body`.

So the rebased backend returns the loops as warnings and does not fail.

## Why the pane does not load

- `herdr-context context` for reckonone returns at once (`ready: true`).
- The mod starts a `tracker` job, then removes it about 10 s later and starts a new one. Samples of `~/.local/state/herdr/shared-context-queries` every 5 s showed new reckonone job IDs at 16:40:18, 16:40:46, 16:41:06, 16:41:31 and 16:41:51. No job recorded a progress phase before its removal.
- The job removal comes from the cancel path in `app/mods/shared-context/core.js` `queryJob` (`control.cancel`), called from `data.js` `release` or `retainDetails`. This fix did not change these files. The exact trigger of the cancel is not proven. The pane footer shows "Validate cached reads · Stale · validating" the whole time.
- The other Tracker pane in the window (`rkn-slackbot-launchdarkly`) also stayed in the loading state with "No progress update for 47s".
