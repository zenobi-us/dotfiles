---
title: "Resume interrupted work safely"
description: "Inspect durable evidence before reconciliation, retry, takeover, or observation."
kind: how-to
order: 60
updated: "2026-11-30"
---

```mermaid
flowchart LR
 A[Interrupted or uncertain workflow] --> B[worktree inspect]
 B --> C{Inspector mode}
 C -->|observe| D[Watch active owner; no duplicate]
 C -->|reconcile| E[Validate result; append missing completion]
 C -->|retry / takeover| F[Check liveness and scoped approval]
 F --> G[Fresh session; preserve partial work]
 C -->|blocked| H[Resolve reported evidence gap]
 C -->|complete| I[No new phase]
 C -->|begin| J[Run recommended phase with normal gates]
```

Inspect before resuming. Observe active owners, reconcile a valid child result without repeating work, obtain approval for takeover, or retry an unusable result in a fresh session. Inconsistent history blocks mutation.

OMP prompt · inspection first

```
Use worktree to inspect TICKET_REF before recovery. Check the existing result, exact source, ownership, agent liveness, and reservations. Report the next action and required approval. Do not repeat implementation, integration, or publication already proven by records.
```

Keep historical receipts and partial source. A valid child result without parent completion needs reconciliation, not duplicate implementation. Unknown ownership is not permission to take over. Never infer shutdown from silence.

Authority: [Worktree receipts and recovery modes](https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/receipts.md).
