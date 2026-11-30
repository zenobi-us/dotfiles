---
title: "Coordinate an initiative or ticket collection"
description: "Prepare and activate a scoped worktree goal with explicit execution boundaries."
kind: how-to
order: 50
updated: "2026-11-30"
---

1. Choose one existing initiative or an explicit set of ticket IDs.
2. Start the OMP guided-goal interview with the request below.
3. Review the frozen scope, blockers, ownership, verification, base branch, publication operations, and execution limits.
4. Activate the goal and explicitly approve its scope and operations. Preparation alone does not launch agents or mutate workflow state.

OMP request · replace `INITIATIVE_ID`

```
/guided-goal use worktree goal skill to work through the INITIATIVE_ID items
```

For a collection, name each ticket ID. Outside prerequisites remain outside the approved scope. The coordinator recovers authorized existing work before starting new work.

**Command distinction:** OMP’s built-in `/worktree` is not this skill. Use `/skill:worktree`, or name the `worktree` goal skill in the interview.

Authority: [Worktree goal playbook](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/playbooks/goal.md).
